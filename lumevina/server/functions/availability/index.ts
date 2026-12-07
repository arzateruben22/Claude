// Lumevina — Supabase Edge Function: availability
//
// What the website's calendar asks before it shows a time: every stretch
// of each day that's already taken, from both calendars at once —
//   • bookings made on the website (the bookings table), and
//   • her Google Calendar, which carries every GlossGenius appointment and
//     anything personal she blocks (../_shared/google.ts).
// Times only, never names, so it's public like day_availability().
//
// Request:  GET ?from=YYYY-MM-DD&to=YYYY-MM-DD   (up to 45 days)
// Response: { busy: { "2026-10-21": [[720, 780], …] }, google: true|false }
//           minutes after midnight, studio time (Los Angeles). Since Dec 7 2026 each
//           stretch already includes the time Evelyn keeps around it (prep before,
//           clean-up after, per service in Studio → Services); the website adds the
//           new visit's own (js/booking.js), and the database enforces both.
//
// Deploy:  supabase functions deploy availability --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";
import { takenBetween } from "../_shared/taken.ts";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json", ...extra } });

  const url = new URL(req.url);
  const from = url.searchParams.get("from") ?? "", to = url.searchParams.get("to") ?? "";
  if (!DAY.test(from) || !DAY.test(to) || to < from || Date.parse(to) - Date.parse(from) > 45 * 864e5) {
    return json({ error: "from and to are dates, at most 45 days apart" }, 400);
  }

  // website bookings with their own prep and clean-up, her Google Calendar with the usual clean-up after (../_shared/taken.ts)
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { busy, google } = await takenBetween(db, from, to);
  return json({ busy, google }, 200, { "Cache-Control": "public, max-age=30" });
});
