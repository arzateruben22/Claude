/* core.js, the object a site talks to.

   Each test opens pages: a page is its own world (node:vm) with small stand-ins for the
   document, the address bar and storage. Pages of one `browser()` share localStorage and hear
   each other's writes, as tabs do. Scripts are fetched from this folder when core.js adds a
   script tag, so the loading itself is under test. Time is options.now, and timers that repeat
   only run when a test says so.

   node --test sites/core/test/core.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

import { CORE, when } from "./harness.mjs";
import "../engine.js";
import * as shops from "./shops.mjs";

/* The same shops with little sample activity, so that a page opens in a few milliseconds. The test over every
   shop at the end uses them as they are. */
const quiet = (make) => () => Object.assign(make(), { seed: { busy: 0.05, clients: 6, gifts: 1, waits: 1 } });
const [barber, restaurant] = [shops.barber, shops.restaurant].map(quiet);

const SITE = "https://shop.example/site/";
// What a first screen reads from, and what follows when the page has answered.
const FIRST_FILES = ["tables.js", "ops.js", "ops-book.js", "ops-order.js", "store-local.js", "gateway-demo.js", "seed.js"];
const REST_FILES = ["ops-pay.js", "ops-extras.js", "ops-account.js", "ops-clients.js", "ops-staff.js", "ops-owner.js"];
const DEMO_FILES = FIRST_FILES.concat(REST_FILES);
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/* ---------- the stand-ins ---------- */

function browser() {
  return { local: new Map(), pages: [] };
}

function storageOf(map, onWrite) {
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); onWrite(key, String(value)); },
    removeItem: (key) => { map.delete(key); onWrite(key, null); }
  };
}

function makeNode(name) {
  const listeners = {};
  const node = {
    tagName: name.toUpperCase(), attributes: [], childNodes: [], parentNode: null, ownText: "",
    setAttribute(key, value) {
      const found = node.attributes.find((one) => one.name === key);
      if (found) found.value = String(value);
      else node.attributes.push({ name: key, value: String(value) });
    },
    getAttribute(key) { const found = node.attributes.find((one) => one.name === key); return found ? found.value : null; },
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = node;
      node.childNodes.push(child);
      return child;
    },
    removeChild(child) { node.childNodes.splice(node.childNodes.indexOf(child), 1); child.parentNode = null; return child; },
    get firstChild() { return node.childNodes[0] || null; },
    get textContent() { return node.ownText + node.childNodes.map((child) => child.textContent).join(" "); },
    set textContent(text) { node.childNodes = []; node.ownText = String(text); },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    dispatch(type) { (listeners[type] || []).forEach((fn) => fn({ type })); },
    all(want) { return node.childNodes.flatMap((child) => [child].concat(child.all(want))).filter((child) => !want || child.tagName === want.toUpperCase()); }
  };
  return node;
}

/* Opens a page. options: at, search, hash, path, coreAttribute, noStorage, fail (names of files that do not
   load), files (name -> text run in place of the file), fetch, sessionStorage (a Map, for a reload). */
function openPage(shared, shop, options) {
  const settings = options || {};
  const address = new URL((settings.path || "index.html") + (settings.search || "") + (settings.hash || ""), SITE);
  const page = {
    asked: [], logged: [], repeating: [], clock: { now: settings.at === undefined ? null : settings.at },
    session: settings.sessionStorage || new Map(), fail: new Set(settings.fail || []), files: settings.files || {}, listeners: {}
  };
  const world = {
    URL, URLSearchParams, TextEncoder, TextDecoder, AbortController, Blob, crypto: globalThis.crypto, atob, btoa, queueMicrotask,
    fetch: settings.fetch || (() => { throw new Error("this page has no network"); }),
    console: { error: (err) => page.logged.push(err), warn: (err) => page.logged.push(err), log() {} },
    clearTimeout,
    // Waits are cut short. A limit of 20 seconds or more is never reached.
    setTimeout: (fn, ms) => (ms >= 20000 ? null : setTimeout(fn, Math.min(ms || 0, 5))),
    setInterval: (fn, ms) => { const timer = { fn, ms }; page.repeating.push(timer); return timer; },
    clearInterval: (timer) => { page.repeating = page.repeating.filter((one) => one !== timer); },
    addEventListener: (type, fn) => { (page.listeners[type] = page.listeners[type] || []).push(fn); },
    removeEventListener: () => {}
  };
  world.location = {
    get href() { return address.href; }, get hash() { return address.hash; }, set hash(value) { address.hash = value; },
    get search() { return address.search; }, get pathname() { return address.pathname; }
  };
  world.history = { state: { kept: 1 }, replaceState: (state, title, to) => { address.href = new URL(to, address).href; page.historyState = state; } };
  const document = Object.assign(makeNode("#document"), {
    baseURI: SITE, visibilityState: "visible", head: makeNode("head"),
    createElement: makeNode, createElementNS: (space, name) => makeNode(name), currentScript: null
  });
  world.document = document;
  if (!settings.noStorage) {
    world.localStorage = storageOf(shared.local, (key, newValue) => {
      shared.pages.filter((other) => other !== page).forEach((other) => {
        setImmediate(() => (other.listeners.storage || []).forEach((fn) => fn({ key, newValue })));
      });
    });
    world.sessionStorage = storageOf(page.session, () => {});
  } else {
    for (const name of ["localStorage", "sessionStorage"]) Object.defineProperty(world, name, { get() { throw new Error("SecurityError"); } });
  }
  const context = vm.createContext(world);
  page.window = vm.runInContext("globalThis", context);

  function runFile(name) {
    const text = page.files[name] !== undefined ? page.files[name] : fs.readFileSync(path.join(CORE, name), "utf8");
    vm.runInContext(text, context, { filename: name });
  }

  // Scripts run one after another, in the order they were added, like tags with async = false.
  let queue = Promise.resolve();
  const add = document.head.appendChild;
  document.head.appendChild = (tag) => {
    add(tag);
    page.asked.push(tag.src);
    queue = queue.then(() => new Promise((resolve) => {
      setImmediate(() => {
        const name = path.basename(new URL(tag.src).pathname);
        try {
          if (page.fail.has(name)) { tag.onerror(); return; }
          runFile(name);
          tag.onload();
        } catch (err) {
          page.logged.push(err);
          tag.onload();
        } finally {
          resolve();
        }
      });
    }));
    return tag;
  };

  page.names = () => page.asked.map((url) => path.basename(new URL(url).pathname));
  page.address = () => address.pathname + address.search + address.hash;
  page.go = (hash) => { address.hash = hash; };
  page.tick = (ms) => page.repeating.filter((one) => one.ms === ms).forEach((one) => one.fn());
  page.show = (state) => { document.visibilityState = state; document.dispatch("visibilitychange"); };
  page.put = () => document.createElement("div");

  runFile("engine.js");
  document.currentScript = Object.assign(makeNode("script"), { src: "https://shop.example/core/core.js" });
  if (settings.coreAttribute) document.currentScript.setAttribute("data-core", settings.coreAttribute);
  runFile("core.js");
  document.currentScript = null;
  page.Core = page.window.Core;
  if (shop) {
    page.window.SHOP = vm.runInContext("(" + JSON.stringify(shop) + ")", context);
    page.core = page.Core.init(page.window.SHOP, page.clock.now === null ? undefined : { now: () => page.clock.now });
  }
  shared.pages.push(page);
  return page;
}

function pause(ms) {
  return new Promise((resolve) => { setTimeout(resolve, ms); });
}

/* Lets everything that is already on its way arrive. Most of it waits for a hash, and hashes are made
   elsewhere, one after another: asking for one of our own each time makes this wait longer on a busy machine. */
async function settle() {
  for (let round = 0; round < 8; round += 1) {
    await pause(5);
    await crypto.subtle.digest("SHA-256", new Uint8Array(8));
  }
}

/* Waits until it is so, for ten seconds at most. The check after it says what was missing.
   To see that something happens use this one; settle() is for seeing that nothing more does. */
async function until(isSo) {
  const end = performance.now() + 10000;
  while (!(await isSo()) && performance.now() < end) await pause(5);
}

/* Values from a page belong to another world, so deepEqual would call equal ones different. */
function plain(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function ok(result) {
  assert.equal(result.ok, true, JSON.stringify(result.error));
  return result;
}

const TUESDAY = when("2027-01-05 09:00", "America/Los_Angeles");
const person = (more) => Object.assign({ name: "Pat Sample", email: "pat@example.com", phone: "555-010-1001" }, more);

/* The first free time for a haircut the day after. */
async function freeTime(core, lines, date) {
  const day = ok(await core.slots({ lines: lines || [{ id: "cut" }], date: date || "2027-01-06" }));
  assert.ok(day.slots.length, "there is a free time");
  return { start: day.slots[0].start, resourceId: day.slots[0].resourceId };
}

async function book(core, more) {
  const slot = (more && more.slot) || await freeTime(core);
  return core.book.start(Object.assign({ lines: [{ id: "cut" }], slot, client: person(), agreed: true, idem: core.idem() }, more, { slot }));
}

/* ---------- before anything is loaded ---------- */

test("Core.init is enough for prices, times and totals: nothing else is fetched", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const core = page.core;
  assert.equal(core.mode, "demo");
  assert.equal(core.shop.name, "Test Barbers");
  assert.equal(core.money(4500), "$45");
  assert.equal(core.moneyExact(4500), "$45.00");
  assert.equal(core.time.now(), TUESDAY);
  assert.equal(core.time.today(), "2027-01-05");
  assert.equal(core.time.label(TUESDAY, "full"), "Tue, Jan 5 at 9:00\u00a0AM");
  assert.equal(core.time.toMs("2027-01-05", 540), TUESDAY);
  assert.equal(core.time.toMs("2027-01-05"), TUESDAY - 9 * HOUR);
  assert.deepEqual(plain(core.time.parts(TUESDAY)), { date: "2027-01-05", minutes: 540, dow: 2, y: 2027, m: 1, d: 5, hh: 9, mm: 0 });
  assert.equal(core.time.addDays("2027-01-31", 1), "2027-02-01");
  assert.equal(core.open().open, false);
  // 40.00 and a beard trim of 10.00, half of it now
  const quote = core.local.quote({ kind: "booking", lines: [{ id: "cut", options: ["beard"] }] });
  assert.equal(quote.ok, true);
  assert.equal(quote.totalCents, 5000);
  assert.equal(quote.dueNowCents, 2500);
  assert.equal(quote.partial, undefined);
  await settle();
  assert.deepEqual(page.asked, []);
  assert.deepEqual(page.logged, []);
});

test("Core is the only new global of core.js, and the core itself can not be changed", () => {
  const page = openPage(browser(), null);
  const names = Object.keys(page.window).filter((name) => name.startsWith("Core"));
  assert.deepEqual(names.sort(), ["Core", "CoreEngine"]);
  const mine = openPage(browser(), barber());
  for (const change of [() => { mine.core.mode = "live"; }, () => { mine.core.shop.services[0].priceCents = 1; }, () => { mine.core.account.me = null; }]) {
    try { change(); } catch (err) { /* strict code hears about it, the rest is ignored */ }
  }
  assert.equal(mine.core.mode, "demo");
  assert.equal(mine.core.shop.services[0].priceCents, 4000);
  assert.equal(typeof mine.core.account.me, "function");
});

test("shop.js stays the site's own: not frozen, not changed", () => {
  const page = openPage(browser(), barber());
  assert.deepEqual(plain(page.window.SHOP), plain(barber()));
  page.window.SHOP.services[0].priceCents = 1;
  assert.equal(page.window.SHOP.services[0].priceCents, 1);
  assert.equal(page.core.shop.services[0].priceCents, 4000);
});

test("two scripts that ask with the same shop get the same core", () => {
  const page = openPage(browser(), barber());
  assert.equal(page.Core.init(page.window.SHOP), page.core);
});

test("a mistake in shop.js is said in one readable line", () => {
  const page = openPage(browser(), null);
  const init = (change) => () => {
    const shop = Object.assign(barber(), change);
    page.Core.init(shop);
  };
  assert.throws(() => page.Core.init(undefined), /there is no shop/);
  assert.throws(init({ resources: [], services: [{ id: "cut", name: "Cut", minutes: 30, priceCents: 40.5 }] }), /shop\.js: services\[0\]\.priceCents/);
  assert.throws(init({ demo: false }), /set demo: true, or preview: true, or fill in live/);
  assert.throws(init({ preview: true, live: { api: "https://api.example/api", stripeKey: "pk_test_stub" } }), /preview and live can not both be set/);
  assert.throws(init({ sample: { hours: {} } }), /sample is only for a shop with preview: true/);
  assert.throws(init({ preview: true, sample: ["hours"] }), /sample must be an object/);
});

test("a preview may stand in for hours and terms, never for prices or people", () => {
  const shop = Object.assign(barber(), { demo: false, preview: true, hours: null, policy: null, sample: { hours: { 2: ["10:00", "18:00"] }, policy: { type: "card" }, booking: { slotMinutes: 60 } } });
  const { core } = openPage(browser(), shop, { at: TUESDAY });
  assert.deepEqual(plain(core.sample), ["hours", "policy"], "booking was given by the shop, so its stand-in is not used");
  assert.deepEqual(plain(core.shop.hours[2]), [[600, 1080]]);
  assert.equal(core.shop.policy.type, "card");
  assert.equal(core.shop.booking.slotMinutes, 15);
  assert.deepEqual(plain(openPage(browser(), barber()).core.sample), []);
  const page = openPage(browser(), null);
  for (const sample of [{ services: [] }, { reviewUrl: "https://example.com" }, { name: "X" }]) {
    assert.throws(() => page.Core.init(Object.assign(barber(), { preview: true, sample })), /never stand-ins/, JSON.stringify(sample));
  }
  const tables = Object.assign(restaurant(), { demo: false, preview: true, resources: null, sample: { resources: restaurant().resources } });
  assert.deepEqual(plain(page.Core.init(tables).sample), ["resources"]);
});

test("a total while choosing leaves out what only the server knows, and says so", () => {
  const { core } = openPage(browser(), barber(), { at: TUESDAY });
  const base = { kind: "booking", lines: [{ id: "cut" }] };
  assert.equal(core.local.quote(Object.assign({ giftCode: "ABCD-ABCD-ABCD-ABCD" }, base)).totalCents, 4000);
  assert.equal(core.local.quote(Object.assign({ giftCode: "ABCD-ABCD-ABCD-ABCD" }, base)).partial, true);
  const first = core.local.quote(Object.assign({ code: "FIRST10" }, base));
  assert.equal(first.discountCents, 400, "a demo's codes are in shop.js");
  assert.equal(first.partial, undefined);
  assert.equal(core.local.quote({ kind: "booking", lines: [{ id: "nothing" }] }).ok, false);
});

/* ---------- small things on the device ---------- */

