/* One shop, ready to be used by a test: storage, the payment stand-in, a clock that
   only moves when told to, a mailbox, and people to call as.

     import { start, load } from "./harness.mjs";
     import { barber } from "./shops.mjs";

     const rig = await start(barber(), { at: "2027-01-05 09:00" });     // that moment in the shop's own time zone
     const res = await rig.ok("book.start", { ... });                   // calls as a visitor, fails the test when refused
     await rig.pay(res.payment);                                        // the customer completes the payment step
     await rig.pay(res.payment, "declined");
     await rig.call("admin.today", { date: "2027-01-05" }, rig.owner);  // the raw answer, refused or not
     rig.clock.forward("25h");  await rig.sweep();                      // time passes, then the cron runs
     rig.mail                                                           // [{ channel, to, subject, text }]
     await rig.check();                                                 // the books balance (see below)

   server/test/harness-pg.mjs starts the same rig on Postgres and a Stripe stand-in,
   so a scenario written once runs on both. Files that are not written yet are left out,
   which lets one ops-*.js file be tested while its neighbours are still being made. */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Every file of the operations. core.js loads them in two parts (API.md section 10); a test has all of them at once.
export const FILES = [
  "tables.js", "engine.js", "ops.js", "ops-pay.js", "ops-extras.js", "ops-book.js", "ops-order.js",
  "ops-account.js", "ops-clients.js", "ops-staff.js", "ops-owner.js", "store-local.js", "gateway-demo.js"
];

let loading = null;

/* Loads every core file that exists. Gives back the names of those that do not yet. */
export function load() {
  loading = loading || (async function () {
    const missing = [];
    for (const name of FILES) {
      const file = path.join(CORE, name);
      if (!fs.existsSync(file)) { missing.push(name); continue; }
      await import(pathToFileURL(file).href);
    }
    return missing;
  })();
  return loading;
}

const UNITS = { m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };

/* "25h", "3d", "90m" or plain milliseconds. */
function span(value) {
  if (typeof value === "number") return value;
  const found = /^(\d+(?:\.\d+)?)([mhd])$/.exec(value);
  if (!found) throw new Error("harness: not a length of time: " + value);
  return Math.round(Number(found[1]) * UNITS[found[2]]);
}

/* "2027-01-05 14:30" in the shop's time zone, as milliseconds. */
export function when(text, tz) {
  const found = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/.exec(text);
  if (!found) throw new Error("harness: not a date and time: " + text);
  return globalThis.CoreEngine.time.toMs(found[1], Number(found[2] || 0) * 60 + Number(found[3] || 0), tz);
}

function makeClock(first, tz) {
  let now = first;
  return {
    now: function () { return now; },
    set: function (to) { now = typeof to === "string" ? when(to, tz) : to; return now; },
    forward: function (by) { now += span(by); return now; }
  };
}

/* Photos kept in memory. */
function makeFiles() {
  const kept = new Map();
  return {
    kept: kept,
    put: async function (where, bytes, type) { kept.set(where, { bytes: bytes, type: type }); return { path: where }; },
    url: async function (where) { return kept.has(where) ? "memory:" + where : null; },
    remove: async function (where) { kept.delete(where); }
  };
}

/* A mailbox. rig.mailFails = "reason" makes the next sends fail. */
function makeMail(rig) {
  return {
    send: async function (message) {
      if (rig.mailFails) return { ok: false, error: rig.mailFails };
      rig.mail.push(message);
      return { ok: true };
    }
  };
}

/* The part both rigs share. `made` brings the store, the gateway and how the customer
   completes a payment: play(intentId, outcome). */
