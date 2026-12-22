/* Orders, stock and the live line: node --test sites/core/test/ops-order.test.mjs

   January 5, 2027 is a Tuesday: the kitchen is open from 11:00 to 22:00 and pickup times are
   ten minutes apart, three orders each. A taco is $4.50, and with 7.75 percent tax $4.85. */

import { test } from "node:test";
import assert from "node:assert/strict";
import { start as startRig, load } from "./harness.mjs";
import { restaurant, carcare } from "./shops.mjs";

await load();
const Ops = globalThis.CoreOps;
const MINUTE = 60 * 1000;
const NOON = "2027-01-05 12:30";

/* ops-extras.js has the real gift cards. While it is not there, this does what section 9 of API.md says about them,
   with the same rows. */
if (!Ops.value.facts) {
  const find = async (ctx, store, code) => {
    const read = code ? await Ops.voucherCode(ctx, code) : null;
    return read ? (await store.find("vouchers", { code_hash: read.hash }, { limit: 1 }))[0] || null : null;
  };
  Object.assign(Ops.value, {
    facts: async (ctx, store, request, client) => {
      const card = await find(ctx, store, request.giftCode);
      const email = ((client && client.email) || (request.client && request.client.email) || "").toLowerCase();
      const used = request.code ? await store.find("code_uses", { code: request.code.toUpperCase(), email_lc: email }) : [];
      return { nowMs: ctx.now(), gift: card ? { balanceCents: card.balance_cents, serviceId: null } : null, codeUsedBefore: used.length > 0 };
    },
    take: async (ctx, tx, want) => {
      if (want.request.code) await tx.insert("code_uses", { code: want.request.code.toUpperCase(), email_lc: want.client ? want.client.email_lc : null, order_id: want.order_id });
      if (!want.quote.giftCents) return;
      const before = (await tx.find("voucher_moves", { order_id: want.order_id }, { limit: 1 }))[0];
      const card = before ? await tx.get("vouchers", before.voucher_id) : await find(ctx, tx, want.request.giftCode);
      if (!(await tx.bump("vouchers", card.id, "balance_cents", -want.quote.giftCents, { min: 0 }))) Ops.stop("gift_empty", "That gift card has nothing left on it.", "giftCode");
      await tx.insert("voucher_moves", { voucher_id: card.id, delta_cents: -want.quote.giftCents, order_id: want.order_id, reason: "use" });
    },
    giveBack: async (ctx, tx, ids) => {
      const moves = await tx.find("voucher_moves", { order_id: ids.order_id });
      const cents = -moves.reduce((sum, move) => sum + move.delta_cents, 0);
      if (cents <= 0) return;
      await tx.bump("vouchers", moves[0].voucher_id, "balance_cents", cents);
      await tx.insert("voucher_moves", { voucher_id: moves[0].voucher_id, delta_cents: cents, order_id: ids.order_id, reason: "back" });
    }
  });
}

/* ---------- helpers ---------- */

async function kitchen(options) {
  const settings = Object.assign({ at: NOON, stock: { rolls: 6, concha: 12 } }, options);
  const shop = restaurant();
  if (settings.shop) settings.shop(shop);
  const rig = await startRig(shop, { at: settings.at });
  for (const id of Object.keys(settings.stock)) await rig.store.insert("stock", { id, left: settings.stock[id] });
  return rig;
}

const taco = (qty, more) => Object.assign({ id: "taco", qty: qty || 1, options: ["red"] }, more);
const torta = (qty) => ({ id: "torta", qty: qty || 1 });
const concha = (qty) => ({ id: "concha", qty: qty || 1 });

function want(rig, more) {
  return Object.assign({ lines: [taco()], pickup: "asap", client: rig.someone(), idem: rig.idem() }, more);
}

const begin = (rig, more, auth) => rig.ok("order.start", want(rig, more), auth);

/* An order that is paid and in the kitchen. */
async function paid(rig, more) {
  const made = await begin(rig, more);
  const done = await rig.pay(made.payment);
  assert.equal(done.status, "succeeded", JSON.stringify(done));
  return Object.assign({}, made, { id: made.order.id || (await rowOf(rig, made.token)).id });
}

async function rowOf(rig, token) {
  return Ops.byToken(rig.ctx(), rig.store, "order", token);
}

const left = async (rig, id) => (await rig.store.get("stock", id)).left;
const board = (rig, date) => rig.ok("admin.orders", date ? { date } : {}, rig.staff);
const numbers = (list) => list.map((order) => order.number);
const move = (rig, id, status, more) => rig.ok("admin.order.status", Object.assign({ id, status }, more), rig.staff);
const queued = (rig, template) => rig.rows("messages", { template });
const taken = async (rig) => (await rig.rows("payments")).reduce((sum, row) => sum + row.captured_cents - row.refunded_cents, 0);

async function giftCard(rig, cents) {
  const ctx = rig.ctx();
  const id = ctx.id("vc");
  const code = await Ops.voucherCode(ctx, { id, link_v: 1 });
  await rig.store.insert("vouchers", { id, kind: "gift", code_hash: code.hash, code_hint: code.hint, initial_cents: cents, balance_cents: cents, status: "active" });
  await rig.store.insert("voucher_moves", { voucher_id: id, delta_cents: cents, reason: "issue" });
  return { id, code: code.code, balance: async () => (await rig.store.get("vouchers", id)).balance_cents };
}

const FORBIDDEN = /token_hash|ip_hash|idem|client_id|clientId|staffId|by_staff|sample|intent|secret|holdUntil|hold_until|startedAt|source/i;

/* ---------- from the menu to pickup ---------- */

test("from the menu to pickup: number, times, messages, and every step", async () => {
  const rig = await kitchen();
  const catalog = await rig.ok("catalog.get", {});
  assert.equal(catalog.shop.name, "Test Kitchen");
  assert.deepEqual(catalog.pay, rig.gateway.public());
  assert.deepEqual(catalog.line, { serving: null, next: 41, ahead: 0, readyAt: rig.at("2027-01-05 12:50"), paused: false });

  const person = rig.someone();
  const made = await begin(rig, { lines: [taco(2, { options: ["green", "cheese"], note: "extra lime" }), concha()], client: person, note: "I park in front" });
  assert.equal(made.order.status, "pending");
  assert.equal(made.order.number, null, "the number comes when it is received");
  assert.equal(made.payment.amountCents, made.quote.totalCents);
  assert.equal(made.quote.subtotalCents, 1100 + 350);
  assert.ok(made.token);
  assert.deepEqual((await board(rig)).received, [], "an unpaid order never reaches the kitchen");
  assert.equal(await left(rig, "concha"), 11, "but it holds what it wants");
  assert.equal((await rig.rows("orders"))[0].hold_until, rig.at(NOON) + 5 * MINUTE);

  await rig.pay(made.payment);
  const seen = await rig.ok("order.get", { token: made.token });
  assert.equal(seen.order.status, "received");
  assert.equal(seen.order.number, 41);
  assert.equal(seen.order.due, 0);
  assert.equal(seen.order.paid, made.quote.totalCents);
  assert.deepEqual(seen.line, { ahead: 0, readyAt: rig.at("2027-01-05 12:50") });
  assert.deepEqual(seen.can, { cancel: true });

  const now = await board(rig);
  assert.deepEqual(numbers(now.received), [41]);
  const card = now.received[0];
  assert.equal(card.name, person.name);
  assert.equal(card.note, "I park in front");
  assert.equal(card.lines[0].note, "extra lime");
  assert.match(card.lines[0].text, /Green salsa/);
  assert.match(card.lines[0].text, /Cheese/);
  assert.equal(card.due, 0);
  assert.equal(card.startBy, rig.at("2027-01-05 12:50") - 13 * MINUTE);

  await move(rig, card.id, "making");
  assert.deepEqual((await rig.ok("order.get", { token: made.token })).can, { cancel: false });
  assert.equal((await rig.ok("queue.get", {})).serving, 41);
  await move(rig, card.id, "ready");
  await rig.clock.forward("1m");
  await rig.sweep();
  assert.equal(rig.mail.filter((mail) => mail.to === person.email && /ready/i.test(mail.subject)).length, 1);
  assert.equal(rig.mail.filter((mail) => mail.to === "desk@example.com").length, 1, "the shop is told once");
  const done = await move(rig, card.id, "picked_up");
  assert.equal(done.order.doneAt, rig.clock.now());
  assert.deepEqual(numbers((await board(rig)).done), [41]);
  assert.equal((await rig.ok("order.get", { token: made.token })).line, null);
  await rig.check();
});

