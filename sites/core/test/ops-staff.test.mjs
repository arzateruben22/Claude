/* The front desk (ops-staff.js) with everything it stands on: the real engine, bookings,
   payments, gift cards, the device store and the demo gateway.

   Run: node --test sites/core/test/ops-staff.test.mjs

   Amounts are worked out by hand in the comments, never taken from the code. Every
   scenario ends with rig.check(), which compares our rows with the gateway's. */

import test from "node:test";
import assert from "node:assert/strict";
import { start } from "./harness.mjs";
import { start as startPg } from "../server/test/harness-pg.mjs";
import { barber, carcare, restaurant, spa } from "./shops.mjs";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/* ---------- making things happen ---------- */

const cut = (options) => [{ id: "cut", qty: 1, options: options || [] }];
const line = (id, more) => [Object.assign({ id, qty: 1 }, more)];

/* A customer books on the site and completes the payment step. */
async function online(rig, lines, at, more) {
  const settings = Object.assign({ client: rig.someone() }, more);
  const args = Object.assign({ lines, slot: { start: rig.at(at), resourceId: settings.resourceId }, client: settings.client, agreed: true, idem: rig.idem() }, settings.args);
  if (!settings.resourceId) delete args.slot.resourceId;
  const made = await rig.ok("book.start", args);
  if (made.payment) await rig.pay(made.payment);
  const row = (await rig.rows("bookings", { ref: made.booking.ref }))[0];
  assert.equal(row.status, "confirmed");
  return row;
}

/* The desk books for someone on the phone or in front of them. */
function byDesk(rig, lines, at, more, who) {
  const args = Object.assign({ lines, slot: { start: rig.at(at), resourceId: "ana" }, client: rig.someone(), pay: "none", idem: rig.idem() }, more);
  return rig.ok("admin.booking.new", args, who || rig.staff);
}

const status = (rig, id, to, who) => rig.ok("admin.booking.status", { id, status: to }, who || rig.staff);
const checkout = (rig, id) => rig.ok("admin.checkout.get", { bookingId: id }, rig.staff);
const pay = (rig, id, method, more, who) => rig.ok("admin.checkout.pay", Object.assign({ bookingId: id, method, idem: rig.idem() }, more), who || rig.staff);
const payRefused = (rig, id, method, more, code, who) => rig.refused("admin.checkout.pay", Object.assign({ bookingId: id, method, idem: rig.idem() }, more), code, who || rig.staff);
const booking = (rig, id) => rig.store.get("bookings", id);
const keys = (value) => Object.keys(value).sort();
const list = (text) => text.split(" ").sort();

/* Puts another made-up card in place of the one on the booking: "declined" or "needsBank". */
async function swapCard(rig, id, which) {
  const row = await booking(rig, id);
  const client = await rig.store.get("clients", row.client_id);
  const pm = await rig.gateway.saveCard(client.customer_id, which);
  await rig.store.update("cards", row.card_id, { pm });
}

async function giftCard(rig, cents) {
  await rig.ok("admin.voucher.issue", { amountCents: cents, to: { name: "Gift Person", email: "gift@example.com" }, pay: "cash", idem: rig.idem() }, rig.owner);
  const voucher = (await rig.rows("vouchers", { kind: "gift" })).sort((a, b) => b.created_at - a.created_at)[0];
  return globalThis.CoreOps.voucherCode(rig.ctx(rig.owner), voucher);
}

const alertsOf = (day, kind) => day.alerts.filter((entry) => entry.kind === kind);

/* ---------- signing in ---------- */

test("the PIN opens a demo, makes the owner once, and works nowhere else", async () => {
  const rig = await start(barber(), { demo: true });
  await rig.store.update("staff", rig.owner.staff.id, { active: false });
  const wrong = await rig.refused("staff.pin", { pin: "0000" }, "code_invalid");
  assert.equal(wrong.field, "pin");
  const first = await rig.ok("staff.pin", { pin: "2468" });
  assert.deepEqual(keys(first), list("ok session staff"));
  assert.deepEqual(keys(first.session), list("expiresAt token"));
  assert.equal(first.staff.role, "owner");
  const again = await rig.ok("staff.pin", { pin: "2468" });
  assert.equal(again.staff.id, first.staff.id);
  const auth = await globalThis.CoreOps.whoIs(rig.ctx(), first.session.token);
  assert.equal(auth.kind, "staff");
  assert.equal((await rig.ok("staff.me", {}, auth)).role, "owner");

  const live = await start(barber());
  await live.refused("staff.pin", { pin: "2468" }, "not_allowed");
  await rig.check();
});

test("ten wrong PINs and that is it for a while", async () => {
  const rig = await start(barber(), { demo: true });
  for (let n = 0; n < 10; n += 1) await rig.refused("staff.pin", { pin: "1111" }, "code_invalid");
  await rig.refused("staff.pin", { pin: "2468" }, "rate_limited");
  await rig.check();
});

const codeIn = (rig) => /\b(\d{6})\b/.exec(rig.mail[rig.mail.length - 1].text)[1];

test("a staff code comes by email, works once, for 10 minutes", async () => {
  const rig = await start(barber());
  const email = rig.staff.staff.email;
  const known = await rig.ok("staff.link", { email: email.toUpperCase() });
  await rig.sweep();
  assert.equal(rig.mail.length, 1);
  assert.equal(rig.mail[0].to, email);
  const code = codeIn(rig);
  const opened = await rig.ok("staff.open", { email, code });
  assert.deepEqual(keys(opened), list("ok session staff"));
  assert.equal(opened.staff.id, rig.staff.staff.id);
  assert.equal(opened.session.expiresAt, rig.clock.now() + 12 * HOUR);
  await rig.refused("staff.open", { email, code }, "code_invalid");

  const unknown = await rig.ok("staff.link", { email: "nobody@example.com" });
  assert.deepEqual(unknown, known, "the same answer for an address we do not know");
  await rig.sweep();
  assert.equal(rig.mail.length, 1);
  assert.equal((await rig.rows("sessions", { kind: "staff_code" })).length, 1);

  rig.clock.forward("2m");
  await rig.ok("staff.link", { email });
  await rig.sweep();
  const late = codeIn(rig);
  rig.clock.forward("10m");
  await rig.refused("staff.open", { email, code: late }, "code_invalid");
  await rig.check();
});

test("five wrong codes and the right one does not work either; only the newest code does", async () => {
  const rig = await start(barber());
  const email = rig.staff.staff.email;
  await rig.ok("staff.link", { email });
  await rig.sweep();
  const code = codeIn(rig);
  const wrong = code === "123456" ? "654321" : "123456";
  for (let n = 0; n < 5; n += 1) await rig.refused("staff.open", { email, code: wrong }, "code_invalid");
  await rig.refused("staff.open", { email, code }, "code_invalid");

  rig.clock.forward("2m");
  await rig.ok("staff.link", { email });
  await rig.sweep();
  const second = codeIn(rig);
  rig.clock.forward("2m");
  await rig.ok("staff.link", { email });
  await rig.sweep();
  const third = codeIn(rig);
  if (second !== third) await rig.refused("staff.open", { email, code: second }, "code_invalid");
  const kept = await rig.ok("staff.open", { email, code: third, keep: true });
  assert.equal(kept.session.expiresAt, rig.clock.now() + 14 * DAY);
  await rig.check();
});

test("someone switched off gets no code and no session", async () => {
  const rig = await start(barber());
  await rig.store.update("staff", rig.staff.staff.id, { active: false });
  assert.deepEqual(await rig.ok("staff.link", { email: rig.staff.staff.email }), { ok: true, sent: true });
  await rig.sweep();
  assert.equal(rig.mail.length, 0);
  await rig.check();
});

test("staff.me says what each role may do, staff.out ends one device or all of them", async () => {
  const rig = await start(barber());
  const owner = await rig.ok("staff.me", {}, rig.owner);
  const staff = await rig.ok("staff.me", {}, rig.staff);
  assert.deepEqual(keys(owner), list("ok staff role can"));
  assert.deepEqual([staff.role, staff.can.desk, staff.can.waiveFee, staff.can.bigExtra, staff.can.refund], ["staff", true, false, false, false]);
  assert.ok(Object.values(owner.can).every(Boolean));

  const Ops = globalThis.CoreOps;
  const signIn = () => rig.store.tx((tx) => Ops.signIn(rig.ctx(), tx, "staff", rig.staff.staff.id));
  const [one, two, three] = [await signIn(), await signIn(), await signIn()];
  await rig.ok("staff.out", {}, await Ops.whoIs(rig.ctx(), one.token));
  assert.equal((await Ops.whoIs(rig.ctx(), one.token)).kind, "public");
  assert.equal((await Ops.whoIs(rig.ctx(), two.token)).kind, "staff");
  await rig.ok("staff.out", { everywhere: true }, await Ops.whoIs(rig.ctx(), two.token));
  assert.equal((await Ops.whoIs(rig.ctx(), three.token)).kind, "public");
  await rig.check();
});

test("nobody but staff gets in, and a station may do nothing here", async () => {
  const rig = await start(barber());
  const row = await online(rig, cut(), "2027-01-06 11:00", { resourceId: "ana", client: { name: "Cleo Client", email: "cleo@example.com" } });
  const client = await rig.asClient("cleo@example.com");
  const station = await rig.asStaff("station", "Tablet");
  const mine = globalThis.CoreOps.list().filter((op) => /^admin\.(today|calendar|booking|block|day|checkout|waits|wait)\b/.test(op.name));
  assert.equal(mine.length, 23);
  for (const op of mine) {
    assert.ok(["staff", "owner"].includes(op.who), op.name);
    for (const auth of [rig.visitor, client]) {
      const answer = await rig.call(op.name, { id: row.id, bookingId: row.id }, auth);
      assert.equal(answer.ok, false);
      assert.equal(answer.error.code, "sign_in", op.name);
    }
  }
  for (const op of mine) await rig.refused(op.name, { id: row.id, bookingId: row.id }, "not_allowed", station);
  assert.equal((await rig.ok("staff.me", {}, station)).can.desk, false);
  await rig.check();
});

/* ---------- a full day at the barbershop ---------- */

test("a full day at the barbershop, and the totals worked out by hand", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  // Booked on Sunday, each with half paid ahead.
  const fade = await online(rig, line("fade", { options: [] }), "2027-01-05 10:00", { resourceId: "ana" });       // $50 with Ana, $25 paid
  const late = await online(rig, cut(), "2027-01-05 12:00", { resourceId: "ana" });                                // $40, $20 paid
  const missed = await online(rig, cut(), "2027-01-05 13:00", { resourceId: "ana" });                              // $40, $20 paid
  await giftCard(rig, 2500).then((card) => { rig.card = card.code; });

  rig.clock.set("2027-01-05 09:45");
  await rig.sweep();
  const phone = (await byDesk(rig, cut(), "2027-01-05 11:00", { source: "phone" })).booking;                       // $40, nothing paid

  let day = await rig.ok("admin.today", {}, rig.owner);
  assert.equal(day.date, "2027-01-05");
  assert.deepEqual(day.bookings.map((row) => row.id), [fade.id, phone.id, late.id, missed.id]);
  assert.equal(day.next.id, fade.id);
  assert.deepEqual(day.bookings.map((row) => row.dueCents), [2500, 4000, 2000, 2000]);

  // 10:00. The fade buys pomade for $12 at the chair: $62, $25 paid, $37 due. Tip $10 on the saved card.
  await status(rig, fade.id, "arrived");
  rig.clock.set("2027-01-05 10:50");
  await rig.ok("admin.checkout.extra", { bookingId: fade.id, name: "Pomade", cents: 1200, idem: rig.idem() }, rig.staff);
  assert.equal((await checkout(rig, fade.id)).dueCents, 3700);
  const card = await pay(rig, fade.id, "saved_card", { tipCents: 1000, expectCents: 4700 });
  assert.equal(card.status, "paid");
  assert.equal(card.payment.capturedCents, 4700);
  assert.equal(card.checkout.dueCents, 0);
  await status(rig, fade.id, "done");

  // 11:00. The phone booking pays $25 from a gift card and $15 in cash, and leaves $5.
  rig.clock.set("2027-01-05 11:00");
  await status(rig, phone.id, "arrived");
  const gift = await pay(rig, phone.id, "gift", { code: rig.card });
  assert.equal(gift.payment.capturedCents, 2500);
  assert.equal(gift.checkout.dueCents, 1500);
  const cash = await pay(rig, phone.id, "cash", { tipCents: 500 });
  assert.equal(cash.payment.capturedCents, 2000);
  assert.equal(cash.checkout.dueCents, 0);
  await status(rig, phone.id, "done");

  // 12:00. Late by a quarter of an hour, then pays the other $20 in cash.
  rig.clock.set("2027-01-05 12:15");
  day = await rig.ok("admin.today", {}, rig.staff);
  assert.equal(day.totals, null, "the totals are for the owner");
  assert.equal(day.next.id, late.id);
  assert.equal(day.next.lateMinutes, 15);
  assert.equal(day.bookings.find((row) => row.id === late.id).lateMinutes, 15);
  await status(rig, late.id, "arrived");
  rig.clock.forward("20m");
  assert.equal((await rig.ok("admin.today", {}, rig.staff)).bookings.find((row) => row.id === late.id).waitMinutes, 20);
  await pay(rig, late.id, "cash", {});
  await status(rig, late.id, "done");

  // 13:00. Nobody comes. The deposit of $20 is kept.
  rig.clock.set("2027-01-05 13:30");
  const gone = await rig.ok("admin.booking.noShow", { id: missed.id }, rig.staff);
  assert.equal(gone.booking.status, "no_show");
  assert.equal(gone.outcome.feeCents, 2000);
  assert.equal(gone.money.keptCents, 2000);
  assert.deepEqual([gone.money.chargedCents, gone.money.refundedCents], [0, 0]);
  assert.match(gone.money.text, /Kept \$20/);

  // 14:00. A walk-in for a kids cut, $30 in cash and $3 on top.
  rig.clock.set("2027-01-05 14:00");
  const walkIn = (await byDesk(rig, line("kids"), "2027-01-05 14:00", { source: "walk_in", client: { name: "Kid Walker" } })).booking;
  await status(rig, walkIn.id, "arrived");
  await pay(rig, walkIn.id, "cash", { tipCents: 300 });
  await status(rig, walkIn.id, "done");

  day = await rig.ok("admin.today", {}, rig.owner);
  // Expected: 62 + 40 + 40 + 30 = 172. The no-show is not expected any more.
  // Taken today: 37 on the card, 15 + 20 + 30 in cash = 102. The deposits came in on Sunday, the gift card was sold then.
  // Tips: 10 + 5 + 3 = 18.
  assert.deepEqual(day.totals, { expectedCents: 17200, takenCents: 10200, tipsCents: 1800, refundedCents: 0 });
  assert.equal(day.next, null);
  assert.deepEqual(day.alerts, []);
  // Sunday: three deposits (25 + 20 + 20) and $25 for the gift card.
  assert.deepEqual((await rig.ok("admin.today", { date: "2027-01-03" }, rig.owner)).totals, { expectedCents: 0, takenCents: 9000, tipsCents: 0, refundedCents: 0 });
  await rig.check();
});

