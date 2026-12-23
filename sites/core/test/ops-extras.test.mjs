/* Gift cards, packs, plans, prepaid codes and discount codes: node --test sites/core/test/ops-extras.test.mjs

   January 5, 2027 is a Tuesday. A haircut is $40, a massage $120, a sauna session $35. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { start as startRig, load } from "./harness.mjs";
import { barber, carcare, restaurant, spa } from "./shops.mjs";

await load();
const Ops = globalThis.CoreOps;
const SECOND = 1000, MINUTE = 60 * SECOND, DAY = 24 * 60 * MINUTE;

/* ---------- helpers ---------- */

async function shopOf(make, options) {
  const settings = options || {};
  const shop = make();
  if (settings.shop) settings.shop(shop);
  return startRig(shop, { at: settings.at || "2027-01-05 09:00", demo: settings.demo });
}

/* The books of the rig, and three more of our own: uses add up like money does, no table holds a code that works,
   and no message does either. */
async function books(rig) {
  await rig.check();
  const codes = [];
  for (const voucher of await rig.rows("vouchers")) {
    const moves = await rig.rows("voucher_moves", { voucher_id: voucher.id });
    if (voucher.uses_left !== null) assert.equal(voucher.uses_left, moves.reduce((sum, row) => sum + row.delta_uses, 0), voucher.id + ": the uses are what their moves add up to");
    const first = moves.filter((row) => row.reason === "issued");
    assert.equal(first.length, 1, "one starting row");
    const code = await Ops.voucherCode(rig.ctx(), voucher);
    assert.equal(code.hash, voucher.code_hash);
    codes.push(code.code, code.shown);
  }
  for (const table of Object.keys(globalThis.CoreTables.tables)) {
    const text = JSON.stringify(await rig.rows(table));
    for (const code of codes) assert.ok(!text.includes(code), table + " holds a code");
  }
  for (const client of await rig.rows("clients")) {
    for (const row of await Ops.value.credits(rig.ctx(), rig.store, client.id)) assert.ok(row.left >= 0, "credits below zero");
  }
}

const voucherOf = async (rig, where) => (await rig.rows("vouchers", where))[0];
const codeOf = async (rig, voucher) => (await Ops.voucherCode(rig.ctx(), voucher)).shown;
const movesOf = async (rig, id) => (await rig.rows("voucher_moves", { voucher_id: id })).map((row) => [row.reason, row.delta_cents, row.delta_uses]);
const queued = (rig, template) => rig.rows("messages", { template });
const change = (rig, fn) => rig.store.tx((tx) => fn(rig.ctx(), tx));
const purchaseOf = async (rig, token) => Ops.byToken(rig.ctx(), rig.store, "purchase", token);

async function pays(rig, name, args, auth) {
  const made = await rig.ok(name, Object.assign({ idem: rig.idem() }, args), auth);
  const done = made.payment ? await rig.pay(made.payment) : null;
  if (done) assert.equal(done.status, "succeeded", JSON.stringify(done));
  return made;
}

/* A gift card for the buyer, ready to spend. */
async function card(rig, cents, more) {
  const made = await pays(rig, "gift.start", Object.assign({ amountCents: cents, from: rig.someone() }, more));
  const purchase = await purchaseOf(rig, made.token);
  const voucher = await voucherOf(rig, { purchase_id: purchase.id });
  return { made, purchase, id: voucher.id, code: await codeOf(rig, voucher), row: () => rig.store.get("vouchers", voucher.id), balance: async () => (await rig.store.get("vouchers", voucher.id)).balance_cents };
}

/* A booking or an order row to spend on, without the files that make real ones. */
async function bill(rig, table, more) {
  const isOrder = table === "orders";
  const at = (more && more.start_at) || rig.clock.now();
  const row = await rig.store.insert(table, Object.assign(isOrder ? { status: "received", lines: [], quote: { totalCents: 0 } } : {
    ref: "B-" + (await rig.rows("bookings")).length, status: "done", mode: "exact", start_at: at, end_at: at + 30 * MINUTE, lines: [], quote: { totalCents: 0 }
  }, more));
  if (!isOrder) await rig.store.insert("reservations", { resource_id: "chair-" + row.ref, booking_id: row.id, start_at: row.start_at, end_at: row.end_at, units: 1, capacity: 1, active: true });
  return row;
}

async function callOff(rig, booking) {
  await rig.store.tx(async (tx) => {
    await tx.update("bookings", booking.id, { status: "cancelled" });
    await tx.release(booking.id);
  });
}

const stoppedWith = (code, words) => (err) => err.code === code && (!words || words.test(err.coreStop.message));

const quoteOf = async (rig, request, auth) => {
  const facts = await Ops.value.facts(rig.ctx(auth), rig.store, request, auth && auth.client ? auth.client : null);
  return globalThis.CoreEngine.quote(rig.config, request, facts);
};

/* ---------- gift cards ---------- */

test("a gift card for oneself: made after payment, one starting row, the code by email and on the page", async () => {
  const rig = await shopOf(barber);
  const buyer = rig.someone();
  const made = await rig.ok("gift.start", { amountCents: 5000, from: buyer, design: "plain", idem: rig.idem() });
  assert.equal(made.purchase.status, "pending");
  assert.equal(made.payment.amountCents, 5000);
  assert.equal((await rig.rows("vouchers")).length, 0, "nothing exists before it is paid");
  assert.deepEqual((await rig.ok("purchase.get", { token: made.token })).vouchers, []);
  await rig.pay(made.payment);
  await rig.pay(made.payment); // the page asks twice

  const voucher = await voucherOf(rig);
  assert.equal((await rig.rows("vouchers")).length, 1);
  assert.deepEqual([voucher.kind, voucher.status, voucher.initial_cents, voucher.balance_cents, voucher.uses_left], ["gift", "active", 5000, 5000, null]);
  assert.deepEqual(await movesOf(rig, voucher.id), [["issued", 5000, 0]]);
  const seen = await rig.ok("purchase.get", { token: made.token });
  assert.equal(seen.purchase.status, "paid");
  assert.equal(seen.vouchers[0].shown, await codeOf(rig, voucher));
  assert.equal(seen.vouchers[0].qr, seen.vouchers[0].code);
  assert.equal(seen.vouchers[0].balanceCents, 5000);
  assert.equal(seen.vouchers[0].left, "$50 is left on it.");
  assert.equal(seen.canCancel, false);
  assert.equal((await queued(rig, "code_ready")).length, 1);
  assert.equal((await queued(rig, "gift_delivery")).length, 0);

  await rig.sweep();
  const mail = rig.mail.find((one) => one.to === buyer.email && /code/i.test(one.subject));
  assert.ok(mail.text.includes(await codeOf(rig, voucher)), "the mail has the code, worked out when it was sent");
  await books(rig);
});

test("a gift card for someone else: they get the code, the buyer gets the last four characters and no more", async () => {
  const rig = await shopOf(spa);
  const buyer = rig.someone();
  const made = await pays(rig, "gift.start", {
    amountCents: 12000, from: buyer, to: { name: "Rosa Sample", email: "rosa@example.com" }, message: "Happy birthday, Rosa", design: "leaf",
    sign: [[[10, 20], [30, 40]], [[500, 0], [1000, 1000]]]
  });
  const voucher = await voucherOf(rig);
  const code = await codeOf(rig, voucher);
  assert.equal(voucher.client_id, null, "not in the buyer's account");
  assert.equal(voucher.recipient.email, "rosa@example.com");
  assert.ok(voucher.delivered_at);

  const seen = await rig.ok("purchase.get", { token: made.token });
  const text = JSON.stringify(seen);
  assert.ok(!text.includes(code) && !text.includes(code.replace(/-/g, "")), "the buyer never sees the code");
  assert.ok(!text.includes("rosa@example.com"), "nor the whole address of the other person");
  assert.equal(seen.vouchers[0].hint, code.slice(-4));
  assert.deepEqual([seen.vouchers[0].code, seen.vouchers[0].shown, seen.vouchers[0].qr, seen.vouchers[0].balanceCents, seen.vouchers[0].status, seen.vouchers[0].delivered], [null, null, null, null, null, true]);

  await rig.sweep();
  const toRosa = rig.mail.filter((one) => one.to === "rosa@example.com");
  const toBuyer = rig.mail.filter((one) => one.to === buyer.email);
  assert.equal(toRosa.length, 1);
  assert.ok(toRosa[0].text.includes(code) && toRosa[0].text.includes("Happy birthday, Rosa"));
  assert.ok(toBuyer.length && toBuyer.every((one) => !one.text.includes(code)), "no mail to the buyer has the code");

  const opened = await rig.ok("gift.open", { code });
  assert.deepEqual([opened.from, opened.to, opened.message, opened.design, opened.service, opened.balanceCents, opened.shown], [buyer.name, "Rosa Sample", "Happy birthday, Rosa", "leaf", null, 12000, code]);
  assert.deepEqual(opened.sign, [[[10, 20], [30, 40]], [[500, 0], [1000, 1000]]]);
  assert.ok(!JSON.stringify(opened).includes(buyer.email));
  await books(rig);
});

test("the buyer gets their drawn signature back with the purchase link, and with nothing else", async () => {
  const rig = await shopOf(barber);
  const sign = [[[10, 20], [30, 40]], [[500, 0], [1000, 1000]]];
  const args = { amountCents: 2500, from: rig.someone(), to: { name: "Uncle Sam Ple" }, message: "For you", sign, idem: rig.idem() };
  const made = await rig.ok("gift.start", args);
  await rig.pay(made.payment);
  const seen = await rig.ok("purchase.get", { token: made.token });
  assert.deepEqual(seen.sign, sign);
  assert.deepEqual((await rig.ok("gift.open", { code: seen.vouchers[0].shown })).sign, seen.sign, "the same drawing the other person sees");
  // Sent to someone else, it is still the drawing of the one who bought it.
  const sent = await pays(rig, "gift.start", Object.assign({}, args, { to: { name: "Rosa Sample", email: "rosa@example.com" }, idem: rig.idem() }));
  assert.deepEqual((await rig.ok("purchase.get", { token: sent.token })).sign, sign);

  const drawn = JSON.stringify(sign);
  const others = [made, await rig.ok("pay.settle", { paymentId: made.payment.id, token: made.payment.token }), await rig.ok("gift.check", { code: seen.vouchers[0].shown }), await rig.ok("admin.vouchers", {}, rig.owner),
    await rig.ok("admin.payments", { from: "2027-01-01", to: "2027-01-31" }, rig.owner), seen.purchase, seen.vouchers];
  for (const answer of others) assert.ok(!JSON.stringify(answer).includes(drawn), JSON.stringify(answer).slice(0, 200));
  await rig.sweep();
  assert.ok(!JSON.stringify(rig.mail).includes(drawn));
  await rig.refused("purchase.get", { token: made.token.slice(0, -2) + "xx" }, "not_found");
  // Nothing drawn, or nothing to draw on.
  assert.equal((await rig.ok("purchase.get", { token: (await pays(rig, "gift.start", { amountCents: 2500, from: rig.someone() })).token })).sign, null);
  assert.equal((await rig.ok("purchase.get", { token: (await pays(rig, "pack.start", { packId: "five-cuts", client: rig.someone() })).token })).sign, null);
  await books(rig);
});

test("gift.check and gift.open say which treatment it is, so that a page can start the booking with it", async () => {
  const rig = await shopOf(barber);
  const made = await pays(rig, "gift.start", { serviceId: "cut", from: rig.someone(), to: { name: "Uncle Sam Ple" } });
  const code = (await rig.ok("purchase.get", { token: made.token })).vouchers[0].shown;
  const read = async () => [await rig.ok("gift.check", { code }), await rig.ok("gift.open", { code })].map((one) => [one.service, one.serviceId]);
  assert.deepEqual(await read(), [["Haircut", "cut"], ["Haircut", "cut"]]);
  const lines = [{ id: (await rig.ok("gift.open", { code })).serviceId, qty: 1 }];
  assert.ok((await rig.ok("slots.day", { lines, date: "2027-01-07" })).slots.length, "it goes straight into a booking");

  const money = await pays(rig, "gift.start", { amountCents: 2500, from: rig.someone() });
  const plain = (await rig.ok("purchase.get", { token: money.token })).vouchers[0].shown;
  for (const name of ["gift.check", "gift.open"]) assert.deepEqual([(await rig.ok(name, { code: plain })).service, (await rig.ok(name, { code: plain })).serviceId], [null, null], name);

  // The shop does not show it any more: it still says what the gift is for, and no page tries to book it.
  rig.config.index.services.cut.hidden = true;
  assert.deepEqual(await read(), [["Haircut", null], ["Haircut", null]]);
  await books(rig);
});

test("no email for the other person: the buyer gets the code and prints it", async () => {
  const rig = await shopOf(barber);
  const made = await pays(rig, "gift.start", { amountCents: 2500, from: rig.someone(), to: { name: "Uncle Sam Ple" } });
  const seen = await rig.ok("purchase.get", { token: made.token });
  assert.ok(seen.vouchers[0].shown);
  assert.equal((await queued(rig, "code_ready")).length, 1);
  assert.equal((await rig.ok("gift.open", { code: seen.vouchers[0].shown })).to, "Uncle Sam Ple");
  const self = rig.someone();
  await pays(rig, "gift.start", { amountCents: 2500, from: self, to: { name: "Me", email: self.email.toUpperCase() } });
  assert.equal((await queued(rig, "gift_delivery")).length, 0, "one's own address is not someone else");
  await books(rig);
});

test("the language someone buys in stays with the purchase, and the messages about it carry it", async () => {
  // What the words are written from, for every message about a purchase.
  const said = async (rig, purchase) => {
    const out = {};
    const real = globalThis.CoreEngine.message;
    try {
      for (const row of await rig.rows("messages", { purchase_id: purchase.id })) {
        if (row.template === "owner_alert") continue;
        globalThis.CoreEngine.message = (name, data, config) => { out[name] = data.lang; return real(name, data, config); };
        await Ops.compose(rig.ctx(), row);
      }
    } finally {
      globalThis.CoreEngine.message = real;
    }
    return out;
  };
  const sauna = await shopOf(spa);
  const es = (more) => Object.assign(sauna.someone(more), { lang: "es" });
  for (const [name, args, count] of [["gift.start", { amountCents: 5000, from: es() }], ["pack.start", { packId: "five", client: es() }], ["pack.start", { packId: "book", client: es() }], ["plan.start", { planId: "monthly", client: es() }]]) {
    const made = await pays(sauna, name, args);
    const purchase = await purchaseOf(sauna, made.token);
    assert.equal(purchase.contact.lang, "es", name);
    const langs = await said(sauna, purchase);
    assert.ok(Object.keys(langs).length > 0, name + " sends something");
    assert.deepEqual([...new Set(Object.values(langs))], ["es"], name + " " + JSON.stringify(langs));
  }
  const counter = async (more) => {
    const sale = await sauna.ok("admin.purchase.new", Object.assign({ packId: "five", pay: "cash", client: es(), idem: sauna.idem() }, more), sauna.staff);
    return (await sauna.rows("purchases", { id: sale.purchase.id }))[0];
  };
  assert.equal((await counter()).contact.lang, "es");
  const linked = await counter({ pay: "link" });
  assert.deepEqual(await said(sauna, linked), { payment_link: "es" });
  await sauna.ok("admin.voucher.issue", { amountCents: 2000, to: { name: "Ro", email: "ro@example.com", lang: "es" }, pay: "none", idem: sauna.idem() }, sauna.owner);
  assert.deepEqual((await sauna.rows("purchases", { kind: "gift" })).map((row) => row.contact.lang), ["es", "es"]);
  // A gift for someone else, who reads another language than the buyer.
  await sauna.ok("admin.voucher.issue", { amountCents: 2000, client: es(), to: { name: "Lee", email: "lee@example.com", lang: "fr" }, pay: "none", idem: sauna.idem() }, sauna.owner);
  const both = (await sauna.rows("purchases", { kind: "gift" })).find((row) => row.detail.to && row.detail.to.name === "Lee");
  assert.deepEqual([both.contact.lang, (await said(sauna, both)).gift_delivery], ["es", "fr"]);
  // Nothing is made up when nothing was said.
  const plain = await pays(sauna, "gift.start", { amountCents: 2500, from: sauna.someone() });
  assert.ok(!("lang" in (await purchaseOf(sauna, plain.token)).contact));
});