test("remember and recall keep small things, and contact details only when the customer said so", () => {
  const shared = browser();
  const { core } = openPage(shared, barber());
  assert.equal(core.recall("last"), null);
  assert.equal(core.remember("last", { lines: [{ id: "cut", qty: 1 }], at: TUESDAY, date: "2027-01-05" }), true);
  assert.deepEqual(plain(openPage(shared, barber()).core.recall("last").lines), [{ id: "cut", qty: 1 }]);
  for (const [name, value] of [["who", { email: "pat@example.com" }], ["who", "pat@example.com"], ["note", "write me at pat@example.com please"],
    ["phone", "none"], ["who", ["(555) 010-1001"]], ["who", { deep: [{ phone: "1" }] }], ["who", { Address: { line1: "1 Sample Street" } }]]) {
    assert.equal(core.remember(name, value), false, JSON.stringify(value));
    assert.equal(core.recall(name), null);
  }
  assert.equal(core.remember("who", person(), { personal: true }), true);
  assert.equal(core.recall("who").email, "pat@example.com");
  assert.equal(core.remember("last", null), true);
  assert.equal(core.recall("last"), null);
  assert.equal(core.remember("menu", "x".repeat(9000)), false);
  assert.equal(core.remember("__proto__", "odd"), true);
  assert.equal(core.recall("__proto__"), "odd");
  assert.equal(core.recall("toString"), null);
  core.forget();
  assert.equal(core.recall("who"), null);
  assert.deepEqual(Array.from(shared.local.keys()), []);
});

test("forget drops the value it is given, and everything only when it is asked without a name", () => {
  const { core } = openPage(browser(), barber());
  for (const name of ["again", "lastOrder", "size"]) core.remember(name, name + " kept");
  core.forget("again");
  assert.deepEqual([core.recall("again"), core.recall("lastOrder"), core.recall("size")], [null, "lastOrder kept", "size kept"]);
  core.forget("never kept");
  core.forget(undefined); // a name that turned out to be missing is not "everything"
  core.forget(null);
  assert.equal(core.recall("lastOrder"), "lastOrder kept");
  core.forget();
  assert.deepEqual([core.recall("lastOrder"), core.recall("size")], [null, null]);
});

test("in a window where storage throws, everything still works until the page is closed", () => {
  const { core } = openPage(browser(), barber(), { noStorage: true });
  assert.equal(core.remember("size", "suv"), true);
  assert.equal(core.recall("size"), "suv");
  assert.equal(core.account.signedIn(), false);
  core.forget();
  assert.equal(core.recall("size"), null);
});

test("idempotency keys are uuids, also on a page without https", () => {
  const page = openPage(browser(), barber());
  const shape = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  assert.match(page.core.idem(), shape);
  page.window.crypto = { getRandomValues: (list) => globalThis.crypto.getRandomValues(list) };
  const keys = new Set(Array.from({ length: 200 }, () => page.core.idem()));
  assert.equal(keys.size, 200);
  keys.forEach((key) => assert.match(key, shape));
});

/* ---------- link tokens ---------- */

const TOKEN = "a".repeat(43);
const OTHER = "b".repeat(43);

test("a link token leaves the address bar at once and survives a reload of this page only", () => {
  const shared = browser();
  const page = openPage(shared, barber(), { path: "account.html", search: "?x=1", hash: "#m=" + TOKEN });
  assert.equal(page.core.token("m"), TOKEN);
  assert.equal(page.address(), "/site/account.html?x=1");
  assert.deepEqual(page.historyState, { kept: 1 }, "the page's own history state is kept");
  assert.equal(page.core.token("m"), TOKEN, "asked again");
  assert.equal(page.core.token("manage"), TOKEN, "by its other name");
  assert.equal(page.core.token("in"), null);
  assert.ok(!Array.from(shared.local.values()).join().includes(TOKEN), "never in localStorage");
  const reloaded = openPage(shared, barber(), { path: "account.html", sessionStorage: page.session });
  assert.equal(reloaded.core.token("m"), TOKEN);
  const elsewhere = openPage(shared, barber(), { path: "order.html", sessionStorage: page.session });
  assert.equal(elsewhere.core.token("m"), null);
  assert.equal(openPage(shared, barber(), { path: "account.html" }).core.token("m"), null, "another tab knows nothing");
});

test("a second link opened in the same tab takes over, and what is not a token stays or is dropped", () => {
  const page = openPage(browser(), barber(), { hash: "#m=" + TOKEN + "&prices" });
  assert.equal(page.core.token("m"), TOKEN);
  assert.equal(page.address(), "/site/index.html#prices");
  page.go("#m=" + OTHER);
  assert.equal(page.core.token("m"), OTHER);
  for (const bad of ["<img src=x>", "short", "a".repeat(300), "%3Cscript%3E" + "a".repeat(30)]) {
    const odd = openPage(browser(), barber(), { hash: "#o=" + bad });
    assert.equal(odd.core.token("o"), null, bad);
    assert.equal(odd.address(), "/site/index.html");
  }
  const anchor = openPage(browser(), barber(), { hash: "#menu" });
  assert.equal(anchor.core.token("m"), null);
  assert.equal(anchor.address(), "/site/index.html#menu");
  assert.throws(() => anchor.core.token("x"), /no link called x/);
});

test("a token works without storage too", () => {
  const page = openPage(browser(), barber(), { noStorage: true, hash: "#p=" + TOKEN });
  assert.equal(page.core.token("p"), TOKEN);
  assert.equal(page.core.token("pay"), TOKEN);
  assert.equal(page.address(), "/site/index.html");
});

/* ---------- a calendar file ---------- */

function unfold(url) {
  const text = decodeURIComponent(url.slice("data:text/calendar;charset=utf-8,".length));
  text.split("\r\n").forEach((line) => assert.ok(Buffer.byteLength(line) <= 75, "a line of at most 75 bytes: " + line));
  assert.ok(text.endsWith("END:VCALENDAR\r\n"));
  assert.ok(!/[^\r]\n/.test(text), "every line ends with CR LF");
  return text.replace(/\r\n /g, "").trim().split("\r\n");
}

test("the calendar file is in UTC, escaped, folded, and has the same UID after a move", () => {
  const page = openPage(browser(), Object.assign(barber(), { name: "Pepe's; Cuts, & Más \\ Co" }), { at: TUESDAY });
  const core = page.core;
  const booking = {
    ref: "TB-4F7K", status: "confirmed", mode: "appointment", start: TUESDAY + 25 * HOUR, end: TUESDAY + 26 * HOUR, resourceName: "Ana",
    lines: [{ name: "Skin fade with a very long name, and a line\nbreak ñandú ñandú ñandú ñandú ñandú", qty: 1 }, { name: "Wash", qty: 2 }], address: null
  };
  const url = core.ics(booking);
  assert.ok(url.startsWith("data:text/calendar;charset=utf-8,BEGIN%3AVCALENDAR"));
  const lines = unfold(url);
  assert.ok(lines.includes("DTSTART:20270106T180000Z"), "10 AM in Los Angeles");
  assert.ok(lines.includes("DTEND:20270106T190000Z"));
  assert.ok(lines.includes("DTSTAMP:20270105T170000Z"));
  assert.ok(lines.includes("UID:TB-4F7K@test-barber"));
  assert.ok(lines.includes("SUMMARY:Pepe's\\; Cuts\\, & Más \\\\ Co"));
  assert.ok(lines.includes("DESCRIPTION:Skin fade with a very long name\\, and a line\\nbreak ñandú ñandú ñandú ñandú ñandú\\, 2 x Wash\\nWith: Ana\\nBooking TB-4F7K\\n(555) 010-0100"));
  assert.ok(lines.includes("LOCATION:1 Sample Street\\, Torrance\\, CA 90501"));
  assert.ok(lines.includes("STATUS:CONFIRMED"));
  const sequence = (list) => Number(list.find((line) => line.startsWith("SEQUENCE:")).slice(9));
  page.clock.now += 2 * MINUTE;
  const moved = unfold(core.ics(Object.assign({}, booking, { start: booking.start + HOUR, end: booking.end + HOUR })));
  assert.ok(moved.includes("UID:TB-4F7K@test-barber"));
  assert.ok(sequence(moved) > sequence(lines) && sequence(moved) < 2 ** 31, "a calendar takes the later one");
  assert.ok(unfold(core.ics(Object.assign({}, booking, { status: "cancelled" }))).includes("STATUS:CANCELLED"));
  assert.throws(() => core.ics(null), /needs a booking/);
});

test("an order in the calendar: its number, a quarter of an hour, and its own entry each day", () => {
  const { core } = openPage(browser(), restaurant(), { at: TUESDAY });
  const at = when("2027-01-05 12:50", "America/Los_Angeles");
  const order = { number: 41, status: "received", pickupAt: at, readyAt: null, lines: [{ qty: 2, name: "Taco" }, { qty: 1, name: "Concha" }] };
  const lines = unfold(core.ics(order));
  assert.ok(lines.includes("DTSTART:20270105T205000Z"));
  assert.ok(lines.includes("DTEND:20270105T210500Z"));
  const about = lines.find((line) => line.startsWith("DESCRIPTION:"));
  assert.ok(about.includes("2 x Taco\\, Concha") && about.includes("Order 41") && !about.includes("Booking"), about);
  const uid = (one) => unfold(core.ics(one)).find((line) => line.startsWith("UID:"));
  assert.equal(uid(Object.assign({}, order, { readyAt: at + 5 * MINUTE })), uid(order), "the same order a little later is the same entry");
  assert.notEqual(uid(Object.assign({}, order, { pickupAt: at + 24 * HOUR })), uid(order), "numbers start again every day");
  assert.ok(unfold(core.ics(Object.assign({}, order, { status: "cancelled" }))).includes("STATUS:CANCELLED"));
  assert.throws(() => core.ics(Object.assign({}, order, { number: null })), /needs a booking or an order/);
});

test("a whole day of catering is a date, and the customer's own address wins", () => {
  const { core } = openPage(browser(), restaurant(), { at: TUESDAY });
  const start = core.time.toMs("2027-03-14"); // the day the clocks change
  const lines = unfold(core.ics({ ref: "TK-1", mode: "day", start, end: core.time.toMs("2027-03-15"), lines: [{ name: "Catering", qty: 40 }], address: { line1: "9 Oak Lane", city: "Tustin" } }));
  assert.ok(lines.includes("DTSTART;VALUE=DATE:20270314"));
  assert.ok(lines.includes("DTEND;VALUE=DATE:20270315"));
  assert.ok(lines.includes("LOCATION:9 Oak Lane\\, Tustin"));
});

test("a day booking with an hour is that hour, in the shop's zone or anywhere", () => {
  const { core } = openPage(browser(), restaurant(), { at: TUESDAY });
  const start = when("2027-03-12 10:30", "America/Los_Angeles");
  const lines = unfold(core.ics({ ref: "TK-2", mode: "day", start, end: start + 30 * MINUTE, lines: [{ name: "Box", qty: 1 }] }));
  assert.ok(lines.includes("DTSTART:20270312T183000Z"), lines.join("\n"));
  assert.ok(lines.includes("DTEND:20270312T190000Z"));
});

test("the page may hand in the title and the note of a calendar entry", () => {
  const { core } = openPage(browser(), restaurant(), { at: TUESDAY });
  const order = { number: 15, status: "received", pickupAt: TUESDAY + HOUR, readyAt: null, lines: [{ qty: 2, name: "Taco" }] };
  const usual = unfold(core.ics(order));
  const own = unfold(core.ics(order, { title: "Recoger: Tacos, 2", note: "2 x Taco\nPedido 15" }));
  assert.ok(own.includes("SUMMARY:Recoger: Tacos\\, 2"), own.join("\n"));
  assert.ok(own.includes("DESCRIPTION:2 x Taco\\nPedido 15"));
  assert.ok(!own.join("\n").includes("Order 15"));
  assert.equal(own.find((line) => line.startsWith("UID:")), usual.find((line) => line.startsWith("UID:")), "it is still the same entry");
  assert.deepEqual(unfold(core.ics(order, { title: "", note: null })), usual, "nothing given is nothing changed");
});

test("the hour and its AM stay on one line on a page, and in a calendar file they are plain", () => {
  const { core } = openPage(browser(), barber(), { at: TUESDAY });
  assert.equal(core.time.label(TUESDAY, "full"), "Tue, Jan 5 at 9:00\u00a0AM");
  assert.equal(core.time.label(TUESDAY + 6 * HOUR, "time"), "3:00\u00a0PM");
  assert.equal(core.time.label(TUESDAY, "day").includes("\u00a0"), false);
  const booking = { ref: "TB-1", status: "confirmed", mode: "appointment", start: TUESDAY, end: TUESDAY + HOUR, lines: [{ name: "Cut", qty: 1 }] };
  assert.ok(!decodeURIComponent(core.ics(booking)).includes("\u00a0"));
});

/* ---------- what a visitor may be told ---------- */

test("core.sentence: every code of the contract has plain words, and a code word is never one", () => {
  const { core } = openPage(browser(), barber(), { at: TUESDAY });
  const contract = fs.readFileSync(path.join(CORE, "API.md"), "utf8");
  const codes = contract.split("\n").find((line) => line.startsWith("`bad_request` `not_found`")).match(/[a-z_]+/g);
  assert.equal(codes.length, 25, codes.join(" "));
  const isSentence = (text) => /^[A-Z].* .*\.$/.test(text) && !/_/.test(text);
  for (const code of codes) {
    for (const error of [{ code }, { code, message: code }, { code, message: "(core) " + code }, { code, message: "" }, { code, message: null }]) {
      assert.ok(isSentence(core.sentence(error)), code + ": " + core.sentence(error));
    }
  }
  assert.match(core.sentence({ code: "sold_out" }), /sold out/);
  assert.equal(core.sentence({ code: "sold_out", message: "The concha is sold out today." }), "The concha is sold out today.");
  const server = core.sentence({ code: "server" });
  const odd = new Error("store: not enough left.");
  odd.code = "sold_out";
  assert.match(core.sentence(odd), /^That is sold out/, "a thrown error speaks through its code, not in its own words");
  for (const thing of [undefined, null, "sold_out", 7, {}, { code: "nobody_knows" }, { message: { a: 1 } }, new TypeError("x is not a function"), { code: "constructor" }]) {
    assert.equal(core.sentence(thing), server);
  }
  assert.equal(core.sentence("Please pick another day."), "Please pick another day.");
  assert.match(core.sentence({ ok: false, error: { code: "closed" } }), /closed/i, "a whole answer will do too");
});

/* ---------- events ---------- */

test("events: only known names, a handler that throws does not stop the next, off() is off", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  assert.throws(() => page.core.on("bookings", () => {}), /no event called bookings/);
  assert.throws(() => page.core.on("booking"), /needs a function/);
  const heard = [];
  const fn = () => heard.push("twice");
  page.core.on("account", () => { throw new Error("a broken handler"); });
  const off = page.core.on("account", fn);
  page.core.on("account", fn);
  page.core.on("account", () => heard.push("last"));
  ok(await page.core.staff.pin({ pin: "2468" }));
  assert.deepEqual(heard, ["twice", "twice", "last"]);
  assert.equal(page.logged.length, 1, "the broken one is in the console");
  off();
  off();
  heard.length = 0;
  ok(await page.core.staff.out());
  assert.deepEqual(heard, ["twice", "last"], "only the one that was taken off is gone");
});

/* ---------- loading ---------- */

test("ready() loads the demo in order, once, however often it is asked", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const answers = await Promise.all([page.core.ready(), page.core.ready(), page.core.catalog(), page.core.days({ lines: [{ id: "cut" }], count: 3 })]);
  answers.forEach(ok);
  await page.core.ready();
  assert.deepEqual(page.names(), DEMO_FILES);
  assert.ok(page.asked.every((url) => url.startsWith("https://shop.example/core/")));
  assert.deepEqual(page.logged, []);
});

