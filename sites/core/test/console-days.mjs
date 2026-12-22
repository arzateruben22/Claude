/* The days of the owner console in a real page: the calendar, a booking by phone, moving it, a day that closes, the
   road of a van and the room of a restaurant. By touch at 390 and with a mouse at 1440.

   node sites/core/test/console-days.mjs              every walk
   node sites/core/test/console-days.mjs "close"      only the walks with this in their name

   PICTURES=/some/folder leaves a picture of every screen it passes. */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { CORE } from "./harness.mjs";
import { run, walk } from "./console-kit.mjs";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;
const TODAY = "2027-01-05";
const DESK = { width: 1440, height: 900, touch: false };
const noQueue = (shop) => { delete shop.queue; };

async function keep(shop, name, options) {
  if (process.env.PICTURES) await shop.shot(path.join(process.env.PICTURES, name + ".png"), options);
}

const dateOf = (ms) => new Date(ms).toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
const timeOf = (ms) => new Date(ms).toLocaleTimeString("en-US", { timeZone: "America/Los_Angeles", hour: "numeric", minute: "2-digit" }).replace(/\s/g, " ");
const addDays = (date, n) => new Date(Date.parse(date + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
const cents = (n) => "$" + (n / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
const first = (name) => name.split(" ")[0];

async function onDay(shop, date) {
  const got = await shop.core("today", { date });
  assert.equal(got.ok, true);
  return got.bookings;
}

/* Somebody who still has to come, today or on one of the next days. */
async function coming(shop, fits) {
  for (let i = 0; i < 12; i += 1) {
    const row = (await onDay(shop, addDays(TODAY, i))).find((one) => one.status === "confirmed" && (!fits || fits(one, i)));
    if (row) return row;
  }
  throw new Error("nobody in the sample fits this walk");
}

async function goTo(shop, hash) {
  await shop.page.evaluate((to) => { location.hash = to; }, hash);
  await shop.page.waitForTimeout(120);
  await shop.quiet();
}

const rested = async (shop) => { await shop.page.waitForTimeout(150); await shop.quiet(); };
const key = (shop, name) => shop.page.locator(`[data-key="${name}"]`).filter({ visible: true }).last();
const press = async (shop, name) => { await key(shop, name).click(); await rested(shop); };
const pressRow = async (shop, name) => { await shop.page.locator(`[data-row="${name}"] .k-row__hit`).filter({ visible: true }).last().click(); await rested(shop); };
const firstTime = async (shop) => { const one = shop.page.locator(".k-time").filter({ visible: true }).first(); await one.waitFor(); const text = await one.innerText(); await one.click(); await rested(shop); return text; };

/* ---------- the calendar ---------- */

walk("calendar: a day as a list on the phone", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await shop.tap("Calendar");
  await shop.sees("Tuesday, January 5");
  await shop.slabSays("Add a booking");
  const rows = await onDay(shop, TODAY);
  for (const row of rows) await shop.page.locator(`[data-row="visit-${row.id}"]`).waitFor();
  assert.match(await key(shop, "day-2027-01-10").innerText(), /Closed/);
  await keep(shop, "calendar-phone");
  await press(shop, "day-2027-01-06");
  await shop.sees("Wednesday, January 6");
  await shop.tap("Later");
  await shop.sees("Wednesday, January 13");
  await press(shop, "go-today");
  await shop.sees("Tuesday, January 5");
  await shop.tap("Ben");
  assert.equal(await shop.page.locator('[data-row^="visit-"]').count(), rows.filter((row) => row.resourceId === "ben").length);
  await shop.tap("Everyone");
  await shop.tap("Other");
  for (const words of ["Who’s waiting", "Block time", "Close this day", "Pick a date"]) await shop.sees(words);
  await shop.tap("Pick a date");
  await shop.fill("Which day?", "2027-02-02");
  await shop.tap("Show it");
  await shop.sees("Tuesday, February 2");
});

walk("calendar: every size", async (t) => {
  for (const spec of [{ shop: "barber" }, { shop: "carcare", change: noQueue }, { shop: "restaurant" }, { shop: "spa" }]) {
    const shop = await t.open({ ...spec, path: "#/calendar" });
    for (const [width, height, root] of [[360, 740], [390, 844], [768, 1024], [1024, 768], [1180, 820], [1440, 900], [360, 800, 32]]) {
      await shop.resize(width, height, root);
      await shop.fits();
      if (width === 1024 || root) await keep(shop, "calendar-" + spec.shop + "-" + width + (root ? "-big" : ""));
    }
  }
});

walk("calendar: an opening on the phone starts the booking at its time", async (t) => {
  const shop = await t.open({ shop: "barber", path: "#/calendar" });
  await press(shop, "day-2027-01-07");
  const gap = shop.page.locator(".k-row.is-gap").first();
  const time = (await gap.locator(".k-row__left").innerText()).replace(/ [AP]M/, "");
  await gap.locator(".k-row__hit").click();
  await shop.quiet();
  await shop.tap("Haircut");
  await shop.sees(new RegExp("Thu " + time));
  await shop.sees("Who is it?");
});

walk("grid: a column each, a tap in the free time books it there", async (t) => {
  const shop = await t.open({ shop: "barber", ...DESK, path: "#/calendar" });
  const rows = await onDay(shop, TODAY);
  assert.equal(await shop.page.locator(".k-visit-box").count(), rows.filter((row) => row.status !== "no_show").length);
  await shop.page.locator(".k-grid__clock").waitFor();
  assert.deepEqual(await shop.page.locator(".k-grid__name:not(.k-grid__corner)").allInnerTexts(), ["Ana", "Ben"]);
  await shop.fits();
  await keep(shop, "grid-barber");
  await press(shop, "day-2027-01-07");
  const free = shop.page.locator(".k-free").first();
  await free.focus();
  const label = await free.getAttribute("aria-label");
  await shop.page.keyboard.press("Enter");
  await shop.quiet();
  await pressRow(shop, "service-cut");
  await shop.sees("Thu " + /open (\S+\s\S+) to/.exec(label)[1].replace(/\s/, " "));
  await keep(shop, "book-desktop");
  await shop.fits();
});

walk("grid: a long name does not break anything", async (t) => {
  const shop = await t.open({ shop: "barber", ...DESK });
  const start = Date.parse("2027-01-08T12:30:00-08:00");
  const made = await shop.core("booking.new", { lines: [{ id: "cut", qty: 1 }], slot: { start, resourceId: "ana" }, client: { name: "Maria Guadalupe Hernandez-Ortiz de la Fuente" }, pay: "none", source: "phone", idem: crypto.randomUUID() });
  const slot = made.ok ? made : await (async () => { const next = await shop.core("next", { lines: [{ id: "cut", qty: 1 }], count: 1 }); return shop.core("booking.new", { lines: [{ id: "cut", qty: 1 }], slot: { start: next.slots[0].start, resourceId: next.slots[0].resourceId }, client: { name: "Maria Guadalupe Hernandez-Ortiz de la Fuente" }, pay: "none", source: "phone", idem: crypto.randomUUID() }); })();
  assert.equal(slot.ok, true, JSON.stringify(slot));
  await goTo(shop, "#/calendar");
  await press(shop, "day-" + dateOf(slot.booking.start));
  await shop.fits();
  await keep(shop, "grid-long-name");
  await goTo(shop, "#/move/" + slot.booking.id);
  await shop.resize(360, 740);
  await shop.fits();
  await goTo(shop, "#/calendar");
  await shop.sees(/Hernandez-Ortiz/);
  await shop.fits();
});

walk("days: jobs over several days are bars on the desktop and two rows on the phone", async (t) => {
  const shop = await t.open({ shop: "carcare", change: noQueue, ...DESK, path: "#/calendar" });
  const calendar = await shop.core("calendar", { from: TODAY, to: addDays(TODAY, 13) });
  const jobs = calendar.bookings.filter((row) => /^bay/.test(row.resourceId) && row.status !== "no_show");
  assert.ok(jobs.length, "the sample has a job over days");
  for (const job of jobs) await key(shop, "job-" + job.id).waitFor();
  await keep(shop, "bays");
  await shop.fits();
  await key(shop, "job-" + jobs[0].id).click();
  await shop.quiet();
  assert.match(await shop.route(), new RegExp("visit/" + jobs[0].id));
  const job = jobs.find((row) => dateOf(row.start) > TODAY && dateOf(row.end) <= addDays(TODAY, 6)) || jobs[0];
  await shop.resize(390, 844);
  await goTo(shop, "#/calendar");
  await press(shop, "day-" + dateOf(job.start));
  await shop.sees(/Drops off/);
  await press(shop, "day-" + dateOf(job.end));
  await shop.sees(/Picks up/);
  await keep(shop, "days-phone");
});

walk("sessions: the starts, who is on them, and Check in", async (t) => {
  const shop = await t.open({ shop: "spa", path: "#/calendar" });
  const service = await shop.page.evaluate(() => CoreConsole.app.shop.services.find((one) => one.mode === "session").id);
  let made;
  for (let i = 0; i < 7 && !made; i += 1) {
    const got = await shop.core("slots", { lines: [{ id: service, qty: 2 }], date: addDays(TODAY, i) });
    const roomy = got.ok && got.slots.find((one) => one.left > 2); // one more place is sold below
    if (roomy) made = await shop.core("booking.new", { lines: [{ id: service, qty: 2 }], slot: { start: roomy.start }, client: { name: "Omar Reyes" }, pay: "none", source: "phone", idem: crypto.randomUUID() });
  }
  assert.equal(made && made.ok, true, JSON.stringify(made));
  const b = made.booking;
  await press(shop, "day-" + dateOf(b.start));
  await shop.tap("Today").catch(() => {});
  await goTo(shop, "#/calendar");
  await press(shop, "day-" + dateOf(b.start));
  await pressRow(shop, "start-" + service + "-" + b.start);
  await shop.sees("Omar Reyes");
  await shop.sees(/2 places/);
  await keep(shop, "sessions-phone");
  if (dateOf(b.start) === TODAY) {
    await press(shop, "here-" + b.id);
    await shop.sees("Omar is checked in.");
    assert.equal((await onDay(shop, TODAY)).find((row) => row.id === b.id).status, "arrived");
    await shop.tap("Undo");
    await shop.page.waitForTimeout(200);
    assert.equal((await onDay(shop, TODAY)).find((row) => row.id === b.id).status, "confirmed");
  }
  await shop.tap("Sell a place");
  await shop.sees("How many places?");
  await shop.sees("Who is it?");
  await goTo(shop, "#/calendar");
  await shop.resize(1440, 900);
  await shop.page.locator(".k-start").first().waitFor();
  await shop.fits();
  await keep(shop, "sessions-desktop");
});

walk("sessions: check somebody in on the desktop and take it back", async (t) => {
  const shop = await t.open({ site: "hot-cold", ...DESK, path: "#/calendar" });
  const row = (await onDay(shop, TODAY)).find((one) => one.status === "confirmed" && one.mode === "session");
  const read = async () => (await onDay(shop, TODAY)).find((one) => one.id === row.id).status;
  await press(shop, "here-" + row.id);
  await shop.sees(first(row.name) + " is checked in.");
  assert.equal(await read(), "arrived");
  await shop.tap("Undo");
  await shop.page.waitForTimeout(300);
  assert.equal(await read(), "confirmed");
});

/* ---------- add a booking ---------- */

walk("book: a client from the book, the next opening, five taps", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const someone = (await shop.core("clients", { q: "" })).rows.find((row) => row.name.length > 5 && !row.nextVisitAt);
  await shop.tap("Calendar");
  let taps = 0;
  const count = async (does) => { taps += 1; await does; };
  await count(shop.slab("Add a booking"));
  await shop.quiet();
  await count(shop.tap("Haircut"));
  await shop.fits();
  await count(firstTime(shop));
  await keep(shop, "book-who");
  await shop.fill("Name or phone", someone.name);
  await shop.page.waitForTimeout(500);
  await count(press(shop, "client-" + someone.id).catch(() => shop.tap(someone.name)));
  await shop.slabSays("Book " + first(someone.name));
  await keep(shop, "book-ready", { fullPage: true });
  await shop.fits();
  await count(shop.slab("Book " + first(someone.name)));
  await shop.sees(new RegExp(first(someone.name) + " is booked"));
  assert.ok(taps <= 5, taps + " taps");
  const id = (await shop.route()).split("/")[2];
  const got = await shop.core("booking.get", { id });
  assert.equal(got.booking.clientId, someone.id);
  assert.equal(got.booking.status, "confirmed");
  assert.equal(got.payments.length, 0);
});

walk("book: someone new, the box says what is wrong, nothing typed is lost", async (t) => {
  const shop = await t.open({ shop: "barber", path: "#/book" });
  await shop.tap("Skin fade");
  await shop.tap("Add to it");
  await shop.page.locator(".k-fold label").first().click();
  await shop.quiet();
  await firstTime(shop);
  await shop.tap("Someone new");
  await shop.fill("Name", "<img src=x onerror=alert(1)>");
  await shop.fill("Phone", "949 555 0144");
  await shop.slab("Book");
  await shop.sees(/letters in the name/);
  await shop.fits();
  await keep(shop, "book-error");
  await shop.fill("Name", "Steve Test");
  await shop.fill("Email", "not an address");
  await shop.slab("Book Steve");
  await shop.sees("That does not look like an email address.");
  await shop.fill("Email", "steve@example.com");
  await shop.slab("Book Steve");
  await shop.sees(/Steve is booked/);
  const got = await shop.core("booking.get", { id: (await shop.route()).split("/")[2] });
  assert.equal(got.booking.lines[0].options.length, 1);
  assert.equal(got.booking.contact.phone.replace(/\D/g, "").slice(-10), "9495550144");
});

walk("book: the deposit in cash goes through a slip, twice pressed is once booked", async (t) => {
  const shop = await t.open({ shop: "barber", path: "#/book" });
  await shop.tap("Haircut");
  await firstTime(shop);
  await shop.tap("Someone new");
  await shop.fill("Name", "Rosa Vega");
  await shop.tap(/Paid the deposit in cash/);
  await shop.slab("Book Rosa");
  await shop.page.locator(".k-slip__go").waitFor();
  const words = await shop.page.locator(".k-slip__go").textContent();
  assert.match(words, /^I have \$[\d.]+ in cash$/);
  await keep(shop, "book-slip");
  await shop.fits();
  await shop.page.waitForTimeout(680);
  await shop.page.locator(".k-slip__go").dblclick().catch(() => {});
  await shop.sees(/Rosa is booked/);
  await shop.tap("Done").catch(() => {});
  await rested(shop);
  const id = (await shop.route()).split("/")[2];
  const got = await shop.core("booking.get", { id });
  assert.equal(got.payments.length, 1);
  assert.equal("I have " + cents(got.booking.paid) + " in cash", words);
});

walk("book: a link for the deposit", async (t) => {
  const shop = await t.open({ shop: "barber", ...DESK, path: "#/book" });
  await pressRow(shop, "service-cut");
  await firstTime(shop);
  await shop.tap("Someone new");
  await shop.fill("Name", "Rosa Vega");
  await shop.fill("Email", "rosa@example.com");
  await shop.tap(/Send a link for the deposit/);
  await shop.slab("Book Rosa");
  await shop.sees("The link for Rosa");
  await keep(shop, "book-link");
  await shop.fits();
  await shop.tap("Done");
});

walk("book: any five minutes, and a time that does not fit says so", async (t) => {
  const shop = await t.open({ shop: "barber", path: "#/book" });
  await shop.tap("Haircut");
  await shop.tap("Another day");
  await press(shop, "day-2027-01-10");
  await shop.sees("Closed that day.");
  await press(shop, "day-2027-01-07");
  await shop.tap("Another time");
  await shop.fill("What time?", "03:00");
  await shop.tap("Use this time");
  await shop.sees(/is free then for 30 min\.|Nobody is free then/);
  await keep(shop, "book-another-day");
  await shop.fits();
  const calendar = await shop.core("calendar", { from: "2027-01-07", to: "2027-01-07" });
  const gap = await shop.page.evaluate(([got]) => CoreConsole.openings(got, "2027-01-07", CoreConsole.app.now(), 45)[0], [calendar]);
  const at = new Date(gap.start + 5 * MINUTE).toLocaleTimeString("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit" });
  await shop.fill("What time?", at);
  await shop.tap("Use this time");
  await shop.sees("Thu " + timeOf(gap.start + 5 * MINUTE));
});

