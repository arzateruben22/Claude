# In-App Purchase products for App Store Connect

**Sandbox only.** No products are activated here. Ship no paid offer before its content works, the owner enables it,
the Paid Apps agreement is in place and test purchases, refunds and restores pass on a signed device. Keep
`com.topspeedoc.ultra` as the bundle ID. Product IDs cannot be reused after deletion.

## Account purchases in the US sandbox

`src/ultra/rules.ts` defines the test offers. `src/store/iap.ts` and `ios-app/ios/App/App/OCApple.swift` request
localized StoreKit prices. A mismatch, unknown SKU or unsupported storefront blocks checkout. Amounts below are
US test prices. Each account's first gem pack includes the 10% bonus once, including a top-up. Other packs credit
their listed amounts. Never convert gems to driving credits, power or better odds.

| App Store product ID | Type | What it supplies | US price |
| --- | --- | --- | --- |
| `com.topspeedoc.ultra.gem_pack_100` | Consumable | 100 Ultra Gems | $0.99 |
| `com.topspeedoc.ultra.top_up_200` | Consumable | 200 Ultra Gems | $1.99 |
| `com.topspeedoc.ultra.top_up_300` | Consumable | 300 Ultra Gems | $2.99 |
| `com.topspeedoc.ultra.top_up_400` | Consumable | 400 Ultra Gems | $3.99 |
| `com.topspeedoc.ultra.gem_pack_500` | Consumable | 500 Ultra Gems | $4.99 |
| `com.topspeedoc.ultra.gem_pack_1100` | Consumable | 1,100 Ultra Gems | $9.99 |
| `com.topspeedoc.ultra.gem_pack_2400` | Consumable | 2,400 Ultra Gems | $19.99 |
| `com.topspeedoc.ultra.gem_pack_6500` | Consumable | 6,500 Ultra Gems | $49.99 |
| `com.topspeedoc.ultra.gem_pack_14000` | Consumable | 14,000 Ultra Gems | $99.99 |
| `com.topspeedoc.ultra.starter` | Non-Consumable | Once per account, 500 gems, First Light wrap and one After Hours Case | $2.99 |
| `com.topspeedoc.ultra.ultra_pass_california_nights` | Non-Consumable | California Nights only, 30 levels in one 28-day season, no renewal | $9.99 |
| `com.topspeedoc.ultra.club` | Auto-Renewable Subscription | OC Ultra Club, one month, one subscription group | $4.99/month |

The pass grants permanent rewards for that named season and has its own SKU. Never reuse it for another season.
All purchases require 13+ and guardian approval for minors. Paid cases, including the Starter, require 18+ and
are off in Belgium. Show actual next-case odds, both counters, maximum cost to the next guarantee, cash value
and the direct price before a case purchase or open. No Family Sharing or promotional pricing is configured.

## OC Ultra Club consent and cancellation

