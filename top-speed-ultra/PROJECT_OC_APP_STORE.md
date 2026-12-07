# Project OC: the road to the Apple App Store

The owner (2026-12-07): "what would be left to launch this onto the Apple App Store?" then "make a checklist on
everything you can do our end right now in the meantime and work on that". This file is that checklist. Status is
one of: **done**, **in work**, **to do**, **owner** (only the owner can do it), **needs a Mac**.

Brief for the work in part A: `owner-refs/briefs/app-store-prep-2026-12-07.md`. Branch `claude/app-store-prep`.

## A. What we can do now, without a Mac or an Apple account

| # | Item | Status | Where it lands |
| --- | --- | --- | --- |
| A1 | An iPhone app shell round the game (Capacitor): config, the app's id and name, the web build copied in, loads with no network | to do | `ios-app/` |
| A2 | An "app build" of the game (`npm run build:ios`): not the owner test build, owner mode off, test-only switches hidden, no service worker or install prompts | to do | `package.json`, `src/` |
| A3 | Safe areas: nothing under the notch, the Dynamic Island or the home bar, upright and sideways, on the current iPhone sizes | to do | `src/ui/styles.css`, a `phone` check |
| A4 | The app icon (1024 px master and the set) and a launch screen, from the game's own logo | to do | `ios-app/assets/` |
| A5 | A payment seam: the store asks one interface to buy and to restore, with Stripe behind it on the web and a slot for Apple's In-App Purchase in the app. No Stripe page can open in the app build | to do | `src/store/payments.ts` |
| A6 | "Restore Purchases" in the store (Apple requires it) | to do | `src/ui/Store.tsx` |
| A7 | Coming-soon items hidden in the app build (Apple rejects placeholders): the Chad Pack and its locked car | to do | `src/store/`, the garage |
| A8 | The product list for App Store Connect: each item's product id, type (non-consumable), name, description and price tier | to do | `ios-app/store/products.md` |
| A9 | A credits and licences screen in the game: the map (OpenStreetMap, ODbL), elevation, the music, fonts, code libraries | to do | Settings |
| A10 | A privacy policy and a support page, as plain web pages ready to host | to do | `ios-app/pages/` |
| A11 | Answers for Apple's privacy label, written from what the game really stores and sends | to do | `ios-app/store/privacy-label.md` |
| A12 | Answers for the age-rating questionnaire | to do | `ios-app/store/age-rating.md` |
| A13 | The store page's words: name, subtitle, description, keywords, what's new, review notes for Apple | to do | `ios-app/store/listing.md` |
| A14 | Screenshots at Apple's sizes (6.9" and 6.5" iPhone, upright and sideways) from the app build | to do | `ios-app/store/screenshots/` |
| A15 | A name check: other apps and trademarks called "Top Speed" | to do | `ios-app/store/name-check.md` |
| A16 | A memory and size budget for a phone: what loads at start, what Pursuit's music costs, where to cut | to do | `ios-app/PERF.md` |
| A17 | Step-by-step for the Mac: open, sign, run on a phone, upload to TestFlight | to do | `ios-app/README.md` |

## B. Needs the owner

| # | Item | Status |
| --- | --- | --- |
| B1 | Apple Developer account ($99 a year; a company account needs a D-U-N-S number) | owner |
| B2 | Tax and bank forms in App Store Connect (needed to sell anything) | owner |
| B3 | A Mac with Xcode, or a session attached to one | owner |
| B4 | Where the privacy policy and support page are hosted (a public address) | owner |
| B5 | Decide: does the Chad Pack ship in version 1 or stay hidden | owner |
| B6 | Keep the ElevenLabs plan's terms or receipt for the two tracks | owner |

## C. Needs a Mac and the account

| # | Item | Status |
| --- | --- | --- |
| C1 | Build and sign in Xcode; run on real iPhones | needs a Mac |
| C2 | Frame rate, heat, memory and sound on real phones; fix what they show | needs a Mac |
| C3 | Apple's In-App Purchase wired to the seam (A5) and tested in the sandbox | needs a Mac |
| C4 | TestFlight round with the owner and friends | needs a Mac |
| C5 | Submit for review | needs a Mac |

## Rules that hold here

- The store stays in test mode until the owner says live. Nothing is sold before it exists in the game.
- Never sell power, credits or random rewards. Purchases are 13+; the Chad Pack is 18+.
- Our own brands only. No claim the game cannot back (no live weather, no multiplayer).