/* ---------- today: every field and every alert ---------- */

const DAY_ROW = "id ref status mode start end resourceId resourceName clientId name phone services lines people partySize vehicle address zone note totalCents paidCents heldCents dueCents missingForms visits first notes tags arrivedAt waitMinutes lateMinutes source sample";

test("today: the exact fields, forms, allergies, pinned notes, first visit or how many", async () => {
  const rig = await start(spa(), { at: "2027-01-04 09:00" });
  const anne = { name: "Anne Again", email: "anne@example.com" };
  const first = await online(rig, line("massage", { variants: { length: "60" } }), "2027-01-04 12:00", { client: anne, resourceId: "mia", args: { answers: { pressure: "Firm" } } });
  let day = await rig.ok("admin.today", {}, rig.staff);
  assert.deepEqual(keys(day), list("ok date next bookings orders alerts totals"));
  assert.deepEqual(keys(day.bookings[0]), list(DAY_ROW));
  assert.deepEqual(keys(day.next), list("id start name services resourceId resourceName lateMinutes"));
  assert.deepEqual([day.bookings[0].first, day.bookings[0].visits, day.bookings[0].name], [true, 0, "Anne Again"]);
  assert.deepEqual(day.bookings[0].missingForms, [{ id: "health", name: "Health form" }]);
  assert.equal(alertsOf(day, "form_missing")[0].bookingId, first.id);
  assert.deepEqual(keys(day.alerts[0]), list("kind text bookingId orderId paymentId at"));

  const token = await globalThis.CoreOps.token(rig.ctx(), "manage", first);
  await rig.ok("manage.form", { token: token.token, formId: "health", answers: { allergies: "Peanut oil" }, signedName: "Anne Again" });
  await rig.store.insert("client_notes", { client_id: first.client_id, body: "Use the quiet room", pinned: true });
  await rig.store.insert("client_notes", { client_id: first.client_id, body: "Not pinned", pinned: false });
  await rig.store.update("clients", first.client_id, { prefs: { quiet: true }, summary: "Runner" });
  rig.clock.set("2027-01-04 12:00");
  await status(rig, first.id, "done");
  const second = await online(rig, line("massage", { variants: { length: "60" } }), "2027-01-04 16:00", { client: anne, resourceId: "mia", args: { answers: { pressure: "Light" } } });
  day = await rig.ok("admin.today", {}, rig.staff);
  const row = day.bookings.find((entry) => entry.id === second.id);
  assert.deepEqual([row.first, row.visits], [false, 1]);
  assert.deepEqual(row.notes, [
    { kind: "allergies", text: "Peanut oil" }, { kind: "pinned", text: "Use the quiet room" },
    { kind: "summary", text: "Runner" }, { kind: "preference", text: "I would rather not talk" }
  ]);
  assert.equal(row.missingForms.length, 1, "each visit has its own form");
  await rig.check();
});

test("today: a day that runs past midnight belongs to the evening before", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 23:30" });
  const seated = (await byDesk(rig, line("dinner"), "2027-01-09 12:00", { partySize: 2, slot: { start: rig.at("2027-01-09 20:00"), resourceId: "t1" } })).booking;
  rig.clock.set("2027-01-10 01:15");
  const day = await rig.ok("admin.today", {}, rig.staff);
  assert.equal(day.date, "2027-01-09");
  assert.deepEqual(day.bookings.map((row) => row.id), [seated.id]);
  assert.deepEqual((await rig.ok("admin.today", { date: "2027-01-10" }, rig.staff)).bookings, []);
  await rig.check();
});

test("alerts: a failed charge, money still due, a dispute, a hold that ends soon, low stock, mail that does not go out", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana" });
  await swapCard(rig, row.id, "declined");
  rig.clock.set("2027-01-05 10:30");
  await status(rig, row.id, "arrived");
  const tried = await pay(rig, row.id, "saved_card", {});
  assert.equal(tried.status, "link_sent");
  await status(rig, row.id, "done");
  let day = await rig.ok("admin.today", {}, rig.staff);
  assert.equal(alertsOf(day, "charge_failed").length, 1);
  assert.match(alertsOf(day, "charge_failed")[0].text, /\$20.*did not go through\. The card was declined/);
  assert.equal(alertsOf(day, "balance_due")[0].bookingId, row.id);
  assert.match(alertsOf(day, "balance_due")[0].text, /still owes \$20/);
  await pay(rig, row.id, "cash", {});
  day = await rig.ok("admin.today", {}, rig.staff);
  assert.deepEqual(day.alerts, [], "paid another way, so there is nothing to look at");

  const deposit = (await rig.rows("payments", { booking_id: row.id, kind: "deposit" }))[0];
  await rig.gateway.dispute(deposit.intent_id);
  await rig.call("sys.event", { id: "evt_test_1", type: "charge.dispute.created", intentId: deposit.intent_id }, rig.system);
  day = await rig.ok("admin.today", {}, rig.staff);
  assert.equal(alertsOf(day, "dispute")[0].paymentId, deposit.id);

  rig.mailFails = "the mail service said no";
  await byDesk(rig, cut(), "2027-01-06 10:00");
  for (let n = 0; n < 6; n += 1) { await rig.sweep(); rig.clock.forward("2h"); }
  day = await rig.ok("admin.today", {}, rig.staff);
  assert.ok(alertsOf(day, "message_failed").length + alertsOf(day, "message_held").length >= 1);
  await rig.check();

  const kitchen = await start(restaurant(), { at: "2027-01-08 12:00" });
  await kitchen.store.insert("stock", { id: "concha", left: 3 });
  await kitchen.store.insert("stock", { id: "rolls", left: 4 });
  const held = await online(kitchen, line("dinner"), "2027-01-08 18:00", { args: { partySize: 2 } });
  day = await kitchen.ok("admin.today", {}, kitchen.staff);
  assert.deepEqual(alertsOf(day, "stock_low").map((entry) => entry.text), ["Concha: 3 left."]);
  assert.equal(day.bookings[0].heldCents, 4000);
  assert.equal(alertsOf(day, "hold_lapsing").length, 0);
  const hold = (await kitchen.rows("payments", { booking_id: held.id }))[0];
  kitchen.clock.set(hold.lapses_at - 23 * HOUR);
  day = await kitchen.ok("admin.today", {}, kitchen.staff);
  assert.equal(alertsOf(day, "hold_lapsing")[0].paymentId, hold.id);
  assert.match(alertsOf(day, "hold_lapsing")[0].text, /\$40 hold/);
  await kitchen.check();
});

test("orders of the day are there for shops with items", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
  await rig.store.insert("stock", { id: "concha", left: 12 });
  const made = await rig.ok("order.start", { lines: [{ id: "concha", qty: 2 }], pickup: "asap", client: rig.someone(), idem: rig.idem() });
  await rig.pay(made.payment);
  const day = await rig.ok("admin.today", {}, rig.owner);
  assert.equal(day.orders.length, 1);
  assert.deepEqual(keys(day.orders[0]), list("id number status pickupAt readyAt asap name lines note totalCents paidCents dueCents sample"));
  assert.equal(day.orders[0].dueCents, 0);
  // Two conchas at $3.50 with 7.75% tax: 700 + 54 = 754.
  assert.deepEqual(day.totals, { expectedCents: 754, takenCents: 754, tipsCents: 0, refundedCents: 0 });
  await rig.check();
});

/* ---------- the waiting list ---------- */

test("the waiting list: who, for what, and what is free now; taking someone off", async () => {
  const rig = await start(barber(), { at: "2027-01-04 09:00" });
  const off = await rig.ok("admin.block.add", { resourceId: "ana", start: rig.at("2027-01-05 10:00"), end: rig.at("2027-01-05 19:00") }, rig.staff);
  await rig.ok("wait.join", { lines: line("shave"), date: "2027-01-05", client: { name: "Wanda Wait", email: "wanda@example.com" }, idem: rig.idem() });
  let waits = await rig.ok("admin.waits", { date: "2027-01-05" }, rig.staff);
  assert.equal(waits.waits.length, 1);
  assert.deepEqual([waits.waits[0].name, waits.waits[0].services, waits.waits[0].slots], ["Wanda Wait", "Hot towel shave", []]);
  await rig.ok("admin.block.remove", { id: off.block.id }, rig.staff);
  waits = await rig.ok("admin.waits", {}, rig.staff);
  assert.equal(waits.waits[0].slots.length, 3);
  assert.deepEqual(keys(waits.waits[0].slots[0]), list("start end resourceId label"));
  assert.equal(waits.waits[0].slots[0].start, rig.at("2027-01-05 10:00"));
  const day = await rig.ok("admin.today", { date: "2027-01-05" }, rig.staff);
  assert.match(alertsOf(day, "wait")[0].text, /Wanda Wait is waiting for Hot towel shave/);
  const id = waits.waits[0].id;
  assert.deepEqual(await rig.ok("admin.wait.remove", { id }, rig.staff), { ok: true, id });
  await rig.ok("admin.wait.remove", { id }, rig.staff);
  assert.deepEqual((await rig.ok("admin.waits", {}, rig.staff)).waits, []);
  assert.equal((await rig.rows("waits"))[0].status, "gone");
  await rig.refused("admin.wait.remove", { id: "wt_nobody" }, "not_found", rig.staff);
  await rig.check();
});

test("the waiting list of a day has those who wait over several days as well", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  // Ana does the shaves. She is away for two weeks, but for one hour on the 13th.
  const away = (from, to) => rig.ok("admin.block.add", { resourceId: "ana", start: rig.at(from), end: rig.at(to) }, rig.staff);
  const first = await away("2027-01-06 00:00", "2027-01-13 12:00");
  await away("2027-01-13 13:00", "2027-01-21 00:00");
  const wait = (name, more) => rig.ok("wait.join", Object.assign({ lines: line("shave"), client: { name, email: name.toLowerCase() + "@example.com" }, idem: rig.idem() }, more));
  await wait("Early", { date: "2027-01-07" });
  await rig.store.update("reservations", first.block.id, { active: false });
  await rig.store.reserve([{ resource_id: "ana", start_at: rig.at("2027-01-06 00:00"), end_at: rig.at("2027-01-13 13:00"), units: 1, capacity: 1, kind: "block" }]);
  rig.clock.forward("1m");
  await wait("Long", { date: "2027-01-07", until: "2027-01-20" });
  rig.clock.forward("1m");
  await wait("Twelfth", { date: "2027-01-12" });
  const on = async (date) => (await rig.ok("admin.waits", { date }, rig.staff)).waits;
  const names = async (date) => (await on(date)).map((row) => row.name);
  assert.deepEqual(await names("2027-01-12"), ["Long", "Twelfth"]);
  const long = (await on("2027-01-12"))[0];
  assert.deepEqual([long.date, long.until, long.slots], ["2027-01-07", "2027-01-20", []]);
  assert.equal((await on("2027-01-12"))[1].until, null);
  assert.deepEqual([await names("2027-01-06"), await names("2027-01-07"), await names("2027-01-20"), await names("2027-01-21")], [[], ["Early", "Long"], ["Long"], []]);
  assert.deepEqual((await rig.ok("admin.waits", {}, rig.staff)).waits.map((row) => row.name), ["Early", "Long", "Twelfth"]);

  // An hour opens on the 13th: it shows on that day, and in the whole list, not on the day before.
  const block = (await rig.rows("reservations", { kind: "block", active: true })).find((row) => row.start_at === rig.at("2027-01-06 00:00"));
  await rig.store.update("reservations", block.id, { active: false });
  await rig.store.reserve([{ resource_id: "ana", start_at: rig.at("2027-01-06 00:00"), end_at: rig.at("2027-01-13 12:00"), units: 1, capacity: 1, kind: "block" }]);
  const opening = rig.at("2027-01-13 12:00");
  assert.deepEqual([(await on("2027-01-13"))[0].slots[0].start, (await on("2027-01-12"))[0].slots], [opening, []]);
  const all = (await rig.ok("admin.waits", {}, rig.staff)).waits.find((row) => row.name === "Long");
  assert.deepEqual([all.slots[0].start, all.slots.length], [opening, 3]);
  assert.match(alertsOf(await rig.ok("admin.today", { date: "2027-01-13" }, rig.staff), "wait")[0].text, /^Long is waiting for Hot towel shave\. 12:00 PM is free\.$/);
  // Before the sweep has been by, someone whose first day is over is still on the list.
  rig.clock.set("2027-01-09 12:00");
  assert.deepEqual((await rig.ok("admin.waits", {}, rig.staff)).waits.map((row) => row.name), ["Long", "Twelfth"]);
  await rig.sweep();
  assert.deepEqual(await names("2027-01-13"), ["Long"]);
  await rig.check();
});

/* ---------- the calendar and time off ---------- */