/* What a first screen asks, of every kind of shop. With the rest of the demo held back for good, each of these
   has to answer from FIRST_FILES alone. */
async function firstReads(page, shop) {
  const core = page.core;
  const asked = [core.catalog(), core.line()];
  const service = (shop.services || [])[0];
  if (service) {
    const lines = [{ id: service.id }];
    asked.push(core.slots({ lines, date: "2027-01-06" }), core.days({ lines, count: 14 }), core.next({ lines, count: 3 }));
  }
  const item = (shop.items || [])[0];
  if (item) asked.push(core.pickup({ lines: [{ id: item.id, qty: 1 }] }));
  return Promise.all(asked);
}

test("the first screen answers from the first files, before paying, accounts and the desk have come", async () => {
  for (const make of [barber, shops.carcare, restaurant, shops.spa]) {
    const shop = make();
    const page = openPage(browser(), shop, { at: TUESDAY, fail: REST_FILES });
    ok(await page.core.ready());
    (await firstReads(page, shop)).forEach((answer) => assert.notEqual(answer.ok === false && answer.error.code, "server", shop.id + ": " + JSON.stringify(answer.error)));
    assert.deepEqual(page.names().slice(0, FIRST_FILES.length), FIRST_FILES, "nothing else was fetched before them");
    assert.deepEqual(page.logged.map(String), [], shop.id);
  }
});

test("everything but the first screen's reads waits for the rest, and says so when it does not come", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, fail: REST_FILES });
  ok(await page.core.ready());
  const slot = await freeTime(page.core);
  const refused = await book(page.core, { slot });
  assert.equal(refused.ok, false);
  assert.equal(refused.error.code, "server");
  assert.match(refused.error.message, /did not load/);
  assert.deepEqual(page.logged.map(String), [], "a file that did not come is no fault of the code");
  await settle();
  page.fail.clear();
  const before = page.asked.length;
  const made = ok(await book(page.core, { slot }));
  assert.ok(made.payment, "the same press works once the file is there");
  assert.ok(page.names().slice(before).includes("ops-pay.js"));
  assert.ok(!page.names().slice(before).includes("ops-book.js"), "what is there already is not loaded again");
});

test("a first read that reaches into the rest is asked again with all of it, and nobody hears of the first try", async () => {
  const early = fs.readFileSync(path.join(CORE, "ops-book.js"), "utf8").replace("async function slotsFor(ctx, args) {", "async function slotsFor(ctx, args) {\n    await Ops.pay.forSubject(ctx.store, { booking_id: \"none\" });");
  assert.ok(early.includes("Ops.pay.forSubject(ctx.store, { booking_id: \"none\" })"), "the stand-in is in place");
  const page = openPage(browser(), barber(), { at: TUESDAY, files: { "ops-book.js": early } });
  const day = ok(await page.core.slots({ lines: [{ id: "cut" }], date: "2027-01-06" }));
  assert.ok(day.slots.length);
  assert.deepEqual(page.logged.map(String), []);
});

test("prices the owner changed are laid over shop.js before the first screen's reads answer", async () => {
  const shared = browser();
  const desk = openPage(shared, barber(), { at: TUESDAY });
  ok(await desk.core.staff.pin({ pin: "2468" }));
  ok(await desk.core.admin.catalog.save({ set: { "services.cut.priceCents": 5100 } }));
  const page = openPage(shared, barber(), { at: TUESDAY + MINUTE });
  const catalog = ok(await page.core.catalog());
  assert.equal(catalog.shop.services.find((one) => one.id === "cut").priceCents, 5100);
  assert.equal(page.core.shop.services.find((one) => one.id === "cut").priceCents, 5100);
});

test("data-core says where the core is when it does not lie next to core.js", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, coreAttribute: "../elsewhere" });
  ok(await page.core.ready());
  assert.ok(page.asked.every((url) => url.startsWith("https://shop.example/elsewhere/")), page.asked[0]);
});

test("a script that does not load: one plain sentence, no throw from the methods, and the next try works", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, fail: ["ops-book.js"] });
  await assert.rejects(page.core.ready(), (err) => {
    assert.equal(err.message, "Part of this page did not load. Please check your connection and reload the page.");
    return true;
  });
  const refused = await page.core.slots({ lines: [{ id: "cut" }], date: "2027-01-06" });
  assert.equal(refused.ok, false);
  assert.equal(refused.error.code, "server");
  assert.match(refused.error.message, /did not load/);
  await settle();
  page.fail.clear();
  page.logged.length = 0;
  const before = page.asked.length;
  ok(await page.core.slots({ lines: [{ id: "cut" }], date: "2027-01-06" }));
  assert.ok(page.names().slice(before).includes("ops-book.js"));
  assert.ok(!page.names().slice(before).includes("ops.js"), "what is there already is not loaded again");
  assert.deepEqual(page.logged, []);
});

test("without a secure address the page is told why, not left waiting", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  page.window.crypto = { getRandomValues: (list) => globalThis.crypto.getRandomValues(list) };
  await assert.rejects(page.core.ready(), /needs a secure address/);
});

/* ---------- the demo's data ---------- */

async function rowsOf(shared, shop) {
  const text = shared.local.get("core:" + shop.id + ":v2");
  return text ? JSON.parse(text).tables : {};
}

test("the sample activity is made once, kept over a reload, and made again after a day or a new shop.js", async () => {
  const shared = browser();
  const first = openPage(shared, barber(), { at: TUESDAY });
  ok(await first.core.ready());
  await settle();
  const booked = ok(await book(first.core, { client: person({ email: "kept@example.com" }) }));
  const has = async () => JSON.stringify(await rowsOf(shared, barber())).includes("kept@example.com");
  await until(has);
  assert.ok(await has());
  const reload = async (at, shop) => {
    shared.pages = [];
    const page = openPage(shared, shop || barber(), { at });
    ok(await page.core.ready());
    await settle();
    return page;
  };
  const second = await reload(TUESDAY + 23 * HOUR);
  assert.ok(await has(), "within a day it is all still there");
  assert.equal((await second.core.manage.get(booked.token)).ok, true, "and the link key was kept, so links still work");
  await reload(TUESDAY + 25 * HOUR);
  assert.ok(!(await has()), "older than a day: from the start");
  const third = (await reload(TUESDAY + 25 * HOUR)).core;
  ok(await book(third, { client: person({ email: "kept@example.com" }), slot: await freeTime(third, null, "2027-01-08") }));
  await until(has);
  assert.ok(await has());
  const edited = barber();
  edited.services[0].priceCents = 4100;
  await reload(TUESDAY + 26 * HOUR, edited);
  assert.ok(!(await has()), "shop.js was edited: from the start");
});

/* ---------- the clock of a demo ---------- */

const hourOf = (core) => { const at = core.time.parts(core.time.now()); return at.date + " " + String(at.hh).padStart(2, "0") + ":" + String(at.mm).padStart(2, "0"); };

test("a demo without its sample activity still answers: when making it fails, and with a seed.js that only fills", async () => {
  const broken = "globalThis.CoreSeed = { fill: async function () { throw new Error('no sample activity'); } };";
  const plain = "globalThis.CoreSeed = { fill: async function () { return { filled: false, made: {} }; } };";
  for (const text of [broken, plain]) {
    const shared = browser();
    const page = openPage(shared, barber(), { at: TUESDAY, files: { "seed.js": text } });
    ok(await page.core.ready());
    ok(await book(page.core));
    assert.equal(page.logged.length, text === broken ? 1 : 0);
    assert.equal((await rowsOf(shared, barber())).bookings.length, 1);
  }
});

test("demoTime opens a demo at that hour, every page agrees, and the clock goes on from there", async () => {
  const shared = browser();
  const late = when("2027-01-05 23:10", "America/Los_Angeles"); // a Tuesday, long closed
  const site = openPage(shared, barber(), { at: late, search: "?demoTime=11:20" });
  assert.equal(hourOf(site.core), "2027-01-05 11:20");
  assert.equal(site.core.open().open, true);
  ok(await site.core.ready());
  const booking = ok(await book(site.core)).booking;
  site.clock.now = late + 3 * 60000;
  assert.equal(hourOf(site.core), "2027-01-05 11:23");
  // The next page, with the time in its address or without: no jump back, and the visit is still there.
  for (const search of ["", "?demoTime=11:20"]) {
    const next = openPage(shared, barber(), { at: late + 5 * 60000, search, path: "account.html" });
    assert.equal(hourOf(next.core), "2027-01-05 11:25");
    ok(await next.core.ready());
    ok(await next.core.staff.pin({ pin: next.core.shop.demoPin }));
    const found = ok(await next.core.admin("calendar", { from: "2027-01-06", to: "2027-01-06" })).bookings.filter((one) => one.ref === booking.ref);
    assert.equal(found.length, 1);
    assert.deepEqual(next.logged, []);
  }
});

test("demoTime takes the next day the shop is open at that hour, or a day of its own", () => {
  const sunday = when("2027-01-10 20:00", "America/Los_Angeles");
  const open = openPage(browser(), barber(), { at: sunday, search: "?demoTime=11:20" }).core;
  assert.equal(open.open().open, true);
  assert.notEqual(open.time.today(), "2027-01-10");
  assert.equal(hourOf(openPage(browser(), barber(), { at: sunday, search: "?demoTime=03:15" }).core), "2027-01-10 03:15", "never open then: today");
  assert.equal(hourOf(openPage(browser(), barber(), { at: sunday, search: "?demoTime=2027-02-02T14:14" }).core), "2027-02-02 14:14");
  for (const text of ["25:00", "9:5", "2027-02-30T10:00", "<b>", "", "11:20:00"]) {
    const core = openPage(browser(), barber(), { at: sunday, search: "?demoTime=" + encodeURIComponent(text) }).core;
    assert.equal(core.time.now(), sunday, text);
  }
});

test("another demoTime starts the demo again, and so does going back to now", async () => {
  const shared = browser();
  const first = openPage(shared, barber(), { at: TUESDAY, search: "?demoTime=11:20" }).core;
  const booking = ok(await book(first)).booking;
  const isThere = async (core) => {
    ok(await core.staff.pin({ pin: core.shop.demoPin }));
    return ok(await core.admin("calendar", { from: "2027-01-05", to: "2027-01-08" })).bookings.some((one) => one.ref === booking.ref);
  };
  assert.equal(await isThere(openPage(shared, barber(), { at: TUESDAY + 1000 }).core), true);
  const other = openPage(shared, barber(), { at: TUESDAY + 2000, search: "?demoTime=15:00" }).core;
  assert.equal(hourOf(other), "2027-01-05 15:00");
  assert.equal(await isThere(other), false);
  const real = openPage(shared, barber(), { at: TUESDAY + 3000, search: "?demoTime=now" }).core;
  assert.equal(real.time.now(), TUESDAY + 3000);
  ok(await real.ready());
  assert.equal(openPage(shared, barber(), { at: TUESDAY + 4000 }).core.time.now(), TUESDAY + 4000);
});

test("after a day a demo is back at the real time, and a live site never looks at demoTime", async () => {
  const shared = browser();
  ok(await openPage(shared, barber(), { at: TUESDAY, search: "?demoTime=11:20" }).core.ready());
  const later = openPage(shared, barber(), { at: TUESDAY + 25 * HOUR }).core;
  assert.equal(later.time.now(), TUESDAY + 25 * HOUR);
  ok(await later.ready());
  const live = openPage(browser(), Object.assign(barber(), { demo: false, live: { api: "https://api.example/api", stripeKey: "pk_test_stub" }, privacyUrl: "https://shop.example/privacy" }), { at: TUESDAY, search: "?demoTime=11:20" }).core;
  assert.equal(live.mode, "live");
  assert.equal(live.time.now(), TUESDAY);
});

test("without storage a demo runs in memory and says so, also to a listener that comes late", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, noStorage: true });
  const early = [];
  page.core.on("notice", (notice) => early.push(notice));
  ok(await page.core.ready());
  await until(() => early.length);
  await settle();
  assert.equal(early.length, 1);
  assert.match(early[0].message, /not keeping changes/);
  const late = [];
  page.core.on("notice", (notice) => late.push(notice.message));
  await until(() => late.length);
  assert.deepEqual(late, [early[0].message]);
  const booked = ok(await book(page.core));
  ok(await page.core.pay.mount(page.put(), booked.payment));
  assert.equal(ok(await page.core.pay.confirm()).booking.status, "confirmed");
});

/* ---------- a booking, from days to confirmation ---------- */

test("a booking: days, times, deposit, confirmation, its own page, and every event once", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const core = page.core;
  const heard = [];
  for (const name of ["catalog", "stock", "line", "booking", "order", "account", "notice"]) core.on(name, (what) => heard.push(what.name + (what.elsewhere ? " elsewhere" : "")));
  core.on("booking", () => { throw new Error("a broken handler"); });
  let after = 0;
  core.on("booking", () => { after += 1; });
  const days = ok(await core.days({ lines: [{ id: "cut" }], count: 7 }));
  assert.equal(days.days.length, 7);
  await settle();
  heard.length = 0;
  after = 0;
  page.logged.length = 0;
  const booked = ok(await book(core));
  assert.equal(booked.booking.status, "pending");
  assert.equal(booked.payment.demo, true);
  assert.equal(booked.payment.amountCents, 2000);
  await until(() => after);
  await settle();
  assert.equal(heard.filter((name) => name === "booking").length, 1, heard.join());
  assert.equal(after, 1, "the handler after a broken one runs");
  assert.match(String(page.logged[0]), /a broken handler/);

  const place = page.put();
  ok(await core.pay.mount(place, booked.payment));
  const done = ok(await core.pay.confirm());
  assert.equal(done.status, "succeeded");
  assert.equal(done.booking.status, "confirmed");
  const mine = ok(await core.manage.get(booked.token));
  assert.equal(mine.booking.ref, booked.booking.ref);
  assert.ok(unfold(core.ics(mine.booking)).some((line) => line.startsWith("UID:" + booked.booking.ref)));
  const cancelled = ok(await core.manage.cancel(booked.token));
  assert.equal(cancelled.booking.status, "cancelled");
});

test("the same idem again after a reload in the middle goes on with the same booking", async () => {
  const shared = browser();
  const first = openPage(shared, barber(), { at: TUESDAY });
  const args = { lines: [{ id: "cut" }], slot: await freeTime(first.core), client: person(), agreed: true, idem: first.core.idem() };
  const one = ok(await first.core.book.start(args));
  ok(await first.core.pay.mount(first.put(), one.payment));
  await settle();
  shared.pages = [];
  const second = openPage(shared, barber(), { at: TUESDAY + MINUTE });
  assert.equal(await second.core.pay.resume(), null);
  const two = ok(await second.core.book.start(args));
  assert.equal(two.booking.ref, one.booking.ref);
  assert.equal(two.payment.id, one.payment.id);
  ok(await second.core.pay.mount(second.put(), two.payment));
  assert.equal(ok(await second.core.pay.confirm()).booking.status, "confirmed");
});

