/* http.mjs, over a real web server, on Postgres and the stand-in for Stripe.

   Every request here goes through node:http, so sizes, chunks and headers are real.
   Emails go to a stand-in for Resend inside this file. Nothing leaves this computer.

   Run from sites/core/server:  node --test test/http.test.mjs */

import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";
import { start, STUB_KEYS } from "./harness-pg.mjs";
import { makePapers, openDoor } from "./tls.mjs";
import { all as shops, barber } from "../../test/shops.mjs";
import { driverFor, handle, readEnv, safeWords } from "../http.mjs";

const Ops = globalThis.CoreOps;
const LINK_KEY = "test-link-key-0123456789-0123456789"; // the one the rig uses
const CRON_SECRET = "cron-secret-for-tests-0123456789-abcdef";
const SITE = "https://shop.example";
const KB = 1024;

/* Everything the server needs to run, all of it made up. */
function settings(shop, more) {
  return Object.assign({
    CORE_SHOP_ID: shop.id, CORE_SITE_URL: SITE, CORE_ALLOWED_ORIGINS: SITE + ", https://www.shop.example",
    CORE_DB_URL: "postgres://core_app@127.0.0.1:54329/none", CORE_LINK_KEY: LINK_KEY, CORE_CRON_SECRET: CRON_SECRET,
    STRIPE_SECRET_KEY: STUB_KEYS.secretKey, STRIPE_PUBLISHABLE_KEY: STUB_KEYS.publishableKey, STRIPE_WEBHOOK_SECRET: STUB_KEYS.webhookSecret,
    RESEND_API_KEY: "re_stub", MAIL_FROM: "Test Shop <hello@shop.example>",
    CORE_ENV: "test", STRIPE_API_BASE: "http://127.0.0.1:1"
  }, more);
}

/* The shape of a certificate, with nothing in it. */
const PEM = "-----BEGIN CERTIFICATE-----\n" + "MIIB" + "A".repeat(60) + "\n" + "B".repeat(20) + "\n-----END CERTIFICATE-----\n";

const envOf = (values) => readEnv((name) => values[name]);

const servers = new Set();
afterEach(async () => {
  for (const stop of [...servers]) await stop();
});

/* The body of a node request as a web stream. When the reader has had enough the rest is thrown
   away, so that the answer still gets back to a caller who is in the middle of sending. */
function bodyOf(req) {
  return new ReadableStream({
    start(controller) {
      req.on("data", (part) => {
        controller.enqueue(new Uint8Array(part));
        if (controller.desiredSize <= 0) req.pause();
      });
      req.on("end", () => controller.close());
      req.on("error", (err) => controller.error(err));
    },
    pull() { req.resume(); },
    cancel() {
      req.removeAllListeners("data").removeAllListeners("end");
      req.resume();
    }
  });
}

