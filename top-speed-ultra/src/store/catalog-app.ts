// The iPhone app's own store items (PROJECT_OC_ADS.md): only Remove ads today. catalog.ts adds them to the catalog in
// the app build only (a TypeScript module, not JSON, so a web build drops it whole), so the web game, its store and the
// server's copy (npm run store:sync) never see them: the app sells them through In-App Purchase (iap.ts IAP_PRODUCTS).
// Same shape as catalog.json. Never sell power or credits here either (CLAUDE.md).
import type { Sku } from './catalog';

/** What the iPhone app sells in its first version (owner, 2026-12-29: the Chad Pack in, the OC Hypercar out until the 333 Founder Editions open, game/mystery.ts; Ultra graphics out, 2026-12-31, catalog.ts ULTRA_SALE): two
 *  non-consumables that need no server. Everything else in the catalog is out of the app's store unless the player owns it. The
 *  web store names these as sold in the app. */
export const APP_SELLS = ['cast-pack-duo', 'founders-package'];

export const APP_ITEMS: Sku[] = [
  {
    "sku": "remove-ads",
    "name": "Remove ads",
    "kind": "app",
    "price_cents": 299,
    "currency": "usd",
    "mode": "payment",
    "grants": [
      "no-ads"
    ],
    "description": "Turns off the ads in the app: the freeway billboards in Free Drive show the game's own art instead. It changes nothing about how any car drives or scores and gives no credits. Restore Purchases brings it back on another iPhone.",
    "available": false,
    "listed": false,
    "unavailable_reason": "Part of the Founders Package in the app (owner, 2026-12-15).",
    "caveat": "Not sold on its own (owner, 2026-12-15: Remove ads is combined with the colours, the Founders Package, $4.99; catalog.ts adds the no-ads grant to it in the app). The iPhone app only (the web game has no ads). App Store product com.topspeedoc.ultra.remove_ads (ios-app/store/products.md)."
  }
];
