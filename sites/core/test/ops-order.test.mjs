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
  assert.deepEqual(catalog.line, { serving: null, next: 41, ahead: 0, readyAt: rig.at("2027-01-05 12:50"), paused: false, reason: null, until: null });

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

test("a pause says why and until when: on the page, in the line, and in the refusal", async () => {
  for (const rig of [await kitchen(), await startRig(Object.assign(carcare(), { order: null }), { at: NOON })]) {
    const until = rig.clock.now() + 2 * 60 * MINUTE;
    const told = async () => {
      const line = await rig.ok("queue.get", {}), catalog = await rig.ok("catalog.get", {});
      assert.deepEqual([catalog.line.paused, catalog.line.reason, catalog.line.until], [line.paused, line.reason, line.until], "both say the same");
      return [line.paused, line.reason, line.until];
    };
    assert.deepEqual(await told(), [false, null, null]);
    await rig.ok("admin.queue.pause", { on: true, reason: "The oven is down.\nWe are  on it", minutes: 120 }, rig.staff);
    assert.deepEqual(await told(), [true, "The oven is down. We are on it", until], "one line, whatever was typed");
    if (rig.config.order) {
      for (const [op, args] of [["order.start", want(rig)], ["order.times", { lines: [taco()] }]]) {
        const refused = await rig.refused(op, args, "paused");
        assert.deepEqual([refused.reason, refused.until], ["The oven is down. We are on it", until], op);
      }
    }
    rig.clock.forward("2h");
    assert.deepEqual(await told(), [false, null, null], "over, also before the sweep");

    await rig.ok("admin.queue.pause", { on: true }, rig.staff);
    assert.deepEqual(await told(), [true, null, null], "nothing was said, so nothing is made up");
    if (rig.config.order) {
      const refused = await rig.refused("order.times", { lines: [taco()] }, "paused");
      assert.deepEqual([refused.reason, refused.until], [null, null]);
    }
    // The person who types it sees what everyone sees: cut to 140, and no letter in two.
    const long = await rig.ok("admin.queue.pause", { on: true, reason: "\u{1F525}".repeat(70) + "x".repeat(60) }, rig.staff);
    assert.equal(long.reason, "\u{1F525}".repeat(70) + "x".repeat(60), "200 as they are counted on the way in, 130 to a reader");
    const longer = await rig.ok("admin.queue.pause", { on: true, reason: "The grill is cold. " + "a".repeat(180) }, rig.staff);
    assert.equal(longer.reason.length, 140);
    assert.ok(longer.reason.endsWith("a\u2026"));
    assert.equal((await told())[1], longer.reason);
    // A row from before this rule is cut when it is read.
    const row = await lineRow(rig);
    await rig.store.update("shops", rig.ctx().shopId, { live_queue: Object.assign({}, row, { reason: "b".repeat(200) }) });
    assert.equal((await told())[1].length, 140);
    // A busy hour is not a pause: its end is the shop's own business.
    await rig.ok("admin.queue.pause", { on: false, addMinutes: 20, minutes: 60 }, rig.staff);
    assert.deepEqual(await told(), [false, null, null]);
    await rig.check();
  }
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

test("cancelling what can not be: picked up, long over, somebody else's", async () => {
  const rig = await kitchen();
  const made = await begin(rig);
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

/* ---------- going back from the payment step ---------- */

const intentOf = async (rig, payment) => rig.gateway.get((await rig.store.get("payments", payment.id)).intent_id);

test("given up before it was paid: stock, code and gift money are free in the same moment, and nothing says cancelled", async () => {
  const rig = await kitchen();
  const card = await giftCard(rig, 1000);
  const client = rig.someone();
  const args = want(rig, { lines: [torta(6)], giftCode: card.code, code: "WELCOME", client });
  const made = await rig.ok("order.start", args);
  assert.deepEqual([await left(rig, "rolls"), await card.balance()], [0, 0]);
  const gone = await rig.ok("order.cancel", { token: made.token });
  assert.deepEqual([gone.order.status, gone.refundedCents, gone.message], ["expired", 0, "Nothing was charged, and nothing is kept for you any more."]);
  assert.deepEqual([await left(rig, "rolls"), await card.balance(), (await rig.rows("code_uses")).length], [6, 1000, 0]);
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled");
  assert.equal((await intentOf(rig, made.payment)).status, "canceled", "nobody can pay it any more");
  const row = await rowOf(rig, made.token);
  assert.deepEqual([row.cancelled_at, row.cancel_reason, row.ip_hash, row.number], [null, null, null, null]);
  assert.deepEqual([(await rig.rows("refunds")).length, (await rig.rows("audit", { action: "order.cancelled" })).length], [0, 0]);
  // Pressed twice it is the same answer, and the first request sent again starts nothing.
  assert.deepEqual(await rig.ok("order.cancel", { token: made.token, unpaid: true }), gone);
  await rig.refused("order.start", args, "expired");
  assert.deepEqual([await left(rig, "rolls"), await card.balance()], [6, 1000], "nothing comes back twice");

  // The same person at once: the same things, the same code, the same card.
  const second = await paid(rig, { lines: [torta(6)], giftCode: card.code, code: "WELCOME", client });
  assert.equal((await rowOf(rig, second.token)).status, "received");
  await rig.sweep();
  assert.equal((await rig.rows("messages")).filter((message) => message.order_id === row.id).length, 0, "no word about the first");
  const mine = await rig.ok("account.me", {}, await rig.asClient(client.email));
  assert.ok(!JSON.stringify(mine).includes(row.id), "and it is not in the account");
  assert.equal(((await board(rig)).cancelled || []).length, 0);
  await rig.check();
});

test("going back and forth does not use up the tries of a customer", async () => {
  const rig = await kitchen();
  const client = rig.someone();
  for (let n = 0; n < 9; n += 1) {
    const made = await begin(rig, { client });
    const both = await Promise.all([1, 2].map(() => rig.ok("order.cancel", { token: made.token })));
    assert.deepEqual(both.map((one) => one.order.status), ["expired", "expired"]);
  }
  await paid(rig, { client });
  await rig.check();
});

test("given up after the money had arrived: the order stands, and the answer says so", async () => {
  const rig = await kitchen();
  const made = await begin(rig, { lines: [torta(2)] });
  await rig.gateway.finish((await rig.store.get("payments", made.payment.id)).intent_id, "ok"); // paid in another tab: nobody has told us yet
  const stands = await rig.ok("order.cancel", { token: made.token });
  assert.deepEqual([stands.order.status, stands.order.number, stands.refundedCents, stands.order.paid], ["received", 41, 0, made.quote.totalCents]);
  assert.match(stands.message, /^Your payment went through before this was given up, so your order stands\./);
  assert.equal(await left(rig, "rolls"), 4);
  assert.equal((await queued(rig, "order_received")).length, 1, "with its confirmation, like any other");
  // The payment step's own button never cancels what is paid.
  assert.deepEqual(await rig.ok("order.cancel", { token: made.token, unpaid: true }), stands);
  // Without it, it is a real cancellation, with the money back.
  const back = await rig.ok("order.cancel", { token: made.token });
  assert.deepEqual([back.order.status, back.refundedCents, back.message], ["cancelled", made.quote.totalCents, null]);
  assert.deepEqual(await rig.ok("order.cancel", { token: made.token, unpaid: true }), back, "and the payment step learns that it is over");
  await rig.check();
});

test("giving up an order while the bank is thinking, and while the payment service does not answer", async () => {
  const rig = await kitchen();
  const made = await begin(rig, { lines: [torta(2)] });
  await rig.store.update("payments", made.payment.id, { status: "processing" });
  const { get, cancel } = rig.gateway;
  rig.gateway.get = async (id) => Object.assign({}, await get(id), { status: "processing" });
  const waits = await rig.ok("order.cancel", { token: made.token });
  assert.equal(waits.order.status, "pending");
  assert.match(waits.message, /bank/);
  assert.equal(await left(rig, "rolls"), 4, "it is kept until the bank answers");
  rig.gateway.get = get;
  await rig.store.update("payments", made.payment.id, { status: "open" });

  const down = async () => { throw Object.assign(new Error("no answer"), { code: "gateway", status: 0 }); };
  Object.assign(rig.gateway, { get: down, cancel: down });
  assert.equal((await rig.ok("order.cancel", { token: made.token })).order.status, "expired");
  assert.equal(await left(rig, "rolls"), 6);
  Object.assign(rig.gateway, { get, cancel });
  rig.clock.forward("2h");
  await rig.sweep();
  assert.equal((await rig.store.get("payments", made.payment.id)).status, "canceled", "closed when it answers again");
  await rig.check();
});

test("an order given up and paid at the same moment: one of the two, never both", async () => {
  for (let n = 0; n < 6; n += 1) {
    const rig = await kitchen();
    const made = await begin(rig, { lines: [torta(2)] });
    const intent = (await rig.store.get("payments", made.payment.id)).intent_id;
    const [gone] = await Promise.all([
      rig.call("order.cancel", { token: made.token, unpaid: true }),
      rig.gateway.finish(intent, "ok").then(() => rig.call("pay.settle", { paymentId: made.payment.id, token: made.payment.token }), () => null)
    ]);
    assert.equal(gone.ok, true, JSON.stringify(gone));
    await rig.sweep();
    const order = await rowOf(rig, made.token);
    const payment = await rig.store.get("payments", made.payment.id);
    const end = order.status + "|" + payment.status;
    assert.ok(["received|succeeded", "expired|canceled"].includes(end), end);
    assert.equal(payment.refunded_cents, 0);
    assert.equal(await left(rig, "rolls"), order.status === "received" ? 4 : 6);
    await rig.check();
  }
});

test("giving up touches nobody else's order, and one whose minutes ran out is answered the same way", async () => {
  const rig = await kitchen();
  const other = await begin(rig, { lines: [torta(2)] });
  const mine = await begin(rig, { lines: [torta(1)] });
  await rig.ok("order.cancel", { token: mine.token });
  assert.equal((await rowOf(rig, other.token)).status, "pending");
  assert.equal((await rig.store.get("payments", other.payment.id)).status, "open");
  assert.equal(await left(rig, "rolls"), 4);
  await rig.refused("order.cancel", { token: mine.token.slice(0, 40) + "xyz" }, "not_found");
  rig.clock.forward("30m");
  await rig.sweep();
  const gone = await rig.ok("order.cancel", { token: other.token, unpaid: true });
  assert.deepEqual([gone.order.status, gone.refundedCents], ["expired", 0]);
  await rig.check();
});

test("paid too late and sent back: giving up does not say that nothing was charged", async () => {
  const rig = await kitchen();
  const made = await begin(rig, { lines: [torta(6)] });
  rig.clock.forward("20m");
  await rig.ok("order.cancel", { token: made.token, unpaid: true });
  await rig.ok("admin.stock.set", { id: "rolls", left: 0 }, rig.staff);
  // The payment went through at the bank all the same.
  const row = await rig.store.get("payments", made.payment.id);
  await rig.store.update("payments", row.id, { status: "succeeded", captured_cents: row.amount_cents, refunded_cents: row.amount_cents });
  assert.equal((await rig.ok("order.cancel", { token: made.token, unpaid: true })).message, "This order was not kept. What you paid goes back to you.");
});

test("the amount the page showed: when it is another one now, nothing happens and the new price is there", async () => {
  const rig = await kitchen({ at: "2027-01-05 11:58" }); // the early price ends at 12:00
  const args = want(rig, { lines: [torta(2)] });
  const seen = await rig.ok("quote.get", { kind: "order", lines: args.lines });
  rig.clock.forward("5m");
  const refused = await rig.refused("order.start", Object.assign({ expectCents: seen.dueNowCents }, args), "conflict");
  assert.ok(refused.cents > seen.dueNowCents);
  assert.deepEqual([refused.field, refused.quote.dueNowCents, refused.quote.totalCents], ["expectCents", refused.cents, refused.cents]);
  assert.deepEqual([(await rig.rows("orders")).length, (await rig.rows("payments")).length, await left(rig, "rolls")], [0, 0, 6]);
  const made = await rig.ok("order.start", Object.assign({}, args, { expectCents: refused.cents }));
  assert.equal(made.payment.amountCents, refused.cents);
  // Sent again, it is the same order, whatever the price is by then.
  assert.equal((await rig.ok("order.start", Object.assign({}, args, { expectCents: refused.cents }))).token, made.token);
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

/* What is still owed for an order, everywhere it is said: the customer's page, the order and the board in the console,
   what today asks for, and the rule itself. All of them have to agree. */
async function owedFor(rig, made) {
  const row = await rig.store.get("orders", made.id);
  const payments = await rig.rows("payments", { order_id: made.id });
  const due = globalThis.CoreEngine.due(row, payments).dueCents;
  const own = (list) => list.find((one) => one.id === made.id);
  const now = await board(rig);
  const today = await rig.ok("admin.today", {}, rig.owner);
  assert.deepEqual({
    page: (await rig.ok("order.get", { token: made.token })).order.due,
    order: (await rig.ok("admin.order.get", { id: made.id }, rig.staff)).order.due,
    board: own(now.received.concat(now.making, now.ready, now.done)).due,
    today: own(today.orders).dueCents
  }, { page: due, order: due, board: due, today: due });
  assert.equal(today.alerts.filter((one) => one.kind === "balance_due" && one.orderId === made.id).length, due > 0 && row.status === "picked_up" ? 1 : 0);
  return due;
}

// A torta is $13.00 and $1.01 tax.
const TORTA = 1401;

test("money given back before pickup that is still owed, in part and in full: everybody says so", async () => {
  for (const cents of [500, undefined]) {
    const rig = await kitchen();
    const made = await paid(rig, { lines: [torta()] });
    const back = cents || TORTA;
    for (const step of ["making", "ready"]) await move(rig, made.id, step);
    assert.equal(await owedFor(rig, made), 0);
    await rig.ok("admin.refund", { paymentId: made.payment.id, amountCents: cents, stillOwed: true, idem: rig.idem() }, rig.owner);
    assert.equal(await owedFor(rig, made), back);
    const error = await rig.refused("admin.order.status", { id: made.id, status: "picked_up" }, "conflict", rig.staff);
    assert.equal(error.dueCents, back);
    await move(rig, made.id, "picked_up", { pay: "cash", expectCents: back });
    assert.equal(await owedFor(rig, made), 0);
    await rig.check();
  }
});

test("money given back after pickup is not owed again, unless the owner says so, and everybody says the same", async () => {
  for (const stillOwed of [false, true]) {
    const rig = await kitchen();
    const made = await paid(rig, { lines: [torta()] });
    for (const step of ["making", "ready", "picked_up"]) await move(rig, made.id, step);
    const refund = (amountCents) => rig.ok("admin.refund", { paymentId: made.payment.id, amountCents, stillOwed, idem: rig.idem() }, rig.owner);
    await refund(500);
    assert.equal(await owedFor(rig, made), stillOwed ? 500 : 0, "in part");
    await refund(undefined);
    assert.equal(await owedFor(rig, made), stillOwed ? TORTA : 0, "in full");
    if (stillOwed) {
      await rig.refused("admin.order.status", { id: made.id, status: "picked_up", pay: "cash", expectCents: 500 }, "conflict", rig.staff);
      await move(rig, made.id, "picked_up", { pay: "cash", expectCents: TORTA });
      assert.equal(await owedFor(rig, made), 0, "paid another way");
    }
    await rig.check();
  }
});

test("money given back before pickup when nobody says what it is for: a part was a kindness, all of it is owed again", async () => {
  for (const cents of [500, TORTA]) {
    const rig = await kitchen();
    const made = await paid(rig, { lines: [torta()] });
    for (const step of ["making", "ready"]) await move(rig, made.id, step);
    await Ops.pay.refund(rig.ctx(), made.payment.id, cents, "missing");
    const due = cents === TORTA ? TORTA : 0;
    assert.equal(await owedFor(rig, made), due);
    if (due) await rig.refused("admin.order.status", { id: made.id, status: "picked_up" }, "conflict", rig.staff);
    await move(rig, made.id, "picked_up", due ? { pay: "cash", expectCents: due } : {});
    assert.equal(await owedFor(rig, made), 0);
    await rig.check();
  }
});

test("a part given back before pickup and a part after it", async () => {
  const rig = await kitchen();
  const made = await paid(rig, { lines: [torta()] });
  const refund = (amountCents, stillOwed) => rig.ok("admin.refund", { paymentId: made.payment.id, amountCents, stillOwed, idem: rig.idem() }, rig.owner);
  for (const step of ["making", "ready"]) await move(rig, made.id, step);
  await refund(300, true);
  await move(rig, made.id, "picked_up", { pay: "reader", expectCents: 300 });
  await refund(400);
  assert.equal(await owedFor(rig, made), 0);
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
  assert.deepEqual([line.serving, line.next, line.ahead], [41, 44, 1], "tonight's order does not make a lunch wait");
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

test("order.times while someone is paying: their own order does not stand in front of itself", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.order.perSlot = 1; } });
  const before = await rig.ok("order.times", { lines: [torta(6)] });
  const made = await begin(rig, { lines: [torta(6)] });
  await rig.refused("order.times", { lines: [torta(6)] }, "sold_out");
  assert.ok((await rig.ok("order.times", { lines: [taco()] })).readyAt > before.readyAt, "for everybody else that time is taken");
  assert.deepEqual(await rig.ok("order.times", { lines: [torta(6)], token: made.token }), before);
  const short = await rig.refused("order.times", { lines: [torta(7)], token: made.token }, "sold_out");
  assert.equal(short.items[0].left, null, "how many are left stays the business of the shop");
  assert.equal(await left(rig, "rolls"), 0, "asking changes nothing");
  await rig.refused("order.times", { lines: [taco()], token: made.token.slice(0, 40) + "xyz" }, "not_found");

  // Its minutes are over, but the sweep has not come by yet.
  rig.clock.forward("6m");
  assert.equal((await rig.ok("order.times", { lines: [torta(6)], token: made.token })).ok, true);
  // Paid it stands like any other.
  const next = await kitchen({ shop: (shop) => { shop.order.perSlot = 1; } });
  const done = await paid(next, { lines: [torta(6)] });
  await next.refused("order.times", { lines: [torta(6)], token: done.token }, "sold_out");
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
  const told = rig.mail.filter((mail) => /back today/i.test(mail.subject + mail.text));
  assert.equal(told.length, 2);
  for (const mail of told) assert.match(mail.text, /concha is back today\./i);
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

test("tell me when it is back: an email is enough, a phone where texts are on, a name if they like", async () => {
  const rig = await kitchen({ stock: { concha: 0, rolls: 6 } });
  await rig.ok("stock.wait", { id: "concha", client: { email: "ana@example.com" }, idem: rig.idem() });
  assert.equal((await rig.refused("stock.wait", { id: "concha", client: { phone: "+13105550142" }, idem: rig.idem() }, "bad_request")).field, "client.email");
  assert.equal((await rig.refused("stock.wait", { id: "concha", client: {}, idem: rig.idem() }, "bad_request")).field, "client.email");
  assert.equal((await rig.refused("stock.wait", { id: "concha", idem: rig.idem() }, "bad_request")).field, "client.email");
  const [wait] = await rig.rows("waits");
  assert.deepEqual([wait.contact.name, wait.contact.email], [null, "ana@example.com"]);
  assert.equal((await rig.rows("clients", { email_lc: "ana@example.com" }))[0].name, null);
  await rig.ok("admin.stock.set", { id: "concha", left: 5 }, rig.staff);
  await rig.sweep();
  const [mail] = rig.mail.filter((one) => one.to === "ana@example.com");
  assert.match(mail.text, /concha is back today/i);
  assert.ok(!/null|undefined/i.test(mail.subject + mail.text), mail.text);

  // The client book and what the owner may ask about them do without a name.
  const [client] = await rig.rows("clients", { email_lc: "ana@example.com" });
  assert.equal((await rig.ok("admin.clients", {}, rig.owner)).rows.length, 0, "asking about a pastry makes nobody a customer");
  await rig.ok("admin.client.get", { id: client.id }, rig.owner);
  await rig.ok("admin.client.export", { id: client.id }, rig.owner);
  await rig.ok("admin.client.erase", { id: client.id }, rig.owner);

  // Somebody the shop knows keeps their name.
  const known = rig.someone();
  await paid(rig, { client: known });
  await rig.ok("admin.stock.set", { id: "concha", left: 0 }, rig.staff);
  await rig.ok("stock.wait", { id: "concha", client: { email: known.email }, idem: rig.idem() });
  assert.equal((await rig.rows("clients", { email_lc: known.email.toLowerCase() }))[0].name, known.name);

  const texts = await kitchen({ stock: { concha: 0 }, shop: (shop) => { shop.texts = true; } });
  await texts.ok("stock.wait", { id: "concha", client: { phone: "+13105550142" }, idem: texts.idem() });
  assert.equal((await texts.rows("waits")).length, 1);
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

/* ---------- what the contract added after the first build ---------- */

test("counted after closing it is for tomorrow: whoever asked late hears it when the shop opens", async () => {
  const rig = await kitchen({ at: "2027-01-05 21:30", stock: { concha: 0, menudo: 0 } });
  const early = rig.someone(), late = rig.someone();
  const ask = (id, client) => rig.ok("stock.wait", { id, client, idem: rig.idem() });
  await ask("concha", early);
  rig.clock.set("2027-01-05 22:10");
  await ask("concha", late);
  await ask("menudo", late); // only on weekends
  assert.deepEqual((await rig.rows("waits")).map((row) => row.day).sort(), ["2027-01-05", "2027-01-06", "2027-01-09"]);
  await rig.ok("admin.stock.set", { id: "concha", left: 24 }, rig.staff);
  await rig.ok("admin.stock.set", { id: "menudo", left: 24 }, rig.staff);
  await rig.sweep();
  assert.equal((await queued(rig, "stock_back")).length, 0, "nothing is back today any more");
  rig.clock.set("2027-01-06 00:10");
  await rig.sweep();
  assert.equal(rig.mail.filter((mail) => /back today/i.test(mail.subject)).length, 0, "not in the middle of the night");
  rig.clock.set("2027-01-06 11:01");
  await rig.sweep();
  assert.deepEqual(rig.mail.filter((mail) => /back today/i.test(mail.subject)).map((mail) => mail.to), [late.email]);
  await rig.check();
});

test("the amount the person saw is not owed any more: nothing is taken, but a second press is no mistake", async () => {
  const rig = await kitchen();
  const args = want(rig, { pay: "link" });
  const made = await rig.ok("admin.order.new", args, rig.staff);
  const handle = await rig.ok("pay.link.start", { token: made.link.token });
  await rig.pay(handle.payment);
  // Paid on the phone a moment ago, and the person at the counter has cash in hand.
  const late = await rig.refused("admin.order.status", { id: made.order.id, status: "received", pay: "cash", expectCents: 485 }, "conflict", rig.staff);
  assert.equal(late.cents, 0);
  assert.match(late.message, /already paid/);
  assert.equal(await taken(rig), 485);

  const other = await rig.ok("admin.order.new", want(rig, { pay: "none" }), rig.staff);
  const press = { id: other.order.id, status: "making", pay: "cash", expectCents: 485 };
  await rig.ok("admin.order.status", press, rig.staff);
  assert.equal((await rig.ok("admin.order.status", press, rig.staff)).order.status, "making", "the same press again");
  await rig.refused("admin.order.status", Object.assign({}, press, { pay: "reader" }), "conflict", rig.staff);
  assert.equal(await taken(rig), 970);
  await rig.check();
});

test("a sale at the counter says what it was told: another price, and nothing happens", async () => {
  const rig = await kitchen();
  const wrong = await rig.refused("admin.order.new", want(rig, { pay: "cash", expectCents: 450 }), "conflict", rig.staff);
  assert.equal(wrong.cents, 485);
  assert.equal((await rig.rows("orders")).length, 0);
  await rig.ok("admin.order.new", want(rig, { pay: "cash", expectCents: 485 }), rig.staff);
  assert.equal(await taken(rig), 485);
  await rig.check();
});

test("orders before this one: the page before, the order after and the pickup time all count the same", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.order.perAheadMinutes = 5; shop.order.perSlot = 10; } });
  // Tonight's dinner, and one from last night that nobody closed. Neither makes a lunch wait.
  const ghost = await rig.ok("admin.order.new", want(rig, { pay: "cash" }), rig.staff);
  await rig.store.update("orders", ghost.order.id, { day: "2027-01-04", pickup_at: rig.at("2027-01-04 21:50") });
  await paid(rig, { pickup: rig.at("2027-01-05 19:00") });
  let line = await rig.ok("queue.get", {});
  assert.deepEqual([line.ahead, line.readyAt], [0, rig.at("2027-01-05 12:50")]);
  const first = await paid(rig);
  assert.deepEqual((await rig.ok("order.get", { token: first.token })).line, { ahead: 0, readyAt: rig.at("2027-01-05 12:50") });

  for (const [ahead, at] of [[1, "12:50"], [2, "13:00"], [3, "13:00"]]) {
    line = await rig.ok("queue.get", {});
    const told = await rig.ok("order.times", { lines: [taco()] });
    rig.ip = "203.0.113." + (20 + ahead);
    const next = await paid(rig);
    const seen = (await rig.ok("order.get", { token: next.token })).line;
    assert.deepEqual([line.ahead, line.readyAt, told.readyAt], [ahead, rig.at("2027-01-05 " + at), rig.at("2027-01-05 " + at)]);
    assert.deepEqual(seen, { ahead, readyAt: rig.at("2027-01-05 " + at) }, "number " + ahead);
  }
  await rig.check();
});

/* The number of orders before a new one, asked in the three places that say it: the line before the order, the order's
   own page after it, and the kitchen screen, where it is the orders above this one that are not ready yet. */
test("ahead: the one in the cook's hands counts, a ready one does not, and a full pickup time moves number and promise together", async () => {
  const rig = await kitchen();
  const order = async () => { rig.ip = "203.0.113." + ((await rig.rows("orders")).length + 20); return paid(rig); };
  const onScreen = async (id) => {
    const day = await board(rig), open = day.later.concat(day.received, day.making).sort((a, b) => a.pickupAt - b.pickupAt || a.number - b.number);
    return open.findIndex((one) => one.id === id);
  };
  const same = async (ahead, at) => {
    const line = await rig.ok("queue.get", {});
    assert.deepEqual([line.ahead, line.readyAt], [ahead, rig.at("2027-01-05 " + at)], "before ordering");
    const made = await order();
    assert.deepEqual((await rig.ok("order.get", { token: made.token })).line, { ahead, readyAt: rig.at("2027-01-05 " + at) }, "after ordering");
    assert.equal(await onScreen(made.id), ahead, "on the kitchen screen");
    return made;
  };
  const one = await same(0, "12:50");
  await move(rig, one.id, "making");
  await same(1, "12:50"); // the one being made is before a new one
  const far = await paid(rig, { pickup: rig.at("2027-01-05 13:00") });
  await same(2, "12:50"); // the one for 13:00 is made after it
  // Three orders a pickup time: 12:50 is full, so a new one is promised for 13:00. The order that already stands
  // there is made first, and counts.
  const last = await same(4, "13:00");
  await move(rig, one.id, "ready");
  assert.equal((await rig.ok("order.get", { token: last.token })).line.ahead, 3, "a ready one is waited for by nobody");
  assert.equal((await rig.ok("queue.get", {})).ahead, 4, "numbers 42 to 45: the pickup time of the ready one stays taken, so a new one is still promised for 13:00");
  assert.equal(await onScreen(far.id), 2);
  await rig.check();
});

test("a counter with an order line and lanes gives both answers", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.queue = { lanes: [{ id: "walk", name: "Walk in" }], perItemMinutes: 4 }; } });
  const first = await paid(rig);
  await move(rig, first.id, "making");
  await rig.ok("admin.queue.add", { lane: "walk", itemId: "concha", label: "Red hat" }, rig.staff);
  const line = await rig.ok("queue.get", {});
  assert.deepEqual([line.serving, line.next, line.ahead, line.readyAt], [41, 42, 1, rig.at("2027-01-05 12:50")]);
  assert.deepEqual(line.lanes, [{ id: "walk", name: "Walk in", cars: 1, waitMinutes: 4 }]);
  assert.deepEqual((await rig.ok("catalog.get", {})).line.lanes, line.lanes);
  await rig.ok("admin.queue.pause", { on: true, reason: "Back soon" }, rig.staff);
  const paused = await rig.ok("queue.get", {});
  assert.deepEqual([paused.paused, paused.reason, paused.readyAt, paused.lanes.length], [true, "Back soon", null, 1]);
  const only = await startRig(Object.assign(carcare(), { order: null }), { at: NOON });
  assert.deepEqual(Object.keys(await only.ok("queue.get", {})).sort(), ["lanes", "ok", "paused", "reason", "until"], "a wash without online orders has no numbers to give");
  await rig.check();
});