test("what gift.start refuses", async () => {
  const rig = await shopOf(barber);
  let tries = 0;
  const no = async (more, code, field) => {
    tries += 1;
    rig.ip = "203.0.113." + tries; // not what is tested here: how much one address may ask for
    const error = await rig.refused("gift.start", Object.assign({ from: rig.someone(), idem: rig.idem() }, more), code);
    if (field) assert.equal(error.field, field);
    assert.ok(!/[!–—]/.test(error.message), error.message);
  };
  await no({ amountCents: 999 }, "bad_request");
  await no({ amountCents: 50001 }, "bad_request");
  await no({}, "bad_request", "amountCents");
  await no({ amountCents: 5000, serviceId: "cut" }, "bad_request", "amountCents");
  await no({ serviceId: "shave" }, "bad_request");
  await no({ amountCents: 5000, design: "leaf" }, "bad_request", "design");
  await no({ amountCents: 5000, message: "see https://bad.example/x" }, "bad_request", "message");
  await no({ amountCents: 5000, message: "x".repeat(301) }, "bad_request", "message");
  await no({ amountCents: 5000, from: { name: "No Mail", phone: "555-010-2222" } }, "bad_request", "from.email");
  await no({ amountCents: 5000, deliverAt: rig.at("2027-01-09 09:00") }, "bad_request", "to.email");
  await no({ amountCents: 5000, to: { name: "Ro", email: "ro@example.com" }, deliverAt: rig.at("2028-01-07 09:00") }, "too_far", "deliverAt");
  await no({ amountCents: 5000, sign: [[[1, 2, 3]]] }, "bad_request");
  await no({ amountCents: 5000, sign: [[[1, 2000]]] }, "bad_request");
  await no({ amountCents: 5000, sign: [Array.from({ length: 500 }, () => [1, 1]), Array.from({ length: 500 }, () => [1, 1])] }, "bad_request", "sign");
  assert.equal((await rig.rows("purchases")).length, 0);
  const none = await shopOf(carcare);
  await none.refused("gift.start", { amountCents: 5000, from: none.someone(), idem: none.idem() }, "bad_request");
  await books(rig);
});

test("the same request twice is one purchase, and other details with the same key are refused", async () => {
  const rig = await shopOf(barber);
  const args = { amountCents: 5000, from: rig.someone(), idem: rig.idem() };
  const one = await rig.ok("gift.start", args);
  const two = await rig.ok("gift.start", args);
  assert.equal(two.token, one.token);
  assert.equal(two.payment.id, one.payment.id);
  await rig.refused("gift.start", Object.assign({}, args, { amountCents: 6000 }), "conflict");
  await rig.pay(one.payment);
  const three = await rig.ok("gift.start", args);
  assert.deepEqual([three.payment, three.token, three.purchase.status], [null, null, "paid"], "only the views once it is paid");
  assert.equal((await rig.rows("purchases")).length, 1);
  assert.equal((await rig.rows("vouchers")).length, 1);
  await books(rig);
});

test("a gift card that goes out on a later day, across the change to summer time", async () => {
  const rig = await shopOf(barber, { at: "2027-03-10 12:00" });
  const day = rig.at("2027-03-15 08:00"); // the clocks change on March 14
  const buyer = rig.someone();
  await pays(rig, "gift.start", { amountCents: 5000, from: buyer, to: { name: "Ro", email: "ro@example.com" }, deliverAt: day });
  const voucher = await voucherOf(rig);
  assert.deepEqual([voucher.deliver_at, voucher.delivered_at], [day, null]);
  await rig.sweep();
  const note = rig.mail.find((one) => one.to === buyer.email && /gift/i.test(one.subject));
  assert.ok(/March 15|Mar 15/.test(note.text), note.text);
  await rig.refused("admin.voucher.resend", { id: voucher.id }, "not_allowed", rig.owner);
  rig.clock.set("2027-03-15 07:59");
  await rig.sweep();
  assert.equal(rig.mail.filter((one) => one.to === "ro@example.com").length, 0);
  rig.clock.set("2027-03-15 08:00");
  await Promise.all([rig.sweep(), rig.sweep()]);
  await rig.sweep();
  assert.equal(rig.mail.filter((one) => one.to === "ro@example.com").length, 1, "once, however often the sweep runs");
  assert.equal((await voucherOf(rig)).delivered_at, day);
  await books(rig);
});

test("an end date counts from the day it goes out and includes that day", async () => {
  const rig = await shopOf(barber, { shop: (shop) => { shop.gift.expiresDays = 30; } });
  const mine = await card(rig, 5000);
  assert.equal((await mine.row()).expires_at, rig.at("2027-02-04 23:59"));
  await pays(rig, "gift.start", { amountCents: 5000, from: rig.someone(), to: { name: "Ro", email: "ro@example.com" }, deliverAt: rig.at("2027-01-20 08:00") });
  assert.equal((await voucherOf(rig, { deliver_at: { ne: null } })).expires_at, rig.at("2027-02-19 23:59"));
  rig.clock.set("2027-02-04 23:58");
  assert.equal((await rig.ok("gift.check", { code: mine.code })).works, true);
  rig.clock.set("2027-02-05 00:00");
  const over = await rig.ok("gift.check", { code: mine.code });
  assert.deepEqual([over.works, over.balanceCents], [false, 5000]);
  assert.match(over.why, /ended/);
  await assert.rejects(Ops.value.facts(rig.ctx(), rig.store, { kind: "booking", lines: [], giftCode: mine.code }, null), stoppedWith("gift_invalid", /ended/));
  await books(rig);
});

test("a payment that is declined, given up, or never finished leaves no gift card", async () => {
  const rig = await shopOf(barber);
  const made = await rig.ok("gift.start", { amountCents: 5000, from: rig.someone(), idem: rig.idem() });
  await rig.pay(made.payment, "declined");
  assert.equal((await rig.rows("vouchers")).length, 0);
  rig.clock.forward("31m");
  await rig.sweep();
  assert.equal((await rig.ok("purchase.get", { token: made.token })).purchase.status, "cancelled");
  const again = await rig.ok("gift.start", { amountCents: 5000, from: rig.someone(), idem: rig.idem() });
  await rig.pay(again.payment);
  assert.equal((await rig.rows("vouchers")).length, 1);
  await books(rig);
});

/* ---------- spending a balance ---------- */

test("one card across a booking and an order: partial use, given back once, active again", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const booking = await bill(rig, "bookings");
  const order = await bill(rig, "orders");
  const take = (cents, ids) => change(rig, (ctx, tx) => Ops.value.take(ctx, tx, Object.assign({ quote: { giftCents: cents, lines: [] }, request: { giftCode: gift.code } }, ids)));
  await take(3000, { booking_id: booking.id });
  assert.equal(await gift.balance(), 2000);
  await take(3000, { booking_id: booking.id }); // asked again for the same booking
  assert.equal(await gift.balance(), 2000);
  await take(2000, { order_id: order.id });
  assert.deepEqual([(await gift.row()).status, await gift.balance()], ["used", 0]);
  await assert.rejects(take(100, { order_id: (await bill(rig, "orders")).id }), stoppedWith("gift_empty"));

  for (let i = 0; i < 3; i += 1) await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  assert.deepEqual([(await gift.row()).status, await gift.balance()], ["active", 3000], "back once, and active again");
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { order_id: order.id }));
  assert.equal(await gift.balance(), 5000);
  // Late payment: the same booking takes it again, and nobody has the code any more.
  await change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { giftCents: 1200, lines: [] }, request: {}, booking_id: booking.id }));
  assert.equal(await gift.balance(), 3800);
  await books(rig);
});

test("a part goes back: for good when the booking is over, and not when it was only changed", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 10000);
  const booking = await bill(rig, "bookings", { status: "confirmed" });
  await change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { giftCents: 8000, lines: [] }, request: { giftCode: gift.code }, booking_id: booking.id }));
  const back = (cents) => change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id, giftCents: cents, credit: false }));
  await back(1000); // something cheaper
  assert.equal(await gift.balance(), 3000);
  await callOff(rig, booking);
  await back(5000); // a late cancellation: $20 stays for the fee
  await back(5000);
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  assert.equal(await gift.balance(), 8000);
  await books(rig);
});

test("two people spend the last of one card at the same moment: one gets it", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const rows = [await bill(rig, "bookings"), await bill(rig, "bookings")];
  const results = await Promise.allSettled(rows.map((row) => change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { giftCents: 4000, lines: [] }, request: { giftCode: gift.code }, booking_id: row.id }))));
  assert.deepEqual(results.map((one) => one.status).sort(), ["fulfilled", "rejected"]);
  assert.equal(await gift.balance(), 1000);
  await Promise.all(rows.concat(rows).map((row) => change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: row.id }))));
  assert.equal(await gift.balance(), 5000, "given back at the same moment, and still once");
  await books(rig);
});

test("a card that would leave 1 to 49 cents to pay leaves 50 cents, the least a card can be charged", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 3980);
  const quote = await quoteOf(rig, { kind: "booking", lines: [{ id: "kids", qty: 1 }, { id: "cut", qty: 1 }], giftCode: gift.code });
  assert.equal(quote.giftCents, 3980);
  const near = await quoteOf(rig, { kind: "pack", packId: "five-cuts", giftCode: (await card(rig, 17980)).code });
  assert.deepEqual([near.giftCents, near.dueNowCents], [17950, 50]);
  const made = await pays(rig, "pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: await codeOf(rig, await voucherOf(rig, { initial_cents: 17980 })) });
  assert.equal(made.payment.amountCents, 50);
  const rest = await voucherOf(rig, { initial_cents: 17980 });
  assert.deepEqual([rest.balance_cents, rest.status], [30, "active"]);
  await books(rig);
});

test("a purchase paid by gift card alone needs no payment step, and one that is given up returns the money", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 20000);
  const made = await rig.ok("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() });
  assert.deepEqual([made.payment, made.purchase.status], [null, "paid"]);
  assert.equal(await gift.balance(), 2000);
  assert.equal((await rig.rows("credits")).length, 1);
  const second = await rig.ok("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() });
  assert.deepEqual([second.payment.amountCents, await gift.balance()], [16000, 0]);
  rig.clock.forward("31m");
  await rig.sweep();
  assert.equal(await gift.balance(), 2000);
  await books(rig);
});

test("paid after it was given up: they get it, and when the gift card is gone by then the money goes back", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 2000);
  const start = () => rig.ok("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() });
  const late = async (made) => {
    const row = await purchaseOf(rig, made.token);
    const payment = (await rig.rows("payments", { purchase_id: row.id }))[0];
    await change(rig, async (ctx, tx) => {
      await tx.update("purchases", row.id, { status: "cancelled" });
      await Ops.value.giveBack(ctx, tx, { purchase_id: row.id });
    });
    return payment;
  };
  const one = await start();
  await late(one);
  await rig.pay(one.payment);
  assert.equal((await purchaseOf(rig, one.token)).status, "paid");
  assert.equal(await gift.balance(), 0);
  await rig.ok("admin.voucher.adjust", { id: gift.id, amountCents: 2000, reason: "goodwill" }, rig.owner);
  const two = await start();
  const payment = await late(two);
  await rig.ok("admin.voucher.void", { id: gift.id, reason: "other" }, rig.owner);
  await rig.pay(two.payment);
  assert.notEqual((await purchaseOf(rig, two.token)).status, "paid");
  const after = await rig.store.get("payments", payment.id);
  assert.equal(after.refunded_cents, after.captured_cents);
  assert.equal((await rig.rows("credits")).length, 1);
  await books(rig);
});

/* ---------- a card for a service ---------- */

test("a service card covers that service whatever it costs by then, and is used up by it", async () => {
  const rig = await shopOf(barber);
  const made = await pays(rig, "gift.start", { serviceId: "cut", from: rig.someone() });
  assert.equal(made.quote.totalCents, 4000);
  const voucher = await voucherOf(rig);
  assert.deepEqual([voucher.kind, voucher.service_id, voucher.uses_left, voucher.balance_cents, voucher.item.paidCents], ["service", "cut", 1, 0, 4000]);
  const code = await codeOf(rig, voucher);
  rig.config.index.services.cut.priceCents = 4600;
  const request = { kind: "booking", lines: [{ id: "cut", qty: 1, options: ["beard"] }], giftCode: code };
  const quote = await quoteOf(rig, request);
  assert.equal(quote.giftCents, 4600, "today's price, without the beard trim");
  const booking = await bill(rig, "bookings");
  const take = () => change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote, request, booking_id: booking.id }));
  await take();
  await take();
  assert.deepEqual([(await voucherOf(rig)).uses_left, (await voucherOf(rig)).balance_cents, (await voucherOf(rig)).status], [0, 0, "used"]);
  await rig.refused("gift.start", { amountCents: 0, from: rig.someone(), idem: rig.idem() }, "bad_request");
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  assert.deepEqual([(await voucherOf(rig)).uses_left, (await voucherOf(rig)).balance_cents, (await voucherOf(rig)).status], [1, 0, "active"]);
  await take();
  await callOff(rig, booking);
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id, giftCents: 2600 }));
  assert.deepEqual([(await voucherOf(rig)).uses_left, (await voucherOf(rig)).balance_cents, (await voucherOf(rig)).status], [0, 2600, "active"], "a part comes back as money");
  const rest = await quoteOf(rig, { kind: "booking", lines: [{ id: "cut", qty: 1 }], giftCode: code });
  assert.equal(rest.giftCents, 2600);
  await books(rig);
});

/* ---------- discount codes ---------- */

test("a code that works once: the same person with another spelling, another email with the same phone, and given back", async () => {
  const rig = await shopOf(barber);
  const first = { name: "Dana Sample", email: "dana.sample@gmail.com", phone: "555-010-7000" };
  const start = (client, more) => Object.assign({ packId: "five-cuts", client, code: "first10", idem: rig.idem() }, more);
  const made = await rig.ok("pack.start", start(first));
  assert.equal(made.payment.amountCents, 16200);
  await rig.refused("pack.start", start({ name: "Dana", email: "Dana.Sample@Gmail.com" }), "code_invalid"); // taken while the first one is open
  await rig.pay(made.payment);
  rig.clock.forward("11m");
  for (const client of [
    { name: "D", email: "danasample@googlemail.com" }, { name: "D", email: "dana.sample+two@gmail.com" }, { name: "D", email: "other@example.com", phone: "+1 (555) 010-7000" }
  ]) await rig.refused("pack.start", start(client), "code_invalid");
  await rig.ok("pack.start", start({ name: "Someone Else", email: "else@example.com" }));
  await rig.refused("pack.start", start(rig.someone(), { code: "NOPE" }), "code_invalid");
  rig.clock.forward("31m");
  await rig.sweep(); // the unpaid one gives its code back
  await rig.ok("pack.start", start({ name: "Someone Else", email: "else@example.com" }));
  await books(rig);
});

