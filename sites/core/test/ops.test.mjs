/* ops.js: the registry, the order of checks, arguments, limits, links and codes, sessions, the client book,
   messages and views (API.md section 9, and section 6 "Links and codes").

   Runs on the device store with a fixed clock. The payment and mail sides are not needed here.

     node --test sites/core/test/ops.test.mjs */

import test from "node:test";
import { strict as assert } from "node:assert";
import { performance } from "node:perf_hooks";
import "../tables.js";
import "../engine.js";
import "../store-local.js";
import "../ops.js";
import * as Rig from "./harness.mjs";
import { quick } from "./pace.mjs";
import * as Shops from "./shops.mjs";

// The messages are read as the real operations send them, so those have to be there before the stand-ins below.
const missingFiles = await Rig.load();

const Ops = globalThis.CoreOps;
const Tables = globalThis.CoreTables;
const Engine = globalThis.CoreEngine;

const T0 = Date.UTC(2027, 0, 5, 18, 0); // Tuesday January 5, 2027, 10 AM in Los Angeles
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const LINK_KEY = "a-test-link-key-that-is-long-enough-1234";
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/* ---------- helpers ---------- */

function shopFile(patch) {
  return Object.assign({
    id: "test-shop", name: "Test Shop", trade: "barber", demo: true, tz: "America/Los_Angeles", currency: "USD", locale: "en-US",
    hours: { 1: ["10:00", "19:00"], 2: ["10:00", "19:00"], 3: ["10:00", "19:00"], 4: ["10:00", "19:00"], 5: ["10:00", "19:00"] },
    links: { manage: "account.html", account: "account.html", order: "order.html", gift: "gift.html", pass: "pass.html", pay: "pay.html" },
    resources: [{ id: "ana", kind: "staff", name: "Ana" }],
    services: [
      { id: "skin-fade", name: "Skin fade", minutes: 45, priceCents: 4500, forms: ["intake"] },
      { id: "beard-trim", name: "Beard trim", minutes: 20, priceCents: 2000 }
    ],
    forms: [{ id: "intake", name: "Health form", version: 1, sign: true, fields: [{ id: "allergies", label: "Any allergies?", type: "long" }] }],
    items: [
      { id: "concha", name: "Concha", group: "Bakery", priceCents: 250, stock: 10, bakes: ["07:00", "14:00"] },
      { id: "torta", name: "Torta", group: "Food", priceCents: 900, pool: "rolls", bakes: ["11:30"] },
      { id: "pomade", name: "Pomade", group: "Shelf", priceCents: 1800, stock: 3 }
    ],
    pools: [{ id: "rolls", name: "rolls", stock: 20 }],
    passes: { selfRefund: true, prefix: "SKY" },
    alerts: { email: "owner@example.com", on: ["booking"] }
  }, patch);
}

function makeClock(start) {
  let at = start === undefined ? T0 : start;
  return { now: () => at, advance(ms) { at += ms; return at; }, set(ms) { at = ms; } };
}

/* A fresh, empty store and a way to make contexts over it. */
function world(options) {
  const settings = options || {};
  const clock = makeClock();
  const config = Engine.normalize(shopFile(settings.shop));
  const store = settings.store || globalThis.CoreStoreLocal.open(config.id, { memory: true, now: clock.now });
  const logs = [];
  const ctx = (auth, patch) => Ops.context(Object.assign({
    config, store, now: clock.now, auth, ip: "203.0.113.7", demo: false, siteUrl: "https://shop.example/", linkKey: LINK_KEY, log: (line) => logs.push(line)
  }, patch));
  return { clock, config, store, logs, ctx };
}

const OWNER = { kind: "staff", staff: { id: "st_owner", role: "owner", active: true }, session: { id: "ss_owner" } };
const STAFF = { kind: "staff", staff: { id: "st_staff", role: "staff", active: true }, session: { id: "ss_staff" } };
const CLIENT = { kind: "client", client: { id: "cl_client" }, session: { id: "ss_client" } };
const SYSTEM = { kind: "system" };
const PUBLIC = { kind: "public" };

let made = 0;
/* Registers one operation under a name of its own and gives the name back. */
function op(definition) {
  made += 1;
  const name = "test.op" + made;
  Ops.register({ [name]: Object.assign({ who: "public", args: {}, run: async () => ({ done: true }) }, definition) });
  return name;
}

async function stopped(fn, code) {
  let seen = null;
  try {
    await fn();
  } catch (err) {
    seen = err;
  }
  assert.ok(seen, "should have stopped with " + code);
  assert.equal(seen.code, code);
  assert.equal(seen.coreStop.code, code);
  return seen.coreStop;
}

const good = (spec, value) => {
  const result = Ops.valid(spec, value);
  assert.equal(result.ok, true, JSON.stringify(spec) + " should take " + JSON.stringify(value) + ": " + result.message);
  return result.value;
};
const refused = (spec, value, field) => {
  const result = Ops.valid(spec, value);
  assert.equal(result.ok, false, JSON.stringify(spec) + " should refuse " + JSON.stringify(value));
  if (field !== undefined) assert.equal(result.field, field);
  assert.equal(typeof result.message, "string");
  assert.ok(result.message.length > 5);
  plainWords(result.message);
  return result;
};

/* API.md section 14. */
function plainWords(text) {
  assert.ok(!/[!\u2013\u2014]/.test(text), "no exclamation marks and no long dashes: " + text);
}

/* ---------- registering ---------- */

test("register refuses what would leave a hole", () => {
  const run = async () => ({});
  const bad = (definition, words) => assert.throws(() => Ops.register({ "test.bad": definition }), words);
  bad({ args: {}, run }, /no who/);
  bad({ who: "public", run }, /no args/);
  bad({ who: "public", args: {} }, /no run/);
  bad({ who: "everyone", args: {}, run }, /unknown who/);
  bad({ who: "public", limit: "sometimes", args: {}, run }, /unknown limit/);
  bad({ who: "public", limit: "constructor", args: {}, run }, /unknown limit/);
  bad({ who: "public", args: { a: "txet:5" }, run }, /no argument type/);
  bad({ who: "public", args: { a: "text" }, run }, /no argument type/);
  bad({ who: "public", args: { a: "int:5:1" }, run }, /no argument type/);
  bad({ who: "public", args: { client: { card: "id" } }, run }, /can not be called card/);
  bad({ who: "public", args: {}, run, write: true }, /unknown: write/);
  bad({ who: "public", args: {}, run, writes: "yes" }, /writes/);
  bad({ who: "staff", args: {}, run, station: "yes" }, /station/);
  // A station is never an owner and never a customer, so the word there can only be a mistake.
  for (const who of ["owner", "public", "client", "system"]) bad({ who, args: {}, run, station: true }, /station/);
  bad(null, /not an operation/);
  assert.ok(!Ops.list().some((entry) => entry.name === "test.bad"));
});

test("register refuses a name used twice, and keeps nothing of a map with a mistake in it", () => {
  const run = async () => ({});
  Ops.register({ "test.once": { who: "public", args: {}, run } });
  assert.throws(() => Ops.register({ "test.once": { who: "public", args: {}, run } }), /registered twice/);
  assert.throws(() => Ops.register({ "test.first": { who: "public", args: {}, run }, "test.second": { who: "public", run } }), /no args/);
  assert.ok(!Ops.list().some((entry) => entry.name === "test.first"));
});

test("list says who, limit, args, writes and station, and fills in the limit that was left out", () => {
  const run = async () => ({});
  Ops.register({
    "test.list.a": { who: "public", args: { a: "id" }, run }, "test.list.b": { who: "owner", args: {}, writes: true, run },
    "test.list.c": { who: "system", args: {}, run }, "test.list.d": { who: "public", limit: "start", args: {}, run },
    "test.list.e": { who: "staff", station: true, args: {}, run }
  });
  const by = Object.fromEntries(Ops.list().map((entry) => [entry.name, entry]));
  assert.deepEqual(by["test.list.a"], { name: "test.list.a", who: "public", limit: "read", args: { a: "id" }, writes: false, station: false });
  assert.equal(by["test.list.e"].station, true);
  assert.equal(by["test.list.b"].limit, "staff");
  assert.equal(by["test.list.b"].writes, true);
  assert.equal(by["test.list.c"].limit, null);
  assert.equal(by["test.list.d"].limit, "start");
});

/* ---------- who ---------- */

test("every who against every kind of caller", async () => {
  const w = world();
  const callers = { PUBLIC, CLIENT, STAFF, OWNER, SYSTEM };
  const expected = {
    public: { PUBLIC: "ok", CLIENT: "ok", STAFF: "ok", OWNER: "ok", SYSTEM: "ok" },
    client: { PUBLIC: "sign_in", CLIENT: "ok", STAFF: "sign_in", OWNER: "sign_in", SYSTEM: "sign_in" },
    staff: { PUBLIC: "sign_in", CLIENT: "sign_in", STAFF: "ok", OWNER: "ok", SYSTEM: "sign_in" },
    owner: { PUBLIC: "sign_in", CLIENT: "sign_in", STAFF: "not_allowed", OWNER: "ok", SYSTEM: "sign_in" },
    system: { PUBLIC: "not_allowed", CLIENT: "not_allowed", STAFF: "not_allowed", OWNER: "not_allowed", SYSTEM: "ok" }
  };
  for (const who of Object.keys(expected)) {
    const name = op({ who });
    for (const caller of Object.keys(callers)) {
      const result = await Ops.call(w.ctx(callers[caller]), name, {});
      assert.equal(result.ok ? "ok" : result.error.code, expected[who][caller], who + " called by " + caller);
    }
  }
});

test("a caller that only looks like staff or a client is nobody", async () => {
  const w = world();
  const staffOp = op({ who: "staff" });
  const ownerOp = op({ who: "owner" });
  const clientOp = op({ who: "client" });
  const code = async (auth, name) => (await Ops.call(w.ctx(auth), name, {})).error.code;
  assert.equal(await code({ kind: "staff", staff: { id: "st_x", role: "owner", active: false } }, staffOp), "sign_in");
  assert.equal(await code({ kind: "staff", staff: { id: "st_x", role: "owner" } }, ownerOp), "sign_in");
  assert.equal(await code({ kind: "staff", staff: null }, staffOp), "sign_in");
  assert.equal(await code({ kind: "client", staff: OWNER.staff, client: CLIENT.client }, ownerOp), "sign_in");
  assert.equal(await code({ kind: "client", client: null }, clientOp), "sign_in");
  assert.equal(await code(undefined, staffOp), "sign_in");
});

test("ctx.demo: only true counts, and the shop file can not switch it on", async () => {
  const w = world({ shop: { demo: true, demoPin: "2468" } });
  const flagged = op({ demo: true });
  for (const demo of [false, undefined, null, "true", 1]) {
    const ctx = w.ctx(OWNER, { demo });
    assert.equal(ctx.demo, false);
    assert.equal((await Ops.call(ctx, "staff.pin", { pin: "2468" })).error.code, "not_allowed");
    assert.equal((await Ops.call(ctx, "admin.demo.reset", {})).error.code, "not_allowed");
    assert.equal((await Ops.call(ctx, flagged, {})).error.code, "not_allowed");
  }
  const demo = w.ctx(OWNER, { demo: true });
  for (const [name, args] of [["staff.pin", { pin: "2468" }], ["admin.demo.reset", {}]]) {
    const answer = await Ops.call(demo, name, args);
    assert.ok(answer.ok || answer.error.code !== "not_allowed", name + ": " + JSON.stringify(answer));
  }
  assert.equal((await Ops.call(demo, flagged, {})).ok, true);
});

const STATION = { kind: "staff", staff: { id: "st_tablet", role: "station", active: true }, session: { id: "ss_tablet" } };

test("a station gets into operations marked station: true and into nothing else", async () => {
  const w = world();
  const counter = op({ who: "staff", station: true, run: async (ctx) => ({ as: ctx.auth.staff.id }) });
  assert.equal((await Ops.call(w.ctx(STATION), counter, {})).as, "st_tablet");
  assert.equal((await Ops.call(w.ctx(STAFF), counter, {})).ok, true, "people can still use it");
  assert.equal((await Ops.call(w.ctx(OWNER), counter, {})).ok, true);
  for (const definition of [{ who: "staff" }, { who: "staff", station: false }, { who: "owner" }]) {
    let ran = false;
    const answer = await Ops.call(w.ctx(STATION), op(Object.assign({ run: async () => { ran = true; } }, definition)), {});
    assert.equal(answer.error.code, "not_allowed");
    plainWords(answer.error.message);
    assert.equal(ran, false);
  }
  assert.equal((await Ops.call(w.ctx(STATION), op({ who: "client" }), {})).error.code, "sign_in");
  assert.equal((await Ops.call(w.ctx(STATION), op({ who: "system" }), {})).error.code, "not_allowed");
  const off = Object.assign({}, STATION, { staff: Object.assign({}, STATION.staff, { active: false }) });
  assert.equal((await Ops.call(w.ctx(off), counter, {})).error.code, "sign_in");
});

test("a station that asks a public operation is a visitor there: none of what staff may do on the site", async () => {
  const w = world();
  const name = op({ writes: true, run: async (ctx) => ({ kind: ctx.auth.kind, staff: ctx.auth.staff || null }) });
  assert.deepEqual(await Ops.call(w.ctx(STATION), name, {}), { ok: true, kind: "public", staff: null });
  assert.equal((await Ops.call(w.ctx(STAFF), name, {})).kind, "staff");
  const rows = await w.store.find("audit", {}, { order: "created_at" });
  assert.deepEqual(rows.map((row) => row.staff_id).sort(), ["st_staff", "st_tablet"], "the audit still names the device");
});

test("a role nobody knows opens nothing", async () => {
  const w = world();
  for (const role of [null, undefined, "", "Owner", "admin", "constructor"]) {
    const auth = { kind: "staff", staff: { id: "st_x", role, active: true }, session: { id: "ss_x" } };
    for (const definition of [{ who: "staff" }, { who: "staff", station: true }, { who: "owner" }]) {
      assert.equal((await Ops.call(w.ctx(auth), op(definition), {})).error.code, "not_allowed", String(role));
    }
  }
});

/* ---------- the order of the checks, and what comes back ---------- */

