/* The money part of the operations (API.md sections 5, 6, 8 and 9).

   This file owns every payment, refund and fee. No other file calls the
   payment gateway, and no other file writes a payments or refunds row.

   How it stays safe

   1. Decide first, call second. Whatever is going to happen to money is
      written down in one transaction (a refund row, a charge row, a mark on a
      hold). Only then is the gateway called, with our own row id as the
      idempotency key. A crash in between leaves a row that the sweep finishes,
      and finishing it twice is the same as finishing it once.
   2. The gateway is the truth. settle() reads the gateway and brings our row
      in line with it. It takes a lock per booking, order or purchase, checks
      the row again, and runs the hooks only when its own update moved the row.
   3. The gateway is never called inside a transaction.

   Words used below

     subject   the booking, order or purchase a payment is for
     good      the money was taken, the hold was placed or the card was saved
     mark      what still has to be done to an authorised hold. It is kept in
               payments.failure_code, so that the sweep can finish it:
                 "release"                     let the hold go
                 "undo"                        let it go, or refund it: the booking could not be kept
                 "capture:1200"                take 1200 cents of it
                 "capture_fee:1200:<kind>"     the same, as a fee. If the hold is gone, charge the card

   amount_cents is everything the customer pays in one payment, tip included.
   tip_cents says how much of it is tip. */
