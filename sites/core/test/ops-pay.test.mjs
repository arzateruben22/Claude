/* The money (ops-pay.js), on the real engine, the device store and the demo
   gateway, with a switch in front that can make the gateway fail, and small
   stand-ins for the hooks that ops-book.js, ops-order.js and ops-extras.js bring.

   Run: node --test sites/core/test/ops-pay.test.mjs
   The random walk prints its seed when it fails. CORE_WALK_SEED=<seed> runs that one again,
   CORE_WALK_RUNS=<number> makes it shorter or longer: 300 by default, 100 on the
   stand-in for Stripe and 20 on Postgres, which are slower.
   CORE_TEST_PG=1 runs everything on Postgres (see server/test/pg.mjs), where two
   transactions really do meet.
   CORE_TEST_STRIPE=1 runs everything through the Stripe adapter, against the
   stand-in in server/test/stripe-stub.mjs. Both together is how it runs live. */

import test, { after } from "node:test";
import { strict as assert } from "node:assert";
import "../tables.js";
import "../engine.js";
import "../ops.js";
import "../ops-pay.js";
import "../store-local.js";
import "../gateway-demo.js";

const Engine = globalThis.CoreEngine;
const Ops = globalThis.CoreOps;
const Pay = Ops.pay;

const T0 = Date.UTC(2027, 0, 5, 18);
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LINK_KEY = "a-link-key-for-tests-only-0123456789";
const SYSTEM = { kind: "system" };

const SHOP = {
  id: "test-shop", name: "Sample Barbers", trade: "barber", demo: true, tz: "America/Los_Angeles",
  hours: { 0: null, 1: ["09:00", "19:00"], 2: ["09:00", "19:00"], 3: ["09:00", "19:00"], 4: ["09:00", "19:00"], 5: ["09:00", "19:00"], 6: ["09:00", "19:00"] },
  resources: [{ id: "ana", kind: "staff", name: "Ana" }],
  services: [{ id: "cut", name: "Cut", minutes: 45, priceCents: 9000 }],
  items: [{ id: "taco", name: "Taco", priceCents: 450 }],
  plans: [{ id: "monthly", name: "Monthly", priceCents: 8900, interval: "month", serviceId: "cut", perPeriod: 4 }],
  policy: { type: "deposit", depositPercent: 50, cancelHours: 24, lateFee: "deposit", noShow: "deposit" },
  tips: { percents: [15, 18, 20] },
  alerts: { email: "owner@example.com", on: ["booking", "cancel", "order"] }
};
const config = Engine.normalize(SHOP);

/* A new, empty store for each test: on the device, or a shop of its own on Postgres. */
let shops = 0;
let openStore = (shopId, now) => globalThis.CoreStoreLocal.open(shopId, { memory: true, now });
if (process.env.CORE_TEST_PG) {
  const { freshDatabase } = await import("../server/test/pg.mjs");
  const { makeStore } = await import("../server/store-pg.mjs");
  const db = await freshDatabase("pay");
  after(() => db.drop());
  openStore = (shopId, now) => makeStore(db.app, shopId, { now });
}

/* The payment service for each test: the demo gateway, or the Stripe adapter on a stand-in of its own.
   finish, saveCard and dispute play the customer and the cardholder on either. */
let openGateway = async (now) => globalThis.CoreGatewayDemo.open("test-shop", { memory: true, now });
if (process.env.CORE_TEST_STRIPE) {
  const { startStripeStub } = await import("../server/test/stripe-stub.mjs");
  const { makeGateway } = await import("../server/gateway-stripe.mjs");
  const ON_THE_PAGE = { ok: "pm_card_visa", declined: "pm_card_chargeDeclined", needs_bank: "pm_card_authenticationRequired" };
  const LATER = { good: "pm_card_visa", declined: "pm_card_chargeCustomerFail", needsBank: "pm_card_authenticationRequired" };
  let last = null;
  after(() => last && last.close());
  openGateway = async (now) => {
    if (last) await last.close();
    const stub = last = await startStripeStub({ now });
    const real = makeGateway({ secretKey: "sk_test_stub", publishableKey: "pk_test_stub", webhookSecret: "whsec_stub", apiBase: stub.url, testMode: true, now, sleep: async () => {} });
    // The page can not finish a payment that is over. The demo gateway says so the same way.
    const confirm = (...args) => {
      try {
        return stub.confirm(...args);
      } catch (err) {
        throw Object.assign(err, { code: "gateway", status: 400 });
      }
    };
    let saves = 0;
    const more = {
      finish: async (intentId, outcome) => {
        const status = stub.find(intentId).status;
        if (outcome === "ok" && (status === "succeeded" || status === "requires_capture")) return real.get(intentId);
        if (outcome === "ok" && status === "requires_action") confirm(intentId, null, { approve: true });
        else confirm(intentId, ON_THE_PAGE[outcome]);
        return real.get(intentId);
      },
      saveCard: async (customerId, which) => {
        const step = await real.open({ id: "py_saves_" + (saves += 1), mode: "setup", customerId, meta: {} });
        return stub.confirm(step.intentId, LATER[which], { approve: true }).payment_method;
      },
      dispute: async (intentId) => stub.dispute(intentId),
      failRefund: async (ref, why) => stub.failRefund(ref, why),
      passRefund: async (ref) => stub.passRefund(ref),
      slowRefunds: stub.slowRefunds,
      lowBalance: stub.lowBalance,
      forgetKeys: async () => stub.forgetKeys()
    };
    const all = Object.assign({}, real, more);
    // A test moves the clock by itself. What fell due since is done before anybody looks.
    for (const name of Object.keys(all)) {
      const fn = all[name];
      if (name !== "public") all[name] = async (...args) => { stub.advance(0); return fn(...args); };
    }
    return all;
  };
}

/* ---------- stand-ins for the other files ---------- */

// The world the hooks work in. Each test makes its own.
let world = null;

Ops.onPaid("booking", async (ctx, tx, payment, row) => {
  world.hooks.push(["paid", payment.id]);
  if (world.crashInHook) throw new Error("the power went out");
  // What ops-book.js and ops-order.js answer when the same thing was paid already.
  if (world.cameTwice === payment.id) return { undo: "refund", message: "This was paid already. The second payment is on its way back." };
  if (!["deposit", "hold", "card_setup", "prepay"].includes(payment.kind)) return null;
  if (row.status === "pending") return confirm(tx, row);
  if (["confirmed", "arrived", "done"].includes(row.status)) return null;
  // Too late: try to take the time again.
  if (row.status === "expired") {
    try {
      await tx.reserve([{ resource_id: row.resource_id, start_at: row.start_at, end_at: row.end_at, booking_id: row.id, units: 1, capacity: 1 }]);
      return confirm(tx, row);
    } catch (err) {
      if (err.code !== "slot_taken") throw err;
    }
  }
  return { undo: payment.status === "authorized" ? "release" : "refund", message: "That time was taken while you were paying. Your money is on its way back." };
});

async function confirm(tx, row) {
  await tx.update("bookings", row.id, { status: "confirmed", hold_at: row.quote.holdAt || null, balance_at: row.quote.balanceAt || null }, { status: ["pending", "expired"] });
  return null;
}

Ops.onFailed("booking", async (ctx, tx, payment) => { world.hooks.push(["failed", payment.id]); });
Ops.onExpired("booking", async (ctx, tx, row) => { world.hooks.push(["expired", row.id]); });
Ops.onRefunded("booking", async (ctx, tx, payment, row, refund) => { world.hooks.push(["refunded", refund.id, refund.amount_cents]); });
Ops.onPaid("order", async (ctx, tx, payment, row) => {
  world.hooks.push(["paid", payment.id]);
  await tx.update("orders", row.id, { status: "received" }, { status: "pending" });
});
Ops.onExpired("order", async (ctx, tx, row) => { world.hooks.push(["expired", row.id]); });
Ops.onPaid("purchase", async (ctx, tx, payment, row, plan) => {
  world.hooks.push(["paid", payment.id]);
  await tx.update("purchases", row.id, { status: "paid" }, { status: "pending" });
  if (payment.kind === "plan") {
    world.plans.push(plan);
    await tx.insert("credits", { client_id: row.client_id, service_id: "cut", delta: 4, purchase_id: row.id, ref: plan.invoiceId });
    const membership = (await tx.find("memberships", { purchase_id: row.id }))[0];
    await tx.update("memberships", membership.id, { status: "active", period_end: plan.periodEnd });
  }
});
Ops.onRefunded("purchase", async (ctx, tx, payment, row, refund) => { world.hooks.push(["refunded", refund.id, refund.amount_cents]); });
Ops.onExpired("purchase", async (ctx, tx, row) => { world.hooks.push(["expired", row.id]); });

/* ---------- the harness ---------- */

/* The gateway, with switches. fail[name]: "refuse" (says no), "lost" (does
   it, and the answer never comes) or "down" (never gets there). */
function brittle(gateway, w) {
  const out = {};
  for (const name of Object.keys(gateway)) {
    if (typeof gateway[name] !== "function") { out[name] = gateway[name]; continue; }
    out[name] = async (...args) => {
      const how = w.fail[name];
      w.calls.push([name, args[0]]);
      if (how === "down") throw Object.assign(new Error("no answer"), { code: "gateway", status: 0 });
      if (how === "refuse") throw Object.assign(new Error("no"), { code: "gateway", status: 402 });
      const answer = await gateway[name](...args);
      if (how === "lost") throw Object.assign(new Error("the answer was lost"), { code: "gateway", status: 0 });
      return answer;
    };
  }
  return out;
}

async function makeWorld() {
  const w = { t: T0, hooks: [], calls: [], fail: {}, plans: [], given: [], frozen: [], sent: [], mail: { ok: true }, logs: [], crashInHook: false, n: 0 };
  w.now = () => w.t;
  w.config = Object.assign({}, config, { id: "test-shop-" + (++shops) });
  w.store = openStore(w.config.id, w.now);
  w.demo = await openGateway(w.now);   // the gateway itself, without the switches
  w.gateway = brittle(w.demo, w);
  w.ctx = (auth) => Ops.context({
    config: w.config, store: w.store, gateway: w.gateway, now: w.now, auth: auth || { kind: "public" }, demo: true,
    siteUrl: "https://example.com", linkKey: LINK_KEY, log: (line) => w.logs.push(line),
    mail: { send: async (message) => { w.sent.push(message); return w.mail; } }
  });
  Ops.value.giveBack = async (ctx, tx, ids) => { w.given.push(ids); };
  Ops.value.freeze = async (ctx, tx, id) => { w.frozen.push(id); };
  world = w;
  return w;
}

const POLICIES = {
  deposit: { mode: "pay", kind: "deposit", quote: { dueNowCents: 4500, dueLaterCents: 4500, holdCents: 0, policy: { type: "deposit", depositCents: 4500, lateFeeCents: 4500, noShowFeeCents: 4500, needsCard: true } } },
  card: { mode: "setup", kind: "card_setup", quote: { dueNowCents: 0, dueLaterCents: 9000, holdCents: 0, policy: { type: "card", lateFeeCents: 3000, noShowFeeCents: 6000, needsCard: true } } },
  hold: { mode: "hold", kind: "hold", quote: { dueNowCents: 0, dueLaterCents: 9000, holdCents: 5000, holdWhen: "now", policy: { type: "hold", holdCents: 5000, lateFeeCents: 5000, noShowFeeCents: 5000, needsCard: true } } },
  later: { mode: "setup", kind: "card_setup", quote: { dueNowCents: 0, dueLaterCents: 9000, holdCents: 5000, holdWhen: "later", holdAt: T0 + 2 * DAY, policy: { type: "hold", holdCents: 5000, lateFeeCents: 5000, noShowFeeCents: 5000, needsCard: true } } },
  balance: { mode: "pay", kind: "deposit", quote: { dueNowCents: 4500, dueLaterCents: 4500, holdCents: 0, balanceAt: T0 + 3 * DAY, policy: { type: "deposit", depositCents: 4500, lateFeeCents: 4500, noShowFeeCents: 4500, needsCard: true } } }
};

async function makeClient(w, more) {
  w.n += 1;
  const email = "ana" + w.n + "@example.com";
  return w.store.insert("clients", Object.assign({ name: "Ana Sample", email, email_lc: email }, more));
}

/* A booking the way book.start leaves it: pending, its time reserved, its payment open. */
async function book(w, type, more) {
  const plan = POLICIES[type];
  const opts = more || {};
  const client = opts.client || (await makeClient(w));
  const ctx = w.ctx(opts.signedIn ? { kind: "client", client } : undefined);
  const start = opts.start || T0 + 4 * DAY;
  const resource = opts.resource || "ana";
  const cancelBy = start - DAY;
  const quote = Object.assign({ ok: true, kind: "booking", lines: [], subtotalCents: 9000, discountCents: 0, taxCents: 0, tipCents: 0, totalCents: 9000, giftCents: 0 }, plan.quote);
  quote.policy = Object.assign({ cancelHours: 24, cancelBy, sentences: { now: "Now.", later: "Later.", cancel: "Cancel." } }, quote.policy);
  const made = await w.store.tx(async (tx) => {
    const id = ctx.id("bk");
    const manage = await Ops.token(ctx, "manage", { id, link_v: 1 });
    const booking = await tx.insert("bookings", {
      id, ref: "R" + (++w.n), client_id: client.id, contact: { name: client.name, email: client.email }, status: "pending", mode: "appointment",
      start_at: start, end_at: start + 45 * MIN, resource_id: resource, lines: [{ id: "cut", qty: 1 }], quote, hold_until: w.t + 10 * MIN,
      manage_hash: manage.hash, ip_hash: "some-hash", sample: opts.sample === true
    });
    await tx.reserve([{ resource_id: resource, start_at: start, end_at: start + 45 * MIN, booking_id: id, units: 1, capacity: 1 }]);
    const cents = plan.mode === "hold" ? quote.holdCents : quote.dueNowCents;
    const payment = await Pay.start(ctx, tx, { kind: plan.kind, mode: plan.mode, amountCents: cents, client, booking_id: id });
    return { booking, payment, manageToken: manage.token };
  });
  const handle = opts.sample || opts.unopened ? null : await Pay.open(ctx, made.payment, quote);
  return Object.assign(made, { client, quote, handle });
}

const intentOf = async (w, id) => (await w.store.get("payments", id)).intent_id;
const finish = async (w, id, outcome) => w.demo.finish(await intentOf(w, id), outcome);
const settleAsPage = (w, made) => Ops.call(w.ctx(), "pay.settle", { paymentId: made.payment.id, token: made.handle.token });
const booking = (w, made) => w.store.get("bookings", made.booking.id);
const payment = (w, made) => w.store.get("payments", made.payment.id);
const sweep = (w) => Ops.call(w.ctx(SYSTEM), "sys.sweep", {});
const messages = async (w, template) => (await w.store.find("messages", { template }, { order: "created_at" }));
const alerts = async (w, what) => (await messages(w, "owner_alert")).filter((row) => row.data.what === what);
const count = (w, name) => w.calls.filter((call) => call[0] === name).length;
const hooks = (w, name) => w.hooks.filter((hook) => hook[0] === name).length;

/* A booking that is paid and confirmed. */
async function confirmed(w, type, more) {
  const made = await book(w, type, more);
  await finish(w, made.payment.id, "ok");
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await booking(w, made)).status, "confirmed");
  return made;
}

/* Put another of the made-up cards on a booking: the one that declines, or the one the bank asks about. */
async function useCard(w, made, which) {
  const client = await w.store.get("clients", made.client.id);
  const pm = await w.demo.saveCard(client.customer_id, which);
  const card = await w.store.insert("cards", { client_id: client.id, pm, brand: "visa", last4: "0002", exp_month: 1, exp_year: 2031 });
  await w.store.update("bookings", made.booking.id, { card_id: card.id });
  return card;
}

function stops(code, promise) {
  return assert.rejects(promise, (err) => {
    assert.equal(err.code, code, String(err.stack));
    assert.ok(err.coreStop && err.coreStop.message, "a sentence for the person");
    return true;
  });
}

const RELEASED = { free: true, feeCents: 0, fromDepositCents: 0, fromHoldCents: 0, chargeCents: 0, refundCents: 0, releaseHold: true, returnCredit: false, returnGiftCents: 0 };
const outcome = (more) => Object.assign({}, RELEASED, more);

/* Words a customer or the owner may read: no exclamation marks, no long dashes. */
function plain(text) {
  assert.ok(text && !/[!\u2013\u2014]/.test(text), String(text));
}

/* Money at the gateway and money in our rows are the same money. Midway, the
   gateway may know something that nobody has settled yet. */
async function invariants(w, label, midway) {
  const payments = await w.store.find("payments", {});
  const refunds = await w.store.find("refunds", {});
  const bookings = await w.store.find("bookings", {});
  for (const row of payments) {
    const mine = refunds.filter((one) => one.payment_id === row.id && one.status !== "failed").reduce((sum, one) => sum + one.amount_cents, 0);
    assert.equal(row.refunded_cents, mine, label + ": refund rows add up for " + row.kind);
    assert.ok(row.refunded_cents <= row.captured_cents, label + ": refunded above captured");
    assert.ok(row.goodwill_cents >= 0 && row.goodwill_cents <= row.refunded_cents, label + ": more goodwill than was refunded");
    if (midway || row.sample || !row.intent_id) continue;
    // What the owner gave back by hand is not in the gateway's books.
    const byHand = refunds.filter((one) => one.payment_id === row.id && String(one.refund_ref).startsWith("by_hand:")).reduce((sum, one) => sum + one.amount_cents, 0);
    const state = await w.demo.get(row.intent_id);
    assert.equal(row.captured_cents, state.capturedCents, label + ": captured, " + row.kind + " " + row.status + " / " + state.status);
    assert.equal(row.refunded_cents, Math.min(row.captured_cents, state.refundedCents + byHand), label + ": refunded, " + row.kind);
  }
  const good = w.hooks.filter((hook) => hook[0] === "paid").map((hook) => hook[1]);
  assert.equal(new Set(good).size, good.length, label + ": a payment was good twice");
  for (const row of bookings) {
    const own = payments.filter((one) => one.booking_id === row.id);
    if (["confirmed", "no_show"].includes(row.status) && !row.sample) {
      assert.ok(own.some((one) => ["deposit", "hold", "card_setup", "prepay"].includes(one.kind) && one.settled_at), label + ": confirmed without its payment");
    }
    const fees = own.filter((one) => one.kind.startsWith("fee_") && one.captured_cents > 0);
    assert.ok(fees.length <= 1, label + ": two fees");
    assert.ok(own.filter((one) => one.mode === "hold" && one.captured_cents > 0).length <= 1, label + ": two holds were taken");
    // Every fee, from the card or from the hold, tells the customer its amount. Together never more than was agreed.
    const told = (await w.store.find("messages", { booking_id: row.id, template: "fee_charged" })).reduce((sum, one) => sum + one.data.cents, 0);
    const policy = row.quote.policy;
    const agreed = Math.max(policy.lateFeeCents, policy.noShowFeeCents);
    assert.ok(told <= agreed, label + ": more fee than agreed");
    assert.ok(row.fee_done || told === 0, label + ": a fee that nobody decided");
    // What came in is never more than the visit, its tips and one fee.
    const net = own.reduce((sum, one) => sum + one.captured_cents - one.refunded_cents - (one.tip_cents || 0), 0);
    assert.ok(net <= row.quote.totalCents + agreed, label + ": more money than was ever owed");
  }
}

/* ---------- settle ---------- */

test("settle: a paid deposit confirms the booking once, however many times and from wherever it is asked", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  assert.equal(made.handle.mode, "pay");
  assert.equal(made.handle.amountCents, 4500);
  assert.equal(made.handle.holdCents, 0);
  assert.ok(made.handle.clientSecret && made.handle.token && made.handle.demo);
  assert.deepEqual(made.handle.sentences, made.quote.policy.sentences);
  await finish(w, made.payment.id, "ok");
  const intentId = await intentOf(w, made.payment.id);
  const event = (id) => Ops.call(w.ctx(SYSTEM), "sys.event", { id, type: "payment_intent.succeeded", intentId });
  const all = await Promise.all([settleAsPage(w, made), event("evt_1"), Pay.settle(w.ctx(), made.payment.id), sweep(w), event("evt_1"), settleAsPage(w, made)]);
  for (const one of all.filter((answer) => "ok" in answer)) assert.equal(one.ok, true, JSON.stringify(one));
  assert.equal(all[0].status, "succeeded");
  assert.equal(all[0].message, null);
  assert.equal(all[0].booking.status, "confirmed");
  assert.equal(all[0].booking.id, undefined, "the public view");
  assert.equal(hooks(w, "paid"), 1);
  const row = await payment(w, made);
  assert.equal(row.status, "succeeded");
  assert.equal(row.captured_cents, 4500);
  assert.equal(row.settled_at, T0);
  assert.equal(row.card_last4, "4242");
  const now = await booking(w, made);
  assert.equal(now.card_id, row.card_id, "the card used is the booking's card");
  assert.equal((await w.store.get("cards", row.card_id)).client_id, made.client.id);
  await invariants(w, "settled");
});

