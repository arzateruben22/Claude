/* Bookings, from the first free time to the visit: ops-book.js on the test rig, with the real engine, payments,
   gift cards and storage. Run it with

     node --test sites/core/test/ops-book.test.mjs

   Every scenario ends with rig.check(), which compares our rows with what the gateway says. */

import assert from "node:assert/strict";
import test from "node:test";
import { start } from "./harness.mjs";
import { start as startPg } from "../server/test/harness-pg.mjs";
import { quick } from "./pace.mjs";
import { barber, carcare, restaurant, spa } from "./shops.mjs";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const LINE = (id, more) => Object.assign({ id: id, qty: 1 }, more);

const DONE = ["succeeded", "authorized"];   // what pay.settle answers when the payment step is over

/* ---------- helpers ---------- */

/* The barbershop with someone who also does the early cut, on Saturdays only. */
function barberEarly() {
  const shop = barber();
  shop.resources[0].services.push("early");
  return shop;
}

/* A haircut with Ana on Thursday at 2: $40, half of it now. */
function cut(rig, more) {
  return Object.assign({ lines: [LINE("cut")], slot: { start: rig.at("2027-01-07 14:00"), resourceId: "ana" }, client: rig.someone(), agreed: true, idem: rig.idem() }, more);
}

function shave(rig, more) {
  return cut(rig, Object.assign({ lines: [LINE("shave")] }, more));
}

function kids(rig, more) {
  return cut(rig, Object.assign({ lines: [LINE("kids")], agreed: undefined }, more));
}

/* Two at a table on a Saturday evening: $20 for each guest is held, three days before. */
function dinner(rig, more) {
  return Object.assign({ lines: [LINE("dinner")], partySize: 2, slot: { start: rig.at("2027-01-16 19:00") }, client: rig.someone(), agreed: true, idem: rig.idem() }, more);
}

const HOME = { line1: "12 Sample Street", city: "Torrance", region: "CA", postal: "90501" };

/* A detail at the customer's place on a Wednesday, when the van is in the north. */
function detail(rig, more) {
  return Object.assign({
    lines: [LINE("full", { variants: { size: "sedan" } })], slot: { start: rig.at("2027-01-13 10:00") }, address: Object.assign({}, HOME),
    vehicle: { make: "Honda", model: "Civic", year: 2020, plate: "7ABC123" }, client: rig.someone(), agreed: true, idem: rig.idem()
  }, more);
}

function massage(rig, more) {
  return Object.assign({
    lines: [LINE("massage", { variants: { length: "60" } })], slot: { start: rig.at("2027-01-08 11:00"), resourceId: "mia" }, answers: { pressure: "Firm" },
    client: rig.someone(), agreed: true, idem: rig.idem()
  }, more);
}

function sauna(rig, more) {
  return Object.assign({ lines: [LINE("session")], slot: { start: rig.at("2027-01-08 10:00") }, client: rig.someone(), agreed: true, idem: rig.idem() }, more);
}

/* Booked and paid. Gives the first answer, with the booking as it is afterwards in `row`. */
async function booked(rig, args, auth) {
  const made = await rig.ok("book.start", args, auth);
  if (made.payment) {
    const paid = await rig.pay(made.payment);
    assert.equal(paid.ok, true, JSON.stringify(paid));
    assert.ok(DONE.includes(paid.status), JSON.stringify(paid));
  }
  made.row = await rowOf(rig, made);
  assert.equal(made.row.status, "confirmed");
  return made;
}

async function rowOf(rig, made) {
  return (await rig.rows("bookings", { ref: made.booking.ref }))[0];
}

/* Straight at the seam, the way the console's operations call it. */
function desk(rig, args, pay, more) {
  return globalThis.CoreOps.book.make(rig.ctx(rig.staff), args, Object.assign({ by: "staff", pay: pay || "none" }, more));
}

async function stopped(promise, code) {
  const err = await promise.then(() => null, (thrown) => thrown);
  assert.ok(err && err.coreStop, "it should stop with " + code + (err ? ", not " + err.stack : ""));
  assert.equal(err.coreStop.code, code, JSON.stringify(err.coreStop));
  return err.coreStop;
}

async function queued(rig, template, where) {
  return (await rig.rows("messages", Object.assign({ template: template }, where))).filter((row) => row.status !== "dropped");
}

/* A gift card bought and paid. Gives the code. */
async function giftCard(rig, args) {
  const made = await rig.ok("gift.start", Object.assign({
    to: { name: "Friend Sample", email: "friend@example.com" }, from: { name: "Giver Sample", email: "giver@example.com" }, idem: rig.idem()
  }, args));
  await rig.pay(made.payment);
  await rig.sweep();
  const found = rig.mail.map((mail) => /Your code: (\S+)/.exec(mail.text)).filter(Boolean).pop();
  assert.ok(found, "the code is in the email: " + rig.mail.map((mail) => mail.text).join("\n---\n"));
  return found[1];
}

async function giftLeft(rig) {
  return (await rig.rows("vouchers")).reduce((sum, row) => sum + row.balance_cents, 0);
}

/* A client who has bought a pack, signed in. */
async function withPack(rig, packId) {
  const client = rig.someone();
  const made = await rig.ok("pack.start", { packId: packId, client: client, idem: rig.idem() });
  await rig.pay(made.payment);
  return { client: client, auth: await rig.asClient(client.email) };
}

/* The owner changes something in the console: from here on the shop is like this. */
function shopNow(rig, change) {
  change(rig.shop);
  Object.assign(rig.config, globalThis.CoreEngine.normalize(rig.shop));
}

async function creditsLeft(rig) {
  return (await rig.rows("credits")).reduce((sum, row) => sum + row.delta, 0);
}

async function refundsOf(rig, bookingId) {
  const payments = await rig.rows("payments", { booking_id: bookingId });
  return payments.reduce((sum, row) => sum + row.refunded_cents, 0);
}

const PRIVATE = ["id", "manageHash", "manage_hash", "idem", "idem_args", "ip_hash", "client_id", "clientId", "visitNotes", "visitData", "note", "holdUntil", "offer", "outcome", "toApply",
  "card_id", "cardId", "customer_id", "intent_id", "token_hash"];

/* Nothing for the shop's eyes only, at any depth of a view. */
function noPrivate(view, allowed) {
  const walk = (value, path) => {
    if (Array.isArray(value)) return value.forEach((one, i) => walk(one, path + "[" + i + "]"));
    if (!value || typeof value !== "object") return undefined;
    return Object.keys(value).forEach((key) => {
      const at = path + "." + key;
      const isThing = /^\.lines\[\d+\]/.test(path); // the id of a service is public
      assert.ok(!PRIVATE.includes(key) || (isThing && ["id", "note"].includes(key)) || (allowed || []).includes(at), at + " should not be in the answer");
      walk(value[key], at);
    });
  };
  walk(view, "");
}

/* ---------- free times ---------- */

test("slots.day lists what is free and never who else is there", async () => {
  const rig = await start(barber());
  const day = await rig.ok("slots.day", { lines: [LINE("cut")], date: "2027-01-07" });
  assert.equal(day.date, "2027-01-07");
  assert.equal(day.reason, null);
  assert.equal(day.slots[0].start, rig.at("2027-01-07 10:00"));
  assert.deepEqual(Object.keys(day.slots[0]).sort(), ["end", "label", "left", "resourceId", "start"]);
  assert.ok(day.slots.every((slot) => slot.left === null), "how many people are free is not told");
  await booked(rig, cut(rig));
  const ana = await rig.ok("slots.day", { lines: [LINE("cut")], date: "2027-01-07", resourceId: "ana" });
  assert.ok(!ana.slots.some((slot) => slot.start === rig.at("2027-01-07 14:00")));
  const any = await rig.ok("slots.day", { lines: [LINE("cut")], date: "2027-01-07" });
  assert.equal(any.slots.find((slot) => slot.start === rig.at("2027-01-07 14:00")).resourceId, "ben");
  await rig.check();
});

test("slots.day gives the reason for an empty day, and refuses what does not exist", async () => {
  const rig = await start(barber());
  const reason = async (date, more) => (await rig.ok("slots.day", Object.assign({ lines: [LINE("cut")], date: date }, more))).reason;
  assert.equal(await reason("2027-01-10"), "closed");
  assert.equal(await reason("2027-03-20"), "too_far");
  assert.equal(await reason("2027-01-05", { resourceId: "ben" }), "closed");
  await rig.refused("slots.day", { lines: [LINE("nothing")], date: "2027-01-07" }, "bad_request");
  await rig.refused("slots.day", { lines: [], date: "2027-01-07" }, "bad_request");
  const car = await start(carcare());
  const zone = async (date, postal) => (await car.ok("slots.day", { lines: [LINE("inside", { variants: { size: "suv" } })], date: date, postal: postal }));
  assert.ok((await zone("2027-01-13", "90501")).slots.length);
  assert.equal((await zone("2027-01-13", "90801")).reason, "not_that_day");
  assert.equal((await zone("2027-01-13", "10001")).reason, "out_of_area");
  await car.refused("slots.day", { lines: [LINE("inside", { variants: { size: "suv" } })], date: "2027-01-13" }, "bad_request");
});

test("slots.day: each gives every person, all also gives what is taken", async () => {
  const rig = await start(barber());
  await booked(rig, cut(rig));
  const two = rig.at("2027-01-07 14:00");
  const at = async (more) => (await rig.ok("slots.day", Object.assign({ lines: [LINE("cut")], date: "2027-01-07" }, more))).slots.filter((slot) => slot.start === two);
  assert.deepEqual((await at({ each: true })).map((slot) => slot.resourceId), ["ben"]);
  const all = await at({ each: true, all: true });
  assert.deepEqual(all.map((slot) => [slot.resourceId, slot.left]).sort(), [["ana", 0], ["ben", null]]);
  assert.equal((await at({ resourceId: "ana", all: true }))[0].left, 0);
  assert.equal((await at({ resourceId: "ana" })).length, 0);
});

test("slots.day counts the places of a session", async () => {
  const rig = await start(spa());
  const left = async () => (await rig.ok("slots.day", { lines: [LINE("session")], date: "2027-01-08" })).slots.find((slot) => slot.start === rig.at("2027-01-08 10:00")).left;
  assert.equal(await left(), 8);
  await booked(rig, sauna(rig, { lines: [LINE("session", { qty: 3 })] }));
  assert.equal(await left(), 5);
  await rig.check();
});

test("slots.days says which days are open, and slots.next the first three times", async () => {
  const rig = await start(barberEarly());
  const answer = await rig.ok("slots.days", { lines: [LINE("cut")], from: "2027-01-05", count: 14 });
  assert.equal(answer.days.length, 14);
  assert.deepEqual(answer.days.map((day) => day.open), [true, true, true, true, true, false, false, true, true, true, true, true, false, false]);
  assert.deepEqual(Object.keys(answer.days[0]).sort(), ["date", "left", "open", "reason"]);
  assert.equal(answer.days[0].left, null);
  assert.equal(answer.days[5].reason, "closed");
  await rig.refused("slots.days", { lines: [LINE("cut")], from: "2027-01-05", count: 43 }, "bad_request");

  const next = await rig.ok("slots.next", { lines: [LINE("cut")] });
  assert.deepEqual(next.slots.map((slot) => slot.start), ["10:00", "10:15", "10:30"].map((time) => rig.at("2027-01-05 " + time)));
  assert.deepEqual(Object.keys(next.slots[0]).sort(), ["date", "end", "label", "left", "resourceId", "start"]);
  assert.equal(next.slots[0].date, "2027-01-05");
  const early = await rig.ok("slots.next", { lines: [LINE("early")], count: 6, scan: 7 });
  assert.ok(early.slots.length && early.slots.every((slot) => slot.date === "2027-01-09"), "only on Saturday");
  assert.equal((await rig.ok("slots.next", { lines: [LINE("early")], scan: 2 })).slots.length, 0);
});

test("slots.next finds a table after midnight only once", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 23:30" });
  const next = await rig.ok("slots.next", { lines: [LINE("dinner")], partySize: 2, count: 6 });
  assert.equal(new Set(next.slots.map((slot) => slot.start)).size, next.slots.length);
  assert.ok(next.slots.every((slot) => slot.start > rig.clock.now()));
});

test("a day that is open but too short says so, to a customer, at the desk and on the waiting list", async () => {
  const shop = barber();
  Object.assign(shop.services[0], { minutes: 180 });
  shop.hoursOn = { "2027-01-07": ["10:00", "12:00"] };
  const rig = await start(shop);
  const long = { lines: [LINE("cut")] };
  const words = "That takes three hours, and we close at 12 PM that day.";
  for (const who of [undefined, rig.staff]) {
    const day = await rig.ok("slots.day", Object.assign({ date: "2027-01-07" }, long), who);
    assert.deepEqual([day.slots, day.reason, day.message], [[], "short_day", words]);
    const { days } = await rig.ok("slots.days", Object.assign({ from: "2027-01-07", count: 2 }, long), who);
    assert.deepEqual([days[0].open, days[0].reason, days[0].message], [false, "short_day", words]);
    assert.deepEqual([days[1].open, days[1].reason, "message" in days[1]], [true, null, false]);
  }
  // Something shorter fits that day, and is full when it is full.
  const kid = { lines: [LINE("kids")], date: "2027-01-07" };
  assert.deepEqual(Object.keys(await rig.ok("slots.day", kid)).sort(), ["date", "ok", "reason", "slots"]);
  await rig.refused("wait.join", wish(rig, Object.assign({ date: "2027-01-07" }, long)), "closed").then((error) => {
    assert.deepEqual([error.reason, error.message], ["short_day", words], "there is nothing to wait for");
  });
  for (const id of ["ana", "ben"]) await rig.store.insert("reservations", { resource_id: id, start_at: rig.at("2027-01-07 00:00"), end_at: rig.at("2027-01-08 00:00"), kind: "block", units: 1, capacity: 1 });
  assert.equal((await rig.ok("slots.day", kid)).reason, "full");
  assert.equal((await rig.ok("slots.day", Object.assign({ date: "2027-01-07" }, long))).reason, "short_day");
  await rig.ok("wait.join", wish(rig, kid));
  const refusal = await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-07 10:00") } }), "closed");
  assert.deepEqual([refusal.reason, refusal.message], ["short_day", words]);
});

test("three hours of work at 4 PM: today is too short, and the next free time is tomorrow", async () => {
  const shop = barber();
  Object.assign(shop.services[0], { minutes: 180 });
  const rig = await start(shop, { at: "2027-01-05 16:00" });
  const today = { lines: [LINE("cut")], date: "2027-01-05" };
  const words = "That takes three hours, and we close at 7 PM that day.";
  assert.deepEqual(await rig.ok("slots.day", today), { ok: true, date: "2027-01-05", slots: [], reason: "short_day", message: words });
  assert.equal((await rig.ok("slots.day", today, rig.staff)).slots.length, 1, "at the desk without notice it just fits");
  rig.clock.forward("6m");
  assert.equal((await rig.ok("slots.day", today, rig.staff)).message, words);
  const next = await rig.ok("slots.next", { lines: [LINE("cut")] });
  assert.deepEqual([next.slots[0].date, next.reason, "message" in next], ["2027-01-06", null, false]);
});

test("slots.next says why there is nothing", async () => {
  const shop = barber();
  Object.assign(shop.services[0], { minutes: 600 });
  const rig = await start(shop);
  const why = async (more) => {
    const answer = await rig.ok("slots.next", Object.assign({ lines: [LINE("cut")] }, more));
    assert.deepEqual(answer.slots, []);
    return [answer.reason, answer.message];
  };
  assert.deepEqual(await why(), ["short_day", "That takes ten hours, and none of these days has that much time left."]);
  assert.deepEqual(await why({ scan: 1 }), ["short_day", "That takes ten hours, and we close at 7 PM that day."]);
  rig.clock.set("2027-01-10 09:00"); // a Sunday, then a Monday
  assert.deepEqual(await why({ scan: 2 }), ["closed", undefined]);
  await rig.store.insert("reservations", { resource_id: "ana", start_at: rig.at("2027-01-12 00:00"), end_at: rig.at("2027-01-13 00:00"), kind: "block", units: 1, capacity: 1 });
  assert.deepEqual(await why({ lines: [LINE("shave")], scan: 3 }), ["full", undefined]);
});

test("for a member of the staff the rules of the counter apply", async () => {
  const rig = await start(barberEarly(), { at: "2027-01-07 14:07" });
  const query = { lines: [LINE("cut")], date: "2027-01-07", resourceId: "ana" };
  const visitor = await rig.ok("slots.day", query);
  assert.equal(visitor.slots[0].start, rig.at("2027-01-07 15:15"));
  const staff = await rig.ok("slots.day", query, rig.staff);
  assert.equal(staff.slots[0].start, rig.at("2027-01-07 14:05"), "the five minutes that have just begun");
  const early = { lines: [LINE("early")], date: "2027-01-08" };
  assert.equal((await rig.ok("slots.day", early)).slots.length, 0);
  assert.ok((await rig.ok("slots.day", early, rig.staff)).slots.length > 0);
  assert.ok((await rig.ok("slots.day", { lines: [LINE("cut")], date: "2027-09-01" }, rig.staff)).slots.length > 0);
});

test("a time whose payment was never finished is free again when its minutes are up, before the sweep", async () => {
  const rig = await start(barber());
  await rig.ok("book.start", cut(rig));
  const free = async () => (await rig.ok("slots.day", { lines: [LINE("cut")], date: "2027-01-07", resourceId: "ana" })).slots.some((slot) => slot.start === rig.at("2027-01-07 14:00"));
  assert.equal(await free(), false);
  rig.clock.forward("11m");
  assert.equal(await free(), true);
  await booked(rig, cut(rig));
  assert.deepEqual((await rig.rows("bookings")).map((row) => row.status).sort(), ["confirmed", "expired"]);
  await rig.check();
});

test("42 days are looked at quickly", async () => {
  const shop = barber();
  shop.resources = ["ana", "ben", "cleo"].map((id) => ({ id: id, kind: "staff", name: id }));
  shop.services = shop.services.map((service) => Object.assign({}, service, { resources: undefined }));
  shop.booking.horizonDays = 60;
  const rig = await start(shop);
  const Engine = globalThis.CoreEngine;
  let count = 0;
  await rig.store.tx(async (tx) => {
    for (let day = 0; day < 60; day += 1) {
      const date = Engine.time.addDays("2027-01-05", day);
      for (const person of ["ana", "ben", "cleo"]) {
        for (let hour = 10; hour < 19; hour += 1) {
          const at = rig.at(date + " " + hour + ":00");
          await tx.insert("reservations", { resource_id: person, start_at: at, end_at: at + 45 * 60000, booking_id: "bk_busy_" + count, units: 1, capacity: 1 });
          count += 1;
        }
      }
    }
  });
  await quick("slots.days, 42 days, 3 people, " + count + " reservations", 15, () => rig.ok("slots.days", { lines: [LINE("cut", { options: ["beard"] })], from: "2027-01-05", count: 42 }));
});

/* ---------- the quote ---------- */

test("a quote asked for again has the discounts of that moment", async () => {
  const shop = barber();
  shop.deals = [{ id: "new-year", name: "New year", percent: 20, on: "services" }];
  shop.codes = [{ code: "ONCE", cents: 1500, on: "any", minCents: 0, until: null, once: true }, { code: "WEEK", cents: 1500, on: "any", minCents: 0, until: "2027-01-05", once: false }];
  const rig = await start(shop);
  const client = rig.someone();
  await booked(rig, cut(rig, { client: client, slot: { start: rig.at("2027-01-06 10:00"), resourceId: "ana" } }));
  const me = await rig.asClient(client.email);
  const ask = (code) => ({ lines: [LINE("cut")], slot: { start: rig.at("2027-01-07 14:00"), resourceId: "ana" }, code: code });
  const seen = async (code) => {
    const quote = await rig.ok("quote.get", ask(code), me);
    assert.equal(quote.discounts.reduce((sum, one) => sum + one.cents, 0), quote.discountCents);
    return quote.discounts.map((one) => [one.kind, one.cents]);
  };
  assert.deepEqual([await seen(), await seen("ONCE"), await seen("WEEK")], [[["deal", 800]], [["code", 1500]], [["code", 1500]]]);

  // The code is used on something else in the meantime, and the other one ends that night.
  await booked(rig, cut(rig, { client: undefined, slot: { start: rig.at("2027-01-08 10:00"), resourceId: "ana" }, code: "ONCE" }), me);
  rig.clock.set("2027-01-06 09:00");
  for (const code of ["ONCE", "WEEK"]) {
    await rig.refused("quote.get", ask(code), "code_invalid", me);
    await rig.refused("book.start", cut(rig, { client: undefined, code: code }), "code_invalid", me);
  }
  assert.deepEqual(await seen(), [["deal", 800]]);

  // The owner ends the deal: gone from the next quote, and from what is booked on it.
  shopNow(rig, (now) => { now.deals = []; });
  assert.deepEqual(await seen(), []);
  const made = await booked(rig, cut(rig, { client: undefined }), me);
  assert.deepEqual([made.quote.discounts, made.quote.discountCents, made.quote.totalCents], [[], 0, 4000]);
  await rig.check();
});

test("quote.get prices a visit, a gift and a pack, and writes nothing", async () => {
  const rig = await start(barber());
  const quote = await rig.ok("quote.get", { lines: [LINE("fade", { options: ["beard"] })], slot: { start: rig.at("2027-01-07 14:00"), resourceId: "ana" } });
  // Ana's fade is $50, the beard $10, half of it now.
  assert.deepEqual([quote.totalCents, quote.dueNowCents, quote.dueLaterCents, quote.policy.type], [6000, 3000, 3000, "deposit"]);
  assert.ok(quote.policy.sentences.now.includes("$30"));
  assert.equal((await rig.ok("quote.get", { kind: "pack", packId: "five-cuts" })).totalCents, 18000);
  assert.equal((await rig.ok("quote.get", { kind: "gift", amountCents: 5000 })).totalCents, 5000);
  assert.equal((await rig.ok("quote.get", { lines: [LINE("cut")], code: "first10" })).totalCents, 3600);
  await rig.refused("quote.get", { lines: [LINE("cut")], code: "NOPE" }, "code_invalid");
  await rig.refused("quote.get", { lines: [LINE("cut")], giftCode: "ABCD-EFGH-JKLM" }, "gift_invalid");
  await rig.refused("quote.get", { lines: [LINE("cut")], useCredit: true }, "sign_in");
  await rig.refused("quote.get", { kind: "surprise", lines: [LINE("cut")] }, "bad_request");
  assert.equal((await rig.rows("bookings")).length, 0);
});

