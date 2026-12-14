// Spot Me: tests for scripts/setup-supabase.mjs. Nothing real is touched: the script is pointed at a pretend
// Supabase (the Management API and the function address) running on this machine, and at a temp copy of js/config.js.
//   node scripts/test-setup.mjs            (SHOW=1 in front prints what every run printed)

import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPT = join(ROOT, "scripts/setup-supabase.mjs");
const sha256 = (t) => createHash("sha256").update(t).digest("hex");
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const jwt = (role) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ iss: "supabase", ref: "x", role, iat: 1, exp: 9999999999 })}.${"s1g".repeat(14)}`;

// ── made-up secrets: none of these may ever show up in what the script prints ──
const TOKEN = "sbp_" + "a1b2c3d4".repeat(5);
const RESEND = "re_FakeKey123_" + "Zz9".repeat(8);
const CRON_GIVEN = "given-cron-" + "Q7".repeat(16);
const SERVICE_JWT = jwt("service_role");
const SECRET_KEY = "sb_secret_" + "S3x".repeat(10);
const MOD_EMAIL = "owner.person@example.com";
// ── public values ──
const ANON_JWT = jwt("anon");
const PUBLISHABLE = "sb_publishable_" + "Pp1".repeat(10);
const SITE = "https://spot-me.example.test";
const REF = "abcdefghijklmnopqrst";

// ── the pretend Supabase ──
let S;
const fresh = (over = {}) => {
  S = {
    log: [], fail: [], boardStatus: 200, rejectParams: false, rejectReadOnly: false, rejectBearerKey: false, allowCreateKey: true, schemaRuns: 0, polls: 0, statuses: [],
    projects: [{ id: REF, ref: REF, name: "spot-me", region: "us-west-1", status: "ACTIVE_HEALTHY" }],
    auth: { site_url: "http://localhost:3000", uri_allow_list: "https://keep.example.com/**", external_email_enabled: false, disable_signup: false, smtp_host: "" },
    secrets: new Map(), functions: new Map(), vault: new Map(), cron: [], extensionsMade: 0,
    ext: { cron_available: true, cron_on: false, net_available: true, net_on: false, vault_on: true },
    apiKeys: [
      { id: "k1", type: "publishable", name: "default", api_key: PUBLISHABLE },
      { id: "k2", type: "secret", name: "default", api_key: SECRET_KEY },
      { id: "anon", type: "legacy", name: "anon", api_key: ANON_JWT },
      { id: "service_role", type: "legacy", name: "service_role", api_key: SERVICE_JWT },
    ],
    lifters: [{ id: "11111111-1111-4111-8111-111111111111", email: MOD_EMAIL, role: "member" }],
    tables: ["lifters", "lift_sessions", "workouts"].map((name) => ({ name, rls: true })),
    ...over,
  };
  return S;
};
const literals = (q) => [...q.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'"));
function runSql(body) {
  const q = String(body.query || ""), p = body.parameters;
  if (S.rejectParams && p) return [400, { message: "this pretend project does not take parameters" }];
  if (S.rejectReadOnly && body.read_only !== undefined) return [400, { message: "this pretend project does not know read_only" }];
  if (/create table if not exists lifters/.test(q)) { S.schemaRuns++; return [201, []]; }
  if (/pg_available_extensions/.test(q)) return [201, [S.ext]];
  if (/create extension/.test(q)) { S.extensionsMade++; S.ext.cron_on = S.ext.net_on = true; return [201, []]; }
  if (/select id from vault\.decrypted_secrets/.test(q)) { const name = p ? p[0] : literals(q)[0]; return [201, S.vault.has(name) ? [{ id: S.vault.get(name).id }] : []]; }
  if (/vault\.create_secret/.test(q)) { const [value, name] = p || literals(q); S.vault.set(name, { id: "99999999-9999-4999-8999-999999999999", value, made: "create" }); return [201, [{ create_secret: "x" }]]; }
  if (/vault\.update_secret/.test(q)) { const [id, value] = p || literals(q); for (const v of S.vault.values()) if (v.id === id) { v.value = value; v.made = "update"; } return [201, [{}]]; }
  if (/cron\.schedule/.test(q)) { S.cron.push(q); return [201, [{ schedule: 1 }]]; }
  if (/select id, role from public\.lifters/.test(q)) { const email = (p ? p[0] : literals(q)[0]).toLowerCase(); return [201, S.lifters.filter((l) => l.email === email).map(({ id, role }) => ({ id, role }))]; }
  if (/update public\.lifters set role = 'moderator'/.test(q)) { const email = (p ? p[0] : literals(q).pop()).toLowerCase(); for (const l of S.lifters) if (l.email === email) l.role = "moderator"; return [201, []]; }
  if (/relrowsecurity/.test(q)) return [201, S.tables];
  return [400, { message: "pretend Supabase: SQL it does not know" }];
}
const server = http.createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const raw = Buffer.concat(chunks);
  const u = new URL(req.url, "http://x");
  const e = { method: req.method, path: u.pathname, query: Object.fromEntries(u.searchParams), auth: req.headers.authorization || "", apikey: req.headers.apikey || "", type: req.headers["content-type"] || "", raw: raw.toString("latin1") };
  if (e.type.startsWith("application/json")) e.json = JSON.parse(raw.toString("utf8") || "null");
  if (e.type.startsWith("multipart/form-data")) {
    const fd = await new Request("http://x", { method: "POST", headers: { "content-type": e.type }, body: raw }).formData();
    e.form = { metadataIsText: typeof fd.get("metadata") === "string", metadata: JSON.parse(fd.get("metadata")), files: await Promise.all(fd.getAll("file").map(async (f) => ({ name: f.name, text: await f.text() }))) };
  }
  S.log.push(e);
  const send = (status, body) => { res.writeHead(status, { "content-type": "application/json" }); res.end(body === undefined ? "" : JSON.stringify(body)); };
  const hit = S.fail.find((f) => f.method === e.method && f.path.test(e.path) && (!f.when || f.when(e)));
  if (hit) return send(hit.status, typeof hit.body === "function" ? hit.body(e) : hit.body);

  if (e.path === "/functions/v1/spotme" && e.method === "POST") {
    if (!S.apiKeys.some((k) => k.api_key === e.apikey && (k.type === "publishable" || k.name === "anon"))) return send(401, { message: "Invalid API key" });
    if (!S.functions.has("spotme")) return send(404, { message: "Function not found" });
    if (S.rejectBearerKey && e.auth) return send(401, { message: "Invalid JWT" });
    return S.boardStatus === 200 ? send(200, { me: null, sessions: [] }) : send(S.boardStatus, { message: "boom" });
  }
  if (e.auth !== `Bearer ${TOKEN}`) return send(401, { message: "Unauthorized" });
  const m = e.path.match(/^\/v1\/projects(?:\/([a-z0-9]+)(\/.*)?)?$/);
  if (!m) return send(404, { message: "Not found" });
  const [, ref, rest = ""] = m, key = `${e.method} ${rest}`;
  if (!ref) return e.method === "GET" ? send(200, S.projects) : send(405);
  const project = S.projects.find((p) => p.ref === ref);
  if (!project) return send(404, { message: "Project not found" });
  if (key === "GET ") { S.polls++; if (S.statuses.length) project.status = S.statuses.shift(); return send(200, project); }
  if (key === "POST /database/query") return send(...runSql(e.json));
  if (key === "GET /config/auth") return send(200, S.auth);
  if (key === "PATCH /config/auth") { Object.assign(S.auth, e.json); return send(200, S.auth); }
  if (key === "GET /secrets") return send(200, [...S.secrets].map(([name, value]) => ({ name, value: sha256(value), updated_at: "2026-12-14T00:00:00Z" })));
  if (key === "POST /secrets") { for (const s of e.json) S.secrets.set(s.name, s.value); return send(201); }
  if (key === "GET /functions") return send(200, [...S.functions.values()]);
  if (key === "POST /functions/deploy") {
    const f = { id: "fn-" + e.query.slug, slug: e.query.slug, name: e.form.metadata.name, status: "ACTIVE", version: (S.functions.get(e.query.slug)?.version || 0) + 1, verify_jwt: e.form.metadata.verify_jwt, entrypoint_path: e.form.metadata.entrypoint_path };
    S.functions.set(f.slug, f); return send(201, f);
  }
  if (key === "GET /api-keys") return send(200, S.apiKeys.map((k) => (k.type === "secret" && e.query.reveal !== "true" ? { ...k, api_key: k.api_key.slice(0, 14) + "··········" } : k)));
  if (key === "POST /api-keys") {
    if (!S.allowCreateKey) return send(403, { message: "Not allowed on this plan" });
    const k = { id: "new", type: e.json.type, name: e.json.name, api_key: "sb_publishable_" + "New".repeat(10) };
    S.apiKeys.push(k); return send(201, k);
  }
  return send(404, { message: "pretend Supabase: no such address" });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const BASE = `http://127.0.0.1:${server.address().port}`;

