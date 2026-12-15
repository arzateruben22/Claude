/* Live sign-in in js/api.js, run in Node with a fake browser: fetch, localStorage, location and history are stubbed, and
   the Supabase host is answered here. Covers the code sign-in (scan #1), token refresh that survives a bad minute and
   happens once (scan #2), a stranger's #access_token (scan #67) and the 5-second read sharing (scan #23).
   Run: node scripts/test-auth.mjs */
import assert from "node:assert/strict";

const HOST = "https://auth-test.supabase.co";
const ls = new Map();
globalThis.localStorage = {
  getItem: (k) => (ls.has(k) ? ls.get(k) : null),
  setItem: (k, v) => { ls.set(k, String(v)); },
  removeItem: (k) => { ls.delete(k); },
};
globalThis.window = { SPOTME_CONFIG: { supabase: HOST, key: "anon-key" } };
globalThis.location = { hash: "", pathname: "/", search: "", origin: "https://spotme.test" };
globalThis.history = { replaceState: (_s, _t, url) => { location.hash = String(url).replace(/^[^#]*/, ""); } };

/* the fake server: each test sets `answer(path, body)` → [status, json] */
const realSetTimeout = setTimeout;   // api.js's own timers (refresh retries, the next refresh) are recorded, not run
let answer = () => [200, {}];
const calls = [];
globalThis.fetch = async (url, init = {}) => {
  const path = String(url).replace(HOST, "");
  const body = init.body ? JSON.parse(init.body) : {};
  calls.push({ path, body, auth: (init.headers || {}).Authorization });
  await new Promise((r) => realSetTimeout(r, 5));
  const [status, json] = answer(path, body);
  return { ok: status >= 200 && status < 300, status, json: async () => json };
};
const asked = [];
const AUTH_KEY = "spotme_auth";
const stored = () => JSON.parse(ls.get(AUTH_KEY) || "null");
const tokens = (n, inMs) => ({ access: "access-" + n, refresh: "refresh-" + n, expiresAt: Date.now() + inMs });
const jwt = (claims) => "h." + Buffer.from(JSON.stringify(claims)).toString("base64url") + ".s";

ls.set(AUTH_KEY, JSON.stringify(tokens(1, 30000)));   // signed in, access token about to run out
const api = await import("../js/api.js");
assert.equal(api.LIVE, true, "the fake config makes it live");

let passed = 0;
async function test(name, fn) {
  calls.length = 0; asked.length = 0;
  globalThis.setTimeout = (fn2, ms) => { asked.push(ms); return 0; };
  try { await fn(); passed++; console.log("  ok  " + name); }
  catch (e) { console.log("  FAIL " + name + "\n       " + (e && e.message)); process.exitCode = 1; }
  finally { globalThis.setTimeout = realSetTimeout; }
}

await test("scan#2 refresh: 503 keeps tokens and retries in a minute", async () => {
  let lostMsg = "";
  api.onSignedOut((m) => { lostMsg = m; });
  answer = (path) => (path.startsWith("/auth/v1/token") ? [503, { msg: "down" }] : [200, { sessions: [], me: null }]);
  await api.api.board();
  assert.equal(calls.filter((c) => c.path.startsWith("/auth/v1/token")).length, 1);
  assert.equal(stored().refresh, "refresh-1", "tokens kept");
  assert.ok(api.signedIn(), "still signed in");
  assert.ok(asked.includes(60000), "retry in 60 s");
  assert.equal(lostMsg, "");
});

await test("scan#2 refresh: 429 keeps tokens too", async () => {
  ls.set(AUTH_KEY, JSON.stringify(tokens(2, 30000)));
  answer = (path) => (path.startsWith("/auth/v1/token") ? [429, {}] : [200, {}]);
  await api.api.inbox();
  assert.equal(stored().refresh, "refresh-2");
  assert.ok(api.signedIn());
});

await test("scan#2 refresh: one refresh in flight for many calls at once", async () => {
  ls.set(AUTH_KEY, JSON.stringify(tokens(3, 30000)));
  answer = (path, body) => (path.startsWith("/auth/v1/token")
    ? [200, { access_token: "access-4", refresh_token: "refresh-4", expires_in: 3600 }]
    : [200, { action: body.action }]);
  await Promise.all([api.api.board(), api.api.connections(), api.api.inbox(), api.api.toReview(), api.api.testDays(), api.api.reviewsWall()]);
  const refreshes = calls.filter((c) => c.path.startsWith("/auth/v1/token"));
  assert.equal(refreshes.length, 1, "one refresh");
  assert.equal(refreshes[0].body.refresh_token, "refresh-3");
  assert.equal(stored().refresh, "refresh-4");
  assert.ok(calls.filter((c) => c.path.startsWith("/functions")).every((c) => c.auth === "Bearer access-4"), "every call uses the new token");
});

await test("scan#2 refresh: a token another tab already rotated is used, not refreshed again", async () => {
  ls.set(AUTH_KEY, JSON.stringify(tokens(5, 3600e3)));   // the other tab's fresh tokens
  answer = () => [200, {}];
  await api.api.modFlags();
  assert.equal(calls.filter((c) => c.path.startsWith("/auth/v1/token")).length, 0);
  assert.equal(calls[0].auth, "Bearer access-5");
});

await test("scan#2 refresh: 401 signs out and says so", async () => {
  let lostMsg = "";
  api.onSignedOut((m) => { lostMsg = m; });
  ls.set(AUTH_KEY, JSON.stringify(tokens(6, 30000)));
  answer = (path) => (path.startsWith("/auth/v1/token") ? [401, { msg: "Invalid Refresh Token" }] : [200, {}]);
  await api.api.modReports();
  assert.equal(stored(), null);
  assert.equal(api.signedIn(), false);
  assert.equal(lostMsg, "You've been signed out. Sign in again.");
});

await test("scan#23 reads are shared for 5 s; a write makes the next read fresh", async () => {
  answer = (_p, body) => [200, { n: calls.length, action: body.action }];
  const [a, b] = await Promise.all([api.api.connections(), api.api.connections()]);
  const c = await api.api.connections();
  assert.equal(calls.length, 1, "one request for three reads");
  assert.deepEqual(a, b); assert.deepEqual(a, c);
  await api.api.join("s1");
  await api.api.connections();
  assert.equal(calls.filter((x) => x.body.action === "connections").length, 2, "read again after the write");
});

await test("scan#23 a plain look-up (the feed) doesn't make shared reads ask again", async () => {
  answer = () => [200, { ok: 1 }];
  await api.api.reviewsWall(); await api.api.feed("all"); await api.api.reviewsWall();
  assert.equal(calls.filter((c) => c.body.action === "reviews_wall").length, 1);
});

await test("scan#23 opening a thread drops only the shared inbox, not every shared read", async () => {
  answer = (_p, body) => [200, { action: body.action, threads: [], unread: 0 }];
  await api.api.join("s1"); calls.length = 0;   // a write first: nothing shared from the checks above
  await api.api.connections(); await api.api.inbox();
  await api.api.thread("u2");
  await api.api.connections(); await api.api.inbox();
  assert.equal(calls.filter((c) => c.body.action === "connections").length, 1, "connections still shared");
  assert.equal(calls.filter((c) => c.body.action === "inbox").length, 2, "unread counts read again");
});

await test("scan#23 a failed read isn't kept", async () => {
  answer = () => [500, { message: "boom" }];
  await assert.rejects(api.api.toConfirm());
  answer = () => [200, { workouts: [] }];
  const r = await api.api.toConfirm();
  assert.deepEqual(r, { workouts: [] });
});

await test("scan#1 verify code stores tokens", async () => {
  ls.set("spotme_auth_name", JSON.stringify("Maya L."));
  answer = (path, body) => {
    if (path === "/auth/v1/verify") return body.token === "123456" && body.type === "email" && body.email === "maya@example.com"
      ? [200, { access_token: "access-7", refresh_token: "refresh-7", expires_in: 3600 }] : [403, { msg: "Token has expired or is invalid" }];
    if (body.action === "board") return [200, { me: { name: "Member" } }];
    return [200, { ok: true }];
  };
  await assert.rejects(api.verifyCode("maya@example.com", "12345"), /6-digit code/);
  await assert.rejects(api.verifyCode("maya@example.com", "654321"), /didn't work/);
  assert.equal(api.signedIn(), false);
  await api.verifyCode("maya@example.com", " 123 456 ");
  assert.equal(stored().access, "access-7");
  assert.equal(api.signedIn(), true);
  assert.equal(ls.get("spotme_known"), "1");
  const save = calls.find((c) => c.body.action === "profile_save");
  assert.equal(save && save.body.name, "Maya L.", "the name typed before the code is saved for a member who has none");
});

await test("scan#67 a foreign #access_token asks first; No keeps the signed-in member", async () => {
  ls.delete("spotme_signin_at");
  location.hash = "#access_token=" + jwt({ email: "someone@else.test" }) + "&refresh_token=refresh-8&expires_in=3600";
  let askedAbout = null;
  const err = await api.arrive(async (email) => { askedAbout = email; return false; });
  assert.equal(err, "");
  assert.equal(askedAbout, "someone@else.test");
  assert.equal(stored().access, "access-7", "still the member who was signed in");
  assert.equal(location.hash, "#board", "the token is taken off the address");
});

await test("scan#67 a foreign #access_token is used after Yes", async () => {
  location.hash = "#access_token=" + jwt({ email: "someone@else.test" }) + "&refresh_token=refresh-9&expires_in=3600";
  await api.arrive(async () => true);
  assert.equal(stored().refresh, "refresh-9");
});

await test("scan#67 a link from a sign-in started here within the hour is used without asking", async () => {
  ls.set("spotme_signin_at", JSON.stringify(Date.now() - 10 * 60e3));
  location.hash = "#access_token=" + jwt({ email: "me@here.test" }) + "&refresh_token=refresh-10&expires_in=3600";
  let wasAsked = false;
  await api.arrive(async () => { wasAsked = true; return false; });
  assert.equal(wasAsked, false);
  assert.equal(stored().refresh, "refresh-10");
  assert.equal(ls.has("spotme_signin_at"), false, "used once");
});

await test("scan#67 a link from a sign-in started over an hour ago asks", async () => {
  ls.set("spotme_signin_at", JSON.stringify(Date.now() - 61 * 60e3));
  location.hash = "#access_token=" + jwt({ email: "me@here.test" }) + "&refresh_token=refresh-11&expires_in=3600";
  let wasAsked = false;
  await api.arrive(async () => { wasAsked = true; return false; });
  assert.equal(wasAsked, true);
  assert.equal(stored().refresh, "refresh-10");
});

await test("scan#1 sending the email records that a sign-in started on this device", async () => {
  ls.delete("spotme_signin_at");
  answer = () => [200, {}];
  const r = await api.signIn("maya@example.com", "Maya L.");
  assert.equal(r.sent, true);
  assert.ok(Date.now() - Number(ls.get("spotme_signin_at")) < 5000);
  assert.ok(calls.some((c) => c.path.startsWith("/auth/v1/otp")));
});

await test("scan#1 a code sent from here in the last hour is still asked for after a reload", async () => {
  assert.equal(api.pendingCode(), "maya@example.com", "the email the code went to");
  ls.set("spotme_signin_at", JSON.stringify(Date.now() - 61 * 60e3));
  assert.equal(api.pendingCode(), "", "not after the hour");
  ls.set("spotme_signin_at", JSON.stringify(Date.now()));
});

await test("scan#1 a 429 from the email send says which email to look for; any other failure forgets it", async () => {
  answer = () => [429, {}];
  const e = await api.signIn("sam@example.com", "Sam R.").catch((x) => x);
  assert.equal(e.pending, "sam@example.com");
  assert.equal(api.pendingCode(), "sam@example.com");
  answer = () => [500, {}];
  await assert.rejects(api.signIn("sam@example.com", "Sam R."), /Couldn't send/);
  assert.equal(api.pendingCode(), "");
});

await test("scan#1 signing in with the code clears the pending email", async () => {
  answer = () => [200, {}];
  await api.signIn("maya@example.com", "Maya L.");
  assert.equal(api.pendingCode(), "maya@example.com");
  answer = (path) => (path === "/auth/v1/verify" ? [200, { access_token: "access-12", refresh_token: "refresh-12", expires_in: 3600 }] : [200, {}]);
  await api.verifyCode("maya@example.com", "123456");
  assert.equal(api.pendingCode(), "");
});

await test("scan#2 refresh: during a bad minute, more calls send no more refreshes", async () => {
  ls.set(AUTH_KEY, JSON.stringify(tokens(20, 30000)));
  answer = (path) => (path.startsWith("/auth/v1/token") ? [503, {}] : [200, { workouts: [] }]);
  await api.api.feed("all");
  await api.api.feed("all"); await api.api.feed("all"); await api.api.feed("all");
  assert.equal(calls.filter((c) => c.path.startsWith("/auth/v1/token")).length, 1, "one refresh request");
  assert.equal(calls.filter((c) => c.path.startsWith("/functions")).length, 4, "the calls still go out, with the current token");
  assert.ok(api.signedIn());
  ls.set(AUTH_KEY, JSON.stringify(tokens(21, 30000)));   // a new token (another tab, a new sign-in) isn't held back by the old one's minute
  answer = (path) => (path.startsWith("/auth/v1/token") ? [200, { access_token: "access-22", refresh_token: "refresh-22", expires_in: 3600 }] : [200, {}]);
  await api.api.feed("all");
  assert.equal(calls.filter((c) => c.path.startsWith("/auth/v1/token")).length, 2);
  assert.equal(calls.at(-1).auth, "Bearer access-22");
});

await test("scan#116 storage full: a refreshed token is kept in the page and used, not the stale stored one", async () => {
  ls.set(AUTH_KEY, JSON.stringify(tokens(30, 30000)));   // what the browser still has (it can't be overwritten)
  const { setItem, removeItem } = globalThis.localStorage;
  globalThis.localStorage.setItem = () => { const e = new Error("quota"); e.name = "QuotaExceededError"; throw e; };
  globalThis.localStorage.removeItem = () => {};   // worst case: the stale copy can't be removed either
  const spent = new Set();
  answer = (path, body) => {
    if (!path.startsWith("/auth/v1/token")) return [200, {}];
    if (spent.has(body.refresh_token)) return [400, { msg: "Invalid Refresh Token: Already Used" }];
    spent.add(body.refresh_token);
    return [200, { access_token: "access-31", refresh_token: "refresh-31", expires_in: 3600 }];
  };
  try {
    await api.api.feed("all");
    await api.api.feed("all");
    assert.deepEqual(calls.filter((c) => c.path.startsWith("/auth/v1/token")).map((c) => c.body.refresh_token), ["refresh-30"], "one refresh");
    assert.deepEqual(calls.filter((c) => c.path.startsWith("/functions")).map((c) => c.auth), ["Bearer access-31", "Bearer access-31"]);
    assert.ok(api.signedIn(), "still signed in");
  } finally { Object.assign(globalThis.localStorage, { setItem, removeItem }); }
});

console.log(`auth: ${passed} checks passed`);
process.exit(process.exitCode || 0);