/* ---------- a booking, from the first page to the visit ---------- */

test("a deposit: pending, paid, confirmed, told to both", async () => {
  const rig = await start(barber());
  const args = cut(rig);
  const made = await rig.ok("book.start", args);
  assert.deepEqual(Object.keys(made).sort(), ["booking", "message", "ok", "payment", "quote", "token"]);
  assert.equal(made.booking.status, "pending");
  assert.match(made.booking.ref, /^[A-HJ-NP-Z2-9]{6}$/);
  assert.equal(made.payment.amountCents, 2000);
  assert.equal(made.payment.mode, "pay");
  assert.equal(made.quote.dueNowCents, 2000);
  noPrivate(made.booking);
  let row = await rowOf(rig, made);
  assert.equal(row.hold_until, rig.clock.now() + 10 * 60000);
  assert.equal(row.agreed_at, rig.clock.now());
  assert.ok(row.ip_hash && row.ip_hash !== rig.ip);
  assert.equal((await rig.rows("clients"))[0].provisional, true);
  assert.equal((await rig.rows("messages")).length, 0, "nobody is told before it is paid");

  const paid = await rig.pay(made.payment);
  assert.equal(paid.status, "succeeded");
  assert.equal(paid.booking.status, "confirmed");
  row = await rowOf(rig, made);
  assert.equal(row.status, "confirmed");
  assert.equal(row.hold_until, null);
  assert.equal(row.ip_hash, null);
  assert.ok(row.card_id, "the card is kept for a fee");
  assert.equal((await rig.rows("clients"))[0].provisional, false);
  assert.equal((await queued(rig, "booking_confirmed")).length, 1);
  assert.equal((await queued(rig, "owner_alert")).length, 1);
  const reminder = (await queued(rig, "booking_reminder"))[0];
  assert.equal(reminder.send_after, row.start_at - DAY);
  assert.equal(reminder.data.start, row.start_at);

  await rig.sweep();
  const mail = rig.mail.find((one) => one.to === args.client.email);
  assert.ok(mail.text.includes("#m=" + made.token), "the link to the booking");
  rig.clock.set("2027-01-06 14:01");
  await rig.sweep();
  assert.equal(rig.mail.filter((one) => one.to === args.client.email).length, 2, "and one reminder");
  await rig.check();
});

test("a visit within 26 hours gets no reminder", async () => {
  const rig = await start(barber());
  await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-06 11:00"), resourceId: "ana" } })); // 26 hours away
  assert.equal((await queued(rig, "booking_reminder")).length, 0);
  await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-06 11:30"), resourceId: "ana" } }));
  assert.equal((await queued(rig, "booking_reminder")).length, 1);
});

test("a card on file: nothing is charged, the card is kept", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", shave(rig));
  assert.equal(made.payment.mode, "setup");
  assert.equal(made.payment.amountCents, 0);
  await rig.pay(made.payment);
  const row = await rowOf(rig, made);
  assert.equal(row.status, "confirmed");
  assert.ok(row.card_id);
  assert.equal(globalThis.CoreEngine.due(row, await rig.rows("payments")).dueCents, 4000);
  await rig.check();
});

test("no policy: confirmed at once, nothing to agree to", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", kids(rig));
  assert.equal(made.booking.status, "confirmed");
  assert.equal(made.payment, null);
  assert.ok(made.token);
  assert.equal((await rowOf(rig, made)).agreed_at, null);
  assert.equal((await queued(rig, "booking_confirmed")).length, 1);
  await rig.check();
});

test("a prepaid session, and the weekend price", async () => {
  const rig = await start(spa());
  const made = await booked(rig, sauna(rig, { slot: { start: rig.at("2027-01-09 10:00") }, lines: [LINE("session", { qty: 2 })] }));
  assert.equal(made.quote.totalCents, 9000);
  assert.equal(made.payment.amountCents, 9000);
  const payment = (await rig.rows("payments"))[0];
  assert.equal(payment.kind, "prepay");
  assert.equal(made.row.end_at - made.row.start_at, 75 * 60000);
  await rig.check();
});

test("a table with a hold: the card now, the hold three days before, let go on a free cancel", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig));
  assert.equal(made.payment.mode, "setup");
  assert.equal(made.quote.holdWhen, "later");
  assert.equal(made.row.hold_at, rig.at("2027-01-13 19:00"));
  rig.clock.set("2027-01-13 19:05");
  await rig.sweep();
  const hold = (await rig.rows("payments", { kind: "hold" }))[0];
  assert.deepEqual([hold.status, hold.amount_cents], ["authorized", 4000]);
  assert.equal((await rowOf(rig, made)).hold_at, null);
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.equal(seen.cancelOutcome.feeCents, 0);
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.equal(gone.booking.status, "cancelled");
  assert.equal(gone.outcome.releaseHold, true);
  assert.equal((await rig.store.get("payments", hold.id)).status, "canceled");
  await rig.check();
});

test("a table for tomorrow: the hold is placed at the payment step, and a late cancel takes a part of it", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, { slot: { start: rig.at("2027-01-07 19:00") }, partySize: 3 }));
  assert.equal(made.payment.mode, "hold");
  assert.equal(made.payment.holdCents, 6000);
  assert.equal(made.row.hold_at, null);
  rig.clock.set("2027-01-07 12:00");
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.equal(gone.outcome.fromHoldCents, 3000); // $10 for each guest
  const hold = (await rig.rows("payments", { kind: "fee_late_cancel" }))[0] || (await rig.rows("payments", { mode: "hold" }))[0];
  assert.equal(hold.captured_cents, 3000);
  await rig.check();
});

test("catering: a deposit, the rest two days before", async () => {
  const rig = await start(restaurant());
  const args = Object.assign(dinner(rig), { lines: [LINE("catering", { qty: 20 })], partySize: undefined, slot: { start: rig.at("2027-01-16 00:00") }, address: HOME });
  const made = await booked(rig, args);
  assert.deepEqual([made.quote.totalCents, made.quote.dueNowCents], [48000, 12000]);
  assert.equal(made.row.balance_at, rig.at("2027-01-14 00:00"));
  assert.equal(made.row.address.line1, HOME.line1);
  rig.clock.set("2027-01-14 00:05");
  await rig.sweep();
  const balance = (await rig.rows("payments", { kind: "balance" }))[0];
  assert.deepEqual([balance.status, balance.captured_cents], ["succeeded", 36000]);
  assert.equal((await rowOf(rig, made)).balance_at, null);
  assert.equal((await rig.ok("manage.get", { token: made.token })).booking.due, 0);
  await rig.check();
});

test("car care: the van, the address, the car, the answers", async () => {
  const rig = await start(carcare());
  const made = await booked(rig, detail(rig, { answers: { water: true, marks: [{ x: 0.2, y: 0.5 }] }, note: "Gate code at the door" }));
  assert.equal(made.row.zone, "north");
  assert.equal(made.row.resource_id, "van-1");
  assert.equal(made.row.answers.water, true);
  assert.deepEqual(made.row.answers.marks, [{ x: 0.2, y: 0.5 }]);
  assert.equal(made.row.note, "Gate code at the door");
  assert.equal(made.row.vehicle.plate, "7ABC123");
  const cars = await rig.rows("vehicles");
  assert.equal(cars.length, 1, "a new client's car goes into the client book");
  assert.equal(made.row.vehicle_id, cars[0].id);
  await rig.check();
});

test("a paint job over two days leaves the car in the bay", async () => {
  const rig = await start(carcare());
  const day = (await rig.ok("slots.day", { lines: [LINE("paint")], date: "2027-01-12" })).slots[0];
  const made = await booked(rig, detail(rig, { lines: [LINE("paint")], slot: { start: day.start, resourceId: day.resourceId }, address: undefined }));
  assert.equal(made.quote.totalCents, 90000);
  assert.equal(made.row.end_at, day.end);
  assert.ok(day.end - day.start > DAY);
  assert.equal(made.row.address, null);
  await rig.check();
  // The link lives until a day after the car went home, not after it was brought.
  rig.clock.set("2027-01-14 16:59");
  assert.equal((await rig.ok("manage.get", { token: made.token })).booking.end, rig.at("2027-01-13 17:00"));
  rig.clock.set("2027-01-14 17:00");
  await rig.refused("manage.get", { token: made.token }, "expired");
});

/* ---------- what is checked before anything is written ---------- */

test("the contact the shop asks for", async () => {
  const rig = await start(barber());
  assert.equal((await rig.refused("book.start", cut(rig, { client: undefined }), "bad_request")).field, "client.name");
  assert.equal((await rig.refused("book.start", cut(rig, { client: { name: "Pat Sample" } }), "bad_request")).field, "client.email");
  await rig.ok("book.start", cut(rig, { client: { name: "Pat Sample", phone: "310-555-0199" } }));
  const spaRig = await start(spa());
  assert.equal((await spaRig.refused("book.start", massage(spaRig, { client: { name: "Pat Sample", phone: "310-555-0199" } }), "bad_request")).field, "client.email");
  const shop = barber();
  shop.booking.contact = "phone";
  const phone = await start(shop);
  assert.equal((await phone.refused("book.start", cut(phone, { client: { name: "Pat Sample", email: "pat@example.com" } }), "bad_request")).field, "client.phone");
  assert.equal((await rig.rows("bookings")).length, 1);
});

test("agreeing, the time, the address, the note", async () => {
  const rig = await start(barber());
  assert.equal((await rig.refused("book.start", cut(rig, { agreed: undefined }), "bad_request")).field, "agreed");
  assert.equal((await rig.refused("book.start", cut(rig, { agreed: false }), "bad_request")).field, "agreed");
  await rig.refused("book.start", cut(rig, { slot: undefined }), "bad_request");
  assert.equal((await rig.refused("book.start", cut(rig, { note: "x".repeat(501) }), "bad_request")).field, "note");
  await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-05 09:45"), resourceId: "ana" } }), "closed");
  await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-05 14:07"), resourceId: "ana" } }), "bad_request");
  await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-04 14:00"), resourceId: "ana" } }), "too_soon");
  await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-03-18 14:00"), resourceId: "ana" } }), "too_far");
  await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-10 14:00"), resourceId: "ana" } }), "closed");
  const car = await start(carcare());
  assert.equal((await car.refused("book.start", detail(car, { address: undefined, postal: "90501" }), "bad_request")).field, "address.line1");
  await car.refused("book.start", detail(car, { address: Object.assign({}, HOME, { postal: "10001" }) }), "out_of_area");
  // The van goes to the address, not to the ZIP that was typed to see the times.
  await car.refused("book.start", detail(car, { postal: "90501", address: Object.assign({}, HOME, { postal: "90801" }) }), "out_of_area");
  assert.equal((await rig.rows("bookings")).length + (await car.rows("bookings")).length, 0);
  assert.equal((await rig.rows("reservations")).length, 0);
});

test("answers are checked against the questions", async () => {
  const rig = await start(spa());
  const field = async (answers) => (await rig.refused("book.start", massage(rig, { answers: answers }), "bad_request")).field;
  assert.equal(await field(undefined), "answers.pressure");
  assert.equal(await field({ pressure: "  " }), "answers.pressure");
  assert.equal(await field({ pressure: "Brutal" }), "answers.pressure");
  assert.equal(await field({ pressure: "Firm", other: 1 }), "answers.other");
  assert.equal(await field({ pressure: "Firm", where: [{ x: 1.2, y: 0 }] }), "answers.where");
  assert.equal(await field({ pressure: "Firm", where: [{ x: 0.2, y: 0, note: "hi" }] }), "answers.where");
  assert.equal(await field({ pressure: "Firm", where: Array.from({ length: 31 }, () => ({ x: 0.1, y: 0.1 })) }), "answers.where");
  assert.equal(await field({ pressure: "Firm", where: "neck" }), "answers.where");
  await rig.ok("book.start", massage(rig, { answers: { pressure: "Firm", where: Array.from({ length: 30 }, () => ({ x: 0.1, y: 0.1 })) } }));

  const shop = spa();
  shop.services[0].questions[1] = Object.assign(shop.services[0].questions[1], { parts: [{ id: "neck", name: "Neck" }, { id: "back", name: "Back" }], marks: [{ id: "sore", name: "Sore" }] });
  shop.services[0].questions.push({ id: "age", label: "Your age", type: "number" }, { id: "ok", label: "I am well today", type: "check", required: true }, { id: "how", label: "How did you find us?", type: "text" });
  const map = await start(shop);
  const base = { pressure: "Firm", ok: true };
  const bad = async (answers) => (await map.refused("book.start", massage(map, { answers: Object.assign({}, base, answers) }), "bad_request")).field;
  assert.equal(await bad({ where: { knee: "sore" } }), "answers.where");
  assert.equal(await bad({ where: { neck: "blue" } }), "answers.where");
  assert.equal(await bad({ where: [{ x: 0.1, y: 0.1 }] }), "answers.where");
  assert.equal(await bad({ age: "old" }), "answers.age");
  assert.equal(await bad({ ok: false }), "answers.ok");
  assert.equal(await bad({ ok: "yes" }), "answers.ok");
  assert.equal(await bad({ how: "x".repeat(201) }), "answers.how");
  const made = await map.ok("book.start", massage(map, { answers: Object.assign({ where: { neck: "sore" }, age: 40, how: "" }, base) }));
  assert.deepEqual((await rowOf(map, made)).answers, { pressure: "Firm", where: { neck: "sore" }, age: 40, ok: true });
});

test("a map question with its own drawing takes the places of the drawing", async () => {
  const shop = spa();
  shop.services[0].questions[1].figure = { views: [{ id: "front", parts: [{ id: "neck" }] }, { id: "back", parts: [{ id: "spine" }] }], marks: [{ id: "sore" }] };
  const rig = await start(shop);
  const send = (where) => massage(rig, { answers: { pressure: "Firm", where: where } });
  await rig.refused("book.start", send({ knee: "sore" }), "bad_request");
  await rig.refused("book.start", send({ neck: "blue" }), "bad_request");
  const made = await rig.ok("book.start", send({ neck: "sore", spine: "sore" }));
  assert.deepEqual((await rowOf(rig, made)).answers.where, { neck: "sore", spine: "sore" });
});

test("prices and names come from the shop, never from the page", async () => {
  const rig = await start(barber());
  await rig.refused("book.start", cut(rig, { lines: [Object.assign(LINE("cut"), { priceCents: 1 })] }), "bad_request");
  await rig.refused("book.start", Object.assign(cut(rig), { quote: { totalCents: 1 } }), "bad_request");
  await rig.refused("book.start", Object.assign(cut(rig), { zone: "north" }), "bad_request");
  await rig.refused("book.start", Object.assign(cut(rig), { clientId: "cl_x" }), "bad_request");
});

/* ---------- limits, repeats and two at once ---------- */

test("two people at once on one time: one gets it, the other the next three", async () => {
  const rig = await start(barber());
  const answers = await Promise.all([rig.call("book.start", cut(rig)), rig.call("book.start", cut(rig))]);
  const won = answers.filter((one) => one.ok);
  const lost = answers.filter((one) => !one.ok);
  assert.equal(won.length, 1);
  assert.equal(lost[0].error.code, "slot_taken");
  assert.deepEqual(lost[0].error.next.map((slot) => slot.start), ["14:30", "14:45", "15:00"].map((time) => rig.at("2027-01-07 " + time)));
  assert.ok(lost[0].error.next.every((slot) => slot.resourceId === "ana"));
  assert.ok(lost[0].error.message.includes("next three"));
  await rig.check();
});

test("the last times of the day lead into the next days, and to none at all", async () => {
  const rig = await start(barber());
  await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-07 18:30"), resourceId: "ana" } }));
  const error = await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-07 18:30"), resourceId: "ana" } }), "slot_taken");
  assert.equal(error.next[0].start, rig.at("2027-01-08 10:00"));
  assert.equal(error.next[0].date, "2027-01-08");
  const shop = barber();
  shop.booking.horizonDays = 2;
  const short = await start(shop);
  await booked(short, cut(short, { slot: { start: short.at("2027-01-07 18:30"), resourceId: "ana" } }));
  const none = await short.refused("book.start", cut(short, { slot: { start: short.at("2027-01-07 18:30"), resourceId: "ana" } }), "slot_taken");
  assert.deepEqual(none.next, []);
});

test("the last places of a session are not sold twice", async () => {
  const rig = await start(spa());
  await booked(rig, sauna(rig, { lines: [LINE("session", { qty: 7 })] }));
  const answers = await Promise.all([rig.call("book.start", sauna(rig)), rig.call("book.start", sauna(rig))]);
  assert.deepEqual(answers.map((one) => one.ok).sort(), [false, true]);
  const error = answers.find((one) => !one.ok).error;
  assert.equal(error.code, "slot_taken");
  assert.equal(error.next[0].start, rig.at("2027-01-08 11:30"));
  assert.equal(error.next[0].left, 8);
  await rig.check();
});

test("sent twice it is one booking, with the same answer", async () => {
  const rig = await start(barber());
  const args = cut(rig);
  const [first, second] = await Promise.all([rig.ok("book.start", args), rig.ok("book.start", args)]);
  assert.equal(first.booking.ref, second.booking.ref);
  assert.equal(first.token, second.token);
  assert.equal(first.payment.id, second.payment.id);
  assert.equal((await rig.rows("bookings")).length, 1);
  assert.equal((await rig.rows("payments")).length, 1);
  await rig.refused("book.start", Object.assign({}, args, { note: "Something else" }), "conflict");
  await rig.pay(first.payment);
  const after = await rig.ok("book.start", args);
  assert.equal(after.booking.status, "confirmed");
  assert.equal(after.payment, null);
  assert.equal(after.token, null, "a link is not handed out again for a finished booking");
  await rig.check();
});

test("sent again after its minutes ran out it is over", async () => {
  const rig = await start(barber());
  const args = cut(rig);
  await rig.ok("book.start", args);
  rig.clock.forward("11m");
  await rig.sweep();
  await rig.refused("book.start", args, "expired");
  await rig.check();
});

test("two unfinished bookings for one customer, also when three come at once", async () => {
  const rig = await start(barber());
  const client = rig.someone();
  const at = (time) => cut(rig, { client: client, slot: { start: rig.at("2027-01-07 " + time), resourceId: "ana" } });
  const answers = await Promise.all(["10:00", "11:00", "12:00"].map((time) => rig.call("book.start", at(time))));
  assert.equal(answers.filter((one) => one.ok).length, 2);
  assert.equal(answers.find((one) => !one.ok).error.code, "rate_limited");
  // Finishing one, or giving one up, makes room.
  await rig.ok("manage.cancel", { token: answers.find((one) => one.ok).token });
  await rig.ok("book.start", at("15:00"));
  rig.clock.forward("11m");
  await rig.ok("book.start", at("16:00"));
  await rig.sweep();
  await rig.check();
});

test("five unfinished bookings from one connection", async () => {
  const rig = await start(barber());
  for (const time of ["10:00", "11:00", "12:00", "13:00", "14:00"]) await rig.ok("book.start", cut(rig, { slot: { start: rig.at("2027-01-07 " + time), resourceId: "ana" } }));
  await rig.refused("book.start", cut(rig, { slot: { start: rig.at("2027-01-07 15:00"), resourceId: "ana" } }), "rate_limited");
  rig.ip = "203.0.113.8";
  await rig.ok("book.start", cut(rig, { slot: { start: rig.at("2027-01-07 15:00"), resourceId: "ana" } }));
  await rig.check();
});

test("four free visits coming up is enough for one customer. Paid ones do not count", async () => {
  const rig = await start(barber());
  const client = rig.someone();
  const time = (n) => ({ start: rig.at("2027-01-07 1" + n + ":00"), resourceId: "ana" });
  await booked(rig, cut(rig, { client: client, slot: time(6) }));
  for (let n = 0; n < 4; n += 1) await booked(rig, kids(rig, { client: client, slot: time(n) }));
  rig.clock.forward("11m"); // so that it is not refused for the number of tries
  const error = await rig.refused("book.start", kids(rig, { client: client, slot: time(5) }), "not_allowed");
  assert.ok(error.message.includes("4 visits"));
  await booked(rig, cut(rig, { client: client, slot: time(5) }));
  await rig.check();
});

/* ---------- payments that go wrong ---------- */

test("a declined card, then a good one", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig));
  const no = await rig.pay(made.payment, "declined");
  assert.equal(no.status, "open");
  assert.equal((await rowOf(rig, made)).status, "pending");
  const yes = await rig.pay(made.payment);
  assert.equal(yes.status, "succeeded");
  assert.equal((await rowOf(rig, made)).status, "confirmed");
  await rig.check();
});

test("nobody pays: the time goes back, and so does the code", async () => {
  const rig = await start(barber());
  const client = rig.someone();
  const made = await rig.ok("book.start", cut(rig, { client: client, code: "FIRST10" }));
  assert.equal(made.quote.totalCents, 3600);
  rig.clock.forward("11m");
  await rig.sweep();
  assert.equal((await rowOf(rig, made)).status, "expired");
  assert.equal((await rig.rows("reservations", { active: true })).length, 0);
  await booked(rig, cut(rig, { client: client, code: "FIRST10" }));
  await rig.refused("book.start", cut(rig, { client: client, code: "FIRST10", slot: { start: rig.at("2027-01-07 16:00"), resourceId: "ana" } }), "code_invalid");
  await rig.refused("manage.cancel", { token: made.token }, "expired");
  assert.equal((await rig.ok("manage.cancel", { token: made.token, unpaid: true })).booking.status, "expired", "gone is what the payment step wanted");
  await rig.check();
});