test("choice rules: the salsa is asked for, one of it, and only what the dish offers", async () => {
  const rig = await kitchen();
  await rig.refused("order.start", want(rig, { lines: [{ id: "taco", qty: 1 }] }), "bad_request");
  await rig.refused("order.start", want(rig, { lines: [taco(1, { options: ["red", "green"] })] }), "bad_request");
  await rig.refused("order.start", want(rig, { lines: [{ id: "concha", qty: 1, options: ["cheese"] }] }), "bad_request");
  await rig.refused("order.start", want(rig, { lines: [{ id: "burger", qty: 1 }] }), "bad_request");
  await rig.refused("order.start", want(rig, { lines: [] }), "bad_request");
  await rig.refused("order.start", want(rig, { lines: [taco(1, { priceCents: 1 })] }), "bad_request");
  await rig.refused("order.start", want(rig, { lines: [taco(21)] }), "max_order");
  await rig.refused("order.start", want(rig, { lines: [taco(11), torta(4), concha(8)] }), "max_order");
  await rig.refused("order.start", want(rig, { lines: [{ id: "dinner", qty: 1 }] }), "bad_request");
  assert.equal((await rig.rows("orders")).length, 0);
  assert.equal((await rig.rows("clients")).length, 0, "a refused order leaves nobody behind");
  await rig.check();
});

test("tax, tip, the early price and a code are what the quote says, and that is what is charged", async () => {
  const rig = await kitchen({ at: "2027-01-05 11:10" });
  const early = await paid(rig, { lines: [taco(2)], tipPercent: 20 });
  assert.equal(early.quote.discountCents, 180);
  assert.equal(early.quote.taxCents, Math.round(720 * 0.0775));
  assert.equal(early.quote.tipCents, 144);
  assert.equal(early.quote.totalCents, 720 + 56 + 144);
  const payment = (await rig.rows("payments"))[0];
  assert.deepEqual([payment.kind, payment.amount_cents, payment.captured_cents, payment.tip_cents], ["order", 920, 920, 144]);

  rig.clock.set("2027-01-05 12:30");
  const person = rig.someone();
  const coded = await paid(rig, { lines: [torta()], code: "welcome", client: person, tipCents: 200 });
  assert.equal(coded.quote.discountCents, 130);
  assert.equal(coded.quote.tipCents, 200);
  await rig.refused("order.start", want(rig, { lines: [torta()], code: "WELCOME", client: person }), "code_invalid");
  const small = await rig.refused("order.start", want(rig, { lines: [taco()], code: "WELCOME" }), "code_invalid");
  assert.match(small.message, /\$10/);
  await rig.check();
});

/* ---------- stock ---------- */

test("the last piece, wanted by two at once: one gets it, the other is told what is left", async () => {
  const rig = await kitchen({ stock: { rolls: 6, concha: 1 } });
  const both = await Promise.all([0, 1].map(() => rig.call("order.start", want(rig, { lines: [concha()] }))));
  assert.deepEqual(both.map((one) => one.ok).sort(), [false, true]);
  const refused = both.find((one) => !one.ok).error;
  assert.equal(refused.code, "sold_out");
  assert.deepEqual(refused.items, [{ id: "concha", name: "Concha", left: 0, nextAt: rig.at("2027-01-05 15:00") }]);
  assert.match(refused.message, /Concha is sold out\. More is ready at 3 PM\.|Concha is sold out\. More is ready at 3:00 PM\./);
  assert.equal(await left(rig, "concha"), 0);
  await rig.pay(both.find((one) => one.ok).payment);
  await rig.check();
});

test("rolls are shared: every torta takes one, the count stays private until little is left", async () => {
  const shop = (one) => { one.items.push({ id: "cemita", name: "Cemita", group: "Tortas", priceCents: 1500, pool: "rolls", prepMinutes: 8 }); };
  const rig = await kitchen({ shop, stock: { rolls: 9 } });
  let stock = (await rig.ok("catalog.get", {})).stock;
  assert.deepEqual(stock.torta, { soldOut: false, left: null, nextAt: null, countedAt: rig.at(NOON) });
  const many = await rig.refused("order.start", want(rig, { lines: [torta(5), { id: "cemita", qty: 5 }] }), "sold_out");
  assert.equal(many.message, "We do not have that many of Torta and Cemita together left.");
  assert.deepEqual(many.items.map((item) => [item.id, item.left]), [["torta", null], ["cemita", null]]);

  await paid(rig, { lines: [torta(3), { id: "cemita", qty: 2 }] });
  stock = (await rig.ok("catalog.get", {})).stock;
  assert.deepEqual([stock.torta.left, stock.cemita.left], [4, 4]);
  assert.equal(stock.rolls, undefined, "a pool is not something to buy");
  const few = await rig.refused("order.start", want(rig, { lines: [torta(5)] }), "sold_out");
  assert.equal(few.message, "Only 4 left of Torta.");
  await rig.check();
});

test("sold out, the next bake, and the count set by staff", async () => {
  const rig = await kitchen({ stock: { concha: 0 } });
  let stock = (await rig.ok("catalog.get", {})).stock;
  assert.deepEqual(stock.concha, { soldOut: true, left: 0, nextAt: rig.at("2027-01-05 15:00"), countedAt: rig.at(NOON) });
  assert.deepEqual(stock.taco, { soldOut: false, left: null, nextAt: null, countedAt: null });

  const next = rig.at("2027-01-05 13:15");
  let set = await rig.ok("admin.stock.set", { id: "concha", nextAt: next }, rig.staff);
  assert.equal(set.item.nextAt, next);
  assert.equal((await rig.ok("catalog.get", {})).stock.concha.nextAt, next);
  await rig.refused("admin.stock.set", { id: "concha", nextAt: rig.clock.now() - 1 }, "bad_request", rig.staff);
  await rig.refused("admin.stock.set", { id: "concha" }, "bad_request", rig.staff);
  await rig.refused("admin.stock.set", { id: "nothing", left: 3 }, "not_found", rig.staff);
  await rig.refused("admin.stock.set", { id: "concha", left: -1 }, "bad_request", rig.staff);

  set = await rig.ok("admin.stock.set", { id: "concha", left: 24 }, rig.staff);
  assert.deepEqual([set.item.left, set.item.soldOut, set.item.nextAt], [24, false, null]);
  await paid(rig, { lines: [concha(2)] });
  const list = (await rig.ok("admin.stock", {}, rig.staff)).items;
  const row = list.find((item) => item.id === "concha");
  assert.deepEqual([row.left, row.soldToday, row.counted, row.kind], [22, 2, true, "item"]);
  assert.deepEqual(list.find((item) => item.id === "rolls").items, ["torta"]);
  assert.ok(list.findIndex((item) => !item.counted) > list.findIndex((item) => item.id === "rolls"), "what is counted comes first");

  await rig.ok("admin.stock.set", { id: "taco", soldOut: true }, rig.staff);
  await rig.refused("order.start", want(rig), "sold_out");
  await rig.ok("admin.stock.set", { id: "taco", soldOut: false }, rig.staff);
  await begin(rig);
  await rig.ok("admin.stock.set", { id: "concha", left: null }, rig.staff);
  assert.equal(await left(rig, "concha"), null);
  await rig.check();
});

/* ---------- times ---------- */

test("a full pickup time: as soon as possible goes to the next one, a chosen one is refused", async () => {
  const rig = await kitchen();
  const first = rig.at("2027-01-05 12:50");
  for (let i = 0; i < 3; i += 1) assert.equal((await begin(rig, { client: rig.someone() })).order.pickupAt, first, "place " + (i + 1));
  rig.ip = "203.0.113.8";
  assert.equal((await begin(rig)).order.pickupAt, first + 10 * MINUTE);
  const full = await rig.refused("order.start", want(rig, { pickup: first }), "slot_taken");
  assert.ok(full.slots.length > 0 && full.slots.every((slot) => slot.start !== first), "with the other times");
  await rig.refused("order.start", want(rig, { pickup: rig.at("2027-01-05 12:40") }), "too_soon");
  await rig.refused("order.start", want(rig, { pickup: first + 3 * MINUTE }), "bad_request");
  await rig.refused("order.start", want(rig, { pickup: "tomorrow" }), "bad_request");
  // Nobody paid. When the holds are over, the time is free again.
  rig.clock.forward("6m");
  assert.equal((await begin(rig, { pickup: rig.at("2027-01-05 13:00") })).order.status, "pending");
  await rig.sweep();
  assert.equal((await rig.rows("orders", { status: "expired" })).length, 4);
  await rig.check();
});

