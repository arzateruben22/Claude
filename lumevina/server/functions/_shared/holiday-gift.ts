// Lumevina — the holiday gift certificate bonus (Dec 18–24 2026), section 3 of the First-Ever Holiday Sale.
//
// Buy $200+ of gift certificates ONLINE in the window and the BUYER (not the recipient) gets one separate $25 promotional
// discount toward a future full-price facial: its own single-use code, redeemable only for a visit Jan 1–Mar 31 2027, never
// combined with another discount, reward, Glow Points, membership discount or promotional pricing. The certificate they
// bought keeps its full value and never expires. Dates and amounts come from _shared/holiday.ts.
//
// Stored with NO schema change: an ordinary gift_cards row (kind "value", source "sale", amount = balance = $25, buyer_email the
// purchaser, deliver_to_buyer) whose label starts "Holiday bonus" (gifts.ts isHolidayBonus) and whose stripe_payment_intent is
// the paying order's. The table has no expiry column, so the window (Jan 1–Mar 31) is printed on the label and enforced here, at
// the two places a code is spent: a website booking (functions/book) and Evelyn's "Use a gift certificate" (functions/gift-cards).
// deno-lint-ignore-file no-explicit-any

import { FACIALS } from "./catalog.ts";
import { HOLIDAY, giftBonusFor, giftBonusUsable, laDay } from "./holiday.ts";
import { issueGift, isHolidayBonus } from "./gifts.ts";
import { esc, money, page, sendEmail } from "./mail.ts";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const md = (day: string) => `${MON[Number(day.slice(5, 7)) - 1]} ${Number(day.slice(8))}`;
/** "Holiday bonus · $25 · use Jan 1–Mar 31 · single use": what the Studio's gift list shows. */
export const BONUS_LABEL = `Holiday bonus · ${money(HOLIDAY.gift.bonusCents)} · use ${md(HOLIDAY.gift.useFrom)}–${md(HOLIDAY.gift.useTo)} · single use`;
const site = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

/**
 * Called once an online order is paid (orders.ts fulfillOrder, which one webhook delivery claims). Issues the buyer's bonus
 * when the order's certificates total $200+ and the order was placed Dec 18–24 California time. Safe to run twice: a bonus
 * already issued for this payment is returned, never a second one. A studio sale (in person) never earns it, and neither does an
 * order that already had another promotion or reward in it (otherPromo: the skincare sale, a member's 10%, a welcome or birthday
 * reward, a promotion code): ONE promotion or reward per order (Evelyn's final spec).
 */
export async function issueHolidayBonus(db: any, o: { buyerEmail: string; paymentIntent: string | null; orderId: string; giftCents: number; placedAt?: number; studio?: boolean; otherPromo?: boolean }) {
  if (o.studio || o.otherPromo || !o.buyerEmail) return null;
  if (!giftBonusFor(o.giftCents, o.placedAt)) return null;
  const ref = o.paymentIntent ?? `order-${o.orderId}`;
  const { data: had } = await db.from("gift_cards").select("*").eq("stripe_payment_intent", ref);
  const already = (had ?? []).find(isHolidayBonus);
  if (already) return { card: already, fresh: false };
  const card = await issueGift(db, {
    amountCents: HOLIDAY.gift.bonusCents, buyerEmail: o.buyerEmail, deliverToBuyer: true, source: "sale", paymentIntent: ref, label: BONUS_LABEL,
  });
  return { card, fresh: true };
}