test("a page that is closed in the middle: the sweep lets the time go", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  const start = booked.booking.start;
  const free = async () => ok(await page.core.slots({ lines: [{ id: "cut" }], date: "2027-01-06", resourceId: booked.booking.resourceId })).slots.some((slot) => slot.start === start);
  assert.equal(await free(), false);
  page.clock.now += 20 * MINUTE;
  page.tick(MINUTE);
  await until(free);
  assert.equal(await free(), true);
});

/* ---------- the payment step ---------- */

const STEP_NOTE = "Preview. This is not sent to the shop. Nothing is booked or charged. No card is asked for: on the live site, the card field from Stripe appears here.";

test("the preview step shows the rows and one note that says it all, and never a card field", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  const place = page.put();
  place.appendChild(page.window.document.createElement("p"));
  ok(await page.core.pay.mount(place, booked.payment, { text: { preview_title: "What would happen" } }));
  assert.equal(place.childNodes.length, 1, "it takes the place of what was there");
  assert.equal(place.all("legend")[0].textContent, "What would happen");
  assert.deepEqual(place.all("dd").map((node) => node.textContent), ["$20", "$20"]);
  assert.deepEqual(place.all("p").map((node) => node.textContent), [STEP_NOTE]);
  assert.ok(STEP_NOTE.startsWith(page.core.previewLine()), "it says what every other preview line says, and that no card is asked for");
  assert.equal(page.core.previewLine(), "Preview. This is not sent to the shop. Nothing is booked or charged.");
  assert.equal(place.all("input").length, 0);
  page.core.pay.unmount();
  assert.equal(place.childNodes.length, 0);
  page.core.pay.unmount();
  assert.equal((await page.core.pay.confirm()).error.code, "not_ready");
});

test("a site's own note stands alone, and an empty one does not take the note away", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  const place = page.put();
  ok(await page.core.pay.mount(place, booked.payment, { text: { preview_note: "This demo saves no card." } }));
  assert.deepEqual(place.all("p").map((node) => node.textContent), ["This demo saves no card."]);
  ok(await page.core.pay.mount(place, booked.payment, { text: { preview_note: " " } }));
  assert.deepEqual(place.all("p").map((node) => node.textContent), [STEP_NOTE]);
});

test("a card to be saved is not called saved before it is, and has no amount", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  const place = page.put();
  const setup = Object.assign({}, booked.payment, { mode: "setup", sentences: { now: "Nothing is charged now." }, summary: [{ label: "Card saved, nothing charged now", cents: 0 }, { label: "Due at the visit", cents: 4000 }] });
  ok(await page.core.pay.mount(place, setup));
  assert.deepEqual(place.all("dt").map((node) => node.textContent), ["Your card is kept on file. Nothing is charged now.", "Due at the visit"]);
  assert.deepEqual(place.all("dd").map((node) => node.textContent), ["$40"]);
  const now = "The last bill of your plan is still unpaid. Its $40 is charged to this card now.";
  ok(await page.core.pay.mount(place, Object.assign({}, setup, { sentences: { now } })));
  assert.equal(place.all("dt")[0].textContent, now, "money that is taken at once is not called nothing");
});

test("with ?outcomes a card can be declined, and the second try works", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, search: "?outcomes" });
  const booked = ok(await book(page.core));
  const place = page.put();
  ok(await page.core.pay.mount(place, booked.payment));
  const inputs = place.all("input");
  assert.deepEqual(inputs.map((node) => node.getAttribute("type") + " " + node.getAttribute("value")), ["radio ok", "radio declined", "radio needs_bank"]);
  const choose = (n) => { inputs.forEach((node, i) => { node.checked = i === n; }); inputs[n].dispatch("change"); };
  choose(1);
  const declined = await page.core.pay.confirm();
  assert.equal(declined.ok, false);
  assert.equal(declined.error.code, "payment_failed");
  assert.match(declined.error.message, /declined/);
  assert.equal(declined.error.final, false);
  choose(2);
  const bank = await page.core.pay.confirm();
  assert.equal(bank.error.code, "needs_action");
  assert.match(bank.error.message, /press the button again/, "the preview says how to go on");
  choose(1);
  assert.equal((await page.core.pay.confirm()).error.code, "payment_failed", "or something else goes wrong first");
  choose(0);
  const done = ok(await page.core.pay.confirm());
  assert.equal(done.booking.status, "confirmed");
  assert.deepEqual(plain(await page.core.pay.confirm()), plain(done), "a press after that changes nothing");
});

test("with ?outcomes the bank asks once, and the next press is its approval", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, search: "?outcomes" });
  const booked = ok(await book(page.core));
  const place = page.put();
  ok(await page.core.pay.mount(place, booked.payment, { text: { bank_asked: "Our words." } }));
  const bank = place.all("input")[2];
  bank.checked = true;
  bank.dispatch("change");
  assert.equal((await page.core.pay.confirm()).error.message, "Our words.");
  assert.equal(ok(await page.core.pay.confirm()).booking.status, "confirmed");
});

test("a card that keeps being declined ends the payment, and the page is told it is over", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, search: "?outcomes" });
  const booked = ok(await book(page.core));
  const place = page.put();
  ok(await page.core.pay.mount(place, booked.payment));
  const no = place.all("input")[1];
  no.checked = true;
  no.dispatch("change");
  let last = null;
  for (let i = 0; i < 3; i += 1) last = await page.core.pay.confirm();
  assert.equal(last.ok, false);
  assert.equal(last.error.final, true, JSON.stringify(last));
  assert.equal(await page.core.pay.confirm(), last);
});

test("two quick presses are one payment, and a second step has to wait for the first", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  ok(await page.core.pay.mount(page.put(), booked.payment));
  const first = page.core.pay.confirm();
  const second = page.core.pay.confirm();
  const other = await page.core.pay.mount(page.put(), booked.payment);
  assert.equal(other.error.code, "conflict");
  assert.equal(await first, await second);
  ok(await first);
});

test("one step at a time: mounting another takes the first away. Nothing to pay is an answer", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  const one = page.put();
  const two = page.put();
  ok(await page.core.pay.mount(one, booked.payment));
  ok(await page.core.pay.mount(two, booked.payment));
  assert.equal(one.childNodes.length, 0);
  assert.equal(two.childNodes.length, 1);
  assert.equal((await page.core.pay.mount(one, null)).error.code, "bad_request");
  await assert.rejects(page.core.pay.mount(null, booked.payment), /needs an element/);
});

/* ---------- people ---------- */

async function signIn(page, email) {
  const link = ok(await page.core.account.link(email));
  assert.equal(link.sent, true);
  assert.ok(link.demoLink, "a demo shows the link that would be mailed");
  const token = decodeURIComponent(link.demoLink.split("#in=")[1]);
  return ok(await page.core.account.open(token));
}

test("a sample client's page in a demo: signed in with one call, and shop.js may name who it is", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  const made = ok(await book(page.core));
  ok(await page.core.pay.mount(page.put(), made.payment));
  ok(await page.core.pay.confirm());
  const one = ok(await page.core.account.sample());
  assert.ok(one.client.name);
  assert.equal(page.core.account.signedIn(), true);
  const named = openPage(browser(), Object.assign(barber(), { sampleRegular: "nobody.yet@example.com" }), { at: TUESDAY });
  assert.equal((await named.core.account.sample()).error.code, "not_found", "the one shop.js names, or nobody");
});

test("a link to pay the rest, with a tip: made by the shop, paid by the customer, and once is enough", async () => {
  const shared = browser();
  const page = openPage(shared, barber(), { at: TUESDAY });
  const core = page.core;
  const made = ok(await book(core));
  ok(await core.pay.mount(page.put(), made.payment));
  ok(await core.pay.confirm());
  core.pay.unmount();
  page.clock.now = made.booking.start;
  ok(await core.staff.pin({ pin: "2468" }));
  const day = plain(ok(await core.admin.today({ date: "2027-01-06" })));
  const booking = Object.values(day).filter(Array.isArray).flat().find((one) => one.ref === made.booking.ref);
  const sent = ok(await core.admin.checkout.pay({ bookingId: booking.id, method: "link", idem: core.idem() }));
  assert.equal(sent.status, "link_sent");
  const token = sent.checkout.link.url.split("#p=")[1];
  const shown = ok(await core.pay.link(token));
  const step = ok(await core.pay.linkStart(token, 500));
  assert.equal(step.payment.amountCents, shown.payment.amountCents + 500);
  ok(await core.pay.mount(page.put(), step.payment));
  const paid = ok(await core.pay.confirm());
  assert.equal(paid.status, "succeeded");
  const after = plain(await core.pay.link(token));
  assert.deepEqual([after.ok, after.paid], [true, true]);
  // The same link opened again: there is nothing left to pay.
  const again = ok(await core.pay.linkStart(token));
  assert.equal(again.payment, null);
});

test("signing in, being signed in, signing out, and hearing it in another tab", async () => {
  const shared = browser();
  const page = openPage(shared, barber(), { at: TUESDAY });
  const other = openPage(shared, barber(), { at: TUESDAY });
  const booked = ok(await book(page.core));
  ok(await page.core.pay.mount(page.put(), booked.payment));
  ok(await page.core.pay.confirm());
  ok(await other.core.ready());
  const heard = [];
  page.core.on("account", () => heard.push("here"));
  await settle();
  heard.length = 0;
  let elsewhere = 0;
  other.core.on("account", (what) => { if (what.elsewhere) elsewhere += 1; });
  assert.equal(page.core.account.signedIn(), false);
  assert.equal((await page.core.account.me()).error.code, "sign_in");
  assert.equal(heard.length, 0, "a visitor who was never signed in is not news");
  await signIn(page, person().email);
  assert.equal(page.core.account.signedIn(), true);
  await until(() => heard.length && elsewhere);
  assert.ok(heard.length >= 1);
  assert.ok(elsewhere >= 1);
  assert.equal(other.core.account.signedIn(), true);
  const me = ok(await page.core.account.me());
  assert.equal(me.upcoming.length, 1);
  const again = ok(await page.core.account.again(me.upcoming[0].id || me.upcoming[0]));
  assert.ok(again.ok);
  ok(await page.core.account.save({ name: "Pat Q. Sample" }));
  assert.equal(ok(await page.core.account.out()).ok, true);
  assert.equal(page.core.account.signedIn(), false);
  assert.equal((await page.core.account.me()).error.code, "sign_in");
});

test("a used sign-in link is not tried again on a reload", async () => {
  const shared = browser();
  const start = openPage(shared, barber(), { at: TUESDAY });
  const booked = ok(await book(start.core));
  ok(await start.core.pay.mount(start.put(), booked.payment));
  ok(await start.core.pay.confirm());
  const link = ok(await start.core.account.link(person().email));
  const page = openPage(shared, barber(), { at: TUESDAY, path: "account.html", hash: "#in=" + link.demoLink.split("#in=")[1] });
  const token = page.core.token("in");
  ok(await page.core.account.open(token));
  assert.equal(page.core.token("in"), null);
  assert.equal(openPage(shared, barber(), { at: TUESDAY, path: "account.html", sessionStorage: page.session }).core.token("in"), null);
});

test("a session that has ended is cleared by the first call that finds out", async () => {
  const shared = browser();
  const page = openPage(shared, barber(), { at: TUESDAY });
  ok(await page.core.ready());
  shared.local.set("core:test-barber:session", JSON.stringify({ token: "x".repeat(43), expiresAt: null }));
  assert.equal(page.core.account.signedIn(), true);
  let heard = 0;
  page.core.on("account", () => { heard += 1; });
  ok(await page.core.days({ lines: [{ id: "cut" }], count: 2 }));
  assert.equal(page.core.account.signedIn(), false);
  await until(() => heard);
  await settle();
  assert.equal(heard, 1);
  shared.local.set("core:test-barber:session", JSON.stringify({ token: "x".repeat(43), expiresAt: TUESDAY - 1 }));
  assert.equal(page.core.account.signedIn(), false, "past its date it does not count");
  shared.local.set("core:test-barber:session", "{not json");
  assert.equal(page.core.account.signedIn(), false);
});

/* ---------- staff and the console ---------- */

test("staff sign in for this tab only, and both ways of naming an operation work", async () => {
  const shared = browser();
  const page = openPage(shared, barber(), { at: TUESDAY });
  assert.equal((await page.core.admin.today({ date: "2027-01-05" })).error.code, "sign_in");
  assert.equal((await page.core.staff.pin({ pin: "0000" })).ok, false);
  assert.equal(page.core.staff.signedIn(), false);
  ok(await page.core.staff.pin({ pin: "2468" }));
  assert.equal(page.core.staff.signedIn(), true);
  assert.ok(page.session.has("core:test-barber:staff"));
  assert.ok(!shared.local.has("core:test-barber:staff"));
  ok(await page.core.staff.me());
  ok(await page.core.admin.today({ date: "2027-01-05" }));
  ok(await page.core.admin("today", { date: "2027-01-05" }));
  const booked = ok(await book(page.core));
  const id = ok(await page.core.admin.calendar({ from: "2027-01-05", to: "2027-01-08" })).bookings.find((row) => row.ref === booked.booking.ref).id;
  assert.equal(ok(await page.core.admin.booking.get({ id })).booking.ref, booked.booking.ref);
  assert.equal(ok(await page.core.admin("booking.get", { id })).booking.ref, booked.booking.ref);
  assert.equal(await Promise.resolve(page.core.admin), page.core.admin, "it is not mistaken for a promise");
  assert.equal((await page.core.admin("nothing.here")).error.code, "not_found");
  assert.equal((await openPage(shared, barber(), { at: TUESDAY }).core.admin.today({ date: "2027-01-05" })).error.code, "sign_in");
  ok(await page.core.staff.out());
  assert.equal(page.core.staff.signedIn(), false);
  assert.equal((await page.core.admin.today({ date: "2027-01-05" })).error.code, "sign_in");
});

test("a price changed in the console shows on the site, here and in the other tab", async () => {
  const shared = browser();
  const site = openPage(shared, barber(), { at: TUESDAY });
  const console_ = openPage(shared, barber(), { at: TUESDAY });
  const painted = [];
  site.core.on("catalog", (what) => painted.push([site.core.shop.services[0].priceCents, what.elsewhere]));
  ok(await site.core.ready());
  ok(await console_.core.ready());
  await settle();
  assert.deepEqual(painted, [], "nothing changed yet");
  ok(await console_.core.staff.pin({ pin: "2468" }));
  let here = 0;
  console_.core.on("catalog", () => { here += 1; });
  ok(await console_.core.admin.catalog.save({ set: { "services.cut.priceCents": 4800 } }));
  await until(() => here && painted.length);
  await settle();
  assert.equal(here, 1);
  assert.deepEqual(painted, [[4800, true]]);
  assert.equal(site.core.local.quote({ kind: "booking", lines: [{ id: "cut" }] }).totalCents, 4800);
  assert.equal(ok(await site.core.quote({ kind: "booking", lines: [{ id: "cut" }] })).totalCents, 4800);
  assert.equal(ok(await site.core.catalog()).shop.services[0].priceCents, 4800);
  // A page opened later paints from shop.js first and is told right after.
  const later = openPage(shared, barber(), { at: TUESDAY });
  assert.equal(later.core.shop.services[0].priceCents, 4000);
  let told = 0;
  later.core.on("catalog", () => { told += 1; });
  ok(await later.core.ready());
  assert.equal(told, 1);
  assert.equal(later.core.shop.services[0].priceCents, 4800);
});

