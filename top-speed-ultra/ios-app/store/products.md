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
All purchases require 13+ and guardian approval for minors. Paid cases, including the Starter, require 13+ with a
guardian's yes under 18, are US only and off in Belgium. Show actual next-case odds for each tier and item, that no number of
cases is sure to bring an item, cash value and the direct price before a case purchase or open. No Family Sharing or promotional pricing is configured.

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

## The five items the store lists

| Catalog sku | Product id | Type | Reference name | Price (web) | App Store price | In version 1? |
| --- | --- | --- | --- | --- | --- | --- |
| `hypercar-founder` | `com.topspeedoc.ultra.hypercar_founder` | Non-Consumable | OC Hypercar Founder Edition | $24.99 | **$24.99** (owner, 2026-12-21; it was $9.99) | **Not before the live server steps below** (the flames and the emblem are in): 333 made, ever |
| `hypercar-regular` | `com.topspeedoc.ultra.hypercar_regular` | Non-Consumable | OC Hypercar | $9.99 | **$9.99** (owner, 2026-12-21) | **Yes, once the `OcStore` plugin is built** (`ios-app/README.md` step 7; see "Open steps" below) |
| `ultra-graphics` | `com.topspeedoc.ultra.ultra_graphics` | Non-Consumable | Ultra graphics | $9.99 | **$9.99** (owner, 2026-12-21) | **Yes, once the `OcStore` plugin is built** (the same step) |
| `founders-package` | `com.topspeedoc.ultra.founders_package` | Non-Consumable | Founders Package | $4.99 | **$4.99** (owner, 2026-12-15) | **Yes, once the `OcStore` plugin is built** (the same step) |
| `cast-pack-duo` | `com.topspeedoc.ultra.chad_pack` | Non-Consumable | Chad Pack | $12.99 (not on sale) | **$12.99** (owner, 2026-12-15) | **No**: not on sale and hidden in the app (`SHOW_COMING_SOON`); owner decision B5 |

