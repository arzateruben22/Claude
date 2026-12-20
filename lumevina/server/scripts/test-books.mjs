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
const { buildBooks, addExpenses, deleteExpense, loadExpenses, cleanExpense, laStart, stripeMoney, stripePayouts, expand, irsRate, quarterDates, saveReceipt, saveSettings, stopExpense, loadStore } = await import("../functions/_shared/books.ts");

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
const stripeStub = (pages, payouts = []) => { let i = 0; return async (path, q) => {
  if (path === "payouts") return { ok: true, status: 200, data: { data: payouts, has_more: false } };
  assert.equal(path, "balance_transactions"); return { ok: true, status: 200, data: pages[i++] ?? { data: [], has_more: false } }; }; };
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
  assert.equal(cleanExpense({ date: "2026-12-01", what: "x", amount_cents: 100, category: "Marketing" }).category, "Advertising");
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
  assert.deepEqual(B.in, { services: 20000, products: 11000, memberships: 17500, gifts: 0, fees: 5000, shipping: 900, outside: 0, outside_by_src: {}, total: 20000 + 11000 + 17500 + 5000 + 900 });
  assert.equal(B.aside.sales_tax, 1045); assert.equal(B.aside.tips, 0);
});
await test("costs: Stripe's fees and refunds, product cost from Inventory, postage, expenses in the dates", async () => {
  assert.equal(B.out.card_fees, 958); assert.equal(B.out.card_fees_from, "stripe"); assert.equal(B.out.refunds, 3000);
  assert.equal(B.out.product_cost, 2 * 1500);   // SPF ×2 at cost; the mask has no cost
  assert.deepEqual(B.missing_cost.map((x) => x.id), ["mask"]);
  assert.equal(B.out.postage, 650 + 120 + 800);   // label + supplies; the estimate where there's no label price
  assert.equal(B.out.expenses, 124500); assert.deepEqual(B.out.expenses_by_cat, { "Rent": 120000, "Supplies": 4500 });   // the older names, as Schedule C names them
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


// ── Dec 20 2026: money from outside the site, stock bought for resale, monthly costs, drives, receipts, taxes, payouts ──
console.log("\nBookkeeping fixes (Dec 20)");
const seed2 = () => {
  const s = seed();
  s.products = [{ id: "serum", name: "Serum", cost_cents: 3500, stock: 4 }, { id: "spf", name: "SPF", cost_cents: 1500, stock: 0 }, { id: "mask", name: "Mask", cost_cents: null, stock: 3 }];
  s.gift_cards = [
    { code: "LUM-AAAA-AAAA", label: "Any treatment", amount_cents: 15000, balance_cents: 10000, status: "active", source: "sale", purchased_at: "2026-10-01T18:00:00Z" },
    { code: "LUM-BBBB-BBBB", label: "Holiday bonus · $25 off", amount_cents: 2500, balance_cents: 2500, status: "active", source: "sale", purchased_at: "2026-10-01T18:00:00Z" },
    { code: "LUM-CCCC-CCCC", label: "Any treatment", amount_cents: 5000, balance_cents: 0, status: "redeemed", source: "sale", purchased_at: "2026-10-01T18:00:00Z" },
    { code: "LUM-DDDD-DDDD", label: "Member facial", amount_cents: 5000, balance_cents: 5000, status: "active", source: "membership", purchased_at: "2026-10-01T18:00:00Z" },
  ];
  return s;
};
const PAYOUTS = [
  { id: "po_1abcd", amount: 250000, arrival_date: ts("2026-12-09T09:00:00Z"), status: "paid", destination: { bank_name: "Chase", last4: "1234" } },
  { id: "po_2abcd", amount: 9000, arrival_date: ts("2026-12-12T09:00:00Z"), status: "failed", destination: "ba_x" },
];
const db2 = makeDb(seed2());
await addExpenses(db2, [
  { kind: "in", date: "2026-12-06", what: "GlossGenius Dec 1–6", category: "GlossGenius", amount_cents: 40000 },
  { kind: "in", date: "2026-12-07", what: "Paid in cash", category: "Wire", amount_cents: 5000 },
  { date: "2026-12-03", what: "Le Mieux retail order", category: "Retail stock (for resale)", amount_cents: 60000 },
  { date: "2026-12-10", what: "Le Mieux warehouse and back", miles: 24.6 },
  { date: "2026-12-01", what: "Studio rent", category: "Rent", amount_cents: 150000, repeat: "monthly" },
]);
const C = await buildBooks(db2, "2026-11-01", "2026-12-15", { now: NOW, stripeCall: stripeStub(STRIPE, PAYOUTS) });

await test("money from outside the site (GlossGenius, cash…) counts in Money in, by source", async () => {
  assert.equal(C.in.outside, 45000);
  assert.deepEqual(C.in.outside_by_src, { GlossGenius: 40000, "Other income": 5000 });
  assert.equal(C.in.total, C.in.services + C.in.products + C.in.memberships + C.in.gifts + C.in.fees + C.in.shipping + 45000);
  assert.equal(C.months.reduce((t, m) => t + m.outside, 0), 45000);
  assert.ok(C.lines.some((l) => l.type === "Income · GlossGenius" && l.in_cents === 40000 && l.line === "1"));
});
await test("stock bought for resale isn't counted again (its cost counts as each product sells)", async () => {
  assert.equal(C.aside.resale_cents, 60000);
  assert.ok(!("Retail stock (for resale)" in C.out.expenses_by_cat));
  const l = C.lines.find((x) => x.type === "Bought for resale");
  assert.equal(l.out_cents, 0); assert.match(l.what, /600\.00/);
});
await test("a drive: miles × the IRS rate for its date; bad miles refused", async () => {
  assert.equal(irsRate("2026-03-01"), 72.5); assert.equal(irsRate("2026-12-10"), 76); assert.equal(irsRate("2025-05-01"), 70);
  assert.equal(C.out.expenses_by_cat["Car & mileage"], Math.round(24.6 * 76)); assert.equal(C.out.miles, 24.6);
  assert.equal(cleanExpense({ date: "2026-12-10", what: "x", miles: 0 }), null);
  assert.equal(cleanExpense({ date: "2026-12-10", what: "x", miles: 10, rate: 70 }).amount_cents, 700);
  assert.ok(C.lines.some((l) => /24\.6 mi × 76¢/.test(l.what) && l.line === "9"));
});
await test("a monthly cost: once a month on its day (31st → the month's last day), never ahead of today, stops when told", async () => {
  const e = cleanExpense({ id: "rent-0001", date: "2026-01-31", what: "Rent", category: "Rent", amount_cents: 100, repeat: "monthly" });
  const all = expand(e, "2026-01-01", "2026-12-31", "2026-12-19");
  assert.equal(all.length, 11);   // Jan 31 … Nov 30; Dec 31 hasn't come yet
  assert.deepEqual(all.slice(0, 3).map((x) => x.date), ["2026-01-31", "2026-02-28", "2026-03-31"]);
  assert.equal(expand({ ...e, until: "2026-06-15" }, "2026-01-01", "2026-12-31", "2026-12-19").length, 5);
  assert.equal(expand(e, "2026-04-01", "2026-04-30", "2026-12-19").length, 1);
  assert.equal(C.out.expenses_by_cat.Rent, 150000);   // Dec 1 only: Nov is before it started
  const id = (await loadExpenses(db2)).find((x) => x.repeat).id;
  assert.equal((await stopExpense(db2, id, "2026-11-30")).ok, true);
  const D = await buildBooks(db2, "2026-12-01", "2026-12-15", { now: NOW, stripeCall: stripeStub(STRIPE) });
  assert.ok(!D.out.expenses_by_cat.Rent);   // stopped before December
  await stopExpense(db2, id, "2027-12-31");
});
await test("the tax summary: tips are income, sales tax isn't; Schedule C lines; set aside at her rate", async () => {
  assert.equal(C.tax.gross_cents, C.in.total + C.aside.tips); assert.equal(C.aside.tips, 2000);
  assert.equal(C.tax.net_cents, C.tax.gross_cents - C.tax.cogs_cents - C.tax.expenses_cents);
  assert.equal(C.tax.expenses_cents, C.out.total - C.out.product_cost);
  assert.equal(C.tax.rate, 25); assert.equal(C.tax.set_aside_cents, Math.max(0, Math.round(C.tax.net_cents * 0.25)));
  assert.deepEqual(C.tax.lines.map((l) => l.line), ["9", "10", "20b", "27a"]);
});
await test("sales tax by quarter, with the state's and the IRS's due dates", async () => {
  assert.deepEqual(quarterDates("2026-Q1"), { start: "2026-01-01", end: "2026-03-31", sales_tax_due: "2026-04-30", estimated_tax_due: "2026-04-15" });
  assert.deepEqual(quarterDates("2026-Q2").sales_tax_due, "2026-07-31");
  assert.equal(C.tax.quarters.length, 1);
  const q = C.tax.quarters[0];
  assert.equal(q.quarter, "2026-Q4"); assert.equal(q.sales_tax_cents, 855 + 1045); assert.equal(q.sales_tax_due, "2027-01-31"); assert.equal(q.estimated_tax_due, "2027-01-15");
  assert.equal(q.part, true); assert.equal(q.open, true);
});
await test("payouts to the bank: listed, a failed one flagged, ticked off once seen", async () => {
  assert.equal(C.payouts.total_cents, 250000); assert.equal(C.payouts.problems, 1);
  assert.deepEqual(C.payouts.list.map((p) => p.id), ["po_2abcd", "po_1abcd"]);
  assert.equal(C.payouts.list[1].bank, "Chase ••1234"); assert.equal(C.payouts.list[1].checked, false);
  await saveSettings(db2, { payout: "po_1abcd", checked: true });
  await saveSettings(db2, { payout: "<script>", checked: true });
  let E = await buildBooks(db2, "2026-12-01", "2026-12-15", { now: NOW, stripeCall: stripeStub(STRIPE, PAYOUTS) });
  assert.equal(E.payouts.list.find((p) => p.id === "po_1abcd").checked, true);
  assert.deepEqual((await loadStore(db2)).settings.payouts_checked, ["po_1abcd"]);
  await saveSettings(db2, { payout: "po_1abcd", checked: false });
  E = await buildBooks(db2, "2026-12-01", "2026-12-15", { now: NOW, stripeCall: async () => ({ ok: false, status: 500, data: {} }) });
  assert.equal(E.payouts, null);
  assert.equal((await loadExpenses(db2)).length, 5);   // settings saved beside the entries, not over them
});
await test("gift certificates sold and not used yet; what the shelf cost her", async () => {
  assert.deepEqual(C.gifts_owed, { sold_cents: 10000, sold: 1, bonus_cents: 2500, bonus: 1 });
  assert.equal(C.stock.value_cents, 4 * 3500); assert.equal(C.stock.units, 4); assert.deepEqual(C.stock.no_cost, ["Mask"]);
});
await test("receipts: kept privately, a link to view, replaced, removed with the entry", async () => {
  const id = (await loadExpenses(db2)).find((x) => x.what === "Le Mieux warehouse and back").id;
  assert.equal((await saveReceipt(db2, id, "aGVsbG8=", "text/html")).reason, "bad_type");
  assert.equal((await saveReceipt(db2, "nope-nope", "aGVsbG8=", "image/jpeg")).reason, "not_found");
  assert.equal((await saveReceipt(db2, id, "data:image/jpeg;base64,aGVsbG8=", "image/jpeg")).ok, true);
  assert.equal(db2.files[`question-photos/studio/receipts/${id}.jpg`], "hello");
  let E = await buildBooks(db2, "2026-12-01", "2026-12-15", { now: NOW, stripeCall: stripeStub(STRIPE) });
  assert.equal(E.entries.find((x) => x.id === id).receipt_url, `https://signed.test/studio/receipts/${id}.jpg`);
  assert.equal((await saveReceipt(db2, id, "aGk=", "image/png")).ok, true);
  assert.equal(db2.files[`question-photos/studio/receipts/${id}.jpg`], undefined);
  await deleteExpense(db2, id);
  assert.equal(db2.files[`question-photos/studio/receipts/${id}.png`], undefined);
});
await test("studio → books_settings, expense_stop, expense_receipt; every action needs her sign-in", async () => {
  globalThis.__db = makeDb(seed2());
  assert.notEqual((await call({ action: "books_settings", tax_rate: 30 }, "nope")).status, 200);
  assert.notEqual((await call({ action: "expense_receipt", id: "x", data: "aGk=", type: "image/png" }, "nope")).status, 200);
  assert.equal((await call({ action: "books_settings", tax_rate: 30 })).j.settings.tax_rate, 30);
  assert.equal((await call({ action: "books_settings", tax_rate: 400 })).j.settings.tax_rate, 60);
  const a = await call({ action: "expense_add", expense: { date: "2026-11-05", what: "Booking software", category: "Software & subscriptions", amount_cents: 3000, repeat: "monthly" } });
  assert.equal(a.j.ids.length, 1);
  assert.equal((await call({ action: "expense_receipt", id: a.j.ids[0], data: "aGk=", type: "image/png" })).status, 200);
  assert.equal((await call({ action: "expense_receipt", id: "missing-1", data: "aGk=", type: "image/png" })).status, 404);
  let b = await call({ action: "books", from: "2026-11-01", to: "2026-12-15" });
  assert.equal(b.j.out.expenses_by_cat["Software & subscriptions"], 6000);   // Nov 5 and Dec 5
  assert.equal(b.j.tax.rate, 60); assert.equal(b.j.repeating.length, 1);
  assert.equal((await call({ action: "expense_stop", id: a.j.ids[0], until: "2026-11-30" })).status, 200);
  assert.equal((await call({ action: "expense_stop", id: "missing-1", until: "2026-11-30" })).status, 404);
  b = await call({ action: "books", from: "2026-11-01", to: "2026-12-15" });
  assert.equal(b.j.out.expenses_by_cat["Software & subscriptions"], 3000); assert.equal(b.j.repeating.length, 0);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
