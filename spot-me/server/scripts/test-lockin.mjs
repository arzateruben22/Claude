// Spot Me lock-in tests (SPEC 7.2): the edge functions and the mock database on one clock. Later slices add the
// request, lock, check-in and review machines here; LK1a starts it with the clock itself (SPEC D21, 7.4).
//
//   npm test        (or: node --import ./server/scripts/test-policy/register.mjs server/scripts/test-lockin.mjs)

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { ymdIn, REVIEW_LIMITS, PRESENCE, noticeLine, repostOf, isInstant } from "../functions/_shared/levels.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com", CRON_KEY: "k".repeat(32) };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const net = makeNet();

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
await import("../functions/spotme-train/index.ts");
const [spotme, train] = handlers;

const call = async (action, body = {}, tok, fn = spotme) => {
  const res = await fn(new Request("https://x/functions/v1/spotme", {
    method: "POST", headers: { "Content-Type": "application/json", ...(tok ? { Authorization: `Bearer ${tok}` } : {}) }, body: JSON.stringify({ action, ...body }),
  }));
  // the HTTP status wins the `status` key; the body is also kept whole (join answers its own `status: "requested"`)
  const json = await res.json();
  return { ...json, status: res.status, json };
};
let passed = 0;
/** The cron's answer, cut to the two counts the older tests check (LK8 added swept, alerted, reconciled, emailed, …). */
const rr = (r) => ({ reminded: r.reminded, refreshed: r.refreshed });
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

await test("LS7.2#107 the board filter, the review window (both checked in at T-10, db.tick to T+1: review 200) and call-off read the shared clock", async () => {
  db.tables.request_log = [];
  const tomorrow = ymdIn(new Date(Date.now() + 864e5), "UTC");
  const posted = await call("post", { session: { level: "intermediate", gym: "Iron Works", date: tomorrow, start_min: 18 * 60, focus: "Legs", partners_wanted: 2, note: "Squats", tz: "UTC" } }, "tok-a");
  assert.equal(posted.status, 200, posted.message);
  const s = posted.session, T = Date.parse(s.starts_at);
  assert.equal((await call("join", { id: s.id }, "tok-b")).status, 200);
  assert.equal((await call("lock", { id: s.id, lifter: B }, "tok-a")).status, 200, "the host locks Ben in (a request alone pairs nobody)");
  const onBoard = async () => (await call("board", {}, "tok-b")).sessions.some((x) => x.id === s.id);

  db.at(new Date(T - 10 * 60e3).toISOString());
  for (const tok of ["tok-a", "tok-b"]) assert.equal((await call("checkin", { id: s.id }, tok)).status, 200, `${tok} checks in at T-10`);
  db.tick(9);
  assert.ok(await onBoard(), "a minute before: on the board");
  const early = await call("review", { session_id: s.id, subject_id: A, outcome: "great" }, "tok-b");
  assert.equal(early.status, 409); assert.equal(early.message, "You can review once the session has started.");

  db.tick(2);
  assert.ok(!(await onBoard()), "a minute after: off the board");
  const off = await call("delete", { id: s.id }, "tok-a");
  assert.equal(off.status, 409); assert.equal(off.message, "It's already started. Say how it went in the review.");
  assert.equal((await call("review", { session_id: s.id, subject_id: A, outcome: "great" }, "tok-b")).status, 200, "LS7.2#107 (review half) both checked in: the review opens at T on the shared clock");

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

await test("LS7.2#72 two members who picked Online see each other with exactly id, name, level, mood, status, gym, until; nobody sees themselves", async () => {
  freshPresence();
  await pulse("tok-a", { set: "online" }); await pulse("tok-b", { set: "online" });
  const a = await pulse("tok-a"), b = await pulse("tok-b");
  assert.deepEqual(a.people.map((p) => p.id), [B]); assert.deepEqual(b.people.map((p) => p.id), [A]);
  assert.deepEqual(Object.keys(a.people[0]).sort(), ["gym", "id", "level", "mood", "name", "status", "until"]);
  assert.deepEqual(a.people[0], { id: B, name: "Ben P.", level: null, mood: null, status: "online", gym: "", until: null });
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
    else assert.deepEqual(a, { id: A, name: "Ana R.", level: null, mood: null, status: "online", gym: "", until: null }, tok);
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

await test("LS7.2#92 LS-I9 only the SQL functions write lift_partners, session_checkins, session_late, lift_asks, lifter_presence: no edge file inserts, updates, upserts or deletes them", async () => {
  const root = fileURLToPath(new URL("../functions/", import.meta.url));
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const re = /from\("(lift_partners|session_checkins|session_late|lift_asks|lifter_presence)"\)[^;]*?\.(insert|update|delete|upsert)\(/g;
  const bad = walk(root).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(f, "utf8").matchAll(re)].map((m) => relative(root, f) + " " + m[1] + " " + m[2]));
  assert.deepEqual(bad, []);
  const src = readFileSync(join(root, "spotme/index.ts"), "utf8");
  assert.ok(src.includes('db.rpc("presence_pulse"'), "pulse calls the function");
  for (const fn of ["lift_post", "lift_join", "lift_lock", "lift_drop", "lift_call_off", "lift_edit", "lift_sweep"]) assert.ok(src.includes(`"${fn}"`), fn);
});

/* ── request and lock (SPEC 7.2 #1-#23, slice LK2b): the real `spotme` actions on the twins of the SQL functions ── */
const NOW0 = "2027-05-03T12:00:00.000Z";
let seq = 0;
const lockStart = async () => {
  db.tables.lift_sessions = []; db.tables.lift_partners = []; db.tables.lift_notices = []; db.tables.request_log = []; db.tables.lift_asks = [];
  db.at(NOW0);
  for (const t of ["tok-a", "tok-b", "tok-c", "tok-d", "tok-e", "tok-w"]) await call("board", {}, t);
  // accounts older than a day (the new-account rule of GC Δ L23 has its own test)
  for (const l of db.tables.lifters) { l.created_at = "2027-01-01T00:00:00.000Z"; l.banned_at = null; l.sex = l.sex ?? null; l.onboarded_at = "2027-01-01T00:00:00.000Z"; l.asks_from = "everyone"; }
  net.emails.length = 0;
};
/** A board session hosted by `host`, starting `mins` from now (a request session unless instant). */
const mk = (host, mins = 300, o = {}) => {
  const id = `5e55${String(++seq).padStart(4, "0")}-0000-4000-8000-000000000000`;
  const at = new Date(db.now() + mins * 60000);
  db.tables.lift_sessions.push({ id, host_id: host, level: "intermediate", gym: "Iron Works", gym_id: null, gym_key: "tx:iron works", date: at.toISOString().slice(0, 10),
    start_min: at.getUTCHours() * 60 + at.getUTCMinutes(), tz: "UTC", starts_at: at.toISOString(), focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone",
    status: "open", hidden_at: null, visibility: "board", instant: false, cancel_code: null, origin: "post", created_at: new Date(db.now() - 864e5).toISOString(), updated_at: new Date(db.now() - 864e5).toISOString(), ...o });
  return id;
};
const rowOf = (sid, who) => db.tables.lift_partners.find((p) => p.session_id === sid && p.lifter_id === who);
const noticesTo = (who, kind) => db.tables.lift_notices.filter((n) => n.lifter_id === who && (!kind || n.kind === kind));
const lockedRow = (sid, who) => db.tables.lift_partners.push({ session_id: sid, lifter_id: who, joined_at: new Date(db.now()).toISOString(), status: "locked",
  requested_at: new Date(db.now()).toISOString(), locked_at: new Date(db.now()).toISOString(), ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });

await test("LS7.2#1 a request session: Spot me is a request; the host gets request_new and an answer card in sessions", async () => {
  await lockStart();
  const sid = mk(A);
  const j = await call("join", { id: sid }, "tok-b");
  assert.equal(j.status, 200, j.message); assert.equal(j.json.status, "requested");
  assert.deepEqual(j.session.partners, []); assert.equal(j.session.my, "requested"); assert.equal(j.session.joined, false);
  assert.equal(noticesTo(A, "request_new").length, 1);
  assert.equal(noticesTo(A, "request_new")[0].ref, `${sid}:${B}`);
  const inbox = await call("sessions", {}, "tok-a");
  assert.equal(inbox.answer.length, 1); assert.equal(inbox.answer[0].type, "request"); assert.equal(inbox.answer[0].from.id, B); assert.equal(inbox.answer[0].from.name, "Ben P.");
  assert.equal(inbox.todo, 1); assert.equal(inbox.hosting.id, sid); assert.equal(inbox.hosting.requests, 1);
  const mine = await call("sessions", {}, "tok-b");
  assert.equal(mine.waiting.length, 1); assert.equal(mine.waiting[0].session.id, sid);
});

await test("LS7.2#2 asking twice: the same answer, one row, one notice", async () => {
  await lockStart();
  const sid = mk(A);
  await call("join", { id: sid }, "tok-b");
  const again = await call("join", { id: sid }, "tok-b");
  assert.equal(again.status, 200); assert.equal(again.json.status, "requested");
  assert.equal(db.tables.lift_partners.filter((p) => p.session_id === sid).length, 1);
  assert.equal(noticesTo(A, "request_new").length, 1);
});

await test("LS7.2#3 GC-S1 a Test Day locks you in at once and the host is told `joined`; LS7.2#41 a post under 2 hours away is instant (scan#30: a spotter post fills on the first tap)", async () => {
  await lockStart();
  const sid = mk(A, 600, { focus: "Test day", instant: true, partners_wanted: 4 });
  const j = await call("join", { id: sid }, "tok-b");
  assert.equal(j.json.status, "locked"); assert.equal(j.session.joined, true); assert.deepEqual(j.session.partners.map((p) => p.id), [B]);
  assert.equal(noticesTo(A, "joined").length, 1); assert.equal(noticesTo(A, "request_new").length, 0);
  assert.match(net.emails.find((m) => m.to === "ana@example.com").subject, /Ben P\. joined your Test day session/);
  // a post 90 minutes away, through the real `post` action (a listed gym: GC-S1's label and key on the new lift_post)
  const p = await call("post", { session: { level: "intermediate", gym: "Iron Works", date: "2027-05-03", start_min: 13 * 60 + 30, focus: "Push", partners_wanted: 1, note: "Need a spotter now.", tz: "UTC" } }, "tok-c");
  assert.equal(p.status, 200, p.message); assert.equal(p.session.instant, true); assert.equal(p.session.closes_at, null);
  assert.equal((await call("join", { id: p.session.id }, "tok-d")).json.status, "locked", "the first to tap gets the spot");
  assert.equal((await call("join", { id: p.session.id }, "tok-e")).status, 409, "full");
});

await test("LS7.2#4 a banned member: join, lock, post and decline answer the standing sentence; nothing is written", async () => {
  await lockStart();
  const sid = mk(A), own = mk(C);
  await call("join", { id: own }, "tok-b");
  db.tables.lifters.find((l) => l.id === C).banned_at = new Date(db.now()).toISOString();
  const before = JSON.stringify([db.tables.lift_partners, db.tables.lift_sessions]);
  for (const [action, body] of [["join", { id: sid }], ["lock", { id: own, lifter: B }], ["decline", { id: own, lifter: B }], ["post", { session: { level: "beginner", gym: "Forge", date: "2027-05-05", start_min: 600, focus: "Legs", partners_wanted: 1, tz: "UTC" } }]]) {
    const r = await call(action, body, "tok-c");
    assert.equal(r.status, 403, action); assert.match(r.message, /can't post or join right now/, action);
  }
  assert.equal(JSON.stringify([db.tables.lift_partners, db.tables.lift_sessions]), before, "nothing written");
});

await test("LS7.2#5 no token: every write and the inbox are 401", async () => {
  await lockStart();
  const sid = mk(A);
  for (const action of ["join", "lock", "decline", "cancel", "leave", "delete", "edit", "post", "sessions", "seen"]) {
    assert.equal((await call(action, { id: sid, lifter: B, session: {} })).status, 401, action);
  }
});

await test("LS7.2#6 a women-only session: a man and a member with no sex set get 403; a woman's Spot me is a request", async () => {
  await lockStart();
  db.tables.lifters.find((l) => l.id === C).sex = "male";
  db.tables.lifters.find((l) => l.id === D).sex = "female";
  const sid = mk(W, 300, { open_to: "women" });
  for (const t of ["tok-c", "tok-e"]) { const r = await call("join", { id: sid }, t); assert.equal(r.status, 403, t); assert.match(r.message, /one group only/); }
  assert.equal((await call("join", { id: sid }, "tok-d")).json.status, "requested");
});

await test("LS7.2#7 #8 #9 the host can't join their own; a 1-spot session with someone locked in is full; 59 minutes before, requests have closed", async () => {
  await lockStart();
  const own = mk(A);
  const h = await call("join", { id: own }, "tok-a");
  assert.equal(h.status, 409); assert.equal(h.message, "You're hosting this one.");
  const one = mk(W, 400); lockedRow(one, D);
  const f = await call("join", { id: one }, "tok-c");
  assert.equal(f.status, 409); assert.equal(f.message, "This session is full.");
  const soon = mk(E, 59);
  const c = await call("join", { id: soon }, "tok-c");
  assert.equal(c.status, 409); assert.equal(c.message, "Requests for this one have closed. It starts within the hour.");
});

await test("LS7.2#10 the host moved it: Spot me with the old time answers moved and writes no row", async () => {
  await lockStart();
  const sid = mk(A);
  const shown = db.tables.lift_sessions.find((x) => x.id === sid).starts_at;
  const ed = await call("edit", { id: sid, session: { level: "intermediate", gym: "Iron Works", date: "2027-05-03", start_min: 19 * 60, focus: "Legs", partners_wanted: 1, tz: "UTC" } }, "tok-a");
  assert.equal(ed.status, 200, ed.message);
  const r = await call("join", { id: sid, seen: shown }, "tok-b");
  assert.equal(r.status, 409); assert.equal(r.message, "Ana R. just moved this to Today 7:00 PM. Still want it?");
  assert.equal(rowOf(sid, B), undefined);
  assert.equal((await call("join", { id: sid, seen: ed.session.starts_at }, "tok-b")).json.status, "requested", "with the new time it goes through");
});

await test("LS7.2#11 six waiting: a seventh is crowded; five of my requests waiting: a sixth is too_many", async () => {
  await lockStart();
  const extra = [];
  for (let i = 1; i <= 7; i++) {
    const id = `77777777-7777-4777-8777-00000000000${i}`;
    users[`tok-x${i}`] = { id, email: `x${i}@example.com`, user_metadata: { name: `Extra ${i}` } };
    await call("board", {}, `tok-x${i}`);
    db.tables.lifters.find((l) => l.id === id).created_at = "2027-01-01T00:00:00.000Z";
    extra.push(id);
  }
  const sid = mk(A, 300, { partners_wanted: 4 });
  for (let i = 1; i <= 6; i++) assert.equal((await call("join", { id: sid }, `tok-x${i}`)).json.status, "requested", `x${i}`);
  const crowded = await call("join", { id: sid }, "tok-x7");
  assert.equal(crowded.status, 409); assert.equal(crowded.message, "A few people are already waiting on this one. Try another, or look again later.");
  const hosts = [C, D, E, W, ...extra.slice(0, 2)];
  const sids = hosts.map((h, i) => mk(h, 300 + i * 120));
  for (let i = 0; i < 5; i++) assert.equal((await call("join", { id: sids[i] }, "tok-b")).json.status, "requested", `request ${i + 1}`);
  const many = await call("join", { id: sids[5] }, "tok-b");
  assert.equal(many.status, 409); assert.equal(many.message, "You have 5 requests waiting. Withdraw one first.");
});

await test("LS7.2#12 locked in at 6:00: a 7:00 session is busy (named by my own time), a 7:30 one is a request", async () => {
  await lockStart();
  const six = mk(A, 360); lockedRow(six, B);
  const seven = mk(C, 420), half = mk(D, 450);
  const r = await call("join", { id: seven }, "tok-b");
  assert.equal(r.status, 409); assert.equal(r.message, "You're locked in at Today 6:00 PM then. You can't be in two places.");
  assert.equal((await call("join", { id: half }, "tok-b")).json.status, "requested");
});

await test("LS7.2#13 only the host locks; the lock tells the requester and puts them in partners", async () => {
  await lockStart();
  const sid = mk(A);
  await call("join", { id: sid }, "tok-b");
  const no = await call("lock", { id: sid, lifter: B }, "tok-c");
  assert.equal(no.status, 403); assert.equal(no.message, "Only the host can lock people in.");
  net.emails.length = 0;
  const ok = await call("lock", { id: sid, lifter: B }, "tok-a");
  assert.equal(ok.status, 200, ok.message); assert.deepEqual(ok.session.partners.map((p) => p.id), [B]);
  assert.equal(rowOf(sid, B).status, "locked");
  const n = noticesTo(B, "locked");
  assert.equal(n.length, 1); assert.equal(n[0].ref, `${sid}:${B}:${Math.floor(Date.parse(rowOf(sid, B).requested_at) / 1000)}`);
  assert.deepEqual(net.emails.map((m) => [m.to, m.subject]), [["ben@example.com", "Locked in: Legs with Ana R., Mon, May 3 · 5:00 PM UTC"]]);
  assert.equal((await call("board", {}, "tok-c")).sessions.find((x) => x.id === sid).partners[0].name, "Ben P.");
});

await test("LS7.2#14 three requests for one spot: the host locks one, the other two close as filled and are told once", async () => {
  await lockStart();
  const sid = mk(A);
  for (const t of ["tok-b", "tok-c", "tok-d"]) await call("join", { id: sid }, t);
  const r = await call("lock", { id: sid, lifter: C }, "tok-a");
  assert.equal(r.closed, 2);
  for (const who of [B, D]) {
    assert.deepEqual([rowOf(sid, who).status, rowOf(sid, who).end_code], ["expired", "filled"]);
    assert.equal(noticesTo(who, "request_closed").length, 1); assert.equal(noticesTo(who, "request_closed")[0].facts.why, "filled");
  }
  assert.deepEqual((await call("sessions", {}, "tok-a")).answer, []);
});

await test("LS7.2#15 at T-59 the host's lock answers expired and the row is written expired, timeout", async () => {
  await lockStart();
  const sid = mk(A, 120);
  await call("join", { id: sid }, "tok-b");
  db.tick(61);
  const r = await call("lock", { id: sid, lifter: B }, "tok-a");
  assert.equal(r.status, 409); assert.equal(r.message, "That request ran out. Requests close an hour before the start.");
  assert.deepEqual([rowOf(sid, B).status, rowOf(sid, B).end_code], ["expired", "timeout"]);
});

await test("LS7.2#16 #22 a withdrawn request: no notice to the host, the host's lock answers isn't waiting, and B may ask again", async () => {
  await lockStart();
  const sid = mk(A);
  await call("join", { id: sid }, "tok-b");
  const w = await call("cancel", { id: sid, only: "requested" }, "tok-b");
  assert.equal(w.status, 200, w.message); assert.equal(w.late, false);
  assert.deepEqual([rowOf(sid, B).status, rowOf(sid, B).end_code], ["cancelled", "withdrawn"]);
  assert.deepEqual(noticesTo(A).map((n) => n.kind), ["request_new"], "nothing but the first request");
  const r = await call("lock", { id: sid, lifter: B }, "tok-a");
  assert.equal(r.status, 409); assert.equal(r.message, "Ben P. isn't waiting any more.");
  assert.equal((await call("join", { id: sid }, "tok-b")).json.status, "requested");
});

await test("LS7.2#17 B asked two overlapping sessions: the first lock closes the other (busy); B is locked once", async () => {
  await lockStart();
  const s1 = mk(A, 300), s2 = mk(C, 330);
  await call("join", { id: s1 }, "tok-b"); await call("join", { id: s2 }, "tok-b");
  assert.equal((await call("lock", { id: s1, lifter: B }, "tok-a")).status, 200);
  assert.deepEqual([rowOf(s2, B).status, rowOf(s2, B).end_code], ["expired", "busy"]);
  assert.equal(noticesTo(B, "request_closed")[0].facts.why, "busy");
  assert.match((await call("sessions", {}, "tok-b")).recent[0].line, /^Closed: you're locked in with Ana R\. at that time\.$/);
  assert.equal((await call("lock", { id: s2, lifter: B }, "tok-c")).status, 409);
  assert.equal(db.tables.lift_partners.filter((p) => p.lifter_id === B && p.status === "locked").length, 1);
});

await test("LS7.2#18 B's own post at 6:00 with D waiting: locked in at 6:30 elsewhere, B's post comes down, D and B are told", async () => {
  await lockStart();
  const own = mk(B, 360), other = mk(A, 390);
  await call("join", { id: own }, "tok-d");
  await call("join", { id: other }, "tok-b");
  assert.equal((await call("lock", { id: other, lifter: B }, "tok-a")).status, 200);
  const post = db.tables.lift_sessions.find((x) => x.id === own);
  assert.deepEqual([post.status, post.cancel_code], ["cancelled", "busy"]);
  assert.equal(noticesTo(D, "request_closed").length, 1); assert.equal(noticesTo(D, "request_closed")[0].facts.why, "session_off");
  assert.equal(noticesTo(B, "cleared").length, 1);
  const line = (await call("sessions", {}, "tok-b")).recent.find((n) => n.kind === "cleared").line;
  assert.equal(line, "Your Today 6:00 PM post came down because you're locked in with Ana R. then.");
});

await test("LS7.2#19 a 1-spot session: lock B, then C answers that spot is taken; never two locked", async () => {
  await lockStart();
  const sid = mk(A);
  await call("join", { id: sid }, "tok-b"); await call("join", { id: sid }, "tok-c");
  await call("lock", { id: sid, lifter: B }, "tok-a");
  const r = await call("lock", { id: sid, lifter: C }, "tok-a");
  assert.equal(r.status, 409); assert.equal(r.message, "That spot is taken. Raise the spots if you want both.");
  assert.equal(db.tables.lift_partners.filter((p) => p.session_id === sid && p.status === "locked").length, 1);
});

await test("LS7.2#20 Not this time: the row is declined, B is told in-app only, and B can't ask again", async () => {
  await lockStart();
  const sid = mk(A);
  await call("join", { id: sid }, "tok-b");
  net.emails.length = 0;
  const d = await call("decline", { id: sid, lifter: B }, "tok-a");
  assert.equal(d.status, 200, d.message);
  assert.equal(rowOf(sid, B).status, "declined");
  assert.equal(noticesTo(B, "declined").length, 1); assert.equal(net.emails.length, 0, "declined is never emailed");
  const again = await call("join", { id: sid }, "tok-b");
  assert.equal(again.status, 409); assert.equal(again.message, "This one's closed to you. There are others on the board.");
  const b = (await call("board", {}, "tok-b")).sessions.find((x) => x.id === sid);
  assert.deepEqual([b.my, b.my_why, b.can_again], ["declined", "declined", false]);
});

await test("LS7.2#21 #23 a locked partner: the host's decline answers already locked in; B's withdraw answers just locked you in", async () => {
  await lockStart();
  const sid = mk(A);
  await call("join", { id: sid }, "tok-b");
  await call("lock", { id: sid, lifter: B }, "tok-a");
  const d = await call("decline", { id: sid, lifter: B }, "tok-a");
  assert.equal(d.status, 409); assert.equal(d.message, "Ben P. is already locked in.");
  const w = await call("cancel", { id: sid, only: "requested" }, "tok-b");
  assert.equal(w.status, 409); assert.equal(w.message, "Ana R. just locked you in. If you can't make it, tap Can't make it.");
  assert.equal(rowOf(sid, B).status, "locked");
});

await test("LS7.2#24 (in part) #30 Can't make it through the old `leave`: the host gets partner_out (one email), the spot opens, the reason is never shown to others", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440);
  await call("join", { id: sid }, "tok-b"); await call("lock", { id: sid, lifter: B }, "tok-a");
  net.emails.length = 0;
  const r = await call("cancel", { id: sid, only: "locked", reason: "work" }, "tok-b");
  assert.equal(r.status, 200, r.message); assert.equal(r.late, false); assert.equal(r.session.spots_left, 1);
  const line = (await call("sessions", {}, "tok-a")).recent.find((n) => n.kind === "partner_out").line;
  assert.equal(line, "Ben P. can't make it · Work came up. The spot is open again.");
  assert.deepEqual(net.emails.map((m) => m.to), ["ana@example.com"]);
  const seen = JSON.stringify([await call("board", {}, "tok-c"), await call("sessions", {}, "tok-b")]);
  assert.ok(!seen.includes("Work came up") && !seen.includes('"work"'), "the reason chip is the host's alone");
  // the old `leave` is the same call
  await call("join", { id: sid }, "tok-b"); await call("lock", { id: sid, lifter: B }, "tok-a");
  assert.equal((await call("leave", { id: sid }, "tok-b")).status, 200);
  assert.equal(rowOf(sid, B).status, "cancelled");
});

await test("scan#6 scan#28 scan#49 scan#73 after the start nobody can leave or delete: the pairing stays for reviews and no-show reports", async () => {
  await lockStart();
  const sid = mk(A, 120);
  await call("join", { id: sid }, "tok-b"); await call("lock", { id: sid, lifter: B }, "tok-a");
  db.tick(125);
  for (const [action, tok] of [["leave", "tok-b"], ["cancel", "tok-b"], ["delete", "tok-a"]]) {
    const r = await call(action, { id: sid }, tok);
    assert.equal(r.status, 409, action); assert.equal(r.message, "It's already started. Say how it went in the review.", action);
  }
  assert.equal(rowOf(sid, B).status, "locked"); assert.equal(db.tables.lift_sessions.find((x) => x.id === sid).status, "open");
  db.tick(40);
  const nos = await call("review", { session_id: sid, subject_id: B, outcome: "no_show" }, "tok-a");
  assert.equal(nos.status, 200, nos.message);
  assert.equal((await call("review", { session_id: sid, subject_id: A, outcome: "great" }, "tok-b")).status, 200);
});

await test("scan#85 two Deletes at once: each locked partner is told once (one Session off email)", async () => {
  await lockStart();
  const sid = mk(A, 600, { partners_wanted: 2 });
  for (const [t, who] of [["tok-b", B], ["tok-c", C]]) { await call("join", { id: sid }, t); await call("lock", { id: sid, lifter: who }, "tok-a"); }
  await call("join", { id: sid }, "tok-d");   // waiting, not locked: a spot was raised later
  net.emails.length = 0;
  const [r1, r2] = await Promise.all([call("delete", { id: sid }, "tok-a"), call("delete", { id: sid }, "tok-a")]);
  assert.deepEqual([r1.status, r2.status], [200, 200]);
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["ben@example.com", "cal@example.com"]);
  assert.ok(net.emails.every((m) => /^Session off: Legs with Ana R\.$/.test(m.subject)));
  assert.equal(noticesTo(B, "session_off").length, 1);
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  assert.deepEqual([s.status, s.cancel_code], ["cancelled", "host"]);
});

await test("LS7.2#101 scan#84 request, withdraw, request again three times: the host has one request_new and one email in all", async () => {
  await lockStart();
  const sid = mk(A);
  for (let i = 0; i < 3; i++) {
    assert.equal((await call("join", { id: sid }, "tok-b")).json.status, "requested");
    assert.equal((await call("cancel", { id: sid, only: "requested" }, "tok-b")).status, 200);
  }
  assert.equal(noticesTo(A, "request_new").length, 1);
  assert.equal(net.emails.filter((m) => m.to === "ana@example.com").length, 1);
});

await test("LK2b review scan#84 join and cancel five times on a Test Day: the host gets one partner_out email, and the feed shows the last re-join", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440, { focus: "Test day", instant: true, partners_wanted: 4 });
  for (let i = 0; i < 5; i++) {
    assert.equal((await call("join", { id: sid }, "tok-b")).json.status, "locked");
    assert.equal((await call("cancel", { id: sid }, "tok-b")).status, 200);
    db.tick(1);
  }
  assert.equal((await call("join", { id: sid }, "tok-b")).json.status, "locked");
  const toHost = net.emails.filter((m) => m.to === "ana@example.com").map((m) => m.subject);
  assert.equal(toHost.filter((x) => /can't make/.test(x)).length, 1, "one partner_out email");
  assert.equal(toHost.filter((x) => /joined/.test(x)).length, 1, "one joined email");
  assert.equal(noticesTo(A, "partner_out").length, 5, "the in-app rows stay true");
  assert.equal(noticesTo(A, "joined").length, 6, "each re-join is in the feed");
  const box = await call("sessions", {}, "tok-a");
  assert.match(box.recent[0].line, /^Ben P\. joined your Test day session\.$/, "newest line is the re-join");
});

await test("LK2b review scan#35 a lock ends, the session moves, a new partner locks in: the host is reminded again for the new time", async () => {
  await lockStart();
  await import("../functions/spotme-reminders/index.ts");
  const reminders = handlers[handlers.length - 1];
  const go = () => reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": env.CRON_KEY } })).then((r) => r.json());
  const sid = mk(A, 150); lockedRow(sid, B);
  assert.deepEqual(rr(await go()), { reminded: 2, refreshed: 0 });
  assert.equal((await call("cancel", { id: sid }, "tok-b")).status, 200);
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  const tomorrow = new Date(Date.parse(s.starts_at) + 864e5).toISOString().slice(0, 10);
  const e = await call("edit", { id: sid, session: { level: s.level, gym: s.gym, date: tomorrow, start_min: s.start_min, focus: s.focus, partners_wanted: 1, tz: "UTC" } }, "tok-a");
  assert.equal(e.status, 200, e.message);
  assert.equal((await call("join", { id: sid }, "tok-c")).json.status, "requested");
  assert.equal((await call("lock", { id: sid, lifter: C }, "tok-a")).status, 200);
  db.tick(24 * 60); net.emails.length = 0;
  assert.deepEqual(rr(await go()), { reminded: 2, refreshed: 0 });
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["ana@example.com", "cal@example.com"]);
  assert.deepEqual(rr(await go()), { reminded: 0, refreshed: 0 }, "still once per person per start");
});

await test("scan#35 a session with someone locked in can't move, so its one reminder per person is never stale", async () => {
  await lockStart();
  const sid = mk(A, 600);
  await call("join", { id: sid }, "tok-b"); await call("lock", { id: sid, lifter: B }, "tok-a");
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  const move = await call("edit", { id: sid, session: { level: s.level, gym: s.gym, date: s.date, start_min: s.start_min + 60, focus: s.focus, partners_wanted: 1, tz: "UTC" } }, "tok-a");
  assert.equal(move.status, 409); assert.match(move.message, /^You're locked in with Ben P\., so the time and place are fixed\./);
  assert.equal(db.tables.lift_sessions.find((x) => x.id === sid).starts_at, s.starts_at);
});

await test("LS7.2#42 #44 the board: no private sessions, locked partners only, requests counted for the host alone; signed out, my and match are null", async () => {
  await lockStart();
  const pub = mk(A, 300, { partners_wanted: 2 }), priv = mk(C, 600, { visibility: "private", origin: "ask" });
  lockedRow(priv, D);
  await call("join", { id: pub }, "tok-b"); await call("join", { id: pub }, "tok-e"); await call("lock", { id: pub, lifter: E }, "tok-a");
  for (const t of ["tok-b", "tok-d", null]) {
    const b = await call("board", {}, t ?? undefined);
    assert.deepEqual(b.sessions.map((x) => x.id), [pub], `${t}: the private one is never listed`);
    assert.deepEqual(b.sessions[0].partners.map((p) => p.id), [E], "locked people only");
    assert.equal(b.sessions[0].requests, 0);
    if (!t) { assert.equal(b.sessions[0].my, null); assert.equal(b.sessions[0].match, null); }
  }
  assert.equal((await call("board", {}, "tok-a")).sessions[0].requests, 1, "the host sees one waiting");
  assert.equal((await call("board", {}, "tok-b")).sessions[0].my, "requested");
  // LK2b review: a private session's typed gym never reaches the public typed list
  db.tables.lift_sessions.find((x) => x.id === priv).gym = "Dana's garage on Birch Lane";
  db.tables.lift_sessions.find((x) => x.id === priv).gym_key = "tx:dana's garage on birch lane";
  for (const t of ["tok-b", null]) assert.deepEqual((await call("board", {}, t ?? undefined)).typed, ["Iron Works"], `${t}: typed`);
});

await test("LS7.2#43 nothing about another member leaves the server: no email, sex, contact, home gym, usual times, rely, late_cancel or cancel_reason", async () => {
  await lockStart();
  db.tables.lifters.find((l) => l.id === B).sex = "female";
  Object.assign(db.tables.lifters.find((l) => l.id === B), { contact: "ig: ben", home_gym: "Forge", home_gym_key: "tx:forge", usual_times: ["mornings"], rely: { kept: 3 } });
  const sid = mk(A, 300, { partners_wanted: 2 }), past = mk(A, -120, { partners_wanted: 2 });
  await call("join", { id: sid }, "tok-b"); await call("lock", { id: sid, lifter: B }, "tok-a");
  await call("cancel", { id: sid, only: "locked", reason: "sick" }, "tok-b");
  lockedRow(past, B);
  db.tick(60);
  const outs = [await call("board", {}, "tok-a"), await call("member", { id: B }, "tok-a"), await call("sessions", {}, "tok-a"), await call("pulse", {}, "tok-a"), await call("to_review", {}, "tok-a")];
  const text = JSON.stringify(outs.map(({ me: _mine, json: _j, ...rest }) => rest));   // `me` is the reader's own profile
  assert.ok(!text.includes("@example.com"), "no email");
  for (const k of ['"sex"', '"contact"', '"home_gym"', '"usual_times"', '"rely"', '"late_cancel"', '"cancel_reason"', "ig: ben", "Forge"]) assert.ok(!text.includes(k), k);
});

await test("LS7.2#45 member: can_ask is false for a visitor, for someone taking no asks, for a banned member and with an ask waiting (which is returned)", async () => {
  await lockStart();
  const vis = await call("member", { id: B });
  assert.deepEqual([vis.member.can_ask, vis.member.ask, vis.member.session], [false, null, null]);
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, true);
  db.tables.lifters.find((l) => l.id === B).asks_from = "nobody";
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, false, "asks from nobody");
  db.tables.lifters.find((l) => l.id === B).asks_from = "everyone";
  db.tables.lifters.find((l) => l.id === B).banned_at = new Date(db.now()).toISOString();
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, false, "banned");
  db.tables.lifters.find((l) => l.id === B).banned_at = null;
  db.tables.lift_asks.push({ id: "a5a5a5a5-0000-4000-8000-000000000001", from_id: A, to_id: B, gym: "Iron Works", gym_id: null, gym_key: "tx:iron works", date: "2027-05-04", start_min: 600, tz: "UTC",
    starts_at: "2027-05-04T10:00:00.000Z", focus: "Legs", status: "pending", created_at: new Date(db.now()).toISOString(), expires_at: "2027-05-04T09:00:00.000Z", responded_at: null });
  const m = (await call("member", { id: B }, "tok-a")).member;
  assert.equal(m.can_ask, false); assert.equal(m.ask.id, "a5a5a5a5-0000-4000-8000-000000000001"); assert.equal(m.ask.mine, true);
  const sid = mk(B, 600);
  assert.equal((await call("member", { id: B }, "tok-a")).member.session.id, sid, "their open board session");
});