test("a once-only code asked for twice at the same moment is used once", async () => {
  const rig = await shopOf(barber);
  const client = rig.someone();
  const both = await Promise.all([1, 2].map(() => rig.call("pack.start", { packId: "five-cuts", client, code: "FIRST10", idem: rig.idem() })));
  assert.deepEqual(both.map((one) => one.ok).sort(), [false, true]);
  assert.equal(both.find((one) => !one.ok).error.code, "code_invalid");
  await books(rig);
});

/* ---------- packs ---------- */

test("a pack: visits for the client it belongs to, used by booking, returned once, never below zero", async () => {
  const rig = await shopOf(spa);
  const buyer = rig.someone();
  const made = await pays(rig, "pack.start", { packId: "five", client: buyer });
  assert.equal(made.quote.totalCents, 15000);
  const [grant] = await rig.rows("credits");
  assert.deepEqual([grant.delta, grant.service_id, grant.expires_at], [5, "session", rig.at("2027-07-04 23:59")]);
  const me = await rig.asClient(buyer.email);
  const request = { kind: "booking", lines: [{ id: "session", qty: 2 }], slot: { start: rig.at("2027-01-07 10:00") }, useCredit: true };
  const quote = await quoteOf(rig, request, me);
  assert.deepEqual(quote.creditUsed, { serviceId: "session", count: 2, source: "credits" });
  await assert.rejects(Ops.value.facts(rig.ctx(), rig.store, request, buyer), stoppedWith("sign_in"));

  const booking = await bill(rig, "bookings", { client_id: me.client.id, start_at: request.slot.start });
  const take = (row) => change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote, request, client: me.client, booking_id: row.id }));
  const left = async () => ((await Ops.value.credits(rig.ctx(), rig.store, me.client.id))[0] || { left: 0 }).left;
  await take(booking);
  await take(booking);
  assert.equal(await left(), 3);
  assert.ok((await rig.rows("credits", { ref: booking.id })).length === 1, "the use has the booking as its ref");
  for (let i = 0; i < 2; i += 1) await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  assert.equal(await left(), 5);
  await take(booking);
  await take(await bill(rig, "bookings", { client_id: me.client.id }));
  const more = [await bill(rig, "bookings", { client_id: me.client.id }), await bill(rig, "bookings", { client_id: me.client.id })];
  const two = await Promise.allSettled(more.map(take));
  assert.ok(two.every((one) => one.status === "rejected" && one.reason.code === "no_credit"));
  assert.equal(await left(), 1);
  rig.clock.set("2027-07-05 00:00");
  assert.equal(await left(), 0, "what was not used ends with the pack");
  await books(rig);
});

test("two packs: the visit that ends first is used first", async () => {
  const rig = await shopOf(spa);
  const buyer = rig.someone();
  await pays(rig, "pack.start", { packId: "five", client: buyer });
  rig.clock.forward("20d");
  await pays(rig, "pack.start", { packId: "five", client: buyer });
  const me = await rig.asClient(buyer.email);
  const booking = await bill(rig, "bookings", { client_id: me.client.id });
  await change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { creditUsed: { serviceId: "session", count: 6, source: "credits" } }, request: {}, client: me.client, booking_id: booking.id }));
  const lots = await Ops.value.credits(rig.ctx(), rig.store, me.client.id);
  assert.deepEqual(lots.map((lot) => [lot.left, lot.expiresAt]), [[4, rig.at("2027-07-24 23:59")]]);
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  assert.deepEqual((await Ops.value.credits(rig.ctx(), rig.store, me.client.id)).map((lot) => lot.left), [5, 5]);
  await books(rig);
});

test("a pack as one code: counted at the counter, and good for a place online", async () => {
  const rig = await shopOf(spa);
  await pays(rig, "pack.start", { packId: "book", client: rig.someone() });
  const voucher = await voucherOf(rig);
  assert.deepEqual([voucher.kind, voucher.uses_left, voucher.service_id, voucher.initial_cents], ["code", 5, "session", 0]);
  assert.equal((await rig.rows("credits")).length, 0);
  const code = await codeOf(rig, voucher);
  const used = await rig.ok("admin.voucher.redeem", { code, uses: 2, idem: rig.idem() }, rig.staff);
  assert.deepEqual([used.uses, used.voucher.usesLeft, used.left], [2, 3, "2 uses taken. 3 uses are left on it."]);
  await rig.refused("admin.voucher.redeem", { code, uses: 4 }, "conflict", rig.staff); // a few seconds later
  rig.clock.forward("1m");
  await rig.refused("admin.voucher.redeem", { code, uses: 4 }, "gift_empty", rig.staff);
  const quote = await quoteOf(rig, { kind: "booking", lines: [{ id: "session", qty: 1 }], slot: { start: rig.at("2027-01-07 10:00") }, giftCode: code });
  assert.deepEqual([quote.giftCents, quote.dueNowCents], [3500, 0]);
  await books(rig);
});

/* ---------- plans ---------- */

async function planned(rig, planId, more) {
  const buyer = rig.someone();
  const made = await pays(rig, "plan.start", Object.assign({ planId, client: buyer }, more));
  const purchase = await purchaseOf(rig, made.token);
  return { buyer, made, purchase, membership: async () => (await rig.rows("memberships", { purchase_id: purchase.id }))[0], me: () => rig.asClient(buyer.email) };
}

test("a plan over three periods with one failed bill: each bill adds its visits once, and they end with their period", async () => {
  const rig = await shopOf(spa);
  await rig.refused("plan.start", { planId: "monthly", client: { name: "No Mail", phone: "555-010-3333" }, idem: rig.idem() }, "bad_request");
  const plan = await planned(rig, "monthly");
  const first = await plan.membership();
  assert.deepEqual([first.status, first.plan_id, first.period_end], ["active", "monthly", rig.at("2027-02-05 09:00")]);
  const me = await plan.me();
  const state = async () => (await Ops.value.plans(rig.ctx(), rig.store, me.client.id))[0];
  assert.equal((await state()).left, 8);

  const start = rig.at("2027-01-07 10:00");
  const visit = { kind: "booking", lines: [{ id: "session", qty: 1 }], slot: { start }, useCredit: true };
  const quote = await quoteOf(rig, visit, me);
  assert.equal(quote.creditUsed.source, "plan");
  const booking = await bill(rig, "bookings", { client_id: me.client.id, start_at: start, status: "confirmed" });
  await change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote, request: visit, client: me.client, booking_id: booking.id }));
  assert.equal((await state()).left, 7);
  assert.equal((await Ops.value.facts(rig.ctx(me), rig.store, visit, me.client)).plan.left, 0, "one visit a day");
  assert.equal((await Ops.value.facts(rig.ctx(me), rig.store, { ...visit, slot: { start: start + DAY } }, me.client)).plan.left, 1);

  rig.clock.set("2027-02-05 10:00");
  await rig.sweep();
  await rig.sweep();
  assert.equal((await state()).left, 8, "a new period starts full");
  assert.equal((await rig.rows("credits", { reason: "period" })).length, 2);

  const pm = await rig.gateway.saveCard((await rig.store.get("clients", me.client.id)).customer_id, "declined");
  const good = (await rig.gateway.subscription(first.subscription_id)).status;
  assert.equal(good, "active");
  await rig.gateway.changeSubscription(first.subscription_id, { pm });
  rig.clock.set("2027-03-05 11:00");
  await rig.sweep();
  assert.equal((await plan.membership()).status, "past_due");
  assert.equal((await state()).left, 0, "the visits of a period nobody paid for are not there");
  assert.equal((await rig.rows("credits", { reason: "period" })).length, 2);

  await rig.gateway.changeSubscription(first.subscription_id, { pm: await rig.gateway.saveCard((await rig.store.get("clients", me.client.id)).customer_id, "good") });
  for (let i = 0; i < 10; i += 1) {
    rig.clock.forward("1d");
    await rig.sweep();
  }
  assert.equal((await plan.membership()).status, "active");
  assert.equal((await rig.rows("credits", { reason: "period" })).length, 3);
  assert.equal((await state()).left, 8);
  await books(rig);
});

test("a wash pass: one a day by the shop's day, five days of patience with an unpaid bill, and the same code all along", async () => {
  const rig = await shopOf(carcare);
  const plan = await planned(rig, "club", { vehicle: { make: "Sample", model: "Wagon", plate: "ABC 123" } });
  const pass = await voucherOf(rig);
  assert.deepEqual([pass.kind, pass.per_day, pass.uses_left, pass.membership_id], ["pass", 1, null, (await plan.membership()).id]);
  assert.equal((await rig.rows("vehicles")).length, 1);
  assert.equal((await plan.membership()).vehicle_id, (await rig.rows("vehicles"))[0].id);
  const code = await codeOf(rig, pass);
  assert.ok(code.startsWith("TST-"));

  rig.clock.set("2027-01-05 23:50");
  const scan = () => rig.call("admin.voucher.redeem", { code }, rig.staff);
  const both = await Promise.all([scan(), scan()]);
  assert.equal(both.filter((one) => one.ok).length, 1, "two scans at once use it once");
  assert.equal(both.find((one) => one.ok).left, "1 wash taken. That is all for today.");
  rig.clock.forward("1m");
  const again = await scan();
  assert.deepEqual([again.ok, again.error.code, again.error.message], [false, "not_allowed", "This pass was already used today. It works again tomorrow."]);
  const look = await rig.ok("admin.voucher.look", { code }, rig.staff);
  assert.deepEqual([look.voucher.usedToday, look.voucher.works, look.voucher.boughtBy], [1, true, plan.buyer.name]);
  assert.match(look.left, /1 visit a day, paid until February 5, 2027/);
  rig.clock.set("2027-01-06 00:01"); // eleven minutes later, and another day
  assert.equal((await scan()).ok, true);
  await assert.rejects(Ops.value.facts(rig.ctx(), rig.store, { kind: "order", lines: [], giftCode: code }, null), stoppedWith("gift_invalid", /counter/));

  const membership = await plan.membership();
  const pm = await rig.gateway.saveCard((await rig.store.get("clients", membership.client_id)).customer_id, "declined");
  await rig.gateway.changeSubscription(membership.subscription_id, { pm });
  rig.clock.set("2027-02-05 12:00");
  await rig.sweep();
  assert.equal((await plan.membership()).status, "past_due");
  assert.equal((await scan()).ok, true, "still works on the first unpaid day");
  rig.clock.set("2027-02-10 08:59");
  assert.equal((await rig.ok("admin.voucher.look", { code }, rig.staff)).voucher.works, true);
  rig.clock.set("2027-02-10 12:00");
  const stopped = await scan();
  assert.equal(stopped.error.code, "not_allowed");
  assert.match(stopped.error.message, /not paid/);
  assert.equal((await rig.rows("vouchers")).length, 1);
  await books(rig);
});

test("a plan that is stopped works until its last day", async () => {
  const rig = await shopOf(carcare);
  const plan = await planned(rig, "club");
  const membership = await plan.membership();
  const code = await codeOf(rig, await voucherOf(rig));
  await rig.refused("admin.plan.stop", { id: membership.id }, "not_allowed", rig.staff);
  const done = await rig.ok("admin.plan.stop", { id: membership.id }, rig.owner);
  assert.deepEqual([done.plan.status, done.plan.endsAt, done.plan.nextBillAt], ["stopping", membership.period_end, null]);
  assert.equal(done.message, "The plan ends on February 5, 2027. Nothing more is charged.");
  assert.equal((await rig.ok("admin.plan.stop", { id: membership.id }, rig.owner)).plan.status, "stopping");
  rig.clock.set("2027-02-05 08:00");
  assert.equal((await rig.ok("admin.voucher.redeem", { code }, rig.staff)).uses, 1);
  rig.clock.set("2027-02-05 10:00");
  const error = await rig.refused("admin.voucher.redeem", { code }, "not_allowed", rig.staff);
  assert.match(error.message, /ended on February 5, 2027/);
  await rig.sweep();
  rig.clock.forward("40d");
  await rig.sweep();
  assert.equal((await plan.membership()).status, "ended");
  assert.equal((await rig.rows("payments", { kind: "plan" })).length, 1, "nothing was billed after it");
  await rig.refused("admin.plan.stop", { id: membership.id }, "not_allowed", rig.owner);
  await books(rig);
});

test("a plan without a limit still means once a day, and its visits are counted by booking", async () => {
  const rig = await shopOf(spa);
  const plan = await planned(rig, "unlimited");
  const me = await plan.me();
  const start = rig.at("2027-01-07 10:00");
  const visit = { kind: "booking", lines: [{ id: "session", qty: 1 }], slot: { start }, useCredit: true };
  const quote = await quoteOf(rig, visit, me);
  assert.equal(quote.creditUsed.source, "plan");
  const booking = await bill(rig, "bookings", { client_id: me.client.id, start_at: start, status: "confirmed" });
  const second = await bill(rig, "bookings", { client_id: me.client.id, start_at: start, status: "confirmed" });
  const take = (row) => change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote, request: visit, client: me.client, booking_id: row.id }));
  await take(booking);
  await take(booking);
  await assert.rejects(take(second), stoppedWith("no_credit"));
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  await assert.rejects(change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { creditUsed: { serviceId: "session", count: 2, source: "plan" } }, request: visit, client: me.client, booking_id: second.id })), stoppedWith("no_credit"));
  await take(second);
  await rig.refused("plan.start", { planId: "unlimited", idem: rig.idem() }, "conflict", me);
  const list = await rig.ok("admin.plans", {}, rig.staff);
  assert.deepEqual([list.rows.length, list.rows[0].name, list.rows[0].clientName, list.rows[0].nextBillCents, list.rows[0].left], [1, "Every day", plan.buyer.name, 14900, null]);
  await books(rig);
});

test("a pass with a number of washes: they start again with each bill, and what was not used ends", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { Object.assign(shop.plans[0], { perPeriod: 4, perDay: 2 }); } });
  await planned(rig, "club");
  const code = await codeOf(rig, await voucherOf(rig));
  await rig.refused("admin.voucher.redeem", { code, uses: 3 }, "not_allowed", rig.staff);
  const used = await rig.ok("admin.voucher.redeem", { code, uses: 2 }, rig.staff);
  assert.equal(used.left, "2 washes taken. That is all for today. 2 washes are left on it.");
  await rig.ok("admin.voucher.adjust", { id: (await voucherOf(rig)).id, uses: 1, reason: "goodwill" }, rig.owner);
  await rig.refused("admin.voucher.adjust", { id: (await voucherOf(rig)).id, amountCents: 100, reason: "goodwill" }, "not_allowed", rig.owner);
  assert.equal((await voucherOf(rig)).uses_left, 3);
  rig.clock.set("2027-02-05 12:00");
  await rig.sweep();
  assert.equal((await voucherOf(rig)).uses_left, 4);
  rig.clock.forward("1d");
  assert.equal((await rig.ok("admin.voucher.redeem", { code, uses: 2 }, rig.staff)).voucher.usesLeft, 2);
  rig.clock.forward("1d");
  assert.equal((await rig.ok("admin.voucher.redeem", { code, uses: 2 }, rig.staff)).voucher.status, "used");
  rig.clock.set("2027-03-05 12:00");
  await rig.sweep();
  assert.deepEqual([(await voucherOf(rig)).status, (await voucherOf(rig)).uses_left], ["active", 4]);
  await books(rig);
});

