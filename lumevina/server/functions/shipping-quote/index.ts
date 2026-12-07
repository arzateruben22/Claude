// Lumevina — Supabase Edge Function: shipping-quote
//
// The shop's cart asks this for the shipping price as soon as the client types their ZIP, so the total they see before Stripe's
// page is the total they pay. create-checkout works the price out again on its own (it never trusts the page).
//
// POST { items: [{ id, qty }], zip }
//   → { options: [{ label, cents, days }], live: true }   live carrier rates (_shared/shipping.ts), cheapest first
//   → { options: [{ label: "Shipping", cents: 600 }], live: false }   when live rates aren't set up or didn't answer
//
// Members' free shipping and free pickup are decided by the cart and by create-checkout, not here.
//
// Deploy:  supabase functions deploy shipping-quote --no-verify-jwt
// Secrets: SHIPPO_API_KEY, SHIP_FROM_ZIP (see _shared/shipping.ts)

// deno-lint-ignore-file no-explicit-any
import { createClient } from "npm:@supabase/supabase-js@2";
import { tooMany } from "../_shared/guard.ts";
import { cleanZip, FLAT_CENTS, liveRates, lastWhy } from "../_shared/shipping.ts";

Deno.serve(async (req) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type" };
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  const json = (b: unknown, status = 200) =>
    new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const body = await req.json().catch(() => ({}));
  const zip = cleanZip(body.zip);
  if (!zip) return json({ reason: "zip" }, 400);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  if (await tooMany(db, req, "ship-quote", 30, 15)) return json({ reason: "slow_down" }, 429);

  const want = new Map<string, number>();
  for (const it of Array.isArray(body.items) ? body.items.slice(0, 50) : []) {
    const id = String(it?.id ?? "").slice(0, 80), qty = Math.round(Number(it?.qty));
    if (id && qty > 0 && qty <= 20) want.set(id, (want.get(id) ?? 0) + qty);
  }
  if (!want.size) return json({ reason: "empty" }, 400);
  const { data: rows, error: rowsErr } = await db.from("products").select("id, category, weight_oz, kind").in("id", [...want.keys()]);
  if (rowsErr) console.error("shipping-quote products", rowsErr);
  const lines = (rows ?? []).filter((r: any) => r.kind !== "consult").map((r: any) => ({ qty: want.get(r.id) ?? 0, weight_oz: r.weight_oz, category: r.category }));
  const options = await liveRates(lines, zip);
  return options ? json({ options, live: true }) : json({ options: [{ label: "Shipping", cents: FLAT_CENTS, days: null }], live: false, why: (rowsErr ? "products: " + String(rowsErr.message ?? rowsErr).slice(0, 200) : lastWhy) || undefined });
});
