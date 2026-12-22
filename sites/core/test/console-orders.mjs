/* What a person does with orders, the line and codes in the owner console: node sites/core/test/console-orders.mjs
   One walk only: node sites/core/test/console-orders.mjs "start an order"
   Orders are looked for, never written down: the sample day changes with seed.js. */

import assert from "node:assert/strict";

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

import { CORE } from "./harness.mjs";
import { run, walk } from "./console-kit.mjs";

const require = createRequire(import.meta.url);

const KITCHEN = { width: 1180, height: 820, touch: true };

async function ordersOf(shop) {
  const got = await shop.core("orders");
  assert.ok(got.ok, JSON.stringify(got));
  return got;
}

const statusOf = async (shop, id) => (await shop.core("order.get", { id })).order.status;
const open = async (shop, hash) => { await shop.page.evaluate((to) => { location.hash = to; }, hash); await shop.page.locator(`.k-page[data-screen="${hash.slice(2).split("/")[0]}"], .k-page[data-screen=kitchen]`).first().waitFor(); await shop.quiet(); };

walk("start an order, call it ready, stop the email", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const [first, second] = (await ordersOf(shop)).received;
  await shop.slab("Start " + first.number);
  await shop.sees(first.number + " is started.");
  assert.equal(await statusOf(shop, first.id), "making");
  await shop.slabSays("Start " + second.number);
  await shop.tap(/^Making/);
  await shop.page.locator(`[data-key="pick-${first.id}"]`).click();
  await shop.slab(first.number + " is ready");
  await shop.sees("gets the email in 20 seconds");
  assert.equal(await statusOf(shop, first.id), "ready");
  await shop.tap("Stop it");
  assert.equal(await statusOf(shop, first.id), "making");
  await shop.fits();
});

/* An order taken past the screen, for a walk that needs one. */
async function newOrder(shop, more) {
  const got = await shop.page.evaluate(async (args) => {
    const core = CoreConsole.app.core;
    let got = null;
    // The first thing on the menu that needs no choice and is sold today.
    for (const item of core.shop.items.filter((one) => !(one.groups || []).some((group) => group.min))) {
      const variants = Object.fromEntries((item.variants || []).map((id) => [id, core.shop.variants.find((one) => one.id === id).choices[0].id]));
      got = await core.admin("order.new", Object.assign({ lines: [{ id: item.id, qty: 1, options: [], variants }], pickup: "asap", client: { name: "Rosa Bell" }, pay: "none", idem: core.idem() }, args));
      if (got.ok || got.error.code !== "sold_out") break;
    }
    return got;
  }, more || {});
  assert.ok(got.ok, JSON.stringify(got));
  return got.order;
}

/* A code with one wash on it, sold at the counter. */
async function newCode(shop, itemId) {
  const got = await shop.page.evaluate(async (id) => {
    const core = CoreConsole.app.core;
    const item = core.shop.items.find((one) => one.id === id) || core.shop.items[2] || core.shop.items[0];
    const variants = Object.fromEntries((item.variants || []).map((one) => [one, core.shop.variants.find((two) => two.id === one).choices[0].id]));
    const sold = await core.admin("purchase.new", { lines: [{ id: item.id, qty: 1, options: [], variants }], client: { name: "Araceli Vega" }, pay: "cash", idem: core.idem() });
    return sold.ok ? Object.assign(sold.vouchers[0], { itemName: item.name }) : sold;
  }, itemId || null);
  assert.ok(got.shown, JSON.stringify(got));
  return got;
}

walk("two fast taps on Start do one step, on the phone and in the kitchen", async (t) => {
  const phone = await t.open({ site: "now-serving" });
  const [first, second] = (await ordersOf(phone)).received;
  await phone.slabSays("Start " + first.number);
  await phone.page.waitForTimeout(740);
  await phone.page.locator(".k-slab__go").dblclick();
  await phone.quiet();
  await phone.page.waitForTimeout(300);
  assert.equal(await statusOf(phone, first.id), "making");
  assert.equal(await statusOf(phone, second.id), "received");

  const kitchen = await t.open({ site: "now-serving", ...KITCHEN });
  const [one, two] = (await ordersOf(kitchen)).received;
  await kitchen.page.waitForTimeout(740);
  const box = await kitchen.page.locator(`[data-key="go-${one.id}"]`).boundingBox();
  for (let i = 0; i < 3; i += 1) { await kitchen.page.mouse.click(box.x + 40, box.y + 30); await kitchen.page.waitForTimeout(90); }
  await kitchen.quiet();
  assert.equal(await statusOf(kitchen, one.id), "making");
  assert.equal(await statusOf(kitchen, two.id), "received");
});