test("the owner starts the demo again: new sample activity, nothing of the old", async () => {
  const shared = browser();
  const page = openPage(shared, barber(), { at: TUESDAY });
  ok(await book(page.core, { client: person({ email: "gone@example.com" }) }));
  ok(await page.core.staff.pin({ pin: "2468" }));
  ok(await page.core.admin.demo.reset());
  const kept = async () => JSON.stringify(await rowsOf(shared, barber()));
  await until(async () => !(await kept()).includes("gone@example.com"));
  const text = await kept();
  assert.ok(!text.includes("gone@example.com"));
  ok(await page.core.days({ lines: [{ id: "cut" }], count: 2 }));
  ok(await page.core.staff.pin({ pin: "2468" }));
  const row = JSON.parse(shared.local.get("core:test-barber:v2"));
  assert.ok((row.tables.bookings || []).length > 0 || Object.keys(row.tables.bookings || {}).length > 0, "the sample activity is there again");
});

/* ---------- orders and the live line ---------- */

const TACO = [{ id: "taco", qty: 2, options: ["red"] }];
const NOON = when("2027-01-05 12:30", "America/Los_Angeles");

test("an order: stock is news, and watching it tells every step until it is picked up", async () => {
  const shared = browser();
  const page = openPage(shared, restaurant(), { at: NOON });
  const core = page.core;
  ok(await core.ready());
  ok(await core.staff.pin({ pin: "2468" }));
  ok(await core.admin.stock.set({ id: "concha", left: 12, soldOut: false }));
  ok(await core.staff.out());
  await settle();
  const stock = [];
  core.on("stock", () => stock.push(1));
  const placed = ok(await core.order.start({ lines: [{ id: "concha", qty: 2 }], pickup: "asap", client: person(), idem: core.idem() }));
  ok(await core.pay.mount(page.put(), placed.payment));
  const paid = ok(await core.pay.confirm());
  assert.equal(paid.order.status, "received");
  await until(() => stock.length);
  assert.ok(stock.length >= 1);
  const seen = [];
  const stop = core.order.watch(placed.token, (answer) => seen.push(answer.ok ? answer.order.status : answer.error.code));
  await until(() => seen.length);
  assert.deepEqual(seen, ["received"]);
  page.tick(20 * 1000);
  await settle();
  assert.deepEqual(seen, ["received"], "no news is not told");
  ok(await core.staff.pin({ pin: "2468" }));
  const groups = ok(await core.admin.orders({ date: "2027-01-05" }));
  const all = Object.values(plain(groups)).filter(Array.isArray).flat();
  const id = all.find((row) => row.number === paid.order.number).id;
  for (const status of ["making", "ready", "picked_up"]) {
    ok(await core.admin.order.status({ id, status }));
    await until(() => seen.includes(status));
  }
  assert.deepEqual(seen, ["received", "making", "ready", "picked_up"]);
  assert.equal(page.repeating.filter((one) => one.ms === 20 * 1000).length, 1, "an order that is over is not asked about any more");
  stop();
  const wrong = [];
  core.order.watch(TOKEN, (answer) => wrong.push(answer.error.code));
  await until(() => wrong.length);
  page.tick(20 * 1000);
  await settle();
  assert.deepEqual(wrong, ["not_found"]);
});

test("the live line is asked for every 20 seconds, only while someone listens and looks", async () => {
  const page = openPage(browser(), quiet(shops.carcare)(), { at: TUESDAY });
  ok(await page.core.ready());
  const line = ok(await page.core.line());
  assert.ok(Array.isArray(line.lanes));
  const heard = [];
  const off = page.core.on("line", () => heard.push(1));
  ok(await page.core.staff.pin({ pin: "2468" }));
  await settle();
  heard.length = 0;
  ok(await page.core.admin.queue.add({ lane: "walk", itemId: "wash-basic", label: "Blue wagon" }));
  await until(() => heard.length);
  await settle();
  assert.equal(heard.length, 1);
  const catalog = ok(await page.core.catalog());
  assert.ok(!JSON.stringify(catalog.line).includes("Blue wagon"), "labels are not public");
  off();
});

/* The line as the page knows it after every good answer. */
test("line_read says when the line was last answered, and line only when it changed", async () => {
  let cars = 1, away = false;
  const page = openLive((op) => {
    if (away) return "offline";
    const line = { lanes: [{ id: "paid", cars }], paused: false, reason: null, until: null };
    if (op === "queue.get") return Object.assign({ ok: true }, line);
    return op === "catalog.get" ? { ok: true, shop: plain(page.publicShop), stock: {}, line, pay: {} } : undefined;
  });
  const core = page.core, heard = [];
  const off = core.on("line_read", (what) => heard.push(["line_read", what.at]));
  const offLine = core.on("line", (what) => heard.push([what.name]));
  ok(await core.ready());
  assert.deepEqual(heard, [["line_read", TUESDAY]], "the catalog brings the line with it");
  assert.equal(ok(await core.catalog()).line.readAt, TUESDAY);

  offLine();
  page.clock.now += 20 * 1000;
  page.tick(20 * 1000);
  await until(() => heard.length > 1);
  assert.deepEqual(heard[1], ["line_read", TUESDAY + 20 * 1000], "asked for one who only listens to line_read, and the same line is an answer too");
  assert.equal(ok(await core.catalog()).line.readAt, TUESDAY + 20 * 1000);
  assert.deepEqual(Object.keys(plain(ok(await core.catalog()).line)).sort(), ["lanes", "paused", "readAt", "reason", "until"]);

  const again = core.on("line", (what) => heard.push([what.name]));
  page.clock.now += 1000;
  cars = 2;
  const line = ok(await core.line());
  assert.equal(line.readAt, TUESDAY + 21 * 1000);
  assert.deepEqual(heard.slice(2), [["line"], ["line_read", TUESDAY + 21 * 1000]]);

  away = true;
  page.clock.now += 20 * 1000;
  const failed = await core.line();
  assert.deepEqual([failed.ok, failed.readAt], [false, undefined]);
  assert.equal(heard.length, 4, "no answer is not an answer");
  assert.equal(ok(await core.catalog()).line.readAt, TUESDAY + 21 * 1000, "the page can still say how old it is");
  away = false;

  // A page that was away, or offline, does not wait for the next turn of the timer.
  page.show("hidden");
  const before = page.ops().length;
  page.tick(20 * 1000);
  await settle();
  assert.equal(page.ops().length, before, "nobody looks");
  page.show("visible");
  await until(() => heard.length > 4);
  assert.equal(heard.length, 5);
  page.listeners.online.forEach((fn) => fn({ type: "online" }));
  await until(() => heard.length > 5);
  assert.equal(heard.length, 6);

  off();
  again();
  const quietly = page.ops().length;
  page.tick(20 * 1000);
  page.show("visible");
  page.listeners.online.forEach((fn) => fn({ type: "online" }));
  await settle();
  assert.equal(page.ops().length, quietly, "nobody listens any more");
});

test("a handler of line_read that asks for the line does not set itself off", async () => {
  const page = openPage(browser(), restaurant(), { at: TUESDAY });
  ok(await page.core.ready());
  let heard = 0;
  page.core.on("line_read", async () => { heard += 1; ok(await page.core.line()); });
  ok(await page.core.line());
  await settle();
  assert.equal(heard, 1);
  ok(await page.core.line());
  await settle();
  assert.equal(heard, 2);
});

test("line_read is heard on a page that only ever asked for the line", async () => {
  const page = openPage(browser(), restaurant(), { at: TUESDAY });
  const heard = [];
  page.core.on("line_read", (what) => heard.push(what.at));
  page.core.on("line", () => heard.push("line"));
  ok(await page.core.line());
  assert.deepEqual(heard, [TUESDAY], "read for the first time, so nothing changed");
});

test("why the line is paused, and until when, reach the page here and in the other tab, and go when it is over", async () => {
  const shared = browser();
  const shop = Object.assign(restaurant(), { hours: { 2: ["08:00", "22:00"] } });
  const page = openPage(shared, shop, { at: TUESDAY }), core = page.core;
  ok(await core.ready());
  const other = openPage(shared, shop, { at: TUESDAY });
  ok(await other.core.ready());
  const heard = [];
  other.core.on("line", () => heard.push(1));
  ok(await core.staff.pin({ pin: "2468" }));
  ok(await core.admin.queue.pause({ on: true, reason: "The oven is down", minutes: 30 }));
  const until_ = TUESDAY + 30 * MINUTE;
  await until(() => heard.length);
  for (const line of [ok(await core.line()), ok(await other.core.catalog()).line]) assert.deepEqual([line.paused, line.reason, line.until], [true, "The oven is down", until_]);
  const refused = await core.pickup({ lines: [{ id: "concha", qty: 1 }] });
  assert.deepEqual([refused.error.code, refused.error.reason, refused.error.until], ["paused", "The oven is down", until_]);
  page.clock.now = until_;
  const line = ok(await core.line());
  assert.deepEqual([line.paused, line.reason, line.until], [false, null, null]);
});

/* ---------- a time handed back ---------- */

test("a slot goes back exactly as it was given: for a cut, a session, a table, days, catering, and by staff", async () => {
  const later = (days) => when("2027-01-05 00:00", "America/Los_Angeles") + days * 24 * HOUR;
  const dateOf = (core, days) => core.time.parts(later(days) + 12 * HOUR).date;
  const cases = [
    [barber, { lines: [{ id: "cut" }] }, 1, {}],
    [quiet(shops.spa), { lines: [{ id: "session" }] }, 1, {}],
    [restaurant, { lines: [{ id: "dinner" }], partySize: 2 }, 1, {}],
    [restaurant, { lines: [{ id: "catering", qty: 20 }] }, 7, { address: { line1: "1 Side Road", city: "Anaheim", postal: "92805" } }],
    [quiet(shops.carcare), { lines: [{ id: "paint" }] }, 6, { vehicle: { make: "Kia" } }]
  ];
  const pages = new Map();
  for (const [make, what, days, more] of cases) {
    if (!pages.has(make)) pages.set(make, openPage(browser(), make(), { at: TUESDAY }));
    const page = pages.get(make), core = page.core, name = what.lines[0].id;
    const day = ok(await core.slots(Object.assign({ date: dateOf(core, days) }, what)));
    const [one, two] = [day.slots[0], day.slots[day.slots.length - 1]];
    assert.ok(one && Object.keys(one).length > 2, name + " has slots, with more in them than an operation takes");
    const before = JSON.stringify(one);
    assert.equal(ok(await core.quote(Object.assign({ kind: "booking", slot: one }, what))).totalCents, core.local.quote(Object.assign({ kind: "booking", slot: one }, what)).totalCents, name);
    const made = ok(await core.book.start(Object.assign({ slot: one, client: person(), agreed: true, idem: core.idem() }, more, what)));
    assert.equal(JSON.stringify(one), before, "what the page holds is not touched");
    assert.equal(made.booking.start, one.start);
    if (made.payment) {
      ok(await core.pay.mount(page.put(), made.payment));
      ok(await core.pay.confirm());
    }
    const next = ok(await core.next(Object.assign({ count: 2, scan: 30 }, what))).slots;
    ok(await core.quote(Object.assign({ kind: "booking", slot: next[0] }, what)));
    if (two.start !== one.start && name !== "catering") {
      const moved = ok(await core.manage.move(made.token, two));
      assert.equal(moved.booking.start, two.start, name);
    }
    ok(await core.staff.pin({ pin: "2468" }));
    const open = ok(await core.admin.next(Object.assign({ count: 6, scan: 30 }, what))).slots;
    const typed = ok(await core.admin.booking.new(Object.assign({ slot: open[open.length - 2], client: { name: "Robin" }, pay: "none", idem: core.idem() }, more, what)));
    ok(await core.admin("booking.move", { id: typed.booking.id, slot: open[open.length - 1] }));
  }
});

test("a pickup time goes back as it was given, or as a number, and staff do the same", async () => {
  const shop = Object.assign(restaurant(), { hours: { 2: ["08:00", "22:00"] } });
  const { core } = openPage(browser(), shop, { at: TUESDAY });
  const lines = [{ id: "concha", qty: 1 }];
  const slots = ok(await core.pickup({ lines })).slots;
  const at = slots[4];
  assert.ok(Object.keys(at).length > 1);
  assert.equal(ok(await core.pickup({ lines, wanted: at })).readyAt, at.start);
  assert.equal(ok(await core.pickup({ lines, wanted: at.start })).readyAt, at.start);
  assert.equal(ok(await core.order.start({ lines, pickup: at, client: person(), idem: core.idem() })).order.pickupAt, at.start);
  ok(await core.staff.pin({ pin: "2468" }));
  assert.equal(ok(await core.admin.order.new({ lines, pickup: at, client: { name: "Robin" }, pay: "cash", idem: core.idem() })).order.pickupAt, at.start);
});

test("live: only what the operation takes is sent, and what is not a slot goes as it is", async () => {
  const page = openLive(), core = page.core;
  const slot = { date: "2027-01-06", start: 5, end: 6, resourceId: "ana", left: 1, label: "2:30 PM", kind: null, priceCents: 4000 };
  const last = () => page.sent[page.sent.length - 1].args;
  for (const ask of [() => core.quote({ slot }), () => core.book.start({ slot }), () => core.admin.booking.new({ slot })]) {
    await ask();
    assert.deepEqual(last(), { slot: { start: 5, resourceId: "ana" } });
  }
  await core.manage.move("t", slot);
  assert.deepEqual(last(), { token: "t", slot: { start: 5, resourceId: "ana" } });
  await core.book.start({ slot: { start: 5, end: 6 } });
  assert.deepEqual(last(), { slot: { start: 5 } }, "nothing is made up");
  await core.book.start({ slot: null });
  assert.deepEqual(last(), { slot: null });
  await core.order.start({ pickup: { start: 5, date: "2027-01-06", left: 3, label: "x" } });
  assert.deepEqual(last(), { pickup: 5 });
  await core.order.start({ pickup: "asap" });
  assert.deepEqual(last(), { pickup: "asap" });
  await core.order.start({ pickup: { date: "2027-01-06" } });
  assert.deepEqual(last(), { pickup: { date: "2027-01-06" } }, "a day is no time: the server says so");
});

/* ---------- parts and QR ---------- */

test("core.qr gives an element at once and draws when qr.js is there", async () => {
  const page = openPage(browser(), barber());
  const box = page.core.qr("https://shop.example/pass", { title: "Your pass" });
  assert.equal(box.tagName, "SVG");
  assert.equal(box.getAttribute("aria-label"), "Your pass");
  await until(() => box.getAttribute("viewBox"));
  assert.deepEqual(page.names(), ["qr.js"]);
  assert.ok(box.getAttribute("viewBox"));
  assert.equal(box.all("path").length, 1);
  assert.equal(page.core.qr("again").all("path").length, 1, "now at once");
  assert.deepEqual(page.names(), ["qr.js"]);
});