test("a price that moved between the page and the press: nothing happens, and the answer has the new one", async () => {
  const rig = await start(barber());
  const args = cut(rig, { expectCents: 2000 });
  shopNow(rig, (now) => { now.services.find((one) => one.id === "cut").priceCents = 5000; });
  const error = await rig.refused("book.start", args, "conflict");
  assert.deepEqual([error.field, error.cents, error.quote.dueNowCents, error.quote.totalCents, error.message], ["expectCents", 2500, 2500, 5000, "It is $25 now. Please check and try again."]);
  assert.deepEqual([(await rig.rows("bookings")).length, (await rig.rows("payments")).length, (await rig.rows("reservations")).length], [0, 0, 0]);
  const made = await rig.ok("book.start", Object.assign({}, args, { expectCents: error.cents }));
  assert.equal(made.payment.amountCents, 2500);
  assert.equal((await rig.ok("book.start", Object.assign({}, args, { expectCents: error.cents }))).payment.id, made.payment.id, "sent twice it is one booking");
  await rig.ok("book.start", cut(rig, { slot: { start: rig.at("2027-01-08 14:00"), resourceId: "ana" } })); // a page that does not say
  await rig.check();
});

test("a shop with another word for a visit says it in the terms and in every message", async () => {
  const shop = carcare();
  shop.words = { visit: "drop-off" };
  const rig = await start(shop);
  const client = rig.someone();
  const quote = await rig.ok("quote.get", { kind: "booking", lines: [LINE("full", { variants: { size: "sedan" } })] });
  assert.match(JSON.stringify(quote.policy.sentences), /drop-off/);
  const made = await booked(rig, detail(rig, { client: client }));
  await rig.sweep();
  await rig.ok("manage.cancel", { token: made.token });
  await rig.sweep();
  const mine = rig.mail.filter((mail) => mail.to === client.email);
  assert.ok(mine.length >= 2);
  const said = JSON.stringify([made.booking.quote.policy.sentences, mine.map((mail) => [mail.subject, mail.text])]);
  assert.ok(!/\bvisit\b/i.test(said), said);
  await rig.check();
});

/* ---------- going back from the payment step ---------- */

test("given up before it was paid: everything is free again in the same moment, and nothing says cancelled", async () => {
  const rig = await start(barber());
  const code = await giftCard(rig, { amountCents: 1000 });
  const sent = rig.mail.length;
  const client = rig.someone();
  const args = cut(rig, { client: client, code: "FIRST10", giftCode: code });
  const made = await rig.ok("book.start", args);
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.deepEqual([gone.booking.status, gone.outcome.feeCents, gone.message], ["expired", 0, "Nothing was charged, and that time is not kept any more."]);
  const row = await rowOf(rig, made);
  assert.deepEqual([row.cancelled_at, row.cancelled_by, row.fee_done, row.ip_hash], [null, null, false, null]);
  const payment = await rig.store.get("payments", made.payment.id);
  assert.equal(payment.status, "canceled");
  assert.equal((await rig.gateway.get(payment.intent_id)).status, "canceled", "nobody can pay it any more");
  assert.equal((await rig.ok("gift.check", { code: code })).balanceCents, 1000);
  assert.deepEqual([(await rig.rows("reservations", { active: true })).length, (await rig.rows("code_uses")).length], [0, 0]);
  // Pressed twice it is the same answer. The first request sent again starts nothing.
  assert.deepEqual(await rig.ok("manage.cancel", { token: made.token }), gone);
  await rig.refused("book.start", args, "expired");
  // The same person, the same time, with an extra, the same code and the same card.
  await booked(rig, Object.assign({}, args, { lines: [LINE("cut", { options: ["beard"] })], idem: rig.idem() }));
  await rig.sweep();
  const words = rig.mail.slice(sent).map((mail) => mail.subject).join("|");
  assert.ok(!/cancel/i.test(words), words);
  const mine = await rig.ok("account.me", {}, await rig.asClient(client.email));
  assert.deepEqual([mine.upcoming.length, mine.past.length], [1, 0]);
  await rig.check();
});

test("going back and forth does not use up the tries of a customer", async () => {
  const rig = await start(barber());
  const client = rig.someone();
  for (let n = 0; n < 9; n += 1) {
    const made = await rig.ok("book.start", cut(rig, { client: client }));
    await Promise.all([rig.ok("manage.cancel", { token: made.token }), rig.ok("manage.cancel", { token: made.token })]);
  }
  await booked(rig, cut(rig, { client: client }));
  // One that was not given up counts as before.
  for (let n = 0; n < 5; n += 1) await rig.call("book.start", cut(rig, { client: client, slot: { start: rig.at("2027-01-08 1" + n + ":00"), resourceId: "ana" } }));
  await rig.refused("book.start", cut(rig, { client: client, slot: { start: rig.at("2027-01-08 16:00"), resourceId: "ana" } }), "rate_limited");
  await rig.check();
});

test("given up after the money had arrived: the booking stands, and the answer says so", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig));
  const row = await rig.store.get("payments", made.payment.id);
  await rig.gateway.finish(row.intent_id, "ok"); // paid in another tab: nobody has told us yet
  const stands = await rig.ok("manage.cancel", { token: made.token });
  assert.deepEqual([stands.booking.status, stands.outcome], ["confirmed", null]);
  assert.match(stands.message, /^Your payment went through before this was given up, so your booking stands\./);
  assert.equal(stands.booking.paid, 2000);
  await rig.sweep();
  assert.ok(rig.mail.some((mail) => mail.subject.includes("booked")), "with its confirmation, like any other");
  // The payment step's own button never cancels what is paid, however late it is pressed.
  rig.clock.set("2027-01-07 12:00");
  assert.deepEqual([(await rig.ok("manage.cancel", { token: made.token, unpaid: true })).booking.status, (await rig.rows("payments", { kind: "fee_late_cancel" })).length], ["confirmed", 0]);
  rig.clock.set("2027-01-05 10:00");
  // Now it is a real one, and cancelling it is cancelling.
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.deepEqual([gone.booking.status, gone.outcome.refundCents], ["cancelled", 2000]);
  await rig.check();
});

test("giving up while the bank is thinking, and while the payment service does not answer", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig));
  await rig.store.update("payments", made.payment.id, { status: "processing" });
  const real = rig.gateway.get;
  rig.gateway.get = async (id) => Object.assign({}, await real(id), { status: "processing" });
  const waits = await rig.ok("manage.cancel", { token: made.token });
  assert.equal(waits.booking.status, "pending");
  assert.match(waits.message, /bank/);
  assert.equal((await rig.rows("reservations", { active: true })).length, 1, "its time is kept until the bank answers");
  rig.gateway.get = real;
  await rig.store.update("payments", made.payment.id, { status: "open" });

  const cancel = rig.gateway.cancel;
  const down = async () => { throw Object.assign(new Error("no answer"), { code: "gateway", status: 0 }); };
  Object.assign(rig.gateway, { get: down, cancel: down });
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.equal(gone.booking.status, "expired");
  assert.equal((await rig.rows("reservations", { active: true })).length, 0);
  Object.assign(rig.gateway, { get: real, cancel: cancel });
  rig.clock.forward("2h");
  await rig.sweep();
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled", "closed when it answers again");
  await rig.check();
});

test("given up and paid at the same moment: one of the two, never both", async () => {
  for (let n = 0; n < 6; n += 1) {
    const rig = await start(barber());
    const made = await rig.ok("book.start", cut(rig));
    const row = await rig.store.get("payments", made.payment.id);
    const [gone] = await Promise.all([rig.call("manage.cancel", { token: made.token, unpaid: true }), rig.gateway.finish(row.intent_id, "ok").then(() => rig.call("pay.settle", { paymentId: made.payment.id, token: made.payment.token }), () => null)]);
    assert.equal(gone.ok, true, JSON.stringify(gone));
    await rig.sweep();
    const booking = await rowOf(rig, made);
    const payment = await rig.store.get("payments", made.payment.id);
    assert.ok(["confirmed|succeeded", "expired|canceled"].includes(booking.status + "|" + payment.status), booking.status + " " + payment.status);
    if (booking.status === "confirmed") assert.equal(payment.refunded_cents, 0);
    await rig.check();
  }
});

test("giving up touches nobody else's, and credits come back", async () => {
  const shop = spa();
  shop.services[1].policy.withCredit = { noShow: { cents: 1200 } }; // a fee, so a card is asked for
  const rig = await start(shop);
  const client = rig.someone();
  await rig.pay((await rig.ok("pack.start", { packId: "five", client: client, idem: rig.idem() })).payment);
  const me = await rig.asClient(client.email);
  const left = async () => (await rig.ok("account.me", {}, me)).credits[0].left;
  const other = await rig.ok("book.start", massage(rig));
  const mine = await rig.ok("book.start", sauna(rig, { client: client, useCredit: true }), me);
  assert.deepEqual([mine.payment.mode, await left()], ["setup", 4]);
  const gone = await rig.ok("manage.cancel", { token: mine.token });
  assert.deepEqual([gone.booking.status, gone.outcome.sentence, await left()], ["expired", "There is no fee: your credit goes back.", 5]);
  assert.equal((await rowOf(rig, other)).status, "pending");
  assert.equal((await rig.store.get("payments", other.payment.id)).status, "open");
  await rig.refused("manage.cancel", { token: mine.token.slice(0, 40) + "xyz" }, "not_found");
  await rig.check();
});

test("paid after the minutes ran out, and the time is still free", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig, { code: "FIRST10" }));
  rig.clock.forward("11m");
  await expireOnly(rig, made);
  const late = await rig.pay(made.payment);
  assert.equal(late.status, "succeeded", JSON.stringify(late));
  assert.equal((await rowOf(rig, made)).status, "confirmed");
  assert.equal((await rig.rows("code_uses")).length > 0, true, "the code is used after all");
  await rig.check();
});

/* The booking ends while its customer is in the middle of paying: our side has let go, the gateway has not. */
async function expireOnly(rig, made) {
  const ctx = rig.ctx(rig.system);
  const row = await rowOf(rig, made);
  await ctx.store.tx(async (tx) => { for (const hook of globalThis.CoreOps.hooks("expired", "booking")) await hook(ctx, tx, row); });
  assert.equal((await rowOf(rig, made)).status, "expired");
}

test("paid after the minutes ran out, and the time is gone: the money goes back with one sentence", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig));
  rig.clock.forward("11m");
  await expireOnly(rig, made);
  await booked(rig, cut(rig));
  const late = await rig.pay(made.payment);
  assert.equal(late.status, "undone", JSON.stringify(late));
  assert.ok(late.message.includes("Your money is on its way back"));
  assert.equal((await rowOf(rig, made)).status, "expired");
  const payment = await rig.store.get("payments", made.payment.id);
  assert.equal(payment.refunded_cents, 2000);
  await rig.check();
});

test("a hold and a saved card that come too late are let go", async () => {
  const rig = await start(restaurant());
  const small = (more) => dinner(rig, Object.assign({ partySize: 1, slot: { start: rig.at("2027-01-07 19:00") } }, more));
  const made = await rig.ok("book.start", small());
  assert.equal(made.payment.mode, "hold");
  await expireOnly(rig, made);
  await booked(rig, small());
  const late = await rig.pay(made.payment);
  assert.equal(late.status, "undone");
  assert.ok(late.message.includes("let go"));
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled");

  const card = await rig.ok("book.start", dinner(rig, { partySize: 1 }));
  assert.equal(card.payment.mode, "setup");
  await expireOnly(rig, card);
  await booked(rig, dinner(rig, { partySize: 1 }));
  const saved = await rig.pay(card.payment);
  assert.equal(saved.status, "undone");
  assert.ok(saved.message.includes("Nothing was charged"));
  await rig.check();
});

test("late with a gift card: it is taken again when it still has the money, otherwise all goes back", async () => {
  for (const spent of [false, true]) {
    const rig = await start(barber());
    const code = await giftCard(rig, { amountCents: 1000 });
    const made = await rig.ok("book.start", cut(rig, { giftCode: code }));
    assert.deepEqual([made.quote.giftCents, made.quote.dueNowCents], [1000, 1000]);
    assert.equal(await giftLeft(rig), 0);
    await expireOnly(rig, made);
    assert.equal(await giftLeft(rig), 1000);
    if (spent) await booked(rig, cut(rig, { giftCode: code, slot: { start: rig.at("2027-01-07 16:00"), resourceId: "ana" } }));
    const late = await rig.pay(made.payment);
    assert.equal(late.status, spent ? "undone" : "succeeded", JSON.stringify(late));
    assert.equal(await giftLeft(rig), 0);
    assert.equal((await rowOf(rig, made)).status, spent ? "expired" : "confirmed");
    await rig.check();
  }
});

/* ---------- a signed-in client ---------- */

/* Someone who paid for a haircut signed in, so that the card is theirs. */
async function withCard(rig) {
  const client = rig.someone();
  await booked(rig, kids(rig, { client: client, slot: { start: rig.at("2027-01-07 16:00"), resourceId: "ana" } }));
  const auth = await rig.asClient(client.email);
  const made = await booked(rig, cut(rig, { client: undefined }), auth);
  return { client: client, auth: auth, card: await rig.store.get("cards", made.row.card_id) };
}

test("a signed-in client pays with a saved card, or gets a plain refusal", async () => {
  const rig = await start(barber());
  const { auth, card } = await withCard(rig);
  const next = (time, more) => cut(rig, Object.assign({ client: undefined, cardId: card.id, slot: { start: rig.at("2027-01-08 " + time), resourceId: "ana" } }, more));
  const made = await rig.ok("book.start", next("10:00"), auth);
  assert.equal(made.booking.status, "confirmed");
  assert.equal(made.payment, null);
  assert.ok(made.booking.id, "their own booking, so they see its id");
  assert.equal((await rowOf(rig, made)).card_id, card.id);
  const onFile = await rig.ok("book.start", next("11:00", { lines: [LINE("shave")] }), auth);
  assert.equal(onFile.booking.status, "confirmed");

  await rig.refused("book.start", next("12:00", { client: rig.someone() }), "sign_in"); // a visitor with a card number of someone else
  const other = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-08 13:00"), resourceId: "ana" } }));
  const theirs = await rig.asClient((await rig.store.get("clients", other.row.client_id)).email);
  await rig.refused("book.start", next("14:00"), "not_found", theirs);
  await rig.check();
});

test("a saved card that is declined frees the time at once", async () => {
  const rig = await start(barber());
  const { auth, card } = await withCard(rig);
  const slot = { start: rig.at("2027-01-08 10:00"), resourceId: "ana" };
  for (const [which, code] of [["declined", "payment_failed"], ["needsBank", "needs_action"]]) {
    await useCard(rig, card, which);
    const error = await rig.refused("book.start", cut(rig, { client: undefined, cardId: card.id, slot: slot }), code, auth);
    assert.equal(error.field, "cardId");
  }
  assert.equal((await rig.rows("bookings", { status: "expired" })).length, 2);
  await useCard(rig, card, "good");
  assert.equal((await rig.ok("book.start", cut(rig, { client: undefined, cardId: card.id, slot: slot }), auth)).booking.status, "confirmed");
  await rig.check();
});

/* Puts another made-up card behind a saved one: "good", "declined" or "needsBank". */
async function useCard(rig, card, which) {
  const client = await rig.store.get("clients", card.client_id);
  await rig.store.update("cards", card.id, { pm: await rig.gateway.saveCard(client.customer_id, which) });
}

test("a signed-in client's blanks come from their record, and a saved car must be their own", async () => {
  const rig = await start(carcare());
  const client = rig.someone();
  const first = await booked(rig, detail(rig, { client: client }));
  const auth = await rig.asClient(client.email);
  const second = await booked(rig, detail(rig, { client: undefined, vehicle: { id: first.row.vehicle_id }, slot: { start: rig.at("2027-01-15 10:00") } }), auth);
  assert.equal(second.row.contact.email, client.email);
  assert.equal(second.row.vehicle.model, "Civic");
  assert.equal(second.row.vehicle_id, first.row.vehicle_id);
  const other = await booked(rig, detail(rig, { slot: { start: rig.at("2027-01-18 10:00") }, vehicle: { make: "Ford", plate: "9XYZ999" } }));
  assert.equal((await rig.refused("book.start", detail(rig, { client: undefined, vehicle: { id: other.row.vehicle_id }, slot: { start: rig.at("2027-01-20 10:00") } }), "not_found", auth)).field, "vehicle.id");
  await rig.refused("book.start", detail(rig, { vehicle: { id: first.row.vehicle_id }, slot: { start: rig.at("2027-01-20 10:00") } }), "not_found");
  await rig.check();
});

test("someone else's email changes nothing about that person", async () => {
  const rig = await start(carcare());
  const real = rig.someone();
  await booked(rig, detail(rig, { client: real }));
  const before = { clients: await rig.rows("clients"), cars: await rig.rows("vehicles") };
  const made = await booked(rig, detail(rig, {
    client: { name: "Not Them", email: real.email.toUpperCase(), phone: "310-555-0777" }, marketingOk: true, vehicle: { make: "Ford", model: "Focus", plate: "0THEFT0" }, slot: { start: rig.at("2027-01-15 10:00") }
  }));
  const after = await rig.rows("clients");
  assert.equal(after.length, 1);
  for (const name of ["name", "email", "phone", "marketing_ok", "address"]) assert.deepEqual(after[0][name], before.clients[0][name], name);
  assert.deepEqual((await rig.rows("vehicles")).map((row) => row.plate), before.cars.map((row) => row.plate));
  assert.equal(made.row.vehicle.plate, "0THEFT0", "it stays on the booking");
  assert.equal(made.row.contact.name, "Not Them");
  assert.equal(made.booking.id, undefined);
  await rig.check();
});

test("manage.get carries the pictures of its own booking, at a shop that asks for them", async () => {
  const asking = barber();
  asking.booking.pictures = { max: 2 };
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from("IHDR"), Buffer.from([0, 0, 0, 40, 0, 0, 0, 30, 8, 6, 0, 0, 0])]).toString("base64");
  const rig = await start(asking);
  const [made, other] = [await booked(rig, cut(rig)), await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-08 10:00") } }))];
  assert.deepEqual((await rig.ok("manage.get", { token: made.token })).pictures, []);
  const { picture } = await rig.ok("manage.picture.add", { token: made.token, file: { type: "image/png", base64: png }, caption: "Like this", idem: rig.idem() });
  assert.deepEqual((await rig.ok("manage.get", { token: made.token })).pictures.map((one) => [one.id, one.caption]), [[picture.id, "Like this"]]);
  assert.deepEqual((await rig.ok("manage.get", { token: other.token })).pictures, []);
  await rig.ok("manage.cancel", { token: made.token });
  assert.equal((await rig.ok("manage.get", { token: made.token })).pictures.length, 1, "and can still be taken away");

  const plain = await start(barber());
  assert.ok(!("pictures" in await plain.ok("manage.get", { token: (await booked(plain, cut(plain))).token })));
});

/* ---------- cancelling ---------- */

const THURSDAY = "2027-01-07 14:00";
const IN_TIME = "2027-01-06 13:59";
const TOO_LATE = "2027-01-06 14:01";

test("cancelling a deposit: in time it comes back, late it is kept", async () => {
  for (const late of [false, true]) {
    const rig = await start(barber());
    const made = await booked(rig, cut(rig));
    rig.clock.set(late ? TOO_LATE : IN_TIME);
    const before = await rig.ok("manage.get", { token: made.token });
    assert.deepEqual(before.can, { cancel: true, move: !late, change: !late, card: true });
    const gone = await rig.ok("manage.cancel", { token: made.token });
    assert.deepEqual(gone.outcome, before.cancelOutcome, "what was said is what happened");
    assert.equal(gone.booking.status, "cancelled");
    assert.equal(gone.outcome.free, !late);
    assert.equal(gone.outcome.feeCents, late ? 2000 : 0);
    assert.equal(await refundsOf(rig, made.row.id), late ? 0 : 2000);
    const row = await rowOf(rig, made);
    assert.equal(row.cancelled_by, "client");
    assert.equal(row.fee_done, true);
    assert.equal((await queued(rig, "booking_reminder")).length, 0);
    assert.equal((await queued(rig, "booking_cancelled")).length, 1);
    assert.equal((await rig.rows("messages", { template: "owner_alert" })).filter((one) => one.data.what === "cancel").length, 1);
    assert.equal((await rig.rows("reservations", { active: true })).length, 0);

    const again = await rig.ok("manage.cancel", { token: made.token });
    assert.deepEqual(again.outcome, gone.outcome, "cancelling twice answers the same");
    assert.deepEqual(again.booking, gone.booking);
    assert.equal(await refundsOf(rig, made.row.id), late ? 0 : 2000);
    const over = await rig.ok("manage.get", { token: made.token });
    assert.deepEqual([over.can, over.cancelOutcome], [{ cancel: false, move: false, change: false, card: false }, null]);
    await rig.sweep();
    await rig.check();
  }
});

test("two cancels at the same moment move the money once", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  const both = await Promise.all([rig.ok("manage.cancel", { token: made.token }), rig.ok("manage.cancel", { token: made.token })]);
  assert.deepEqual(both[0].outcome, both[1].outcome);
  assert.equal((await rig.rows("refunds")).length, 1);
  assert.equal((await queued(rig, "booking_cancelled")).length, 1);
  await rig.check();
});

test("cancelling late with a card on file charges it, and a card that fails gives a link", async () => {
  for (const which of ["good", "declined"]) {
    const rig = await start(barber());
    const made = await booked(rig, shave(rig));
    rig.clock.set(TOO_LATE);
    await useCard(rig, (await rig.rows("cards"))[0], which);
    const gone = await rig.ok("manage.cancel", { token: made.token });
    assert.equal(gone.outcome.chargeCents, 2000); // half of $40
    const fee = (await rig.rows("payments", { kind: "fee_late_cancel" })).find((row) => row.status !== "failed");
    assert.equal(fee.status, which === "good" ? "succeeded" : "open");
    assert.equal(fee.captured_cents, which === "good" ? 2000 : 0);
    if (which === "declined") assert.equal((await queued(rig, "payment_link")).length, 1);
    await rig.check();
  }
});

test("cancelling with a gift card: in time all of it is back on the card, late what the fee did not take", async () => {
  for (const [cents, late, back] of [[1000, false, 1000], [1000, true, 0], [4000, false, 4000], [4000, true, 2000]]) {
    const rig = await start(barber());
    const code = await giftCard(rig, { amountCents: cents });
    const made = await booked(rig, cut(rig, { giftCode: code }));
    assert.equal(made.quote.giftCents, cents);
    assert.equal(await giftLeft(rig), 0);
    rig.clock.set(late ? TOO_LATE : IN_TIME);
    const gone = await rig.ok("manage.cancel", { token: made.token });
    assert.equal(gone.outcome.returnGiftCents, back);
    assert.equal(await giftLeft(rig), back);
    await rig.ok("manage.cancel", { token: made.token });
    await rig.sweep();
    assert.equal(await giftLeft(rig), back, "and it goes back once");
    await rig.check();
  }
});

