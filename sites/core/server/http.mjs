/* The server (API.md section 11): one function from a web request to a web answer.

     import { handle, readEnv } from "./http.mjs";
     const env = readEnv((name) => Deno.env.get(name));       // once, when the function starts. Throws when something is missing
     const sql = postgres(env.CORE_DB_URL, driverFor(env));   // how store-pg.mjs wants to be connected, and encrypted
     const answer = await handle(request, env, { sql, config: SHOP });

   deps: { sql, config, fetch, now, log, route, later }
     sql      a postgres.js instance connected as core_app, set up as store-pg.mjs says
     config   the shop as its own shop.js has it (window.SHOP). What the owner changed in
              the console is laid over it here, from the database
     fetch, now, log   for tests. log gets one flat object; without it a line goes to the console
     route    "api" | "stripe-webhook" | "cron": this function answers that one only, whatever
              the address says. Left out, the last part of the address decides
     later    fn(promise): the platform keeps the function alive until the promise is done,
              also after the answer is sent. With it a sign-in link or a confirmation goes
              out at once. Without it the cron sends it within the minute

   It knows web-standard Request and Response only, so the same file runs in Deno on
   Supabase and in Node 22 in the tests.

   WHAT EACH ROUTE LETS THROUGH, IN THIS ORDER

     POST /api              method, origin, content type, size while the body arrives, JSON,
                            the shop, who is calling, then CoreOps.call with its own checks
     POST /stripe-webhook   the same up to the size, then Stripe's signature
     POST /cron             method, origin, the secret in x-cron-secret

   The webhook and the cron give one and the same answer for everything they refuse, so
   nobody can feel their way in. /api says what is wrong, because its callers are the
   shop's own pages.

   CORS only tells a browser which pages may read an answer. Anyone can send a request
   without a browser, so nothing here leans on it: who may do what is decided in ops.js.

   WHAT A REFUSAL GIVES AWAY

   What the shop's own files say to every visitor anyway: the shop's id and the names of the
   operations. A session that is over, was signed out, was switched off or never was one gets
   the same answer as no session at all, so nobody learns that a token used to be good. A
   wrong shop or an unknown operation is answered before the database is asked.

   WHAT IS LOGGED

   One line per request: the operation (only a name we know), what kind of caller, the
   result code, how long it took, and a request id that is also in the answer. Never an
   argument, a token, an address or a text. When something breaks there is one more line,
   and safeWords() takes out of it everything that could be about a person. */

import "../tables.js";
import "../engine.js";
import "../ops.js";
import "../ops-pay.js";
import "../ops-extras.js";
import "../ops-book.js";
import "../ops-order.js";
import "../ops-account.js";
import "../ops-clients.js";
import "../ops-staff.js";
import "../ops-owner.js";
import { makeStore } from "./store-pg.mjs";
import { makeGateway } from "./gateway-stripe.mjs";
import { makeMail } from "./mail.mjs";
import { makeFiles } from "./files.mjs";

const Ops = globalThis.CoreOps;

