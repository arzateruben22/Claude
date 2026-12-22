/* The payment gateway suite (API.md section 8).

   One suite, two gateways: gateway-demo.js and server/gateway-stripe.mjs.
   The operations are written once against the payment interface, so a gateway
   that passes this suite can stand in for the other. Everything the operations
   lean on is pinned here, including what happens when a call is refused or
   sent twice.

   How to run it

     import test from "node:test";
     import gatewayContract from "./gateway-contract.mjs";
     test("gateway contract", (t) => gatewayContract(t, makeGateway));

   makeGateway() may be async. Every call returns a fresh, empty harness:

     gateway                      the gateway under test
     finish(intentId, outcome)    the customer completing the payment step.
                                  outcome: "ok" | "declined" | "needs_bank".
                                  "ok" after "needs_bank" is the bank approving.
     cards                        { good, declined, needsBank }: the pm values of the three test cards
     saveCard(customerId, which)  leaves that test card saved on the customer and returns the pm
                                  to pass to charge(). which is a key of cards.
     advance(ms)                  optional. Moves the gateway's clock forward and lets everything that
                                  falls due happen: plans renew, holds lapse. May be async. Without it
                                  the tests that need time to pass are skipped.
     refunds                      optional. { fail(refundRef, why), pass(refundRef), slow(on), lowBalance(on) }:
                                  the bank sends a refund back, a refund that was on its way arrives,
                                  whether new ones start out on their way, and whether the shop's balance
                                  is too low for them. Without it those tests are skipped.
     close()                      optional. Called when a test is done.

   What this suite pins that API.md section 8 does not spell out

   1. Every state carries intentId. charge() returns only a state, and the
      caller needs the intent to capture, cancel or refund it later.
   2. A refused call throws { code: "gateway", message }. It never returns a
      state that looks like success, and it changes nothing. The error may also
      carry a status: 400 to 499 means nothing was done, but 0, 409, 429 and
      500 up mean the outcome is not known and the caller must not guess.
   3. Amounts are whole cents above zero. capture() and refund() need the
      amount spelled out: a missing amount is refused, never read as "all of it".
   4. Sending a call again is safe: open, charge, refund and subscribe by our
      id; capture by intent and amount; cancel, forget and unsubscribe always.
   5. A card is saved to a customer and charged for a customer. Saving or
      charging without one is refused.
   6. An attempt the customer can retry leaves the intent "open" with failure
      filled in. A saved-card charge that fails is "failed" for good.
   7. A refund does not change the status of its payment: it stays "succeeded"
      and capturedCents stays what was taken. refundedCents is the total that
      has gone back. Money that was only held and then let go (a canceled hold,
      the rest of a part capture, a lapsed hold) was never taken, so it is not
      counted as refunded.
   8. captureBefore is epoch milliseconds while the state is "authorized" and
      null in every other state.
   9. A hold saves the card too, so a fee above the hold can still be charged.
      It needs a customer, like every other way of saving a card.
  10. The same id with another amount is refused. It never makes a second
      intent, charge or refund. (Stripe refuses any difference at all, the
      description and the meta included, so a repeat has to be the same call.)
  11. A card can not be charged less than 50 cents (API.md section 5).
      A refund or a capture can be less.
  12. subscription() uses four words for its status: "incomplete" (the first
      payment is not made), "active", "past_due" (a renewal was not paid) and
      "canceled" (over, for whatever reason). A plan told to stop at the end of
      its period stays "active" until then. periodEnd is epoch milliseconds; it
      is only relied on while the plan is active or past due.
  13. A renewal is an invoice with an intent of its own. When the card fails,
      the intent is "open" with failure filled in, because it can be tried again.
  14. subscribe() answers status "incomplete" until the first payment is made.
      That payment is given up by canceling its intent or by unsubscribe(),
      and either way the customer can no longer pay it.
  15. changeSubscription() charges nothing at the time, with one exception: a
      new card on a plan that is past due is charged for the open bill at once.
      A new card that fails too is not an error: the card is changed and the
      plan stays past due. The next bill has a changed plan's price. A plan that renews by another interval is refused: Stripe would
      start a new period and bill at once, which is not "from the next bill on".
      What it returns is not pinned; read subscription() afterwards.
  16. unsubscribe() ends the plan now; { atPeriodEnd: true } ends it when the
      paid period is over, with no further bill. Either may be sent again. With
      atPeriodEnd a plan that was never paid for has no period, so it ends now.
  17. public() answers at once (not a promise).
  18. attemptId says which try a state is about. It is null until the first try,
      the same however often the state is read, and another one after every try
      that went through or was declined. While the customer's bank is being asked
      it may be either. The operations count declines by it.
  19. paymentId is meta.payment_id as it was given to open() or charge(), or
      null. It finds the payment of a charge whose answer was lost.
  20. refunds lists every refund of the payment, oldest first: { refundRef,
      refundId, amountCents, status, failure }. refundId is the id given to
      refund(), or null for one made on the provider's own site. status is
      "pending", "succeeded" or "failed"; failure is a word when it failed.
      A refund the bank sent back days later is "failed" there and is not in
      refundedCents any more. One that is only on its way still is. A gateway
      that can not tell leaves refunds out: never an empty list by mistake.
  21. waitsFor, in the answer of refund() and in each entry of refunds, is
      "balance" while the refund waits for the shop's own balance to cover it.
      It goes out by itself then, or it fails with "insufficient_funds". For
      any other refund it is null, also for one that waits for the bank. */

import { strict as assert } from "node:assert";

const PLAN = { id: "monthly", name: "Monthly", priceCents: 8900, interval: "month", serviceId: "session", perPeriod: 8, includes: [] };
const BIGGER_PLAN = { id: "monthly-plus", name: "Monthly plus", priceCents: 12900, interval: "month", serviceId: "session", perPeriod: null, includes: [] };
const YEARLY_PLAN = { id: "yearly", name: "Yearly", priceCents: 89000, interval: "year", serviceId: "session", perPeriod: 8, includes: [] };
const DAY_MS = 24 * 60 * 60 * 1000;
// Longer than any month and shorter than any two: one renewal of a monthly plan falls inside it.
const ONE_RENEWAL_MS = 32 * DAY_MS;
const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

/* An id shaped like ours: a prefix, an underscore, 20 random base32 characters. */
function newId(prefix) {
  const bytes = new Uint8Array(20);
  globalThis.crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += BASE32[b % 32];
  return prefix + "_" + out;
}

/* A client row as the operations pass it. The address and number are reserved for examples. */
function sampleClient() {
  const id = newId("cl");
  const email = "ana." + id.slice(3, 11) + "@example.com";
  return { id, shop_id: "sample-barbers", name: "Ana Sample", email, email_lc: email, phone: "+1 714 555 0100", phone_digits: "17145550100", customer_id: null };
}

async function customerOf(gateway) {
  const { customerId } = await gateway.customer({ client: sampleClient() });
  return customerId;
}

/* The marks the operations put on everything they open (API.md section 8, "What Stripe is told").
   The same payment always gets the same marks: a call sent again has to be the same call. */
function metaOf(paymentId) {
  return { shop_id: "sample-barbers", payment_id: paymentId, booking_id: "bk_" + paymentId.slice(3) };
}