// ── a temp home for everything the script may write ──
const TMP = mkdtempSync(join(tmpdir(), "spotme-setup-"));
const CONFIG_ORIGINAL = readFileSync(join(ROOT, "js/config.js"), "utf8");
const SCHEMA = readFileSync(join(ROOT, "server/schema.sql"), "utf8");
const realConfigBefore = sha256(CONFIG_ORIGINAL);
const realState = join(ROOT, "scripts/.setup-state.json");
const realStateBefore = existsSync(realState) ? readFileSync(realState, "utf8") : null;
const CFG = join(TMP, "config.js");
const resetConfig = () => writeFileSync(CFG, CONFIG_ORIGINAL);
const STAMPED = join(TMP, "state-ok.json"), UNSTAMPED = join(TMP, "state-none.json"), STALE = join(TMP, "state-stale.json");
writeFileSync(STAMPED, JSON.stringify({ schema_check: { sha256: sha256(SCHEMA), checked_at: "2026-12-14T00:00:00.000Z" } }));
writeFileSync(STALE, JSON.stringify({ schema_check: { sha256: sha256(SCHEMA + "\n-- changed"), checked_at: "2026-12-01T00:00:00.000Z" } }));

const outputs = [];
const cronKeysSeen = new Set();
const OWNER = { SUPABASE_ACCESS_TOKEN: TOKEN, SITE_URL: SITE, MODERATOR_EMAIL: MOD_EMAIL, RESEND_API_KEY: RESEND, FROM_EMAIL: "Spot Me <hello@example.test>" };
/** Runs the script as the owner would, against the pretend Supabase. The parent's own environment is not passed on. */
function run(args, env = OWNER) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, `--config=${CFG}`, ...args], { cwd: ROOT, env: { PATH: process.env.PATH, SUPABASE_API_URL: BASE, SUPABASE_PROJECT_URL: BASE, SETUP_POLL_MS: "15", ...env } });
    let out = "", err = "";
    child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { err += d; });
    child.on("close", (code) => {
      for (const e of S.log) if (e.path.endsWith("/secrets") && e.method === "POST") for (const s of e.json) if (s.name === "CRON_KEY") cronKeysSeen.add(s.value);
      outputs.push(out + err);
      if (process.env.SHOW) console.log(`\n──── ${args.join(" ") || "(dry run)"} → exit ${code}\n${out + err}`);
      done({ code, text: out + err });
    });
  });
}
const seq = () => S.log.map((e) => `${e.method} ${e.path.replace(`/v1/projects/${REF}`, "")}`);
const changes = () => S.log.filter((e) => e.method !== "GET");
const sqlSent = () => S.log.filter((e) => e.path.endsWith("/database/query")).map((e) => e.json);
const functionDirs = readdirSync(join(ROOT, "server/functions")).filter((d) => !d.startsWith("_") && existsSync(join(ROOT, "server/functions", d, "index.ts"))).sort();

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log("  ok  " + name); };

