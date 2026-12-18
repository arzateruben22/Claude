// Lumevina — appointments on the server (v3): pricing a visit, confirming it
// once the card is on file, cancelling and moving it under her policy, the
// waitlist, and the emails and texts that go with each step. Used by
// functions/book (clients), functions/studio-book (Evelyn), stripe-webhook
// and client-reminders.
//
// Her policy, as the website states it:
//   - Cancel or move at least 24 hours ahead with the link in the email: the
//     deposit carries to a new date in the same month.
//   - A booking can be moved online once (MAX_MOVES). Another change is done
//     with Evelyn.
//   - Cancelling or moving less than 24 hours ahead charges 50% of the service
//     price (the deposit kept counts toward it) to the card on file, automatically
//     (chargeFee; AUTO_LATE_FEE=off hands it back to her button in
//     Appointments, and she can refund one there: studio-book → waive_fee).
//   - Saturdays can't be moved online, and cancelling one counts as late.
//   - The website warns before a late cancel or move and shows the exact amount
//     (book → get returns late_fee_cents).
//   - Every booking holds a card on file (members: the one their
//     membership bills); nothing is charged to it unless she checks out the
//     visit with it, or a cancellation / rescheduling or no-show fee applies.

// deno-lint-ignore-file no-explicit-any
import { CATALOG, FACIALS } from "./catalog.ts";
import { addBooking, removeBooking } from "./google.ts";
import { esc, money, page, sendEmail } from "./mail.ts";
import { notifyOwner } from "./notify.ts";
import { sendSMS } from "./sms.ts";
import { getContact, norm, upsertContact } from "./contacts.ts";
import { closeHolidayBonus } from "./holiday-gift.ts";
import { visitForms } from "./form-requests.ts";
import { isHolidayBonus } from "./gifts.ts";
import { addPoints, BIRTHDAY_BASE, BIRTHDAY_FACIAL, birthdayAvailable, earn, REFERRAL_OFF_CENTS, useReward, WELCOME_CENTS, WELCOME_MIN_CENTS, welcomeAvailable } from "./points.ts";
import { BANK_CAP, covers, excluded, extrasFor, isLive, memberFor, PLANS } from "./membership.ts";
import { chargeOnFile, stripe } from "./stripe.ts";
import { buffersFor, depositCents, loadServiceSettings } from "./service-settings.ts";
import { checkOffer, offerCents, offerLabel } from "./openings.ts";
// Holiday sale (Dec 2026): the facial specials on a booking. Rules in ./holiday.ts, storage and wording in ./holiday-book.ts.
import { cancelledToRebook, holidayLine, holidayOff, holidayPlan, holidayOf, type HolidayRecord } from "./holiday-book.ts";
import { laDay } from "./holiday.ts";

export const TZ = "America/Los_Angeles";
/** Her policy: a late cancellation or move is 50% of the service price; a no-show is 100% (Dec 3, 2026). */
export const LATE_RATE = 0.5;
export const NO_SHOW_RATE = 1;
/** The service price of a booking (the menu's price for each service on it). */
export const serviceCents = (b: { services: string[]; consent?: any }) => (b.services ?? []).reduce((a, id) => a + (CATALOG[id]?.price_cents ?? 0), 0) - holidayOff(b);   // a holiday special keeps its locked price (late and no-show fees follow what they pay)
/** What's charged to the card for a late change or a no-show: 50% of the service, less a deposit already kept. */
export const lateFeeCents = (b: { services: string[]; paid_cents?: number | null; consent?: any }) =>
  Math.max(0, Math.round(serviceCents(b) * LATE_RATE) - (b.paid_cents ?? 0));
/** A no-show: 100% of the service, less a deposit already kept. */
export const noShowFeeCents = (b: { services: string[]; paid_cents?: number | null; consent?: any }) =>
  Math.max(0, Math.round(serviceCents(b) * NO_SHOW_RATE) - (b.paid_cents ?? 0));
export const CANCEL_HOURS = 24;
/** Her policy: a client can move a booking online once. */
export const MAX_MOVES = 1;

export const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
export const manageUrl = (b: { manage_token: string }) => `${site()}/?manage=${b.manage_token}`;
export const names = (ids: string[]) => ids.map((id) => CATALOG[id]?.name ?? id).join(" + ");

// ── time, in the studio's own zone ──
const parts = new Intl.DateTimeFormat("en-US", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const zoneMinutes = (d: Date) => {
  const p = Object.fromEntries(parts.formatToParts(d).map((x) => [x.type, x.value]));
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) / 6e4;
};
/** The moment a local date and minutes-after-midnight happen. */
export function laInstant(date: string, min: number): Date {
  const [y, m, d] = date.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, min);
  const off = zoneMinutes(new Date(guess)) - guess / 6e4;            // minutes the zone is ahead of UTC (negative here)
  const t = new Date(guess - off * 6e4);
  const off2 = zoneMinutes(t) - t.getTime() / 6e4;                   // across a daylight-saving change
  return off2 === off ? t : new Date(guess - off2 * 6e4);
}
/** Online booking needs this much notice (Evelyn, Dec 2026). js/booking.js and js/flash.js hold the same line. */
export const BOOK_LEAD_HOURS = 12;
export const hoursUntil = (date: string, min: number) => (laInstant(date, min).getTime() - Date.now()) / 36e5;
export const isSaturday = (date: string) => { const [y, m, d] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 6; };
export const fmtTime = (min: number) => `${(Math.floor(min / 60) % 12) || 12}:${String(min % 60).padStart(2, "0")} ${min >= 720 ? "PM" : "AM"}`;
export const fmtWhen = (date: string, min: number) => {
  const [y, m, d] = date.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
  return `${day} at ${fmtTime(min)}`;
};
/** Why a booking can't be moved online right now (the first rule that stops it), or null when it can. */
export const moveBlock = (b: any, o: { acceptLate?: boolean } = {}): "status" | "saturday" | "late" | "limit" | null =>
  b.status !== "held" ? "status"
  : isSaturday(b.date) ? "saturday"
  : (b.reschedule_count ?? 0) >= MAX_MOVES ? "limit"
  : hoursUntil(b.date, b.start_min) < CANCEL_HOURS && !o.acceptLate ? "late"
  : null;
