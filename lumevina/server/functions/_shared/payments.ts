// Lumevina — where the money came from (Dec 9 2026)
//
// Studio's Payments screen showed the Stripe balance but not what it was made of, so a $200-something balance
// left Evelyn guessing. This reads Stripe's recent payments, refunds and bank deposits (read-only) and names each
// payment the way she thinks of it: a booking deposit, a visit she checked out, a sale at the studio, an online
// order, a membership, a late-cancel or no-show fee, or a Tap to Pay charge. The client and what it was for come
// from the booking or order it belongs to (our ids sit on every payment the site makes), or from the card's
// billing details for anything taken outside the site.

// deno-lint-ignore-file no-explicit-any
import { stripe } from "./stripe.ts";
import { names } from "./bookings.ts";

export type Kind = "deposit" | "visit" | "studio" | "shop" | "membership" | "fee" | "tap" | "course" | "other";
export const KIND_LABEL: Record<Kind, string> = {
  deposit: "Booking deposit", visit: "Visit checkout", studio: "Studio sale", shop: "Online order",
  membership: "Membership", fee: "Fee", tap: "Tap to Pay", course: "Skin School", other: "Other payment",
};

/** What a Stripe payment was for, from what the site put on it. */
export function kindOf(p: any): { kind: Kind; label: string } {
  const m = p?.metadata ?? {}, d = String(p?.description ?? "");
  const pmd = p?.latest_charge?.payment_method_details ?? {};
  const present = !!(pmd.card_present || pmd.interac_present) || (p?.payment_method_types ?? []).some((t: string) => /_present$/.test(String(t)));
  if (m.kind === "fee" || /fee$/i.test(d)) return { kind: "fee", label: /no-show/i.test(d) ? "No-show fee" : "Late-cancel fee" };
  if (p?.invoice || /^subscription/i.test(d) || /membership/i.test(d)) return { kind: "membership", label: KIND_LABEL.membership };
  if (m.kind === "course") return { kind: "course", label: KIND_LABEL.course };
  if (m.kind === "booking" || /^deposit/i.test(d)) return { kind: "deposit", label: KIND_LABEL.deposit };
  if (m.kind === "visit" || /^visit/i.test(d)) return { kind: "visit", label: present ? "Visit · Tap to Pay" : KIND_LABEL.visit };
  if (m.kind === "sale" || /at the studio/i.test(d)) return { kind: "studio", label: present ? "Studio sale · Tap to Pay" : KIND_LABEL.studio };
  if (m.order_id || /order/i.test(d)) return { kind: "shop", label: KIND_LABEL.shop };
  if (present) return { kind: "tap", label: KIND_LABEL.tap };
  return { kind: "other", label: KIND_LABEL.other };
}

const cap = (s: string) => s.replace(/^\w/, (x) => x.toUpperCase());
const cardOf = (ch: any) => {
  const d = ch?.payment_method_details ?? {};
  const c = d.card_present ?? d.interac_present ?? d.card ?? null;
  if (c?.last4) return `${cap(String(c.brand ?? "card"))} •••• ${c.last4}`;
  if (d.type === "link") return "Link";
  if (d.type) return cap(String(d.type).replace(/_/g, " "));
  return "";
};
const iso = (sec: any) => (Number(sec) > 0 ? new Date(Number(sec) * 1000).toISOString() : null);
const listOf = (r: any) => (r?.ok && Array.isArray(r.data?.data) ? r.data.data : []);
const svcNames = (services: any) => names((Array.isArray(services) ? services : []).map((s: any) => (typeof s === "string" ? s : s?.id)).filter(Boolean));
const fmtDay = (date: string) => { const d = new Date(date + "T12:00:00"); return isNaN(+d) ? "" : d.toLocaleDateString("en-US", { month: "short", day: "numeric" }); };

