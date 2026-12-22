/* The Stripe adapter, against the stand-in in stripe-stub.mjs.

     node --test sites/core/server/test/gateway-stripe.test.mjs

   First the shared gateway suite, then what only this adapter has to answer
   for: the exact parameters Stripe is sent, the key on every write, trying
   again without charging twice, every status, signed events, what happens in
   Stripe's own dashboard, and nothing secret in an error. */

import test from "node:test";
import { strict as assert } from "node:assert";
import fs from "node:fs";
import gatewayContract from "../../test/gateway-contract.mjs";
import { makeGateway } from "../gateway-stripe.mjs";
import { build, load } from "../../test/harness.mjs";
import { restaurant } from "../../test/shops.mjs";
import { startStripeStub, signBody, API_VERSION } from "./stripe-stub.mjs";

const START = Date.UTC(2027, 0, 5, 18, 0, 0);
const DAY = 24 * 60 * 60 * 1000;
const SECRET = "sk_test_stub";
const WEBHOOK = "whsec_stub";
const PLAN = { id: "monthly", name: "Acne care monthly", priceCents: 8900, interval: "month" };
const ANA = { id: "cl_ana", shop_id: "sample-barbers", name: "Ana Sample", email: "ana@example.com", phone: "+1 714 555 0100", customer_id: null };

/* ---------- a gateway on a fresh stub ---------- */

async function rig(stubOptions = {}, gatewayOptions = {}) {
  const stub = await startStripeStub(Object.assign({ webhookSecret: WEBHOOK, now: () => START }, stubOptions));
  const pauses = [];
  const gateway = makeGateway(Object.assign({
    secretKey: SECRET, publishableKey: "pk_test_stub", webhookSecret: WEBHOOK, apiBase: stub.url, testMode: true, now: stub.now,
    sleep: async (ms) => { pauses.push(ms); }
  }, gatewayOptions));
  return { stub, gateway, pauses, last: () => stub.requests[stub.requests.length - 1] };
}

function withRig(name, fn, stubOptions, gatewayOptions) {
  test(name, async () => {
    const r = await rig(stubOptions, gatewayOptions);
    try {
      await fn(r);
    } finally {
      await r.stub.close();
    }
  });
}

/* A card saved the way a customer saves one: a setup step, completed on the page. */
async function saveCard({ gateway, stub }, customerId, card = "pm_card_visa") {
  const step = await gateway.open({ id: "py_save_" + card + "_" + stub.requests.length, mode: "setup", customerId, meta: {} });
  return stub.confirm(step.intentId, card, { approve: true }).payment_method;
}

async function customerOf({ gateway }) {
  return (await gateway.customer({ client: ANA })).customerId;
}

function meta(paymentId) {
  return { shop_id: "sample-barbers", payment_id: paymentId, booking_id: "bk_1" };
}

function payArgs(customerId, extra) {
  return Object.assign({ id: "py_1", mode: "pay", amountCents: 4500, currency: "usd", customerId, saveCard: false, description: "Sample Barbers, booking SB-1042", meta: meta("py_1") }, extra);
}

function chargeArgs(customerId, pm, extra) {
  return Object.assign({ id: "py_9", amountCents: 2500, currency: "usd", customerId, pm, description: "Sample Barbers, booking SB-1042", meta: meta("py_9") }, extra);
}

async function held(r, amountCents = 5000, id = "py_hold") {
  const customerId = await customerOf(r);
  const it = await r.gateway.open(payArgs(customerId, { id, mode: "hold", amountCents }));
  r.stub.confirm(it.intentId, "pm_card_visa");
  return it;
}

async function paid(r, amountCents = 4500, id = "py_paid") {
  const customerId = await customerOf(r);
  const it = await r.gateway.open(payArgs(customerId, { id, amountCents }));
  r.stub.confirm(it.intentId, "pm_card_visa");
  return it;
}

async function runningPlan(r) {
  const customerId = await customerOf(r);
  const sub = await r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN, meta: { shop_id: "sample-barbers", payment_id: "py_1", purchase_id: "pu_1" } });
  r.stub.confirm(sub.intentId, "pm_card_visa");
  return Object.assign({ customerId }, sub);
}

async function caught(promise) {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  assert.fail("it should have been refused");
  return null;
}

/* ---------- the shared suite ---------- */

const CARDS = { good: "pm_card_visa", declined: "pm_card_chargeDeclined", needsBank: "pm_card_authenticationRequired" };
// A card has to survive being saved before it can fail later, so "declined" is saved as the one that does.
const SAVED = { good: "pm_card_visa", declined: "pm_card_chargeCustomerFail", needsBank: "pm_card_authenticationRequired" };

async function contractHarness(stubOptions) {
  const r = await rig(stubOptions);
  let saves = 0;
  return {
    gateway: r.gateway,
    cards: CARDS,
    finish: async (intentId, outcome) => {
      if (outcome === "ok" && r.stub.find(intentId).status === "requires_action") return r.stub.confirm(intentId, null, { approve: true });
      return r.stub.confirm(intentId, { ok: CARDS.good, declined: CARDS.declined, needs_bank: CARDS.needsBank }[outcome]);
    },
    saveCard: async (customerId, which) => {
      saves += 1;
      const step = await r.gateway.open({ id: "py_harness_" + saves, mode: "setup", customerId, meta: {} });
      return r.stub.confirm(step.intentId, SAVED[which], { approve: true }).payment_method;
    },
    refunds: { fail: r.stub.failRefund, pass: r.stub.passRefund, slow: r.stub.slowRefunds, lowBalance: r.stub.lowBalance },
    advance: r.stub.advance,
    close: r.stub.close
  };
}

test("gateway contract", (t) => gatewayContract(t, () => contractHarness()));
test("gateway contract, if a bank's no leaves no charge behind", (t) => gatewayContract(t, () => contractHarness({ bankNoHasCharge: false })));
test("gateway contract, if a refund that failed stays in Stripe's sum", (t) => gatewayContract(t, () => contractHarness({ failedLeavesSum: false })));

/* ---------- what is sent ---------- */

withRig("customer: the name, the email and the shop, and nothing else", async (r) => {
  await r.gateway.customer({ client: Object.assign({ summary: "sensitive skin", tags: ["vip"], address: { line1: "1 Example St" } }, ANA) });
  const sent = r.last();
  assert.equal(sent.method + " " + sent.path, "POST /v1/customers");
  assert.deepEqual(sent.body, { name: "Ana Sample", email: "ana@example.com", metadata: { shop_id: "sample-barbers" } });
  assert.match(sent.headers["idempotency-key"], /^customer:cl_ana:[0-9a-f]{16}$/);
  assert.equal(sent.headers["stripe-version"], API_VERSION);
});

withRig("customer: someone Stripe knows already is not sent again, and a sample client never is", async (r) => {
  assert.deepEqual(await r.gateway.customer({ client: Object.assign({}, ANA, { customer_id: "cus_known" }) }), { customerId: "cus_known" });
  assert.equal((await caught(r.gateway.customer({ client: Object.assign({}, ANA, { sample: true }) }))).code, "gateway");
  assert.equal((await caught(r.gateway.customer({}))).code, "gateway");
  assert.equal(r.stub.requests.length, 0);
});

withRig("customer: a changed name between two tries does not lock the client out", async (r) => {
  await r.gateway.customer({ client: ANA });
  const again = await r.gateway.customer({ client: Object.assign({}, ANA, { name: "Ana S. Sample" }) });
  assert.match(again.customerId, /^cus_/);
});

withRig("open, pay: every method the shop has on, and the card is not kept", async (r) => {
  const customerId = await customerOf(r);
  await r.gateway.open(payArgs(customerId));
  const sent = r.last();
  assert.equal(sent.method + " " + sent.path, "POST /v1/payment_intents");
  assert.deepEqual(sent.body, {
    amount: "4500", currency: "usd", customer: customerId, automatic_payment_methods: { enabled: "true" },
    description: "Sample Barbers, booking SB-1042", metadata: { shop_id: "sample-barbers", payment_id: "py_1", booking_id: "bk_1" }
  });
  assert.equal(sent.headers["idempotency-key"], "open:py_1");
  assert.equal(sent.headers["content-type"], "application/x-www-form-urlencoded");
});

withRig("open, pay and keep the card: cards only", async (r) => {
  const customerId = await customerOf(r);
  await r.gateway.open(payArgs(customerId, { saveCard: true }));
  assert.deepEqual(r.last().body, {
    amount: "4500", currency: "usd", customer: customerId, allowed_payment_method_types: { 0: "card" }, setup_future_usage: "off_session",
    description: "Sample Barbers, booking SB-1042", metadata: { shop_id: "sample-barbers", payment_id: "py_1", booking_id: "bk_1" }
  });
});