walk("book: a longer service lets go of a time that is too short", async (t) => {
  const shop = await t.open({ shop: "barber" });
  let gap = null;
  let date = TODAY;
  for (let i = 0; i < 12 && !gap; i += 1) {
    date = addDays(TODAY, i);
    const calendar = await shop.core("calendar", { from: date, to: date });
    gap = await shop.page.evaluate(([got, day]) => CoreConsole.openings(got, day, CoreConsole.app.now(), 25).find((one) => one.minutes < 45 && one.start > CoreConsole.app.now()) || null, [calendar, date]);
  }
  assert.ok(gap, "the sample has an opening that is too short for a skin fade");
  await goTo(shop, "#/calendar");
  if (date > addDays(TODAY, 6)) await shop.tap("Later");
  await press(shop, "day-" + date);
  await pressRow(shop, "gap-" + gap.resourceId + "-" + gap.start);
  await shop.tap("Skin fade");
  await shop.sees(/doesn’t fit any more\. Pick another time\./);
  await keep(shop, "book-dropped");
});

walk("book: a walk-in from the day, with and without a name", async (t) => {
  // The first time of that week at which somebody in the shop is free right now.
  let shop = null;
  for (const time of ["2027-01-05T14:57", "2027-01-05T15:02", "2027-01-06T12:32", "2027-01-06T10:03", "2027-01-07T11:32"]) {
    shop = await t.open({ shop: "barber", at: time });
    if (await shop.page.locator(".k-row.is-gap").filter({ hasText: "Now" }).count()) break;
    shop = null;
  }
  assert.ok(shop, "nobody is free in any of these minutes");
  const today = await shop.page.evaluate(() => CoreConsole.app.today());
  const before = (await onDay(shop, today)).length;
  await shop.page.locator(".k-row.is-gap").filter({ hasText: "Now" }).first().locator(".k-row__hit").click();
  await shop.quiet();
  await shop.sees("Someone walked in");
  await shop.tap("Kids cut");
  await shop.slabSays("Check in the walk-in");
  await keep(shop, "walk-in");
  await shop.fits();
  await shop.slab("Check in the walk-in");
  await shop.sees("The walk-in is checked in.");
  const rows = await onDay(shop, today);
  assert.equal(rows.length, before + 1);
  assert.ok(rows.some((row) => row.source === "walk_in" && row.status === "arrived"));
});

