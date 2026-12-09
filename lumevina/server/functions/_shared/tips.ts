// Lumevina — sign & tip, after the payment (Dec 9 2026).
//
// The visit or sale is paid first. Then the client sees one screen: their signature and a tip (No tip / 15% / 20% /
// 25% / Other). The tip is its own small payment:
//   card      (the card on file, or the card they just used on a pay link): charged to that same card, no tap needed
//   tap_app   (Tap to Pay in the Stripe app): Evelyn taps the tip in the Stripe app as a second charge; it's found by its amount
//   cash / other: recorded
// The signature is kept with the visit (bookings.checkout.signature) or the sale (orders.status_history, "signed").
//
//   addVisitTip(db, b, { tip_cents, signature_png?, method?, unmatched? })
//   addOrderTip(db, o, { ...the same })
//   → { ok: true, tip_cents, method } | { ok: false, reason }   reasons: already, declined, no_card, tap_not_found, signature

// deno-lint-ignore-file no-explicit-any
import { chargeOnFile, claimTap, findTap, stripe } from "./stripe.ts";
import { notifyOwner } from "./notify.ts";
import { money } from "./mail.ts";

/** Evelyn: a tip came in (with every payment, as she asked) */
const tipAlert = (db: any, who: string, tip: number, how: string) => tip > 0
  ? notifyOwner(db, { kind: "booking", email: true, url: "dashboard.html", title: `Tip: ${money(tip)} from ${who}`,
    body: how === "card" ? "Charged to the same card." : how === "tap_app" ? "Tap to Pay." : how === "cash" ? "Cash." : "Paid another way." }).catch((e) => console.error("notify", e))
  : Promise.resolve();

export type TipInput = { tip_cents?: unknown; signature_png?: unknown; method?: unknown; unmatched?: unknown };
const MAX_TIP = 100000;   // $1,000

const sig = (v: unknown) => {
  const s = String(v ?? "");
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 300000 ? s : null;
};

/** The card behind a payment (its payment method and customer), so the tip can go on the same card. */
async function cardOf(pi: unknown) {
  if (!pi || !/^pi_/.test(String(pi))) return null;
  const r = await stripe(`payment_intents/${pi}`);
  const pm = typeof r.data?.payment_method === "string" ? r.data.payment_method : r.data?.payment_method?.id;
  const cu = typeof r.data?.customer === "string" ? r.data.customer : r.data?.customer?.id;
  return r.ok && pm && cu ? { pm, customer: cu } : null;
}

async function takeTip(tip: number, how: string, pi: unknown, fallback: { customer?: string | null; pm?: string | null } | null,
  meta: Record<string, string>, key: string, label: string, unmatched: boolean) {
  if (how === "card" || how === "link") {
    const c = (await cardOf(pi)) ?? (fallback?.customer && fallback?.pm ? { customer: fallback.customer, pm: fallback.pm } : null);
    if (!c) return { ok: false as const, reason: "no_card" };
    const r = await chargeOnFile({ customer: c.customer, paymentMethod: c.pm, cents: tip, description: `Tip · ${label}`, metadata: { ...meta, tip: "1" }, key });
    return r.ok ? { ok: true as const, method: "card", charge_id: r.id } : { ok: false as const, reason: r.reason ?? "declined" };
  }
  if (how === "tap_app") {
    const t = await findTap(tip);
    if (!t.found) return unmatched ? { ok: true as const, method: "tap_app", charge_id: null } : { ok: false as const, reason: "tap_not_found" };
    await claimTap(t.id, { description: `Tip · ${label}`, metadata: { ...meta, tip: "1" } });
    return { ok: true as const, method: "tap_app", charge_id: t.id };
  }
  return { ok: true as const, method: how === "cash" ? "cash" : "other", charge_id: null };
}

export async function addVisitTip(db: any, b: any, input: TipInput, fallback: { customer?: string | null; pm?: string | null } | null = null) {
  if (b.status !== "completed") return { ok: false as const, reason: "status" };
  if (b.checkout?.signed_at) return { ok: false as const, reason: "already" };
  const tip = Math.max(0, Math.min(MAX_TIP, Math.round(Number(input.tip_cents) || 0)));
  const signature = sig(input.signature_png);
  const how = String(input.method || b.checkout?.method || "other");
  let got: any = { ok: true, method: how, charge_id: null };
  if (tip > 0) {
    got = await takeTip(tip, how, b.checkout?.charge_id, fallback ?? { customer: b.stripe_customer, pm: b.payment_method },
      { kind: "visit", booking_id: String(b.id) }, `tip-${b.id}`, b.guest_name || b.guest_email || "visit", input.unmatched === true);
    if (!got.ok) return got;
  }
  const checkout = { ...(b.checkout ?? {}), tip: tip ? { cents: tip, method: got.method, charge_id: got.charge_id } : null, signature, signed_at: new Date().toISOString() };
  await db.from("bookings").update({ tip_cents: (b.tip_cents || 0) + tip, checkout }).eq("id", b.id);
  await tipAlert(db, b.guest_name || b.guest_email || "a client", tip, got.method);
  return { ok: true as const, tip_cents: tip, method: got.method };
}

export async function addOrderTip(db: any, o: any, input: TipInput) {
  if (o.status !== "paid") return { ok: false as const, reason: "status" };
  if ((o.status_history ?? []).some((h: any) => h?.status === "signed")) return { ok: false as const, reason: "already" };
  const tip = Math.max(0, Math.min(MAX_TIP, Math.round(Number(input.tip_cents) || 0)));
  const how = String(input.method || "card");
  let got: any = { ok: true, method: how, charge_id: null };
  if (tip > 0) {
    got = await takeTip(tip, how, o.stripe_payment_intent, null, { kind: "sale", order_id: String(o.id) }, `tip-${o.id}`, o.name || o.email || "sale", input.unmatched === true);
    if (!got.ok) return got;
  }
  const items = tip ? [...(o.items ?? []), { id: "tip", name: "Tip", qty: 1, price_cents: tip, kind: "adjust" }] : o.items;
  const history = [...(o.status_history ?? []), { status: "signed", at: new Date().toISOString(), signature: sig(input.signature_png), tip_cents: tip, tip_method: got.method, tip_charge: got.charge_id }];
  await db.from("orders").update({ items, total_cents: (o.total_cents || 0) + tip, status_history: history }).eq("id", o.id);
  await tipAlert(db, o.name || o.email || "a client", tip, got.method);
  return { ok: true as const, tip_cents: tip, method: got.method };
}