test("a part starts at once and is drawn when parts.js is there. destroy() before that leaves nothing", async () => {
  const stub = "globalThis.CoreParts = { make: (core) => ({ pay: (el, payment, opts) => { el.textContent = payment.id + core.mode; return { promise: Promise.resolve(opts.x), destroy() { el.textContent = \"\"; } }; } }) };";
  const page = openPage(browser(), barber(), { files: { "parts.js": stub } });
  const place = page.put();
  const part = page.core.parts.pay(place, { id: "py_1" }, { x: 5 });
  assert.equal(await part.promise, 5);
  assert.equal(place.textContent, "py_1demo");
  part.destroy();
  assert.equal(place.textContent, "");
  // The form for details is asked for its answers later, so its methods are there from the start.
  const form = "globalThis.CoreParts = { make: () => ({ fields: (el, list) => ({ promise: Promise.resolve(null), destroy() {}, read: () => ({ asked: list.length }), check: () => true, showError: (error) => { el.textContent = error.message; return true; } }) }) };";
  const asking = openPage(browser(), barber(), { files: { "parts.js": form } });
  const inside = asking.put();
  const early = asking.core.parts.fields(inside, [{ id: "name" }]);
  assert.deepEqual([plain(early.read()), early.check()], [{}, false], "nothing can be sent before it is drawn");
  ok(await asking.core.parts.load());
  await early.promise;
  assert.deepEqual([plain(early.read()), early.check()], [{ asked: 1 }, true]);
  early.showError({ message: "Please give a name." });
  assert.equal(inside.textContent, "Please give a name.");
  const quick = openPage(browser(), barber(), { files: { "parts.js": stub } });
  const other = quick.put();
  const gone = quick.core.parts.pay(other, { id: "py_2" }, {});
  gone.destroy();
  assert.equal(await gone.promise, null);
  assert.equal(other.textContent, "");
  const broken = openPage(browser(), barber(), { fail: ["parts.js"] });
  const third = broken.put();
  const result = await broken.core.parts.manage(third).promise;
  assert.equal(result.error.code, "server");
  assert.match(third.textContent, /did not load/);
  assert.equal(third.childNodes[0].getAttribute("role"), "alert");
});

/* ---------- live ---------- */

const API = "https://api.example/api";
const STRIPE = "https://js.stripe.com/endive/stripe.js";

function liveShop() {
  const shop = Object.assign(barber(), { demo: false, live: { api: API, stripeKey: "pk_test_stub" }, privacyUrl: "https://shop.example/privacy" });
  shop.services[0].photo = "cut.jpg"; // a field of the site's own
  return shop;
}

/* A page whose server is `answer(op, args, session, times)`. */
function openLive(answer, options) {
  const sent = [];
  const settings = options || {};
  const engine = globalThis.CoreEngine;
  const publicShop = engine.publicConfig(engine.normalize(liveShop()));
  const page = openPage(settings.browser || browser(), liveShop(), Object.assign({
    at: TUESDAY,
    files: { "stripe.js": settings.stripe || STRIPE_STUB },
    fetch: async (url, request) => {
      assert.equal(url, API);
      const body = JSON.parse(request.body);
      sent.push(Object.assign({ session: (request.headers.authorization || "").replace("Bearer ", "") }, body));
      const given = answer ? await answer(body.op, body.args, sent[sent.length - 1].session, sent.filter((one) => one.op === body.op).length) : undefined;
      const result = given !== undefined ? given : body.op === "catalog.get"
        ? { ok: true, shop: publicShop, stock: [], line: null, pay: { stripeKey: "pk_test_server", livemode: false } } : { ok: true };
      if (result === "offline") throw new TypeError("Failed to fetch");
      return { status: 200, text: async () => JSON.stringify(result) };
    }
  }, settings));
  page.sent = sent;
  page.ops = () => sent.map((one) => one.op);
  page.publicShop = publicShop;
  return page;
}

/* Stripe.js as far as core.js uses it. window.stripeSays decides how confirming ends. */
const STRIPE_STUB = `globalThis.Stripe = function (key) {
  const note = globalThis.stripeSeen = globalThis.stripeSeen || { keys: [], confirms: [], elements: [] };
  note.keys.push(key);
  const confirm = (kind) => async (request) => {
    note.confirms.push({ kind, url: request.confirmParams.return_url, redirect: request.redirect });
    return (globalThis.stripeSays || []).shift() || {};
  };
  return {
    elements: (settings) => { note.elements.push(settings); return { create: (type) => {
      const on = {};
      return {
        on: (name, fn) => { on[name] = fn; },
        mount: (node) => { note.type = type; node.textContent = "stripe"; setTimeout(() => (globalThis.stripeBroken ? on.loaderror : on.ready)(), 0); },
        destroy: () => { note.destroyed = (note.destroyed || 0) + 1; }
      };
    } }; },
    confirmPayment: confirm("payment"), confirmSetup: confirm("setup")
  };
};`;

const HANDLE = { id: "py_" + "a".repeat(20), token: TOKEN, mode: "pay", amountCents: 2000, holdCents: 0, summary: [{ label: "Deposit, charged now", cents: 2000 }], sentences: null, clientSecret: "pi_1_secret_2", demo: false };

test("live: only live.js is loaded, the catalog is laid over shop.js, no preview line", async () => {
  const page = openLive();
  assert.equal(page.core.mode, "live");
  let told = 0;
  page.core.on("catalog", () => { told += 1; });
  ok(await page.core.ready());
  assert.deepEqual(page.names(), ["live.js"]);
  assert.deepEqual(page.ops(), ["catalog.get"]);
  assert.equal(page.sent[0].shop, "test-barber");
  assert.equal(page.core.previewLine(), "");
  assert.equal(told, 0, "the server says what shop.js says");
  assert.equal(page.core.shop.services[0].photo, "cut.jpg");
  assert.deepEqual(page.logged, []);
});

test("live: a price the owner changed arrives with the catalog, the site's own fields stay", async () => {
  let price = 4700;
  const page = openLive((op) => {
    if (op !== "catalog.get") return undefined;
    const shop = plain(page.publicShop);
    shop.services[0].priceCents = price;
    shop.services = shop.services.filter((service) => service.id !== "early");
    return { ok: true, shop, stock: [], line: null, pay: { stripeKey: "pk_test_server" } };
  });
  let told = 0;
  page.core.on("catalog", () => { told += 1; });
  ok(await page.core.ready());
  assert.equal(told, 1);
  assert.equal(page.core.shop.services[0].priceCents, 4700);
  assert.equal(page.core.shop.services[0].photo, "cut.jpg");
  assert.equal(page.core.shop.index.services.cut.priceCents, 4700);
  assert.ok(!page.core.shop.services.some((service) => service.id === "early"), "what was taken off is off");
  // Shown again after a minute: nothing. After more than five: read again.
  price = 4900;
  page.clock.now += MINUTE;
  page.show("hidden");
  page.show("visible");
  await settle();
  assert.equal(page.ops().length, 1);
  page.clock.now += 5 * MINUTE;
  page.show("visible");
  await until(() => told === 2);
  assert.equal(page.ops().length, 2);
  assert.equal(told, 2);
  assert.equal(page.core.money(page.core.shop.services[0].priceCents), "$49");
});

test("live: a read is tried twice, a write once, and offline is an answer", async () => {
  const page = openLive((op, args, session, times) => {
    if (op === "slots.day") return times === 1 ? "offline" : { ok: true, date: "2027-01-06", slots: [] };
    if (op === "slots.days" || op === "book.start") return "offline";
    return undefined;
  });
  ok(await page.core.slots({ lines: [], date: "2027-01-06" }));
  const down = await page.core.days({ lines: [] });
  assert.equal(down.error.code, "server");
  assert.match(down.error.message, /could not reach the shop/);
  const write = await page.core.book.start({ idem: "x" });
  assert.equal(write.error.code, "server");
  const count = (op) => page.ops().filter((one) => one === op).length;
  assert.deepEqual([count("slots.day"), count("slots.days"), count("book.start")], [2, 2, 1]);
});

test("core.js knows which operations only read: a new one that is not named is never sent twice, but it is found here", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  ok(await page.core.ready());
  ok(await page.core.gallery()); // an operation of the rest: by then every file is there
  const source = fs.readFileSync(path.join(CORE, "core.js"), "utf8");
  const begins = source.indexOf("const READS = [");
  const reads = [...source.slice(begins, source.indexOf("];", begins)).matchAll(/"([^"]+)"/g)].map((found) => found[1]);
  const ops = plain(page.window.CoreOps.list());
  assert.deepEqual(ops.filter((op) => !op.writes && !reads.includes(op.name)).map((op) => op.name), ["staff.out"]);
  // Opening a client's file leaves a trace in the log. Asking for it twice does no harm.
  assert.deepEqual(reads.filter((name) => !ops.some((op) => op.name === name && !op.writes)), ["admin.client.get"]);
});

test("live: ready() resolves with the reason when the server is away, and works later", async () => {
  let away = true;
  const page = openLive(() => (away ? "offline" : undefined));
  const notices = [];
  page.core.on("notice", (notice) => notices.push(notice.message));
  const result = await page.core.ready();
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "server");
  assert.equal(notices.length, 1);
  assert.equal((await page.core.catalog()).ok, false);
  away = false;
  ok(await page.core.catalog());
  ok(await page.core.ready());
});

test("live: sessions go along, the staff's only with staff calls, and a dead one is forgotten", async () => {
  const page = openLive((op) => {
    if (op === "account.open") return { ok: true, session: { token: "client_tok", expiresAt: TUESDAY + HOUR }, client: {} };
    if (op === "staff.open") return { ok: true, session: { token: "staff_tok", expiresAt: TUESDAY + HOUR }, staff: {} };
    if (op === "account.me" || op === "admin.money") return { ok: false, error: { code: "sign_in", message: "Please sign in first.", field: null } };
    return undefined;
  });
  const core = page.core;
  ok(await core.account.open("t"));
  ok(await core.staff.open({ email: "o@example.com", code: "123456" }));
  await core.book.start({});
  await core.admin.today({});
  await core.admin.slots({});
  const used = Object.fromEntries(page.sent.map((one) => [one.op, one.session]));
  assert.equal(used["account.open"], "");
  assert.equal(used["book.start"], "client_tok");
  assert.equal(used["admin.today"], "staff_tok");
  assert.equal(used["slots.day"], "staff_tok");
  let heard = 0;
  core.on("account", () => { heard += 1; });
  assert.equal((await core.account.me()).error.code, "sign_in");
  assert.equal(core.account.signedIn(), false);
  assert.equal(core.staff.signedIn(), true, "the other session has nothing to do with it");
  assert.equal(heard, 1);
  await core.account.me();
  assert.equal(heard, 1);
  await core.admin.money({});
  assert.equal(core.staff.signedIn(), false);
});

test("staff on their own phone and a station stay signed in when the tab is closed, others do not", async () => {
  const shared = browser();
  const answer = (op) => {
    if (op === "staff.open") return { ok: true, session: { token: "staff_tok", expiresAt: TUESDAY + HOUR }, staff: {} };
    if (op === "admin.station.open") return { ok: true, session: { token: "station_tok", expiresAt: TUESDAY + HOUR } };
    return undefined;
  };
  const page = openLive(answer, { browser: shared });
  const nextTab = () => openLive(answer, { browser: shared }).core.staff.signedIn();
  ok(await page.core.staff.open({ email: "o@example.com", code: "123456", keep: false }));
  assert.equal(nextTab(), false);
  ok(await page.core.staff.open({ email: "o@example.com", code: "123456", keep: true }));
  assert.equal(nextTab(), true);
  assert.equal(page.session.has("core:test-barber:staff"), false, "it is kept in one place, not in two");
  ok(await page.core.admin.station.open({ name: "Kitchen" }));
  await page.core.admin.orders({ date: "2027-01-05" });
  assert.equal(page.sent[page.sent.length - 1].session, "station_tok", "the owner's session is gone from this device");
  ok(await page.core.staff.out({ everywhere: true }));
  assert.deepEqual(page.sent[page.sent.length - 1].args, { everywhere: true });
  assert.equal(page.core.staff.signedIn(), false);
  assert.equal(nextTab(), false);
});

