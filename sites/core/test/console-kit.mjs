/* What every test of the owner console shares: a small server with a made-up shop, a phone or a desktop on it,
   and short ways to say what a person does.

   import { walk, run } from "./console-kit.mjs";

   walk("check someone in", async (t) => {
     const shop = await t.open({ shop: "barber" });        // signed in, on the first screen, Tue Jan 5 2027, 2:14 PM
     await shop.slab("Check in Amara");                     // waits until the slab says it, and presses it
     await shop.sees("Amara is checked in.");
   });
   await run(import.meta.url);

   node sites/core/test/console-<part>.mjs                  every walk of that file
   node sites/core/test/console-<part>.mjs "check someone"  only the walks with these words in their name

   TRACE=1 before it                                         where an error came from

   The sample day is made by ../seed.js and changes with it: look for somebody who fits, and never write a sample
   name or amount into a walk. console-browser.mjs has examples (ready).

   Everything comes from 127.0.0.1. A request to any other host is refused and fails the walk, and so does an error
   on the page. */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { CORE } from "./harness.mjs";
import { all } from "./shops.mjs";

const require = createRequire(import.meta.url);
const TYPES = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
/* Long, because this machine may be doing ten other things. A walk that is fine never waits for it. */
const PATIENCE = 20000;
const SITES = path.resolve(CORE, "..");

export const COLOURS = { accent: "#2E2A6B", ink: "#18233D", ground: "#FFFDF2", mark: null };
export const TUESDAY = "2027-01-05T14:14";

function playwright() {
  for (const name of ["playwright", "/opt/node22/lib/node_modules/playwright", "/usr/lib/node_modules/playwright", "/usr/local/lib/node_modules/playwright"]) {
    try {
      return require(name);
    } catch (err) {
      // Not installed there.
    }
  }
  throw new Error("console-kit: Playwright is not installed");
}