test("messages that are not true any more are not sent", async () => {
  const rig = await kitchen();
  const made = await paid(rig);
  await move(rig, made.id, "making");
  await rig.ok("admin.order.time", { id: made.id, minutes: 10 }, rig.staff);
  await move(rig, made.id, "ready");
  assert.equal((await queued(rig, "order_late")).length, 0, "it is ready after all");
  await move(rig, made.id, "picked_up");
  assert.equal((await queued(rig, "order_ready")).length, 0, "they have it in their hands");

  const other = await paid(rig);
  await rig.ok("admin.order.time", { id: other.id, minutes: 10 }, rig.staff);
  await rig.ok("admin.order.cancel", { id: other.id }, rig.owner);
  assert.equal((await queued(rig, "order_late")).length, 0);
  assert.equal((await queued(rig, "order_cancelled")).length, 1);
  await rig.check();
});

test("a shop without online orders still sells across the counter", async () => {
  const shop = (one) => { one.order = null; one.items.push({ id: "wax", name: "Beard wax", group: "Shelf", priceCents: 1800, sell: false }); };
  const rig = await kitchen({ shop, stock: { wax: 2 } });
  await rig.refused("order.start", want(rig, { lines: [{ id: "wax", qty: 1 }] }), "not_ready");
  const sale = await rig.ok("admin.order.new", { lines: [{ id: "wax", qty: 2 }], client: { name: "Kim" }, pay: "cash", idem: rig.idem() }, rig.staff);
  assert.deepEqual([sale.order.status, sale.order.number, sale.order.due, sale.order.pickupAt], ["received", 1, 0, rig.clock.now()]);
  assert.equal(await left(rig, "wax"), 0);
  assert.deepEqual(numbers((await board(rig)).received), [1]);
  await rig.refused("admin.order.new", { lines: [{ id: "wax", qty: 1 }], client: { name: "Kim" }, pay: "cash", idem: rig.idem() }, "sold_out", rig.staff);
  await rig.ok("admin.order.cancel", { id: sale.order.id }, rig.owner);
  assert.equal(await left(rig, "wax"), 2);
  assert.equal(await taken(rig), 0);
  await rig.check();
});

