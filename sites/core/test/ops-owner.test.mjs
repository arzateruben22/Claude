/* The owner's tools (ops-owner.js): refunds and fees, prices and settings, the money
   report, the lists, the people, and what is connected.

     node --test sites/core/test/ops-owner.test.mjs */

import assert from "node:assert/strict";
import test from "node:test";
import { start } from "./harness.mjs";
import { quick } from "./pace.mjs";
import { all, barber, carcare, restaurant, spa } from "./shops.mjs";

const DAY = 24 * 60 * 60 * 1000;
const Ops = () => globalThis.CoreOps;
const Engine = () => globalThis.CoreEngine;

const PARTS = ["salesCents", "taxCents", "tipsCents", "feesCents", "soldCents", "refundsCents", "netCents"];
const total = (rows, name) => rows.reduce((sum, row) => sum + row[name], 0);

/* The config after what is saved, the way core.js and http.mjs make it for every request. */
async function fresh(rig) {
  return { config: Ops().configFrom(rig.shop, await rig.store.get("shops", rig.shop.id)) };
}

async function save(rig, change) {
  return rig.ok("admin.catalog.save", change, rig.owner, await fresh(rig));
}

function assertAddsUp(report) {
  for (const list of ["byDay", "byHour", "byMethod", "byResource"]) {
    for (const name of PARTS) assert.equal(total(report[list], name), report[name], list + " adds up to " + name);
  }
  const back = report.refunded;
  assert.equal(total(report.byLine, "cents"), report.salesCents + report.feesCents + report.soldCents, "byLine adds up to what was sold");
  assert.equal(total(report.byLine, "refundsCents"), back.salesCents + back.feesCents + back.soldCents, "byLine adds up to what went back");
  assert.equal(Object.values(back).reduce((sum, cents) => sum + cents, 0), report.refundsCents, "the parts of the refunds add up");
  assert.equal(report.takenCents, report.salesCents + report.taxCents + report.tipsCents + report.feesCents + report.soldCents, "all that came in");
  assert.equal(report.netCents, report.salesCents + report.feesCents - back.salesCents - back.feesCents, "net");
}

async function money(rig, from, to) {
  const report = await rig.ok("admin.money", { from, to }, rig.owner);
  assertAddsUp(report);
  return report;
}

/* ---------- rows made by hand, for days whose answer is worked out in the comments ---------- */

let made = 0;

async function visit(rig, when, more) {
  made += 1;
  const options = Object.assign({ cents: 4000, tax: 0, tip: 0, resource: "ana", status: "done", service: "cut", extras: [] }, more);
  const start_at = rig.at(when);
  const row = {
    ref: "B" + String(made).padStart(5, "0"), status: options.status, mode: "appointment", start_at, end_at: start_at + 30 * 60000, resource_id: options.resource,
    contact: { name: "Pat Sample", email: "pat@example.com", phone: null }, lines: [{ id: options.service, qty: 1 }], extras: options.extras, manage_hash: "hash" + made,
    quote: {
      ok: true, kind: "booking", lines: [{ id: options.service, name: "Haircut", qty: 1, unitCents: options.cents, totalCents: options.cents }],
      subtotalCents: options.cents, discountCents: 0, taxCents: options.tax, tipCents: options.tip, totalCents: options.cents + options.tax + options.tip,
      creditCents: options.credit || 0, policy: { type: "none" }
    }
  };
  if (["cancelled", "no_show"].includes(options.status)) row.cancelled_at = start_at;
  const booking = await rig.store.insert("bookings", row);
  if (["pending", "confirmed", "arrived", "done"].includes(row.status)) {
    await rig.store.insert("reservations", { booking_id: booking.id, resource_id: row.resource_id, start_at, end_at: row.end_at, exclusive: false, capacity: 9 });
  }
  return booking;
}

async function paid(rig, when, cents, more) {
  return rig.store.insert("payments", Object.assign({
    kind: "balance", mode: "saved", status: "succeeded", amount_cents: cents, captured_cents: cents, settled_at: rig.at(when), created_at: rig.at(when), sample: true
  }, more));
}

async function refunded(rig, when, payment, cents) {
  await rig.store.insert("refunds", { payment_id: payment.id, amount_cents: cents, status: "succeeded", created_at: rig.at(when) });
  return rig.store.bump("payments", payment.id, "refunded_cents", cents);
}

async function sold(rig, kind, cents, detail) {
  made += 1;
  return rig.store.insert("purchases", {
    kind, status: "paid", contact: { name: "Gil Sample", email: "gil@example.com" }, detail: detail || {}, token_hash: "token" + made,
    quote: { ok: true, kind, lines: [{ id: kind, name: { gift: "Gift card", pack: "Five haircuts", plan: "Monthly", code: "Best wash" }[kind], qty: 1, unitCents: cents, totalCents: cents }], subtotalCents: cents, taxCents: 0, tipCents: 0, totalCents: cents }
  });
}

/* ====================================================================
   Refunds
   ==================================================================== */

async function deposit(rig, when) {
  const start = await rig.ok("book.start", {
    lines: [{ id: "cut" }], slot: { start: rig.at(when || "2027-01-08 10:00"), resourceId: "ana" }, client: rig.someone(), agreed: true, idem: rig.idem()
  });
  assert.equal((await rig.pay(start.payment)).ok, true);
  return { booking: start.booking, token: start.token, payment: (await rig.rows("payments", { id: start.payment.id }))[0] };
}

test("a refund: all of it when no amount is given, a part, and never more than is left", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  assert.equal(one.payment.amount_cents, 2000);
  const part = await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 500, reason: "A shorter cut", idem: rig.idem() }, rig.owner);
  assert.equal(part.refundedCents, 500);
  assert.equal(part.leftCents, 1500);
  assert.equal(part.refund.amountCents, 500);
  assert.match(part.message, /^\$5 is on its way back to the card ending in \d{4}\./);
  const error = await rig.refused("admin.refund", { paymentId: one.payment.id, amountCents: 1501, idem: rig.idem() }, "not_allowed", rig.owner);
  assert.equal(error.message, "Only $15 of this payment is left to refund.");
  const rest = await rig.ok("admin.refund", { paymentId: one.payment.id, idem: rig.idem() }, rig.owner);
  assert.equal(rest.refundedCents, 1500);
  assert.equal(rest.leftCents, 0);
  assert.match((await rig.refused("admin.refund", { paymentId: one.payment.id, idem: rig.idem() }, "not_allowed", rig.owner)).message, /already refunded in full/);
  await rig.check();
});

test("a refund pressed twice goes back once, with and without a key", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  const args = { paymentId: one.payment.id, amountCents: 700, idem: rig.idem() };
  const [first, second] = await Promise.all([rig.call("admin.refund", args, rig.owner), rig.call("admin.refund", args, rig.owner)]);
  assert.ok(first.ok || second.ok);
  const again = await rig.ok("admin.refund", args, rig.owner);
  assert.equal(again.refundedCents, 700);
  assert.equal((await rig.rows("refunds")).length, 1);
  const other = await rig.refused("admin.refund", Object.assign({}, args, { amountCents: 800 }), "conflict", rig.owner);
  assert.equal(other.field, "idem");

  await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 300 }, rig.owner);
  await rig.refused("admin.refund", { paymentId: one.payment.id, amountCents: 300 }, "conflict", rig.owner);
  rig.clock.forward("1m");
  await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 300 }, rig.owner);
  assert.equal((await rig.store.get("payments", one.payment.id)).refunded_cents, 1300);
  await rig.check();
});

test("a refund that was refused may be tried again with the same key", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  const args = { paymentId: one.payment.id, amountCents: 700, expectCents: 900, idem: rig.idem() };
  const error = await rig.refused("admin.refund", args, "conflict", rig.owner);
  assert.equal(error.cents, 2000);
  assert.equal((await rig.rows("refunds")).length, 0);
  await rig.ok("admin.refund", Object.assign({}, args, { expectCents: 700 }), rig.owner);
  assert.equal((await rig.rows("refunds")).length, 1);
  await rig.check();
});

test("cash is given back in cash, and a reader has to be told by hand", async () => {
  const rig = await start(barber());
  const booking = await visit(rig, "2027-01-05 10:00");
  const row = (mode) => rig.store.tx((tx) => Ops().pay.record(rig.ctx(rig.owner), tx, { kind: "balance", mode, amountCents: 2000, booking_id: booking.id }));
  const cash = await rig.ok("admin.refund", { paymentId: (await row("cash")).id, idem: rig.idem() }, rig.owner);
  assert.equal(cash.message, "Give $20 back in cash. It is written down as given back.");
  assert.equal(cash.refund.status, "succeeded");
  const reader = await rig.ok("admin.refund", { paymentId: (await row("reader")).id, idem: rig.idem() }, rig.owner);
  assert.match(reader.message, /Refund it on the card reader too/);
});

test("a hold, an open payment and a disputed one can not be refunded, and only the owner may refund", async () => {
  const rig = await start(barber());
  const row = (more) => paid(rig, "2027-01-05 08:00", 1000, more);
  assert.match((await rig.refused("admin.refund", { paymentId: (await row({ status: "authorized", mode: "hold" })).id }, "not_allowed", rig.owner)).message, /Release the hold instead/);
  await rig.refused("admin.refund", { paymentId: (await row({ status: "open" })).id }, "not_allowed", rig.owner);
  await rig.refused("admin.refund", { paymentId: (await row({ mode: "setup" })).id }, "not_allowed", rig.owner);
  assert.match((await rig.refused("admin.refund", { paymentId: (await row({ disputed: true })).id }, "not_allowed", rig.owner)).message, /bank/);
  await rig.refused("admin.refund", { paymentId: "py_nothing" }, "not_found", rig.owner);
  await rig.refused("admin.refund", { paymentId: (await row()).id }, "not_allowed", rig.staff);
  await rig.refused("admin.refund", { paymentId: (await row()).id, amountCents: 0 }, "bad_request", rig.owner);
});

test("a gift card that was partly used: only what is left goes back, and the card is worth that much less", async () => {
  const rig = await start(barber());
  const gift = await rig.ok("gift.start", { amountCents: 5000, to: { name: "Ria", email: "ria@example.com" }, from: { name: "Gil", email: "gil@example.com" }, idem: rig.idem() });
  assert.equal((await rig.pay(gift.payment)).ok, true);
  const voucher = (await rig.rows("vouchers"))[0];
  const code = (await Ops().voucherCode(rig.ctx(), voucher)).code;
  await rig.ok("admin.voucher.redeem", { code, amountCents: 1800, idem: rig.idem() }, rig.staff);
  const back = await rig.ok("admin.refund", { paymentId: gift.payment.id, idem: rig.idem() }, rig.owner);
  assert.equal(back.askedCents, 5000);
  assert.equal(back.refundedCents, 3200);
  assert.match(back.message, /^Part of this gift card was used already, so \$32 goes back and not \$50\./);
  assert.equal((await rig.store.get("vouchers", voucher.id)).balance_cents, 0);
  assert.match((await rig.refused("admin.refund", { paymentId: gift.payment.id, idem: rig.idem() }, "not_allowed", rig.owner)).message, /was used/);
  await rig.check();
});

test("a refund the payment service refuses puts the value back on the gift card", async () => {
  const rig = await start(barber());
  const gift = await rig.ok("gift.start", { amountCents: 5000, to: { name: "Ria" }, from: { name: "Gil", email: "gil@example.com" }, idem: rig.idem() });
  await rig.pay(gift.payment);
  const real = rig.gateway.refund;
  rig.gateway.refund = async () => { throw Object.assign(new Error("refused"), { code: "refund_refused", refused: true, status: 400, declined: true }); };
  const answer = await rig.call("admin.refund", { paymentId: gift.payment.id, idem: rig.idem() }, rig.owner);
  rig.gateway.refund = real;
  const voucher = (await rig.rows("vouchers"))[0];
  const failed = (await rig.rows("refunds"))[0].status === "failed";
  // Refused for good: the card is whole again. Not sure yet: the refund waits, and so does the value.
  assert.equal(voucher.balance_cents, failed ? 5000 : 0);
  assert.equal(answer.ok, !failed);
});