test("a change of plan counts from the bill at the new price", async () => {
  const rig = await shopOf(carcare);
  const plan = await planned(rig, "club");
  const me = await plan.me();
  await rig.ok("account.plan.change", { planId: "club-basic" }, me);
  assert.equal((await plan.membership()).plan_id, "club");
  rig.clock.set("2027-02-05 12:00");
  await rig.sweep();
  const membership = await plan.membership();
  assert.deepEqual([membership.plan_id, membership.next_plan_id, membership.status], ["club-basic", null, "active"]);
  assert.equal((await voucherOf(rig)).item.name, "Basic club");
  await books(rig);
});

test("nobody looked for months: every bill is written down, and only the running period has visits", async () => {
  const rig = await shopOf(spa);
  const plan = await planned(rig, "monthly");
  const me = await plan.me();
  rig.clock.set("2027-04-20 09:00");
  await rig.sweep();
  assert.equal((await rig.rows("payments", { kind: "plan" })).length, 4);
  assert.equal((await Ops.value.plans(rig.ctx(), rig.store, me.client.id))[0].left, 8);
  await books(rig);
});

test("a plan that is never paid ends without a trace", async () => {
  const rig = await shopOf(spa);
  await rig.ok("plan.start", { planId: "monthly", client: rig.someone(), idem: rig.idem() });
  assert.equal((await rig.rows("memberships"))[0].status, "incomplete");
  assert.equal((await rig.ok("admin.plans", {}, rig.staff)).rows.length, 0);
  rig.clock.forward("31m");
  await rig.sweep();
  assert.equal((await rig.rows("memberships"))[0].status, "ended");
  assert.equal((await rig.rows("credits")).length, 0);
  await books(rig);
});

test("the link for another card goes to the address in the client book, and nobody at the shop sees it", async () => {
  const rig = await shopOf(spa);
  const plan = await planned(rig, "monthly");
  const id = (await plan.membership()).id;
  await rig.refused("admin.plan.cardLink", { id }, "not_allowed", rig.staff);
  const sent = await rig.ok("admin.plan.cardLink", { id }, rig.owner);
  assert.equal(sent.demoLink, undefined);
  assert.ok(!JSON.stringify(sent).includes(plan.buyer.email) && !/#in=/.test(JSON.stringify(sent)));
  await rig.refused("admin.plan.cardLink", { id }, "conflict", rig.owner);
  await rig.sweep();
  const mail = rig.mail.find((one) => one.to === plan.buyer.email && /#in=/.test(one.text));
  const token = decodeURIComponent(/#in=([^\s]+)/.exec(mail.text)[1]).replace(/\.$/, "");
  assert.ok((await rig.ok("account.open", { token })).session);
  await books(rig);
});

/* ---------- prepaid codes ---------- */

const washes = { lines: [{ id: "wash-basic", qty: 3 }, { id: "wash-best", qty: 1 }] };

test("prepaid washes: one code a line, its share of the price, and a place in the line", async () => {
  const rig = await shopOf(carcare);
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone() }, washes));
  assert.equal(made.quote.totalCents, 7300);
  const seen = await rig.ok("purchase.get", { token: made.token });
  assert.deepEqual(seen.vouchers.map((row) => [row.item.name, row.usesLeft, row.status, row.place]).sort(), [["Basic wash", 3, "active", null], ["Best wash", 1, "active", null]]);
  assert.equal(seen.canCancel, true);
  const rows = await rig.rows("vouchers");
  assert.deepEqual(rows.map((row) => row.item.paidCents).sort((a, b) => a - b), [2800, 4500]);

  const basic = seen.vouchers.find((row) => row.usesLeft === 3);
  const used = await rig.ok("admin.voucher.redeem", { code: basic.code, lane: "paid", idem: rig.idem() }, rig.staff);
  assert.equal(used.voucher.usesLeft, 2);
  assert.equal(used.entry.voucherId, basic.id || rows.find((row) => row.uses_left === 3).id);
  const now = await rig.ok("purchase.get", { token: made.token });
  assert.equal(now.vouchers.find((row) => row.usesLeft === 2).place.status, "in_line");
  assert.equal(now.canCancel, false);
  const error = await rig.refused("purchase.cancel", { token: made.token }, "not_allowed");
  assert.match(error.message, /used/);
  rig.clock.forward("1m");
  await rig.refused("admin.voucher.redeem", { code: basic.code, lane: "nowhere" }, "bad_request", rig.staff);
  assert.equal((await rig.store.get("vouchers", rows.find((row) => row.service_id === null && row.item.id === "wash-basic").id)).uses_left, 2, "a lane that does not exist takes no use");
  await books(rig);
});

test("a discount and a tip on prepaid codes: the shares add up to what was paid", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.codes = [{ code: "SEVEN", percent: 7, on: "any", minCents: 0, until: null, once: false }]; } });
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone(), code: "seven" }, washes));
  const rows = await rig.rows("vouchers");
  assert.equal(made.quote.totalCents, 6789);
  assert.equal(rows.reduce((sum, row) => sum + row.item.paidCents, 0), 6789);
  const done = await rig.ok("purchase.cancel", { token: made.token });
  assert.equal(done.refundedCents, 6789);
  await books(rig);
});

test("paid with a gift card and a card: cancelling gives each its part back, a refund by the shop only the card's", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.gift = { amountsCents: [5000], minCents: 1000, maxCents: 50000, services: [], designs: [], expiresDays: null }; } });
  const gift = await card(rig, 5000);
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone(), giftCode: gift.code }, washes));
  assert.deepEqual([made.payment.amountCents, await gift.balance()], [2300, 0]);
  const done = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([done.refundedCents, done.giftReturnedCents, await gift.balance()], [2300, 5000, 5000]);
  await rig.ok("purchase.cancel", { token: made.token });
  assert.equal(await gift.balance(), 5000);

  const small = await rig.ok("code.start", { client: rig.someone(), giftCode: gift.code, lines: [{ id: "wash-basic", qty: 2 }], idem: rig.idem() });
  assert.equal(small.payment, null);
  assert.equal((await rig.ok("purchase.cancel", { token: small.token })).purchase.status, "refunded", "paid by gift card alone");
  assert.equal(await gift.balance(), 5000);
  const third = await pays(rig, "code.start", Object.assign({ client: rig.someone(), giftCode: gift.code }, washes));
  const row = await purchaseOf(rig, third.token);
  const payment = (await rig.rows("payments", { purchase_id: row.id }))[0];
  await rig.ok("admin.refund", { paymentId: payment.id, amountCents: 2300, idem: rig.idem() }, rig.owner);
  assert.equal((await purchaseOf(rig, third.token)).status, "paid", "what the gift card bought is still theirs");
  assert.ok((await rig.rows("vouchers", { purchase_id: row.id })).some((one) => one.uses_left > 0));
  await books(rig);
});

test("a tablet on the counter may look at a code and use it, by the code alone, and nothing else here", async () => {
  const rig = await shopOf(carcare);
  await pays(rig, "code.start", { client: rig.someone(), lines: [{ id: "wash-basic", qty: 2 }] });
  const voucher = await voucherOf(rig);
  const code = await codeOf(rig, voucher);
  const station = await rig.asStaff("station", "Tablet");
  assert.equal((await rig.ok("admin.voucher.look", { code }, station)).voucher.works, true);
  await rig.ok("admin.voucher.redeem", { code, idem: rig.idem() }, station);
  assert.equal((await voucherOf(rig)).uses_left, 1);
  // The page of a client is not on a tablet, so an id of a voucher can only come from somewhere else.
  await rig.refused("admin.voucher.look", { voucherId: voucher.id }, "not_allowed", station);
  await rig.refused("admin.voucher.redeem", { voucherId: voucher.id, idem: rig.idem() }, "not_allowed", station);
  await rig.refused("admin.purchase.new", { packId: "five", client: rig.someone(), pay: "cash", idem: rig.idem() }, "not_allowed", station);
  await rig.refused("admin.plans", {}, "not_allowed", station);
  await rig.refused("admin.vouchers", {}, "not_allowed", station);
  assert.deepEqual(Ops.list().filter((op) => op.station && /^admin\.(voucher|purchase|plan|credit)/.test(op.name)).map((op) => op.name).sort(), ["admin.voucher.look", "admin.voucher.raincheck", "admin.voucher.redeem"]);
  await books(rig);
});

test("one more wash after the rain: on the same code, once for each use, for two days", async () => {
  const rig = await shopOf(carcare);
  const made = await pays(rig, "code.start", { client: rig.someone(), lines: [{ id: "wash-basic", qty: 2 }] });   // two for $30
  const voucher = await voucherOf(rig);
  const code = await codeOf(rig, voucher);
  const station = await rig.asStaff("station", "Tablet");
  const again = (more) => Object.assign({ code, reason: "rain", idem: rig.idem() }, more);
  const uses = async () => (await rig.store.get("vouchers", voucher.id)).uses_left;
  assert.match((await rig.refused("admin.voucher.raincheck", again(), "not_allowed", rig.staff)).message, /not used in the last 48 hours/);
  await rig.ok("admin.voucher.redeem", { code, uses: 2, idem: rig.idem() }, rig.staff);
  assert.deepEqual([await uses(), (await voucherOf(rig)).status], [0, "used"]);

  rig.clock.forward("20h");
  const args = again();
  const first = await rig.ok("admin.voucher.raincheck", args, station);
  assert.deepEqual(Object.keys(first).sort(), ["left", "ok", "voucher"]);
  assert.deepEqual([await uses(), first.voucher.works, (await voucherOf(rig)).status], [1, true, "active"], "the same code works again");
  assert.match(first.left, /1 wash is left/);
  assert.deepEqual(await rig.ok("admin.voucher.raincheck", args, station), first, "pressed twice");
  await rig.refused("admin.voucher.raincheck", Object.assign({}, args, { reason: "again" }), "conflict", station);
  assert.equal(await uses(), 1);
  const log = await rig.rows("audit", { action: "voucher.raincheck" });
  assert.deepEqual([log.length, log[0].target, log[0].detail.reason, log[0].staff_id], [1, voucher.id, "rain", station.staff.id]);

  // Two washes were taken, so there is one more, and then no more.
  await rig.ok("admin.voucher.raincheck", { voucherId: voucher.id, reason: "again", idem: rig.idem() }, rig.staff);
  await rig.refused("admin.voucher.raincheck", { voucherId: voucher.id, reason: "again", idem: rig.idem() }, "not_allowed", station);
  assert.match((await rig.refused("admin.voucher.raincheck", again(), "not_allowed", rig.staff)).message, /already/);
  assert.equal(await uses(), 2);

  // Free washes are not money: both that were paid for are used, so nothing goes back for the two on the code now.
  assert.equal((await rig.ok("purchase.get", { token: made.token })).canCancel, false);
  await rig.refused("purchase.cancel", { token: made.token }, "not_allowed");
  const payment = (await rig.rows("payments"))[0];
  await rig.refused("admin.refund", { paymentId: payment.id, amountCents: 3000, idem: rig.idem() }, "not_allowed", rig.owner);
  await rig.ok("admin.voucher.redeem", { code, idem: rig.idem() }, station);
  assert.equal(await uses(), 1);
  await books(rig);
});

test("one more wash: not for a use from three days ago, and not on a code that is over", async () => {
  const rig = await shopOf(carcare);
  await pays(rig, "code.start", { client: rig.someone(), lines: [{ id: "wash-basic", qty: 2 }] });
  const voucher = await voucherOf(rig);
  const code = await codeOf(rig, voucher);
  const ask = () => ({ code, reason: "rain", idem: rig.idem() });
  await rig.ok("admin.voucher.redeem", { code, idem: rig.idem() }, rig.staff);
  rig.clock.forward("49h");
  await rig.refused("admin.voucher.raincheck", ask(), "not_allowed", rig.staff);
  await rig.ok("admin.voucher.redeem", { code, idem: rig.idem() }, rig.staff);
  const both = await Promise.all([rig.call("admin.voucher.raincheck", ask(), rig.staff), rig.call("admin.voucher.raincheck", ask(), rig.staff)]);
  assert.deepEqual(both.map((one) => one.ok).sort(), [false, true], "two people press at the same moment");
  // One of the two that were paid for was used today and one three days ago: the one that is left is the free one.
  const payment = (await rig.rows("payments"))[0];
  await rig.refused("admin.refund", { paymentId: payment.id, amountCents: 1500, idem: rig.idem() }, "not_allowed", rig.owner);
  await rig.ok("admin.voucher.void", { id: voucher.id, reason: "other" }, rig.owner);
  rig.clock.forward("1h");
  await rig.refused("admin.voucher.raincheck", ask(), "not_allowed", rig.staff);
  await rig.refused("admin.voucher.raincheck", { code: "AAAA-BBBB-CCCC-DDDD", reason: "rain", idem: rig.idem() }, "gift_invalid", rig.staff);

  // Money on a gift card is not a use.
  const shop = await shopOf(barber);
  const gift = await card(shop, 5000);
  await shop.ok("admin.voucher.redeem", { code: gift.code, amountCents: 1000, idem: shop.idem() }, shop.staff);
  await shop.refused("admin.voucher.raincheck", { code: gift.code, reason: "again", idem: shop.idem() }, "not_allowed", shop.staff);
  assert.equal(await gift.balance(), 4000);
  await books(rig);
  await books(shop);
});

test("one more wash on a pass: a second one on that day, and the client sees it too", async () => {
  const rig = await shopOf(carcare);
  const buyer = rig.someone();
  await pays(rig, "plan.start", { planId: "club", client: buyer, vehicle: { make: "Kia", plate: "8ABC123" } });
  const pass = await voucherOf(rig, { kind: "pass" });
  const code = await codeOf(rig, pass);
  await rig.ok("admin.voucher.redeem", { code, idem: rig.idem() }, rig.staff);
  rig.clock.forward("2h");
  await rig.refused("admin.voucher.redeem", { code, idem: rig.idem() }, "not_allowed", rig.staff);
  const more = await rig.ok("admin.voucher.raincheck", { code, reason: "rain", idem: rig.idem() }, rig.staff);
  assert.match(more.left, /1 more visit today/);
  const me = await rig.asClient(buyer.email);
  assert.equal((await rig.ok("account.me", {}, me)).plan.left.today, 1);
  await rig.ok("admin.voucher.redeem", { code, idem: rig.idem() }, rig.staff);
  rig.clock.forward("1h");
  await rig.refused("admin.voucher.redeem", { code, idem: rig.idem() }, "not_allowed", rig.staff);
  assert.equal((await rig.ok("account.me", {}, me)).plan.left.today, 0);
  await books(rig);
});