test("call checks in order: exists, allowed, limits, arguments, run", async () => {
  const w = world();
  let ran = 0;
  const name = op({ who: "client", limit: "start", args: { idem: "uuid" }, run: async () => { ran += 1; return {}; } });
  const code = async (auth, args) => { const r = await Ops.call(w.ctx(auth), name, args); return r.ok ? "ok" : r.error.code; };

  assert.equal((await Ops.call(w.ctx(CLIENT), "no.such", {})).error.code, "not_found");
  for (const odd of ["constructor", "__proto__", undefined, null, {}, 5]) assert.equal((await Ops.call(w.ctx(CLIENT), odd, {})).error.code, "not_found");

  assert.equal(await code(PUBLIC, { nonsense: true }), "sign_in"); // refused before the arguments are looked at
  assert.deepEqual(await w.store.find("rate"), [], "a caller who is not allowed is not counted");
  for (let i = 0; i < 20; i++) assert.equal(await code(CLIENT, { nonsense: true }), "bad_request"); // counted, although the arguments are wrong
  assert.equal(await code(CLIENT, { idem: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" }), "rate_limited");
  assert.equal(ran, 0);
  w.clock.advance(10 * MINUTE);
  assert.equal(await code(CLIENT, { idem: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" }), "ok");
  assert.equal(ran, 1);
});

test("run gets the cleaned arguments, and its fields come back with ok", async () => {
  const w = world();
  let seen = null;
  const name = op({ args: { client: "person", note: "text:50?" }, run: async (ctx, args) => { seen = args; return { total: 5 }; } });
  assert.deepEqual(await Ops.call(w.ctx(), name, { client: { name: "  Ana  ", email: " ana@example.com " } }), { ok: true, total: 5 });
  assert.deepEqual(seen, { client: { name: "Ana", email: "ana@example.com" } });
  const nothing = op({ run: async () => undefined });
  assert.deepEqual(await Ops.call(w.ctx(), nothing), { ok: true });
  assert.deepEqual(await Ops.call(w.ctx(), nothing, null), { ok: true });
  assert.equal((await Ops.call(w.ctx(), nothing, [])).error.code, "bad_request");
  assert.equal((await Ops.call(w.ctx(), nothing, "text")).error.code, "bad_request");
});

test("an expected failure from inside a transaction comes back as an answer, and the transaction is undone", async () => {
  const w = world();
  const name = op({
    writes: true,
    run: (ctx) => ctx.store.tx(async (tx) => {
      await tx.insert("clients", { name: "Should not stay" });
      Ops.stop("slot_taken", "That time was just taken. Here are the next three.", "slot", { next: [1, 2, 3] });
    })
  });
  const result = await Ops.call(w.ctx(), name, {});
  assert.deepEqual(result, { ok: false, error: { code: "slot_taken", message: "That time was just taken. Here are the next three.", field: "slot", next: [1, 2, 3] } });
  assert.deepEqual(await w.store.find("clients"), []);
});

test("what the store refuses as a matter of course gets a plain sentence, without the store's words", async () => {
  const w = world();
  const taken = op({
    run: async (ctx) => {
      const row = { resource_id: "ana", start_at: T0, end_at: T0 + HOUR };
      await ctx.store.reserve([row]);
      await ctx.store.reserve([row]);
    }
  });
  assert.equal((await Ops.call(w.ctx(), taken, {})).error.code, "slot_taken");
  await w.store.insert("stock", { id: "concha", left: 3 });
  await w.store.insert("stock", { id: "torta", left: 40 });
  const soldOut = op({ run: (ctx) => ctx.store.takeStock([{ id: "concha", qty: 4 }, { id: "torta", qty: 41 }]) });
  const result = await Ops.call(w.ctx(), soldOut, {});
  assert.equal(result.error.code, "sold_out");
  assert.deepEqual(result.error.items, [{ id: "concha", left: 3 }, { id: "torta", left: null }]);
  const clash = op({
    run: async (ctx) => {
      await ctx.store.insert("clients", { email_lc: "a@example.com" });
      await ctx.store.insert("clients", { email_lc: "a@example.com" });
    }
  });
  const conflict = await Ops.call(w.ctx(), clash, {});
  assert.equal(conflict.error.code, "conflict");
  assert.ok(!JSON.stringify(conflict).includes("email_lc"));
});

test("anything unexpected is code server with a request id, and the details go to the log only", async () => {
  const w = world();
  const secret = "password for ana@example.com is hunter2 at 10.0.0.5";
  const throwers = [
    async () => { throw new Error(secret); },
    async () => { throw secret; },
    async () => { throw null; },
    async () => { throw undefined; },
    async () => { const err = new Error(secret); err.code = "gateway"; throw err; },
    async () => { const err = new Error(secret); err.code = "23505"; err.detail = secret; throw err; },
    async () => Ops.stop("no_such_code", secret),
    async () => ({ ok: false, error: { code: "made_up", message: secret } }),
    async () => ({ ok: false }),
    (ctx) => ctx.store.find("no_such_table")
  ];
  for (const run of throwers) {
    w.logs.length = 0;
    const result = await Ops.call(w.ctx(), op({ run }), {});
    assert.deepEqual(Object.keys(result.error).sort(), ["code", "field", "message", "requestId"]);
    assert.equal(result.error.code, "server");
    assert.match(result.error.requestId, /^rq_[a-z2-7]{20}$/);
    assert.ok(!JSON.stringify(result).includes("hunter2"));
    assert.equal(w.logs.length, 1);
    assert.equal(w.logs[0].requestId, result.error.requestId);
  }
  w.logs.length = 0;
  await Ops.call(w.ctx(), op({ run: throwers[0] }), {});
  assert.equal(w.logs[0].message, secret);

  const brokenLog = w.ctx(PUBLIC, { log: () => { throw new Error("disk full"); }, requestId: "rq_from_http" });
  assert.equal((await Ops.call(brokenLog, op({ run: throwers[0] }), {})).error.requestId, "rq_from_http");
});

test("two copies of one request side by side: the slower one gives the faster one's answer", async () => {
  const w = world();
  let runs = 0;
  let looks = 0;
  let bothLooked = null;
  const looked = new Promise((resolve) => { bothLooked = resolve; });
  const name = op({
    args: { idem: "uuid" }, writes: true,
    run: async (ctx, args) => {
      runs += 1;
      const seen = await Ops.idem(ctx, ctx.store, "waits", args.idem, args);
      if (seen.row) return { wait: seen.row.id };
      looks += 1;
      if (looks === 2) bothLooked();
      await looked; // so that neither finds the other's row at first
      const row = await ctx.store.insert("waits", { idem: seen.hash, idem_args: seen.argsHash });
      return { wait: row.id };
    }
  });
  const args = { idem: "3f2504e0-4f89-41d3-9a0c-0305e82c3301" };
  const answers = await Promise.all([Ops.call(w.ctx(), name, args), Ops.call(w.ctx(), name, args)]);
  assert.equal(answers[0].ok, true, JSON.stringify(answers[0]));
  assert.deepEqual(answers[0], answers[1]);
  assert.equal(runs, 3);
  assert.equal((await w.store.find("waits")).length, 1);

  // A clash that does not go away is not tried for ever.
  let tries = 0;
  const stuck = op({ run: async () => { tries += 1; throw Object.assign(new Error("x"), { code: "conflict", field: "idem" }); } });
  assert.equal((await Ops.call(w.ctx(), stuck, {})).error.code, "conflict");
  assert.equal(tries, 2);
});

test("every sentence that goes with a code is plain", async () => {
  const codes = ["bad_request", "not_found", "mixed_lines", "closed", "too_soon", "too_far", "out_of_area", "slot_taken", "sold_out", "min_order",
    "max_order", "paused", "code_invalid", "gift_invalid", "gift_empty", "no_credit", "payment_failed", "needs_action", "expired", "not_allowed",
    "sign_in", "rate_limited", "conflict", "not_ready", "server"];
  for (const code of codes) {
    const result = Ops.fail(code);
    assert.equal(result.error.code, code);
    plainWords(result.error.message);
    assert.match(result.error.message, /\.$/);
  }
  assert.throws(() => Ops.fail("oops"), /no error code/);
  assert.throws(() => Ops.fail("toString"), /no error code/);
  assert.deepEqual(Ops.ok({ a: 1 }), { ok: true, a: 1 });
  assert.deepEqual(Ops.fail("closed", "Shut.", "slot"), { ok: false, error: { code: "closed", message: "Shut.", field: "slot" } });
});

/* ---------- audit ---------- */

test("staff operations that write leave an audit row: who, what, which row, and only the names of the arguments", async () => {
  const w = world();
  const name = op({ who: "staff", writes: true, args: { id: "id", note: "text:100", fee: "enum:policy|none?" } });
  await Ops.call(w.ctx(STAFF), name, { id: "bk_one", note: "Ana's private note" });
  const rows = await w.store.find("audit");
  assert.equal(rows.length, 1);
  assert.equal(rows[0].actor, "staff");
  assert.equal(rows[0].staff_id, "st_staff");
  assert.equal(rows[0].action, name);
  assert.equal(rows[0].target, "bk_one");
  assert.deepEqual(rows[0].detail, { args: ["id", "note"] });
  assert.ok(!JSON.stringify(rows).includes("private"));
});

test("no audit row for a read, for a customer, or for a call that was never run", async () => {
  const w = world();
  await Ops.call(w.ctx(STAFF), op({ who: "staff" }), {});
  await Ops.call(w.ctx(CLIENT), op({ writes: true }), {});
  await Ops.call(w.ctx(PUBLIC), op({ writes: true }), {});
  await Ops.call(w.ctx(SYSTEM), op({ writes: true, who: "system" }), {});
  await Ops.call(w.ctx(STAFF), op({ who: "owner", writes: true }), {});
  await Ops.call(w.ctx(STAFF), op({ who: "staff", writes: true, args: { id: "id" } }), {});
  assert.deepEqual(await w.store.find("audit"), []);
});

test("a write that was refused or broke half way is in the audit too, and says so", async () => {
  const w = world();
  await Ops.call(w.ctx(OWNER), op({ who: "owner", writes: true, args: { bookingId: "id" }, run: async () => Ops.stop("payment_failed") }), { bookingId: "bk_a" });
  await Ops.call(w.ctx(OWNER), op({ who: "owner", writes: true, run: async () => { throw new Error("boom"); } }), {});
  const rows = await w.store.find("audit");
  assert.deepEqual(rows.map((row) => row.detail.failed).sort(), ["payment_failed", "server"]);
  assert.ok(rows.some((row) => row.target === "bk_a"));
});

test("a change that went through is not reported as failed because its audit row could not be written", async () => {
  const w = world();
  const store = Object.assign({}, w.store, { insert: async (table, row) => { if (table === "audit") throw new Error("audit is down"); return w.store.insert(table, row); } });
  const result = await Ops.call(w.ctx(STAFF, { store }), op({ who: "staff", writes: true }), {});
  assert.equal(result.ok, true);
  assert.equal(w.logs.length, 1);
});

test("CoreOps.audit writes who, what and the detail it is given", async () => {
  const w = world();
  await Ops.audit(w.ctx(OWNER), w.store, "catalog.price", "skin-fade", { from: 4500, to: 4800 });
  await Ops.audit(w.ctx(SYSTEM), w.store, "sweep");
  await Ops.audit(w.ctx(CLIENT), w.store, "email.changed", "cl_client");
  const rows = await w.store.find("audit");
  assert.deepEqual(rows.map((row) => row.actor).sort(), ["client", "staff", "system"]);
  assert.deepEqual(rows.find((row) => row.actor === "staff").detail, { from: 4500, to: 4800 });
  assert.equal(rows.find((row) => row.actor === "client").staff_id, null);
});

/* ---------- arguments ---------- */

test("valid: each simple type takes the good and refuses the bad", () => {
  const cases = {
    id: { good: ["bk_abcdefghijklmnopqrst", "skin-fade", "session:sauna", "day:tacos", "7up"], bad: ["", " ", "Skin", "-a", "a b", "a".repeat(81), "../x", "constructor", "__proto__", 5, {}, []] },
    uuid: { good: ["3f2504e0-4f89-41d3-9a0c-0305e82c3301"], bad: ["3f2504e04f8941d39a0c0305e82c3301", "x", 1] },
    token: { good: ["A".repeat(43), "ab_-".repeat(6)], bad: ["short", "A".repeat(201), "A".repeat(42) + "=", "A".repeat(40) + "' or", 5] },
    code: { good: ["FIRST10", "sky-abcd-efgh-jkmn-pqrs", "ABCD EFGH JKMN PQRS", "482913", "A"], bad: ["", "a".repeat(41), "A;DROP", "a\nb", "<b>", 482913] },
    name: { good: ["Ana", "Ana D\u00edaz", "O'Neil-Smith Jr.", "J.R. St. James", "\u674e\u5c0f\u9f99", "D.O. Box"], bad: ["", "  ", "a".repeat(81), "A\nB", "A\u0000", "<Ana>", "Ana >", "https://x", "Win at evil.com", "evil.com/x", "www.x", "evil\u3002com", "a\u202eb", "see bit.ly/abc", 5] },
    email: { good: ["ana@example.com", "a.b+c@mail.example.co.uk", "o'neil@example.com"], bad: ["ana", "ana@", "@example.com", "a@b", "a@b..com", "a..b@example.com", ".a@example.com", "a.@example.com", "a@example.com, b@example.com", "Ana <a@example.com>", "a@example.com\nBcc: b@example.com", "a b@example.com", "a@-example.com", "a@example.123", "a".repeat(65) + "@example.com", "a@" + "b".repeat(250) + ".com", 5] },
    phone: { good: ["714 555 0100", "(714) 555-0100", "+1.714.555.0100", "+55 11 91234 5678"], bad: ["", "12345", "714 555 0100 x5", "7".repeat(21), "phone", "4242 4242 4242 424", 7145550100] },
    postal: { good: ["90501", "90501-1234", "SW1A 1AA"], bad: ["", "9050190501-1", "90501;", 90501] },
    date: { good: ["2027-01-05", "2028-02-29"], bad: ["2027-02-29", "2027-13-01", "2027-1-5", "01/05/2027", "2027-01-05T00:00", "0000-01-01", "", 20270105] },
    ms: { good: [0, T0], bad: [-1, 1.5, NaN, Infinity, "1", Number.MAX_SAFE_INTEGER, new Date()] },
    bool: { good: [true, false], bad: ["true", 1, 0, "", "on"] },
    "int:1:50": { good: [1, 50], bad: [0, 51, 1.5, "5", NaN, Infinity, 2 ** 60, true] },
    "cents:0:5000000": { good: [0, 5000000], bad: [-1, 5000001, 10.5, "10", 1e21] },
    "cents:-20000:20000": { good: [-20000, 0], bad: [-20001] },
    "enum:a|b|c": { good: ["a", "c"], bad: ["d", "a|b", "", 1, "A"] },
    "text:5": { good: ["hello", "a\nb", " hello "], bad: ["hello!", "", "   ", 5, {}] }
  };
  for (const spec of Object.keys(cases)) {
    for (const value of cases[spec].good) good(spec, value);
    for (const value of cases[spec].bad) refused(spec, value);
    refused(spec, undefined);
    refused(spec, null);
    assert.equal(good(spec + "?", undefined), undefined);
    assert.equal(good(spec + "?", null), null);
  }
});

test("valid: cleaning", () => {
  assert.equal(good("uuid", "3F2504E0-4F89-41D3-9A0C-0305E82C3301"), "3f2504e0-4f89-41d3-9a0c-0305e82c3301");
  assert.equal(good("text:50", " one\r\ntwo\u0000\u0007\tthree\u202e "), "one\ntwo three");
  assert.equal(good("text:50", "broken \ud83d pair, whole \ud83d\ude00 pair"), "broken  pair, whole \ud83d\ude00 pair");
  assert.equal(good("code", " abcd\u2013efgh "), "abcd-efgh");
  assert.equal(good("text:50?", ""), "", "an empty note stays an empty note");
  assert.equal(good("email?", ""), null, "an empty field of a form is nothing");
  assert.equal(good("id?", "  "), null);
  assert.ok(Object.is(good("int:-5:5", -0), 0));
});

test("valid: one address has one spelling, so a look-alike letter is not somebody else's email", () => {
  // The Kelvin sign turns into a plain k in small letters: typed like this, the address would find Mike's record
  // while the sign-in link went to a mailbox of the person who typed it.
  assert.equal(good("email", "mi\u212ae@example.com"), "miKe@example.com");
  assert.equal(good("email", "\uff41na@example.com"), "ana@example.com");
  assert.equal(good("email", "ana@exam\u017fite.com"), "ana@examsite.com");
  for (const odd of ["ana\uff20example.com\u0000", "a\u200bna@example.com", "ana@example.com\ud800", "ana\u2024\u2024x@example.com"]) refused("email", odd);
});

test("valid: letters that can not be seen hide nothing", () => {
  for (const empty of ["\u200b", "\u200b\u200d", "\u00ad", "\ufe0f", "...", "- -"]) refused("name", empty);
  refused("name", "evil\u200b.com");
  refused("name", "Ana 4242\u200b4242\u200b4242\u200b4242");
  for (const spec of ["text:200", "json:400"]) {
    refused(spec, "4242\u200b4242\u200b4242\u200b4242");
    refused(spec, "4242\u20604242\u20604242\u20604242");
  }
  assert.equal(good("text:50", "family \ud83d\udc68\u200d\ud83d\udc67 here"), "family \ud83d\udc68\u200d\ud83d\udc67 here", "joined emoji stay whole");
  good("name", "\u0646\u06cc\u200c\u0644\u0648\u0641\u0631"); // Persian needs the invisible joiner
});

test("valid: nothing the database can not keep gets through any type", () => {
  const nasty = ["a\u0000b", "\u0000", "a\ud83d", "\ude00a", "\ud83d\ud83d\ude00", "x\udfff\ud800y", "a\u202eb", "\ufffe", "4\u0000242"];
  const specs = ["id", "uuid", "token", "code", "name", "email", "phone", "postal", "lang", "date", "text:50", "json:500", "enum:a|b", "choices", "person", "address", "vehicle", "lines", "slot", "file"];
  const wraps = [
    (text) => text, (text) => [text], (text) => ({ [text]: "a" }), (text) => ({ a: text }), (text) => ({ name: text }), (text) => ({ name: "Ana", email: text + "@example.com" }),
    (text) => ({ line1: text }), (text) => ({ make: text }), (text) => [{ id: "a", note: text }], (text) => [{ id: "a", variants: { size: text } }], (text) => ({ deep: [{ deeper: text }] })
  ];
  const broken = (value) => {
    if (typeof value === "string") return /\u0000|\p{Surrogate}/u.test(value);
    return value !== null && typeof value === "object" && Object.keys(value).some((key) => broken(key) || broken(value[key]));
  };
  let taken = 0;
  for (const spec of specs) for (const wrap of wraps) for (const text of nasty) {
    const result = Ops.valid(spec, wrap(text));
    if (!result.ok) continue;
    taken += 1;
    assert.ok(!broken(result.value), spec + " let through " + JSON.stringify(wrap(text)));
  }
  assert.ok(taken > 50, "some of it was cleaned and taken");
});

test("valid: whatever shape it has, an answer comes at once", async () => {
  const nest = (levels, wrap) => { let value = "x"; for (let i = 0; i < levels; i++) value = wrap(value); return value; };
  const cases = [
    ["lines", Array.from({ length: 10000 }, () => ({ id: "a", qty: 1 }))],
    [{ a: "json:500" }, { a: nest(40, (inner) => ({ a: inner })) }],
    [{ a: "json:500" }, { a: nest(40, (inner) => [inner]) }],
    [{ a: "json:500" }, { a: nest(20000, (inner) => [inner]) }],
    [{ a: "json:500" }, { a: new Array(1000000).fill(0) }],
    [{ a: "json:500" }, { a: Object.fromEntries(Array.from({ length: 200000 }, (none, i) => ["k" + i, 1])) }],
    ["json:500", "1 ".repeat(3000000)],
    [{ a: "json:500" }, { a: new Array(3000).fill("1 ".repeat(300)) }]
  ];
  for (const [spec, value] of cases) {
    const result = await quick("valid, " + JSON.stringify(spec), 60, () => Ops.valid(spec, value));
    assert.equal(result.ok, false);
  }
  // The largest lists the core really sends are far below the stop.
  good([{ name: "name", email: "email?", tags: ["text:30", 20, "?"] }, 200], Array.from({ length: 200 }, (none, i) => ({ name: "Ana", email: "a" + i + "@example.com", tags: new Array(20).fill("vip") })));
});

test("valid: field names in errors", () => {
  const spec = { client: "person", lines: "lines", slot: "slot", tags: ["id", 3, "?"], deep: { list: [{ at: "ms" }] } };
  const value = () => ({ client: { name: "Ana", email: "ana@example.com" }, lines: [{ id: "a", qty: 1 }], slot: { start: T0 }, deep: { list: [{ at: 1 }] } });
  good(spec, value());
  const change = (fn) => { const v = value(); fn(v); return v; };
  refused(spec, change((v) => { v.client.email = "ana"; }), "client.email");
  refused(spec, change((v) => { delete v.client.name; }), "client.name");
  refused(spec, change((v) => { delete v.client; }), "client");
  refused(spec, change((v) => { v.lines.push({ id: "B!" }); }), "lines.1.id");
  refused(spec, change((v) => { v.lines[0].options = ["ok", 5]; }), "lines.0.options.1");
  refused(spec, change((v) => { v.lines[0].variants = { size: "S U V" }; }), "lines.0.variants.size");
  refused(spec, change((v) => { v.slot.start = "soon"; }), "slot.start");
  refused(spec, change((v) => { v.deep.list[0].at = null; }), "deep.list.0.at");
  refused(spec, change((v) => { v.tags = ["a", "b", "c", "d"]; }), "tags");
  refused(spec, 5, null);
  refused(spec, null, null);
});

test("valid: unknown keys are refused at every depth, and the caller's own words are not sent back whole", () => {
  const spec = { client: "person", lines: "lines", inner: { a: { b: "id?" } } };
  const value = { client: { name: "Ana" }, lines: [{ id: "a" }], inner: { a: {} } };
  good(spec, value);
  refused(spec, Object.assign({ role: "owner" }, value), "role");
  refused(spec, Object.assign({}, value, { client: { name: "Ana", customer_id: "cus_1" } }), "client.customer_id");
  refused(spec, Object.assign({}, value, { lines: [{ id: "a", priceCents: 1 }] }), "lines.0.priceCents");
  refused(spec, Object.assign({}, value, { inner: { a: { c: 1 } } }), "inner.a.c");
  refused({}, { anything: undefined }, "anything");
  const result = refused({}, { ["<img src=x onerror=alert(1)>" + "y".repeat(500)]: 1 });
  assert.ok(!/[<>=]/.test(result.field));
  assert.ok(result.field.length <= 40);
});

test("valid: keys that reach into an object's own machinery", () => {
  refused({ a: "json:500" }, { a: JSON.parse('{"__proto__": {"admin": true}}') }, "a.__proto__");
  refused({ a: "json:500" }, { a: { list: [{ constructor: 1 }] } }, "a.list.0.constructor");
  refused("lines", [{ id: "a", variants: JSON.parse('{"__proto__": "x"}') }]);
  refused({}, JSON.parse('{"__proto__": 1}'));
  refused({ toString: "id" }, {}, "toString"); // a name every object already has is still missing
  assert.equal({}.admin, undefined);
});

test("valid: lists, optional parts and nested shapes", () => {
  assert.deepEqual(good(["id"], ["a", "b"]), ["a", "b"]);
  refused(["id", 2], ["a", "b", "c"]);
  refused(["id"], new Array(51).fill("a"));
  refused(["id"], "a");
  refused(["id"], { 0: "a" });
  refused(["id"], ["a", null], "1");
  refused(["id"], [undefined], "0");
  for (const spec of [{ x: ["id", 2, "?"] }, { x: ["id?", 2] }, { "x?": ["id", 2] }]) {
    assert.deepEqual(good(spec, {}), {});
    assert.deepEqual(good(spec, { x: ["a"] }), { x: ["a"] });
    refused(spec, { x: ["a", ""] }, "x.1");
  }
  assert.deepEqual(good({ "to?": { name: "name" } }, {}), {});
  refused({ "to?": { name: "name" } }, { to: {} }, "to.name");
  assert.deepEqual(good({ a: "id?", b: "id?" }, { a: null }), { a: null }, "null is handed on, not sent stays away");
});

test("valid: the ready-made shapes", () => {
  assert.deepEqual(good("lines", [{ id: "skin-fade", qty: 2, options: ["beard"], variants: { size: "suv" }, note: "short" }, { id: "x" }]),
    [{ id: "skin-fade", qty: 2, options: ["beard"], variants: { size: "suv" }, note: "short" }, { id: "x" }]);
  refused("lines", new Array(41).fill({ id: "a" }));
  refused("lines", [{ qty: 1 }], "0.id");
  refused("lines", [{ id: "a", qty: 0 }], "0.qty");
  refused("lines", [{ id: "a", variants: ["suv"] }], "0.variants");
  assert.deepEqual(good("slot", { start: T0, resourceId: "ana" }), { start: T0, resourceId: "ana" });
  refused("slot", { resourceId: "ana" }, "start");
  assert.deepEqual(good("person", { name: "Ana", email: "", phone: "714 555 0100" }), { name: "Ana", email: null, phone: "714 555 0100" });
  refused("person", { email: "ana@example.com" }, "name");
  for (const [typed, kept] of [["es", "es"], ["en-US", "en-US"], ["ES-mx", "es-MX"], ["es-419", "es-419"], ["", null]]) assert.equal(good("person", { name: "Ana", lang: typed }).lang, kept);
  for (const odd of ["spanish", "e", "en_US", "en-", "en-USA", "es,en", "<b>", 5, ["es"], "1s"]) refused("person", { name: "Ana", lang: odd }, "lang");
  assert.deepEqual(good("address", { line1: "1 Main St", postal: "90501" }), { line1: "1 Main St", postal: "90501" });
  refused("address", { city: "Torrance" }, "line1");
  assert.deepEqual(good("vehicle", { year: 2021, make: "Honda", size: "sedan", paintCode: "NH-731P" }), { year: 2021, make: "Honda", size: "sedan", paintCode: "NH-731P" });
  assert.deepEqual(good("vehicle", {}), {});
  refused("vehicle", { year: "2021" }, "year");
  good("file", { type: "image/png", base64: "iVBORw0KGgo=" });
  refused("file", { type: "image/svg+xml", base64: "iVBORw0KGgo=" }, "type");
  refused("file", { type: "image/png", base64: "data:image/png;base64,iVBO" }, "base64");
  refused("file", { type: "image/png", base64: "abc" }, "base64");
  refused("file", { type: "image/png", base64: "A".repeat(7000004) }, "base64");
});

test("valid: json", () => {
  const value = { allergies: "nuts\u0000", list: [1, true, null, { a: "x" }], half: 1.5 };
  assert.deepEqual(good("json:200", value), { allergies: "nuts", list: [1, true, null, { a: "x" }], half: 1.5 });
  assert.deepEqual(good("json:200", { a: undefined, b: 1 }), { b: 1 });
  refused("json:20", { a: "a".repeat(20) });
  refused("json:200", { a: NaN });
  refused("json:200", { a: 1e300 });
  refused("json:200", { a: () => 1 });
  let deep = "x";
  for (let i = 0; i < 12; i++) deep = [deep];
  refused("json:200", deep);
  let endless = {};
  endless.self = endless;
  assert.equal(Ops.valid("json:200", endless).ok, false);
});

test("card numbers in free text are refused, in every way people type them", () => {
  const numbers = [
    "4242424242424242", "4242 4242 4242 4242", "4242-4242-4242-4242", "4242 - 4242 - 4242 - 4242", "3782 822463 10005", "378282246310005",
    "5555 5555 5555 4444", "6011-1111-1111-1117", "4000 0566 5566 5556 ", "4222222222222", "4242\u00a04242\u20134242\u00a04242", "\uff14242 4242 4242 4242", "4242\n4242\n4242\n4242",
    "6304 0000 0000 0000 000"
  ];
  for (const number of numbers) {
    const words = "please use " + number + " for this";
    for (const spec of ["text:200", "json:400"]) {
      const result = refused(spec, words);
      assert.equal(result.message, "Please don't type card numbers here. Send a pay link instead.");
    }
    refused("json:400", { answers: [{ note: words }] }, "answers.0.note");
    refused({ note: "text:200?" }, { note: words }, "note");
  }
  refused("text:200", "call 714 555 0100 4242 4242 4242 4242 12/29");
  refused("text:200", "4242 4242 4242 4242 123");
  refused("name", "Ana 4242424242424242");
  refused("code", "4242-4242-4242-4242");
  refused("json:400", { a: 4242424242424242 });
  refused("json:400", { 4242424242424242: "x" });
});

test("other long numbers are not mistaken for cards", () => {
  for (const words of [
    "4242 4242 4242 4241", "call 714 555 0100 or 714 555 0199 after 5", "order 1234567890", "12 people, 24 tacos, 2027-01-05 10:00",
    "VIN 1HGCM82633A004352", "gate code 4821, unit 12, floor 3"
  ]) good("text:200", words);
  good("json:200", { at: T0 });
  good("json:200", { plate: "7ABC123", miles: 120000 });
});

test("long and awkward text is checked quickly", async () => {
  await quick("20 checks of long texts", 200, () => {
    for (const words of ["1 ".repeat(30000), "4242 ".repeat(12000), "a.".repeat(30000), "-".repeat(60000), "1".repeat(60000)]) {
      for (const spec of ["text:60000", "name", "email"]) Ops.valid(spec, words);
      Ops.valid("json:60000", { a: words });
    }
  });
});

test("the card check is the Luhn sum on 13 to 19 digits", () => {
  assert.equal(Ops.inside.luhn("4242424242424242"), true);
  assert.equal(Ops.inside.luhn("4242424242424243"), false);
  assert.equal(Ops.inside.luhn("0"), true);
  good("text:50", "424242424242"); // 12 digits
  good("text:50", "42424242424242424242"); // 20 digits
});

test("arguments named after card details are refused at any depth, whatever the operation takes", async () => {
  for (const name of ["card", "number", "cvc", "cvv", "exp", "expiry", "CVC", "cardNumber", "card_number"]) {
    refused({ data: "json:500?" }, { [name]: "x" }, name.replace(/[^\w-]/g, ""));
    refused({ data: "json:500?" }, { data: { deep: [{ [name]: 1 }] } });
    refused({ client: "person" }, { client: { name: "Ana", [name]: "x" } }, "client." + name);
  }
  good({ cardId: "id", discard: "id", experience: "id" }, { cardId: "cd_a", discard: "a", experience: "b" });
  good({ answers: "json:500" }, { answers: { "card-2": "a", number1: "b" } }); // names a shop's own question may have
  const w = world();
  let ran = false;
  const name = op({ args: { data: "json:500" }, run: async () => { ran = true; } });
  const result = await Ops.call(w.ctx(), name, { data: { cvc: "123" } });
  assert.equal(result.error.code, "bad_request");
  assert.equal(result.error.field, "data.cvc");
  assert.equal(ran, false);
  assert.ok(!JSON.stringify(result).includes("123"));
});

/* ---------- limits ---------- */

/* Calls until it is refused, at most `most` + 5 times. Gives how often it went through. */
async function countAllowed(call, most) {
  for (let i = 0; i < most + 5; i++) {
    const result = await call(i);
    if (!result.ok && result.error.code === "rate_limited") return i;
  }
  return Infinity;
}

test("limit read: 240 a minute for each address", async () => {
  const w = world();
  const name = op({});
  assert.equal(await countAllowed(() => Ops.call(w.ctx(), name, {}), 240), 240);
  assert.equal((await Ops.call(w.ctx(PUBLIC, { ip: "203.0.113.8" }), name, {})).ok, true, "another address");
  w.clock.advance(MINUTE);
  assert.equal((await Ops.call(w.ctx(), name, {})).ok, true, "a minute later");
});

test("limit start: 20 in 10 minutes and 100 a day for each address, shared by every start", async () => {
  const w = world();
  const names = [op({ limit: "start" }), op({ limit: "start" })];
  assert.equal(await countAllowed((i) => Ops.call(w.ctx(), names[i % 2], {}), 20), 20);
  let total = 20;
  for (let round = 0; round < 5; round++) {
    w.clock.advance(10 * MINUTE);
    total += await countAllowed((i) => Ops.call(w.ctx(), names[i % 2], {}), 20);
  }
  assert.equal(total, 100);
  w.clock.advance(DAY);
  assert.equal((await Ops.call(w.ctx(), names[0], {})).ok, true);
});

test("limit start: 6 in 10 minutes for each contact, from any address, however it is typed", async () => {
  const w = world();
  const name = op({ limit: "start", args: { client: "person?", from: "person?" } });
  const from = (i) => w.ctx(PUBLIC, { ip: "198.51.100." + (i + 1) });
  const typed = ["ana@example.com", " ANA@example.com", "Ana@Example.com ", "ana@EXAMPLE.com", "ana@example.com", "ana@example.com", "ana@example.com"];
  assert.equal(await countAllowed((i) => Ops.call(from(i), name, { client: { name: "A", email: typed[i % typed.length] } }), 6), 6);
  assert.equal((await Ops.call(from(50), name, { from: { name: "A", email: "ana@example.com" } })).error.code, "rate_limited", "a gift counts by who gives it");
  assert.equal((await Ops.call(from(51), name, { client: { name: "B", email: "ben@example.com" } })).ok, true);
  assert.equal(await countAllowed((i) => Ops.call(from(60 + i), name, { client: { name: "C", phone: i % 2 ? "714 555 0100" : "(714) 555-0100" } }), 6), 6, "by phone without an email");
});

test("a contact typed another way is still the same contact to the limits", async () => {
  const w = world();
  const start = op({ limit: "start", args: { client: "person" } });
  const by = (n, client) => Ops.call(w.ctx(PUBLIC, { ip: "198.51.100." + n }), start, { client: Object.assign({ name: "Ana" }, client) });
  const phones = ["714 555 0142", "(714) 555-0142", "+1 714 555 0142", "1-714-555-0142", "7145550142", "714.555.0142"];
  for (let i = 0; i < 6; i++) assert.equal((await by(i, { phone: phones[i] })).ok, true);
  assert.equal((await by(9, { phone: phones[2] })).error.code, "rate_limited");
  const link = op({ limit: "link", args: { email: "email" } });
  assert.equal((await Ops.call(w.ctx(PUBLIC, { ip: "198.51.100.20" }), link, { email: "ana@example.com" })).ok, true);
  assert.equal((await Ops.call(w.ctx(PUBLIC, { ip: "198.51.100.21" }), link, { email: "\uff21na@example.com" })).error.code, "rate_limited", "a mailbox can not be filled with odd spellings");
});

test("limit link: 5 an hour for each address, 1 a minute and 3 an hour for each email", async () => {
  const w = world();
  const name = op({ limit: "link", args: { email: "email" } });
  const send = (ip, email) => Ops.call(w.ctx(PUBLIC, { ip }), name, { email });
  assert.equal(await countAllowed((i) => send("203.0.113.9", "p" + i + "@example.com"), 5), 5);
  assert.equal((await send("198.51.100.1", "ana@example.com")).ok, true);
  assert.equal((await send("198.51.100.2", "ANA@example.com")).error.code, "rate_limited", "within the minute");
  w.clock.advance(MINUTE);
  assert.equal((await send("198.51.100.3", "ana@example.com")).ok, true);
  w.clock.advance(MINUTE);
  assert.equal((await send("198.51.100.4", "ana@example.com")).ok, true);
  w.clock.advance(MINUTE);
  assert.equal((await send("198.51.100.5", "ana@example.com")).error.code, "rate_limited", "the fourth in an hour");
  w.clock.advance(HOUR);
  assert.equal((await send("198.51.100.5", "ana@example.com")).ok, true);
});

test("limit link: not in a demo, where the page shows the link and no mail is sent", async () => {
  const w = world();
  const name = op({ limit: "link", args: { email: "email" } });
  for (let i = 0; i < 12; i += 1) assert.equal((await Ops.call(w.ctx(PUBLIC, { demo: true, ip: "203.0.113.9" }), name, { email: "ana@example.com" })).ok, true);
});

test("limit token: 60 a minute for each address, 30 a minute for each token", async () => {
  const w = world();
  const name = op({ limit: "token", args: { token: "token" } });
  const read = (ip, token) => Ops.call(w.ctx(PUBLIC, { ip }), name, { token });
  assert.equal(await countAllowed((i) => read("203.0.113.9", String(i).padStart(43, "A")), 60), 60);
  assert.equal(await countAllowed((i) => read("198.51.100." + i, "B".repeat(43)), 30), 30);
  const keys = (await w.store.find("rate")).map((row) => row.id).join(" ");
  assert.ok(!keys.includes("BBBB"), "the token itself is not in the table");
});

test("limit staff: 600 a minute for each session, not for each address", async () => {
  const w = world();
  const name = op({ who: "staff" });
  assert.equal(await countAllowed(() => Ops.call(w.ctx(STAFF), name, {}), 600), 600);
  assert.equal((await Ops.call(w.ctx(OWNER), name, {})).ok, true, "someone else behind the same address");
  assert.equal((await Ops.call(w.ctx(Object.assign({}, STAFF, { session: null })), name, {})).ok, true, "without a session row it counts by person");
  assert.equal(await countAllowed(() => Ops.call(w.ctx(Object.assign({}, STAFF, { session: null })), name, {}), 599), 599);
});

test("limit guess: 10 wrong codes in 10 minutes, shared by every operation that takes one", async () => {
  const w = world();
  const wrongGift = op({ limit: "guess", args: { code: "code" }, run: async (ctx, args) => (args.code === "RIGHT" ? { found: true } : Ops.fail("gift_invalid")) });
  const order = op({ limit: "read", args: { giftCode: "code?", code: "code?" }, run: async (ctx, args) => (args.code === "NOPE" ? Ops.stop("code_invalid") : {}) });
  const signIn = op({ limit: "guess", args: { email: "email", code: "code" }, run: async () => Ops.fail("sign_in", "That code is not right.") });
  for (let i = 0; i < 60; i++) assert.equal((await Ops.call(w.ctx(), wrongGift, { code: "RIGHT" })).ok, true, "right codes are never counted");
  for (let i = 0; i < 4; i++) assert.equal((await Ops.call(w.ctx(), wrongGift, { code: "WRONG" })).error.code, "gift_invalid");
  for (let i = 0; i < 3; i++) assert.equal((await Ops.call(w.ctx(), order, { code: "NOPE" })).error.code, "code_invalid");
  for (let i = 0; i < 3; i++) assert.equal((await Ops.call(w.ctx(), signIn, { email: "a@example.com", code: "111111" })).error.code, "sign_in");
  assert.equal((await Ops.call(w.ctx(), wrongGift, { code: "RIGHT" })).error.code, "rate_limited", "even the right one now");
  assert.equal((await Ops.call(w.ctx(), order, { giftCode: "RIGHT" })).error.code, "rate_limited");
  assert.equal((await Ops.call(w.ctx(), order, {})).ok, true, "without a code nothing is guessed");
  assert.equal((await Ops.call(w.ctx(), order, { code: "" })).ok, true);
  assert.equal((await Ops.call(w.ctx(PUBLIC, { ip: "198.51.100.1" }), wrongGift, { code: "RIGHT" })).ok, true);
  w.clock.advance(10 * MINUTE);
  assert.equal((await Ops.call(w.ctx(), wrongGift, { code: "RIGHT" })).ok, true);
});

test("limit guess: wrong codes typed by staff count against that person, not against the shop's address", async () => {
  const w = world();
  const look = op({ who: "staff", station: true, args: { code: "code" }, run: async (ctx, args) => (args.code === "RIGHT" ? {} : Ops.fail("gift_invalid")) });
  const visitor = op({ limit: "guess", args: { code: "code" }, run: async (ctx, args) => (args.code === "RIGHT" ? {} : Ops.fail("gift_invalid")) });
  const code = async (auth, name, text) => { const r = await Ops.call(w.ctx(auth), name, { code: text }); return r.ok ? "ok" : r.error.code; };

  // A customer on the shop's Wi-Fi uses up the address: the counter goes on.
  for (let i = 0; i < 10; i++) assert.equal(await code(PUBLIC, visitor, "WRONG"), "gift_invalid");
  assert.equal(await code(PUBLIC, visitor, "RIGHT"), "rate_limited");
  assert.equal(await code(STAFF, look, "RIGHT"), "ok");
  assert.equal(await code(STATION, look, "RIGHT"), "ok");

  // And the other way round: ten by one person stop that person, in every session and at every address.
  w.clock.advance(10 * MINUTE);
  for (let i = 0; i < 9; i++) assert.equal(await code(STAFF, look, "WRONG"), "gift_invalid");
  assert.equal(await code(STAFF, visitor, "WRONG"), "gift_invalid", "also when they use the public one");
  assert.equal(await code(Object.assign({}, STAFF, { session: { id: "ss_other" } }), look, "RIGHT"), "rate_limited");
  assert.equal((await Ops.call(w.ctx(STAFF, { ip: "198.51.100.4" }), look, { code: "RIGHT" })).error.code, "rate_limited");
  assert.equal(await code(OWNER, look, "RIGHT"), "ok", "a colleague");
  assert.equal(await code(PUBLIC, visitor, "RIGHT"), "ok", "a customer");
  w.clock.advance(10 * MINUTE);
  assert.equal(await code(STAFF, look, "RIGHT"), "ok");
});

test("a busy counter does not use up the shop's address on operations that take a code", async () => {
  const w = world();
  const look = op({ who: "staff", limit: "guess", args: { code: "code" } });
  const visitor = op({ limit: "guess", args: { code: "code" } });
  for (let i = 0; i < 250; i++) assert.equal((await Ops.call(w.ctx(STAFF), look, { code: "RIGHT" })).ok, true);
  assert.equal((await Ops.call(w.ctx(), visitor, { code: "RIGHT" })).ok, true);
  assert.equal(await countAllowed(() => Ops.call(w.ctx(STAFF), look, { code: "RIGHT" }), 350), 350, "600 a minute for each session, as for everything else");
});

test("a hundred wrong codes sent at the same moment do not slip past the guess limit", async () => {
  const w = world();
  let looked = 0;
  const name = op({ limit: "guess", args: { code: "code" }, run: async () => { looked += 1; await null; return Ops.fail("gift_invalid"); } });
  const answers = await Promise.all(Array.from({ length: 100 }, (none, i) => Ops.call(w.ctx(), name, { code: "WRONG" + i })));
  assert.equal(looked, 10);
  assert.equal(answers.filter((answer) => answer.error.code === "rate_limited").length, 90);
});

test("the system is not limited", async () => {
  const w = world();
  const name = op({ limit: "start" });
  assert.equal(await countAllowed(() => Ops.call(w.ctx(SYSTEM), name, {}), 200), Infinity);
  assert.deepEqual(await w.store.find("rate"), []);
});

test("if the limiter breaks, what writes is refused and reading goes on", async () => {
  const w = world();
  const store = Object.assign({}, w.store, { hit: async () => { throw new Error("rate table is gone"); } });
  let wrote = 0;
  const write = op({ writes: true, limit: "start", run: async () => { wrote += 1; } });
  const refusedWrite = await Ops.call(w.ctx(PUBLIC, { store }), write, {});
  assert.equal(refusedWrite.ok, false);
  assert.equal(refusedWrite.error.code, "rate_limited");
  assert.equal(wrote, 0);
  assert.ok(!JSON.stringify(refusedWrite).includes("table"));
  assert.ok(w.logs.some((line) => line.message === "rate table is gone"));
  assert.equal((await Ops.call(w.ctx(PUBLIC, { store }), op({}), {})).ok, true);
  assert.equal((await Ops.call(w.ctx(STAFF, { store }), op({ who: "staff", writes: true }), {})).ok, false);
  assert.equal((await Ops.call(w.ctx(STAFF, { store }), op({ who: "staff" }), {})).ok, true);

  // Without a limiter a code could be guessed for as long as it takes, so nothing that takes one goes on, reading or not.
  let looked = 0;
  const seek = async () => { looked += 1; };
  assert.equal((await Ops.call(w.ctx(PUBLIC, { store }), op({ limit: "guess", args: { code: "code" }, run: seek }), { code: "A" })).error.code, "rate_limited");
  assert.equal((await Ops.call(w.ctx(PUBLIC, { store }), op({ args: { giftCode: "code?" }, run: seek }), { giftCode: "A" })).error.code, "rate_limited");
  assert.equal(looked, 0);

  // Only the giving back breaks: the guess stays counted and the answer stands.
  const half = Object.assign({}, w.store, { bump: async () => { throw new Error("no"); } });
  assert.equal((await Ops.call(w.ctx(PUBLIC, { store: half }), op({ limit: "guess", args: { code: "code" } }), { code: "A" })).ok, true);
});

test("limiter keys hold no address, and an IPv6 household counts as one", async () => {
  const w = world();
  const name = op({ limit: "link" });
  const from = (ip) => Ops.call(w.ctx(PUBLIC, { ip }), name, {});
  assert.equal(await countAllowed((i) => from("2001:db8:1:2:" + i + "::1"), 5), 5);
  assert.equal((await from("2001:db8:1:2::/64")).error.code, "rate_limited", "already cut by http.mjs");
  assert.equal((await from("2001:db8:1:3::1")).ok, true);
  assert.equal((await from("203.0.113.7")).ok, true);
  const text = JSON.stringify(await w.store.find("rate"));
  assert.ok(!text.includes("2001") && !text.includes("203.0"));
});

test("cutIp", () => {
  const cut = Ops.inside.cutIp;
  assert.equal(cut("203.0.113.7"), "203.0.113.7");
  assert.equal(cut("2001:0DB8:0001:0002:aaaa:bbbb:cccc:dddd"), "2001:db8:1:2::/64");
  assert.equal(cut("2001:db8::1"), "2001:db8:0:0::/64");
  assert.equal(cut("::1"), "0:0:0:0::/64");
  assert.equal(cut("fe80::1%eth0"), "fe80:0:0:0::/64");
  assert.equal(cut("[2001:db8:1:2::5]"), "2001:db8:1:2::/64");
  assert.equal(cut("::ffff:203.0.113.7"), "203.0.113.7", "an IPv4 address in IPv6 clothes is that one address");
  // Some hosting platforms add the port. It is another one for every connection, so it must not count.
  assert.equal(cut("203.0.113.7:51234"), "203.0.113.7");
  assert.equal(cut("[2001:db8:1:2::5]:443"), "2001:db8:1:2::/64");
  assert.equal(cut("::ffff:cb00:7107"), "203.0.113.7", "the same address written in hexadecimal");
  assert.notEqual(cut("::ffff:cb00:7108"), cut("::ffff:cb00:7107"));
  for (const ip of ["2001:db8:1:2::5", "::1", "203.0.113.7", "::ffff:cb00:7107"]) assert.equal(cut(cut(ip)), cut(ip), "cutting twice changes nothing");
});

test("ipHash: the same for a household, not the address, and nothing without one", async () => {
  const w = world();
  const one = await Ops.ipHash(w.ctx(PUBLIC, { ip: "2001:db8:1:2::1" }));
  assert.equal(one, await Ops.ipHash(w.ctx(PUBLIC, { ip: "2001:db8:1:2:9::9" })));
  assert.notEqual(one, await Ops.ipHash(w.ctx(PUBLIC, { ip: "2001:db8:1:3::1" })));
  assert.equal(await Ops.ipHash(w.ctx(PUBLIC, { ip: null })), null);
});

/* ---------- the context ---------- */

test("context: what it needs, and what it keeps to itself", async () => {
  const w = world();
  const config = w.config;
  assert.throws(() => Ops.context({ store: w.store, linkKey: LINK_KEY }), /config/);
  assert.throws(() => Ops.context({ config, linkKey: LINK_KEY }), /store/);
  assert.throws(() => Ops.context({ config, store: w.store }), /linkKey/);
  assert.throws(() => Ops.context({ config, store: w.store, linkKey: "short" }), /32/);
  Ops.context({ config, store: w.store, linkKey: "short", demo: true });
  const ctx = w.ctx(PUBLIC, { ip: "2001:db8:1:2:3:4:5:6" });
  assert.equal(ctx.shopId, "test-shop");
  assert.equal(ctx.ip, "2001:db8:1:2::/64");
  assert.ok(!JSON.stringify(ctx).includes(LINK_KEY), "the link key can not be read back");
  assert.deepEqual(w.ctx(undefined).auth, PUBLIC);
});

test("context: ids, secrets, hashes", async () => {
  const w = world();
  const ctx = w.ctx();
  assert.match(ctx.id("bk"), /^bk_[a-z2-7]{20}$/);
  assert.notEqual(ctx.id("bk"), ctx.id("bk"));
  assert.match(ctx.secret(32), /^[A-Za-z0-9_-]{43}$/);
  assert.equal(ctx.secret(16).length, 22);
  assert.equal(await ctx.hash("abc"), "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  // RFC 4231 has no text key this long, so this value was made with openssl.
  const { createHmac } = await import("node:crypto");
  assert.equal(await ctx.hmac("m\u00edo"), createHmac("sha256", LINK_KEY).update("m\u00edo").digest("base64url"));
});

/* ---------- links ---------- */

const KINDS = { manage: ["bookings", "manage_hash"], order: ["orders", "token_hash"], purchase: ["purchases", "token_hash"], pay: ["payments", "token_hash"], wait: ["waits", "token_hash"], sign_in: ["sessions", "token_hash"] };

/* A stored row of the right table, with the hash of its own token on it. */
async function linked(ctx, kind, fields) {
  const [table, field] = KINDS[kind];
  const row = Object.assign({ id: ctx.id(Tables.tables[table].prefix) }, fields);
  const { token, hash } = await Ops.token(ctx, kind, row);
  return { token, row: await ctx.store.insert(table, Object.assign({}, row, { [field]: hash })) };
}

test("token: derived again it is the same; another version, row, kind, shop or key gives another", async () => {
  const w = world();
  const ctx = w.ctx();
  const row = { id: "bk_" + "a".repeat(20), link_v: 1 };
  const first = await Ops.token(ctx, "manage", row);
  assert.match(first.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(first.hash, await ctx.hash(first.token));
  assert.deepEqual(await Ops.token(w.ctx(), "manage", row), first);
  assert.deepEqual(await Ops.token(ctx, "manage", { id: row.id }), first, "no version yet is version 1");
  const { createHmac } = await import("node:crypto");
  assert.equal(first.token, createHmac("sha256", LINK_KEY).update("test-shop|manage|" + row.id + "|1").digest("base64url"), "as API.md section 6 says");
  const others = [
    await Ops.token(ctx, "manage", { id: row.id, link_v: 2 }),
    await Ops.token(ctx, "manage", { id: "bk_" + "b".repeat(20), link_v: 1 }),
    await Ops.token(ctx, "order", row),
    await Ops.token(world({ shop: { id: "other-shop" } }).ctx(), "manage", row),
    await Ops.token(w.ctx(PUBLIC, { linkKey: LINK_KEY + "x" }), "manage", row)
  ].map((entry) => entry.token);
  assert.equal(new Set(others.concat(first.token)).size, 6);
  await assert.rejects(Ops.token(ctx, "manage", {}), /id first/);
  await assert.rejects(Ops.token(ctx, "toString", row), /no token called/);
});

test("byToken finds the row of its own kind only", async () => {
  const w = world();
  const ctx = w.ctx();
  for (const kind of Object.keys(KINDS)) {
    const fields = kind === "wait" ? { day: "2027-01-06" } : kind === "sign_in" ? { kind, expires_at: T0 + 15 * MINUTE } : kind === "manage" ? { end_at: T0 + HOUR } : {};
    const { token, row } = await linked(ctx, kind, fields);
    assert.deepEqual(await Ops.byToken(ctx, ctx.store, kind, token), row, kind);
    for (const other of Object.keys(KINDS)) {
      if (other !== kind) assert.equal(await Ops.byToken(ctx, ctx.store, other, token), null, kind + " used as " + other);
    }
  }
  for (const odd of [null, undefined, "", "x", 5, {}, "A".repeat(43), "A".repeat(44)]) assert.equal(await Ops.byToken(ctx, ctx.store, "manage", odd), null);
});

test("byToken: the hash is not a token, and raising link_v voids a link even with the old hash still there", async () => {
  const w = world();
  const ctx = w.ctx();
  const { token, row } = await linked(ctx, "manage", { end_at: T0 + HOUR });
  assert.equal(await Ops.byToken(ctx, ctx.store, "manage", row.manage_hash), null);
  await ctx.store.update("bookings", row.id, { link_v: 2 });
  assert.equal(await Ops.byToken(ctx, ctx.store, "manage", token), null);
  const next = await Ops.token(ctx, "manage", { id: row.id, link_v: 2 });
  await ctx.store.update("bookings", row.id, { manage_hash: next.hash });
  assert.equal((await Ops.byToken(ctx, ctx.store, "manage", next.token)).id, row.id);
  assert.equal(await Ops.byToken(ctx, ctx.store, "manage", token), null);
});

test("byToken: how long each link lives", async () => {
  const w = world();
  const ctx = w.ctx();
  const cases = [
    ["manage", { start_at: T0 + DAY, end_at: T0 + DAY + HOUR }, T0 + DAY + HOUR + DAY],
    ["order", { pickup_at: T0 + HOUR }, T0 + HOUR + DAY],
    ["order", { pickup_at: T0 + HOUR, done_at: T0 + 3 * HOUR }, T0 + 3 * HOUR + DAY],
    ["pay", { status: "open" }, T0 + 7 * DAY],
    ["purchase", { status: "paid" }, T0 + 365 * DAY],
    ["wait", { day: "2027-01-06" }, Date.UTC(2027, 0, 8)],
    // A car that stays three days: until a day after the last one. A wait for any of several days: until the last has passed.
    ["manage", { start_at: T0 + DAY, end_at: T0 + 3 * DAY + 9 * HOUR }, T0 + 4 * DAY + 9 * HOUR],
    ["wait", { day: "2027-01-06", until_day: "2027-01-22" }, Date.UTC(2027, 0, 24)],
    ["sign_in", { kind: "sign_in", expires_at: T0 + 15 * MINUTE }, T0 + 15 * MINUTE]
  ];
  for (const [kind, fields, end] of cases) {
    w.clock.set(T0);
    const { token } = await linked(ctx, kind, fields);
    w.clock.set(end - 1);
    assert.ok(await Ops.byToken(ctx, ctx.store, kind, token), kind + " just before the end");
    w.clock.set(end);
    const error = await stopped(() => Ops.byToken(ctx, ctx.store, kind, token), "expired");
    plainWords(error.message);
  }
});

test("byToken: the page of a plan opens for as long as the plan runs", async () => {
  const w = world();
  const ctx = w.ctx();
  const plan = await linked(ctx, "purchase", { kind: "plan", status: "paid" });
  const membership = await w.store.insert("memberships", { client_id: "cl_a", plan_id: "club", purchase_id: plan.row.id, status: "active" });
  w.clock.set(T0 + 800 * DAY);
  assert.ok(await Ops.byToken(ctx, ctx.store, "purchase", plan.token));
  await w.store.update("memberships", membership.id, { status: "ended" });
  await stopped(() => Ops.byToken(ctx, ctx.store, "purchase", plan.token), "expired");
});

test("byToken: a pay link ends when it is paid, except for the page that asks how the payment went", async () => {
  const w = world();
  const ctx = w.ctx();
  for (const status of ["succeeded", "authorized"]) {
    const { token, row } = await linked(ctx, "pay", { status });
    const error = await stopped(() => Ops.byToken(ctx, ctx.store, "pay", token), "expired");
    assert.match(error.message, /already paid/);
    assert.equal((await Ops.byToken(ctx, ctx.store, "pay", token, { paid: true })).id, row.id);
  }
  for (const status of ["open", "processing", "failed"]) {
    const { token } = await linked(ctx, "pay", { status });
    assert.ok(await Ops.byToken(ctx, ctx.store, "pay", token));
  }
  const gone = await linked(ctx, "pay", { status: "canceled" });
  await stopped(() => Ops.byToken(ctx, ctx.store, "pay", gone.token, { paid: true }), "expired");
});

test("byToken: a sign-in link works once", async () => {
  const w = world();
  const ctx = w.ctx();
  const { token } = await linked(ctx, "sign_in", { kind: "sign_in", subject_id: "cl_a", expires_at: T0 + 15 * MINUTE, used_at: T0 });
  await stopped(() => Ops.byToken(ctx, ctx.store, "sign_in", token), "expired");
});

test("byToken: a link of one shop does nothing in another", async () => {
  const w = world();
  const { token } = await linked(w.ctx(), "manage", { end_at: T0 + HOUR });
  const other = world({ shop: { id: "other-shop" } });
  assert.equal(await Ops.byToken(other.ctx(), other.store, "manage", token), null);
});

test("link: the shop's own address, the page for it, and the token after the #", () => {
  const w = world();
  const ctx = w.ctx();
  const token = "tok_-en";
  assert.equal(Ops.link(ctx, "manage", token), "https://shop.example/account.html#m=tok_-en");
  assert.equal(Ops.link(ctx, "account", token), "https://shop.example/account.html#in=tok_-en");
  assert.equal(Ops.link(ctx, "account"), "https://shop.example/account.html");
  assert.equal(Ops.link(ctx, "order", token), "https://shop.example/order.html#o=tok_-en");
  assert.equal(Ops.link(ctx, "gift", token), "https://shop.example/gift.html#g=tok_-en");
  assert.equal(Ops.link(ctx, "gift_code", "ABCD"), "https://shop.example/gift.html#c=ABCD");
  assert.equal(Ops.link(ctx, "pass", token), "https://shop.example/pass.html#g=tok_-en");
  assert.equal(Ops.link(ctx, "pay", token), "https://shop.example/pay.html#p=tok_-en");
  assert.equal(Ops.link(ctx, "wait", token), "https://shop.example/account.html#w=tok_-en");
  assert.throws(() => Ops.link(ctx, "elsewhere", token), /no link called/);
  const at = (siteUrl, page) => Ops.link(w.ctx(PUBLIC, { siteUrl, config: Object.assign({}, w.config, { links: { manage: page } }) }), "manage", "t");
  assert.equal(at("https://shop.example/site", "a.html"), "https://shop.example/site/a.html#m=t");
  assert.equal(at("https://shop.example/site/index.html?x=1#y", "a.html"), "https://shop.example/site/a.html#m=t");
  assert.equal(at("https://shop.example", ""), "https://shop.example/#m=t");
  assert.equal(at(null, "a.html"), "a.html#m=t");
  // A page name that points somewhere else must not carry a token there.
  for (const page of ["https://evil.example/x", "//evil.example/x", "javascript:alert(1)"]) assert.equal(at("https://shop.example/", page), "https://shop.example/#m=t");
});

/* ---------- gift card and pass codes ---------- */

test("voucherCode: its shape, and derived again it is the same", async () => {
  const w = world();
  const ctx = w.ctx();
  const row = { id: "vc_" + "a".repeat(20), link_v: 1 };
  const made = await Ops.voucherCode(ctx, row);
  assert.match(made.code, /^[A-HJ-NP-Z2-9]{16}$/);
  assert.equal(made.shown, "SKY-" + made.code.match(/.{4}/g).join("-"));
  assert.equal(made.hint, made.code.slice(-4));
  assert.equal(made.hash, await ctx.hmac("code|" + made.code));
  assert.ok(!made.hash.includes(made.code));
  assert.deepEqual(await Ops.voucherCode(w.ctx(), row), made);
  assert.notEqual((await Ops.voucherCode(ctx, { id: row.id, link_v: 2 })).code, made.code);
  assert.notEqual((await Ops.voucherCode(world({ shop: { id: "other-shop" } }).ctx(), row)).code, made.code);
  assert.match((await Ops.voucherCode(world({ shop: { passes: null } }).ctx(), row)).shown, /^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/);
  await assert.rejects(Ops.voucherCode(ctx, {}), /id first/);
});

test("voucherCode: a typed code in every sloppy way", async () => {
  const w = world();
  const ctx = w.ctx();
  const made = await Ops.voucherCode(ctx, { id: "vc_" + "b".repeat(20) });
  const c = made.code;
  const ways = [
    c, made.shown, c.toLowerCase(), made.shown.toLowerCase(), "  " + made.shown + " ", made.shown.replace(/-/g, " "), made.shown.replace(/-/g, ""),
    "sky " + c, "SKY" + c, "sky-" + c.toLowerCase(), c.match(/.{4}/g).join("-"), c.match(/.{4}/g).join(" - "), made.shown.replace(/-/g, "\u2013"), c.match(/../g).join(".")
  ];
  for (const typed of ways) assert.deepEqual(await Ops.voucherCode(ctx, typed), made, typed);
  for (const typed of ["", "SKY", c.slice(1), c + "A", "ABC-" + c, c.slice(0, 15) + "0", c.slice(0, 15) + "I", "FIRST10", "\ud83d\ude00"]) {
    assert.equal(await Ops.voucherCode(ctx, typed), null, typed);
  }
  const wrong = await Ops.voucherCode(ctx, c.slice(0, 15) + (c[15] === "A" ? "B" : "A"));
  assert.notEqual(wrong.hash, made.hash);
});

test("voucherCode: a prefix made of code letters does not confuse the reading", async () => {
  const ctx = world().ctx();
  // A code that itself starts with the prefix is still read whole.
  const code = "SKYABCDEFGHJKLMN";
  assert.equal((await Ops.voucherCode(ctx, code)).code, code);
  assert.equal((await Ops.voucherCode(ctx, "sky-" + code)).code, code);
});

test("voucherCode: no letter is favoured", async () => {
  const w = world();
  const ctx = w.ctx();
  const draws = 4000;
  const counts = Object.fromEntries(Array.from(LETTERS, (letter) => [letter, 0]));
  const seen = new Set();
  for (let i = 0; i < draws; i++) {
    const { code } = await Ops.voucherCode(ctx, { id: "vc_" + i });
    seen.add(code);
    for (const letter of code) counts[letter] += 1;
  }
  assert.equal(seen.size, draws);
  assert.equal(Object.keys(counts).length, 32);
  assertEven(Object.values(counts), draws * 16);
});

/* The chi-square sum over equal shares. The key is fixed, so this gives the same answer on every run.
   The limit is far out in the tail for 32 letters or fewer (p around one in a million). */
function assertEven(counts, total) {
  const share = total / counts.length;
  const sum = counts.reduce((all, count) => all + ((count - share) ** 2) / share, 0);
  assert.ok(sum < 85, "chi-square " + sum);
}

test("drawing letters from an alphabet that does not divide 256 evenly has no bias either", async () => {
  const ctx = world().ctx();
  const letters = LETTERS.slice(0, 31);
  const counts = new Array(31).fill(0);
  const text = await Ops.inside.drawLetters(ctx, "seed", letters, 62000); // far past one block, so the counter is used
  assert.equal(text.length, 62000);
  for (const letter of text) counts[letters.indexOf(letter)] += 1;
  assertEven(counts, 62000);
  assert.notEqual(text.slice(0, 32), text.slice(32, 64));
});

test("signInCode: 6 digits that follow from the session row, checked by hash", async () => {
  const w = world();
  const ctx = w.ctx();
  const session = { id: ctx.id("ss") };
  const made = await Ops.signInCode(ctx, session);
  assert.match(made.code, /^\d{6}$/);
  assert.equal(made.matches, false);
  assert.ok(!made.hash.includes(made.code));
  assert.equal((await Ops.signInCode(ctx, session, made.code)).matches, true);
  assert.equal((await Ops.signInCode(ctx, session, " " + made.code.slice(0, 3) + " " + made.code.slice(3))).matches, true);
  for (const typed of ["", "000000" === made.code ? "111111" : "000000", made.code + "1", null, undefined, 5]) {
    assert.equal((await Ops.signInCode(ctx, session, typed)).matches, false);
  }
  const other = await Ops.signInCode(ctx, { id: ctx.id("ss") }, made.code);
  assert.notEqual(other.hash, made.hash, "the same digits of another session have another hash");
  await assert.rejects(Ops.signInCode(ctx, {}), /id first/);
});

/* ---------- sessions ---------- */

async function signedIn(w, kind, fields) {
  const table = kind === "staff" ? "staff" : "clients";
  const row = await w.store.insert(table, Object.assign({ name: "Sam" }, fields));
  const session = await w.store.tx((tx) => Ops.signIn(w.ctx(), tx, kind, row.id));
  return { row, session };
}

test("signIn and whoIs: the caller behind a session token", async () => {
  const w = world();
  const { row, session } = await signedIn(w, "staff", { role: "owner" });
  assert.match(session.token, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(session.expiresAt, T0 + 12 * HOUR);
  const who = await Ops.whoIs(w.ctx(), session.token);
  assert.equal(who.kind, "staff");
  assert.equal(who.staff.id, row.id);
  assert.equal(who.client, null);
  assert.ok(!JSON.stringify(await w.store.find("sessions")).includes(session.token), "only the hash is kept");
  assert.equal((await Ops.call(w.ctx(who), op({ who: "owner" }), {})).ok, true);

  const client = await signedIn(w, "client", { email_lc: "ana@example.com" });
  assert.equal(client.session.expiresAt, T0 + 30 * DAY);
  const auth = await Ops.whoIs(w.ctx(), client.session.token);
  assert.equal(auth.kind, "client");
  assert.equal(auth.client.id, client.row.id);
  assert.equal(auth.staff, null);

  for (const odd of [undefined, null, "", "x", {}, "A".repeat(43), session.token + "x"]) assert.equal((await Ops.whoIs(w.ctx(), odd)).kind, "public");
  const hash = (await w.store.find("sessions", { subject_id: row.id }))[0].token_hash;
  assert.equal((await Ops.whoIs(w.ctx(), hash)).kind, "public");
  await assert.rejects(Ops.signIn(w.ctx(), w.store, "owner", row.id));
  await assert.rejects(Ops.signIn(w.ctx(), w.store, "staff", null));
});

test("a staff session ends after 30 minutes without use, and after 12 hours whatever happens", async () => {
  const w = world();
  const { session } = await signedIn(w, "staff");
  const kind = async () => (await Ops.whoIs(w.ctx(), session.token)).kind;
  w.clock.advance(30 * MINUTE - 1);
  assert.equal(await kind(), "staff");
  w.clock.advance(30 * MINUTE - 1);
  assert.equal(await kind(), "staff", "each use starts the half hour again");
  w.clock.advance(30 * MINUTE);
  assert.equal(await kind(), "public");
  w.clock.advance(-29 * MINUTE);
  const busy = await signedIn(w, "staff");
  for (let i = 0; i < 12 * 3 - 1; i++) {
    w.clock.advance(20 * MINUTE);
    assert.equal((await Ops.whoIs(w.ctx(), busy.session.token)).kind, "staff");
  }
  w.clock.set(busy.session.expiresAt - 1);
  assert.equal((await Ops.whoIs(w.ctx(), busy.session.token)).kind, "staff");
  w.clock.set(busy.session.expiresAt);
  assert.equal((await Ops.whoIs(w.ctx(), busy.session.token)).kind, "public");
});

const row0 = async (w, id) => (await w.store.find("sessions", { subject_id: id }))[0];

test("keep: on the person's own phone, 14 days and 3 days without use", async () => {
  const w = world();
  const person = await w.store.insert("staff", { name: "Sam", role: "owner" });
  const session = await w.store.tx((tx) => Ops.signIn(w.ctx(), tx, "staff", person.id, { keep: true }));
  const kind = async () => (await Ops.whoIs(w.ctx(), session.token)).kind;
  assert.equal(session.expiresAt, T0 + 14 * DAY);
  assert.equal((await row0(w, person.id)).idle_minutes, 3 * 24 * 60);
  w.clock.advance(3 * DAY - 1);
  assert.equal(await kind(), "staff");
  w.clock.advance(3 * DAY);
  assert.equal(await kind(), "public");
  const busy = await w.store.tx((tx) => Ops.signIn(w.ctx(), tx, "staff", person.id, { keep: true }));
  for (let day = 0; day < 6; day++) {
    w.clock.advance(2 * DAY);
    assert.equal((await Ops.whoIs(w.ctx(), busy.token)).kind, "staff");
  }
  w.clock.set(busy.expiresAt - 1);
  assert.equal((await Ops.whoIs(w.ctx(), busy.token)).kind, "staff");
  w.clock.set(busy.expiresAt);
  assert.equal((await Ops.whoIs(w.ctx(), busy.token)).kind, "public", "14 days whatever happens");
  // Only true keeps, and a customer's session is what it is.
  const plain = await Ops.signIn(w.ctx(), w.store, "staff", person.id, { keep: "yes" });
  assert.equal(plain.expiresAt, w.clock.now() + 12 * HOUR);
  const client = await w.store.insert("clients", { name: "Ana" });
  assert.equal((await Ops.signIn(w.ctx(), w.store, "client", client.id, { keep: true })).expiresAt, w.clock.now() + 30 * DAY);
});

test("a station is signed in for 16 hours, standing still or not, and can not be kept longer", async () => {
  const w = world();
  const tablet = await w.store.insert("staff", { name: "Kitchen", role: "station" });
  for (const options of [undefined, { keep: true }]) {
    const start = w.clock.now();
    const session = await w.store.tx((tx) => Ops.signIn(w.ctx(), tx, "staff", tablet.id, options));
    assert.equal(session.expiresAt, start + 16 * HOUR);
    w.clock.set(session.expiresAt - 1);
    assert.equal((await Ops.whoIs(w.ctx(), session.token)).staff.role, "station");
    w.clock.set(session.expiresAt);
    assert.equal((await Ops.whoIs(w.ctx(), session.token)).kind, "public");
  }
});

test("idle_minutes: whoIs goes by the row, and by half an hour when the row says nothing usable", async () => {
  const w = world();
  const person = await w.store.insert("staff", { name: "Sam" });
  const lasts = async (idle, ms) => {
    const session = await Ops.signIn(w.ctx(), w.store, "staff", person.id, { idle_minutes: idle });
    w.clock.advance(ms);
    return (await Ops.whoIs(w.ctx(), session.token)).kind === "staff";
  };
  assert.equal(await lasts(5, 5 * MINUTE - 1), true);
  assert.equal(await lasts(5, 5 * MINUTE), false);
  assert.equal(await lasts(60, 59 * MINUTE), true);
  for (const nothing of [undefined, null, 0, -5]) {
    assert.equal(await lasts(nothing, 30 * MINUTE - 1), true, String(nothing));
    assert.equal(await lasts(nothing, 30 * MINUTE), false, String(nothing));
  }
});

test("the time without use is written down at most once a minute", async () => {
  const w = world();
  const { row, session } = await signedIn(w, "staff");
  let writes = 0;
  const store = Object.assign({}, w.store, { update: (...args) => { writes += 1; return w.store.update(...args); } });
  const use = () => Ops.whoIs(w.ctx(PUBLIC, { store }), session.token);
  for (let i = 0; i < 30; i++) assert.equal((await use()).kind, "staff");
  w.clock.advance(MINUTE - 1);
  await use();
  assert.equal(writes, 0, "signed in less than a minute ago");
  w.clock.advance(1);
  for (let i = 0; i < 30; i++) assert.equal((await use()).kind, "staff");
  assert.equal(writes, 1);
  assert.equal((await row0(w, row.id)).seen_at, T0 + MINUTE);
});

test("nobody is signed in who was switched off or removed", async () => {
  const w = world();
  const gone = await w.store.insert("staff", { name: "Sam", active: false });
  for (const [kind, id] of [["staff", gone.id], ["staff", "st_nobody"], ["client", "cl_nobody"], ["client", gone.id]]) {
    await stopped(() => Ops.signIn(w.ctx(), w.store, kind, id), "sign_in");
  }
  assert.deepEqual(await w.store.find("sessions"), []);
});

test("a client session lasts 30 days, used or not", async () => {
  const w = world();
  const { session } = await signedIn(w, "client");
  w.clock.set(T0 + 30 * DAY - 1);
  assert.equal((await Ops.whoIs(w.ctx(), session.token)).kind, "client");
  w.clock.set(T0 + 30 * DAY);
  assert.equal((await Ops.whoIs(w.ctx(), session.token)).kind, "public");
});

test("the staff row is read again every time: switched off, changed or removed counts at once", async () => {
  const w = world();
  const { row, session } = await signedIn(w, "staff", { role: "owner" });
  await w.store.update("staff", row.id, { role: "staff" });
  assert.equal((await Ops.whoIs(w.ctx(), session.token)).staff.role, "staff");
  await w.store.update("staff", row.id, { active: false });
  assert.equal((await Ops.whoIs(w.ctx(), session.token)).kind, "public");
  await w.store.update("staff", row.id, { active: true });
  assert.equal((await Ops.whoIs(w.ctx(), session.token)).kind, "staff");
  await w.store.remove("staff", row.id);
  assert.equal((await Ops.whoIs(w.ctx(), session.token)).kind, "public");
  const client = await signedIn(w, "client");
  await w.store.remove("clients", client.row.id);
  assert.equal((await Ops.whoIs(w.ctx(), client.session.token)).kind, "public");
});

test("a sign-in link or a staff code is not a session", async () => {
  const w = world();
  const ctx = w.ctx();
  const row = await w.store.insert("staff", { name: "Sam" });
  for (const kind of ["sign_in", "staff_code", "other", null]) {
    const { token } = await linked(ctx, "sign_in", { kind, subject_id: row.id, expires_at: T0 + HOUR });
    assert.equal((await Ops.whoIs(ctx, token)).kind, "public");
  }
});

test("a key of one kind opens nothing of another", async () => {
  const w = world();
  const ctx = w.ctx();
  const staff = await signedIn(w, "staff", { role: "owner" });
  const client = await signedIn(w, "client");
  const keys = [];
  for (const kind of Object.keys(KINDS)) {
    const fields = kind === "wait" ? { day: "2027-01-06" } : kind === "sign_in" ? { kind: "sign_in", subject_id: client.row.id, expires_at: T0 + 15 * MINUTE } : { status: "open" };
    keys.push([kind, (await linked(ctx, kind, fields)).token]);
  }
  for (const [kind, token] of keys) assert.equal((await Ops.whoIs(ctx, token)).kind, "public", kind + " used as a session");
  for (const [who, token] of [["staff", staff.session.token], ["client", client.session.token]]) {
    for (const kind of Object.keys(KINDS)) assert.equal(await Ops.byToken(ctx, ctx.store, kind, token), null, who + " session used as " + kind);
  }
  // A row that waits for a staff code, or a session that is running, is no sign-in link, whatever hash is on it.
  for (const kind of ["staff_code", "staff", "client", null]) {
    const { token } = await linked(ctx, "sign_in", { kind, subject_id: staff.row.id, expires_at: T0 + HOUR });
    assert.equal(await Ops.byToken(ctx, ctx.store, "sign_in", token), null, String(kind));
  }
  // The same id on both sides: a staff session never becomes the client with that id, nor the other way round.
  await w.store.insert("clients", { id: staff.row.id, name: "Same id" });
  assert.equal((await Ops.whoIs(ctx, staff.session.token)).client, null);
});

test("signOut ends every session of that person and nobody else's; with sessionId only that one", async () => {
  const w = world();
  const ctx = w.ctx();
  const ana = await signedIn(w, "client");
  const again = await Ops.signIn(ctx, w.store, "client", ana.row.id);
  const third = await Ops.signIn(ctx, w.store, "client", ana.row.id);
  await linked(ctx, "sign_in", { kind: "sign_in", subject_id: ana.row.id, expires_at: T0 + HOUR });
  const ben = await signedIn(w, "client");
  await Ops.signOut(ctx, w.store, { sessionId: (await Ops.whoIs(ctx, third.token)).session.id });
  assert.equal((await Ops.whoIs(ctx, third.token)).kind, "public");
  assert.equal((await Ops.whoIs(ctx, again.token)).kind, "client");
  assert.equal(await w.store.tx((tx) => Ops.signOut(ctx, tx, { subjectId: ana.row.id })), 3);
  assert.equal((await Ops.whoIs(ctx, ana.session.token)).kind, "public");
  assert.equal((await Ops.whoIs(ctx, again.token)).kind, "public");
  assert.equal((await Ops.whoIs(ctx, ben.session.token)).kind, "client");
  await assert.rejects(Ops.signOut(ctx, w.store, {}), /subjectId/);
});

/* ---------- who is a client ---------- */

const asClient = (row) => ({ kind: "client", client: row, session: { id: "ss_x" } });

function findOrMake(w, auth, person, options) {
  const ctx = w.ctx(auth);
  return w.store.tx((tx) => Ops.client(ctx, tx, person, options));
}

test("client: a visitor makes a provisional row, which something confirmed makes real", async () => {
  const w = world();
  const row = await findOrMake(w, PUBLIC, { name: "Ana Diaz", email: " Ana@Example.com ", phone: "(714) 555-0100" });
  assert.equal(row.provisional, true);
  assert.equal(row.email, "Ana@Example.com");
  assert.equal(row.email_lc, "ana@example.com");
  assert.equal(row.phone, "(714) 555-0100");
  assert.equal(row.phone_digits, "17145550100");
  assert.equal(row.marketing_ok, false);
  assert.equal(row.marketing_at, null);
  w.clock.advance(HOUR);
  const real = await w.store.tx((tx) => Ops.settled(w.ctx(), tx, row.id));
  assert.equal(real.provisional, false);
  assert.equal(real.last_visit_at, T0 + HOUR);
  assert.equal(await Ops.settled(w.ctx(), w.store, null), null);
  assert.equal(await Ops.settled(w.ctx(), w.store, "cl_nobody"), null);
});

test("client: a public caller never changes a row that is there", async () => {
  const w = world();
  const before = await w.store.insert("clients", { name: null, email: "ana@example.com", email_lc: "ana@example.com", phone: null, tags: ["vip"], address: null });
  w.clock.advance(HOUR);
  for (const auth of [PUBLIC, SYSTEM, undefined]) {
    const row = await findOrMake(w, auth, { name: "Someone Else", email: "ANA@example.com", phone: "310 555 0199" }, { marketingOk: true });
    assert.deepEqual(row, before);
  }
  assert.deepEqual(await w.store.find("clients"), [before]);
});

test("client: by email when there is one, by phone only when there is none", async () => {
  const w = world();
  const ana = await w.store.insert("clients", { name: "Ana", email: "ana@example.com", email_lc: "ana@example.com", phone: "714 555 0100", phone_digits: "17145550100" });
  assert.equal((await findOrMake(w, PUBLIC, { name: "Ana", phone: "+1 714-555-0100" })).id, ana.id);
  assert.equal((await findOrMake(w, PUBLIC, { name: "Ana", phone: "1 (714) 555 0100" })).id, ana.id);
  const other = await findOrMake(w, PUBLIC, { name: "Ana", email: "other@example.com", phone: "714 555 0100" });
  assert.notEqual(other.id, ana.id, "another email is another client, even with the same phone");
  const abroad = await findOrMake(w, PUBLIC, { name: "Ana", phone: "+71 4555 0100" });
  assert.equal(abroad.phone_digits, "7145550100", "a number written with a plus keeps its own country");
  const error = await stopped(() => findOrMake(w, PUBLIC, { name: "Nobody" }), "bad_request");
  assert.equal(error.field, "client.email");
});

test("client: with a shared phone, a real client comes before a visitor's unfinished try, the oldest first", async () => {
  const w = world();
  await w.store.insert("clients", { name: "Try", phone_digits: "17145550100", provisional: true });
  w.clock.advance(MINUTE);
  const first = await w.store.insert("clients", { name: "Mother", phone_digits: "17145550100" });
  w.clock.advance(MINUTE);
  await w.store.insert("clients", { name: "Son", phone_digits: "17145550100" });
  assert.equal((await findOrMake(w, PUBLIC, { name: "X", phone: "714 555 0100" })).id, first.id);
});

test("client: two first bookings with one email at the same moment make one client", async () => {
  const w = world();
  const person = { name: "Ana", email: "ana@example.com" };
  const rows = await Promise.all([1, 2, 3].map(() => findOrMake(w, PUBLIC, person)));
  assert.equal(new Set(rows.map((row) => row.id)).size, 1);
  // Even if the row appears between looking and adding (the console saving the same email).
  const ben = { name: "Ben", email: "ben@example.com" };
  let hidden = true;
  const existing = await w.store.insert("clients", { name: "Ben", email: ben.email, email_lc: ben.email });
  const found = await w.store.tx((tx) => Ops.client(w.ctx(), Object.assign({}, tx, {
    find: async (...args) => { if (hidden) { hidden = false; return []; } return tx.find(...args); }
  }), ben));
  assert.equal(found.id, existing.id);
});

test("client: yes to reminders counts for a new client, a signed-in client and staff, never for someone else's row", async () => {
  const w = world();
  const fresh = await findOrMake(w, PUBLIC, { name: "Ana", email: "ana@example.com" }, { marketingOk: true });
  assert.equal(fresh.marketing_ok, true);
  assert.equal(fresh.marketing_at, T0);
  assert.equal(fresh.marketing_source, "first booking");
  const ben = await w.store.insert("clients", { name: "Ben", email: "ben@example.com", email_lc: "ben@example.com" });
  assert.equal((await findOrMake(w, PUBLIC, { name: "Ben", email: "ben@example.com" }, { marketingOk: true })).marketing_ok, false);
  const said = await findOrMake(w, asClient(ben), { name: "Ben", email: "ben@example.com" }, { marketingOk: true });
  assert.equal(said.marketing_ok, true);
  assert.equal(said.marketing_source, "account");
  assert.equal((await findOrMake(w, asClient(ben), { name: "Ben" }, { marketingOk: false })).marketing_ok, true, "no tick is not a no");
  const cat = await findOrMake(w, STAFF, { name: "Cat", email: "cat@example.com" }, { marketingOk: true });
  assert.equal(cat.marketing_source, "staff");
  for (const almost of ["true", 1, {}]) assert.equal((await findOrMake(w, PUBLIC, { name: "D", email: "d" + String(almost).length + "@example.com" }, { marketingOk: almost })).marketing_ok, false);
});

test("client: signed in, it is always their own row, and only empty places are filled", async () => {
  const w = world();
  const ana = await w.store.insert("clients", { name: "Ana Diaz", email: "ana@example.com", email_lc: "ana@example.com" });
  await w.store.insert("clients", { name: "Ben", email: "ben@example.com", email_lc: "ben@example.com" });
  const row = await findOrMake(w, asClient(ana), { name: "Ben", email: "ben@example.com", phone: "714 555 0100" });
  assert.equal(row.id, ana.id);
  assert.equal(row.name, "Ana Diaz");
  assert.equal(row.email, "ana@example.com");
  assert.equal(row.phone_digits, "17145550100");
  assert.equal((await findOrMake(w, asClient(ana), { name: "X", phone: "310 555 0100" })).phone_digits, "17145550100");
  await stopped(() => findOrMake(w, asClient({ id: "cl_gone" }), { name: "X" }), "sign_in");
});

test("client: staff make real clients, with as little as a name, and fill empty places only", async () => {
  const w = world();
  const walkIn = await findOrMake(w, STAFF, { name: "Walk-in" });
  assert.equal(walkIn.provisional, false);
  const ana = await w.store.insert("clients", { name: "Ana", phone: "714 555 0100", phone_digits: "17145550100" });
  assert.equal((await findOrMake(w, STAFF, { name: "Anna", phone: "7145550100" })).name, "Ana");
  const mail = await w.store.insert("clients", { email: "ben@example.com", email_lc: "ben@example.com" });
  const filled = await findOrMake(w, OWNER, { name: "Ben", email: "ben@example.com", phone: "310 555 0100" });
  assert.equal(filled.id, mail.id);
  assert.equal(filled.name, "Ben");
  assert.equal(filled.phone_digits, "13105550100");
  assert.notEqual(ana.id, mail.id);
});

/* ---------- what the engine plans with ---------- */

test("state: active reservations that overlap, of the resources asked for, without the booking being moved", async () => {
  const w = world();
  const from = T0;
  const to = T0 + 2 * HOUR;
  const add = (start, end, more) => w.store.insert("reservations", Object.assign({ resource_id: "ana", start_at: start, end_at: end, booking_id: "bk_a", capacity: 9, exclusive: false }, more));
  await add(from, from + HOUR);
  await add(from - HOUR, from); // ends as the range starts
  await add(to, to + HOUR); // starts as it ends
  await add(from - HOUR, to + HOUR, { booking_id: null, kind: "block" });
  await add(from, to, { active: false });
  await add(from, to, { resource_id: "ben" });
  await add(from + HOUR, to, { booking_id: "bk_moving" });
  const ctx = w.ctx();
  const seen = await Ops.state(ctx, w.store, { resourceIds: ["ana"], from, to, except: "bk_moving" });
  assert.deepEqual(Object.keys(seen).sort(), ["live_queue", "orders", "reservations", "stock"]);
  assert.deepEqual(seen.reservations.map((row) => row.start_at).sort((a, b) => a - b), [from - HOUR, from]);
  assert.deepEqual(Object.keys(seen.reservations[0]).sort(), ["capacity", "end_at", "resource_id", "start_at", "units"]);
  assert.equal((await Ops.state(ctx, w.store, { resourceIds: ["ana"], from, to })).reservations.length, 3);
  assert.deepEqual((await Ops.state(ctx, w.store, { resourceIds: [], from, to })).reservations, []);
  assert.deepEqual((await Ops.state(ctx, w.store, {})).reservations, []);
  assert.deepEqual((await Ops.state(ctx, w.store)).orders, []);
});

test("state: the orders in the kitchen, and pending ones only while they hold their place", async () => {
  const w = world();
  const add = (number, fields) => w.store.insert("orders", Object.assign({ number, pickup_at: T0 + HOUR, day: "2027-01-05" }, fields));
  await add(1, { status: "received" });
  await add(2, { status: "making" });
  await add(3, { status: "ready" });
  await add(4, { status: "pending", hold_until: T0 });
  await add(5, { status: "pending", hold_until: T0 - 1 });
  await add(6, { status: "pending" });
  await add(7, { status: "picked_up" });
  await add(8, { status: "cancelled" });
  await add(9, { status: "expired" });
  await add(10, { status: "received", pickup_at: T0 - 1 });
  await add(11, { status: "received", pickup_at: T0 + 2 * HOUR });
  const seen = await Ops.state(w.ctx(), w.store, { resourceIds: [], from: T0, to: T0 + 2 * HOUR });
  assert.deepEqual(seen.orders.map((row) => row.number).sort(), [1, 2, 3, 4]);
  assert.deepEqual(Object.keys(seen.orders[0]).sort(), ["number", "pickup_at", "status"]);
});

test("state: stock, and when what is sold out is back", async () => {
  const w = world();
  const at = (hour, minute, day) => Date.UTC(2027, 0, day || 5, hour + 8, minute || 0); // Los Angeles is 8 hours behind in January
  await w.store.insert("stock", { id: "concha", left: 0 });
  await w.store.insert("stock", { id: "rolls", left: 5, sold_out: true });
  await w.store.insert("stock", { id: "pomade", left: 0 });
  await w.store.insert("stock", { id: "torta", left: 4, next_at: at(18) });
  const read = async () => (await Ops.state(w.ctx(), w.store, {})).stock;
  assert.deepEqual(await read(), {
    concha: { left: 0, sold_out: false, next_at: at(14) }, // it is 10 AM: the 2 PM batch
    rolls: { left: 5, sold_out: true, next_at: at(11, 30) }, // a pool is back with the first item in it
    pomade: { left: 0, sold_out: false, next_at: null }, // nothing says when
    torta: { left: 4, sold_out: false, next_at: at(18) }
  });
  w.clock.set(at(14));
  assert.equal((await read()).concha.next_at, at(7, 0, 6), "tomorrow morning");
  w.clock.set(at(20, 0, 8)); // Friday evening. The shop is closed at the weekend.
  assert.equal((await read()).concha.next_at, at(7, 0, 11));
  await w.store.update("stock", "concha", { next_at: at(9, 0, 9) });
  assert.equal((await read()).concha.next_at, at(9, 0, 9), "a time set by hand comes first");
  w.clock.set(at(9, 0, 9));
  assert.equal((await read()).concha.next_at, at(7, 0, 11), "but not once it has passed");
  await w.store.update("stock", "concha", { left: 6, next_at: null });
  assert.equal((await read()).concha.next_at, null);
});

test("state: the live line of the shop", async () => {
  const w = world();
  assert.equal((await Ops.state(w.ctx(), w.store, {})).live_queue, null);
  const line = { paused: false, entries: [{ id: "a", lane: "paid" }] };
  if (await w.store.get("shops", "test-shop")) await w.store.update("shops", "test-shop", { live_queue: line });
  else await w.store.insert("shops", { id: "test-shop", live_queue: line });
  assert.deepEqual((await Ops.state(w.ctx(), w.store, {})).live_queue, line);
});

/* ---------- the same request twice ---------- */

test("idem: the first time nothing, the same again the row, other arguments a conflict", async () => {
  const w = world();
  const ctx = w.ctx();
  const key = "3f2504e0-4f89-41d3-9a0c-0305e82c3301";
  const args = { lines: [{ id: "skin-fade", qty: 1 }], client: { name: "Ana", email: "ana@example.com" }, idem: key };
  const first = await Ops.idem(ctx, w.store, "bookings", key, args);
  assert.equal(first.row, null);
  assert.equal(first.hash, await ctx.hash(key));
  assert.ok(!first.argsHash.includes("ana"));
  const row = await w.store.insert("bookings", { idem: first.hash, idem_args: first.argsHash });
  assert.deepEqual((await Ops.idem(ctx, w.store, "bookings", key, args)).row, row);
  const reordered = { idem: key, client: { email: "ana@example.com", name: "Ana", phone: undefined }, note: null, lines: [{ qty: 1, id: "skin-fade" }] };
  assert.deepEqual((await Ops.idem(ctx, w.store, "bookings", key, reordered)).row, row, "another order of the same fields is the same request");
  for (const change of [{ lines: [{ id: "skin-fade", qty: 2 }] }, { note: "" }, { client: { name: "Ana", email: "ben@example.com" } }, { extra: false }]) {
    const error = await stopped(() => Ops.idem(ctx, w.store, "bookings", key, Object.assign({}, args, change)), "conflict");
    assert.equal(error.field, "idem");
  }
  assert.equal((await Ops.idem(ctx, w.store, "orders", key, args)).row, null, "each table has its own");
  assert.equal((await Ops.idem(ctx, w.store, "bookings", "3f2504e0-4f89-41d3-9a0c-0305e82c3302", args)).row, null);
});

test("idem: without a key nothing is looked up, so two requests that forgot theirs are never taken for one", async () => {
  const w = world();
  for (const key of [undefined, null, "", 5]) await assert.rejects(Ops.idem(w.ctx(), w.store, "bookings", key, {}), /needs the key/);
});

test("idem: the order inside a list matters", async () => {
  const w = world();
  const hash = async (lines) => (await Ops.idem(w.ctx(), w.store, "bookings", "k", { lines })).argsHash;
  assert.notEqual(await hash(["a", "b"]), await hash(["b", "a"]));
  assert.notEqual(await hash(["a,b"]), await hash(["a", "b"]));
  assert.notEqual(await hash([1]), await hash(["1"]));
});

/* ---------- hooks and the sweep ---------- */

test("hooks are kept by kind and subject, in order", () => {
  const one = () => 1;
  const two = () => 2;
  const before = Ops.hooks("paid", "purchase").length;
  Ops.onPaid("purchase", one);
  Ops.onPaid("purchase", two);
  Ops.onFailed("booking", one);
  Ops.onExpired("order", one);
  Ops.onRefunded("order", two);
  assert.deepEqual(Ops.hooks("paid", "purchase").slice(before), [one, two]);
  assert.ok(Ops.hooks("failed", "booking").includes(one));
  assert.ok(Ops.hooks("expired", "order").includes(one));
  assert.ok(Ops.hooks("refunded", "order").includes(two));
  assert.ok(!Ops.hooks("failed", "order").includes(one));
  Ops.hooks("paid", "purchase").push(() => 3);
  assert.equal(Ops.hooks("paid", "purchase").length, before + 2, "the list that comes back is a copy");
  assert.throws(() => Ops.onPaid("bookings", one), /not bookings/);
  assert.throws(() => Ops.onPaid("booking"), /function/);
  assert.throws(() => Ops.hooks("done", "booking"), /no hook/);
});

test("the sweep's steps come back in order, each name once", () => {
  const fn = async () => 0;
  Ops.onSweep("test.late", 9000, fn);
  Ops.onSweep("test.early", -5, fn);
  Ops.onSweep("test.middle", 10.5, fn);
  const names = Ops.sweepSteps().map((step) => step.name).filter((name) => name.startsWith("test."));
  assert.deepEqual(names, ["test.early", "test.middle", "test.late"]);
  assert.deepEqual(Object.keys(Ops.sweepSteps()[0]).sort(), ["fn", "name", "order"]);
  assert.throws(() => Ops.onSweep("test.late", 1, fn), /twice/);
  assert.throws(() => Ops.onSweep("test.x", "1", fn), /number/);
});

test("the places the other files fill are there", () => {
  assert.equal(typeof Ops.pay, "object");
  assert.equal(typeof Ops.value, "object");
});

/* ---------- views ---------- */

/* What JSON columns really hold, each with something extra inside that no view may let out. */
const JSON_SAMPLES = {
  contact: { name: "Ana Diaz", email: "ana.diaz@example.com", phone: "714 555 0142" },
  lines: [{ id: "skin-fade", qty: 1, options: ["beard"], variants: { size: "suv" }, note: "line note" }],
  quote: {
    ok: true, kind: "booking", minutes: 45, days: null, subtotalCents: 4500, discountCents: 0, discountLabel: null, taxCents: 0, tipCents: 0, totalCents: 4500,
    giftCents: 0, creditUsed: { serviceId: "skin-fade", count: 1, membership: "LEAK" }, dueNowCents: 2250, holdCents: 0, holdWhen: null, holdAt: null, dueLaterCents: 2250, balanceAt: null,
    lines: [{ id: "skin-fade", name: "Skin fade", qty: 1, unitCents: 4500, totalCents: 4500, minutes: 45, options: [{ id: "beard", name: "Beard", cents: 1000, cost: "LEAK" }], variants: [{ id: "size", choice: "suv", name: "SUV", cents: 0, x: "LEAK" }], note: "line note", cost: "LEAK" }],
    policy: { type: "deposit", depositCents: 2250, holdCents: 0, cancelHours: 24, cancelBy: T0, lateFeeCents: 2250, noShowFeeCents: 2250, needsCard: true, sentences: { now: "n", later: "l", cancel: "c", staff: "LEAK" }, x: "LEAK" }
  },
  answers: { plate: "7ABC123" },
  address: { line1: "1 Main St", city: "Torrance", postal: "90501" },
  vehicle: { id: "vh_a", year: 2021, make: "Honda", model: "Civic", color: "blue", plate: "7ABC123", size: "sedan", paintCode: "B1" },
  detail: { amountCents: 5000, serviceId: "skin-fade", design: "plain", message: "Enjoy", to: { name: "Ben", email: "ben@example.com", phone: "LEAK" }, from: { name: "Ana", email: "ana.diaz@example.com" }, lines: [{ id: "concha", qty: 2 }] },
  item: { id: "concha", name: "Concha", options: [] },
  recipient: { name: "Ben", email: "ben@example.com" },
  prefs: { "no-scent": true },
  tags: ["vip"], extras: [{ id: "x", name: "Extra", cents: 500 }], visit_data: { found: "worn pads" }, consent: { how: "form" }, data: { cents: 100 }
};

/* A row with every column of its table filled with something that can be found again. */
function markedRow(table, patch) {
  const row = {};
  Object.entries(Tables.fields(table)).forEach(([field, type], at) => {
    if (type === "text") row[field] = "MARK-" + field;
    else if (type === "int" || type === "num") row[field] = 7000 + at;
    else if (type === "time") row[field] = T0 + at;
    else if (type === "date") row[field] = "2027-01-05";
    else if (type === "bool") row[field] = true;
    else {
      const sample = JSON_SAMPLES[field] || { value: 1 };
      row[field] = Array.isArray(sample) ? sample : Object.assign({}, sample, ["answers", "prefs", "visit_data", "consent", "data"].includes(field) ? {} : { inside: "LEAK" });
    }
  });
  return Object.assign(row, patch);
}

const BOOKING_PUBLIC = ["ref", "status", "mode", "start", "end", "resourceId", "resourceName", "partySize", "lines", "quote", "contact", "address", "answers", "vehicle", "paid", "due", "fee"];
const ORDER_PUBLIC = ["number", "status", "pickupAt", "readyAt", "asap", "note", "lines", "quote", "contact", "paid", "due"];
const PURCHASE_PUBLIC = ["kind", "status", "detail", "quote", "contact", "paid", "due"];
const PAYMENT_PUBLIC = ["id", "kind", "mode", "status", "amountCents", "tipCents", "refundedCents", "currency", "dueAt", "settledAt", "card"];
const CLIENT_OWN = ["name", "firstName", "email", "phone", "address", "prefs", "marketingOk"];
const VOUCHER_PUBLIC = ["kind", "hint", "status", "serviceId", "serviceName", "item", "usesLeft", "expiresAt", "code", "shown", "balanceCents"];
const VOUCHER_CLIENT = VOUCHER_PUBLIC.concat(["id", "initialCents", "perDay", "design", "lastUsedAt", "createdAt"]);
const CAR = ["year", "make", "model", "color", "plate", "size", "paintCode"];
const WAIT_PUBLIC = ["status", "date", "resourceId", "partySize", "toldAt", "resourceName", "lines", "contact"];
const STAMPS = ["sample", "createdAt", "updatedAt"];

/* The exact names of every view. A view that is null for an audience says so. */
const VIEWS = {
  booking: {
    table: "bookings", public: BOOKING_PUBLIC, client: BOOKING_PUBLIC.concat(["id", "receipts"]),
    staff: BOOKING_PUBLIC.concat(["id", "receipts", "clientId", "vehicleId", "cardId", "zone", "note", "source", "extras", "visitNotes", "visitData", "holdUntil", "agreedAt",
      "holdAt", "balanceAt", "cancelledAt", "cancelReason", "cancelledBy", "feeDone", "moves", "repeatOf"], STAMPS)
  },
  order: {
    table: "orders", public: ORDER_PUBLIC, client: ORDER_PUBLIC.concat(["id", "day", "receipts"]),
    staff: ORDER_PUBLIC.concat(["id", "day", "receipts", "clientId", "source", "holdUntil", "startedAt", "doneAt", "cancelledAt", "cancelReason"], STAMPS)
  },
  purchase: {
    table: "purchases", public: PURCHASE_PUBLIC, client: PURCHASE_PUBLIC.concat(["id", "receipts", "createdAt"]),
    staff: PURCHASE_PUBLIC.concat(["id", "receipts", "clientId", "holdUntil"], STAMPS)
  },
  payment: {
    table: "payments", public: PAYMENT_PUBLIC, client: PAYMENT_PUBLIC.concat(["waived", "createdAt"]),
    staff: PAYMENT_PUBLIC.concat(["waived", "clientId", "bookingId", "orderId", "purchaseId", "voucherId", "cardId", "capturedCents", "lapsesAt", "failureCode", "failureMessage",
      "tries", "disputed", "offSession", "byStaff"], STAMPS)
  },
  client: {
    table: "clients", public: null, client: CLIENT_OWN,
    staff: CLIENT_OWN.concat(["id", "summary", "tags", "marketingAt", "marketingSource", "lastVisitAt", "provisional"], STAMPS)
  },
  voucher: {
    table: "vouchers", public: VOUCHER_PUBLIC, client: VOUCHER_CLIENT,
    staff: VOUCHER_CLIENT.concat(["recipient", "clientId", "purchaseId", "membershipId", "message", "deliverAt", "deliveredAt", "sample", "updatedAt"])
  },
  card: {
    table: "cards", public: ["brand", "last4"], client: ["brand", "last4", "id", "expMonth", "expYear", "isDefault"],
    staff: ["brand", "last4", "id", "expMonth", "expYear", "isDefault", "clientId", "createdAt"]
  },
  photo: {
    table: "photos", public: ["url", "kind", "width", "height", "caption"], client: ["url", "kind", "width", "height", "caption", "id", "bookingId", "createdAt"],
    staff: ["url", "kind", "width", "height", "caption", "id", "bookingId", "createdAt", "clientId", "vehicleId", "toClient", "public", "publicCaption", "consent", "byStaff"]
  },
  message: {
    table: "messages", public: null, client: null,
    staff: ["id", "channel", "template", "status", "error", "tries", "sendAfter", "sentAt", "bookingId", "orderId", "purchaseId", "paymentId", "clientId", "sample", "createdAt", "to", "subject", "text"]
  },
  vehicle: { table: "vehicles", public: CAR, client: CAR.concat(["id"]), staff: CAR.concat(["id", "clientId", "note", "data", "createdAt"]) },
  wait: { table: "waits", public: WAIT_PUBLIC, client: WAIT_PUBLIC.concat(["id"]), staff: WAIT_PUBLIC.concat(["id", "clientId", "zone"], STAMPS) },
  staff: { table: "staff", public: null, client: null, staff: ["id", "name", "firstName", "email", "role", "resourceId", "active"] }
};

// Columns that never leave, for anyone: hashes, keys for sending twice, versions, addresses in storage, and the provider's ids.
const NEVER = ["shop_id", "manage_hash", "token_hash", "code_hash", "idem", "idem_args", "ip_hash", "link_v", "intent_id", "charge_id", "pm", "customer_id", "path",
  "public_path", "email_lc", "phone_digits", "once", "session_id"];

test("views: the exact names each audience gets, and nothing from any other column", () => {
  const w = world();
  assert.deepEqual(Object.keys(Ops.view).sort(), Object.keys(VIEWS).concat("quote").sort());
  for (const [name, wanted] of Object.entries(VIEWS)) {
    const row = markedRow(wanted.table);
    const before = JSON.stringify(row);
    for (const audience of ["public", "client", "staff"]) {
      const view = Ops.view[name](row, audience, { config: w.config });
      const label = name + " for " + audience;
      if (wanted[audience] === null) {
        assert.equal(view, null, label);
        continue;
      }
      assert.deepEqual(Object.keys(view).sort(), wanted[audience].slice().sort(), label);
      const text = JSON.stringify(view);
      assert.ok(!text.includes("LEAK"), label + ": something from inside a JSON column that is not on the list");
      for (const field of NEVER) assert.ok(!text.includes("MARK-" + field + '"'), label + " holds " + field);
      for (const value of Object.values(view)) assert.notEqual(value, undefined, label);
    }
    assert.equal(JSON.stringify(row), before, name + ": the row is not changed");
    assert.equal(Ops.view[name](null, "staff", {}), null);
    assert.throws(() => Ops.view[name](row, "everyone"), /no audience/);
    assert.throws(() => Ops.view[name](row), /no audience/);
  }
});

test("views: what a token holder must not see of a booking", () => {
  const w = world();
  const text = JSON.stringify(Ops.view.booking(markedRow("bookings"), "public", { config: w.config, payments: [] }));
  for (const field of ["client_id", "note", "visit_notes", "cancelled_by", "cancel_reason", "card_id", "vehicle_id", "id"]) assert.ok(!text.includes("MARK-" + field + '"'), field);
  for (const words of ["worn pads", "Diaz", "ana.diaz", "0142"]) assert.ok(!text.includes(words), words);
});

test("views: contact is masked for a token holder and whole for the client and the staff", () => {
  const row = markedRow("bookings");
  assert.deepEqual(Ops.view.booking(row, "public").contact, { firstName: "Ana", email: "a***@example.com", phone: "*** 42" });
  const full = { name: "Ana Diaz", firstName: "Ana", email: "ana.diaz@example.com", phone: "714 555 0142" };
  assert.deepEqual(Ops.view.booking(row, "client").contact, full);
  assert.deepEqual(Ops.view.booking(row, "staff").contact, full);
  assert.deepEqual(Ops.view.booking(markedRow("bookings", { contact: { name: "Ana" } }), "public").contact, { firstName: "Ana", email: null, phone: null });
  assert.equal(Ops.view.booking(markedRow("bookings", { contact: null }), "public").contact, null);
  assert.equal(Ops.maskEmail("@example.com"), null);
  assert.equal(Ops.maskPhone("12"), null);
});

test("views: a booking's names, lines, money and receipts", () => {
  const w = world();
  const row = markedRow("bookings", { resource_id: "ana" });
  const paid = markedRow("payments", { id: "py_a", status: "succeeded", mode: "pay", kind: "deposit", amount_cents: 2250, captured_cents: 2250, refunded_cents: 0, waived: false });
  const failed = Object.assign({}, paid, { id: "py_b", status: "failed" });
  const saved = Object.assign({}, paid, { id: "py_c", mode: "setup" });
  const view = Ops.view.booking(row, "client", { config: w.config, payments: [paid, failed, saved] });
  assert.equal(view.resourceName, "Ana");
  assert.equal(view.lines[0].name, "Skin fade");
  assert.deepEqual(view.lines[0].options, [{ id: "beard", name: "Beard", cents: 1000 }]);
  assert.equal(view.quote.totalCents, 4500);
  assert.deepEqual(view.quote.policy.sentences, { now: "n", later: "l", cancel: "c" });
  assert.equal(typeof view.paid, "number");
  assert.equal(typeof view.due, "number");
  assert.deepEqual(view.receipts.map((entry) => entry.id), ["py_a"]);
  assert.deepEqual(view.receipts[0].card, { brand: "MARK-card_brand", last4: "MARK-card_last4" });
  const bare = Ops.view.booking(markedRow("bookings", { quote: null }), "public");
  assert.equal(bare.quote, null);
  assert.equal(bare.paid, null, "without the payments the money is not known, and says so");
  assert.deepEqual(bare.lines, [{ id: "skin-fade", qty: 1, note: "line note", options: ["beard"], variants: { size: "suv" } }]);
});

test("views: a quote says what came off, one by one, and what a credit paid", () => {
  const cuts = [{ kind: "bundle", id: "dozen", label: "A dozen", cents: 300, on: "inside" }, { kind: "code", id: "FIRST10", label: "FIRST10", cents: 200 }];
  const quote = { kind: "booking", subtotalCents: 5000, discountCents: 500, discountLabel: "A dozen and FIRST10", discounts: cuts, totalCents: 4500, creditCents: 4000, creditUsed: { serviceId: "skin-fade", count: 1, source: "plan", lot: "inside" }, dueNowCents: 500 };
  const view = Ops.view.quote(quote);
  assert.deepEqual(view.discounts, [{ kind: "bundle", id: "dozen", label: "A dozen", cents: 300 }, { kind: "code", id: "FIRST10", label: "FIRST10", cents: 200 }]);
  assert.equal(view.creditCents, 4000);
  assert.deepEqual(view.creditUsed, { serviceId: "skin-fade", count: 1, source: "plan" });
  assert.deepEqual(Ops.view.quote({ discountCents: 700, discounts: cuts }).discounts, [], "a list from before the price changed is not shown next to the new sum");
  assert.deepEqual(Ops.view.quote({ discountCents: 0 }).discounts, []);
  assert.equal(Ops.view.quote({ discountCents: 0 }).creditUsed, null);
  assert.deepEqual(Ops.view.booking(markedRow("bookings", { quote }), "public").quote.discounts, view.discounts);
});

test("views: a gift card's balance and code go only to whoever holds the code", () => {
  const w = world();
  const row = markedRow("vouchers", { service_id: "skin-fade" });
  const hint = Ops.view.voucher(row, "public", { config: w.config });
  assert.equal(hint.balanceCents, null);
  assert.equal(hint.code, null);
  assert.equal(hint.shown, null);
  assert.equal(hint.hint, "MARK-code_hint");
  assert.equal(hint.usesLeft, null, "what is left is only for whoever has the code");
  assert.equal(hint.status, null, "and so is whether it was used");
  assert.equal(hint.serviceName, "Skin fade");
  const held = Ops.view.voucher(row, "public", { config: w.config, code: { code: "C", shown: "S-C", hash: "HASH", hint: "h" } });
  assert.equal(held.balanceCents, row.balance_cents);
  assert.equal(held.code, "C");
  assert.equal(held.usesLeft, row.uses_left);
  assert.equal(held.status, row.status);
  assert.equal(held.shown, "S-C");
  assert.ok(!JSON.stringify(held).includes("HASH"));
  assert.equal(Ops.view.voucher(row, "staff").code, null);
});

test("views: a photo is seen only by whom it was shared with", () => {
  const row = markedRow("photos", { public: false, to_client: false });
  assert.equal(Ops.view.photo(row, "public"), null);
  assert.equal(Ops.view.photo(row, "client"), null);
  assert.equal(Ops.view.photo(row, "staff").id, "MARK-id");
  const shared = Ops.view.photo(markedRow("photos"), "public", { url: "https://files.example/1" });
  assert.equal(shared.url, "https://files.example/1");
  assert.equal(shared.caption, "MARK-public_caption", "the staff's own caption stays inside");
  assert.equal(Ops.view.photo(markedRow("photos", { public_caption: null }), "public").caption, null);
});

test("views: a gift's giver sees the email of the other person masked", () => {
  const row = markedRow("purchases", { kind: "gift" });
  assert.deepEqual(Ops.view.purchase(row, "public").detail.to, { name: "Ben", email: "b***@example.com" });
  assert.deepEqual(Ops.view.purchase(row, "staff").detail.to, { name: "Ben", email: "ben@example.com" });
});

test("views: a message shows a masked recipient, and only the words it is given", () => {
  const row = markedRow("messages", { channel: "email", to_email: "ana@example.com", to_phone: "714 555 0142" });
  assert.equal(Ops.view.message(row, "staff").to, "a***@example.com");
  assert.equal(Ops.view.message(row, "staff").text, null);
  assert.equal(Ops.view.message(Object.assign({}, row, { channel: "sms" }), "staff").to, "*** 42");
  assert.equal(Ops.view.message(row, "staff", { text: { subject: "S", text: "T" } }).text, "T");
});

/* ---------- messages ---------- */

/* A shop with one confirmed booking, its deposit and its client. */
async function booked(options, fields) {
  const w = world(options);
  const ctx = w.ctx(PUBLIC);
  const client = await w.store.insert("clients", { name: "Client Book Name", email: "book@example.com", email_lc: "book@example.com", phone: "310 555 0100" });
  const quote = Engine.quote(w.config, { kind: "booking", lines: [{ id: "skin-fade", qty: 1 }] }, { nowMs: T0 });
  assert.equal(quote.ok, true, JSON.stringify(quote));
  const booking = await w.store.insert("bookings", Object.assign({
    id: ctx.id("bk"), ref: "A1B2", client_id: client.id, status: "confirmed", mode: "appointment", start_at: T0 + 2 * DAY, end_at: T0 + 2 * DAY + 45 * MINUTE,
    resource_id: "ana", lines: [{ id: "skin-fade", qty: 1, note: "typed line note" }], quote, contact: { name: "Ana Diaz", email: "ana@example.com", phone: "714 555 0142" },
    note: "private customer note", answers: { allergies: "nuts" }, visit_notes: "visit note", visit_data: { found: "worn" }
  }, fields));
  return Object.assign(w, { booking, client, ctx: (auth, patch) => ctx && Ops.context(Object.assign({
    config: w.config, store: w.store, now: w.clock.now, auth, ip: "203.0.113.7", siteUrl: "https://shop.example/", linkKey: LINK_KEY, log: (line) => w.logs.push(line)
  }, patch)) });
}

const DEPOSIT_POLICY = { type: "deposit", depositCents: 2000, cancelHours: 24, lateFee: "deposit", noShow: "deposit" };

test("say: the row holds ids and small facts, never words, a link or a code", async () => {
  const w = await booked();
  const ctx = w.ctx(PUBLIC);
  const voucher = { id: "vc_" + "a".repeat(20) };
  const code = await Ops.voucherCode(ctx, voucher);
  const { token } = await Ops.token(ctx, "manage", w.booking);
  const row = await w.store.tx((tx) => Ops.say(ctx, tx, "receipt", { booking_id: w.booking.id }, {
    data: {
      cents: 2250, reason: "fee_late_cancel", service: "skin-fade", day: "2027-01-05", when: T0, late: true, wait_id: null, sessionId: "ss_" + "b".repeat(20),
      note: "Please ring twice", code: code.code, shown: code.shown, digits: "482913", token, url: "https://shop.example/#m=" + token, email: "ana@example.com",
      deep: { cents: 5 }, list: [1], half: 1.5, long: "a".repeat(61)
    }
  }));
  assert.deepEqual(row.data, { cents: 2250, reason: "fee_late_cancel", service: "skin-fade", day: "2027-01-05", when: T0, late: true, sessionId: "ss_" + "b".repeat(20) });
  assert.equal(row.template, "receipt");
  assert.equal(row.booking_id, w.booking.id);
  assert.equal(row.status, "queued");
  assert.equal(row.send_after, T0);
  assert.equal(row.sample, false);
  const stored = JSON.stringify(await w.store.find("messages"));
  for (const secret of [code.code, code.shown, "482913", token, "https:", "ring twice"]) assert.ok(!stored.includes(secret), secret);
  assert.equal(w.logs.length, 11, "each thing left out is in the log");
  assert.ok(!JSON.stringify(w.logs).includes("ring twice"), "by name, not by what it said");
  await assert.rejects(Ops.say(ctx, w.store, "receipt", { bookingId: w.booking.id }), /no id called bookingId/);
});

test("say: to the contact on the booking, not to the client book", async () => {
  const w = await booked();
  const ctx = w.ctx(PUBLIC);
  const row = await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id, client_id: w.client.id });
  assert.equal(row.to_email, "ana@example.com");
  assert.equal(row.to_phone, "714 555 0142");
  const viaPayment = await w.store.insert("payments", { booking_id: w.booking.id, kind: "deposit" });
  assert.equal((await Ops.say(ctx, w.store, "receipt", { payment_id: viaPayment.id })).to_email, "ana@example.com");
  assert.equal((await Ops.say(ctx, w.store, "email_changed", { client_id: w.client.id }, { to: { email: "old@example.com" } })).to_email, "old@example.com");
  assert.equal((await Ops.say(ctx, w.store, "email_changed", { client_id: w.client.id }, { to: "old@example.com" })).to_phone, null);
  assert.equal((await Ops.say(ctx, w.store, "come_back", { client_id: w.client.id })).to_email, "book@example.com");
  const nobody = await w.store.insert("bookings", { contact: { name: "Walk-in" } });
  assert.equal(await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: nobody.id }), null, "no way to reach them, no message");
});

test("say: once, whatever happens at the same time; later, when asked; sample stays sample", async () => {
  const w = await booked();
  const ctx = w.ctx(PUBLIC);
  const send = () => w.store.tx((tx) => Ops.say(ctx, tx, "booking_reminder", { booking_id: w.booking.id }, { once: "reminder:" + w.booking.id, sendAfter: T0 + DAY }));
  const rows = await Promise.all([send(), send(), send()]);
  assert.equal(rows.filter(Boolean).length, 1);
  assert.equal(rows.find(Boolean).send_after, T0 + DAY);
  // The other one appears between looking and adding.
  const late = await w.store.tx((tx) => Ops.say(ctx, Object.assign({}, tx, { find: async () => [] }), "booking_reminder", { booking_id: w.booking.id }, { once: "reminder:" + w.booking.id }));
  assert.equal(late, null);
  const pretend = await w.store.insert("bookings", { sample: true, contact: { name: "Sam", email: "sam@example.com" } });
  assert.equal((await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: pretend.id })).sample, true);
});

test("say: the owner's alerts: trouble always, everyday news as chosen, nothing without an address", async () => {
  const w = await booked();
  const alert = (what, ctx) => Ops.say(ctx || w.ctx(PUBLIC), w.store, "owner_alert", { booking_id: w.booking.id }, { data: { what } });
  assert.equal((await alert("booking")).to_email, "owner@example.com");
  assert.ok(await alert("move"), "goes with bookings");
  assert.equal(await alert("order"), null, "not chosen");
  assert.equal(await alert("cancel"), null);
  assert.ok(await alert("dispute"));
  assert.ok(await alert("hold_failed"));
  assert.ok(await alert("change"), "how many are coming goes with bookings");
  const orders = w.ctx(PUBLIC, { config: Object.assign({}, w.config, { alerts: { email: "owner@example.com", on: ["order"] } }) });
  assert.equal(await alert("change", orders), null, "a shop that did not ask for bookings is not told");
  const silent = w.ctx(PUBLIC, { config: Object.assign({}, w.config, { alerts: { email: null, on: ["booking"] } }) });
  assert.equal(await alert("dispute", silent), null);
});

test("compose: a confirmation with its link derived again", async () => {
  const w = await booked({ shop: { address: { line1: "12 Main St", city: "Torrance", region: "CA", postal: "90501" }, policy: DEPOSIT_POLICY } });
  const ctx = w.ctx(PUBLIC);
  const row = await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id });
  const words = await Ops.compose(ctx, row);
  assert.deepEqual(Object.keys(words).sort(), ["channel", "subject", "text", "to"]);
  assert.equal(words.channel, "email");
  assert.equal(words.to, "ana@example.com");
  const { token } = await Ops.token(ctx, "manage", w.booking);
  assert.ok(words.text.includes("https://shop.example/account.html#m=" + token), words.text);
  for (const part of ["Hi Ana,", "A1B2", "With: Ana", "12 Main St", "Skin fade", "Total: $45", "Paid: $20", "Left to pay: $25", "Health form", "Thu, Jan 7"]) assert.ok(words.text.includes(part), part + " in " + words.text);
  for (const secret of ["private customer", "nuts", "visit note", "worn", "typed line note", "Client Book"]) assert.ok(!words.text.includes(secret), secret);
  assert.ok(!words.subject.includes("Skin fade"));
  const payment = await w.store.insert("payments", { booking_id: w.booking.id, kind: "deposit", amount_cents: 2000 });
  const both = await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id, payment_id: payment.id });
  assert.ok((await Ops.compose(ctx, both)).text.includes("Total: $45"), "the whole bill, also when it came with a payment");
  plainWords(words.text + words.subject);
  await w.store.insert("form_answers", { booking_id: w.booking.id, form_id: "intake" });
  assert.ok(!(await Ops.compose(ctx, row)).text.includes("Health form"), "a form that is filled in is not asked for again");
});

