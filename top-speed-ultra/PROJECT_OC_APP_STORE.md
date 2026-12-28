# Project OC: the road to the Apple App Store

The owner (2026-12-07): "what would be left to launch this onto the Apple App Store?" then "make a checklist on
everything you can do our end right now in the meantime and work on that". This file is that checklist. Status is
one of: **done**, **in work**, **to do**, **owner** (only the owner can do it), **needs a Mac**.

Brief for the work in part A: `owner-refs/briefs/app-store-prep-2026-12-07.md`. Branch `claude/app-store-prep`.

## A. What we can do now, without a Mac or an Apple account

| # | Item | Status | Where it lands |
| --- | --- | --- | --- |
| A1 | An iPhone app shell round the game (Capacitor): config, the app's id and name, the web build copied in, loads with no network | done 2026-12-07 (Capacitor 8.6.2; `npx cap add ios` ran on Linux; `npm run check` 20/20; not yet built on a Mac) | `ios-app/` |
| A2 | An "app build" of the game (`npm run build:ios`): not the owner test build, owner mode off, test-only switches hidden, no service worker or install prompts | done 2026-12-07 (`tests/app-build.mjs` group `app`; the default web build's JS is unchanged) | `package.json`, `src/` |
| A3 | Safe areas: nothing under the notch, the Dynamic Island or the home bar, upright and sideways, on the current iPhone sizes | done 2026-12-08 (menu bar, pause, garage sideways; `tests/safe-areas.mjs`, the phone group and `app-build.mjs` group `safe`; see the progress log) | `src/ui/styles.css`, a `phone` check |
| A4 | The app icon (1024 px master and the set) and a launch screen, from the game's own logo | done 2026-12-07 (`ios-app/scripts/make-icons.py`; needs the owner's look) | `ios-app/assets/` |
| A5 | A payment seam: the store asks one interface to buy and to restore, with Stripe behind it on the web and a slot for Apple's In-App Purchase in the app. No Stripe page can open in the app build | done 2026-12-07 (`PAYMENTS`: Stripe on the web, `APPLE_IAP` in the app; a stub until C3) | `src/store/payments.ts` |
| A6 | "Restore Purchases" in the store (Apple requires it) | done 2026-12-07 (app build: Restore Purchases asks Apple through the seam) | `src/ui/Store.tsx` |
| A7 | Coming-soon items hidden in the app build (Apple rejects placeholders): the Chad Pack and its locked car | done 2026-12-07 (also hidden: Online, Loop Lab, the Rovente in the garage) | `src/store/`, the garage |
| A8 | The product list for App Store Connect: each item's product id, type (non-consumable), name, description and price tier | drafted 2026-12-07; updated 2026-12-21: OC Hypercar Founder Edition $24.99 (333, ever), OC Hypercar $9.99, Ultra graphics $9.99, with every field to type | `ios-app/store/products.md` |
| A9 | A credits and licences screen in the game: the map (OpenStreetMap, ODbL), elevation, the music, fonts, code libraries | done 2026-12-07 (Settings, Credits; the app build only) | Settings |
| A10 | A privacy policy and a support page, as plain web pages ready to host | drafted 2026-12-07 (contact details TODO; hosting is B4) | `ios-app/pages/` |
| A11 | Answers for Apple's privacy label, written from what the game really stores and sends | drafted 2026-12-07 ("Data Not Collected", from the code) | `ios-app/store/privacy-label.md` |
| A12 | Answers for the age-rating questionnaire | drafted 2026-12-07 (expected 13+) | `ios-app/store/age-rating.md` |
| A13 | The store page's words: name, subtitle, description, keywords, what's new, review notes for Apple | drafted 2026-12-07 (TODOs for the owner inside) | `ios-app/store/listing.md` |
| A14 | Screenshots at Apple's sizes (6.9" and 6.5" iPhone, upright and sideways) from the app build | done 2026-12-07 (24 PNGs, 6 scenes x 2 sizes x 2 ways, from the app build; `tests/store-screenshots.mjs`; picks and reshoots are the owner's) | `ios-app/store/screenshots/` |
| A15 | A name check: other apps and trademarks called "Top Speed" | done 2026-12-07 (some hosts blocked; a lawyer's search still needed) | `ios-app/store/name-check.md` |
| A16 | A memory and size budget for a phone: what loads at start, what Pursuit's music costs, where to cut | done 2026-12-07 (measured in the test browser only; `tests/phone-budget.mjs`) | `ios-app/PERF.md` |
| A17 | Step-by-step for the Mac: open, sign, run on a phone, upload to TestFlight | written 2026-12-07 (not yet run on a Mac) | `ios-app/README.md` |
| A18 | Ads (owner, 2026-12-09): the ad seam (`AdProvider`), a test provider labelled "Test ad", the AdMob slot (stub) | done 2026-12-09 (`tests/app-build.mjs` group `ads`; the web builds unchanged) | `src/ads/`, `PROJECT_OC_ADS.md` |
| A19 | Free Drive billboards with house ads and honest impression counting; Pursuit's opt-in rewarded continue (once per run, off the leaderboard) | done 2026-12-09 (test provider only) | `src/ads/`, `src/game/Game.ts` |
| A20 | "Remove ads" non-consumable (`com.topspeedoc.ultra.remove_ads`), restorable | done 2026-12-09 (price TODO: $2.99 proposed) | `src/store/catalog-app.ts`, `iap.ts`, `store/products.md` |
| A21 | Tracking: our pre-prompt, Google's consent (UMP) and Apple's ATT through the plugin; `NSUserTrackingUsageDescription`, `GADApplicationIdentifier` (sample id, TODO), `SKAdNetworkItems`; privacy label, policy, age rating and listing updated | done 2026-12-09 (plumbing only: ATT/UMP run once the plugin is on the Mac) | `Info.plist`, `store/`, `pages/privacy.html` |

## B. Needs the owner

| # | Item | Status |
| --- | --- | --- |
| B1 | Apple Developer account ($99 a year; a company account needs a D-U-N-S number) | owner: **done 2026-12-15** (approved; App Store Connect access the same day) |
| B2 | Tax and bank forms in App Store Connect (needed to sell anything) | owner: **done 2026-12-15** (Paid Apps agreement processing; EU off for now: not a DSA trader yet) |
| B2b | App Store Small Business Program (Apple keeps 15 % instead of 30 %) | owner: **submitted 2026-12-15**, waiting on Apple's email |
| B3 | A Mac with Xcode, or a session attached to one | owner: **has a Mac (2026-12-15)**; not yet connected to a session |
| B4 | Where the privacy policy and support page are hosted (a public address) | owner: the site kit is ready (2026-12-09 PT, `PROJECT_OC_WEBSITE.md`; the pages are `site/privacy.html` and `site/support.html`, web + app); create the public repo and turn Pages on |
| B5 | Decide: does the Chad Pack ship in version 1 or stay hidden | owner |
| B6 | Keep the ElevenLabs plan's terms or receipt for the three tracks (Pursuit's two and the Home screen's "Midnight Grid"), and for Heat 5's shouted voices (made 2026-12-27 with Eleven v3, a released model, not a beta; one answer is missing: that it was on a paid plan: `owner-refs/audio/heat5-shout-2026-12-27/README.md`) | owner |
| B7 | AdMob account, payments profile (tax form, bank), the iOS app and one Rewarded ad unit; blocking controls (Teen, sensitive categories) and the consent messages (`PROJECT_OC_ADS.md` part 5) | owner |
| B8 | `app-ads.txt` on the root of the developer website named in App Store Connect | owner: needs the AdMob publisher id, then `npm run site -- --admob-pub=pub-…` (`PROJECT_OC_WEBSITE.md`); a domain root only |
| B9 | Decide: the Remove ads price ($2.99 proposed); whether to sell billboards to local sponsors; whether alcohol ads stay blocked | owner |

## Where "Ultra graphics sold separately" has to be said (2026-12-21)

Ultra is a paid add-on since 2026-12-21 (`PROJECT_OC_MONETIZATION.md`, the last section). Apple's rule 2.3.2 asks a listing
to say when something it shows has to be bought, and the same words are owed to anybody who sees an ad. What was made in Ultra:

| Where | Shows Ultra? | What it needs |
| --- | --- | --- |
| App Store screenshots taken in Ultra (`tests/store-screenshots.mjs`, `ios-app/store/screenshots/`, A14) | yes, every scene (the script takes them all with its `ULTRA` settings) | the script writes the line on every picture it takes in Ultra (2026-12-22). The 24 in the folder are from 2026-12-08 and don't have it: **retake them before any submission** (their menus are old too) |
| App Store preview videos, if cut from the trailers | yes | the line on the video, at least 3 seconds |
| Trailers T1 After Dark, T2 Heat 5, T3 Friday Night (`control/trailers-2026-12-21/*/captions.json`; all filmed with `quality: 'ultra'`) | yes | the line is in each `post.md` (2026-12-22). Still to do when each is cut: the same words on its end card |
| Older trailers (`tools/trailer/shots.mjs`, `control/trailer-v60-2026-12-14/`) | yes | the same line, if any is posted again |
| The store page's text (`ios-app/store/listing.md`) | in words | done: "Ultra graphics is sold separately" |
| The website's share picture (`site/og-image.jpg`, cropped from an App Store screenshot) | as its source | done: the line is on it (2026-12-22) |
| The mode pictures and the loading screen in the game (`src/ui/assets/banner-*.webp`, `loading-oc.webp`) | game art, composed | nothing: they name no graphics mode; the Ultra sheet beside them says what each mode is |
| The support page (`ios-app/pages/support.html`) | in words | done: names Ultra graphics as an optional item |
| The launch kit's "Nothing costs money" (`PROJECT_OC_LAUNCH_KIT.md`, seven places listed in `PROJECT_OC_MARKETING.md`) | in words | change when the store opens, as for every other item |
| Menu, garage and case pictures of cars | full quality for everybody | nothing: the add-on isn't needed to see them |

## C. Needs a Mac and the account

| # | Item | Status |
| --- | --- | --- |
| C1 | Build and sign in Xcode; run on real iPhones | needs a Mac |
| C2 | Frame rate, heat, memory and sound on real phones; fix what they show | needs a Mac |
| C3 | Apple's In-App Purchase wired to the seam (A5) and tested in the sandbox | needs a Mac |
| C4 | TestFlight round with the owner and friends | needs a Mac |
| C5 | Submit for review | needs a Mac |
| C6 | Install `@capacitor-community/admob@8.5.1`, set the app id and the rewarded and interstitial unit ids, Google's SKAdNetwork list; test ATT, UMP and a test rewarded ad on the phone; App Privacy "state 2" and "Contains ads" in App Store Connect | needs a Mac (and B7) |

## Rules that hold here

- The store stays in test mode until the owner says live. Nothing is sold before it exists in the game.
- Never sell power, credits or random rewards. Purchases are 13+; the Chad Pack is 18+.
- Ads (owner, 2026-12-09): the app only; billboards in Free Drive, an opt-in rewarded continue in Pursuit, Remove ads, and (owner,
  2026-12-23) one full-screen ad after every 5th finished run, on the results screen only, never for a buyer; ads never give credits, XP, score or driving. `PROJECT_OC_ADS.md`.
- Our own brands only. No claim the game cannot back (no live weather, no multiplayer).