walk("book: a van asks for the ZIP before the time, and the address after the name", async (t) => {
  const shop = await t.open({ shop: "carcare", change: noQueue, path: "#/book" });
  await shop.tap("Full detail");
  await shop.page.locator(".k-box label, .k-page label").first().waitFor();
  const size = shop.page.locator('[name^="variant-"], .k-page--book label').first();
  await size.click();
  await rested(shop);
  await shop.sees("Which ZIP?");
  await shop.seesNot("When?");
  await shop.fill("ZIP", "99999");
  await rested(shop);
  await shop.page.waitForTimeout(400);
  await keep(shop, "book-zip-out");
  assert.equal(await shop.page.locator(".k-time").count(), 0);
  await shop.fill("ZIP", "90802");
  await shop.page.waitForTimeout(400);
  await firstTime(shop);
  await shop.tap("Someone new");
  await shop.fill("Name", "Kim Doyle");
  await shop.fill("Email", "kim@example.com");
  await shop.fill("Make and model", "2021 Toyota Tacoma");
  await shop.slab("Book Kim");
  await shop.sees("Where should we come?");
  await shop.fill("Street and number", "12 Sample Street");
  await shop.fill("City", "Long Beach");
  await keep(shop, "book-van", { fullPage: true });
  await shop.fits();
  await shop.slab("Book Kim");
  await shop.sees(/Kim is booked/);
  const got = await shop.core("booking.get", { id: (await shop.route()).split("/")[2] });
  assert.equal(got.booking.address.line1, "12 Sample Street");
  assert.equal(got.booking.vehicle.model, "Tacoma");
  assert.equal(got.booking.vehicle.year, 2021);
});