test("staff sell what is not sold online, a customer can not, signed in or not", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.items.push({ id: "mole", name: "Mole by the jar", group: "Shelf", priceCents: 1500, sell: false }); }, stock: { mole: 1 } });
  const lines = [{ id: "mole", qty: 1 }];
  const person = rig.someone();
  await paid(rig, { client: person });
  const me = await rig.asClient(person.email);
  for (const who of [undefined, me, rig.staff, rig.owner]) {
    await rig.refused("order.start", want(rig, { lines }), "bad_request", who);
    await rig.refused("order.times", { lines }, "bad_request", who);
  }
  await rig.refused("stock.wait", { id: "mole", client: person, idem: rig.idem() }, "not_found");
  const sale = await rig.ok("admin.order.new", want(rig, { lines, pay: "reader" }), rig.staff);
  assert.equal(sale.quote.totalCents, 1616);
  assert.equal(await left(rig, "mole"), 0);
  await rig.check();
});

/* ---------- stations ---------- */

const FOR_STATIONS = ["admin.orders", "admin.order.new", "admin.order.get", "admin.order.status", "admin.order.time", "admin.order.number", "admin.stock", "admin.stock.set",
  "admin.queue", "admin.queue.add", "admin.queue.step", "admin.queue.remove", "admin.queue.pause"];