/* node:http in front of handle, the way a hosting platform would be. */
async function serve(job) {
  const server = http.createServer(async (req, res) => {
    const hasBody = !["GET", "HEAD"].includes(req.method);
    const request = new Request("http://" + req.headers.host + req.url, {
      method: req.method, headers: Object.entries(req.headers).filter(([, value]) => typeof value === "string"),
      ...(hasBody ? { body: bodyOf(req), duplex: "half" } : {})
    });
    const response = await job(request);
    if (!req.readableEnded) req.removeAllListeners("data").removeAllListeners("end").resume(); // refused before it was read
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const stop = () => new Promise((resolve) => {
    servers.delete(stop);
    server.close(resolve);
    server.closeAllConnections();
  });
  servers.add(stop);
  return { url: "http://127.0.0.1:" + server.address().port, port: server.address().port, stop };
}

/* A shop that is live: the rig to look behind the scenes and to play the customer at
   Stripe, and a web server in front of the same database. */
async function live(shop, more = {}) {
  const rig = await start(shop);
  const sent = [];
  const log = [];
  const later = [];
  const toStub = (url, request) => {
    if (String(url).startsWith("https://api.resend.com/")) {
      sent.push(JSON.parse(request.body));
      return Promise.resolve(new Response(JSON.stringify({ id: "mail_" + sent.length }), { status: 200 }));
    }
    assert.ok(String(url).startsWith(rig.stub.url), "nothing is sent anywhere else: " + url);
    return fetch(url, request);
  };
  const env = envOf(settings(shop, Object.assign({ STRIPE_API_BASE: rig.stub.url }, more.env)));
  const deps = Object.assign({ sql: rig.db.connect({ max: more.max || 10, idle_timeout: 1 }), config: shop, fetch: toStub, now: rig.clock.now, log: (entry) => log.push(entry) }, more.deps);
  if (more.later) deps.later = (promise) => later.push(promise);
  const server = await serve((request) => handle(request, env, deps));

  const headersOf = (options) => {
    const headers = Object.assign({ "content-type": "application/json", "cf-connecting-ip": "198.51.100.7" }, options.headers);
    if (options.token) headers.authorization = "Bearer " + options.token;
    for (const name of Object.keys(headers)) if (headers[name] === null) delete headers[name];
    return headers;
  };
  const post = async (path, body, options = {}) => {
    const response = await fetch(server.url + path, { method: options.method || "POST", headers: headersOf(options), body: options.method === "GET" ? undefined : body });
    const text = await response.text();
    return { status: response.status, headers: response.headers, text, body: text ? JSON.parse(text) : null };
  };
  const api = (op, args, options = {}) => post("/api", JSON.stringify({ op, args: args || {}, shop: options.shop || shop.id }), options);
  const ok = async (op, args, options) => {
    const answer = await api(op, args, options);
    assert.equal(answer.status, 200, op + ": " + answer.text + " " + JSON.stringify(log.slice(-3)));
    assert.equal(answer.body.ok, true, op + ": " + answer.text);
    return answer.body;
  };
  const cron = (secret = CRON_SECRET, options = {}) => post("/cron", "{}", Object.assign({}, options, { headers: Object.assign({ "x-cron-secret": secret }, options.headers) }));
  const session = async (kind, id) => (await rig.store.tx((tx) => Ops.signIn(rig.ctx(), tx, kind, id))).token;
  return { rig, sent, log, later, server, env, deps, post, api, ok, cron, session };
}

/* The first free time for a haircut on Wednesday, booked by somebody new. */
async function book(shop, more) {
  const day = await shop.ok("slots.day", { lines: [{ id: "cut" }], date: "2027-01-06" });
  const args = Object.assign({ lines: [{ id: "cut" }], slot: { start: day.slots[0].start, resourceId: day.slots[0].resourceId }, client: shop.rig.someone(), agreed: true, idem: shop.rig.idem() }, more);
  return Object.assign({ args }, await shop.ok("book.start", args));
}

/* ---------- from the first look to a confirmed booking ---------- */

test("a deposit, from free times to a confirmed booking, through the webhook alone", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  const catalog = await shop.ok("catalog.get");
  assert.deepEqual(catalog.pay, { stripeKey: "pk_test_stub", livemode: false });
  for (const secret of ["codes", "demoPin", "alerts", "visitFields"]) assert.equal(secret in catalog.shop, false, secret + " stays inside");

  const made = await book(shop);
  assert.equal(made.booking.status, "pending");
  assert.equal(made.payment.amountCents, 2000); // half of $40
  assert.ok(made.payment.clientSecret);
  const [payment] = await rig.rows("payments");

  // The customer pays, and the page never comes back: the phone ran out of power.
  rig.stub.confirm(payment.intent_id, "pm_card_visa");
  const event = rig.stub.signedEvent("payment_intent.succeeded", payment.intent_id);
  const deliver = (signature = event.signature, body = event.body) => shop.post("/stripe-webhook", body, { headers: { "stripe-signature": signature } });
  const first = await deliver();
  assert.deepEqual([first.status, first.body], [200, { ok: true }]);
  const [booking] = await rig.rows("bookings");
  assert.equal(booking.status, "confirmed");
  assert.equal((await rig.rows("payments"))[0].status, "succeeded");
  assert.ok(booking.card_id, "the card is kept for the balance");

  // Stripe sends an event again whenever it is not sure. Nothing happens twice.
  const messages = (await rig.rows("messages")).length;
  const again = await Promise.all([deliver(), deliver(), deliver()]);
  assert.deepEqual(again.map((answer) => answer.status), [200, 200, 200]);
  assert.equal((await rig.rows("messages")).length, messages);
  assert.equal((await rig.rows("events")).length, 1);
  assert.equal(shop.log.filter((line) => line.code === "replay").length, 3);

  // The mail goes out with the next cron. The customer opens the link in it and sees the booking.
  assert.equal((await shop.cron()).status, 200);
  const mail = shop.sent.find((one) => one.to[0] === made.args.client.email);
  assert.match(mail.subject, /Test Barbers/);
  assert.equal(mail.reply_to, "desk@example.com");
  const link = /https:\/\/shop\.example\/account\.html#m=([\w-]+)/.exec(mail.text);
  assert.ok(link, "the mail has the manage link, built from CORE_SITE_URL");
  const seen = await shop.ok("manage.get", { token: link[1] });
  assert.equal(seen.booking.ref, made.booking.ref);
  await rig.check();
});

test("with a platform that can wait, the confirmation goes out at once and only once", async () => {
  const shop = await live(barber(), { later: true });
  const made = await book(shop);
  await shop.rig.play(made.payment);
  assert.equal((await shop.ok("pay.settle", { paymentId: made.payment.id, token: made.payment.token })).status, "succeeded");
  await Promise.all(shop.later);
  const mine = () => shop.sent.filter((one) => one.to[0] === made.args.client.email).length;
  assert.equal(mine(), 1);
  await shop.cron();
  assert.equal(mine(), 1);
  await shop.rig.check();
});

test("a sign-in link arrives, opens the account, and the account opens nothing else", async () => {
  const shop = await live(barber(), { later: true });
  const made = await book(shop);
  await shop.rig.play(made.payment);
  await shop.ok("pay.settle", { paymentId: made.payment.id, token: made.payment.token });
  const email = made.args.client.email;
  assert.deepEqual(await shop.ok("account.link", { email }), { ok: true, sent: true });
  assert.deepEqual(await shop.ok("account.link", { email: "nobody@example.com" }), { ok: true, sent: true });
  await Promise.all(shop.later);
  assert.equal(shop.sent.filter((one) => one.to[0] === "nobody@example.com").length, 0);
  // The confirmation of the visit goes to the same address at about the same time.
  const tokens = shop.sent.filter((one) => one.to[0] === email).map((one) => /#in=([\w-]+)/.exec(one.text)).filter(Boolean);
  assert.equal(tokens.length, 1);
  const token = tokens[0][1];
  const opened = await shop.ok("account.open", { token });
  const me = await shop.ok("account.me", {}, { token: opened.session.token || opened.session });
  assert.equal(me.upcoming.length, 1);
  assert.equal((await shop.api("admin.today", { date: "2027-01-05" }, { token: opened.session.token || opened.session })).body.error.code, "sign_in");
  await shop.rig.check();
});

/* ---------- the webhook ---------- */

test("the webhook: one answer for everything it does not let in, and nothing changes", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  const made = await book(shop);
  const [payment] = await rig.rows("payments");
  rig.stub.confirm(payment.intent_id, "pm_card_visa");
  const event = rig.stub.signedEvent("payment_intent.succeeded", payment.intent_id);
  const forged = event.body.replace("payment_intent.succeeded", "payment_intent.canceled!");
  const send = (body, headers, method) => shop.post("/stripe-webhook", body, { method, headers });
  const answers = [
    await send(event.body, { "stripe-signature": null }),
    await send(event.body, { "stripe-signature": "t=1,v1=00" }),
    await send(forged, { "stripe-signature": event.signature }),
    await send(event.body + " ", { "stripe-signature": event.signature }),
    await send(event.body, { "stripe-signature": event.signature, "content-type": "text/plain" }),
    await send(event.body, { "stripe-signature": event.signature, origin: "https://evil.example" }),
    await send("x".repeat(256 * KB + 1), { "stripe-signature": event.signature }),
    await send(undefined, {}, "GET")
  ];
  for (const answer of answers) assert.deepEqual([answer.status, answer.text], [400, "{\"ok\":false}"]);
  // Signed correctly, but a recording from ten minutes ago.
  rig.clock.forward("6m");
  assert.equal((await send(event.body, { "stripe-signature": event.signature })).status, 400);
  assert.equal((await rig.rows("bookings"))[0].status, "pending");
  assert.equal((await rig.rows("events")).length, 0);
  assert.equal(made.booking.status, "pending");
});

test("the webhook: events about something that is not ours are fine and change nothing", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  await book(shop);
  // The same Stripe account may be used for something else, or by another shop's site.
  const customer = await rig.gateway.customer({ client: { id: "cl_other", name: "Other Person", email: "other@example.com" } });
  const other = await rig.gateway.open({ id: "py_other", mode: "pay", amountCents: 900, currency: "usd", customerId: customer.customerId, description: "Other shop", meta: { shop_id: "other-shop", payment_id: "py_other" } });
  rig.stub.confirm(other.intentId, "pm_card_visa");
  const before = await rig.rows("payments");
  const answer = await rig.stub.sendEvent("payment_intent.succeeded", other.intentId, shop.server.url + "/stripe-webhook");
  assert.equal(answer.status, 200);
  const odd = await rig.stub.sendEvent("customer.created", customer.customerId, shop.server.url + "/stripe-webhook");
  assert.equal(odd.status, 200);
  assert.deepEqual(await rig.rows("payments"), before);
  assert.equal(shop.log.filter((line) => line.code === "not ours").length, 2);
});

test("the webhook: when Stripe or the database can not be asked, Stripe is told to send it again", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  await book(shop);
  const [payment] = await rig.rows("payments");
  rig.stub.confirm(payment.intent_id, "pm_card_visa");
  const event = rig.stub.signedEvent("payment_intent.succeeded", payment.intent_id);
  const deliver = () => shop.post("/stripe-webhook", event.body, { headers: { "stripe-signature": event.signature } });
  rig.stub.fail(1000, 500, { shouldRetry: false });
  assert.deepEqual([(await deliver()).status, (await rig.rows("events")).length], [500, 0]);
  rig.stub.fail(0);
  assert.equal((await deliver()).status, 200);
  assert.equal((await rig.rows("bookings"))[0].status, "confirmed");
  await shop.rig.check();
});

/* ---------- who may call what ---------- */

