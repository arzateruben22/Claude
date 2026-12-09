// Lumevina — drop shipping on the server (Evelyn, Nov 30 2026).
//
// Her physical count never stops an online sale for a product her supplier
// ships for her. Which brands and products drop ship is the site_settings row
// "fulfillment" (the dashboard's Inventory: js/inventory.js, saved through
// functions/studio → fulfillment_set):
//
//   { brands: { "Face Reality": true, ... }, products: { "<id>": true | false } }
//
// A product's own setting wins over its brand's. With nothing saved, every brand
// drop ships except Circadia and Mixi Skincare (Evelyn, Dec 7 2026).
//
// Each shop line is fulfilled one of three ways, which her Orders card sorts by:
//   pickup  on her shelf, collected at the spa
//   spa     on her shelf, shipped from the spa (comes off her count)
//   drop    not enough on her shelf, the supplier ships it (her count untouched)

// deno-lint-ignore-file no-explicit-any
export const DROP_BRANDS: Record<string, boolean> = { "Face Reality": true, "GlyMed Plus": true, "Kin Aesthetics": true, "Factor Five": true, "KRX": true, "Dermathod": true, "SIV": true, "Circadia": false, "Mixi Skincare": false };
export type Fulfillment = { brands: Record<string, boolean>; products: Record<string, boolean> };

export function cleanFulfillment(v: any): Fulfillment {
  const brands: Record<string, boolean> = { ...DROP_BRANDS }, products: Record<string, boolean> = {};
  for (const [k, on] of Object.entries(v?.brands ?? {})) if (k && k.length <= 80) brands[k] = !!on;
  for (const [k, on] of Object.entries(v?.products ?? {})) if (/^[\w-]{1,80}$/.test(k)) products[k] = !!on;
  return { brands, products };
}

export async function loadFulfillment(db: any): Promise<Fulfillment> {
  const { data } = await db.from("site_settings").select("value").eq("key", "fulfillment").maybeSingle();
  return cleanFulfillment(data?.value ?? {});
}

export const dropships = (f: Fulfillment, p: { id: string; brand?: string | null; kind?: string }) =>
  p.kind === "consult" ? false : Object.prototype.hasOwnProperty.call(f.products, p.id) ? f.products[p.id] : !!f.brands[p.brand ?? ""];

/** The order's kind for her list: one of the three, or "mixed" (shelf and supplier lines together). */
export const orderKind = (lines: { fulfill?: string }[]) => {
  const k = [...new Set(lines.map((l) => l.fulfill).filter((x) => x && x !== "none"))];
  return k.length > 1 ? "mixed" : (k[0] ?? "none");
};

/* the placeholder email on an order started by the express button before an email was typed
   (functions/create-checkout); the paid order takes the wallet's email instead (_shared/orders.ts) */
export const EXPRESS_EMAIL = "express@checkout.invalid";