test("cancelling with a visit from a pack: in time it comes back, late it does not", async () => {
  for (const late of [false, true]) {
    const rig = await start(barber());
    const { auth } = await withPack(rig, "five-cuts");
    assert.equal(await creditsLeft(rig), 5);
    const made = await booked(rig, cut(rig, { client: undefined, useCredit: true }), auth);
    assert.equal(made.payment, null);
    assert.equal(made.quote.dueNowCents, 0);
    assert.equal(await creditsLeft(rig), 4);
    rig.clock.set(late ? TOO_LATE : IN_TIME);
    const gone = await rig.ok("manage.cancel", { token: made.token });
    assert.equal(gone.outcome.returnCredit, !late);
    assert.equal(await creditsLeft(rig), late ? 4 : 5);
    await rig.check();
  }
});

test("a code that works once comes back with a free cancel", async () => {
  const rig = await start(barber());
  const client = rig.someone();
  const made = await booked(rig, cut(rig, { client: client, code: "FIRST10" }));
  await rig.ok("manage.cancel", { token: made.token });
  await booked(rig, cut(rig, { client: client, code: "FIRST10" }));
  await rig.check();
});

test("the shop calls off an unfinished booking: the payment step closes, and nobody is told", async () => {
  const rig = await start(barber());
  const code = await giftCard(rig, { amountCents: 1000 });
  const made = await rig.ok("book.start", cut(rig, { giftCode: code }));
  const messages = (await rig.rows("messages")).length;
  const gone = await rig.ok("admin.booking.cancel", { id: (await rowOf(rig, made)).id, by: "shop" }, rig.owner);
  assert.equal(gone.booking.status, "cancelled");
  assert.equal(gone.outcome.feeCents, 0);
  assert.equal(await giftLeft(rig), 1000);
  const payment = await rig.store.get("payments", made.payment.id);
  assert.equal(payment.status, "canceled");
  assert.equal((await rig.gateway.get(payment.intent_id)).status, "canceled");
  assert.equal((await rig.rows("messages")).length, messages);
  await rig.sweep();
  await rig.check();
});

test("paid in the same moment as the shop calls it off: the money goes back", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig));
  const payment = await rig.store.get("payments", made.payment.id);
  await rig.gateway.finish(payment.intent_id, "ok"); // the bank said yes, our side has not heard
  await rig.ok("admin.booking.cancel", { id: (await rowOf(rig, made)).id, by: "shop" }, rig.owner);
  await rig.sweep();
  const after = await rig.store.get("payments", made.payment.id);
  assert.deepEqual([after.captured_cents, after.refunded_cents], [2000, 2000]);
  assert.equal((await rowOf(rig, made)).status, "cancelled");
  await rig.check();
});

test("the shop cancels late: everything goes back, and the customer reads that it was the shop", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  rig.clock.set(TOO_LATE);
  const Book = globalThis.CoreOps.book;
  const ctx = rig.ctx(rig.owner);
  assert.equal((await Book.outcome(ctx, made.row, "client")).feeCents, 2000);
  assert.equal((await Book.outcome(ctx, made.row, "shop")).refundCents, 2000);
  const gone = await Book.cancel(ctx, made.row, { by: "shop", fee: "policy", reason: "sick" });
  assert.deepEqual(Object.keys(gone).sort(), ["booking", "link", "message", "outcome"]);
  assert.equal(gone.booking.cancelled_by, "shop");
  assert.equal(gone.booking.cancel_reason, "sick");
  assert.equal(await refundsOf(rig, made.row.id), 2000);
  assert.equal((await queued(rig, "booking_cancelled"))[0].data.by, "shop");
  await rig.check();
});

test("a customer cancels at the desk and the owner lets the fee go", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  rig.clock.set(TOO_LATE);
  const gone = await globalThis.CoreOps.book.cancel(rig.ctx(rig.owner), made.row, { by: "client", fee: "none" });
  assert.equal(gone.outcome.feeCents, 0);
  assert.equal(await refundsOf(rig, made.row.id), 2000);
  assert.equal(gone.booking.cancelled_by, "client");
  await rig.sweep();
  const mail = rig.mail.find((one) => one.to === made.row.contact.email && /cancel/i.test(one.subject));
  assert.ok(!/late fee|is kept/i.test(mail.text), mail.text);
  await rig.check();
});

test("a visit that has begun or is over can not be cancelled from the link", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  rig.clock.set("2027-01-07 14:01");
  await rig.refused("manage.cancel", { token: made.token }, "not_allowed");
  await rig.store.update("bookings", made.row.id, { status: "done" });
  await rig.refused("manage.cancel", { token: made.token }, "not_allowed");
  await stopped(globalThis.CoreOps.book.cancel(rig.ctx(rig.owner), made.row, { by: "shop" }), "not_allowed");
  await rig.check();
});

test("a crash between the cancel and the money is finished later", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  const real = globalThis.CoreOps.pay.apply;
  globalThis.CoreOps.pay.apply = async () => { throw new Error("the power went out"); };
  try {
    assert.equal((await rig.call("manage.cancel", { token: made.token })).ok, false);
  } finally {
    globalThis.CoreOps.pay.apply = real;
  }
  assert.equal((await rowOf(rig, made)).status, "cancelled");
  assert.equal(await refundsOf(rig, made.row.id), 0);
  const again = await rig.ok("manage.cancel", { token: made.token });
  assert.equal(again.outcome.refundCents, 2000);
  assert.equal(await refundsOf(rig, made.row.id), 2000);
  rig.logged.length = 0; // the crash is in the log, as it should be
  await rig.check();
});

test("cancelled before the first email has gone out: nobody reads afterwards that the visit is on", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  await rig.ok("manage.move", { token: made.token, slot: { start: rig.at("2027-01-08 14:00"), resourceId: "ana" } });
  await rig.ok("manage.cancel", { token: made.token });
  const linked = await desk(rig, cut(rig, { agreed: undefined }), "link");
  await rig.ok("manage.cancel", { token: linked.token });
  await rig.sweep();
  const subjects = (person) => rig.mail.filter((mail) => mail.to === person).map((mail) => mail.subject).sort();
  assert.deepEqual(subjects(made.row.contact.email), ["A refund from Test Barbers: $20", "Your visit to Test Barbers is canceled"]);
  assert.deepEqual(subjects(linked.booking.contact.email), ["Your visit to Test Barbers is canceled"], "and no link that does not work");
  assert.ok(subjects("desk@example.com").every((subject) => subject.includes("Booking canceled")), subjects("desk@example.com").join());
  await rig.check();
});

test("moved twice in a minute, the shop hears of it once", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  await rig.sweep();
  rig.mail.length = 0;
  for (const time of ["2027-01-08 14:00", "2027-01-12 14:00"]) await rig.ok("manage.move", { token: made.token, slot: { start: rig.at(time), resourceId: "ana" } });
  await rig.sweep();
  assert.deepEqual(rig.mail.map((mail) => mail.to).sort(), ["desk@example.com", made.row.contact.email].sort());
  await rig.check();
});

/* ---------- moving ---------- */

const to = (rig, time, resourceId) => ({ start: rig.at(time), resourceId: resourceId || "ana" });

test("moving: new time, new terms, new reminder, and the old time is free", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  const moved = await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:00") });
  assert.equal(moved.booking.start, rig.at("2027-01-08 15:00"));
  assert.equal(moved.booking.quote.policy.cancelBy, rig.at("2027-01-07 15:00"));
  assert.ok(moved.booking.quote.policy.sentences.cancel.includes("Thu, Jan 7 at 3:00 PM"), moved.booking.quote.policy.sentences.cancel);
  const row = await rowOf(rig, made);
  assert.deepEqual([row.moves, row.end_at], [1, rig.at("2027-01-08 15:30")]);
  assert.equal((await queued(rig, "booking_moved")).length, 1);
  assert.deepEqual((await queued(rig, "booking_reminder")).map((one) => one.data.start), [row.start_at]);
  assert.equal((await rig.rows("messages", { template: "owner_alert" })).filter((one) => one.data.what === "move").length, 1);
  await booked(rig, cut(rig));
  await rig.sweep();
  rig.clock.set("2027-01-06 14:05");
  await rig.sweep();
  assert.equal(rig.mail.filter((one) => one.to === made.row.contact.email).length, 2, "a confirmation and the new time, no reminder for the old one");
  await rig.check();
});

test("moving back uses the first reminder again", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:00") });
  await rig.ok("manage.move", { token: made.token, slot: to(rig, THURSDAY) });
  assert.deepEqual((await queued(rig, "booking_reminder")).map((one) => [one.data.start, one.status]), [[rig.at(THURSDAY), "queued"]]);
  assert.equal((await queued(rig, "booking_moved")).length, 1, "only the last move is told");
  const error = await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:00") }, "not_allowed");
  assert.ok(error.message.includes("twice"));
  assert.equal((await rig.ok("manage.get", { token: made.token })).can.move, false);
  await rig.check();
});

test("moving to where it is, or sent twice, changes nothing", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  await rig.ok("manage.move", { token: made.token, slot: to(rig, THURSDAY) });
  assert.equal((await rowOf(rig, made)).moves, 0);
  const slot = to(rig, "2027-01-08 15:00");
  await Promise.all([rig.ok("manage.move", { token: made.token, slot: slot }), rig.ok("manage.move", { token: made.token, slot: slot })]);
  assert.equal((await rowOf(rig, made)).moves, 1);
  // Its own time is no obstacle.
  await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:15") });
  await rig.check();
});

test("moving to a time someone else has: the next three", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  await booked(rig, cut(rig, { slot: to(rig, "2027-01-08 15:00") }));
  const error = await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:00") }, "slot_taken");
  assert.deepEqual(error.next.map((slot) => slot.start), ["15:30", "15:45", "16:00"].map((time) => rig.at("2027-01-08 " + time)));
  assert.equal((await rowOf(rig, made)).start_at, rig.at(THURSDAY));
  await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-10 15:00") }, "closed");
  await rig.check();
});

test("a customer can only move to the same price. The shop can move to any, and the price stays", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig, { lines: [LINE("fade")], slot: to(rig, "2027-01-08 14:00", "ben") }));
  assert.equal(made.quote.totalCents, 4500);
  const error = await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-08 14:00", "ana") }, "not_allowed"); // Ana's fade is $50
  assert.ok(error.message.includes("different price"));
  await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-09 14:00", "ben") });
  const moved = await globalThis.CoreOps.book.move(rig.ctx(rig.staff), await rowOf(rig, made), to(rig, "2027-01-08 14:00", "ana"), { by: "shop" });
  assert.deepEqual(Object.keys(moved), ["booking"]);
  assert.equal(moved.booking.resource_id, "ana");
  assert.equal(moved.booking.quote.totalCents, 4500);
  assert.equal(moved.booking.moves, 1, "a move by the shop is not one of theirs");
  await rig.check();
});

test("after the time to cancel has passed a customer can not move, unless the shop allows it. Then the fee stays", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  rig.clock.set(TOO_LATE);
  const error = await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-14 14:00") }, "not_allowed");
  assert.ok(error.message.includes("24 hours"));

  const shop = barber();
  shop.booking.moveHours = 2;
  const kind = await start(shop);
  const late = await booked(kind, cut(kind));
  kind.clock.set(TOO_LATE);
  const moved = await kind.ok("manage.move", { token: late.token, slot: to(kind, "2027-01-14 14:00") });
  assert.equal(moved.booking.quote.policy.cancelBy, kind.at("2027-01-06 14:00"), "the old limit");
  assert.equal(moved.booking.quote.policy.sentences.cancel, "The free time to cancel ended Wed, Jan 6 at 2:00 PM. Canceling now costs $20, kept from what you paid.");
  const gone = await kind.ok("manage.cancel", { token: late.token });
  assert.equal(gone.outcome.feeCents, 2000);
  await kind.check();

  // Moved by the shop, they get the new limit: it was not their doing.
  const other = await booked(kind, cut(kind));
  kind.clock.set("2027-01-06 15:00");
  const byShop = await globalThis.CoreOps.book.move(kind.ctx(kind.staff), other.row, to(kind, "2027-01-14 15:00"), { by: "shop" });
  assert.equal(byShop.booking.quote.policy.cancelBy, kind.at("2027-01-13 15:00"));
  await kind.check();
});

test("always free to cancel for a while after booking, also after a move", async () => {
  const shop = barber();
  shop.policy.graceMinutes = 30;
  shop.booking.moveHours = 0;
  const rig = await start(shop, { at: "2027-01-07 11:00" });
  const made = await booked(rig, cut(rig));
  assert.equal(made.quote.policy.cancelBy, rig.at("2027-01-07 11:30"));
  const moved = await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-07 16:00") });
  assert.equal(moved.booking.quote.policy.cancelBy, rig.at("2027-01-07 11:30"));
  assert.equal((await rig.ok("manage.get", { token: made.token })).cancelOutcome.feeCents, 0);
  rig.clock.set("2027-01-07 11:31");
  assert.equal((await rig.ok("manage.get", { token: made.token })).cancelOutcome.feeCents, 2000);
  await rig.check();
});

test("a hold and a balance move with the visit", async () => {
  const rig = await start(restaurant());
  const table = await booked(rig, dinner(rig));
  const moved = await rig.ok("manage.move", { token: table.token, slot: { start: rig.at("2027-01-23 19:00") } });
  let row = await rowOf(rig, table);
  assert.equal(row.hold_at, rig.at("2027-01-20 19:00"));
  assert.equal(moved.booking.quote.holdAt, row.hold_at);
  assert.ok(moved.booking.quote.policy.sentences.now.includes("Wed, Jan 20"), moved.booking.quote.policy.sentences.now);

  const day = (date) => ({ start: rig.at(date + " 00:00") });
  const party = await booked(rig, dinner(rig, { lines: [LINE("catering", { qty: 20 })], partySize: undefined, slot: day("2027-01-16"), address: HOME }));
  const later = await rig.ok("manage.move", { token: party.token, slot: day("2027-01-21") });
  row = await rowOf(rig, party);
  assert.equal(row.balance_at, rig.at("2027-01-19 00:00"));
  assert.ok(later.booking.quote.policy.sentences.later.includes("Jan 19"), later.booking.quote.policy.sentences.later);
  await rig.sweep();
  rig.clock.set("2027-01-14 01:00");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "balance" })).length, 0, "not on the old day");
  rig.clock.set("2027-01-19 01:00");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "balance" }))[0].captured_cents, 36000);
  await rig.check();
});

test("a hold that would lapse before the new time is let go, and a new one is placed", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, { slot: { start: rig.at("2027-01-07 19:00") } }));
  assert.equal(made.payment.mode, "hold");
  const moved = await rig.ok("manage.move", { token: made.token, slot: { start: rig.at("2027-01-16 19:00") } });
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled");
  const row = await rowOf(rig, made);
  assert.equal(row.hold_at, rig.at("2027-01-13 19:00"));
  assert.ok(moved.booking.quote.policy.sentences.now.includes("Wed, Jan 13"), moved.booking.quote.policy.sentences.now);
  rig.clock.set("2027-01-13 19:01");
  await rig.sweep();
  assert.deepEqual((await rig.rows("payments", { mode: "hold" })).map((one) => one.status).sort(), ["authorized", "canceled"]);
  await rig.check();
});

/* ---------- the times a visit can be moved to ---------- */

/* An hour with Ana on Thursday at 10. She is busy from 11:30 on, so the half hour after it is the only thing left
   of the day, and nobody else can use it. */
async function tightDay(begin) {
  const shop = barber();
  shop.services[0].minutes = 60;
  shop.resources.length = 1;
  const rig = await begin(shop);
  const mine = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-07 10:00"), resourceId: "ana" } }));
  await rig.ok("admin.block.add", { resourceId: "ana", start: rig.at("2027-01-07 11:30"), end: rig.at("2027-01-07 19:00") }, rig.staff);
  return { rig, mine };
}

for (const [where, begin] of [["on the device", start], ["on Postgres", startPg]]) {
  test("a full day still lets a visit move by half an hour, for the customer and for the shop, " + where, async () => {
    const { rig, mine } = await tightDay(begin);
    const lines = [LINE("cut")];
    const day = async (more, who) => (await rig.ok("slots.day", Object.assign({ lines, date: "2027-01-07" }, more), who)).slots.map((slot) => slot.start);
    const times = (...list) => list.map((time) => rig.at("2027-01-07 " + time));
    assert.deepEqual(await day(), [], "for everybody else the day is full");
    assert.deepEqual(await day({ moving: mine.token }), times("10:00", "10:15", "10:30"));
    assert.ok((await day({ moving: mine.row.id }, rig.staff)).includes(rig.at("2027-01-07 10:30")));
    assert.deepEqual(await day({}, rig.staff), []);

    const days = async (more) => (await rig.ok("slots.days", Object.assign({ lines, from: "2027-01-07", count: 1 }, more))).days[0].open;
    assert.deepEqual([await days(), await days({ moving: mine.token })], [false, true]);
    const next = async (more) => (await rig.ok("slots.next", Object.assign({ lines, count: 1 }, more))).slots[0].start;
    rig.clock.set("2027-01-06 18:30");
    assert.deepEqual([await next(), await next({ moving: mine.token })], [rig.at("2027-01-08 10:00"), rig.at("2027-01-07 10:00")]);

    rig.clock.set("2027-01-05 09:00");
    const moved = await rig.ok("manage.move", { token: mine.token, slot: { start: rig.at("2027-01-07 10:30"), resourceId: "ana" } });
    assert.deepEqual([moved.booking.start, moved.booking.end], times("10:30", "11:30"));
    const back = await rig.ok("admin.booking.move", { id: mine.row.id, slot: { start: rig.at("2027-01-07 10:05"), resourceId: "ana" } }, rig.staff);
    assert.equal(back.booking.start, rig.at("2027-01-07 10:05"));
    assert.equal((await rig.rows("reservations", { booking_id: mine.row.id, active: true })).length, 1);
    await rig.check();
  });
}

test("only a visit's own link, or its number at the desk, leaves its time out", async () => {
  const { rig, mine } = await tightDay(start);
  const query = { lines: [LINE("cut")], date: "2027-01-07", all: true };
  const ask = async (moving, who, more) => rig.ok("slots.day", Object.assign({}, query, { moving }, more), who);
  const anyone = await ask(undefined);
  // Friday at 2, somebody else's: their link shows their own time and nothing of this one.
  const other = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-08 14:00"), resourceId: "ana" } }));
  assert.deepEqual(await ask(other.token), anyone);
  for (const wrong of [mine.row.id, "bk_nobody", "x", mine.token.slice(0, -1) + (mine.token.endsWith("A") ? "B" : "A")]) assert.deepEqual(await ask(wrong), anyone, wrong);
  const desk = await ask(undefined, rig.staff);
  for (const wrong of [other.row.id, "bk_nobody"]) assert.deepEqual(await ask(wrong, rig.staff), desk, wrong);
  const station = await rig.asStaff("station", "Tablet");
  assert.deepEqual(await ask(mine.row.id, station), await ask(undefined, station), "a tablet on the counter is nobody in particular");
  // For another service it is not the visit that is being moved.
  const kid = await rig.ok("slots.day", { lines: [LINE("kids")], date: "2027-01-07" });
  assert.deepEqual(await rig.ok("slots.day", { lines: [LINE("kids")], date: "2027-01-07", moving: mine.token }), kid);
  assert.notDeepEqual(await ask(mine.token), anyone);

  await rig.ok("manage.cancel", { token: mine.token });
  const free = await ask(undefined);
  // The time goes to someone else. The old link is no way to see it as free.
  await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-07 10:00"), resourceId: "ana" } }));
  assert.deepEqual(await ask(mine.token), anyone);
  assert.deepEqual(await ask(mine.row.id, rig.staff), await ask(undefined, rig.staff));
  assert.notDeepEqual(free, anyone);
  rig.clock.set("2027-01-09 14:31"); // the link of the other visit is over by now
  const later = Object.assign({}, query, { date: "2027-01-12" });
  assert.deepEqual(await rig.ok("slots.day", Object.assign({ moving: other.token }, later)), await rig.ok("slots.day", later));
  await rig.check();
});

test("a service the shop has hidden since can still be moved by the one who booked it, and by nobody else", async () => {
  const rig = await start(barber());
  const lines = [LINE("cut", { options: ["wash"] })];
  const mine = await booked(rig, cut(rig, { lines: lines }));
  const other = await booked(rig, cut(rig, { lines: [LINE("kids")], slot: { start: rig.at("2027-01-08 14:00"), resourceId: "ana" } }));
  const before = await rig.ok("slots.day", { lines: lines, date: "2027-01-08", moving: mine.token });
  shopNow(rig, (shop) => shop.services.concat(shop.options).forEach((one) => { one.hidden = ["cut", "fade", "wash", "beard"].includes(one.id); }));
  const each = [["slots.day", { date: "2027-01-08" }], ["slots.days", { from: "2027-01-08", count: 2 }], ["slots.next", {}]];
  for (const [op, more] of each) {
    const ask = (moving, what) => Object.assign({ lines: what || lines, moving: moving }, more);
    const answer = await rig.ok(op, ask(mine.token));
    if (op === "slots.day") assert.deepEqual(answer, before);
    for (const wrong of [undefined, other.token, "x", mine.row.id]) await rig.refused(op, ask(wrong), "bad_request");
    // Only what is on their booking: not the other hidden service, nor a choice they did not take.
    await rig.refused(op, ask(mine.token, [LINE("fade")]), "bad_request");
    await rig.refused(op, ask(mine.token, [LINE("cut", { options: ["beard"] })]), "bad_request");
    await rig.refused(op, ask(mine.token, lines.concat([LINE("fade")])), "bad_request");
  }
  await rig.refused("book.start", cut(rig, { lines: lines }), "bad_request");
  const moved = await rig.ok("manage.move", { token: mine.token, slot: { start: before.slots[0].start, resourceId: before.slots[0].resourceId } });
  assert.equal(moved.booking.start, before.slots[0].start);
  await rig.ok("manage.cancel", { token: mine.token });
  await rig.refused("slots.day", { lines: lines, date: "2027-01-08", moving: mine.token }, "bad_request");
  await rig.check();
});

