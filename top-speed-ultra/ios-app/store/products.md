# In-App Purchase products for App Store Connect

**Version 1 sells three things. Create these three and nothing else** (owner, 2026-12-29: the Chad
Pack in, the OC Hypercar out until the 333 Founder Editions open). They need no server and no account: they belong to the buyer's
Apple ID.

Before you start: the Paid Apps agreement, the tax form and the bank account are done in App Store Connect (Business). Without
them Apple gives the app no products, and Buy says "The App Store can't be reached right now. Nothing was charged."

For each one: your app → **In-App Purchases** (under Monetization) → **+**. A Product ID can never be changed, and never used
again after it is deleted, so copy it from here. Each one is done when its status reads **Ready to Submit**.
**On the version's own page, under In-App Purchases and Subscriptions, select all three before you press Add for Review**: the
first purchases of an app are reviewed together with a version of it.

The app shows the price Apple gives it, in the player's own currency. Prices below are the US ones (`src/store/catalog.json`); Apple
fills in the other countries. The app's side is `src/store/iap.ts` and `ios-app/ios/App/App/OCStore.swift`; the same three are in
`ios-app/ios/App/App/OCUltra.storekit` for trying them in Xcode. `node tests/iap-v1.mjs --only=static` checks that all of these agree.

## 1. Chad Pack

| Field | Type exactly this |
| --- | --- |
| Type | **Non-Consumable** |
| Reference Name | `Chad Pack` |
| Product ID | `com.topspeedoc.ultra.chad_pack` |
| Availability | All countries or regions |
| Price | `$12.99`, with United States as the base country |
| Family Sharing | Off (leave it alone) |
| Language | English (U.S.) |
| Display Name | `Chad Pack` (9 characters) |
| Description | `Chad to play as and the Rovente to drive.` (41 characters) |
| Review Screenshot | The Store's Chad Pack card, taken in the app on an iPhone |
| Review Notes | the text below |

> Unlocks one playable character, Chad (a look only), and one car, the Rovente, in the player's garage. The Rovente is fastest in Free Drive only; in Pursuit, the scored mode, it runs a tune level with the best car a player can earn. The pack is for players 18 and over: the store asks for a month and year of birth, does not offer it to anyone under 18, and asks the buyer to tick "I'm 18 or over". No account needed. Where: main menu > Store (bottom bar). Restore Purchases is on the same screen.

## 2. Ultra graphics

| Field | Type exactly this |
| --- | --- |
| Type | **Non-Consumable** |
| Reference Name | `Ultra graphics` |
| Product ID | `com.topspeedoc.ultra.ultra_graphics` |
| Availability | All countries or regions |
| Price | `$9.99`, with United States as the base country |
| Family Sharing | Off (leave it alone) |
| Language | English (U.S.) |
| Display Name | `Ultra graphics` (14 characters) |
| Description | `The full-detail picture mode. Looks only.` (41 characters) |
| Review Screenshot | The Ultra graphics sheet (Settings > Graphics > Ultra) with the comparison and the price |
| Review Notes | the text below |

> One payment, no subscription. It turns on Ultra, the game's full-detail picture mode. It changes looks only: every car, street, mode, reward and score is the same in Retro Low, the free picture mode. Where: Settings > Graphics > Ultra. On a phone the game hasn't measured yet, the sheet asks the player to use the free try first (three minutes of driving in Free Drive, once a device, no payment) and shows Buy when it has run well, so nobody pays for a picture their phone can't draw. No account needed. Restore Purchases is on the same sheet and on the Store screen.

## 3. Founders Package

| Field | Type exactly this |
| --- | --- |
| Type | **Non-Consumable** |
| Reference Name | `Founders Package` |
| Product ID | `com.topspeedoc.ultra.founders_package` |
| Availability | All countries or regions |
| Price | `$4.99`, with United States as the base country |
| Family Sharing | Off (leave it alone) |
| Language | English (U.S.) |
| Display Name | `Founders Package` (16 characters) |
| Description | `Five finishes for every car, badge, frame` (41 characters) |
| Review Screenshot | The Store's Founders Package card, taken in the app on an iPhone |
| Review Notes | the text below |

> Cosmetic only: five paint finishes with matching brake calipers for every car, a badge for the player's driver card and run cards, and a frame for the run cards. It changes nothing about how any car drives or scores. The badge and the frame come with a purchase made by March 31, 2027; the finishes stay on sale. No account needed. Where: main menu > Store (bottom bar). Restore Purchases is on the same screen.

## What happens after a purchase

- It is on the player's profile at once: the car in the garage, Ultra open in Settings, the finishes in the Garage's paint list.
- It works offline and after a restart. On another iPhone with the same Apple ID it comes by itself or with Restore Purchases.
- Ask to Buy: nothing is given until the parent says yes; then it arrives by itself.
- A refund from Apple takes the item back the next time the phone hears from Apple. Nothing else is touched.
- The Founders Package's badge and frame go by the day of the first purchase, so a restore after March 31, 2027 keeps them.

## Do not create

**Not `com.topspeedoc.ultra.hypercar_regular`:** the OC Hypercar is not sold in version 1. It is a locked "???" in the garage.

Nothing below is on sale in version 1, and the app must not show any of it as something to buy. Gems, the Starter, the Pass, the
Club, paid cases and the numbered Founder Edition wait for the owner's live server (`server/README.md`).

### Account purchases in the US sandbox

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

### OC Ultra Club consent and cancellation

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

### Private device verification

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

### The Founder Edition's fields, for later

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
  Founders Package do not need one, and playing never does. Where: main menu > Store (bottom bar) > OC Hypercar Founder Edition.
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

### Remove ads and the Chad Pack

`com.topspeedoc.ultra.remove_ads` is never created: the Founders Package turns the ads off instead (owner, 2026-12-15).

**Chad Pack** (`com.topspeedoc.ultra.chad_pack`) — not for version 1
- Display name (9): `Chad Pack`
- Description (39): `Chad, a new driver, and the Rovente car`
- It is 18+ in the game (the store's age box says "I'm 18 or over"). Apple's age rating applies to the whole app,
  not one purchase: selling it may push the app's rating up (`age-rating.md`). Not on sale anywhere today, so not
  created in App Store Connect until the owner says so (B5).

### Other unlisted legacy SKUs

These are in `catalog.json` but not listed in the store (`"listed": false`): kept so web buyers keep their items, never
shown, never sold. None gets a product id: `founder-pack-2026`, `paint-pack-coast`, `paint-pack-freeway-nights`,
`livery-pack-stripes`, `wheels-rossini-gt`, `wheels-rossini-brio`, `wheels-rossini-corsa`, `wheels-vela-e`,
`style-night-shift`, `style-golden-hour`, `style-canyon-run`, `tip-fuel-the-build` (a tip: Apple would treat it as a
consumable), `kit-rossini-gt-coast-aero`, `kit-rossini-brio-street`, `kit-rossini-corsa-track`, `kit-vela-e-aero`,
`car-rossini-gt-spider`, `outfit-lot57-weekend`, `outfit-lot57-night-out`, `club-monthly`, `club-yearly`
(subscriptions: would need App Store auto-renewable subscriptions and their own terms).

### Rules that hold (CLAUDE.md)

The OC Hypercar (a Founder Edition or the regular one: one car, the same two tunes) and the Rovente in the Chad Pack
retain the owner's two-tune exceptions.
Preserve every earlier purchase and save. Keep the store sandboxed until the owner authorizes live checkout.