/* The rows under "Money:" as { label: cents }. */
function billOf(text) {
  const rows = /^Money:\n((?: {2}.+\n)+)/m.exec(text);
  return Object.fromEntries((rows ? rows[1].trim().split(/\n\s*/) : []).map((row) => [row.slice(0, row.lastIndexOf(": ")), Math.round(Number(row.slice(row.lastIndexOf(": ") + 2).replace(/[$,]/g, "")) * 100)]));
}

test("compose: the bill explains every step: each discount by its name, the credit, the gift card, what is paid, left and held", async () => {
  const write = async (quote, payments, more) => {
    const w = await booked({}, Object.assign({ quote: Object.assign({ lines: [{ id: "skin-fade", name: "Skin fade", qty: 1 }], policy: {} }, quote) }, more));
    for (const row of payments) await w.store.insert("payments", Object.assign({ booking_id: w.booking.id, status: "succeeded", mode: "pay" }, row));
    const ctx = w.ctx(PUBLIC);
    return (await Ops.compose(ctx, await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id }))).text;
  };
  const cuts = { discountCents: 1500, discountLabel: "Early bird and FIRST10", discounts: [{ kind: "deal", id: "early", label: "Early bird", cents: 1000 }, { kind: "code", id: "FIRST10", label: "FIRST10", cents: 500 }] };
  assert.deepEqual(billOf(await write(Object.assign({ subtotalCents: 10000, totalCents: 8500, dueNowCents: 4000, dueLaterCents: 2000, giftCents: 2500 }, cuts), [{ kind: "deposit", amount_cents: 4000, captured_cents: 4000 }])),
    { Subtotal: 10000, "Early bird": -1000, "Code FIRST10": -500, Total: 8500, "From your gift card": 2500, Paid: 4000, "Left to pay": 2000 });
  assert.deepEqual(billOf(await write(Object.assign({}, cuts, { subtotalCents: 10000, totalCents: 9000, discountCents: 1000, dueLaterCents: 9000 }), [])),
    { Subtotal: 10000, "Early bird and FIRST10": -1000, Total: 9000, "Left to pay": 9000 }, "a list that does not add up is told in one row");
  const credit = { subtotalCents: 7000, totalCents: 7000, creditCents: 4500, dueNowCents: 1250, dueLaterCents: 1250 };
  const half = [{ kind: "deposit", amount_cents: 1250, captured_cents: 1250 }];
  assert.deepEqual(billOf(await write(Object.assign({ creditUsed: { serviceId: "skin-fade", count: 1, source: "plan" } }, credit), half)), { Total: 7000, "Covered by your plan": 4500, Paid: 1250, "Left to pay": 1250 });
  assert.ok("Covered by your credit" in billOf(await write(Object.assign({ creditUsed: { serviceId: "skin-fade", count: 1, source: "credits" } }, credit), half)));
  assert.ok("Covered by your credits" in billOf(await write(Object.assign({ creditUsed: { serviceId: "skin-fade", count: 2, source: "credits" } }, credit), half)));
  assert.deepEqual(billOf(await write({ subtotalCents: 0, totalCents: 0, holdCents: 8000, holdWhen: "now" }, [{ kind: "hold", mode: "hold", status: "authorized", amount_cents: 8000 }])), { "Held on your card, not charged": 8000 });
  assert.deepEqual(billOf(await write({ subtotalCents: 4500, totalCents: 4500, dueLaterCents: 4500 }, [], { extras: [{ name: "Beard oil", cents: 1200, qty: 2 }] })),
    { Subtotal: 4500, "Beard oil": 2400, Total: 6900, "Left to pay": 6900 }, "what was added at the counter is on the bill too");
  assert.deepEqual(billOf(await write({ subtotalCents: 4500, discountCents: 300, discountLabel: "Early bird", taxCents: 300, totalCents: 4500, dueLaterCents: 4500 }, [])),
    { Subtotal: 4500, "Early bird": -300, Tax: 300, Total: 4500, "Left to pay": 4500 }, "steps that cancel out still start from the subtotal");
});

