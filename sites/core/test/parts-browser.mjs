/* The parts and the example site in Chromium: node sites/core/test/parts-browser.mjs

   Two halves. "Paths": the example as a customer uses it, over the real operations in demo mode, at 390 and 1280 px.
   "States": every part in every state it can be in. There the real core of the example is used with single answers
   replaced, because states like "the bank is still thinking" can not be reached by clicking.

   Each test has its own browser context, so its own storage. The clock is set by the test and shared by its pages.
   Every test also fails on an error in the console, a request to another host, sideways scrolling or, where it asks for
   it, a serious finding of axe-core. axe-core is installed once into a temporary folder, never into the repo.

     CORE_TEST_TMP   where the screenshots and axe-core go. A folder of the system's own temporary place unless told
     ONLY            run only the tests whose name has this text in it */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const { chromium } = createRequire(import.meta.url)("playwright");
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const TMP = process.env.CORE_TEST_TMP || join(tmpdir(), "core-parts");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const START = Date.parse("2027-01-05T18:00:00Z"); // a Tuesday, ten in the morning in the shop
const WIDTHS = [390, 1280];
const AT_ONCE = 4;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json" };

mkdirSync(TMP, { recursive: true });

/* ---------- axe-core, the server and the browser ---------- */

function axeSource() {
  const file = join(TMP, "npm", "node_modules", "axe-core", "axe.min.js");
  if (!existsSync(file)) {
    mkdirSync(join(TMP, "npm"), { recursive: true });
    execFileSync("npm", ["install", "--prefix", join(TMP, "npm"), "--no-audit", "--no-fund", "axe-core@4"], { stdio: "ignore" });
  }
  return readFileSync(file, "utf8");
}

const AXE = axeSource();

const server = createServer((request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  const file = join(ROOT, path.endsWith("/") ? path + "index.html" : path);
  if (path === "/favicon.ico") return response.writeHead(204).end();
  if (!file.startsWith(ROOT) || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "content-type": TYPES[extname(file)] || "application/octet-stream" });
  response.end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));
const HOME = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch();

let passed = 0;
let failed = 0;

/* One context, and what it must not do. */
async function open(width, withSample) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 900 }, permissions: ["clipboard-read", "clipboard-write"], reducedMotion: "reduce" });
  const trouble = [];
  await context.clock.setFixedTime(START);
  // An empty diary, so that the times a test asks for are free. One test runs with the sample activity.
  if (!withSample) await context.route("**/seed.js", (route) => route.fulfill({ contentType: TYPES[".js"], body: "globalThis.CoreSeed = { fill: async function () {} };" }));
  context.on("request", (request) => { if (!/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(request.url())) trouble.push("request to " + request.url()); });
  context.on("weberror", (error) => trouble.push("page error: " + error.error().message));
  context.on("console", (message) => { if (["error", "warning"].includes(message.type())) trouble.push("console: " + message.text()); });
  const tab = {
    context, trouble, width, now: START,
    async page(path) {
      const page = await context.newPage();
      page.setDefaultTimeout(15000);
      if (path) await page.goto(HOME + path);
      return page;
    },
    async setTime(ms) {
      tab.now = ms;
      await context.clock.setFixedTime(ms);
    },
    async shot(page, name) {
      await page.screenshot({ path: join(TMP, name + "-" + width + ".png"), fullPage: true });
    }
  };
  return tab;
}

/* The tests are collected and then run a few at a time: each has a context of its own, so they do not meet. */
const list = [];

function test(name, width, fn, withSample) {
  const title = name + " (" + width + ")";
  if (!process.env.ONLY || title.includes(process.env.ONLY)) list.push({ title, width, fn, withSample });
}

async function run({ title, width, fn, withSample }) {
  const tab = await open(width, withSample);
  try {
    await fn(tab);
    assert.deepEqual(tab.trouble, [], "something the page must not do");
    passed += 1;
    console.log("ok   " + title);
  } catch (error) {
    failed += 1;
    console.log("FAIL " + title + "\n     " + String(error.stack).split("\n").slice(0, 14).join("\n     ") + (tab.trouble.length ? "\n     " + tab.trouble.join("\n     ") : ""));
    const last = tab.context.pages().pop();
    if (last) await last.screenshot({ path: join(TMP, "failed-" + title.replace(/[^a-z0-9]+/gi, "-") + ".png"), fullPage: true }).catch(() => null);
  } finally {
    await tab.context.close();
  }
}

async function runAll() {
  const waiting = list.slice();
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (waiting.length) await run(waiting.shift());
  }));
}

/* ---------- questions asked again and again ---------- */

