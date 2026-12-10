// Lumevina — which products don't have their own page yet (Dec 10 2026).
//
//   node scripts/check-product-pages.mjs            (from lumevina/)
//
// Compares every product a client can buy (js/catalog.js, plus the live shelf in the database, where products
// Evelyn adds in Studio land) with the pages scripts/build-product-pages.mjs made (js/product-pages.js).
// Prints "all products have their page" and exits 0, or lists what's missing and exits 1:
// then run  node scripts/build-product-pages.mjs --site https://lumevina.com  and publish.
// A product added only in Studio has no photo or description in js/catalog.js yet: add it there first.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
globalThis.window = {};
await import(path.join(root, "js/site-config.js")).catch(() => {});
await import(path.join(root, "js/catalog.js"));
await import(path.join(root, "js/product-pages.js")).catch(() => {});
const CAT = globalThis.window.LUMEVINA_CATALOG;
const PAGES = globalThis.window.LUMEVINA_PRODUCT_PAGES || {};
const SHOP = (globalThis.window.LUMEVINA_CONFIG || {}).shop || {};

// the same rule as the build: not hidden, not a draft, not a service, has a price
const sellable = (p) => !p.hidden && !p.draft && p.kind !== "consult" && p.price > 0;
const missing = [];
for (const p of CAT.products) if (sellable(p) && !PAGES[p.id]) missing.push(`${p.brand} ${p.name} (${p.id}): in the catalog, no page yet`);

// the live shelf: products Evelyn added in Studio
let shelf = "not checked (no database address in js/site-config.js)";
if (SHOP.supabase && SHOP.key) {
  try {
    const r = await fetch(SHOP.supabase.replace(/\/$/, "") + "/rest/v1/shelf?select=id,hidden", { headers: { apikey: SHOP.key, Authorization: "Bearer " + SHOP.key } });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const rows = await r.json();
    const known = new Map(CAT.products.map((p) => [p.id, p]));
    for (const row of rows) {
      if (row.hidden || PAGES[row.id]) continue;
      const p = known.get(row.id);
      if (p && !sellable(p)) continue;   // the consult, a draft: no page on purpose
      if (!p) missing.push(`${row.id}: on the live shelf (added in Studio), not in js/catalog.js, no page yet`);
    }
    shelf = `${rows.length} live products checked`;
  } catch (e) { shelf = `not checked (${e.message})`; }
}

if (missing.length) {
  console.log(`${missing.length} product${missing.length > 1 ? "s" : ""} without their own page:\n- ` + missing.join("\n- "));
  console.log(`Live shelf: ${shelf}.`);
  process.exit(1);
}
console.log(`All products have their page. Live shelf: ${shelf}.`);
