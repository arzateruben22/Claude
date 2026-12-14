#!/usr/bin/env node
// Spot Me: try server/schema.sql on a scratch Postgres on this machine BEFORE it runs on the real project.
//
//   node scripts/check-schema.mjs --db=postgres://postgres:check@localhost:5544/postgres
//
// No scratch Postgres yet? With Docker:
//   docker run --rm -d --name spotme-check -e POSTGRES_PASSWORD=check -p 5544:5432 postgres:16
//   node scripts/check-schema.mjs --db=postgres://postgres:check@localhost:5544/postgres
//   docker rm -f spotme-check
//
// What it does, in a database it creates and then drops again (the only other thing it touches on the server is
// three stand-in roles, anon / authenticated / service_role: the ones it makes carry the comment "spotme-check stand-in",
// and every run removes the marked ones at the end, including ones left by --keep or by a run that was cut short):
//   1. puts in stand-ins for what Supabase provides (scripts/check-schema-stubs.sql)
//   2. runs the schema TWICE (it has to be safe to re-run)
//   3. checks every table has row level security on
//   4. becomes a visitor (anon) and a signed-in member (authenticated) and tries to read, add, change and
//      remove a sample row in every table. Whatever gets through must be allowed by a rule in the schema AND be on
//      the ALLOWED list in this file (today: a member reads their own row in lifters; nothing else).
//   5. checks that the functions that run with full rights can only be called by the server
// When all of that passes it writes a stamp (the fingerprint of the schema file) to scripts/.setup-state.json.
// scripts/setup-supabase.mjs refuses to send a schema to the real project without that stamp.
//
// Options: --db=<postgres://...> (or the usual PGHOST / PGPORT / PGUSER / PGPASSWORD / PGDATABASE)
//          --schema=<file> (default server/schema.sql)   --state=<file> (default scripts/.setup-state.json)
//          --keep (leave the scratch database in place to look at)
// Needs: Node 22 and the `psql` command (it comes with Postgres). No npm packages. Exit: 0 ok, 1 failed, 2 bad usage.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const say = (line = "") => console.log(line);
const shownPath = (p) => { const r = relative(process.cwd(), p); return r && !r.startsWith("..") ? r : p; };

class Stop extends Error { constructor(message, code = 1) { super(message); this.code = code; } }
const usage = (why) => { throw new Stop(`${why}\n\nUse it like this:\n  node scripts/check-schema.mjs --db=postgres://postgres:check@localhost:5544/postgres\n(the top of scripts/check-schema.mjs shows how to start a scratch Postgres with Docker)`, 2); };

// ── options ──
const opt = { db: "", schema: resolve(ROOT, "server/schema.sql"), state: resolve(HERE, ".setup-state.json"), keep: false };
function readOptions(argv) {
  for (const a of argv) {
    const [k, ...rest] = a.split("="); const v = rest.join("=");
    if (k === "--db" && v) opt.db = v;
    else if (k === "--schema" && v) opt.schema = resolve(v);
    else if (k === "--state" && v) opt.state = resolve(v);
    else if (a === "--keep") opt.keep = true;
    else if (a === "--help" || a === "-h") { say(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 26).filter((l) => l.startsWith("//")).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(0); }
    else usage(`I don't know the option "${a}".`);
  }
}