walk("the kitchen: three columns, a button in every ticket, no slab", async (t) => {
  const shop = await t.open({ site: "now-serving", ...KITCHEN });
  const all = await ordersOf(shop);
  for (const [say, name] of [["New", "received"], ["Making", "making"], ["Ready", "ready"]]) await shop.sees(new RegExp("^" + say + ", " + all[name].length + "$"));
  assert.equal(await shop.page.locator(".k-slab:not([hidden])").count(), 0);
  assert.equal(await shop.page.evaluate(() => CoreConsole.app.prefs.awake), true);
  const order = all.making[0];
  await shop.page.waitForTimeout(740);
  await shop.page.locator(`[data-key="go-${order.id}"]`).click();
  await shop.quiet();
  assert.equal(await statusOf(shop, order.id), "ready");
  await shop.page.waitForTimeout(740);
  await shop.page.locator(`[data-key="go-${order.id}"]`).click();
  await shop.quiet();
  assert.equal(await statusOf(shop, order.id), "picked_up");
  await shop.sees(all.done.length + 1 + " picked up today");
  await shop.tap("Later: ");
  await shop.sees("Later today");
  await shop.tap("Close");
  await shop.fits();
});

walk("an order by phone, paid in cash when it is picked up", async (t) => {
  const shop = await t.open({ shop: "restaurant" });
  await open(shop, "#/take-order");
  await shop.page.locator("[data-key=item-taco]").click();
  await shop.tap("Put it on the order");
  await shop.sees("Choose one.");
  await shop.tap("Red salsa");
  await shop.tap("Put it on the order");
  await shop.tap("One more");
  await shop.slab("Take the order, ");
  await shop.sees("Type a name to call out.");
  await shop.fill("Name for the order", "Rosa Bell-Ortega");
  await shop.slab("Take the order, ");
  await shop.tap("At pickup");
  await shop.charge("Take the order, paid later");
  await shop.sees(/^Order \d+ is in\.$/);
  await shop.tap("Done");
  await shop.quiet();
  const order = (await ordersOf(shop)).received.find((one) => one.name === "Rosa Bell-Ortega");
  assert.ok(order && order.due > 0, "the order is there, and unpaid");
  assert.equal(order.lines[0].qty, 2);
  await shop.page.locator(`[data-key="pick-${order.id}"]`).click();
  await shop.sees("Not paid, ");
  await shop.sees("Rosa Bell-Ortega");
  await shop.slab("Start " + order.number);
  await shop.tap(/^Making/);
  await shop.page.locator(`[data-key="pick-${order.id}"]`).click();
  await shop.slab(order.number + " is ready");
  await shop.tap(/^Ready/);
  await shop.page.locator(`[data-key="pick-${order.id}"]`).click();
  const money = await shop.page.evaluate((cents) => CoreConsole.app.exact(cents), order.due);
  await shop.slab("Take " + money + " for " + order.number);
  assert.match(await shop.slipText(), new RegExp("Order " + order.number + ", not paid yet"));
  await shop.tap(/^Cash$/);
  await shop.tap("$20");
  await shop.sees("Give back ");
  await shop.charge("I have " + money + " in cash");
  await shop.sees("Paid. " + money + " in cash");
  await shop.tap("Done");
  const now = await shop.core("order.get", { id: order.id });
  assert.deepEqual([now.order.status, now.order.due, now.payments[0].mode, now.payments[0].amountCents], ["picked_up", 0, "cash", order.due]);
});