export async function build(shop, made) {
  const Engine = globalThis.CoreEngine, Ops = globalThis.CoreOps;
  const config = Engine.normalize(shop);
  const linkKey = made.linkKey || "test-link-key-0123456789-0123456789";
  const logged = [];
  let sessions = 0;

  const rig = {
    shop: shop, config: config, clock: made.clock, store: made.store, gateway: made.gateway,
    mail: [], mailFails: null, files: made.files || makeFiles(), logged: logged,
    visitor: { kind: "public" }, system: { kind: "system" }, owner: null, staff: null,
    ip: "203.0.113.7"
  };
  const mail = made.mail || makeMail(rig);

  rig.ctx = function (auth, more) {
    return Ops.context(Object.assign({
      config: config, store: rig.store, gateway: rig.gateway, mail: mail, files: rig.files, now: rig.clock.now,
      auth: auth || rig.visitor, ip: rig.ip, demo: made.demo === true, siteUrl: "https://shop.example",
      linkKey: linkKey, log: function (entry) { logged.push(entry); }
    }, more));
  };

  rig.call = function (name, args, auth, more) { return Ops.call(rig.ctx(auth, more), name, args); };

  rig.ok = async function (name, args, auth, more) {
    const result = await rig.call(name, args, auth, more);
    if (!result.ok) {
      const cause = logged.length ? " | log: " + JSON.stringify(logged[logged.length - 1]).slice(0, 900) : "";
      assert.fail(name + " was refused: " + JSON.stringify(result.error) + cause);
    }
    return result;
  };

  rig.refused = async function (name, args, code, auth, more) {
    const result = await rig.call(name, args, auth, more);
    assert.equal(result.ok, false, name + " should be refused with " + code);
    assert.equal(result.error.code, code, name + ": " + JSON.stringify(result.error));
    return result.error;
  };

  /* The customer completes the payment step: outcome "ok", "declined" or "needs_bank". Then the page asks to settle. */
  rig.pay = async function (payment, outcome) {
    const row = await rig.store.get("payments", payment.id);
    assert.ok(row && row.intent_id, "the payment has an intent");
    await made.play(row.intent_id, outcome || "ok");
    return rig.call("pay.settle", { paymentId: payment.id, token: payment.token });
  };

  rig.sweep = function () { return rig.call("sys.sweep", {}, rig.system); };

  /* A signed-in caller, as whoIs would give it. */
  async function person(kind, row) {
    sessions += 1;
    return { kind: kind, [kind]: row, session: { id: "ss_test_" + sessions } };
  }
  rig.asClient = async function (email) {
    const row = (await rig.store.find("clients", { email_lc: email.toLowerCase() }, { limit: 1 }))[0];
    assert.ok(row, "there is a client with the email " + email);
    return person("client", row);
  };
  rig.asStaff = async function (role, name) {
    const row = await rig.store.insert("staff", { email: (name || role).toLowerCase() + (sessions + 1) + "@example.com", name: name || role, role: role, active: true });
    return person("staff", row);
  };
  rig.owner = await rig.asStaff("owner", "Olive");
  rig.staff = await rig.asStaff("staff", "Sam");

  let person_ = 0;
  rig.someone = function (more) {
    person_ += 1;
    return Object.assign({ name: "Pat Sample " + String.fromCharCode(64 + ((person_ - 1) % 26) + 1), email: "pat" + person_ + "@example.com", phone: "555-010-" + String(1000 + person_).slice(-4) }, more);
  };
  rig.idem = function () { return globalThis.crypto.randomUUID(); };
  rig.at = function (text) { return when(text, config.tz); };
  rig.rows = function (table, where) { return rig.store.find(table, where || {}, {}); };

  /* The books: for every payment the gateway knows about, what it says was taken and given
     back is what our rows say. No booking is confirmed on a payment that failed. Nothing is
     used twice. Run it at the end of every scenario. */
  rig.check = async function () {
    const payments = await rig.rows("payments");
    for (const payment of payments) {
      assert.ok(payment.refunded_cents <= Math.max(payment.captured_cents, 0), payment.id + ": refunded more than was taken");
      if (!payment.intent_id || payment.sample || payment.status === "open") continue;
      const state = await rig.gateway.get(payment.intent_id);
      if (payment.status === "succeeded" && payment.mode !== "setup") {
        assert.equal(payment.captured_cents, state.capturedCents, payment.id + ": taken, ours against the gateway's");
        assert.equal(payment.refunded_cents, state.refundedCents, payment.id + ": given back, ours against the gateway's");
      }
      if (state.status === "succeeded" && payment.mode !== "setup") assert.equal(payment.status, "succeeded", payment.id + ": the gateway took money that we do not know about");
    }
    const units = new Map();
    const active = (await rig.rows("reservations")).filter(function (row) { return row.active; });
    for (const one of active) {
      let used = 0;
      for (const other of active) if (other.resource_id === one.resource_id && other.start_at <= one.start_at && other.end_at > one.start_at) used += other.units;
      assert.ok(used <= one.capacity, one.resource_id + " holds " + used + " of " + one.capacity + " at " + new Date(one.start_at).toISOString());
      units.set(one.id, used);
    }
    for (const booking of await rig.rows("bookings")) {
      const own = active.filter(function (row) { return row.booking_id === booking.id; });
      const live = globalThis.CoreTables.liveBookingStatuses.includes(booking.status);
      assert.equal(own.length > 0, live, booking.ref + " is " + booking.status + " and holds " + own.length + " reservation(s)");
      if (booking.status === "pending") assert.ok(booking.hold_until, booking.ref + " is pending without an end");
    }
    for (const voucher of await rig.rows("vouchers")) {
      const moves = await rig.rows("voucher_moves", { voucher_id: voucher.id });
      const cents = moves.reduce(function (sum, move) { return sum + (move.delta_cents || 0); }, 0);
      assert.equal(voucher.balance_cents || 0, cents, voucher.id + ": the balance is what its moves add up to");
      assert.ok((voucher.balance_cents || 0) >= 0 && (voucher.uses_left === null || voucher.uses_left >= 0), voucher.id + ": below zero");
    }
    for (const row of await rig.rows("stock")) assert.ok(row.left === null || row.left >= 0, row.id + ": stock below zero");
    const errors = logged.filter(function (entry) { return entry && entry.level === "error"; });
    assert.deepEqual(errors, [], "nothing unexpected in the log");
  };

  rig.close = made.close || (async function () {});
  return rig;
}

/* On device storage and the demo gateway, in memory. */
export async function start(shop, options) {
  await load();
  const settings = Object.assign({ at: "2027-01-05 09:00", demo: false }, options);
  const clock = makeClock(when(settings.at, shop.tz), shop.tz);
  const store = globalThis.CoreStoreLocal.open(shop.id, { memory: true, now: clock.now });
  const gateway = globalThis.CoreGatewayDemo.open(shop.id, { memory: true, now: clock.now });
  return build(shop, {
    clock: clock, store: store, gateway: gateway, demo: settings.demo, mail: settings.mail, files: settings.files,
    play: function (intentId, outcome) { return gateway.finish(intentId, outcome); }
  });
}
