/* The sample activity a demo opens with (seed.js): that it is there, that it keeps
   the shop's own rules, that it is the same all day, and that every button of the
   console works on it.

   Run: node --test test/seed.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import { start } from "./harness.mjs";
import { quick } from "./pace.mjs";
import { barber, carcare, restaurant, spa, all } from "./shops.mjs";

await import("../seed.js");

const HOUR = 3600000;
const DAY = 24 * HOUR;
const TUESDAY = "2027-01-05 13:10"; // every test shop is open
const TRADES = Object.keys(all);

const Seed = () => globalThis.CoreSeed;
const Engine = () => globalThis.CoreEngine;

async function seeded(shop, at) {
  const rig = await start(shop, { at: at || TUESDAY, demo: true });
  rig.made = await Seed().fill(rig.ctx(rig.system));
  assert.equal(rig.made.filled, true);
  return rig;
}

/* The same shop at the usual moment, filled once for all the tests that only look at it. */
const looked = new Map();
function lookAt(trade) {
  if (!looked.has(trade)) looked.set(trade, seeded(all[trade]()));
  return looked.get(trade);
}

const sum = (list, pick) => list.reduce((total, one) => total + pick(one), 0);
const dayOf = (rig, ms) => Engine().time.parts(ms, rig.config.tz).date;
const serviceOf = (rig, booking) => rig.config.services.find((one) => one.id === booking.lines[0].id);

/* A demo does not open with trouble. What a good day has too, like little left on the shelf, is not trouble. */
async function troubles(rig) {
  const usual = ["stock_low", "wait", "form_missing", "hold_lapsing"];
  return (await rig.ok("admin.today", {}, rig.owner)).alerts.filter((one) => !usual.includes(one.kind));
}

/* A copy of the test shop as a preview of a real one. */
function preview(shop) {
  return Object.assign(shop, { preview: true });
}

/* The biggest shop we would show: eight chairs, open every day, and full. */
function big() {
  const shop = barber();
  shop.hours = { 0: ["09:00", "20:00"], 1: ["09:00", "20:00"], 2: ["09:00", "20:00"], 3: ["09:00", "20:00"], 4: ["09:00", "20:00"], 5: ["09:00", "20:00"], 6: ["09:00", "20:00"] };
  shop.resources = ["one", "two", "three", "four", "five", "six", "seven", "eight"].map((id) => ({ id, kind: "staff", name: "Chair " + id }));
  delete shop.services.find((one) => one.id === "shave").resources;
  shop.seed = { busy: 0.9, clients: 60, gifts: 20, waits: 6 };
  return shop;
}

/* ---------- when it may run ---------- */

test("only a demo is filled, and only an empty one", async () => {
  const live = await start(barber());
  await assert.rejects(() => Seed().fill(live.ctx(live.system)), /only for a demo/);
  assert.equal((await live.rows("clients")).length, 0);
  const rig = await seeded(barber());
  const before = (await rig.rows("bookings")).length;
  assert.deepEqual(await Seed().fill(rig.ctx(rig.system)), { filled: false, made: {} });
  assert.equal((await rig.rows("bookings")).length, before);
  // Someone who booked is never mixed with sample people.
  const used = await start(barber(), { demo: true });
  await used.store.insert("clients", { name: "Pat Sample", email: "pat@example.com", email_lc: "pat@example.com" });
  assert.equal((await Seed().fill(used.ctx(used.system))).filled, false);
});

test("a full shop is made in the time of forty yardsticks, about 400 ms", async () => {
  const shops = Object.assign({}, all, { big });
  for (const name of Object.keys(shops)) {
    // A yardstick is about 10 ms of work (pace.mjs), so that a busy machine does not change the answer.
    const rig = await quick("seed " + name, 40, async () => {
      const one = await start(shops[name](), { at: TUESDAY, demo: true });
      await Seed().fill(one.ctx(one.system));
      return one;
    });
    const rows = await Promise.all(Object.keys(globalThis.CoreTables.tables).map((table) => rig.rows(table)));
    // What the store writes on the device: it leaves out what is empty.
    const size = Math.round(JSON.stringify(rows, (key, value) => (value === null || key === "shop_id" ? undefined : value)).length / 1024);
    // A phone keeps about 5 MB for a site.
    assert.ok(size < 2500, name + " is " + size + " KB");
    await rig.check();
  }
});

/* ---------- the same all day ---------- */

test("the same shop on the same day gets the same activity, whatever the hour", async () => {
  for (const trade of TRADES) {
    const [first, again, evening] = [await lookAt(trade), await seeded(all[trade]()), await seeded(all[trade](), "2027-01-05 21:50")];
    for (const table of Object.keys(globalThis.CoreTables.tables)) {
      const mine = (rows) => rows.filter((row) => table !== "staff" || row.id.startsWith("sf_")); // the rig has two people of its own
      assert.deepEqual(mine(await again.rows(table)), mine(await first.rows(table)), trade + ": " + table);
    }
    const plan = async (rig) => (await rig.rows("bookings", {}, { order: "id" })).map((row) => [row.id, row.ref, row.client_id, row.start_at, row.end_at, row.resource_id, row.lines, row.quote.totalCents, row.contact]).sort();
    assert.deepEqual(await plan(evening), await plan(first), trade + ": the same visits at noon and at night");
    assert.deepEqual(await plan(await seeded(all[trade](), "2027-01-05 00:05")), await plan(first), trade + ": and just after midnight");
    const people = async (rig) => (await rig.rows("clients")).map((row) => [row.id, row.name, row.tags, row.prefs]).sort();
    assert.deepEqual(await people(evening), await people(first));
    const other = await seeded(all[trade](), "2027-01-06 13:10");
    assert.notDeepEqual((await plan(other)).map((row) => row[3]), (await plan(first)).map((row) => row[3]), trade + ": another day is another plan");
    // Whoever is signed in stays signed in when the demo starts again another day.
    assert.deepEqual((await other.rows("staff", { email: "owner@example.com" })).map((row) => row.id), (await first.rows("staff", { email: "owner@example.com" })).map((row) => row.id));
  }
});

/* ---------- nobody real, nothing sent ---------- */

test("every row says it is a sample, and nobody in it is real", async () => {
  for (const trade of TRADES) {
    const rig = await lookAt(trade);
    const tables = globalThis.CoreTables.tables;
    let marked = 0;
    for (const table of Object.keys(tables)) {
      for (const row of await rig.rows(table)) {
        if (!("sample" in row)) continue;
        marked += 1;
        assert.equal(row.sample, true, trade + ": " + table + " " + row.id);
      }
    }
    assert.ok(marked > 100);
    const people = await rig.rows("clients");
    assert.equal(new Set(people.map((row) => row.name)).size, people.length, "no name twice");
    assert.equal(new Set(people.map((row) => row.email)).size, people.length, "no email twice");
    const names = new Set(people.map((row) => row.name.split(" ")[0]));
    assert.ok(names.size > 30, "the names are varied");
    const everything = JSON.stringify(await Promise.all(Object.keys(tables).map((table) => rig.rows(table))));
    for (const email of everything.match(/[\w.+-]+@[\w.-]+/g)) assert.match(email, /@example\.com$/);
    for (const row of people) assert.match(row.phone, /^555-01\d\d$/);
    // The gateway was never asked, and a payment holds a brand and four digits, never a key of a payment service.
    for (const row of await rig.rows("payments")) {
      assert.equal(row.intent_id, null);
      if (["pay", "saved", "hold", "setup"].includes(row.mode)) assert.ok(row.card_brand && /^\d{4}$/.test(row.card_last4), row.id);
    }
    assert.equal(rig.mail.length, 0);
    for (const card of await rig.rows("cards")) assert.match(card.pm, /^sample_/);
    await rig.check();
  }
});

