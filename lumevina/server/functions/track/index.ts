// Lumevina — Supabase Edge Function: track
//
// The website's own visit counter (js/visits.js), read in Studio → Website visits (functions/studio → visits).
// One row per page load: which page, where the visitor came from (Instagram, Google, ...), phone or computer, which parts
// of the page came on screen and for how long. No names, emails, IP addresses or cookies are stored: `visitor` is a hash
// the browser makes from a random id it keeps and the day, so unique visitors can be counted per day and no further.
//
// POST (text/plain or JSON, so the browser can send it without a preflight and as the page closes)
//   { id, page, source, ref, device, visitor, ret, sections?, seconds? } → 204
// The same id sent again (as the page is left) updates that visit's sections and time.
//
// Deploy:  supabase functions deploy track --no-verify-jwt

import { createClient } from "npm:@supabase/supabase-js@2";
import { tooMany } from "../_shared/guard.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGES = new Set(["/", "/school.html", "/privacy.html", "/404.html"]);
const SOURCES = new Set(["instagram", "facebook", "google", "bing", "tiktok", "yelp", "glossgenius", "email", "text", "other", "direct"]);
const DEVICES = new Set(["phone", "tablet", "computer"]);
const SECTIONS = new Set(["shop", "services", "flash", "book", "membership", "rewards", "my", "results", "reviews", "gift", "contact", "about", "watch", "policies"]);
const BOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|embedly|pingdom|monitor/i;

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const done = (status = 204) => new Response(null, { status, headers: cors });
  if (req.method !== "POST") return done(405);
  if (BOT.test(req.headers.get("user-agent") ?? "")) return done();

  let b: Record<string, unknown> = {};
  try { b = JSON.parse(await req.text()); } catch { return done(400); }
  const id = String(b.id ?? "");
  const page = String(b.page ?? "");
  const source = String(b.source ?? "");
  const device = String(b.device ?? "");
  const visitor = String(b.visitor ?? "");
  if (!UUID.test(id) || !PAGES.has(page) || !SOURCES.has(source) || !DEVICES.has(device) || !/^[0-9a-f]{16,64}$/.test(visitor)) return done(400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (await tooMany(db, req, "track", 120, 10)) return done(429);

  const sections = Array.isArray(b.sections) ? [...new Set(b.sections.map(String).filter((s) => SECTIONS.has(s)))].slice(0, 20) : [];
  const seconds = Number.isFinite(Number(b.seconds)) ? Math.max(0, Math.min(7200, Math.round(Number(b.seconds)))) : null;
  const ref = String(b.ref ?? "").toLowerCase().replace(/[^a-z0-9.-]/g, "").slice(0, 100) || null;

  const { data: had } = await db.from("page_views").select("id, at").eq("id", id).maybeSingle();
  if (had) {
    // the same page load, as it's left: only its sections and time change, and only within a few hours of the visit
    if (Date.now() - new Date(had.at).getTime() > 6 * 36e5) return done();
    const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (sections.length) patch.sections = sections;
    if (seconds !== null) patch.seconds = seconds;
    const { error } = await db.from("page_views").update(patch).eq("id", id);
    if (error) console.error("track update", error);
    return done();
  }
  const { error } = await db.from("page_views").insert({
    id, page, source, ref_host: ref, device, visitor, is_return: b.ret === true, sections, seconds,
  });
  if (error) console.error("track insert", error);
  return done();
});