test("closed now, and an order for tomorrow", async () => {
  const rig = await kitchen({ at: "2027-01-05 22:30" });
  const closed = await rig.refused("order.start", want(rig), "closed");
  assert.equal(closed.opensAt, rig.at("2027-01-06 11:00"));
  assert.ok(closed.slots.length > 0);
  const noon = rig.at("2027-01-06 12:00");
  const made = await paid(rig, { pickup: noon });
  const row = await rig.store.get("orders", made.id);
  assert.deepEqual([row.day, row.number, row.pickup_at, row.asap], ["2027-01-06", 41, noon, false], "the number belongs to the day it is picked up");
  await rig.refused("order.start", want(rig, { pickup: rig.at("2027-01-07 12:00") }), "too_far");
  await rig.refused("order.start", want(rig, { pickup: rig.at("2027-01-06 10:00") }), "closed");
  assert.deepEqual((await board(rig)).later, []);
  assert.deepEqual(numbers((await board(rig, "2027-01-06")).later), [41]);
  rig.clock.set("2027-01-06 11:50");
  assert.deepEqual(numbers((await board(rig)).received), [41], "time to start it");
  await rig.check();
});

test("a chosen time waits in later until it has to be started", async () => {
  const rig = await kitchen();
  await paid(rig, { pickup: rig.at("2027-01-05 18:00") });
  await paid(rig);
  let now = await board(rig);
  assert.deepEqual([numbers(now.later), numbers(now.received)], [[41], [42]]);
  rig.clock.set("2027-01-05 17:49");
  now = await board(rig);
  assert.deepEqual([numbers(now.later), numbers(now.received)], [[], [42, 41]]);
  await rig.check();
});

test("open past midnight: one evening, two days, and the board shows both", async () => {
  const rig = await kitchen({ at: "2027-01-08 23:50" });
  const made = await paid(rig);
  const row = await rig.store.get("orders", made.id);
  assert.deepEqual([row.day, row.number], ["2027-01-09", 41]);
  assert.deepEqual(numbers((await board(rig)).received), [41], "made before midnight, so it is on the screen now");
  rig.clock.set("2027-01-09 00:30");
  assert.deepEqual(numbers((await board(rig)).received), [41]);
  await rig.check();
});

test("paused: online orders stop, the counter goes on, and it ends by itself", async () => {
  const rig = await kitchen();
  await rig.ok("admin.queue.pause", { on: true, reason: "Fryer is down", minutes: 30 }, rig.staff);
  const refused = await rig.refused("order.start", want(rig), "paused");
  assert.equal(refused.until, rig.clock.now() + 30 * MINUTE);
  assert.equal((await rig.ok("queue.get", {})).paused, true);
  assert.ok(!JSON.stringify(await rig.ok("catalog.get", {})).includes("Fryer"), "the reason is for the shop");
  await rig.ok("admin.order.new", want(rig, { pay: "cash" }), rig.staff);
  rig.clock.forward("31m");
  await begin(rig);
  await rig.sweep();
  assert.deepEqual([(await rig.ok("admin.queue", {}, rig.staff)).paused, (await rig.store.get("shops", rig.ctx().shopId)).live_queue.paused], [false, false]);
  await rig.ok("admin.queue.pause", { on: true }, rig.staff);
  rig.clock.forward("5h");
  await rig.sweep();
  await rig.refused("order.start", want(rig), "paused");
  await rig.ok("admin.queue.pause", { on: false }, rig.staff);
  await begin(rig);
  await rig.check();
});

/* ---------- paying ---------- */

test("a declined card: try again on the same order, or let it go and the stock is back", async () => {
  const rig = await kitchen();
  const made = await begin(rig, { lines: [torta(2)] });
  await rig.pay(made.payment, "declined");
  assert.equal((await rowOf(rig, made.token)).status, "pending", "one decline does not end it");
  assert.equal(await left(rig, "rolls"), 4);
  assert.deepEqual((await board(rig)).received, []);
  await rig.pay(made.payment, "ok");
  assert.equal((await rowOf(rig, made.token)).status, "received");

  const other = await begin(rig, { lines: [torta(2)] });
  for (let i = 0; i < 3; i += 1) await rig.pay(other.payment, "declined");
  const row = await rowOf(rig, other.token);
  assert.equal(row.status, "expired", "three declines end it");
  assert.equal(row.ip_hash, null);
  assert.equal(await left(rig, "rolls"), 4);
  rig.clock.forward("10m");
  await rig.sweep();
  assert.equal(await left(rig, "rolls"), 4, "it comes back once");
  await rig.check();
});

test("the payment service does not answer: the order is closed and nothing is kept", async () => {
  const rig = await kitchen();
  const open = rig.gateway.open;
  rig.gateway.open = async () => { throw new Error("no answer"); };
  await rig.refused("order.start", want(rig, { lines: [torta(2)] }), "payment_failed");
  rig.gateway.open = open;
  assert.equal(await left(rig, "rolls"), 6);
  assert.equal((await rig.rows("orders"))[0].status, "expired");
});

test("paid a few minutes later, in time: as soon as possible is worked out again, a chosen time stays", async () => {
  const rig = await kitchen();
  const soon = await begin(rig);
  const chosen = await begin(rig, { pickup: rig.at("2027-01-05 12:50") });
  rig.clock.forward("4m");
  await rig.pay(soon.payment);
  await rig.pay(chosen.payment);
  assert.equal((await rowOf(rig, soon.token)).pickup_at, rig.at("2027-01-05 12:50"));
  assert.equal((await rowOf(rig, chosen.token)).pickup_at, rig.at("2027-01-05 12:50"));

  rig.clock.set("2027-01-05 12:34");
  const later = await begin(rig);
  assert.equal(later.order.pickupAt, rig.at("2027-01-05 12:50"));
  rig.clock.forward("4m");
  await rig.pay(later.payment);
  assert.equal((await rowOf(rig, later.token)).pickup_at, rig.at("2027-01-05 13:00"), "12:38 and 15 minutes is after 12:50");
  await rig.check();
});

test("a pause that begins while someone pays does not lose them their order", async () => {
  const rig = await kitchen();
  const made = await begin(rig);
  await rig.ok("admin.queue.pause", { on: true, minutes: 60 }, rig.staff);
  await rig.pay(made.payment);
  assert.equal((await rowOf(rig, made.token)).status, "received");
  await rig.check();
});

/* The hold is over and someone else came by, but this customer's payment step was still open. */
async function late(rig, more) {
  const made = await begin(rig, more);
  rig.clock.forward("6m");
  await rig.store.tx((tx) => giveUpLike(rig, tx, made.token));
  return made;
}

/* What the sweep does when the money is already on its way: the order ends, the intent does not. */
async function giveUpLike(rig, tx, token) {
  const row = await Ops.byToken(rig.ctx(), tx, "order", token);
  await tx.update("orders", row.id, { status: "expired" }, { status: "pending" });
  const lines = row.lines.map((line) => ({ id: line.id === "torta" ? "rolls" : line.id, qty: line.qty }));
  await tx.giveStock(lines);
  await Ops.value.giveBack(rig.ctx(), tx, { order_id: row.id });
}

test("paid late and it is still there: the stock is taken again and the order is on", async () => {
  const rig = await kitchen();
  const made = await late(rig, { lines: [torta(2)] });
  assert.equal(await left(rig, "rolls"), 6);
  const done = await rig.pay(made.payment);
  assert.equal(done.status, "succeeded");
  const row = await rowOf(rig, made.token);
  assert.equal(row.status, "received");
  assert.equal(row.number, 41);
  assert.equal(row.pickup_at, rig.at("2027-01-05 13:00"), "ready counted from when it was paid");
  assert.equal(await left(rig, "rolls"), 4);
  await rig.check();
});

test("paid late and it is gone: the money goes back and the message says what sold out", async () => {
  const rig = await kitchen({ stock: { rolls: 2 } });
  const made = await late(rig, { lines: [torta(2)] });
  await paid(rig, { lines: [torta(1)] });
  const done = await rig.pay(made.payment);
  assert.match(done.message, /Torta sold out before your payment came through\. Your money is on its way back\./);
  assert.equal((await rowOf(rig, made.token)).status, "expired");
  assert.equal(await left(rig, "rolls"), 1);
  assert.equal(await taken(rig), 1401, "only the other customer's money is kept");
  assert.equal((await rig.ok("order.get", { token: made.token })).order.due, 0);
  await rig.sweep();
  await rig.check();
});