test("one more visit after one that was booked and paid with a code, and not for one that was cancelled or is still to come", async () => {
  const rig = await shopOf(spa);
  await pays(rig, "pack.start", { packId: "book", client: rig.someone() });
  const voucher = await voucherOf(rig);
  const code = await codeOf(rig, voucher);
  const visit = (at) => rig.ok("book.start", { lines: [{ id: "session" }], slot: { start: rig.at(at) }, client: rig.someone(), giftCode: code, agreed: true, idem: rig.idem() });
  const ask = () => ({ code, reason: "again", idem: rig.idem() });
  const early = await visit("2027-01-06 18:00");
  await visit("2027-01-06 10:00");
  await rig.refused("admin.voucher.raincheck", ask(), "not_allowed", rig.staff);
  await rig.ok("manage.cancel", { token: early.token });
  rig.clock.set("2027-01-05 20:00");
  await rig.refused("admin.voucher.raincheck", ask(), "not_allowed", rig.staff);
  rig.clock.set("2027-01-07 09:00");
  await rig.ok("admin.voucher.raincheck", ask(), rig.staff);
  await rig.refused("admin.voucher.raincheck", ask(), "not_allowed", rig.staff);
  assert.equal((await voucherOf(rig)).uses_left, 5);
  await books(rig);
});

test("a pack or a plan for visits at the customer's place is only sold where the van goes", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => {
    shop.packs = [
      { id: "three", name: "Three insides", priceCents: 30000, serviceId: "inside", count: 3, expiresDays: 365 },
      { id: "shop", name: "Two paint jobs", priceCents: 90000, serviceId: "paint", count: 2, expiresDays: 365 }
    ];
    shop.plans.push({ id: "monthly-inside", name: "Inside every month", priceCents: 10000, interval: "month", serviceId: "inside", perPeriod: 1, perDay: 1, includes: [] });
  } });
  const buy = (more) => Object.assign({ client: rig.someone(), idem: rig.idem() }, more);
  for (const [op, what] of [["pack.start", { packId: "three" }], ["plan.start", { planId: "monthly-inside" }]]) {
    assert.equal((await rig.refused(op, buy(what), "bad_request")).field, "postal", op);
    assert.equal((await rig.refused(op, buy(Object.assign({ postal: "10001" }, what)), "out_of_area")).field, "postal", op);
    assert.equal((await rig.rows("purchases")).length, 0);
    assert.equal((await rig.rows("clients")).length, 0);
  }
  await pays(rig, "pack.start", { packId: "three", postal: "90501", client: rig.someone() });
  await pays(rig, "plan.start", { planId: "monthly-inside", postal: "90802", client: rig.someone() });
  // At the shop, for the pass, and for washes there is nothing to ask.
  await rig.ok("pack.start", buy({ packId: "shop" }));
  await rig.ok("plan.start", buy({ planId: "club" }));
  rig.clock.forward("11m");
  await rig.ok("code.start", buy({ lines: [{ id: "wash-basic", qty: 1 }], postal: "10001" }));
  await books(rig);
});

test("the same press of the button is one use, by its key", async () => {
  const rig = await shopOf(carcare);
  await pays(rig, "code.start", { client: rig.someone(), lines: [{ id: "wash-basic", qty: 3 }] });
  const code = await codeOf(rig, await voucherOf(rig));
  const idem = rig.idem();
  const one = await rig.ok("admin.voucher.redeem", { code, idem }, rig.staff);
  const two = await rig.ok("admin.voucher.redeem", { code, idem }, rig.staff);
  assert.deepEqual([one.again, two.again, two.uses, two.voucher.usesLeft], [false, true, 1, 2]);
  const byId = await rig.ok("admin.voucher.look", { voucherId: (await voucherOf(rig)).id }, rig.staff);
  assert.equal(byId.voucher.usesLeft, 2);
  await rig.refused("admin.voucher.look", {}, "bad_request", rig.staff);
  await rig.refused("admin.voucher.look", { code }, "sign_in");
  await books(rig);
});

test("a buyer cancels unused codes: void first, then the money, once however often they press", async () => {
  const rig = await shopOf(carcare);
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone() }, washes));
  const code = (await rig.ok("purchase.get", { token: made.token })).vouchers[0].shown;
  const both = await Promise.all([1, 2].map(() => rig.call("purchase.cancel", { token: made.token })));
  assert.ok(both.some((one) => one.ok), JSON.stringify(both));
  const done = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([done.purchase.status, done.refundedCents], ["refunded", 7300]);
  assert.equal((await rig.rows("refunds")).length, 1);
  assert.ok((await rig.rows("vouchers")).every((row) => row.status === "void" && row.uses_left === 0));
  await rig.refused("admin.voucher.redeem", { code }, "not_allowed", rig.staff);
  await rig.refused("gift.check", { code }, "gift_invalid");
  await books(rig);
});

test("the refund of a cancelled purchase is refused: the codes work again, and it can be tried later", async () => {
  const rig = await shopOf(carcare);
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone() }, washes));
  const real = rig.gateway.refund;
  rig.gateway.refund = async () => { throw Object.assign(new Error("no"), { code: "gateway", status: 402 }); };
  const answer = await rig.call("purchase.cancel", { token: made.token });
  assert.equal(answer.ok, false);
  assert.equal((await rig.ok("purchase.get", { token: made.token })).purchase.status, "paid");
  assert.deepEqual((await rig.rows("vouchers")).map((row) => [row.status, row.uses_left]).sort(), [["active", 1], ["active", 3]]);
  rig.gateway.refund = real;
  const done = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([done.purchase.status, done.refundedCents], ["refunded", 7300]);
  await books(rig);
});

test("a cancellation that stopped half way is finished by the sweep", async () => {
  const rig = await shopOf(carcare);
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone() }, washes));
  const real = Ops.pay.refund;
  Ops.pay.refund = async () => { throw new Error("the machine went away"); };
  try {
    assert.equal((await rig.call("purchase.cancel", { token: made.token })).ok, false);
  } finally {
    Ops.pay.refund = real;
  }
  rig.logged.length = 0; // the crash above was meant
  assert.equal((await purchaseOf(rig, made.token)).status, "cancelled");
  rig.clock.forward("6m");
  await rig.sweep();
  assert.equal((await purchaseOf(rig, made.token)).status, "refunded");
  assert.equal((await rig.rows("payments"))[0].refunded_cents, 7300);
  await books(rig);
});

test("no refund by the buyer when the shop does not offer it, or for a gift card", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.passes.selfRefund = false; } });
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone() }, washes));
  await rig.refused("purchase.cancel", { token: made.token }, "not_allowed");
  const other = await shopOf(barber);
  const gift = await card(other, 5000);
  await other.refused("purchase.cancel", { token: gift.made.token }, "not_allowed");
  await other.refused("purchase.get", { token: "x".repeat(43) }, "not_found");
  await books(rig);
});

/* ---------- going back from the payment step ---------- */

const intentOf = async (rig, payment) => rig.gateway.get((await rig.store.get("payments", payment.id)).intent_id);

test("a purchase given up before it was paid: gift money and code are free in the same moment, and nothing says cancelled", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const client = rig.someone();
  const args = { packId: "five-cuts", client, giftCode: gift.code, code: "FIRST10", idem: rig.idem() };
  const sent = (await rig.rows("messages")).length;
  const made = await rig.ok("pack.start", args);
  assert.deepEqual([await gift.balance(), made.payment.amountCents], [0, 11200]);
  assert.ok((await rig.rows("code_uses")).length > 0);
  const gone = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([gone.purchase.status, gone.refundedCents, gone.giftReturnedCents, gone.message], ["cancelled", 0, 5000, "Nothing was charged, and nothing is kept for you any more."]);
  assert.deepEqual([await gift.balance(), (await rig.rows("code_uses")).length], [5000, 0]);
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled");
  assert.equal((await intentOf(rig, made.payment)).status, "canceled", "nobody can pay it any more");
  const row = await purchaseOf(rig, made.token);
  assert.equal(row.detail.cancelledAt, undefined, "it is not written as a cancellation");
  assert.deepEqual([(await rig.rows("refunds")).length, (await rig.rows("messages")).length], [0, sent]);
  assert.deepEqual(await rig.ok("purchase.cancel", { token: made.token }), gone, "pressed twice it is the same answer");
  assert.equal(await gift.balance(), 5000, "and nothing comes back twice");
  assert.equal((await rig.ok("pack.start", args)).payment, null, "the first request sent again starts nothing");

  // The same person at once, with the same card and code.
  await pays(rig, "pack.start", Object.assign({}, args, { idem: rig.idem() }));
  assert.equal(await gift.balance(), 0);
  await rig.sweep();
  assert.equal((await rig.rows("messages")).filter((message) => message.purchase_id === row.id).length, 0, "no word about the first");
  assert.ok(!JSON.stringify(await rig.ok("account.me", {}, await rig.asClient(client.email))).includes(row.id), "and it is not in the account");
  await books(rig);
});

test("every kind of purchase can be given up, as often as they like, and nobody else's is touched", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.gift = { amountsCents: [5000], minCents: 1000, maxCents: 50000, services: [], designs: [], expiresDays: null }; shop.packs = [{ id: "three", name: "Three inside", priceCents: 30000, serviceId: "inside", count: 3, expiresDays: 365 }]; } });
  const buyer = rig.someone();
  const other = await rig.ok("code.start", Object.assign({ client: rig.someone(), idem: rig.idem() }, washes));
  const ways = [["gift.start", { amountCents: 5000, from: buyer }], ["plan.start", { planId: "club", client: buyer }], ["code.start", Object.assign({ client: buyer }, washes)], ["pack.start", { packId: "three", client: buyer, postal: "90501" }]];
  for (const [name, args] of ways.concat(ways)) {
    const made = await rig.ok(name, Object.assign({ idem: rig.idem() }, args));
    const both = await Promise.all([1, 2].map(() => rig.ok("purchase.cancel", { token: made.token, unpaid: true })));
    assert.deepEqual(both.map((one) => one.purchase.status), ["cancelled", "cancelled"], name);
    assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled", name);
  }
  assert.deepEqual((await rig.rows("memberships")).map((row) => row.status), ["ended", "ended"]);
  assert.equal((await rig.rows("vouchers")).length, 0);
  assert.equal((await purchaseOf(rig, other.token)).status, "pending");
  assert.equal((await rig.store.get("payments", other.payment.id)).status, "open");
  await rig.refused("purchase.cancel", { token: other.token.slice(0, 40) + "xyz", unpaid: true }, "not_found");
  await rig.pay(other.payment);
  assert.equal((await rig.ok("purchase.get", { token: other.token })).vouchers.length, 2);
  await books(rig);
});

test("a purchase given up after the money had arrived stands, and the answer says so", async () => {
  const rig = await shopOf(carcare);
  const made = await rig.ok("code.start", Object.assign({ client: rig.someone(), idem: rig.idem() }, washes));
  await rig.gateway.finish((await rig.store.get("payments", made.payment.id)).intent_id, "ok"); // paid in another tab: nobody has told us yet
  const stands = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([stands.purchase.status, stands.purchase.paid, stands.refundedCents, stands.giftReturnedCents], ["paid", 7300, 0, 0]);
  assert.match(stands.message, /^Your payment went through before this was given up, so your purchase stands\./);
  assert.equal((await rig.ok("purchase.get", { token: made.token })).vouchers.length, 2);
  assert.deepEqual(await rig.ok("purchase.cancel", { token: made.token, unpaid: true }), stands, "the button at the payment step never cancels what is paid");
  const back = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([back.purchase.status, back.refundedCents], ["refunded", 7300]);
  assert.deepEqual(await rig.ok("purchase.cancel", { token: made.token, unpaid: true }), back);
  await books(rig);

  // Refunded by the shop: the payment step learns it, and nothing more happens.
  const shop = await shopOf(barber);
  const gift = await card(shop, 5000);
  const payment = (await shop.rows("payments", { purchase_id: gift.purchase.id }))[0];
  await shop.ok("admin.refund", { paymentId: payment.id, reason: "x", idem: shop.idem() }, shop.owner);
  const over = await shop.ok("purchase.cancel", { token: gift.made.token, unpaid: true });
  assert.deepEqual([over.purchase.status, over.refundedCents, over.message], ["refunded", 5000, "This was refunded already."]);
  await shop.refused("purchase.cancel", { token: gift.made.token }, "not_allowed");
  await books(shop);
});

test("giving up a purchase while the bank is thinking, and while the payment service does not answer", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const made = await rig.ok("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() });
  await rig.store.update("payments", made.payment.id, { status: "processing" });
  const { get, cancel } = rig.gateway;
  rig.gateway.get = async (id) => Object.assign({}, await get(id), { status: "processing" });
  const waits = await rig.ok("purchase.cancel", { token: made.token });
  assert.deepEqual([waits.purchase.status, waits.giftReturnedCents, await gift.balance()], ["pending", 0, 0]);
  assert.match(waits.message, /bank/);
  rig.gateway.get = get;
  await rig.store.update("payments", made.payment.id, { status: "open" });

  const down = async () => { throw Object.assign(new Error("no answer"), { code: "gateway", status: 0 }); };
  Object.assign(rig.gateway, { get: down, cancel: down });
  assert.equal((await rig.ok("purchase.cancel", { token: made.token })).purchase.status, "cancelled");
  assert.equal(await gift.balance(), 5000);
  Object.assign(rig.gateway, { get, cancel });
  rig.clock.forward("2h");
  await rig.sweep();
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled", "closed when it answers again");
  await books(rig);
});

test("a purchase given up and paid at the same moment: one of the two, never both", async () => {
  for (let n = 0; n < 6; n += 1) {
    const rig = await shopOf(barber);
    const gift = await card(rig, 5000);
    const made = await rig.ok("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() });
    const intent = (await rig.store.get("payments", made.payment.id)).intent_id;
    const [gone] = await Promise.all([
      rig.call("purchase.cancel", { token: made.token, unpaid: true }),
      rig.gateway.finish(intent, "ok").then(() => rig.call("pay.settle", { paymentId: made.payment.id, token: made.payment.token }), () => null)
    ]);
    assert.equal(gone.ok, true, JSON.stringify(gone));
    await rig.sweep();
    const purchase = await purchaseOf(rig, made.token);
    const payment = await rig.store.get("payments", made.payment.id);
    const end = purchase.status + "|" + payment.status;
    assert.ok(["paid|succeeded", "cancelled|canceled"].includes(end), end);
    assert.equal(payment.refunded_cents, 0);
    assert.equal(await gift.balance(), purchase.status === "paid" ? 0 : 5000);
    await books(rig);
  }
});

test("the amount the page showed: when a purchase costs something else now, nothing happens and the new quote is there", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.gift = { amountsCents: [5000], minCents: 1000, maxCents: 50000, services: [], designs: [], expiresDays: null }; shop.packs = [{ id: "three", name: "Three inside", priceCents: 30000, serviceId: "inside", count: 3, expiresDays: 365 }]; } });
  const ways = [["gift.start", { amountCents: 5000, from: rig.someone() }, 5000], ["plan.start", { planId: "club", client: rig.someone() }, 3900], ["code.start", Object.assign({ client: rig.someone() }, washes), 7300], ["pack.start", { packId: "three", client: rig.someone(), postal: "90501" }, 30000]];
  for (const [name, args, cents] of ways) {
    const all = Object.assign({ idem: rig.idem() }, args);
    const refused = await rig.refused(name, Object.assign({ expectCents: cents - 100 }, all), "conflict");
    assert.deepEqual([refused.field, refused.cents, refused.quote.dueNowCents], ["expectCents", cents, cents], name);
    assert.equal((await rig.rows("purchases")).length + (await rig.rows("payments")).length + (await rig.rows("clients")).length, 0, name + " left nothing behind");
    const made = await rig.ok(name, Object.assign({ expectCents: cents }, all));
    assert.equal(made.payment.amountCents, cents);
    assert.equal((await rig.ok(name, Object.assign({ expectCents: cents }, all))).token, made.token, "sent again it is the same purchase");
    await rig.ok("purchase.cancel", { token: made.token });
    for (const table of ["purchases", "payments", "clients", "memberships"]) for (const row of await rig.rows(table)) await rig.store.remove(table, row.id);
  }

  // A gift card that somebody else spent from in the meantime.
  const shop = await shopOf(barber);
  const gift = await card(shop, 5000);
  const seen = await shop.ok("quote.get", { kind: "pack", packId: "five-cuts", giftCode: gift.code });
  const order = await bill(shop, "orders", {});
  await change(shop, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { giftCents: 2000 }, request: { giftCode: gift.code }, order_id: order.id }));
  const left = await gift.balance();
  assert.equal(left, 3000);
  const refused = await shop.refused("pack.start", { packId: "five-cuts", client: shop.someone(), giftCode: gift.code, expectCents: seen.dueNowCents, idem: shop.idem() }, "conflict");
  assert.equal(refused.cents, 18000 - left);
  assert.equal(await gift.balance(), left, "nothing was taken off the card");
});

