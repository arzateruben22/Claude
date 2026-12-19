// Lumevina — a sale at the studio (functions/studio → sale). Evelyn picks a client (or types a
// name and email for someone new), adds what they're taking home from the shelf and any
// treatment done without a booking, a discount, a tip, and how they paid: their card on file,
// cash, a pay link they open on their phone, Tap to Pay in the Stripe app, or something else. It becomes an order like a
// web order (orders, source "studio"), so the same finish runs: stock comes off, the receipt
// goes out, Glow Points land, the products show under Buy again, and Evelyn's books see it.
//
//   recordSale(db, input) → { ok: true, order, points } | { ok: true, url } (a pay link) | { ok: false, reason }

// deno-lint-ignore-file no-explicit-any
import { CATALOG } from "./catalog.ts";
import { EMAIL, getContact, norm, upsertContact } from "./contacts.ts";
import { fulfillOrder } from "./orders.ts";
import { chargeOnFile, claimTap, findTap, stripe } from "./stripe.ts";
import { expiresAt, payUrl, saleSession } from "./paylink.ts";
import { productTax, taxRate } from "./tax.ts";
import { isSkincare, skincarePct, skincareSale } from "./holiday.ts";

export type SaleInput = {
  email?: string; name?: string; phone?: string;
  items?: { id: string; qty: number }[]; services?: string[];
  // a custom charge (Dec 9 2026, like GlossGenius's): her own line and price, e.g. "Brow tint $15"; taxable when it's a product
  custom?: { label: string; cents: number; qty?: number; taxable?: boolean }[];
  // the price she typed for a line (Dec 9 2026): { "p:<product id>": cents, "s:<service id>": cents }; otherwise the menu's
  prices?: Record<string, number>;
  discount_cents?: number; tip_cents?: number; product_discount_cents?: number;
  method?: "card" | "cash" | "link" | "tap_app" | "other";
  // Tap to Pay (Dec 9 2026): she already charged it in the Stripe app; true records it even when that payment isn't found
  unmatched?: boolean;
  returnUrl?: string;
};

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