test("a preview of a real shop: sample client 1 and so on, and no word the shop did not write", async () => {
  for (const trade of TRADES) {
    const rig = await seeded(preview(all[trade]()));
    for (const row of await rig.rows("clients")) {
      assert.match(row.name, /^Sample client \d+$/);
      if (row.summary) assert.equal(row.summary, "Sample summary");
      for (const tag of row.tags) assert.equal(tag, "sample");
    }
    for (const table of ["bookings", "orders"]) {
      for (const row of await rig.rows(table)) {
        assert.match(row.contact.name, /^Sample client \d+$/);
        for (const field of ["note", "visit_notes", "cancel_reason"]) if (row[field]) assert.match(row[field], /^Sample /);
        for (const extra of row.extras || []) assert.equal(extra.name, "Sample extra");
        for (const value of Object.values(row.visit_data || {})) if (typeof value === "string") assert.match(value, /^(Sample|SMPL)/);
        if (row.vehicle) assert.equal(row.vehicle.make, "Sample");
      }
    }
    for (const row of await rig.rows("client_notes")) assert.match(row.body, /^Sample note/);
    for (const row of await rig.rows("vouchers")) if (row.message) assert.equal(row.message, "Sample message");
    for (const row of await rig.rows("refunds")) assert.ok(["Sample reason", "cancelled"].includes(row.reason));
    for (const row of await rig.rows("reservations", { kind: "block" })) assert.equal(row.note, "Sample time off");
    // Nothing bad is said about a made-up person of a real shop, and none of the shop's photos shows one.
    assert.equal((await rig.rows("photos")).length, 0);
    assert.equal((await rig.rows("bookings", { status: "no_show" })).length, 0);
    for (const row of await rig.rows("bookings", { status: "cancelled" })) assert.ok(row.quote.outcome.free && row.quote.outcome.feeCents === 0);
    for (const row of await rig.rows("payments")) assert.ok(!row.kind.startsWith("fee_") && row.disputed === false && row.status !== "failed", row.kind);
    for (const row of await rig.rows("refunds")) assert.ok(row.by_staff ? row.reason === "Sample reason" : row.reason === "cancelled");
    for (const row of (await rig.rows("form_answers")).concat(await rig.rows("bookings"))) {
      const form = row.form_id ? rig.config.forms.find((one) => one.id === row.form_id) : { fields: rig.config.questions || [] };
      for (const field of form.fields) if (field.type === "check" && !field.required) assert.ok(!(row.answers || {})[field.id], "no illness is made up");
    }
    // What they paid is what the shop asks today.
    for (const row of (await rig.rows("bookings", { status: "done" })).filter((one) => !one.quote.creditUsed && one.source === "site").slice(0, 25)) {
      const today = Engine().quote(rig.config, { kind: "booking", lines: row.lines, partySize: row.party_size, slot: { start: row.start_at, resourceId: row.resource_id }, postal: row.address ? row.address.postal : undefined }, { nowMs: row.created_at });
      assert.equal(today.totalCents, row.quote.totalCents);
    }
    await rig.check();
    // The line and the orders that come later are samples by number too.
    await minutes(rig, 15);
    for (const row of await rig.rows("orders")) assert.match(row.contact.name, /^Sample client \d+$/);
    for (const row of await rig.rows("shops")) for (const entry of row.live_queue.entries) assert.match(entry.label, /^Sample car \d+$/);
  }
});

/* ---------- the shop's own rules ---------- */

/* Takes every visit out of the book and asks the engine for its place again, with all the others still in it. */
test("every visit has a place the engine gives, at a moment when it could be booked", async () => {
  for (const trade of TRADES) {
    const rig = await lookAt(trade);
    const bookings = await rig.rows("bookings");
    const reservations = await rig.rows("reservations");
    // A visit that was called off or missed left its place to somebody else.
    for (const row of bookings.filter((one) => !["cancelled", "no_show"].includes(one.status))) {
      const service = serviceOf(rig, row);
      const near = reservations.filter((one) => one.booking_id !== row.id && one.start_at < row.end_at + DAY && one.end_at > row.start_at - DAY);
      const request = { kind: "booking", lines: row.lines, slot: { start: row.start_at, resourceId: row.resource_id }, partySize: row.party_size };
      if (row.address) request.postal = row.address.postal;
      const place = Engine().place(rig.config, request, { reservations: near, stock: {}, orders: [], live_queue: null }, row.created_at);
      assert.equal(place.ok, true, trade + " " + row.ref + " (" + service.id + "): " + JSON.stringify(place));
      assert.deepEqual([place.start_at, place.end_at, place.mode], [row.start_at, row.end_at, row.mode]);
      assert.ok(row.created_at < rig.clock.now() && row.created_at < row.start_at);
      // Who only called has no page in the book of clients, and so no car there. What car it is they said.
      if (service.vehicle) assert.ok(row.vehicle && (row.vehicle_id || !row.client_id));
      if (service.address) assert.ok(row.address.line1 && row.address.postal);
      const expected = row.end_at <= rig.clock.now() ? ["done"] : row.start_at <= rig.clock.now() ? ["arrived"] : ["confirmed"];
      assert.ok(expected.includes(row.status), row.ref + " is " + row.status);
    }
    assert.equal(new Set(bookings.map((row) => row.ref)).size, bookings.length);
    await rig.check();
  }
});

test("four months of visits: regulars, new faces, and gaps left free", async () => {
  for (const trade of TRADES) {
    const rig = await lookAt(trade);
    const now = rig.clock.now();
    const people = await rig.rows("clients");
    assert.ok(people.length >= 40 && people.length <= 60);
    const bookings = await rig.rows("bookings");
    const past = bookings.filter((row) => row.start_at < now);
    assert.ok(past.length >= 60 && past.length <= 420, trade + ": " + past.length + " visits");
    assert.ok(Math.min(...past.map((row) => row.start_at)) < now - 75 * DAY, trade + " goes back far enough");
    const visits = new Map();
    for (const row of bookings.filter((one) => one.client_id)) visits.set(row.client_id, (visits.get(row.client_id) || 0) + 1);
    assert.ok(Array.from(visits.values()).filter((count) => count >= 3).length >= 5, trade + " has regulars");
    assert.ok(people.filter((row) => row.created_at > now - 30 * DAY).length >= 3, trade + " has new clients");
    const missed = bookings.filter((row) => row.status === "no_show");
    assert.ok(missed.length >= 1 && new Set(missed.map((row) => row.client_id)).size === 1, "one person does not show up");
    // Nobody has a history from before we knew them, or is in two places on one day.
    const known = new Map(people.map((row) => [row.id, row]));
    const days = new Set();
    for (const row of bookings.filter((one) => one.client_id)) {
      assert.ok(known.get(row.client_id).created_at <= row.created_at);
      const key = row.client_id + dayOf(rig, row.start_at);
      assert.ok(!days.has(key), "twice on one day");
      days.add(key);
    }
    for (const row of people) if (row.last_visit_at) assert.ok(row.last_visit_at <= now);
    const ahead = bookings.filter((row) => row.start_at > now);
    assert.ok(ahead.length >= 5, trade + ": " + ahead.length + " coming visits");
    // There is still room in the coming week for whoever tries the booking page.
    const service = rig.config.services.find((one) => !one.hidden && one.mode === "appointment") || rig.config.services.find((one) => one.mode === "table");
    if (service) {
      const zone = rig.config.zones[0];
      const request = { from: dayOf(rig, now + DAY), count: 7, lines: [{ id: service.id, qty: 1, variants: (service.variants || []).reduce((out, id) => Object.assign(out, { [id]: rig.config.variants.find((one) => one.id === id).choices[0].id }), {}) }], partySize: 2 };
      if (service.address && zone) request.postal = (zone.zips[0] + "00000").slice(0, 5);
      const free = await rig.ok("slots.days", request);
      const working = free.days.filter((day) => !["not_that_day", "closed"].includes(day.reason));
      assert.ok(working.filter((day) => day.open).length * 2 >= working.length, trade + ": " + JSON.stringify(free.days));
    }
  }
});

test("the hints in shop.js: how many people, gift cards and waits, and how busy", async () => {
  const shop = barber();
  shop.seed = { busy: 0.2, clients: 44, gifts: 3, waits: 1 };
  const quiet = await seeded(shop);
  assert.equal((await quiet.rows("clients")).length, 44);
  assert.equal((await quiet.rows("vouchers", { kind: "gift" })).length + (await quiet.rows("vouchers", { kind: "service" })).length, 3);
  assert.equal((await quiet.rows("waits")).length, 1);
  const busy = await seeded(Object.assign(barber(), { seed: { busy: 0.9 } }));
  // The past is kept to a size a phone can carry, so what is compared is the coming days.
  const coming = async (rig) => (await rig.rows("bookings", { start_at: { gt: rig.clock.now() } })).length;
  assert.ok((await coming(busy)) > 1.5 * (await coming(quiet)), (await coming(busy)) + " against " + (await coming(quiet)));
  await quiet.check();
  await busy.check();
  // Nothing at all is an answer too.
  const none = await seeded(Object.assign(barber(), { seed: { busy: 0, clients: 0, gifts: 0, waits: 0 } }));
  assert.equal((await none.rows("bookings")).length, 0);
  await none.check();
});

test("seed.load: a session and a table are as full as shop.js says, start by start", async () => {
  const bath = await seeded(Object.assign(spa(), { seed: { load: { session: { weekday: [0.2, 1, 0.5], weekend: [1, 0] } } } }));
  const places = async (rig, date, id) => {
    const out = {};
    for (const row of await rig.rows("bookings")) if (row.lines[0].id === id && dayOf(rig, row.start_at) === date) out[row.start_at] = (out[row.start_at] || 0) + row.lines[0].qty;
    return Object.keys(out).sort().map((start) => out[start]);
  };
  const { capacity } = bath.config.services.find((one) => one.id === "session");
  // One place may stay empty when the last party would have been too big.
  const [morning, noon, evening] = await places(bath, "2027-01-05", "session");
  assert.ok(Math.abs(morning - 0.2 * capacity) <= 1 && noon >= capacity - 1 && Math.abs(evening - 0.5 * capacity) <= 1, [morning, noon, evening] + " of " + capacity);
  await bath.check();

  const shop = restaurant();
  const table = shop.resources.find((one) => one.kind === "table");
  shop.resources = shop.resources.concat(Array.from({ length: 9 }, (none, i) => Object.assign({}, table, { id: "more-" + i, name: "More " + i, seats: { min: 1, max: 6 } })));
  shop.seed = { load: { dinner: { weekday: { "12:00": 0, "18:00": 1, "20:00": 0.2 } } } };
  const room = await seeded(shop, "2027-01-05 13:10");
  const tables = shop.resources.filter((one) => one.kind === "table").length;
  const sitting = async (text) => (await room.rows("reservations", { active: true, start_at: { lte: room.at(text) }, end_at: { gt: room.at(text) } })).length;
  const [early, full] = [await sitting("2027-01-05 13:00"), await sitting("2027-01-05 18:00")];
  assert.ok(full >= tables * 0.7 && early <= tables * 0.4, early + " at one and " + full + " at six, of " + tables);
  await room.check();
});

