// Spot Me SQL checks: server/schema.sql on a real (in-process) Postgres, PGlite. The function tests use a mock
// database; these prove the file itself: it runs twice, it upgrades an older database, and its rules hold.
//
//   npm test        (or: node server/scripts/test-sql.mjs)
//
// PGlite is a dev dependency (never shipped). Without it the checks are skipped, not failed.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presencePulse, liftBusy, liftClearOffers, liftPost, liftJoin, liftLock, liftDrop, liftCallOff, liftEdit, liftSweep, liftRelease, liftCheckin, liftLate, liftBlock, liftAsk, liftAskAnswer, liftPurge } from "../../js/lockin.js";
import { lockRules } from "../../js/levels.js";

let PGlite;
try { ({ PGlite } = await import("@electric-sql/pglite")); } catch (_e) {
  console.log("SQL checks skipped: npm i -D @electric-sql/pglite");
  process.exit(0);
}

const schema = readFileSync(new URL("../schema.sql", import.meta.url), "utf8")
  .replace(/create extension if not exists pgcrypto;/, "");   // gen_random_uuid is built in; PGlite ships no pgcrypto by default
// what Supabase provides before the file runs: the auth schema and the three API roles
const SUPABASE = `
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create role anon; create role authenticated; create role service_role;
`;
const fresh = async () => { const db = new PGlite(); await db.exec(SUPABASE); return db; };
const rows = async (db, sql, p) => (await db.query(sql, p)).rows;
const refused = async (db, sql, p) => { try { await db.query(sql, p); return false; } catch (_e) { return true; } };
const member = async (db) => {
  const [{ id }] = await rows(db, "insert into auth.users (id) values (gen_random_uuid()) returning id");
  await db.query("insert into lifters (id, email, display_name) values ($1, $2, 'Member')", [id, id + "@x.test"]);
  return id;
};
// every function the edge code may call: the service role only (LS7.3#4)
const LIFT_FUNCTIONS = ["lift_rule(jsonb, text, int)", "presence_pulse(uuid, text, text, text, text, jsonb)", "lift_blocked(uuid, uuid)",
  "lift_guard(uuid[])", "lift_busy(uuid, timestamptz, uuid, int)", "lift_clear_offers(uuid, timestamptz, uuid, int)", "lift_post(uuid, jsonb, jsonb)",
  "lift_join(uuid, uuid, jsonb, timestamptz)", "lift_lock(uuid, uuid, uuid, jsonb)", "lift_drop(uuid, uuid, uuid, text, text, jsonb, boolean)",
  "lift_call_off(uuid, uuid, text, jsonb)", "lift_edit(uuid, uuid, jsonb, jsonb)", "lift_checkin(uuid, uuid, boolean, jsonb)",
  "lift_late(uuid, uuid, int, jsonb)", "lift_ask(uuid, uuid, jsonb, jsonb)", "lift_ask_answer(uuid, uuid, text, jsonb, text)",
  "lift_sweep(uuid, jsonb)", "lift_release(uuid, jsonb)", "lift_block(uuid, uuid)", "lift_purge(jsonb)"];

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

const db = await fresh();
await test("LS7.3#1 schema.sql runs twice on an empty database", async () => {
  await db.exec(schema);
  await db.exec(schema);
  const t = (await rows(db, "select count(*)::int as n from pg_tables where schemaname = 'public'"))[0].n;
  assert.equal(t, 21, "15 tables, then session_checkins, session_late, lift_asks, lift_notices, lift_blocks (LK2a), lift_photos (PHOTO)");
});

await test("LS7.3#4 privileges and RLS: every table has row level security; the API roles can't run the lift_ functions", async () => {
  const off = await rows(db, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  assert.deepEqual(off, [], "tables without RLS");
  const pol = await rows(db, "select tablename, policyname from pg_policies where schemaname = 'public'");
  assert.deepEqual(pol.map((p) => `${p.tablename}:${p.policyname}`), [], "no browser policy: every read goes through the edge functions (LK5 review)");
  for (const fn of LIFT_FUNCTIONS) {
    for (const role of ["anon", "authenticated", "public"]) {
      const [{ ok }] = await rows(db, `select has_function_privilege('${role}', '${fn}', 'execute') as ok`);
      assert.equal(ok, false, `${role} can run ${fn}`);
    }
    const [{ ok }] = await rows(db, `select has_function_privilege('service_role', '${fn}', 'execute') as ok`);
    assert.equal(ok, true, `service_role runs ${fn}`);
  }
});

await test("LK5 review: a member reading lifters with their own JWT (Supabase's default table grants) gets no row, so rely (no-show counts) never leaves the server", async () => {
  const x = await fresh();
  await x.exec(schema);
  await x.exec("create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;");
  await x.exec("grant usage on schema public to anon, authenticated; grant select on all tables in schema public to anon, authenticated;");
  const id = await member(x);
  await x.query(`update lifters set shows_up = true, rely = '{"kept":4,"late":1,"no_show":2,"counted":7,"partners":2}'::jsonb where id = $1`, [id]);
  await x.exec(`set request.jwt.claim.sub = '${id}'; set role authenticated;`);
  const mine = await rows(x, "select rely, shows_up from lifters");
  await x.exec("reset role; reset request.jwt.claim.sub;");
  assert.deepEqual(mine, [], "RLS on and no policy: nothing, not even their own row");
  // an older database that still has the "own profile" policy loses it on the next run
  await x.exec(`create policy "own profile" on lifters for select using (auth.uid() = id);`);
  await x.exec(schema);
  assert.deepEqual(await rows(x, "select policyname from pg_policies where schemaname = 'public'"), []);
  await x.close();
});

await test("scan#129 role check on upgrade: an older lifters table gets the role check too", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null,
    display_name text not null, level text, sex text, stats jsonb not null default '{}'::jsonb, contact text not null default '',
    email_ok boolean not null default true, feed_token_hash text unique, banned_at timestamptz, created_at timestamptz not null default now());
    create table lift_connections (requester_id uuid not null references lifters (id) on delete cascade, addressee_id uuid not null references lifters (id) on delete cascade,
    status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')), note text not null default '',
    created_at timestamptz not null default now(), responded_at timestamptz, primary key (requester_id, addressee_id));`);
  await old.exec(schema);
  await old.exec(schema);
  const a = await member(old), b = await member(old);
  assert.ok(await refused(old, "update lifters set role = 'admin' where id = $1", [a]), "role 'admin' refused");
  await old.query("update lifters set role = 'moderator' where id = $1", [a]);
  assert.equal((await rows(old, "select show_on_sex_boards from lifters where id = $1", [a]))[0].show_on_sex_boards, false, "sex boards: off until chosen");
  await old.query("insert into lift_connections (requester_id, addressee_id, status) values ($1, $2, 'withdrawn')", [a, b]);
  assert.ok(await refused(old, "update lift_connections set status = 'gone'"), "the widened status check is there on an upgraded table");
});

await test("scan#85 one pending result per lifter and lift on a Test Day", async () => {
  const host = await member(db), lifter = await member(db);
  const [{ id: sid }] = await rows(db, `insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted)
    values ($1, 'intermediate', 'Forge', current_date, 600, now() - interval '1 hour', 'Test day', 4) returning id`, [host]);
  const add = (status = "pending") => db.query(`insert into test_results (session_id, lifter_id, event, value, bodyweight_kg, done_on, status)
    values ($1, $2, 'squat', 180, 80, current_date, $3)`, [sid, lifter, status]);
  await add();
  assert.ok(await refused(db, `insert into test_results (session_id, lifter_id, event, value, bodyweight_kg, done_on) values ($1, $2, 'squat', 182.5, 80, current_date)`, [sid, lifter]), "a second pending squat is refused");
  await add("confirmed"); await add("confirmed");   // confirmed ones aren't limited
  await db.query(`insert into test_results (session_id, lifter_id, event, value, bodyweight_kg, done_on) values ($1, $2, 'bench', 120, 80, current_date)`, [sid, lifter]);
});

await test("scan#47 lift_join: a banned host's session can't be joined", async () => {
  const host = await member(db), joiner = await member(db);
  const row = { level: "intermediate", gym: "Forge", date: "2099-01-01", start_min: 600, tz: "UTC", starts_at: new Date(Date.now() + 864e5).toISOString(), focus: "Legs", partners_wanted: 2, note: "" };
  const [{ r }] = await rows(db, "select lift_post($1, $2::jsonb) as r", [host, JSON.stringify(row)]);
  await db.query("update lifters set banned_at = now() where id = $1", [host]);
  assert.equal((await rows(db, "select lift_join($1, $2) as r", [r.id, joiner]))[0].r.code, "gone");
  await db.query("update lifters set banned_at = null where id = $1", [host]);
  assert.equal((await rows(db, "select lift_join($1, $2) as r", [r.id, joiner]))[0].r.code, "ok");
});

await test("GC-Q1 (A1 half) the gym columns land on an older lift_sessions, and the file runs three times", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null,
    display_name text not null, level text, sex text, stats jsonb not null default '{}'::jsonb, contact text not null default '',
    email_ok boolean not null default true, feed_token_hash text unique, banned_at timestamptz, created_at timestamptz not null default now());
    create table lift_sessions (id uuid primary key default gen_random_uuid(), host_id uuid not null references lifters (id) on delete cascade,
    level text not null, gym text not null, date date not null, start_min int not null, tz text not null default 'UTC', starts_at timestamptz not null,
    focus text not null, partners_wanted int not null, note text not null default '', open_to text not null default 'everyone',
    lat double precision, lng double precision, status text not null default 'open', cancelled_at timestamptz, hidden_at timestamptz,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now());`);
  const [{ id: host }] = await rows(old, "insert into auth.users (id) values (gen_random_uuid()) returning id");
  await old.query("insert into lifters (id, email, display_name) values ($1, 'h@x.test', 'Host')", [host]);
  await old.query(`insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted)
    values ($1, 'intermediate', 'Forge Barbell Club', current_date, 600, now() + interval '1 day', 'Legs', 2)`, [host]);
  for (let i = 0; i < 3; i++) await old.exec(schema);
  const [r] = await rows(old, "select gym, gym_id, gym_key from lift_sessions");
  assert.deepEqual(r, { gym: "Forge Barbell Club", gym_id: null, gym_key: "" }, "an old row keeps its text, unkeyed");
  const ix = await rows(old, "select indexname from pg_indexes where tablename = 'lift_sessions' and indexname = 'lift_sessions_gym_key'");
  assert.equal(ix.length, 1);
});

await test("GC-Q2 (lift_sessions) the gym key constraint: id and key agree, sample ids and bare keys refused; lift_post / lift_edit store both", async () => {
  const host = await member(db);
  const ins = (id, key) => db.query(`insert into lift_sessions (host_id, level, gym, gym_id, gym_key, date, start_min, starts_at, focus, partners_wanted)
    values ($1, 'intermediate', 'X Gym', $2, $3, current_date, 600, now() + interval '1 day', 'Legs', 2)`, [host, id, key]);
  const no = async (id, key, why) => { let bad = false; try { await ins(id, key); } catch (_e) { bad = true; } assert.ok(bad, why); };
  await no("g00ip", "id:g00iq", "mismatched id and key");
  await no(null, "id:g00ip", "an id: key with no id");
  await no("s0001", "id:s0001", "a sample gym id");
  await no(null, "barbell annex", "a bare key");
  await no("g00ip", "", "an id with no key");
  await ins("g00ip", "id:g00ip"); await ins(null, "tx:barbell annex"); await ins(null, "");
  await db.query("delete from lift_sessions where host_id = $1", [host]);
  const row = { level: "intermediate", gym: "EoS Fitness · Anaheim", gym_id: "g00ip", gym_key: "id:g00ip", date: "2099-01-01", start_min: 600, tz: "UTC",
    starts_at: new Date(Date.now() + 864e5).toISOString(), focus: "Legs", partners_wanted: 2, note: "" };
  const [{ r }] = await rows(db, "select lift_post($1, $2::jsonb) as r", [host, JSON.stringify(row)]);
  assert.deepEqual((await rows(db, "select gym_id, gym_key from lift_sessions where id = $1", [r.id]))[0], { gym_id: "g00ip", gym_key: "id:g00ip" });
  const typed = { ...row, gym: "Barbell Annex", gym_id: null, gym_key: "tx:barbell annex" };
  assert.equal((await rows(db, "select lift_edit($1, $2, $3::jsonb) as r", [r.id, host, JSON.stringify(typed)]))[0].r.code, "ok");
  assert.deepEqual((await rows(db, "select gym, gym_id, gym_key from lift_sessions where id = $1", [r.id]))[0], { gym: "Barbell Annex", gym_id: null, gym_key: "tx:barbell annex" });
});

await test("GC-Q1 GC-Q2 (lifters, G3) the home gym columns land on an older lifters table; the same key constraint holds there", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null,
    display_name text not null, level text, created_at timestamptz not null default now());`);
  const [{ id }] = await rows(old, "insert into auth.users (id) values (gen_random_uuid()) returning id");
  await old.query("insert into lifters (id, email, display_name) values ($1, 'o@x.test', 'Old')", [id]);
  for (let i = 0; i < 3; i++) await old.exec(schema);
  assert.deepEqual((await rows(old, "select home_gym, home_gym_id, home_gym_key, home_gym_since from lifters"))[0], { home_gym: "", home_gym_id: null, home_gym_key: "", home_gym_since: null });
  assert.equal((await rows(old, "select indexname from pg_indexes where tablename = 'lifters' and indexname = 'lifters_home_gym'")).length, 1);
  const who = await member(db);
  const set = (gid, key, gym = "X Gym") => db.query("update lifters set home_gym = $2, home_gym_id = $3, home_gym_key = $4 where id = $1", [who, gym, gid, key]);
  const no = async (gid, key, why) => { let bad = false; try { await set(gid, key); } catch (_e) { bad = true; } assert.ok(bad, why); };
  await no("g00ip", "id:g00iq", "mismatched id and key");
  await no(null, "id:g00ip", "an id: key with no id");
  await no("s0001", "id:s0001", "a sample gym id");
  await no(null, "barbell annex", "a bare key");
  assert.ok(await refused(db, "update lifters set home_gym = $2 where id = $1", [who, "x".repeat(61)]), "61 characters");
  await set("g00ip", "id:g00ip"); await set(null, "tx:barbell annex"); await set(null, "", "");
});

await test("LS7.3#1 LS7.3#4 (presence) lifter_presence lands on an older database: RLS on, hidden by default, the gym key constraint; tz on lifters", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null,
    display_name text not null, level text, created_at timestamptz not null default now());`);
  for (let i = 0; i < 2; i++) await old.exec(schema);
  const a = await member(old);
  assert.equal((await rows(old, "select tz from lifters where id = $1", [a]))[0].tz, "");
  await old.query("insert into lifter_presence (lifter_id) values ($1)", [a]);
  assert.deepEqual((await rows(old, "select hidden, picked, gym, gym_id, gym_key from lifter_presence"))[0], { hidden: true, picked: false, gym: "", gym_id: null, gym_key: "" });
  const bad = async (id, key) => refused(old, "update lifter_presence set gym_id = $2, gym_key = $3 where lifter_id = $1", [a, id, key]);
  assert.ok(await bad("g00ip", "id:g00iq"), "mismatched id and key");
  assert.ok(await bad("s0001", "id:s0001"), "a sample gym id");
  assert.ok(await bad(null, "iron works"), "a bare key");
  assert.ok(!(await bad(null, "tx:iron works")), "a typed key");
  const [{ on }] = await rows(old, "select relrowsecurity as on from pg_class where relname = 'lifter_presence'");
  assert.equal(on, true);
});

