/* The Stripe side of the payment interface (API.md section 8).

   Plain fetch and form-encoded bodies, no Stripe library, so the same file runs
   in Node 22 and in Deno. Every name sent or read here was checked against the
   type definitions of Stripe's own library for API version 2026-12-16.endive.
   In that version the list of allowed payment methods on an intent is called
   allowed_payment_method_types (payment_method_types was removed as a request
   parameter in 2026-09-30.endive); on a subscription it is still
   payment_settings[payment_method_types].

     const gateway = makeGateway({ secretKey, publishableKey, webhookSecret });

   Only for tests: apiBase with testMode: true and an sk_test_ key, and fetch,
   sleep, now, retries, retryDelayMs and timeoutMs. With any other key an address
   that is not Stripe's own is refused, so a live key can only ever go to Stripe.

   Five rules hold the money safe:

   1. Calls that create something (customer, intent, charge, refund,
      subscription) carry an Idempotency-Key made from our own id. Sent twice,
      Stripe answers the second with the first result instead of doing it again.
      Stripe forgets a key after a day at the earliest, so an id must not be
      charged again days later without a get() first.
   2. Calls that move an existing thing along (capture, cancel, detach, change)
      cannot be done twice on Stripe's side. Their key names what they act on
      and ends in a mark that is fresh for each call, so a retry inside the call
      is still one request to Stripe, and a refusal from earlier can never be
      replayed once the intent has moved on. When Stripe refuses, the thing is
      read back: if the work was already done, the call answers as done.
      The one exception is paying an open bill with a new card: its key is the
      bill and the card, so the page, the webhook and the sweep are one try.
   3. A failure never looks like success. A declined card is a state with a
      reason; everything else throws { code: "gateway", status, message }.
      A status from 400 to 499 means that nothing was done, except 409 and 429.
      Those two, 0 (no answer) and 500 up mean that it is not known: ask get().
   4. Stripe is told only what API.md section 8 lists. The marks a caller may
      set are an allow-list, so a note or an answer passed by mistake stops here.
   5. Nothing here logs, and a thrown error never repeats Stripe's own text,
      which can quote an email or a key. It carries Stripe's error code and
      request id, which are enough to find the call in the Stripe dashboard. */

const FORM = "application/x-www-form-urlencoded";
const EVENT_MAX_AGE_SECONDS = 300;
const STRIPE_ADDRESS = "https://api.stripe.com";
const PLAN_INTERVALS = ["day", "week", "month", "year"];
const ID_SHAPE = /^[A-Za-z0-9_]+$/;
const MARK_NAMES = ["shop_id", "payment_id", "booking_id", "order_id", "purchase_id"];
const MARK_SHAPE = /^[A-Za-z0-9_-]{1,100}$/;
// What a state is built from. Asked for on every call that answers with one.
const PAYMENT_PARTS = ["payment_method", "latest_charge", "latest_charge.refunds"];
const SETUP_PARTS = ["payment_method"];
// Stripe wants a product behind every price. One neutral one serves all plans: the plan's
// own name is not on the list of what Stripe is told.
const PLAN_PRODUCT = { id: "core_plan", name: "Membership" };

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