test("people: one number for how many are coming, at a table, in a session, for a catering day and in the chair", async () => {
  const seen = async (rig, id, date) => {
    const day = (await rig.ok("admin.today", { date }, rig.staff)).bookings.find((row) => row.id === id);
    const small = (await rig.ok("admin.calendar", { from: date, to: date }, rig.staff)).bookings.find((row) => row.id === id);
    assert.equal(day.people, small.people);
    return day.people;
  };
  const heat = await start(spa(), { at: "2027-01-05 09:00" });
  const both = await online(heat, line("session", { qty: 2 }), "2027-01-06 10:00");
  assert.equal(await seen(heat, both.id, "2027-01-06"), 2);
  const alone = await online(heat, line("session"), "2027-01-06 11:30");
  assert.equal(await seen(heat, alone.id, "2027-01-06"), 1);
  const chair = await start(barber(), { at: "2027-01-05 09:00" });
  const cutOne = await online(chair, cut(), "2027-01-06 10:00", { resourceId: "ana" });
  assert.equal(await seen(chair, cutOne.id, "2027-01-06"), 1);
  const kitchen = await start(restaurant(), { at: "2027-01-05 09:00" });
  const table = await online(kitchen, line("dinner"), "2027-01-08 18:00", { args: { partySize: 3 } });
  assert.equal(await seen(kitchen, table.id, "2027-01-08"), 3);
  const party = await online(kitchen, line("catering", { qty: 25, options: ["chafing"] }), "2027-01-16 00:00", { args: { address: { line1: "1 Side Road", city: "Anaheim", postal: "92805" } } });
  assert.equal(await seen(kitchen, party.id, "2027-01-16"), 25);
  // Trays to pick up are not guests.
  const shop = restaurant();
  Object.assign(shop.services.find((one) => one.id === "catering").qty, { label: "trays" });
  const counter = await start(shop, { at: "2027-01-05 09:00" });
  const trays = await online(counter, line("catering", { qty: 25, options: ["chafing"] }), "2027-01-16 00:00", { args: { address: { line1: "1 Side Road", city: "Anaheim", postal: "92805" } } });
  assert.equal(await seen(counter, trays.id, "2027-01-16"), 1);
});

test("the calendar over the week the clocks change", async () => {
  // In Los Angeles the clocks go forward on Sunday, March 14, 2027.
  const rig = await start(barber(), { at: "2027-03-08 09:00" });
  const before = (await byDesk(rig, cut(), "2027-03-13 10:00")).booking;
  const after = (await byDesk(rig, cut(), "2027-03-16 10:00")).booking;
  const calendar = await rig.ok("admin.calendar", { from: "2027-03-09", to: "2027-03-17" }, rig.staff);
  assert.deepEqual(keys(calendar), list("ok from to resources bookings blocks"));
  assert.deepEqual(keys(calendar.resources[0]), list("id kind name color capacity days"));
  assert.deepEqual(keys(calendar.bookings[0]), list("id ref status start end resourceId name services people partySize sample"));
  assert.deepEqual(calendar.bookings.map((row) => row.id), [before.id, after.id]);
  const ana = calendar.resources.find((row) => row.id === "ana");
  assert.equal(ana.days.length, 9);
  const open = (date) => ana.days.find((day) => day.date === date).open;
  assert.deepEqual(open("2027-03-14"), []);
  // 10:00 is 18:00 UTC in winter and 17:00 UTC in summer.
  assert.equal(open("2027-03-12")[0].start, Date.UTC(2027, 2, 12, 18));
  assert.equal(open("2027-03-16")[0].start, Date.UTC(2027, 2, 16, 17));
  assert.equal(open("2027-03-16")[0].end - open("2027-03-16")[0].start, 9 * HOUR);
  const ben = calendar.resources.find((row) => row.id === "ben");
  assert.deepEqual(ben.days.find((day) => day.date === "2027-03-09").open, [], "Ben is off on Tuesdays");
  const only = await rig.ok("admin.calendar", { from: "2027-03-09", to: "2027-03-17", resourceId: "ben" }, rig.staff);
  assert.deepEqual([only.resources.length, only.bookings.length], [1, 0]);
  await rig.ok("admin.calendar", { from: "2027-03-01", to: "2027-04-11" }, rig.staff);                              // 42 days
  await rig.refused("admin.calendar", { from: "2027-03-01", to: "2027-04-12" }, "bad_request", rig.staff);          // 43
  await rig.refused("admin.calendar", { from: "2027-03-02", to: "2027-03-01" }, "bad_request", rig.staff);
  await rig.refused("admin.calendar", { from: "2027-03-02", to: "2027-03-03", resourceId: "nobody" }, "not_found", rig.staff);
  await rig.check();
});

test("time off: a whole day, bookings in the way are named, removing frees the time", async () => {
  const rig = await start(barber(), { at: "2027-01-04 09:00" });
  const row = (await byDesk(rig, cut(), "2027-01-06 11:00")).booking;
  const wednesday = { resourceId: "ana", start: rig.at("2027-01-06"), end: rig.at("2027-01-07") };
  const refused = await rig.refused("admin.block.add", wednesday, "conflict", rig.staff);
  assert.deepEqual(refused.bookings.map((entry) => entry.id), [row.id]);
  assert.match(refused.message, /Ana has 1 booking then/);

  const thursday = { resourceId: "ana", start: rig.at("2027-01-07"), end: rig.at("2027-01-08"), note: "Dentist" };
  const off = await rig.ok("admin.block.add", thursday, rig.staff);
  assert.deepEqual(keys(off.block), list("id resourceId resourceName start end note"));
  assert.equal((await rig.ok("admin.block.add", thursday, rig.staff)).block.id, off.block.id, "a second press makes no second one");
  const kept = (await rig.rows("reservations", { kind: "block" }));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].booking_id, null);
  await rig.refused("admin.booking.new", { lines: line("shave"), slot: { start: rig.at("2027-01-07 11:00"), resourceId: "ana" }, client: rig.someone(), pay: "none", idem: rig.idem() }, "slot_taken", rig.staff);
  const calendar = await rig.ok("admin.calendar", { from: "2027-01-07", to: "2027-01-07" }, rig.staff);
  assert.equal(calendar.blocks[0].note, "Dentist");
  await rig.ok("admin.block.remove", { id: off.block.id }, rig.staff);
  await rig.ok("admin.block.remove", { id: off.block.id }, rig.staff);
  await byDesk(rig, line("shave"), "2027-01-07 11:00");
  await rig.refused("admin.block.remove", { id: "rs_none" }, "not_found", rig.staff);
  const own = (await rig.rows("reservations", { booking_id: row.id }))[0];
  await rig.refused("admin.block.remove", { id: own.id }, "not_found", rig.staff);
  await rig.refused("admin.block.add", Object.assign({}, thursday, { end: thursday.start }), "bad_request", rig.staff);
  await rig.check();
});

test("closing a day: listed first, visits kept or cancelled with everything given back, for the owner", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const paid = await online(rig, cut(), "2027-01-06 13:00", { resourceId: "ana" });      // $20 paid ahead
  const free = await online(rig, line("kids"), "2027-01-06 13:00", { resourceId: "ben" });
  const args = { date: "2027-01-06", then: "cancel" };
  await rig.refused("admin.day.close", Object.assign({ preview: true }, args), "not_allowed", rig.staff);
  const preview = await rig.ok("admin.day.close", Object.assign({ preview: true }, args), rig.owner);
  assert.deepEqual(preview.bookings.map((row) => [row.id, row.returnsCents]).sort(), [[paid.id, 2000], [free.id, 0]].sort());
  assert.deepEqual(keys(preview.bookings[0]), list("id start client returnsCents"));
  assert.equal(preview.returnsCents, 2000);
  assert.equal((await booking(rig, paid.id)).status, "confirmed");

  // Only Ben, and his visit stays.
  const ben = await rig.ok("admin.day.close", { date: "2027-01-06", resourceId: "ben", then: "keep" }, rig.owner);
  assert.deepEqual([ben.bookings.length, ben.returnsCents], [1, 0]);
  const idem = rig.idem();
  const closed = await rig.ok("admin.day.close", Object.assign({ idem, reason: "Burst pipe" }, args), rig.owner);
  assert.deepEqual([closed.preview, closed.bookings.length, closed.returnsCents, closed.failed.length], [false, 2, 2000, 0]);
  assert.deepEqual([(await booking(rig, paid.id)).status, (await booking(rig, free.id)).status], ["cancelled", "cancelled"]);
  const deposit = (await rig.rows("payments", { booking_id: paid.id, kind: "deposit" }))[0];
  assert.equal(deposit.refunded_cents, 2000);
  assert.deepEqual(await rig.ok("admin.day.close", Object.assign({ idem, reason: "Burst pipe" }, args), rig.owner), closed);
  const config = globalThis.CoreOps.configFrom(rig.shop, await rig.store.get("shops", rig.shop.id));
  assert.ok(config.closed.includes("2027-01-06") && config.closed.includes("2027-01-01"));
  assert.deepEqual(config.index.resources.ben.off, ["2027-01-06"]);
  await rig.refused("admin.day.close", { date: "2027-01-02", then: "keep" }, "bad_request", rig.owner);
  await rig.check();
});

test("closing a day: only for the sum the owner was shown, and nothing changes when it is another", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const first = await online(rig, cut(), "2027-01-06 13:00", { resourceId: "ana" });        // $20 paid ahead
  const ask = { date: "2027-01-06", then: "cancel" };
  const shown = await rig.ok("admin.day.close", Object.assign({ preview: true }, ask), rig.owner);
  assert.equal(shown.returnsCents, 2000);
  const second = await online(rig, line("fade"), "2027-01-06 14:00", { resourceId: "ana" }); // $50 with Ana, $25 paid ahead
  const idem = rig.idem();
  const refused = await rig.refused("admin.day.close", Object.assign({ expectCents: shown.returnsCents, idem }, ask), "conflict", rig.owner);
  assert.deepEqual([refused.cents, refused.field], [4500, "expectCents"]);
  assert.deepEqual([(await booking(rig, first.id)).status, (await booking(rig, second.id)).status], ["confirmed", "confirmed"]);
  assert.equal((await rig.rows("refunds")).length, 0);
  assert.ok(!globalThis.CoreOps.configFrom(rig.shop, await rig.store.get("shops", rig.shop.id)).closed.includes("2027-01-06"), "the day is still open");
  assert.equal((await rig.rows("audit", { action: "day.closed" })).length, 0);

  const done = await rig.ok("admin.day.close", Object.assign({ expectCents: refused.cents, idem }, ask), rig.owner);
  assert.deepEqual([done.bookings.length, done.returnsCents], [2, 4500]);
  // The same press again gets its answer, though nothing is left to give back by now.
  assert.deepEqual(await rig.ok("admin.day.close", Object.assign({ expectCents: refused.cents, idem }, ask), rig.owner), done);
  await rig.refused("admin.day.close", { date: "2027-01-07", then: "cancel", idem }, "conflict", rig.owner);
  await rig.check();
});

test("closing a day and keeping the visits gives nothing back, in the preview too", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-06 13:00", { resourceId: "ana" });
  const ask = { date: "2027-01-06", then: "keep" };
  const shown = await rig.ok("admin.day.close", Object.assign({ preview: true }, ask), rig.owner);
  assert.deepEqual([shown.returnsCents, shown.bookings[0].returnsCents], [0, 0]);
  await rig.ok("admin.day.close", Object.assign({ expectCents: 0 }, ask), rig.owner);
  assert.equal((await booking(rig, row.id)).status, "confirmed");
  await rig.check();
});

test("closing a day: the log that can not be changed holds no name, and a repeat still answers with the names", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  await online(rig, cut(), "2027-01-06 13:00", { resourceId: "ana", client: { name: "Rosa Marin", email: "rosa@example.com" } });
  const args = { date: "2027-01-06", then: "cancel", reason: "Rosa asked", idem: rig.idem() };
  const done = await rig.ok("admin.day.close", args, rig.owner);
  assert.equal(done.bookings[0].client, "Rosa Marin");
  assert.ok(!JSON.stringify(await rig.rows("audit")).includes("Rosa"));
  assert.deepEqual(await rig.ok("admin.day.close", args, rig.owner), done);
  await rig.check();
});

test("closing a day: a visit booked while it was being closed is not missed", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  await online(rig, cut(), "2027-01-06 13:00", { resourceId: "ana" });
  const Ops = globalThis.CoreOps;
  const real = Ops.book.cancel;
  let late = null;
  Ops.book.cancel = async (...args) => {
    if (!late) late = (await byDesk(rig, line("shave"), "2027-01-06 15:00")).booking;
    return real(...args);
  };
  try {
    const done = await rig.ok("admin.day.close", { date: "2027-01-06", then: "cancel", expectCents: 2000 }, rig.owner);
    assert.deepEqual([done.bookings.length, done.failed.map((row) => row.id)], [1, [late.id]]);
    assert.match(done.message, /Cancel it by hand/);
  } finally {
    Ops.book.cancel = real;
  }
  await rig.check();
});

/* ---------- one booking ---------- */

test("booking.get: the exact fields, the last three visits, and the story in plain words", async () => {
  const rig = await start(barber(), { at: "2027-01-02 09:00" });
  const ana = { name: "Rae Regular", email: "rae@example.com" };
  const old = [];
  for (const date of ["2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"]) old.push((await byDesk(rig, line("kids"), date + " 10:00", { client: ana })).booking);
  for (const row of old) { rig.clock.set(row.start); await status(rig, row.id, "done"); }
  const row = await online(rig, cut(), "2027-01-13 10:00", { client: ana, resourceId: "ana" });
  await rig.ok("admin.booking.move", { id: row.id, slot: { start: rig.at("2027-01-14 11:00"), resourceId: "ana" } }, rig.staff);
  rig.clock.set("2027-01-13 11:30");
  await rig.sweep();                                                      // the reminder goes out a day before
  rig.clock.set("2027-01-14 10:55");
  await status(rig, row.id, "arrived");
  rig.clock.forward("40m");
  await pay(rig, row.id, "saved_card", { tipCents: 500 });

  const found = await rig.ok("admin.booking.get", { id: row.id }, rig.staff);
  assert.deepEqual(keys(found), list("ok booking client payments forms messages timeline outcomes"));
  assert.deepEqual(found.client.counts, { visits: 4, noShows: 0, cancelled: 0, upcoming: 0 });
  assert.deepEqual(found.client.lastVisits.map((visit) => visit.id), [old[3].id, old[2].id, old[1].id]);
  assert.deepEqual(keys(found.client.lastVisits[0]), list("id ref start services resourceName visitNotes"));
  assert.deepEqual(found.timeline.map((event) => event.kind), ["booked", "confirmed", "paid", "moved", "reminded", "arrived", "paid"]);
  assert.deepEqual(keys(found.timeline[0]), list("at kind text by"));
  const said = found.timeline.map((event) => event.text);
  assert.equal(said[0], "Booked on the website");
  assert.ok(said.some((text) => /^Moved from .*Jan.* 13.* to .*Jan.* 14/.test(text)), said.join(" | "));
  assert.ok(said.some((text) => /^Paid \$25 toward the visit, tip \$5, .* ending 4242$/.test(text)), said.join(" | "));
  assert.equal(found.timeline.find((event) => event.kind === "moved").by, "Sam");
  assert.deepEqual(keys(found.outcomes), list("cancelByClient cancelByShop noShow"));
  assert.equal(found.outcomes.noShow, null, "they are here");
  assert.match(found.outcomes.cancelByClient.sentence, /\w/);
  const text = JSON.stringify(found);
  for (const secret of ["manage_hash", "token_hash", "manageHash", "idem", "pm_demo", "intent"]) assert.ok(!text.includes(secret), secret);
  await rig.refused("admin.booking.get", { id: "bk_nothing" }, "not_found", rig.staff);
  await rig.check();
});