walk("the slip's rest: a double tap on the slab takes no money", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = await newOrder(shop);
  for (const status of ["making", "ready"]) assert.ok((await shop.core("order.status", { id: order.id, status })).ok);
  await open(shop, "#/order/" + order.id);
  await shop.slabSays("Take ");
  await shop.page.waitForTimeout(740);
  const box = await shop.page.locator(".k-slab__go").boundingBox();
  await shop.page.mouse.click(box.x + 60, box.y + 30);
  await shop.page.locator(".k-slip__go").waitFor();
  await shop.page.mouse.click(box.x + 60, box.y + 30);
  await shop.page.waitForTimeout(200);
  assert.equal((await shop.core("order.get", { id: order.id })).order.due, order.due);
});

walk("cancel an order and give the money back", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = (await ordersOf(shop)).making[0];
  const cents = order.receipts.reduce((sum, one) => sum + one.amountCents - one.refundedCents, 0);
  const money = await shop.page.evaluate((one) => CoreConsole.app.exact(one), cents);
  await open(shop, "#/order/" + order.id);
  await shop.tap("Other");
  await shop.tap("Cancel " + order.number);
  assert.match(await shop.slipText(), /The kitchen has started this one\./);
  await shop.fill("Why?", "The oven is down");
  await shop.charge("Cancel " + order.number + " and return " + money);
  await shop.sees(order.number + " is canceled.");
  await shop.tap("Done");
  const now = await shop.core("order.get", { id: order.id });
  assert.equal(now.order.status, "cancelled");
  assert.equal(now.payments.reduce((sum, one) => sum + one.refundedCents, 0), cents);
  await shop.sees("The oven is down");
});

walk("a refund starts from the order's own payment", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = (await ordersOf(shop)).done[0];
  await open(shop, "#/order/" + order.id);
  await shop.tap(/^Refund$/);
  assert.equal(await shop.route(), "#/refund/" + order.receipts[0].id);
});

walk("later than promised", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = (await ordersOf(shop)).received[0];
  await shop.slabSays("Start " + order.number);
  await shop.tap("Other");
  await shop.tap(order.number + " will be late");
  await shop.sees("gets the new time by email");
  await shop.tap(/^10/);
  await shop.sees(order.number + " is now due ");
  const now = await shop.core("order.get", { id: order.id });
  assert.ok(now.order.pickupAt >= order.pickupAt + 10 * 60000);
});

walk("sold out until tomorrow, back again, and until the next bake", async (t) => {
  const shop = await t.open({ shop: "restaurant" });
  const rowOf = async (id) => (await shop.core("stock")).items.find((one) => one.id === id);
  await open(shop, "#/sold-out");
  await shop.page.locator("[data-key=state-taco]").click();
  await shop.sees("Until when?");
  await shop.tap("Tomorrow");
  await shop.sees("Taco is off the site.");
  await shop.sees("Back tomorrow.");
  assert.equal((await rowOf("taco")).soldOut, true);
  await shop.tap("Undo");
  assert.deepEqual([(await rowOf("taco")).soldOut, (await rowOf("taco")).nextAt], [false, null]);
  await shop.page.locator("[data-key=state-concha]").click();
  await shop.tap("next bake");
  await shop.sees(/^Back at 3/);
  // What everything is made with runs out: every item that needs it says so.
  await shop.page.locator("[data-key=state-rolls]").click();
  await shop.tap("Until I say");
  await shop.sees("No rolls.");
  await shop.page.locator("[data-key='state-option:cheese']").click();
  await shop.tap("Tomorrow");
  assert.equal((await rowOf("option:cheese")).soldOut, true);
  await shop.fits();
});

walk("count a case without closing the pad", async (t) => {
  const shop = await t.open({ shop: "restaurant" });
  await open(shop, "#/sold-out");
  const counted = (await shop.core("stock")).items.filter((one) => one.left !== null);
  await shop.tap("Set the counts");
  for (let i = 0; i < counted.length; i += 1) {
    const same = await shop.page.evaluate(() => { const box = document.querySelector("#k-count"); const is = box === document.activeElement && box.selectionStart === 0 && box.selectionEnd === box.value.length; window.box_ = window.box_ || box; return is && box === window.box_; });
    assert.ok(same, "the same box, with its number selected");
    await shop.page.keyboard.type(String(21 + i));
    await shop.page.locator(".k-count button").click();
    await shop.page.waitForFunction((last) => { const box = document.querySelector("#k-count"); return last ? !box : box && !document.querySelector(".k-count [aria-busy]"); }, i === counted.length - 1);
  }
  await shop.quiet();
  const now = (await shop.core("stock")).items.filter((one) => one.left !== null).map((one) => one.left).sort();
  assert.deepEqual(now, counted.map((one, i) => 21 + i));
});

