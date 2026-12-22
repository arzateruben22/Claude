/* The business core: the payment stand-in for a demo (API.md section 8).

   Charges nothing, asks for no card and contacts nobody. It keeps a record of
   what would have happened, and answers the operations the way Stripe does
   wherever they could tell the difference. test/gateway-contract.mjs checks
   this file and server/gateway-stripe.mjs with the same suite.

     CoreGatewayDemo.open(shopId, { memory, storage, now }) -> gateway
     CoreGatewayDemo.finish(intentId, outcome)    the same on the gateway opened last
     CoreGatewayDemo.cards                        the three made-up cards

   On top of section 8 a gateway here has:

     finish(intentId, outcome)    stands in for the customer completing the payment
                                  step. outcome: "ok" | "declined" | "needs_bank"
     saveCard(customerId, which)  puts a made-up card on a customer. which: "good" |
                                  "declined" | "needsBank". Gives back its pm
     dispute(intentId)            stands in for a customer disputing a payment
     failRefund(refundRef, why)   stands in for a bank that sends a refund back, also days later
     slowRefunds(on)              from now on a refund starts out on its way ("pending"), until
     passRefund(refundRef)        it arrives, or fails
     lowBalance(on)               from now on the shop's balance is too low for a refund: it waits for
                                  that ("pending", waitsFor "balance") until passRefund or failRefund
     forgetKeys()                 what Stripe does after a day: an id sent again is a new request
     reset()                      forgets everything

   Time only passes when somebody looks: every call first brings the record up to
   the clock (holds lapse, plans renew), in the order it would have happened.

   The record is one JSON document, "core:<shop id>:pay:v2". Each call reads it,
   changes it and writes it without a pause in between, so two calls started at
   once can not step on each other. No card number is ever in it: there is none. */
