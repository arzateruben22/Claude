// Spot Me: Supabase Edge Function `spotme-reminders`. Run every hour by pg_cron (schema.sql, bottom).
//
// A reminder email to the host and every partner locked in to each session starting within REMIND_HOURS (default 3),
// once per person per session (the sent_messages ledger, as in Lumevina's client-reminders). A waiting request is not a
// plan, so it gets no reminder; sessions nobody is locked into are skipped: there's no one to meet. Members who turned
// email off (lifters.email_ok) are skipped. The ledger key holds the start time: a lock can end and the session then move,
// and the new time reminds everyone again (scan #35). Still hourly; the six-step 10-minute cron is LK8.
//
// Then (SPEC 3.6 step 5, LK5) it recounts Shows up for everyone committed to a session whose check-in window closed in the
// last 24 hours: before then every outcome is still pending, so this is where a kept session starts to count. And every
// badge holder not recounted in the last day is recounted (up to 200 a run), so an old badge expires without new activity.
//
// POST {} + x-cron-key: <CRON_KEY>  → { reminded, refreshed }
// Deploy:  supabase functions deploy spotme-reminders --no-verify-jwt
// Secrets: CRON_KEY (24+ characters), REMIND_HOURS (optional), RESEND_API_KEY, FROM_EMAIL, SITE_URL

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { cronGate } from "../_shared/cron.ts";
import { nowDate } from "../_shared/clock.ts";
import { page, para, sendEmail, site } from "../_shared/mail.ts";
import { lockedIds, refreshRely } from "../_shared/lockin.ts";
import { LOCK, shortName, whenLabel } from "../_shared/levels.js";

Deno.serve(async (req) => {
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const g = await cronGate(db, req);
  if (g) return new Response(JSON.stringify({ reason: g.reason }), { status: g.status });

  const hours = Math.min(48, Math.max(1, Number(Deno.env.get("REMIND_HOURS") ?? 3) || 3));
  const now = nowDate();
  const { data: soon } = await db.from("lift_sessions").select("*").eq("status", "open").is("hidden_at", null)
    .gt("starts_at", now.toISOString()).lte("starts_at", new Date(now.getTime() + hours * 36e5).toISOString());
  let reminded = 0;

  for (const s of soon ?? []) {
    const ids = await lockedIds(db, s.id);
    if (!ids.length || !s.host_id) continue;
    const { data: people } = await db.from("lifters").select("id, email, display_name, email_ok, banned_at").in("id", [s.host_id, ...ids]);
    const byId = new Map((people ?? []).map((p: any) => [p.id, p]));
    const host = byId.get(s.host_id);
    if (host?.banned_at) continue;   // a banned host's session is off the board: no reminders for it (scan #47)
    const when = whenLabel(String(s.date).slice(0, 10), s.start_min, now, s.tz);
    for (const id of [s.host_id, ...ids]) {
      const p = byId.get(id);
      if (!p || p.email_ok === false) continue;
      const { error: dup } = await db.from("sent_messages").insert({ kind: "lift_reminder", ref: `${s.id}:${id}:${Date.parse(s.starts_at)}` });   // the person and the start (a moved session reminds again, scan #35); no email is ever kept
      if (dup) continue;
      const others = [s.host_id, ...ids].filter((x) => x !== id).map((x) => shortName(byId.get(x)?.display_name)).join(", ");
      const hosting = id === s.host_id;
      const ok = await sendEmail(p.email, `Lifting ${when}: ${s.focus} at ${s.gym}`, page(`${when}: ${s.focus}`,
        para(`${s.gym}. ${hosting ? "You're hosting" : `Hosted by ${shortName(host?.display_name)}`}. Lifting with: ${others}.`) +
        (s.note ? para(`Note: ${s.note}`) : "") +
        para("Can't make it? Say so in your Sessions tab so the others know."),
        site() ? { href: `${site()}/#mine`, label: "Open my sessions" } : undefined));
      if (ok) reminded++;
    }
  }
  // step 5: Shows up for the sessions whose check-in closed in the last 24 hours (a called-off one never had anyone left)
  const closedTo = new Date(now.getTime() - LOCK.checkinAfterMin * 60000);
  const { data: closed } = await db.from("lift_sessions").select("id, host_id").eq("status", "open")
    .gt("starts_at", new Date(closedTo.getTime() - 24 * 36e5).toISOString()).lte("starts_at", closedTo.toISOString());
  const who = new Set<string>();
  for (const s of closed ?? []) {
    const ids = await lockedIds(db, s.id);
    if (!ids.length) continue;
    for (const id of [s.host_id, ...ids]) if (id) who.add(id);
  }
  let refreshed = 0;
  for (const id of who) if (await refreshRely(db, id)) refreshed++;
  // and the nightly part (SPEC 3.6): a badge holder with no new activity is recounted once a day, so commitments older
  // than RELY.days drop out and the badge goes when it should (LK5 review). 200 a run, the stalest picked up next hour
  const dayAgo = new Date(now.getTime() - 864e5).toISOString();
  const { data: stale, error: staleError } = await db.from("lifters").select("id").eq("shows_up", true).lt("rely->>at", dayAgo).limit(200);
  if (staleError) console.error("reminders stale badges", staleError);
  for (const l of stale ?? []) if (!who.has(l.id) && await refreshRely(db, l.id)) refreshed++;
  return new Response(JSON.stringify({ reminded, refreshed }), { headers: { "Content-Type": "application/json" } });
});