test("paid late after closing: money back", async () => {
  const rig = await kitchen({ at: "2027-01-05 21:30" });
  const made = await late(rig);
  rig.clock.set("2027-01-05 22:10");
  const done = await rig.pay(made.payment);
  assert.match(done.message, /too late/);
  assert.equal(await taken(rig), 0);
  await rig.check();
});

test("an old unpaid order does not keep the last piece from the next customer", async () => {
  const rig = await kitchen({ stock: { concha: 1 } });
  await begin(rig, { lines: [concha()] });
  await rig.refused("order.start", want(rig, { lines: [concha()] }), "sold_out");
  rig.clock.forward("6m"); // no sweep yet
  const next = await begin(rig, { lines: [concha()] });
  await rig.pay(next.payment);
  await rig.sweep();
  assert.equal(await left(rig, "concha"), 0);
  assert.deepEqual((await rig.rows("orders")).map((row) => row.status).sort(), ["expired", "received"]);
  await rig.check();
});

/* ---------- sending twice, limits, who ---------- */

test("the same request twice is one order: the same payment while pending, only the views after", async () => {
  const rig = await kitchen();
  const args = want(rig, { lines: [torta()] });
  const one = await rig.ok("order.start", args);
  const two = await rig.ok("order.start", args);
  assert.deepEqual([two.token, two.payment.id, two.payment.token], [one.token, one.payment.id, one.payment.token]);
  assert.equal(await left(rig, "rolls"), 5);
  await rig.pay(one.payment);
  const three = await rig.ok("order.start", args);
  assert.deepEqual([three.payment, three.token, three.order.number], [null, null, 41]);
  await rig.refused("order.start", Object.assign({}, args, { lines: [torta(2)] }), "conflict");
  const twice = want(rig);
  const both = await Promise.all([rig.call("order.start", twice), rig.call("order.start", twice)]);
  assert.ok(both.every((one) => one.ok), JSON.stringify(both.map((one) => one.error)));
  assert.equal((await rig.rows("orders")).length, 2);

  rig.clock.forward("6m");
  await rig.sweep();
  await rig.refused("order.start", twice, "expired");
  await rig.check();
});

test("two unpaid orders for one person, five for one address", async () => {
  const rig = await kitchen();
  const person = rig.someone();
  await begin(rig, { client: person });
  await begin(rig, { client: person });
  await rig.refused("order.start", want(rig, { client: person }), "rate_limited");
  for (let i = 0; i < 3; i += 1) await begin(rig);
  await rig.refused("order.start", want(rig), "rate_limited");
  rig.ip = "203.0.113.99";
  await begin(rig);
  await rig.check();
});

test("contact: what the shop asks for, a visitor's own words, and the signed-in client without typing", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.booking.contact = "phone"; } });
  const person = rig.someone();
  await rig.refused("order.start", want(rig, { client: { name: "Kim", email: "kim@example.com" } }), "bad_request");
  const none = want(rig);
  delete none.client;
  await rig.refused("order.start", none, "bad_request");
  await paid(rig, { client: person });
  const auth = await rig.asClient(person.email);
  const again = want(rig);
  delete again.client;
  const made = await rig.ok("order.start", again, auth);
  await rig.pay(made.payment);
  assert.equal((await rig.rows("clients")).length, 1);
  // Somebody else who types that address does not change the client, and sees nothing of it.
  const other = await begin(rig, { client: { name: "Not Pat", email: person.email, phone: "555-010-9999" } });
  assert.equal((await rig.rows("clients"))[0].name, person.name);
  assert.ok(!JSON.stringify(other).includes(person.name));
  await rig.check();
});

/* ---------- cancelling ---------- */

test("cancelling before the kitchen starts: all the money, the stock and the gift card come back", async () => {
  const rig = await kitchen();
  const card = await giftCard(rig, 1000);
  const made = await paid(rig, { lines: [torta(2)], giftCode: card.code });
  assert.equal(made.quote.giftCents, 1000);
  assert.equal(made.payment.amountCents, made.quote.totalCents - 1000);
  assert.equal(await card.balance(), 0);
  const done = await rig.ok("order.cancel", { token: made.token });
  assert.equal(done.order.status, "cancelled");
  assert.equal(done.refundedCents, made.payment.amountCents);
  assert.equal(done.order.due, 0);
  assert.equal(await card.balance(), 1000);
  assert.equal(await left(rig, "rolls"), 6);
  const again = await rig.ok("order.cancel", { token: made.token });
  assert.equal(again.refundedCents, done.refundedCents, "pressing it twice changes nothing");
  assert.equal(await left(rig, "rolls"), 6);
  assert.equal(await card.balance(), 1000);
  assert.equal((await queued(rig, "order_cancelled")).length, 1);
  assert.deepEqual((await queued(rig, "owner_alert")).map((row) => row.data.what).sort(), ["order", "order_cancel"]);
  assert.deepEqual(numbers((await board(rig)).cancelled), [41]);
  assert.equal((await rig.ok("queue.get", {})).next, 42, "a number is not used twice");
  await rig.sweep();
  await rig.check();
});

test("cancelling after the kitchen started: not by the customer, but the owner can", async () => {
  const rig = await kitchen();
  const card = await giftCard(rig, 500);
  const made = await paid(rig, { lines: [torta()], giftCode: card.code });
  await move(rig, made.id, "making");
  const refused = await rig.refused("order.cancel", { token: made.token }, "not_allowed");
  assert.match(refused.message, /We have started on your order.*\(555\) 010-0300/);
  await rig.refused("admin.order.cancel", { id: made.id }, "not_allowed", rig.staff);
  const done = await rig.ok("admin.order.cancel", { id: made.id, reason: "Out of gas" }, rig.owner);
  assert.equal(done.refundedCents, made.payment.amountCents);
  assert.equal(done.order.status, "cancelled");
  assert.equal(done.order.cancelReason, "Out of gas");
  assert.equal(await card.balance(), 500);
  assert.equal(await left(rig, "rolls"), 5, "the roll is already used");
  await rig.refused("admin.order.status", { id: made.id, status: "ready" }, "conflict", rig.staff);
  await rig.check();
});

test("the owner cancels and keeps the money, and the sweep leaves it alone", async () => {
  const rig = await kitchen();
  const made = await paid(rig);
  const done = await rig.ok("admin.order.cancel", { id: made.id, refund: false }, rig.owner);
  assert.equal(done.refundedCents, 0);
  rig.clock.forward("1h");
  await rig.sweep();
  assert.equal(await taken(rig), 485);
  await rig.check();
});

test("a cancelled order whose refund never started is refunded by the sweep, once", async () => {
  const rig = await kitchen();
  const made = await paid(rig);
  const refund = Ops.pay.refund;
  Ops.pay.refund = async () => { throw new Error("the page was closed"); };
  try {
    assert.equal((await rig.call("order.cancel", { token: made.token })).ok, false);
  } finally {
    Ops.pay.refund = refund;
  }
  rig.logged.length = 0;
  assert.equal(await taken(rig), 485);
  rig.clock.forward("2m");
  await rig.sweep();
  await rig.sweep();
  assert.equal(await taken(rig), 0);
  assert.equal((await rig.rows("refunds")).length, 1);
  await rig.check();
});

test("the bank refuses the refund: the shop is told once, not at every sweep", async () => {
  const rig = await kitchen();
  const made = await paid(rig);
  const refund = rig.gateway.refund;
  rig.gateway.refund = async () => ({ refundRef: "x", status: "failed" });
  const done = await rig.ok("order.cancel", { token: made.token });
  assert.equal(done.order.status, "cancelled");
  assert.equal(done.refundedCents, 0, "it says what really went back");
  for (let i = 0; i < 3; i += 1) { rig.clock.forward("5m"); await rig.sweep(); }
  rig.gateway.refund = refund;
  assert.equal((await rig.rows("refunds")).length, 1);
  assert.equal((await queued(rig, "owner_alert")).filter((row) => row.data.what === "refund_failed").length, 1);
  await rig.check();
});

test("a customer cancels an order paid in cash: the shop is told to give it back", async () => {
  const rig = await kitchen();
  const made = await rig.ok("admin.order.new", want(rig, { pay: "cash" }), rig.staff);
  const done = await rig.ok("order.cancel", { token: made.token });
  assert.equal(done.refundedCents, 485);
  const alert = (await queued(rig, "owner_alert")).find((row) => row.data.what === "give_back_cash");
  assert.equal(alert.data.cents, 485);
  await rig.check();
});