// ── talking to Postgres through psql (the password travels in the environment, never on the command line) ──
function connection() {
  const env = { ...process.env, PGCONNECT_TIMEOUT: "10", PGOPTIONS: "-c client_min_messages=warning", PGAPPNAME: "spotme-check-schema" };
  if (opt.db) {
    let u;
    try { u = new URL(opt.db); } catch (_e) { usage("--db has to look like postgres://user:password@host:port/database"); }
    if (!/^postgres(ql)?:$/.test(u.protocol)) usage("--db has to start with postgres://");
    if (u.hostname) env.PGHOST = decodeURIComponent(u.hostname);
    if (u.port) env.PGPORT = u.port;
    if (u.username) env.PGUSER = decodeURIComponent(u.username);
    if (u.password) env.PGPASSWORD = decodeURIComponent(u.password);
    env.PGDATABASE = decodeURIComponent(u.pathname.slice(1)) || "postgres";
    if (u.searchParams.get("sslmode")) env.PGSSLMODE = u.searchParams.get("sslmode");
  } else if (!env.PGHOST && !env.PGPORT && !env.PGDATABASE && !env.PGUSER) {
    usage("Tell me which scratch Postgres to use.");
  }
  env.PGDATABASE ||= "postgres";
  if (/supabase\.(co|com|in|net)$|pooler\./i.test(env.PGHOST || "")) {
    throw new Stop("That address is a Supabase database. This check is only for a scratch Postgres on your own machine: it creates and drops a database and roles. Nothing was touched.");
  }
  return env;
}
let ENV = null;
function psql(database, sql) {
  const r = spawnSync("psql", ["-X", "-q", "-At", "-b", "-v", "ON_ERROR_STOP=1", "-d", database, "-f", "-"],
    { input: sql, env: ENV, encoding: "utf8", timeout: 180000, maxBuffer: 64 * 1024 * 1024 });
  if (r.error && r.error.code === "ENOENT") throw new Stop("The `psql` command was not found. It comes with Postgres: install the Postgres client tools, then run this again.");
  if (r.error) throw new Stop(`psql could not be run: ${r.error.message}`);
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
}
const must = (database, sql, what) => {
  const r = psql(database, sql);
  if (!r.ok) throw new Stop(`${what} did not work.\n${indent(r.err || "(no message)")}`);
  return r.out;
};
const indent = (text, pad = "    ") => String(text).split("\n").map((l) => pad + l).join("\n");
const ident = (name) => '"' + String(name).replace(/"/g, '""') + '"';

// ── the probes: one script, run once, answers as JSON ──
const MEMBER = "11111111-1111-4111-8111-111111111111", OTHER = "22222222-2222-4222-8222-222222222222", THIRD = "33333333-3333-4333-8333-333333333333";
const PROBE_SQL = `
set lc_messages = 'C';
create temp table probe_rows (tbl text, tag text, tid text);
create temp table probe_results (kind text, tbl text, who text, cmd text, outcome text, n int, seen text, detail text);

-- A sample row for any table, made from its column types. Three flavours: a = the member's, b = someone else's, c = a new one.
create function pg_temp.sample_insert(t regclass, tag text) returns text language plpgsql as $f$
declare
  cols text[] := '{}'; vals text[] := '{}'; r record; v text;
  u text := case tag when 'a' then '${MEMBER}' when 'b' then '${OTHER}' else '${THIRD}' end;
  num text := case tag when 'a' then '1' when 'b' then '2' else '3' end;
begin
  for r in
    select a.attname, a.atttypid, a.attnotnull, a.atthasdef, ty.typcategory, ty.typname, format_type(a.atttypid, a.atttypmod) as ftype
    from pg_attribute a join pg_type ty on ty.oid = a.atttypid
    where a.attrelid = t and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attidentity = ''
    order by a.attnum
  loop
    v := null;
    if r.typname = 'uuid' and not r.atthasdef then v := quote_literal(u) || '::uuid';
    elsif r.atthasdef then continue;
    elsif r.typcategory = 'S' then v := quote_literal('probe-' || tag);
    elsif r.typcategory = 'N' then v := num;
    elsif r.typcategory = 'B' then v := 'true';
    elsif r.typcategory = 'D' then v := format('now()::%s', r.ftype);
    elsif r.typname in ('json', 'jsonb') then v := format('%L::%s', '{}', r.typname);
    elsif r.typcategory = 'A' then v := format('%L::%s', '{}', r.ftype);
    elsif r.typcategory = 'E' then
      select quote_literal(enumlabel) || '::' || r.ftype into v from pg_enum where enumtypid = r.atttypid order by enumsortorder limit 1;
    elsif not r.attnotnull then continue;
    else raise exception 'no sample value for column % (type %)', r.attname, r.ftype;
    end if;
    cols := cols || quote_ident(r.attname); vals := vals || v;
  end loop;
  if cardinality(cols) = 0 then return format('insert into %s default values', t); end if;
  return format('insert into %s (%s) values (%s)', t, array_to_string(cols, ', '), array_to_string(vals, ', '));
end $f$;

do $probe$
declare
  t regclass; f record; r record; who text; cmd text; stmt text; claims text; col text;
  n int; seen text; outcome text; detail text; tid text; parts text[];
begin
  -- Sample rows don't have to make sense, they only have to exist: drop the value checks and links first.
  for r in select c.conrelid::regclass as tb, c.conname from pg_constraint c join pg_class k on k.oid = c.conrelid
           join pg_namespace ns on ns.oid = k.relnamespace where ns.nspname = 'public' and c.contype in ('c', 'f') loop
    execute format('alter table %s drop constraint %I', r.tb, r.conname);
  end loop;

  for t in select c.oid::regclass from pg_class c join pg_namespace ns on ns.oid = c.relnamespace
           where ns.nspname = 'public' and c.relkind in ('r', 'p') order by c.relname loop
    begin
      execute pg_temp.sample_insert(t, 'a') || ' returning ctid::text' into tid; insert into probe_rows values (t::text, 'a', tid);
      execute pg_temp.sample_insert(t, 'b') || ' returning ctid::text' into tid; insert into probe_rows values (t::text, 'b', tid);
    exception when others then
      insert into probe_results values ('seed', t::text, 'setup', 'seed', 'error', null, null, sqlstate || ': ' || sqlerrm);
      continue;
    end;
    select quote_ident(a.attname) into col from pg_attribute a
      where a.attrelid = t and a.attnum > 0 and not a.attisdropped and a.attgenerated = '' and a.attidentity = '' order by a.attnum limit 1;

    foreach who in array array['service_role', 'anon', 'authenticated'] loop
      claims := case who when 'authenticated' then json_build_object('role', 'authenticated', 'sub', '${MEMBER}', 'email', 'probe-a@example.com')::text
                         else json_build_object('role', who)::text end;
      foreach cmd in array array['select', 'insert', 'update', 'delete'] loop
        stmt := case cmd
          when 'select' then format('select count(*)::int, coalesce(string_agg(ctid::text, '' '' order by ctid), '''') from %s', t)
          when 'insert' then format('with x as (%s returning 1) select count(*)::int, '''' from x', pg_temp.sample_insert(t, 'c'))
          when 'update' then format('with x as (update %s set %s = %s returning 1) select count(*)::int, '''' from x', t, col, col)
          else               format('with x as (delete from %s returning 1) select count(*)::int, '''' from x', t) end;
        n := null; seen := null; detail := null;
        begin
          execute format('set local role %I', who);
          perform set_config('request.jwt.claims', claims, true);
          execute stmt into n, seen;
          raise exception using errcode = 'PRB01', message = n::text || '|' || seen;   -- undo whatever got through, and step back out of the role
        exception
          when sqlstate 'PRB01' then outcome := 'rows'; parts := string_to_array(sqlerrm, '|'); n := parts[1]::int; seen := parts[2];
          when insufficient_privilege then outcome := 'refused'; detail := sqlerrm;
          when others then outcome := 'error'; detail := sqlstate || ': ' || sqlerrm;
        end;
        insert into probe_results values ('table', t::text, who, cmd, outcome, n, seen, detail);
      end loop;
    end loop;
  end loop;

  -- Functions that run with their owner's rights: who may call them?
  for f in select p.oid, p.proname, p.oid::regprocedure::text as sig,
                  (select coalesce(string_agg(format('null::%s', format_type(x, null)), ', '), '') from unnest(p.proargtypes) x) as nulls
           from pg_proc p join pg_namespace ns on ns.oid = p.pronamespace
           where ns.nspname = 'public' and p.prosecdef and p.prokind = 'f' order by p.proname loop
    foreach who in array array['service_role', 'anon', 'authenticated'] loop
      detail := null;
      begin
        execute format('set local role %I', who);
        execute format('select public.%I(%s)', f.proname, f.nulls);
        raise exception using errcode = 'PRB01', message = 'ran';
      exception
        when sqlstate 'PRB01' then outcome := 'ran';
        when insufficient_privilege then
          if sqlerrm like 'permission denied for function %' then outcome := 'refused'; else outcome := 'ran'; end if; detail := sqlerrm;
        when others then outcome := 'ran'; detail := sqlstate || ': ' || sqlerrm;   -- it got in, then tripped over the empty arguments
      end;
      insert into probe_results values ('function', f.sig, who, 'call', outcome, null, null, detail);
    end loop;
  end loop;
end $probe$;

select json_build_object(
  'rows', (select coalesce(json_agg(row_to_json(x)), '[]') from probe_rows x),
  'results', (select coalesce(json_agg(row_to_json(x)), '[]') from probe_results x));
`;

const STRUCTURE_SQL = `
select json_build_object(
  'tables', (select coalesce(json_agg(json_build_object('name', c.relname, 'rls', c.relrowsecurity) order by c.relname), '[]')
             from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p')),
  'policies', (select coalesce(json_agg(json_build_object('table', tablename, 'name', policyname, 'cmd', cmd, 'roles', roles, 'using', qual, 'check', with_check)), '[]')
               from pg_policies where schemaname = 'public'),
  'elsewhere', (select coalesce(json_agg(json_build_object('table', schemaname || '.' || tablename, 'name', policyname, 'cmd', cmd, 'using', qual, 'check', with_check)), '[]')
                from pg_policies where schemaname <> 'public'),
  'views', (select coalesce(json_agg(json_build_object('name', c.relname,
              'invoker', coalesce(array_to_string(c.reloptions, ',') ~* 'security_invoker=(true|on|1)', false),
              'anon', has_table_privilege('anon', c.oid, 'select'), 'authenticated', has_table_privilege('authenticated', c.oid, 'select')) order by c.relname), '[]')
            from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('v', 'm')),
  'definers', (select coalesce(json_agg(json_build_object('sig', p.oid::regprocedure::text,
                 'pins_path', coalesce(array_to_string(p.proconfig, ',') ~ 'search_path=', false),
                 'anon', has_function_privilege('anon', p.oid, 'execute'),
                 'authenticated', has_function_privilege('authenticated', p.oid, 'execute'),
                 'service_role', has_function_privilege('service_role', p.oid, 'execute')) order by p.proname), '[]')
               from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef));
`;

// What the browser roles are MEANT to reach directly (everything else goes through the server functions).
// "table:role:command" → "own" (only the member's own rows) or "any". Anything a probe gets through that is not
// listed here fails the check, even when a rule in the schema allows it.
const ALLOWED = { "lifters:authenticated:select": "own" };
const STAND_IN = "spotme-check stand-in";   // the comment on the roles this check makes, so it can find and remove them later
const WHO = { anon: "a visitor", authenticated: "a signed-in member" };
const VERB = { select: "read", insert: "add", update: "change", delete: "remove" };

async function main() {
  readOptions(process.argv.slice(2));
  ENV = connection();
  if (!existsSync(opt.schema)) usage(`The schema file is not there: ${opt.schema}`);
  const stubsFile = resolve(HERE, "check-schema-stubs.sql");
  if (!existsSync(stubsFile)) throw new Stop(`The stand-ins file is missing: ${stubsFile}`);
  const schema = readFileSync(opt.schema, "utf8");
  const sha = createHash("sha256").update(schema).digest("hex");
  const shown = shownPath(opt.schema);
  const base = ENV.PGDATABASE;

  say(`Spot Me: checking ${shown} on a scratch Postgres (not Supabase)`);
  say(`  schema fingerprint: ${sha.slice(0, 12)}…  (${schema.split("\n").length} lines)`);
  say();

  // 1. the server
  say("1. The scratch server");
  const info = must(base, `select current_setting('server_version_num')::int, current_setting('server_version'),
      (select rolsuper from pg_roles where rolname = current_user), current_user,
      exists (select 1 from pg_roles where rolname in ('supabase_admin', 'supabase_auth_admin')),
      coalesce((select string_agg(rolname, ',' order by rolname) from pg_roles where rolname in ('anon', 'authenticated', 'service_role')
        and shobj_description(oid, 'pg_authid') is distinct from '${STAND_IN}'), ''),
      coalesce((select string_agg(rolname, ',' order by rolname) from pg_roles where shobj_description(oid, 'pg_authid') = '${STAND_IN}'), ''),
      coalesce((select string_agg(datname, ',') from pg_database where datname like 'spotme\\_check\\_%'), '');`,
    `Connecting to the scratch Postgres (${ENV.PGHOST || "local socket"}${ENV.PGPORT ? ":" + ENV.PGPORT : ""})`).split("|");
  const [vnum, vtext, isSuper, user, looksSupabase, ownRoles, markedBefore, leftovers] = info;
  if (looksSupabase === "t") throw new Stop("This server looks like a Supabase database (it has Supabase's own roles). This check is only for a plain scratch Postgres. Nothing was touched.");
  if (Number(vnum) < 130000) throw new Stop(`This Postgres is version ${vtext}. Use 13 or newer (Supabase runs 15 or 17).`);
  if (isSuper !== "t") throw new Stop(`The user "${user}" is not a superuser on this server. On a scratch Postgres use its main user (in the Docker image that is "postgres").`);
  say(`   Postgres ${vtext}, signed in as ${user}`);
  if (leftovers) say(`   Note: scratch databases from an earlier run that was cut short are still here: ${leftovers}. Remove them with: drop database "<name>";`);
  if (markedBefore) say(`   Note: stand-in roles from an earlier run that was cut short (or used --keep) are still here: ${markedBefore}. This run uses them and removes them at the end.`);
  if (ownRoles) say(`   Note: this server already had its own ${ownRoles} role${ownRoles.includes(",") ? "s" : ""} (not made by this check): ${ownRoles.includes(",") ? "they are" : "it is"} used and left in place.`);
  const ownSet = new Set(ownRoles.split(",").filter(Boolean));

  const scratch = "spotme_check_" + randomBytes(4).toString("hex");
  let madeDb = false;
  const problems = [], looks = [];
  try {
    must(base, `create database ${ident(scratch)};`, "Creating the scratch database");
    madeDb = true;
    say(`   scratch database: ${scratch} (dropped again at the end)`);
    say();

    // 2. stand-ins
    say("2. Stand-ins for what Supabase provides");
    // The roles belong to the whole server, so they are made here, each one marked in the same step (the same
    // attributes as in check-schema-stubs.sql, which then finds them already there). The mark is how the clean-up
    // finds them again, even after --keep or a run that was cut short.
    const toMake = { anon: "nologin noinherit", authenticated: "nologin noinherit", service_role: "nologin noinherit bypassrls" };
    must(base, `do $$ begin\n${Object.entries(toMake).filter(([r]) => !ownSet.has(r)).map(([r, attrs]) =>
      `  if not exists (select 1 from pg_roles where rolname = '${r}') then create role ${ident(r)} ${attrs}; end if;\n  comment on role ${ident(r)} is '${STAND_IN}';`).join("\n")}\n  null;\nend $$;`, "Making the stand-in roles");
    must(scratch, readFileSync(stubsFile, "utf8"), "Putting in the stand-ins (scripts/check-schema-stubs.sql)");
    const wanted = [...new Set([...schema.replace(/--.*$/gm, "").matchAll(/create\s+extension\s+(?:if\s+not\s+exists\s+)?"?([a-z0-9_-]+)"?/gi)].map((m) => m[1].toLowerCase()))];
    let local = schema;
    if (wanted.length) {
      const have = new Set(must(scratch, `select name from pg_available_extensions where name in (${wanted.map((w) => `'${w.replace(/'/g, "''")}'`).join(", ")});`, "Listing extensions").split("\n").filter(Boolean));
      for (const ext of wanted) {
        if (have.has(ext)) {
          // Supabase keeps its extensions in the "extensions" schema and has the common ones switched on already.
          must(scratch, `create extension if not exists ${ident(ext)} with schema extensions;`, `Switching on the ${ext} extension`);
        } else {
          say(`   Note: the "${ext}" extension is not installed on this machine, so that one line of the schema is skipped here. Supabase has it.`);
          local = local.replace(new RegExp(`^([^\\n-]*)create\\s+extension\\s+(?:if\\s+not\\s+exists\\s+)?"?${ext}"?[^;]*;`, "gim"), (m, lead) => lead + "select 1 where false;" + " ".repeat(Math.max(0, m.length - lead.length - 22)));
        }
      }
    }
    must(scratch, `alter database ${ident(scratch)} set search_path = "$user", public, extensions;`, "Setting the search path");
    say(`   roles anon, authenticated, service_role; schema auth with auth.users, auth.uid(), auth.role(), auth.jwt()`);
    say(`   extensions the schema asks for: ${wanted.length ? wanted.join(", ") : "none"}`);
    say(`   table rights as on a default Supabase project: anon and authenticated may do everything, so only row level security protects the data`);
    say();

    // 3. the schema, twice
    say("3. Running the schema twice");
    for (const pass of ["first", "second"]) {
      const r = psql(scratch, local);
      if (!r.ok) {
        throw new Stop(`The schema failed on the ${pass} run${pass === "second" ? " (so it is not safe to re-run)" : ""}. Postgres said:\n${indent(r.err.replace(/psql:<stdin>:/g, shown + ":"))}`);
      }
      say(`   ${pass} run: no errors`);
    }
    say();

    // 4. structure
    say("4. Row level security");
    const st = JSON.parse(must(scratch, STRUCTURE_SQL, "Reading the tables"));
    if (!st.tables.length) throw new Stop("The schema ran but made no tables in public. That can't be right.");
    const off = st.tables.filter((t) => !t.rls).map((t) => t.name);
    if (off.length) problems.push(`Row level security is OFF on: ${off.join(", ")}. Fix: add  alter table <name> enable row level security;  for each.`);
    say(`   ${st.tables.length} tables in public, row level security ${off.length ? "OFF on " + off.join(", ") : "on for every one"}`);
    for (const p of st.elsewhere) looks.push(`The schema adds the rule "${p.name}" (${p.cmd}) on ${p.table}: ${p.using || p.check || "true"}. Tables outside public are not probed here: read it and make sure it is meant.`);
    for (const v of st.views) {
      if (!v.invoker && (v.anon || v.authenticated)) problems.push(`The view "${v.name}" can be read from the browser and skips row level security. Fix: create it  with (security_invoker = true)  or revoke it from anon and authenticated.`);
    }
    say();

    // 5. probes
    say("5. Trying to get at the data as a visitor and as a signed-in member");
    const probe = JSON.parse(must(scratch, PROBE_SQL, "Running the probes"));
    const tid = (tbl, tag) => probe.rows.find((r) => r.tbl === tbl && r.tag === tag)?.tid;
    const rulesFor = (tbl, who, cmd) => st.policies.filter((p) => p.table === tbl && (p.cmd === "ALL" || p.cmd === cmd.toUpperCase()) && (p.roles.includes("public") || p.roles.includes(who)));
    const width = Math.max(...st.tables.map((t) => t.name.length));
    for (const t of st.tables) {
      const mine = probe.results.filter((r) => r.tbl === t.name || r.tbl === `public.${t.name}`);
      const seed = mine.find((r) => r.kind === "seed");
      if (seed) { problems.push(`Could not make a sample row in "${t.name}", so it could not be probed: ${seed.detail}`); say(`   ??  ${t.name.padEnd(width)}  no sample row: ${seed.detail}`); continue; }
      const get = (who, cmd) => mine.find((r) => r.who === who && r.cmd === cmd);
      // The control: the server role must be able to do everything, otherwise "nothing came back" proves nothing.
      const blind = ["select", "insert", "update", "delete"].filter((cmd) => { const r = get("service_role", cmd); return !r || r.outcome !== "rows" || r.n !== (cmd === "insert" ? 1 : 2); });
      if (blind.length) { problems.push(`The check could not ${blind.map((c) => VERB[c]).join("/")} the sample rows in "${t.name}" even as the server role, so its probes prove nothing.`); say(`   ??  ${t.name.padEnd(width)}  the server role could not ${blind.map((c) => VERB[c]).join("/")} the sample rows`); continue; }
      const summary = [];
      let bad = false;
      for (const who of ["anon", "authenticated"]) {
        const got = [], holes = [];
        for (const cmd of ["select", "insert", "update", "delete"]) {
          const r = get(who, cmd);
          if (!r || r.outcome === "error") { bad = true; problems.push(`The "${VERB[cmd]}" probe on "${t.name}" as ${WHO[who]} did not run cleanly: ${r ? r.detail : "no answer"}`); continue; }
          if (r.outcome === "refused" || r.n === 0) continue;                       // nothing got through
          const rules = rulesFor(t.name, who, cmd);
          const seen = (r.seen || "").split(" ").filter(Boolean);
          const own = seen.includes(tid(r.tbl, "a")), others = seen.includes(tid(r.tbl, "b"));
          const what = cmd === "select" ? (own && !others ? "reads their own row only" : `reads ${r.n} of 2 rows`) : cmd === "insert" ? "adds a row" : `${VERB[cmd]}s ${r.n} of 2 rows`;
          const allowed = ALLOWED[`${t.name}:${who}:${cmd}`];
          const reachesOthers = cmd === "select" ? others : cmd !== "insert" && r.n > 1;
          if (!rules.length) {
            bad = true; holes.push(what);
            got.push(`${what} (NO RULE ALLOWS THIS)`);
          } else if (!allowed || (allowed === "own" && reachesOthers)) {
            // A rule lets it through, but the app is not meant to have it: that is a failure, not a note.
            const names = rules.map((p) => `"${p.name}"`).join(", ");
            bad = true;
            got.push(`${what} (rule ${names}, NOT ON THE ALLOWED LIST)`);
            problems.push(`OPEN: ${WHO[who]} ${what} in "${t.name}" because of the rule ${names}: ${rules.map((p) => p.using || p.check || "true").join(" / ")}. ` +
              (allowed === "own" ? `Only their own row is meant to be reachable. ` : `The site is not meant to have this from the browser (every call goes through the server functions). `) +
              `If it really is meant, add "${t.name}:${who}:${cmd}" to ALLOWED at the top of scripts/check-schema.mjs.`);
          } else {
            got.push(`${what} (rule ${rules.map((p) => `"${p.name}"`).join(", ")})`);
          }
        }
        if (holes.length) problems.push(`HOLE: ${WHO[who]} ${holes.join(", ")} in "${t.name}" and no rule in the schema allows it. Fix: make sure "${t.name}" has  enable row level security  and no leftover grant.`);
        summary.push(`${who === "anon" ? "visitor" : "member"}: ${got.length ? got.join(", ") : "nothing"}`);
      }
      say(`   ${bad ? "!!" : "ok"}  ${t.name.padEnd(width)}  ${summary.join(" · ")}`);
    }
    say();

    // 6. functions
    say("6. Functions that run with full rights");
    if (!st.definers.length) say("   none");
    for (const f of st.definers) {
      const calls = Object.fromEntries(["anon", "authenticated", "service_role"].map((who) => [who, probe.results.find((r) => r.kind === "function" && r.tbl === f.sig && r.who === who)?.outcome]));
      const open = ["anon", "authenticated"].filter((who) => f[who] || calls[who] !== "refused");
      if (open.length) problems.push(`HOLE: ${open.map((w) => WHO[w]).join(" and ")} can call ${f.sig}, which runs with full rights. Fix: revoke all on function ${f.sig} from public, anon, authenticated;`);
      if (!f.service_role || calls.service_role === "refused") problems.push(`The server role cannot call ${f.sig}, so the edge functions would fail. Fix: grant execute on function ${f.sig} to service_role;`);
      if (!f.pins_path) looks.push(`${f.sig} runs with full rights but does not pin its search path. Add  set search_path = public  to it.`);
      say(`   ${open.length ? "!!" : "ok"}  ${f.sig}: ${open.length ? "CALLABLE FROM THE BROWSER" : "only the server can call it"}`);
    }
    say();
  } finally {
    const marked = () => { const r = psql(base, `select rolname from pg_roles where shobj_description(oid, 'pg_authid') = '${STAND_IN}' order by 1;`); return r.ok ? r.out.split("\n").filter(Boolean) : []; };
    if (opt.keep && madeDb) {
      const roles = marked();
      say(`Kept the scratch database "${scratch}" as asked. Remove it, and then the stand-in roles, with:`);
      say(`  drop database "${scratch}";`);
      if (roles.length) say(`  drop role ${roles.map(ident).join(", ")};`);
      say("(or run this check again without --keep after dropping the database: it removes the marked roles itself)");
    } else {
      let dbGone = !madeDb;
      if (madeDb) {
        const d = psql(base, `drop database if exists ${ident(scratch)} with (force);`);
        if (!d.ok) say(`Note: could not drop the scratch database "${scratch}": ${d.err.split("\n")[0]}`);
        else dbGone = true;
      }
      const roles = marked();
      const dropped = [], kept = [];
      for (const r of roles) {
        const d = psql(base, `drop role if exists ${ident(r)};`);
        if (d.ok) dropped.push(r); else kept.push(`${r} (${(d.err.split("\n").find((l) => /ERROR|DETAIL/.test(l)) || d.err.split("\n")[0]).replace(/^psql:[^:]*:\d+:\s*/, "").trim()})`);
      }
      if (madeDb) say(`Cleaned up: ${dbGone ? "the scratch database is gone" : "the scratch database could NOT be dropped"}; stand-in roles removed: ${dropped.length ? dropped.join(", ") : "none"}.`);
      if (kept.length) say(`Note: these stand-in roles could not be removed: ${kept.join("; ")}. A database kept with --keep still uses them: drop it first, then  drop role <name>;`);
    }
  }

  if (looks.length) { say(); say("Worth a look (allowed by the schema, not failures):"); for (const l of looks) say(`  - ${l}`); }
  if (problems.length) {
    say();
    throw new Stop(`NOT SAFE TO SEND YET: ${problems.length} problem${problems.length === 1 ? "" : "s"} found.\n${problems.map((p) => "  - " + p).join("\n")}\nNo stamp was written, so scripts/setup-supabase.mjs will refuse to send this schema.`);
  }

  // 7. the stamp
  let state = {};
  try { state = JSON.parse(readFileSync(opt.state, "utf8")); } catch (_e) { /* first run */ }
  state.schema_check = { sha256: sha, file: relative(ROOT, opt.schema), checked_at: new Date().toISOString(), postgres: vtext };
  writeFileSync(opt.state, JSON.stringify(state, null, 2) + "\n");
  say();
  say("PASSED. The schema runs twice without errors, and the browser roles reach only what ALLOWED in scripts/check-schema.mjs lists.");
  say(`Stamp written to ${shownPath(opt.state)} (kept out of git). It is only good for this exact file: change the schema and run this again.`);
  say("Not checked here: the hourly reminder schedule at the bottom of the schema (it needs pg_cron, pg_net and Vault, which only exist on Supabase).");
}

main().catch((e) => {
  if (e instanceof Stop) { console.error("\n" + e.message); process.exit(e.code); }
  console.error("\nSomething unexpected went wrong in the check itself:\n" + (e && e.stack || e));
  process.exit(1);
});
