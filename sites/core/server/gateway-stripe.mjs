/* The Stripe side of the payment interface (API.md section 8).

   Plain fetch and form-encoded bodies, no Stripe library, so the same file runs
   in Node 22 and in Deno. Every name sent or read here was checked against the
   type definitions of Stripe's own library for API version 2026-12-16.endive.

   Three rules hold the money safe:

   1. Calls that create something (customer, intent, charge, refund,
      subscription) carry an Idempotency-Key made from our own id. Sent twice,
      Stripe answers the second with the first result instead of doing it again.
   2. Calls that move an existing intent along (capture, cancel, detach) cannot
      be done twice on Stripe's side. They carry a key that is fresh for each
      call, so a retry inside the call is still one request to Stripe, and a
      refusal from earlier can never be replayed once the intent has moved on.
      When Stripe refuses, the intent is read back: if the work was already
      done, the call answers as done.
   3. A failure never looks like success. A declined saved card is a state
      ("failed"); everything else throws { code: "gateway", status, message }.

   Nothing here logs, and no thrown error carries a key. */

const FORM = "application/x-www-form-urlencoded";
const EVENT_MAX_AGE_SECONDS = 300;
const PLAN_INTERVALS = ["day", "week", "month", "year"];
const ID_SHAPE = /^[A-Za-z0-9_]+$/;

/* Stripe's PaymentIntent statuses in our words, while the customer is on the page. */
const ON_THE_PAGE = {
  requires_payment_method: "open",
  requires_confirmation: "open",
  requires_action: "needs_action",
  processing: "processing",
  requires_capture: "authorized",
  succeeded: "succeeded",
  canceled: "canceled"
};

/* The same statuses for a saved card charged with nobody there. The three
   that wait for the customer are the end of the road: no one will retry or
   approve, so they are final. */
const NOT_PRESENT = Object.assign({}, ON_THE_PAGE, {
  requires_payment_method: "failed",
  requires_confirmation: "failed",
  requires_action: "failed"
});

/* A SetupIntent has no capture step and is always done on the page. */
const SAVING_A_CARD = {
  requires_payment_method: "open",
  requires_confirmation: "open",
  requires_action: "needs_action",
  processing: "processing",
  succeeded: "succeeded",
  canceled: "canceled"
};

const NEEDS_BANK = { code: "authentication_required", message: "The bank needs the cardholder to approve this payment." };
const DID_NOT_GO_THROUGH = { code: "payment_failed", message: "The payment did not go through." };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/* ---------- errors ---------- */

function failure(status, message, detail) {
  const err = new Error(message);
  err.code = "gateway";
  err.status = status;
  if (detail) err.detail = detail;
  return err;
}

/* Refused here, before anything is sent to Stripe. */
function refuse(message) {
  return failure(400, message);
}

function badSignature() {
  const err = new Error("This event did not come from the payment service.");
  err.code = "bad_signature";
  return err;
}

/* ---------- checks on what the caller passed ---------- */

function needText(value, what) {
  if (typeof value !== "string" || value.length === 0) throw refuse(what + " is missing.");
  return value;
}

/* Ids that end up in a path: nothing but letters, digits and underscores, so an id can never reach another address. */
function needPathId(value, what) {
  needText(value, what);
  if (!ID_SHAPE.test(value)) throw refuse(what + " is not an id.");
  return value;
}

/* Money is whole cents above zero. A missing amount is never read as "all of it". */
function needCents(value, what) {
  if (!Number.isInteger(value) || value <= 0) throw refuse(what + " needs a whole number of cents above zero.");
  return value;
}

/* tables.js keeps payments in "usd" by default, so that is the default here too. */
function currencyCode(value) {
  if (value === undefined || value === null || value === "") return "usd";
  const code = String(value).toLowerCase();
  if (!/^[a-z]{3}$/.test(code)) throw refuse("The currency is not a three-letter code.");
  return code;
}

function clip(value, max) {
  if (value === undefined || value === null) return undefined;
  const out = String(value).trim().slice(0, max);
  return out.length ? out : undefined;
}

/* Stripe metadata: at most 50 keys, keys up to 40 characters, values up to 500.
   Ours go in last, so a caller cannot overwrite the marks this file reads back. */
