// Refunds on website and studio orders (Dec 9 2026).
//
//   refundOrder   Evelyn's Refund button in Studio (functions/studio → order_refund): full or part of what's left,
//                 straight through Stripe, the client emailed.
//   syncRefunds   a refund she made in Stripe's own dashboard instead (functions/stripe-webhook → charge.refunded):
//                 recorded the same way, so the order, the points and the gift certificates agree either way.
//
// Each refund is written into the order's status_history once ({ status: "refunded", refund_id, cents, by }).
// Refunded in full: status "refunded", fulfilment stopped if nothing has gone out yet, gift certificates from the
// order that nobody has used are voided, and the points it earned come back off. That last step runs once only:
// it's guarded by the paid → refunded change, which only one caller can make.
import { stripe } from "./stripe.ts";
import { esc, money, page, sendEmail } from "./mail.ts";
import { balance } from "./points.ts";

const UNSENT = ["new", "ready", "packed", "ordered"];   // nothing has left the spa or the supplier yet

/** What Stripe charged for the order and how much is already refunded. */
async function chargeOf(pi: string) {
  const r = await stripe(`payment_intents/${pi}`, { "expand[]": "latest_charge" }, { method: "GET" });
  const ch = r.data?.latest_charge;
  if (!r.ok || !ch || typeof ch !== "object") return null;
  return { id: String(ch.id), amount: Number(ch.amount ?? 0), refunded: Number(ch.amount_refunded ?? 0) };
}

/** Write refunds into the order (each once), and on a full refund close it out. */
async function record(db: any, orderId: string, refunds: { id: string; cents: number; by: string }[], fullyRefunded: boolean) {
  const { data: o } = await db.from("orders").select("*").eq("id", orderId).maybeSingle();
  if (!o) return { voided: [] as string[], used: [] as string[], points: 0 };
  const seen = new Set((o.status_history ?? []).map((h: any) => h?.refund_id).filter(Boolean));
  const fresh = refunds.filter((r) => !seen.has(r.id));
  const at = new Date().toISOString();
  if (fresh.length) {
    const history = [...(o.status_history ?? []), ...fresh.map((r) => ({ status: "refunded", at, refund_id: r.id, cents: r.cents, by: r.by }))];
    await db.from("orders").update({ status_history: history }).eq("id", orderId);
  }
  if (!fullyRefunded) return { voided: [], used: [], points: 0 };

  // the one paid → refunded change: whoever makes it closes the order out
  const patch: any = { status: "refunded" };
  if (UNSENT.includes(o.fulfill_status ?? "new")) patch.fulfill_status = "cancelled";
  const { data: claimed } = await db.from("orders").update(patch).eq("id", orderId).eq("status", "paid").select("id");
  if (!claimed?.length) return { voided: [], used: [], points: 0 };

  // gift certificates it paid for: void the untouched ones; a part-used one stays, and Studio says so
  const voided: string[] = [], used: string[] = [];
  for (const code of o.gift_codes ?? []) {
    const { data: g } = await db.from("gift_cards").select("code, amount_cents, balance_cents, status").eq("code", code).maybeSingle();
    if (!g) continue;
    if (g.status === "active" && g.balance_cents === g.amount_cents) {
      const { data: v } = await db.from("gift_cards").update({ status: "void" }).eq("code", code).eq("status", "active").eq("balance_cents", g.amount_cents).select("code");
      (v?.length ? voided : used).push(code);
    } else if (g.status !== "void") used.push(code);
  }

  // the points this order earned come back off (never taking the balance below zero)
  let points = 0;
  const { data: rows } = await db.from("rewards_ledger").select("delta").eq("order_id", orderId);
  const earned = (rows ?? []).reduce((s: number, r: any) => s + (Number(r.delta) > 0 ? Number(r.delta) : 0), 0);
  const already = (rows ?? []).some((r: any) => Number(r.delta) < 0);
  if (earned > 0 && !already) {
    const have = Math.max(0, Number(await balance(db, o.email).catch(() => 0)) || 0);
    points = Math.min(earned, have);
    if (points > 0) {
      const { error } = await db.from("rewards_ledger").insert({ email: String(o.email).toLowerCase(), delta: -points, label: `Refunded order ${o.ref}`, order_id: orderId });
      if (error) { console.error("refund points", error); points = 0; }
    }
  }
  return { voided, used, points };
}