/** Inside the 24-hour window: a change now is late and charges lateFeeCents. */
export const isLate = (b: any) => hoursUntil(b.date, b.start_min) < CANCEL_HOURS;
/** How many online moves are left on a booking. */
export const movesLeft = (b: any) => Math.max(0, MAX_MOVES - (b.reschedule_count ?? 0));
const monthEnd = (date: string) => { const [y, m] = date.split("-").map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

// ── pricing ──
export type Priced = {
  ok: true; services: string[]; dur_min: number; pre_min: number; post_min: number; list_cents: number; total_cents: number; deposit_cents: number;
  flash: boolean; referral: string | null; member: any | null; covered: string | null; covered_cents: number; extras_off_cents: number;
  reward: "flash" | "referral" | "welcome" | "birthday" | "member" | null; reward_cents: number;
  offer: { id: string; label: string; cents: number } | null;
  holiday: HolidayRecord | null;   // the holiday sale's special on this booking (stored in consent.holiday); null when none
} | { ok: false; reason: string };

/**
 * What a visit costs, from the server's own menu. A member's facial (signed
 * in) is covered by their membership, with 15% off the rest of the visit and
 * no deposit. One reward or promo per visit: a flash opening's 10% off, or one
 * of a friend's code ($15 off a first full-price facial), the welcome ($10 off a
 * first $75+ booking) or the birthday treat (the Custom Facial + Dermaplaning at
 * the Custom Facial's price). Rewards need a profile (signed in). Glow Points on
 * the deposit are the other choice, so book/index.ts only takes them when this
 * returns no reward.
 */
export async function priceVisit(db: any, o: { services: string[]; date: string; start: number; email: string; signedIn: boolean; flash?: boolean; offer?: string; refCode?: string; useMember?: boolean; reward?: string; holiday?: "auto" | "claim"; at?: number }): Promise<Priced> {
  const services = o.services.filter((id, i) => o.services.indexOf(id) === i).slice(0, 6);
  if (!services.length) return { ok: false, reason: "services" };
  let list = 0, dur = 0, deposit = 0, procellDeposit = 0, procellCents = 0;
  const settings = await loadServiceSettings(db);   // her deposits from the dashboard (catalog.ts's when she hasn't set one)
  for (const id of services) {
    const s = CATALOG[id];
    if (!s || !s.offered) return { ok: false, reason: "services" };
    list += s.price_cents; dur += s.dur_min; deposit += depositCents(settings, id);
    if (excluded(id)) { procellDeposit += depositCents(settings, id); procellCents += s.price_cents; }   // ProCell and the medium-depth peels keep their deposit and price for members
  }
  // her real minutes, added up, then up to the next half hour: the database still only takes half-hour lengths
  // (bookings_dur_min_check). Drop the rounding once that check is loosened to dur_min > 0 (schema.sql).
  dur = Math.ceil(Math.max(15, Math.round(dur)) / 30) * 30;
  const buf = buffersFor(settings, services);   // her prep and clean-up time around it (not part of the visit, never shown)

  // a member's facial: only when they're signed in, so nobody spends someone else's
  const m = o.signedIn && o.useMember !== false ? await memberFor(db, o.email) : null;
  const coveredId = m && m.credits > 0 ? services.find((id) => covers(m, id)) ?? null : null;
  const covered = coveredId ? CATALOG[coveredId].price_cents : 0;
  let total = list - covered;

  // ── HOLIDAY SALE (Dec 2026, ./holiday.ts): a NEW online booking made Dec 18–31 for a visit Dec 18 2026–Jan 31 2027 ───────────
  // Only the website's own booking sends o.holiday ("auto": apply it when it qualifies; "claim": the page showed the holiday
  // price, so refuse with a reason instead of quietly charging the regular one). Studio-made bookings never send it.
  // It is the booking's ONE promo: it does not stack with a flash opening, a membership facial or its 15%, a friend's code, the
  // welcome reward, the birthday treat or Glow Points, and a client who picked one of those by hand gets that instead.
  let holiday: HolidayRecord | null = null, holidayOffCents = 0;
  if (o.holiday) {
    const plan = holidayPlan(services, o.date, laDay(o.at), o.at);
    const pickedOther = ["welcome", "referral", "birthday", "points"].includes(String(o.reward ?? "")) || !!o.offer;
    const why = !plan ? "holiday" : coveredId ? "holiday_member" : pickedOther ? "holiday_stack" : (await cancelledToRebook(db, norm(o.email))) ? "holiday_rebook" : "";
    if (plan && !why) { holiday = plan.record; holidayOffCents = plan.off_cents; total -= holidayOffCents; }
    else if (o.holiday === "claim") return { ok: false, reason: why || "holiday" };
    // the page offered the Glow Premium gift as this visit's one offer (reward "holiday_gift"): never quietly dropped
    if (o.reward === "holiday_gift" && !holiday?.glow_gift) return { ok: false, reason: why || "holiday" };
  }

  // one of the Last-Minute Openings (_shared/openings.ts): its own incentive, checked here, never trusted from the page
  let flash = false, offer: { id: string; label: string; cents: number } | null = null;
  if (o.offer && !holiday) {
    const chk = await checkOffer(db, String(o.offer), o.date, o.start, services, o.email);
    // an opening the page showed that can't be used now (just booked, taken down, or for the other kind of client) is refused,
    // never quietly booked at the regular price after the client saw the flash price
    if (!chk.ok) return { ok: false, reason: chk.reason };
    const op = chk.offer;
    flash = op.incentive.type !== "none";   // just the time (no incentive) leaves their other rewards free to use
    // a flash price is for the opening's own treatment: an add-on stays at its regular price, and a treatment a membership
    // already covers has nothing left to discount
    const baseId = op.services.length ? services.find((id) => op.services.includes(id)) : services[0];
    const baseCents = !baseId || baseId === coveredId ? 0 : CATALOG[baseId].price_cents;
    const cents = offerCents(op, total, baseCents);
    offer = { id: op.id, label: offerLabel(op), cents };
    total -= cents;
  }
  // a member's 15% off the rest of the visit counts as the visit's one discount: it applies
  // unless a flash time or another reward was picked instead (Evelyn, Nov 30: nothing combines)
  const want0 = String(o.reward ?? "");
  const extras = coveredId && !flash && !holiday && (want0 === "" || want0 === "member") ? Math.round(Math.max(0, total - procellCents) * extrasFor(m)) : 0;
  total -= extras;

  // one reward (a flash time already is the visit's promo)
  let referral: string | null = null, reward: "flash" | "referral" | "welcome" | "birthday" | "member" | null = flash ? "flash" : extras ? "member" : null, rewardCents = extras;
  const want = String(o.reward ?? "");
  if (!flash && !extras && !holiday && o.signedIn && want !== "points" && want !== "none") {
    const c = await getContact(db, o.email);
    const code = String(o.refCode ?? "").trim().toUpperCase();
    if ((want === "referral" || !want) && /^GLOW-[A-Z0-9]{4}$/.test(code) && services.some((id) => FACIALS.includes(id) && id !== coveredId)) {
      const { data: owner } = await db.from("contacts").select("email").eq("ref_code", code).maybeSingle();
      const { count } = await db.from("bookings").select("id", { count: "exact", head: true })
        .eq("guest_email", norm(o.email)).in("status", ["held", "completed", "no_show"]);
      if (owner && owner.email !== norm(o.email) && !count) { referral = code; reward = "referral"; rewardCents = Math.min(REFERRAL_OFF_CENTS, total); }
    }
    if (!reward && (want === "welcome" || !want) && welcomeAvailable(c) && total >= WELCOME_MIN_CENTS) { reward = "welcome"; rewardCents = Math.min(WELCOME_CENTS, total); }
    if (!reward && (want === "birthday" || !want) && birthdayAvailable(c, o.date) && services.includes(BIRTHDAY_FACIAL) && !m) {   // not for members: they have their own perks
      reward = "birthday"; rewardCents = Math.min(Math.max(0, CATALOG[BIRTHDAY_FACIAL].price_cents - CATALOG[BIRTHDAY_BASE].price_cents), total);
    }
    total -= rewardCents;
  }
  if (reward === "member") rewardCents = extras;   // already taken off above
  total = Math.max(0, total);
  const memberNow = isLive(m) && o.signedIn;
  return {
    ok: true, services, dur_min: dur, pre_min: buf.pre, post_min: buf.post, list_cents: list, total_cents: total,
    deposit_cents: memberNow ? Math.min(procellDeposit, total) : Math.min(deposit, total),
    flash, referral, member: m, covered: coveredId, covered_cents: covered, extras_off_cents: extras,
    reward, reward_cents: rewardCents, offer, holiday,
  };
}

// ── confirming ──
/**
 * The card is on file (or a member's facial needs none): the booking is
 * held. Uses the membership facial, spends any points and gift, earns points
 * on the deposit (and the first-booking 100), writes it into her calendar,
 * sends the confirmation and tells Evelyn. Safe to run twice.
 */
export async function confirmBooking(db: any, bookingId: string, pay: { customer?: string | null; payment_method?: string | null; card_label?: string | null; paid_cents?: number; payment_intent?: string | null } = {}, opts: { firstBooking?: boolean; quiet?: boolean } = {}) {
  const { data: claimed } = await db.from("bookings").update({
    status: "held",
    stripe_customer: pay.customer ?? null, payment_method: pay.payment_method ?? null, card_label: pay.card_label || null,
    paid_cents: pay.paid_cents ?? 0, stripe_payment_intent: pay.payment_intent ?? null,
  }).eq("id", bookingId).eq("status", "pending").select("*");
  const b = claimed?.[0];
  if (!b) return { ok: false as const, reason: "already" };
  const email = norm(b.guest_email);

  // keep the card for next time
  const c = await upsertContact(db, { email, name: b.guest_name, phone: b.phone, sms_ok: b.sms_ok });
  const patch: Record<string, unknown> = {};
  if (pay.customer && pay.payment_method) Object.assign(patch, { stripe_customer: pay.customer, payment_method: pay.payment_method, card_label: pay.card_label || null });
  if (b.referral_code && c && !c.referred_by) patch.referred_by = b.referral_code;
  // a deposit carried over from a cancelled booking is used up
  if (b.credit_applied_cents > 0 && c) {
    const left = Math.max(0, (c.deposit_credit_cents ?? 0) - b.credit_applied_cents);
    Object.assign(patch, { deposit_credit_cents: left, deposit_credit_until: left ? c.deposit_credit_until : null });
  }
  if (Object.keys(patch).length) await db.from("contacts").update(patch).eq("email", email);

  // the membership facial
  if (b.membership_id) {
    const { data: m } = await db.from("memberships").select("*").eq("id", b.membership_id).maybeSingle();
    if (m && m.credits > 0) {
      await db.from("memberships").update({ credits: m.credits - 1 }).eq("id", m.id);
      await db.from("membership_ledger").insert({ membership_id: m.id, kind: "used", booking_id: b.id });
      if (m.on_hold && m.credits - 1 < BANK_CAP) await resumeBilling(db, m);
    }
  }
  // a gift certificate applied when booking (the holiday $25 bonus is a promotion: the visit then earns no full-price points)
  let bonusUsed = false;
  if (b.gift_code && b.gift_applied_cents > 0) {
    const { data: gc } = await db.from("gift_cards").select("label").eq("code", b.gift_code).maybeSingle();
    bonusUsed = isHolidayBonus(gc);
    const { error } = await db.rpc("redeem_gift", { p_code: b.gift_code, p_bill_cents: b.gift_applied_cents, p_where: "online", p_note: `Booking ${b.id}`, p_booking: b.id });
    if (error) console.error("gift", error);
    else await closeHolidayBonus(db, b.gift_code);   // the holiday $25 bonus is single use, whatever part of it the booking took
  }
  // points: what they spent, then what the deposit earns
  if (b.points_redeemed > 0) await addPoints(db, email, -b.points_redeemed, "Used on a deposit", { booking_id: b.id });
  // a reward used on this visit is spent, and the visit earns no points (one reward or promo, full price only)
  await useReward(db, email, b.reward, b.date);
  const got = await earn(db, email, b.paid_cents ?? 0, {
    label: `Booking · ${names(b.services)}`, fullPrice: !b.reward && !b.flash && !(b.points_redeemed > 0) && !holidayOf(b)?.special && !bonusUsed, booking_id: b.id,
  });
  await db.from("bookings").update({ points_earned: got.points, prev_last_visit: c?.last_visit ?? null, first_bonus: false }).eq("id", b.id);
  await db.from("waitlist").update({ status: "booked" }).eq("email", email).eq("date", b.date).in("status", ["waiting", "offered"]);

  // her calendar (GlossGenius reads it), never blocking the rest
  try {
    const eventId = await addBooking({ id: b.id, date: b.date, start_min: b.start_min, dur_min: b.dur_min,
      title: `${names(b.services)} · ${b.guest_name || email}`, note: [b.phone, b.note, holidayOf(b) ? `HOLIDAY: ${holidayOf(b)!.label}` : ""].filter(Boolean).join("\n") });
    if (eventId) await db.from("bookings").update({ google_event_id: eventId }).eq("id", b.id);
  } catch (e) { console.error("google", String(e)); }

  const full = { ...b, points_earned: got.points };
  await sendBookingMessage(db, full, "confirmed", { points: got });
  /* Dec 9 2026: by email too, so she hears about every booking even with phone alerts off */
  if (!opts.quiet) await notifyOwner(db, {
    kind: "booking", url: "dashboard.html#appointments", email: true,
    title: `New booking: ${b.guest_name || email}${holidayOf(b) ? " · HOLIDAY" : ""}`,
    body: `${names(b.services)}, ${fmtWhen(b.date, b.start_min)}.` + (holidayOf(b) ? `\n${holidayOf(b)!.label}${holidayOf(b)!.glow_gift ? ". 🎁 Remember the free skincare gift." : "."}` : "") + (b.membership_id ? " Membership facial." : b.paid_cents ? ` Deposit ${money(b.paid_cents)}.` : "") + (b.note ? `\n“${b.note}”` : "") +
      "\n" + [email, b.phone].filter(Boolean).join(" · "),
  }).catch((e) => console.error("notify", e));
  return { ok: true as const, booking: full, points: got };
}

/** Billing picks up again once a member with two facials waiting books one. */
export async function resumeBilling(db: any, m: any) {
  if (m.stripe_subscription_id) await stripe(`subscriptions/${m.stripe_subscription_id}`, { pause_collection: "" });
  await db.from("memberships").update({ on_hold: false }).eq("id", m.id);
}

// ── the card on file, and fees ──
/** The card on file for a booking: its own, the client's, or the one their membership bills. */
export async function cardFor(db: any, b: any) {
  if (b.stripe_customer && b.payment_method) return { customer: b.stripe_customer, pm: b.payment_method, label: b.card_label as string | null };
  const c = await getContact(db, b.guest_email);
  if (c?.stripe_customer && c.payment_method) return { customer: c.stripe_customer, pm: c.payment_method, label: c.card_label as string | null };
  const m = await memberFor(db, b.guest_email);
  if (m?.stripe_customer_id && m.payment_method) return { customer: m.stripe_customer_id, pm: m.payment_method, label: m.card_label as string | null };
  return null;
}

/** The cancellation / rescheduling fee is charged by itself when a client cancels late; AUTO_LATE_FEE=off hands it back to Evelyn's button. */
export const autoLateFee = () => (Deno.env.get("AUTO_LATE_FEE") ?? "on").trim().toLowerCase() !== "off";

/**
 * Charges a cancellation / rescheduling or no-show fee to the card on file, once per booking (the row says so, and
 * never again after Evelyn refunded it). `how` "auto" is the charge made when a client cancels late (its key
 * makes a repeat harmless); "manual" is her button, whose key changes each minute so she can try again after a decline.
 * Resolves { ok, cents, card } or { ok: false, reason }: already, no_card, or Stripe's decline code.
 */
export async function chargeFee(db: any, b: any, kind: "late_cancel" | "no_show", cents: number, how: "auto" | "manual" = "manual") {
  if (b.fee_cents || b.fee_waived_at) return { ok: false as const, reason: "already" };
  const card = await cardFor(db, b);
  if (!card) return { ok: false as const, reason: "no_card" };
  const r = await chargeOnFile({
    customer: card.customer, paymentMethod: card.pm, cents,
    description: kind === "no_show" ? "No-show fee" : "Cancellation / rescheduling fee", metadata: { kind: "fee", booking_id: b.id },
    key: how === "auto" ? `fee-${b.id}-auto` : `fee-${b.id}-m${Math.floor(Date.now() / 6e4)}`,
  });
  if (!r.ok) return { ok: false as const, reason: r.reason };
  const { error } = await db.from("bookings").update({ fee_cents: cents, fee_kind: kind, fee_charge: r.id }).eq("id", b.id);
  if (error) console.error("fee not recorded", b.id, r.id, error);   // charged, but the row didn't save: Stripe has it
  return { ok: true as const, cents, card: card.label ?? null, charge: r.id };
}

// ── cancelling ──
/**
 * Cancels a booking. In time (24 hours or more, not a Saturday): the deposit
 * carries to a new date that month, a membership facial comes back. Late:
 * the deposit is kept and 50% of the service (less that deposit) is charged to the card on file
 * straight away (see autoLateFee); a card that can't be charged doesn't undo
 * the cancellation, it tells Evelyn. Evelyn cancelling refunds the deposit and
 * never charges a fee. Frees the time, hands back the points it earned (the
 * database trigger), and offers the day to the waitlist.
 * A client can't cancel once the appointment time has passed ("past"): that
 * is a no-show, which Evelyn handles.
 */
export async function cancelBooking(db: any, b: any, by: "client" | "evelyn", o: { refund?: boolean } = {}) {
  if (!["pending", "held"].includes(b.status)) return { ok: false as const, reason: "status" };
  if (by === "client" && b.status === "held" && hoursUntil(b.date, b.start_min) < 0) return { ok: false as const, reason: "past" };
  const late = by === "client" && (hoursUntil(b.date, b.start_min) < CANCEL_HOURS || isSaturday(b.date));
  const kind = by === "evelyn" ? "evelyn" : late ? "late" : "in_time";
  const { data: done } = await db.from("bookings").update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancel_kind: b.status === "pending" ? null : kind })
    .eq("id", b.id).in("status", ["pending", "held"]).select("*");
  if (!done?.length) return { ok: false as const, reason: "status" };
  if (b.status === "pending") return { ok: true as const, kind: null };   // an unfinished checkout: nothing else happened yet

  const email = norm(b.guest_email);
  // the database hands back the points it earned; a reward it used comes back too (not after a late cancellation)
  if (kind !== "late" && b.reward === "welcome") await db.from("contacts").update({ welcome_used_at: null }).eq("email", email);
  if (kind !== "late" && b.reward === "birthday") await db.from("contacts").update({ birthday_claimed_year: null }).eq("email", email);
  // the membership facial comes back unless it's a late cancellation
  if (b.membership_id && kind !== "late") {
    const { data: m } = await db.from("memberships").select("*").eq("id", b.membership_id).maybeSingle();
    if (m) {
      await db.from("memberships").update({ credits: m.credits + 1 }).eq("id", m.id);
      await db.from("membership_ledger").insert({ membership_id: m.id, kind: "returned", booking_id: b.id });
    }
  }
  // the deposit: carried over (in time), refunded (Evelyn cancelled, if she chooses), or kept (late)
  let refunded = false;
  if (kind === "in_time" && b.paid_cents > 0) {
    const c = await getContact(db, email);
    await db.from("contacts").update({ deposit_credit_cents: (c?.deposit_credit_cents ?? 0) + b.paid_cents, deposit_credit_until: monthEnd(b.date) }).eq("email", email);
  }
  if (kind === "evelyn" && o.refund !== false && b.paid_cents > 0 && b.stripe_payment_intent) {
    refunded = (await stripe("refunds", { payment_intent: b.stripe_payment_intent, metadata: { booking_id: b.id } }, { idempotency: `refund-${b.id}` })).ok;
  }
  if (b.google_event_id) await removeBooking(b.google_event_id).catch((e) => console.error("google", String(e)));
  // the cancellation / rescheduling fee, to the card on file, now (her policy)
  let fee: Awaited<ReturnType<typeof chargeFee>> | null = null;
  if (kind === "late" && autoLateFee()) {
    fee = lateFeeCents(b) < 50 ? null   // the deposit kept already covers the 50%
      : await chargeFee(db, b, "late_cancel", lateFeeCents(b), "auto").catch((e) => { console.error("late cancellation charge", String(e)); return { ok: false as const, reason: "failed" }; });
  }
  await sendBookingMessage(db, b, "cancelled", { kind, refunded, fee });
  if (by === "client") {
    const feeNote = !late ? "" : fee?.ok ? ` The ${money(fee.cents)} late-cancellation charge (50% of the service) was charged to ${fee.card || "their card on file"} automatically.`
      : fee ? ` The ${money(lateFeeCents(b))} late-cancellation charge (50% of the service) couldn't be charged (${fee.reason === "no_card" ? "no card on file" : fee.reason === "already" ? "already charged" : fee.reason}): send a pay link from Appointments.`
      : lateFeeCents(b) < 50 ? " The deposit kept covers the 50%."
      : (b.payment_method ? ` You can charge the ${money(lateFeeCents(b))} (50% of the service) from Appointments.` : " No card on file for the charge.");
    await notifyOwner(db, { kind: "cancel", url: "dashboard.html#appointments", email: true,
      title: `${late ? "Late cancellation" : "Cancelled"}: ${b.guest_name || email}`,
      body: `${names(b.services)}, ${fmtWhen(b.date, b.start_min)}.` + feeNote }).catch(() => {});
  }
  await offerWaitlist(db, b.date, b);
  return { ok: true as const, kind, refunded, fee };
}