test("every operation, asked by everybody: only the right people get as far as its arguments", async () => {
  const shop = await live(barber(), { max: 20 });
  const { rig } = shop;
  const client = await rig.store.insert("clients", { name: "Cleo Sample", email: "cleo@example.com", email_lc: "cleo@example.com" });
  const off = await rig.asStaff("owner", "Gone");
  const station = await rig.store.insert("staff", { name: "Counter", role: "station", active: true });
  const tokens = {
    nobody: null,
    client: await shop.session("client", client.id),
    staff: await shop.session("staff", rig.staff.staff.id),
    owner: await shop.session("staff", rig.owner.staff.id),
    station: await shop.session("staff", station.id),
    "switched off": await shop.session("staff", off.staff.id),
    "made up": "A".repeat(43)
  };
  await rig.store.update("staff", off.staff.id, { active: false });

  const signedIn = { nobody: "public", client: "client", staff: "staff", owner: "owner", station: "station", "switched off": "public", "made up": "public", "too old": "public" };
  /* What the gate says before it looks at an argument. "bad_request" means that the caller got past it. */
  const expected = (op, who) => {
    if (op.who === "system" || demoOnly.has(op.name)) return "not_allowed";
    if (op.who === "public") return "bad_request";
    if (op.who === "client") return who === "client" ? "bad_request" : "sign_in";
    if (!["staff", "owner", "station"].includes(who)) return "sign_in";
    if (who === "station") return op.station ? "bad_request" : "not_allowed";
    return op.who === "owner" && who !== "owner" ? "not_allowed" : "bad_request";
  };
  const demoOnly = new Set(["staff.pin", "account.sample", "admin.demo.reset"]);
  const ops = Ops.list();
  assert.ok(ops.length > 100, "every file of operations is loaded: " + ops.length);

  let address = 0;
  const ask = async (op, who, token) => {
    address += 1; // a visitor each, or the limits would answer first
    // An argument that no operation knows: nobody gets as far as doing something.
    const got = await shop.api(op.name, { not_an_argument: 1 }, { token, headers: { "cf-connecting-ip": "10.1." + (address >> 8) + "." + (address & 255) } });
    return got.body.ok ? "ok" : got.body.error.code;
  };
  const wrong = [];
  const everybody = async (callers) => {
    for (const who of Object.keys(callers)) {
      const results = [];
      for (let i = 0; i < ops.length; i += 16) results.push(...await Promise.all(ops.slice(i, i + 16).map((op) => ask(op, who, callers[who]))));
      ops.forEach((op, i) => {
        const want = expected(op, signedIn[who]);
        if (results[i] !== want) wrong.push(who + " calls " + op.name + ": " + results[i] + ", should be " + want);
      });
    }
  };
  await everybody(tokens);
  assert.deepEqual(wrong, []);

  // Twelve hours later the owner has to sign in again, and a month later the client.
  rig.clock.forward("12h");
  await everybody({ "too old": tokens.owner });
  rig.clock.forward("30d");
  await everybody({ "too old": tokens.client });
  assert.deepEqual(wrong, []);
  assert.equal((await rig.rows("audit")).filter((row) => row.actor === "system").length, 0);
});

test("a person who is switched off is out with the next request, and half an hour without use signs out", async () => {
  const shop = await live(barber());
  const token = await shop.session("staff", shop.rig.staff.staff.id);
  assert.equal((await shop.api("staff.me", {}, { token })).body.ok, true);
  shop.rig.clock.forward("29m");
  assert.equal((await shop.api("staff.me", {}, { token })).body.ok, true);
  shop.rig.clock.forward("31m");
  assert.equal((await shop.api("staff.me", {}, { token })).body.error.code, "sign_in");
  const fresh = await shop.session("staff", shop.rig.staff.staff.id);
  assert.equal((await shop.api("staff.me", {}, { token: fresh })).body.ok, true);
  await shop.rig.store.update("staff", shop.rig.staff.staff.id, { active: false });
  assert.equal((await shop.api("staff.me", {}, { token: fresh })).body.error.code, "sign_in");
});

test("only the bearer token says who is calling", async () => {
  const shop = await live(barber());
  const token = await shop.session("staff", shop.rig.owner.staff.id);
  const tries = [
    { headers: { cookie: "session=" + token } }, { headers: { authorization: token } }, { headers: { authorization: "Basic " + token } },
    { headers: { "x-staff": shop.rig.owner.staff.id, "x-demo": "true" } }
  ];
  for (const one of tries) assert.equal((await shop.api("staff.me", {}, one)).body.error.code, "sign_in");
  assert.equal((await shop.api("staff.pin", { pin: "2468" })).body.error.code, "not_allowed", "the PIN is for a demo, and this never is one");
});

/* ---------- what /api takes in ---------- */

test("the way in: method, origin, content type, JSON, the shop", async () => {
  const shop = await live(barber());
  const good = JSON.stringify({ op: "queue.get", args: {}, shop: "test-barber" });
  const cases = [
    ["GET", { method: "GET" }, null, 405, "bad_request"],
    ["PUT", { method: "PUT" }, good, 405, "bad_request"],
    ["another site", { headers: { origin: "https://evil.example" } }, good, 403, "not_allowed"],
    ["almost ours", { headers: { origin: "https://shop.example.evil.example" } }, good, 403, "not_allowed"],
    ["ours without the s", { headers: { origin: "http://shop.example" } }, good, 403, "not_allowed"],
    ["a page from a file", { headers: { origin: "null" } }, good, 403, "not_allowed"],
    ["a form", { headers: { "content-type": "application/x-www-form-urlencoded" } }, good, 415, "bad_request"],
    ["plain text", { headers: { "content-type": "text/plain" } }, good, 415, "bad_request"],
    ["no type", { headers: { "content-type": "" } }, good, 415, "bad_request"],
    ["broken JSON", {}, "{\"op\": ", 400, "bad_request"],
    ["nothing", {}, "", 400, "bad_request"],
    ["a list", {}, "[1]", 400, "bad_request"],
    ["null", {}, "null", 400, "bad_request"],
    ["no operation", {}, "{\"shop\":\"test-barber\"}", 400, "bad_request"],
    ["an operation that is not a word", {}, "{\"op\":{\"$ne\":1},\"shop\":\"test-barber\"}", 400, "bad_request"],
    ["not text", {}, new Uint8Array([0x7b, 0x22, 0xff, 0xfe]), 400, "bad_request"],
    ["another shop", {}, good.replace("test-barber", "test-spa"), 404, "not_found"],
    ["no shop", {}, "{\"op\":\"queue.get\"}", 404, "not_found"]
  ];
  for (const [name, options, body, status, code] of cases) {
    const answer = await shop.post("/api", body, options);
    assert.deepEqual([answer.status, answer.body.ok, answer.body.error.code], [status, false, code], name);
    assert.equal(typeof answer.body.error.message, "string", name);
    assert.equal(answer.headers.get("cache-control"), "no-store", name);
  }
  for (const op of ["nothing.here", "__proto__", "constructor", "toString", ""]) assert.equal((await shop.api(op, {})).body.error.code, "not_found", op);
  for (const args of ["text", 5, [], true]) assert.equal((await shop.post("/api", JSON.stringify({ op: "queue.get", args, shop: "test-barber" }))).body.error.code, "bad_request");
  assert.equal((await shop.post("/nowhere", good)).status, 404);
  assert.equal((await shop.post("/", good)).status, 404);
  assert.equal((await shop.api("queue.get")).status, 200);
});

