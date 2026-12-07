// Lumevina — sales tax on skincare sold at the studio (Studio checkout and New sale).
// Treatments aren't taxed; products from her shelf are. Online orders are taxed by Stripe Tax instead.
//
// The rate is Evelyn's setting (site_settings "sales_tax": { rate_pct, verified_on }), set in Studio →
// Sales tax after checking the studio's address on CDTFA's lookup (gis.cdtfa.ca.gov). No rate set: no tax.
//
//   taxRate(db)                                → 0.0975 (a fraction), or 0 when off
//   productTax(rate, productCents, grossCents, discountCents, productDiscountCents?) → cents
//     The discount on the products lowers what's taxed: the part of the discount Studio says was on
//     products, or else the products' share of the whole discount. Rounded to the nearest cent.

// deno-lint-ignore-file no-explicit-any
export const MAX_RATE_PCT = 15;

export function cleanRate(v: unknown): number {
  const n = Math.round(Number(v) * 1000) / 1000;
  return Number.isFinite(n) && n > 0 && n <= MAX_RATE_PCT ? n : 0;
}

export async function taxRate(db: any): Promise<number> {
  const { data } = await db.from("site_settings").select("value").eq("key", "sales_tax").maybeSingle();
  return cleanRate(data?.value?.rate_pct) / 100;
}

export function productTax(rate: number, productCents: number, grossCents: number, discountCents: number, productDiscountCents?: number): number {
  if (!(rate > 0) || !(productCents > 0)) return 0;
  const pd = productDiscountCents != null && Number.isFinite(Number(productDiscountCents))
    ? Math.min(productCents, Math.max(0, Math.round(Number(productDiscountCents))))
    : grossCents > 0 ? Math.round(Math.max(0, discountCents) * productCents / grossCents) : 0;
  return Math.round(Math.max(0, productCents - pd) * rate);
}
