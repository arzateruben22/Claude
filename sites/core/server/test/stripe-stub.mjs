/* A stand-in for the Stripe API, for tests only.

   A small HTTP server on 127.0.0.1 that answers the endpoints gateway-stripe.mjs
   uses, the way Stripe's own type definitions (API version 2026-12-16.endive)
   describe them. It is strict on purpose: a parameter it does not know is a 400
   that names it, so a wrong name fails here and not on a customer. It keeps
   everything in memory and never contacts anyone.

     const stub = await startStripeStub({ webhookSecret: "whsec_stub", now });
     const gateway = makeGateway({ secretKey: "sk_test_stub", publishableKey: "pk_test_stub",
       webhookSecret: "whsec_stub", apiBase: stub.url, testMode: true, now: stub.now });

   Options: port, webhookSecret, now (a function giving milliseconds), secretKey
   (default "sk_test_stub"), failedLeavesSum and bankNoHasCharge (see "What could
   not be confirmed"), refundsListed: false (a charge comes without its list
   of refunds, so only charge.amount_refunded says what went back).

   What it gives back

     url, close()
     now()                                  its clock, in milliseconds
     confirm(intentId, card, { approve })   the customer finishing the payment step. card is a test card
                                            below. A card that needs the bank waits (requires_action) unless
                                            approve is given: true, the bank says yes; false, it says no.
                                            confirm(intentId, null, { approve: true }) answers a waiting one.
     requests                               every request: { method, path, body, headers }. The key is left out.
     sendEvent(type, object, toUrl)         signs an event like Stripe and POSTs it. object: an object or an id.
                                            -> { status, text, event }
     signedEvent(type, object)              the same without sending: { event, body, signature }
     refundOutside(intentId, cents)         a refund made in the Stripe dashboard. Gives the refund
     lowBalance(on)                         from now on there is too little in the shop's Stripe balance: a refund
                                            starts out as "pending" with pending_reason "insufficient_funds"
     slowRefunds(on)                        from now on a refund starts out as "pending" and stays it until
     passRefund(refundId)                   it arrives, or
     failRefund(refundId, reason)           the bank sends it back, also days after it had "succeeded". Both give the
                                            refund. Send refund.updated and refund.failed yourself: sendEvent(type, id)
     forgetKeys()                           what Stripe does after a day: the same Idempotency-Key is a new request
     dispute(intentId)                      the cardholder disputes the payment. Gives the dispute
     renew(subscriptionId, outcome)         the next bill now: "paid", "failed", or "draft" (made, card not asked yet).
                                            Without an outcome the saved card decides.
     advance(ms)                            moves the clock and does what falls due: renewals, holds that
                                            lapse after 7 days, first payments nobody made within 23 hours
     fail(times, status, { shouldRetry })   the next requests get this status and nothing is done
     drop(times)                            the next requests are carried out, then the connection is cut
                                            before the answer: the hard case for charging twice
     find(id)                               a copy of any object as the API shows it

   Test cards. These are Stripe's documented ones:
     pm_card_visa                     works
     pm_card_chargeDeclined           declined, also when only saving it
     pm_card_chargeCustomerFail       can be saved; every charge on it later is declined
     pm_card_authenticationRequired   needs the bank every time

   What could not be confirmed from the type definitions, and what the stub does

   - Whether charge.amount_refunded goes down when a refund fails. Here it
     does; failedLeavesSum: false gives the other behaviour, both are tested.
   - Whether a try that the cardholder's bank did not approve leaves a failed
     charge behind. On the error the charge is optional. Here it does;
     bankNoHasCharge: false gives the other behaviour, and both are tested.
   - Ending an unpaid subscription is not said to close its first invoice, so
     here it stays open and payable until it is voided.

   Answered by Stripe's changelog (2025-03-31.basil): the part of a hold that is
   let go, by taking less or by canceling, is not a refund. There is no refund
   object for it, charge.amount_refunded stays as it was, and no charge.refunded is sent. */

import { createServer } from "node:http";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const API_VERSION = "2026-12-16.endive";
const DAY = 24 * 60 * 60 * 1000;
const HOLD_LASTS = 7 * DAY;
const FIRST_PAYMENT_WITHIN = 23 * 60 * 60 * 1000;
const SMALLEST = 50;
const LARGEST = 99999999;

const TEST_CARDS = {
  pm_card_visa: { onPage: "ok", later: "ok", last4: "4242" },
  pm_card_chargeDeclined: { onPage: "declined", later: "declined", last4: "0002" },
  pm_card_chargeCustomerFail: { onPage: "ok", later: "declined", last4: "0341" },
  pm_card_authenticationRequired: { onPage: "bank", later: "bank", last4: "3184" }
};

// What expand may name on a list: data.payments, never payments.
const LIST_FIELDS = ["data"];

/* ---------- errors, in Stripe's shape ---------- */

class StripeError extends Error {
  constructor(status, error, { checked = true } = {}) {
    super(error.message);
    this.status = status;
    this.error = error;
    // Stripe keeps the answer for an Idempotency-Key only once the work has begun.
    // A request refused for its parameters may be sent again with the same key.
    this.keep = checked;
  }
}

function badParam(code, message, param) {
  return new StripeError(400, { type: "invalid_request_error", code, message, param }, { checked: false });
}

function badState(code, message, extra) {
  return new StripeError(400, Object.assign({ type: "invalid_request_error", code, message }, extra));
}

function noSuch(what, id, param = "id", status = 404) {
  return new StripeError(status, { type: "invalid_request_error", code: "resource_missing", message: "No such " + what + ": '" + id + "'", param });
}

/* ---------- parameters ---------- */

/* What each endpoint takes. The names and values come from the type definitions; only what this
   core has a use for is listed, so a new parameter in the adapter has to be looked up and added here.
     "text" "id" "int" "bool" "map"     { one: spec }     [spec] a list     { is: [...] } one of these */
const TYPES = { is: ["card", "link", "us_bank_account", "cashapp", "klarna", "affirm", "amazon_pay"] };
const INTERVAL = { is: ["day", "week", "month", "year"] };
const PRICE_DATA = { currency: "text", product: "id", unit_amount: "int", recurring: { interval: INTERVAL, interval_count: "int" } };
const EXPAND = ["text"];