test("CORS: our own pages are named one by one, nobody else is, and never a star", async () => {
  const shop = await live(barber());
  for (const origin of [SITE, "https://www.shop.example"]) {
    const answer = await shop.api("queue.get", {}, { headers: { origin } });
    assert.deepEqual([answer.status, answer.headers.get("access-control-allow-origin"), answer.headers.get("vary")], [200, origin, "Origin"]);
    const asked = await shop.post("/api", null, { method: "OPTIONS", headers: { origin, "content-type": null, "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type" } });
    assert.deepEqual([asked.status, asked.headers.get("access-control-allow-origin"), asked.headers.get("access-control-allow-methods"), asked.headers.get("access-control-allow-headers")], [204, origin, "POST", "authorization, content-type"]);
    assert.equal(asked.headers.get("access-control-allow-credentials"), null);
  }
  for (const method of ["OPTIONS", "POST"]) {
    const answer = await shop.post("/api", "{}", { method, headers: { origin: "https://evil.example" } });
    assert.deepEqual([answer.status, answer.headers.get("access-control-allow-origin")], [403, null]);
  }
  assert.equal((await shop.api("queue.get")).headers.get("access-control-allow-origin"), null, "no origin, nothing to allow");
});

/* Sends pieces one by one, with no content-length, and says how much was taken before the answer came. */
function sendInPieces(shop, pieces, headers) {
  return new Promise((resolve, reject) => {
    let sent = 0;
    const req = http.request({ host: "127.0.0.1", port: shop.server.port, path: "/api", method: "POST", headers: Object.assign({ "content-type": "application/json", "transfer-encoding": "chunked", "cf-connecting-ip": "198.51.100.9" }, headers) }, (res) => {
      const parts = [];
      res.on("data", (part) => parts.push(part));
      res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(parts).toString()), sent }));
      res.on("error", reject);
      answered = true;
    });
    let answered = false;
    req.on("error", (err) => { if (!answered) reject(err); });
    (async () => {
      for (const piece of pieces) {
        if (answered) return;
        sent += piece.length;
        if (!req.write(piece)) await new Promise((go) => { req.once("drain", go); req.once("close", go); });
        await new Promise((go) => setImmediate(go));
      }
      req.end();
    })();
  });
}

test("a body that is too large is stopped on its way in, whoever sends it and however", async () => {
  const shop = await live(barber());
  const piece = "x".repeat(16 * KB);
  const flood = (start, count) => [start].concat(Array.from({ length: count }, () => piece));
  const big = await sendInPieces(shop, flood("{\"op\":\"book.start\",\"shop\":\"test-barber\",\"args\":{\"note\":\"", 640));
  assert.equal(big.status, 413);
  assert.ok(big.sent < 5 * KB * KB, "it was not read to the end: " + big.sent);

  // Just under the limit is read, and answered as what it is.
  const note = "x".repeat(63 * KB);
  assert.equal((await shop.api("quote.get", { note })).body.error.code, "bad_request");
  const claimed = await shop.post("/api", "{}" + " ".repeat(8 * KB * KB));
  assert.equal(claimed.status, 413);

  // Only a photo may be larger, and only for somebody who is signed in to the console.
  const photo = "{\"op\":\"admin.client.photo.add\",\"shop\":\"test-barber\",\"args\":{\"clientId\":\"cl_x\",\"file\":{\"type\":\"image/png\",\"base64\":\"";
  assert.equal((await sendInPieces(shop, flood(photo, 40))).status, 413);
  const client = await shop.rig.store.insert("clients", { name: "Cleo Sample", email: "cleo@example.com", email_lc: "cleo@example.com" });
  assert.equal((await sendInPieces(shop, flood(photo, 40), { authorization: "Bearer " + await shop.session("client", client.id) })).status, 413);
  const staff = { authorization: "Bearer " + await shop.session("staff", shop.rig.staff.staff.id) };
  const taken = await sendInPieces(shop, flood(photo, 40).concat(["\"}}}"]), staff);
  assert.deepEqual([taken.status, taken.body.error.code], [200, "not_ready"], "read to the end. This shop has no storage for photos");
  assert.equal((await sendInPieces(shop, flood(photo, 490), staff)).status, 413, "7 MB is the end for a photo too");
  // The name at the start is a photo, the one that counts is not.
  const second = await sendInPieces(shop, flood(photo, 40).concat(["\"}},\"op\":\"book.start\"}"]), staff);
  assert.equal(second.status, 413);
});

test("a photo goes through storage, and its address comes back", async () => {
  const kept = new Map();
  const shop = await live(barber(), {
    env: { SUPABASE_URL: "http://127.0.0.1:9", SUPABASE_SERVICE_ROLE_KEY: "service_stub" }
  });
  const inner = shop.deps.fetch;
  shop.deps.fetch = async (url, request) => {
    if (!String(url).startsWith("http://127.0.0.1:9/storage/v1")) return inner(url, request);
    const path = new URL(url).pathname.replace("/storage/v1/object/", "");
    if (path.startsWith("sign/")) return Response.json({ signedURL: "/object/" + path + "?token=t" });
    kept.set(path, request.body.length);
    return Response.json({ Key: path, Id: "1" });
  };
  const client = await shop.rig.store.insert("clients", { name: "Cleo Sample", email: "cleo@example.com", email_lc: "cleo@example.com" });
  const token = await shop.session("staff", shop.rig.staff.staff.id);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from("IHDR"), Buffer.from([0, 0, 0, 40, 0, 0, 0, 30, 8, 6, 0, 0, 0]), Buffer.alloc(5 * KB * KB - 29)]); // as large as a photo may be
  const added = await shop.ok("admin.client.photo.add", { clientId: client.id, kind: "after", file: { type: "image/png", base64: png.toString("base64") } }, { token });
  const [row] = await shop.rig.rows("photos");
  assert.deepEqual([...kept], [["core-private/" + row.path, png.length]]);
  assert.equal(added.photo.url, "http://127.0.0.1:9/storage/v1/object/sign/core-private/" + row.path + "?token=t");
});