test("a gift card used at the counter is filled again when the order is cancelled", { skip: !Ops.value.spend }, async () => {
  const rig = await kitchen();
  const card = await giftCard(rig, 1000);
  const made = await rig.ok("admin.order.new", want(rig, { pay: "none" }), rig.staff);
  await rig.ok("admin.voucher.redeem", { code: card.code, orderId: made.order.id, idem: rig.idem() }, rig.staff);
  assert.equal(await card.balance(), 515);
  assert.equal((await rig.ok("admin.order.get", { id: made.order.id }, rig.staff)).order.due, 0);
  const done = await rig.ok("admin.order.cancel", { id: made.order.id }, rig.owner);
  assert.equal(done.refundedCents, 0, "no money, the card has it back");
  assert.equal(await card.balance(), 1000);
  await rig.check();
});

test("cancelling what can not be: unpaid, picked up, expired, somebody else's", async () => {
  const rig = await kitchen();
  const made = await begin(rig);
  await rig.refused("order.cancel", { token: made.token }, "not_ready");
  await rig.pay(made.payment);
  const id = (await rowOf(rig, made.token)).id;
  for (const step of ["making", "ready", "picked_up"]) await move(rig, id, step);
  await rig.refused("order.cancel", { token: made.token }, "not_allowed");
  await rig.refused("admin.order.cancel", { id }, "not_allowed", rig.owner);
  await rig.refused("admin.order.cancel", { id: "od_nothing" }, "not_found", rig.owner);
  const wrong = made.token.slice(0, -2) + (made.token.endsWith("AA") ? "BB" : "AA");
  await rig.refused("order.get", { token: wrong }, "not_found");
  rig.clock.forward("26h");
  await rig.refused("order.get", { token: made.token }, "expired");
  await rig.check();
});

test("an order the gift card pays in full is received at once", async () => {
  const rig = await kitchen();
  const card = await giftCard(rig, 5000);
  const made = await begin(rig, { lines: [torta()], giftCode: card.code, tipCents: 100 });
  assert.equal(made.payment, null);
  assert.equal(made.order.status, "received");
  assert.equal(made.order.number, 41);
  assert.ok(made.token);
  assert.equal(await card.balance(), 5000 - 1501);
  assert.equal((await rig.ok("order.cancel", { token: made.token })).refundedCents, 0);
  assert.equal(await card.balance(), 5000);
  await rig.check();
});

test("a gift card that was used up while someone paid late", async () => {
  const rig = await kitchen();
  const card = await giftCard(rig, 1000);
  const made = await late(rig, { lines: [torta()], giftCode: card.code });
  assert.equal(await card.balance(), 1000);
  await begin(rig, { lines: [taco(3)], giftCode: card.code });
  const done = await rig.pay(made.payment);
  assert.match(done.message, /gift card/);
  assert.equal(await left(rig, "rolls"), 6, "nothing half taken");
  assert.equal((await rowOf(rig, made.token)).status, "expired");
  assert.equal(await taken(rig), 0);
  await rig.check();
});

/* ---------- the counter ---------- */

test("the counter: one step at a time, one step back, and one message", async () => {
  const rig = await kitchen();
  const made = await paid(rig);
  await rig.refused("admin.order.status", { id: made.id, status: "ready" }, "conflict", rig.staff);
  await rig.refused("admin.order.status", { id: made.id, status: "cancelled" }, "bad_request", rig.staff);
  let row = (await move(rig, made.id, "making")).order;
  assert.equal(row.startedAt, rig.clock.now());
  row = (await move(rig, made.id, "received")).order;
  assert.equal(row.startedAt, null);
  assert.deepEqual((await rig.ok("order.get", { token: made.token })).can, { cancel: true });
  await move(rig, made.id, "making");
  await move(rig, made.id, "making");
  await move(rig, made.id, "ready");
  assert.equal((await queued(rig, "order_ready")).length, 1);
  assert.equal((await queued(rig, "order_ready"))[0].send_after, rig.clock.now() + 20000, "a moment to undo it");
  await move(rig, made.id, "making");
  assert.equal((await queued(rig, "order_ready")).length, 0, "undone before it went out");
  rig.clock.forward("1m");
  row = (await move(rig, made.id, "ready")).order;
  assert.equal(row.readyAt, rig.clock.now());
  rig.clock.forward("1m");
  await rig.sweep();
  await move(rig, made.id, "making");
  await move(rig, made.id, "ready");
  rig.clock.forward("1m");
  await rig.sweep();
  assert.equal(rig.mail.filter((mail) => /ready/i.test(mail.subject)).length, 1, "told once, whatever is tapped");
  await move(rig, made.id, "picked_up");
  row = (await move(rig, made.id, "ready")).order;
  assert.equal(row.doneAt, null);
  await rig.check();
});

test("the kitchen screen never knows an unpaid order", async () => {
  const rig = await kitchen();
  const made = await begin(rig);
  const row = await rowOf(rig, made.token);
  await rig.refused("admin.order.status", { id: row.id, status: "making" }, "not_found", rig.staff);
  await rig.refused("admin.order.cancel", { id: row.id }, "not_ready", rig.owner);
  const all = await board(rig);
  assert.ok(["later", "received", "making", "ready", "done", "cancelled"].every((name) => all[name].length === 0));
  assert.equal((await rig.rows("messages")).length, 0);
  await rig.check();
});

test("pay at pickup: it can not be handed over unpaid, and the money is recorded with it", async () => {
  const rig = await kitchen();
  const made = await rig.ok("admin.order.new", want(rig, { client: { name: "Walk In" }, lines: [torta()], tipCents: 200, pay: "none" }), rig.staff);
  assert.equal(made.order.status, "received");
  assert.equal(made.order.number, 41);
  assert.equal(made.order.due, 1601);
  assert.equal(made.quote.policy.type, "none");
  assert.match(made.quote.policy.sentences.later, /\$16\.01 is paid when you pick it up/);
  assert.equal((await rig.rows("clients")).length, 0, "a first name is not enough to be in the client book");
  assert.equal((await rig.rows("messages")).length, 0);
  await move(rig, made.order.id, "making");
  await move(rig, made.order.id, "ready");
  const refused = await rig.refused("admin.order.status", { id: made.order.id, status: "picked_up" }, "conflict", rig.staff);
  assert.equal(refused.dueCents, 1601);
  assert.match(refused.message, /\$16\.01 is still to pay/);
  const done = await move(rig, made.order.id, "picked_up", { pay: "cash" });
  assert.deepEqual([done.order.status, done.order.due, done.order.paid], ["picked_up", 0, 1601]);
  const payment = (await rig.rows("payments"))[0];
  assert.deepEqual([payment.mode, payment.captured_cents, payment.tip_cents, payment.by_staff], ["cash", 1601, 200, rig.staff.staff.id]);
  await move(rig, made.order.id, "picked_up", { pay: "cash" });
  assert.equal((await rig.rows("payments")).length, 1, "pressing it twice takes nothing twice");
  await rig.check();
});

test("paid at the counter when it is ordered, with cash and with the reader", async () => {
  const rig = await kitchen();
  for (const pay of ["cash", "reader"]) {
    const args = want(rig, { pay });
    const made = await rig.ok("admin.order.new", args, rig.staff);
    assert.deepEqual([made.order.status, made.order.due, made.order.paid, made.order.source], ["received", 0, 485, "counter"]);
    assert.equal((await rig.ok("admin.order.new", args, rig.staff)).order.id, made.order.id, "sent twice, one order");
  }
  assert.deepEqual((await rig.rows("payments")).map((row) => row.mode).sort(), ["cash", "reader"]);
  assert.equal((await queued(rig, "owner_alert")).length, 0, "the counter knows its own orders");
  assert.equal((await queued(rig, "order_received")).length, 2);
  await rig.check();
});