/* ── ask to train (SPEC 2.3, slice LK7) ── */
const levelsBefore = new Map(db.tables.lifters.map((l) => [l.id, l.level ?? null]));   // the later tests expect the levels as they were
const askStart = async () => { await lockStart(); for (const l of db.tables.lifters) l.level = l.level ?? "intermediate"; db.tables.lift_connections = []; db.tables.lift_blocks = []; db.tables.lifter_presence = []; };
const askBody = (to, mins = 600, o = {}) => { const at = new Date(db.now() + mins * 60000); return { to, gym_id: "g00ip", gym: "", date: at.toISOString().slice(0, 10), start_min: at.getUTCHours() * 60 + at.getUTCMinutes(), tz: "UTC", focus: "Pull", ...o }; };
const asks = () => db.tables.lift_asks;

await test("LS7.2#58 A asks B: an ask row and no session row; B's sessions has its card; B has ask_new (quiet email)", async () => {
  await askStart();
  const r = await call("ask", askBody(B), "tok-a");
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([r.ask.mine, r.ask.with.id, r.ask.status, r.ask.gym_id, r.ask.focus], [true, B, "pending", "g00ip", "Pull"]);
  assert.match(r.ask.gym, /^Hardcore Training Gym/, "the directory's label, never the page's text");
  assert.equal(asks().length, 1); assert.equal(db.tables.lift_sessions.length, 0, "no session until a yes");
  const box = await call("sessions", {}, "tok-b");
  assert.deepEqual(box.answer.map((x) => [x.type, x.ask.id, x.ask.mine, x.ask.with.id]), [["ask", r.ask.id, false, A]]);
  assert.equal(box.todo, 1);
  assert.deepEqual((await call("sessions", {}, "tok-a")).waiting.map((x) => [x.type, x.ask.id]), [["ask", r.ask.id]]);
  assert.equal(noticesTo(B, "ask_new").length, 1);
  assert.equal(noticesTo(B, "ask_new")[0].facts.name, "Ana R.");
});

await test("LS7.2#59 asking yourself 400; asked by a banned member 403; asking a banned member, one taking no asks, one taking partners' only 403; a partner of hers ok", async () => {
  await askStart();
  assert.equal((await call("ask", askBody(A), "tok-a")).status, 400);
  db.tables.lifters.find((l) => l.id === A).banned_at = new Date(db.now()).toISOString();
  assert.equal((await call("ask", askBody(B), "tok-a")).status, 403, "a banned asker");
  db.tables.lifters.find((l) => l.id === A).banned_at = null;
  db.tables.lifters.find((l) => l.id === B).banned_at = new Date(db.now()).toISOString();
  const banned = await call("ask", askBody(B), "tok-a");
  assert.equal(banned.status, 403); assert.equal(banned.message, "Ben P. isn't taking asks right now.");
  db.tables.lifters.find((l) => l.id === B).banned_at = null;
  db.tables.lifters.find((l) => l.id === B).asks_from = "nobody";
  assert.equal((await call("ask", askBody(B), "tok-a")).status, 403);
  db.tables.lifters.find((l) => l.id === B).asks_from = "connections";
  assert.equal((await call("ask", askBody(B), "tok-a")).status, 403, "not her partner");
  db.tables.lift_connections.push({ requester_id: A, addressee_id: B, status: "accepted", note: "", session_id: null, ended_at: null });
  assert.equal((await call("ask", askBody(B), "tok-a")).status, 200, "her partner");
  assert.equal(asks().length, 1, "nothing written by the refusals");
});

