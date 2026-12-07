// Lumevina — the stretches of each day that are taken, with Evelyn's own time around them (Dec 7 2026)
//
// One answer for the website's calendar (functions/availability) and for the checks before a time is held
// (functions/book):
//   • website bookings, each widened by its own prep before and clean-up after (bookings.pre_min / post_min,
//     set per service in Studio → Services);
//   • her Google Calendar (GlossGenius appointments, personal blocks), widened by the usual 30 minutes after.
//     The website's own bookings are in that calendar too, at their exact times: those copies are skipped,
//     so a service with a shorter clean-up isn't given 30 minutes anyway.
// A new appointment fits when its own prep, the visit and its clean-up clear every stretch (clashes).

// deno-lint-ignore-file no-explicit-any
import { busyBetween, googleOn, type Busy } from "./google.ts";
import { BUFFER } from "./service-settings.ts";

export const LIVE_STATUSES = ["pending", "held", "completed"];

export async function takenBetween(db: any, from: string, to: string): Promise<{ busy: Busy; google: boolean }> {
  const busy: Busy = {};
  const add = (day: string, a: number, z: number) => (busy[day] ??= []).push([Math.max(0, a), Math.min(1440 + 240, z)]);
  const { data: rows } = await db.from("bookings").select("date, start_min, dur_min, pre_min, post_min")
    .gte("date", from).lte("date", to).in("status", LIVE_STATUSES);
  const ours = new Set<string>();
  for (const r of rows ?? []) {
    ours.add(`${r.date}|${r.start_min}|${r.start_min + r.dur_min}`);
    add(r.date, r.start_min - (r.pre_min ?? BUFFER.pre), r.start_min + r.dur_min + (r.post_min ?? BUFFER.post));
  }
  let google = googleOn();
  if (google) {
    try {
      const g = await busyBetween(from, to);
      for (const [day, list] of Object.entries(g)) {
        for (const [a, z] of list) if (!ours.has(`${day}|${a}|${z}`)) add(day, a, z + BUFFER.post);
      }
    } catch (err) {
      // Google unreachable: the database still guards the website's own bookings
      console.error("google", String(err));
      google = false;
    }
  }
  for (const day of Object.keys(busy)) busy[day].sort((a, b) => a[0] - b[0]);
  return { busy, google };
}

/** Would a visit (start, length) with this much prep before and clean-up after run into a taken stretch? */
export const clashes = (list: [number, number][], start: number, dur: number, pre: number, post: number) =>
  list.some(([a, z]) => start - pre < z && start + dur + post > a);