await test("LS7.3#3 (presence) presence_pulse on Postgres: hidden until picked, need_gym, the brake, away keeps hidden, visitors write nothing", async () => {
  const R = JSON.stringify(lockRules());
  const a = await member(db), b = await member(db);
  const pulse = async (who, set = null, gym = "", gid = null, key = "") => (await rows(db, "select presence_pulse($1, $2, $3, $4, $5, $6::jsonb) as r", [who, set, gym, gid, key, R]))[0].r;
  await db.query("delete from lifter_presence");
  let r = await pulse(a);
  assert.equal(r.me.status, "hidden"); assert.equal(r.me.picked, false);
  assert.equal((await pulse(b)).people.length, 0, "a member who never picked isn't listed");
  assert.equal((await pulse(a, "gym")).code, "need_gym");
  r = await pulse(a, "gym", "Iron Works", null, "tx:iron works");
  assert.equal(r.me.status, "gym"); assert.equal(r.me.gym_key, "tx:iron works");
  const left = (Date.parse(r.me.until) - Date.now()) / 60000;
  assert.ok(left > 89 && left <= 90, "90 minutes on the database clock");
  r = await pulse(b);
  assert.deepEqual(r.people.map((p) => [p.status, p.gym, p.gym_key]), [["gym", "Iron Works", "tx:iron works"]]);
  assert.deepEqual(r.counts, { online: 0, gym: 1, spot: 0 });
  assert.equal((await pulse(null)).me, null, "a visitor");
  await pulse(a, "hidden"); await pulse(a, "away");
  r = await pulse(a);
  assert.equal(r.me.hidden, true, "signing out keeps Hide me"); assert.equal((await pulse(b)).counts.gym, 0);
  await db.query("update lifter_presence set beats = 30, beats_from = now() where lifter_id = $1", [a]);
  const seen = (await rows(db, "select seen_at from lifter_presence where lifter_id = $1", [a]))[0].seen_at;
  assert.equal((await pulse(a)).code, "slow");
  assert.equal((await rows(db, "select seen_at from lifter_presence where lifter_id = $1", [a]))[0].seen_at.getTime(), seen.getTime(), "the 31st beat writes nothing");
});

await test("LS7.3#5 parity: presence_pulse and js/lockin.js presencePulse give the same answers and leave the same rows", async () => {
  const pg = await fresh(); await pg.exec(schema);
  const ids = [await member(pg), await member(pg), await member(pg), await member(pg)];
  await pg.query("update lifters set display_name = 'Ana Ruiz', level = 'advanced' where id = $1", [ids[0]]);
  await pg.query("update lifters set level = 'beginner' where id = $1", [ids[2]]);
  const people = Object.fromEntries((await rows(pg, "select id, display_name, level, banned_at from lifters")).map((l) => [l.id, l]));
  const store = { presence: [], lifter: (id) => people[id] ?? null };
  const R = lockRules();
  // each step: a call [who (index or null), set, gym, gym_id, gym_key], or { age: minutes } (every stored time moves back, as if the clock moved on), { ban: index }, or { brake: index } (30 writes this minute)
  const steps = [
    [0], [1], [0, "online"], [1], [2, "gym"], [2, "gym", "Iron Works", null, "tx:iron works"], [1, "spot", "EoS Fitness · Anaheim", "g00ip", "id:g00ip"],
    [3, "online"], [0], { age: 2 }, [3], { age: 1 }, [2], [0, "hidden"], [1], [0, "away"], [0], [3, "away"], [3], [2, "spot"],
    { age: 46 }, [3], [1], { age: 45 }, [1], [2], { ban: 1 }, [3], [null], [null, "online"], [2, "gym", "x"],
    // the brake: a full minute of writes holds a heartbeat and a set, never Hide me or a sign-out
    { brake: 3 }, [3], [3, "online"], [3, "hidden"], { brake: 2 }, [2, "away"], [2], { brake: 0 }, [0, "spot", "Iron Works"],
  ];
  // times become { t: ms }; two answers agree when everything else is equal and each time is within 3 s (the calls run one after the other)
  const norm = (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? { t: Date.parse(x) } : x));
  const same = (a, b, at) => {
    if (a && b && typeof a === "object" && typeof b === "object") {
      if ("t" in a && "t" in b) return assert.ok(Math.abs(a.t - b.t) < 3000, `${at}: ${a.t} vs ${b.t}`);
      assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), at);
      for (const k of Object.keys(a)) same(a[k], b[k], at + "." + k);
      return;
    }
    assert.deepEqual(a, b, at);
  };
  const pgRows = async () => (await rows(pg, "select lifter_id, seen_at, hidden, picked, gym, gym_id, gym_key, gym_until, spot_until, beats from lifter_presence order by lifter_id"))
    .map((r) => norm({ ...r, seen_at: r.seen_at.toISOString(), gym_until: r.gym_until?.toISOString() ?? null, spot_until: r.spot_until?.toISOString() ?? null }));
  const jsRows = () => store.presence.slice().sort((x, y) => (x.lifter_id < y.lifter_id ? -1 : 1)).map(({ beats_from: _b, ...r }) => norm(r));
  let i = 0;
  for (const st of steps) {
    i++;
    if (st.age) {
      await pg.query(`update lifter_presence set seen_at = seen_at - make_interval(mins => $1), beats_from = beats_from - make_interval(mins => $1),
        gym_until = gym_until - make_interval(mins => $1), spot_until = spot_until - make_interval(mins => $1)`, [st.age]);
      const back = (t) => (t ? new Date(Date.parse(t) - st.age * 60000).toISOString() : t);
      for (const r of store.presence) Object.assign(r, { seen_at: back(r.seen_at), beats_from: back(r.beats_from), gym_until: back(r.gym_until), spot_until: back(r.spot_until) });
      continue;
    }
    if (st.brake != null) {
      await pg.query("update lifter_presence set beats = 30, beats_from = now() where lifter_id = $1", [ids[st.brake]]);
      Object.assign(store.presence.find((r) => r.lifter_id === ids[st.brake]), { beats: 30, beats_from: new Date().toISOString() });
      continue;
    }
    if (st.ban != null) { await pg.query("update lifters set banned_at = now() where id = $1", [ids[st.ban]]); people[ids[st.ban]].banned_at = new Date().toISOString(); continue; }
    const [w, set = null, gym = "", gid = null, key = ""] = st;
    const who = w == null ? null : ids[w];
    const sql = (await rows(pg, "select presence_pulse($1, $2, $3, $4, $5, $6::jsonb) as r", [who, set, gym, gid, key, JSON.stringify(R)]))[0].r;
    const js = presencePulse(store, who, set, gym, gid, key, R, Date.now());
    same(norm(js), norm(sql), `step ${i} ${JSON.stringify(st)}`);
    same(jsRows(), await pgRows(), `rows after step ${i}`);
  }
});


// ════════ lock-in (slice LK2a) ════════