/* What Stripe tells us about a refund, twice, as it does. */
let news = 0;
async function told(rig, paymentId, type) {
  const row = await rig.store.get("payments", paymentId);
  for (let n = 0; n < 2; n += 1) await rig.ok("sys.event", { id: "evt_owner_" + (news += 1), type: type || "refund.failed", intentId: row.intent_id }, rig.system);
}

/* Our books against the gateway's, with what the owner gave back by hand taken into account. */
async function handChecked(rig, paymentId) {
  const row = await rig.store.get("payments", paymentId);
  const byHand = (await rig.rows("refunds", { payment_id: paymentId })).filter((one) => String(one.refund_ref).startsWith("by_hand:")).reduce((sum, one) => sum + one.amount_cents, 0);
  assert.equal(row.refunded_cents - byHand, (await rig.gateway.get(row.intent_id)).refundedCents);
  assert.ok(row.refunded_cents <= row.captured_cents);
}

const notices = async (rig, kind) => (await rig.ok("admin.today", {}, rig.owner)).alerts.filter((one) => one.kind === kind);

test("the same press again after the refund came back does not send it a second time", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  const args = { paymentId: one.payment.id, amountCents: 1000, reason: "x", idem: rig.idem() };
  await rig.ok("admin.refund", args, rig.owner);
  const [refund] = await rig.rows("refunds");
  rig.clock.forward("2h");
  await rig.gateway.failRefund(refund.refund_ref);
  await told(rig, one.payment.id);
  for (let n = 0; n < 2; n += 1) {
    const again = await rig.ok("admin.refund", args, rig.owner);
    assert.deepEqual([again.refund.id, again.refund.status, again.refund.returned, again.refundedCents, again.leftCents], [refund.id, "failed", true, 0, 2000]);
    assert.equal(again.message, "This refund of $10 did not arrive. The customer's bank sent it back, so the money is with you again. Give it back another way, in cash or by hand, or start a new refund.");
  }
  assert.equal((await rig.rows("refunds")).length, 1);
  // A press of its own sends it, and pressing that one twice sends it once.
  const next = Object.assign({}, args, { idem: rig.idem() });
  assert.equal((await rig.ok("admin.refund", next, rig.owner)).refund.status, "succeeded");
  assert.equal((await rig.ok("admin.refund", next, rig.owner)).refundedCents, 1000);
  assert.equal((await rig.rows("refunds")).length, 2);
  // The first one, once more: still its own answer, and not that of the second.
  assert.equal((await rig.ok("admin.refund", args, rig.owner)).refund.id, refund.id);
  await rig.check();
});

test("a refund larger than the Stripe balance: the owner reads once where it stands, and it is on the day's list until it has gone out", async () => {
  const WAITS = "Stripe is holding this refund until your balance covers it. It goes out by itself with your next payments.";
  const rig = await start(barber());
  const one = await deposit(rig);
  await rig.gateway.lowBalance(true);
  const args = { paymentId: one.payment.id, amountCents: 1500, idem: rig.idem() };
  const done = await rig.ok("admin.refund", args, rig.owner);
  assert.deepEqual([done.message, done.refund.status, done.refund.waiting, done.refundedCents, done.leftCents], [WAITS, "pending", true, 1500, 500]);
  assert.equal((await rig.ok("admin.refund", args, rig.owner)).message, WAITS, "pressed twice");
  const [notice] = await notices(rig, "refund_waiting");
  assert.equal(notice.text, "A refund of $15 for Pat Sample A. " + WAITS);
  assert.deepEqual([notice.paymentId, notice.bookingId], [one.payment.id, one.payment.booking_id]);
  const listed = (await rig.ok("admin.payments", {}, rig.owner)).rows.find((row) => row.id === one.payment.id);
  assert.deepEqual(listed.refunds.map((row) => [row.status, row.waiting, row.returned, row.byHand]), [["pending", true, false, false]]);
  assert.match((await rig.ok("admin.booking.get", { id: one.payment.booking_id }, rig.owner)).timeline.map((row) => row.text).join(" | "), /Refunded \$15, waiting for your Stripe balance/);
  // The customer reads that it was sent back to them, and neither Stripe nor the shop's balance.
  await rig.sweep();
  const { email } = await rig.store.get("clients", one.payment.client_id);
  const mail = rig.mail.filter((row) => /refund/i.test(row.subject) && row.to === email);
  assert.equal(mail.length, 1);
  assert.ok(!/stripe|balance|arrived/i.test(mail[0].text), mail[0].text);
  assert.equal(rig.mail.filter((row) => row.to === barber().alerts.email && /refund|needs a look/i.test(row.subject)).length, 0, "the owner has just read it");
  await rig.gateway.lowBalance(false);
  await rig.gateway.passRefund((await rig.rows("refunds"))[0].refund_ref);
  await told(rig, one.payment.id, "refund.updated");
  assert.deepEqual(await notices(rig, "refund_waiting"), []);
  await rig.check();
});

test("a refund that waited for the balance until Stripe gave up: the notice does not blame the customer's bank", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  await rig.gateway.lowBalance(true);
  await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 1500, idem: rig.idem() }, rig.owner);
  rig.clock.forward("45d");
  await rig.gateway.failRefund((await rig.rows("refunds"))[0].refund_ref, "insufficient_funds");
  await told(rig, one.payment.id);
  assert.deepEqual(await notices(rig, "refund_waiting"), []);
  const [notice] = await notices(rig, "refund_returned");
  assert.match(notice.text, /^A refund of \$15 for .* did not go out\. Your Stripe balance did not cover it/);
  assert.ok(!/bank/.test(notice.text), notice.text);
  await rig.check();
});

test("the owner gave it back by hand after it came back: written down, nothing sent, and everybody agrees", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  const id = one.payment.id;
  await rig.ok("admin.refund", { paymentId: id, reason: "Closed that day", idem: rig.idem() }, rig.owner);
  await rig.gateway.failRefund((await rig.rows("refunds"))[0].refund_ref);
  await told(rig, id);
  assert.equal((await notices(rig, "refund_returned")).length, 1);
  assert.equal((await rig.ok("admin.payments", {}, rig.owner)).rows.find((row) => row.id === id).returnedCents, 2000);

  rig.clock.forward("1h");
  const args = { paymentId: id, byHand: true, amountCents: 2000, reason: "In cash at the counter", idem: rig.idem() };
  const refundsAtGateway = async () => (await rig.gateway.get((await rig.store.get("payments", id)).intent_id)).refunds.length;
  const before = await refundsAtGateway();
  const done = await rig.ok("admin.refund", args, rig.owner);
  assert.equal(done.message, "$20 is written down as given back by hand. Nothing was sent to the card.");
  assert.deepEqual([done.refund.byHand, done.refund.status, done.refundedCents, done.leftCents], [true, "succeeded", 2000, 0]);
  assert.equal((await rig.ok("admin.refund", args, rig.owner)).refund.id, done.refund.id, "pressed twice");
  await rig.refused("admin.refund", Object.assign({}, args, { byHand: false }), "conflict", rig.owner);
  assert.equal(await refundsAtGateway(), before, "nothing was sent to the card");

  assert.deepEqual(await notices(rig, "refund_returned"), []);
  const report = await money(rig, "2027-01-05", "2027-01-05");
  assert.equal(report.refundsCents, 2000);
  assert.deepEqual(report.byMethod.map((row) => [row.method, row.name, row.refundsCents]), [["card", "Card", 0], ["hand", "Given back by hand", 2000]]);
  const listed = (await rig.ok("admin.payments", {}, rig.owner)).rows.find((row) => row.id === id);
  assert.deepEqual([listed.refundedCents, listed.returnedCents, listed.refunds.map((row) => [row.status, row.byHand])], [2000, 0, [["failed", false], ["succeeded", true]]]);
  const visit = await rig.ok("admin.booking.get", { id: one.payment.booking_id }, rig.owner);
  assert.match(visit.timeline.map((row) => row.text).join(" | "), /Gave \$20 back by hand/);
  const me = await rig.ok("account.me", {}, await rig.asClient((await rig.store.get("clients", one.payment.client_id)).email));
  assert.deepEqual(me.receipts.filter((row) => row.type === "refund").map((row) => [row.cents, row.status]), [[2000, "done"]]);
  assert.equal((await rig.refused("admin.refund", { paymentId: id, byHand: true, amountCents: 1, idem: rig.idem() }, "not_allowed", rig.owner)).message, "This payment was already refunded in full.");
  await told(rig, id, "refund.updated");
  await rig.sweep();
  await handChecked(rig, id);
});

test("by hand: never more than is left, in part, and for the owner only", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  const args = (more) => Object.assign({ paymentId: one.payment.id, byHand: true, idem: rig.idem() }, more);
  assert.equal((await rig.refused("admin.refund", args({ amountCents: 2001 }), "not_allowed", rig.owner)).message, "Only $20 of this payment is left to refund.");
  await rig.refused("admin.refund", args({ amountCents: 500 }), "not_allowed", rig.staff);
  await rig.refused("admin.refund", args({ amountCents: 500, expectCents: 400 }), "conflict", rig.owner);
  await rig.ok("admin.refund", args({ amountCents: 500 }), rig.owner);
  const rest = await rig.ok("admin.refund", { paymentId: one.payment.id, idem: rig.idem() }, rig.owner);
  assert.deepEqual([rest.refundedCents, rest.refund.byHand], [1500, false], "the rest goes to the card");
  await handChecked(rig, one.payment.id);
});

test("a gift card whose refund came back: its value is gone already, so giving the money by hand takes nothing more off", async () => {
  for (const byHand of [true, false]) {
    const rig = await start(barber());
    const gift = await rig.ok("gift.start", { amountCents: 5000, to: { name: "Ria", email: "ria@example.com" }, from: { name: "Gil", email: "gil@example.com" }, idem: rig.idem() });
    assert.equal((await rig.pay(gift.payment)).ok, true);
    const voucher = (await rig.rows("vouchers"))[0];
    await rig.ok("admin.refund", { paymentId: gift.payment.id, amountCents: 3000, idem: rig.idem() }, rig.owner);
    await rig.gateway.failRefund((await rig.rows("refunds"))[0].refund_ref);
    await told(rig, gift.payment.id);
    assert.equal((await rig.store.get("vouchers", voucher.id)).balance_cents, 2000);
    const back = await rig.ok("admin.refund", { paymentId: gift.payment.id, amountCents: 3000, byHand, idem: rig.idem() }, rig.owner);
    assert.deepEqual([back.refundedCents, (await rig.store.get("vouchers", voucher.id)).balance_cents], [3000, 2000]);
    // The rest of the card is money like before: it comes off when it goes back.
    const rest = await rig.ok("admin.refund", { paymentId: gift.payment.id, idem: rig.idem() }, rig.owner);
    assert.deepEqual([rest.refundedCents, (await rig.store.get("vouchers", voucher.id)).balance_cents], [2000, 0]);
    await handChecked(rig, gift.payment.id);
  }
});

test("the payment service refuses a gift card's refund at once: the value is back on, and the next try takes it off again", async () => {
  const rig = await start(barber());
  const gift = await rig.ok("gift.start", { amountCents: 5000, to: { name: "Ria", email: "ria@example.com" }, from: { name: "Gil", email: "gil@example.com" }, idem: rig.idem() });
  await rig.pay(gift.payment);
  const { refund } = rig.gateway;
  rig.gateway.refund = async () => ({ status: "failed", refundRef: "re_demo_refused", failure: "expired_or_canceled_card" });
  await rig.refused("admin.refund", { paymentId: gift.payment.id, amountCents: 3000, idem: rig.idem() }, "payment_failed", rig.owner);
  rig.gateway.refund = refund;
  const { id } = (await rig.rows("vouchers"))[0];
  assert.equal((await rig.store.get("vouchers", id)).balance_cents, 5000);
  await rig.ok("admin.refund", { paymentId: gift.payment.id, amountCents: 3000, idem: rig.idem() }, rig.owner);
  assert.equal((await rig.store.get("vouchers", id)).balance_cents, 2000);
});

test("still to be paid or not: the owner's word before a visit, and in an order", async () => {
  const rig = await start(barber());
  for (const stillOwed of [undefined, true, false]) {
    const one = await deposit(rig, stillOwed === undefined ? "2027-01-08 10:00" : stillOwed ? "2027-01-08 12:00" : "2027-01-08 14:00");
    await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 1500, stillOwed, idem: rig.idem() }, rig.owner);
    const bill = await rig.ok("admin.checkout.get", { bookingId: one.payment.booking_id }, rig.staff);
    assert.equal(bill.dueCents, stillOwed === false ? 2000 : 3500, String(stillOwed));
  }
  await rig.check();
});

