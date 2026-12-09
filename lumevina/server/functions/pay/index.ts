// Lumevina — Supabase Edge Function: pay (Dec 9 2026)
//
// The page a client opens from Evelyn's pay link or "Scan to pay" code (pay.html): it shows what they're
// paying for, lets them pick a tip, then opens Stripe's page for the total. Public, but every call carries
// the link's signature (_shared/paylink.ts), so nobody can open someone else's.
//
// POST { action: "get", v | o, k }              → { who, lines: [{ label, cents }], due_cents, tip_base_cents, pay_later }
//                                                  or { reason: "not_found" | "paid" | "closed" }
// POST { action: "pay", v | o, k, tip_cents }   → { url }  Stripe's page for what's due plus the tip
//   v: a booking checked out by link (studio-book → checkout, method "link")
//   o: a studio sale paid by link (studio → sale, method "link")
// The webhook finishes either one when Stripe says it's paid (the tip is in the visit's checkout, or on the order).
//
// Deploy:  supabase functions deploy pay --no-verify-jwt
// Secrets: PREFS_SECRET (signs the links), SITE_URL, STRIPE_SECRET_KEY

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { loadServiceSettings } from "../_shared/service-settings.ts";
import { quoteVisit } from "../_shared/visits.ts";
import { payTokenOk, saleSession, visitSession } from "../_shared/paylink.ts";
import { cardFor, site } from "../_shared/bookings.ts";
import { payLaterOn } from "../_shared/paylater.ts";
import { stripe } from "../_shared/stripe.ts";

/** Opening the page again replaces the earlier Stripe page, so nobody can pay twice. */
const expire = (sid: unknown) => sid ? stripe(`checkout/sessions/${sid}/expire`, {}).catch(() => null) : Promise.resolve(null);

const MAX_TIP = 100000;   // $1,000
const first = (n: unknown) => String(n ?? "").trim().split(/\s+/)[0] || "";

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => ({}));
  const kind: "v" | "o" | "" = body.v ? "v" : body.o ? "o" : "";
  const id = String(kind === "v" ? body.v : body.o ?? "").slice(0, 80);
  if (!kind || !id || !(await payTokenOk(kind, id, body.k))) return json({ reason: "not_found" }, 404);
  const tip = Math.max(0, Math.min(MAX_TIP, Math.round(Number(body.tip_cents) || 0)));
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  // ── a visit ──
  if (kind === "v") {
    await loadServiceSettings(db).catch(() => null);
    const { data: b } = await db.from("bookings").select("*").eq("id", id).maybeSingle();
    if (!b) return json({ reason: "not_found" }, 404);
    if (b.status === "completed") return json({ reason: "paid" }, 409);
    if (!["held", "no_show"].includes(b.status) || !b.checkout?.pending) return json({ reason: "closed" }, 409);
    const pending = { ...b.checkout.pending, tip_cents: 0 };
    const q = await quoteVisit(db, b, pending);
    // the tip is on the whole visit, not just what's left after the deposit and any gift certificate
    const pre = q.lines.reduce((s: number, l: any) => s + (l.cents < 0 && /deposit|gift certificate/i.test(l.label) ? -l.cents : 0), 0);
    if (body.action === "get") {
      // pay over time only when a card is already on file (it can't save one: _shared/paylater.ts)
      const later = payLaterOn() && !!(await cardFor(db, b));
      return json({ who: first(b.guest_name), lines: q.lines.map((l: any) => ({ label: l.label, cents: l.cents })), due_cents: q.due_cents, tip_base_cents: q.due_cents + pre, pay_later: later });
    }
    if (body.action !== "pay") return json({ error: "unknown action" }, 400);
    const withTip = { ...pending, tip_cents: tip };
    const q2 = await quoteVisit(db, b, withTip);
    if (q2.charge_cents <= 0) return json({ reason: "closed" }, 409);
    await expire(b.checkout?.session);
    const s = await visitSession(db, b, q2);
    if (!s.ok || !s.data?.url) return json({ reason: "payment_unavailable" }, 502);
    await db.from("bookings").update({ checkout: { pending: withTip, session: s.data.id } }).eq("id", b.id).in("status", ["held", "no_show"]);
    return json({ url: s.data.url });
  }

  // ── a studio sale ──
  const { data: o } = await db.from("orders").select("*").eq("id", id).maybeSingle();
  if (!o || o.source !== "studio") return json({ reason: "not_found" }, 404);
  if (o.status === "paid") return json({ reason: "paid" }, 409);
  if (o.status !== "pending") return json({ reason: "closed" }, 409);
  const items = ((o.items ?? []) as any[]).filter((i) => i.id !== "tip");
  const oldTip = ((o.items ?? []) as any[]).filter((i) => i.id === "tip").reduce((s, i) => s + i.price_cents * (i.qty || 1), 0);
  const base = o.total_cents - oldTip;
  if (body.action === "get") {
    const lines = items.map((i) => ({ label: (i.qty > 1 ? i.qty + " × " : "") + i.name, cents: i.price_cents * (i.qty || 1) }));
    if (o.tax_cents) lines.push({ label: "Sales tax", cents: o.tax_cents });
    return json({ who: first(o.name), lines, due_cents: base, tip_base_cents: base - (o.tax_cents || 0), pay_later: payLaterOn() });
  }
  if (body.action !== "pay") return json({ error: "unknown action" }, 400);
  await expire(o.stripe_session);
  const next = { items: tip ? [...items, { id: "tip", name: "Tip", qty: 1, price_cents: tip, kind: "adjust" }] : items, total_cents: base + tip };
  const { data: upd } = await db.from("orders").update(next).eq("id", o.id).eq("status", "pending").select("*").maybeSingle();
  if (!upd) return json({ reason: "closed" }, 409);
  const s = await saleSession(upd, site() || String(body.back ?? "").split(/[?#]/)[0]);
  if (!s.ok || !s.data?.url) return json({ reason: "payment_unavailable" }, 502);
  await db.from("orders").update({ stripe_session: s.data.id }).eq("id", o.id);
  return json({ url: s.data.url });
});