test("a picture from a customer may be as large, with the link of a booking and at a shop that asks for pictures, and never one too many", async () => {
  const asking = barber();
  asking.booking.pictures = { max: 3 };
  const kept = new Set();
  const shop = await live(asking, { env: { SUPABASE_URL: "http://127.0.0.1:9", SUPABASE_SERVICE_ROLE_KEY: "service_stub" } });
  const inner = shop.deps.fetch;
  shop.deps.fetch = async (url, request) => {
    if (!String(url).startsWith("http://127.0.0.1:9/storage/v1")) return inner(url, request);
    const path = new URL(url).pathname.replace("/storage/v1/object/", "");
    if (path.startsWith("sign/")) return Response.json({ signedURL: "/object/" + path + "?token=t" });
    if (request.method === "DELETE") return Response.json([{ name: "x" }]);
    kept.add(path);
    return Response.json({ Key: path, Id: "1" });
  };
  const made = await book(shop, { lines: [{ id: "kids" }] });
  const picture = (size) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]), Buffer.from("IHDR"), Buffer.from([0, 0, 0, 40, 0, 0, 0, 30, 8, 6, 0, 0, 0]), Buffer.alloc(size - 29)]).toString("base64");
  const args = (token, size) => ({ token, idem: crypto.randomUUID(), file: { type: "image/png", base64: picture(size) } });
  const added = await shop.ok("manage.picture.add", args(made.token, 5 * KB * KB));
  assert.deepEqual([added.left, added.picture.width, kept.size], [2, 40, 1]);
  assert.match(added.picture.url, /^http:\/\/127\.0\.0\.1:9\/storage\/v1\/object\/sign\/core-private\//);

  // Without a link that works, and with the link anywhere but at the start, it ends at 64 KB like everything else.
  const piece = "x".repeat(16 * KB);
  const flood = (start) => [start].concat(Array.from({ length: 40 }, () => piece));
  const start = (token) => "{\"op\":\"manage.picture.add\",\"args\":{\"token\":\"" + token + "\",\"file\":{\"type\":\"image/png\",\"base64\":\"";
  assert.equal((await sendInPieces(shop, flood(start("A".repeat(43))))).status, 413);
  assert.equal((await sendInPieces(shop, flood("{\"op\":\"manage.picture.add\",\"args\":{\"file\":{\"type\":\"image/png\",\"base64\":\""))).status, 413);
  assert.equal((await sendInPieces(shop, flood(start(made.token)).concat(["\"}},\"op\":\"book.start\",\"shop\":\"test-barber\"}"]))).status, 413);

  // Five at the same moment, on a real database: two places are left.
  const all = await Promise.all(Array.from({ length: 5 }, () => shop.api("manage.picture.add", args(made.token, 1000))));
  assert.deepEqual(all.map((one) => (one.body.ok ? "ok" : one.body.error.code)).sort(), ["conflict", "conflict", "conflict", "ok", "ok"]);
  const rows = await shop.rig.rows("photos");
  assert.deepEqual([rows.length, kept.size], [3, 3]);
  assert.ok(rows.every((row) => row.kind === "reference" && row.by_staff === null && row.to_client === false));

  // The booking ends and its client is being erased while a picture is on its way: it waits, and then it is too late.
  const last = await book(shop, { lines: [{ id: "kids" }] });
  const row = (await shop.rig.rows("bookings")).find((one) => one.ref === last.booking.ref);
  let late = null;
  await shop.rig.store.tx(async (tx) => {
    await tx.lock("client:" + row.client_id);
    late = shop.api("manage.picture.add", args(last.token, 1000));
    await new Promise((resolve) => { setTimeout(resolve, 400); });
    await tx.update("bookings", row.id, { status: "cancelled" });
  });
  assert.equal((await late).body.error.code, "not_allowed");
  assert.deepEqual([(await shop.rig.rows("photos")).length, kept.size], [3, 3]);

  const plain = await live(barber());
  const other = await book(plain, { lines: [{ id: "kids" }] });
  assert.equal((await sendInPieces(plain, flood(start(other.token)))).status, 413, "a shop that does not ask for pictures");
});

test("a list of 200 clients from the old system may be larger, for a signed-in owner and nobody else", async () => {
  const shop = await live(barber());
  const start = "{\"op\":\"admin.clients.import\",\"shop\":\"test-barber\",\"args\":{\"rows\":[";
  const long = "Likes the window seat. ".repeat(20);
  const rows = Array.from({ length: 200 }, (_, i) => JSON.stringify({ name: "Sample Person " + i, email: "person" + i + "@example.com", note: long }));
  const body = start + rows.join(",") + "]}}";
  assert.ok(body.length > 100 * KB, "larger than anything else may be: " + body.length);
  const send = async (pieces, token) => sendInPieces(shop, pieces, token ? { authorization: "Bearer " + token } : {});
  const half = [body.slice(0, 70 * KB), body.slice(70 * KB)];
  const owner = await shop.session("staff", shop.rig.owner.staff.id);
  for (const token of [null, "A".repeat(43), await shop.session("staff", shop.rig.staff.staff.id)]) assert.equal((await send(half, token)).status, 413);
  assert.equal((await shop.rig.rows("clients")).length, 0);

  const taken = await send(half, owner);
  assert.deepEqual([taken.status, taken.body.ok, taken.body.added, taken.body.skipped], [200, true, 200, []]);
  // It ends somewhere for the owner too, and the name at the start is the one that counts.
  const piece = "x".repeat(16 * KB);
  assert.equal((await send([start].concat(Array.from({ length: 200 }, () => piece)), owner)).status, 413);
  assert.equal((await send([start, ...Array.from({ length: 6 }, () => piece), "]},\"op\":\"admin.client.photo.add\"}"], owner)).status, 400, "broken JSON");
  const swapped = [start + "\"" + piece.repeat(6), "\"]},\"op\":\"admin.client.photo.add\"}"];
  assert.equal((await send(swapped, owner)).status, 413);
});

/* ---------- what a refusal gives away ---------- */

test("a session that is over, switched off or made up gets the very same answer as none at all", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  const client = await rig.store.insert("clients", { name: "Cleo Sample", email: "cleo@example.com", email_lc: "cleo@example.com" });
  const gone = await rig.asStaff("owner", "Gone");
  const tokens = { over: await shop.session("staff", rig.staff.staff.id), "a client's, over": await shop.session("client", client.id) };
  rig.clock.forward("31d");
  tokens["switched off"] = await shop.session("staff", gone.staff.id);
  await rig.store.update("staff", gone.staff.id, { active: false });
  tokens["an emailed link that is not used yet"] = "B".repeat(43);
  await rig.store.insert("sessions", { kind: "sign_in", subject_id: client.id, token_hash: await rig.ctx().hash("B".repeat(43)), expires_at: rig.clock.now() + 60000 });
  Object.assign(tokens, { "made up": "A".repeat(43), "half a token": "short" });

  const shown = (answer) => JSON.stringify([answer.status, answer.text, [...answer.headers].filter(([name]) => !["x-request-id", "date"].includes(name))]);
  for (const op of ["staff.me", "admin.today", "admin.refund", "account.me", "catalog.get"]) {
    const nobody = shown(await shop.api(op, {}));
    for (const [name, token] of Object.entries(tokens)) assert.equal(shown(await shop.api(op, {}, { token })), nobody, op + " with a session that is " + name);
  }
});

test("a wrong shop, an unknown operation and a body that is not one are answered without asking the database", async () => {
  const shop = barber();
  const noDatabase = Object.assign(() => assert.fail("the database is asked"), { begin: () => assert.fail("the database is asked") });
  const ask = async (body, headers) => {
    const request = new Request("https://api.example/api", { method: "POST", headers: Object.assign({ "content-type": "application/json", authorization: "Bearer " + "A".repeat(43) }, headers), body });
    const answer = await handle(request, envOf(settings(shop)), { sql: noDatabase, config: shop, log: () => {} });
    return [answer.status, (await answer.json()).error.code];
  };
  const call = (op, id) => JSON.stringify({ op, args: {}, shop: id });
  assert.deepEqual(await ask(call("queue.get", "test-spa")), [404, "not_found"]);
  assert.deepEqual(await ask(call("nothing.here", "test-spa")), [404, "not_found"], "for a wrong shop it does not matter what is asked");
  assert.deepEqual(await ask(call("nothing.here", shop.id)), [200, "not_found"]);
  assert.deepEqual(await ask("{"), [400, "bad_request"]);
  assert.deepEqual(await ask(call("queue.get", shop.id), { "content-type": "text/plain" }), [415, "bad_request"]);
});

/* ---------- the cron ---------- */