/* A cut that is paid and done: $20 when booking, the rest in cash. */
async function doneVisit(rig) {
  const one = await deposit(rig, "2027-01-05 11:00");
  const id = one.payment.booking_id;
  rig.clock.set("2027-01-05 12:00");
  await rig.ok("admin.checkout.pay", { bookingId: id, method: "cash", idem: rig.idem() }, rig.staff);
  await rig.ok("admin.booking.status", { id, status: "done" }, rig.staff);
  const cash = (await rig.rows("payments", { booking_id: id, mode: "cash" }))[0];
  return { id, card: one.payment.id, cash: cash.id, client: one.payment.client_id };
}

/* What the shop is told about it: the balance at the checkout, and whether today says that something is owed. */
async function stillOwed(rig, id) {
  const bill = await rig.ok("admin.checkout.get", { bookingId: id }, rig.staff);
  const day = await rig.ok("admin.today", {}, rig.owner);
  return [bill.dueCents, day.alerts.filter((one) => one.kind === "balance_due").length];
}

test("money given back after the visit: nobody owes it again, and the client can be erased", async () => {
  const rig = await start(barber());
  const visitDone = await doneVisit(rig);
  assert.deepEqual(await stillOwed(rig, visitDone.id), [0, 0]);
  await rig.ok("admin.refund", { paymentId: visitDone.card, amountCents: 500, reason: "The fade was uneven", idem: rig.idem() }, rig.owner);
  assert.deepEqual(await stillOwed(rig, visitDone.id), [0, 0], "in part");
  await rig.ok("admin.refund", { paymentId: visitDone.card, idem: rig.idem() }, rig.owner);
  await rig.ok("admin.refund", { paymentId: visitDone.cash, idem: rig.idem() }, rig.owner);
  assert.deepEqual(await stillOwed(rig, visitDone.id), [0, 0], "in full, and the cash too");
  const row = await rig.store.get("payments", visitDone.card);
  assert.deepEqual([row.refunded_cents, row.goodwill_cents], [2000, 2000]);
  await rig.ok("admin.client.erase", { id: visitDone.client }, rig.owner);
  await rig.check();
});

test("money given back after the visit that is still owed: only when the owner says so", async () => {
  const rig = await start(barber());
  const visitDone = await doneVisit(rig);
  const args = { paymentId: visitDone.card, stillOwed: true, idem: rig.idem() };
  await rig.ok("admin.refund", args, rig.owner);
  assert.deepEqual(await stillOwed(rig, visitDone.id), [2000, 1]);
  assert.equal((await rig.store.get("payments", visitDone.card)).goodwill_cents, 0);
  await rig.ok("admin.refund", args, rig.owner);                                                              // pressed twice
  await rig.refused("admin.refund", Object.assign({}, args, { stillOwed: false }), "conflict", rig.owner);    // not the same request
  assert.match((await rig.refused("admin.client.erase", { id: visitDone.client }, "conflict", rig.owner)).message, /\$20/);
  await rig.ok("admin.checkout.pay", { bookingId: visitDone.id, method: "cash", idem: rig.idem() }, rig.staff);
  assert.deepEqual(await stillOwed(rig, visitDone.id), [0, 0]);
  await rig.check();
});

test("money given back before the visit is still to pay on the day", async () => {
  const rig = await start(barber());
  const one = await deposit(rig, "2027-01-05 11:00");
  await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 1500, idem: rig.idem() }, rig.owner);
  rig.clock.set("2027-01-05 12:00");
  assert.deepEqual((await rig.ok("admin.checkout.get", { bookingId: one.payment.booking_id }, rig.staff)).dueCents, 3500);
  await rig.check();
});

/* ====================================================================
   Fees
   ==================================================================== */

test("a late fee that was charged is given back, and pressing twice gives it back once", async () => {
  const shop = carcare();
  const rig = await start(shop, { at: "2027-01-05 09:00" });
  const booking = await visit(rig, "2027-01-05 14:00", { resource: "bay-1", status: "cancelled", cents: 12000 });
  const fee = await paid(rig, "2027-01-05 08:00", 5000, { kind: "fee_late_cancel", booking_id: booking.id });
  const done = await rig.ok("admin.fee.waive", { paymentId: fee.id }, rig.owner);
  assert.equal(done.refundedCents, 5000);
  assert.equal(done.message, "$50 is on its way back. No other fee will be charged for this visit.");
  const again = await rig.ok("admin.fee.waive", { bookingId: booking.id }, rig.owner);
  assert.equal(again.refundedCents, 0);
  assert.equal(again.message, "This fee was already let go.");
  assert.equal((await rig.rows("refunds")).length, 1);
  assert.equal((await rig.store.get("bookings", booking.id)).fee_done, true);
});

/* A table held for with $40 whose guests did not come, while Stripe does not answer. */
async function missedTable(rig, how) {
  const made = await rig.ok("book.start", { lines: [{ id: "dinner" }], partySize: 2, slot: { start: rig.at("2027-01-08 18:00") }, client: rig.someone(), agreed: true, idem: rig.idem() });
  assert.equal((await rig.pay(made.payment)).ok, true);
  rig.clock.set("2027-01-08 19:00");
  const { capture } = rig.gateway;
  rig.gateway.capture = async (...args) => {
    if (how === "lost") await capture(...args);
    throw Object.assign(new Error("no answer"), { code: "gateway", status: 0 });
  };
  const id = (await rig.rows("bookings"))[0].id;
  await rig.ok("admin.booking.noShow", { id }, rig.staff);
  rig.gateway.capture = capture;
  assert.equal((await rig.store.get("payments", made.payment.id)).failure_code, "capture_fee:4000:fee_no_show");
  return { id, paymentId: made.payment.id };
}

test("a fee that is on its way out of a hold is let go for good, whether Stripe had taken it or not", async () => {
  for (const [how, by] of [["down", "booking"], ["lost", "booking"], ["down", "payment"], ["lost", "payment"]]) {
    const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
    const { id, paymentId } = await missedTable(rig, how);
    const done = await rig.ok("admin.fee.waive", by === "booking" ? { bookingId: id } : { paymentId }, rig.owner);
    assert.equal(done.message, how === "lost" ? "$40 is on its way back. No other fee will be charged for this visit." : "The fee is let go. It will not be charged.");
    assert.equal(done.refundedCents, how === "lost" ? 4000 : 0);
    for (let n = 0; n < 3; n += 1) { rig.clock.forward("5m"); await rig.sweep(); }
    const rows = await rig.rows("payments", { booking_id: id });
    assert.deepEqual(rows.map((row) => [row.status, row.captured_cents - row.refunded_cents, row.waived]), [[how === "lost" ? "succeeded" : "canceled", 0, true]]);
    assert.equal((await rig.ok("admin.fee.waive", { bookingId: id }, rig.owner)).message, "This fee was already let go.");
    assert.equal((await rig.rows("refunds")).length, how === "lost" ? 1 : 0);
    await rig.check();
  }
});

test("a fee that is being charged to the card this minute: nothing is touched, and it says when to try again", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
  const { id, paymentId } = await missedTable(rig, "down");
  await rig.store.insert("payments", { kind: "fee_no_show", mode: "saved", status: "processing", amount_cents: 500, booking_id: id, off_session: true });
  const error = await rig.refused("admin.fee.waive", { bookingId: id }, "conflict", rig.owner);
  assert.match(error.message, /Look again in a minute/);
  assert.equal((await rig.store.get("payments", paymentId)).failure_code, "capture_fee:4000:fee_no_show");
});

test("a visit nobody came to whose money was not dealt with yet: letting the fee go lets go of the hold too", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 12:00" });
  const made = await rig.ok("book.start", { lines: [{ id: "dinner" }], partySize: 2, slot: { start: rig.at("2027-01-08 18:00") }, client: rig.someone(), agreed: true, idem: rig.idem() });
  await rig.pay(made.payment);
  const { id } = (await rig.rows("bookings"))[0];
  // The server stopped between the status and the money.
  await rig.store.update("bookings", id, { status: "no_show" });
  await rig.store.release(id);
  await rig.ok("admin.fee.waive", { bookingId: id }, rig.owner);
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled");
  await rig.check();
});

test("a fee that is still open is marked and never charged", async () => {
  const rig = await start(carcare());
  const booking = await visit(rig, "2027-01-05 14:00", { resource: "bay-1", status: "no_show", cents: 12000 });
  const fee = await rig.store.insert("payments", { kind: "fee_no_show", mode: "pay", status: "open", amount_cents: 6000, booking_id: booking.id, sample: true });
  const done = await rig.ok("admin.fee.waive", { bookingId: booking.id }, rig.owner);
  assert.equal(done.message, "The fee is let go. It will not be charged.");
  assert.equal((await rig.store.get("payments", fee.id)).waived, true);
});

test("a deposit that was kept as the fee goes back when the owner lets the fee go", async () => {
  const rig = await start(barber());
  const one = await deposit(rig, "2027-01-05 18:00");
  await rig.ok("manage.cancel", { token: one.token });                    // inside 24 hours: the shop keeps the $20
  assert.equal((await rig.store.get("payments", one.payment.id)).refunded_cents, 0);
  const done = await rig.ok("admin.fee.waive", { bookingId: one.payment.booking_id }, rig.owner);
  assert.equal(done.refundedCents, 2000);
  assert.equal((await rig.store.get("payments", one.payment.id)).goodwill_cents, 2000);
  assert.equal((await rig.ok("admin.fee.waive", { bookingId: one.payment.booking_id }, rig.owner)).refundedCents, 0);
  await rig.check();
});

/* A visit paid with one of five prepaid cuts, booked by a client who is signed in. */
async function onCredit(shop, step) {
  const rig = await start(shop);
  const pack = await rig.ok("pack.start", { packId: "five-cuts", client: rig.someone({ email: "pat@example.com" }), idem: rig.idem() });
  assert.equal((await rig.pay(pack.payment)).ok, true);
  const auth = await rig.asClient("pat@example.com");
  const made = await rig.ok("book.start", { lines: [{ id: "cut" }], slot: { start: rig.at("2027-01-08 10:00"), resourceId: "ana" }, useCredit: true, agreed: true, idem: rig.idem() }, auth);
  assert.equal(made.payment ? made.payment.mode : null, step);
  if (made.payment) assert.equal((await rig.pay(made.payment)).ok, true);
  const booking = (await rig.rows("bookings"))[0];
  assert.equal(booking.status, "confirmed");
  return { rig, booking, quote: booking.quote, token: made.token };
}

const FEES = { lateFee: { cents: 1200 }, noShow: { cents: 1300 } };

test("a visit on credit with a fee: the step saves a card, and a no-show is charged to that card", async () => {
  for (const usual of [{ type: "deposit", depositPercent: 50, cancelHours: 24 }, { type: "prepay", cancelHours: 24 }, { type: "none" }]) {
    const { rig, booking, quote } = await onCredit(Object.assign(barber(), { policy: { ...usual, withCredit: FEES } }), "setup");
    assert.deepEqual([quote.creditCents, quote.dueNowCents, quote.policy.needsCard], [4000, 0, true], usual.type);
    assert.match(quote.policy.sentences.now, /Your card is kept on file/);
    rig.clock.set("2027-01-08 10:20");
    await rig.ok("admin.booking.noShow", { id: booking.id, fee: "policy" }, rig.owner);
    const fees = await rig.rows("payments", { booking_id: booking.id, kind: "fee_no_show" });
    assert.deepEqual(fees.map((row) => [row.mode, row.status, row.captured_cents]), [["saved", "succeeded", 1300]], usual.type);
    assert.equal((await rig.rows("messages", { template: "fee_charged" })).length, 1);
    await rig.check();
  }
});

test("a visit on credit with a fee: cancelled late, the late fee is charged to the card", async () => {
  const { rig, booking, token } = await onCredit(Object.assign(barber(), { policy: { type: "deposit", depositPercent: 50, cancelHours: 24, withCredit: FEES } }), "setup");
  rig.clock.set("2027-01-08 08:00");
  const gone = await rig.ok("manage.cancel", { token });
  assert.match(gone.outcome.sentence, /\$12/);
  assert.deepEqual((await rig.rows("payments", { booking_id: booking.id, kind: "fee_late_cancel" })).map((row) => [row.mode, row.captured_cents]), [["saved", 1200]]);
  await rig.check();
});