/** The purchaser's email: the code, how to use it, and every rule in plain words. */
export async function emailHolidayBonus(card: { code: string; amount_cents: number; buyer_email: string | null }, name: string) {
  if (!card.buyer_email) return false;
  const hi = name ? `Hi ${esc(name.split(" ")[0])},` : "Hi,";
  const body =
    `<p style="font-size:15px;line-height:1.5">${hi}</p>` +
    `<p style="font-size:15px;line-height:1.5">Thank you for choosing a Lumevina gift certificate. As a thank-you for your holiday purchase, here is a separate <strong>${money(card.amount_cents)} bonus for you</strong>, toward your next full-price facial. The certificate you bought is untouched: it keeps its full value and never expires.</p>` +
    `<div style="margin:18px 0 16px;padding:18px 20px;background:#F2E2D9;border:1px solid #E6CDBF;border-radius:16px">` +
    `<p style="margin:0 0 6px;font-size:13px;color:#403D39">Your holiday bonus</p>` +
    `<p style="margin:0;font-size:24px;font-weight:700;letter-spacing:.06em">${esc(card.code)}</p>` +
    `<p style="margin:4px 0 0;font-size:15px">${money(card.amount_cents)} off a full-price facial · use ${esc(md(HOLIDAY.gift.useFrom))}–${esc(md(HOLIDAY.gift.useTo))}, 2027</p>` +
    `</div>` +
    `<p style="font-size:15px;line-height:1.5;margin:0 0 6px"><strong>How to use it</strong></p>` +
    `<ol style="font-size:14px;line-height:1.6;color:#403D39;margin:0 0 14px;padding-left:20px">` +
    `<li>Book a full-price facial for a visit between ${esc(md(HOLIDAY.gift.useFrom))} and ${esc(md(HOLIDAY.gift.useTo))}, 2027${site() ? ` at <a href="${esc(site())}#book" style="color:#171717">${esc(site().replace(/^https?:\/\//, ""))}</a>` : ""}.</li>` +
    `<li>Enter this code in the gift certificate box when you book, or show it to Evelyn at your visit.</li></ol>` +
    `<p style="font-size:14px;line-height:1.5;color:#403D39;margin:0">One use only. Full-price facials only. It can't be combined with any other discount, reward, Glow Points, membership discount or promotional pricing, and it has no cash value. It's for you, so please don't forward it with the gift.</p>`;
  return sendEmail(card.buyer_email, "Your Lumevina holiday bonus", page("A thank-you from Lumevina", body));
}

/** A line for the buyer's order confirmation: the bonus was sent in its own email. */
export const bonusReceiptNote = (email: string) =>
  `Your ${money(HOLIDAY.gift.bonusCents)} holiday bonus (${md(HOLIDAY.gift.useFrom)}–${md(HOLIDAY.gift.useTo)}, 2027) was sent to ${email} in a separate email.`;

type PriceView = { total_cents: number; list_cents: number; reward: string | null; flash: boolean; offer: unknown; covered: string | null; extras_off_cents: number; referral: string | null; holiday?: unknown };

/**
 * Why a holiday bonus can't be used on this website booking, or null when it can. Plain reasons, decided on the server:
 *  bonus_used     already spent (or void)       bonus_dates    the visit isn't Jan 1–Mar 31 2027
 *  bonus_facial   not a facial                  bonus_combine  the booking already has another discount, reward, points or promo price
 */
export function bonusRefusal(card: any, c: { date: string; services: string[]; price: PriceView; points: number }): string | null {
  if (card.status !== "active" || card.balance_cents <= 0) return "bonus_used";
  if (!giftBonusUsable(c.date)) return "bonus_dates";
  if (!c.services.some((id) => FACIALS.includes(id))) return "bonus_facial";
  const p = c.price;
  if (p.reward || p.flash || p.offer || p.covered || p.extras_off_cents > 0 || p.referral || p.holiday || c.points > 0 || p.total_cents < p.list_cents) return "bonus_combine";
  return null;
}

/** Evelyn at a visit (functions/gift-cards redeem): today must be Jan 1–Mar 31 and she confirms a full-price facial with nothing else on it. */
export function studioBonusRefusal(card: any, o: { fullPriceFacial: boolean; at?: number }): string | null {
  if (card.status !== "active" || card.balance_cents <= 0) return "bonus_used";
  if (!giftBonusUsable(laDay(o.at))) return "bonus_dates";
  if (!o.fullPriceFacial) return "bonus_confirm";
  return null;
}

/** Single use: once any of it is spent, the rest is gone (a $50 deposit takes all $25; a smaller bill must not leave change behind). */
export async function closeHolidayBonus(db: any, code: string | null) {
  if (!code) return;
  const { data: c } = await db.from("gift_cards").select("*").eq("code", code).maybeSingle();
  if (!c || !isHolidayBonus(c) || (c.balance_cents <= 0 && c.status === "redeemed")) return;
  await db.from("gift_cards").update({ balance_cents: 0, status: "redeemed", last_used_at: new Date().toISOString() }).eq("code", code);
}