walk("slow down, stop with a reason, start again", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  await shop.tap("Slow down or stop");
  await shop.tap("Every order takes 10 minutes longer");
  await shop.sees("Taking orders, 10 minutes longer.");
  assert.equal((await shop.core("queue")).addMinutes, 10);
  await shop.tap("Slow down or stop");
  await shop.fill("Why?", "The slicer is down");
  await shop.tap("Stop for 15 minutes");
  await shop.sees("Not taking orders until ");
  await shop.sees("Customers read: The slicer is down");
  assert.deepEqual([(await shop.core("queue")).paused, (await shop.core("queue")).reason], [true, "The slicer is down"]);
  await shop.fits();
  await shop.tap("Start again now");
  assert.deepEqual([(await shop.core("queue")).paused, (await shop.core("queue")).addMinutes], [false, 0]);
});

walk("the next number for somebody at the counter", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  await shop.tap("Give out the next number");
  await shop.sees("Next in line. Give them this number.");
  const first = Number(await shop.page.locator(".k-huge").textContent());
  await shop.fits();
  await shop.tap("Give out another one");
  await shop.page.waitForFunction((was) => Number((document.querySelector("dialog .k-huge") || {}).textContent) === was + 1, first);
});

walk("the bell rings once for a new order from somewhere else", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  await shop.tap("Turn on the bell");
  await shop.sees("New orders ring like that.");
  const before = await shop.page.evaluate(() => CoreConsole.bell.rang);
  // The same shop in another tab, on the same phone.
  const other = await shop.context.newPage();
  await other.goto(shop.url);
  await other.locator("#k-pin").fill("2468");
  await other.getByRole("button", { name: "Open the console" }).click();
  await other.locator("#console[data-stage=open] .k-page").first().waitFor();
  const order = await newOrder({ page: other });
  await shop.page.waitForFunction((was) => CoreConsole.bell.rang === was + 1, before);
  await shop.page.waitForTimeout(700);
  assert.equal(await shop.page.evaluate(() => CoreConsole.bell.rang), before + 1);
  assert.ok((await ordersOf(shop)).received.concat((await ordersOf(shop)).later).some((one) => one.id === order.id));
});

walk("print the ticket and nothing else", async (t) => {
  const shop = await t.open({ site: "now-serving", before: () => { window.print = () => { window.printed_ = document.querySelector(".k-print").innerText || document.querySelector(".k-print").textContent; }; } });
  const order = (await ordersOf(shop)).received[0];
  await shop.slabSays("Start " + order.number);
  await shop.tap("Other");
  await shop.tap("Print the ticket");
  const text = await shop.page.evaluate(() => window.printed_);
  assert.ok(text.includes(String(order.number)) && text.includes(order.lines[0].name), text);
});

walk("a car through the line", async (t) => {
  const shop = await t.open({ site: "lane-board" });
  const line = await shop.core("queue");
  const car = line.entries.find((one) => one.status === "in_line");
  await shop.sees("The site is showing this right now.");
  await shop.slabSays("Scan a code");
  const stateOf = async () => ((await shop.core("queue")).entries.find((one) => one.id === car.id) || { status: "gone" }).status;
  await shop.page.locator(`[data-key="car-${car.id}"]`).click();
  await shop.slab("Start ");
  assert.equal(await stateOf(), "working");
  await shop.page.waitForFunction(() => /is ready$/.test(document.querySelector(".k-slab__say:last-child").textContent));
  await shop.slab("");
  assert.equal(await stateOf(), "ready");
  await shop.slab("Picked up");
  assert.equal(await stateOf(), "gone");
  await shop.slabSays("Scan a code");
  await shop.tap("Slow down or stop");
  await shop.tap("Rain, stopped for today");
  await shop.sees("The line is stopped for today.");
  assert.equal((await shop.core("queue")).paused, true);
  await shop.fits();
  await shop.tap("Start again now");
});