/** Evelyn's Refund button. cents: how much (default: everything still refundable). */
export async function refundOrder(db: any, id: string, cents?: number) {
  const { data: o } = await db.from("orders").select("*").eq("id", id).maybeSingle();
  if (!o) return { ok: false as const, reason: "not_found" };
  if (o.status !== "paid") return { ok: false as const, reason: o.status === "refunded" ? "already_refunded" : "not_paid" };
  if (!o.stripe_payment_intent) return { ok: false as const, reason: "no_card" };   // cash or another way: nothing to send back through Stripe
  const ch = await chargeOf(o.stripe_payment_intent);
  if (!ch) return { ok: false as const, reason: "stripe" };
  const left = ch.amount - ch.refunded;
  if (left <= 0) {
    await record(db, id, [], true);
    return { ok: false as const, reason: "already_refunded" };
  }
  const amount = cents == null ? left : Math.round(Number(cents));
  if (!Number.isFinite(amount) || amount < 1 || amount > left) return { ok: false as const, reason: "amount", left };

  // the same tap twice (or a retry) is the same refund: the key is the order, what was refunded before, and the amount
  const r = await stripe("refunds", { payment_intent: o.stripe_payment_intent, amount, metadata: { order_id: id, by: "studio" } },
    { idempotency: `order-refund-${id}-${ch.refunded}-${amount}` });
  if (!r.ok || !r.data?.id) return { ok: false as const, reason: String(r.data?.error?.code ?? "refund_failed"), message: String(r.data?.error?.message ?? "") };

  const full = ch.refunded + amount >= ch.amount;
  const out = await record(db, id, [{ id: String(r.data.id), cents: amount, by: "studio" }], full);

  const first = String(o.name ?? "").split(" ")[0];
  const emailed = await sendEmail(o.email, `Your refund for order ${o.ref}`, page(`Your refund is on its way${first ? ", " + esc(first) : ""}`,
    `<p style="margin:0 0 12px;font-size:13px;color:#6B625A">Order number <strong style="color:#171717">${esc(o.ref)}</strong></p>` +
    `<p style="font-size:15px;line-height:1.55">I've refunded <strong>${money(amount)}</strong>${full ? "" : " of your order"} to the card you paid with. ` +
    `It usually shows on your statement in 5–10 business days.</p>` +
    (out.voided.length ? `<p style="font-size:15px;line-height:1.55">The gift certificate${out.voided.length > 1 ? "s" : ""} from this order ${out.voided.length > 1 ? "are" : "is"} no longer active.</p>` : "") +
    `<p style="font-size:15px;line-height:1.55">Questions? Just reply to this email.</p>`)).catch(() => false);

  return { ok: true as const, refunded_cents: amount, total_refunded_cents: ch.refunded + amount, full, emailed, ...out };
}

/** A refund made in Stripe's dashboard (the charge.refunded event): record it on the order too. */
export async function syncRefunds(db: any, charge: any) {
  const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!pi) return "no payment";
  const { data: o } = await db.from("orders").select("id").eq("stripe_payment_intent", pi).maybeSingle();
  if (!o) return "not an order";
  const list = await stripe("refunds", { charge: String(charge.id), limit: 100 }, { method: "GET" });
  const refunds = (list.data?.data ?? [])
    .filter((r: any) => r?.status === "succeeded" || r?.status === "pending")
    // Studio's own refunds are written by Studio as it makes them; only the ones made in Stripe's dashboard come from here
    .filter((r: any) => r?.metadata?.by !== "studio")
    .map((r: any) => ({ id: String(r.id), cents: Number(r.amount ?? 0), by: "stripe" }));
  const full = Number(charge.amount_refunded ?? 0) >= Number(charge.amount ?? 0) && Number(charge.amount ?? 0) > 0;
  await record(db, o.id, refunds, full);
  return full ? "refunded" : "part refunded";
}
