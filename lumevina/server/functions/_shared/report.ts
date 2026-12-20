// Lumevina — Studio → Analytics (Dec 19 2026): the real numbers for any dates, from the database.
//
// buildReport(db, from, to) → everything the Analytics page shows, for from..to (California dates, both included) and for the
// same number of days just before it (prev), so each number can say ▲▼ against the period before.
//
// What counts as money in (cash basis, sales tax and tips left out, nothing counted twice):
//   services     completed visits: the deposit paid online + what was paid at checkout, less sales tax and the products sold
//                at the visit; Studio sales of a service (walk-ins) too
//   products     products sold at a visit (after the holiday sale or member %), online orders and Studio sales (after
//                discounts, less tax and shipping)
//   memberships  each paid membership bill (membership_ledger "billed")
//   gifts        gift certificates bought (orders.gifts). Spending one later isn't counted again: the visit only counts what
//                the client paid on top
//   fees         late-cancellation and no-show fees she charged (and didn't waive)
//   Visits are counted on the day of the visit; orders and bills on the day they were paid.
//
// Nothing here writes. Supabase returns at most 1,000 rows a request, so every list is read in pages.

// deno-lint-ignore-file no-explicit-any
import { CATALOG } from "./catalog.ts";

const LA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
export const dayOf = (t: string | number | Date): string => LA.format(new Date(t));
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const toMs = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
export const addDays = (d: string, n: number): string => new Date(toMs(d) + n * 864e5).toISOString().slice(0, 10);
const span = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / 864e5) + 1;
const norm = (e: unknown) => String(e ?? "").trim().toLowerCase();
const n0 = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const PAGE = 1000;