test("booking.new: a link for the deposit, the same answer to the same request, cash with it", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const args = { lines: cut(), slot: { start: rig.at("2027-01-06 10:00"), resourceId: "ana" }, client: rig.someone(), pay: "link", source: "phone", idem: rig.idem() };
  const made = await rig.ok("admin.booking.new", args, rig.staff);
  assert.deepEqual(keys(made), list("ok booking quote message link"));
  assert.deepEqual(keys(made.link), list("paymentId cents until url"));
  assert.equal(made.link.cents, 2000);
  assert.match(made.link.url, /^https:\/\/shop\.example\/account\.html#p=/);
  assert.equal(made.quote.offer, undefined);
  const again = await rig.ok("admin.booking.new", args, rig.staff);
  assert.equal(again.booking.id, made.booking.id);
  assert.equal((await rig.rows("bookings")).length, 1);
  assert.equal((await rig.rows("audit", { action: "booking.made" })).length, 1);
  await rig.refused("admin.booking.new", Object.assign({}, args, { pay: "none" }), "conflict", rig.staff);
  await rig.refused("admin.booking.new", Object.assign({}, args, { idem: rig.idem() }), "slot_taken", rig.staff);
  await rig.refused("admin.booking.new", { lines: cut(), slot: args.slot, pay: "none", idem: rig.idem() }, "bad_request", rig.staff);
  const cash = await byDesk(rig, cut(), "2027-01-06 11:00", { pay: "cash" });
  assert.equal(cash.booking.paid, 2000);
  await rig.check();
});

test("status: arrived, done and back on the same day; the thank-you and the reminder to come back", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  const yes = (await byDesk(rig, cut(), "2027-01-05 10:00", { marketingOk: true })).booking;
  const no = (await byDesk(rig, cut(), "2027-01-05 11:00")).booking;
  const tomorrow = (await byDesk(rig, cut(), "2027-01-06 11:00")).booking;
  await rig.refused("admin.booking.status", { id: tomorrow.id, status: "arrived" }, "not_allowed", rig.staff);
  rig.clock.set("2027-01-05 10:40");
  await status(rig, yes.id, "arrived");
  await status(rig, yes.id, "arrived");
  const done = await status(rig, yes.id, "done");
  assert.deepEqual(keys(done), list("ok booking"));
  assert.equal(done.booking.due, 4000, "done with money still due");
  assert.equal((await rig.store.get("clients", yes.clientId)).last_visit_at, rig.clock.now());
  const queued = () => rig.rows("messages", { template: { in: ["thanks", "come_back"] }, status: "queued" });
  assert.deepEqual((await queued()).map((row) => [row.template, row.send_after]).sort(), [["come_back", rig.at("2027-02-02 10:00")], ["thanks", rig.at("2027-01-06 10:00")]]);
  assert.equal(alertsOf(await rig.ok("admin.today", {}, rig.staff), "balance_due").length, 1);

  await status(rig, yes.id, "confirmed");
  assert.equal((await queued()).length, 0);
  assert.equal((await rig.store.get("clients", yes.clientId)).last_visit_at, null);
  await status(rig, yes.id, "done");
  assert.equal((await queued()).length, 2);

  await status(rig, no.id, "done");
  assert.equal((await queued()).filter((row) => row.template === "come_back").length, 1, "only for those who said yes");
  rig.clock.set("2027-01-06 09:00");
  await rig.refused("admin.booking.status", { id: yes.id, status: "confirmed" }, "not_allowed", rig.staff);
  rig.clock.set("2027-01-06 10:01");
  await rig.sweep();
  assert.equal((await rig.rows("messages", { template: "thanks", status: "sent" })).length, 2);
  await rig.check();
});

test("the reminder to come back goes out, unless they are booked again by then", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  const [one, two] = [rig.someone(), rig.someone()];
  const first = (await byDesk(rig, cut(), "2027-01-05 10:00", { client: one, marketingOk: true })).booking;
  const second = (await byDesk(rig, cut(), "2027-01-05 11:00", { client: two, marketingOk: true })).booking;
  rig.clock.set("2027-01-05 11:40");
  await status(rig, first.id, "done");
  await status(rig, second.id, "done");
  await byDesk(rig, cut(), "2027-02-10 10:00", { client: two });
  rig.clock.set("2027-02-02 10:01");
  await rig.sweep();
  const rows = await rig.rows("messages", { template: "come_back" });
  assert.deepEqual(rows.map((row) => [row.booking_id === first.id ? "first" : "second", row.status]).sort(), [["first", "sent"], ["second", "dropped"]]);
  await rig.check();
});

test("cancel: seen first, then done; twice gives the same answer; the fee is the owner's to let go", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana" });
  rig.clock.set("2027-01-04 12:00");                                       // less than 24 hours before
  const asked = { id: row.id, by: "client" };
  const preview = await rig.ok("admin.booking.cancel", Object.assign({ preview: true }, asked), rig.staff);
  assert.deepEqual(keys(preview), list("ok preview booking outcome money link"));
  assert.equal(preview.outcome.feeCents, 2000);
  assert.equal((await booking(rig, row.id)).status, "confirmed");
  await rig.refused("admin.booking.cancel", Object.assign({ fee: "none" }, asked), "not_allowed", rig.staff);
  const moved = await rig.refused("admin.booking.cancel", Object.assign({ expectCents: 0 }, asked), "conflict", rig.staff);
  assert.equal(moved.cents, 2000);
  const done = await rig.ok("admin.booking.cancel", Object.assign({ expectCents: 2000, reason: "Sick" }, asked), rig.staff);
  assert.equal(done.booking.status, "cancelled");
  assert.deepEqual(keys(done.money), list("chargedCents refundedCents releasedCents giftBackCents keptCents linkCents waitingCents text"));
  assert.deepEqual([done.money.keptCents, done.money.refundedCents], [2000, 0]);
  assert.match(done.outcome.sentence, /\$20/);
  assert.deepEqual(await rig.ok("admin.booking.cancel", asked, rig.staff), done);

  const other = await online(rig, cut(), "2027-01-05 11:00", { resourceId: "ana" });
  const waived = await rig.ok("admin.booking.cancel", { id: other.id, by: "client", fee: "none" }, rig.owner);
  assert.equal(waived.money.refundedCents, 2000);
  assert.deepEqual(await rig.ok("admin.booking.cancel", { id: other.id, by: "client", fee: "none" }, rig.owner), waived);

  const ours = await online(rig, cut(), "2027-01-05 12:00", { resourceId: "ana" });
  const shop = await rig.ok("admin.booking.cancel", { id: ours.id, by: "shop" }, rig.staff);
  assert.equal(shop.money.refundedCents, 2000);
  assert.match(shop.money.text, /Refunded \$20/);
  const found = await rig.ok("admin.booking.get", { id: ours.id }, rig.staff);
  assert.deepEqual(found.timeline.slice(-2).map((event) => event.kind).sort(), ["cancelled", "refunded"]);
  assert.equal(found.outcomes.cancelByShop, null);
  await rig.refused("admin.booking.status", { id: ours.id, status: "arrived" }, "conflict", rig.staff);
  await rig.check();
});

test("no-show: only after the start, the fee on the saved card, a link when the card fails", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const good = await online(rig, line("shave"), "2027-01-05 10:00", { resourceId: "ana" });          // card on file, 100% when missed
  const bad = await online(rig, line("shave"), "2027-01-05 11:00", { resourceId: "ana" });
  const free = await online(rig, line("shave"), "2027-01-05 12:00", { resourceId: "ana" });
  await swapCard(rig, bad.id, "declined");
  rig.clock.set("2027-01-05 09:50");
  await rig.refused("admin.booking.noShow", { id: good.id }, "not_allowed", rig.staff);
  rig.clock.set("2027-01-05 12:20");
  assert.equal((await rig.ok("admin.booking.get", { id: good.id }, rig.staff)).outcomes.noShow.feeCents, 4000);
  const preview = await rig.ok("admin.booking.noShow", { id: good.id, preview: true }, rig.staff);
  assert.equal(preview.outcome.chargeCents, 4000);
  const done = await rig.ok("admin.booking.noShow", { id: good.id, expectCents: 4000 }, rig.staff);
  assert.equal(done.money.chargedCents, 4000);
  assert.deepEqual(await rig.ok("admin.booking.noShow", { id: good.id }, rig.staff), done);
  const failed = await rig.ok("admin.booking.noShow", { id: bad.id }, rig.staff);
  assert.equal(failed.money.linkCents, 4000);
  assert.equal(failed.link.cents, 4000);
  assert.match(failed.money.text, /pay link for \$40/);
  await rig.refused("admin.booking.noShow", { id: free.id, fee: "none" }, "not_allowed", rig.staff);
  const waived = await rig.ok("admin.booking.noShow", { id: free.id, fee: "none" }, rig.owner);
  assert.deepEqual([waived.outcome.feeCents, waived.money.text], [0, "No money moved."]);
  const day = await rig.ok("admin.today", {}, rig.owner);
  assert.ok(alertsOf(day, "balance_due").some((entry) => /no-show fee/.test(entry.text)));
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "fee_no_show", status: "succeeded" })).length, 1);
  await rig.check();
});

test("a no-show that stopped half way is finished by the sweep, once", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, line("shave"), "2027-01-05 10:00", { resourceId: "ana" });
  rig.clock.set("2027-01-05 10:30");
  const apply = globalThis.CoreOps.pay.apply;
  globalThis.CoreOps.pay.apply = async () => { throw new Error("the server stopped"); };
  try {
    assert.equal((await rig.call("admin.booking.noShow", { id: row.id }, rig.staff)).error.code, "server");
  } finally {
    globalThis.CoreOps.pay.apply = apply;
  }
  rig.logged.length = 0;
  assert.equal((await booking(rig, row.id)).fee_done, false);
  rig.clock.forward("10m");
  await rig.sweep();
  await rig.sweep();
  assert.equal((await booking(rig, row.id)).fee_done, true);
  assert.equal((await rig.rows("payments", { kind: "fee_no_show", status: "succeeded" })).length, 1);
  await rig.check();
});

test("move and change: free for the customer, what was paid stays paid", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana" });
  rig.clock.set("2027-01-05 09:00");                                       // far too late for the customer
  const slot = { start: rig.at("2027-01-06 12:00"), resourceId: "ben" };
  const moved = await rig.ok("admin.booking.move", { id: row.id, slot }, rig.staff);
  assert.deepEqual([moved.booking.start, moved.booking.resourceId, moved.booking.paid], [slot.start, "ben", 2000]);
  await rig.ok("admin.booking.move", { id: row.id, slot }, rig.staff);
  assert.equal((await rig.rows("audit", { action: "booking.moved" })).length, 1);
  await byDesk(rig, cut(), "2027-01-06 13:00", { slot: { start: rig.at("2027-01-06 13:00"), resourceId: "ben" } });
  const taken = await rig.refused("admin.booking.move", { id: row.id, slot: { start: rig.at("2027-01-06 13:00"), resourceId: "ben" } }, "slot_taken", rig.staff);
  assert.ok(Array.isArray(taken.next));
  // A beard trim on top: $50, $20 paid, $30 due.
  const changed = await rig.ok("admin.booking.change", { id: row.id, lines: cut(["beard"]) }, rig.staff);
  assert.deepEqual(keys(changed), list("ok booking quote overpaidCents"));
  assert.deepEqual([changed.quote.totalCents, changed.booking.due, changed.overpaidCents], [5000, 3000, 0]);
  await rig.refused("admin.booking.change", { id: row.id }, "bad_request", rig.staff);
  await rig.check();
});

test("repeat: the same time on the clock across the change, clashes told apart, twice makes no more", async () => {
  const rig = await start(barber(), { at: "2027-03-02 09:00" });
  const row = (await byDesk(rig, cut(["beard"]), "2027-03-02 10:00", { client: { name: "No Contact" } })).booking;
  const inTheWay = (await byDesk(rig, cut(), "2027-03-23 10:00")).booking;
  rig.config.index.services.cut.priceCents = 4200;                       // today's price, not the old one
  rig.config.services.find((service) => service.id === "cut").priceCents = 4200;
  const args = { id: row.id, everyWeeks: 1, count: 4 };
  const made = await rig.ok("admin.booking.repeat", args, rig.staff);
  assert.deepEqual(keys(made), list("ok made clashes"));
  assert.deepEqual(made.made.map((one) => one.start), ["2027-03-09 10:00", "2027-03-16 10:00", "2027-03-30 10:00"].map(rig.at));
  assert.deepEqual(made.clashes.map((one) => [one.date, one.code]), [["2027-03-23", "slot_taken"]]);
  assert.deepEqual(keys(made.clashes[0]), list("date start why code message"));
  assert.equal(made.clashes[0].why, "slot_taken");
  const first = await booking(rig, made.made[0].id);
  assert.deepEqual([first.repeat_of, first.quote.totalCents, first.resource_id, first.source], [row.id, 5200, "ana", "repeat"]);
  assert.equal(first.client_id, row.clientId, "the same person, though they left no email");
  const again = await rig.ok("admin.booking.repeat", args, rig.staff);
  assert.deepEqual(again.made.map((one) => one.id), made.made.map((one) => one.id));
  assert.equal((await rig.rows("bookings", { repeat_of: row.id })).length, 3);
  await rig.refused("admin.booking.repeat", { id: row.id, everyWeeks: 1, count: 13 }, "bad_request", rig.staff);
  assert.equal((await booking(rig, inTheWay.id)).status, "confirmed");
  await rig.check();
});