test("settle: a crash inside the hook leaves nothing half done, and the next settle finishes it", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await finish(w, made.payment.id, "ok");
  w.crashInHook = true;
  await assert.rejects(Pay.settle(w.ctx(), made.payment.id), /power/);
  assert.equal((await payment(w, made)).status, "open", "money and booking are written together or not at all");
  assert.equal((await booking(w, made)).status, "pending");
  assert.equal((await w.store.find("cards", {})).length, 0);
  w.crashInHook = false;
  w.t += 11 * MIN;
  assert.equal((await sweep(w)).ok, true);
  assert.equal((await booking(w, made)).status, "confirmed");
});

test("settle: something that is not there", async () => {
  const w = await makeWorld();
  assert.equal((await Pay.settle(w.ctx(), "py_nothing")).payment, null);
});

test("pay.settle: only for someone with the payment's or the booking's own link", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  const other = await book(w, "deposit", { start: T0 + 5 * DAY });
  const ask = (token) => Ops.call(w.ctx(), "pay.settle", { paymentId: made.payment.id, token });
  assert.equal((await ask(made.handle.token)).ok, true);
  assert.equal((await ask(made.manageToken)).ok, true);
  assert.equal((await ask(other.handle.token)).error.code, "not_found");
  assert.equal((await ask(other.manageToken)).error.code, "not_found");
  assert.equal((await ask("A".repeat(43))).error.code, "not_found");
  assert.equal((await Ops.call(w.ctx(), "pay.settle", { paymentId: made.payment.id })).error.code, "bad_request");
});

test("pay.settle: says so when the gateway does not answer", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  w.fail.get = "down";
  const answer = await settleAsPage(w, made);
  assert.equal(answer.error.code, "not_ready");
  plain(answer.error.message);
});

test("a decline can be tried again on the same intent", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  const intent = await intentOf(w, made.payment.id);
  await finish(w, made.payment.id, "declined");
  const first = await settleAsPage(w, made);
  assert.equal(first.status, "open");
  assert.equal(first.failure.code, "card_declined");
  plain(first.message);
  assert.equal((await payment(w, made)).tries, 1);
  assert.equal(await intentOf(w, made.payment.id), intent);
  await finish(w, made.payment.id, "needs_bank");
  const bank = await settleAsPage(w, made);
  assert.equal(bank.status, "needs_action");
  plain(bank.message);
  await finish(w, made.payment.id, "ok");
  assert.equal((await settleAsPage(w, made)).booking.status, "confirmed");
  assert.equal(hooks(w, "failed"), 0);
});

test("a decline seen by the webhook and the sweep does not use up the customer's tries", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await finish(w, made.payment.id, "declined");
  const intentId = await intentOf(w, made.payment.id);
  for (let n = 0; n < 5; n += 1) {
    await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_" + n, type: "payment_intent.payment_failed", intentId });
    await Pay.settle(w.ctx(), made.payment.id);
  }
  assert.ok((await payment(w, made)).tries <= 1);
  assert.equal((await payment(w, made)).status, "open");
});

test("with an id for each attempt, one decline counts once whoever reports it", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  const get = w.gateway.get;
  let attempt = "ch_one";
  w.gateway.get = async (id) => Object.assign(await get(id), { attemptId: attempt });
  await finish(w, made.payment.id, "declined");
  await settleAsPage(w, made);
  await Pay.settle(w.ctx(), made.payment.id);
  await settleAsPage(w, made);
  assert.equal((await payment(w, made)).tries, 1);
  attempt = "ch_two";
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await payment(w, made)).tries, 2);
});

test("after three declines the intent is cancelled and the booking expires", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  let answer;
  for (let n = 0; n < 3; n += 1) {
    await finish(w, made.payment.id, "declined");
    answer = await settleAsPage(w, made);
  }
  assert.equal(answer.status, "canceled");
  plain(answer.message);
  assert.match(answer.message, /three times/);
  assert.equal(answer.booking.status, "expired");
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).status, "canceled");
  assert.equal(hooks(w, "failed"), 1);
  assert.equal(hooks(w, "expired"), 1);
  assert.equal((await w.store.find("reservations", { active: true })).length, 0, "the time is free again");
  assert.equal((await settleAsPage(w, made)).status, "canceled", "and it stays that way");
  assert.equal(hooks(w, "expired"), 1);
});

test("the third decline: when the cancel does not get through, the next look closes it", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  w.fail.cancel = "down";
  for (let n = 0; n < 3; n += 1) {
    await finish(w, made.payment.id, "declined");
    await settleAsPage(w, made);
  }
  assert.deepEqual([(await payment(w, made)).status, (await payment(w, made)).tries], ["open", 3]);
  w.fail.cancel = null;
  assert.equal((await settleAsPage(w, made)).status, "canceled");
  assert.equal((await booking(w, made)).status, "expired");
});

test("tries: the page, the webhook and the sweep see each decline at the same moment, and an old answer is not a new try", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  const intentId = await intentOf(w, made.payment.id);
  const tries = async () => (await payment(w, made)).tries;
  for (let n = 1; n < 3; n += 1) {
    await finish(w, made.payment.id, "declined");
    await Promise.all([settleAsPage(w, made), Pay.settle(w.ctx(), made.payment.id),
      Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_try_" + n, type: "payment_intent.payment_failed", intentId })]);
    assert.equal(await tries(), n);
  }
  const slow = await book(w, "deposit", { start: T0 + 5 * DAY });
  await finish(w, slow.payment.id, "declined");
  const get = w.gateway.get;
  let release;
  let got;
  const waits = new Promise((resolve) => { release = resolve; });
  const inHand = new Promise((resolve) => { got = resolve; });
  w.gateway.get = async (id) => { const state = await get(id); got(); await waits; return state; };
  const late = Pay.settle(w.ctx(), slow.payment.id);   // has the first decline in hand, and is held up
  await inHand;
  w.gateway.get = get;
  await Pay.settle(w.ctx(), slow.payment.id);
  await finish(w, slow.payment.id, "declined");
  await Pay.settle(w.ctx(), slow.payment.id);
  release();
  await late;
  await Pay.settle(w.ctx(), slow.payment.id);
  assert.deepEqual([(await payment(w, slow)).tries, (await payment(w, slow)).status], [2, "open"]);
});

test("paid after the time ran out: the hook takes the time again", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  // Another booking needed the place, looked, and expired this one. Its intent is still open on the customer's screen.
  await w.store.update("bookings", made.booking.id, { status: "expired" });
  await w.store.release(made.booking.id);
  await finish(w, made.payment.id, "ok");
  const answer = await settleAsPage(w, made);
  assert.equal(answer.status, "succeeded");
  assert.equal(answer.booking.status, "confirmed");
});

test("paid after the time was given to someone else: the money goes back at once, and the page is told every time it asks", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await w.store.update("bookings", made.booking.id, { status: "expired" });
  await w.store.release(made.booking.id);
  await confirmed(w, "card");
  await finish(w, made.payment.id, "ok");
  const answer = await settleAsPage(w, made);
  assert.equal(answer.status, "undone");
  assert.equal(answer.message, "That time was taken while you were paying. Your money is on its way back.");
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, 4500);
  assert.equal((await payment(w, made)).refunded_cents, 4500);
  assert.equal((await settleAsPage(w, made)).status, "undone");
  assert.equal((await w.store.find("refunds", {})).length, 1);
  assert.equal((await messages(w, "refund")).length, 1);
  await invariants(w, "undone");
});

test("the same with a hold: it is let go, never captured", async () => {
  const w = await makeWorld();
  const made = await book(w, "hold");
  await w.store.update("bookings", made.booking.id, { status: "expired" });
  await w.store.release(made.booking.id);
  await confirmed(w, "card");
  await finish(w, made.payment.id, "ok");
  assert.equal((await settleAsPage(w, made)).status, "undone");
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).status, "canceled");
  assert.equal((await payment(w, made)).status, "canceled");
  assert.equal((await settleAsPage(w, made)).status, "undone");
});

test("a crash between the undo and the refund: the sweep sends the money back, once", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await w.store.update("bookings", made.booking.id, { status: "cancelled" });
  await finish(w, made.payment.id, "ok");
  w.fail.refund = "down";
  assert.equal((await settleAsPage(w, made)).status, "undone");
  assert.equal((await w.store.find("refunds", { status: "pending" })).length, 1, "it is written down");
  w.fail.refund = null;
  w.t += 2 * MIN;
  await sweep(w);
  await sweep(w);
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, 4500);
  assert.equal((await w.store.find("refunds", { status: "succeeded" })).length, 1);
  await invariants(w, "after the crash");
});

test("open: the gateway does not answer: nothing can be paid, and the time is free again", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit", { unopened: true });
  w.fail.open = "down";
  await stops("payment_failed", Pay.open(w.ctx(), made.payment, made.quote));
  assert.equal((await payment(w, made)).status, "failed");
  assert.equal((await booking(w, made)).status, "expired");
  assert.equal(hooks(w, "expired"), 1);
});

test("open: asked again it is the same intent; after the row was closed it can not be paid", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  const again = await Pay.open(w.ctx(), await payment(w, made), made.quote);
  assert.equal(again.clientSecret, made.handle.clientSecret);
  assert.equal(again.token, made.handle.token);

  const late = await book(w, "deposit", { unopened: true, start: T0 + 5 * DAY });
  await w.store.update("payments", late.payment.id, { status: "canceled" });
  await stops("expired", Pay.open(w.ctx(), late.payment, late.quote));
  const cancelled = w.calls.filter((call) => call[0] === "cancel").pop();
  assert.equal((await w.demo.get(cancelled[1])).status, "canceled");
});

test("start: whole cents, 50 or more, and a card setup needs no amount", async () => {
  const w = await makeWorld();
  const client = await makeClient(w);
  const start = (more) => w.store.tx((tx) => Pay.start(w.ctx(), tx, Object.assign({ kind: "deposit", mode: "pay", client }, more)));
  await stops("bad_request", start({ amountCents: 49 }));
  await stops("bad_request", start({ amountCents: 0 }));
  await stops("bad_request", start({ amountCents: 1000.5 }));
  await stops("bad_request", start({ amountCents: undefined }));
  await stops("bad_request", start({ amountCents: 1000, tipCents: 1001 }));
  assert.equal((await start({ amountCents: 50 })).status, "open");
  assert.equal((await start({ mode: "setup", kind: "card_setup" })).amount_cents, 0);
});

/* ---------- a saved card ---------- */

const STAFF = { kind: "staff", staff: { id: "st_one", role: "staff", active: true } };
const OWNER = { kind: "staff", staff: { id: "st_owner", role: "owner", active: true } };

test("charge: the balance on the booking's own card, once, with one receipt", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 5400, tipCents: 900, booking_id: made.booking.id });
  assert.equal(done.payment.status, "succeeded");
  assert.equal(done.payment.mode, "saved");
  assert.equal(done.payment.by_staff, "st_one");
  assert.equal(done.payment.card_id, (await booking(w, made)).card_id);
  assert.equal(done.message, null);
  const receipts = await messages(w, "receipt");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].data.cents, 5400);
  assert.equal(receipts[0].data.tipCents, 900);
  assert.equal(receipts[0].data.reason, "balance");
  await stops("not_allowed", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 50, booking_id: made.booking.id }));
  await invariants(w, "balance");
});

test("charge: two people press the button at the same moment, and the customer pays once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const press = () => Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  const both = await Promise.allSettled([press(), press()]);
  assert.equal(both.filter((one) => one.status === "fulfilled").length, 1);
  assert.equal(both.find((one) => one.status === "rejected").reason.code, "not_allowed");
  assert.equal(count(w, "charge"), 1);
});

test("charge: the caps hold", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const id = made.booking.id;
  const over = [
    { kind: "balance", amountCents: 9001 },
    { kind: "balance", amountCents: 9000 + 1801, tipCents: 1801 },     // 20 percent of 9000 is 1800
    { kind: "balance", amountCents: 9001, tipCents: 0 },
    { kind: "tip", amountCents: 1801 },
    { kind: "fee_late_cancel", amountCents: 3001 },
    { kind: "fee_no_show", amountCents: 6001 },
    { kind: "hold", amountCents: 100, hold: true }                      // this booking was made without a hold
  ];
  for (const args of over) await stops("not_allowed", Pay.charge(w.ctx(STAFF), Object.assign({ booking_id: id }, args)));
  for (const amountCents of [49, 1, 0, -500]) await stops("bad_request", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents, booking_id: id }));
  await stops("not_found", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 500, booking_id: "bk_nothing" }));
  assert.equal(count(w, "charge"), 0, "nothing reached the gateway");
  assert.equal((await booking(w, made)).fee_done, false, "a refused fee does not use up the one fee");
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 9000 + 1700, tipCents: 1700, booking_id: id });
  assert.equal(done.payment.status, "succeeded");
  await stops("not_allowed", Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 101, booking_id: id }));
  assert.equal((await Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 100, booking_id: id })).payment.status, "succeeded", "the tips together stay under the cap");
});

test("charge: only the booking's own card, or one the signed-in client chose", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const mine = await w.store.get("clients", made.client.id);
  const pm = await w.demo.saveCard(mine.customer_id, "good");
  const second = await w.store.insert("cards", { client_id: mine.id, pm, brand: "visa", last4: "1111" });
  const stranger = await confirmed(w, "deposit", { start: T0 + 5 * DAY });
  const theirs = (await booking(w, stranger)).card_id;
  const ask = (auth, card_id) => Pay.charge(w.ctx(auth), { kind: "balance", amountCents: 1000, booking_id: made.booking.id, card_id });
  await stops("not_allowed", ask(STAFF, second.id));
  await stops("not_allowed", ask(STAFF, theirs));
  await stops("not_allowed", ask({ kind: "public" }, second.id));
  await stops("not_allowed", ask({ kind: "client", client: mine }, theirs));
  await stops("not_allowed", ask({ kind: "client", client: await w.store.get("clients", stranger.client.id) }, theirs));
  assert.equal((await ask({ kind: "client", client: mine }, second.id)).payment.card_id, second.id);
});

for (const [which, code] of [["declined", "card_declined"], ["needsBank", "authentication_required"]]) {
  test("charge: a card that is " + (which === "declined" ? "declined" : "stopped by the bank") + " makes a pay link and tells the customer", async () => {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    await useCard(w, made, which);
    const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
    assert.equal(done.payment.status, "failed");
    assert.equal(done.payment.failure_code, code);
    plain(done.message);
    assert.match(done.message, /link/);
    assert.ok(done.link.token);
    assert.equal(done.link.payment.amount_cents, 4500);
    const sent = await messages(w, "payment_link");
    assert.equal(sent.length, 1);
    assert.equal(sent[0].payment_id, done.link.payment.id);
    assert.equal(sent[0].to_email, made.client.email);
    assert.equal((await messages(w, "receipt")).length, 0);
    assert.equal((await booking(w, made)).status, "confirmed", "the booking stands");
  });
}

test("charge: a card that is gone makes a pay link, and no other card is tried", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const mine = await w.store.get("clients", made.client.id);
  await w.store.insert("cards", { client_id: mine.id, pm: await w.demo.saveCard(mine.customer_id, "good"), brand: "visa", last4: "1111", is_default: true });
  await w.store.remove("cards", (await booking(w, made)).card_id);
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  assert.equal(done.payment.failure_code, "no_card");
  assert.ok(done.link);
  assert.equal(count(w, "charge"), 0);
});

test("charge: the answer is lost: nothing is guessed, and the sweep finds out without charging twice", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  w.fail.charge = "lost";
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  assert.equal(done.payment.status, "processing");
  plain(done.message);
  await stops("not_allowed", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id }));
  w.fail.charge = null;
  w.t += 2 * MIN;
  await sweep(w);
  const row = await w.store.get("payments", done.payment.id);
  assert.equal(row.status, "succeeded");
  assert.equal((await messages(w, "receipt")).length, 1);
  await invariants(w, "lost answer");
});

test("charge: still unknown after a day: it is not sent again, and the shop is told to look", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  w.fail.charge = "down";
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  w.t += DAY;
  w.fail.charge = null;
  const before = count(w, "charge");
  await sweep(w);
  assert.equal(count(w, "charge"), before);
  assert.equal((await w.store.get("payments", done.payment.id)).status, "failed");
  assert.equal((await alerts(w, "charge_unknown")).length, 1);
});

test("a charge whose answer was lost is found again by the webhook", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  let state;
  const real = w.gateway.charge;
  w.gateway.charge = async (args) => {
    state = await real(args);
    throw Object.assign(new Error("lost"), { code: "gateway", status: 0 });
  };
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  const get = w.gateway.get;
  w.gateway.get = async (id) => { assert.equal(id, state.intentId); return get(id); };
  const answer = await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_found", type: "payment_intent.succeeded", intentId: state.intentId });
  assert.equal(answer.known, true);
  assert.equal((await w.store.get("payments", done.payment.id)).status, "succeeded");
});

test("charge: the webhook brings the decline before our own answer does: one pay link, and the console still gets it", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await useCard(w, made, "declined");
  const real = w.gateway.charge;
  w.gateway.charge = async (args) => {
    const state = await real(args);
    await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_quick", type: "payment_intent.payment_failed", intentId: state.intentId });
    return state;
  };
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  assert.equal(done.payment.status, "failed");
  assert.match(done.message, /link/);
  assert.equal((await Ops.call(w.ctx(), "pay.link", { token: done.link.token })).ok, true);
  assert.equal((await messages(w, "payment_link")).length, 1);
  assert.equal((await w.store.find("payments", { booking_id: made.booking.id, status: "open" })).length, 1);
});

/* ---------- whose card it is ---------- */

const cardOf = async (w, made) => w.store.get("cards", (await payment(w, made)).card_id);
const asClient = async (w, made) => ({ kind: "client", client: await w.store.get("clients", made.client.id) });

/* The demo gateway makes a new card every time. Here the same one comes back, as it does when a wallet is used again. */
function sameCard(w, pm) {
  const get = w.gateway.get;
  w.gateway.get = async (id) => {
    const state = await get(id);
    return state.card ? Object.assign(state, { card: Object.assign({}, state.card, { pm }) }) : state;
  };
}

test("guest cards: a card saved by someone who is not signed in is a guest's, and never the client's usual one", async () => {
  const w = await makeWorld();
  const visitor = await confirmed(w, "deposit");
  assert.deepEqual([(await cardOf(w, visitor)).guest, (await cardOf(w, visitor)).is_default], [true, false]);

  const own = await confirmed(w, "card", { client: visitor.client, start: T0 + 5 * DAY, signedIn: true });
  assert.deepEqual([(await cardOf(w, own)).guest, (await cardOf(w, own)).is_default], [false, true], "a guest's card does not take the place of the usual one");
  const second = await confirmed(w, "card", { client: visitor.client, start: T0 + 6 * DAY, signedIn: true });
  assert.deepEqual([(await cardOf(w, second)).guest, (await cardOf(w, second)).is_default], [false, false]);
});

test("guest cards: someone else who is signed in is a guest too, and so is the shop", async () => {
  const w = await makeWorld();
  for (const auth of [{ kind: "client", client: await makeClient(w) }, STAFF]) {
    const made = await book(w, "deposit", { unopened: true, start: T0 + (w.n + 4) * DAY });
    await Pay.open(w.ctx(auth), made.payment, made.quote);
    await finish(w, made.payment.id, "ok");
    await Pay.settle(w.ctx(await asClient(w, made)), made.payment.id);   // who asks how it went does not matter
    assert.equal((await cardOf(w, made)).guest, true, auth.kind);
  }
});

test("guest cards: a step the client opened and someone else opened after is a guest's, the other way round too", async () => {
  const w = await makeWorld();
  for (const order of [["client", "public"], ["public", "client"], ["client", "public", "client"]]) {
    const made = await book(w, "deposit", { unopened: true, start: T0 + (w.n + 4) * DAY });
    for (const who of order) await Pay.open(w.ctx(who === "client" ? await asClient(w, made) : undefined), made.payment, made.quote);
    await finish(w, made.payment.id, "ok");
    await Pay.settle(w.ctx(await asClient(w, made)), made.payment.id);
    assert.equal((await cardOf(w, made)).guest, true, order.join(", "));
  }
  const twice = await book(w, "deposit", { unopened: true, start: T0 + 40 * DAY });
  for (let n = 0; n < 2; n += 1) await Pay.open(w.ctx(await asClient(w, twice)), twice.payment, twice.quote);
  await finish(w, twice.payment.id, "ok");
  await Pay.settle(w.ctx(SYSTEM), twice.payment.id);
  assert.equal((await cardOf(w, twice)).guest, false, "the client, both times; the webhook brought the news");
});