/* Open an intent the way ops-pay does. Returns what open() gave plus what was asked. */
async function openIntent(gateway, mode, opts = {}) {
  const id = opts.id || newId("py");
  const customerId = opts.customerId || (await customerOf(gateway));
  const amountCents = mode === "setup" ? 0 : (opts.amountCents || 4500);
  const opened = await gateway.open({
    id, mode, amountCents, currency: "usd", customerId,
    saveCard: mode === "setup" || !!opts.saveCard,
    description: "Sample Barbers, booking SB-1042", meta: opts.meta || metaOf(id)
  });
  return Object.assign({ id, customerId, amountCents }, opened);
}

/* A payment the customer has completed. */
async function paid(h, amountCents, opts = {}) {
  const it = await openIntent(h.gateway, "pay", Object.assign({ amountCents }, opts));
  await h.finish(it.intentId, "ok");
  return it;
}

/* A hold the customer has agreed to. */
async function held(h, amountCents) {
  const it = await openIntent(h.gateway, "hold", { amountCents });
  await h.finish(it.intentId, "ok");
  return it;
}

function chargeArgs(customerId, pm, amountCents, extra) {
  const id = newId("py");
  return Object.assign({ id, amountCents, currency: "usd", customerId, pm, description: "Sample Barbers, booking SB-1042", meta: metaOf(id) }, extra || {});
}

function refundArgs(intentId, amountCents) {
  return { id: newId("rf"), intentId, amountCents, reason: "Customer asked" };
}

function isId(value, label) {
  assert.equal(typeof value, "string", label + " should be text");
  assert.ok(value.length > 0, label + " should not be empty");
}

/* A plan as subscribe() made it, before the customer has paid. */
async function newPlan(h, plan = PLAN) {
  const customerId = await customerOf(h.gateway);
  const id = newId("pu");
  const sub = await h.gateway.subscribe({ id, customerId, plan, meta: { shop_id: "sample-barbers", payment_id: newId("py"), purchase_id: id } });
  return Object.assign({ id, customerId }, sub);
}

/* A plan whose first payment is made. */
async function runningPlan(h, plan = PLAN) {
  const sub = await newPlan(h, plan);
  await h.finish(sub.intentId, "ok");
  return sub;
}

/* Check the listed fields of a state, one by one, so a gateway may carry more. */
function check(state, want, label) {
  assert.ok(state && typeof state === "object", label + ": no state came back");
  for (const key of Object.keys(want)) {
    assert.deepEqual(state[key], want[key], label + ": " + key);
  }
}

function checkCard(card, label) {
  assert.ok(card && typeof card === "object", label + ": the card is missing");
  isId(card.pm, label + ": card.pm");
  isId(card.brand, label + ": card.brand");
  assert.match(String(card.last4), /^\d{4}$/, label + ": card.last4");
  assert.ok(Number.isInteger(card.expMonth) && card.expMonth >= 1 && card.expMonth <= 12, label + ": card.expMonth");
  assert.ok(Number.isInteger(card.expYear) && card.expYear >= 2000, label + ": card.expYear");
}

function checkFailure(state, code, label) {
  assert.ok(state.failure && typeof state.failure === "object", label + ": failure should be filled in");
  assert.equal(state.failure.code, code, label + ": failure.code");
  assert.equal(typeof state.failure.message, "string", label + ": failure.message");
  assert.ok(state.failure.message.length > 0, label + ": failure.message should say what happened");
}

/* A refused call throws { code: "gateway", message }. */
function refused(call, label) {
  return assert.rejects(call, (err) => {
    assert.ok(err && typeof err === "object", label + ": should throw an object");
    assert.equal(err.code, "gateway", label + ": error code");
    assert.equal(typeof err.message, "string", label + ": error message");
    return true;
  }, label + ": should be refused");
}

/* What a fresh intent looks like before the customer does anything. */
function fresh(intentId, amountCents) {
  return { intentId, status: "open", amountCents, capturableCents: 0, capturedCents: 0, refundedCents: 0, captureBefore: null, card: null, chargeId: null, attemptId: null, disputed: false, failure: null };
}

/* What a completed payment step looks like in each mode. */
function good(mode, intentId, amountCents) {
  if (mode === "pay") return { intentId, status: "succeeded", amountCents, capturableCents: 0, capturedCents: amountCents, refundedCents: 0, captureBefore: null, disputed: false, failure: null };
  // captureBefore depends on the clock, so checkLapse looks at it.
  if (mode === "hold") return { intentId, status: "authorized", amountCents, capturableCents: amountCents, capturedCents: 0, refundedCents: 0, disputed: false, failure: null };
  return { intentId, status: "succeeded", amountCents: 0, capturableCents: 0, capturedCents: 0, refundedCents: 0, captureBefore: null, chargeId: null, disputed: false, failure: null };
}

/* When a hold lapses: epoch milliseconds, not Stripe's seconds. */
function checkLapse(state, label) {
  assert.ok(Number.isInteger(state.captureBefore), label + ": captureBefore should be a whole number");
  assert.ok(state.captureBefore > 1e11, label + ": captureBefore should be milliseconds");
}

function checkInvoice(invoice, want, label) {
  isId(invoice.id, label + ": id");
  assert.equal(typeof invoice.paid, "boolean", label + ": paid");
  check(invoice, want, label);
}

const MODES = ["pay", "hold", "setup"];
const BAD_AMOUNTS = [undefined, null, 0, -100, 12.5];