test("repeat: a visit paid with a credit is repeated with credits, and the rest is not made", async () => {
  const rig = await start(spa(), { at: "2027-01-05 09:00" });
  const buyer = rig.someone();
  const pack = await rig.ok("pack.start", { packId: "five", client: buyer, idem: rig.idem() });
  await rig.pay(pack.payment);
  const client = await rig.asClient(buyer.email);
  const left = async () => ((await globalThis.CoreOps.value.credits(rig.ctx(), rig.store, client.client.id))[0] || { left: 0 }).left;
  const made = await rig.ok("admin.booking.new", { lines: line("session", { qty: 2 }), slot: { start: rig.at("2027-01-06 10:00") }, clientId: client.client.id, useCredit: true, pay: "none", idem: rig.idem() }, rig.staff);
  assert.equal(await left(), 3);
  // Two places a week, three visits left: one more week, and nobody is asked to pay for half of the next one.
  const args = { id: made.booking.id, everyWeeks: 1, count: 3 };
  const again = await rig.ok("admin.booking.repeat", args, rig.staff);
  assert.deepEqual(again.made.map((row) => row.start), [rig.at("2027-01-13 10:00")]);
  assert.deepEqual(again.clashes.map((row) => [row.start, row.why]), [[rig.at("2027-01-20 10:00"), "no_credit"], [rig.at("2027-01-27 10:00"), "no_credit"]]);
  assert.equal(await left(), 1);
  const second = await booking(rig, again.made[0].id);
  assert.deepEqual([second.quote.creditUsed.count, globalThis.CoreEngine.due(second, []).dueCents], [2, 0]);
  const twice = await rig.ok("admin.booking.repeat", args, rig.staff);
  assert.deepEqual([twice.made.map((row) => row.id), twice.clashes.length, await left()], [[second.id], 2, 1]);
  await rig.check();
});

/* A client with five sauna visits who used two of them on `day`. */
async function withTwoUsed(rig, start) {
  const buyer = rig.someone();
  await rig.pay((await rig.ok("pack.start", { packId: "five", client: buyer, idem: rig.idem() })).payment);
  const id = (await rig.asClient(buyer.email)).client.id;
  const args = (at) => ({ lines: line("session", { qty: 2 }), slot: { start: rig.at(at) }, clientId: id, useCredit: true, pay: "none", idem: rig.idem() });
  const first = (await rig.ok("admin.booking.new", args(start), rig.staff)).booking;
  return {
    id, first, args, left: async () => (await rig.rows("credits", { client_id: id })).reduce((sum, row) => sum + row.delta, 0),
    repeat: () => rig.ok("admin.booking.repeat", { id: first.id, everyWeeks: 1, count: 1 }, rig.staff),
    repeats: () => rig.rows("bookings", { client_id: id, source: "repeat" })
  };
}

const paidByCredit = (row) => [row.quote.creditUsed ? row.quote.creditUsed.count : 0, globalThis.CoreEngine.due(row, []).dueCents];

test("repeat: two at the same moment, and a visit is paid with credits as a whole or it is not made, on Postgres", async () => {
  const rig = await startPg(spa(), { at: "2027-01-05 09:00" });
  // Three visits are left each time. One person repeats a visit for two, the other books two more places.
  for (const start of ["2027-01-06 10:00", "2027-01-06 18:00", "2027-01-07 10:00", "2027-01-07 18:00"]) {
    const one = await withTwoUsed(rig, start);
    const [again, other] = await Promise.all([one.repeat(), rig.call("admin.booking.new", one.args(start.replace("-01-0", "-01-2")), rig.owner)]);
    assert.deepEqual((await one.repeats()).map(paidByCredit), again.made.map(() => [2, 0]));
    assert.equal(again.made.length + again.clashes.length, 1);
    if (again.clashes.length) assert.equal(again.clashes[0].why, "no_credit");
    assert.ok(again.made.length || other.ok, "one of them got there");
    assert.ok((await one.left()) >= 0);
  }
  await rig.check();
});

test("repeat: the credits go while the repeat is being worked out, wherever that is", async () => {
  const value = globalThis.CoreOps.value;
  for (const begin of [start, startPg]) {
    for (const moment of [1, 2, "after"]) {
      const rig = await begin(spa(), { at: "2027-01-05 09:00" });
      const one = await withTwoUsed(rig, "2027-01-06 10:00");
      const facts = value.facts;
      let calls = 0;
      // Someone else spends two of the three that are left, right before or right after the repeat looks at them.
      const spend = async () => {
        value.facts = facts;
        await rig.ok("admin.booking.new", one.args("2027-01-20 10:00"), rig.owner);
      };
      value.facts = async function () {
        calls += 1;
        if (calls === moment) await spend();
        const out = await facts.apply(value, arguments);
        if (moment === "after") await spend();
        return out;
      };
      const again = await one.repeat().finally(() => { value.facts = facts; });
      assert.deepEqual((await one.repeats()).map(paidByCredit), again.made.map(() => [2, 0]), String(moment));
      if (!again.made.length) assert.deepEqual([again.clashes.map((row) => row.why), await one.left()], [["no_credit"], 1]);
      await rig.check();
    }
  }
});

test("repeat: a plan covers its number of visits, one a day", async () => {
  const shop = spa();
  shop.plans[0].perPeriod = 3;
  const rig = await start(shop, { at: "2027-01-05 09:00" });
  const buyer = rig.someone();
  const plan = await rig.ok("plan.start", { planId: "monthly", client: buyer, idem: rig.idem() });
  await rig.pay(plan.payment);
  const id = (await rig.asClient(buyer.email)).client.id;
  const made = await rig.ok("admin.booking.new", { lines: line("session"), slot: { start: rig.at("2027-01-06 10:00") }, clientId: id, useCredit: true, pay: "none", idem: rig.idem() }, rig.staff);
  // They come on the 13th already, in the evening, with their second visit.
  await rig.ok("admin.booking.new", { lines: line("session"), slot: { start: rig.at("2027-01-13 18:00") }, clientId: id, useCredit: true, pay: "none", idem: rig.idem() }, rig.staff);
  const again = await rig.ok("admin.booking.repeat", { id: made.booking.id, everyWeeks: 1, count: 3 }, rig.staff);
  assert.deepEqual(again.clashes.map((row) => [row.start, row.why]), [[rig.at("2027-01-13 10:00"), "no_credit"], [rig.at("2027-01-27 10:00"), "no_credit"]]);
  assert.deepEqual(again.made.map((row) => row.start), [rig.at("2027-01-20 10:00")]);
  assert.ok((await rig.rows("bookings")).every((row) => globalThis.CoreEngine.due(row, []).dueCents === 0));
  await rig.check();
});

test("a card saved without signing in is offered at the checkout of its own booking and nowhere else", async () => {
  const rig = await start(barber(), { at: "2027-01-05 08:00" });
  const client = rig.someone();
  const own = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana", client });
  await rig.store.update("cards", own.card_id, { guest: true });
  const other = (await byDesk(rig, cut(), "2027-01-05 12:00", { client: undefined, clientId: own.client_id })).booking;
  assert.equal((await checkout(rig, own.id)).card.last4, "4242");
  const none = (await checkout(rig, other.id)).card;
  assert.deepEqual([none.last4, none.mayCharge], [null, false]);
  assert.ok(!JSON.stringify(await rig.ok("admin.booking.get", { id: other.id }, rig.staff)).includes(own.card_id));
  await payRefused(rig, other.id, "saved_card", {}, "not_allowed");
  assert.equal((await pay(rig, own.id, "saved_card")).status, "paid");
  await rig.check();
});

test("nothing new is booked for a record that was erased", async () => {
  const rig = await start(barber(), { at: "2027-01-05 08:00" });
  const row = (await byDesk(rig, line("kids"), "2027-01-05 10:00")).booking;
  rig.clock.set("2027-01-05 10:30");
  await pay(rig, row.id, "cash");
  await status(rig, row.id, "done");
  await rig.ok("admin.client.erase", { id: row.clientId }, rig.owner);
  await rig.refused("admin.booking.repeat", { id: row.id, everyWeeks: 1, count: 2 }, "not_allowed", rig.staff);
  await rig.refused("admin.booking.new", { lines: line("kids"), slot: { start: rig.at("2027-01-08 11:00"), resourceId: "ana" }, clientId: row.clientId, client: { name: "Someone" }, pay: "none", idem: rig.idem() }, "not_found", rig.staff);
  assert.equal((await rig.rows("bookings")).length, 1);
  await rig.check();
});

test("telling the customer: once in ten minutes, 20 seconds ahead, dropped when it is undone", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:50" });
  const row = (await byDesk(rig, cut(), "2027-01-05 10:00")).booking;
  await rig.sweep();
  const mails = rig.mail.length;
  const said = await rig.ok("admin.booking.say", { id: row.id, what: "late", minutes: 15 }, rig.staff);
  assert.equal(said.message.template, "booking_late");
  await rig.refused("admin.booking.say", { id: row.id, what: "late", minutes: 20 }, "rate_limited", rig.staff);
  await rig.sweep();
  assert.equal(rig.mail.length, mails);
  rig.clock.forward(21000);
  await rig.sweep();
  assert.equal(rig.mail.length, mails + 1);
  assert.match(rig.mail[mails].text, /15 minutes/);
  await rig.ok("admin.booking.status", { id: row.id, status: "arrived" }, rig.staff);
  await rig.ok("admin.booking.say", { id: row.id, what: "ready" }, rig.staff);
  await status(rig, row.id, "confirmed");
  rig.clock.forward("1m");
  await rig.sweep();
  assert.equal(rig.mail.length, mails + 1, "the mistap never went out");
  rig.clock.forward("10m");
  await rig.ok("admin.booking.say", { id: row.id, what: "late" }, rig.staff);
  const nobody = (await byDesk(rig, cut(), "2027-01-05 11:00", { client: { name: "Walk Inn" } })).booking;
  await rig.refused("admin.booking.say", { id: nobody.id, what: "ready" }, "not_allowed", rig.staff);
  const later = (await byDesk(rig, cut(), "2027-01-07 11:00")).booking;
  await rig.refused("admin.booking.say", { id: later.id, what: "ready" }, "not_allowed", rig.staff);
  await rig.check();
});

test("putting right what was typed: a new email gets the confirmation and the old link stops working", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = (await byDesk(rig, cut(), "2027-01-06 10:00", { client: { name: "Typo", email: "typo@example.com" } })).booking;
  await rig.sweep();
  const Ops = globalThis.CoreOps;
  const old = await Ops.token(rig.ctx(), "manage", await booking(rig, row.id));
  const edited = await rig.ok("admin.booking.edit", { id: row.id, note: "Side door", contact: { name: "Theo Typo", email: "theo@example.com" } }, rig.staff);
  assert.deepEqual([edited.booking.note, edited.booking.contact.email], ["Side door", "theo@example.com"]);
  await rig.sweep();
  assert.equal(rig.mail[rig.mail.length - 1].to, "theo@example.com");
  await rig.refused("manage.get", { token: old.token }, "not_found");
  const reminder = (await rig.rows("messages", { template: "booking_reminder" }))[0];
  assert.equal(reminder.to_email, "theo@example.com");
  await rig.refused("admin.booking.edit", { id: row.id }, "bad_request", rig.staff);
  await rig.refused("admin.booking.edit", { id: row.id, answers: { nope: "x" } }, "bad_request", rig.staff);

  rig.clock.forward("5m");
  const sent = await rig.ok("admin.booking.send", { id: row.id, what: "confirmation" }, rig.staff);
  assert.deepEqual(keys(sent), list("ok sent url cents message text"));
  const token = /#m=([\w-]+)/.exec(sent.url)[1];
  assert.equal((await rig.ok("manage.get", { token })).booking.ref, row.ref);
  const mails = (await rig.rows("messages", { template: "booking_confirmed" })).length;
  await rig.ok("admin.booking.send", { id: row.id, what: "confirmation" }, rig.staff);
  assert.equal((await rig.rows("messages", { template: "booking_confirmed" })).length, mails);
  const link = await rig.ok("admin.booking.send", { id: row.id, what: "pay" }, rig.staff);
  assert.equal(link.cents, 4000);
  await rig.refused("admin.booking.send", { id: row.id, what: "forms" }, "not_allowed", rig.staff);
  await rig.check();
});

