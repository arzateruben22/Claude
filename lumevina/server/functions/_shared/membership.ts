// Lumevina — Glow Membership on the server: the plans (the same as
// js/membership.js) and the member a booking belongs to.

// deno-lint-ignore-file no-explicit-any
import { norm, upsertContact } from "./contacts.ts";
import { button, esc, money, page, sendEmail } from "./mail.ts";
import { cardLabel, stripe as stripeApi } from "./stripe.ts";

// Nov 30 2026: Glow ($175, a $200 facial) and Glow Premium (the 90-minute Glow Premium Facial, $310; $240 then, $260 from Dec 1),
// which replaces Ageless and keeps its plan id "ageless" (members, subscriptions and the database stay as they
// are). The founding rate and the Founding Five kit are retired (both caps 0). Glow Premium gives a skincare
// welcome gift Evelyn hand-picks at the first Premium facial (memberships.gift: owed → given).
// ProCell and the medium-depth peels are outside both plans: never covered, discounted or deposit-free (excluded()).
// No early access (Dec 1 2026): This Week's Openings go to everyone the moment she posts them (_shared/openings.ts).
export const PLANS: Record<string, { name: string; price_cents: number; founding_cents: number; value_cents: number; retail: number; extras: number; gift?: boolean; covers: string[]; facial: string; primary: string }> = {
  glow: { name: "Glow", price_cents: 17500, founding_cents: 17500, value_cents: 20000, retail: 0.10, extras: 0.15,
    covers: ["lumevina-custom-facial", "monthly-acne-treatment"], facial: "Lumevina Custom Facial", primary: "lumevina-custom-facial" },
  // extras: 0 (Dec 1 2026): the 15% off add-ons is Glow's alone; Glow Premium's facial already includes up to 3 upgrades
  ageless: { name: "Glow Premium", price_cents: 24000, founding_cents: 24000, value_cents: 31000, retail: 0.10, extras: 0, gift: true,   // Dec 3 2026: $240, regularly $310, 10% off skincare
    covers: ["glow-premium-facial", "lumevina-custom-facial", "monthly-acne-treatment"], facial: "Glow Premium Facial", primary: "glow-premium-facial" },
};
// Evelyn's prices (Studio → Membership prices, site_settings "plan_prices"): what a new member joins at. A member keeps the
// rate they joined at (their Stripe subscription and memberships.price_cents).
const PLAN_BASE: Record<string, number> = Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, p.price_cents]));
export async function loadPlanPrices(db: any) {
  const { data } = await db.from("site_settings").select("value").eq("key", "plan_prices").maybeSingle();
  for (const [k, base] of Object.entries(PLAN_BASE)) {
    const n = Number(data?.value?.[k]);
    const cents = n >= 50 && n <= 1000 ? Math.round(n * 100) : base;
    PLANS[k].price_cents = cents; PLANS[k].founding_cents = cents;
  }
}
export const FOUNDING_CAP = 0, FIVE_CAP = 0, BANK_CAP = 2, MIN_MONTHS = 3, BANK_AFTER_CANCEL_DAYS = 60;
export const EXTRAS_OFF = 0.15;   // Glow's: add-ons and anything else booked with a membership facial (PLANS[plan].extras)
/** The medium-depth peels (the Corrective Peel's two options, and the older Medium Chemical Peel id). */
export const MEDIUM_PEELS = ["corrective-peel", "corrective-peel-dermaplaning", "medium-chemical-peel"];
/** ProCell and the medium-depth peels: outside the memberships, always at their regular price and deposit. */
export const excluded = (serviceId: string) => /^procell/.test(serviceId) || MEDIUM_PEELS.includes(serviceId);
export const extrasFor = (m: any) => (m && PLANS[m.plan] ? PLANS[m.plan].extras : 0);

/** Their membership, if it's live (or ended less than 60 days ago with facials still banked). */
export async function memberFor(db: any, email: string) {
  const { data } = await db.from("memberships").select("*").eq("email", norm(email)).order("created_at", { ascending: false }).limit(1);
  const m = data?.[0];
  if (!m) return null;
  if (m.status !== "cancelled") return m;
  const until = Date.parse(m.cancel_at ?? m.created_at) + BANK_AFTER_CANCEL_DAYS * 864e5;
  return m.credits > 0 && Date.now() < until ? m : null;
}
export const isLive = (m: any) => !!m && (m.status === "active" || m.status === "cancelling");
export const covers = (m: any, serviceId: string) => !!m && !excluded(serviceId) && !!PLANS[m.plan]?.covers.includes(serviceId);