walk("a car without a code: paid here, and nothing to pay", async (t) => {
  const shop = await t.open({ site: "lane-board" });
  await shop.tap("Add a car");
  await shop.fill("Which car?", "White RAV4");
  await shop.tap("3. ");
  await shop.tap("SUV or truck");
  await shop.slab("Take $");
  const money = /\$[\d.,]+/.exec(await shop.page.locator(".k-slip__amount").textContent())[0];
  await shop.charge("The reader took " + money);
  await shop.sees("Paid. " + money + " on the reader.");
  await shop.tap("Done");
  await shop.quiet();
  assert.equal(await shop.route(), "#/line");
  let entry = (await shop.core("queue")).entries.find((one) => one.label === "White RAV4");
  assert.equal(entry.note, "Paid " + money + " on the reader.");
  // The payment is in the books, and nothing is left waiting in the queue of orders.
  const orders = await ordersOf(shop);
  assert.equal(orders.received.concat(orders.making, orders.ready).filter((one) => one.name === "White RAV4").length, 0);
  assert.equal(orders.done.find((one) => one.name === "White RAV4").due, 0);

  await shop.tap("Add a car");
  await shop.fill("Which car?", "Blue Civic");
  await shop.tap("1. ");
  await shop.tap(/^Car$/);
  await shop.tap("Nothing to pay");
  await shop.fill("Why?", "Missed the hood");
  await shop.slab("Put it in ");
  await shop.sees("Blue Civic is in the line.");
  entry = (await shop.core("queue")).entries.find((one) => one.label === "Blue Civic");
  assert.equal(entry.note, "Nothing to pay. Missed the hood");
});

walk("type a code, put it in the line, and try it again", async (t) => {
  const shop = await t.open({ site: "lane-board" });
  const code = await newCode(shop);
  await shop.tap("Codes");
  await shop.fill("Type a code", "hello");
  await shop.tap("Look it up");
  await shop.sees("That isn’t one of our codes.");
  await open(shop, "#/codes");
  await shop.fill("Type a code", "ABCDEFGHJKLMNPQR");
  await shop.tap("Look it up");
  await shop.sees("We don’t know that code. Check the letters.");
  await shop.slabSays("Add a car");
  await open(shop, "#/codes");
  await shop.fill("Type a code", code.shown.toLowerCase());
  await shop.tap("Look it up");
  await shop.sees(new RegExp("^" + code.itemName));
  await shop.sees("1 wash left on this code");
  assert.ok(!(await shop.page.evaluate(() => location.href + document.title + JSON.stringify(sessionStorage))).includes(code.shown), "the code is not in the address and not stored");
  await shop.slabSays("Put it in Paid ahead");
  await shop.page.waitForTimeout(740);
  await shop.page.locator(".k-slab__go").dblclick();
  await shop.sees("It’s in Paid ahead");
  assert.equal((await shop.core("queue")).entries.filter((one) => one.label === "Araceli").length, 1);
  await shop.page.evaluate((text) => CoreConsole.app.go("code", null, { hand: { code: text } }), code.shown);
  await shop.sees(/^Used today at /);
  await shop.fits();
});

walk("it rained on a wash that was paid with a code", async (t) => {
  const shop = await t.open({ site: "lane-board" });
  const code = await newCode(shop);
  const usesOf = async () => (await shop.core("voucher.look", { code: code.shown })).voucher.usesLeft;
  await shop.page.evaluate((text) => CoreConsole.app.go("code", null, { hand: { code: text } }), code.shown);
  await shop.slab("Put it in Paid ahead");
  await shop.sees("It’s in Paid ahead");
  assert.equal(await usesOf(), 0);
  await open(shop, "#/line");
  await shop.page.locator(".k-car", { hasText: "Araceli" }).click();
  await shop.slabSays("Start ");
  await shop.tap("Other");
  await shop.tap("It rained. Give this wash back");
  await shop.quiet();
  assert.equal(await usesOf(), 1);
});

