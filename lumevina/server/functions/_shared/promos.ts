// Lumevina — the holiday promos (Dec 2026), decided by the date in Los Angeles.
// The same dates and amounts as LumevinaPromos in js/site-config.js: change both together.
//
//   Give $25, get $25   through Jan 31 2027: a friend's code takes $25 off a first full-price facial
//                       booked online (normally $15), and the client who shared it gets 500 Glow Points
//                       ($25, normally 300 = $15) after that visit. The booking's date decides both, so a
//                       January booking keeps its $25 at a February visit.
//   Holiday gift bonus  through Dec 31 2026: an online order with $200 or more in gift certificates also
//                       gets a $25 bonus certificate for the buyer, to use Jan 1 – Mar 31 2027. (The dates
//                       are on the certificate and in its email; gift_cards has no expiry column, so
//                       nothing enforces them: Evelyn honors them at the visit.)

export const HOLIDAY_REFERRAL_UNTIL = "2027-01-31";
export const REFERRAL_OFF_CENTS_BASE = 1500, REFERRAL_BONUS_BASE = 300;
export const REFERRAL_OFF_CENTS_HOLIDAY = 2500, REFERRAL_BONUS_HOLIDAY = 500;

export const GIFT_BONUS_UNTIL = "2026-12-31";
export const GIFT_BONUS_MIN_CENTS = 20000, GIFT_BONUS_CENTS = 2500;
export const GIFT_BONUS_LABEL = "Holiday bonus · use Jan 1 – Mar 31, 2027";

const LA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" });

/** The day in Los Angeles (YYYY-MM-DD) at a moment: now, a timestamp, an ISO string or a Date. */
export const laDay = (at?: number | string | Date | null) => {
  const ms = at == null || at === "" ? Date.now() : at instanceof Date ? at.getTime() : typeof at === "number" ? at : Date.parse(at);
  return LA.format(new Date(Number.isFinite(ms) ? ms : Date.now()));
};

export const referralHoliday = (at?: number | string | Date | null) => laDay(at) <= HOLIDAY_REFERRAL_UNTIL;
/** The friend's discount, in cents, for a booking made at `at`. */
export const referralOffCents = (at?: number | string | Date | null) => referralHoliday(at) ? REFERRAL_OFF_CENTS_HOLIDAY : REFERRAL_OFF_CENTS_BASE;
/** The points the client who shared the link gets, for a friend's booking made at `at`. */
export const referralBonusPoints = (at?: number | string | Date | null) => referralHoliday(at) ? REFERRAL_BONUS_HOLIDAY : REFERRAL_BONUS_BASE;

/** The bonus certificate (cents) an online order made at `at` earns with this much in gift certificates; 0 if none. */
export const giftBonusCents = (giftCents: number, at?: number | string | Date | null) =>
  laDay(at) <= GIFT_BONUS_UNTIL && giftCents >= GIFT_BONUS_MIN_CENTS ? GIFT_BONUS_CENTS : 0;