withRig("open, hold: cards only, captured by hand, the card kept", async (r) => {
  const customerId = await customerOf(r);
  await r.gateway.open(payArgs(customerId, { mode: "hold", amountCents: 5000 }));
  assert.deepEqual(r.last().body, {
    amount: "5000", currency: "usd", customer: customerId, allowed_payment_method_types: { 0: "card" }, capture_method: "manual", setup_future_usage: "off_session",
    description: "Sample Barbers, booking SB-1042", metadata: { shop_id: "sample-barbers", payment_id: "py_1", booking_id: "bk_1" }
  });
});

withRig("open, setup: a setup intent for cards only", async (r) => {
  const customerId = await customerOf(r);
  const out = await r.gateway.open(payArgs(customerId, { mode: "setup", amountCents: 0 }));
  const sent = r.last();
  assert.equal(sent.method + " " + sent.path, "POST /v1/setup_intents");
  assert.deepEqual(sent.body, {
    usage: "off_session", customer: customerId, allowed_payment_method_types: { 0: "card" },
    description: "Sample Barbers, booking SB-1042", metadata: { shop_id: "sample-barbers", payment_id: "py_1", booking_id: "bk_1" }
  });
  assert.equal(sent.headers["idempotency-key"], "open:py_1");
  assert.match(out.intentId, /^seti_/);
  assert.match(out.clientSecret, new RegExp("^" + out.intentId + "_secret_"));
});

withRig("open: an unknown mode is refused before anything is sent", async (r) => {
  assert.equal((await caught(r.gateway.open(payArgs("cus_1", { mode: "gift" })))).code, "gateway");
  assert.equal(r.stub.requests.length, 0);
});

withRig("meta: only the five marks, and never free text", async (r) => {
  const customerId = await customerOf(r);
  await r.gateway.open(payArgs(customerId, {
    meta: { shop_id: "sample-barbers", payment_id: "py_other", order_id: "od_1", purchase_id: "pregnant, no strong scent", note: "allergic to nuts", staff: "Ana", answers: { a: 1 }, core_flow: "saved" }
  }));
  assert.deepEqual(r.last().body.metadata, { shop_id: "sample-barbers", payment_id: "py_1", order_id: "od_1" });
});

withRig("form encoding: names and words of any kind arrive as they were", async (r) => {
  await r.gateway.customer({ client: Object.assign({}, ANA, { name: "Zoë O'Brien & Søn = 100% (née [Łu]) 日本", email: "zoe+shop@example.com" }) });
  assert.equal(r.last().body.name, "Zoë O'Brien & Søn = 100% (née [Łu]) 日本");
  assert.equal(r.last().body.email, "zoe+shop@example.com");
});

withRig("get: asks for the card and the latest charge", async (r) => {
  const it = await paid(r);
  await r.gateway.get(it.intentId);
  assert.deepEqual([r.last().method, r.last().path, r.last().body], ["GET", "/v1/payment_intents/" + it.intentId, { expand: { 0: "payment_method", 1: "latest_charge", 2: "latest_charge.refunds" } }]);
  const step = await r.gateway.open(payArgs(await customerOf(r), { id: "py_2", mode: "setup" }));
  await r.gateway.get(step.intentId);
  assert.deepEqual([r.last().path, r.last().body], ["/v1/setup_intents/" + step.intentId, { expand: { 0: "payment_method" } }]);
});

withRig("charge: a saved card, confirmed at once with nobody there", async (r) => {
  const customerId = await customerOf(r);
  const pm = await saveCard(r, customerId);
  await r.gateway.charge(chargeArgs(customerId, pm));
  const sent = r.last();
  const want = {
    amount: "2500", currency: "usd", customer: customerId, payment_method: pm, allowed_payment_method_types: { 0: "card" }, off_session: "true", confirm: "true",
    description: "Sample Barbers, booking SB-1042", metadata: { shop_id: "sample-barbers", payment_id: "py_9", booking_id: "bk_1", core_flow: "saved" },
    expand: { 0: "payment_method", 1: "latest_charge", 2: "latest_charge.refunds" }
  };
  assert.equal(sent.method + " " + sent.path, "POST /v1/payment_intents");
  assert.deepEqual(sent.body, want);
  assert.equal(sent.headers["idempotency-key"], "charge:py_9");

  await r.gateway.charge(chargeArgs(customerId, pm, { id: "py_10", hold: true, meta: meta("py_10") }));
  want.metadata.payment_id = "py_10";
  assert.deepEqual(r.last().body, Object.assign(want, { capture_method: "manual" }));
});

withRig("capture, cancel, refund and forget: what each sends", async (r) => {
  const hold = await held(r);
  await r.gateway.capture(hold.intentId, 2000);
  assert.equal(r.last().path, "/v1/payment_intents/" + hold.intentId + "/capture");
  assert.deepEqual(r.last().body, { amount_to_capture: "2000", expand: { 0: "payment_method", 1: "latest_charge", 2: "latest_charge.refunds" } });
  assert.match(r.last().headers["idempotency-key"], new RegExp("^capture:" + hold.intentId + ":2000:[0-9a-f]{16}$"));

  await r.gateway.refund({ id: "rf_1", intentId: hold.intentId, amountCents: 500, reason: "She cried about the haircut" });
  assert.equal(r.last().path, "/v1/refunds");
  assert.deepEqual(r.last().body, { payment_intent: hold.intentId, amount: "500", metadata: { refund_id: "rf_1" } });
  assert.equal(r.last().headers["idempotency-key"], "refund:rf_1");

  const other = await held(r, 5000, "py_other");
  await r.gateway.cancel(other.intentId);
  assert.equal(r.last().path, "/v1/payment_intents/" + other.intentId + "/cancel");
  assert.deepEqual(r.last().body, { expand: { 0: "payment_method", 1: "latest_charge", 2: "latest_charge.refunds" } });
  assert.match(r.last().headers["idempotency-key"], new RegExp("^cancel:" + other.intentId + ":[0-9a-f]{16}$"));

  const step = await r.gateway.open(payArgs(await customerOf(r), { id: "py_step", mode: "setup" }));
  await r.gateway.cancel(step.intentId);
  assert.deepEqual([r.last().path, r.last().body], ["/v1/setup_intents/" + step.intentId + "/cancel", { expand: { 0: "payment_method" } }]);

  const pm = await saveCard(r, await customerOf(r));
  await r.gateway.forget(pm);
  assert.deepEqual([r.last().path, r.last().body], ["/v1/payment_methods/" + pm + "/detach", {}]);
  assert.match(r.last().headers["idempotency-key"], new RegExp("^forget:" + pm + ":"));
});

withRig("subscribe: a neutral product once, then the plan, waiting for its first payment", async (r) => {
  const customerId = await customerOf(r);
  const args = { id: "pu_1", customerId, plan: PLAN, meta: { shop_id: "sample-barbers", payment_id: "py_1", purchase_id: "pu_1" } };
  const out = await r.gateway.subscribe(args);
  const [product, sub] = r.stub.requests.slice(-2);
  assert.equal(product.path, "/v1/products");
  assert.deepEqual(product.body, { id: "core_plan", name: "Membership" });
  assert.equal(product.headers["idempotency-key"], "product:core_plan");
  assert.equal(sub.path, "/v1/subscriptions");
  assert.deepEqual(sub.body, {
    customer: customerId,
    items: { 0: { price_data: { currency: "usd", product: "core_plan", unit_amount: "8900", recurring: { interval: "month" } } } },
    payment_behavior: "default_incomplete",
    payment_settings: { payment_method_types: { 0: "card" }, save_default_payment_method: "on_subscription" },
    metadata: { shop_id: "sample-barbers", payment_id: "py_1", purchase_id: "pu_1" },
    expand: { 0: "latest_invoice.confirmation_secret", 1: "latest_invoice.payments" }
  });
  assert.equal(sub.headers["idempotency-key"], "subscribe:pu_1");
  assert.match(out.clientSecret, new RegExp("^" + out.intentId + "_secret_"));

  await r.gateway.subscribe(Object.assign({}, args, { id: "pu_2" }));
  assert.equal(r.stub.requests.filter((one) => one.path === "/v1/products").length, 1, "the product is made once");
});

withRig("subscribe: a second copy of the server finds the product already there", async (r) => {
  const customerId = await customerOf(r);
  await r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN });
  // The same call without our key: Stripe says it exists, which is fine.
  const other = makeGateway({ secretKey: SECRET, apiBase: r.stub.url, testMode: true, fetch: (url, init) => {
    if (url.endsWith("/v1/products")) init.headers["Idempotency-Key"] = "product:another-day";
    return fetch(url, init);
  } });
  assert.equal((await other.subscribe({ id: "pu_2", customerId, plan: PLAN })).status, "incomplete");
});