test("guest cards: the client's own card stays theirs, and a guest's becomes theirs when they save it signed in", async () => {
  const w = await makeWorld();
  const own = await confirmed(w, "card", { signedIn: true });
  const mine = await cardOf(w, own);
  sameCard(w, mine.pm);
  const again = await confirmed(w, "card", { client: own.client, start: T0 + 5 * DAY });
  assert.equal((await cardOf(w, again)).id, mine.id);
  assert.deepEqual([(await cardOf(w, again)).guest, (await cardOf(w, again)).is_default], [false, true], "saved signed out, still theirs");

  const other = await confirmed(w, "card", { start: T0 + 6 * DAY });
  const guest = await cardOf(w, other);
  assert.equal(guest.guest, true, "the same card on another client's row is a row of its own");
  await confirmed(w, "card", { client: other.client, start: T0 + 7 * DAY, signedIn: true });
  const now = await w.store.get("cards", guest.id);
  assert.deepEqual([now.guest, now.is_default], [false, true]);
  assert.equal((await w.store.find("cards", { client_id: other.client.id })).length, 1);
});

test("guest cards: charged for their own booking, whatever it is for", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const guest = await cardOf(w, made);
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  assert.deepEqual([done.payment.status, done.payment.card_id], ["succeeded", guest.id]);
  const tip = await Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 900, booking_id: made.booking.id });
  assert.equal(tip.payment.status, "succeeded");

  const later = await confirmed(w, "later", { start: T0 + 5 * DAY });
  w.t += 2 * DAY + MIN;
  await sweep(w);
  const hold = (await w.store.find("payments", { booking_id: later.booking.id, kind: "hold" }))[0];
  assert.equal(hold.status, "authorized");

  const missed = await confirmed(w, "card", { start: w.t + 5 * DAY });
  const fee = await Pay.apply(w.ctx(), missed.booking, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  assert.equal(fee.payments.find((row) => row.kind === "fee_late_cancel").status, "succeeded");
});

test("guest cards: refused for anything else, by name and by way of a booking", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const guest = await cardOf(w, made);
  const other = await confirmed(w, "deposit", { client: made.client, start: T0 + 5 * DAY, signedIn: true });
  const mine = await asClient(w, made);
  const before = count(w, "charge");
  for (const auth of [mine, STAFF, { kind: "public" }]) {
    await stops("not_allowed", Pay.charge(w.ctx(auth), { kind: "balance", amountCents: 1000, booking_id: other.booking.id, card_id: guest.id }));
  }
  // Another file, or a mistake, puts it on a booking it was not saved for: nothing is charged, there or by the sweep.
  await w.store.update("bookings", other.booking.id, { card_id: guest.id });
  const done = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1000, booking_id: other.booking.id });
  assert.equal(done.payment.failure_code, "no_card");
  assert.ok(done.link, "the customer gets a link instead");
  const fee = await Pay.apply(w.ctx(), other.booking, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  assert.equal(fee.payments.find((row) => row.kind === "fee_late_cancel" && row.off_session).failure_code, "no_card");
  assert.equal(count(w, "charge"), before, "it never got to the gateway");
});

test("guest cards: an order", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const guest = await cardOf(w, made);
  const order = await w.store.insert("orders", { client_id: made.client.id, number: 7, status: "received", quote: { totalCents: 3000 } });
  const ask = async (auth) => Pay.charge(w.ctx(auth), { kind: "order", amountCents: 3000, order_id: order.id, card_id: guest.id });
  await stops("not_allowed", ask(await asClient(w, made)));
  await stops("not_allowed", ask(STAFF));
});

test("guest cards: the sweep forgets one 60 days after its booking is over, at the provider first", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit", { start: T0 + 30 * DAY });
  const own = await confirmed(w, "card", { signedIn: true, start: T0 + 5 * DAY });
  const guest = await cardOf(w, made);
  const forgotten = () => w.calls.filter((call) => call[0] === "forget").map((call) => call[1]);
  const still = async () => !!(await w.store.get("cards", guest.id));
  w.t = made.booking.end_at + 60 * DAY - MIN;
  await sweep(w);
  assert.equal(await still(), true, "a minute early");
  w.t += 2 * DAY;
  w.fail.forget = "down";
  await sweep(w);
  assert.equal(await still(), true, "the provider still has it, so we do not lose sight of it");
  w.fail.forget = null;
  assert.equal((await sweep(w)).counts["clean.cards"], 1);
  assert.equal(await still(), false);
  assert.deepEqual(forgotten(), [guest.pm, guest.pm]);
  assert.ok(await cardOf(w, own), "the client's own card is theirs to remove");
  await assert.rejects(w.demo.charge({ id: "py_after", amountCents: 1000, currency: "usd", customerId: (await w.store.get("clients", made.client.id)).customer_id, pm: guest.pm, meta: {} }), { code: "gateway" });
});

test("guest cards: one that is still needed is kept; a cancelled booking counts from the day it was cancelled", async () => {
  const w = await makeWorld();
  const cancelled = await confirmed(w, "card", { start: T0 + 200 * DAY });
  const guest = await cardOf(w, cancelled);
  const held = await confirmed(w, "deposit", { start: T0 + 5 * DAY });
  await w.store.insert("payments", { kind: "balance", mode: "saved", status: "processing", off_session: true, amount_cents: 100, booking_id: held.booking.id, card_id: (await cardOf(w, held)).id, sample: false, intent_id: "pi_waiting" });
  w.t = T0 + 70 * DAY;
  await w.store.update("bookings", cancelled.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client", fee_done: true });
  w.gateway.get = async () => ({ status: "processing", capturedCents: 0, refundedCents: 0 });
  await sweep(w);
  assert.ok(await w.store.get("cards", guest.id), "just cancelled");
  w.t += 61 * DAY;
  await sweep(w);
  assert.equal(await w.store.get("cards", guest.id), null);
  assert.ok(await cardOf(w, held), "money is still on its way from this one");
});

/* ---------- holds ---------- */

test("capture: part of a hold, once, with a receipt; more than the hold or than what is due is refused", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  const id = made.payment.id;
  assert.equal((await payment(w, made)).status, "authorized");
  assert.ok((await payment(w, made)).lapses_at > w.t);
  await stops("not_allowed", Pay.capture(w.ctx(STAFF), id, 5001));
  await stops("bad_request", Pay.capture(w.ctx(STAFF), id, undefined));
  const done = await Pay.capture(w.ctx(STAFF), id, 3000);
  assert.equal(done.payment.status, "succeeded");
  assert.equal(done.payment.captured_cents, 3000);
  assert.equal((await Pay.capture(w.ctx(STAFF), id, 3000)).payment.captured_cents, 3000, "sent again: the same");
  await stops("not_allowed", Pay.capture(w.ctx(STAFF), id, 2000));
  const receipts = await messages(w, "receipt");
  assert.equal(receipts.length, 1);
  assert.equal(receipts[0].data.cents, 3000);
  await invariants(w, "captured");
});

test("capture: a crash after the gateway took it is finished by the sweep", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  w.fail.capture = "lost";
  const done = await Pay.capture(w.ctx(STAFF), made.payment.id, 3000);
  assert.equal(done.state.status, "processing");
  plain(done.message);
  w.fail.capture = null;
  w.t += 2 * MIN;
  await sweep(w);
  assert.equal((await payment(w, made)).captured_cents, 3000);
  assert.equal((await messages(w, "receipt")).length, 1);
});

test("capture: the hold has ended", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  w.t += 8 * DAY;
  const done = await Pay.capture(w.ctx(STAFF), made.payment.id, 3000);
  assert.equal(done.payment.status, "canceled");
  plain(done.message);
  await stops("not_allowed", Pay.capture(w.ctx(STAFF), made.payment.id, 3000));
});

test("release: the hold goes, a second time changes nothing, and the shop is not alarmed", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  assert.equal((await Pay.release(w.ctx(STAFF), made.payment.id)).payment.status, "canceled");
  assert.equal((await Pay.release(w.ctx(STAFF), made.payment.id)).payment.status, "canceled");
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).status, "canceled");
  assert.equal((await alerts(w, "hold_lapsed")).length, 0);
  assert.equal((await booking(w, made)).status, "confirmed", "the booking stands");
});

test("a hold that ends by itself, or is taken on Stripe's own site, is brought in", async () => {
  const w = await makeWorld();
  const lapsed = await confirmed(w, "hold");
  const taken = await confirmed(w, "hold", { start: T0 + 5 * DAY });
  await w.demo.capture(await intentOf(w, taken.payment.id), 2500);
  await Pay.settle(w.ctx(), taken.payment.id);
  assert.equal((await payment(w, taken)).captured_cents, 2500);
  assert.equal((await messages(w, "receipt")).length, 1);
  w.t += 8 * DAY;
  await Pay.settle(w.ctx(), lapsed.payment.id);
  await Pay.settle(w.ctx(), lapsed.payment.id);
  assert.equal((await payment(w, lapsed)).status, "canceled");
  assert.equal((await alerts(w, "hold_lapsed")).length, 1);
  assert.equal((await booking(w, lapsed)).status, "confirmed");
});

/* ---------- cancelling and no-shows ---------- */

test("apply: free: the deposit goes back in full", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const out = await Pay.apply(w.ctx(), made.booking, outcome({ refundCents: 4500 }), "late_cancel", { by: "client" });
  assert.equal(out.refunds.length, 1);
  assert.equal(out.refunds[0].status, "succeeded");
  assert.equal(out.link, null);
  await Pay.apply(w.ctx(), made.booking, outcome({ refundCents: 4500 }), "late_cancel", { by: "client" });
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, 4500);
  assert.equal((await messages(w, "refund")).length, 1);
  assert.equal((await messages(w, "refund"))[0].data.cents, 4500);
  await invariants(w, "free");
});

test("apply: part of the deposit is the fee, the rest goes back, and calling it again changes nothing", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const late = outcome({ free: false, feeCents: 3000, fromDepositCents: 3000, refundCents: 1500 });
  await Promise.all([1, 2, 3].map(() => Pay.apply(w.ctx(), made.booking, late, "late_cancel", { by: "client" })));
  assert.equal((await payment(w, made)).refunded_cents, 1500);
  assert.equal((await booking(w, made)).fee_done, true);
  const sent = w.calls.filter((call) => call[0] === "refund").map((call) => call[1].id);
  assert.equal(new Set(sent).size, 1, "one refund, however often it was sent");
  assert.equal((await messages(w, "refund")).length, 1);
  assert.equal(count(w, "charge"), 0);
  await invariants(w, "part");
});

test("apply: the hold first, then the refund, then the charge", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1000, booking_id: made.booking.id });
  w.calls.length = 0;
  const fee = outcome({ free: false, feeCents: 5000, fromHoldCents: 3000, chargeCents: 2000, refundCents: 1000 });
  const out = await Pay.apply(w.ctx(), made.booking, fee, "no_show", { by: "shop" });
  assert.deepEqual(w.calls.map((call) => call[0]).filter((name) => ["capture", "cancel", "refund", "charge"].includes(name)), ["capture", "refund", "charge"]);
  const taken = out.payments.find((row) => row.kind === "fee_no_show");
  assert.equal(taken.captured_cents, 2000);
  assert.equal((await payment(w, made)).captured_cents, 3000);
  const told = await messages(w, "fee_charged");
  assert.deepEqual(told.map((row) => [row.data.cents, row.data.reason]).sort(), [[2000, "fee_no_show"], [3000, "fee_no_show"]]);
  await invariants(w, "fee");
});

test("apply: the fee is taken once, even after a crash at every step", async () => {
  for (const step of ["capture", "refund", "charge"]) {
    for (const how of ["down", "lost"]) {
      const w = await makeWorld();
      const made = await confirmed(w, "hold");
      await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1000, booking_id: made.booking.id });
      const fee = outcome({ free: false, feeCents: 5000, fromHoldCents: 3000, chargeCents: 2000, refundCents: 1000 });
      w.fail[step] = how;
      await Pay.apply(w.ctx(), made.booking, fee, "late_cancel", { by: "client" });
      assert.equal((await booking(w, made)).fee_done, true, "decided and written down");
      w.fail[step] = null;
      if (how === "down") await Pay.apply(w.ctx(), made.booking, fee, "late_cancel", { by: "client" });
      w.t += 2 * MIN;
      await sweep(w);
      await Pay.apply(w.ctx(), made.booking, fee, "late_cancel", { by: "client" });
      const rows = await Pay.forSubject(w.store, { booking_id: made.booking.id });
      const fees = rows.filter((row) => row.kind === "fee_late_cancel");
      assert.deepEqual(fees.map((row) => [row.status, row.captured_cents]), [["succeeded", 2000]], step + " " + how);
      assert.equal(rows.find((row) => row.mode === "hold").captured_cents, 3000);
      assert.equal(rows.find((row) => row.kind === "balance").refunded_cents, 1000);
      await invariants(w, step + " " + how);
    }
  }
});

test("apply: a fee that fails makes a pay link, and calling it again gives the same link", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  await useCard(w, made, "declined");
  const fee = outcome({ free: false, feeCents: 3000, chargeCents: 3000 });
  const first = await Pay.apply(w.ctx(), made.booking, fee, "late_cancel", { by: "client" });
  assert.ok(first.link.token);
  plain(first.message);
  assert.equal(first.link.payment.kind, "fee_late_cancel");
  const again = await Pay.apply(w.ctx(), made.booking, fee, "late_cancel", { by: "client" });
  assert.equal(again.link.token, first.link.token);
  assert.equal(count(w, "charge"), 1);
  assert.equal((await messages(w, "payment_link")).length, 1);

  const step = await Ops.call(w.ctx(), "pay.link.start", { token: first.link.token });
  await finish(w, step.payment.id, "ok");
  assert.equal((await Ops.call(w.ctx(), "pay.settle", { paymentId: step.payment.id, token: step.payment.token })).status, "succeeded");
  assert.equal((await messages(w, "fee_charged")).length, 1);
  assert.equal((await booking(w, made)).card_id !== (await w.store.get("payments", step.payment.id)).card_id, true, "a fee's card is not kept");
  await invariants(w, "fee by link");
});

test("apply: no card at all goes straight to a pay link", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  await w.store.update("bookings", made.booking.id, { card_id: null });
  const out = await Pay.apply(w.ctx(), made.booking, outcome({ free: false, feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  assert.ok(out.link);
  assert.equal(count(w, "charge"), 0);
});

test("apply: the hold ended before the fee could be taken from it: the card pays instead, once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  w.t += 8 * DAY;
  const fee = outcome({ free: false, feeCents: 5000, fromHoldCents: 5000 });
  await Pay.apply(w.ctx(), made.booking, fee, "no_show", { by: "shop" });
  await Pay.apply(w.ctx(), made.booking, fee, "no_show", { by: "shop" });
  w.t += 2 * MIN;
  await sweep(w);
  const fees = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.kind === "fee_no_show");
  assert.deepEqual(fees.map((row) => row.captured_cents), [5000]);
  await invariants(w, "fee from the card");
});

test("apply: never above the fee the customer agreed to, and below 50 cents nothing is charged", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  await stops("not_allowed", Pay.apply(w.ctx(), made.booking, outcome({ feeCents: 3001, chargeCents: 3001 }), "late_cancel", {}));
  assert.equal((await booking(w, made)).fee_done, false);
  await assert.rejects(Pay.apply(w.ctx(), made.booking, outcome({ feeCents: 3000, chargeCents: 2000, fromHoldCents: 2000 }), "late_cancel", {}), /more than the fee/);
  const out = await Pay.apply(w.ctx(), made.booking, outcome({ feeCents: 49, chargeCents: 49 }), "late_cancel", {});
  assert.equal(out.payments.filter((row) => row.kind === "fee_late_cancel").length, 0);
  assert.equal(count(w, "charge"), 0);
});

test("apply: a waived decision releases the hold, and no fee comes later", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  await Pay.apply(w.ctx(), made.booking, outcome({}), "no_show", { by: "shop" });
  assert.equal((await payment(w, made)).status, "canceled");
  await Pay.apply(w.ctx(), made.booking, outcome({ feeCents: 5000, chargeCents: 5000 }), "no_show", { by: "shop" });
  await stops("not_allowed", Pay.charge(w.ctx(STAFF), { kind: "fee_no_show", amountCents: 5000, booking_id: made.booking.id }));
  assert.equal(count(w, "charge"), 0);
});

test("apply: gift card money and credits go back through CoreOps.value, cash is told to the shop, and a balance link is closed", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const ids = { booking_id: made.booking.id };
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "gift", amountCents: 2000, booking_id: ids.booking_id }));
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 1000, booking_id: ids.booking_id }));
  const made2 = await w.store.tx((tx) => Pay.link(w.ctx(STAFF), tx, { kind: "balance", amountCents: 6000, booking_id: ids.booking_id }));
  const step = await Ops.call(w.ctx(), "pay.link.start", { token: made2.token });
  const out = await Pay.apply(w.ctx(), made.booking, outcome({ refundCents: 1000, returnGiftCents: 2000, returnCredit: true }), "late_cancel", { by: "shop" });
  assert.deepEqual(w.given.map((one) => [one.booking_id, one.giftCents, one.credit]), [[ids.booking_id, 2000, false], [ids.booking_id, 0, true]]);
  const gift = out.payments.find((row) => row.mode === "gift");
  assert.equal(gift.refunded_cents, 2000);
  assert.equal(out.payments.find((row) => row.mode === "cash").refunded_cents, 1000);
  assert.equal((await alerts(w, "give_back_cash"))[0].data.cents, 1000);
  assert.equal(count(w, "refund"), 0);
  assert.equal((await w.store.get("payments", step.payment.id)).status, "canceled");
  await assert.rejects(finish(w, step.payment.id, "ok"), "the link can not be paid any more");
});

test("a booking cancelled just before a crash gets its money back from the sweep; a fee is left to a person", async () => {
  const w = await makeWorld();
  const free = await confirmed(w, "deposit");
  const late = await confirmed(w, "deposit", { start: T0 + 5 * DAY });
  const shop = await confirmed(w, "deposit", { start: T0 + 6 * DAY });
  await w.store.update("bookings", free.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client" });
  w.t = T0 + 5 * DAY - HOUR;
  await w.store.update("bookings", late.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client" });
  w.t = T0 + 6 * DAY - HOUR;
  await w.store.update("bookings", shop.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "shop" });
  w.t = T0 + 10 * MIN;
  await sweep(w);
  assert.equal((await payment(w, free)).refunded_cents, 4500);
  w.t = T0 + 6 * DAY - HOUR + 10 * MIN;
  await sweep(w);
  await sweep(w);
  assert.equal((await payment(w, shop)).refunded_cents, 4500);
  assert.equal((await payment(w, late)).refunded_cents, 0);
  assert.equal((await alerts(w, "fee_undecided")).length, 1);
  await invariants(w, "after a crash");
});

test("a cancellation that was written down with its outcome is carried out by the sweep, the fee included, once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const toApply = outcome({ free: false, feeCents: 3000, chargeCents: 3000 });
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client", quote: Object.assign({}, made.quote, { toApply }) });
  await sweep(w);
  assert.equal(count(w, "charge"), 0, "whoever cancelled it is still busy");
  w.t += 6 * MIN;
  await Promise.all([sweep(w), sweep(w)]);
  await sweep(w);
  const fees = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.kind === "fee_late_cancel");
  assert.deepEqual(fees.map((row) => row.captured_cents), [3000]);
  await invariants(w, "decided before");
});

test("waive: a fee that was taken goes back, one that was not is closed", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const out = await Pay.apply(w.ctx(), made.booking, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  const fee = out.payments.find((row) => row.kind === "fee_late_cancel");
  await stops("not_allowed", Pay.waive(w.ctx(STAFF), made.payment.id));
  const done = await Pay.waive(w.ctx(STAFF), fee.id);
  assert.equal(done.payment.waived, true);
  assert.equal(done.refund.status, "succeeded");
  assert.equal((await w.store.get("payments", fee.id)).refunded_cents, 3000);
  await Pay.waive(w.ctx(STAFF), fee.id);
  assert.equal(count(w, "refund"), 1);

  const other = await confirmed(w, "card", { start: T0 + 5 * DAY });
  await useCard(w, other, "declined");
  const failed = await Pay.apply(w.ctx(), other.booking, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  await Pay.waive(w.ctx(STAFF), failed.payments.find((row) => row.status === "failed").id);
  assert.equal((await w.store.get("payments", failed.link.payment.id)).status, "canceled");
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: failed.link.token })).error.code, "expired");
  await invariants(w, "waived");
});

/* ---------- refunds ---------- */

test("refund: never more than what is left, even with several at the same time", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const ask = (cents) => Pay.refund(w.ctx(STAFF), made.payment.id, cents, "Sorry about the wait");
  const all = await Promise.allSettled([ask(3000), ask(3000), ask(2000), ask(1500)]);
  const sent = all.filter((one) => one.status === "fulfilled").reduce((sum, one) => sum + one.value.refund.amount_cents, 0);
  assert.ok(sent <= 4500 && sent >= 3000);
  for (const one of all.filter((each) => each.status === "rejected")) assert.ok(["not_allowed", "conflict"].includes(one.reason.code));
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, sent);
  assert.equal(hooks(w, "refunded"), all.filter((one) => one.status === "fulfilled").length);
  for (const cents of [0, -1, 10.5, undefined, null]) await stops("bad_request", ask(cents));
  await stops("not_allowed", ask(4501));
  await stops("not_found", Pay.refund(w.ctx(STAFF), "py_nothing", 100));
  await invariants(w, "many refunds");
});

