// Tests for live carrier shipping rates (Evelyn, Dec 2 2026): the cheapest carrier rate for the client's ZIP, a faster one offered
// beside it, the flat $6 whenever live rates aren't set up or Shippo doesn't answer, and create-checkout putting them on
// Stripe's page (members and pickup still free).
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-shipping.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";

const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service", STRIPE_SECRET_KEY: "sk_test_x", SITE_URL: "https://example.com" };
let handler = null;
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => { handler = fn; } };

// the network: Shippo answers with whatever the test sets; Stripe's Checkout page is recorded
const net = { shippo: [], sessions: [], shippoReply: null, shippoFail: false };
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  const json = (status, data) => ({ ok: status < 300, status, json: async () => data });
  if (u.startsWith("https://api.goshippo.com/shipments")) {
    net.shippo.push({ auth: init.headers?.Authorization, body: JSON.parse(init.body) });
    if (net.shippoFail) throw new Error("network down");
    return json(200, net.shippoReply);
  }
  if (u.includes("api.stripe.com/v1/checkout/sessions")) {
    net.sessions.push(Object.fromEntries(init.body));
    return json(200, { id: "cs_test_1", url: "https://checkout.stripe.test/cs_test_1" });
  }
  if (u.includes("api.stripe.com")) return json(200, { id: "cus_1" });
  return json(200, {});
};

const S = await import("../functions/_shared/shipping.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const RATES = { rates: [
  { amount: "9.40", currency: "USD", provider: "USPS", servicelevel: { name: "Priority Mail" }, estimated_days: 2 },
  { amount: "6.85", currency: "USD", provider: "USPS", servicelevel: { name: "Ground Advantage" }, estimated_days: 4 },
  { amount: "24.10", currency: "USD", provider: "UPS", servicelevel: { name: "Next Day Air" }, estimated_days: 1 },
] };
const live = () => { env.SHIPPO_API_KEY = "shippo_test_abc"; env.SHIP_FROM_ZIP = "90000"; net.shippoReply = RATES; net.shippoFail = false; };
const off = () => { delete env.SHIPPO_API_KEY; delete env.SHIP_FROM_ZIP; };

console.log("\nThe price");
await test("the cheapest carrier rate comes first, with the cheapest 2-day one beside it", async () => {
  live();
  const o = await S.liveRates([{ qty: 1, category: "Serums" }], "91364");
  assert.deepEqual(o, [{ label: "USPS Ground Advantage", cents: 685, days: 4 }, { label: "USPS Priority Mail", cents: 940, days: 2 }]);
  const sent = net.shippo.at(-1);
  assert.equal(sent.auth, "ShippoToken shippo_test_abc");
  assert.equal(sent.body.address_to.zip, "91364");
  assert.equal(sent.body.address_from.zip, "90000");
});
await test("the parcel: one serum in a mailer (3 oz + 1 oz packaging); four items in the medium box", () => {
  assert.deepEqual(S.parcelFor([{ qty: 1, category: "Serums" }]), { pack: "mailer", oz: 4, length: 10, width: 6, height: 1 });
  const big = S.parcelFor([{ qty: 2, category: "Cleansers" }, { qty: 2, category: "Serums" }]);
  assert.equal(big.pack, "medium");
  assert.deepEqual([big.length, big.width, big.height], [8, 8, 6]);
  assert.equal(big.oz, 9 * 2 + 3 * 2 + 7);
});
await test("a product Evelyn has weighed uses its own weight", () => {
  assert.equal(S.ozOf({ qty: 1, category: "Serums", weight_oz: 7.5 }), 7.5);
  assert.equal(S.ozOf({ qty: 1, category: "Unknown" }), 6);
});
await test("no Shippo key, no ZIP, Shippo down or an empty answer: no live price (the shop charges the flat $6)", async () => {
  off();
  assert.equal(await S.liveRates([{ qty: 1 }], "91364"), null);
  live();
  assert.equal(await S.liveRates([{ qty: 1 }], "abc"), null);
  net.shippoFail = true;
  assert.equal(await S.liveRates([{ qty: 1 }], "91364"), null);
  net.shippoFail = false; net.shippoReply = { rates: [] };
  assert.equal(await S.liveRates([{ qty: 1 }], "91364"), null);
  assert.equal(S.FLAT_CENTS, 600);
});
await test("a ZIP+4 is read as its 5 digits", () => {
  assert.equal(S.cleanZip("91364-1234"), "91364");
  assert.equal(S.cleanZip("9136"), "");
});

