// Lumevina — the client picks their own tip before Stripe's page (Dec 9 2026).
//
// When Evelyn checks a visit out by pay link or "Scan to pay", or rings up a studio sale that way, the link she
// sends is no longer Stripe's page itself but pay.html on her website: it shows what they're paying for, asks
// for a tip (No tip / 15% / 20% / 25% / their own amount), then opens Stripe's page for the total. Stripe's
// own page can't ask for a tip, so this step is ours. The links are signed, so nobody can open someone else's.
//
//   payUrl("v", bookingId) / payUrl("o", orderId)   the link Evelyn sends
//   payToken(kind, id)                              its signature (checked by functions/pay)
//   visitSession(db, b, q)                          Stripe's page for a visit, the tip on its own line
//   saleSession(order, back)                        Stripe's page for a studio sale, one line for the exact total

// deno-lint-ignore-file no-explicit-any
import { customerFor, stripe } from "./stripe.ts";
import { cardOnly, payLaterOn } from "./paylater.ts";
import { getContact, norm } from "./contacts.ts";
import { cardFor, names, site } from "./bookings.ts";

export async function payToken(kind: "v" | "o", id: string) {
  const secret = Deno.env.get("PREFS_SECRET") || Deno.env.get("STUDIO_KEY") || "";
  if (secret.length < 20) { console.error("payToken: set PREFS_SECRET (or STUDIO_KEY) to 20+ characters"); return ""; }
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`pay:${kind}:${id}`));
  return Array.from(new Uint8Array(mac)).slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time check of a token from the link. */
export async function payTokenOk(kind: "v" | "o", id: string, k: unknown) {
  const want = await payToken(kind, id), got = String(k ?? "");
  if (!want || got.length !== want.length) return false;
  let d = 0;
  for (let i = 0; i < want.length; i++) d |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return d === 0;
}

/** The link to send, or "" when there's no SITE_URL or secret (the caller then opens Stripe's page directly). */
export async function payUrl(kind: "v" | "o", id: string, base = site()) {
  const k = await payToken(kind, id);
  return base && k ? `${base.replace(/\/$/, "")}/pay.html?${kind}=${encodeURIComponent(id)}&k=${k}` : "";
}

/** A visit's Stripe page: the visit, then the tip on its own line. Saves the card for later unless one is already
 *  on file and pay-over-time is on (Klarna / Afterpay / Affirm can't save a card). */
export async function visitSession(db: any, b: any, q: { due_cents: number; tip_cents: number; services: string[] }) {
  const c = await getContact(db, b.guest_email);
  const customer = await customerFor(norm(b.guest_email), b.guest_name ?? "", c?.stripe_customer);
  const saveCard = !(payLaterOn() && await cardFor(db, b));
  const items: any[] = [];
  if (q.due_cents > 0) items.push({ quantity: 1, price_data: { currency: "usd", unit_amount: q.due_cents, product_data: { name: `Your visit · ${names(q.services)}` } } });
  if (q.tip_cents > 0) items.push({ quantity: 1, price_data: { currency: "usd", unit_amount: q.tip_cents, product_data: { name: "Tip for Evelyn" } } });
  return await stripe("checkout/sessions", {
    mode: "payment", customer: customer ?? undefined, line_items: items,
    success_url: `${site()}/?paid=1`, cancel_url: `${site()}/`, metadata: { kind: "visit", booking_id: b.id },
    payment_intent_data: { ...(saveCard ? { setup_future_usage: "off_session" } : {}), metadata: { kind: "visit", booking_id: b.id } },
    ...cardOnly(),
  });
}

/** A studio sale's Stripe page: one line for the exact total (the discount, tax and tip are in it). */
export async function saleSession(order: any, back: string) {
  const items = (order.items ?? []) as any[];
  return await stripe("checkout/sessions", {
    mode: "payment", customer_email: order.email,
    success_url: `${back}/?paid=studio`, cancel_url: `${back}/?paid=cancelled`,
    expires_at: Math.floor(Date.now() / 1000) + 24 * 3600,
    metadata: { order_id: order.id }, payment_intent_data: { metadata: { order_id: order.id }, description: "Lumevina Aesthetics Spa, at the studio" },
    line_items: [{ quantity: 1, price_data: { currency: "usd", unit_amount: order.total_cents, product_data: { name: "Lumevina Aesthetics Spa, at the studio",
      description: items.filter((i) => i.kind !== "adjust").map((i) => (i.qty > 1 ? i.qty + " × " : "") + i.name).join(", ").slice(0, 300) || undefined } } }],
    ...cardOnly(),
  });
}