walk("a pay link for an order taken by phone", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = await newOrder(shop);
  await open(shop, "#/order/" + order.id);
  await shop.sees("Not paid, ");
  await open(shop, "#/take-order");
  await shop.tap("Sides");
  await shop.page.locator("[data-key^=item-]").first().click();
  if (await shop.page.locator("dialog input[type=radio]").count()) await shop.page.locator("dialog label:has(input[type=radio])").first().click();
  await shop.tap("Put it on the order");
  await shop.fill("Name for the order", "Kim Park");
  await shop.slab("Take the order, ");
  await shop.tap("Pay link");
  await shop.sees("There is no email, so show them the link here.");
  assert.match(await shop.page.locator(".k-slip__go").textContent(), /^Make the \$[\d.]+ link$/);
  await shop.charge();
  await shop.sees("Kim can scan this to pay.");
  assert.equal(await shop.page.locator("dialog svg").count(), 1);
  await shop.tap("Done");
  const made = (await ordersOf(shop)).received.concat((await ordersOf(shop)).later).find((one) => one.name === "Kim Park");
  assert.ok(made.due > 0);
});

/* Types like a hand scanner: one character every few milliseconds, then Enter. */
async function scanByHand(shop, text) {
  const keys = await shop.context.newCDPSession(shop.page);
  await Promise.all(Array.from(text).map((key) => keys.send("Input.dispatchKeyEvent", { type: "keyDown", key, text: key })).concat([keys.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" })]));
}

walk("a hand scanner works on every screen", async (t) => {
  const shop = await t.open({ site: "lane-board", width: 1440, height: 900 });
  const code = await newCode(shop);
  await shop.page.waitForFunction(() => !!CoreConsole.readCode);
  await scanByHand(shop, code.shown);
  await shop.sees("1 wash left on this code");
  assert.equal(await shop.route(), "#/code");
  await open(shop, "#/line-add");
  const box = shop.page.getByLabel("Which car?");
  await box.fill("White");
  await box.focus();
  await scanByHand(shop, code.qr || code.shown);
  await shop.sees("1 wash left on this code");
  await shop.page.goBack();
  await shop.quiet();
  assert.equal(await shop.page.getByLabel("Which car?").inputValue(), "White", "what the scanner typed is out of the box again");
  // A person typing is not a scanner.
  await shop.page.getByLabel("Which car?").pressSequentially("ABCDEFGHJKLMNPQR", { delay: 40 });
  await shop.page.keyboard.press("Enter");
  assert.match(await shop.route(), /line-add/);
});

/* ---------- the reader ---------- */

/* A picture of a code, gray, turned a little, as a camera sees it. size: the width of one square in pixels. */
function pictureOf(text, { width = 640, height = 480, size = 6, turn = 0.12, dark = 40, light = 215 } = {}) {
  if (!globalThis.CoreQR) require(path.join(CORE, "qr.js"));
  const rows = globalThis.CoreQR.matrix(text);
  const out = new Uint8Array(width * height).fill(light - 40);
  const half = (rows.length + 8) * size / 2;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    // Four looks for one pixel: the edges come out soft.
    let sum = 0;
    for (const [dx, dy] of [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]]) {
      const a = x + dx - width / 2;
      const b = y + dy - height / 2;
      const u = a * Math.cos(turn) + b * Math.sin(turn);
      const v = b * Math.cos(turn) - a * Math.sin(turn);
      if (Math.abs(u) > half || Math.abs(v) > half) { sum += light - 40; continue; }
      const row = rows[Math.floor((v + half) / size) - 4];
      sum += row && row[Math.floor((u + half) / size) - 4] ? dark : light;
    }
    out[y * width + x] = sum / 4;
  }
  return { data: out, width, height };
}

walk("the reader in vendor/ reads the core's own codes, straight, turned, small and dark", async () => {
  const jsQR = require(path.join(CORE, "console/vendor/jsqr.js"));
  const text = "https://shop.example/pass.html#c=SKY-ABCD-EFGH-JKLM-NPQR";
  for (const how of [{ turn: 0 }, {}, { turn: 0.8 }, { turn: 2.4, size: 5 }, { size: 3 }, { dark: 30, light: 90 }]) {
    const { data, width, height } = pictureOf(text, how);
    const pixels = new Uint8ClampedArray(width * height * 4);
    data.forEach((value, i) => { pixels.fill(value, i * 4, i * 4 + 3); pixels[i * 4 + 3] = 255; });
    const from = performance.now();
    const found = jsQR(pixels, width, height, { inversionAttempts: "dontInvert" });
    assert.equal(found && found.data, text, JSON.stringify(how));
    assert.ok(performance.now() - from < 1000);
  }
});

/* A video of one still picture, in the plain format Chromium's stand-in camera takes. */
function filmOf(picture) {
  const color = Buffer.alloc((picture.width / 2) * (picture.height / 2) * 2, 128);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), Buffer.from(picture.data), color]);
  return Buffer.concat([Buffer.from(`YUV4MPEG2 W${picture.width} H${picture.height} F10:1 Ip A1:1 C420mpeg2\n`)].concat(Array(10).fill(frame)));
}