test("the cron: with its secret it sweeps and says how much, without it there is one answer", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  await book(shop);
  rig.clock.forward("11m"); // the ten minutes of the payment step are over
  const wrong = [
    await shop.cron(""), await shop.cron(CRON_SECRET.slice(0, -1)), await shop.cron(CRON_SECRET + "x"), await shop.cron(LINK_KEY),
    await shop.cron(null), await shop.cron(CRON_SECRET, { headers: { origin: "https://evil.example" } }), await shop.cron(CRON_SECRET, { method: "GET" })
  ];
  for (const answer of wrong) assert.deepEqual([answer.status, answer.text], [400, "{\"ok\":false}"]);
  assert.equal((await rig.rows("bookings"))[0].status, "pending");

  const answer = await shop.cron();
  assert.equal(answer.status, 200);
  assert.deepEqual(Object.keys(answer.body).sort(), ["counts", "failed", "ok"]);
  assert.equal(answer.body.counts["pay.pending"], 1);
  for (const count of Object.values(answer.body.counts)) assert.equal(typeof count, "number");
  assert.equal((await rig.rows("bookings"))[0].status, "expired");
  const both = await Promise.all([shop.cron(), shop.cron(), shop.cron()]);
  assert.deepEqual(both.map((one) => one.status), [200, 200, 200]);
  await rig.check();
});

test("a new link key after a leak: the old links and codes are dead at once, and the next cron gives everybody one that works", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  const made = await book(shop);
  await rig.play(made.payment);
  await shop.ok("pay.settle", { paymentId: made.payment.id, token: made.payment.token });
  const owner = await shop.session("staff", rig.owner.staff.id);
  await shop.ok("admin.voucher.issue", { amountCents: 5000, to: { name: "Ro", email: "ro@example.com" }, pay: "none", idem: rig.idem() }, { token: owner });
  assert.equal((await shop.cron()).status, 200);
  const codeInMail = () => /[A-Z2-9]{4}(?:-[A-Z2-9]{4}){3}/.exec(shop.sent.find((mail) => mail.to[0] === "ro@example.com").text)[0];
  const card = { shown: codeInMail() };

  const keyOf = (key) => {
    const env = envOf(settings(barber(), { STRIPE_API_BASE: rig.stub.url, CORE_LINK_KEY: key }));
    const send = async (path, body, headers) => {
      const answer = await handle(new Request("https://api.example" + path, { method: "POST", headers: Object.assign({ "content-type": "application/json", "cf-connecting-ip": "198.51.100.7" }, headers), body }), env, shop.deps);
      return answer.json();
    };
    return {
      call: (op, args, token) => send("/api", JSON.stringify({ op, args, shop: "test-barber" }), token ? { authorization: "Bearer " + token } : {}),
      cron: () => send("/cron", "{}", { "x-cron-secret": CRON_SECRET })
    };
  };
  const stamps = async () => JSON.stringify([await rig.rows("bookings"), await rig.rows("vouchers")].flat().map((row) => [row.id, row.updated_at]));
  const quiet = await stamps();
  rig.clock.forward("1m");
  assert.equal((await shop.cron()).body.counts["links.new_key"], 0);
  assert.equal(await stamps(), quiet, "with the same key nothing is touched");

  const next = keyOf("another-link-key-9876543210-9876543210");
  const works = async (on, token, code) => [(await on.call("manage.get", { token })).ok, (await on.call("gift.check", { code })).ok];
  assert.deepEqual(await works(keyOf(LINK_KEY), made.token, card.shown), [true, true]);
  assert.deepEqual(await works(next, made.token, card.shown), [false, false]);
  assert.ok((await next.cron()).counts["links.new_key"] >= 2);
  assert.deepEqual(await works(next, made.token, card.shown), [false, false], "what leaked stays dead");
  // Nobody is signed out, and the console has the new code and the new link to send.
  const sent = await next.call("admin.booking.send", { id: (await rig.rows("bookings"))[0].id, what: "confirmation" }, owner);
  const link = /#m=([\w-]{43})/.exec(JSON.stringify(sent))[1];
  assert.notEqual(link, made.token);
  await next.call("admin.voucher.resend", { id: (await rig.rows("vouchers"))[0].id }, owner);
  shop.sent.length = 0;
  await next.cron();
  const code = codeInMail();
  assert.deepEqual(await works(next, link, code), [true, true]);
  // Put in by mistake: with the old key back, the old ones work again.
  await shop.cron();
  assert.deepEqual(await works(keyOf(LINK_KEY), made.token, card.shown), [true, true]);
});

/* ---------- the environment ---------- */

test("the environment: every name is checked, and a wrong one closes everything", async () => {
  const shop = barber();
  const good = settings(shop);
  assert.ok(envOf(good));
  const wrongOnes = {
    CORE_SHOP_ID: ["", "Test Barber", undefined], CORE_SITE_URL: ["shop.example", "http://shop.example", "ftp://shop.example", undefined],
    CORE_ALLOWED_ORIGINS: ["*", SITE + "/", SITE + " *", "https://other.example", "null", "", undefined],
    CORE_DB_URL: ["postgres://postgres@db.example/postgres", "postgres://core_apps@db.example/x", "https://db.example", undefined],
    CORE_LINK_KEY: ["short", "a".repeat(64), LINK_KEY.slice(0, 31), undefined], CORE_CRON_SECRET: ["short", LINK_KEY, undefined],
    STRIPE_SECRET_KEY: ["pk_test_stub", "sk_live_stub", "stub", undefined], STRIPE_PUBLISHABLE_KEY: ["sk_test_stub", "pk_live_stub", undefined],
    STRIPE_WEBHOOK_SECRET: ["secret", undefined], MAIL_FROM: ["Test Shop", "a@b.example\r\nBcc: c@d.example"], TWILIO_FROM: ["Shop"], TWILIO_ACCOUNT_SID: ["1234"],
    SUPABASE_URL: ["http://project.example"], SUPABASE_SECRET_KEY: ["sb_secret_a b"],
    CORE_DB_CA: ["the certificate", "-----BEGIN CERTIFICATE-----", PEM + PEM.replace(/CERTIFICATE/g, "PRIVATE KEY")], CORE_IP_HEADER: ["x forwarded"], CORE_ENV: ["production"], STRIPE_API_BASE: ["https://user:pw@stripe.example", "nowhere"]
  };
  for (const [name, values] of Object.entries(wrongOnes)) {
    for (const value of values) {
      let thrown = null;
      try {
        envOf(Object.assign({}, good, { [name]: value }));
      } catch (err) {
        thrown = err;
      }
      assert.ok(thrown && thrown.names.includes(name), name + " = " + value);
      if (value && value.length > 6) assert.equal(thrown.message.includes(value), false, "the value is not repeated");
    }
  }
  // What Supabase itself writes may have a shape we do not know yet. That costs the photos, never the bookings.
  for (const value of ["{}", "not json", "{\"default\":\"sb_secret_stub\"}"]) assert.ok(envOf(Object.assign({}, good, { SUPABASE_SECRET_KEYS: value })));
  // Outside a test there is no other address for Stripe, and keys have their real length.
  const real = Object.assign({}, good, { CORE_ENV: undefined });
  assert.throws(() => envOf(real), (err) => ["STRIPE_API_BASE", "STRIPE_SECRET_KEY"].every((name) => err.names.includes(name)));

  // A server with a hole in its settings says one line and touches nothing.
  const answers = [];
  const log = [];
  for (const env of [null, undefined, {}, Object.assign({}, good), envOf(good)]) {
    for (const path of ["/api", "/cron", "/stripe-webhook"]) {
      const request = new Request("https://api.example" + path, { method: "POST", headers: { "content-type": "application/json", "x-cron-secret": CRON_SECRET }, body: "{}" });
      const answer = await handle(request, env, { sql: undefined, config: shop, log: (entry) => log.push(entry) });
      answers.push(answer.status + " " + await answer.text());
    }
  }
  assert.deepEqual([...new Set(answers)], ["500 {\"ok\":false,\"error\":{\"code\":\"server\",\"message\":\"This server is not set up.\",\"field\":null}}"]);
  assert.equal(log.every((line) => line.code === "not set up"), true);
});