test("every method sends the operation and the arguments section 9 names", async () => {
  const page = openLive();
  const core = page.core;
  const LINES = [{ id: "cut", qty: 1 }], who = person(), idem = core.idem();
  const BOOK = {
    lines: LINES, slot: { start: 1, resourceId: "ana" }, partySize: 2, postal: "90501", address: { line1: "1 Side Road" }, client: who, vehicle: { make: "Kia" }, answers: { a: "b" }, note: "n",
    code: "FIRST10", giftCode: "G", useCredit: true, cardId: "cd_1", marketingOk: true, agreed: true, idem
  };
  const ORDER = { lines: LINES, pickup: "asap", client: who, tipCents: 100, code: "FIRST10", giftCode: "G", note: "n", idem };
  const GIFT = { amountCents: 5000, to: { name: "Robin", email: null }, from: who, message: "m", sign: [[[1, 2]]], deliverAt: 5, design: "plain", idem };
  const PACK = { packId: "five", client: who, vehicle: { make: "Kia" }, tipCents: 0, code: "FIRST10", giftCode: "G", postal: "90501", idem };
  const PLAN = { planId: "monthly", client: who, vehicle: { make: "Kia" }, tipCents: 0, code: "FIRST10", giftCode: "G", postal: "90501", idem };
  const CODE = { lines: LINES, client: who, postal: "90501", idem };
  const WAIT = { lines: LINES, date: "2027-01-06", until: "2027-01-09", resourceId: "ana", partySize: 2, postal: "90501", client: who, idem };
  const cases = [
    [() => core.slots({ lines: LINES, date: "2027-01-06", moving: "t" }), "slots.day", { lines: LINES, date: "2027-01-06", moving: "t" }],
    [() => core.next({ lines: LINES, count: 3, moving: "t" }), "slots.next", { lines: LINES, count: 3, moving: "t" }],
    [() => core.days({ count: 3 }), "slots.days", { from: "2027-01-05", count: 3 }],
    [() => core.days({ from: "2027-02-01", count: 3, moving: "t" }), "slots.days", { from: "2027-02-01", count: 3, moving: "t" }],
    [() => core.book.start(BOOK), "book.start", BOOK], [() => core.order.start(ORDER), "order.start", ORDER],
    [() => core.admin.days({ count: 3 }), "slots.days", { from: "2027-01-05", count: 3 }],
    [() => core.admin.next({ count: 3 }), "slots.next", { count: 3 }],
    [() => core.quote({ kind: "gift" }), "quote.get", { kind: "gift" }],
    [() => core.pickup({ lines: [], wanted: "asap" }), "order.times", { lines: [], wanted: "asap" }],
    [() => core.order.get("t"), "order.get", { token: "t" }], [() => core.order.cancel("t"), "order.cancel", { token: "t" }],
    [() => core.gift.start(GIFT), "gift.start", GIFT], [() => core.gift.check("c"), "gift.check", { code: "c" }], [() => core.gift.open("c"), "gift.open", { code: "c" }],
    [() => core.pack.start(PACK), "pack.start", PACK], [() => core.plan.start(PLAN), "plan.start", PLAN], [() => core.code.start(CODE), "code.start", CODE],
    [() => core.purchase.get("t"), "purchase.get", { token: "t" }], [() => core.purchase.cancel("t"), "purchase.cancel", { token: "t" }],
    [() => core.pay.link("t"), "pay.link", { token: "t" }], [() => core.pay.linkStart("t", 500), "pay.link.start", { token: "t", tipCents: 500 }], [() => core.pay.linkStart("t"), "pay.link.start", { token: "t" }],
    [() => core.manage.get("t"), "manage.get", { token: "t" }], [() => core.manage.cancel("t"), "manage.cancel", { token: "t" }], [() => core.manage.card("t"), "manage.card", { token: "t" }],
    [() => core.manage.move("t", { start: 1 }), "manage.move", { token: "t", slot: { start: 1 } }],
    [() => core.manage.change("t", { partySize: 3 }), "manage.change", { token: "t", partySize: 3 }], [() => core.manage.change("t", { lines: LINES }), "manage.change", { token: "t", lines: LINES }],
    [() => core.manage.form("t", "health", { a: "b" }, "Pat"), "manage.form", { token: "t", formId: "health", answers: { a: "b" }, signedName: "Pat" }],
    [() => core.manage.form("t", "health"), "manage.form", { token: "t", formId: "health", answers: {} }],
    [() => core.manage.picture.remove("t", "ph_1"), "manage.picture.remove", { token: "t", id: "ph_1" }],
    [() => core.wait.join(WAIT), "wait.join", WAIT], [() => core.wait.get("t"), "wait.get", { token: "t" }], [() => core.wait.leave("t"), "wait.leave", { token: "t" }],
    [() => core.account.link("pat@example.com"), "account.link", { email: "pat@example.com" }], [() => core.account.me(), "account.me", {}], [() => core.account.save({ name: "P" }), "account.save", { name: "P" }],
    [() => core.account.saveVehicle({ make: "Kia" }), "account.vehicle.save", { vehicle: { make: "Kia" } }], [() => core.account.removeVehicle("vh_1"), "account.vehicle.remove", { id: "vh_1" }],
    [() => core.account.forgetCard("cd_1"), "account.card.forget", { id: "cd_1" }], [() => core.account.stopPlan(), "account.plan.stop", {}], [() => core.account.stopPlan({ id: "mb_1" }), "account.plan.stop", { id: "mb_1" }],
    [() => core.account.changePlan({ planId: "x" }), "account.plan.change", { planId: "x" }], [() => core.account.planCard(), "account.plan.card", {}], [() => core.account.planCard({ id: "mb_1" }), "account.plan.card", { id: "mb_1" }],
    [() => core.account.again("od_1"), "account.again", { orderId: "od_1" }], [() => core.account.again("bk_1"), "account.again", { bookingId: "bk_1" }], [() => core.account.again({ orderId: "od_2" }), "account.again", { orderId: "od_2" }],
    [() => core.gallery(), "gallery.get", {}], [() => core.line(), "queue.get", {}], [() => core.account.out({ everywhere: true }), "account.out", { everywhere: true }],
    [() => core.account.open("t"), "account.open", { token: "t" }], [() => core.staff.pin({ pin: "2468" }), "staff.pin", { pin: "2468" }],
    [() => core.staff.link({ email: "o@example.com" }), "staff.link", { email: "o@example.com" }], [() => core.staff.open({ email: "o@example.com", code: "123456", keep: true }), "staff.open", { email: "o@example.com", code: "123456", keep: true }],
    [() => core.admin.client.photo.add({ kind: "before" }), "admin.client.photo.add", { kind: "before" }], [() => core.admin("booking.noShow", { id: "bk_1" }), "admin.booking.noShow", { id: "bk_1" }]
  ];
  // What the operations themselves take, so that a name that only this test knows is found.
  const demo = openPage(browser(), barber(), { at: TUESDAY });
  ok(await demo.core.ready());
  ok(await demo.core.gallery()); // an operation of the rest: by then every file is there
  const ops = new Map(plain(demo.window.CoreOps.list()).map((one) => [one.name, one]));
  for (const [ask, op, args] of cases) {
    ok(await ask());
    const last = page.sent[page.sent.length - 1];
    assert.equal(last.op, op);
    assert.deepEqual(last.args, args, op);
    const known = Object.keys(ops.get(op).args).map((name) => name.replace(/\?$/, ""));
    // `moving` is in section 9. A server that does not know it yet is a case the times part can handle.
    assert.deepEqual(Object.keys(args).filter((name) => !known.includes(name) && name !== "moving"), [], op + " does not take this");
  }
  // And the other way round: nothing a visitor or a client may ask for is without a method.
  const tried = new Set(cases.map((one) => one[1]).concat("catalog.get", "pay.settle", "stock.wait", "manage.picture.add", "account.sample"));
  assert.deepEqual([...ops.values()].filter((one) => ["public", "client"].includes(one.who) && !tried.has(one.name)).map((one) => one.name), []);
  assert.equal((await core.account.sample()).ok, false, "a real shop has no sample client to sign in as");
  assert.equal(page.sent[page.sent.length - 1].op, "account.sample");
  ok(await core.stockWait("concha", person()));
  ok(await core.stockWait("concha", person()));
  ok(await core.stockWait("torta", person()));
  const waits = page.sent.filter((one) => one.op === "stock.wait").map((one) => one.args);
  assert.equal(waits[0].idem, waits[1].idem, "pressed twice it is one wish");
  assert.notEqual(waits[0].idem, waits[2].idem);
  assert.equal(waits[0].id, "concha");
});

/* What a photo is drawn with. page.drawn has the size and the turns are the browser's own (parts-browser.mjs). */
function canDraw(page, width, height) {
  page.drawn = [];
  const make = page.makeNode || page.window.document.createElement;
  page.makeNode = make;
  page.window.URL = Object.assign(class extends URL {}, { createObjectURL: () => "blob:x", revokeObjectURL: () => { page.drawn.push("freed"); } });
  page.window.FileReader = class { readAsDataURL(blob) { if (!blob) throw new TypeError("no blob"); this.result = "data:image/jpeg;base64,/9j/" + blob; this.onload(); } };
  page.window.document.createElement = (name) => {
    const node = make(name);
    if (name === "img") {
      Object.assign(node, { naturalWidth: width, naturalHeight: height });
      Object.defineProperty(node, "src", { set() { setImmediate(() => (width ? node.onload() : node.onerror())); } });
    }
    if (name === "canvas") {
      node.getContext = () => ({ fillRect() {}, drawImage: (image, x, y, w, h) => page.drawn.push([w, h]) });
      node.toBlob = (fn, type, quality) => fn(type === "image/jpeg" && quality < 1 ? "AAAA" : null);
    }
    return node;
  };
}

test("a photo is drawn again at 1600 px at most, and one that can not be read is answered in words", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  for (const [size, drawn] of [[[4000, 3000], [1600, 1200]], [[900, 4800], [300, 1600]], [[640, 480], [640, 480]], [[20000, 2], [1600, 1]]]) {
    canDraw(page, ...size);
    assert.deepEqual(plain(await page.core.photo({})), { type: "image/jpeg", base64: "/9j/AAAA" });
    assert.deepEqual(plain(page.drawn).filter((one) => one !== "freed"), [drawn]);
    assert.ok(page.drawn.includes("freed"));
  }
  canDraw(page, 0, 0);
  for (const wrong of [{}, null, undefined]) {
    const answer = await page.core.photo(wrong);
    assert.deepEqual([answer.ok, answer.error.code, answer.error.field], [false, "bad_request", "file"]);
    assert.match(answer.error.message, /^We could not open that picture\. Please choose/);
  }
});

test("live: an answer without a sentence gets one before the page sees it", async () => {
  const says = { "order.start": { code: "sold_out" }, "book.start": { code: "slot_taken", message: "slot_taken" }, "gift.check": { code: "new_code_of_2031", message: "" }, "wait.join": { code: "conflict", message: "Someone was faster." } };
  const page = openLive((op) => (says[op] ? { ok: false, error: Object.assign({ field: null }, says[op]) } : undefined));
  assert.equal((await page.core.order.start({})).error.message, "That is sold out.");
  assert.match((await page.core.book.start({})).error.message, /^That time was just taken/);
  assert.match((await page.core.gift.check("X")).error.message, /^Something went wrong on our side/);
  assert.equal((await page.core.gift.check("X")).error.code, "new_code_of_2031", "the code is for the page, and stays");
  assert.equal((await page.core.wait.join({})).error.message, "Someone was faster.");
});

test("live: what the bank answers is a sentence too", async () => {
  const page = openLive((op) => (op === "pay.settle" ? { ok: true, status: "failed", failure: { code: "card_declined", message: "card_declined" } } : undefined));
  const place = page.put();
  ok(await page.core.pay.mount(place, HANDLE));
  const result = await page.core.pay.confirm();
  assert.equal(result.error.message, "The payment did not go through. Please try again or use another card.");
});

/* ---------- the quote that was shown, and leaving the payment step ---------- */

const START_ARGS = { lines: [{ id: "cut" }], idem: "6f1c2a34-0b7e-4c11-9a55-0123456789ab" };

test("live: the amount the page showed goes along with every start, and the quote itself does not", async () => {
  const page = openLive();
  const quote = { totalCents: 4000, dueNowCents: 2000, lines: [] };
  for (const what of ["book", "order", "gift", "pack", "plan", "code"]) {
    ok(await page.core[what].start(Object.assign({ quote }, START_ARGS)));
    assert.deepEqual(page.sent[page.sent.length - 1].args, Object.assign({ expectCents: 2000 }, START_ARGS), what);
  }
  const start = async (more) => { ok(await page.core.book.start(Object.assign({}, START_ARGS, more))); return page.sent[page.sent.length - 1].args; };
  assert.deepEqual(await start({}), START_ARGS, "no quote, nothing to compare");
  assert.deepEqual(await start({ quote: Object.assign({ partial: true }, quote) }), START_ARGS, "the page did not know the real total");
  assert.deepEqual(await start({ quote: { ok: false } }), START_ARGS);
  assert.deepEqual(await start({ quote, expectCents: 100 }), Object.assign({ expectCents: 100 }, START_ARGS), "what the page says itself wins");
  assert.deepEqual(await start({ quote: Object.assign({}, quote, { dueNowCents: 0 }) }), Object.assign({ expectCents: 0 }, START_ARGS));
});

const SETTLED = { open: { ok: true, status: "open", failure: null }, paid: { ok: true, status: "succeeded", booking: { ref: "TB-1", status: "confirmed" } } };

/* A server with one booking on it, whose payment and state are given. */
function openLeaving(payment, status, more) {
  const page = openLive((op) => {
    if (op === "pay.settle") return payment;
    if (op === "manage.get") return { ok: true, booking: { ref: "TB-1", status } };
    if (op === "order.get") return { ok: true, order: { number: 4, status } };
    if (op === "purchase.get") return { ok: true, purchase: { id: "pu_1", status }, vouchers: [] };
    if (more && more[op]) return more[op];
    if (op === "manage.cancel") return { ok: true, booking: { ref: "TB-1", status: "expired" }, outcome: null, message: null };
    if (op === "order.cancel") return { ok: true, order: { number: 4, status: "expired" }, message: null };
    if (op === "purchase.cancel") return { ok: true, purchase: { id: "pu_1", status: "cancelled" }, message: null };
    return undefined;
  });
  page.writes = () => page.ops().filter((op) => /cancel/.test(op));
  return page;
}

const startedAs = (what) => ({ ok: true, [what]: { status: "pending" }, payment: HANDLE, token: TOKEN });

test("live: leaving the payment step gives up what was started, once, however often it is pressed", async () => {
  for (const [what, op] of [["booking", "manage.cancel"], ["order", "order.cancel"], ["purchase", "purchase.cancel"]]) {
    const page = openLeaving(SETTLED.open, "pending");
    const place = page.put();
    ok(await page.core.pay.mount(place, HANDLE));
    const started = startedAs(what);
    const answers = await Promise.all([page.core.pay.leave(started), page.core.pay.leave(started)]);
    assert.deepEqual(plain(answers), [{ ok: true, left: true }, { ok: true, left: true }]);
    assert.deepEqual(plain(await page.core.pay.leave(Object.assign({}, started))), { ok: true, left: true });
    assert.deepEqual(page.writes(), [op]);
    assert.deepEqual(page.sent.find((one) => one.op === op).args, { token: TOKEN, unpaid: true });
    assert.equal(page.ops().indexOf("pay.settle") < page.ops().indexOf(op), true, "first it asks whether the money is in");
    assert.equal(place.childNodes.length, 0, "the step is gone from the page");
  }
});

test("live: leaving never touches something that was paid, is on its way, or was not waiting for money", async () => {
  const paid = openLeaving(SETTLED.paid, "confirmed");
  const answer = await paid.core.pay.leave(startedAs("booking"));
  assert.equal(answer.left, false);
  assert.equal(answer.paid.booking.ref, "TB-1", "the page can show the last page after all");
  assert.deepEqual(paid.writes(), []);
  const waiting = openLeaving({ ok: true, status: "processing", message: "Still going through." }, "pending");
  assert.equal((await waiting.core.pay.leave(startedAs("booking"))).left, false);
  assert.deepEqual(waiting.writes(), []);
  // A new card for a booking that stands: the payment is open, the booking is not waiting for it.
  const standing = openLeaving(SETTLED.open, "confirmed");
  assert.deepEqual(plain(await standing.core.pay.leave(startedAs("booking"))), { ok: true, left: false });
  assert.deepEqual(standing.writes(), []);
  const free = openLeaving(SETTLED.open, "confirmed");
  for (const thing of [null, undefined, {}, { booking: { ref: "TB-1" }, token: TOKEN }, { booking: { ref: "TB-1" }, token: TOKEN, payment: null }, { payment: HANDLE }]) {
    assert.deepEqual(plain(await free.core.pay.leave(thing)), { ok: true, left: false });
  }
  assert.deepEqual(free.ops(), [], "nothing to ask about");
});

test("live: money that comes in while the step is being left wins, and the page is told", async () => {
  const stands = "Your payment went through before this was given up, so your booking stands.";
  const page = openLeaving(SETTLED.open, "pending", { "manage.cancel": { ok: true, booking: { ref: "TB-1", status: "confirmed" }, outcome: null, message: stands } });
  assert.deepEqual(plain(await page.core.pay.leave(startedAs("booking"))), { ok: true, left: false, message: stands, paid: { ok: true, status: "succeeded", booking: { ref: "TB-1", status: "confirmed" } } });
  const bank = "Your bank is still looking at this payment, so it can not be stopped now.";
  const waiting = openLeaving(SETTLED.open, "pending", { "order.cancel": { ok: true, order: { number: 4, status: "pending" }, message: bank } });
  assert.deepEqual(plain(await waiting.core.pay.leave(startedAs("order"))), { ok: true, left: false, message: bank });
});

test("live: leaving while the payment is being confirmed is refused, and nothing is given up", async () => {
  let go = null;
  const page = openLeaving(SETTLED.open, "pending");
  ok(await page.core.pay.mount(page.put(), HANDLE));
  page.window.stripeSays = [new Promise((resolve) => { go = resolve; })];
  const paying = page.core.pay.confirm();
  const answer = await page.core.pay.leave(startedAs("booking"));
  assert.equal(answer.error.code, "conflict");
  assert.match(answer.error.message, /still going through/);
  assert.deepEqual(page.writes(), []);
  go({ error: { type: "validation_error", message: "Your card number is incomplete." } });
  await paying;
  assert.equal((await page.core.pay.leave(startedAs("booking"))).left, true, "a moment later it is possible");
});

