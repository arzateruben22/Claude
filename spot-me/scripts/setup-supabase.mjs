#!/usr/bin/env node
// Spot Me: "Connect it for real". Sets up the Supabase project the site talks to, step by step.
//
//   node scripts/check-schema.mjs --db=postgres://...     first: try the schema on a scratch Postgres (writes a stamp)
//   node scripts/setup-supabase.mjs                       dry run (the default): shows every step, changes nothing
//   node scripts/setup-supabase.mjs --apply               does it
//
// In the cloud session start the line with NODE_USE_ENV_PROXY=1 (Node's own fetch only goes through the session's
// network proxy when that is set; this script never sets a proxy itself):
//   NODE_USE_ENV_PROXY=1 MODERATOR_EMAIL=you@example.com node scripts/setup-supabase.mjs --apply
//
// The steps (each one is safe to run again):
//   1 project    find the project, wait until it is ready
//   2 schema     run server/schema.sql (refused unless check-schema.mjs passed for this exact file)
//   3 auth       email sign-in on; the site address and the allowed return addresses
//   4 secrets    the settings the functions read: SITE_URL, MODERATOR_EMAIL (+ FROM_EMAIL, RESEND_API_KEY, REMIND_HOURS if given)
//   5 functions  upload every folder under server/functions (not _shared), with the function checking sign-in itself
//   6 reminders  CRON_KEY into the function settings and Vault, one right after the other (the key already in Vault is
//                reused, so a second run changes nothing), then the schedule block from the bottom of server/schema.sql
//   7 config     read the project's public key and write it, with the project address, into js/config.js
//   8 moderator  give MODERATOR_EMAIL the moderator role (once that person has signed in on the site)
//   9 verify     ask the live board for its sessions, and confirm row level security is on for every table
//
// Options:
//   --apply                 do it (without this nothing is changed; only GET requests are made, to read what is there)
//   --offline               no requests at all: just print the plan
//   --ref=<project ref>     which project: its 20 small letters (otherwise: the only one, or the one named spot-me)
//   --only=a,b  --skip=a,b  choose steps by name (project always runs: the others need it)
//   --schema-unchecked      send the schema even though check-schema.mjs has not passed for it
//   --legacy-key            put the old-style anon key in js/config.js instead of the publishable key
//   --config=<file>         write this file instead of js/config.js      --state=<file>   where the check stamp lives
//   --functions=<folder>    where the functions are (default server/functions)   --wait=<seconds>   how long to wait for the project
//
// Read from the environment (values are never printed: only the name and the length):
//   SUPABASE_ACCESS_TOKEN   your Supabase access token. In the cloud session it is added on the way out by the
//                           network proxy and never enters the sandbox, so when it is unset a placeholder is sent.
//   SITE_URL                the live site (default https://spot-me.arzateruben22.workers.dev)
//   MODERATOR_EMAIL         where reports go, and who becomes a moderator
//   CRON_KEY                optional: 24+ letters, digits, - or _. Left out: the one in Vault is kept, or a new random one is
//                           made, and either way it goes into both places it lives.
//   FROM_EMAIL, RESEND_API_KEY, REMIND_HOURS   optional: only set when present here
//   SUPABASE_API_URL        default https://api.supabase.com (tests point it at a mock)
//   SUPABASE_PROJECT_URL    default https://<ref>.supabase.co
//
// Node 22 built-ins only, no npm packages. Exit: 0 ok, 1 a step failed, 2 bad usage.