withRig("subscribe: a product that could not be made is tried again next time", async (r) => {
  const customerId = await customerOf(r);
  r.stub.fail(4, 500);
  assert.equal((await caught(r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN }))).status, 500);
  assert.equal((await r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN })).status, "incomplete");
});

withRig("subscribe: a plan that is not a plan is refused before anything is sent", async (r) => {
  for (const plan of [null, { id: "x", interval: "month" }, { id: "x", priceCents: 8900, interval: "fortnight" }]) {
    assert.equal((await caught(r.gateway.subscribe({ id: "pu_1", customerId: "cus_1", plan }))).status, 400);
  }
  assert.equal(r.stub.requests.length, 0);
});

withRig("subscription: one read of the plan and one of its newest five invoices with their payments", async (r) => {
  const sub = await runningPlan(r);
  const before = r.stub.requests.length;
  const seen = await r.gateway.subscription(sub.subscriptionId);
  const sent = r.stub.requests.slice(before).map((one) => [one.method, one.path, one.body]).sort((a, b) => a[1].localeCompare(b[1]));
  assert.deepEqual(sent, [
    ["GET", "/v1/invoices", { subscription: sub.subscriptionId, limit: "5", expand: { 0: "data.payments" } }],
    ["GET", "/v1/subscriptions/" + sub.subscriptionId, {}]
  ]);
  assert.equal(seen.periodEnd, Date.UTC(2027, 1, 5, 18, 0, 0));
  assert.deepEqual(Object.keys(seen).sort(), ["invoices", "periodEnd", "status"]);
});

withRig("changeSubscription: a new card on a past due plan pays the open bill, and is asked once however often it is sent", async (r) => {
  const sub = await runningPlan(r);
  const pays = () => r.stub.requests.filter((one) => /\/pay$/.test(one.path));
  const good = await saveCard(r, sub.customerId);
  await r.gateway.changeSubscription(sub.subscriptionId, { pm: good });
  assert.equal(pays().length, 0, "nothing is open, so nothing is paid");

  r.stub.renew(sub.subscriptionId, "failed");
  const bill = (await r.gateway.subscription(sub.subscriptionId)).invoices[0];
  const bad = await saveCard(r, sub.customerId, "pm_card_chargeCustomerFail");
  await Promise.all([1, 2, 3].map(() => r.gateway.changeSubscription(sub.subscriptionId, { pm: bad })));
  assert.equal(pays().length, 3);
  assert.equal(new Set(pays().map((one) => one.headers["idempotency-key"])).size, 1, "the page, the webhook and the sweep are one try");
  assert.deepEqual(pays()[0].body, { payment_method: bad, off_session: "true" });
  assert.equal(pays()[0].path, "/v1/invoices/" + bill.id + "/pay");

  // The next period has begun and its bill is still a draft: the open one is the one to pay.
  r.stub.renew(sub.subscriptionId, "draft");
  await r.gateway.changeSubscription(sub.subscriptionId, { pm: good });
  const now = await r.gateway.subscription(sub.subscriptionId);
  assert.deepEqual([now.status, now.invoices[0].id, now.invoices[0].paid], ["active", bill.id, true]);
});

withRig("changeSubscription: a bill that was paid in the same second is not an error, and is not paid again", async (r) => {
  const sub = await runningPlan(r);
  r.stub.renew(sub.subscriptionId, "failed");
  const bill = (await r.gateway.subscription(sub.subscriptionId)).invoices[0];
  const pm = await saveCard(r, sub.customerId);
  const late = makeGateway({ secretKey: SECRET, apiBase: r.stub.url, testMode: true, now: r.stub.now,
    fetch: (url, init) => {
      if (/\/pay$/.test(String(url))) r.stub.confirm(bill.intentId, "pm_card_visa");
      return fetch(url, init);
    } });
  assert.equal((await late.changeSubscription(sub.subscriptionId, { pm })).status, "active");
  assert.equal((await r.gateway.get(bill.intentId)).capturedCents, PLAN.priceCents);
});

withRig("changeSubscription: when it is not known whether the open bill was paid, it says so, and sending it again pays once", async (r) => {
  const sub = await runningPlan(r);
  r.stub.renew(sub.subscriptionId, "failed");
  const pm = await saveCard(r, sub.customerId);
  const real = r.gateway;
  let cut = 4;
  const shaky = makeGateway({ secretKey: SECRET, apiBase: r.stub.url, testMode: true, now: r.stub.now, sleep: async () => {},
    fetch: async (url, init) => {
      const answer = await fetch(url, init);
      if (/\/pay$/.test(String(url)) && cut > 0) { cut -= 1; throw new Error("cut off"); }
      return answer;
    } });
  assert.equal((await caught(shaky.changeSubscription(sub.subscriptionId, { pm }))).status, 0);
  await shaky.changeSubscription(sub.subscriptionId, { pm });
  const now = await real.subscription(sub.subscriptionId);
  assert.deepEqual([now.status, now.invoices[0].paid, now.invoices.length], ["active", true, 2]);
});

withRig("changeSubscription: the item is replaced, not added to, with no proration", async (r) => {
  const sub = await runningPlan(r);
  const itemId = r.stub.find(sub.subscriptionId).items.data[0].id;
  const pm = await saveCard(r, sub.customerId);
  await r.gateway.changeSubscription(sub.subscriptionId, { plan: { id: "plus", priceCents: 12900, interval: "month" }, pm });
  const sent = r.last();
  assert.equal(sent.method + " " + sent.path, "POST /v1/subscriptions/" + sub.subscriptionId);
  assert.deepEqual(sent.body, {
    default_payment_method: pm,
    items: { 0: { id: itemId, price_data: { currency: "usd", product: "core_plan", unit_amount: "12900", recurring: { interval: "month" } } } },
    proration_behavior: "none"
  });
  assert.match(sent.headers["idempotency-key"], new RegExp("^change:" + sub.subscriptionId + ":[0-9a-f]{16}$"));
  assert.equal(r.stub.find(sub.subscriptionId).items.data.length, 1);

  await r.gateway.changeSubscription(sub.subscriptionId, { pm });
  assert.deepEqual(r.last().body, { default_payment_method: pm }, "a new card alone changes only the card");
  r.stub.advance(32 * DAY);
  assert.equal((await r.gateway.subscription(sub.subscriptionId)).invoices[0].amountCents, 12900);
});

withRig("unsubscribe: at the period's end, at once, and an unpaid plan with its first bill", async (r) => {
  const sub = await runningPlan(r);
  await r.gateway.unsubscribe(sub.subscriptionId, { atPeriodEnd: true });
  assert.deepEqual([r.last().method, r.last().path, r.last().body], ["POST", "/v1/subscriptions/" + sub.subscriptionId, { cancel_at_period_end: "true" }]);
  assert.match(r.last().headers["idempotency-key"], /^unsubscribe:/);
  await r.gateway.unsubscribe(sub.subscriptionId);
  assert.deepEqual([r.last().method, r.last().path, r.last().body], ["DELETE", "/v1/subscriptions/" + sub.subscriptionId, {}]);
  assert.match(r.last().headers["idempotency-key"], /^unsubscribe:/);

  const unpaid = await r.gateway.subscribe({ id: "pu_2", customerId: sub.customerId, plan: PLAN });
  const invoiceId = r.stub.find(unpaid.subscriptionId).latest_invoice;
  await r.gateway.unsubscribe(unpaid.subscriptionId, { atPeriodEnd: true });
  assert.deepEqual(r.stub.requests.slice(-2).map((one) => one.method + " " + one.path), ["POST /v1/invoices/" + invoiceId + "/void", "DELETE /v1/subscriptions/" + unpaid.subscriptionId]);
  assert.equal(r.stub.find(unpaid.intentId).status, "canceled");
});

withRig("unsubscribe: a customer who paid at the same moment keeps the plan, and the caller is told", async (r) => {
  const customerId = await customerOf(r);
  const sub = await r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN });
  const slow = makeGateway({ secretKey: SECRET, apiBase: r.stub.url, testMode: true, fetch: (url, init) => {
    if (url.endsWith("/void")) r.stub.confirm(sub.intentId, "pm_card_visa");
    return fetch(url, init);
  } });
  assert.equal((await caught(slow.unsubscribe(sub.subscriptionId))).code, "gateway");
  assert.equal((await r.gateway.subscription(sub.subscriptionId)).status, "active");
});