test("a visit on credit without a fee: no step, no card, and no word about one", async () => {
  const { quote } = await onCredit(Object.assign(barber(), { policy: { type: "deposit", depositPercent: 50, cancelHours: 24 } }), null);
  assert.equal(quote.policy.needsCard, false);
  assert.ok(!/card/.test(Object.values(quote.policy.sentences).join(" ")), JSON.stringify(quote.policy.sentences));
});

test("there is no fee to let go on a visit that is still coming, or on a payment that is not one", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  assert.match((await rig.refused("admin.fee.waive", { bookingId: one.payment.booking_id }, "not_allowed", rig.owner)).message, /no fee on this booking/);
  assert.match((await rig.refused("admin.fee.waive", { paymentId: one.payment.id }, "not_allowed", rig.owner)).message, /not a fee/);
  await rig.refused("admin.fee.waive", {}, "bad_request", rig.owner);
  await rig.refused("admin.fee.waive", { bookingId: "bk_nothing" }, "not_found", rig.owner);
  await rig.refused("admin.fee.waive", { paymentId: one.payment.id }, "not_allowed", rig.staff);
});

/* ====================================================================
   Prices and settings
   ==================================================================== */

test("a new price shows in the catalog and in a new quote, and an old booking keeps its own", async () => {
  const rig = await start(barber());
  const old = await deposit(rig);
  const saved = await save(rig, { set: { "services.cut.priceCents": 4800 } });
  assert.match(saved.message, /^Saved\. New prices and terms are for new bookings/);
  assert.deepEqual(saved.changes, [{ path: "services.cut.priceCents", value: 4800, first: 4000 }]);
  const now = await fresh(rig);
  const shown = await rig.ok("admin.catalog.get", {}, rig.owner, now);
  assert.equal(shown.config.services[0].priceCents, 4800);
  assert.deepEqual(shown.changes, saved.changes);
  for (const name of ["demoPin", "live", "index"]) assert.equal(name in shown.config, false, name + " is not shown");
  const quote = await rig.ok("quote.get", { kind: "booking", lines: [{ id: "cut" }] }, rig.visitor, now);
  assert.equal(quote.subtotalCents === undefined ? quote.quote.subtotalCents : quote.subtotalCents, 4800);
  assert.equal((await rig.store.get("bookings", old.payment.booking_id)).quote.subtotalCents, 4000);
  const row = (await rig.rows("audit", { action: "catalog.changed" }))[0];
  assert.deepEqual(row.detail.set, [{ path: "services.cut.priceCents", was: 4000, now: 4800 }]);
  assert.equal(row.staff_id, rig.owner.staff.id);
  await rig.check();
});

test("only the changes are stored, so a new shop.js comes through for everything else", async () => {
  const rig = await start(barber());
  await save(rig, { set: { "services.cut.priceCents": 4800, "policy.cancelHours": 48 } });
  const row = await rig.store.get("shops", rig.shop.id);
  assert.deepEqual(row.config, { set: { "services.cut.priceCents": 4800, "policy.cancelHours": 48 }, add: {}, remove: {} });
  const newer = barber();
  newer.services[1].priceCents = 5500;
  newer.phone = "+15550100999";
  newer.services[0].priceCents = 4200;
  const config = Ops().configFrom(newer, row);
  assert.equal(config.services[0].priceCents, 4800);
  assert.equal(config.services[1].priceCents, 5500);
  assert.equal(config.phone, "+15550100999");
  assert.equal(config.policy.cancelHours, 48);
});

test("a stored change that no longer fits is left out, and the shop still opens", async () => {
  const rig = await start(barber());
  await save(rig, { set: { "services.early.priceCents": 5200, "services.cut.minutes": 35, "gift.minCents": 1500 } });
  const row = await rig.store.get("shops", rig.shop.id);
  const newer = barber();
  newer.services = newer.services.filter((service) => service.id !== "early");
  newer.gift.maxCents = 1200;                        // now the stored smallest amount is above the largest
  newer.gift.amountsCents = [1100];
  newer.gift.minCents = 1000;
  const config = Ops().configFrom(newer, row);
  assert.equal(config.services[0].minutes, 35);
  assert.equal(config.gift.minCents, 1000);
  const shown = await rig.ok("admin.catalog.get", {}, rig.owner, { config });
  assert.deepEqual(shown.ignored.slice().sort(), ["gift.minCents", "services.early.priceCents"]);
  // Anything at all in the row: the shop as shop.js has it.
  for (const odd of [null, {}, { config: null }, { config: { set: 5, add: [], remove: "x" } }]) assert.equal(Ops().configFrom(barber(), odd).services.length, 5);
  assert.throws(() => Ops().configFrom(null, null));
});

test("setting a value back to what shop.js says leaves no change behind", async () => {
  const rig = await start(barber());
  await save(rig, { set: { "services.cut.priceCents": 4800, "hours.2": ["11:00", "20:00"] } });
  assert.equal((await rig.ok("admin.catalog.get", {}, rig.owner, await fresh(rig))).changes.length, 2);
  const saved = await save(rig, { set: { "services.cut.priceCents": 4000, "hours.2": ["10:00", "19:00"] } });
  assert.deepEqual(saved.changes, []);
  assert.deepEqual((await rig.store.get("shops", rig.shop.id)).config, { set: {}, add: {}, remove: {} });
});

test("every kind of path reaches its place", async () => {
  const paths = {
    barber: [["hours.0", ["10:00", "14:00"]], ["hoursOn.2027-02-14", null], ["closed", ["2027-01-01", "2027-07-04"]], ["resources.ana.priceCents.cut", 4400], ["resources.ana.off", ["2027-01-09"]],
      ["resources.ben.hours.2", ["10:00", "14:00"]], ["options.beard.priceCents", 1200], ["policy.lateFee.percent", 30], ["policy.lateFee", { cents: 1500 }], ["codes.FIRST10.percent", 15], ["gift.amountsCents", [3000, 6000]],
      ["packs.five-cuts.priceCents", 17500], ["tips.percents", [18, 20, 25]], ["services.shave.policy.cancelHours", 12], ["services.early.hidden", true], ["visitFields.guard.label", "Guard"], ["alerts.on", ["booking"]],
      ["address.line2", "Unit 4"], ["booking.leadMinutes", 30], ["console.accent", "#112233"], ["gift", null], ["services.cut.dates.until", "2027-06-30"], ["confirm.prices", true],
      ["room", { w: 20, h: 12 }], ["resources.ana.plan", { x: 1, y: 2 }]],
    carcare: [["variants.size.choices.suv.addCents", 3500], ["services.inside.variantAdds.suv.addCents", 2500], ["resources.van-1.zoneDays.6", ["north"]], ["zones.north.zips", ["90501"]], ["plans.club.priceCents", 4100],
      ["queue.lanes.walk.name", "Walk up"], ["passes.selfRefund", false], ["items.book-ten.tiers", [[10, 70]]], ["items.book-ten.qty.max", 40], ["preferences.no-scent.label", "No scent"], ["services.full.questions.water.required", true]],
    restaurant: [["items.taco.hidden", true], ["items.taco.groups.salsa.min", 0], ["pools.rolls.stock", 10], ["order.leadMinutes", 20], ["order", null], ["tax.percent", 8.25], ["deals.early.percent", 15], ["services.dinner.lastStart", "20:30"],
      ["services.catering.tiers", [[20, 2500], [50, 2300]]], ["items.menudo.days", [0]], ["items.concha.sell", false], ["items.taco.prep", [{ id: "beef", name: "beef", unit: "lb", each: 0.3, round: 1 }]],
      ["tips.goesTo", "Tips go to the kitchen."]],
    spa: [["forms.health.fields.allergies.label", "Allergies"], ["services.session.capacity", 6], ["services.session.schedule", [{ days: [1], starts: ["09:00"] }]], ["policy.under.noShow.cents", 3000],
      ["services.session.policy.withCredit", null], ["plans.monthly.perPeriod", 6], ["gift.designs", [{ id: "plain", name: "Plain" }]], ["packs.five.count", 6]]
  };
  for (const [name, list] of Object.entries(paths)) {
    for (const [path, value] of list) {
      const rig = await start(all[name]());
      const saved = await save(rig, { set: { [path]: value } });
      assert.equal(saved.changes.length, 1, name + " " + path + ": " + JSON.stringify(saved.changes));
      assert.equal(saved.changes[0].path, path);
      assert.notDeepEqual(saved.changes[0].value, saved.changes[0].first, name + " " + path);
      assert.deepEqual(saved.ignored, []);
    }
  }
});

test("paths that are refused: locked names, prototype names, ids, unknown names, whole lists", async () => {
  const rig = await start(barber());
  const refused = [
    "id", "demo", "preview", "demoPin", "live", "live.api", "tz", "currency", "trade", "links.manage", "index", "sample.hours", "seed.busy",
    "__proto__", "__proto__.polluted", "constructor.prototype.polluted", "services.__proto__.priceCents", "services.cut.__proto__.polluted", "services.cut.constructor", "policy.constructor.x",
    "hours.__proto__", "resources.ana.priceCents.__proto__", "toString", "services.cut.toString", "hasOwnProperty.call",
    "services.cut.id", "codes.FIRST10.code", "services", "services.cut", "resources", "services.0.priceCents", "services.nothing.priceCents", "services.cut.pricecents", "polluted", "policy.polluted",
    "hours.7", "hours.-1", "hours.2.0", "hoursOn.tomorrow", "resources.ana.priceCents", "", ".", "..", "services..priceCents", "services.cut.priceCents.", " services.cut.priceCents", "services[0].priceCents",
    "services.cut.priceCents.x", "a.b.c.d.e.f.g.h.i.j", "x".repeat(500), "services.cut.name\u0000", "services/cut/priceCents"
  ];
  const before = JSON.stringify(rig.config);
  for (const path of refused) {
    // The whole price list of a person is the one thing here that may be replaced at once.
    if (path === "resources.ana.priceCents") continue;
    const change = JSON.parse("{\"set\":{" + JSON.stringify(path) + ":1}}");
    const answer = await rig.call("admin.catalog.save", change, rig.owner);
    assert.equal(answer.ok, false, path + " has to be refused");
    assert.equal(answer.error.code, "bad_request", path + ": " + answer.error.code);
  }
  assert.equal({}.polluted, undefined);
  assert.equal(JSON.stringify(rig.config), before);
  assert.equal(await rig.store.get("shops", rig.shop.id), null);
});

test("hostile names inside a value, and in what is added or removed", async () => {
  const rig = await start(barber());
  const tries = [
    '{"set":{"policy":{"__proto__":{"polluted":1}}}}', '{"set":{"policy":{"type":"none","oops":1}}}', '{"set":{"address":{"constructor":{"prototype":{"polluted":1}}}}}',
    '{"add":{"__proto__":[{"id":"x"}]}}', '{"add":{"constructor":[{"id":"x"}]}}', '{"add":{"services":[{"id":"__proto__","name":"X","minutes":10,"priceCents":100}]}}',
    '{"add":{"services":{"id":"x"}}}', '{"add":{"services":[{"name":"No id","minutes":10,"priceCents":100}]}}', '{"add":{"services":[5]}}', '{"add":{"hours":[{"id":"x"}]}}', '{"add":{"demoPin":["1"]}}',
    '{"add":{"services":[{"id":"x","name":"X","minutes":10,"priceCents":100,"oops":1}]}}', '{"add":{"codes":[{"code":"has space","percent":5}]}}',
    '{"remove":{"__proto__":["cut"]}}', '{"remove":{"services":"cut"}}', '{"remove":{"policy":["type"]}}', '{}', '{"set":{}}', '{"set":[1]}'
  ];
  for (const text of tries) {
    const answer = await rig.call("admin.catalog.save", JSON.parse(text), rig.owner);
    assert.equal(answer.ok, false, text);
    assert.equal(answer.error.code, "bad_request", text + ": " + JSON.stringify(answer.error));
  }
  assert.equal({}.polluted, undefined);
  await rig.refused("admin.catalog.save", { remove: { services: ["__proto__"] } }, "not_found", rig.owner);
  await rig.refused("admin.catalog.save", { set: { "services.cut.priceCents": 1 } }, "not_allowed", rig.staff);
  assert.deepEqual(rig.logged.filter((entry) => entry.level === "error"), []);
});

