/* core.js in a real page: Chromium, a tiny page with no design, demo mode, and the live mode's
   payment step against stand-ins on this machine.

   node sites/core/test/core-browser.mjs           prints one line per check, exits 1 when one fails

   Everything is served from 127.0.0.1. A request to any other host is refused and fails the run. The one
   exception is the live step: the page's call for Stripe.js is answered here, by a stand-in. */

import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { createRequire } from "node:module";

import { CORE } from "./harness.mjs";
import "../engine.js";
import { barber } from "./shops.mjs";

const require = createRequire(import.meta.url);

function playwright() {
  for (const name of ["playwright", "/opt/node22/lib/node_modules/playwright", "/usr/lib/node_modules/playwright", "/usr/local/lib/node_modules/playwright"]) {
    try {
      return require(name);
    } catch (err) {
      // Not installed there.
    }
  }
  throw new Error("core-browser: Playwright is not installed");
}

const NOW = new Date("2027-01-05T17:00:00Z"); // Tuesday, 9 AM in the shop
const TOKEN = "t".repeat(43);

/* ---------- the server ---------- */

const PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="referrer" content="no-referrer">
<title>Core test page</title>
<link rel="icon" href="data:,">
<script defer src="SHOP.js"></script>
<script defer src="../core/engine.js"></script>
<script defer src="../core/core.js"></script>
<script defer src="app.js"></script>
</head>
<body><h1>Core test page</h1><div id="step"></div><button id="go" type="button">Confirm</button><p id="said" role="status"></p></body>
</html>`;

const APP = `
window.core = Core.init(window.SHOP);
window.firstPaint = core.money(core.shop.services[0].priceCents);
window.heard = [];
["catalog", "stock", "line", "line_read", "booking", "order", "account", "notice"].forEach(function (name) {
  core.on(name, function (what) { heard.push({ name: name, elsewhere: what.elsewhere, message: what.message, at: what.at }); });
});
document.getElementById("go").addEventListener("click", async function () {
  const result = await core.pay.confirm();
  window.confirmed = (window.confirmed || []).concat(result);
  document.getElementById("said").textContent = result.ok ? "Booked " + result.booking.ref : result.error.message;
});
window.freeTime = async function () {
  const day = await core.slots({ lines: [{ id: "cut" }], date: "2027-01-06" });
  if (!day.ok) throw new Error(day.error.message);
  return day.slots[0]; // handed back as it is, the way a page does it
};
window.start = async function (idem, slot) {
  const made = await core.book.start({ lines: [{ id: "cut" }], slot: slot || await freeTime(), client: { name: "Pat Sample", email: "pat@example.com" }, agreed: true, idem: idem || core.idem() });
  if (!made.ok) throw new Error(made.error.code + ": " + made.error.message);
  const mounted = await core.pay.mount(document.getElementById("step"), made.payment);
  if (!mounted.ok) throw new Error(mounted.error.message);
  return made;
};`;

const HANDLE = { id: "py_" + "a".repeat(20), token: TOKEN, mode: "pay", amountCents: 2000, holdCents: 0, summary: [], sentences: null, clientSecret: "pi_1_secret_stub", demo: false };

/* The live mode's server, as far as this run needs one. */
function answerApi(body, seen) {
  seen.push(body);
  if (body.op === "catalog.get") {
    const engine = globalThis.CoreEngine;
    return { ok: true, shop: engine.publicConfig(engine.normalize(liveShop("https://api.example/api"))), stock: {}, line: null, pay: { stripeKey: "pk_test_stub", livemode: false } };
  }
  if (body.op === "pay.settle") return { ok: true, status: "succeeded", message: null, failure: null, booking: { ref: "TB-LIVE", status: "confirmed" } };
  return { ok: false, error: { code: "not_found", message: "There is nothing here by that name.", field: null } };
}

function liveShop(api) {
  return Object.assign(barber(), { demo: false, privacyUrl: "https://shop.example/privacy", live: { api, stripeKey: "pk_test_stub" } });
}

async function startServer() {
  const api = [];
  const server = http.createServer((request, response) => {
    const name = new URL(request.url, "http://x").pathname;
    const send = (status, type, text) => { response.writeHead(status, { "content-type": type, "cache-control": "no-store" }); response.end(text); };
    if (name === "/api") {
      let text = "";
      request.on("data", (part) => { text += part; });
      request.on("end", () => send(200, "application/json", JSON.stringify(answerApi(JSON.parse(text), api))));
      return;
    }
    if (/^\/site\/(index|account|live)\.html$/.test(name)) return send(200, "text/html", PAGE.replace("SHOP.js", name.includes("live") ? "shop-live.js" : "shop.js"));
    if (name === "/site/shop.js") return send(200, "text/javascript", "window.SHOP = " + JSON.stringify(barber()) + ";");
    if (name === "/site/shop-live.js") return send(200, "text/javascript", "window.SHOP = " + JSON.stringify(liveShop("http://127.0.0.1:" + server.address().port + "/api")) + ";");
    if (name === "/site/app.js") return send(200, "text/javascript", APP);
    const file = /^\/core\/([a-z-]+\.js)$/.exec(name);
    if (file && fs.existsSync(path.join(CORE, file[1]))) return send(200, "text/javascript", fs.readFileSync(path.join(CORE, file[1])));
    return send(404, "text/plain", "Not here");
  });
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  return { api, address: "http://127.0.0.1:" + server.address().port, close: () => { server.closeAllConnections(); server.close(); } };
}

/* ---------- pages ---------- */

const STRIPE_STUB = `window.Stripe = function (key) {
  return {
    elements: function (settings) {
      return { create: function () {
        const on = {};
        return { on: function (name, fn) { on[name] = fn; }, mount: function (node) { node.textContent = "Stripe stand-in"; setTimeout(function () { on.ready(); }, 0); }, destroy: function () {} };
      } };
    },
    confirmPayment: async function (request) {
      if (location.search.includes("bank")) {
        const back = new URL(request.confirmParams.return_url);
        back.searchParams.set("payment_intent", "pi_1");
        back.searchParams.set("payment_intent_client_secret", "pi_1_secret_stub");
        back.searchParams.set("redirect_status", "succeeded");
        location.href = back.href;
        return new Promise(function () {});
      }
      return { paymentIntent: { status: "succeeded" } };
    }
  };
};`;

async function visitor(chromium, address, options) {
  const context = await chromium.newContext(options || {});
  await context.clock.setFixedTime(NOW);
  context.setDefaultTimeout(10000);
  const seen = { requests: [], elsewhere: [], errors: [] };
  await context.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(address + "/")) return route.continue();
    seen.elsewhere.push(url);
    if (url === "https://js.stripe.com/endive/stripe.js") return route.fulfill({ contentType: "text/javascript", body: STRIPE_STUB });
    return route.abort();
  });
  context.on("request", (request) => { seen.requests.push(request.url()); });
  const open = async (where) => {
    const page = await context.newPage();
    page.on("pageerror", (err) => seen.errors.push(String(err)));
    page.on("console", (message) => { if (["error", "warning"].includes(message.type())) seen.errors.push(message.text()); });
    await page.goto(address + "/site/" + where);
    return page;
  };
  return { context, seen, open, files: () => seen.requests.map((url) => path.basename(new URL(url).pathname)) };
}

/* ---------- the checks ---------- */

// What the first screen reads from, then the rest (API.md section 10).
const FIRST = ["tables.js", "ops.js", "ops-book.js", "ops-order.js", "store-local.js", "gateway-demo.js", "seed.js"];
const ORDER = FIRST.concat(["ops-pay.js", "ops-extras.js", "ops-account.js", "ops-clients.js", "ops-staff.js", "ops-owner.js"]);

const checks = {
  async "the first paint needs three scripts, ready() brings the rest once and in order"(me) {
    const page = await me.open("index.html");
    assert.equal(await page.evaluate(() => window.firstPaint), "$40");
    assert.deepEqual(me.files(), ["index.html", "shop.js", "engine.js", "core.js", "app.js"]);
    // The second part is held back at the door: the free days must not wait for it.
    let letIn = null;
    const held = new Promise((resolve) => { letIn = resolve; });
    await me.context.route(/\/core\/ops-(pay|extras|account|clients|staff|owner)\.js$/, async (route) => { await held; await route.continue(); });
    const answers = await page.evaluate(async () => Promise.all([core.ready(), core.ready(), core.days({ lines: [{ id: "cut" }], count: 7 }), core.ready()]));
    answers.forEach((answer) => assert.equal(answer.ok, true, JSON.stringify(answer)));
    assert.equal(answers[2].days.length, 7);
    assert.equal(await page.evaluate(() => CoreOps.list().some((op) => op.name === "pay.settle")), false, "paying is not in the page yet");
    letIn();
    assert.equal((await page.evaluate(() => core.gallery())).ok, true, "an operation of the second part waits for it");
    assert.deepEqual(me.files().slice(5), ORDER);
    assert.deepEqual(await page.evaluate(() => Array.from(document.head.querySelectorAll("script")).slice(4).map((tag) => tag.src.split("/").pop())), ORDER);
    assert.ok(await page.evaluate(() => Array.from(document.head.querySelectorAll("script")).every((tag) => tag.src.startsWith(location.origin))));
  },

  async "a booking, with a declined card and a second try, pressed twice"(me) {
    const page = await me.open("index.html?outcomes");
    const made = await page.evaluate(() => window.start());
    assert.equal(made.booking.status, "pending");
    const step = page.locator("#step");
    const note = "Preview. This is not sent to the shop. Nothing is booked or charged. No card is asked for: on the live site, the card field from Stripe appears here.";
    assert.equal((await step.innerText()).split(note).length, 2, "all of it, once");
    assert.equal((await step.innerText()).match(/charged\./g).length, 1);
    assert.equal(await step.locator("input:not([type=radio])").count(), 0, "no card field");
    assert.equal(await step.locator("fieldset legend").first().innerText(), "Payment preview");
    await page.getByLabel("The card is declined").check();
    await page.locator("#go").click();
    await page.waitForFunction(() => (window.confirmed || []).length === 1);
    assert.match(await page.locator("#said").innerText(), /declined/);
    await page.getByLabel("The payment goes through").check();
    await page.locator("#go").dblclick();
    await page.waitForFunction(() => window.confirmed.length === 3);
    const results = await page.evaluate(() => window.confirmed);
    assert.equal(results[1].booking.status, "confirmed");
    assert.equal(results[2].booking.ref, results[1].booking.ref);
    assert.equal(await page.locator("#said").innerText(), "Booked " + made.booking.ref);
    const mine = await page.evaluate((token) => core.manage.get(token), made.token);
    assert.equal(mine.booking.status, "confirmed");
    const calendar = await page.evaluate((booking) => core.ics(booking), mine.booking);
    assert.ok(decodeURIComponent(calendar).includes("UID:" + made.booking.ref + "@test-barber"));
  },

  async "going back from the payment gives the time free at once, and what is paid stays"(me) {
    const page = await me.open("index.html");
    const slot = await page.evaluate(() => window.freeTime());
    const made = await page.evaluate((time) => window.start(undefined, time).then((one) => (window.made = one)), slot);
    assert.equal(made.booking.status, "pending");
    const answers = await page.evaluate(() => Promise.all([core.pay.leave(window.made), core.pay.leave(window.made)]));
    assert.deepEqual(answers, [{ ok: true, left: true }, { ok: true, left: true }]);
    assert.equal(await page.locator("#step fieldset").count(), 0);
    const again = await page.evaluate((time) => window.start(undefined, time).then((one) => (window.made = one)), slot);
    assert.equal(again.ok, true, JSON.stringify(again));
    assert.notEqual(again.booking.ref, made.booking.ref);
    await page.locator("#go").click();
    await page.waitForFunction(() => (window.confirmed || []).length === 1);
    const late = await page.evaluate(() => core.pay.leave(window.made));
    assert.equal(late.left, false);
    assert.equal(late.paid.booking.status, "confirmed");
    assert.equal((await page.evaluate((token) => core.manage.get(token), again.token)).booking.status, "confirmed");
  },

  async "at large type on a narrow phone the box of the payment step holds its label"(me) {
    const page = await me.open("index.html");
    await page.setViewportSize({ width: 320, height: 700 });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await page.evaluate(() => window.start());
    const [box, label, wide] = await page.evaluate(() => [
      document.querySelector("#step fieldset").getBoundingClientRect().right, document.querySelector("#step legend").getBoundingClientRect().right, document.documentElement.scrollWidth
    ]);
    assert.ok(label <= box, "the label ends at " + label + ", its box at " + box);
    assert.ok(wide <= 320, "the page is " + wide + " wide");
  },

  async "a reload in the middle goes on with the same booking and the same payment"(me) {
    const page = await me.open("index.html");
    const idem = "6f1c2a34-0b7e-4c11-9a55-0123456789ab";
    const slot = await page.evaluate(() => window.freeTime());
    const one = await page.evaluate(([key, time]) => window.start(key, time), [idem, slot]);
    await page.reload();
    const two = await page.evaluate(([key, time]) => window.start(key, time), [idem, slot]);
    assert.equal(two.booking.ref, one.booking.ref);
    assert.equal(two.payment.id, one.payment.id);
    await page.locator("#go").click();
    await page.waitForFunction(() => (window.confirmed || []).length === 1);
    assert.equal((await page.evaluate(() => window.confirmed[0])).booking.status, "confirmed");
  },

  async "two tabs hear each other: a booking, a new price, signing in"(me) {
    const site = await me.open("index.html");
    const desk = await me.open("account.html");
    assert.equal((await site.evaluate(() => core.ready())).ok, true);
    assert.equal((await desk.evaluate(() => core.ready())).ok, true);
    await site.evaluate(() => { heard.length = 0; });
    const answers = await desk.evaluate(async () => {
      const made = await window.start();
      const paid = await core.pay.confirm();
      const pin = await core.staff.pin({ pin: "2468" });
      const saved = await core.admin.catalog.save({ set: { "services.cut.priceCents": 4800 } });
      return { made, paid, pin, saved };
    });
    for (const name of Object.keys(answers)) assert.equal(answers[name].ok, true, name + ": " + JSON.stringify(answers[name].error));
    await site.waitForFunction(() => heard.some((what) => what.name === "booking" && what.elsewhere) && heard.some((what) => what.name === "catalog" && what.elsewhere));
    assert.equal(await site.evaluate(() => core.money(core.shop.services[0].priceCents)), "$48");
    assert.equal(await site.evaluate(() => core.staff.signedIn()), false, "the staff session belongs to the other tab");
    const taken = await site.evaluate((time) => core.slots({ lines: [{ id: "cut" }], date: "2027-01-06", resourceId: time.resourceId }), { resourceId: answers.made.booking.resourceId });
    assert.ok(!taken.slots.some((slot) => slot.start === answers.made.booking.start), "the time is gone here too");
    const token = await desk.evaluate(async () => {
      const link = await core.account.link("pat@example.com");
      return link.demoLink;
    });
    await site.evaluate(() => { heard.length = 0; });
    await desk.goto(token);
    const opened = await desk.evaluate(() => core.account.open(core.token("in")));
    assert.equal(opened.ok, true, JSON.stringify(opened));
    await site.waitForFunction(() => heard.some((what) => what.name === "account" && what.elsewhere));
    assert.equal(await site.evaluate(() => core.account.signedIn()), true);
  },

  async "the line: when it was last read, asked again when the page comes back, and why it is paused"(me) {
    const page = await me.open("index.html");
    const first = await page.evaluate(async () => { await core.ready(); return { catalog: (await core.catalog()).line.readAt, now: core.time.now(), heard: heard.filter((what) => what.name === "line_read") }; });
    assert.equal(first.catalog, first.now);
    assert.equal(first.heard[0].at, first.now);
    await me.context.clock.setFixedTime(new Date(NOW.getTime() + 61000));
    const count = await page.evaluate(() => heard.filter((what) => what.name === "line_read").length);
    await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
    await page.waitForFunction((before) => heard.filter((what) => what.name === "line_read").length > before, count);
    assert.equal(await page.evaluate(async () => (await core.catalog()).line.readAt), first.now + 61000);
    const line = await page.evaluate(async () => {
      await core.staff.pin({ pin: "2468" });
      await core.admin.queue.pause({ on: true, reason: "The power is out", minutes: 30 });
      return core.line();
    });
    assert.deepEqual([line.paused, line.reason, line.until], [true, "The power is out", first.now + 61000 + 30 * 60000]);
  },

  async "a link: the address bar and the history are clean once it is read, and a reload still works"(me) {
    const page = await me.open("account.html?x=1#m=" + TOKEN);
    assert.equal(await page.evaluate(() => core.token("m")), TOKEN);
    assert.equal(await page.evaluate(() => location.search + location.hash), "?x=1");
    assert.ok(!page.url().includes(TOKEN));
    await page.reload();
    assert.equal(await page.evaluate(() => core.token("m")), TOKEN);
    assert.ok(!(await page.evaluate(() => JSON.stringify(Object.assign({}, localStorage)))).includes(TOKEN));
    const other = await me.open("account.html");
    assert.equal(await other.evaluate(() => core.token("m")), null);
    assert.ok(!me.seen.requests.some((url) => url.includes(TOKEN)), "it never went over the wire");
  },

  async "a window where storage throws still books, and says that nothing is kept"(me) {
    await me.context.addInitScript(() => {
      for (const name of ["localStorage", "sessionStorage", "indexedDB"]) {
        Object.defineProperty(window, name, { get() { throw new DOMException("The operation is insecure.", "SecurityError"); } });
      }
    });
    const page = await me.open("index.html");
    await page.evaluate(() => window.start());
    const paid = await page.evaluate(() => core.pay.confirm());
    assert.equal(paid.booking.status, "confirmed");
    const notices = await page.evaluate(() => heard.filter((what) => what.name === "notice").map((what) => what.message));
    assert.equal(notices.length, 1);
    assert.match(notices[0], /not keeping changes/);
  },

  async "core.parts and core.qr come when they are first used"(me) {
    const page = await me.open("index.html");
    const made = await page.evaluate(async () => {
      const result = await window.start();
      core.pay.unmount();
      window.part = core.parts.pay(document.getElementById("step"), result.payment, {});
      document.body.appendChild(core.qr("https://shop.example/pass/" + "x".repeat(40), { title: "Your pass" }));
      return result;
    });
    await page.waitForSelector("svg[viewBox] path");
    assert.equal(await page.locator("svg").getAttribute("aria-label"), "Your pass");
    const pay = page.locator("#step button").first();
    await pay.waitFor();
    await page.waitForFunction(() => { const go = document.querySelector("#step button"); return go && go.getAttribute("aria-disabled") !== "true"; });
    await pay.click();
    const result = await page.evaluate(() => window.part.promise);
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(result.booking.ref, made.booking.ref);
    assert.equal(me.files().filter((name) => name === "parts.js").length, 1);
    assert.equal(me.files().filter((name) => name === "qr.js").length, 1);
  },

  async "the page behind the emailed links: a visit is shown and cancelled with core.parts.fromLink"(me) {
    const page = await me.open("index.html");
    const made = await page.evaluate(async () => { const result = await window.start(); await core.pay.confirm(); return result; });
    const link = await me.open("account.html#m=" + made.token);
    const early = await link.evaluate(() => { window.part = core.parts.fromLink(document.getElementById("step"), {}); return [window.part.name, window.part.root]; });
    assert.deepEqual(early, [null, null], "it is not there yet, and that is no error");
    const shown = link.locator("#step");
    await shown.getByText(made.booking.ref).first().waitFor();
    assert.equal(await link.evaluate(() => window.part.name), "manage");
    assert.equal(await link.evaluate(() => location.hash), "");
    await shown.getByRole("button", { name: /cancel/i }).first().click();
    await shown.locator(".c-manage__button--danger").first().click();
    await link.waitForFunction((token) => core.manage.get(token).then((answer) => answer.booking.status === "cancelled"), made.token);
    await page.waitForFunction(() => heard.some((what) => what.name === "booking" && what.elsewhere));
  },

  async "live: Stripe.js only at the payment step, and back from the bank's page"(me, server) {
    server.api.length = 0;
    const page = await me.open("live.html?bank");
    assert.equal((await page.evaluate(() => core.ready())).ok, true);
    assert.deepEqual(me.files().filter((name) => name !== "api").slice(5), ["live.js"]);
    assert.deepEqual(me.seen.elsewhere, []);
    const mounted = await page.evaluate((handle) => core.pay.mount(document.getElementById("step"), handle), HANDLE);
    assert.equal(mounted.ok, true, JSON.stringify(mounted));
    assert.deepEqual(me.seen.elsewhere, ["https://js.stripe.com/endive/stripe.js"]);
    await Promise.all([page.waitForURL(/payment_intent=pi_1/), page.evaluate(() => { core.pay.confirm(); })]);
    await page.waitForFunction(() => !!window.core);
    const back = await page.evaluate(() => core.pay.resume());
    assert.equal(back.ok, true, JSON.stringify(back));
    assert.equal(back.booking.ref, "TB-LIVE");
    assert.equal(await page.evaluate(() => location.search), "?bank=");
    assert.equal(server.api.filter((call) => call.op === "pay.settle").length, 1);
    assert.equal(await page.evaluate(() => core.pay.resume()), null);
    me.seen.elsewhere.length = 0; // looked at above
  }
};

/* ---------- the run ---------- */

const server = await startServer();
const chromium = await playwright().chromium.launch();
const only = process.argv[2];
let failed = 0;
try {
  for (const name of Object.keys(checks)) {
    if (only && !name.includes(only)) continue;
    const me = await visitor(chromium, server.address);
    const began = Date.now();
    try {
      await checks[name](me, server);
      assert.deepEqual(me.seen.elsewhere, [], "no request to any other host");
      assert.deepEqual(me.seen.errors, [], "nothing in the console");
      console.log("ok      " + name + " (" + (Date.now() - began) + " ms)");
    } catch (err) {
      failed += 1;
      console.log("FAILED  " + name + "\n" + (err.stack || err) + "\n" + me.seen.errors.slice(0, 5).join("\n"));
    }
    await me.context.close();
  }
} finally {
  await chromium.close();
  server.close();
}
console.log(failed ? failed + " failed" : "all " + Object.keys(checks).length + " checks passed");
process.exitCode = failed ? 1 : 0;
