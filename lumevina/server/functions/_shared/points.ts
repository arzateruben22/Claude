// Lumevina — Glow Points and rewards on the server (the rewards_ledger, keyed by email).
// The same rules as js/rewards.js (Evelyn's update, Nov 30 2026):
//   1 point per $1 on full-price treatments and skincare, online or at the studio
//   (nothing on a visit or order that used a reward or promo; nothing on gift
//   certificates). 100 points take $5 off; points cover up to half of a deposit.
//   Points earned before the change keep their old value (100 = $10): each
//   contact's balance that day is kept in contacts.legacy_points and spent first.
//   Welcome: $10 off the first $75+ booking or skincare order on the website, once,
//   with a profile (signed in). Referrals: a friend who signs up through a link gets
//   $15 off their first full-price facial booked online; the client who shared it
//   gets $15 in points (300) after that visit. Birthday: one treat in the birthday
//   month — the Custom Facial + Dermaplaning at the Custom Facial's price, or $10
//   off an online skincare order over $40. One reward or promo per transaction.

// deno-lint-ignore-file no-explicit-any
import { getContact, norm, upsertContact } from "./contacts.ts";

export const BLOCK_POINTS = 100, BLOCK_CENTS = 500, LEGACY_BLOCK_CENTS = 1000;
export const POINTS_V2_FROM = "2026-11-30T00:00:00Z";   // spending after this comes out of legacy points first
export const REFERRAL_BONUS = 300, REFERRAL_OFF_CENTS = 1500;
export const WELCOME_CENTS = 1000, WELCOME_MIN_CENTS = 7500;
export const BIRTHDAY_SHOP_CENTS = 1000, BIRTHDAY_SHOP_MIN_CENTS = 4000;
export const BIRTHDAY_FACIAL = "custom-facial-dermaplaning", BIRTHDAY_BASE = "lumevina-custom-facial";

export async function balance(db: any, email: string) {
  const { data } = await db.from("reward_balances").select("points").eq("email", norm(email)).maybeSingle();
  return Number(data?.points ?? 0);
}

/** Legacy points still unspent: the balance on the day of the change, less what's been spent since. */
export async function legacyLeft(db: any, email: string) {
  const c = await getContact(db, email);
  const start = Number(c?.legacy_points ?? 0);
  if (!start) return 0;
  const { data } = await db.from("rewards_ledger").select("delta").eq("email", norm(email)).lt("delta", 0).gte("created_at", POINTS_V2_FROM);
  const spent = (data ?? []).reduce((s: number, r: any) => s - Number(r.delta), 0);
  return Math.max(0, Math.min(start - spent, await balance(db, email)));
}

/** What k blocks of 100 are worth: the legacy ones first at $10, then $5. */
export async function blocksCents(db: any, email: string, k: number) {
  const old = Math.min(k, Math.floor((await legacyLeft(db, email)) / BLOCK_POINTS));
  return old * LEGACY_BLOCK_CENTS + (k - old) * BLOCK_CENTS;
}

/** The most blocks that fit under a cap in cents (half a deposit, or what's due). */
export async function blocksUnder(db: any, email: string, wantPoints: number, capCents: number) {
  const max = Math.min(Math.floor(wantPoints / BLOCK_POINTS), Math.floor((await balance(db, email)) / BLOCK_POINTS));
  let k = 0;
  while (k < max && (await blocksCents(db, email, k + 1)) <= capCents) k++;
  return { points: k * BLOCK_POINTS, cents: await blocksCents(db, email, k) };
}

export async function addPoints(db: any, email: string, delta: number, label: string, ref: { booking_id?: string; order_id?: string } = {}) {
  if (!delta) return;
  const { error } = await db.from("rewards_ledger").insert({ email: norm(email), delta, label, booking_id: ref.booking_id ?? null, order_id: ref.order_id ?? null });
  if (error) console.error("points", error);
}

/** The welcome is still there to use (a profile is a signed-in client). */
export const welcomeAvailable = (c: any) => !c?.welcome_used_at;
/** The review thank-you (10% off once, for an honest website review: functions/reviews) is earned and not used yet. */
export const REVIEW_RATE = 0.10;
export const reviewAvailable = (c: any) => !!c?.review_reward_at && !c?.review_used_at;

/** Their birthday month, and this year's treat not used yet. */
export function birthdayAvailable(c: any, date?: string) {
  if (c?.birth_month == null) return false;
  const d = date ? new Date(date + "T12:00:00Z") : new Date();
  return d.getUTCMonth() === Number(c.birth_month) && Number(c.birthday_claimed_year ?? 0) !== d.getUTCFullYear();
}

/** Marks a reward as used (welcome once ever, the birthday treat once a year). */
export async function useReward(db: any, email: string, reward: string | null | undefined, date?: string) {
  if (reward === "welcome") await db.from("contacts").update({ welcome_used_at: new Date().toISOString() }).eq("email", norm(email));
  if (reward === "review") await db.from("contacts").update({ review_used_at: new Date().toISOString() }).eq("email", norm(email));
  if (reward === "birthday") await db.from("contacts").update({ birthday_claimed_year: Number((date ?? new Date().toISOString()).slice(0, 4)) }).eq("email", norm(email));
}

/**
 * Points for a payment, written to the ledger: 1 per $1, only at full price
 * (fullPrice: false when a reward or promo was used). Returns what it earned.
 */
export async function earn(db: any, email: string, cents: number, o: { label: string; fullPrice?: boolean; booking_id?: string; order_id?: string }) {
  if (!(await getContact(db, email))) await upsertContact(db, { email });
  const full = o.fullPrice !== false;
  const points = full ? Math.max(0, Math.round(cents / 100)) : 0;
  await addPoints(db, email, points, o.label, { booking_id: o.booking_id, order_id: o.order_id });
  return { points, notes: full ? [] as string[] : ["no points when a reward or promo is used"], first: false, birthday: false, streak: false };
}