test("refund: the row's id is the key, and the shop's own words stay out of the message", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "Ana was unhappy with the fade");
  const sent = w.calls.find((call) => call[0] === "refund")[1];
  assert.equal(sent.id, done.refund.id);
  assert.equal(done.refund.by_staff, "st_one");
  assert.equal(done.refund.reason, "Ana was unhappy with the fade");
  assert.ok(!JSON.stringify(await messages(w, "refund")).includes("unhappy"));
});

test("refund: the gateway refuses: the amount is given back to what is left, and the shop is told", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  w.fail.refund = "refuse";
  const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  assert.equal(done.refund.status, "failed");
  plain(done.message);
  assert.equal(done.payment.refunded_cents, 0);
  assert.equal(hooks(w, "refunded"), 0);
  assert.equal((await messages(w, "refund")).length, 0);
  assert.equal((await alerts(w, "refund_failed")).length, 1);
  w.fail.refund = null;
  assert.equal((await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "x")).refund.status, "succeeded");
});

test("refund: the answer is lost: the money stays reserved, and the sweep finishes it once, even days later", async () => {
  for (const [how, wait] of [["lost", 2 * MIN], ["down", 2 * MIN], ["lost", 2 * DAY], ["down", 2 * DAY]]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    w.fail.refund = how;
    const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 3000, "x");
    assert.equal(done.refund.status, "pending");
    plain(done.message);
    await stops("not_allowed", Pay.refund(w.ctx(STAFF), made.payment.id, 3000, "x"));
    assert.equal(hooks(w, "refunded"), 0, "not before the money really went back");
    w.fail.refund = null;
    w.t += wait;
    await sweep(w);
    await sweep(w);
    assert.equal((await w.store.get("refunds", done.refund.id)).status, "succeeded", how + " " + wait);
    assert.equal(hooks(w, "refunded"), 1);
    await invariants(w, "lost refund");
  }
});

test("refund: a day later the gateway has forgotten our id, and the money still goes back only once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  w.fail.refund = "lost";
  await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  w.fail.refund = null;
  // After a day the same id is a new refund.
  await w.demo.forgetKeys();
  w.t += DAY;
  await sweep(w);
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, 1000);
  assert.equal((await w.store.find("refunds", { status: "succeeded" })).length, 1);
  await invariants(w, "forgotten");
});

test("refund: only a payment that went through; cash and gift cards never reach the gateway", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await stops("not_allowed", Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x"));
  const held = await confirmed(w, "hold", { start: T0 + 5 * DAY });
  await stops("not_allowed", Pay.refund(w.ctx(STAFF), held.payment.id, 1000, "x"));
  const cash = await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 2000, booking_id: held.booking.id }));
  const gift = await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "gift", amountCents: 2000, booking_id: held.booking.id }));
  assert.equal((await Pay.refund(w.ctx(STAFF), cash.id, 500, "x")).refund.status, "succeeded");
  assert.equal((await Pay.refund(w.ctx(STAFF), gift.id, 2000, "x")).refund.status, "succeeded");
  assert.equal(w.given.length, 1);
  assert.equal(count(w, "refund"), 0);
  assert.equal(hooks(w, "refunded"), 2);
});

test("a refund and a dispute made on Stripe's own site are brought in once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const intentId = await intentOf(w, made.payment.id);
  await w.demo.refund({ id: "rf_elsewhere", intentId, amountCents: 1200, reason: "dashboard" });
  await Pay.settle(w.ctx(), made.payment.id);
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await payment(w, made)).refunded_cents, 1200);
  const rows = await w.store.find("refunds", {});
  assert.equal(rows.length, 1);
  assert.equal(rows[0].amount_cents, 1200);
  assert.equal(hooks(w, "refunded"), 1);
  await stops("not_allowed", Pay.refund(w.ctx(STAFF), made.payment.id, 4000, "x"));
  await Pay.refund(w.ctx(STAFF), made.payment.id, 3300, "x");
  await w.demo.dispute(intentId);
  await Pay.settle(w.ctx(), made.payment.id);
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await payment(w, made)).disputed, true);
  assert.equal((await alerts(w, "dispute")).length, 1);
  await invariants(w, "dashboard");
});

test("refunded on Stripe's own site while ours is refused for that reason: both sides agree afterwards", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await w.demo.refund({ id: "rf_elsewhere", intentId: await intentOf(w, made.payment.id), amountCents: 4500, reason: "dashboard" });
  const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "x");
  assert.equal(done.refund.status, "failed");
  assert.equal((await payment(w, made)).refunded_cents, 4500);
  await invariants(w, "both");
});

/* ---------- a refund the bank sends back days later ---------- */

/* What Stripe tells, in the two kinds it has for it. */
let told = 0;
const tellUs = async (w, id, type, eventId) => Ops.call(w.ctx(SYSTEM), "sys.event", { id: eventId || "evt_late_" + (told += 1), type: type || "refund.failed", intentId: await intentOf(w, id) });
const moneyOf = async (w, id) => { const row = await w.store.get("payments", id); return [row.captured_cents - row.refunded_cents, row.refunded_cents, row.goodwill_cents]; };

test("sent back: the money is with the shop again, and the shop is told once, whatever the events do", async () => {
  for (const order of [["refund.updated", "refund.failed"], ["refund.failed", "refund.updated"], ["refund.failed"], ["refund.updated"], ["charge.refund.updated"]]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "x");
    assert.equal(done.refund.status, "succeeded");
    w.t += 5 * DAY;
    await w.demo.failRefund(done.refund.refund_ref);
    for (const type of order) await Promise.all([1, 2, 3].map(() => tellUs(w, made.payment.id, type)));
    for (let n = 0; n < 10; n += 1) await tellUs(w, made.payment.id, order[0], "evt_the_same");
    await sweep(w);
    await settleAsPage(w, made);
    const row = await w.store.get("refunds", done.refund.id);
    assert.deepEqual([row.status, row.refund_ref], ["failed", done.refund.refund_ref], order.join());
    assert.deepEqual(await moneyOf(w, made.payment.id), [4500, 0, 0]);
    assert.equal((await payment(w, made)).status, "succeeded");
    const said = await alerts(w, "refund_returned");
    assert.deepEqual(said.map((one) => one.data.cents), [4500]);
    assert.equal((await alerts(w, "refund_failed")).length, 0);
    assert.equal(count(w, "refund"), 1, "nothing is sent again by itself");
    assert.equal(hooks(w, "refunded"), 1);
    assert.equal((await w.store.find("refunds", {})).length, 1);
    await invariants(w, "sent back");
  }
});

test("sent back: the words for the shop say what happened and what to do, and never to give a disputed payment back", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const first = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  await w.demo.failRefund(first.refund.refund_ref);
  await tellUs(w, made.payment.id);
  await sweep(w);
  const mail = w.sent.filter((one) => one.to === "owner@example.com").pop();
  plain(mail.text);
  assert.match(mail.subject + mail.text, /did not arrive/i);
  assert.match(mail.text, /cash|by hand/);
  assert.match(mail.text, /\$10\b/);

  const second = await Pay.refund(w.ctx(STAFF), made.payment.id, 2000, "x", { stillOwed: false });
  await w.demo.dispute(await intentOf(w, made.payment.id));
  await w.demo.failRefund(second.refund.refund_ref, "charge_for_pending_refund_disputed");
  await tellUs(w, made.payment.id);
  assert.deepEqual([(await alerts(w, "refund_returned")).length, (await alerts(w, "refund_disputed")).map((one) => one.data.cents)], [1, [2000]]);
  await sweep(w);
  const other = w.sent.filter((one) => one.to === "owner@example.com" && /20/.test(one.text)).pop();
  assert.match(other.text, /Do not give/);
  await invariants(w, "disputed");
});

test("sent back: the event is there before our own answer", async () => {
  for (const type of ["refund.updated", "refund.failed"]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    const send = w.gateway.refund;
    w.gateway.refund = async (args) => {
      const answer = await send(args);
      await w.demo.failRefund(answer.refundRef);
      await tellUs(w, made.payment.id, type);
      return answer;
    };
    const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 3000, "x");
    assert.equal(done.refund.status, "failed");
    plain(done.message);
    assert.deepEqual(await moneyOf(w, made.payment.id), [4500, 0, 0]);
    assert.equal((await alerts(w, "refund_failed")).length + (await alerts(w, "refund_returned")).length, 1);
    assert.equal((await messages(w, "refund")).length, 0, "the customer is not told that money is coming");
    assert.equal(hooks(w, "refunded"), 0);
    await tellUs(w, made.payment.id);
    await sweep(w);
    assert.equal((await w.store.find("refunds", {})).length, 1);
    await invariants(w, "event first");
  }
});

test("the event about a new refund is there before our own answer: one row, told once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const send = w.gateway.refund;
  w.gateway.refund = async (args) => {
    const answer = await send(args);
    await tellUs(w, made.payment.id, "refund.created");
    return answer;
  };
  const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 3000, "x");
  assert.deepEqual([done.refund.status, done.message], ["succeeded", null]);
  assert.equal((await w.store.find("refunds", {})).length, 1);
  assert.deepEqual([hooks(w, "refunded"), (await messages(w, "refund")).length], [1, 1]);
  await invariants(w, "event of our own");
});

test("sent back: a refund made on Stripe's own site, known here before or not", async () => {
  for (const known of [true, false]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    const { refundRef } = await w.demo.refund({ id: "rf_elsewhere", intentId: await intentOf(w, made.payment.id), amountCents: 1200, reason: "dashboard" });
    if (known) {
      await tellUs(w, made.payment.id, "refund.created");
      assert.deepEqual(await moneyOf(w, made.payment.id), [3300, 1200, 0]);
    }
    await w.demo.failRefund(refundRef);
    for (const type of ["refund.failed", "refund.updated", "refund.created"]) await tellUs(w, made.payment.id, type);
    assert.deepEqual(await moneyOf(w, made.payment.id), [4500, 0, 0]);
    const rows = await w.store.find("refunds", {});
    assert.deepEqual(rows.map((row) => [row.status, row.amount_cents, row.reason, row.refund_ref]), [["failed", 1200, "made_at_provider", refundRef]]);
    assert.equal((await alerts(w, "refund_returned")).length, 1);
    assert.equal(hooks(w, "refunded"), known ? 1 : 0);
    await invariants(w, "dashboard, sent back");
  }
});

test("sent back: one of two, each with its own part of what is not owed again", async () => {
  for (const which of [0, 1]) {
    const w = await makeWorld();
    const made = await paidVisit(w);
    const early = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
    await w.store.update("bookings", made.booking.id, { status: "done" });
    const late = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
    assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], [[2000, 1000], 1000]);
    await w.demo.failRefund([early, late][which].refund.refund_ref);
    await tellUs(w, made.payment.id);
    assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], which === 0 ? [[1000, 1000], 0] : [[1000, 0], 1000]);
    assert.deepEqual((await w.store.find("refunds", {}, { order: "created_at" })).map((row) => row.status).sort(), ["failed", "succeeded"]);
    await invariants(w, "one of two");
  }
});

test("sent back: a refund made on Stripe's own site after the visit takes its own part back too", async () => {
  const w = await makeWorld();
  const made = await paidVisit(w, "done");
  const { refundRef } = await w.demo.refund({ id: "rf_elsewhere", intentId: await intentOf(w, made.payment.id), amountCents: 800, reason: "dashboard" });
  await tellUs(w, made.payment.id, "refund.created");
  assert.deepEqual(await back(w, made.payment.id), [800, 800]);
  await w.demo.failRefund(refundRef);
  await tellUs(w, made.payment.id);
  assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], [[0, 0], 0]);
});

test("a refund that is on its way is not one that failed: it arrives, or the sweep finds out that it did not", async () => {
  const w = await makeWorld();
  w.demo.slowRefunds(true);
  const made = await confirmed(w, "deposit");
  const one = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  const two = await Pay.refund(w.ctx(STAFF), made.payment.id, 1500, "x");
  assert.deepEqual([one.refund.status, one.message, two.refund.status], ["pending", null, "pending"]);
  for (const type of ["refund.created", "refund.updated"]) await tellUs(w, made.payment.id, type);
  await sweep(w);
  assert.deepEqual(await moneyOf(w, made.payment.id), [2000, 2500, 0]);
  assert.equal((await alerts(w, "refund_returned")).length, 0);
  // Neither event gets here.
  await w.demo.passRefund(one.refund.refund_ref);
  await w.demo.failRefund(two.refund.refund_ref);
  w.t += DAY;
  await sweep(w);
  assert.deepEqual([(await w.store.get("refunds", one.refund.id)).status, (await w.store.get("refunds", two.refund.id)).status], ["succeeded", "failed"]);
  assert.deepEqual(await moneyOf(w, made.payment.id), [3500, 1000, 0]);
  assert.deepEqual([(await alerts(w, "refund_returned")).length, hooks(w, "refunded"), (await messages(w, "refund")).length], [1, 2, 2]);
  await invariants(w, "on its way");
});

test("sent back while our answer was lost: the sweep does not send it a second time, not even when the gateway forgot our id", async () => {
  for (const wait of [2 * MIN, 2 * DAY]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    w.fail.refund = "lost";
    const lost = await Pay.refund(w.ctx(STAFF), made.payment.id, 3000, "x");
    w.fail.refund = null;
    const { refunds } = await w.demo.get(await intentOf(w, made.payment.id));
    assert.deepEqual(refunds.map((row) => row.refundId), [lost.refund.id]);
    await w.demo.failRefund(refunds[0].refundRef);
    await w.demo.forgetKeys();
    w.t += wait;
    await sweep(w);
    await sweep(w);
    assert.equal(count(w, "refund"), 1);
    assert.equal((await w.store.get("refunds", lost.refund.id)).status, "failed");
    assert.deepEqual(await moneyOf(w, made.payment.id), [4500, 0, 0]);
    assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, 0);
    await invariants(w, "lost and sent back");
  }
});

test("sent back: nothing gives it back a second time by itself, and the owner still can", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const free = outcome({ refundCents: 4500 });
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client", quote: Object.assign({}, made.quote, { toApply: free }) });
  await Pay.apply(w.ctx(), made.booking, free, "late_cancel", { by: "client" });
  const [refund] = await w.store.find("refunds", {});
  w.t += 3 * DAY;
  await w.demo.failRefund(refund.refund_ref);
  await tellUs(w, made.payment.id);
  // The shop may have given the cash by now. Cancelled again, asked for again, swept: no card refund.
  await Pay.apply(w.ctx(), made.booking, free, "late_cancel", { by: "client" });
  await stops("not_allowed", Pay.refund(w.ctx(), made.payment.id, 4500, "order_cancelled"));
  w.t += HOUR;
  await sweep(w);
  assert.equal(count(w, "refund"), 1);
  const again = await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "asked for another try", { stillOwed: false });
  assert.equal(again.refund.status, "succeeded");
  assert.equal(count(w, "refund"), 2);
  await invariants(w, "given back once more by a person");

  const other = await confirmed(w, "card", { start: T0 + 5 * DAY });
  const out = await Pay.apply(w.ctx(), other.booking, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  const fee = out.payments.find((row) => row.kind === "fee_late_cancel");
  const waived = await Pay.waive(w.ctx(STAFF), fee.id);
  await w.demo.failRefund(waived.refund.refund_ref);
  await tellUs(w, fee.id);
  assert.equal((await Pay.waive(w.ctx(STAFF), fee.id)).refund, null);
  assert.equal(count(w, "refund"), 3);
  assert.deepEqual(await moneyOf(w, fee.id), [3000, 0, 0]);
});

test("sent back: a part of it leaves the rest to go back when the visit is cancelled", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const part = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  await w.demo.failRefund(part.refund.refund_ref);
  await tellUs(w, made.payment.id);
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "shop" });
  await Pay.apply(w.ctx(), made.booking, outcome({ refundCents: 4500 }), "late_cancel", { by: "shop" });
  // The $10 was given by hand or will be: the shop was told so.
  assert.deepEqual(await moneyOf(w, made.payment.id), [1000, 3500, 3500]);
  await invariants(w, "the rest");
});

test("sent back: news that is older than what we know changes nothing", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const done = await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "x");
  const old = await w.demo.get(await intentOf(w, made.payment.id));
  await w.demo.failRefund(done.refund.refund_ref);
  await tellUs(w, made.payment.id);
  const get = w.gateway.get;
  w.gateway.get = async () => old;   // read before the bank said no, and here only now
  await tellUs(w, made.payment.id, "charge.refunded");
  w.gateway.get = get;
  assert.deepEqual(await moneyOf(w, made.payment.id), [4500, 0, 0]);
  assert.equal((await w.store.find("refunds", {})).length, 1);
});

/* ---------- a tip of its own, and money that is on its way when a visit is cancelled ---------- */

/* The visit is off, the way ops-book.js writes it, and what that means for the money. */
async function cancelled(w, made, by) {
  const row = await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: by || "client" });
  await w.store.release(row.id);
  const said = Engine.cancelOutcome(row, await Pay.forSubject(w.store, { booking_id: row.id }), w.t, w.config, by || "client");
  return { said, done: await Pay.apply(w.ctx(), row, said, "late_cancel", { by: by || "client" }) };
}
/* What the shop still has, for each kind of payment. */
const kept = async (w, made) => {
  const out = {};
  for (const row of await Pay.forSubject(w.store, { booking_id: made.booking.id })) if (row.captured_cents) out[row.kind] = (out[row.kind] || 0) + row.captured_cents - row.refunded_cents;
  return out;
};
const cashTip = (w, made, cents) => w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "tip", mode: "cash", amountCents: cents, tipCents: cents, booking_id: made.booking.id }));

test("a tip of its own goes back with a cancelled visit, whatever the fee is, and the sentence says the whole sum", async () => {
  for (const late of [false, true]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    const extra = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1500, booking_id: made.booking.id });
    w.t += 1000;
    await Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 900, booking_id: made.booking.id });
    w.t += 1000;
    await cashTip(w, made, 300);
    if (late) w.t = made.booking.start_at - HOUR;
    const { said } = await cancelled(w, made);
    // Paid: 45 + 15, and tips of 9 and 3. The late fee is 45.
    assert.deepEqual([said.feeCents, said.refundCents], late ? [4500, 2700] : [0, 7200]);
    assert.ok(said.sentence.includes(late ? "$27" : "$72"), said.sentence);
    const left = await kept(w, made);
    assert.equal(left.tip, 0, "both tips went back");
    assert.equal(left.deposit + left.balance, late ? 4500 : 0);
    assert.deepEqual((await alerts(w, "give_back_cash")).map((one) => one.data.cents), [300]);
    assert.equal(extra.payment.status, "succeeded");
    await invariants(w, "tips");
  }
});

test("a visit nobody came to keeps its tip, and money for the visit never comes out of it", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1500, booking_id: made.booking.id });
  w.t += 1000;
  await Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 900, booking_id: made.booking.id });
  const row = await w.store.update("bookings", made.booking.id, { status: "no_show" });
  const said = Engine.noShowOutcome(row, await Pay.forSubject(w.store, { booking_id: row.id }), w.config);
  assert.deepEqual([said.feeCents, said.refundCents], [4500, 1500]);
  await Pay.apply(w.ctx(), row, said, "fee_no_show", { by: "client" });
  const left = await kept(w, made);
  assert.deepEqual([left.tip, left.deposit + left.balance], [900, 4500]);
});

test("a tip that comes in after the visit was cancelled goes back too", async () => {
  // The answer about the saved card was lost.
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  w.fail.charge = "lost";
  await Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 900, booking_id: made.booking.id });
  const { said } = await cancelled(w, made);
  assert.equal(said.refundCents, 4500, "nobody knows of the tip yet");
  w.fail = {};
  w.t += 2 * MIN;
  await sweep(w);
  await sweep(w);
  assert.deepEqual(await kept(w, made), { deposit: 0, tip: 0 });
  await invariants(w, "late tip");

  // Paid through its link, and the page has not said so.
  const other = await confirmed(w, "deposit", { start: T0 + 6 * DAY });
  const link = await w.store.tx((tx) => Pay.link(w.ctx(STAFF), tx, { kind: "tip", amountCents: 700, tipCents: 700, booking_id: other.booking.id }));
  await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  await finish(w, link.payment.id, "ok");
  await cancelled(w, other);
  await sweep(w);
  assert.deepEqual(await kept(w, other), { deposit: 0, tip: 0 });

  // After a visit that is over it is as welcome as ever.
  const done = await confirmed(w, "deposit", { start: T0 + 7 * DAY });
  await w.store.update("bookings", done.booking.id, { status: "done" });
  const thanks = await w.store.tx((tx) => Pay.link(w.ctx(STAFF), tx, { kind: "tip", amountCents: 700, tipCents: 700, booking_id: done.booking.id }));
  await Ops.call(w.ctx(), "pay.link.start", { token: thanks.token });
  await finish(w, thanks.payment.id, "ok");
  await Pay.settle(w.ctx(), thanks.payment.id);
  assert.deepEqual(await kept(w, done), { deposit: 4500, tip: 700 });
  await invariants(w, "tips after the visit");
});