test("live: leaving after an answer that did not arrive can be tried again", async () => {
  let isAway = true;
  const page = openLeaving(SETTLED.open, "pending", {});
  const other = openLive((op) => {
    if (op === "pay.settle") return isAway ? "offline" : SETTLED.open;
    if (op === "manage.get") return { ok: true, booking: { status: "pending" } };
    if (op === "manage.cancel") return { ok: true, booking: { status: "expired" } };
    return undefined;
  });
  assert.equal((await other.core.pay.leave(startedAs("booking"))).error.code, "server");
  assert.ok(!other.ops().includes("manage.cancel"), "not knowing is no reason to cancel");
  isAway = false;
  assert.equal((await other.core.pay.leave(startedAs("booking"))).left, true);
  // Back from the bank: the page has what it gave parts.pay in `kept`.
  assert.equal((await page.core.pay.leave({ kept: { what: "gift", token: TOKEN }, payment: HANDLE })).left, true);
  assert.deepEqual(page.writes(), ["purchase.cancel"]);
  const link = openLeaving(SETTLED.open, "pending");
  assert.equal((await link.core.pay.leave({ kept: { what: "card", token: TOKEN }, payment: HANDLE })).left, false, "a card is no thing that holds a time");
  assert.deepEqual(link.writes(), []);
});

test("live: a picture goes with the token first, twice under one key when an answer gets lost, and not at all when it can not be read", async () => {
  let isDown = true;
  const page = openLive((op) => (op === "manage.picture.add" ? (isDown ? "offline" : { ok: true, picture: { id: "ph_1" }, left: 2 }) : undefined));
  const add = (...args) => page.core.manage.picture.add(...args);
  canDraw(page, 0, 0);
  assert.equal((await add("t", {})).error.code, "bad_request");
  assert.ok(!page.ops().includes("manage.picture.add"));
  canDraw(page, 800, 600);
  const file = {};
  assert.equal((await add("t", file, { caption: "Like this" })).ok, false);
  isDown = false;
  assert.equal(ok(await add("t", file, { caption: "Like this" })).left, 2);
  ok(await add("t", file, { caption: "Like this" }));
  ok(await add("t", {}));
  const sent = page.sent.filter((one) => one.op === "manage.picture.add").map((one) => one.args);
  assert.deepEqual(Object.keys(sent[0]), ["token", "idem", "file", "caption"]);
  assert.deepEqual(sent[0].file, { type: "image/jpeg", base64: "/9j/AAAA" });
  assert.deepEqual([sent[0].idem === sent[1].idem, sent[1].idem === sent[2].idem, sent[2].idem === sent[3].idem], [true, false, false]);
  assert.ok(!("caption" in sent[3]));
});

test("a window that may not take a lock opens the demo without one", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY });
  page.window.navigator = { locks: { request: async () => { throw new Error("SecurityError"); } } };
  ok(await page.core.ready());
  const locked = [];
  const other = openPage(browser(), barber(), { at: TUESDAY });
  other.window.navigator = { locks: { request: async (name, fn) => { locked.push(name); return fn(); } } };
  ok(await other.core.ready());
  assert.equal(locked[0], "core:test-barber:open"); // the sample rows take one of their own after it
});

test("live: signing out works without a connection too", async () => {
  const page = openLive((op) => {
    if (op === "account.open") return { ok: true, session: { token: "client_tok", expiresAt: null }, client: {} };
    return op === "account.out" ? "offline" : undefined;
  });
  ok(await page.core.account.open("t"));
  assert.equal(page.core.account.signedIn(), true);
  assert.equal((await page.core.account.out()).ok, false);
  assert.equal(page.core.account.signedIn(), false);
});

test("live: a write tells its events and reads the catalog again when it changed", async () => {
  let price = 4000;
  const page = openLive((op) => {
    if (op === "admin.catalog.save") price = 5000;
    if (op !== "catalog.get") return undefined;
    const shop = plain(page.publicShop);
    shop.services[0].priceCents = price;
    return { ok: true, shop, stock: [], line: null, pay: {} };
  });
  ok(await page.core.ready());
  const heard = [];
  for (const name of ["catalog", "stock", "line", "booking", "order", "account"]) page.core.on(name, (what) => heard.push(what.name));
  ok(await page.core.days({}));
  await settle();
  assert.deepEqual(heard, []);
  ok(await page.core.book.start({}));
  await until(() => heard.length);
  await settle();
  assert.deepEqual(heard, ["booking"]);
  ok(await page.core.admin.catalog.save({ set: {} }));
  await until(() => heard.length > 1);
  await settle();
  assert.deepEqual(heard, ["booking", "catalog"]);
});

test("live: the line is asked for every 20 seconds, only while someone listens and looks", async () => {
  let cars = 1;
  const page = openLive((op) => (op === "queue.get" ? { ok: true, lanes: [{ id: "paid", cars }] } : undefined));
  ok(await page.core.ready());
  page.tick(20 * 1000);
  await settle();
  assert.equal(page.ops().includes("queue.get"), false);
  const heard = [];
  const off = page.core.on("line", () => heard.push(1));
  page.tick(20 * 1000);
  await until(() => heard.length);
  assert.equal(heard.length, 1);
  assert.equal(ok(await page.core.catalog()).line.lanes[0].cars, 1);
  page.tick(20 * 1000);
  await settle();
  assert.equal(heard.length, 1, "the same line is not news");
  cars = 2;
  page.show("hidden");
  page.tick(20 * 1000);
  await settle();
  assert.equal(heard.length, 1);
  page.show("visible");
  page.tick(20 * 1000);
  await until(() => heard.length > 1);
  assert.equal(heard.length, 2);
  off();
  const before = page.ops().length;
  page.tick(20 * 1000);
  await settle();
  assert.equal(page.ops().length, before);
});

/* ---------- live: Stripe ---------- */

const settled = (status, more) => Object.assign({ ok: true, status, message: null, failure: null, booking: { ref: "TB-1", status: "confirmed" } }, more);

test("live: Stripe.js is fetched when the step opens and at no other moment", async () => {
  const page = openLive((op) => (op === "pay.settle" ? settled("succeeded") : undefined));
  ok(await page.core.ready());
  ok(await page.core.book.start({}));
  assert.ok(!page.asked.some((url) => url.includes("stripe")));
  const place = page.put();
  const appearance = { theme: "flat" };
  ok(await page.core.pay.mount(place, HANDLE, { appearance, fonts: [{ cssSrc: "/fonts.css" }] }));
  assert.equal(page.asked.filter((url) => url === STRIPE).length, 1);
  assert.equal(place.textContent, "stripe");
  const seen = page.window.stripeSeen;
  assert.deepEqual(plain(seen.keys), ["pk_test_server"], "the server's key goes first");
  assert.deepEqual(plain(seen.elements), [{ clientSecret: "pi_1_secret_2", appearance, fonts: [{ cssSrc: "/fonts.css" }] }]);
  assert.equal(seen.type, "payment");
  const [one, two] = await Promise.all([page.core.pay.confirm(), page.core.pay.confirm()]);
  assert.equal(one, two);
  assert.equal(ok(one).booking.ref, "TB-1");
  assert.deepEqual(plain(seen.confirms), [{ kind: "payment", url: SITE + "index.html", redirect: "if_required" }]);
  const settles = page.sent.filter((call) => call.op === "pay.settle");
  assert.deepEqual(settles.map((call) => call.args), [{ paymentId: HANDLE.id, token: TOKEN }]);
  assert.ok(!Array.from(page.session.keys()).some((key) => key.endsWith("paying")), "nothing is left behind");
  page.core.pay.unmount();
  assert.equal(seen.destroyed, 1);
  ok(await page.core.pay.mount(place, Object.assign({}, HANDLE, { mode: "setup" })));
  ok(await page.core.pay.confirm());
  assert.equal(seen.confirms[1].kind, "setup");
  assert.equal(page.asked.filter((url) => url === STRIPE).length, 1);
});

test("live: a declined card is counted by the server and said in Stripe's words, then the second try works", async () => {
  let status = "open";
  const page = openLive((op) => (op === "pay.settle" ? settled(status, status === "open" ? { failure: { code: "card_declined", message: "Your card was declined." } } : {}) : undefined));
  ok(await page.core.pay.mount(page.put(), HANDLE));
  page.window.stripeSays = [{ error: { type: "validation_error", message: "Your card number is incomplete." } }, { error: { type: "card_error", message: "Your card has insufficient funds." } }];
  const incomplete = await page.core.pay.confirm();
  assert.equal(incomplete.error.code, "bad_request");
  assert.equal(incomplete.error.message, "Your card number is incomplete.");
  assert.ok(!page.ops().includes("pay.settle"), "nothing was sent to the bank, so there is nothing to count");
  const declined = await page.core.pay.confirm();
  assert.equal(declined.error.code, "payment_failed");
  assert.equal(declined.error.message, "Your card has insufficient funds.");
  assert.equal(page.ops().filter((op) => op === "pay.settle").length, 1);
  status = "succeeded";
  ok(await page.core.pay.confirm());
});

test("live: paid, but the answer got lost. The next press asks again and does not pay twice", async () => {
  let away = true;
  const page = openLive((op) => (op === "pay.settle" ? (away ? "offline" : settled("succeeded")) : undefined));
  ok(await page.core.pay.mount(page.put(), HANDLE));
  const lost = await page.core.pay.confirm();
  assert.equal(lost.error.code, "server");
  assert.equal(page.ops().filter((op) => op === "pay.settle").length, 2, "asked twice before giving up");
  away = false;
  ok(await page.core.pay.confirm());
  assert.equal(page.window.stripeSeen.confirms.length, 1);
});

test("live: what settle can answer", async () => {
  const cases = [
    [settled("processing", { message: "Your payment is still going through." }), true, null, undefined],
    [settled("authorized"), true, null, undefined],
    [settled("undone", { message: "That was just taken while you were paying. Your money is on its way back." }), false, "slot_taken", true],
    [settled("needs_action"), false, "needs_action", false],
    [settled("canceled", { message: "This payment was closed." }), false, "payment_failed", true],
    [settled("failed"), false, "payment_failed", true],
    [settled("open"), false, "payment_failed", false]
  ];
  for (const [answer, good, code, final] of cases) {
    const page = openLive((op) => (op === "pay.settle" ? answer : undefined));
    ok(await page.core.pay.mount(page.put(), HANDLE));
    const result = await page.core.pay.confirm();
    assert.equal(result.ok, good, answer.status);
    assert.equal(result.status, answer.status);
    if (!good) {
      assert.equal(result.error.code, code, answer.status);
      assert.equal(result.error.final, final, answer.status);
      assert.ok(result.error.message);
    }
  }
});

test("live: when Stripe does not load or refuses, the page hears it and can try again", async () => {
  const page = openLive(undefined, { fail: ["stripe.js"] });
  const place = page.put();
  const first = await page.core.pay.mount(place, HANDLE);
  assert.match(first.error.message, /did not load/);
  assert.equal(place.childNodes.length, 0);
  page.fail.clear();
  page.window.stripeBroken = true;
  assert.equal((await page.core.pay.mount(place, HANDLE)).ok, false);
  page.window.stripeBroken = false;
  ok(await page.core.pay.mount(place, HANDLE));
  const noKey = openLive((op) => (op === "catalog.get" ? { ok: true, shop: noKey.publicShop, stock: [], line: null, pay: { stripeKey: "sk_test_stub" } } : undefined));
  const refused = await noKey.core.pay.mount(noKey.put(), HANDLE);
  assert.match(refused.error.message, /not connected/);
  assert.ok(!noKey.asked.some((url) => url.includes("stripe")), "a key that is not publishable never reaches a script");
});

test("live: taken away while Stripe is still loading", async () => {
  const page = openLive();
  ok(await page.core.ready());
  const place = page.put();
  const mounting = page.core.pay.mount(place, HANDLE);
  await Promise.resolve();
  page.core.pay.unmount();
  assert.equal((await mounting).ok, false);
  assert.equal(place.childNodes.length, 0);
});

function backFromBank(extra) {
  return "?tab=2&payment_intent=pi_1&payment_intent_client_secret=pi_1_secret_2&redirect_status=" + (extra || "succeeded");
}

async function leaveForBank(answer) {
  const page = openLive(answer);
  ok(await page.core.pay.mount(page.put(), HANDLE, { keep: { what: "booking", token: "mine" } }));
  page.window.stripeSays = [new Promise(() => {})]; // the page goes to the bank and never comes back
  page.core.pay.confirm();
  await settle();
  return page;
}

test("live: back from the bank's page the payment is finished, the address cleaned, and nothing is asked twice", async () => {
  const left = await leaveForBank();
  const kept = Array.from(left.session.values()).join();
  assert.ok(kept.includes(HANDLE.id));
  assert.ok(!kept.includes("_secret_"), "the client secret is not kept");
  const page = openLive((op) => (op === "pay.settle" ? settled("succeeded") : undefined), { search: backFromBank(), sessionStorage: left.session });
  const result = ok(await page.core.pay.resume());
  assert.equal(result.booking.ref, "TB-1");
  assert.deepEqual(plain(result.kept), { what: "booking", token: "mine" }, "what the page asked to have back");
  assert.equal(page.address(), "/site/index.html?tab=2");
  assert.equal(await page.core.pay.resume(), null);
  assert.equal(await openLive(undefined, { search: "?tab=2" }).core.pay.resume(), null, "an ordinary visit");
});

test("live: the bank said no. The page gets the same payment back to try again", async () => {
  const left = await leaveForBank();
  const page = openLive((op) => (op === "pay.settle" ? settled("open", { failure: { code: "x", message: "Your card was declined and nothing was charged." } }) : undefined),
    { search: backFromBank("failed"), sessionStorage: left.session });
  const result = await page.core.pay.resume();
  assert.equal(result.ok, false);
  assert.equal(result.payment.id, HANDLE.id);
  assert.equal(result.payment.clientSecret, "pi_1_secret_2");
  assert.deepEqual([result.kept.token, result.payment.kept, result.payment.page], ["mine", undefined, undefined]);
  ok(await page.core.pay.mount(page.put(), result.payment));
});

test("live: back in another tab, or with another payment in the address, says that it is being checked", async () => {
  for (const session of [new Map(), new Map([["core:test-barber:paying", JSON.stringify({ id: HANDLE.id, token: TOKEN, intent: "pi_other" })]])]) {
    const page = openLive(undefined, { search: backFromBank(), sessionStorage: session });
    const result = await page.core.pay.resume();
    assert.equal(result.error.code, "not_ready");
    assert.equal(page.address(), "/site/index.html?tab=2");
    assert.ok(!page.ops().includes("pay.settle"));
  }
});

test("a demo has no bank to come back from, but the address is cleaned all the same", async () => {
  const page = openPage(browser(), barber(), { at: TUESDAY, search: backFromBank() });
  assert.equal(await page.core.pay.resume(), null);
  assert.equal(page.address(), "/site/index.html?tab=2");
});

/* ---------- every trade ---------- */

test("each sample shop opens as a demo without a word in the console", async () => {
  for (const shop of [shops.barber(), shops.carcare(), shops.restaurant(), shops.spa()]) {
    const page = openPage(browser(), shop, { at: TUESDAY });
    ok(await page.core.ready());
    const catalog = ok(await page.core.catalog());
    assert.equal(catalog.shop, page.core.shop);
    ok(await page.core.gallery());
    page.tick(MINUTE);
    await settle();
    assert.deepEqual(page.logged.map(String), [], shop.id);
  }
});
