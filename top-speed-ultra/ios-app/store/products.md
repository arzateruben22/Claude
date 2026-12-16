# In-App Purchase products for App Store Connect (A8)

Written from `../../src/store/catalog.json` (what is sold, its price, what it grants) and `../../src/store/iap.ts`
(the product ids the app asks Apple for). Every product is a **Non-Consumable**: bought once, kept, restorable with
Restore Purchases. No consumables, no subscriptions, no currency: the game sells no credits and no loot boxes
(`../../PROJECT_OC_MONETIZATION.md`).

The product ids start with the bundle id, `com.topspeedoc.ultra` (the owner's, 2026-12-15: "keep com.topspeedoc.ultra"). If the
real bundle id differs, change `BUNDLE_ID` in `src/store/iap.ts` and the ids below together. A product id can never be
reused in App Store Connect once created, even after deletion, so settle it first.

## The three items the store lists

| Catalog sku | Product id | Type | Reference name | Price (web) | Proposed App Store price | In version 1? |
| --- | --- | --- | --- | --- | --- | --- |
| `hypercar-founder` | `com.topspeedoc.ultra.hypercar_founder` | Non-Consumable | OC Hypercar Founder Edition | $9.99 | **$9.99** (owner, 2026-12-15) | **Only if the app is on sale before the founder window closes (see below)** |
| `founders-package` | `com.topspeedoc.ultra.founders_package` | Non-Consumable | Founders Package | $4.99 | **$4.99** (owner, 2026-12-15) | **Same as above** |
| `cast-pack-duo` | `com.topspeedoc.ultra.chad_pack` | Non-Consumable | Chad Pack | $12.99 (not on sale) | **$12.99** (owner, 2026-12-15) | **No**: not on sale and hidden in the app (`SHOW_COMING_SOON`); owner decision B5 |

Prices: App Store Connect sets a price by choosing from Apple's price points for the base country (the U.S.), and
Apple fills in the other countries. Pick the point in App Store Connect; nothing in the game hard-codes the price the
app shows (`iap.ts` shows the price StoreKit returns, in the player's currency). Apple keeps 15 % under the Small
Business Program (apply for it; under $1M a year) or 30 %.

### The founder window: the decision this table depends on

**Decided 2026-12-15 (owner, option A):** the Founders Package ($4.99, and in the app no ads) is on sale with no end
date; its founder extras (badge, frame, roll) come only with a purchase made by March 31, 2027, 11:59:59 PM Pacific,
and the OC Hypercar Founder Edition is sold until that moment. So **version 1 sells both products**. The text below is
the earlier reasoning, kept for the record.

`src/store/founder.json`: both founder items are sold **until December 31, 2026, 11:59:59 PM Pacific**, and the
Founder Pack's promise is "then never again" (the Founders Package carries the same promise for its badge, frame and
roll). Today is December 7, 2026. Apple's account (B1), the forms (B2), a Mac (B3), TestFlight and review together
are unlikely to finish in three weeks. If the app reaches the store after December 31:

- both founder items are hidden in the app (the store shows a windowed item after its end only to people who own it),
  so **version 1 would have nothing on sale**. That is allowed: a free app with no purchases needs no products at all.
  Then create no products for version 1 and leave the store screen showing Restore Purchases only.
- the founder items must **not** be put on sale in the app after the window: that would break the "never again"
  promise made to web buyers.

So: **version 1's products are the two founder items only if the app can be approved and live before December 31,
2026; otherwise none.** The owner decides (TODO).

## Remove ads (added 2026-12-09; PROJECT_OC_ADS.md)

**Superseded 2026-12-15 (owner: "We'll make remove ads combined with the color change of cars for $4.99"):** do not
create `com.topspeedoc.ultra.remove_ads`. In the app the Founders Package (`com.topspeedoc.ultra.founders_package`,
$4.99) also turns the ads off. Its App Store description and review note must say so: "Five finishes for every car,
founder extras, and no ads." The table below is kept for the record.

| Catalog sku | Product id | Type | Reference name | Price (web) | Proposed App Store price | In version 1? |
| --- | --- | --- | --- | --- | --- | --- |
| `remove-ads` (`src/store/catalog-app.ts`, the app's own items; not in `catalog.json`, not on the web) | `com.topspeedoc.ultra.remove_ads` | Non-Consumable | Remove Ads | not sold on the web (the web has no ads) | **$2.99 proposed, TODO (owner decides)** | **Yes, if version 1 has ads**: it does not depend on the founder window |

- Display name (10): `Remove Ads`
- Description (44): `Turns off billboard ads and the ad continue`
- Review note: "Turns off the app's ads: Free Drive's billboards show the game's own art instead of ads, and Pursuit's
  optional watch-an-ad-to-continue card no longer appears (so there is no continue at all; nothing is given instead).
  Changes nothing about driving or scoring; gives no in-game currency."
- Why no free continue with it: a continue you could buy would be selling power (CLAUDE.md). With Remove ads the card
  is simply gone.
- Restore Purchases brings it back (it is a non-consumable like the rest: `iap.ts` maps the product to the `no-ads`
  grant).

## What to type in App Store Connect for each

Apple's limits: display name up to 30 characters, description up to 45 characters. Each needs a review screenshot of
the item in the game's store (take it from the app build on the phone) and a short review note.

**OC Hypercar Founder Edition** (`com.topspeedoc.ultra.hypercar_founder`)
- Display name (27): `OC Hypercar Founder Edition`
- Description (43): `The hypercar now, with its own silver paint`
- Review note: "Grants the OC Hypercar (fastest in Free Drive only; in the scored mode it runs a tune at or under
  the best car you can earn), Glacier Silver paint and Founder Ice lights. The same car is free to earn by driving
  (500 active miles and a 5:00 Heat 5 Pursuit run); this is the skip-the-drive version. Sold until March 31, 2027."
- **Not yet backed in the app: the number.** On the web the server numbers each Founder Edition sale (the plaque's
  "No. 0001"). The app has no server step, so an App Store purchase would get no number. Until the server records App
  Store transactions (README.md "Accounts"), the app's copy of this item must not promise a number. The catalog's
  description, which the store shows, does say "numbered by the server when you buy it": **TODO before selling it in
  the app** (either number App Store sales on the server or give the app its own wording).

**Founders Package** (`com.topspeedoc.ultra.founders_package`)
- Display name (16): `Founders Package`
- Description (41): `Five finishes for every car, badge, frame`
- Review note: "Cosmetic only: five paint finishes with matching brake calipers for every car, a badge and a
  run-card frame. Changes nothing about how any car drives or scores. Sold until December 31, 2026."
- **Not yet backed in the app: the name on the Founders roll.** On the web the buyer can type a name for the roll
  (the owner approves each). The app's checkout has no name field and sends nothing anywhere. Either add the field
  with a way to send it (that would change the privacy label) or say in the app's copy that the roll is web only:
  **TODO before selling it in the app**.

**Chad Pack** (`com.topspeedoc.ultra.chad_pack`) — not for version 1
- Display name (9): `Chad Pack`
- Description (39): `Chad, a new driver, and the Rovente car`
- It is 18+ in the game (the store's age box says "I'm 18 or over"). Apple's age rating applies to the whole app,
  not one purchase: selling it may push the app's rating up (`age-rating.md`). Not on sale anywhere today, so not
  created in App Store Connect until the owner says so (B5).

## Every other catalog sku: not in the app

These are in `catalog.json` but not listed in the store (`"listed": false`): kept so web buyers keep their items, never
shown, never sold. None gets a product id: `founder-pack-2026`, `paint-pack-coast`, `paint-pack-freeway-nights`,
`livery-pack-stripes`, `wheels-rossini-gt`, `wheels-rossini-brio`, `wheels-rossini-corsa`, `wheels-vela-e`,
`style-night-shift`, `style-golden-hour`, `style-canyon-run`, `tip-fuel-the-build` (a tip: Apple would treat it as a
consumable), `kit-rossini-gt-coast-aero`, `kit-rossini-brio-street`, `kit-rossini-corsa-track`, `kit-vela-e-aero`,
`car-rossini-gt-spider`, `outfit-lot57-weekend`, `outfit-lot57-night-out`, `club-monthly`, `club-yearly`
(subscriptions: would need App Store auto-renewable subscriptions and their own terms).

## Rules that hold (CLAUDE.md)

Nothing that changes how a car drives is sold except the two owner exceptions under the two-tune rule (the OC
Hypercar Founder Edition; the Rovente in the Chad Pack). No credits, no loot boxes, no premium currency. Purchases
13+ (the Chad Pack 18+). Nothing sold before it exists in the game. The store stays in test mode until the owner says
live; in the app that means In-App Purchase stays unconnected until the Mac step (README.md step 7).