// a database with ten settled members (a month old, through the first run), as the checks of check-sql.mjs expect
const lockDb = async () => {
  const pg = await fresh(); await pg.exec(schema);
  const U = {};
  for (const k of ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"]) {
    const [{ id }] = await rows(pg, "insert into auth.users (id) values (gen_random_uuid()) returning id");
    U[k] = id;
    await pg.query(`insert into lifters (id, email, display_name, level, sex, created_at, onboarded_at)
      values ($1, $2, $3, 'intermediate', $4, now() - interval '30 days', now() - interval '29 days')`, [id, `${k}@x.test`, `User ${k.toUpperCase()}`, k === "c" ? "female" : "male"]);
  }
  const q = async (sql, params) => (await pg.query(sql, params)).rows;
  const one = async (sql, params) => (await q(sql, params))[0];
  const fn = async (name, ...args) => {
    const marks = args.map((a, i) => `$${i + 1}`).join(", ");
    return (await one(`select ${name}(${marks}) as r`, args.map((a) => (a && typeof a === "object" && !(a instanceof Date) ? JSON.stringify(a) : a)))).r;
  };
  const mk = async (host, mins, extra = {}) => {
    const at = new Date(Date.now() + mins * 60000).toISOString();
    return fn("lift_post", host, { level: "intermediate", gym: "Iron Works", date: at.slice(0, 10), start_min: 600, tz: "UTC", starts_at: at, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone", ...extra }, {});
  };
  return { db: pg, U, q, one, fn, mk,
    part: (s, l) => one("select * from lift_partners where session_id = $1 and lifter_id = $2", [s, l]),
    sess: (s) => one("select * from lift_sessions where id = $1", [s]),
    move: (s, mins) => pg.query("update lift_sessions set starts_at = now() + make_interval(mins => $2) where id = $1", [s, mins]) };
};

await test("LS7.3#2 an older database: its joins become locked rows (locked_at = joined_at), board sessions, a Test Day instant; half-rows refused", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null,
    display_name text not null, level text, sex text, banned_at timestamptz, created_at timestamptz not null default now());
    create table lift_sessions (id uuid primary key default gen_random_uuid(), host_id uuid not null references lifters (id) on delete cascade,
    level text not null, gym text not null, date date not null, start_min int not null, tz text not null default 'UTC', starts_at timestamptz not null,
    focus text not null, partners_wanted int not null, note text not null default '', open_to text not null default 'everyone',
    status text not null default 'open', cancelled_at timestamptz, hidden_at timestamptz,
    created_at timestamptz not null default now(), updated_at timestamptz not null default now());
    create index lift_sessions_board on lift_sessions (starts_at) where status = 'open' and hidden_at is null;
    create table lift_partners (session_id uuid not null references lift_sessions (id) on delete cascade,
    lifter_id uuid not null references lifters (id) on delete cascade, joined_at timestamptz not null default now(), primary key (session_id, lifter_id));`);
  const ids = [];
  for (const k of ["h", "p", "q"]) {
    const [{ id }] = await rows(old, "insert into auth.users (id) values (gen_random_uuid()) returning id");
    await old.query("insert into lifters (id, email, display_name) values ($1, $2, $3)", [id, k + "@x.test", k]); ids.push(id);
  }
  const [{ id: sid }] = await rows(old, `insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted)
    values ($1, 'intermediate', 'Forge', current_date + 5, 600, now() + interval '5 days', 'Push', 2) returning id`, [ids[0]]);
  await old.query(`insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted)
    values ($1, 'intermediate', 'Forge', current_date + 6, 600, now() + interval '6 days', 'Test day', 6)`, [ids[1]]);
  await old.query("insert into lift_partners (session_id, lifter_id, joined_at) values ($1, $2, now() - interval '2 days')", [sid, ids[1]]);
  await old.exec(schema); await old.exec(schema);
  const [p] = await rows(old, "select * from lift_partners where session_id = $1", [sid]);
  assert.equal(p.status, "locked");
  assert.equal(+p.locked_at, +p.joined_at); assert.equal(+p.requested_at, +p.joined_at); assert.equal(p.ended_at, null);
  const s = await rows(old, "select visibility, instant, origin from lift_sessions order by starts_at");
  assert.deepEqual(s.map((x) => [x.visibility, x.instant, x.origin]), [["board", false, "post"], ["board", true, "post"]], "a Test Day becomes instant");
  assert.ok(await refused(old, "insert into lift_partners (session_id, lifter_id) values ($1, $2)", [sid, ids[2]]), "locked without locked_at");
  assert.ok(await refused(old, "update lift_partners set late_cancel = true where session_id = $1", [sid]), "late_cancel on a live row");
  assert.ok(await refused(old, "update lift_partners set status = 'cancelled' where session_id = $1", [sid]), "an ended row without when, who, why");
  await old.query("update lift_partners set status = 'cancelled', ended_at = now(), ended_by = 'system', end_code = 'blocked' where session_id = $1", [sid]);   // GC Δ L5
  assert.ok(await refused(old, "update lift_partners set end_code = 'whatever' where session_id = $1", [sid]), "an unknown end code");
  assert.equal((await rows(old, "select indexname from pg_indexes where indexname in ('lift_sessions_board', 'lift_sessions_board2')")).map((r) => r.indexname).join(), "lift_sessions_board2");
});

await test("LS7.3#3 every return code of LS 1.4 on Postgres (the checks of check-sql.mjs, moved in)", async () => {
  const { db, U, q, one, fn, mk, part, sess, move } = await lockDb();
  const fails = []; let n = 0;
  const ok = (name, cond, extra) => { n++; if (!cond) fails.push(name + " " + JSON.stringify(extra ?? "")); };
  let r, p;
  const old = await mk(U.a, 5 * 24 * 60, { partners_wanted: 2, gym: "Old Gym" });
  r = await fn("lift_join", old.id, U.b, {}); ok("setup: b asks a's post five days out", r.code === "ok" && r.status === "requested", r);

  // ── post ──
  r = await mk(U.a, 600);
  ok("post: one board session at a time", r.reason === "open_exists", r);
  const s1 = (await mk(U.c, 24 * 60, { partners_wanted: 1 })).id;       // tomorrow, request session
  ok("post: normal session is not instant", (await sess(s1)).instant === false);
  const sNow = (await mk(U.d, 45)).id;                                     // 45 minutes away: instant
  ok("post: under 2 hours away is instant", (await sess(sNow)).instant === true);
  const sTest = (await mk(U.e, 3 * 24 * 60, { focus: "Test day", partners_wanted: 6 })).id;
  ok("post: Test Day is instant", (await sess(sTest)).instant === true);
  
  // ── join ──
  r = await fn("lift_join", s1, U.c, {}); ok("join: host", r.code === "host", r);
  r = await fn("lift_join", s1, U.f, {}); ok("join: request", r.code === "ok" && r.status === "requested" && r.again === false && r.host_id === U.c, r);
  r = await fn("lift_join", s1, U.f, {}); ok("join: again is ok", r.code === "ok" && r.status === "requested" && r.again === true, r);
  r = await fn("lift_join", s1, U.g, {}); ok("join: second request for the one spot", r.code === "ok" && r.status === "requested", r);
  r = await fn("lift_join", sTest, U.f, {}); ok("join: Test Day locks at once", r.code === "ok" && r.status === "locked", r);
  r = await fn("lift_join", sTest, U.f, {}); ok("join: instant again", r.code === "ok" && r.again === true, r);
  r = await fn("lift_join", "00000000-0000-4000-8000-000000000000", U.f, {}); ok("join: gone", r.code === "gone", r);
  // women-only
  const sW = (await mk(U.h, 2 * 24 * 60, { open_to: "women" })).id;
  r = await fn("lift_join", sW, U.f, {}); ok("join: open_to refuses", r.code === "open_to", r);
  r = await fn("lift_join", sW, U.c, {}); ok("join: open_to allows (and the host of another unlocked post may ask)", r.code === "ok" && r.status === "requested", r);
  await fn("lift_drop", sW, U.c, U.c, null, null, {});
  
  // ── lock ──
  r = await fn("lift_lock", s1, U.f, U.f, {}); ok("lock: not host", r.code === "not_host", r);
  r = await fn("lift_lock", s1, U.c, U.i, {}); ok("lock: no request", r.code === "no_request", r);
  r = await fn("lift_lock", s1, U.c, U.f, {});
  ok("lock: ok, and the other request closes as filled", r.code === "ok" && r.closed.length === 1 && r.closed[0] === U.g, r);
  p = await part(s1, U.g); ok("lock: loser row is expired/filled", p.status === "expired" && p.end_code === "filled" && p.ended_by === "system", p);
  r = await fn("lift_lock", s1, U.c, U.f, {}); ok("lock: again is ok", r.code === "ok" && r.again === true, r);
  r = await fn("lift_lock", s1, U.c, U.g, {}); ok("lock: an ended request can't be locked", r.code === "no_request" && r.why === "filled", r);
  r = await fn("lift_join", s1, U.g, {}); ok("join: full", r.code === "full", r);
  ok("capacity never exceeded", (await one("select count(*)::int n from lift_partners where session_id = $1 and status = 'locked'", [s1])).n === 1);
  
  // ── busy: no double booking ──
  const s2 = (await mk(U.i, 24 * 60 + 30)).id;                             // 30 min after s1
  r = await fn("lift_join", s2, U.f, {}); ok("join: busy when locked in 30 min away", r.code === "busy" && r.with === s1, r);
  r = await fn("lift_join", s2, U.c, {}); ok("join: a committed host is busy too", r.code === "busy", r);
  const s3 = (await mk(U.j, 24 * 60 + 90)).id;                             // exactly 90 min after s1: allowed
  r = await fn("lift_join", s3, U.f, {}); ok("join: 90 minutes apart is fine", r.code === "ok", r);
  await fn("lift_drop", s3, U.f, U.f, null, null, {});
  
  // clear offers: g has a request on s2; g gets locked at an overlapping time elsewhere -> request closes 'busy'
  r = await fn("lift_join", s2, U.g, {}); ok("setup: g asks s2", r.code === "ok");
  await fn("lift_edit", s3, U.j, { level: "intermediate", gym: "Iron Works", date: "2027-01-01", start_min: 600, tz: "UTC", starts_at: (await sess(s2)).starts_at.toISOString(), focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" }, {});
  r = await fn("lift_join", s3, U.g, {}); ok("setup: g asks s3 too", r.code === "ok" && r.status === "requested", r);
  r = await fn("lift_lock", s3, U.j, U.g, {});
  ok("lock: clears the partner's other request", r.code === "ok" && r.cleared.some((x) => x.kind === "request" && x.session_id === s2 && x.lifter_id === U.g), r);
  p = await part(s2, U.g); ok("cleared request is expired/busy", p.status === "expired" && p.end_code === "busy", p);
  
  // a host who gets locked in elsewhere loses their own unlocked post at that time
  const hostB = (await mk(U.b, 24 * 60 + 60 * 24)).id;                     // b posts for the day after
  await db.query("update lift_sessions set starts_at = (select starts_at from lift_sessions where id = $2) where id = $1", [hostB, s2]);
  r = await fn("lift_join", hostB, U.h, {}); ok("setup: h asks b's post", r.code === "ok");
  r = await fn("lift_join", s2, U.b, {}); ok("setup: b asks i's session", r.code === "ok" && r.status === "requested", r);
  r = await fn("lift_lock", s2, U.i, U.b, {});
  ok("lock: the partner's own unlocked post is taken down", r.code === "ok" && r.cleared.some((x) => x.kind === "session" && x.session_id === hostB && x.told.includes(U.h)), r);
  ok("that post is cancelled/busy", (await sess(hostB)).status === "cancelled" && (await sess(hostB)).cancel_code === "busy");
  p = await part(hostB, U.h); ok("its requester is expired/session_off", p.status === "expired" && p.end_code === "session_off", p);
  
  // ── request closing an hour before ──
  const s4 = (await mk(U.h, 24 * 60, {})).id; // h's old post sW still open -> expect open_exists
  ok("post: women-only post still counts as the one open session", s4 === undefined);
  await fn("lift_call_off", sW, U.h, "host", {});
  const s5 = (await mk(U.h, 26 * 60)).id;
  r = await fn("lift_join", s5, U.a, {}); ok("setup: a asks s5", r.code === "ok" && r.status === "requested", r);
  await move(s5, 59);
  r = await fn("lift_join", s5, U.e, {}); ok("join: closing inside the last hour", r.code === "closing", r);
  r = await fn("lift_lock", s5, U.h, U.a, {}); ok("lock: expired inside the last hour (written on touch)", r.code === "expired", r);
  p = await part(s5, U.a); ok("timed-out row is expired/timeout", p.status === "expired" && p.end_code === "timeout", p);
  await move(s5, 26 * 60);
  r = await fn("lift_join", s5, U.a, {}); ok("join: may ask again after a timeout", r.code === "ok" && r.status === "requested" && r.again === false, r);
  await move(s5, 30);
  r = await fn("lift_sweep", U.a, {}); ok("sweep: mine", r.requests.length === 1 && r.requests[0].lifter_id === U.a, r);
  r = await fn("lift_sweep", null, {}); ok("sweep: nothing left", r.requests.length === 0, r);
  
  // ── drop ──
  await move(s5, 26 * 60);
  r = await fn("lift_join", s5, U.a, {});
  r = await fn("lift_drop", s5, U.a, U.a, null, null, {}); ok("drop: withdraw", r.code === "ok" && r.was === "requested" && r.now === "cancelled" && !r.late, r);
  r = await fn("lift_drop", s5, U.a, U.a, null, null, {}); ok("drop: again", r.code === "ok" && r.again === true, r);
  r = await fn("lift_join", s5, U.a, {}); ok("join: after withdrawing you may ask again", r.code === "ok" && r.status === "requested", r);
  r = await fn("lift_drop", s5, U.h, U.a, null, null, {}); ok("drop: host declines", r.code === "ok" && r.now === "declined", r);
  r = await fn("lift_join", s5, U.a, {}); ok("join: declined can't ask again", r.code === "not_again", r);
  r = await fn("lift_drop", s5, U.e, U.a, null, null, {}); ok("drop: a stranger can't", r.code === "not_host", r);
  r = await fn("lift_drop", s5, U.e, U.e, null, null, {}); ok("drop: no row", r.code === "no_row", r);
  r = await fn("lift_join", s5, U.e, {}); r = await fn("lift_lock", s5, U.h, U.e, {}); ok("setup: e locked on s5", r.code === "ok", r);
  await db.query("update lift_partners set locked_at = now() - interval '1 hour' where session_id = $1 and lifter_id = $2", [s5, U.e]);
  r = await fn("lift_drop", s5, U.e, U.e, null, "work", {}); ok("drop: early cancel isn't late", r.code === "ok" && r.was === "locked" && r.late === false, r);
  p = await part(s5, U.e); ok("drop: reason kept", p.cancel_reason === "work" && p.end_code === "cant_make_it" && p.ended_by === "partner", p);
  r = await fn("lift_join", s5, U.e, {}); r = await fn("lift_lock", s5, U.h, U.e, {}); ok("re-ask and re-lock after an early cancel", r.code === "ok", r);
  await db.query("update lift_partners set locked_at = now() - interval '1 hour' where session_id = $1 and lifter_id = $2", [s5, U.e]);
  await move(s5, 100);
  r = await fn("lift_drop", s5, U.e, U.e, null, "nonsense", {}); ok("drop: inside 2 hours is late", r.code === "ok" && r.late === true, r);
  p = await part(s5, U.e); ok("drop: unknown reason is dropped, late stamped", p.cancel_reason === null && p.late_cancel === true, p);
  await move(s5, 26 * 60);
  r = await fn("lift_join", s5, U.e, {}); ok("join: a late canceller can't come back", r.code === "not_again", r);
  // grace: locked a minute ago, cancel inside two hours -> not late
  r = await fn("lift_join", s5, U.g, {}); ok("g is busy at s3? (s3 is the day before + 30)", ["ok", "busy"].includes(r.code), r);
  const s6host = U.a; await fn("lift_call_off", old.id, U.a, "host", {});
  const s6 = (await mk(s6host, 26 * 60 + 600)).id;
  r = await fn("lift_join", s6, U.e, {}); r = await fn("lift_lock", s6, U.a, U.e, {}); ok("setup: e locked on s6", r.code === "ok", r);
  await move(s6, 100);
  r = await fn("lift_drop", s6, U.e, U.e, null, null, {}); ok("drop: within 5 minutes of locking is never late", r.code === "ok" && r.late === false, r);
  await move(s6, 26 * 60 + 600);
  r = await fn("lift_join", s6, U.e, {}); r = await fn("lift_lock", s6, U.a, U.e, {});
  await move(s6, -1);
  r = await fn("lift_drop", s6, U.e, U.e, null, null, {}); ok("drop: not after the start", r.code === "started", r);
  r = await fn("lift_call_off", s6, U.a, "host", {}); ok("call off: not after the start when someone was locked in", r.code === "started", r);
  
  // ── check-in and late ──
  await move(s6, 31);
  r = await fn("lift_checkin", s6, U.e, null, {}); ok("checkin: early at 31 minutes", r.code === "early" && r.opens_at, r);
  r = await fn("lift_late", s6, U.e, 10, {}); ok("late: ok from 2 hours before", r.code === "ok" && r.sent === 1, r);
  await move(s6, 29);
  r = await fn("lift_checkin", s6, U.g, null, {}); ok("checkin: not in", r.code === "not_in", r);
  r = await fn("lift_checkin", s6, U.e, null, {}); ok("checkin: partner", r.code === "ok" && r.again === false && r.here === 1 && r.need === 2 && r.everyone === false, r);
  r = await fn("lift_checkin", s6, U.e, null, {}); ok("checkin: again", r.code === "ok" && r.again === true && r.here === 1, r);
  r = await fn("lift_late", s6, U.e, 5, {}); ok("late: not once you're here", r.code === "here", r);
  r = await fn("lift_late", s6, U.a, 7, {}); ok("late: bad minutes", r.code === "bad", r);
  r = await fn("lift_late", s6, U.a, 5, {}); r = await fn("lift_late", s6, U.a, 10, {}); r = await fn("lift_late", s6, U.a, 15, {});
  ok("late: third is ok", r.code === "ok" && r.sent === 3 && r.minutes === 15, r);
  r = await fn("lift_late", s6, U.a, 15, {}); ok("late: a fourth is enough", r.code === "enough", r);
  await move(s6, -29);
  r = await fn("lift_checkin", s6, U.a, true, {}); ok("checkin: host, 29 minutes after, everyone here", r.code === "ok" && r.everyone === true && r.here === 2, r);
  await move(s6, -31);
  r = await fn("lift_checkin", s6, U.a, null, {}); ok("checkin: again after the window still answers ok? (closed)", r.code === "closed", r);
  await move(s6, 300);
  r = await fn("lift_late", s6, U.e, 5, {}); ok("late: too early", r.code === "early", r);
  
  // ── edit ──
  const row = async (s, patch = {}) => { const x = await sess(s); return { level: x.level, gym: x.gym, date: "2027-01-01", start_min: x.start_min, tz: x.tz, starts_at: x.starts_at.toISOString(), focus: x.focus, partners_wanted: x.partners_wanted, note: x.note, open_to: x.open_to, ...patch }; };
  r = await fn("lift_edit", s6, U.a, await row(s6, { note: "bring chalk" }), {}); ok("edit: note while locked is fine", r.code === "ok" && r.moved === false, r);
  r = await fn("lift_edit", s6, U.a, await row(s6, { gym: "Other Gym" }), {}); ok("edit: place is fixed once locked", r.code === "locked_in", r);
  r = await fn("lift_edit", s6, U.a, await row(s6, { starts_at: new Date(Date.now() + 9e6).toISOString() }), {}); ok("edit: time is fixed once locked", r.code === "locked_in", r);
  r = await fn("lift_edit", s6, U.a, await row(s6, { open_to: "men" }), {}); ok("edit: who-it's-for is frozen", r.code === "frozen", r);
  r = await fn("lift_edit", s6, U.a, await row(s6, { partners_wanted: 0 }), {}); ok("edit: below locked", r.code === "below_locked", r);
  r = await fn("lift_edit", s6, U.e, await row(s6), {}); ok("edit: not host", r.code === "not_host", r);
  await fn("lift_edit", s6, U.a, await row(s6, { partners_wanted: 3 }), {});
  r = await fn("lift_join", s6, U.g, {}); ok("setup: g asks s6", r.code === "ok" && r.status === "requested", r);
  r = await fn("lift_edit", s6, U.a, await row(s6, { partners_wanted: 1 }), {}); ok("edit: lowering to the locked count closes requests as filled", r.code === "ok" && r.why === "filled" && r.closed[0] === U.g, r);
  r = await fn("lift_edit", s5, U.h, await row(s5, { gym: "New Place" }), {}); ok("edit: move with nobody waiting", r.code === "ok" && r.moved === true, r);
  r = await fn("lift_join", s5, U.g, {}); ok("setup: g asks s5", r.code === "ok", r);
  r = await fn("lift_edit", s5, U.h, await row(s5, { starts_at: new Date(Date.now() + 50 * 3600e3).toISOString() }), {});
  ok("edit: a move closes waiting requests as moved", r.code === "ok" && r.moved && r.why === "moved" && r.closed[0] === U.g, r);
  r = await fn("lift_join", s5, U.g, {}); ok("join: may ask again after a move", r.code === "ok" && r.status === "requested", r);
  r = await fn("lift_edit", s5, U.h, await row(s5, { starts_at: new Date(Date.now() + 30 * 60e3).toISOString() }), {});
  ok("edit: moving to within 2 hours makes it instant", r.code === "ok" && (await sess(s5)).instant === true, r);
  
  // ── call off ──
  await move(s5, 26 * 60); await db.query("update lift_sessions set instant = false where id = $1", [s5]);
  r = await fn("lift_join", s5, U.g, {}); r = await fn("lift_join", s5, U.i, {}); ok("setup: two waiting on s5", r.code === "ok" || r.code === "busy", r);
  r = await fn("lift_call_off", s5, U.g, "host", {}); ok("call off: not host", r.code === "not_host", r);
  r = await fn("lift_call_off", s5, U.h, "nope", {}); ok("call off: bad code", r.code === "bad", r);
  r = await fn("lift_call_off", s5, U.h, "host", {}); ok("call off: tells the people waiting", r.code === "ok" && r.told.length >= 1 && r.told.every((x) => x.was_locked === false), r);
  r = await fn("lift_call_off", s5, U.h, "host", {}); ok("call off: again", r.code === "ok" && r.again === true, r);
  p = await part(s5, U.g); ok("call off: waiting row is expired/session_off", p.status === "expired" && p.end_code === "session_off" && p.ended_by === "system", p);
  r = await fn("lift_call_off", s6, U.a, "host", {}); ok("call off: locked partner is cancelled by host", r.code === "ok" && r.told.some((x) => x.lifter_id === U.e && x.was_locked), r);
  p = await part(s6, U.e); ok("call off: locked row is cancelled/session_off/host, not late 5 hours out", p.status === "cancelled" && p.ended_by === "host" && p.late_cancel === false, p);
  r = await fn("lift_call_off", s2, null, "removed", {}); ok("removed: hides and releases", r.code === "ok" && (await sess(s2)).hidden_at !== null && (await sess(s2)).cancel_code === "removed", r);
  r = await fn("lift_call_off", s5, null, "removed", {}); ok("removed after the host called it off: still hidden (S6b: any time)", r.code === "ok" && r.again === true && (await sess(s5)).hidden_at !== null && (await sess(s5)).cancel_code === "host", r);
  p = await part(s2, U.b); ok("removed: locked row released by system", p.status === "cancelled" && p.ended_by === "system" && p.late_cancel === false, p);
  
  // ── asks ──
  const askRow = (mins) => { const at = new Date(Date.now() + mins * 60000).toISOString(); return { gym: "Iron Works", date: at.slice(0, 10), start_min: 600, tz: "UTC", starts_at: at, focus: "Pull" }; };
  r = await fn("lift_ask", U.a, U.a, askRow(600), {}); ok("ask: self", r.code === "self", r);
  r = await fn("lift_ask", U.a, U.b, askRow(60), {}); ok("ask: too soon", r.code === "too_soon", r);
  r = await fn("lift_ask", U.a, U.b, askRow(15 * 24 * 60), {}); ok("ask: too far", r.code === "too_far", r);
  r = await fn("lift_ask", U.a, U.b, askRow(600), {}); ok("ask: ok", r.code === "ok" && r.id, r);
  const ask1 = r.id;
  r = await fn("lift_ask", U.a, U.b, askRow(700), {}); ok("ask: one at a time per pair", r.code === "pending" && r.theirs === false, r);
  r = await fn("lift_ask", U.b, U.a, askRow(700), {}); ok("ask: the other way sees theirs", r.code === "pending" && r.theirs === true, r);
  r = await fn("lift_ask_answer", ask1, U.c, "accept", {}); ok("answer: not yours", r.code === "not_yours", r);
  r = await fn("lift_ask_answer", ask1, U.a, "accept", {}); ok("answer: the asker can't accept", r.code === "not_yours", r);
  r = await fn("lift_ask_answer", ask1, U.b, "nope", {}); ok("answer: bad", r.code === "bad", r);
  for (const d of ["accept", "decline", "withdraw"]) { r = await fn("lift_ask_answer", ask1, null, d, {}); ok(`answer: a null actor can't ${d}`, r.code === "not_yours", r); }
  // b has an unlocked post at the same time -> accepting takes it down
  await db.query("update lift_sessions set status = 'open', cancelled_at = null, cancel_code = null, starts_at = (select starts_at from lift_asks where id = $2) where id = $1", [hostB, ask1]);
  r = await fn("lift_ask_answer", ask1, U.b, "accept", {});
  ok("answer: accept makes a private locked session and clears b's own post", r.code === "ok" && r.session_id && r.cleared.some((x) => x.kind === "session" && x.session_id === hostB), r);
  const priv = r.session_id;
  let ps = await sess(priv); ok("private session shape", ps.visibility === "private" && ps.origin === "ask" && ps.origin_id === ask1 && ps.host_id === U.a && ps.partners_wanted === 1 && ps.instant === false, ps);
  p = await part(priv, U.b); ok("private session: partner locked", p.status === "locked");
  r = await fn("lift_ask_answer", ask1, U.b, "accept", {}); ok("answer: accept again returns the same session", r.code === "ok" && r.again === true && r.session_id === priv, r);
  r = await fn("lift_ask_answer", ask1, U.a, "withdraw", {}); ok("answer: can't withdraw an accepted ask", r.code === "gone" && r.status === "accepted", r);
  r = await fn("lift_join", priv, U.c, {}); ok("join: a private session isn't joinable", r.code === "gone", r);
  r = await fn("lift_edit", priv, U.a, await row(priv), {}); ok("edit: private", r.code === "private", r);
  r = await mk(U.a, 5 * 24 * 60); ok("post: a private session doesn't count as the one open post", !!r.id, r);
  r = await mk(U.b, 600); ok("post: busy when it lands on a locked private session", r.reason === "busy" && r.with === priv, r);
  r = await fn("lift_drop", priv, U.b, U.b, null, "plans", {}); ok("drop: leaving a private session ends it", r.code === "ok" && r.emptied === true && (await sess(priv)).cancel_code === "empty", r);
  // decline + cool-down, withdraw, expiry
  r = await fn("lift_ask", U.c, U.d, askRow(900), {}); const ask2 = r.id; ok("ask2", r.code === "ok", r);
  r = await fn("lift_ask_answer", ask2, U.d, "decline", {}); ok("answer: decline", r.code === "ok" && r.status === "declined", r);
  r = await fn("lift_ask_answer", ask2, U.d, "decline", {}); ok("answer: decline again", r.code === "ok" && r.again === true, r);
  r = await fn("lift_ask", U.c, U.d, askRow(900), {}); ok("ask: cooling after a no", r.code === "cooling", r);
  r = await fn("lift_ask", U.d, U.c, askRow(900), {}); ok("ask: the other person may still ask", r.code === "ok", r);
  r = await fn("lift_ask_answer", r.id, U.d, "withdraw", {}); ok("answer: withdraw", r.code === "ok" && r.status === "withdrawn", r);
  r = await fn("lift_ask", U.e, U.f, askRow(900), {}); const ask3 = r.id;
  await db.query("update lift_asks set expires_at = now() - interval '1 minute' where id = $1", [ask3]);
  r = await fn("lift_ask_answer", ask3, U.f, "accept", {}); ok("answer: expired (written on touch)", r.code === "expired" && (await one("select status from lift_asks where id = $1", [ask3])).status === "expired", r);
  r = await fn("lift_ask", U.e, U.f, askRow(900), {}); const ask4 = r.id; ok("ask: a new one after expiry", r.code === "ok", r);
  await db.query("update lift_asks set expires_at = now() - interval '1 minute' where id = $1", [ask4]);
  r = await fn("lift_ask", U.f, U.e, askRow(900), {}); ok("ask: a stale pending one doesn't block", r.code === "ok", r);
  await db.query("update lifters set asks_from = 'nobody' where id = $1", [U.g]);
  r = await fn("lift_ask", U.e, U.g, askRow(900), {}); ok("ask: closed (nobody)", r.code === "closed", r);
  await db.query("update lifters set asks_from = 'connections' where id = $1", [U.g]);
  r = await fn("lift_ask", U.i, U.g, askRow(900), {}); ok("ask: closed (not connected)", r.code === "closed", r);
  await db.query("insert into lift_connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')", [U.g, U.i]);
  r = await fn("lift_ask", U.i, U.g, askRow(900), {}); ok("ask: connections may", r.code === "ok", r);
  r = await fn("lift_sweep", null, {}); ok("sweep: asks", Array.isArray(r.asks), r);
  // too many
  await db.query("update lifters set asks_from = 'everyone'");
  await db.query("delete from lift_asks");
  for (const k of ["b", "c", "d", "e", "f"]) await fn("lift_ask", U.j, U[k], askRow(3000), {});
  r = await fn("lift_ask", U.j, U.g, askRow(3000), {}); ok("ask: five waiting is the limit", r.code === "too_many", r);
  
  // ── release (ban / deleting the account) ──
  await db.query("delete from lift_asks");
  const s7 = (await mk(U.g, 30 * 60)).id;
  r = await fn("lift_join", s7, U.f, {}); r = await fn("lift_lock", s7, U.g, U.f, {}); ok("setup: f locked on g's s7", r.code === "ok", r);
  r = await fn("lift_ask", U.f, U.d, askRow(4000), {});
  r = await fn("lift_release", U.f, {}); ok("release: partner row and ask", r.some((x) => x.kind === "partner" && x.session_id === s7 && x.was_locked) && r.some((x) => x.kind === "ask"), r);
  p = await part(s7, U.f); ok("release: cancelled/account, never late", p.status === "cancelled" && p.end_code === "account" && p.late_cancel === false, p);
  r = await fn("lift_join", s7, U.d, {}); r = await fn("lift_release", U.g, {}); ok("release: a host's session is called off and the requester told", r.some((x) => x.kind === "session" && x.session_id === s7 && x.told.length === 1), r);
  ok("release: session cancelled/account", (await sess(s7)).cancel_code === "account");
  await db.query("delete from auth.users where id = $1", [U.g]);
  ok("deleting the account cascades cleanly", (await one("select count(*)::int n from lift_sessions where host_id = $1", [U.g])).n === 0);
  
  // (presence: its own checks above, LS7.3#3 (presence) and the parity test, since D3 hides a member until they pick)
  
  // p_only: what the caller believes the row is
  {
    await db.query("update lift_sessions set status = 'cancelled', cancelled_at = now(), cancel_code = 'host' where host_id = $1 and status = 'open'", [U.d]);
    const sx = (await mk(U.d, 60 * 60)).id;
    let x = await fn("lift_join", sx, U.e, {}); x = await fn("lift_lock", sx, U.d, U.e, {});
    x = await fn("lift_drop", sx, U.d, U.e, "requested", null, {}); ok("drop: 'Not this time' can't remove a locked partner", x.code === "changed" && x.was === "locked", x);
    ok("drop: nothing was written", (await part(sx, U.e)).status === "locked");
    x = await fn("lift_drop", sx, U.d, U.e, "locked", null, {}); ok("drop: host removes a locked partner", x.code === "ok" && x.now === "cancelled", x);
    const pr = await part(sx, U.e); ok("drop: removed by host", pr.end_code === "removed" && pr.ended_by === "host", pr);
    x = await fn("lift_join", sx, U.e, {}); ok("join: someone the host removed can't ask again", x.code === "not_again", x);
    await fn("lift_call_off", sx, U.d, "host", {});
  }
  
  
  // p_seen: the start time the page was showing
  {
    const sy = (await mk(U.d, 70 * 60)).id;
    const shown = (await sess(sy)).starts_at.toISOString();
    await move(sy, 80 * 60);
    let x = await fn("lift_join", sy, U.e, {}, shown); ok("join: moved since the page drew it", x.code === "moved" && x.starts_at, x);
    ok("join: nothing written on moved", (await part(sy, U.e)) === undefined);
    x = await fn("lift_join", sy, U.e, {}, (await sess(sy)).starts_at.toISOString()); ok("join: the time they saw is the time it is", x.code === "ok", x);
    await fn("lift_call_off", sy, U.d, "host", {});
  }

  // ── rules passed in override the defaults ──
  await db.query("update lifters set banned_at = null");
  const s8 = (await mk(U.i, 40 * 60)).id;
  r = await fn("lift_join", s8, U.d, { close: 3000 }); ok("rules: a passed-in number is used", r.code === "closing", r);
  assert.deepEqual(fails, [], `${fails.length} of ${n} failed`);
  assert.ok(n >= 140, `${n} checks`);   // 144: the 160 of check-sql.mjs less its presence checks (pre-D3; covered above) and the upgrade ones (LS7.3#2)
});


