// Lumevina — Studio → Bookkeeping & profit (Dec 19 2026): what came in, what it cost, what she keeps, from the server.
//
// Before this the card added up what one browser had saved (and showed a sample), so her phone and laptop disagreed and
// neither was complete. Now:
//   in    the same money in as Analytics (_shared/report.ts: services, products, membership dues, gift certificates sold,
//         cancellation and no-show fees) plus shipping charged, plus money she logs that didn't come through the site
//         (GlossGenius, cash, Venmo, Zelle…: "income" entries, typed or imported from a CSV). Tips and sales tax are shown
//         apart: sales tax isn't hers, and tips are added back in the tax summary (they're taxable for her)
//   out   card fees: Stripe's own numbers (refunds shown beside them, not taken off: refunded orders and deposits are
//         already left out of money in) (balance transactions); if Stripe can't be read, fees are estimated
//         at 2.9% + 30¢ a card payment and the card says so
//         products sold: each product's cost from Inventory (products.cost_cents); products with no cost are listed
//         postage: each package shipped (Shipping card), the label's real price and supplies, else the estimate
//         expenses she logs here, in the IRS Schedule C categories, one-off or repeating monthly, with a receipt photo,
//         and drives (miles × the IRS rate). "Retail stock (for resale)" is logged but not counted: its cost counts when
//         each product sells (above), so nothing is counted twice
//   tax   a Schedule C summary, sales tax collected by quarter with its due date, and what to set aside for income tax
//   bank  Stripe payouts in the dates, each one ticked off once she's seen it in the bank
//   also  gift certificates sold and not used yet (owed in visits), and what the products on her shelf cost her
//
// Entries and settings are private: one JSON file in the private question-photos bucket (studio/expenses.json), receipts
// beside it (studio/receipts/), never the public site_settings table, so no database change is needed. Only the studio
// function (her sign-in) reads or writes them.

// deno-lint-ignore-file no-explicit-any
import { addDays, buildReport, dayOf } from "./report.ts";
import { stripe } from "./stripe.ts";

/** Her cost categories, each with its line on the IRS Schedule C (Form 1040). */
export const CATS: { name: string; line: string; note?: string; resale?: true }[] = [
  { name: "Advertising", line: "8" },
  { name: "Car & mileage", line: "9" },
  { name: "Contract labor", line: "11" },
  { name: "Equipment", line: "13", note: "large items may be depreciated: ask your accountant (Section 179)" },
  { name: "Insurance", line: "15" },
  { name: "Legal & professional", line: "17" },
  { name: "Office expense", line: "18" },
  { name: "Rent", line: "20b" },
  { name: "Repairs & maintenance", line: "21" },
  { name: "Supplies", line: "22", note: "product used in treatments, gloves, towels" },
  { name: "Licenses & taxes", line: "23" },
  { name: "Travel", line: "24a" },
  { name: "Meals", line: "24b", note: "usually 50% deductible" },
  { name: "Utilities & phone", line: "25" },
  { name: "Education & training", line: "27a" },
  { name: "Software & subscriptions", line: "27a" },
  { name: "Bank & card fees", line: "27a", note: "fees outside Stripe; Stripe's are counted for you" },
  { name: "Other", line: "27a" },
  { name: "Retail stock (for resale)", line: "Part III", resale: true, note: "not counted now: each product's cost counts when it sells" },
];
export const EXPENSE_CATS = CATS.map((c) => c.name);
export const INCOME_SRC = ["GlossGenius", "Cash", "Venmo", "Zelle", "Square", "Check", "Other income"];
/** the categories before Dec 20 2026, mapped to their Schedule C names */
const OLD_CAT: Record<string, string> = { "Treatment supplies": "Supplies", "Rent & utilities": "Rent", "Marketing": "Advertising", "Software & fees": "Software & subscriptions" };
const lineOf = (cat: string) => CATS.find((c) => c.name === cat)?.line ?? "27a";
const isResale = (cat: string) => !!CATS.find((c) => c.name === cat)?.resale;

/** The IRS business mileage rate, cents a mile, for a drive's date (2026: 72.5¢ Jan–Jun, 76¢ Jul–Dec). */
export function irsRate(date: string): number {
  if (date < "2025-01-01") return 67;
  if (date < "2026-01-01") return 70;
  if (date < "2026-07-01") return 72.5;
  return 76;
}

