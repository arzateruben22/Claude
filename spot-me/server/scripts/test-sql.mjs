// Spot Me SQL checks: server/schema.sql on a real (in-process) Postgres, PGlite. The function tests use a mock
// database; these prove the file itself: it runs twice, it upgrades an older database, and its rules hold.
//
//   npm test        (or: node server/scripts/test-sql.mjs)
//
// PGlite is a dev dependency (never shipped). Without it the checks are skipped, not failed.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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
  assert.equal(t, 14);
});

await test("LS7.3#4 privileges and RLS: every table has row level security; the API roles can't run the lift_ functions", async () => {
  const off = await rows(db, "select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity");
  assert.deepEqual(off, [], "tables without RLS");
  const pol = await rows(db, "select tablename, policyname from pg_policies where schemaname = 'public'");
  assert.deepEqual(pol.map((p) => `${p.tablename}:${p.policyname}`), ["lifters:own profile"], "the only browser policy: a member reads their own row");
  for (const fn of ["lift_post(uuid, jsonb)", "lift_join(uuid, uuid)", "lift_edit(uuid, uuid, jsonb)"]) {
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

console.log(`sql: ${passed} checks passed`);