/** Every row a query returns, a page at a time. `make` builds a fresh query each call. */
async function all(make: () => any, max = 50000): Promise<any[]> {
  const out: any[] = [];
  for (let at = 0; at < max; at += PAGE) {
    const { data, error } = await make().range(at, at + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

export function cleanRange(from: unknown, to: unknown, today = dayOf(Date.now())): { from: string; to: string } | null {
  const f = String(from ?? ""), t = String(to ?? "");
  if (!DAY.test(f) || !DAY.test(t) || f > t) return null;
  if (span(f, t) > 400 || f < "2024-01-01" || t > addDays(today, 400)) return null;
  return { from: f, to: t };
}

const BK_COLS = "id, guest_name, guest_email, date, status, services, total_cents, deposit_cents, paid_cents, points_redeemed, referral_code, flash, " +
  "source, checkout, balance_paid_cents, tip_cents, completed_at, fee_cents, fee_kind, fee_waived_at, reward, reward_cents, prev_last_visit, holiday:consent->holiday";
const OR_COLS = "id, ref, status, email, name, items, gifts, subtotal_cents, shipping_cents, tax_cents, total_cents, paid_at, source, reward, reward_cents";

/** One completed visit, split into what it brought in. */
function visitMoney(b: any) {
  const lines: any[] = Array.isArray(b.checkout?.lines) ? b.checkout.lines : [];
  const tax = lines.filter((l) => /^Sales tax/.test(String(l?.label))).reduce((s, l) => s + n0(l.cents), 0);
  const prodGross = (Array.isArray(b.checkout?.products) ? b.checkout.products : []).reduce((s: number, p: any) => s + n0(p.price_cents) * Math.max(1, n0(p.qty)), 0);
  const prodOff = lines.filter((l) => /^(Holiday sale:|Member \d+% off skincare)/.test(String(l?.label))).reduce((s, l) => s - n0(l.cents), 0);
  const collected = n0(b.paid_cents) + n0(b.balance_paid_cents) - tax;
  const products = Math.max(0, Math.min(collected, prodGross - prodOff));
  return { collected: Math.max(0, collected), products, services: Math.max(0, collected - products), tax };
}

/** One paid order (online or a Studio sale), split the same way. */
function orderMoney(o: any) {
  const items: any[] = Array.isArray(o.items) ? o.items : [];
  const gifts = (Array.isArray(o.gifts) ? o.gifts : []).reduce((s: number, g: any) => s + n0(g.amount_cents), 0);
  const services = items.filter((i) => i.kind === "service").reduce((s, i) => s + n0(i.price_cents) * Math.max(1, n0(i.qty)), 0);
  const net = Math.max(0, n0(o.total_cents ?? o.subtotal_cents) - n0(o.tax_cents) - n0(o.shipping_cents));
  const g = Math.min(gifts, net), sv = Math.min(services, net - g);
  return { net, gifts: g, services: sv, products: Math.max(0, net - g - sv) };
}

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export async function buildReport(db: any, from: string, to: string, now = Date.now()) {
  const today = dayOf(now);
  const days = span(from, to);
  const pFrom = addDays(from, -days), pTo = addDays(from, -1);
  const isoFrom = new Date(toMs(pFrom) - 864e5).toISOString(), isoTo = new Date(toMs(to) + 2 * 864e5).toISOString();
  const inP = (d: string, f: string, t: string) => d >= f && d <= t;

  // ── read ──
  const bookings = await all(() => db.from("bookings").select(BK_COLS).gte("date", pFrom).order("date", { ascending: true }));
  const before = await all(() => db.from("bookings").select("guest_email, date").eq("status", "completed").lt("date", from));
  const orders = (await all(() => db.from("orders").select(OR_COLS).in("status", ["paid"]).gte("paid_at", isoFrom).lte("paid_at", isoTo)))
    .filter((o) => o.paid_at);
  let ledger: any[] = [];
  try { ledger = await all(() => db.from("membership_ledger").select("membership_id, kind, amount_cents, created_at").eq("kind", "billed").gte("created_at", isoFrom).lte("created_at", isoTo)); }
  catch (e) { console.error("report ledger", e); }
  let members: any[] = [];
  try { members = await all(() => db.from("memberships").select("id, email, name, plan, price_cents, status, credits, started_at, billing_failed_at, on_hold, cancel_at")); }
  catch (e) { console.error("report members", e); }
  let gifts: any[] = [];
  try { gifts = await all(() => db.from("gift_cards").select("code, label, amount_cents, balance_cents, status, source, purchased_at").gte("purchased_at", isoFrom).lte("purchased_at", isoTo)); }
  catch (e) { console.error("report gifts", e); }
  let views: any[] = [];
  try { views = await all(() => db.from("page_views").select("at, visitor, source").gte("at", isoFrom).lte("at", isoTo), 200000); }
  catch (e) { console.error("report views", e); }
  let contacts: any[] = [];
  try { contacts = await all(() => db.from("contacts").select("email, name, phone, last_visit, visits")); }
  catch (e) { console.error("report contacts", e); }
  let plans: any[] = [];
  try { plans = await all(() => db.from("client_plans").select("email, name, plan")); }
  catch (e) { console.error("report plans", e); }

  const priorDone = new Set(before.map((b) => norm(b.guest_email)));
  const nameOf: Record<string, string> = {};
  for (const c of contacts) if (c.name) nameOf[norm(c.email)] = c.name;
  for (const b of bookings) if (b.guest_name && !nameOf[norm(b.guest_email)]) nameOf[norm(b.guest_email)] = b.guest_name;
  for (const o of orders) if (o.name && !nameOf[norm(o.email)]) nameOf[norm(o.email)] = o.name;
  const memEmail: Record<string, string> = {};
  for (const m of members) memEmail[m.id] = norm(m.email);

  // ── one period's numbers ──
  const summarize = (f: string, t: string) => {
    const s = { revenue_cents: 0, services_cents: 0, products_cents: 0, memberships_cents: 0, gifts_cents: 0, fees_cents: 0, tips_cents: 0,
      tax_cents: 0, shipping_cents: 0, bookings: 0, completed: 0, no_shows: 0, cancelled: 0, no_show_rate: null as number | null, orders: 0, online_orders: 0,
      studio_sales: 0, avg_visit_cents: 0, clients: 0, new_clients: 0, returning_clients: 0, rebook_rate: null as number | null,
      visitors: 0, views: 0 };
    const seen: Record<string, string> = {};   // email → their last completed visit in the period
    let visitCollected = 0;
    for (const b of bookings) {
      if (!inP(b.date, f, t)) continue;
      if (b.status === "cancelled") s.cancelled++; else s.bookings++;
      if (b.status === "no_show") s.no_shows++;
      if (b.fee_cents && !b.fee_waived_at) s.fees_cents += n0(b.fee_cents);
      if (b.status !== "completed") continue;
      s.completed++;
      const m = visitMoney(b);
      s.services_cents += m.services; s.products_cents += m.products; s.tax_cents += m.tax; s.tips_cents += n0(b.tip_cents);
      visitCollected += m.collected;
      const e = norm(b.guest_email);
      if (e && (!seen[e] || b.date > seen[e])) seen[e] = b.date;
    }
    for (const o of orders) {
      if (!inP(dayOf(o.paid_at), f, t)) continue;
      const m = orderMoney(o);
      s.orders++; if (o.source === "studio") s.studio_sales++; else s.online_orders++;
      s.products_cents += m.products; s.services_cents += m.services; s.gifts_cents += m.gifts; s.tax_cents += n0(o.tax_cents); s.shipping_cents += n0(o.shipping_cents);
    }
    for (const l of ledger) if (inP(dayOf(l.created_at), f, t)) s.memberships_cents += n0(l.amount_cents);
    s.revenue_cents = s.services_cents + s.products_cents + s.memberships_cents + s.gifts_cents + s.fees_cents;
    s.no_show_rate = pct(s.no_shows, s.completed + s.no_shows);
    s.avg_visit_cents = s.completed ? Math.round(visitCollected / s.completed) : 0;
    const emails = Object.keys(seen);
    s.clients = emails.length;
    for (const e of emails) {
      const first = bookings.filter((b) => norm(b.guest_email) === e && b.status === "completed" && inP(b.date, f, t)).sort((a, b) => (a.date < b.date ? -1 : 1))[0];
      const earlier = priorDone.has(e) || !!first?.prev_last_visit || bookings.some((b) => norm(b.guest_email) === e && b.status === "completed" && b.date < f);
      if (earlier) s.returning_clients++; else s.new_clients++;
    }
    const again = emails.filter((e) => bookings.some((b) => norm(b.guest_email) === e && b.status !== "cancelled" && b.date > seen[e])).length;
    s.rebook_rate = pct(again, emails.length);
    const who = new Set<string>();
    for (const v of views) if (inP(dayOf(v.at), f, t)) { s.views++; who.add(v.visitor); }
    s.visitors = who.size;
    return s;
  };

  const cur = summarize(from, to), prev = summarize(pFrom, pTo);

  // ── over time: a point a day up to two months, then a point a month ──
  const monthly = days > 62;
  const keyOf = (d: string) => (monthly ? d.slice(0, 7) : d);
  const series: Record<string, { revenue_cents: number; bookings: number; visitors: number }> = {};
  for (let d = from; d <= to; d = addDays(d, 1)) series[keyOf(d)] ??= { revenue_cents: 0, bookings: 0, visitors: 0 };
  for (const b of bookings) {
    if (!inP(b.date, from, to)) continue;
    const pt = series[keyOf(b.date)];
    if (b.status !== "cancelled") pt.bookings++;
    if (b.fee_cents && !b.fee_waived_at) pt.revenue_cents += n0(b.fee_cents);
    if (b.status === "completed") pt.revenue_cents += visitMoney(b).collected;
  }
  for (const o of orders) { const d = dayOf(o.paid_at); if (inP(d, from, to)) series[keyOf(d)].revenue_cents += orderMoney(o).net; }
  for (const l of ledger) { const d = dayOf(l.created_at); if (inP(d, from, to)) series[keyOf(d)].revenue_cents += n0(l.amount_cents); }
  const vis: Record<string, Set<string>> = {};
  for (const v of views) { const d = dayOf(v.at); if (inP(d, from, to)) (vis[keyOf(d)] ??= new Set()).add(v.visitor); }
  for (const k of Object.keys(vis)) series[k].visitors = vis[k].size;

  // ── what sold ──
  const svc: Record<string, { id: string; name: string; n: number }> = {};
  const prod: Record<string, { id: string; name: string; qty: number; cents: number }> = {};
  const items: { date: string; id: string; name: string; qty: number; cents: number }[] = [];
  let itemDay = "";
  const addProd = (id: string, name: string, qty: number, cents: number) => {
    const p = (prod[id] ??= { id, name: name || id, qty: 0, cents: 0 }); p.qty += qty; p.cents += cents;
    items.push({ date: itemDay, id, name: name || id, qty, cents });
  };
  const sources: Record<string, number> = { web: 0, app: 0, admin: 0 };
  for (const b of bookings) {
    if (!inP(b.date, from, to) || b.status === "cancelled") continue;
    sources[b.source] = (sources[b.source] ?? 0) + 1;
    if (b.status !== "completed") continue;
    itemDay = b.date;
    for (const id of Array.isArray(b.services) ? b.services : []) (svc[id] ??= { id, name: CATALOG[id]?.name ?? id, n: 0 }).n++;
    for (const p of Array.isArray(b.checkout?.products) ? b.checkout.products : []) addProd(p.id, p.name, Math.max(1, n0(p.qty)), n0(p.price_cents) * Math.max(1, n0(p.qty)));
  }
  for (const o of orders) {
    if (!inP(dayOf(o.paid_at), from, to)) continue;
    itemDay = dayOf(o.paid_at);
    for (const i of Array.isArray(o.items) ? o.items : []) {
      if (i.kind === "service") { (svc[i.id] ??= { id: i.id, name: i.name || CATALOG[i.id]?.name || i.id, n: 0 }).n += Math.max(1, n0(i.qty)); continue; }
      // only shelf products: a discount line ("adjust"), a custom line and anything below $0 aren't products sold
      if (i.kind || i.id === "custom" || i.id === "discount" || n0(i.price_cents) < 0) continue;
      addProd(i.id, i.name, Math.max(1, n0(i.qty)), n0(i.price_cents) * Math.max(1, n0(i.qty)));
    }
  }

  // ── promotions in the period: what each one gave, so she can see what a sale brought in ──
  const promo: Record<string, { key: string; label: string; n: number; off_cents: number; sales_cents: number }> = {};
  const bump = (key: string, label: string, off: number, sales = 0) => { const p = (promo[key] ??= { key, label, n: 0, off_cents: 0, sales_cents: 0 }); p.n++; p.off_cents += off; p.sales_cents += sales; };
  const REWARD: Record<string, string> = { welcome: "Welcome reward", birthday: "Birthday treat", referral: "A friend's code", points: "Glow Points", member: "Member discount", review: "Review thank-you", flash: "Last-minute openings" };
  for (const b of bookings) {
    if (!inP(b.date, from, to) || b.status === "cancelled") continue;
    const h = b.holiday ?? b.consent?.holiday;
    if (h?.special) bump("holiday_facials", "Holiday facial specials", n0(h.special.off_cents), b.status === "completed" ? visitMoney(b).collected : 0);
    if (h?.glow_gift) bump("holiday_glow_gift", "Holiday Glow Premium gift", 0);
    if (b.flash) bump("flash", REWARD.flash, 0);
    else if (b.referral_code) bump("referral", REWARD.referral, n0(b.reward_cents));
    else if (b.reward && REWARD[b.reward]) bump(b.reward, REWARD[b.reward], n0(b.reward_cents));
    if (n0(b.points_redeemed) > 0 && b.reward !== "points") bump("points", REWARD.points, 0);
    if (b.status === "completed") {
      const off = (Array.isArray(b.checkout?.lines) ? b.checkout.lines : []).filter((l: any) => /^Holiday sale:/.test(String(l?.label))).reduce((s: number, l: any) => s - n0(l.cents), 0);
      if (off > 0) bump("holiday_skincare", "Holiday skincare sale", off, visitMoney(b).products);
    }
  }
  for (const o of orders) {
    if (!inP(dayOf(o.paid_at), from, to)) continue;
    const items: any[] = Array.isArray(o.items) ? o.items : [];
    const off = items.filter((i) => i.holiday_pct).reduce((s, i) => s + (n0(i.base_cents ?? i.price_cents) - n0(i.price_cents)) * Math.max(1, n0(i.qty)), 0);
    if (items.some((i) => i.holiday_pct)) bump("holiday_skincare", "Holiday skincare sale", off, orderMoney(o).products);
    else if (o.reward && REWARD[o.reward]) bump(o.reward, REWARD[o.reward], n0(o.reward_cents));
  }
  const bonus = gifts.filter((g) => String(g.label ?? "").startsWith("Holiday bonus") && inP(dayOf(g.purchased_at), from, to));
  if (bonus.length) {
    promo.holiday_gift = { key: "holiday_gift", label: "Holiday gift certificate bonus", n: bonus.length,
      off_cents: bonus.filter((g) => g.status === "redeemed" || n0(g.balance_cents) < n0(g.amount_cents)).reduce((s, g) => s + n0(g.amount_cents), 0), sales_cents: 0 };
  }
  const giftSold = gifts.filter((g) => g.source === "sale" && !String(g.label ?? "").startsWith("Holiday bonus") && inP(dayOf(g.purchased_at), from, to));

  // ── clients ──
  const spend: Record<string, { email: string; cents: number; visits: number }> = {};
  const add = (e: string, c: number, v: number) => { if (!e) return; const x = (spend[e] ??= { email: e, cents: 0, visits: 0 }); x.cents += c; x.visits += v; };
  for (const b of bookings) if (b.status === "completed" && inP(b.date, from, to)) add(norm(b.guest_email), visitMoney(b).collected, 1);
  for (const o of orders) if (inP(dayOf(o.paid_at), from, to)) add(norm(o.email), orderMoney(o).net, 0);
  const top = Object.values(spend).sort((a, b) => b.cents - a.cents).slice(0, 10).map((x) => ({ ...x, name: nameOf[x.email] ?? x.email }));
  const upcoming = new Set(bookings.filter((b) => b.date >= today && b.status !== "cancelled" && b.status !== "completed").map((b) => norm(b.guest_email)));
  const lastSeen: Record<string, string> = {};
  for (const c of contacts) if (c.last_visit) lastSeen[norm(c.email)] = String(c.last_visit).slice(0, 10);
  for (const b of bookings) if (b.status === "completed" && b.date <= today) { const e = norm(b.guest_email); if (!lastSeen[e] || b.date > lastSeen[e]) lastSeen[e] = b.date; }
  const memberSet = new Set(members.filter((m) => m.status !== "cancelled").map((m) => norm(m.email)));
  const due = Object.entries(lastSeen)
    .map(([email, last]) => ({ email, last_visit: last, days: span(last, today) - 1 }))
    .filter((x) => x.days >= 42 && x.days <= 180 && !upcoming.has(x.email))
    .sort((a, b) => a.days - b.days)
    .slice(0, 40)
    .map((x) => ({ ...x, name: nameOf[x.email] ?? x.email, member: memberSet.has(x.email) }));

  // ── memberships ──
  const live = members.filter((m) => m.status === "active" || m.status === "cancelling");
  const risk = members.filter((m) => m.status !== "cancelled" && (m.billing_failed_at || m.status === "cancelling" || n0(m.credits) >= 2 || m.on_hold))
    .map((m) => ({ email: norm(m.email), name: m.name || nameOf[norm(m.email)] || m.email, plan: m.plan,
      why: m.billing_failed_at ? "Card declined" : m.status === "cancelling" ? `Cancelling${m.cancel_at ? " · ends " + String(m.cancel_at).slice(0, 10) : ""}` : `${n0(m.credits)} facials waiting, not booked` }));
  const memberships = {
    active: live.length,
    mrr_cents: members.filter((m) => m.status === "active").reduce((s, m) => s + n0(m.price_cents), 0),
    joined: members.filter((m) => m.started_at && inP(dayOf(m.started_at), from, to)).length,
    ending: members.filter((m) => m.cancel_at && inP(dayOf(m.cancel_at), from, to)).length,
    facials_waiting: live.reduce((s, m) => s + n0(m.credits), 0),
    at_risk: risk,
  };

  // ── products she recommended (client charts → Recommended for You): who went on to buy them ──
  const recRows = plans.map((p) => ({ email: norm(p.email), name: p.name, recs: p.plan?.recs })).filter((r) => r.recs && Array.isArray(r.recs.ids) && r.recs.ids.length);
  let recBought = 0, recCents = 0, recItems = 0;
  const recClients: any[] = [];
  if (recRows.length) {
    // orders since the first recommendation, matched on the email in any letter case
    const first = recRows.map((r) => String(r.recs.at ?? "")).filter(Boolean).sort()[0] ?? "2024-01-01";
    const want = new Set(recRows.map((r) => r.email));
    let theirs: any[] = [];
    try { theirs = (await all(() => db.from("orders").select("email, items, paid_at, status").in("status", ["paid"]).gte("paid_at", first))).filter((o) => want.has(norm(o.email))); }
    catch (e) { console.error("report recs", e); }
    const visitsAfter = bookings.filter((b) => b.status === "completed");
    for (const r of recRows) {
      const since = String(r.recs.at ?? "");
      const ids = new Set<string>(r.recs.ids);
      let cents = 0; const got = new Set<string>();
      for (const o of theirs) {
        if (norm(o.email) !== r.email || !o.paid_at || (since && o.paid_at < since)) continue;
        for (const i of Array.isArray(o.items) ? o.items : []) if (ids.has(i.id)) { got.add(i.id); cents += n0(i.price_cents) * Math.max(1, n0(i.qty)); }
      }
      for (const b of visitsAfter) {
        if (norm(b.guest_email) !== r.email || (since && String(b.completed_at ?? b.date) < since)) continue;
        for (const p of Array.isArray(b.checkout?.products) ? b.checkout.products : []) if (ids.has(p.id)) { got.add(p.id); cents += n0(p.price_cents) * Math.max(1, n0(p.qty)); }
      }
      recItems += ids.size;
      if (got.size) { recBought++; recCents += cents; }
      recClients.push({ email: r.email, name: r.name || nameOf[r.email] || r.email, recommended: ids.size, bought: got.size, cents, at: since || null });
    }
  }

  // ── every sale in the period, for the CSV ──
  const rows: any[] = [];
  for (const b of bookings) {
    if (!inP(b.date, from, to)) continue;
    if (b.status === "completed") {
      const m = visitMoney(b);
      rows.push({ date: b.date, kind: "Visit", name: b.guest_name ?? "", email: norm(b.guest_email),
        what: (Array.isArray(b.services) ? b.services : []).map((id: string) => CATALOG[id]?.name ?? id).join(" + "),
        services_cents: m.services, products_cents: m.products, other_cents: 0, tax_cents: m.tax, tip_cents: n0(b.tip_cents), method: b.checkout?.method ?? "" });
    }
    if (b.fee_cents && !b.fee_waived_at) rows.push({ date: b.date, kind: b.fee_kind === "no_show" ? "No-show fee" : "Late-cancellation fee", name: b.guest_name ?? "", email: norm(b.guest_email), what: "", services_cents: 0, products_cents: 0, other_cents: n0(b.fee_cents), tax_cents: 0, tip_cents: 0, method: "card" });
  }
  for (const o of orders) {
    const d = dayOf(o.paid_at);
    if (!inP(d, from, to)) continue;
    const m = orderMoney(o);
    rows.push({ date: d, kind: o.source === "studio" ? "Studio sale" : "Online order " + (o.ref ?? ""), name: o.name ?? "", email: norm(o.email),
      what: (Array.isArray(o.items) ? o.items : []).map((i: any) => `${i.name ?? i.id}${n0(i.qty) > 1 ? " × " + i.qty : ""}`).concat(m.gifts ? ["Gift certificate"] : []).join(", "),
      services_cents: m.services, products_cents: m.products, other_cents: m.gifts, shipping_cents: n0(o.shipping_cents), tax_cents: n0(o.tax_cents), tip_cents: 0, method: o.source === "studio" ? "studio" : "online" });
  }
  for (const l of ledger) {
    const d = dayOf(l.created_at);
    if (!inP(d, from, to)) continue;
    const e = memEmail[l.membership_id] ?? "";
    rows.push({ date: d, kind: "Membership bill", name: nameOf[e] ?? "", email: e, what: "", services_cents: 0, products_cents: 0, other_cents: n0(l.amount_cents), tax_cents: 0, tip_cents: 0, method: "card" });
  }
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

  return {
    from, to, prev_from: pFrom, prev_to: pTo, today, days, by: monthly ? "month" : "day",
    now: cur, prev,
    series: Object.entries(series).map(([k, v]) => ({ k, ...v })),
    top_services: Object.values(svc).sort((a, b) => b.n - a.n).slice(0, 10),
    top_products: Object.values(prod).sort((a, b) => b.cents - a.cents || b.qty - a.qty).slice(0, 10),
    items,
    sources,
    promotions: Object.values(promo).sort((a, b) => b.n - a.n),
    gifts: { sold: giftSold.length, sold_cents: giftSold.reduce((s, g) => s + n0(g.amount_cents), 0) },
    clients: { top, due_back: due },
    memberships,
    recs: { clients: recRows.length, products: recItems, bought_clients: recBought, bought_cents: recCents, list: recClients.sort((a, b) => b.cents - a.cents).slice(0, 25) },
    rows,
  };
}