/* The kitchen screen, signed in by the owner the way it is in the shop. */
async function station(rig) {
  const opened = await rig.ok("admin.station.open", { name: "Kitchen" }, rig.owner);
  const auth = await Ops.whoIs(rig.ctx(), opened.session.token);
  assert.equal(auth.staff.role, "station");
  return auth;
}

test("a station works the orders, the stock and the line, and nothing else", async () => {
  const rig = await kitchen({ shop: (shop) => { shop.queue = { lanes: [{ id: "door", name: "Door" }], perItemMinutes: 5 }; } });
  const screen = await station(rig);
  const made = await rig.ok("admin.order.new", want(rig, { pay: "cash", client: { name: "Kim" } }), screen);
  await rig.ok("admin.orders", {}, screen);
  await rig.ok("admin.order.get", { id: made.order.id }, screen);
  await rig.ok("admin.order.time", { id: made.order.id, minutes: 5 }, screen);
  await rig.ok("admin.order.status", { id: made.order.id, status: "making" }, screen);
  await rig.ok("admin.order.number", {}, screen);
  await rig.ok("admin.stock", {}, screen);
  await rig.ok("admin.stock.set", { id: "concha", left: 3 }, screen);
  const added = await rig.ok("admin.queue.add", { label: "Blue Civic" }, screen);
  await rig.ok("admin.queue.step", { id: added.entry.id, status: "working" }, screen);
  await rig.ok("admin.queue.remove", { id: added.entry.id }, screen);
  await rig.ok("admin.queue.pause", { on: true, minutes: 5 }, screen);
  await rig.ok("admin.queue", {}, screen);

  await rig.refused("admin.order.cancel", { id: made.order.id }, "not_allowed", screen);
  await rig.refused("admin.order.cancel", { id: made.order.id }, "not_allowed", rig.staff);
  const elsewhere = ["admin.voucher.look", "admin.voucher.redeem", "admin.voucher.raincheck", "staff.me", "staff.out"];
  for (const op of Ops.list()) {
    const isOpen = FOR_STATIONS.includes(op.name) || elsewhere.includes(op.name);
    if (!isOpen) assert.equal(op.station, false, op.name);
    if (isOpen || op.who === "public") continue;
    const result = await rig.call(op.name, {}, screen);
    assert.equal(result.ok, false, op.name);
    assert.ok(["not_allowed", "sign_in"].includes(result.error.code), op.name + ": " + result.error.code);
  }
  for (const name of FOR_STATIONS) assert.equal(Ops.list().find((op) => op.name === name).station, true, name);
  await rig.check();
});

