/* The payment stand-in (gateway-demo.js): the shared suite first, then what
   only matters on a device: keeping its record, the clock, plans over months.

   Run: node --test sites/core/test/gateway-demo.test.mjs */

import test from "node:test";
import { strict as assert } from "node:assert";
import "../gateway-demo.js";
import gatewayContract from "./gateway-contract.mjs";

const Demo = globalThis.CoreGatewayDemo;
const T0 = Date.UTC(2027, 0, 1);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const PLAN = { id: "monthly", name: "Monthly", priceCents: 8900, interval: "month" };

function makeStorage() {
  const map = new Map();
  return {
    map,
    fail: { get: false, set: false },
    getItem(key) {
      if (this.fail.get) throw new Error("no reading");
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (this.fail.set) throw new Error("full");
      map.set(key, String(value));
    },
    removeItem(key) { map.delete(key); }
  };
}

function harness(options = {}) {
  const clock = { t: options.start === undefined ? T0 : options.start };
  const settings = { now: () => clock.t };
  if (options.storage) settings.storage = options.storage;
  else settings.memory = true;
  const gateway = Demo.open(options.shop || "test-shop", settings);
  return {
    gateway, clock, finish: gateway.finish, cards: Demo.cards, saveCard: gateway.saveCard,
    refunds: { fail: gateway.failRefund, pass: gateway.passRefund, slow: gateway.slowRefunds, lowBalance: gateway.lowBalance },
    advance: (ms) => { clock.t += ms; }
  };
}

let counter = 0;
const nextId = (prefix) => prefix + "_" + String((counter += 1));

async function newCustomer(h) {
  return (await h.gateway.customer({ client: { id: nextId("cl"), name: "Ana Sample" } })).customerId;
}

async function openPayment(h, mode, amountCents, more) {
  const customerId = await newCustomer(h);
  const it = await h.gateway.open(Object.assign({ id: nextId("py"), mode, amountCents, currency: "usd", customerId, saveCard: false, description: "Test", meta: {} }, more));
  return Object.assign({ customerId }, it);
}

async function runningPlan(h, plan = PLAN) {
  const customerId = await newCustomer(h);
  const sub = await h.gateway.subscribe({ id: nextId("pu"), customerId, plan });
  await h.finish(sub.intentId, "ok");
  return Object.assign({ customerId }, sub);
}

const refused = (promise, label) => assert.rejects(promise, { code: "gateway" }, label);

test("gateway contract, in memory", (t) => gatewayContract(t, () => harness()));
test("gateway contract, on a storage object", (t) => gatewayContract(t, () => harness({ storage: makeStorage() })));

/* ---------- the record ---------- */

test("the record survives closing the page, under its own key", async () => {
  const storage = makeStorage();
  const first = harness({ storage });
  const it = await openPayment(first, "hold", 5000);
  await first.finish(it.intentId, "ok");
  assert.deepEqual([...storage.map.keys()], ["core:test-shop:pay:v2"]);

  const second = harness({ storage });
  const state = await second.gateway.get(it.intentId);
  assert.equal(state.status, "authorized");
  assert.equal((await second.gateway.capture(it.intentId, 2000)).capturedCents, 2000);
  // The first page reads what the second one wrote.
  assert.equal((await first.gateway.get(it.intentId)).capturedCents, 2000);
  // Another shop has a record of its own.
  await refused(harness({ storage, shop: "other-shop" }).gateway.get(it.intentId), "another shop's payment");
});

test("two pages taking turns lose nothing", async () => {
  const storage = makeStorage();
  const a = harness({ storage });
  const b = harness({ storage });
  const made = [];
  for (let i = 0; i < 6; i += 1) made.push(await openPayment(i % 2 ? a : b, "pay", 1000 + i));
  for (const it of made) assert.equal((await a.gateway.get(it.intentId)).intentId, it.intentId);
});

