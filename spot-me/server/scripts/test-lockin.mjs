// Spot Me lock-in tests (SPEC 7.2): the edge functions and the mock database on one clock. Later slices add the
// request, lock, check-in and review machines here; LK1a starts it with the clock itself (SPEC D21, 7.4).
//
//   npm test        (or: node --import ./server/scripts/test-policy/register.mjs server/scripts/test-lockin.mjs)

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { ymdIn, REVIEW_LIMITS, PRESENCE } from "../functions/_shared/levels.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com", CRON_KEY: "k".repeat(32) };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
makeNet();

const A = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1", B = "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1", W = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1";
const C = "c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1", D = "d1d1d1d1-d1d1-4d1d-8d1d-d1d1d1d1d1d1", E = "f1f1f1f1-f1f1-4f1f-8f1f-f1f1f1f1f1f1";
const users = {
  "tok-a": { id: A, email: "ana@example.com", user_metadata: { name: "Ana Ruiz" } },
  "tok-b": { id: B, email: "ben@example.com", user_metadata: { name: "Ben Park" } },
  "tok-w": { id: W, email: "wes@example.com", user_metadata: { name: "Wes Lane" } },
  "tok-c": { id: C, email: "cal@example.com", user_metadata: { name: "Cal Moss" } },
  "tok-d": { id: D, email: "dee@example.com", user_metadata: { name: "Dee Fox" } },
  "tok-e": { id: E, email: "eli@example.com", user_metadata: { name: "Eli Stone" } },
};
globalThis.__db = makeDb({}, users);
const db = globalThis.__db;
await import("../functions/spotme/index.ts");
const [spotme] = handlers;

const call = async (action, body = {}, tok) => {
  const res = await spotme(new Request("https://x/functions/v1/spotme", {
    method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ action, ...body }),
  }));
  return { status: res.status, ...(await res.json()) };
};
let passed = 0;
const test = async (name, fn) => { try { await fn(); } finally { db.realTime(); } passed++; console.log("  ok  " + name); };

await test("LS7.4 the mock clock: at pins it, tick moves it, realTime lets it go; inserts take their timestamps from it", async () => {
  db.at("2027-03-01T12:00:00.000Z");
  assert.equal(db.now(), Date.parse("2027-03-01T12:00:00.000Z"));
  db.tick(11);
  assert.equal(new Date(db.now()).toISOString(), "2027-03-01T12:11:00.000Z");
  await db.from("request_log").insert({ key: "x" });
  await db.from("lift_reports").insert({ reporter_id: A, subject_type: "session", subject_id: "s" });
  assert.equal(db.tables.request_log.at(-1).at, "2027-03-01T12:11:00.000Z", "request_log.at from the clock");
  assert.equal(db.tables.lift_reports.at(-1).created_at, "2027-03-01T12:11:00.000Z", "created_at from the clock");
  db.realTime();
  assert.ok(Math.abs(db.now() - Date.now()) < 1000, "back on real time");
  db.tables.request_log = []; db.tables.lift_reports = [];
});

await test("LS7.2#107 (tooMany half) the rate-limit window follows db.tick: the 61st wall read in 10 minutes is 429, 11 minutes on it's ok", async () => {
  // SPEC names the 21st presence `set`; that action arrives with LK1b, so the same window is proven on a 10-minute limit that exists today
  db.tables.request_log = [];
  db.at("2027-03-01T18:00:00.000Z");
  for (let i = 0; i < 60; i++) { assert.equal((await call("reviews_wall", {}, "tok-w")).status, 200, `read ${i + 1}`); db.tick(0.1); }
  const busy = await call("reviews_wall", {}, "tok-w");
  assert.equal(busy.status, 429); assert.match(busy.message, /few minutes/);
  assert.ok(db.tables.request_log.every((r) => r.at >= "2027-03-01T18:00:00.000Z" && r.at < "2027-03-01T18:10:00.000Z"), "every row stamped on the moved clock");
  db.tick(11);
  assert.equal((await call("reviews_wall", {}, "tok-w")).status, 200, "the window has passed on the shared clock");
});