test("a hold that was being taken for the visit when it was cancelled: the customer pays the fee and nothing else", async () => {
  for (const late of [false, true]) {
    const w = await makeWorld();
    const made = await confirmed(w, "hold");
    w.fail.capture = "lost";
    assert.equal((await Pay.capture(w.ctx(STAFF), made.payment.id, 3000)).payment.status, "authorized");
    if (late) w.t = made.booking.start_at - HOUR;
    w.fail = {};
    await cancelled(w, made);
    w.t += 2 * MIN;
    await sweep(w);
    await sweep(w);
    const rows = await Pay.forSubject(w.store, { booking_id: made.booking.id });
    assert.equal(rows.reduce((sum, row) => sum + row.captured_cents - row.refunded_cents, 0), late ? 5000 : 0);
    await invariants(w, "taken and cancelled");
  }
});

test("a charge that was on its way when the visit was cancelled and is declined: nobody is asked to pay for it", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await useCard(w, made, "declined");
  w.fail.charge = "down";
  await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client" });
  w.fail = {};
  w.t += 2 * MIN;
  await sweep(w);
  const rows = await Pay.forSubject(w.store, { booking_id: made.booking.id });
  assert.deepEqual(rows.map((row) => row.kind + " " + row.status).sort(), ["balance failed", "deposit succeeded"]);
  assert.equal((await messages(w, "payment_link")).length, 0);
});

test("waive: a fee that was paid through its link a moment earlier goes back", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  await useCard(w, made, "declined");
  await Pay.apply(w.ctx(), await booking(w, made), outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  const open = (await w.store.find("payments", { booking_id: made.booking.id, kind: "fee_late_cancel", status: "open" }))[0];
  const { token } = await Ops.token(w.ctx(), "pay", open);
  await Ops.call(w.ctx(), "pay.link.start", { token });
  await finish(w, open.id, "ok");
  await Pay.waive(w.ctx(STAFF), open.id);
  await sweep(w);
  assert.deepEqual(await moneyOf(w, open.id), [0, 3000, 3000]);
  await invariants(w, "paid and waived");
});

test("waive: a link for the fee that the bank is still thinking about goes back when it goes through", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  await useCard(w, made, "declined");
  const out = await Pay.apply(w.ctx(), await booking(w, made), outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  const link = out.link.payment;
  await Ops.call(w.ctx(), "pay.link.start", { token: out.link.token });
  await w.store.update("payments", link.id, { status: "processing" });
  await Pay.waive(w.ctx(STAFF), out.payments.find((row) => row.status === "failed").id);
  await finish(w, link.id, "ok");
  await tellUs(w, link.id, "payment_intent.succeeded");
  await sweep(w);
  assert.deepEqual(await moneyOf(w, link.id), [0, 3000, 3000]);
  await invariants(w, "waived while it was processing");
});

test("a charge we had given up on turns out to have worked, after the visit was paid in cash: the shop hears of it", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  let intentId = null;
  w.gateway.charge = async (args) => {
    intentId = (await w.demo.charge(args)).intentId;
    throw Object.assign(new Error("the answer was lost"), { code: "gateway", status: 0 });
  };
  const lost = (await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id })).payment;
  w.t += DAY;
  await sweep(w);
  assert.deepEqual([(await w.store.get("payments", lost.id)).status, (await alerts(w, "charge_unknown")).length], ["failed", 1]);
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 4500, booking_id: made.booking.id }));
  for (let n = 0; n < 2; n += 1) await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_found_" + n, type: "payment_intent.succeeded", intentId });
  assert.equal((await w.store.get("payments", lost.id)).status, "succeeded");
  assert.deepEqual((await alerts(w, "overpaid")).map((one) => one.data.cents), [4500]);
});

test("a payment the customer disputed is never refunded as well, and the shop is told not to", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const more = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1500, booking_id: made.booking.id });
  await w.demo.dispute(await intentOf(w, made.payment.id));
  await tellUs(w, made.payment.id, "charge.dispute.created");
  await stops("not_allowed", Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x", { stillOwed: false }));
  await cancelled(w, made, "shop");
  assert.equal((await w.store.find("refunds", { payment_id: made.payment.id })).length, 0);
  assert.deepEqual(await moneyOf(w, more.payment.id), [0, 1500, 1500]);
  assert.deepEqual((await alerts(w, "refund_disputed")).map((one) => one.data.cents), [4500]);
});

/* ---------- mail people may stop ---------- */

test("messages: the mail service hears which one it is, so only what may be stopped carries the header for it", async () => {
  const { makeMail } = await import("../server/mail.mjs");
  const w = await makeWorld();
  const made = await paidVisit(w, "done");
  const wire = [];
  const mail = makeMail({ RESEND_API_KEY: "re_made_up", MAIL_FROM: "Shop <shop@example.com>" }, {
    replyTo: "shop@example.com", siteUrl: "https://example.com",
    fetch: async (url, options) => { wire.push(JSON.parse(options.body)); return new Response("{}", { status: 200 }); }
  });
  const ctx = w.ctx(SYSTEM);
  ctx.mail = mail;
  const ids = { booking_id: made.booking.id, client_id: made.client.id };
  await w.store.tx((tx) => Ops.say(ctx, tx, "come_back", ids, { once: "come_back:x", data: { service: "cut" } }));
  await w.store.tx((tx) => Ops.say(ctx, tx, "receipt", Object.assign({ payment_id: made.payment.id }, ids), { once: "receipt:x", data: { cents: 4500, reason: "balance" } }));
  assert.deepEqual((await Ops.call(ctx, "sys.sweep", {})).failed, []);
  const sent = {};
  for (const row of await w.store.find("messages", { booking_id: made.booking.id, status: "sent" })) sent[row.template] = wire.filter((one) => one.to.includes(made.client.email) || one.to === made.client.email);
  assert.ok(sent.come_back && sent.receipt, JSON.stringify((await w.store.find("messages", {})).map((row) => [row.template, row.status, row.error])));
  const stoppable = wire.filter((one) => one.headers && one.headers["List-Unsubscribe"]);
  assert.equal(stoppable.length, 1);
  const receipts = wire.filter((one) => /receipt/i.test(one.subject));
  assert.ok(receipts.length >= 1 && receipts.every((one) => !one.headers), JSON.stringify(wire.map((one) => [one.subject, one.headers])));
  assert.ok(!/receipt/i.test(stoppable[0].subject));
});

/* ---------- given back after it was over: not owed again ---------- */

const back = async (w, id) => { const row = await w.store.get("payments", id); return [row.refunded_cents, row.goodwill_cents]; };
const owed = async (w, made) => globalThis.CoreEngine.due(await booking(w, made), await Pay.forSubject(w.store, { booking_id: made.booking.id })).dueCents;

/* A visit of $90 that is paid: half when booking, half in cash on the day. */
async function paidVisit(w, status) {
  const made = await confirmed(w, "deposit", { start: T0 + 4 * DAY + w.n * 60 * MIN });
  const cash = await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 4500, booking_id: made.booking.id }));
  if (status) await w.store.update("bookings", made.booking.id, { status });
  assert.equal(await owed(w, made), 0);
  return Object.assign(made, { cash });
}

test("goodwill: a refund counts as not paid until the visit is over, and not from then on", async () => {
  const w = await makeWorld();
  for (const status of [null, "arrived", "done", "no_show", "cancelled"]) {
    const over = status !== null && status !== "arrived";
    const made = await paidVisit(w, status);
    await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
    await Pay.refund(w.ctx(STAFF), made.payment.id, 500, "x");
    await Pay.refund(w.ctx(STAFF), made.cash.id, 4500, "x");
    assert.deepEqual([await back(w, made.payment.id), await back(w, made.cash.id)], over ? [[1500, 1500], [4500, 4500]] : [[1500, 0], [4500, 0]], String(status));
    assert.equal(await owed(w, made), over ? 0 : 6000, String(status));
  }
  // Some before the visit, some after it: only the first part is owed.
  const made = await paidVisit(w);
  await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  await w.store.update("bookings", made.booking.id, { status: "done" });
  await Pay.refund(w.ctx(STAFF), made.payment.id, 3500, "x");
  assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], [[4500, 3500], 1000]);
  await invariants(w, "goodwill");
});

test("goodwill: the owner may say that it is still owed", async () => {
  const w = await makeWorld();
  const made = await paidVisit(w, "done");
  await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x", { stillOwed: true });
  await Pay.refund(w.ctx(STAFF), made.payment.id, 700, "x");
  assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], [[1700, 700], 1000]);
});

test("goodwill: a refund that fails takes back its own part and no other", async () => {
  const w = await makeWorld();
  const made = await paidVisit(w);
  await Pay.refund(w.ctx(STAFF), made.payment.id, 300, "x");
  // Asked for before the visit, refused after it.
  w.fail.refund = "down";
  const early = await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  assert.equal(early.refund.status, "pending");
  await w.store.update("bookings", made.booking.id, { status: "done" });
  const late = await Pay.refund(w.ctx(STAFF), made.payment.id, 2000, "x");
  assert.equal(late.refund.status, "pending");
  assert.deepEqual(await back(w, made.payment.id), [3300, 2000]);
  w.fail.refund = "refuse";
  w.t += 2 * MIN;
  await sweep(w);
  await sweep(w);
  assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], [[300, 0], 300]);
  assert.equal((await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x")).refund.status, "failed");
  assert.deepEqual(await back(w, made.payment.id), [300, 0]);
  w.fail.refund = null;
  await Pay.refund(w.ctx(STAFF), made.payment.id, 1000, "x");
  assert.deepEqual(await back(w, made.payment.id), [1300, 1000]);
  await invariants(w, "failed goodwill");
});

test("goodwill: a refund made on Stripe's own site counts the same way, before and after", async () => {
  const w = await makeWorld();
  const made = await paidVisit(w);
  const intentId = await intentOf(w, made.payment.id);
  const event = (id) => Ops.call(w.ctx(SYSTEM), "sys.event", { id, type: "charge.refunded", intentId });
  await w.demo.refund({ id: "rf_early", intentId, amountCents: 1200, reason: "dashboard" });
  await event("evt_1");
  assert.deepEqual(await back(w, made.payment.id), [1200, 0]);
  await w.store.update("bookings", made.booking.id, { status: "done" });
  await w.demo.refund({ id: "rf_late", intentId, amountCents: 800, reason: "dashboard" });
  await event("evt_2");
  await event("evt_2");
  assert.deepEqual([await back(w, made.payment.id), await owed(w, made)], [[2000, 800], 1200]);
  await invariants(w, "goodwill on the dashboard");
});

test("goodwill: a fee that is let go", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  await w.store.update("bookings", made.booking.id, { status: "no_show" });
  await Pay.apply(w.ctx(STAFF), await booking(w, made), outcome({ free: false, feeCents: 6000, chargeCents: 6000 }), "no_show", {});
  const fee = (await w.store.find("payments", { kind: "fee_no_show" }))[0];
  assert.equal(fee.status, "succeeded");
  await Pay.waive(w.ctx(STAFF), fee.id);
  assert.deepEqual(await back(w, fee.id), [6000, 6000]);
  await invariants(w, "a fee let go");
});

test("goodwill: an order that was picked up, with a gift card in it", async () => {
  const w = await makeWorld();
  for (const status of ["ready", "picked_up"]) {
    const quote = { ok: true, kind: "order", lines: [], totalCents: 3000, giftCents: 1000, tipCents: 0, policy: { type: "prepay" } };
    const order = await w.store.insert("orders", { number: 1, day: "2027-01-05", contact: { name: "Ana" }, status, quote, token_hash: "h" + status });
    const row = (mode, cents) => w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "order", mode, amountCents: cents, order_id: order.id }));
    const [cash, gift] = [await row("cash", 2000), await row("gift", 1000)];
    const left = async () => globalThis.CoreEngine.due(order, await Pay.forSubject(w.store, { order_id: order.id })).dueCents;
    await Pay.refund(w.ctx(STAFF), cash.id, 500, "x");
    assert.equal(await left(), 0, "a part of it: something was missing, so nobody owes it");
    await Pay.refund(w.ctx(STAFF), cash.id, 1500, "x");
    assert.equal(await left(), 0, "the gift card is still in it");
    await Pay.refund(w.ctx(STAFF), gift.id, 1000, "x");
    assert.equal(await left(), status === "ready" ? 3000 : 0, "all of it, and not picked up: it is to be paid");
    assert.deepEqual([await back(w, cash.id), await back(w, gift.id)], status === "ready" ? [[2000, 0], [1000, 0]] : [[2000, 2000], [1000, 1000]]);
  }
});

/* An order of $30, paid by card in the page. */
async function paidOrder(w, status) {
  const client = await makeClient(w);
  const quote = { ok: true, kind: "order", lines: [], subtotalCents: 3000, totalCents: 3000, giftCents: 0, tipCents: 0, policy: { type: "prepay" } };
  const order = await w.store.insert("orders", { number: ++w.n, day: "2027-01-05", client_id: client.id, contact: { name: "Ana", email: client.email }, status: "pending", hold_until: w.t + 10 * MIN, quote, token_hash: "h" + w.n });
  const row = await w.store.tx((tx) => Pay.start(w.ctx(), tx, { kind: "order", mode: "pay", amountCents: 3000, client, order_id: order.id }));
  await Pay.open(w.ctx(), row, quote);
  await finish(w, row.id, "ok");
  await Pay.settle(w.ctx(), row.id);
  if (status) await w.store.update("orders", order.id, { status });
  const due = async () => Engine.due(await w.store.get("orders", order.id), await Pay.forSubject(w.store, { order_id: order.id })).dueCents;
  assert.equal(await due(), 0);
  return { order, id: row.id, due };
}

test("still owed or not: what the owner says counts at any time, and the rule when nothing is said", async () => {
  const w = await makeWorld();
  const say = [undefined, true, false];
  // [status, in part or in full] -> what is owed again when nobody says anything
  const orders = [["received", 1000, 0], ["ready", 1000, 0], ["ready", 3000, 3000], ["picked_up", 1000, 0], ["picked_up", 3000, 0], ["cancelled", 3000, 0], ["cancelled", 1000, 0]];
  for (const [status, cents, byRule] of orders) {
    for (const stillOwed of say) {
      const one = await paidOrder(w, status);
      await Pay.refund(w.ctx(STAFF), one.id, cents, "x", { stillOwed });
      const want = stillOwed === undefined ? byRule : stillOwed ? cents : 0;
      assert.deepEqual([await one.due(), await back(w, one.id)], [want, [cents, cents - want]], "order " + [status, cents, stillOwed].join());
    }
  }
  const visits = [[null, 4500], ["arrived", 4500], ["done", 0], ["no_show", 0], ["cancelled", 0]];
  for (const [status, byRule] of visits) {
    for (const cents of [1000, 4500]) {
      for (const stillOwed of say) {
        const made = await paidVisit(w, status);
        await Pay.refund(w.ctx(STAFF), made.payment.id, cents, "x", { stillOwed });
        const want = stillOwed === undefined ? Math.min(byRule, cents) : stillOwed ? cents : 0;
        assert.deepEqual([await owed(w, made), await back(w, made.payment.id)], [want, [cents, cents - want]], "visit " + [status, cents, stillOwed].join());
      }
    }
  }
  await invariants(w, "still owed or not");
});

test("still owed or not: an order given back in full bit by bit, and when the last bit does not arrive", async () => {
  const w = await makeWorld();
  const one = await paidOrder(w, "ready");
  await Pay.refund(w.ctx(STAFF), one.id, 500, "the salsa", { stillOwed: false });
  await Pay.refund(w.ctx(STAFF), one.id, 700, "x");
  assert.equal(await one.due(), 0);
  const last = await Pay.refund(w.ctx(STAFF), one.id, 1800, "x");
  assert.deepEqual([await one.due(), await back(w, one.id)], [2500, [3000, 500]], "all but what the owner said is not owed");
  await w.demo.failRefund(last.refund.refund_ref);
  await tellUs(w, one.id);
  assert.deepEqual([await one.due(), await back(w, one.id)], [0, [1200, 1200]], "in part again, as before the last one");
  await invariants(w, "bit by bit");
});

test("still owed or not: a refund on Stripe's own site follows the rule for an order too", async () => {
  const w = await makeWorld();
  for (const [cents, want] of [[1000, 0], [3000, 3000]]) {
    const one = await paidOrder(w, "ready");
    await w.demo.refund({ id: "rf_out_" + cents, intentId: await intentOf(w, one.id), amountCents: cents, reason: "x" });
    await tellUs(w, one.id, "charge.refunded");
    assert.equal(await one.due(), want);
  }
  await invariants(w, "order on the dashboard");
});

test("a payment that came in twice and went back paid for nothing, so giving the real one back leaves it owed", async () => {
  for (const late of [false, true]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    const second = await w.store.tx((tx) => Pay.start(w.ctx(), tx, { kind: "deposit", mode: "pay", amountCents: 4500, client: made.client, booking_id: made.booking.id }));
    await Pay.open(w.ctx(), second, made.quote);
    w.cameTwice = second.id;
    if (late) await w.store.update("bookings", made.booking.id, { status: "done" });
    await finish(w, second.id, "ok");
    await Pay.settle(w.ctx(), second.id);
    assert.deepEqual([(await w.store.get("payments", second.id)).failure_code, await back(w, second.id)], ["undo", [4500, 0]]);
    await w.store.update("bookings", made.booking.id, { status: "done" });
    assert.equal(await owed(w, made), 4500, "the half that was to be paid on the day");
    await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "x", { stillOwed: true });
    assert.equal(await owed(w, made), 9000);
    await invariants(w, "came in twice");
  }
});

test("paid twice, and the owner gives one of them back after the visit: the other still counts, and only once", async () => {
  const w = await makeWorld();
  const made = await paidVisit(w);
  const twice = await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "reader", amountCents: 4500, booking_id: made.booking.id }));
  await w.store.update("bookings", made.booking.id, { status: "done" });
  await Pay.refund(w.ctx(STAFF), twice.id, 4500, "paid twice", { stillOwed: false });
  assert.deepEqual([await owed(w, made), await back(w, twice.id)], [0, [4500, 0]]);
  await Pay.refund(w.ctx(STAFF), made.payment.id, 4500, "another card", { stillOwed: true });
  assert.equal(await owed(w, made), 4500);
  await invariants(w, "paid twice");
});

/* ---------- a refund that waits for the shop's own balance ---------- */

const waitsFor = async (w, id) => (await Pay.stories(w.store, [await w.store.get("refunds", id)])).get(id);

test("a refund larger than the balance: it waits, the owner reads why, and it goes out by itself", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await w.demo.lowBalance(true);
  const done = await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "x", { asked: true });
  assert.deepEqual([done.refund.status, done.message], ["pending", "Stripe is holding this refund until your balance covers it. It goes out by itself with your next payments."]);
  assert.deepEqual(await moneyOf(w, made.payment.id), [1500, 3000, 0]);
  assert.equal((await waitsFor(w, done.refund.id)).waiting, true);
  assert.equal((await alerts(w, "refund_waiting")).length, 0, "the owner has just read it");
  const [told_] = await messages(w, "refund");
  assert.deepEqual([told_.data.cents, told_.data.waiting], [3000, true]);
  // Nothing sends it again, however long it takes, and no more than what is left can go back meanwhile.
  for (let n = 0; n < 3; n += 1) { w.t += DAY; await sweep(w); }
  assert.equal(count(w, "refund"), 1);
  await stops("not_allowed", Pay.refund(w.ctx(OWNER), made.payment.id, 1501, "x"));
  await w.demo.lowBalance(false);
  await w.demo.passRefund(done.refund.refund_ref);
  await tellUs(w, made.payment.id, "refund.updated");
  assert.deepEqual([(await w.store.get("refunds", done.refund.id)).status, (await waitsFor(w, done.refund.id)).waiting], ["succeeded", false]);
  assert.deepEqual([(await messages(w, "refund")).length, hooks(w, "refunded")], [1, 1]);
  await invariants(w, "low balance");
});

test("a refund that waits for the balance: when nobody of the shop asked for it, the owner is told, and the customer reads nothing about Stripe", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await w.demo.lowBalance(true);
  const free = outcome({ refundCents: 4500 });
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client" });
  const out = await Pay.apply(w.ctx(), made.booking, free, "late_cancel", { by: "client" });
  assert.equal(out.message, null);
  for (const type of ["refund.created", "refund.updated"]) await tellUs(w, made.payment.id, type);
  assert.deepEqual((await alerts(w, "refund_waiting")).map((one) => one.data.cents), [4500]);
  // Nor has an owner who only cancelled a visit: that answer is about the visit.
  const third = await confirmed(w, "deposit", { start: T0 + 6 * DAY });
  await w.store.update("bookings", third.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "shop" });
  await Pay.apply(w.ctx(OWNER), third.booking, outcome({ refundCents: 4500 }), "shop_cancel", { by: "shop" });
  assert.equal((await alerts(w, "refund_waiting")).length, 2);
  const other = await confirmed(w, "deposit", { start: T0 + 5 * DAY });
  assert.equal((await Pay.refund(w.ctx(), other.payment.id, 1000, "cancelled")).message, null);
  await invariants(w, "nobody asked");
});

