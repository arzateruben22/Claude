/* How a demo is filled in a real browser: a visitor is answered before all of it is there, and a page that is closed
   halfway, a second tab, another ?demoTime and a reload all end with the whole shop, once.

   Run: node test/seed-browser.mjs      with the times of each step: CORE_TEST_PACE=1 node test/seed-browser.mjs
   Needs Playwright with Chromium. Nothing leaves the machine. */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { all } from "./shops.mjs";

const CORE = fileURLToPath(new URL("../", import.meta.url));
const AT = "?demoTime=2027-01-05T13:10"; // every test shop is open

function findPlaywright() {
  const require = createRequire(import.meta.url);
  for (const name of ["playwright", "/opt/node22/lib/node_modules/playwright"]) {
    try {
      return require(name);
    } catch (err) {
      if (err.code !== "MODULE_NOT_FOUND") throw err;
    }
  }
  console.log("Playwright is not installed here, so this run was left out.");
  return process.exit(0);
}

const PAGE = "<!doctype html><title>Test shop</title><link rel=\"icon\" href=\"data:,\"><script src=\"shop.js\"></script>" +
  "<script src=\"/core/engine.js\"></script><script src=\"/core/core.js\"></script><script>window.core = Core.init(window.SHOP);</script>";

async function startServer() {
  const server = http.createServer((request, response) => {
    const name = new URL(request.url, "http://x").pathname;
    const send = (status, type, text) => { response.writeHead(status, { "content-type": type, "cache-control": "no-store" }); response.end(text); };
    const page = /^\/(\w+)\/(index\.html|shop\.js)$/.exec(name);
    if (page && all[page[1]]) return page[2] === "shop.js" ? send(200, "text/javascript", "window.SHOP = " + JSON.stringify(all[page[1]]()) + ";") : send(200, "text/html", PAGE);
    const file = /^\/core\/([a-z-]+\.js)$/.exec(name);
    if (file && fs.existsSync(path.join(CORE, file[1]))) return send(200, "text/javascript", fs.readFileSync(path.join(CORE, file[1])));
    return send(404, "text/plain", "Not here");
  });
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  return { address: "http://127.0.0.1:" + server.address().port, close: () => { server.closeAllConnections(); server.close(); } };
}

/* Runs in the page before its own scripts. holdAt: the filling stops for good when so many of its parts are written,
   as if the page were about to be closed at that moment. */
function watch(holdAt) {
  window.steps = [];
  window.isHeld = false;
  const real = { set: Storage.prototype.setItem, post: MessagePort.prototype.postMessage, idle: window.requestIdleCallback };
  Storage.prototype.setItem = function (key, text) {
    real.set.call(this, key, text);
    if (!/^core:.+:v2$/.test(key)) return;
    const mark = JSON.parse(text).tables.counters.find((one) => one.id === "sample:filling");
    window.steps.push(mark ? mark.value : "whole");
    if (mark && mark.value === holdAt) window.isHeld = true;
  };
  MessagePort.prototype.postMessage = function (...given) { if (!window.isHeld) real.post.apply(this, given); };
  window.requestIdleCallback = (fn, options) => (window.isHeld ? 0 : real.idle.call(window, fn, options));
  /* What the device keeps for the shop: how far it is, and who is in it. */
  window.kept = function () {
    const doc = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((key) => /^core:.+:v2$/.test(key))));
    const ids = (table) => (doc.tables[table] || []).map((row) => row.id).sort().join(" ");
    const mark = doc.tables.counters.find((one) => one.id === "sample:filling");
    return { filling: mark ? mark.value : null, bookings: ids("bookings"), clients: ids("clients"), orders: ids("orders"), payments: ids("payments"), reservations: (doc.tables.reservations || []).length };
  };
  window.days = () => {
    const [service] = window.SHOP.services;
    const variants = Object.fromEntries((service.variants || []).map((id) => [id, window.SHOP.variants.find((one) => one.id === id).choices[0].id]));
    return window.core.days({ lines: [{ id: service.id, qty: 1, variants }], count: 14 });
  };
}

async function visitor(chromium, address) {
  const context = await chromium.newContext();
  context.setDefaultTimeout(20000);
  const errors = [];
  await context.route("**/*", (route) => (route.request().url().startsWith(address + "/") ? route.continue() : route.abort()));
  const open = async (shop, options) => {
    const { holdAt = null, search = AT } = options || {};
    const page = await context.newPage();
    page.on("pageerror", (err) => errors.push(String(err)));
    page.on("console", (message) => { if (["error", "warning"].includes(message.type())) errors.push(message.text()); });
    await page.addInitScript(watch, holdAt);
    await page.goto(address + "/" + shop + "/index.html" + search);
    return page;
  };
  return { context, errors, open };
}

const whole = (page) => page.waitForFunction(() => window.kept().filling === null).then(() => page.evaluate(() => window.kept()));