test("the shop file must be this shop's, and a demo or a preview never gets a real database", async () => {
  const ask = async (values, config) => {
    const log = [];
    const sql = Object.assign(() => assert.fail("the database is not asked"), { begin: () => assert.fail("the database is not asked") });
    const request = new Request("https://api.example/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "queue.get", args: {}, shop: values.CORE_SHOP_ID }) });
    return { answer: await handle(request, envOf(values), { sql, config, log: (entry) => log.push(entry) }), log };
  };
  const long = "0123456789abcdefghij";
  const real = { CORE_ENV: undefined, STRIPE_API_BASE: undefined, STRIPE_SECRET_KEY: "sk_test_" + long, STRIPE_PUBLISHABLE_KEY: "pk_test_" + long, STRIPE_WEBHOOK_SECRET: "whsec_" + long };
  const other = await ask(settings(shops.spa()), barber());
  assert.equal(other.answer.status, 500);
  assert.match(other.log[0].message, /not the one of CORE_SHOP_ID/);
  const demo = await ask(settings(barber(), real), barber());
  assert.equal(demo.answer.status, 500);
  assert.match(demo.log[0].message, /demo/);
  const preview = await ask(settings(barber(), real), Object.assign(barber(), { demo: false, preview: true }));
  assert.equal(preview.answer.status, 500);
  assert.match(preview.log[0].message, /preview/);
});

/* ---------- the line to the database ---------- */

test("the certificate of the database: taken in however it was pasted", () => {
  const good = settings(barber());
  const file = PEM + "\r\n" + PEM;
  for (const pasted of [file, file.replace(/\r?\n/g, " "), file.replace(/\r?\n/g, "\\n"), "subject=Some Root\n" + file]) {
    const env = envOf(Object.assign({}, good, { CORE_DB_CA: pasted }));
    assert.equal(env.CORE_DB_CA, PEM + PEM);
    assert.deepEqual(driverFor(env).ssl, { ca: PEM + PEM, rejectUnauthorized: true });
  }
  assert.equal(driverFor(envOf(good)).ssl, false, "on this computer there is nobody in between");
  const away = Object.assign({}, good, { CORE_DB_URL: "postgres://core_app.abc:pw@db.example:6543/postgres?sslmode=disable" });
  assert.equal(driverFor(envOf(away)).ssl, "require");
  // The address can not switch it off.
  const sql = postgres(away.CORE_DB_URL, driverFor(envOf(Object.assign(away, { CORE_DB_CA: PEM }))));
  assert.equal(sql.options.ssl.rejectUnauthorized, true);
});

test("the database shows its certificate: the right one is let in, any other one is not", async (t) => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "core-tls-"));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const papers = makePapers(folder);
  if (!papers) return t.skip("there is no openssl on this computer");
  const shop = await live(barber());
  const [here, elsewhere] = [await openDoor(papers.here), await openDoor(papers.elsewhere)];
  t.after(() => Promise.all([here.close(), elsewhere.close()]));

  /* One request through the door, with everything a real one has. */
  const ask = async (door, host, ca) => {
    const env = envOf(settings(barber(), { CORE_DB_URL: "postgres://core_app@" + host + ":" + door.port + "/" + shop.rig.db.name, CORE_DB_CA: ca }));
    const sql = postgres(env.CORE_DB_URL, Object.assign(driverFor(env), ca ? {} : { ssl: "require" }));
    const log = [];
    try {
      const request = new Request("https://api.example/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "catalog.get", shop: "test-barber" }) });
      const answer = await handle(request, env, { sql, config: barber(), now: shop.rig.clock.now, log: (entry) => log.push(entry) });
      return { status: answer.status, text: await answer.text(), error: log.find((line) => line.level === "error") };
    } finally {
      await sql.end({ timeout: 1 });
    }
  };
  assert.equal((await ask(here, "localhost", papers.ca)).status, 200);
  assert.equal((await ask(here, "127.0.0.1", papers.ca)).status, 200);
  assert.equal((await ask(here, "localhost", papers.otherCa + papers.ca)).status, 200, "a file with two in it");
  // Somebody in between has a certificate too, only not one signed by this authority, or not for this name.
  for (const [door, ca] of [[here, papers.otherCa], [elsewhere, papers.ca], [elsewhere, papers.otherCa]]) {
    const refused = await ask(door, "localhost", ca);
    assert.deepEqual([refused.status, JSON.parse(refused.text).error.code], [500, "server"]);
    assert.match(refused.error.message, /certificate|altnames/i, "the log says what it is about");
  }
  // This is what is missed without it: encrypted, and nobody is asked who they are.
  assert.equal((await ask(elsewhere, "localhost", undefined)).status, 200);
});

test("without the certificate the first call says so in the log, once", async () => {
  const shop = await live(barber());
  const lines = async (more) => {
    const env = envOf(settings(barber(), more));
    const log = [];
    for (let i = 0; i < 3; i += 1) {
      const request = new Request("https://api.example/api", { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "198.51.100.7" }, body: JSON.stringify({ op: "queue.get", shop: "test-barber" }) });
      assert.equal((await handle(request, env, Object.assign({}, shop.deps, { log: (entry) => log.push(entry) }))).status, 200);
    }
    return log.filter((line) => line.op === "database");
  };
  const away = { CORE_DB_URL: "postgres://core_app.abcdefgh:pass-word@db.example:6543/postgres" };
  const said = await lines(away);
  assert.equal(said.length, 1);
  assert.match(said[0].message, /CORE_DB_CA/);
  assert.equal(/abcdefgh|pass-word|db\.example/.test(JSON.stringify(said)), false, "and nothing about the database");
  assert.equal((await lines(Object.assign({ CORE_DB_CA: PEM }, away))).length, 0);
  assert.equal((await lines({})).length, 0, "nothing to say about this computer");
});

/* ---------- the log ---------- */

test("the log: one line for each request, and nothing about anybody in any of them", async () => {
  const shop = await live(barber());
  const { rig } = shop;
  const person = { name: "Marguerite Sampleton", email: "marguerite.private@example.com", phone: "310 555 0142" };
  const made = await book(shop, { client: person, note: "Allergic to sandalwood", code: "FIVEOFF" });
  await rig.play(made.payment);
  await shop.ok("pay.settle", { paymentId: made.payment.id, token: made.payment.token });
  await shop.cron();
  const token = await shop.session("staff", rig.owner.staff.id);
  const [client] = await rig.rows("clients");
  await shop.ok("admin.client.note.add", { clientId: client.id, body: "Prefers the corner chair" }, { token });
  await shop.ok("manage.cancel", { token: made.token });
  await shop.api("no such operation Marguerite", { email: person.email });
  await shop.api("gift.check", { code: "ABCD-EFGH-JKLM-NPQR" });
  // Something breaks in the middle, with a person's words in the error.
  rig.stub.fail(1000, 500, { shouldRetry: false });
  await shop.api("book.start", Object.assign({}, made.args, { client: person, idem: rig.idem() }));
  rig.stub.fail(0);

  const requests = shop.log.filter((line) => line.route);
  for (const line of requests) assert.deepEqual(Object.keys(line), ["level", "id", "route", "op", "caller", "code", "ms"]);
  assert.deepEqual(requests.map((line) => line.op), ["slots.day", "book.start", "pay.settle", "sys.sweep", "admin.client.note.add", "manage.cancel", "unknown", "gift.check", "book.start"]);
  assert.ok(requests.some((line) => line.op === "admin.client.note.add" && line.caller === "owner"));
  assert.ok(requests.some((line) => line.op === "unknown" && line.code === "not_found"));

  const text = JSON.stringify(shop.log).toLowerCase();
  const secrets = [
    "marguerite", "sampleton", "private@", "example.com", "0142", "3105550142", "sandalwood", "corner chair", "abcd", "fiveoff", "198.51.100", "haircut",
    made.token, made.payment.token, made.payment.clientSecret, token, client.id, made.booking.ref, LINK_KEY, CRON_SECRET, "sk_test_stub", "whsec_stub", "re_stub", "select ", "insert "
  ];
  for (const secret of secrets) assert.equal(text.includes(String(secret).toLowerCase()), false, "the log has " + secret);
});