console.log("\nOn Stripe's page (create-checkout)");
await import("../functions/create-checkout/index.ts");
const products = [{ id: "lm-serum", name: "Serum", brand: "Lumevina", category: "Serums", price_cents: 5000, stock: 5, hidden: false, kind: "product", consult: false }];
const checkout = async (body) => {
  net.sessions.length = 0;
  const db = makeDb({ products, request_log: [], contacts: [], orders: [] });
  globalThis.__db = db;
  const res = await handler(new Request("https://x/functions/v1/create-checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "a@example.com", items: [{ id: "lm-serum", qty: 1 }], ...body }) }));
  return { status: res.status, session: net.sessions[0], order: db.tables.orders[0] };
};
await test("shipping to a ZIP: Stripe's page offers the live rates, cheapest first, and the order keeps the cheapest", async () => {
  live();
  const { session, order } = await checkout({ delivery: "ship", zip: "91364" });
  assert.equal(session["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "685");
  assert.equal(session["shipping_options[0][shipping_rate_data][display_name]"], "USPS Ground Advantage");
  assert.equal(session["shipping_options[1][shipping_rate_data][fixed_amount][amount]"], "940");
  assert.equal(session["metadata[ship_zip]"], "91364");
  assert.equal(order.shipping_cents, 685);
});
await test("without live rates it's the flat $6, one option", async () => {
  off();
  const { session, order } = await checkout({ delivery: "ship", zip: "91364" });
  assert.equal(session["shipping_options[0][shipping_rate_data][fixed_amount][amount]"], "600");
  assert.equal(session["shipping_options[1][shipping_rate_data][fixed_amount][amount]"], undefined);
  assert.equal(order.shipping_cents, 600);
});
await test("pickup is free and doesn't ask Shippo", async () => {
  live();
  const before = net.shippo.length;
  const { order } = await checkout({ delivery: "pickup", zip: "91364" });
  assert.equal(order.shipping_cents, 0);
  assert.equal(net.shippo.length, before);
});

console.log("\nOne shipment (Evelyn, Dec 9 2026)");
const order3 = async (items) => {
  off();
  const db = makeDb({ request_log: [], contacts: [], orders: [], products: [
    { id: "fr-cleanser", name: "Cleanser", brand: "Face Reality", price_cents: 3000, stock: 4, hidden: false, kind: "product", consult: false },
    { id: "fr-serum", name: "Serum FR", brand: "Face Reality", price_cents: 5000, stock: 0, hidden: false, kind: "product", consult: false },
    { id: "cd-mist", name: "Mist", brand: "Circadia", price_cents: 4000, stock: 3, hidden: false, kind: "product", consult: false }] });
  globalThis.__db = db;
  const res = await handler(new Request("https://x/functions/v1/create-checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "a@example.com", delivery: "ship", zip: "91364", items }) }));
  const o = db.tables.orders[0];
  return { status: res.status, by: Object.fromEntries((o?.items ?? []).map((i) => [i.id, i.fulfill])), kind: o?.fulfillment };
};
await test("one item out of stock: the whole order ships from the supplier, nothing from her shelf", async () => {
  const r = await order3([{ id: "fr-cleanser", qty: 1 }, { id: "fr-serum", qty: 1 }]);
  assert.equal(r.status, 200); assert.deepEqual(r.by, { "fr-cleanser": "drop", "fr-serum": "drop" }); assert.equal(r.kind, "drop");
});
await test("everything on her shelf: it ships from the spa as before", async () => {
  const r = await order3([{ id: "fr-cleanser", qty: 1 }]);
  assert.deepEqual(r.by, { "fr-cleanser": "spa" });
});
await test("a brand the supplier can't send (Circadia) still ships from her shelf", async () => {
  const r = await order3([{ id: "fr-serum", qty: 1 }, { id: "cd-mist", qty: 1 }]);
  assert.deepEqual(r.by, { "fr-serum": "drop", "cd-mist": "spa" });
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