async function noSideways(page, where) {
  const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const widest = over <= 0 ? "" : await page.evaluate(() => Array.from(document.body.querySelectorAll("*")).filter((node) => node.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(-3).map((node) => node.outerHTML.slice(0, 120)).join("\n"));
  assert.ok(over <= 0, where + " scrolls sideways by " + over + " px: " + widest);
}

async function axe(page, where) {
  await page.evaluate(AXE);
  const found = await page.evaluate(async () => (await window.axe.run(document, { resultTypes: ["violations"] })).violations
    .filter((one) => ["serious", "critical"].includes(one.impact))
    .map((one) => one.id + ": " + one.nodes.slice(0, 2).map((node) => node.html.slice(0, 160)).join(" | ")));
  assert.deepEqual(found, [], "axe on " + where);
}

/* Everything one can press is at least 44 px high, or has a label around it that is. */
async function bigTargets(page, where) {
  const small = await page.evaluate(() => Array.from(document.querySelectorAll("main button, main a, main input, main select, main summary"))
    .filter((node) => node.offsetParent !== null)
    .map((node) => ({ node, box: (node.closest("label") || node).getBoundingClientRect() }))
    .filter((one) => one.box.height < 43.5 || one.box.width < 43.5)
    .map((one) => one.node.outerHTML.slice(0, 100)));
  assert.deepEqual(small, [], "small targets on " + where);
}

async function look(tab, page, name) {
  await noSideways(page, name);
  await bigTargets(page, name);
  await axe(page, name);
  await tab.shot(page, name);
}

const focused = (page) => page.evaluate(() => document.activeElement.textContent.trim() || document.activeElement.tagName);
const text = (page, selector) => page.locator(selector).first().innerText();

/* The rows of a table, out of the document the demo keeps in this browser. */
async function rows(page, table) {
  return page.evaluate((name) => JSON.parse(localStorage.getItem("core:example-shop:v2")).tables[name] || [], table);
}

/* The link in an email. The store keeps which template and which row, and the link is made again from the row, the same
   way ops.js does it (HMAC of shop, kind, id and version). So this is the link the customer would have clicked. */
async function linkOf(page, kind, row, pageName, mark) {
  const token = await page.evaluate(async (words) => {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(localStorage.getItem("core:example-shop:key")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const signed = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(words)));
    return btoa(String.fromCharCode(...signed)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }, ["example-shop", kind, row.id, row.link_v || 1].join("|"));
  return "/example/" + pageName + "#" + mark + "=" + token;
}

const ABOUT = { bookings: "booking_id", orders: "order_id", payments: "payment_id", purchases: "purchase_id" };

async function emailed(page, template, kind, table, pageName, mark) {
  const message = (await rows(page, "messages")).filter((row) => row.template === template).sort((a, b) => b.created_at - a.created_at)[0];
  assert.ok(message, "no " + template + " was written");
  const row = (await rows(page, table)).find((one) => one.id === message[ABOUT[table]]);
  assert.ok(row, template + " is about a row that is not there");
  return linkOf(page, kind, row, pageName, mark);
}

/* Something only the shop can do, through the console's own operations. */
async function asShop(page, op, args) {
  const answer = await page.evaluate(async ([name, given]) => {
    const core = window.Core.init(window.SHOP);
    if (!core.staff.signedIn()) await core.staff.pin({ pin: "2468" });
    return core.admin(name, name.startsWith("checkout.pay") ? Object.assign({ idem: core.idem() }, given) : given);
  }, [op, args]);
  assert.equal(answer.ok, true, op + ": " + JSON.stringify(answer).slice(0, 300));
  return answer;
}

const press = (page, name, more) => page.getByRole("button", { name, exact: typeof name === "string", ...more }).first().click();

async function typeDetails(page, email) {
  await page.getByLabel("Name").fill("Sam Tester");
  await page.getByLabel("Email").fill(email || "sam@example.com");
}

/* From the shop page to the payment step of a haircut on a day and at a time ("3:00 PM"). */
async function toPayment(page, date, time) {
  await press(page, "Book a haircut");
  await page.locator('.c-times__day[data-date="' + date + '"]').click();
  await page.locator(".c-times__slot", { hasText: new RegExp("^" + time) }).first().click();
  await typeDetails(page);
  await press(page, "Continue");
  await page.locator(".c-pay__button--main:not([aria-disabled])").waitFor();
}

/* ---------- paths ---------- */

for (const width of WIDTHS) {
  test("path: deposit, declined then paid, the emailed link, move, a late cancel", width, async (tab) => {
    const page = await tab.page("/example/index.html?outcomes");
    await page.getByText("Open now.").waitFor();
    await look(tab, page, "shop");
    await press(page, "Book a haircut");
    await page.locator(".c-times__slot").first().waitFor();
    assert.equal(await focused(page), "Pick a day and a time");
    await look(tab, page, "times");
    // Two taps from the service to the details: the service, then a time.
    await page.locator('.c-times__day[data-date="2027-01-06"]').click();
    await page.getByRole("heading", { name: "Wednesday, January 6" }).waitFor();
    await page.locator(".c-times__slot", { hasText: /^3:00/ }).first().click();
    await page.getByLabel("Name").waitFor();
    await press(page, "Continue");
    assert.equal(await page.evaluate(() => document.activeElement.name), "name", "the first empty field gets the keyboard");
    await look(tab, page, "details-missing");
    await typeDetails(page);
    await press(page, "Continue");
    await page.locator(".c-pay__button--main:not([aria-disabled])").waitFor();
    assert.equal(await text(page, ".c-pay__button--main"), "Pay $22.50 and book");
    await look(tab, page, "pay");
    await page.getByRole("radio", { name: /declined/i }).check();
    await press(page, "Pay $22.50 and book");
    await page.locator(".c-pay__error.is-error").waitFor();
    await look(tab, page, "pay-declined");
    await page.getByRole("radio", { name: /goes through/i }).check();
    await press(page, "Pay $22.50 and book");
    await page.locator(".c-done").waitFor();
    await look(tab, page, "done-booking");
    assert.match(await text(page, ".c-done"), /Wednesday, January 6/);

    const link = await emailed(page, "booking_confirmed", "manage", "bookings", "account.html", "m");
    const visit = await tab.page(link);
    await visit.locator(".c-manage__facts").waitFor();
    assert.ok(!visit.url().includes("#m="), "the token is still in the address");
    assert.match(await text(visit, ".c-manage__money"), /Paid\s*\$22\.50[\s\S]*Due at the visit\s*\$22\.50/);
    await look(tab, visit, "manage");
    await press(visit, "Move");
    await visit.locator(".c-times__slot", { hasText: /^4:00/ }).first().click();
    await visit.getByText(/^Move your booking from/).waitFor();
    await look(tab, visit, "manage-move");
    await press(visit, "Yes, move it");
    await visit.getByText(/^Your booking is moved to/).waitFor();
    assert.match(await text(visit, ".c-manage__when"), /4:00/);

    await tab.setTime(START + 20 * HOUR);
    await visit.reload();
    await visit.locator(".c-manage__facts").waitFor();
    await press(visit, "Cancel");
    const outcome = await text(visit, ".c-manage__outcome");
    assert.match(outcome, /\$22\.50/, "the cost of cancelling is shown before it is asked");
    await look(tab, visit, "manage-cancel");
    await press(visit, "Keep my booking");
    assert.equal(await focused(visit), "Cancel", "the keyboard goes back to the button");
    await press(visit, "Cancel");
    await press(visit, "Yes, cancel it");
    await visit.getByRole("heading", { name: "This booking is cancelled" }).waitFor();
    await look(tab, visit, "manage-cancelled");
  });

  test("path: sign in, book again with a card kept, forms, sign out", width, async (tab) => {
    const page = await tab.page("/example/index.html");
    await toPayment(page, "2027-01-06", "9:00");
    await press(page, "Pay $22.50 and book");
    await page.locator(".c-done").waitFor();
    // The visit is over the next day; within a day, because a demo starts again after that.
    await tab.setTime(Date.parse("2027-01-06T17:58:00Z"));
    const mine = await tab.page("/example/account.html");
    await mine.getByLabel("Your email").fill("sam@example");
    await press(mine, "Email me a link");
    await mine.getByText("Please check this email address.").waitFor();
    await mine.getByLabel("Your email").fill("sam@example.com");
    assert.equal(await mine.getByText("Please check this email address.").isVisible(), false, "put right, so the complaint is gone");
    await look(tab, mine, "account-signin");
    await press(mine, "Email me a link");
    await mine.getByRole("heading", { name: "Your sign-in link" }).waitFor();
    await look(tab, mine, "account-sent");
    await press(mine, "Open the link");
    await mine.getByRole("heading", { name: "Hello Sam" }).waitFor();
    await look(tab, mine, "account");
    await press(mine, "Book again");
    await mine.waitForURL(/index\.html/);
    await mine.locator(".c-times__slot").first().click();
    await mine.getByRole("button", { name: "Continue" }).waitFor();
    assert.equal(await mine.getByLabel("Email").count(), 0, "someone who is signed in is not asked who they are");
    await press(mine, "Continue");
    await press(mine, "Pay $22.50 and book");
    await mine.locator(".c-done").waitFor();
    await mine.goto(HOME + "/example/account.html");
    await mine.locator(".c-account__section--upcoming .c-account__item").first().waitFor();
    await press(mine, /^Change or cancel/);
    await mine.locator(".c-account__panel .c-manage__facts").waitFor();
    await look(tab, mine, "account-panel");
    await press(mine, "Close");
    await press(mine, "Sign out");
    await mine.getByText("You are signed out.").waitFor();
  });

  test("path: a kept card with a question and a form", width, async (tab) => {
    const page = await tab.page("/example/index.html");
    await press(page, "Book a beard trim");
    await page.locator('.c-times__day[data-date="2027-01-08"]').click();
    await page.locator(".c-times__slot", { hasText: /^1:00/ }).first().click();
    await typeDetails(page);
    await page.getByLabel("Medium").check();
    await press(page, "Continue");
    await press(page, "Save card and book");
    await page.locator(".c-done").waitFor();
    const visit = await tab.page(await emailed(page, "booking_confirmed", "manage", "bookings", "account.html", "m"));
    await press(visit, "Fill in: Skin questions");
    await press(visit, "Send this form");
    await visit.getByText("Please fill this in.").first().waitFor();
    await look(tab, visit, "manage-form");
    await visit.getByLabel("Any allergies?").fill("None");
    await visit.getByLabel("Type your full name to sign").fill("Sam Tester");
    await press(visit, "Send this form");
    await visit.getByText("Skin questions: done").waitFor();
    await press(visit, "Use a different card");
    await press(visit, "Save card");
    await visit.getByText("Your new card is saved for this booking.").waitFor();
  });

  test("path: a table with a hold", width, async (tab) => {
    const page = await tab.page("/example/index.html");
    await page.getByLabel("Guests").selectOption("4");
    await press(page, "Book a table");
    await page.locator(".c-times__slot", { hasText: /^6:00/ }).first().click();
    await typeDetails(page);
    await press(page, "Continue");
    await press(page, "Hold $50 and book");
    await page.locator(".c-done").waitFor();
    assert.match(await text(page, ".c-done"), /Guests\s*4/);
    await look(tab, page, "done-table");
  });

  test("path: an order, followed to the counter", width, async (tab) => {
    const page = await tab.page("/example/index.html");
    await press(page, "Order");
    await page.getByText("Choose at least one thing first.").waitFor();
    await page.getByLabel("How many coffees").selectOption("2");
    await page.getByLabel("How many slices").selectOption("1");
    await page.locator("#order-total", { hasText: "$14.50" }).waitFor();
    await press(page, "Order");
    await typeDetails(page);
    await press(page, "Continue");
    await press(page, /^Pay \$14\.50 and order/);
    await page.locator(".c-done").waitFor();
    await look(tab, page, "done-order");
    await page.locator(".c-done__link").first().click();
    await page.waitForURL(/order\.html/);
    await page.getByText("We have your order.").waitFor();
    await look(tab, page, "order");
    await press(page, "Cancel this order");
    await press(page, /^Yes/);
    await page.getByText("This order is cancelled.").waitFor();
    assert.match(await text(page, ".c-order__status"), /\$14\.50/);

    // The same again, from the account.
    await page.goto(HOME + "/example/account.html");
    await page.getByLabel("Your email").fill("sam@example.com");
    await press(page, "Email me a link");
    await press(page, "Open the link");
    await press(page, "Order again");
    await page.locator("#order-total", { hasText: "$14.50" }).waitFor();
    assert.equal(await page.getByLabel("How many coffees").inputValue(), "2");
  });

  test("path: a gift card, a pack", width, async (tab) => {
    const page = await tab.page("/example/gift.html");
    await page.getByLabel("$50").check();
    await page.getByLabel("Who is it for").fill("Robin");
    await page.getByLabel("A message").fill("For your birthday");
    await page.getByLabel("Name", { exact: true }).fill("Sam Tester");
    await page.getByLabel("Email", { exact: true }).fill("sam@example.com");
    await look(tab, page, "gift-form");
    await press(page, "Continue");
    await press(page, "Pay $50");
    await page.locator(".c-done").waitFor();
    await page.locator(".c-done__link").first().click();
    await page.locator(".c-purchase__code").waitFor();
    assert.match(await text(page, ".c-purchase__code"), /^[A-Z0-9]{4}(-[A-Z0-9]{4}){2,}$/);
    await page.locator(".c-purchase__qr svg path, .c-purchase__qr svg rect").first().waitFor({ state: "attached" });
    await press(page, "Copy the code");
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await text(page, ".c-purchase__code"));
    await look(tab, page, "purchase-gift");

    await page.goto(HOME + "/example/index.html");
    await press(page, "Buy five haircuts");
    await typeDetails(page);
    await press(page, "Continue");
    await press(page, "Pay $200");
    await page.locator(".c-done").waitFor();
    await look(tab, page, "done-pack");
  });
}

