#!/usr/bin/env node
/* Checks a site's files without opening a browser.

     node sites/core/tools/check-static.mjs sites/<id> [sites/<other> ...]

   What it proves, for every HTML page and script in the folder:
     - the facts in shop.js are in the HTML too, so the page works with JavaScript off:
       every service, item, pack and plan by name, its price, and the opening hours
     - every page says noindex, nofollow; pages that read a link token send no referrer
     - a demo says it is a demo on every page
     - no page draws a card field, calls another host, or carries a key
     - no script puts a value on the page as HTML (API.md section 2)
     - the words: no long dashes

   FAIL lines stop a release (exit code 1). CHECK lines need a person to look.
   qa.js in sites/tools opens the pages in a real browser; run both. */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CORE = path.resolve(HERE, "..");
const REPO = path.resolve(CORE, "..", "..");

/* Folders inside a site that are not shown to anyone. */
const SKIP = new Set(["node_modules", "server", "test", "tools", "dist", "screenshots", "shots", ".git"]);

const KEY_SHAPES = [
  [/\b[sr]k_(live|test)_[A-Za-z0-9]{12,}/, "a Stripe secret key"],
  [/\bpk_live_[A-Za-z0-9]{12,}/, "a live Stripe publishable key"],
  [/\bwhsec_[A-Za-z0-9]{12,}/, "a Stripe webhook secret"],
  [/\bsb(p|_secret)_[A-Za-z0-9_]{16,}/, "a Supabase token"],
  [/\beyJ[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\./, "a signed token (JWT)"],
  [/\b[a-z]{20}\.supabase\.co\b/, "a Supabase project address"],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "a private key"]
];

// ---------------------------------------------------------------- reading files

function filesIn(folder) {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith(".")) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!SKIP.has(entry.name)) walk(full); }
      else out.push(full);
    }
  };
  walk(folder);
  return out;
}

/* window.SHOP, by running shop.js on its own. */
function readShop(file) {
  const box = {};
  box.window = box; box.self = box; box.globalThis = box;
  vm.runInNewContext(fs.readFileSync(file, "utf8"), box, { timeout: 2000, filename: file });
  return box.SHOP || null;                                   // "const SHOP" is not enough: Core.init reads window.SHOP
}

function decode(text) {
  const named = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", middot: "·", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", times: "×", eacute: "é", ntilde: "ñ", uuml: "ü", iacute: "í", aacute: "á", oacute: "ó" };
  return text
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => (n in named ? named[n] : m));
}

