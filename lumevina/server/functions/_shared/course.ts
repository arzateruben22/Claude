// Lumevina — Skin School: the offer, enrollments and access (Dec 14 2026).
//
// The course is sold the way the shop is: a Stripe Checkout Session opened by an edge function (functions/course),
// shown inside the site by js/pay-embed.js when the publishable key is set, finished by functions/stripe-webhook.
// The session's metadata says { kind: "course" }. Paid lessons are not in the static site: functions/course hands a
// lesson's text to a signed-in student whose enrollment is paid and in date (lessons.json, written by
// scripts/build-skin-school.mjs --protect and deployed with the function).
//
// The offer lives in site_settings, key "course" (Evelyn or the owner sets it; nothing is sold while open is false):
//   { open: false, price_cents: 9900, seats: 20, cohort: "first", access_days: 365, refund_days: 14, name: "Skin School" }

// deno-lint-ignore-file no-explicit-any
import { norm } from "./contacts.ts";
import { upsertContact } from "./contacts.ts";
import { button, esc, infoBox, money, page, sendEmail } from "./mail.ts";
import { notifyOwner } from "./notify.ts";
import { site } from "./bookings.ts";

export type CourseOffer = { open: boolean; price_cents: number; seats: number; cohort: string; access_days: number; refund_days: number; name: string };

export const OFFER_DEFAULTS: CourseOffer = { open: false, price_cents: 9900, seats: 20, cohort: "first", access_days: 365, refund_days: 14, name: "Skin School" };

const num = (v: unknown, d: number, lo: number, hi: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : d; };

/** The offer as Evelyn set it, with safe defaults for anything missing or out of range. */
export async function courseOffer(db: any): Promise<CourseOffer> {
  const { data } = await db.from("site_settings").select("value").eq("key", "course").maybeSingle();
  const v = data?.value ?? {};
  return {
    open: v.open === true,
    price_cents: num(v.price_cents, OFFER_DEFAULTS.price_cents, 100, 100000),
    seats: num(v.seats, OFFER_DEFAULTS.seats, 0, 10000),
    cohort: /^[a-z0-9-]{1,40}$/.test(String(v.cohort ?? "")) ? String(v.cohort) : OFFER_DEFAULTS.cohort,
    access_days: num(v.access_days, OFFER_DEFAULTS.access_days, 1, 3650),
    refund_days: num(v.refund_days, OFFER_DEFAULTS.refund_days, 0, 365),
    name: String(v.name ?? OFFER_DEFAULTS.name).slice(0, 80) || OFFER_DEFAULTS.name,
  };
}

/** Paid places taken in this group (refunds give the place back). */
export async function seatsTaken(db: any, cohort: string) {
  const { count } = await db.from("course_enrollments").select("id", { count: "exact", head: true }).eq("cohort", cohort).eq("status", "paid");
  return count ?? 0;
}

/** Their enrollment that gives access today, or null. */
export async function activeEnrollment(db: any, email: string) {
  const { data } = await db.from("course_enrollments").select("*").eq("email", norm(email)).eq("status", "paid");
  const now = Date.now();
  const live = (data ?? []).filter((e: any) => Date.parse(e.access_until) > now);
  live.sort((a: any, b: any) => Date.parse(b.access_until) - Date.parse(a.access_until));
  return live[0] ?? null;
}

export const schoolUrl = (path = "") => `${site()}/skin-school/${path}`;

/**
 * A finished Checkout Session with metadata.kind "course": record the enrollment once (the session id is unique, so a
 * repeated webhook is harmless), add them to contacts, email the receipt with how to get in, and tell Evelyn.
 * Paid after the group filled (two people on Stripe's page at once for the last place): still enrolled, and Evelyn
 * is told, because refusing a payment already taken is worse than one extra seat.
 */
