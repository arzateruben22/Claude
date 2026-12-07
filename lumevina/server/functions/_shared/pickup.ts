// Lumevina — local pickup at the building's front desk (Evelyn, Dec 7 2026). The same rules as js/pickup-slots.js.
//
// Pickup hours are the front desk's hours less 30 minutes at each end (reception sometimes opens late or closes
// early): Mon–Thu 8:30 AM–6:30 PM, Fri 8:30 AM–4:30 PM, Sat 9:30 AM–1:30 PM, no Sundays. Each day has two windows.
// A window can be chosen when it starts at least 24 hours after now (Evelyn needs a full day to get the bag ready).
// She's off Sunday and Monday, so a Monday window also needs the bag ready by Saturday's last pickup time (it has to
// be left at reception on Saturday); orders placed late Saturday through Monday get Tuesday or later.

// deno-lint-ignore-file no-explicit-any
import { button, esc } from "./mail.ts";
export type Window = { id: "am" | "pm"; label: string; start: number; end: number };   // minutes after midnight, LA time
export type Slot = { day: string; window: "am" | "pm"; label: string; start: number; end: number };

const W = (id: "am" | "pm", label: string, start: number, end: number): Window => ({ id, label, start, end });
// index = day of week (0 Sunday)
export const WINDOWS: Window[][] = [
  [],
  [W("am", "Morning", 510, 750), W("pm", "Afternoon", 750, 1110)],
  [W("am", "Morning", 510, 750), W("pm", "Afternoon", 750, 1110)],
  [W("am", "Morning", 510, 750), W("pm", "Afternoon", 750, 1110)],
  [W("am", "Morning", 510, 750), W("pm", "Afternoon", 750, 1110)],
  [W("am", "Morning", 510, 750), W("pm", "Afternoon", 750, 990)],
  [W("am", "Morning", 570, 690), W("pm", "Midday", 690, 810)],
];
export const LEAD_MS = 24 * 3600 * 1000;
const TZ = "America/Los_Angeles";

export const PICKUP_ADDRESS = ["21515 Vanowen St", "Canoga Park, CA 91303", "United States"];
export const PICKUP_TEXT = "818-312-2627";

/** LA wall-clock date + minutes → UTC milliseconds (handles daylight saving). */
export function laTime(day: string, minutes: number): number {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, Math.floor(minutes / 60), minutes % 60);
  const off = (t: number) => {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "shortOffset" }).formatToParts(new Date(t)).find((x) => x.type === "timeZoneName")?.value ?? "GMT-8";
    const mm = /GMT([+-])(\d+)(?::(\d+))?/.exec(p);
    return mm ? (mm[1] === "-" ? -1 : 1) * (Number(mm[2]) * 60 + Number(mm[3] ?? 0)) : -480;
  };
  let t = guess - off(guess) * 60000;
  t = guess - off(t) * 60000;
  return t;
}
/** today's date in LA as YYYY-MM-DD, n days on */
export function laDay(t: number, add = 0): string {
  const s = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(t));
  if (!add) return s;
  const [y, m, d] = s.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + add)).toISOString().slice(0, 10);
}
const dow = (day: string) => { const [y, m, d] = day.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

export function windowOf(day: string, id: string): Window | null {
  return WINDOWS[dow(day)]?.find((w) => w.id === id) ?? null;
}
/** Can a window be chosen now? */
export function open(day: string, id: string, now = Date.now()): boolean {
  const w = windowOf(day, id);
  if (!w) return false;
  const ready = now + LEAD_MS;
  if (laTime(day, w.start) < ready) return false;
  if (dow(day) === 1) {
    // Monday: the bag goes to reception on Saturday, so it must be ready by Saturday's last pickup time
    const sat = laDay(laTime(day, 720), -2);
    if (ready > laTime(sat, WINDOWS[6][WINDOWS[6].length - 1].end)) return false;
  }
  return true;
}
/** The choosable windows, soonest first, over the next `days` days. */
export function slots(now = Date.now(), days = 21): Slot[] {
  const out: Slot[] = [];
  for (let i = 0; i <= days; i++) {
    const day = laDay(now, i);
    for (const w of WINDOWS[dow(day)] ?? []) if (open(day, w.id, now)) out.push({ day, window: w.id, label: w.label, start: w.start, end: w.end });
  }
  return out;
}

const t12 = (m: number) => { const h = Math.floor(m / 60), mm = m % 60, ap = h >= 12 ? "PM" : "AM"; return `${h % 12 || 12}${mm ? ":" + String(mm).padStart(2, "0") : ""} ${ap}`; };
export const timeLabel = t12;
/** "Tuesday, December 9" */
export function dayLabel(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });
}
/** the latest pickup time that day ("6:30 PM") */
export function latest(day: string): string {
  const ws = WINDOWS[dow(day)] ?? [];
  return ws.length ? t12(ws[ws.length - 1].end) : "";
}
export function describe(day: string, id: string): { when: string; start: string; end: string; latest: string } | null {
  const w = windowOf(day, id);
  if (!w) return null;
  return { when: dayLabel(day), start: t12(w.start), end: t12(w.end), latest: latest(day) };
}

// ── the pickup details in emails, in Evelyn's words ──
const siteUrl = () => (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");
/** the link behind "Change pickup time" (js/pickup.js opens it on the home page) */
export const changeLink = (token: string) => `${siteUrl()}/?pickup=${encodeURIComponent(token)}`;
export function pickupBlock(o: { pickup_day?: string | null; pickup_window?: string | null; pickup_token?: string | null }): string {
  const d = o.pickup_day && o.pickup_window ? describe(o.pickup_day, o.pickup_window) : null;
  if (!d) return "";
  const p = (html: string, last = false) => `<p style="margin:0 0 ${last ? 0 : 12}px;font-size:15px;line-height:1.55">${html}</p>`;
  return `<div style="margin:20px 0 0;background:#F5F1EA;border-radius:14px;padding:18px">` +
    p(`Your Lumevina pickup is scheduled for <strong>${esc(d.when)}</strong> between <strong style="white-space:nowrap">${esc(d.start)}</strong> and <strong style="white-space:nowrap">${esc(d.end)}</strong>.`) +
    p(PICKUP_ADDRESS.map(esc).join("<br>")) +
    p("Park on Vanowen for the easiest entrance. Press <strong>Call</strong> on the intercom, and once you're inside, you'll see the front desk on your right. Give them your name and ask for your Lumevina order. Before you head out, please double-check that the bag has your name on it and all your products are inside.") +
    p(`Running late? You can still stop by until <strong style="white-space:nowrap">${esc(d.latest)}</strong> that day. If you need a different day or time, use the button below to see the next available window. If none of the times work for you, text <a href="sms:${PICKUP_TEXT.replace(/\D/g, "")}" style="color:#161412;white-space:nowrap">${esc(PICKUP_TEXT)}</a>.`, true) +
    (o.pickup_token && siteUrl() ? button(changeLink(o.pickup_token), "Change pickup time") : "") +
    `</div>`;
}
/** one line for Evelyn: "Tue, Dec 15 · Morning 8:30 AM–12:30 PM" */
export function shortLabel(day?: string | null, id?: string | null): string {
  if (!day || !id) return "";
  const w = windowOf(day, id);
  if (!w) return "";
  const [y, m, d] = day.split("-").map(Number);
  const dd = new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  return `${dd} · ${w.label} ${t12(w.start)}–${t12(w.end)}`;
}