const PARAMS = {
  customerCreate: { name: "text", email: "text", phone: "text", description: "text", metadata: "map", expand: EXPAND },
  intentCreate: {
    amount: "int", currency: "text", customer: "id", description: "text", metadata: "map", expand: EXPAND,
    allowed_payment_method_types: [TYPES], automatic_payment_methods: { enabled: "bool", allow_redirects: { is: ["always", "never"] } },
    capture_method: { is: ["automatic", "automatic_async", "manual"] }, setup_future_usage: { is: ["off_session", "on_session"] },
    payment_method: "id", confirm: "bool", off_session: "bool", return_url: "text"
  },
  setupCreate: {
    customer: "id", description: "text", metadata: "map", expand: EXPAND, usage: { is: ["off_session", "on_session"] },
    allowed_payment_method_types: [TYPES], automatic_payment_methods: { enabled: "bool", allow_redirects: { is: ["always", "never"] } }
  },
  read: { expand: EXPAND },
  capture: { amount_to_capture: "int", expand: EXPAND },
  intentCancel: { cancellation_reason: { is: ["duplicate", "fraudulent", "requested_by_customer", "abandoned"] }, expand: EXPAND },
  setupCancel: { cancellation_reason: { is: ["duplicate", "requested_by_customer", "abandoned"] }, expand: EXPAND },
  refundCreate: { payment_intent: "id", charge: "id", amount: "int", reason: { is: ["duplicate", "fraudulent", "requested_by_customer"] }, metadata: "map", expand: EXPAND },
  productCreate: { id: "text", name: "text", description: "text", metadata: "map", expand: EXPAND },
  subscriptionCreate: {
    customer: "id", items: [{ price_data: PRICE_DATA, quantity: "int" }], description: "text", metadata: "map", expand: EXPAND, default_payment_method: "id",
    payment_behavior: { is: ["allow_incomplete", "default_incomplete", "error_if_incomplete", "pending_if_incomplete"] },
    payment_settings: { payment_method_types: [TYPES], save_default_payment_method: { is: ["off", "on_subscription"] } }
  },
  subscriptionUpdate: {
    items: [{ id: "id", price_data: PRICE_DATA, quantity: "int" }], metadata: "map", expand: EXPAND, default_payment_method: "id", cancel_at_period_end: "bool",
    proration_behavior: { is: ["always_invoice", "create_prorations", "none"] }
  },
  subscriptionCancel: { invoice_now: "bool", prorate: "bool", expand: EXPAND },
  refundList: { payment_intent: "id", charge: "id", limit: "int", starting_after: "id", expand: EXPAND },
  invoicePay: { payment_method: "id", off_session: "bool", expand: EXPAND },
  invoiceList: { subscription: "id", customer: "id", status: { is: ["draft", "open", "paid", "uncollectible", "void"] }, limit: "int", expand: EXPAND },
  invoicePaymentList: { invoice: "id", payment: { type: { is: ["payment_intent", "payment_record"] }, payment_intent: "id" }, status: { is: ["open", "paid", "canceled"] }, limit: "int", expand: EXPAND }
};

/* "a[b][0]=x" into { a: { b: { 0: "x" } } }. Lists stay objects with number names until check() has seen them. */
function parseForm(text) {
  const out = {};
  for (const [name, value] of new URLSearchParams(text)) {
    const parts = name.replace(/\]/g, "").split("[");
    let at = out;
    for (const part of parts.slice(0, -1)) {
      if (typeof at[part] !== "object") at[part] = {};
      at = at[part];
    }
    at[parts[parts.length - 1]] = value;
  }
  return out;
}

function check(spec, value, path) {
  if (Array.isArray(spec)) {
    if (typeof value !== "object") throw badParam("parameter_invalid", "Invalid array: " + path, path);
    return Object.keys(value).map((key) => {
      if (!/^\d+$/.test(key)) throw badParam("parameter_invalid", "Invalid array: " + path, path);
      return check(spec[0], value[key], path + "[" + key + "]");
    });
  }
  if (spec === "map") return checkMap(value, path);
  if (typeof spec === "object" && !spec.is) return checkObject(spec, value, path);
  if (typeof value !== "string") throw badParam("parameter_invalid", "Invalid value for " + path, path);
  if (value === "") throw badParam("parameter_invalid_empty", "You passed an empty string for '" + path + "'.", path);
  if (spec === "int") {
    if (!/^-?\d+$/.test(value)) throw badParam("parameter_invalid_integer", "Invalid integer: " + value, path);
    return Number(value);
  }
  if (spec === "bool") {
    if (value !== "true" && value !== "false") throw badParam("parameter_invalid", "Invalid boolean: " + value, path);
    return value === "true";
  }
  if (spec.is && !spec.is.includes(value)) throw badParam("parameter_invalid", "Invalid " + path + ": must be one of " + spec.is.join(", "), path);
  return value;
}

function checkObject(spec, value, path) {
  if (typeof value !== "object") throw badParam("parameter_invalid", "Invalid object: " + path, path);
  const out = {};
  for (const name of Object.keys(value)) {
    const full = path ? path + "[" + name + "]" : name;
    if (!Object.hasOwn(spec, name)) throw badParam("parameter_unknown", "Received unknown parameter: " + full, full);
    out[name] = check(spec[name], value[name], full);
  }
  return out;
}

function checkMap(value, path) {
  if (typeof value !== "object") throw badParam("parameter_invalid", "Invalid object: " + path, path);
  const names = Object.keys(value);
  if (names.length > 50) throw badParam("parameter_invalid", path + " can have up to 50 keys", path);
  for (const name of names) {
    if (name.length > 40 || typeof value[name] !== "string" || value[name].length > 500) throw badParam("parameter_invalid", "Invalid " + path + "[" + name.slice(0, 40) + "]", path);
  }
  return Object.assign({}, value);
}

function need(params, ...names) {
  for (const name of names) {
    if (params[name] === undefined) throw badParam("parameter_missing", "Missing required param: " + name + ".", name);
  }
}

function checkAmount(cents, param) {
  if (cents < 1) throw badParam("parameter_invalid_integer", "This value must be greater than or equal to 1.", param);
  if (cents < SMALLEST) throw badParam("amount_too_small", "Amount must be at least $0.50 usd", param);
  if (cents > LARGEST) throw badParam("amount_too_large", "Amount must be no more than $999,999.99", param);
}

function checkCurrency(code, param = "currency") {
  if (!/^[a-z]{3}$/.test(code)) throw badParam("parameter_invalid", "Invalid currency: " + code, param);
}

/* ---------- dates ---------- */

/* The next bill. A month after January 31 is the last day of February, as on Stripe. */
function addInterval(ms, interval, count, anchorDay) {
  const at = new Date(ms);
  if (interval === "day") return ms + count * DAY;
  if (interval === "week") return ms + count * 7 * DAY;
  const months = at.getUTCMonth() + count * (interval === "year" ? 12 : 1);
  const last = new Date(Date.UTC(at.getUTCFullYear(), months + 1, 0)).getUTCDate();
  return Date.UTC(at.getUTCFullYear(), months, Math.min(anchorDay, last), at.getUTCHours(), at.getUTCMinutes(), at.getUTCSeconds());
}

/* ---------- the signature ---------- */

/* Stripe-Signature for a body: HMAC-SHA256 over "seconds.body". Exported so a test can sign its own. */
export function signBody(body, secret, seconds) {
  const bytes = Buffer.concat([Buffer.from(seconds + "."), Buffer.from(body)]);
  return "t=" + seconds + ",v1=" + createHmac("sha256", secret).update(bytes).digest("hex");
}

/* ---------- the server ---------- */