test("an order by phone with a link: kept at once, paid later, never twice", async () => {
  const rig = await kitchen();
  const person = rig.someone();
  const args = want(rig, { client: person, pay: "link" });
  const made = await rig.ok("admin.order.new", args, rig.staff);
  assert.equal(made.order.status, "received");
  assert.equal(made.order.due, 485);
  assert.equal(made.link.amountCents, 485);
  assert.match(made.link.url, /#p=/);
  assert.deepEqual((await queued(rig, "payment_link")).map((row) => row.data.cents), [485]);
  assert.equal((await rig.ok("admin.order.new", args, rig.staff)).link.token, made.link.token);
  await rig.sweep();
  assert.ok(rig.mail.some((mail) => mail.to === person.email && mail.text.includes("#p=")));

  const step = await rig.ok("pay.link.start", { token: made.link.token });
  await rig.pay(step.payment);
  const row = (await board(rig)).received[0];
  assert.deepEqual([row.due, row.paid, row.number], [0, 485, 41]);
  assert.equal((await queued(rig, "receipt")).length, 1);

  // This one starts to pay with the link and then pays cash at the counter.
  const other = await rig.ok("admin.order.new", want(rig, { pay: "link" }), rig.staff);
  const open = await rig.ok("pay.link.start", { token: other.link.token });
  await move(rig, other.order.id, "received", { pay: "cash" });
  const second = await rig.pay(open.payment);
  assert.match(String(second.message), /already paid/i);
  assert.equal(await taken(rig), 970);
  await rig.sweep();
  await rig.check();
});

test("a pay link of a cancelled order gives the money back", async () => {
  const rig = await kitchen();
  const made = await rig.ok("admin.order.new", want(rig, { pay: "link" }), rig.staff);
  const step = await rig.ok("pay.link.start", { token: made.link.token });
  await rig.ok("admin.order.cancel", { id: made.order.id }, rig.owner);
  await rig.pay(step.payment);
  assert.equal(await taken(rig), 0);
  await rig.check();
});

test("staff take any time: just begun, minutes before closing, a big order, next month", async () => {
  const rig = await kitchen({ at: "2027-01-05 21:56" });
  const now = await rig.ok("admin.order.new", want(rig, { pay: "none" }), rig.staff);
  assert.equal(now.order.pickupAt, rig.clock.now() + 11 * MINUTE, "still open, so yes");
  const begun = await rig.ok("admin.order.new", want(rig, { pay: "none", pickup: rig.at("2027-01-05 21:50") }), rig.staff);
  assert.equal(begun.order.pickupAt, rig.at("2027-01-05 21:50"));
  await rig.refused("admin.order.new", want(rig, { pay: "none", pickup: rig.at("2027-01-05 21:40") }), "too_soon", rig.staff);
  const far = rig.at("2027-02-09 12:00");
  const big = await rig.ok("admin.order.new", want(rig, { pay: "none", lines: [torta(60)], pickup: far }), rig.staff);
  assert.equal(big.order.pickupAt, far);
  assert.equal(await left(rig, "rolls"), 6, "next month's rolls are not today's");
  assert.deepEqual(numbers((await board(rig, "2027-02-09")).later), [41]);
  await rig.ok("admin.order.cancel", { id: big.order.id }, rig.owner);
  assert.equal(await left(rig, "rolls"), 6);
  await rig.refused("admin.order.new", want(rig, { pay: "none", lines: [torta(7)] }), "sold_out", rig.staff);
  await rig.refused("admin.order.new", want(rig, { pay: "none", pickup: rig.at("2027-02-08 12:00") }), "closed", rig.staff);
  await rig.refused("admin.order.new", want(rig, { pay: "none", pickup: rig.at("2028-03-01 12:00") }), "too_far", rig.staff);
  rig.clock.set("2027-01-05 23:00");
  await rig.refused("admin.order.new", want(rig, { pay: "none" }), "closed", rig.staff);
  await rig.check();
});

test("a goodwill refund does not make an order owed again", async () => {
  const rig = await kitchen();
  const made = await paid(rig, { lines: [torta()] });
  const payment = (await rig.rows("payments"))[0];
  await Ops.pay.refund(rig.ctx(rig.owner), payment.id, 500, "late");
  for (const step of ["making", "ready", "picked_up"]) await move(rig, made.id, step);
  assert.equal((await rig.store.get("orders", made.id)).status, "picked_up");
  await rig.check();
});

/* ---------- places ---------- */

test("an order's own place, and what the public line says", async () => {
  const rig = await kitchen();
  const one = await paid(rig), two = await paid(rig), far = await paid(rig, { pickup: rig.at("2027-01-05 19:00") });
  const ahead = async (made) => (await rig.ok("order.get", { token: made.token })).line.ahead;
  assert.deepEqual([await ahead(one), await ahead(two), await ahead(far)], [0, 1, 2]);
  await move(rig, one.id, "making");
  assert.equal(await ahead(two), 1);
  await move(rig, one.id, "ready");
  assert.deepEqual([await ahead(one), await ahead(two)], [0, 0]);
  const line = await rig.ok("queue.get", {});
  assert.deepEqual([line.serving, line.next, line.ahead], [41, 44, 2]);
  const unpaid = await begin(rig);
  assert.equal((await rig.ok("order.get", { token: unpaid.token })).line, null);
  await rig.check();
});

/* ---------- the live line of a wash ---------- */

async function wash(at) {
  return startRig(carcare(), { at: at || "2027-01-05 10:00" });
}

const lineRow = async (rig) => (await rig.store.get("shops", rig.ctx().shopId)).live_queue;
const joinLine = (rig, more) => rig.ok("admin.queue.add", Object.assign({ lane: "walk", itemId: "wash-basic" }, more), rig.staff);

test("the line for a wash: adding, stepping, waits and places", async () => {
  const rig = await wash();
  const one = await joinLine(rig, { label: "Blue truck", note: "Watch the mirror" });
  const two = await joinLine(rig, { label: "Red van" });
  await joinLine(rig, { lane: "paid" });
  assert.deepEqual([two.entry.ahead, two.entry.waitMinutes, two.entry.laneName !== null, two.entry.itemName !== null], [1, 6, true, true]);
  const pub = await rig.ok("queue.get", {});
  assert.deepEqual(pub.lanes.map((lane) => [lane.id, lane.cars, lane.waitMinutes]), [["paid", 1, 6], ["walk", 2, 12]]);
  for (const answer of [pub, await rig.ok("catalog.get", {})]) assert.doesNotMatch(JSON.stringify(answer), /Blue truck|mirror|Red van/);

  await rig.refused("admin.queue.step", { id: two.entry.id, status: "ready" }, "conflict", rig.staff);
  let view = await rig.ok("admin.queue.step", { id: one.entry.id, status: "working" }, rig.staff);
  assert.equal(view.entries[0].startedAt, rig.clock.now());
  view = await rig.ok("admin.queue.step", { id: one.entry.id, status: "ready" }, rig.staff);
  assert.equal(view.entries.find((entry) => entry.id === two.entry.id).ahead, 0);
  view = await rig.ok("admin.queue.step", { id: one.entry.id, status: "working" }, rig.staff);
  assert.deepEqual([view.entries[0].status, view.entries[0].readyAt], ["working", null]);
  view = await rig.ok("admin.queue.remove", { id: one.entry.id }, rig.staff);
  assert.equal(view.entries.length, 2);
  await rig.refused("admin.queue.remove", { id: one.entry.id }, "not_found", rig.staff);
  await rig.refused("admin.queue.add", { lane: "fast" }, "bad_request", rig.staff);
  await rig.refused("admin.queue.add", { lane: "walk", itemId: "boat" }, "bad_request", rig.staff);
  await rig.check();
});

test("a pass holder's place, and nothing of the others", async () => {
  const rig = await wash();
  await joinLine(rig, { lane: "paid", label: "Somebody" });
  const ctx = rig.ctx(rig.staff);
  const entry = await rig.store.tx((tx) => Ops.line.add(ctx, tx, { lane: "paid", itemId: "wash-best", label: "Mine", voucherId: "vc_one", note: "private" }));
  assert.equal(entry.status, "in_line");
  assert.deepEqual(Ops.line.place(ctx, await lineRow(rig), "vc_one"), { status: "in_line", lane: "paid", ahead: 1, waitMinutes: 6 });
  assert.equal(Ops.line.place(ctx, await lineRow(rig), "vc_two"), null);
  assert.equal(Ops.line.place(ctx, null, "vc_one"), null);
  assert.equal(Ops.line.place(ctx, await lineRow(rig), null), null);
  await rig.ok("admin.queue.step", { id: entry.id, status: "working" }, rig.staff);
  await rig.ok("admin.queue.step", { id: entry.id, status: "ready" }, rig.staff);
  assert.deepEqual(Ops.line.place(ctx, await lineRow(rig), "vc_one"), { status: "ready", lane: "paid", ahead: 0, waitMinutes: 0 });
  const again = await rig.store.tx((tx) => Ops.line.add(ctx, tx, { voucherId: "vc_one" }));
  assert.equal(again.lane, "paid", "the first lane when none is said");
  assert.equal(Ops.line.place(ctx, await lineRow(rig), "vc_one").status, "in_line", "the newest visit counts");
  await rig.check();
});

test("many at once, sent twice, and a full line", async () => {
  const rig = await wash();
  await Promise.all(Array.from({ length: 8 }, (_, i) => joinLine(rig, { label: "Car " + i })));
  assert.equal((await lineRow(rig)).entries.length, 8, "none is lost");
  const idem = rig.idem();
  const one = await joinLine(rig, { idem }), two = await joinLine(rig, { idem });
  assert.equal(one.entry.id, two.entry.id);
  assert.equal(two.entries.length, 9);
  const queue = await lineRow(rig);
  const many = Array.from({ length: 200 }, (_, i) => Object.assign({}, queue.entries[0], { id: "ln_many" + i }));
  await rig.store.update("shops", rig.ctx().shopId, { live_queue: Object.assign({}, queue, { entries: many }) });
  await rig.refused("admin.queue.add", { lane: "walk" }, "conflict", rig.staff);
  await rig.check();
});

test("tidying up: ready for two hours, older than fourteen, a pause that is over", async () => {
  const rig = await wash("2027-01-05 08:00");
  const old = await joinLine(rig, { label: "Forgotten" });
  rig.clock.forward("11h");
  const ready = await joinLine(rig, { label: "Done" });
  await rig.ok("admin.queue.step", { id: ready.entry.id, status: "working" }, rig.staff);
  await rig.ok("admin.queue.step", { id: ready.entry.id, status: "ready" }, rig.staff);
  await rig.ok("admin.queue.pause", { on: true, reason: "Rain", minutes: 60 }, rig.staff);
  rig.clock.forward("119m");
  await rig.sweep();
  assert.deepEqual((await lineRow(rig)).entries.map((entry) => entry.id), [old.entry.id, ready.entry.id]);
  assert.deepEqual([(await lineRow(rig)).paused, (await lineRow(rig)).reason], [false, null]);
  rig.clock.forward("2m");
  await rig.sweep();
  assert.deepEqual((await lineRow(rig)).entries.map((entry) => entry.id), [old.entry.id]);
  rig.clock.forward("1h");
  await rig.sweep();
  assert.deepEqual((await lineRow(rig)).entries, []);
  await rig.check();
});

test("a shop without lanes has no line to join", async () => {
  const rig = await kitchen();
  await rig.refused("admin.queue.add", { label: "x" }, "not_allowed", rig.staff);
  await rig.ok("admin.queue", {}, rig.staff);
  await rig.check();
});

/* ---------- times before anybody types a name ---------- */

test("order.times: when it would be ready, the times to choose from, and what a refusal carries", async () => {
  const rig = await kitchen();
  const seen = await rig.ok("order.times", { lines: [taco()], wanted: "asap" });
  assert.equal(seen.readyAt, rig.at("2027-01-05 12:50"));
  assert.equal(seen.earliest, seen.readyAt);
  assert.deepEqual(Object.keys(seen.slots[0]).sort(), ["date", "label", "left", "start"]);
  assert.deepEqual(await rig.ok("order.times", { lines: [taco()] }), seen);
  assert.equal((await rig.ok("order.times", { lines: [taco()], wanted: rig.at("2027-01-05 18:00") })).readyAt, rig.at("2027-01-05 18:00"));
  assert.ok((await rig.refused("order.times", { lines: [taco()], wanted: rig.at("2027-01-05 12:40") }, "too_soon")).slots.length);
  const weekend = await rig.refused("order.times", { lines: [{ id: "menudo", qty: 1 }] }, "sold_out");
  assert.match(weekend.message, /only on (Saturday and Sunday|Sunday and Saturday)/);
  await rig.refused("order.times", { lines: [torta(7)] }, "sold_out");
  await rig.ok("admin.queue.pause", { on: true, minutes: 10 }, rig.staff);
  assert.equal((await rig.refused("order.times", { lines: [taco()] }, "paused")).until, rig.clock.now() + 10 * MINUTE);
  rig.clock.set("2027-01-05 23:00");
  assert.equal((await rig.refused("order.times", { lines: [taco()] }, "closed")).opensAt, rig.at("2027-01-06 11:00"));
  assert.equal((await rig.rows("orders")).length, 0);
  await rig.check();
});

test("a shop that takes no orders still has its page, its stock and its line", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.order = null; } });
  await rig.refused("order.start", want(rig), "not_ready");
  await rig.refused("order.times", { lines: [taco()] }, "not_ready");
  await rig.ok("catalog.get", {});
  await rig.ok("queue.get", {});
  await rig.ok("admin.stock", {}, rig.staff);
  await rig.ok("admin.orders", {}, rig.staff);
  await rig.ok("admin.queue", {}, rig.staff);
  await rig.check();
});

