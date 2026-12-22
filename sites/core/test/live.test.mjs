/* live.js against a small server that answers the way API.md section 11 says:
   good, refused, broken, slow, and not there at all.

   node --test sites/core/test/live.test.mjs */

import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";

import "../live.js";

const CoreLive = globalThis.CoreLive;

/* A server whose answer each test sets. It remembers what it was sent. */
async function startServer(answer) {
  const seen = [];
  const server = http.createServer((request, response) => {
    let body = "";
    request.on("data", (part) => { body += part; });
    request.on("end", () => {
      seen.push({ method: request.method, headers: request.headers, body });
      answer(response, seen.length);
    });
  });
  await new Promise((resolve) => { server.listen(0, "127.0.0.1", resolve); });
  return {
    seen,
    url: "http://127.0.0.1:" + server.address().port + "/api",
    close: () => new Promise((resolve) => { server.closeAllConnections(); server.close(resolve); })
  };
}

function shopAt(url) {
  return { id: "test-barber", live: { api: url } };
}

function json(status, value) {
  return (response) => {
    response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify(value));
  };
}

/* Runs one call against one answer. */
async function ask(t, answer, options, session) {
  const server = await startServer(answer);
  t.after(server.close);
  const live = CoreLive.make(shopAt(server.url), options);
  const result = await live.call("slots.day", { date: "2027-01-05" }, session);
  return { result, server };
}

function assertNoAnswer(result) {
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "server");
  assert.equal(result.error.noAnswer, true);
  assert.equal(result.error.field, null);
  assert.ok(result.error.message.length > 20 && !/[!\u2014]/.test(result.error.message), result.error.message);
}

test("sends one JSON POST with the op, the arguments, the shop and the session", async (t) => {
  const { result, server } = await ask(t, json(200, { ok: true, slots: [1, 2] }), {}, "tok_stub");
  assert.deepEqual(result, { ok: true, slots: [1, 2] });
  assert.equal(server.seen.length, 1);
  const request = server.seen[0];
  assert.equal(request.method, "POST");
  assert.equal(request.headers["content-type"], "application/json");
  assert.equal(request.headers.authorization, "Bearer tok_stub");
  assert.equal(request.headers.cookie, undefined);
  assert.equal(request.headers.referer, undefined);
  assert.deepEqual(JSON.parse(request.body), { op: "slots.day", args: { date: "2027-01-05" }, shop: "test-barber" });
});

test("without a session there is no authorization header, and missing arguments are an empty object", async (t) => {
  const server = await startServer(json(200, { ok: true }));
  t.after(server.close);
  const live = CoreLive.make(shopAt(server.url));
  await live.call("catalog.get");
  await live.call("catalog.get", null, null);
  server.seen.forEach((request) => {
    assert.equal(request.headers.authorization, undefined);
    assert.deepEqual(JSON.parse(request.body).args, {});
  });
});

test("the browser is told: no cookies, no cache, no referrer, no redirects", async () => {
  let given = null;
  const live = CoreLive.make(shopAt("https://api.example/api"), {
    fetch: async (url, request) => { given = { url, request }; return { status: 200, text: async () => "{\"ok\":true}" }; }
  });
  assert.deepEqual(await live.call("catalog.get", {}), { ok: true });
  assert.equal(given.url, "https://api.example/api");
  assert.equal(given.request.credentials, "omit");
  assert.equal(given.request.cache, "no-store");
  assert.equal(given.request.referrerPolicy, "no-referrer");
  assert.equal(given.request.redirect, "error");
});

test("a refusal comes back as the server gave it, whatever its status", async (t) => {
  const error = { code: "slot_taken", message: "That time was just taken.", field: null, next: [{ start: 1 }] };
  for (const status of [200, 400, 401, 409, 429]) {
    const { result } = await ask(t, json(status, { ok: false, error }));
    assert.deepEqual(result, { ok: false, error });
  }
});