await test("LS7.2#60 1 hour ahead, 15 days ahead, a Test Day, a handle typed as the gym: four refusals, nothing written", async () => {
  await askStart();
  assert.equal((await call("ask", askBody(B, 60), "tok-a")).message, "Pick a time at least 2 hours from now.");
  assert.equal((await call("ask", askBody(B, 15 * 24 * 60), "tok-a")).message, "Pick a time in the next 14 days.");
  assert.equal((await call("ask", askBody(B, 600, { focus: "Test day" }), "tok-a")).message, "Pick what you're training.");
  assert.equal((await call("ask", askBody(B, 600, { gym_id: null, gym: "Iron Works @benlifts" }), "tok-a")).message, "Pick a gym from the list.");
  assert.equal(asks().length, 0);
});

await test("LS7.2#61 a pending ask A→B: A asks again 409 already asked; B asks A 409 already asked you", async () => {
  await askStart();
  await call("ask", askBody(B), "tok-a");
  const again = await call("ask", askBody(B, 700), "tok-a");
  assert.equal(again.status, 409); assert.equal(again.message, "You've already asked Ben P. Wait for the answer or withdraw it.");
  const back = await call("ask", askBody(A, 700), "tok-b");
  assert.equal(back.status, 409); assert.equal(back.message, "Ana R. already asked you. Answer that one.");
});

await test("LS7.2#62 B said no yesterday: A asks again 409 cooling, B asks A ok; GC-S35 two rounds of Another time (each with the ask back), then Can't, then cooling", async () => {
  await askStart();
  const a = (await call("ask", askBody(B), "tok-a")).ask;
  assert.equal((await call("ask_respond", { id: a.id, accept: false }, "tok-b")).status, 200);
  assert.equal(noticesTo(A, "ask_no").length, 1);
  db.tick(24 * 60);
  const cool = await call("ask", askBody(B), "tok-a");
  assert.equal(cool.status, 409); assert.equal(cool.message, "You asked Ben P. recently. Give it a few days.");
  const theirs = await call("ask", askBody(A), "tok-b");
  assert.equal(theirs.status, 200, "B may still ask A");
  // GC-S35: on a fresh pair (C and D) Another time goes back and forth without anyone cooling off
  await askStart();
  const m1 = (await call("ask", askBody(D, 600), "tok-c")).ask;
  const s1 = await call("ask", askBody(C, 660, { instead_of: m1.id }), "tok-d");
  assert.equal(s1.status, 200, s1.message);
  assert.equal(asks().find((x) => x.id === m1.id).decline_code, "another_time");
  assert.equal(noticeLine(noticesTo(C, "ask_no")[0]), "Dee F. can't do that time and asked you back.");
  const m2 = await call("ask", askBody(D, 720, { instead_of: s1.ask.id }), "tok-c");
  assert.equal(m2.status, 200, m2.message);
  assert.equal((await call("ask_respond", { id: m2.ask.id, accept: false }, "tok-d")).status, 200, "Can't on the third");
  assert.equal((await call("ask", askBody(D, 780), "tok-c")).status, 409, "now C cools off");
  assert.equal((await call("ask", askBody(C, 780), "tok-d")).status, 200, "D never did");
  // Another time on someone else's ask is refused and changes nothing
  assert.equal((await call("ask", askBody(C, 800, { instead_of: m1.id }), "tok-e")).status, 403);
});

await test("LS7.2#63 five asks waiting: a sixth is 409 too_many", async () => {
  await askStart();
  for (let i = 0; i < 5; i++) {
    const id = `0f0f0f0f-0000-4000-8000-00000000000${i}`;
    db.tables.lifters.push({ id, email: `x${i}@example.com`, display_name: `X${i} Y`, level: "intermediate", banned_at: null, asks_from: "everyone", created_at: "2027-01-01T00:00:00.000Z", onboarded_at: "2027-01-01T00:00:00.000Z" });
    assert.equal((await call("ask", askBody(id, 600 + i * 200), "tok-a")).status, 200);
  }
  const six = await call("ask", askBody(B, 3000), "tok-a");
  assert.equal(six.status, 409); assert.equal(six.message, "You have 5 asks waiting. Withdraw one first.");
  db.tables.lifters = db.tables.lifters.filter((l) => !l.id.startsWith("0f0f0f0f"));
});

await test("LS7.2#64 #65 B says yes: one private session (host A, 1 spot), B locked, ask accepted; both see it under locked; not on the board; A has ask_yes; yes twice is the same session", async () => {
  await askStart();
  const a = (await call("ask", askBody(B), "tok-a")).ask;
  const yes = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  assert.equal(yes.status, 200, yes.message);
  assert.equal(yes.ask.status, "accepted"); assert.equal(yes.session.private, true);
  const s = db.tables.lift_sessions.find((x) => x.id === yes.session.id);
  assert.deepEqual([s.host_id, s.partners_wanted, s.visibility, s.origin, s.origin_id, s.gym_id], [A, 1, "private", "ask", a.id, "g00ip"]);
  assert.equal(rowOf(s.id, B).status, "locked");
  for (const t of ["tok-a", "tok-b"]) assert.deepEqual((await call("sessions", {}, t)).locked.map((l) => l.session.id), [s.id], t);
  assert.ok(!(await call("board", {}, "tok-c")).sessions.some((x) => x.id === s.id), "never on the board");
  assert.equal(noticesTo(A, "ask_yes").length, 1); assert.equal(noticesTo(A, "ask_yes")[0].session_id, s.id);
  const twice = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  assert.equal(twice.status, 200); assert.equal(twice.session.id, s.id);
  assert.equal(db.tables.lift_sessions.length, 1); assert.equal(noticesTo(A, "ask_yes").length, 1, "told once");
});

await test("LS7.2#66 B is locked in then: yes is 409 busy and the ask stays; A is: 409 \"That ask is closed.\", the ask expires, and nothing says A is booked", async () => {
  await askStart();
  const a = (await call("ask", askBody(B, 600), "tok-a")).ask;
  const sid = mk(C, 620); lockedRow(sid, B);
  const busy = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  assert.equal(busy.status, 409); assert.match(busy.message, /^You're locked in at /);
  assert.equal(asks()[0].status, "pending");
  db.tables.lift_partners = [];
  const sid2 = mk(D, 610); lockedRow(sid2, A);
  const closed = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  assert.equal(closed.status, 409); assert.equal(closed.message, "That ask is closed.");
  assert.equal(asks()[0].status, "expired");
  assert.ok(!JSON.stringify(noticesTo(B)).includes("booked") && !JSON.stringify(noticesTo(B)).includes("locked in"), "B's side never hears why");
});

await test("LS7.2#67 B has her own unlocked post at that time: yes takes it down and its requester is told", async () => {
  await askStart();
  const a = (await call("ask", askBody(B, 600), "tok-a")).ask;
  const own = mk(B, 620);
  assert.equal((await call("join", { id: own }, "tok-c")).status, 200);
  assert.equal((await call("ask_respond", { id: a.id, accept: true }, "tok-b")).status, 200);
  const o = db.tables.lift_sessions.find((x) => x.id === own);
  assert.deepEqual([o.status, o.cancel_code], ["cancelled", "busy"]);
  assert.equal(noticesTo(C, "request_closed").at(-1).facts.why, "session_off");
  assert.equal(noticesTo(B, "cleared").length, 1);
});

await test("LS7.2#68 A withdraws: ok and ask_closed to B; a stranger answers 403; withdrawing after the yes 409 already said yes", async () => {
  await askStart();
  const a = (await call("ask", askBody(B), "tok-a")).ask;
  assert.equal((await call("ask_respond", { id: a.id, accept: true }, "tok-c")).status, 403, "not hers");
  assert.equal((await call("ask_withdraw", { id: a.id }, "tok-b")).status, 403, "only the asker withdraws");
  assert.equal((await call("ask_withdraw", { id: a.id }, "tok-a")).status, 200);
  assert.equal(noticeLine(noticesTo(B, "ask_closed")[0]), "Ana R. took back the ask.");
  assert.equal((await call("sessions", {}, "tok-b")).answer.length, 0);
  const late = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  assert.equal(late.status, 409); assert.equal(late.message, "Ana R. took the ask back.");
  const a2 = (await call("ask", askBody(B, 900), "tok-a")).ask;
  await call("ask_respond", { id: a2.id, accept: true }, "tok-b");
  const after = await call("ask_withdraw", { id: a2.id }, "tok-a");
  assert.equal(after.status, 409); assert.equal(after.message, "Ben P. already said yes. You're locked in.");
});

await test("LS7.2#69 an ask past expires_at and not swept: sessions doesn't list it; yes is 409 ran out and the row is expired", async () => {
  await askStart();
  const a = (await call("ask", askBody(B, 600), "tok-a")).ask;
  db.tick(600 - 59);   // inside the last hour: it lapsed (T - 60)
  assert.equal((await call("sessions", {}, "tok-b")).answer.length, 0);
  assert.equal(asks()[0].status, "pending", "nothing swept it yet");
  const r = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  assert.equal(r.status, 409); assert.equal(r.message, "That ask ran out.");
  assert.equal(asks()[0].status, "expired");
});

await test("LS7.2#70 an accepted ask: B taps Can't make it, her row is cancelled, the private session ends empty, A gets partner_out", async () => {
  await askStart();
  const a = (await call("ask", askBody(B, 3000), "tok-a")).ask;
  const yes = await call("ask_respond", { id: a.id, accept: true }, "tok-b");
  const out = await call("cancel", { id: yes.session.id, only: "locked" }, "tok-b");
  assert.equal(out.status, 200, out.message);
  assert.equal(rowOf(yes.session.id, B).status, "cancelled");
  const s = db.tables.lift_sessions.find((x) => x.id === yes.session.id);
  assert.deepEqual([s.status, s.cancel_code], ["cancelled", "empty"]);
  assert.equal(noticeLine(noticesTo(A, "partner_out")[0]), "Ben P. can't make it. That session is off.");
});

await test("LS7.2#106 member: a visitor gets can_ask false (profiles stay open); can_ask mirrors GC Δ L22 (a new or unfinished account; two strangers' asks waiting) and place shows her live gym only when I may see it", async () => {
  await askStart();
  const vis = await call("member", { id: B });
  assert.equal(vis.status, 200); assert.deepEqual([vis.member.can_ask, vis.member.ask, vis.member.place], [false, null, null]);
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, true);
  const meA = db.tables.lifters.find((l) => l.id === A);
  meA.onboarded_at = null;
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, false, "setup not finished");
  meA.onboarded_at = "2027-01-01T00:00:00.000Z"; meA.created_at = new Date(db.now() - 2 * 3600000).toISOString();
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, false, "two hours old");
  meA.created_at = "2027-01-01T00:00:00.000Z";
  await call("ask", askBody(B, 600), "tok-c"); await call("ask", askBody(B, 900), "tok-d");
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, false, "two strangers already wait");
  db.tables.lift_connections.push({ requester_id: B, addressee_id: A, status: "accepted", note: "", session_id: null, ended_at: null });
  assert.equal((await call("member", { id: B }, "tok-a")).member.can_ask, true, "her partner still can");
  // her live gym: hidden from a stranger with no shared place; shown to the partner
  db.tables.lifter_presence.push({ lifter_id: B, seen_at: new Date(db.now()).toISOString(), hidden: false, picked: true, gym: "Barbell Annex", gym_id: null, gym_key: "tx:barbell annex",
    gym_until: new Date(db.now() + 3600000).toISOString(), spot_until: null, beats: 1, beats_from: new Date(db.now()).toISOString() });
  assert.deepEqual((await call("member", { id: B }, "tok-a")).member.place, { gym: "Barbell Annex", gym_id: null, gym_key: "tx:barbell annex" });
  assert.equal((await call("member", { id: B }, "tok-e")).member.place, null, "a stranger with no shared place");
});

await test("GC-S33 ask with a typed gym she neither has listed nor uses → 400 \"Pick a gym from the list.\", nothing written; the text of her open session's typed gym → ok", async () => {
  await askStart();
  const r = await call("ask", askBody(B, 600, { gym_id: null, gym: "you looked great today, say yes" }), "tok-a");
  assert.equal(r.status, 400); assert.equal(r.message, "Pick a gym from the list."); assert.equal(asks().length, 0);
  mk(B, 2000, { gym: "Barbell Annex", gym_key: "tx:barbell annex" });
  const ok = await call("ask", askBody(B, 600, { gym_id: null, gym: "barbell annex" }), "tok-a");
  assert.equal(ok.status, 200, ok.message); assert.equal(asks()[0].gym_key, "tx:barbell annex");
  // Another time keeps their ask's gym, even one typed that only they use; any other typed gym is still refused
  const bad = await call("ask", askBody(A, 700, { gym_id: null, gym: "my garage", instead_of: ok.ask.id }), "tok-b");
  assert.equal(bad.message, "Pick a gym from the list."); assert.equal(asks()[0].status, "pending", "nothing declined");
  const back = await call("ask", askBody(A, 700, { gym_id: null, gym: "Barbell Annex", instead_of: ok.ask.id }), "tok-b");
  assert.equal(back.status, 200, back.message); assert.equal(back.ask.gym, "Barbell Annex");
});

await test("GC-S36 five settled strangers ask S: the first two ok, the next three closed, and S's sessions lists two; a 2-hour-old account and one that never finished setup are too_new", async () => {
  await askStart();
  const res = [];
  for (const t of ["tok-b", "tok-c", "tok-d", "tok-e", "tok-w"]) res.push((await call("ask", askBody(A, 600 + res.length * 100), t)).status);
  assert.deepEqual(res, [200, 200, 403, 403, 403]);
  assert.equal((await call("sessions", {}, "tok-a")).answer.length, 2);
  await askStart();
  db.tables.lifters.find((l) => l.id === B).created_at = new Date(db.now() - 2 * 3600000).toISOString();
  const fresh = await call("ask", askBody(A), "tok-b");
  assert.equal(fresh.status, 403); assert.equal(fresh.message, "New accounts can ask a day after joining.");
  db.tables.lifters.find((l) => l.id === C).onboarded_at = null;
  assert.equal((await call("ask", askBody(A), "tok-c")).message, "New accounts can ask a day after joining.");
  for (const l of db.tables.lifters) l.level = levelsBefore.get(l.id) ?? null;
});

await test("LS7.2#79 B's request timed out with no cron: B's next pulse writes it expired, timeout and tells B once", async () => {
  await lockStart();
  const sid = mk(A, 120);
  await call("join", { id: sid }, "tok-b");
  db.tick(61);
  const p1 = await call("pulse", {}, "tok-b");
  assert.equal(p1.status, 200); assert.deepEqual(p1.inbox, { todo: 0, news: 1, bar: null });
  assert.deepEqual([rowOf(sid, B).status, rowOf(sid, B).end_code], ["expired", "timeout"]);
  assert.equal(noticesTo(B, "request_closed").length, 1);
  await call("pulse", {}, "tok-b");
  assert.equal(noticesTo(B, "request_closed").length, 1, "a second pulse adds none");
  assert.equal((await call("sessions", {}, "tok-b")).recent[0].line, "Ana R. didn't answer in time for Today 2:00 PM.");
});

await test("LS7.2#80 news counts unread notices; seen marks them read; the host's badge counts requests to answer", async () => {
  await lockStart();
  const sid = mk(A, 600, { partners_wanted: 2 });
  await call("join", { id: sid }, "tok-b"); await call("join", { id: sid }, "tok-c");
  assert.deepEqual((await call("pulse", {}, "tok-a")).inbox, { todo: 2, news: 0, bar: { type: "answer", id: sid, focus: "Legs", with: "Ben P." } }, "request_new is a card, not news; the now-bar names the first");
  await call("lock", { id: sid, lifter: B }, "tok-a"); await call("decline", { id: sid, lifter: C }, "tok-a");
  for (const [tok, news] of [["tok-b", 1], ["tok-c", 1]]) assert.equal((await call("sessions", {}, tok)).news, news);
  assert.equal((await call("seen", {}, "tok-b")).ok, true);
  assert.equal((await call("sessions", {}, "tok-b")).news, 0);
  assert.equal((await call("sessions", {}, "tok-b")).recent[0].read, true);
  const box = await call("sessions", {}, "tok-b");
  assert.equal(box.locked.length, 1); assert.equal(box.locked[0].role, "partner"); assert.deepEqual(box.locked[0].people.map((p) => [p.name, p.here]), [["Ana R.", false]]);
});

await test("GC-S37 a Not this time holds 7 days for that host's other sessions; three accounts under 24 hours: the third is crowded", async () => {
  await lockStart();
  const mon = mk(A, 300);
  await call("join", { id: mon }, "tok-b"); await call("decline", { id: mon, lifter: B }, "tok-a");
  db.tables.lift_sessions.find((x) => x.id === mon).status = "cancelled";
  const thu = mk(A, 3 * 1440);
  const r = await call("join", { id: thu }, "tok-b");
  assert.equal(r.status, 409); assert.equal(r.message, "This one's closed to you. There are others on the board.");
  db.tick(8 * 1440);
  const next = mk(A, 600);
  assert.equal((await call("join", { id: next }, "tok-b")).json.status, "requested", "8 days on: fine");
  const sid = mk(W, 600, { partners_wanted: 3 });
  for (const who of [C, D, E]) db.tables.lifters.find((l) => l.id === who).created_at = new Date(db.now() - 3600e3).toISOString();
  assert.equal((await call("join", { id: sid }, "tok-c")).json.status, "requested");
  assert.equal((await call("join", { id: sid }, "tok-d")).json.status, "requested");
  const third = await call("join", { id: sid }, "tok-e");
  assert.equal(third.status, 409); assert.match(third.message, /A few people are already waiting/);
});

await test("C27 a host who deleted their account reads as Member; nobody can join their old session", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  db.tables.lift_sessions.find((x) => x.id === sid).host_id = null;
  assert.equal((await call("board", {}, "tok-c")).sessions.some((x) => x.id === sid), false, "off the board");
  assert.equal((await call("join", { id: sid }, "tok-c")).status, 404);
  const box = await call("sessions", {}, "tok-b");
  assert.equal(box.locked[0].session.host.name, "Member"); assert.equal(box.locked[0].session.host.id, null);
});