import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { dirname, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const ME = "node scripts/setup-supabase.mjs";
const STEP_IDS = ["project", "schema", "auth", "secrets", "functions", "reminders", "config", "moderator", "verify"];
const TITLES = {
  project: "Find the project and wait until it is ready",
  schema: "Database: run server/schema.sql",
  auth: "Sign-in: email on, and links come back to the site",
  secrets: "The settings the functions read (secrets)",
  functions: "Upload the server functions",
  reminders: "Hourly reminder emails",
  config: "Point the site at the project (js/config.js)",
  moderator: "Make the owner a moderator",
  verify: "Check that the live path answers",
};

class Stop extends Error { constructor(message, code = 1) { super(message); this.code = code; } }

// ── never print a secret ──
const hidden = new Set();
const hide = (v) => {
  if (typeof v === "string" && v.length >= 6) {
    hidden.add(v);
    hidden.add(v.replace(/'/g, "''"));            // as it would look inside SQL quotes
    hidden.add(JSON.stringify(v).slice(1, -1));   // as it would look inside a JSON string an error message echoes
  }
  return v;
};
function scrub(text) {
  let s = String(text);
  for (const v of [...hidden].sort((a, b) => b.length - a.length)) s = s.split(v).join("[hidden]");
  return s
    .replace(/sb_secret_[A-Za-z0-9_\-·•*.]+/g, "sb_secret_[hidden]")
    .replace(/\bsbp_[A-Za-z0-9_]{8,}/g, "sbp_[hidden]")
    .replace(/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g, "[hidden token]")
    .replace(/\bre_[A-Za-z0-9_]{16,}/g, "re_[hidden]");
}
const say = (line = "") => process.stdout.write(scrub(line) + "\n");
const len = (v) => `${String(v).length} characters`;
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rel = (p) => { const r = relative(process.cwd(), p); return r && !r.startsWith("..") ? r : p; };

// ── options ──
const opt = {
  apply: false, offline: false, ref: "", only: null, skip: new Set(), schemaUnchecked: false, legacyKey: false, wait: 300,
  config: resolve(ROOT, "js/config.js"), state: resolve(HERE, ".setup-state.json"), functions: resolve(ROOT, "server/functions"),
  schema: resolve(ROOT, "server/schema.sql"),
};
function usage(why) {
  throw new Stop(`${why}\n\nUse it like this:\n  ${ME}                 dry run: shows every step, changes nothing\n  ${ME} --apply         does it\n  ${ME} --offline       prints the plan without any request\nSteps for --only= and --skip=: ${STEP_IDS.join(", ")}\nThe top of scripts/setup-supabase.mjs lists every option.`, 2);
}
function readOptions(argv) {
  const steps = (v, flag) => {
    const names = v.split(",").map((s) => s.trim()).filter(Boolean);
    const bad = names.filter((n) => !STEP_IDS.includes(n));
    if (!names.length || bad.length) usage(`${flag} needs step names. I don't know: ${bad.join(", ") || "(nothing given)"}.`);
    return new Set(names);
  };
  for (const a of argv) {
    const i = a.indexOf("="); const k = i < 0 ? a : a.slice(0, i); const v = i < 0 ? "" : a.slice(i + 1);
    if (a === "--apply") opt.apply = true;
    else if (a === "--offline") opt.offline = true;
    else if (a === "--schema-unchecked") opt.schemaUnchecked = true;
    else if (a === "--legacy-key") opt.legacyKey = true;
    else if (k === "--ref" && /^[a-z]{20}$/.test(v)) opt.ref = v;
    else if (k === "--ref") usage(`--ref has to be the project's reference: exactly 20 small letters (a to z, no digits), as in its dashboard address supabase.com/dashboard/project/<ref>. "${v}" is ${v.length} characters${/[^a-z]/.test(v) ? " and has something other than a to z" : ""}.`);
    else if (k === "--only") opt.only = steps(v, "--only");
    else if (k === "--skip") opt.skip = steps(v, "--skip");
    else if (k === "--config" && v) opt.config = resolve(v);
    else if (k === "--state" && v) opt.state = resolve(v);
    else if (k === "--functions" && v) opt.functions = resolve(v);
    else if (k === "--wait" && /^\d+$/.test(v)) opt.wait = Number(v);
    else if (a === "--help" || a === "-h") { say(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 46).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(0); }
    else usage(`I don't know the option "${a}".`);
  }
  if (opt.apply && opt.offline) usage("--apply and --offline can't go together: offline never sends anything.");
}
const selected = (id) => id === "project" || ((!opt.only || opt.only.has(id)) && !opt.skip.has(id));

// ── what the environment gives us ──
const env = process.env;
const API = (env.SUPABASE_API_URL || "https://api.supabase.com").replace(/\/+$/, "");
const TOKEN_GIVEN = !!env.SUPABASE_ACCESS_TOKEN;
const TOKEN = hide(env.SUPABASE_ACCESS_TOKEN || "") || ("sbp_" + "0".repeat(40));   // the placeholder is not a secret
const SITE_URL = (env.SITE_URL || "https://spot-me.arzateruben22.workers.dev").trim().replace(/\/+$/, "");
const MOD = hide((env.MODERATOR_EMAIL || "").trim());
const RESEND = hide(env.RESEND_API_KEY || "");
const FROM = (env.FROM_EMAIL || "").trim();
const REMIND = (env.REMIND_HOURS || "").trim();
const CRON_GIVEN = hide(env.CRON_KEY || "");
const POLL_MS = Number(env.SETUP_POLL_MS) || 5000;
const DRY = () => !opt.apply;

const TOKEN_HELP = `Supabase did not accept the access token (it answered 401).
What to do:
  1. Open supabase.com, tap your picture (top right) → Account preferences → Access Tokens → Generate new token.
     Name it spot-me and copy it. (An old token may have been deleted or have run out.)
  2. In the cloud session: tell Claude "done". It opens a secure form for api.supabase.com: paste the token there,
     never into the chat. On your own computer instead:  export SUPABASE_ACCESS_TOKEN=<the token>
  3. Run the same command again. Nothing was changed by this run after the point where it stopped.`;

// ── requests ──
async function api(method, path, { body, form, query, timeout = 60000 } = {}) {
  if (opt.offline) throw new Stop("(bug) a request was about to be made in --offline mode");
  if (method !== "GET" && DRY()) throw new Stop("(bug) a changing request was about to be made in a dry run");
  const url = API + path + (query ? "?" + new URLSearchParams(query) : "");
  const headers = { Authorization: `Bearer ${TOKEN}`, Accept: "application/json" };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  for (let attempt = 1; ; attempt++) {
    let res, text;
    try {
      // redirect "manual": a request that carries a secret is never sent on to another address.
      res = await fetch(url, { method, headers, body: payload, redirect: "manual", signal: AbortSignal.timeout(timeout) });
      text = await res.text();
    } catch (e) {
      throw new Stop(`Could not reach ${new URL(url).host} (${whyNot(e)}).
If this is the cloud session: that address has to be on the session's allowed list, and the command has to start with NODE_USE_ENV_PROXY=1.
If this is your own computer: check the internet connection and try again.`);
    }
    if (res.status >= 300 && res.status < 400) throw new Stop(movedAway(url, res));
    if (res.status === 429 && attempt < 4) { await sleep(Math.min(30, Number(res.headers.get("retry-after")) || 2 * attempt) * 1000); continue; }
    let json; try { json = text ? JSON.parse(text) : null; } catch (_e) { json = undefined; }
    return { status: res.status, ok: res.status >= 200 && res.status < 300, text, json };
  }
}
const movedAway = (url, res) => `${new URL(url).host} answered with a move to another address (${res.status}${res.headers.get("location") ? " to " + scrub(safeHost(res.headers.get("location"), url)) : ""}), so nothing was sent on.
${new URL(url).host.endsWith(".supabase.co") ? "Check the project address (SUPABASE_PROJECT_URL, if you set it)." : "Check SUPABASE_API_URL, if you set it: the right address is https://api.supabase.com."}`;
const safeHost = (loc, base) => { try { return new URL(loc, base).host; } catch (_e) { return "an address it did not say clearly"; } };
const whyNot = (e) => scrub(e?.cause?.code || e?.cause?.message || e?.message || "network error").replace(/\s+/g, " ").slice(0, 120);
const short = (res) => {
  const j = res.json;
  const m = (j && typeof j === "object" && !Array.isArray(j) && (j.message || j.error || j.msg)) || res.text || "(no message)";
  if (typeof m === "string" && m.trimStart().startsWith("<")) return "(a web page instead of an answer)";
  return scrub(typeof m === "string" ? m : JSON.stringify(m)).replace(/\s+/g, " ").trim().slice(0, 300);   // hide first, shorten second
};
function bad(res, what) {
  if (res.status === 401) throw new Stop(TOKEN_HELP);
  const hint = res.status === 403 ? "\n(403 means the token is not allowed to do this, or, in the cloud session, that the address is not on the allowed list.)"
    : res.status === 404 ? "\n(404 means Supabase does not know this address: the project reference may be wrong, or Supabase has changed this part of its API.)"
    : res.status === 429 ? "\n(429 means Supabase wants fewer requests for a while: wait two minutes, then run the line below.)"
    : res.status >= 500 ? "\n(A 5xx answer means a problem on Supabase's side, not yours: wait a few minutes, check status.supabase.com, then run the line below. Every step is safe to repeat.)" : "";
  throw new Stop(`${what} did not work. Supabase answered ${res.status}: ${short(res)}${hint}`);
}
/** A read (GET). Allowed in a dry run. */
async function read(path, what, query) {
  const res = await api("GET", path, { query });
  say(`   read        GET ${path}${query ? "?" + new URLSearchParams(query) : ""} → ${res.status}`);
  if (!res.ok) bad(res, what);
  return res.json;
}
/** A change. In a dry run it is only printed. */
async function change(method, path, summary, what, { body, form, query, timeout } = {}) {
  const shown = `${method} ${path}${query ? "?" + new URLSearchParams(query) : ""}`;
  if (DRY()) { say(`   would send  ${shown}  ${summary}`); return null; }
  const res = await api(method, path, { body, form, query, timeout });
  say(`   sent        ${shown}  ${summary} → ${res.status}`);
  if (!res.ok) bad(res, what);
  return res;
}
/** SQL through the Management API. Values always travel in "parameters", never written into the statement. */
async function sql(ctx, query, summary, what, { params, readOnly = false, rows = readOnly, timeout } = {}) {
  const path = `/v1/projects/${ctx.ref}/database/query`;
  if (DRY()) { say(`   would send  POST ${path}  ${summary}`); return null; }
  const body = { query };
  if (params) body.parameters = params;
  if (readOnly) body.read_only = true;
  const res = await api("POST", path, { body, timeout });
  say(`   sent        POST ${path}  ${summary} → ${res.status}`);
  if (!res.ok) {
    // "parameters" and "read_only" are in Supabase's API description. If an answer ever names one of them as the
    // problem, stop and say so: the values are never retried inside the statement text instead.
    const field = res.status === 400 && (params || readOnly) ? (/\bparameters\b/i.test(res.text) && params ? "parameters" : /\bread_only\b/i.test(res.text) && readOnly ? "read_only" : "") : "";
    if (field) throw new Stop(`${what} did not work. Supabase answered 400 and its message mentions "${field}": ${short(res)}
This script sends ${field === "parameters" ? "values (an email address, the reminder key) separately from the SQL, so they never end up in the statement text or the project's logs" : "this question with the read-only flag on"}.
If Supabase no longer takes "${field}" on its database/query call, this step has to be done by hand: tell Claude, or check the call against Supabase's current API notes.`);
    bad(res, what);
  }
  // Supabase's own command-line tool counts only 201 as "the query ran"; anything else is not guessed about.
  if (res.status !== 201) throw new Stop(`${what}: Supabase answered ${res.status} instead of the usual 201 for a database query (${short(res)}), so this script can't tell whether it ran. Its API may have changed: check the "database/query" call against Supabase's current API notes. Every step is safe to repeat.`);
  if (rows && !Array.isArray(res.json)) throw new Stop(`${what}: Supabase's answer was not a list of rows, which is what this script reads. Its API may have changed: check the "database/query" call against Supabase's current API notes.`);
  return Array.isArray(res.json) ? res.json : [];
}
/** Supabase lists each function secret with a fingerprint of its value and does not say how it is made. A SHA-256 of
 *  the value is what this script recognises; anything else is "unknown" (changed, or fingerprinted another way). */
function sameSecret(there, name, value) {
  if (!there.has(name)) return "missing";
  const listed = there.get(name);
  return listed && (listed === sha256(value) || listed === value) ? "same" : "unknown";
}
const truthy = (v) => v === true || v === "t" || v === "true" || v === 1;

// ── local files ──
function readState() { try { return JSON.parse(readFileSync(opt.state, "utf8")); } catch (_e) { return {}; } }

/** The schedule block: the commented-out SQL at the bottom of the schema. Read from the file, never copied here. */
function scheduleBlock(schema) {
  const lines = schema.split("\n");
  let start = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^\s*--\s*select\s+cron\.schedule\s*\(/i.test(lines[i])) { start = i; break; }
  if (start < 0) return null;
  const out = [];
  for (let i = start; i < lines.length && /^\s*--/.test(lines[i]); i++) out.push(lines[i].replace(/^\s*--\s?/, ""));
  const text = out.join("\n").trim();
  return {
    text, line: start + 1,
    job: text.match(/cron\.schedule\s*\(\s*'([^']+)'/i)?.[1] || "",
    when: text.match(/cron\.schedule\s*\(\s*'[^']+'\s*,\s*'([^']+)'/i)?.[1] || "",
    vaultName: text.match(/decrypted_secrets\s+where\s+name\s*=\s*'([^']+)'/i)?.[1] || "",
  };
}
function fillSchedule(block, ref, projectUrl) {
  let s = block.text;
  s = s.includes("https://<project-ref>.supabase.co") ? s.split("https://<project-ref>.supabase.co").join(projectUrl) : s.split("<project-ref>").join(ref);
  return s;
}

/** Every function folder (anything with an index.ts, not _shared) and every file it pulls in by a relative import. */
const IMPORTS = /(?:import|export)\s+(?:type\s+)?(?:{[^{}]+}|.*?)\s*(?:from)?\s*['"](.*?)['"]|import\(\s*(?:"([^"\r\n]*)"|'([^'\r\n]*)')\s*[,)]/gi;
const UPLOAD_ROOT = "supabase/functions/";   // the names the files carry in the upload: the layout Supabase's own tool sends
function findFunctions() {
  const root = opt.functions;
  if (!existsSync(root)) throw new Stop(`The functions folder is not there: ${rel(root)}`);
  const found = [], skipped = [];
  for (const name of readdirSync(root).sort()) {
    const dir = resolve(root, name);
    if (!statSync(dir).isDirectory() || name.startsWith("_") || name.startsWith(".")) continue;
    const entry = resolve(dir, "index.ts");
    if (!existsSync(entry)) { skipped.push(`${name} (no index.ts)`); continue; }
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) throw new Stop(`The function folder "${name}" can't be uploaded under that name: use letters, digits, - and _ only, starting with a letter.`);
    const files = new Map(), todo = [entry];
    while (todo.length) {
      const file = todo.pop();
      const key = relative(root, file).split("\\").join("/");
      if (files.has(key)) continue;
      if (key.startsWith("..")) throw new Stop(`${name} imports a file outside ${rel(root)}: ${rel(file)}. Move it under _shared.`);
      if (!existsSync(file)) throw new Stop(`${name} imports ${key}, and that file is not there.`);
      const bytes = readFileSync(file);
      files.set(key, bytes);
      IMPORTS.lastIndex = 0;
      for (const m of bytes.toString("utf8").matchAll(IMPORTS)) {
        const spec = (m[1] ?? m[2] ?? m[3] ?? "").trim();
        if (!spec.startsWith("./") && !spec.startsWith("../")) continue;       // npm: and node: are fetched by Supabase
        if (!spec.slice(spec.lastIndexOf("/") + 1).includes(".")) continue;
        todo.push(resolve(dirname(file), spec));
      }
    }
    const list = [...files].map(([path, bytes]) => ({ path: UPLOAD_ROOT + path, bytes })).sort((a, b) => (a.path < b.path ? -1 : 1));
    const size = list.reduce((n, f) => n + f.bytes.length, 0);
    if (size > 5 * 1024 * 1024) throw new Stop(`${name} is ${(size / 1048576).toFixed(1)} MB with its imports. Supabase takes at most 5 MB per function.`);
    found.push({ name, entry: UPLOAD_ROOT + name + "/index.ts", files: list, size });
  }
  return { found, skipped };
}

/** js/config.js with the two public values swapped in and every other character left alone. */
function rewriteConfig(text, url, key) {
  const open = text.search(/SPOTME_CONFIG\s*=\s*\{/);
  if (open < 0) throw new Stop(`${rel(opt.config)} does not have the "window.SPOTME_CONFIG = { ... }" block this script knows, so it was left alone. Put the project address and the public key in by hand.`);
  const close = text.indexOf("};", open);
  const head = text.slice(0, open), block = text.slice(open, close < 0 ? text.length : close), tail = close < 0 ? "" : text.slice(close);
  let out = block;
  for (const [field, value] of [["supabase", url], ["key", key]]) {
    const re = new RegExp(`(\\b${field}\\s*:\\s*)(?:"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*')`, "g");
    const hits = out.match(re) || [];
    if (hits.length !== 1) throw new Stop(`${rel(opt.config)} should have exactly one "${field}:" line with a quoted value; it has ${hits.length}. It was left alone.`);
    out = out.replace(re, (_m, lead) => lead + JSON.stringify(value));
  }
  const next = head + out + tail;
  // Belt and braces: load both versions and make sure nothing but the two values moved.
  const load = (src) => { const w = {}; new Function("window", src)(w); return w.SPOTME_CONFIG; };
  let before, after;
  try { before = load(text); after = load(next); } catch (e) { throw new Stop(`${rel(opt.config)} could not be read as a settings file (${e.message}). It was left alone.`); }
  const rest = (o) => JSON.stringify(Object.fromEntries(Object.entries(o || {}).filter(([k]) => k !== "supabase" && k !== "key")));
  if (!after || after.supabase !== url || after.key !== key || rest(before) !== rest(after)) throw new Stop(`Rewriting ${rel(opt.config)} would have changed more than the two public values, so it was left alone.`);
  return next;
}
const diffLines = (a, b) => {
  const x = a.split("\n"), y = b.split("\n"), out = [];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) { if (x[i] !== undefined) out.push(`     - ${x[i]}`); if (y[i] !== undefined) out.push(`     + ${y[i]}`); }
  return out;
};
const peek = (key) => (key.length > 26 ? `${key.slice(0, 20)}… (${len(key)})` : key);

// ── public keys only ──
const jwtRole = (t) => { try { const p = String(t).split("."); return p.length === 3 ? JSON.parse(Buffer.from(p[1], "base64url").toString("utf8")).role : undefined; } catch (_e) { return undefined; } };
const isPublishable = (k) => typeof k === "string" && /^sb_publishable_[A-Za-z0-9_-]{8,}$/.test(k);
const isAnonJwt = (k) => typeof k === "string" && jwtRole(k) === "anon";
function publicKeysIn(list) {
  const rows = Array.isArray(list) ? list.filter((k) => k && typeof k === "object") : [];
  for (const k of rows) if (typeof k.api_key === "string" && !isPublishable(k.api_key) && !isAnonJwt(k.api_key)) hide(k.api_key);   // anything else is private
  const pubs = rows.filter((k) => isPublishable(k.api_key));
  return { publishable: (pubs.find((k) => k.name === "default") || pubs[0])?.api_key || "", legacy: rows.find((k) => isAnonJwt(k.api_key))?.api_key || "", count: rows.length };
}

// ── the steps ──
const todo = [];        // what is left for the owner, printed at the end
const notReady = [];    // what would make --apply refuse (found in a dry run)

const steps = {
  // 1 ─────────────────────────────────────────────────────────────────────────────
  async project(ctx) {
    if (opt.offline) {
      ctx.ref = opt.ref || "<project-ref>";
      ctx.url = (env.SUPABASE_PROJECT_URL || `https://${ctx.ref}.supabase.co`).replace(/\/+$/, "");
      say("   would send  GET /v1/projects   (the list of your projects)");
      say(`   then        GET /v1/projects/${ctx.ref}   (again every few seconds until it says ACTIVE_HEALTHY)`);
      return `the project would be ${opt.ref ? `"${opt.ref}"` : "the only one you have, or the one named spot-me"}; nothing is changed by this step`;
    }
    const list = await read("/v1/projects", "Listing your projects");
    if (!Array.isArray(list)) throw new Stop("Supabase's answer to \"list my projects\" was not a list. Its API may have changed: check docs/handoff/CONNECT.md against Supabase's current API notes.");
    const line = (p) => `     ${String(p.name).padEnd(24)} ref ${p.ref || p.id}   region ${p.region || "?"}   ${p.status || ""}`;
    if (!list.length) throw new Stop("This Supabase account has no project yet. Create one: supabase.com → New project → name it spot-me, generate a database password and save it, pick the region closest to you → Create. Then run this again.");
    let mine;
    if (opt.ref) {
      mine = list.find((p) => (p.ref || p.id) === opt.ref);
      if (!mine) throw new Stop(`No project with the reference "${opt.ref}" in this account. These are the ones I can see:\n${list.map(line).join("\n")}`, 2);
    } else if (list.length === 1) mine = list[0];
    else {
      const named = list.filter((p) => String(p.name).trim().toLowerCase() === "spot-me");
      if (named.length !== 1) throw new Stop(`This account has ${list.length} projects and ${named.length ? "more than one is" : "none is"} named spot-me. Say which one with --ref=<ref>:\n${list.map(line).join("\n")}`, 2);
      mine = named[0];
    }
    ctx.ref = mine.ref || mine.id;
    ctx.url = (env.SUPABASE_PROJECT_URL || `https://${ctx.ref}.supabase.co`).replace(/\/+$/, "");
    let status = mine.status, told = "";
    const until = Date.now() + opt.wait * 1000;
    while (status !== undefined && status !== "ACTIVE_HEALTHY") {
      if (/^(INACTIVE|PAUSING|PAUSED)$/.test(status)) throw new Stop(`The project "${mine.name}" is paused (${status}). Open supabase.com → the project → "Restore project", wait a few minutes, then run this again.`);
      if (/^(INIT_FAILED|RESTORE_FAILED|PAUSE_FAILED|REMOVED|GOING_DOWN)$/.test(status)) throw new Stop(`The project "${mine.name}" is in the state ${status}, which it does not recover from by waiting. Open it on supabase.com to see what it says.`);
      if (status === "ACTIVE_UNHEALTHY") throw new Stop(`The project "${mine.name}" is running but Supabase reports a service as unhealthy (ACTIVE_UNHEALTHY). Open it on supabase.com → Project Status, wait for it to recover, then run this again.`);
      if (Date.now() > until) throw new Stop(`The project "${mine.name}" still says ${status} after ${opt.wait} seconds. Supabase is still busy with it (starting, restoring, upgrading or resizing): wait a few minutes and run this again.`);
      if (told !== status) { say(`   the project is not ready yet (${status}): waiting, and asking again every few seconds`); told = status; }
      await sleep(POLL_MS);
      const again = await api("GET", `/v1/projects/${ctx.ref}`);
      if (!again.ok) bad(again, "Asking whether the project is ready");
      status = again.json?.status ?? "UNKNOWN";
    }
    if (status === undefined) say("   note: Supabase did not say whether the project is ready (no status in its answer), so this carries on without waiting");
    return `project "${mine.name}" (ref ${ctx.ref}, region ${mine.region || "?"}) is ready. Its address is ${ctx.url}`;
  },

  // 2 ─────────────────────────────────────────────────────────────────────────────
  async schema(ctx) {
    const text = readFileSync(opt.schema, "utf8");
    const sha = sha256(text);
    const stamp = readState().schema_check;
    const checked = !!stamp && stamp.sha256 === sha;
    say(`   file        ${rel(opt.schema)} (${text.split("\n").length} lines, fingerprint ${sha.slice(0, 12)}…)`);
    if (checked) say(`   checked     yes: scripts/check-schema.mjs passed for this exact file on ${String(stamp.checked_at).slice(0, 10)}`);
    else if (opt.schemaUnchecked) say("   checked     NO, and --schema-unchecked says send it anyway");
    else {
      const why = `The schema has not passed the local check${stamp ? " since it last changed" : ""}, so it will not be sent to the real database.\n   First run:  node scripts/check-schema.mjs --db=postgres://...   (the top of that file shows how to start a scratch Postgres)\n   or, to send it without the check, add --schema-unchecked.`;
      if (!DRY()) throw new Stop(why);
      notReady.push("schema: run node scripts/check-schema.mjs first (or add --schema-unchecked)");
      say(`   NOT READY   ${why}`);
    }
    await sql(ctx, text, `{"query": <the whole of ${rel(opt.schema)}, ${len(text)}>}`, "Running the schema", { timeout: 180000 });
    return DRY() ? "would create or update every table, rule and function in the file. It is written to be run again safely"
      : "the database has every table, rule and function in the file";
  },

  // 3 ─────────────────────────────────────────────────────────────────────────────
  async auth(ctx) {
    const path = `/v1/projects/${ctx.ref}/config/auth`;
    const want = [SITE_URL, SITE_URL + "/**"];
    if (opt.offline) {
      say(`   would send  GET ${path}   (what is set now)`);
      say(`   would send  PATCH ${path}  ${JSON.stringify({ external_email_enabled: true, site_url: SITE_URL, uri_allow_list: "<what is there already>," + want.join(",") })}   (only the parts that are not right yet)`);
      return "would turn email sign-in on, set the site address, and add the site to the allowed return addresses";
    }
    const now = await read(path, "Reading the sign-in settings");
    if (!now || typeof now !== "object") throw new Stop("Supabase's answer for the sign-in settings was empty.");
    const had = String(now.uri_allow_list || "").split(",").map((s) => s.trim()).filter(Boolean);
    const patch = {}, right = [], will = [];
    if (now.external_email_enabled === true) right.push("email sign-in is on"); else { patch.external_email_enabled = true; will.push("email sign-in: off → on"); }
    if (now.site_url === SITE_URL) right.push(`the site address is ${SITE_URL}`); else { patch.site_url = SITE_URL; will.push(`site address: ${now.site_url || "(empty)"} → ${SITE_URL}`); }
    const missing = want.filter((w) => !had.includes(w));
    if (!missing.length) right.push("the site is in the allowed return addresses");
    else { patch.uri_allow_list = [...had, ...missing].join(","); will.push(`allowed return addresses: adding ${missing.join(" and ")}${had.length ? `, keeping ${had.join(", ")}` : ""}`); }
    for (const r of right) say(`   already right: ${r}`);
    for (const w of will) say(`   ${DRY() ? "would change" : "changing"}: ${w}`);
    if (now.disable_signup === true) { say("   note: new sign-ups are switched OFF in this project. Spot Me needs them on: Authentication → Sign In / Providers → \"Allow new users to sign up\". This script leaves it as you set it."); todo.push("Turn new sign-ups back on in Supabase (Authentication → Sign In / Providers) if you want new members."); }
    if (!now.smtp_host) todo.push("Sign-in emails: until the project has its own mail sender, Supabase only emails people in your Supabase team, two an hour. After Resend is set up: Supabase dashboard → Authentication → Emails → SMTP Settings (host smtp.resend.com, port 465, user resend, password = the Resend key).");
    if (!will.length) return "nothing to change: all three were already right";
    await change("PATCH", path, JSON.stringify(patch), "Saving the sign-in settings", { body: patch });
    return `${DRY() ? "would change" : "changed"} ${will.length} setting${will.length === 1 ? "" : "s"}; ${right.length} already right`;
  },

  // 4 ─────────────────────────────────────────────────────────────────────────────
  async secrets(ctx) {
    const path = `/v1/projects/${ctx.ref}/secrets`;
    let there = new Map();
    if (opt.offline) say(`   would send  GET ${path}   (which names are there already; values can't be read back)`);
    else {
      const list = await read(path, "Listing the function settings");
      for (const s of Array.isArray(list) ? list : []) {
        if (!s || !s.name) continue;
        there.set(s.name, typeof s.value === "string" ? s.value : "");
        if (s.name !== "SITE_URL" && s.name !== "REMIND_HOURS") hide(s.value);   // whatever comes back for a secret is never shown
      }
    }
    const put = [], notes = [], unsure = [];
    const want = (name, value, label) => {
      const s = sameSecret(there, name, value);
      if (s === "same") { say(`   already right: ${name}`); return; }
      if (s === "unknown") unsure.push(name);
      put.push({ name, value }); notes.push(`${name} (${label})`);
    };
    want("SITE_URL", SITE_URL, SITE_URL);
    if (MOD) want("MODERATOR_EMAIL", MOD, len(MOD));
    else { say("   MODERATOR_EMAIL is not set here, so it is left alone. Reports reach nobody by email until it is set: run this again with MODERATOR_EMAIL=<your address> in front."); if (!there.has("MODERATOR_EMAIL")) todo.push(`Set MODERATOR_EMAIL: MODERATOR_EMAIL=<your address> ${ME} --apply --only=secrets,moderator`); }
    // CRON_KEY lives in two places (here and in Vault), so step 6 writes both copies, one right after the other.
    say(`   CRON_KEY is not set in this step: step 6 (reminders) sets it here and in Vault together, so the two copies always match${selected("reminders") ? "" : " (step 6 is left out of this run)"}.`);
    if (FROM) want("FROM_EMAIL", FROM, len(FROM));
    else if (!there.has("FROM_EMAIL")) say("   FROM_EMAIL is not set here, so it is left out. Add it with the Resend key (below): for example  Spot Me <hello@your-domain>");
    if (REMIND) want("REMIND_HOURS", REMIND, REMIND);
    const link = `https://supabase.com/dashboard/project/${ctx.ref}/functions/secrets`;
    if (RESEND) want("RESEND_API_KEY", RESEND, len(RESEND));
    else if (there.has("RESEND_API_KEY")) say("   already there: RESEND_API_KEY (added earlier; left alone)");
    else {
      say("   RESEND_API_KEY is not in this session, so it is not set. Email (reminders, join notices, reports) stays off until you add it yourself:");
      say("     Supabase dashboard → your project → Edge Functions → Secrets → Add new secret");
      say("     Name: RESEND_API_KEY    Value: your Resend API key    then Save");
      say(`     ${link}`);
      say("   Everything except email works without it.");
      todo.push(`Email: add RESEND_API_KEY (and FROM_EMAIL) yourself at ${link}`);
    }
    if (unsure.length) say(`   sending again: ${unsure.join(", ")}. Supabase lists only a fingerprint of each value, in a form this script does not recognise, so it can't tell whether ${unsure.length === 1 ? "it" : "they"} changed. Sending the same value again is harmless.`);
    if (!put.length) return "nothing to set: everything given was already right";
    await change("POST", path, `[${notes.join(", ")}]   values hidden`, "Saving the function settings", { body: put });
    return `${DRY() ? "would set" : "set"} ${put.length}: ${put.map((p) => p.name).join(", ")}`;
  },

  // 5 ─────────────────────────────────────────────────────────────────────────────
  async functions(ctx) {
    const { found, skipped } = ctx.fns || findFunctions();
    if (!found.length) throw new Stop(`No function folders with an index.ts in ${rel(opt.functions)}.`);
    for (const s of skipped) say(`   skipping ${s}`);
    const path = `/v1/projects/${ctx.ref}/functions`;
    let live = new Map();
    if (opt.offline) say(`   would send  GET ${path}   (what is uploaded already)`);
    else {
      const list = await read(path, "Listing the uploaded functions");
      for (const f of Array.isArray(list) ? list : []) if (f && f.slug) live.set(f.slug, f);
    }
    const done = [];
    for (const fn of found) {
      const meta = { name: fn.name, verify_jwt: false, entrypoint_path: fn.entry, import_map_path: "", static_patterns: [] };
      const form = new FormData();
      form.append("metadata", JSON.stringify(meta));
      for (const f of fn.files) form.append("file", new File([f.bytes], f.path));
      const res = await change("POST", `${path}/deploy`, `metadata ${JSON.stringify({ name: meta.name, verify_jwt: false, entrypoint_path: meta.entrypoint_path })} + ${fn.files.length} files, ${(fn.size / 1024).toFixed(0)} KB`,
        `Uploading the function "${fn.name}"`, { form, query: { slug: fn.name }, timeout: 180000 }).catch((e) => {
        if (!(e instanceof Stop) || e.message === TOKEN_HELP) throw e;
        throw new Stop(`${e.message}\n\nThe other way in is Supabase's own command-line tool (a 67 MB download). From the spot-me folder:\n${cliFallback(found, ctx.ref)}`);
      });
      for (const f of fn.files) say(`                 ${f.path}`);
      // Supabase's own command-line tool counts only 201 with the function's details as "uploaded".
      if (res && (res.status !== 201 || !res.json || res.json.slug !== fn.name)) throw new Stop(`Uploading "${fn.name}": Supabase answered ${res.status} without the usual "function created" reply (${short(res)}). Check Edge Functions → ${fn.name} in the dashboard; if it is not there, use the command below.\n${cliFallback(found, ctx.ref)}`);
      if (res && /^(REMOVED|THROTTLED)$/.test(String(res.json.status))) throw new Stop(`Supabase took the upload of "${fn.name}" but says its state is ${res.json.status}${res.json.status === "THROTTLED" ? " (held back: too many calls or uploads for now; wait a few minutes and run this again)" : " (taken down)"}. Open Edge Functions → ${fn.name} in the dashboard to see why.`);
      if (res && res.json && res.json.verify_jwt === true) throw new Stop(`Supabase kept its own sign-in check ON for "${fn.name}", so the site's calls would be turned away. Turn it off: dashboard → Edge Functions → ${fn.name} → Details → "Verify JWT" off, then run --only=verify.`);
      done.push(`${fn.name}${res?.json?.version ? " v" + res.json.version : ""}${live.has(fn.name) ? "" : " (new)"}`);
    }
    return `${DRY() ? "would upload" : "uploaded"} ${found.length} function${found.length === 1 ? "" : "s"}: ${done.join(", ")}. Each checks the sign-in token itself (Supabase's own check is off)`;
  },

  // 6 ─────────────────────────────────────────────────────────────────────────────
  async reminders(ctx) {
    const block = scheduleBlock(readFileSync(opt.schema, "utf8"));
    if (!block) return `skipped: there is no commented-out "select cron.schedule(" block at the bottom of ${rel(opt.schema)} any more, so there is nothing for this step to run`;
    if (!block.vaultName || !block.job) throw new Stop(`The schedule block at line ${block.line} of ${rel(opt.schema)} no longer names its job or its Vault secret the way this script reads them. Nothing was scheduled.`);
    const filled = fillSchedule(block, ctx.ref, ctx.url);
    if (!opt.offline && /<[a-z][a-z-]*>/.test(filled)) throw new Stop(`The schedule block at line ${block.line} of ${rel(opt.schema)} still has a <placeholder> this script does not know how to fill. Nothing was scheduled.`);
    say(`   schedule    from ${rel(opt.schema)} line ${block.line}: job "${block.job}"${block.when ? `, cron "${block.when}"` : ""}, calling ${ctx.url}/functions/v1/…`);
    if (DRY()) {
      await sql(ctx, "", "{\"query\": <are pg_cron, pg_net and Vault there?>, \"read_only\": true}");
      await sql(ctx, "", "{\"query\": \"create extension if not exists pg_cron; create extension if not exists pg_net with schema extensions;\"}   (only if they are off)");
      await sql(ctx, "", `{"query": "select id, decrypted_secret from vault.decrypted_secrets where name = $1", "parameters": ["${block.vaultName}"]}   (is there a key already? it is reused)`);
      say(`   then        GET /v1/projects/${ctx.ref}/secrets, and POST /v1/projects/${ctx.ref}/secrets  [CRON_KEY (${CRON_GIVEN ? `given, ${len(CRON_GIVEN)}` : "the one in Vault, or a new random key of 43 characters"})]   values hidden`);
      await sql(ctx, "", `{"query": "select vault.create_secret($1, $2, $3)" or "select vault.update_secret($1::uuid, $2)", "parameters": [<CRON_KEY, hidden>, …]}   (right after, only if Vault does not hold that key yet)`);
      await sql(ctx, "", `{"query": <the schedule block below>}`);
      for (const l of filled.split("\n")) say(`                 ${l}`);
      return `would put the same CRON_KEY in the function settings and in Vault as "${block.vaultName}" (one right after the other), and schedule "${block.job}". If pg_cron, pg_net or Vault is missing it skips with a note`;
    }
    const [have = {}] = await sql(ctx, `select
        (select count(*) from pg_available_extensions where name = 'pg_cron') > 0 as cron_available,
        (select count(*) from pg_extension where extname = 'pg_cron') > 0 as cron_on,
        (select count(*) from pg_available_extensions where name = 'pg_net') > 0 as net_available,
        (select count(*) from pg_extension where extname = 'pg_net') > 0 as net_on,
        (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'vault' and p.proname = 'create_secret') > 0 as vault_on`,
      "{\"query\": <are pg_cron, pg_net and Vault there?>, \"read_only\": true}", "Checking for pg_cron, pg_net and Vault", { readOnly: true });
    const missing = [!truthy(have.cron_available) && "pg_cron", !truthy(have.net_available) && "pg_net", !truthy(have.vault_on) && "Vault"].filter(Boolean);
    if (missing.length) {
      todo.push(`Reminder emails are not scheduled: this project has no ${missing.join(" / ")}. Dashboard → Database → Extensions → switch it on, then: ${ME} --apply --only=reminders`);
      return `skipped: this project does not have ${missing.join(" or ")} switched on, so hourly reminders are not scheduled. Everything else works. (Dashboard → Database → Extensions, then run --only=reminders)`;
    }
    const turnOn = [!truthy(have.cron_on) && "create extension if not exists pg_cron;", !truthy(have.net_on) && "create extension if not exists pg_net with schema extensions;"].filter(Boolean);
    if (turnOn.length) await sql(ctx, turnOn.join("\n"), JSON.stringify({ query: turnOn.join(" ") }), "Switching on pg_cron / pg_net");
    // The key lives in two places: the function settings (the reminders function checks it) and Vault (the hourly job
    // sends it). Both are written here, one right after the other, so a failure anywhere else can't leave them different.
    // A key already in Vault is reused, so running this again changes nothing.
    const [old] = await sql(ctx, "select id, decrypted_secret from vault.decrypted_secrets where name = $1 limit 1",
      `{"query": "select id, decrypted_secret from vault.decrypted_secrets where name = $1", "parameters": ["${block.vaultName}"]}`, "Looking in Vault", { params: [block.vaultName], rows: true });
    const inVault = old && typeof old.decrypted_secret === "string" ? hide(old.decrypted_secret) : "";
    let key, where;
    if (CRON_GIVEN) { key = CRON_GIVEN; where = `the CRON_KEY you gave (${len(key)})`; }
    else if (inVault.length >= 24) { key = inVault; where = `the key already in Vault (${len(key)})`; }
    else { key = hide(randomBytes(32).toString("base64url")); where = `a new random key (${len(key)})`; }
    say(`   key         ${where}`);
    const listed = new Map();
    for (const s of (await read(`/v1/projects/${ctx.ref}/secrets`, "Listing the function settings")) || []) if (s && s.name) { listed.set(s.name, typeof s.value === "string" ? s.value : ""); hide(s.value); }
    const fnSide = sameSecret(listed, "CRON_KEY", key);
    if (fnSide === "same") say("   already right: CRON_KEY in the function settings");
    else await change("POST", `/v1/projects/${ctx.ref}/secrets`, `[CRON_KEY (${where})]   value hidden${fnSide === "unknown" ? "   (sent again: Supabase lists only a fingerprint, so it can't be told whether it changed; the same value again is harmless)" : ""}`,
      "Saving CRON_KEY in the function settings", { body: [{ name: "CRON_KEY", value: key }] });
    if (old && inVault === key) say(`   already right: "${block.vaultName}" in Vault`);
    else if (old) await sql(ctx, "select vault.update_secret($1::uuid, $2)", `{"query": "select vault.update_secret($1::uuid, $2)", "parameters": [<id>, <CRON_KEY, hidden>]}`, "Updating the key in Vault", { params: [String(old.id), key] });
    else await sql(ctx, "select vault.create_secret($1, $2, $3)", `{"query": "select vault.create_secret($1, $2, $3)", "parameters": [<CRON_KEY, hidden>, "${block.vaultName}", …]}`, "Storing the key in Vault",
      { params: [key, block.vaultName, "Spot Me: the same value as the CRON_KEY function secret"] });
    await sql(ctx, filled, `{"query": <the schedule block from ${rel(opt.schema)} line ${block.line}, pointed at ${ctx.url}>}`, "Scheduling the reminder job");
    return `job "${block.job}" is scheduled${block.when ? ` (cron "${block.when}")` : ""}, and the same key is in Vault and in the function settings`;
  },

  // 7 ─────────────────────────────────────────────────────────────────────────────
  async config(ctx) {
    const path = `/v1/projects/${ctx.ref}/api-keys`;
    const before = readFileSync(opt.config, "utf8");
    let key = "", made = false;
    if (opt.offline) {
      say(`   would send  GET ${path}   (the project's public key: sb_publishable_… first, the old anon key as a fallback)`);
      say(`   if there is none:  POST ${path}  {"type":"publishable","name":"default"}`);
      key = "<the publishable key>";
    } else {
      let keys = publicKeysIn(await read(path, "Reading the project's keys"));
      if (!keys.publishable && !opt.legacyKey) keys = { ...keys, ...pickNonEmpty(publicKeysIn(await read(path, "Reading the project's keys", { reveal: "true" }))) };
      if (opt.legacyKey) {
        if (!keys.legacy) throw new Stop("--legacy-key was asked for, but this project has no old-style anon key. Leave the option out to use the publishable key.");
        key = keys.legacy; say("   using the old-style anon key, as asked (--legacy-key)");
      } else if (keys.publishable) { key = keys.publishable; say(`   found the publishable key ${peek(key)}`); }
      else {
        say("   this project has no publishable key yet");
        const body = { type: "publishable", name: "default" };
        if (DRY()) { await change("POST", path, JSON.stringify(body), "", { body, query: { reveal: "true" } }); key = "<the new publishable key>"; made = true; }
        else {
          const res = await api("POST", path, { body, query: { reveal: "true" } });
          say(`   sent        POST ${path}?reveal=true  ${JSON.stringify(body)} → ${res.status}`);
          if (res.status === 401) bad(res, "Creating the publishable key");
          if (res.ok && isPublishable(res.json?.api_key)) { key = res.json.api_key; made = true; }
          else if (res.ok) { key = publicKeysIn(await read(path, "Reading the project's keys", { reveal: "true" })).publishable; made = !!key; }
          if (!key && keys.legacy) { key = keys.legacy; say(`   Supabase would not make a publishable key (${res.status}: ${short(res)}), so the old-style anon key is used instead. It is public too.`); }
          if (!key) throw new Stop(`This project has no public key and Supabase would not make one (${res.status}: ${short(res)}). Make it by hand: dashboard → Project Settings → API Keys → Create new API keys, then run --only=config,verify.`);
        }
      }
      if (!key.startsWith("<") && !isPublishable(key) && !isAnonJwt(key)) throw new Stop("(safety stop) the key that came back is not a public key, so nothing was written.");
    }
    ctx.key = key.startsWith("<") ? "" : key;
    const after = rewriteConfig(before, ctx.url, key);
    if (after === before) return `nothing to change: ${rel(opt.config)} already has this project's address and public key`;
    say(`   ${DRY() ? "would change" : "changing"} ${rel(opt.config)} (only these lines; both values are public):`);
    for (const l of diffLines(before, after)) say(l.replace(key, peek(key)));
    if (!DRY()) { writeFileSync(opt.config, after); todo.push(`Put the site live with the real backend: commit ${rel(opt.config)} and deploy (npx wrangler deploy). Until then the live site is still the demo.`); }
    return `${DRY() ? "would write" : "wrote"} the project address and the ${made ? "new " : ""}${isAnonJwt(key) ? "anon" : "publishable"} key into ${rel(opt.config)}`;
  },

  // 8 ─────────────────────────────────────────────────────────────────────────────
  async moderator(ctx) {
    const again = `${ME} --apply --only=moderator`;
    if (!MOD) { todo.push(`Make yourself a moderator: sign in on the site once, then  MODERATOR_EMAIL=<your address> ${again}`); return `skipped: MODERATOR_EMAIL is not set here. Sign in on the site once, then run  MODERATOR_EMAIL=<your address> ${again}`; }
    if (DRY()) {
      await sql(ctx, "", "{\"query\": \"select id, role from public.lifters where lower(email) = lower($1)\", \"parameters\": [<MODERATOR_EMAIL, hidden>]}");
      await sql(ctx, "", "{\"query\": \"update public.lifters set role = 'moderator' where lower(email) = lower($1)\", \"parameters\": [<MODERATOR_EMAIL, hidden>]}   (only if that member exists and is not one yet)");
      return "would give the member with the MODERATOR_EMAIL address the moderator role, if they have signed in on the site";
    }
    const rows = await sql(ctx, "select id, role from public.lifters where lower(email) = lower($1) limit 1", "{\"query\": \"select id, role from public.lifters where lower(email) = lower($1)\", \"parameters\": [<MODERATOR_EMAIL, hidden>]}",
      "Looking for the moderator's member row", { params: [MOD], rows: true });
    if (!rows.length) { todo.push(`Make yourself a moderator: sign in on the site once, then run  ${again}`); return `not yet: nobody has signed in with the MODERATOR_EMAIL address. Sign in on the site once, then run --only=moderator (the site has to be live with the new js/config.js first)`; }
    if (rows[0].role === "moderator") return "nothing to change: that member is already a moderator";
    await sql(ctx, "update public.lifters set role = 'moderator' where lower(email) = lower($1) returning id", "{\"query\": \"update public.lifters set role = 'moderator' where lower(email) = lower($1)\", \"parameters\": [<MODERATOR_EMAIL, hidden>]}",
      "Setting the moderator role", { params: [MOD] });
    return "the member with the MODERATOR_EMAIL address is now a moderator (they get a Moderate tab after reloading the site)";
  },

  // 9 ─────────────────────────────────────────────────────────────────────────────
  async verify(ctx) {
    const fn = `${ctx.url}/functions/v1/spotme`;
    const rlsSql = "select c.relname as name, c.relrowsecurity as rls from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p') order by 1";
    if (DRY()) {
      say(`   would send  POST ${fn}  {"action":"board"}   with only the public key in the apikey header (a read: it changes nothing)`);
      await sql(ctx, "", "{\"query\": <is row level security on for every table in public?>, \"read_only\": true}");
      return "would report whether the live board answers and whether every table has row level security on";
    }
    let key = ctx.key;
    if (!key) {
      try { const w = {}; new Function("window", readFileSync(opt.config, "utf8"))(w); key = w.SPOTME_CONFIG?.key || ""; } catch (_e) { key = ""; }
      if (!isPublishable(key) && !isAnonJwt(key)) throw new Stop(`${rel(opt.config)} has no public key yet, so there is nothing to call the live board with. Run the config step first: --only=config,verify`);
    }
    const ask = async (headers) => {
      let res, text;
      try {
        res = await fetch(fn, { method: "POST", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ action: "board" }), redirect: "manual", signal: AbortSignal.timeout(45000) });
        text = await res.text();
      } catch (e) {
        throw new Stop(`Could not reach ${new URL(fn).host} (${whyNot(e)}). In the cloud session that address has to be on the allowed list too. Everything before this step is done.`);
      }
      if (res.status >= 300 && res.status < 400) throw new Stop(movedAway(fn, res));
      let body; try { body = JSON.parse(text); } catch (_e) { body = null; }
      return { status: res.status, body, ok: res.status === 200 && !!body && Array.isArray(body.sessions), said: text.trimStart().startsWith("<") ? "(a web page instead of an answer)" : scrub((body && body.message) || text || "(empty)").replace(/\s+/g, " ").slice(0, 200) };
    };
    // The access token is for api.supabase.com only: the project address gets the public key and nothing else.
    const res = await ask({ apikey: key });
    say(`   sent        POST ${fn}  {"action":"board"}  public key in the apikey header → ${res.status}`);
    if (!res.ok) {
      const why = res.status === 401 ? "It asked for a sign-in token before the function ran: Supabase's own check is still on for this function, or the public key was not accepted."
        : res.status === 404 ? "Supabase does not have a function called spotme on this project: the functions step has not run."
        : res.status >= 500 ? "The function started and then failed. Look at dashboard → Edge Functions → spotme → Logs. A common cause on a new project: the function reads SUPABASE_SERVICE_ROLE_KEY and the project only has the new-style keys."
        : "The answer was not the board.";
      throw new Stop(`The live board did not answer properly (${res.status}: ${res.said}).\n${why}`);
    }
    say(`   the live path answers: the board came back with ${res.body.sessions.length} session${res.body.sessions.length === 1 ? "" : "s"}`);
    // Older page code also sends the public key as "Authorization: Bearer" for a visitor. Find out whether this project minds.
    const old = await ask({ apikey: key, Authorization: `Bearer ${key}` });
    say(`   sent        POST ${fn}  {"action":"board"}  public key also as the Bearer token (how older page code calls) → ${old.status}`);
    if (!old.ok) {
      say(`   note: this project turns away a call that sends the public key as the Bearer token (${old.status}: ${old.said}). The page must send "Authorization" only when someone is signed in (js/api.js), or signed-out visitors get an error.`);
      todo.push("Check the live site signed out: if the board shows an error, js/api.js is still sending the public key as a Bearer token. It must send Authorization only when signed in.");
    }
    const tables = await sql(ctx, rlsSql, "{\"query\": <is row level security on for every table in public?>, \"read_only\": true}", "Checking row level security", { readOnly: true });
    if (!tables.length) throw new Stop("The database has no tables in public: the schema step has not run (or Supabase's answer was not in the shape this script reads).");
    const off = tables.filter((t) => !truthy(t.rls)).map((t) => t.name);
    if (off.length) throw new Stop(`Row level security is OFF on: ${off.join(", ")}. Those tables can be read from the browser. Run the schema step again (--only=schema,verify); if it stays off, the schema needs a fix.`);
    return `the live board answers, and row level security is on for all ${tables.length} tables`;
  },
};
const pickNonEmpty = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));
function cliFallback(found, ref) {
  const toml = found.map((f) => `[functions.${f.name}]\nverify_jwt = false\nentrypoint = "../${relative(ROOT, resolve(opt.functions, f.name, "index.ts")).split("\\").join("/")}"`).join("\n\n");
  return `  mkdir -p supabase && cat > supabase/config.toml <<'EOF'\n${toml}\nEOF\n${found.map((f) => `  NODE_USE_ENV_PROXY=1 npx supabase functions deploy ${f.name} --remote=${ref} --no-verify-jwt --use-api --yes`).join("\n")}\n(the token comes from SUPABASE_ACCESS_TOKEN; "supabase/" is already kept off the public site)`;
}

