// Lumevina — Supabase Edge Function: pay (Dec 9 2026)
//
// The page a client opens from Evelyn's pay link or "Scan to pay" code (pay.html). They see what they're paying
// for and pay on Stripe's page (cards, Apple Pay, Google Pay; the card is saved). Stripe sends them back to the same
// page, where they sign and add a tip, charged to the same card (_shared/tips.ts). Public, but every call carries
// the link's signature (_shared/paylink.ts), so nobody can open someone else's.
//
// POST { action: "get", v | o, k }       → { state: "due" | "paid" | "signed", who, lines, due_cents, tip_base_cents }
//                                           or { reason: "not_found" | "closed" }
// POST { action: "pay", v | o, k }       → { url }  Stripe's page for what's due
// POST { action: "tip", v | o, k, tip_cents, signature_png }  after paying → { ok, tip_cents } or { reason }
//   (reason "processing": Stripe hasn't told us it's paid yet; the page asks again in a moment)
//   v: a booking checked out by link (studio-book → checkout, method "link")
//   o: a studio sale paid by link (studio → sale, method "link")
//
// Deploy:  supabase functions deploy pay --no-verify-jwt
// Secrets: PREFS_SECRET (signs the links), SITE_URL, STRIPE_SECRET_KEY

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { loadServiceSettings } from "../_shared/service-settings.ts";
import { quoteVisit } from "../_shared/visits.ts";
import { payTokenOk, payUrl, saleSession, visitSession } from "../_shared/paylink.ts";
import { addOrderTip, addVisitTip } from "../_shared/tips.ts";
import { site } from "../_shared/bookings.ts";
import { stripe } from "../_shared/stripe.ts";

const first = (n: unknown) => String(n ?? "").trim().split(/\s+/)[0] || "";
/** Opening the page again replaces the earlier Stripe page, so nobody can pay twice. */
const expire = (sid: unknown) => sid ? stripe(`checkout/sessions/${sid}/expire`, {}).catch(() => null) : Promise.resolve(null);

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => ({}));
  const kind: "v" | "o" | "" = body.v ? "v" : body.o ? "o" : "";
  const id = String(kind === "v" ? body.v : body.o ?? "").slice(0, 80);
  const x = /^\d{9,11}$/.test(String(body.x ?? "")) ? Number(body.x) : 0;   // when the link stops taking payments (signed)
  if (!kind || !id || !(await payTokenOk(kind, id, body.k, x))) return json({ reason: "not_found" }, 404);
  const expired = x > 0 && Date.now() / 1000 > x;
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const back = site() || String(body.back ?? "").split(/[?#]/)[0].replace(/\/[^/]*$/, "");
  const after = await payUrl(kind, id, back);   // Stripe sends them back here to sign and tip

  // ── a visit ──
  if (kind === "v") {
    await loadServiceSettings(db).catch(() => null);
    const { data: b } = await db.from("bookings").select("*").eq("id", id).maybeSingle();
    if (!b) return json({ reason: "not_found" }, 404);
    if (body.action === "tip") {
      if (b.status !== "completed") return json({ reason: ["held", "no_show"].includes(b.status) ? "processing" : "closed" }, 409);
      const r = await addVisitTip(db, b, { tip_cents: body.tip_cents, signature_png: body.signature_png, method: "card" });
      return json(r, r.ok ? 200 : 409);
    }
    const state = b.status === "completed" ? (b.checkout?.signed_at ? "signed" : "paid") : "due";
    if (state === "due" && (!["held", "no_show"].includes(b.status) || !b.checkout?.pending)) return json({ reason: "closed" }, 409);
    if (state === "due" && expired) return json({ reason: "expired" }, 410);
    const pending = { ...(b.checkout?.pending ?? {}), tip_cents: 0 };
    const q = await quoteVisit(db, b, pending);
    // the tip is on the whole visit, not just what's left after the deposit and any gift certificate
    const pre = q.lines.reduce((s: number, l: any) => s + (l.cents < 0 && /deposit|gift certificate/i.test(l.label) ? -l.cents : 0), 0);
    const paidCents = b.balance_paid_cents ?? q.due_cents;
    if (body.action === "get") {
      return json({ state, who: first(b.guest_name), lines: q.lines.map((l: any) => ({ label: l.label, cents: l.cents })),
        due_cents: state === "due" ? q.due_cents : paidCents, tip_base_cents: (state === "due" ? q.due_cents : paidCents) + pre });
    }
    if (body.action !== "pay") return json({ error: "unknown action" }, 400);
    if (state !== "due") return json({ reason: "paid" }, 409);
    if (q.charge_cents <= 0) return json({ reason: "closed" }, 409);
    await expire(b.checkout?.session);
    const s = await visitSession(db, b, q, after);
    if (!s.ok || !s.data?.url) return json({ reason: "payment_unavailable" }, 502);
    await db.from("bookings").update({ checkout: { pending, session: s.data.id } }).eq("id", b.id).in("status", ["held", "no_show"]);
    return json({ url: s.data.url });
  }

  // ── a studio sale ──
  const { data: o } = await db.from("orders").select("*").eq("id", id).maybeSingle();
  if (!o || o.source !== "studio") return json({ reason: "not_found" }, 404);
  if (body.action === "tip") {
    if (o.status !== "paid") return json({ reason: o.status === "pending" ? "processing" : "closed" }, 409);
    const r = await addOrderTip(db, o, { tip_cents: body.tip_cents, signature_png: body.signature_png, method: "card" });
    return json(r, r.ok ? 200 : 409);
  }
  const signed = (o.status_history ?? []).some((h: any) => h?.status === "signed");
  const state = o.status === "paid" ? (signed ? "signed" : "paid") : o.status === "pending" ? "due" : "";
  if (!state) return json({ reason: "closed" }, 409);
  if (state === "due" && expired) return json({ reason: "expired" }, 410);
  const items = ((o.items ?? []) as any[]).filter((i) => i.id !== "tip");
  if (body.action === "get") {
    const lines = items.map((i) => ({ label: (i.qty > 1 ? i.qty + " × " : "") + i.name, cents: i.price_cents * (i.qty || 1) }));
    if (o.tax_cents) lines.push({ label: "Sales tax", cents: o.tax_cents });
    return json({ state, who: first(o.name), lines, due_cents: o.total_cents, tip_base_cents: o.total_cents - (o.tax_cents || 0) });
  }
  if (body.action !== "pay") return json({ error: "unknown action" }, 400);
  if (state !== "due") return json({ reason: "paid" }, 409);
  await expire(o.stripe_session);
  const s = await saleSession(o, back, after);
  if (!s.ok || !s.data?.url) return json({ reason: "payment_unavailable" }, 502);
  await db.from("orders").update({ stripe_session: s.data.id }).eq("id", o.id);
  return json({ url: s.data.url });
});