export async function recordSale(db: any, input: SaleInput) {
  const email = norm(input.email ?? "");
  if (!EMAIL.test(email)) return { ok: false as const, reason: "email" };
  const name = clip(input.name, 120);
  const method = ["card", "cash", "link", "tap_app", "other"].includes(String(input.method)) ? input.method! : "other";

  // what they're taking: priced from the products table, never from the dashboard
  const want = new Map<string, number>();
  for (const it of Array.isArray(input.items) ? input.items.slice(0, 50) : []) {
    const id = clip(it?.id, 80), qty = Math.round(Number(it?.qty));
    if (id && qty > 0 && qty <= 20) want.set(id, (want.get(id) ?? 0) + qty);
  }
  const items: { id: string; name: string; qty: number; price_cents: number; kind?: string; base_cents?: number; holiday_pct?: number }[] = [];
  const skinIds = new Set<string>();
  const typed = (key: string): number | null => {
    const v = Math.round(Number((input.prices ?? {})[key]));
    return Number.isFinite(v) && v >= 0 && v <= 500000 ? v : null;
  };
  if (want.size) {
    const { data: rows } = await db.from("products").select("id, name, price_cents, stock, category, kind").in("id", [...want.keys()]);
    for (const [id, qty] of want) {
      const p = (rows ?? []).find((r: any) => r.id === id);
      if (!p) return { ok: false as const, reason: "unavailable", id };
      if (p.stock != null && qty > p.stock) return { ok: false as const, reason: "stock", id, left: p.stock, name: p.name };
      items.push({ id, name: p.name, qty, price_cents: typed("p:" + id) ?? p.price_cents });
      if (typed("p:" + id) == null && isSkincare(p.category, p.kind)) skinIds.add(id);   // a price she typed is her own: no sale on top
    }
  }
  // a treatment done on the spot, at the menu price
  for (const id of (Array.isArray(input.services) ? input.services : []).map(String).slice(0, 8)) {
    const s = CATALOG[id];
    if (s) items.push({ id, name: s.name, qty: 1, price_cents: typed("s:" + id) ?? s.price_cents, kind: "service" });
  }
  // custom charges: never touch the shelf (kind set), taxed only when she marks them as a product
  for (const c of (Array.isArray(input.custom) ? input.custom : []).slice(0, 10)) {
    const label = clip(c?.label, 80), cents = Math.round(Number(c?.cents)), qty = Math.round(Number(c?.qty) || 1);
    if (!label || !(cents > 0 && cents <= 500000) || !(qty >= 1 && qty <= 20)) return { ok: false as const, reason: "custom" };
    items.push({ id: "custom", name: label, qty, price_cents: cents, kind: c.taxable ? "custom_tax" : "custom" });
  }
  if (!items.length) return { ok: false as const, reason: "empty" };

  // Lumevina's First-Ever Holiday Sale (Dec 18–21, California time; _shared/holiday.ts), at the studio too (Dec 19 2026): skincare
  // 20% off, or 25% off all of it from $200 of skincare at regular price, by itself, ending by itself. The sale's one promotion:
  // a discount typed on top isn't taken (checkout.html says so and shows the same total).
  const skinBase = items.filter((i) => !i.kind && skinIds.has(i.id)).reduce((s, i) => s + i.price_cents * i.qty, 0);
  const salePct = skinBase > 0 ? skincarePct(skinBase) : 0;
  if (salePct) for (const i of items) if (!i.kind && skinIds.has(i.id)) { i.base_cents = i.price_cents; i.holiday_pct = salePct; i.price_cents = skincareSale(i.price_cents, salePct); }
  const gross = items.reduce((s, i) => s + i.price_cents * i.qty, 0);
  const discount = salePct ? 0 : Math.min(gross, Math.max(0, Math.round(Number(input.discount_cents) || 0)));
  const tip = Math.max(0, Math.round(Number(input.tip_cents) || 0));
  if (discount) items.push({ id: "discount", name: "Discount", qty: 1, price_cents: -discount, kind: "adjust" });
  // sales tax on the products (treatments aren't taxed), at her rate, after the discount on them
  const productCents = items.filter((i) => !i.kind || i.kind === "custom_tax").reduce((s, i) => s + i.price_cents * i.qty, 0);
  const rate = productCents > 0 ? await taxRate(db) : 0;
  const tax = productTax(rate, productCents, gross, discount, discount ? input.product_discount_cents : 0);
  if (tip) items.push({ id: "tip", name: "Tip", qty: 1, price_cents: tip, kind: "adjust" });
  const subtotal = gross - discount;
  const total = subtotal + tax + tip;

  // Tap to Pay in the Stripe app: the client already paid there, so find that payment before anything is saved
  let tap: Awaited<ReturnType<typeof findTap>> | null = null;
  if (method === "tap_app" && total > 0) {
    tap = await findTap(total);
    if (!tap.found && !input.unmatched) return { ok: false as const, reason: "tap_not_found", cents: total, checked: tap.checked };
  }

  const contact = await upsertContact(db, { email, name: name || undefined, phone: clip(input.phone, 40) || undefined, source: "studio" }).catch(() => null) ?? await getContact(db, email);
  const { data: order, error } = await db.from("orders").insert({
    email, name: name || contact?.name || null, items, gifts: [], delivery: "none", source: "studio",
    subtotal_cents: subtotal, shipping_cents: 0, tax_cents: tax, total_cents: total,
  }).select("*").single();
  if (error || !order) { console.error("sale", error); return { ok: false as const, reason: "failed" }; }

  // a pay link: Stripe's page on their phone; the webhook finishes the order when they pay
  if (method === "link") {
    const back = site() || String(input.returnUrl ?? "").split(/[?#]/)[0];
    /* Dec 9 2026: the client picks their own tip on pay.html first (_shared/paylink.ts); a tip Evelyn already put on goes straight to Stripe */
    if (!tip) {
      const url = await payUrl("o", order.id, back, expiresAt((input as any).expires_days));
      if (url) return { ok: true as const, url, order, tip_page: true };
    }
    const s = await saleSession(order, back);
    if (!s.ok || !s.data?.url) {
      await db.from("orders").update({ status: "cancelled" }).eq("id", order.id);
      return { ok: false as const, reason: "payment_unavailable" };
    }
    await db.from("orders").update({ stripe_session: s.data.id }).eq("id", order.id);
    return { ok: true as const, url: String(s.data.url), order };
  }

  // their card on file, charged now
  let pi: string | null = null;
  if (method === "card") {
    if (!contact?.stripe_customer || !contact?.payment_method) return { ok: false as const, reason: "no_card" };
    if (total > 0) {
      const r = await chargeOnFile({ customer: contact.stripe_customer, paymentMethod: contact.payment_method, cents: total,
        description: `Lumevina Aesthetics Spa, at the studio: ${items.filter((i) => !i.kind).map((i) => i.name).join(", ") || "visit"}`, metadata: { kind: "sale", order_id: order.id }, key: `sale-${order.id}` });
      if (!r.ok) { await db.from("orders").update({ status: "cancelled" }).eq("id", order.id); return { ok: false as const, reason: r.reason }; }
      pi = r.id;
    }
  }
  if (tap?.found) {
    pi = tap.id;
    await claimTap(tap.id, { description: `Lumevina Aesthetics Spa, at the studio: ${name || contact?.name || email} · ${items.filter((i) => i.kind !== "adjust").map((i) => i.name).join(", ") || "sale"}`,
      metadata: { kind: "sale", order_id: order.id, client: (name || contact?.name || "").slice(0, 120), email } });
  }
  // cash, other or Tap to Pay: paid, as of now
  const done = await fulfillOrder(db, { metadata: { order_id: order.id }, amount_total: total, payment_intent: pi, customer_details: { name: name || contact?.name || "" }, total_details: { amount_shipping: 0, amount_tax: tax }, paid_how: method });
  const { data: fresh } = await db.from("orders").select("*").eq("id", order.id).maybeSingle();
  return { ok: true as const, order: fresh ?? order, result: done, tap: tap?.found ? { card: tap.card } : null };
}