// ── what can be checked before anything is sent ──
function preflight(ctx) {
  const problems = [];
  const tryIt = (id, fn) => { if (selected(id)) try { fn(); } catch (e) { problems.push(`${id}: ${e.message}`); } };
  if (!/^https:\/\/[^\s/]+(\/[^\s]*)?$/.test(SITE_URL)) problems.push(`SITE_URL has to be the https:// address of the site. It is "${SITE_URL}".`);
  if (CRON_GIVEN && !/^[A-Za-z0-9_-]{24,}$/.test(CRON_GIVEN)) problems.push(`CRON_KEY may only use letters, digits, - and _, at least 24 of them (it is ${len(CRON_GIVEN)}). Leave it out and a random one is made.`);
  if (MOD && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(MOD)) problems.push("MODERATOR_EMAIL does not look like an email address.");
  if ((selected("schema") || selected("reminders")) && !existsSync(opt.schema)) problems.push(`The schema file is not there: ${rel(opt.schema)}`);
  tryIt("functions", () => { ctx.fns = findFunctions(); });
  tryIt("config", () => { if (!existsSync(opt.config)) throw new Stop(`${rel(opt.config)} is not there.`); rewriteConfig(readFileSync(opt.config, "utf8"), "https://check.supabase.co", "sb_publishable_check0000"); });
  return problems;
}

