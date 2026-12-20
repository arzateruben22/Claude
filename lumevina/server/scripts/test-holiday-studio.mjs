// The holiday skincare sale at the studio (Dec 19 2026, Evelyn: "the products are still showing up at full price when I check clients
// out"). Studio's visit checkout (_shared/visits.ts → quoteVisit) and a New sale (_shared/sales.ts → recordSale) take it by themselves on
// Dec 18–21 (California time), and stop by themselves after. One promotion per visit or order, never stacked.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-holiday-studio.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const env = { RESEND_API_KEY: "re_test", OWNER_EMAIL: "evelyn@example.com", SITE_URL: "https://example.com" };
globalThis.Deno = { env: { get: (k) => env[k] }, serve: () => {} };
const net = makeNet();
const quiet = console.error; console.error = () => {};
const V = await import("../functions/_shared/visits.ts");
const S = await import("../functions/_shared/sales.ts");

let passed = 0, failed = 0;
const test = async (name, fn) => {
  try { await fn(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const realNow = Date.now;
const at = async (iso, fn) => { Date.now = () => Date.parse(iso); try { return await fn(); } finally { Date.now = realNow; } };
const SALE = "2026-12-19T20:00:00Z", AFTER = "2026-12-22T08:30:00Z", LAST_MINUTE = "2026-12-22T07:59:00Z";   // Dec 21 11:59 pm in California
const products = [
  { id: "serum", name: "Serum", brand: "Circadia", price_cents: 8000, stock: 10, category: "Serums" },
  { id: "cleanser", name: "Cleanser", brand: "Circadia", price_cents: 4000, stock: 10, category: "Cleansers" },
  { id: "spf", name: "SPF", brand: "Circadia", price_cents: 13000, stock: 10, category: "Sunscreen" },
  { id: "zinc", name: "Zinc", brand: "Acme", price_cents: 3000, stock: 10, category: "Supplements" },
];
const db = (more = {}) => makeDb({ products, site_settings: [], memberships: [], ...more });
const visit = (over = {}) => ({ id: "v1", status: "held", guest_email: "bea@example.com", guest_name: "Bea Lane", services: ["lumevina-custom-facial"], date: "2026-12-19", start_min: 780,
  total_cents: 20000, deposit_cents: 5000, consent: { signature: "B" }, ...over });
const q = (b, input, iso = SALE, d = db()) => at(iso, () => V.quoteVisit(d, b, input));
const line = (qt, re) => qt.lines.find((l) => re.test(l.label));

console.log("\nA booked visit's checkout");
await test("20% off skincare, by itself: the line says so and the total comes down", async () => {
  const r = await q(visit(), { products: [{ id: "serum", qty: 1 }] });
  assert.equal(line(r, /Holiday sale/).cents, -1600); assert.match(line(r, /Holiday sale/).label, /20% off skincare/);
  assert.equal(r.due_cents, 20000 + 8000 - 1600 - 5000); assert.equal(r.holiday_sale_pct, 20); assert.equal(r.full_price, false);
});
await test("25% off all of it from $200 of skincare at regular price ($210 here)", async () => {
  const r = await q(visit(), { products: [{ id: "serum", qty: 1 }, { id: "spf", qty: 1 }] });
  assert.equal(r.holiday_sale_pct, 25); assert.equal(line(r, /Holiday sale/).cents, -(2000 + 3250));
});
await test("under $200 of skincare stays at 20%; supplements aren't skincare and don't count", async () => {
  const r = await q(visit(), { products: [{ id: "serum", qty: 1 }, { id: "cleanser", qty: 2 }, { id: "zinc", qty: 2 }] });   // $160 skincare + $60 supplements
  assert.equal(r.holiday_sale_pct, 20); assert.equal(line(r, /Holiday sale/).cents, -3200);
});
await test("after Dec 21 (California time): regular prices again, by themselves; up to 11:59 pm on the 21st it's still on", async () => {
  const r = await q(visit(), { products: [{ id: "serum", qty: 1 }] }, AFTER);
  assert.equal(line(r, /Holiday sale/), undefined); assert.equal(r.due_cents, 20000 + 8000 - 5000);
  assert.equal((await q(visit(), { products: [{ id: "serum", qty: 1 }] }, LAST_MINUTE)).holiday_sale_pct, 20);
  assert.equal((await q(visit(), { products: [{ id: "serum", qty: 1 }] }, "2026-12-18T07:59:00Z")).holiday_sale_pct, null, "Dec 17 11:59 pm: not yet");
});
await test("a member gets the sale instead of their 10% (never both)", async () => {
  const d = db({ memberships: [{ id: "m1", email: "bea@example.com", plan: "glow", status: "active", credits: 0, created_at: "2026-11-01T00:00:00Z" }] });
  const r = await q(visit(), { products: [{ id: "serum", qty: 1 }] }, SALE, d);
  assert.equal(line(r, /Member .*skincare/), undefined); assert.equal(line(r, /Holiday sale/).cents, -1600);
  const after = await q(visit(), { products: [{ id: "serum", qty: 1 }] }, AFTER, d);
  assert.equal(line(after, /Member 10% off skincare/).cents, -800, "after the sale, the member's 10% is back");
});
await test("her typed discount isn't added on top, and Glow Points wait (one promotion)", async () => {
  const r = await q(visit(), { products: [{ id: "serum", qty: 1 }], discount_cents: 1000, points: 100 });
  assert.match(r.discount_refused, /holiday sale/); assert.equal(line(r, /^Discount/), undefined);
  assert.equal(r.points, 0); assert.match(r.points_refused, /holiday sale/);
});
await test("a visit that already has a promotion keeps it; the sale isn't added and the quote says why", async () => {
  const special = { signature: "B", holiday: { booked_on: "2026-12-18", special: { lines: [{ id: "lumevina-custom-facial", regular_cents: 20000, promo_cents: 18000 }], off_cents: 2000 }, label: "x" } };
  for (const [name, b, why] of [["flash", visit({ flash: true }), /opening/],
    ["friend's code", visit({ referral_code: "GLOW-ABCD" }), /friend/], ["welcome", visit({ reward: "welcome", reward_cents: 1000 }), /welcome/]]) {
    const r = await q(b, { products: [{ id: "serum", qty: 1 }] });
    assert.equal(line(r, /Holiday sale/), undefined, name); assert.match(r.holiday_refused, why, name);
  }
});
await test("the holiday facial special and the skincare sale both apply: the special on the facial, the sale on the skincare", async () => {
  const special = { signature: "B", holiday: { booked_on: "2026-12-18", special: { lines: [{ id: "lumevina-custom-facial", regular_cents: 20000, promo_cents: 18000 }], off_cents: 2000 }, label: "x" } };
  const r = await q(visit({ consent: special }), { products: [{ id: "serum", qty: 1 }] });
  assert.equal(line(r, /Holiday special/).cents, -2000); assert.equal(line(r, /Holiday sale/).cents, -1600);
  assert.equal(r.holiday_refused, null); assert.equal(r.holiday_sale_pct, 20);
  // still nothing on top: a typed discount, Glow Points and the member's % wait
  const t = await q(visit({ consent: special }), { products: [{ id: "serum", qty: 1 }], discount_cents: 1000, points: 100 });
  assert.equal(line(t, /^Discount/), undefined); assert.match(t.discount_refused, /holiday special and the holiday sale/);
  assert.equal(t.points, 0); assert.equal(line(t, /Glow Points/), undefined);
  // and each item has one discount: the facial isn't in the sale, the serum isn't in the special
  assert.equal(r.lines.filter((l) => l.cents < 0 && !/Deposit/.test(l.label)).length, 2);
  // after the sale, the special's locked price stays and skincare is back to regular price
  const after = await q(visit({ consent: special }), { products: [{ id: "serum", qty: 1 }] }, AFTER);
  assert.equal(line(after, /Holiday sale/), undefined); assert.equal(line(after, /Holiday special/).cents, -2000);
});
await test("no products, or only supplements: nothing changes", async () => {
  const r = await q(visit(), { products: [{ id: "zinc", qty: 1 }] });
  assert.equal(r.holiday_sale_pct, null); assert.equal(r.holiday_refused, null);
});

console.log("\nA New sale (walk-in)");
const sale = (input, iso = SALE, d = db()) => at(iso, async () => { globalThis.__db = d; const r = await S.recordSale(d, { email: "cam@example.com", name: "Cam Lee", method: "cash", ...input }); return { r, d }; });
await test("skincare 20% off by itself; the order lines carry the regular price and the sale (receipt says it)", async () => {
  const { r } = await sale({ items: [{ id: "serum", qty: 1 }, { id: "zinc", qty: 1 }] });
  assert.equal(r.ok, true);
  const it = r.order.items.find((i) => i.id === "serum");
  assert.equal(it.price_cents, 6400); assert.equal(it.base_cents, 8000); assert.equal(it.holiday_pct, 20);
  assert.equal(r.order.items.find((i) => i.id === "zinc").price_cents, 3000);
  assert.equal(r.order.subtotal_cents, 9400);
});
await test("25% from $200 of skincare; a typed discount isn't taken", async () => {
  const { r } = await sale({ items: [{ id: "serum", qty: 1 }, { id: "spf", qty: 1 }], discount_cents: 2000 });
  assert.equal(r.order.subtotal_cents, 6000 + 9750); assert.ok(!r.order.items.some((i) => i.id === "discount"));
});
await test("a price she typed for a line is her price (no sale on top of it)", async () => {
  const { r } = await sale({ items: [{ id: "serum", qty: 1 }], prices: { "p:serum": 7000 } });
  const it = r.order.items.find((i) => i.id === "serum");
  assert.equal(it.price_cents, 7000); assert.equal(it.holiday_pct, undefined);
});
await test("after the sale: regular prices and her discount as before", async () => {
  const { r } = await sale({ items: [{ id: "serum", qty: 1 }], discount_cents: 1000 }, AFTER);
  assert.equal(r.order.items.find((i) => i.id === "serum").price_cents, 8000); assert.equal(r.order.subtotal_cents, 7000);
});

console.error = quiet;
console.log(`\n${passed} passed, ${failed} failed\n`);
process.exit(failed ? 1 : 0);