test("compose: a reminder says what is true on the day it is sent", async () => {
  const at = T0 + 2 * DAY;
  const sentences = { now: "x", later: "The remaining $30 is charged to your card on Wed, Jan 6 at 10:00 AM.", cancel: "Free to cancel until Wed, Jan 6 at 10:00 AM. After that the deposit is kept." };
  const w = await booked({}, { quote: { lines: [{ id: "skin-fade", name: "Skin fade", qty: 1 }], subtotalCents: 4500, totalCents: 4500, dueNowCents: 1500, dueLaterCents: 3000, balanceAt: T0 + DAY, policy: { type: "deposit", cancelBy: T0 + DAY, sentences } } });
  assert.equal(w.booking.start_at, at);
  const deposit = { booking_id: w.booking.id, status: "succeeded", mode: "pay", kind: "deposit", amount_cents: 1500, captured_cents: 1500 };
  await w.store.insert("payments", deposit);
  const ctx = w.ctx(PUBLIC);
  const row = await Ops.say(ctx, w.store, "booking_reminder", { booking_id: w.booking.id });
  const early = (await Ops.compose(ctx, row)).text;
  assert.ok(early.includes(sentences.later + " " + sentences.cancel), early);
  w.clock.set(T0 + DAY + MINUTE);
  const unpaid = (await Ops.compose(ctx, row)).text;
  assert.ok(unpaid.includes("$30 is still to pay. The free time to cancel ended Wed, Jan 6 at 10:00 AM. If you cancel now, the deposit is kept."), unpaid);
  await w.store.insert("payments", Object.assign({}, deposit, { mode: "saved", kind: "balance", amount_cents: 3000, captured_cents: 3000 }));
  const paid = (await Ops.compose(ctx, row)).text;
  assert.deepEqual(billOf(paid), { Total: 4500, Paid: 4500 });
  assert.ok(!paid.includes("$30"), paid);
});