/** The last `days` days of money in and out, newest first, plus the bank deposits. null when Stripe can't be reached. */
export async function recentPayments(db: any, days = 30) {
  const since = Math.floor(Date.now() / 1000) - days * 86400;
  const [pi, rf, po] = await Promise.all([
    stripe("payment_intents", { "created[gte]": since, limit: 100, "expand[]": "data.latest_charge.balance_transaction" }, { method: "GET" }),
    stripe("refunds", { "created[gte]": since, limit: 100 }, { method: "GET" }),
    stripe("payouts", { limit: 6 }, { method: "GET" }),
  ]);
  if (!pi.ok) return null;
  const paid = listOf(pi).filter((p: any) => p?.status === "succeeded");
  const live = paid.length ? !!paid[0].livemode : !!pi.data?.data?.[0]?.livemode || !!listOf(po)[0]?.livemode;
  const dash = `https://dashboard.stripe.com/${live ? "" : "test/"}payments/`;

  /* who and what, from our own bookings and orders */
  const bookingIds = [...new Set(paid.map((p: any) => p.metadata?.booking_id).filter(Boolean))];
  const orderIds = [...new Set(paid.map((p: any) => p.metadata?.order_id).filter(Boolean))];
  const customers = [...new Set(paid.filter((p: any) => kindOf(p).kind === "membership" && typeof p.customer === "string").map((p: any) => p.customer))];
  const [bk, od, mb] = await Promise.all([
    bookingIds.length ? db.from("bookings").select("id, guest_name, guest_email, services, date").in("id", bookingIds) : { data: [] },
    orderIds.length ? db.from("orders").select("id, ref, name, email, items, gifts").in("id", orderIds) : { data: [] },
    customers.length ? db.from("memberships").select("stripe_customer_id, name, email, plan").in("stripe_customer_id", customers) : { data: [] },
  ]);
  const byId = (rows: any[], key = "id") => new Map((rows ?? []).map((r: any) => [r[key], r]));
  const B = byId(bk?.data), O = byId(od?.data), M = byId(mb?.data, "stripe_customer_id");

  const payments = paid.map((p: any) => {
    const ch = p.latest_charge ?? {}, bt = typeof ch.balance_transaction === "object" ? ch.balance_transaction : null;
    const { kind, label } = kindOf(p), m = p.metadata ?? {};
    const b = m.booking_id ? B.get(m.booking_id) : null, o = m.order_id ? O.get(m.order_id) : null, mem = typeof p.customer === "string" ? M.get(p.customer) : null;
    let what = "";
    if (b) what = [svcNames(b.services), fmtDay(b.date)].filter(Boolean).join(" · ");
    else if (o) {
      const items = [...(o.items ?? []).filter((i: any) => i.kind !== "adjust").map((i: any) => (i.qty > 1 ? i.qty + " × " : "") + i.name),
        ...(o.gifts ?? []).map(() => "gift certificate")];
      what = [o.ref, items.slice(0, 3).join(", ") + (items.length > 3 ? ` and ${items.length - 3} more` : "")].filter(Boolean).join(" · ");
    } else if (mem) what = (mem.plan === "ageless" ? "Glow Premium" : "Glow") + " membership";
    else if (p.description && !/^(subscription|deposit ·|visit ·)/i.test(p.description)) what = String(p.description).replace(/^Lumevina Aesthetics Spa,? ?/, "").replace(/^at the studio: ?/, "").slice(0, 120);
    const bd = ch.billing_details ?? {};
    const who = b?.guest_name || o?.name || mem?.name || bd.name || b?.guest_email || o?.email || mem?.email || bd.email || p.receipt_email || "";
    const amount = Number(p.amount_received ?? p.amount ?? 0);
    return {
      id: String(p.id), at: iso(p.created), cents: amount, kind, label, who, what, card: cardOf(ch),
      fee_cents: bt ? Number(bt.fee ?? 0) : null, net_cents: bt ? Number(bt.net ?? amount) : null,
      pending: bt ? bt.status === "pending" : null, available_on: bt ? iso(bt.available_on) : null,
      refunded_cents: Number(ch.amount_refunded ?? 0), url: dash + p.id,
    };
  });

  const named = new Map(payments.map((x: any) => [x.id, x]));
  const refunds = listOf(rf).filter((r: any) => r?.status === "succeeded" || r?.status === "pending").map((r: any) => {
    const of = r.payment_intent ? named.get(String(r.payment_intent)) : null;
    return { id: String(r.id), at: iso(r.created), cents: -Number(r.amount ?? 0), kind: "refund", label: "Refund", who: of?.who ?? "",
      what: of ? `${of.label}${of.what ? " · " + of.what : ""}` : "", card: of?.card ?? "", url: r.payment_intent ? dash + r.payment_intent : "" };
  });

  const payouts = listOf(po).map((x: any) => ({ cents: Number(x.amount ?? 0), arrival: iso(x.arrival_date), status: String(x.status ?? "") }));
  return { days, live, more: !!pi.data?.has_more, payments, refunds, payouts };
}
