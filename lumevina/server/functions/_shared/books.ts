// Lumevina — Studio → Bookkeeping & profit (Dec 19 2026): what came in, what it cost, what she keeps, from the server.
//
// Before this the card added up what one browser had saved (and showed a sample), so her phone and laptop disagreed and
// neither was complete. Now:
//   in    the same money in as Analytics (_shared/report.ts: services, products, membership dues, gift certificates sold,
//         cancellation and no-show fees) plus shipping charged. Tips and sales tax are shown apart: not hers to keep / not income
//   out   card fees: Stripe's own numbers (refunds shown beside them, not taken off: refunded orders and deposits are
//         already left out of money in) (balance transactions); if Stripe can't be read, fees are estimated
//         at 2.9% + 30¢ a card payment and the card says so
//         products sold: each product's cost from Inventory (products.cost_cents); products with no cost are listed
//         postage: each package shipped (Shipping card), the label's real price and supplies, else the estimate
//         expenses she logs here (supplies, rent, marketing, equipment, other)
// Expenses are private: a JSON file in the private question-photos bucket (studio/expenses.json), never the public
// site_settings table, so no database change is needed. Only the studio function (her sign-in) reads or writes it.

// deno-lint-ignore-file no-explicit-any
import { addDays, buildReport, dayOf } from "./report.ts";
import { stripe } from "./stripe.ts";

export const EXPENSE_CATS = ["Treatment supplies", "Rent & utilities", "Marketing", "Equipment", "Software & fees", "Other"];
const BUCKET = "question-photos", PATH = "studio/expenses.json";
const n0 = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export type Expense = { id: string; date: string; what: string; category: string; amount_cents: number; at: string };