await test("LS7.3#3 (D24, D28) lift_drop: would_be_late writes nothing, the answer says private; a report-hidden session still binds and checks in; a removed one doesn't", async () => {
  const { db, U, fn, mk, part, move } = await lockDb();
  const s = (await mk(U.a, 24 * 60)).id;
  await fn("lift_join", s, U.b, {}); assert.equal((await fn("lift_lock", s, U.a, U.b, {})).code, "ok");
  await db.query("update lift_partners set locked_at = now() - interval '1 hour' where session_id = $1", [s]);
  await move(s, 100);
  let r = await fn("lift_drop", s, U.b, U.b, "locked", "work", {}, false);
  assert.equal(r.code, "would_be_late"); assert.equal((await part(s, U.b)).status, "locked", "nothing written");
  // D28: three reports only set hidden_at: the people locked in stay bound and can still check in
  await db.query("update lift_sessions set hidden_at = now() where id = $1", [s]);
  assert.equal(await fn("lift_busy", U.b, new Date(Date.now() + 120 * 60000).toISOString(), null, 90), s, "a report-hidden session still binds");
  await move(s, 10);
  assert.equal((await fn("lift_checkin", s, U.b, null, {})).code, "ok", "and checks in");
  assert.equal((await fn("lift_call_off", s, null, "removed", {})).code, "ok");
  assert.equal(await fn("lift_busy", U.b, new Date(Date.now() + 10 * 60000).toISOString(), null, 90), null, "a removed one doesn't bind");
  assert.equal((await fn("lift_checkin", s, U.b, null, {})).code, "gone");
  r = await fn("lift_drop", s, U.b, U.b, null, null, {});
  assert.equal(r.again, true);
  // a private session: the answer says so
  await db.query(`insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted, visibility, origin)
    values ($1, 'intermediate', 'Iron Works', current_date + 3, 600, now() + interval '3 days', 'Pull', 1, 'private', 'ask')`, [U.c]);
  const [{ id: priv }] = await rows(db, "select id from lift_sessions where host_id = $1 and visibility = 'private'", [U.c]);
  await db.query("insert into lift_partners (session_id, lifter_id, status, locked_at) values ($1, $2, 'locked', now() - interval '1 hour')", [priv, U.d]);
  r = await fn("lift_drop", priv, U.d, U.d, "locked", "sick", {});
  assert.deepEqual([r.code, r.private, r.emptied, r.late], ["ok", true, true, false]);
});

await test("scan#95 calling a session off moves updated_at (the calendar feed's SEQUENCE goes up)", async () => {
  const { db, U, fn, mk, sess } = await lockDb();
  const s = (await mk(U.a, 24 * 60)).id;
  await db.query("update lift_sessions set updated_at = now() - interval '1 hour' where id = $1", [s]);
  const before = (await sess(s)).updated_at;
  assert.equal((await fn("lift_call_off", s, U.a, "host", {})).code, "ok");
  const after = await sess(s);
  assert.ok(after.updated_at > before, "updated_at moved"); assert.equal(after.status, "cancelled"); assert.equal(after.cancel_code, "host");
});

await test("scan#45 scan#89 scan#126 no double booking (joined, hosting with someone locked in); who it's for is frozen once anyone asked", async () => {
  const { db, U, fn, mk, sess } = await lockDb();
  const s1 = (await mk(U.a, 24 * 60)).id, s2 = (await mk(U.c, 24 * 60, { gym: "Forge" })).id;
  await fn("lift_join", s1, U.b, {}); await fn("lift_lock", s1, U.a, U.b, {});
  assert.deepEqual(await fn("lift_join", s2, U.b, {}), { code: "busy", with: s1 }, "the same time at another gym");
  assert.equal((await fn("lift_join", s2, U.a, {})).code, "busy", "the host of a locked session");
  const row = async (patch) => { const x = await sess(s1); return { level: x.level, gym: x.gym, date: "2027-01-01", start_min: x.start_min, tz: x.tz, starts_at: x.starts_at.toISOString(), focus: x.focus, partners_wanted: 2, note: "", open_to: x.open_to, ...patch }; };
  assert.equal((await fn("lift_edit", s1, U.a, await row({ open_to: "women" }), {})).code, "frozen", "a man is in it");
  assert.equal((await fn("lift_edit", s2, U.c, { ...(await row({})), gym: "Forge", starts_at: (await sess(s2)).starts_at.toISOString(), open_to: "women" }, {})).code, "ok", "nobody asked yet");
  await db.query("update lifters set sex = 'female' where id = $1", [U.d]);
  await fn("lift_join", s2, U.d, {});
  assert.equal((await fn("lift_edit", s2, U.c, { ...(await row({})), gym: "Forge", starts_at: (await sess(s2)).starts_at.toISOString(), open_to: "everyone" }, {})).code, "frozen", "a request is waiting");
});

await test("GC-L1 GC-L2 the gym id and key: post and edit store them; a move is a new key (another branch), not a new label; an ask stores them and yes copies them", async () => {
  const { db, U, fn, sess } = await lockDb();
  const at = new Date(Date.now() + 26 * 3600e3).toISOString();
  const row = { level: "intermediate", gym: "EoS Fitness · Anaheim", gym_id: "g00ip", gym_key: "id:g00ip", date: at.slice(0, 10), start_min: 600, tz: "UTC", starts_at: at, focus: "Legs", partners_wanted: 2, note: "", open_to: "everyone" };
  const s = (await fn("lift_post", U.a, row, {})).id;
  assert.deepEqual([(await sess(s)).gym_id, (await sess(s)).gym_key], ["g00ip", "id:g00ip"]);
  await fn("lift_join", s, U.b, {}); await fn("lift_lock", s, U.a, U.b, {});
  let r = await fn("lift_edit", s, U.a, { ...row, gym: "EoS Fitness · Anaheim (Lincoln Ave)" }, {});
  assert.deepEqual([r.code, r.moved], ["ok", false], "same gym, a new label: not moved");
  assert.equal((await fn("lift_edit", s, U.a, { ...row, gym: "EoS Fitness · Anaheim", gym_id: "g00iq", gym_key: "id:g00iq" }, {})).code, "locked_in", "another branch is a move");
  // asks
  const askAt = new Date(Date.now() + 3 * 864e5).toISOString();
  const ask = { gym: "Barbell Annex", gym_id: null, gym_key: "tx:barbell annex", date: askAt.slice(0, 10), start_min: 600, tz: "UTC", starts_at: askAt, focus: "Pull" };
  r = await fn("lift_ask", U.c, U.d, ask, {});
  assert.equal(r.code, "ok");
  assert.deepEqual((await rows(db, "select gym_id, gym_key from lift_asks where id = $1", [r.id]))[0], { gym_id: null, gym_key: "tx:barbell annex" });
  const yes = await fn("lift_ask_answer", r.id, U.d, "accept", {});
  assert.deepEqual((await rows(db, "select gym, gym_id, gym_key, visibility from lift_sessions where id = $1", [yes.session_id]))[0], { gym: "Barbell Annex", gym_id: null, gym_key: "tx:barbell annex", visibility: "private" });
  // GC-Q2 (lift_asks) the same key constraint
  for (const [id, key] of [["g00ip", "id:g00iq"], [null, "id:g00ip"], ["s0001", "id:s0001"], [null, "barbell annex"]]) {
    assert.ok(await refused(db, "update lift_asks set gym_id = $2, gym_key = $3 where id = $1", [r.id, id, key]), `${id} ${key}`);
  }
});

await test("GC-L4 GC-L5 a blocked pair: Spot me reads gone and an ask closed, either way round; all 19 notice kinds and no other", async () => {
  const { db, U, fn, mk } = await lockDb();
  const s = (await mk(U.a, 24 * 60)).id;
  await db.query("insert into lift_blocks (blocker_id, blocked_id) values ($1, $2)", [U.b, U.a]);
  assert.equal(await fn("lift_blocked", U.a, U.b), true); assert.equal(await fn("lift_blocked", U.a, U.c), false);
  assert.equal((await fn("lift_join", s, U.b, {})).code, "gone", "the blocker can't join the blocked host");
  const at = new Date(Date.now() + 3 * 864e5).toISOString(), ask = { gym: "Iron Works", date: at.slice(0, 10), start_min: 600, tz: "UTC", starts_at: at, focus: "Pull" };
  assert.equal((await fn("lift_ask", U.a, U.b, ask, {})).code, "closed"); assert.equal((await fn("lift_ask", U.b, U.a, ask, {})).code, "closed");
  assert.equal((await fn("lift_join", s, U.c, {})).code, "ok", "anyone else");
  assert.ok(await refused(db, "insert into lift_blocks (blocker_id, blocked_id) values ($1, $1)", [U.c]), "not yourself");
  const kinds = ["request_new", "joined", "locked", "declined", "request_closed", "partner_out", "session_off", "late", "here", "ask_new", "ask_yes",
    "ask_no", "ask_closed", "starts_soon", "gym_new", "cleared", "msg", "keep_new", "keep_yes"];
  for (const k of kinds) await db.query("insert into lift_notices (lifter_id, kind, ref) values ($1, $2, 'x')", [U.a, k]);
  assert.ok(await refused(db, "insert into lift_notices (lifter_id, kind, ref) values ($1, 'shout', 'x')", [U.a]), "an unknown kind");
  assert.ok(await refused(db, "insert into lift_notices (lifter_id, kind, ref) values ($1, 'msg', 'x')", [U.a]), "once per (lifter, kind, ref)");
  assert.equal(kinds.length, 19);
});

