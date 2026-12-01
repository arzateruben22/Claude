// Runs the real studio gate (owner sign-in mode, cron key, old shared key) against a fake Supabase Auth and request_log.
// Run: node scripts/security-tests/server-studio-gate.mjs . /tmp/gate-test
// Types are stripped and the Deno / supabase imports are pointed at stubs; the logic under test is the repo's own.
import fs from "node:fs";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";

const repo = process.argv[2];
const out = process.argv[3];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "_shared"), { recursive: true });

// ── the fake world ──
const rows = [];          // request_log
const sessions = new Map(); // token → user (what Supabase Auth would vouch for)
let getUserCalls = 0;
globalThis.__db = {
  auth: {
    async getUser(token) {
      getUserCalls++;
      const u = sessions.get(token);
      return u ? { data: { user: u }, error: null } : { data: { user: null }, error: { message: "invalid JWT" } };
    },
  },
  from(table) {
    const q = { filters: [] };
    const api = {
      insert(p) { for (const r of [].concat(p)) rows.push({ ...r, at: new Date().toISOString() }); return Promise.resolve({ data: null, error: null }); },
      select() { return api; },
      eq(k, v) { q.filters.push((r) => r[k] === v); return api; },
      gte(k, v) { q.filters.push((r) => r[k] >= v); return api; },
      lt(k, v) { q.filters.push((r) => r[k] < v); return api; },
      delete() { return api; },
      then(res, rej) { const n = rows.filter((r) => q.filters.every((f) => f(r))).length; return Promise.resolve({ count: n, data: [] }).then(res, rej); },
    };
    return api;
  },
};
const env = {};
globalThis.Deno = { env: { get: (k) => env[k] } };

const conv = (src) => stripTypeScriptTypes(src, { mode: "strip" })
  .replace(/from\s+"npm:@supabase\/supabase-js@2"/g, 'from "../stub-supabase.mjs"')
  .replace(/from\s+"(\.{1,2}\/[^"]+)\.ts"/g, 'from "$1.mjs"');
fs.writeFileSync(path.join(out, "stub-supabase.mjs"), "export const createClient = () => globalThis.__db;");
for (const f of ["guard", "studio"]) fs.writeFileSync(path.join(out, "_shared", f + ".mjs"), conv(fs.readFileSync(path.join(repo, "server/functions/_shared", f + ".ts"), "utf8")));
const { studioGate, cronGate, ownerMode, owners, claimsOf } = await import(pathToFileURL(path.join(out, "_shared/studio.mjs")).href);

// ── helpers ──
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
let n = 0;
const token = (claims = {}) => `${b64u({ alg: "ES256", typ: "JWT" })}.${b64u({ iss: "x", sub: "user-" + n, role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600, ...claims })}.sig${n++}`;
const one = [{ id: "f1", factor_type: "totp", status: "verified" }];
const signIn = (email, claims = {}, userExtra = {}) => { const t = token(claims); sessions.set(t, { id: "u" + n, email, email_confirmed_at: "2026-12-01T00:00:00Z", factors: one, ...userExtra }); return t; };
const req = (key, ip = 1) => new Request("https://x.test/f", { headers: { "x-studio-key": key ?? "", "cf-connecting-ip": "198.51.100." + ip } });
const missesFor = (ip) => rows.filter((r) => r.key === `studio:miss:198.51.100.${ip}`).length;