await test("--offline prints all nine steps and makes no request at all", async () => {
  fresh(); resetConfig();
  const r = await run(["--offline"]);
  assert.equal(r.code, 0, r.text);
  assert.equal(S.log.length, 0, "offline must not open a connection");
  for (let n = 1; n <= 9; n++) assert.match(r.text, new RegExp(`^${n}\\. `, "m"), `step ${n} is printed`);
  assert.match(r.text, /no request was made/);
  assert.match(r.text, /POST \/v1\/projects\/<project-ref>\/functions\/deploy\?slug=spotme /);
  assert.equal(readFileSync(CFG, "utf8"), CONFIG_ORIGINAL);
});

await test("the dry run is the default: it only reads (GET), changes nothing, and shows the config diff", async () => {
  fresh(); resetConfig();
  const authBefore = JSON.stringify(S.auth);
  const r = await run([`--state=${STAMPED}`]);
  assert.equal(r.code, 0, r.text);
  assert.ok(S.log.length >= 5, "it reads what is there");
  assert.deepEqual(changes().map((e) => `${e.method} ${e.path}`), [], "a dry run sends nothing but GET");
  assert.deepEqual(seq(), ["GET /v1/projects", "GET /config/auth", "GET /secrets", "GET /functions", "GET /api-keys"]);
  assert.equal(JSON.stringify(S.auth), authBefore); assert.equal(S.secrets.size, 0); assert.equal(S.functions.size, 0); assert.equal(S.schemaRuns, 0);
  assert.equal(readFileSync(CFG, "utf8"), CONFIG_ORIGINAL, "the config file is not written in a dry run");
  assert.match(r.text, /DRY RUN/); assert.match(r.text, /would send  PATCH \/v1\/projects\/abcdefghijklmnopqrst\/config\/auth/);
  assert.ok(r.text.includes(`+   supabase: "${BASE}"`), "the diff shows the new address");
  assert.match(r.text, /\+ {3}key: "sb_publishable_Pp1Pp… \(45 characters\)"/, "the diff shows the public key, shortened");
  assert.match(r.text, /only GET requests were made/);
  // without the stamp the dry run still works, and says what --apply would refuse
  fresh();
  const r2 = await run([`--state=${UNSTAMPED}`]);
  assert.equal(r2.code, 0); assert.match(r2.text, /NOT READY/); assert.match(r2.text, /check-schema\.mjs/); assert.equal(changes().length, 0);
});

await test("no token here: a placeholder is sent and said so in one line; a 401 says exactly what to do", async () => {
  fresh(); resetConfig();
  const { SUPABASE_ACCESS_TOKEN: _t, ...noToken } = OWNER;
  const r = await run([`--state=${STAMPED}`], noToken);
  assert.equal(r.code, 1);
  assert.equal(r.text.split("\n").filter((l) => /placeholder/.test(l)).length, 1, "one line about the placeholder");
  assert.match(S.log[0].auth, /^Bearer sbp_0{40}$/, "a harmless placeholder in the right shape");
  for (const part of [/401/, /Account preferences → Access Tokens → Generate new token/, /secure form for api\.supabase\.com/, /never into the chat/, /export SUPABASE_ACCESS_TOKEN=/, /STOPPED at step 1 \(project\)/])
    assert.match(r.text, part);
  fresh();
  const wrong = await run(["--apply", `--state=${STAMPED}`], { ...OWNER, SUPABASE_ACCESS_TOKEN: "sbp_" + "f".repeat(40) });
  assert.equal(wrong.code, 1); assert.match(wrong.text, /Generate new token/); assert.equal(changes().length, 0);
  assert.ok(!wrong.text.includes("f".repeat(40)), "a rejected token is not echoed either");
});

await test("--apply refuses to send the schema without the local check stamp for this exact file", async () => {
  for (const state of [UNSTAMPED, STALE]) {
    fresh(); resetConfig();
    const r = await run(["--apply", `--state=${state}`]);
    assert.equal(r.code, 1, r.text);
    assert.match(r.text, /STOPPED at step 2 \(schema\)/); assert.match(r.text, /node scripts\/check-schema\.mjs/); assert.match(r.text, /--schema-unchecked/);
    assert.equal(changes().length, 0, "nothing was changed before the refusal"); assert.equal(S.schemaRuns, 0);
    assert.equal(readFileSync(CFG, "utf8"), CONFIG_ORIGINAL);
  }
  fresh();
  const forced = await run(["--apply", "--only=schema", "--schema-unchecked", `--state=${UNSTAMPED}`]);
  assert.equal(forced.code, 0, forced.text); assert.equal(S.schemaRuns, 1); assert.match(forced.text, /--schema-unchecked says send it anyway/);
});