await test("LK2d review: Can't make it inside 2 hours without late_ok answers would_be_late and writes nothing; with late_ok it's a late cancel (leave too)", async () => {
  await lockStart();
  const sid = mk(A, 60);
  lockedRow(sid, B); rowOf(sid, B).locked_at = new Date(db.now() - 3600e3).toISOString();   // locked an hour ago: past the grace
  for (const [action, body] of [["cancel", { id: sid, only: "locked" }], ["cancel", { id: sid, only: "locked", late_ok: "yes" }], ["leave", { id: sid }]]) {
    const r = await call(action, body, "tok-b");
    assert.equal(r.status, 409, action); assert.equal(r.code, "would_be_late", action);
    assert.equal(rowOf(sid, B).status, "locked", "nothing written"); assert.equal(rowOf(sid, B).late_cancel, false);
  }
  const ok = await call("cancel", { id: sid, only: "locked", late_ok: true }, "tok-b");
  assert.equal(ok.status, 200, ok.message); assert.equal(ok.late, true); assert.equal(rowOf(sid, B).late_cancel, true);
});

await test("LS3.3 an open check-in I haven't done counts in todo (both sides) and is the now-bar; once I'm here it doesn't", async () => {
  await lockStart();
  const sid = mk(A, 20);
  lockedRow(sid, B);
  for (const tok of ["tok-a", "tok-b"]) {
    const box = await call("sessions", {}, tok);
    assert.equal(box.locked.length, 1, tok); assert.ok(Date.parse(box.locked[0].opens_at) <= db.now(), "inside the check-in window");
    assert.equal(box.todo, 1, tok);
  }
  const p = (await call("pulse", {}, "tok-b")).inbox;
  assert.equal(p.todo, 1);
  assert.deepEqual(p.bar, { type: "checkin", id: sid, focus: "Legs", with: "Ana R.", starts_at: db.tables.lift_sessions.find((x) => x.id === sid).starts_at });
  assert.equal((await call("checkin", { id: sid }, "tok-b")).status, 200);
  const after = (await call("pulse", {}, "tok-b")).inbox;
  assert.deepEqual([after.todo, after.bar], [0, null]);
  const forty = mk(A, 40, { gym: "Forge", gym_key: "tx:forge" }); lockedRow(forty, C);
  assert.equal((await call("sessions", {}, "tok-c")).todo, 0, "40 minutes out: check-in hasn't opened");
});


/* ── Can't make it, call off, edit rules, release (SPEC 7.2 #24-#41, #89-#91, #100, #104; slice LK3) ── */
const lockIn = async (sid, tok, who, host = "tok-a") => { await call("join", { id: sid }, tok); return call("lock", { id: sid, lifter: who }, host); };
const ago = (sid, who, mins) => { rowOf(sid, who).locked_at = new Date(db.now() - mins * 60000).toISOString(); };
/** The edit action's body: the session as stored, with `patch` on top. */
const editOf = (sid, patch = {}) => {
  const x = db.tables.lift_sessions.find((y) => y.id === sid);
  return { id: sid, session: { level: x.level, gym: x.gym, date: x.date, start_min: x.start_min, focus: x.focus, partners_wanted: x.partners_wanted, note: x.note, open_to: x.open_to, ...patch } };
};
const lineOf = async (tok, kind) => ((await call("sessions", {}, tok)).recent.find((n) => n.kind === kind) || {}).line;

await test("LS7.2#25 locked an hour ago, 100 min to go: Can't make it is late (late_cancel stamped) and B can't ask for it again", async () => {
  await lockStart();
  const sid = mk(A, 100);
  lockedRow(sid, B); ago(sid, B, 60);
  const r = await call("cancel", { id: sid, only: "locked", late_ok: true }, "tok-b");
  assert.equal(r.status, 200, r.message); assert.equal(r.late, true); assert.equal(rowOf(sid, B).late_cancel, true);
  assert.deepEqual([rowOf(sid, B).status, rowOf(sid, B).ended_by, rowOf(sid, B).end_code], ["cancelled", "partner", "cant_make_it"]);
  const again = await call("join", { id: sid }, "tok-b");
  assert.equal(again.status, 409); assert.equal(again.message, "This one's closed to you. There are others on the board.");
});

await test("LS7.2#26 #27 locked 2 minutes ago, 100 min to go: not late (the 5-minute grace); after the start: 409 started", async () => {
  await lockStart();
  const sid = mk(A, 100);
  lockedRow(sid, B); ago(sid, B, 2);
  const r = await call("cancel", { id: sid, only: "locked", late_ok: false }, "tok-b");
  assert.equal(r.status, 200, r.message); assert.equal(r.late, false); assert.equal(rowOf(sid, B).late_cancel, false);
  const s2 = mk(A, 30, { partners_wanted: 1 }); lockedRow(s2, C);
  db.tick(31);
  const st = await call("cancel", { id: s2, only: "locked", late_ok: true }, "tok-c");
  assert.equal(st.status, 409); assert.equal(st.message, "It's already started. Say how it went in the review.");
  assert.equal(rowOf(s2, C).status, "locked");
});

await test("LS7.2#28 a reason that isn't one of the six chips is saved as null (and never reaches the host's line)", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440);
  lockedRow(sid, B);
  const r = await call("cancel", { id: sid, only: "locked", reason: "<b>my ex is there</b>" }, "tok-b");
  assert.equal(r.status, 200, r.message);
  assert.equal(rowOf(sid, B).cancel_reason, null);
  assert.equal(await lineOf("tok-a", "partner_out"), "Ben P. can't make it. The spot is open again.");
  const ok = mk(C, 4 * 1440); lockedRow(ok, B);
  await call("cancel", { id: ok, only: "locked", reason: "travel" }, "tok-b");
  assert.equal(rowOf(ok, B).cancel_reason, "travel");
  assert.equal(await lineOf("tok-c", "partner_out"), "Ben P. can't make it · Can't get there. The spot is open again.");
});

await test("LS7.2#29 the host removes a locked partner: they're told they're no longer in it and can't ask again; nobody else can remove", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440, { partners_wanted: 2 });
  lockedRow(sid, B); lockedRow(sid, C);
  const no = await call("cancel", { id: sid, lifter: C }, "tok-b");
  assert.equal(no.status, 403); assert.equal(no.message, "Only the host can do that."); assert.equal(rowOf(sid, C).status, "locked");
  net.emails.length = 0;
  const r = await call("cancel", { id: sid, lifter: B }, "tok-a");
  assert.equal(r.status, 200, r.message); assert.equal(r.session.spots_left, 1);
  assert.deepEqual([rowOf(sid, B).status, rowOf(sid, B).ended_by, rowOf(sid, B).end_code], ["cancelled", "host", "removed"]);
  assert.match(await lineOf("tok-b", "session_off"), /^You're no longer in Ana R\.'s session · /);
  assert.deepEqual(net.emails.map((m) => m.to), ["ben@example.com"]);
  assert.equal((await call("join", { id: sid }, "tok-b")).status, 409, "not_again");
  assert.equal((await call("cancel", { id: sid, lifter: B }, "tok-a")).status, 200, "a second tap changes nothing");
  assert.equal(noticesTo(B, "session_off").length, 1, "and tells nobody twice");
});

await test("LS7.2#31 #34 the host deletes: the locked partner gets Session off (and its email), the waiting one request_closed; someone else can't", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440, { partners_wanted: 2 });
  lockedRow(sid, B); await call("join", { id: sid }, "tok-c");
  const no = await call("delete", { id: sid }, "tok-b");
  assert.equal(no.status, 403); assert.equal(no.message, "Only the host can delete this session.");
  net.emails.length = 0;
  const r = await call("delete", { id: sid }, "tok-a");
  assert.equal(r.status, 200, r.message); assert.equal(r.late, false);
  assert.equal(noticesTo(B, "session_off").length, 1); assert.equal(noticesTo(C, "request_closed").length, 1);
  assert.equal(noticesTo(C, "request_closed")[0].facts.why, "session_off");
  assert.deepEqual(net.emails.map((m) => [m.to, m.subject]), [["ben@example.com", "Session off: Legs with Ana R."]]);
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  assert.deepEqual([s.status, s.cancel_code], ["cancelled", "host"]);
  assert.match(await lineOf("tok-b", "session_off"), /^Ana R\. called off Legs · /);
});

await test("LS7.2#32 #33 100 min to go: the host's delete is late (the locked row carries it, ended by the host); after the start it's refused", async () => {
  await lockStart();
  const sid = mk(A, 100); lockedRow(sid, B); ago(sid, B, 60);
  const r = await call("delete", { id: sid }, "tok-a");
  assert.equal(r.status, 200, r.message); assert.equal(r.late, true);
  assert.deepEqual([rowOf(sid, B).late_cancel, rowOf(sid, B).ended_by, rowOf(sid, B).end_code], [true, "host", "session_off"]);
  const s2 = mk(A, 30); lockedRow(s2, C);
  const s3 = mk(C, 4 * 1440);
  db.tick(31);
  const st = await call("delete", { id: s2 }, "tok-a");
  assert.equal(st.status, 409); assert.equal(st.message, "It's already started. Say how it went in the review.");
  // nobody involved and not started: it simply comes down
  assert.equal((await call("delete", { id: s3 }, "tok-c")).status, 200);
});

await test("LS7.2#35 #37 someone locked in: the note can change, the time and the gym can't; with someone waiting, who it's for is frozen", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440, { partners_wanted: 2 });
  lockedRow(sid, B);
  const note = await call("edit", editOf(sid, { note: "Bring chalk" }), "tok-a");
  assert.equal(note.status, 200, note.message); assert.equal(note.session.note, "Bring chalk");
  const fixed = "You're locked in with Ben P., so the time and place are fixed. Change the note or the spots, or call it off.";
  const time = await call("edit", editOf(sid, { start_min: db.tables.lift_sessions.find((x) => x.id === sid).start_min + 60 }), "tok-a");
  assert.equal(time.status, 409); assert.equal(time.message, fixed);
  const gym = await call("edit", editOf(sid, { gym: "Forge Barbell" }), "tok-a");
  assert.equal(gym.status, 409); assert.equal(gym.message, fixed);
  const s2 = mk(C, 4 * 1440); await call("join", { id: s2 }, "tok-d");
  const fz = await call("edit", editOf(s2, { open_to: "men" }), "tok-c");
  assert.equal(fz.status, 409, fz.message); assert.equal(fz.message, "People are waiting or locked in, so who it's for can't change now.");
});

await test("LS7.2#36 two waiting, the host moves the time: both close as moved and are told the new time", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440, { partners_wanted: 2 });
  await call("join", { id: sid }, "tok-b"); await call("join", { id: sid }, "tok-c");
  const r = await call("edit", editOf(sid, { start_min: db.tables.lift_sessions.find((x) => x.id === sid).start_min + 60 }), "tok-a");
  assert.equal(r.status, 200, r.message); assert.equal(r.closed, 2);
  for (const [who, tok] of [[B, "tok-b"], [C, "tok-c"]]) {
    assert.deepEqual([rowOf(sid, who).status, rowOf(sid, who).end_code], ["expired", "moved"]);
    assert.match(await lineOf(tok, "request_closed"), /^Ana R\. moved the session to .*\. Ask again if that works\.$/);
  }
});

await test("LS7.2#38 2 locked of 3 spots and 1 waiting: spots 1 is refused, spots 2 closes the waiting one as filled", async () => {
  await lockStart();
  const sid = mk(A, 3 * 1440, { partners_wanted: 3 });
  lockedRow(sid, B); lockedRow(sid, C); await call("join", { id: sid }, "tok-d");
  const one = await call("edit", editOf(sid, { partners_wanted: 1 }), "tok-a");
  assert.equal(one.status, 409); assert.equal(one.message, "2 people are locked in. Spots can't go below that.");
  const two = await call("edit", editOf(sid, { partners_wanted: 2 }), "tok-a");
  assert.equal(two.status, 200, two.message); assert.equal(two.closed, 1);
  assert.deepEqual([rowOf(sid, D).status, rowOf(sid, D).end_code], ["expired", "filled"]);
  assert.equal(await lineOf("tok-d", "request_closed"), "That spot went to someone else.");
});

await test("LS7.2#39 #40 locked in at 6:00, B's own post at 6:30 is busy and at 7:30 goes up; a private session of B's doesn't count as the one open post", async () => {
  await lockStart();
  const sid = mk(A, 2 * 1440);
  lockedRow(sid, B);
  const T = new Date(db.tables.lift_sessions.find((x) => x.id === sid).starts_at);
  const at = (m) => { const t = new Date(T.getTime() + m * 60000); return { date: t.toISOString().slice(0, 10), start_min: t.getUTCHours() * 60 + t.getUTCMinutes() }; };
  const postAt = (m) => call("post", { session: { level: "intermediate", gym: "Forge Barbell", ...at(m), focus: "Push", partners_wanted: 1, note: "", open_to: "everyone", tz: "UTC" } }, "tok-b");
  const busy = await postAt(30);
  assert.equal(busy.status, 409); assert.match(busy.message, /^You're locked in at .* then\. You can't be in two places\.$/);
  const priv = mk(B, 4 * 1440, { visibility: "private", origin: "ask" }); lockedRow(priv, C);
  const ok = await postAt(90);
  assert.equal(ok.status, 200, ok.message);
  assert.equal(db.tables.lift_sessions.filter((x) => x.host_id === B && x.status === "open").length, 2, "the private one and the post");
});

await test("LS7.2#100 Can't make it 100 min out, locked 2 days ago: unwarned is would_be_late (nothing written, nobody told); warned is a late cancel; 3 days out unwarned is fine", async () => {
  await lockStart();
  const sid = mk(A, 100); lockedRow(sid, B); ago(sid, B, 2 * 1440);
  const r = await call("cancel", { id: sid, only: "locked", late_ok: false, reason: "work" }, "tok-b");
  assert.equal(r.status, 409); assert.equal(r.code, "would_be_late");
  assert.equal(rowOf(sid, B).status, "locked"); assert.equal(noticesTo(A).length, 0);
  const ok = await call("cancel", { id: sid, only: "locked", late_ok: true, reason: "work" }, "tok-b");
  assert.equal(ok.status, 200); assert.equal(ok.late, true); assert.equal(rowOf(sid, B).late_cancel, true);
  assert.equal(noticesTo(A, "partner_out").length, 1);
  const far = mk(C, 3 * 1440); lockedRow(far, B); ago(far, B, 2 * 1440);
  const f = await call("cancel", { id: far, only: "locked", late_ok: false }, "tok-b");
  assert.equal(f.status, 200, f.message); assert.equal(f.late, false); assert.equal(rowOf(far, B).late_cancel, false);
});

await test("LS7.2#104 B can't make a private session (from an ask) and a board one, both A's: the lines read That session is off. / The spot is open again.", async () => {
  await lockStart();
  const priv = mk(A, 3 * 1440, { visibility: "private", origin: "ask" }); lockedRow(priv, B);
  const board = mk(A, 5 * 1440); lockedRow(board, B);
  assert.equal((await call("cancel", { id: priv, only: "locked", reason: "plans" }, "tok-b")).status, 200);
  assert.equal((await call("cancel", { id: board, only: "locked" }, "tok-b")).status, 200);
  const lines = (await call("sessions", {}, "tok-a")).recent.filter((n) => n.kind === "partner_out").map((n) => n.line).sort();
  assert.deepEqual(lines, ["Ben P. can't make it · Plans changed. That session is off.", "Ben P. can't make it. The spot is open again."]);
  const p = db.tables.lift_sessions.find((x) => x.id === priv);
  assert.deepEqual([p.status, p.cancel_code], ["cancelled", "empty"]);
});

await test("LS7.2#91 S6a three reports only hide: B stays locked and keeps the card, nobody is told; S6b a moderator's take-down releases (never late) and tells everyone", async () => {
  await lockStart();
  db.tables.lift_reports = [];
  db.tables.lifters.find((l) => l.id === W).role = "moderator";
  const sid = mk(A, 100, { partners_wanted: 2 }); lockedRow(sid, B); ago(sid, B, 60);
  await call("join", { id: sid }, "tok-c");   // waiting (a request session, 100 min out: requests are still open)
  for (const t of ["tok-c", "tok-d", "tok-e"]) assert.equal((await call("report", { kind: "session", id: sid, reason: "Spam or fake" }, t)).status, 200);
  const s = db.tables.lift_sessions.find((x) => x.id === sid);
  assert.ok(s.hidden_at, "hidden by three reports");
  assert.equal((await call("board", {}, "tok-d")).sessions.some((x) => x.id === sid), false, "off the board");
  assert.equal(rowOf(sid, B).status, "locked");
  assert.equal((await call("sessions", {}, "tok-b")).locked.some((l) => l.session.id === sid), true, "B's card stays");
  assert.equal(noticesTo(B).length + noticesTo(C).length, 0, "nobody is told anything");
  net.emails.length = 0;
  const q = (await call("mod_reports", {}, "tok-w", train)).reports.find((x) => x.kind === "session");
  const r = await call("mod_resolve", { id: q.id, outcome: "actioned", hide: true }, "tok-w", train);
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([rowOf(sid, B).status, rowOf(sid, B).ended_by, rowOf(sid, B).late_cancel], ["cancelled", "system", false], "released, never late");
  assert.equal(rowOf(sid, C).status, "expired");
  assert.match(await lineOf("tok-b", "session_off"), /^Legs with Ana R\. · .* is off\.( \d more near your level\.)?$/);
  assert.equal(noticesTo(C, "request_closed").length, 1);
  assert.deepEqual(net.emails.map((m) => m.to), ["ben@example.com"], "the Session off email to the locked partner");
  assert.equal(s.cancel_code, "removed");
  assert.equal((await call("sessions", {}, "tok-b")).locked.length, 0, "the card goes");
});