let pass = 0, fail = 0;
const t = (name, ok, extra = "") => { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  → " + extra : "")); };
const J = (x) => JSON.stringify(x);

// ═══ sign-in mode ═══
env.STUDIO_SIGNIN_EMAILS = " Evelyn@Example.com , ruben@example.com;";
t("mode is 'owner' when STUDIO_SIGNIN_EMAILS is set", ownerMode() === true);
t("emails are split, trimmed and lower-cased", J(owners()) === J(["evelyn@example.com", "ruben@example.com"]), J(owners()));

let tk = signIn("evelyn@example.com", { aal: "aal2" });
t("owner with the second step (aal2) is let in", (await studioGate(req(tk))) === null);
tk = signIn("EVELYN@example.com", { aal: "aal2" });
t("…whatever the capitals in the session's email", (await studioGate(req(tk))) === null);
tk = signIn("ruben@example.com", { aal: "aal2" });
t("a second listed owner is let in", (await studioGate(req(tk))) === null);

tk = signIn("evelyn@example.com", { aal: "aal1" });
let r = await studioGate(req(tk, 2));
t("owner with only the emailed code (aal1) is refused: second_step", r?.status === 401 && r.reason === "studio_key" && r.why === "second_step", J(r));
t("…and that is not counted as a wrong guess", missesFor(2) === 0);

tk = signIn("some.client@example.com", { aal: "aal2" });
r = await studioGate(req(tk, 3));
t("a signed-in CLIENT (even with their own second step) is refused: not_owner", r?.status === 403 && r.why === "not_owner", J(r));
t("…and that is counted", missesFor(3) === 1);

tk = signIn("evelyn@example.com", {});
r = await studioGate(req(tk, 4));
t("a session with no aal claim is refused (treated as aal1)", r?.status === 401 && r.why === "second_step", J(r));

const forged = token({ aal: "aal2" });      // looks right, but Supabase Auth never issued it
r = await studioGate(req(forged, 5));
t("a forged token is refused: sign_in", r?.status === 401 && r.why === "sign_in", J(r));
t("…and counted", missesFor(5) === 1);

const gone = signIn("evelyn@example.com", { aal: "aal2" });
sessions.delete(gone);                      // she signed that device out
r = await studioGate(req(gone, 6));
t("a device that was signed out is refused at once", r?.status === 401 && r.why === "sign_in", J(r));

const old = signIn("evelyn@example.com", { aal: "aal2", exp: Math.floor(Date.now() / 1000) - 5 });
const before = getUserCalls;
r = await studioGate(req(old, 7));
t("an expired token says 'expired' (the page refreshes and retries)", r?.status === 401 && r.why === "expired", J(r));
t("…without asking Supabase Auth and without counting a miss", getUserCalls === before && missesFor(7) === 0);
for (let i = 0; i < 12; i++) await studioGate(req(old, 7));
r = await studioGate(req(signIn("evelyn@example.com", { aal: "aal2" }), 7));
t("many expired tokens can never lock her out", r === null);

r = await studioGate(req("the-old-shared-key-that-used-to-work-1234", 8));
t("the old static key opens nothing in sign-in mode", r?.status === 401 && r.why === "sign_in", J(r));
env.STUDIO_KEY = "the-old-shared-key-that-used-to-work-1234";
r = await studioGate(req(env.STUDIO_KEY, 8));
t("…even when STUDIO_KEY is still set on the server", r?.status === 401, J(r));
r = await studioGate(req("", 9));
t("no credential at all is refused", r?.status === 401);

tk = signIn("evelyn@example.com", { aal: "aal2" }, { email_confirmed_at: null });
r = await studioGate(req(tk, 10));
t("an unconfirmed email is refused", r?.status === 401 && r.why === "sign_in", J(r));

// junk from one address is capped at 60 per quarter hour (load, not a lock: a token can't be guessed)
for (let i = 0; i < 60; i++) await studioGate(req("junk" + i, 11));
r = await studioGate(req("junk-again", 11));
t("after 60 junk tokens that address gets 429", r?.status === 429 && r.reason === "too_many_tries", J(r));
tk = signIn("evelyn@example.com", { aal: "aal2" });
t("another address is unaffected", (await studioGate(req(tk, 12))) === null);

// the account must have no second step but hers
tk = signIn("evelyn@example.com", { aal: "aal2" }, { factors: [...one, { id: "f2", factor_type: "totp", status: "verified" }] });
r = await studioGate(req(tk, 13));
t("a SECOND verified authenticator on the account shuts the door, even on a genuine aal2 session", r?.status === 403 && r.why === "extra_factor", J(r));
tk = signIn("evelyn@example.com", { aal: "aal2" }, { factors: [...one, { id: "f3", factor_type: "totp", status: "unverified" }] });
t("…but a half-finished (unverified) one does not", (await studioGate(req(tk, 14))) === null);
tk = signIn("evelyn@example.com", { aal: "aal2" }, { factors: [...one, { id: "f4", factor_type: "phone", status: "verified" }] });
r = await studioGate(req(tk, 15));
t("…and a verified authenticator of any other kind counts too", r?.status === 403 && r.why === "extra_factor", J(r));
env.STUDIO_MAX_FACTORS = "2";
tk = signIn("evelyn@example.com", { aal: "aal2" }, { factors: [...one, { id: "f2", factor_type: "totp", status: "verified" }] });
t("STUDIO_MAX_FACTORS=2 allows a deliberate backup authenticator", (await studioGate(req(tk, 16))) === null);
delete env.STUDIO_MAX_FACTORS;
tk = signIn("evelyn@example.com", { aal: "aal2" }, { factors: undefined });
r = await studioGate(req(tk, 17));
t("an aal2 session with no factor list from Supabase is refused (fail closed)", r?.status === 403 && r.why === "factor_check", J(r));
env.STUDIO_FACTOR_CHECK = "off";
t("…unless the check is switched off", (await studioGate(req(tk, 18))) === null);
delete env.STUDIO_FACTOR_CHECK;

t("claimsOf reads a token's claims", claimsOf(tk)?.aal === "aal2");
t("claimsOf refuses junk", claimsOf("nope") === null && claimsOf("a.b.c") === null && claimsOf("a..c") === null);

// ═══ the old shared key (no STUDIO_SIGNIN_EMAILS) ═══
delete env.STUDIO_SIGNIN_EMAILS;
rows.length = 0;
t("mode is 'key' when STUDIO_SIGNIN_EMAILS is not set", ownerMode() === false);
env.STUDIO_KEY = "correct horse battery staple 42";
t("the old key works", (await studioGate(req(env.STUDIO_KEY, 20))) === null);
r = await studioGate(req("wrong", 21));
t("a wrong key is refused", r?.status === 401 && r.reason === "studio_key", J(r));
for (let i = 0; i < 10; i++) await studioGate(req("guess" + i, 22));
t("ten misses lock that address: a wrong key, and even the right one, now get 429", (await studioGate(req("again", 22)))?.status === 429 && (await studioGate(req(env.STUDIO_KEY, 22)))?.status === 429);
t("a session token is no use in key mode", (await studioGate(req(signIn("evelyn@example.com", { aal: "aal2" }), 23)))?.status === 401);
env.STUDIO_KEY = "short";
t("a short STUDIO_KEY keeps it shut", (await studioGate(req("short", 24)))?.status === 401);

// ═══ the scheduled jobs ═══
rows.length = 0;
env.STUDIO_KEY = "studio-key-that-is-long-enough-1234";
delete env.CRON_KEY;
t("no CRON_KEY: the job may use STUDIO_KEY", (await cronGate(req(env.STUDIO_KEY, 30))) === null);
env.CRON_KEY = "cron-key-that-is-long-enough-5678-xyz";
t("with a CRON_KEY the job uses it", (await cronGate(req(env.CRON_KEY, 31))) === null);
t("…and STUDIO_KEY no longer starts the job", (await cronGate(req(env.STUDIO_KEY, 32)))?.status === 401);
t("a session token is no use to the job either", (await cronGate(req(signIn("evelyn@example.com", { aal: "aal2" }), 33)))?.status === 401);
env.STUDIO_SIGNIN_EMAILS = "evelyn@example.com";
t("the job's key doesn't open the dashboard's door in sign-in mode", (await studioGate(req(env.CRON_KEY, 34)))?.status === 401);
for (let i = 0; i < 10; i++) await cronGate(req("x" + i, 35));
t("ten wrong job keys lock that address", (await cronGate(req(env.CRON_KEY, 35)))?.status === 429);
env.CRON_KEY = "short";
env.STUDIO_KEY = "";
t("short or missing job keys keep it shut", (await cronGate(req("short", 36)))?.status === 401);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