test("a shop that does not pass is refused with the reason, in the owner's words", async () => {
  const rig = await start(barber());
  const say = async (change) => rig.refused("admin.catalog.save", change, "bad_request", rig.owner);
  const price = await say({ set: { "services.fade.priceCents": -5 } });
  assert.equal(price.field, "services.fade.priceCents");
  assert.equal(price.message, "Skin fade, price: can not be negative.");
  const hours = await say({ set: { "hours.2": ["19:00", "10:00"] } });
  assert.match(hours.message, /^Hours on Tuesday/);
  await say({ set: { "hours.2": "all day" } });
  await say({ set: { "services.cut.options": ["nothing"] } });
  await say({ set: { "policy.type": "free" } });
  await say({ set: { name: null } });
  await say({ add: { services: [{ id: "new", name: "New" }] } });
  await say({ add: { packs: [{ id: "x", name: "X", priceCents: 100, serviceId: "nothing", count: 2 }] } });
  await say({ remove: { options: ["beard"] } });          // a cut still offers it
  assert.equal(await rig.store.get("shops", rig.shop.id), null);
});

test("adding a service, changing it, taking it away again", async () => {
  const rig = await start(barber());
  const line = { id: "lineup", name: "Lineup", group: "Cuts", minutes: 20, priceCents: 2500 };
  let saved = await save(rig, { add: { services: [line] }, set: { "resources.ana.services": ["cut", "fade", "shave", "kids", "lineup"] } });
  assert.deepEqual(saved.added, [{ list: "services", id: "lineup" }]);
  await rig.refused("admin.catalog.save", { add: { services: [line] } }, "conflict", rig.owner, await fresh(rig));
  await rig.refused("admin.catalog.save", { add: { services: [Object.assign({}, line, { id: "cut" })] } }, "conflict", rig.owner, await fresh(rig));
  saved = await save(rig, { set: { "services.lineup.priceCents": 2700 } });
  assert.equal(saved.config.services.find((one) => one.id === "lineup").priceCents, 2700);
  assert.deepEqual(saved.changes.map((change) => change.path), ["resources.ana.services"], "a change of what the owner added is kept in what was added");
  const day = await rig.ok("slots.day", { lines: [{ id: "lineup" }], date: "2027-01-08" }, rig.visitor, await fresh(rig));
  assert.ok(day.slots.length > 0);
  saved = await save(rig, { set: { "resources.ana.services": ["cut", "fade", "shave", "kids"] }, remove: { services: ["lineup"] } });
  assert.deepEqual([saved.changes, saved.added, saved.removed], [[], [], []]);
});

test("removing something a coming booking uses is refused and says how many, and hiding it is not", async () => {
  const rig = await start(barber());
  await deposit(rig, "2027-01-08 10:00");
  await deposit(rig, "2027-01-08 11:00");
  const without = { "packs.five-cuts.serviceId": "fade", "gift.services": [], "resources.ana.services": ["fade", "shave", "kids"], "resources.ben.services": ["fade", "kids"] };
  const error = await rig.refused("admin.catalog.save", { remove: { services: ["cut"] }, set: without }, "conflict", rig.owner);
  assert.equal(error.uses, 2);
  assert.equal(error.message, "Haircut can not be removed: 2 coming bookings use it. Hide it instead, and it is no longer offered.");
  await rig.refused("admin.catalog.save", { remove: { resources: ["ana"] }, set: { "services.shave.resources": ["ben"] } }, "conflict", rig.owner);
  const hidden = await save(rig, { set: { "services.cut.hidden": true } });
  assert.equal(hidden.config.services[0].hidden, true);
  rig.clock.set("2027-01-09 09:00");      // both visits are over
  const removed = await save(rig, { remove: { services: ["cut"] }, set: without });
  assert.equal(removed.removed[0].id, "cut");
  assert.equal(removed.removed[0].first.name, "Haircut");
  assert.equal(removed.changes.some((change) => change.path.startsWith("services.cut.")), false);
  // Putting back exactly what shop.js says is no change at all.
  const back = await save(rig, { add: { services: [barber().services[0]] } });
  assert.deepEqual([back.added, back.removed], [[], []]);
  await rig.check();
});

test("what else can stand in the way of a removal: credits, members, codes, open orders", async () => {
  const wash = await start(carcare());
  await wash.store.insert("memberships", { client_id: "cl_1", plan_id: "club", status: "active", sample: true });
  assert.match((await wash.refused("admin.catalog.save", { remove: { plans: ["club"] } }, "conflict", wash.owner)).message, /1 member uses it/);
  await wash.store.insert("vouchers", { kind: "code", status: "active", item: { id: "wash-best" }, uses_left: 2 });
  assert.match((await wash.refused("admin.catalog.save", { remove: { items: ["wash-best"] } }, "conflict", wash.owner)).message, /1 unused prepaid code/);
  await save(wash, { remove: { items: ["wash-basic"], plans: ["club-basic"] } });
  const kitchen = await start(restaurant());
  await kitchen.store.insert("orders", { number: 41, day: "2027-01-05", status: "received", lines: [{ id: "torta", qty: 1 }], token_hash: "t1" });
  assert.match((await kitchen.refused("admin.catalog.save", { remove: { items: ["torta"] } }, "conflict", kitchen.owner)).message, /1 open order/);
  const bath = await start(spa());
  await bath.store.insert("credits", { client_id: "cl_1", service_id: "session", delta: 3, reason: "pack" });
  await bath.refused("admin.catalog.save", { remove: { services: ["session"], packs: ["five", "book"], plans: ["monthly", "unlimited"] } }, "conflict", bath.owner);
});

test("shorter hours say how many coming bookings they leave outside", async () => {
  const rig = await start(barber());
  await deposit(rig, "2027-01-08 10:00");
  await deposit(rig, "2027-01-08 16:00");
  const saved = await save(rig, { set: { "hours.5": ["12:00", "19:00"] } });
  assert.equal(saved.outside, 1);
  assert.match(saved.message, /1 coming booking is outside the new hours\. It stays as booked/);
  await rig.check();
});

test("two changes at the same time are both kept", async () => {
  const rig = await start(barber());
  const answers = await Promise.all([
    rig.call("admin.catalog.save", { set: { "services.cut.priceCents": 4100 } }, rig.owner), rig.call("admin.catalog.save", { set: { "services.fade.priceCents": 4700 } }, rig.owner)
  ]);
  assert.deepEqual(answers.map((answer) => answer.ok), [true, true]);
  assert.deepEqual((await rig.store.get("shops", rig.shop.id)).config.set, { "services.cut.priceCents": 4100, "services.fade.priceCents": 4700 });
});

test("a change below or above one that is stored is folded into it", async () => {
  const rig = await start(barber());
  await save(rig, { set: { policy: { type: "deposit", depositPercent: 40, cancelHours: 24, lateFee: "deposit", noShow: "deposit" } } });
  await save(rig, { set: { "policy.cancelHours": 12 } });
  let stored = (await rig.store.get("shops", rig.shop.id)).config.set;
  assert.deepEqual(Object.keys(stored), ["policy"]);
  assert.equal(stored.policy.cancelHours, 12);
  await save(rig, { set: { "gift.minCents": 1500 } });
  await save(rig, { set: { gift: null } });
  stored = (await rig.store.get("shops", rig.shop.id)).config.set;
  assert.deepEqual(Object.keys(stored).sort(), ["gift", "policy"]);
});

/* ====================================================================
   Money
   ==================================================================== */

test("one day worked out by hand: a visit with a deposit, a tip, a cash visit, a fee, and a refund the day after", async () => {
  const rig = await start(barber(), { at: "2027-01-08 09:00" });
  // Tuesday. Ana: $40 cut. $20 deposit was paid on Monday, $20 and a $6 tip today.
  const one = await visit(rig, "2027-01-05 10:00");
  await paid(rig, "2027-01-04 20:00", 2000, { kind: "deposit", mode: "pay", booking_id: one.id });
  const rest = await paid(rig, "2027-01-05 10:40", 2600, { tip_cents: 600, booking_id: one.id });
  // Ben: $40 in cash with a $5 tip.
  const two = await visit(rig, "2027-01-05 15:00", { resource: "ben" });
  await paid(rig, "2027-01-05 15:30", 4500, { mode: "cash", tip_cents: 500, booking_id: two.id });
  // Someone did not come: $20 fee.
  const three = await visit(rig, "2027-01-05 17:00", { status: "no_show" });
  await paid(rig, "2027-01-05 17:30", 2000, { kind: "fee_no_show", booking_id: three.id });
  // On Wednesday $23 of the $26 goes back: all $20 of the visit, then $3 of the tip.
  await refunded(rig, "2027-01-06 11:00", rest, 2300);

  const tuesday = await money(rig, "2027-01-05", "2027-01-05");
  assert.deepEqual([tuesday.salesCents, tuesday.tipsCents, tuesday.feesCents, tuesday.refundsCents, tuesday.netCents], [6000, 1100, 2000, 0, 8000]);
  const ana = tuesday.byResource.find((row) => row.id === "ana");
  assert.deepEqual([ana.salesCents, ana.tipsCents, ana.feesCents, ana.visits], [2000, 600, 2000, 2]);
  assert.equal(tuesday.byResource.find((row) => row.id === "ben").tipsCents, 500);
  assert.equal(tuesday.byMethod.find((row) => row.method === "cash").salesCents, 4000);
  assert.equal(tuesday.byHour[10].salesCents, 2000);
  assert.equal(tuesday.byHour[15].tipsCents, 500);
  assert.deepEqual(tuesday.byLine.map((row) => [row.name, row.cents, row.qty]), [["Haircut", 6000, 2], ["Late cancellations and missed visits", 2000, 0]]);

  const wednesday = await money(rig, "2027-01-06", "2027-01-06");
  assert.deepEqual([wednesday.salesCents, wednesday.refundsCents, wednesday.netCents], [0, 2300, -2000]);
  assert.deepEqual(wednesday.refunded, { salesCents: 2000, taxCents: 0, tipsCents: 300, feesCents: 0, soldCents: 0 });

  const week = await money(rig, "2027-01-04", "2027-01-06");
  assert.deepEqual([week.salesCents, week.netCents], [8000, 8000]);
  assert.deepEqual(week.byDay.map((row) => [row.date, row.salesCents, row.refundsCents]), [["2027-01-04", 2000, 0], ["2027-01-05", 6000, 0], ["2027-01-06", 0, 2300]]);
  assert.equal(week.byLine[0].qty, 2, "a visit paid in two parts is one haircut");
});

test("the day is the shop's day: 11 at night in Los Angeles is the next day in London", async () => {
  const rig = await start(barber(), { at: "2027-01-08 09:00" });
  await paid(rig, "2027-01-05 23:30", 1000, { mode: "cash" });
  await paid(rig, "2027-01-06 00:10", 700, { mode: "cash" });
  assert.equal((await money(rig, "2027-01-05", "2027-01-05")).salesCents, 1000);
  assert.equal((await money(rig, "2027-01-06", "2027-01-06")).byHour[0].salesCents, 700);
});

test("tax is told apart, also when a bill is paid in two parts and partly refunded", async () => {
  const rig = await start(restaurant(), { at: "2027-01-08 09:00" });
  // $100 and $7.75 tax and a $10 tip.
  const quote = { ok: true, kind: "order", lines: [{ id: "taco", name: "Taco", qty: 10, totalCents: 4500 }, { id: "torta", name: "Torta", qty: 4, totalCents: 5500 }], subtotalCents: 10000, taxCents: 775, tipCents: 1000, totalCents: 11775 };
  const order = await rig.store.insert("orders", { number: 41, day: "2027-01-05", status: "picked_up", quote, lines: [], token_hash: "o1" });
  const card = await paid(rig, "2027-01-05 12:00", 6387, { kind: "order", mode: "pay", tip_cents: 1000, order_id: order.id });   // the tip and half the bill, less a cent
  await paid(rig, "2027-01-05 12:10", 5388, { kind: "order", mode: "cash", order_id: order.id });
  const day = await money(rig, "2027-01-05", "2027-01-05");
  assert.deepEqual([day.salesCents, day.taxCents, day.tipsCents], [10000, 775, 1000]);
  assert.deepEqual(day.byLine.map((row) => [row.id, row.cents, row.qty]), [["torta", 5500, 4], ["taco", 4500, 10]]);
  await refunded(rig, "2027-01-06 12:00", card, 6387);
  const next = await money(rig, "2027-01-06", "2027-01-06");
  // Half of the bill's 775 is 387 or 388, and all of the tip.
  assert.equal(next.refunded.salesCents + next.refunded.taxCents, 5387);
  assert.ok(Math.abs(next.refunded.taxCents - 387.5) <= 0.5);
  assert.equal(next.refunded.tipsCents, 1000);
});