walk("book: a job over days says when it is ready", async (t) => {
  const shop = await t.open({ shop: "carcare", change: noQueue, path: "#/book" });
  await shop.tap("Paint correction");
  const choice = shop.page.locator(".k-page--book fieldset label, .k-page--book .k-picks label").first();
  if (await choice.count() && !(await shop.page.locator(".k-time").count())) await choice.click();
  await shop.page.locator(".k-time").first().waitFor();
  assert.match(await shop.page.locator(".k-time").first().innerText(), /Ready /);
  await keep(shop, "book-days");
  await firstTime(shop);
  await shop.sees(/Drop off/);
  await shop.sees(/Pick up/);
  await shop.fits();
});

walk("book: a table for people, and a date for a caterer", async (t) => {
  const shop = await t.open({ shop: "restaurant", path: "#/book" });
  await shop.tap("Dinner");
  await shop.sees("How many people?");
  await press(shop, "party-4");
  await firstTime(shop);
  await shop.tap("Someone new");
  await shop.fill("Name", "Rivera");
  await keep(shop, "book-table", { fullPage: true });
  await shop.slab("Book Rivera");
  await shop.sees(/Rivera is booked/);
  const got = await shop.core("booking.get", { id: (await shop.route()).split("/")[2] });
  assert.equal(got.booking.partySize, 4);
  await goTo(shop, "#/book");
  await shop.tap("Catering");
  await shop.fill("How many", "5");
  await shop.page.keyboard.press("Tab");
  await shop.sees(/From \d+ to \d+/);
  await shop.fill("How many", "40");
  await shop.page.keyboard.press("Tab");
  await rested(shop);
  await shop.fill("ZIP", "90802");
  await shop.page.waitForTimeout(400);
  const words = await firstTime(shop);
  assert.match(words, /\w{3}, Jan \d+/);
  await keep(shop, "book-catering");
  await shop.fits();
});

walk("book: a spa asks its length and its question", async (t) => {
  const shop = await t.open({ shop: "spa", path: "#/book" });
  await shop.tap(/assage/);
  await shop.sees(/: choose one\./);
  await shop.page.locator(".k-page--book fieldset label, .k-page--book .k-picks label, .k-page--book label.k-pick").first().click();
  await rested(shop);
  await firstTime(shop);
  await shop.tap("Someone new");
  await shop.fill("Name", "Dana Fox");
  await keep(shop, "book-spa", { fullPage: true });
  await shop.slab("Book Dana");
  await shop.sees("Ask them this one.");
  await shop.fits();
});