export function cleanExpense(x: any): Expense | null {
  const date = String(x?.date ?? ""), what = String(x?.what ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  const amount = Math.round(Number(x?.amount_cents));
  if (!DAY.test(date) || !what || !Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return null;
  const category = EXPENSE_CATS.includes(String(x?.category)) ? String(x.category) : "Other";
  const id = /^[\w-]{6,40}$/.test(String(x?.id ?? "")) ? String(x.id) : crypto.randomUUID();
  const at = Number.isFinite(Date.parse(String(x?.at ?? ""))) ? new Date(String(x.at)).toISOString() : new Date().toISOString();
  return { id, date, what, category, amount_cents: amount, at };
}

export async function loadExpenses(db: any): Promise<Expense[]> {
  const { data, error } = await db.storage.from(BUCKET).download(PATH);
  if (error || !data) return [];   // none saved yet
  try {
    const j = JSON.parse(typeof data === "string" ? data : await data.text());
    return (Array.isArray(j?.list) ? j.list : []).map(cleanExpense).filter(Boolean) as Expense[];
  } catch { return []; }
}

export async function saveExpenses(db: any, list: Expense[]): Promise<boolean> {
  const body = JSON.stringify({ list: list.slice(-5000), saved_at: new Date().toISOString() });
  const { error } = await db.storage.from(BUCKET).upload(PATH, new Blob([body], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) console.error("expenses save", error);
  return !error;
}

/** Add one or more (a browser's older local list, once), skipping any already saved (same id, or same date + what + amount). */
export async function addExpenses(db: any, rows: any[]): Promise<{ ok: boolean; list: Expense[]; added: number }> {
  const list = await loadExpenses(db);
  const key = (e: Expense) => `${e.date}|${e.what.toLowerCase()}|${e.amount_cents}`;
  const have = new Set(list.map((e) => e.id)), same = new Set(list.map(key));
  let added = 0;
  for (const r of rows.slice(0, 500)) {
    const e = cleanExpense(r);
    if (!e || have.has(e.id) || same.has(key(e))) continue;
    list.push(e); have.add(e.id); same.add(key(e)); added++;
  }
  if (!added) return { ok: true, list, added };
  list.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { ok: await saveExpenses(db, list), list, added };
}

export async function deleteExpense(db: any, id: string): Promise<{ ok: boolean; list: Expense[] }> {
  const list = await loadExpenses(db);
  const left = list.filter((e) => e.id !== id);
  if (left.length === list.length) return { ok: true, list };
  return { ok: await saveExpenses(db, left), list: left };
}

/** The moment a California day starts (DST-safe). */
export function laStart(day: string): number {
  for (const off of [8, 7]) {
    const t = Date.parse(`${day}T00:00:00Z`) + off * 3600e3;
    if (dayOf(t) === day && dayOf(t - 1) !== day) return t;
  }
  return Date.parse(`${day}T08:00:00Z`);
}

/** Stripe's fees and refunds for the period, by California day. null when Stripe can't be read. */
export async function stripeMoney(from: string, to: string, call = stripe) {
  const gte = Math.floor(laStart(from) / 1000), lt = Math.floor(laStart(addDays(to, 1)) / 1000);
  const byDay: Record<string, { fees: number; refunds: number; disputes: number }> = {};
  let after = "", pages = 0, n = 0;
  for (;;) {
    const q: Record<string, unknown> = { "created[gte]": gte, "created[lt]": lt, limit: 100 };
    if (after) q.starting_after = after;
    const r = await call("balance_transactions", q, { method: "GET" } as any);
    if (!r?.ok) return null;
    const data: any[] = r.data?.data ?? [];
    for (const t of data) {
      const d = dayOf(n0(t.created) * 1000), x = (byDay[d] ??= { fees: 0, refunds: 0, disputes: 0 });
      const type = String(t.type ?? "");
      if (type === "payout" || type === "payout_cancel" || type === "payout_failure" || type === "transfer") continue;
      n++;
      x.fees += n0(t.fee);
      if (type === "stripe_fee" || type === "network_cost" || type === "tax") x.fees += -n0(t.amount);
      else if (type === "refund" || type === "payment_refund") x.refunds += -n0(t.amount);
      else if (type === "adjustment" || type === "dispute") x.disputes += -n0(t.amount);
    }
    if (!r.data?.has_more || !data.length || ++pages >= 30) break;
    after = data[data.length - 1].id;
  }
  return { byDay, transactions: n };
}

const month = (d: string) => d.slice(0, 7);

export async function buildBooks(db: any, from: string, to: string, opts: { now?: number; stripeCall?: typeof stripe } = {}) {
  const R = await buildReport(db, from, to, opts.now ?? Date.now());
  const N = R.now;

  // product cost, from Inventory
  const { data: prods } = await db.from("products").select("id, name, cost_cents");
  const cost: Record<string, number | null> = {};
  for (const p of prods ?? []) cost[p.id] = p.cost_cents == null ? null : n0(p.cost_cents);
  const noCost: Record<string, { id: string; name: string; qty: number }> = {};
  const cogsByDay: Record<string, number> = {};
  let cogs = 0, soldQty = 0;
  for (const i of R.items) {
    soldQty += i.qty;
    const c = cost[i.id];
    if (c == null) { const x = (noCost[i.id] ??= { id: i.id, name: i.name, qty: 0 }); x.qty += i.qty; continue; }
    cogs += c * i.qty; cogsByDay[i.date] = (cogsByDay[i.date] ?? 0) + c * i.qty;
  }

  // postage: packages shipped in the period
  let ships: any[] = [];
  try {
    const { data } = await db.from("shipments").select("id, name, order_ref, status, postage_cents, supplies_cents, est_cents, charged_cents, shipped_at")
      .gte("shipped_at", new Date(laStart(from)).toISOString()).lt("shipped_at", new Date(laStart(addDays(to, 1))).toISOString());
    ships = (data ?? []).filter((s: any) => s.shipped_at && s.status !== "to_ship");
  } catch (e) { console.error("books shipments", e); }
  const postageOf = (s: any) => (s.postage_cents != null ? n0(s.postage_cents) + n0(s.supplies_cents) : n0(s.est_cents));
  const postage = ships.reduce((t, s) => t + postageOf(s), 0);

  // card fees and refunds: Stripe's own numbers
  let st: Awaited<ReturnType<typeof stripeMoney>> = null;
  try { st = await stripeMoney(from, to, opts.stripeCall ?? stripe); } catch (e) { console.error("books stripe", e); }
  const cardRows = R.rows.filter((r: any) => r.method === "card" || r.method === "online" || r.method === "link" || r.method === "tap_app" || r.kind === "Membership bill");
  const estFee = (c: number) => (c > 0 ? Math.round(c * 0.029) + 30 : 0);
  const rowIn = (r: any) => n0(r.services_cents) + n0(r.products_cents) + n0(r.other_cents) + n0(r.shipping_cents) + n0(r.tax_cents) + n0(r.tip_cents);
  const feesByDay: Record<string, number> = {}, refundsByDay: Record<string, number> = {};
  if (st) for (const [d, x] of Object.entries(st.byDay)) { feesByDay[d] = x.fees; refundsByDay[d] = x.refunds + x.disputes; }
  else for (const r of cardRows) feesByDay[r.date] = (feesByDay[r.date] ?? 0) + estFee(rowIn(r));
  const fees = Object.values(feesByDay).reduce((a, b) => a + b, 0);
  const refunds = Object.values(refundsByDay).reduce((a, b) => a + b, 0);

  // her expenses
  const all = await loadExpenses(db);
  const exps = all.filter((e) => e.date >= from && e.date <= to);
  const expByCat: Record<string, number> = {};
  for (const e of exps) expByCat[e.category] = (expByCat[e.category] ?? 0) + e.amount_cents;
  const expenses = exps.reduce((t, e) => t + e.amount_cents, 0);

  const moneyIn = N.revenue_cents + N.shipping_cents;
  // refunds are shown, not taken off: a refunded order and a refunded deposit are already left out of money in
  const out = fees + cogs + postage + expenses;

  // month by month
  const months: Record<string, any> = {};
  const M = (d: string) => (months[month(d)] ??= { month: month(d), services: 0, products: 0, memberships: 0, gifts: 0, fees_in: 0, shipping: 0, in: 0,
    card_fees: 0, refunds: 0, product_cost: 0, postage: 0, expenses: 0, out: 0, profit: 0 });
  for (let d = from.slice(0, 8) + "01"; d <= to; d = addDays(d.slice(0, 8) + "28", 4).slice(0, 8) + "01") M(d < from ? from : d);
  for (const r of R.rows) {
    const m = M(r.date);
    if (r.kind === "Visit" || r.kind === "Studio sale" || String(r.kind).startsWith("Online order")) { m.services += n0(r.services_cents); m.products += n0(r.products_cents); if (r.kind !== "Visit") { m.gifts += n0(r.other_cents); m.shipping += n0(r.shipping_cents); } }
    else if (r.kind === "Membership bill") m.memberships += n0(r.other_cents);
    else m.fees_in += n0(r.other_cents);
  }
  for (const [d, c] of Object.entries(feesByDay)) M(d).card_fees += c;
  for (const [d, c] of Object.entries(refundsByDay)) M(d).refunds += c;
  for (const [d, c] of Object.entries(cogsByDay)) M(d).product_cost += c;
  for (const s of ships) M(dayOf(s.shipped_at)).postage += postageOf(s);
  for (const e of exps) M(e.date).expenses += e.amount_cents;
  for (const m of Object.values(months)) {
    m.in = m.services + m.products + m.memberships + m.gifts + m.fees_in + m.shipping;
    m.out = m.card_fees + m.product_cost + m.postage + m.expenses;
    m.profit = m.in - m.out;
  }

  // every line, in and out, for the accountant
  const lines: any[] = R.rows.map((r: any) => ({ date: r.date, type: r.kind, who: r.name || r.email, what: r.what,
    in_cents: n0(r.services_cents) + n0(r.products_cents) + n0(r.other_cents) + n0(r.shipping_cents), out_cents: 0, tax_cents: n0(r.tax_cents), tip_cents: n0(r.tip_cents) }));
  for (const m of Object.values(months)) {
    const last = m.month === month(to) ? to : addDays(addDays(m.month + "-28", 4).slice(0, 8) + "01", -1);
    if (m.card_fees) lines.push({ date: last, type: st ? "Card fees (Stripe)" : "Card fees (estimated)", who: "Stripe", what: "Month total", in_cents: 0, out_cents: m.card_fees, tax_cents: 0, tip_cents: 0 });
    if (m.product_cost) lines.push({ date: last, type: "Cost of products sold", who: "", what: "At your cost from Inventory", in_cents: 0, out_cents: m.product_cost, tax_cents: 0, tip_cents: 0 });
  }
  for (const s of ships) lines.push({ date: dayOf(s.shipped_at), type: "Postage", who: s.name ?? "", what: s.postage_cents != null ? "Label + supplies" : "Estimated (no label price yet)", in_cents: 0, out_cents: postageOf(s), tax_cents: 0, tip_cents: 0 });
  for (const e of exps) lines.push({ date: e.date, type: "Expense · " + e.category, who: "", what: e.what, in_cents: 0, out_cents: e.amount_cents, tax_cents: 0, tip_cents: 0 });
  lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    from, to, today: R.today,
    in: { services: N.services_cents, products: N.products_cents, memberships: N.memberships_cents, gifts: N.gifts_cents, fees: N.fees_cents, shipping: N.shipping_cents, total: moneyIn },
    out: { card_fees: fees, card_fees_from: st ? "stripe" : "estimate", refunds, product_cost: cogs, postage, expenses, expenses_by_cat: expByCat, total: out },
    profit: moneyIn - out, kept_per_dollar: moneyIn ? Math.round(((moneyIn - out) / moneyIn) * 100) : null,
    aside: { tips: N.tips_cents, sales_tax: N.tax_cents, products_sold: soldQty, packages: ships.length, stripe_transactions: st?.transactions ?? null },
    missing_cost: Object.values(noCost).sort((a, b) => b.qty - a.qty),
    expenses: exps.sort((a, b) => (a.date < b.date ? 1 : -1)),
    categories: EXPENSE_CATS,
    months: Object.values(months).sort((a: any, b: any) => (a.month < b.month ? 1 : -1)),
    lines,
  };
}