test("a purchase says when it was paid and used, for a pass that is opened on another phone", async () => {
  const rig = await shopOf(carcare);
  const plan = await rig.ok("plan.start", { planId: "club", client: rig.someone({ name: "Marisol Sample" }), vehicle: { make: "Sample", model: "Wagon", plate: "XYZ 987" }, idem: rig.idem() });
  assert.equal((await rig.ok("purchase.get", { token: plan.token })).purchase.paidAt, null);
  rig.clock.forward("5m");
  await rig.pay(plan.payment);
  const paidAt = rig.clock.now();
  let seen = await rig.ok("purchase.get", { token: plan.token });
  assert.deepEqual([seen.purchase.paidAt, seen.vouchers[0].lastUsedAt, seen.vouchers[0].usedToday], [paidAt, null, 0]);
  rig.clock.set("2027-01-05 10:40");
  await rig.ok("admin.voucher.redeem", { code: seen.vouchers[0].shown }, rig.staff);
  rig.clock.set("2027-01-05 18:00");
  seen = await rig.ok("purchase.get", { token: plan.token });
  assert.deepEqual([seen.purchase.paidAt, seen.vouchers[0].lastUsedAt, seen.vouchers[0].usedToday], [paidAt, rig.at("2027-01-05 10:40"), 1]);
  assert.ok(!/XYZ|987|Wagon|Marisol Sample/.test(JSON.stringify(seen)), "whoever has the link sees no plate and no whole name");
  // The machine stopped, so there is one more today.
  await rig.ok("admin.voucher.raincheck", { code: seen.vouchers[0].shown, reason: "again", idem: rig.idem() }, rig.staff);
  assert.equal((await rig.ok("purchase.get", { token: plan.token })).vouchers[0].usedToday, 0);
  rig.clock.set("2027-01-06 00:10");
  seen = await rig.ok("purchase.get", { token: plan.token });
  assert.deepEqual([seen.vouchers[0].lastUsedAt, seen.vouchers[0].usedToday], [rig.at("2027-01-05 10:40"), 0], "yesterday is not today");
  // Another bill was paid since: the date is the one of the newest.
  rig.clock.set("2027-02-05 12:00");
  await rig.sweep();
  assert.ok((await rig.ok("purchase.get", { token: plan.token })).purchase.paidAt >= rig.at("2027-02-05 08:00"));

  const codes = await pays(rig, "code.start", Object.assign({ client: rig.someone() }, washes));
  const three = (await rig.ok("purchase.get", { token: codes.token })).vouchers.find((voucher) => voucher.usesLeft === 3);
  await rig.ok("admin.voucher.redeem", { code: three.shown, uses: 2 }, rig.staff);
  assert.deepEqual((await rig.ok("purchase.get", { token: codes.token })).vouchers.map((voucher) => [voucher.item.id, voucher.usedToday]).sort(), [["wash-basic", 2], ["wash-best", 0]]);
  await books(rig);
});

test("paid without a payment there is a day too, and the buyer of a gift does not hear when it was used", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 20000);
  const pack = await rig.ok("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() });
  assert.equal(pack.payment, null);
  assert.equal((await rig.ok("purchase.get", { token: pack.token })).purchase.paidAt, rig.clock.now());
  const own = await rig.ok("purchase.get", { token: gift.made.token });
  assert.deepEqual([own.vouchers[0].lastUsedAt, own.vouchers[0].usedToday], [rig.clock.now(), null], "a card with money has no number of uses");

  const away = await pays(rig, "gift.start", { amountCents: 5000, from: rig.someone(), to: { name: "Ro", email: "ro@example.com" } });
  const voucher = (await rig.rows("vouchers")).find((row) => row.recipient.email === "ro@example.com");
  await rig.ok("admin.voucher.redeem", { voucherId: voucher.id, amountCents: 1000 }, rig.staff);
  const seen = await rig.ok("purchase.get", { token: away.token });
  assert.deepEqual([seen.vouchers[0].lastUsedAt, seen.vouchers[0].usedToday, seen.purchase.paidAt], [null, null, rig.clock.now()]);
  await books(rig);
});

/* ---------- a demo shows both sides of a gift ---------- */

test("in a demo the buyer's page links to what the other person would get, and live it never does", async () => {
  const buys = async (rig) => pays(rig, "gift.start", { amountCents: 5000, from: rig.someone(), to: { name: "Ro", email: "ro@example.com" } });
  const demo = await shopOf(barber, { demo: true });
  const made = await buys(demo);
  const code = await codeOf(demo, await voucherOf(demo));
  const seen = await demo.ok("purchase.get", { token: made.token });
  assert.equal(seen.demoLink, Ops.link(demo.ctx(), "gift_code", code.replace(/-/g, "")));
  assert.equal(seen.vouchers[0].code, null, "the page itself is the same as live");
  assert.equal((await demo.ok("gift.open", { code: decodeURIComponent(seen.demoLink.split("#c=")[1]) })).to, "Ro");
  const issued = await demo.ok("admin.voucher.issue", { amountCents: 2000, to: { name: "Mo", email: "mo@example.com" }, client: { name: "Ann Sample", email: "ann@example.com" }, pay: "cash", idem: demo.idem() }, demo.owner);
  assert.match(issued.demoLink, /#c=/);
  assert.equal(issued.shown, null);
  // Their own card has its code on the page. There is no second side to show.
  const own = await pays(demo, "gift.start", { amountCents: 5000, from: demo.someone() });
  assert.ok(!("demoLink" in (await demo.ok("purchase.get", { token: own.token }))));

  // config.demo only says that the shop is made up. What decides is where the code runs.
  const live = await shopOf(barber);
  assert.equal(live.config.demo, true);
  const bought = await buys(live);
  const secret = await codeOf(live, await voucherOf(live));
  const answers = [bought, await live.ok("purchase.get", { token: bought.token }), await live.ok("purchase.cancel", { token: bought.token, unpaid: true }),
    await live.ok("admin.voucher.issue", { amountCents: 2000, to: { name: "Mo", email: "mo@example.com" }, client: { name: "Ann Sample", email: "ann@example.com" }, pay: "cash", idem: live.idem() }, live.owner)];
  for (const answer of answers) {
    const text = JSON.stringify(answer);
    assert.ok(!/demoLink|#c=/.test(text), text);
    assert.ok(!text.includes(secret) && !text.includes(secret.replace(/-/g, "")));
  }
  await books(live);
});

/* ---------- at the counter ---------- */

test("money off a gift card at the counter, alone and toward a bill", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const used = await rig.ok("admin.voucher.redeem", { code: gift.code, amountCents: 1500 }, rig.staff);
  assert.deepEqual([used.cents, used.left], [1500, "$15 taken. $35 is left on it."]);
  rig.clock.forward("1m");
  await rig.refused("admin.voucher.redeem", { code: gift.code }, "bad_request", rig.staff);
  await rig.refused("admin.voucher.redeem", { code: gift.code, amountCents: 3501 }, "gift_empty", rig.staff);
  await rig.refused("admin.voucher.redeem", { code: gift.code, amountCents: 100, uses: 1 }, "bad_request", rig.staff);

  const line = { id: "kids", name: "Kids cut", qty: 1, unitCents: 3000, totalCents: 3000, options: [], variants: [] };
  const booking = await bill(rig, "bookings", { status: "arrived", quote: { lines: [line], subtotalCents: 3000, totalCents: 3000, giftCents: 0, creditCents: 0 } });
  const press = { code: gift.code, bookingId: booking.id, idem: rig.idem() };
  const paid = await rig.ok("admin.voucher.redeem", press, rig.staff);
  assert.deepEqual([(await rig.ok("admin.voucher.redeem", press, rig.staff)).cents, await gift.balance()], [3000, 500], "the same press again");
  await rig.refused("admin.voucher.redeem", Object.assign({}, press, { bookingId: undefined, amountCents: 100 }), "conflict", rig.staff);
  assert.deepEqual([paid.cents, paid.payment.mode, paid.payment.amountCents, await gift.balance()], [3000, "gift", 3000, 500]);
  rig.clock.forward("1m");
  await rig.refused("admin.voucher.redeem", { code: gift.code, bookingId: booking.id }, "not_allowed", rig.staff); // nothing is due
  const payment = (await rig.rows("payments", { mode: "gift" }))[0];
  await Ops.pay.refund(rig.ctx(rig.owner), payment.id, 1000, "goodwill");
  assert.equal(await gift.balance(), 1500, "a refund of that payment is money on the card again");
  await Ops.pay.refund(rig.ctx(rig.owner), payment.id, 2000, "goodwill");
  assert.equal(await gift.balance(), 3500);
  await books(rig);
});

test("two scans of one gift card at the same moment take the money once", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const both = await Promise.all([1, 2].map(() => rig.call("admin.voucher.redeem", { code: gift.code, amountCents: 2000 }, rig.staff)));
  assert.deepEqual(both.map((one) => one.ok).sort(), [false, true]);
  assert.equal(await gift.balance(), 3000);
  await books(rig);
});

test("a service card at the counter pays for that service on the bill, and nothing else", async () => {
  const rig = await shopOf(barber);
  await pays(rig, "gift.start", { serviceId: "cut", from: rig.someone() });
  const code = await codeOf(rig, await voucherOf(rig));
  const open = async (line) => {
    const booking = await bill(rig, "bookings", { status: "arrived", quote: { lines: [line], subtotalCents: line.totalCents, totalCents: line.totalCents, giftCents: 0, creditCents: 0 } });
      return booking;
  };
  const kids = await open({ id: "kids", name: "Kids cut", qty: 1, unitCents: 3000, totalCents: 3000, options: [], variants: [] });
  const error = await rig.refused("admin.voucher.redeem", { code, bookingId: kids.id }, "not_allowed", rig.staff);
  assert.match(error.message, /Haircut/);
  const cut = await open({ id: "cut", name: "Haircut", qty: 1, unitCents: 5000, totalCents: 5000, options: [{ id: "beard", name: "Beard trim", cents: 1000 }], variants: [] });
  const press = { code, bookingId: cut.id, idem: rig.idem() };
  for (const again of [false, true]) {
    const used = await rig.ok("admin.voucher.redeem", press, rig.staff);
    assert.deepEqual([used.cents, used.uses, used.voucher.status, used.again], [4000, 1, "used", again]);
  }
  await Ops.pay.refund(rig.ctx(rig.owner), (await rig.rows("payments", { mode: "gift" }))[0].id, 4000, "correction");
  assert.deepEqual([(await voucherOf(rig)).uses_left, (await voucherOf(rig)).balance_cents], [1, 0], "all of it back is the visit back");
  await books(rig);
});

test("sold at the counter: codes to hand over, a pack for someone in the book, and a link to pay", async () => {
  const rig = await shopOf(carcare);
  const args = { lines: [{ id: "wash-best", qty: 2 }], client: { name: "Walk In" }, pay: "cash", idem: rig.idem() };
  const sold = await rig.ok("admin.purchase.new", args, rig.staff);
  assert.deepEqual([sold.purchase.status, sold.emailed, sold.link, sold.vouchers.length], ["paid", false, null, 1]);
  assert.ok(sold.vouchers[0].shown);
  assert.equal((await rig.ok("admin.purchase.new", args, rig.staff)).vouchers[0].shown, sold.vouchers[0].shown);
  assert.equal((await rig.rows("purchases")).length, 1);
  assert.deepEqual((await rig.rows("payments")).map((row) => [row.mode, row.kind, row.captured_cents]), [["cash", "code", 5600]]);
  await rig.ok("admin.voucher.redeem", { code: sold.vouchers[0].shown, lane: "walk" }, rig.staff);

  await rig.refused("admin.purchase.new", { planId: "club", client: rig.someone(), pay: "cash", idem: rig.idem() }, "not_allowed", rig.staff);
  await rig.refused("admin.purchase.new", { planId: "club", client: { name: "No Mail", phone: "555-010-1111" }, pay: "link", idem: rig.idem() }, "bad_request", rig.staff);
  await rig.refused("admin.purchase.new", { pay: "cash", client: rig.someone(), idem: rig.idem() }, "bad_request", rig.staff);
  await rig.refused("admin.purchase.new", { lines: args.lines, pay: "cash", idem: rig.idem() }, "bad_request", rig.staff);

  const person = rig.someone();
  const byLink = await rig.ok("admin.purchase.new", { planId: "club", client: person, pay: "link", idem: rig.idem() }, rig.staff);
  assert.equal(byLink.purchase.status, "pending");
  const token = decodeURIComponent(byLink.link.split("#p=")[1]);
  rig.clock.forward("2d"); // the link holds for a week, not for half an hour
  await rig.sweep();
  assert.ok(rig.mail.some((one) => one.to === person.email && one.text.includes("#p=")));
  const step = await rig.ok("pay.link.start", { token });
  await rig.pay(step.payment);
  const membership = (await rig.rows("memberships"))[0];
  assert.equal(membership.status, "active");
  assert.equal((await rig.rows("vouchers", { kind: "pass" })).length, 1);
  await books(rig);
});

test("a pack sold for cash to someone in the client book", async () => {
  const rig = await shopOf(spa);
  await card(rig, 5000);
  const client = (await rig.rows("clients"))[0];
  const sold = await rig.ok("admin.purchase.new", { packId: "five", clientId: client.id, pay: "reader", idem: rig.idem() }, rig.staff);
  assert.deepEqual([sold.purchase.status, sold.vouchers.length], ["paid", 0]);
  assert.equal((await Ops.value.credits(rig.ctx(), rig.store, client.id))[0].left, 5);
  await rig.refused("admin.purchase.new", { packId: "five", clientId: "cl_nobody", pay: "cash", idem: rig.idem() }, "not_found", rig.staff);
  await books(rig);
});

