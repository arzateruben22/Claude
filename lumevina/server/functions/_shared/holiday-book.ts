// Lumevina's First-Ever Holiday Sale: the FACIAL & ACNE SPECIALS on a booking (Dec 2026). The rules and dates live in
// ./holiday.ts; this is what a booking does with them: which of its services get the holiday price, the record that LOCKS that
// price into the booking row, the cancel-and-rebook check, and the words for emails and Studio.
//
// WHERE IT IS STORED (no migration, nothing new in the database): bookings.consent is a free-form jsonb column that already
// holds { signature, signedAt, policiesAck, policy } from the booking form; the holiday record goes in it as consent.holiday.
//   consent.holiday = { booked_on: "2026-12-19",
//                       special?: { lines: [{ id, regular_cents, promo_cents }], off_cents },    // the four services, $20 off each
//                       glow_gift?: true,                                                       // Glow Premium: a free skincare gift
//                       label: "Holiday special · $230 (was $250)" }
// total_cents on the row is already the promo total, so the website and the balance due use it; the Studio checkout re-reads
// promo_cents from here (holidayOff), so the price stays locked after the sale ends and whatever the menu says later.
// reward/offer_* columns are NOT used (reward has a check constraint that cannot take a new value without a migration).

// deno-lint-ignore-file no-explicit-any
import { CATALOG } from "./catalog.ts";
import { FACIAL_SPECIALS, GLOW_GIFT_SERVICES, HOLIDAY, facialVisitOk, facialsBookingOpen, specialPrice } from "./holiday.ts";

export type HolidayRecord = {
  booked_on: string;
  special?: { lines: { id: string; regular_cents: number; promo_cents: number }[]; off_cents: number };
  glow_gift?: boolean;
  label: string;
};

const usd = (c: number) => "$" + (c % 100 ? (c / 100).toFixed(2) : String(c / 100));

/** What a booking created now, for these services on this visit date, gets: the record to store, or null. */
export function holidayPlan(services: string[], date: string, today: string, at?: number): { record: HolidayRecord; off_cents: number } | null {
  const lines: { id: string; regular_cents: number; promo_cents: number }[] = [];
  for (const id of services) {
    const promo = specialPrice(id, date, at);
    const regular = CATALOG[id]?.price_cents ?? 0;
    if (promo != null && regular > promo) lines.push({ id, regular_cents: regular, promo_cents: promo });
  }
  const glow = services.some((id) => GLOW_GIFT_SERVICES.includes(id)) && facialsBookingOpen(at) && facialVisitOk(date);
  if (!lines.length && !glow) return null;
  const off = lines.reduce((a, l) => a + (l.regular_cents - l.promo_cents), 0);
  const label = [
    lines.length === 1 ? `Holiday special · ${usd(lines[0].promo_cents)} (was ${usd(lines[0].regular_cents)})` : lines.length ? `Holiday special · ${usd(off)} off` : "",
    glow ? "Holiday gift · free skincare gift with your Glow Premium Facial" : "",
  ].filter(Boolean).join(" + ");
  return { off_cents: off, record: { booked_on: today, ...(lines.length ? { special: { lines, off_cents: off } } : {}), ...(glow ? { glow_gift: true } : {}), label } };
}

/** The record on a booking, or null (older bookings, and every booking made outside the sale, have none). */
export const holidayOf = (b: any): HolidayRecord | null => {
  const h = b?.consent?.holiday;
  return h && typeof h === "object" && (h.special || h.glow_gift) ? h : null;
};

/** How much the locked holiday price takes off a visit's services today: the menu price now minus the locked promo price, per
 *  locked service still on the visit (never negative). A service she took off the visit at checkout takes its discount with it. */
export const holidayOff = (b: any, services?: string[]): number => {
  const sp = holidayOf(b)?.special;
  if (!sp) return 0;
  const on = services ?? b.services ?? [];
  return sp.lines.filter((l) => on.includes(l.id)).reduce((a, l) => a + Math.max(0, (CATALOG[l.id]?.price_cents ?? l.regular_cents) - l.promo_cents), 0);
};

/** "Cancel and rebook" for the promo: a client who cancelled an existing December or January appointment of theirs since the
 *  sale opened gets no promo price on a new booking (Evelyn: existing appointments are excluded). An appointment Evelyn
 *  cancelled, and a cancelled holiday booking, don't count. */
export async function cancelledToRebook(db: any, email: string): Promise<boolean> {
  const since = new Date(`${HOLIDAY.facials.bookFrom}T00:00:00-08:00`).toISOString();
  const { data } = await db.from("bookings").select("id, date, cancel_kind, cancelled_at, consent").eq("guest_email", email).eq("status", "cancelled")
    .in("cancel_kind", ["in_time", "late"]).gte("cancelled_at", since).gte("date", "2026-12-01").lte("date", HOLIDAY.facials.visitTo).limit(10);
  return (data ?? []).some((r: any) => !holidayOf(r));
}

/** One plain sentence for the confirmation email, Studio and her calendar note. */
export function holidayLine(b: any): string {
  const h = holidayOf(b);
  if (!h) return "";
  const due = Math.max(0, (b.total_cents ?? 0) - (b.deposit_cents ?? 0));
  const bits: string[] = [];
  if (h.special) bits.push(`${h.label.split(" + ")[0]}. Your price is locked in${b.total_cents ? `: ${usd(b.total_cents)} in all, ${usd(b.deposit_cents ?? 0)} deposit, ${usd(due)} due at your visit` : ""}.`);
  if (h.glow_gift) bits.push("A complimentary skincare gift goes with your Glow Premium Facial. I'll have it ready at your visit.");
  return bits.join(" ");
}

export { FACIAL_SPECIALS };