test("a refund that waits for the balance: our answer was lost, or the event was first, and it is known all the same", async () => {
  for (const how of ["lost", "event first"]) {
    const w = await makeWorld();
    const made = await confirmed(w, "deposit");
    await w.demo.lowBalance(true);
    let id = null;
    if (how === "lost") {
      w.fail.refund = "lost";
      id = (await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "x", { asked: true })).refund.id;
      w.fail.refund = null;
      w.t += 2 * MIN;
      await sweep(w);
    } else {
      const send = w.gateway.refund;
      w.gateway.refund = async (args) => { const answer = await send(args); await tellUs(w, made.payment.id, "refund.created"); return answer; };
      const done = await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "x", { asked: true });
      id = done.refund.id;
      assert.match(done.message, /until your balance covers it/);
    }
    assert.equal((await waitsFor(w, id)).waiting, true, how);
    assert.deepEqual([(await messages(w, "refund")).length, (await w.store.find("refunds", {})).length], [1, 1]);
    await invariants(w, how);
  }
});

test("a refund that waited for the balance and gave up: the shop has the money, and nobody blames the customer's bank", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await w.demo.lowBalance(true);
  const done = await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "x");
  w.t += 45 * DAY;
  await w.demo.failRefund(done.refund.refund_ref, "insufficient_funds");
  for (const type of ["refund.updated", "refund.failed"]) await tellUs(w, made.payment.id, type);
  assert.deepEqual(await moneyOf(w, made.payment.id), [4500, 0, 0]);
  assert.deepEqual([(await alerts(w, "refund_failed")).length, (await alerts(w, "refund_returned")).length], [1, 0]);
  const story = await waitsFor(w, done.refund.id);
  assert.deepEqual([story.waiting, story.cameBack, story.why], [false, true, "insufficient_funds"]);
  await invariants(w, "gave up");
});

/* ---------- given back by hand ---------- */

const openReturns = async (w, id) => { const found = (await Pay.returns(w.store, [await w.store.get("payments", id)])).get(id); return found ? [found.cents, found.refunds.map((one) => one.cents)] : [0, []]; };

test("by hand: nothing is sent, the row says so, and what the bank sent back is dealt with", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const first = await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "x", { asked: true });
  await w.demo.failRefund(first.refund.refund_ref);
  await tellUs(w, made.payment.id);
  assert.deepEqual(await openReturns(w, made.payment.id), [3000, [3000]]);
  const hand = await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "in cash", { byHand: true });
  assert.deepEqual([hand.refund.status, hand.refund.reason, hand.message], ["succeeded", "in cash", null]);
  assert.equal((await waitsFor(w, hand.refund.id)).byHand, true);
  assert.equal(count(w, "refund"), 1, "nothing was sent to the card");
  assert.deepEqual(await moneyOf(w, made.payment.id), [1500, 3000, 0]);
  assert.deepEqual(await openReturns(w, made.payment.id), [0, []]);
  assert.equal(hooks(w, "refunded"), 2);
  assert.equal((await messages(w, "refund")).length, 1, "no email says that a bank will show it");
  // The events, the sweep and a page that settles change nothing about it.
  for (const type of ["refund.updated", "refund.failed", "charge.refunded"]) await tellUs(w, made.payment.id, type);
  w.t += DAY;
  await sweep(w);
  assert.deepEqual(await moneyOf(w, made.payment.id), [1500, 3000, 0]);
  await stops("not_allowed", Pay.refund(w.ctx(OWNER), made.payment.id, 1501, "x", { byHand: true }));
  // A visit cancelled now gets back what is left, and not a cent less.
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "shop" });
  await Pay.apply(w.ctx(OWNER), made.booking, outcome({ refundCents: 1500 }), "late_cancel", { by: "shop" });
  assert.deepEqual((await moneyOf(w, made.payment.id)).slice(0, 2), [0, 4500]);
  await invariants(w, "by hand");
});

test("by hand: not for a gift card, not for a payment the bank decides about, and in part it leaves the rest open", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const gift = await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "gift", amountCents: 1000, booking_id: made.booking.id }));
  await stops("not_allowed", Pay.refund(w.ctx(OWNER), gift.id, 1000, "x", { byHand: true }));
  const first = await Pay.refund(w.ctx(OWNER), made.payment.id, 3000, "x", { asked: true });
  await w.demo.failRefund(first.refund.refund_ref);
  await tellUs(w, made.payment.id);
  await Pay.refund(w.ctx(OWNER), made.payment.id, 1000, "x", { byHand: true });
  assert.deepEqual(await openReturns(w, made.payment.id), [2000, [2000]]);
  await w.demo.dispute(await intentOf(w, made.payment.id));
  await tellUs(w, made.payment.id, "charge.dispute.created");
  await stops("not_allowed", Pay.refund(w.ctx(OWNER), made.payment.id, 1000, "x", { byHand: true }));
});

test("sent back, then to the card once more: that one is dealt with, and what is left goes back when the visit is cancelled", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const first = await Pay.refund(w.ctx(OWNER), made.payment.id, 1000, "x", { asked: true });
  await w.demo.failRefund(first.refund.refund_ref);
  await tellUs(w, made.payment.id);
  // Refused outright: it covers nothing.
  w.fail.refund = "refuse";
  await Pay.refund(w.ctx(OWNER), made.payment.id, 1000, "x", { asked: true });
  w.fail.refund = null;
  assert.deepEqual(await openReturns(w, made.payment.id), [1000, [1000]]);
  const again = await Pay.refund(w.ctx(OWNER), made.payment.id, 1000, "x", { asked: true });
  assert.deepEqual(await openReturns(w, made.payment.id), [0, []]);
  // That one comes back too: one of them is open, not two.
  await w.demo.failRefund(again.refund.refund_ref);
  await tellUs(w, made.payment.id);
  assert.deepEqual(await openReturns(w, made.payment.id), [1000, [1000]]);
  await Pay.refund(w.ctx(OWNER), made.payment.id, 1000, "x", { byHand: true });
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "shop" });
  await Pay.apply(w.ctx(), made.booking, outcome({ refundCents: 3500 }), "late_cancel", { by: "shop" });
  assert.deepEqual((await moneyOf(w, made.payment.id)).slice(0, 2), [0, 4500]);
  await invariants(w, "once more");
});

test("by hand, with a gateway that only gives the sum: what the gateway does not know of is not taken for a refund of its own, nor the other way round", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const get = w.gateway.get;
  w.gateway.get = async (id) => { const state = Object.assign({}, await get(id)); delete state.refunds; return state; };
  await Pay.refund(w.ctx(OWNER), made.payment.id, 2000, "in cash", { byHand: true });
  await tellUs(w, made.payment.id, "charge.refunded");
  assert.deepEqual((await moneyOf(w, made.payment.id)).slice(0, 2), [2500, 2000]);
  await w.demo.refund({ id: "rf_out", intentId: await intentOf(w, made.payment.id), amountCents: 700, reason: "x" });
  for (let n = 0; n < 2; n += 1) await tellUs(w, made.payment.id, "charge.refunded");
  assert.deepEqual((await moneyOf(w, made.payment.id)).slice(0, 2), [1800, 2700]);
  // One of ours whose answer was lost, looked for days later by the sum: it is not there, so it is sent.
  w.fail.refund = "down";
  await Pay.refund(w.ctx(OWNER), made.payment.id, 500, "x", { asked: true });
  w.fail.refund = null;
  w.t += 2 * DAY;
  await sweep(w);
  assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).refundedCents, 1200);
  await invariants(w, "the sum only");
});

test("by hand, and then someone refunds the same money on Stripe's own site: the shop hears of it once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  await Pay.refund(w.ctx(OWNER), made.payment.id, 4000, "in cash", { byHand: true });
  await w.demo.refund({ id: "rf_out", intentId: await intentOf(w, made.payment.id), amountCents: 3000, reason: "x" });
  for (const type of ["charge.refunded", "refund.created", "refund.updated"]) await tellUs(w, made.payment.id, type);
  assert.deepEqual((await moneyOf(w, made.payment.id)).slice(0, 2), [0, 4500], "never more than was paid");
  assert.deepEqual((await alerts(w, "refund_twice")).map((one) => one.data.cents), [2500]);
});

/* ---------- letting go of a fee that is on its way out of a hold ---------- */

/* A no-show whose $50 is to come out of the hold, and the gateway did not say whether it did. */
async function feeUnderWay(w, how) {
  const made = await confirmed(w, "hold");
  await w.store.update("bookings", made.booking.id, { status: "no_show" });
  w.fail.capture = how;
  await Pay.apply(w.ctx(STAFF), await booking(w, made), outcome({ free: false, feeCents: 5000, fromHoldCents: 5000, releaseHold: false }), "no_show", {});
  w.fail.capture = null;
  const row = await payment(w, made);
  assert.deepEqual([row.status, row.failure_code], ["authorized", "capture_fee:5000:fee_no_show"]);
  return made;
}

test("waive: a fee that is being taken from the hold is never taken, and if it was already it goes back", async () => {
  for (const [how, cancel] of [["down", null], ["lost", null], ["down", "down"], ["lost", "down"], ["down", "lost"]]) {
    const w = await makeWorld();
    const made = await feeUnderWay(w, how);
    w.fail.cancel = cancel;
    await Pay.waive(w.ctx(OWNER), made.payment.id);
    w.fail.cancel = null;
    assert.equal((await payment(w, made)).waived, true);
    for (let n = 0; n < 3; n += 1) { w.t += 5 * MIN; await sweep(w); }
    await tellUs(w, made.payment.id, "charge.captured");
    const row = await payment(w, made);
    assert.equal(row.captured_cents - row.refunded_cents, 0, how + ", " + cancel + ": " + JSON.stringify([row.status, row.captured_cents, row.refunded_cents]));
    assert.equal(row.status, how === "lost" ? "succeeded" : "canceled");
    assert.equal((await messages(w, "fee_charged")).length, 0);
    assert.equal((await w.store.find("payments", { booking_id: made.booking.id })).length, 1, "and nothing is charged in its place");
    assert.equal((await alerts(w, "hold_lapsed")).length, 0);
    await invariants(w, "waived hold " + how + " " + cancel);
  }
});

test("waive: the sweep takes the fee at the very moment the owner lets it go", async () => {
  const w = await makeWorld();
  const made = await feeUnderWay(w, "down");
  w.t += 5 * MIN;
  const capture = w.gateway.capture;
  w.gateway.capture = async (...args) => { await Pay.waive(w.ctx(OWNER), made.payment.id); return capture(...args); };
  await sweep(w);
  w.gateway.capture = capture;
  for (let n = 0; n < 2; n += 1) { w.t += 5 * MIN; await sweep(w); }
  const row = await payment(w, made);
  assert.equal(row.captured_cents - row.refunded_cents, 0, JSON.stringify([row.status, row.captured_cents, row.refunded_cents]));
  assert.equal((await w.store.find("payments", { booking_id: made.booking.id })).length, 1);
  await invariants(w, "the same moment");
});

test("a fee whose hold had ended is charged to the card once, also when two sweeps find that out together", async () => {
  const w = await makeWorld();
  const made = await feeUnderWay(w, "down");
  await w.demo.cancel(await intentOf(w, made.payment.id));
  w.t += 5 * MIN;
  const capture = w.gateway.capture;
  let first = true;
  w.gateway.capture = async (...args) => { if (first) { first = false; await sweep(w); } return capture(...args); };
  await sweep(w);
  w.gateway.capture = capture;
  const fees = await w.store.find("payments", { booking_id: made.booking.id, kind: "fee_no_show" });
  assert.deepEqual(fees.map((row) => [row.status, row.captured_cents]), [["succeeded", 5000]]);
  await invariants(w, "two sweeps");
});

test("waive: the hold had ended and the card was next: it is not charged", async () => {
  const w = await makeWorld();
  const made = await feeUnderWay(w, "down");
  await w.demo.cancel(await intentOf(w, made.payment.id));
  const { store } = w;
  // The hold was brought in, and then the server stopped.
  const crash = w.store.tx;
  let left = 1;
  w.store.tx = (fn) => (left-- > 0 ? crash.call(store, fn) : Promise.reject(new Error("the power went out")));
  await Pay.settle(w.ctx(), made.payment.id).catch(() => {});
  w.store.tx = crash;
  assert.deepEqual([(await payment(w, made)).status, (await payment(w, made)).failure_code], ["canceled", "capture_fee:5000:fee_no_show"]);
  await Pay.waive(w.ctx(OWNER), made.payment.id);
  w.t += 5 * MIN;
  await sweep(w);
  assert.equal((await w.store.find("payments", { booking_id: made.booking.id })).length, 1);
  assert.equal(count(w, "charge"), 0);
});

/* ---------- a decline when the time to pay is over ---------- */

test("declined after the time to pay ran out: it says what is true, it is over, and the time is free", async () => {
  for (const swept of [false, true]) {
    const w = await makeWorld();
    const made = await book(w, "deposit");
    await finish(w, made.payment.id, "declined");
    const early = await settleAsPage(w, made);
    assert.deepEqual([early.status, /another card/.test(early.message)], ["open", true], "within the time there is another try");
    w.t += 11 * MIN;
    if (swept) await sweep(w);
    else await finish(w, made.payment.id, "declined");
    const late = await settleAsPage(w, made);
    assert.equal(late.status, "canceled");
    assert.equal(late.booking.status, "expired");
    for (const text of [late.message, late.failure.message]) {
      plain(text);
      assert.match(text, /time to pay ran out/i);
      assert.match(text, /nothing was charged/i);
      assert.match(text, /start again/i);
      assert.ok(!/another card|try again/i.test(text), text);
    }
    assert.equal((await w.demo.get(await intentOf(w, made.payment.id))).status, "canceled", "nobody can pay it any more");
    assert.equal((await w.store.find("reservations", { booking_id: made.booking.id, active: true })).length, 0);
    await invariants(w, "late decline");
  }
});

test("paid after a decline and after the time ran out: the money still counts", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await finish(w, made.payment.id, "declined");
  await settleAsPage(w, made);
  w.t += 11 * MIN;
  await finish(w, made.payment.id, "ok");
  assert.equal((await settleAsPage(w, made)).status, "succeeded");
  assert.equal((await booking(w, made)).status, "confirmed");
  await invariants(w, "late and paid");
});

test("a pay link that was declined keeps its next try, however old the visit's own time to pay is", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const link = await balanceLink(w, made, 9000);
  const open = await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  w.t += HOUR;
  await w.demo.finish(await intentOf(w, open.payment.id), "declined");
  const seen = await Ops.call(w.ctx(), "pay.settle", { paymentId: open.payment.id, token: open.payment.token });
  assert.deepEqual([seen.status, /another card/.test(seen.message)], ["open", true]);
});

test("a hold that is taken settles at the moment the money moves", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "hold");
  assert.equal((await payment(w, made)).settled_at, T0);
  w.t = T0 + 4 * DAY;
  const done = await Pay.capture(w.ctx(STAFF), made.payment.id, 3000);
  assert.deepEqual([done.payment.settled_at, done.payment.created_at], [T0 + 4 * DAY, T0]);
  w.t += DAY;
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await payment(w, made)).settled_at, T0 + 4 * DAY);
});

/* ---------- record ---------- */

test("record: cash and the shop's reader, with a receipt, and whole cents only", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const row = await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 5000, tipCents: 500, booking_id: made.booking.id }));
  assert.equal(row.status, "succeeded");
  assert.equal(row.captured_cents, 5000);
  assert.equal(row.client_id, made.client.id);
  assert.equal(row.by_staff, "st_one");
  assert.equal((await messages(w, "receipt")).length, 1);
  await stops("bad_request", w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 1.5, booking_id: made.booking.id })));
  await assert.rejects(w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "pay", amountCents: 100, booking_id: made.booking.id })), /mode/);
});

/* ---------- pay links ---------- */

async function balanceLink(w, made, cents) {
  return w.store.tx((tx) => Pay.link(w.ctx(STAFF), tx, { kind: "balance", amountCents: cents || 4500, booking_id: made.booking.id }));
}

test("pay link: shows the amount, what it is for and the tip choices; a tip opens the step for the new amount", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  assert.equal((await balanceLink(w, made)).payment.id, link.payment.id, "asked again: the same link");
  const shown = await Ops.call(w.ctx(), "pay.link", { token: link.token });
  assert.equal(shown.ok, true, JSON.stringify(shown));
  assert.equal(shown.payment.amountCents, 4500);
  assert.equal(shown.paid, false);
  assert.deepEqual(shown.tips, [{ percent: 15, cents: 1350 }, { percent: 18, cents: 1620 }, { percent: 20, cents: 1800 }]);
  assert.equal(shown.summary[0].cents, 4500);
  assert.match(shown.summary[0].label, new RegExp(made.booking.ref));
  assert.ok(!JSON.stringify(shown).includes(made.client.id));

  const step = await Ops.call(w.ctx(), "pay.link.start", { token: link.token, tipCents: 1620 });
  assert.equal(step.payment.amountCents, 6120);
  assert.deepEqual(step.payment.summary.map((row) => row.cents), [4500, 1620]);
  await finish(w, step.payment.id, "ok");
  const done = await Ops.call(w.ctx(), "pay.settle", { paymentId: step.payment.id, token: step.payment.token });
  assert.equal(done.status, "succeeded");
  const row = await w.store.get("payments", link.payment.id);
  assert.equal(row.captured_cents, 6120);
  assert.equal(row.tip_cents, 1620);
  assert.equal((await messages(w, "receipt")).length, 1);
  const after = await Ops.call(w.ctx(), "pay.link", { token: link.token });
  assert.equal(after.paid, true);
  plain(after.message);
  const again = await Ops.call(w.ctx(), "pay.link.start", { token: link.token, tipCents: 0 });
  assert.equal(again.payment, null);
  assert.equal(again.paid, true);
  await invariants(w, "link");
});

test("pay link: opened twice, with one tip or another, never leaves two ways to pay", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  const open = (tipCents) => Ops.call(w.ctx(), "pay.link.start", { token: link.token, tipCents });
  const seen = new Set();
  const payable = async () => {
    const id = await intentOf(w, link.payment.id);
    if (id) seen.add(id);
    let live = 0;
    for (const one of seen) if (["open", "needs_action"].includes((await w.demo.get(one)).status)) live += 1;
    return live;
  };
  const a = await open(0);
  assert.equal(await payable(), 1);
  assert.equal((await open(0)).payment.clientSecret, a.payment.clientSecret, "the same step again");
  await open(900);
  assert.equal(await payable(), 1);
  const back = await open(0);
  assert.equal(await payable(), 1);
  assert.notEqual(back.payment.clientSecret, a.payment.clientSecret);
  const racing = await Promise.all([open(500), open(700), open(500), open(0)]);
  for (const one of racing) if (!one.ok) assert.ok(["conflict", "payment_failed"].includes(one.error.code), JSON.stringify(one));
  for (const one of racing) if (one.ok) seen.add(one.payment.clientSecret.split("_secret_")[0]);
  assert.equal(await payable(), 1);
  await finish(w, link.payment.id, "ok");
  assert.equal((await open(900)).paid, true);
  await Pay.settle(w.ctx(), link.payment.id);
  let taken = 0;
  for (const one of seen) taken += (await w.demo.get(one)).capturedCents;
  assert.equal(taken, (await w.store.get("payments", link.payment.id)).captured_cents);
  await invariants(w, "two windows");
});

test("pay link: a webhook about the replaced intent does not close the link", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  const old = await intentOf(w, link.payment.id);
  await w.demo.cancel(old);
  await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_c", type: "payment_intent.canceled", intentId: old });
  assert.equal((await w.store.get("payments", link.payment.id)).status, "open");
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: link.token })).ok, true);
});

test("pay link: paid another way in the meantime, changed, too old, too large a tip, or not a link", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: link.token, tipCents: 9001 })).error.code, "bad_request");
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 1000, booking_id: made.booking.id }));
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: link.token })).error.code, "conflict");
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 3500, booking_id: made.booking.id }));
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: link.token })).paid, true);
  assert.equal((await Ops.call(w.ctx(), "pay.link", { token: "B".repeat(43) })).error.code, "not_found");
  const fresh = await balanceLink(w, await confirmed(w, "deposit", { start: T0 + 20 * DAY }));
  w.t += 7 * DAY + MIN;
  const old = await Ops.call(w.ctx(), "pay.link", { token: fresh.token });
  assert.equal(old.error.code, "expired");
  plain(old.error.message);
  await sweep(w);
  assert.equal((await w.store.get("payments", fresh.payment.id)).status, "canceled");
});