/* Stripe's eight subscription statuses in the four words the operations use. */
const PLAN_STATUS = {
  incomplete: "incomplete",
  incomplete_expired: "canceled",
  trialing: "active",
  active: "active",
  past_due: "past_due",
  unpaid: "past_due",
  paused: "past_due", // stopped by hand in the Stripe dashboard: not over, and not being paid for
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

/* Stripe's codes, parameter names and request ids are short words. Anything else is left out. */
function word(value) {
  return typeof value === "string" && /^[A-Za-z0-9_.[\]-]{1,100}$/.test(value) ? value : null;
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

/* The marks on what we create, so a payment in the Stripe dashboard can be found in our books.
   Names and shapes are an allow-list: free text never gets through. */
function marks(meta, own) {
  const out = {};
  const given = Object.assign({}, meta, own);
  for (const name of MARK_NAMES) {
    if (typeof given[name] === "string" && MARK_SHAPE.test(given[name])) out[name] = given[name];
  }
  return out;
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

/* "live" or "test", from the key itself. */
function modeOf(key) {
  const found = /^[a-z]+_(live|test)_/.exec(String(key || ""));
  return found ? found[1] : null;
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

function pause(ms) {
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

/* Why it failed, in words a customer may read. Stripe writes card errors for customers;
   its other messages are written for programmers and are not passed on. */
function reasonOf(error) {
  if (error.code === NEEDS_BANK.code || error.decline_code === NEEDS_BANK.code) return NEEDS_BANK;
  const message = error.type === "card_error" && error.message ? error.message : DID_NOT_GO_THROUGH.message;
  return { code: word(error.code) || DID_NOT_GO_THROUGH.code, message };
}

/* Only an attempt that can be retried ("open") or one that is over ("failed") carries a reason. */
function failureOf(status, error, waitingOnBank) {
  if (status !== "open" && status !== "failed") return null;
  if (status === "failed" && waitingOnBank) return NEEDS_BANK;
  if (error) return reasonOf(error);
  return status === "failed" ? DID_NOT_GO_THROUGH : null;
}

function unknownStatus(intent) {
  // Better to stop than to guess: a status this file does not know must not settle a payment.
  return failure(502, "The payment service reported a status this code does not know: " + (word(intent && intent.status) || "none") + ".");
}

/* When an authorised hold lapses, in our milliseconds. */
function lapsesAt(charge) {
  const kind = charge.payment_method_details && charge.payment_method_details.type;
  const details = kind ? charge.payment_method_details[kind] : null;
  return details && details.capture_before ? details.capture_before * 1000 : null;
}

/* Refund statuses in our words. One that waits for something is still on its way. */
const REFUND_STATUS = { succeeded: "succeeded", failed: "failed", canceled: "failed" };

/* What Stripe says about a refund, in our words. waitsFor is "balance" when there is less in the shop's
   Stripe balance than the refund: Stripe sends it by itself once there is enough, and gives up after 45 days.
   Anything else it can wait for is between Stripe and the bank, and nobody here can help it along. */
function refundWords(row) {
  const status = REFUND_STATUS[row.status] || "pending";
  return {
    failure: status === "failed" ? word(row.failure_reason) || (row.status === "canceled" ? "canceled" : "unknown") : null,
    waitsFor: status === "pending" && row.pending_reason === "insufficient_funds" ? "balance" : null
  };
}

/* The refunds of a payment, oldest first, or null when the answer does not hold all of them. */
function refundsOf(intent, charge) {
  const taken = intent.amount_received || 0;
  if (!charge || taken === 0) return [];
  const list = charge.refunds;
  if (!list || !Array.isArray(list.data) || list.has_more) return null;
  return list.data.slice().reverse().sort((a, b) => (a.created || 0) - (b.created || 0)).map((row) => Object.assign(
    { refundRef: row.id, refundId: refundIdOf(row), amountCents: row.amount, status: REFUND_STATUS[row.status] || "pending" }, refundWords(row)
  ));
}

function refundIdOf(row) {
  return word((row.metadata || {}).refund_id);
}

/* What went back out of the money that was taken. Counted from the refunds themselves when all of them
   are there: whether Stripe's sum goes down again when a refund fails is not written down anywhere.
   Without them there is only the sum. The part of a hold that was never taken is not in it: since API version
   2025-03-31.basil letting go of a hold makes no refund, leaves amount_refunded alone and sends no charge.refunded.
   Every call here pins a later version, so the sum is what went back and nothing may be taken off it. */
function refundedOf(intent, charge, refunds) {
  const taken = intent.amount_received || 0;
  if (taken === 0) return 0;
  if (refunds) return Math.min(taken, refunds.reduce((sum, row) => sum + (row.status === "failed" ? 0 : row.amountCents), 0));
  return Math.min(taken, charge.amount_refunded || 0);
}

/* Which try a state is about. A charge is made for every one, so its id says it. If the bank did
   not approve there may be no charge, and then the id in latest_charge is from the try before:
   the card says it instead. Stripe's card field makes a new one of those each time. */
function attemptOf(intent, error) {
  const card = error && !error.charge ? idOf(error.payment_method) : null;
  return card || idOf(intent.latest_charge);
}

function paymentState(intent) {
  const saved = (intent.metadata || {}).core_flow === "saved";
  let status = (saved ? NOT_PRESENT : ON_THE_PAGE)[intent.status];
  if (!status) throw unknownStatus(intent);
  // charge() gives up an intent that stopped to wait for the bank. It failed; nobody canceled it.
  const givenUp = saved && status === "canceled" && intent.cancellation_reason === "abandoned";
  if (givenUp) status = "failed";
  const error = intent.last_payment_error || null;
  const charge = intent.latest_charge && typeof intent.latest_charge === "object" ? intent.latest_charge : null;
  const refunds = refundsOf(intent, charge);
  return Object.assign({
    intentId: intent.id,
    status,
    amountCents: intent.amount,
    capturableCents: intent.amount_capturable || 0,
    capturedCents: intent.amount_received || 0,
    refundedCents: charge ? refundedOf(intent, charge, refunds) : 0,
    captureBefore: charge && status === "authorized" ? lapsesAt(charge) : null,
    // After a failed attempt Stripe clears the method from the intent and keeps it on the error.
    card: cardOf(intent.payment_method || (error && error.payment_method)),
    chargeId: idOf(intent.latest_charge),
    attemptId: attemptOf(intent, error),
    paymentId: word((intent.metadata || {}).payment_id),
    disputed: !!(charge && charge.disputed),
    failure: failureOf(status, error, givenUp || intent.status === "requires_action")
  }, refunds ? { refunds } : null);
}

function setupState(intent) {
  const status = SAVING_A_CARD[intent.status];
  if (!status) throw unknownStatus(intent);
  const error = intent.last_setup_error || null;
  return {
    intentId: intent.id,
    status,
    amountCents: 0,
    capturableCents: 0,
    capturedCents: 0,
    refundedCents: 0,
    captureBefore: null,
    card: cardOf(intent.payment_method || (error && error.payment_method)),
    chargeId: null,
    attemptId: idOf(intent.latest_attempt),
    paymentId: word((intent.metadata || {}).payment_id),
    disputed: false,
    failure: failureOf(status, error, false)
  };
}

function stateOf(intent) {
  if (!intent || typeof intent !== "object") throw failure(502, "The payment service sent an answer that could not be read.");
  return intent.object === "setup_intent" ? setupState(intent) : paymentState(intent);
}

function planStatus(sub) {
  const status = PLAN_STATUS[sub.status];
  if (!status) throw unknownStatus(sub);
  return status;
}

/* Each item of a subscription has its own period. Ours have one item. */
function periodEndOf(sub) {
  const ends = ((sub.items && sub.items.data) || []).map((item) => item.current_period_end || 0);
  const last = Math.max(0, ...ends);
  return last ? last * 1000 : null;
}

function invoiceView(invoice) {
  const paid = invoice.status === "paid";
  return { id: invoice.id, paid, amountCents: paid ? invoice.amount_paid : invoice.amount_due, intentId: intentOfPayments(invoice.payments) };
}

/* The payment intent behind an invoice, from its list of payments: the one that paid it, else the usual one. */
function intentOfPayments(payments) {
  const rows = ((payments && payments.data) || []).filter((row) => row && row.payment && row.payment.payment_intent);
  const chosen = rows.find((row) => row.status === "paid") || rows.find((row) => row.is_default) || rows[0];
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

/* A secret that was never set can arrive as nothing, or as the word for nothing. Anyone could sign with that. */
function isRealSecret(secret) {
  return typeof secret === "string" && secret.trim().length > 0 && secret !== "undefined" && secret !== "null";
}

/* ---------- the gateway ---------- */

/* Refuses a set-up that could send a key to the wrong place or show the wrong one to visitors. */
function checkSetup({ secretKey, publishableKey, base, testMode }) {
  if (base !== STRIPE_ADDRESS && !(testMode === true && String(secretKey || "").startsWith("sk_test_"))) {
    throw failure(0, "The payment service address can only be changed in tests, with a test key.");
  }
  if (publishableKey && !String(publishableKey).startsWith("pk_")) {
    throw failure(0, "The key for the page is not a publishable key.");
  }
  if (publishableKey && secretKey && modeOf(publishableKey) !== modeOf(secretKey)) {
    throw failure(0, "The two payment keys do not belong together: one is a test key and the other is not.");
  }
}

export function makeGateway(options = {}) {
  const {
    secretKey,
    webhookSecret,
    publishableKey,
    apiBase = STRIPE_ADDRESS,
    testMode = false,
    fetch = globalThis.fetch,
    now = Date.now,
    sleep = pause,
    apiVersion = "2026-12-16.endive",
    retries = 3,          // tries after the first, for dropped connections and answers worth another try
    retryDelayMs = 250,   // the first pause; each one after it is twice as long
    timeoutMs = 20000
  } = options;
  const base = String(apiBase).replace(/\/+$/, "");
  checkSetup({ secretKey, publishableKey, base, testMode });
  let productReady = null;

  /* ---- requests ---- */

  /* One request. Null means the outcome is unknown: the connection dropped, or the answer never came or was cut short. */
  async function attempt(request) {
    try {
      // Stripe does not redirect. Following one would carry the key to another address.
      const init = Object.assign({ redirect: "manual" }, request.init);
      if (timeoutMs > 0) init.signal = AbortSignal.timeout(timeoutMs);
      const res = await fetch(request.url, init);
      const body = parseJson(await res.text());
      if (res.ok && (body === null || typeof body !== "object")) return null;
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

  /* Sends, trying again a small fixed number of times. Every try carries the same
     Idempotency-Key, so a request that did reach Stripe is not done twice. */
  async function send(method, path, params, key) {
    if (typeof secretKey !== "string" || secretKey.length === 0) throw failure(0, "The payment service is not connected: no key is set.");
    if (method !== "GET" && !key) throw failure(0, "A write needs a key of its own.");
    const encoded = encodeForm(params);
    const isPost = method === "POST";
    const headers = { Authorization: "Bearer " + secretKey, "Stripe-Version": apiVersion };
    if (isPost) headers["Content-Type"] = FORM;
    if (key) headers["Idempotency-Key"] = key;
    const request = {
      url: base + path + (!isPost && encoded ? "?" + encoded : ""),
      init: isPost ? { method, headers, body: encoded } : { method, headers }
    };
    let answer = await attempt(request);
    for (let again = 0; again < retries && (!answer || worthRetrying(answer)); again += 1) {
      await sleep(retryDelayMs * 2 ** again);
      answer = await attempt(request);
    }
    if (!answer) throw failure(0, "The payment service could not be reached.");
    return answer;
  }

  function isOk(answer) {
    return answer.status >= 200 && answer.status < 300;
  }

  function problem(answer) {
    const error = (answer.body && answer.body.error) || {};
    const detail = { type: word(error.type), code: word(error.code), param: word(error.param), requestId: word(answer.requestId) };
    // "This id was used for another request" is a 400 at Stripe. The caller reads a 4xx as "nothing happened",
    // and here something may have: the first request with this id. So it goes out as a 409, "not known".
    const status = error.type === "idempotency_error" ? 409 : answer.status;
    return failure(status, "The payment service refused this: " + (detail.code || detail.type || "status " + answer.status) + ".", detail);
  }

  /* Sends and returns Stripe's object, or throws. */
  async function ask(method, path, params, key) {
    const answer = await send(method, path, params, key);
    if (!isOk(answer)) throw problem(answer);
    return answer.body;
  }

  /* The same, or null when it could not be read. For looking back after a refusal. */
  async function look(path, params) {
    try {
      return await ask("GET", path, params);
    } catch (_) {
      return null;
    }
  }

  /* True when Stripe refused the request itself and did nothing. After a 409, a 429 or a 5xx we do not know. */
  function wasRefused(err) {
    return !!err && err.code === "gateway" && err.status >= 400 && err.status < 500 && err.status !== 409 && err.status !== 429;
  }

  function intentPath(intentId) {
    needPathId(intentId, "The intent id");
    if (intentId.startsWith("seti_")) return "/v1/setup_intents/" + intentId;
    if (intentId.startsWith("pi_")) return "/v1/payment_intents/" + intentId;
    throw failure(404, "There is no payment with that id.");
  }

  function partsOf(path) {
    return path.startsWith("/v1/setup_intents/") ? SETUP_PARTS : PAYMENT_PARTS;
  }

  function readIntent(intentId) {
    const path = intentPath(intentId);
    return ask("GET", path, { expand: partsOf(path) });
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
      metadata: marks({ shop_id: client.shop_id })
    };
    // The details are part of the key. A client who changes their name between two tries
    // gets a second customer at worst, never an error that locks them out for a day.
    const key = "customer:" + client.id + ":" + (await shortDigest(encodeForm(params)));
    const made = await ask("POST", "/v1/customers", params, key);
    return { customerId: needText(made.id, "The customer id") };
  }

  /* ---- open: the customer is on the page ---- */

  /* Cards only when the card is kept (a card includes Apple Pay and Google Pay), so nothing is
     offered that can not be saved or charged later. Otherwise whatever the shop has switched on. */
  function methodsFor(keepsCard) {
    return keepsCard ? { allowed_payment_method_types: ["card"] } : { automatic_payment_methods: { enabled: true } };
  }

  async function open({ id, mode, amountCents, currency, customerId, saveCard, description, meta } = {}) {
    needText(id, "The payment id");
    if (mode !== "pay" && mode !== "hold" && mode !== "setup") throw refuse("The mode must be pay, hold or setup.");
    const keepsCard = mode !== "pay" || !!saveCard;
    if (keepsCard) needText(customerId, "The customer");
    const path = mode === "setup" ? "/v1/setup_intents" : "/v1/payment_intents";
    const params = mode === "setup" ? { usage: "off_session" } : {
      amount: needCents(amountCents, "A payment"),
      currency: currencyCode(currency),
      capture_method: mode === "hold" ? "manual" : undefined,
      setup_future_usage: keepsCard ? "off_session" : undefined
    };
    const intent = await ask("POST", path, Object.assign(params, methodsFor(keepsCard), {
      customer: customerId || undefined,
      description: clip(description, 1000),
      metadata: marks(meta, { payment_id: id })
    }), "open:" + id);
    return { intentId: intent.id, clientSecret: intent.client_secret, status: stateOf(intent).status };
  }

  /* ---- get ---- */

  async function get(intentId) {
    return fullState(await readIntent(intentId));
  }

  /* Only the newest refunds come along with a charge. When there are more, the whole list is read,
     or a refund that failed could be missed. */
  async function fullState(intent) {
    const list = intent && intent.latest_charge && intent.latest_charge.refunds;
    if (list && list.has_more) {
      const rows = [];
      let page;
      do {
        page = await ask("GET", "/v1/refunds", { payment_intent: intent.id, limit: 100, starting_after: rows.length ? rows[rows.length - 1].id : undefined });
        rows.push(...page.data);
      } while (page.has_more && page.data.length);
      intent.latest_charge.refunds = { data: rows, has_more: false };
    }
    return stateOf(intent);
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
      if (state.status !== "failed") {
        state.status = "failed";
        state.failure = reasonOf(error);
      }
      return state;
    }
    return {
      intentId: null, status: "failed", amountCents, capturableCents: 0, capturedCents: 0, refundedCents: 0, captureBefore: null,
      card: cardOf(error.payment_method), chargeId: word(error.charge), attemptId: word(error.charge), paymentId: null, disputed: false, failure: reasonOf(error)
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
      allowed_payment_method_types: ["card"],
      off_session: true,
      confirm: true,
      capture_method: hold ? "manual" : undefined,
      description: clip(description, 1000),
      // core_flow is how a later get() knows nobody was there to try again. See NOT_PRESENT.
      metadata: Object.assign(marks(meta, { payment_id: id }), { core_flow: "saved" }),
      expand: PAYMENT_PARTS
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
    const key = "capture:" + intentId + ":" + amountCents + ":" + callMark();
    // Stripe lets go of whatever is left of the hold after one capture.
    const answer = await send("POST", path + "/capture", { amount_to_capture: amountCents, expand: PAYMENT_PARTS }, key);
    if (isOk(answer)) return stateOf(answer.body);
    const refusal = problem(answer);
    if (!wasRefused(refusal)) throw refusal;
    const intent = await look(path, { expand: PAYMENT_PARTS });
    if (!intent) throw refusal;
    // The same capture sent again: the hold was already captured for exactly this amount.
    if (intent.status === "succeeded" && intent.capture_method === "manual" && intent.amount_received === amountCents) return fullState(intent);
    // The bank said no to taking the money. That is a result, and never one that looks paid.
    if (answer.status === 402 && intent.status !== "succeeded") return Object.assign(stateOf(intent), { failure: reasonOf((answer.body && answer.body.error) || {}) });
    throw refusal;
  }

  /* The open invoice a payment belongs to, if any. Only the payments of plans have one. */
  async function invoiceOf(intentId) {
    const list = await look("/v1/invoice_payments", { payment: { type: "payment_intent", payment_intent: intentId }, status: "open", limit: 1 });
    const row = list && list.data && list.data[0];
    return row ? idOf(row.invoice) : null;
  }

  function voidInvoice(invoiceId) {
    needPathId(invoiceId, "The invoice id");
    return ask("POST", "/v1/invoices/" + invoiceId + "/void", {}, "void:" + invoiceId + ":" + callMark());
  }

  async function cancel(intentId) {
    const path = intentPath(intentId);
    try {
      return stateOf(await ask("POST", path + "/cancel", { expand: partsOf(path) }, "cancel:" + intentId + ":" + callMark()));
    } catch (refusal) {
      if (!wasRefused(refusal)) throw refusal;
      const intent = await look(path, { expand: partsOf(path) });
      if (!intent) throw refusal;
      if (intent.status === "canceled") return stateOf(intent);
      if (intent.object !== "payment_intent" || intent.status === "succeeded") throw refusal;
      // The payment of a plan can not be canceled directly. Voiding its invoice cancels it.
      const invoiceId = await invoiceOf(intentId);
      if (!invoiceId) throw refusal;
      await voidInvoice(invoiceId);
      return get(intentId);
    }
  }

  /* ---- refund ---- */

  /* The reason is the owner's free text, so it stays in our own books. (Stripe has a short list
     of reasons of its own, and one of them, "fraudulent", blocks the card.) Our own id goes along as
     a mark: it is how the refund is known again when its answer was lost, or when the bank sends it back. */
  async function refund({ id, intentId, amountCents } = {}) {
    needText(id, "The refund id");
    needPathId(intentId, "The intent id");
    needCents(amountCents, "A refund");
    const made = await ask("POST", "/v1/refunds", { payment_intent: intentId, amount: amountCents, metadata: { refund_id: id } }, "refund:" + id);
    return Object.assign({ refundRef: made.id, status: made.status || "pending" }, refundWords(made));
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
      const method = await look(path, {});
      if (!method || method.customer) throw refusal;
    }
  }

  /* ---- plans ---- */

  async function makePlanProduct() {
    try {
      await ask("POST", "/v1/products", PLAN_PRODUCT, "product:" + PLAN_PRODUCT.id);
    } catch (exists) {
      if (!wasRefused(exists) || exists.detail.code !== "resource_already_exists") throw exists;
    }
  }

  /* Asked once for each running copy of the server, and again if it did not work. */
  async function planProduct() {
    if (!productReady) productReady = makePlanProduct();
    try {
      await productReady;
    } catch (err) {
      productReady = null;
      throw err;
    }
    return PLAN_PRODUCT.id;
  }

  function needPlan(plan) {
    if (!plan || typeof plan !== "object") throw refuse("The plan is missing.");
    needCents(plan.priceCents, "A plan");
    if (!PLAN_INTERVALS.includes(plan.interval)) throw refuse("A plan renews by the day, week, month or year.");
    return plan;
  }

  function priceOf(plan, currency, product) {
    return { currency: currencyCode(currency), product, unit_amount: plan.priceCents, recurring: { interval: plan.interval } };
  }

  function planPath(subscriptionId) {
    return "/v1/subscriptions/" + needPathId(subscriptionId, "The subscription id");
  }

  async function invoiceIntent(invoiceId) {
    return intentOfPayments(await ask("GET", "/v1/invoice_payments", { invoice: needPathId(invoiceId, "The invoice id"), limit: 10 }));
  }

  async function subscribe({ id, customerId, plan, currency, meta } = {}) {
    needText(id, "The purchase id");
    needText(customerId, "The customer");
    needPlan(plan);
    const product = await planProduct();
    const sub = await ask("POST", "/v1/subscriptions", {
      customer: customerId,
      items: [{ price_data: priceOf(plan, currency || plan.currency, product) }],
      // The subscription waits, incomplete, for the customer to pay the first invoice on the page.
      payment_behavior: "default_incomplete",
      // Cards only, and when that payment succeeds its card becomes the one renewals are charged to.
      payment_settings: { payment_method_types: ["card"], save_default_payment_method: "on_subscription" },
      metadata: marks(meta),
      // An invoice shows neither its payment's secret nor its payments unless asked.
      expand: ["latest_invoice.confirmation_secret", "latest_invoice.payments"]
    }, "subscribe:" + id);
    const invoice = sub.latest_invoice && typeof sub.latest_invoice === "object" ? sub.latest_invoice : null;
    const secret = invoice && invoice.confirmation_secret ? invoice.confirmation_secret.client_secret : null;
    let intentId = invoice ? intentOfPayments(invoice.payments) : null;
    if (!intentId && secret) intentId = await invoiceIntent(invoice.id);
    return { subscriptionId: sub.id, intentId, clientSecret: secret || null, status: planStatus(sub) };
  }

  async function subscription(subscriptionId) {
    const path = planPath(subscriptionId);
    const [sub, invoices] = await Promise.all([
      ask("GET", path, {}),
      ask("GET", "/v1/invoices", { subscription: subscriptionId, limit: 5, expand: ["data.payments"] })
    ]);
    // Stripe keeps a renewal as a draft for about an hour before it asks the card. Until then it is
    // neither paid nor unpaid, so it is left out: "paid: false" must mean the card did not pay.
    const settled = invoices.data.filter((invoice) => invoice.status !== "draft");
    return { status: planStatus(sub), periodEnd: periodEndOf(sub), invoices: settled.map(invoiceView) };
  }

  /* The open bill of a plan that is past due, charged to its new card now instead of on Stripe's next
     try, which can be days away. A card that is refused is not an error: the plan stays past due. */
  async function payOpenBill(subscriptionId, pm) {
    const open = await ask("GET", "/v1/invoices", { subscription: subscriptionId, status: "open", limit: 1 });
    const invoice = open.data[0];
    if (!invoice) return;
    const path = "/v1/invoices/" + needPathId(invoice.id, "The invoice id");
    try {
      await ask("POST", path + "/pay", { payment_method: pm, off_session: true }, "pay:" + invoice.id + ":" + pm);
    } catch (refusal) {
      if (!wasRefused(refusal)) throw refusal;
      if (refusal.status === 402 || refusal.detail.code === "invoice_payment_intent_requires_action") return;
      const seen = await look(path, {});
      if (!seen || seen.status !== "paid") throw refusal;
    }
  }

  async function changeSubscription(subscriptionId, { plan, pm } = {}) {
    const path = planPath(subscriptionId);
    if (!plan && !pm) throw refuse("There is nothing to change.");
    if (plan) needPlan(plan);
    if (pm) needPathId(pm, "The saved card");
    const sub = await ask("GET", path, {});
    const status = planStatus(sub);
    if (status === "canceled") throw refuse("This plan has ended.");
    if (status === "incomplete") throw refuse("The first payment of this plan is not made yet.");
    const params = { default_payment_method: pm || undefined };
    if (plan) {
      const item = sub.items.data[0];
      const renews = item.price.recurring;
      // Stripe starts a new period and bills the full price at once when the interval changes,
      // whatever it is told about proration. That is not "from the next bill on", so it stops here.
      if (renews.interval !== plan.interval || renews.interval_count !== 1) throw refuse("A plan that renews by another interval has to be started as a new plan.");
      params.items = [{ id: item.id, price_data: priceOf(plan, sub.currency, await planProduct()) }];
      params.proration_behavior = "none";
    }
    const changed = await ask("POST", path, params, "change:" + subscriptionId + ":" + callMark());
    if (pm && status === "past_due") {
      await payOpenBill(subscriptionId, pm);
      return { subscriptionId, status: planStatus(await ask("GET", path, {})) };
    }
    return { subscriptionId: changed.id, status: planStatus(changed) };
  }

  /* A plan that was never paid for: call off its first bill as well. Ending the subscription alone
     leaves the bill open, and the customer may still have the payment step in front of them. */
  async function callOffFirstBill(sub) {
    const invoiceId = idOf(sub.latest_invoice);
    if (!invoiceId) return;
    try {
      await voidInvoice(invoiceId);
    } catch (refusal) {
      if (!wasRefused(refusal)) throw refusal;
      const seen = await ask("GET", "/v1/subscriptions/" + sub.id, {});
      // Paid while we were ending it. The caller has to look at the payment again, not take the plan away.
      if (planStatus(seen) === "active") throw refusal;
    }
  }

  async function unsubscribe(subscriptionId, { atPeriodEnd } = {}) {
    const path = planPath(subscriptionId);
    const sub = await ask("GET", path, {});
    const status = planStatus(sub);
    if (status === "canceled") return { subscriptionId: sub.id, status };
    if (status === "incomplete") await callOffFirstBill(sub);
    const key = "unsubscribe:" + subscriptionId + ":" + callMark();
    try {
      const ended = atPeriodEnd && status !== "incomplete"
        ? await ask("POST", path, { cancel_at_period_end: true }, key)
        : await ask("DELETE", path, {}, key);
      return { subscriptionId: ended.id, status: planStatus(ended) };
    } catch (refusal) {
      if (!wasRefused(refusal)) throw refusal;
      // Ended by someone else in the meantime: a subscription that has ended stays ended.
      const seen = await look(path, {});
      if (!seen || planStatus(seen) !== "canceled") throw refusal;
      return { subscriptionId: seen.id, status: "canceled" };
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
    if (!isRealSecret(webhookSecret) || !body || !header) throw badSignature();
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

  /* What the page may know: the publishable key, and whether money is real. */
  function publicFacts() {
    return { stripeKey: publishableKey || null, livemode: modeOf(publishableKey || secretKey) === "live" };
  }

  return { customer, open, get, charge, capture, cancel, refund, forget, subscribe, subscription, changeSubscription, unsubscribe, event, public: publicFacts };
}