async function main() {
  readOptions(process.argv.slice(2));
  const mode = opt.apply ? "APPLY: this changes the project" : opt.offline ? "OFFLINE PLAN: no requests are made, nothing is changed" : "DRY RUN: nothing is changed. Add --apply to do it";
  say(`Spot Me: connect Supabase  (${mode})`);
  say(`  Supabase API: ${API}`);
  if (!opt.offline && !TOKEN_GIVEN) say("  SUPABASE_ACCESS_TOKEN is not set here, so a placeholder is sent (in the cloud session the real token is added on the way out).");
  if (!opt.offline && TOKEN_GIVEN) say(`  SUPABASE_ACCESS_TOKEN: set (${len(TOKEN)})`);
  say(`  SITE_URL: ${SITE_URL}   MODERATOR_EMAIL: ${MOD ? `set (${len(MOD)})` : "not set"}   CRON_KEY: ${CRON_GIVEN ? `given (${len(CRON_GIVEN)})` : "a new one is made when needed"}`);
  say(`  RESEND_API_KEY: ${RESEND ? `set (${len(RESEND)})` : "not in this session"}   FROM_EMAIL: ${FROM ? "set" : "not set"}`);
  say();

  const ctx = { ref: "", url: "", key: "", fns: null };
  const problems = preflight(ctx);
  if (problems.length) {
    say("Before anything is sent, fix this:");
    for (const p of problems) say(`  - ${p}`);
    throw new Stop("STOPPED before step 1. Nothing was sent and nothing was changed.");
  }

  const plan = STEP_IDS.filter(selected);
  for (const [i, id] of STEP_IDS.entries()) {
    if (!selected(id)) { say(`${i + 1}. ${TITLES[id]}: left out of this run`); say(); continue; }
    say(`${i + 1}. ${TITLES[id]}`);
    try {
      say(`   RESULT: ${await steps[id](ctx)}.`);
    } catch (e) {
      if (!(e instanceof Stop)) throw e;
      if (e.code === 2) throw e;
      const rest = plan.slice(plan.indexOf(id)).filter((s) => s !== "project");
      const flags = [opt.apply ? "--apply" : "", ctx.ref ? `--ref=${ctx.ref}` : "", !rest.length ? "--only=project" : rest.length < STEP_IDS.length - 1 ? `--only=${rest.join(",")}` : "",
        opt.schemaUnchecked ? "--schema-unchecked" : "", opt.legacyKey ? "--legacy-key" : ""].filter(Boolean).join(" ");
      say();
      say(`STOPPED at step ${i + 1} (${id}).`);
      say(e.message);
      say();
      say(opt.apply ? `Steps before ${i + 1} are done and are safe to repeat. Nothing after it was started.` : "This was a dry run: nothing was changed.");
      // The settings that came from the environment are named again (never their values), or a fresh shell would skip them.
      const given = ["MODERATOR_EMAIL", "FROM_EMAIL", "RESEND_API_KEY", "CRON_KEY", "SITE_URL", "REMIND_HOURS"].filter((n) => env[n])
        .map((n) => `${n}=<${n === "MODERATOR_EMAIL" ? "your address" : "the same as before"}> `).join("");
      say(`To carry on from this step once it is sorted out:\n  ${env.NODE_USE_ENV_PROXY ? "NODE_USE_ENV_PROXY=1 " : ""}${given}${ME} ${flags}`);
      process.exit(1);
    }
    say();
  }

  if (opt.apply) {
    say("FINISHED. Every step in this run went through.");
    if (todo.length) { say("Left for you:"); for (const t of todo) say(`  - ${t}`); }
  } else {
    say(`${opt.offline ? "PLAN" : "DRY RUN"} FINISHED: nothing was changed${opt.offline ? " and no request was made" : " (only GET requests were made)"}.`);
    if (notReady.length) { say("Before --apply will go through:"); for (const n of notReady) say(`  - ${n}`); }
    say(`To do it for real:  NODE_USE_ENV_PROXY=1 MODERATOR_EMAIL=<your address> ${ME} --apply${opt.ref ? " --ref=" + opt.ref : ""}`);
  }
}

main().catch((e) => {
  if (e instanceof Stop) { say(); say(e.message); process.exit(e.code); }
  say(); say("Something unexpected went wrong in the script itself (not in Supabase):"); say(String((e && e.stack) || e));
  process.exit(1);
});