test("seed.line: the order being made and how many wait behind it, while the shop is open", async () => {
  for (const [at, line] of [["2027-01-05 12:10", { serving: 46, waiting: 5 }], ["2027-01-05 18:40", { serving: 118, waiting: 2 }], ["2027-01-05 13:00", { serving: 41, waiting: 0 }]]) {
    const rig = await seeded(Object.assign(restaurant(), { seed: { line } }), at);
    const board = await rig.ok("admin.orders", {}, rig.owner);
    assert.deepEqual(board.making.map((one) => one.number), [line.serving]);
    assert.deepEqual(board.received.map((one) => one.number), Array.from({ length: line.waiting }, (none, i) => line.serving + 1 + i));
    const shown = await rig.ok("queue.get", {});
    assert.deepEqual([shown.serving, shown.next], [line.serving, line.serving + line.waiting + 1], at);
    const numbers = (await rig.rows("orders", { day: "2027-01-05" })).map((row) => row.number);
    assert.equal(new Set(numbers).size, numbers.length);
    assert.ok(Math.min(...numbers) >= (rig.config.order.firstNumber || 1));
    const item = rig.config.items.find((one) => !one.hidden && !one.days && one.priceCents > 0 && !(one.groups || []).length && !(one.variants || []).length);
    const added = await rig.ok("admin.order.new", { lines: [{ id: item.id, qty: 1 }], pay: "cash", client: { name: "Sample Guest" }, idem: rig.idem() }, rig.staff);
    assert.equal(added.order.number, shown.next);
    await rig.check();
  }
});

/* ---------- the next two weeks ---------- */

/* What is taken on a day, in minutes of chairs and in places of sessions, from the reservations. */
function takenOn(rig, reservations, date) {
  const rows = reservations.filter((row) => row.active && row.kind === "booking" && dayOf(rig, row.start_at) === date);
  return { minutes: sum(rows.filter((row) => row.capacity === 1), (row) => (row.end_at - row.start_at) / 60000), places: sum(rows.filter((row) => row.capacity > 1), (row) => row.units) };
}

test("the next two weeks are as full as today: a session by its list, tables by the clock, chairs and bays by seed.busy", async () => {
  const load = { session: { weekday: [0.2, 1, 0.5], weekend: [1, 0.5] } };
  const bath = await seeded(Object.assign(spa(), { seed: { load } }));
  const service = bath.config.services.find((one) => one.id === "session");
  const [today, reservations] = [dayOf(bath, bath.clock.now()), await bath.rows("reservations")];
  for (let ahead = 0; ahead < 14; ahead += 1) {
    const date = Engine().time.addDays(today, ahead);
    const day = await bath.ok("slots.day", { date, lines: [{ id: "session", qty: 1 }], all: true });
    const list = load.session[[0, 6].includes(new Date(date + "T00:00:00Z").getUTCDay()) ? "weekend" : "weekday"];
    const wanted = service.capacity * sum(list, Number);
    const { places } = takenOn(bath, reservations.filter((row) => row.resource_id === "session:session"), date);
    assert.ok(Math.abs(places - wanted) <= list.length, date + ": " + places + " places of " + wanted);
    // The count on the page, the owner's calendar and the book are one and the same.
    const calendar = await bath.ok("admin.calendar", { from: date, to: date, resourceId: "session:session" }, bath.owner);
    const listed = new Set(calendar.bookings.map((row) => row.id));
    assert.equal(sum((await bath.rows("bookings")).filter((row) => listed.has(row.id)), (row) => row.lines[0].qty), places, date + ": the calendar");
    for (const slot of day.slots) {
      const there = sum(reservations.filter((row) => row.resource_id === "session:session" && row.start_at === slot.start), (row) => row.units);
      assert.equal(slot.left, service.capacity - there, date + " " + slot.label);
    }
  }
  await bath.check();

  const room = restaurant();
  room.seed = { load: { dinner: { weekday: { "11:00": 0.4, "14:00": 0.8, "20:00": 0.6 }, weekend: { "09:00": 0.4, "14:00": 0.8, "20:00": 0.6 } } } };
  for (const [name, shop, least] of [["tables", room, 0.5], ["chairs", barber(), 0.6], ["bays", Object.assign(carcare(), { seed: { busy: 0.6 } }), 0.4]]) {
    const rig = await seeded(shop);
    const rows = await rig.rows("reservations");
    const week = (from) => sum([0, 1, 2, 3, 4, 5, 6], (i) => takenOn(rig, rows, Engine().time.addDays(dayOf(rig, rig.clock.now()), from + i)).minutes);
    const [first, second] = [week(0), week(7)];
    assert.ok(first > 0 && second > first * least, name + ": " + first + " minutes in the first week, " + second + " in the second");
    const later = (await rig.rows("bookings", { start_at: { gt: rig.clock.now() + 6 * DAY } })).filter((row) => row.status === "confirmed");
    for (const row of later.filter((one) => !one.client_id)) assert.match(row.contact.name, /^\w+ [A-Z]\.$/, "a first name and an initial");
    await rig.check();
  }
});

test("a van that goes to another part of town every day is out every day, and only where it goes that day", async () => {
  const shop = carcare();
  const towns = ["90245", "90254", "90501", "90274", "90731"];
  shop.zones = towns.map((zip, i) => ({ id: "town-" + i, name: "Town " + i, zips: [zip] }));
  shop.resources = [{ id: "van-1", kind: "van", name: "The van", zoneDays: { 1: ["town-0"], 2: ["town-1"], 3: ["town-2"], 4: ["town-3"], 5: ["town-4"], 6: towns.map((zip, i) => "town-" + i) } }];
  shop.services = shop.services.filter((one) => one.resourceKind === "van");
  shop.seed = { busy: 0.8 };
  const rig = await seeded(shop);
  const visits = (await rig.rows("bookings")).filter((row) => row.status !== "cancelled");
  for (let ahead = -5; ahead < 14; ahead += 1) {
    const date = Engine().time.addDays("2027-01-05", ahead);
    if (!Engine().hoursOn(rig.config, date).length) continue;
    const there = visits.filter((row) => dayOf(rig, row.start_at) === date);
    assert.ok(there.length >= 1, date + " has " + there.length + " visits");
    const zones = rig.config.resources[0].zoneDays[new Date(date + "T00:00:00Z").getUTCDay()];
    for (const row of there) assert.ok(zones.includes(row.zone), date + ": " + row.zone);
  }
  await rig.check();
});

test("a job that takes half a day can still be booked in the next two weeks, however busy the bays are", async () => {
  const shop = carcare();
  shop.zones = [];
  shop.resources = ["bay-1", "bay-2"].map((id) => ({ id, kind: "bay", name: id }));
  const job = (id, minutes) => ({ id, name: id, minutes, priceCents: minutes * 100, resourceKind: "bay", vehicle: true, buffer: { before: 0, after: 30 } });
  shop.services = [job("wash", 45), job("inside", 150), job("outside", 120), job("full", 270), job("polish", 330)];
  shop.seed = { busy: 0.75 };
  const rig = await seeded(shop);
  for (const { id } of shop.services) {
    const { days } = await rig.ok("slots.days", { from: "2027-01-06", count: 13, lines: [{ id, qty: 1 }] });
    assert.ok(days.filter((day) => day.open).length >= 3, id + " can be booked on " + days.filter((day) => day.open).length + " days");
  }
  const rows = await rig.rows("reservations");
  const taken = sum(Array.from({ length: 13 }, (none, i) => i + 1), (i) => takenOn(rig, rows, Engine().time.addDays("2027-01-05", i)).minutes);
  assert.ok(taken > 0.4 * 2 * 600 * 10, taken + " minutes: the bays are busy all the same");
  await rig.check();
});

test("orders are picked up while the kitchen is open, on a day with other hours too, and the number stays when it has closed", async () => {
  const shop = restaurant();
  const daily = [["11:00", "21:00"]];
  shop.order.hours = { 0: daily, 1: null, 2: daily, 3: daily, 4: daily, 5: daily, 6: daily };
  shop.hoursOn = { "2027-01-02": ["12:00", "15:00"], "2027-01-06": ["13:00", "16:00"] };
  shop.seed = { line: { serving: 80, waiting: 4 } };
  const rig = await seeded(shop, "2027-01-05 21:30");
  const on = async (date) => (await rig.rows("orders", { day: date })).map((row) => row.pickup_at);
  for (const [date, from, to] of [["2027-01-02", "12:00", "15:00"], ["2027-01-06", "13:00", "16:00"]]) {
    const times = await on(date);
    assert.ok(times.length > 0 && times.every((at) => at >= rig.at(date + " " + from) && at < rig.at(date + " " + to)), date);
  }
  assert.equal(Math.max(...(await rig.rows("orders", { day: "2027-01-05" })).map((row) => row.number)), 84, "as many as the board said in the afternoon");
  await rig.check();
});

/* ---------- the line moves by itself ---------- */

const lineOf = async (rig) => (await rig.rows("shops"))[0].live_queue;
const waitingIn = (queue, lane) => queue.entries.filter((entry) => entry.lane === lane && entry.status !== "ready");