export default async function gatewayContract(t, makeGateway) {
  // node:test calls a subtest t.test; Deno calls it t.step.
  const step = (name, fn) => (typeof t.test === "function" ? t.test(name, fn) : t.step(name, fn));
  const run = (name, fn) => step(name, async (context) => {
    const h = await makeGateway();
    try {
      await fn(h, context);
    } finally {
      if (typeof h.close === "function") await h.close();
    }
  });

  /* A test that needs time to pass. */
  const afterTime = (name, fn) => run(name, async (h, context) => {
    if (typeof h.advance === "function") return fn(h);
    if (context && typeof context.skip === "function") context.skip("this harness has no advance()");
    return undefined;
  });

  /* ---------- the harness itself ---------- */

  await run("harness: gateway, finish, cards and saveCard are there", async (h) => {
    for (const name of ["customer", "open", "get", "charge", "capture", "cancel", "refund", "forget", "subscribe", "subscription", "changeSubscription", "unsubscribe", "event", "public"]) {
      assert.equal(typeof h.gateway[name], "function", "gateway." + name + " is missing");
    }
    assert.equal(typeof h.finish, "function", "finish is missing");
    assert.equal(typeof h.saveCard, "function", "saveCard is missing");
    for (const which of ["good", "declined", "needsBank"]) isId(h.cards && h.cards[which], "cards." + which);
  });

  await run("public: answers at once with the page's key, or says it is a demo", async ({ gateway }) => {
    const pub = gateway.public();
    assert.ok(pub && typeof pub === "object" && typeof pub.then !== "function", "public() should not be a promise");
    assert.ok(pub.demo === true || (typeof pub.stripeKey === "string" && pub.stripeKey.length > 0), "public() should give { stripeKey } or { demo: true }");
  });

  /* ---------- customer ---------- */

  await run("customer: one per client, and the same one when asked again", async ({ gateway }) => {
    const ana = sampleClient();
    const first = await gateway.customer({ client: ana });
    isId(first.customerId, "customerId");

    const again = await gateway.customer({ client: ana });
    assert.equal(again.customerId, first.customerId, "the same client should get the same customer");

    const other = await gateway.customer({ client: sampleClient() });
    assert.notEqual(other.customerId, first.customerId, "another client should get another customer");

    const known = await gateway.customer({ client: Object.assign({}, ana, { customer_id: first.customerId }) });
    assert.equal(known.customerId, first.customerId, "a client that already has a customer keeps it");
  });

  /* ---------- open and get ---------- */

  for (const mode of MODES) {
    await run("open " + mode + ": starts open, nothing taken, no card yet", async ({ gateway }) => {
      const it = await openIntent(gateway, mode);
      isId(it.intentId, "intentId");
      isId(it.clientSecret, "clientSecret");
      assert.equal(it.status, "open");
      check(await gateway.get(it.intentId), fresh(it.intentId, it.amountCents), "fresh " + mode);
      assert.equal((await gateway.get(it.intentId)).paymentId, it.id, "whose it is");
    });
  }

  await run("open: the same id sent twice makes one intent", async ({ gateway }) => {
    for (const mode of MODES) {
      const first = await openIntent(gateway, mode);
      const again = await openIntent(gateway, mode, { id: first.id, customerId: first.customerId });
      assert.equal(again.intentId, first.intentId, mode + ": one intent");
      assert.equal(again.clientSecret, first.clientSecret, mode + ": the same secret");
      assert.equal(again.status, "open");
    }
  });

  await run("open: the currency may be written in capitals, and meta may hold numbers", async ({ gateway }) => {
    const id = newId("py");
    const customerId = await customerOf(gateway);
    const opened = await gateway.open({ id, mode: "pay", amountCents: 1250, currency: "USD", customerId, saveCard: false, description: "Sample Barbers: beard lineup", meta: { payment: id, party: 2, note: null } });
    check(await gateway.get(opened.intentId), fresh(opened.intentId, 1250), "capitals");
  });

  await run("open: pay and hold need a whole amount above zero", async ({ gateway }) => {
    const customerId = await customerOf(gateway);
    for (const mode of ["pay", "hold"]) {
      for (const amountCents of BAD_AMOUNTS) {
        await refused(() => gateway.open({ id: newId("py"), mode, amountCents, currency: "usd", customerId, saveCard: false, description: "Bad amount", meta: {} }), mode + " " + amountCents);
      }
    }
  });

  await run("open: under 50 cents is refused", async ({ gateway }) => {
    const customerId = await customerOf(gateway);
    for (const mode of ["pay", "hold"]) {
      await refused(() => openIntent(gateway, mode, { amountCents: 49, customerId }), mode + " 49 cents");
      assert.equal((await openIntent(gateway, mode, { amountCents: 50, customerId })).status, "open", mode + " 50 cents");
    }
  });

  await run("open: the same id with another amount is refused, and the first intent stays as it was", async ({ gateway }) => {
    const first = await openIntent(gateway, "pay", { amountCents: 4500 });
    await refused(() => openIntent(gateway, "pay", { id: first.id, customerId: first.customerId, amountCents: 4600 }), "another amount under the same id");
    check(await gateway.get(first.intentId), fresh(first.intentId, 4500), "the first intent");
  });

  await run("open: saving a card needs a customer", async ({ gateway }) => {
    await refused(() => gateway.open({ id: newId("py"), mode: "setup", amountCents: 0, currency: "usd", customerId: null, saveCard: true, description: "Card on file", meta: {} }), "setup with no customer");
    await refused(() => gateway.open({ id: newId("py"), mode: "pay", amountCents: 4500, currency: "usd", customerId: null, saveCard: true, description: "Deposit", meta: {} }), "pay and save with no customer");
    await refused(() => gateway.open({ id: newId("py"), mode: "hold", amountCents: 4500, currency: "usd", customerId: null, saveCard: false, description: "Hold", meta: {} }), "hold with no customer");
  });

  await run("get: an intent that does not exist is refused", async ({ gateway }) => {
    await refused(() => gateway.get("pi_" + newId("missing")), "unknown intent");
  });

  /* ---------- the customer completes the step ---------- */

  for (const mode of MODES) {
    await run("finish ok, " + mode + ": " + (mode === "hold" ? "authorized, all of it capturable" : mode === "pay" ? "succeeded, all of it taken" : "succeeded with a card, no money"), async (h) => {
      const it = await openIntent(h.gateway, mode);
      await h.finish(it.intentId, "ok");
      const state = await h.gateway.get(it.intentId);
      check(state, good(mode, it.intentId, it.amountCents), mode + " ok");
      checkCard(state.card, mode + " ok");
      if (mode === "hold") checkLapse(state, "hold ok");
      if (mode !== "setup") isId(state.chargeId, mode + " ok: chargeId");
    });
  }

  await run("finish ok, pay with saveCard: the card can be charged later", async (h) => {
    const it = await paid(h, 2250, { saveCard: true });
    const state = await h.gateway.get(it.intentId);
    checkCard(state.card, "saved by paying");
    const later = await h.gateway.charge(chargeArgs(it.customerId, state.card.pm, 2250));
    check(later, { status: "succeeded", amountCents: 2250, capturedCents: 2250, failure: null }, "charge on the card saved by paying");
  });

  await run("finish ok, hold: the card can be charged later, on top of the hold", async (h) => {
    const it = await held(h, 5000);
    const state = await h.gateway.get(it.intentId);
    const later = await h.gateway.charge(chargeArgs(it.customerId, state.card.pm, 1500));
    check(later, { status: "succeeded", amountCents: 1500, capturedCents: 1500, failure: null }, "charge on the card saved by a hold");
    check(await h.gateway.get(it.intentId), good("hold", it.intentId, 5000), "the hold itself");
  });

  await run("finish ok, setup: the card can be charged later", async (h) => {
    const it = await openIntent(h.gateway, "setup");
    await h.finish(it.intentId, "ok");
    const state = await h.gateway.get(it.intentId);
    const later = await h.gateway.charge(chargeArgs(it.customerId, state.card.pm, 1000));
    check(later, { status: "succeeded", amountCents: 1000, capturedCents: 1000, failure: null }, "charge on the card saved by setup");
    assert.equal(later.card.pm, state.card.pm, "the charge used the saved card");
  });

  for (const mode of MODES) {
    await run("finish declined, " + mode + ": still open with the reason, and the customer can try again", async (h) => {
      const it = await openIntent(h.gateway, mode);
      await h.finish(it.intentId, "declined");
      const state = await h.gateway.get(it.intentId);
      check(state, { intentId: it.intentId, status: "open", amountCents: it.amountCents, capturableCents: 0, capturedCents: 0 }, mode + " declined");
      checkFailure(state, "card_declined", mode + " declined");

      await h.finish(it.intentId, "ok");
      const after = await h.gateway.get(it.intentId);
      check(after, good(mode, it.intentId, it.amountCents), mode + " ok after a decline");
      checkCard(after.card, mode + " ok after a decline");
    });
  }

  for (const mode of MODES) {
    await run("attemptId, " + mode + ": another one for every try, the same one however often it is read", async (h) => {
      const it = await openIntent(h.gateway, mode);
      const seen = [];
      for (const outcome of ["declined", "declined", "needs_bank", "ok"]) {
        await h.finish(it.intentId, outcome);
        const state = await h.gateway.get(it.intentId);
        assert.equal((await h.gateway.get(it.intentId)).attemptId, state.attemptId, "read twice");
        if (outcome === "needs_bank") continue;
        isId(state.attemptId, mode + " " + outcome + ": attemptId");
        seen.push(state.attemptId);
      }
      assert.equal(new Set(seen).size, 3, "three tries that ended: " + seen.join(" "));
    });
  }

  for (const mode of MODES) {
    await run("finish needs_bank, " + mode + ": needs_action until the bank approves", async (h) => {
      const it = await openIntent(h.gateway, mode);
      await h.finish(it.intentId, "needs_bank");
      check(await h.gateway.get(it.intentId), { intentId: it.intentId, status: "needs_action", amountCents: it.amountCents, capturableCents: 0, capturedCents: 0, failure: null }, mode + " waiting for the bank");

      await h.finish(it.intentId, "ok");
      const after = await h.gateway.get(it.intentId);
      check(after, good(mode, it.intentId, it.amountCents), mode + " after the bank approved");
      checkCard(after.card, mode + " after the bank approved");
    });
  }

  /* ---------- charge: a saved card, the customer not present ---------- */

  await run("charge: a saved card is charged at once", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    isId(pm, "saveCard good");
    const state = await h.gateway.charge(chargeArgs(customerId, pm, 3300));
    isId(state.intentId, "charge: intentId");
    check(state, { status: "succeeded", amountCents: 3300, capturableCents: 0, capturedCents: 3300, refundedCents: 0, captureBefore: null, disputed: false, failure: null }, "charge");
    checkCard(state.card, "charge");
    assert.equal(state.card.pm, pm, "the charge used the card asked for");
    isId(state.chargeId, "charge: chargeId");
    check(await h.gateway.get(state.intentId), { intentId: state.intentId, status: "succeeded", amountCents: 3300, capturedCents: 3300, chargeId: state.chargeId }, "get after charge");
  });

  await run("charge as a hold: authorized, then captured", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    const state = await h.gateway.charge(chargeArgs(customerId, pm, 5000, { hold: true }));
    check(state, { status: "authorized", amountCents: 5000, capturableCents: 5000, capturedCents: 0, failure: null }, "hold on a saved card");
    checkCard(state.card, "hold on a saved card");
    checkLapse(state, "hold on a saved card");
    const captured = await h.gateway.capture(state.intentId, 5000);
    check(captured, { intentId: state.intentId, status: "succeeded", capturableCents: 0, capturedCents: 5000, refundedCents: 0, captureBefore: null }, "captured");
  });

  await run("charge as a hold: can be released", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    const state = await h.gateway.charge(chargeArgs(customerId, pm, 5000, { hold: true }));
    check(await h.gateway.cancel(state.intentId), { intentId: state.intentId, status: "canceled", capturableCents: 0, capturedCents: 0 }, "released");
  });

  await run("charge: a card that declines is failed with card_declined, and nothing is taken", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "declined");
    for (const hold of [false, true]) {
      const state = await h.gateway.charge(chargeArgs(customerId, pm, 2500, { hold }));
      isId(state.intentId, "declined charge: intentId");
      check(state, { status: "failed", amountCents: 2500, capturableCents: 0, capturedCents: 0 }, "declined charge");
      checkFailure(state, "card_declined", "declined charge");
      const seen = await h.gateway.get(state.intentId);
      check(seen, { intentId: state.intentId, status: "failed", amountCents: 2500, capturableCents: 0, capturedCents: 0 }, "declined charge, read again");
      checkFailure(seen, "card_declined", "declined charge, read again");
      isId(state.attemptId, "declined charge: attemptId");
      assert.equal(seen.attemptId, state.attemptId, "the same try, read again");
      isId(seen.paymentId, "declined charge: paymentId");
    }
  });

  await run("charge: a card that needs the bank is failed with authentication_required", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "needsBank");
    for (const hold of [false, true]) {
      const state = await h.gateway.charge(chargeArgs(customerId, pm, 2500, { hold }));
      isId(state.intentId, "needs bank: intentId");
      check(state, { status: "failed", amountCents: 2500, capturableCents: 0, capturedCents: 0 }, "needs bank");
      checkFailure(state, "authentication_required", "needs bank");
      const seen = await h.gateway.get(state.intentId);
      check(seen, { intentId: state.intentId, status: "failed", capturedCents: 0 }, "needs bank, read again");
      checkFailure(seen, "authentication_required", "needs bank, read again");
    }
  });

  await run("charge: the same id sent twice makes one intent and one charge", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    const args = chargeArgs(customerId, pm, 1800);
    const first = await h.gateway.charge(args);
    const again = await h.gateway.charge(Object.assign({}, args));
    assert.equal(again.intentId, first.intentId, "one intent");
    assert.equal(again.chargeId, first.chargeId, "one charge");
    assert.equal(again.status, "succeeded");
  });

  await run("charge: the same id with another amount is refused", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    const args = chargeArgs(customerId, pm, 1800);
    const first = await h.gateway.charge(args);
    await refused(() => h.gateway.charge(Object.assign({}, args, { amountCents: 1900 })), "another amount under the same id");
    check(await h.gateway.get(first.intentId), { status: "succeeded", capturedCents: 1800, refundedCents: 0 }, "the first charge");
  });

  await run("charge: the same id sent twice at the same moment makes one intent", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    const args = chargeArgs(customerId, pm, 1800);
    const [a, b] = await Promise.all([h.gateway.charge(args), h.gateway.charge(Object.assign({}, args))]);
    assert.equal(a.intentId, b.intentId, "one intent");
    assert.equal(a.chargeId, b.chargeId, "one charge");
  });

  await run("charge: a declined charge sent again with the same id is the same failed intent, not a second try", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "declined");
    const args = chargeArgs(customerId, pm, 1800);
    const first = await h.gateway.charge(args);
    const again = await h.gateway.charge(Object.assign({}, args));
    assert.equal(first.status, "failed");
    assert.equal(again.status, "failed");
    assert.equal(again.intentId, first.intentId, "one intent");
  });

  await run("charge: a card that is not saved on the customer is refused", async (h) => {
    const customerId = await customerOf(h.gateway);
    await refused(() => h.gateway.charge(chargeArgs(customerId, "pm_" + newId("nosuch"), 1800)), "unknown card");
  });

  await run("charge: needs a customer and a whole amount above zero", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    await refused(() => h.gateway.charge(chargeArgs(null, pm, 1800)), "no customer");
    for (const amountCents of BAD_AMOUNTS) {
      await refused(() => h.gateway.charge(chargeArgs(customerId, pm, amountCents)), "charge " + amountCents);
    }
    await refused(() => h.gateway.charge(chargeArgs(customerId, pm, 49)), "charge 49 cents");
  });

  /* ---------- capture ---------- */

  await run("capture in full", async (h) => {
    const it = await held(h, 5000);
    const state = await h.gateway.capture(it.intentId, 5000);
    check(state, { intentId: it.intentId, status: "succeeded", capturableCents: 0, capturedCents: 5000, refundedCents: 0, captureBefore: null, failure: null }, "full capture");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturableCents: 0, capturedCents: 5000, refundedCents: 0, captureBefore: null }, "full capture, read again");
  });

  await run("capture in part: the rest is released, which is not a refund", async (h) => {
    const it = await held(h, 5000);
    const state = await h.gateway.capture(it.intentId, 2000);
    check(state, { intentId: it.intentId, status: "succeeded", capturableCents: 0, capturedCents: 2000, refundedCents: 0, captureBefore: null, failure: null }, "part capture");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturableCents: 0, capturedCents: 2000, refundedCents: 0, captureBefore: null }, "part capture, read again");
  });

  await run("capture more than authorised is refused, and the hold stays as it was", async (h) => {
    const it = await held(h, 5000);
    await refused(() => h.gateway.capture(it.intentId, 5001), "capture above the hold");
    check(await h.gateway.get(it.intentId), good("hold", it.intentId, 5000), "hold after a refused capture");
    check(await h.gateway.capture(it.intentId, 5000), { status: "succeeded", capturedCents: 5000 }, "the hold can still be captured");
  });

  await run("capture: needs the amount spelled out", async (h) => {
    const it = await held(h, 5000);
    for (const amountCents of BAD_AMOUNTS) {
      await refused(() => h.gateway.capture(it.intentId, amountCents), "capture " + amountCents);
    }
    check(await h.gateway.get(it.intentId), good("hold", it.intentId, 5000), "hold after refused captures");
  });

  await run("capture: sent again with the same amount is the same capture; another amount is refused", async (h) => {
    const it = await held(h, 5000);
    await h.gateway.capture(it.intentId, 2000);
    check(await h.gateway.capture(it.intentId, 2000), { intentId: it.intentId, status: "succeeded", capturedCents: 2000, capturableCents: 0 }, "the same capture again");
    await refused(() => h.gateway.capture(it.intentId, 1000), "a second, different capture");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturedCents: 2000, capturableCents: 0 }, "after the refused second capture");
  });

  await run("capture: an intent the customer has not completed is refused", async (h) => {
    const it = await openIntent(h.gateway, "hold", { amountCents: 5000 });
    await refused(() => h.gateway.capture(it.intentId, 5000), "capture before the customer agreed");
    check(await h.gateway.get(it.intentId), fresh(it.intentId, 5000), "still fresh");
  });

  /* ---------- cancel ---------- */

  for (const mode of MODES) {
    await run("cancel an open " + mode + " intent", async (h) => {
      const it = await openIntent(h.gateway, mode);
      const state = await h.gateway.cancel(it.intentId);
      check(state, { intentId: it.intentId, status: "canceled", amountCents: it.amountCents, capturableCents: 0, capturedCents: 0 }, "canceled " + mode);
      check(await h.gateway.get(it.intentId), { status: "canceled", capturableCents: 0, capturedCents: 0 }, "canceled " + mode + ", read again");
    });
  }

  await run("cancel a hold: all of it is released", async (h) => {
    const it = await held(h, 5000);
    const released = { intentId: it.intentId, status: "canceled", capturableCents: 0, capturedCents: 0, refundedCents: 0, captureBefore: null };
    check(await h.gateway.cancel(it.intentId), released, "released hold");
    check(await h.gateway.get(it.intentId), released, "released hold, read again");
    await refused(() => h.gateway.capture(it.intentId, 5000), "capture after release");
  });

  await run("cancel: sent again is still canceled", async (h) => {
    const it = await held(h, 5000);
    await h.gateway.cancel(it.intentId);
    check(await h.gateway.cancel(it.intentId), { intentId: it.intentId, status: "canceled", capturableCents: 0 }, "second cancel");
  });

  await run("cancel: a payment that went through is refused and stays as it was", async (h) => {
    const it = await paid(h, 4500);
    await refused(() => h.gateway.cancel(it.intentId), "cancel after payment");
    check(await h.gateway.get(it.intentId), good("pay", it.intentId, 4500), "still paid");
  });

  await afterTime("a hold nobody captures lapses: nothing was taken, so nothing was refunded", async (h) => {
    const it = await held(h, 5000);
    const before = (await h.gateway.get(it.intentId)).captureBefore;
    await h.advance(4 * DAY_MS);
    check(await h.gateway.get(it.intentId), good("hold", it.intentId, 5000), "four days on");
    assert.equal((await h.gateway.get(it.intentId)).captureBefore, before, "the time it lapses does not move");
    await h.advance(4 * DAY_MS);
    check(await h.gateway.get(it.intentId), { status: "canceled", capturableCents: 0, capturedCents: 0, refundedCents: 0, captureBefore: null }, "eight days on");
    await refused(() => h.gateway.capture(it.intentId, 5000), "capture after it lapsed");
    check(await h.gateway.cancel(it.intentId), { status: "canceled" }, "cancel after it lapsed");
  });

  /* ---------- refund ---------- */

  await run("refund in full", async (h) => {
    const it = await paid(h, 4500);
    const out = await h.gateway.refund(refundArgs(it.intentId, 4500));
    isId(out.refundRef, "refundRef");
    assert.equal(out.status, "succeeded");
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 1)), "one cent more than was paid");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturedCents: 4500, refundedCents: 4500 }, "still succeeded, all of it refunded");
  });

  await run("refund in part, then again, up to the total and no further", async (h) => {
    const it = await paid(h, 4500);
    const one = await h.gateway.refund(refundArgs(it.intentId, 1500));
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturedCents: 4500, refundedCents: 1500 }, "after the first refund");
    const two = await h.gateway.refund(refundArgs(it.intentId, 3000));
    assert.equal(one.status, "succeeded");
    assert.equal(two.status, "succeeded");
    assert.notEqual(one.refundRef, two.refundRef, "two refunds, two references");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturedCents: 4500, refundedCents: 4500 }, "after the second refund");
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 1)), "past the total");
  });

  await run("refund more than was paid is refused, and nothing is refunded", async (h) => {
    const it = await paid(h, 4500);
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 4501)), "above the total");
    const out = await h.gateway.refund(refundArgs(it.intentId, 4500));
    assert.equal(out.status, "succeeded", "the whole amount is still there to refund");
  });

  await run("refund: the same refund id sent twice makes one refund", async (h) => {
    const it = await paid(h, 5000);
    const args = refundArgs(it.intentId, 2000);
    const first = await h.gateway.refund(args);
    const again = await h.gateway.refund(Object.assign({}, args));
    assert.equal(again.refundRef, first.refundRef, "one refund");
    assert.equal(again.status, "succeeded");
    await refused(() => h.gateway.refund(Object.assign({}, args, { amountCents: 2100 })), "another amount under the same refund id");
    check(await h.gateway.get(it.intentId), { refundedCents: 2000 }, "counted once");
    // Had it counted twice, 4000 would be gone and this 3000 would not fit.
    const rest = await h.gateway.refund(refundArgs(it.intentId, 3000));
    assert.equal(rest.status, "succeeded", "the rest is still there to refund");
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 1)), "past the total");
  });

  await run("refund: a saved-card charge can be refunded", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    const state = await h.gateway.charge(chargeArgs(customerId, pm, 3300));
    const out = await h.gateway.refund(refundArgs(state.intentId, 3300));
    assert.equal(out.status, "succeeded");
  });

  await run("refund: after a part capture only what was captured can go back", async (h) => {
    const it = await held(h, 5000);
    await h.gateway.capture(it.intentId, 2000);
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 2001)), "more than was captured");
    const out = await h.gateway.refund(refundArgs(it.intentId, 500));
    assert.equal(out.status, "succeeded");
    check(await h.gateway.get(it.intentId), { capturedCents: 2000, refundedCents: 500 }, "part of the capture refunded");
    await h.gateway.refund(refundArgs(it.intentId, 1500));
    check(await h.gateway.get(it.intentId), { capturedCents: 2000, refundedCents: 2000 }, "all of the capture refunded");
  });

  await run("refund: a payment that never went through is refused", async (h) => {
    const it = await openIntent(h.gateway, "pay", { amountCents: 4500 });
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 4500)), "refund before payment");
    await h.finish(it.intentId, "declined");
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 4500)), "refund after a decline");
  });

  await run("refund: needs the amount spelled out", async (h) => {
    const it = await paid(h, 4500);
    for (const amountCents of BAD_AMOUNTS) {
      await refused(() => h.gateway.refund(refundArgs(it.intentId, amountCents)), "refund " + amountCents);
    }
    const out = await h.gateway.refund(refundArgs(it.intentId, 4500));
    assert.equal(out.status, "succeeded", "nothing was refunded by the refused calls");
  });

  await run("refund: the state lists each one, oldest first, with the id it was asked with", async (h) => {
    const it = await paid(h, 4500);
    assert.deepEqual((await h.gateway.get(it.intentId)).refunds, [], "none yet");
    const args = [refundArgs(it.intentId, 1500), refundArgs(it.intentId, 700)];
    const made = [await h.gateway.refund(args[0]), await h.gateway.refund(args[1])];
    const want = made.map((one, n) => ({ refundRef: one.refundRef, refundId: args[n].id, amountCents: args[n].amountCents, status: "succeeded", failure: null, waitsFor: null }));
    assert.deepEqual((await h.gateway.get(it.intentId)).refunds, want);
  });

  await run("refund: letting go of a hold, or of a part of one, is not in the list", async (h) => {
    const it = await held(h, 5000);
    await h.gateway.capture(it.intentId, 2000);
    assert.deepEqual((await h.gateway.get(it.intentId)).refunds, []);
    const args = refundArgs(it.intentId, 500);
    await h.gateway.refund(args);
    assert.deepEqual((await h.gateway.get(it.intentId)).refunds.map((one) => [one.refundId, one.amountCents]), [[args.id, 500]]);
    const other = await held(h, 5000);
    await h.gateway.cancel(other.intentId);
    check(await h.gateway.get(other.intentId), { refundedCents: 0, refunds: [] }, "let go");
  });

  /* A test that needs the bank to change its mind. */
  const withBank = (name, fn) => run(name, async (h, context) => {
    if (h.refunds) return fn(h);
    if (context && typeof context.skip === "function") context.skip("this harness can not play the bank");
    return undefined;
  });

  await withBank("refund: one the bank sends back is failed, does not count any more, and does not come back by asking again", async (h) => {
    const it = await paid(h, 4500);
    const args = refundArgs(it.intentId, 4500);
    const made = await h.gateway.refund(args);
    await h.refunds.fail(made.refundRef);
    const state = await h.gateway.get(it.intentId);
    check(state, { status: "succeeded", capturedCents: 4500, refundedCents: 0 }, "sent back");
    assert.equal(state.refunds.length, 1);
    check(state.refunds[0], { refundRef: made.refundRef, refundId: args.id, amountCents: 4500, status: "failed" }, "in the list");
    assert.match(state.refunds[0].failure, /^[a-z_]+$/, "why, in one word");
    // The same id again is the first answer again, not a new refund.
    assert.equal((await h.gateway.refund(Object.assign({}, args))).refundRef, made.refundRef);
    check(await h.gateway.get(it.intentId), { refundedCents: 0 }, "still nothing went back");
    // Another id is a new one, for as much as there was.
    await h.gateway.refund(refundArgs(it.intentId, 4500));
    check(await h.gateway.get(it.intentId), { refundedCents: 4500 }, "the new one counts");
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 1)), "past the total");
  });

  await withBank("refund: one of two is sent back, the other stands", async (h) => {
    const it = await paid(h, 4500);
    const first = await h.gateway.refund(refundArgs(it.intentId, 1500));
    await h.gateway.refund(refundArgs(it.intentId, 1500));
    await h.refunds.fail(first.refundRef);
    const state = await h.gateway.get(it.intentId);
    assert.deepEqual([state.refundedCents, state.refunds.map((one) => one.status)], [1500, ["failed", "succeeded"]]);
  });

  await withBank("refund: one that is on its way counts, and then arrives or not", async (h) => {
    await h.refunds.slow(true);
    const it = await paid(h, 4500);
    const made = [await h.gateway.refund(refundArgs(it.intentId, 1000)), await h.gateway.refund(refundArgs(it.intentId, 600))];
    assert.deepEqual(made.map((one) => one.status), ["pending", "pending"]);
    const seen = async () => {
      const state = await h.gateway.get(it.intentId);
      return [state.refundedCents, ...state.refunds.map((one) => one.status)];
    };
    assert.deepEqual(await seen(), [1600, "pending", "pending"]);
    await h.refunds.pass(made[0].refundRef);
    await h.refunds.fail(made[1].refundRef);
    assert.deepEqual(await seen(), [1000, "succeeded", "failed"]);
  });

  await withBank("refund: more than the shop's balance holds waits for it, says so, and then goes out or not", async (h) => {
    await h.refunds.lowBalance(true);
    const it = await paid(h, 4500);
    const args = [refundArgs(it.intentId, 1000), refundArgs(it.intentId, 600)];
    const made = [await h.gateway.refund(args[0]), await h.gateway.refund(args[1])];
    assert.deepEqual(made.map((one) => [one.status, one.waitsFor]), [["pending", "balance"], ["pending", "balance"]]);
    const seen = async () => {
      const state = await h.gateway.get(it.intentId);
      return [state.refundedCents, ...state.refunds.map((one) => [one.status, one.waitsFor, one.failure].join())];
    };
    assert.deepEqual(await seen(), [1600, "pending,balance,", "pending,balance,"]);
    await h.refunds.lowBalance(false);
    await h.refunds.pass(made[0].refundRef);
    await h.refunds.fail(made[1].refundRef, "insufficient_funds");
    assert.deepEqual(await seen(), [1000, "succeeded,,", "failed,,insufficient_funds"]);
    // One that waits for the bank is not waiting for the balance.
    await h.refunds.slow(true);
    const other = await h.gateway.refund(refundArgs(it.intentId, 200));
    assert.deepEqual([other.status, other.waitsFor], ["pending", null]);
  });

  await withBank("refund: sent back after a part capture", async (h) => {
    const it = await held(h, 5000);
    await h.gateway.capture(it.intentId, 2000);
    const made = await h.gateway.refund(refundArgs(it.intentId, 2000));
    await h.refunds.fail(made.refundRef);
    check(await h.gateway.get(it.intentId), { capturedCents: 2000, refundedCents: 0 }, "sent back");
  });

  /* ---------- forget ---------- */

  await run("forget: a forgotten card can no longer be charged", async (h) => {
    const customerId = await customerOf(h.gateway);
    const pm = await h.saveCard(customerId, "good");
    check(await h.gateway.charge(chargeArgs(customerId, pm, 1000)), { status: "succeeded" }, "before forgetting");
    await h.gateway.forget(pm);
    await refused(() => h.gateway.charge(chargeArgs(customerId, pm, 1000)), "charge after forget");
    await h.gateway.forget(pm); // sent again: nothing to do, no error
  });

  /* ---------- plans ---------- */

  await run("subscribe: incomplete until the first payment, which is an intent like any other", async (h) => {
    const customerId = await customerOf(h.gateway);
    const sub = await h.gateway.subscribe({ id: newId("pu"), customerId, plan: PLAN });
    isId(sub.subscriptionId, "subscriptionId");
    isId(sub.intentId, "intentId");
    isId(sub.clientSecret, "clientSecret");
    assert.equal(sub.status, "incomplete");
    check(await h.gateway.get(sub.intentId), fresh(sub.intentId, PLAN.priceCents), "first payment of a plan");

    await h.finish(sub.intentId, "ok");
    const state = await h.gateway.get(sub.intentId);
    check(state, good("pay", sub.intentId, PLAN.priceCents), "first payment made");
    checkCard(state.card, "first payment made");

    // The card is kept for renewals, so it is saved on the customer.
    const later = await h.gateway.charge(chargeArgs(customerId, state.card.pm, 1000));
    assert.equal(later.status, "succeeded", "the plan's card is saved");
  });

  await run("subscribe: the same id sent twice makes one subscription", async (h) => {
    const customerId = await customerOf(h.gateway);
    const args = { id: newId("pu"), customerId, plan: PLAN };
    const first = await h.gateway.subscribe(args);
    const again = await h.gateway.subscribe({ id: args.id, customerId, plan: Object.assign({}, PLAN) });
    assert.equal(again.subscriptionId, first.subscriptionId, "one subscription");
    assert.equal(again.intentId, first.intentId, "one first payment");
    assert.equal(again.clientSecret, first.clientSecret, "the same secret");
  });

  await run("subscribe: a declined first payment can be tried again", async (h) => {
    const customerId = await customerOf(h.gateway);
    const sub = await h.gateway.subscribe({ id: newId("pu"), customerId, plan: PLAN });
    await h.finish(sub.intentId, "declined");
    const state = await h.gateway.get(sub.intentId);
    assert.equal(state.status, "open");
    checkFailure(state, "card_declined", "declined first payment");
    await h.finish(sub.intentId, "ok");
    check(await h.gateway.get(sub.intentId), good("pay", sub.intentId, PLAN.priceCents), "first payment made after a decline");
  });

  await run("subscribe: needs a customer", async (h) => {
    await refused(() => h.gateway.subscribe({ id: newId("pu"), customerId: null, plan: PLAN }), "plan with no customer");
  });

  await run("cancel: a plan's first payment can be given up, and can not be paid afterwards", async (h) => {
    const sub = await newPlan(h);
    check(await h.gateway.cancel(sub.intentId), { intentId: sub.intentId, status: "canceled", capturedCents: 0 }, "first payment given up");
    check(await h.gateway.get(sub.intentId), { status: "canceled", capturedCents: 0 }, "first payment given up, read again");
    check(await h.gateway.cancel(sub.intentId), { status: "canceled" }, "sent again");
  });

  await run("subscription: incomplete with an unpaid invoice, then active with a paid one", async (h) => {
    const sub = await newPlan(h);
    const before = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(before.status, "incomplete");
    assert.equal(before.invoices.length, 1, "one invoice");
    checkInvoice(before.invoices[0], { paid: false, amountCents: PLAN.priceCents, intentId: sub.intentId }, "first invoice, unpaid");

    await h.finish(sub.intentId, "ok");
    const after = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(after.status, "active");
    assert.ok(Number.isInteger(after.periodEnd) && after.periodEnd > 1e11, "periodEnd should be milliseconds");
    assert.equal(after.invoices.length, 1, "still one invoice");
    checkInvoice(after.invoices[0], { id: before.invoices[0].id, paid: true, amountCents: PLAN.priceCents, intentId: sub.intentId }, "first invoice, paid");
  });

  await run("subscription: one that does not exist is refused", async (h) => {
    await refused(() => h.gateway.subscription("sub_" + newId("missing")), "unknown subscription");
  });

  await afterTime("a plan renews: a new paid invoice with its own payment, and a later period end", async (h) => {
    const sub = await runningPlan(h);
    const first = await h.gateway.subscription(sub.subscriptionId);
    await h.advance(ONE_RENEWAL_MS);
    const second = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(second.status, "active");
    assert.ok(second.periodEnd > first.periodEnd, "the period moved on");
    assert.equal(second.invoices.length, 2, "two invoices");
    checkInvoice(second.invoices[0], { paid: true, amountCents: PLAN.priceCents }, "the renewal comes first");
    assert.notEqual(second.invoices[0].id, first.invoices[0].id, "a new invoice id");
    assert.equal(second.invoices[1].id, first.invoices[0].id, "then the first one");
    assert.notEqual(second.invoices[0].intentId, sub.intentId, "the renewal has its own payment");
    check(await h.gateway.get(second.invoices[0].intentId), { status: "succeeded", capturedCents: PLAN.priceCents, refundedCents: 0, failure: null }, "the renewal's payment");
  });

  await afterTime("subscription: at most five invoices, the newest ones", async (h) => {
    const sub = await runningPlan(h);
    const firstInvoice = (await h.gateway.subscription(sub.subscriptionId)).invoices[0].id;
    let newest = firstInvoice;
    for (let month = 1; month <= 5; month += 1) {
      await h.advance(ONE_RENEWAL_MS);
      const seen = await h.gateway.subscription(sub.subscriptionId);
      assert.notEqual(seen.invoices[0].id, newest, "a renewal in month " + month);
      newest = seen.invoices[0].id;
    }
    const seen = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(seen.invoices.length, 5);
    assert.ok(!seen.invoices.some((invoice) => invoice.id === firstInvoice), "the oldest one drops off");
  });

  /* ---------- changing a plan ---------- */

  await run("changeSubscription: another plan costs nothing now", async (h) => {
    const sub = await runningPlan(h);
    const before = await h.gateway.subscription(sub.subscriptionId);
    await h.gateway.changeSubscription(sub.subscriptionId, { plan: BIGGER_PLAN });
    assert.deepEqual(await h.gateway.subscription(sub.subscriptionId), before, "same period, same invoices, nothing charged");
    await h.gateway.changeSubscription(sub.subscriptionId, { plan: BIGGER_PLAN }); // sent again: no harm
    assert.deepEqual(await h.gateway.subscription(sub.subscriptionId), before, "after sending it again");
  });

  await afterTime("changeSubscription: the next bill has the new price", async (h) => {
    const sub = await runningPlan(h);
    await h.gateway.changeSubscription(sub.subscriptionId, { plan: BIGGER_PLAN });
    await h.advance(ONE_RENEWAL_MS);
    const seen = await h.gateway.subscription(sub.subscriptionId);
    checkInvoice(seen.invoices[0], { paid: true, amountCents: BIGGER_PLAN.priceCents }, "the bill after the change");
    checkInvoice(seen.invoices[1], { paid: true, amountCents: PLAN.priceCents }, "the bill before the change");
  });

  await run("changeSubscription: a plan that renews by another interval is refused, and nothing changes", async (h) => {
    const sub = await runningPlan(h);
    const before = await h.gateway.subscription(sub.subscriptionId);
    await refused(() => h.gateway.changeSubscription(sub.subscriptionId, { plan: YEARLY_PLAN }), "monthly to yearly");
    assert.deepEqual(await h.gateway.subscription(sub.subscriptionId), before);
  });

  await afterTime("changeSubscription: another card pays from then on, and a card that fails leaves the plan past due", async (h) => {
    const sub = await runningPlan(h);
    const working = await h.saveCard(sub.customerId, "good");
    await h.gateway.changeSubscription(sub.subscriptionId, { pm: working });
    await h.advance(ONE_RENEWAL_MS);
    const renewed = await h.gateway.subscription(sub.subscriptionId);
    checkInvoice(renewed.invoices[0], { paid: true }, "renewal on the new card");
    assert.equal((await h.gateway.get(renewed.invoices[0].intentId)).card.pm, working, "paid with the new card");

    const bad = await h.saveCard(sub.customerId, "declined");
    await h.gateway.changeSubscription(sub.subscriptionId, { pm: bad });
    await h.advance(ONE_RENEWAL_MS);
    const failed = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(failed.status, "past_due");
    checkInvoice(failed.invoices[0], { paid: false, amountCents: PLAN.priceCents }, "the renewal that failed");
    const state = await h.gateway.get(failed.invoices[0].intentId);
    check(state, { status: "open", amountCents: PLAN.priceCents, capturedCents: 0 }, "the payment that failed");
    checkFailure(state, "card_declined", "the payment that failed");

    // Another card that fails: it is the plan's card now, and the bill is still open.
    await h.gateway.changeSubscription(sub.subscriptionId, { pm: await h.saveCard(sub.customerId, "declined") });
    const still = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(still.status, "past_due");
    checkInvoice(still.invoices[0], { id: failed.invoices[0].id, paid: false }, "still open");
    assert.notEqual((await h.gateway.get(still.invoices[0].intentId)).attemptId, state.attemptId, "the new card was tried");

    // One that works pays the open bill at once, and only that one, however often it is sent.
    await h.gateway.changeSubscription(sub.subscriptionId, { pm: working });
    await h.gateway.changeSubscription(sub.subscriptionId, { pm: working });
    const paidNow = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(paidNow.status, "active");
    assert.equal(paidNow.invoices.length, failed.invoices.length, "no new bill");
    checkInvoice(paidNow.invoices[0], { id: failed.invoices[0].id, paid: true, amountCents: PLAN.priceCents }, "the same bill, paid");
    check(await h.gateway.get(paidNow.invoices[0].intentId), { status: "succeeded", capturedCents: PLAN.priceCents }, "the bill's payment");
    assert.equal(paidNow.periodEnd, failed.periodEnd);
  });

  await run("changeSubscription: refused with nothing to change, a card that is not the customer's, a plan never paid for, or one that ended", async (h) => {
    const sub = await runningPlan(h);
    await refused(() => h.gateway.changeSubscription(sub.subscriptionId, {}), "nothing to change");
    await refused(() => h.gateway.changeSubscription(sub.subscriptionId, { pm: "pm_" + newId("nosuch") }), "unknown card");
    const other = await customerOf(h.gateway);
    const theirs = await h.saveCard(other, "good");
    await refused(() => h.gateway.changeSubscription(sub.subscriptionId, { pm: theirs }), "someone else's card");
    await refused(() => h.gateway.changeSubscription("sub_" + newId("missing"), { plan: BIGGER_PLAN }), "unknown subscription");

    const unpaid = await newPlan(h);
    await refused(() => h.gateway.changeSubscription(unpaid.subscriptionId, { plan: BIGGER_PLAN }), "never paid for");

    await h.gateway.unsubscribe(sub.subscriptionId);
    await refused(() => h.gateway.changeSubscription(sub.subscriptionId, { plan: BIGGER_PLAN }), "ended");
  });

  /* ---------- ending a plan ---------- */

  await run("unsubscribe: ends the plan, and sending it again is fine", async (h) => {
    const sub = await runningPlan(h);
    await h.gateway.unsubscribe(sub.subscriptionId);
    assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "canceled");
    await h.gateway.unsubscribe(sub.subscriptionId);
    await h.gateway.unsubscribe(sub.subscriptionId, { atPeriodEnd: true });
    assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "canceled");
    check(await h.gateway.get(sub.intentId), good("pay", sub.intentId, PLAN.priceCents), "what was paid stays paid");
  });

  await run("unsubscribe: a plan the customer never paid for can be ended too, and can not be paid afterwards", async (h) => {
    for (const how of [undefined, { atPeriodEnd: false }, { atPeriodEnd: true }]) {
      const sub = await newPlan(h);
      await h.gateway.unsubscribe(sub.subscriptionId, how);
      assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "canceled");
      check(await h.gateway.get(sub.intentId), { status: "canceled", capturedCents: 0 }, "the first payment is off");
      await h.gateway.unsubscribe(sub.subscriptionId, how);
    }
  });

  await run("unsubscribe at the period's end: active until then", async (h) => {
    const sub = await runningPlan(h);
    const before = await h.gateway.subscription(sub.subscriptionId);
    await h.gateway.unsubscribe(sub.subscriptionId, { atPeriodEnd: true });
    await h.gateway.unsubscribe(sub.subscriptionId, { atPeriodEnd: true });
    assert.deepEqual(await h.gateway.subscription(sub.subscriptionId), before, "nothing changes yet");
    await h.gateway.unsubscribe(sub.subscriptionId);
    assert.equal((await h.gateway.subscription(sub.subscriptionId)).status, "canceled", "it can still be ended at once");
  });

  await afterTime("unsubscribe at the period's end: over when the period is, with no further bill", async (h) => {
    const sub = await runningPlan(h);
    await h.gateway.unsubscribe(sub.subscriptionId, { atPeriodEnd: true });
    await h.advance(ONE_RENEWAL_MS);
    const seen = await h.gateway.subscription(sub.subscriptionId);
    assert.equal(seen.status, "canceled");
    assert.equal(seen.invoices.length, 1, "no renewal was billed");
  });

  await afterTime("unsubscribe: a plan that has ended is not billed again", async (h) => {
    const sub = await runningPlan(h);
    await h.gateway.unsubscribe(sub.subscriptionId);
    await h.advance(ONE_RENEWAL_MS);
    assert.equal((await h.gateway.subscription(sub.subscriptionId)).invoices.length, 1);
  });

  await run("unsubscribe: a subscription that does not exist is refused", async (h) => {
    await refused(() => h.gateway.unsubscribe("sub_" + newId("missing")), "unknown subscription");
    await refused(() => h.gateway.unsubscribe("sub_" + newId("missing"), { atPeriodEnd: true }), "unknown subscription, at the period's end");
  });
}