test("a busy hour: open, but every new order takes longer, until it is over", async () => {
  const rig = await kitchen();
  const view = await rig.ok("admin.queue.pause", { on: false, addMinutes: 30, minutes: 60 }, rig.staff);
  assert.deepEqual([view.paused, view.addMinutes, view.until], [false, 30, rig.clock.now() + 60 * MINUTE]);
  const made = await begin(rig);
  assert.equal(made.order.pickupAt, rig.at("2027-01-05 13:20"));
  await rig.pay(made.payment);
  assert.equal((await rowOf(rig, made.token)).pickup_at, rig.at("2027-01-05 13:20"), "paying does not bring it forward");
  assert.equal((await rig.ok("admin.order.new", want(rig, { pay: "cash" }), rig.staff)).order.pickupAt, rig.at("2027-01-05 13:20"), "the kitchen is as busy for the counter");
  rig.clock.forward("61m");
  assert.equal((await begin(rig)).order.pickupAt, rig.at("2027-01-05 13:50"), "over, also before the sweep");
  await rig.sweep();
  assert.equal((await rig.store.get("shops", rig.ctx().shopId)).live_queue.addMinutes, 0);
  await rig.check();
});

/* ---------- choices that run out, and hearing when something is back ---------- */

test("a choice that has run out: the page knows, the order is refused, and it is named", async () => {
  const rig = await kitchen();
  await rig.ok("admin.stock.set", { id: "option:green", soldOut: true }, rig.staff);
  const stock = (await rig.ok("catalog.get", {})).stock;
  assert.equal(stock["option:green"].soldOut, true);
  assert.equal(stock.taco.soldOut, false);
  const refused = await rig.refused("order.start", want(rig, { lines: [taco(1, { options: ["green"] })] }), "sold_out");
  assert.equal(refused.message, "Green salsa is sold out.");
  assert.deepEqual(refused.items, [{ id: "option:green", name: "Green salsa", left: 0, nextAt: null }]);
  await begin(rig);
  await rig.ok("admin.stock.set", { id: "option:cheese", left: 3 }, rig.staff);
  const made = await paid(rig, { lines: [taco(2, { options: ["red", "cheese"] })] });
  assert.equal(await left(rig, "option:cheese"), 1);
  await rig.ok("order.cancel", { token: made.token });
  assert.equal(await left(rig, "option:cheese"), 3);
  const row = (await rig.ok("admin.stock", {}, rig.staff)).items.find((item) => item.id === "option:cheese");
  assert.deepEqual([row.kind, row.name, row.left], ["option", "Cheese", 3]);
  assert.equal((await rig.ok("admin.stock", {}, rig.staff)).items.some((item) => item.id === "option:chafing"), false, "not a choice of any dish");
  await rig.refused("admin.stock.set", { id: "option:nothing", left: 3 }, "not_found", rig.staff);
  await rig.check();
});

test("the stock says when it was last counted", async () => {
  const rig = await kitchen();
  rig.clock.forward("10m");
  await rig.ok("admin.stock.set", { id: "concha", left: 20 }, rig.staff);
  const at = rig.clock.now();
  rig.clock.forward("10m");
  const stock = (await rig.ok("catalog.get", {})).stock;
  assert.deepEqual([stock.concha.countedAt, stock.taco.countedAt], [at, null]);
});