test("a refused call changes nothing in the record", async () => {
  const storage = makeStorage();
  const h = harness({ storage });
  const it = await openPayment(h, "pay", 4500);
  const before = storage.map.get("core:test-shop:pay:v2");
  await refused(h.gateway.capture(it.intentId, 4500));
  await refused(h.gateway.refund({ id: "rf_1", intentId: it.intentId, amountCents: 100 }));
  await refused(h.finish(it.intentId, "maybe"));
  await refused(h.saveCard(it.customerId, "toString"));
  assert.equal(storage.map.get("core:test-shop:pay:v2"), before);
});

test("a damaged record is replaced by an empty one", async () => {
  for (const text of ["{not json", "null", "[]", "{\"v\":1}", "{\"v\":2,\"plans\":{\"sub_1\":null}}"]) {
    const storage = makeStorage();
    storage.map.set("core:test-shop:pay:v2", text);
    const h = harness({ storage });
    const it = await openPayment(h, "pay", 4500);
    assert.equal((await h.finish(it.intentId, "ok")).status, "succeeded", text);
    assert.equal(JSON.parse(storage.map.get("core:test-shop:pay:v2")).v, 2);
  }
});

test("a full or unreadable device keeps working in memory", async () => {
  const storage = makeStorage();
  storage.fail.set = true;
  const h = harness({ storage });
  const it = await openPayment(h, "pay", 4500);
  assert.equal((await h.finish(it.intentId, "ok")).status, "succeeded");
  storage.fail.set = false;
  storage.fail.get = true;
  assert.equal((await h.gateway.get(it.intentId)).status, "succeeded");
  storage.fail.get = false;
});

test("with no storage at all it runs in memory", async () => {
  const gateway = Demo.open("no-storage", { now: () => T0 });
  assert.equal((await gateway.customer({ client: { id: "cl_1" } })).customerId.startsWith("cus_"), true);
});

test("a customer the client book knows but the record lost is written down again", async () => {
  const h = harness();
  const { customerId } = await h.gateway.customer({ client: { id: "cl_1", customer_id: "cus_kept" } });
  assert.equal(customerId, "cus_kept");
  assert.equal((await h.gateway.open({ id: "py_kept", mode: "setup", customerId, saveCard: true })).status, "open");
  assert.equal((await h.gateway.customer({ client: { id: "cl_1" } })).customerId, "cus_kept");
  await refused(h.gateway.open({ id: "py_other", mode: "setup", customerId: "cus_unknown", saveCard: true }));
});

test("reset forgets everything", async () => {
  const storage = makeStorage();
  const h = harness({ storage });
  const it = await openPayment(h, "pay", 4500);
  await h.gateway.reset();
  assert.equal(storage.map.size, 0);
  await refused(h.gateway.get(it.intentId));
});

test("names that every object has are not ids", async () => {
  const h = harness();
  for (const id of ["constructor", "__proto__", "toString", null, undefined, 7]) {
    await refused(h.gateway.get(id), "get " + id);
    await refused(h.gateway.subscription(id), "subscription " + id);
    await refused(h.gateway.forget(id), "forget " + id);
    await refused(h.gateway.open({ id: "py_x", mode: "setup", customerId: id }), "customer " + id);
  }
});

/* ---------- the payment step ---------- */

test("CoreGatewayDemo.finish works on the gateway opened last", async () => {
  const h = harness();
  const it = await openPayment(h, "pay", 4500);
  assert.equal((await Demo.finish(it.intentId, "ok")).status, "succeeded");
});

test("finish: a second tap is harmless, and a payment that is over can not be completed", async () => {
  const h = harness();
  const it = await openPayment(h, "pay", 4500);
  const first = await h.finish(it.intentId, "ok");
  assert.deepEqual(await h.finish(it.intentId, "ok"), first, "no second charge");
  await refused(h.finish(it.intentId, "declined"), "declined after it was paid");
  const off = await openPayment(h, "pay", 4500);
  await h.gateway.cancel(off.intentId);
  await refused(h.finish(off.intentId, "ok"), "after it was canceled");
});