await test("LS7.2#107 (tooMany half) the home-gym place limit follows db.tick, not real time", async () => {
  db.tables.request_log = [];
  db.at("2027-03-02T09:00:00.000Z");
  assert.equal((await call("profile_save", { home_gym: "Forge Barbell Club" }, "tok-w")).status, 200, "the first gym is free");
  db.tick(9);
  assert.equal((await call("profile_save", { home_gym: "Anvil Strength Lab" }, "tok-w")).status, 429, "9 minutes on: still too soon");
  db.tick(2);
  const later = await call("profile_save", { home_gym: "Anvil Strength Lab" }, "tok-w");
  assert.equal(later.status, 200, later.message);
  assert.equal(db.tables.lifters.find((l) => l.id === W).home_gym_since, "2027-03-02T09:11:00.000Z", "home_gym_since is the shared clock");
});

await test("LS7.2#107 the board filter, the review window and call-off read the shared clock", async () => {
  db.tables.request_log = [];
  const tomorrow = ymdIn(new Date(Date.now() + 864e5), "UTC");
  const posted = await call("post", { session: { level: "intermediate", gym: "Iron Works", date: tomorrow, start_min: 18 * 60, focus: "Legs", partners_wanted: 2, note: "Squats", tz: "UTC" } }, "tok-a");
  assert.equal(posted.status, 200, posted.message);
  const s = posted.session, T = Date.parse(s.starts_at);
  assert.equal((await call("join", { id: s.id }, "tok-b")).status, 200);
  const onBoard = async () => (await call("board", {}, "tok-b")).sessions.some((x) => x.id === s.id);

  db.at(new Date(T - 60e3).toISOString());
  assert.ok(await onBoard(), "a minute before: on the board");
  const early = await call("review", { session_id: s.id, subject_id: A, outcome: "great" }, "tok-b");
  assert.equal(early.status, 409); assert.equal(early.message, "You can review once the session has started.");

  db.tick(2);
  assert.ok(!(await onBoard()), "a minute after: off the board");
  const off = await call("delete", { id: s.id }, "tok-a");
  assert.equal(off.status, 409); assert.equal(off.message, "This session has already started.");
  assert.equal((await call("review", { session_id: s.id, subject_id: A, outcome: "great" }, "tok-b")).status, 200, "the review opens at T on the shared clock");

  db.tick(REVIEW_LIMITS.windowDays * 24 * 60);
  const late = await call("review", { session_id: s.id, subject_id: B, outcome: "great" }, "tok-a");
  assert.equal(late.status, 409); assert.equal(late.message, `Reviews close ${REVIEW_LIMITS.windowDays} days after a session.`);

  // the written timestamp is the shared clock too, not the wall clock
  db.realTime();
  const second = await call("post", { session: { level: "intermediate", gym: "Iron Works", date: ymdIn(new Date(Date.now() + 2 * 864e5), "UTC"), start_min: 7 * 60, focus: "Pull", partners_wanted: 1, note: "Rows", tz: "UTC" } }, "tok-b");
  assert.equal(second.status, 200, second.message);
  db.at(new Date(Date.parse(second.session.starts_at) - 3 * 36e5).toISOString());
  const gone = await call("delete", { id: second.session.id }, "tok-b");
  assert.equal(gone.status, 200, gone.message);
  const row = db.tables.lift_sessions.find((x) => x.id === second.session.id);
  assert.equal(row.status, "cancelled");
  assert.equal(row.cancelled_at, new Date(db.now()).toISOString(), "cancelled_at is the shared clock");
});