test("compose: a day without an hour is not midnight", async () => {
  const shop = { services: [{ id: "skin-fade", name: "Skin fade", minutes: 45, priceCents: 4500 }, { id: "feast", name: "Feast", mode: "day", minutes: 0, perDay: 2, leadDays: 1, priceCents: 90000 }] };
  const w = await booked({ shop }, { mode: "day", resource_id: "day:feast", lines: [{ id: "feast", qty: 1 }], start_at: Date.UTC(2027, 0, 7, 8, 0) });
  const ctx = w.ctx(PUBLIC);
  const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id }));
  assert.equal(words.subject, "You are booked at Test Shop: Thu, Jan 7");
  assert.ok(words.text.includes("When: Thu, Jan 7\n"), words.text);
});

test("compose: several codes of one purchase say what each is for, and the console sees none of them", async () => {
  const w = world();
  const ctx = w.ctx(OWNER);
  const purchase = await w.store.insert("purchases", { kind: "code", status: "paid", contact: { name: "Ana", email: "ana@example.com" }, quote: { subtotalCents: 2300, totalCents: 2300, dueNowCents: 2300 } });
  await w.store.insert("payments", { purchase_id: purchase.id, kind: "code", mode: "pay", status: "succeeded", amount_cents: 2300, captured_cents: 2300 });
  const add = (id, uses) => w.store.insert("vouchers", { id: ctx.id("vc"), kind: "code", purchase_id: purchase.id, item: { id }, uses_left: uses });
  const shown = async (row) => (await Ops.voucherCode(ctx, row)).shown;
  const one = await shown(await add("concha", 2));
  const two = await shown(await add("torta", 1));
  const message = await Ops.say(ctx, w.store, "code_ready", { purchase_id: purchase.id });
  const words = await Ops.compose(ctx, message);
  for (const part of [one + ": 2 x Concha", two + ": Torta", "Paid: $23"]) assert.ok(words.text.includes(part), part + " in " + words.text);
  const hidden = await Ops.compose(ctx, message, { hidden: true });
  assert.ok(!hidden.text.includes(one) && !hidden.text.includes(two), hidden.text);
});

