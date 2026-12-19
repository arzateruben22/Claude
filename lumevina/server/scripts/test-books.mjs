// Studio → Bookkeeping & profit (Dec 19 2026): from the server, not one browser. Money in (as Analytics), Stripe's fees and
// refunds, product cost from Inventory, postage, and her expenses saved privately on the server.
//
//   node --import ./server/scripts/test-policy/register.mjs server/scripts/test-books.mjs   (from lumevina/)

import assert from "node:assert/strict";
import { makeDb, makeNet } from "./test-policy/mock.mjs";

const KEY = "test-studio-key-0123456789";
const env = { STUDIO_KEY: KEY, SUPABASE_URL: "https://x.test", SUPABASE_SERVICE_ROLE_KEY: "svc", STRIPE_SECRET_KEY: "sk_test_x" };
const handlers = [];
globalThis.Deno = { env: { get: (k) => env[k] }, serve: (fn) => handlers.push(fn) };
console.error = () => {};
const { buildBooks, addExpenses, deleteExpense, loadExpenses, cleanExpense, laStart, stripeMoney } = await import("../functions/_shared/books.ts");

let passed = 0, failed = 0;
const test = async (name, f) => {
  try { await f(); passed++; console.log("  ✓", name); }
  catch (e) { failed++; console.log("  ✗", name, "\n     ", String(e.message ?? e).split("\n").slice(0, 6).join("\n      ")); }
};
const NOW = Date.parse("2026-12-19T20:00:00Z");
const bk = (o) => ({ guest_name: "Ana Ruiz", guest_email: "ana@example.com", status: "completed", services: ["lumevina-custom-facial"], paid_cents: 5000, balance_paid_cents: 15000,
  tip_cents: 0, source: "web", checkout: { lines: [], products: [], method: "card" }, ...o });
const seed = () => ({
  bookings: [
    bk({ id: "b1", date: "2026-11-20", tip_cents: 2000, checkout: { lines: [{ label: "Sales tax (9.5% on products)", cents: 855 }], products: [{ id: "serum", name: "Serum", qty: 1, price_cents: 9000 }], method: "card" }, balance_paid_cents: 24855 }),
    bk({ id: "b2", date: "2026-12-05", checkout: { lines: [], products: [], method: "cash" } }),
    bk({ id: "b3", date: "2026-12-08", status: "no_show", balance_paid_cents: null, checkout: null, fee_cents: 5000, fee_kind: "no_show" }),
  ],
  orders: [
    { id: "o1", ref: "LUM-A", status: "paid", email: "kim@example.com", name: "Kim Lu", source: "web", paid_at: "2026-12-03T20:00:00Z",
      items: [{ id: "spf", name: "SPF", qty: 2, price_cents: 4000 }, { id: "mask", name: "Mask", qty: 1, price_cents: 3000 }], gifts: [], subtotal_cents: 11000, shipping_cents: 900, tax_cents: 1045, total_cents: 12945 },
  ],
  products: [{ id: "serum", name: "Serum", cost_cents: 3500 }, { id: "spf", name: "SPF", cost_cents: 1500 }, { id: "mask", name: "Mask", cost_cents: null }],
  shipments: [
    { id: "s1", name: "Kim Lu", status: "shipped", postage_cents: 650, supplies_cents: 120, est_cents: 900, shipped_at: "2026-12-04T19:00:00Z" },
    { id: "s2", name: "Lee Moe", status: "shipped", postage_cents: null, supplies_cents: null, est_cents: 800, shipped_at: "2026-12-06T19:00:00Z" },
    { id: "s3", name: "Not yet", status: "to_ship", est_cents: 800, shipped_at: null },
  ],
  membership_ledger: [{ membership_id: "m1", kind: "billed", amount_cents: 17500, created_at: "2026-12-02T17:00:00Z" }],
  memberships: [{ id: "m1", email: "ana@example.com", name: "Ana Ruiz", plan: "glow", price_cents: 17500, status: "active", credits: 0 }],
});
// Stripe's balance: two charges' fees, a refund, a Tap to Pay reader fee, and a payout (not a cost)
const stripeStub = (pages) => { let i = 0; return async (path, q) => { assert.equal(path, "balance_transactions"); return { ok: true, status: 200, data: pages[i++] ?? { data: [], has_more: false } }; }; };
const ts = (iso) => Math.floor(Date.parse(iso) / 1000);
const STRIPE = [
  { data: [
    { id: "txn_1", type: "charge", amount: 12945, fee: 405, created: ts("2026-12-03T20:00:00Z") },
    { id: "txn_2", type: "charge", amount: 17500, fee: 538, created: ts("2026-12-02T17:00:00Z") },
  ], has_more: true },
  { data: [
    { id: "txn_3", type: "refund", amount: -3000, fee: 0, created: ts("2026-12-10T17:00:00Z") },
    { id: "txn_4", type: "stripe_fee", amount: -15, fee: 0, created: ts("2026-12-11T17:00:00Z") },
    { id: "txn_5", type: "payout", amount: -20000, fee: 0, created: ts("2026-12-12T17:00:00Z") },
  ], has_more: false },
];