withRig("cancel: the first payment of a plan is called off by voiding its invoice", async (r) => {
  const customerId = await customerOf(r);
  const sub = await r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN });
  const invoiceId = r.stub.find(sub.subscriptionId).latest_invoice;
  assert.equal((await r.gateway.cancel(sub.intentId)).status, "canceled");
  const asked = r.stub.requests.find((one) => one.path === "/v1/invoice_payments");
  assert.deepEqual(asked.body, { payment: { type: "payment_intent", payment_intent: sub.intentId }, status: "open", limit: "1" });
  assert.equal(r.stub.find(invoiceId).status, "void");
});

/* ---------- a key on every write ---------- */

withRig("every write has an Idempotency-Key, no read has one, and no two writes share one", async (r) => {
  const customerId = await customerOf(r);
  const pm = await saveCard(r, customerId);
  await r.gateway.charge(chargeArgs(customerId, pm));
  const hold = await held(r);
  await r.gateway.capture(hold.intentId, 100);
  await r.gateway.refund({ id: "rf_1", intentId: hold.intentId, amountCents: 100 });
  const other = await held(r, 5000, "py_other");
  await r.gateway.cancel(other.intentId);
  const sub = await runningPlan(r);
  await r.gateway.changeSubscription(sub.subscriptionId, { pm });
  await r.gateway.subscription(sub.subscriptionId);
  await r.gateway.unsubscribe(sub.subscriptionId, { atPeriodEnd: true });
  await r.gateway.unsubscribe(sub.subscriptionId);
  await r.gateway.forget(pm);
  const writes = r.stub.requests.filter((one) => one.method !== "GET");
  for (const one of writes) assert.ok(one.headers["idempotency-key"], one.method + " " + one.path + " has no key");
  // The same client is looked up more than once with the same key, which is what it is for.
  const keys = writes.filter((one) => one.path !== "/v1/customers").map((one) => one.headers["idempotency-key"]);
  assert.equal(new Set(keys).size, keys.length, "keys are not shared");
  for (const one of r.stub.requests.filter((it) => it.method === "GET")) assert.equal(one.headers["idempotency-key"], undefined);
});

/* ---------- trying again ---------- */

function charges(r) {
  return r.stub.requests.filter((one) => one.path === "/v1/payment_intents" && one.body.off_session);
}

for (const status of [500, 503, 429, 409]) {
  withRig("a " + status + " is tried again with the same key and a growing pause", async (r) => {
    const customerId = await customerOf(r);
    const pm = await saveCard(r, customerId);
    r.stub.fail(2, status);
    const state = await r.gateway.charge(chargeArgs(customerId, pm));
    assert.equal(state.status, "succeeded");
    assert.equal(charges(r).length, 3);
    assert.deepEqual(charges(r).map((one) => one.headers["idempotency-key"]), ["charge:py_9", "charge:py_9", "charge:py_9"]);
    assert.deepEqual(r.pauses, [250, 500]);
  });
}

withRig("a dropped connection after the money moved does not take it twice", async (r) => {
  const customerId = await customerOf(r);
  const pm = await saveCard(r, customerId);
  r.stub.drop(2);
  const state = await r.gateway.charge(chargeArgs(customerId, pm));
  assert.equal(state.status, "succeeded");
  assert.equal(charges(r).length, 3, "asked three times");
  const seen = await r.gateway.charge(chargeArgs(customerId, pm));
  assert.equal(seen.intentId, state.intentId, "one intent");
  assert.equal(seen.chargeId, state.chargeId, "one charge");
});

withRig("a dropped connection during a decline, a refund, a capture, a cancel and a change is safe too", async (r) => {
  const customerId = await customerOf(r);
  const bad = await saveCard(r, customerId, "pm_card_chargeCustomerFail");
  r.stub.drop(1);
  assert.equal((await r.gateway.charge(chargeArgs(customerId, bad))).status, "failed");

  const hold = await held(r);
  r.stub.drop(1);
  assert.equal((await r.gateway.capture(hold.intentId, 3000)).capturedCents, 3000);
  r.stub.drop(1);
  await r.gateway.refund({ id: "rf_1", intentId: hold.intentId, amountCents: 1000 });
  assert.equal((await r.gateway.get(hold.intentId)).refundedCents, 1000, "refunded once");

  const other = await held(r, 5000, "py_other");
  r.stub.drop(1);
  assert.equal((await r.gateway.cancel(other.intentId)).status, "canceled");

  const sub = await runningPlan(r);
  r.stub.drop(1);
  await r.gateway.unsubscribe(sub.subscriptionId);
  assert.equal((await r.gateway.subscription(sub.subscriptionId)).status, "canceled");
});

withRig("a capture that got through on the last try before giving up is found done the next time", async (r) => {
  const hold = await held(r);
  r.stub.drop(50); // more than enough: Deno resends a cut request by itself before our own tries begin
  const err = await caught(r.gateway.capture(hold.intentId, 3000));
  r.stub.drop(0);
  assert.deepEqual([err.code, err.status], ["gateway", 0]);
  assert.equal((await r.gateway.capture(hold.intentId, 3000)).capturedCents, 3000);
});

withRig("giving up after four tries: it throws and never looks like success", async (r) => {
  const customerId = await customerOf(r);
  const pm = await saveCard(r, customerId);
  r.stub.fail(4, 500);
  const err = await caught(r.gateway.charge(chargeArgs(customerId, pm)));
  assert.deepEqual([err.code, err.status], ["gateway", 500]);
  assert.equal(charges(r).length, 4);
  assert.deepEqual(r.pauses, [250, 500, 1000]);
});

withRig("an answer cut short is asked for again", async (r) => {
  let cuts = 0;
  const gateway = makeGateway({ secretKey: SECRET, apiBase: r.stub.url, testMode: true, sleep: async () => {}, fetch: async (url, init) => {
    const res = await fetch(url, init);
    if (cuts > 0) return res;
    cuts += 1;
    return new Response((await res.text()).slice(0, 40), { status: 200 });
  } });
  assert.match((await gateway.open(payArgs((await customerOf(r)), { id: "py_cut" }))).intentId, /^pi_/);
  assert.equal(r.stub.requests.filter((one) => one.headers["idempotency-key"] === "open:py_cut").length, 2);
});

withRig("Stripe's own word on trying again is followed", async (r) => {
  r.stub.fail(1, 500, { shouldRetry: false });
  assert.equal((await caught(r.gateway.customer({ client: ANA }))).status, 500);
  assert.equal(r.stub.requests.length, 1);
  r.stub.fail(1, 400, { shouldRetry: true });
  assert.match((await r.gateway.customer({ client: ANA })).customerId, /^cus_/);
});

withRig("an id used for another request is a 409, not a plain no: the first request may have taken money", async (r) => {
  const customerId = await customerOf(r);
  const pm = await saveCard(r, customerId);
  await r.gateway.charge(chargeArgs(customerId, pm));
  for (const change of [{ amountCents: 2600 }, { description: "Sample Barbers, booking SB-1043" }]) {
    const err = await caught(r.gateway.charge(chargeArgs(customerId, pm, change)));
    assert.deepEqual([err.code, err.status, err.detail.type], ["gateway", 409, "idempotency_error"]);
  }
});

withRig("a refused request is not tried again", async (r) => {
  await caught(r.gateway.get("pi_missing"));
  assert.equal(r.stub.requests.length, 1);
  assert.deepEqual(r.pauses, []);
});

test("an address that does not answer: status 0, in plain words", async () => {
  const gateway = makeGateway({ secretKey: SECRET, apiBase: "http://127.0.0.1:1", testMode: true, retries: 1, sleep: async () => {} });
  const err = await caught(gateway.get("pi_1"));
  assert.deepEqual([err.code, err.status, err.message], ["gateway", 0, "The payment service could not be reached."]);
});

test("an answer that never comes is given up on", async () => {
  const never = (url, init) => new Promise((resolve, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)));
  // The timer behind the time-out does not keep Node running by itself.
  const awake = setInterval(() => {}, 1000);
  try {
    const gateway = makeGateway({ secretKey: SECRET, fetch: never, retries: 0, timeoutMs: 5 });
    assert.equal((await caught(gateway.get("pi_1"))).status, 0);
  } finally {
    clearInterval(awake);
  }
});

/* ---------- every status ---------- */

/* A gateway whose Stripe answers with whatever the test says. */
function canned(answer, status = 200) {
  const sent = [];
  const fake = async (url, init) => {
    sent.push({ url, init });
    const body = typeof answer === "function" ? answer(url, init) : answer;
    return new Response(JSON.stringify(body), { status, headers: { "request-id": "req_1" } });
  };
  return { gateway: makeGateway({ secretKey: SECRET, webhookSecret: WEBHOOK, fetch: fake, now: () => START, sleep: async () => {} }), sent };
}