test("pay link: the shop charges the card while the customer has the link open: the link is closed first", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  const step = await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  await stops("not_allowed", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4501, booking_id: made.booking.id }));
  assert.equal((await w.store.get("payments", step.payment.id)).status, "open", "a charge that may not be made changes nothing");
  await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  assert.equal((await w.store.get("payments", step.payment.id)).status, "canceled");
  await assert.rejects(finish(w, step.payment.id, "ok"));

  // Paid on the link a second before the button was pressed: found, and not charged again.
  const other = await confirmed(w, "hold", { resource: "b" });
  const second = await balanceLink(w, other, 9000);
  const open = await Ops.call(w.ctx(), "pay.link.start", { token: second.token });
  await finish(w, open.payment.id, "ok");
  await stops("not_allowed", Pay.capture(w.ctx(STAFF), other.payment.id, 5000));
  await stops("not_allowed", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 9000, booking_id: other.booking.id }));
  assert.equal((await w.store.get("payments", open.payment.id)).status, "succeeded");

  // The gateway does not answer, so nobody knows whether the link can still be paid: no charge.
  const third = await confirmed(w, "deposit", { resource: "c" });
  await Ops.call(w.ctx(), "pay.link.start", { token: (await balanceLink(w, third)).token });
  w.fail.cancel = "down";
  await stops("conflict", Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: third.booking.id }));
  await invariants(w, "one bill");
});

test("pay link: cash at the counter ends a link for more, and paying both ways is told to the shop", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  const step = await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  const cash = (cents) => w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: cents, booking_id: made.booking.id }));
  await cash(4500);
  await finish(w, step.payment.id, "ok");
  await sweep(w);
  assert.equal((await alerts(w, "overpaid"))[0].data.cents, 4500);

  const other = await confirmed(w, "deposit", { resource: "b" });
  const open = await Ops.call(w.ctx(), "pay.link.start", { token: (await balanceLink(w, other)).token });
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "balance", mode: "cash", amountCents: 4500, booking_id: other.booking.id }));
  await sweep(w);
  assert.equal((await w.store.get("payments", open.payment.id)).status, "canceled");
  assert.equal((await alerts(w, "overpaid")).length, 1);
});

test("pay link: a new amount closes the older link", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const first = await balanceLink(w, made, 4500);
  const second = await balanceLink(w, made, 4000);
  assert.notEqual(first.payment.id, second.payment.id);
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: first.token })).error.code, "expired");
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: second.token })).ok, true);
});

test("pay link: three declines close it, the booking stands and the shop is told", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  const step = await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  for (let n = 0; n < 3; n += 1) {
    await finish(w, step.payment.id, "declined");
    await Ops.call(w.ctx(), "pay.settle", { paymentId: step.payment.id, token: step.payment.token });
  }
  assert.equal((await w.store.get("payments", link.payment.id)).status, "canceled");
  assert.equal((await booking(w, made)).status, "confirmed");
  assert.equal((await alerts(w, "link_stopped")).length, 1);
});

test("pay link: for a booking whose terms are an offer, the page shows the terms and the card is kept", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const terms = POLICIES.deposit.quote.policy;
  const sentences = { now: "You pay $45.00 now.", later: "You pay $45.00 at the visit.", cancel: "Free until the day before." };
  const offer = { dueNowCents: 9000, dueLaterCents: 0, policy: Object.assign({}, terms, { type: "prepay", sentences }) };
  await w.store.update("bookings", made.booking.id, { card_id: null, quote: Object.assign({}, made.quote, { policy: { type: "none", needsCard: false }, offer }) });
  const link = await w.store.tx((tx) => Pay.link(w.ctx(STAFF), tx, { kind: "prepay", amountCents: 9000, booking_id: made.booking.id }));
  assert.deepEqual((await Ops.call(w.ctx(), "pay.link", { token: link.token })).sentences, sentences);
  const step = await Ops.call(w.ctx(), "pay.link.start", { token: link.token });
  assert.deepEqual(step.payment.sentences, sentences);
  await finish(w, step.payment.id, "ok");
  await Pay.settle(w.ctx(), step.payment.id);
  assert.ok((await booking(w, made)).card_id);
});

test("pay link: for a pack sold at the counter; it ends when the pack is paid another way", async () => {
  const w = await makeWorld();
  const client = await makeClient(w);
  const sell = () => w.store.tx(async (tx) => {
    const purchase = await tx.insert("purchases", { client_id: client.id, contact: { name: client.name, email: client.email }, kind: "pack", detail: {}, quote: { totalCents: 20000, dueNowCents: 20000 }, hold_until: w.t + 7 * DAY });
    return Object.assign(await Pay.link(w.ctx(STAFF), tx, { kind: "pack", amountCents: 20000, purchase_id: purchase.id, client }), { purchase });
  });
  const first = await sell();
  const shown = await Ops.call(w.ctx(), "pay.link", { token: first.token });
  assert.deepEqual([shown.summary, shown.tips], [[{ label: "Your pack", cents: 20000 }], []]);
  const step = await Ops.call(w.ctx(), "pay.link.start", { token: first.token });
  await finish(w, step.payment.id, "ok");
  const done = await Ops.call(w.ctx(), "pay.settle", { paymentId: step.payment.id, token: step.payment.token });
  assert.equal(done.purchase.status, "paid");
  assert.equal((await messages(w, "receipt")).length, 1);

  const second = await sell();
  await Ops.call(w.ctx(), "pay.link.start", { token: second.token });
  await w.store.tx((tx) => Pay.record(w.ctx(STAFF), tx, { kind: "pack", mode: "cash", amountCents: 20000, purchase_id: second.purchase.id }));
  await w.store.update("purchases", second.purchase.id, { status: "paid" });
  assert.equal((await Ops.call(w.ctx(), "pay.link.start", { token: second.token })).paid, true);
  await sweep(w);
  assert.equal((await w.store.get("payments", second.payment.id)).status, "canceled");
  assert.equal((await w.store.get("purchases", second.purchase.id)).status, "paid");
  await invariants(w, "packs");
});

test("pay link: once the bill is paid in full, the other links for it end", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const link = await balanceLink(w, made);
  await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 4500, booking_id: made.booking.id });
  await sweep(w);
  assert.equal((await w.store.get("payments", link.payment.id)).status, "canceled");
});

/* ---------- plans ---------- */

async function joinPlan(w) {
  const client = await makeClient(w);
  const ctx = w.ctx();
  const quote = { ok: true, kind: "plan", dueNowCents: 8900, totalCents: 8900, policy: { type: "prepay", needsCard: true } };
  const made = await w.store.tx(async (tx) => {
    const purchase = await tx.insert("purchases", { client_id: client.id, contact: { name: client.name, email: client.email }, kind: "plan", detail: { planId: "monthly" }, quote, hold_until: w.t + 30 * MIN });
    const membership = await tx.insert("memberships", { client_id: client.id, plan_id: "monthly", purchase_id: purchase.id });
    const row = await Pay.start(ctx, tx, { kind: "plan", mode: "pay", amountCents: 8900, client, purchase_id: purchase.id });
    return { purchase, membership, payment: row };
  });
  made.handle = await Pay.open(ctx, made.payment, quote);
  made.client = client;
  return made;
}

test("plans: the first payment, a renewal counted once, and a failed one that is told once", async () => {
  const w = await makeWorld();
  const made = await joinPlan(w);
  const seen = async () => w.store.get("memberships", made.membership.id);
  assert.ok((await seen()).subscription_id);
  await finish(w, made.payment.id, "ok");
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await seen()).status, "active");
  assert.equal(w.plans[0].renewal, false);
  assert.ok(w.plans[0].invoiceId && w.plans[0].periodEnd > w.t);
  const subscriptionId = (await seen()).subscription_id;
  const event = (id, type) => Ops.call(w.ctx(SYSTEM), "sys.event", { id, type, subscriptionId });
  await event("evt_first", "invoice.paid");
  assert.equal(hooks(w, "paid"), 1, "the first invoice is the first payment");

  w.t += 32 * DAY;
  await Promise.all([event("evt_second", "invoice.paid"), event("evt_second", "invoice.paid"), event("evt_sub", "customer.subscription.updated"), sweep(w)]);
  assert.equal(hooks(w, "paid"), 2);
  assert.equal(w.plans[1].renewal, true);
  assert.notEqual(w.plans[1].invoiceId, w.plans[0].invoiceId);
  assert.equal((await w.store.find("credits", {})).length, 2);
  const rows = await Pay.forSubject(w.store, { purchase_id: made.purchase.id });
  assert.deepEqual(rows.map((row) => row.captured_cents), [8900, 8900]);
  assert.equal((await messages(w, "receipt")).length, 2);

  const client = await w.store.get("clients", made.client.id);
  await w.demo.changeSubscription(subscriptionId, { pm: await w.demo.saveCard(client.customer_id, "declined") });
  w.t += 31 * DAY;
  await event("evt_fail", "invoice.payment_failed");
  await event("evt_fail2", "invoice.payment_failed");
  assert.equal((await seen()).status, "past_due");
  assert.equal((await messages(w, "plan_failed")).length, 1);
  assert.equal((await messages(w, "plan_failed"))[0].to_email, made.client.email);
  assert.equal((await alerts(w, "plan_failed")).length, 1);
  assert.equal(hooks(w, "paid"), 2);

  // The customer puts another card on it. The provider charges the open bill, and the sweep brings it in even without a webhook.
  const setup = await w.store.tx((tx) => Pay.start(w.ctx(), tx, { kind: "card_setup", mode: "setup", client, purchase_id: made.purchase.id }));
  await Pay.open(w.ctx(), setup, null);
  await finish(w, setup.id, "ok");
  await Pay.settle(w.ctx(), setup.id);
  assert.equal(count(w, "changeSubscription"), 1);
  w.t += DAY + MIN;
  await sweep(w);
  assert.equal((await seen()).status, "active");
  assert.equal(w.plans.length, 3);

  await Pay.unsubscribe(w.ctx(), subscriptionId, { atPeriodEnd: true });
  await w.store.update("memberships", made.membership.id, { status: "stopping" });
  await event("evt_stop", "customer.subscription.updated");
  assert.equal((await seen()).status, "stopping");
  w.t += 40 * DAY;
  await sweep(w);
  assert.equal((await seen()).status, "ended");
  await invariants(w, "plan");
});

test("plans: a renewal bill that names no payment is still counted once", async () => {
  const w = await makeWorld();
  const made = await joinPlan(w);
  await finish(w, made.payment.id, "ok");
  await Pay.settle(w.ctx(), made.payment.id);
  const real = w.gateway.subscription;
  w.gateway.subscription = async (id) => {
    const sub = await real(id);
    return Object.assign({}, sub, { invoices: sub.invoices.map((one, n) => (n ? one : Object.assign({}, one, { intentId: null }))) });
  };
  w.t += 32 * DAY;
  const { subscription_id: subscriptionId } = await w.store.get("memberships", made.membership.id);
  for (const id of ["evt_a", "evt_b", "evt_c"]) await Ops.call(w.ctx(SYSTEM), "sys.event", { id, type: "invoice.paid", subscriptionId });
  assert.equal(w.plans.length, 2);
  assert.equal((await w.store.find("credits", {})).length, 2);
});

test("plans: a dispute freezes what was bought; a refund on Stripe's own site is brought in", async () => {
  const w = await makeWorld();
  const made = await joinPlan(w);
  await finish(w, made.payment.id, "ok");
  await Pay.settle(w.ctx(), made.payment.id);
  const intentId = await intentOf(w, made.payment.id);
  await w.demo.dispute(intentId);
  await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_d", type: "charge.dispute.created", intentId });
  assert.deepEqual(w.frozen, [made.purchase.id]);
  await w.demo.refund({ id: "rf_elsewhere", intentId, amountCents: 900, reason: "dashboard" });
  await sweep(w);
  for (const id of ["evt_r1", "evt_r2"]) await Ops.call(w.ctx(SYSTEM), "sys.event", { id, type: "charge.refunded", intentId });
  assert.equal((await payment(w, made)).refunded_cents, 900);
  assert.equal(hooks(w, "refunded"), 1);
  assert.equal((await w.store.find("refunds", {}))[0].reason, "made_at_provider", "how the hook knows to take back what was bought");
});

test("plans: another card for the plan is told to the provider, and the membership remembers it", async () => {
  const w = await makeWorld();
  const made = await joinPlan(w);
  await finish(w, made.payment.id, "ok");
  await Pay.settle(w.ctx(), made.payment.id);
  const ctx = w.ctx();
  const setup = await w.store.tx((tx) => Pay.start(ctx, tx, { kind: "card_setup", mode: "setup", client: made.client, purchase_id: made.purchase.id }));
  await Pay.open(ctx, setup, null);
  await finish(w, setup.id, "ok");
  await Pay.settle(ctx, setup.id);
  const row = await w.store.get("payments", setup.id);
  const membership = await w.store.get("memberships", made.membership.id);
  assert.equal(membership.card_id, row.card_id);
  assert.equal(count(w, "changeSubscription"), 1);
});

test("plans: a new card on a plan that is past due pays the open bill at once, and the next thing the client sees is an active plan", async () => {
  const w = await makeWorld();
  const made = await joinPlan(w);
  await finish(w, made.payment.id, "ok");
  await Pay.settle(w.ctx(), made.payment.id);
  const customerId = (await w.store.get("clients", made.client.id)).customer_id;
  const subscriptionId = (await w.store.get("memberships", made.membership.id)).subscription_id;
  await w.demo.changeSubscription(subscriptionId, { pm: await w.demo.saveCard(customerId, "declined") });
  w.t += 32 * DAY;
  await Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_late", type: "invoice.payment_failed", subscriptionId });
  assert.equal((await w.store.get("memberships", made.membership.id)).status, "past_due");

  const ctx = w.ctx({ kind: "client", client: made.client });
  const setup = await w.store.tx((tx) => Pay.start(ctx, tx, { kind: "card_setup", mode: "setup", client: made.client, purchase_id: made.purchase.id }));
  await Pay.open(ctx, setup, null);
  await finish(w, setup.id, "ok");
  await Promise.all([Pay.settle(ctx, setup.id), Pay.settle(w.ctx(SYSTEM), setup.id)]);
  assert.equal((await w.store.get("memberships", made.membership.id)).status, "active");
  assert.equal((await w.store.find("payments", { purchase_id: made.purchase.id, kind: "plan", status: "succeeded" })).length, 2, "the first month and the bill that was open");
  await invariants(w, "past due, then paid");
});

test("plans: a plan that costs something else than what the customer saw is never opened", async () => {
  const w = await makeWorld();
  const client = await makeClient(w);
  const ctx = w.ctx();
  const row = await w.store.tx(async (tx) => {
    const purchase = await tx.insert("purchases", { client_id: client.id, kind: "plan", detail: { planId: "monthly" }, quote: {}, hold_until: w.t + MIN });
    return Pay.start(ctx, tx, { kind: "plan", mode: "pay", amountCents: 7000, client, purchase_id: purchase.id });
  });
  await stops("payment_failed", Pay.open(ctx, row, null));
  assert.equal(count(w, "subscribe"), 0);
});

/* ---------- sys.event ---------- */

test("sys.event: a replay changes nothing, an unknown one changes nothing, and it is for the system only", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await finish(w, made.payment.id, "ok");
  const intentId = await intentOf(w, made.payment.id);
  const send = (args, auth) => Ops.call(w.ctx(auth || SYSTEM), "sys.event", args);
  const event = { id: "evt_one", type: "payment_intent.succeeded", intentId };
  assert.equal((await send(event)).known, true);
  assert.equal((await send(event)).replay, true);
  assert.ok(await w.store.get("events", "evt_one"));
  const before = JSON.stringify(await w.store.find("events", {}));
  assert.equal((await send({ id: "evt_two", type: "payment_intent.succeeded", intentId: "pi_someone_elses" })).known, false);
  assert.equal((await send({ id: "evt_three", type: "invoice.paid", subscriptionId: "sub_someone_elses" })).known, false);
  assert.equal((await send({ id: "evt_four", type: "customer.created" })).known, false);
  assert.equal(JSON.stringify(await w.store.find("events", {})), before);
  assert.equal((await send(event, { kind: "public" })).error.code, "not_allowed");
  assert.equal((await Ops.call(w.ctx(STAFF), "sys.sweep", {})).error.code, "not_allowed");
});

test("sys.event: the event is written with the result or not at all, so a failure can be sent again", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  await finish(w, made.payment.id, "ok");
  const event = { id: "evt_one", type: "payment_intent.succeeded", intentId: await intentOf(w, made.payment.id) };
  w.crashInHook = true;
  assert.equal((await Ops.call(w.ctx(SYSTEM), "sys.event", event)).error.code, "server");
  assert.equal(await w.store.get("events", "evt_one"), null);
  w.crashInHook = false;
  w.fail.get = "down";
  assert.equal((await Ops.call(w.ctx(SYSTEM), "sys.event", event)).ok, false);
  w.fail.get = null;
  assert.equal((await Ops.call(w.ctx(SYSTEM), "sys.event", event)).known, true);
  assert.equal((await booking(w, made)).status, "confirmed");
});

/* ---------- the sweep ---------- */

test("sweep: a pending booking past its time expires, one that was paid is confirmed, and the address hash is cleared", async () => {
  const w = await makeWorld();
  const left = await book(w, "deposit");
  const paid = await book(w, "deposit", { start: T0 + 5 * DAY });
  const failing = await book(w, "deposit", { start: T0 + 6 * DAY });
  await w.store.update("payments", failing.payment.id, { intent_id: "pi_gone_missing" });
  await finish(w, paid.payment.id, "ok");
  await sweep(w);
  assert.equal((await booking(w, left)).status, "pending", "not before its time");
  w.t += 10 * MIN;
  const done = await sweep(w);
  assert.equal(done.ok, true);
  assert.equal((await booking(w, left)).status, "expired");
  assert.equal((await payment(w, left)).status, "canceled");
  assert.equal((await w.demo.get(await intentOf(w, left.payment.id))).status, "canceled");
  assert.equal((await booking(w, left)).ip_hash, null);
  assert.equal((await booking(w, paid)).status, "confirmed");
  assert.equal((await booking(w, paid)).ip_hash, null);
  assert.equal((await booking(w, failing)).status, "pending", "one that can not be read does not stop the others");
  assert.equal(hooks(w, "expired"), 1);
  await Promise.all([sweep(w), sweep(w)]);
  assert.equal(hooks(w, "expired"), 1);
  assert.equal(hooks(w, "failed"), 0, "expired is told once, as expired");
  await assert.rejects(finish(w, left.payment.id, "ok"));
});

test("sweep: orders and purchases expire too", async () => {
  const w = await makeWorld();
  const ctx = w.ctx();
  const client = await makeClient(w);
  const made = await w.store.tx(async (tx) => {
    const order = await tx.insert("orders", { client_id: client.id, contact: { email: client.email }, number: 7, day: "2027-01-05", quote: { totalCents: 900, dueNowCents: 900 }, hold_until: w.t + 5 * MIN });
    const purchase = await tx.insert("purchases", { client_id: client.id, contact: { email: client.email }, kind: "gift", detail: {}, quote: {}, hold_until: w.t + 5 * MIN });
    await Pay.start(ctx, tx, { kind: "order", mode: "pay", amountCents: 900, client, order_id: order.id });
    return { order, purchase };
  });
  w.t += 5 * MIN;
  await sweep(w);
  assert.equal((await w.store.get("orders", made.order.id)).status, "expired");
  assert.equal((await w.store.get("purchases", made.purchase.id)).status, "cancelled");
  assert.equal(hooks(w, "expired"), 2);
});

test("sweep: a payment the bank is still thinking about keeps its place, then settles", async () => {
  const w = await makeWorld();
  const made = await book(w, "deposit");
  const get = w.gateway.get;
  w.gateway.get = async (id) => Object.assign(await get(id), { status: "processing" });
  const answer = await settleAsPage(w, made);
  assert.equal(answer.status, "processing");
  plain(answer.message);
  w.t += 20 * MIN;
  await sweep(w);
  assert.equal((await booking(w, made)).status, "pending");
  w.gateway.get = get;
  await finish(w, made.payment.id, "ok");
  w.t += 2 * MIN;
  await sweep(w);
  assert.equal((await booking(w, made)).status, "confirmed");
});

test("sweep: a hold that is due is placed once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "later");
  await sweep(w);
  assert.equal(count(w, "charge"), 0, "not before it is due");
  w.t = T0 + 2 * DAY;
  await Promise.all([sweep(w), sweep(w)]);
  await sweep(w);
  assert.equal(count(w, "charge"), 1);
  const hold = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).find((row) => row.kind === "hold");
  assert.equal(hold.status, "authorized");
  assert.equal(hold.mode, "hold");
  assert.equal(hold.amount_cents, 5000);
  assert.equal((await messages(w, "hold_placed")).length, 1);
  assert.equal((await booking(w, made)).hold_at, null);
  assert.equal((await Pay.capture(w.ctx(STAFF), hold.id, 5000)).payment.captured_cents, 5000);
});

test("sweep: a balance that is due is charged once", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "balance");
  w.t = T0 + 3 * DAY;
  await Promise.all([sweep(w), sweep(w)]);
  await sweep(w);
  const rows = await Pay.forSubject(w.store, { booking_id: made.booking.id });
  assert.deepEqual(rows.map((row) => [row.kind, row.captured_cents]), [["deposit", 4500], ["balance", 4500]]);
  assert.equal((await messages(w, "receipt")).length, 1);
  await invariants(w, "balance");
});