const KB = 1024;
const BODY_MAX = 64 * KB;
const EVENT_MAX = 256 * KB;
/* What may be larger, how much, and for whom. */
const LARGER = {
  "admin.client.photo.add": { max: 7 * KB * KB, roles: ["owner", "staff"] }, // 5 MB as it was, a third more as text
  "manage.picture.add": { max: 7 * KB * KB, link: true }, // the same, from a customer with the link of a booking
  "admin.clients.import": { max: 1.5 * KB * KB, roles: ["owner"] } // 200 people, 6000 characters each
};
/* How a page sends a picture: the link's token comes first, so it is known before the picture is taken in. */
const LINK_FIRST = /^\s*\{\s*"op"\s*:\s*"[A-Za-z.]{1,60}"\s*,\s*"args"\s*:\s*\{\s*"token"\s*:\s*"([A-Za-z0-9_-]{43})"/;
const LARGEST = Math.max(...Object.values(LARGER).map((one) => one.max));
const ROUTES = ["api", "stripe-webhook", "cron"];

/* The one line for a server that is not set up. The names that are wrong go to the log only. */
const NOT_SET_UP = "This server is not set up.";

/* ---------- the environment ---------- */

const isTest = (all) => all.CORE_ENV === "test";
const isLocal = (url) => ["localhost", "127.0.0.1"].includes(url.hostname);

function parseUrl(text) {
  try {
    return new URL(text);
  } catch (err) {
    return null;
  }
}

/* An address a browser may be sent to: https, or this computer in a test. */
function isSafeAddress(url, all) {
  return Boolean(url) && (url.protocol === "https:" || (isTest(all) && url.protocol === "http:" && isLocal(url))) && !url.username && !url.password;
}

function origins(text) {
  return String(text || "").split(/[\s,]+/).filter(Boolean);
}

function areOrigins(text, all) {
  const list = origins(text);
  // Exactly what a browser sends: no path, no slash at the end, never a star.
  if (!list.length || !list.every((one) => isSafeAddress(parseUrl(one), all) && parseUrl(one).origin === one)) return false;
  const site = parseUrl(all.CORE_SITE_URL);
  return !site || list.includes(site.origin); // without its own address on the list the site can not book anything
}

/* As core_app and as nobody else: the rules in schema.sql hold for that role. Supabase's pooler wants "core_app.<project>". */
function isAppDatabase(text) {
  const url = parseUrl(text);
  return Boolean(url) && /^postgres(ql)?:$/.test(url.protocol) && /^core_app(\.[a-z0-9]+)?$/.test(decodeURIComponent(url.username)) && Boolean(url.hostname);
}

/* The certificates in what somebody pasted, each as it stands in its file, or null. A field on a
   web page may have made one line of them, with spaces or with "\n" written out. */
function certificatesIn(text) {
  const shape = /-----BEGIN CERTIFICATE-----([\sA-Za-z0-9+/=]+)-----END CERTIFICATE-----/g;
  const plain = text.replace(/\\r|\\n/g, "\n");
  const found = Array.from(plain.matchAll(shape), (one) => one[1].replace(/\s/g, ""));
  // Notes between them are fine. A key is not: it does not belong here.
  if (!found.length || found.some((one) => !one.startsWith("MI")) || plain.replace(shape, "").includes("-----BEGIN")) return null;
  return found.map((one) => "-----BEGIN CERTIFICATE-----\n" + one.match(/.{1,64}/g).join("\n") + "\n-----END CERTIFICATE-----\n").join("");
}

/* Long, and not one key on the keyboard held down. */
const isSecret = (text) => text.length >= 32 && new Set(text).size >= 8;

function isKey(text, starts, all) {
  return starts.some((start) => text.startsWith(start)) && !/\s/.test(text) && (isTest(all) || text.length >= 20);
}

const REQUIRED = {
  CORE_SHOP_ID: (text) => /^[a-z0-9][a-z0-9-]{0,39}$/.test(text),
  CORE_SITE_URL: (text, all) => isSafeAddress(parseUrl(text), all),
  CORE_ALLOWED_ORIGINS: areOrigins,
  CORE_DB_URL: isAppDatabase,
  CORE_LINK_KEY: isSecret,
  CORE_CRON_SECRET: (text, all) => isSecret(text) && text !== all.CORE_LINK_KEY,
  STRIPE_SECRET_KEY: (text, all) => isKey(text, isTest(all) ? ["sk_test_"] : ["sk_test_", "sk_live_", "rk_test_", "rk_live_"], all),
  STRIPE_PUBLISHABLE_KEY: (text, all) => isKey(text, ["pk_test_", "pk_live_"], all) && text.split("_")[1] === String(all.STRIPE_SECRET_KEY || "").split("_")[1],
  STRIPE_WEBHOOK_SECRET: (text, all) => isKey(text, ["whsec_"], all)
};

/* These may be left out. When one is there it has to make sense. */
const OPTIONAL = {
  CORE_DB_CA: (text) => Boolean(certificatesIn(text)),
  RESEND_API_KEY: (text) => !/\s/.test(text),
  MAIL_FROM: (text) => /^[^\r\n]*[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>?$/.test(text),
  TWILIO_ACCOUNT_SID: (text) => /^AC[A-Za-z0-9]+$/.test(text),
  TWILIO_AUTH_TOKEN: (text) => !/\s/.test(text),
  TWILIO_FROM: (text) => /^(\+\d{7,15}|MG[A-Za-z0-9]+)$/.test(text),
  SUPABASE_URL: (text, all) => isSafeAddress(parseUrl(text), all),
  SUPABASE_SERVICE_ROLE_KEY: (text) => !/\s/.test(text),
  SUPABASE_SECRET_KEY: (text) => !/\s/.test(text),
  // Written by the platform and not by a person. files.mjs makes of it what it can; a surprise in it must not close the shop.
  SUPABASE_SECRET_KEYS: (text) => text.length > 0,
  CORE_IP_HEADER: (text) => /^[a-z0-9-]{1,60}$/i.test(text),
  CORE_ENV: (text) => ["test", "live"].includes(text),
  // An address of our own for Stripe would send the shop's key there. In a test only.
  STRIPE_API_BASE: (text, all) => isTest(all) && String(all.STRIPE_SECRET_KEY || "").startsWith("sk_test_") && isSafeAddress(parseUrl(text), all)
};

const ready = new WeakSet();

/* get(name) -> the value or nothing. Gives back every value by its name, checked, or throws
   an Error whose `names` say which ones are missing, too short or wrong. Never a value. */
export function readEnv(get) {
  const all = {};
  for (const name of Object.keys(REQUIRED).concat(Object.keys(OPTIONAL))) {
    const value = get(name);
    if (typeof value === "string" && value.trim()) all[name] = value.trim();
  }
  const isWrong = (name) => {
    if (REQUIRED[name]) return !all[name] || !REQUIRED[name](all[name], all);
    return Boolean(all[name]) && !OPTIONAL[name](all[name], all);
  };
  const names = Object.keys(REQUIRED).concat(Object.keys(OPTIONAL)).filter(isWrong);
  if (names.length) throw Object.assign(new Error("Not set up. Missing, too short or wrong: " + names.join(", ")), { names });
  const env = Object.freeze(Object.assign(all, {
    CORE_ALLOWED_ORIGINS: Object.freeze(origins(all.CORE_ALLOWED_ORIGINS)),
    CORE_IP_HEADER: (all.CORE_IP_HEADER || "cf-connecting-ip").toLowerCase()
  }, all.CORE_DB_CA ? { CORE_DB_CA: certificatesIn(all.CORE_DB_CA) } : null));
  ready.add(env);
  return env;
}

/* ---------- the line to the database ---------- */

const isDatabaseHere = (env) => isLocal(parseUrl(env.CORE_DB_URL));

/* Behind Supabase's pooler in transaction mode: no named statements, no question about types, and
   only a few connections, because many copies of a function may run at once (store-pg.mjs says why).

   With CORE_DB_CA the database has to show a certificate signed by it, made out to the name in the
   address. Without it the line is encrypted and nobody is asked who they are: somebody in between
   could read along. What is set here wins over anything written behind the address ("?sslmode="). */
export function driverFor(env) {
  const checked = env.CORE_DB_CA ? { ca: env.CORE_DB_CA, rejectUnauthorized: true } : null;
  return {
    prepare: false, fetch_types: false, max: 3, idle_timeout: 20, connect_timeout: 10, onnotice: () => {},
    ssl: checked || (isDatabaseHere(env) ? false : "require")
  };
}

/* ---------- the log ---------- */

/* What broke, without anything that could be about a person: no quoted text, no email, no
   long number, no token. Better a dull line than somebody's phone number in a log. */
export function safeWords(text) {
  return String(text || "").split("\n")[0].slice(0, 400)
    .replace(/"[^"]*"|'[^']*'|`[^`]*`|\u201c[^\u201d]*\u201d/g, "...")
    .replace(/[^\s<>]+@[^\s<>]+/g, "...")
    .replace(/\b[a-z]+:\/\/\S+/gi, "...")
    .replace(/[+(]?\d[\d\s().-]{5,}\d/g, "...")
    .replace(/[A-Za-z0-9_-]{20,}/g, "...")
    .slice(0, 200);
}

/* Where it broke: file names and line numbers only. */
function whereFrom(stack) {
  return String(stack || "").split("\n").slice(1)
    .map((line) => /([\w.-]+\.m?js):(\d+):\d+\)?$/.exec(line.trim()))
    .filter(Boolean).slice(0, 6).map((found) => found[1] + ":" + found[2]).join(" < ");
}

const shortWord = (value) => (value !== null && value !== undefined && /^[A-Za-z0-9_. ()-]{1,60}$/.test(String(value)) ? String(value) : null);

/* An operation logs { level, op, code, message, stack }. Only these fields are taken over. */
function cleanEntry(entry, requestId) {
  const from = entry || {};
  const out = { level: from.level === "error" ? "error" : "warn", id: requestId, op: shortWord(from.op || from.where), code: shortWord(from.code) };
  if (from.message) out.message = safeWords(from.message);
  const where = whereFrom(from.stack);
  if (where) out.at = where;
  return out;
}

function writeLine(entry) {
  if (entry.level === "error") console.error(JSON.stringify(entry));
  else console.log(JSON.stringify(entry));
}

function randomId() {
  return "rq_" + Array.from(crypto.getRandomValues(new Uint8Array(10)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/* ---------- answers ---------- */

function corsFor(request, env) {
  const origin = request.headers.get("origin");
  const headers = { "Vary": "Origin" };
  if (origin && env.CORE_ALLOWED_ORIGINS.includes(origin)) headers["Access-Control-Allow-Origin"] = origin;
  return headers;
}

function answer(status, body, headers) {
  return new Response(body === null ? null : JSON.stringify(body), {
    status,
    headers: Object.assign({ "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff" }, headers)
  });
}

const refusal = (code, message) => ({ ok: false, error: { code, message, field: null } });

/* The answer of the webhook and the cron to everything they do not let in. */
const quietly = () => answer(400, { ok: false });

/* ---------- reading ---------- */

/* An Origin comes from a browser. One that is there and not on the list is another site's page. */
function isForeign(request, env) {
  const origin = request.headers.get("origin");
  return origin !== null && !env.CORE_ALLOWED_ORIGINS.includes(origin);
}

function isJson(request) {
  return String(request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase() === "application/json";
}

/* Reads until the end or until it is too much, whatever content-length claims. more(bytes so far) is asked
   once, at the first limit: it gives the new limit, or the same one to stop. Null means too large. */
async function readBody(request, limit, more) {
  const claimed = Number(request.headers.get("content-length") || 0);
  if (claimed > (more ? LARGEST : limit)) return null;
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  let most = limit;
  let asked = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    size += value.byteLength;
    if (size > most && more && !asked) {
      asked = true;
      most = await more(join(parts, size));
    }
    if (size > most) {
      await reader.cancel().catch(() => {});
      return null;
    }
  }
  return join(parts, size);
}

function join(parts, size) {
  if (parts.length === 1) return parts[0];
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

function parseJson(bytes) {
  try {
    const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value : null;
  } catch (err) {
    return null;
  }
}

/* Compared by their hashes, so the time it takes says nothing about length or first letters. */
async function isSame(given, expected) {
  const hash = async (text) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text))));
  const [a, b] = [await hash(given), await hash(expected)];
  let different = 0;
  for (let i = 0; i < a.length; i += 1) different |= a[i] ^ b[i];
  return different === 0;
}

/* The address the platform reports. When a header holds a list, its last entry was added by the
   nearest server; the ones before it were sent by the caller and could say anything. */
function ipOf(request, env) {
  const text = String(request.headers.get(env.CORE_IP_HEADER) || "").split(",").pop().trim();
  return /^[0-9a-f:.]{3,45}$/i.test(text) ? text : null;
}

/* ---------- the shop and its context ---------- */

/* Things that stay the same between requests: one set per environment and shop file. */
const kept = new WeakMap();

function workshop(env, deps) {
  const known = kept.get(env);
  if (known && known.shop === deps.config && known.fetch === deps.fetch && known.now === deps.now) return known;
  const shop = deps.config;
  if (!shop || shop.id !== env.CORE_SHOP_ID) throw new Error("the shop file is not the one of CORE_SHOP_ID");
  // A demo's codes, PIN and sample people are for everyone to see. It never gets a real database. And
  // a preview has hours or terms the shop has not said yes to: nobody may book by them for real.
  if (shop.demo === true && env.CORE_ENV !== "test") throw new Error("this shop file is a demo");
  if (shop.preview === true && env.CORE_ENV !== "test") throw new Error("this shop file is still a preview");
  const send = deps.fetch || ((url, request) => globalThis.fetch(url, request));
  const made = {
    shop, fetch: deps.fetch, now: deps.now, send, laid: null, config: null,
    gateway: makeGateway({
      secretKey: env.STRIPE_SECRET_KEY, publishableKey: env.STRIPE_PUBLISHABLE_KEY, webhookSecret: env.STRIPE_WEBHOOK_SECRET, fetch: send, now: deps.now || Date.now,
      ...(env.CORE_ENV === "test" && env.STRIPE_API_BASE ? { apiBase: env.STRIPE_API_BASE, testMode: true } : {})
    }),
    files: makeFiles(env, { fetch: send })
  };
  kept.set(env, made);
  return made;
}

/* shop.js with the owner's changes on top. Worked out again only when the changes did change. */
async function configNow(made, store, env) {
  const row = await store.get("shops", made.shop.id);
  const changes = JSON.stringify((row && row.config) || null);
  if (!made.config || made.laid !== changes) {
    const config = Ops.configFrom(made.shop, row);
    // Without a texting service everything goes by email, and the site must not promise a text.
    if (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM) config.texts = false;
    made.config = config;
    made.laid = changes;
  }
  return made.config;
}

async function contextFor(env, deps, job) {
  const made = workshop(env, deps);
  const store = makeStore(deps.sql, env.CORE_SHOP_ID, { now: deps.now });
  const config = await configNow(made, store, env);
  return Ops.context({
    config, store, gateway: made.gateway, files: made.files, now: deps.now, auth: job.auth, ip: job.ip, demo: false,
    mail: makeMail(env, { fetch: made.send, replyTo: config.email, siteUrl: env.CORE_SITE_URL }),
    siteUrl: env.CORE_SITE_URL, linkKey: env.CORE_LINK_KEY, requestId: job.id, log: job.warn
  });
}

const SYSTEM = { kind: "system", client: null, staff: null, session: null };

/* Something about the settings that whoever runs the shop should know. Said with the first call, not with every one. */
const told = new WeakMap();

function tellOnce(env, job, about, message) {
  const before = told.get(env) || new Set();
  if (before.has(about)) return;
  told.set(env, before.add(about));
  job.warn({ level: "warn", op: about, message });
}

/* ---------- POST /api ---------- */

function bearerOf(request) {
  const found = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.get("authorization") || "");
  return found ? found[1] : null;
}

function preflight(cors) {
  return new Response(null, {
    status: 204,
    headers: Object.assign({
      "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "authorization, content-type",
      "Access-Control-Max-Age": "3600", "Cache-Control": "no-store"
    }, cors)
  });
}

/* Results travel with status 200, refusals included: the page reads `ok`. The two exceptions are the
   ones a monitor or a proxy should be able to see. */
function statusOf(result) {
  if (result.ok) return 200;
  if (result.error.code === "server") return 500;
  return result.error.code === "rate_limited" ? 429 : 200;
}

async function api(request, env, deps, job) {
  const cors = corsFor(request, env);
  const no = (status, code, message) => {
    job.code = code + " " + status;
    return answer(status, refusal(code, message), cors);
  };
  if (!["POST", "OPTIONS"].includes(request.method)) return no(405, "bad_request", "Send this with POST.");
  if (isForeign(request, env)) return no(403, "not_allowed", "This page may not talk to this shop.");
  if (request.method === "OPTIONS") {
    job.code = "preflight";
    return preflight(cors);
  }
  if (!isJson(request)) return no(415, "bad_request", "Send this as application/json.");

  // Made when it is first needed, so that a request that can not be read costs the database nothing.
  job.ip = ipOf(request, env);
  let ctx = null;
  const enter = async () => {
    if (ctx) return ctx;
    const token = bearerOf(request);
    const made = await contextFor(env, deps, job);
    if (token) made.auth = await Ops.whoIs(made, token);
    ctx = made;
    return ctx;
  };

  // Only what LARGER lists may be larger, and only from somebody who is signed in to the console or holds the link:
  // checked when the first 64 KB are there, before the rest is taken in.
  let letIn = null;
  const mayBeLarger = async (sofar) => {
    const start = new TextDecoder().decode(sofar.subarray(0, 200));
    const found = /^\s*\{\s*"op"\s*:\s*"([A-Za-z.]{1,60})"\s*,/.exec(start);
    const rule = found && Object.hasOwn(LARGER, found[1]) ? LARGER[found[1]] : null;
    if (!rule) return BODY_MAX;
    const { auth } = await enter();
    const mayPass = rule.link ? await holdsLink(ctx, LINK_FIRST.exec(start)) : auth.kind === "staff" && rule.roles.includes(auth.staff.role);
    if (!mayPass) return BODY_MAX;
    letIn = found[1];
    return rule.max;
  };
  const bytes = await readBody(request, BODY_MAX, mayBeLarger);
  if (!bytes) return no(413, "bad_request", "That is too much at once.");
  const body = parseJson(bytes);
  if (!body || typeof body.op !== "string") return no(400, "bad_request", "That could not be read.");
  // The name was read from the first bytes. A second "op" further on does not change what it was let in for.
  if (bytes.byteLength > BODY_MAX && body.op !== letIn) return no(413, "bad_request", "That is too much at once.");
  if (body.shop !== env.CORE_SHOP_ID) return no(404, "not_found", "That shop is not here.");

  const op = Ops.list().find((one) => one.name === body.op) || null;
  job.op = op ? op.name : "unknown";
  if (!op) {
    const nothing = await Ops.call({}, body.op, {}); // its own words for it, and no database
    job.code = nothing.error.code;
    return answer(statusOf(nothing), nothing, cors);
  }
  await enter();
  // Without an address every visitor counts as the same one, and a busy evening looks like an attack.
  if (!ctx.ip) tellOnce(env, job, "address", "no address in the header " + env.CORE_IP_HEADER + ": all visitors share one limit");
  job.caller = ctx.auth.kind === "staff" ? ctx.auth.staff.role : ctx.auth.kind;
  const result = await Ops.call(ctx, body.op, body.args);
  job.code = result.ok ? "ok" : result.error.code;
  if (result.ok && op.writes && deps.later) deps.later(sendNow(ctx, job));
  return answer(statusOf(result), result, cors);
}

/* Whether these first bytes carry the working link of a booking, at a shop that asks for pictures. */
async function holdsLink(ctx, found) {
  if (!found || !ctx.config.booking.pictures) return false;
  try {
    return Boolean(await Ops.byToken(ctx, ctx.store, "manage", found[1]));
  } catch (err) {
    if (err && err.code === "expired") return false;
    throw err;
  }
}

/* The messages step of the sweep, right after something was done. It takes each message under a
   guard, so the cron doing the same at the same moment sends nothing twice. */
async function sendNow(ctx, job) {
  const step = Ops.sweepSteps().find((one) => one.name === "messages.send");
  if (!step) return;
  try {
    await step.fn(Object.assign({}, ctx, { auth: SYSTEM, ip: null }));
  } catch (err) {
    job.warn({ level: "warn", op: "messages.send", code: err && err.code, message: err && err.message, stack: err && err.stack });
  }
}

/* ---------- POST /stripe-webhook ---------- */

async function webhook(request, env, deps, job) {
  job.caller = "stripe";
  const no = (why) => {
    job.code = why;
    return quietly();
  };
  if (request.method !== "POST") return no("method");
  if (isForeign(request, env)) return no("origin");
  if (!isJson(request)) return no("content type");
  const bytes = await readBody(request, EVENT_MAX);
  if (!bytes) return no("too large");
  const { gateway } = workshop(env, deps);
  let event;
  try {
    event = await gateway.event(bytes, request.headers.get("stripe-signature"));
  } catch (err) {
    if (err && err.code === "bad_signature") return no("bad_signature");
    throw err; // Stripe could not be asked: 500, and it sends the event again
  }
  job.auth = SYSTEM;
  const ctx = await contextFor(env, deps, job);
  const args = { id: event.id, type: event.type };
  if (event.intentId) args.intentId = event.intentId;
  if (event.subscriptionId) args.subscriptionId = event.subscriptionId;
  const result = await Ops.call(ctx, "sys.event", args);
  job.op = "sys.event";
  if (!result.ok) {
    job.code = result.error.code;
    return answer(500, { ok: false });
  }
  job.code = result.replay ? "replay" : result.known ? "ok" : "not ours";
  if (result.known && deps.later) deps.later(sendNow(ctx, job));
  return answer(200, { ok: true });
}

/* ---------- a new CORE_LINK_KEY ---------- */

/* Links and codes follow from CORE_LINK_KEY, and the rows keep their hashes. With a new key, because
   the old one leaked, none of them fits any more, not even the link in tomorrow's reminder. So the
   first cron with another key than last time writes the hashes anew. What was sent before stays dead.
   With the old key back, everything fits again. Signed-in people stay signed in: their sessions are
   random and have nothing to do with this key. */
const KEY_MARK = "link-key";
const DAY = 24 * 60 * 60 * 1000;
const WITH_LINK = [ // as long as each kind of link can still be opened (API.md section 6)
  { table: "bookings", kind: "manage", field: "manage_hash", where: (now) => ({ end_at: { gte: now - DAY } }) },
  { table: "orders", kind: "order", field: "token_hash", where: (now) => ({ created_at: { gte: now - 31 * DAY } }) },
  { table: "purchases", kind: "purchase", field: "token_hash", where: (now) => ({ created_at: { gte: now - 365 * DAY } }) },
  { table: "payments", kind: "pay", field: "token_hash", where: (now) => ({ created_at: { gte: now - 7 * DAY } }) },
  { table: "waits", kind: "wait", field: "token_hash", where: () => ({ status: { in: ["waiting", "told"] } }) },
  { table: "vouchers", kind: null, field: "code_hash", where: () => ({ status: { in: ["active", "frozen"] } }) }
];

/* A number that belongs to this key and says nothing about it. It fits an integer column. */
async function markOf(ctx) {
  return parseInt((await ctx.hash(await ctx.hmac("which key is this"))).slice(0, 7), 16);
}

async function freshHash(ctx, one, row) {
  if (one.kind) return { [one.field]: (await Ops.token(ctx, one.kind, row)).hash };
  const code = await Ops.voucherCode(ctx, row);
  return { code_hash: code.hash, code_hint: code.hint };
}

async function linksForNewKey(ctx) {
  const mark = await markOf(ctx);
  const seen = await ctx.store.get("counters", KEY_MARK);
  if (seen && seen.value === mark) return 0;
  let count = 0;
  for (const one of WITH_LINK) {
    for (let after = ""; after !== null;) {
      const rows = await ctx.store.find(one.table, Object.assign({ id: { gt: after } }, one.where(ctx.now())), { order: "id", limit: 200 });
      for (const row of rows) {
        const patch = row[one.field] ? await freshHash(ctx, one, row) : null; // some payments never had a link
        if (!patch || patch[one.field] === row[one.field]) continue;
        // Somebody may have sent this one again in the meantime: then it has its new hash already.
        if (await ctx.store.update(one.table, row.id, patch, { link_v: row.link_v })) count += 1;
      }
      after = rows.length === 200 ? rows[199].id : null;
    }
  }
  // Last, so that a run that was cut off starts again with the next minute.
  if (seen) await ctx.store.update("counters", KEY_MARK, { value: mark });
  else await ctx.store.insert("counters", { id: KEY_MARK, value: mark });
  return count;
}

// Before the messages of the same sweep go out: their links have to fit.
Ops.onSweep("links.new_key", 5, linksForNewKey);

/* ---------- POST /cron ---------- */

async function cron(request, env, deps, job) {
  job.caller = "cron";
  const isOurs = await isSame(request.headers.get("x-cron-secret") || "", env.CORE_CRON_SECRET);
  if (request.method !== "POST" || isForeign(request, env) || !isOurs) {
    job.code = "refused";
    return quietly();
  }
  job.auth = SYSTEM;
  const ctx = await contextFor(env, deps, job);
  const result = await Ops.call(ctx, "sys.sweep", {});
  job.op = "sys.sweep";
  if (!result.ok) {
    job.code = result.error.code;
    return answer(500, { ok: false });
  }
  job.code = result.failed.length ? "failed " + result.failed.length : "ok";
  return answer(result.failed.length ? 500 : 200, { ok: !result.failed.length, counts: result.counts, failed: result.failed.length });
}

/* ---------- the way in ---------- */

/* ".../api", with whatever the platform puts in front of it. */
function routeOf(request) {
  const last = new URL(request.url).pathname.replace(/\/+$/, "").split("/").pop();
  return ROUTES.includes(last) ? last : null;
}

const HANDLERS = { "api": api, "stripe-webhook": webhook, "cron": cron };

export async function handle(request, env, deps = {}) {
  const log = deps.log || writeLine;
  const started = performance.now();
  const job = { id: randomId(), op: null, caller: "public", code: null, auth: undefined, ip: null };
  job.warn = (entry) => log(cleanEntry(entry, job.id));
  let route = null;
  let response;
  try {
    route = deps.route || routeOf(request);
    if (!env || !ready.has(env) || !deps.sql) {
      job.code = "not set up";
      response = answer(500, refusal("server", NOT_SET_UP));
    } else if (!route) {
      job.code = "no such address";
      response = answer(404, refusal("not_found", "There is nothing here."));
    } else {
      if (!env.CORE_DB_CA && !isDatabaseHere(env)) tellOnce(env, job, "database", "CORE_DB_CA is not set: the line to the database is encrypted, but the database is not asked who it is");
      response = await HANDLERS[route](request, env, deps, job);
    }
  } catch (err) {
    job.code = "server";
    job.warn({ level: "error", op: route, code: err && err.code, message: err && err.message, stack: err && err.stack });
    response = route === "api" ? answer(500, refusal("server", "Something went wrong on our side. Please try again."), corsFor(request, env)) : answer(500, { ok: false });
  }
  response.headers.set("X-Request-Id", job.id);
  log({ level: "info", id: job.id, route: route || "none", op: job.op, caller: job.caller, code: job.code, ms: Math.round(performance.now() - started) });
  return response;
}
