// Spot Me lock-in tests (SPEC 7.2): the edge functions and the mock database on one clock. Later slices add the
// request, lock, check-in and review machines here; LK1a starts it with the clock itself (SPEC D21, 7.4).
//
//   npm test        (or: node --import ./server/scripts/test-policy/register.mjs server/scripts/test-lockin.mjs)

import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { makeDb, makeNet } from "./test-policy/mock.mjs";
import { ymdIn, REVIEW_LIMITS } from "../functions/_shared/levels.js";

const env = { SUPABASE_URL: "https://proj.supabase.co", SUPABASE_ANON_KEY: "anon", RESEND_API_KEY: "re_test", SITE_URL: "https://spotme.test", MODERATOR_EMAIL: "mods@example.com", CRON_KEY: "k".repeat(32) };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
makeNet();

const A = "a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1", B = "b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1", W = "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1";
const users = {
  "tok-a": { id: A, email: "ana@example.com", user_metadata: { name: "Ana Ruiz" } },
  "tok-b": { id: B, email: "ben@example.com", user_metadata: { name: "Ben Park" } },
  "tok-w": { id: W, email: "wes@example.com", user_metadata: { name: "Wes Lane" } },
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

console.log(`lock-in: ${passed} tests passed`);
