// Spot Me: tests for scripts/check-schema.mjs. They need a scratch Postgres (never Supabase), the same one the check uses:
//   node scripts/test-check-schema.mjs --db=postgres://postgres:check@localhost:5544/postgres
// Without --db (or SPOTME_CHECK_DB) it says so and stops without failing, so it can sit next to the other tests.
// It writes its stamps to a temp folder; the real scripts/.setup-state.json is never touched.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CHECK = join(ROOT, "scripts/check-schema.mjs");
const DB = (process.argv.find((a) => a.startsWith("--db=")) || "").slice(5) || process.env.SPOTME_CHECK_DB || "";
if (!DB) { console.log("check-schema tests: skipped (give --db=postgres://... for a scratch Postgres to run them)"); process.exit(0); }

const TMP = mkdtempSync(join(tmpdir(), "spotme-check-test-"));
const SCHEMA = readFileSync(join(ROOT, "server/schema.sql"), "utf8");
const realState = join(ROOT, "scripts/.setup-state.json");
const realStateBefore = existsSync(realState) ? readFileSync(realState, "utf8") : null;

const run = (...args) => {
  const r = spawnSync(process.execPath, [CHECK, `--db=${DB}`, ...args], { cwd: ROOT, encoding: "utf8", timeout: 300000 });
  const text = (r.stdout || "") + (r.stderr || "");
  if (process.env.SHOW) console.log(`\n──── ${args.join(" ")} → exit ${r.status}\n${text}`);
  return { code: r.status, text };
};
// psql against the same server, for looking at what the check left behind
const u = new URL(DB);
const pg = (sql) => {
  const r = spawnSync("psql", ["-X", "-At", "-v", "ON_ERROR_STOP=1", "-d", decodeURIComponent(u.pathname.slice(1)) || "postgres", "-c", sql], {
    encoding: "utf8",
    env: { ...process.env, PGHOST: u.hostname, PGPORT: u.port || "5432", PGUSER: decodeURIComponent(u.username), PGPASSWORD: decodeURIComponent(u.password) },
  });
  if (r.status !== 0) throw new Error(`psql: ${r.stderr}`);
  return r.stdout.trim();
};
const roles = () => pg("select coalesce(string_agg(rolname, ',' order by rolname), '') from pg_roles where rolname in ('anon', 'authenticated', 'service_role')");
const scratchDbs = () => pg("select coalesce(string_agg(datname, ','), '') from pg_database where datname like 'spotme\\_check\\_%'");

if (roles()) { console.log(`check-schema tests: this server already has ${roles()}. Use a fresh scratch Postgres so the clean-up can be checked.`); process.exit(1); }

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

await test("the real schema passes, writes its stamp, and leaves no role or database behind", async () => {
  const state = join(TMP, "real.json");
  const r = run(`--state=${state}`);
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /PASSED\. .*reach only what ALLOWED in scripts\/check-schema\.mjs lists/);
  assert.match(r.text, /lifters\s+visitor: nothing · member: reads their own row only/);
  assert.ok(existsSync(state));
  assert.match(r.text, /stand-in roles removed: anon, authenticated, service_role\./);
  assert.equal(roles(), ""); assert.equal(scratchDbs(), "");
});

await test("a rule that opens member data to the browser fails the check, and no stamp is written", async () => {
  const file = join(TMP, "open.sql"), state = join(TMP, "open.json");
  writeFileSync(file, SCHEMA + `
drop policy if exists "everyone reads profiles" on public.lifters;
create policy "everyone reads profiles" on public.lifters for select using (true);
drop policy if exists "anyone writes sessions" on public.lift_sessions;
create policy "anyone writes sessions" on public.lift_sessions for all to anon using (true) with check (true);
`);
  const r = run(`--schema=${file}`, `--state=${state}`);
  assert.equal(r.code, 1, r.text);
  assert.match(r.text, /NOT SAFE TO SEND YET/);
  assert.match(r.text, /OPEN: a visitor reads 2 of 2 rows in "lifters"/);
  assert.match(r.text, /OPEN: a signed-in member reads 2 of 2 rows in "lifters" .*Only their own row is meant to be reachable/);
  for (const verb of ["reads 2 of 2 rows", "adds a row", "changes 2 of 2 rows", "removes 2 of 2 rows"]) assert.ok(r.text.includes(`OPEN: a visitor ${verb} in "lift_sessions"`), verb);
  assert.ok(!existsSync(state), "no stamp");
  assert.ok(!/PASSED/.test(r.text));
  assert.equal(roles(), "");
});

await test("--keep says how to remove the roles too, and the next run removes the marked ones", async () => {
  const state = join(TMP, "keep.json");
  const kept = run("--keep", `--state=${state}`);
  assert.equal(kept.code, 0, kept.text);
  const db = kept.text.match(/Kept the scratch database "([^"]+)"/)?.[1];
  assert.ok(db, kept.text);
  assert.match(kept.text, /drop role "anon", "authenticated", "service_role";/);
  assert.equal(roles(), "anon,authenticated,service_role", "kept, as asked");
  // while the kept database still uses them, they can't go, and it says so instead of claiming they are gone
  const busy = run(`--state=${state}`);
  assert.equal(busy.code, 0, busy.text);
  assert.match(busy.text, /stand-in roles from an earlier run .* are still here: anon,authenticated,service_role/);
  assert.match(busy.text, /stand-in roles removed: none/); assert.match(busy.text, /could not be removed: anon \(ERROR: +role "anon" cannot be dropped/);
  // once that database is gone, the next run removes them, and names them
  pg(`drop database "${db}"`);
  const clean = run(`--state=${state}`);
  assert.equal(clean.code, 0, clean.text);
  assert.match(clean.text, /stand-in roles removed: anon, authenticated, service_role\./);
  assert.equal(roles(), ""); assert.equal(scratchDbs(), "");
});

await test("a role the server had before is used and never removed", async () => {
  pg("create role anon nologin noinherit");
  try {
    const r = run(`--state=${join(TMP, "own.json")}`);
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /this server already had its own anon role \(not made by this check\)/);
    assert.match(r.text, /stand-in roles removed: authenticated, service_role\./);
    assert.equal(roles(), "anon");
  } finally { pg("drop role if exists anon"); }
});

assert.equal(existsSync(realState) ? readFileSync(realState, "utf8") : null, realStateBefore, "the real stamp file was not touched");
rmSync(TMP, { recursive: true, force: true });
console.log(`check-schema: ${passed} tests passed`);