/* A minute at a time, the way an open page sweeps. */
async function minutes(rig, count, each) {
  for (let i = 0; i < count; i += 1) {
    rig.clock.forward("1m");
    const swept = await rig.ok("sys.sweep", {}, rig.system);
    assert.deepEqual(swept.failed, []);
    if (each) await each(i);
  }
}

function washWith(lanes) {
  const shop = carcare();
  shop.queue = { lanes: [{ id: "paid", name: "Paid" }, { id: "a", name: "A" }, { id: "b", name: "B" }], perItemMinutes: 3 };
  if (lanes) shop.seed = { line: { lanes } };
  return shop;
}

test("seed.line.lanes: as many cars in each lane as shop.js says, and none at night", async () => {
  const rig = await seeded(washWith({ paid: 1, a: 4, b: 0, gone: 7 }));
  assert.deepEqual((await rig.ok("queue.get", {})).lanes.map((lane) => lane.cars), [1, 4, 0]);
  const queue = await lineOf(rig);
  const now = rig.clock.now();
  assert.equal(queue.entries.filter((entry) => entry.lane === "a" && entry.status === "working").length, 1, "one at a time");
  for (const entry of queue.entries) {
    assert.ok(entry.sample === true && entry.at <= now && now - entry.at < 30 * 60000, "nobody waits for hours");
    if (entry.startedAt) assert.ok(entry.startedAt >= entry.at && entry.startedAt <= now);
    if (entry.status === "ready") assert.ok(entry.readyAt >= entry.startedAt && entry.readyAt <= now);
    if (entry.status === "working") assert.ok(now - entry.startedAt < 3 * 60000);
  }
  const plain = await seeded(washWith(null));
  assert.ok((await plain.ok("queue.get", {})).lanes.every((lane) => lane.cars >= 1 && lane.cars <= 4), "a number of its own without a hint");
  assert.deepEqual((await seeded(washWith({ a: 900 }))).config.seed.line.lanes, { a: 900 });
  // Half past five, six minutes before closing, and at night.
  const late = await seeded(washWith({ paid: 6, a: 6, b: 6 }), "2027-01-05 17:54");
  assert.ok((await late.ok("queue.get", {})).lanes.every((lane) => lane.cars <= 2), "no car that could not be done any more");
  assert.deepEqual((await lineOf(await seeded(washWith({ a: 4 }), "2027-01-05 23:00"))).entries, []);
});

test("a sample car is done after its minutes, the next one starts, and each lane stays near its number", async () => {
  const usual = { paid: 1, a: 4, b: 2 };
  const rig = await seeded(washWith(usual));
  const first = new Set((await lineOf(rig)).entries.map((entry) => entry.id));
  const seen = [];
  await minutes(rig, 60, async () => {
    const queue = await lineOf(rig);
    seen.push(Object.keys(usual).map((lane) => waitingIn(queue, lane).length).join(" "));
    for (const lane of Object.keys(usual)) {
      const working = queue.entries.filter((entry) => entry.lane === lane && entry.status === "working");
      assert.ok(working.length <= 1 && waitingIn(queue, lane).length <= usual[lane] + 2, lane + ": " + seen[seen.length - 1]);
      for (const entry of working) assert.ok(rig.clock.now() - entry.startedAt <= 3 * 60000);
    }
    for (const entry of queue.entries) assert.ok(rig.clock.now() - entry.at < 40 * 60000, "nobody waits for hours");
  });
  assert.ok(new Set(seen).size > 6, "never the same for long: " + seen.join(", "));
  assert.ok((await lineOf(rig)).entries.every((entry) => !first.has(entry.id)), "after an hour they are all other cars");
  for (const [i, lane] of Object.keys(usual).entries()) {
    const average = sum(seen, (text) => Number(text.split(" ")[i])) / seen.length;
    assert.ok(Math.abs(average - usual[lane]) < 1.2, lane + " has " + average.toFixed(1) + " on average");
  }
  assert.equal(rig.mail.length, 0);
  await rig.check();
});

test("two open tabs do not move the line faster, and a tab that slept catches up to the same line", async () => {
  const [one, two, asleep] = [await seeded(washWith({ a: 4 })), await seeded(washWith({ a: 4 })), await seeded(washWith({ a: 4 }))];
  await minutes(one, 20);
  for (let i = 0; i < 20; i += 1) {
    two.clock.forward("1m");
    await Promise.all([two.ok("sys.sweep", {}, two.system), two.ok("sys.sweep", {}, two.system)]);
    await two.ok("sys.sweep", {}, two.system);
  }
  asleep.clock.forward("20m");
  await asleep.ok("sys.sweep", {}, asleep.system);
  const plain = async (rig) => (await lineOf(rig)).entries;
  assert.deepEqual(await plain(two), await plain(one));
  assert.deepEqual(await plain(asleep), await plain(one));
});

test("nothing moves while the line is paused or the shop is closed, nor outside a demo", async () => {
  const rig = await seeded(washWith({ a: 4 }));
  await rig.ok("admin.queue.pause", { on: true, reason: "Rain" }, rig.staff);
  const { entries } = await lineOf(rig);
  await minutes(rig, 10);
  assert.deepEqual((await lineOf(rig)).entries, entries);
  // It goes on from there. The minutes of the pause are not made up for.
  await rig.ok("admin.queue.pause", { on: false }, rig.staff);
  await minutes(rig, 1);
  assert.ok((await lineOf(rig)).entries.filter((entry) => !entries.some((one) => one.id === entry.id)).length <= 3);
  assert.ok((await lineOf(rig)).entries.filter((entry) => entry.status === "ready").length <= 4);

  const late = await seeded(washWith({ a: 4 }), "2027-01-05 17:40");
  await minutes(late, 30);
  assert.deepEqual((await lineOf(late)).entries, [], "the lot is empty once the shop is closed");
  const live = await start(washWith({ a: 4 }), { at: TUESDAY });
  await live.store.insert("counters", { id: "sample:day", value: 1 });
  await live.ok("sys.sweep", {}, live.system);
  assert.equal((await live.rows("shops")).length, 0);
});

test("a car somebody put in the line or moved is left alone, and the others go on", async () => {
  const rig = await seeded(washWith({ paid: 2, a: 3, b: 2 }));
  const added = (await rig.ok("admin.queue.add", { lane: "a", label: "My own car" }, rig.staff)).entry;
  const touched = (await lineOf(rig)).entries.find((entry) => entry.lane === "b" && entry.status === "in_line");
  await rig.ok("admin.queue.step", { id: touched.id, status: "working" }, rig.staff);
  await minutes(rig, 90);
  const { entries } = await lineOf(rig);
  const mine = entries.find((entry) => entry.id === added.id);
  assert.deepEqual([mine.status, mine.startedAt, mine.label], ["in_line", null, "My own car"]);
  assert.equal(entries.find((entry) => entry.id === touched.id).status, "working");
  assert.ok(entries.some((entry) => entry.lane === "a" && entry.sample && entry.startedAt > rig.clock.now() - 5 * 60000), "the lane does not stand still");
});

test("sample orders go from received to picked up, new ones come, and the number on the board goes up", async () => {
  const rig = await seeded(Object.assign(restaurant(), { seed: { line: { serving: 46, waiting: 5 } } }), "2027-01-05 12:10");
  const aboutOrders = async () => (await rig.rows("messages")).filter((row) => row.order_id).length;
  const messages = await aboutOrders();
  const board = [];
  const steps = new Map();
  await minutes(rig, 60, async () => {
    const shown = await rig.ok("queue.get", {});
    board.push(shown.serving);
    const today = await rig.rows("orders", { day: "2027-01-05" });
    const waiting = today.filter((row) => row.status === "received" && row.pickup_at < rig.clock.now() + 45 * 60000);
    assert.ok(waiting.length >= 1 && waiting.length <= 8, waiting.length + " wait");
    for (const row of today) steps.set(row.id, (steps.get(row.id) || []).concat(row.status));
  });
  assert.ok(board.every((number, i) => i === 0 || number >= board[i - 1]), "it never goes back: " + board);
  assert.ok(board[59] - 46 >= 8 && board[59] - 46 <= 40, "from 46 to " + board[59]);
  const order = ["received", "making", "ready", "picked_up"];
  for (const list of steps.values()) assert.deepEqual(list.map((one) => order.indexOf(one)), list.map((one) => order.indexOf(one)).sort((a, b) => a - b));
  const today = await rig.rows("orders", { day: "2027-01-05" });
  for (const row of today) {
    const times = [row.created_at, row.started_at, row.ready_at, row.done_at].filter((at) => at !== null);
    assert.deepEqual(times, times.slice().sort((a, b) => a - b), "no order is ready before it came in: " + row.number);
    assert.ok(rig.clock.now() - row.pickup_at < 30 * 60000 || row.status === "picked_up", row.number + " is not forgotten");
    assert.ok(row.sample === true && Engine().due(row, await rig.rows("payments", { order_id: row.id })).dueCents === 0);
  }
  assert.equal(new Set(today.map((row) => row.number)).size, today.length);
  assert.equal(await aboutOrders(), messages, "no message about any of them");
  for (const row of await rig.rows("stock")) assert.ok(row.left > 0, row.id + " is not sold out by sample people");
  assert.equal(rig.mail.length, 0);
  assert.deepEqual(await troubles(rig), []);
  await rig.check();
});