walk("book: the same again after a visit that is done", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const row = (await onDay(shop, TODAY)).find((one) => one.status === "done" && one.clientId && one.lines.some((line) => line.id !== "kids"));
  await goTo(shop, "#/visit/" + row.id);
  await shop.slab("Book " + first(row.name) + " again");
  await shop.quiet();
  await shop.sees("Tuesday, February 2");
  await shop.sees(row.lines[0].name);
  await firstTime(shop);
  await shop.slab("Book " + first(row.name) + ", Tue, Feb 2");
  await shop.sees(/ is booked, Tue, Feb 2/);
  const got = await shop.core("booking.get", { id: (await shop.route()).split("/")[2] });
  assert.equal(got.booking.clientId, row.clientId);
  assert.equal(got.booking.resourceId, row.resourceId);
});

/* ---------- move, change, again ---------- */

walk("move: on the phone, and put back", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const row = await coming(shop, (one, i) => i > 0);
  await goTo(shop, "#/move/" + row.id);
  await shop.sees("Move " + first(row.name));
  await shop.fits();
  await firstTime(shop);
  await keep(shop, "move-phone");
  await shop.slab("Move " + first(row.name) + " to ");
  await shop.sees(new RegExp(first(row.name) + " is moved to"));
  const moved = (await shop.core("booking.get", { id: row.id })).booking;
  assert.notEqual(moved.start, row.start);
  await shop.tap("Put it back");
  await shop.page.waitForTimeout(300);
  assert.equal((await shop.core("booking.get", { id: row.id })).booking.start, row.start);
});

walk("move: on the grid only the times that fit can be tapped", async (t) => {
  const shop = await t.open({ shop: "barber", ...DESK });
  const row = await coming(shop, (one, i) => i > 0);
  await goTo(shop, "#/move/" + row.id);
  await press(shop, "day-2027-01-08");
  const fits = shop.page.locator(".k-fits");
  await fits.first().waitFor();
  assert.equal(await shop.page.locator(".k-visit-box").evaluateAll((all) => all.filter((one) => one.matches("button")).length), 0);
  await fits.first().click();
  await rested(shop);
  await shop.sees(/Move .+ to .+ with .+\? /);
  await keep(shop, "move-grid");
  await shop.fits();
  await shop.slab("Move " + first(row.name));
  await shop.sees(/is moved to/);
  assert.equal(dateOf((await shop.core("booking.get", { id: row.id })).booking.start), "2027-01-08");
});

walk("move: somebody was faster", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const row = await coming(shop, (one, i) => i > 0);
  await goTo(shop, "#/move/" + row.id);
  await firstTime(shop);
  const slot = await shop.page.evaluate(() => { const on = document.querySelector(".k-time[aria-pressed=true]"); const [, start, id] = /slot-(\d+)-(.*)/.exec(on.dataset.key); return { start: Number(start), resourceId: id }; });
  await shop.core("block.add", { resourceId: slot.resourceId, start: slot.start, end: slot.start + 15 * MINUTE });
  await shop.slab("Move " + first(row.name));
  await shop.sees(/taken|not free|no longer/i);
  assert.equal((await shop.core("booking.get", { id: row.id })).booking.start, row.start);
  await keep(shop, "move-taken");
  await shop.page.locator(".k-time").first().waitFor();
});

walk("change: something on top, with the new price from the core", async (t) => {
  const shop = await t.open({ shop: "barber" });
  let row = null;
  for (let i = 1; i < 12 && !row; i += 1) {
    for (const one of await onDay(shop, addDays(TODAY, i))) {
      if (one.status !== "confirmed" || !one.lines.some((line) => line.id === "cut" || line.id === "fade")) continue;
      row = one;
      break;
    }
  }
  await goTo(shop, "#/change/" + row.id);
  await shop.sees("Change what " + first(row.name) + " is having");
  await shop.tap("Add to it");
  const box = shop.page.locator(".k-fold label").last();
  await box.click();
  await rested(shop);
  await shop.sees("What it comes to");
  await keep(shop, "change", { fullPage: true });
  await shop.fits();
  const total = await shop.page.locator(".k-bill dd").last().innerText();
  await shop.slab("Change it for " + first(row.name));
  await shop.sees("Changed.");
  const after = (await shop.core("booking.get", { id: row.id })).booking;
  assert.notEqual(after.lines[0].options.length, row.lines[0].options.length);
  assert.equal(cents(after.quote.totalCents), total);
});

walk("again: every so many weeks, and what did not work", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const row = await coming(shop, (one, i) => i > 0);
  await shop.core("block.add", { resourceId: row.resourceId, start: row.start + 14 * DAY - 30 * MINUTE, end: row.start + 14 * DAY + 60 * MINUTE });
  await goTo(shop, "#/repeat/" + row.id);
  await press(shop, "weeks-2");
  await press(shop, "count-3");
  await keep(shop, "again");
  await shop.fits();
  await shop.slab("Book 3 more for " + first(row.name));
  await shop.sees("These did not work");
  await shop.sees("Another time");
  await keep(shop, "again-made");
  await shop.fits();
});

/* ---------- time off, a day that closes ---------- */