test("a place in a session is given back for the one who moves, and only theirs", async () => {
  const rig = await start(spa());
  const mine = await booked(rig, sauna(rig, { lines: [LINE("session", { qty: 3 })] }));
  await booked(rig, sauna(rig, { lines: [LINE("session", { qty: 4 })] }));
  const left = async (more) => (await rig.ok("slots.day", Object.assign({ lines: [LINE("session", { qty: 3 })], date: "2027-01-08", all: true }, more))).slots[0].left;
  assert.deepEqual([await left(), await left({ moving: mine.token })], [0, 4]);
  await rig.check();
});

test("only a confirmed booking can be moved", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", cut(rig));
  await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:00") }, "not_allowed");
  await rig.pay(made.payment);
  await rig.ok("manage.cancel", { token: made.token });
  await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-08 15:00") }, "not_allowed");
  await rig.check();
});

test("the words about cancelling stay true wherever a visit is moved", async () => {
  const shop = barber();
  shop.booking.moveHours = 0;
  const rig = await start(shop);
  const close = await booked(rig, cut(rig, { slot: to(rig, "2027-01-05 14:00") }));
  const words = async (made, time) => (await rig.ok("manage.move", { token: made.token, slot: to(rig, time) })).booking.quote.policy.sentences.cancel;
  assert.ok(close.quote.policy.sentences.cancel.startsWith("Your visit is less than 24 hours away"));
  assert.equal(await words(close, "2027-01-08 14:00"), "The free time to cancel ended Mon, Jan 4 at 2:00 PM. Canceling now costs $20, kept from what you paid.");
  assert.equal(await words(close, "2027-01-05 16:00"), close.quote.policy.sentences.cancel);
  const far = await booked(rig, cut(rig, { slot: to(rig, "2027-01-08 15:00") }));
  assert.equal(await words(far, "2027-01-05 17:00"), close.quote.policy.sentences.cancel);
  await rig.check();
});

/* ---------- a plan's visits a day ---------- */

/* A client who pays for a plan every month, signed in. */
async function withPlan(rig, planId) {
  const client = rig.someone();
  const made = await rig.ok("plan.start", { planId: planId, client: client, idem: rig.idem() });
  await rig.pay(made.payment);
  return { client: client, auth: await rig.asClient(client.email) };
}

function member(rig, who, time, more) {
  return booked(rig, sauna(rig, Object.assign({ client: undefined, useCredit: true, slot: { start: rig.at(time) } }, more)), who.auth);
}

test("a visit paid by a plan can not be moved to a day the plan has already paid for", async () => {
  for (const planId of ["monthly", "unlimited"]) {
    const rig = await start(spa());
    const who = await withPlan(rig, planId);
    const thursday = await member(rig, who, "2027-01-07 10:00");
    const friday = await member(rig, who, "2027-01-08 10:00");
    const before = await creditsLeft(rig);
    const slot = { start: rig.at("2027-01-07 18:00") };
    const error = await rig.refused("manage.move", { token: friday.token, slot: slot }, "conflict");
    assert.equal(error.message, "This visit is paid with a plan that covers one visit a day, and there is one on Thu, Jan 7 already. Please pick another day.");
    const move = (made, time) => globalThis.CoreOps.book.move(rig.ctx(rig.staff), made.row, { start: rig.at(time) }, { by: "shop" });
    await stopped(move(friday, "2027-01-07 18:00"), "conflict");
    assert.deepEqual([(await rowOf(rig, friday)).start_at, (await rowOf(rig, friday)).moves], [friday.row.start_at, 0], "nothing changed");
    // Another hour of its own day, and a day without a visit, are fine.
    await rig.ok("manage.move", { token: friday.token, slot: { start: rig.at("2027-01-08 18:00") } });
    await rig.ok("manage.move", { token: friday.token, slot: { start: rig.at("2027-01-11 18:00") } });
    // Cancelled in time, Thursday is free for the plan again.
    await rig.ok("manage.cancel", { token: thursday.token });
    assert.equal((await move(friday, "2027-01-07 18:00")).booking.start_at, slot.start);
    assert.equal(await creditsLeft(rig), planId === "monthly" ? before + 1 : before);
    await rig.check();
  }
});

test("two visits of one plan moved to the same day at once: one gets there", async () => {
  const rig = await start(spa());
  const who = await withPlan(rig, "monthly");
  const made = [await member(rig, who, "2027-01-07 10:00"), await member(rig, who, "2027-01-08 10:00")];
  const answers = await Promise.all(made.map((one, i) => rig.call("manage.move", { token: one.token, slot: { start: rig.at("2027-01-11 " + ["10:00", "18:00"][i]) } })));
  assert.deepEqual(answers.map((one) => one.ok || one.error.code).sort(), ["conflict", true]);
  await rig.check();
});

test("visits from a pack may share a day, and a visit a credit pays for may move to a dearer day", async () => {
  const rig = await start(spa());
  const who = await withPack(rig, "five");
  await member(rig, who, "2027-01-08 10:00");
  const other = await member(rig, who, "2027-01-07 10:00");
  await rig.ok("manage.move", { token: other.token, slot: { start: rig.at("2027-01-08 10:00") } });
  // Saturday costs $45 and not $35. The credit pays for the visit, whatever it costs.
  const moved = await rig.ok("manage.move", { token: other.token, slot: { start: rig.at("2027-01-09 10:00") } });
  assert.equal(moved.booking.due, 0);
  assert.equal(await creditsLeft(rig), 3);
  const paid = await booked(rig, sauna(rig));
  await rig.refused("manage.move", { token: paid.token, slot: { start: rig.at("2027-01-09 10:00") } }, "not_allowed");
  await rig.check();
});

/* ---------- free to cancel for a while after booking, and moving ---------- */

/* $40 with Ana, free to cancel until a day before, and always for half an hour after booking. */
async function withGrace(at) {
  const shop = barber();
  shop.policy.graceMinutes = 30;
  return start(shop, { at: at });
}

test("booked late and moved to a later date: the new date has its own rule, and no second half hour", async () => {
  const rig = await withGrace("2027-01-07 11:00");
  const made = await booked(rig, cut(rig));
  assert.equal(made.quote.policy.cancelBy, rig.at("2027-01-07 11:30"));
  rig.clock.set("2027-01-07 11:20");
  assert.equal((await rig.ok("manage.get", { token: made.token })).can.move, true, "it could be cancelled for free and booked again");
  const moved = await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-14 14:00") });
  assert.equal(moved.booking.quote.policy.cancelBy, rig.at("2027-01-13 14:00"));
  assert.equal(moved.booking.quote.policy.sentences.cancel, "Free to cancel until Wed, Jan 13 at 2:00 PM. After that the $20 deposit is kept.");
  // Back to today after the half hour: today's own rule, and the half hour is over.
  rig.clock.set("2027-01-07 11:40");
  const back = await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-07 16:00") });
  assert.ok(back.booking.quote.policy.cancelBy <= rig.clock.now());
  assert.ok(back.booking.quote.policy.sentences.cancel.startsWith("Your visit is less than 24 hours away"), back.booking.quote.policy.sentences.cancel);
  assert.equal((await rig.ok("manage.cancel", { token: made.token })).outcome.feeCents, 2000);
  await rig.check();
});

test("booked late and moved to another late time: what is left of the half hour stays, never past the start", async () => {
  const rig = await withGrace("2027-01-07 11:00");
  const made = await booked(rig, cut(rig));
  rig.clock.set("2027-01-07 11:20");
  const moved = await rig.ok("manage.move", { token: made.token, slot: to(rig, "2027-01-07 13:00") });
  assert.equal(moved.booking.quote.policy.cancelBy, rig.at("2027-01-07 11:30"));
  assert.equal(moved.booking.quote.policy.sentences.cancel, "Free to cancel until Thu, Jan 7 at 11:30 AM. After that the $20 deposit is kept.");
  rig.clock.set("2027-01-07 11:31");
  await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-14 14:00") }, "not_allowed");
  assert.equal((await rig.ok("manage.cancel", { token: made.token })).outcome.feeCents, 2000);

  // The shop says by itself how long a visit can be moved: then that is the rule.
  const shop = barber();
  shop.policy.graceMinutes = 30;
  shop.booking.moveHours = 12;
  const strict = await start(shop, { at: "2027-01-07 11:00" });
  assert.equal((await strict.ok("manage.get", { token: (await booked(strict, cut(strict))).token })).can.move, false);
  await rig.check();
});

test("moved closer by the shop, a customer keeps the time to cancel they had agreed to", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig, { slot: to(rig, "2027-01-08 14:00") }));   // free until Thursday at 2
  const move = async (time) => (await globalThis.CoreOps.book.move(rig.ctx(rig.staff), await rowOf(rig, made), to(rig, time), { by: "shop" })).booking.quote.policy;
  assert.equal((await move("2027-01-05 17:00")).cancelBy, rig.at("2027-01-05 17:00"), "free until it starts");
  assert.equal((await rig.ok("manage.get", { token: made.token })).cancelOutcome.feeCents, 0);
  const far = await move("2027-01-15 14:00");
  assert.equal(far.cancelBy, rig.at("2027-01-14 14:00"));
  assert.equal(far.sentences.cancel, "Free to cancel until Thu, Jan 14 at 2:00 PM. After that the $20 deposit is kept.");
  // Closer, but the old moment is still before the visit: that one holds.
  const near = await move("2027-01-14 18:00");
  assert.equal(near.cancelBy, rig.at("2027-01-14 14:00"));
  await rig.check();
});

/* ---------- small things from the contract ---------- */

test("the language of a customer is kept on the booking and on the waiting list, and nothing else changes", async () => {
  const run = async (lang) => {
    const rig = await start(barber());
    const client = Object.assign({ name: "Pat Sample", email: "pat@example.com" }, lang ? { lang: lang } : {});
    const made = await booked(rig, cut(rig, { client: client }));
    await rig.store.insert("reservations", { resource_id: "ana", start_at: rig.at("2027-01-12 00:00"), end_at: rig.at("2027-01-13 00:00"), kind: "block", units: 1, capacity: 1 });
    const joined = await rig.ok("wait.join", { lines: [LINE("shave")], date: "2027-01-12", client: client, idem: rig.idem() });
    await rig.sweep();
    const plain = (view) => Object.assign({}, view, { ref: null });
    const person = (await rig.rows("clients"))[0];
    await rig.check();
    return {
      booking: made.row.contact, wait: (await rig.rows("waits"))[0].contact,
      same: JSON.stringify([plain(made.booking), made.quote, joined.wait, person.name, person.email, Object.keys(person).sort(), rig.mail.map((mail) => [mail.to, mail.subject.replace(made.row.ref, ""), mail.text.replaceAll(made.row.ref, "").replace(/#\S+/g, "")]).sort()])
    };
  };
  const spanish = await run("es");
  const none = await run(null);
  assert.equal(spanish.booking.lang, "es");
  assert.equal(spanish.wait.lang, "es");
  assert.equal("lang" in none.booking || "lang" in none.wait, false);
  assert.equal(spanish.same, none.same);
  const rig = await start(barber());
  await rig.refused("book.start", cut(rig, { client: rig.someone({ lang: "a b" }) }), "bad_request");
});

test("a card saved by someone who was not signed in pays for its own booking only", async () => {
  const rig = await start(barber());
  const first = await booked(rig, cut(rig));
  const auth = await rig.asClient(first.row.contact.email);
  assert.equal((await rig.store.get("cards", first.row.card_id)).guest, true);
  await rig.refused("book.start", cut(rig, { client: undefined, cardId: first.row.card_id, slot: to(rig, "2027-01-08 14:00") }), "not_found", auth);
  await rig.check();
});

test("a session's free times say which kind they are and what they cost", async () => {
  const rig = await start(spa());
  const Engine = globalThis.CoreEngine;
  const day = await rig.ok("slots.day", { lines: [LINE("session")], date: "2027-01-09" });
  const raw = Engine.slots(rig.config, { lines: [LINE("session")], date: "2027-01-09" }, { reservations: [] }, rig.clock.now()).slots[0];
  for (const name of ["kind", "priceCents"]) assert.equal(day.slots[0][name], raw[name], name);
});

/* ---------- other services, size or party ---------- */

function change(rig, row, args, auth, options) {
  return globalThis.CoreOps.book.change(rig.ctx(auth || rig.staff), row, args, options);
}

test("the shop adds something: a new price, what was paid stays paid", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  const done = await change(rig, made.row, { lines: [LINE("cut", { options: ["beard"] })] });
  assert.deepEqual(Object.keys(done).sort(), ["booking", "overpaidCents", "quote", "step"]);
  assert.deepEqual([done.quote.totalCents, done.quote.dueNowCents, done.quote.dueLaterCents, done.overpaidCents], [5000, 2000, 3000, 0]);
  assert.equal(done.booking.end_at, rig.at("2027-01-07 14:40"));
  assert.equal(done.quote.policy.lateFeeCents, 2000, "a fee never goes up");
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.deepEqual([seen.booking.paid, seen.booking.due], [2000, 3000]);
  assert.ok(seen.booking.quote.policy.sentences.later.includes("$30"));
  const less = await change(rig, done.booking, { lines: [LINE("kids")] });
  assert.deepEqual([less.quote.totalCents, less.quote.policy.type, less.quote.dueLaterCents], [3000, "deposit", 1000]);
  await rig.check();
});

test("what does not fit is refused, and nothing changes", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  await booked(rig, cut(rig, { slot: to(rig, "2027-01-07 14:30") }));
  const error = await stopped(change(rig, made.row, { lines: [LINE("cut", { options: ["beard"] })] }), "slot_taken");
  assert.equal(error.field, "lines");
  assert.equal((await rowOf(rig, made)).quote.totalCents, 4000);
  const last = await booked(rig, cut(rig, { slot: to(rig, "2027-01-07 18:30") }));
  await stopped(change(rig, last.row, { lines: [LINE("fade")] }), "closed");
  await stopped(change(rig, last.row, { lines: [LINE("nothing")] }), "bad_request");
  await rig.store.update("bookings", last.row.id, { status: "done" });
  await stopped(change(rig, last.row, { lines: [LINE("cut")], partySize: 2 }), "not_allowed");
  await rig.check();
});

test("a gift card and a credit follow the new price", async () => {
  const rig = await start(barber());
  const code = await giftCard(rig, { amountCents: 4000 });
  const made = await booked(rig, cut(rig, { giftCode: code }));
  const less = await change(rig, made.row, { lines: [LINE("kids")] });
  assert.equal(less.quote.giftCents, 3000);
  assert.equal(await giftLeft(rig), 1000);
  await rig.ok("manage.cancel", { token: made.token });
  assert.equal(await giftLeft(rig), 4000);

  const { auth } = await withPack(rig, "five-cuts");
  const visit = await booked(rig, cut(rig, { client: undefined, useCredit: true }), auth);
  assert.equal(await creditsLeft(rig), 4);
  const more = await change(rig, visit.row, { lines: [LINE("cut", { options: ["beard"] })] });
  assert.equal(more.quote.creditUsed.count, 1);
  assert.equal(await creditsLeft(rig), 4);
  const other = await change(rig, more.booking, { lines: [LINE("fade")] });
  assert.equal(other.quote.creditUsed, null);
  assert.equal(await creditsLeft(rig), 5, "the visit is not a haircut any more, so the credit goes back");
  await rig.check();
});

test("a code from the booking still counts after a change, even when it has ended since", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig, { code: "FIRST10" }));
  const done = await change(rig, made.row, { lines: [LINE("cut", { options: ["beard"] })] });
  assert.deepEqual([done.quote.discountCents, done.quote.totalCents], [500, 4500]);
  await rig.check();
});

test("after a change the list of discounts is the one that was taken off", async () => {
  const shop = barber();
  shop.deals = [{ id: "quiet", name: "Quiet afternoon", percent: 20, on: "services", days: [4], from: "13:00", to: "16:00" }];
  const rig = await start(shop);
  const listOf = (quote) => quote.discounts.map((one) => [one.kind, one.id, one.cents]);
  const adds = (quote) => assert.equal(quote.discounts.reduce((sum, one) => sum + one.cents, 0), quote.discountCents);
  const beard = { lines: [LINE("cut", { options: ["beard"] })] };
  const dealt = await booked(rig, cut(rig));
  assert.deepEqual(listOf(dealt.quote), [["deal", "quiet", 800]]);
  const more = (await change(rig, dealt.row, beard)).quote;
  assert.deepEqual([listOf(more), more.discountCents], [[["deal", "quiet", 1000]], 1000]);

  const coded = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-08 10:00"), resourceId: "ana" }, code: "FIRST10" }));
  const row = await rowOf(rig, coded);
  const now = (await change(rig, row, beard)).quote;
  adds(now);
  assert.deepEqual([now.discountCents, now.discounts.length, now.discounts[0].kind], [500, 1, "code"]);

  // The deal has ended since. What is shown is what is taken off now, which is nothing.
  shopNow(rig, (now_) => { now_.deals = []; });
  const last = await rowOf(rig, dealt);
  const after = (await change(rig, last, { lines: [LINE("cut", { options: ["wash"] })] })).quote;
  assert.deepEqual([after.discounts, after.discountCents, after.discountLabel], [[], 0, null]);
  await rig.check();
});

test("another party size: another table, and the hold only ever gets smaller", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, { partySize: 3 }));
  assert.equal(made.row.resource_id, "t2");
  const more = await change(rig, made.row, { partySize: 6 });
  assert.equal(more.booking.resource_id, "t3");
  assert.equal(more.quote.holdCents, 6000);
  assert.equal(more.quote.policy.lateFeeCents, 3000);
  const less = await change(rig, more.booking, { partySize: 2 });
  assert.equal(less.booking.party_size, 2);
  assert.deepEqual([less.quote.holdCents, less.quote.policy.holdCents, less.quote.policy.lateFeeCents], [4000, 4000, 2000]);
  assert.ok(less.quote.policy.sentences.now.includes("$40"), less.quote.policy.sentences.now);
  rig.clock.set("2027-01-13 19:01");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { mode: "hold" }))[0].amount_cents, 4000);
  await stopped(change(rig, less.booking, { partySize: 9 }), "bad_request");
  await rig.check();
});

test("manage.change: more or fewer of the same, in time, and never below what was paid", async () => {
  const rig = await start(spa());
  const two = (qty) => [LINE("session", { qty: qty })];
  const made = await booked(rig, sauna(rig, { lines: two(2) }));
  const more = await rig.ok("manage.change", { token: made.token, lines: two(3) });
  assert.deepEqual([more.quote.totalCents, more.booking.paid, more.booking.due], [10500, 7000, 3500]);
  noPrivate(more.booking);
  noPrivate(more.quote, [".kind"]);
  assert.equal((await rig.rows("reservations", { active: true }))[0].units, 3);
  await rig.ok("manage.change", { token: made.token, lines: two(3) });
  await rig.ok("manage.change", { token: made.token, lines: two(2) });
  const error = await rig.refused("manage.change", { token: made.token, lines: two(1) }, "not_allowed");
  assert.ok(error.message.includes("less than you have paid"));
  await booked(rig, sauna(rig, { lines: two(6) }));
  await rig.refused("manage.change", { token: made.token, lines: two(3) }, "slot_taken");
  await rig.refused("manage.change", { token: made.token }, "bad_request");
  rig.clock.set("2027-01-07 22:01"); // twelve hours before
  await rig.refused("manage.change", { token: made.token, lines: two(4) }, "not_allowed");
  await rig.check();
  const hair = await start(barber());
  const other = await booked(hair, cut(hair));
  await hair.refused("manage.change", { token: other.token, lines: [LINE("cut", { options: ["beard"] })] }, "not_allowed");
  await hair.refused("manage.change", { token: other.token, lines: [LINE("kids")] }, "not_allowed");
});

test("the shop hears of another number of people only when it wants to hear about bookings", async () => {
  for (const [on, wanted] of [[["booking", "cancel"], 1], [["cancel"], 0]]) {
    const shop = spa();
    shop.alerts.on = on;
    const rig = await start(shop);
    const made = await booked(rig, sauna(rig, { lines: [LINE("session", { qty: 2 })] }));
    await rig.ok("manage.change", { token: made.token, lines: [LINE("session", { qty: 3 })] });
    await rig.sweep();
    const told = (await rig.rows("messages", { template: "owner_alert" })).filter((row) => row.data.what === "change");
    assert.equal(told.length, wanted, on.join());
    assert.equal(rig.mail.filter((mail) => mail.to === "desk@example.com").length, wanted * 2, "the booking and the change, or nothing");
    await rig.check();
  }
});

/* ---------- more guests, more terms ---------- */

const NEAR = (rig) => ({ slot: { start: rig.at("2027-01-07 19:00") } });   // two days away: the hold is placed at once
const heldOn = async (rig, made) => (await rig.rows("payments", { booking_id: made.row.id, mode: "hold", status: "authorized" })).map((row) => row.amount_cents);
const stakeOf = (booking) => [booking.partySize, booking.quote.holdCents, booking.quote.policy.lateFeeCents, booking.quote.policy.noShowFeeCents];

test("more guests before the hold: the customer agrees to it, and then the hold and the fees follow the number", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig));
  assert.deepEqual(stakeOf((await rig.ok("manage.get", { token: made.token })).booking), [2, 4000, 2000, 4000]);
  const asked = await rig.refused("manage.change", { token: made.token, partySize: 4 }, "bad_request");
  assert.equal(asked.field, "agreed");
  assert.equal(asked.message, "For this number $80 is held on Visa ending 4242 and not $40, canceling late costs $40 and not coming costs $80. Please agree to that first.");
  assert.equal(asked.quote.policy.sentences.now, "On Wed, Jan 13, $80 is held on your card, not charged.");
  assert.equal((await rowOf(rig, made)).party_size, 2, "nothing happened yet");
  const before = (await rowOf(rig, made)).agreed_at;
  rig.clock.forward("1h");
  const more = await rig.ok("manage.change", { token: made.token, partySize: 4, agreed: true });
  assert.equal(more.payment, null);
  assert.deepEqual(stakeOf(more.booking), [4, 8000, 4000, 8000]);
  assert.match(more.booking.quote.policy.sentences.cancel, /^Free to cancel until Fri, Jan 15 at 7:00 PM\. After that .*\$40/);
  assert.ok(more.booking.quote.policy.sentences.now.includes("$80"));
  assert.ok((await rowOf(rig, made)).agreed_at > before);
  // Fewer guests lower it, and nobody has to agree to that.
  const less = await rig.ok("manage.change", { token: made.token, partySize: 3 });
  assert.deepEqual(stakeOf(less.booking), [3, 6000, 3000, 6000]);
  rig.clock.set("2027-01-13 19:01");
  await rig.sweep();
  assert.deepEqual(await heldOn(rig, made), [6000]);
  rig.clock.set("2027-01-16 21:00");
  await rig.ok("admin.booking.noShow", { id: made.row.id, fee: "policy" }, rig.owner);
  assert.deepEqual(await feeOf(rig, made), feeIs(6000, "hold", "4242"));
  await rig.check();
});