/** A time opened up: everyone waiting on that day hears about it (first to book gets it). */
export async function offerWaitlist(db: any, date: string, freed?: { start_min: number }) {
  if (hoursUntil(date, freed?.start_min ?? 720) < BOOK_LEAD_HOURS) return 0;
  const { data: list } = await db.from("waitlist").select("*").eq("date", date).eq("status", "waiting").limit(25);
  let sent = 0;
  for (const w of list ?? []) {
    const when = freed ? fmtWhen(date, freed.start_min) : fmtWhen(date, 720).replace(/ at .*/, "");
    const link = `${site()}/?book=${encodeURIComponent((w.services ?? [])[0] ?? "")}&day=${date}#book`;
    const ok = await sendEmail(w.email, "A time just opened at Lumevina Aesthetics Spa", page(`A time opened, ${esc(String(w.name).split(" ")[0])}`,
      `<p style="font-size:15px;line-height:1.55">Someone cancelled, and ${esc(when)} is open now. The first to book it gets it.</p>` +
      `<p style="margin:20px 0"><a href="${esc(link)}" style="background:#171717;color:#F6F4EF;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">See the time and book</a></p>`));
    if (w.sms_ok && w.phone) await sendSMS(w.phone, `Lumevina Aesthetics Spa: a time opened on ${when}. First to book gets it: ${link}`);
    if (ok) sent++;
    await db.from("waitlist").update({ status: "offered", offered_at: new Date().toISOString() }).eq("id", w.id);
  }
  return sent;
}