console.log("\nBookkeeping & profit");
await test("expenses: cleaned, saved privately, not duplicated, deleted", async () => {
  const db = makeDb({});
  assert.equal(cleanExpense({ date: "2026-12-01", what: "", amount_cents: 100 }), null);
  assert.equal(cleanExpense({ date: "12/01/2026", what: "x", amount_cents: 100 }), null);
  assert.equal(cleanExpense({ date: "2026-12-01", what: "x", amount_cents: -5 }), null);
  assert.equal(cleanExpense({ date: "2026-12-01", what: "x", amount_cents: 100, category: "Yachts" }).category, "Other");
  const a = await addExpenses(db, [{ date: "2026-12-01", what: "Rent December", category: "Rent & utilities", amount_cents: 120000 }]);
  assert.equal(a.added, 1);
  const again = await addExpenses(db, [{ date: "2026-12-01", what: "rent december", category: "Rent & utilities", amount_cents: 120000 }]);
  assert.equal(again.added, 0);
  assert.ok(db.files["question-photos/studio/expenses.json"]);
  const list = await loadExpenses(db);
  assert.equal(list.length, 1);
  await deleteExpense(db, list[0].id);
  assert.equal((await loadExpenses(db)).length, 0);
});
await test("California days start at local midnight (winter and summer)", async () => {
  assert.equal(new Date(laStart("2026-12-01")).toISOString(), "2026-12-01T08:00:00.000Z");
  assert.equal(new Date(laStart("2026-07-01")).toISOString(), "2026-07-01T07:00:00.000Z");
});
await test("Stripe: fees and refunds read across pages, payouts left out", async () => {
  const s = await stripeMoney("2026-12-01", "2026-12-15", stripeStub(STRIPE));
  const tot = Object.values(s.byDay).reduce((a, x) => ({ fees: a.fees + x.fees, refunds: a.refunds + x.refunds }), { fees: 0, refunds: 0 });
  assert.equal(tot.fees, 405 + 538 + 15); assert.equal(tot.refunds, 3000); assert.equal(s.transactions, 4);
  assert.equal(await stripeMoney("2026-12-01", "2026-12-15", async () => ({ ok: false, status: 401, data: {} })), null);
});

const db = makeDb(seed());
await addExpenses(db, [{ date: "2026-12-01", what: "Rent", category: "Rent & utilities", amount_cents: 120000 },
  { date: "2026-12-09", what: "Gloves", category: "Treatment supplies", amount_cents: 4500 }, { date: "2026-11-02", what: "Old", category: "Other", amount_cents: 999 }]);