function metadata(meta, own) {
  const out = {};
  const names = Object.keys(meta || {}).slice(0, 40);
  for (const name of names) {
    const value = meta[name];
    if (value === undefined || value === null) continue;
    const key = name.replace(/[^A-Za-z0-9_.-]/g, "_").slice(0, 40);
    out[key] = (typeof value === "object" ? JSON.stringify(value) : String(value)).slice(0, 500);
  }
  return Object.assign(out, own);
}

/* ---------- form encoding ---------- */

/* encodeURIComponent leaves these five alone. Stripe's library encodes them too. */
function percent(value) {
  return encodeURIComponent(String(value)).replace(/[!'()*]/g, (ch) => "%" + ch.charCodeAt(0).toString(16).toUpperCase());
}

/* Stripe reads nested values in bracket form: a[b]=1 and list[0]=x. */
function encodeForm(params) {
  const pairs = [];
  const add = (key, value) => {
    if (value === undefined || value === null) return;
    if (Array.isArray(value)) {
      value.forEach((item, i) => add(key + "[" + i + "]", item));
    } else if (typeof value === "object") {
      for (const name of Object.keys(value)) add(key + "[" + percent(name) + "]", value[name]);
    } else {
      pairs.push(key + "=" + percent(value));
    }
  };
  for (const name of Object.keys(params || {})) add(percent(name), params[name]);
  return pairs.join("&");
}

/* ---------- small helpers ---------- */

function hex(bytes) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/* Fresh for each call. See rule 2 at the top. */
function callMark() {
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  return hex(bytes);
}

async function shortDigest(text) {
  const sum = await globalThis.crypto.subtle.digest("SHA-256", encoder.encode(text));
  return hex(new Uint8Array(sum)).slice(0, 16);
}

/* Stripe gives a related object as its id, or as the whole object when expanded. */
function idOf(ref) {
  if (typeof ref === "string") return ref;
  return ref && typeof ref.id === "string" ? ref.id : null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (_) {
    return null;
  }
}

/* ---------- Stripe's objects in the contract's words ---------- */

/* Card details come from the payment method on the intent. Other kinds of
   method (a bank account, Link) keep their details under their own type. */
function cardOf(method) {
  if (!method) return null;
  if (typeof method === "string") return { pm: method, brand: null, last4: null, expMonth: null, expYear: null };
  const kind = method.type || "card";
  const details = method[kind] || {};
  return {
    pm: method.id,
    brand: details.brand || kind,
    last4: details.last4 || null,
    expMonth: details.exp_month || null,
    expYear: details.exp_year || null
  };
}

/* Why it failed. Only an attempt that can be retried ("open") or one that is
   over ("failed") carries a reason. */
function failureOf(status, error, waitingOnBank) {
  if (status !== "open" && status !== "failed") return null;
  if (status === "failed" && waitingOnBank) return NEEDS_BANK;
  if (error) return { code: error.code || DID_NOT_GO_THROUGH.code, message: error.message || DID_NOT_GO_THROUGH.message };
  return status === "failed" ? DID_NOT_GO_THROUGH : null;
}

function unknownStatus(intent) {
  // Better to stop than to guess: a status this file does not know must not settle a payment.
  return failure(502, "The payment service reported a status this code does not know: " + String(intent && intent.status) + ".");
}

function paymentState(intent) {
  const marks = intent.metadata || {};
  const notPresent = marks.core_flow === "saved";
  const status = (notPresent ? NOT_PRESENT : ON_THE_PAGE)[intent.status];
  if (!status) throw unknownStatus(intent);
  const error = intent.last_payment_error || null;
  return {
    intentId: intent.id,
    paymentId: marks.core_id || null,
    status,
    amountCents: intent.amount,
    capturableCents: intent.amount_capturable || 0,
    capturedCents: intent.amount_received || 0,
    // After a failed attempt Stripe clears the method from the intent and keeps it on the error.
    card: cardOf(intent.payment_method || (error && error.payment_method)),
    chargeId: idOf(intent.latest_charge),
    failure: failureOf(status, error, intent.status === "requires_action")
  };
}

function setupState(intent) {
  const marks = intent.metadata || {};
  const status = SAVING_A_CARD[intent.status];
  if (!status) throw unknownStatus(intent);
  const error = intent.last_setup_error || null;
  return {
    intentId: intent.id,
    paymentId: marks.core_id || null,
    status,
    amountCents: 0,
    capturableCents: 0,
    capturedCents: 0,
    card: cardOf(intent.payment_method || (error && error.payment_method)),
    chargeId: null,
    failure: failureOf(status, error, false)
  };
}

function stateOf(intent) {
  if (!intent || typeof intent !== "object") throw failure(502, "The payment service sent an answer that could not be read.");
  return intent.object === "setup_intent" ? setupState(intent) : paymentState(intent);
}

/* The payment intent behind an invoice, from its list of payments. */
function intentOfPayments(payments) {
  const rows = (payments && payments.data) || [];
  const withIntent = rows.filter((row) => row && row.payment && row.payment.payment_intent);
  const chosen = withIntent.find((row) => row.is_default) || withIntent[0];
  return chosen ? idOf(chosen.payment.payment_intent) : null;
}

/* ---------- the webhook signature ---------- */

function bytesOf(body) {
  if (typeof body === "string") return encoder.encode(body);
  if (body instanceof Uint8Array) return body;
  if (body instanceof ArrayBuffer) return new Uint8Array(body);
  return null;
}

/* "t=1700000000,v1=abc,v1=def": one time, and one signature for each secret Stripe is rolling. */
function readSignatureHeader(header) {
  if (typeof header !== "string" || header.length === 0) return null;
  const out = { t: null, v1: [] };
  for (const part of header.split(",")) {
    const at = part.indexOf("=");
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    if (name === "t") out.t = value;
    if (name === "v1") out.v1.push(value);
  }
  if (!out.t || !/^\d+$/.test(out.t) || out.v1.length === 0) return null;
  return out;
}

/* Looks at every character whatever the outcome, so the time taken says nothing about where two values differ. */
function sameText(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < b.length; i += 1) diff |= (a.charCodeAt(i) || 0) ^ b.charCodeAt(i);
  return diff === 0;
}

async function hmacHex(secret, bytes) {
  const key = await globalThis.crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await globalThis.crypto.subtle.sign("HMAC", key, bytes)));
}