test("a station sees who an order is for and how to reach them, and nothing more of the person", async () => {
  const rig = await kitchen();
  const screen = await station(rig);
  const person = rig.someone();
  const made = await paid(rig, { client: person, note: "I park in front" });
  const client = (await rig.rows("clients", { email_lc: person.email }))[0];
  await rig.store.update("clients", client.id, { summary: "SECRET summary", tags: ["SECRET tag"], address: { line1: "9 SECRET Lane" }, prefs: { "SECRET-pref": true } });

  const views = [(await board(rig)).received[0]].concat((await rig.ok("admin.orders", {}, screen)).received);
  const seen = await rig.ok("admin.order.get", { id: made.id }, screen);
  views.push(seen.order, (await rig.ok("admin.order.time", { id: made.id, minutes: 5 }, screen)).order, (await rig.ok("admin.order.status", { id: made.id, status: "making" }, screen)).order);
  const [forStaff, ...forStation] = views;
  assert.ok(forStaff.clientId && forStaff.receipts.length, "a person on the staff goes on to the client book");
  for (const view of forStation) {
    assert.deepEqual([view.name, view.contact.email, view.contact.phone, view.note], [person.name, person.email, person.phone, "I park in front"]);
    assert.equal(view.due, 0);
    assert.ok(!("clientId" in view) && !("receipts" in view));
  }
  assert.equal(seen.client, null);
  assert.deepEqual(seen.payments.map((row) => [row.status, row.amountCents]), [["succeeded", 485]]);
  assert.ok(seen.timeline.length >= 2);
  assert.doesNotMatch(JSON.stringify(seen), /SECRET|last4|clientId|cl_/);

  // The next day the order is history, and a tablet on the counter is no address book.
  await move(rig, made.id, "ready");
  await move(rig, made.id, "picked_up");
  const open = await paid(rig);
  rig.clock.forward("1d");
  const past = await rig.ok("admin.orders", { date: "2027-01-05" }, screen);
  assert.deepEqual([past.done[0].name, past.done[0].contact], [person.name, { name: person.name, firstName: "Pat", email: null, phone: null }]);
  assert.ok((await rig.ok("admin.order.get", { id: open.id }, screen)).order.contact.phone, "one that is still here can still be called about");
  assert.ok((await board(rig, "2027-01-05")).done[0].contact.email, "the staff can still look it up");
  await rig.check();
});