test("nothing is sold or given to a record that was erased or joined to another", async () => {
  const rig = await shopOf(spa);
  const add = async (person) => (await rig.ok("admin.client.save", person, rig.owner)).client.id;
  const kept = await add({ name: "Rosa Sample", email: "rosa@example.com" });
  const empty = await add({ name: "Rosa S", phone: "555-010-4444" });
  await rig.ok("admin.client.save", { id: kept, mergeId: empty }, rig.owner);
  await rig.refused("admin.purchase.new", { packId: "five", clientId: empty, pay: "cash", idem: rig.idem() }, "not_found", rig.staff);
  await rig.refused("admin.credit.adjust", { clientId: empty, serviceId: "session", delta: 1, reason: "goodwill", idem: rig.idem() }, "not_found", rig.owner);
  assert.equal((await rig.rows("purchases")).length, 0);
  assert.equal((await rig.rows("credits")).length, 0);
  await books(rig);
});

test("a refund that fails after the buyer's record was joined puts the visits back on the record that is left", async () => {
  const rig = await shopOf(spa);
  await pays(rig, "pack.start", { packId: "five", client: { name: "Rosa Sample", email: "rosa@example.com" } });
  const old = (await rig.rows("clients"))[0].id;
  const kept = (await rig.ok("admin.client.save", { name: "Rosa S", phone: "555-010-4444" }, rig.owner)).client.id;
  await rig.ok("admin.client.save", { id: kept, mergeId: old }, rig.owner);
  const left = async (id) => ((await Ops.value.credits(rig.ctx(), rig.store, id))[0] || { left: 0 }).left;
  assert.deepEqual([await left(kept), await left(old)], [5, 0]);
  const purchase = (await rig.rows("purchases"))[0];
  // $60 is two visits. The payment service says no afterwards.
  await change(rig, (ctx, tx) => Ops.value.takeBack(ctx, tx, { purchase_id: purchase.id, cents: 6000 }));
  assert.deepEqual([await left(kept), await left(old)], [3, 0]);
  await change(rig, (ctx, tx) => Ops.value.putBack(ctx, tx, { purchase_id: purchase.id, cents: 6000 }));
  assert.deepEqual([await left(kept), await left(old)], [5, 0]);
  await books(rig);
});

/* ---------- refunds and disputes ---------- */

test("a refund of a half-used gift card: only what is left goes back", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 10000);
  await rig.ok("admin.voucher.redeem", { code: gift.code, amountCents: 4000 }, rig.staff);
  const payment = (await rig.rows("payments"))[0];
  const back = await rig.ok("admin.refund", { paymentId: payment.id, amountCents: 10000, idem: rig.idem() }, rig.owner);
  assert.equal(back.refundedCents, 6000);
  assert.deepEqual([(await gift.row()).status, await gift.balance()], ["used", 0]);
  await rig.refused("admin.refund", { paymentId: payment.id, amountCents: 100, idem: rig.idem() }, "not_allowed", rig.owner);
  await books(rig);
});

test("a refund of a pack or of codes takes whole visits, and small ones add up", async () => {
  const rig = await shopOf(spa);
  const made = await pays(rig, "pack.start", { packId: "five", client: rig.someone() }); // $150, $30 a visit
  const purchase = await purchaseOf(rig, made.token);
  const payment = (await rig.rows("payments"))[0];
  const refund = async (cents) => (await rig.ok("admin.refund", { paymentId: payment.id, amountCents: cents, idem: rig.idem() }, rig.owner)).refundedCents;
  const left = async () => ((await Ops.value.credits(rig.ctx(), rig.store, purchase.client_id))[0] || { left: 0 }).left;
  assert.deepEqual([await refund(1000), await left()], [1000, 5]);
  assert.deepEqual([await refund(2000), await left()], [2000, 4]);
  assert.deepEqual([await refund(6000), await left()], [6000, 2]);
  assert.deepEqual([await refund(6000), await left()], [6000, 0]);
  assert.equal((await purchaseOf(rig, made.token)).status, "refunded");
  await books(rig);
});

test("a refund of a pack with two visits used gives back three, to the cent", async () => {
  const rig = await shopOf(spa, { shop: (shop) => { shop.packs[0].priceCents = 10000; shop.packs[0].count = 3; } });
  const buyer = rig.someone();
  await pays(rig, "pack.start", { packId: "five", client: buyer }); // three visits for $100
  const me = await rig.asClient(buyer.email);
  const booking = await bill(rig, "bookings", { client_id: me.client.id });
  await change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote: { creditUsed: { serviceId: "session", count: 1, source: "credits" } }, request: {}, client: me.client, booking_id: booking.id }));
  const payment = (await rig.rows("payments"))[0];
  const back = await rig.ok("admin.refund", { paymentId: payment.id, amountCents: 10000, idem: rig.idem() }, rig.owner);
  assert.equal(back.refundedCents, 6666);
  assert.deepEqual(await Ops.value.credits(rig.ctx(), rig.store, me.client.id), []);
  await books(rig);
});

test("a refund the payment service refuses puts the value back", async () => {
  const rig = await shopOf(carcare);
  await pays(rig, "code.start", { client: rig.someone(), lines: [{ id: "wash-basic", qty: 3 }] });
  const payment = (await rig.rows("payments"))[0];
  const real = rig.gateway.refund;
  rig.gateway.refund = async () => { throw Object.assign(new Error("no"), { code: "gateway", status: 402 }); };
  const answer = await rig.call("admin.refund", { paymentId: payment.id, amountCents: 3000, idem: rig.idem() }, rig.owner);
  assert.equal(answer.ok, false);
  assert.deepEqual([(await voucherOf(rig)).uses_left, (await voucherOf(rig)).status], [3, "active"]);
  rig.gateway.refund = real;
  const done = await rig.ok("admin.refund", { paymentId: payment.id, amountCents: 3000, idem: rig.idem() }, rig.owner);
  assert.deepEqual([done.refundedCents, (await voucherOf(rig)).uses_left], [3000, 1]);

  const other = await shopOf(barber);
  const gift = await card(other, 5000);
  const cents = await change(other, (ctx, tx) => Ops.value.takeBack(ctx, tx, { purchase_id: gift.purchase.id, cents: 2000 }));
  assert.deepEqual([cents, await gift.balance()], [2000, 3000]);
  await change(other, (ctx, tx) => Ops.value.putBack(ctx, tx, { purchase_id: gift.purchase.id, cents: 2000 }));
  await change(other, (ctx, tx) => Ops.value.putBack(ctx, tx, { purchase_id: gift.purchase.id, cents: 2000 }));
  assert.equal(await gift.balance(), 5000, "never more than was taken");
  await books(rig);
  await books(other);
});

test("a refund made on the payment service's own site takes the value too, once", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const payment = (await rig.rows("payments"))[0];
  await rig.gateway.refund({ id: "outside-1", intentId: payment.intent_id, amountCents: 2000 });
  await Ops.pay.settle(rig.ctx(rig.system), payment.id);
  await Ops.pay.settle(rig.ctx(rig.system), payment.id);
  assert.equal(await gift.balance(), 3000);
  await books(rig);

  const wash = await shopOf(carcare);
  await pays(wash, "code.start", { client: wash.someone(), lines: [{ id: "wash-basic", qty: 3 }] });
  const paid = (await wash.rows("payments"))[0];
  await wash.gateway.refund({ id: "outside-2", intentId: paid.intent_id, amountCents: 1500 });
  await Ops.pay.settle(wash.ctx(wash.system), paid.id);
  assert.equal((await voucherOf(wash)).uses_left, 2);
  await wash.gateway.refund({ id: "outside-3", intentId: paid.intent_id, amountCents: 3000 });
  await Ops.pay.settle(wash.ctx(wash.system), paid.id);
  assert.equal((await voucherOf(wash)).uses_left, 0);
  assert.equal((await wash.rows("purchases"))[0].status, "refunded");
  await books(wash);
});

test("a dispute: cards and codes stop working, visits are taken out, and nothing that comes back can be used", async () => {
  const rig = await shopOf(spa);
  const gift = await card(rig, 5000);
  const buyer = rig.someone();
  await pays(rig, "pack.start", { packId: "five", client: buyer });
  const me = await rig.asClient(buyer.email);
  const booking = await bill(rig, "bookings", { client_id: me.client.id });
  const quote = { creditUsed: { serviceId: "session", count: 1, source: "credits" } };
  await change(rig, (ctx, tx) => Ops.value.take(ctx, tx, { quote, request: {}, client: me.client, booking_id: booking.id }));
  for (const payment of await rig.rows("payments")) {
    await rig.gateway.dispute(payment.intent_id);
    await Ops.pay.settle(rig.ctx(rig.system), payment.id);
    await Ops.pay.settle(rig.ctx(rig.system), payment.id);
  }
  assert.equal((await gift.row()).status, "frozen");
  assert.equal(await gift.balance(), 5000);
  await rig.refused("gift.check", { code: gift.code }, "gift_invalid");
  const error = await rig.refused("admin.voucher.redeem", { code: gift.code, amountCents: 100 }, "not_allowed", rig.staff);
  assert.match(error.message, /hold/);
  const none = async () => assert.deepEqual(await Ops.value.credits(rig.ctx(), rig.store, me.client.id), []);
  await none();
  await change(rig, (ctx, tx) => Ops.value.giveBack(ctx, tx, { booking_id: booking.id }));
  await none();
  await books(rig);
});

test("a disputed plan stops at once, also one without a number of visits", async () => {
  const rig = await shopOf(spa);
  const plan = await planned(rig, "unlimited");
  const me = await plan.me();
  await change(rig, (ctx, tx) => Ops.value.freeze(ctx, tx, plan.purchase.id));
  await change(rig, (ctx, tx) => Ops.value.freeze(ctx, tx, plan.purchase.id));
  const [state] = await Ops.value.plans(rig.ctx(), rig.store, me.client.id);
  assert.equal(state.works, false);
  assert.match(state.why, /on hold/);
  await books(rig);
});

/* ---------- for the owner ---------- */

test("the owner makes a gift card: free, for cash, to print or by email", async () => {
  const rig = await shopOf(barber);
  await rig.refused("admin.voucher.issue", { amountCents: 2000, to: { name: "Ro" }, pay: "none", idem: rig.idem() }, "not_allowed", rig.staff);
  const args = { amountCents: 500, to: { name: "Ro Sample" }, pay: "none", message: "Sorry about the wait", idem: rig.idem() };
  const free = await rig.ok("admin.voucher.issue", args, rig.owner);
  assert.deepEqual([free.voucher.balanceCents, free.emailed], [500, false]);
  assert.ok(free.shown);
  assert.equal((await rig.ok("admin.voucher.issue", args, rig.owner)).shown, free.shown);
  assert.equal((await rig.rows("vouchers")).length, 1);
  assert.equal((await rig.rows("payments")).length, 0);
  assert.equal((await rig.ok("gift.open", { code: free.shown })).from, "Test Barbers");
  rig.clock.forward("11m");
  assert.equal((await rig.ok("admin.voucher.issue", args, rig.owner)).shown, null, "the code is not shown again later");

  const paid = await rig.ok("admin.voucher.issue", { serviceId: "fade", to: { name: "Mo", email: "mo@example.com" }, client: rig.someone(), pay: "cash", idem: rig.idem() }, rig.owner);
  assert.deepEqual([paid.emailed, paid.shown, paid.voucher.kind], [true, null, "service"]);
  assert.deepEqual((await rig.rows("payments")).map((row) => [row.mode, row.kind, row.captured_cents]), [["cash", "gift", 4500]]);
  assert.equal((await queued(rig, "gift_delivery")).length, 1);
  await rig.refused("admin.voucher.issue", { amountCents: 50100, to: { name: "Mo" }, pay: "none", idem: rig.idem() }, "bad_request", rig.owner);
  await rig.refused("admin.voucher.issue", { amountCents: 1000, to: { name: "Mo" }, pay: "none", expiresAt: rig.clock.now() - 1, idem: rig.idem() }, "bad_request", rig.owner);
  await books(rig);
});

test("the owner gives an item too, checked the way a service is", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.items.push({ id: "old-wash", name: "Old wash", priceCents: 900, hidden: true, taxable: false }); } });
  const to = { name: "Ro Sample" };
  await rig.refused("admin.voucher.issue", { itemId: "wash-best", to, pay: "none", idem: rig.idem() }, "not_allowed", rig.staff);
  for (const id of ["nothing", "old-wash", "full"]) {
    assert.equal((await rig.refused("admin.voucher.issue", { itemId: id, to, pay: "none", idem: rig.idem() }, "bad_request", rig.owner)).field, "itemId", id);
  }
  await rig.refused("admin.voucher.issue", { itemId: "wash-best", serviceId: "inside", to, pay: "none", idem: rig.idem() }, "bad_request", rig.owner);
  await rig.refused("admin.voucher.issue", { itemId: "wash-best", amountCents: 1000, to, pay: "none", idem: rig.idem() }, "bad_request", rig.owner);
  await rig.refused("admin.voucher.issue", { to, pay: "none", idem: rig.idem() }, "bad_request", rig.owner);
  assert.equal((await rig.rows("purchases")).length, 0);

  const args = { itemId: "wash-best", to, pay: "none", message: "Sorry about the wait", idem: rig.idem() };
  const free = await rig.ok("admin.voucher.issue", args, rig.owner);
  assert.deepEqual([free.voucher.kind, free.voucher.serviceId, free.voucher.item.id, free.voucher.usesLeft, free.voucher.what], ["service", null, "wash-best", 1, "Gift card for Best wash"]);
  assert.equal((await rig.ok("admin.voucher.issue", args, rig.owner)).shown, free.shown);
  assert.equal((await rig.rows("payments")).length, 0);
  const opened = await rig.ok("gift.open", { code: free.shown });
  assert.deepEqual([opened.service, opened.serviceId, opened.usesLeft, opened.works, opened.message], ["Best wash", null, 1, true, "Sorry about the wait"]);
  assert.equal((await rig.ok("gift.check", { code: free.shown })).service, "Best wash");
  // It is a wash and not money: online it says so, at the counter it goes into the line.
  assert.match((await rig.refused("quote.get", { kind: "order", lines: [{ id: "wash-basic", qty: 1 }], giftCode: free.shown }, "gift_invalid")).message, /for Best wash.*counter/);
  const used = await rig.ok("admin.voucher.redeem", { code: free.shown, lane: "paid", idem: rig.idem() }, rig.staff);
  assert.deepEqual([used.uses, used.voucher.usesLeft, used.entry.itemId], [1, 0, "wash-best"]);
  await rig.refused("admin.voucher.redeem", { code: free.shown, idem: rig.idem() }, "gift_empty", rig.staff);

  const sold = await rig.ok("admin.voucher.issue", { itemId: "wash-best", to: { name: "Mo", email: "mo@example.com" }, client: rig.someone(), pay: "cash", idem: rig.idem() }, rig.owner);
  assert.deepEqual([sold.emailed, sold.shown], [true, null]);
  const payment = (await rig.rows("payments"))[0];
  assert.deepEqual([payment.mode, payment.kind, payment.captured_cents], ["cash", "gift", 2800]);
  await rig.sweep();
  const mail = rig.mail.find((one) => one.to === "mo@example.com");
  assert.match(mail.text, /Best wash/);
  assert.ok(!/null|undefined/.test(mail.text), mail.text);
  assert.equal((await rig.ok("admin.vouchers", { kind: "service" }, rig.owner)).rows.length, 2);
  // What is owed on gifts in the books, and the money back when it was not used.
  await rig.ok("admin.refund", { paymentId: payment.id, reason: "x", idem: rig.idem() }, rig.owner);
  const row = (await rig.rows("vouchers")).find((voucher) => voucher.recipient.name === "Mo");
  assert.deepEqual([row.uses_left, row.status], [0, "used"]);
  await books(rig);
});

