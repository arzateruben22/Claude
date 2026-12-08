// Runs the real studio gate, calendar-feed handler and emailToken against a fake database.
// Run: node scripts/security-tests/server-calendar-prefs.mjs . /tmp/cal-test
// Types are stripped and the Deno / supabase imports are pointed at stubs; the logic under test is the repo's own.
import fs from "node:fs";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";
import { pathToFileURL } from "node:url";

const repo = process.argv[2];
const out = process.argv[3];
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "_shared"), { recursive: true });
fs.mkdirSync(path.join(out, "calendar-feed"), { recursive: true });

// ── the fake world ──
const rows = []; // request_log
let bookings = [{ id: "b1", date: "2099-01-01", start_min: 600, dur_min: 60, services: ["x"], guest_name: "Eve, Jr;\r\nATTENDEE:evil", client_id: null }];
globalThis.__db = {
  from(table) {
    const q = { table, filters: [], op: null, payload: null, head: false };
    const api = {
      insert(p) { for (const r of [].concat(p)) rows.push({ ...r, at: new Date().toISOString() }); return Promise.resolve({ data: null, error: null }); },
      select(_c, opts) { q.op = "select"; q.head = !!opts?.head; return api; },
      eq(k, v) { q.filters.push((r) => r[k] === v); return api; },
      gte(k, v) { q.filters.push((r) => r[k] >= v); return api; },
      lt(k, v) { q.filters.push((r) => r[k] < v); return api; },
      in() { return api; },
      delete() { q.op = "delete"; return api; },
      then(res, rej) {
        if (table === "request_log") { const n = rows.filter((r) => q.filters.every((f) => f(r))).length; return Promise.resolve({ count: n, data: [] }).then(res, rej); }
        return Promise.resolve({ data: bookings, count: bookings.length }).then(res, rej);
      },
    };
    return api;
  },
};
const env = {};
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (h) => { globalThis.__handler = h; } };

// ── transpile the real files into the harness dir ──
const stub = `export const createClient = () => globalThis.__db;`;
fs.writeFileSync(path.join(out, "stub-supabase.mjs"), stub);
const conv = (src, rel) => {
  let js = stripTypeScriptTypes(src, { mode: "strip" });
  js = js.replace(/from\s+"npm:@supabase\/supabase-js@2"/g, `from "${rel}stub-supabase.mjs"`);
  js = js.replace(/from\s+"(\.{1,2}\/[^"]+)\.ts"/g, 'from "$1.mjs"');
  return js;
};
const copy = (from, to, rel) => fs.writeFileSync(path.join(out, to), conv(fs.readFileSync(path.join(repo, "server/functions", from), "utf8"), rel));
copy("_shared/guard.ts", "_shared/guard.mjs", "../");
copy("_shared/studio.ts", "_shared/studio.mjs", "../");
copy("_shared/contacts.ts", "_shared/contacts.mjs", "../");
fs.writeFileSync(path.join(out, "_shared/catalog.mjs"), `export const CATALOG = { x: { name: "Facial, Deluxe" } };`);
copy("_shared/service-settings.ts", "_shared/service-settings.mjs", "../");   // the feed uses the names she gave her services
copy("calendar-feed/index.ts", "calendar-feed/index.mjs", "../");

// contacts.ts may import other shared files: stub whatever it needs
const contacts = fs.readFileSync(path.join(out, "_shared/contacts.mjs"), "utf8");
for (const m of contacts.matchAll(/from\s+"(\.\/[^"]+)\.mjs"/g)) {
  const f = path.join(out, "_shared", m[1].replace("./", "") + ".mjs");
  if (!fs.existsSync(f)) { try { copy("_shared/" + m[1].replace("./", "") + ".ts", "_shared/" + m[1].replace("./", "") + ".mjs", "../"); } catch { fs.writeFileSync(f, ""); } }
}

const { studioGate } = await import(pathToFileURL(path.join(out, "_shared/studio.mjs")).href);
const { emailToken } = await import(pathToFileURL(path.join(out, "_shared/contacts.mjs")).href);
await import(pathToFileURL(path.join(out, "calendar-feed/index.mjs")).href);