test("compose: hidden leaves every link and code out", async () => {
  const w = await booked();
  const ctx = w.ctx(OWNER);
  const token = (await Ops.token(ctx, "manage", w.booking)).token;
  const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id }), { hidden: true });
  assert.ok(!words.text.includes(token) && !words.text.includes("#m="));
  assert.ok(words.text.includes("(hidden)"));
  const purchase = await w.store.insert("purchases", { kind: "code", status: "paid", contact: { name: "Ana", email: "ana@example.com" } });
  const voucher = await w.store.insert("vouchers", { kind: "code", purchase_id: purchase.id, item: { id: "concha" } });
  const ready = await Ops.say(ctx, w.store, "code_ready", { purchase_id: purchase.id });
  const shown = (await Ops.voucherCode(ctx, voucher)).shown;
  assert.ok((await Ops.compose(ctx, ready)).text.includes(shown));
  assert.ok(!(await Ops.compose(ctx, ready, { hidden: true })).text.includes(shown));
  const session = await w.store.insert("sessions", { kind: "staff_code", subject_id: (await w.store.insert("staff", { name: "Sam", email: "sam@example.com" })).id });
  const code = (await Ops.signInCode(ctx, session)).code;
  const signIn = await Ops.say(ctx, w.store, "staff_code", { session_id: session.id });
  assert.equal(signIn.to_email, "sam@example.com");
  assert.ok((await Ops.compose(ctx, signIn)).text.includes(code));
  assert.ok(!(await Ops.compose(ctx, signIn, { hidden: true })).text.includes(code));
});