Before the purchase action, show the name, monthly duration, benefits, localized monthly charge and
`CLUB_TERMS(price)` together. Require a separate unchecked renewal consent. Keep the
[standard license](https://www.apple.com/legal/internet-services/itunes/dev/stdeula/), the owner's HTTPS
privacy policy (`VITE_OC_PRIVACY_URL`) and [Manage or cancel](https://apps.apple.com/account/subscriptions)
accessible. Club checkout stays closed without the policy. Do not claim a real subscription exists in the demo.

> OC Ultra Club costs $4.99 per month and renews automatically until you cancel. Your Apple Account is charged
> when you confirm and within 24 hours before each monthly renewal. Cancel at least 24 hours before renewal in
> Apple Account › Subscriptions. No minimum term. You keep access through the paid month. Sign in for 40 gems
> per day, play without ads and keep each monthly wrap after cancellation.

For California renewal review, keep evidence of the separate consent and terms version for at least three
years or one year after the contract ends, whichever is longer. Before release verify a retainable acknowledgment
with terms and cancellation instructions, immediate online cancellation with no extra steps, annual reminders
with amount, frequency and cancellation link, and notice of any fee change 7–30 days beforehand. Confirm what
Apple delivers and implement any missing notices before activation. There is no free trial. Never treat turning
off renewal as a refund. The signed period end controls access. Renewal settings belong to Apple.

## Private device verification

1. Configure Sign in with Apple for the bundle and provisioning profile, approve the native audience in
   Supabase Auth and use a US sandbox tester. Build Debug on iOS 16+ using the bundled Capacitor app.
   Native identity uses a fresh nonce and requests no profile fields. The StoreKit handler is compiled out
   of Release and also requires a verified Sandbox app transaction. Local Xcode receipts are ineligible.
2. Configure the connected wallet and set `ULTRA_CHECKOUT=sandbox` only on the test Edge environment.
   Obtain Apple's public [Root CA G3](https://www.apple.com/certificateauthority/AppleRootCA-G3.cer)
   through [Apple PKI](https://www.apple.com/certificateauthority/). Independently verify it and set
   `APPLE_ROOT_CA_G3_DER_BASE64` to the base64 of the DER bytes on the server. Never accept a root from
   the client. The App Store Server Library checks the chain, certificate status, signatures, bundle and
   sandbox environment. Allow OCSP egress. Keep account keys, tokens and sample receipts out of source control.
3. Route App Store Server Notifications V2 sandbox messages to the test project's
   `/functions/v1/apple-notifications`. The outer notification and embedded transaction are independently
   verified. Both this route and the signed-in wallet use the same transaction grant function. Validate
   the signed account UUID, quantity, price in thousandths of USD, product type, period
   and revocation. Restrict new checkouts to the US before purchase. Deliver or record charged renewals even after a region change. Use the original ID for permanent purchases and a distinct transaction ID per renewal.
4. Check cancellation, Ask to Buy after more than 15 minutes, loss of connectivity after purchase, restart, repeat delivery,
   wrong-account restore, duplicate refund and renewal. StoreKit finishes only after the wallet commits.
   A retry reads unfinished transactions. **Restore Purchases** explicitly requests Apple sync and checks
   active entitlements. A finished consumable is recovered from the account ledger, never from Apple sync.
   Review unresolved receipts and refunds against transaction history before activation. Never grant manually
   based on a screenshot or a client balance.

`node tests/apple-iap.mjs` tests the contract with ephemeral signatures and simulated StoreKit responses.
A signed iPhone and sandbox server are still required for the real sheets, device authentication, Apple
certificate verification, consent records and cancellation review.

## Existing catalog

Existing device-only entitlements and entitlement IDs remain separate. Never reissue an old SKU as a gem
product. The historical catalog below retains its own optional bridge contract.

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
  (400 active miles and a 4:00 Heat 5 Pursuit run); this is the skip-the-drive version. Sold until March 31, 2027."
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

## Other unlisted legacy SKUs

These are in `catalog.json` but not listed in the store (`"listed": false`): kept so web buyers keep their items, never
shown, never sold. None gets a product id: `founder-pack-2026`, `paint-pack-coast`, `paint-pack-freeway-nights`,
`livery-pack-stripes`, `wheels-rossini-gt`, `wheels-rossini-brio`, `wheels-rossini-corsa`, `wheels-vela-e`,
`style-night-shift`, `style-golden-hour`, `style-canyon-run`, `tip-fuel-the-build` (a tip: Apple would treat it as a
consumable), `kit-rossini-gt-coast-aero`, `kit-rossini-brio-street`, `kit-rossini-corsa-track`, `kit-vela-e-aero`,
`car-rossini-gt-spider`, `outfit-lot57-weekend`, `outfit-lot57-night-out`, `club-monthly`, `club-yearly`
(subscriptions: would need App Store auto-renewable subscriptions and their own terms).

## Rules that hold (CLAUDE.md)

The OC Hypercar Founder Edition and the Rovente in the Chad Pack retain the owner's two-tune exceptions.
Preserve every earlier purchase and save. Keep the store sandboxed until the owner authorizes live checkout.