function joinBytes(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

/* ---------- the gateway ---------- */

export function makeGateway(options = {}) {
  const {
    secretKey,
    webhookSecret,
    publishableKey,
    apiBase = "https://api.stripe.com",
    fetch = globalThis.fetch,
    now = Date.now,
    apiVersion = "2026-12-16.endive",
    retries = 2,          // tries after the first, for network failures and answers Stripe says to retry
    retryDelayMs = 250,
    timeoutMs = 20000
  } = options;
  const base = String(apiBase).replace(/\/+$/, "");

  /* Stripe's own messages can quote the key that was sent. Nothing leaves this file with a key in it. */
  function hide(text) {
    let out = String(text);
    for (const secret of [secretKey, webhookSecret]) {
      if (typeof secret === "string" && secret.length) out = out.split(secret).join("[hidden]");
    }
    return out.replace(/\b(?:sk|rk|whsec)_[A-Za-z0-9_*]+/g, "[hidden]");
  }

  /* One request. Null means the outcome is unknown: the network failed or the answer never came. */
  async function attempt(request) {
    try {
      const init = Object.assign({}, request.init);
      if (timeoutMs > 0 && typeof AbortSignal !== "undefined" && AbortSignal.timeout) init.signal = AbortSignal.timeout(timeoutMs);
      const res = await fetch(request.url, init);
      const body = parseJson(await res.text());
      return { status: res.status, body, shouldRetry: res.headers.get("stripe-should-retry"), requestId: res.headers.get("request-id") };
    } catch (_) {
      return null;
    }
  }

  /* The rules of Stripe's own library: its header decides when it is there;
     otherwise a conflict, a rate limit and a server error are worth another try. */
  function worthRetrying(answer) {
    if (answer.shouldRetry === "false") return false;
    if (answer.shouldRetry === "true") return true;
    return answer.status === 409 || answer.status === 429 || answer.status >= 500;
  }

  /* Sends, retrying a small fixed number of times. Every try carries the same
     Idempotency-Key, so a request that did reach Stripe is not done twice. */
  async function send(method, path, params, key) {
    if (typeof secretKey !== "string" || secretKey.length === 0) throw failure(0, "The payment service is not connected: no key is set.");
    const isPost = method === "POST";
    const encoded = encodeForm(params);
    const headers = { Authorization: "Bearer " + secretKey, "Stripe-Version": apiVersion };
    if (isPost) headers["Content-Type"] = FORM;
    if (isPost && key) headers["Idempotency-Key"] = key;
    const request = {
      url: base + path + (!isPost && encoded ? "?" + encoded : ""),
      init: isPost ? { method, headers, body: encoded } : { method, headers }
    };
    let answer = null;
    for (let tries = 0; tries <= retries; tries += 1) {
      if (tries > 0) await sleep(retryDelayMs * tries);
      answer = await attempt(request);
      if (answer && !worthRetrying(answer)) break;
    }
    if (!answer) throw failure(0, "The payment service could not be reached.");
    return answer;
  }

  function isOk(answer) {
    return answer.status >= 200 && answer.status < 300 && answer.body !== null && typeof answer.body === "object";
  }

  function problem(answer) {
    if (answer.status >= 200 && answer.status < 300) return failure(502, "The payment service sent an answer that could not be read.");
    const error = (answer.body && answer.body.error) || {};
    const message = typeof error.message === "string" && error.message.length ? hide(error.message) : "The payment service answered with status " + answer.status + ".";
    return failure(answer.status, message, {
      type: error.type || null,
      code: error.code || null,
      param: error.param || null,
      requestId: answer.requestId || null
    });
  }

  /* Sends and returns Stripe's object, or throws. */
  async function ask(method, path, params, key) {
    const answer = await send(method, path, params, key);
    if (!isOk(answer)) throw problem(answer);
    return answer.body;
  }

  /* True when Stripe refused the request itself (a 4xx), as opposed to being unreachable or broken. */
  function wasRefused(err) {
    return !!err && err.code === "gateway" && err.status >= 400 && err.status < 500;
  }

  function intentPath(intentId) {
    needPathId(intentId, "The intent id");
    if (intentId.startsWith("seti_")) return "/v1/setup_intents/" + intentId;
    if (intentId.startsWith("pi_")) return "/v1/payment_intents/" + intentId;
    throw failure(404, "There is no payment with that id.");
  }

  function readIntent(intentId) {
    return ask("GET", intentPath(intentId), { expand: ["payment_method"] });
  }

  /* After a refusal: read the intent, and answer as done if it already is what the caller wanted. */
  async function alreadyDone(intentId, isDone, refusal) {
    if (!wasRefused(refusal)) throw refusal;
    let intent;
    try {
      intent = await readIntent(intentId);
    } catch (_) {
      throw refusal;
    }
    if (!isDone(intent)) throw refusal;
    return stateOf(intent);
  }

  /* ---- customer ---- */

  async function customer({ client } = {}) {
    if (!client || typeof client !== "object") throw refuse("The client is missing.");
    if (typeof client.customer_id === "string" && client.customer_id.length) return { customerId: client.customer_id };
    needText(client.id, "The client id");
    // The last line of defence for API.md section 6: nothing sample is ever sent to the payment provider.
    if (client.sample === true) throw refuse("Sample clients are not sent to the payment service.");
    const params = {
      name: clip(client.name, 256),
      email: clip(client.email, 512),
      phone: clip(client.phone, 20),
      metadata: metadata({ core_client: client.id, core_shop: client.shop_id }, {})
    };
    // The details are part of the key. A client who changes their name between two tries
    // gets a second customer at worst, never an error that locks them out for a day.
    const key = "customer:" + client.id + ":" + (await shortDigest(encodeForm(params)));
    const made = await ask("POST", "/v1/customers", params, key);
    return { customerId: needText(made.id, "The customer id") };
  }

  /* ---- open: the customer is on the page ---- */

  async function open({ id, mode, amountCents, currency, customerId, saveCard, description, meta } = {}) {
    needText(id, "The payment id");
    const common = { description: clip(description, 1000) };
    let intent;
    if (mode === "setup") {
      needText(customerId, "The customer");
      intent = await ask("POST", "/v1/setup_intents", Object.assign({
        customer: customerId,
        usage: "off_session",
        automatic_payment_methods: { enabled: true }
      }, common, { metadata: metadata(meta, { core_id: id, core_flow: "setup" }) }), "open:" + id);
    } else if (mode === "pay" || mode === "hold") {
      needCents(amountCents, "A payment");
      if (saveCard) needText(customerId, "The customer");
      intent = await ask("POST", "/v1/payment_intents", Object.assign({
        amount: amountCents,
        currency: currencyCode(currency),
        customer: customerId || undefined,
        automatic_payment_methods: { enabled: true },
        capture_method: mode === "hold" ? "manual" : undefined,
        setup_future_usage: saveCard ? "off_session" : undefined
      }, common, { metadata: metadata(meta, { core_id: id, core_flow: mode }) }), "open:" + id);
    } else {
      throw refuse("The mode must be pay, hold or setup.");
    }
    return { intentId: intent.id, clientSecret: intent.client_secret, status: stateOf(intent).status };
  }

  /* ---- get ---- */

  async function get(intentId) {
    return stateOf(await readIntent(intentId));
  }

  /* ---- charge: a saved card, the customer not present ---- */

  /* A charge that stopped to wait for the customer will wait for ever. Cancel it so it can
     never go through later, behind a payment we have already called failed. Best effort. */
  async function abandon(intentId) {
    try {
      await ask("POST", intentPath(intentId) + "/cancel", { cancellation_reason: "abandoned" }, "cancel:" + intentId + ":" + callMark());
    } catch (_) {
      /* the state already says failed; the next read will say the same */
    }
  }

  /* A 402 card error is a result. The declined intent rides along inside the error. */
  function declinedState(answer, amountCents) {
    const error = (answer.body && answer.body.error) || {};
    if (answer.status !== 402 || error.type !== "card_error") return null;
    if (error.payment_intent) {
      const state = paymentState(error.payment_intent);
      // The answer is a decline whatever marks the intent carries: this was a saved-card charge.
      if (state.status === "open" || state.status === "needs_action") {
        state.status = "failed";
        state.failure = failureOf("failed", error.payment_intent.last_payment_error || error, false);
      }
      return state;
    }
    return {
      intentId: null, paymentId: null, status: "failed", amountCents, capturableCents: 0, capturedCents: 0,
      card: cardOf(error.payment_method), chargeId: error.charge || null,
      failure: { code: error.code || DID_NOT_GO_THROUGH.code, message: error.message ? hide(error.message) : DID_NOT_GO_THROUGH.message }
    };
  }

  async function charge({ id, amountCents, currency, customerId, pm, hold, description, meta } = {}) {
    needText(id, "The payment id");
    needCents(amountCents, "A charge");
    needText(customerId, "The customer");
    needText(pm, "The saved card");
    const answer = await send("POST", "/v1/payment_intents", {
      amount: amountCents,
      currency: currencyCode(currency),
      customer: customerId,
      payment_method: pm,
      off_session: true,
      confirm: true,
      capture_method: hold ? "manual" : undefined,
      // A saved card needs no redirect. Without this Stripe asks for a return_url before it will confirm.
      automatic_payment_methods: { enabled: true, allow_redirects: "never" },
      description: clip(description, 1000),
      metadata: metadata(meta, { core_id: id, core_flow: "saved" }),
      expand: ["payment_method"]
    }, "charge:" + id);
    const declined = declinedState(answer, amountCents);
    if (declined) return declined;
    if (!isOk(answer)) throw problem(answer);
    const state = stateOf(answer.body);
    if (answer.body.status === "requires_action" || answer.body.status === "requires_confirmation") await abandon(answer.body.id);
    return state;
  }

  /* ---- capture and cancel ---- */

  async function capture(intentId, amountCents) {
    const path = intentPath(intentId);
    if (path.startsWith("/v1/setup_intents/")) throw refuse("Only a hold can be captured.");
    needCents(amountCents, "A capture");
    try {
      // Stripe releases whatever is left of the hold after one capture.
      const intent = await ask("POST", path + "/capture", { amount_to_capture: amountCents, expand: ["payment_method"] }, "capture:" + intentId + ":" + amountCents + ":" + callMark());
      return stateOf(intent);
    } catch (refusal) {
      // The same capture sent again: the hold was already captured for exactly this amount.
      return alreadyDone(intentId, (intent) => intent.status === "succeeded" && intent.capture_method === "manual" && intent.amount_received === amountCents, refusal);
    }
  }

  async function cancel(intentId) {
    const path = intentPath(intentId);
    try {
      return stateOf(await ask("POST", path + "/cancel", { expand: ["payment_method"] }, "cancel:" + intentId + ":" + callMark()));
    } catch (refusal) {
      return alreadyDone(intentId, (intent) => intent.status === "canceled", refusal);
    }
  }

  /* ---- refund ---- */

  async function refund({ id, intentId, amountCents, reason } = {}) {
    needText(id, "The refund id");
    needPathId(intentId, "The intent id");
    needCents(amountCents, "A refund");
    // The owner's reason is free text. Stripe's own reason field is a short list, and one
    // of its values ("fraudulent") blocks the card, so the text goes in metadata instead.
    const made = await ask("POST", "/v1/refunds", {
      payment_intent: intentId,
      amount: amountCents,
      metadata: metadata({ reason: clip(reason, 500) }, { core_id: id })
    }, "refund:" + id);
    return { refundRef: made.id, status: made.status || "pending" };
  }

  /* ---- forget a saved card ---- */

  async function forget(pm) {
    needPathId(pm, "The saved card");
    const path = "/v1/payment_methods/" + pm;
    try {
      await ask("POST", path + "/detach", {}, "forget:" + pm + ":" + callMark());
    } catch (refusal) {
      if (!wasRefused(refusal)) throw refusal;
      // Sent again: a card that is on no customer is already forgotten.
      let method;
      try {
        method = await ask("GET", path, {});
      } catch (_) {
        throw refusal;
      }
      if (method.customer) throw refusal;
    }
  }

  /* ---- plans ---- */

  /* A subscription's price has to belong to a product. One product per plan, under an id
     made from the plan's, renamed when the plan is. */
  async function planProduct(plan) {
    const productId = "core_plan_" + String(plan.id).replace(/[^A-Za-z0-9_-]/g, "_");
    const name = clip(plan.name, 250) || String(plan.id);
    try {
      await ask("POST", "/v1/products/" + productId, { name }, "product:" + productId + ":" + callMark());
    } catch (missing) {
      if (!wasRefused(missing) || missing.status !== 404) throw missing;
      try {
        await ask("POST", "/v1/products", { id: productId, name, metadata: { core_plan: String(plan.id) } }, "product:" + productId + ":" + callMark());
      } catch (exists) {
        // Two first subscribers at the same moment: the other one made it.
        if (!wasRefused(exists) || !exists.detail || exists.detail.code !== "resource_already_exists") throw exists;
      }
    }
    return productId;
  }

  async function invoiceIntent(invoiceId) {
    const list = await ask("GET", "/v1/invoice_payments", { invoice: needPathId(invoiceId, "The invoice id"), limit: 10 });
    return intentOfPayments(list);
  }

  async function subscribe({ id, customerId, plan, currency, meta } = {}) {
    needText(id, "The purchase id");
    needText(customerId, "The customer");
    if (!plan || typeof plan !== "object") throw refuse("The plan is missing.");
    needText(plan.id, "The plan id");
    needCents(plan.priceCents, "A plan");
    if (!PLAN_INTERVALS.includes(plan.interval)) throw refuse("A plan renews by the day, week, month or year.");
    const product = await planProduct(plan);
    const sub = await ask("POST", "/v1/subscriptions", {
      customer: customerId,
      items: [{ price_data: { currency: currencyCode(currency || plan.currency), product, unit_amount: plan.priceCents, recurring: { interval: plan.interval } } }],
      // The subscription waits, incomplete, for the customer to pay the first invoice on the page.
      payment_behavior: "default_incomplete",
      // When that payment succeeds its card becomes the one renewals are charged to.
      payment_settings: { save_default_payment_method: "on_subscription" },
      metadata: metadata(meta, { core_id: id, core_plan: String(plan.id) }),
      // An invoice shows neither its payment's secret nor its payments unless asked.
      expand: ["latest_invoice.confirmation_secret", "latest_invoice.payments"]
    }, "subscribe:" + id);
    const invoice = sub.latest_invoice && typeof sub.latest_invoice === "object" ? sub.latest_invoice : null;
    const secret = invoice && invoice.confirmation_secret ? invoice.confirmation_secret.client_secret : null;
    let intentId = invoice ? intentOfPayments(invoice.payments) : null;
    if (!intentId && invoice && secret) intentId = await invoiceIntent(invoice.id);
    return { subscriptionId: sub.id, intentId, clientSecret: secret || null, status: sub.status };
  }

  async function unsubscribe(subscriptionId) {
    const path = "/v1/subscriptions/" + needPathId(subscriptionId, "The subscription id");
    try {
      const ended = await ask("DELETE", path);
      return { subscriptionId: ended.id, status: ended.status };
    } catch (refusal) {
      if (!wasRefused(refusal)) throw refusal;
      // Sent again: a subscription that has ended stays ended.
      let seen;
      try {
        seen = await ask("GET", path, {});
      } catch (_) {
        throw refusal;
      }
      if (seen.status !== "canceled" && seen.status !== "incomplete_expired") throw refusal;
      return { subscriptionId: seen.id, status: seen.status };
    }
  }

  /* ---- events ---- */

  /* The ids an event is about, by the kind of object it carries. The caller never trusts
     more than these: it reads the intent again with get() and settles from that. */
  async function idsIn(object) {
    const out = { intentId: null, subscriptionId: null };
    if (!object || typeof object !== "object") return out;
    switch (object.object) {
      case "payment_intent":
      case "setup_intent":
        out.intentId = idOf(object);
        break;
      case "charge":
      case "dispute":
      case "refund":
        out.intentId = idOf(object.payment_intent);
        break;
      case "subscription":
        out.subscriptionId = idOf(object);
        break;
      case "invoice_payment":
        out.intentId = object.payment ? idOf(object.payment.payment_intent) : null;
        break;
      case "invoice": {
        const parent = object.parent && object.parent.subscription_details;
        out.subscriptionId = parent ? idOf(parent.subscription) : null;
        out.intentId = intentOfPayments(object.payments);
        // In this API version an invoice no longer names its payment intent, and an event
        // does not carry the invoice's payments. A draft has none yet; otherwise ask.
        if (!out.intentId && typeof object.id === "string" && object.status && object.status !== "draft") {
          out.intentId = await invoiceIntent(object.id);
        }
        break;
      }
      default:
        break;
    }
    return out;
  }

  async function event(rawBody, signature) {
    const body = bytesOf(rawBody);
    const header = readSignatureHeader(signature);
    if (typeof webhookSecret !== "string" || webhookSecret.length === 0 || !body || !header) throw badSignature();
    // Stripe signs the time, a dot, and the body exactly as it was sent.
    const expected = await hmacHex(webhookSecret, joinBytes(encoder.encode(header.t + "."), body));
    let matched = false;
    for (const candidate of header.v1) {
      const same = sameText(candidate, expected);
      matched = matched || same;
    }
    if (!matched) throw badSignature();
    // An old event that is signed correctly is still refused: it may be a recording played back.
    if (Math.floor(now() / 1000) - Number(header.t) > EVENT_MAX_AGE_SECONDS) throw badSignature();
    const parsed = parseJson(decoder.decode(body));
    if (!parsed || typeof parsed.id !== "string" || typeof parsed.type !== "string") throw badSignature();
    const ids = await idsIn(parsed.data && parsed.data.object);
    return { id: parsed.id, type: parsed.type, intentId: ids.intentId, subscriptionId: ids.subscriptionId };
  }

  /* What the page may know: the publishable key, and nothing else. */
  function publicFacts() {
    return { stripeKey: publishableKey };
  }

  return { customer, open, get, charge, capture, cancel, refund, forget, subscribe, unsubscribe, event, public: publicFacts };
}