let firstCronKey = "";
await test("--apply sends the expected calls, in order, with the right shapes", async () => {
  fresh(); resetConfig();
  const r = await run(["--apply", `--state=${STAMPED}`]);
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(seq(), [
    "GET /v1/projects",
    "POST /database/query",                                   // the schema
    "GET /config/auth", "PATCH /config/auth",
    "GET /secrets", "POST /secrets",
    "GET /functions", ...functionDirs.map(() => "POST /functions/deploy"),
    "POST /database/query", "POST /database/query",           // are the extensions there; switch them on
    "POST /database/query", "POST /database/query",           // look in Vault; store the key
    "POST /database/query",                                   // the schedule
    "GET /api-keys",
    "POST /database/query", "POST /database/query",           // moderator: look, then set
    "POST /functions/v1/spotme", "POST /functions/v1/spotme", // the board, in both header styles
    "POST /database/query",                                   // row level security
  ]);
  for (const e of S.log.filter((x) => x.path.startsWith("/v1/"))) assert.equal(e.auth, `Bearer ${TOKEN}`);
  const q = sqlSent();
  // schema: the whole file, untouched
  assert.deepEqual(q[0], { query: SCHEMA });
  // auth: only what was wrong, and the owner's own entry kept
  assert.deepEqual(S.log.find((e) => e.method === "PATCH").json, { external_email_enabled: true, site_url: SITE, uri_allow_list: `https://keep.example.com/**,${SITE},${SITE}/**` });
  // secrets: one call, the right names, a fresh 32+ character key
  const secrets = Object.fromEntries(S.log.find((e) => e.method === "POST" && e.path.endsWith("/secrets")).json.map((s) => [s.name, s.value]));
  assert.deepEqual(Object.keys(secrets).sort(), ["CRON_KEY", "FROM_EMAIL", "MODERATOR_EMAIL", "RESEND_API_KEY", "SITE_URL"]);
  assert.equal(secrets.SITE_URL, SITE); assert.equal(secrets.MODERATOR_EMAIL, MOD_EMAIL); assert.equal(secrets.RESEND_API_KEY, RESEND);
  assert.match(secrets.CRON_KEY, /^[A-Za-z0-9_-]{32,}$/); firstCronKey = secrets.CRON_KEY;
  // functions: every folder, sign-in check off, the entry file and everything it imports
  const deploys = S.log.filter((e) => e.path.endsWith("/functions/deploy"));
  assert.deepEqual(deploys.map((e) => e.query.slug), functionDirs);
  for (const d of deploys) {
    const name = d.query.slug, names = d.form.files.map((f) => f.name);
    assert.ok(d.form.metadataIsText, "metadata is a text field holding JSON");
    assert.equal(d.form.metadata.verify_jwt, false); assert.equal(d.form.metadata.name, name);
    assert.equal(d.form.metadata.entrypoint_path, `supabase/functions/${name}/index.ts`);
    assert.ok(names.includes(d.form.metadata.entrypoint_path), "the entry file is in the upload");
    const src = readFileSync(join(ROOT, "server/functions", name, "index.ts"), "utf8");
    assert.equal(d.form.files.find((f) => f.name.endsWith(`${name}/index.ts`)).text, src, "uploaded byte for byte");
    for (const m of src.matchAll(/from "\.\.\/(_shared\/[^"]+)"/g)) assert.ok(names.includes(`supabase/functions/${m[1]}`), `${name} uploads ${m[1]}`);
    assert.equal(new Set(names).size, names.length, "no file twice");
    for (const n of names) assert.ok(existsSync(join(ROOT, "server/functions", n.replace("supabase/functions/", ""))), `${n} is a real file`);
  }
  assert.ok(deploys.find((d) => d.query.slug === "spotme-train").form.files.some((f) => f.name.endsWith("_shared/standards.js")));
  assert.ok(deploys.find((d) => d.query.slug === "spotme-reminders").form.files.some((f) => f.name.endsWith("_shared/guard.ts")), "an import of an import comes along (cron.ts → guard.ts)");
  // reminders: read-only look, extensions on, the SAME key in Vault, the schedule from the file pointed at this project
  assert.equal(q[1].read_only, true); assert.match(q[1].query, /pg_available_extensions/);
  assert.match(q[2].query, /create extension if not exists pg_cron;[\s\S]*create extension if not exists pg_net with schema extensions;/);
  assert.deepEqual(q[3], { query: "select id from vault.decrypted_secrets where name = $1 limit 1", parameters: ["spotme_cron_key"] });
  assert.equal(q[4].query, "select vault.create_secret($1, $2, $3)"); assert.equal(q[4].parameters[0], secrets.CRON_KEY); assert.equal(q[4].parameters[1], "spotme_cron_key");
  assert.equal(S.vault.get("spotme_cron_key").value, secrets.CRON_KEY, "Vault and the function secret hold the same key");
  const block = SCHEMA.slice(SCHEMA.lastIndexOf("-- select cron.schedule(")).split("\n").map((l) => l.replace(/^-- ?/, "")).join("\n").trim();
  assert.equal(q[5].query, block.replace("https://<project-ref>.supabase.co", BASE), "the schedule is the block from schema.sql, nothing else");
  assert.ok(!q[5].query.includes(secrets.CRON_KEY) && !/<project-ref>/.test(q[5].query));
  // config: only the two public values changed
  const cfg = readFileSync(CFG, "utf8");
  assert.equal(cfg, CONFIG_ORIGINAL.replace('supabase: ""', `supabase: "${BASE}"`).replace('key: ""', `key: "${PUBLISHABLE}"`));
  assert.notEqual(cfg, CONFIG_ORIGINAL);
  assert.deepEqual(S.log.filter((e) => e.path.endsWith("/api-keys")).map((e) => e.query), [{}], "the public key is read without asking Supabase to reveal the private ones");
  // moderator
  assert.deepEqual(q[6].parameters, [MOD_EMAIL]); assert.deepEqual(q[7].parameters, [MOD_EMAIL]);
  assert.equal(q[6].read_only, undefined, "the member lookup runs as the owner role: a read-only role could be held back by row level security");
  assert.equal(S.lifters[0].role, "moderator");
  // verify: the public key only, never the access token, to the function address
  const [board, oldStyle] = S.log.filter((e) => e.path === "/functions/v1/spotme");
  assert.deepEqual(board.json, { action: "board" }); assert.equal(board.apikey, PUBLISHABLE); assert.equal(board.auth, "", "the documented call: the public key in apikey, no Authorization");
  assert.equal(oldStyle.auth, `Bearer ${PUBLISHABLE}`, "the second call checks the older page style");
  for (const e of S.log.filter((x) => !x.path.startsWith("/v1/"))) assert.ok(!e.raw.includes(TOKEN) && !e.auth.includes(TOKEN), "the access token never goes to the project address");
  assert.equal(q[8].read_only, true); assert.match(q[8].query, /relrowsecurity/);
  for (const part of [/FINISHED\. Every step in this run went through/, /the live board answers/, /row level security is on for all 3 tables/, /is now a moderator/, /commit .*config\.js and deploy/])
    assert.match(r.text, part);
  for (let n = 1; n <= 9; n++) assert.match(r.text, new RegExp(`^${n}\\. [^\\n]+\\n(?:   [^\\n]*\\n)*?   RESULT: `, "m"), `step ${n} ends with a one-line result`);
});