test("the language of a customer stays when the desk corrects, books or repeats", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = (await byDesk(rig, cut(), "2027-01-06 10:00", { client: { name: "Lus Sample", email: "luz@example.com", lang: "es" } })).booking;
  const lang = async (id) => (await booking(rig, id)).contact.lang;
  assert.equal(await lang(row.id), "es");
  await rig.ok("admin.booking.edit", { id: row.id, contact: { name: "Luz Sample", email: "luz@example.com" } }, rig.staff);
  assert.deepEqual((await booking(rig, row.id)).contact, { name: "Luz Sample", email: "luz@example.com", phone: null, lang: "es" });

  // Repeated, also for someone who left only a name.
  const again = await rig.ok("admin.booking.repeat", { id: row.id, everyWeeks: 1, count: 1 }, rig.staff);
  assert.equal(await lang(again.made[0].id), "es");
  const walkIn = (await byDesk(rig, cut(), "2027-01-06 12:00", { client: { name: "Rosa", lang: "es" } })).booking;
  assert.equal(await lang((await rig.ok("admin.booking.repeat", { id: walkIn.id, everyWeeks: 1, count: 1 }, rig.staff)).made[0].id), "es");

  // Picked from the client book, or known by their email: the language of their last visit.
  const picked = (await byDesk(rig, cut(), "2027-01-07 10:00", { client: undefined, clientId: row.clientId })).booking;
  const known = (await byDesk(rig, cut(), "2027-01-07 11:00", { client: { name: "Luz", email: "luz@example.com" } })).booking;
  assert.deepEqual([await lang(picked.id), await lang(known.id)], ["es", "es"]);
  // They say it is English now, and that is what the next one takes.
  rig.clock.forward("1m");
  await byDesk(rig, cut(), "2027-01-07 12:00", { client: { name: "Luz", email: "luz@example.com", lang: "en" } });
  await rig.ok("admin.booking.edit", { id: known.id, contact: { name: "Luz", email: "luz@example.com", lang: "en" } }, rig.staff);
  assert.equal(await lang(known.id), "en");
  rig.clock.forward("1m");
  assert.equal(await lang((await byDesk(rig, cut(), "2027-01-08 11:00", { client: undefined, clientId: row.clientId })).booking.id), "en");
  const plain = (await byDesk(rig, cut(), "2027-01-08 13:00")).booking;
  await rig.ok("admin.booking.edit", { id: plain.id, contact: { name: "Nobody Special", phone: "555-010-7777" } }, rig.staff);
  assert.deepEqual((await booking(rig, plain.id)).contact, { name: "Nobody Special", email: null, phone: "555-010-7777" });
  await rig.check();
});

/* ---------- a day in the van ---------- */

test("a day in the van", async () => {
  const rig = await start(carcare(), { at: "2027-01-03 09:00" });
  const home = { line1: "5 Sample Street", city: "Torrance", region: "CA", postal: "90501" };
  const car = { year: 2021, make: "Sample", model: "Wagon", size: "suv" };
  const more = (postal) => ({ args: { address: Object.assign({}, home, { postal }), vehicle: car } });
  // Monday is a north day. The first job starts at 8:30, after half an hour of driving. SUV: $220 + $30.
  const first = await online(rig, line("full", { variants: { size: "suv" } }), "2027-01-04 08:30", more("90501"));
  const second = await online(rig, line("inside", { variants: { size: "sedan" } }), "2027-01-04 14:00", more("90503"));   // $120
  await rig.refused("admin.booking.new", {
    lines: line("inside", { variants: { size: "sedan" } }), slot: { start: rig.at("2027-01-04 16:00") }, address: Object.assign({}, home, { postal: "90802" }),
    client: rig.someone(), pay: "none", idem: rig.idem()
  }, "out_of_area", rig.staff);

  rig.clock.set("2027-01-04 08:10");
  const day = await rig.ok("admin.today", {}, rig.staff);
  assert.deepEqual([day.bookings[0].vehicle.make, day.bookings[0].address.postal, day.bookings[0].zone], ["Sample", "90501", "north"]);
  await rig.ok("admin.booking.say", { id: first.id, what: "on_the_way", minutes: 20 }, rig.staff);
  rig.clock.set("2027-01-04 08:31");
  await rig.sweep();
  assert.match(rig.mail[rig.mail.length - 1].subject, /on the way/);
  await status(rig, first.id, "arrived");
  // Pet hair found at the door, from the list: $40. $290 in all, and 15% of that is $43.50.
  const extra = await rig.ok("admin.checkout.extra", { bookingId: first.id, id: "pet-hair" }, rig.staff);
  assert.deepEqual([extra.dueCents, extra.tips.find((tip) => tip.percent === 15).cents, extra.maxCardTipCents], [29000, 4350, 5800]);
  rig.clock.set("2027-01-04 12:00");
  const charged = await pay(rig, first.id, "saved_card", { tipCents: 4350 });
  assert.equal(charged.payment.capturedCents, 33350);
  await status(rig, first.id, "done");

  // The second one calls off with two hours to go: $50, from the card on file.
  const called = await rig.ok("admin.booking.cancel", { id: second.id, by: "client", reason: "Car broke down" }, rig.staff);
  assert.deepEqual([called.outcome.feeCents, called.money.chargedCents], [5000, 5000]);
  assert.match(called.money.text, /Charged \$50/);
  // The bay keeps a car for days, and the calendar shows it on each of them.
  // Nothing is paid ahead for it: this shop only asks for a card.
  const paint = await online(rig, line("paint"), "2027-01-05 08:00", { resourceId: "bay-1", args: { vehicle: car } });
  const wednesday = await rig.ok("admin.today", { date: "2027-01-06" }, rig.staff);
  assert.deepEqual(wednesday.bookings.map((row) => row.id), [paint.id]);
  const calendar = await rig.ok("admin.calendar", { from: "2027-01-06", to: "2027-01-06" }, rig.staff);
  assert.deepEqual(calendar.resources.find((row) => row.id === "van-1").days[0].zones, ["north"]);
  assert.deepEqual(calendar.bookings.map((row) => row.id), [paint.id]);

  const totals = (await rig.ok("admin.today", {}, rig.owner)).totals;
  // Taken: 290 for the detail and the late fee of 50. The tip is 43.50.
  assert.deepEqual(totals, { expectedCents: 29000, takenCents: 29000 + 5000, tipsCents: 4350, refundedCents: 0 });

  // Another address in the same part of town is fine, another part of town is not.
  const third = await online(rig, line("inside", { variants: { size: "sedan" } }), "2027-01-06 14:00", more("90501"));
  await rig.ok("admin.booking.edit", { id: third.id, address: Object.assign({}, home, { postal: "90504" }), answers: {} , vehicle: { make: "Other", model: "Van" } }, rig.staff);
  assert.equal((await booking(rig, third.id)).vehicle.make, "Other");
  await rig.refused("admin.booking.edit", { id: third.id, address: Object.assign({}, home, { postal: "90802" }) }, "out_of_area", rig.staff);
  await rig.check();
});

/* ---------- a dinner service ---------- */

test("a dinner service: holds taken, let go, and lost with a no-show", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
  const table = (at, guests, id) => online(rig, line("dinner"), "2027-01-08 " + at, { resourceId: id, args: { partySize: guests } });
  const cash = await table("18:00", 2, "t1");       // $40 held
  const big = await table("18:00", 4, "t2");        // $80 held
  const gone = await table("18:00", 6, "t3");       // $120 held
  const small = await table("20:00", 2, "t1");      // $40 held

  rig.clock.set("2027-01-08 19:30");
  for (const row of [cash, big]) await status(rig, row.id, "arrived");
  // $52 in cash: the hold is let go, because nothing is due any more.
  await rig.ok("admin.checkout.extra", { bookingId: cash.id, name: "Dinner", cents: 5200 }, rig.staff);
  const paid = await pay(rig, cash.id, "cash", {});
  assert.deepEqual([paid.status, paid.releasedCents, paid.checkout.heldCents, paid.checkout.dueCents], ["paid", 4000, 0, 0]);
  assert.match(paid.message, /The \$40 hold was let go/);

  // $96: the $80 hold is taken, $16 is still due, and that comes in on the shop's own reader.
  await rig.ok("admin.checkout.extra", { bookingId: big.id, name: "Dinner", cents: 9600 }, rig.staff);
  await payRefused(rig, big.id, "capture_hold", { amountCents: 8100 }, "not_allowed");
  const taken = await pay(rig, big.id, "capture_hold", {});
  assert.deepEqual([taken.payment.capturedCents, taken.checkout.dueCents, taken.releasedCents], [8000, 1600, 0]);
  await payRefused(rig, big.id, "capture_hold", {}, "not_allowed");
  assert.equal((await pay(rig, big.id, "reader", { tipCents: 1000 })).checkout.dueCents, 0);

  // Six people who never came: the hold is the no-show fee.
  const missed = await rig.ok("admin.booking.noShow", { id: gone.id }, rig.staff);
  assert.deepEqual([missed.outcome.fromHoldCents, missed.money.chargedCents], [12000, 12000]);

  // $30 on a $40 hold: $30 is taken and the bank gets the rest back.
  rig.clock.set("2027-01-08 21:00");
  await status(rig, small.id, "arrived");
  await rig.ok("admin.checkout.extra", { bookingId: small.id, name: "Dinner", cents: 3000 }, rig.staff);
  const part = await pay(rig, small.id, "capture_hold", { tipCents: 500 });
  assert.deepEqual([part.payment.capturedCents, part.payment.tipCents, part.checkout.dueCents, part.checkout.heldCents], [3500, 500, 0, 0]);

  // Held when they booked at noon, paid when it was taken.
  const story = (await rig.ok("admin.booking.get", { id: small.id }, rig.staff)).timeline;
  const [held, was] = ["held", "paid"].map((kind) => story.find((event) => event.kind === kind));
  assert.match(held.text, /^Held \$40 on /);
  assert.match(was.text, /^Paid \$35 from the hold, tip \$5/);
  assert.deepEqual([held.at, was.at], [small.created_at, rig.at("2027-01-08 21:00")]);

  // Taken: 52 + 80 + 16 + 120 + 30 = 298. Tips: 10 + 5.
  const day = await rig.ok("admin.today", {}, rig.owner);
  assert.deepEqual(day.totals, { expectedCents: 5200 + 9600 + 3000, takenCents: 29800, tipsCents: 1500, refundedCents: 0 });
  await rig.check();
});

test("letting a hold go by hand, and on arrival when the shop promises that", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
  const row = await online(rig, line("dinner"), "2027-01-08 18:00", { args: { partySize: 2 } });
  const gone = await rig.ok("admin.checkout.release", { bookingId: row.id }, rig.staff);
  assert.deepEqual([gone.releasedCents, gone.checkout.heldCents], [4000, 0]);
  assert.equal((await rig.ok("admin.checkout.release", { bookingId: row.id }, rig.staff)).releasedCents, 0);
  const none = (await byDesk(rig, line("dinner"), "2027-01-08 19:00", { partySize: 2, slot: { start: rig.at("2027-01-08 19:00"), resourceId: "t2" } })).booking;
  await rig.refused("admin.checkout.release", { bookingId: none.id }, "not_allowed", rig.staff);
  await rig.check();

  const shop = restaurant();
  shop.services[0].policy.releaseOn = "arrived";
  const kind = await start(shop, { at: "2027-01-08 12:00" });
  const seated = await online(kind, line("dinner"), "2027-01-08 18:00", { args: { partySize: 2 } });
  kind.clock.set("2027-01-08 18:02");
  await status(kind, seated.id, "arrived");
  assert.equal((await kind.rows("payments", { booking_id: seated.id }))[0].status, "canceled");
  await kind.check();
});

/* ---------- taking money ---------- */

const CHECKOUT = "bookingId ref status name lines extras subtotalCents discountCents discountLabel extrasCents taxCents tipCents totalCents creditCents giftCents paid paidCents held heldCents waitingCents dueCents tips maxCardTipCents card link";

async function arrived(rig, more) {
  const row = await online(rig, cut(), "2027-01-05 10:00", Object.assign({ resourceId: "ana" }, more));
  rig.clock.set("2027-01-05 10:30");
  await status(rig, row.id, "arrived");
  return row;
}

test("checkout.get: the exact fields, and whether the card may be charged", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await arrived(rig);
  const seen = await checkout(rig, row.id);
  assert.deepEqual(keys(seen), list("ok " + CHECKOUT));
  assert.deepEqual([seen.totalCents, seen.paidCents, seen.dueCents, seen.maxCardTipCents], [4000, 2000, 2000, 800]);
  assert.deepEqual(seen.tips, [{ percent: 15, cents: 600 }, { percent: 18, cents: 720 }, { percent: 20, cents: 800 }]);
  assert.deepEqual(seen.card, { brand: "visa", last4: "4242", mayCharge: true, why: null });
  assert.deepEqual(keys(seen.paid[0]), list("paymentId kind mode how cents tipCents refundedCents at"));
  assert.match(seen.paid[0].how, /^Visa ending 4242$/);
  const phone = (await byDesk(rig, cut(), "2027-01-05 11:00")).booking;
  const none = await checkout(rig, phone.id);
  assert.equal(none.card.mayCharge, false);
  assert.match(none.card.why, /no card on file/);
  await payRefused(rig, phone.id, "saved_card", {}, "not_allowed");
  await payRefused(rig, phone.id, "capture_hold", {}, "not_allowed");
  await rig.refused("admin.checkout.get", { bookingId: "bk_nope" }, "not_found", rig.staff);
  await rig.check();
});

test("extras: from the list at the list's price, or typed; the limits for staff", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await arrived(rig);
  const add = (args, who) => rig.call("admin.checkout.extra", Object.assign({ bookingId: row.id }, args), who || rig.staff);
  const idem = rig.idem();
  const one = await add({ id: "beard", idem });
  assert.deepEqual(keys(one.extras[0]), list("id itemId kind name cents qty totalCents"));
  assert.deepEqual([one.extras[0].name, one.extras[0].cents, one.dueCents], ["Beard trim", 1000, 3000]);
  assert.equal((await add({ id: "beard", idem })).extras.length, 1, "a double press adds it once");
  assert.equal((await add({ id: "beard", cents: 1 })).error.code, "bad_request", "nobody sets the price of something on the list");
  assert.equal((await add({ id: "nope" })).error.code, "not_found");
  assert.equal((await add({ name: "Free" })).error.code, "bad_request");
  assert.equal((await add({ name: "Zero", cents: 0 })).error.code, "bad_request");
  const over = await add({ name: "Wig", cents: 20001 });
  assert.equal(over.error.code, "not_allowed");
  assert.match(over.error.message, /Only the owner/);
  assert.equal((await add({ name: "Wig", cents: 20000 })).ok, true);
  assert.equal((await add({ name: "Comb", cents: 100 })).error.code, "not_allowed", "not in two steps either");
  assert.equal((await add({ name: "Sorry", cents: -500 })).error.code, "not_allowed");
  assert.equal((await add({ name: "Sorry", cents: -500 }, rig.owner)).ok, true);
  assert.equal((await add({ name: "Big", cents: 30000 }, rig.owner)).ok, true);
  assert.equal((await add({ name: "Too much", cents: -90000 }, rig.owner)).error.code, "bad_request");
  let seen = await checkout(rig, row.id);
  // 40 + 10 + 200 - 5 + 300 = 545, 20 paid.
  assert.deepEqual([seen.totalCents, seen.dueCents], [54500, 52500]);
  for (const extra of seen.extras.filter((entry) => entry.kind === "custom" && entry.cents !== -500)) seen = await rig.ok("admin.checkout.extra.remove", { bookingId: row.id, id: extra.id }, rig.staff);
  assert.equal(seen.dueCents, 2500);
  await rig.refused("admin.checkout.extra.remove", { bookingId: row.id, id: "ex_none" }, "not_found", rig.staff);
  await rig.check();
});