export async function startStripeStub(options = {}) {
  const { port = 0, webhookSecret = "whsec_stub", now: outsideNow = Date.now, secretKey = "sk_test_stub", failedLeavesSum = true, bankNoHasCharge = true, refundsListed = true } = options;
  if (!secretKey.startsWith("sk_test_")) throw new Error("stripe-stub: only test keys");

  let moved = 0;
  let order = 0;
  let toFail = null;
  let toDrop = 0;
  let isSlow = false;          // a refund starts out as pending
  let isLow = false;           // so does this one, until the balance covers it
  const all = new Map();       // every object by id. Names that start with "_" are ours and never shown.
  const answers = new Map();   // by Idempotency-Key
  const requests = [];

  const now = () => outsideNow() + moved;
  const seconds = () => Math.floor(now() / 1000);

  function newId(prefix) {
    let text = "";
    while (text.length < 24) text += randomBytes(18).toString("base64").replace(/[^A-Za-z0-9]/g, "");
    return prefix + "_" + text.slice(0, 24);
  }

  function keep(object) {
    order += 1;
    object._order = order;
    all.set(object.id, object);
    return object;
  }

  function each(kind) {
    return [...all.values()].filter((item) => item.object === kind);
  }

  function lookUp(kind, id, what, param, status) {
    const found = all.get(id);
    if (!found || found.object !== kind) throw noSuch(what, id, param, status);
    return found;
  }

  /* ---- showing an object ---- */

  // Fields left out unless asked for, as Stripe does.
  const HIDDEN = { invoice: ["confirmation_secret", "payments"], charge: ["refunds"] };

  function show(object, expand = []) {
    const out = {};
    const hidden = HIDDEN[object.object] || [];
    for (const name of Object.keys(object)) {
      if (!name.startsWith("_") && !hidden.includes(name)) out[name] = structuredClone(object[name]);
    }
    const wanted = new Map();
    for (const path of expand) {
      const [head, ...rest] = path.split(".");
      if (!wanted.has(head)) wanted.set(head, []);
      if (rest.length) wanted.get(head).push(rest.join("."));
    }
    for (const [name, rest] of wanted) out[name] = expandField(object, name, rest);
    return out;
  }

  function expandField(object, name, rest) {
    if (object.object === "invoice" && name === "payments") return listOf(paymentsOf(object), "/v1/invoice_payments", rest);
    if (object.object === "invoice" && name === "confirmation_secret") {
      const intent = intentOfInvoice(object);
      return intent ? { client_secret: intent.client_secret, type: "payment_intent" } : null;
    }
    if (object.object === "charge" && name === "refunds" && !refundsListed) return undefined;
    if (object.object === "charge" && name === "refunds") return Object.assign(listOf(refundsOf(object).slice(0, 10), "/v1/charges/" + object.id + "/refunds", rest), { has_more: refundsOf(object).length > 10 });
    const value = object[name];
    if (value === null) return null;
    if (typeof value !== "string" || !all.has(value)) throw badParam("parameter_invalid", "This property cannot be expanded (" + name + ").", "expand");
    return show(all.get(value), rest);
  }

  function listOf(rows, url, expand = []) {
    const inner = expand.map((path) => {
      if (!LIST_FIELDS.includes(path.split(".")[0])) throw badParam("parameter_invalid", "This property cannot be expanded (" + path + ").", "expand");
      return path.split(".").slice(1).join(".");
    }).filter(Boolean);
    return { object: "list", data: rows.map((row) => show(row, inner)), has_more: false, url };
  }

  /* ---- cards ---- */

  function newMethod(testCard) {
    const how = TEST_CARDS[testCard];
    if (!how) throw new Error("stripe-stub: no test card called " + testCard);
    return keep({
      id: newId("pm"), object: "payment_method", billing_details: { address: null, email: null, name: null, phone: null, tax_id: null },
      card: { brand: "visa", country: "US", display_brand: "visa", exp_month: 12, exp_year: 2034, fingerprint: "stubfingerprint", funding: "credit", last4: how.last4, wallet: null },
      created: seconds(), customer: null, livemode: false, metadata: {}, type: "card", _how: how, _spent: false
    });
  }

  function attach(method, customerId) {
    if (customerId) method.customer = customerId;
  }

  /* A saved card, checked the way Stripe does before it is charged. */
  function savedMethod(id, customerId) {
    const method = lookUp("payment_method", id, "PaymentMethod", "payment_method", 400);
    if (!method.customer) throw badState("payment_method_unexpected_state", "This PaymentMethod was used without being attached to a Customer, or was detached from one, and may not be used again.");
    if (method.customer !== customerId) throw badState("payment_method_unexpected_state", "The PaymentMethod " + id + " does not belong to the Customer you supplied.");
    return method;
  }

  function cardError(code, message, extra) {
    return Object.assign({ type: "card_error", code, message, doc_url: "https://stripe.com/docs/error-codes" }, extra);
  }

  function declineOf(kind, method) {
    const shown = { payment_method: show(method) };
    if (kind === "bank") return cardError("authentication_required", "Your card was declined. This transaction requires authentication.", Object.assign({ decline_code: "authentication_required" }, shown));
    return cardError("card_declined", "Your card was declined.", Object.assign({ decline_code: "generic_decline" }, shown));
  }

  /* ---- charges and payment intents ---- */

  function newCharge(intent, method, { ok, held }) {
    const amount = intent.amount;
    return keep({
      id: newId("ch"), object: "charge", amount, amount_captured: ok && !held ? amount : 0, amount_refunded: 0, balance_transaction: null,
      captured: ok && !held, created: seconds(), currency: intent.currency, customer: intent.customer, description: intent.description, disputed: false,
      failure_code: ok ? null : "card_declined", failure_message: ok ? null : "Your card was declined.", livemode: false, metadata: Object.assign({}, intent.metadata),
      paid: ok, payment_intent: intent.id, payment_method: method.id,
      payment_method_details: {
        type: "card",
        card: Object.assign({ amount_authorized: ok ? amount : null, brand: "visa", exp_month: 12, exp_year: 2034, last4: method.card.last4 },
          held ? { capture_before: Math.floor((now() + HOLD_LASTS) / 1000) } : {})
      },
      refunded: false, status: ok ? "succeeded" : "failed"
    });
  }

  function newIntent(fields) {
    const id = newId("pi");
    return keep(Object.assign({
      id, object: "payment_intent", allowed_payment_method_types: null, amount: 0, amount_capturable: 0, amount_received: 0, automatic_payment_methods: null,
      canceled_at: null, cancellation_reason: null, capture_method: "automatic_async", client_secret: id + "_secret_" + randomBytes(12).toString("hex"),
      confirmation_method: "automatic", created: seconds(), currency: "usd", customer: null, description: null, last_payment_error: null, latest_charge: null,
      livemode: false, metadata: {}, next_action: null, payment_method: null, payment_method_types: ["card"], processing: null, receipt_email: null,
      setup_future_usage: null, status: "requires_payment_method", _invoice: null
    }, fields));
  }

  function failIntent(intent, method, error, { charged = true } = {}) {
    const charge = charged ? newCharge(intent, method, { ok: false, held: false }) : null;
    intent.status = "requires_payment_method";
    intent.payment_method = null;
    intent.next_action = null;
    if (charge) intent.latest_charge = charge.id;
    intent.last_payment_error = Object.assign(charge ? { charge: charge.id } : {}, error);
    return intent.last_payment_error;
  }

  function passIntent(intent, method) {
    const held = intent.capture_method === "manual";
    const charge = newCharge(intent, method, { ok: true, held });
    intent.payment_method = method.id;
    intent.next_action = null;
    intent.last_payment_error = null;
    intent.latest_charge = charge.id;
    intent.status = held ? "requires_capture" : "succeeded";
    intent.amount_capturable = held ? intent.amount : 0;
    intent.amount_received = held ? 0 : intent.amount;
    if (intent.setup_future_usage) attach(method, intent.customer);
    if (intent._invoice) invoicePaid(all.get(intent._invoice), method);
  }

  function createIntent(params) {
    need(params, "amount", "currency");
    checkAmount(params.amount, "amount");
    checkCurrency(params.currency);
    if (params.customer) lookUp("customer", params.customer, "customer", "customer", 400);
    const automatic = params.automatic_payment_methods;
    if (automatic && params.allowed_payment_method_types) throw badParam("parameter_invalid", "You may only specify one of these parameters: automatic_payment_methods, allowed_payment_method_types.", "allowed_payment_method_types");
    if (params.off_session && !params.confirm) throw badParam("parameter_invalid", "The parameter off_session can only be used with confirm=true.", "off_session");
    if (params.confirm && !params.payment_method) throw badParam("parameter_missing", "You cannot confirm this PaymentIntent because it's missing a payment method.", "payment_method");
    const redirects = !params.allowed_payment_method_types && !(automatic && automatic.allow_redirects === "never");
    if (params.confirm && redirects && !params.return_url) throw badParam("parameter_missing", "This PaymentIntent is configured to accept payment methods that may redirect. You must provide a return_url.", "return_url");
    const method = params.payment_method ? savedMethod(params.payment_method, params.customer) : null;
    const intent = newIntent({
      amount: params.amount, currency: params.currency, customer: params.customer || null, description: params.description || null, metadata: params.metadata || {},
      allowed_payment_method_types: params.allowed_payment_method_types || null, payment_method_types: params.allowed_payment_method_types || ["card", "link", "cashapp"],
      automatic_payment_methods: params.allowed_payment_method_types ? null : { allow_redirects: "always", enabled: true, ...automatic },
      capture_method: params.capture_method || "automatic_async", setup_future_usage: params.setup_future_usage || null
    });
    if (!params.confirm) return intent;
    if (!params.off_session) throw new Error("stripe-stub: confirming on the server is only covered with off_session");
    const how = method._how.later;
    if (how === "ok") {
      passIntent(intent, method);
      return intent;
    }
    const error = failIntent(intent, method, declineOf(how, method));
    throw new StripeError(402, Object.assign({}, error, { payment_intent: show(intent) }));
  }

  function wrongState(intent, verb) {
    const what = intent.object === "setup_intent" ? "SetupIntent" : "PaymentIntent";
    const code = intent.object === "setup_intent" ? "setup_intent_unexpected_state" : "payment_intent_unexpected_state";
    return badState(code, "You cannot " + verb + " this " + what + " because it has a status of " + intent.status + ".", { [intent.object]: show(intent) });
  }

  function captureIntent(intent, params) {
    if (intent.status !== "requires_capture") throw wrongState(intent, "capture");
    const amount = params.amount_to_capture === undefined ? intent.amount_capturable : params.amount_to_capture;
    if (amount < 1) throw badParam("parameter_invalid_integer", "This value must be greater than or equal to 1.", "amount_to_capture");
    if (amount > intent.amount_capturable) throw badState("amount_too_large", "The amount_to_capture is greater than the capturable amount.", { param: "amount_to_capture" });
    const charge = all.get(intent.latest_charge);
    charge.captured = true;
    charge.amount_captured = amount;
    intent.status = "succeeded";
    intent.amount_received = amount;
    intent.amount_capturable = 0;
    return intent;
  }

  function endIntent(intent, reason) {
    intent.status = "canceled";
    intent.amount_capturable = 0;
    intent.next_action = null;
    intent.canceled_at = seconds();
    intent.cancellation_reason = reason;
    return intent;
  }

  function cancelIntent(intent, params) {
    if (intent.status === "succeeded" || intent.status === "canceled") throw wrongState(intent, "cancel");
    if (intent._invoice) throw badState("payment_intent_unexpected_state", "You cannot cancel this PaymentIntent because it belongs to an invoice. Void the invoice instead.", { payment_intent: show(intent) });
    return endIntent(intent, params.cancellation_reason || null);
  }

  /* ---- setup intents ---- */

  function createSetup(params) {
    if (params.customer) lookUp("customer", params.customer, "customer", "customer", 400);
    if (params.automatic_payment_methods && params.allowed_payment_method_types) throw badParam("parameter_invalid", "You may only specify one of these parameters: automatic_payment_methods, allowed_payment_method_types.", "allowed_payment_method_types");
    const id = newId("seti");
    return keep({
      id, object: "setup_intent", allowed_payment_method_types: params.allowed_payment_method_types || null, automatic_payment_methods: params.automatic_payment_methods || null,
      cancellation_reason: null, client_secret: id + "_secret_" + randomBytes(12).toString("hex"), created: seconds(), customer: params.customer || null,
      description: params.description || null, last_setup_error: null, latest_attempt: null, livemode: false, mandate: null, metadata: params.metadata || {}, next_action: null,
      payment_method: null, payment_method_types: params.allowed_payment_method_types || ["card", "link"], status: "requires_payment_method", usage: params.usage || "off_session"
    });
  }

  function cancelSetup(intent, params) {
    if (intent.status === "succeeded" || intent.status === "canceled") throw wrongState(intent, "cancel");
    intent.status = "canceled";
    intent.next_action = null;
    intent.cancellation_reason = params.cancellation_reason || null;
    return intent;
  }

  /* ---- the customer on the page ---- */

  function confirm(intentId, testCard, { approve } = {}) {
    const intent = all.get(intentId);
    if (!intent || !["payment_intent", "setup_intent"].includes(intent.object)) throw new Error("stripe-stub: no intent " + intentId);
    const setup = intent.object === "setup_intent";
    const waiting = intent.status === "requires_action";
    if (!waiting && !["requires_payment_method", "requires_confirmation"].includes(intent.status)) throw new Error("stripe-stub: the customer can not pay an intent that is " + intent.status);
    if (!testCard && !waiting) throw new Error("stripe-stub: which card?");
    const method = testCard ? newMethod(testCard) : all.get(intent.payment_method);
    const how = method._how.onPage;
    // The answer to a waiting try is the end of that try, not another one.
    if (setup && (testCard || !intent.latest_attempt)) intent.latest_attempt = newId("setatt");

    const pass = () => {
      if (!setup) return passIntent(intent, method);
      Object.assign(intent, { status: "succeeded", payment_method: method.id, next_action: null, last_setup_error: null });
      return attach(method, intent.customer);
    };
    const refuse = (error, left) => {
      if (!setup) return failIntent(intent, method, error, left);
      return Object.assign(intent, { status: "requires_payment_method", payment_method: null, next_action: null, last_setup_error: error });
    };

    if (how === "declined") {
      refuse(declineOf("declined", method));
    } else if (how === "bank" && approve === undefined) {
      Object.assign(intent, { status: "requires_action", payment_method: method.id, next_action: { type: "use_stripe_sdk", use_stripe_sdk: {} } });
      intent[setup ? "last_setup_error" : "last_payment_error"] = null;
    } else if (how === "bank" && approve === false) {
      refuse(cardError(setup ? "setup_intent_authentication_failure" : "payment_intent_authentication_failure", "We are unable to authenticate your payment method. Please choose a different payment method and try again.", { payment_method: show(method) }), { charged: bankNoHasCharge });
    } else {
      pass();
    }
    return show(intent);
  }

  /* ---- refunds and disputes ---- */

  function refundsOf(charge) {
    return each("refund").filter((refund) => refund.charge === charge.id).reverse();
  }

  function chargeOf(intentId, param) {
    const intent = lookUp("payment_intent", intentId, "payment_intent", param, 404);
    const charge = intent.latest_charge ? all.get(intent.latest_charge) : null;
    if (intent.status !== "succeeded" || !charge) throw badState("charge_not_refundable", "This PaymentIntent (" + intentId + ") does not have a successful charge to refund.");
    return charge;
  }

  function createRefund(params) {
    need(params, "payment_intent");
    const charge = chargeOf(params.payment_intent, "payment_intent");
    const gone = refundsOf(charge).filter((refund) => !isBack(refund)).reduce((sum, refund) => sum + refund.amount, 0);
    const left = charge.amount_captured - gone;
    const amount = params.amount === undefined ? left : params.amount;
    if (amount < 1 && left > 0) throw badParam("parameter_invalid_integer", "Invalid positive integer", "amount");
    if (left === 0) throw badState("charge_already_refunded", "Charge " + charge.id + " has already been refunded.");
    if (amount > left) throw badState("amount_too_large", "Refund amount (" + amount + ") is greater than the amount left on the charge (" + left + ").", { param: "amount" });
    charge.amount_refunded += amount;
    charge.refunded = charge.amount_refunded === charge.amount;
    const waits = isLow ? { status: "pending", pending_reason: "insufficient_funds" } : { status: isSlow ? "pending" : "succeeded" };
    return newRefund(charge, amount, Object.assign({ metadata: params.metadata || {}, reason: params.reason || null }, waits));
  }

  function newRefund(charge, amount, more) {
    return keep(Object.assign({
      id: newId("re"), object: "refund", amount, balance_transaction: newId("txn"), charge: charge.id, created: seconds(), currency: charge.currency,
      metadata: {}, payment_intent: charge.payment_intent, payment_method: charge.payment_method, reason: null, receipt_number: null, status: "succeeded"
    }, more));
  }

  const isBack = (refund) => refund.status === "failed" || refund.status === "canceled";

  /* The bank could not put the money on the card. It is back with the shop, and the refund says why. */
  function failRefund(refundId, reason = "expired_or_canceled_card") {
    const refund = lookUp("refund", refundId, "refund");
    if (isBack(refund)) throw new Error("stripe-stub: this refund has failed already");
    Object.assign(refund, { status: "failed", failure_reason: reason, failure_balance_transaction: newId("txn") });
    delete refund.pending_reason;
    const charge = all.get(refund.charge);
    if (failedLeavesSum) charge.amount_refunded -= refund.amount;
    charge.refunded = charge.amount_refunded === charge.amount;
    return show(refund);
  }

  function passRefund(refundId) {
    const refund = lookUp("refund", refundId, "refund");
    if (refund.status !== "pending") throw new Error("stripe-stub: this refund is " + refund.status);
    refund.status = "succeeded";
    delete refund.pending_reason;
    return show(refund);
  }

  function dispute(intentId) {
    const charge = chargeOf(intentId, "payment_intent");
    charge.disputed = true;
    return show(keep({
      id: newId("du"), object: "dispute", amount: charge.amount_captured, balance_transactions: [], charge: charge.id, created: seconds(), currency: charge.currency,
      is_charge_refundable: false, livemode: false, metadata: {}, payment_intent: intentId, reason: "fraudulent", status: "needs_response"
    }));
  }

  /* ---- plans ---- */

  function newPrice(data, param) {
    need(data, "currency", "product", "unit_amount", "recurring");
    need(data.recurring, "interval");
    checkCurrency(data.currency, param + "[currency]");
    checkAmount(data.unit_amount, param + "[unit_amount]");
    lookUp("product", data.product, "product", param + "[product]", 400);
    return {
      id: newId("price"), object: "price", active: true, billing_scheme: "per_unit", created: seconds(), currency: data.currency, livemode: false, lookup_key: null, metadata: {},
      nickname: null, product: data.product, recurring: { interval: data.recurring.interval, interval_count: data.recurring.interval_count || 1, meter: null, trial_period_days: null, usage_type: "licensed" },
      type: "recurring", unit_amount: data.unit_amount, unit_amount_decimal: String(data.unit_amount)
    };
  }

  function newItem(sub, price, start, end) {
    return {
      id: newId("si"), object: "subscription_item", billing_thresholds: null, created: seconds(), current_period_end: end, current_period_start: start, current_trial: null,
      discounts: [], metadata: {}, price, quantity: 1, subscription: sub.id, tax_rates: []
    };
  }

  function amountOf(sub) {
    return sub.items.data.reduce((sum, item) => sum + item.price.unit_amount * item.quantity, 0);
  }

  function paymentsOf(invoice) {
    return each("invoice_payment").filter((row) => row.invoice === invoice.id);
  }

  function intentOfInvoice(invoice) {
    const row = paymentsOf(invoice)[0];
    return row ? all.get(row.payment.payment_intent) : null;
  }

  function newInvoice(sub, reason, amount) {
    const invoice = keep({
      id: newId("in"), object: "invoice", amount_due: amount, amount_paid: 0, amount_remaining: amount, attempt_count: 0, attempted: false, auto_advance: true, billing_reason: reason,
      collection_method: "charge_automatically", created: seconds(), currency: sub.currency, customer: sub.customer, livemode: false, metadata: {}, number: null,
      parent: { quote_details: null, subscription_details: { metadata: Object.assign({}, sub.metadata), subscription: sub.id }, type: "subscription_details" },
      period_end: sub.items.data[0].current_period_end, period_start: sub.items.data[0].current_period_start, status: "draft", subtotal: amount, total: amount
    });
    sub.latest_invoice = invoice.id;
    return invoice;
  }

  /* From draft to open: this is when Stripe makes the payment intent. */
  function finalize(invoice) {
    const intent = newIntent({
      amount: invoice.amount_due, currency: invoice.currency, customer: invoice.customer, allowed_payment_method_types: ["card"], setup_future_usage: "off_session",
      description: invoice.billing_reason === "subscription_create" ? "Subscription creation" : "Subscription update", _invoice: invoice.id
    });
    keep({
      id: newId("inpay"), object: "invoice_payment", amount_paid: null, amount_requested: invoice.amount_due, created: seconds(), currency: invoice.currency, invoice: invoice.id,
      is_default: true, livemode: false, payment: { type: "payment_intent", payment_intent: intent.id }, status: "open", status_transitions: { canceled_at: null, paid_at: null }
    });
    invoice.status = "open";
    invoice.number = "STUB-" + String(invoice._order).padStart(4, "0");
    return intent;
  }

  function invoicePaid(invoice, method) {
    const sub = all.get(invoice.parent.subscription_details.subscription);
    Object.assign(invoice, { status: "paid", amount_paid: invoice.amount_due, amount_remaining: 0, attempted: true });
    const row = paymentsOf(invoice)[0];
    Object.assign(row, { status: "paid", amount_paid: invoice.amount_due });
    row.status_transitions.paid_at = seconds();
    if (sub.status !== "canceled" && sub.status !== "incomplete_expired") sub.status = "active";
    if (sub.payment_settings.save_default_payment_method === "on_subscription") sub.default_payment_method = method.id;
  }

  function voidInvoice(invoice) {
    if (invoice.status !== "open" && invoice.status !== "uncollectible") throw badState("invoice_not_editable", "You can only void an open invoice. This one is " + invoice.status + ".");
    invoice.status = "void";
    for (const row of paymentsOf(invoice)) {
      row.status = "canceled";
      row.status_transitions.canceled_at = seconds();
      endIntent(all.get(row.payment.payment_intent), "void_invoice");
    }
    return invoice;
  }

  /* An open bill, paid now with a card that is on the customer. */
  function payInvoice(invoice, params) {
    if (invoice.status === "paid") throw badState(undefined, "Invoice is already paid");
    if (invoice.status !== "open") throw badState("invoice_not_editable", "This invoice can not be paid. It is " + invoice.status + ".");
    if (params.off_session === false) throw badParam("parameter_invalid", "stripe-stub: only off_session=true is covered.", "off_session");
    const sub = all.get(invoice.parent.subscription_details.subscription);
    const method = savedMethod(params.payment_method || sub.default_payment_method, invoice.customer);
    const intent = intentOfInvoice(invoice);
    const how = method._how.later;
    if (how === "ok") {
      passIntent(intent, method);
      return invoice;
    }
    const error = failIntent(intent, method, declineOf(how, method));
    throw new StripeError(402, Object.assign({}, error, { payment_intent: show(intent) }));
  }

  function createSubscription(params) {
    need(params, "customer", "items");
    lookUp("customer", params.customer, "customer", "customer", 400);
    if (params.payment_behavior !== "default_incomplete") throw badParam("parameter_invalid", "stripe-stub: only payment_behavior=default_incomplete is covered.", "payment_behavior");
    const prices = params.items.map((item, i) => {
      need(item, "price_data");
      return newPrice(item.price_data, "items[" + i + "][price_data]");
    });
    if (prices.length !== 1) throw badParam("parameter_invalid", "stripe-stub: only one item is covered.", "items");
    const start = seconds();
    const settings = params.payment_settings || {};
    const sub = keep({
      id: newId("sub"), object: "subscription", billing_cycle_anchor: start, cancel_at: null, cancel_at_period_end: false, canceled_at: null, collection_method: "charge_automatically",
      created: start, currency: prices[0].currency, customer: params.customer, default_payment_method: null, default_source: null, description: params.description || null, ended_at: null,
      items: { object: "list", data: [], has_more: false, url: "/v1/subscription_items" }, latest_invoice: null, livemode: false, metadata: params.metadata || {},
      payment_settings: { payment_method_options: null, payment_method_types: settings.payment_method_types || null, save_default_payment_method: settings.save_default_payment_method || "off" },
      start_date: start, status: "incomplete", trial_end: null, trial_start: null, _anchorDay: new Date(now()).getUTCDate(), _proration: 0
    });
    const recurring = prices[0].recurring;
    const end = Math.floor(addInterval(start * 1000, recurring.interval, recurring.interval_count, sub._anchorDay) / 1000);
    sub.items.data.push(newItem(sub, prices[0], start, end));
    finalize(newInvoice(sub, "subscription_create", amountOf(sub)));
    return sub;
  }

  function updateSubscription(sub, params) {
    if (sub.status === "canceled" || sub.status === "incomplete_expired") throw badState("invalid_canceled_subscription_fields", "A canceled subscription can only update its cancellation_details and metadata.");
    const names = Object.keys(params).filter((name) => name !== "expand" && name !== "metadata");
    if (sub.status === "incomplete" && names.length) throw badState("resource_missing", "This subscription cannot be updated in its current status of incomplete. Only metadata and default_source can be updated.");
    if (params.default_payment_method) {
      const method = lookUp("payment_method", params.default_payment_method, "PaymentMethod", "default_payment_method", 400);
      if (method.customer !== sub.customer) throw badState("resource_missing", "The customer does not have a payment method with the ID " + method.id + ".", { param: "default_payment_method" });
      sub.default_payment_method = method.id;
    }
    if (params.cancel_at_period_end !== undefined) {
      sub.cancel_at_period_end = params.cancel_at_period_end;
      sub.cancel_at = params.cancel_at_period_end ? sub.items.data[0].current_period_end : null;
      sub.canceled_at = params.cancel_at_period_end ? seconds() : null;
    }
    if (params.metadata) Object.assign(sub.metadata, params.metadata);
    if (params.items) changeItems(sub, params);
    return sub;
  }

  function changeItems(sub, params) {
    const before = amountOf(sub);
    const first = sub.items.data[0];
    const was = first.price.recurring.interval;
    params.items.forEach((given, i) => {
      need(given, "price_data");
      const price = newPrice(given.price_data, "items[" + i + "][price_data]");
      if (price.currency !== sub.currency) throw badState("parameter_invalid", "The price's currency is not the subscription's.");
      // Without an id Stripe adds a second item beside the first, and bills both.
      if (!given.id) return sub.items.data.push(newItem(sub, price, first.current_period_start, first.current_period_end));
      const item = sub.items.data.find((row) => row.id === given.id);
      if (!item) throw noSuch("subscription_item", given.id, "items[" + i + "][id]", 400);
      item.price = price;
      return item;
    });
    if (first.price.recurring.interval !== was) return bill(sub, null, now()); // another interval: a new period and a bill at once
    // Half of the difference stands in for the days left. Only the difference from "none" matters here.
    if (params.proration_behavior !== "none") sub._proration += Math.round((amountOf(sub) - before) / 2);
    return sub;
  }

  function endSubscription(sub, status = "canceled") {
    Object.assign(sub, { status, ended_at: seconds(), canceled_at: sub.canceled_at || seconds() });
    return sub;
  }

  /* The next period and its invoice. outcome: "paid", "failed", "draft", or null to let the saved card decide. */
  function bill(sub, outcome, startMs) {
    const recurring = sub.items.data[0].price.recurring;
    const start = startMs === undefined ? sub.items.data[0].current_period_end : Math.floor(startMs / 1000);
    const end = Math.floor(addInterval(start * 1000, recurring.interval, recurring.interval_count, sub._anchorDay) / 1000);
    for (const item of sub.items.data) Object.assign(item, { current_period_start: start, current_period_end: end });
    const invoice = newInvoice(sub, "subscription_cycle", amountOf(sub) + sub._proration);
    sub._proration = 0;
    if (outcome === "draft") return invoice;
    const intent = finalize(invoice);
    const method = sub.default_payment_method ? all.get(sub.default_payment_method) : null;
    const how = outcome === "paid" ? "ok" : outcome === "failed" ? "declined" : method && method.customer ? method._how.later : "declined";
    invoice.attempted = true;
    invoice.attempt_count = 1;
    if (how === "ok") {
      passIntent(intent, method);
    } else {
      failIntent(intent, method || newMethod("pm_card_chargeDeclined"), declineOf(how, method || newMethod("pm_card_chargeDeclined")));
      sub.status = "past_due";
    }
    return invoice;
  }

  function renew(subscriptionId, outcome = null) {
    if (![null, "paid", "failed", "draft"].includes(outcome)) throw new Error("stripe-stub: renew takes paid, failed or draft");
    const sub = all.get(subscriptionId);
    if (!sub || !["active", "past_due"].includes(sub.status)) throw new Error("stripe-stub: nothing to renew");
    if (sub.cancel_at_period_end) return show(endSubscription(sub));
    return show(bill(sub, outcome));
  }

  /* ---- time ---- */

  /* The next thing that falls due, as { at, run }. */
  function nextDue() {
    const due = [];
    for (const sub of each("subscription")) {
      if (sub.status === "active" || sub.status === "past_due") due.push({ at: sub.items.data[0].current_period_end * 1000, run: () => renew(sub.id) });
      if (sub.status === "incomplete") due.push({ at: sub.created * 1000 + FIRST_PAYMENT_WITHIN, run: () => expireFirst(sub) });
    }
    for (const intent of each("payment_intent")) {
      if (intent.status !== "requires_capture") continue;
      const charge = all.get(intent.latest_charge);
      due.push({ at: charge.payment_method_details.card.capture_before * 1000, run: () => endIntent(intent, "automatic") });
    }
    return due.sort((a, b) => a.at - b.at)[0] || null;
  }

  function expireFirst(sub) {
    const invoice = all.get(sub.latest_invoice);
    if (invoice.status === "open") voidInvoice(invoice);
    endSubscription(sub, "incomplete_expired");
  }

  function advance(ms) {
    const target = now() + ms;
    for (let due = nextDue(); due && due.at <= target; due = nextDue()) {
      moved += Math.max(0, due.at - now());
      due.run();
    }
    moved += Math.max(0, target - now());
  }

  /* ---- the addresses ---- */

  function page(rows, params, url) {
    const limit = params.limit === undefined ? 10 : params.limit;
    if (limit < 1 || limit > 100) throw badParam("parameter_invalid_integer", "limit must be between 1 and 100", "limit");
    const sorted = rows.sort((a, b) => b._order - a._order);
    const newestFirst = params.starting_after ? sorted.slice(sorted.findIndex((row) => row.id === params.starting_after) + 1) : sorted;
    const out = listOf(newestFirst.slice(0, limit), url, params.expand);
    out.has_more = newestFirst.length > limit;
    return out;
  }

  const ROUTES = [
    ["POST", "/v1/customers", PARAMS.customerCreate, (id, p) => {
      if (p.email !== undefined && !/^[^\s@]+@[^\s@]+$/.test(p.email)) throw badParam("email_invalid", "Invalid email address: " + p.email, "email");
      return keep({ id: newId("cus"), object: "customer", balance: 0, created: seconds(), description: p.description || null, email: p.email || null, livemode: false, metadata: p.metadata || {}, name: p.name || null, phone: p.phone || null });
    }],
    ["POST", "/v1/payment_intents", PARAMS.intentCreate, (id, p) => createIntent(p)],
    ["GET", "/v1/payment_intents/:id", PARAMS.read, (id) => lookUp("payment_intent", id, "payment_intent", "intent")],
    ["POST", "/v1/payment_intents/:id/capture", PARAMS.capture, (id, p) => captureIntent(lookUp("payment_intent", id, "payment_intent", "intent"), p)],
    ["POST", "/v1/payment_intents/:id/cancel", PARAMS.intentCancel, (id, p) => cancelIntent(lookUp("payment_intent", id, "payment_intent", "intent"), p)],
    ["POST", "/v1/setup_intents", PARAMS.setupCreate, (id, p) => createSetup(p)],
    ["GET", "/v1/setup_intents/:id", PARAMS.read, (id) => lookUp("setup_intent", id, "setupintent", "intent")],
    ["POST", "/v1/setup_intents/:id/cancel", PARAMS.setupCancel, (id, p) => cancelSetup(lookUp("setup_intent", id, "setupintent", "intent"), p)],
    ["POST", "/v1/refunds", PARAMS.refundCreate, (id, p) => createRefund(p)],
    ["GET", "/v1/refunds", PARAMS.refundList, (id, p) => {
      const rows = each("refund").filter((row) => (!p.payment_intent || row.payment_intent === p.payment_intent) && (!p.charge || row.charge === p.charge));
      return page(rows, p, "/v1/refunds");
    }],
    ["GET", "/v1/payment_methods/:id", PARAMS.read, (id) => lookUp("payment_method", id, "PaymentMethod", "payment_method")],
    ["POST", "/v1/payment_methods/:id/detach", PARAMS.read, (id) => {
      const method = lookUp("payment_method", id, "PaymentMethod", "payment_method");
      if (!method.customer) throw badState("payment_method_unexpected_state", "The payment method you provided is not attached to a customer so detachment is impossible.");
      method.customer = null;
      return method;
    }],
    ["POST", "/v1/products", PARAMS.productCreate, (id, p) => {
      need(p, "name");
      if (p.id && all.has(p.id)) throw badState("resource_already_exists", "Product already exists.", { param: "id" });
      return keep({ id: p.id || newId("prod"), object: "product", active: true, created: seconds(), default_price: null, description: p.description || null, livemode: false, metadata: p.metadata || {}, name: p.name });
    }],
    ["POST", "/v1/subscriptions", PARAMS.subscriptionCreate, (id, p) => createSubscription(p)],
    ["GET", "/v1/subscriptions/:id", PARAMS.read, (id) => lookUp("subscription", id, "subscription")],
    ["POST", "/v1/subscriptions/:id", PARAMS.subscriptionUpdate, (id, p) => updateSubscription(lookUp("subscription", id, "subscription"), p)],
    ["DELETE", "/v1/subscriptions/:id", PARAMS.subscriptionCancel, (id) => {
      const sub = lookUp("subscription", id, "subscription");
      if (sub.status === "canceled" || sub.status === "incomplete_expired") throw noSuch("subscription", id);
      return endSubscription(sub);
    }],
    ["GET", "/v1/invoices", PARAMS.invoiceList, (id, p) => {
      if (p.subscription) lookUp("subscription", p.subscription, "subscription", "subscription");
      const rows = each("invoice").filter((row) => (!p.subscription || row.parent.subscription_details.subscription === p.subscription) && (!p.customer || row.customer === p.customer) && (!p.status || row.status === p.status));
      return page(rows, p, "/v1/invoices");
    }],
    ["GET", "/v1/invoices/:id", PARAMS.read, (id) => lookUp("invoice", id, "invoice", "invoice")],
    ["POST", "/v1/invoices/:id/pay", PARAMS.invoicePay, (id, p) => payInvoice(lookUp("invoice", id, "invoice", "invoice"), p)],
    ["POST", "/v1/invoices/:id/void", PARAMS.read, (id) => voidInvoice(lookUp("invoice", id, "invoice", "invoice"))],
    ["GET", "/v1/invoice_payments", PARAMS.invoicePaymentList, (id, p) => {
      if (p.payment) need(p.payment, "type");
      const intentId = p.payment && p.payment.payment_intent;
      const rows = each("invoice_payment").filter((row) => (!p.invoice || row.invoice === p.invoice) && (!intentId || row.payment.payment_intent === intentId) && (!p.status || row.status === p.status));
      return page(rows, p, "/v1/invoice_payments");
    }]
  ];

  function route(method, path) {
    for (const [verb, pattern, spec, run] of ROUTES) {
      if (verb !== method) continue;
      const found = new RegExp("^" + pattern.replace(":id", "([^/]+)") + "$").exec(path);
      if (found) return { spec, run, id: found[1] ? decodeURIComponent(found[1]) : null };
    }
    throw new StripeError(404, { type: "invalid_request_error", message: "Unrecognized request URL (" + method + ": " + path + ").", param: undefined }, { checked: false });
  }

  /* ---- one request ---- */

  function sameKey(given) {
    const want = Buffer.from("Bearer " + secretKey);
    const got = Buffer.from(String(given || ""));
    return want.length === got.length && timingSafeEqual(want, got);
  }

  function checkHeaders(req, text) {
    if (!sameKey(req.headers.authorization)) {
      // Stripe quotes the key that was sent, partly masked. The adapter must not pass that on.
      const sent = String(req.headers.authorization || "").replace(/^Bearer /, "");
      throw new StripeError(401, { type: "invalid_request_error", message: "Invalid API Key provided: " + sent }, { checked: false });
    }
    if (req.headers["stripe-version"] !== API_VERSION) throw badParam("parameter_invalid", "stripe-stub: Stripe-Version must be " + API_VERSION);
    if (req.method === "POST" && String(req.headers["content-type"]).split(";")[0] !== "application/x-www-form-urlencoded") throw badParam("parameter_invalid", "Invalid request: the body must be form-encoded.");
    if (req.method !== "POST" && text) throw badParam("parameter_invalid", "stripe-stub: only a POST has a body.");
  }

  function carryOut(method, path, raw) {
    try {
      const { spec, run, id } = route(method, path);
      const params = checkObject(spec, raw, "");
      const result = run(id, params);
      return { status: 200, body: JSON.stringify(result.object === "list" ? result : show(result, params.expand)), keep: true };
    } catch (err) {
      if (err instanceof StripeError) return { status: err.status, body: JSON.stringify({ error: err.error }), keep: err.keep };
      throw err;
    }
  }

  /* The same key and the same request: the first answer again. The same key and another request: refused. */
  function withKey(req, path, text, raw) {
    const key = req.method === "POST" ? req.headers["idempotency-key"] : null;
    if (!key) return carryOut(req.method, path, raw);
    const known = answers.get(key);
    if (known) {
      if (known.path === path && known.text === text) return Object.assign({ replayed: true }, known.answer);
      return { status: 400, body: JSON.stringify({ error: { type: "idempotency_error", message: "Keys for idempotent requests can only be used with the same parameters they were first used with." } }) };
    }
    const answer = carryOut(req.method, path, raw);
    if (answer.keep) answers.set(key, { path, text, answer });
    return answer;
  }

  function injected() {
    if (!toFail || toFail.times <= 0) return null;
    toFail.times -= 1;
    const type = toFail.status === 429 ? "invalid_request_error" : "api_error";
    const headers = toFail.shouldRetry === undefined ? {} : { "stripe-should-retry": String(toFail.shouldRetry) };
    return { status: toFail.status, headers, body: JSON.stringify({ error: { type, code: toFail.status === 429 ? "rate_limit" : undefined, message: "stripe-stub: asked to fail." } }) };
  }

  function answerTo(req, url, text) {
    const raw = parseForm(req.method === "POST" ? text : url.search.slice(1));
    const headers = Object.assign({}, req.headers);
    delete headers.authorization;
    requests.push({ method: req.method, path: url.pathname, body: raw, headers });
    try {
      checkHeaders(req, text);
    } catch (err) {
      return { status: err.status, body: JSON.stringify({ error: err.error }) };
    }
    return injected() || withKey(req, url.pathname, text, raw);
  }

  const server = createServer((req, res) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      let answer;
      try {
        answer = answerTo(req, new URL(req.url, "http://stub"), Buffer.concat(chunks).toString("utf8"));
      } catch (err) {
        // A mistake in the stub or in the test. Said out loud, and not worth another try.
        answer = { status: 501, headers: { "stripe-should-retry": "false" }, body: JSON.stringify({ error: { type: "api_error", message: String(err.message) } }) };
      }
      if (toDrop > 0) {
        toDrop -= 1;
        req.socket.destroy();
        return;
      }
      res.writeHead(answer.status, Object.assign({ "Content-Type": "application/json", "Request-Id": newId("req") }, answer.replayed ? { "Idempotent-Replayed": "true" } : {}, answer.headers));
      res.end(answer.body);
    });
  });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });

  /* ---- events ---- */

  function signedEvent(type, object) {
    const about = typeof object === "string" ? find(object) : object;
    const event = {
      id: newId("evt"), object: "event", api_version: API_VERSION, created: seconds(), data: { object: about }, livemode: false, pending_webhooks: 1,
      request: { id: null, idempotency_key: null }, type
    };
    const body = JSON.stringify(event);
    return { event, body, signature: signBody(body, webhookSecret, seconds()) };
  }

  async function sendEvent(type, object, toUrl) {
    const { event, body, signature } = signedEvent(type, object);
    const res = await fetch(toUrl, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8", "Stripe-Signature": signature }, body });
    return { status: res.status, text: await res.text(), event };
  }

  function find(id) {
    if (!all.has(id)) throw new Error("stripe-stub: nothing with the id " + id);
    return show(all.get(id));
  }

  return {
    url: "http://127.0.0.1:" + server.address().port,
    close: () => new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    }),
    now, confirm, requests, sendEvent, signedEvent, renew, advance, dispute, find,
    failRefund, passRefund,
    slowRefunds: (on) => { isSlow = on; },
    lowBalance: (on) => { isLow = on; },
    forgetKeys: () => answers.clear(),
    refundOutside: (intentId, cents) => show(createRefund({ payment_intent: intentId, amount: cents, reason: "requested_by_customer" })),
    fail: (times, status = 500, { shouldRetry } = {}) => { toFail = { times, status, shouldRetry }; },
    drop: (times = 1) => { toDrop = times; }
  };
}
