// Tests for Tap to Pay in the Stripe app (Dec 9 2026): Evelyn charges the client in Stripe's own app, then taps
// "Paid with Tap to Pay" in Studio. The server finds that payment by its amount (in person, last 30 minutes, not
// already claimed), puts the client and the order on it, and records the sale; when it isn't there, nothing is saved
// until she says to record it anyway.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-tap-to-pay.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", STRIPE_SECRET_KEY: "sk_test_x", SITE_URL: "https://example.com" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };

// Stripe's list of recent payments is whatever the test sets; updates to a payment are recorded
const net = { list: [], listFail: false, listUrls: [], updates: [] };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const json = (status, data) => ({ ok: status < 300, status, json: async () => data });
  if (u.startsWith("https://api.stripe.com/v1/payment_intents?")) {
    net.listUrls.push(u);
    if (net.listFail) return json(500, { error: { message: "down" } });
    return json(200, { data: net.list });
  }
  const m = u.match(/api\.stripe\.com\/v1\/payment_intents\/(pi_\w+)$/);
  if (m && init.method === "POST") { net.updates.push({ id: m[1], body: Object.fromEntries(init.body) }); return json(200, { id: m[1] }); }
  if (u.includes("api.stripe.com")) return json(200, { id: "x_1" });
  return json(200, {});
};

const S = await import("../functions/_shared/stripe.ts");
const sales = await import("../functions/_shared/sales.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { net.list = []; net.listFail = false; net.listUrls = []; net.updates = []; await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const tapped = (id, cents, extra = {}) => ({ id, status: "succeeded", amount: cents, amount_received: cents, payment_method_types: ["card_present"], metadata: {},
  latest_charge: { payment_method_details: { type: "card_present", card_present: { brand: "visa", last4: "4242" } } }, ...extra });

console.log("Tap to Pay in the Stripe app");

await test("finds an unclaimed in-person payment of the same amount, newest first, and labels the card", async () => {
  net.list = [tapped("pi_new", 18500), tapped("pi_old", 18500)];
  const r = await S.findTap(18500);
  assert.deepEqual(r, { found: true, id: "pi_new", card: "Visa •••• 4242" });
  const q = decodeURIComponent(net.listUrls[0]);
  assert.match(q, /created\[gte\]=\d+/);
  assert.match(q, /expand\[\]=data\.latest_charge/);
  const since = Number(q.match(/created\[gte\]=(\d+)/)[1]);
  assert.ok(Math.abs(Date.now() / 1000 - 30 * 60 - since) < 5, "looks back 30 minutes");
});

await test("skips other amounts, card-not-present, unfinished, invoices and payments already tied to an order or visit", async () => {
  net.list = [
    tapped("pi_amount", 18000),
    tapped("pi_web", 18500, { payment_method_types: ["card"] }),
    tapped("pi_pending", 18500, { status: "requires_payment_method" }),
    tapped("pi_invoice", 18500, { invoice: "in_1" }),
    tapped("pi_order", 18500, { metadata: { order_id: "o1" } }),
    tapped("pi_visit", 18500, { metadata: { booking_id: "b1" } }),
    tapped("pi_fee", 18500, { metadata: { kind: "no_show" } }),
  ];
  assert.deepEqual(await S.findTap(18500), { found: false, checked: true });
  net.list.push(tapped("pi_ok", 18500));
  assert.equal((await S.findTap(18500)).id, "pi_ok");
});

await test("Stripe not answering is reported as not checked", async () => {
  net.listFail = true;
  assert.deepEqual(await S.findTap(18500), { found: false, checked: false });
});

await test("claimTap puts the description and client on the Stripe payment", async () => {
  await S.claimTap("pi_9", { description: "Visit · Ana · Facial", metadata: { kind: "visit", booking_id: "b9", client: "Ana" } });
  assert.equal(net.updates.length, 1);
  assert.equal(net.updates[0].id, "pi_9");
  assert.equal(net.updates[0].body.description, "Visit · Ana · Facial");
  assert.equal(net.updates[0].body["metadata[booking_id]"], "b9");
  assert.equal(net.updates[0].body["metadata[kind]"], "visit");
});

const sale = { email: "client@example.com", name: "Test Client", custom: [{ label: "Brow tint", cents: 1500 }], method: "tap_app" };

await test("a sale paid with Tap to Pay: no payment found → nothing saved, Studio is told the amount", async () => {
  const db = makeDb({ contacts: [{ email: "client@example.com", name: "Test Client" }] });
  const r = await sales.recordSale(db, sale);
  assert.equal(r.ok, false);
  assert.equal(r.reason, "tap_not_found");
  assert.equal(r.cents, 1500);
  assert.equal(r.checked, true);
  assert.equal((db.tables.orders ?? []).length, 0, "no order saved");
});

await test("a sale paid with Tap to Pay: the payment is found, claimed for the order and recorded as paid", async () => {
  net.list = [tapped("pi_tap", 1500)];
  const db = makeDb({ contacts: [{ email: "client@example.com", name: "Test Client" }] });
  const r = await sales.recordSale(db, sale);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.deepEqual(r.tap, { card: "Visa •••• 4242" });
  const order = db.tables.orders[0];
  assert.equal(order.total_cents, 1500);
  const claim = net.updates.find((x) => x.id === "pi_tap");
  assert.ok(claim, "the Stripe payment is updated");
  assert.equal(claim.body["metadata[order_id]"], order.id);
  assert.equal(claim.body["metadata[kind]"], "sale");
  assert.match(claim.body.description, /Test Client · Brow tint/);
});

await test("a sale paid with Tap to Pay: record it anyway when she says so", async () => {
  const db = makeDb({ contacts: [{ email: "client@example.com", name: "Test Client" }] });
  const r = await sales.recordSale(db, { ...sale, unmatched: true });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(r.tap, null);
  assert.equal(db.tables.orders.length, 1);
  assert.equal(net.updates.length, 0, "no Stripe payment touched");
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