test("more guests after the hold: a second hold for the difference first, and then the change", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, NEAR(rig)));
  rig.clock.set("2027-01-06 09:00");
  await rig.refused("manage.change", { token: made.token, partySize: 4 }, "bad_request");
  const step = await rig.ok("manage.change", { token: made.token, partySize: 4, agreed: true });
  assert.deepEqual([step.payment.mode, step.payment.holdCents, step.booking.partySize, step.quote.holdCents], ["hold", 4000, 2, 8000]);
  assert.equal(step.payment.sentences.now, "$40 more is held on your card, not charged. Together with the $40 that is held already it is $80.");
  assert.deepEqual(step.payment.summary, [{ label: "Held on your card, not charged", cents: 4000 }]);
  noPrivate(step.booking);
  assert.ok(!JSON.stringify(step.quote).includes("paymentId"));
  const again = await rig.ok("manage.change", { token: made.token, partySize: 4, agreed: true });
  assert.equal(again.payment.id, step.payment.id, "pressed twice it is one step");
  assert.equal((await rowOf(rig, made)).party_size, 2, "it waits for the hold");
  await rig.pay(step.payment, "declined");
  assert.equal((await rowOf(rig, made)).party_size, 2);
  await rig.pay(step.payment);
  const now = await rig.ok("manage.get", { token: made.token });
  assert.deepEqual(stakeOf(now.booking), [4, 8000, 4000, 8000]);
  assert.equal((await rowOf(rig, made)).quote.change, undefined);
  assert.deepEqual(await heldOn(rig, made), [4000, 4000]);
  await rig.sweep();
  rig.clock.set("2027-01-07 12:00");
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.deepEqual([gone.outcome.feeCents, gone.outcome.fromHoldCents], [4000, 4000]);
  assert.deepEqual(await heldOn(rig, made), []);
  assert.deepEqual(gone.booking.fee, feeIs(4000, "hold", "4242"));
  await rig.check();
});

test("a no-show of four takes both holds, and a table for four can be paid from them", async () => {
  const four = async () => {
    const shop = restaurant();
    shop.services[0].policy.releaseOn = "arrived";
    const rig = await start(shop);
    const made = await booked(rig, dinner(rig, NEAR(rig)));
    rig.clock.set("2027-01-06 09:00");
    await rig.pay((await rig.ok("manage.change", { token: made.token, partySize: 4, agreed: true })).payment);
    return { rig, made };
  };
  const one = await four();
  one.rig.clock.set("2027-01-07 21:00");
  await one.rig.ok("admin.booking.noShow", { id: one.made.row.id, fee: "policy" }, one.rig.owner);
  assert.deepEqual(await feeOf(one.rig, one.made), feeIs(8000, "hold", "4242"));
  await one.rig.check();
  const two = await four();
  two.rig.clock.set("2027-01-07 19:05");
  await two.rig.ok("admin.booking.status", { id: two.made.row.id, status: "arrived" }, two.rig.staff);
  await two.rig.sweep();
  assert.deepEqual(await heldOn(two.rig, two.made), [], "both are let go when they arrive");
  await two.rig.check();
});

test("the table went to someone else while the second hold was on its way: it is let go, and the booking stays", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, NEAR(rig)));
  rig.clock.set("2027-01-06 09:00");
  const step = await rig.ok("manage.change", { token: made.token, partySize: 6, agreed: true });
  await booked(rig, dinner(rig, Object.assign(NEAR(rig), { partySize: 6 })));
  const paid = await rig.pay(step.payment);
  assert.match(JSON.stringify(paid), /Your booking stays as it is\. The hold on your card is let go\./);
  await rig.sweep();
  const row = await rowOf(rig, made);
  assert.deepEqual([row.status, row.party_size, row.quote.change], ["confirmed", 2, undefined]);
  assert.deepEqual(await heldOn(rig, made), [4000]);
  await rig.check();
});

test("changed their mind at the second hold: the old step holds nothing, and a move lets both holds go", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, NEAR(rig)));
  rig.clock.set("2027-01-05 12:00");
  const six = await rig.ok("manage.change", { token: made.token, partySize: 6, agreed: true });
  const four = await rig.ok("manage.change", { token: made.token, partySize: 4, agreed: true });
  assert.notEqual(six.payment.id, four.payment.id);
  await rig.pay(four.payment);
  await rig.pay(six.payment).catch(() => null);
  await rig.sweep();
  assert.deepEqual([(await rowOf(rig, made)).party_size, await heldOn(rig, made)], [4, [4000, 4000]]);
  await rig.ok("manage.move", { token: made.token, slot: { start: rig.at("2027-01-22 19:00") } });
  assert.deepEqual(await heldOn(rig, made), []);
  rig.clock.set("2027-01-19 19:01");
  await rig.sweep();
  assert.deepEqual(await heldOn(rig, made), [8000]);
  await rig.check();
});

test("a fee on a saved card follows the number too, a deposit does not, and the shop's own change raises nothing", async () => {
  const shop = barber();
  shop.policy = { type: "card", cancelHours: 24, lateFee: { percent: 50 }, noShow: { percent: 100 } };
  const rig = await start(shop);
  const args = cut(rig, { slot: { start: rig.at("2027-01-07 10:00"), resourceId: "ana" } });
  const made = await booked(rig, args);
  const two = [LINE("cut", { qty: 2 })];
  const asked = await rig.refused("manage.change", { token: made.token, lines: two }, "bad_request");
  assert.equal(asked.message, "For this number canceling late costs $40 and not coming costs $80, charged to Visa ending 4242. Please agree to that first.");
  const byShop = await rig.ok("admin.booking.change", { id: made.row.id, lines: two }, rig.owner);
  assert.equal(byShop.booking.quote.policy.noShowFeeCents, 4000, "they did not agree to more");
  await rig.check();
  const own = await start(barber());
  const paid = await booked(own, cut(own, { slot: { start: own.at("2027-01-07 10:00"), resourceId: "ana" } }));
  const more = await own.ok("manage.change", { token: paid.token, lines: two });
  assert.deepEqual([more.payment, more.booking.quote.policy.lateFeeCents, more.booking.due], [null, 2000, 6000]);
  await own.check();
});

/* ---------- the card for a booking ---------- */

test("manage.card: another card becomes the booking's card, and a hold that failed is tried again", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig));
  await useCard(rig, (await rig.rows("cards"))[0], "declined");
  rig.clock.set("2027-01-13 19:01");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { mode: "hold", status: "failed" })).length, 1);
  assert.equal((await rig.ok("manage.get", { token: made.token })).can.card, true);
  const step = await rig.ok("manage.card", { token: made.token });
  assert.equal(step.payment.mode, "setup");
  assert.equal((await rig.ok("manage.card", { token: made.token })).payment.id, step.payment.id, "asked twice it is one step");
  await rig.pay(step.payment);
  const row = await rowOf(rig, made);
  assert.notEqual(row.card_id, made.row.card_id);
  await rig.sweep();
  assert.equal((await rig.rows("payments", { mode: "hold", status: "authorized" })).length, 1);
  await rig.check();
});

test("manage.card is refused where there is no card to change", async () => {
  const rig = await start(barber());
  const made = await rig.ok("book.start", kids(rig));
  await rig.refused("manage.card", { token: made.token }, "not_allowed");
  const visit = await booked(rig, shave(rig, { slot: to(rig, "2027-01-08 14:00") }));
  rig.clock.set("2027-01-08 14:00");
  await rig.refused("manage.card", { token: visit.token }, "not_allowed");
  await rig.check();
});

test("a balance that failed is charged as soon as there is a card that works", async () => {
  const rig = await start(restaurant());
  const made = await booked(rig, dinner(rig, { lines: [LINE("catering", { qty: 20 })], partySize: undefined, slot: { start: rig.at("2027-01-16 00:00") }, address: HOME }));
  await useCard(rig, (await rig.rows("cards"))[0], "declined");
  rig.clock.set("2027-01-14 00:01");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "balance", status: "failed" })).length, 1);
  const step = await rig.ok("manage.card", { token: made.token });
  await rig.pay(step.payment);
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "balance", status: "succeeded" }))[0].captured_cents, 36000);
  await rig.sweep();
  assert.equal((await rig.ok("manage.get", { token: made.token })).booking.due, 0);
  await rig.check();
});

/* ---------- forms ---------- */

test("a health form: checked, signed, its version kept, and the newest one counts", async () => {
  const rig = await start(spa());
  const made = await booked(rig, massage(rig));
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.deepEqual(seen.forms, [{ id: "health", name: "Health form", done: false }]);
  const send = (more) => Object.assign({ token: made.token, formId: "health", answers: { allergies: "None" }, signedName: "Pat Sample" }, more);
  assert.equal((await rig.refused("manage.form", send({ signedName: undefined }), "bad_request")).field, "signedName");
  assert.equal((await rig.refused("manage.form", send({ answers: {} }), "bad_request")).field, "answers.allergies");
  assert.equal((await rig.refused("manage.form", send({ answers: { allergies: "None", pregnant: "no" } }), "bad_request")).field, "answers.pregnant");
  await rig.refused("manage.form", send({ answers: { allergies: "None", weight: 1 } }), "bad_request");
  await rig.refused("manage.form", send({ formId: "other" }), "not_found");
  const done = await rig.ok("manage.form", send());
  assert.deepEqual(done.forms, [{ id: "health", name: "Health form", done: true }]);
  await rig.ok("manage.form", send());
  assert.equal((await rig.rows("form_answers")).length, 1, "the same one twice is one");
  rig.clock.forward("1h");
  await rig.ok("manage.form", send({ answers: { allergies: "Nuts" } }));
  const rows = await rig.store.find("form_answers", {}, { order: "created_at" });
  assert.equal(rows.length, 2);
  assert.deepEqual([rows[1].version, rows[1].signed_name, rows[1].signed_at], [2, "Pat Sample", rig.clock.now()]);
  assert.deepEqual(await globalThis.CoreOps.book.forms(rig.ctx(), made.row), done.forms);
  await rig.ok("manage.cancel", { token: made.token });
  await rig.refused("manage.form", send(), "not_allowed");
  await rig.check();
});

/* ---------- links ---------- */

test("a link works for its own booking only, and not for ever", async () => {
  const rig = await start(barber());
  const mine = await booked(rig, cut(rig));
  const other = await booked(rig, cut(rig, { slot: to(rig, "2027-01-07 16:00") }));
  assert.equal((await rig.ok("manage.get", { token: other.token })).booking.ref, other.booking.ref);
  assert.notEqual(mine.token, other.token);
  const wrong = mine.token.slice(0, -4) + (mine.token.endsWith("AAAA") ? "BBBB" : "AAAA");
  for (const [name, more] of [["manage.get"], ["manage.cancel"], ["manage.move", { slot: to(rig, "2027-01-08 15:00") }], ["manage.card"], ["manage.change", { partySize: 2 }], ["manage.form", { formId: "x", answers: {} }]]) {
    await rig.refused(name, Object.assign({ token: wrong }, more), "not_found");
  }
  await rig.refused("wait.get", { token: mine.token }, "not_found"); // a link of another kind
  rig.clock.set("2027-01-08 14:31");
  await rig.refused("manage.get", { token: mine.token }, "expired");
  await rig.check();
});

test("no view shows what is only for the shop", async () => {
  const rig = await start(carcare());
  const made = await booked(rig, detail(rig, { note: "Dog in the yard" }));
  noPrivate(made.booking);
  noPrivate(made.quote);
  const seen = await rig.ok("manage.get", { token: made.token });
  noPrivate(seen.booking);
  assert.equal(seen.booking.contact.email.includes("*"), true);
  assert.equal(JSON.stringify(seen).includes(made.row.contact.email), false);
  noPrivate((await rig.ok("manage.cancel", { token: made.token })).booking);
});

/* ---------- bookings made by the shop ---------- */

test("the shop books without payment: no terms, so never a fee", async () => {
  const rig = await start(barber());
  const args = cut(rig, { agreed: undefined });
  const made = await desk(rig, args, "none");
  assert.deepEqual(Object.keys(made).sort(), ["booking", "link", "message", "payment", "quote", "token"]);
  assert.equal(made.booking.status, "confirmed");
  assert.equal(made.booking.source, "staff");
  assert.deepEqual([made.quote.policy.type, made.quote.policy.lateFeeCents, made.quote.dueNowCents, made.quote.dueLaterCents], ["none", 0, 0, 4000]);
  assert.equal(made.booking.ip_hash, null);
  assert.equal((await queued(rig, "booking_confirmed")).length, 1);
  rig.clock.set("2027-01-07 13:00");
  assert.equal((await rig.ok("manage.cancel", { token: made.token })).outcome.feeCents, 0);
  await rig.check();
});

test("a walk-in with only a first name, in the five minutes that have just begun", async () => {
  const rig = await start(barber(), { at: "2027-01-07 14:07" });
  const made = await desk(rig, { lines: [LINE("cut")], slot: to(rig, "2027-01-07 14:05"), client: { name: "Lee" } }, "none", { source: "walk_in" });
  assert.equal(made.booking.client_id, null);
  assert.equal(made.booking.contact.name, "Lee");
  assert.equal((await rig.rows("clients")).length, 0);
  assert.equal((await rig.ok("manage.get", { token: made.token })).booking.status, "confirmed");
  const moved = await globalThis.CoreOps.book.move(rig.ctx(rig.staff), made.booking, to(rig, "2027-01-07 16:20"), { by: "shop" });
  assert.equal(moved.booking.start_at, rig.at("2027-01-07 16:20"));
  await globalThis.CoreOps.book.cancel(rig.ctx(rig.staff), made.booking, { by: "shop" });
  await stopped(desk(rig, { lines: [LINE("cut")], slot: to(rig, "2027-01-07 16:00"), client: {} }), "bad_request");
  await rig.check();
});

test("cash and the card reader: what is due now is paid, and nothing is charged by itself later", async () => {
  for (const pay of ["cash", "reader"]) {
    const rig = await start(restaurant());
    const args = dinner(rig, { lines: [LINE("catering", { qty: 20 })], partySize: undefined, slot: { start: rig.at("2027-01-16 00:00") }, address: HOME });
    const made = await desk(rig, args, pay);
    assert.equal(made.booking.status, "confirmed");
    assert.equal(made.booking.balance_at, null, "there is no card to charge the rest to");
    assert.equal(made.quote.policy.needsCard, false);
    const payment = (await rig.rows("payments"))[0];
    assert.deepEqual([payment.kind, payment.mode, payment.status, payment.captured_cents], ["deposit", pay, "succeeded", 12000]);
    assert.ok(made.quote.policy.lateFeeCents <= 12000);
    assert.equal(globalThis.CoreEngine.due(made.booking, [payment]).dueCents, 36000);
    rig.clock.set("2027-01-15 12:00");
    assert.equal((await rig.ok("manage.cancel", { token: made.token })).outcome.fromDepositCents, 12000);
    await rig.check();
  }
});

test("cash where nothing is due now is a booking without terms", async () => {
  const rig = await start(barber());
  const made = await desk(rig, shave(rig), "cash");
  assert.equal(made.quote.policy.type, "none");
  assert.equal((await rig.rows("payments")).length, 0);
  await rig.check();
});

test("a pay link: confirmed at once, no fee until it is paid, the terms after", async () => {
  const rig = await start(barber());
  const made = await desk(rig, cut(rig, { agreed: undefined }), "link");
  assert.equal(made.booking.status, "confirmed");
  assert.equal(made.booking.agreed_at, null);
  assert.deepEqual(Object.keys(made.link).sort(), ["amountCents", "paymentId", "token", "url"]);
  assert.equal(made.link.amountCents, 2000);
  assert.ok(made.link.url.startsWith("https://shop.example/account.html#p="), made.link.url);
  assert.equal((await queued(rig, "payment_link")).length, 1);
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.deepEqual([seen.booking.paid, seen.booking.due, seen.booking.quote.policy.lateFeeCents], [0, 4000, 0]);
  assert.ok(seen.booking.quote.policy.sentences.now.includes("$20 is due now"));
  assert.ok(seen.booking.quote.policy.sentences.cancel.includes("deposit is kept"), "the terms they would agree to");
  noPrivate(seen.booking);
  noPrivate(made.quote.policy);
  assert.equal(seen.can.card, false, "they pay the link instead");

  assert.equal((await rig.ok("pay.link", { token: made.link.token })).sentences.now, "A $20 deposit is charged now.", "paying is agreeing, so the terms are there");
  const step = await rig.ok("pay.link.start", { token: made.link.token });
  await rig.pay(step.payment);
  const row = await rowOf(rig, made);
  assert.equal(row.agreed_at, rig.clock.now());
  assert.ok(row.card_id);
  assert.deepEqual([row.quote.offer, row.quote.dueNowCents, row.quote.policy.lateFeeCents], [undefined, 2000, 2000]);
  assert.equal((await queued(rig, "receipt")).length, 1);
  rig.clock.set(TOO_LATE);
  assert.equal((await rig.ok("manage.cancel", { token: made.token })).outcome.feeCents, 2000);
  await rig.check();
});

test("a pay link nobody pays never costs anything", async () => {
  const rig = await start(barber());
  const made = await desk(rig, cut(rig), "link");
  rig.clock.set(TOO_LATE);
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.equal(gone.outcome.feeCents, 0);
  assert.equal((await rig.store.get("payments", made.link.paymentId)).status, "canceled");
  await rig.check();
});

test("a pay link moved before it is paid: paying it agrees to the terms at the new time", async () => {
  const rig = await start(restaurant());
  const args = dinner(rig, { lines: [LINE("catering", { qty: 20 })], partySize: undefined, slot: { start: rig.at("2027-01-16 00:00") }, address: HOME });
  const made = await desk(rig, args, "link");
  assert.equal(made.booking.balance_at, null);
  await globalThis.CoreOps.book.move(rig.ctx(rig.staff), made.booking, { start: rig.at("2027-01-21 00:00") }, { by: "shop" });
  const step = await rig.ok("pay.link.start", { token: made.link.token });
  await rig.pay(step.payment);
  const row = await rowOf(rig, made);
  assert.equal(row.balance_at, rig.at("2027-01-19 00:00"));
  assert.equal(row.quote.policy.cancelBy, rig.at("2027-01-18 00:00"));
  rig.clock.set("2027-01-19 00:01");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "balance" }))[0].captured_cents, 36000);
  await rig.check();
});

test("a table booked by phone: the customer adds the card from the link, and then the hold is placed", async () => {
  const rig = await start(restaurant());
  const made = await desk(rig, dinner(rig), "link");
  assert.equal(made.link, null, "nothing is due now");
  assert.equal(made.booking.hold_at, null);
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.equal(seen.can.card, true);
  const step = await rig.ok("manage.card", { token: made.token });
  assert.ok(step.payment.sentences.cancel, "the terms are on the payment step");
  await rig.pay(step.payment);
  const row = await rowOf(rig, made);
  assert.equal(row.agreed_at, rig.clock.now());
  assert.equal(row.hold_at, rig.at("2027-01-13 19:00"));
  assert.equal(row.quote.policy.noShowFeeCents, 4000);
  await rig.check();
});

test("staff may use a client's credit, book hidden and early things, and a year ahead. Never two at one time", async () => {
  const shop = barberEarly();
  shop.services[4].hidden = true;
  const rig = await start(shop);
  const { client } = await withPack(rig, "five-cuts");
  const row = (await rig.rows("clients", { email_lc: client.email }))[0];
  const made = await desk(rig, cut(rig, { client: undefined, clientId: row.id, useCredit: true }), "none");
  assert.equal(made.booking.client_id, row.id);
  assert.equal(made.booking.contact.email, client.email);
  assert.equal(await creditsLeft(rig), 4);
  await desk(rig, cut(rig, { lines: [LINE("early")], slot: to(rig, "2027-01-08 13:20") }), "none");
  await desk(rig, cut(rig, { slot: to(rig, "2027-12-01 13:20") }), "none");
  const taken = await stopped(desk(rig, cut(rig), "none"), "slot_taken");
  assert.equal(taken.next.length, 3);
  await stopped(desk(rig, cut(rig, { slot: to(rig, "2027-01-08 22:00") }), "none"), "closed");
  await stopped(desk(rig, cut(rig, { clientId: "cl_nobody" }), "none"), "not_found");
  await stopped(desk(rig, cut(rig, { slot: to(rig, "2027-01-08 16:00"), cardId: "cd_x" }), "none"), "sign_in");
  await rig.check();
});

test("staff have no limits per customer, and the same request twice is one booking", async () => {
  const rig = await start(barber());
  const client = rig.someone();
  for (let n = 0; n < 6; n += 1) await desk(rig, kids(rig, { client: client, slot: to(rig, "2027-01-07 1" + n + ":00") }), "none");
  const args = kids(rig, { client: client, slot: to(rig, "2027-01-07 16:00") });
  const [a, b] = await Promise.all([desk(rig, args, "none"), desk(rig, args, "none")]);
  assert.equal(a.booking.id, b.booking.id);
  await stopped(desk(rig, args, "cash"), "conflict");
  await rig.check();
});