test("a visitor's own order goes through the kitchen by itself, until somebody signs in at the console", async () => {
  const mine = async (rig, name) => {
    const item = rig.config.items.find((one) => !one.hidden && !one.days && one.stock === null && one.priceCents > 0 && !(one.groups || []).length && !(one.variants || []).length);
    const made = await rig.ok("order.start", { lines: [{ id: item.id, qty: 1 }], client: rig.someone({ name }), idem: rig.idem() });
    if (made.payment) await rig.pay(made.payment);
    return (await rig.rows("orders", { sample: false }))[0].id;
  };
  const alone = await seeded(restaurant(), "2027-01-05 12:10");
  const id = await mine(alone, "Pat Sample");
  const steps = [];
  await minutes(alone, 60, async () => {
    const row = await alone.store.get("orders", id);
    if (steps[steps.length - 1] !== row.status) steps.push(row.status);
    if (row.status === "ready") assert.ok(row.ready_at <= row.pickup_at + 60000 && row.ready_at >= row.pickup_at - 5 * 60000, "ready at its time");
  });
  assert.deepEqual(steps, ["received", "making", "ready"], "and it waits there for whoever ordered it");
  assert.equal((await alone.rows("messages", { order_id: id, template: "order_ready" })).length, 1);
  await alone.check();

  const watched = await seeded(restaurant(), "2027-01-05 12:10");
  await watched.ok("staff.pin", { pin: "2468" });
  const theirs = await mine(watched, "Pat Sample");
  await minutes(watched, 40);
  assert.equal((await watched.store.get("orders", theirs)).status, "received", "it waits for the person at the counter");
  // A sample order somebody moved is theirs from then on. The others still go on.
  const [sample] = await watched.rows("orders", { status: "received", sample: true });
  await watched.ok("admin.order.status", { id: sample.id, status: "making" }, watched.staff);
  await minutes(watched, 40);
  assert.equal((await watched.store.get("orders", sample.id)).status, "making");
  assert.ok((await watched.rows("orders", { sample: true })).some((row) => row.created_at > watched.clock.now() - 20 * 60000));
  await watched.check();
});

/* ---------- the shelf ---------- */

test("a shop with a queue that has no lanes sells orders, an item with a pool keeps its own count, and no pool runs out", async () => {
  const shop = restaurant();
  shop.queue = { lanes: [] };
  shop.items.find((one) => one.id === "torta").stock = 10;
  shop.items.push({ id: "flan", name: "Flan", group: "Bread", priceCents: 500, stock: 8 }, { id: "agua", name: "Agua", group: "Drinks", priceCents: 300 }, { id: "sope", name: "Sope", group: "Tacos", priceCents: 700 });
  shop.pools = [{ id: "rolls", name: "rolls", stock: 40 }];
  for (const at of ["2027-01-05 11:20", "2027-01-05 17:00", "2027-01-05 21:30"]) {
    const rig = await seeded(JSON.parse(JSON.stringify(shop)), at);
    const board = await rig.ok("admin.orders", {}, rig.owner);
    assert.ok(board.received.length > 0 && board.making.length > 0, at + ": orders on the board");
    const left = (await rig.rows("stock")).reduce((out, row) => Object.assign(out, { [row.id]: row.left }), {});
    assert.deepEqual(Object.keys(left).sort(), ["concha", "flan", "rolls", "torta"], "every count there is");
    assert.ok(left.rolls >= 8, "the pool is not empty");
    const gone = Object.keys(left).filter((id) => left[id] === 0);
    assert.deepEqual(gone, at.endsWith("11:20") ? [] : ["flan"], at + ": in the course of the day one thing sells out");
  }
});

/* ---------- while the page is open ---------- */

test("seed.words, seed.answers, seed.notes and seed.skip: the shop's own words, for the work they are about", async () => {
  const shop = barber();
  const [first, second] = shop.services;
  shop.visitFields = [
    { id: "sides", label: "Sides", type: "text" }, { id: "top", label: "On top", type: "text" }, { id: "um", label: "Hood, µm", type: "number" }, { id: "count", label: "Guests", type: "number", min: 2, max: 5 },
    { id: "odd", label: "Birthday, allergy, high chair?", type: "long" }, { id: "what", label: "Something nobody can guess", type: "text" }, { id: "kept", label: "Kept empty here", type: "text" }
  ];
  shop.seed = {
    busy: 0.7, skip: [second.id], words: { [first.id]: ["Only for the first."], "*": ["For any other."] },
    answers: { sides: ["s1", "s2", "s3"], top: { [first.id]: ["t1", "t2", "t3"], "*": [] }, kept: [null] },
    notes: { visit: ["Written by the shop."], client: ["About a person."], tags: ["our tag"], extra: null }
  };
  const rig = await seeded(shop);
  const visits = await rig.rows("bookings");
  assert.ok(visits.length > 100);
  assert.ok(!visits.some((row) => row.lines[0].id === second.id), "nobody books what is skipped");
  const pairs = new Set();
  for (const row of visits) {
    const isFirst = row.lines[0].id === first.id;
    if (row.note) assert.equal(row.note, isFirst ? "Only for the first." : "For any other.");
    if (row.visit_notes) assert.equal(row.visit_notes, "Written by the shop.");
    assert.deepEqual(row.extras, []);
    const data = row.visit_data || {};
    if (!isFirst) assert.equal(data.top, undefined);
    else if (data.top) pairs.add(data.sides + data.top);
    if (data.um !== undefined) assert.ok(data.um >= 60 && data.um <= 300);
    if (data.count !== undefined) assert.ok(data.count >= 2 && data.count <= 5);
    for (const id of ["odd", "what", "kept"]) assert.equal(data[id], undefined, id + " is left empty");
  }
  assert.deepEqual(Array.from(pairs).sort(), ["s1t1", "s2t2", "s3t3"], "answers of one place belong together");
  assert.ok(visits.some((row) => row.note) && visits.some((row) => row.visit_notes) && visits.some((row) => (row.visit_data || {}).um) && visits.some((row) => (row.visit_data || {}).count));
  await rig.check();

  // A preview of a real shop puts no words in anybody's mouth, not even those.
  const plain = await seeded(preview(Object.assign(barber(), { seed: { words: ["Not to be seen."], answers: {}, notes: { visit: ["Not to be seen."] } } })));
  assert.ok(!JSON.stringify(await plain.rows("bookings")).includes("Not to be seen."));
});

test("the first visit of a day is at any hour, not always when the shop opens", async () => {
  for (const make of [barber, spa, restaurant]) {
    const rig = await seeded(make());
    const first = new Map();
    for (const row of (await rig.rows("bookings")).filter((one) => one.resource_id && one.start_at < rig.clock.now() - 30 * DAY)) {
      const key = row.resource_id + dayOf(rig, row.start_at);
      if (!first.has(key) || first.get(key) > row.start_at) first.set(key, row.start_at);
    }
    const hours = Array.from(first.values()).map((at) => Engine().time.parts(at, rig.config.tz).minutes);
    const earliest = Math.min(...hours);
    assert.ok(hours.length > 15, rig.config.id + ": " + hours.length + " days");
    assert.ok(hours.filter((minutes) => minutes < earliest + 60).length < hours.length * 0.5, rig.config.id + ": " + hours.sort((a, b) => a - b).join(" "));
  }
});

test("the owner reads when reminders and holds were last checked, from the start", async () => {
  const rig = await seeded(barber());
  const status = await rig.ok("admin.status", {}, rig.owner);
  assert.equal(status.sweep.lastAt, rig.clock.now());
});

test("a sample address is in a real town of its ZIP code, or has no town, and never a zone's name", async () => {
  const van = { id: "van", kind: "van", name: "The van" };
  const atHome = (zones) => Object.assign(carcare(), { zones, resources: [van], services: [{ id: "wash", name: "Wash", mode: "appointment", resourceKind: "van", minutes: 60, priceCents: 5000, address: true }], packs: [], plans: [], gift: null, codes: [] });
  const cityOf = async (zones) => (await (await seeded(atHome(zones))).rows("bookings")).map((row) => [row.address.postal, row.address.city]);
  for (const [zip, city] of await cityOf([{ id: "near", name: "Within 15 miles", zips: ["926"] }])) assert.ok(zip.startsWith("926") && ["Irvine", "Costa Mesa", "Lake Forest", "Huntington Beach", "Laguna Hills", "Newport Beach", "Westminster", "Mission Viejo"].includes(city), zip + " " + city);
  for (const [zip, city] of await cityOf([{ id: "far", name: "Within 15 miles", zips: ["10001"] }])) assert.deepEqual([zip, city], ["10001", undefined]);
  for (const [zip, city] of await cityOf([{ id: "far", name: "Within 15 miles", zips: ["10001"], city: "New York" }])) assert.deepEqual([zip, city], ["10001", "New York"]);
});

test("seed.first: another shop of the same trade opens with other people", async () => {
  const names = async (first) => (await (await seeded(Object.assign(barber(), { seed: { first } }))).rows("clients")).map((row) => row.name);
  const [one, two] = [await names(3), await names(4)];
  assert.ok(one.every((name) => !two.includes(name)) || one.filter((name) => two.includes(name)).length < 5);
  assert.notEqual(one[0], two[0]);
});

