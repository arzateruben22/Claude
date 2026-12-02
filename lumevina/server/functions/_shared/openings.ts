// Lumevina — Last-Minute Openings on the server (Evelyn's last-minute availability).
//
// The site_settings row "openings" (dashboard → Last-Minute Openings, js/flash.js, saved through functions/studio → openings_set):
//
//   { on, banner, offers: [{ id, dayKey, slot, services: [ids], audience: "all" | "new" | "returning",
//                            incentive: { type: "price" | "percent" | "dollar" | "addon" | "none", value, label } }] }
//
// An opening is one gap she wants to fill: a day, an exact time (any five minutes: 1:15 PM is fine, it doesn't have to sit
// on the half hour), a treatment, who it's for, and usually a flash price ("price": that treatment at a set price; any
// add-on stays at its regular price). It is for a NEW booking:
//   • a booking at the opening's exact day and time, for its treatment, by a client it's for, gets its incentive (priceVisit)
//     and may start at that exact time even when it's off the half-hour grid (functions/book → create allows no other
//     off-grid start); the booking keeps offer_id, and an opening with a booking on it is taken;
//   • an existing appointment can't be moved into one (onOpening), and a returning client who books an opening keeps
//     every appointment they already have, exactly as scheduled.
// Everyone sees an opening the moment she posts it: no membership gets a head start (Dec 1 2026).

// deno-lint-ignore-file no-explicit-any
import { CATALOG } from "./catalog.ts";
import { norm } from "./contacts.ts";

export type Offer = { id: string; dayKey: string; slot: number; services: string[]; audience: "all" | "new" | "returning";
  incentive: { type: "price" | "percent" | "dollar" | "addon" | "none"; value: number; label: string } };
export type Openings = { on: boolean; banner: boolean; offers: Offer[] };

const TYPES = ["price", "percent", "dollar", "addon", "none"];
export function cleanOpenings(v: any): Openings {
  const offers: Offer[] = (Array.isArray(v?.offers) ? v.offers : []).slice(0, 60).map((o: any) => {
    const t = TYPES.includes(o?.incentive?.type) ? o.incentive.type : "none";
    let value = Math.max(0, Number(o?.incentive?.value) || 0);
    if (t === "percent") value = Math.min(100, value);
    return {
      id: String(o?.id ?? "").replace(/[^\w-]/g, "").slice(0, 40),
      dayKey: /^\d{4}-\d{2}-\d{2}$/.test(String(o?.dayKey)) ? String(o.dayKey) : "",
      slot: Math.round(Number(o?.slot)),
      services: (Array.isArray(o?.services) ? o.services : []).map((x: unknown) => String(x).slice(0, 80)).slice(0, 30),
      audience: o?.audience === "new" || o?.audience === "returning" ? o.audience : "all",
      incentive: { type: t, value: Math.min(value, 5000), label: String(o?.incentive?.label ?? "").slice(0, 120) },
    } as Offer;
  }).filter((o: Offer) => o.id && o.dayKey && o.slot >= 0 && o.slot < 1440 && o.slot % 5 === 0);   // any five minutes: 1:15 PM is fine
  return { on: v?.on !== false, banner: !!v?.banner, offers };
}

export async function loadOpenings(db: any): Promise<Openings> {
  const { data } = await db.from("site_settings").select("value").eq("key", "openings").maybeSingle();
  return cleanOpenings(data?.value ?? {});
}

export const offerLabel = (o: Offer) => {
  const i = o.incentive, $ = (n: number) => "$" + (n % 1 ? n.toFixed(2) : n);
  return i.type === "price" ? `flash price ${$(i.value)}` : i.type === "percent" ? `${i.value}% off` : i.type === "dollar" ? `${$(i.value)} off`
    : i.type === "addon" ? (i.label || "complimentary add-on") : "";
};
/**
 * What the incentive takes off this many cents (the visit's total). A flash price is for the opening's own treatment, so it
 * is worked out against that treatment's price (baseCents): an add-on in the same visit stays at its regular price.
 */
export const offerCents = (o: Offer, cents: number, baseCents?: number) => {
  const i = o.incentive;
  const base = baseCents ?? cents;
  const off = i.type === "percent" ? cents * i.value / 100 : i.type === "dollar" ? i.value * 100
    : i.type === "price" ? base - Math.round(i.value * 100) : 0;
  return Math.max(0, Math.min(cents, Math.round(off)));
};

/** A returning client: a visit booked here (held, done or missed), or visits carried over from GlossGenius (contacts.visits). */
export async function isReturning(db: any, email: string): Promise<boolean> {
  const e = norm(email);
  const { count } = await db.from("bookings").select("id", { count: "exact", head: true })
    .eq("guest_email", e).in("status", ["held", "completed", "no_show"]);
  if (count) return true;
  const { data: c } = await db.from("contacts").select("visits").eq("email", e).maybeSingle();
  return Number(c?.visits ?? 0) > 0;
}

export type OfferCheck = { ok: true; offer: Offer }
  | { ok: false; reason: "offer_gone" | "offer_service" | "offer_for_new" | "offer_for_returning" | "offer_taken" };

/**
 * The opening this booking may use, or why it can't: on, this exact day and time, one of its treatments, a client it's for,
 * still free. A booking that picked an opening which can't be used is refused (priceVisit), never quietly charged the regular
 * price after the page showed the flash price.
 */
export async function checkOffer(db: any, id: string, date: string, start: number, services: string[], email: string): Promise<OfferCheck> {
  const s = await loadOpenings(db);
  const o = s.on ? s.offers.find((x) => x.id === id) : null;
  if (!o || o.dayKey !== date || o.slot !== start) return { ok: false, reason: "offer_gone" };
  if (o.services.length && !services.some((x) => o.services.includes(x))) return { ok: false, reason: "offer_service" };
  if (o.audience !== "all") {
    const returning = await isReturning(db, email);
    if (o.audience === "new" && returning) return { ok: false, reason: "offer_for_new" };
    if (o.audience === "returning" && !returning) return { ok: false, reason: "offer_for_returning" };
  }
  const { count: taken } = await db.from("bookings").select("id", { count: "exact", head: true })
    .eq("offer_id", o.id).in("status", ["pending", "held", "completed"]);
  return taken ? { ok: false, reason: "offer_taken" } : { ok: true, offer: o };
}

/** The opening this booking may use, or null. */
export async function usableOffer(db: any, id: string, date: string, start: number, services: string[], email: string): Promise<Offer | null> {
  if (!id) return null;
  const r = await checkOffer(db, id, date, start, services, email);
  return r.ok ? r.offer : null;
}

/** The minutes an opening would take on her day: its longest treatment, in half hours (a booking's own length), not counting the cleaning after. */
const spanOf = (o: Offer) => {
  let d = 30;
  for (const id of o.services) { const s = CATALOG[id]; if (s) d = Math.max(d, Math.ceil(s.dur_min / 30) * 30); }
  return d;
};

/**
 * Does this stretch of a day (a move of an existing appointment) sit on an opening that's still free? It can't land there:
 * the opening, with her 30 minutes of cleaning after it, is checked against this stretch and its cleaning, the way the
 * database's overlap check will see them once somebody books the opening.
 */
export async function onOpening(db: any, date: string, start: number, dur: number) {
  const s = await loadOpenings(db);
  if (!s.on) return false;
  for (const o of s.offers) {
    if (o.dayKey !== date || !(start < o.slot + spanOf(o) + 30 && o.slot < start + dur + 30)) continue;
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("offer_id", o.id).in("status", ["pending", "held", "completed"]);
    if (!count) return true;
  }
  return false;
}