(function (root) {
  "use strict";

  const Ops = root.CoreOps;
  if (!Ops) throw new Error("ops-pay.js: load ops.js first");

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  const MIN_CHARGE = 50;                 // a card can not be charged less (API.md section 5)
  const MAX_DECLINES = 3;                // then the intent is cancelled
  const LINK_LIFE = 7 * DAY;
  const IN_FLIGHT = MINUTE;              // how long the sweep leaves a row alone, because someone may be working on it
  const LOOK_AGAIN = 6 * HOUR;           // how often the sweep asks about a refund that is on its way
  const KEY_LIFE = 23 * HOUR;            // the gateway remembers our ids for a day. After that a resend could charge twice
  const GUEST_LIFE = 60 * DAY;           // a guest's card is kept this long after what it was for is over
  const MESSAGE_LIFE = 90 * DAY;
  const RETRY_GAPS = [4 * HOUR, 20 * HOUR]; // wait after the first and the second failed hold or balance. Then stop

  const FEE_KINDS = ["fee_late_cancel", "fee_no_show"];
  const CARD_KINDS = ["deposit", "prepay", "hold", "card_setup"];   // the booking's own payment step: its card is the booking's card
  const GATEWAY_MODES = ["pay", "hold", "setup", "saved"];
  const GOOD = ["authorized", "succeeded"];
  const LIVE = ["open", "processing"];
  const LIVE_NOW = { in: LIVE };

  const SUBJECTS = [
    { name: "booking", key: "booking_id", table: "bookings", over: "expired" },
    { name: "order", key: "order_id", table: "orders", over: "expired" },
    { name: "purchase", key: "purchase_id", table: "purchases", over: "cancelled" }
  ];

  const SAY = {
    unreachable: "We could not reach the payment service. Nothing was charged. Please try again in a minute.",
    checking: "The payment service is slow to answer. We are checking, and will finish this for you.",
    processing: "Your payment is still going through. We will email you when it is done.",
    needs_action: "Your bank needs you to approve this payment.",
    declined: "Your card was declined and nothing was charged. Try again, or use another card.",
    stopped: "The card did not go through three times, so we stopped. Nothing was charged. Please start again.",
    closed: "This payment was closed and nothing was charged. Please start again.",
    ranOut: "Your card was declined, and the time to pay ran out. Nothing was charged. Please start again.",
    noCard: "There is no saved card to charge.",
    paid: "This is already paid. Nothing more is due.",
    under: "A card can not be charged less than 50 cents.",
    overDue: "That is more than what is still due.",
    overFee: "That is more than the fee the customer agreed to.",
    overHold: "That is more than the amount held.",
    overTip: "That tip is above the largest tip choice.",
    wrongCard: "That card can not be used for this booking.",
    holdGone: "The hold on the card has ended, so there is nothing to take. Charge the saved card or send a pay link.",
    noVisit: "This was cancelled, so there is nothing to pay for. Your money is on its way back.",
    feeGone: "The shop let this fee go. Your money is on its way back.",
    undone: "That was just taken while you were paying. Your money is on its way back.",
    // To the owner, about a refund. A customer never reads these.
    waitsForBalance: "Stripe is holding this refund until your balance covers it. It goes out by itself with your next payments.",
    notCovered: "Your Stripe balance did not cover this refund, so nothing was sent back. Add money to it and try again, or give it back another way.",
    notByHand: "This was paid with a gift card or a prepaid visit, so it goes back there and not by hand."
  };

  /* ---------- small helpers ---------- */

  function isWhole(value) {
    return Number.isSafeInteger(value);
  }

  function isGood(payment) {
    return GOOD.includes(payment.status);
  }

  function isFee(payment) {
    return FEE_KINDS.includes(payment.kind);
  }

  function isLink(payment) {
    return payment.mode === "pay" && payment.due_at !== null && payment.due_at !== undefined;
  }

  function subjectOf(ids) {
    return SUBJECTS.find((subject) => ids && ids[subject.key]) || null;
  }

  function readSubject(store, ids) {
    const subject = subjectOf(ids);
    return subject ? store.get(subject.table, ids[subject.key]) : Promise.resolve(null);
  }

  function quoteOf(row) {
    return (row && row.quote) || {};
  }

  function policyOf(row) {
    return quoteOf(row).policy || {};
  }

  /* A booking the shop made with a pay link: its terms are an offer until the
     link is paid (ops-book.js, quote.offer). On that link they count already. */
  function quoteOnLink(row) {
    const quote = quoteOf(row);
    return quote.offer ? Object.assign({}, quote, quote.offer) : quote;
  }

  /* One lock for everything that touches the money of one booking, order or purchase. */
  function lockMoney(tx, ids) {
    const subject = subjectOf(ids);
    return tx.lock("money:" + (subject ? ids[subject.key] : ids.id));
  }

  /* Statuses after which nothing is waited for any more. */
  const OVER = ["done", "picked_up", "no_show", "cancelled"];
  const CALLED_OFF = ["cancelled", "no_show"];

  /* What a refund does to the bill. The part that is not owed again is goodwill_cents; what the customer still owes
     (engine.due), the order's own page, the board and the notices all follow from it. What the owner says counts at
     any time (stillOwed true or false). When nobody says it:
       a visit that is still to come: owed again, its deposit went back;
       an order given back in part before it is picked up: not owed, something was missing or wrong;
       an order given back in full and not canceled: owed again, all of it (see owedAfterAll);
       after the visit or the pickup, or when it was called off: not owed.
     Whatever anybody says, a fee is never owed again, and money that came in twice paid for nothing, so sending it
     back leaves nothing to forgive. Call it before the refund is counted. */
  async function notOwed(tx, payment, cents, stillOwed) {
    if (isFee(payment)) return { cents, all: false };
    if (payment.purchase_id || !subjectOf(payment) || payment.failure_code === "undo" || stillOwed === true) return { cents: 0, all: false };
    const row = await readSubject(tx, payment);
    if (!row) return { cents: 0, all: false };
    const rows = await forSubject(tx, payment);
    const byRule = stillOwed !== false && !OVER.includes(row.status);
    if (byRule && !payment.order_id) return { cents: 0, all: false };
    if (byRule && !keepsSome(row, rows, payment, cents)) return { cents: 0, all: true };
    return { cents: payment.kind === "tip" ? cents : Math.max(0, cents - tooMuch(row, rows)), all: false, byRule };
  }

  const paidOnce = (rows) => rows.filter((row) => row.failure_code !== "undo");

  /* Whether the shop still has some of the money for this order after `cents` of one payment went back. */
  function keepsSome(row, rows, payment, cents) {
    const after = paidOnce(rows).map((one) => (one.id === payment.id ? Object.assign({}, one, { refunded_cents: one.refunded_cents + cents }) : one));
    const sums = root.CoreEngine.due(row, after);
    return sums.paidCents + sums.giftCents + sums.creditCents > 0;
  }

  /* What came in above the bill, for example the same balance by link and in cash. The engine never says less than
     nothing is due, so it is asked about a bill that is far larger. */
  function tooMuch(row, rows) {
    const far = 1e9;
    const bill = Object.assign({}, row, { extras: (row.extras || []).concat([{ cents: far, qty: 1 }]) });
    return Math.max(0, far - root.CoreEngine.due(bill, paidOnce(rows)).dueCents);
  }

  /* What the customer paid and has not had back. */
  function leftOf(payment) {
    return Math.max(0, payment.captured_cents - payment.refunded_cents);
  }

  function byStaff(ctx) {
    return ctx.auth && ctx.auth.kind === "staff" && ctx.auth.staff ? ctx.auth.staff.id : null;
  }

  function log(ctx, where, err) {
    // A gateway that says no, or a person who may not do something, is not a fault of ours.
    const expected = err && (err.code === "gateway" || err.coreStop);
    if (typeof ctx.log === "function") ctx.log({ level: expected ? "warn" : "error", op: "pay." + where, code: (err && err.code) || null, message: String((err && err.message) || err) });
  }

  /* The gateway said no: it did nothing and never will for this call. Anything
     else (no answer, a server error) may have happened, so the row stays open
     until we know. */
  function wasRefused(err) {
    if (!err || err.code !== "gateway") return false;
    if (err.status === undefined || err.status === null) return true;
    return err.status >= 400 && err.status < 500 && err.status !== 409 && err.status !== 429;
  }

  function newest(a, b) {
    return b.created_at - a.created_at;
  }

  /* ---------- messages ---------- */

  function idsOf(payment) {
    const ids = { payment_id: payment.id };
    for (const key of ["booking_id", "order_id", "purchase_id", "client_id"]) if (payment[key]) ids[key] = payment[key];
    return ids;
  }

  /* say() marks a message about something sample, and the sweep never sends those. */
  async function tell(ctx, tx, template, payment, once, data) {
    await Ops.say(ctx, tx, template, idsOf(payment), { once: template + ":" + once, data: data || {} });
  }

  async function tellShop(ctx, tx, what, payment, once, cents) {
    await Ops.say(ctx, tx, "owner_alert", idsOf(payment), { once: "owner_alert:" + what + ":" + once, data: { what, cents: cents || 0 } });
  }

  /* One receipt per payment, whoever brings the news (the page, the webhook or the sweep). */
  async function receipt(ctx, tx, payment, cents, reason) {
    if (!cents) return;
    const template = FEE_KINDS.includes(reason) ? "fee_charged" : "receipt";
    await tell(ctx, tx, template, payment, payment.id, { cents, tipCents: payment.tip_cents || 0, reason });
  }

  /* ---------- start and open ---------- */

  function insertPayment(ctx, tx, fields, subjectRow) {
    const currency = String((ctx.config && ctx.config.currency) || "USD").toLowerCase();
    const row = Object.assign({ currency, by_staff: byStaff(ctx) }, fields);
    if (!row.client_id && subjectRow) row.client_id = subjectRow.client_id;
    if (subjectRow && subjectRow.sample) row.sample = true;
    return tx.insert("payments", row);
  }

  function checkAmounts(amountCents, tipCents) {
    if (!isWhole(amountCents) || amountCents < 0) Ops.stop("bad_request", "The amount must be whole cents.", "amountCents");
    if (!isWhole(tipCents) || tipCents < 0 || tipCents > amountCents) Ops.stop("bad_request", "The tip must be whole cents and part of the amount.", "tipCents");
  }

  /* A payment the customer will complete on the page. Call inside the caller's transaction. */
  async function start(ctx, tx, args) {
    const tipCents = args.tipCents || 0;
    const amountCents = args.mode === "setup" ? 0 : args.amountCents;
    checkAmounts(amountCents, tipCents);
    if (args.mode !== "setup" && amountCents < MIN_CHARGE) Ops.stop("bad_request", SAY.under, "amountCents");
    if (!["pay", "hold", "setup"].includes(args.mode)) throw new Error("pay.start: mode must be pay, hold or setup");
    const subject = subjectOf(args);
    const subjectRow = subject ? await tx.get(subject.table, args[subject.key]) : null;
    const id = ctx.id("py");
    const token = await Ops.token(ctx, "pay", { id, link_v: 1 });
    return insertPayment(ctx, tx, {
      id, kind: args.kind, mode: args.mode, status: "open", amount_cents: amountCents, tip_cents: tipCents,
      client_id: args.client ? args.client.id : null,
      booking_id: args.booking_id || null, order_id: args.order_id || null, purchase_id: args.purchase_id || null,
      token_hash: token.hash, link_v: 1, due_at: args.dueAt || null
    }, subjectRow);
  }

  /* Whether the card used in this payment is kept for later. */
  function keepsCard(payment, quote) {
    if (payment.mode === "hold" || payment.mode === "setup" || payment.kind === "plan") return true;
    if (payment.mode !== "pay" || isFee(payment)) return false;
    return payment.kind === "deposit" || !!((quote && quote.policy) || {}).needsCard;
  }

  /* ---- whose card it is ----

     Anyone can type a client's email. So the card a payment step leaves behind is
     the client's own only when they opened that step signed in, and nobody else
     has opened it since (a manage link can be passed on, and the step with it).
     Who opened it is known here and not when the news of the payment comes in, so
     it is written down in the events table, which keeps what may happen once.
     Without a word there the card is a guest's. */
  const ownStep = (paymentId) => "own_step:" + paymentId;
  const sharedStep = (paymentId) => "shared_step:" + paymentId;

  function isSignedInAs(ctx, clientId) {
    return !!clientId && !!ctx.auth && ctx.auth.kind === "client" && !!ctx.auth.client && ctx.auth.client.id === clientId;
  }

  async function note(tx, id, type) {
    if (!(await tx.get("events", id))) await tx.insert("events", { id, type });
  }

  /* Before the step exists: the client is the first to open it. */
  async function noteOwnStep(ctx, payment, subjectRow) {
    if (payment.intent_id || !isSignedInAs(ctx, payment.client_id) || !keepsCard(payment, quoteOnLink(subjectRow))) return;
    await ctx.store.tx(async (tx) => {
      // Changes nothing, but keeps anyone else from opening it until this is written.
      const isFirst = await tx.update("payments", payment.id, { intent_id: null }, { status: "open", intent_id: null });
      if (isFirst) await note(tx, ownStep(payment.id), "own_step");
    });
  }

  /* Before the step is handed out to someone else. */
  async function noteSharedStep(ctx, payment) {
    if (isSignedInAs(ctx, payment.client_id) || !(await ctx.store.get("events", ownStep(payment.id)))) return;
    await ctx.store.tx(async (tx) => {
      await lockMoney(tx, payment);
      await note(tx, sharedStep(payment.id), "shared_step");
    });
  }

  async function isGuestStep(tx, payment) {
    return !(await tx.get("events", ownStep(payment.id))) || !!(await tx.get("events", sharedStep(payment.id)));
  }

  function describe(ctx, payment, subjectRow) {
    const shop = (ctx.config && ctx.config.name) || "";
    if (payment.booking_id && subjectRow && subjectRow.ref) return shop + ", booking " + subjectRow.ref;
    if (payment.order_id && subjectRow && subjectRow.number) return shop + ", order " + subjectRow.number;
    return shop;
  }

  function metaOf(ctx, payment) {
    const meta = { shop_id: ctx.shopId, payment_id: payment.id };
    const subject = subjectOf(payment);
    if (subject) meta[subject.key] = payment[subject.key];
    return meta;
  }

  /* The provider's customer for this client, made the first time it is needed. */
  async function customerOf(ctx, clientId) {
    const client = clientId ? await ctx.store.get("clients", clientId) : null;
    if (!client) return null;
    if (client.customer_id) return client.customer_id;
    const made = await ctx.gateway.customer({ client });
    const saved = await ctx.store.update("clients", client.id, { customer_id: made.customerId }, { customer_id: null });
    if (saved) return made.customerId;
    // Someone else saved one in the meantime. Use theirs, so that all of a client's cards sit together.
    const now = await ctx.store.get("clients", client.id);
    return (now && now.customer_id) || made.customerId;
  }

  function summaryOf(payment, quote) {
    const rows = [];
    const add = (label, cents) => { if (cents > 0) rows.push({ label, cents }); };
    if (payment.mode === "pay") {
      const names = { deposit: "Deposit, charged now", fee_late_cancel: "Late cancellation fee", fee_no_show: "Missed visit fee", tip: "Tip" };
      add(names[payment.kind] || "Charged now", payment.amount_cents - (payment.kind === "tip" ? 0 : payment.tip_cents));
      if (payment.kind !== "tip") add("Tip", payment.tip_cents);
    }
    if (payment.mode === "hold") add("Held on your card, not charged", payment.amount_cents);
    if (payment.mode === "setup") rows.push({ label: "Card saved, nothing charged now", cents: 0 });
    if (quote && !isLink(payment)) {
      if (quote.holdWhen === "later") add("Held on your card closer to the visit", quote.holdCents);
      add(quote.balanceAt ? "Charged to your card before the visit" : "Due at the visit", quote.dueLaterCents);
    }
    return rows;
  }

  async function handleOf(ctx, payment, quote, clientSecret) {
    const token = await Ops.token(ctx, "pay", payment);
    return {
      id: payment.id,
      token: token.token,
      mode: payment.mode,
      amountCents: payment.mode === "pay" ? payment.amount_cents : 0,
      holdCents: payment.mode === "hold" ? payment.amount_cents : 0,
      summary: summaryOf(payment, quote),
      sentences: ((quote && quote.policy) || {}).sentences || null,
      clientSecret,
      intentId: ctx.demo ? payment.intent_id : undefined,   // the demo's payment step finishes the intent itself
      demo: !!ctx.demo
    };
  }

  /* A plan's first payment belongs to a subscription. The customer was shown
     the payment's amount, so a plan that costs anything else is refused. */
  async function openPlan(ctx, payment, purchase, customerId) {
    const detail = purchase.detail || {};
    const planId = detail.planId || detail.plan_id;
    const plan = ((ctx.config.index || {}).plans || {})[planId];
    if (!plan || plan.priceCents !== payment.amount_cents) throw new Error("pay.open: the plan's price and the payment do not match");
    const opened = await ctx.gateway.subscribe({ id: payment.id, customerId, plan, meta: metaOf(ctx, payment) });
    await ctx.store.tx(async (tx) => {
      const fresh = await tx.get("purchases", purchase.id);
      await tx.update("purchases", purchase.id, { detail: Object.assign({}, fresh.detail, { subscriptionId: opened.subscriptionId }) });
      for (const membership of await tx.find("memberships", { purchase_id: purchase.id })) {
        await tx.update("memberships", membership.id, { subscription_id: opened.subscriptionId });
      }
    });
    return opened;
  }

  async function openAtGateway(ctx, payment, subjectRow, gatewayId) {
    const customerId = await customerOf(ctx, payment.client_id);
    if (payment.kind === "plan" && payment.purchase_id) return openPlan(ctx, payment, subjectRow, customerId);
    return ctx.gateway.open({
      id: gatewayId, mode: payment.mode, amountCents: payment.amount_cents, currency: payment.currency, customerId,
      saveCard: keepsCard(payment, quoteOnLink(subjectRow)),
      description: describe(ctx, payment, subjectRow), meta: metaOf(ctx, payment)
    });
  }

  /* After the caller's transaction: make the intent and give the page what it
     needs. Calling it again for the same payment gives the same intent. */
  async function open(ctx, payment, quote) {
    if (payment.sample) Ops.stop("not_allowed", "Sample payments are not sent to the payment service.");
    const subjectRow = await readSubject(ctx.store, payment);
    let opened;
    await noteOwnStep(ctx, payment, subjectRow);
    try {
      opened = await openAtGateway(ctx, payment, subjectRow, payment.id);
    } catch (err) {
      log(ctx, "open", err);
      // The page never got a way to pay this one, so it can be closed whatever happened at the gateway.
      if (!payment.intent_id) await closeUnopened(ctx, payment.id);
      Ops.stop("payment_failed", SAY.unreachable);
    }
    const saved = await ctx.store.update("payments", payment.id, { intent_id: opened.intentId }, { status: "open", intent_id: [null, opened.intentId] });
    if (!saved) {
      // It was closed while the gateway was answering. No one may pay it now.
      await cancelIntent(ctx, opened.intentId);
      Ops.stop("expired", "This took too long and was closed. Nothing was charged. Please start again.");
    }
    await noteSharedStep(ctx, saved);
    return handleOf(ctx, saved, quote || quoteOf(subjectRow), opened.clientSecret);
  }

  async function closeUnopened(ctx, paymentId) {
    const state = { status: "failed", failure: { code: "unreachable", message: SAY.unreachable } };
    await applyState(ctx, paymentId, state, {});
  }

  /* Returns the final state, or null when the gateway refused or did not answer. */
  async function cancelIntent(ctx, intentId) {
    try {
      return await ctx.gateway.cancel(intentId);
    } catch (err) {
      if (!wasRefused(err)) log(ctx, "cancelIntent", err);
      return null;
    }
  }


  /* ---------- settle ---------- */

  /* What the gateway calls this, in terms of our payment. */
  function reachedGood(payment, state) {
    if (state.status === "succeeded") return true;
    return state.status === "authorized" && payment.mode === "hold";
  }

  function plainFailure(failure) {
    const code = (failure && failure.code) || "payment_failed";
    if (code === "authentication_required") return { code, message: SAY.needs_action };
    if (code === "no_card") return { code, message: SAY.noCard };
    if (code === "unreachable") return { code, message: SAY.unreachable };
    return { code, message: SAY.declined };
  }

  async function runHooks(ctx, tx, kind, subject, args) {
    let undo = null;
    for (const fn of Ops.hooks(kind, subject)) {
      const answer = await fn(ctx, tx, ...args);
      if (answer && answer.undo && !undo) undo = answer;
    }
    return undo;
  }

  /* Save the card a payment left behind. Two payments may bring the same card at once.
     A guest's card is never the client's usual one. When the client saves the same card
     signed in it becomes theirs, and what is theirs stays theirs whoever uses it. */
  async function saveCard(tx, payment, card) {
    if (!card || !card.pm || !payment.client_id) return null;
    const where = { client_id: payment.client_id, pm: card.pm };
    const known = (await tx.find("cards", where))[0];
    const guest = await isGuestStep(tx, payment);
    if (known && (guest || !known.guest)) return known;
    const own = (await tx.find("cards", { client_id: payment.client_id })).filter((row) => !row.guest);
    const isDefault = !guest && !own.some((row) => row.is_default);
    if (known) return tx.update("cards", known.id, { guest: false, is_default: isDefault });
    try {
      return await tx.insert("cards", Object.assign({
        brand: card.brand, last4: card.last4, exp_month: card.expMonth, exp_year: card.expYear, is_default: isDefault, guest
      }, where));
    } catch (err) {
      if (err.code !== "conflict") throw err;
      return (await tx.find("cards", where))[0] || null;
    }
  }

  /* Money that came in for something that was called off in the meantime. */
  function notWanted(payment, row) {
    if (payment.kind === "tip" && row.status === "cancelled") return { undo: "refund", message: SAY.noVisit };
    if (isFee(payment) && payment.waived) return { undo: "refund", message: SAY.feeGone };
    return null;
  }

  /* The first time a payment is good. Runs the paid hooks in this transaction,
     so the money and the booking are written together or not at all. */
  async function becomeGood(ctx, tx, payment, state, info, out) {
    const subject = subjectOf(payment);
    let row = await readSubject(tx, payment);
    const patch = {
      status: state.status, captured_cents: state.capturedCents || 0, charge_id: state.chargeId || null,
      lapses_at: state.status === "authorized" ? state.captureBefore || null : null,
      settled_at: ctx.now(), failure_code: null, failure_message: null
    };
    if (state.intentId) patch.intent_id = state.intentId;
    if (state.card) Object.assign(patch, { card_brand: state.card.brand, card_last4: state.card.last4 });
    if (!payment.card_id && keepsCard(payment, quoteOnLink(row))) {
      const card = await saveCard(tx, payment, state.card);
      if (card) patch.card_id = card.id;
      if (card && payment.purchase_id) {
        for (const membership of await tx.find("memberships", { purchase_id: payment.purchase_id })) await tx.update("memberships", membership.id, { card_id: card.id });
      }
      if (card && payment.booking_id && CARD_KINDS.includes(payment.kind)) {
        row = (await tx.update("bookings", payment.booking_id, { card_id: card.id })) || row;
      }
    }
    const updated = await tx.update("payments", payment.id, patch, { status: payment.status, settled_at: null });
    if (!updated) return payment;
    out.changed = true;
    out.good = true;
    let undo = null;
    if (subject && row) undo = notWanted(updated, row) || (await runHooks(ctx, tx, "paid", subject.name, [updated, row, info.plan || null]));
    if (undo) return planUndo(ctx, tx, updated, undo, out);
    await afterGood(ctx, tx, updated, info);
    return tx.get("payments", updated.id);
  }

  /* The booking confirmation carries the deposit, and the order confirmation
     the order. Everything else gets its own receipt. */
  async function afterGood(ctx, tx, payment, info) {
    const ownMessage = ["deposit", "prepay", "order", "gift", "code"].includes(payment.kind) && !payment.off_session;
    if (payment.kind === "plan" && info.plan) await countInvoice(tx, info.plan.invoiceId);
    if (payment.status === "authorized") {
      if (payment.off_session) await tell(ctx, tx, "hold_placed", payment, payment.id, { cents: payment.amount_cents, reason: "hold" });
      if (payment.booking_id) await tx.update("bookings", payment.booking_id, { hold_at: null });
      return;
    }
    if (payment.kind === "balance" && payment.booking_id) await tx.update("bookings", payment.booking_id, { balance_at: null });
    await outdateLinks(ctx, tx, payment);
    if (!ownMessage) await receipt(ctx, tx, payment, payment.captured_cents, payment.kind);
    // A link can be paid by two people at once, and a charge we had given up on can turn out to have worked.
    if ((isLink(payment) || payment.off_session) && !isFee(payment) && payment.kind !== "tip") await noteOverpaid(ctx, tx, payment);
  }

  /* The money came in twice: a link paid in the same minute the shop took the money another way, for one. A person decides what goes back. */
  async function noteOverpaid(ctx, tx, payment) {
    const row = await readSubject(tx, payment);
    if (!row || payment.purchase_id) return;
    const others = (await forSubject(tx, payment)).filter((one) => one.id !== payment.id);
    const over = payment.captured_cents - payment.tip_cents - Math.max(0, dueCents(row, others) - onTheirWay(others));
    if (over > 0) await tellShop(ctx, tx, "overpaid", payment, payment.id, over);
  }

  /* A hook could not keep the booking. The refund is written down here, in the
     same transaction, so a crash can not leave us with the money. */
  async function planUndo(ctx, tx, payment, undo, out) {
    const message = undo.message || SAY.undone;
    out.undone = message;
    let row = await tx.update("payments", payment.id, { failure_code: "undo", failure_message: message });
    if (row.status === "succeeded" && leftOf(row) > 0) {
      const planned = await planRefund(ctx, tx, row, leftOf(row), undo.reason || "not_booked");
      out.refunds.push(planned.id);
      row = await tx.get("payments", row.id);
    }
    if (row.status === "authorized") out.holds.push(row.id);
    return row;
  }

  /* The end of the road for a payment that never was good. */
  async function becomeBad(ctx, tx, payment, state, info, out) {
    const known = payment.failure_code ? { code: payment.failure_code, message: payment.failure_message } : null;
    const failure = state.failure ? plainFailure(state.failure) : known || { code: "closed", message: SAY.closed };
    const patch = { status: state.status, failure_code: failure.code, failure_message: failure.message };
    if (state.intentId) patch.intent_id = state.intentId;
    if (state.chargeId) patch.charge_id = state.chargeId;
    const updated = await tx.update("payments", payment.id, patch, { status: LIVE });
    if (!updated) return payment;
    out.changed = true;
    out.bad = true;
    if (info.quiet) return updated;
    const subject = subjectOf(updated);
    const row = await readSubject(tx, updated);
    if (updated.off_session) out.link = await afterBadCharge(ctx, tx, updated, row);
    if (isLink(updated) && payment.tries >= MAX_DECLINES) await tellShop(ctx, tx, "link_stopped", updated, updated.id, updated.amount_cents);
    if (!subject || !row) return updated;
    await runHooks(ctx, tx, "failed", subject.name, [updated, row]);
    await endIfNothingLeft(ctx, tx, subject, updated);
    return tx.get("payments", updated.id);
  }

  /* A subject that waits for a payment, with no payment left that could still come, is over. */
  async function endIfNothingLeft(ctx, tx, subject, payment) {
    const rows = await tx.find("payments", { [subject.key]: payment[subject.key] });
    if (rows.some((row) => LIVE.includes(row.status) || isGood(row))) return;
    await expire(ctx, tx, subject, payment[subject.key]);
  }

  /* Pending to expired, once, with the hooks that give the time, the stock and the gift money back. */
  async function expire(ctx, tx, subject, id) {
    const row = await tx.get(subject.table, id);
    if (!row || row.status !== "pending") return false;
    await runHooks(ctx, tx, "expired", subject.name, [row]);
    // A hook may have moved the status itself. If not, it is moved here.
    await tx.update(subject.table, id, { status: subject.over, ip_hash: null }, { status: "pending" });
    if (subject.name === "booking") await tx.release(id);
    return true;
  }

  /* The customer's card was declined on the page. The same decline is seen by
     the page, the webhook and the sweep, and counts once: every try has an id
     of its own (attemptId), and the last one seen is kept in charge_id. If
     someone else noted a try while we were asking the gateway, our answer may
     be the older one, so it is left to the next look. Without an id only the
     page's own call counts. */
  async function noteTry(ctx, tx, payment, state, info, out) {
    if (state.status === "needs_action" || !state.failure) {
      const clear = payment.failure_code || payment.status !== "open";
      return clear ? tx.update("payments", payment.id, { status: "open", failure_code: null, failure_message: null }, { status: LIVE }) : payment;
    }
    const mark = state.attemptId || state.chargeId || null;
    const isOvertaken = info.lastTry !== undefined && info.lastTry !== (payment.charge_id || null);
    const isNew = mark ? mark !== payment.charge_id && !isOvertaken : info.fromPage === true;
    if (!isNew && payment.failure_code) return payment;
    const failure = plainFailure(state.failure);
    const updated = await tx.update("payments", payment.id, {
      status: "open", tries: payment.tries + (isNew ? 1 : 0), charge_id: isNew && mark ? mark : payment.charge_id, failure_code: failure.code, failure_message: failure.message
    }, { status: LIVE });
    if (!updated) return payment;
    out.changed = true;
    return updated;
  }

  /* Every refund the gateway knows of, one by one: ours, and those made on its own site. Those that failed go
     first, because they make room. A row that failed stays failed and one that arrived never waits again, so
     neither the order of the events nor a state that was read long ago can change the sum twice. */
  async function bringInRefunds(ctx, tx, payment, state) {
    if (!state.refunds) return bringInSum(ctx, tx, payment, state);
    if (!state.refunds.length) return payment;
    const rows = await tx.find("refunds", { payment_id: payment.id });
    const open = await openReturned(tx, payment);   // before any news: a refund made since then may be the answer to it
    const isBack = (one) => (one.status === "failed" ? 0 : 1);
    for (const theirs of state.refunds.slice().sort((a, b) => isBack(a) - isBack(b))) {
      // Known by its own number, or by ours when it is here before our own answer was.
      const mine = rows.find((row) => row.refund_ref === theirs.refundRef)
        || rows.find((row) => row.id === theirs.refundId && !row.refund_ref && (row.status === "pending" || theirs.status === "failed"));
      if (theirs.status === "failed") await sentBack(ctx, tx, payment, mine, theirs, state);
      else if (mine) await onItsWay(ctx, tx, payment, mine, theirs);
      else await madeElsewhere(ctx, tx, await tx.get("payments", payment.id), theirs, open);
    }
    return tx.get("payments", payment.id);
  }

  /* The gateway has it: on its way, or arrived. */
  async function onItsWay(ctx, tx, payment, mine, theirs) {
    if (mine.status === "pending") await noteWait(ctx, tx, payment, mine, theirs);
    if (mine.status !== "pending" || (mine.refund_ref && theirs.status === "pending")) return;
    const updated = await tx.update("refunds", mine.id, { status: theirs.status, refund_ref: theirs.refundRef }, { status: "pending", refund_ref: mine.refund_ref });
    if (updated && !mine.refund_ref) await afterRefund(ctx, tx, await tx.get("payments", payment.id), updated);
  }

  /* Refunded on the gateway's own site. The reason tells the refunded hooks so: they take back what the money
     bought, which the console does before it asks for a refund. */
  async function madeElsewhere(ctx, tx, payment, theirs, open) {
    let cents = theirs.amountCents;
    if (cents > leftOf(payment)) {
      // No room. Most often a refund of ours that is not sent yet has the last of it: the gateway will refuse that one, and then this fits.
      if (!(await byHandCents(tx, payment)) || (await tx.find("refunds", { payment_id: payment.id, status: "pending", refund_ref: null }, { limit: 1 })).length) return;
      // Or the shop gave it back by hand, and now the card gets it as well. Our books never say more than was paid.
      await tellShop(ctx, tx, "refund_twice", payment, theirs.refundRef, cents - leftOf(payment));
      cents = leftOf(payment);
      if (cents <= 0) return;
    }
    const forgiven = await notOwed(tx, payment, cents);
    let bumped = await tx.bump("payments", payment.id, "refunded_cents", cents);
    const refund = await tx.insert("refunds", {
      payment_id: payment.id, amount_cents: cents, reason: ELSEWHERE, status: theirs.status, refund_ref: theirs.refundRef
    });
    bumped = await forgive(tx, bumped, refund, forgiven);
    await coverReturned(tx, refund, open);
    await noteWait(ctx, tx, payment, refund, theirs);
    await afterRefund(ctx, tx, bumped, refund);
  }

  /* The customer's bank sent a refund back, often days after it "succeeded". The shop has the money again, the
     customer does not, and only a person can put that right. What the refund took back stays taken back. */
  async function sentBack(ctx, tx, payment, mine, theirs, state) {
    if (mine) {
      if (mine.status === "failed") return;
      const updated = await tx.update("refunds", mine.id, { status: "failed", refund_ref: theirs.refundRef }, { status: mine.status, refund_ref: mine.refund_ref });
      if (!updated) return;
      await takeOff(tx, payment, mine);
      await noteEnd(tx, mine, theirs);
      // Not sent yet, so it is not sent at all: it says that the money is coming.
      for (const message of await tx.find("messages", { once: "refund:" + mine.id, status: "queued" })) {
        await tx.update("messages", message.id, { status: "dropped", error: "the refund was sent back" }, { status: "queued" });
      }
    } else {
      // Made and failed before we heard of it. Written down so that it is told once.
      mine = await tx.insert("refunds", { payment_id: payment.id, amount_cents: theirs.amountCents, reason: ELSEWHERE, status: "failed", refund_ref: theirs.refundRef });
      await noteEnd(tx, mine, theirs);
    }
    const isDisputed = payment.disputed || state.disputed || theirs.failure === "charge_for_pending_refund_disputed";
    // One that waited for the shop's balance for too long never got to the customer's bank.
    const what = isDisputed ? "refund_disputed" : theirs.failure === NOT_COVERED ? "refund_failed" : "refund_returned";
    await tellShop(ctx, tx, what, payment, mine.id, mine.amount_cents);
  }

  /* A refund that did not happen comes off again, with its own part of what is not owed. That part first: it is never more than the whole. */
  async function takeOff(tx, payment, refund) {
    const forgiven = await forgivenIn(tx, payment, refund);
    if (forgiven) await tx.bump("payments", payment.id, "goodwill_cents", -forgiven, { min: 0 });
    await tx.bump("payments", payment.id, "refunded_cents", -refund.amount_cents, { min: 0 });
    if (payment.order_id) await partAgain(tx, payment, refund);
  }

  /* For a gateway that only gives the sum. Refunds of ours that are not sent yet are counted in
     refunded_cents already, so what is above that is not ours. What went back by hand the gateway knows nothing of. */
  async function bringInSum(ctx, tx, payment, state) {
    const byHand = await byHandCents(tx, payment);
    const more = Math.min(Math.min(state.refundedCents || 0, payment.captured_cents) + byHand - payment.refunded_cents, leftOf(payment));
    if (more <= 0) return payment;
    const open = await openReturned(tx, payment);
    const forgiven = await notOwed(tx, payment, more);
    let bumped = await tx.bump("payments", payment.id, "refunded_cents", more);
    const refund = await tx.insert("refunds", {
      payment_id: payment.id, amount_cents: more, reason: ELSEWHERE, status: "succeeded",
      refund_ref: "provider:" + payment.id + ":" + bumped.refunded_cents
    });
    bumped = await forgive(tx, bumped, refund, forgiven);
    await coverReturned(tx, refund, open);
    await afterRefund(ctx, tx, bumped, refund);
    return tx.get("payments", payment.id);
  }

  async function bringInDispute(ctx, tx, payment, state) {
    if (!state.disputed || payment.disputed) return payment;
    const updated = await tx.update("payments", payment.id, { disputed: true });
    if (payment.purchase_id && Ops.value.freeze) await Ops.value.freeze(ctx, tx, payment.purchase_id);
    await tellShop(ctx, tx, "dispute", payment, payment.id, payment.captured_cents);
    return updated;
  }

  /* A hold that was captured, here or on the gateway's own site. The money moves now, so this is when it settles. */
  async function becomeCaptured(ctx, tx, payment, state, out) {
    const mark = readMark(payment);
    const updated = await tx.update("payments", payment.id, {
      status: "succeeded", captured_cents: state.capturedCents, charge_id: state.chargeId || payment.charge_id,
      settled_at: ctx.now(), lapses_at: null, failure_code: null, failure_message: null
    }, { status: "authorized" });
    if (!updated) return payment;
    out.changed = true;
    out.captured = true;
    await outdateLinks(ctx, tx, updated);
    // The owner let the fee go while the bank was slow to say that it had been taken.
    if (updated.waived) return planUndo(ctx, tx, updated, { message: SAY.feeGone, reason: "fee_waived" }, out);
    // Taken for a visit that was cancelled while the bank was slow to answer. The fee, if there is one, is charged on its own.
    const row = mark && mark.what === "capture" ? await readSubject(tx, updated) : null;
    if (row && CALLED_OFF.includes(row.status)) return planUndo(ctx, tx, updated, { message: SAY.noVisit }, out);
    await receipt(ctx, tx, updated, state.capturedCents, mark && mark.what === "capture_fee" ? mark.kind : "hold");
    return updated;
  }

  /* A hold that is gone: we let it go, it was let go on the gateway's own site, or the bank ended it. */
  async function becomeReleased(ctx, tx, payment, out) {
    const mark = readMark(payment);
    const updated = await tx.update("payments", payment.id, {
      status: "canceled", lapses_at: null, failure_code: mark ? payment.failure_code : "lapsed"
    }, { status: "authorized" });
    if (!updated) return payment;
    out.changed = true;
    out.released = true;
    if (!mark) await tellShop(ctx, tx, "hold_lapsed", payment, payment.id, payment.amount_cents);
    return updated;
  }

  /* A pay link is good for days, its intent only for one amount. When the tip
     changes the old intent is cancelled and the link gets a new one. */
  function outlivesIntent(payment, info) {
    return isLink(payment) && payment.status === "open" && payment.tries < MAX_DECLINES && !info.close;
  }

  /* Bring one payment in line with the gateway's state. Runs inside a
     transaction, on a row read after the lock was taken. A state may have been
     read before someone else moved the row on, so nothing here goes backwards. */
  async function bringIn(ctx, tx, payment, state, info, out) {
    if (reachedGood(payment, state) && !payment.settled_at) payment = await becomeGood(ctx, tx, payment, state, info, out);
    else if (payment.status === "authorized" && state.status === "succeeded") payment = await becomeCaptured(ctx, tx, payment, state, out);
    else if (payment.status === "authorized" && state.status === "canceled") payment = await becomeReleased(ctx, tx, payment, out);
    else if (LIVE.includes(payment.status)) {
      if (state.status === "canceled" && outlivesIntent(payment, info)) payment = await tx.update("payments", payment.id, { intent_id: null, charge_id: null });
      else if (state.status === "failed" || state.status === "canceled") payment = await becomeBad(ctx, tx, payment, state, info, out);
      else if (state.status === "processing") {
        const patch = { status: "processing", failure_code: null, failure_message: null };
        if (state.intentId) patch.intent_id = state.intentId;
        payment = (await tx.update("payments", payment.id, patch, { status: LIVE })) || payment;
      } else payment = await noteTry(ctx, tx, payment, state, info, out);
    }
    if (payment.status === "succeeded") payment = await bringInRefunds(ctx, tx, payment, state);
    return bringInDispute(ctx, tx, payment, state);
  }

  /* One transaction: lock, read again, apply. info.also runs in the same
     transaction (the webhook writes its event id there). */
  async function applyState(ctx, paymentId, state, info) {
    return ctx.store.tx(async (tx) => {
      // Made in here, because the store may run this again after a collision.
      const out = { payment: null, changed: false, undone: null, refunds: [], holds: [], link: null };
      const seen = await tx.get("payments", paymentId);
      if (!seen) return out;
      await lockMoney(tx, seen);
      const payment = await tx.get("payments", paymentId);
      out.payment = await bringIn(ctx, tx, payment, state, info || {}, out);
      if (info && info.also) await info.also(tx);
      return out;
    });
  }

  /* What a hook asked to undo, done now. If this fails the sweep does it. */
  async function carryOut(ctx, out) {
    for (const id of out.refunds) await sendRefund(ctx, id);
    for (const id of out.holds) await finishHold(ctx, id);
  }

  /* A plan's first payment: which invoice it was and how long it lasts, for the hook. */
  async function planInfo(ctx, payment, state) {
    if (payment.kind !== "plan" || payment.settled_at || state.status !== "succeeded") return null;
    const purchase = await readSubject(ctx.store, payment);
    const subscriptionId = purchase && purchase.detail && purchase.detail.subscriptionId;
    if (!subscriptionId) return null;
    const sub = await ctx.gateway.subscription(subscriptionId);
    const invoice = sub.invoices.find((row) => row.intentId === payment.intent_id) || null;
    return { subscriptionId, invoiceId: invoice ? invoice.id : null, periodEnd: sub.periodEnd, renewal: false };
  }

  /* A new card for a running plan. The provider is told first: if we stop
     here, the next settle tells it again, which changes nothing. */
  async function movePlanToCard(ctx, payment, state) {
    if (payment.kind !== "card_setup" || !payment.purchase_id || payment.settled_at || state.status !== "succeeded" || !state.card) return null;
    const membership = (await ctx.store.find("memberships", { purchase_id: payment.purchase_id }))[0];
    if (!membership || !membership.subscription_id || membership.status === "ended") return null;
    await ctx.gateway.changeSubscription(membership.subscription_id, { pm: state.card.pm });
    return membership.subscription_id;
  }

  async function settleWith(ctx, payment, state, info) {
    const moved = await movePlanToCard(ctx, payment, state);
    const plan = await planInfo(ctx, payment, state);
    const out = await applyState(ctx, payment.id, state, Object.assign({ plan, lastTry: payment.charge_id || null }, info));
    await carryOut(ctx, out);
    // A plan that was past due is charged for the open bill as soon as it has a new card. Bring that in now.
    if (moved) await syncPlan(ctx, moved).catch((err) => log(ctx, "movePlanToCard", err));
    // Looked at every time: the call that counted the last try may not have reached the gateway.
    if (out.payment && out.payment.status === "open" && out.payment.tries >= MAX_DECLINES) {
      const ended = await cancelIntent(ctx, payment.intent_id);
      if (ended) Object.assign(out, await applyState(ctx, payment.id, ended, {}));
    }
    out.payment = await ctx.store.get("payments", payment.id);
    return out;
  }

  /* Ask the gateway and apply the answer. Safe any number of times, from the
     page, the webhook and the sweep at once.
     Returns { payment, subject, message, undone, needsAction, changed }. message is
     a sentence for the customer when something is not as they hoped, or null. */
  async function settle(ctx, paymentId, info) {
    const payment = await ctx.store.get("payments", paymentId);
    if (!payment) return { payment: null, subject: null, message: null, undone: null, changed: false };
    let out = { payment, changed: false, undone: null };
    if (!payment.sample && payment.intent_id && GATEWAY_MODES.includes(payment.mode)) {
      const state = await ctx.gateway.get(payment.intent_id);
      out = await settleWith(ctx, payment, state, info || {});
      if (out.payment.status === "authorized" && readMark(out.payment)) out.payment = (await finishHold(ctx, payment.id)).payment;
      if (state.status === "needs_action" && LIVE.includes(out.payment.status)) out.waiting = true;
    } else if (info && info.also) {
      await ctx.store.tx(info.also);
    }
    const undone = out.undone || (out.payment.failure_code === "undo" ? out.payment.failure_message : null);
    return {
      payment: out.payment, subject: await readSubject(ctx.store, out.payment), undone, changed: out.changed,
      needsAction: !!out.waiting, message: undone || messageFor(out.payment, out.waiting)
    };
  }

  function messageFor(payment, waiting) {
    if (isGood(payment)) return null;
    if (waiting) return SAY.needs_action;
    if (payment.status === "processing") return payment.off_session ? SAY.checking : SAY.processing;
    if (payment.status === "open") return payment.failure_code ? SAY.declined : null;
    if (payment.tries >= MAX_DECLINES) return SAY.stopped;
    // Closed with a decline on it. "Use another card" was true while it was open, and is not any more.
    if (payment.status === "canceled" && payment.failure_message === SAY.declined) return isLink(payment) ? SAY.closed : SAY.ranOut;
    return payment.failure_message || SAY.closed;
  }

  /* ---------- refunds ---------- */

  const goodwillOf = (refundId) => "goodwill:" + refundId;
  const ELSEWHERE = "made_at_provider";

  const NOT_COVERED = "insufficient_funds";
  const BY_HAND = "by_hand:";

  const isByHand = (refund) => String(refund.refund_ref || "").startsWith(BY_HAND);

  async function byHandCents(tx, payment) {
    const rows = await tx.find("refunds", { payment_id: payment.id, status: "succeeded", refund_ref: { ne: null } });
    return rows.filter(isByHand).reduce((sum, row) => sum + row.amount_cents, 0);
  }

  /* ---- what is not owed again, refund by refund ----

     A refund can still fail, days later, and by then the visit may be over or the owner may have said something else.
     So each one keeps its own part, in the events table, which only grows:
       goodwill:<refund>              "goodwill" (all of it), "goodwill:<cents>", or "goodwill:<cents>:rule" when nobody said it
       owed_again:<refund>:<last>     that part is owed again since the refund <last>, which gave the rest of an order back */

  async function forgive(tx, payment, refund, forgiven) {
    let now = payment;
    if (forgiven.cents > 0) {
      now = await tx.bump("payments", payment.id, "goodwill_cents", forgiven.cents);
      await note(tx, goodwillOf(refund.id), "goodwill:" + forgiven.cents + (forgiven.byRule ? ":rule" : ""));
    }
    if (forgiven.all) await owedAfterAll(tx, payment, refund);
    return forgiven.all ? tx.get("payments", payment.id) : now;
  }

  const againKey = (refund, last) => "owed_again:" + refund.id + ":" + last.id;

  /* What one refund has in goodwill_cents right now. */
  async function forgivenIn(tx, payment, refund) {
    const said = await tx.get("events", goodwillOf(refund.id));
    if (!said) return 0;
    const cents = said.type.split(":")[1];
    const mine = cents === undefined ? refund.amount_cents : Number(cents);
    if (!payment.order_id) return mine;
    const others = (await refundsOfOrder(tx, payment)).filter((row) => row.status !== "failed" && row.id !== refund.id);
    const again = others.length ? await tx.find("events", { id: { in: others.map((row) => againKey(refund, row)) } }) : [];
    return again.length ? 0 : mine;
  }

  async function refundsOfOrder(tx, payment) {
    const rows = await forSubject(tx, payment);
    return tx.find("refunds", { payment_id: { in: rows.map((row) => row.id) } }, { order: "created_at" });
  }

  /* An order that was given back bit by bit until nothing was left is an order to be paid, all of it. Only what the
     owner said is not owed stays that way. */
  async function owedAfterAll(tx, payment, last) {
    for (const row of await refundsOfOrder(tx, payment)) {
      const said = row.status === "failed" || row.id === last.id ? null : await tx.get("events", goodwillOf(row.id));
      if (!said || !said.type.endsWith(":rule")) continue;
      const cents = await forgivenIn(tx, payment, row);
      if (!cents) continue;
      await tx.bump("payments", row.payment_id, "goodwill_cents", -cents, { min: 0 });
      await note(tx, againKey(row, last), "owed_again");
    }
  }

  /* The last bit did not arrive, so the order was given back in part after all. */
  async function partAgain(tx, payment, last) {
    const rows = (await refundsOfOrder(tx, payment)).filter((row) => row.status !== "failed" && row.id !== last.id);
    for (const row of rows) {
      if (!(await tx.get("events", againKey(row, last)))) continue;
      const cents = await forgivenIn(tx, payment, row);
      if (cents) await tx.bump("payments", row.payment_id, "goodwill_cents", cents);
    }
  }

  /* ---- where a refund stands, beside its status ----

       refund_waits:<refund>    the shop's balance at the gateway does not cover it yet
       refund_left:<refund>     it does now, and the refund is with the bank
       refund_end:<refund>      why it failed, in the gateway's word */

  async function noteWait(ctx, tx, payment, refund, theirs, isRead) {
    if (theirs.status === "pending" && theirs.waitsFor === "balance") {
      if (await tx.get("events", "refund_waits:" + refund.id)) return;
      await note(tx, "refund_waits:" + refund.id, "balance");
      // An owner who presses Refund reads it in the answer. Behind a cancellation, or from the sweep, nobody has.
      if (!isRead) await tellShop(ctx, tx, "refund_waiting", payment, refund.id, refund.amount_cents);
    } else if (theirs.waitsFor === null && (await tx.get("events", "refund_waits:" + refund.id))) await note(tx, "refund_left:" + refund.id, "left");
  }

  async function noteEnd(tx, refund, theirs) {
    if (theirs.failure) await note(tx, "refund_end:" + refund.id, String(theirs.failure).slice(0, 60));
  }

  function isOwner(ctx) {
    return !!byStaff(ctx) && ctx.auth.staff.role === "owner";
  }

  /* What the pages and the notices say about refunds. Map of refund id -> { byHand, waiting, cameBack, why }.
     waiting: until the shop's balance covers it. cameBack: the gateway had it, and the money is with the shop again.
     why: the gateway's word for that, or null. */
  async function stories(store, refunds) {
    const out = new Map();
    const said = new Set();
    const why = new Map();
    const ids = refunds.map((row) => row.id);
    for (let at = 0; at < ids.length; at += 50) {
      const keys = ids.slice(at, at + 50).flatMap((id) => ["refund_waits:" + id, "refund_left:" + id, "refund_end:" + id]);
      for (const row of await store.find("events", { id: { in: keys } })) {
        said.add(row.id);
        if (row.id.startsWith("refund_end:")) why.set(row.id.slice("refund_end:".length), row.type);
      }
    }
    for (const row of refunds) {
      out.set(row.id, {
        byHand: isByHand(row),
        waiting: row.status === "pending" && said.has("refund_waits:" + row.id) && !said.has("refund_left:" + row.id),
        cameBack: row.status === "failed" && !!row.refund_ref,
        why: row.status === "failed" ? why.get(row.id) || null : null
      });
    }
    return out;
  }

  /* ---- what came back and is not with the customer yet ----

     The gateway had it, the bank sent it back, and the shop was told to give it back another way. It is dealt with when
     a person gives money back on the same payment afterwards, to the card or by hand:
       returned:<refund>        "returned:<cents>", how much of what had come back this refund deals with */

  async function returns(store, payments) {
    const out = new Map();
    const ids = payments.map((row) => row.id);
    for (let at = 0; at < ids.length; at += 100) {
      const rows = await store.find("refunds", { payment_id: { in: ids.slice(at, at + 100) } }, { order: "created_at" });
      const failed = rows.filter((row) => row.status === "failed" && row.refund_ref);
      if (!failed.length) continue;
      const known = new Set(failed.map((row) => row.payment_id));
      // One that was refused outright dealt with nothing. One that came back as well did, and is counted itself.
      const answers = rows.filter((row) => known.has(row.payment_id) && (row.status !== "failed" || row.refund_ref));
      const notes = new Map((await store.find("events", { id: { in: answers.map((row) => "returned:" + row.id) } })).map((row) => [row.id, Number(row.type.split(":")[1]) || 0]));
      for (const id of known) {
        let dealt = answers.filter((row) => row.payment_id === id).reduce((sum, row) => sum + (notes.get("returned:" + row.id) || 0), 0);
        const open = [];
        for (const refund of failed.filter((row) => row.payment_id === id).sort((a, b) => a.updated_at - b.updated_at)) {
          const cents = Math.max(0, refund.amount_cents - dealt);
          dealt = Math.max(0, dealt - refund.amount_cents);
          if (cents) open.push({ refund, cents });
        }
        if (open.length) out.set(id, { cents: open.reduce((sum, one) => sum + one.cents, 0), refunds: open });
      }
    }
    return out;
  }

  async function openReturned(tx, payment) {
    const found = (await returns(tx, [payment])).get(payment.id);
    return found ? found.cents : 0;
  }

  async function coverReturned(tx, refund, open) {
    if (open > 0) await note(tx, "returned:" + refund.id, "returned:" + Math.min(open, refund.amount_cents));
  }

  /* What may go back without a person asking for exactly that. Not what the bank sent back: it may be with the
     customer in cash by now, and nothing here knows. And nothing of a payment the customer disputed: the bank may give
     them that money, and then they would have it twice. */
  async function freeToRefund(tx, payment) {
    if (payment.disputed) return 0;
    return Math.max(0, leftOf(payment) - (await openReturned(tx, payment)));
  }

  /* Write the refund down and take the amount off what is left, in one step.
     Two refunds at once can not both have the last of it. options, all of them optional:
     stillOwed   what the owner says about the bill: true or false. See notOwed.
     asked       a person asked for this one, so it deals with what the bank sent back.
     byHand      the shop gave it back itself. It is written down, and nothing is sent. */
  async function planRefund(ctx, tx, payment, cents, reason, options) {
    const { stillOwed, asked = false, byHand = false } = options || {};
    if (cents > leftOf(payment)) Ops.stop("not_allowed", "Only " + show(ctx, leftOf(payment)) + " of this payment is left to refund.", "amountCents");
    const open = asked ? await openReturned(tx, payment) : 0;
    const forgiven = await notOwed(tx, payment, cents, stillOwed);
    let bumped = await tx.bump("payments", payment.id, "refunded_cents", cents);
    if (!bumped || bumped.refunded_cents > bumped.captured_cents) Ops.stop("conflict", "This payment was refunded a moment ago. Look again before refunding more.");
    const atGateway = !byHand && GATEWAY_MODES.includes(payment.mode) && !payment.sample;
    const id = ctx.id("rf");
    const refund = await tx.insert("refunds", Object.assign({
      id, payment_id: payment.id, amount_cents: cents, reason: reason || null, status: atGateway ? "pending" : "succeeded", by_staff: byStaff(ctx)
    }, byHand ? { refund_ref: BY_HAND + id } : null));
    bumped = await forgive(tx, bumped, refund, forgiven);
    await coverReturned(tx, refund, open);
    if (!atGateway) await finishOwnRefund(ctx, tx, bumped, refund);
    return refund;
  }

  /* Money that never was at the gateway: cash, the shop's reader, a gift card, a sample. */
  async function finishOwnRefund(ctx, tx, payment, refund) {
    if (payment.mode === "gift" || payment.mode === "credit") await giveValueBack(ctx, tx, payment, refund.amount_cents);
    await afterRefund(ctx, tx, payment, refund);
  }

  async function giveValueBack(ctx, tx, payment, cents) {
    if (payment.sample || !Ops.value.giveBack) return;
    const subject = subjectOf(payment);
    if (!subject) return;
    const credit = payment.mode === "credit";
    await Ops.value.giveBack(ctx, tx, { [subject.key]: payment[subject.key], payment_id: payment.id, giftCents: credit ? 0 : cents, credit });
  }

  /* waiting goes along with the message: the money is on its way, and it takes longer than a bank takes. What was
     handed over by hand is with the customer already, and that message would promise it from their bank. */
  async function afterRefund(ctx, tx, payment, refund) {
    const waiting = refund.status === "pending" && !!(await tx.get("events", "refund_waits:" + refund.id));
    const data = Object.assign({ cents: refund.amount_cents, refund_id: refund.id, reason: "refund" }, waiting ? { waiting } : null);
    if (!isByHand(refund)) await tell(ctx, tx, "refund", payment, refund.id, data);
    const subject = subjectOf(payment);
    const row = await readSubject(tx, payment);
    if (subject && row) await runHooks(ctx, tx, "refunded", subject.name, [payment, row, refund]);
  }

  /* Send a refund that is written down. Safe to send again: the row's id is the key. */
  async function sendRefund(ctx, refundId, asked) {
    const refund = await ctx.store.get("refunds", refundId);
    if (!refund || refund.status !== "pending" || refund.refund_ref) return refund;
    const payment = await ctx.store.get("payments", refund.payment_id);
    let answer;
    try {
      // Not the first try. The gateway forgets our keys after a day, and until then it repeats its first answer,
      // whatever the bank did since. So look first whether this one is there.
      const state = ctx.now() - refund.created_at >= IN_FLIGHT ? await ctx.gateway.get(payment.intent_id) : null;
      if (state && (state.refunds || []).some((one) => one.refundId === refund.id)) {
        await applyState(ctx, payment.id, state, {});
        return ctx.store.get("refunds", refund.id);
      }
      const isOld = state && !state.refunds && ctx.now() - refund.created_at > KEY_LIFE;
      if (isOld && state.refundedCents >= payment.refunded_cents - (await byHandCents(ctx.store, payment))) answer = { refundRef: "seen:" + refund.id, status: "succeeded" };
      else answer = await ctx.gateway.refund({ id: refund.id, intentId: payment.intent_id, amountCents: refund.amount_cents, reason: refund.reason });
    } catch (err) {
      log(ctx, "sendRefund", err);
      return wasRefused(err) ? undoRefund(ctx, refund, payment) : refund;
    }
    if (answer.status === "failed" || answer.status === "canceled") return undoRefund(ctx, refund, payment, answer);
    return ctx.store.tx(async (tx) => {
      await lockMoney(tx, payment);
      const status = answer.status === "succeeded" ? "succeeded" : "pending";
      const updated = await tx.update("refunds", refund.id, { status, refund_ref: answer.refundRef }, { status: "pending", refund_ref: null });
      if (!updated) return tx.get("refunds", refund.id);
      if (status === "pending") await noteWait(ctx, tx, payment, updated, { status, waitsFor: answer.waitsFor }, asked && isOwner(ctx));
      await afterRefund(ctx, tx, await tx.get("payments", payment.id), updated);
      return updated;
    });
  }

  /* The gateway said no. The amount goes back to what is left, and then we
     look why: most often it was refunded on the gateway's own site. */
  async function undoRefund(ctx, refund, payment, answer) {
    const ref = answer && answer.refundRef;
    const failed = await ctx.store.tx(async (tx) => {
      await lockMoney(tx, payment);
      const updated = await tx.update("refunds", refund.id, { status: "failed", refund_ref: ref || null }, { status: "pending", refund_ref: null });
      if (!updated) return tx.get("refunds", refund.id);
      await takeOff(tx, payment, refund);
      if (answer) await noteEnd(tx, refund, answer);
      // Never "give it back another way" while the bank may do the same.
      const isDisputed = (await tx.get("payments", payment.id)).disputed;
      await tellShop(ctx, tx, isDisputed ? "refund_disputed" : "refund_failed", payment, refund.id, refund.amount_cents);
      return updated;
    });
    await settle(ctx, payment.id).catch((err) => log(ctx, "undoRefund", err));
    return failed;
  }

  /* Give money back. Returns { refund, payment, message, story }. refund.status is "succeeded", "pending" (on its
     way) or "failed" (the gateway said no). message: a sentence when there is more to say than that. story: see stories.
     options.stillOwed: what the owner says about the bill, true or false; left out, the rule decides (see notOwed).
     options.byHand: the shop gave this back itself, so it is only written down.
     options.asked: a person asked for exactly this and has looked. Only then does money the bank sent back go to the
     card once more. stillOwed and byHand say so too. Everybody else (an order or a purchase cancelled again) gives
     back what is left beside that. */
  async function refund(ctx, paymentId, amountCents, reason, options) {
    if (!isWhole(amountCents) || amountCents <= 0) Ops.stop("bad_request", "Say how much to refund, in whole cents.", "amountCents");
    const { stillOwed, byHand = false } = options || {};
    const asked = byHand === true || typeof stillOwed === "boolean" || (options || {}).asked === true;
    const planned = await ctx.store.tx(async (tx) => {
      const seen = await tx.get("payments", paymentId);
      if (!seen) Ops.stop("not_found", "There is no payment with that number.");
      await lockMoney(tx, seen);
      const payment = await tx.get("payments", paymentId);
      if (payment.status !== "succeeded" || payment.mode === "setup") Ops.stop("not_allowed", "Only a payment that went through can be refunded.");
      if (payment.disputed) Ops.stop("not_allowed", "The customer asked their bank to take this payment back. The bank decides, so a refund here could pay it twice.");
      if (byHand && ["gift", "credit"].includes(payment.mode)) Ops.stop("not_allowed", SAY.notByHand, "byHand");
      const free = asked ? null : await freeToRefund(tx, payment);
      if (free === 0 && leftOf(payment) > 0) Ops.stop("not_allowed", "The bank sent this refund back. The shop gives the money back another way.");
      const cents = free === null || amountCents > leftOf(payment) ? amountCents : Math.min(amountCents, free);
      return planRefund(ctx, tx, payment, cents, reason, { stillOwed, asked, byHand });
    });
    const done = await sendRefund(ctx, planned.id, asked);
    const story = (await stories(ctx.store, [done])).get(done.id);
    return { refund: done, payment: await ctx.store.get("payments", paymentId), message: refundMessage(ctx, done, story), story };
  }

  /* Only the shop reads about its balance: an order or a code that a customer cancels passes this on to them. */
  function refundMessage(ctx, refund, story) {
    if (refund.status === "failed") return byStaff(ctx) && story.why === NOT_COVERED ? SAY.notCovered : "The payment service did not accept this refund. Nothing was sent back.";
    if (story.waiting && byStaff(ctx)) return SAY.waitsForBalance;
    if (refund.refund_ref || refund.status === "succeeded") return null;
    return "The payment service is slow to answer. This refund is saved and will be sent by itself.";
  }

  function show(ctx, cents) {
    const engine = root.CoreEngine;
    return engine && engine.money ? engine.money(cents, ctx.config) : "$" + (cents / 100).toFixed(2);
  }

  /* ---------- holds ---------- */

  function readMark(payment) {
    if (!payment.failure_code) return null;
    const [what, cents, kind] = payment.failure_code.split(":");
    if (!["release", "undo", "capture", "capture_fee"].includes(what)) return null;
    return { what, cents: Number(cents) || 0, kind: kind || null };
  }

  /* Do what the mark on a hold says. The page, the webhook and the sweep may
     all get here: the gateway answers the second capture or release with the first. */
  async function finishHold(ctx, paymentId) {
    const payment = await ctx.store.get("payments", paymentId);
    const mark = payment && readMark(payment);
    if (!mark) return { payment, state: null };
    let state = null;
    if (payment.status === "authorized") {
      state = await moveHold(ctx, payment, mark);
      if (!state) return { payment, state: { status: "processing" }, message: SAY.checking };
      const out = await applyState(ctx, payment.id, state, {});
      for (const id of out.refunds) await sendRefund(ctx, id);
      if (state.status === "authorized") await dropMark(ctx, payment);
    }
    const now = await ctx.store.get("payments", paymentId);
    // Only while the mark is still there: someone else may have charged the card meanwhile, or let the fee go.
    if (mark.what === "capture_fee" && now.status === "canceled" && now.failure_code === payment.failure_code) return Object.assign({ state }, await feeFromCard(ctx, now, mark));
    return { payment: now, state };
  }

  /* Returns the hold's state after the call, or null when we do not know yet. */
  async function moveHold(ctx, payment, mark) {
    if (payment.sample) return sampleHold(payment, mark);
    try {
      if (mark.what === "release" || mark.what === "undo") return await ctx.gateway.cancel(payment.intent_id);
      return await ctx.gateway.capture(payment.intent_id, mark.cents);
    } catch (err) {
      log(ctx, "moveHold", err);
      if (!wasRefused(err)) return null;
    }
    // Refused: it was captured, released or ended somewhere else. See what it is now.
    try {
      return await ctx.gateway.get(payment.intent_id);
    } catch (err) {
      log(ctx, "moveHold", err);
      return null;
    }
  }

  function sampleHold(payment, mark) {
    if (mark.what === "release" || mark.what === "undo") return { status: "canceled" };
    return { status: "succeeded", capturedCents: mark.cents };
  }

  /* The gateway refused and the hold still stands. Trying for ever helps no one: tell the shop. */
  async function dropMark(ctx, payment) {
    await ctx.store.tx(async (tx) => {
      await lockMoney(tx, payment);
      const updated = await tx.update("payments", payment.id, { failure_code: null }, { status: "authorized", failure_code: payment.failure_code });
      if (updated) await tellShop(ctx, tx, "hold_stuck", payment, payment.id, payment.amount_cents);
    });
  }

  /* The fee was to come from the hold, and the hold is gone. The card named by
     the booking still owes it. The mark is cleared in the same transaction, so
     this happens once. */
  async function feeFromCard(ctx, hold, mark) {
    const charge = await ctx.store.tx(async (tx) => {
      await lockMoney(tx, hold);
      const cleared = await tx.update("payments", hold.id, { failure_code: "lapsed" }, { status: "canceled", failure_code: hold.failure_code });
      const booking = await readSubject(tx, hold);
      if (!cleared || !booking || mark.cents < MIN_CHARGE) return null;
      return insertCharge(ctx, tx, booking, { kind: mark.kind, amountCents: mark.cents, tipCents: 0, booking_id: booking.id, cardId: booking.card_id });
    });
    const payment = await ctx.store.get("payments", hold.id);
    if (!charge) return { payment };
    const done = await finishCharge(ctx, charge.id);
    return { payment, instead: done.payment, link: done.link || null };
  }

  async function holdToMove(ctx, tx, paymentId) {
    const seen = await tx.get("payments", paymentId);
    if (!seen) Ops.stop("not_found", "There is no payment with that number.");
    await lockMoney(tx, seen);
    return tx.get("payments", paymentId);
  }

  /* Take some or all of a hold; the bank lets the rest go. Safe to send again
     with the same amount. Returns { payment, state, message }. */
  async function capture(ctx, paymentId, amountCents, extra) {
    const tipCents = (extra && extra.tipCents) || 0;
    checkAmounts(amountCents, tipCents);
    if (amountCents < MIN_CHARGE) Ops.stop("bad_request", SAY.under, "amountCents");
    const seen = await ctx.store.get("payments", paymentId);
    if (seen && seen.status === "authorized" && !seen.failure_code && amountCents <= seen.amount_cents) {
      const row = await readSubject(ctx.store, seen);
      await closeOpenLinks(ctx, row, seen, () => checkCap(ctx, ctx.store, row, seen, { kind: "balance", amountCents, tipCents }));
    }
    const planned = await ctx.store.tx(async (tx) => {
      const payment = await holdToMove(ctx, tx, paymentId);
      if (payment.status === "succeeded" && payment.captured_cents === amountCents && payment.mode === "hold") return payment;
      if (payment.status !== "authorized") Ops.stop("not_allowed", SAY.holdGone);
      const code = "capture:" + amountCents;
      if (payment.failure_code && payment.failure_code !== code) Ops.stop("conflict", "This hold is already being used. Look again in a minute.");
      if (amountCents > payment.amount_cents) Ops.stop("not_allowed", SAY.overHold, "amountCents");
      stopIfLinkOpen(await checkCap(ctx, tx, await readSubject(tx, payment), payment, { kind: "balance", amountCents, tipCents }));
      return tx.update("payments", payment.id, { failure_code: code, tip_cents: tipCents }, { status: "authorized" });
    });
    const done = planned.status === "succeeded" ? { payment: planned, state: null } : await finishHold(ctx, paymentId);
    const message = done.message || (done.payment.status === "canceled" ? SAY.holdGone : null);
    return { payment: done.payment, state: done.state || { status: done.payment.status }, message };
  }

  /* Let a hold go. Safe to send again. Returns { payment, state, message }. */
  async function release(ctx, paymentId) {
    const planned = await ctx.store.tx(async (tx) => {
      const payment = await holdToMove(ctx, tx, paymentId);
      if (payment.status === "canceled" && payment.mode === "hold") return payment;
      if (payment.status !== "authorized") Ops.stop("not_allowed", "There is no hold to release.");
      if (payment.failure_code && payment.failure_code !== "release") Ops.stop("conflict", "This hold is already being used. Look again in a minute.");
      return tx.update("payments", payment.id, { failure_code: "release" }, { status: "authorized" });
    });
    const done = planned.status === "canceled" ? { payment: planned, state: null } : await finishHold(ctx, paymentId);
    return { payment: done.payment, state: done.state || { status: done.payment.status }, message: done.message || null };
  }

  /* ---------- what staff may charge ---------- */

  function dueCents(row, payments) {
    return Math.max(0, root.CoreEngine.due(row, payments).dueCents);
  }

  /* Charges that are on their way count as paid here, so two people pressing
     the button together do not charge twice. */
  function onTheirWay(payments) {
    return payments
      .filter((row) => (row.status === "processing" && row.off_session && row.mode === "saved") || (row.status === "authorized" && /^capture/.test(row.failure_code || "")))
      .reduce((sum, row) => sum + (row.status === "authorized" ? readMark(row).cents : row.amount_cents) - row.tip_cents, 0);
  }

  function tipCap(ctx, row) {
    const percents = ((ctx.config.tips || {}).percents || []).filter((value) => value > 0);
    if (!percents.length) return 0;
    const quote = quoteOf(row);
    const extras = (row.extras || []).reduce((sum, extra) => sum + (extra.cents || 0) * (extra.qty || 1), 0);
    const base = Math.max(0, (quote.subtotalCents || 0) - (quote.discountCents || 0) + extras);
    return Math.round((base * Math.max(...percents)) / 100);
  }

  /* Tips the shop put on the card itself. Ten small ones are as much as one large one. */
  function tipsWithoutThem(payments) {
    return payments.filter((row) => (row.off_session || row.mode === "hold") && ["succeeded", "processing"].includes(row.status)).reduce((sum, row) => sum + row.tip_cents, 0);
  }

  function idsFor(row) {
    const subject = SUBJECTS.find((one) => row.id.startsWith(root.CoreTables.tables[one.table].prefix + "_"));
    return { [subject.key]: row.id };
  }

  /* The caps of API.md section 9, "What staff may charge". `self` is a payment
     to leave out of the sums (a hold that is being captured). */
  async function checkCap(ctx, tx, row, self, want) {
    if (!row) Ops.stop("not_found", "There is no booking or order for this payment.");
    const policy = policyOf(row);
    const quote = quoteOf(row);
    if (want.kind === "hold") {
      if (want.amountCents > (quote.holdCents || policy.holdCents || 0)) Ops.stop("not_allowed", SAY.overHold, "amountCents");
      return;
    }
    if (FEE_KINDS.includes(want.kind)) {
      const fee = want.kind === "fee_no_show" ? policy.noShowFeeCents : policy.lateFeeCents;
      if (want.amountCents > (fee || 0)) Ops.stop("not_allowed", SAY.overFee, "amountCents");
      return;
    }
    if (want.tipCents > 0) {
      const before = (await forSubject(tx, idsFor(row))).filter((one) => !self || one.id !== self.id);
      if (want.tipCents > tipCap(ctx, row) - tipsWithoutThem(before)) Ops.stop("not_allowed", SAY.overTip, "tipCents");
    }
    if (["deposit", "prepay"].includes(want.kind) && row.status === "pending") {
      if (want.amountCents > (quote.dueNowCents || 0)) Ops.stop("not_allowed", SAY.overDue, "amountCents");
      return;
    }
    const payments = await forSubject(tx, idsFor(row));
    const free = dueCents(row, payments) - onTheirWay(payments.filter((payment) => !self || payment.id !== self.id));
    if (want.amountCents - want.tipCents > Math.max(0, free)) Ops.stop("not_allowed", SAY.overDue, "amountCents");
    return payments;
  }

  /* ---------- a saved card, the customer not present ---------- */

  /* A guest's card may be a stranger's. It serves the booking or the order whose own
     payment step it was saved in, and nothing else. */
  async function serves(store, card, ids) {
    if (!card.guest) return true;
    const subject = subjectOf(ids);
    if (!subject) return false;
    const steps = await store.find("payments", { [subject.key]: ids[subject.key], card_id: card.id, off_session: false, settled_at: { ne: null } }, { limit: 1 });
    return steps.length > 0;
  }

  /* The card named by the booking, or one that the signed-in client chose. Nothing else, ever. */
  async function cardFor(ctx, tx, row, args) {
    const own = row.card_id || null;
    const wanted = args.card_id || own;
    if (!wanted) return null;
    const card = await tx.get("cards", wanted);
    // One that may not be used here is the same as none: the customer gets a pay link.
    if (wanted === own) return card && (await serves(tx, card, args)) ? card.id : null;
    const client = ctx.auth && ctx.auth.kind === "client" ? ctx.auth.client : null;
    const chosen = card && !card.guest && client && card.client_id === client.id && row.client_id === client.id;
    const usedHere = card && args.order_id && (await serves(tx, card, args)) && (await tx.find("payments", { order_id: args.order_id, card_id: card.id }, { limit: 1 })).length > 0;
    if (!chosen && !usedHere) Ops.stop("not_allowed", SAY.wrongCard, "cardId");
    return card.id;
  }

  /* A link the customer has open right now is a second way to pay the same
     bill. It is closed before the shop takes the money itself, once we know
     that the shop may. If it was paid a moment ago, that is found here too. */
  async function closeOpenLinks(ctx, row, ids, mayGoAhead) {
    const links = openLinks(await forSubject(ctx.store, ids));
    if (!links.length) return;
    await mayGoAhead();
    for (const payment of links) await closePayment(ctx, payment, { quiet: true });
  }

  /* Links for the bill itself with a payment step that someone may have on the screen. A fee is a bill of its own. */
  function openLinks(payments) {
    return payments.filter((row) => row.status === "open" && isLink(row) && !isFee(row) && row.kind !== "tip" && row.intent_id);
  }

  function stopIfLinkOpen(payments) {
    if (openLinks(payments).length) Ops.stop("conflict", "The customer has the pay link open right now. Try again in a minute.");
  }

  /* The row of a charge that is about to be sent. No intent yet: the sweep
     finds it by that, and sends it again under the same id. */
  function insertCharge(ctx, tx, row, want) {
    return insertPayment(ctx, tx, {
      kind: want.kind, mode: want.kind === "hold" || want.hold ? "hold" : "saved", status: "processing", off_session: true,
      amount_cents: want.amountCents, tip_cents: want.tipCents || 0, card_id: want.cardId || null,
      booking_id: want.booking_id || null, order_id: want.order_id || null
    }, row);
  }

  async function planCharge(ctx, tx, args) {
    const subject = subjectOf(args);
    if (!subject || subject.name === "purchase") throw new Error("pay.charge: needs booking_id or order_id");
    await lockMoney(tx, args);
    const row = await tx.get(subject.table, args[subject.key]);
    if (!row) Ops.stop("not_found", "There is no " + subject.name + " with that number.");
    const want = {
      kind: args.kind, amountCents: args.amountCents, tipCents: args.tipCents || 0, hold: args.hold === true,
      booking_id: args.booking_id || null, order_id: args.order_id || null
    };
    if (want.kind === "tip" && !want.tipCents) want.tipCents = want.amountCents;
    checkAmounts(want.amountCents, want.tipCents);
    if (want.amountCents < MIN_CHARGE) Ops.stop("bad_request", SAY.under, "amountCents");
    stopIfLinkOpen((await checkCap(ctx, tx, row, null, want)) || []);
    if (FEE_KINDS.includes(want.kind)) {
      const first = await tx.update("bookings", row.id, { fee_done: true }, { fee_done: false });
      if (!first) Ops.stop("not_allowed", "The fee for this booking was already settled.");
    }
    if (want.kind === "hold") await checkNoHold(tx, row);
    want.cardId = await cardFor(ctx, tx, row, args);
    if (row.status === "pending" && want.cardId && !row.card_id && args.booking_id) await tx.update("bookings", row.id, { card_id: want.cardId });
    return insertCharge(ctx, tx, row, want);
  }

  /* One hold per booking at a time. */
  async function checkNoHold(tx, booking) {
    const rows = await tx.find("payments", { booking_id: booking.id, mode: "hold" });
    if (rows.some((row) => row.status === "authorized" || row.status === "processing")) Ops.stop("conflict", "There is already a hold for this booking.");
  }

  /* Charge a saved card. Over a cap, or on a card that is not the booking's, it
     stops with not_allowed and nothing is sent. A card that fails is an answer,
     not an error: { payment, state, link, message } with payment.status "failed". */
  async function charge(ctx, args) {
    if (!FEE_KINDS.includes(args.kind) && args.kind !== "hold") {
      const row = await readSubject(ctx.store, args);
      const want = { kind: args.kind, amountCents: args.amountCents, tipCents: args.tipCents || 0 };
      await closeOpenLinks(ctx, row, args, () => checkCap(ctx, ctx.store, row, null, want));
    }
    const planned = await ctx.store.tx((tx) => planCharge(ctx, tx, args));
    return finishCharge(ctx, planned.id);
  }

  function noCardState() {
    return { status: "failed", failure: { code: "no_card", message: SAY.noCard } };
  }

  /* The charge at the gateway. Null: we do not know yet, and must not guess. */
  async function askForMoney(ctx, payment) {
    if (payment.sample) {
      const done = payment.mode === "hold" ? "authorized" : "succeeded";
      return { status: done, capturedCents: done === "succeeded" ? payment.amount_cents : 0 };
    }
    const card = payment.card_id ? await ctx.store.get("cards", payment.card_id) : null;
    const client = card ? await ctx.store.get("clients", card.client_id) : null;
    // Asked again here, because the fees and the sweep name the booking's card without choosing one.
    if (!card || !client || !client.customer_id || !(await serves(ctx.store, card, payment))) return noCardState();
    const row = await readSubject(ctx.store, payment);
    try {
      return await ctx.gateway.charge({
        id: payment.id, amountCents: payment.amount_cents, currency: payment.currency, customerId: client.customer_id, pm: card.pm,
        hold: payment.mode === "hold", description: describe(ctx, payment, row), meta: metaOf(ctx, payment)
      });
    } catch (err) {
      log(ctx, "charge", err);
      return wasRefused(err) ? { status: "failed", failure: { code: "refused", message: SAY.declined } } : null;
    }
  }

  /* Send a charge that is written down, and apply the answer. */
  async function finishCharge(ctx, paymentId) {
    const payment = await ctx.store.get("payments", paymentId);
    if (payment.status !== "processing" || payment.intent_id) return { payment, state: { status: payment.status }, link: null, message: messageFor(payment) };
    const state = await askForMoney(ctx, payment);
    if (!state) return { payment, state: { status: "processing" }, link: null, message: SAY.checking };
    const out = await applyState(ctx, paymentId, state, {});
    await carryOut(ctx, out);
    const now = await ctx.store.get("payments", paymentId);
    // The webhook may have brought the same answer a moment earlier. Then the link was made there.
    const made = out.link || (out.changed ? null : await linkInstead(ctx, now));
    return { payment: now, state, link: made, message: out.undone || chargeMessage(now, made) };
  }

  /* The pay link that was made because this charge failed. */
  async function linkInstead(ctx, payment) {
    const subject = subjectOf(payment);
    if (!subject || payment.status !== "failed") return null;
    const rows = await ctx.store.find("payments", {
      [subject.key]: payment[subject.key], kind: payment.kind, mode: "pay", status: "open", amount_cents: payment.amount_cents, tip_cents: payment.tip_cents
    });
    const row = rows.filter(isLink).sort(newest)[0];
    return row ? { payment: row, token: (await Ops.token(ctx, "pay", row)).token } : null;
  }

  function chargeMessage(payment, link) {
    if (isGood(payment)) return null;
    if (payment.status === "processing") return SAY.checking;
    const why = payment.failure_code === "authentication_required" ? "The bank wants the customer to approve this payment."
      : payment.failure_code === "no_card" ? SAY.noCard : "The card was declined.";
    return why + " Nothing was charged." + (link ? " We sent the customer a link to pay." : "");
  }

  /* What a balance that is charged by itself looks like: the booking still says when it was due. */
  function isAutoBalance(ctx, payment, booking) {
    return payment.kind === "balance" && booking && booking.balance_at && booking.balance_at <= ctx.now() && !payment.by_staff;
  }

  /* A saved card did not go through. Tell the customer what to do next, in the same transaction. */
  async function afterBadCharge(ctx, tx, payment, row) {
    if (!row) return null;
    // Still on the page: the page says it, and offers the payment step instead.
    if (row.status === "pending") return null;
    // It was for a visit or an order that is off. A fee is still owed.
    if (!isFee(payment) && CALLED_OFF.includes(row.status)) return null;
    const data = { cents: payment.amount_cents, reason: payment.failure_code };
    const automatic = payment.kind === "hold" ? "hold_failed" : isAutoBalance(ctx, payment, row) ? "balance_failed" : null;
    if (automatic) {
      // Once per card, not once per try. These carry the manage link, where the card can be changed.
      const once = row.id + ":" + (payment.card_id || "none");
      await tell(ctx, tx, automatic, payment, once, data);
      await tellShop(ctx, tx, automatic, payment, once, payment.amount_cents);
      return null;
    }
    const made = await link(ctx, tx, {
      kind: payment.kind, amountCents: payment.amount_cents, tipCents: payment.tip_cents, booking_id: payment.booking_id, order_id: payment.order_id
    });
    await tell(ctx, tx, "payment_link", made.payment, made.payment.id, { cents: payment.amount_cents, reason: payment.kind });
    return made;
  }

  /* ---------- money that is not taken by the gateway ---------- */

  /* Cash, the shop's own reader, a gift card or a credit. Call inside the caller's transaction. */
  async function record(ctx, tx, args) {
    if (!["cash", "reader", "gift", "credit"].includes(args.mode)) throw new Error("pay.record: mode must be cash, reader, gift or credit");
    const tipCents = args.tipCents || 0;
    checkAmounts(args.amountCents, tipCents);
    const subject = subjectOf(args);
    const row = await readSubject(tx, args);
    const payment = await insertPayment(ctx, tx, {
      kind: args.kind, mode: args.mode, status: "succeeded", amount_cents: args.amountCents, tip_cents: tipCents, captured_cents: args.amountCents,
      client_id: args.client ? args.client.id : null, voucher_id: args.voucher_id || null, settled_at: ctx.now(),
      booking_id: args.booking_id || null, order_id: args.order_id || null, purchase_id: args.purchase_id || null
    }, row);
    if (row) await outdateLinks(ctx, tx, payment);
    const paidByHand = args.mode === "cash" || args.mode === "reader";
    if (paidByHand && subject && subject.name === "booking" && !CARD_KINDS.includes(args.kind)) await receipt(ctx, tx, payment, payment.captured_cents, payment.kind);
    return payment;
  }

  /* Money came in another way, so a link for more than what is left asks too
     much. It ends now: pay.link.start refuses it, and the sweep closes its
     payment step. This runs in a transaction, where the gateway is not called. */
  async function outdateLinks(ctx, tx, paid) {
    const row = await readSubject(tx, paid);
    if (!row || isFee(paid) || paid.mode === "setup") return;
    const payments = await forSubject(tx, paid);
    const free = paid.purchase_id ? 0 : dueCents(row, payments);
    for (const one of payments) {
      if (one.status !== "open" || !isLink(one) || isFee(one) || one.kind === "tip" || one.due_at <= ctx.now()) continue;
      if (one.amount_cents - one.tip_cents > free) await tx.update("payments", one.id, { due_at: ctx.now() });
    }
  }

  function forSubject(store, ids) {
    const subject = subjectOf(ids);
    if (!subject) return Promise.resolve([]);
    return store.find("payments", { [subject.key]: ids[subject.key] }, { order: "created_at" });
  }

  /* ---------- pay links ---------- */

  function linkSubject(args) {
    const subject = subjectOf(args);
    if (!subject) throw new Error("pay.link: needs booking_id, order_id or purchase_id");
    return subject;
  }

  /* A link the customer can pay on their own. Call inside the caller's
     transaction. It does not send anything: the caller shows it or queues
     "payment_link". Asked again for the same amount, it is the same link; for
     another amount, the older one is closed. */
  async function link(ctx, tx, args) {
    const subject = linkSubject(args);
    const tipCents = args.tipCents || 0;
    checkAmounts(args.amountCents, tipCents);
    if (args.amountCents < MIN_CHARGE) Ops.stop("bad_request", SAY.under, "amountCents");
    const same = await tx.find("payments", { [subject.key]: args[subject.key], kind: args.kind, mode: "pay", status: "open" });
    let old = null;
    for (const row of same.filter(isLink)) {
      if (row.amount_cents === args.amountCents && row.tip_cents === tipCents && row.due_at > ctx.now()) old = row;
      // Closed at the gateway by the sweep. Until then pay.link.start refuses it.
      else await tx.update("payments", row.id, { due_at: ctx.now() }, { status: "open" });
    }
    if (old) return { payment: old, token: (await Ops.token(ctx, "pay", old)).token };
    const payment = await start(ctx, tx, {
      kind: args.kind, mode: "pay", amountCents: args.amountCents, tipCents, client: args.client || null,
      booking_id: args.booking_id || null, order_id: args.order_id || null, purchase_id: args.purchase_id || null, dueAt: ctx.now() + LINK_LIFE
    });
    return { payment, token: (await Ops.token(ctx, "pay", payment)).token };
  }

  const LINK_LABELS = {
    balance: "What is left to pay", deposit: "Deposit", prepay: "Your visit", order: "Your order", tip: "Tip",
    pack: "Your pack", plan: "Your plan, first payment", code: "Prepaid codes", gift: "Gift card",
    fee_late_cancel: "Late cancellation fee", fee_no_show: "Missed visit fee"
  };

  function tipBase(row, payment) {
    const quote = quoteOf(row);
    const extras = ((row && row.extras) || []).reduce((sum, extra) => sum + (extra.cents || 0) * (extra.qty || 1), 0);
    const base = (quote.subtotalCents || 0) - (quote.discountCents || 0) + extras;
    return base > 0 ? base : payment.amount_cents - payment.tip_cents;
  }

  function mayTip(payment) {
    return isLink(payment) && ["balance", "prepay", "order"].includes(payment.kind);
  }

  function tipChoices(ctx, row, payment) {
    if (!mayTip(payment)) return [];
    const base = tipBase(row, payment);
    return ((ctx.config.tips || {}).percents || []).map((percent) => ({ percent, cents: Math.round((base * percent) / 100) }));
  }

  function linkSummary(payment, row) {
    const about = row && row.ref ? " (" + row.ref + ")" : row && row.number ? " (order " + row.number + ")" : "";
    const rows = [{ label: (LINK_LABELS[payment.kind] || "To pay") + about, cents: payment.amount_cents - (payment.kind === "tip" ? 0 : payment.tip_cents) }];
    if (payment.kind !== "tip" && payment.tip_cents > 0) rows.push({ label: "Tip", cents: payment.tip_cents });
    return rows;
  }

  /* The terms, when paying this link is agreeing to them. */
  function linkSentences(payment, row) {
    const offer = quoteOf(row).offer;
    return offer && CARD_KINDS.includes(payment.kind) ? (offer.policy || {}).sentences || null : null;
  }

  async function paymentByToken(ctx, token) {
    const payment = await Ops.byToken(ctx, ctx.store, "pay", token, { paid: true });
    if (!payment) Ops.stop("not_found", "This link does not work. Ask the shop for a new one.");
    return payment;
  }

  /* pay.link: what the customer sees when they open the link. */
  async function showLink(ctx, args) {
    const payment = await paymentByToken(ctx, args.token);
    const row = await readSubject(ctx.store, payment);
    const paid = isGood(payment);
    return Ops.ok({
      payment: Ops.view.payment(payment, "public", { config: ctx.config }),
      paid, tips: paid ? [] : tipChoices(ctx, row, payment), summary: linkSummary(payment, row),
      sentences: paid ? null : linkSentences(payment, row), message: paid ? SAY.paid : null
    });
  }

  function alreadyPaid(payment) {
    const waiting = payment && payment.status === "processing";
    return Ops.ok({ payment: null, paid: !waiting, message: waiting ? SAY.processing : SAY.paid });
  }

  /* The amount on a link was right when it was made. Look again before taking it. */
  async function linkStillOwed(ctx, payment, row) {
    if (payment.purchase_id && row && row.status !== "pending") return row.status === "paid" ? "paid" : "closed";
    if (!row || !["balance", "prepay", "order"].includes(payment.kind)) return "yes";
    const payments = (await forSubject(ctx.store, payment)).filter((one) => one.id !== payment.id);
    const free = dueCents(row, payments) - onTheirWay(payments);
    if (free <= 0) return "paid";
    return free >= payment.amount_cents - payment.tip_cents ? "yes" : "changed";
  }

  /* pay.link.start: the step where the customer pays, for the amount with the
     tip they chose. One link has one live intent at any time, so two windows
     can not pay it twice. */
  async function startLink(ctx, args) {
    let payment = await paymentByToken(ctx, args.token);
    const tipCents = args.tipCents || 0;
    if (payment.intent_id && LIVE.includes(payment.status)) payment = (await settle(ctx, payment.id)).payment;
    if (isGood(payment) || payment.status === "processing") return alreadyPaid(payment);
    const closed = () => Ops.stop("expired", "This link is closed. Ask the shop for a new one.");
    if (payment.status !== "open") closed();
    const row = await readSubject(ctx.store, payment);
    const wantsTip = tipCents !== payment.tip_cents && mayTip(payment);
    if (tipCents > 0 && !mayTip(payment) && payment.kind !== "tip") Ops.stop("not_allowed", "A tip can not be added here.", "tipCents");
    if (wantsTip && tipCents > tipBase(row, payment)) Ops.stop("bad_request", "That tip is more than the bill. Check the amount.", "tipCents");
    const owed = await linkStillOwed(ctx, payment, row);
    if (owed === "paid") return alreadyPaid(payment);
    if (owed === "changed") Ops.stop("conflict", "The amount has changed since this link was sent. Ask the shop for a new one.");
    if (owed === "closed" || (isLink(payment) && payment.due_at <= ctx.now())) closed();
    if (wantsTip) payment = await changeTip(ctx, payment, tipCents);
    if (!payment) return alreadyPaid(await ctx.store.get("payments", (await paymentByToken(ctx, args.token)).id));
    return Ops.ok({ payment: await openLink(ctx, payment, row), paid: false });
  }

  /* The old intent is cancelled before a new one can exist. Returns null when
     it turned out to be paid already. */
  async function changeTip(ctx, payment, tipCents) {
    if (payment.intent_id) {
      const ended = await cancelIntent(ctx, payment.intent_id);
      if (!ended) {
        const seen = (await settle(ctx, payment.id)).payment;
        if (isGood(seen) || seen.status === "processing") return null;
        Ops.stop("payment_failed", SAY.unreachable);
      }
    }
    return ctx.store.tx(async (tx) => {
      await lockMoney(tx, payment);
      const changed = await tx.update("payments", payment.id, {
        intent_id: null, charge_id: null, amount_cents: payment.amount_cents - payment.tip_cents + tipCents, tip_cents: tipCents
      }, { status: "open", intent_id: [null, payment.intent_id] });
      if (!changed) Ops.stop("conflict", "This link was just opened in another window. Try again.");
      return changed;
    });
  }

  /* The gateway keeps one intent per id, for good. A link may need several, one
     after the other, so its ids carry the amount, and a number when the same
     amount comes back after its intent was cancelled. */
  async function openLink(ctx, payment, row) {
    let opened = null;
    await noteOwnStep(ctx, payment, row);
    try {
      for (let n = 0; n < 12 && !opened; n += 1) {
        const made = await openAtGateway(ctx, payment, row, payment.id + "." + payment.amount_cents + (n ? "." + n : ""));
        const state = made.intentId === payment.intent_id ? { status: "open" } : await ctx.gateway.get(made.intentId);
        if (state.status === "open" || state.status === "needs_action") opened = made;
      }
    } catch (err) {
      log(ctx, "openLink", err);
    }
    if (!opened) Ops.stop("payment_failed", SAY.unreachable);
    const old = payment.intent_id;
    if (old && old !== opened.intentId && !(await cancelIntent(ctx, old))) {
      await cancelIntent(ctx, opened.intentId);
      Ops.stop("conflict", "This link was just used. Open it again to see where it stands.");
    }
    const saved = await ctx.store.update("payments", payment.id, { intent_id: opened.intentId },
      { status: "open", amount_cents: payment.amount_cents, intent_id: [null, old, opened.intentId] });
    if (!saved) {
      await cancelIntent(ctx, opened.intentId);
      Ops.stop("conflict", "This link was just opened in another window. Try again.");
    }
    await noteSharedStep(ctx, saved);
    const handle = await handleOf(ctx, saved, null, opened.clientSecret);
    handle.summary = linkSummary(saved, row);
    handle.sentences = linkSentences(saved, row);
    return handle;
  }

  /* ---------- cancelling and no-shows ---------- */

  function feeKind(kind) {
    return String(kind || "").includes("no_show") || kind === "noShow" ? "fee_no_show" : "fee_late_cancel";
  }

  /* Carry out what engine.cancelOutcome or engine.noShowOutcome decided. All of
     it is written down in one transaction first (fee_done, the marks on the
     holds, the refunds, the charge). Then it is done, in this order: the hold,
     the refunds, the charge. Whatever a crash leaves undone is finished by
     calling this again or by the sweep.

     fee_done is set whatever the outcome is: a fee that was waived when it was
     decided does not come back later. */
  async function apply(ctx, booking, outcome, kind, options) {
    const by = (options && options.by) || null;
    await ctx.store.tx(async (tx) => {
      await lockMoney(tx, { booking_id: booking.id });
      const row = await tx.get("bookings", booking.id);
      if (!row) Ops.stop("not_found", "There is no booking with that number.");
      const fee = outcome.feeCents || 0;
      // Decided before: there is nothing to decide again, only things to finish.
      if (row.fee_done && fee > 0) return;
      if (fee > 0) await checkCap(ctx, tx, row, null, { kind: feeKind(kind), amountCents: fee });
      if ((outcome.fromHoldCents || 0) + (outcome.chargeCents || 0) + (outcome.fromDepositCents || 0) + (outcome.fromGiftCents || 0) > fee) throw new Error("pay.apply: the parts of the fee are more than the fee");
      await tx.update("bookings", row.id, { fee_done: true, hold_at: null, balance_at: null });
      await planOutcome(ctx, tx, row, outcome, feeKind(kind), by === "shop" ? "shop_cancelled" : "cancelled");
    });
    return finishBooking(ctx, booking.id);
  }

  async function planOutcome(ctx, tx, booking, outcome, kind, reason) {
    const payments = await tx.find("payments", { booking_id: booking.id }, { order: "created_at" });
    let fromHold = outcome.fromHoldCents || 0;
    for (const hold of payments.filter((row) => row.status === "authorized" && !readMark(row))) {
      const cents = Math.min(fromHold, hold.amount_cents);
      if (cents > 0) await tx.update("payments", hold.id, { failure_code: "capture_fee:" + cents + ":" + kind });
      else if (outcome.releaseHold !== false) await tx.update("payments", hold.id, { failure_code: "release" });
      fromHold -= cents;
    }
    // A tip of its own goes back with a cancelled visit and stays otherwise, so its money and the visit's are never mixed.
    const tips = Math.min(outcome.refundTipCents || 0, outcome.refundCents || 0);
    await planMoneyBack(ctx, tx, payments.filter((row) => row.kind === "tip"), tips, reason);
    await planMoneyBack(ctx, tx, payments.filter((row) => row.kind !== "tip"), (outcome.refundCents || 0) - tips, reason);
    if (outcome.returnCredit || outcome.returnGiftCents > 0) await planValueBack(ctx, tx, booking, payments, outcome, reason);
    // What the hold could not cover is owed too. Below 50 cents a card can not be charged, so that is let go.
    const owed = (outcome.chargeCents || 0) + Math.max(0, fromHold);
    if (owed >= MIN_CHARGE) await insertCharge(ctx, tx, booking, { kind, amountCents: owed, tipCents: 0, booking_id: booking.id, cardId: booking.card_id });
  }

  /* Newest card payment first, then what was paid by hand. A fee is never part of this. */
  async function planMoneyBack(ctx, tx, payments, cents, reason) {
    const paid = payments.filter((row) => row.status === "succeeded" && !isFee(row) && !["gift", "credit"].includes(row.mode) && leftOf(row) > 0);
    const atGateway = paid.filter((row) => GATEWAY_MODES.includes(row.mode)).sort(newest);
    const byHand = paid.filter((row) => !GATEWAY_MODES.includes(row.mode)).sort(newest);
    let left = cents;
    for (const row of atGateway.concat(byHand)) {
      if (row.disputed && left > 0) {
        const theirs = Math.min(left, leftOf(row));
        await tellShop(ctx, tx, "refund_disputed", row, row.id, theirs);
        left -= theirs;
        continue;
      }
      const part = Math.min(left, await freeToRefund(tx, row));
      if (part <= 0) continue;
      await planRefund(ctx, tx, row, part, reason);
      if (!GATEWAY_MODES.includes(row.mode)) await tellShop(ctx, tx, "give_back_cash", row, row.id, part);
      left -= part;
    }
  }

  /* Gift card money that has a payment row goes back as a refund of that row. The
     rest was taken when the booking was made, and has no row. giftCents says how
     much: a part stays with the shop when it went toward a fee. */
  async function planValueBack(ctx, tx, booking, payments, outcome, reason) {
    let left = outcome.returnGiftCents || 0;
    for (const row of payments.filter((one) => one.mode === "gift" && one.status === "succeeded" && leftOf(one) > 0)) {
      const part = Math.min(left, leftOf(row));
      if (part > 0) await planRefund(ctx, tx, row, part, reason);
      left -= Math.max(0, part);
    }
    const credit = outcome.returnCredit === true;
    if ((credit || left > 0) && !booking.sample && Ops.value.giveBack) await Ops.value.giveBack(ctx, tx, { booking_id: booking.id, giftCents: left, credit });
  }

  /* Do everything that is written down for a booking and not done yet. Safe any number of times. */
  async function finishBooking(ctx, bookingId) {
    const out = { refunds: [], payments: [], link: null, message: null };
    let rows = await forSubject(ctx.store, { booking_id: bookingId });
    for (const row of rows) {
      if (!readMark(row)) continue;
      const done = await finishHold(ctx, row.id);
      if (done.link) out.link = done.link;
      if (done.message) out.message = done.message;
    }
    const waiting = await ctx.store.find("refunds", { payment_id: { in: rows.map((row) => row.id) }, status: "pending", refund_ref: null });
    for (const row of waiting) await sendRefund(ctx, row.id);
    rows = await forSubject(ctx.store, { booking_id: bookingId });
    for (const row of rows.filter((one) => one.status === "processing" && one.off_session && !one.intent_id)) {
      const done = await finishCharge(ctx, row.id);
      if (done.link) out.link = done.link;
      if (done.message) out.message = done.message;
    }
    await closeSteps(ctx, rows);
    out.payments = await forSubject(ctx.store, { booking_id: bookingId });
    out.refunds = await ctx.store.find("refunds", { payment_id: { in: out.payments.map((row) => row.id) } }, { order: "created_at" });
    if (!out.link) out.link = await openFeeLink(ctx, out.payments);
    return out;
  }

  async function openFeeLink(ctx, payments) {
    const payment = payments.find((row) => row.status === "open" && isFee(row) && isLink(row) && row.due_at > ctx.now());
    return payment ? { payment, token: (await Ops.token(ctx, "pay", payment)).token } : null;
  }

  /* The booking is over: a balance link or a card step that is still open is not needed any more. A fee link stays. */
  async function closeSteps(ctx, payments) {
    for (const row of payments.filter((one) => one.status === "open" && !isFee(one))) await closePayment(ctx, row, { quiet: true });
  }

  /* Close a payment the customer has not completed. If it was paid after all, it is settled instead. */
  async function closePayment(ctx, payment, info) {
    const how = Object.assign({ close: true }, info);
    if (!payment.intent_id || payment.sample) return (await applyState(ctx, payment.id, { status: "canceled" }, how)).payment;
    const ended = await cancelIntent(ctx, payment.intent_id);
    if (!ended) return (await settle(ctx, payment.id)).payment;
    return (await settleWith(ctx, payment, ended, how)).payment;
  }

  /* The owner lets a fee go: refunded when it was taken, closed when it was not. It never comes back. */
  async function waive(ctx, paymentId) {
    const plan = await ctx.store.tx(async (tx) => {
      const seen = await tx.get("payments", paymentId);
      if (!seen) Ops.stop("not_found", "There is no payment with that number.");
      await lockMoney(tx, seen);
      const payment = await tx.get("payments", paymentId);
      if (await isFeeFromHold(tx, payment)) return waiveOnHold(ctx, tx, payment);
      if (!isFee(payment)) Ops.stop("not_allowed", "Only a fee can be waived.");
      if (payment.status === "processing") Ops.stop("conflict", "This fee is being charged right now. Look again in a minute.");
      if (payment.booking_id) await tx.update("bookings", payment.booking_id, { fee_done: true });
      await tx.update("payments", payment.id, { waived: true });
      // One that the bank is still thinking about can not be closed. When it goes through, it goes back (notWanted).
      const links = await tx.find("payments", { booking_id: payment.booking_id, kind: payment.kind, status: LIVE_NOW });
      const left = payment.status === "succeeded" ? await freeToRefund(tx, payment) : 0;
      const planned = left > 0 ? await planRefund(ctx, tx, await tx.get("payments", payment.id), left, "fee_waived") : null;
      for (const row of links) await tx.update("payments", row.id, { waived: true });
      return { refundId: planned && planned.id, links: links.filter((row) => row.status === "open") };
    });
    const refunded = plan.refundId ? await sendRefund(ctx, plan.refundId) : null;
    for (const row of plan.links) await closePayment(ctx, row, { quiet: true });
    if (plan.isHold) await finishHold(ctx, paymentId);
    return { payment: await ctx.store.get("payments", paymentId), refund: refunded || (plan.isHold ? await lastRefund(ctx, paymentId, "fee_waived") : null) };
  }

  /* A fee that is on its way out of a hold: the hold carries the mark, and whether the gateway took it is not known. */
  async function isFeeFromHold(tx, payment) {
    if (payment.mode !== "hold" || isFee(payment)) return false;
    if (["authorized", "canceled"].includes(payment.status)) return (readMark(payment) || {}).what === "capture_fee";
    // Taken in the meantime. It is a fee when the visit was called off.
    const row = payment.status === "succeeded" ? await readSubject(tx, payment) : null;
    return !!row && CALLED_OFF.includes(row.status);
  }

  /* From here on the mark says "release", so nothing takes the fee any more. If the gateway took it before we could
     say so, the row carries waived, and the money goes back the moment we hear of it (becomeCaptured). */
  async function waiveOnHold(ctx, tx, payment) {
    if (payment.booking_id) await tx.update("bookings", payment.booking_id, { fee_done: true });
    if (payment.status === "succeeded") {
      const left = await freeToRefund(tx, payment);
      const planned = left > 0 ? await planRefund(ctx, tx, await tx.update("payments", payment.id, { waived: true }), left, "fee_waived") : null;
      return { refundId: planned && planned.id, links: [], isHold: false };
    }
    await tx.update("payments", payment.id, { waived: true, failure_code: payment.status === "authorized" ? "release" : "lapsed" });
    return { refundId: null, links: [], isHold: payment.status === "authorized" };
  }

  async function lastRefund(ctx, paymentId, reason) {
    return (await ctx.store.find("refunds", { payment_id: paymentId, reason }, { order: "-created_at", limit: 1 }))[0] || null;
  }

  /* ---------- plans ---------- */

  const invoiceKey = (invoiceId) => "invoice:" + invoiceId;

  /* True the first time an invoice is seen. The events table is append-only, so this can not be undone or repeated. */
  async function countInvoice(tx, invoiceId) {
    if (!invoiceId || (await tx.get("events", invoiceKey(invoiceId)))) return false;
    await tx.insert("events", { id: invoiceKey(invoiceId), type: "invoice" });
    return true;
  }

  function membershipStatus(membership, sub) {
    if (sub.status === "canceled") return "ended";
    if (sub.status === "past_due") return "past_due";
    if (sub.status === "active") return membership.status === "stopping" ? "stopping" : "active";
    return membership.status;
  }

  /* Paid renewals become payment rows and go to the purchase's paid hooks,
     once each, keyed by the invoice id. A renewal that failed marks the plan
     past due and tells the customer and the shop, once for each invoice. */
  async function syncPlan(ctx, subscriptionId, also) {
    const membership = (await ctx.store.find("memberships", { subscription_id: subscriptionId }))[0];
    if (!membership || membership.sample) return null;
    const sub = await ctx.gateway.subscription(subscriptionId);
    const invoices = sub.invoices.slice().reverse();
    const states = new Map();
    for (const invoice of invoices) {
      const known = invoice.intentId ? (await ctx.store.find("payments", { intent_id: invoice.intentId }))[0] : null;
      if (known) await settle(ctx, known.id);
      else if (invoice.paid && invoice.intentId) states.set(invoice.id, await ctx.gateway.get(invoice.intentId));
    }
    return ctx.store.tx(async (tx) => {
      await lockMoney(tx, membership.purchase_id ? { purchase_id: membership.purchase_id } : membership);
      let counted = 0;
      for (const invoice of invoices.filter((row) => row.paid)) {
        const info = { subscriptionId, invoiceId: invoice.id, periodEnd: sub.periodEnd, renewal: true };
        if (await countRenewal(ctx, tx, membership, invoice, states.get(invoice.id), info)) counted += 1;
      }
      const fresh = await tx.get("memberships", membership.id);
      const patch = { status: membershipStatus(fresh, sub), period_end: sub.periodEnd || fresh.period_end };
      if (patch.status === "ended" && !fresh.ends_at) patch.ends_at = ctx.now();
      const updated = await tx.update("memberships", membership.id, patch);
      const last = sub.invoices[0];
      if (sub.status === "past_due" && last && !last.paid) await planFailed(ctx, tx, updated, last);
      if (also) await also(tx);
      return { membership: updated, counted };
    });
  }

  async function countRenewal(ctx, tx, membership, invoice, state, info) {
    const known = invoice.intentId ? (await tx.find("payments", { intent_id: invoice.intentId }))[0] : null;
    // The first payment is counted when it settles. If it is not settled yet, it is not counted here either.
    if (known) return false;
    if (!(await countInvoice(tx, invoice.id))) return false;
    const purchase = membership.purchase_id ? await tx.get("purchases", membership.purchase_id) : null;
    const payment = await insertPayment(ctx, tx, {
      kind: "plan", mode: "saved", status: "succeeded", off_session: true, client_id: membership.client_id, purchase_id: membership.purchase_id,
      card_id: membership.card_id, intent_id: invoice.intentId || null, amount_cents: invoice.amountCents, captured_cents: invoice.amountCents,
      charge_id: state ? state.chargeId : null, card_brand: state && state.card ? state.card.brand : null,
      card_last4: state && state.card ? state.card.last4 : null, settled_at: ctx.now()
    }, purchase);
    if (purchase) await runHooks(ctx, tx, "paid", "purchase", [payment, purchase, info]);
    await receipt(ctx, tx, payment, payment.captured_cents, "plan");
    if (state) await bringInDispute(ctx, tx, await bringInRefunds(ctx, tx, payment, state), state);
    return true;
  }

  async function planFailed(ctx, tx, membership, invoice) {
    const ids = { client_id: membership.client_id };
    if (membership.purchase_id) ids.purchase_id = membership.purchase_id;
    const cents = invoice.amountCents;
    await Ops.say(ctx, tx, "plan_failed", ids, { once: "plan_failed:" + invoice.id, data: { cents, reason: "plan", membership_id: membership.id } });
    await Ops.say(ctx, tx, "owner_alert", ids, { once: "owner_alert:plan_failed:" + invoice.id, data: { what: "plan_failed", cents } });
  }

  /* Other files never call the gateway. These three pass a request on for them. */

  /* End a plan now, or when the paid period is over. */
  async function unsubscribe(ctx, subscriptionId, how) {
    if (subscriptionId) await ctx.gateway.unsubscribe(subscriptionId, how || {});
  }

  /* Another plan from the next bill on, or another card ({ plan, pm }). */
  async function changeSubscription(ctx, subscriptionId, change) {
    if (subscriptionId) await ctx.gateway.changeSubscription(subscriptionId, change);
  }

  /* Detach a saved card at the provider. The caller removes the cards row afterwards. */
  async function forget(ctx, pm) {
    try {
      await ctx.gateway.forget(pm);
    } catch (err) {
      // It does not know the card (any more), so there is nothing left to forget.
      if (!wasRefused(err)) throw err;
    }
  }

  /* ---------- operations anyone with the link may call ---------- */

  /* The token of the payment itself, or of the booking, order or purchase it is for. */
  async function mayAsk(ctx, payment, subjectRow, token) {
    const hash = await ctx.hash(token);
    if (payment.token_hash && payment.token_hash === hash) return true;
    if (!subjectRow) return false;
    return !!hash && (subjectRow.manage_hash === hash || subjectRow.token_hash === hash);
  }

  /* pay.settle: the page finished the payment step and asks where it stands.
     status is the payment's, with two more: "needs_action" (the bank is waiting
     for the customer) and "undone" (paid, but the booking could not be kept). */
  async function settleOp(ctx, args) {
    const payment = await ctx.store.get("payments", args.paymentId);
    const row = payment && (await readSubject(ctx.store, payment));
    if (!payment || !(await mayAsk(ctx, payment, row, args.token))) Ops.stop("not_found", "We could not find that payment.");
    let done;
    try {
      done = await settle(ctx, payment.id, { fromPage: true });
      if (isTooLate(ctx, done)) done = await endLate(ctx, done);
    } catch (err) {
      if (!err || err.code !== "gateway") throw err;
      log(ctx, "settle", err);
      Ops.stop("not_ready", "We could not check this payment just now. If you paid, it is safe. Look again in a minute.");
    }
    const out = {
      status: done.undone ? "undone" : done.needsAction ? "needs_action" : done.payment.status,
      message: done.message,
      failure: !done.undone && !isGood(done.payment) && done.payment.failure_code
        ? { code: done.payment.failure_code, message: done.message || done.payment.failure_message } : null
    };
    const subject = subjectOf(done.payment);
    if (subject && done.subject) {
      const payments = await forSubject(ctx.store, done.payment);
      out[subject.name] = Ops.view[subject.name](done.subject, "public", { config: ctx.config, payments });
    }
    return Ops.ok(out);
  }

  /* Declined, and the minutes to pay are over: the next try would be for something that is not kept any more. The
     sweep would end it soon. Ending it now lets the page say so instead of asking for another card. */
  function isTooLate(ctx, done) {
    const row = done.subject;
    return done.payment.status === "open" && !!done.payment.failure_code && !done.needsAction && !isLink(done.payment)
      && !!row && row.status === "pending" && !!row.hold_until && row.hold_until <= ctx.now();
  }

  async function endLate(ctx, done) {
    const subject = subjectOf(done.payment);
    await endPending(ctx, subject, done.payment[subject.key]);
    return settle(ctx, done.payment.id);
  }

  Ops.register({
    "pay.settle": { who: "public", limit: "token", writes: true, args: { paymentId: "id", token: "token" }, run: settleOp },
    "pay.link": { who: "public", limit: "token", args: { token: "token" }, run: showLink },
    "pay.link.start": { who: "public", limit: "token", writes: true, args: { token: "token", tipCents: "cents:0:5000000?" }, run: startLink }
  });

  /* ---------- the webhook ---------- */

  /* Every event is looked up at the gateway again; its own words are never
     used. Its id is written in the same transaction as the result, so an event
     that failed half way is sent again and works, and one that worked changes
     nothing when it is sent again. */
  async function eventOp(ctx, args) {
    const seen = async () => !!(await ctx.store.get("events", args.id));
    if (await seen()) return Ops.ok({ replay: true });
    const also = (tx) => tx.insert("events", { id: args.id, type: args.type });
    try {
      const known = args.subscriptionId ? await planEvent(ctx, args, also) : await intentEvent(ctx, args, also);
      return Ops.ok({ known });
    } catch (err) {
      // The same event was handled at the same moment. That one wrote everything; this one wrote nothing.
      if (err && err.code === "conflict" && (await seen())) return Ops.ok({ replay: true });
      throw err;
    }
  }

  async function planEvent(ctx, args, also) {
    const synced = await syncPlan(ctx, args.subscriptionId, also);
    return synced ? true : intentEvent(ctx, args, also);
  }

  async function intentEvent(ctx, args, also) {
    if (!args.intentId) return false;
    const payment = (await ctx.store.find("payments", { intent_id: args.intentId }))[0];
    if (payment) {
      await settle(ctx, payment.id, { also });
      return true;
    }
    return adoptIntent(ctx, args.intentId, also);
  }

  /* An intent we do not know: a charge whose answer never reached us, or
     something that is not ours. The gateway tells which payment it was made for. */
  async function adoptIntent(ctx, intentId, also) {
    let state;
    try {
      state = await ctx.gateway.get(intentId);
    } catch (err) {
      if (wasRefused(err)) return false;
      throw err;
    }
    const ours = state.paymentId ? await ctx.store.get("payments", state.paymentId) : null;
    if (!ours || ours.intent_id || !ours.off_session || !["processing", "failed"].includes(ours.status)) return false;
    await settleWith(ctx, ours, state, { also });
    return true;
  }

  Ops.register({
    "sys.event": {
      who: "system", writes: true, run: eventOp,
      args: { id: "text:255", type: "text:100", intentId: "text:255?", subscriptionId: "text:255?" }
    },
    "sys.sweep": { who: "system", writes: true, args: {}, run: sweepOp }
  });

  /* ---------- the sweep ---------- */

  async function sweepOp(ctx) {
    const counts = {};
    const failed = [];
    for (const step of Ops.sweepSteps()) {
      try {
        counts[step.name] = (await step.fn(ctx)) || 0;
      } catch (err) {
        failed.push(step.name);
        log(ctx, "sweep." + step.name, err);
      }
    }
    return Ops.ok({ counts, failed });
  }

  /* One row that can not be handled does not keep the others waiting. */
  async function each(ctx, where, rows, fn) {
    let count = 0;
    for (const row of rows) {
      try {
        if ((await fn(row)) !== false) count += 1;
      } catch (err) {
        log(ctx, where, err);
      }
    }
    return count;
  }

  const BATCH = { limit: 200 };

  /* Look at the payment first: it may have been paid a second ago. Only then is the row over. */
  async function endPending(ctx, subject, id) {
    for (const payment of await ctx.store.find("payments", { [subject.key]: id, status: LIVE_NOW })) {
      if (payment.off_session && !payment.intent_id) await finishCharge(ctx, payment.id);
      else if (payment.status === "processing") await settle(ctx, payment.id);
      else {
        const seen = (await settle(ctx, payment.id)).payment;
        if (seen.status === "open") await closePayment(ctx, seen, { quiet: true });
      }
    }
    return ctx.store.tx(async (tx) => {
      await lockMoney(tx, { [subject.key]: id });
      const left = await tx.find("payments", { [subject.key]: id, status: LIVE_NOW });
      // The bank is still thinking about it. The place is kept until it answers.
      if (left.length) return false;
      return expire(ctx, tx, subject, id);
    });
  }

  async function sweepPending(ctx) {
    let count = 0;
    for (const subject of SUBJECTS) {
      const rows = await ctx.store.find(subject.table, { status: "pending", hold_until: { lte: ctx.now() } }, BATCH);
      count += await each(ctx, "pending", rows, (row) => endPending(ctx, subject, row.id));
    }
    return count;
  }

  /* Everything that was written down and not finished: a crash, or a gateway that did not answer. */
  async function sweepUnfinished(ctx) {
    const quiet = { lte: ctx.now() - IN_FLIGHT };
    const refunds = await ctx.store.find("refunds", { status: "pending", refund_ref: null, updated_at: quiet }, BATCH);
    let count = await each(ctx, "refunds", refunds, (row) => sendRefund(ctx, row.id));
    // On its way for a while: the event that it arrived, or did not, may have been lost.
    const slow = await ctx.store.find("refunds", { status: "pending", refund_ref: { ne: null }, updated_at: { lte: ctx.now() - LOOK_AGAIN } }, BATCH);
    count += await each(ctx, "refunds", slow, async (row) => {
      await ctx.store.update("refunds", row.id, { status: "pending" }, { status: "pending" });   // moves updated_at, so the others get their turn
      await settle(ctx, row.payment_id);
      return (await ctx.store.get("refunds", row.id)).status !== "pending";
    });
    const holds = await ctx.store.find("payments", { status: { in: ["authorized", "canceled"] }, mode: "hold", failure_code: { ne: null }, updated_at: quiet }, BATCH);
    const marked = holds.filter((row) => readMark(row) && (row.status === "authorized" || readMark(row).what === "capture_fee"));
    count += await each(ctx, "holds", marked, (row) => finishHold(ctx, row.id));
    const charges = await ctx.store.find("payments", { status: "processing", updated_at: quiet }, BATCH);
    count += await each(ctx, "charges", charges, (row) => finishProcessing(ctx, row));
    return count;
  }

  async function finishProcessing(ctx, payment) {
    if (payment.intent_id) return (await settle(ctx, payment.id)).changed;
    if (!payment.off_session) return false;
    if (ctx.now() - payment.created_at <= KEY_LIFE) return (await finishCharge(ctx, payment.id)).payment.status !== "processing";
    // Too old to send again: the gateway has forgotten the id and might charge twice. A person has to look.
    await applyState(ctx, payment.id, { status: "failed", failure: { code: "unreachable", message: SAY.unreachable } }, { quiet: true });
    await ctx.store.tx((tx) => tellShop(ctx, tx, "charge_unknown", payment, payment.id, payment.amount_cents));
    return true;
  }

  /* When to try again after a hold or a balance failed: later each time, and not
     more than three times on one card. Another card starts from the beginning. */
  async function mayTryAgain(ctx, booking, kind) {
    const tried = (await ctx.store.find("payments", { booking_id: booking.id, kind, off_session: true, status: "failed" }))
      .filter((row) => row.card_id === (booking.card_id || null)).sort(newest);
    if (!tried.length) return true;
    if (tried.length > RETRY_GAPS.length || !booking.card_id) return false;
    return ctx.now() - tried[0].created_at >= RETRY_GAPS[tried.length - 1];
  }

  async function sweepHolds(ctx) {
    const rows = await ctx.store.find("bookings", { status: "confirmed", hold_at: { lte: ctx.now() }, start_at: { gt: ctx.now() } }, BATCH);
    return each(ctx, "hold", rows, async (booking) => {
      const cents = quoteOf(booking).holdCents || 0;
      const holds = await ctx.store.find("payments", { booking_id: booking.id, mode: "hold" });
      const done = holds.some((row) => isGood(row));
      if (booking.sample || done || cents < MIN_CHARGE) {
        await ctx.store.update("bookings", booking.id, { hold_at: null }, { hold_at: booking.hold_at });
        return false;
      }
      if (holds.some((row) => row.status === "processing") || !(await mayTryAgain(ctx, booking, "hold"))) return false;
      await charge(ctx, { kind: "hold", hold: true, amountCents: cents, booking_id: booking.id });
      return true;
    });
  }

  async function sweepBalances(ctx) {
    const rows = await ctx.store.find("bookings", { status: { in: ["confirmed", "arrived"] }, balance_at: { lte: ctx.now() } }, BATCH);
    return each(ctx, "balance", rows, async (booking) => {
      const payments = await forSubject(ctx.store, { booking_id: booking.id });
      const cents = dueCents(booking, payments);
      if (booking.sample || cents < MIN_CHARGE) {
        await ctx.store.update("bookings", booking.id, { balance_at: null }, { balance_at: booking.balance_at });
        return false;
      }
      if (onTheirWay(payments) > 0 || !(await mayTryAgain(ctx, booking, "balance"))) return false;
      await charge(ctx, { kind: "balance", amountCents: cents, booking_id: booking.id });
      return true;
    });
  }

  /* A booking that was cancelled, and then the page or the server stopped before
     apply() was called. What was decided is kept with the booking
     (quote.toApply, ops-book.js). Without it, what is owed back goes back, and
     a fee is left to a person: we can not know what they had chosen. */
  async function sweepCancelled(ctx) {
    const rows = await ctx.store.find("bookings", { status: "cancelled", fee_done: false, cancelled_at: { gte: ctx.now() - 2 * DAY, lte: ctx.now() - 5 * MINUTE } }, BATCH);
    return each(ctx, "cancelled", rows.filter((row) => !row.sample), async (booking) => {
      const payments = await forSubject(ctx.store, { booking_id: booking.id });
      const decided = quoteOf(booking).toApply || null;
      const money = payments.some((row) => row.status === "authorized" || (row.status === "succeeded" && leftOf(row) > 0));
      if (!money && !(decided && decided.feeCents)) return false;
      const outcome = decided || root.CoreEngine.cancelOutcome(booking, payments, booking.cancelled_at, ctx.config, booking.cancelled_by);
      if (decided || !outcome.feeCents) {
        await apply(ctx, booking, outcome, "late_cancel", { by: booking.cancelled_by });
        return true;
      }
      await ctx.store.tx((tx) => tellShop(ctx, tx, "fee_undecided", { booking_id: booking.id, client_id: booking.client_id }, booking.id, outcome.feeCents));
      return false;
    });
  }

  /* Payment steps nobody came back to: a card change that was left half way, a link past its time. */
  async function sweepAbandoned(ctx) {
    const links = await ctx.store.find("payments", { status: "open", mode: "pay", due_at: { lte: ctx.now() } }, BATCH);
    const steps = await ctx.store.find("payments", { status: "open", due_at: null, created_at: { lte: ctx.now() - HOUR } }, { order: "created_at", limit: 500 });
    const close = async (payment) => {
      const seen = (await settle(ctx, payment.id)).payment;
      if (seen.status === "open") await closePayment(ctx, seen, { quiet: true });
      return true;
    };
    const count = await each(ctx, "abandoned", links, close);
    return count + (await each(ctx, "abandoned", steps, async (payment) => {
      const subject = subjectOf(payment);
      const row = await readSubject(ctx.store, payment);
      if (row && row.status === "pending") return false;   // sweepPending has these
      return !row || row.status === subject.over || payment.created_at <= ctx.now() - DAY ? close(payment) : false;
    }));
  }

  /* Plans whose period has ended. The webhook normally got there first. Looked at once an hour. */
  async function sweepPlans(ctx) {
    const running = { sample: false, subscription_id: { ne: null }, updated_at: { lte: ctx.now() - HOUR } };
    const ended = await ctx.store.find("memberships", Object.assign({ status: { in: ["active", "stopping"] }, period_end: { lte: ctx.now() } }, running), BATCH);
    // Past due: the period may have moved on without the money. The provider tries the card again on its own days.
    const unpaid = await ctx.store.find("memberships", Object.assign({ status: "past_due" }, running), BATCH);
    return each(ctx, "plans", ended.concat(unpaid), async (row) => !!(await syncPlan(ctx, row.subscription_id)));
  }

  /* ---- messages ---- */

  /* Too late to be of use: the sentence that says why, or null. */
  async function tooLate(ctx, message) {
    // These two are never planned ahead: their send_after is only the next try after one that failed.
    if (["sign_in", "staff_code"].includes(message.template) && ctx.now() - message.created_at > 15 * MINUTE) return "too old to use";
    const age = ctx.now() - Math.max(message.created_at, message.send_after || 0);
    if (age > 2 * DAY) return "older than 48 hours";
    if (message.template !== "booking_reminder" || !message.booking_id) return null;
    const booking = await ctx.store.get("bookings", message.booking_id);
    if (!booking || booking.status !== "confirmed") return "the booking is not coming up any more";
    return booking.start_at <= ctx.now() ? "the visit has started" : null;
  }

  /* Taken by moving send_after on, so two sweeps do not send it twice, and a
     sweep that stops half way leaves it to be sent ten minutes later. */
  async function sendMessage(ctx, message) {
    const taken = await ctx.store.update("messages", message.id, { tries: message.tries + 1, send_after: ctx.now() + 10 * MINUTE }, { status: "queued", tries: message.tries });
    if (!taken) return false;
    const finish = (status, error) => ctx.store.update("messages", message.id, { status, error: error || null, sent_at: status === "sent" ? ctx.now() : null }, { status: "queued" });
    if (message.sample) return !!(await finish("held", "sample"));
    const late = await tooLate(ctx, message);
    if (late) return !!(await finish("dropped", late));
    const words = await Ops.compose(ctx, message);
    if (!words || !words.to) return !!(await finish("held", "no address"));
    if (!ctx.mail) return !!(await finish("held", "no mail service connected"));
    let answer;
    try {
      // The template goes along: an email people may stop getting carries the header that lets them (mail.mjs).
      answer = await ctx.mail.send({ channel: words.channel || message.channel, to: words.to, subject: words.subject, text: words.text, template: message.template });
    } catch (err) {
      answer = { ok: false, error: String((err && err.message) || err).slice(0, 200) };
    }
    if (answer.ok) return !!(await finish("sent"));
    if (answer.held) return !!(await finish("held", answer.held));
    if (message.tries >= 2) return !!(await finish("failed", answer.error || "not sent"));
    // send_after stays ten minutes on: that is when it is tried again.
    await ctx.store.update("messages", message.id, { error: answer.error || "not sent" }, { status: "queued" });
    return true;
  }

  async function sweepMessages(ctx) {
    const due = await ctx.store.find("messages", { status: "queued", send_after: { lte: ctx.now() } }, { order: "send_after", limit: 100 });
    const always = await ctx.store.find("messages", { status: "queued", send_after: null }, { order: "created_at", limit: 100 });
    return each(ctx, "messages", due.concat(always), (message) => sendMessage(ctx, message));
  }

  /* ---- tidying up ---- */

  /* The provider first, our row second. If it stops in between, the next sweep does it again. */
  async function forgetCard(ctx, card) {
    const client = card.client_id ? await ctx.store.get("clients", card.client_id) : null;
    if (card.pm && !(client && client.sample)) await forget(ctx, card.pm);
    await ctx.store.remove("cards", card.id);
  }

  /* When a booking was over, or null while it is still to come. */
  function overAt(booking) {
    if (booking.status === "pending") return null;
    if (booking.status === "cancelled" || booking.status === "expired") return booking.cancelled_at || booking.updated_at;
    return booking.end_at;
  }

  /* When everything a guest's card was for was over, or null while something still needs it. */
  async function lastUseOf(ctx, card) {
    const payments = await ctx.store.find("payments", { card_id: card.id });
    if (payments.some((row) => LIVE.includes(row.status) || row.status === "authorized")) return null;
    const plans = await ctx.store.find("memberships", { card_id: card.id });
    if (plans.some((row) => row.status !== "ended")) return null;
    const bookings = await ctx.store.find("bookings", { card_id: card.id });
    // Its own booking may have been given another card since.
    const ids = new Set(payments.map((row) => row.booking_id).filter((id) => id && !bookings.some((row) => row.id === id)));
    for (const id of ids) bookings.push(await ctx.store.get("bookings", id));
    const over = bookings.filter(Boolean).map(overAt);
    if (over.includes(null)) return null;
    const plain = payments.filter((row) => !row.booking_id).map((row) => row.settled_at || row.created_at);
    return Math.max(card.created_at, ...over, ...plain, ...plans.map((row) => row.ends_at || row.updated_at));
  }

  /* Guests' cards that have served. Each is looked at once a day at most: writing guest
     again moves updated_at, so those still in use do not stand in the way of the others. */
  async function sweepGuestCards(ctx) {
    const now = ctx.now();
    const rows = await ctx.store.find("cards", { guest: true, created_at: { lte: now - GUEST_LIFE }, updated_at: { lte: now - DAY } }, { order: "updated_at", limit: 200 });
    return each(ctx, "guestCards", rows, async (card) => {
      const last = await lastUseOf(ctx, card);
      if (last === null || last > now - GUEST_LIFE) {
        await ctx.store.update("cards", card.id, { guest: true }, { guest: true });
        return false;
      }
      await forgetCard(ctx, card);
      return true;
    });
  }

  async function isNobody(store, clientId) {
    const client = await store.get("clients", clientId);
    if (!client || !client.provisional) return false;
    for (const subject of SUBJECTS) {
      const theirs = await store.find(subject.table, { client_id: clientId });
      if (theirs.some((row) => row.status !== subject.over)) return false;
    }
    return !(await store.find("waits", { client_id: clientId, status: { in: ["waiting", "told"] } }, { limit: 1 })).length;
  }

  /* Made by a visitor who never finished anything. A card can be there: they paid, the time was gone, and the money went back. */
  async function sweepClients(ctx) {
    const rows = await ctx.store.find("clients", { provisional: true, created_at: { lte: ctx.now() - DAY } }, BATCH);
    return each(ctx, "clients", rows, async (client) => {
      if (!(await isNobody(ctx.store, client.id))) return false;
      for (const card of await ctx.store.find("cards", { client_id: client.id })) await forgetCard(ctx, card);
      return ctx.store.tx(async (tx) => {
        if (!(await isNobody(tx, client.id)) || (await tx.find("cards", { client_id: client.id }, { limit: 1 })).length) return false;
        await tx.remove("clients", client.id);
        return true;
      });
    });
  }

  async function removeOld(ctx, table, where) {
    const rows = await ctx.store.find(table, where, { limit: 500 });
    return each(ctx, table, rows, (row) => ctx.store.remove(table, row.id));
  }

  async function sweepOld(ctx) {
    const now = ctx.now();
    let count = await removeOld(ctx, "sessions", { expires_at: { lte: now - DAY } });
    count += await removeOld(ctx, "rate", { window_start: { lte: now - 2 * DAY } });
    // One that is still to be sent stays, however long ago it was written. Its age counts from the day it was due.
    const old = { status: { ne: "queued" }, created_at: { lte: now - MESSAGE_LIFE } };
    count += await removeOld(ctx, "messages", Object.assign({ send_after: null }, old));
    count += await removeOld(ctx, "messages", Object.assign({ send_after: { lte: now - MESSAGE_LIFE } }, old));
    return count;
  }

  /* The hash of an address is only there to count what is pending. */
  async function sweepAddresses(ctx) {
    let count = 0;
    for (const subject of SUBJECTS) {
      const rows = await ctx.store.find(subject.table, { ip_hash: { ne: null }, status: { ne: "pending" } }, { limit: 500 });
      count += await each(ctx, "addresses", rows, (row) => ctx.store.update(subject.table, row.id, { ip_hash: null }));
    }
    return count;
  }

  Ops.onSweep("pay.unfinished", 10, sweepUnfinished);
  Ops.onSweep("pay.pending", 20, sweepPending);
  Ops.onSweep("pay.cancelled", 25, sweepCancelled);
  Ops.onSweep("pay.holds", 30, sweepHolds);
  Ops.onSweep("pay.balances", 40, sweepBalances);
  Ops.onSweep("pay.plans", 45, sweepPlans);
  Ops.onSweep("pay.abandoned", 50, sweepAbandoned);
  Ops.onSweep("messages.send", 90, sweepMessages);
  Ops.onSweep("clean.cards", 94, sweepGuestCards);
  Ops.onSweep("clean.clients", 95, sweepClients);
  Ops.onSweep("clean.old", 96, sweepOld);
  Ops.onSweep("clean.addresses", 97, sweepAddresses);

  /* ---------- what the other files use ---------- */

  Object.assign(Ops.pay, {
    start, open, settle, charge, record, capture, release, refund, link, apply, forSubject,
    waive, unsubscribe, changeSubscription, forget, stories, returns, SAY
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