function intentOf(status, extra) {
  return Object.assign({ id: "pi_1", object: "payment_intent", amount: 5000, amount_capturable: 0, amount_received: 0, metadata: {}, status }, extra);
}

test("payment intents: every status Stripe has, on the page and with nobody there", async () => {
  const table = {
    requires_payment_method: ["open", "failed"], requires_confirmation: ["open", "failed"], requires_action: ["needs_action", "failed"],
    processing: ["processing", "processing"], requires_capture: ["authorized", "authorized"], succeeded: ["succeeded", "succeeded"], canceled: ["canceled", "canceled"]
  };
  for (const [status, [onPage, saved]] of Object.entries(table)) {
    assert.equal((await canned(intentOf(status)).gateway.get("pi_1")).status, onPage, status);
    const state = await canned(intentOf(status, { metadata: { core_flow: "saved" } })).gateway.get("pi_1");
    assert.equal(state.status, saved, status + ", saved card");
    assert.equal(state.failure !== null, saved === "failed", status + ": a reason when it failed");
  }
});

test("setup intents: every status Stripe has", async () => {
  const table = { requires_payment_method: "open", requires_confirmation: "open", requires_action: "needs_action", processing: "processing", succeeded: "succeeded", canceled: "canceled" };
  for (const [status, want] of Object.entries(table)) {
    assert.equal((await canned({ id: "seti_1", object: "setup_intent", metadata: {}, status }).gateway.get("seti_1")).status, want, status);
  }
});

test("subscriptions: every status Stripe has, in four words", async () => {
  const table = { incomplete: "incomplete", incomplete_expired: "canceled", trialing: "active", active: "active", past_due: "past_due", unpaid: "past_due", paused: "past_due", canceled: "canceled" };
  for (const [status, want] of Object.entries(table)) {
    const { gateway } = canned((url) => (url.includes("/v1/invoices") ? { object: "list", data: [] } : { id: "sub_1", object: "subscription", status, items: { data: [{ current_period_end: 1800000000 }] } }));
    assert.deepEqual(await gateway.subscription("sub_1"), { status: want, periodEnd: 1800000000000, invoices: [] }, status);
  }
});

test("a status this file does not know is an error, never a guess", async () => {
  for (const [id, object] of [["pi_1", "payment_intent"], ["seti_1", "setup_intent"]]) {
    const err = await caught(canned({ id, object, status: "half_done", metadata: {} }).gateway.get(id));
    assert.deepEqual([err.code, err.status], ["gateway", 502]);
  }
  const err = await caught(canned((url) => (url.includes("/v1/invoices") ? { data: [] } : { id: "sub_1", object: "subscription", status: "half_done", items: { data: [] } })).gateway.subscription("sub_1"));
  assert.equal(err.status, 502);
});

test("a method that is not a card still reads as one line", async () => {
  const state = await canned(intentOf("processing", { payment_method: { id: "pm_1", type: "us_bank_account", us_bank_account: { last4: "6789" } } })).gateway.get("pi_1");
  assert.deepEqual(state.card, { pm: "pm_1", brand: "us_bank_account", last4: "6789", expMonth: null, expYear: null });
});

test("a refund that is not finished yet says so", async () => {
  for (const status of ["pending", "requires_action", "succeeded", "failed", "canceled"]) {
    const failure = { failed: "unknown", canceled: "canceled" }[status] || null;
    assert.deepEqual(await canned({ id: "re_1", object: "refund", status }).gateway.refund({ id: "rf_1", intentId: "pi_1", amountCents: 100 }), { refundRef: "re_1", status, failure, waitsFor: null });
  }
});

test("a saved card that stops to wait for the bank is given up, and stays failed when read again", async () => {
  const waiting = intentOf("requires_action", { metadata: { core_flow: "saved" } });
  const { gateway, sent } = canned(waiting);
  const state = await gateway.charge(chargeArgs("cus_1", "pm_1"));
  assert.deepEqual([state.status, state.failure.code], ["failed", "authentication_required"]);
  assert.match(sent[1].url, /\/v1\/payment_intents\/pi_1\/cancel$/);
  assert.equal(sent[1].init.body, "cancellation_reason=abandoned");
  const later = await canned(Object.assign({}, waiting, { status: "canceled", cancellation_reason: "abandoned" })).gateway.get("pi_1");
  assert.deepEqual([later.status, later.failure.code], ["failed", "authentication_required"]);
});

test("a bank that says no when a hold is taken: the state comes back with the reason, not paid", async () => {
  const hold = intentOf("requires_capture", { amount_capturable: 5000, capture_method: "manual" });
  const fake = async (url) => (url.endsWith("/capture")
    ? new Response(JSON.stringify({ error: { type: "card_error", code: "card_declined", message: "Your card was declined." } }), { status: 402 })
    : new Response(JSON.stringify(hold), { status: 200 }));
  const state = await makeGateway({ secretKey: SECRET, fetch: fake }).capture("pi_1", 5000);
  assert.deepEqual([state.status, state.capturedCents, state.failure.code], ["authorized", 0, "card_declined"]);
});

withRig("a decline reads in Stripe's words for customers, and a bank's no can be tried again", async (r) => {
  const customerId = await customerOf(r);
  const it = await r.gateway.open(payArgs(customerId));
  r.stub.confirm(it.intentId, "pm_card_chargeDeclined");
  assert.deepEqual((await r.gateway.get(it.intentId)).failure, { code: "card_declined", message: "Your card was declined." });
  r.stub.confirm(it.intentId, "pm_card_authenticationRequired", { approve: false });
  const state = await r.gateway.get(it.intentId);
  assert.deepEqual([state.status, state.failure.code], ["open", "payment_intent_authentication_failure"]);
  assert.equal(state.card.last4, "3184", "the card that failed is named");
});

for (const bankNoHasCharge of [true, false]) {
  withRig("attemptId: a decline and a bank's no are two tries, " + (bankNoHasCharge ? "with" : "without") + " a charge for the second", async (r) => {
    const customerId = await customerOf(r);
    for (const mode of ["pay", "setup"]) {
      const it = await r.gateway.open(payArgs(customerId, { id: "py_" + mode, mode, saveCard: true }));
      const tries = [];
      const look = async () => { tries.push((await r.gateway.get(it.intentId)).attemptId); };
      r.stub.confirm(it.intentId, "pm_card_chargeDeclined");
      await look();
      r.stub.confirm(it.intentId, "pm_card_authenticationRequired", { approve: false });
      await look();
      r.stub.confirm(it.intentId, "pm_card_authenticationRequired", { approve: false });
      await look();
      r.stub.confirm(it.intentId, "pm_card_visa");
      await look();
      assert.equal(new Set(tries).size, 4, mode + ": " + tries.join(" "));
      assert.ok(tries.every((one) => typeof one === "string" && one.length > 0));
    }
  }, { bankNoHasCharge });
}

/* ---------- holds, and what happens in Stripe's dashboard ---------- */

withRig("captureBefore is Stripe's own time, in milliseconds", async (r) => {
  const hold = await held(r);
  assert.equal((await r.gateway.get(hold.intentId)).captureBefore, START + 7 * DAY);
});

withRig("a refund made in the dashboard shows, on a payment and on a part capture", async (r) => {
  const it = await paid(r);
  r.stub.refundOutside(it.intentId, 1200);
  const state = await r.gateway.get(it.intentId);
  assert.deepEqual([state.status, state.capturedCents, state.refundedCents], ["succeeded", 4500, 1200]);

  const hold = await held(r, 5000);
  assert.equal((await r.gateway.capture(hold.intentId, 2000)).refundedCents, 0, "letting go of 30 dollars is not a refund");
  r.stub.refundOutside(hold.intentId, 700);
  assert.equal((await r.gateway.get(hold.intentId)).refundedCents, 700);
});

withRig("a dashboard refund of exactly the part that was let go is a refund", async (r) => {
  const hold = await held(r, 5000);
  assert.deepEqual((await r.gateway.capture(hold.intentId, 3000)).refunds, []);
  r.stub.refundOutside(hold.intentId, 2000);
  const state = await r.gateway.get(hold.intentId);
  assert.deepEqual([state.refundedCents, state.refunds.map((one) => [one.refundId, one.amountCents])], [2000, [[null, 2000]]]);
});

/* Stripe since 2025-03-31.basil: letting go of a hold makes no refund, leaves amount_refunded alone and
   sends no charge.refunded. A charge without its list of refunds has only that sum to go by. */
