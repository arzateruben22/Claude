# The App Privacy label: our answers (A11, updated for ads 2026-12-09)

App Store Connect > the app > App Privacy. Written from the code of the app build, not from intentions. Apple's
question is about data **collected**: sent off the device to us or to a third party in a way we or they can read it
and keep it longer than needed to serve the request. Data kept only on the device is not "collected". Third-party
SDKs count: what Google's AdMob SDK collects goes on OUR label.

## Connected sandbox and connected release builds · December 16, 2026

The offline answers below apply only with cloud disabled. An account-enabled build collects data even with the test ad provider. Treat all items in this table as **linked to the user**, **no tracking**, and first-party processing via Supabase. Add the ad SDK answers separately only if that SDK ships. The current default has no connected project or third-party analytics SDK.

| App Store Connect category | What leaves the device | Purpose |
| --- | --- | --- |
| Contact Info · Email Address | Sign-in email or Apple relay address held by Supabase Auth | App functionality |
| Identifiers · User ID | Auth user UUID and Apple account binding | App functionality, analytics when opted in |
| Purchases · Purchase History | Verified sandbox transaction references, entitlement history, renewals and refunds | App functionality |
| User Content · Gameplay Content | Manually backed up profile, progress, credits, vehicles and settings. Published collection and leaderboard only after explicit sharing | App functionality |
| User Content · Other User Content | Custom driver name in the private backup | App functionality |
| Other Data | Age band and storefront eligibility for checkout, with no date of birth stored | App functionality |
| Usage Data · Product Interaction | Optional participation days, store visits, product reviews, confirmations and cancellations | Analytics |

First-party measurement is off by default. Turning it off stops new events. Each account contributes once a day per stage and product. No contacts, GPS, advertising IDs, device fingerprints, raw messages, payment card details or cross-app profiles enter these metrics. Day 1, 7 and 30 are measured from the first opted-in day. Test funnel completions do not establish revenue. Shared photo exports use the system share sheet and stay local until the player sends them.

The customer-facing draft is `ios-app/pages/privacy.html`. It covers offline and connected sandbox builds.
Before enabling accounts for testers, supply the support contact, legal entity and effective date, review actual provider logs and retention with the owner, deploy the current privacy notice and deletion flow, and confirm the policy URL, support contact, regional rules, Kids Category settings and Apple privacy manifest. This checklist describes the implemented sandbox. It does not certify App Review readiness.


## Offline state 1 · the app build today (test ads, no AdMob plugin): **Data Not Collected**

The ads are the built-in test provider (`src/ads/test-provider.ts`, labelled "Test ad"): no SDK, no network.
`tests/app-build.mjs` group `ads` checks that no request leaves the page in the pre-prompt, the Free Drive boards, the
continue card and the test ad; group `fifth` does the same for the full-screen test ad after every fifth run. The tracking pre-prompt still runs, but with no plugin there is nothing to ask: the
answer saved is "unavailable" and nothing is personalized. If version 1 ships like this, the answer is **No, we don't
collect data** and "Does this app track?" is **No** (then take `NSUserTrackingUsageDescription` and the AdMob keys out of
`Info.plist`, or Apple may ask why they are there).

## Offline state 2 · with Google AdMob wired (PROJECT_OC_ADS.md part 5): the answers

Source: Google's "App Store data disclosure" page for the Google Mobile Ads SDK on iOS
(developers.google.com/admob/ios/privacy/data-disclosure). That page could not be opened from this session (network
blocked); the data types below are what Google lists as found by search on 2026-12-09 (IP address, crash logs,
performance data, device ID, advertising data, product interaction). **Re-read Google's page and the SDK's privacy
manifest (`PrivacyInfo.xcprivacy`, in the SDK since 11.2.0) on the day of submission and copy them exactly**; Google
says the app developer is responsible for the label.

"Do you or your third-party partners collect data from this app?" **Yes.**

| Apple's data type | Collected by | Linked to the user? | Used for tracking? | Purposes to tick |
| --- | --- | --- | --- | --- |
| Location > Coarse Location (from the IP address) | Google Mobile Ads SDK | No | **Yes** | Third-Party Advertising, Analytics |
| Identifiers > Device ID (the IDFA, only with tracking allowed; also the IDFV) | Google Mobile Ads SDK | No | **Yes** | Third-Party Advertising, Analytics |
| Usage Data > Product Interaction (taps, how the ad was watched) | Google Mobile Ads SDK | No | **Yes** | Third-Party Advertising, Analytics |
| Usage Data > Advertising Data (which ads were shown) | Google Mobile Ads SDK | No | **Yes** | Third-Party Advertising, Analytics |
| Diagnostics > Crash Data | Google Mobile Ads SDK | No | No | Analytics, App Functionality |
| Diagnostics > Performance Data | Google Mobile Ads SDK | No | No | Analytics, App Functionality |
| Diagnostics > Other Diagnostic Data | Google Mobile Ads SDK | No | No | Analytics, App Functionality |

"Linked to the user": we have no account, so nothing is linked by us; Google may link data to the advertising ID it
gets with tracking allowed. If Google's page says "linked", follow Google's page.

"Does this app track?" **Yes** (data used for third-party advertising with tracking allowed). So the app must ask with
App Tracking Transparency before the first ad request: it does (`src/ads/AdLayer.tsx`, our pre-prompt then
`requestTrackingAuthorization()`), and `Info.plist` carries `NSUserTrackingUsageDescription`. Anyone who declines gets
non-personalized ad requests (`npa: true`, `src/ads/admob.ts`).

What does **not** change: the billboards. They show our own house creatives (or a local sponsor's picture we put in
the app); their impression count stays on the phone (`ocu.ads.impressions`). If a sponsor's report is ever sent to a
server, add **Usage Data > Advertising Data** (App Functionality / Analytics, not linked, not tracking) for it.
An intrinsic in-game ad network (Anzu, Admix, Frameplay) would bring its own SDK and its own list: re-do this table.

## Additional offline-only answers

| Where in the code | What it does | Leaves the device? |
| --- | --- | --- |
| Every `fetch` in `src/` | Pursuit's music is a `data:` URI inside the page; the store's fetches run only in a web build in live mode | **No** |
| Fonts | Inside the page | **No** |
| `src/store/account.ts` | The age answer, kept as "13 or over" or not (never the date) | No |
| `src/store/entitlements.ts`, `src/store/iap.ts` | What the Apple ID owns (Remove ads included), as StoreKit reports it | No |
| `src/game/profile.ts`, settings, bests, runs, progress | The game save | No |
| `src/ads/` | The tracking answer (`ocu.ads.consent`), the boards' impression count (`ocu.ads.impressions`), the finished runs since the last full-screen ad (`ocu.ads.plays`) and whether anything was bought (`ocu.ads.bought`) | No (the AdMob SDK's own collection is the table above) |
| `src/ui/feedback.ts` | A feedback report the player copies or shares themselves | No |
| `src/net/` | Owner-mode test only; never loads in the app build | No |
| Location | The game never asks for the phone's location | — |

Purchases (Remove ads and the rest) are processed by Apple and kept on the device: no "Purchase History" unless we send
it to our own server. The privacy policy (`../pages/privacy.html`) says the same and must change with this file.