test("open: sent again after the customer paid, it still answers what it answered first", async () => {
  const h = harness();
  const args = { id: "py_again", mode: "pay", amountCents: 4500, currency: "usd", customerId: await newCustomer(h), saveCard: true, description: "One", meta: { a: 1, b: 2 } };
  const first = await h.gateway.open(args);
  await h.finish(first.intentId, "ok");
  assert.deepEqual(await h.gateway.open(Object.assign({}, args, { currency: "USD" })), first);
  assert.equal((await h.gateway.get(first.intentId)).status, "succeeded");
  for (const change of [{ mode: "hold" }, { currency: "eur" }, { saveCard: false }]) {
    await refused(h.gateway.open(Object.assign({}, args, change)), JSON.stringify(change));
  }
});

test("cards are made up: visa 4242, a few years ahead, and nothing like a card number is kept", async () => {
  const storage = makeStorage();
  const h = harness({ storage });
  const it = await openPayment(h, "setup", 0);
  const { card } = await h.finish(it.intentId, "ok");
  assert.equal(card.brand, "visa");
  assert.equal(card.last4, "4242");
  assert.ok(card.expYear >= 2029);
  assert.deepEqual(Object.keys(card).sort(), ["brand", "expMonth", "expYear", "last4", "pm"]);
  assert.doesNotMatch(storage.map.get("core:test-shop:pay:v2").replace(/"\w+At":\d+|"periodEnd":\d+/g, ""), /\d{13,19}/);
});

test("a card used once without saving it can not be charged later", async () => {
  const h = harness();
  const it = await openPayment(h, "pay", 4500);
  const { card } = await h.finish(it.intentId, "ok");
  await refused(h.gateway.charge({ id: "py_later", amountCents: 1000, customerId: it.customerId, pm: card.pm }));
});

test("charge: sent again after the card was forgotten, it still answers what it answered first", async () => {
  const h = harness();
  const customerId = await newCustomer(h);
  const pm = await h.saveCard(customerId, "good");
  const args = { id: "py_once", amountCents: 1000, currency: "usd", customerId, pm };
  const first = await h.gateway.charge(args);
  await h.gateway.forget(pm);
  assert.deepEqual(await h.gateway.charge(args), first);
});

test("dispute: shows in the state, and only on money that was taken", async () => {
  const h = harness();
  const it = await openPayment(h, "pay", 4500);
  await refused(h.gateway.dispute(it.intentId));
  await h.finish(it.intentId, "ok");
  assert.equal((await h.gateway.get(it.intentId)).disputed, false);
  await h.gateway.dispute(it.intentId);
  assert.equal((await h.gateway.get(it.intentId)).disputed, true);
});

test("event: nothing is ever genuine", async () => {
  await assert.rejects(harness().gateway.event("{}", "t=1,v1=00"), { code: "bad_signature" });
});

/* ---------- holds ---------- */

test("a hold the customer agreed to lapses after 7 days, one on a saved card after 5", async () => {
  const h = harness();
  const inPerson = await openPayment(h, "hold", 5000);
  await h.finish(inPerson.intentId, "ok");
  const pm = await h.saveCard(inPerson.customerId, "good");
  const saved = await h.gateway.charge({ id: "py_hold", amountCents: 5000, customerId: inPerson.customerId, pm, hold: true });
  assert.equal(saved.captureBefore, T0 + 5 * DAY);
  assert.equal((await h.gateway.get(inPerson.intentId)).captureBefore, T0 + 7 * DAY);

  h.advance(5 * DAY - 1);
  assert.equal((await h.gateway.get(saved.intentId)).status, "authorized", "one millisecond before");
  h.advance(1);
  assert.equal((await h.gateway.get(saved.intentId)).status, "canceled", "at the moment itself");
  await refused(h.gateway.capture(saved.intentId, 5000));
  assert.equal((await h.gateway.get(inPerson.intentId)).status, "authorized");
  h.advance(2 * DAY);
  assert.equal((await h.gateway.get(inPerson.intentId)).status, "canceled");
});