async function withCamera(url, film, does) {
  const { chromium } = require(["playwright", "/opt/node22/lib/node_modules/playwright"].find((name) => { try { require.resolve(name); return true; } catch (err) { return false; } }));
  const browser = await chromium.launch({ args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--use-file-for-fake-video-capture=" + film] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, permissions: ["camera"], reducedMotion: "reduce", locale: "en-US" });
    const page = await context.newPage();
    const asked = [];
    page.on("request", (request) => asked.push(request.url()));
    await page.goto(url);
    await page.locator("#k-pin").fill("2468");
    await page.getByRole("button", { name: "Open the console" }).click();
    await page.locator("#console[data-stage=open] .k-page").first().waitFor();
    await does(page, asked);
  } finally {
    await browser.close();
  }
}

walk("the camera reads a real picture of a code, and stops", async (t) => {
  const shop = await t.open({ site: "lane-board" });
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "console-orders-"));
  const film = path.join(folder, "code.y4m");
  const poster = pictureOf("https://elsewhere.example/menu");
  fs.writeFileSync(film, filmOf(poster));
  try {
    await withCamera(shop.url, film, async (page, asked) => {
      const code = await newCode({ page });
      const wantsReader = () => asked.filter((one) => one.includes("jsqr")).length;
      assert.equal(wantsReader(), 0, "the reader is not fetched before the scanner opens");
      const tap = async (words) => { await page.waitForFunction((text) => document.querySelector(".k-slab__say:last-child").textContent === text, words); await page.waitForTimeout(740); await page.locator(".k-slab__go").click(); };
      // Somebody holds up a menu first.
      await tap("Scan a code");
      await page.getByText("That isn’t one of our codes.").waitFor();
      assert.equal(new URL(page.url()).hash, "#/scan", "a link that is not ours is not followed");
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "scan-390.png") });
      await page.locator(".k-back").click();
      await page.waitForFunction(() => !document.querySelector("video"));
      // Now the code itself.
      fs.writeFileSync(film, filmOf(pictureOf(code.qr || code.shown)));
      await tap("Scan a code");
      await page.getByText("1 wash left on this code").waitFor();
      assert.equal(await page.evaluate(() => typeof BarcodeDetector === "undefined" ? "ours" : "the browser's"), wantsReader() ? "ours" : "the browser's");
      assert.equal(await page.locator("video").count(), 0);
      await tap("Put it in Paid ahead");
      await page.getByText("It’s in Paid ahead").waitFor();
      if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "scanned-390.png") });
    });
  } finally {
    fs.rmSync(folder, { recursive: true, force: true });
  }
});

walk("a camera that is refused, and a reader that does not load", async (t) => {
  const refused = await t.open({ site: "lane-board", before: () => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException("no", "NotAllowedError")); } });
  await refused.slab("Scan a code");
  await refused.sees("The camera is blocked. Turn it on in your phone’s settings, or type the code.");
  await refused.slabSays("Type a code");
  await refused.fits();
  await refused.page.locator(".k-back").click();
  await refused.slabSays("Type a code");

  const without = await t.open({ site: "lane-board", quiet: ["jsqr", "404", "ERR_"], before: () => { delete window.BarcodeDetector; window.opened_ = 0; navigator.mediaDevices.getUserMedia = () => { window.opened_ += 1; return new Promise(() => {}); }; } });
  await without.page.route(/jsqr\.js/, (route) => route.abort());
  await without.slab("Scan a code");
  await without.sees("The code reader did not load. Type the code instead.");
  assert.equal(await without.page.evaluate(() => window.opened_), 0, "the camera was never opened");
  await without.slab("Type a code");
  await without.sees("Type a code");
  await without.slab("Look it up");
  await without.sees("Type the 16 letters and numbers.");
});