walk("block: people are booked then, then around them, and open again", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const row = await coming(shop, (one, i) => i > 0 && one.resourceId === "ana");
  const date = dateOf(row.start);
  const clock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit" });
  await goTo(shop, "#/block");
  await shop.tap("Ana");
  await shop.fill("Which day?", date);
  await shop.fill("From", clock(row.start));
  await shop.fill("To", clock(row.start + 15 * MINUTE));
  await shop.slab("Block this time");
  await shop.sees(/1 person is booked then\. Move them first, or block around them\./);
  await shop.sees(row.name);
  await keep(shop, "block-refused");
  await shop.fits();
  let far = addDays(TODAY, 40);
  while (new Date(far + "T00:00:00Z").getUTCDay() < 2) far = addDays(far, 1);
  await shop.fill("Which day?", far);
  await shop.fill("From", "13:00");
  await shop.fill("To", "12:00");
  await shop.slab("Block this time");
  await shop.sees("The end has to be after the start.");
  await shop.fill("To", "13:30");
  await shop.fill("What for?", "Lunch");
  await shop.slab("Block this time");
  await shop.sees(/Ana is blocked/);
  await goTo(shop, "#/calendar");
  await shop.sees("Time off, Ana");
  await keep(shop, "block-made");
  await shop.tap("Open it again");
  await shop.sees("Ana can be booked then again.");
  assert.equal((await shop.core("calendar", { from: far, to: far })).blocks.length, 0);
});

async function busyDay(shop, who) {
  for (let i = 1; i < 12; i += 1) {
    const date = addDays(TODAY, i);
    const rows = (await onDay(shop, date)).filter((one) => one.status === "confirmed" && dateOf(one.start) === date && (!who || one.resourceId === who));
    if (rows.length > 1) return { date, rows };
  }
  throw new Error("no busy day in the sample");
}

/* Ana is off. The same day with Ben is another time too. */
async function isElsewhere(shop, row, date) {
  const { booking } = await shop.core("booking.get", { id: row.id });
  assert.ok(dateOf(booking.start) !== date || booking.resourceId !== "ana", row.name + " is still with Ana on " + date);
}

walk("close: keep them, and the calendar says who still comes", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const { date, rows } = await busyDay(shop);
  await goTo(shop, "#/close-day/" + date);
  await shop.tap("Everyone");
  await shop.sees(new RegExp(rows.length + " people are booked\\."));
  await keep(shop, "close");
  await shop.fits();
  await shop.tap("Keep them, just stop new ones");
  await shop.sees(new RegExp("is closed to new bookings\\. " + rows.length + " people are still coming\\."));
  await shop.sees(new RegExp(rows.length + " people are still booked"));
  await keep(shop, "close-kept");
  assert.equal((await shop.core("slots", { lines: [{ id: "cut", qty: 1 }], date })).slots.length, 0);
});

walk("close: move everybody, each with another time", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const { date, rows } = await busyDay(shop, "ana");
  await goTo(shop, "#/close-day/" + date);
  await shop.tap("Ana");
  await shop.tap("Move them to another day");
  await shop.page.locator(".k-slab__say").filter({ hasText: /^Move (all|\w+)/ }).waitFor({ timeout: 15000 });
  await shop.sees(/Now /);
  await keep(shop, "close-move", { fullPage: true });
  await shop.fits();
  await press(shop, "move-change-" + rows[0].id);
  await shop.page.locator("dialog[open] .k-time").first().waitFor();
  await keep(shop, "close-move-change");
  await shop.fits();
  await shop.page.waitForTimeout(450);
  await shop.page.locator("dialog[open] .k-time").last().click();
  await rested(shop);
  await shop.slab("Move all " + rows.length);
  await shop.sees("Everyone has another time, and an email that says so.");
  await keep(shop, "close-moved");
  for (const row of rows) await isElsewhere(shop, row, date);
  await shop.slab("Done");
});

walk("close: leaving the screen does not stop the moving", async (t) => {
  const shop = await t.open({ shop: "barber" });
  const { date, rows } = await busyDay(shop, "ana");
  await goTo(shop, "#/close-day/" + date);
  await shop.tap("Ana");
  await shop.tap("Move them to another day");
  await shop.page.locator(".k-slab__say").filter({ hasText: /^Move all/ }).waitFor({ timeout: 15000 });
  await shop.slab("Move all " + rows.length);
  await shop.page.evaluate(() => { location.hash = "#/clients"; });
  await shop.page.waitForTimeout(2500);
  for (const row of rows) await isElsewhere(shop, row, date);
});

walk("close: cancel everybody and give everything back, through a slip with every name", async (t) => {
  const shop = await t.open({ shop: "barber", ...DESK });
  const { date, rows } = await busyDay(shop);
  const wanted = await shop.core("day.close", { date, then: "cancel", preview: true });
  await goTo(shop, "#/close-day/" + date);
  await pressRow(shop, "all");
  await pressRow(shop, "cancel");
  const button = "Cancel " + rows.length + " visits" + (wanted.returnsCents ? " and return " + cents(wanted.returnsCents) : "");
  await shop.page.locator(".k-slip__go").waitFor();
  for (const row of rows) assert.ok((await shop.slipText()).includes(row.name));
  await keep(shop, "close-cancel");
  await shop.fits();
  await shop.charge(button);
  await shop.sees("Type a reason. It goes into the email.");
  assert.equal((await onDay(shop, date)).filter((one) => one.status === "confirmed").length, rows.length);
  await shop.fill("Why?", "A pipe broke");
  await shop.charge(button);
  await shop.page.locator(".k-slip__answer").filter({ hasText: /./ }).waitFor();
  await rested(shop);
  await keep(shop, "close-cancelled");
  assert.equal((await onDay(shop, date)).filter((one) => one.status === "confirmed").length, 0);
});

walk("close: a day nobody is booked on", async (t) => {
  const shop = await t.open({ shop: "barber" });
  let date = addDays(TODAY, 80);
  while ((await onDay(shop, date)).length || [0, 1].includes(new Date(date + "T00:00:00Z").getUTCDay())) date = addDays(date, 1);
  await goTo(shop, "#/close-day/" + date);
  await shop.tap("Everyone");
  await shop.sees("Nobody is booked. Nothing has to be moved.");
  await shop.slab("Close ");
  await shop.sees(/is closed to new bookings\./);
});

/* ---------- who is waiting ---------- */