test("a gift card sold in one month and used in another", async () => {
  const rig = await start(barber(), { at: "2027-01-05 09:00" });
  const gift = await rig.ok("gift.start", { amountCents: 5000, to: { name: "Ria" }, from: { name: "Gil", email: "gil@example.com" }, idem: rig.idem() });
  await rig.pay(gift.payment);
  let report = await money(rig, "2027-01-01", "2027-01-31");
  assert.deepEqual([report.salesCents, report.soldCents, report.netCents, report.giftOwedCents], [0, 5000, 0, 5000]);
  assert.equal(report.byLine[0].kind, "gift");

  rig.clock.set("2027-02-09 09:00");
  const booking = await visit(rig, "2027-02-09 10:00");
  const code = (await Ops().voucherCode(rig.ctx(), (await rig.rows("vouchers"))[0])).code;
  await rig.ok("admin.voucher.redeem", { code, bookingId: booking.id, idem: rig.idem() }, rig.staff);
  report = await money(rig, "2027-02-01", "2027-02-28");
  assert.deepEqual([report.salesCents, report.soldCents, report.netCents, report.giftOwedCents], [4000, 0, 4000, 1000]);
  assert.equal(report.byMethod.find((row) => row.method === "gift").salesCents, 4000);
  assert.equal(report.byResource.find((row) => row.id === "ana").salesCents, 4000);
  report = await money(rig, "2027-01-01", "2027-01-31");
  assert.deepEqual([report.salesCents, report.soldCents], [0, 5000], "January does not change");

  // The visit was not good: the owner puts it back on the card in March.
  rig.clock.set("2027-03-02 09:00");
  const payment = (await rig.rows("payments", { mode: "gift" }))[0];
  const back = await rig.ok("admin.refund", { paymentId: payment.id, amountCents: 4000, idem: rig.idem() }, rig.owner);
  assert.equal(back.message, "$40 went back on the gift card.");
  report = await money(rig, "2027-03-01", "2027-03-31");
  assert.deepEqual([report.salesCents, report.refundsCents, report.netCents, report.giftOwedCents], [0, 4000, -4000, 5000]);
  await rig.check();
});

test("a pack is owed until it is used, one visit at a time, and the last cent is not lost", async () => {
  const rig = await start(spa(), { at: "2027-01-05 09:00" });
  // Three sessions for $100: 3333, 3334, 3333.
  const purchase = await sold(rig, "pack", 10000, { packId: "five" });
  await paid(rig, "2027-01-05 09:00", 10000, { kind: "pack", mode: "pay", purchase_id: purchase.id });
  const credit = (delta, reason, booking, when) => rig.store.insert("credits", {
    client_id: "cl_1", service_id: "session", delta, reason, purchase_id: purchase.id, booking_id: booking || null, ref: reason + ":" + booking + delta, created_at: rig.at(when)
  });
  await credit(3, "pack", null, "2027-01-05 09:00");
  const bookings = [];
  for (const when of ["2027-01-06 10:00", "2027-01-07 10:00", "2027-01-11 10:00"]) {
    bookings.push(await visit(rig, when, { service: "session", resource: "session:session", cents: 3500, credit: 3500 }));
    await credit(-1, "used", bookings[bookings.length - 1].id, when);
  }
  let report = await money(rig, "2027-01-05", "2027-01-05");
  assert.deepEqual([report.salesCents, report.soldCents], [0, 10000]);
  report = await money(rig, "2027-01-06", "2027-01-11");
  assert.equal(report.salesCents, 10000);
  assert.deepEqual(report.creditsOwed, { count: 0, cents: 0, byService: [] });
  assert.equal(report.byMethod.find((row) => row.method === "credit").salesCents, 10000);
  // The last one is given back.
  await credit(1, "returned", bookings[2].id, "2027-01-12 09:00");
  report = await money(rig, "2027-01-12", "2027-01-12");
  assert.equal(report.refundsCents, 3333);
  assert.deepEqual(report.creditsOwed, { count: 1, cents: 3333, byService: [{ id: "session", name: "Sauna and plunge", count: 1, cents: 3333 }] });
});

test("a plan is a sale on the day each bill is paid, and its visits add nothing", async () => {
  const rig = await start(spa(), { at: "2027-03-20 09:00" });
  const purchase = await sold(rig, "plan", 8900, { planId: "monthly" });
  for (const when of ["2027-01-10 09:00", "2027-02-10 09:00", "2027-03-10 09:00"]) {
    await paid(rig, when, 8900, { kind: "plan", mode: "pay", purchase_id: purchase.id });
    await rig.store.insert("credits", { client_id: "cl_1", service_id: "session", delta: 8, reason: "period", purchase_id: purchase.id, membership_id: "mb_1", expires_at: rig.at(when) + 30 * DAY, ref: when });
  }
  const booking = await visit(rig, "2027-02-12 10:00", { service: "session", cents: 3500, credit: 3500 });
  await rig.store.insert("credits", { client_id: "cl_1", service_id: "session", delta: -1, reason: "used", purchase_id: purchase.id, membership_id: "mb_1", booking_id: booking.id, ref: booking.id, created_at: rig.at("2027-02-12 10:00") });
  assert.equal((await money(rig, "2027-02-01", "2027-02-28")).salesCents, 8900);
  const quarter = await money(rig, "2027-01-01", "2027-03-20");
  assert.equal(quarter.salesCents, 26700);
  assert.deepEqual(quarter.creditsOwed.count, 0, "what a plan brings is not owed");
  assert.equal(quarter.byLine[0].kind, "plan");
});

test("prepaid washes: owed when sold, a sale when scanned", async () => {
  const rig = await start(carcare(), { at: "2027-01-05 09:00" });
  const buy = await rig.ok("code.start", { lines: [{ id: "wash-best", qty: 2 }], client: rig.someone(), idem: rig.idem() });
  await rig.pay(buy.payment);
  let report = await money(rig, "2027-01-05", "2027-01-05");
  assert.deepEqual([report.salesCents, report.soldCents, report.creditsOwed.cents, report.creditsOwed.count], [0, 5600, 5600, 2]);
  const code = (await Ops().voucherCode(rig.ctx(), (await rig.rows("vouchers"))[0])).code;
  rig.clock.set("2027-01-07 12:00");
  await rig.ok("admin.voucher.redeem", { code, uses: 1, idem: rig.idem() }, rig.staff);
  report = await money(rig, "2027-01-07", "2027-01-07");
  assert.deepEqual([report.salesCents, report.soldCents, report.creditsOwed.cents], [2800, 0, 2800]);
  assert.deepEqual(report.byLine.map((row) => [row.id, row.kind, row.cents]), [["wash-best", "item", 2800]]);
  await rig.check();
});

test("a rain check: the wash that went wrong and the one after it are one sale, not two", async () => {
  const rig = await start(carcare(), { at: "2027-01-05 09:00" });
  const buy = await rig.ok("code.start", { lines: [{ id: "wash-best", qty: 1 }], client: rig.someone(), idem: rig.idem() });
  await rig.pay(buy.payment);
  const voucher = (await rig.rows("vouchers"))[0];
  const code = (await Ops().voucherCode(rig.ctx(), voucher)).code;
  rig.clock.set("2027-01-07 12:00");
  await rig.ok("admin.voucher.redeem", { code, uses: 1, idem: rig.idem() }, rig.staff);
  rig.clock.set("2027-01-08 12:00");
  await rig.ok("admin.voucher.raincheck", { code, reason: "rain", idem: rig.idem() }, rig.staff);
  rig.clock.set("2027-01-09 12:00");
  await rig.ok("admin.voucher.redeem", { code, uses: 1, idem: rig.idem() }, rig.staff);
  const report = await money(rig, "2027-01-05", "2027-01-09");
  assert.deepEqual([report.salesCents - report.refundsCents, report.netCents, report.creditsOwed.count], [2800, 2800, 0]);
  await rig.check();
});

test("deposits for visits still to come are held, and stop being held when the visit is over", async () => {
  const rig = await start(barber());
  const one = await deposit(rig, "2027-01-08 10:00");
  assert.equal((await money(rig, "2027-01-05", "2027-01-05")).depositsHeldCents, 2000);
  await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 500, idem: rig.idem() }, rig.owner);
  assert.equal((await money(rig, "2027-01-05", "2027-01-05")).depositsHeldCents, 1500);
  await rig.store.update("bookings", one.payment.booking_id, { status: "done" });
  assert.equal((await money(rig, "2027-01-05", "2027-01-05")).depositsHeldCents, 0);
});

test("a hold that was taken as the fee counts on the day it was taken, not on the day it was placed", async () => {
  const rig = await start(restaurant(), { at: "2027-01-10 12:00" });
  const made = await rig.ok("book.start", { lines: [{ id: "dinner" }], partySize: 2, slot: { start: rig.at("2027-01-12 19:00") }, client: rig.someone(), agreed: true, idem: rig.idem() });
  assert.equal(made.payment.mode, "hold");
  assert.equal((await rig.pay(made.payment)).ok, true);
  const booking = (await rig.rows("bookings"))[0];
  assert.equal((await rig.store.get("payments", made.payment.id)).settled_at, rig.at("2027-01-10 12:00"));
  rig.clock.set("2027-01-12 19:40");
  await rig.ok("admin.booking.noShow", { id: booking.id, fee: "policy" }, rig.owner);
  const hold = await rig.store.get("payments", made.payment.id);
  assert.deepEqual([hold.status, hold.captured_cents, hold.settled_at], ["succeeded", 4000, rig.at("2027-01-12 19:40")]);
  // A refund of a part of it, days later, does not move it.
  rig.clock.set("2027-01-14 10:00");
  await rig.ok("admin.refund", { paymentId: hold.id, amountCents: 1000, idem: rig.idem() }, rig.owner);
  const fees = async (day) => { const report = await money(rig, day, day); return [report.feesCents, report.refundsCents]; };
  assert.deepEqual([await fees("2027-01-10"), await fees("2027-01-12"), await fees("2027-01-14")], [[0, 0], [4000, 0], [0, 1000]]);
  await rig.check();
});

/* A small generator, so that a failing month can be made again. */
function dice(seed) {
  let state = seed;
  return function (most) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 4294967296) * most);
  };
}

