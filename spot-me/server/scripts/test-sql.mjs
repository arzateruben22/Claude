// Spot Me SQL checks: server/schema.sql on a real (in-process) Postgres, PGlite. The function tests use a mock
// database; these prove the file itself: it runs twice, it upgrades an older database, and its rules hold.
//
//   npm test        (or: node server/scripts/test-sql.mjs)
//
// PGlite is a dev dependency (never shipped). Without it the checks are skipped, not failed.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { presencePulse } from "../../js/lockin.js";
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

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

const db = await fresh();
await test("LS7.3#1 schema.sql runs twice on an empty database", async () => {
  await db.exec(schema);
  await db.exec(schema);
  const t = (await rows(db, "select count(*)::int as n from pg_tables where schemaname = 'public'"))[0].n;
  assert.equal(t, 15);
});

await test("LS7.3#4 privileges and RLS: every table has row level security; the API roles can't run the lift_ functions", async () => {
  const off = await rows(db, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  assert.deepEqual(off, [], "tables without RLS");
  const pol = await rows(db, "select tablename, policyname from pg_policies where schemaname = 'public'");
  assert.deepEqual(pol.map((p) => `${p.tablename}:${p.policyname}`), ["lifters:own profile"], "the only browser policy: a member reads their own row");
  for (const fn of ["lift_post(uuid, jsonb)", "lift_join(uuid, uuid)", "lift_edit(uuid, uuid, jsonb)", "lift_rule(jsonb, text, int)", "presence_pulse(uuid, text, text, text, text, jsonb)"]) {
    for (const role of ["anon", "authenticated", "public"]) {
      const [{ ok }] = await rows(db, `select has_function_privilege('${role}', '${fn}', 'execute') as ok`);
      assert.equal(ok, false, `${role} can run ${fn}`);
    }
    const [{ ok }] = await rows(db, `select has_function_privilege('service_role', '${fn}', 'execute') as ok`);
    assert.equal(ok, true, `service_role runs ${fn}`);
  }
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
  assert.equal((await rows(db, "select lift_join($1, $2) as r", [r.id, joiner]))[0].r, "gone");
  await db.query("update lifters set banned_at = null where id = $1", [host]);
  assert.equal((await rows(db, "select lift_join($1, $2) as r", [r.id, joiner]))[0].r, "ok");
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
  assert.equal((await rows(db, "select lift_edit($1, $2, $3::jsonb) as r", [r.id, host, JSON.stringify(typed)]))[0].r, "ok");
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

console.log(`sql: ${passed} checks passed`);