test("a day with the shop closed, and a shop without hours, services or a menu", async () => {
  const closed = await seeded(barber(), "2027-01-04 12:00"); // a Monday
  assert.equal((await closed.rows("bookings")).filter((row) => dayOf(closed, row.start_at) === "2027-01-04").length, 0);
  await closed.check();
  for (const more of [{ hours: null, hoursOn: {} }, { services: [], packs: [], gift: null, resources: [] }]) {
    const rig = await seeded(Object.assign(barber(), more));
    assert.equal((await rig.rows("bookings")).length, 0);
    assert.ok((await rig.rows("clients")).length > 0);
    await rig.check();
  }
  const bare = { id: "bare", name: "Bare", trade: "restaurant", demo: true, tz: "America/New_York", currency: "USD" };
  await (await seeded(bare)).check();
  // The day the clocks change, just after midnight, and the last minute of the year.
  for (const [at, trades] of [["2027-03-14 01:30", TRADES], ["2027-01-06 00:01", ["restaurant"]], ["2026-12-31 23:59", ["carcare", "spa"]]]) for (const trade of trades) {
    const rig = await seeded(all[trade](), at);
    await rig.check();
    assert.deepEqual(await troubles(rig), [], trade + " " + at);
  }
});

/* ---------- money ---------- */

test("deposits, holds, cards and tips are what the policy and the engine say", async () => {
  const kinds = {};
  for (const trade of TRADES) {
    const rig = await lookAt(trade);
    const payments = await rig.rows("payments");
    const byBooking = new Map();
    for (const row of payments) if (row.booking_id) byBooking.set(row.booking_id, (byBooking.get(row.booking_id) || []).concat(row));
    kinds[trade] = new Set(payments.map((row) => row.kind));
    for (const row of await rig.rows("bookings")) {
      const mine = byBooking.get(row.id) || [];
      const { quote } = row;
      if (quote.dueNowCents > 0) assert.equal(sum(mine.filter((one) => ["deposit", "prepay"].includes(one.kind)), (one) => one.amount_cents), quote.dueNowCents);
      if (quote.policy.needsCard) assert.ok(row.card_id, row.ref + " has the card the policy asks for");
      if (row.status === "done") {
        assert.equal(Engine().due(row, mine).dueCents, 0, row.ref + " owes nothing, also when the owner gave a part back");
      }
      if (row.status === "confirmed" && quote.holdWhen === "now") assert.equal(mine.filter((one) => one.status === "authorized").length, 1);
      if (row.status !== "confirmed" && row.status !== "arrived") assert.equal(mine.filter((one) => one.status === "authorized").length, 0, row.ref + " has nothing held any more");
      if (["cancelled", "no_show"].includes(row.status)) assert.equal(row.fee_done, true);
    }
    for (const row of payments) {
      assert.ok(row.tip_cents <= row.amount_cents);
      if (row.status === "succeeded" && row.mode !== "setup") {
        assert.ok(row.captured_cents > 0 && row.settled_at <= rig.clock.now());
        if (row.mode !== "cash") assert.ok(row.amount_cents >= 50);
      }
      const back = await rig.rows("refunds", { payment_id: row.id });
      assert.equal(sum(back, (one) => one.amount_cents), row.refunded_cents);
    }
    assert.ok(payments.some((row) => row.tip_cents > 0) || !rig.config.tips.percents.length, trade + " has tips");
    const [back] = (await rig.rows("refunds")).filter((row) => row.by_staff);
    assert.ok(back && rig.clock.now() - back.created_at < 10 * DAY, trade + " has a refund by the owner, a few days old");
    const given = payments.find((row) => row.id === back.payment_id);
    assert.equal(given.goodwill_cents, back.amount_cents, "the visit was over, so it is not owed again");
    const about = given.booking_id ? await rig.store.get("bookings", given.booking_id) : await rig.store.get("orders", given.order_id);
    assert.ok((about.end_at || about.done_at) < back.created_at, "and it was given back afterwards");
    const cancelled = (await rig.rows("bookings", { status: "cancelled" })).map((row) => row.quote.outcome);
    assert.ok(cancelled.some((outcome) => outcome.free), trade + " has one in good time");
    const policies = [rig.config.policy].concat(rig.config.services.map((service) => service.policy)).filter(Boolean);
    if (policies.some((policy) => policy.lateFee)) assert.ok(cancelled.some((outcome) => outcome.feeCents > 0), trade + " has a late one with its fee");
  }
  assert.ok(kinds.barber.has("deposit") && kinds.barber.has("card_setup"));
  assert.ok(Object.values(kinds).some((set) => set.has("hold")), "somebody has a hold");
});

test("gift cards, packs and plans are in use, and every balance is what its moves say", async () => {
  const seen = { gift: 0, partly: 0, pack: 0, packUsed: 0, plan: 0, renewal: 0, pass: 0, code: 0 };
  for (const trade of TRADES) {
    const rig = await lookAt(trade);
    const vouchers = await rig.rows("vouchers");
    for (const row of vouchers) {
      const moves = await rig.rows("voucher_moves", { voucher_id: row.id });
      if (row.uses_left !== null) assert.equal(sum(moves, (move) => move.delta_uses), row.uses_left);
      assert.equal(row.status === "used", !row.balance_cents && !row.uses_left && row.kind !== "pass");
      assert.ok(row.code_hash && row.code_hint);
      for (const move of moves) assert.ok(move.created_at <= rig.clock.now() && move.created_at >= row.created_at);
      if (row.kind === "gift" || row.kind === "service") seen.gift += 1;
      if (row.kind === "gift" && row.balance_cents > 0 && row.balance_cents < row.initial_cents) seen.partly += 1;
      if (row.kind === "pass" || row.kind === "code") seen[row.kind] += 1;
    }
    const credits = await rig.rows("credits");
    seen.pack += credits.filter((row) => row.reason === "pack").length;
    seen.packUsed += credits.filter((row) => row.reason === "used").length;
    seen.plan += (await rig.rows("memberships")).length;
    seen.renewal += (await rig.rows("payments", { kind: "plan", mode: "saved" })).length;
    const lots = new Map();
    for (const row of credits) lots.set(row.purchase_id + row.expires_at, (lots.get(row.purchase_id + row.expires_at) || 0) + row.delta);
    for (const [key, left] of lots) assert.ok(left >= 0, trade + ": more used than bought, " + key);
    for (const row of await rig.rows("memberships")) assert.ok(row.period_end > rig.clock.now(), "a running plan is paid for");
    for (const row of await rig.rows("purchases")) assert.equal((await rig.rows("payments", { purchase_id: row.id })).filter((one) => one.mode === "pay").length, 1);
  }
  for (const name of Object.keys(seen)) assert.ok(seen[name] > 0, name + ": " + JSON.stringify(seen));
});

/* ---------- what a trade has of its own ---------- */

test("a restaurant has orders waiting, being made and ready, at any open hour, and stock partly sold", async () => {
  for (const at of ["2027-01-05 12:10", "2027-01-05 18:40"]) {
    const rig = await seeded(restaurant(), at);
    const board = await rig.ok("admin.orders", {}, rig.owner);
    for (const status of ["received", "making", "ready"]) assert.ok(board[status].length >= 1, at + " has one " + status);
    const today = await rig.rows("orders", { day: "2027-01-05" });
    assert.ok(today.some((row) => row.status === "picked_up"), "and some are done");
    assert.deepEqual(today.map((row) => row.number).sort((a, b) => a - b), today.map((row, i) => (rig.config.order.firstNumber || 1) + i));
    // The next customer gets the next number.
    const item = rig.config.items.find((one) => !one.hidden && !one.days && one.priceCents > 0 && !(one.groups || []).length && !(one.variants || []).length);
    const added = await rig.ok("admin.order.new", { lines: [{ id: item.id, qty: 1 }], pay: "cash", client: { name: "Sample Guest" }, idem: rig.idem() }, rig.staff);
    assert.equal((added.order || added).number, Math.max(...today.map((row) => row.number)) + 1);
    const counted = await rig.rows("stock");
    assert.ok(counted.length > 0);
    for (const row of counted) {
      const thing = rig.config.items.concat(rig.config.pools).find((one) => one.id === row.id);
      assert.ok(row.left < thing.stock, row.id + " is partly sold");
    }
    await rig.check();
  }
  // At night: orders for the next opening, none being cooked for people who are not there.
  const night = await seeded(restaurant(), "2027-01-05 23:40"); // aheadDays is 1
  const open = (await night.rows("orders")).filter((row) => ["received", "making"].includes(row.status));
  assert.ok(open.length > 0 && open.every((row) => row.pickup_at > night.clock.now()));
  await night.check();
  // On Sunday night the kitchen opens again on Tuesday. Nobody can order that far ahead.
  const sunday = await seeded(restaurant(), "2027-01-03 22:40");
  assert.equal((await sunday.rows("orders", { status: "received" })).length, 0);
});

test("car care has cars and a live line, a spa has its forms, and people wait for an opening", async () => {
  const wash = await lookAt("carcare");
  assert.ok((await wash.rows("vehicles")).length > 10);
  const line = await wash.ok("admin.queue", {}, wash.owner);
  assert.ok(JSON.stringify(line).includes("working"));
  assert.ok((await wash.rows("shops"))[0].live_queue.entries.length >= 4);
  assert.equal((await wash.rows("shops"))[0].config, null, "the settings are not touched");
  const calm = await lookAt("spa");
  const forms = await calm.rows("form_answers");
  assert.ok(forms.length > 5);
  for (const row of forms) {
    const form = calm.config.forms.find((one) => one.id === row.form_id);
    for (const field of form.fields.filter((one) => one.required)) assert.ok(row.answers[field.id] !== undefined, field.id + " is filled in");
    if (form.sign) assert.ok(row.signed_name && row.signed_at);
  }
  for (const trade of TRADES) {
    const rig = await lookAt(trade);
    const waits = await rig.rows("waits");
    assert.ok(waits.length >= 2 && waits.every((row) => row.status === "waiting" && row.day > dayOf(rig, rig.clock.now())));
    assert.ok((await rig.rows("client_notes")).length >= 5);
    assert.ok((await rig.rows("messages")).length >= 10);
    if (rig.config.visitFields.length) assert.ok((await rig.rows("bookings")).some((row) => row.visit_data), trade + " has visit records");
  }
});