test("staff and stations taking the same order twice get one, and the pay link again", async () => {
  const rig = await kitchen();
  const screen = await station(rig);
  const args = want(rig, { pay: "link" });
  const one = await rig.ok("admin.order.new", args, screen);
  const two = await rig.ok("admin.order.new", args, screen);
  assert.equal(two.link.token, one.link.token);
  assert.equal(two.order.number, one.order.number);
  assert.ok(!("clientId" in one.order) && !("clientId" in two.order));
  assert.equal((await rig.rows("orders")).length, 1);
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

/* ---------- only the line waits ---------- */

test("paused and closed: codes, packs, plans and gift cards stay on sale, and only the line and the kitchen wait", async () => {
  const shop = carcare();
  Object.assign(shop.links, { gift: "gift.html" });
  shop.gift = { amountsCents: [5000], minCents: 1000, maxCents: 50000, services: [], designs: [], expiresDays: null };
  shop.packs = [{ id: "five-washes", name: "Five washes", priceCents: 12000, serviceId: "inside", count: 5, expiresDays: 180 }];
  shop.order = { leadMinutes: 0, slotMinutes: 10, perSlot: 5, baseMinutes: 5, perItemMinutes: 0, aheadDays: 0 };
  const rig = await startRig(shop, { at: "2027-01-05 10:00" });
  const member = rig.someone();
  const wash = [{ id: "wash-best", qty: 1 }];

  const buyEverything = async () => {
    rig.clock.forward("20m"); // so that the limit on starts is not what is tested here
    const bought = [
      await rig.ok("code.start", { lines: wash, client: rig.someone(), idem: rig.idem() }),
      await rig.ok("pack.start", { packId: "five-washes", client: member, postal: "90501", idem: rig.idem() }),
      await rig.ok("gift.start", { amountCents: 5000, from: rig.someone(), idem: rig.idem() })
    ];
    for (const one of bought) {
      assert.equal((await rig.pay(one.payment)).status, "succeeded");
      assert.equal((await rig.ok("purchase.get", { token: one.token })).purchase.status, "paid");
    }
    return bought;
  };

  await buyEverything(); // open, nothing paused: the member is in the client book now
  await rig.ok("admin.queue.pause", { on: true, reason: "Pump repair", minutes: 240 }, rig.staff);
  assert.equal((await rig.ok("catalog.get", {})).line.paused, true);
  await rig.refused("order.start", want(rig, { lines: wash }), "paused");
  await rig.refused("order.times", { lines: wash }, "paused");
  const [code] = await buyEverything();
  const me = await rig.asClient(member.email);
  const plan = await rig.ok("plan.start", { planId: "club", idem: rig.idem() }, me);
  assert.equal((await rig.pay(plan.payment)).status, "succeeded");
  const pass = await rig.ok("admin.purchase.new", { packId: "five-washes", client: rig.someone(), pay: "cash", idem: rig.idem() }, rig.staff);
  assert.equal(pass.purchase.status, "paid");

  // Bought during the pause, it is a place in the line as soon as someone at the counter takes it.
  const shown = (await rig.ok("purchase.get", { token: code.token })).vouchers[0].shown;
  await rig.ok("admin.voucher.redeem", { code: shown, lane: "paid", idem: rig.idem() }, rig.staff);
  assert.equal((await rig.ok("queue.get", {})).lanes[0].cars, 1);

  rig.clock.set("2027-01-05 23:00"); // closed, and the pause is over
  assert.equal((await rig.ok("queue.get", {})).paused, false);
  await rig.refused("order.start", want(rig, { lines: wash }), "closed");
  await buyEverything();
  rig.clock.set("2027-01-10 12:00"); // Sunday, closed all day
  await buyEverything();
  await rig.check();
});

/* ---------- four whole days ---------- */

const show = (cents) => "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: cents % 100 ? 2 : 0 });
const mailTo = (rig, person) => rig.mail.filter((mail) => mail.to === person.email).map((mail) => mail.subject);

test("a day at the car wash: two lanes, codes bought at home and taken at the gate", async () => {
  const shop = carcare();
  shop.items.push({ id: "towel", name: "Drying towel", group: "Extras", priceCents: 1200, sell: false });
  const rig = await startRig(shop, { at: "2027-01-05 07:15" });
  await rig.store.insert("stock", { id: "towel", left: 3 });
  const gate = await station(rig);
  const lanes = async () => (await rig.ok("queue.get", {})).lanes.map((lane) => [lane.id, lane.cars, lane.waitMinutes]);
  const redeem = (code, more, who) => rig.call("admin.voucher.redeem", Object.assign({ code, lane: "paid", idem: rig.idem() }, more), who || gate);

  // 7:15, before opening: two washes for later today, bought from the sofa.
  const ana = rig.someone();
  const washes = await rig.ok("code.start", { lines: [{ id: "wash-best", qty: 2 }], client: ana, idem: rig.idem() });
  assert.equal(washes.payment.amountCents, 5600);
  await rig.pay(washes.payment);
  await rig.sweep();
  const mine = () => rig.ok("purchase.get", { token: washes.token });
  const codes = (await mine()).vouchers;
  assert.equal(codes.reduce((sum, one) => sum + one.usesLeft, 0), 2);
  assert.equal(mailTo(rig, ana).length, 1);
  assert.deepEqual(await lanes(), [["paid", 0, 0], ["walk", 0, 0]]);

  // 9:00: two drive up. 9:05: Ana scans her code and is first in the other lane.
  rig.clock.set("2027-01-05 09:00");
  const first = (await rig.ok("admin.queue.add", { lane: "walk", itemId: "wash-basic", label: "Red Civic" }, gate)).entry;
  await rig.ok("admin.queue.add", { lane: "walk", itemId: "wash-best", label: "White van" }, gate);
  rig.clock.set("2027-01-05 09:05");
  const one = await redeem(codes[0].shown);
  assert.equal(one.ok, true, JSON.stringify(one.error));
  assert.deepEqual([one.entry.lane, one.entry.itemId, one.entry.status], ["paid", "wash-best", "in_line"]);
  assert.deepEqual(await lanes(), [["paid", 1, 6], ["walk", 2, 12]]);
  assert.deepEqual((await mine()).vouchers[0].place, { status: "in_line", lane: "paid", ahead: 0, waitMinutes: 0 });
  assert.equal((await redeem(codes[0].shown)).error.code, "conflict", "the scanner beeps twice: one wash");
  assert.equal((await lanes())[0][1], 1);

  // Her friend follows with the second one.
  rig.clock.set("2027-01-05 09:08");
  const second = codes[1] ? codes[1].shown : codes[0].shown;
  assert.equal((await redeem(second)).ok, true);
  assert.deepEqual(await lanes(), [["paid", 2, 12], ["walk", 2, 12]]);
  const line = await rig.ok("admin.queue", {}, gate);
  assert.deepEqual(line.entries.filter((entry) => entry.lane === "paid").map((entry) => entry.ahead), [0, 1]);
  assert.equal(line.entries.find((entry) => entry.id === first.id).itemName, "Basic wash");
  rig.clock.forward("5m");
  assert.equal((await redeem(second)).ok, false, "both are used");
  assert.equal((await redeem("TST-AAAA-BBBB-CCCC-DDDD")).ok, false);
  assert.ok(!JSON.stringify(await rig.ok("queue.get", {})).includes("Civic"), "the public sees counts, not cars");

  // The cars move through. A towel is sold across the counter with the reader.
  const step = (id, status) => rig.ok("admin.queue.step", { id, status }, gate);
  await step(first.id, "working");
  assert.deepEqual((await lanes())[1], ["walk", 2, 12], "a car being washed still takes its time");
  await step(first.id, "ready");
  await step(one.entry.id, "working");
  await step(one.entry.id, "ready");
  assert.deepEqual(await lanes(), [["paid", 1, 6], ["walk", 1, 6]]);
  const towel = await rig.ok("admin.order.new", { lines: [{ id: "towel", qty: 2 }], client: { name: "Red Civic" }, pay: "reader", idem: rig.idem() }, gate);
  assert.deepEqual([towel.order.number, towel.order.paid, towel.order.due, await left(rig, "towel")], [1, 2400, 0, 1]);

  // 11:30, the pump stops for half an hour. The line waits, the site keeps selling.
  rig.clock.set("2027-01-05 11:30");
  await rig.ok("admin.queue.pause", { on: true, minutes: 30, reason: "Pump" }, gate);
  assert.equal((await rig.ok("queue.get", {})).paused, true);
  const ben = rig.someone();
  const later = await rig.ok("code.start", { lines: [{ id: "wash-basic", qty: 1 }], client: ben, idem: rig.idem() });
  await rig.pay(later.payment);
  rig.clock.set("2027-01-05 12:01");
  assert.equal((await rig.ok("queue.get", {})).paused, false);
  await rig.sweep();
  assert.deepEqual((await rig.ok("admin.queue", {}, gate)).entries.map((entry) => entry.status), ["in_line", "in_line"], "the two that were ready have driven off");

  // Ben changes his mind and gets everything back. Then his code opens nothing.
  const benCode = (await rig.ok("purchase.get", { token: later.token })).vouchers[0].shown;
  assert.equal((await rig.ok("purchase.cancel", { token: later.token })).refundedCents, 1500);
  assert.equal((await redeem(benCode)).ok, false);
  await rig.refused("purchase.cancel", { token: washes.token }, "not_allowed");

  assert.equal(await taken(rig), 5600 + 2400);
  await rig.check();
});

test("a day at the lunch counter: pickup times that fill up, a phone order, one cancelled, one late", async () => {
  const shop = restaurant();
  shop.order.perAheadMinutes = 0;
  const rig = await startRig(shop, { at: "2027-01-05 10:40" });
  await rig.store.insert("stock", { id: "rolls", left: 6 });
  const slot = (time) => rig.at("2027-01-05 " + time);
  const noon = slot("12:20");
  const free = async () => ((await rig.ok("order.times", { lines: [taco()] })).slots.find((one) => one.start === noon) || { left: 0 }).left;
  const everyone = [];
  const lunch = async (more) => {
    rig.ip = "198.51.100." + (everyone.length + 1);
    const person = rig.someone();
    const made = await paid(rig, Object.assign({ client: person }, more));
    everyone.push(Object.assign(made, { person }));
    return everyone[everyone.length - 1];
  };

  // 10:40, before opening: as soon as possible is not possible, a time at noon is.
  const closed = await rig.refused("order.start", want(rig), "closed");
  assert.equal(closed.opensAt, slot("11:00"));
  const early = await lunch({ pickup: noon, lines: [torta(2)] });
  rig.clock.set("2027-01-05 12:01");
  assert.equal(await free(), 2);
  await lunch({ pickup: noon, lines: [torta(1), taco(2)], tipPercent: 15 });

  // The third place is taken by someone who is still looking for a card.
  rig.ip = "198.51.100.50";
  const slow = await begin(rig, { pickup: noon, lines: [torta(3)] });
  assert.equal(await free(), 0);
  assert.equal(await left(rig, "rolls"), 0);
  const full = await rig.refused("order.start", want(rig, { pickup: noon }), "slot_taken");
  assert.equal(full.slots[0].start, slot("12:30"));
  assert.match((await rig.refused("order.start", want(rig, { lines: [torta()] }), "sold_out")).message, /Torta is sold out/);
  const soon = await lunch();
  assert.equal(soon.order.pickupAt, slot("12:30"), "as soon as possible goes past the full one");

  // They give up. Five minutes later the place and the rolls are back.
  rig.clock.set("2027-01-05 12:07");
  await rig.sweep();
  assert.equal((await rig.ok("order.get", { token: slow.token })).order.status, "expired");
  assert.equal(await left(rig, "rolls"), 3);
  const phone = await rig.ok("admin.order.new", { lines: [torta(1)], pickup: noon, client: { name: "Kim", email: "kim@example.com" }, pay: "link", idem: rig.idem() }, rig.staff);
  assert.equal(phone.order.due, 1401);
  await rig.refused("admin.order.new", { lines: [taco()], pickup: noon, client: { name: "Lou" }, pay: "none", idem: rig.idem() }, "slot_taken", rig.staff);
  assert.deepEqual(numbers((await board(rig)).received).concat(numbers((await board(rig)).later)).sort(), [41, 42, 43, 44]);

  // One is cancelled in time: money, place and roll come back. The kitchen starts on the others.
  await rig.ok("order.cancel", { token: everyone[1].token });
  assert.equal(await left(rig, "rolls"), 3);
  assert.equal(await taken(rig), early.quote.totalCents + soon.quote.totalCents);
  await move(rig, early.id, "making");
  await rig.refused("order.cancel", { token: early.token }, "not_allowed");
  await rig.ok("admin.order.time", { id: early.id, minutes: 10, from: noon }, rig.staff);
  rig.clock.forward("1m");
  await rig.sweep();
  await move(rig, early.id, "ready");
  rig.clock.set("2027-01-05 12:31");
  await rig.sweep();
  await move(rig, early.id, "picked_up");
  assert.deepEqual(mailTo(rig, early.person), ["Order 41 at Test Kitchen", "Your order 41 at Test Kitchen needs a little longer", "Order 41 is ready at Test Kitchen"]);
  assert.deepEqual(mailTo(rig, everyone[1].person).sort(), ["A refund from Test Kitchen: " + show(everyone[1].quote.totalCents), "Order 42 at Test Kitchen", "Order 42 at Test Kitchen is cancelled"]);

  // Kim never opened the link and pays at the window. The link is of no use after that.
  const kim = phone.order.id;
  for (const status of ["making", "ready"]) await move(rig, kim, status);
  await rig.refused("admin.order.status", { id: kim, status: "picked_up" }, "conflict", rig.staff);
  await move(rig, kim, "picked_up", { pay: "cash", expectCents: 1401 });
  const again = await rig.ok("pay.link.start", { token: phone.link.token });
  assert.deepEqual([again.paid, again.payment], [true, null]);
  for (const status of ["making", "ready", "picked_up"]) await move(rig, soon.id, status);

  rig.clock.set("2027-01-05 22:05");
  await rig.sweep();
  const end = await board(rig);
  assert.deepEqual([end.later, end.received, end.making, end.ready].map((list) => list.length), [0, 0, 0, 0]);
  assert.deepEqual([numbers(end.done).sort(), numbers(end.cancelled)], [[41, 43, 44], [42]]);
  assert.equal(await taken(rig), early.quote.totalCents + soon.quote.totalCents + 1401);
  assert.equal(await left(rig, "rolls"), 3);
  assert.equal((await rig.rows("messages", { status: "queued" })).length, 0);
  await rig.check();
});

/* Three bakes a day. The case holds what the last one brought. */
function bakery() {
  const shop = restaurant();
  Object.assign(shop, {
    id: "test-bakery", name: "Test Bakery", resources: [], services: [], options: [], pools: [], deals: [], codes: [],
    hours: { 0: null, 1: ["06:30", "18:00"], 2: ["06:30", "18:00"], 3: ["06:30", "18:00"], 4: ["06:30", "18:00"], 5: ["06:30", "18:00"], 6: ["06:30", "18:00"] },
    items: [
      { id: "concha", name: "Concha", group: "Pan dulce", priceCents: 300, stock: 12, showLeft: true, bakes: ["07:00", "11:00", "15:00"] },
      { id: "oreja", name: "Oreja", group: "Pan dulce", priceCents: 300 },
      { id: "cake", name: "Tres leches", group: "Cakes", priceCents: 4200, stock: 1, sell: true }
    ],
    order: { leadMinutes: 5, slotMinutes: 10, perSlot: 20, baseMinutes: 5, perItemMinutes: 0, maxQty: 50, holdMinutes: 5, aheadDays: 1 }
  });
  return shop;
}

test("a day at the bakery: three bakes, and things that sell out while someone is paying", async () => {
  const rig = await startRig(bakery(), { at: "2027-01-05 06:40" });
  for (const [id, count] of [["concha", 0], ["cake", 1]]) await rig.store.insert("stock", { id, left: count });
  const shelf = async (id) => (await rig.ok("catalog.get", {})).stock[id || "concha"];
  const bake = (count) => rig.ok("admin.stock.set", { id: "concha", left: count }, rig.staff);
  const of = (id, qty) => ({ lines: [{ id, qty }] });

  // 6:40: the first tray is in the oven. Gus asks to be told.
  let seen = await shelf();
  assert.deepEqual([seen.soldOut, seen.nextAt], [true, rig.at("2027-01-05 07:00")]);
  const gus = rig.someone();
  await rig.ok("stock.wait", { id: "concha", client: gus, idem: rig.idem() });
  rig.clock.set("2027-01-05 07:02");
  await bake(12);
  await rig.sweep();
  assert.equal(mailTo(rig, gus).filter((subject) => /back today/i.test(subject)).length, 1);
  seen = await shelf();
  assert.deepEqual([seen.soldOut, seen.left, seen.countedAt], [false, 12, rig.clock.now()]);

  // 8:00: Ida takes ten to the payment step, Joe wants four. She pays, and there are two for Joe.
  rig.clock.set("2027-01-05 08:00");
  const ida = await begin(rig, of("concha", 10));
  const joe = rig.someone();
  const short = await rig.refused("order.start", want(rig, Object.assign({ client: joe }, of("concha", 4))), "sold_out");
  assert.deepEqual([short.message, short.items[0].left], ["Only 2 left of Concha.", 2]);
  await rig.pay(ida.payment);
  await paid(rig, Object.assign({ client: joe }, of("concha", 2)));
  seen = await shelf();
  assert.deepEqual([seen.soldOut, seen.nextAt], [true, rig.at("2027-01-05 11:00")]);

  // 9:00: one cake. Kay holds it, falls asleep over the card, Lou buys it, and then Kay pays.
  rig.clock.set("2027-01-05 09:00");
  const kay = await begin(rig, of("cake", 1));
  await rig.refused("order.start", want(rig, of("cake", 1)), "sold_out");
  rig.clock.set("2027-01-05 09:06");
  const lou = await paid(rig, of("cake", 1));
  const late = await rig.pay(kay.payment);
  assert.equal(late.order.status, "expired");
  assert.equal(late.message, "Tres leches sold out before your payment came through. Your money is on its way back.");
  assert.equal(await left(rig, "cake"), 0);
  const paidFor = async () => (await rig.rows("orders")).filter((order) => ["received", "making", "ready", "picked_up"].includes(order.status)).reduce((sum, order) => sum + order.quote.totalCents, 0);
  assert.equal(await taken(rig), await paidFor(), "what is in the till is what was sold, to the cent");

  // Lou cancels: the cake is back on the shelf at once.
  await rig.ok("order.cancel", { token: lou.token });
  assert.equal((await shelf("cake")).left, 1);

  // 11:00, the second bake. At the counter two go out of the same count, a tray is dropped, and staff count again.
  rig.clock.set("2027-01-05 11:01");
  await bake(24);
  await rig.ok("admin.order.new", want(rig, Object.assign({ pay: "cash", client: { name: "Counter" } }, of("concha", 2))), rig.staff);
  assert.equal(await left(rig, "concha"), 22);
  await bake(16);
  await rig.ok("admin.stock.set", { id: "concha", soldOut: true }, rig.staff);
  assert.equal((await shelf()).nextAt, rig.at("2027-01-05 15:00"), "the third bake is still to come");
  await rig.refused("order.start", want(rig, of("concha", 1)), "sold_out");

  // 15:00, the third. After the last one is gone, the next is tomorrow morning.
  rig.clock.set("2027-01-05 15:01");
  await bake(6);
  await paid(rig, of("concha", 6));
  assert.equal((await shelf()).nextAt, rig.at("2027-01-06 07:00"));
  const list = (await rig.ok("admin.stock", {}, rig.staff)).items;
  assert.equal(list.find((item) => item.id === "concha").soldToday, 10 + 2 + 2 + 6);
  assert.equal(list.find((item) => item.id === "cake").soldToday, 0, "it was cancelled");
  await rig.ok("admin.stock.set", { id: "oreja", soldOut: true }, rig.staff);
  assert.equal((await shelf("oreja")).nextAt, null, "nobody said when");

  rig.clock.set("2027-01-05 18:30");
  await rig.sweep();
  assert.equal(await taken(rig), await paidFor());
  assert.equal(mailTo(rig, gus).length, 1, "told once, not at every bake");
  await rig.check();
});

test("a day at the caterer: a deposit, more guests, and the rest on the day", async () => {
  const shop = restaurant();
  shop.services.find((service) => service.id === "catering").policy = { type: "deposit", depositPercent: 25, cancelHours: 72, lateFee: "deposit", noShow: "deposit" };
  const rig = await startRig(shop, { at: "2027-01-05 12:00" });
  const home = { line1: "12 Sample Court", city: "Anaheim", region: "CA", postal: "92805" };
  const party = (qty) => [{ id: "catering", qty, options: ["chafing"] }];
  const person = rig.someone();
  const feast = (more) => Object.assign({ lines: party(40), slot: { start: rig.at("2027-01-16 00:00") }, address: home, client: person, agreed: true, idem: rig.idem() }, more);
  const placesLeft = async () => (await rig.ok("slots.days", { lines: party(40), from: "2027-01-16", count: 1 })).days[0];

  // Forty guests at $24 and one set of trays: $1,005, a quarter of it now.
  assert.equal((await placesLeft()).left, 2);
  const made = await rig.ok("book.start", feast());
  assert.deepEqual([made.quote.totalCents, made.quote.dueNowCents, made.quote.dueLaterCents], [100500, 25125, 75375]);
  await rig.pay(made.payment);
  assert.equal((await placesLeft()).left, 1);
  await rig.sweep();
  assert.equal(mailTo(rig, person).length, 1);

  // The other place that day goes to a customer on the phone. A third party has to pick another day.
  const other = await rig.ok("admin.booking.new", feast({ client: { name: "Office lunch" }, lines: party(20), pay: "cash" }), rig.staff);
  assert.equal((await placesLeft()).open, false);
  await rig.refused("book.start", feast({ client: rig.someone() }), "slot_taken");

  // Sixty are coming. From fifty on it is $22 each: $1,320 and the trays. Nothing is charged for it now.
  const more = await rig.ok("manage.change", { token: made.token, lines: party(60) });
  assert.equal(more.quote.totalCents, 60 * 2200 + 4500);
  const seen = await rig.ok("manage.get", { token: made.token });
  assert.deepEqual([seen.booking.paid, seen.booking.due], [25125, 136500 - 25125]);
  assert.equal((await rig.rows("reservations", { active: true })).length, 2, "still one place a party");

  // Two days before, it is too late to change it online. Five more on the phone still can.
  rig.clock.set("2027-01-14 09:00");
  await rig.sweep();
  assert.equal((await rig.call("manage.change", { token: made.token, lines: party(20) })).ok, false);
  const id = (await rig.rows("bookings", { client_id: (await rig.rows("clients", { email_lc: person.email }))[0].id }))[0].id;
  const last = await rig.ok("admin.booking.change", { id, lines: party(65) }, rig.staff);
  assert.equal(last.quote.totalCents, 65 * 2200 + 4500);
  assert.equal(await taken(rig), 25125 + (await rig.rows("payments", { booking_id: other.booking.id })).reduce((sum, row) => sum + row.captured_cents, 0), "nobody was charged in between");

  // On the day: trays of tacos from the menu on top, for the kitchen, then the balance with the reader and a tip.
  rig.clock.set("2027-01-16 09:30");
  const extra = await rig.ok("admin.order.new", { lines: [taco(60)], pickup: rig.at("2027-01-16 12:00"), client: { name: person.name, email: person.email }, pay: "none", idem: rig.idem() }, rig.staff);
  assert.equal(extra.order.due, extra.quote.totalCents);
  await rig.ok("admin.booking.status", { id, status: "arrived" }, rig.staff);
  const bill = await rig.ok("admin.checkout.get", { bookingId: id }, rig.staff);
  assert.equal(bill.dueCents, 65 * 2200 + 4500 - 25125);
  await rig.refused("admin.checkout.pay", { bookingId: id, method: "reader", expectCents: 100, idem: rig.idem() }, "conflict", rig.staff);
  await rig.ok("admin.checkout.pay", { bookingId: id, method: "reader", tipCents: 10000, idem: rig.idem() }, rig.staff);
  assert.equal((await rig.ok("admin.checkout.get", { bookingId: id }, rig.staff)).dueCents, 0);
  await rig.ok("admin.booking.status", { id, status: "done" }, rig.staff);
  for (const status of ["making", "ready"]) await move(rig, extra.order.id, status);
  await move(rig, extra.order.id, "picked_up", { pay: "reader", expectCents: extra.quote.totalCents });
  await rig.sweep();

  const paidBy = async (where) => (await rig.rows("payments", where)).reduce((sum, row) => sum + row.captured_cents - row.refunded_cents, 0);
  assert.equal(await paidBy({ booking_id: id }), 65 * 2200 + 4500 + 10000);
  assert.equal(await paidBy({ order_id: extra.order.id }), extra.quote.totalCents);
  const receipts = mailTo(rig, person).filter((subject) => /^Receipt/.test(subject)).sort();
  assert.deepEqual(receipts, ["Receipt from Test Kitchen: $1,323.75", "Receipt from Test Kitchen: " + show(extra.quote.totalCents)].sort());
  await rig.check();
});
