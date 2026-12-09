// Tests for Studio's Payments list (Dec 9 2026): each Stripe payment is named the way Evelyn thinks of it (deposit,
// visit, studio sale, online order, membership, fee, Tap to Pay), with the client and what it was for, plus refunds and
// bank deposits.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-payments.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", STRIPE_SECRET_KEY: "sk_test_x", SITE_URL: "https://example.com" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };

const net = { pis: [], refunds: [], payouts: [], down: false, urls: [] };
globalThis.fetch = async (url) => {
  const u = String(url), json = (status, data) => ({ ok: status < 300, status, json: async () => data });
  net.urls.push(u);
  if (u.startsWith("https://api.stripe.com/v1/payment_intents?")) return net.down ? json(500, { error: { message: "down" } }) : json(200, { data: net.pis, has_more: false });
  if (u.startsWith("https://api.stripe.com/v1/refunds?")) return json(200, { data: net.refunds });
  if (u.startsWith("https://api.stripe.com/v1/payouts?")) return json(200, { data: net.payouts });
  return json(200, {});
};

const P = await import("../functions/_shared/payments.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { net.pis = []; net.refunds = []; net.payouts = []; net.down = false; net.urls = []; await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const card = (brand = "visa", last4 = "4242", extra = {}) => ({ payment_method_details: { type: "card", card: { brand, last4 } }, billing_details: {}, amount_refunded: 0, ...extra });
const bt = (fee, status = "available", available_on = 1_800_000_000) => ({ fee, net: 0, status, available_on });
const pi = (id, cents, more = {}) => ({ id, status: "succeeded", amount: cents, amount_received: cents, created: 1_799_000_000, livemode: true, metadata: {}, payment_method_types: ["card"], latest_charge: card(), ...more });

await test("each payment is named by what the site put on it", async () => {
  const cases = [
    [pi("pi_dep", 5000, { description: "Deposit · Glow Premium Facial", metadata: { kind: "booking", booking_id: "b1" } }), "deposit", "Booking deposit"],
    [pi("pi_vis", 26000, { description: "Visit · Glow Premium Facial", metadata: { kind: "visit", booking_id: "b1" } }), "visit", "Visit checkout"],
    [pi("pi_sale", 4600, { description: "Lumevina Aesthetics Spa, at the studio: Cleanser", metadata: { kind: "sale", order_id: "o2" } }), "studio", "Studio sale"],
    [pi("pi_link", 4600, { description: "Lumevina Aesthetics Spa, at the studio", metadata: { order_id: "o2" } }), "studio", "Studio sale"],
    [pi("pi_shop", 7500, { description: "Lumevina Aesthetics Spa order", metadata: { order_id: "o1" } }), "shop", "Online order"],
    [pi("pi_mem", 26000, { description: "Subscription creation", customer: "cus_1" }), "membership", "Membership"],
    [pi("pi_ns", 13000, { description: "No-show fee", metadata: { kind: "fee", booking_id: "b1" } }), "fee", "No-show fee"],
    [pi("pi_lc", 6500, { description: "Cancellation / rescheduling fee", metadata: { kind: "fee", booking_id: "b1" } }), "fee", "Late-cancel fee"],
    [pi("pi_tap", 9000, { payment_method_types: ["card_present"], latest_charge: { payment_method_details: { type: "card_present", card_present: { brand: "mastercard", last4: "1111" } } } }), "tap", "Tap to Pay"],
    [pi("pi_tapv", 9000, { description: "Visit · Brow Wax", metadata: { kind: "visit", booking_id: "b1" }, payment_method_types: ["card_present"] }), "visit", "Visit · Tap to Pay"],
    [pi("pi_x", 1000), "other", "Other payment"],
  ];
  for (const [p, kind, label] of cases) assert.deepEqual(P.kindOf(p), { kind, label }, p.id);
});

await test("the list names the client and what it was for, from our bookings, orders and memberships", async () => {
  const db = makeDb({
    bookings: [{ id: "b1", guest_name: "Ana Reyes", guest_email: "ana@example.com", services: ["glow-premium-facial"], date: "2026-12-12" }],
    orders: [{ id: "o1", ref: "LUM-AB12CD34", name: "Mia Chen", email: "mia@example.com", items: [{ name: "Barrier Balance Creamy Cleanser", qty: 2 }], gifts: [] }],
    memberships: [{ stripe_customer_id: "cus_1", name: "Jo Park", email: "jo@example.com", plan: "ageless" }],
  });
  net.pis = [
    pi("pi_dep", 5000, { description: "Deposit · Glow Premium Facial", metadata: { kind: "booking", booking_id: "b1" }, latest_charge: card("visa", "4242", { balance_transaction: bt(175, "pending", 1_799_200_000) }) }),
    pi("pi_shop", 7500, { description: "Lumevina Aesthetics Spa order", metadata: { order_id: "o1" }, latest_charge: card("amex", "0005", { balance_transaction: bt(248) }) }),
    pi("pi_mem", 26000, { description: "Subscription creation", customer: "cus_1" }),
    pi("pi_walkin", 9000, { payment_method_types: ["card_present"], latest_charge: { payment_method_details: { type: "card_present", card_present: { brand: "visa", last4: "9999" } }, billing_details: { name: "Walk In" } } }),
    { ...pi("pi_failed", 5000), status: "requires_payment_method" },
  ];
  const r = await P.recentPayments(db, 30);
  assert.equal(r.payments.length, 4, "only money that came in");
  const by = Object.fromEntries(r.payments.map((x) => [x.id, x]));
  assert.equal(by.pi_dep.who, "Ana Reyes");
  assert.match(by.pi_dep.what, /Glow Premium/);
  assert.match(by.pi_dep.what, /Dec 12/);
  assert.equal(by.pi_dep.card, "Visa •••• 4242");
  assert.equal(by.pi_dep.fee_cents, 175);
  assert.equal(by.pi_dep.pending, true);
  assert.ok(by.pi_dep.available_on);
  assert.equal(by.pi_shop.who, "Mia Chen");
  assert.equal(by.pi_shop.what, "LUM-AB12CD34 · 2 × Barrier Balance Creamy Cleanser");
  assert.equal(by.pi_shop.pending, false);
  assert.equal(by.pi_mem.who, "Jo Park");
  assert.equal(by.pi_mem.what, "Glow Premium membership");
  assert.equal(by.pi_walkin.label, "Tap to Pay");
  assert.equal(by.pi_walkin.who, "Walk In");
  assert.equal(by.pi_walkin.card, "Visa •••• 9999");
  assert.equal(by.pi_dep.url, "https://dashboard.stripe.com/payments/pi_dep");
  assert.equal(r.live, true);
});

await test("refunds come back as money out, tied to the payment they undid; bank deposits are listed", async () => {
  const db = makeDb({ bookings: [{ id: "b1", guest_name: "Ana Reyes", services: ["glow-premium-facial"], date: "2026-12-12" }] });
  net.pis = [pi("pi_dep", 5000, { description: "Deposit · Glow Premium Facial", metadata: { kind: "booking", booking_id: "b1" } })];
  net.refunds = [{ id: "re_1", status: "succeeded", amount: 5000, created: 1_799_100_000, payment_intent: "pi_dep" }, { id: "re_2", status: "failed", amount: 100 }];
  net.payouts = [{ amount: 21450, arrival_date: 1_799_300_000, status: "in_transit" }, { amount: 50000, arrival_date: 1_798_000_000, status: "paid" }];
  const r = await P.recentPayments(db, 30);
  assert.equal(r.refunds.length, 1);
  assert.equal(r.refunds[0].cents, -5000);
  assert.equal(r.refunds[0].who, "Ana Reyes");
  assert.match(r.refunds[0].what, /^Booking deposit/);
  assert.deepEqual(r.payouts.map((x) => [x.cents, x.status]), [[21450, "in_transit"], [50000, "paid"]]);
});

await test("test-mode links go to Stripe's test dashboard; nothing to look up means no database calls", async () => {
  net.pis = [pi("pi_t", 1000, { livemode: false })];
  const db = makeDb({});
  const r = await P.recentPayments(db, 7);
  assert.equal(r.live, false);
  assert.equal(r.payments[0].url, "https://dashboard.stripe.com/test/payments/pi_t");
  assert.match(net.urls[0], /created%5Bgte%5D=\d+/);
  assert.match(net.urls[0], /expand%5B%5D=data.latest_charge.balance_transaction/);
});

await test("when Stripe can't be reached, it says so instead of showing an empty list", async () => {
  net.down = true;
  assert.equal(await P.recentPayments(makeDb({}), 30), null);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
