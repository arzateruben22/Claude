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
     close()                      optional. Called when a test is done.

   What this suite pins that API.md section 8 does not spell out

   1. Every state carries intentId. charge() returns only a state, and the
      caller needs the intent to capture, cancel or refund it later.
   2. A refused call throws { code: "gateway", message }. It never returns a
      state that looks like success, and it changes nothing.
   3. Amounts are whole cents above zero. capture() and refund() need the
      amount spelled out: a missing amount is refused, never read as "all of it".
   4. Sending a call again is safe: open, charge, refund and subscribe by our
      id; capture by intent and amount; cancel, forget and unsubscribe always.
   5. A card is saved to a customer and charged for a customer. Saving or
      charging without one is refused.
   6. An attempt the customer can retry leaves the intent "open" with failure
      filled in. A saved-card charge that fails is "failed" for good.
   7. A refund does not change the state of its payment: it stays "succeeded".
      Refunds are counted by the caller.
   8. subscribe() answers status "incomplete" until the first payment is made.
   9. public() answers at once (not a promise). */

import { strict as assert } from "node:assert";

const PLAN = { id: "monthly", name: "Monthly", priceCents: 8900, interval: "month", serviceId: "session", perPeriod: 8, includes: [] };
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

/* Open an intent the way ops-pay does. Returns what open() gave plus what was asked. */
async function openIntent(gateway, mode, opts = {}) {
  const id = opts.id || newId("py");
  const customerId = opts.customerId || (await customerOf(gateway));
  const amountCents = mode === "setup" ? 0 : (opts.amountCents || 4500);
  const opened = await gateway.open({
    id, mode, amountCents, currency: "usd", customerId,
    saveCard: mode === "setup" || !!opts.saveCard,
    description: "Sample Barbers: skin fade", meta: { payment: id, kind: "deposit" }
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
  return Object.assign({ id, amountCents, currency: "usd", customerId, pm, description: "Sample Barbers: balance", meta: { payment: id, kind: "balance" } }, extra || {});
}

function refundArgs(intentId, amountCents) {
  return { id: newId("rf"), intentId, amountCents, reason: "Customer asked" };
}

function isId(value, label) {
  assert.equal(typeof value, "string", label + " should be text");
  assert.ok(value.length > 0, label + " should not be empty");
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
  return { intentId, status: "open", amountCents, capturableCents: 0, capturedCents: 0, card: null, chargeId: null, failure: null };
}

/* What a completed payment step looks like in each mode. */
function good(mode, intentId, amountCents) {
  if (mode === "pay") return { intentId, status: "succeeded", amountCents, capturableCents: 0, capturedCents: amountCents, failure: null };
  if (mode === "hold") return { intentId, status: "authorized", amountCents, capturableCents: amountCents, capturedCents: 0, failure: null };
  return { intentId, status: "succeeded", amountCents: 0, capturableCents: 0, capturedCents: 0, chargeId: null, failure: null };
}

const MODES = ["pay", "hold", "setup"];
const BAD_AMOUNTS = [undefined, null, 0, -100, 12.5];

export default async function gatewayContract(t, makeGateway) {
  // node:test calls a subtest t.test; Deno calls it t.step.
  const step = (name, fn) => (typeof t.test === "function" ? t.test(name, fn) : t.step(name, fn));
  const run = (name, fn) => step(name, async () => {
    const h = await makeGateway();
    try {
      await fn(h);
    } finally {
      if (typeof h.close === "function") await h.close();
    }
  });

  /* ---------- the harness itself ---------- */

  await run("harness: gateway, finish, cards and saveCard are there", async (h) => {
    for (const name of ["customer", "open", "get", "charge", "capture", "cancel", "refund", "forget", "subscribe", "unsubscribe", "event", "public"]) {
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

  await run("open: saving a card needs a customer", async ({ gateway }) => {
    await refused(() => gateway.open({ id: newId("py"), mode: "setup", amountCents: 0, currency: "usd", customerId: null, saveCard: true, description: "Card on file", meta: {} }), "setup with no customer");
    await refused(() => gateway.open({ id: newId("py"), mode: "pay", amountCents: 4500, currency: "usd", customerId: null, saveCard: true, description: "Deposit", meta: {} }), "pay and save with no customer");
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
    check(state, { status: "succeeded", amountCents: 3300, capturableCents: 0, capturedCents: 3300, failure: null }, "charge");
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
    const captured = await h.gateway.capture(state.intentId, 5000);
    check(captured, { intentId: state.intentId, status: "succeeded", capturableCents: 0, capturedCents: 5000 }, "captured");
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
  });

  /* ---------- capture ---------- */

  await run("capture in full", async (h) => {
    const it = await held(h, 5000);
    const state = await h.gateway.capture(it.intentId, 5000);
    check(state, { intentId: it.intentId, status: "succeeded", capturableCents: 0, capturedCents: 5000, failure: null }, "full capture");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturableCents: 0, capturedCents: 5000 }, "full capture, read again");
  });

  await run("capture in part: the rest is released", async (h) => {
    const it = await held(h, 5000);
    const state = await h.gateway.capture(it.intentId, 2000);
    check(state, { intentId: it.intentId, status: "succeeded", capturableCents: 0, capturedCents: 2000, failure: null }, "part capture");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturableCents: 0, capturedCents: 2000 }, "part capture, read again");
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
    check(await h.gateway.cancel(it.intentId), { intentId: it.intentId, status: "canceled", capturableCents: 0, capturedCents: 0 }, "released hold");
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

  /* ---------- refund ---------- */

  await run("refund in full", async (h) => {
    const it = await paid(h, 4500);
    const out = await h.gateway.refund(refundArgs(it.intentId, 4500));
    isId(out.refundRef, "refundRef");
    assert.equal(out.status, "succeeded");
    await refused(() => h.gateway.refund(refundArgs(it.intentId, 1)), "one cent more than was paid");
    check(await h.gateway.get(it.intentId), { status: "succeeded", capturedCents: 4500 }, "the payment's own state does not change");
  });

  await run("refund in part, then again, up to the total and no further", async (h) => {
    const it = await paid(h, 4500);
    const one = await h.gateway.refund(refundArgs(it.intentId, 1500));
    const two = await h.gateway.refund(refundArgs(it.intentId, 3000));
    assert.equal(one.status, "succeeded");
    assert.equal(two.status, "succeeded");
    assert.notEqual(one.refundRef, two.refundRef, "two refunds, two references");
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
    const out = await h.gateway.refund(refundArgs(it.intentId, 2000));
    assert.equal(out.status, "succeeded");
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

  await run("unsubscribe: ends the plan, and sending it again is fine", async (h) => {
    const customerId = await customerOf(h.gateway);
    const sub = await h.gateway.subscribe({ id: newId("pu"), customerId, plan: PLAN });
    await h.finish(sub.intentId, "ok");
    await h.gateway.unsubscribe(sub.subscriptionId);
    await h.gateway.unsubscribe(sub.subscriptionId);
  });

  await run("unsubscribe: a plan the customer never paid for can be ended too", async (h) => {
    const customerId = await customerOf(h.gateway);
    const sub = await h.gateway.subscribe({ id: newId("pu"), customerId, plan: PLAN });
    await h.gateway.unsubscribe(sub.subscriptionId);
  });

  await run("unsubscribe: a subscription that does not exist is refused", async (h) => {
    await refused(() => h.gateway.unsubscribe("sub_" + newId("missing")), "unknown subscription");
  });
}