test("tell me when it is back: once, today, and not more people than pieces", async () => {
  const rig = await kitchen({ stock: { concha: 0, rolls: 6 } });
  const people = [rig.someone(), rig.someone(), rig.someone()];
  await rig.refused("stock.wait", { id: "torta", client: people[0], idem: rig.idem() }, "not_allowed");
  await rig.refused("stock.wait", { id: "nothing", client: people[0], idem: rig.idem() }, "not_found");
  await rig.refused("stock.wait", { id: "concha", client: { name: "Kim" }, idem: rig.idem() }, "bad_request");
  const args = { id: "concha", client: people[0], idem: rig.idem() };
  assert.deepEqual(await rig.ok("stock.wait", args), { ok: true });
  await rig.ok("stock.wait", args);
  await rig.ok("stock.wait", { id: "concha", client: people[0], idem: rig.idem() });
  assert.equal((await rig.rows("waits")).length, 1, "asking twice is asking once");
  rig.clock.forward("1m");
  for (const person of people.slice(1)) { await rig.ok("stock.wait", { id: "concha", client: person, idem: rig.idem() }); rig.clock.forward("1m"); }
  await rig.sweep();
  assert.equal((await queued(rig, "stock_back")).length, 0);

  await rig.ok("admin.stock.set", { id: "concha", left: 2 }, rig.staff);
  assert.deepEqual((await queued(rig, "stock_back")).map((row) => row.to_email).sort(), [people[0].email, people[1].email]);
  await rig.sweep();
  assert.equal(rig.mail.filter((mail) => /back today/i.test(mail.subject + mail.text)).length, 2);
  await rig.ok("admin.stock.set", { id: "concha", left: 24 }, rig.staff);
  await rig.sweep();
  assert.equal((await queued(rig, "stock_back")).length, 3);
  await rig.ok("admin.stock.set", { id: "concha", left: 0 }, rig.staff);
  await rig.ok("stock.wait", { id: "concha", client: rig.someone(), idem: rig.idem() });
  rig.clock.forward("1d");
  await rig.ok("admin.stock.set", { id: "concha", left: 24 }, rig.staff);
  await rig.sweep();
  assert.equal((await queued(rig, "stock_back")).length, 3, "it was for that day only");
  await rig.check();
});

/* ---------- one order at the counter ---------- */

test("one order with everything about it, and nothing unpaid for the kitchen", async () => {
  const rig = await kitchen();
  const person = rig.someone();
  const made = await paid(rig, { client: person });
  await move(rig, made.id, "making");
  rig.clock.forward("1m");
  await rig.ok("admin.order.time", { id: made.id, minutes: 10 }, rig.staff);
  rig.clock.forward("1m");
  await rig.ok("admin.order.cancel", { id: made.id, reason: "Power is out", expectCents: 485 }, rig.owner);
  const seen = await rig.ok("admin.order.get", { id: made.id }, rig.staff);
  assert.equal(seen.client.name, person.name);
  assert.deepEqual(seen.payments.map((row) => [row.amountCents, row.refundedCents]), [[485, 485]]);
  assert.deepEqual(seen.timeline.map((event) => event.kind).sort(), ["cancelled", "late", "making", "ordered", "paid", "refunded"].sort());
  assert.match(seen.timeline.find((event) => event.kind === "cancelled").text, /Cancelled by the shop: Power is out/);
  assert.equal(seen.timeline.find((event) => event.kind === "late").by, "Sam");
  assert.doesNotMatch(JSON.stringify(seen), /token_hash|ip_hash|idem|link_v/);
  const open = await begin(rig);
  const id = (await rowOf(rig, open.token)).id;
  await rig.refused("admin.order.get", { id }, "not_found", rig.staff);
  assert.equal((await rig.ok("admin.order.get", { id }, rig.owner)).order.status, "pending");
  await rig.refused("admin.order.get", { id: "od_nothing" }, "not_found", rig.staff);
  await rig.check();
});

test("later than promised: the new time, one message, and no minutes added twice", async () => {
  const rig = await kitchen();
  const made = await paid(rig);
  const from = rig.at("2027-01-05 12:50");
  let moved = await rig.ok("admin.order.time", { id: made.id, minutes: 10, from }, rig.staff);
  assert.equal(moved.order.pickupAt, from + 10 * MINUTE);
  const twice = await rig.refused("admin.order.time", { id: made.id, minutes: 10, from }, "conflict", rig.staff);
  assert.equal(twice.pickupAt, from + 10 * MINUTE);
  moved = await rig.ok("admin.order.time", { id: made.id, minutes: 5 }, rig.staff);
  assert.equal(moved.order.pickupAt, from + 15 * MINUTE);
  assert.equal((await queued(rig, "order_late")).length, 1);
  assert.equal((await rig.ok("order.get", { token: made.token })).line.readyAt, from + 15 * MINUTE);
  rig.clock.set("2027-01-05 13:20");
  await rig.sweep();
  assert.equal(rig.mail.filter((mail) => /longer/i.test(mail.subject)).length, 1);
  moved = await rig.ok("admin.order.time", { id: made.id, minutes: 5 }, rig.staff);
  assert.equal(moved.order.pickupAt, rig.at("2027-01-05 13:25"), "the promise has passed, so from now");
  await move(rig, made.id, "making");
  await move(rig, made.id, "ready");
  await rig.refused("admin.order.time", { id: made.id, minutes: 5 }, "conflict", rig.staff);
  await rig.check();
});

test("a number for someone at the counter comes from the same row", async () => {
  const rig = await kitchen();
  await paid(rig);
  const got = await rig.ok("admin.order.number", {}, rig.staff);
  assert.deepEqual([got.number, got.day], [42, "2027-01-05"]);
  assert.equal((await rig.ok("queue.get", {})).next, 43);
  await paid(rig);
  assert.deepEqual(numbers((await board(rig)).received), [41, 43]);
  await rig.check();
});

test("the amount the person saw: when it is not right any more, nothing happens", async () => {
  const rig = await kitchen();
  const made = await rig.ok("admin.order.new", want(rig, { pay: "none" }), rig.staff);
  const wrong = await rig.refused("admin.order.status", { id: made.order.id, status: "received", pay: "cash", expectCents: 400 }, "conflict", rig.staff);
  assert.equal(wrong.cents, 485);
  await move(rig, made.order.id, "received", { pay: "cash", expectCents: 485 });
  assert.equal((await rig.refused("admin.order.cancel", { id: made.order.id, expectCents: 100 }, "conflict", rig.owner)).cents, 485);
  assert.equal(await taken(rig), 485);
  await rig.check();
});

test("staff may pick any five minutes, and sell what is not sold online", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.items.push({ id: "tray", name: "Party tray", group: "Trays", priceCents: 9000, sell: false }); } });
  await rig.refused("order.start", want(rig, { lines: [{ id: "tray", qty: 1 }] }), "bad_request");
  const at = rig.at("2027-01-05 18:05");
  const made = await rig.ok("admin.order.new", want(rig, { pay: "none", pickup: at, lines: [{ id: "tray", qty: 1 }] }), rig.staff);
  assert.equal(made.order.pickupAt, at);
  await rig.refused("admin.order.new", want(rig, { pay: "none", pickup: at + MINUTE }), "bad_request", rig.staff);
  await rig.ok("admin.order.new", want(rig, { pay: "none", pickup: rig.at("2027-01-05 21:55") }), rig.staff);
  for (let i = 0; i < 2; i += 1) await rig.ok("admin.order.new", want(rig, { pay: "none", pickup: at }), rig.staff);
  await rig.refused("admin.order.new", want(rig, { pay: "none", pickup: at }), "slot_taken", rig.staff);
  await rig.check();
});

/* ---------- who may see and do what ---------- */

test("public answers carry no private field", async () => {
  const rig = await kitchen();
  const person = rig.someone();
  const made = await begin(rig, { client: person, note: "gate code is by the door" });
  await rig.pay(made.payment);
  const seen = await rig.ok("order.get", { token: made.token });
  const done = await rig.ok("order.cancel", { token: made.token });
  for (const view of [made.order, seen.order, done.order]) {
    assert.doesNotMatch(Object.keys(view).join(" "), FORBIDDEN);
    assert.ok(!JSON.stringify(view).includes(person.phone), "the phone is masked");
    assert.ok(!JSON.stringify(view).includes(person.email), "the email is masked");
  }
  const catalog = JSON.stringify(await rig.ok("catalog.get", {}));
  assert.doesNotMatch(catalog, /WELCOME|desk@example\.com.*alerts|"demoPin"|"stock":6|"rolls":\{/);
});

test("who may call what", async () => {
  const rig = await kitchen();
  const mine = ["admin.orders", "admin.order.new", "admin.order.status", "admin.order.cancel", "admin.stock", "admin.stock.set", "admin.queue", "admin.queue.add", "admin.queue.step", "admin.queue.remove", "admin.queue.pause", "admin.order.get", "admin.order.time", "admin.order.number"];
  for (const name of mine) {
    const result = await rig.call(name, {});
    assert.equal(result.ok, false, name);
    assert.ok(["sign_in", "not_allowed"].includes(result.error.code), name + ": " + result.error.code);
  }
  const list = Ops.list();
  for (const name of ["catalog.get", "queue.get", "order.start", "order.times", "stock.wait", "order.get", "order.cancel"]) assert.equal(list.find((op) => op.name === name).who, "public");
  assert.equal(list.find((op) => op.name === "admin.order.cancel").who, "owner");
});