let pass = 0, fail = 0;
const t = (name, ok, extra = "") => { (ok ? pass++ : fail++); console.log((ok ? "PASS " : "FAIL ") + name + (extra ? "  → " + extra : "")); };
const req = (headers = {}, url = "https://x.test/f") => new Request(url, { headers });
const ip = (n) => ({ "cf-connecting-ip": "203.0.113." + n });

// ── studio gate ──
env.STUDIO_KEY = "correct horse battery staple 42";
t("right key gets in", (await studioGate(req({ ...ip(1), "x-studio-key": env.STUDIO_KEY }))) === null);
let r = await studioGate(req({ ...ip(2), "x-studio-key": "nope" }));
t("wrong key is 401", r?.status === 401 && r.reason === "studio_key", JSON.stringify(r));
t("no key is 401", (await studioGate(req(ip(3))))?.status === 401);
for (let i = 0; i < 9; i++) await studioGate(req({ ...ip(4), "x-studio-key": "guess" + i }));
r = await studioGate(req({ ...ip(4), "x-studio-key": "guess10" }));
t("the 10th miss still answers 401", r?.status === 401);
r = await studioGate(req({ ...ip(4), "x-studio-key": "guess11" }));
t("after 10 misses the address gets 429", r?.status === 429 && r.reason === "too_many_tries", JSON.stringify(r));
r = await studioGate(req({ ...ip(4), "x-studio-key": env.STUDIO_KEY }));
t("…and even the RIGHT key is refused from that address", r?.status === 429);
t("another address is unaffected", (await studioGate(req({ ...ip(5), "x-studio-key": env.STUDIO_KEY }))) === null);
env.STUDIO_KEY = "short";
t("a short STUDIO_KEY keeps everything shut", (await studioGate(req({ ...ip(6), "x-studio-key": "short" })))?.status === 401);
env.STUDIO_KEY = "correct horse battery staple 42";

// ── calendar feed ──
const feed = (tok, n) => globalThis.__handler(req(ip(n), "https://x.test/calendar-feed" + (tok === undefined ? "" : "?t=" + encodeURIComponent(tok))));
env.CALENDAR_TOKEN = "";
t("empty CALENDAR_TOKEN + empty ?t= is refused (was open before)", (await feed("", 10)).status === 403);
env.CALENDAR_TOKEN = "tooShort123";
t("a short CALENDAR_TOKEN keeps the feed shut", (await feed("tooShort123", 11)).status === 403);
env.CALENDAR_TOKEN = "a-long-random-calendar-token-0123456789";
t("no token → 403", (await feed(undefined, 12)).status === 403);
t("wrong token (same length) → 403", (await feed("b-long-random-calendar-token-0123456789", 12)).status === 403);
const ok = await feed(env.CALENDAR_TOKEN, 13);
const body = await ok.text();
t("right token → 200 calendar", ok.status === 200 && body.includes("BEGIN:VCALENDAR"));
t("a client name can't add lines to the feed", !/\r\nATTENDEE:evil/.test(body) && body.includes("Eve\\, Jr\\;\\nATTENDEE:evil"), JSON.stringify(body.split("\r\n").find((l) => l.startsWith("SUMMARY"))));
t("service names with commas are escaped", body.includes("Facial\\, Deluxe"));
for (let i = 0; i < 10; i++) await feed("wrong" + i, 14);
t("10 wrong tokens → that address gets 429", (await feed("wrong", 14)).status === 429);
t("…even with the right token", (await feed(env.CALENDAR_TOKEN, 14)).status === 429);
t("another address still works", (await feed(env.CALENDAR_TOKEN, 15)).status === 200);

// ── unsubscribe token ──
delete env.PREFS_SECRET; delete env.STUDIO_KEY;
t("no secret at all → emailToken is empty (no forgeable links)", (await emailToken("a@b.co")) === "");
env.STUDIO_KEY = "short";
t("a short secret → emailToken is empty", (await emailToken("a@b.co")) === "");
env.PREFS_SECRET = "a-proper-long-prefs-secret-0123456789";
const tk = await emailToken("A@B.co");
t("a real secret → 32-hex token", /^[0-9a-f]{32}$/.test(tk));
t("token is stable across case", tk === (await emailToken("a@b.co")));
t("token differs per email", tk !== (await emailToken("c@d.co")));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