/* A pay link is made by the shop, so this signs in to the console's own operations first. */
test("path: a pay link with a tip", 390, async (tab) => {
  const page = await tab.page("/example/index.html");
  await toPayment(page, "2027-01-05", "12:00");
  await press(page, "Pay $22.50 and book");
  await page.locator(".c-done").waitFor();
  await tab.setTime(START + 3 * HOUR);
  const booked = (await rows(page, "bookings"))[0];
  assert.equal((await asShop(page, "checkout.pay", { bookingId: booked.id, method: "link" })).status, "link_sent");
  const link = await tab.page(await emailed(page, "payment_link", "pay", "payments", "account.html", "p"));
  await link.getByText("Would you like to add a tip?").waitFor();
  await link.getByLabel("Tip in dollars").fill("abc");
  await press(link, /^Go on/);
  await link.getByText("Please type an amount, for example 5 or 7.50.").waitFor();
  await look(tab, link, "paylink-tip-wrong");
  await link.getByRole("radio", { name: /20%/ }).check();
  assert.equal(await link.getByText("Please type an amount").isVisible(), false, "put right, so the complaint is gone");
  await look(tab, link, "paylink-tips");
  await press(link, "Go on with $31.50");
  await press(link, "Pay $31.50");
  await link.getByText("Thank you. $31.50 is paid.").waitFor();
  await look(tab, link, "paylink-paid");
  await link.reload();
  await link.getByText("This is already paid. Nothing more is due.").waitFor();
});


/* Only Tab, Space, Enter and typing, from the top of the page to the booking. */
test("path: a full day, the waiting list, and a time that opens", 390, async (tab) => {
  const page = await tab.page("/example/index.html");
  await page.getByText("Open now.").waitFor();
  const blocks = [];
  for (const resourceId of ["ana", "ben"]) {
    const [start, end] = ["2027-01-08T08:00:00Z", "2027-01-09T08:00:00Z"].map(Date.parse);
    blocks.push(await asShop(page, "block.add", { resourceId, start, end, note: "Course" }));
  }
  await press(page, "Book a haircut");
  await page.locator('.c-times__day.is-off[data-date="2027-01-08"]', { hasText: "Full" }).click();
  await press(page, "Tell me if something opens on this day");
  await typeDetails(page);
  await press(page, "Put me on the list");
  await page.getByText("You are on the list. We will email you when a time opens.").waitFor();
  const link = await linkOf(page, "wait", (await rows(page, "waits"))[0], "account.html", "w");
  const place = await tab.page(link);
  await place.getByText("Nothing is free on Friday, January 8 yet.").waitFor();
  await look(tab, place, "wait-none");
  await asShop(page, "block.remove", { id: blocks[0].block.id });
  await place.reload();
  await place.getByRole("button", { name: "10:00 AM" }).waitFor();
  await look(tab, place, "wait-free");
  await press(place, "10:00 AM");
  await place.waitForURL(/index\.html/);
  await place.getByRole("heading", { name: "Haircut, Fri, Jan 8 at 10:00 AM" }).waitFor();
});

test("path: what the person who got the gift card sees", 390, async (tab) => {
  const page = await tab.page("/example/gift.html");
  await page.getByLabel("$25").check();
  await page.getByLabel("Who is it for").fill("Robin");
  await page.getByLabel("Name", { exact: true }).fill("Sam Tester");
  await page.getByLabel("Email", { exact: true }).fill("sam@example.com");
  await press(page, "Continue");
  await press(page, "Pay $25");
  await page.locator(".c-done__link").first().click();
  const code = (await page.locator(".c-purchase__code").innerText()).trim();
  const got = await tab.page("/example/gift.html#c=" + code.replace(/-/g, ""));
  await got.getByRole("heading", { name: "A gift from Sam" }).waitFor();
  await look(tab, got, "gift-got");
  assert.equal((await text(got, ".c-gift__code")).trim(), code);
});

test("path: with the sample activity of a demo", 390, async (tab) => {
  const page = await tab.page("/example/index.html");
  await press(page, "Book a haircut");
  await page.locator(".c-times__slot").first().click();
  await typeDetails(page);
  await press(page, "Continue");
  await press(page, "Pay $22.50 and book");
  await page.locator(".c-done").waitFor();
  await tab.shot(page, "sample");
}, true);

test("path: booking with the keyboard alone", 390, async (tab) => {
  const page = await tab.page("/example/index.html");
  await page.getByText("Open now.").waitFor();
  const tabTo = async (words, back) => {
    for (let at = 0; at < 80; at += 1) {
      await page.keyboard.press(back ? "Shift+Tab" : "Tab");
      const [name, isRinged] = await page.evaluate(() => {
        const node = document.activeElement;
        return [(node.labels && node.labels[0] ? node.labels[0].textContent : node.textContent).trim(), getComputedStyle(node).outlineStyle !== "none"];
      });
      if (!words.test(name)) continue;
      assert.ok(isRinged, "nothing shows that " + name + " has the keyboard");
      return;
    }
    assert.fail("the keyboard never reaches " + words);
  };
  await tabTo(/^Book a haircut$/);
  await page.keyboard.press("Enter");
  await page.locator(".c-times__slot").first().waitFor();
  await tabTo(/^Wednesday January 6/);
  await page.keyboard.press("Space");
  await page.getByRole("heading", { name: "Wednesday, January 6" }).waitFor();
  assert.match(await focused(page), /^Wednesday January 6/, "choosing a day leaves the keyboard on it");
  await tabTo(/^10:00 AM$/);
  await page.keyboard.press("Enter");
  await page.getByLabel("Name").waitFor();
  assert.match(await focused(page), /^Haircut/);
  await tabTo(/^Name$/);
  await page.keyboard.type("Sam Tester");
  await tabTo(/^Email$/);
  await page.keyboard.type("sam@example.com");
  await page.keyboard.press("Enter");
  await page.locator(".c-pay__button--main:not([aria-disabled])").waitFor();
  assert.equal(await focused(page), "Payment");
  await tabTo(/^Pay \$22\.50 and book$/);
  await page.keyboard.press("Enter");
  await page.locator(".c-done").waitFor();
  assert.equal(await focused(page), "You are booked");
});

test("path: two people want the same time", 390, async (tab) => {
  const first = await tab.page("/example/index.html");
  const second = await tab.page("/example/index.html");
  for (const page of [first, second]) {
    await press(page, "Book a table");
    await page.getByRole("heading", { name: "Tuesday, January 5" }).waitFor();
  }
  await first.getByRole("button", { name: "Back to the shop" }).click();
  assert.equal(await focused(first), "Book a table", "back at the shop, the keyboard is where it was");
  // Both tables at six: the first tab takes one after the other, while the second tab still shows six o'clock.
  for (const guests of ["2", "5"]) {
    await first.getByLabel("Guests").selectOption(guests);
    await press(first, "Book a table");
    await first.locator(".c-times__slot", { hasText: /^6:00/ }).first().click();
    await typeDetails(first, "guest" + guests + "@example.com");
    await press(first, "Continue");
    await press(first, "Hold $50 and book");
    await first.locator(".c-done").waitFor();
    await press(first, "Back to the shop");
  }
  await second.locator(".c-times__slot", { hasText: /^6:00/ }).first().click();
  await second.getByLabel("Name").or(second.locator(".c-problem")).first().waitFor();
  if (await second.getByLabel("Name").count()) {
    await typeDetails(second);
    await press(second, "Continue");
  }
  await second.locator(".c-problem__next button").first().waitFor();
  await look(tab, second, "slot-taken");
  await second.locator(".c-problem__next button").first().click();
  await second.getByLabel("Name").waitFor();
});