async function randomMonth(rig, roll) {
  const hour = 3600000;
  const from = rig.at("2027-01-01 00:00");
  const when = () => from + roll(45) * DAY + roll(24) * hour + roll(3600) * 1000;
  const expected = { taken: [], back: [] };
  const pay = async (at, cents, more) => {
    const row = await rig.store.insert("payments", Object.assign({ kind: "balance", mode: ["pay", "saved", "cash", "reader"][roll(4)], status: "succeeded", amount_cents: cents, captured_cents: cents, settled_at: at, created_at: at, sample: true }, more));
    expected.taken.push([at, cents]);
    let left = cents;
    while (left > 0 && roll(4) === 0) {
      const part = 1 + roll(left);
      const day = at + roll(9) * DAY;
      await rig.store.insert("refunds", { payment_id: row.id, amount_cents: part, status: "succeeded", created_at: day });
      await rig.store.bump("payments", row.id, "refunded_cents", part);
      expected.back.push([day, part]);
      left -= part;
    }
    return row;
  };
  for (let i = 0; i < 60; i += 1) {
    const at = when();
    const cents = 100 + roll(20000);
    const tax = roll(2) ? Math.round(cents * 0.0775) : 0;
    const tip = roll(3000);
    const lines = [{ id: "cut", name: "Haircut", qty: 1, totalCents: Math.floor(cents / 3) }, { id: "fade", name: "Skin fade", qty: 2, totalCents: cents - Math.floor(cents / 3) }];
    made += 1;
    const status = ["done", "done", "done", "confirmed", "no_show", "cancelled"][roll(6)];
    const booking = await rig.store.insert("bookings", {
      ref: "R" + made, manage_hash: "rh" + made, status, start_at: at, end_at: at + hour, resource_id: ["ana", "ben"][roll(2)], lines, extras: roll(4) ? [] : [{ id: "x", name: "Oil", cents: 700, qty: 1 }],
      quote: { ok: true, lines, subtotalCents: cents, taxCents: tax, tipCents: 0, totalCents: cents + tax }
    });
    const bill = cents + tax + (booking.extras.length ? 700 : 0);
    if (["no_show", "cancelled"].includes(status)) {
      await pay(at, 1 + roll(bill), { kind: "fee_no_show", booking_id: booking.id });
      continue;
    }
    const first = 1 + roll(bill);
    await pay(at, first, { kind: "deposit", booking_id: booking.id });
    if (bill > first) await pay(at + roll(5) * DAY, bill - first + tip, { tip_cents: tip, booking_id: booking.id });
  }
  for (let i = 0; i < 12; i += 1) {
    const at = when();
    const kind = ["gift", "pack", "plan"][roll(3)];
    const cents = 1000 + roll(9000);
    const purchase = await sold(rig, kind, cents);
    await pay(at, cents, { kind, purchase_id: purchase.id });
    if (kind === "gift") {
      const voucher = await rig.store.insert("vouchers", { kind: "gift", initial_cents: cents, balance_cents: cents, purchase_id: purchase.id });
      await rig.store.insert("voucher_moves", { voucher_id: voucher.id, delta_cents: cents, reason: "issued", purchase_id: purchase.id, created_at: at });
      const used = 1 + roll(cents);
      const day = at + roll(20) * DAY;
      await rig.store.insert("voucher_moves", { voucher_id: voucher.id, delta_cents: -used, reason: "redeemed", created_at: day });
      await rig.store.bump("vouchers", voucher.id, "balance_cents", -used);
      expected.taken.push([day, used]);
    }
    if (kind === "pack") {
      const count = 3 + roll(5);
      await rig.store.insert("credits", { client_id: "cl_x", service_id: "cut", delta: count, reason: "pack", purchase_id: purchase.id, ref: purchase.id, created_at: at });
      for (let use = 0; use < count; use += 1) {
        await rig.store.insert("credits", { client_id: "cl_x", service_id: "cut", delta: -1, reason: "used", purchase_id: purchase.id, booking_id: "bk_" + purchase.id + use, ref: purchase.id + use, created_at: at + (use + 1) * 1000 });
      }
      expected.taken.push([at, cents]);
    }
  }
  return expected;
}

test("random months: every breakdown adds up to the same totals, and those to the rows", async () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    const rig = await start(barber(), { at: "2027-03-20 09:00" });
    const roll = dice(seed);
    const expected = await randomMonth(rig, roll);
    for (const [from, to] of [["2027-01-01", "2027-03-20"], ["2027-01-10", "2027-01-20"], ["2027-02-03", "2027-02-03"]]) {
      const report = await money(rig, from, to);
      const start_ = rig.at(from + " 00:00");
      const end = rig.at(Engine().time.addDays(to, 1) + " 00:00");
      const inside = (rows) => rows.filter((row) => row[0] >= start_ && row[0] < end).reduce((sum, row) => sum + row[1], 0);
      assert.equal(report.takenCents, inside(expected.taken), "seed " + seed + ": all that came in from " + from);
      assert.equal(report.refundsCents, inside(expected.back), "seed " + seed + ": all that went back from " + from);
      for (const row of report.byDay.concat(report.byHour, report.byMethod, report.byLine)) {
        for (const [name, value] of Object.entries(row)) if (typeof value === "number" && name !== "netCents") assert.ok(value >= 0, "seed " + seed + ": " + name + " is below zero");
      }
    }
  }
});

test("a year of rows: 400 days are added up quickly", async () => {
  const rig = await start(barber(), { at: "2027-12-31 09:00" });
  const first = rig.at("2027-01-01 10:00");
  await rig.store.tx(async (tx) => {
    for (let i = 0; i < 3000; i += 1) {
      const at = first + Math.floor(i / 10) * DAY + (i % 10) * 1800000;
      const id = "bk_year" + i;
      await tx.insert("bookings", {
        id, ref: "Y" + i, manage_hash: "y" + i, status: "done", start_at: at, end_at: at + 1800000, resource_id: i % 2 ? "ana" : "ben", lines: [{ id: "cut", qty: 1 }], sample: true,
        quote: { ok: true, lines: [{ id: "cut", name: "Haircut", qty: 1, totalCents: 4000 }], subtotalCents: 4000, taxCents: 0, tipCents: 0, totalCents: 4000 }
      });
      await tx.insert("payments", { kind: "deposit", mode: "pay", status: "succeeded", amount_cents: 2000, captured_cents: 2000, booking_id: id, settled_at: at - 2 * DAY, created_at: at - 2 * DAY, sample: true });
      const rest = await tx.insert("payments", { kind: "balance", mode: "saved", status: "succeeded", amount_cents: 2600, tip_cents: 600, captured_cents: 2600, refunded_cents: i % 40 ? 0 : 500, booking_id: id, settled_at: at, created_at: at, sample: true });
      if (i % 40 === 0) await tx.insert("refunds", { payment_id: rest.id, amount_cents: 500, status: "succeeded", created_at: at + DAY });
    }
  });
  // 3000 visits, 10 a day, and 6000 payments. About 200 ms by itself at the most.
  const report = await quick("admin.money, 400 days", 25, () => rig.ok("admin.money", { from: "2026-11-27", to: "2027-12-31" }, rig.owner));
  assertAddsUp(report);
  assert.equal(report.salesCents, 12000000);
});

test("the dates are checked", async () => {
  const rig = await start(barber());
  await rig.refused("admin.money", { from: "2027-01-05", to: "2027-01-04" }, "bad_request", rig.owner);
  assert.match((await rig.refused("admin.money", { from: "2025-01-01", to: "2027-01-04" }, "bad_request", rig.owner)).message, /400 days or fewer/);
  await rig.ok("admin.money", { from: "2025-12-02", to: "2027-01-05" }, rig.owner);
  await rig.refused("admin.money", {}, "not_allowed", rig.staff);
  assert.equal((await rig.ok("admin.money", {}, rig.owner)).byDay.length, 30);
});

test("a person sees their own visits and tips, and nobody else's", async () => {
  const rig = await start(barber(), { at: "2027-01-06 20:00" });
  const ana = await visit(rig, "2027-01-05 10:00");
  await paid(rig, "2027-01-05 10:40", 4600, { tip_cents: 600, booking_id: ana.id });
  const ben = await visit(rig, "2027-01-05 11:00", { resource: "ben" });
  await paid(rig, "2027-01-05 11:40", 9900, { tip_cents: 900, booking_id: ben.id });
  const range = { from: "2027-01-05", to: "2027-01-06" };
  const none = await rig.ok("admin.money.mine", range, rig.staff);
  assert.equal(none.resourceId, null);
  assert.match(none.message, /not linked to a calendar/);
  assert.equal(none.salesCents, 0);
  await rig.store.update("staff", rig.staff.staff.id, { resource_id: "ana" });
  const auth = Object.assign({}, rig.staff, { staff: await rig.store.get("staff", rig.staff.staff.id) });
  const mine = await rig.ok("admin.money.mine", range, auth);
  assert.deepEqual([mine.name, mine.visits, mine.salesCents, mine.tipsCents], ["Ana", 1, 4000, 600]);
  assert.deepEqual(mine.byDay.map((row) => [row.date, row.visits, row.tipsCents]), [["2027-01-05", 1, 600], ["2027-01-06", 0, 0]]);
  assert.equal(JSON.stringify(mine).includes("9000"), false);
});

/* ====================================================================
   Lists
   ==================================================================== */

test("payments: newest first, in pages, with who and what, by state", async () => {
  const rig = await start(barber(), { at: "2027-01-31 09:00" });
  const booking = await visit(rig, "2027-01-05 10:00");
  for (let i = 0; i < 60; i += 1) await paid(rig, "2027-01-" + String(5 + Math.floor(i / 5)).padStart(2, "0") + " 10:00", 1000 + i, { booking_id: booking.id });
  const all_ = await rig.ok("admin.payments", { from: "2027-01-01", to: "2027-01-31" }, rig.owner);
  assert.deepEqual([all_.total, all_.pages, all_.rows.length], [60, 2, 50]);
  assert.ok(all_.rows[0].createdAt >= all_.rows[49].createdAt);
  assert.equal(all_.rows[0].who, "Pat Sample");
  assert.equal(all_.rows[0].ref, booking.ref);
  assert.equal(all_.rows[0].what, "Rest of the visit");
  assert.equal(all_.rows[0].state, "paid");
  assert.equal((await rig.ok("admin.payments", { from: "2027-01-01", to: "2027-01-31", page: 2 }, rig.owner)).rows.length, 10);
  await rig.ok("admin.refund", { paymentId: all_.rows[0].id, amountCents: 100, reason: "Goodwill", idem: rig.idem() }, rig.owner);
  const back = await rig.ok("admin.payments", { from: "2027-01-01", to: "2027-01-31", status: "refunded" }, rig.owner);
  assert.equal(back.total, 1);
  assert.equal(back.rows[0].state, "partly refunded");
  assert.deepEqual([back.rows[0].refunds[0].amountCents, back.rows[0].refunds[0].reason, back.rows[0].leftCents], [100, "Goodwill", all_.rows[0].amountCents - 100]);
  assert.equal(JSON.stringify(back).includes("intent"), false);
  await rig.refused("admin.payments", { status: "odd" }, "bad_request", rig.owner);
});

test("messages show what was written, without the links and the codes", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  const gift = await rig.ok("gift.start", { amountCents: 5000, to: { name: "Ria", email: "ria@example.com" }, from: { name: "Gil", email: "gil@example.com" }, idem: rig.idem() });
  await rig.pay(gift.payment);
  await rig.sweep();
  const answer = await rig.ok("admin.messages", {}, rig.owner);
  assert.ok(answer.total >= 3);
  const text = JSON.stringify(answer);
  const code = await Ops().voucherCode(rig.ctx(), (await rig.rows("vouchers"))[0]);
  assert.equal(text.includes(one.token), false, "no manage token");
  assert.equal(text.includes(gift.token), false, "no purchase token");
  assert.equal(text.includes(code.code) || text.includes(code.shown), false, "no gift code");
  assert.equal(text.includes("ria@example.com") || text.includes("pat1@example.com"), false, "addresses are masked");
  const confirmed = answer.rows.find((row) => row.template === "booking_confirmed");
  assert.equal(confirmed.state, "sent");
  assert.ok(confirmed.text.length > 40 && confirmed.subject);
  assert.ok(confirmed.who);
  // A message about something that is gone still has its row.
  await rig.store.insert("messages", { template: "booking_confirmed", booking_id: "bk_gone", status: "held", error: "no mail service connected" });
  const odd = (await rig.ok("admin.messages", {}, rig.owner)).rows.find((row) => row.bookingId === "bk_gone");
  assert.equal(odd.state, "not sent: no mail service connected");
  await rig.refused("admin.messages", {}, "not_allowed", rig.staff);
});

test("who did what, in plain words", async () => {
  const rig = await start(barber());
  const one = await deposit(rig);
  await rig.ok("admin.refund", { paymentId: one.payment.id, amountCents: 500, idem: rig.idem() }, rig.owner);
  await save(rig, { set: { "services.cut.priceCents": 4800 } });
  await rig.store.insert("audit", { actor: "staff", staff_id: rig.staff.staff.id, action: "admin.something.newThing", target: null, detail: null });
  const answer = await rig.ok("admin.audit", {}, rig.owner);
  const refund = answer.rows.find((row) => row.action === "admin.refund");
  assert.deepEqual([refund.who, refund.did, refund.about], ["Olive", "Refunded a payment", "Deposit"]);
  const price = answer.rows.find((row) => row.action === "catalog.changed");
  assert.deepEqual(price.changes, ["services.cut.priceCents: from 4000 to 4800"]);
  assert.equal(answer.rows.find((row) => row.action === "admin.something.newThing").did, "Something new thing");
  assert.equal((await rig.ok("admin.audit", { staffId: rig.staff.staff.id }, rig.owner)).total, 1);
  assert.equal((await rig.ok("admin.audit", { action: "admin.refund" }, rig.owner)).total, 1);
  assert.equal((await rig.ok("admin.audit", { from: "2026-12-01", to: "2026-12-02" }, rig.owner)).total, 0);
});