for (const [type, kind, template, at] of [["later", "hold", "hold_failed", 2 * DAY], ["balance", "balance", "balance_failed", 3 * DAY]]) {
  test("sweep: a " + kind + " that fails is told once, tried three times at most, and starts again with another card", async () => {
    const w = await makeWorld();
    const made = await confirmed(w, type, { start: T0 + 6 * DAY });
    await useCard(w, made, "declined");
    w.t = T0 + at;
    for (let n = 0; n < 48 * 4; n += 1) {
      await sweep(w);
      w.t += 15 * MIN;
    }
    assert.equal(count(w, "charge"), 3);
    const tried = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.kind === kind);
    assert.ok(tried[2].created_at - tried[1].created_at > tried[1].created_at - tried[0].created_at, "the gap grows");
    const told = await messages(w, template);
    assert.equal(told.length, 1);
    assert.equal(told[0].booking_id, made.booking.id, "which carries the manage link");
    assert.equal((await messages(w, "payment_link")).length, 0);
    assert.equal((await alerts(w, template)).length, 1);
    await useCard(w, made, "good");
    await sweep(w);
    assert.equal(count(w, "charge"), 4);
    const last = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.kind === kind).pop();
    assert.equal(last.status, kind === "hold" ? "authorized" : "succeeded");
  });
}

test("a store that runs a transaction again after a collision changes nothing about the result", async () => {
  const w = await makeWorld();
  const real = w.store.tx.bind(w.store);
  // Postgres does this: the first run is thrown away, and the function runs again.
  w.store.tx = async (fn) => {
    const spare = { hooks: w.hooks.length };
    await real(async (tx) => { await fn(tx); throw new Error("collision"); }).catch((err) => { if (err.message !== "collision") throw err; });
    w.hooks.length = spare.hooks;
    return real(fn);
  };
  const made = await book(w, "deposit");
  await w.store.update("bookings", made.booking.id, { status: "cancelled" });
  await finish(w, made.payment.id, "ok");
  assert.equal((await settleAsPage(w, made)).status, "undone");
  assert.equal(count(w, "refund"), 1);
  assert.equal((await w.store.find("refunds", {})).length, 1);
  const kept = await confirmed(w, "hold", { resource: "b" });
  await Pay.apply(w.ctx(), kept.booking, outcome({ feeCents: 5000, fromHoldCents: 3000, chargeCents: 2000 }), "no_show", { by: "shop" });
  await sweep(w);
  await invariants(w, "run twice");
});

test("sweep: messages are sent once, late ones are dropped, and failures are tried three times", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const add = (row) => w.store.insert("messages", Object.assign({ template: "receipt", to_email: "ana@example.com", data: { cents: 100 }, booking_id: made.booking.id, payment_id: made.payment.id }, row));
  const now = await add({});
  const later = await add({ send_after: w.t + HOUR });
  const signIn = await add({ template: "sign_in", booking_id: null, payment_id: null, created_at: w.t - 16 * MIN });
  const old = await add({ created_at: w.t - 3 * DAY });
  const reminder = await add({ template: "booking_reminder", payment_id: null });
  const sample = await add({ sample: true });
  await Promise.all([sweep(w), sweep(w)]);
  const status = async (row) => (await w.store.get("messages", row.id)).status;
  assert.equal(await status(now), "sent", JSON.stringify(w.logs));
  assert.equal(await status(later), "queued");
  assert.equal(await status(signIn), "dropped");
  assert.equal(await status(old), "dropped");
  assert.equal(await status(reminder), "sent");
  assert.equal(await status(sample), "held");
  assert.equal(w.sent.filter((one) => one.to === "ana@example.com").length, 2);
  const link = await add({ template: "sign_in", booking_id: null, payment_id: null, created_at: w.t - 16 * MIN, send_after: w.t - MIN, tries: 1 });
  await sweep(w);
  assert.equal(await status(link), "dropped", "tried before and now too old, however short ago the last try was");

  const gone = await add({ template: "booking_reminder", payment_id: null });
  await w.store.update("bookings", made.booking.id, { status: "cancelled", cancelled_at: w.t, cancelled_by: "client", fee_done: true });
  await sweep(w);
  assert.equal(await status(gone), "dropped");

  w.mail = { ok: false, held: "no mail service connected" };
  const held = await add({});
  await sweep(w);
  assert.equal(await status(held), "held");
  assert.equal((await w.store.get("messages", held.id)).error, "no mail service connected");
  w.mail = { ok: false, error: "try later" };
  const failing = await add({});
  for (let n = 0; n < 5; n += 1) { await sweep(w); w.t += 11 * MIN; }
  assert.equal(await status(failing), "failed");
  assert.equal((await w.store.get("messages", failing.id)).tries, 3);
});

test("sweep: a message waits for its day, however far ahead that is, and is kept for 90 days after it", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit", { start: T0 + 200 * DAY });
  const due = T0 + 199 * DAY;
  const reminder = await w.store.insert("messages", { template: "booking_reminder", booking_id: made.booking.id, to_email: "ana@example.com", data: {}, send_after: due });
  const status = async () => ((await w.store.get("messages", reminder.id)) || {}).status;
  w.t = T0 + 120 * DAY;
  await sweep(w);
  assert.equal(await status(), "queued");
  w.t = due + MIN;
  await sweep(w);
  assert.equal(await status(), "sent");
  w.t = due + 89 * DAY;
  await sweep(w);
  assert.equal(await status(), "sent", "its age counts from the day it went out");
  w.t = due + 91 * DAY;
  await sweep(w);
  assert.equal(await status(), undefined);
});

test("sweep: the card of a visitor who never finished is forgotten at the provider too, before the row goes", async () => {
  const w = await makeWorld();
  const client = await makeClient(w, { provisional: true });
  const made = await book(w, "deposit", { client });
  await finish(w, made.payment.id, "ok");
  w.t += 11 * MIN;
  // Someone else has the time when the payment comes in, so the money goes back. The card was saved.
  await w.store.update("bookings", made.booking.id, { status: "expired" });
  await w.store.release(made.booking.id);
  await confirmed(w, "card");
  await settleAsPage(w, made);
  assert.equal((await payment(w, made)).refunded_cents, 4500);
  const card = await cardOf(w, made);
  assert.ok(card);
  w.t += DAY;
  w.fail.forget = "down";
  await sweep(w);
  assert.ok(await w.store.get("clients", client.id), "tried again next time");
  w.fail.forget = null;
  await sweep(w);
  assert.equal(await w.store.get("clients", client.id), null);
  assert.equal(await w.store.get("cards", card.id), null);
  assert.equal(count(w, "forget"), 2);
});

test("sweep: tidies up provisional clients, old sessions, limiter rows and old messages, and nothing else", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "deposit");
  const visitor = await makeClient(w, { provisional: true, created_at: w.t - 2 * DAY });
  const fresh = await makeClient(w, { provisional: true });
  const buyer = await makeClient(w, { provisional: true, created_at: w.t - 2 * DAY });
  await w.store.insert("orders", { client_id: buyer.id, number: 1, status: "received" });
  await w.store.insert("sessions", { kind: "client", token_hash: "a", expires_at: w.t - 2 * DAY });
  const live = await w.store.insert("sessions", { kind: "client", token_hash: "b", expires_at: w.t + DAY });
  await w.store.insert("rate", { id: "old", window_start: w.t - 3 * DAY, count: 1 });
  await w.store.insert("messages", { template: "receipt", status: "sent", created_at: w.t - 91 * DAY });
  const recent = await w.store.insert("messages", { template: "receipt", status: "sent", created_at: w.t - 89 * DAY });
  await sweep(w);
  assert.equal(await w.store.get("clients", visitor.id), null);
  assert.ok(await w.store.get("clients", fresh.id));
  assert.ok(await w.store.get("clients", buyer.id));
  assert.ok(await w.store.get("clients", made.client.id));
  assert.deepEqual((await w.store.find("sessions", {})).map((row) => row.id), [live.id]);
  assert.equal(await w.store.get("rate", "old"), null);
  assert.deepEqual((await w.store.find("messages", { template: "receipt" })).map((row) => row.id), [recent.id]);
});

test("sweep: a card change that was left half way is closed after a day, and the booking keeps its card", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const card = (await booking(w, made)).card_id;
  const ctx = w.ctx();
  const setup = await w.store.tx((tx) => Pay.start(ctx, tx, { kind: "card_setup", mode: "setup", client: made.client, booking_id: made.booking.id }));
  await Pay.open(ctx, setup, null);
  await sweep(w);
  assert.equal((await w.store.get("payments", setup.id)).status, "open");
  w.t += DAY + MIN;
  await sweep(w);
  assert.equal((await w.store.get("payments", setup.id)).status, "canceled");
  assert.equal((await booking(w, made)).card_id, card);
  assert.equal((await booking(w, made)).status, "confirmed");
});

test("a different card for a booking takes over", async () => {
  const w = await makeWorld();
  const made = await confirmed(w, "card");
  const card = (await booking(w, made)).card_id;
  const ctx = w.ctx();
  const setup = await w.store.tx((tx) => Pay.start(ctx, tx, { kind: "card_setup", mode: "setup", client: made.client, booking_id: made.booking.id }));
  await Pay.open(ctx, setup, null);
  await finish(w, setup.id, "ok");
  await Pay.settle(ctx, setup.id);
  const now = (await booking(w, made)).card_id;
  assert.notEqual(now, card);
  const fee = await Pay.apply(ctx, made.booking, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {});
  assert.equal(fee.payments.find((row) => row.kind === "fee_late_cancel").card_id, now);
});

/* ---------- samples ---------- */

test("sample rows never reach the gateway and are never mailed", async () => {
  const w = await makeWorld();
  const made = await book(w, "hold", { sample: true });
  assert.equal(made.payment.sample, true);
  await stops("not_allowed", Pay.open(w.ctx(), made.payment, made.quote));
  await w.store.update("payments", made.payment.id, { status: "authorized", intent_id: "pi_sample", settled_at: w.t });
  await w.store.update("bookings", made.booking.id, { status: "confirmed", hold_at: w.t, balance_at: w.t });
  await Pay.settle(w.ctx(), made.payment.id);
  assert.equal((await Pay.capture(w.ctx(STAFF), made.payment.id, 5000)).payment.captured_cents, 5000);
  const charged = await Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 1000, booking_id: made.booking.id });
  assert.equal(charged.payment.status, "succeeded");
  assert.equal(charged.payment.sample, true);
  assert.equal((await Pay.refund(w.ctx(STAFF), charged.payment.id, 400, "x")).refund.status, "succeeded");
  await Pay.apply(w.ctx(), made.booking, outcome({ refundCents: 600 }), "late_cancel", { by: "shop" });
  w.t += 2 * DAY;
  await sweep(w);
  assert.deepEqual(w.calls, []);
  assert.deepEqual(w.sent.filter((one) => one.to !== "owner@example.com"), []);
});

/* ---------- a random walk ---------- */

function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* What may be refused in a walk. Anything else that throws is a bug. */
async function allowed(promise) {
  try {
    const answer = await promise;
    // A webhook that could not ask the gateway has to fail, so that it is sent again.
    const why = world.logs[world.logs.length - 1];
    if (answer && answer.ok === false && answer.error.code === "server" && why.code !== "gateway") throw new Error("server error: " + JSON.stringify(why));
    return answer;
  } catch (err) {
    if (err.coreStop || err.code === "gateway") return null;
    throw err;
  }
}

async function walk(seed, sequence) {
  const random = randomFrom(seed * 1000 + sequence);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const w = await makeWorld();
  const all = [];
  const over = async (made, kind, status, by) => {
    const row = await booking(w, made);
    if (!["confirmed", "arrived"].includes(row.status)) return null;
    await w.store.update("bookings", row.id, { status, cancelled_at: w.t, cancelled_by: by }, { status: row.status });
    const rows = await Pay.forSubject(w.store, { booking_id: row.id });
    const result = kind === "no_show" ? Engine.noShowOutcome(row, rows, config) : Engine.cancelOutcome(row, rows, w.t, config);
    if (random() < 0.15) return null; // the server stopped right here
    return allowed(Pay.apply(w.ctx(), row, result, kind, { by }));
  };
  const steps = {
    // Half of them so soon that cancelling is late from the first minute.
    open: async () => {
      const made = await book(w, pick(Object.keys(POLICIES)), { start: w.t + pick([12 * HOUR, 4 * DAY]), resource: "chair" + all.length });
      all.push(made);
      if (random() < 0.6) await allowed(finish(w, made.payment.id, "ok"));
      if (random() < 0.6) await allowed(settleAsPage(w, made));
    },
    // The customer took too long, and someone else has the time now.
    lose: async (made) => {
      const row = await booking(w, made);
      if (row.status !== "pending") return;
      await w.store.update("bookings", row.id, { status: "expired" });
      await w.store.release(row.id);
      if (random() < 0.5) await w.store.reserve([{ resource_id: row.resource_id, start_at: row.start_at, end_at: row.end_at, booking_id: "bk_someone_else", units: 1, capacity: 1 }]);
    },
    finish: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.intent_id && row.status === "open");
      if (rows.length) await allowed(finish(w, pick(rows).id, pick(["ok", "ok", "ok", "declined", "needs_bank"])));
    },
    settle: async (made) => allowed(settleAsPage(w, made)),
    webhook: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.intent_id);
      if (rows.length) await allowed(Ops.call(w.ctx(SYSTEM), "sys.event", { id: "evt_" + Math.floor(random() * 1000), type: "any", intentId: pick(rows).intent_id }));
    },
    sweep: async () => { assert.deepEqual((await sweep(w)).failed, []); },
    cancel: async (made) => over(made, "late_cancel", "cancelled", pick(["client", "client", "shop"])),
    noShow: async (made) => over(made, "no_show", "no_show", "shop"),
    applyAgain: async (made) => {
      const row = await booking(w, made);
      if (!row.fee_done) return;
      await allowed(Pay.apply(w.ctx(), row, outcome({ feeCents: 3000, chargeCents: 3000 }), "late_cancel", {}));
    },
    refund: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.captured_cents > 0);
      if (rows.length) await allowed(Pay.refund(w.ctx(STAFF), pick(rows).id, 1 + Math.floor(random() * 5000), "x", pick([undefined, { stillOwed: true }, { stillOwed: false }, { asked: true }])));
    },
    byHand: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.captured_cents > 0);
      if (rows.length) await allowed(Pay.refund(w.ctx(OWNER), pick(rows).id, 1 + Math.floor(random() * 3000), "x", { byHand: true }));
    },
    // The owner lets a fee go while it is on its way out of a hold.
    waiveHold: async (made) => {
      const hold = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).find((row) => row.mode === "hold" && row.kind === "hold");
      if (hold) await allowed(Pay.waive(w.ctx(OWNER), hold.id));
    },
    dashboard: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.captured_cents > 0 && row.intent_id);
      if (!rows.length) return;
      const row = pick(rows);
      await allowed(w.demo.refund({ id: "rf_out_" + random(), intentId: row.intent_id, amountCents: 1 + Math.floor(random() * 2000), reason: "x" }));
    },
    // The bank sends one back, or one that was on its way arrives.
    bank: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.captured_cents > 0 && row.intent_id);
      if (!rows.length) return;
      const { refunds } = await w.demo.get(pick(rows).intent_id);
      const one = refunds.length ? pick(refunds) : null;
      if (one && one.status !== "failed") await allowed(one.status === "pending" && random() < 0.5 ? w.demo.passRefund(one.refundRef) : w.demo.failRefund(one.refundRef));
    },
    slowBank: async () => { w.demo.slowRefunds(random() < 0.5); w.demo.lowBalance(random() < 0.3); },
    charge: async (made) => allowed(Pay.charge(w.ctx(STAFF), { kind: "balance", amountCents: 100 + Math.floor(random() * 9000), booking_id: made.booking.id })),
    tip: async (made) => allowed(Pay.charge(w.ctx(STAFF), { kind: "tip", amountCents: 50 + Math.floor(random() * 900), booking_id: made.booking.id })),
    waive: async (made) => {
      const rows = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).filter((row) => row.kind.startsWith("fee_"));
      if (rows.length) await allowed(Pay.waive(w.ctx(STAFF), pick(rows).id));
    },
    badCard: async (made) => { if ((await booking(w, made)).card_id) await useCard(w, made, pick(["declined", "needsBank", "good"])); },
    link: async (made) => {
      if ((await booking(w, made)).status !== "confirmed") return;
      const link = await allowed(balanceLink(w, made, 500 + Math.floor(random() * 4000)));
      if (link) await allowed(Ops.call(w.ctx(), "pay.link.start", { token: link.token, tipCents: pick([0, 0, 500]) }));
    },
    capture: async (made) => {
      const hold = (await Pay.forSubject(w.store, { booking_id: made.booking.id })).find((row) => row.status === "authorized");
      if (hold) await allowed(pick([() => Pay.capture(w.ctx(STAFF), hold.id, 50 + Math.floor(random() * 5000)), () => Pay.release(w.ctx(STAFF), hold.id)])());
    },
    trouble: async () => { w.fail[pick(["refund", "charge", "capture", "cancel", "get", "open"])] = pick(["lost", "down", "refuse"]); },
    calm: async () => { w.fail = {}; world.fail = w.fail; },
    wait: async () => { w.t += pick([MIN, 11 * MIN, HOUR, DAY]); }
  };
  const names = Object.keys(steps).concat(["finish", "finish", "settle", "settle", "webhook", "sweep", "cancel", "noShow", "calm", "calm"]);
  const history = [];
  await steps.open();
  for (let n = 0; n < 18; n += 1) {
    const name = pick(names);
    history.push(name);
    try {
      if (name === "open" || all.length === 0) await allowed(steps.open());
      else if (random() < 0.2) await Promise.all([steps[name](pick(all)), steps[pick(["settle", "webhook", "sweep"])](pick(all))]);
      else await steps[name](pick(all));
      await invariants(w, "step " + n + " " + name, true);
    } catch (err) {
      err.message = "seed " + seed + ", sequence " + sequence + ", " + history.join(" ") + ": " + err.message;
      throw err;
    }
  }
  // Calm down, let everything that was written down finish, and look.
  w.fail = {};
  w.demo.slowRefunds(false);
  w.demo.lowBalance(false);
  for (let n = 0; n < 4; n += 1) {
    w.t += 11 * MIN;
    assert.deepEqual((await sweep(w)).failed, []);
  }
  for (const row of await w.store.find("payments", {})) {
    if (!row.intent_id) continue;
    for (const one of (await w.demo.get(row.intent_id)).refunds || []) if (one.status === "pending") await w.demo.passRefund(one.refundRef);
    await Pay.settle(w.ctx(), row.id);
  }
  const label = "seed " + seed + ", sequence " + sequence + ", " + history.join(" ");
  for (const row of await w.store.find("payments", { waived: true })) {
    const { cents } = (await Pay.returns(w.store, [row])).get(row.id) || { cents: 0 };
    // Refused outright, for example because a part of it went back on the dashboard a moment before: whoever pressed the button read that.
    if ((await w.store.find("refunds", { payment_id: row.id, status: "failed", refund_ref: null })).length) continue;
    assert.ok(row.disputed || row.captured_cents - row.refunded_cents <= cents, label + ": a fee that was let go is still with the shop");
  }
  assert.equal((await w.store.find("refunds", { status: "pending" })).length, 0, label + ": a refund was left behind");
  assert.equal((await w.store.find("payments", { status: "processing" })).length, 0, label + ": a charge was left behind");
  await invariants(w, label);
  return w;
}

test("random walk: many sequences, and the books are right after every one", async () => {
  const seed = Number(process.env.CORE_WALK_SEED || 20270105);
  const seen = {};
  const see = (name, times) => { seen[name] = (seen[name] || 0) + times; };
  const runs = Number(process.env.CORE_WALK_RUNS || (process.env.CORE_TEST_PG ? 20 : process.env.CORE_TEST_STRIPE ? 100 : 300));
  for (let sequence = 0; sequence < runs; sequence += 1) {
    const w = await walk(seed, sequence);
    for (const row of await w.store.find("payments", {})) see(row.kind + " " + row.status, 1);
    for (const row of await w.store.find("bookings", {})) see("booking " + row.status, 1);
    see("sent back", (await w.store.find("messages", { template: "owner_alert" })).filter((row) => row.data.what === "refund_returned").length);
    see("refunds", (await w.store.find("refunds", { status: "succeeded" })).length);
    see("by hand", (await w.store.find("refunds", { status: "succeeded" })).filter((row) => String(row.refund_ref).startsWith("by_hand:")).length);
    see("waited for the balance", (await w.store.find("events", { type: "balance" })).length);
    see("a hold let go", (await w.store.find("payments", { waived: true, mode: "hold" })).length);
    see("undone", (await w.store.find("payments", { failure_code: "undo" })).length);
  }
  // A walk that never gets anywhere proves nothing.
  if (runs < 300) return;
  for (const name of ["deposit succeeded", "hold authorized", "hold succeeded", "balance succeeded", "fee_late_cancel succeeded", "fee_no_show succeeded", "booking confirmed", "booking expired", "booking cancelled", "booking no_show", "refunds", "sent back", "undone", "by hand", "waited for the balance", "a hold let go"]) {
    assert.ok(seen[name] >= 5, name + " came up " + (seen[name] || 0) + " times: " + JSON.stringify(seen));
  }
});
