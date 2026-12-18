// Lumevina's First-Ever Holiday Sale (Dec 18 2026). ONE place for its dates, amounts and rules on the server.
// js/holiday.js mirrors it for the website's display, and server/scripts/test-holiday.mjs keeps the two equal.
// Every date is California time (America/Los_Angeles): a promotion runs from 12:00 AM on its first day to 11:59 PM on its last.
// The server is the one that decides: nothing here is trusted from the page.
//
//  1. SKINCARE   Dec 18–21: 20% off all skincare; 25% off the WHOLE skincare order when it is $200+ (counted before discounts, tax and
//                shipping, skincare only). Automatic, shipping or pickup. Members get it instead of their usual 10%. Nothing combines.
//  2. FACIALS    Book Dec 18–31 for a visit Dec 18 2026–Jan 31 2027, new online bookings only. $20 off five services (below), the regular $50
//                deposit, the price locked into the booking. Glow Premium: a free skincare gift (flagged for her), no price change.
//  3. GIFT BONUS Buy $200+ of gift certificates online Dec 18–24: the BUYER gets a separate $25 promotional discount toward a
//                full-price facial, single use, redeemable Jan 1–Mar 31 2027, not combinable. The certificate itself keeps its value.
//  Referrals stay $15/$15; the $10 welcome, Glow Points, birthday, referral and membership discounts never stack with any of it.

export const HOLIDAY = {
  skincare: { from: "2026-12-18", to: "2026-12-21", pct: 20, bigPct: 25, bigAtCents: 20000 },
  facials: { bookFrom: "2026-12-18", bookTo: "2026-12-31", visitFrom: "2026-12-18", visitTo: "2027-01-31" },
  gift: { from: "2026-12-18", to: "2026-12-24", minCents: 20000, bonusCents: 2500, useFrom: "2027-01-01", useTo: "2027-03-31" },
} as const;

/** The five services with a holiday price (cents). Everything else (ProCell, packages, memberships, peels, waxing, add-ons,
 *  bi-weekly acne, other services) keeps its regular price. */
export const FACIAL_SPECIALS: Record<string, { regular: number; promo: number }> = {
  "new-client-consultation": { regular: 25000, promo: 23000 },        // First Visit Facial
  "new-client-consultation-acne": { regular: 25000, promo: 23000 },   // Acne Program Consultation + Treatment
  "lumevina-custom-facial": { regular: 20000, promo: 18000 },         // Lumevina Custom Facial
  "custom-facial-dermaplaning": { regular: 23000, promo: 21000 },     // Custom Facial + Dermaplaning ($20 off, like the rest)
  "monthly-acne-treatment": { regular: 20000, promo: 18000 },         // Monthly Acne Treatment
};
/** Glow Premium keeps its price: a full-price booking in the window gets a complimentary skincare gift, flagged for her. */
export const GLOW_GIFT_SERVICES = ["glow-premium-facial"];

const LA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });
/** The California date ("2026-12-18") of a moment. */
export const laDay = (at: number = Date.now()): string => LA.format(new Date(at));
const within = (day: string, from: string, to: string) => day >= from && day <= to;

export const skincareActive = (at?: number) => within(laDay(at), HOLIDAY.skincare.from, HOLIDAY.skincare.to);
/** 20, or 25 when the skincare order is $200+ before discounts, tax and shipping; 0 outside the sale. */
export const skincarePct = (skincareCents: number, at?: number): number =>
  !skincareActive(at) ? 0 : skincareCents >= HOLIDAY.skincare.bigAtCents ? HOLIDAY.skincare.bigPct : HOLIDAY.skincare.pct;
/** The sale price of one skincare line (cents), rounded to the cent. */
export const skincareSale = (cents: number, pct: number): number => Math.round(cents * (100 - pct) / 100);

export const facialsBookingOpen = (at?: number) => within(laDay(at), HOLIDAY.facials.bookFrom, HOLIDAY.facials.bookTo);
export const facialVisitOk = (date: string) => within(String(date), HOLIDAY.facials.visitFrom, HOLIDAY.facials.visitTo);
/** The holiday price of a service for a visit on `date`, booked now; null when it doesn't qualify. */
export const specialPrice = (serviceId: string, date: string, at?: number): number | null =>
  FACIAL_SPECIALS[serviceId] && facialsBookingOpen(at) && facialVisitOk(date) ? FACIAL_SPECIALS[serviceId].promo : null;

export const giftBonusActive = (at?: number) => within(laDay(at), HOLIDAY.gift.from, HOLIDAY.gift.to);
/** The $25 bonus a purchase earns (cents): when its gift certificates total $200+ and it is Dec 18–24. */
export const giftBonusFor = (giftCents: number, at?: number): number =>
  giftBonusActive(at) && giftCents >= HOLIDAY.gift.minCents ? HOLIDAY.gift.bonusCents : 0;
/** May the bonus be used for a visit on `date`? Jan 1–Mar 31 2027. */
export const giftBonusUsable = (date: string) => within(String(date), HOLIDAY.gift.useFrom, HOLIDAY.gift.useTo);

// ── Skincare sale: which shop products count (Stream A) ──
// "Skincare" is every shelf product except supplements, tools and accessories, and the online consult (a service). Gift certificates,
// the Glow Routine box, Skin School kits, shipping and tax are not shop products, so they never count. Evelyn can change this list.
export const NOT_SKINCARE_CATEGORIES = ["Supplements", "Tools & accessories", "Consults"];
export const isSkincare = (category: unknown, kind?: unknown): boolean => kind !== "consult" && !NOT_SKINCARE_CATEGORIES.includes(String(category ?? ""));
