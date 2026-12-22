/* The test rig on the real things: Postgres, as the role core_app, and the
   Stripe adapter talking to the stand-in for Stripe.

     import { start } from "../server/test/harness-pg.mjs";
     import { barber } from "./shops.mjs";

     const rig = await start(barber(), { at: "2027-01-05 09:00" });
     ...                                        // everything ../../test/harness.mjs says a rig can do
     await rig.close();

   It is the same rig, made by the same build() function, so a scenario written
   once runs on both. Not for ctx.demo: a demo runs in the page, never here.

   On top of it a rig has

     rig.stub       the stand-in for Stripe (see stripe-stub.mjs): its requests,
                    refunds and disputes made in its dashboard, events, failures
     rig.play(payment, outcome)   what rig.pay does at Stripe, without the page asking
                    to settle: the phone ran out of power
     rig.db         the database: rig.db.admin to look behind the scenes as the
                    superuser, rig.db.connect({ max: 20 }) for more connections

   The clock is the stub's own, so moving it does what falls due at Stripe in
   between: plans renew, holds lapse, first bills nobody paid are given up.

   rig.gateway also has finish, saveCard and dispute, as the demo gateway does,
   so that a scenario may use them on either rig.

   A database is slow to make and quick to empty, so close() empties it and
   keeps it for the next rig of the same file. A rig that a test starts is closed
   when that test is done, so a test need not do it; one that is started outside
   the tests stays for the whole file. At the end every database is dropped. */

import { after, afterEach, beforeEach } from "node:test";
import { build, load, when } from "../../test/harness.mjs";
import { makeStore } from "../store-pg.mjs";
import { makeGateway } from "../gateway-stripe.mjs";
import { freshDatabase } from "./pg.mjs";
import { startStripeStub } from "./stripe-stub.mjs";

export { load, when }; // so that a scenario needs only one import

/* Obviously made up. The stub takes no other. */
export const STUB_KEYS = { secretKey: "sk_test_stub", publishableKey: "pk_test_stub", webhookSecret: "whsec_stub" };

/* What each outcome means to Stripe: its own test payment methods. */
const CARDS = { ok: "pm_card_visa", declined: "pm_card_chargeDeclined", needs_bank: "pm_card_authenticationRequired" };

/* The three saved cards of the demo gateway: works, is declined later, needs the bank every time. */
const SAVED = { good: "pm_card_visa", declined: "pm_card_chargeCustomerFail", needsBank: "pm_card_authenticationRequired" };

const UNITS = { m: 60 * 1000, h: 60 * 60 * 1000, d: 24 * 60 * 60 * 1000 };

const free = []; // emptied databases, waiting for the next rig
const open = new Set(); // rigs that are still running
const ofThisTest = new Set(); // the ones among them that the running test started
let depth = 0; // 1 inside a test, 2 inside a test in a test
let made = 0;

async function takeDatabase() {
  if (free.length) return free.pop();
  made += 1;
  const db = await freshDatabase("rig_" + made);
  // Few, and let go when idle: several files run at once on one server.
  db.pool = db.connect({ max: 6, idle_timeout: 1 });
  return db;
}

/* "25h", "3d", "90m" or plain milliseconds. */
function span(value) {
  if (typeof value === "number") return value;
  const found = /^(\d+(?:\.\d+)?)([mhd])$/.exec(value);
  if (!found) throw new Error("harness-pg: not a length of time: " + value);
  return Math.round(Number(found[1]) * UNITS[found[2]]);
}

/* The customer completes the payment step at the stub. */
function finish(stub, intentId, outcome) {
  const card = CARDS[outcome];
  if (!card) throw new Error("harness-pg: the outcome must be ok, declined or needs_bank");
  const now = stub.find(intentId).status;
  if (outcome === "ok") {
    if (now === "succeeded" || now === "requires_capture") return stub.find(intentId); // a second tap on the button
    if (now === "requires_action") return stub.confirm(intentId, null, { approve: true });
  }
  // Paid, or closed: the demo gateway refuses that with this code, so the two rigs do the same.
  if (now === "succeeded" || now === "requires_capture" || now === "canceled") throw Object.assign(new Error("harness-pg: the customer can not pay an intent that is " + now), { code: "gateway", status: 400 });
  return stub.confirm(intentId, card);
}

/* The adapter, plus the three things only the demo gateway can do by itself. */
function gatewayFor(stub) {
  const gateway = makeGateway(Object.assign({}, STUB_KEYS, { apiBase: stub.url, testMode: true, now: stub.now, sleep: async () => {} }));
  let saves = 0;
  return Object.assign({}, gateway, {
    finish: async (intentId, outcome) => {
      finish(stub, intentId, outcome);
      return gateway.get(intentId);
    },
    saveCard: async (customerId, which) => {
      saves += 1;
      const step = await gateway.open({ id: "py_rig_saves_" + saves, mode: "setup", customerId, meta: {} });
      return stub.confirm(step.intentId, SAVED[which], { approve: true }).payment_method;
    },
    dispute: async (intentId) => {
      stub.dispute(intentId);
      return gateway.get(intentId);
    }
  });
}

export async function start(shop, options) {
  await load();
  const settings = Object.assign({ at: "2027-01-05 09:00", demo: false }, options);
  if (settings.demo) throw new Error("harness-pg: a demo runs on the device only. Leave this scenario out on Postgres.");

  let base = when(settings.at, shop.tz);
  const stub = await startStripeStub({ webhookSecret: STUB_KEYS.webhookSecret, now: () => base });
  const clock = {
    now: stub.now,
    set: (to) => {
      const by = (typeof to === "string" ? when(to, shop.tz) : to) - stub.now();
      if (by >= 0) stub.advance(by);
      else base += by;
      return stub.now();
    },
    forward: (by) => {
      stub.advance(span(by));
      return stub.now();
    }
  };

  const db = await takeDatabase();
  let closed = false;
  const close = async () => {
    if (closed) return;
    closed = true;
    open.delete(close);
    ofThisTest.delete(close);
    await stub.close();
    await db.clear();
    free.push(db);
  };
  open.add(close);
  if (depth > 0) ofThisTest.add(close);

  const rig = await build(shop, {
    clock,
    store: makeStore(db.pool, shop.id, { now: clock.now }),
    gateway: gatewayFor(stub),
    demo: false,
    mail: settings.mail,
    files: settings.files,
    linkKey: settings.linkKey,
    play: async (intentId, outcome) => finish(stub, intentId, outcome),
    close
  });
  /* The customer completes the payment step and the page never asks to settle. payment: what a *.start gave. */
  const play = async (payment, outcome) => finish(stub, (await rig.store.get("payments", payment.id)).intent_id, outcome || "ok");
  return Object.assign(rig, { stub, db, play });
}

/* Closes what is still open and drops every database. A test file does not need
   to call it: it runs by itself when all the tests of the file are done. */
export async function stop() {
  for (const close of [...open]) await close();
  await Promise.all(free.splice(0).map((db) => db.drop()));
}

beforeEach(() => {
  depth += 1;
});

afterEach(async () => {
  depth -= 1;
  if (depth === 0) for (const close of [...ofThisTest]) await close();
});

after(stop);