test("Stripe's own sum is what went back, however much of the hold was never taken", async () => {
  const read = async (refunded) => {
    const charge = { id: "ch_1", object: "charge", amount: 5000, amount_captured: 4000, amount_refunded: refunded, disputed: false };
    return canned(intentOf("succeeded", { amount: 5000, amount_received: 4000, latest_charge: charge })).gateway.get("pi_1");
  };
  for (const [refunded, says] of [[0, 0], [700, 700], [1000, 1000], [1001, 1001], [4000, 4000], [5000, 4000]]) {
    const state = await read(refunded);
    assert.deepEqual([state.capturedCents, state.refundedCents, "refunds" in state], [4000, says, false], "amount_refunded " + refunded);
  }
});

/* The same, all the way: a table held for with $60, a no-show that takes $40 of it, what the owner gives back, the
   event Stripe sends about it, and the books. With Stripe's list of refunds, and with nothing but its sum. */
for (const refundsListed of [true, false]) {
  for (const [cents, where] of [[1000, "here"], [4000, "here"], [1000, "in the dashboard"], [4000, "in the dashboard"]]) {
    withRig("hold $60, take $40, refund " + cents / 100 + " " + where + ": the books say so, " + (refundsListed ? "with" : "without") + " the list of refunds", async (r) => {
      await load();
      const shop = Object.assign(restaurant(), { tz: "America/Los_Angeles" });
      const clock = { now: r.stub.now, set: (to) => r.stub.advance(to - r.stub.now()) };
      const store = globalThis.CoreStoreLocal.open(shop.id, { memory: true, now: clock.now });
      const rig = await build(shop, { clock, store, gateway: r.gateway, play: async (intentId) => r.stub.confirm(intentId, "pm_card_visa") });
      const tell = async (type, about) => {
        const { body, signature } = r.stub.signedEvent(type, about);
        const event = await r.gateway.event(body, signature);
        return rig.ok("sys.event", event, rig.system);
      };

      const made = await rig.ok("book.start", { lines: [{ id: "dinner" }], partySize: 3, slot: { start: rig.at("2027-01-06 19:00") }, client: rig.someone(), agreed: true, idem: rig.idem() });
      assert.deepEqual([made.payment.mode, made.payment.holdCents], ["hold", 6000]);
      assert.equal((await rig.pay(made.payment)).ok, true);
      const booking = (await rig.rows("bookings"))[0];
      await rig.store.update("bookings", booking.id, { quote: Object.assign({}, booking.quote, { policy: Object.assign({}, booking.quote.policy, { noShowFeeCents: 4000 }) }) });
      clock.set(rig.at("2027-01-06 19:40"));
      await rig.ok("admin.booking.noShow", { id: booking.id, fee: "policy" }, rig.owner);
      const hold = async () => { const row = await rig.store.get("payments", made.payment.id); return [row.status, row.captured_cents, row.refunded_cents]; };
      assert.deepEqual(await hold(), ["succeeded", 4000, 0]);
      const { latest_charge: chargeId, id: intentId } = r.stub.find((await rig.store.get("payments", made.payment.id)).intent_id);
      assert.equal(r.stub.find(chargeId).amount_refunded, 0, "letting go of $20 is not a refund");
      await rig.check();

      if (where === "here") {
        const back = await rig.ok("admin.refund", { paymentId: made.payment.id, amountCents: cents, idem: rig.idem() }, rig.owner);
        assert.deepEqual([back.refundedCents, back.leftCents], [cents, 4000 - cents]);
      } else r.stub.refundOutside(intentId, cents);
      await tell("charge.refunded", chargeId);
      await tell("charge.refunded", chargeId);
      await rig.sweep();
      assert.deepEqual(await hold(), ["succeeded", 4000, cents]);
      assert.deepEqual((await rig.rows("refunds")).map((row) => [row.amount_cents, row.status]), [[cents, "succeeded"]]);
      const day = await rig.ok("admin.money", { from: "2027-01-06", to: "2027-01-06" }, rig.owner);
      assert.deepEqual([day.feesCents, day.refundsCents, day.netCents], [4000, cents, 4000 - cents]);
      await rig.check();
    }, { refundsListed });
  }
}

withRig("more refunds than Stripe puts on a charge: the whole list is read", async (r) => {
  const it = await paid(r);
  const made = [];
  for (let n = 0; n < 12; n += 1) made.push(r.stub.refundOutside(it.intentId, 100).id);
  await r.stub.failRefund(made[0]);
  const state = await r.gateway.get(it.intentId);
  assert.deepEqual([state.refundedCents, state.refunds.length, state.refunds[0].status], [1100, 12, "failed"]);
  assert.equal(r.last().path, "/v1/refunds");
});

test("the words for a refund: only one that failed or was canceled has failed, and an answer without a list says nothing", async () => {
  const charge = (refunds) => ({ id: "ch_1", object: "charge", amount: 4500, amount_refunded: 0, disputed: false, refunds });
  const row = (status, more) => Object.assign({ id: "re_" + status, object: "refund", amount: 100, status, reason: null, metadata: {}, balance_transaction: "txn_1" }, more);
  const read = async (refunds) => canned(intentOf("succeeded", { amount: 4500, amount_received: 4500, latest_charge: charge(refunds) })).gateway.get("pi_1");
  const rows = [row("canceled"), row("failed", { failure_reason: "expired_or_canceled_card" }), row("requires_action"), row("pending"), row(null), row("succeeded")];
  const state = await read({ object: "list", data: rows, has_more: false });
  assert.deepEqual(state.refunds.map((one) => [one.status, one.failure]), [
    ["succeeded", null], ["pending", null], ["pending", null], ["pending", null], ["failed", "expired_or_canceled_card"], ["failed", "canceled"]
  ]);
  assert.equal(state.refundedCents, 400);
  // Only the shop's own balance is a reason the owner can do something about.
  const waits = await read({ object: "list", data: [row("pending", { pending_reason: "charge_pending" }), row("pending", { pending_reason: "insufficient_funds" }), row("succeeded", { pending_reason: "insufficient_funds" })], has_more: false });
  assert.deepEqual(waits.refunds.map((one) => one.waitsFor), [null, "balance", null]);
  assert.ok(!("refunds" in (await read(undefined))));
});

test("the README asks Stripe to tell about refunds the bank sends back", () => {
  const text = fs.readFileSync(new URL("../../README.md", import.meta.url), "utf8");
  for (const name of ["refund.updated", "refund.failed"]) assert.ok(text.includes("   - `" + name + "`\n"), name);
});

withRig("a dispute shows", async (r) => {
  const it = await paid(r);
  assert.equal((await r.gateway.get(it.intentId)).disputed, false);
  r.stub.dispute(it.intentId);
  const state = await r.gateway.get(it.intentId);
  assert.deepEqual([state.status, state.disputed], ["succeeded", true]);
});

/* ---------- plans over time ---------- */

withRig("a renewal that is still a draft is not shown as unpaid", async (r) => {
  const sub = await runningPlan(r);
  r.stub.renew(sub.subscriptionId, "draft");
  const seen = await r.gateway.subscription(sub.subscriptionId);
  assert.deepEqual([seen.status, seen.invoices.length, seen.invoices[0].paid], ["active", 1, true]);
});

withRig("renew: a paid bill and a failed one", async (r) => {
  const sub = await runningPlan(r);
  r.stub.renew(sub.subscriptionId, "paid");
  r.stub.renew(sub.subscriptionId, "failed");
  const seen = await r.gateway.subscription(sub.subscriptionId);
  assert.deepEqual([seen.status, seen.invoices.map((one) => one.paid)], ["past_due", [false, true, true]]);
  assert.equal(new Set(seen.invoices.map((one) => one.intentId)).size, 3);
});

withRig("a first payment nobody made within a day is over, and so is the plan", async (r) => {
  const customerId = await customerOf(r);
  const sub = await r.gateway.subscribe({ id: "pu_1", customerId, plan: PLAN });
  r.stub.advance(DAY);
  assert.equal((await r.gateway.subscription(sub.subscriptionId)).status, "canceled");
  assert.equal((await r.gateway.get(sub.intentId)).status, "canceled");
  await r.gateway.unsubscribe(sub.subscriptionId);
});

/* ---------- events ---------- */