walk("waits: who asked, what is free now, and off the list", async (t) => {
  const shop = await t.open({ shop: "barber" });
  await goTo(shop, "#/waits");
  const waits = (await shop.core("waits", {})).waits;
  await keep(shop, "waits", { fullPage: true });
  await shop.fits();
  assert.ok(waits.length, "the sample has somebody waiting");
  const free = waits.find((one) => one.slots.length);
  if (free) {
    await press(shop, "wait-book-" + free.id);
    await shop.sees("Who is it?");
    await shop.slabSays("Book " + first(free.name));
    await goTo(shop, "#/waits");
  }
  await press(shop, "wait-off-" + waits[0].id);
  await shop.sees(/off the list\./);
  assert.ok(!(await shop.core("waits", {})).waits.some((one) => one.id === waits[0].id));
});

/* ---------- the road ---------- */

walk("stops: on my way, here, the bill", async (t) => {
  const shop = await t.open({ shop: "carcare", change: noQueue, at: "2027-01-05T08:30" });
  const rows = (await onDay(shop, TODAY)).filter((one) => /^van/.test(one.resourceId));
  const next = rows.find((one) => one.status === "confirmed");
  await shop.sees(next.name);
  await shop.sees(next.address.line1);
  assert.equal(await shop.page.locator(".k-road__ring").count(), rows.length);
  assert.match(await shop.page.locator(".k-slab a").filter({ hasText: "Directions" }).getAttribute("href"), /^https:\/\/maps\.google\.com\/\?q=/);
  await shop.fits();
  await shop.slab("On my way to " + first(next.name));
  await shop.sees("How long?");
  await keep(shop, "stops-minutes");
  await shop.fits();
  await shop.page.waitForTimeout(450);
  await shop.page.locator("dialog[open] button").filter({ hasText: /^20/ }).first().click();
  await shop.sees(/in 20 seconds: about 20 minutes\./);
  await shop.slab("I’m here");
  await shop.sees("You are at " + first(next.name) + "’s.");
  await shop.slabSays("Check out " + first(next.name));
  await keep(shop, "stops-here");
  await shop.fits();
});

walk("stops: every size", async (t) => {
  for (const [width, height, root] of [[360, 740], [768, 1024], [1024, 768], [1440, 900], [360, 800, 32]]) {
    const shop = await t.open({ shop: "carcare", change: noQueue, at: "2027-01-05T08:30", width, height, root, touch: width < 1024 });
    await shop.sees("Rain day");
    await shop.fits();
    if (root || width === 1440) await keep(shop, "stops-" + width + (root ? "-big" : ""));
  }
});

walk("stops: a rain day moves the van's people", async (t) => {
  const shop = await t.open({ shop: "carcare", change: noQueue, at: "2027-01-05T07:30" });
  const rows = (await onDay(shop, TODAY)).filter((one) => /^van/.test(one.resourceId) && one.status === "confirmed");
  await shop.tap("Rain day");
  await shop.sees("Van 1");
  await shop.sees(/booked\./);
  await keep(shop, "rain");
  await shop.fits();
  await shop.tap("Move them to another day");
  await shop.page.locator(".k-slab__say").filter({ hasText: /^(Move|Done)/ }).waitFor({ timeout: 15000 });
  await keep(shop, "rain-plan", { fullPage: true });
  await shop.slab("Move");
  await shop.sees("Everyone has another time, and an email that says so.");
  for (const row of rows) assert.notEqual(dateOf((await shop.core("booking.get", { id: row.id })).booking.start), TODAY);
});

/* ---------- the room ---------- */

/* A dining room with walls, benches, stools and a bar, as one of the sites has it. */
const damson = (() => {
  const box = {};
  new Function("window", "self", "globalThis", fs.readFileSync(path.resolve(CORE, "..", "the-room", "shop.js"), "utf8"))(box, box, box);
  const shop = JSON.parse(JSON.stringify(box.SHOP));
  delete shop.words;     // the words of its page, not of the console
  return shop;
})();

/* Eight tables in feet, without chairs and walls, so that some of them are always free. */
const inFeet = (one) => {
  const table = one.resources.find((r) => r.kind === "table");
  one.resources = one.resources.filter((r) => r.kind !== "table").concat(Array.from({ length: 8 }, (_, i) => ({
    ...table, id: "t" + (i + 1), name: "Table " + (i + 1), seats: { min: 1, max: 4 }, plan: { x: 3 + (i % 4) * 4.6, y: 5 + Math.floor(i / 4) * 9, w: 3, h: 3, round: i % 2 === 1 }
  })));
  one.services.filter((r) => r.mode === "table").forEach((r) => { delete r.resources; r.partyMax = 4; });
  one.seed = { ...one.seed, busy: 0.4 }; // some tables have to be free to move to
  one.room = { w: 30, h: 22, door: { x: 12, y: 0, side: "top" }, marks: [{ x: 22, y: 2, w: 6, h: 16, name: "Kitchen" }] };
};

walk("tables: the list on the phone, where there is no plan", async (t) => {
  const shop = await t.open({ shop: "restaurant" });
  await shop.sees("Tuesday, January 5");
  await shop.seesNot("See the room");
  await shop.fits();
  await keep(shop, "tables-list", { fullPage: true });
  const rows = (await onDay(shop, TODAY)).filter((one) => one.mode === "table");
  for (const row of rows.filter((one) => ["confirmed", "arrived"].includes(one.status))) await shop.page.locator(`[data-row="party-${row.id}"]`).waitFor();
});