await test("GC-L21 Another time: neither side cools off; a plain no still does", async () => {
  const { U, fn } = await lockDb();
  const at = new Date(Date.now() + 3 * 864e5).toISOString(), ask = { gym: "Iron Works", date: at.slice(0, 10), start_min: 600, tz: "UTC", starts_at: at, focus: "Pull" };
  let r = await fn("lift_ask", U.a, U.b, ask, {});
  assert.equal((await fn("lift_ask_answer", r.id, U.b, "decline", {}, "another_time")).status, "declined");
  r = await fn("lift_ask", U.b, U.a, ask, {}); assert.equal(r.code, "ok", "she asks back");
  assert.equal((await fn("lift_ask_answer", r.id, U.a, "decline", {}, "another_time")).code, "ok");
  r = await fn("lift_ask", U.a, U.b, ask, {}); assert.equal(r.code, "ok", "two rounds of Another time, and he may still ask");
  assert.equal((await fn("lift_ask_answer", r.id, U.b, "decline", {}, "nonsense")).code, "ok", "an unknown code is a plain no");
  assert.equal((await fn("lift_ask", U.a, U.b, ask, {})).code, "cooling");
});

await test("GC-L22 asks need a settled account (a day old, through setup); two waiting asks from non-partners close a person to strangers", async () => {
  const { db, U, fn } = await lockDb();
  const at = new Date(Date.now() + 3 * 864e5).toISOString(), ask = { gym: "Iron Works", date: at.slice(0, 10), start_min: 600, tz: "UTC", starts_at: at, focus: "Pull" };
  await db.query("update lifters set created_at = now() - interval '2 hours' where id = $1", [U.j]);
  assert.equal((await fn("lift_ask", U.j, U.a, ask, {})).code, "too_new", "2 hours old");
  await db.query("update lifters set created_at = now() - interval '25 hours', onboarded_at = null where id = $1", [U.j]);
  assert.equal((await fn("lift_ask", U.j, U.a, ask, {})).code, "too_new", "not onboarded");
  await db.query("update lifters set onboarded_at = now() where id = $1", [U.j]);
  assert.equal((await fn("lift_ask", U.j, U.a, ask, {})).code, "ok", "settled");
  assert.equal((await fn("lift_ask", U.b, U.a, ask, {})).code, "ok", "the second stranger");
  assert.equal((await fn("lift_ask", U.c, U.a, ask, {})).code, "closed", "the third");
  await db.query("insert into lift_connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')", [U.d, U.a]);
  assert.equal((await fn("lift_ask", U.d, U.a, ask, {})).code, "ok", "a partner may still ask");
  assert.equal((await rows(db, "select count(*)::int as n from lift_asks where to_id = $1 and status = 'pending'", [U.a]))[0].n, 3);
});

await test("GC-L23 a \"Not this time\" holds 7 days for all of that host's sessions; new accounts can't crowd a session", async () => {
  const { db, U, fn, mk } = await lockDb();
  const s1 = (await mk(U.a, 24 * 60)).id;
  await fn("lift_join", s1, U.b, {});
  assert.equal((await fn("lift_drop", s1, U.a, U.b, "requested", null, {})).now, "declined");
  await fn("lift_call_off", s1, U.a, "host", {});
  const s2 = (await mk(U.a, 3 * 24 * 60)).id;
  assert.equal((await fn("lift_join", s2, U.b, {})).code, "not_again", "the host's next session");
  await db.query("update lift_partners set ended_at = now() - interval '8 days' where session_id = $1 and lifter_id = $2", [s1, U.b]);
  assert.equal((await fn("lift_join", s2, U.b, {})).code, "ok", "8 days later");
  // three accounts under a day old
  const s3 = (await mk(U.c, 2 * 24 * 60, { partners_wanted: 4 })).id;
  await db.query("update lifters set created_at = now() - interval '3 hours' where id in ($1, $2, $3)", [U.d, U.e, U.f]);
  assert.equal((await fn("lift_join", s3, U.d, {})).code, "ok");
  assert.equal((await fn("lift_join", s3, U.e, {})).code, "ok");
  assert.equal((await fn("lift_join", s3, U.f, {})).code, "crowded", "the third new account");
  assert.equal((await fn("lift_join", s3, U.g, {})).code, "ok", "a settled member isn't held back");
});

await test("scan#8 C27 deleting a host keeps past sessions, their results and reviews; their upcoming sessions are called off and free their partners; a hostless or null actor fails closed in every function", async () => {
  const { db, U, fn, mk } = await lockDb();
  const [{ id: past }] = await rows(db, `insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted, instant)
    values ($1, 'intermediate', 'Forge', current_date - 2, 600, now() - interval '2 days', 'Test day', 4, true) returning id`, [U.a]);
  await db.query("insert into lift_partners (session_id, lifter_id, status, locked_at) values ($1, $2, 'locked', now() - interval '3 days'), ($1, $3, 'locked', now() - interval '3 days')", [past, U.b, U.c]);
  await db.query(`insert into test_results (session_id, lifter_id, event, value, bodyweight_kg, done_on, entered_by, confirmed_by, status)
    values ($1, $2, 'squat', 180, 80, current_date - 2, $3, $4, 'confirmed')`, [past, U.b, U.a, U.c]);
  await db.query("insert into lift_reviews (session_id, reviewer_id, subject_id, outcome) values ($1, $2, $3, 'great'), ($1, $3, $2, 'good'), ($1, $2, $4, 'great')", [past, U.b, U.c, U.a]);
  const ahead = (await mk(U.a, 24 * 60)).id;
  await fn("lift_join", ahead, U.d, {}); assert.equal((await fn("lift_lock", ahead, U.a, U.d, {})).code, "ok");
  await db.query("delete from auth.users where id = $1", [U.a]);
  const [s] = await rows(db, "select host_id, status from lift_sessions where id = $1", [past]);
  assert.deepEqual(s, { host_id: null, status: "open" }, "the past session stays, with no host");
  const [t] = await rows(db, "select status, entered_by, confirmed_by from test_results where session_id = $1", [past]);
  assert.deepEqual(t, { status: "confirmed", entered_by: null, confirmed_by: U.c }, "the confirmed result stays");
  assert.equal((await rows(db, "select count(*)::int as n from lift_reviews where session_id = $1", [past]))[0].n, 2, "reviews between the others stay; the host's own go");
  assert.equal((await rows(db, "select count(*)::int as n from lift_partners where session_id = $1 and status = 'locked'", [past]))[0].n, 2);
  // the upcoming one: the lifters_release trigger called it off before the row went, so it is off the board and frees D
  const [up] = await rows(db, "select host_id, status, cancel_code from lift_sessions where id = $1", [ahead]);
  assert.deepEqual(up, { host_id: null, status: "cancelled", cancel_code: "account" }, "the upcoming session is called off");
  const [dRow] = await rows(db, "select status, end_code from lift_partners where session_id = $1 and lifter_id = $2", [ahead, U.d]);
  assert.deepEqual(dRow, { status: "cancelled", end_code: "session_off" }, "the locked partner is released");
  const tomorrow = new Date(Date.now() + 24 * 3600e3).toISOString();
  assert.equal(await fn("lift_busy", U.d, tomorrow, null, 90), null, "lift_busy: the partner is free again");
  assert.equal(await fn("lift_busy", null, tomorrow, null, 90), null, "lift_busy: a null person is never busy");
  assert.equal((await rows(db, "select count(*)::int as n from lift_sessions where status = 'open' and hidden_at is null and visibility = 'board' and starts_at > now()"))[0].n, 0, "nothing of the host's left on the board");
  const [after] = await rows(db, "select status, cancel_code from lift_sessions where id = $1", [past]);
  assert.deepEqual(after, { status: "open", cancel_code: null }, "the past session is untouched");
  assert.equal((await fn("lift_join", (await mk(U.c, 24 * 60 + 30, { gym: "Iron Works" })).id, U.d, {})).code, "ok", "D can join another session at that hour");
  // a host-less open session (an older row, or one written by hand) is gone to every function, even for a null actor
  const [{ id: orphan }] = await rows(db, `insert into lift_sessions (host_id, level, gym, date, start_min, starts_at, focus, partners_wanted)
    values (null, 'intermediate', 'Forge', current_date + 3, 600, now() + interval '3 days', 'Legs', 2) returning id`);
  await db.query("insert into lift_partners (session_id, lifter_id, status, locked_at) values ($1, $2, 'locked', now()), ($1, $3, 'requested', null)", [orphan, U.e, U.f]);
  const edit = { starts_at: new Date(Date.now() + 3 * 24 * 3600e3).toISOString(), partners_wanted: 1, gym: "x" };
  for (const actor of [U.g, null]) {
    assert.equal((await fn("lift_lock", orphan, actor, U.f, {})).code, "not_host", `lock by ${actor}`);
    assert.equal((await fn("lift_edit", orphan, actor, edit, {})).code, "not_host", `edit by ${actor}`);
    assert.equal((await fn("lift_drop", orphan, actor, U.e, null, null, {})).code, "not_host", `drop by ${actor}`);
    assert.equal((await fn("lift_drop", orphan, actor, U.f, null, null, {})).code, "not_host", `decline by ${actor}`);
    assert.equal((await fn("lift_call_off", orphan, actor, "host", {})).code, "not_host", `call off by ${actor}`);
  }
  // a normally hosted session: a null actor is never the host and never "me"
  const hosted = (await mk(U.b, 4 * 24 * 60, { partners_wanted: 3 })).id;
  await fn("lift_join", hosted, U.e, {}); await fn("lift_join", hosted, U.f, {});
  assert.equal((await fn("lift_lock", hosted, U.b, U.e, {})).code, "ok");
  assert.equal((await fn("lift_lock", hosted, null, U.f, {})).code, "not_host");
  assert.equal((await fn("lift_edit", hosted, null, edit, {})).code, "not_host");
  assert.equal((await fn("lift_drop", hosted, null, U.e, null, null, {})).code, "not_host", "a null actor can't remove a locked partner");
  assert.equal((await fn("lift_drop", hosted, null, U.f, null, null, {})).code, "not_host", "a null actor can't decline a request");
  assert.equal((await fn("lift_call_off", hosted, null, "host", {})).code, "not_host");
  assert.deepEqual((await rows(db, "select lifter_id, status from lift_partners where session_id = $1 order by status", [hosted])).map((r) => r.status), ["locked", "requested"], "nothing changed");
  assert.equal((await fn("lift_sweep", null, {})).requests.length, 0);
});

await test("LS7.3#4 GC-Q4 (table half) RLS on the new tables; the browser roles can't read blocks", async () => {
  const off = await rows(db, "select relname from pg_class where relname in ('session_checkins', 'session_late', 'lift_asks', 'lifter_presence', 'lift_notices', 'lift_blocks') and not relrowsecurity");
  assert.deepEqual(off, []);
  for (const role of ["anon", "authenticated"]) {
    const [{ ok }] = await rows(db, `select has_table_privilege('${role}', 'lift_blocks', 'select') as ok`);
    assert.equal(ok, false, role);
  }
});