Prices: App Store Connect sets a price by choosing from Apple's price points for the base country (the U.S.), and
Apple fills in the other countries. Pick the point in App Store Connect; nothing in the game hard-codes the price the
app shows (`iap.ts` shows the price StoreKit returns, in the player's currency). Apple keeps 15 % under the Small
Business Program (apply for it; under $1M a year) or 30 %: at 15 %, $24.99 leaves $21.24 and $9.99 leaves $8.49.

### Open steps before any of these can be sold in the app

- **The regular car and the Founders Package: nothing in the iPhone app can sell them yet.** `src/store/iap.ts` buys them
  through a plugin named `OcStore`, which is only described (`ios-app/README.md`, step 7) and not written. Today Buy says "In-App
  Purchase is not connected in this build yet". The tests use a stand-in for it. Don't send these products to review before
  the plugin is built and tried on a phone.
- **The Founder Edition**: its purchase code exists in debug builds only, for Apple's sandbox (`OCApple.swift`). It also waits for
  the live server (`server/README.md`, "Not built yet").

### The 333 Founder Editions: how the app keeps to 333

(Brief: `owner-refs/briefs/founder-200-2026-12-21.md`. Code: `src/store/iap.ts` `buyNumbered`, `src/ultra/cloud.ts`
`carServer`, `server/supabase/functions/_shared/cars.ts`, migration `0008_founder_200.sql`.)

1. The player signs in with Apple first, because a number belongs to an account. (The regular car and the Founders
   Package need no account: the Apple ID is enough. Gems, the Starter, the Pass and the Club belong to the account too.)
2. The app asks our server to **hold a number** for that account, for 45 minutes. No number to hold: Apple's sheet never
   opens, and the app says why: all 333 are taken, or every number that is left is being paid for right now.
3. Apple's sheet opens, with the account attached to the purchase (`appAccountToken`). If the player closes it, the number
   goes back at once.
4. The app sends Apple's signed receipt to our server, which checks it and gives the number. Apple's own notification does
   the same if the app was closed. Both get the same answer.
5. **The last line of defence.** Apple can take a payment after the hold ran out (Ask to Buy approved the next day, a phone
   that lost its connection). If a number is free, it is given. If all 333 are gone, our server gives the regular OC
   Hypercar at once, the app says so plainly and shows how to ask Apple for the money back
   (reportaproblem.apple.com), and the payment is listed for the owner in Supabase: SQL Editor,
   `select * from apple_no_number;`.
6. Apple's refund retires the number. It is never sold again.
7. Deleting the game account gives the number up for good: Apple's receipt is tied to that account, and a product of this type
   can't be bought twice on one Apple ID. The app says so before it deletes, and warns when a purchase is still waiting for a
   parent's OK. A payment Apple takes after the account is gone can't be given to anybody: it is in `apple_no_number` too.

Apple's sandbox purchases go through all of this in a run of their own and never take one of the 333: the plaque reads
TEST. The server accepts only the sandbox today (`_shared/apple.ts`), and the purchase handler is compiled into debug
builds only (`OCApple.swift`), so nothing can be sold in the app yet.

### The founder window (the Founders Package's extras only)

**Decided 2026-12-21 (owner):** the OC Hypercar has no date any more: 333 Founder Editions, ever, and the regular car for
as long as the game sells it. **Decided 2026-12-15 (owner, option A), unchanged:** the Founders Package ($4.99, and in the
app no ads) is on sale with no end date; its founder extras (badge, frame, roll) come only with a purchase made by March
31, 2027, 11:59:59 PM Pacific. The text below is the earlier reasoning, kept for the record.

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
founder extras, and no ads." (No ads includes the full-screen ad after every fifth run, 2026-12-23.) The table below is kept for the record.

| Catalog sku | Product id | Type | Reference name | Price (web) | Proposed App Store price | In version 1? |
| --- | --- | --- | --- | --- | --- | --- |
| `remove-ads` (`src/store/catalog-app.ts`, the app's own items; not in `catalog.json`, not on the web) | `com.topspeedoc.ultra.remove_ads` | Non-Consumable | Remove Ads | not sold on the web (the web has no ads) | **$2.99 proposed, TODO (owner decides)** | **Yes, if version 1 has ads**: it does not depend on the founder window |

- Display name (10): `Remove Ads`
- Description (43): `Turns off billboard ads and the ad continue`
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

In App Store Connect: your app → In-App Purchases (under Monetization) → **+**. (If you made this product at $9.99 already, open
it and change the price; the product ID can't be changed and doesn't need to be.)

- Type: **Non-Consumable**
- Reference Name: `OC Hypercar Founder Edition`
- Product ID: `com.topspeedoc.ultra.hypercar_founder` (exactly; it can never be changed or used again)
- Availability: **United States only** for now (the app's purchase handler sells account-bound items there only)
- Price: **$24.99** (United States as the base). The app refuses to sell it while Apple has any other price
- Family Sharing: **off** (a number belongs to one player)
- Localization, English (U.S.):
- Display name (27): `OC Hypercar Founder Edition`
- Description (44): `One of 333, ever. Your own number, 1 to 333.`
- Review screenshot: the Store's Founder Edition card, from the app build on a phone. Attach a second picture to the app's
  review notes: a numbered plaque (`control/ui/founder-200-2026-12-21/plaques-042-288-333.png`)
- Review note: "A limited run: 333 are made, ever, numbered 1 to 333. Our server gives the number, so
  this purchase needs Sign in with Apple: the number belongs to the player's account. The regular OC Hypercar and the
  Founders Package do not need one, and playing never does. Where: main menu > More > Store > OC Hypercar Founder Edition.
  Review and sandbox purchases never use one of the 333, so your receipt and plaques read No. 0000 · TEST. A customer's
  read like 042 / 333 (second picture). The plaques are on the door sill and the center console: choose the car in the
  Garage, start Free Drive and look from the driver's seat. This item is offered in the United States only. Before the
  payment sheet opens, the app asks our server to hold a number for 45 minutes. If all 333 are sold, or the last ones are
  being paid for at that moment, the sheet does not open and the Store says so. If a payment ever goes through with none left, the player gets the regular OC
  Hypercar at once and is shown how to ask Apple for a refund. It grants the OC Hypercar with its number on two plaques,
  Glacier Silver paint and Founder Ice lights. Ultra graphics included: the same full-detail picture mode that is sold by
  itself as Ultra graphics. Looks only: flames past 150 mph, and a steering wheel emblem drawn from the number. The car is fastest in Free Drive only; in Pursuit, the scored mode, it
  runs a tune at or under the best car you can earn. The same car, without the number and the look, is free to earn by
  driving (400 active miles and a 4:00 Heat 5 Pursuit run, no deadline) or $9.99. Restore Purchases is on the Store
  screen; the number comes back after signing in to the same account. Deleting the account (Account & saves) gives up the
  number for good, and the app says so first. Test account: (TODO, owner)."

**OC Hypercar** (`com.topspeedoc.ultra.hypercar_regular`)

- Type: **Non-Consumable**
- Reference Name: `OC Hypercar`
- Product ID: `com.topspeedoc.ultra.hypercar_regular` (exactly; it can never be changed or used again)
- Availability: every country the app is in
- Price: **$9.99** (United States as the base)
- Family Sharing: **off**
- Localization, English (U.S.):
- Display name (11): `OC Hypercar`
- Description (39): `The hypercar now. Also free by driving.`
- Review screenshot: the Store's OC Hypercar card, from the app build on a phone
- Review note: "Grants the OC Hypercar. It is fastest in Free Drive only; in Pursuit, the scored mode, it runs a tune at or
  under the best car you can earn. The same car is free to earn by driving (400 active miles and a 4:00 Heat 5 Pursuit
  run), with no deadline; this is the skip-the-drive version. No account needed. Restore Purchases is on the Store
  screen."

**Ultra graphics** (`com.topspeedoc.ultra.ultra_graphics`)

In App Store Connect: your app → In-App Purchases (under Monetization) → **+**.

- Type: **Non-Consumable**
- Reference Name: `Ultra graphics`
- Product ID: `com.topspeedoc.ultra.ultra_graphics` (exactly; it can never be changed or used again)
- Availability: every country the app is in
- Price: **$9.99** (United States as the base; Apple fills in the other countries)
- Family Sharing: **off**
- Localization, English (U.S.):
- Display name (14): `Ultra graphics`
- Description (41): `The full-detail picture mode. Looks only.`
- Review screenshot: the Ultra graphics sheet (Settings → Graphics → Ultra) showing the comparison and the price, from the
  app build on a phone
- Review note: "One payment, no subscription. It turns on Ultra, the game's full-detail picture mode, in Settings → Graphics.
  It changes looks only: every car, street, mode, reward and score is the same in Retro Low, the free picture mode. To find
  it: Settings → Graphics → tap Ultra. On a phone the game hasn't measured yet, the sheet asks the player to use the free try
  first (three minutes of driving in Free Drive, once a device, no payment) and shows Buy when the try has run well, so
  nobody pays for a picture their phone can't draw. The OC Hypercar Founder Edition includes Ultra graphics; a player who
  owns that is never shown this price. No account needed. Restore Purchases is on the same sheet and on the Store screen."

**Founders Package** (`com.topspeedoc.ultra.founders_package`)
- Display name (16): `Founders Package`
- Description (41): `Five finishes for every car, badge, frame`
- Review note: "Cosmetic only: five paint finishes with matching brake calipers for every car, a badge and a
  run-card frame. Changes nothing about how any car drives or scores. The badge and the frame come with a purchase made by
  March 31, 2027; the finishes stay on sale."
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

The OC Hypercar (a Founder Edition or the regular one: one car, the same two tunes) and the Rovente in the Chad Pack
retain the owner's two-tune exceptions.
Preserve every earlier purchase and save. Keep the store sandboxed until the owner authorizes live checkout.