walk("a gift card pays an order", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = await newOrder(shop);
  const card = await shop.core("voucher.issue", { amountCents: 5000, to: { name: "Kim Park" }, pay: "none", idem: await shop.page.evaluate(() => CoreConsole.app.core.idem()) });
  const code = card.shown;
  assert.ok(code, JSON.stringify(card));
  await shop.page.evaluate(([text, id]) => CoreConsole.app.go("code", null, { hand: { code: text, orderId: id } }), [code, order.id]);
  await shop.sees("$50.00");
  await shop.slab("Use it on order " + order.number);
  const money = await shop.page.evaluate((cents) => CoreConsole.app.exact(cents), Math.min(5000, order.due));
  await shop.charge("Use " + money + " of the gift card");
  await shop.sees("Paid. " + money + " from the gift card");
  await shop.tap("Done");
  assert.equal((await shop.core("order.get", { id: order.id })).order.due, order.due - Math.min(5000, order.due));
});

walk("a kitchen screen has two words, no money and no cancel", async (t) => {
  const shop = await t.open({ site: "now-serving", ...KITCHEN });
  await shop.page.evaluate(async () => { const app = CoreConsole.app; const got = await app.core.admin("station.open", { name: "Kitchen" }); await app.station(got.session && got.session.expiresAt); });
  await shop.quiet();
  assert.deepEqual(await shop.page.locator(".k-top li").allTextContents(), ["Orders", "Sold out"]);
  const order = (await ordersOf(shop)).received[0];
  await shop.page.locator(`[data-key="other-${order.id}"]`).click();
  await shop.sees(order.number + " will be late");
  await shop.seesNot("Cancel " + order.number);
  await shop.tap("Open " + order.number);
  await shop.sees("Order " + order.number);
  await shop.seesNot("Refund");
  await shop.fits();
  await shop.slab("Start " + order.number);
  assert.equal(await statusOf(shop, order.id), "making");
});

const SCREENS = {
  "now-serving": ["#/orders", "#/sold-out", "#/take-order", "#/orders-day"],
  "tray-and-tongs": ["#/orders", "#/sold-out", "#/take-order"],
  "over-the-coals": ["#/orders", "#/sold-out", "#/take-order", "#/orders-day"],
  "lane-board": ["#/line", "#/codes", "#/line-add", "#/code", "#/sold-out"],
  restaurant: ["#/orders", "#/sold-out", "#/take-order"],
  carcare: ["#/line", "#/codes", "#/line-add", "#/orders", "#/sold-out"]
};
const SIZES = [[360, 800], [390, 844], [768, 1024], [1024, 768], [1180, 820], [1440, 900], [360, 800, 32]];

for (const name of Object.keys(SCREENS)) {
  walk("every width: " + name, async (t) => {
    const shop = await t.open(["restaurant", "carcare"].includes(name) ? { shop: name } : { site: name });
    const orders = await ordersOf(shop);
    const one = [].concat(orders.received, orders.making, orders.ready, orders.done)[0];
    for (const hash of SCREENS[name].concat(one ? ["#/order/" + one.id] : [])) {
      await open(shop, hash);
      for (const [width, height, size] of SIZES) {
        await shop.resize(width, height, size);
        try { await shop.fits(); } catch (err) { err.message = hash + " at " + width + (size ? ", big text" : "") + "\n" + err.message; throw err; }
        if (process.env.SHOTS && ((width === 390) || (width === 1440) || size)) await shop.shot(path.join(process.env.SHOTS, [name, hash.slice(2).split("/")[0], width, size ? "big" : ""].filter(Boolean).join("-") + ".png"));
      }
    }
  });
}

walk("long names, a long note and markup in them", async (t) => {
  const shop = await t.open({ site: "now-serving" });
  const order = await newOrder(shop, { client: { name: "Maria Guadalupe Hernandez-Ortiz de la Santisima Trinidad" }, note: "<b>No nuts</b>, please, and cut everything into eight pieces for the children" });
  await open(shop, "#/order/" + order.id);
  await shop.sees("They wrote: <b>No nuts</b>");
  for (const hash of ["#/orders", "#/order/" + order.id]) for (const [width, height, size] of SIZES) {
    await open(shop, hash);
    await shop.resize(width, height, size);
    await shop.fits();
  }
});

await run(import.meta.url);