export async function foundingLeft(db: any) {
  const { count } = await db.from("memberships").select("id", { count: "exact", head: true }).eq("founding", true).neq("status", "cancelled");
  return Math.max(0, FOUNDING_CAP - (count ?? 0));
}

// ── Stripe Billing: one subscription per member (functions/membership, stripe-webhook) ──

const iso = (unix: number | null | undefined) => (unix ? new Date(unix * 1000).toISOString() : null);
const addMonths = (d: Date, n: number) => { const x = new Date(d); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString(); };

/** What they agreed to and how to cancel, by email to keep: when they join, and once a year after (client-reminders). */
export async function emailTerms(m: any, yearly = false) {
  const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, ""), first = String(m.name ?? "").split(" ")[0], plan = PLANS[m.plan]?.name ?? "Glow";
  const date = (v: string) => new Date(v).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });
  const past = Date.parse(m.min_ends_at) <= Date.now();
  const rows = [
    ["Price", `${money(m.price_cents)} a month, plus any tax, charged automatically to your card on file`],
    ["Next billing date", date(m.next_bill_at)],
    ["Minimum", past ? "Done. You're month to month now." : `${MIN_MONTHS} months, through ${date(m.min_ends_at)}, then month to month`],
    ["It renews", "Every month until you cancel"],
    ["To cancel", "Sign in on the website, open My Profile, and tap Cancel membership. You can do it any time; it ends after your minimum or the month you've paid for, whichever is later. You can also reply to this email."],
  ];
  return await sendEmail(m.email, yearly ? "Your yearly membership reminder" : "Welcome to your Lumevina membership", page(yearly ? "Your membership, once a year" : `Welcome${first ? ", " + first : ""}`,
    `<p style="font-size:15px;line-height:1.55">${yearly ? `A quick reminder of your ${esc(plan)} membership. There's nothing you need to do.` : `Your ${esc(plan)} membership is active. Here are your terms to keep.`}</p>` +
    `<table role="presentation" style="width:100%;border-collapse:collapse;font-size:15px;line-height:1.5">${rows.map(([a, b]) => `<tr><td style="padding:10px 12px 10px 0;border-bottom:1px solid #E7E4DE;vertical-align:top;color:#6B625A;width:34%">${esc(a)}</td><td style="padding:10px 0;border-bottom:1px solid #E7E4DE;vertical-align:top">${esc(b)}</td></tr>`).join("")}</table>` +
    (site ? button(`${site}/`, "Open Lumevina") : "") + `<p style="font-size:15px">— Evelyn</p>`), Deno.env.get("OWNER_EMAIL") ?? undefined).catch(() => false);
}

/**
 * The membership row for a Stripe subscription, made the first time either
 * Stripe event about it arrives (checkout finished, or the first invoice
 * paid: they can come in either order). The subscription's metadata says
 * whose it is and which plan.
 */