export async function finishEnrollment(db: any, s: any) {
  const sessionId = String(s.id ?? "");
  if (!sessionId) return "ignored";
  const { data: had } = await db.from("course_enrollments").select("id").eq("stripe_session", sessionId).maybeSingle();
  if (had) return "already";
  const offer = await courseOffer(db);
  const email = norm(s.metadata?.email || s.customer_details?.email || s.customer_email);
  if (!email) return "no email";
  const name = String(s.metadata?.name || s.customer_details?.name || "").trim().slice(0, 120) || null;
  const cohort = String(s.metadata?.cohort || offer.cohort);
  const days = num(s.metadata?.access_days, offer.access_days, 1, 3650);
  const before = await seatsTaken(db, cohort);
  const pi = typeof s.payment_intent === "string" ? s.payment_intent : s.payment_intent?.id ?? null;
  const customer = typeof s.customer === "string" ? s.customer : s.customer?.id ?? null;
  // a second purchase by someone already enrolled extends from the later of now and their current end
  const current = await activeEnrollment(db, email);
  const from = current ? Math.max(Date.now(), Date.parse(current.access_until)) : Date.now();
  const row = {
    email, name, cohort, status: "paid", amount_cents: Number(s.amount_total ?? 0),
    stripe_session: sessionId, stripe_payment_intent: pi, stripe_customer: customer,
    access_until: new Date(from + days * 864e5).toISOString(),
  };
  const { error } = await db.from("course_enrollments").insert(row);
  if (error) { console.error("course enrollment", error); return "error"; }
  await upsertContact(db, { email, name: name ?? undefined, source: "skin-school" }).catch(() => null);

  const until = new Date(row.access_until).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "America/Los_Angeles" });
  await sendEmail(email, `You're enrolled in ${offer.name}`, page("You're enrolled", `
<p style="margin:0 0 12px;font-size:15px;line-height:1.55">${name ? `${esc(name.split(" ")[0])}, thank` : "Thank"} you for joining ${esc(offer.name)}. ${money(row.amount_cents)} was paid.</p>
${infoBox("How to get in", `Open Skin School and sign in with <b>${esc(email)}</b>. We email you a link: no password to remember. Every lesson opens on any device you sign in on, until ${esc(until)}.`)}
${button(schoolUrl("course/"), "Open Skin School")}
<p style="margin:16px 0 0;font-size:14px;line-height:1.55;color:#6B625A">Changed your mind? Reply within ${offer.refund_days} days of today for a full refund. Questions about getting in or your payment: just reply to this email.</p>`)).catch(() => false);

  const full = offer.seats > 0 && before >= offer.seats;
  await notifyOwner(db, {
    kind: "order", email: true, url: "dashboard.html",
    title: `Skin School enrollment: ${name || email}`,
    body: `${money(row.amount_cents)} paid. ${before + 1} of ${offer.seats} places in the ${cohort} group.` + (full ? " This one paid after the group was full: they are enrolled, so plan for one more." : ""),
  }).catch(() => {});
  return "enrolled";
}

/** A refund (Stripe's dashboard, the charge.refunded event): a full refund ends access and gives the place back. */
export async function syncCourseRefund(db: any, charge: any) {
  const pi = typeof charge.payment_intent === "string" ? charge.payment_intent : charge.payment_intent?.id;
  if (!pi) return null;
  const { data: e } = await db.from("course_enrollments").select("id, status, name, email").eq("stripe_payment_intent", pi).maybeSingle();
  if (!e) return null;
  const full = Number(charge.amount_refunded ?? 0) >= Number(charge.amount ?? 0) && Number(charge.amount ?? 0) > 0;
  if (!full || e.status === "refunded") return full ? "already refunded" : "part refunded: access kept";
  await db.from("course_enrollments").update({ status: "refunded", refunded_at: new Date().toISOString() }).eq("id", e.id);
  await notifyOwner(db, { kind: "order", url: "dashboard.html", title: `Skin School refunded: ${e.name || e.email}`, body: "Their access has ended and the place is free again." }).catch(() => {});
  return "course refunded";
}