// ── the messages ──
const row = (k: string, v: string) => `<tr><td style="padding:6px 0;color:#6B625A;font-size:13px;width:38%">${esc(k)}</td><td style="padding:6px 0;font-size:15px">${v}</td></tr>`;
const button = (href: string, label: string) =>
  `<p style="margin:22px 0 8px"><a href="${esc(href)}" style="background:#171717;color:#F6F4EF;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600;display:inline-block">${esc(label)}</a></p>`;

const ACTIVES_TXT = "please pause your actives (retinol, acids and similar) at least 3 days before your visit, or longer if I've instructed you to.";

export async function sendBookingMessage(db: any, b: any, kind: "confirmed" | "reminder" | "form_reminder" | "cancelled" | "moved" | "updated" | "card", extra: any = {}) {
  const email = norm(b.guest_email);
  if (!email) return false;
  const first = String(b.guest_name ?? "").split(" ")[0];
  const when = fmtWhen(b.date, b.start_min);
  const svc = names(b.services);
  const address = Deno.env.get("STUDIO_ADDRESS") ?? "";
  const { data: form } = await db.from("intake_forms").select("email").eq("email", email).maybeSingle();
  const details = `<table style="width:100%;border-collapse:collapse;margin:8px 0 4px">` +
    row("When", esc(when)) + row("Treatment", esc(svc)) +
    (holidayOf(b) ? row("Holiday", esc(holidayLine(b))) : "") +   // the holiday sale (Dec 2026): the locked price and what is due at the visit
    row("Where", esc(address || "Lumevina Aesthetics Spa, Woodland Hills") + (address ? "" : "<br><span style=\"font-size:13px;color:#6B625A\">The address is in your booking text from me.</span>")) +
    (b.membership_id ? row("Paid", "Your membership facial") : b.paid_cents ? row("Deposit paid", esc(money(b.paid_cents)) + " (it goes toward your total)") : "") +
    (b.card_label ? row("Card on file", esc(b.card_label) + "<br><span style=\"font-size:13px;color:#6B625A\">Nothing is charged to it unless you choose to pay with it, or for a cancellation or reschedule less than 24 hours ahead (50% of the service price, charged automatically) or a no-show (100% of the service price).</span>") : "") +
    `</table>`;
  const manage = button(manageUrl(b), "Cancel or move it");
  const policy = `<p style="font-size:13px;line-height:1.5;color:#6B625A">Move or cancel up to 24 hours ahead and your deposit moves with you to a new date that month. You can move an appointment once. Cancelling or rescheduling less than 24 hours before your appointment charges 50% of the service price to your card on file (a deposit you paid counts toward it). A missed appointment is charged 100% of the service. Saturday appointments can't be moved online, and cancelling one counts as late. There's a 15-minute grace period if you're running late.</p>`;
  const arrive = `<p style="font-size:14px;line-height:1.5">Free street parking is available in front of the building or along either side of the building. Please avoid parking in the building's lot.</p>` +
    `<p style="font-size:14px;line-height:1.5">When you arrive, press Call on the intercom and check in at the front desk. Then make yourself comfortable in the downstairs lobby and enjoy complimentary coffee, tea, or water while you wait.</p>`;
  // every facial confirmation: pause actives at least 3 days ahead, or longer if Evelyn has said so (her words, Dec 2 2026)
  const actives = (b.services ?? []).some((id: string) => FACIALS.includes(id))
    ? `<p style="font-size:14px;line-height:1.5"><strong>Before your facial:</strong> please pause your actives (retinol, acids and similar) at least 3 days before your visit, or longer if I've instructed you to.</p>` : "";
  // peels and microchanneling have their own prep (index.html → FAQs → Treatment prep & aftercare)
  const ids: string[] = b.services ?? [];
  const isPeel = ids.some((id) => /peel/.test(id)), isPro = ids.some((id) => /^procell/.test(id));
  const prepLink = `<a href="${esc(site())}/#policies" style="color:#171717">full prep list</a>`;
  const prep = (isPro ? `<p style="font-size:14px;line-height:1.5"><strong>Before your microchanneling:</strong> pause retinoids, acids and scrubs 5–7 days before; no waxing, laser or tanning on your face for 7 days; Botox or fillers 2 weeks apart; skip alcohol for 24 hours before; and tell me about blood thinners or cold sores. It isn't done during pregnancy or breastfeeding. Here's the ${prepLink}.</p>` : "") +
    (isPeel ? `<p style="font-size:14px;line-height:1.5"><strong>Before your peel:</strong> pause retinoids, acids and scrubs 5–7 days before (Acne Program clients: Acne Med and mandelic 3 days before); no waxing, laser or tanning on your face for 7 days; and tell me if you get cold sores or are pregnant or breastfeeding. Expect flaking on days 3–5. Here's the ${prepLink}.</p>` : "");
  // the visit's own forms (a peel's consent...) when any are left to sign: the link to them, in place of the general
  // pre-visit form, which clients took for these (Dec 18 2026, form-requests.ts → visitForms)
  const vf = ["confirmed", "reminder", "form_reminder"].includes(kind) ? await visitForms(db, b).catch((e) => { console.error("visit forms", String(e)); return null; }) : null;
  const vfOne = vf?.titles.length === 1;
  const vfList = vf ? `<ul style="font-size:15px;line-height:1.5;padding-left:20px">${vf.titles.map((t) => `<li style="margin:4px 0">${esc(t)}</li>`).join("")}</ul>` : "";
  const vfBtns = vf ? vf.links.map((l, i) => button(l, vf.links.length > 1 ? `Sign forms (${i + 1} of ${vf.links.length})` : vfOne ? "Sign my form" : "Sign my forms")).join("") : "";
  const formLine = vf ? `<p style="font-size:15px;line-height:1.55"><strong>Before your visit:</strong> please sign ${vfOne ? "this form" : "these forms"} at least 24 hours ahead. It takes a few minutes on your phone.</p>${vfList}${vfBtns}`
    : form ? "" : `<p style="font-size:14px;line-height:1.5">Please fill in your pre-visit form before you come: <a href="${esc(site())}/?intake=1" style="color:#171717">open it here</a> (two minutes).</p>`;
  let subject = "", title = "", body = "", sms = "";
  if (kind === "confirmed") {
    const pts = extra.points?.points ? `<p style="font-size:14px;color:#6B625A">✦ ${extra.points.points} Glow Points earned. The rest of your visit earns more when you check out.</p>` : "";
    subject = `You're booked: ${svc}`;
    title = `You're booked${first ? ", " + first : ""}.`;
    body = details + pts + formLine + actives + prep + arrive + manage + policy;
    sms = `Lumevina Aesthetics Spa: you're booked for ${svc}, ${when}. Move it once or cancel up to 24h before: ${manageUrl(b)} Reply STOP to stop texts.`;
  } else if (kind === "reminder") {
    subject = `See you ${when.replace(/,.*? at /, " at ")}`;
    title = `See you soon${first ? ", " + first : ""}.`;
    body = details + formLine + `<p style="font-size:14px;line-height:1.5">Before a facial: pause retinol and acids (glycolic, lactic, salicylic, mandelic) for 3 to 5 days, a prescription retinoid about a week, and no waxing your face for 2 days. Keep your cleanser, moisturizer and SPF.</p>` + arrive + manage + policy;
    sms = `Lumevina Aesthetics Spa reminder: ${svc} ${when}. Need to change it? ${manageUrl(b)}`;
  } else if (kind === "form_reminder") {
    // about 24 hours before, to every client (client-reminders): finish the pre-visit form, or update it if anything has changed
    subject = vf ? (vfOne ? `Before your visit: please sign your ${vf.titles[0]}` : "Before your visit: please sign your forms") : "Before your visit: your pre-visit form";
    title = `See you soon${first ? ", " + first : ""}.`;
    body = details + (vf ? formLine : `<p style="font-size:15px;line-height:1.55">Please complete your pre-visit form, or update your answers if anything has changed.</p>` +
      button(`${site()}/?intake=1`, form ? "Update my pre-visit form" : "Complete my pre-visit form")) + actives + prep + manage + policy;
  } else if (kind === "cancelled") {
    subject = "Your Lumevina Aesthetics Spa appointment is cancelled";
    title = "Your appointment is cancelled.";
    const deposit = !b.paid_cents ? "" : extra.kind === "in_time" ? `Your ${money(b.paid_cents)} deposit carries over to a new date this month: it comes off automatically when you book with this email.`
      : extra.kind === "late" ? `It was less than 24 hours ahead (or a Saturday), so the ${money(b.paid_cents)} deposit is kept and counts toward the 50% late-cancellation charge, as the policy says.`
      : extra.refunded ? `I cancelled this one, so your ${money(b.paid_cents)} deposit is refunded to your card (it shows in a few days).` : "";
    const feeLine = extra.fee?.ok ? `${money(extra.fee.cents)} (50% of the service${b.paid_cents ? ", less your deposit" : ""}) was charged to ${esc(extra.fee.card || "your card on file")}, as the booking policy says for a change less than 24 hours ahead.`
      : extra.fee && extra.fee.reason !== "already" ? `The booking policy charges ${money(lateFeeCents(b))} (50% of the service) for this. We couldn't charge it to your card on file, so I'll be in touch.` : "";
    body = `<p style="font-size:15px;line-height:1.55">${esc(svc)}, ${esc(when)}.</p>` + (deposit ? `<p style="font-size:15px;line-height:1.55">${deposit}</p>` : "") +
      (feeLine ? `<p style="font-size:15px;line-height:1.55">${feeLine}</p>` : "") +
      (b.membership_id && extra.kind !== "late" ? `<p style="font-size:15px;line-height:1.55">Your membership facial is back on your account.</p>` : "") +
      button(`${site()}/#book`, "Book another time");
    sms = `Lumevina Aesthetics Spa: your ${when} appointment is cancelled.`;
  } else if (kind === "moved") {
    subject = `Moved: ${svc}, ${when}`;
    title = "Your appointment moved.";
    const moveFee = extra.fee?.ok ? `<p style="font-size:15px;line-height:1.55">It was moved less than 24 hours ahead, so ${money(extra.fee.cents)} (50% of the service${b.paid_cents ? ", less your deposit" : ""}) was charged to ${esc(extra.fee.card || "your card on file")}, as the booking policy says.</p>`
      : extra.fee && extra.fee.reason !== "already" ? `<p style="font-size:15px;line-height:1.55">It was moved less than 24 hours ahead. The booking policy charges ${money(lateFeeCents(b))} (50% of the service) for that; we couldn't charge your card on file, so I'll be in touch.</p>` : "";
    body = `<p style="font-size:15px;line-height:1.55">It's now ${esc(when)}.${extra.from ? ` (It was ${esc(extra.from)}.)` : ""}</p>` + moveFee +
      (movesLeft(b) === 0 ? `<p style="font-size:14px;line-height:1.5">That was your one online move. To change it again, reply to this email and I'll help.</p>` : "") + details + manage + policy;
    sms = `Lumevina Aesthetics Spa: your appointment moved to ${when}.`;
  } else if (kind === "updated") {
    // Evelyn changed the treatments (Studio → Edit); the time is the same
    subject = `Updated: ${svc}, ${when}`;
    title = "Your appointment was updated.";
    body = `<p style="font-size:15px;line-height:1.55">Same time, ${esc(when)}. Here's what's booked now:</p>` + details + manage + policy;
    sms = `Lumevina Aesthetics Spa: your ${when} appointment is updated: ${svc}.`;
  } else {
    subject = "One step to hold your Lumevina Aesthetics Spa appointment";
    title = `Almost done${first ? ", " + first : ""}.`;
    body = `<p style="font-size:15px;line-height:1.55">I booked ${esc(svc)} for you, ${esc(when)}. Every appointment holds a card on file; nothing is charged to it now.</p>` +
      button(extra.url, "Add my card") + details + policy;
  }
  const ok = await sendEmail(email, subject, page(title, body), Deno.env.get("OWNER_EMAIL") ?? undefined);
  if (sms && b.sms_ok && b.phone && kind !== "reminder") await sendSMS(b.phone, sms);
  return ok;
}

/** The plan's facial covered by a member's booking, and their retail rate, for checkout. */
export const planOf = (m: any) => (m ? PLANS[m.plan] ?? null : null);