await test("LS7.2#90 scan#9 scan#47 scan#76 a moderator bans B: B's hosted session is off, B's lock and request end, asks close, presence goes, everyone is told; B's next join is 403", async () => {
  await lockStart();
  db.tables.lift_reports = []; db.tables.lifter_presence = [];
  db.tables.lifters.find((l) => l.id === W).role = "moderator";
  const hosted = mk(B, 3 * 1440); lockedRow(hosted, C);
  const inA = mk(A, 4 * 1440); lockedRow(inA, B);
  const req = mk(D, 5 * 1440); await call("join", { id: req }, "tok-b");
  db.tables.lift_asks.push({ id: "a5a5a5a5-0000-4000-8000-000000000001", from_id: B, to_id: E, gym: "Iron Works", date: "2027-05-10", start_min: 600, tz: "UTC",
    starts_at: "2027-05-10T10:00:00.000Z", focus: "Pull", status: "pending", expires_at: "2027-05-05T10:00:00.000Z", responded_at: null, created_at: new Date(db.now()).toISOString() });
  // and an ask C sent to B: only an asker hears their ask closed (SPEC A5)
  db.tables.lift_asks.push({ id: "a5a5a5a5-0000-4000-8000-000000000002", from_id: C, to_id: B, gym: "Iron Works", date: "2027-05-11", start_min: 600, tz: "UTC",
    starts_at: "2027-05-11T10:00:00.000Z", focus: "Push", status: "pending", expires_at: "2027-05-06T10:00:00.000Z", responded_at: null, created_at: new Date(db.now()).toISOString() });
  assert.equal((await call("pulse", { set: "online" }, "tok-b")).status, 200);
  assert.equal(db.tables.lifter_presence.filter((x) => x.lifter_id === B).length, 1);
  assert.equal((await call("report", { kind: "session", id: hosted, reason: "Unsafe or harassing" }, "tok-c")).status, 200);
  const q = (await call("mod_reports", {}, "tok-w", train)).reports.find((x) => x.kind === "session");
  net.emails.length = 0;
  assert.equal((await call("mod_resolve", { id: q.id, outcome: "actioned", ban: true }, "tok-w", train)).status, 200);
  const h = db.tables.lift_sessions.find((x) => x.id === hosted);
  assert.deepEqual([h.status, h.cancel_code], ["cancelled", "account"]);
  assert.deepEqual([rowOf(inA, B).status, rowOf(inA, B).end_code, rowOf(inA, B).late_cancel], ["cancelled", "account", false]);
  assert.deepEqual([rowOf(req, B).status, rowOf(req, B).end_code], ["expired", "account"]);
  assert.deepEqual(db.tables.lift_asks.map((a) => a.status), ["expired", "expired"]);
  assert.equal(db.tables.lifter_presence.filter((x) => x.lifter_id === B).length, 0, "presence gone");
  assert.match(await lineOf("tok-c", "session_off"), /^Legs with Ben P\. · .* is off\.( \d more near your level\.)?$/);
  assert.equal(await lineOf("tok-a", "partner_out"), "Ben P. can't make it. The spot is open again.");
  assert.deepEqual(noticesTo(D).map((n) => n.kind), ["request_new"], "a request that only waited tells its host nothing (its card goes)");
  assert.deepEqual(noticesTo(E).map((n) => n.kind), [], "B asked E: E never asked, so E's card just goes");
  assert.equal(await lineOf("tok-c", "ask_closed"), "Your ask to Ben P. closed.", "C asked B: C is told");
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["ana@example.com", "cal@example.com"]);
  const j = await call("join", { id: mk(D, 6 * 1440) }, "tok-b");
  assert.equal(j.status, 403); assert.match(j.message, /^Your account can't post or join right now/);
  db.tables.lifters.find((l) => l.id === B).banned_at = null;
});

await test("LK3 review: a ban whose release fails says the ban is saved (not \"Nothing was changed\"); trying again releases", async () => {
  await lockStart();
  db.tables.lift_reports = [];
  db.tables.lifters.find((l) => l.id === W).role = "moderator";
  const inA = mk(A, 4 * 1440); lockedRow(inA, B);
  const hosted = mk(B, 3 * 1440);
  assert.equal((await call("report", { kind: "session", id: hosted, reason: "Unsafe or harassing" }, "tok-c")).status, 200);
  const q = (await call("mod_reports", {}, "tok-w", train)).reports.find((x) => x.kind === "session");
  db.failRpc("lift_release");
  const r = await call("mod_resolve", { id: q.id, outcome: "actioned", ban: true }, "tok-w", train);
  db.failRpc("lift_release", false);
  assert.equal(r.status, 500);
  assert.equal(r.message, "The ban is saved, but their sessions couldn't be released just now. Try again.");
  assert.ok(db.tables.lifters.find((l) => l.id === B).banned_at, "the ban is written");
  assert.equal(rowOf(inA, B).status, "locked", "not released yet");
  const again = await call("mod_resolve", { id: q.id, outcome: "actioned", ban: true }, "tok-w", train);
  assert.equal(again.status, 200, again.message);
  assert.deepEqual([rowOf(inA, B).status, rowOf(inA, B).end_code], ["cancelled", "account"]);
  db.tables.lifters.find((l) => l.id === B).banned_at = null;
});

await test("LS7.2#89 scan#90 F deletes their account while locked into A's session and hosting one with C: A gets partner_out, C session_off, both name F; no row of F's remains", async () => {
  await lockStart();
  const F = "f2f2f2f2-f2f2-4f2f-8f2f-f2f2f2f2f2f2";
  users["tok-f"] = { id: F, email: "fay@example.com", user_metadata: { name: "Fay Gold" } };
  await call("board", {}, "tok-f");
  db.tables.lifters.find((l) => l.id === F).created_at = "2027-01-01T00:00:00.000Z";
  const inA = mk(A, 3 * 1440); lockedRow(inA, F);
  const hosted = mk(F, 4 * 1440); lockedRow(hosted, C);
  net.emails.length = 0;
  const r = await call("delete_account", {}, "tok-f", train);
  assert.equal(r.status, 200, r.message);
  assert.equal(await lineOf("tok-a", "partner_out"), "Fay G. can't make it. The spot is open again.");
  assert.match(await lineOf("tok-c", "session_off"), /^Legs with Fay G\. · .* is off\.( \d more near your level\.)?$/);
  assert.deepEqual(net.emails.map((m) => m.to).sort(), ["ana@example.com", "cal@example.com"], "the host hears too (scan #90)");
  assert.ok(!db.tables.lifters.some((l) => l.id === F));
  assert.ok(!db.tables.lift_partners.some((p) => p.lifter_id === F));
  assert.ok(!db.tables.lift_notices.some((n) => n.lifter_id === F || n.actor_id === F), "the notices keep the name, not the id");
  const h = db.tables.lift_sessions.find((x) => x.id === hosted);
  assert.deepEqual([h.host_id, h.status, h.cancel_code], [null, "cancelled", "account"]);
  assert.equal(rowOf(hosted, C).status, "cancelled");
  assert.equal((await call("sessions", {}, "tok-a")).hosting.spots_left, 1, "A's spot is open again");
});

/* ── check-in, running late, the review gate (SPEC 7.2 #46-#55, #57; slice LK4) ── */
const startsOf = (sid) => Date.parse(db.tables.lift_sessions.find((x) => x.id === sid).starts_at);
/** Puts the clock `mins` minutes from the session's start (negative: before it). */
const atT = (sid, mins) => db.at(new Date(startsOf(sid) + mins * 60000).toISOString());

await test("LS7.2#46 locked, T-31: checkin is 409 Check-in opens at …; T-30: ok, here 1, need 2; again: again true and still one here notice", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  atT(sid, -31);
  const early = await call("checkin", { id: sid }, "tok-b");
  assert.equal(early.status, 409); assert.equal(early.code, "early");
  const opens = startsOf(sid) - 30 * 60000, d = new Date(opens);
  assert.equal(early.message, `Check-in opens at ${(d.getUTCHours() % 12) || 12}:${String(d.getUTCMinutes()).padStart(2, "0")} ${d.getUTCHours() >= 12 ? "PM" : "AM"}.`);
  assert.equal(Date.parse(early.opens_at), opens);
  atT(sid, -30);
  const r = await call("checkin", { id: sid }, "tok-b");
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([r.ok, r.again, r.here, r.need, r.everyone], [true, false, 1, 2, false]);
  const again = await call("checkin", { id: sid }, "tok-b");
  assert.deepEqual([again.status, again.again, again.here], [200, true, 1]);
  assert.equal(noticesTo(A, "here").length, 1, "the host hears once");
  assert.equal(await lineOf("tok-a", "here"), "Ben P. is here.");
  assert.equal(noticesTo(B, "here").length, 0, "nobody hears about themselves");
  assert.equal(net.emails.filter((m) => m.to === "ana@example.com").length, 0, "here is in-app only");
  const box = (await call("sessions", {}, "tok-a")).locked[0];
  assert.deepEqual(box.people.map((p) => [p.id, p.here]), [[B, true]]);
  assert.equal((await call("sessions", {}, "tok-b")).locked[0].me_here, true);
});

await test("LS7.2#47 T+30: checkin ok; T+31: 409 closed", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  atT(sid, 30);
  assert.equal((await call("checkin", { id: sid }, "tok-b")).status, 200);
  atT(sid, 31);
  const r = await call("checkin", { id: sid }, "tok-a");
  assert.equal(r.status, 409); assert.equal(r.message, "Check-in closed 30 minutes after the start.");
  assert.equal(db.tables.session_checkins.filter((c) => c.session_id === sid).length, 1);
});

await test("LS7.2#48 #50 a waiting requester, a stranger and a host with nobody locked in: checkin is 403", async () => {
  await lockStart();
  const sid = mk(A, 300, { partners_wanted: 2 });
  assert.equal((await call("join", { id: sid }, "tok-b")).status, 200);
  atT(sid, -10);
  for (const tok of ["tok-b", "tok-c", "tok-a"]) {
    const r = await call("checkin", { id: sid }, tok);
    assert.equal(r.status, 403, tok); assert.equal(r.message, "You're not locked in to this session.");
  }
  assert.equal((db.tables.session_checkins || []).filter((c) => c.session_id === sid).length, 0);
});

await test("LS7.2#49 a called-off session: checkin and late are 404 This session was called off.", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  assert.equal((await call("delete", { id: sid }, "tok-a")).status, 200);
  atT(sid, -10);
  for (const [a, b] of [["checkin", {}], ["late", { minutes: 5 }]]) {
    const r = await call(a, { id: sid, ...b }, "tok-b");
    assert.equal(r.status, 404, a); assert.equal(r.message, "This session was called off.");
  }
});

await test("LS7.2#51 both checked in at T-10: a review at T-5 is refused, at T+1 allowed; to_review lists the partner from T", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  atT(sid, -10);
  for (const tok of ["tok-a", "tok-b"]) assert.equal((await call("checkin", { id: sid }, tok)).status, 200);
  assert.equal((await call("checkin", { id: sid }, "tok-a")).everyone, true, "everyone here");
  atT(sid, -5);
  assert.equal((await call("review", { session_id: sid, subject_id: A, outcome: "great" }, "tok-b")).status, 409);
  assert.ok(!(await call("to_review", {}, "tok-b")).items.some((i) => i.session.id === sid));
  atT(sid, 1);
  const it = (await call("to_review", {}, "tok-b")).items.find((i) => i.session.id === sid);
  assert.deepEqual(it.people.map((p) => p.id), [A]);
  assert.equal(it.session.me_here, true, "I checked in");
  assert.equal((await call("review", { session_id: sid, subject_id: A, outcome: "great" }, "tok-b")).status, 200);
});

await test("LS7.2#52 only one checked in: the other's review at T+10 is refused (and not listed), at T+31 allowed", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  atT(sid, -10);
  assert.equal((await call("checkin", { id: sid }, "tok-b")).status, 200);
  atT(sid, 10);
  const r = await call("review", { session_id: sid, subject_id: B, outcome: "good" }, "tok-a");
  assert.equal(r.status, 409); assert.equal(r.message, "Reviews open 30 minutes after the start, or at the start once you've both checked in.");
  assert.ok(!(await call("to_review", {}, "tok-a")).items.some((i) => i.session.id === sid));
  atT(sid, 30);
  assert.equal((await call("review", { session_id: sid, subject_id: B, outcome: "good" }, "tok-a")).status, 409, "at exactly T+30 check-in is still open");
  atT(sid, 31);
  const it = (await call("to_review", {}, "tok-a")).items.find((i) => i.session.id === sid);
  assert.equal(it.people[0].id, B);
  assert.equal(it.session.me_here, false, "I never checked in: the page says Check-in closed (SPEC 5.4 over)");
  assert.equal((await call("review", { session_id: sid, subject_id: B, outcome: "good" }, "tok-a")).status, 200);
});

await test("LS7.2#53 (LK4 half) a no-show review: the reviewer checked in and the subject didn't, then both checked in: saved both times and the moderators are emailed", async () => {
  await lockStart();
  const s1 = mk(A, 300); lockedRow(s1, B);
  const s2 = mk(A, 600, { gym: "Forge", gym_key: "tx:forge" }); lockedRow(s2, B);
  atT(s1, -5); assert.equal((await call("checkin", { id: s1 }, "tok-a")).status, 200);
  atT(s1, 31); net.emails.length = 0;
  assert.equal((await call("review", { session_id: s1, subject_id: B, outcome: "no_show" }, "tok-a")).status, 200);
  assert.deepEqual(net.emails.map((m) => m.to), ["mods@example.com"]);
  atT(s2, -5);
  for (const tok of ["tok-a", "tok-b"]) assert.equal((await call("checkin", { id: s2 }, tok)).status, 200);
  atT(s2, 1); net.emails.length = 0;
  assert.equal((await call("review", { session_id: s2, subject_id: B, outcome: "no_show" }, "tok-a")).status, 200, "a no-show is always accepted (moderators only)");
  assert.deepEqual(net.emails.map((m) => m.to), ["mods@example.com"]);
});

/* ── Shows up (LK5) ── */
const cron = async () => {
  if (!globalThis.__reminders) { await import("../functions/spotme-reminders/index.ts"); globalThis.__reminders = handlers[handlers.length - 1]; }
  return globalThis.__reminders(new Request("https://x", { method: "POST", headers: { "x-cron-key": env.CRON_KEY } })).then((r) => r.json());
};
const lifterOf = (id) => db.tables.lifters.find((l) => l.id === id);

await test("LS7.2#56 five kept sessions with two partners: refreshRely sets shows_up and the board shows host.shows_up; a late call-off and a no-show take it away; rely reaches the moderator queue and nowhere else", async () => {
  await lockStart();
  db.tables.lift_reviews = []; db.tables.session_checkins = []; db.tables.lift_reports = [];
  for (const l of db.tables.lifters) { l.shows_up = false; l.rely = {}; }
  lifterOf(W).role = "moderator";
  const ids = [300, 600, 900, 1200, 1500].map((m) => mk(A, m, { gym: `Gym ${m}`, gym_key: `tx:gym ${m}` }));
  ids.forEach((sid, i) => lockedRow(sid, i < 3 ? B : C));
  for (const [i, sid] of ids.entries()) {
    atT(sid, -5);
    for (const tok of ["tok-a", i < 3 ? "tok-b" : "tok-c"]) assert.equal((await call("checkin", { id: sid }, tok)).status, 200);
    atT(sid, 31);
    const r = await cron();
    assert.ok(r.refreshed >= 2, "the host and the partner (and anyone from the last 24 hours again)");
  }
  assert.equal(lifterOf(A).shows_up, true);
  assert.deepEqual({ ...lifterOf(A).rely, at: undefined }, { kept: 5, late: 0, no_show: 0, counted: 5, partners: 2, at: undefined });
  assert.equal(lifterOf(B).shows_up, false, "B kept 3 with one partner");
  const me = (await call("board", {}, "tok-a")).me;
  assert.deepEqual([me.shows_up, me.kept], [true, 5]);
  assert.deepEqual([(await call("board", {}, "tok-b")).me.kept, (await call("board", {}, "tok-b")).me.shows_up], [3, false], "my own 3 of 5");
  const next = mk(A, 600, { gym: "Later Gym", gym_key: "tx:later gym" });
  assert.equal((await call("board", {}, "tok-d")).sessions.find((x) => x.id === next).host.shows_up, true, "host.shows_up on the board");
  assert.equal((await call("member", { id: A }, "tok-d")).member.shows_up, true);
  // a late call-off (locked well before, inside 2 hours) and a no-show while C checked in
  const late = mk(A, 3000, { gym: "Late Gym", gym_key: "tx:late gym" }); lockedRow(late, B);
  atT(late, -60);
  const off = await call("delete", { id: late }, "tok-a");
  assert.equal(off.status, 200, off.message); assert.equal(off.late, true);
  assert.equal(lifterOf(A).rely.late, 1, "refreshed by the call-off");
  assert.equal(lifterOf(B).rely.late, 0, "the host's call-off excuses the partner");
  const ns = mk(A, 4500, { gym: "No Gym", gym_key: "tx:no gym" }); lockedRow(ns, C);
  atT(ns, -5); assert.equal((await call("checkin", { id: ns }, "tok-c")).status, 200);
  atT(ns, 31);
  assert.equal((await call("review", { session_id: ns, subject_id: A, outcome: "no_show", note: "Waited 30 min" }, "tok-c")).status, 200);
  assert.deepEqual({ ...lifterOf(A).rely, at: undefined }, { kept: 5, late: 1, no_show: 1, counted: 7, partners: 2, at: undefined });
  assert.equal(lifterOf(A).shows_up, false, "5 of 7 is under 90%");
  assert.equal((await call("member", { id: A }, "tok-d")).member.shows_up, false);
  // moderators see the counts on the reported member; members never do
  const q = (await call("mod_reports", {}, "tok-w", train)).reports.find((x) => x.kind === "lifter" && x.subject.member.id === A);
  assert.deepEqual(q.subject.rely, { kept: 5, late: 1, no_show: 1, counted: 7 });
  assert.equal(q.reason, "No-show"); assert.equal(q.text, "Waited 30 min");
  const seen = JSON.stringify([await call("member", { id: A }, "tok-b"), await call("board", {}, "tok-b"), await call("sessions", {}, "tok-b"), await call("to_review", {}, "tok-c")]);
  assert.ok(!/"rely"|"no_show":\s*\d|"counted"/.test(seen), "rely is in the moderator queue item and nowhere else");
  assert.ok(!JSON.stringify((await call("board", {}, "tok-a")).me).includes("rely"), "my own view carries kept (capped) and the badge, never rely");
});

await test("LS7.2#96 only B checked in, no reviews: refreshRely counts the session as nothing (unknown) for either of them", async () => {
  await lockStart();
  db.tables.lift_reviews = []; db.tables.session_checkins = [];
  for (const l of db.tables.lifters) { l.shows_up = false; l.rely = {}; }
  const sid = mk(A, 300); lockedRow(sid, B);
  atT(sid, -5); assert.equal((await call("checkin", { id: sid }, "tok-b")).status, 200);
  atT(sid, 31);
  assert.equal((await cron()).refreshed, 2);
  for (const who of [A, B]) assert.deepEqual({ ...lifterOf(who).rely, at: undefined }, { kept: 0, late: 0, no_show: 0, counted: 0, partners: 0, at: undefined });
  assert.equal(lifterOf(B).shows_up, false);
});

await test("scan#65 scan#92 a no-show review appears in mod_reports (with no moderator email set), once per reviewer and member; a Great review files nothing", async () => {
  await lockStart();
  db.tables.lift_reviews = []; db.tables.session_checkins = []; db.tables.lift_reports = [];
  lifterOf(W).role = "moderator";
  const mail = env.MODERATOR_EMAIL; delete env.MODERATOR_EMAIL;
  try {
    const s1 = mk(A, 300); lockedRow(s1, B);
    const s2 = mk(A, 900, { gym: "Forge", gym_key: "tx:forge" }); lockedRow(s2, B);
    atT(s1, -5); await call("checkin", { id: s1 }, "tok-a");
    atT(s1, 31); net.emails.length = 0;
    assert.equal((await call("review", { session_id: s1, subject_id: B, outcome: "no_show", note: "Never came" }, "tok-a")).status, 200);
    assert.equal(net.emails.length, 0, "no email without MODERATOR_EMAIL");
    const q = (await call("mod_reports", {}, "tok-w", train)).reports;
    assert.equal(q.length, 1);
    assert.deepEqual([q[0].kind, q[0].reason, q[0].text, q[0].subject.member.id, q[0].reporter.id], ["lifter", "No-show", "Never came", B, A]);
    atT(s2, 31);
    assert.equal((await call("review", { session_id: s2, subject_id: B, outcome: "no_show" }, "tok-a")).status, 200, "a second no-show of the same member is saved");
    assert.equal(db.tables.lift_reports.length, 1, "and is already in the queue (one report per reviewer and member)");
    assert.equal((await call("review", { session_id: s2, subject_id: A, outcome: "great" }, "tok-b")).status, 200);
    assert.equal(db.tables.lift_reports.length, 1, "a Great review files nothing");
  } finally { env.MODERATOR_EMAIL = mail; }
});