const checks = {
  async "ready() comes with today and the next days, and the past after it"(me) {
    for (const shop of Object.keys(all)) {
      const page = await me.open(shop);
      const seen = await page.evaluate(async () => {
        await core.ready();
        const atReady = window.steps.slice();
        const catalog = await core.catalog();
        const early = window.steps.slice();
        const pin = await core.staff.pin({ pin: "2468" }); // whoever signs in gets all of it
        const today = await core.admin.today({});
        return { atReady, early, steps: window.steps.slice(), ok: [catalog.ok, pin.ok, today.ok] };
      });
      assert.deepEqual(seen.ok, [true, true, true], shop);
      assert.ok(!seen.atReady.includes("whole") && seen.atReady.includes(1), shop + ": ready with the first part, " + seen.atReady);
      // A question of the visitor may be counted in between, which saves again. The filling itself saves four times.
      assert.deepEqual(seen.steps.filter((step, i) => step !== seen.steps[i - 1]), [0, 1, 2, "whole"], shop);
      await page.close();
    }
  },

  async "a page closed while it fills the demo, whenever that is: the next one has the whole shop"(me, other) {
    const right = await whole(await opened(other, "spa"));
    for (const holdAt of [0, 1, 2]) {
      const visit = await other();
      const first = await visit.open("spa", { holdAt });
      await first.evaluate(() => { core.ready(); });
      await first.waitForFunction(() => window.isHeld);
      await first.close();
      const second = await visit.open("spa");
      assert.equal(await second.evaluate(() => core.ready().then((answer) => answer.ok)), true);
      const days = await second.evaluate(() => window.days());
      assert.equal(days.ok, true, JSON.stringify(days));
      assert.deepEqual(await whole(second), right, "closed after part " + holdAt);
      assert.deepEqual((await second.evaluate(() => window.days())).days, days.days, "the days asked for early are the days there are");
      await second.reload();
      assert.equal(await second.evaluate(() => core.ready().then((answer) => answer.ok)), true);
      assert.deepEqual(await whole(second), right, "and after a reload");
      assert.deepEqual(visit.errors, []);
      await visit.context.close();
    }
  },

  async "a second tab: answered from what is there, waits for the rest, and takes over when the first is closed"(me, other) {
    const right = await whole(await opened(other, "spa"));
    const first = await me.open("spa", { holdAt: 1 });
    await first.evaluate(() => { core.ready(); });
    await first.waitForFunction(() => window.isHeld);
    const second = await me.open("spa");
    await second.evaluate(() => { window.asked = {}; core.ready().then(() => { window.asked.ready = true; return core.catalog(); }).then(() => { window.asked.catalog = true; }); core.staff.pin({ pin: "2468" }).then((answer) => { window.asked.pin = answer.ok; }); });
    await second.waitForFunction(() => window.asked.catalog);
    await second.waitForTimeout(400);
    assert.deepEqual(await second.evaluate(() => [window.asked.pin === undefined, window.kept().filling]), [true, 1], "the first tab is still at it");
    await first.close();
    await second.waitForFunction(() => window.asked.pin === true);
    assert.deepEqual(await whole(second), right);
  },

  async "two tabs opened at once fill it once"(me, other) {
    const right = await whole(await opened(other, "restaurant", " "));
    const [one, two] = await Promise.all([me.open("restaurant", { search: "" }), me.open("restaurant", { search: "" })]);
    await Promise.all([one, two].map((page) => page.evaluate(() => core.ready())));
    assert.deepEqual(await whole(one), right);
    assert.deepEqual(await whole(two), right);
    const steps = await Promise.all([one, two].map((page) => page.evaluate(() => window.steps.filter((step) => step === "whole").length > 0 && window.steps[0] === 0)));
    assert.equal(steps.filter(Boolean).length, 1, "one of them did the work");
  },

  async "another ?demoTime while the first is still being filled starts the demo again, whole"(me, other) {
    const evening = "?demoTime=2027-01-06T15:20";
    const right = await whole(await opened(other, "barber", evening));
    const first = await me.open("barber");
    await first.evaluate(() => core.ready());
    const second = await me.open("barber", { search: evening });
    await second.evaluate(() => core.ready());
    assert.deepEqual(await whole(second), right);
    await first.close();
    const third = await me.open("barber", { search: "" });
    assert.equal(await third.evaluate(() => core.staff.pin({ pin: "2468" }).then(() => core.admin.today({})).then((answer) => answer.ok)), true);
    assert.deepEqual(await whole(third), right);
  }
};

/* A visitor whose first page fills the demo without anything in its way. */
async function opened(other, shop, search) {
  const page = await (await other()).open(shop, search ? { search: search.trim() } : {});
  await page.evaluate(() => core.ready());
  return page;
}

const { chromium } = findPlaywright();
const server = await startServer();
const browser = await chromium.launch();
const wanted = process.argv[2] || "";
let failed = 0;
let count = 0;
for (const [name, check] of Object.entries(checks).filter(([title]) => title.includes(wanted))) {
  const from = performance.now();
  const visits = [];
  const other = async () => { const visit = await visitor(browser, server.address); visits.push(visit); return visit; };
  count += 1;
  try {
    const me = await other();
    await check(me, other);
    for (const visit of visits) assert.deepEqual(visit.errors, []);
    console.log("ok      " + name + " (" + Math.round(performance.now() - from) + " ms)");
  } catch (err) {
    failed += 1;
    console.log("FAILED  " + name + "\n" + (err.stack || err) + "\n" + visits.map((visit) => visit.errors.join("\n")).join("\n"));
  }
  await Promise.all(visits.map((visit) => visit.context.close().catch(() => {})));
}
await browser.close();
server.close();
console.log(failed ? failed + " of " + count + " checks failed" : "all " + count + " checks passed");
process.exitCode = failed ? 1 : 0;
