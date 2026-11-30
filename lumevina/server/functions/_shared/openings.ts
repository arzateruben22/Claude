// Lumevina — This Week's Openings on the server (Evelyn's last-minute availability).
//
// The site_settings row "openings" (dashboard → Settings → This week's openings,
// js/flash.js, saved through functions/studio → openings_set):
//
//   { on, banner, offers: [{ id, dayKey, slot, services: [ids], audience: "all" | "new" | "returning",
//                            incentive: { type: "percent" | "dollar" | "price" | "addon" | "none", value, label } }] }
//
// A booking made at an opening's exact day and time, for one of its treatments, by a
// client it's for, gets its incentive (priceVisit); the booking keeps offer_id, and an
// opening with a booking on it is taken. An existing appointment can't be moved into one.

// deno-lint-ignore-file no-explicit-any
import { norm } from "./contacts.ts";
import { isLive, memberFor } from "./membership.ts";

export type Offer = { id: string; dayKey: string; slot: number; services: string[]; audience: "all" | "new" | "returning"; membersUntil: string | null;
  incentive: { type: "percent" | "dollar" | "price" | "addon" | "none"; value: number; label: string } };
export type Openings = { on: boolean; banner: boolean; offers: Offer[] };

const TYPES = ["percent", "dollar", "price", "addon", "none"];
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
      membersUntil: typeof o?.membersUntil === "string" && !isNaN(Date.parse(o.membersUntil)) ? o.membersUntil : null,
      incentive: { type: t, value: Math.min(value, 5000), label: String(o?.incentive?.label ?? "").slice(0, 120) },
    } as Offer;
  }).filter((o: Offer) => o.id && o.dayKey && o.slot >= 0 && o.slot < 1440 && o.slot % 30 === 0);
  return { on: v?.on !== false, banner: !!v?.banner, offers };
}

export async function loadOpenings(db: any): Promise<Openings> {
  const { data } = await db.from("site_settings").select("value").eq("key", "openings").maybeSingle();
  return cleanOpenings(data?.value ?? {});
}

export const offerLabel = (o: Offer) => {
  const i = o.incentive, $ = (n: number) => "$" + (n % 1 ? n.toFixed(2) : n);
  return i.type === "percent" ? `${i.value}% off` : i.type === "dollar" ? `${$(i.value)} off` : i.type === "price" ? `special price ${$(i.value)}`
    : i.type === "addon" ? (i.label || "complimentary add-on") : "";
};
/** What the incentive takes off this many cents. */
export const offerCents = (o: Offer, cents: number) => {
  const i = o.incentive;
  const off = i.type === "percent" ? cents * i.value / 100 : i.type === "dollar" ? i.value * 100 : i.type === "price" ? cents - i.value * 100 : 0;
  return Math.max(0, Math.min(cents, Math.round(off)));
};

/** The opening this booking may use, or null: on, the exact time, one of its treatments, the right client, still free. */
export async function usableOffer(db: any, id: string, date: string, start: number, services: string[], email: string): Promise<Offer | null> {
  if (!id) return null;
  const s = await loadOpenings(db);
  const o = s.on ? s.offers.find((x) => x.id === id) : null;
  if (!o || o.dayKey !== date || o.slot !== start) return null;
  if (o.services.length && !services.some((x) => o.services.includes(x))) return null;
  // members' 24-hour head start on a new opening (Glow and Glow Premium)
  if (o.membersUntil && Date.parse(o.membersUntil) > Date.now() && !isLive(await memberFor(db, email))) return null;
  if (o.audience !== "all") {
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true })
      .eq("guest_email", norm(email)).in("status", ["held", "completed", "no_show"]);
    const isNew = !count;
    if ((o.audience === "new") !== isNew) return null;
  }
  const { count: taken } = await db.from("bookings").select("id", { count: "exact", head: true })
    .eq("offer_id", o.id).in("status", ["pending", "held", "completed"]);
  return taken ? null : o;
}

/** Does this stretch of a day sit on an opening that's still free (a reschedule can't land there)? */
export async function onOpening(db: any, date: string, start: number, dur: number) {
  const s = await loadOpenings(db);
  if (!s.on) return false;
  for (const o of s.offers) {
    if (o.dayKey !== date || !(start < o.slot + 30 && o.slot < start + dur)) continue;
    const { count } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("offer_id", o.id).in("status", ["pending", "held", "completed"]);
    if (!count) return true;
  }
  return false;
}