test("the pages: six widths, large type, no JavaScript", 390, async (tab) => {
  for (const name of ["index", "account", "order", "gift"]) {
    const page = await tab.page("/example/" + name + ".html");
    await page.locator(name === "index" ? "#open:not(:empty)" : "#place section, #place form").first().waitFor();
    for (const width of [360, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await noSideways(page, name + " at " + width);
    }
    await page.setViewportSize({ width: 360, height: 800 });
    await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
    await noSideways(page, name + " at 360 with large type");
    if (name === "index") {
      await press(page, "Book a haircut");
      await page.locator(".c-times__slot").first().waitFor();
      await noSideways(page, "times at 360 with large type");
      await tab.shot(page, "times-large");
    }
    await page.close();
  }
  const plain = await browser.newContext({ javaScriptEnabled: false });
  const page = await plain.newPage();
  await page.goto(HOME + "/example/index.html");
  assert.match(await page.locator("main").innerText(), /Haircut[\s\S]*\$45[\s\S]*9 AM to 9 PM/);
  for (const name of ["account", "order", "gift", "owner"]) {
    await page.goto(HOME + "/example/" + name + ".html");
    assert.match(await page.locator("main").innerText(), /needs JavaScript[\s\S]*555/);
  }
  await plain.close();
});

test("the owner's page loads the console, or says that it is not there", 390, async (tab) => {
  const page = await tab.page();
  const isThere = existsSync(join(ROOT, "console", "console.js"));
  await page.goto(HOME + "/example/owner.html");
  if (isThere) await page.locator("#waiting").waitFor({ state: "hidden" });
  else {
    await page.getByText("The owner's console is not in this copy yet.").waitFor();
    tab.trouble.length = 0; // the browser itself reports the missing file
  }
});

/* ---------- states ---------- */

/* What runs in the page: the example's core with some answers replaced, and rows to answer with. */
function stage() {
  const HOUR = 3600000;
  const real = window.Core.init(window.SHOP);
  const soon = real.time.now() + 30 * HOUR;
  const lines = [{ id: "cut", name: "Haircut", qty: 1, options: [], variants: [] }];
  const sentences = { now: "A $22.50 deposit is charged now.", later: "The rest is due at the visit.", cancel: "Free to cancel until Tuesday." };
  const no = (code, message, more) => ({ ok: false, error: Object.assign({ code, message: message || "Refused: " + code, field: null }, more) });
  const place = document.getElementById("place");

  Object.assign(window, {
    HOUR, real, soon, lines, sentences, no, place, told: [], calls: [],
    /* { manage: { get: () => ... } }: a function answers in place of the core, the rest stays real. Every call is counted. */
    fake(over) {
      const core = {};
      Object.entries(Object.getOwnPropertyDescriptors(real)).forEach(([name, given]) => Object.defineProperty(core, name, Object.assign({}, given, { configurable: true })));
      Object.keys(over || {}).forEach((name) => {
        const isGroup = typeof over[name] === "object" && !Array.isArray(over[name]) && !["shop", "mode"].includes(name);
        const own = !isGroup ? {} : Object.fromEntries(Object.entries(over[name]).map(([key, value]) => [key, typeof value !== "function" || ["signedIn", "watch"].includes(key) ? value : async (...args) => {
          window.calls.push(name + "." + key);
          return value(...args);
        }]));
        Object.defineProperty(core, name, { value: isGroup ? Object.assign({}, real[name], own) : over[name], enumerable: true });
      });
      return core;
    },
    shop: (more) => Object.assign({}, real.shop, more),
    on: (what, detail) => { window.told.push(what); window.last = detail; },
    booking: (more) => Object.assign({
      ref: "ABC234", status: "confirmed", mode: "time", start: soon, end: soon + HOUR, resourceId: "ana", resourceName: "Ana", partySize: 1, lines,
      quote: { totalCents: 4500, policy: { sentences } }, contact: { firstName: "Sam", email: "s***@example.com", phone: null }, address: null, vehicle: null, paid: 2250, due: 2250, moves: 0
    }, more),
    order: (more) => Object.assign({ number: 12, status: "received", lines: [{ id: "coffee", name: "Coffee", qty: 2, options: [], variants: [] }], quote: { totalCents: 800 }, paid: 800, due: 0, pickupAt: real.time.now() + HOUR, readyAt: null }, more),
    payment: (more) => Object.assign({ id: "py_1", token: "stub", mode: "pay", amountCents: 2250, holdCents: 0, summary: [{ label: "Deposit, charged now", cents: 2250 }], sentences, clientSecret: null, intentId: "pi_stub", demo: true }, more),
    pays: (answers) => ({ mount: () => ({ ok: true }), unmount: () => null, confirm: () => (answers.length > 1 ? answers.shift() : answers[0]) }),
    /* An order as the watcher brings it. window.arrive hands the part the next answer. */
    drawOrder(status) {
      const answer = (now, ahead) => ({ ok: true, order: order({ status: now }), line: now === "received" ? { ahead, readyAt: real.time.now() + HOUR } : null, can: { cancel: now === "received" } });
      const core = fake({ order: { watch: (token, fn) => { window.arrive = (now, ahead) => fn(answer(now, ahead)); window.fail = () => fn(no("server")); fn(answer(status, 2)); return () => null; }, cancel: () => ({ ok: true, order: order({ status: "cancelled", paid: 0 }), refundedCents: 800 }) } });
      return draw("order", core, ["x"]);
    },
    later: (ms, value) => new Promise((done) => setTimeout(() => done(value), ms)),
    draw(name, core, args, opts) {
      window.told.length = 0;
      window.calls.length = 0;
      const box = document.createElement("div");
      place.replaceChildren(box);
      window.part = window.CoreParts[name](core, box, ...args, Object.assign({ on: window.on }, opts));
      return new Promise((done) => setTimeout(done, 25));
    }
  });
}

const PAGE = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>States</title>
<link rel="stylesheet" href="/example/style.css"></head><body><main><h1>States</h1><button type="button" id="outside">Outside</button><div id="place"></div></main>
<script src="/example/shop.js"></script><script src="/engine.js"></script><script src="/core.js"></script><script src="/qr.js"></script><script src="/parts.js"></script></body></html>`;

async function stagePage(tab) {
  const page = await tab.page();
  await page.route("**/states.html*", (route) => route.fulfill({ contentType: "text/html", body: PAGE }));
  await page.goto(HOME + "/states.html");
  await page.evaluate(stage);
  return page;
}

/* [name, what to draw, what must be on the page, what must not] */
const STATES = [
  ["pay: a deposit", () => draw("pay", fake({ pay: pays([]) }), [payment()], { what: "booking" }), [/Deposit, charged now\s*\$22\.50/, "Pay $22.50 and book", "Free to cancel until Tuesday.", "We keep this time for you for 10 minutes.", "Preview. This is not sent"]],
  ["pay: a card is kept", () => draw("pay", fake({ pay: pays([]) }), [payment({ mode: "setup", amountCents: 0, summary: [{ label: "Card kept", cents: 0 }] })], { what: "booking" }), ["Save your card", "Save card and book"]],
  ["pay: a hold", () => draw("pay", fake({ pay: pays([]) }), [payment({ mode: "hold", amountCents: 0, holdCents: 5000 })], { what: "booking" }), ["Card hold", "Hold $50 and book"]],
  ["pay: the step does not load", () => draw("pay", fake({ pay: { mount: () => no("server", "The payment form did not load.") } }), [payment()]), ["The payment form did not load.", "Try again"]],
  ["times: nothing free", () => draw("times", fake({ days: async ({ from, count }) => ({ ok: true, days: Array.from({ length: count }, (_, at) => ({ date: real.time.addDays(from, at), open: false, left: null, reason: at % 2 ? "closed" : "full" })) }) }), [{ lines }]), ["Full", "Closed", "Nothing is free from"]],
  ["times: a class with places left", () => draw("times", fake({ shop: shop({ services: [{ id: "class", name: "Class", mode: "session" }] }), days: async () => ({ ok: true, days: [{ date: "2027-01-05", open: true, left: 9, reason: null }] }), slots: async () => ({ ok: true, slots: [{ start: soon, end: soon, left: 3, name: "Quiet" }] }) }), [{ lines: [{ id: "class" }] }]), ["9 free", "Quiet", "3 left"]],
  ["times: a whole day", () => draw("times", fake({ shop: shop({ services: [{ id: "cater", name: "Catering", mode: "day" }] }), days: async () => ({ ok: true, days: [{ date: "2027-01-07", open: true, left: 1, reason: null }] }), slots: async () => ({ ok: true, slots: [{ start: soon, end: soon, left: 1 }] }) }), [{ lines: [{ id: "cater" }] }]), ["Take Thursday, January 7"], ["Morning"]],
  ["times: the shop can not be reached", () => draw("times", fake({ days: async () => no("server", "Something went wrong.") }), [{ lines }]), ["Something went wrong.", "Try again"]],
  ["times: short names", () => draw("times", real, [{ lines: [{ id: "cut" }] }], { short: true }), ["Tue", "Jan 5"]],
  ["every line a stand-in needs", () => draw("times", fake({ sample: ["hours", "policy", "booking"] }), [{ lines: [{ id: "cut" }] }]), ["Preview: sample times until the shop confirms its hours.", "Preview: sample booking rules"]],
  ["pay: sample terms", () => draw("pay", fake({ sample: ["policy"], pay: pays([]) }), [payment()]), ["Preview: sample terms until the shop confirms its policy."]],
  ["fields: every kind", () => draw("fields", real, [[
    { id: "a", type: "text", label: "Text", required: true, hint: "A hint" }, { id: "b", type: "long", label: "Long" }, { id: "c", type: "choice", label: "Few", choices: ["One", "Two"], required: true },
    { id: "d", type: "choice", label: "Many", choices: Array.from({ length: 12 }, (_, at) => ({ id: "c" + at, name: "Choice " + at })) }, { id: "e", type: "number", label: "Number" }, { id: "f", type: "check", label: "Tick", required: true },
    { id: "g", type: "map", label: "Where", parts: [{ id: "hood", name: "Hood" }, { id: "roof", name: "Roof" }], marks: [{ id: "dent", name: "Dent" }, { id: "scratch", name: "Scratch" }] }, { id: "h", type: "phone", label: "Phone" }
  ]], { sign: true }), ["Text", "Long (optional)", "A hint", "Hood", "Type your full name to sign"]],
  ["manage: no link", () => draw("manage", real, []), ["Open the link in your confirmation email", "Sign in with your email", "Call (555) 010-0199"]],
  ["manage: a link that is too old", () => draw("manage", fake({ manage: { get: () => no("expired") } }), [], { token: "x" }), ["This link is too old to use."], ["Refused"]],
  ["manage: a wrong link", () => draw("manage", fake({ manage: { get: () => no("not_found") } }), [], { token: "x" }), ["This link does not work."]],
  ["manage: no connection", () => draw("manage", fake({ manage: { get: () => no("server", "Check your connection.") } }), [], { token: "x" }), ["Check your connection.", "Try again"]],
  ["manage: not paid yet", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ status: "pending", paid: 0 }), can: { cancel: true }, forms: [] }) } }), [], { token: "x" }), ["The payment step is not finished yet", "Cancel"], ["Add to calendar"]],
  ["manage: held for later", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ paid: 0, due: 0, quote: { totalCents: 0, holdCents: 5000, holdWhen: "later", holdAt: soon - HOUR } }), can: { cancel: true, move: true, card: true }, forms: [] }) } }), [], { token: "x" }), ["Held on your card from Wednesday, January 6", "Move", "Use a different card"]],
  ["manage: closed for changes", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ status: "arrived" }), can: { cancel: false, move: false, card: false }, forms: [] }) } }), [], { token: "x" }), ["You are checked in.", "Please ask the shop."], ["Move"]],
  ["manage: past", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ start: soon - 60 * HOUR, end: soon - 59 * HOUR, status: "done" }), can: {}, forms: [] }) } }), [], { token: "x" }), ["Your visit", "This visit is in the past"], ["Add to calendar"]],
  ["manage: cancelled", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ status: "cancelled", paid: 0 }), can: {}, forms: [] }) } }), [], { token: "x" }), ["This booking is cancelled"], ["Free to cancel", "Directions"]],
  ["manage: missed", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ status: "no_show" }), can: {}, forms: [] }) } }), [], { token: "x" }), ["Missed visit"]],
  ["manage: never finished", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ status: "expired", paid: 0 }), can: {}, forms: [] }) } }), [], { token: "x" }), ["This booking was not finished", "nothing is charged"]],
  ["manage: a car that stays for days", () => draw("manage", fake({ manage: { get: () => ({ ok: true, booking: booking({ mode: "days", end: soon + 72 * HOUR, vehicle: { year: 2021, make: "Honda", model: "Civic", color: "Blue", plate: "8ABC123" }, address: { line1: "9 Side Road", city: "Torrance", region: "CA", postal: "90501" } }), can: {}, forms: [] }) } }), [], { token: "x" }), ["2021 Blue Honda Civic, 8ABC123", "9 Side Road", "Until Saturday"], ["Directions"]],
  ["account: a session that ended", () => draw("account", fake({ account: { signedIn: () => true, me: () => no("sign_in") } }), []), ["You were signed out because it has been a while.", "Your email"]],
  ["order: no link", () => draw("order", real, [null]), ["Open the link in your order email"]],
  ...[["pending", "Waiting for the payment."], ["received", "We have your order."], ["making", "We are making it now."], ["ready", "It is ready."], ["picked_up", "Picked up."], ["cancelled", "This order is cancelled."], ["expired", "Nothing was ordered"]]
    .map(([status, words]) => ["order: " + status, "() => drawOrder('" + status + "')", [words, "2 x Coffee"], status === "received" ? [] : ["Cancel this order"]]),
  ["purchase: a gift sent to someone", () => draw("purchase", fake({ purchase: { get: () => ({ ok: true, purchase: { kind: "gift", status: "paid", detail: { amountCents: 5000, to: { name: "Robin", email: "r***@example.com" }, from: { name: "Sam" }, message: "Enjoy" }, quote: { totalCents: 5000 }, paid: 5000 }, vouchers: [{ kind: "gift", hint: "F62G", code: null, shown: null, status: null }], canCancel: false }) } }), ["x"]), ["For Robin", "Enjoy", "The code ends in F62G."], ["Copy the code", "Print"]],
  ["purchase: codes in the line", () => draw("purchase", fake({ purchase: { get: () => ({ ok: true, purchase: { kind: "code", status: "paid", detail: {}, quote: {}, paid: 3000 }, canCancel: true, vouchers: [
    { kind: "code", code: "AAAA-BBBB-CCCC-DDDD", shown: "AAAA-BBBB-CCCC-DDDD", usesLeft: 3, status: "active", item: { name: "Basic wash" }, place: { status: "waiting", lane: "a", ahead: 2, waitMinutes: 15 }, expiresAt: soon },
    { kind: "code", code: "EEEE-FFFF-GGGG-HHHH", shown: "EEEE-FFFF-GGGG-HHHH", usesLeft: 0, status: "used", item: { name: "Wax" }, place: null }] }) } }), ["x"]), ["Basic wash", "3 uses left", "2 ahead of you. About 15 minutes.", "Used", "Cancel and get a refund"], ["EEEE"]],
  ["purchase: a pack", () => draw("purchase", fake({ purchase: { get: () => ({ ok: true, purchase: { kind: "pack", status: "paid", detail: { packId: "five-cuts" }, quote: {}, paid: 20000 }, vouchers: [], canCancel: false }) } }), ["x"]), ["5 visits are in your account.", "Open your account"]],
  ["purchase: refunded", () => draw("purchase", fake({ purchase: { get: () => ({ ok: true, purchase: { kind: "code", status: "refunded", detail: {}, quote: {}, paid: 0 }, vouchers: [{ code: "AAAA-BBBB", shown: "AAAA-BBBB", status: "void" }], canCancel: false }) } }), ["x"]), ["This was refunded"], ["AAAA"]],
  ["gift: what Robin sees", () => draw("gift", fake({ gift: { open: () => ({ ok: true, from: { name: "Sam" }, to: { name: "Robin" }, message: "Enjoy", sign: [[[10, 10], [400, 700], [900, 100]]], design: "plain", service: null, balanceCents: 5000, expiresAt: soon, shown: "AAAA-BBBB-CCCC-DDDD" }) } }), [], { code: "AAAABBBBCCCCDDDD" }), ["A gift from Sam", "For Robin", "$50 to spend", "Print"]],
  ["gift: spent", () => draw("gift", fake({ gift: { open: () => ({ ok: true, from: "Sam", to: null, message: null, sign: null, service: null, balanceCents: 0, expiresAt: null, shown: null }) } }), [], { code: "AAAA-BBBB" }), ["Everything on this gift card is spent."]],
  ["gift: a wrong code", () => draw("gift", fake({ gift: { open: () => no("gift_invalid") } }), [], { code: "NOPE" }), ["We could not find that gift card."]],
  ["paylink: tips", () => draw("paylink", fake({ pay: { link: () => ({ ok: true, payment: { amountCents: 4500, tipCents: 0, status: "open" }, paid: false, summary: [{ label: "Your visit (ABC234)", cents: 4500 }], tips: [{ percent: 15, cents: 675 }, { percent: 20, cents: 900 }] }) } }), [], { token: "x" }), ["Pay Example Shop", "15%, $6.75", "No tip", "Go on with $45"]],
  ["paylink: paid", () => draw("paylink", fake({ pay: { link: () => ({ ok: true, payment: { amountCents: 4500, tipCents: 0, status: "succeeded" }, paid: true, summary: [{ label: "Your visit", cents: 4500 }], tips: [] }) } }), [], { token: "x" }), ["This is paid."]],
  ["paylink: closed", () => draw("paylink", fake({ pay: { link: () => no("expired") } }), [], { token: "x" }), ["This link is closed."]],
  ["done: still going through", () => draw("done", real, [{ ok: true, status: "processing", booking: booking() }]), ["Almost there", "Your payment is still going through."], ["You are booked", "Add to calendar"]],
  ["done: a gift sent later", () => draw("done", real, [{ purchase: { kind: "gift", status: "paid", paid: 5000, detail: { to: { name: "Robin", email: "r***@example.com" }, deliverAt: soon } } }]), ["Your gift card is ready", "It is emailed to r***@example.com on Wednesday, January 6."]],
  ["wait: something is free", () => draw("wait", fake({ wait: { get: () => ({ ok: true, wait: { status: "told", date: "2027-01-06", lines: [{ id: "cut" }], partySize: 1 }, slots: [{ start: soon, end: soon, resourceId: "ana" }] }) } }), [], { token: "x", onPick: () => null }), ["You asked for Haircut on Wednesday, January 6.", "4:00 PM", "Take me off the list"]],
  ["wait: off the list", () => draw("wait", fake({ wait: { get: () => ({ ok: true, wait: { status: "gone", date: "2027-01-06", lines: [{ id: "cut" }] }, slots: [] }) } }), [], { token: "x" }), ["You are off the list."], ["Take me off"]],
  ["problem: the time is gone", () => draw("problem", real, [no("slot_taken", "That time was just taken.", { next: [{ start: soon, resourceId: "ana" }] }).error], { onNext: () => null, onRestart: () => null }), ["That time was just taken.", "Wednesday, January 6 at 4:00 PM", "Pick another time"]]
];

for (const width of WIDTHS) {
  test("states: every part in every state", width, async (tab) => {
    const page = await stagePage(tab);
    await page.evaluate(AXE);
    for (const [name, make, wanted, unwanted] of STATES) {
      await page.evaluate("(" + make + ")()");
      const first = wanted[0];
      await (first instanceof RegExp ? page.locator("#place", { hasText: first }) : page.locator("#place").getByText(first).first()).waitFor().catch(async () => assert.fail(name + ": no " + first + " in:\n" + await text(page, "#place")));
      const shown = await page.locator("#place").innerText();
      for (const words of wanted) assert.ok(words instanceof RegExp ? words.test(shown) : shown.includes(words), name + ": no " + words + " in:\n" + shown);
      for (const words of unwanted || []) assert.ok(!shown.includes(words), name + ": should not say " + words + "\n" + shown);
      assert.ok(shown.includes("Preview. This is not sent to the shop.") || /^(fields|problem|times|every)/.test(name), name + ": no preview line");
      await noSideways(page, name);
      await bigTargets(page, name);
      const found = await page.evaluate(async () => (await axe.run("#place", { resultTypes: ["violations"] })).violations.filter((one) => ["serious", "critical"].includes(one.impact)).map((one) => one.id + " " + one.nodes[0].html.slice(0, 200)));
      assert.deepEqual(found, [], "axe on " + name);
    }
  });
}

/* ---------- what the parts do ---------- */

/* fn runs in the page and gives back plain values. */
function act(name, fn, check) {
  test("does: " + name, 390, async (tab) => {
    const page = await stagePage(tab);
    await page.evaluate(() => {
      window.wait = (ms) => new Promise((done) => setTimeout(done, ms || 30));
      window.find = (words) => {
        const node = Array.from(place.querySelectorAll("button, a")).find((one) => one.textContent.trim() === words || (one.getAttribute("aria-label") || "") === words);
        if (!node) throw new Error("no button " + words + " in " + place.innerText);
        return node;
      };
      window.push = async (words) => { find(words).click(); await wait(); };
      window.seen = async (selector) => {
        while (!place.querySelector(selector)) await wait(20);
      };
      window.type = (label, value) => {
        const labelled = Array.from(place.querySelectorAll("label")).find((one) => one.textContent.trim().startsWith(label));
        const field = labelled.control || labelled.querySelector("input");
        field.value = value;
        field.dispatchEvent(new Event("input", { bubbles: true }));
      };
      window.onIt = () => document.activeElement.textContent.trim() || document.activeElement.tagName;
      window.page = () => place.innerText;
    });
    check(await page.evaluate(fn), page);
  });
}

act("pay: one press, one call, and it says that it is working", async () => {
  let answers = 0;
  await draw("pay", fake({ pay: { mount: () => ({ ok: true }), unmount: () => null, confirm: () => { answers += 1; return later(60, { ok: true, status: "succeeded" }); } } }), [payment()], { what: "booking" });
  const go = find("Pay $22.50 and book");
  const right = part.root.querySelector(".c-pay__terms").compareDocumentPosition(go) === Node.DOCUMENT_POSITION_FOLLOWING;
  go.focus();
  go.click();
  go.click();
  await wait(5);
  const busy = [go.textContent, go.getAttribute("aria-disabled"), go.classList.contains("is-busy"), document.activeElement === go];
  const result = await part.promise;
  return { answers, busy, right, result, on: onIt(), told: told.slice(), words: page() };
}, (out) => {
  assert.equal(out.answers, 1);
  assert.deepEqual(out.busy, ["One moment", "true", true, true]);
  assert.equal(out.right, true, "the terms come before the button");
  assert.equal(out.result.status, "succeeded");
  assert.equal(out.on, "Payment");
  assert.deepEqual(out.told, ["booked"]);
  assert.match(out.words, /Done\. \$22\.50 is paid\./);
});

act("pay: declined, then lost for good, with the next times", async () => {
  const picked = [];
  await draw("pay", fake({ pay: pays([no("payment_failed", "Your card was declined."), no("slot_taken", "That time was just taken.", { final: true, next: [{ start: soon, resourceId: "ana" }] })]) }), [payment()],
    { what: "booking", onNext: (slot) => picked.push(slot), onRestart: () => picked.push("again") });
  await push("Pay $22.50 and book");
  const first = [page().includes("Your card was declined."), told.slice()];
  await push("Pay $22.50 and book");
  const result = await part.promise;
  const hasPay = page().includes("Pay $22.50");
  await push("Wednesday, January 6 at 4:00 PM");
  await push("Start again");
  return { first, told: told.slice(), result, hasPay, picked, soon };
}, (out) => {
  assert.deepEqual(out.first, [true, ["declined"]]);
  assert.deepEqual(out.told, ["declined", "lost"]);
  assert.equal(out.result.ok, false);
  assert.equal(out.result.error.code, "slot_taken");
  assert.equal(out.hasPay, false, "it can not be paid any more");
  assert.deepEqual(out.picked, [{ start: out.soon, resourceId: "ana" }, "again"]);
});

act("pay: a payment that is over is not offered again, whatever its code", async () => {
  await draw("pay", fake({ pay: pays([no("payment_failed", "This payment is over.", { final: true })]) }), [payment()], { onRestart: () => null });
  await push("Pay $22.50");
  return [page(), told.slice()];
}, ([words, told]) => {
  assert.match(words, /This payment is over\.[\s\S]*Start again/);
  assert.deepEqual(told, ["lost"]);
});

act("pay: the bank is still thinking", async () => {
  await draw("pay", fake({ pay: pays([{ ok: true, status: "processing", message: "Your bank is still looking at it." }]) }), [payment()]);
  await push("Pay $22.50");
  return [page(), (await part.promise).status];
}, ([words, status]) => {
  assert.match(words, /Your bank is still looking at it\./);
  assert.equal(status, "processing");
});

act("pay: an answer after it was closed is ignored", async () => {
  await draw("pay", fake({ pay: { mount: () => ({ ok: true }), unmount: () => { window.freed = true; }, confirm: () => later(50, { ok: true, status: "succeeded" }) } }), [payment()]);
  find("Pay $22.50").click();
  part.destroy();
  const result = await part.promise;
  await wait(80);
  return [result, told.slice(), page(), window.freed];
}, (out) => assert.deepEqual(out, [null, [], "", true]));

act("pay: the step can be loaded again, and any sentence replaced", async () => {
  let tries = 0;
  await draw("pay", fake({ pay: { mount: () => { tries += 1; return tries === 1 ? no("server", "x") : { ok: true }; }, unmount: () => null, confirm: () => no("limited", "Slow down.") } }), [payment()],
    { what: "booking", text: { error_server: "Our words.", pay_booking: "Book now, {amount}", error_limited: "Wait a minute." } });
  const first = page();
  await push("Try again");
  const on = onIt();
  await push("Book now, $22.50");
  return [first.includes("Our words."), on, page().includes("Wait a minute.")];
}, (out) => assert.deepEqual(out, [true, "Book now, $22.50", true]));

act("pay: nothing to pay is done at once", async () => {
  await draw("pay", real, [null]);
  return part.promise;
}, (out) => assert.deepEqual(out, { ok: true, status: "none" }));

act("times: only the newest answer counts, and nothing takes the keyboard", async () => {
  const days = async ({ from, count }) => ({ ok: true, days: Array.from({ length: count }, (_, at) => ({ date: real.time.addDays(from, at), open: true, left: null, reason: null })) });
  const slots = ({ date }) => later(date === "2027-01-06" ? 80 : 10, { ok: true, slots: [{ start: real.time.toMs(date, 600), end: 0, resourceId: "ana" }, { start: real.time.toMs(date, 1100), end: 0, resourceId: "ana" }] });
  await draw("times", fake({ days, slots }), [{ lines: [{ id: "cut" }] }]);
  await wait(40);
  document.getElementById("outside").focus();
  part.root.querySelector('[data-date="2027-01-06"]').click();
  part.root.querySelector('[data-date="2027-01-07"]').click();
  await wait(130);
  const heads = Array.from(place.querySelectorAll("h2, h3, h4")).map((one) => one.tagName + " " + one.textContent);
  const lists = [place.querySelectorAll("ol > li > button").length, place.querySelectorAll("ul > li > button").length];
  const pressed = Array.from(place.querySelectorAll('ol [aria-pressed="true"]')).map((one) => one.dataset.date);
  return { heads, lists, pressed, on: onIt(), told: told.slice() };
}, (out) => {
  assert.deepEqual(out.heads, ["H2 Pick a day and a time", "H3 Thursday, January 7", "H4 Morning", "H4 Evening"]);
  assert.deepEqual(out.lists, [14, 2]);
  assert.deepEqual(out.pressed, ["2027-01-07"]);
  assert.equal(out.on, "Outside");
});

act("times: a full day opens the waiting list, a closed one nothing", async () => {
  const waits = [];
  const core = fake({
    days: async () => ({ ok: true, days: [{ date: "2027-01-05", open: true, left: null }, { date: "2027-01-06", open: false, reason: "full" }, { date: "2027-01-07", open: false, reason: "closed" }] }),
    slots: async ({ date }) => (date === "2027-01-05" ? { ok: true, slots: [{ start: soon, end: soon }] } : { ok: true, slots: [], reason: "full" })
  });
  await draw("times", core, [{ lines: [{ id: "cut" }] }], { onWait: (date) => waits.push(date) });
  const closed = part.root.querySelector('[data-date="2027-01-07"]').disabled;
  part.root.querySelector('[data-date="2027-01-06"]').click();
  await wait();
  await push("Tell me if something opens on this day");
  return [closed, waits, page().includes("Everything on Wednesday, January 6 is taken.")];
}, (out) => assert.deepEqual(out, [true, ["2027-01-06"], true]));

act("fields: what is missing, what the shop refuses, what is read", async () => {
  await draw("fields", real, [[
    { id: "email", type: "email", label: "Email", required: true }, { id: "year", type: "number", label: "Year" }, { id: "size", type: "choice", label: "Size", choices: [{ id: "s", name: "Small" }, { id: "l", name: "Large" }], required: true },
    { id: "ok", type: "check", label: "I agree", required: true }, { id: "where", type: "map", label: "Where", parts: [{ id: "hood", name: "Hood" }], marks: [{ id: "dent", name: "Dent" }] }
  ]]);
  const first = [part.check(), document.activeElement.name, place.querySelectorAll('[role="alert"]:not([hidden])').length];
  type("Email", "sam@example.com");
  type("Year", "20x");
  place.querySelector('input[value="l"]').click();
  place.querySelector('input[type="checkbox"]').click();
  const second = [part.check(), document.activeElement.name, place.querySelector('[aria-invalid="true"]').name];
  type("Year", "2021");
  const select = place.querySelector("select");
  select.value = "dent";
  const third = [part.check(), part.read()];
  const refused = [part.showError({ code: "bad_request", field: "client.email", message: "We know this one." }), document.activeElement.name, page().includes("We know this one."), part.showError({ field: "other" })];
  const described = document.getElementById(document.activeElement.getAttribute("aria-describedby")).textContent;
  return { first, second, third, refused, described };
}, (out) => {
  assert.deepEqual(out.first, [false, "email", 3]);
  assert.deepEqual(out.second, [false, "year", "year"]);
  assert.deepEqual(out.third, [true, { email: "sam@example.com", year: 2021, size: "l", ok: true, where: { hood: "dent" } }]);
  assert.deepEqual(out.refused, [true, "email", true, false]);
  assert.equal(out.described, "We know this one.");
});

act("fields: a site's own drawing for a map", async () => {
  await draw("fields", real, [[{ id: "where", type: "map", label: "Where", parts: [], marks: [] }]], { map: (field, box) => { box.append("drawn"); return () => ({ hood: "dent" }); } });
  return [page().includes("drawn"), part.read()];
}, (out) => assert.deepEqual(out, [true, { where: { hood: "dent" } }]));

act("manage: the fee is asked again before cancelling, and a time that is gone is not a dead end", async () => {
  let looks = 0;
  const core = fake({ manage: {
    get: () => { looks += 1; return { ok: true, booking: booking(), can: { cancel: true, move: true, card: true }, cancelOutcome: { feeCents: looks > 1 ? 1000 : 0, sentence: looks > 1 ? "A $10 fee applies." : "Free." }, forms: [] }; },
    move: () => no("slot_taken", "That time was just taken.")
  } });
  await draw("manage", core, [], { token: "x" });
  await push("Cancel");
  const fee = page().includes("A $10 fee applies.");
  const head = onIt();
  document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  const back = onIt();
  await push("Move");
  await seen(".c-times__slot");
  place.querySelector(".c-times__slot").click();
  await wait();
  const ask = onIt();
  await push("Yes, move it");
  await wait(100);
  await seen(".c-times__slot");
  return { fee, head, back, ask, on: onIt(), slots: place.querySelectorAll(".c-times__slot").length };
}, (out) => {
  assert.equal(out.fee, true);
  assert.equal(out.head, "Cancel this booking?");
  assert.equal(out.back, "Cancel", "Escape closes it and gives the keyboard back");
  assert.match(out.ask, /^Move your booking from Wednesday, January 6 at 4:00 PM to /);
  assert.equal(out.on, "That time was just taken.");
  assert.ok(out.slots > 0);
});

const FULL = `window.me = {
  ok: true, client: { firstName: "Sam", name: "Sam Tester", email: "sam@example.com", phone: "(555) 010-0111", address: { line1: "9 Side Road", city: "Torrance", postal: "90501" }, prefs: { quiet: true }, marketingOk: true },
  upcoming: [Object.assign(booking(), { id: "bk_1", token: "x" })],
  past: [Object.assign(booking({ status: "done", start: soon - 90 * HOUR, end: soon - 89 * HOUR }), { id: "bk_0", visit: [{ id: "guard", label: "Guard", type: "text", value: "2" }], photos: [] }), Object.assign(booking({ status: "no_show" }), { id: "bk_2", visit: [], photos: [] })],
  receipts: [{ id: "py_1", type: "payment", what: "Deposit", cents: 2250, at: soon, status: "done", how: "Visa ending in 4242" }, { id: "rf_1", type: "refund", what: "Money back: deposit", cents: 2250, at: soon, status: "on_its_way", how: "Visa ending in 4242" }],
  cards: [{ id: "cd_1", brand: "visa", last4: "4242", expMonth: 12, expYear: 2030 }], credits: [{ serviceId: "cut", serviceName: "Haircut", left: 4, expiresAt: soon, expiring: 4 }],
  plan: { id: "mb_1", planId: "gold", name: "Gold", priceCents: 4000, interval: "month", status: "active", nextBillAt: soon, nextBillCents: 4000, endsAt: null, nextPlan: null, left: { period: 2, today: null } },
  vehicles: [{ id: "vh_1", year: 2021, make: "Honda", model: "Civic", color: "Blue", plate: "8ABC123" }],
  orders: [Object.assign(order({ status: "making" }), { id: "od_1", token: "y" })], passes: [{ kind: "code", shown: "AAAA-BBBB", code: "AAAA-BBBB", usesLeft: 2, serviceName: "Haircut" }]
};
window.sent = [];
window.answers = (name) => (args) => { sent.push([name, args === undefined ? null : args]); return { ok: true }; };
window.mine = () => fake({
  shop: shop({ plans: [{ id: "gold", name: "Gold", priceCents: 4000, interval: "month" }, { id: "blue", name: "Blue", priceCents: 2000, interval: "month" }, { id: "year", name: "Year", priceCents: 9000, interval: "year" }],
    services: real.shop.services.concat([{ id: "wash", name: "Wash", vehicle: true }]), preferences: [{ id: "quiet", label: "A quiet visit" }] }),
  account: { signedIn: () => true, me: () => me, save: answers("save"), saveVehicle: answers("vehicle"), removeVehicle: answers("unvehicle"), forgetCard: answers("card"), stopPlan: answers("stop"), changePlan: answers("change"),
    planCard: () => ({ ok: true, payment: payment({ mode: "setup", amountCents: 0 }) }), out: () => ({ ok: true }), again: (id) => ({ ok: true, kind: "booking", lines: [{ id: "cut" }], dropped: [] }) },
  pay: pays([{ ok: true, status: "succeeded" }])
});`;

test("does: account: everything on it", 390, async (tab) => {
  const page = await stagePage(tab);
  await page.evaluate(FULL + "draw('account', mine(), [], { onAgain: (answer) => sent.push(['again', answer.lines]) })");
  await page.getByRole("heading", { name: "Hello Sam" }).waitFor();
  await page.evaluate(AXE);
  await look(tab, page, "account-full");
  const words = await text(page, "#place");
  for (const one of ["Guard", "Missed visit", "On its way back to you", "\u2212$22.50", "4 left", "$40 every month", "2 left this month", "The next payment is on", "2021 Blue Honda Civic, 8ABC123", "Order 12", "2 uses left"]) assert.ok(words.includes(one), "no " + one + " in\n" + words);

  const section = (name) => page.locator(".c-account__section--" + name);
  await section("cards").getByRole("button", { name: /^Remove/ }).click();
  await press(page, "Yes, remove it");
  await page.getByText("The card is removed.").waitFor();
  await press(page, "Stop the plan");
  await page.getByText(/^You can use it until Wednesday/).waitFor();
  await press(page, "Yes, stop it");
  await page.getByText("Your plan is stopped.").first().waitFor();
  await press(page, "Change the plan");
  assert.equal(await page.getByRole("button", { name: /Change to Year/ }).count(), 0, "a plan with another interval would bill at once");
  await press(page, /^Change to Blue/);
  await page.getByText(/^Your plan changes to Blue/).waitFor();
  await press(page, "Use a different card");
  await press(page, "Save card");
  await page.getByText("Your plan is now paid with your new card.").waitFor();
  await section("vehicles").getByRole("button", { name: /^Change/ }).click();
  await page.getByLabel("Colour (optional)").fill("");
  await page.locator(".c-account__panel").getByRole("button", { name: "Save" }).click();
  await page.getByText("Your vehicle is saved.").waitFor();
  await section("vehicles").getByRole("button", { name: /^Remove/ }).click();
  await press(page, "Yes, remove it");
  await page.getByText("The vehicle is removed.").waitFor();
  await page.getByLabel("Phone (optional)").fill("");
  await page.getByLabel("A quiet visit").uncheck();
  await section("details").getByRole("button", { name: "Save" }).click();
  await page.getByText("Your details are saved.").waitFor();
  await press(page, "Show the code");
  await page.locator(".c-account__panel .c-account__code").waitFor();
  await press(page, "Close");
  await press(page, "Book again");
  assert.deepEqual(await page.evaluate(() => sent), [
    ["card", "cd_1"], ["stop", null], ["change", { planId: "blue" }],
    ["vehicle", { id: "vh_1", year: 2021, make: "Honda", model: "Civic", color: null, plate: "8ABC123" }], ["unvehicle", "vh_1"],
    ["save", { name: "Sam Tester", phone: null, marketingOk: true, prefs: { quiet: false }, address: { line1: "9 Side Road", city: "Torrance", postal: "90501" } }], ["again", [{ id: "cut" }]]
  ]);
  for (const [patch, wanted] of [[{ status: "past_due" }, "The last payment did not go through."], [{ endsAt: 1 }, "Nothing more is charged."], [{ nextPlan: { planId: "blue", name: "Blue" } }, "you are on Blue."]]) {
    await page.evaluate((more) => { Object.assign(me.plan, { endsAt: null, status: "active", nextPlan: null }, more); return draw("account", mine(), []); }, patch);
    assert.ok((await section("plan").innerText()).includes(wanted), wanted);
  }
});

act("order: it follows by itself, and does not interrupt", async () => {
  await drawOrder("received");
  document.getElementById("outside").focus();
  window.arrive("making");
  const still = [onIt(), part.root.querySelector('[role="status"]').textContent, told.slice()];
  window.fail();
  const late = page().includes("We could not look just now.") && page().includes("2 x Coffee");
  await drawOrder("received");
  await push("Cancel this order");
  const ask = page().includes("You get your $8 back.");
  window.arrive("received", 1);
  const open = !!place.querySelector(".c-order__panel");
  await push("Keep my order");
  const fresh = page().includes("1 order is ahead of yours.");
  await push("Cancel this order");
  window.arrive("making");
  const closed = [!place.querySelector(".c-order__panel"), onIt()];
  await drawOrder("received");
  await push("Cancel this order");
  await push("Yes, cancel it");
  return { still, late, ask, open, fresh, closed, end: [onIt(), page().includes("$8 is on its way back")] };
}, (out) => {
  assert.deepEqual(out.still, ["Outside", "We are making it now.", ["status", "status"]]);
  assert.deepEqual([out.late, out.ask, out.open, out.fresh], [true, true, true, true]);
  assert.deepEqual(out.closed, [true, "Order 12"], "it can not be cancelled any more, so the question goes away");
  assert.deepEqual(out.end, ["Order 12", true]);
});

act("purchase: cancel, print, and a code that can not be copied is selected", async () => {
  window.kept = { ok: true, purchase: { kind: "code", status: "paid", detail: {}, quote: {}, paid: 3000 }, canCancel: true, vouchers: [{ code: "AAAA-BBBB", shown: "AAAA-BBBB", usesLeft: 1, status: "active", item: { name: "Wash" }, place: null }] };
  await draw("purchase", fake({ purchase: { get: () => window.kept, cancel: () => { window.kept = Object.assign({}, window.kept, { purchase: { kind: "code", status: "refunded", detail: {}, quote: {}, paid: 0 }, canCancel: false }); return { ok: true, purchase: window.kept.purchase }; } } }), ["x"]);
  navigator.clipboard.writeText = () => Promise.reject(new Error("no"));
  await push("Copy the code");
  const selected = getSelection().toString().trim();
  let during = null;
  window.print = () => { during = [document.documentElement.classList.contains("c-printing"), part.root.classList.contains("is-printing")]; window.dispatchEvent(new Event("afterprint")); };
  await push("Print");
  const after = document.documentElement.classList.contains("c-printing");
  await push("Cancel and get a refund");
  const ask = page().includes("$30 goes back to your card.");
  await push("Yes, cancel it");
  return { selected, during, after, ask, end: page() };
}, (out) => {
  assert.equal(out.selected, "AAAA-BBBB");
  assert.deepEqual([out.during, out.after, out.ask], [[true, true], false, true]);
  assert.match(out.end, /It is cancelled\.[\s\S]*This was refunded/);
});

act("wait: pick a time, leave the list", async () => {
  const picked = [];
  const core = fake({ wait: { get: () => ({ ok: true, wait: { status: "told", date: "2027-01-06", lines: [{ id: "cut" }], partySize: 1 }, slots: [{ start: soon, end: soon, resourceId: "ana" }] }), leave: () => ({ ok: true }) } });
  await draw("wait", core, [], { token: "x", onPick: (slot, entry) => picked.push(slot.start === soon, entry.lines) });
  await push("4:00 PM");
  await push("Take me off the list");
  return [picked, page().includes("You are off the list."), onIt()];
}, (out) => assert.deepEqual(out, [[true, [{ id: "cut" }]], true, "Your place on the waiting list"]));

act("a new part in the same place ends the old one", async () => {
  const box = document.createElement("div");
  place.append(box);
  const told = [];
  window.CoreParts.manage(fake({ manage: { get: () => later(40, { ok: true, booking: booking(), can: {}, forms: [] }) } }), box, { token: "x", on: (what) => told.push(what) });
  window.CoreParts.problem(real, box, no("server", "Something else.").error);
  await wait(80);
  return [told, box.children.length, box.innerText.trim()];
}, (out) => assert.deepEqual(out, [[], 1, "Something else."]));

act("core.parts and CoreParts.make give the same parts", async () => {
  const box = document.createElement("div");
  place.append(box);
  const given = real.parts.paylink(box, {});
  await wait();
  const words = box.innerText;
  given.destroy();
  const made = window.CoreParts.make(real);
  return [words.includes("Open the link the shop sent you"), Object.keys(made).sort(), typeof window.CoreParts.words("pay").pay];
}, (out) => {
  assert.equal(out[0], true);
  assert.deepEqual(out[1], ["account", "done", "fields", "fromLink", "gift", "manage", "order", "pay", "paylink", "problem", "purchase", "times", "wait"]);
  assert.equal(out[2], "string");
});

/* The account page keeps the token for the tab. A link opens the booking, also after a reload; a plain visit does not. */
test("does: one page for all links", 390, async (tab) => {
  const page = await tab.page("/example/account.html#m=wrongwrongwrongwrongwrongwrongwrong");
  await page.getByText("This link does not work.").waitFor();
  await page.reload();
  await page.getByText("This link does not work.").waitFor();
  await page.evaluate(() => { location.hash = "p=wrongwrongwrongwrongwrongwrongwrong"; });
  await page.getByText("Please ask the shop for a new one.").waitFor();
  await page.goto(HOME + "/example/index.html");
  await page.getByRole("link", { name: "Your account" }).click();
  await page.getByLabel("Your email").waitFor();
});

await runAll();
await browser.close();
await new Promise((done) => server.close(done));
console.log(passed + " passed, " + failed + " failed. Pictures: " + TMP);
if (failed) process.exitCode = 1;