test("a row of repeats is quiet, but each visit gets its reminder", async () => {
  const rig = await start(barber());
  const first = await desk(rig, kids(rig), "none");
  const args = kids(rig, { slot: to(rig, "2027-01-14 14:00"), idem: undefined });
  const next = await desk(rig, args, "none", { source: "repeat", repeatOf: first.booking.id, quiet: true });
  assert.deepEqual([next.booking.repeat_of, next.booking.source], [first.booking.id, "repeat"]);
  const added = await rig.rows("messages", { booking_id: next.booking.id });
  assert.deepEqual(added.map((row) => row.template), ["booking_reminder"]);
  await rig.check();
});

/* ---------- the waiting list ---------- */

/* Every time of Ana's Thursday is taken by the shop. Ben does not do shaves. */
async function fullThursday(rig) {
  const made = [];
  for (const time of ["10:00", "10:40", "11:20", "12:00", "12:40", "13:20", "14:00", "14:40", "15:20", "16:00", "16:40", "17:20", "18:00"]) {
    made.push(await desk(rig, shave(rig, { slot: to(rig, "2027-01-07 " + time) }), "none", { quiet: true }));
  }
  return made;
}

function wish(rig, more) {
  return Object.assign({ lines: [LINE("shave")], date: "2027-01-07", client: rig.someone(), idem: rig.idem() }, more);
}

test("the waiting list, from joining to booking", async () => {
  const rig = await start(barber());
  const day = await fullThursday(rig);
  assert.equal((await rig.ok("slots.day", { lines: [LINE("shave")], date: "2027-01-07" })).reason, "full");
  const args = wish(rig);
  const joined = await rig.ok("wait.join", args);
  assert.deepEqual(Object.keys(joined).sort(), ["ok", "token", "wait"]);
  noPrivate(joined.wait);
  assert.equal((await rig.ok("wait.join", args)).token, joined.token);
  await rig.sweep();
  const mails = () => rig.mail.filter((one) => one.to === args.client.email);
  assert.equal(mails().length, 0);
  assert.deepEqual((await rig.ok("wait.get", { token: joined.token })).slots, []);

  await globalThis.CoreOps.book.cancel(rig.ctx(rig.owner), day[3].booking, { by: "shop" });
  await rig.sweep();
  assert.equal(mails().length, 1);
  assert.ok(mails()[0].text.includes("#w=" + joined.token));
  const row = (await rig.rows("waits"))[0];
  assert.deepEqual([row.status, row.told_at], ["told", rig.clock.now()]);
  await rig.sweep();
  assert.equal(mails().length, 1, "told once");

  const open = await rig.ok("wait.get", { token: joined.token });
  assert.deepEqual(open.slots.map((slot) => slot.start), [rig.at("2027-01-07 12:00")]);
  await booked(rig, shave(rig, { client: args.client, slot: { start: open.slots[0].start, resourceId: open.slots[0].resourceId } }));
  assert.equal((await rig.rows("waits"))[0].status, "booked");
  await rig.check();
});

test("whoever waited longest hears first, the next one two hours later", async () => {
  const rig = await start(barber());
  const day = await fullThursday(rig);
  const people = [];
  for (let n = 0; n < 3; n += 1) {
    people.push(await rig.ok("wait.join", wish(rig)));
    rig.clock.forward("1m");
  }
  const states = async () => (await rig.store.find("waits", {}, { order: "created_at" })).map((row) => row.status);
  await globalThis.CoreOps.book.cancel(rig.ctx(rig.owner), day[3].booking, { by: "shop" });
  await rig.sweep();
  assert.deepEqual(await states(), ["told", "waiting", "waiting"]);
  rig.clock.forward("1h");
  await rig.sweep();
  assert.deepEqual(await states(), ["told", "waiting", "waiting"]);
  // Another time opens. The first one was told about the one before, so the second hears of this one.
  await globalThis.CoreOps.book.cancel(rig.ctx(rig.owner), day[8].booking, { by: "shop" });
  await rig.sweep();
  rig.clock.forward("61m");
  await rig.sweep();
  assert.equal((await states())[1], "told");
  rig.clock.forward("121m");
  await rig.sweep();
  assert.deepEqual(await states(), ["told", "told", "told"]);
  // Both times are taken again: nobody else is told, and the entries end with the day.
  rig.clock.set("2027-01-08 00:01");
  await rig.sweep();
  assert.deepEqual(await states(), ["gone", "gone", "gone"]);
  assert.deepEqual((await rig.ok("wait.get", { token: people[0].token })).slots, []);
  rig.clock.set("2027-01-10 00:01");
  await rig.refused("wait.get", { token: people[0].token }, "expired");
  await rig.check();
});

test("places in a session go to as many people as there are places", async () => {
  const rig = await start(spa());
  const slots = ["10:00", "11:30", "18:00"].map((time) => ({ start: rig.at("2027-01-08 " + time) }));
  const made = [];
  for (const slot of slots) made.push(await desk(rig, sauna(rig, { lines: [LINE("session", { qty: 8 })], slot: slot }), "none"));
  for (const qty of [2, 1, 5]) {
    await rig.ok("wait.join", wish(rig, { lines: [LINE("session", { qty: qty })], date: "2027-01-08" }));
    rig.clock.forward("1m");
  }
  await change(rig, made[1].booking, { lines: [LINE("session", { qty: 5 })] });
  await rig.sweep();
  const rows = await rig.store.find("waits", {}, { order: "created_at" });
  assert.deepEqual(rows.map((row) => row.status), ["told", "told", "waiting"]);
  await rig.check();
});

test("wait.join says no when there is a free time, twice for a day, or to a fourth day", async () => {
  const shop = barber();
  const rig = await start(shop);
  const error = await rig.refused("wait.join", wish(rig), "conflict");
  assert.ok(error.slots.length > 0);
  await rig.refused("wait.join", wish(rig, { date: "2027-01-10" }), "closed");
  await rig.refused("wait.join", wish(rig, { date: "2027-04-01" }), "too_far");
  await rig.refused("wait.join", wish(rig, { client: { name: "Pat Sample" } }), "bad_request");
  await rig.refused("wait.join", wish(rig, { client: { name: "Pat Sample", phone: "310-555-0199" } }), "bad_request"); // this shop sends no texts
  await rig.store.insert("reservations", { resource_id: "ana", start_at: rig.at("2027-01-05 00:00"), end_at: rig.at("2027-01-30 00:00"), kind: "block", units: 1, capacity: 1 });
  const client = rig.someone();
  const join = (date) => wish(rig, { client: client, date: date });
  const both = await Promise.all([rig.call("wait.join", join("2027-01-07")), rig.call("wait.join", join("2027-01-07"))]);
  assert.deepEqual(both.map((one) => one.ok).sort(), [false, true]);
  const first = both.find((one) => one.ok);
  await rig.ok("wait.join", join("2027-01-08"));
  await rig.ok("wait.join", join("2027-01-09"));
  await rig.refused("wait.join", join("2027-01-12"), "not_allowed");
  await rig.ok("wait.leave", { token: first.token });
  await rig.ok("wait.leave", { token: first.token });
  assert.deepEqual((await rig.ok("wait.get", { token: first.token })).slots, []);
  await rig.ok("wait.join", join("2027-01-12"));
  await rig.refused("wait.leave", { token: first.token.slice(0, -4) + "0000" }, "not_found");
  await rig.check();
});

test("a shop that sends texts can tell someone who gave only a phone number", async () => {
  const shop = barber();
  shop.texts = true;
  const rig = await start(shop);
  const day = await fullThursday(rig);
  await rig.ok("wait.join", wish(rig, { client: { name: "Pat Sample", phone: "310-555-0199" } }));
  await globalThis.CoreOps.book.cancel(rig.ctx(rig.owner), day[0].booking, { by: "shop" });
  await rig.sweep();
  assert.equal(rig.mail.filter((one) => one.channel === "sms" && one.text.includes("A time has opened")).length, 1);
  await rig.check();
});

test("someone waiting for a sold-out item is left alone here", async () => {
  const rig = await start(barber());
  await rig.store.insert("waits", { kind: "stock", client_id: "cl_x", contact: { name: "Pat Sample", email: "pat@example.com" }, lines: [{ id: "pomade", qty: 1 }], day: "2027-01-04" });
  await rig.sweep();
  assert.equal((await rig.rows("waits"))[0].status, "waiting");
});

/* Ana is away from the 7th to the 30th, so that nobody can book a shave. */
async function anaAway(rig, from, until) {
  return rig.store.insert("reservations", { resource_id: "ana", start_at: rig.at((from || "2027-01-07") + " 00:00"), end_at: rig.at((until || "2027-01-30") + " 00:00"), kind: "block", units: 1, capacity: 1 });
}

/* Some hours of Ana's come free: the block ends, and others stand around the gap. */
async function openUp(rig, block, times) {
  await rig.store.update("reservations", block.id, { active: false });
  const cuts = [block.start_at].concat(...times.map((time) => [rig.at(time), rig.at(time) + 40 * 60000]), [block.end_at]);
  for (let i = 0; i < cuts.length; i += 2) {
    await rig.store.insert("reservations", { resource_id: "ana", start_at: cuts[i], end_at: cuts[i + 1], kind: "block", units: 1, capacity: 1 });
  }
}

test("waiting for any day until a date: one entry, told once about the first opening that fits", async () => {
  const rig = await start(barber());
  const block = await anaAway(rig);
  const args = wish(rig, { until: "2027-01-22" });
  const joined = await rig.ok("wait.join", args);
  assert.deepEqual([joined.wait.date, joined.wait.until], ["2027-01-07", "2027-01-22"]);
  noPrivate(joined.wait);
  assert.equal((await rig.ok("wait.join", args)).token, joined.token);
  assert.deepEqual((await rig.rows("waits")).map((row) => [row.day, row.until_day]), [["2027-01-07", "2027-01-22"]]);
  await rig.sweep();
  const mails = () => rig.mail.filter((one) => one.to === args.client.email);
  assert.equal(mails().length, 0);

  await openUp(rig, block, ["2027-01-14 12:00", "2027-01-19 15:00", "2027-01-26 15:00"]);
  await rig.sweep();
  await rig.sweep();
  assert.equal(mails().length, 1, "told once");
  assert.ok(mails()[0].text.includes("Thu, Jan 14 at 12:00 PM"), mails()[0].text);
  const open = await rig.ok("wait.get", { token: joined.token });
  assert.deepEqual(open.slots.map((slot) => [slot.date, slot.start]), [["2027-01-14", rig.at("2027-01-14 12:00")], ["2027-01-19", rig.at("2027-01-19 15:00")]]);
  assert.equal(open.wait.status, "told");
  noPrivate(open.wait);

  await booked(rig, shave(rig, { client: args.client, slot: { start: open.slots[1].start, resourceId: "ana" } }));
  assert.equal((await rig.rows("waits"))[0].status, "booked");
  assert.deepEqual((await rig.ok("wait.get", { token: joined.token })).slots, []);
  await rig.check();
});

test("waiting for several days ends when the last one has passed, and the link works until then", async () => {
  const rig = await start(barber());
  await anaAway(rig);
  const joined = await rig.ok("wait.join", wish(rig, { until: "2027-01-14" }));
  for (const date of ["2027-01-08", "2027-01-11", "2027-01-14"]) {
    rig.clock.set(date + " 20:00");
    await rig.sweep();
    const now = await rig.ok("wait.get", { token: joined.token });
    assert.equal(now.wait.status, "waiting", date);
    assert.equal(now.wait.until, "2027-01-14");
  }
  rig.clock.set("2027-01-15 00:01");
  await rig.sweep();
  assert.equal((await rig.rows("waits"))[0].status, "gone");
  await rig.check();
});

test("wait.join until a date: 60 days at most, a free time is offered at once, and a day before the first is refused", async () => {
  const rig = await start(barber());
  const error = await rig.refused("wait.join", wish(rig, { date: "2027-01-08", until: "2027-01-12" }), "conflict");
  assert.equal(error.slots[0].date, "2027-01-08");
  await anaAway(rig, "2027-01-05", "2027-04-01");
  await rig.refused("wait.join", wish(rig, { until: "2027-01-06" }), "bad_request");
  await rig.refused("wait.join", wish(rig, { until: "2027-03-08" }), "bad_request");
  await rig.ok("wait.join", wish(rig, { until: "2027-03-07" }));                       // the 60th day
  await rig.refused("wait.join", wish(rig, { date: "2027-01-10", until: "2027-01-11" }), "closed"); // a Sunday and a Monday
  await rig.refused("wait.join", wish(rig, { date: "2027-03-02", until: "2027-03-20" }), "too_far");
  await rig.ok("wait.join", wish(rig, { date: "2027-01-10", until: "2027-01-12" }));   // the Tuesday is full
  const one = await rig.ok("wait.join", wish(rig, { until: "2027-01-07" }));
  assert.equal(one.wait.until, null, "one day is one day");
  await rig.check();
});

test("the limit counts entries, not days", async () => {
  const rig = await start(barber());
  await anaAway(rig);
  const client = rig.someone();
  const join = (date, until) => wish(rig, { client: client, date: date, until: until });
  const first = await rig.ok("wait.join", join("2027-01-07", "2027-01-20"));
  const error = await rig.refused("wait.join", join("2027-01-12"), "conflict");
  assert.ok(error.message.includes("on the list"));
  await rig.refused("wait.join", join("2027-01-08", "2027-01-20"), "conflict");
  await rig.ok("wait.join", join("2027-01-19", "2027-01-23"));
  await rig.ok("wait.join", join("2027-01-26", "2027-01-29"));
  await rig.refused("wait.join", join("2027-01-22", "2027-01-28"), "not_allowed");
  // Days that have passed are not counted against the ones to come, also before the sweep has run.
  rig.clock.set("2027-01-16 09:00");
  await rig.refused("wait.join", join("2027-01-22", "2027-01-28"), "not_allowed");
  await rig.ok("wait.leave", { token: first.token }).catch(() => null);
  rig.clock.set("2027-01-21 09:00");
  await rig.ok("wait.join", join("2027-01-22", "2027-01-28"));
  await rig.check();
});

test("two people waiting for weeks and two openings: each hears about one of them", async () => {
  const rig = await start(barber());
  const block = await anaAway(rig);
  const people = [];
  for (let n = 0; n < 3; n += 1) {
    people.push(wish(rig, { until: "2027-01-29" }));
    await rig.ok("wait.join", people[n]);
    rig.clock.forward("1m");
  }
  await openUp(rig, block, ["2027-01-14 12:00", "2027-01-19 15:00"]);
  await rig.sweep();
  const told = () => people.map((one) => rig.mail.filter((mail) => mail.to === one.client.email).map((mail) => /Jan \d+/.exec(mail.text)[0]).join());
  assert.deepEqual(told(), ["Jan 14", "Jan 19", ""]);
  rig.clock.forward("1h");
  await rig.sweep();
  assert.deepEqual(told(), ["Jan 14", "Jan 19", ""], "both are still somebody's to take");
  rig.clock.forward("61m");
  await rig.sweep();
  assert.deepEqual(told(), ["Jan 14", "Jan 19", "Jan 14"]);
  await rig.check();
});

test("a visit for something else does not end a wait of several days", async () => {
  const rig = await start(spa());
  await rig.store.insert("reservations", { resource_id: "mia", start_at: rig.at("2027-01-07 00:00"), end_at: rig.at("2027-01-20 00:00"), kind: "block", units: 1, capacity: 1 });
  const client = rig.someone();
  await rig.ok("wait.join", { lines: [LINE("massage", { variants: { length: "60" } })], date: "2027-01-07", until: "2027-01-19", resourceId: "mia", client: client, idem: rig.idem() });
  await booked(rig, sauna(rig, { client: client }));
  assert.equal((await rig.rows("waits"))[0].status, "waiting");
  await booked(rig, massage(rig, { client: client, slot: { start: rig.at("2027-01-08 11:00"), resourceId: "noa" } }));
  assert.equal((await rig.rows("waits"))[0].status, "booked");
  await rig.check();
});

test("many people waiting for many days are looked at quickly", async () => {
  const rig = await start(barber());
  await anaAway(rig, "2027-01-05", "2027-03-30");
  for (let n = 0; n < 300; n += 1) {
    await rig.store.insert("waits", { kind: "visit", client_id: "cl_" + n, contact: { name: "Pat Sample", email: "pat" + n + "@example.com" }, lines: [LINE("shave")], day: "2027-01-07", until_day: "2027-03-06" });
  }
  await quick("the sweep with 300 people waiting for 59 days", 100, () => rig.sweep());
});

/* ---------- six visits from the first question to the end ---------- */

/* What one person was sent since the last time. */
async function letters(rig, person) {
  await rig.sweep();
  const mine = rig.mail.filter((mail) => mail.to === person.email);
  rig.mail.length = 0;
  return mine;
}

async function moneyOf(rig, made) {
  return (await rig.store.find("payments", { booking_id: made.row.id }, { order: "created_at" })).map((row) => [row.kind, row.status, row.captured_cents - row.refunded_cents]);
}

test("a table for two on the evening the clocks change: 7 PM stays 7 PM, and the hold comes three days before", async () => {
  for (const [day, now, holdAt, freeUntil] of [["2027-03-14", "2027-02-20 09:00", "2027-03-11 18:00", "2027-03-13 18:00"], ["2027-11-07", "2027-10-20 09:00", "2027-11-04 20:00", "2027-11-06 20:00"]]) {
    const rig = await start(restaurant(), { at: now });
    const client = rig.someone();
    const slots = (await rig.ok("slots.day", { lines: [LINE("dinner")], date: day, partySize: 2 })).slots;
    assert.equal(slots[0].label, "9:00 AM");
    assert.equal(slots.find((slot) => slot.label === "7:00 PM").start, rig.at(day + " 19:00"));
    // Booked for the Saturday before, then moved over the night in which the clocks change.
    const saturday = globalThis.CoreEngine.time.addDays(day, -1);
    const made = await booked(rig, dinner(rig, { client: client, slot: { start: rig.at(saturday + " 19:00") } }));
    const moved = await rig.ok("manage.move", { token: made.token, slot: { start: rig.at(day + " 19:00") } });
    const row = await rowOf(rig, made);
    assert.equal(row.hold_at, rig.at(holdAt), "72 hours are 72 hours");
    assert.equal(moved.booking.quote.policy.cancelBy, rig.at(freeUntil));
    assert.equal(row.end_at - row.start_at, 90 * 60000);
    const said = await letters(rig, client);
    assert.ok(said.every((mail) => mail.text.includes("at 7:00 PM") && mail.text.includes("$40 is held")), said.map((mail) => mail.text).join("\n"));

    rig.clock.set(row.hold_at + 1000);
    assert.deepEqual((await letters(rig, client)).map((mail) => mail.subject), ["A hold on your card for Test Kitchen"]);
    assert.deepEqual(await moneyOf(rig, made), [["card_setup", "succeeded", 0], ["hold", "authorized", 0]]);
    rig.clock.set(rig.at(freeUntil) + 60000);
    assert.equal((await rig.ok("manage.get", { token: made.token })).cancelOutcome.fromHoldCents, 2000);
    const gone = await rig.ok("manage.cancel", { token: made.token });
    noPrivate(gone.booking);
    assert.deepEqual(await moneyOf(rig, made), [["card_setup", "succeeded", 0], ["hold", "succeeded", 2000]], "$10 for each guest, the rest let go");
    await rig.check();
  }
});

test("a sauna for four where one drops out: paid with money and paid with a pack", async () => {
  const rig = await start(spa());
  const slot = { start: rig.at("2027-01-08 18:00") };
  const three = [LINE("session", { qty: 3 })];
  const left = async () => (await rig.ok("slots.day", { lines: [LINE("session")], date: "2027-01-08" })).slots.find((one) => one.start === slot.start).left;
  const made = await booked(rig, sauna(rig, { lines: [LINE("session", { qty: 4 })], slot: slot }));
  assert.equal(await left(), 4);
  const error = await rig.refused("manage.change", { token: made.token, lines: three }, "not_allowed");
  assert.ok(error.message.includes("give the difference back"), error.message);
  const changed = await change(rig, made.row, { lines: three });
  assert.deepEqual([changed.overpaidCents, changed.quote.totalCents, changed.quote.policy.lateFeeCents], [3500, 10500, 10500]);
  assert.equal(await left(), 5);
  // Nobody gave the difference back yet: a late cancel keeps three places and returns the fourth.
  rig.clock.set("2027-01-08 07:00");
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.deepEqual([gone.outcome.feeCents, gone.outcome.refundCents], [10500, 3500]);
  assert.deepEqual(await moneyOf(rig, made), [["prepay", "succeeded", 10500]]);
  assert.equal(await left(), 8);
  await rig.check();

  const packs = await start(spa());
  const who = await withPack(packs, "five");
  const four = await member(packs, who, "2027-01-08 18:00", { lines: [LINE("session", { qty: 4 })] });
  assert.equal(await creditsLeft(packs), 1);
  const fewer = await packs.ok("manage.change", { token: four.token, lines: three });
  assert.equal(await creditsLeft(packs), 2);
  assert.deepEqual([fewer.booking.due, fewer.quote.creditUsed.count], [0, 3]);
  noPrivate(fewer.booking);
  packs.clock.set("2027-01-08 07:00");
  await packs.ok("manage.cancel", { token: four.token });
  assert.equal(await creditsLeft(packs), 2, "too late: the three are used");
  assert.deepEqual(await moneyOf(packs, four), []);
  await packs.check();
});

