# The App Privacy label: our answers (A11)

App Store Connect > the app > App Privacy. Written from the code of the app build, not from intentions. Apple's
question is about data **collected**: sent off the device to us or to a third party in a way we or they can read it
and keep it longer than needed to serve the request. Data kept only on the device is not "collected".

## The answer: **Data Not Collected**

"Do you or your third-party partners collect data from this app?" **No.**

## Why, from the code

| Where in the code | What it does | Leaves the device? |
| --- | --- | --- |
| Every `fetch` in `src/` | `src/game/audio/Score.ts` fetches Pursuit's music, which is a `data:` URI inside the page. The others are in `src/store/` (`account.ts`, `payments.ts`, `entitlements.ts`) and run only in a web build in live mode. | **No.** The app build never calls them: no email sign-in, checkout goes to Apple only (`src/store/iap.ts`), and the store skips the server in the app (`Store.tsx`, `!IOS_APP && CONFIG.live`). `tests/app-build.mjs` checks that no request leaves the page at start, in the store, on Buy and on Restore. |
| Fonts | Inside the page (`ios-app/fonts`, `scripts/single-file.mjs`) | **No** (the web build's Google Fonts link is not in the app build) |
| `src/store/account.ts` | The age answer, kept as "13 or over" or not (never the date) | No: `localStorage` on the device |
| `src/store/entitlements.ts`, `src/store/iap.ts` | What the Apple ID owns, as StoreKit reports it, cached on the device | No (StoreKit talks to Apple; see below) |
| `src/game/profile.ts`, settings, bests, runs, progress | The game save, the driver name the player types, bests and run history, settings | No: `localStorage` on the device |
| `src/ui/feedback.ts` | A feedback report: device model and OS (user agent), screen, GPU, graphics settings, frame rate, the drive | No: shown on screen; the player copies or shares it themselves. If a player emails it, that is the player sending us an email, not the app collecting. |
| `src/net/` (proximity chat, voice) | A test between tabs on one device, owner mode only | No: owner mode can't be turned on in the app build, so it never loads; it would use the microphone only on a test build, and even there sends nothing off the device |
| Analytics, crash reporting, ads, tracking SDKs | None in the game or the shell (Capacitor core and iOS only: `ios-app/package.json`) | — |
| Location | The game never asks for the phone's location; the map is OpenStreetMap data inside the app | — |

## Purchases

In-App Purchase is processed by Apple. Apple's own collection is covered by Apple, not by our label. StoreKit tells
the app which product ids the Apple ID owns; the app keeps that on the device and sends it nowhere. So purchases do
not change the answer ("Purchase History" would apply only if we sent it to our own server).

## Tracking

"Does this app track?" **No.** No data is linked to the user or shared with data brokers or ad networks. No App
Tracking Transparency prompt is needed.

## When this label must change (TODO, the owner's later decisions)

- An account shared between the web and the app (Supabase): then **Contact Info: Email Address** (App Functionality,
  linked to the user) and **Purchases: Purchase History** (App Functionality, linked) at least.
- The Founders roll name typed in the app and sent to the owner: **User Content: Other User Content** (App
  Functionality, linked).
- Server numbering of App Store Founder Edition sales: **Purchases: Purchase History** and an **Identifier** (the
  App Store transaction id).
- Online play or chat (roadmap only): **User Content**, **Identifiers**, possibly **Audio Data** for voice.
- Any crash reporting or analytics SDK: **Diagnostics** and possibly **Usage Data**.
The privacy policy (`../pages/privacy.html`) says the same and must change with it.
