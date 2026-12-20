// Studio → Analytics (Dec 19 2026): the real numbers, from the database, for any dates and the period before.
// Runs the real studio function's "report" action under Node with a fake database.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-report.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb } from "./test-policy/mock.mjs";

const KEY = "test-studio-key-0123456789";
const env = { STUDIO_KEY: KEY, SUPABASE_URL: "https://x.test", SUPABASE_SERVICE_ROLE_KEY: "svc" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const { buildReport, cleanRange } = await import("../functions/_shared/report.ts");

let passed = 0, failed = 0;
const test = async (name, f) => {
  try { await f(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};

const NOW = Date.parse("2026-12-19T20:00:00Z");   // Dec 19, noon in California
const bk = (o) => ({ guest_name: "Ana Ruiz", guest_email: "ana@example.com", status: "completed", services: ["lumevina-custom-facial"], total_cents: 20000,
  deposit_cents: 5000, paid_cents: 5000, balance_paid_cents: 15000, tip_cents: 0, points_redeemed: 0, flash: false, source: "web", fee_cents: null, reward: null, reward_cents: 0, ...o });
const seed = () => ({
  bookings: [
    // the period: Dec 1–15
    bk({ id: "b1", date: "2026-12-02", tip_cents: 3000, checkout: { lines: [{ label: "Lumevina Custom Facial", cents: 20000 }, { label: "Serum × 1", cents: 9000 },
      { label: "Holiday sale: 20% off skincare", cents: -1800 }, { label: "Sales tax (9.5% on products)", cents: 684 }, { label: "Deposit already paid", cents: -5000 }],
      products: [{ id: "serum", name: "Serum", qty: 1, price_cents: 9000 }], method: "card" }, balance_paid_cents: 22884, prev_last_visit: "2026-10-01" }),
    bk({ id: "b2", date: "2026-12-05", guest_name: "Bea Cole", guest_email: "bea@example.com", source: "app", services: ["new-client-consultation"], paid_cents: 5000, balance_paid_cents: 20000,
      consent: { holiday: { booked_on: "2026-12-18", special: { lines: [], off_cents: 2000 } } }, checkout: { lines: [], products: [], method: "cash" } }),
    bk({ id: "b3", date: "2026-12-08", guest_name: "Cy Dunn", guest_email: "cy@example.com", status: "no_show", paid_cents: 5000, balance_paid_cents: null, fee_cents: 5000, fee_kind: "no_show" }),
    bk({ id: "b4", date: "2026-12-09", guest_name: "Di Eve", guest_email: "di@example.com", status: "cancelled", paid_cents: 5000, balance_paid_cents: null }),
    bk({ id: "b5", date: "2026-12-12", guest_name: "Bea Cole", guest_email: "bea@example.com", status: "pending", balance_paid_cents: null }),
    bk({ id: "b8", date: "2026-12-14", guest_name: "Fay Gee", guest_email: "fay@example.com", referral_code: "GLOW-AB12", reward: "referral", reward_cents: 1500, paid_cents: 5000, balance_paid_cents: 13500, checkout: { lines: [], products: [] } }),
    // after the period: Ana booked again
    bk({ id: "b6", date: "2027-01-06", status: "pending", balance_paid_cents: null }),
    // the period before: Nov 16–30
    bk({ id: "b7", date: "2026-11-20", guest_name: "Gus Hay", guest_email: "gus@example.com", paid_cents: 5000, balance_paid_cents: 10000, checkout: { lines: [], products: [] } }),
    // older history: Fay had been before
    bk({ id: "b0", date: "2026-06-01", guest_name: "Fay Gee", guest_email: "fay@example.com" }),
  ],
  orders: [
    { id: "o1", ref: "LUM-AAA", status: "paid", email: "Ana@Example.com", name: "Ana Ruiz", source: "web", paid_at: "2026-12-03T18:00:00Z",
      items: [{ id: "spf", name: "SPF", qty: 2, price_cents: 4000, base_cents: 5000, holiday_pct: 20 }], gifts: [], subtotal_cents: 8000, shipping_cents: 800, tax_cents: 760, total_cents: 9560 },
    { id: "o2", ref: "LUM-BBB", status: "paid", email: "hal@example.com", name: "Hal Ivy", source: "web", paid_at: "2026-12-10T18:00:00Z",
      items: [], gifts: [{ amount_cents: 20000 }], subtotal_cents: 20000, shipping_cents: 0, tax_cents: 0, total_cents: 20000 },
    { id: "o3", ref: "LUM-CCC", status: "paid", email: "jo@example.com", name: "Jo Kay", source: "studio", paid_at: "2026-12-11T18:00:00Z",
      items: [{ id: "lumevina-custom-facial", name: "Custom Facial", qty: 1, price_cents: 20000, kind: "service" }, { id: "serum", name: "Serum", qty: 1, price_cents: 9000 },
        { id: "discount", name: "Discount", qty: 1, price_cents: -1000, kind: "adjust" }], gifts: [], subtotal_cents: 28000, shipping_cents: 0, tax_cents: 855, total_cents: 28855 },
    { id: "o4", ref: "LUM-DDD", status: "refunded", email: "x@example.com", paid_at: "2026-12-11T18:00:00Z", items: [], gifts: [], subtotal_cents: 5000, total_cents: 5000 },
    // Dec 16 at 1 AM UTC is still Dec 15 in California
    { id: "o5", ref: "LUM-EEE", status: "paid", email: "kim@example.com", name: "Kim Lu", source: "web", paid_at: "2026-12-16T01:00:00Z", items: [{ id: "spf", name: "SPF", qty: 1, price_cents: 5000 }], gifts: [], subtotal_cents: 5000, shipping_cents: 0, tax_cents: 0, total_cents: 5000 },
  ],
  membership_ledger: [
    { membership_id: "m1", kind: "billed", amount_cents: 17500, created_at: "2026-12-04T17:00:00Z" },
    { membership_id: "m1", kind: "used", amount_cents: null, created_at: "2026-12-05T17:00:00Z" },
  ],
  memberships: [
    { id: "m1", email: "ana@example.com", name: "Ana Ruiz", plan: "glow", price_cents: 17500, status: "active", credits: 2, started_at: "2026-11-04T17:00:00Z", billing_failed_at: null, on_hold: true },
    { id: "m2", email: "lee@example.com", name: "Lee Moe", plan: "ageless", price_cents: 26000, status: "cancelling", credits: 0, started_at: "2026-09-01T17:00:00Z", cancel_at: "2027-01-01T08:00:00Z" },
  ],
  gift_cards: [
    { code: "LUM-AAAA-AAAA", label: "Any treatment", amount_cents: 20000, balance_cents: 20000, status: "active", source: "sale", purchased_at: "2026-12-10T18:00:00Z" },
    { code: "LUM-BBBB-BBBB", label: "Holiday bonus · $25 · use Jan 1–Mar 31 · single use", amount_cents: 2500, balance_cents: 2500, status: "active", source: "sale", purchased_at: "2026-12-10T18:00:00Z" },
  ],
  page_views: [
    { at: "2026-12-02T18:00:00Z", visitor: "v1", source: "instagram" }, { at: "2026-12-02T19:00:00Z", visitor: "v1", source: "instagram" },
    { at: "2026-12-03T18:00:00Z", visitor: "v2", source: "google" }, { at: "2026-11-25T18:00:00Z", visitor: "v3", source: "direct" },
  ],
  contacts: [
    { email: "ana@example.com", name: "Ana Ruiz", last_visit: "2026-12-02", visits: 6 },
    { email: "old@example.com", name: "Olga Pine", last_visit: "2026-10-20", visits: 3 },
    { email: "gone@example.com", name: "Long Gone", last_visit: "2025-01-01", visits: 1 },
    { email: "soon@example.com", name: "Soon Back", last_visit: "2026-10-01", visits: 2 },
  ],
  client_plans: [
    { email: "ana@example.com", name: "Ana Ruiz", plan: { recs: { ids: ["spf", "toner"], note: "", at: "2026-12-01T00:00:00.000Z" } } },
    { email: "bea@example.com", name: "Bea Cole", plan: { recs: { ids: ["serum"], note: "", at: "2026-12-01T00:00:00.000Z" } } },
    { email: "nope@example.com", name: "No Recs", plan: { skinType: "Dry" } },
  ],
});
// Soon Back has a visit booked, so isn't "due back"
const withUpcoming = () => { const s = seed(); s.bookings.push(bk({ id: "b9", date: "2026-12-28", guest_email: "soon@example.com", status: "pending", balance_paid_cents: null })); return s; };

console.log("\nAnalytics report");
const R = await buildReport(makeDb(withUpcoming()), "2026-12-01", "2026-12-15", NOW);
const N = R.now;

await test("dates: the period before is the same length, just before", async () => {
  assert.equal(R.prev_from, "2026-11-16"); assert.equal(R.prev_to, "2026-11-30"); assert.equal(R.days, 15); assert.equal(R.by, "day"); assert.equal(R.series.length, 15);
  assert.equal(cleanRange("2026-12-15", "2026-12-01"), null); assert.equal(cleanRange("2026-12-01", "nope"), null); assert.equal(cleanRange("2025-01-01", "2026-12-31"), null);
  assert.deepEqual(cleanRange("2026-01-01", "2026-12-31", "2026-12-19"), { from: "2026-01-01", to: "2026-12-31" });
});
await test("money in: visits split into services and products, sales tax and tips left out", async () => {
  // b1: 5000 + 22884 − 684 tax = 27200 → products 9000 − 1800 = 7200, services 20000; b2: 25000 services; b8: 18500 services
  // o1: 9560 − 760 − 800 = 8000 products; o2: 20000 gifts; o3: 28855 − 855 = 28000 → 20000 services + 8000 products; o5: 5000 products (Dec 15 in CA)
  assert.equal(N.products_cents, 7200 + 8000 + 8000 + 5000);   // o3: $290 less the $10 discount → services $200, products $80
  assert.equal(N.services_cents, 20000 + 25000 + 18500 + 20000);
  assert.equal(N.gifts_cents, 20000);
  assert.equal(N.memberships_cents, 17500);
  assert.equal(N.fees_cents, 5000);
  assert.equal(N.tips_cents, 3000);
  assert.equal(N.tax_cents, 684 + 760 + 855);
  assert.equal(N.revenue_cents, N.services_cents + N.products_cents + N.gifts_cents + N.memberships_cents + N.fees_cents);
  assert.equal(N.orders, 4); assert.equal(N.studio_sales, 1); assert.equal(N.online_orders, 3);
});
await test("a refunded order and the period before aren't counted; the period before has its own numbers", async () => {
  assert.equal(R.rows.filter((r) => /DDD/.test(r.kind)).length, 0);
  assert.equal(R.prev.services_cents, 15000); assert.equal(R.prev.completed, 1); assert.equal(R.prev.visitors, 1);
});
await test("bookings: counted, no-shows and cancellations apart; no-show rate; average visit", async () => {
  assert.equal(N.bookings, 5);   // b1 b2 b3 b5 b8 (b4 cancelled)
  assert.equal(N.completed, 3); assert.equal(N.no_shows, 1); assert.equal(N.cancelled, 1);
  assert.equal(N.no_show_rate, 25);
  assert.equal(N.avg_visit_cents, Math.round((27200 + 25000 + 18500) / 3));
});
await test("clients: new vs returning (history before the period, or a last visit carried from GlossGenius), and booked again", async () => {
  assert.equal(N.clients, 3);
  assert.equal(N.returning_clients, 2);   // Ana (prev_last_visit) and Fay (June visit)
  assert.equal(N.new_clients, 1);         // Bea
  // Ana (Jan 6) and Bea (Dec 12) have another booking; Fay doesn't
  assert.equal(N.rebook_rate, 66.7);
});
await test("website: visitors and page views for the period", async () => {
  assert.equal(N.views, 3); assert.equal(N.visitors, 2);
});
await test("what sold, and where bookings came from", async () => {
  assert.equal(R.top_services[0].id, "lumevina-custom-facial"); assert.equal(R.top_services[0].n, 3);   // b1, b8, o3
  const serum = R.top_products.find((p) => p.id === "serum"); assert.equal(serum.qty, 2);
  const spf = R.top_products.find((p) => p.id === "spf"); assert.equal(spf.qty, 3);
  assert.equal(R.top_products.some((p) => p.id === "lumevina-custom-facial"), false);
  assert.equal(R.top_products.some((p) => p.id === "discount"), false);   // a Studio sale's discount line isn't a product
  assert.equal(R.items.some((i) => i.id === "discount"), false);
  assert.deepEqual(R.sources, { web: 4, app: 1, admin: 0 });
});
await test("promotions: holiday skincare sale (online and at the visit), facial specials, gift bonus, friend's code", async () => {
  const p = Object.fromEntries(R.promotions.map((x) => [x.key, x]));
  assert.equal(p.holiday_skincare.n, 2); assert.equal(p.holiday_skincare.off_cents, 1800 + 2000);
  assert.equal(p.holiday_facials.n, 1); assert.equal(p.holiday_facials.off_cents, 2000);
  assert.equal(p.holiday_gift.n, 1); assert.equal(p.holiday_gift.off_cents, 0);
  assert.equal(p.referral.n, 1); assert.equal(p.referral.off_cents, 1500);
  assert.equal(R.gifts.sold, 1); assert.equal(R.gifts.sold_cents, 20000);
});
await test("clients due back: 6 weeks to 6 months since the last visit, nothing booked", async () => {
  const due = R.clients.due_back.map((c) => c.email);
  assert.deepEqual(due, ["old@example.com"]);   // Gus was in Nov 20: not 6 weeks yet
  assert.ok(due.includes("old@example.com")); assert.ok(!due.includes("soon@example.com")); assert.ok(!due.includes("gone@example.com")); assert.ok(!due.includes("ana@example.com"));
  assert.equal(R.clients.top[0].email, "ana@example.com");
});
await test("memberships: active, monthly dues, at risk", async () => {
  assert.equal(R.memberships.active, 2); assert.equal(R.memberships.mrr_cents, 17500); assert.equal(R.memberships.facials_waiting, 2);
  assert.equal(R.memberships.at_risk.length, 2);
  assert.match(R.memberships.at_risk.find((m) => m.email === "lee@example.com").why, /Cancelling/);
});
await test("recommendations: who bought what Evelyn recommended, after she recommended it", async () => {
  assert.equal(R.recs.clients, 2); assert.equal(R.recs.products, 3);
  assert.equal(R.recs.bought_clients, 1);   // Ana bought SPF online after Dec 1; Bea hasn't bought serum
  assert.equal(R.recs.bought_cents, 8000);
});
await test("CSV rows: every visit, fee, order and membership bill in the period, in date order", async () => {
  assert.equal(R.rows.length, 3 + 1 + 4 + 1);
  assert.deepEqual(R.rows.map((r) => r.date), R.rows.map((r) => r.date).slice().sort());
  assert.ok(R.rows.some((r) => r.kind === "No-show fee" && r.other_cents === 5000));
  assert.ok(R.rows.some((r) => r.kind === "Membership bill" && r.email === "ana@example.com"));
});
await test("a long range is shown by month", async () => {
  const L = await buildReport(makeDb(seed()), "2026-01-01", "2026-12-31", NOW);
  assert.equal(L.by, "month"); assert.equal(L.series.length, 12);
  assert.equal(L.series.find((s) => s.k === "2026-12").bookings, 5);
});
await test("an empty database gives zeros, not errors", async () => {
  const E = await buildReport(makeDb({}), "2026-12-01", "2026-12-15", NOW);
  assert.equal(E.now.revenue_cents, 0); assert.equal(E.now.no_show_rate, null); assert.equal(E.now.rebook_rate, null); assert.equal(E.rows.length, 0);
});
await test("more than 1,000 bookings are all read (pages)", async () => {
  const s = seed(); for (let i = 0; i < 2500; i++) s.bookings.push(bk({ id: "x" + i, date: "2026-12-07", guest_email: `c${i}@example.com`, checkout: { lines: [], products: [] } }));
  const B = await buildReport(makeDb(s), "2026-12-01", "2026-12-15", NOW);
  assert.equal(B.now.completed, 3 + 2500);
});

// the studio function: signed-in only, bad dates refused
env.STUDIO_KEY = KEY;
await import("../functions/studio/index.ts");
const fn = handlers[handlers.length - 1];
globalThis.__db = makeDb(seed());
const call = async (body, key = KEY) => { const r = await fn(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": key }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
await test("studio → report: needs her sign-in, refuses bad dates, answers good ones", async () => {
  assert.notEqual((await call({ action: "report", from: "2026-12-01", to: "2026-12-15" }, "wrong")).status, 200);
  assert.equal((await call({ action: "report", from: "2026-12-15", to: "2026-12-01" })).status, 400);
  const ok = await call({ action: "report", from: "2026-12-01", to: "2026-12-15" });
  assert.equal(ok.status, 200); assert.ok(ok.j.now.revenue_cents > 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