export function page(title) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>${title}</title>
<link rel="icon" href="data:,">
<script defer src="shop.js"></script>
<script defer src="../core/engine.js"></script>
<script defer src="../core/core.js"></script>
<script defer src="../core/console/console.js"></script>
</head>
<body><div id="console"></div><noscript><p>This page needs JavaScript.</p></noscript></body>
</html>`;
}

let server = null;
let browser = null;
const made = new Map();     // folder -> the made-up shop on it
const API = "https://api.shop.example/core";

/* /<folder>/owner.html is a made-up shop, /real/<site>/ is a folder of this repo, /core/ is the core. */
async function serve() {
  if (server) return server;
  const listener = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://127.0.0.1");
    const parts = url.pathname.split("/").filter(Boolean);
    const own = made.get(parts[0]);
    const send = (code, type, body) => { res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
    if (own && parts[1] === "owner.html") return send(200, TYPES[".html"], page(own.shop.name));
    if (own && parts[1] === "shop.js") return send(200, TYPES[".js"], "window.SHOP = " + JSON.stringify(own.shop) + ";");
    const file = path.join(SITES, ...(parts[0] === "real" ? parts.slice(1) : parts));
    if (!file.startsWith(SITES + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(404, "text/plain", "Not here");
    return send(200, TYPES[path.extname(file)] || "application/octet-stream", fs.readFileSync(file));
  });
  await new Promise((resolve) => listener.listen(0, "127.0.0.1", resolve));
  server = { listener, url: "http://127.0.0.1:" + listener.address().port };
  return server;
}

/* spec: { shop: "barber" | "carcare" | "restaurant" | "spa" or a whole shop.js object, change: (shop) => {}, site: "a folder in sites/",
           at: "2027-01-05T14:14", width, height, root: 32 for doubled text, touch, signIn: false, path: "#/visit/...", live: async (body, token) => answer }
   -> what a person can do on it, see below */
export async function open(spec = {}) {
  const { url } = await serve();
  if (!browser) browser = await playwright().chromium.launch();
  const width = spec.width || 390;
  const context = await browser.newContext({
    viewport: { width, height: spec.height || (width < 1000 ? 844 : 900) }, hasTouch: spec.touch ?? width < 1000, deviceScaleFactor: spec.scale || 1,
    reducedMotion: spec.motion ? "no-preference" : "reduce", locale: "en-US", timezoneId: "America/Los_Angeles"
  });
  const errors = [];
  await context.route("**/*", (route) => {
    const to = route.request().url();
    if (to === API && spec.live) return answerLive(route, spec.live);
    if (to.startsWith(url) || /^(data|blob):/.test(to)) return route.continue();
    errors.push("asked another host: " + to);
    return route.abort();
  });
  let base;
  let shop = null;
  if (spec.site) base = url + "/real/" + spec.site + "/owner.html";
  else {
    shop = JSON.parse(JSON.stringify(typeof spec.shop === "object" ? spec.shop : all[spec.shop || "barber"]()));
    shop.console = Object.assign({}, COLOURS, shop.console);
    if (spec.change) spec.change(shop);
    const folder = "shop-" + (made.size + 1);
    if (spec.live) { delete shop.demo; delete shop.demoPin; shop.live = { api: API, stripeKey: "pk_test_nothing" }; shop.privacyUrl = "https://shop.example/privacy"; }
    made.set(folder, { shop });
    base = url + "/" + folder + "/owner.html";
  }
  const p = await context.newPage();
  p.on("pageerror", (err) => errors.push("error on the page: " + (process.env.TRACE ? err.stack : err.message)));
  p.on("console", (message) => { if (message.type() === "error" && !isMissingFile(message) && !(spec.quiet || []).some((words) => (message.text() + message.location().url).includes(words))) errors.push("console: " + message.text() + " " + message.location().url); });
  if (spec.root) await context.addInitScript((size) => { const set = () => document.documentElement && (document.documentElement.style.fontSize = size + "px"); set(); document.addEventListener("DOMContentLoaded", set); }, spec.root);
  if (spec.before) await context.addInitScript(spec.before);
  const time = spec.live ? "" : "?demoTime=" + (spec.at || TUESDAY);
  await p.goto(base + time + (spec.path || ""));
  const one = makePerson(p, context, errors, base + time);
  if (spec.signIn !== false && !spec.live) await one.signIn(shop ? shop.demoPin || "2468" : spec.pin || (/PIN is (\d+)/.exec(await one.text()) || [])[1] || "2468");
  return one;
}

/* live: async (body, token) => the answer of an operation, or null for a connection that dropped. Nothing leaves this machine. */
async function answerLive(route, live) {
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, accept" };
  const request = route.request();
  if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
  const token = /^Bearer (.+)$/.exec(request.headers().authorization || "");
  const got = await live(JSON.parse(request.postData() || "{}"), token ? token[1] : null);
  return got ? route.fulfill({ status: got.ok ? 200 : 400, headers, contentType: "application/json", body: JSON.stringify(got) }) : route.abort("connectionreset");
}

/* A file of the console that is not there yet: the screen says so itself, and the walk goes on. */
function isMissingFile(message) {
  return /404/.test(message.text()) && /\/core\/console\/[a-z]+\.js$/.test(message.location().url);
}

function makePerson(p, context, errors, url) {
  const me = {
    page: p, context, errors, url,
    signIn: async (pin) => {
      await p.locator("#k-pin").fill(pin);
      await p.getByRole("button", { name: "Open the console" }).click();
      await p.locator("#console[data-stage=open] .k-page").first().waitFor();
      await me.quiet();
    },
    /* Nothing on its way any more. */
    quiet: async () => { await p.waitForFunction(() => !document.querySelector("[aria-busy=true]") && !Array.from(document.querySelectorAll(".k-page p.k-soft")).some((one) => /^Getting /.test(one.textContent))); await p.waitForTimeout(60); },
    /* What the slab says now. */
    says: () => p.locator(".k-slab:not([hidden]) .k-slab__say").last().textContent(),
    /* Waits until the slab says it and is ready for a tap, and presses it. */
    slab: async (words) => { await me.slabSays(words); await p.waitForTimeout(740); await p.locator(".k-slab:not([hidden]) .k-slab__go").last().click(); },
    slabSays: async (words) => {
      try { await p.waitForFunction((text) => { const all_ = document.querySelectorAll(".k-slab:not([hidden]) .k-slab__say"); return all_.length && all_[all_.length - 1].textContent.startsWith(text); }, words, { timeout: PATIENCE }); } catch (err) { assert.equal(await me.says().catch(() => "(no slab)"), words); }
    },
    /* A row, a word or a button by its words, wherever it is. The topmost layer first. */
    tap: async (words, options) => {
      const layer = p.locator("dialog[open]").last();
      const from = (await layer.count()) ? layer : p.locator("#console");
      const found = from.locator("button, a, label").filter({ hasText: words }).filter({ visible: true });
      await found.first().waitFor({ timeout: PATIENCE });
      if ((await layer.count())) await p.waitForTimeout(450);
      await found.first().click(options);
      await me.quiet();
    },
    fill: async (label, text) => {
      const layer = p.locator("dialog[open]").last();
      const inside = (from) => from.getByLabel(label, { exact: false }).and(p.locator("input, textarea")).first();
      // On a desktop the list beside it may have a box of nearly the same name.
      for (const from of [layer, p.locator(".k-col--main .k-page"), p.locator(".k-page, .k-cover:not([hidden])")]) if (await inside(from).count()) return inside(from).fill(text);
      throw new Error("there is no box called " + label);
    },
    /* The button of the slip, after its rest. */
    charge: async (words) => { const button = p.locator(".k-slip__go"); await button.waitFor(); if (words) assert.equal(await button.textContent(), words); await p.waitForTimeout(680); await button.click(); },
    slipText: async () => (await p.locator(".k-slip").innerText()),
    sees: async (words) => { try { await p.getByText(words).filter({ visible: true }).first().waitFor({ timeout: PATIENCE }); } catch (err) { throw new assert.AssertionError({ message: "not on the screen: " + words + "\n" + (await ((await p.locator("dialog[open]").count()) ? p.locator("dialog[open]").last().innerText() : me.text())).replace(/\n+/g, " | ").slice(0, 1500) }); } },
    seesNot: async (words) => assert.equal(await p.getByText(words).filter({ visible: true }).count(), 0, "should not be on the screen: " + words),
    text: () => p.locator("#console").innerText(),
    /* Another size of the same page: 360 x 800 with doubled text is resize(360, 800, 32). */
    resize: async (width, height, root) => { await p.setViewportSize({ width, height }); await p.evaluate((size) => { document.documentElement.style.fontSize = size ? size + "px" : ""; }, root || 0); await p.waitForTimeout(120); await me.quiet(); },
    /* The core's own answer, asked past the screen: await shop.core("checkout.get", { bookingId }) */
    core: (op, args) => p.evaluate(([name, a]) => CoreConsole.app.core.admin(name, a || {}), [op, args]),
    route: () => p.evaluate(() => location.hash),
    /* No sideways scrolling, no text cut off, no target under 44 px, nothing under 13 px. */
    fits: async () => assert.deepEqual(await p.evaluate(measure), []),
    shot: async (file, options) => { await p.waitForTimeout(80); await p.screenshot({ path: file, ...options }); return file; },
    close: async () => { const found = errors.slice(); await context.close(); assert.deepEqual(found, []); }
  };
  return me;
}

/* Runs in the page. */
function measure() {
  const out = [];
  const place = document.getElementById("console");
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push("the page scrolls sideways by " + (document.documentElement.scrollWidth - innerWidth));
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  const open_ = Array.from(document.querySelectorAll("dialog[open]")).pop();
  for (const node of (open_ || place).querySelectorAll("*")) {
    const box = node.getBoundingClientRect();
    const style = getComputedStyle(node);
    if (!box.width || !box.height || style.visibility === "hidden" || node.closest(".k-hide, svg")) continue;
    const name = node.tagName.toLowerCase() + "." + node.className + " \"" + node.textContent.trim().slice(0, 40) + "\"";
    if (box.right > innerWidth + 1 || box.left < -1) { if (!node.closest(".k-tablebox")) out.push("out of the page: " + name); }
    if (node.scrollWidth > node.clientWidth + 2 && style.overflowX !== "visible" && !node.matches(".k-tablebox, input")) out.push("cut off: " + name);
    if (node.scrollHeight > node.clientHeight + 3 && style.overflowY === "hidden" && !node.matches(".is-cut")) out.push("cut off below: " + name);
    if (node.matches("button, a, input:not([type=checkbox], [type=radio])") && (box.height < 43.5 || box.width < 24)) out.push("a target of " + Math.round(box.width) + " x " + Math.round(box.height) + ": " + name);
    if (parseFloat(style.fontSize) < 12.9 * rem && node.childNodes.length && Array.from(node.childNodes).some((one) => one.nodeType === 3 && one.textContent.trim())) out.push("text of " + style.fontSize + ": " + name);
  }
  return Array.from(new Set(out)).slice(0, 12);
}

const walks = [];

export function walk(name, does) {
  walks.push({ name, does });
}

/* Prints one line for each walk and ends with 1 when one failed. */
export async function run(url) {
  if (url && process.argv[1] && path.resolve(process.argv[1]) !== fileURLToPath(url)) return;
  const wanted = process.argv[2] || "";
  const picked = walks.filter((one) => one.name.includes(wanted));
  let failed = 0;
  for (const one of picked) {
    const from = Date.now();
    const opened = [];
    const t = { open: async (spec) => { const person = await open(spec); opened.push(person); return person; } };
    try {
      await one.does(t);
      for (const person of opened) await person.close();
      console.log("ok    " + one.name + "  " + (Date.now() - from) + " ms");
    } catch (err) {
      failed += 1;
      console.log("FAIL  " + one.name + "\n      " + String((err && (process.env.TRACE ? err.stack : err.message)) || err).split("\n").slice(0, 30).join("\n      "));
      for (const person of opened) { if (person.errors.length) console.log("      " + person.errors.join("\n      ")); await person.context.close().catch(() => {}); }
    }
  }
  await stop();
  console.log(failed ? failed + " of " + picked.length + " failed" : picked.length + " walks, all fine");
  process.exitCode = failed || !picked.length ? 1 : 0;
}

export async function stop() {
  if (browser) await browser.close();
  if (server) { server.listener.closeAllConnections(); server.listener.close(); }
  browser = null;
  server = null;
}