test("a detail at home on a day the van is somewhere else", async () => {
  const rig = await start(carcare());
  const client = rig.someone();
  const lines = [LINE("full", { variants: { size: "suv" }, options: ["pet-hair"] })];
  const tuesday = { start: rig.at("2027-01-12 10:00") };                                      // the van is in the south
  const ask = (more) => detail(rig, Object.assign({ lines: lines, client: client, note: "Gate code 4411", answers: { water: true, marks: { "front-bumper": "scratch" } } }, more));
  assert.equal((await rig.ok("slots.day", { lines: lines, date: "2027-01-12", postal: "90501" })).reason, "not_that_day");
  await rig.refused("book.start", ask({ slot: tuesday }), "out_of_area");
  await rig.refused("book.start", ask({ slot: tuesday, postal: "90801" }), "out_of_area");      // the address counts, not the ZIP typed first
  await rig.refused("wait.join", { lines: lines, date: "2027-01-12", postal: "90501", client: client, idem: rig.idem() }, "out_of_area");
  assert.equal((await rig.rows("bookings")).length, 0);
  const next = (await rig.ok("slots.next", { lines: lines, postal: "90501", count: 1 })).slots[0];
  assert.equal(next.date, "2027-01-06", "a Wednesday");

  const made = await booked(rig, ask());
  const thursday = { start: rig.at("2027-01-14 10:00") };
  await rig.refused("manage.move", { token: made.token, slot: thursday }, "out_of_area");
  await stopped(globalThis.CoreOps.book.move(rig.ctx(rig.staff), made.row, thursday, { by: "shop" }), "out_of_area");
  const moved = await rig.ok("manage.move", { token: made.token, slot: { start: rig.at("2027-01-15 10:00") } });
  noPrivate(moved.booking);
  const held = (await rig.rows("reservations", { booking_id: made.row.id, active: true }))[0];
  // 180 minutes, 30 for the SUV and 30 for the hair, and half an hour to get there.
  assert.deepEqual([held.start_at, held.end_at], [rig.at("2027-01-15 09:30"), rig.at("2027-01-15 14:00")]);
  await rig.sweep();
  assert.ok(rig.mail.find((mail) => mail.to === client.email).text.includes("12 Sample Street"));
  const sent = JSON.stringify(rig.mail) + JSON.stringify(await rig.rows("messages"));
  assert.ok(!/4411|bumper|scratch|7ABC123/.test(sent), "the note, the answers and the plate are for the shop");
  await rig.check();
});

test("a coating that takes three days over a closed Sunday", async () => {
  const rig = await start(carcare());
  const lines = [LINE("paint", { options: ["coating"] })];
  const ask = (date) => ({ lines: lines, slot: { start: rig.at(date + " 08:00") }, vehicle: { make: "Honda", plate: "7ABC123" }, client: rig.someone(), agreed: true, idem: rig.idem() });
  assert.equal((await rig.ok("slots.day", { lines: lines, date: "2027-01-10" })).reason, "closed");
  const friday = await booked(rig, ask("2027-01-08"));
  assert.equal(friday.row.end_at, rig.at("2027-01-11 17:00"), "Friday, Saturday and Monday");
  assert.deepEqual([friday.quote.days, friday.quote.totalCents, friday.quote.dueNowCents], [3, 150000, 0]);
  await booked(rig, ask("2027-01-09"));
  // Both bays are full until Monday evening. The first one is free again on Tuesday.
  const error = await rig.refused("book.start", ask("2027-01-11"), "slot_taken");
  assert.equal(error.next[0].date, "2027-01-12");
  // Its own days are no obstacle when it moves by one.
  const moved = await rig.ok("manage.move", { token: friday.token, slot: { start: rig.at("2027-01-11 08:00") } });
  assert.deepEqual([moved.booking.end, moved.booking.quote.policy.cancelBy], [rig.at("2027-01-13 17:00"), rig.at("2027-01-10 08:00")]);
  rig.clock.set("2027-01-10 09:00");
  assert.equal((await rig.ok("manage.cancel", { token: friday.token })).outcome.feeCents, 5000);
  assert.deepEqual(await moneyOf(rig, friday), [["card_setup", "succeeded", 0], ["fee_late_cancel", "succeeded", 5000]]);
  await rig.check();
});

test("a massage with a form and a body map, cancelled late: half of it is charged and nothing private is sent", async () => {
  const rig = await start(spa());
  const client = rig.someone();
  const made = await booked(rig, massage(rig, { lines: [LINE("massage", { variants: { length: "90" } })], client: client, note: "Bad knee", answers: { pressure: "Firm", where: { "left-shoulder": "sore" } } }));
  assert.deepEqual(made.row.answers.where, { "left-shoulder": "sore" });
  assert.ok((await letters(rig, client))[0].text.includes("Health form"));
  await rig.ok("manage.form", { token: made.token, formId: "health", answers: { allergies: "Peanuts" }, signedName: "Pat Sample" });
  rig.clock.set("2027-01-07 11:01");
  const open = await rig.ok("manage.get", { token: made.token });
  assert.deepEqual(open.forms, [{ id: "health", name: "Health form", done: true }]);
  assert.equal(open.cancelOutcome.feeCents, 8500);
  noPrivate(open.booking);
  assert.ok(!JSON.stringify(open).includes("Peanuts"), "the link shows that the form is done, not what it says");
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.deepEqual(await moneyOf(rig, made), [["card_setup", "succeeded", 0], ["fee_late_cancel", "succeeded", 8500]]);
  assert.ok(gone.outcome.sentence.includes("$85"));
  await rig.sweep();
  const sent = JSON.stringify(rig.mail) + JSON.stringify(await rig.rows("messages")) + JSON.stringify(await rig.rows("payments")) + JSON.stringify(rig.logged);
  assert.ok(!/Peanuts|knee|shoulder|sore|Firm/.test(sent), sent);
  await rig.refused("manage.form", { token: made.token, formId: "health", answers: { allergies: "None" }, signedName: "Pat Sample" }, "not_allowed");
  await rig.check();
});

test("a regular books with the plan, moves twice and does not come: the visit is used and the agreed $12 is charged once", async () => {
  const shop = barber();
  shop.plans = [{ id: "two-cuts", name: "Two cuts a month", priceCents: 7000, interval: "month", serviceId: "cut", perPeriod: 2, perDay: 1 }];
  shop.policy = { type: "card", cancelHours: 24, lateFee: { percent: 50 }, noShow: { percent: 100 }, withCredit: { lateFee: { cents: 1200 }, noShow: { cents: 1200 } } };
  const rig = await start(shop);
  const who = await withPlan(rig, "two-cuts");
  const made = await booked(rig, cut(rig, { client: undefined, useCredit: true }), who.auth);
  assert.deepEqual([made.quote.creditCents, made.quote.dueNowCents, made.quote.dueLaterCents], [4000, 0, 0]);
  assert.equal(await creditsLeft(rig), 1);
  for (const time of ["2027-01-08 14:00", "2027-01-12 14:00"]) await rig.ok("manage.move", { token: made.token, slot: to(rig, time) });
  await rig.refused("manage.move", { token: made.token, slot: to(rig, "2027-01-13 14:00") }, "not_allowed");
  assert.equal(await creditsLeft(rig), 1, "a move uses nothing");
  const row = await rowOf(rig, made);
  assert.deepEqual([row.resource_id, row.moves, row.quote.policy.cancelBy], ["ana", 2, rig.at("2027-01-11 14:00")]);
  rig.clock.set("2027-01-12 14:20");
  await rig.sweep();
  for (let i = 0; i < 2; i += 1) await rig.call("admin.booking.noShow", { id: row.id, fee: "policy" }, rig.owner);
  await rig.sweep();
  assert.equal((await rowOf(rig, made)).status, "no_show");
  assert.equal(await creditsLeft(rig), 1, "the visit is used");
  assert.deepEqual(await moneyOf(rig, made), [["card_setup", "succeeded", 0], ["fee_no_show", "succeeded", 1200]]);
  await rig.check();
});

/* ---------- the terms as they are today ---------- */

test("once the free time to cancel is over the page says so, with the price and the card", async () => {
  const shop = barber();
  shop.policy = { type: "card", cancelHours: 24, lateFee: { cents: 2500 }, noShow: { percent: 100 } };
  const rig = await start(shop);
  const client = rig.someone();
  const made = await booked(rig, cut(rig, { client: client }));
  const cancelSays = async () => (await rig.ok("manage.get", { token: made.token })).booking.quote.policy.sentences.cancel;
  assert.equal(await cancelSays(), "Free to cancel until Wed, Jan 6 at 2:00 PM. After that a $25 late fee is charged to Visa ending 4242. If you do not come, a $40 no-show fee is charged to Visa ending 4242.");
  rig.clock.set("2027-01-06 15:00");
  const late = "The free time to cancel ended Wed, Jan 6 at 2:00 PM. Canceling now costs $25, charged to Visa ending 4242. If you do not come, a $40 no-show fee is charged to Visa ending 4242.";
  assert.equal(await cancelSays(), late);
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.equal(seen.cancelOutcome.sentence, "A $25 late fee applies and is charged to Visa ending 4242.");
  assert.equal((await rig.ok("account.me", {}, await rig.asClient(client.email))).upcoming[0].quote.policy.sentences.cancel, late);
  const agreed = (await rowOf(rig, made)).quote.policy.sentences.cancel;
  assert.match(agreed, /^Free to cancel until Wed, Jan 6 at 2:00 PM\./, "what was agreed stays as it was");
  assert.equal((await rig.ok("admin.booking.get", { id: made.row.id }, rig.owner)).booking.quote.policy.sentences.cancel, agreed);
  await rig.sweep();
  const reminder = rig.mail.find((mail) => /reminder/i.test(mail.subject + mail.text) && mail.to === client.email);
  assert.ok(!reminder || !/Free to cancel until/.test(reminder.text), reminder && reminder.text);
  rig.clock.set("2027-01-07 14:05");
  assert.equal(await cancelSays(), "The free time to cancel ended Wed, Jan 6 at 2:00 PM. If you do not come, a $40 no-show fee is charged to Visa ending 4242.");
  rig.clock.set("2027-01-07 13:00");
  const gone = await rig.ok("manage.cancel", { token: made.token });
  assert.ok(gone.outcome.sentence.includes("Visa ending 4242"));
  await rig.sweep();
  assert.ok(rig.mail.some((mail) => mail.text.includes("A $25 late fee applies and is charged to Visa ending 4242.")));
  await rig.check();
});

test("a deposit and a hold after the free time: what canceling costs comes from there", async () => {
  const rig = await start(barber());
  const made = await booked(rig, cut(rig));
  rig.clock.set("2027-01-07 09:00");
  assert.match((await rig.ok("manage.get", { token: made.token })).booking.quote.policy.sentences.cancel, /Canceling now costs \$20, kept from what you paid\./);
  const table = await start(restaurant());
  const held = await booked(table, dinner(table, { slot: { start: table.at("2027-01-07 19:00") }, partySize: 3 }));
  table.clock.set("2027-01-07 12:00");
  assert.match((await table.ok("manage.get", { token: held.token })).booking.quote.policy.sentences.cancel, /Canceling now costs \$30, taken from the hold on Visa ending 4242\./);
});

test("another card for a visit: nothing is charged now, and what the new card is for", async () => {
  const rig = await start(carcare());
  const made = await booked(rig, detail(rig));
  const seen = await rig.ok("manage.get", { token: made.token });
  if (!seen.can.card) assert.fail("this visit has a card to change: " + JSON.stringify(seen.can));
  const step = await rig.ok("manage.card", { token: made.token });
  const said = step.payment.sentences;
  assert.equal(said.now, "Nothing is charged now.");
  assert.match(said.later, /^From now on this card is used for (the rest of )?\$[\d.,]+ (after your visit|on )/);
  assert.ok(!/4242/.test(said.cancel), "the new card has no name yet");
  assert.deepEqual(step.payment.summary, [{ label: "Card saved, nothing charged now", cents: 0 }]);

  const table = await start(restaurant());
  const later = await booked(table, dinner(table));
  assert.match((await table.ok("manage.card", { token: later.token })).payment.sentences.later, /^From now on this card is used for a hold of \$40 on Wed, Jan 13 and a late fee, if one applies\.$/);
});

/* ---------- what became of the fee ---------- */

const feeOf = async (rig, made) => (await rig.ok("manage.get", { token: made.token })).booking.fee;
const feeIs = (cents, from, last4, waived) => ({ feeCents: cents, from: from || null, last4: last4 || null, waived: waived === true });

test("the customer's page can say what a late cancel or a missed visit cost, from what, and whether it was let go", async () => {
  const rig = await start(barber());
  const kept = await booked(rig, cut(rig));
  assert.equal(await feeOf(rig, kept), null, "nothing to say about a visit that is still on");
  const early = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-08 14:00"), resourceId: "ana" } }));
  assert.deepEqual((await rig.ok("manage.cancel", { token: early.token })).booking.fee, feeIs(0));
  const byShop = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-07 15:00"), resourceId: "ana" } }));
  const letGo = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-07 16:00"), resourceId: "ana" } }));
  const missed = await booked(rig, cut(rig, { slot: { start: rig.at("2027-01-07 10:00"), resourceId: "ana" } }));
  rig.clock.set("2027-01-07 11:00");
  assert.deepEqual((await rig.ok("manage.cancel", { token: kept.token })).booking.fee, feeIs(2000, "deposit", "4242"));
  await rig.ok("admin.booking.cancel", { id: byShop.row.id, by: "shop" }, rig.owner);
  assert.deepEqual(await feeOf(rig, byShop), feeIs(0));
  await rig.ok("admin.booking.cancel", { id: letGo.row.id, by: "client", fee: "none" }, rig.owner);
  assert.deepEqual(await feeOf(rig, letGo), feeIs(2000, null, null, true));
  await rig.ok("admin.booking.noShow", { id: missed.row.id, fee: "none" }, rig.owner);
  assert.deepEqual(await feeOf(rig, missed), feeIs(missed.quote.policy.noShowFeeCents, null, null, true));
  // The owner gives it back a day later.
  rig.clock.forward("24h");
  await rig.ok("admin.fee.waive", { bookingId: kept.row.id }, rig.owner);
  assert.deepEqual(await feeOf(rig, kept), feeIs(2000, null, null, true));
  await rig.check();
});

test("a fee from the hold, from the card, and one the card refused", async () => {
  const table = await start(restaurant());
  const held = await booked(table, dinner(table, { slot: { start: table.at("2027-01-07 19:00") }, partySize: 3 }));
  table.clock.set("2027-01-07 12:00");
  await table.ok("manage.cancel", { token: held.token });
  assert.deepEqual(await feeOf(table, held), feeIs(3000, "hold", "4242"));

  const rig = await start(spa());
  const made = await booked(rig, massage(rig));
  const second = await booked(rig, massage(rig, { slot: { start: rig.at("2027-01-08 14:00"), resourceId: "mia" } }));
  rig.clock.set("2027-01-08 09:00");
  await rig.ok("manage.cancel", { token: made.token });
  const fee = await feeOf(rig, made);
  assert.deepEqual([fee.from, fee.last4, fee.waived, fee.feeCents], ["card", "4242", false, made.quote.policy.lateFeeCents]);
  await rig.ok("admin.fee.waive", { bookingId: made.row.id }, rig.owner);
  assert.deepEqual(await feeOf(rig, made), feeIs(made.quote.policy.lateFeeCents, null, null, true));

  const card = await rig.store.get("cards", second.row.card_id);
  await rig.store.update("cards", card.id, { pm: await rig.gateway.saveCard((await rig.store.get("clients", card.client_id)).customer_id, "declined") });
  await rig.ok("manage.cancel", { token: second.token });
  assert.deepEqual(await feeOf(rig, second), feeIs(second.quote.policy.lateFeeCents), "refused by the bank: it is still to be paid");
  await rig.check();
});

test("a fee that a gift card paid for", async () => {
  const rig = await start(barber());
  const code = await giftCard(rig, { amountCents: 10000 });
  const made = await booked(rig, cut(rig, { giftCode: code }));
  rig.clock.set("2027-01-07 11:00");
  await rig.ok("manage.cancel", { token: made.token });
  const fee = await feeOf(rig, made);
  assert.deepEqual([fee.from, fee.last4, fee.waived], ["gift", null, false]);
  assert.equal(fee.feeCents, made.quote.policy.lateFeeCents);
  await rig.check();
});

/* ---------- everything at once ---------- */

/* The same row of numbers every time for one seed. */
function dice(seed) {
  let state = seed;
  const next = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  return { of: (list) => list[Math.floor(next() * list.length)], below: (n) => Math.floor(next() * n) };
}

/* Two things at a time, picked by the dice: booking, paying, a bad card, cancelling, moving, changing, time passing.
   Whatever happens, the books balance and nobody ever sees "server". */
async function busyWeek(shop, seed, steps, services) {
  const rig = await start(shop);
  const roll = dice(seed);
  const people = [rig.someone(), rig.someone(), rig.someone(), rig.someone()];
  const codes = shop.gift ? [await giftCard(rig, { amountCents: 5000 }), await giftCard(rig, { amountCents: 10000 })] : [];
  const open = [];   // payment steps on somebody's screen
  const tokens = [];
  const Book = globalThis.CoreOps.book;
  const slotFor = async (lines, partySize) => {
    const answer = await rig.call("slots.next", { lines: lines, partySize: partySize, count: 6 });
    return answer.ok && answer.slots.length ? roll.of(answer.slots) : null;
  };
  const row = async () => roll.of((await rig.rows("bookings")).concat([null]));
  const actions = {
    start: async () => {
      const want = roll.of(services);
      const slot = await slotFor(want.lines, want.partySize);
      if (!slot) return null;
      const args = Object.assign({ slot: { start: slot.start, resourceId: slot.resourceId }, client: roll.of(people), agreed: true, idem: rig.idem(), giftCode: codes.length && roll.below(3) === 0 ? roll.of(codes) : undefined }, want);
      if (roll.below(4) === 0) return desk(rig, Object.assign(args, { agreed: undefined }), roll.of(["none", "link", "cash", "reader"])).then((made) => { tokens.push(made.token); }, plain);
      const made = await rig.call("book.start", args);
      if (made.ok && made.payment) open.push(made.payment);
      if (made.ok) tokens.push(made.token);
      return made;
    },
    pay: async () => (open.length ? rig.pay(roll.of(open), roll.of(["ok", "ok", "ok", "declined"])).catch((err) => { if (!paidBefore(err)) throw err; }) : null),
    link: async () => {
      const waiting = (await rig.rows("payments", { status: "open" })).find((one) => one.token_hash);
      if (!waiting) return null;
      const token = (await globalThis.CoreOps.token(rig.ctx(), "pay", waiting)).token;
      const step = await rig.call("pay.link.start", { token: token });
      if (step.ok && step.payment) open.push(step.payment);
      return step;
    },
    cancel: async () => (tokens.length ? rig.call("manage.cancel", { token: roll.of(tokens) }) : null),
    move: async () => {
      const one = await row();
      const slot = one && (await slotFor(one.lines, one.party_size));
      if (!slot) return null;
      const at = { start: slot.start, resourceId: slot.resourceId };
      if (roll.below(2)) return Book.move(rig.ctx(rig.staff), one, at, { by: "shop" }).catch(plain);
      return tokens.length ? rig.call("manage.move", { token: roll.of(tokens), slot: at }) : null;
    },
    change: async () => {
      const one = await row();
      const want = roll.of(services);
      return one ? Book.change(rig.ctx(rig.staff), one, { lines: want.lines, partySize: want.partySize }).catch(plain) : null;
    },
    shopCancel: async () => {
      const one = await row();
      return one ? Book.cancel(rig.ctx(rig.owner), one, { by: roll.of(["shop", "client"]), fee: "policy" }).catch(plain) : null;
    },
    card: async () => {
      const answer = tokens.length ? await rig.call("manage.card", { token: roll.of(tokens) }) : null;
      if (answer && answer.ok) open.push(answer.payment);
      return answer;
    },
    time: async () => { rig.clock.forward(roll.of(["1m", "11m", "3h", "9h"])); },
    sweep: async () => rig.sweep()
  };
  // Somebody presses pay for what is paid or closed: the demo gateway and the Stripe stand-in each say it their way.
  const paidBefore = (err) => err.code === "gateway" || /can not pay an intent that is/.test(err.message);
  const plain = (err) => { if (!err || !(err.coreStop || err.code === "gateway")) throw err; };
  const names = Object.keys(actions).concat(["start", "start", "start", "pay", "pay", "pay"]);
  for (let step = 0; step < steps; step += 1) {
    const two = [roll.of(names), roll.of(names)];
    const answers = await Promise.all(two.map((name) => actions[name]()));
    answers.forEach((answer, i) => assert.ok(!answer || answer.ok !== false || answer.error.code !== "server", two[i] + ": " + JSON.stringify(answer && answer.error) + JSON.stringify(rig.logged.slice(-1))));
  }
  rig.clock.forward("1d");
  await rig.sweep();
  await rig.sweep();
  await rig.check();
  await checkValue(rig);
  return rig;
}

/* A gift card paid for exactly what the live bookings and the kept fees say, and nobody was charged more than their visit costs. */
async function checkValue(rig) {
  const moves = await rig.rows("voucher_moves");
  for (const booking of await rig.rows("bookings")) {
    const used = -moves.filter((move) => move.booking_id === booking.id).reduce((sum, move) => sum + move.delta_cents, 0) || 0;
    const name = booking.ref + " (" + booking.status + ")";
    if (["confirmed", "pending"].includes(booking.status)) assert.equal(used, booking.quote.giftCents, name + ": gift money");
    if (booking.status === "expired") assert.equal(used, 0, name + ": gift money");
    const payments = await rig.rows("payments", { booking_id: booking.id });
    const kept = payments.reduce((sum, one) => sum + one.captured_cents - one.refunded_cents, 0);
    if (booking.status === "expired") assert.equal(kept, 0, name + ": money kept");
    if (booking.status === "cancelled") {
      const outcome = booking.quote.outcome;
      const fee = outcome.feeCents - outcome.fromGiftCents;
      assert.ok(kept <= fee, name + ": kept " + kept + " for a fee of " + fee + " " + JSON.stringify(outcome));
      assert.equal(used, outcome.fromGiftCents, name + ": gift money after cancelling");
    }
  }
}

test("a busy week at the barbershop, the restaurant and the spa: the books balance", async () => {
  const cuts = [{ lines: [LINE("cut")] }, { lines: [LINE("cut", { options: ["beard"] })] }, { lines: [LINE("shave")] }, { lines: [LINE("kids")] }, { lines: [LINE("fade")] }];
  const tables = [{ lines: [LINE("dinner")], partySize: 2 }, { lines: [LINE("dinner")], partySize: 4 }, { lines: [LINE("dinner")], partySize: 7 }, { lines: [LINE("catering", { qty: 20 })], address: HOME }];
  const heat = [{ lines: [LINE("session")] }, { lines: [LINE("session", { qty: 3 })] }, { lines: [LINE("massage", { variants: { length: "60" } })], answers: { pressure: "Firm" } }];
  for (const seed of [1, 2]) {
    await busyWeek(barber(), seed, 60, cuts);
    await busyWeek(restaurant(), seed + 10, 60, tables);
    await busyWeek(spa(), seed + 20, 60, heat);
  }
});