const B = await buildBooks(db, "2026-12-01", "2026-12-15", { now: NOW, stripeCall: stripeStub(STRIPE) });
await test("money in: same as Analytics, plus shipping charged; tips and tax apart", async () => {
  // b2 20000 services; b3 5000 fee; o1 11000 products (12945 − 1045 − 900); dues 17500; shipping 900
  assert.deepEqual(B.in, { services: 20000, products: 11000, memberships: 17500, gifts: 0, fees: 5000, shipping: 900, total: 20000 + 11000 + 17500 + 5000 + 900 });
  assert.equal(B.aside.sales_tax, 1045); assert.equal(B.aside.tips, 0);
});
await test("costs: Stripe's fees and refunds, product cost from Inventory, postage, expenses in the dates", async () => {
  assert.equal(B.out.card_fees, 958); assert.equal(B.out.card_fees_from, "stripe"); assert.equal(B.out.refunds, 3000);
  assert.equal(B.out.product_cost, 2 * 1500);   // SPF ×2 at cost; the mask has no cost
  assert.deepEqual(B.missing_cost.map((x) => x.id), ["mask"]);
  assert.equal(B.out.postage, 650 + 120 + 800);   // label + supplies; the estimate where there's no label price
  assert.equal(B.out.expenses, 124500); assert.deepEqual(B.out.expenses_by_cat, { "Rent & utilities": 120000, "Treatment supplies": 4500 });
  assert.equal(B.out.total, 958 + 3000 + 1570 + 124500);   // the refund is shown, not taken off
  assert.equal(B.profit, B.in.total - B.out.total);
});
await test("month by month adds up to the totals; every line is in the CSV list", async () => {
  assert.equal(B.months.length, 1);
  const m = B.months[0];
  assert.equal(m.in, B.in.total); assert.equal(m.out, B.out.total); assert.equal(m.profit, B.profit);
  const inSum = B.lines.reduce((a, l) => a + l.in_cents, 0), outSum = B.lines.reduce((a, l) => a + l.out_cents, 0);
  assert.equal(inSum, B.in.total); assert.equal(outSum, B.out.total);
  assert.deepEqual(B.lines.map((l) => l.date), B.lines.map((l) => l.date).slice().sort());
});
await test("Stripe unreachable: fees estimated at 2.9% + 30¢ a card payment, and said so", async () => {
  const E = await buildBooks(makeDb(seed()), "2026-12-01", "2026-12-15", { now: NOW, stripeCall: async () => ({ ok: false, status: 500, data: {} }) });
  assert.equal(E.out.card_fees_from, "estimate"); assert.equal(E.out.refunds, 0);
  // card payments: the online order (12945 with tax and shipping), the membership bill and the no-show fee; the cash visit has none
  assert.equal(E.out.card_fees, (Math.round(12945 * 0.029) + 30) + (Math.round(17500 * 0.029) + 30) + (Math.round(5000 * 0.029) + 30));
});
await test("a range across months gets a row for each month", async () => {
  const Y = await buildBooks(makeDb(seed()), "2026-11-01", "2026-12-31", { now: NOW, stripeCall: stripeStub([]) });
  assert.deepEqual(Y.months.map((m) => m.month), ["2026-12", "2026-11"]);
  const nov = Y.months[1];
  assert.equal(nov.products, 9000); assert.equal(nov.product_cost, 3500);
});

// through the studio function: signed in, expenses added and removed, books answered
makeNet();
await import("../functions/studio/index.ts");
const fn = handlers[handlers.length - 1];
globalThis.__db = makeDb(seed());
const call = async (body, key = KEY) => { const r = await fn(new Request("https://x.test/f", { method: "POST", headers: { "x-studio-key": key }, body: JSON.stringify(body) })); return { status: r.status, j: await r.json() }; };
await test("studio → expense_add, books, expense_delete; needs her sign-in", async () => {
  assert.notEqual((await call({ action: "books", from: "2026-12-01", to: "2026-12-15" }, "nope")).status, 200);
  assert.equal((await call({ action: "expense_add", expense: { date: "2026-12-01", what: "", amount_cents: 5 } })).status, 400);
  assert.equal((await call({ action: "expense_add", expense: { date: "2026-12-07", what: "Instagram ads", category: "Marketing", amount_cents: 5000 } })).j.added, 1);
  // a browser's older list, sent once: the one already saved isn't added twice
  const up = await call({ action: "expense_add", expenses: [{ date: "2026-12-07", what: "Instagram ads", category: "Marketing", amount_cents: 5000 }, { date: "2026-12-08", what: "Towels", category: "Treatment supplies", amount_cents: 2500 }] });
  assert.equal(up.j.added, 1);
  const b = await call({ action: "books", from: "2026-12-01", to: "2026-12-15" });
  assert.equal(b.status, 200); assert.equal(b.j.out.expenses, 7500); assert.equal(b.j.expenses.length, 2);
  await call({ action: "expense_delete", id: b.j.expenses[0].id });
  assert.equal((await call({ action: "books", from: "2026-12-01", to: "2026-12-15" })).j.expenses.length, 1);
});
await test("an expense that can't be saved says so", async () => {
  globalThis.__failStorage = true;
  assert.equal((await call({ action: "expense_add", expense: { date: "2026-12-07", what: "Lamp", amount_cents: 9000 } })).status, 500);
  globalThis.__failStorage = false;
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