/* ---------- the console works on it ---------- */

/* One call of every admin operation, on sample rows. `use` runs one and remembers that it did. */
async function useConsole(rig, used) {
  const now = () => rig.clock.now();
  const use = async (name, args, auth) => { used.add(name); return rig.ok(name, args, auth || rig.owner); };
  const live = async (more) => (await rig.rows("bookings", { status: "confirmed" })).filter((row) => row.client_id && row.start_at > now() + 2 * HOUR && (!more || more(row))).sort((a, b) => a.start_at - b.start_at);
  const today = dayOf(rig, now());
  const { config } = rig;

  // Looking.
  const board = await use("admin.today", {}, rig.staff);
  assert.ok(board);
  await use("admin.calendar", { from: today, to: Engine().time.addDays(today, 6) }, rig.staff);
  for (const row of (await rig.rows("bookings")).filter((one, i) => i % 9 === 0 || one.status !== "done")) {
    await use("admin.booking.get", { id: row.id }, rig.staff);
    await use("admin.checkout.get", { bookingId: row.id }, rig.staff);
  }
  const waits = await use("admin.waits", {}, rig.staff);
  assert.ok(JSON.stringify(waits).includes("wt_"));
  await use("admin.clients", { sort: "spend" });
  for (const row of (await rig.rows("clients")).slice(0, 12)) await use("admin.client.get", { id: row.id }, rig.staff);
  const books = await use("admin.money", { from: Engine().time.addDays(today, -120), to: today });
  assert.ok(books.takenCents > 0 && books.sample !== false);
  await use("admin.money.mine", {}, await staffWithChair(rig));
  assert.ok((await use("admin.payments", {})).total > 0);
  const mail = await use("admin.messages", {});
  assert.ok(mail.total > 0);
  await use("admin.audit", {});
  await use("admin.staff", {});
  await use("admin.plans", {}, rig.staff);
  await use("admin.vouchers", {});
  await use("admin.catalog.get", {});
  await use("admin.status", {});
  await use("admin.orders", {}, rig.staff);
  await use("admin.stock", {}, rig.staff);
  await use("admin.queue", {}, rig.staff);
  for (const what of ["bookings", "orders", "payments", "clients"]) await use("admin.export", { what });

  // Visits.
  const [first] = await live();
  await use("admin.booking.edit", { id: first.id, note: "Rings the bell" });
  await use("admin.booking.send", { id: first.id, what: "confirmation" });
  await use("admin.visit.save", { bookingId: first.id, notes: "All good" });
  await use("admin.booking.change", { id: first.id, lines: first.lines, partySize: first.party_size });
  await moveOne(rig, use, live);
  const plain = await live((row) => !row.quote.creditUsed && serviceOf(rig, row).mode !== "days");
  await use("admin.booking.repeat", { id: plain[0].id, everyWeeks: 1, count: 1 });
  // The last ones, so that the counter still has the visits of today with their holds.
  const toCancel = (await live((row) => row.id !== first.id && row.card_id)).reverse();
  if (toCancel.length > 2) {
    await use("admin.booking.cancel", { id: toCancel[0].id, by: "client", fee: "policy" });
    await use("admin.booking.cancel", { id: toCancel[1].id, by: "shop" });
  } else await use("admin.booking.cancel", { id: (await live((row) => row.id !== first.id))[0].id, by: "shop" });

  // The counter: every coming visit up to tomorrow evening arrives, and is paid in one of the ways.
  const ways = ["saved_card", "cash", "reader", "saved_card"];
  let turn = 0;
  let missed = false;
  for (const row of (await rig.rows("bookings", { status: "confirmed", start_at: { lt: now() + 30 * HOUR } })).sort((a, b) => a.start_at - b.start_at)) {
    if (now() < row.start_at) rig.clock.set(row.start_at + 60000);
    if (!missed && row.client_id && turn > 0) {
      missed = true;
      await use("admin.booking.noShow", { id: row.id, fee: "policy" });
      continue;
    }
    if (row.client_id) await use("admin.booking.say", { id: row.id, what: "late", minutes: 10 + turn }, rig.staff);
    await use("admin.booking.status", { id: row.id, status: "arrived" }, rig.staff);
    if (turn === 0) {
      const extra = await use("admin.checkout.extra", { bookingId: row.id, name: "Something small", cents: 700, qty: 1 }, rig.staff);
      const id = (extra.extras || []).find((one) => one.name === "Something small").id;
      await use("admin.checkout.extra.remove", { bookingId: row.id, id }, rig.staff);
    }
    const held = (await rig.rows("payments", { booking_id: row.id, status: "authorized" }))[0];
    const bill = await use("admin.checkout.get", { bookingId: row.id }, rig.staff);
    if (held && (!used.has("admin.checkout.release") || bill.dueCents < 50)) await use("admin.checkout.release", { bookingId: row.id });
    else if (held) await use("admin.checkout.pay", { bookingId: row.id, method: "capture_hold", amountCents: Math.min(held.amount_cents, bill.dueCents), idem: rig.idem() });
    const due = (await use("admin.checkout.get", { bookingId: row.id }, rig.staff)).dueCents;
    const method = ways[turn % ways.length] === "saved_card" && !row.card_id ? "cash" : ways[turn % ways.length];
    if (due >= 50) await use("admin.checkout.pay", { bookingId: row.id, method, tipCents: 300, idem: rig.idem() }, rig.staff);
    await use("admin.booking.status", { id: row.id, status: "done" }, rig.staff);
    turn += 1;
  }
  assert.ok(turn > 0);

  // Money back: a paid visit, a kept fee.
  const paid = (await rig.rows("payments", { status: "succeeded" })).filter((row) => row.captured_cents - row.refunded_cents >= 1000 && ["pay", "saved"].includes(row.mode) && row.booking_id && !row.kind.startsWith("fee_"));
  const back = await use("admin.refund", { paymentId: paid[0].id, amountCents: 500, reason: "Not happy", idem: rig.idem() });
  assert.equal(back.refund.status, "succeeded");
  const fees = (await rig.rows("payments", { kind: { in: ["fee_late_cancel", "fee_no_show"] }, status: "succeeded" })).filter((row) => row.refunded_cents === 0);
  const kept = (await rig.rows("bookings", { status: { in: ["no_show", "cancelled"] } })).filter((row) => row.quote.outcome && row.quote.outcome.feeCents > 0);
  if (fees.length) await use("admin.fee.waive", { paymentId: fees[0].id });
  else if (kept.length) await use("admin.fee.waive", { bookingId: kept[0].id });

  // The book of people.
  const busy = new Set([].concat(...await Promise.all([
    rig.rows("bookings", { status: { in: ["confirmed", "arrived"] } }), rig.rows("orders", { status: { in: ["received", "making", "ready"] } }), rig.rows("memberships"), rig.rows("credits"), rig.rows("payments", { refunded_cents: { gt: 0 } })
  ])).map((row) => row.client_id));
  const everyone = await rig.rows("clients");
  // Who still has a visit, a plan or something to pay can not be erased, so the ones without come first.
  const people = everyone.filter((row) => !busy.has(row.id)).concat(everyone.filter((row) => busy.has(row.id)));
  await use("admin.client.save", { id: people[1].id, name: people[1].name, tags: ["regular"] });
  await use("admin.client.vehicle.save", { clientId: people[1].id, vehicle: { make: "Honda", model: "Fit" } });
  const added = await use("admin.client.note.add", { clientId: people[1].id, body: "Prefers mornings" });
  await use("admin.client.note.remove", { id: (added.note || (await rig.rows("client_notes", { client_id: people[1].id })).pop()).id });
  await use("admin.client.save", { id: people[2].id, mergeId: people[3].id });
  await use("admin.client.export", { id: people[1].id });
  await use("admin.client.erase", { id: people[0].id });
  await use("admin.clients.import", { rows: [{ name: "Sample Import", email: "import@example.com" }] });
  await photos(rig, use, people[1]);

  // What was sold ahead.
  const vouchers = await rig.rows("vouchers", { status: "active" });
  const money = vouchers.find((row) => row.kind === "gift" && row.balance_cents > 1000 && row.recipient && row.recipient.email);
  await use("admin.voucher.look", { voucherId: (money || vouchers[0]).id }, rig.staff);
  if (money) {
    await use("admin.voucher.redeem", { voucherId: money.id, amountCents: 500, idem: rig.idem() }, rig.staff);
    await use("admin.voucher.adjust", { id: money.id, amountCents: 500, reason: "goodwill", idem: rig.idem() });
    await use("admin.voucher.resend", { id: money.id });
    const other = vouchers.find((row) => row.id !== money.id);
    if (other) await use("admin.voucher.void", { id: other.id, reason: "other" });
  }
  for (const row of vouchers.filter((one) => one.kind === "code").slice(0, 2)) {
    if ((await rig.store.get("vouchers", row.id)).status !== "active") continue;
    await use("admin.voucher.redeem", { voucherId: row.id, uses: 1, idem: rig.idem() }, rig.staff);
    await use("admin.voucher.raincheck", { voucherId: row.id, reason: "rain", idem: rig.idem() }, rig.staff);
  }
  if (config.gift) await use("admin.voucher.issue", { amountCents: 2500, to: { name: "Sample Friend", email: "friend@example.com" }, pay: "cash", idem: rig.idem() });
  if (config.packs.length) await use("admin.purchase.new", { packId: config.packs[0].id, clientId: people[1].id, pay: "cash", idem: rig.idem() }, rig.staff);
  const lot = (await rig.rows("credits", { reason: "pack" })).find((row) => row.client_id !== people[0].id && row.client_id !== people[3].id);
  if (lot) await use("admin.credit.adjust", { clientId: lot.client_id, serviceId: lot.service_id, delta: 1, reason: "goodwill", idem: rig.idem() });
  const members = (await rig.rows("memberships", { status: "active" })).filter((row) => row.client_id !== people[0].id);
  if (members.length) await use("admin.plan.stop", { id: members[0].id });
  if (members.length > 1) { used.add("admin.plan.cardLink"); await rig.call("admin.plan.cardLink", { id: members[1].id }, rig.owner); }

  // Orders, the shelf and the line.
  const orders = await rig.rows("orders", { status: { in: ["received", "making", "ready"] } });
  if (orders.length) {
    rig.clock.set(Math.max(now(), rig.at("2027-01-06 12:00")));
    await use("admin.order.get", { id: orders[0].id }, rig.staff);
    await use("admin.order.time", { id: orders.slice(1).find((row) => row.status === "making").id, minutes: 20 }, rig.staff);
    const steps = ["received", "making", "ready", "picked_up"];
    for (const order of orders.slice(1)) for (const status of steps.slice(steps.indexOf(order.status) + 1)) await use("admin.order.status", { id: order.id, status }, rig.staff);
    await use("admin.order.cancel", { id: orders[0].id, refund: true, reason: "Ran out" });
    await use("admin.order.number", {}, rig.staff);
    const item = config.items.find((one) => !one.hidden && !one.days && one.priceCents > 0 && !(one.groups || []).length && !(one.variants || []).length);
    await use("admin.order.new", { lines: [{ id: item.id, qty: 1 }], pay: "cash", client: { name: "Sample Guest" }, idem: rig.idem() }, rig.staff);
  }
  const shelf = await rig.rows("stock");
  if (shelf.length) await use("admin.stock.set", { id: shelf[0].id, left: 9, soldOut: false }, rig.staff);
  if (config.queue) {
    const { entries } = (await rig.rows("shops"))[0].live_queue;
    const next = entries.find((one) => one.status === "in_line");
    await use("admin.queue.step", { id: next.id, status: "working" }, rig.staff);
    await use("admin.queue.step", { id: next.id, status: "ready" }, rig.staff);
    await use("admin.queue.remove", { id: next.id }, rig.staff);
    await use("admin.queue.add", { lane: config.queue.lanes[0].id, label: "Blue sedan" }, rig.staff);
    await use("admin.queue.pause", { on: true, minutes: 10, reason: "Cleaning" }, rig.staff);
  }

  // The shop itself.
  const [wait] = await rig.rows("waits", { status: "waiting" });
  if (wait) await use("admin.wait.remove", { id: wait.id }, rig.staff);
  const block = (await rig.rows("reservations", { kind: "block", active: true }))[0];
  if (block) await use("admin.block.remove", { id: block.id }, rig.staff);
  await blockSomewhere(rig, use);
  await newVisit(rig, use);
  const far = Engine().time.addDays(dayOf(rig, now()), 5);
  await use("admin.day.close", { date: far, then: "cancel", reason: "Closed", preview: true });
  await use("admin.day.close", { date: far, then: "cancel", reason: "Closed", idem: rig.idem() });
  await use("admin.staff.save", { name: "Kim", email: "kim@example.com", role: "staff", active: true });
  await use("admin.station.open", { name: "Front desk" });
  await use("admin.catalog.save", { set: { "booking.moves": 3 } });
}