test("a captured hold does not lapse", async () => {
  const h = harness();
  const it = await openPayment(h, "hold", 5000);
  await h.finish(it.intentId, "ok");
  await h.gateway.capture(it.intentId, 1500);
  h.advance(30 * DAY);
  const state = await h.gateway.get(it.intentId);
  assert.equal(state.status, "succeeded");
  assert.equal(state.capturedCents, 1500);
  assert.equal(state.captureBefore, null);
});

/* ---------- plans ---------- */

test("a plan from the 31st is billed on the last day of shorter months, and goes back to the 31st", async () => {
  const h = harness({ start: Date.UTC(2027, 0, 31, 18, 30) });
  const sub = await runningPlan(h);
  const ends = [];
  for (let i = 0; i < 4; i += 1) {
    const { periodEnd } = await h.gateway.subscription(sub.subscriptionId);
    ends.push(new Date(periodEnd).toISOString());
    h.clock.t = periodEnd;
  }
  assert.deepEqual(ends, ["2027-02-28T18:30:00.000Z", "2027-03-31T18:30:00.000Z", "2027-04-30T18:30:00.000Z", "2027-05-31T18:30:00.000Z"]);
});

test("a yearly plan from February 29 is billed on February 28; weekly and daily plans count days", async () => {
  const leap = harness({ start: Date.UTC(2028, 1, 29) });
  const yearly = await runningPlan(leap, Object.assign({}, PLAN, { interval: "year" }));
  assert.equal((await leap.gateway.subscription(yearly.subscriptionId)).periodEnd, Date.UTC(2029, 1, 28));
  const h = harness();
  const weekly = await runningPlan(h, Object.assign({}, PLAN, { interval: "week" }));
  assert.equal((await h.gateway.subscription(weekly.subscriptionId)).periodEnd, T0 + 7 * DAY);
  const daily = await runningPlan(h, Object.assign({}, PLAN, { interval: "day" }));
  h.advance(3 * DAY);
  const seen = await h.gateway.subscription(daily.subscriptionId);
  assert.equal(seen.invoices.length, 4);
  assert.equal(seen.periodEnd, T0 + 4 * DAY);
});

test("renewals: exactly at the end of the period, not before, and once however often one looks", async () => {
  const h = harness();
  const sub = await runningPlan(h);
  const { periodEnd } = await h.gateway.subscription(sub.subscriptionId);
  h.clock.t = periodEnd - 1;
  assert.equal((await h.gateway.subscription(sub.subscriptionId)).invoices.length, 1);
  h.clock.t = periodEnd;
  const once = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(once.invoices.length, 2);
  assert.deepEqual(await h.gateway.subscription(sub.subscriptionId), once);
});

test("a device that was away for months has every bill it missed", async () => {
  const h = harness();
  const sub = await runningPlan(h);
  h.clock.t = Date.UTC(2027, 3, 2);
  const seen = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(seen.status, "active");
  assert.equal(seen.invoices.length, 4, "January to April");
  assert.ok(seen.invoices.every((invoice) => invoice.paid));
  assert.equal(new Set(seen.invoices.map((invoice) => invoice.intentId)).size, 4);
  assert.equal(seen.periodEnd, Date.UTC(2027, 4, 1));
});