export async function ensureMembership(db: any, subscriptionId: string) {
  const { data: had } = await db.from("memberships").select("*").eq("stripe_subscription_id", subscriptionId).maybeSingle();
  if (had) return had;
  const r = await stripeApi(`subscriptions/${subscriptionId}`);
  if (!r.ok) return null;
  const sub = r.data, meta = sub.metadata ?? {};
  const plan = PLANS[meta.plan] ? meta.plan : null;
  const email = norm(meta.email);
  if (!plan || !email) { console.error("membership metadata", subscriptionId); return null; }
  const { count: fives } = await db.from("memberships").select("id", { count: "exact", head: true }).not("five_no", "is", null);
  const five = (fives ?? 0) < FIVE_CAP ? (fives ?? 0) + 1 : null;
  const pm = typeof sub.default_payment_method === "string" ? sub.default_payment_method : sub.default_payment_method?.id ?? null;
  const started = new Date((sub.start_date ?? Date.now() / 1000) * 1000);
  const row = {
    email, name: meta.name || null, plan, price_cents: Number(sub.items?.data?.[0]?.price?.unit_amount ?? PLANS[plan].price_cents),
    status: "active", credits: 0, started_at: started.toISOString(), min_ends_at: addMonths(started, MIN_MONTHS),
    next_bill_at: iso(sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end) ?? addMonths(started, 1),
    founding: meta.founding === "1", five_no: five, five_kit: five ? "ready" : null, five_addon: five ? "ready" : null,
    gift: PLANS[plan].gift ? "owed" : null,
    stripe_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer?.id ?? null,
    stripe_subscription_id: subscriptionId, payment_method: pm, card_label: (await cardLabel(pm)) || null,
  };
  const { data, error } = await db.from("memberships").insert(row).select("*").single();
  if (error) {   // the other event got there first
    const { data: again } = await db.from("memberships").select("*").eq("stripe_subscription_id", subscriptionId).maybeSingle();
    return again ?? null;
  }
  await db.from("membership_ledger").insert({ membership_id: data.id, kind: "joined", amount_cents: row.price_cents });
  await emailTerms(data);   // a row is only made once, so this goes out once
  // their card holds their bookings too
  await upsertContact(db, { email, name: row.name ?? undefined });
  if (pm) await db.from("contacts").update({ stripe_customer: row.stripe_customer_id, payment_method: pm, card_label: row.card_label }).eq("email", email);
  return data;
}

/**
 * A paid invoice adds that month's facial. With two waiting, billing holds:
 * the subscription's next invoices are voided until one is booked.
 */
export async function creditInvoice(db: any, invoice: any) {
  const subId = typeof invoice.subscription === "string" ? invoice.subscription
    : invoice.subscription?.id ?? invoice.parent?.subscription_details?.subscription ?? null;
  if (!subId || !(invoice.amount_paid > 0)) return null;
  const m = await ensureMembership(db, subId);
  if (!m) return null;
  const { error } = await db.from("membership_ledger").insert({ membership_id: m.id, kind: "billed", amount_cents: invoice.amount_paid, invoice_id: invoice.id });
  if (error) return m;                                    // this invoice was already counted
  const credits = m.credits + 1;
  const periodEnd = invoice.lines?.data?.[0]?.period?.end;
  const patch: Record<string, unknown> = { credits, next_bill_at: iso(periodEnd) ?? m.next_bill_at, paused_bill_at: null, billing_failed_at: null };
  if (credits >= BANK_CAP && !m.on_hold) {
    patch.on_hold = true;
    await stripeApi(`subscriptions/${subId}`, { pause_collection: { behavior: "void" } });
    await db.from("membership_ledger").insert({ membership_id: m.id, kind: "held" });
  }
  await db.from("memberships").update(patch).eq("id", m.id);
  return { ...m, ...patch, counted: true };                // first time this invoice was seen (the webhook emails Evelyn on renewals)
}

/** Stripe changed the subscription (cancelled at a date, ended, card updated): mirror it. */
export async function syncSubscription(db: any, sub: any, ended = false) {
  const { data: m } = await db.from("memberships").select("*").eq("stripe_subscription_id", sub.id).maybeSingle();
  if (!m) return null;
  const pm = typeof sub.default_payment_method === "string" ? sub.default_payment_method : sub.default_payment_method?.id ?? null;
  const patch: Record<string, unknown> = {};
  if (ended || sub.status === "canceled") Object.assign(patch, { status: "cancelled", cancel_at: m.cancel_at ?? new Date().toISOString() });
  else if (sub.cancel_at) Object.assign(patch, { status: "cancelling", cancel_at: iso(sub.cancel_at) });
  else if (m.status === "cancelling") Object.assign(patch, { status: "active", cancel_at: null });
  if (pm && pm !== m.payment_method) Object.assign(patch, { payment_method: pm, card_label: (await cardLabel(pm)) || m.card_label });
  if (Object.keys(patch).length) {
    await db.from("memberships").update(patch).eq("id", m.id);
    if (patch.status === "cancelled") await db.from("membership_ledger").insert({ membership_id: m.id, kind: "cancelled" });
  }
  return { ...m, ...patch };
}