await test("running it again is harmless", async () => {
  const configAfterFirst = readFileSync(CFG, "utf8");      // same pretend project, same config copy as the test above
  S.log = [];
  const r = await run(["--apply", `--state=${STAMPED}`]);
  assert.equal(r.code, 0, r.text);
  assert.equal(S.log.filter((e) => e.method === "PATCH").length, 0, "sign-in settings were already right");
  assert.match(r.text, /nothing to change: all three were already right/);
  assert.equal(readFileSync(CFG, "utf8"), configAfterFirst); assert.match(r.text, /already has this project's address and public key/);
  const secrets = Object.fromEntries(S.log.find((e) => e.method === "POST" && e.path.endsWith("/secrets")).json.map((s) => [s.name, s.value]));
  assert.deepEqual(Object.keys(secrets), ["CRON_KEY"], "unchanged settings are not sent again; the key is renewed in both places");
  assert.notEqual(secrets.CRON_KEY, firstCronKey);
  assert.equal(S.vault.get("spotme_cron_key").value, secrets.CRON_KEY); assert.equal(S.vault.get("spotme_cron_key").made, "update");
  assert.equal(S.extensionsMade, 1, "extensions are not switched on twice");
  assert.ok(!sqlSent().some((b) => /update public\.lifters/.test(b.query)), "already a moderator"); assert.match(r.text, /already a moderator/);
  assert.equal(S.schemaRuns, 2); assert.equal(S.cron.length, 2); assert.equal(S.functions.get("spotme").version, 2);
  assert.equal(S.auth.uri_allow_list, `https://keep.example.com/**,${SITE},${SITE}/**`, "the allow-list did not grow");
});

await test("a 500 in the middle stops there, says which step, and how to carry on", async () => {
  fresh({ fail: [{ method: "POST", path: /\/functions\/deploy$/, status: 500, body: { message: "upstream exploded" } }] }); resetConfig();
  const r = await run(["--apply", `--state=${STAMPED}`]);
  assert.equal(r.code, 1);
  for (const part of [/STOPPED at step 5 \(functions\)/, /Supabase answered 500: upstream exploded/, /Steps before 5 are done and are safe to repeat/, /Nothing after it was started/,
    /node scripts\/setup-supabase\.mjs --apply --ref=abcdefghijklmnopqrst --only=secrets,functions,reminders,config,moderator,verify/,
    /npx supabase functions deploy spotme --remote=abcdefghijklmnopqrst --no-verify-jwt --use-api --yes/, /entrypoint = "\.\.\/server\/functions\/spotme\/index\.ts"/])
    assert.match(r.text, part);
  assert.equal(seq().at(-1), "POST /functions/deploy", "nothing was sent after the failure");
  assert.equal(S.log.filter((e) => e.path.endsWith("/functions/deploy")).length, 1);
  assert.equal(readFileSync(CFG, "utf8"), CONFIG_ORIGINAL); assert.equal(S.cron.length, 0);
  // a failing read in a dry run stops too, and says it changed nothing
  fresh({ fail: [{ method: "GET", path: /\/config\/auth$/, status: 503, body: { message: "try later" } }] });
  const dry = await run([`--state=${STAMPED}`]);
  assert.equal(dry.code, 1); assert.match(dry.text, /STOPPED at step 3 \(auth\)/); assert.match(dry.text, /503: try later/); assert.match(dry.text, /dry run: nothing was changed/);
});

await test("picking the project: the only one, the one named spot-me, --ref, or a list and stop", async () => {
  const two = (a, b) => [{ ref: "aaaaaaaaaaaaaaaaaaaa", name: a, region: "eu-west-2", status: "ACTIVE_HEALTHY" }, { ref: REF, name: b, region: "us-west-1", status: "ACTIVE_HEALTHY" }];
  fresh({ projects: two("blog", "shop") });
  const r = await run(["--only=project"]);
  assert.equal(r.code, 2);
  for (const part of [/blog\s+ref aaaaaaaaaaaaaaaaaaaa\s+region eu-west-2/, /shop\s+ref abcdefghijklmnopqrst\s+region us-west-1/, /--ref=<ref>/]) assert.match(r.text, part);
  assert.deepEqual(seq(), ["GET /v1/projects"]);
  fresh({ projects: two("blog", "Spot-Me") });
  assert.match((await run(["--only=project"])).text, /project "Spot-Me" \(ref abcdefghijklmnopqrst, region us-west-1\) is ready/);
  fresh({ projects: two("blog", "shop") });
  assert.match((await run(["--only=project", "--ref=aaaaaaaaaaaaaaaaaaaa"])).text, /project "blog" \(ref aaaaaaaaaaaaaaaaaaaa/);
  assert.equal((await run(["--only=project", "--ref=zzzzzzzzzzzzzzzzzzzz"])).code, 2);
  fresh({ projects: [] });
  const none = await run(["--only=project"]); assert.equal(none.code, 1); assert.match(none.text, /no project yet/);
  // a new project is still starting: wait for it (GET only)
  fresh({ statuses: ["COMING_UP", "COMING_UP", "ACTIVE_HEALTHY"] }); S.projects[0].status = "COMING_UP";
  const slow = await run(["--only=project"]);
  assert.equal(slow.code, 0, slow.text); assert.equal(S.polls, 3); assert.match(slow.text, /not ready yet \(COMING_UP\)/); assert.match(slow.text, /is ready/);
  fresh(); S.projects[0].status = "INACTIVE";
  const paused = await run(["--only=project"]); assert.equal(paused.code, 1); assert.match(paused.text, /paused/); assert.match(paused.text, /Restore project/);
  // bad usage
  for (const args of [["--nope"], ["--only=secrets,bogus"], ["--apply", "--offline"], ["--ref=NOT A REF"]]) {
    fresh(); const bad = await run(args); assert.equal(bad.code, 2, args.join(" ")); assert.equal(S.log.length, 0);
  }
});

await test("keys: the publishable key is made when missing; the anon key is the fallback; a private key is never written", async () => {
  const legacyOnly = [{ id: "anon", type: "legacy", name: "anon", api_key: ANON_JWT }, { id: "service_role", type: "legacy", name: "service_role", api_key: SERVICE_JWT }, { id: "k2", type: "secret", name: "default", api_key: SECRET_KEY }];
  fresh({ apiKeys: structuredClone(legacyOnly) }); resetConfig();
  let r = await run(["--apply", "--only=config"]);
  assert.equal(r.code, 0, r.text);
  assert.deepEqual(S.log.find((e) => e.method === "POST" && e.path.endsWith("/api-keys")).json, { type: "publishable", name: "default" });
  assert.ok(readFileSync(CFG, "utf8").includes(`key: "sb_publishable_${"New".repeat(10)}"`));
  // Supabase refuses to make one: use the anon key, and say so
  fresh({ apiKeys: structuredClone(legacyOnly), allowCreateKey: false }); resetConfig();
  r = await run(["--apply", "--only=config"]);
  assert.equal(r.code, 0, r.text); assert.match(r.text, /old-style anon key is used instead/);
  assert.equal(readFileSync(CFG, "utf8"), CONFIG_ORIGINAL.replace('supabase: ""', `supabase: "${BASE}"`).replace('key: ""', `key: "${ANON_JWT}"`));
  // --legacy-key asks for the anon key even when a publishable one exists
  fresh(); resetConfig();
  r = await run(["--apply", "--only=config", "--legacy-key"]);
  assert.equal(r.code, 0, r.text); assert.ok(readFileSync(CFG, "utf8").includes(`key: "${ANON_JWT}"`));
  // only private keys exist and none can be made: stop, write nothing
  fresh({ apiKeys: legacyOnly.slice(1), allowCreateKey: false }); resetConfig();
  r = await run(["--apply", "--only=config"]);
  assert.equal(r.code, 1); assert.match(r.text, /STOPPED at step 7 \(config\)/); assert.match(r.text, /Project Settings → API Keys/);
  assert.equal(readFileSync(CFG, "utf8"), CONFIG_ORIGINAL);
  // a config file with extra fields keeps every one of them
  fresh();
  writeFileSync(CFG, CONFIG_ORIGINAL.replace('key: ""', 'key: "old-key",\n  vapid: "BPublicPushKey", /* public */\n  extra: { a: 1, list: ["x"] }'));
  const before = readFileSync(CFG, "utf8");
  r = await run(["--apply", "--only=config"]);
  assert.equal(r.code, 0, r.text);
  assert.equal(readFileSync(CFG, "utf8"), before.replace('supabase: ""', `supabase: "${BASE}"`).replace('key: "old-key"', `key: "${PUBLISHABLE}"`));
  // a config file in a shape it does not know is left alone
  fresh(); writeFileSync(CFG, "export default { url: '' };\n");
  r = await run(["--apply", "--only=config"]);
  assert.equal(r.code, 1); assert.match(r.text, /STOPPED before step 1/); assert.equal(S.log.length, 0); assert.equal(readFileSync(CFG, "utf8"), "export default { url: '' };\n");
});

await test("the reminder key: one value in both places, or left alone", async () => {
  // a project without pg_cron: skipped with a plain note, and the run still succeeds
  fresh({ ext: { cron_available: false, cron_on: false, net_available: true, net_on: false, vault_on: true } }); resetConfig();
  let r = await run(["--apply", "--only=secrets,reminders"]);
  assert.equal(r.code, 0, r.text); assert.match(r.text, /RESULT: skipped: this project does not have pg_cron switched on/); assert.equal(S.cron.length, 0); assert.equal(S.vault.size, 0);
  // a project that won't take values separately: they go inside the statement, and it says so
  fresh({ rejectParams: true, rejectReadOnly: true });
  r = await run(["--apply", "--only=secrets,reminders,verify"]);
  assert.equal(r.code, 1, "verify has nothing to call yet in this run"); assert.match(r.text, /STOPPED at step 9/);
  assert.match(r.text, /inside the statement instead/); assert.match(r.text, /did not take the read-only flag/);
  assert.equal(r.text.split("\n").filter((l) => /read-only flag|inside the statement/.test(l)).length, 2, "each is said once");
  assert.equal(S.vault.get("spotme_cron_key").value, S.secrets.get("CRON_KEY")); assert.equal(S.cron.length, 1);
  // the owner's own key is used as given, in both places
  fresh();
  r = await run(["--apply", "--only=secrets,reminders"], { ...OWNER, CRON_KEY: CRON_GIVEN });
  assert.equal(r.code, 0, r.text); assert.equal(S.secrets.get("CRON_KEY"), CRON_GIVEN); assert.equal(S.vault.get("spotme_cron_key").value, CRON_GIVEN);
  // secrets on its own never changes the key (the Vault copy would go stale)
  S.log = [];
  r = await run(["--apply", "--only=secrets"]);
  assert.equal(r.code, 0, r.text); assert.equal(S.secrets.get("CRON_KEY"), CRON_GIVEN); assert.match(r.text, /CRON_KEY is left as it is/);
  assert.equal(changes().length, 0, "everything else was already right, so nothing is sent");
  // reminders on its own, with a key already in Vault: schedule again, leave the key
  S.log = [];
  r = await run(["--apply", "--only=reminders"]);
  assert.equal(r.code, 0, r.text); assert.equal(S.vault.get("spotme_cron_key").value, CRON_GIVEN); assert.equal(S.cron.length, 2);
  // reminders on its own with an empty Vault: no key to store, so stop and say how
  fresh();
  r = await run(["--apply", "--only=reminders"]);
  assert.equal(r.code, 1); assert.match(r.text, /--only=secrets,reminders/); assert.equal(S.cron.length, 0);
  // a key that is too short is refused before anything is sent
  fresh();
  r = await run(["--apply", "--only=secrets,reminders"], { ...OWNER, CRON_KEY: "short" });
  assert.equal(r.code, 1); assert.match(r.text, /at least 24 characters/); assert.equal(S.log.length, 0);
});

await test("no Resend key in the session: says where the owner adds it, and everything else goes through", async () => {
  fresh(); resetConfig();
  const { RESEND_API_KEY: _r, FROM_EMAIL: _f, ...noMail } = OWNER;
  const r = await run(["--apply", `--state=${STAMPED}`], noMail);
  assert.equal(r.code, 0, r.text);
  for (const part of [/RESEND_API_KEY is not in this session/, /Edge Functions → Secrets → Add new secret/, /Name: RESEND_API_KEY/, /https:\/\/supabase\.com\/dashboard\/project\/abcdefghijklmnopqrst\/functions\/secrets/, /Everything except email works without it/])
    assert.match(r.text, part);
  assert.deepEqual([...S.secrets.keys()].sort(), ["CRON_KEY", "MODERATOR_EMAIL", "SITE_URL"]);
  assert.match(r.text, /FINISHED/); assert.match(r.text, /Left for you:[\s\S]*RESEND_API_KEY/);
  // already added by hand in the dashboard: left alone, no nagging
  S.secrets.set("RESEND_API_KEY", RESEND); S.log = [];
  const again = await run(["--apply", "--only=secrets"], noMail);
  assert.match(again.text, /already there: RESEND_API_KEY/); assert.ok(!/Add new secret/.test(again.text)); assert.equal(S.secrets.get("RESEND_API_KEY"), RESEND);
});

await test("moderator: asks the owner to sign in first when there is no member row yet", async () => {
  fresh({ lifters: [] });
  let r = await run(["--apply", "--only=moderator"]);
  assert.equal(r.code, 0, r.text); assert.match(r.text, /Sign in on the site once, then run --only=moderator/);
  assert.ok(!sqlSent().some((b) => /update/.test(b.query)));
  fresh();
  const { MODERATOR_EMAIL: _m, ...noMod } = OWNER;
  r = await run(["--apply", "--only=moderator"], noMod);
  assert.equal(r.code, 0); assert.match(r.text, /MODERATOR_EMAIL is not set here/); assert.equal(sqlSent().length, 0);
});

await test("functions are discovered, not listed by hand, and bring every file they import", async () => {
  const dir = join(TMP, "fns");
  for (const d of ["_shared", "alpha", "beta", "notes"]) mkdirSync(join(dir, d), { recursive: true });
  writeFileSync(join(dir, "_shared/a.ts"), 'import { b } from "./b.ts";\nexport const a = () => b;\n');
  writeFileSync(join(dir, "_shared/b.ts"), "export const b = 1;\n");
  writeFileSync(join(dir, "_shared/unused.ts"), "export const nope = 1;\n");
  writeFileSync(join(dir, "alpha/index.ts"), 'import { createClient } from "npm:@supabase/supabase-js@2";\nimport {\n  a,\n} from "../_shared/a.ts";\nconst lazy = await import("./local.js");\nexport const esc = (t: unknown) => String(t ?? "").replace(/x/g, "./not-an-import");\n');
  writeFileSync(join(dir, "alpha/local.js"), "export default 1;\n");
  writeFileSync(join(dir, "beta/index.ts"), "Deno.serve(() => new Response('ok'));\n");
  writeFileSync(join(dir, "notes/readme.md"), "not a function\n");
  fresh();
  let r = await run(["--apply", "--only=functions", `--functions=${dir}`]);
  assert.equal(r.code, 0, r.text);
  const deploys = S.log.filter((e) => e.path.endsWith("/functions/deploy"));
  assert.deepEqual(deploys.map((d) => d.query.slug), ["alpha", "beta"]);
  assert.deepEqual(deploys[0].form.files.map((f) => f.name), ["supabase/functions/_shared/a.ts", "supabase/functions/_shared/b.ts", "supabase/functions/alpha/index.ts", "supabase/functions/alpha/local.js"]);
  assert.deepEqual(deploys[1].form.files.map((f) => f.name), ["supabase/functions/beta/index.ts"]);
  assert.match(r.text, /skipping notes \(no index\.ts\)/);
  // an import that points at nothing is caught before anything is sent
  writeFileSync(join(dir, "beta/index.ts"), 'import { gone } from "../_shared/gone.ts";\n');
  fresh();
  r = await run(["--apply", "--only=functions", `--functions=${dir}`]);
  assert.equal(r.code, 1); assert.match(r.text, /beta imports _shared\/gone\.ts, and that file is not there/); assert.match(r.text, /STOPPED before step 1/); assert.equal(S.log.length, 0);
  // Supabase keeps its own token check on: that would lock the site out, so it is an error
  writeFileSync(join(dir, "beta/index.ts"), "Deno.serve(() => new Response('ok'));\n");
  fresh({ fail: [{ method: "POST", path: /\/functions\/deploy$/, status: 201, body: { slug: "alpha", version: 1, verify_jwt: true } }] });
  r = await run(["--apply", "--only=functions", `--functions=${dir}`]);
  assert.equal(r.code, 1); assert.match(r.text, /kept its own sign-in check ON/);
});

await test("verify says plainly when the live path does not answer or a table is open", async () => {
  const live = () => { S.functions.set("spotme", { slug: "spotme", version: 1 }); writeFileSync(CFG, CONFIG_ORIGINAL.replace('key: ""', `key: "${PUBLISHABLE}"`)); };
  fresh(); live();
  let r = await run(["--apply", "--only=verify"]);
  assert.equal(r.code, 0, r.text); assert.match(r.text, /the live path answers: the board came back with 0 sessions/);
  assert.equal(S.log.find((e) => e.path === "/functions/v1/spotme").apikey, PUBLISHABLE, "the key comes from the config file when the config step did not run");
  // a project that refuses the public key as a Bearer token: verify passes, and says what the page must not do
  fresh({ rejectBearerKey: true }); live();
  r = await run(["--apply", "--only=verify"]);
  assert.equal(r.code, 0, r.text); assert.match(r.text, /turns away a call that sends the public key as the Bearer token \(401: Invalid JWT\)/); assert.match(r.text, /Left for you:[\s\S]*js\/api\.js/);
  fresh({ boardStatus: 500 }); live();
  r = await run(["--apply", "--only=verify"]);
  assert.equal(r.code, 1); assert.match(r.text, /STOPPED at step 9 \(verify\)/); assert.match(r.text, /The live board did not answer properly \(500: boom\)/); assert.match(r.text, /Edge Functions → spotme → Logs/);
  fresh(); writeFileSync(CFG, CONFIG_ORIGINAL.replace('key: ""', `key: "${PUBLISHABLE}"`));          // function never uploaded
  r = await run(["--apply", "--only=verify"]);
  assert.equal(r.code, 1); assert.match(r.text, /does not have a function called spotme/);
  fresh({ tables: [{ name: "lifters", rls: true }, { name: "workouts", rls: false }] }); live();
  r = await run(["--apply", "--only=verify"]);
  assert.equal(r.code, 1); assert.match(r.text, /Row level security is OFF on: workouts/);
  fresh(); resetConfig();
  r = await run(["--apply", "--only=verify"]);
  assert.equal(r.code, 1); assert.match(r.text, /has no public key yet/); assert.ok(!S.log.some((e) => e.path.startsWith("/functions/v1/")));
});

await test("no secret value ever appears in what the script prints", async () => {
  assert.ok(outputs.length > 40, "every run above is checked");
  assert.ok(cronKeysSeen.size >= 4 && cronKeysSeen.has(CRON_GIVEN), "the generated keys were really sent, so this check means something");
  const secret = { "the access token": TOKEN, "the Resend key": RESEND, "the service-role key": SERVICE_JWT, "the secret API key": SECRET_KEY, "the moderator's email": MOD_EMAIL };
  for (const k of cronKeysSeen) secret[`a CRON_KEY (${k.length} chars)`] = k;
  for (const [what, value] of Object.entries(secret)) for (const text of outputs) assert.ok(!text.includes(value), `${what} was printed:\n${text.split("\n").find((l) => l.includes(value))}`);
  for (const text of outputs) assert.ok(!/sb_secret_[A-Za-z0-9]{4}/.test(text) && !/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\./.test(text), "nothing shaped like a private key or a full token");
  assert.ok(outputs.some((t) => t.includes("CRON_KEY (a new random key, 43 characters)")), "the name and the length are what gets printed");
  assert.ok(outputs.some((t) => t.includes(`MODERATOR_EMAIL: set (${MOD_EMAIL.length} characters)`)));
});

await test("a server that echoes secrets back in its error still does not get them printed", async () => {
  // the whole request comes back in the error, long enough that the message gets cut short mid-secret
  fresh({ fail: [{ method: "POST", path: /\/secrets$/, status: 500, body: (e) => ({ message: `could not store ${JSON.stringify(e.json)} sent with ${e.auth} ` + "pad ".repeat(40) }) }] });
  let r = await run(["--apply", "--only=secrets,reminders"], { ...OWNER, CRON_KEY: CRON_GIVEN });
  assert.equal(r.code, 1); assert.match(r.text, /STOPPED at step 4 \(secrets\)/); assert.match(r.text, /could not store .*\[hidden\]/);
  for (const v of [TOKEN, RESEND, CRON_GIVEN, MOD_EMAIL, RESEND.slice(0, 12), CRON_GIVEN.slice(0, 16), TOKEN.slice(0, 12)]) assert.ok(!r.text.includes(v), `"${v}" got through`);
  // keys the script has not even read yet are caught by their shape
  fresh({ fail: [{ method: "PATCH", path: /\/config\/auth$/, status: 400, body: { message: `bad request (keys on file: ${SECRET_KEY} and ${SERVICE_JWT})` } }] });
  r = await run(["--apply", "--only=auth"]);
  assert.equal(r.code, 1); assert.match(r.text, /keys on file: sb_secret_\[hidden\] and \[hidden token\]/);
  // the SQL fallback puts the key inside the statement: a database error quoting the statement must not show it
  fresh({ rejectParams: true, fail: [{ method: "POST", path: /\/database\/query$/, when: (e) => /^select vault\.create_secret/.test(e.json.query) && !e.json.parameters, status: 400, body: (e) => ({ message: `ERROR in statement: ${e.json.query}` }) }] });
  r = await run(["--apply", "--only=secrets,reminders"]);
  assert.equal(r.code, 1, r.text); assert.match(r.text, /ERROR in statement: select vault\.create_secret\('\[hidden\]'/);
});

await test("the real js/config.js and the real check stamp were never touched", async () => {
  assert.equal(sha256(readFileSync(join(ROOT, "js/config.js"), "utf8")), realConfigBefore);
  assert.equal(existsSync(realState) ? readFileSync(realState, "utf8") : null, realStateBefore);
  assert.ok(statSync(TMP).isDirectory());
});

server.close();
rmSync(TMP, { recursive: true, force: true });
console.log(`setup: ${passed} tests passed`);