withRig("event: a good signature, for each kind of thing an event is about", async (r) => {
  const it = await paid(r);
  const step = await r.gateway.open(payArgs(await customerOf(r), { id: "py_step", mode: "setup" }));
  const sub = await runningPlan(r);
  const invoiceId = r.stub.find(sub.subscriptionId).latest_invoice;
  const chargeId = r.stub.find(it.intentId).latest_charge;
  const refund = r.stub.refundOutside(it.intentId, 100);
  const dispute = r.stub.dispute(it.intentId);
  const cases = [
    ["payment_intent.succeeded", it.intentId, it.intentId, null],
    ["setup_intent.succeeded", step.intentId, step.intentId, null],
    ["charge.refunded", chargeId, it.intentId, null],
    ["refund.created", refund, it.intentId, null],
    ["refund.updated", refund, it.intentId, null],
    ["refund.failed", refund, it.intentId, null],
    ["charge.dispute.created", dispute, it.intentId, null],
    ["customer.subscription.updated", sub.subscriptionId, null, sub.subscriptionId],
    ["invoice.paid", invoiceId, sub.intentId, sub.subscriptionId],
    ["invoice_payment.paid", { id: "inpay_1", object: "invoice_payment", payment: { type: "payment_intent", payment_intent: sub.intentId } }, sub.intentId, null],
    ["customer.created", { id: "cus_1", object: "customer" }, null, null]
  ];
  for (const [type, object, intentId, subscriptionId] of cases) {
    const { event, body, signature } = r.stub.signedEvent(type, object);
    assert.deepEqual(await r.gateway.event(body, signature), { id: event.id, type, intentId, subscriptionId }, type);
    assert.equal((await r.gateway.event(new TextEncoder().encode(body), signature)).id, event.id, type + " as bytes");
  }
});

withRig("event: a draft invoice has no payment yet, and nothing is asked", async (r) => {
  const sub = await runningPlan(r);
  const draft = r.stub.renew(sub.subscriptionId, "draft");
  const before = r.stub.requests.length;
  const { body, signature } = r.stub.signedEvent("invoice.created", draft.id);
  assert.deepEqual(Object.assign(await r.gateway.event(body, signature), { id: "" }), { id: "", type: "invoice.created", intentId: null, subscriptionId: sub.subscriptionId });
  assert.equal(r.stub.requests.length, before);
});

test("event: what is refused, and with bad_signature every time", async () => {
  const gateway = makeGateway({ secretKey: SECRET, webhookSecret: WEBHOOK, now: () => START });
  const at = START / 1000;
  const body = JSON.stringify({ id: "evt_1", type: "payment_intent.succeeded", data: { object: { id: "pi_1", object: "payment_intent" } } });
  const good = signBody(body, WEBHOOK, at);
  const hash = good.split("v1=")[1];
  assert.equal((await gateway.event(body, good)).intentId, "pi_1");

  const refused = {
    "another secret": [body, signBody(body, "whsec_other", at)],
    "a changed body": [body.replace("pi_1", "pi_2"), good],
    "a changed time": [body, good.replace("t=" + at, "t=" + (at + 1))],
    "six minutes old": [body, signBody(body, WEBHOOK, at - 360)],
    "one second too old": [body, signBody(body, WEBHOOK, at - 301)],
    "no header": [body, null],
    "an empty header": [body, ""],
    "a header with no time": [body, "v1=" + hash],
    "a header with no v1": [body, "t=" + at + ",v0=" + hash],
    "a cut signature": [body, "t=" + at + ",v1=" + hash.slice(0, 32)],
    "a longer signature": [body, "t=" + at + ",v1=" + hash + "00"],
    "a time that is not a number": [body, "t=soon,v1=" + hash],
    "no body": [undefined, good],
    "a body already parsed": [JSON.parse(body), good],
    "signed, but not JSON": ["not json", signBody("not json", WEBHOOK, at)],
    "signed, but not an event": ["{}", signBody("{}", WEBHOOK, at)]
  };
  for (const [why, [raw, header]] of Object.entries(refused)) {
    assert.equal((await caught(gateway.event(raw, header))).code, "bad_signature", why);
  }
  assert.equal((await gateway.event(body, signBody(body, WEBHOOK, at - 300))).id, "evt_1", "exactly five minutes is still fine");
});

test("event: two v1 values while the secret is being changed, in either order", async () => {
  const gateway = makeGateway({ secretKey: SECRET, webhookSecret: WEBHOOK, now: () => START });
  const body = JSON.stringify({ id: "evt_1", type: "customer.created", data: { object: { id: "cus_1", object: "customer" } } });
  const good = signBody(body, WEBHOOK, START / 1000);
  const other = signBody(body, "whsec_old", START / 1000).split(",")[1];
  assert.equal((await gateway.event(body, good + "," + other)).id, "evt_1");
  assert.equal((await gateway.event(body, good.replace(",", "," + other + ","))).id, "evt_1");
  assert.equal((await gateway.event(body, good + ",v0=abc")).id, "evt_1");
});

test("event: a body with letters outside ASCII, as text and as bytes", async () => {
  const gateway = makeGateway({ secretKey: SECRET, webhookSecret: WEBHOOK, now: () => START });
  const body = JSON.stringify({ id: "evt_1", type: "customer.created", data: { object: { id: "cus_1", object: "customer", name: "Zoë Łukasz 日本 💈" } } });
  const signature = signBody(body, WEBHOOK, START / 1000);
  const bytes = new TextEncoder().encode(body);
  assert.equal((await gateway.event(body, signature)).id, "evt_1");
  assert.equal((await gateway.event(bytes, signature)).id, "evt_1");
  assert.equal((await gateway.event(bytes.buffer, signature)).id, "evt_1");
  assert.equal((await caught(gateway.event(body.replace("Zoë", "Zoe"), signature))).code, "bad_signature");
});

test("event: a webhook secret that was never set lets nothing through", async () => {
  const body = JSON.stringify({ id: "evt_1", type: "customer.created" });
  for (const webhookSecret of [undefined, null, "", "  ", "undefined", "null"]) {
    const gateway = makeGateway({ secretKey: SECRET, webhookSecret, now: () => START });
    assert.equal((await caught(gateway.event(body, signBody(body, String(webhookSecret), START / 1000)))).code, "bad_signature", String(webhookSecret));
  }
});

withRig("event: an invoice whose payment can not be looked up throws, so that Stripe sends the event again", async (r) => {
  const sub = await runningPlan(r);
  const { body, signature } = r.stub.signedEvent("invoice.paid", r.stub.find(sub.subscriptionId).latest_invoice);
  r.stub.fail(4, 500);
  assert.deepEqual([(await caught(r.gateway.event(body, signature))).code], ["gateway"]);
  assert.equal((await r.gateway.event(body, signature)).intentId, sub.intentId);
});

/* ---------- keys, addresses and secrets ---------- */

test("an address that is not Stripe's own needs testMode and a test key", () => {
  const stub = "http://127.0.0.1:4242";
  const refused = [
    { secretKey: "sk_live_stub", apiBase: stub, testMode: true },
    { secretKey: "sk_live_stub", apiBase: stub },
    { secretKey: "rk_test_stub", apiBase: stub, testMode: true },
    { secretKey: SECRET, apiBase: stub },
    { secretKey: SECRET, apiBase: stub, testMode: "true" },
    { apiBase: stub, testMode: true },
    { secretKey: "sk_live_stub", apiBase: "https://api.stripe.com.example.com", testMode: true },
    { secretKey: "sk_live_stub", apiBase: "http://api.stripe.com" }
  ];
  for (const options of refused) {
    assert.throws(() => makeGateway(options), (err) => err.code === "gateway" && !err.message.includes("stub"), JSON.stringify(options));
  }
  makeGateway({ secretKey: "sk_live_stub", apiBase: "https://api.stripe.com/" });
  makeGateway({ secretKey: SECRET, apiBase: stub, testMode: true });
});

test("public: the page's key and whether money is real, and nothing else", () => {
  assert.deepEqual(makeGateway({ secretKey: SECRET, publishableKey: "pk_test_stub" }).public(), { stripeKey: "pk_test_stub", livemode: false });
  assert.deepEqual(makeGateway({ secretKey: "sk_live_stub", publishableKey: "pk_live_stub" }).public(), { stripeKey: "pk_live_stub", livemode: true });
  assert.deepEqual(makeGateway({ secretKey: "rk_live_stub", publishableKey: "pk_live_stub" }).public(), { stripeKey: "pk_live_stub", livemode: true });
});

test("a secret key can not be handed to the page, and keys of two kinds do not go together", () => {
  for (const options of [
    { secretKey: SECRET, publishableKey: SECRET },
    { secretKey: "sk_live_stub", publishableKey: "pk_test_stub" },
    { secretKey: SECRET, publishableKey: "pk_live_stub" }
  ]) assert.throws(() => makeGateway(options), (err) => err.code === "gateway" && !/stub/.test(err.message));
});