test("every console operation that writes has words of its own in the audit list", async () => {
  await start(barber());
  const rig = await start(barber());
  const names = Ops().list().filter((op) => op.writes && /^(admin|staff)\./.test(op.name)).map((op) => op.name).filter((name) => !/^staff\.link$/.test(name));
  const named = new Set((await rig.ok("admin.audit", {}, rig.owner)).actions.map((one) => one.action));
  assert.deepEqual(names.filter((name) => !named.has(name)), []);
});

/* ====================================================================
   People
   ==================================================================== */

test("adding someone, linking their calendar, and switching them off signs them out", async () => {
  const rig = await start(barber());
  const ana = await rig.ok("admin.staff.save", { name: "Ana", email: "Ana@Example.com", resourceId: "ana" }, rig.owner);
  assert.deepEqual([ana.staff.email, ana.staff.role, ana.staff.resourceName, ana.staff.active], ["ana@example.com", "staff", "Ana", true]);
  const session = await rig.store.tx((tx) => Ops().signIn(rig.ctx(), tx, "staff", ana.staff.id));
  assert.equal((await Ops().whoIs(rig.ctx(), session.token)).kind, "staff");
  const off = await rig.ok("admin.staff.save", { id: ana.staff.id, active: false }, rig.owner);
  assert.equal(off.message, "Ana is switched off and signed out everywhere.");
  assert.equal(off.staff.signedIn, false);
  assert.equal((await Ops().whoIs(rig.ctx(), session.token)).kind, "public");
  assert.equal((await rig.rows("sessions")).length, 0);
  const list = await rig.ok("admin.staff", {}, rig.owner);
  assert.equal(list.rows.length, 3);
  assert.equal(list.rows.find((row) => row.name === "Olive").you, true);
  assert.deepEqual(list.resources, [{ id: "ana", name: "Ana" }, { id: "ben", name: "Ben" }]);
  assert.equal((await rig.rows("staff", { id: ana.staff.id }))[0].name, "Ana", "nothing but active changed");
});

test("one owner always stays", async () => {
  const rig = await start(barber());
  const id = rig.owner.staff.id;
  for (const change of [{ active: false }, { role: "staff" }]) {
    assert.match((await rig.refused("admin.staff.save", Object.assign({ id }, change), "not_allowed", rig.owner)).message, /one owner/);
  }
  await rig.ok("admin.staff.save", { id: rig.staff.staff.id, role: "owner" }, rig.owner);
  await rig.ok("admin.staff.save", { id, role: "staff" }, rig.owner);
  await rig.refused("admin.staff.save", { id: rig.staff.staff.id, active: false }, "not_allowed", rig.owner);
  // Two owners who switch each other off at the same moment: one of them stays.
  const two = await start(barber());
  const other = await two.asStaff("owner", "Otto");
  const answers = await Promise.all([two.call("admin.staff.save", { id: other.staff.id, active: false }, two.owner), two.call("admin.staff.save", { id: two.owner.staff.id, active: false }, other)]);
  assert.equal(answers.filter((answer) => answer.ok).length, 1);
});

test("a new email ends the other sessions and keeps this one; a taken or missing one is refused", async () => {
  const rig = await start(barber());
  const mine = await rig.store.insert("sessions", { id: "ss_mine", kind: "staff", subject_id: rig.owner.staff.id, token_hash: "a", expires_at: rig.clock.now() + DAY });
  await rig.store.insert("sessions", { id: "ss_old", kind: "staff", subject_id: rig.owner.staff.id, token_hash: "b", expires_at: rig.clock.now() + DAY });
  const auth = Object.assign({}, rig.owner, { session: mine });
  await rig.ok("admin.staff.save", { id: rig.owner.staff.id, email: "new@example.com" }, auth);
  assert.deepEqual((await rig.rows("sessions")).map((row) => row.id), ["ss_mine"]);
  assert.match((await rig.refused("admin.staff.save", { name: "Copy", email: "NEW@example.com" }, "conflict", rig.owner)).message, /already signs in with that email/);
  await rig.refused("admin.staff.save", { name: "Nobody" }, "bad_request", rig.owner);
  await rig.refused("admin.staff.save", { email: "a@example.com" }, "bad_request", rig.owner);
  await rig.refused("admin.staff.save", { name: "Ana", email: "a@example.com", resourceId: "nothing" }, "bad_request", rig.owner);
  await rig.refused("admin.staff.save", { id: "sf_nothing", name: "X" }, "not_found", rig.owner);
  await rig.refused("admin.staff.save", { name: "Ana", email: "a@example.com" }, "not_allowed", rig.staff);
});

test("a station: a device that is signed in for 16 hours, and can be switched off", async () => {
  const rig = await start(restaurant());
  const open = await rig.ok("admin.station.open", { name: "Kitchen" }, rig.owner);
  assert.equal(open.session.expiresAt, rig.clock.now() + 16 * 3600000);
  assert.deepEqual([open.staff.role, open.staff.email], ["station", null]);
  const auth = await Ops().whoIs(rig.ctx(), open.session.token);
  assert.equal(auth.staff.role, "station");
  await rig.refused("admin.refund", { paymentId: "py_x" }, "not_allowed", auth);
  await rig.refused("admin.money.mine", {}, "not_allowed", auth);
  await rig.ok("admin.station.open", { name: "Kitchen" }, rig.owner);
  assert.equal((await rig.rows("staff", { role: "station" })).length, 1, "the same station again is not a second one");
  await rig.refused("admin.staff.save", { id: open.staff.id, role: "owner" }, "bad_request", rig.owner);
  await rig.ok("admin.staff.save", { id: open.staff.id, active: false }, rig.owner);
  assert.equal((await Ops().whoIs(rig.ctx(), open.session.token)).kind, "public");
  await rig.refused("admin.station.open", { name: "Kitchen" }, "not_allowed", rig.staff);
});

/* ====================================================================
   Exports, status, starting again
   ==================================================================== */

function readCsv(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const row = rows[rows.length - 1];
    const letter = text[i];
    if (quoted) {
      if (letter === "\"" && text[i + 1] === "\"") { row[row.length - 1] += "\""; i += 1; } else if (letter === "\"") quoted = false;
      else row[row.length - 1] += letter;
    } else if (letter === "\"") quoted = true;
    else if (letter === ",") row.push("");
    else if (letter === "\r") { rows.push([""]); i += 1; } else row[row.length - 1] += letter;
  }
  return rows.slice(0, -1);
}

test("exports read back as they were, and a name can not run as a formula", async () => {
  const rig = await start(barber());
  const booking = await visit(rig, "2027-01-05 10:00");
  await rig.store.update("bookings", booking.id, { contact: { name: "=HYPERLINK(1)", email: "x@example.com", phone: "+1 555 010 0100" } });
  await paid(rig, "2027-01-05 10:30", 4605, { booking_id: booking.id, tip_cents: 605, card_last4: "4242" });
  await rig.store.insert("clients", { name: "Li, \"Bo\"\nSample", email: "li@example.com", email_lc: "li@example.com", tags: ["regular", "early"] });
  const range = { from: "2027-01-05", to: "2027-01-05" };
  const bookings = await rig.ok("admin.export", Object.assign({ what: "bookings" }, range), rig.owner);
  assert.equal(bookings.name, "bookings-2027-01-05-to-2027-01-05.csv");
  const rows = readCsv(bookings.text);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][rows[0].indexOf("Name")], "'=HYPERLINK(1)");
  assert.equal(rows[1][rows[0].indexOf("Phone")], "'+1 555 010 0100");
  assert.deepEqual([rows[1][1], rows[1][2], rows[1][rows[0].indexOf("Total")]], ["2027-01-05", "10:00", "40"]);
  const payments = readCsv((await rig.ok("admin.export", Object.assign({ what: "payments" }, range), rig.owner)).text);
  assert.equal(payments[1][payments[0].indexOf("Amount")], "46.05");
  assert.equal(payments[1][payments[0].indexOf("How")], "Card");
  const clients = await rig.ok("admin.export", { what: "clients" }, rig.owner);
  assert.equal(clients.count, 1);
  assert.equal(readCsv(clients.text)[1][0], "Li, \"Bo\"\nSample");
  assert.equal((await rig.ok("admin.export", Object.assign({ what: "orders" }, range), rig.owner)).count, 0);
  assert.equal((await rig.rows("audit", { action: "admin.export" })).length, 4);
  await rig.refused("admin.export", { what: "staff" }, "bad_request", rig.owner);
  await rig.refused("admin.export", { what: "clients" }, "not_allowed", rig.staff);
});

test("what is connected, and when it last worked", async () => {
  const rig = await start(barber());
  let status = await rig.ok("admin.status", {}, rig.owner);
  assert.equal(status.payments.mode, "test");
  assert.deepEqual([status.payments.lastAt, status.sweep.lastAt, status.sweep.late], [null, null, true]);
  await deposit(rig);
  await rig.sweep();
  rig.clock.forward("5m");
  await rig.store.insert("events", { id: "evt_1", type: "payment_intent.succeeded" });
  await rig.store.insert("events", { id: "checkout:1", type: "x" });
  status = await rig.ok("admin.status", {}, rig.owner);
  assert.equal(status.sweep.late, false);
  assert.equal(status.sweep.lastAt, rig.clock.now() - 5 * 60000);
  assert.equal(status.payments.lastEventAt, rig.clock.now());
  assert.equal(status.email.state, "ok");
  assert.equal(status.texts.state, "off");
  rig.clock.forward("1h");
  rig.mailFails = "the address was refused";
  await rig.store.insert("messages", { template: "booking_confirmed", status: "held", error: "no mail service connected" });
  status = await rig.ok("admin.status", {}, rig.owner);
  assert.deepEqual([status.email.state, status.email.held, status.sweep.late], ["trouble", 1, true]);
  assert.match(status.email.message, /no mail service connected/);
  assert.equal((await (await start(barber(), { demo: true })).ok("admin.status", {}, rig.owner)).payments.mode, "demo");
  assert.deepEqual(status.confirm, [], "nothing to say yes to");
  const waiting = await start(Object.assign(barber(), { demo: false, preview: true, confirm: { prices: false, hours: true, cards: false } }));
  assert.deepEqual((await waiting.ok("admin.status", {}, waiting.owner)).confirm, ["prices", "cards"]);
  const saved = await save(waiting, { set: { "confirm.prices": true } });
  assert.equal(saved.config.confirm.prices, true);
  assert.deepEqual((await waiting.ok("admin.status", {}, waiting.owner, await fresh(waiting))).confirm, ["cards"]);
  await waiting.refused("admin.catalog.save", { set: { "confirm.cards": "yes" } }, "bad_request", waiting.owner);
});

test("starting the demo again: only in a demo, and the person stays signed in", async () => {
  await import("../seed.js");
  const live = await start(barber());
  await live.refused("admin.demo.reset", {}, "not_allowed", live.owner);
  const rig = await start(barber(), { demo: true });
  const session = await rig.store.tx((tx) => Ops().signIn(rig.ctx(), tx, "staff", rig.owner.staff.id));
  const auth = await Ops().whoIs(rig.ctx(), session.token);
  await save(rig, { set: { "services.cut.priceCents": 9900 } });
  const one = await deposit(rig);
  const done = await rig.ok("admin.demo.reset", {}, auth, await fresh(rig));
  assert.equal(done.reset, true);
  assert.equal(await rig.store.get("bookings", one.payment.booking_id), null);
  assert.equal(await rig.store.get("shops", rig.shop.id) === null || !((await rig.store.get("shops", rig.shop.id)).config), true, "the changed prices are gone");
  assert.ok((await rig.rows("bookings")).length > 20, "and there is activity again");
  assert.equal((await Ops().whoIs(rig.ctx(), session.token)).staff.id, rig.owner.staff.id);
  await rig.ok("admin.demo.reset", {}, await Ops().whoIs(rig.ctx(), session.token));
  await rig.check();
});