test("an item somebody was given pays for it on an order at the counter", async () => {
  const rig = await shopOf(restaurant);
  const gift = await rig.ok("admin.voucher.issue", { itemId: "torta", to: { name: "Ro" }, pay: "none", idem: rig.idem() }, rig.owner);
  const order = await bill(rig, "orders", { status: "received", quote: { totalCents: 1750, lines: [{ id: "torta", name: "Torta", qty: 1, unitCents: 1300, totalCents: 1300 }, { id: "taco", name: "Taco", qty: 1, unitCents: 450, totalCents: 450 }] } });
  const done = await rig.ok("admin.voucher.redeem", { code: gift.shown, orderId: order.id, idem: rig.idem() }, rig.staff);
  assert.deepEqual([done.cents, done.uses, done.voucher.usesLeft], [1300, 1, 0]);
});

test("what the greeter needs at the car: choices, the plate a plan is for, the size of a pack", async () => {
  const rig = await shopOf(carcare, { shop: (shop) => { shop.packs = [{ id: "three", name: "Three inside", priceCents: 30000, serviceId: "inside", count: 3, expiresDays: 365, asCode: true }]; } });
  const buyer = rig.someone();
  const plan = await pays(rig, "plan.start", { planId: "club", client: buyer, vehicle: { year: 2021, make: "Sample", model: "Wagon", color: "Blue", plate: "XYZ 987", size: "suv" } });
  const pass = (await rig.ok("purchase.get", { token: plan.token })).vouchers[0].shown;
  const me = await rig.asClient(buyer.email);
  const station = await rig.asStaff("station", "Tablet");
  const car = { year: 2021, make: "Sample", model: "Wagon", color: "Blue", plate: "XYZ 987", size: "suv", sizeName: "SUV" };
  let look = await rig.ok("admin.voucher.look", { code: pass }, station);
  assert.deepEqual([look.preferences, look.car], [[], car]);
  await rig.ok("account.save", { prefs: { "no-scent": true } }, me);
  const used = await rig.ok("admin.voucher.redeem", { code: pass, idem: rig.idem() }, station);
  assert.deepEqual([used.preferences, used.car], [[{ id: "no-scent", label: "No air freshener" }], car]);
  const text = JSON.stringify([used.preferences, used.car]);
  assert.ok(!text.includes(buyer.email) && !/clientId|note|paintCode/.test(text), "nothing else of the person comes with it");

  // The plan moved to another car.
  const second = await rig.ok("account.vehicle.save", { vehicle: { make: "Sample", model: "Coupe", plate: "NEW 111", size: "sedan" } }, me);
  await rig.store.update("memberships", (await rig.rows("memberships"))[0].id, { vehicle_id: second.vehicle.id });
  look = await rig.ok("admin.voucher.look", { code: pass }, rig.staff);
  assert.deepEqual([look.car.plate, look.car.sizeName], ["NEW 111", "Sedan or coupe"]);

  const pack = await pays(rig, "pack.start", { packId: "three", client: rig.someone(), postal: "90501", vehicle: { size: "truck" } });
  const code = (await rig.ok("purchase.get", { token: pack.token })).vouchers[0].shown;
  look = await rig.ok("admin.voucher.look", { code }, station);
  assert.deepEqual(look.car, { year: null, make: null, model: null, color: null, plate: null, size: "truck", sizeName: "Truck" });

  // Nothing is known of a wash without a car, or of a gift for somebody who is not in the book.
  const plain = await pays(rig, "code.start", { client: rig.someone(), lines: [{ id: "wash-basic", qty: 1 }] });
  look = await rig.ok("admin.voucher.look", { code: (await rig.ok("purchase.get", { token: plain.token })).vouchers[0].shown }, station);
  assert.deepEqual([look.preferences, look.car], [[], null]);
  // A page of the customer never gets any of this.
  assert.ok(!/preferences|"car"/.test(JSON.stringify(await rig.ok("gift.check", { code: pass }))));
  await books(rig);
});

test("adjust and void: signed, never below zero, with a reason from the list", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  const idem = rig.idem();
  for (let i = 0; i < 2; i += 1) await rig.ok("admin.voucher.adjust", { id: gift.id, amountCents: 1000, reason: "goodwill", idem }, rig.owner);
  assert.equal(await gift.balance(), 6000);
  await rig.refused("admin.voucher.adjust", { id: gift.id, amountCents: 900, reason: "goodwill", idem }, "conflict", rig.owner);
  await rig.refused("admin.voucher.adjust", { id: gift.id, amountCents: -6001, reason: "correction" }, "not_allowed", rig.owner);
  await rig.refused("admin.voucher.adjust", { id: gift.id, amountCents: 100, reason: "because Rosa asked" }, "bad_request", rig.owner);
  await rig.refused("admin.voucher.adjust", { id: gift.id, uses: 1, reason: "other" }, "not_allowed", rig.owner);
  await rig.refused("admin.voucher.adjust", { id: gift.id, reason: "other" }, "bad_request", rig.owner);
  await rig.refused("admin.voucher.adjust", { id: gift.id, amountCents: 100, reason: "other" }, "not_allowed", rig.staff);
  await rig.ok("admin.voucher.adjust", { id: gift.id, amountCents: -6000, reason: "correction" }, rig.owner);
  assert.equal((await gift.row()).status, "used");
  await rig.ok("admin.voucher.adjust", { id: gift.id, amountCents: 2000, reason: "correction" }, rig.owner);
  assert.equal((await gift.row()).status, "active");
  for (let i = 0; i < 2; i += 1) await rig.ok("admin.voucher.void", { id: gift.id, reason: "replaced" }, rig.owner);
  assert.deepEqual([(await gift.row()).status, await gift.balance()], ["void", 0]);
  await rig.refused("admin.voucher.adjust", { id: gift.id, amountCents: 100, reason: "other" }, "not_allowed", rig.owner);
  await rig.refused("gift.open", { code: gift.code }, "gift_invalid");
  assert.deepEqual((await movesOf(rig, gift.id)).map((row) => row[0]).sort(), ["correction", "correction", "goodwill", "issued", "voided:replaced"]);
  await books(rig);
});

test("sent again only to the first person; a new code makes the old one stop", async () => {
  const rig = await shopOf(barber);
  await pays(rig, "gift.start", { amountCents: 5000, from: rig.someone(), to: { name: "Ro", email: "ro@example.com" } });
  const before = await voucherOf(rig);
  const old = await codeOf(rig, before);
  await rig.sweep();
  rig.clock.forward("5m");
  const sent = await rig.ok("admin.voucher.resend", { id: before.id }, rig.owner);
  assert.ok(sent.sentTo && !sent.sentTo.includes("ro@example.com"));
  assert.equal(await codeOf(rig, await voucherOf(rig)), old);
  rig.clock.forward("5m");
  await rig.ok("admin.voucher.resend", { id: before.id, newCode: true }, rig.owner);
  const fresh = await codeOf(rig, await voucherOf(rig));
  assert.notEqual(fresh, old);
  await rig.refused("gift.check", { code: old }, "gift_invalid");
  assert.equal((await rig.ok("gift.check", { code: fresh })).balanceCents, 5000);
  await rig.sweep();
  const mails = rig.mail.filter((one) => one.to === "ro@example.com");
  assert.equal(mails.length, 3);
  assert.ok(mails[2].text.includes(fresh));
  await rig.refused("admin.voucher.resend", { id: before.id, email: "thief@example.com" }, "bad_request", rig.owner);
  await books(rig);
});

test("the owner's list: by the last four characters or a name, and never a code", async () => {
  const rig = await shopOf(barber);
  const one = await card(rig, 5000);
  await pays(rig, "gift.start", { amountCents: 3000, from: rig.someone(), to: { name: "Rosa Sample", email: "rosa@example.com" } });
  const all = await rig.ok("admin.vouchers", {}, rig.owner);
  assert.equal(all.rows.length, 2);
  assert.ok(!JSON.stringify(all).includes(one.code) && all.rows.every((row) => row.code === null && row.shown === null));
  assert.deepEqual((await rig.ok("admin.vouchers", { q: one.code.slice(-4).toLowerCase() }, rig.owner)).rows.map((row) => row.id), [one.id]);
  assert.deepEqual((await rig.ok("admin.vouchers", { q: "rosa" }, rig.owner)).rows.map((row) => row.recipient.name), ["Rosa Sample"]);
  assert.equal((await rig.ok("admin.vouchers", { kind: "pass" }, rig.owner)).rows.length, 0);
  await rig.refused("admin.vouchers", {}, "not_allowed", rig.staff);
  await books(rig);
});

test("a visit given for free, and one taken back", async () => {
  const rig = await shopOf(spa);
  const buyer = rig.someone();
  await pays(rig, "pack.start", { packId: "five", client: buyer });
  const clientId = (await rig.asClient(buyer.email)).client.id;
  const adjust = (more) => Object.assign({ clientId, serviceId: "session", delta: 1, reason: "goodwill", idem: rig.idem() }, more);
  const gave = adjust();
  assert.equal((await rig.ok("admin.credit.adjust", gave, rig.owner)).left, 6);
  assert.equal((await rig.ok("admin.credit.adjust", gave, rig.owner)).left, 6);
  await rig.refused("admin.credit.adjust", Object.assign({}, gave, { delta: 2 }), "conflict", rig.owner);
  await rig.refused("admin.credit.adjust", adjust({ delta: -7 }), "not_allowed", rig.owner);
  await rig.refused("admin.credit.adjust", adjust({ delta: 0 }), "bad_request", rig.owner);
  await rig.refused("admin.credit.adjust", adjust({ serviceId: "nothing" }), "bad_request", rig.owner);
  await rig.refused("admin.credit.adjust", adjust(), "not_allowed", rig.staff);
  const back = adjust({ delta: -6, reason: "correction" });
  assert.equal((await rig.ok("admin.credit.adjust", back, rig.owner)).left, 0);
  assert.equal((await rig.ok("admin.credit.adjust", back, rig.owner)).left, 0);
  await books(rig);
});

/* ---------- guessing, and who may see what ---------- */

test("guessing: ten wrong codes and the door is shut, for right ones too", async () => {
  const rig = await shopOf(barber);
  const gift = await card(rig, 5000);
  for (let i = 0; i < 30; i += 1) await rig.ok("gift.check", { code: gift.code }); // a right one is not a guess
  const wrong = "ABCD-EFGH-JKLM-NPQ";
  for (let i = 0; i < 5; i += 1) await rig.refused("gift.check", { code: wrong + "RSTUV"[i] }, "gift_invalid");
  for (let i = 0; i < 5; i += 1) await rig.refused("gift.open", { code: wrong + "RSTUV"[i] }, "gift_invalid");
  await rig.refused("gift.check", { code: gift.code }, "rate_limited");
  await rig.refused("pack.start", { packId: "five-cuts", client: rig.someone(), giftCode: gift.code, idem: rig.idem() }, "rate_limited");
  rig.ip = "198.51.100.9";
  await rig.ok("gift.check", { code: gift.code });
  rig.ip = "203.0.113.7";
  rig.clock.forward("11m");
  await rig.ok("gift.check", { code: gift.code });
  await books(rig);
});

test("a stranger gets nothing: other tokens, operations for staff, someone else's car", async () => {
  const rig = await shopOf(carcare);
  const made = await pays(rig, "code.start", Object.assign({ client: rig.someone(), vehicle: { plate: "XYZ 9" } }, washes));
  const other = rig.someone();
  await pays(rig, "code.start", Object.assign({ client: other }, washes));
  const them = await rig.asClient(other.email);
  const car = (await rig.rows("vehicles"))[0];
  await rig.refused("code.start", Object.assign({ vehicle: { id: car.id }, idem: rig.idem() }, washes), "bad_request", them);
  await rig.refused("code.start", Object.assign({ vehicle: { id: car.id }, client: rig.someone(), idem: rig.idem() }, washes), "bad_request");
  const names = Ops.list().filter((op) => /^admin\.(voucher|purchase|plan|credit)/.test(op.name));
  assert.equal(names.length, 13);
  for (const op of names) for (const auth of [rig.visitor, them]) assert.equal((await rig.call(op.name, {}, auth)).ok, false, op.name);
  const text = JSON.stringify(await rig.ok("purchase.get", { token: made.token }));
  assert.ok(!/client_id|clientId|token_hash|code_hash|by_staff|idem|membership/i.test(text), text);
  await books(rig);
});

test("a restaurant's gift card on an order with tax and tip", async () => {
  const rig = await shopOf(restaurant, { at: "2027-01-05 12:30" });
  const gift = await card(rig, 2500);
  const order = { lines: [{ id: "taco", qty: 2, options: ["red"] }], pickup: "asap", client: rig.someone(), tipCents: 100, giftCode: gift.code, idem: rig.idem() };
  const made = await rig.ok("order.start", order);
  assert.equal(made.payment, null, "9.00 + 0.70 tax + 1.00 tip fits on the card");
  assert.equal(await gift.balance(), 2500 - 1070);
  const more = await rig.ok("order.start", Object.assign({}, order, { lines: [{ id: "torta", qty: 2 }], client: rig.someone(), idem: rig.idem() }));
  assert.equal(await gift.balance(), 0);
  assert.equal((await gift.row()).status, "used");
  rig.clock.forward("10m");
  await rig.sweep(); // it was never paid
  assert.equal(await gift.balance(), 1430);
  assert.equal((await gift.row()).status, "active");
  assert.ok(more.payment);
  await books(rig);
});

test("booked with a gift card and with a pack, and cancelled in time", async () => {
  const rig = await shopOf(spa);
  const buyer = rig.someone();
  await pays(rig, "pack.start", { packId: "five", client: buyer });
  const me = await rig.asClient(buyer.email);
  const slot = { start: rig.at("2027-01-08 10:00") };
  const args = { lines: [{ id: "session", qty: 2 }], slot, agreed: true };
  const made = await rig.ok("book.start", Object.assign({ useCredit: true, idem: rig.idem() }, args), me);
  assert.deepEqual([made.payment, made.booking.status], [null, "confirmed"]);
  const left = async () => (await Ops.value.credits(rig.ctx(), rig.store, me.client.id))[0].left;
  assert.equal(await left(), 3);
  await rig.ok("manage.cancel", { token: made.token });
  assert.equal(await left(), 5);
  await rig.refused("book.start", Object.assign({ client: buyer, useCredit: true, idem: rig.idem() }, args), "sign_in");

  const gift = await card(rig, 10000);
  const paid = await rig.ok("book.start", Object.assign({ client: rig.someone(), giftCode: gift.code, idem: rig.idem() }, args));
  assert.equal(await gift.balance(), 3000);
  await rig.ok("manage.cancel", { token: paid.token });
  assert.equal(await gift.balance(), 10000);
  await books(rig);
});