test("no key at all: refused in plain words before anything is sent", async () => {
  let asked = 0;
  const err = await caught(makeGateway({ fetch: () => { asked += 1; } }).get("pi_1"));
  assert.deepEqual([err.code, err.status, asked], ["gateway", 0, 0]);
});

test("an id can not reach another address", async () => {
  const { gateway, sent } = canned({});
  for (const id of ["pi_1/../../v1/customers", "pi_1?x=1", "pi_%2e", "", null, "cus_1", "pi_1 "]) assert.equal((await caught(gateway.get(id))).code, "gateway");
  for (const id of ["sub_1/x", "../x", ""]) {
    await caught(gateway.subscription(id));
    await caught(gateway.unsubscribe(id));
    await caught(gateway.changeSubscription(id, { pm: "pm_1" }));
  }
  await caught(gateway.forget("pm_1/detach"));
  assert.equal(sent.length, 0);
});

test("a redirect is not followed with the key in hand", async () => {
  let init = null;
  const fake = async (url, given) => {
    init = given;
    return new Response("", { status: 302, headers: { location: "https://elsewhere.example" } });
  };
  assert.equal((await caught(makeGateway({ secretKey: SECRET, fetch: fake }).get("pi_1"))).status, 302);
  assert.equal(init.redirect, "manual");
});

withRig("no key, client secret, email or name in any error, and nothing is logged", async (r) => {
  const said = [];
  const real = {};
  for (const name of ["log", "info", "warn", "error", "debug"]) {
    real[name] = console[name];
    console[name] = (...parts) => said.push(parts);
  }
  try {
    const customerId = await customerOf(r);
    const pm = await saveCard(r, customerId);
    const it = await paid(r);
    const wrongKey = makeGateway({ secretKey: "sk_test_wrong", apiBase: r.stub.url, testMode: true, webhookSecret: WEBHOOK, now: r.stub.now });
    const errors = [
      await caught(wrongKey.get(it.intentId)),                                                                       // Stripe quotes the key
      await caught(r.gateway.customer({ client: Object.assign({}, ANA, { id: "cl_2", email: "ana at example.com" }) })), // and the email
      await caught(r.gateway.cancel(it.intentId)),                                                                   // and the whole intent
      await caught(r.gateway.capture(it.intentId, 100)),
      await caught(r.gateway.refund({ id: "rf_9", intentId: it.intentId, amountCents: 999999 })),
      await caught(r.gateway.charge(chargeArgs(customerId, "pm_nosuch"))),
      await caught(r.gateway.charge(chargeArgs("cus_nosuch", pm))),
      await caught(r.gateway.open(payArgs(customerId, { amountCents: 1 }))),
      await caught(r.gateway.event("{}", "t=1,v1=00"))
    ];
    for (const err of errors) {
      const seen = [err.message, err.stack, JSON.stringify(err), JSON.stringify(err.detail || {}), String(err)].join("\n");
      for (const secret of ["sk_test", "whsec", "_secret_", "example.com", "Ana"]) assert.ok(!seen.includes(secret), secret + " in: " + seen);
      assert.ok(["gateway", "bad_signature"].includes(err.code));
    }
    assert.deepEqual([errors[0].status, errors[1].detail.code, errors[2].detail.code], [401, "email_invalid", "payment_intent_unexpected_state"]);
    assert.match(errors[0].detail.requestId, /^req_/, "enough to find it in the Stripe dashboard");
  } finally {
    Object.assign(console, real);
  }
  assert.deepEqual(said, []);
});

withRig("a state never carries the client secret", async (r) => {
  const it = await paid(r);
  assert.ok(!JSON.stringify(await r.gateway.get(it.intentId)).includes("_secret_"));
  const customerId = await customerOf(r);
  const bad = await saveCard(r, customerId, "pm_card_chargeCustomerFail");
  const state = await r.gateway.charge(chargeArgs(customerId, bad));
  assert.ok(!JSON.stringify(state).includes("_secret_"));
});

/* ---------- the stub itself ---------- */

async function raw(stub, method, path, body, headers = {}) {
  const res = await fetch(stub.url + path, {
    method, body: method === "POST" ? body : undefined,
    headers: Object.assign({ Authorization: "Bearer " + SECRET, "Stripe-Version": API_VERSION, "Content-Type": "application/x-www-form-urlencoded" }, headers)
  });
  return { status: res.status, headers: res.headers, body: await res.json() };
}

withRig("the stub names a parameter it does not know, at any depth", async ({ stub }) => {
  const old = await raw(stub, "POST", "/v1/payment_intents", "amount=4500&currency=usd&payment_method_types[0]=card");
  assert.deepEqual([old.status, old.body.error.code, old.body.error.param], [400, "parameter_unknown", "payment_method_types"]);
  const deep = await raw(stub, "POST", "/v1/payment_intents", "amount=4500&currency=usd&automatic_payment_methods[on]=true");
  assert.equal(deep.body.error.param, "automatic_payment_methods[on]");
  assert.equal((await raw(stub, "GET", "/v1/invoices?subscription_id=x")).body.error.param, "subscription_id");
  assert.equal((await raw(stub, "GET", "/v1/nothing")).status, 404);
});

withRig("the stub checks the key, the version, the encoding and the values", async ({ stub }) => {
  assert.equal((await raw(stub, "GET", "/v1/invoices", null, { Authorization: "Bearer sk_test_other" })).status, 401);
  assert.equal((await raw(stub, "GET", "/v1/invoices", null, { "Stripe-Version": "2020-01-01" })).status, 400);
  assert.equal((await raw(stub, "POST", "/v1/customers", "{}", { "Content-Type": "application/json" })).status, 400);
  for (const [body, code] of [["currency=usd", "parameter_missing"], ["amount=49&currency=usd", "amount_too_small"], ["amount=12.5&currency=usd", "parameter_invalid_integer"], ["amount=4500&currency=USD", "parameter_invalid"], ["amount=4500&currency=usd&capture_method=later", "parameter_invalid"]]) {
    const out = await raw(stub, "POST", "/v1/payment_intents", body);
    assert.deepEqual([out.status, out.body.error.code], [400, code], body);
  }
});

withRig("the stub's Idempotency-Key: the first answer again, or a 400 for another request", async ({ stub }) => {
  const key = { "Idempotency-Key": "k1" };
  const first = await raw(stub, "POST", "/v1/customers", "name=Ana", key);
  const again = await raw(stub, "POST", "/v1/customers", "name=Ana", key);
  assert.equal(again.body.id, first.body.id);
  assert.equal(again.headers.get("idempotent-replayed"), "true");
  const other = await raw(stub, "POST", "/v1/customers", "name=Bo", key);
  assert.deepEqual([other.status, other.body.error.type], [400, "idempotency_error"]);
  // A request refused for its parameters did not use the key up.
  assert.equal((await raw(stub, "POST", "/v1/customers", "nme=Ana", { "Idempotency-Key": "k2" })).status, 400);
  assert.equal((await raw(stub, "POST", "/v1/customers", "name=Ana", { "Idempotency-Key": "k2" })).status, 200);
});

withRig("the stub keeps no key in its list of requests", async ({ stub, gateway }) => {
  await gateway.customer({ client: ANA });
  assert.ok(!JSON.stringify(stub.requests).includes(SECRET));
});

withRig("the stub sends an event that a webhook can check", async (r) => {
  const { createServer } = await import("node:http");
  const got = [];
  const site = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", async () => {
      got.push(await r.gateway.event(Buffer.concat(chunks), req.headers["stripe-signature"]));
      res.end("ok");
    });
  });
  await new Promise((resolve) => site.listen(0, "127.0.0.1", resolve));
  try {
    const it = await paid(r);
    const sent = await r.stub.sendEvent("payment_intent.succeeded", it.intentId, "http://127.0.0.1:" + site.address().port + "/stripe-webhook");
    assert.deepEqual([sent.status, sent.text], [200, "ok"]);
    assert.deepEqual(got, [{ id: sent.event.id, type: "payment_intent.succeeded", intentId: it.intentId, subscriptionId: null }]);
  } finally {
    site.closeAllConnections();
    await new Promise((resolve) => site.close(resolve));
  }
});

withRig("the stub bills on the right day at the end of a short month", async (r) => {
  const sub = await runningPlan(r);
  r.stub.advance(40 * DAY);
  const seen = await r.gateway.subscription(sub.subscriptionId);
  assert.equal(new Date(seen.periodEnd).toISOString().slice(0, 10), "2027-03-31");
  assert.equal(seen.invoices.length, 2);
}, { now: () => Date.UTC(2027, 0, 31, 12, 0, 0) });