async function staffWithChair(rig) {
  const chair = rig.config.resources.find((one) => one.kind === "staff") || rig.config.resources[0];
  const auth = await rig.asStaff("staff", "Mine");
  auth.staff = await rig.store.update("staff", auth.staff.id, { resource_id: chair.id });
  return auth;
}

async function moveOne(rig, use, live) {
  for (const row of (await live()).slice(1, 10)) {
    for (let ahead = 2; ahead < 12; ahead += 1) {
      const request = { date: dayOf(rig, rig.clock.now() + ahead * DAY), lines: row.lines, partySize: row.party_size };
      if (row.address) request.postal = row.address.postal;
      const free = (await rig.ok("slots.day", request)).slots;
      if (!free.length) continue;
      return use("admin.booking.move", { id: row.id, slot: { start: free[0].start, resourceId: free[0].resourceId || row.resource_id } });
    }
  }
  return assert.fail("nothing could be moved");
}

async function blockSomewhere(rig, use) {
  const at = rig.clock.now() + 60 * DAY;
  return use("admin.block.add", { resourceId: rig.config.resources[0].id, start: at, end: at + HOUR, note: "Away" }, rig.staff);
}

async function newVisit(rig, use) {
  // Not one of the person who was just erased: that visit has no address any more.
  const past = (await rig.rows("bookings", { status: "done" })).filter((row) => row.contact && (!serviceOf(rig, row).address || row.address)).pop();
  for (let ahead = 1; ahead < 14; ahead += 1) {
    const request = { date: dayOf(rig, rig.clock.now() + ahead * DAY), lines: past.lines, partySize: past.party_size };
    if (past.address) request.postal = past.address.postal;
    const free = (await rig.ok("slots.day", request)).slots;
    if (!free.length) continue;
    const args = Object.assign({}, request, { slot: { start: free[0].start, resourceId: free[0].resourceId }, client: rig.someone(), pay: "none", idem: rig.idem() });
    delete args.date;
    const asked = rig.config.services.find((one) => one.id === past.lines[0].id).questions.filter((one) => one.required);
    if (asked.length) args.answers = asked.reduce((out, one) => Object.assign(out, { [one.id]: past.answers[one.id] }), {});
    if (past.address) args.address = past.address;
    if (past.vehicle) args.vehicle = { make: "Honda", model: "Fit", year: 2020, color: "Blue" };
    return use("admin.booking.new", args);
  }
  return assert.fail("no room for a new visit");
}

// One transparent pixel.
const DOT = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

async function photos(rig, use, client) {
  // The rig's own addresses can not be opened, and sharing a photo opens it. This is what a device gives.
  rig.files.url = async (where) => (rig.files.kept.has(where) ? "data:image/png;base64," + DOT : null);
  const started = await use("admin.client.photo.add", { clientId: client.id, kind: "before", file: { type: "image/png", base64: DOT }, idem: rig.idem() });
  const photo = started.photo || (await rig.rows("photos"))[0];
  await use("admin.client.photo.share", { id: photo.id, on: true, how: "spoken" });
  await use("admin.client.photo.remove", { id: photo.id });
}

test("every button of the console works on the sample rows, in every trade", async () => {
  const used = new Set(["admin.demo.reset"]); // on its own below
  for (const trade of TRADES) {
    const rig = await seeded(all[trade]());
    try {
      await useConsole(rig, used);
    } catch (error) {
      error.message = trade + ": " + error.message;
      throw error;
    }
    for (let i = 0; i < 3; i += 1) { await rig.ok("sys.sweep", {}, rig.system); rig.clock.forward("12h"); }
    const strangers = (await rig.rows("payments", { sample: true })).filter((row) => row.intent_id);
    assert.deepEqual(strangers, [], "no sample payment ever reached the gateway");
    assert.deepEqual(rig.mail.filter((one) => /\.(\w+)@example\.com/.test(one.to || "")).map((one) => one.to), [], "no sample client got mail");
    await rig.check();
  }
  const missing = globalThis.CoreOps.list().map((one) => one.name).filter((name) => name.startsWith("admin.") && !used.has(name));
  assert.deepEqual(missing, [], "operations this test has not tried");
});

test("the sweep leaves a seeded shop as it is, and sends nothing", async () => {
  for (const trade of TRADES) {
    const rig = await seeded(all[trade]());
    const before = await rig.rows("payments");
    await rig.ok("sys.sweep", {}, rig.system);
    assert.deepEqual((await rig.rows("payments")).length, before.length, trade);
    assert.equal(rig.mail.length, 0);
    assert.deepEqual(await troubles(rig), [], trade);
    await rig.check();
  }
});

test("starting again gives the same demo, twice", async () => {
  for (const trade of TRADES) {
    const rig = await seeded(all[trade]());
    const auth = { kind: "staff", staff: (await rig.rows("staff", { email: "owner@example.com" }))[0], session: { id: "ss_test_x" } };
    const plan = async () => (await rig.rows("bookings")).map((row) => row.id + row.status).sort();
    const first = await plan();
    const done = await rig.ok("admin.demo.reset", {}, auth);
    assert.ok(done.made > 100 || typeof done.made === "object");
    assert.deepEqual(await plan(), first);
    assert.equal((await rig.rows("staff", { email: "owner@example.com" })).length, 1);
    await rig.check();
  }
});