const BUCKET = "question-photos", PATH = "studio/expenses.json";
const n0 = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const RECEIPT = /^studio\/receipts\/[\w-]{6,40}\.(jpg|png|webp|pdf)$/;

export type Expense = {
  id: string; kind: "out" | "in"; date: string; what: string; category: string; amount_cents: number; at: string;
  repeat?: "monthly"; until?: string; receipt?: string; miles?: number; rate?: number;
};
export type Settings = { tax_rate: number; payouts_checked: string[] };
const DEFAULTS: Settings = { tax_rate: 25, payouts_checked: [] };

export function cleanExpense(x: any): Expense | null {
  const date = String(x?.date ?? ""), what = String(x?.what ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
  if (!DAY.test(date) || !what) return null;
  const kind: Expense["kind"] = x?.kind === "in" ? "in" : "out";
  let amount = Math.round(Number(x?.amount_cents)), category: string, miles: number | undefined, rate: number | undefined;
  if (kind === "in") category = INCOME_SRC.includes(String(x?.category)) ? String(x.category) : "Other income";
  else {
    const c = OLD_CAT[String(x?.category)] ?? String(x?.category);
    category = EXPENSE_CATS.includes(c) ? c : "Other";
  }
  if (kind === "out" && x?.miles != null && x.miles !== "") {   // a drive: miles × the rate
    miles = Math.round(Number(x.miles) * 10) / 10;
    rate = x?.rate != null && x.rate !== "" ? Math.round(Number(x.rate) * 10) / 10 : irsRate(date);
    if (!(miles > 0 && miles <= 5000) || !(rate >= 1 && rate <= 200)) return null;
    amount = Math.round(miles * rate); category = "Car & mileage";
  }
  if (!Number.isFinite(amount) || amount <= 0 || amount > 10_000_000) return null;
  const id = /^[\w-]{6,40}$/.test(String(x?.id ?? "")) ? String(x.id) : crypto.randomUUID();
  const at = Number.isFinite(Date.parse(String(x?.at ?? ""))) ? new Date(String(x.at)).toISOString() : new Date().toISOString();
  const e: Expense = { id, kind, date, what, category, amount_cents: amount, at };
  if (x?.repeat === "monthly") e.repeat = "monthly";
  if (e.repeat && DAY.test(String(x?.until ?? ""))) e.until = String(x.until);
  if (RECEIPT.test(String(x?.receipt ?? ""))) e.receipt = String(x.receipt);
  if (miles != null) { e.miles = miles; e.rate = rate; }
  return e;
}

/** The entries in a period: a monthly one once a month, on its day (the 31st falls on a short month's last day), from its
 *  first date until it's stopped, never ahead of today. */
export function expand(e: Expense, from: string, to: string, today: string): (Expense & { base?: string })[] {
  const end = [to, today, e.until ?? "9999-12-31"].sort()[0];
  if (!e.repeat) return e.date >= from && e.date <= to ? [e] : [];
  const out: (Expense & { base?: string })[] = [];
  const day = +e.date.slice(8, 10);
  for (let m = e.date.slice(0, 7); m <= end.slice(0, 7); m = addDays(m + "-28", 4).slice(0, 7)) {
    const d = m + "-" + String(Math.min(day, +lastOfMonth(m).slice(8, 10))).padStart(2, "0");
    if (d < e.date || d > end) continue;
    if (d >= from) out.push({ ...e, date: d, id: e.id + "@" + m, base: e.id });
  }
  return out;
}

export async function loadStore(db: any): Promise<{ list: Expense[]; settings: Settings }> {
  const { data, error } = await db.storage.from(BUCKET).download(PATH);
  if (error || !data) return { list: [], settings: { ...DEFAULTS, payouts_checked: [] } };   // none saved yet
  try {
    const j = JSON.parse(typeof data === "string" ? data : await data.text());
    const s = j?.settings ?? {};
    return {
      list: (Array.isArray(j?.list) ? j.list : []).map(cleanExpense).filter(Boolean) as Expense[],
      settings: {
        tax_rate: s.tax_rate != null && Number.isFinite(Number(s.tax_rate)) ? Math.max(0, Math.min(60, Number(s.tax_rate))) : DEFAULTS.tax_rate,
        payouts_checked: Array.isArray(s.payouts_checked) ? s.payouts_checked.filter((x: any) => typeof x === "string").slice(-2000) : [],
      },
    };
  } catch { return { list: [], settings: { ...DEFAULTS, payouts_checked: [] } }; }
}
export async function loadExpenses(db: any): Promise<Expense[]> { return (await loadStore(db)).list; }

export async function saveStore(db: any, store: { list: Expense[]; settings: Settings }): Promise<boolean> {
  const body = JSON.stringify({ list: store.list.slice(-5000), settings: store.settings, saved_at: new Date().toISOString() });
  const { error } = await db.storage.from(BUCKET).upload(PATH, new Blob([body], { type: "application/json" }), { upsert: true, contentType: "application/json" });
  if (error) console.error("expenses save", error);
  return !error;
}
export async function saveExpenses(db: any, list: Expense[]): Promise<boolean> {
  const s = await loadStore(db);
  return saveStore(db, { list, settings: s.settings });
}

/** Add one or more (typed, imported from a CSV, or a browser's older local list), skipping any already saved
 *  (same id, or same kind + date + what + amount). */
export async function addExpenses(db: any, rows: any[]): Promise<{ ok: boolean; list: Expense[]; added: number; ids: string[] }> {
  const store = await loadStore(db), list = store.list;
  const key = (e: Expense) => `${e.kind}|${e.date}|${e.what.toLowerCase()}|${e.amount_cents}`;
  const have = new Set(list.map((e) => e.id)), same = new Set(list.map(key));
  const ids: string[] = [];
  for (const r of rows.slice(0, 500)) {
    const e = cleanExpense(r);
    if (!e || have.has(e.id) || same.has(key(e))) continue;
    list.push(e); have.add(e.id); same.add(key(e)); ids.push(e.id);
  }
  if (!ids.length) return { ok: true, list, added: 0, ids };
  list.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { ok: await saveStore(db, store), list, added: ids.length, ids };
}

export async function deleteExpense(db: any, id: string): Promise<{ ok: boolean; list: Expense[] }> {
  const store = await loadStore(db), list = store.list;
  const gone = list.find((e) => e.id === id);
  if (!gone) return { ok: true, list };
  store.list = list.filter((e) => e.id !== id);
  const ok = await saveStore(db, store);
  if (ok && gone.receipt) { try { await db.storage.from(BUCKET).remove([gone.receipt]); } catch (e) { console.error("receipt remove", e); } }
  return { ok, list: store.list };
}

/** Stop a monthly entry: the months up to `until` stay, nothing after. */
export async function stopExpense(db: any, id: string, until: string): Promise<{ ok: boolean; found: boolean }> {
  if (!DAY.test(until)) return { ok: false, found: true };
  const store = await loadStore(db);
  const e = store.list.find((x) => x.id === id);
  if (!e || !e.repeat) return { ok: false, found: false };
  e.until = until;   // before its first date: none at all
  return { ok: await saveStore(db, store), found: true };
}

const RECEIPT_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
/** A receipt photo or PDF (base64), kept privately beside the entry. */
export async function saveReceipt(db: any, id: string, b64: string, type: string): Promise<{ ok: boolean; reason?: string }> {
  const ext = RECEIPT_TYPES[type];
  if (!ext) return { ok: false, reason: "bad_type" };
  let bytes: Uint8Array;
  try { const bin = atob(String(b64).replace(/^data:[^,]*,/, "")); bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0)); }
  catch { return { ok: false, reason: "bad_file" }; }
  if (!bytes.length || bytes.length > 6_000_000) return { ok: false, reason: "too_big" };
  const store = await loadStore(db);
  const e = store.list.find((x) => x.id === id);
  if (!e) return { ok: false, reason: "not_found" };
  const path = `studio/receipts/${id}.${ext}`;
  const { error } = await db.storage.from(BUCKET).upload(path, new Blob([bytes], { type }), { upsert: true, contentType: type });
  if (error) { console.error("receipt upload", error); return { ok: false, reason: "not_saved" }; }
  const old = e.receipt;
  e.receipt = path;
  if (!(await saveStore(db, store))) return { ok: false, reason: "not_saved" };
  if (old && old !== path) { try { await db.storage.from(BUCKET).remove([old]); } catch { /* left behind: harmless */ } }
  return { ok: true };
}