await test("GC-Q1 the whole lock-in block runs three times over an older database; the new lifters columns land with their defaults", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null,
    display_name text not null, level text, created_at timestamptz not null default now());`);
  const [{ id }] = await rows(old, "insert into auth.users (id) values (gen_random_uuid()) returning id");
  await old.query("insert into lifters (id, email, display_name) values ($1, 'o@x.test', 'Old')", [id]);
  for (let i = 0; i < 3; i++) await old.exec(schema);
  assert.deepEqual((await rows(old, "select usual_times, onboarded_at, alerts_on, quiet_start, quiet_end, asks_from, shows_up, rely, home_gym_since from lifters"))[0],
    { usual_times: [], onboarded_at: null, alerts_on: false, quiet_start: 1320, quiet_end: 420, asks_from: "everyone", shows_up: false, rely: {}, home_gym_since: null });
  assert.ok(await refused(old, "update lifters set usual_times = '{brunch}'"), "an unknown time");
  assert.ok(await refused(old, "update lifters set asks_from = 'friends'"), "an unknown asks_from");
});


await test("LS7.3#5 parity: lift_post, lift_join, lift_lock, lift_drop, lift_call_off, lift_edit, lift_sweep, lift_busy, lift_clear_offers, lift_release and their js/lockin.js twins give the same answers and leave the same rows", async () => {
  const pg = await fresh(); await pg.exec(schema);
  const R = lockRules();
  const ids = [];
  const people = {};
  // 0-7 and 11-29 settled members; 8-10 new accounts (3 hours old); 4 is a woman
  for (let i = 0; i < 30; i++) {
    const [{ id }] = await rows(pg, "insert into auth.users (id) values (gen_random_uuid()) returning id");
    const age = i >= 8 && i <= 10 ? "3 hours" : "30 days";
    await pg.query(`insert into lifters (id, email, display_name, level, sex, created_at, onboarded_at) values ($1, $2, $3, 'intermediate', $4, now() - $5::interval, now())`,
      [id, `${i}@x.test`, `P${i}`, i === 4 ? "female" : "male", age]);
    ids.push(id);
  }
  for (const l of await rows(pg, "select id, display_name, level, sex, banned_at, asks_from, created_at, onboarded_at from lifters")) {
    people[l.id] = { ...l, created_at: l.created_at.toISOString(), onboarded_at: l.onboarded_at?.toISOString() ?? null };
  }
  let nextId = null;
  const store = { sessions: [], partners: [], asks: [], blocks: [], presence: [], lifter: (id) => people[id] ?? null, newId: () => nextId };

  // times become { t: ms }; arrays are compared in the order each side returns them (both sort: jsonb_agg … order by, byId); two times agree within 3 s
  const norm = (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? { t: Date.parse(x) } : x));
  const same = (a, b, at) => {
    if (a && b && typeof a === "object" && typeof b === "object") {
      if ("t" in a && "t" in b) return assert.ok(Math.abs(a.t - b.t) < 3000, `${at}: ${a.t} vs ${b.t}`);
      assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), at);
      for (const k of Object.keys(a)) same(a[k], b[k], at + "." + k);
      return;
    }
    assert.deepEqual(a, b, at);
  };
  const S_COLS = ["id", "host_id", "level", "gym", "gym_id", "gym_key", "date", "start_min", "tz", "starts_at", "focus", "partners_wanted", "note", "open_to",
    "status", "cancelled_at", "hidden_at", "updated_at", "visibility", "instant", "cancel_code", "origin", "origin_id"];
  const P_COLS = ["session_id", "lifter_id", "joined_at", "status", "requested_at", "locked_at", "ended_at", "ended_by", "end_code", "cancel_reason", "late_cancel"];
  const A_COLS = ["id", "from_id", "to_id", "status", "responded_at"];
  const pick = (r, cols) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));
  const pgTable = async (t, cols, key) => (await rows(pg, `select to_jsonb(x) as j from ${t} x order by ${key}`)).map((r) => norm(pick(r.j, cols)));
  const jsTable = (arr, cols, key) => arr.slice().sort((a, b) => { for (const k of key) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; }).map((r) => norm(pick(r, cols)));
  const compareRows = async (at) => {
    same(jsTable(store.sessions, S_COLS, ["id"]), await pgTable("lift_sessions", S_COLS, "id"), at + " sessions");
    same(jsTable(store.partners, P_COLS, ["session_id", "lifter_id"]), await pgTable("lift_partners", P_COLS, "session_id, lifter_id"), at + " partners");
    same(jsTable(store.asks, A_COLS, ["id"]), await pgTable("lift_asks", A_COLS, "id"), at + " asks");
  };
  const sql = async (name, args) => (await rows(pg, `select ${name}(${args.map((_a, i) => `$${i + 1}`).join(", ")}) as r`,
    args.map((a) => (a && typeof a === "object" && !(a instanceof Date) ? JSON.stringify(a) : a))))[0].r;
  let step = 0;
  const seen = new Set();
  // one call through both: the SQL first (it makes the ids), then the twin on the same clock
  const both = async (name, sqlArgs, twin) => {
    step++;
    const a = await sql(name, sqlArgs);
    if (a && typeof a === "object" && a.id && name === "lift_post") nextId = a.id;
    const b = twin(Date.now());
    same(norm(b), norm(a), `step ${step} ${name}`);
    if (a && typeof a === "object") seen.add(a.code ?? a.reason ?? (a.id ? "id" : "?"));
    if (a && a.cleared) for (const c of a.cleared) seen.add("cleared:" + c.kind);
    await compareRows(`after step ${step} ${name}`);
    return a;
  };
  const at = (mins) => new Date(Date.now() + mins * 60000).toISOString();
  const postRow = (mins, extra = {}) => { const t = at(mins); return { level: "intermediate", gym: "Iron Works", gym_id: null, gym_key: "tx:iron works", date: t.slice(0, 10), start_min: 600, tz: "UTC", starts_at: t, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone", ...extra }; };
  const post = (host, row) => both("lift_post", [ids[host], row, R], (n) => liftPost(store, ids[host], row, R, n));
  const join = (s, who, seen = null) => both("lift_join", [s, ids[who], R, seen], (n) => liftJoin(store, s, ids[who], R, seen, n));
  const id = (i) => (i == null ? null : ids[i]);   // null: no actor at all (it must never pass as the host or as "me")
  const lock = (s, host, who) => both("lift_lock", [s, id(host), ids[who], R], (n) => liftLock(store, s, id(host), ids[who], R, n));
  const drop = (s, actor, target, only, reason, lateOk = true) => both("lift_drop", [s, id(actor), ids[target], only, reason, R, lateOk],
    (n) => liftDrop(store, s, id(actor), ids[target], only, reason, R, n, lateOk));
  const callOff = (s, actor, code) => both("lift_call_off", [s, id(actor), code, R], (n) => liftCallOff(store, s, id(actor), code, R, n));
  const edit = (s, host, row) => both("lift_edit", [s, id(host), row, R], (n) => liftEdit(store, s, id(host), row, R, n));
  const sweep = (who) => both("lift_sweep", [who == null ? null : ids[who], R], (n) => liftSweep(store, who == null ? null : ids[who], R, n));
  const busy = (who, when, except) => both("lift_busy", [ids[who], when, except, R.span], (n) => liftBusy(store, ids[who], when, except, R, n));
  const clear = (who, when, keep) => both("lift_clear_offers", [ids[who], when, keep, R.span], (n) => liftClearOffers(store, ids[who], when, keep, R, n));
  // the clock moving on: a session now starts `mins` from now, in both
  const move = async (s, mins) => { const t = at(mins); await pg.query("update lift_sessions set starts_at = $2 where id = $1", [s, t]); store.sessions.find((x) => x.id === s).starts_at = t; };
  const ageLock = async (s, who, mins) => {
    await pg.query("update lift_partners set locked_at = locked_at - make_interval(mins => $3) where session_id = $1 and lifter_id = $2", [s, ids[who], mins]);
    const r = store.partners.find((p) => p.session_id === s && p.lifter_id === ids[who]); r.locked_at = new Date(Date.parse(r.locked_at) - mins * 60000).toISOString();
  };
  const addAsk = async (from, to, mins, expiresMins) => {
    const t = at(mins), ex = at(expiresMins);
    const [{ id }] = await rows(pg, `insert into lift_asks (from_id, to_id, gym, date, start_min, starts_at, focus, expires_at)
      values ($1, $2, 'Iron Works', $3, 600, $4, 'Pull', $5) returning id`, [ids[from], ids[to], t.slice(0, 10), t, ex]);
    store.asks.push({ id, from_id: ids[from], to_id: ids[to], gym: "Iron Works", starts_at: t, status: "pending", expires_at: ex, responded_at: null });
    return id;
  };

  // post: the one board session; instant when under 2 hours or a Test Day
  const s1 = (await post(0, postRow(24 * 60))).id;
  await post(0, postRow(30 * 60));                                            // open_exists
  const sNow = (await post(2, postRow(45, { gym: "EoS Fitness · Anaheim", gym_id: "g00ip", gym_key: "id:g00ip" }))).id;
  const sTest = (await post(3, postRow(3 * 24 * 60, { focus: "Test day", partners_wanted: 6 }))).id;
  // join and lock
  await join(s1, 0); await join(s1, 1); await join(s1, 1); await join(s1, 5);
  await join(sTest, 1); await join(sTest, 1);
  await join("00000000-0000-4000-8000-000000000000", 1);
  await lock(s1, 1, 1); await lock(s1, 0, 6); await lock(s1, 0, 1); await lock(s1, 0, 1); await lock(s1, 0, 5);
  await join(s1, 6);                                                          // full
  await join(sNow, 6);                                                        // instant: locked at once
  // busy: no double booking; the host is committed too
  const s2 = (await post(7, postRow(24 * 60 + 30, { gym: "Forge", gym_key: "tx:forge" }))).id;
  await join(s2, 1); await join(s2, 0);
  await busy(1, at(24 * 60 + 60), null); await busy(1, at(24 * 60 + 200), null);
  await join(s2, 6, at(24 * 60 + 31));                                       // moved: the page showed another time
  // edit: a note; a move closes waiting requests; who it's for is frozen once anyone asked
  await join(s2, 5);
  const e = (extra) => ({ ...postRow(24 * 60 + 30, { gym: "Forge", gym_key: "tx:forge" }), starts_at: store.sessions.find((x) => x.id === s2).starts_at, ...extra });
  await edit(s2, 7, e({ note: "chalk" }));
  await edit(s2, 7, e({ open_to: "women" }));
  await edit(s2, 7, e({ gym: "Forge Annex", gym_key: "tx:forge annex", partners_wanted: 2 }));
  await join(s2, 5); await join(s2, 6);
  await edit(s2, 7, e({ gym: "Forge Annex", gym_key: "tx:forge annex", partners_wanted: 1, focus: "Test day" }));
  await lock(s2, 7, 6);
  await edit(s2, 7, e({ gym: "Forge", gym_key: "tx:forge", partners_wanted: 1 }));   // locked_in
  await edit(s2, 7, e({ gym: "Forge Annex", gym_key: "tx:forge annex", partners_wanted: 0 }));   // below_locked
  await edit(s2, 6, e({}));                                                    // not_host
  // drop: withdraw, decline, can't make it (late, would be late, with a reason), the host removes
  const s3 = (await post(5, postRow(26 * 60, { partners_wanted: 3 }))).id;
  await join(s3, 2); await join(s3, 3); await join(s3, 4);
  await drop(s3, 2, 2, null, null); await drop(s3, 2, 2, null, null);
  await drop(s3, 5, 3, "requested", null); await join(s3, 3);
  await drop(s3, 6, 4, null, null); await drop(s3, 4, 6, null, null);
  await lock(s3, 5, 4); await drop(s3, 5, 4, "requested", null);             // changed: she was locked in meanwhile
  await ageLock(s3, 4, 60); await move(s3, 100);
  await drop(s3, 4, 4, "locked", "work", false);                              // would_be_late
  await drop(s3, 4, 4, "locked", "nonsense");                                 // late, the reason dropped
  await join(s3, 4);                                                           // not_again after a late exit
  await move(s3, 26 * 60);
  await join(s3, 2); await lock(s3, 5, 2); await drop(s3, 5, 2, "locked", null);   // removed by the host
  await join(s3, 2);                                                           // not_again
  // L23: a "Not this time" holds for the host's next session; new accounts can't crowd
  await callOff(s3, 5, "host");
  const s4 = (await post(5, postRow(50 * 60, { partners_wanted: 4 }))).id;
  await join(s4, 3);                                                           // not_again (declined on s3 today)
  await join(s4, 8); await join(s4, 9); await join(s4, 10); await join(s4, 2);
  // closing, the sweep, a lock on an expired request
  await move(s4, 59);
  await join(s4, 7); await lock(s4, 5, 8);
  await sweep(9); await sweep(null); await sweep(null);
  // clear offers: 3 asks for a session, posts one of her own at that time and has an ask pending; then gets locked in elsewhere at once
  const t5 = 70 * 60;
  const s5 = (await post(6, postRow(t5, { partners_wanted: 2 }))).id;
  await join(s5, 3);
  await callOff(sTest, 3, "host");
  const own = (await post(3, postRow(t5 + 20))).id;
  await join(own, 7);
  await addAsk(3, 0, t5 + 10, t5 - 120);
  const s6 = (await post(4, postRow(t5 + 15, { focus: "Test day", partners_wanted: 4 }))).id;
  await join(s6, 3);                                                           // instant: clears her request, her post, her ask
  await clear(3, at(t5), null);                                               // nothing left on offer
  // an ask that ran out is swept; call off by the host (told), again; removed by a moderator; started with someone locked
  await addAsk(1, 2, 5 * 24 * 60, -1);
  await sweep(2);
  await callOff(s5, 7, "host"); await callOff(s5, 6, "nope"); await callOff(s5, 6, "host"); await callOff(s5, 6, "host");
  await callOff(s6, null, "removed");
  await callOff(s5, null, "removed");                                          // taken down after it was called off: hidden all the same
  await move(s2, -5); await callOff(s2, 7, "host"); await drop(s2, 6, 6, null, null);
  // a banned requester can't be locked in; a banned host's session is gone; a blocked pair is gone
  const s7 = (await post(1, postRow(80 * 60, { partners_wanted: 3 }))).id;
  await join(s7, 2); await join(s7, 6);
  await pg.query("update lifters set banned_at = now() where id = $1", [ids[2]]); people[ids[2]].banned_at = new Date().toISOString();
  await lock(s7, 1, 2);
  await pg.query("insert into lift_blocks (blocker_id, blocked_id) values ($1, $2)", [ids[1], ids[0]]); store.blocks.push({ blocker_id: ids[1], blocked_id: ids[0] });
  await join(s7, 0);
  await pg.query("update lifters set banned_at = now() where id = $1", [ids[1]]); people[ids[1]].banned_at = new Date().toISOString();
  await join(s7, 7);
  // open_to: a man asks for a women-only session
  const sW = (await post(11, postRow(90 * 60, { open_to: "women", gym: "Wgym", gym_key: "tx:wgym" }))).id;
  await join(sW, 12);
  // too_many: 12 already has 5 live requests elsewhere
  for (const h of [13, 14, 15, 16, 17]) await join((await post(h, postRow((100 + (h - 13) * 3) * 60, { gym: "G" + h, gym_key: "tx:g" + h }))).id, 12);
  const sC = (await post(18, postRow(118 * 60, { gym: "Cgym", gym_key: "tx:cgym" }))).id;
  await join(sC, 12);                                                          // too_many
  // crowded: 6 requests are waiting, settled members all
  for (const w of [13, 14, 15, 16, 17, 19]) await join(sC, w);
  await join(sC, 20);                                                          // crowded (max_pending)
  // a fill closes several requests, in id order on both sides
  await lock(sC, 18, 19);
  // host_busy: 21 hosts sH (one partner locked, one waiting) and is locked into 23's session, which then moves onto sH's hour
  const sH = (await post(21, postRow(130 * 60, { partners_wanted: 2, gym: "Hgym", gym_key: "tx:hgym" }))).id;
  await join(sH, 22); await lock(sH, 21, 22); await join(sH, 24);
  const sX = (await post(23, postRow(140 * 60, { gym: "Xgym", gym_key: "tx:xgym" }))).id;
  await join(sX, 21); await lock(sX, 23, 21);
  await move(sX, 130 * 60 + 30);
  await lock(sH, 21, 24);                                                      // host_busy
  // a null actor is never the host and never "me": on a hosted session, then on a host-less one (C27)
  const sN = (await post(25, postRow(150 * 60, { partners_wanted: 3, gym: "Ngym", gym_key: "tx:ngym" }))).id;
  await join(sN, 26); await join(sN, 20); await lock(sN, 25, 26);
  await lock(sN, null, 20); await edit(sN, null, { ...postRow(150 * 60), starts_at: store.sessions.find((x) => x.id === sN).starts_at, note: "x" });
  await drop(sN, null, 26, null, null); await drop(sN, null, 20, null, null); await callOff(sN, null, "host");
  await pg.query("update lift_sessions set host_id = null where id = $1", [sN]); store.sessions.find((x) => x.id === sN).host_id = null;
  await lock(sN, null, 20); await lock(sN, 25, 20); await edit(sN, null, { ...postRow(150 * 60), starts_at: store.sessions.find((x) => x.id === sN).starts_at });
  await drop(sN, null, 26, null, null); await drop(sN, null, 20, null, null); await drop(sN, 25, 20, null, null);
  await callOff(sN, null, "host"); await callOff(sN, 25, "host");
  await join(sN, 7);                                                           // gone
  await drop(sN, 26, 26, "locked", "travel");                                  // her own row is still hers to leave
  // release (LK3): a member who hosts (someone locked in), is locked into a board session and a private one, has a
  // request waiting and asks both ways, is banned; then a member with nothing at all. UPDATE … RETURNING has no order in
  // SQL, so the two lists are compared sorted (nothing reads their order)
  const byKey = (x) => `${x.kind}:${x.session_id ?? x.ask_id}`;
  const release = async (who) => {
    step++;
    const a = await sql("lift_release", [ids[who], R]), b = liftRelease(store, ids[who], R, Date.now());
    const sorted = (l) => norm(l).slice().sort((x, y) => (byKey(x) < byKey(y) ? -1 : byKey(x) > byKey(y) ? 1 : 0));
    same(sorted(b), sorted(a), `step ${step} lift_release`);
    for (const x of a) seen.add("release:" + x.kind);
    await compareRows(`after step ${step} lift_release`);
    return a;
  };
  await join(sW, 4); await lock(sW, 11, 4);                                   // 11's own board session, with her locked in
  const sB = (await post(27, postRow(210 * 60 + 100, { gym: "Bgym", gym_key: "tx:bgym" }))).id;
  await join(sB, 11); await lock(sB, 27, 11);
  const sQ = (await post(28, postRow(240 * 60, { gym: "Qgym", gym_key: "tx:qgym" }))).id;
  await join(sQ, 11);
  const [{ id: sP }] = await rows(pg, `insert into lift_sessions (host_id, level, gym, gym_key, date, start_min, tz, starts_at, focus, partners_wanted, visibility, instant, origin)
    values ($1, 'intermediate', 'Pgym', 'tx:pgym', $2, 600, 'UTC', $3, 'Pull', 1, 'private', false, 'ask') returning id`, [ids[29], at(260 * 60).slice(0, 10), at(260 * 60)]);
  const [pRow] = await rows(pg, "select * from lift_sessions where id = $1", [sP]);
  store.sessions.push(Object.fromEntries(S_COLS.map((c) => [c, pRow[c] instanceof Date ? pRow[c].toISOString() : pRow[c] ?? null])));
  store.sessions.at(-1).date = at(260 * 60).slice(0, 10);
  await pg.query("insert into lift_partners (session_id, lifter_id, status, requested_at, locked_at) values ($1, $2, 'locked', now(), now())", [sP, ids[11]]);
  const [lp] = await rows(pg, "select * from lift_partners where session_id = $1", [sP]);
  store.partners.push(Object.fromEntries(P_COLS.map((c) => [c, lp[c] instanceof Date ? lp[c].toISOString() : lp[c] ?? null])));
  await addAsk(11, 18, 300 * 60, 280 * 60); await addAsk(19, 11, 310 * 60, 290 * 60);
  await pg.query("update lifters set banned_at = now() where id = $1", [ids[11]]); people[ids[11]].banned_at = new Date().toISOString();
  const rel = await release(11);
  assert.deepEqual(rel.map((x) => x.kind).sort(), ["ask", "ask", "partner", "partner", "partner", "session"], "everything ahead of them");
  assert.equal(store.sessions.find((x) => x.id === sP).cancel_code, "empty", "the private session ends with its only partner");
  assert.deepEqual(await release(11), [], "twice: nothing left");
  assert.deepEqual((await release(20)).map((x) => [x.kind, x.host_id]), [["partner", null]], "a request on a host-less session ends too (C27)");
  assert.ok(step >= 130, `${step} steps`);
  const want = ["id", "open_exists", "ok", "host", "gone", "not_host", "no_request", "full", "busy", "moved", "frozen", "locked_in", "below_locked",
    "changed", "would_be_late", "not_again", "crowded", "closing", "expired", "bad", "started", "cleared:request", "cleared:session", "cleared:ask",
    "open_to", "too_many", "host_busy", "release:session", "release:partner", "release:ask"];
  assert.deepEqual(want.filter((c) => !seen.has(c)), [], "every code was provoked through both");
});

await test("LS7.3#5 parity (LK7): lift_ask and lift_ask_answer and their js/lockin.js twins give the same answers and leave the same rows (every code, Another time, the strangers' cap, a new account)", async () => {
  const pg = await fresh(); await pg.exec(schema);
  const R = lockRules();
  const ids = [], people = {};
  // 0-9 settled; 10 is 3 hours old; 11 never finished setup
  for (let i = 0; i < 12; i++) {
    const [{ id }] = await rows(pg, "insert into auth.users (id) values (gen_random_uuid()) returning id");
    await pg.query("insert into lifters (id, email, display_name, level, created_at, onboarded_at) values ($1, $2, $3, 'intermediate', now() - $4::interval, $5)",
      [id, `${i}@x.test`, `P${i}`, i === 10 ? "3 hours" : "30 days", i === 11 ? null : new Date().toISOString()]);
    ids.push(id);
  }
  const reload = async () => { for (const l of await rows(pg, "select id, display_name, level, sex, banned_at, asks_from, created_at, onboarded_at from lifters")) people[l.id] = { ...l, created_at: l.created_at.toISOString(), onboarded_at: l.onboarded_at?.toISOString() ?? null, banned_at: l.banned_at?.toISOString() ?? null }; };
  await reload();
  let nextId = null;
  const store = { sessions: [], partners: [], asks: [], blocks: [], presence: [], connections: [], lifter: (id) => people[id] ?? null, newId: () => nextId };
  const norm = (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? { t: Date.parse(x) } : x));
  const same = (a, b, at) => {
    if (a && b && typeof a === "object" && typeof b === "object") {
      if ("t" in a && "t" in b) return assert.ok(Math.abs(a.t - b.t) < 3000, `${at}: ${a.t} vs ${b.t}`);
      assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), at);
      for (const k of Object.keys(a)) same(a[k], b[k], at + "." + k);
      return;
    }
    assert.deepEqual(a, b, at);
  };
  const A_COLS = ["id", "from_id", "to_id", "gym", "gym_id", "gym_key", "start_min", "tz", "starts_at", "focus", "status", "decline_code", "session_id", "expires_at", "responded_at"];
  const S_COLS = ["id", "host_id", "level", "gym", "gym_id", "gym_key", "start_min", "tz", "starts_at", "focus", "partners_wanted", "open_to", "status", "cancel_code", "visibility", "instant", "origin", "origin_id"];
  const P_COLS = ["session_id", "lifter_id", "status", "locked_at", "ended_at", "end_code"];
  const pick = (r, cols) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));
  const pgTable = async (t, cols, key) => (await rows(pg, `select to_jsonb(x) as j from ${t} x order by ${key}`)).map((r) => norm(pick(r.j, cols)));
  const jsTable = (arr, cols, key) => arr.slice().sort((a, b) => { for (const k of key) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; }).map((r) => norm(pick(r, cols)));
  const sql = async (name, args) => (await rows(pg, `select ${name}(${args.map((_a, i) => `$${i + 1}`).join(", ")}) as r`,
    args.map((a) => (a && typeof a === "object" ? JSON.stringify(a) : a))))[0].r;
  const seen = new Set();
  let step = 0;
  const both = async (name, sqlArgs, twin) => {
    step++;
    const a = await sql(name, sqlArgs);
    nextId = name === "lift_ask_answer" ? a.session_id ?? null : a.id ?? null;
    same(norm(twin(Date.now())), norm(a), `step ${step} ${name}`);
    seen.add(name + ":" + a.code);
    for (const c of a.cleared ?? []) seen.add("cleared:" + c.kind);
    same(jsTable(store.asks, A_COLS, ["id"]), await pgTable("lift_asks", A_COLS, "id"), `after step ${step} asks`);
    same(jsTable(store.sessions, S_COLS, ["id"]), await pgTable("lift_sessions", S_COLS, "id"), `after step ${step} sessions`);
    same(jsTable(store.partners, P_COLS, ["session_id", "lifter_id"]), await pgTable("lift_partners", P_COLS, "session_id, lifter_id"), `after step ${step} partners`);
    return a;
  };
  const at = (mins) => new Date(Date.now() + mins * 60000).toISOString();
  const row = (mins, extra = {}) => { const t = at(mins); return { gym: "EoS Fitness · Anaheim", gym_id: "g00ip", gym_key: "id:g00ip", date: t.slice(0, 10), start_min: 600, tz: "UTC", starts_at: t, focus: "Pull", ...extra }; };
  const ask = (from, to, r) => both("lift_ask", [ids[from], ids[to], r, R], (n) => liftAsk(store, ids[from], ids[to], r, R, n));
  const answer = (id, actor, act, code = null) => both("lift_ask_answer", [id, actor == null ? null : ids[actor], act, R, code], (n) => liftAskAnswer(store, id, actor == null ? null : ids[actor], act, R, n, code));
  const post = async (host, mins) => {
    const t = at(mins);
    const a = await sql("lift_post", [ids[host], { level: "intermediate", gym: "Forge", gym_id: null, gym_key: "tx:forge", date: t.slice(0, 10), start_min: 600, tz: "UTC", starts_at: t, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" }, R]);
    nextId = a.id;
    liftPost(store, ids[host], { level: "intermediate", gym: "Forge", gym_id: null, gym_key: "tx:forge", date: t.slice(0, 10), start_min: 600, tz: "UTC", starts_at: t, focus: "Legs", partners_wanted: 1, note: "", open_to: "everyone" }, R, Date.now());
    return a.id;
  };
  const connect = async (a, b) => {
    await pg.query("insert into lift_connections (requester_id, addressee_id, status) values ($1, $2, 'accepted')", [ids[a], ids[b]]);
    store.connections.push({ requester_id: ids[a], addressee_id: ids[b], status: "accepted" });
  };

  await ask(0, 0, row(600));                                   // self
  await ask(0, 1, row(60));                                    // too_soon
  await ask(0, 1, row(15 * 24 * 60));                          // too_far
  await ask(10, 1, row(600)); await ask(11, 1, row(600));      // too_new (3 hours old; no setup)
  const a1 = (await ask(0, 1, row(600))).id;                   // ok
  await ask(0, 1, row(700)); await ask(1, 0, row(700));        // pending (mine, theirs)
  await answer(a1, 2, "accept"); await answer(a1, 0, "accept"); await answer(a1, 1, "nope"); await answer(a1, null, "decline");
  // b hosts an unlocked post at that hour: a yes takes it down; a yes again is the same session
  const own = await post(1, 600 + 20);
  await answer(a1, 1, "accept"); await answer(a1, 1, "accept"); await answer(a1, 0, "withdraw");   // ok, again, gone
  assert.equal(store.sessions.find((x) => x.id === own).cancel_code, "busy", "her own post came down");
  // Another time, twice, then a plain no: only the plain no cools off
  const a2 = (await ask(2, 3, row(900))).id;
  await answer(a2, 3, "decline", "another_time");
  const a3 = (await ask(3, 2, row(960))).id;
  await answer(a3, 2, "decline", "another_time");
  const a4 = (await ask(2, 3, row(1020))).id;
  await answer(a4, 3, "decline"); await answer(a4, 3, "decline");
  await ask(2, 3, row(1080));                                  // cooling
  await ask(3, 2, row(1080));                                  // the other way: ok
  // withdraw; expiry on touch; busy and they_busy
  const a5 = (await ask(4, 5, row(1200))).id;
  await answer(a5, 4, "withdraw"); await answer(a5, 4, "withdraw");
  const a6 = (await ask(4, 5, row(1300))).id;
  await pg.query("update lift_asks set expires_at = now() - interval '1 minute' where id = $1", [a6]);
  store.asks.find((x) => x.id === a6).expires_at = new Date(Date.now() - 60000).toISOString();
  await answer(a6, 5, "accept");                               // expired
  const a7 = (await ask(4, 5, row(600 + 30))).id;
  await answer(a7, 5, "accept");                               // ok: neither is busy then
  const a8 = (await ask(6, 0, row(600 + 10))).id;              // 0 is locked in with 1 then
  await answer(a8, 0, "accept");                               // busy
  const a9 = (await ask(0, 5, row(3000))).id;
  await pg.query("update lifters set banned_at = now() where id = $1", [ids[0]]); await reload();
  await answer(a9, 5, "accept");                               // they_busy (the asker is banned)
  await pg.query("update lifters set banned_at = null where id = $1", [ids[0]]); await reload();
  // closed: nobody; partners only; a block; the strangers' cap (a partner still gets through); too_many
  await pg.query("update lifters set asks_from = 'nobody' where id = $1", [ids[7]]); await reload();
  await ask(6, 7, row(2000));
  await pg.query("update lifters set asks_from = 'connections' where id = $1", [ids[7]]); await reload();
  await ask(6, 7, row(2000));
  await connect(7, 6); await ask(6, 7, row(2000));
  await pg.query("update lifters set asks_from = 'everyone' where id = $1", [ids[7]]); await reload();
  await pg.query("insert into lift_blocks (blocker_id, blocked_id) values ($1, $2)", [ids[9], ids[8]]); store.blocks.push({ blocker_id: ids[9], blocked_id: ids[8] });
  await ask(8, 9, row(2100));
  await ask(2, 7, row(2200)); await ask(3, 7, row(2300));      // two strangers wait (6 is her partner)
  await ask(4, 7, row(2400));                                  // closed: the third stranger
  for (const k of [1, 3, 5, 9, 0]) await ask(8, k, row(4000 + k * 100));
  await ask(8, 7, row(4500));                                  // 8: four waiting (9 blocked him); 7 is full of strangers → closed
  await ask(8, 2, row(4600));                                  // fifth waiting
  await ask(8, 6, row(4700));                                  // too_many
  const want = ["self", "too_soon", "too_far", "too_new", "ok", "pending", "cooling", "closed", "too_many"].map((c) => "lift_ask:" + c)
    .concat(["ok", "not_yours", "bad", "gone", "expired", "busy", "they_busy"].map((c) => "lift_ask_answer:" + c), ["cleared:session"]);
  assert.deepEqual(want.filter((c) => !seen.has(c)), [], "every code was provoked through both");
});

await test("LS7.3#5 parity (LK4): lift_checkin and lift_late and their js/lockin.js twins give the same answers and leave the same rows", async () => {
  const pg = await fresh(); await pg.exec(schema);
  const R = lockRules();
  const ids = [], people = {};
  for (let i = 0; i < 6; i++) {
    const [{ id }] = await rows(pg, "insert into auth.users (id) values (gen_random_uuid()) returning id");
    await pg.query("insert into lifters (id, email, display_name, level, created_at, onboarded_at) values ($1, $2, $3, 'intermediate', now() - interval '30 days', now())", [id, `${i}@x.test`, `P${i}`]);
    ids.push(id);
  }
  for (const l of await rows(pg, "select id, display_name, level, sex, banned_at, asks_from, created_at, onboarded_at from lifters")) {
    people[l.id] = { ...l, created_at: l.created_at.toISOString(), onboarded_at: l.onboarded_at?.toISOString() ?? null };
  }
  let nextId = null;
  const store = { sessions: [], partners: [], asks: [], blocks: [], presence: [], checkins: [], late: [], lifter: (id) => people[id] ?? null, newId: () => nextId };
  const norm = (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? { t: Date.parse(x) } : x));
  const same = (a, b, at) => {
    if (a && b && typeof a === "object" && typeof b === "object") {
      if ("t" in a && "t" in b) return assert.ok(Math.abs(a.t - b.t) < 3000, `${at}: ${a.t} vs ${b.t}`);
      assert.deepEqual(Object.keys(a).sort(), Object.keys(b).sort(), at);
      for (const k of Object.keys(a)) same(a[k], b[k], at + "." + k);
      return;
    }
    assert.deepEqual(a, b, at);
  };
  const C_COLS = ["session_id", "lifter_id", "at", "near"], L_COLS = ["session_id", "lifter_id", "minutes", "sent", "at"];
  const pick = (r, cols) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));
  const pgTable = async (t, cols) => (await rows(pg, `select to_jsonb(x) as j from ${t} x order by session_id, lifter_id`)).map((r) => norm(pick(r.j, cols)));
  const jsTable = (arr, cols) => arr.slice().sort((a, b) => (a.session_id + a.lifter_id < b.session_id + b.lifter_id ? -1 : 1)).map((r) => norm(pick(r, cols)));
  const sql = async (name, args) => (await rows(pg, `select ${name}(${args.map((_a, i) => `$${i + 1}`).join(", ")}) as r`,
    args.map((a) => (a && typeof a === "object" ? JSON.stringify(a) : a))))[0].r;
  const seen = new Set();
  let step = 0;
  const both = async (name, sqlArgs, twin) => {
    step++;
    const a = await sql(name, sqlArgs);
    if (name === "lift_post" && a && a.id) nextId = a.id;
    same(norm(twin(Date.now())), norm(a), `step ${step} ${name}`);
    seen.add(name + ":" + a.code);
    same(jsTable(store.checkins, C_COLS), await pgTable("session_checkins", C_COLS), `after step ${step} checkins`);
    same(jsTable(store.late, L_COLS), await pgTable("session_late", L_COLS), `after step ${step} late`);
    return a;
  };
  const at = (mins) => new Date(Date.now() + mins * 60000).toISOString();
  const postRow = (mins, extra = {}) => { const t = at(mins); return { level: "intermediate", gym: "Iron Works", gym_id: null, gym_key: "tx:iron works", date: t.slice(0, 10), start_min: 600, tz: "UTC", starts_at: t, focus: "Legs", partners_wanted: 2, note: "", open_to: "everyone", ...extra }; };
  const post = (host, row) => both("lift_post", [ids[host], row, R], (n) => liftPost(store, ids[host], row, R, n));
  const join = (sid, who) => both("lift_join", [sid, ids[who], R, null], (n) => liftJoin(store, sid, ids[who], R, null, n));
  const lock = (sid, host, who) => both("lift_lock", [sid, ids[host], ids[who], R], (n) => liftLock(store, sid, ids[host], ids[who], R, n));
  const checkin = (sid, who, near = null) => both("lift_checkin", [sid, who == null ? null : ids[who], near, R], (n) => liftCheckin(store, sid, who == null ? null : ids[who], near, R, n));
  const late = (sid, who, m) => both("lift_late", [sid, ids[who], m, R], (n) => liftLate(store, sid, ids[who], m, R, n));
  const move = async (sid, mins) => { const t = at(mins); await pg.query("update lift_sessions set starts_at = $2 where id = $1", [sid, t]); store.sessions.find((x) => x.id === sid).starts_at = t; };

  const s = (await post(0, postRow(24 * 60))).id;
  await join(s, 1); await join(s, 2); await lock(s, 0, 1);
  await checkin(s, 0);                                     // early
  await late(s, 1, 5);                                     // early (a day out)
  await move(s, 100);
  await late(s, 1, 7);                                     // bad
  await late(s, 2, 5);                                     // not_in: only waiting
  await checkin(s, 2); await checkin(s, 3); await checkin(s, null);   // not_in
  await late(s, 1, 5); await late(s, 1, 10); await late(s, 1, 15); await late(s, 1, 15);   // ok x3, enough
  await move(s, 20);
  await late(s, 0, 10);                                    // the host is committed too
  await checkin(s, 1, true); await checkin(s, 1);          // ok, again
  await late(s, 1, 5);                                     // here
  await checkin(s, 0);                                     // everyone
  await move(s, -31);
  await checkin(s, 0); await late(s, 0, 5);                // closed
  const t = (await post(4, postRow(25 * 60, { gym: "Forge", gym_key: "tx:forge", partners_wanted: 1 }))).id;
  await join(t, 5); await lock(t, 4, 5);
  await pg.query("update lift_sessions set status = 'cancelled', cancel_code = 'host' where id = $1", [t]);
  Object.assign(store.sessions.find((x) => x.id === t), { status: "cancelled", cancel_code: "host" });
  await checkin(t, 5); await late(t, 5, 5);                // gone
  await checkin("00000000-0000-4000-8000-000000000000", 5); // gone
  const want = ["early", "bad", "not_in", "ok", "enough", "here", "closed", "gone"];
  for (const c of want) assert.ok([...seen].some((x) => x.endsWith(":" + c)), `provoked ${c}`);
  assert.ok(seen.has("lift_checkin:early") && seen.has("lift_late:early") && seen.has("lift_checkin:closed") && seen.has("lift_late:closed"));
});

await test("GC-Q1 (part C) scan#127 lift_messages gains session_id, quick (checked) and the lift_messages_sent and lift_messages_received indexes (both inbox directions planned on an index), on a fresh and an older database", async () => {
  const old = await fresh();
  await old.exec(`create table lifters (id uuid primary key references auth.users (id) on delete cascade, email text not null, display_name text not null);
    create table lift_messages (id uuid primary key default gen_random_uuid(), sender_id uuid not null references lifters (id) on delete cascade,
      recipient_id uuid not null references lifters (id) on delete cascade, body text not null check (length(body) between 1 and 500), read_at timestamptz,
      created_at timestamptz not null default now(), check (sender_id <> recipient_id));`);
  await old.exec(schema); await old.exec(schema);
  for (const pg of [db, old]) {
    const cols = (await rows(pg, "select column_name from information_schema.columns where table_name = 'lift_messages'")).map((r) => r.column_name);
    assert.ok(cols.includes("session_id") && cols.includes("quick"), cols.join());
    const ix = (await rows(pg, "select indexdef from pg_indexes where tablename = 'lift_messages' and indexname = 'lift_messages_sent'"))[0];
    assert.match(ix.indexdef, /\(sender_id, recipient_id, created_at DESC\)/);
    const rx = (await rows(pg, "select indexdef from pg_indexes where tablename = 'lift_messages' and indexname = 'lift_messages_received'"))[0];
    assert.match(rx.indexdef, /\(recipient_id, created_at DESC\)/);
    // both directions of the inbox read use an index, not a scan of the table (the planner is told seq scans cost too much,
    // so the answer names the cheapest index rather than depending on how many rows the test table holds)
    await pg.exec("set enable_seqscan = off");
    const plan = async (sql) => (await rows(pg, "explain " + sql)).map((r) => Object.values(r)[0]).join("\n");
    const me = "00000000-0000-4000-8000-0000000000aa";
    assert.match(await plan(`select * from lift_messages where recipient_id = '${me}' order by created_at desc limit 300`), /lift_messages_received/);
    assert.match(await plan(`select * from lift_messages where sender_id = '${me}' order by created_at desc limit 300`), /lift_messages_sent/);
    await pg.exec("reset enable_seqscan");
    const a = await member(pg), b = await member(pg);
    await pg.query("insert into lift_messages (sender_id, recipient_id, body, quick) values ($1, $2, 'On my way.', 'on_way')", [a, b]);
    assert.ok(await refused(pg, "insert into lift_messages (sender_id, recipient_id, body, quick) values ($1, $2, 'x', 'Call me!')", [a, b]), "a quick id outside ^[a-z_]{2,24}$");
  }
});

await test("GC-Q3 lift_block: the S26 case (twice, then self): rows end blocked and never late, asks withdrawn, the connection ends, a private session is off; again; self. GC-Q5 the twin gives the same answers and rows", async () => {
  const pg = await fresh(); await pg.exec(schema);
  const ids = [];
  for (let i = 0; i < 4; i++) ids.push(await member(pg));
  const [A, B, C, D] = ids;
  const people = Object.fromEntries(ids.map((id) => [id, { display_name: "Member", level: null, sex: null, banned_at: null }]));
  const store = { sessions: [], partners: [], asks: [], blocks: [], presence: [], connections: [], lifter: (id) => people[id] ?? null, newId: () => null };
  const norm = (v) => JSON.parse(JSON.stringify(v), (k, x) => (typeof x === "string" && /^\d{4}-\d\d-\d\dT/.test(x) ? { t: Math.round(Date.parse(x) / 5000) } : x));
  const put = async (table, row) => {
    const cols = Object.keys(row);
    await pg.query(`insert into ${table} (${cols.join(", ")}) values (${cols.map((_c, i) => `$${i + 1}`).join(", ")})`, cols.map((c) => row[c]));
    const arr = { lift_sessions: store.sessions, lift_partners: store.partners, lift_asks: store.asks, lift_connections: store.connections }[table];
    arr.push({ ...row });
  };
  const at = (mins) => new Date(Date.now() + mins * 60000).toISOString();
  const sess = (id, host, mins, vis = "board") => put("lift_sessions", { id, host_id: host, level: "intermediate", gym: "Forge", gym_key: "tx:forge", date: at(mins).slice(0, 10), start_min: 600, tz: "UTC",
    starts_at: at(mins), focus: "Legs", partners_wanted: 2, note: "", open_to: "everyone", status: "open", visibility: vis, instant: false, cancel_code: null, updated_at: at(-60) });
  const row = (sid, who, status) => put("lift_partners", { session_id: sid, lifter_id: who, status, joined_at: at(-60), requested_at: at(-60), locked_at: status === "locked" ? at(-50) : null, late_cancel: false });
  const S1 = "11111111-0000-4000-8000-000000000001", S2 = "11111111-0000-4000-8000-000000000002", S3 = "11111111-0000-4000-8000-000000000003", S4 = "11111111-0000-4000-8000-000000000004";
  await sess(S1, A, 180); await row(S1, B, "locked"); await row(S1, C, "locked");   // B locked into A's session 3 h ahead; C stays
  await sess(S2, A, 2880, "private"); await row(S2, B, "locked");                  // a private one: off with B gone
  await sess(S3, B, 600); await row(S3, A, "requested");                           // my own request to theirs
  await sess(S4, A, -30); await row(S4, B, "locked");                              // already started: untouched
  await put("lift_asks", { id: "22222222-0000-4000-8000-000000000001", from_id: B, to_id: A, gym: "Forge", gym_key: "tx:forge", date: at(3000).slice(0, 10), start_min: 600, tz: "UTC", starts_at: at(3000), focus: "Pull", status: "pending", expires_at: at(1440) });
  await put("lift_asks", { id: "22222222-0000-4000-8000-000000000002", from_id: C, to_id: D, gym: "Forge", gym_key: "tx:forge", date: at(3000).slice(0, 10), start_min: 600, tz: "UTC", starts_at: at(3000), focus: "Pull", status: "pending", expires_at: at(1440) });
  await put("lift_connections", { requester_id: A, addressee_id: B, status: "accepted" });
  await put("lift_connections", { requester_id: C, addressee_id: A, status: "pending" });
  const S_COLS = ["id", "status", "cancel_code", "cancelled_at"], P_COLS = ["session_id", "lifter_id", "status", "ended_at", "ended_by", "end_code", "late_cancel"];
  const A_COLS = ["id", "status", "responded_at"], C_COLS = ["requester_id", "addressee_id", "status", "ended_at"], B_COLS = ["blocker_id", "blocked_id"];
  const pick = (r, cols) => Object.fromEntries(cols.map((c) => [c, r[c] ?? null]));
  const pgT = async (t, cols, key) => (await rows(pg, `select to_jsonb(x) as j from ${t} x order by ${key}`)).map((r) => norm(pick(r.j, cols)));
  const jsT = (arr, cols, key) => arr.slice().sort((a, b) => { for (const k of key) { if (a[k] < b[k]) return -1; if (a[k] > b[k]) return 1; } return 0; }).map((r) => norm(pick(r, cols)));
  const compare = async (at0) => {
    assert.deepEqual(jsT(store.sessions, S_COLS, ["id"]), await pgT("lift_sessions", S_COLS, "id"), at0 + " sessions");
    assert.deepEqual(jsT(store.partners, P_COLS, ["session_id", "lifter_id"]), await pgT("lift_partners", P_COLS, "session_id, lifter_id"), at0 + " partners");
    assert.deepEqual(jsT(store.asks, A_COLS, ["id"]), await pgT("lift_asks", A_COLS, "id"), at0 + " asks");
    assert.deepEqual(jsT(store.connections, C_COLS, ["requester_id", "addressee_id"]), await pgT("lift_connections", C_COLS, "requester_id, addressee_id"), at0 + " connections");
    assert.deepEqual(jsT(store.blocks, B_COLS, ["blocker_id", "blocked_id"]), await pgT("lift_blocks", B_COLS, "blocker_id, blocked_id"), at0 + " blocks");
  };
  const both = async (a, b) => {
    const r = (await rows(pg, "select lift_block($1, $2) as r", [a, b]))[0].r;
    assert.deepEqual(norm(liftBlock(store, a, b, Date.now())), norm(r), "answers");
    await compare(`block ${a === A ? "A" : "?"}`);
    return r;
  };
  const r = await both(A, B);
  assert.equal(r.code, "ok"); assert.equal(r.again, false);
  assert.deepEqual(r.asks, ["22222222-0000-4000-8000-000000000001"]);
  assert.deepEqual(r.released.map((x) => [x.session_id, x.lifter_id, x.was_locked]).sort(), [[S1, B, true], [S2, B, true], [S3, A, false]].sort());
  const p = (sid, who) => store.partners.find((x) => x.session_id === sid && x.lifter_id === who);
  assert.deepEqual([p(S1, B).status, p(S1, B).end_code, p(S1, B).late_cancel], ["cancelled", "blocked", false]);
  assert.deepEqual([p(S3, A).status, p(S3, A).end_code], ["expired", "blocked"]);
  assert.equal(p(S1, C).status, "locked"); assert.equal(p(S4, B).status, "locked", "a started session is left alone");
  assert.deepEqual(store.sessions.filter((x) => x.status === "cancelled").map((x) => [x.id, x.cancel_code]), [[S2, "empty"]]);
  assert.deepEqual(store.connections.map((c) => c.status), ["ended", "pending"], "A-B ends; C's request to A is another pair");
  assert.equal(store.asks.find((x) => x.from_id === C).status, "pending");
  const again = await both(A, B);
  assert.deepEqual([again.again, again.released, again.asks], [true, [], []]);
  await both(D, C);   // a pending connection between them would be withdrawn; their ask is
  assert.equal(store.asks.find((x) => x.from_id === C).status, "withdrawn");
  const self = (await rows(pg, "select lift_block($1, $1) as r", [A]))[0].r;
  assert.deepEqual(self, { code: "self" }); assert.deepEqual(liftBlock(store, A, A, Date.now()), { code: "self" });
  assert.equal((await rows(pg, "select lift_blocked($1, $2) as x", [B, A]))[0].x, true, "either way");
});

await test("GC-Q4 lift_blocks has RLS and no grants for the API roles; anon and authenticated can't run lift_block", async () => {
  const [{ rls }] = await rows(db, "select relrowsecurity as rls from pg_class where relname = 'lift_blocks'");
  assert.equal(rls, true);
  for (const role of ["anon", "authenticated"]) {
    for (const priv of ["select", "insert", "update", "delete"]) assert.equal((await rows(db, `select has_table_privilege('${role}', 'lift_blocks', '${priv}') as ok`))[0].ok, false, `${role} ${priv}`);
    assert.equal((await rows(db, `select has_function_privilege('${role}', 'lift_block(uuid, uuid)', 'execute') as ok`))[0].ok, false);
  }
});


await test("LK8 lift_purge: running-late notes and presence rows older than 30 days go, newer ones stay; again purges nothing; the twin answers the same and leaves the same rows. The alerts index is partial", async () => {
  const pg = await fresh(); await pg.exec(schema);
  const [A, B, C] = [await member(pg), await member(pg), await member(pg)];
  const at = (days) => new Date(Date.now() - days * 864e5).toISOString();
  const S = "33333333-0000-4000-8000-000000000001";
  await pg.query("insert into lift_sessions (id, host_id, level, gym, gym_key, date, start_min, tz, starts_at, focus, partners_wanted) values ($1, $2, 'beginner', 'Forge', 'tx:forge', $3, 600, 'UTC', $4, 'Legs', 2)", [S, A, at(40).slice(0, 10), at(40)]);
  const store = { sessions: [], partners: [], asks: [], blocks: [], presence: [], checkins: [], late: [], lifter: () => null, newId: () => null };
  for (const [who, days] of [[B, 31], [C, 29]]) {
    await pg.query("insert into session_late (session_id, lifter_id, minutes, sent, at) values ($1, $2, 5, 1, $3)", [S, who, at(days)]);
    store.late.push({ session_id: S, lifter_id: who, minutes: 5, sent: 1, at: at(days) });
  }
  for (const [who, days] of [[A, 45], [B, 2]]) {
    await pg.query("insert into lifter_presence (lifter_id, seen_at) values ($1, $2)", [who, at(days)]);
    store.presence.push({ lifter_id: who, seen_at: at(days) });
  }
  const [{ r }] = await rows(pg, "select lift_purge('{}'::jsonb) as r");
  assert.deepEqual(r, { late: 1, presence: 1 });
  assert.deepEqual(liftPurge(store, Date.now()), r, "the twin answers the same");
  assert.deepEqual((await rows(pg, "select lifter_id from session_late")).map((x) => x.lifter_id), store.late.map((x) => x.lifter_id));
  assert.deepEqual((await rows(pg, "select lifter_id from lifter_presence")).map((x) => x.lifter_id), store.presence.map((x) => x.lifter_id));
  assert.deepEqual((await rows(pg, "select lift_purge('{}'::jsonb) as r"))[0].r, { late: 0, presence: 0 });
  const [{ def }] = await rows(pg, "select indexdef as def from pg_indexes where indexname = 'lifters_home_gym'");
  assert.match(def, /WHERE \(alerts_on AND \(home_gym_key <> ''::text\)\)/);
  assert.match(schema, /cron\.schedule\('spotme-reminders', '\*\/10 \* \* \* \*'/, "the cron runs every 10 minutes (C16)");
});

await test("MOOD lifters.mood: under 30 characters counted as code points (29 emoji fit), one line; null clears; re-runnable", async () => {
  const pg = await fresh(); await pg.exec(schema); await pg.exec(schema);
  const id = await member(pg);
  const set = (v) => pg.query("update lifters set mood = $1, mood_at = now() where id = $2", [v, id]);
  await set("a".repeat(29)); await set("😀".repeat(29)); await set(null);
  assert.ok(await refused(pg, "update lifters set mood = $1 where id = $2", ["a".repeat(30), id]), "30 refused");
  assert.ok(await refused(pg, "update lifters set mood = $1 where id = $2", ["", id]), "empty refused (null clears)");
  assert.ok(await refused(pg, "update lifters set mood = $1 where id = $2", ["two\nlines", id]), "a line break refused");
  const [{ n }] = await rows(pg, "select count(*)::int as n from information_schema.columns where table_name = 'lifters' and column_name in ('mood', 'mood_at')");
  assert.equal(n, 2);
});

await test("PHOTO lift_photos: a listed gym id, a status of three, the stamp's length; photo reports; RLS on; re-runnable", async () => {
  const pg = await fresh(); await pg.exec(schema); await pg.exec(schema);
  const id = await member(pg);
  const add = (o = {}) => pg.query("insert into lift_photos (lifter_id, gym_id, place, stamp, path, status) values ($1, $2, $3, $4, $5, $6)",
    [id, o.gym ?? "g0abc", "Chuze · Fullerton", o.stamp ?? "Chuze · Fullerton · 12/15/2026 · 6:37 AM", `${id}/x.jpg`, o.status ?? "pending"]);
  await add(); await add({ status: "live" }); await add({ status: "refused" });
  assert.ok(await refused(pg, "insert into lift_photos (lifter_id, gym_id, place, stamp, path) values ($1, 's0001', 'a', 'b', 'c')", [id]), "a sample gym id refused");
  assert.ok(await refused(pg, "insert into lift_photos (lifter_id, gym_id, place, stamp, path, status) values ($1, 'g0abc', 'a', 'b', 'c', 'shown')", [id]), "an unknown status refused");
  assert.ok(await refused(pg, "insert into lift_photos (lifter_id, gym_id, place, stamp, path) values ($1, 'g0abc', 'a', $2, 'c')", [id, "x".repeat(121)]), "a long stamp refused");
  const [{ rls }] = await rows(pg, "select relrowsecurity as rls from pg_class where relname = 'lift_photos'");
  assert.equal(rls, true);
  const [{ pid }] = await rows(pg, "select id as pid from lift_photos limit 1");
  await pg.query("insert into lift_reports (reporter_id, subject_type, subject_id, reason) values ($1, 'photo', $2, 'Something else')", [id, pid]);
  await pg.query("delete from lifters where id = $1", [id]);
  const [{ n }] = await rows(pg, "select count(*)::int as n from lift_photos");
  assert.equal(n, 0, "a member's photos go with them");
});

console.log(`sql: ${passed} checks passed`);