await test("LK5 review scan#92 a repeat no-show after the moderator closed the first report opens it again (no email set); an older closed report of another kind too", async () => {
  await lockStart();
  db.tables.lift_reviews = []; db.tables.session_checkins = []; db.tables.lift_reports = [];
  lifterOf(W).role = "moderator";
  const mail = env.MODERATOR_EMAIL; delete env.MODERATOR_EMAIL;
  try {
    const s1 = mk(A, 300); lockedRow(s1, B);
    const s2 = mk(A, 900, { gym: "Forge", gym_key: "tx:forge" }); lockedRow(s2, B);
    atT(s1, -5); await call("checkin", { id: s1 }, "tok-a");
    atT(s1, 31);
    assert.equal((await call("review", { session_id: s1, subject_id: B, outcome: "no_show", note: "first" }, "tok-a")).status, 200);
    const q1 = (await call("mod_reports", {}, "tok-w", train)).reports;
    assert.equal(q1.length, 1);
    assert.equal((await call("mod_resolve", { id: q1[0].id, outcome: "dismissed", note: "talked to them" }, "tok-w", train)).status, 200);
    assert.equal((await call("mod_reports", {}, "tok-w", train)).reports.length, 0, "closed");
    atT(s2, -5); await call("checkin", { id: s2 }, "tok-a");
    atT(s2, 31);
    assert.equal((await call("review", { session_id: s2, subject_id: B, outcome: "no_show", note: "second" }, "tok-a")).status, 200);
    const q2 = (await call("mod_reports", {}, "tok-w", train)).reports;
    assert.equal(q2.length, 1, "the second no-show is in the queue");
    assert.deepEqual([q2[0].reason, q2[0].text, q2[0].subject.member.id, q2[0].subject.rely.no_show], ["No-show", "second", B, 2]);
    assert.equal(db.tables.lift_reports.length, 1, "still one row per reviewer and member");
    assert.deepEqual([db.tables.lift_reports[0].resolved_at, db.tables.lift_reports[0].resolution], [null, null]);
    // an older Harassment report by C on B, dismissed: C's no-show still reaches moderators
    db.tables.lift_reports = [];
    db.tables.lift_reports.push({ id: "99999999-9999-4999-8999-999999999999", reporter_id: C, subject_type: "lifter", subject_id: B, reason: "Unsafe or harassing", details: "old", status: "dismissed", created_at: new Date(db.now() - 864e5).toISOString(), resolved_at: new Date(db.now()).toISOString(), resolution: null });
    const s3 = mk(C, 1500, { gym: "Anvil", gym_key: "tx:anvil" }); lockedRow(s3, B);
    atT(s3, -5); await call("checkin", { id: s3 }, "tok-c");
    atT(s3, 31);
    assert.equal((await call("review", { session_id: s3, subject_id: B, outcome: "no_show" }, "tok-c")).status, 200);
    const q3 = (await call("mod_reports", {}, "tok-w", train)).reports;
    assert.deepEqual(q3.map((x) => [x.reason, x.text, x.reporter.id]), [["No-show", "", C]]);
  } finally { env.MODERATOR_EMAIL = mail; }
});

await test("LK5 review refreshRely: a failed read writes nothing (the badge and the record stay); 250 sessions read 100 ids at a time and still count", async () => {
  const { refreshRely } = await import("../functions/_shared/lockin.ts");
  await lockStart();
  db.tables.lift_reviews = []; db.tables.session_checkins = []; db.tables.lift_reports = [];
  const held = { kept: 6, late: 0, no_show: 0, counted: 6, partners: 2, at: "2027-01-01T00:00:00.000Z" };
  Object.assign(lifterOf(A), { shows_up: true, rely: { ...held } });
  const sid = mk(A, -600); lockedRow(sid, B);
  db.tables.session_checkins.push({ session_id: sid, lifter_id: A, at: new Date(db.now()).toISOString() }, { session_id: sid, lifter_id: B, at: new Date(db.now()).toISOString() });
  for (const t of ["session_checkins", "lift_partners", "lift_reviews"]) {
    db.failReads(t);
    try { assert.equal(await refreshRely(db, A), null, `${t} failed: nothing written`); } finally { db.failReads(t, false); }
    assert.deepEqual([lifterOf(A).shows_up, lifterOf(A).rely], [true, held], `${t}: the badge and the record stay`);
  }
  // a long-time member: 250 locked sessions over 170 days (and 40 older ones), hosts A and C in turn, both checked in each time
  db.tables.lift_sessions = []; db.tables.lift_partners = []; db.tables.session_checkins = [];
  for (let i = 0; i < 290; i++) {
    const host = i % 2 ? A : C, s2 = mk(host, -(i < 250 ? 60 + i * 980 : (181 + i - 250) * 1440));
    lockedRow(s2, B);
    for (const who of [host, B]) db.tables.session_checkins.push({ session_id: s2, lifter_id: who, at: new Date(db.now()).toISOString() });
  }
  let widest = 0;
  const spy = { ...db, from: (n) => { const b = db.from(n), inn = b.in; b.in = (k, a) => { widest = Math.max(widest, a.length); return inn(k, a); }; return b; } };
  const r = await refreshRely(spy, B);
  assert.ok(widest > 0 && widest <= 100, `no in() list over 100 ids (widest ${widest})`);
  assert.equal(r.shows_up, true); assert.equal(lifterOf(B).shows_up, true);
  assert.deepEqual([r.no_show, r.late, r.partners], [0, 0, 2]);
  assert.equal(r.kept, r.counted, "every counted session kept");
});

await test("LK5 review the nightly part: a badge holder with no new activity loses the badge once the 180 days have passed; a fresh one is left alone", async () => {
  const { refreshRely } = await import("../functions/_shared/lockin.ts");
  await lockStart();
  db.tables.lift_reviews = []; db.tables.session_checkins = []; db.tables.lift_reports = [];
  for (const l of db.tables.lifters) { l.shows_up = false; l.rely = {}; }
  for (const [i, m] of [-2000, -3000, -4000, -6000, -8000].entries()) {
    const sid = mk(A, m), p = i % 2 ? B : C; lockedRow(sid, p);
    for (const who of [A, p]) db.tables.session_checkins.push({ session_id: sid, lifter_id: who, at: new Date(db.now()).toISOString() });
  }
  assert.equal((await refreshRely(db, A)).shows_up, true);
  db.tick(12 * 60);
  await cron();
  assert.equal(lifterOf(A).rely.at, new Date(db.now() - 12 * 36e5).toISOString(), "recounted 12 hours ago: not again");
  db.tick(181 * 1440);
  const r = await cron();
  assert.equal(lifterOf(A).shows_up, false, "every commitment is older than 180 days");
  assert.equal(lifterOf(A).rely.counted, 0);
  assert.ok(r.refreshed >= 1);
  assert.equal(lifterOf(A).rely.at, new Date(db.now()).toISOString());
});

await test("LS7.2#54 a declined requester: to_review doesn't list the session and review is refused", async () => {
  await lockStart();
  const sid = mk(A, 300, { partners_wanted: 2 });
  await call("join", { id: sid }, "tok-b"); await call("decline", { id: sid, lifter: B }, "tok-a");
  atT(sid, 60);
  assert.ok(!(await call("to_review", {}, "tok-b")).items.some((i) => i.session.id === sid));
  assert.ok(!(await call("to_review", {}, "tok-a")).items.some((i) => i.session.id === sid), "the host has nobody to review either");
  assert.equal((await call("review", { session_id: sid, subject_id: A, outcome: "great" }, "tok-b")).status, 403);
});

await test("LS7.2#55 late: 7 minutes 400; at T-121 409 early; at T-60 ok with a late notice and an email; a 4th 409 enough; after checking in 409 here", async () => {
  await lockStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  atT(sid, -60);
  const seven = await call("late", { id: sid, minutes: 7 }, "tok-b");
  assert.equal(seven.status, 400); assert.equal(seven.message, "Pick 5, 10 or 15 minutes.");
  atT(sid, -121);
  const early = await call("late", { id: sid, minutes: 10 }, "tok-b");
  assert.equal(early.status, 409); assert.equal(early.message, "You can send this from 2 hours before.");
  atT(sid, -60); net.emails.length = 0;
  const ok = await call("late", { id: sid, minutes: 10 }, "tok-b");
  assert.equal(ok.status, 200, ok.message); assert.deepEqual([ok.minutes, ok.sent], [10, 1]);
  assert.equal(await lineOf("tok-a", "late"), "Ben P. is running 10 min late.");
  assert.deepEqual(net.emails.map((m) => m.to), ["ana@example.com"], "late is emailed at once (policy now)");
  assert.equal((await call("sessions", {}, "tok-a")).locked[0].people[0].late, 10);
  assert.equal((await call("late", { id: sid, minutes: 15 }, "tok-b")).sent, 2);
  const third = await call("late", { id: sid, minutes: 5 }, "tok-b");
  assert.equal(third.sent, 3);
  assert.equal((await call("sessions", {}, "tok-b")).locked[0].late_left, 0);
  assert.equal(noticesTo(A, "late").length, 3, "each note is heard");
  const fourth = await call("late", { id: sid, minutes: 5 }, "tok-b");
  assert.equal(fourth.status, 409); assert.equal(fourth.message, "You've told them three times. See you there.");
  atT(sid, -20);
  assert.equal((await call("checkin", { id: sid }, "tok-a")).status, 200);
  const here = await call("late", { id: sid, minutes: 5 }, "tok-a");
  assert.equal(here.status, 409); assert.equal(here.message, "You're checked in already.");
  atT(sid, 31);
  assert.equal((await call("late", { id: sid, minutes: 5 }, "tok-b")).message, "Check-in closed 30 minutes after the start.");
  assert.equal((await call("late", { id: sid, minutes: 5 })).status, 401, "signed out");
});