await test("LS-D21 no edge file reads the wall clock outside clock.ts, and the shared rule helpers are always handed now", async () => {
  const root = fileURLToPath(new URL("../functions/", import.meta.url));
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  // the .ts edge code and the shared .js rule files it imports (gyms-data.js is data only)
  const files = walk(root).filter((f) => /\.(ts|js)$/.test(f) && !f.endsWith("gyms-data.js"));
  assert.ok(files.length >= 6, "found the edge files");
  const bad = [];
  // the rule files shared with the page (levels.js, workouts.js) default to the wall clock, so the edge code passes `now`
  const HELPERS = ["reviewOpen", "checkSession", "whenLabel", "todayIn", "checkWorkout", "upcoming"];
  for (const f of files) {
    const name = relative(root, f), src = readFileSync(f, "utf8");
    if (name === join("_shared", "clock.ts")) continue;
    // Date.now, Date.now (), new Date, (new Date), new Date() — but not new Date(x)
    src.split("\n").forEach((line, i) => {
      if (f.endsWith(".js") && /\bnow = new Date\(\)/.test(line)) return; // the page-side default parameter; the edge always passes now
      if (/\bDate\s*\.\s*now\b|\bnew\s+Date\b(?!\s*\(\s*[^)\s])/.test(line)) bad.push(`${name}:${i + 1} ${line.trim()}`);
    });
    for (const h of HELPERS) {
      for (const m of src.matchAll(new RegExp(`\\b${h}\\(`, "g"))) {
        let depth = 1, j = m.index + m[0].length;
        while (depth && j < src.length) { const c = src[j++]; if (c === "(") depth++; else if (c === ")") depth--; }
        const args = src.slice(m.index + m[0].length, j - 1);
        if (!/\bnow(Date\(\)|\b)/.test(args)) bad.push(`${name}: ${h}(${args}) without now`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

/* ════════════ presence (Slice LK1b): SPEC 2.5, 3.2 pulse, 7.2 #71-#78, #93-#95, #98 ════════════ */
const pulse = (tok, body = {}) => call("pulse", body, tok);
const listed = (r, id) => r.people.find((p) => p.id === id);
const freshPresence = (at = "2027-04-01T17:00:00.000Z") => {
  db.realTime(); db.at(at);
  for (const t of ["request_log", "lifter_presence", "lift_connections", "lift_partners", "lift_sessions", "sent_messages"]) db.tables[t] = [];
  for (const l of db.tables.lifters ?? []) Object.assign(l, { level: null, banned_at: null, home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null, tz: "" });
};

await test("LS7.2#71 signed out: pulse answers the counts only (no people, no me, no inbox) and writes nothing", async () => {
  freshPresence();
  await pulse("tok-a", { set: "online" });
  const before = JSON.stringify(db.tables.lifter_presence);
  const r = await pulse(null, { set: "gym", gym: "Iron Works" });
  assert.equal(r.status, 200);
  assert.deepEqual([r.people, r.me, r.inbox, r.counts], [[], null, null, { online: 1, gym: 0, spot: 0 }]);
  assert.ok(Date.parse(r.now) === db.now(), "now is the server's clock");
  assert.equal(JSON.stringify(db.tables.lifter_presence), before, "a visitor's set writes nothing");
});

await test("LS7.2#72 two members who picked Online see each other with exactly id, name, level, status, gym, until; nobody sees themselves", async () => {
  freshPresence();
  await pulse("tok-a", { set: "online" }); await pulse("tok-b", { set: "online" });
  const a = await pulse("tok-a"), b = await pulse("tok-b");
  assert.deepEqual(a.people.map((p) => p.id), [B]); assert.deepEqual(b.people.map((p) => p.id), [A]);
  assert.deepEqual(Object.keys(a.people[0]).sort(), ["gym", "id", "level", "name", "status", "until"]);
  assert.deepEqual(a.people[0], { id: B, name: "Ben P.", level: null, status: "online", gym: "", until: null });
  assert.equal(a.me.status, "online"); assert.equal(a.me.picked, true);
  assert.ok(!JSON.stringify(a).includes("ben@example.com"), "never an email");
});

await test("LS7.2#73 set gym: no gym → 400, a phone number as the gym → 400, \"Iron Works\" → At the gym for 90 minutes", async () => {
  freshPresence();
  const none = await pulse("tok-a", { set: "gym" });
  assert.equal(none.status, 400); assert.equal(none.message, "Which gym? Pick it from the list or type its name.");
  const phone = await pulse("tok-a", { set: "gym", gym: "Gym 714 555 0134" });
  assert.equal(phone.status, 400); assert.match(phone.message, /Take out/);
  const ok = await pulse("tok-a", { set: "gym", gym: "Iron Works" });
  assert.equal(ok.status, 200, ok.message);
  assert.equal(ok.me.status, "gym"); assert.equal(ok.me.gym, "Iron Works");
  assert.equal(Date.parse(ok.me.until) - db.now(), PRESENCE.gymMin * 60000);
  assert.equal(db.tables.lifter_presence.find((r) => r.lifter_id === A).gym_key, "tx:iron works", "the server keyed it (placeFrom)");
});

await test("LS7.2#74 a spotter ask ends on the server: 45 min, then At the gym, then gone at 90 with no heartbeat", async () => {
  freshPresence();
  await pulse("tok-b", { set: "gym", gym: "Iron Works" });   // B shares the gym, so B may see where A is
  const r = await pulse("tok-a", { set: "spot", gym: "Iron Works" });
  assert.equal(r.me.status, "spot"); assert.equal(Date.parse(r.me.until) - db.now(), 45 * 60000);
  assert.equal(listed(await pulse("tok-b"), A).status, "spot");
  db.tick(46);
  assert.equal(listed(await pulse("tok-b"), A).status, "gym", "the ask ended by itself; At the gym is left");
  db.tick(45);
  assert.equal(listed(await pulse("tok-b"), A), undefined, "91 minutes on, no heartbeat: gone");
});

await test("LS7.2#75 Hide me: the others stop listing them and the counts drop", async () => {
  freshPresence();
  await pulse("tok-a", { set: "online" }); await pulse("tok-b", { set: "online" });
  assert.equal((await pulse("tok-b")).counts.online, 2);
  const h = await pulse("tok-a", { set: "hidden" });
  assert.equal(h.me.status, "hidden"); assert.equal(h.me.hidden, true);
  const b = await pulse("tok-b");
  assert.equal(listed(b, A), undefined); assert.equal(b.counts.online, 1);
});

await test("LS7.2#76 the last heartbeat 151 s ago: no longer listed", async () => {
  freshPresence();
  await pulse("tok-a", { set: "online" }); await pulse("tok-b", { set: "online" });
  db.tick(149 / 60);
  assert.ok(listed(await pulse("tok-b"), A), "149 s: still on");
  db.tick(2 / 60);
  assert.equal(listed(await pulse("tok-b"), A), undefined, "151 s: off");
});

await test("LS7.2#77 a banned viewer gets the counts only; a banned member with a live status isn't listed; a banned member can still hide", async () => {
  freshPresence();
  await pulse("tok-a", { set: "gym", gym: "Iron Works" }); await pulse("tok-b", { set: "online" });
  db.tables.lifters.find((l) => l.id === B).banned_at = new Date(db.now()).toISOString();
  const b = await pulse("tok-b");
  assert.deepEqual([b.people, b.me], [[], null]); assert.equal(b.counts.gym, 1);
  db.tables.lifters.find((l) => l.id === A).banned_at = new Date(db.now()).toISOString();
  db.tables.lifters.find((l) => l.id === B).banned_at = null;
  const seen = await pulse("tok-b");
  assert.equal(listed(seen, A), undefined); assert.equal(seen.counts.gym, 0);
  const no = await pulse("tok-a", { set: "gym", gym: "Forge Barbell Club" });
  assert.equal(no.status, 403); assert.match(no.message, /can't post or join right now/);
  assert.equal(db.tables.lifter_presence.find((r) => r.lifter_id === A).gym, "Iron Works", "a banned member's set is not written");
  assert.equal((await pulse("tok-a", { set: "hidden" })).status, 200);
  assert.equal(db.tables.lifter_presence.find((r) => r.lifter_id === A).hidden, true, "backing out is always allowed");
});

await test("LS7.2#78 the brake: the 31st heartbeat in a minute still answers and writes nothing, but a 31st Hide me or sign-out goes through; LS7.2#107 (tooMany half) the 21st set in 10 min is 429, and db.tick(11) lets it through", async () => {
  freshPresence();
  await pulse("tok-a", { set: "online" });
  for (let i = 0; i < 29; i++) assert.equal((await pulse("tok-a")).code, "ok");
  const row = () => db.tables.lifter_presence.find((r) => r.lifter_id === A);
  const seen = row().seen_at;
  db.tick(0.2);
  const r = await pulse("tok-a");
  assert.equal(r.status, 200); assert.equal(r.code, "slow"); assert.equal(row().seen_at, seen, "seen_at unchanged");
  db.tick(1);
  assert.equal((await pulse("tok-a")).code, "ok", "the next minute writes again");
  // backing out is never held by the brake: the 31st write as Hide me hides, and signing out drops off the list
  for (let i = 0; i < 29; i++) await pulse("tok-a");
  assert.equal((await pulse("tok-a")).code, "slow");
  const hid = await pulse("tok-a", { set: "hidden" });
  assert.equal(hid.status, 200); assert.equal(hid.code, "ok"); assert.equal(hid.me.status, "hidden");
  assert.equal(listed(await pulse("tok-b"), A), undefined, "B no longer lists A");
  db.tick(1.1);
  await pulse("tok-a", { set: "online" });
  for (let i = 0; i < 29; i++) await pulse("tok-a");
  const gone = await pulse("tok-a", { set: "away" });
  assert.equal(gone.code, "ok", "signing out is never held");
  assert.equal(listed(await pulse("tok-b"), A), undefined, "B no longer lists A after the away");
  freshPresence();
  for (let i = 0; i < 20; i++) { assert.equal((await pulse("tok-b", { set: i % 2 ? "online" : "hidden" })).status, 200); }
  for (let i = 0; i < 20; i++) assert.equal((await pulse("tok-b", { set: "online" })).status, i < 10 ? 200 : 429, `set ${i + 1}`);
  freshPresence();
  for (let i = 0; i < 20; i++) { assert.equal((await pulse("tok-b", { set: "online" })).status, 200, `set ${i + 1}`); db.tick(0.1); }
  const busy = await pulse("tok-b", { set: "online" });
  assert.equal(busy.status, 429); assert.match(busy.message, /few minutes/);
  assert.equal((await pulse("tok-b", { set: "hidden" })).status, 200, "hiding never waits");
  assert.equal((await pulse("tok-b")).status, 200, "nor does a heartbeat");
  db.tick(11);
  assert.equal((await pulse("tok-b", { set: "online" })).status, 200, "11 minutes on the shared clock");
});

await test("LS7.2#93 where someone is shows only to: a home gym held 7 days, the same live gym, a connection, a session within 12 h; the rest see Online", async () => {
  freshPresence();
  // A is At the gym at Iron Works
  await pulse("tok-a", { set: "gym", gym: "Iron Works" });
  // B: home gym "iron works" (typed differently, same key), held 8 days; W: the same home gym set yesterday
  await call("profile_save", { home_gym: "iron works" }, "tok-b");
  db.tables.lifters.find((l) => l.id === B).home_gym_since = new Date(db.now() - 8 * 864e5).toISOString();
  db.tick(11);
  await call("profile_save", { home_gym: "Iron Works" }, "tok-w");
  // C is at another gym; D is a connection; E joined A's session that starts in 3 hours
  await pulse("tok-c", { set: "gym", gym: "Forge Barbell Club" });
  await pulse("tok-d"); await pulse("tok-e");
  db.tables.lift_connections.push({ requester_id: A, addressee_id: D, status: "accepted", note: "", created_at: new Date(db.now()).toISOString() });
  const sid = "5e550000-0000-4000-8000-000000000093";
  db.tables.lift_sessions.push({ id: sid, host_id: A, status: "open", hidden_at: null, starts_at: new Date(db.now() + 3 * 36e5).toISOString(), gym: "Iron Works", focus: "Legs" });
  db.tables.lift_partners.push({ session_id: sid, lifter_id: E, joined_at: new Date(db.now()).toISOString() });
  for (const [tok, sees] of [["tok-b", true], ["tok-d", true], ["tok-e", true], ["tok-c", false], ["tok-w", false]]) {
    const a = listed(await pulse(tok), A);
    if (sees) { assert.equal(a.status, "gym", tok); assert.equal(a.gym, "Iron Works", tok); assert.ok(a.until, tok); }
    else assert.deepEqual(a, { id: A, name: "Ana R.", level: null, status: "online", gym: "", until: null }, tok);
  }
  // the session moves to 13 hours away: E no longer sees it; C moves to Iron Works: C sees it at once (mutual)
  db.tables.lift_sessions[0].starts_at = new Date(db.now() + 13 * 36e5).toISOString();
  assert.equal(listed(await pulse("tok-e"), A).gym, "", "a session 13 hours away");
  db.tick(11);
  assert.equal(listed(await pulse("tok-c", { set: "gym", gym: "Iron Works" }), A).gym, "Iron Works", "my own live status there");
});

await test("LS7.2#94 a member who never picked a status is neither listed nor counted; after Online, they are", async () => {
  freshPresence();
  await pulse("tok-b", { set: "online" });
  const first = await pulse("tok-a");
  assert.equal(first.me.status, "hidden"); assert.equal(first.me.picked, false);
  let b = await pulse("tok-b");
  assert.equal(listed(b, A), undefined); assert.equal(b.counts.online, 1);
  await pulse("tok-a", { set: "online" });
  b = await pulse("tok-b");
  assert.ok(listed(b, A)); assert.equal(b.counts.online, 2);
});

await test("LS7.2#95 changing gyms is 1 per 10 minutes (shared with the home gym): another gym 2 min later is 429, 11 min later ok; the same gym and my home gym never wait", async () => {
  freshPresence();
  assert.equal((await pulse("tok-a", { set: "gym", gym: "Iron Works" })).status, 200, "the first gym");
  db.tick(2);
  const again = await pulse("tok-a", { set: "spot", gym: "Iron Works" });
  assert.equal(again.status, 200, "the same gym is not a change");
  const other = await pulse("tok-a", { set: "gym", gym: "Anvil Strength Lab" });
  assert.equal(other.status, 429); assert.equal(other.message, "You just changed gyms. Try again in a few minutes.");
  assert.equal(db.tables.lifter_presence.find((r) => r.lifter_id === A).gym, "Iron Works", "nothing saved");
  db.tick(11);
  assert.equal((await pulse("tok-a", { set: "gym", gym: "Anvil Strength Lab" })).status, 200);
  // LS7.2#102 (pulse half): a home gym change counts too, and my home gym is never a new place
  db.tick(11);
  assert.equal((await call("profile_save", { home_gym: "Forge Barbell Club" }, "tok-a")).status, 200);
  db.tick(1);
  assert.equal((await pulse("tok-a", { set: "gym", gym: "Iron Works" })).status, 429, "shared with profile_save");
  assert.equal((await pulse("tok-a", { set: "gym", gym: "Forge Barbell Club" })).status, 200, "my home gym is one tap");
});

await test("LS7.2#98 Hide me survives signing out; a visible member who signs out drops off at once and comes back on their next heartbeat", async () => {
  freshPresence();
  await pulse("tok-b", { set: "online" });
  await pulse("tok-a", { set: "online" }); await pulse("tok-a", { set: "hidden" }); await pulse("tok-a", { set: "away" });
  assert.equal(listed(await pulse("tok-b"), A), undefined);
  const back = await pulse("tok-a");
  assert.equal(back.me.hidden, true, "still hidden after signing in again");
  assert.equal(listed(await pulse("tok-b"), A), undefined);
  await pulse("tok-a", { set: "gym", gym: "Iron Works" });
  await pulse("tok-a", { set: "away" });
  const b = await pulse("tok-b");
  assert.equal(listed(b, A), undefined, "no 150-second tail, and At the gym is cleared");
  await pulse("tok-a");
  assert.equal(listed(await pulse("tok-b"), A).status, "online", "listed again without a new choice");
});

await test("LS7.2#99 (pulse half) a valid tz is stored; a made-up one is ignored", async () => {
  freshPresence();
  await pulse("tok-a", { tz: "Europe/Berlin" });
  assert.equal(db.tables.lifters.find((l) => l.id === A).tz, "Europe/Berlin");
  assert.equal((await pulse("tok-a", { tz: "nope" })).status, 200);
  assert.equal(db.tables.lifters.find((l) => l.id === A).tz, "Europe/Berlin");
});

await test("LS-I9 only presence_pulse writes lifter_presence: no edge file inserts, updates or deletes it", async () => {
  const root = fileURLToPath(new URL("../functions/", import.meta.url));
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const bad = walk(root).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(f, "utf8").matchAll(/from\("lifter_presence"\)[^;]*?\.(insert|update|delete|upsert)\(/g)].map((m) => relative(root, f) + " " + m[1]));
  assert.deepEqual(bad, []);
  assert.ok(readFileSync(join(root, "spotme/index.ts"), "utf8").includes('db.rpc("presence_pulse"'), "the action calls the function");
});

console.log(`lock-in: ${passed} tests passed`);