/* What a visitor can read with JavaScript off. Template and script contents do not count. */
function visibleText(html) {
  const kept = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<head\b[\s\S]*?<\/head>/i, (h) => { const t = /<title>([\s\S]*?)<\/title>/i.exec(h); return t ? " " + t[1] + " " : " "; });
  return decode(kept.replace(/<\/?(span|b|strong|em|i|small|sup|sub|a|abbr|time|data|wbr)\b[^>]*>/gi, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
}

const plain = (s) => String(s).toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim();

// ---------------------------------------------------------------- facts

function priceForms(cents) {
  const d = cents / 100;
  const whole = Number.isInteger(d);
  const two = d.toFixed(2);
  const withCommas = Number(d).toLocaleString("en-US", { minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 });
  return new Set(whole ? [String(d), two, withCommas] : [two, withCommas]);
}

function hasNumber(text, forms) {
  for (const f of forms) {
    const re = new RegExp("(^|[^\\d.,])" + f.replace(/\./g, "\\.") + "(?![\\d]|[.,]\\d)");
    if (re.test(text)) return true;
  }
  return false;
}

/* "10:00" -> the ways a page may write it. */
function timeForms(hhmm) {
  let [h, m] = hhmm.split(":").map(Number);
  h %= 24;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const ap = h < 12 ? "a" : "p";
  const mm = String(m).padStart(2, "0");
  const base = m ? [h12 + ":" + mm] : [String(h12), h12 + ":00"];
  const out = [];
  for (const b of base) out.push(b + " " + ap + "m", b + ap + "m", b + " " + ap + ".m.", b + ap);
  out.push(...base, String(h).padStart(2, "0") + ":" + mm, h + ":" + mm);
  if (h === 0 && !m) out.push("midnight");
  if (h === 12 && !m) out.push("noon");
  return out;
}

function rangesOf(day) {
  if (!Array.isArray(day) || !day.length) return [];
  return Array.isArray(day[0]) ? day : [day];
}

/* Names and prices a visitor must be able to read. */
function factsOf(shop) {
  const facts = [];
  for (const [list, what] of [["services", "service"], ["items", "item"], ["packs", "pack"], ["plans", "plan"]]) {
    for (const x of shop[list] || []) {
      if (!x || x.hidden || !x.name) continue;
      facts.push({ what, name: x.name, cents: typeof x.priceCents === "number" ? x.priceCents : null });
    }
  }
  return facts;
}

// ---------------------------------------------------------------- scripts

/* Assignments that turn text into HTML. A fixed string is fine; anything put together is not. */
function htmlSinks(js) {
  const found = [];
  const code = js.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, a) => a);
  const re = /\.(innerHTML|outerHTML|srcdoc)\s*(\+?=)(?!=)|\.insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(/g;
  let m;
  while ((m = re.exec(code))) {
    const rest = code.slice(m.index + m[0].length, m.index + m[0].length + 4000).trimStart();
    const line = code.slice(0, m.index).split("\n").length;
    let fixed = false;
    if (m[1]) {
      const lit = /^("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`)\s*(;|,|\)|\}|$)/.exec(rest);
      fixed = !!lit && !/\$\{/.test(lit[1]);
    }
    if (!fixed) found.push({ line, what: m[0].replace(/\s+/g, " ").trim() });
  }
  return found;
}

// ---------------------------------------------------------------- one site

function checkSite(folder) {
  const fails = [], checks = [];
  const fail = (m) => fails.push(m), check = (m) => checks.push(m);
  const rel = (f) => path.relative(folder, f) || path.basename(f);
  const all = filesIn(folder);
  const pages = all.filter((f) => f.endsWith(".html"));
  const scripts = all.filter((f) => /\.m?js$/.test(f));
  const read = (f) => fs.readFileSync(f, "utf8");

  let shop = null;
  const shopFile = path.join(folder, "shop.js");
  if (!fs.existsSync(shopFile)) fail("There is no shop.js");
  else {
    try { shop = readShop(shopFile); } catch (e) { fail("shop.js does not run: " + e.message); }
    if (!shop && !fails.length) fail("shop.js does not set window.SHOP");
  }

  // The engine reads the same file and is strict about it.
  if (shop && engine) {
    try { engine.normalize(JSON.parse(JSON.stringify(shop))); } catch (e) { fail("The engine refuses shop.js: " + e.message); }
  }

  const index = path.join(folder, "index.html");
  if (!fs.existsSync(index)) fail("There is no index.html");

  for (const file of pages) {
    const html = read(file), name = rel(file);
    const text = visibleText(html);
    const robots = (/<meta\s+[^>]*name=["']robots["'][^>]*>/i.exec(html) || [""])[0];
    if (!/noindex/i.test(robots) || !/nofollow/i.test(robots)) fail(name + ": needs <meta name=\"robots\" content=\"noindex, nofollow\">");
    if (!/<html[^>]*\slang=/i.test(html)) fail(name + ": the html tag has no lang");
    if (!/<meta\s+[^>]*name=["']viewport["']/i.test(html)) fail(name + ": no viewport meta tag");
    if (!/<title>\s*\S/i.test(html)) fail(name + ": no title");
    if (/maximum-scale|user-scalable\s*=\s*(no|0)/i.test(html)) fail(name + ": stops people from zooming");
    if (/(account|manage|order|gift|pass|pay)/i.test(name) && !/<meta\s+[^>]*name=["']referrer["'][^>]*no-referrer/i.test(html)) fail(name + ": opens emailed links, so it needs <meta name=\"referrer\" content=\"no-referrer\">");
    if (shop && shop.demo && !/demo/i.test(text)) fail(name + ": does not say it is a demo in the HTML");
    if (/autocomplete=["']cc-|name=["'](card|cardnumber|cvc|cvv)["']/i.test(html)) fail(name + ": draws a card field");
    for (const m of html.matchAll(/<(script|link|img|source|iframe|video|audio)\b[^>]*\s(src|href)=["'](https?:)?\/\/[^"']+["'][^>]*>/gi)) {
      if (/rel=["'](canonical|me|author|license)["']/i.test(m[0])) continue;
      fail(name + ": loads from another host: " + m[0].slice(0, 110));
    }
    for (const m of html.matchAll(/<a\b[^>]*target=["']_blank["'][^>]*>/gi)) if (!/rel=["'][^"']*noopener/i.test(m[0])) fail(name + ": a link opens a new tab without rel=\"noopener\": " + m[0].slice(0, 90));
    if (/—/.test(text)) check(name + ": has a long dash in its text near “" + text.slice(Math.max(0, text.indexOf("—") - 30), text.indexOf("—") + 20).trim() + "”");
    if (/\son[a-z]+=["']/i.test(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ""))) check(name + ": has an inline event handler");
  }

  for (const file of all.filter((f) => /\.(html|css|js|mjs|json|md|webmanifest|svg|txt)$/.test(f))) {
    const body = read(file);
    for (const [re, what] of KEY_SHAPES) if (re.test(body)) fail(rel(file) + ": holds what looks like " + what + ". Take it out, and have its owner replace it.");
    if (file.endsWith(".css")) for (const m of body.matchAll(/(@import\s+(url\()?["']?|url\(["']?)(https?:)?\/\/[^)"']+/gi)) fail(rel(file) + ": loads from another host: " + m[0].slice(0, 90));
  }

  for (const file of scripts) {
    if (file === shopFile) continue;
    const js = read(file);
    for (const s of htmlSinks(js)) fail(rel(file) + ":" + s.line + ": puts a value on the page as HTML (" + s.what + "). Use textContent or build the element.");
    if (/\beval\s*\(|new Function\s*\(/.test(js)) fail(rel(file) + ": runs text as code");
  }

  // The facts, with JavaScript off.
  if (shop && fs.existsSync(index)) {
    const text = plain(visibleText(read(index)));
    const facts = factsOf(shop);
    const noName = facts.filter((f) => !text.includes(plain(f.name)));
    const noPrice = facts.filter((f) => f.cents !== null && f.cents > 0 && !hasNumber(text, priceForms(f.cents)));
    if (noName.length) fail("index.html is missing " + noName.length + " of " + facts.length + " names in shop.js: " + noName.slice(0, 8).map((f) => f.name).join(", "));
    if (noPrice.length) fail("index.html is missing " + noPrice.length + " price(s) in shop.js: " + noPrice.slice(0, 8).map((f) => f.name + " $" + f.cents / 100).join(", "));
    const times = new Set();
    for (const day of Object.values(shop.hours || {})) for (const r of rangesOf(day)) for (const t of r) times.add(t);
    const noTime = [...times].filter((t) => !timeForms(t).some((f) => new RegExp("(^|[^\\d:])" + f.replace(/\./g, "\\.") + "(?![\\d:])").test(text)));
    if (noTime.length) fail("index.html is missing opening hours in shop.js: " + noTime.join(", "));
    if (shop.address && shop.address.line1 && !text.includes(plain(shop.address.line1))) fail("index.html is missing the address in shop.js");
    if (shop.phoneLabel && !text.includes(plain(shop.phoneLabel))) check("index.html does not show the phone number in shop.js");
  }

  if (!fs.existsSync(path.join(folder, "README.md"))) check("There is no README.md");
  return { fails, checks };
}

// ---------------------------------------------------------------- command line

const targets = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!targets.length) {
  console.error("usage: node sites/core/tools/check-static.mjs sites/<id> [more]");
  process.exit(2);
}
let bad = 0;
let engine = null;
try {
  await import(pathToFileURL(path.join(CORE, "engine.js")).href);
  engine = globalThis.CoreEngine && typeof globalThis.CoreEngine.normalize === "function" ? globalThis.CoreEngine : null;
} catch (e) { engine = null; }
if (!engine) console.log("NOTE  engine.js did not load, so shop.js is only read, not checked by the engine");
for (const t of targets) {
  const folder = path.isAbsolute(t) ? t : fs.existsSync(path.resolve(t)) ? path.resolve(t) : path.resolve(REPO, t);
  if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) { console.log(t + "\n  FAIL  no such folder"); bad++; continue; }
  const r = checkSite(folder);
  console.log(t);
  for (const f of r.fails) console.log("  FAIL  " + f);
  for (const c of r.checks) console.log("  CHECK " + c);
  if (!r.fails.length) console.log("  PASS  facts, robots, links, scripts, keys");
  bad += r.fails.length;
}
process.exit(bad ? 1 : 0);