test("compose: text or email", async () => {
  const on = await booked({ shop: { texts: true } });
  const off = await booked();
  const channel = async (w, template, to, more) => {
    const ctx = w.ctx(PUBLIC);
    const row = await Ops.say(ctx, w.store, template, Object.assign({ booking_id: w.booking.id }, more), { to });
    return row && (await Ops.compose(ctx, row)).channel;
  };
  const both = { email: "a@example.com", phone: "714 555 0142" };
  const order = await on.store.insert("orders", { number: 12, pickup_at: T0 + HOUR, contact: both });
  for (const template of ["booking_reminder", "booking_on_the_way", "booking_late", "booking_ready"]) {
    assert.equal(await channel(on, template, both), "sms", template);
    assert.equal(await channel(off, template, both), "email", template + " without a texting service");
    assert.equal(await channel(on, template, { email: both.email }), "email", template + " without a phone");
  }
  assert.equal(await channel(on, "order_ready", both, { booking_id: null, order_id: order.id }), "sms");
  assert.equal(await channel(on, "wait_open", both), "sms");
  assert.equal(await channel(on, "booking_confirmed", both), "email");
  assert.equal(await channel(on, "receipt", both), "email");
  assert.equal(await channel(on, "receipt", { phone: both.phone }), "sms", "no email, so any message goes by text");
  assert.equal(await channel(off, "booking_reminder", { phone: both.phone }), null, "no email and no texts: nowhere to send it");
  const ctx = on.ctx(PUBLIC);
  const text = await Ops.compose(ctx, await Ops.say(ctx, on.store, "booking_reminder", { booking_id: on.booking.id }));
  assert.equal(text.to, "714 555 0142");
  assert.ok(text.text.length < 260 && text.text.includes("#m="), text.text);
});

test("compose: a cancellation says what happened to the money, although the money has moved since", async () => {
  const w = await booked({ shop: { policy: DEPOSIT_POLICY } });
  const deposit = await w.store.insert("payments", { booking_id: w.booking.id, kind: "deposit", mode: "pay", status: "succeeded", amount_cents: 2000, captured_cents: 2000 });
  const quote = Object.assign({}, w.booking.quote, { policy: Object.assign({}, w.booking.quote.policy, { cancelBy: T0 + DAY }) });
  await w.store.update("bookings", w.booking.id, { quote });
  const text = async (patch, data) => {
    const ctx = w.ctx(PUBLIC);
    await w.store.update("bookings", w.booking.id, Object.assign({ status: "cancelled" }, patch));
    return (await Ops.compose(ctx, await Ops.say(ctx, w.store, "booking_cancelled", { booking_id: w.booking.id }, { data }))).text;
  };
  w.clock.advance(HOUR);
  await w.store.update("payments", deposit.id, { refunded_cents: 2000 });
  await w.store.insert("refunds", { payment_id: deposit.id, amount_cents: 2000, status: "succeeded" });
  assert.match(await text({ cancelled_at: T0 + HOUR, cancelled_by: "client" }), /There is no fee: your \$20 is refunded\./);
  w.clock.advance(DAY);
  await w.store.update("payments", deposit.id, { refunded_cents: 0 });
  await w.store.update("bookings", w.booking.id, { fee_done: true });
  for (const refund of await w.store.find("refunds")) await w.store.remove("refunds", refund.id);
  assert.match(await text({ cancelled_at: T0 + DAY + HOUR, cancelled_by: "client" }), /A \$20 late fee applies and is kept from what you paid\./);
  assert.match(await text({ cancelled_at: T0 + DAY + HOUR, cancelled_by: "st_someone" }), /Test Shop had to cancel your visit/);
  assert.match(await text({ cancelled_at: T0 + DAY + HOUR, cancelled_by: "client" }, { fee: "none" }), /There is no fee/);
});

test("compose: a released hold was still a hold when the booking was cancelled", async () => {
  const w = await booked({ shop: { policy: { type: "hold", holdCents: 5000, cancelHours: 24, lateFee: "hold", noShow: "hold" } } });
  const hold = await w.store.insert("payments", { booking_id: w.booking.id, kind: "hold", mode: "hold", status: "authorized", amount_cents: 5000 });
  w.clock.advance(HOUR);
  await w.store.update("payments", hold.id, { status: "canceled" });
  await w.store.update("bookings", w.booking.id, { status: "cancelled", cancelled_at: T0 + HOUR, cancelled_by: "client", quote: Object.assign({}, w.booking.quote, { policy: Object.assign({}, w.booking.quote.policy, { cancelBy: T0 + DAY }) }) });
  const ctx = w.ctx(PUBLIC);
  const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "booking_cancelled", { booking_id: w.booking.id }));
  assert.match(words.text, /hold on your card is released/);
});

test("compose: money messages say this payment, its reason and its card", async () => {
  const w = await booked();
  const ctx = w.ctx(OWNER);
  const payment = await w.store.insert("payments", { booking_id: w.booking.id, kind: "balance", mode: "saved", status: "succeeded", amount_cents: 5400, captured_cents: 5400, tip_cents: 900, refunded_cents: 5400, card_brand: "visa", card_last4: "4242" });
  const say = async (template, data) => (await Ops.compose(ctx, await Ops.say(ctx, w.store, template, { payment_id: payment.id, booking_id: w.booking.id }, { data }))).text;
  const receipt = await say("receipt", { cents: 5400 });
  for (const part of ["You paid $54 at Test Shop", "Bill: $45", "Tip: $9", "Visa ending in 4242"]) assert.ok(receipt.includes(part), part + " in " + receipt);
  assert.ok(!receipt.includes("Left to pay"), "not the whole bill again");
  await w.store.insert("refunds", { payment_id: payment.id, amount_cents: 1000, reason: "Wrong size" });
  w.clock.advance(MINUTE);
  await w.store.insert("refunds", { payment_id: payment.id, amount_cents: 4400, reason: "Not happy with the cut" });
  const refund = await say("refund", { cents: 1000 });
  assert.ok(refund.includes("$10") && refund.includes("Wrong size"), refund);
  const link = await say("payment_link", { cents: 5400 });
  assert.ok(link.includes("https://shop.example/pay.html#p=" + (await Ops.token(ctx, "pay", payment)).token), link);
});

test("compose: an order, and its number and time", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const quote = Engine.quote(w.config, { kind: "order", lines: [{ id: "concha", qty: 2 }] }, { nowMs: T0 });
  assert.equal(quote.ok, true, JSON.stringify(quote));
  const add = (pickup) => w.store.insert("orders", { id: ctx.id("od"), number: 12, status: "received", pickup_at: pickup, quote, lines: [{ id: "concha", qty: 2 }], contact: { name: "Ana", email: "ana@example.com" } });
  const order = await add(T0 + HOUR);
  const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "order_received", { order_id: order.id }));
  for (const part of ["Your number is 12", "11:00 AM", "2 x Concha", "Total: $5", "order.html#o=" + (await Ops.token(ctx, "order", order)).token]) assert.ok(words.text.includes(part), part + " in " + words.text);
  const tomorrow = await add(T0 + DAY);
  assert.match((await Ops.compose(ctx, await Ops.say(ctx, w.store, "order_received", { order_id: tomorrow.id }))).text, /Wed, Jan 6 at 10:00 AM/);
  const gone = (await Ops.compose(ctx, await Ops.say(ctx, w.store, "order_cancelled", { order_id: order.id }, { data: { cents: 500 } }))).text;
  assert.ok(gone.includes("Refunded: $5") && !gone.includes("Total"), gone);
});

test("compose: a gift for someone else. They get the code, the giver never does", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const purchase = await w.store.insert("purchases", {
    id: ctx.id("pu"), kind: "gift", status: "paid", contact: { name: "Ana Diaz", email: "ana@example.com" },
    detail: { amountCents: 5000, to: { name: "Ben", email: "ben@example.com" }, from: { name: "Ana", email: "ana@example.com" }, message: "Enjoy it" }
  });
  const voucher = await w.store.insert("vouchers", { id: ctx.id("vc"), kind: "gift", purchase_id: purchase.id, initial_cents: 5000, balance_cents: 5000, recipient: { name: "Ben", email: "ben@example.com" }, message: "Enjoy it", deliver_at: T0 + DAY });
  const shown = (await Ops.voucherCode(ctx, voucher)).shown;
  const buyerToken = (await Ops.token(ctx, "purchase", purchase)).token;
  const delivery = await Ops.say(ctx, w.store, "gift_delivery", { voucher_id: voucher.id });
  assert.equal(delivery.to_email, "ben@example.com");
  const toBen = await Ops.compose(ctx, delivery);
  for (const part of ["Hi Ben,", "Ana sent you", "$50", "Enjoy it", shown]) assert.ok(toBen.text.includes(part), part + " in " + toBen.text);
  assert.ok(!toBen.text.includes(buyerToken), "the buyer's own link is not passed on");
  assert.ok(!toBen.text.includes("ana@example.com"));
  assert.ok(toBen.text.includes("https://shop.example/gift.html#c=" + shown.replace(/^SKY-|-/g, "")), "a link that opens the card itself: " + toBen.text);
  const seen = await Ops.compose(w.ctx(OWNER), delivery, { hidden: true });
  assert.ok(!seen.text.includes("#c=") && !seen.text.includes(shown.slice(-4)), "the console never shows it");
  const sent = await Ops.say(ctx, w.store, "gift_sent", { purchase_id: purchase.id });
  assert.equal(sent.to_email, "ana@example.com");
  const toAna = await Ops.compose(ctx, sent);
  assert.ok(toAna.text.includes(buyerToken));
  assert.ok(!toAna.text.includes(shown));
  assert.ok(toAna.text.includes("goes out on") || toAna.text.includes("was sent"));
});

