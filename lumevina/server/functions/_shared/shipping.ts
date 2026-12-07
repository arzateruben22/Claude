// Live carrier shipping rates for the shop (Evelyn, Dec 2 2026: "Calculate live carrier rates at checkout. Studio pickup and
// shipping for Glow and Glow Premium members are free.").
//
// The price comes from Shippo (one account, USPS and UPS rates at Shippo's discounted prices) for the parcel the order fits in,
// from the studio's ZIP to the client's ZIP. Whenever Shippo isn't set up, or doesn't answer in time, the shop falls back to the
// flat $6, so a checkout never breaks.
//
// Secrets (Supabase → Edge Functions → Secrets), none of them in this repository:
//   SHIPPO_API_KEY    from Shippo → Settings → API (a test key starts shippo_test_, a live one shippo_live_)
//   SHIP_FROM_ZIP     the studio's ZIP code, where the parcels leave from
//   SHIP_FROM_STREET, SHIP_FROM_CITY, SHIP_FROM_STATE   optional: the rest of the studio address, for a more exact rate
//
// Weights: a product's own `weight_oz` (products table) when Evelyn has weighed it, otherwise a typical weight for its category.
// The parcel is picked the same way js/shipping.js packs an order (mailer, small box, medium box) and adds the packaging's weight.

// deno-lint-ignore-file no-explicit-any
export const FLAT_CENTS = 600;   // $6 an order (Evelyn, Nov 30 2026): only when live rates aren't available

const CATEGORY_OZ: Record<string, number> = {
  "Serums": 3, "Cleansers": 9, "Moisturizers": 4, "Sun care": 3, "Masks": 5, "Eye care": 2, "Supplements": 8, "More": 6,
};
const PACKS: Record<string, { dims: [number, number, number]; tare: number }> = {
  mailer: { dims: [10, 6, 1], tare: 1 },
  small: { dims: [6, 6, 4], tare: 4 },
  medium: { dims: [10, 8, 4], tare: 7 },
};

export type ShipLine = { qty: number; weight_oz?: number | null; category?: string | null };
export type ShipOption = { label: string; cents: number; days: number | null };

export function ozOf(l: ShipLine): number {
  const own = Number(l.weight_oz);
  return own > 0 ? own : CATEGORY_OZ[String(l.category ?? "")] ?? 6;
}

// the parcel an order goes out in: the same rule as js/shipping.js
export function parcelFor(lines: ShipLine[]) {
  let oz = 0, n = 0;
  for (const l of lines) { const q = Math.max(0, Math.round(Number(l.qty) || 0)); oz += ozOf(l) * q; n += q; }
  const pack = n >= 4 || oz > 32 ? "medium" : n >= 2 ? "small" : "mailer";
  const p = PACKS[pack];
  return { pack, oz: Math.ceil(oz + p.tare), length: p.dims[0], width: p.dims[1], height: p.dims[2] };
}

export const cleanZip = (v: unknown) => { const m = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(String(v ?? "")); return m ? m[1] : ""; };

const env = (k: string) => (globalThis as any).Deno?.env.get(k) ?? "";
export const liveRatesOn = () => !!env("SHIPPO_API_KEY") && !!cleanZip(env("SHIP_FROM_ZIP"));

// up to two choices for the client: the cheapest, and the cheapest that arrives within 2 days when that's a different one.
// null: no live price (not set up, no ZIP, Shippo down or slow); the caller charges FLAT_CENTS.
/** Why the last lookup gave no live price (for the quote's reply; never contains the key). */
export let lastWhy = "";
export async function liveRates(lines: ShipLine[], toZip: string, timeoutMs = 6000): Promise<ShipOption[] | null> {
  const zip = cleanZip(toZip);
  lastWhy = !zip ? "to_zip" : !lines.length ? "no_products" : "";
  if (lastWhy) return null;
  if (!liveRatesOn()) { lastWhy = !env("SHIPPO_API_KEY") ? "no_key" : "from_zip_not_5_digits"; console.warn("shippo: not set up", lastWhy); return null; }
  const parcel = parcelFor(lines);
  const from: Record<string, string> = { zip: cleanZip(env("SHIP_FROM_ZIP")), country: "US", name: "Lumevina Aesthetics Spa" };
  if (env("SHIP_FROM_STREET")) from.street1 = env("SHIP_FROM_STREET");
  if (env("SHIP_FROM_CITY")) from.city = env("SHIP_FROM_CITY");
  if (env("SHIP_FROM_STATE")) from.state = env("SHIP_FROM_STATE");
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch("https://api.goshippo.com/shipments/", {
      method: "POST", signal: ctl.signal,
      headers: { Authorization: `ShippoToken ${env("SHIPPO_API_KEY")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        address_from: from, address_to: { zip, country: "US" }, async: false,
        parcels: [{ length: String(parcel.length), width: String(parcel.width), height: String(parcel.height), distance_unit: "in", weight: String(parcel.oz), mass_unit: "oz" }],
      }),
    });
    if (!res.ok) { const t = (await res.text().catch(() => "")).slice(0, 300); lastWhy = `shippo_${res.status}: ${t}`; console.warn("shippo", res.status, t); return null; }   // never the key
    const j: any = await res.json();
    const rates: ShipOption[] = (Array.isArray(j?.rates) ? j.rates : [])
      .filter((r: any) => String(r?.currency ?? "USD").toUpperCase() === "USD" && Number(r?.amount) > 0)
      .map((r: any) => ({
        label: [r.provider, r.servicelevel?.name].filter(Boolean).join(" ").trim() || "Shipping",
        cents: Math.round(Number(r.amount) * 100),
        days: Number.isFinite(Number(r.estimated_days)) && Number(r.estimated_days) > 0 ? Math.round(Number(r.estimated_days)) : null,
      }))
      .sort((a: ShipOption, b: ShipOption) => a.cents - b.cents);
    if (!rates.length) { lastWhy = "no_rates: " + JSON.stringify((j?.messages ?? []).map((m: any) => m?.text ?? m)).slice(0, 500); console.warn("shippo", lastWhy); return null; }
    const out = [rates[0]];
    const fast = rates.find((r) => r.days != null && r.days <= 2);
    if (fast && fast !== rates[0] && !(rates[0].days != null && rates[0].days <= 2)) out.push(fast);
    return out;
  } catch (e) {
    lastWhy = "no_answer: " + String((e as any)?.name ?? "error"); console.warn("shippo", lastWhy);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