await test("LS7.2#57 a waiting (not locked) requester on a Test Day: no result can be entered for them and they can't confirm one", async () => {
  await lockStart();
  const sid = mk(A, 300, { focus: "Test day", partners_wanted: 4, instant: true });
  lockedRow(sid, C);
  db.tables.lift_partners.push({ session_id: sid, lifter_id: B, joined_at: new Date(db.now()).toISOString(), status: "requested", requested_at: new Date(db.now()).toISOString(),
    locked_at: null, ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
  atT(sid, 60);
  const forB = await call("record_result", { session_id: sid, lifter_id: B, event: "bench", value: 100, bodyweight_kg: 80 }, "tok-a", train);
  assert.equal(forB.status, 400); assert.equal(forB.message, "Pick someone who was at this Test Day.");
  const forC = await call("record_result", { session_id: sid, lifter_id: C, event: "bench", value: 100, bodyweight_kg: 80 }, "tok-a", train);
  assert.equal(forC.status, 200, forC.message);
  const rid = db.tables.test_results.find((r) => r.session_id === sid && r.lifter_id === C).id;
  assert.equal((await call("confirm_result", { id: rid }, "tok-b", train)).status, 403, "a waiting requester can't witness");
});

await test("LS3.4 checkin and late tell everyone else committed: a host of two hears each partner, and partners hear each other", async () => {
  await lockStart();
  const sid = mk(A, 300, { partners_wanted: 2 }); lockedRow(sid, B); lockedRow(sid, C);
  atT(sid, -10);
  assert.equal((await call("late", { id: sid, minutes: 5 }, "tok-c")).status, 200);
  assert.equal((await call("checkin", { id: sid }, "tok-b")).need, 3);
  assert.deepEqual([noticesTo(A, "here").length, noticesTo(C, "here").length, noticesTo(B, "here").length], [1, 1, 0]);
  assert.deepEqual([noticesTo(A, "late").length, noticesTo(B, "late").length, noticesTo(C, "late").length], [1, 1, 0]);
  assert.ok(db.tables.lift_notices.every((n) => !JSON.stringify(n.facts).includes("@")), "no email in facts");
});

/* ── session chat and Block (GYMS_CONNECT_SPEC 6 and 8, slice G6): the real `spotme-train` send / thread / inbox and
   `spotme` block / unblock / blocks on the twins ── */
const say = (tok, id, x) => call("send", { id, ...(typeof x === "string" ? { body: x } : { quick: x.quick }) }, tok, train);
const threadOf = (tok, id) => call("thread", { id }, tok, train);
const chatStart = async () => { await lockStart(); db.tables.lift_messages = []; db.tables.lift_blocks = []; db.tables.lift_connections = []; db.tables.lift_reports = []; db.tables.sent_messages = []; };

await test("GC-S9 GC-S10 two strangers, and a request not yet locked: send is 403 This chat is closed. either way", async () => {
  await chatStart();
  const r = await say("tok-c", D, { quick: "on_way" });
  assert.deepEqual([r.status, r.message], [403, "This chat is closed."]);
  const sid = mk(A, 300); await call("join", { id: sid }, "tok-b");
  assert.equal(rowOf(sid, B).status, "requested");
  assert.equal((await say("tok-b", A, { quick: "on_way" })).status, 403);
  assert.equal((await say("tok-a", B, { quick: "on_way" })).status, 403);
  assert.equal(db.tables.lift_messages.length, 0);
});

await test("GC-S11 a fresh lock: the partner's typing is 403 Quick replies until …; a quick reply is stored with session_id and quick, its text from QUICK", async () => {
  await chatStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  const typed = await say("tok-b", A, "Hey, by the racks?");
  assert.deepEqual([typed.status, typed.message], [403, "Quick replies until Ana R. answers."]);
  const q = await say("tok-b", A, { quick: "front_desk" });
  assert.equal(q.status, 200, q.message);
  const m = db.tables.lift_messages.at(-1);
  assert.deepEqual([m.sender_id, m.recipient_id, m.session_id, m.quick, m.body], [B, A, sid, "front_desk", "Meet at the front desk."]);
  const t = await threadOf("tok-a", B);
  assert.deepEqual([t.mode, t.can_type, t.session.id], ["session", true, sid], "the host can type: Ben sent one");
  assert.equal(t.messages[0].quick, "front_desk");
  assert.equal(Object.keys(t.quick).length, 6);
  assert.equal(noticesTo(A, "msg").length, 1, "one msg notice to the host");
  assert.equal(await lineOf("tok-a", "msg"), "Ben P.: Meet at the front desk.");
});

await test("GC-S12 the host answered once: the partner types \"By the racks\" (stored); a phone number is 400 with the partners-you-keep sentence; 201 characters is 400", async () => {
  await chatStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  assert.equal((await say("tok-a", B, { quick: "on_way" })).status, 200);
  const ok = await say("tok-b", A, "By the racks");
  assert.equal(ok.status, 200, ok.message); assert.equal(db.tables.lift_messages.at(-1).body, "By the racks"); assert.equal(db.tables.lift_messages.at(-1).quick, null);
  const phone = await say("tok-b", A, "text me 714 555 0134");
  assert.deepEqual([phone.status, phone.message], [400, 'Take out "714 555 0134". Contact details are for partners you keep.']);
  const long = await say("tok-b", A, "x".repeat(201));
  assert.deepEqual([long.status, long.message], [400, "Keep it under 200 characters."]);
  assert.equal(db.tables.lift_messages.length, 2);
});

await test("GC-S13 three unanswered: the fourth is 429 Wait for … to answer.; after their reply, ok; GC-S16 an unknown quick id is 400", async () => {
  await chatStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  for (const qid of ["on_way", "here_where", "see_you"]) assert.equal((await say("tok-b", A, { quick: qid })).status, 200);
  const fourth = await say("tok-b", A, { quick: "on_way" });
  assert.deepEqual([fourth.status, fourth.message], [429, "Wait for Ana R. to answer."]);
  assert.equal(noticesTo(A, "msg").length, 1, "one notice for the unread run, not three");
  assert.equal((await say("tok-a", B, { quick: "see_you" })).status, 200);
  assert.equal((await say("tok-b", A, { quick: "on_way" })).status, 200);
  const bad = await say("tok-b", A, { quick: "call_me" });
  assert.deepEqual([bad.status, bad.message], [400, "Pick one of the quick replies."]);
  // 30 of mine in one chat is the cap
  await chatStart();
  const s2 = mk(A, 300); lockedRow(s2, B);
  for (let i = 0; i < 30; i++) { assert.equal((await say("tok-b", A, { quick: "on_way" })).status, 200, `#${i + 1}`); await say("tok-a", B, { quick: "see_you" }); }
  const full = await say("tok-b", A, { quick: "on_way" });
  assert.deepEqual([full.status, full.message], [429, "That's the limit for this chat. Pick it up at the gym."]);
});

await test("GC-S14 T+181, after Can't make it, after A blocks B: send is 403 closed; thread still reads the messages as closed (the blocker's, with Report); nothing purges them while a report is open", async () => {
  await chatStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  await say("tok-b", A, { quick: "on_way" }); await say("tok-a", B, { quick: "see_you" });
  atT(sid, 181);
  assert.equal((await say("tok-b", A, { quick: "thanks" })).status, 403, "T+181");
  for (const tok of ["tok-a", "tok-b"]) { const t = await threadOf(tok, tok === "tok-a" ? B : A); assert.deepEqual([t.status, t.mode, t.messages.length], [200, "closed", 2]); }
  assert.equal((await threadOf("tok-b", A)).can_keep, true, "G7: the closed chat after training together offers Keep");
  await chatStart();
  const s2 = mk(A, 300); lockedRow(s2, B);
  await say("tok-b", A, { quick: "on_way" }); await say("tok-a", B, { quick: "see_you" });
  assert.equal((await call("cancel", { id: s2 }, "tok-b")).status, 200);
  assert.equal((await say("tok-b", A, { quick: "thanks" })).status, 403, "after Can't make it");
  assert.equal((await threadOf("tok-a", B)).mode, "closed");
  await chatStart();
  const s3 = mk(A, 300); lockedRow(s3, B);
  await say("tok-b", A, { quick: "on_way" }); await say("tok-a", B, { quick: "see_you" });
  assert.equal((await call("block", { id: B }, "tok-a")).status, 200);
  assert.equal((await say("tok-a", B, { quick: "thanks" })).status, 403, "the blocker can't send either");
  const t = await threadOf("tok-a", B);
  assert.deepEqual([t.status, t.mode, t.blocked, t.messages.length], [200, "closed", true, 2]);
  const theirs = t.messages.find((m) => !m.mine);
  assert.equal((await call("report", { kind: "message", id: theirs.id, reason: "Unsafe or harassing" }, "tok-a", train)).status, 200, "Report works on a closed chat");
  db.tick(31 * 1440);
  assert.equal(db.tables.lift_messages.length, 2, "31 days on with a report open: kept (the purge arrives with the cron, LK8, and skips open reports)");
});

await test("GC-S15 two partners of the same host on a Test Day: one sends to the other is 403 closed", async () => {
  await chatStart();
  const sid = mk(A, 300, { focus: "Test day", partners_wanted: 4, instant: true }); lockedRow(sid, B); lockedRow(sid, C);
  assert.equal((await say("tok-b", C, { quick: "on_way" })).status, 403);
  assert.equal((await say("tok-b", A, { quick: "on_way" })).status, 200, "each partner and the host do have a chat");
});

await test("GC-S17 a banned member: send and accepting a request are refused with the standing sentence; thread, block and declining work", async () => {
  await chatStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  await say("tok-a", B, { quick: "on_way" });
  db.tables.lift_connections.push({ requester_id: C, addressee_id: B, status: "pending", note: "", created_at: new Date(db.now()).toISOString() });
  db.tables.lift_connections.push({ requester_id: D, addressee_id: B, status: "pending", note: "", created_at: new Date(db.now()).toISOString() });
  db.tables.lifters.find((l) => l.id === B).banned_at = new Date(db.now()).toISOString();
  const s = await say("tok-b", A, { quick: "see_you" });
  assert.equal(s.status, 403); assert.match(s.message, /can't post right now/);
  const acc = await call("respond", { id: C, accept: true }, "tok-b");
  assert.equal(acc.status, 403); assert.match(acc.message, /can't post or join right now/);
  const t = await threadOf("tok-b", A);
  assert.deepEqual([t.status, t.mode, t.can_type], [200, "session", false], "reads, can't type");
  assert.equal((await call("respond", { id: D, accept: false }, "tok-b")).status, 200, "decline");
  assert.equal((await call("block", { id: A }, "tok-b")).status, 200, "block");
  db.tables.lifters.find((l) => l.id === B).banned_at = null;
});

await test("GC-S26 A blocks B (locked into A's session 3 h ahead, an ask pending to A, a private session): rows end blocked and never late, the ask is withdrawn, the private session is off, B hears an ordinary removal", async () => {
  await chatStart();
  const sid = mk(A, 180); lockedRow(sid, B);
  const priv = mk(A, 2 * 1440, { visibility: "private", origin: "ask" }); lockedRow(priv, B);
  const req = mk(B, 600); await call("join", { id: req }, "tok-a");
  db.tables.lift_asks.push({ id: "a5a5a5a5-0000-4000-8000-0000000000b1", from_id: B, to_id: A, gym: "Iron Works", gym_id: null, gym_key: "tx:iron works", date: "2027-05-06", start_min: 600, tz: "UTC",
    starts_at: "2027-05-06T10:00:00.000Z", focus: "Pull", status: "pending", expires_at: "2027-05-05T10:00:00.000Z", responded_at: null, created_at: new Date(db.now()).toISOString() });
  db.tables.lift_connections.push({ requester_id: A, addressee_id: B, status: "accepted", note: "", created_at: new Date(db.now()).toISOString() });
  db.tick(60);   // inside 2 hours of the start, an hour after the lock: a Can't make it would be late
  net.emails.length = 0; db.tables.lift_notices = [];
  const r = await call("block", { id: B }, "tok-a");
  assert.deepEqual([r.status, r.ok, r.again], [200, true, false]);
  for (const x of [sid, priv]) assert.deepEqual([rowOf(x, B).status, rowOf(x, B).end_code, rowOf(x, B).late_cancel, rowOf(x, B).ended_by], ["cancelled", "blocked", false, "system"]);
  assert.deepEqual([rowOf(req, A).status, rowOf(req, A).end_code], ["expired", "blocked"], "my own request to their session ends too");
  assert.equal(db.tables.lift_asks.find((a) => a.from_id === B).status, "withdrawn");
  assert.deepEqual([db.tables.lift_sessions.find((x) => x.id === priv).status, db.tables.lift_sessions.find((x) => x.id === priv).cancel_code], ["cancelled", "empty"]);
  assert.equal(db.tables.lift_sessions.find((x) => x.id === sid).status, "open", "a board session stays up");
  assert.equal(db.tables.lift_connections[0].status, "ended");
  const told = noticesTo(B);
  assert.deepEqual(told.map((n) => [n.kind, n.facts.why ?? null]).sort(), [["ask_closed", "closed"], ["session_off", "removed"], ["session_off", "removed"]]);
  assert.equal(noticesTo(A).length, 0, "the blocker is told nothing");
  assert.ok(!/block/i.test(JSON.stringify(told)), "no word of a block in what B gets");
  assert.ok(net.emails.every((m) => !/block/i.test(m.subject + m.html)), "nor in an email");
  // what B is told shows in B's own Recently (blockedIds holds A for B, so a notice with A as actor would vanish there)
  const bs = await call("sessions", {}, "tok-b");
  const offs = bs.recent.filter((x) => x.kind === "session_off");
  assert.equal(offs.length, 2, JSON.stringify(bs.recent));
  assert.ok(offs.every((x) => /^You're no longer in .+'s session · /.test(x.line) && x.actor === null), "an ordinary removal, no actor to open");
  assert.ok(bs.recent.some((x) => x.kind === "ask_closed"), "the closed ask too");
  assert.ok(bs.news >= 3, "and they count toward news");
  assert.ok(!JSON.stringify(bs).includes(A), "the blocker's id never reaches B");
});

await test("GC-S27 A blocked B: B's member and thread are 404, send 403 closed, join on A's session 404 gone; A's thread is 200 closed; GC-S28 board, pulse, inbox and sessions leave the other out", async () => {
  await chatStart();
  const sid = mk(A, 600);
  const bs = mk(B, 700);
  db.tables.lift_connections.push({ requester_id: A, addressee_id: B, status: "accepted", note: "", created_at: new Date(db.now()).toISOString() });
  await say("tok-a", B, "See you Thursday");
  assert.equal((await call("block", { id: B }, "tok-a")).status, 200);
  const m = await call("member", { id: A }, "tok-b");
  assert.deepEqual([m.status, m.message], [404, "That member isn't here."]);
  assert.equal((await call("member", { id: B }, "tok-a")).status, 404, "both ways");
  assert.equal((await call("member", { id: A })).status, 200, "a visitor still sees the profile (C10)");
  const th = await threadOf("tok-b", A);
  assert.deepEqual([th.status, th.message], [404, "That member isn't here."]);
  assert.deepEqual([(await say("tok-b", A, "hi")).status, (await say("tok-b", A, "hi")).message], [403, "This chat is closed."]);
  const j = await call("join", { id: sid }, "tok-b");
  assert.deepEqual([j.status, j.message], [404, "That session is no longer on the board."]);
  assert.equal((await call("block", { id: A }, "tok-b")).status, 404, "blocking back reads as a member who isn't there");
  const mine = await threadOf("tok-a", B);
  assert.deepEqual([mine.status, mine.mode, mine.messages.length], [200, "closed", 1]);
  // GC-S28
  assert.ok(!(await call("board", {}, "tok-b")).sessions.some((x) => x.id === sid), "B's board has no session of A's");
  assert.ok(!(await call("board", {}, "tok-a")).sessions.some((x) => x.id === bs), "A's board has no session of B's");
  assert.ok((await call("board", {}, "tok-c")).sessions.some((x) => x.id === sid), "C still sees it");
  freshPresence(new Date(db.now()).toISOString());
  await pulse("tok-a", { set: "online" }); await pulse("tok-b", { set: "online" }); await pulse("tok-c", { set: "online" });
  assert.equal(listed(await pulse("tok-b"), A), undefined); assert.equal(listed(await pulse("tok-a"), B), undefined);
  assert.ok(listed(await pulse("tok-c"), A), "C sees A");
  assert.equal((await call("inbox", {}, "tok-a", train)).threads.length, 0);
  assert.equal((await call("inbox", {}, "tok-b", train)).threads.length, 0);
  for (const tok of ["tok-a", "tok-b"]) assert.ok(!JSON.stringify(await call("sessions", {}, tok)).includes(tok === "tok-a" ? B : A), "sessions never names the other");
});

await test("GC-S29 block twice: again, nothing new; unblock deletes my row only, the ended partnership stays ended; blocks lists mine; self is 400", async () => {
  await chatStart();
  db.tables.lift_connections.push({ requester_id: A, addressee_id: B, status: "accepted", note: "", created_at: new Date(db.now()).toISOString() });
  assert.equal((await call("block", { id: B }, "tok-a")).again, false);
  const again = await call("block", { id: B }, "tok-a");
  assert.deepEqual([again.status, again.again, db.tables.lift_blocks.length], [200, true, 1]);
  const list = await call("blocks", {}, "tok-a");
  assert.deepEqual(list.blocks.map((b) => [b.id, b.name]), [[B, "Ben P."]]);
  assert.deepEqual((await call("blocks", {}, "tok-b")).blocks, [], "B doesn't see who blocked them");
  assert.equal((await call("unblock", { id: B }, "tok-a")).status, 200);
  assert.equal(db.tables.lift_blocks.length, 0);
  assert.equal(db.tables.lift_connections[0].status, "ended", "nothing the block ended comes back");
  assert.equal((await call("member", { id: B }, "tok-a")).status, 200, "visible again");
  const self = await call("block", { id: A }, "tok-a");
  assert.deepEqual([self.status, self.message], [400, "That's you."]);
  assert.equal((await call("block", { id: B })).status, 401);
});

await test("G6 review: from T+30 (the Locked in card is gone) to T+3 h sessions lists the open session chat (chats: the other, unread), and the thread it opens is a session chat; a block takes it off; past T+3 h it's gone", async () => {
  await chatStart();
  const sid = mk(A, 300); lockedRow(sid, B);
  assert.equal((await say("tok-b", A, { quick: "on_way" })).status, 200);
  atT(sid, 20);
  assert.deepEqual((await call("sessions", {}, "tok-a")).chats, [], "the card still carries Message");
  atT(sid, 31);
  const a = await call("sessions", {}, "tok-a");
  assert.ok(!a.locked.some((l) => l.session.id === sid), "the card has left Sessions");
  assert.deepEqual(a.chats.map((c) => [c.session.id, c.with.id, c.with.name, c.unread]), [[sid, B, "Ben P.", 1]]);
  assert.equal(a.chats[0].closes_at, new Date(startsOf(sid) + 180 * 60000).toISOString());
  assert.deepEqual((await call("sessions", {}, "tok-b")).chats.map((c) => [c.with.id, c.unread]), [[A, 0]], "the partner sees the host");
  const t = await threadOf("tok-a", B);
  assert.deepEqual([t.status, t.mode, t.session.id], [200, "session", sid]);
  assert.equal((await say("tok-a", B, { quick: "thanks" })).status, 200, "Thanks for the session. still goes");
  atT(sid, 181);
  assert.deepEqual((await call("sessions", {}, "tok-a")).chats, [], "closed at T+3 h");
  atT(sid, 60);
  assert.equal((await call("block", { id: B }, "tok-a")).status, 200);
  for (const tok of ["tok-a", "tok-b"]) assert.deepEqual((await call("sessions", {}, tok)).chats, [], "a block takes it off both sides");
});

await test("G6 review: the blocker's Privacy list says which blocked member has a thread to open (chat), for 30 days after the block; the thread reads closed with its messages", async () => {
  await chatStart();
  db.tables.lift_connections.push({ requester_id: A, addressee_id: C, status: "accepted", note: "", created_at: new Date(db.now()).toISOString() });
  assert.equal((await say("tok-c", A, "See you Thursday")).status, 200);
  assert.equal((await call("block", { id: C }, "tok-a")).status, 200);
  assert.equal((await call("block", { id: D }, "tok-a")).status, 200);
  const list = (await call("blocks", {}, "tok-a")).blocks;
  assert.deepEqual(list.map((b) => [b.id, b.chat]).sort(), [[C, true], [D, false]].sort(), "D and I never talked: nothing to open");
  const t = await threadOf("tok-a", C);
  assert.deepEqual([t.status, t.mode, t.blocked, t.messages.length], [200, "closed", true, 1]);
  db.tick(31 * 1440);
  assert.equal((await call("blocks", {}, "tok-a")).blocks.find((b) => b.id === C).chat, false, "after 30 days the thread is gone");
});

await test("GC-S31 what thread, send, inbox, block and blocks answer holds no email, sex or contact line; GC-S32 no edge file writes lift_blocks except through lift_block (unblock deletes the member's own row)", async () => {
  await chatStart();
  for (const l of db.tables.lifters) { l.contact = "@secret_handle"; l.sex = "female"; }
  const sid = mk(A, 300); lockedRow(sid, B);
  const answers = [await say("tok-b", A, { quick: "on_way" }), await threadOf("tok-a", B), await call("inbox", {}, "tok-a", train), await call("block", { id: B }, "tok-a"), await call("blocks", {}, "tok-a"), await call("sessions", {}, "tok-a")];
  for (const a of answers) { const j = JSON.stringify(a.json ?? a); assert.ok(!/@example\\.com|secret_handle|"sex"|"contact"/.test(j), j.slice(0, 120)); }
  for (const l of db.tables.lifters) { l.contact = ""; l.sex = null; }
  const root = fileURLToPath(new URL("../functions/", import.meta.url));
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  const re = /from\("lift_blocks"\)[^;]*?\.(insert|update|upsert|delete)\(/g;
  const hits = walk(root).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(f, "utf8").matchAll(re)].map((m) => relative(root, f) + " " + m[1]));
  assert.deepEqual(hits, ["spotme/index.ts delete"], "only unblock's delete of the member's own row");
  assert.match(readFileSync(join(root, "spotme/index.ts"), "utf8"), /\.delete\(\)\.eq\("blocker_id", me\.id\)/);
});


/* ── alerts, quiet hours, email from notices, the 10-minute cron (SPEC 3.4-3.6, slice LK8) ── */
const lk8Start = async () => {
  await lockStart();
  for (const t of ["lift_reports", "lift_blocks", "lift_messages", "lift_connections", "sent_messages", "session_late", "lifter_presence", "lift_reviews", "session_checkins"]) db.tables[t] = [];
  for (const l of db.tables.lifters) Object.assign(l, { alerts_on: false, home_gym: "", home_gym_id: null, home_gym_key: "", tz: "", email_ok: true, quiet_start: 1320, quiet_end: 420, level: "intermediate", sex: null, shows_up: false, rely: {} });
  env.RESEND_API_KEY = "re_test";
};
const fan = (id, o = {}) => Object.assign(lifterOf(id), { alerts_on: true, home_gym: "Iron Works", home_gym_key: "tx:iron works", ...o });
const gymNew = (who) => noticesTo(who, "gym_new");
const mailsTo = (addr) => net.emails.filter((m) => m.to === addr);

await test("LS7.2#81 #97 a women-only post at Iron Works, 10 minutes on: only the near-level woman and the one who typed it differently hear it; not the far level, the host, a banned member or a man; not at 5 minutes; never the note", async () => {
  await lk8Start();
  lifterOf(A).sex = "female";
  fan(B, { sex: "female" }); fan(C, { sex: "female", level: "beginner" }); fan(A, {}); fan(D, { sex: "female", banned_at: "2027-04-01T00:00:00.000Z" });
  fan(E, { sex: "male" }); fan(W, { sex: "female", home_gym: "IRON  works" });
  const sid = mk(A, 600, { open_to: "women", level: "advanced", note: "text me 555 0100", created_at: new Date(db.now() - 5 * 60000).toISOString() });
  assert.equal((await cron()).alerted, 0, "5 minutes old: nobody yet (a post taken down at once alerts nobody)");
  db.tick(6);
  const r = await cron();
  assert.equal(r.alerted, 2);
  assert.deepEqual(db.tables.lift_notices.filter((x) => x.kind === "gym_new").map((x) => x.lifter_id).sort(), [B, W].sort());
  const n = gymNew(B)[0];
  assert.equal(n.ref, "tx:iron works:2027-05-03"); assert.equal(n.session_id, sid); assert.equal(n.actor_id, A);
  assert.equal((await call("sessions", {}, "tok-b")).recent[0].line, "New at Iron Works: Ana R. · Legs · Today 10:00 PM.");
  assert.ok(!JSON.stringify(gymNew(B)).includes("555") && !mailsTo("ben@example.com").some((m) => m.text.includes("555")), "the note never travels");
  assert.match(mailsTo("ben@example.com")[0].subject, /^New at Iron Works: Legs, Mon, May 3 · 10:00 PM UTC$/, "quiet kind outside quiet hours (tz unknown: never quiet) goes at once");
  assert.equal((await cron()).alerted, 0, "the next run: still once");
});

await test("LS7.2#97 a host whose account is 2 hours old, and a post called off at minute 3: no gym_new", async () => {
  await lk8Start();
  fan(B);
  lifterOf(C).created_at = new Date(db.now() - 2 * 36e5).toISOString();
  mk(C, 600, { created_at: new Date(db.now() - 15 * 60000).toISOString() });
  mk(A, 900, { created_at: new Date(db.now() - 15 * 60000).toISOString(), status: "cancelled", cancel_code: "host" });
  assert.equal((await cron()).alerted, 0);
  assert.equal(gymNew(B).length, 0);
});

await test("LS7.2#82 GC-S7 one a day per gym: a second post at Iron Works the same day adds nothing; the next day one more; a member at the other branch of a chain never hears it", async () => {
  await lk8Start();
  fan(B, { home_gym: "Chain Gym · Irvine", home_gym_id: "gaaa1", home_gym_key: "id:gaaa1" });
  fan(C, { home_gym: "Chain Gym · Tustin", home_gym_id: "gaaa2", home_gym_key: "id:gaaa2" });
  const at = { gym: "Chain Gym · Irvine", gym_id: "gaaa1", gym_key: "id:gaaa1", created_at: new Date(db.now() - 15 * 60000).toISOString() };
  mk(A, 600, at);
  assert.equal((await cron()).alerted, 1);
  mk(D, 700, { ...at, created_at: new Date(db.now() - 12 * 60000).toISOString() });
  assert.equal((await cron()).alerted, 0, "same gym, same day");
  assert.deepEqual([gymNew(B).length, gymNew(C).length], [1, 0], "the Tustin branch is another gym");
  db.tick(24 * 60);
  mk(E, 600, { ...at, created_at: new Date(db.now() - 15 * 60000).toISOString() });
  assert.equal((await cron()).alerted, 1, "the next day");
  assert.equal(gymNew(B).length, 2);
});

await test("LS7.2#83 #99 quiet hours: a request to a host in Los Angeles at 11:00 PM there is held; the cron at 7:01 AM sends it once; a second run sends nothing. At 3:00 PM there, and for a host whose zone is unknown, it goes at once", async () => {
  await lk8Start();
  db.at("2027-05-04T06:00:00.000Z");   // 11:00 PM in Los Angeles
  Object.assign(lifterOf(A), { tz: "America/Los_Angeles" });
  const sid = mk(A, 30 * 60);
  assert.equal((await call("join", { id: sid }, "tok-b")).json.status, "requested");
  assert.equal(noticesTo(A, "request_new").length, 1, "the card is there at once");
  assert.equal(mailsTo("ana@example.com").length, 0, "held");
  assert.equal(noticesTo(A, "request_new")[0].emailed_at, null);
  assert.deepEqual([(await cron()).held, mailsTo("ana@example.com").length], [1, 0], "still quiet at 11 PM");
  db.at("2027-05-04T14:01:00.000Z");   // 7:01 AM there
  const r = await cron();
  assert.equal(r.emailed, 1);
  assert.deepEqual(mailsTo("ana@example.com").map((m) => m.subject), ["Ben P. wants to join your Legs session"]);
  assert.match(mailsTo("ana@example.com")[0].text, /Wed, May 5 · 12:00 PM UTC/, "the date and the zone, never Tomorrow");
  assert.equal((await cron()).emailed, 0, "once");
  // 3:00 PM in Los Angeles (23:00 UTC), and a host with no zone at all: at once
  await lk8Start();
  db.at("2027-05-03T23:00:00.000Z");
  Object.assign(lifterOf(A), { tz: "America/Los_Angeles" });
  const s2 = mk(A, 600), s3 = mk(C, 600);
  await call("join", { id: s2 }, "tok-b"); await call("join", { id: s3 }, "tok-b");
  assert.equal(mailsTo("ana@example.com").length, 1, "3:00 PM there");
  assert.equal(mailsTo("cal@example.com").length, 1, "an unknown zone is never quiet");
});

await test("LS7.2#83 (dropped) a held request that closes before the morning is never emailed", async () => {
  await lk8Start();
  db.at("2027-05-04T06:00:00.000Z");
  lifterOf(A).tz = "America/Los_Angeles";
  const sid = mk(A, 30 * 60);
  await call("join", { id: sid }, "tok-b");
  assert.equal((await call("cancel", { id: sid }, "tok-b")).status, 200, "Ben withdraws");
  db.at("2027-05-04T14:01:00.000Z");
  const r = await cron();
  assert.equal(r.emailed, 0); assert.equal(mailsTo("ana@example.com").length, 0);
  assert.ok(noticesTo(A, "request_new")[0].emailed_at, "stamped: never read again");
});

await test("LS7.2#84 at 11:00 PM in Los Angeles, Session off and Running late go at once (now kinds ignore quiet hours)", async () => {
  await lk8Start();
  db.at("2027-05-04T06:00:00.000Z");
  for (const id of [A, B]) lifterOf(id).tz = "America/Los_Angeles";
  const s1 = mk(A, 100); lockedRow(s1, B);
  assert.equal((await call("late", { id: s1, minutes: 10 }, "tok-b")).status, 200);
  assert.deepEqual(mailsTo("ana@example.com").map((m) => m.subject), ["Ben P. is running 10 min late"]);
  const s2 = mk(C, 600); lockedRow(s2, B);
  assert.equal((await call("delete", { id: s2 }, "tok-c")).status, 200);
  assert.deepEqual(mailsTo("ben@example.com").map((m) => m.subject), ["Session off: Legs with Cal M."]);
});

await test("LS7.2#85 emails off, or no mail key: the in-app row is written, no email goes, and nothing is claimed without a key", async () => {
  await lk8Start();
  lifterOf(A).email_ok = false;
  const s1 = mk(A, 600);
  await call("join", { id: s1 }, "tok-b");
  assert.equal(noticesTo(A, "request_new").length, 1); assert.equal(mailsTo("ana@example.com").length, 0);
  env.RESEND_API_KEY = "";
  try {
    const s2 = mk(C, 600);
    await call("join", { id: s2 }, "tok-b");
    assert.equal(noticesTo(C, "request_new").length, 1); assert.equal(net.emails.length, 0);
    assert.equal(noticesTo(C, "request_new")[0].emailed_at, null, "left for the day a key exists");
    const r = await cron();
    assert.deepEqual([r.emailed, r.held, net.emails.length], [0, 0, 0]);
    assert.equal((await call("board", {}, "tok-c")).me.mail, false, "the page hides quiet hours");
  } finally { env.RESEND_API_KEY = "re_test"; }
  assert.equal((await call("board", {}, "tok-c")).me.mail, true);
});

await test("LS7.2#86 7.0 reminders row: a timed-out request and a session in 2 hours with one locked and one waiting; the cron twice: one request_closed; starts_soon to the host and the locked partner only, once, saying who's waiting", async () => {
  await lk8Start();
  const old = mk(C, 30); db.tables.lift_partners.push({ session_id: old, lifter_id: D, joined_at: new Date(db.now()).toISOString(), status: "requested", requested_at: new Date(db.now() - 36e5).toISOString(), locked_at: null, ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
  const sid = mk(A, 120, { partners_wanted: 2 }); lockedRow(sid, B);
  await call("join", { id: sid }, "tok-e");
  net.emails.length = 0;
  const r1 = await cron(), r2 = await cron();
  assert.deepEqual([r1.swept, r1.reminded, r2.swept, r2.reminded], [1, 2, 0, 0]);
  assert.equal(noticesTo(D, "request_closed").length, 1);
  assert.deepEqual(db.tables.lift_notices.filter((x) => x.kind === "starts_soon").map((x) => x.lifter_id).sort(), [A, B].sort());
  assert.equal(noticesTo(E, "starts_soon").length, 0, "a waiting request is not a plan");
  assert.match(mailsTo("ana@example.com").find((m) => /^Lifting/.test(m.subject)).text, /You(&#39;|')re hosting\. Lifting with: Ben P\. Check in from 30 minutes before\. 1 person is waiting for your answer\./);
  assert.match(mailsTo("ben@example.com")[0].subject, /^Lifting Mon, May 3 · 2:00 PM UTC: Legs at Iron Works$/);
});

await test("LS7.2#87 #105 reconcile: a host's lock whose locked notice is missing gets it (once); an accepted ask, an instant join and a legacy row never get 'locked you in'", async () => {
  await lk8Start();
  const hostLock = mk(A, 600);
  db.tables.lift_partners.push({ session_id: hostLock, lifter_id: B, joined_at: new Date(db.now() - 36e5).toISOString(), status: "locked", requested_at: new Date(db.now() - 36e5).toISOString(), locked_at: new Date(db.now() - 6e5).toISOString(), ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
  const instant = mk(C, 60, { instant: true }); lockedRow(instant, D);
  const legacy = mk(W, 900); const t3 = new Date(db.now() - 3 * 36e5).toISOString();
  db.tables.lift_partners.push({ session_id: legacy, lifter_id: E, joined_at: t3, status: "locked", requested_at: t3, locked_at: t3, ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
  const asked = mk(D, 1200, { visibility: "private", origin: "ask" });
  db.tables.lift_partners.push({ session_id: asked, lifter_id: C, joined_at: t3, status: "locked", requested_at: t3, locked_at: new Date(db.now() - 6e5).toISOString(), ended_at: null, ended_by: null, end_code: null, cancel_reason: null, late_cancel: false });
  db.tables.lift_asks.push({ id: "a5a5a5a5-0000-4000-8000-000000000001", from_id: C, to_id: D, gym: "Iron Works", gym_id: null, gym_key: "tx:iron works", date: "2027-05-04", start_min: 240, tz: "UTC",
    starts_at: db.tables.lift_sessions.find((x) => x.id === asked).starts_at, focus: "Legs", status: "accepted", expires_at: new Date(db.now() + 864e5).toISOString(), session_id: asked,
    created_at: t3, responded_at: new Date(db.now() - 6e5).toISOString() });
  const r = await cron();
  assert.equal(r.reconciled, 2);
  assert.deepEqual(db.tables.lift_notices.filter((x) => x.kind === "locked").map((x) => [x.lifter_id, x.session_id]), [[B, hostLock]]);
  assert.deepEqual(noticesTo(C).map((x) => x.kind).filter((k) => k !== "starts_soon"), ["ask_yes"], "the asker hears the yes, never 'locked you in'");
  assert.equal((await cron()).reconciled, 0, "again: nothing new");
});

await test("LS7.2#87 reconcile: a partner's Can't make it with no partner_out (a crash after the write) is told to the host once; one that was told is left alone", async () => {
  await lk8Start();
  const s1 = mk(A, 600); lockedRow(s1, B);
  assert.equal((await call("cancel", { id: s1 }, "tok-b")).status, 200);
  assert.equal(noticesTo(A, "partner_out").length, 1);
  assert.equal((await cron()).reconciled, 0, "told already");
  db.tables.lift_notices = [];
  assert.equal((await cron()).reconciled, 1);
  assert.match(noticesTo(A, "partner_out")[0].facts.name, /^Ben P\.$/);
  assert.equal((await cron()).reconciled, 0);
});

await test("LS7.2#88 the cron without its key: 401", async () => {
  const res = await (globalThis.__reminders ?? (await cron(), globalThis.__reminders))(new Request("https://x", { method: "POST", headers: { "x-cron-key": "nope".repeat(8) } }));
  assert.equal(res.status, 401);
});

await test("GC-S8 typed rows with no key: the cron keys every one (a listed name gets the id, refused text a typed key), the text unchanged; the next run reads none of them", async () => {
  await lk8Start();
  const ids = [mk(A, 600, { gym: "LA Fitness", gym_key: "" }), mk(C, 600, { gym: "Tustin Fitness, 17602 17th St", gym_key: "" }), mk(D, 600, { gym: "Garage Gym Ridge", gym_key: "" })];
  const r = await cron();
  assert.equal(r.keyed, 3);
  const rows = ids.map((id) => db.tables.lift_sessions.find((x) => x.id === id));
  assert.deepEqual(rows.map((x) => x.gym), ["LA Fitness", "Tustin Fitness, 17602 17th St", "Garage Gym Ridge"], "text unchanged");
  assert.ok(rows.every((x) => /^(tx:.+|id:g[0-9a-z]{4})$/.test(x.gym_key)), JSON.stringify(rows.map((x) => x.gym_key)));
  assert.equal(rows[2].gym_key, "tx:garage ridge"); assert.equal(rows[2].gym_id, null);
  assert.equal((await cron()).keyed, 0);
});

await test("GC-S38 a member whose Block ends a lock less than 2 hours before the start three times in 30 days: one moderator item, filed as automatic; the hosts' notices are the usual partner_out (never who blocked), no late mark", async () => {
  await lk8Start();
  lifterOf(W).role = "moderator";
  for (const host of [A, C, D]) { const sid = mk(host, 90); lockedRow(sid, B); }
  const far = mk(E, 600); lockedRow(far, B);   // more than 2 hours ahead: not counted
  for (const id of [A, C]) assert.equal((await call("block", { id: B }, `tok-${id === A ? "a" : "c"}`)).status, 200);
  assert.equal((await cron()).flagged, 0, "two");
  assert.equal((await call("block", { id: E }, "tok-b")).status, 200);
  assert.equal((await cron()).flagged, 0, "B blocking E released a lock 10 hours ahead");
  assert.equal((await call("block", { id: B }, "tok-d")).status, 200);
  assert.equal((await cron()).flagged, 0, "three blockers, one each: nobody did it three times");
  // now B blocks three hosts of locks that start within 2 hours
  await lk8Start();
  lifterOf(W).role = "moderator";
  const hosts = [A, C, D];
  for (const host of hosts) { const sid = mk(host, 90); lockedRow(sid, B); }
  for (const host of hosts) assert.equal((await call("block", { id: host }, "tok-b")).status, 200);
  assert.equal((await cron()).flagged, 1);
  assert.equal((await cron()).flagged, 0, "once");
  const q = await call("mod_reports", {}, "tok-w", train);
  const item = q.reports.find((x) => x.subject && x.subject.member.id === B);
  assert.equal(item.reason, "Late exits by Block"); assert.equal(item.reporter.name, "Spot Me (automatic)");
  for (const host of hosts) {
    assert.deepEqual(noticesTo(host).map((x) => x.kind), ["partner_out"], "told the usual way");
    assert.equal(noticesTo(host)[0].actor_id, null, "and never who blocked");
  }
  assert.ok(db.tables.lift_partners.filter((p) => p.lifter_id === B).every((p) => p.late_cancel === false), "no late mark");
});

await test("GC 6 chat purge: session chat between two people who didn't keep each other goes 30 days after the session; kept while a report is open, or between partners; LS 3.6 purge: running-late notes and presence after 30 days, notices after 60", async () => {
  await lk8Start();
  const s1 = mk(A, 60), s2 = mk(C, 60), s3 = mk(D, 60);
  lockedRow(s1, B); lockedRow(s2, B); lockedRow(s3, E);
  const msg = (from, to, sid) => db.tables.lift_messages.push({ id: crypto.randomUUID(), sender_id: from, recipient_id: to, body: "On my way.", quick: "on_way", session_id: sid, read_at: null, created_at: new Date(db.now()).toISOString() });
  msg(B, A, s1); msg(A, B, s1); msg(B, C, s2); msg(E, D, s3);
  db.tables.lift_reports.push({ id: crypto.randomUUID(), reporter_id: C, subject_type: "message", subject_id: db.tables.lift_messages[2].id, reason: "Spam or fake", status: "open", details: "", created_at: new Date(db.now()).toISOString() });
  db.tables.lift_connections.push({ requester_id: D, addressee_id: E, status: "accepted", note: "", session_id: s3, created_at: new Date(db.now()).toISOString(), responded_at: null, ended_at: null });
  db.tables.session_late.push({ session_id: s1, lifter_id: B, minutes: 5, sent: 1, at: new Date(db.now()).toISOString() });
  db.tables.lifter_presence.push({ lifter_id: B, seen_at: new Date(db.now()).toISOString(), hidden: true, picked: false, gym: "", gym_id: null, gym_key: "", gym_until: null, spot_until: null, beats: 0, beats_from: new Date(db.now()).toISOString() });
  db.tables.lift_notices.push({ id: 999001, lifter_id: A, kind: "here", ref: "old", session_id: null, actor_id: null, facts: {}, created_at: new Date(db.now()).toISOString(), read_at: null, emailed_at: null });
  db.tick(29 * 1440);
  await cron();
  assert.equal(db.tables.lift_messages.length, 4, "29 days: everything stays");
  db.tick(2 * 1440);
  const r = await cron();
  assert.deepEqual(db.tables.lift_messages.map((m) => m.session_id).sort(), [s2, s3].sort(), "the reported chat and the partners' stay");
  assert.equal(db.tables.session_late.length, 0); assert.equal(db.tables.lifter_presence.length, 0);
  assert.ok(db.tables.lift_notices.some((x) => x.id === 999001), "a notice stays 60 days");
  assert.ok(r.purged >= 4);
  db.tick(30 * 1440);
  await cron();
  assert.ok(!db.tables.lift_notices.some((x) => x.id === 999001), "and goes after");
});

await test("LK8 profile_save: alerts on and quiet hours are saved and come back on me; a bad value refuses the whole save", async () => {
  await lk8Start();
  const r = await call("profile_save", { alerts_on: true, quiet_start: 1380, quiet_end: 360 }, "tok-b");
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([r.me.alerts_on, r.me.quiet_start, r.me.quiet_end, r.me.mail], [true, 1380, 360, true]);
  for (const bad of [{ alerts_on: "yes" }, { quiet_start: 1440 }, { quiet_end: 7.5 }, { alerts_on: false, quiet_start: -1 }]) {
    assert.equal((await call("profile_save", bad, "tok-b")).status, 400, JSON.stringify(bad));
  }
  assert.equal(lifterOf(B).alerts_on, true, "nothing saved by a refused one");
});

/* ── LK9: repost and "Tell me when someone does" (SPEC 5.2, 5.3) ── */
await test("LS7.2 LK9 repost: sessions.last is my newest board post (a moderator-hidden one never); repostOf(last) posts through post as a request session, not instant; a second one is refused (one open post)", async () => {
  await lk8Start();
  const old = mk(A, -600, { focus: "Pull", start_min: 18 * 60, created_at: new Date(db.now() - 3 * 864e5).toISOString() });
  mk(A, -300, { focus: "Push", note: "bad", hidden_at: new Date(db.now() - 864e5).toISOString(), status: "cancelled", created_at: new Date(db.now() - 2 * 864e5).toISOString() });
  const box = await call("sessions", {}, "tok-a");
  assert.equal(box.status, 200, box.message);
  assert.equal(box.last.focus, "Pull", "the hidden one is skipped");
  assert.deepEqual(Object.keys(box.last).sort(), ["focus", "gym", "gym_id", "level", "note", "open_to", "partners_wanted", "start_min", "tz"]);
  const input = repostOf(box.last, new Date(db.now()), "UTC");
  const r = await call("post", { session: input }, "tok-a");
  assert.equal(r.status, 200, r.message);
  assert.equal(r.session.focus, "Pull"); assert.equal(r.session.gym, "Iron Works"); assert.equal(r.session.start_min, 18 * 60);
  const row = db.tables.lift_sessions.find((x) => x.id === r.session.id);
  assert.equal(row.instant, false, "never instant");
  assert.equal(isInstant(row.focus, row.starts_at, db.now()), false);
  assert.ok(Date.parse(row.starts_at) - db.now() >= 135 * 60000);
  assert.equal((await call("sessions", {}, "tok-a")).hosting.id, r.session.id, "the new card is Your post");
  assert.equal((await call("post", { session: repostOf(box.last, new Date(db.now()), "UTC") }, "tok-a")).status, 409, "one open post at a time");
  assert.ok(old);
});

await test("GC-E1 (Tell me half, server) Yes on \"Make {gym} your home gym?\" is one profile_save: home gym and alerts together; inside the 10-minute place limit the 429 saves neither", async () => {
  await lk8Start();
  let r = await call("profile_save", { home_gym: "Iron Works", alerts_on: true }, "tok-b");
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([r.me.home_gym, r.me.alerts_on], ["Iron Works", true], "the first home gym ever is outside the limit");
  await call("profile_save", { alerts_on: false }, "tok-b");
  db.tick(3);
  r = await call("profile_save", { home_gym: "Steel Barn", alerts_on: true }, "tok-b");
  assert.equal(r.status, 429);
  assert.deepEqual([lifterOf(B).home_gym, lifterOf(B).alerts_on], ["Iron Works", false], "nothing saved");
  db.tick(10);
  r = await call("profile_save", { home_gym: "Steel Barn", alerts_on: true }, "tok-b");
  assert.equal(r.status, 200, r.message);
  assert.deepEqual([r.me.home_gym, r.me.alerts_on], ["Steel Barn", true]);
});

await test("MOOD pulse: Online rows carry each person's mood under a day old (one read), null once 24 hours pass; a blocked pair is left out with it", async () => {
  freshPresence();
  db.tables.lift_blocks = [];
  await pulse("tok-a", { set: "online" }); await pulse("tok-b", { set: "online" });
  const b = db.tables.lifters.find((l) => l.id === B);
  Object.assign(b, { mood: "Chasing a 3 plate squat", mood_at: new Date(db.now() - 60e3).toISOString() });
  assert.equal(listed(await pulse("tok-a"), B).mood, "Chasing a 3 plate squat");
  assert.equal(listed(await pulse("tok-b"), A).mood, null, "no mood: null");
  db.tick(24 * 60);
  await pulse("tok-b", { set: "online" });
  assert.equal(listed(await pulse("tok-a", { set: "online" }), B).mood, null, "a day later: gone");
  b.mood_at = new Date(db.now()).toISOString();
  db.tables.lift_blocks = [{ blocker_id: B, blocked_id: A, created_at: new Date(db.now()).toISOString() }];
  const r = await pulse("tok-a");
  assert.equal(listed(r, B), undefined); assert.ok(!JSON.stringify(r).includes("3 plate"));
  db.tables.lift_blocks = [];
  Object.assign(b, { mood: null, mood_at: null });
});

console.log(`lock-in: ${passed} tests passed`);