/* What compose hands to the engine, whatever the engine then does with it. */
async function handed(ctx, message, options) {
  const write = Engine.message;
  let data = null;
  Engine.message = (template, given, config) => { data = given; return write(template, given, config); };
  try {
    await Ops.compose(ctx, message, options);
  } finally {
    Engine.message = write;
  }
  return data;
}

test("compose: the two gift messages get what they need, and the buyer's has no way to the code", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const purchase = await w.store.insert("purchases", { kind: "gift", status: "paid", contact: { name: "Ana", email: "ana@example.com" }, detail: { to: { name: "Ben", email: "ben@example.com" }, from: { name: "Ana" } } });
  const voucher = await w.store.insert("vouchers", { id: ctx.id("vc"), kind: "gift", purchase_id: purchase.id, recipient: { name: "Ben", email: "ben@example.com" } });
  const code = await Ops.voucherCode(ctx, voucher);
  const send = (template) => Ops.say(ctx, w.store, template, { purchase_id: purchase.id, voucher_id: voucher.id });
  const buyer = await handed(ctx, await send("gift_sent"));
  assert.equal(buyer.hint, code.hint);
  assert.equal(buyer.shown, null);
  assert.ok(!JSON.stringify(buyer).includes(code.code) && !JSON.stringify(buyer).includes(code.shown));
  assert.ok(buyer.links.gift.includes("#g="));
  const other = await handed(ctx, await send("gift_delivery"));
  assert.equal(other.shown, code.shown);
  assert.equal(other.links.gift, Ops.link(ctx, "gift_code", code.code));
  assert.deepEqual(Object.keys(other.links).sort(), ["gift", "site"], "nothing that belongs to the buyer");
  const noPage = w.ctx(PUBLIC, { config: Object.assign({}, w.config, { links: {} }) });
  assert.equal((await handed(noPage, await send("gift_delivery"))).links.gift, undefined, "a site without a gift page has no link to one");
});

test("compose: the language somebody asked for goes along, for a site that brings its own words", async () => {
  const w = await booked({}, { contact: { name: "Ana", email: "ana@example.com", lang: "es" } });
  const ctx = w.ctx(PUBLIC);
  assert.equal((await handed(ctx, await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id }))).lang, "es");
  assert.equal((await handed(ctx, await Ops.say(ctx, w.store, "owner_alert", { booking_id: w.booking.id }, { data: { what: "booking" } }))).lang, null, "the owner did not ask for it");
  const plain = await booked();
  assert.equal((await handed(plain.ctx(PUBLIC), await Ops.say(plain.ctx(PUBLIC), plain.store, "booking_confirmed", { booking_id: plain.booking.id }))).lang, null);
});

test("compose: signing in", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const client = await w.store.insert("clients", { name: "Ana Diaz", email: "ana@example.com", email_lc: "ana@example.com" });
  const { row, token } = await linked(ctx, "sign_in", { kind: "sign_in", subject_id: client.id, expires_at: T0 + 15 * MINUTE });
  const message = await Ops.say(ctx, w.store, "sign_in", { session_id: row.id });
  assert.equal(message.to_email, "ana@example.com");
  const words = await Ops.compose(ctx, message);
  assert.ok(words.text.includes("https://shop.example/account.html#in=" + token), words.text);
  assert.equal((await Ops.byToken(ctx, w.store, "sign_in", token)).id, row.id);
});

test("compose: an opening for someone who is waiting, with a way to leave the list", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const { row, token } = await linked(ctx, "wait", { day: "2027-01-06", lines: [{ id: "skin-fade", qty: 1 }], contact: { name: "Ana", email: "ana@example.com" } });
  const message = await Ops.say(ctx, w.store, "wait_open", {}, { data: { wait_id: row.id, when: T0 + DAY } });
  assert.equal(message.to_email, "ana@example.com");
  const words = await Ops.compose(ctx, message);
  const place = "https://shop.example/account.html#w=" + token;
  for (const part of ["Wed, Jan 6 at 10:00 AM", "Skin fade", "Book it: " + place, "Stop telling me: " + place]) assert.ok(words.text.includes(part), part + " in " + words.text);

  // By text there is one link, and it has to be the one to their place.
  const byText = w.ctx(PUBLIC, { config: Object.assign({}, w.config, { texts: true }) });
  const sms = await Ops.compose(byText, Object.assign({}, message, { to_phone: "714 555 0142" }));
  assert.equal(sms.channel, "sms");
  assert.ok(sms.text.endsWith("Book it: " + place), sms.text);

  const noPage = w.ctx(PUBLIC, { config: Object.assign({}, w.config, { links: {} }) });
  const plain = await Ops.compose(noPage, message);
  assert.ok(plain.text.includes("Book it: https://shop.example/") && !plain.text.includes("#w="), plain.text);
});

test("compose: an item that is back is named, and its shop is where to order it", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const { row } = await linked(ctx, "wait", { kind: "stock", day: "2027-01-05", lines: [{ id: "concha", qty: 1 }], contact: { name: "Ana", email: "ana@example.com" } });
  for (const data of [{ wait_id: row.id, service: "concha" }, { wait_id: row.id }]) {
    const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "stock_back", {}, { data }));
    for (const part of ["Hi Ana,", "Concha is back today.", "Order: https://shop.example/"]) assert.ok(words.text.includes(part), part + " in " + words.text);
    assert.ok(!words.text.includes("concha is"), "the id is not a name");
  }
});

test("compose: an order that is late has its number and the new time", async () => {
  const w = world();
  const ctx = w.ctx(PUBLIC);
  const order = await w.store.insert("orders", { id: ctx.id("od"), number: 12, status: "making", pickup_at: T0 + 80 * MINUTE, ready_at: T0 + HOUR, contact: { name: "Ana", email: "ana@example.com" }, quote: { totalCents: 500, dueNowCents: 500 } });
  const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "order_late", { order_id: order.id }));
  for (const part of ["Your order 12 needs a little longer", "New time: Tue, Jan 5 at 11:20 AM", "order.html#o="]) assert.ok(words.text.includes(part), part + " in " + words.text);
});

test("compose: the owner's alert has the facts and the console, never the customer's links", async () => {
  const w = await booked();
  const ctx = w.ctx(PUBLIC);
  const words = await Ops.compose(ctx, await Ops.say(ctx, w.store, "owner_alert", { booking_id: w.booking.id }, { data: { what: "booking" } }));
  assert.equal(words.to, "owner@example.com");
  for (const part of ["New booking", "Ana Diaz", "$45", "A1B2", "https://shop.example/owner.html"]) assert.ok(words.text.includes(part), part + " in " + words.text);
  assert.ok(!words.text.includes("#m="));
});

test("compose: every template the engine has can be written, even with nothing but its name", async () => {
  const w = await booked();
  const ctx = w.ctx(PUBLIC);
  const payment = await w.store.insert("payments", { booking_id: w.booking.id, kind: "deposit", amount_cents: 2000 });
  assert.ok(Engine.templates.length >= 28);
  for (const template of Engine.templates) {
    const full = await Ops.say(ctx, w.store, template, { booking_id: w.booking.id, payment_id: payment.id, client_id: w.client.id }, { to: { email: "a@example.com" }, data: { what: "booking", minutes: 10 } });
    const bare = { template, to_email: "a@example.com", data: null };
    for (const message of [full, bare]) {
      const words = await Ops.compose(ctx, message);
      assert.equal(words.to, "a@example.com");
      plainWords(words.subject + words.text);
      assert.ok(!/undefined|null|NaN|\[object/.test(words.subject + words.text), template + ": " + words.text);
    }
  }
});

test("compose: rows that are gone since the message was queued do not break it", async () => {
  const w = await booked();
  const ctx = w.ctx(PUBLIC);
  const row = await Ops.say(ctx, w.store, "booking_confirmed", { booking_id: w.booking.id });
  await w.store.remove("bookings", w.booking.id);
  assert.equal((await Ops.compose(ctx, row)).to, "ana@example.com");
});

/* ---------- the real thing: the four sample shops, through every operation that sends something ---------- */

const RIG = Object.assign({}, Rig, Shops);

/* Every message queued so far that was not read yet, as an email and as a text. */
async function letters(rig) {
  const out = [];
  rig.read = rig.read || new Set();
  for (const row of await rig.rows("messages")) {
    if (rig.read.has(row.id)) continue;
    rig.read.add(row.id);
    const ctx = rig.ctx(rig.system);
    const byText = rig.ctx(rig.system, { config: Object.assign({}, rig.config, { texts: true }) });
    const mail = await Ops.compose(ctx, Object.assign({}, row, { to_email: row.to_email || "a@example.com", to_phone: null }));
    const sms = await Ops.compose(byText, Object.assign({}, row, { to_email: null, to_phone: "555 0100" }));
    for (const text of [mail.subject, mail.text, sms.text]) {
      plainWords(text);
      assert.ok(!/undefined|null|NaN|\[object|\.\.|: \.|at 12:00 AM$/m.test(text), row.template + ": " + text);
    }
    if (row.template !== "owner_alert") adds(mail.text, row.template);
    out.push({ template: row.template, what: (row.data || {}).what || null, subject: mail.subject, text: mail.text, sms: sms.text });
  }
  return out;
}

/* What was paid in every way and what is left make the total. The steps before the total make it too. */
function adds(text, name) {
  const bill = billOf(text);
  if (!("Total" in bill)) return;
  const after = Object.keys(bill).slice(Object.keys(bill).indexOf("Total") + 1).filter((label) => !label.startsWith("Held"));
  assert.equal(after.reduce((sum, label) => sum + bill[label], 0), bill.Total, name + " does not add up: " + text);
  const before = Object.keys(bill).slice(0, Object.keys(bill).indexOf("Total"));
  if (before.length) assert.equal(before.reduce((sum, label) => sum + bill[label], 0), bill.Total, name + " does not add up: " + text);
}

const only = (list, template) => {
  const found = list.filter((one) => one.template === template);
  assert.equal(found.length, 1, template + " in " + list.map((one) => one.template));
  return found[0];
};
const has = (text, ...parts) => parts.forEach((part) => assert.ok(text.includes(part), part + "\n--- in ---\n" + text));

test("four shops: the rest of the operations are loaded", () => assert.deepEqual(missingFiles, []));

async function book(rig, args, auth) {
  const made = await rig.ok("book.start", Object.assign({ client: auth ? undefined : rig.someone({ name: "Rosa Diaz" }), agreed: true, idem: rig.idem() }, args), auth);
  if (made.payment) assert.equal((await rig.pay(made.payment)).ok, true);
  return Object.assign(made, { id: (await rig.rows("bookings", { ref: made.booking.ref }))[0].id });
}

test("a barber: a code, a move, a cancellation, a link, a pack, a gift", async () => {
  const rig = await RIG.start(RIG.barber(), { at: "2027-01-05 09:00" });
  const first = await book(rig, { lines: [{ id: "fade", options: ["beard"] }], slot: { start: rig.at("2027-01-07 11:00"), resourceId: "ana" }, code: "FIRST10" });
  let mail = await letters(rig);
  has(only(mail, "booking_confirmed").text, "Subtotal: $60", "Code FIRST10: -$6", "Total: $54", "Paid: $27", "Left to pay: $27", "With: Ana");
  has(only(mail, "booking_confirmed").sms, "Paid: $27. Left to pay: $27.");
  await rig.ok("manage.cancel", { token: first.token });
  mail = await letters(rig);
  has(only(mail, "refund").text, "refunded $27 for your visit on Thu, Jan 7 at 11:00 AM.", "It was cancelled.", "Banks take 5 to 10 days");
  has(only(mail, "owner_alert").text, "Booking cancelled. The customer cancelled. The time is free again.", "Visit: Thu, Jan 7 at 11:00 AM", "Booked: Skin fade (Beard trim)");

  await rig.ok("admin.booking.new", { lines: [{ id: "fade" }], slot: { start: rig.at("2027-01-13 11:00"), resourceId: "ana" }, client: rig.someone({ name: "Rosa Diaz" }), pay: "link", idem: rig.idem() }, rig.staff);
  mail = await letters(rig);
  has(only(mail, "payment_link").text, "asks you to pay $25.", "It is the deposit for your visit on Wed, Jan 13 at 11:00 AM.", "#p=");
  has(only(mail, "booking_confirmed").text, "Left to pay: $50", "$25 is due now. Please pay it with the link we sent you. The remaining $25 is due at your visit.");

  const buyer = rig.someone({ name: "Rosa Diaz" });
  await rig.pay((await rig.ok("pack.start", { packId: "five-cuts", client: buyer, idem: rig.idem() })).payment);
  has(only(await letters(rig), "receipt").text, "You paid $180", "It is for Five haircuts.", "To use it, sign in when you book. Use it by");
  await book(rig, { lines: [{ id: "cut", options: ["beard"] }], slot: { start: rig.at("2027-01-15 11:00"), resourceId: "ana" }, useCredit: true }, await rig.asClient(buyer.email));
  has(only(await letters(rig), "booking_confirmed").text, "Total: $50", "Covered by your credit: $40", "Paid: $5", "Left to pay: $5");

  await rig.pay((await rig.ok("gift.start", { serviceId: "cut", to: { name: "Ben", email: "ben@example.com" }, from: rig.someone({ name: "Rosa Diaz" }), idem: rig.idem() })).payment);
  mail = await letters(rig);
  has(only(mail, "gift_sent").text, "Gift: Haircut", "Paid: $40");
  assert.ok(!only(mail, "gift_delivery").text.includes("$40"), "the price of a gift is not for the person who gets it");
  await rig.pay((await rig.ok("gift.start", { amountCents: 2500, to: { name: "Ben" }, from: rig.someone({ name: "Rosa Diaz" }), idem: rig.idem() })).payment);
  has(only(await letters(rig), "code_ready").text, "Your gift card for Ben is ready: $25.", "Its code: ", "Print this or pass the code on.");
});

test("a barber: the day of the visit, and after it", async () => {
  const rig = await RIG.start(RIG.barber(), { at: "2027-01-05 09:00" });
  const cut = await book(rig, { lines: [{ id: "cut" }], slot: { start: rig.at("2027-01-05 15:00"), resourceId: "ana" } });
  const shave = await book(rig, { lines: [{ id: "shave" }], slot: { start: rig.at("2027-01-05 16:00"), resourceId: "ana" } });
  await rig.ok("admin.booking.status", { id: cut.id, status: "arrived" }, rig.staff);
  await letters(rig);
  await rig.ok("admin.checkout.pay", { bookingId: cut.id, method: "saved_card", tipCents: 400, idem: rig.idem() }, rig.staff);
  has(only(await letters(rig), "receipt").text, "You paid $24", "It is the rest of the bill for your visit on Tue, Jan 5 at 3:00 PM.", "Bill: $20", "Tip: $4");
  await rig.ok("admin.booking.status", { id: cut.id, status: "done" }, rig.staff);
  has(only(await letters(rig), "thanks").text, "to see Ana.", "https://example.com/review");
  rig.clock.set("2027-01-05 16:30");
  await rig.ok("admin.booking.noShow", { id: shave.id, fee: "policy" }, rig.staff);
  has(only(await letters(rig), "fee_charged").text, "charged a fee of $40.", "It is the fee for missing your visit on Tue, Jan 5 at 4:00 PM.");
});

test("car care: a van, a car left at the shop, codes and a plan", async () => {
  const rig = await RIG.start(RIG.carcare(), { at: "2027-01-04 08:00" });
  const CAR_ARGS = { make: "Honda", model: "Civic", size: "suv" };
  await book(rig, { lines: [{ id: "full", variants: { size: "suv" } }], postal: "90501", address: { line1: "9 Client Road", city: "Torrance", region: "CA", postal: "90501" }, vehicle: CAR_ARGS, slot: { start: rig.at("2027-01-06 10:00") } });
  has(only(await letters(rig), "booking_confirmed").text, "Where: 9 Client Road", "Left to pay: $250", "If you are not there,");
  const paint = await book(rig, { lines: [{ id: "paint" }], vehicle: CAR_ARGS, slot: { start: rig.at("2027-01-11 08:00") } });
  const words = only(await letters(rig), "booking_confirmed").text;
  has(words, "When: Mon, Jan 11 at 8:00 AM", "Ready: Tue, Jan 12 at 5:00 PM");
  assert.ok(!words.includes("With:"), "a bay is nobody to come and see");
  rig.clock.set("2027-01-11 08:05");
  await rig.ok("admin.booking.status", { id: paint.id, status: "arrived" }, rig.staff);
  await rig.ok("admin.booking.say", { id: paint.id, what: "ready" }, rig.staff);
  has(only(await letters(rig), "booking_ready").text, "Your vehicle is ready to pick up.", "Left to pay: $900");
  await rig.pay((await rig.ok("plan.start", { planId: "club", client: rig.someone({ name: "Rosa Diaz" }), vehicle: CAR_ARGS, idem: rig.idem() })).payment);
  const mail = await letters(rig);
  has(only(mail, "receipt").text, "You paid $39", "It is for your plan, Wash club.", "The plan renews every month until you stop it.");
  has(only(mail, "code_ready").text, "Your code is ready to use: Wash club.");
});

test("a restaurant: a table, catering, orders", async () => {
  const rig = await RIG.start(RIG.restaurant(), { at: "2027-01-05 11:05" });
  const table = await book(rig, { lines: [{ id: "dinner" }], partySize: 4, slot: { start: rig.at("2027-01-07 19:00") } });
  let mail = await letters(rig);
  has(only(mail, "booking_confirmed").text, "For: 4 people", "Held on your card, not charged: $80");
  assert.ok(!only(mail, "owner_alert").text.includes("$0"), "a table has no price to tell");
  await rig.ok("manage.change", { token: table.token, partySize: 3 });
  const changed = only(await letters(rig), "owner_alert");
  assert.equal(changed.subject, "Test Kitchen: Booking changed, Thu, Jan 7 at 7:00 PM");
  has(changed.text, "The customer changed how many are coming.", "For: 3 people");
  has(changed.sms, "Rosa Diaz, 3 people.");
  await book(rig, { lines: [{ id: "catering", qty: 50 }], address: { line1: "9 Client Road", city: "Anaheim", region: "CA", postal: "92805" }, slot: { start: rig.at("2027-01-20 00:00") } });
  has(only(await letters(rig), "booking_confirmed").subject, "Wed, Jan 20");

  const order = async (args) => {
    const made = await rig.ok("order.start", Object.assign({ pickup: "asap", client: rig.someone({ name: "Rosa Diaz" }), idem: rig.idem() }, args));
    await rig.pay(made.payment);
    return made;
  };
  const tacos = await order({ lines: [{ id: "taco", qty: 3, options: ["red", "cheese"] }], tipPercent: 15 });
  has(only(await letters(rig), "order_received").text, "Early price: -$3.30", "Paid: ");
  await rig.ok("order.cancel", { token: tacos.token });
  mail = await letters(rig);
  has(only(mail, "order_cancelled").text, "Your order 41 is cancelled.", "Paid: $", "Refunded: $");
  has(only(mail, "refund").text, "for your order 41.");
  await rig.ok("admin.order.new", { lines: [{ id: "torta" }], pickup: "asap", client: rig.someone({ name: "Rosa Diaz" }), pay: "none", idem: rig.idem() }, rig.staff);
  has(only(await letters(rig), "order_received").sms, "Left to pay: $11.21. You pay when you pick it up.");
});

test("a spa: a plan that pays, and one that pays in part", async () => {
  const rig = await RIG.start(RIG.spa(), { at: "2027-01-05 09:00" });
  const member = rig.someone({ name: "Rosa Diaz" });
  await rig.pay((await rig.ok("plan.start", { planId: "monthly", client: member, idem: rig.idem() })).payment);
  const auth = await rig.asClient(member.email);
  await letters(rig);
  await book(rig, { lines: [{ id: "session", qty: 2 }], slot: { start: rig.at("2027-01-09 10:00") }, useCredit: true }, auth);
  has(only(await letters(rig), "booking_confirmed").text, "2 x Sauna and plunge", "Total: $90", "Covered by your plan: $45", "Paid: $45");
  const whole = await book(rig, { lines: [{ id: "session" }], slot: { start: rig.at("2027-01-10 10:00") }, useCredit: true }, auth);
  has(only(await letters(rig), "booking_confirmed").text, "Total: $45", "Covered by your plan: $45");
  await rig.ok("manage.cancel", { token: whole.token });
  has(only(await letters(rig), "booking_cancelled").text, "There is no fee: your credit goes back.");
});

test("every alert the operations send has words of its own", async () => {
  const fs = await import("node:fs");
  const sent = new Set(["gift", "pack", "plan", "code"]); // sent by the kind of the purchase
  for (const name of RIG.FILES.filter((file) => file.startsWith("ops-"))) {
    const code = fs.readFileSync(new URL("../" + name, import.meta.url), "utf8");
    for (const found of code.matchAll(/"owner_alert".*?data: \{ what: "([a-z_]+)"/g)) sent.add(found[1]);
    for (const found of code.matchAll(/tellShop\(ctx, tx, "([a-z_]+)"/g)) sent.add(found[1]);
  }
  sent.add("hold_failed").add("balance_failed"); // named by a variable in ops-pay.js
  assert.ok(sent.size >= 21, Array.from(sent).join(", "));
  const seen = new Map();
  for (const what of sent) {
    const words = Engine.message("owner_alert", { what }, Engine.normalize(shopFile()));
    const said = words.text.split("\n")[0];
    assert.ok(!words.subject.includes("needs a look") && said.length > words.subject.length - "Test Shop: ".length + 5, what + ": " + said);
    for (const line of [words.subject, said]) {
      assert.equal(seen.get(line), undefined, what + " reads like " + seen.get(line));
      seen.set(line, what);
    }
  }
});