test("extras from the shelf take stock and tax, and give both back", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
  await rig.store.insert("stock", { id: "rolls", left: 6 });
  const row = (await byDesk(rig, line("dinner"), "2027-01-08 18:00", { partySize: 2, slot: { start: rig.at("2027-01-08 18:00"), resourceId: "t1" } })).booking;
  rig.clock.set("2027-01-08 18:30");
  await status(rig, row.id, "arrived");
  // Two tortas: 2600, and 7.75% of that is 201.5, so 202.
  const added = await rig.ok("admin.checkout.extra", { bookingId: row.id, id: "torta", qty: 2 }, rig.staff);
  assert.deepEqual([added.extrasCents, added.taxCents, added.totalCents, added.dueCents, added.extras.length], [2600, 202, 2802, 2802, 1]);
  assert.equal(added.tips.find((tip) => tip.percent === 10).cents, 260, "a tip is not taken on the tax");
  assert.equal((await rig.store.get("stock", "rolls")).left, 4);
  await rig.refused("admin.checkout.extra", { bookingId: row.id, id: "torta", qty: 5 }, "sold_out", rig.staff);
  const back = await rig.ok("admin.checkout.extra.remove", { bookingId: row.id, id: added.extras[0].id }, rig.staff);
  assert.deepEqual([back.dueCents, back.taxCents], [0, 0]);
  assert.equal((await rig.store.get("stock", "rolls")).left, 6);
  await rig.check();
});

test("a card that needs the bank becomes a pay link, and paying it settles the visit", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await arrived(rig);
  await swapCard(rig, row.id, "needsBank");
  const args = { bookingId: row.id, method: "saved_card", tipCents: 400, idem: rig.idem() };
  const tried = await rig.ok("admin.checkout.pay", args, rig.staff);
  assert.deepEqual(keys(tried), list("ok status message payment releasedCents checkout"));
  assert.deepEqual([tried.status, tried.checkout.dueCents, tried.checkout.link.cents], ["link_sent", 2000, 2400]);
  assert.match(tried.message, /The bank wants the customer to approve this payment\. Nothing was charged\. We sent the customer a pay link for \$24/);
  const twice = await rig.ok("admin.checkout.pay", args, rig.staff);
  assert.equal(twice.payment.id, tried.payment.id);
  await rig.sweep();
  assert.ok(rig.mail.some((mail) => mail.text.includes("#p=")));
  const token = /#p=([\w-]+)/.exec(tried.checkout.link.url)[1];
  const shown = await rig.ok("pay.link.start", { token, tipCents: 400 });
  await rig.pay(shown.payment || shown);
  const after = await checkout(rig, row.id);
  assert.deepEqual([after.dueCents, after.link], [0, null]);
  assert.deepEqual((await rig.ok("admin.today", {}, rig.staff)).alerts, []);
  await rig.check();
});

test("the limits on a card nobody is holding", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await arrived(rig);
  await payRefused(rig, row.id, "saved_card", { amountCents: 2001 }, "not_allowed");
  await payRefused(rig, row.id, "saved_card", { tipCents: 801 }, "not_allowed", rig.owner);
  const changed = await payRefused(rig, row.id, "saved_card", { expectCents: 1500 }, "conflict");
  assert.equal(changed.cents, 2000);
  assert.equal((await rig.rows("payments", { mode: "saved" })).length, 0, "nothing was asked of the card");
  const part = await pay(rig, row.id, "saved_card", { amountCents: 1500, tipCents: 500 });
  assert.equal(part.checkout.dueCents, 500);
  assert.match(part.message, /\$5 is still due/);
  await payRefused(rig, row.id, "saved_card", { tipCents: 301 }, "not_allowed");       // 5 + 3.01 is more than 20% of 40
  await pay(rig, row.id, "saved_card", { tipCents: 300 });
  await payRefused(rig, row.id, "saved_card", {}, "not_allowed");
  await payRefused(rig, row.id, "cash", {}, "not_allowed");
  const tip = await pay(rig, row.id, "cash", { tipCents: 200 });
  assert.equal(tip.payment.kind, "tip");
  assert.equal(tip.checkout.dueCents, 0);
  await rig.check();
});

test("pressed twice, or by two people at once, a card is charged once", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await arrived(rig);
  const args = { bookingId: row.id, method: "saved_card", tipCents: 200, idem: rig.idem() };
  const both = await Promise.all([rig.call("admin.checkout.pay", args, rig.staff), rig.call("admin.checkout.pay", args, rig.staff)]);
  assert.ok(both.some((answer) => answer.ok));
  for (const answer of both) if (!answer.ok) assert.equal(answer.error.code, "not_ready");
  const again = await rig.ok("admin.checkout.pay", args, rig.staff);
  assert.equal(again.payment.capturedCents, 2200);
  const other = await rig.call("admin.checkout.pay", Object.assign({}, args, { tipCents: 300 }), rig.staff);
  assert.equal(other.error.code, "conflict");
  assert.equal((await rig.rows("payments", { mode: "saved" })).length, 1);

  const next = await online(rig, cut(), "2027-01-05 12:00", { resourceId: "ana" });
  const two = await Promise.all([1, 2].map(() => rig.call("admin.checkout.pay", { bookingId: next.id, method: "saved_card", idem: rig.idem() }, rig.staff)));
  assert.equal(two.filter((answer) => answer.ok && answer.status === "paid").length, 1);
  assert.equal((await rig.rows("payments", { booking_id: next.id, mode: "saved", status: "succeeded" })).length, 1);

  // Cash as well: the drawer has it once.
  const third = (await byDesk(rig, cut(), "2027-01-05 13:00")).booking;
  const cash = { bookingId: third.id, method: "cash", idem: rig.idem() };
  await rig.ok("admin.checkout.pay", cash, rig.staff);
  await rig.ok("admin.checkout.pay", cash, rig.staff);
  assert.equal((await rig.rows("payments", { booking_id: third.id })).length, 1);
  await rig.check();
});

test("the server stopped between asking and hearing back: a second press never charges again", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await arrived(rig);
  const args = { bookingId: row.id, method: "saved_card", idem: rig.idem() };
  const charge = globalThis.CoreOps.pay.charge;
  globalThis.CoreOps.pay.charge = async (...given) => { await charge(...given); throw new Error("the server stopped"); };
  try {
    assert.equal((await rig.call("admin.checkout.pay", args, rig.staff)).error.code, "server");
  } finally {
    globalThis.CoreOps.pay.charge = charge;
  }
  rig.logged.length = 0;
  const second = await rig.call("admin.checkout.pay", args, rig.staff);
  assert.equal(second.ok, false);
  await payRefused(rig, row.id, "saved_card", {}, "not_allowed");
  assert.equal((await rig.rows("payments", { mode: "saved" })).length, 1);
  assert.equal((await checkout(rig, row.id)).dueCents, 0);
  await rig.check();
});

test("a gift card pays what it has, and never the tip; a pay link is sent once", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = (await byDesk(rig, cut(), "2027-01-05 10:00")).booking;
  const card = await giftCard(rig, 1500);
  await payRefused(rig, row.id, "gift", {}, "bad_request");
  await payRefused(rig, row.id, "gift", { code: card.code, tipCents: 100 }, "bad_request");
  await payRefused(rig, row.id, "gift", { code: "AAAABBBBCCCCDDDD" }, "gift_invalid");
  const args = { bookingId: row.id, method: "gift", code: card.code, idem: rig.idem() };
  assert.equal((await rig.ok("admin.checkout.pay", args, rig.staff)).checkout.dueCents, 2500);
  assert.equal((await rig.ok("admin.checkout.pay", args, rig.staff)).checkout.dueCents, 2500);
  await payRefused(rig, row.id, "gift", { code: card.code }, "gift_empty");
  const sent = await pay(rig, row.id, "link", {});
  assert.deepEqual([sent.status, sent.checkout.link.cents], ["link_sent", 2500]);
  await pay(rig, row.id, "link", {});
  assert.equal((await rig.rows("messages", { template: "payment_link" })).length, 1);
  // Paid in cash after all: the link asks for nothing any more.
  const cash = await pay(rig, row.id, "cash", {});
  assert.equal(cash.checkout.link, null);
  await rig.sweep();
  await rig.check();
});

test("nothing can be paid on a booking that is over", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-06 10:00", { resourceId: "ana" });
  await rig.ok("admin.booking.cancel", { id: row.id, by: "shop" }, rig.staff);
  for (const method of ["saved_card", "cash", "link"]) await payRefused(rig, row.id, method, {}, "not_allowed");
  await rig.refused("admin.checkout.extra", { bookingId: row.id, id: "beard" }, "not_allowed", rig.staff);
  const seen = await checkout(rig, row.id);
  assert.deepEqual([seen.dueCents, seen.card.mayCharge, seen.tips], [0, false, []]);
  await rig.check();
});

/* ---------- the words, and the record of who did what ---------- */

test("two people correct different answers of one booking at once: both count", async () => {
  const shop = spa();
  shop.services.find((one) => one.id === "massage").questions.push({ id: "oil", label: "Which oil?", type: "choice", choices: ["Plain", "Lavender"], required: false });
  const rig = await start(shop, { at: "2027-01-04 09:00" });
  const row = await online(rig, line("massage", { variants: { length: "60" } }), "2027-01-04 12:00", { resourceId: "mia", args: { answers: { pressure: "Firm", oil: "Plain" } } });
  const edit = (answers, who, ctx) => rig.call("admin.booking.edit", { id: row.id, answers }, who, ctx);
  const other = () => edit({ oil: "Lavender" }, rig.owner);
  assert.equal((await edit({ pressure: "Light" }, rig.staff, meanwhile(rig, other))).ok, true);
  assert.deepEqual((await booking(rig, row.id)).answers, { pressure: "Light", oil: "Lavender" });
});

test("money given back after the visit is not owed again, unless the owner says so", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  const row = await online(rig, cut(), "2027-01-06 10:00", { resourceId: "ana" });
  rig.clock.set("2027-01-06 10:40");
  // $40: the $20 deposit, and $20 with a $4 tip on the card at the chair.
  const paid = await pay(rig, row.id, "saved_card", { tipCents: 400 });
  await status(rig, row.id, "done");
  const owed = async () => {
    const day = await rig.ok("admin.today", {}, rig.staff);
    const texts = alertsOf(day, "balance_due").map((entry) => entry.text);
    return [(await checkout(rig, row.id)).dueCents, day.bookings.find((one) => one.id === row.id).dueCents, texts];
  };
  assert.deepEqual(await owed(), [0, 0, []]);
  await rig.ok("admin.refund", { paymentId: paid.payment.id, amountCents: 1000, reason: "One side was uneven", idem: rig.idem() }, rig.owner);
  assert.deepEqual(await owed(), [0, 0, []]);
  assert.equal((await checkout(rig, row.id)).paid.find((one) => one.paymentId === paid.payment.id).refundedCents, 1000);
  await payRefused(rig, row.id, "cash", {}, "not_allowed");
  await rig.refused("admin.booking.send", { id: row.id, what: "pay" }, "not_allowed", rig.staff);
  // The other $20 went to the wrong card. They pay it again in cash.
  const deposit = (await rig.rows("payments", { booking_id: row.id, kind: "deposit" }))[0];
  await rig.ok("admin.refund", { paymentId: deposit.id, amountCents: 2000, reason: "Wrong card", stillOwed: true, idem: rig.idem() }, rig.owner);
  assert.deepEqual(await owed(), [2000, 2000, ["Pat Sample A still owes $20."]]);
  assert.equal((await pay(rig, row.id, "cash")).status, "paid");
  assert.deepEqual(await owed(), [0, 0, []]);
  await rig.check();
});

test("a refund the bank sends back: the desk, the visit, the owner's Money and the customer all say the same", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana" });
  const deposit = (await rig.rows("payments", { booking_id: row.id, kind: "deposit" }))[0];
  const range = { from: "2027-01-03", to: "2027-01-31" };
  const seen = async () => {
    const [money, list, visit, me] = [
      await rig.ok("admin.money", range, rig.owner), await rig.ok("admin.payments", range, rig.owner),
      await rig.ok("admin.booking.get", { id: row.id }, rig.staff), await rig.ok("account.me", {}, await rig.asClient(row.contact.email))
    ];
    return {
      refunds: money.refundsCents, taken: money.takenCents,
      listed: list.rows.find((one) => one.id === deposit.id).refundedCents,
      visit: visit.payments.find((one) => one.id === deposit.id).refundedCents,
      receipts: me.receipts.map((one) => [one.what, one.cents]), timeline: visit.timeline.map((one) => one.text)
    };
  };
  const before = await seen();
  await rig.ok("admin.booking.cancel", { id: row.id, by: "shop" }, rig.staff);
  const given = await seen();
  assert.deepEqual([given.refunds, given.listed, given.visit], [2000, 2000, 2000]);
  assert.equal(given.receipts.length, before.receipts.length + 1);

  rig.clock.forward("5d");
  const refund = (await rig.rows("refunds"))[0];
  await rig.gateway.failRefund(refund.refund_ref);
  for (const type of ["refund.updated", "refund.failed"]) await rig.call("sys.event", { id: "evt_" + type, type, intentId: deposit.intent_id }, rig.system);
  const now = await seen();
  assert.deepEqual([now.refunds, now.taken, now.listed, now.visit, now.receipts], [0, before.taken, 0, 0, before.receipts]);
  // The story keeps both: it was sent, and it came back.
  assert.ok(now.timeline.some((text) => text === "Refunded $20"), now.timeline.join(" | "));
  assert.match(now.timeline[now.timeline.length - 1], /^The \$20 refund did not arrive: the customer's bank sent it back/);

  let day = await rig.ok("admin.today", {}, rig.staff);
  assert.deepEqual(alertsOf(day, "refund_returned").map((one) => [one.bookingId, one.paymentId]), [[row.id, deposit.id]]);
  assert.match(alertsOf(day, "refund_returned")[0].text, /^A refund of \$20 for Pat Sample A did not arrive\. .*cash/);
  // The customer has a new card, and the owner sends it once more.
  await rig.ok("admin.refund", { paymentId: deposit.id, reason: "New card", idem: rig.idem() }, rig.owner);
  day = await rig.ok("admin.today", {}, rig.staff);
  assert.deepEqual(alertsOf(day, "refund_returned"), []);
  assert.equal((await seen()).refunds, 2000);
  await rig.check();
});