test("past due: a new card is tried at once, a working one keeps the plan running", async () => {
  const h = harness();
  const sub = await runningPlan(h);
  await h.gateway.changeSubscription(sub.subscriptionId, { pm: await h.saveCard(sub.customerId, "needsBank") });
  h.clock.t = Date.UTC(2027, 1, 1);
  const late = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(late.status, "past_due");
  assert.equal((await h.gateway.get(late.invoices[0].intentId)).failure.code, "authentication_required");

  await h.gateway.changeSubscription(sub.subscriptionId, { pm: await h.saveCard(sub.customerId, "declined") });
  assert.equal((await h.gateway.get(late.invoices[0].intentId)).failure.code, "card_declined", "tried, and it is still past due");
  assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "past_due");
  // The daily try goes on from there.
  const tried = (await h.gateway.get(late.invoices[0].intentId)).attemptId;
  h.advance(DAY - 1);
  assert.equal((await h.gateway.get(late.invoices[0].intentId)).attemptId, tried);
  h.advance(1);
  assert.notEqual((await h.gateway.get(late.invoices[0].intentId)).attemptId, tried);

  await h.gateway.changeSubscription(sub.subscriptionId, { pm: await h.saveCard(sub.customerId, "good") });
  const paid = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(paid.status, "active");
  assert.equal(paid.invoices[0].id, late.invoices[0].id, "the same bill");
  assert.equal(paid.invoices[0].paid, true);
  assert.equal(paid.periodEnd, late.periodEnd);
});

test("past due: the customer can pay the bill in person", async () => {
  const h = harness();
  const sub = await runningPlan(h);
  const { card } = await h.gateway.get(sub.intentId);
  await h.gateway.forget(card.pm); // a plan with no card left can not renew
  h.clock.t = Date.UTC(2027, 1, 1);
  const late = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(late.status, "past_due");
  await h.finish(late.invoices[0].intentId, "ok");
  const paid = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(paid.status, "active");
  assert.equal(paid.invoices[0].paid, true);
  h.clock.t = Date.UTC(2027, 2, 1);
  assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "active", "the card it was paid with renews it");
});

test("past due for a whole period: the plan is over, and the bill can not be paid any more", async () => {
  const h = harness();
  const sub = await runningPlan(h);
  await h.gateway.changeSubscription(sub.subscriptionId, { pm: await h.saveCard(sub.customerId, "declined") });
  h.clock.t = Date.UTC(2027, 5, 1);
  const seen = await h.gateway.subscription(sub.subscriptionId);
  assert.equal(seen.status, "canceled");
  assert.equal(seen.invoices.length, 2, "it was not billed again and again");
  await refused(h.finish(seen.invoices[0].intentId, "ok"));
});

test("a first payment nobody makes is given up after 23 hours", async () => {
  const h = harness();
  const sub = await h.gateway.subscribe({ id: "pu_slow", customerId: await newCustomer(h), plan: PLAN });
  h.advance(23 * HOUR - 1);
  assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "incomplete");
  h.advance(1);
  assert.equal((await h.gateway.get(sub.intentId)).status, "canceled");
  assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "canceled");
});

test("canceling a plan's first payment ends the plan", async () => {
  const h = harness();
  const sub = await h.gateway.subscribe({ id: "pu_off", customerId: await newCustomer(h), plan: PLAN });
  await h.gateway.cancel(sub.intentId);
  assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "canceled");
});

test("a changed plan bills the new price from the next bill on, and keeps it", async () => {
  const h = harness();
  const sub = await runningPlan(h);
  await h.gateway.changeSubscription(sub.subscriptionId, { plan: { id: "plus", priceCents: 12900, interval: "month" } });
  h.clock.t = Date.UTC(2027, 2, 1);
  const seen = await h.gateway.subscription(sub.subscriptionId);
  assert.deepEqual(seen.invoices.map((invoice) => invoice.amountCents), [12900, 12900, 8900]);
});

test("subscribe: a plan needs a price and a known interval", async () => {
  const h = harness();
  const customerId = await newCustomer(h);
  for (const plan of [null, {}, { id: "x", interval: "month" }, { id: "x", priceCents: 49, interval: "month" }, { id: "x", priceCents: 900, interval: "fortnight" }]) {
    await refused(h.gateway.subscribe({ id: nextId("pu"), customerId, plan }), JSON.stringify(plan));
  }
});