walk("tables: seat, clear and undo by touch", async (t) => {
  const shop = await t.open({ shop: damson, at: "2027-01-05T18:40" });
  const read = async (id) => (await onDay(shop, TODAY)).find((one) => one.id === id).status;
  const rows = (await onDay(shop, TODAY)).filter((one) => one.mode === "table");
  const next = rows.find((one) => one.status === "confirmed");
  await shop.slab("Seat ");
  await shop.sees(new RegExp(next.name.replace(/[.]/g, "\\.") + ", " + next.partySize + ", at table"));
  assert.equal(await read(next.id), "arrived");
  await keep(shop, "tables-seated");
  await shop.tap("Undo");
  await shop.page.waitForTimeout(300);
  assert.equal(await read(next.id), "confirmed");
  await shop.tap("See the room");
  const sitting = rows.find((one) => one.status === "arrived" && !one.dueCents);
  await press(shop, "table-" + sitting.resourceId);
  await shop.slab(sitting.resourceName + " is clear");
  await shop.sees(sitting.resourceName + " is clear.");
  assert.equal(await read(sitting.id), "done");
  await shop.tap("Undo");
  await shop.page.waitForTimeout(400);
  assert.equal(await read(sitting.id), "arrived");
});

walk("tables: the room, a party to another table, and moved again while they sit", async (t) => {
  const shop = await t.open({ shop: "restaurant", change: inFeet, ...DESK });
  const read = async () => (await onDay(shop, TODAY)).filter((one) => one.mode === "table");
  const rows = await read();
  assert.equal(await shop.page.locator(".k-table-box").count(), 8);
  await shop.fits();
  await keep(shop, "room-feet");
  const calendar = await shop.core("calendar", { from: TODAY, to: TODAY });
  const freeFor = (party) => calendar.resources.filter((one) => /^t\d$/.test(one.id) && one.id !== party.resourceId && !calendar.bookings.some((row) => row.resourceId === one.id && row.id !== party.id && row.status !== "no_show" && (row.status === "arrived" || (row.start < party.end && row.end > party.start))));
  const party = rows.find((one) => one.status === "confirmed" && freeFor(one).length > 1);
  assert.ok(party, "somebody in the sample could sit at two other tables");
  const [other, third] = freeFor(party);
  await pressRow(shop, "party-" + party.id);
  await shop.sees(new RegExp("Tap a table for " + party.name.replace(/[.]/g, "\\.") + ", " + party.partySize));
  await keep(shop, "room-chosen");
  await key(shop, "table-" + other.id).click();
  await shop.sees(new RegExp(", at table " + other.id.slice(1) + "\\."));
  let now = (await read()).find((one) => one.id === party.id);
  assert.equal(now.status + " " + now.resourceId, "arrived " + other.id);
  await rested(shop);
  await key(shop, "table-" + other.id).click();
  await rested(shop);
  await key(shop, "table-" + third.id).click();
  await shop.sees(new RegExp(", at table " + third.id.slice(1) + "\\."));
  now = (await read()).find((one) => one.id === party.id);
  assert.equal(now.status + " " + now.resourceId, "arrived " + third.id);
  await shop.fits();
});

walk("tables: someone walks in and sits at a free table", async (t) => {
  let shop = null;
  let table = null;
  for (const at of ["2027-01-05T11:20", "2027-01-06T15:02"]) {
    shop = await t.open({ shop: "restaurant", change: inFeet, at, ...DESK });
    table = await shop.page.evaluate(async () => {
      const now = CoreConsole.app.now();
      const day = CoreConsole.app.today();
      return (CoreConsole.openings(await CoreConsole.app.core.admin("calendar", { from: day, to: day }), day, now, 95).find((one) => one.start <= now + 300000) || {}).resourceId;
    });
    if (table) break;
  }
  assert.ok(table, "a table is free long enough");
  await press(shop, "table-" + table);
  await shop.sees(new RegExp("^Table " + table.slice(1) + " is free"));
  await keep(shop, "room-free");
  await shop.fits();
  await press(shop, "count-3");
  await shop.slab("Walk-in, 3");
  await shop.sees(/Walk-in, 3, at table/);
  const today = await shop.page.evaluate(() => CoreConsole.app.today());
  assert.ok((await onDay(shop, today)).some((one) => one.resourceId === table && one.status === "arrived" && one.source === "walk_in" && one.partySize === 3));
  await shop.fits();
});

walk("tables: the room by touch, and at every size", async (t) => {
  const shop = await t.open({ shop: damson, at: "2027-01-05T18:40" });
  await shop.tap("See the room");
  for (const [width, height, root] of [[360, 740], [390, 844], [768, 1024], [1024, 768], [1180, 820], [360, 800, 32]]) {
    await shop.resize(width, height, root);
    await shop.fits();
    if (root || width === 1024 || width === 768) await keep(shop, "room-" + width + (root ? "-big" : ""));
  }
  const sizes = await shop.page.locator(".k-table-box").evaluateAll((all) => all.map((one) => { const box = one.getBoundingClientRect(); return Math.min(box.width, box.height); }));
  assert.ok(Math.min(...sizes) >= 48, "a table of " + Math.min(...sizes) + " px");
  await shop.resize(390, 844);
  const rows = await onDay(shop, TODAY);
  const sitting = rows.find((one) => one.status === "arrived");
  await key(shop, "table-" + sitting.resourceId).click();
  await rested(shop);
  await shop.sees(new RegExp("Table \\d+, \\d+ min\\."));
  await shop.tap("Open their visit");
  assert.match(await shop.route(), new RegExp(sitting.id));
});

/* ---------- real shops ---------- */

walk("real shops: the calendar and a booking open without a fault", async (t) => {
  for (const site of ["route", "paint-code", "hot-cold", "over-the-coals"]) {
    const shop = await t.open({ site });
    await goTo(shop, "#/calendar");
    await shop.fits();
    await keep(shop, "real-" + site + "-phone");
    await goTo(shop, "#/book");
    await shop.fits();
    await shop.resize(1440, 900);
    await goTo(shop, "#/calendar");
    await shop.fits();
    await keep(shop, "real-" + site);
  }
});

await run(import.meta.url);