test("the log: what broke is said without the person in it", () => {
  const cases = [
    ["Invalid email address: ann@example.com", "Invalid email address: ..."],
    ["Unexpected token 'A', \"Ann Sample\" is not valid JSON", "Unexpected token ..., ... is not valid JSON"],
    ["call +1 (310) 555-0142 now", "call ... now"],
    ["fetch https://project.example/x?key=1 failed", "fetch ... failed"],
    ["token AbCdEfGhIjKlMnOpQrStUvWxYz012345", "token ..."],
    ["store: the database refused a statement (23514: payments, payments_money)", "store: the database refused a statement (23514: payments, payments_money)"]
  ];
  for (const [from, to] of cases) assert.equal(safeWords(from), to);
  assert.equal(safeWords("first line\nAnn Sample"), "first line");
  assert.equal(safeWords(null), "");
});

test("something breaks inside: the caller gets a number to mention and nothing else", async () => {
  const shop = await live(barber());
  const deps = Object.assign({}, shop.deps, {
    sql: Object.assign(() => {}, { begin: async () => { throw new Error("connection to 10.0.0.1 refused for Ann Sample <ann@example.com>"); } })
  });
  const server = await serve((request) => handle(request, shop.env, deps));
  const answer = await fetch(server.url + "/api", { method: "POST", headers: { "content-type": "application/json", origin: SITE }, body: JSON.stringify({ op: "queue.get", args: {}, shop: "test-barber" }) });
  assert.equal(answer.status, 500);
  assert.equal(answer.headers.get("access-control-allow-origin"), SITE, "the page may read that it went wrong");
  const id = answer.headers.get("x-request-id");
  assert.equal((await answer.text()).includes("ann@"), false);
  const line = shop.log.find((one) => one.level === "error");
  assert.equal(line.id, id);
  assert.equal(JSON.stringify(shop.log).includes("ann@example.com"), false);
  assert.match(line.at, /store-pg\.mjs:\d+/);
  assert.equal(line.code, null, "nothing is nothing, not the word undefined");
});

/* ---------- limits and the address ---------- */

test("limits count by the address the platform reports, never by one the caller writes", async () => {
  const shop = await live(barber());
  const ask = (headers) => shop.api("gift.check", { code: "ABCD-EFGH-JKLM-NPQR" }, { headers });
  for (let i = 0; i < 10; i += 1) assert.equal((await ask({ "x-forwarded-for": "10.0.0." + i })).body.error.code, "gift_invalid");
  const stopped = await ask({ "x-forwarded-for": "10.0.0.99", "x-real-ip": "10.0.0.98" });
  assert.deepEqual([stopped.status, stopped.body.error.code], [429, "rate_limited"]);
  assert.equal((await ask({ "cf-connecting-ip": "198.51.100.8" })).body.error.code, "gift_invalid", "somebody else is not kept out");
  const rows = JSON.stringify(await shop.rig.rows("rate"));
  assert.equal(rows.includes("198.51.100"), false, "the address is not written down");
});

test("without an address every visitor shares a limit, and the log says so once", async () => {
  const shop = await live(barber());
  for (let i = 0; i < 3; i += 1) await shop.api("queue.get", {}, { headers: { "cf-connecting-ip": null } });
  await shop.api("queue.get", {}, { headers: { "cf-connecting-ip": "not an address" } });
  assert.equal(shop.log.filter((line) => line.op === "address").length, 1);
});

/* ---------- the owner's changes ---------- */

test("a price the owner changes is the price of the next request", async () => {
  const shop = await live(barber());
  const token = await shop.session("staff", shop.rig.owner.staff.id);
  const price = async () => (await shop.ok("quote.get", { kind: "booking", lines: [{ id: "cut" }] })).totalCents;
  assert.equal(await price(), 4000);
  await shop.ok("admin.catalog.save", { set: { "services.cut.priceCents": 4400 } }, { token });
  assert.equal(await price(), 4400);
  assert.equal((await shop.ok("catalog.get")).shop.services.find((one) => one.id === "cut").priceCents, 4400);
});

test("no texting service: nothing promises a text, and messages go by email", async () => {
  const shop = barber();
  shop.texts = true;
  const site = await live(shop);
  assert.equal((await site.ok("catalog.get")).shop.texts, false);
  const connected = await live(Object.assign(barber(), { texts: true }), { env: { TWILIO_ACCOUNT_SID: "ACstub", TWILIO_AUTH_TOKEN: "stub", TWILIO_FROM: "+15550100100" } });
  assert.equal((await connected.ok("catalog.get")).shop.texts, true);
});

/* ---------- many at once ---------- */

test("20 people book the same time at the same moment: one gets it, and 19 are told the next times", async () => {
  const shop = await live(barber(), { max: 20 });
  const { rig } = shop;
  const start = rig.at("2027-01-06 11:00");
  const everyone = await Promise.all(Array.from({ length: 20 }, (_, i) => shop.api("book.start",
    { lines: [{ id: "cut" }], slot: { start, resourceId: "ana" }, client: rig.someone(), agreed: true, idem: rig.idem() },
    { headers: { "cf-connecting-ip": "10.2.0." + i } })));
  const won = everyone.filter((answer) => answer.body.ok);
  const lost = everyone.filter((answer) => !answer.body.ok);
  assert.equal(won.length, 1, JSON.stringify(everyone.map((answer) => answer.body.error && answer.body.error.code)));
  assert.deepEqual([...new Set(lost.map((answer) => answer.body.error.code))], ["slot_taken"]);
  assert.equal(lost[0].body.error.next.length, 3);
  await rig.play(won[0].body.payment);
  assert.equal((await shop.ok("pay.settle", { paymentId: won[0].body.payment.id, token: won[0].body.payment.token })).booking.status, "confirmed");
  assert.equal((await rig.rows("bookings", { status: "confirmed" })).length, 1);
  await rig.check();
});

test("the same request sent five times at once books once", async () => {
  const shop = await live(barber(), { max: 20 });
  const { rig } = shop;
  const args = { lines: [{ id: "cut" }], slot: { start: rig.at("2027-01-06 11:00"), resourceId: "ana" }, client: rig.someone(), agreed: true, idem: rig.idem() };
  const five = await Promise.all(Array.from({ length: 5 }, () => shop.ok("book.start", args)));
  assert.equal(new Set(five.map((one) => one.booking.ref)).size, 1);
  assert.equal((await rig.rows("bookings")).length, 1);
  assert.equal((await rig.rows("payments")).length, 1);
  await rig.check();
});