test("a cancellation whose refund the shop's balance does not cover yet: the desk reads that, and the customer does not", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana" });
  await rig.gateway.lowBalance(true);
  const done = await rig.ok("admin.booking.cancel", { id: row.id, by: "shop" }, rig.staff);
  assert.equal(done.money.text, "Refunded $20. Stripe is holding this refund until your balance covers it. It goes out by itself with your next payments.");
  const day = await rig.ok("admin.today", {}, rig.staff);
  assert.deepEqual(alertsOf(day, "refund_waiting").map((one) => [one.bookingId, one.text.slice(0, 33)]), [[row.id, "A refund of $20 for Pat Sample A."]]);
  await rig.sweep();
  const sent = rig.mail.filter((one) => one.to === row.contact.email);
  assert.ok(sent.length > 0 && !sent.some((one) => /stripe|your balance/i.test(one.text)));
  await rig.check();
});

test("a tip paid on its own: the sum is shown before the button, and it goes back with the visit's money", async () => {
  const rig = await start(barber(), { at: "2027-01-03 09:00" });
  const row = await online(rig, cut(), "2027-01-05 10:00", { resourceId: "ana" });
  await pay(rig, row.id, "saved_card", {});                                                     // $20 deposit, $20 now
  assert.equal((await pay(rig, row.id, "cash", { tipCents: 500 })).payment.kind, "tip");
  rig.clock.set("2027-01-04 12:00");                                                            // late: the fee is $20
  const asked = { id: row.id, by: "client" };
  const preview = await rig.ok("admin.booking.cancel", Object.assign({ preview: true }, asked), rig.staff);
  assert.deepEqual([preview.outcome.feeCents, preview.outcome.refundCents], [2000, 2500]);
  assert.match(preview.outcome.sentence, /\$25/);
  const done = await rig.ok("admin.booking.cancel", asked, rig.staff);
  assert.equal(done.outcome.sentence, preview.outcome.sentence);
  assert.equal(done.money.refundedCents, 2500);
  assert.deepEqual(await rig.ok("admin.booking.cancel", asked, rig.staff), done);
  await rig.check();
});

/* ---------- two people behind one counter ---------- */

/* What a press sees when somebody else does something at the worst moment: after it has looked, before it writes. */
function meanwhile(rig, other) {
  let done = false;
  const tx = async (fn) => {
    if (!done) { done = true; await other(); }
    return rig.store.tx(fn);
  };
  return { store: Object.assign({}, rig.store, { tx }) };
}

test("two people press at once: the second one's press is checked against what the first one did", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  const other = await rig.asStaff("staff", "Tess");
  const at = (time, more) => online(rig, cut(), "2027-01-07 " + time, Object.assign({ resourceId: "ana" }, more));
  const press = (name, args, auth, first) => rig.call(name, args, auth, meanwhile(rig, first));
  const [both, undone, missed, near, free] = [await at("10:00"), await at("10:30"), await at("11:00"), await at("15:00"), await at("15:30")];
  rig.clock.set("2027-01-07 11:20");

  // The same button twice is no mistake.
  const arrive = { id: both.id, status: "arrived" };
  assert.equal((await press("admin.booking.status", arrive, rig.staff, () => status(rig, both.id, "arrived", other))).ok, true);
  assert.equal((await rig.rows("audit", { target: both.id, action: "booking.status" })).length, 1);
  // Set back by one, finished by the other: finishing works from either.
  await status(rig, undone.id, "arrived");
  assert.equal((await press("admin.booking.status", { id: undone.id, status: "done" }, rig.staff, () => status(rig, undone.id, "confirmed", other))).ok, true);
  // $20 deposit. $20 in cash comes in while someone marks them as not here: only the $20 fee stays.
  const gone = await press("admin.booking.noShow", { id: missed.id }, rig.staff, () => pay(rig, missed.id, "cash", {}, other));
  assert.deepEqual([gone.ok, gone.outcome.feeCents, gone.outcome.refundCents, gone.money.refundedCents, gone.money.chargedCents], [true, 2000, 2000, 2000, 0]);

  // Moved to another day by one while the other cancels for the customer and saw a $20 fee.
  const args = (row, more) => Object.assign({ id: row.id, by: "client" }, more);
  assert.equal((await rig.ok("admin.booking.cancel", args(near, { preview: true }), rig.staff)).outcome.feeCents, 2000);
  const away = (row, to) => () => rig.ok("admin.booking.move", { id: row.id, slot: { start: rig.at(to), resourceId: "ana" } }, other);
  const changed = await press("admin.booking.cancel", args(near, { expectCents: 2000 }), rig.staff, away(near, "2027-01-12 15:00"));
  assert.deepEqual([changed.error.code, changed.error.cents, (await booking(rig, near.id)).status], ["conflict", 0, "confirmed"]);
  // And closer: letting the fee go is the owner's, also when there was none a second ago.
  await away(free, "2027-01-12 15:30")();
  rig.clock.forward("1m");
  const row = await booking(rig, free.id);
  const late = await press("admin.booking.cancel", args(free, { fee: "none" }), rig.staff, async () => {
    rig.clock.set("2027-01-12 10:00");
    assert.equal((await booking(rig, row.id)).status, "confirmed");
  });
  assert.equal(late.error.code, "not_allowed");
  assert.match(late.error.message, /^Only the owner can let the \$20 late fee go\.$/);
  // Cancelled by one, moved by the other: a sentence that says what happened.
  rig.clock.set("2027-01-12 10:01");
  const no = await press("admin.booking.move", { id: free.id, slot: { start: rig.at("2027-01-14 10:00"), resourceId: "ana" } }, rig.staff, () => rig.ok("admin.booking.cancel", { id: free.id, by: "shop" }, other));
  assert.match(no.error.message, /cancelled/);
  await rig.check();
});

/* A row of numbers that looks random and is the same every time. */
function dice(seed) {
  let state = seed;
  const below = (n) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * n);
  };
  return { below, of: (list) => list[below(list.length)] };
}

/* Forty visits in four chairs on one Saturday, one every 45 minutes: booked on the site with a deposit or a card,
   or by the desk without payment, with cash or with a pay link. */
async function fullSaturday() {
  const shop = barber();
  for (const name of ["Cam", "Dee"]) shop.resources.push({ id: name.toLowerCase(), kind: "staff", name, services: ["cut", "kids"] });
  const rig = await startPg(shop, { at: "2027-01-06 09:00" });
  const chairs = shop.resources.map((chair) => chair.id);
  const ids = [];
  for (let n = 0; n < 40; n += 1) {
    const start = rig.at("2027-01-09 08:00") + Math.floor(n / 4) * 45 * MINUTE;
    const lines = n % 8 === 0 ? line("shave") : n % 5 === 3 ? line("kids") : cut();
    const args = { lines, slot: { start, resourceId: chairs[n % 4] }, client: rig.someone(), idem: rig.idem() };
    rig.ip = "203.0.113." + (n + 1);
    if (n % 3 === 2) {
      ids.push((await rig.ok("admin.booking.new", Object.assign(args, { pay: ["none", "cash", "link"][((n - 2) / 3) % 3] }), rig.staff)).booking.id);
      continue;
    }
    const made = await rig.ok("book.start", Object.assign(args, { agreed: true }));
    if (made.payment) await rig.pay(made.payment);
    ids.push((await rig.rows("bookings", { ref: made.booking.ref }))[0].id);
  }
  return { rig, ids, chairs };
}

test("a Saturday with 40 visits and two people pressing buttons on the same ones at once, on Postgres", async () => {
  const { rig, ids, chairs } = await fullSaturday();
  const roll = dice(20270109);
  const press = (name, args, who) => rig.call(name, args, who);
  const taking = (method) => (id, who) => press("admin.checkout.pay", { bookingId: id, method, tipCents: method === "link" ? 0 : roll.of([0, 400]), idem: rig.idem() }, who);
  const to = (value) => (id, who) => press("admin.booking.status", { id, status: value }, who);
  const cancel = (by) => (id, who) => press("admin.booking.cancel", { id, by }, who);
  const buttons = {
    arrived: to("arrived"), done: to("done"), undo: to("confirmed"), cash: taking("cash"), card: taking("saved_card"), link: taking("link"),
    shop: cancel("shop"), client: cancel("client"), noShow: (id, who) => press("admin.booking.noShow", { id }, who),
    move: (id, who) => press("admin.booking.move", { id, slot: { start: rig.at("2027-01-09 14:00") + roll.below(24) * 5 * MINUTE, resourceId: roll.of(chairs) } }, who),
    later: (id, who) => press("admin.booking.move", { id, slot: { start: rig.at("2027-01-13 13:00") + roll.below(16) * 15 * MINUTE } }, who),
    beard: (id, who) => press("admin.checkout.extra", { bookingId: id, id: "beard" }, who)
  };
  // What a person reads when it does not go through. Anything else is a sentence nobody has looked at.
  const PLAIN = [
    /^This (?:booking is cancelled|booking is marked as a no-show|customer has arrived|customer has not arrived yet|visit is finished)\.$/,
    /^Nothing is due any more\.$/, /^This visit is over, so it can not be cancelled\.$/, /^We are closed then\. Pick another time\.$/,
    /^That visit has not started yet\. It is at (?:Sat, Jan 9|Wed, Jan 13) at /, /^That visit is on Wed, Jan 13\. Move it first if they are here now\.$/,
    /^That time was just taken\. Here (?:are the next (?:two|three)|is the next one)\.$/,
    /^There is no card on file for this booking\. Send a pay link instead\.$/, /^The most that can be added as a tip on this card is \$/, /^No more tip can be added on this card\./,
    /^That is more than what is still due/
  ];
  rig.clock.set("2027-01-09 12:05");
  const refused = [];
  for (let round = 0; round < 3; round += 1) {
    const both = async (id) => {
      const names = [roll.of(Object.keys(buttons)), roll.of(Object.keys(buttons))];
      const answers = await Promise.all(names.map((name, i) => buttons[name](id, i ? rig.owner : rig.staff)));
      answers.forEach((answer, i) => { if (!answer.ok) refused.push([names.join(" and ") + ", " + names[i], answer.error]); });
    };
    // Four visits next to each other at a time, so the chairs are fought over as well.
    for (let n = 0; n < ids.length; n += 4) await Promise.all(ids.slice(n, n + 4).map(both));
    rig.clock.forward("70m");
  }
  for (const [what, error] of refused) assert.ok(PLAIN.some((words) => words.test(error.message)), what + ": " + error.code + " " + error.message);
  assert.ok(refused.length > 30, "people did get in each other's way");
  rig.clock.forward("11m");
  await rig.sweep();

  // The books. A visit that is on was not paid twice, one that is off left the shop its fee and nothing more.
  const seen = new Set();
  for (const id of ids) {
    const row = await booking(rig, id);
    const payments = await rig.rows("payments", { booking_id: id });
    const sums = globalThis.CoreEngine.due(row, payments);
    const taken = payments.filter((one) => one.status === "succeeded");
    const kept = taken.reduce((total, one) => total + one.captured_cents - one.refunded_cents, 0);
    const tips = taken.reduce((total, one) => total + one.tip_cents, 0);
    const name = row.ref + " " + row.status + " " + JSON.stringify(taken.map((one) => [one.kind, one.mode, one.captured_cents, one.refunded_cents]));
    seen.add(row.status);
    if (["cancelled", "no_show"].includes(row.status)) {
      const ownTips = taken.filter((one) => one.kind === "tip").reduce((total, one) => total + one.captured_cents, 0);
      assert.ok(kept <= row.quote.outcome.feeCents + ownTips, name + " for a fee of " + row.quote.outcome.feeCents);
      assert.ok(taken.filter((one) => one.kind.startsWith("fee_")).length <= 1, name);
      assert.ok(!payments.some((one) => ["processing", "authorized"].includes(one.status)), name);
    } else assert.equal(kept - tips + sums.dueCents, sums.totalCents, name);
    assert.ok((await rig.rows("audit", { target: id, action: "admin.booking.cancel" })).length || row.status !== "cancelled", name);
  }
  assert.ok(seen.size >= 4, "every kind of end was there: " + [...seen]);
  const { totals } = await rig.ok("admin.today", { date: "2027-01-09" }, rig.owner);
  const today = (await rig.rows("payments", { status: "succeeded" })).filter((one) => one.settled_at >= rig.at("2027-01-09 00:00"));
  assert.deepEqual([totals.takenCents, totals.tipsCents], [
    today.reduce((total, one) => total + one.captured_cents - one.tip_cents, 0), today.reduce((total, one) => total + one.tip_cents, 0)
  ]);
  await rig.check();
});

test("everything that changes something is written down, and the words are plain", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  const row = (await byDesk(rig, cut(), "2027-01-05 10:00")).booking;
  await status(rig, row.id, "arrived");
  await pay(rig, row.id, "cash", {});
  const actions = (await rig.rows("audit", { staff_id: rig.staff.staff.id })).map((mark) => mark.action);
  for (const action of ["admin.booking.new", "admin.booking.status", "admin.checkout.pay", "booking.made", "booking.status"]) assert.ok(actions.includes(action), action);
  const answers = JSON.stringify([
    await rig.ok("admin.today", {}, rig.owner), await rig.ok("admin.booking.get", { id: row.id }, rig.owner), await checkout(rig, row.id)
  ]);
  assert.ok(!/[\u2013\u2014!]/.test(answers), "no long dashes, no exclamation marks");
  await rig.check();
});
