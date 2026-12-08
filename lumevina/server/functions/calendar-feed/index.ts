// Lumevina — Supabase Edge Function: calendar-feed
//
// Serves the owner's appointments as a live iCalendar (.ics) feed the
// owner subscribes to once in Google or Apple Calendar — new bookings
// then appear automatically, no re-import. This is the reliable,
// low-maintenance path to "calendar sync" (vs. full two-way Google
// Calendar OAuth, which is a heavier future option).
//
// Deploy:  supabase functions deploy calendar-feed --no-verify-jwt
// Secrets: supabase secrets set CALENDAR_TOKEN=<long-random-string>
// Subscribe URL (keep private — it exposes the schedule):
//   webcal://<project>.functions.supabase.co/calendar-feed?t=<CALENDAR_TOKEN>
//
// The token in the query string is the only guard, so make it long (24
// characters at least, or the feed stays shut) and don't share the URL.
// Apple/Google refresh it periodically. Ten wrong tokens from one address in
// a quarter hour and that address is turned away for the rest of it.

import { createClient } from "npm:@supabase/supabase-js@2";
import { CATALOG } from "../_shared/catalog.ts";
import { loadServiceSettings } from "../_shared/service-settings.ts";
import { noteMiss, tooManyMisses } from "../_shared/guard.ts";

/** The same-length, constant-time comparison the studio key uses. A short or missing token keeps the feed shut. */
function tokenOk(got: string | null): boolean {
  const want = Deno.env.get("CALENDAR_TOKEN") ?? "";
  if (want.length < 24 || !got || got.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i);
  return diff === 0;
}
/** iCalendar text: a name with a comma, semicolon or line break can't add lines of its own to the feed. */
const ical = (t: string) => String(t ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

const pad = (n: number) => (n < 10 ? "0" : "") + n;

function stamp(date: string, mins: number): string {
  const d = new Date(`${date}T00:00:00`);
  d.setMinutes(mins);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T` +
    `${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const sb = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  if (await tooManyMisses(sb, req, "calendar", 10, 15)) return new Response("slow down", { status: 429 });
  if (!tokenOk(url.searchParams.get("t"))) {
    await noteMiss(sb, req, "calendar");
    return new Response("forbidden", { status: 403 });
  }

  // upcoming + recent held/completed bookings
  const since = new Date(); since.setDate(since.getDate() - 60);
  const { data: rows } = await sb.from("bookings")
    .select("id, date, start_min, dur_min, services, guest_name, client_id")
    .in("status", ["held", "completed"])
    .gte("date", since.toISOString().slice(0, 10));

  // the names she gave her services in Studio (Dec 8 2026: her phone's calendar kept the old ones after she renamed them)
  await loadServiceSettings(sb).catch(() => {});

  const lines: string[] = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Lumevina//Owner//EN",
    "X-WR-CALNAME:Lumevina Aesthetics Spa Appointments", "X-PUBLISHED-TTL:PT1H",
  ];
  for (const b of rows ?? []) {
    const svc = ical((b.services as string[]).map((id) => CATALOG[id]?.name ?? id).join(" + "));
    const who = b.guest_name ? `${ical(b.guest_name)} — ` : "";
    lines.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@lumevina`,
      `DTSTART:${stamp(b.date, b.start_min)}`,
      `DTEND:${stamp(b.date, b.start_min + b.dur_min)}`,
      `SUMMARY:${who}${svc}`,
      "LOCATION:Lumevina Aesthetics Spa",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");

  return new Response(lines.join("\r\n"), {
    headers: { "Content-Type": "text/calendar; charset=utf-8" },
  });
});