export async function saveSettings(db: any, patch: { tax_rate?: unknown; payout?: unknown; checked?: unknown }): Promise<{ ok: boolean; settings: Settings }> {
  const store = await loadStore(db), s = store.settings;
  if (patch.tax_rate != null && patch.tax_rate !== "") {
    const r = Number(patch.tax_rate);
    if (Number.isFinite(r)) s.tax_rate = Math.max(0, Math.min(60, Math.round(r * 10) / 10));
  }
  if (typeof patch.payout === "string" && /^po_\w{4,60}$/.test(patch.payout)) {
    s.payouts_checked = s.payouts_checked.filter((x) => x !== patch.payout);
    if (patch.checked) s.payouts_checked.push(patch.payout);
    s.payouts_checked = s.payouts_checked.slice(-2000);
  }
  return { ok: await saveStore(db, store), settings: s };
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

/** What Stripe sent (or is sending) to her bank, by the day it lands. null when Stripe can't be read. */
export async function stripePayouts(from: string, to: string, call = stripe) {
  const gte = Math.floor(laStart(from) / 1000), lt = Math.floor(laStart(addDays(to, 1)) / 1000);
  const list: { id: string; amount_cents: number; arrival: string; status: string; bank: string }[] = [];
  let after = "", pages = 0;
  for (;;) {
    const q: Record<string, unknown> = { "arrival_date[gte]": gte, "arrival_date[lt]": lt, limit: 100 };
    if (after) q.starting_after = after;
    const r = await call("payouts", q, { method: "GET" } as any);
    if (!r?.ok) return null;
    const data: any[] = r.data?.data ?? [];
    for (const p of data) {
      list.push({ id: String(p.id), amount_cents: n0(p.amount), arrival: dayOf(n0(p.arrival_date) * 1000), status: String(p.status ?? ""),
        bank: p.destination && typeof p.destination === "object" && p.destination.last4 ? `${p.destination.bank_name ?? "Bank"} ••${p.destination.last4}` : "" });
    }
    if (!r.data?.has_more || !data.length || ++pages >= 10) break;
    after = data[data.length - 1].id;
  }
  return list.sort((a, b) => (a.arrival < b.arrival ? 1 : -1));
}

const month = (d: string) => d.slice(0, 7);
const quarterOf = (d: string) => `${d.slice(0, 4)}-Q${Math.floor((+d.slice(5, 7) - 1) / 3) + 1}`;
function lastOfMonth(m: string) { return addDays(addDays(m.slice(0, 7) + "-28", 4).slice(0, 8) + "01", -1); }
/** a quarter's dates, and when its California sales tax return (the month after) and the IRS estimated payment are due */
export function quarterDates(q: string) {
  const y = +q.slice(0, 4), n = +q.slice(-1);
  const start = `${y}-${String(n * 3 - 2).padStart(2, "0")}-01`, end = lastOfMonth(`${y}-${String(n * 3).padStart(2, "0")}`);
  const salesDue = n === 4 ? `${y + 1}-01-31` : lastOfMonth(`${y}-${String(n * 3 + 1).padStart(2, "0")}`);
  const estDue = [`${y}-04-15`, `${y}-06-15`, `${y}-09-15`, `${y + 1}-01-15`][n - 1];
  return { start, end, sales_tax_due: salesDue, estimated_tax_due: estDue };
}

export async function buildBooks(db: any, from: string, to: string, opts: { now?: number; stripeCall?: typeof stripe } = {}) {
  const R = await buildReport(db, from, to, opts.now ?? Date.now());
  const N = R.now, today: string = R.today;
  const call = opts.stripeCall ?? stripe;

  // product cost, from Inventory (and what's on the shelf now, at her cost)
  const { data: prods } = await db.from("products").select("id, name, cost_cents, stock, hidden");
  const cost: Record<string, number | null> = {};
  const stock = { value_cents: 0, units: 0, products: 0, no_cost: [] as string[] };
  for (const p of prods ?? []) {
    cost[p.id] = p.cost_cents == null ? null : n0(p.cost_cents);
    const s = n0(p.stock);
    if (p.stock == null || s <= 0) continue;
    if (p.cost_cents == null) { stock.no_cost.push(String(p.name ?? p.id)); continue; }
    stock.value_cents += s * n0(p.cost_cents); stock.units += s; stock.products++;
  }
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

  // card fees and refunds: Stripe's own numbers; payouts to her bank
  let st: Awaited<ReturnType<typeof stripeMoney>> = null;
  try { st = await stripeMoney(from, to, call); } catch (e) { console.error("books stripe", e); }
  let pays: Awaited<ReturnType<typeof stripePayouts>> = null;
  try { pays = await stripePayouts(from, to, call); } catch (e) { console.error("books payouts", e); }
  const cardRows = R.rows.filter((r: any) => r.method === "card" || r.method === "online" || r.method === "link" || r.method === "tap_app" || r.kind === "Membership bill");
  const estFee = (c: number) => (c > 0 ? Math.round(c * 0.029) + 30 : 0);
  const rowIn = (r: any) => n0(r.services_cents) + n0(r.products_cents) + n0(r.other_cents) + n0(r.shipping_cents) + n0(r.tax_cents) + n0(r.tip_cents);
  const feesByDay: Record<string, number> = {}, refundsByDay: Record<string, number> = {};
  if (st) for (const [d, x] of Object.entries(st.byDay)) { feesByDay[d] = x.fees; refundsByDay[d] = x.refunds + x.disputes; }
  else for (const r of cardRows) feesByDay[r.date] = (feesByDay[r.date] ?? 0) + estFee(rowIn(r));
  const fees = Object.values(feesByDay).reduce((a, b) => a + b, 0);
  const refunds = Object.values(refundsByDay).reduce((a, b) => a + b, 0);

  // her entries: costs (monthly ones once a month), money from outside the site, drives, stock bought for resale
  const store = await loadStore(db);
  const ent = store.list.flatMap((e) => expand(e, from, to, today));
  const exps = ent.filter((e) => e.kind === "out" && !isResale(e.category));
  const resale = ent.filter((e) => e.kind === "out" && isResale(e.category));
  const incs = ent.filter((e) => e.kind === "in");
  const expByCat: Record<string, number> = {};
  for (const e of exps) expByCat[e.category] = (expByCat[e.category] ?? 0) + e.amount_cents;
  const expenses = exps.reduce((t, e) => t + e.amount_cents, 0);
  const incBySrc: Record<string, number> = {};
  for (const e of incs) incBySrc[e.category] = (incBySrc[e.category] ?? 0) + e.amount_cents;
  const outside = incs.reduce((t, e) => t + e.amount_cents, 0);
  const miles = Math.round(exps.reduce((t, e) => t + n0(e.miles), 0) * 10) / 10;

  // receipts: links that work for an hour
  const urls: Record<string, string> = {};
  const paths = [...new Set(ent.map((e) => e.receipt).filter(Boolean))] as string[];
  if (paths.length) {
    try {
      const { data } = await db.storage.from(BUCKET).createSignedUrls(paths, 3600);
      for (const u of data ?? []) if (u?.path && u?.signedUrl) urls[u.path] = u.signedUrl;
    } catch (e) { console.error("receipt links", e); }
  }

  const moneyIn = N.revenue_cents + N.shipping_cents + outside;
  // refunds are shown, not taken off: a refunded order and a refunded deposit are already left out of money in
  const out = fees + cogs + postage + expenses;

  // month by month
  const months: Record<string, any> = {};
  const M = (d: string) => (months[month(d)] ??= { month: month(d), services: 0, products: 0, memberships: 0, gifts: 0, fees_in: 0, shipping: 0, outside: 0, in: 0,
    card_fees: 0, refunds: 0, product_cost: 0, postage: 0, expenses: 0, out: 0, profit: 0, tips: 0, sales_tax: 0 });
  for (let d = from.slice(0, 8) + "01"; d <= to; d = addDays(d.slice(0, 8) + "28", 4).slice(0, 8) + "01") M(d < from ? from : d);
  for (const r of R.rows) {
    const m = M(r.date);
    m.tips += n0(r.tip_cents); m.sales_tax += n0(r.tax_cents);
    if (r.kind === "Visit" || r.kind === "Studio sale" || String(r.kind).startsWith("Online order")) { m.services += n0(r.services_cents); m.products += n0(r.products_cents); if (r.kind !== "Visit") { m.gifts += n0(r.other_cents); m.shipping += n0(r.shipping_cents); } }
    else if (r.kind === "Membership bill") m.memberships += n0(r.other_cents);
    else m.fees_in += n0(r.other_cents);
  }
  for (const [d, c] of Object.entries(feesByDay)) M(d).card_fees += c;
  for (const [d, c] of Object.entries(refundsByDay)) M(d).refunds += c;
  for (const [d, c] of Object.entries(cogsByDay)) M(d).product_cost += c;
  for (const s of ships) M(dayOf(s.shipped_at)).postage += postageOf(s);
  for (const e of exps) M(e.date).expenses += e.amount_cents;
  for (const e of incs) M(e.date).outside += e.amount_cents;
  for (const m of Object.values(months)) {
    m.in = m.services + m.products + m.memberships + m.gifts + m.fees_in + m.shipping + m.outside;
    m.out = m.card_fees + m.product_cost + m.postage + m.expenses;
    m.profit = m.in - m.out;
  }

  // the tax summary, as Schedule C lays it out. Tips are income for her (line 1); sales tax isn't (it's the state's)
  const rate = store.settings.tax_rate;
  const tLines: { line: string; name: string; cents: number; note?: string }[] = [];
  if (fees) tLines.push({ line: "10", name: "Card fees (Stripe)", cents: fees });
  if (postage) tLines.push({ line: "27a", name: "Postage & packing", cents: postage });
  for (const c of CATS) if (expByCat[c.name]) tLines.push({ line: c.line, name: c.name, cents: expByCat[c.name], note: c.note });
  tLines.sort((a, b) => parseFloat(a.line) - parseFloat(b.line) || (a.line < b.line ? -1 : a.line > b.line ? 1 : 0));
  const gross = moneyIn + N.tips_cents;
  const netTax = gross - cogs - (fees + postage + expenses);
  const aside = (c: number) => Math.max(0, Math.round((c * rate) / 100));

  // by quarter: sales tax to send the state, and income tax to set aside
  const qs: Record<string, any> = {};
  for (const m of Object.values(months)) {
    const k = quarterOf(m.month + "-01");
    const q = (qs[k] ??= { quarter: k, ...quarterDates(k), sales_tax: 0, profit: 0, tips: 0 });
    q.sales_tax += m.sales_tax; q.profit += m.profit; q.tips += m.tips;
  }
  const quarters = Object.values(qs).map((q: any) => ({
    quarter: q.quarter, start: q.start, end: q.end, sales_tax_due: q.sales_tax_due, estimated_tax_due: q.estimated_tax_due,
    sales_tax_cents: q.sales_tax, set_aside_cents: aside(q.profit + q.tips),
    part: from > q.start || to < q.end,              // the dates picked cover only part of it
    open: today < q.end,                             // still going
  })).sort((a, b) => (a.quarter < b.quarter ? 1 : -1));

  // gift certificates sold and not used yet: money already counted, still owed in visits
  let giftsOwed: { sold_cents: number; sold: number; bonus_cents: number; bonus: number } | null = { sold_cents: 0, sold: 0, bonus_cents: 0, bonus: 0 };
  try {
    const { data, error } = await db.from("gift_cards").select("label, balance_cents, status, source").eq("status", "active");
    if (error) throw error;
    for (const g of data ?? []) {
      if (g.source === "membership") continue;
      const bonus = String(g.label ?? "").startsWith("Holiday bonus");
      if (bonus) { giftsOwed.bonus_cents += n0(g.balance_cents); giftsOwed.bonus++; }
      else { giftsOwed.sold_cents += n0(g.balance_cents); giftsOwed.sold++; }
    }
  } catch (e) { console.error("books gifts owed", e); giftsOwed = null; }

  // every line, in and out, for the accountant, each with its Schedule C line
  const lines: any[] = R.rows.map((r: any) => ({ date: r.date, type: r.kind, who: r.name || r.email, what: r.what, line: "1",
    in_cents: n0(r.services_cents) + n0(r.products_cents) + n0(r.other_cents) + n0(r.shipping_cents), out_cents: 0, tax_cents: n0(r.tax_cents), tip_cents: n0(r.tip_cents) }));
  for (const m of Object.values(months)) {
    const last = m.month === month(to) ? to : lastOfMonth(m.month);
    if (m.card_fees) lines.push({ date: last, type: st ? "Card fees (Stripe)" : "Card fees (estimated)", who: "Stripe", what: "Month total", line: "10", in_cents: 0, out_cents: m.card_fees, tax_cents: 0, tip_cents: 0 });
    if (m.product_cost) lines.push({ date: last, type: "Cost of products sold", who: "", what: "At your cost from Inventory", line: "Part III", in_cents: 0, out_cents: m.product_cost, tax_cents: 0, tip_cents: 0 });
  }
  for (const s of ships) lines.push({ date: dayOf(s.shipped_at), type: "Postage", who: s.name ?? "", what: s.postage_cents != null ? "Label + supplies" : "Estimated (no label price yet)", line: "27a", in_cents: 0, out_cents: postageOf(s), tax_cents: 0, tip_cents: 0 });
  const drive = (e: Expense) => (e.miles ? ` (${e.miles} mi × ${e.rate}¢)` : "");
  for (const e of exps) lines.push({ date: e.date, type: "Expense · " + e.category, who: "", what: e.what + drive(e) + (e.repeat ? " (monthly)" : ""), line: lineOf(e.category), in_cents: 0, out_cents: e.amount_cents, tax_cents: 0, tip_cents: 0 });
  for (const e of incs) lines.push({ date: e.date, type: "Income · " + e.category, who: "", what: e.what, line: "1", in_cents: e.amount_cents, out_cents: 0, tax_cents: 0, tip_cents: 0 });
  for (const e of resale) lines.push({ date: e.date, type: "Bought for resale", who: "", what: `${e.what}: $${(e.amount_cents / 100).toFixed(2)}, counted as each product sells`, line: "Part III", in_cents: 0, out_cents: 0, tax_cents: 0, tip_cents: 0 });
  lines.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  const entry = (e: Expense & { base?: string }) => ({ ...e, id: e.base ?? e.id, occurrence: e.base ? e.id : undefined, line: e.kind === "in" ? "1" : lineOf(e.category),
    resale: isResale(e.category), receipt_url: e.receipt ? urls[e.receipt] ?? null : null });
  const checked = new Set(store.settings.payouts_checked);

  return {
    from, to, today,
    in: { services: N.services_cents, products: N.products_cents, memberships: N.memberships_cents, gifts: N.gifts_cents, fees: N.fees_cents, shipping: N.shipping_cents,
      outside, outside_by_src: incBySrc, total: moneyIn },
    out: { card_fees: fees, card_fees_from: st ? "stripe" : "estimate", refunds, product_cost: cogs, postage, expenses, expenses_by_cat: expByCat, miles, total: out },
    profit: moneyIn - out, kept_per_dollar: moneyIn ? Math.round(((moneyIn - out) / moneyIn) * 100) : null,
    aside: { tips: N.tips_cents, sales_tax: N.tax_cents, products_sold: soldQty, packages: ships.length, stripe_transactions: st?.transactions ?? null,
      resale_cents: resale.reduce((t, e) => t + e.amount_cents, 0) },
    tax: { gross_cents: gross, cogs_cents: cogs, lines: tLines, expenses_cents: fees + postage + expenses, net_cents: netTax, rate, set_aside_cents: aside(netTax), quarters },
    payouts: pays == null ? null : {
      list: pays.map((p) => ({ ...p, checked: checked.has(p.id) })),
      total_cents: pays.filter((p) => p.status !== "failed" && p.status !== "canceled").reduce((t, p) => t + p.amount_cents, 0),
      problems: pays.filter((p) => p.status === "failed" || p.status === "canceled").length,
    },
    gifts_owed: giftsOwed,
    stock,
    missing_cost: Object.values(noCost).sort((a, b) => b.qty - a.qty),
    entries: ent.map(entry).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    repeating: store.list.filter((e) => e.repeat && (!e.until || e.until >= today)).map((e) => entry(e)),
    expenses: exps.map(entry).sort((a, b) => (a.date < b.date ? 1 : -1)),
    categories: CATS.map((c) => ({ name: c.name, line: c.line, note: c.note ?? "", resale: !!c.resale })),
    income_sources: INCOME_SRC,
    irs_rate: irsRate(today),
    months: Object.values(months).sort((a: any, b: any) => (a.month < b.month ? 1 : -1)),
    lines,
  };
}