test("a refusal without a sentence or a field gets both", async (t) => {
  const { result } = await ask(t, json(400, { ok: false, error: { code: "not_found" } }));
  assert.equal(result.error.code, "not_found");
  assert.equal(result.error.field, null);
  assert.ok(result.error.message);
  assert.equal(result.error.noAnswer, undefined);
});

test("a code word in the place of a sentence is not passed on", async (t) => {
  const one = await ask(t, json(409, { ok: false, error: { code: "sold_out", message: "sold_out" } }));
  assert.equal(one.result.error.code, "sold_out");
  assert.match(one.result.error.message, /^Something went wrong on our side/);
  const other = await ask(t, json(409, { ok: false, error: { code: "sold_out" } }), { sentence: (error) => "Words for " + error.code + "." });
  assert.equal(other.result.error.message, "Words for sold_out.", "whoever makes it may know better words");
});

test("the server's own 500 keeps its request number", async (t) => {
  const { result } = await ask(t, json(500, { ok: false, error: { code: "server", message: "Something went wrong on our side.", field: null, requestId: "rq_1" } }));
  assert.equal(result.error.code, "server");
  assert.equal(result.error.requestId, "rq_1");
});

test("a page instead of an answer, an empty body, a list, a bare word and an ok with a bad status are no answer", async (t) => {
  const answers = [
    (response) => { response.writeHead(502, { "content-type": "text/html" }); response.end("<h1>Bad gateway</h1>"); },
    (response) => { response.writeHead(200); response.end(""); },
    json(200, []), json(200, "ok"), json(200, null), json(200, {}), json(200, { ok: "true" }), json(200, { ok: false }), json(200, { ok: false, error: "no" }),
    json(500, { ok: true, booking: {} })
  ];
  for (const answer of answers) assertNoAnswer((await ask(t, answer)).result);
});

test("too slow: before the answer, and in the middle of it", async (t) => {
  assertNoAnswer((await ask(t, () => {}, { timeoutMs: 60 })).result);
  const half = (response) => { response.writeHead(200, { "content-type": "application/json" }); response.write("{\"ok\":tr"); };
  const { result } = await ask(t, half, { timeoutMs: 60 });
  assertNoAnswer(result);
  assert.match(result.error.message, /too long/);
});

test("offline, a connection that is cut, and a redirect are no answer", async (t) => {
  const server = await startServer(json(200, { ok: true }));
  await server.close();
  assertNoAnswer(await CoreLive.make(shopAt(server.url)).call("catalog.get", {}));
  assertNoAnswer((await ask(t, (response) => { response.destroy(); })).result);
  const moved = await ask(t, (response) => { response.writeHead(302, { location: "/elsewhere" }); response.end(); }, {}, "tok_stub");
  assertNoAnswer(moved.result);
  assert.equal(moved.server.seen.length, 1, "the token did not follow the redirect");
});

test("it is sent once: a second try is for the caller to decide", async (t) => {
  const { server } = await ask(t, json(500, { ok: false, error: { code: "server", message: "No.", field: null } }));
  assert.equal(server.seen.length, 1);
});

test("arguments that can not be sent are an answer too, not a throw", async () => {
  const round = {};
  round.self = round;
  assertNoAnswer(await CoreLive.make(shopAt("https://api.example/api"), { fetch: async () => { throw new Error("not reached"); } }).call("book.start", round));
});

test("nothing is written to the console", async (t) => {
  const written = [];
  for (const name of ["log", "info", "warn", "error", "debug"]) t.mock.method(console, name, (...words) => { written.push(words); });
  await ask(t, json(500, { ok: false, error: { code: "server", message: "No." } }), {}, "tok_stub");
  await ask(t, (response) => { response.end("<html>"); });
  await CoreLive.make(shopAt("http://127.0.0.1:1/api")).call("book.start", { client: { email: "pat@example.com" } }, "tok_stub");
  assert.deepEqual(written, []);
});

test("a shop without a live address is refused at once", () => {
  assert.throws(() => CoreLive.make({ id: "x", live: null }), /live\.api/);
  assert.throws(() => CoreLive.make(null), /live\.api/);
});
