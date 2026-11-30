// Lumevina — Supabase Edge Function: reviews (client reviews on the website)
//
// Only Evelyn's clients can review: the email must have a completed visit or a
// paid order. Proof that it's theirs: their sign-in (My Lumevina), or the link
// in their after-visit email (?review=<booking token>). Every honest review, any
// rating, earns a one-time 10% off a visit or skincare order (contacts.
// review_reward_at; _shared/points.ts → reviewAvailable), and a review that
// earned it is marked rewarded so the website shows the note. Reviews go up
// straight away; Evelyn can reply, and hide one only for spam, abuse or private
// details (functions/studio → review_hide).
//
// POST { action: "submit", email, name, rating: 1-5, body, about?, token? } → { ok, rewarded } or { reason }
//   reasons: sign_in (no proof it's their email), not_client (no visit or order), invalid, slow_down
// The public list is the public_reviews view (server/schema.sql).
//
// Deploy:  supabase functions deploy reviews --no-verify-jwt

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { EMAIL, norm, upsertContact } from "../_shared/contacts.ts";
import { tooMany } from "../_shared/guard.ts";
import { notifyOwner } from "../_shared/notify.ts";

const clip = (v: unknown, n: number) => String(v ?? "").trim().slice(0, n);
const shortName = (n: string) => { const p = n.trim().split(/\s+/); return p[0] ? p[0] + (p[1] ? " " + p[1][0].toUpperCase() + "." : "") : "A client"; };

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const body = await req.json().catch(() => ({}));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  if (body.action !== "submit") return json({ reason: "action" }, 400);
  const email = norm(body.email);
  const name = clip(body.name, 80), text = clip(body.body, 1500), about = clip(body.about, 120);
  const rating = Math.round(Number(body.rating));
  if (!EMAIL.test(email) || !name || !(rating >= 1 && rating <= 5) || text.length < 20) return json({ reason: "invalid" }, 400);
  if (await tooMany(db, req, "review", 5, 60, email)) return json({ reason: "slow_down" }, 429);

  // proof it's their email: signed in as them, or their booking's link
  let proven = false;
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "");
  if (jwt && jwt !== Deno.env.get("SUPABASE_ANON_KEY")) {
    const { data } = await db.auth.getUser(jwt);
    proven = norm(data.user?.email) === email;
  }
  let fromBooking: string | null = null;
  if (!proven && /^[0-9a-f]{32}$/.test(String(body.token ?? ""))) {
    const { data: b } = await db.from("bookings").select("id, guest_email").eq("manage_token", body.token).maybeSingle();
    if (b && norm(b.guest_email) === email) { proven = true; fromBooking = b.id; }
  }
  if (!proven) return json({ reason: "sign_in" }, 403);

  // a client: a completed visit or a paid order
  const { count: visits } = await db.from("bookings").select("id", { count: "exact", head: true }).eq("guest_email", email).eq("status", "completed");
  const { count: orders } = visits ? { count: 1 } : await db.from("orders").select("id", { count: "exact", head: true }).eq("email", email).eq("status", "paid");
  if (!visits && !orders) return json({ reason: "not_client" }, 403);

  // the thank-you: once per client
  const { data: c } = await db.from("contacts").select("review_reward_at").eq("email", email).maybeSingle();
  const rewarded = !c?.review_reward_at;
  const { error } = await db.from("reviews").insert({
    email, display_name: shortName(name), rating, body: text, about: about || null, booking_id: fromBooking, rewarded,
  });
  if (error) { console.error("review", error); return json({ reason: "failed" }, 500); }
  await upsertContact(db, { email, name });
  if (rewarded) await db.from("contacts").update({ review_reward_at: new Date().toISOString() }).eq("email", email);
  await notifyOwner(db, { kind: "review", title: `New review: ${"★".repeat(rating)}${"☆".repeat(5 - rating)}`, body: `${shortName(name)}: ${text.slice(0, 140)}`, url: "dashboard.html#reviews-card" }).catch(() => {});
  return json({ ok: true, rewarded });
});