(function (root) {
  "use strict";

  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;

  /* How long a bank keeps a hold: longer when the customer agreed to it in person. */
  const HOLD_FROM_CUSTOMER = 7 * DAY;
  const HOLD_ON_SAVED_CARD = 5 * DAY;
  /* A plan nobody pays the first bill of is given up after this long. */
  const FIRST_PAYMENT_WITHIN = 23 * HOUR;
  /* A renewal that failed is tried again this often. */
  const RETRY_EVERY = DAY;

  const LEAST_CENTS = 50;
  const LETTERS = "abcdefghijklmnopqrstuvwxyz234567";
  const INTERVALS = ["day", "week", "month", "year"];

  const CARDS = { good: "pm_demo_good", declined: "pm_demo_declined", needsBank: "pm_demo_needs_bank" };

  const FAILURES = {
    declined: { code: "card_declined", message: "The card was declined. Try another card." },
    needsBank: { code: "authentication_required", message: "The bank needs the cardholder to approve this payment." }
  };

  /* ---------- refusing ---------- */

  function refuse(message, status) {
    const err = new Error(message);
    err.code = "gateway";
    err.status = status || 400;
    return err;
  }

  function needText(value, what) {
    if (typeof value !== "string" || value === "") throw refuse(what + " is missing.");
    return value;
  }

  /* Money is whole cents above zero. A missing amount is never read as "all of it". */
  function needCents(value, what) {
    if (!Number.isSafeInteger(value) || value <= 0) throw refuse(what + " needs a whole number of cents above zero.");
    return value;
  }

  function needCharge(value, what) {
    if (needCents(value, what) < LEAST_CENTS) throw refuse("A card can not be charged less than 50 cents.");
    return value;
  }

  function currencyCode(value) {
    if (value === undefined || value === null || value === "") return "usd";
    const code = String(value).toLowerCase();
    if (!/^[a-z]{3}$/.test(code)) throw refuse("The currency is not a three-letter code.");
    return code;
  }

  function needPlan(plan) {
    if (!plan || typeof plan !== "object") throw refuse("The plan is missing.");
    needText(plan.id, "The plan id");
    needCharge(plan.priceCents, "A plan");
    if (!INTERVALS.includes(plan.interval)) throw refuse("A plan renews by the day, week, month or year.");
    return { id: plan.id, name: plan.name || plan.id, priceCents: plan.priceCents, interval: plan.interval };
  }

  /* ---------- small helpers ---------- */

  function newId(prefix) {
    const bytes = new Uint8Array(20);
    root.crypto.getRandomValues(bytes);
    let out = prefix + "_demo_";
    for (const byte of bytes) out += LETTERS[byte % 32];
    return out;
  }

  /* Text that is the same for the same arguments, whatever order their names come in. */
  function fingerprint(value) {
    if (Array.isArray(value)) return "[" + value.map(fingerprint).join(",") + "]";
    if (value && typeof value === "object") {
      const names = Object.keys(value).filter((name) => value[name] !== undefined && value[name] !== null).sort();
      return "{" + names.map((name) => JSON.stringify(name) + ":" + fingerprint(value[name])).join(",") + "}";
    }
    return JSON.stringify(value === undefined ? null : value);
  }

  /* The moment n intervals after `start`. A month is counted from the first day of the plan,
     so one that started on the 31st is billed on the last day of a shorter month. UTC, as Stripe does. */
  function after(start, interval, n) {
    if (interval === "day") return start + n * DAY;
    if (interval === "week") return start + n * 7 * DAY;
    const from = new Date(start);
    const months = from.getUTCMonth() + (interval === "year" ? 12 * n : n);
    const lastDay = new Date(Date.UTC(from.getUTCFullYear(), months + 1, 0)).getUTCDate();
    const midnight = Date.UTC(from.getUTCFullYear(), months, Math.min(from.getUTCDate(), lastDay));
    return midnight + (start - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  }

  function emptyRecord() {
    return { v: 2, customers: {}, clients: {}, cards: {}, intents: {}, plans: {}, answers: {} };
  }

  function readRecord(text) {
    try {
      const record = JSON.parse(text);
      if (!record || typeof record !== "object" || record.v !== 2) return emptyRecord();
      const out = emptyRecord();
      for (const name of Object.keys(out)) {
        if (name !== "v" && record[name] && typeof record[name] === "object") out[name] = record[name];
      }
      return out;
    } catch (_) {
      return emptyRecord();
    }
  }

  /* Only touching localStorage throws in a sandboxed page. */
  function deviceStorage() {
    try {
      const storage = root.localStorage;
      if (!storage || typeof storage.getItem !== "function") return null;
      storage.getItem("core:probe");
      return storage;
    } catch (_) {
      return null;
    }
  }

  /* Look a thing up by an id that came from outside: "constructor" is not one of ours. */
  function own(map, id) {
    return typeof id === "string" && Object.prototype.hasOwnProperty.call(map, id) ? map[id] : null;
  }

  /* ---------- intents ---------- */

  /* What the operations see. */
  function stateOf(intent) {
    const held = intent.status === "authorized";
    return Object.assign({
      intentId: intent.id,
      status: intent.status,
      amountCents: intent.amountCents,
      capturableCents: held ? intent.amountCents : 0,
      capturedCents: intent.capturedCents,
      refundedCents: intent.refundedCents,
      captureBefore: held ? intent.captureBefore : null,
      card: intent.card ? Object.assign({}, intent.card) : null,
      chargeId: intent.chargeId,
      attemptId: intent.tries ? "try_" + intent.tries : null,
      paymentId: intent.paymentId || null,
      disputed: intent.disputed,
      failure: intent.failure ? Object.assign({}, intent.failure) : null
    }, intent.refunds ? { refunds: intent.refunds.map((one) => Object.assign({ waitsFor: null }, one)) } : null);   // a record from before there was a list has none
  }

  function makeIntent(record, given) {
    const id = newId(given.mode === "setup" ? "seti" : "pi");
    const intent = {
      id,
      mode: given.mode,
      savesCard: given.savesCard === true,
      customerId: given.customerId || null,
      amountCents: given.amountCents,
      status: "open",
      capturedCents: 0,
      refundedCents: 0,
      refunds: [],
      captureBefore: null,
      card: null,
      chargeId: null,
      tries: 0,
      paymentId: typeof given.paymentId === "string" ? given.paymentId : null,
      disputed: false,
      failure: null,
      planId: given.planId || null,
      createdAt: given.at
    };
    record.intents[id] = intent;
    return intent;
  }

  function secretOf(intent) {
    return intent.id + "_secret_demo";
  }

  function cardFacts(card) {
    return { pm: card.pm, brand: card.brand, last4: card.last4, expMonth: card.expMonth, expYear: card.expYear };
  }

  /* A made-up card. It has a customer once it is saved. */
  function makeCard(record, kind, customerId, at) {
    const card = {
      pm: newId("pm"), kind, customerId,
      brand: "visa", last4: "4242", expMonth: 12, expYear: new Date(at).getUTCFullYear() + 3
    };
    if (customerId) record.cards[card.pm] = card;
    return card;
  }

  /* Every try has a number, so that whoever reads one twice knows it is the same one. */
  function countTry(intent) {
    intent.tries = (intent.tries || 0) + 1;
  }

  /* A try that did not go through. */
  function fall(intent, failure) {
    countTry(intent);
    intent.failure = Object.assign({}, failure);
  }

  /* The payment went through, the hold was placed, or the card was saved. */
  function succeed(intent, card, holdFor, at) {
    countTry(intent);
    intent.card = cardFacts(card);
    intent.failure = null;
    if (intent.mode === "setup") {
      intent.status = "succeeded";
      return;
    }
    intent.chargeId = newId("ch");
    if (intent.mode === "hold") {
      intent.status = "authorized";
      intent.captureBefore = at + holdFor;
      return;
    }
    intent.status = "succeeded";
    intent.capturedCents = intent.amountCents;
  }

  /* Try a saved card with nobody there. True when it worked. */
  function trySavedCard(intent, card, at) {
    const works = card && card.kind === "good" && card.customerId === intent.customerId;
    if (works) {
      succeed(intent, card, HOLD_ON_SAVED_CARD, at);
      return true;
    }
    intent.card = card ? cardFacts(card) : intent.card;
    fall(intent, card && card.kind === "needsBank" ? FAILURES.needsBank : FAILURES.declined);
    return false;
  }

  function letGo(intent) {
    intent.status = "canceled";
    intent.captureBefore = null;
    intent.failure = null;
  }

  /* ---------- plans ---------- */

  function makeInvoice(record, plan, at) {
    const intent = makeIntent(record, {
      mode: "pay", savesCard: true, customerId: plan.customerId, amountCents: plan.terms.priceCents, planId: plan.id, at
    });
    const invoice = { id: newId("in"), paid: false, amountCents: intent.amountCents, intentId: intent.id, triedAt: at };
    plan.invoices.unshift(invoice);
    return invoice;
  }

  function markPaid(plan, intent) {
    const invoice = plan.invoices.find((one) => one.intentId === intent.id);
    if (!invoice) return;
    invoice.paid = true;
    plan.status = "active";
  }

  /* Over. What was never paid can not be paid any more; what was paid stays paid. */
  function endPlan(record, plan) {
    plan.status = "canceled";
    for (const invoice of plan.invoices) {
      const intent = record.intents[invoice.intentId];
      if (!invoice.paid && intent) letGo(intent);
    }
  }

  function tryInvoice(record, plan, invoice, at) {
    const intent = record.intents[invoice.intentId];
    invoice.triedAt = at;
    if (intent.status === "canceled") return;
    if (trySavedCard(intent, own(record.cards, plan.pm), at)) markPaid(plan, intent);
  }

  function renew(record, plan) {
    const at = plan.periodEnd;
    if (plan.nextTerms) plan.terms = plan.nextTerms;
    plan.nextTerms = null;
    plan.periods += 1;
    plan.periodEnd = after(plan.startedAt, plan.terms.interval, plan.periods);
    plan.status = "past_due"; // until the card says otherwise
    tryInvoice(record, plan, makeInvoice(record, plan, at), at);
  }

  /* The next thing that is due on a plan by `now`, done. False when there is nothing left to do. */
  function stepPlan(record, plan, now) {
    if (plan.status === "canceled") return false;
    if (plan.status === "incomplete") {
      if (now < plan.startedAt + FIRST_PAYMENT_WITHIN) return false;
      endPlan(record, plan);
      return true;
    }
    if (plan.status === "past_due") {
      const invoice = plan.invoices[0];
      const retryAt = invoice.triedAt + RETRY_EVERY;
      if (retryAt <= now && retryAt <= plan.periodEnd) {
        tryInvoice(record, plan, invoice, retryAt);
        return true;
      }
    }
    if (now < plan.periodEnd) return false;
    // A plan told to stop is over now. So is one whose last bill went unpaid for a whole period.
    if (plan.stopsAtEnd || plan.status === "past_due") endPlan(record, plan);
    else renew(record, plan);
    return true;
  }

  /* Bring the record up to the clock. True when something changed. */
  function catchUp(record, now) {
    let changed = false;
    for (const plan of Object.values(record.plans)) {
      while (stepPlan(record, plan, now)) changed = true;
    }
    for (const intent of Object.values(record.intents)) {
      if (intent.status === "authorized" && now >= intent.captureBefore) {
        letGo(intent);
        changed = true;
      }
    }
    return changed;
  }

  /* ---------- a gateway ---------- */

  let lastOpened = null;

  function open(shopId, options) {
    if (typeof shopId !== "string" || shopId === "") throw new Error("CoreGatewayDemo.open needs the shop id.");
    const opts = options || {};
    const now = opts.now || Date.now;
    const storage = opts.memory ? null : (opts.storage || deviceStorage());
    const key = "core:" + shopId + ":pay:v2";
    let record = emptyRecord();
    let seen = null; // the document as this page last read or wrote it
    let isSlow = false; // refunds start out on their way
    let isLow = false;  // and wait for the shop's balance

    function load() {
      if (!storage) return;
      try {
        const text = storage.getItem(key);
        const found = typeof text === "string" ? text : null;
        if (found === seen) return;
        record = found === null ? emptyRecord() : readRecord(found);
        seen = found;
      } catch (_) {
        // It stopped working: carry on with what is in memory.
      }
    }

    function save() {
      if (!storage) return;
      const text = JSON.stringify(record);
      try {
        storage.setItem(key, text);
        seen = text;
      } catch (_) {
        // The device is full. The record in memory is right until the page is closed.
      }
    }

    /* True when the clock changed something. A record damaged beyond use starts again. */
    function upToDate(at) {
      try {
        return catchUp(record, at);
      } catch (_) {
        record = emptyRecord();
        return true;
      }
    }

    /* Every call goes through here: read, catch up with the clock, do the work, write.
       A refusal leaves the record as it was, apart from what the clock did. */
    function call(fn) {
      return async (...args) => {
        load();
        const at = now();
        if (upToDate(at)) save();
        const before = JSON.stringify(record);
        try {
          const out = fn(at, ...args);
          if (JSON.stringify(record) !== before) save();
          return out;
        } catch (err) {
          record = JSON.parse(before);
          throw err;
        }
      };
    }

    /* Stripe's idempotency: the same id gives the first answer again, and the same id for
       other money is refused. `args` leaves out the wording (description, meta, reason), where
       Stripe is stricter: it refuses a repeat that differs in anything at all. */
    function once(what, id, args, fn) {
      const name = what + ":" + id;
      const print = fingerprint(args);
      const known = own(record.answers, name);
      if (known) {
        if (known.print !== print) throw refuse("This id was already used with other details.");
        return JSON.parse(known.answer);
      }
      const answer = fn();
      record.answers[name] = { print, answer: JSON.stringify(answer) };
      return answer;
    }

    function needCustomer(customerId) {
      needText(customerId, "The customer");
      if (!own(record.customers, customerId)) throw refuse("There is no customer with that id.", 404);
      return customerId;
    }

    function needIntent(intentId) {
      const intent = own(record.intents, intentId);
      if (!intent) throw refuse("There is no payment with that id.", 404);
      return intent;
    }

    function needSavedCard(pm, customerId) {
      needText(pm, "The saved card");
      const card = own(record.cards, pm);
      if (!card || card.customerId !== customerId) throw refuse("This card is not saved for this customer.");
      return card;
    }

    function needSubscription(subscriptionId) {
      const plan = own(record.plans, subscriptionId);
      if (!plan) throw refuse("There is no subscription with that id.", 404);
      return plan;
    }

    /* ---- customer ---- */

    function customer(at, given) {
      const client = given && given.client;
      if (!client || typeof client !== "object") throw refuse("The client is missing.");
      // Known already. It is written down again in case this record was cleared and the client book was not.
      const customerId = client.customer_id || own(record.clients, needText(client.id, "The client id")) || newId("cus");
      record.customers[customerId] = true;
      if (typeof client.id === "string") record.clients[client.id] = customerId;
      return { customerId };
    }

    /* ---- the customer is on the page ---- */

    function openIntent(at, given) {
      const args = given || {};
      needText(args.id, "The payment id");
      if (!["pay", "hold", "setup"].includes(args.mode)) throw refuse("The mode must be pay, hold or setup.");
      if (args.mode !== "setup") needCharge(args.amountCents, "A payment");
      const savesCard = args.mode !== "pay" || args.saveCard === true;
      if (savesCard || args.customerId) needCustomer(args.customerId);
      const asked = {
        mode: args.mode, amountCents: args.mode === "setup" ? 0 : args.amountCents, currency: currencyCode(args.currency),
        customerId: args.customerId, savesCard
      };
      return once("open", args.id, asked, () => {
        const intent = makeIntent(record, { mode: asked.mode, savesCard, customerId: asked.customerId, amountCents: asked.amountCents, paymentId: args.meta && args.meta.payment_id, at });
        return { intentId: intent.id, clientSecret: secretOf(intent), status: intent.status };
      });
    }

    function get(at, intentId) {
      return stateOf(needIntent(intentId));
    }

    function finish(at, intentId, outcome) {
      const intent = needIntent(intentId);
      if (!["ok", "declined", "needs_bank"].includes(outcome)) throw refuse("The outcome must be ok, declined or needs_bank.");
      // A second tap on the button: it is already done.
      if (outcome === "ok" && (intent.status === "succeeded" || intent.status === "authorized")) return stateOf(intent);
      if (intent.status !== "open" && intent.status !== "needs_action") throw refuse("This payment can not be completed any more.");
      if (outcome === "declined") {
        intent.status = "open";
        fall(intent, FAILURES.declined);
        return stateOf(intent);
      }
      if (outcome === "needs_bank") {
        intent.status = "needs_action";
        intent.failure = null;
        return stateOf(intent);
      }
      const card = makeCard(record, "good", intent.savesCard ? intent.customerId : null, at);
      succeed(intent, card, HOLD_FROM_CUSTOMER, at);
      const plan = intent.planId ? record.plans[intent.planId] : null;
      if (plan) {
        plan.pm = card.pm;
        markPaid(plan, intent);
      }
      return stateOf(intent);
    }

    /* ---- a saved card, the customer not present ---- */

    function charge(at, given) {
      const args = given || {};
      needText(args.id, "The payment id");
      needCharge(args.amountCents, "A charge");
      needCustomer(args.customerId);
      const asked = {
        amountCents: args.amountCents, currency: currencyCode(args.currency), customerId: args.customerId, pm: args.pm,
        hold: args.hold === true
      };
      // Asked again after the card was forgotten, the first answer still stands. So the card is checked inside.
      return once("charge", args.id, asked, () => {
        const card = needSavedCard(asked.pm, asked.customerId);
        const intent = makeIntent(record, { mode: asked.hold ? "hold" : "pay", customerId: asked.customerId, amountCents: asked.amountCents, paymentId: args.meta && args.meta.payment_id, at });
        if (!trySavedCard(intent, card, at)) intent.status = "failed";
        return stateOf(intent);
      });
    }

    function saveCard(at, customerId, which) {
      needCustomer(customerId);
      if (!Object.prototype.hasOwnProperty.call(CARDS, which)) throw refuse("There is no made-up card called " + String(which) + ".");
      return makeCard(record, which, customerId, at).pm;
    }

    function forget(at, pm) {
      needText(pm, "The saved card");
      const card = own(record.cards, pm);
      if (!card) throw refuse("There is no card with that id.", 404);
      card.customerId = null;
    }

    /* ---- capture, cancel, refund ---- */

    function capture(at, intentId, amountCents) {
      const intent = needIntent(intentId);
      needCents(amountCents, "A capture");
      if (intent.mode !== "hold") throw refuse("Only a hold can be captured.");
      if (intent.status === "succeeded" && intent.capturedCents === amountCents) return stateOf(intent);
      if (intent.status !== "authorized") throw refuse("There is no hold here to capture.");
      if (amountCents > intent.amountCents) throw refuse("This is more than the hold.");
      intent.status = "succeeded";
      intent.capturedCents = amountCents;
      intent.captureBefore = null;
      return stateOf(intent);
    }

    function cancel(at, intentId) {
      const intent = needIntent(intentId);
      if (intent.status === "succeeded") throw refuse("This went through already. It can be refunded, not canceled.");
      letGo(intent);
      // Giving up the first payment of a plan gives up the plan.
      const plan = intent.planId ? record.plans[intent.planId] : null;
      if (plan && plan.status === "incomplete") endPlan(record, plan);
      return stateOf(intent);
    }

    function refund(at, given) {
      const args = given || {};
      needText(args.id, "The refund id");
      needCents(args.amountCents, "A refund");
      const intent = needIntent(args.intentId);
      const asked = { intentId: args.intentId, amountCents: args.amountCents };
      return once("refund", args.id, asked, () => {
        if (intent.status !== "succeeded" || intent.capturedCents === 0) throw refuse("Nothing was paid here, so there is nothing to refund.");
        if (args.amountCents > intent.capturedCents - intent.refundedCents) throw refuse("This is more than is left to refund.");
        intent.refundedCents += args.amountCents;
        const made = { refundRef: newId("re"), refundId: args.id, amountCents: args.amountCents, status: isSlow || isLow ? "pending" : "succeeded", failure: null, waitsFor: isLow ? "balance" : null };
        if (intent.refunds) intent.refunds.push(made);
        return { refundRef: made.refundRef, status: made.status, failure: null, waitsFor: made.waitsFor };
      });
    }

    function needRefund(refundRef) {
      for (const intent of Object.values(record.intents)) {
        const found = (intent.refunds || []).find((one) => one.refundRef === refundRef);
        if (found) return { intent, found };
      }
      throw refuse("There is no refund with that id.", 404);
    }

    /* The money is back with the shop, as if this refund had never been made. */
    function failRefund(at, refundRef, why) {
      const { intent, found } = needRefund(refundRef);
      if (found.status === "failed") throw refuse("This refund has failed already.");
      Object.assign(found, { status: "failed", failure: why || "expired_or_canceled_card", waitsFor: null });
      intent.refundedCents -= found.amountCents;
      return stateOf(intent);
    }

    function passRefund(at, refundRef) {
      const { intent, found } = needRefund(refundRef);
      if (found.status !== "pending") throw refuse("This refund is not on its way any more.");
      Object.assign(found, { status: "succeeded", waitsFor: null });
      return stateOf(intent);
    }

    function dispute(at, intentId) {
      const intent = needIntent(intentId);
      if (intent.status !== "succeeded" || intent.capturedCents === 0) throw refuse("Only a payment that went through can be disputed.");
      intent.disputed = true;
      return stateOf(intent);
    }

    /* ---- plans ---- */

    function subscribe(at, given) {
      const args = given || {};
      needText(args.id, "The purchase id");
      needCustomer(args.customerId);
      const terms = needPlan(args.plan);
      return once("subscribe", args.id, { customerId: args.customerId, terms }, () => {
        const plan = {
          id: newId("sub"), customerId: args.customerId, status: "incomplete", terms, nextTerms: null, pm: null,
          startedAt: at, periods: 1, periodEnd: after(at, terms.interval, 1), stopsAtEnd: false, invoices: []
        };
        record.plans[plan.id] = plan;
        const intent = record.intents[makeInvoice(record, plan, at).intentId];
        return { subscriptionId: plan.id, intentId: intent.id, clientSecret: secretOf(intent), status: plan.status };
      });
    }

    function subscription(at, subscriptionId) {
      const plan = needSubscription(subscriptionId);
      const invoices = plan.invoices.slice(0, 5).map((invoice) => {
        return { id: invoice.id, paid: invoice.paid, amountCents: invoice.amountCents, intentId: invoice.intentId };
      });
      return { status: plan.status, periodEnd: plan.periodEnd, invoices };
    }

    function changeSubscription(at, subscriptionId, given) {
      const plan = needSubscription(subscriptionId);
      const args = given || {};
      if (!args.plan && !args.pm) throw refuse("There is nothing to change.");
      if (plan.status !== "active" && plan.status !== "past_due") throw refuse("This plan is not running.");
      const terms = args.plan ? needPlan(args.plan) : null;
      if (terms && terms.interval !== plan.terms.interval) throw refuse("A plan can only be changed to one that renews as often.");
      if (args.pm) plan.pm = needSavedCard(args.pm, plan.customerId).pm;
      if (terms) plan.nextTerms = terms;
      // The open bill is not left waiting for the next daily try.
      if (args.pm && plan.status === "past_due") tryInvoice(record, plan, plan.invoices[0], at);
      return subscription(at, subscriptionId);
    }

    function unsubscribe(at, subscriptionId, how) {
      const plan = needSubscription(subscriptionId);
      if (plan.status !== "canceled") {
        // Never paid for: there is no period to wait for the end of.
        if (how && how.atPeriodEnd === true && plan.status !== "incomplete") plan.stopsAtEnd = true;
        else endPlan(record, plan);
      }
      return { subscriptionId: plan.id, status: plan.status };
    }

    /* ---- the rest ---- */

    /* No provider, so no event can be genuine. */
    async function event() {
      const err = new Error("This event did not come from the payment service.");
      err.code = "bad_signature";
      throw err;
    }

    async function reset() {
      record = emptyRecord();
      seen = null;
      if (!storage) return;
      try {
        storage.removeItem(key);
      } catch (_) {
        save();
      }
    }

    const gateway = {
      customer: call(customer),
      open: call(openIntent),
      get: call(get),
      charge: call(charge),
      capture: call(capture),
      cancel: call(cancel),
      refund: call(refund),
      forget: call(forget),
      subscribe: call(subscribe),
      subscription: call(subscription),
      changeSubscription: call(changeSubscription),
      unsubscribe: call(unsubscribe),
      event,
      public: () => ({ demo: true }),
      finish: call(finish),
      saveCard: call(saveCard),
      dispute: call(dispute),
      failRefund: call(failRefund),
      passRefund: call(passRefund),
      slowRefunds: (on) => { isSlow = on === true; },
      lowBalance: (on) => { isLow = on === true; },
      forgetKeys: call(() => { record.answers = {}; }),
      reset
    };
    lastOpened = gateway;
    return gateway;
  }

  /* A page has one gateway, so the payment step does not have to be handed it. */
  async function finish(intentId, outcome) {
    if (!lastOpened) throw refuse("The payment stand-in is not open yet.");
    return lastOpened.finish(intentId, outcome);
  }

  root.CoreGatewayDemo = { open, finish, cards: Object.assign({}, CARDS) };
})(typeof globalThis !== "undefined" ? globalThis : this);
