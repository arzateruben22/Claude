# Project OC: ads in the iPhone app

The owner (2026-12-09, ~11:10 AM PT): "Can we also work on ad implementation for both Free drive and pursuit whatever
feels the most appropriate while us having the potential of earning money for me on the side". Answers (~11:15 AM PT,
`owner-refs/DECISIONS.md`): billboards + opt-in, no pop-ups, Apple's tracking prompt with personalized ads for those who
allow it. The rule is CLAUDE.md "Ads"; the brief is `owner-refs/briefs/ads-2026-12-09.md`. Since 2026-12-23 there is also one
full-screen ad after every 5th finished run, on the results screen only (owner, "Yes"; section 1a). **No live ads exist yet:
every ad in the app is our own test ad.**
Branch `claude/pursuit-one`. Researched and written 2026-12-09 (Pacific).

## 1. What is built

**iPhone app build only** (`npm run build:ios`, `src/platform.ts` `IOS_APP`). The web game and the artifact show no
ad and load no ad code: every line in the shared code is behind the build-time constant, the ad layer is its own lazy
chunk (`src/ads/mount.tsx`, from `src/ui/App.tsx`), and the web builds' JavaScript is unchanged from before the ads
(`tests/web-build-diff.py`: entry and every chunk the same for the default, public and artifact builds, 2026-12-09).

| Piece | Where | Today |
| --- | --- | --- |
| The ad seam: one `AdProvider` (consent, tracking, init, rewarded load/show) and a `BoardSupply` for the billboards | `src/ads/provider.ts` | built |
| Test provider: labelled "Test ad", our own house creatives, no network, a 5 s rewarded "ad" with Skip | `src/ads/test-provider.ts` | used everywhere today |
| AdMob slot: `@capacitor-community/admob` **8.5.1** (npm, 2026-11-28; the Capacitor 8 line; 9.0.0 of 2026-12-02 needs Capacitor 9, and this app is pinned to 8.6.2). Rewarded and interstitial, `npa` for anyone without tracking/consent, max ad content rating Teen | `src/ads/admob.ts` | **stub**: plugin not installed, both ad unit ids TODO (needs the Mac and the owner's AdMob account) |
| Free Drive billboards: a 14.6 x 4.6 m steel monopole bulletin and a 9.6 x 3 m board on a concrete panel behind the barrier, placed by rule along the freeways | `src/ads/billboards.ts`, `src/ads/creatives.ts` | built; house ads only |
| Honest impression counting (IAB/MRC in-game rule), on the device | `billboards.ts` `measure()` | built |
| Pursuit's opt-in continue after the police stop you, once per run, "No thanks", off the leaderboard and bests, no earnings after | `src/ads/AdLayer.tsx`, `src/game/Game.ts` (IOS_APP blocks), `src/ads/hooks.ts` | built |
| The full-screen ad after every 5th finished run, on the results screen (section 1a) | `src/ads/fifth-run.ts` (the rule), `src/ads/results-ad.ts` (the moment), `test-provider.ts` (the test ad) | built; test ad only |
| "Remove ads" non-consumable | `src/store/catalog-app.ts` (app-only items), `src/store/iap.ts` (`com.topspeedoc.ultra.remove_ads`) | built; price TODO |
| Tracking: our pre-prompt once before the first ad request, then Google's consent (UMP) where required, then Apple's ATT prompt | `AdLayer.tsx` `answer()`, `admob.ts` | built; ATT/UMP calls go to the plugin once installed |
| Info.plist: `NSUserTrackingUsageDescription`, `GADApplicationIdentifier` (Google's sample id, TODO), `SKAdNetworkItems` (Google's `cstr6suwn9.skadnetwork`) | `ios-app/ios/App/App/Info.plist` | built; owner values TODO |

### The rules it keeps (CLAUDE.md)

- Ads never give credits, XP, score, grip or anything that changes driving. The continue is the only thing an ad does,
  and a continued run earns nothing from the continue on: `Game.ts` skips the profile's XP and credits, the progress
  (miles, Road Points, cash), story jobs, the leaderboard (`recordRun`), the personal best and the Fastest Minute /
  Best drift bests for it. The suite checks the XP and credits do not move.
- No app-open ads and no banners. The continue card is the player's choice after the run has stopped, with "No thanks"; it
  is never shown mid-run and never in Free Drive. The one full-screen ad (section 1a) only ever comes up on a results screen.
- Honest labels: every ad face carries "Test ad" (test provider) or "Ad", drawn by the compositor over the creative,
  never left to the creative; the continue card and the test ad carry the same tag.
- Our own brands: the house creatives are OC Ultra's own things (Founders Package, Remove ads, Pursuit, the OC Hypercar
  "earn it free: 400 miles + a 4:00 Heat 5 chase", the Rossini GT, Vega & Vinnie's). With Remove ads the boards show the game's own art
  (Orange County sunset, Crystal Cove, Saddleback, OC Ultra at night) with no label, because nothing is advertised.
- Remove ads does not buy a free continue: that would be selling power. With it the card is simply gone.
- Purchases stay 13+ and test mode: Remove ads goes through the same In-App Purchase seam (a stub until the Mac step).

### 1a. The full-screen ad after every 5th run (owner, 2026-12-23)

Asked "Do you want me to build an ad after every 5th run, shown only on the results screen, never in someone's first few runs,
and never for anyone who has bought something?", the owner said "Yes" (`owner-refs/DECISIONS.md`).

- **What counts:** a finished run that ends on the results screen in a scored mode: Pursuit and its Anaheim street chases, End
  drive included (it gives results). Free Drive never counts, nor do its trips, venues, the house or walking, nor a run left by
  Restart or Main menu. **Cops & Robbers does not count:** it has no results screen, only a small card over a Free Drive that
  goes on. The count is on the device (`ocu.ads.plays`); missing or broken storage reads as 0, so the wait starts again.
- **When:** at the 5th, then every 5th since the last one shown. One is made ready from the 4th on. The results are up for 1.5 s
  first; a tap, a key or a scroll in that time cancels it. No ad ready, cancelled, or a run with a rewarded continue ad:
  nothing is shown or said, and it stays due at the next results.
- **Who never sees it:** Remove Ads or the Club (`has('no-ads') || adFree()`), and anyone who has bought anything: any row in the
  store's ledger (`entitlements.ts` `list()`, which only purchases write) or any paid product, or paid gems, in the gem wallet
  (`wallet.ts`; a refunded one no longer counts). It is asked again at the moment itself, so a purchase counts at once. Cars earned by driving,
  gems found free, and owner or test unlocks are not purchases. A wallet that can't be read: no ad. In a live build a real purchase is also
  remembered on the device (`ocu.ads.bought`) the moment the store or the wallet shows it, whatever the count, so signing out does
  not bring the ads back (nor does a later refund on that device). Test purchases are never remembered.
- **The test ad:** one of our own cars on the game's own street (the menu's pictures), "Test ad", Close with a 5 s count, Escape, focus in
  and back, and a quiet "Remove ads" link to the Founders Package. The game's sound is off while it is up. It gives nothing.
- **Tests:** `tests/ads-fifth-run.mjs` (the rule, and the real `results-ad.ts` as a live build with a pretend account, node) and `tests/app-build.mjs --only=fifth` (the app build). Pictures:
  `control/ui/ads-fifth-run-2026-12-23/`.
- **Later, with AdMob:** its interstitial brings its own close button; our "Remove ads" link can't be put on it. What it might earn is
  not estimated here.

### Where the brief and CLAUDE.md met

Nothing in the brief broke a CLAUDE.md rule; three places needed a choice:
1. **The free continue with Remove ads**: the brief already said no; kept (no continue at all with Remove ads).
2. **Earnings after a continue**: CLAUDE.md says ads never give credits, XP or score. A continued chase that kept
   earning would be an ad giving credits, so a continued run earns nothing after the continue (the score on screen
   keeps counting for the player's eyes but goes nowhere: no board, no best, no cash).
3. **Commits**: CLAUDE.md says `claude/always-on`; this task was given branch `claude/pursuit-one` by the session that
   started it, so the work is there.

## 2. The billboards

**Placement** (`placeBoards`, worked out once from the network, 124 ms in the test browser; deterministic): on every
freeway carriageway longer than 1.5 km, the outer (right) side, every 650 m +-120 m, never closer than 450 m; never
within 200 m of a sign gantry (they stand 800 m and 260 m before an exit's sign), from 100 m before to 250 m after the
exit's sign, within 250 m of a junction (a ramp's gore), or within 14 m of any other road. Where the road has a barrier
at grade, half the spots take the wall-panel board (its face starts 5.2 m up, clear of a 4.7 m sound wall); otherwise
a pole board 7 m past the shoulder where the ground is within 3 m above / 14 m below the road. Faces turn 30 degrees in
toward the road, toward oncoming traffic. Measured (suite group `ads`, 2026-12-09): 383 boards (210 pole, 173 wall) on 746 km of freeway carriageway, one per
1.95 km (about one a minute at 70 mph); spacing median 1,107 m, minimum 450 m.

**Cost**: the boards within the draw distance (up to 24; 900 m on Low, 1,300 m Medium, 1,400 m High/Ultra) are merged
into two meshes, rebuilt only when that set changes (checked twice a second): one draw call for every frame and pole
(vertex colours), one for every face (one atlas). No shadows cast. Atlas 1024 x 640 (Low, Medium) or 2048 x 1280
(High, Ultra), 8 creatives of 3.2 : 1. Faces glow at night like lit bulletins (emissive by the sky's daylight). Measured
(2026-12-09, Low): one board near = 2 draw calls, 50 triangles; a full set of 24 = still 2 draw calls, 1,616 triangles
(1,568 frames, 48 faces), 4,800 vertices, merged in 3.3 ms; atlas 1024 x 640, 3.3 MB with mipmaps (2048 x 1280 at
High/Ultra).

**Impressions, honestly**: a face counts once per pass when, for one continuous second, at least 50 % of it is inside
the view, it covers at least 1.5 % of the screen, and it is seen at no more than 55 degrees off its face, in a Free
Drive under the player's control and not paused. Those are the IAB/MRC Intrinsic In-Game measurement thresholds
(IAB In-Game Advertising Measurement Guidelines v2.0, 2022; MRC interim guidance on in-game measurement, September 2021:
1.5 % screen, 55 degrees, 1 continuous second, 50 % visible). Not checked: whether a truck, an overpass, a hill or
the car's own pillars hide the board, so the count is an upper bound. Counts stay on the phone (`ocu.ads.impressions`).

**What the honest count shows** (measured in the test browser, 2026-12-09): a roadside board is small on a phone. In the 390 x 844 upright view a 14.6 m pole board reaches 1.5 % of the
screen only inside about 40 m, where it is already sliding out of the side of the view; sideways (844 x 390) it reaches
1.5 % at about 35 m. Measured: a parked view at 40 m, 1.7 % of the screen at 14 degrees, counts once; at 250 m
0.06 %; a pole board at 90 m is 0.43 % (chase), 110 m 0.38 % (cockpit); the wall board at 45 m 0.30 %. A minute of
Auto-drive at 65 mph on I-405 North (cockpit, 390 x 844 and 844 x 390; the test browser ran at about 10 fps, so 1.3 km
rather than 1.7) passed one board each time and counted **0** impressions. At 65 mph that is less than the one continuous second the rule asks for, so **most boards passed
at speed do not count**; boards count when the player is slow, stopped, or in traffic. This matters for selling them
(part 3): an advertiser or network that measures to the IAB standard will see few impressions per mile.

## 3. Who can pay for a billboard: the real options

**AdMob: no.** Google AdMob serves banner, interstitial, rewarded, rewarded interstitial, app open and native ads,
each shown by its own SDK view or, for native, from assets the app must lay out to Google's native policies. It has no
in-world 3D billboard format, and drawing AdMob ads onto 3D textures is not an AdMob format. So AdMob would pay only for the
Pursuit continue and the full-screen ad after every 5th run.

**Intrinsic in-game ad networks** (ads made for 3D surfaces, measured by their own SDKs):

| Network | What we found (2026-12-09) | Fit for this game |
| --- | --- | --- |
| Anzu | SDKs for game engines; web games through a 2025 partnership with the distributor Playgama, whose "Bridge SDK" covers Unity WebGL, Cocos and plain JavaScript ([Pocket Gamer.biz][anzu-pg], [GamesBeat][anzu-gb]). An earlier AdExchanger piece said Anzu then had no HTML5/WebGL SDK ([AdExchanger][adx]). No public revenue share or minimums found. Anzu's own case studies (Cooking Fever, Cooking Diary) are vendor-reported uplifts, not CPMs ([Pocket Gamer.biz][anzu-cf]). | The closest: our game is plain JavaScript + WebGL inside an iPhone web view. Whether Playgama's Bridge (made for web portals) can run inside a Capacitor app, or Anzu's iOS SDK can be used without Unity/Unreal, is the question to ask Anzu. |
| Admix | Its SDK and SSP work with Unity or Unreal ([Admix one-pager][admix]). No WebGL support found. | Not today. |
| Frameplay | Low-code / no-code for Unity, Unreal and Cocos ([AdExchanger][adx]). No WebGL support found. | Not today. |

None publish a minimum audience; expect them to want a few thousand daily players before they take a game. Absolute
intrinsic CPMs were not found in public sources (only vendor percentage uplifts), so no dollar estimate is given for
them below.

**Direct-sold local sponsors** (the practical first step): the owner sells one or more board faces to an Orange County
business for a flat monthly fee, paid directly (invoice or Stripe, outside the app: the sponsor is buying advertising,
not a digital item in the app, so In-App Purchase does not apply). The art goes in as a `Creative` (a canvas drawing or
an image) in `creatives.ts` under kind `'sponsor'`, labelled "Ad". Sell on what we can show: the board's look (the
`tests/out/ads/` shots), how many daily players, and the impression count, which today is counted on each phone only;
reporting it to the owner needs a small server endpoint (and a privacy-label line: part 6). A fair, honest pitch at
small scale is a flat fee for "your board on the 405 / the 55 for a month", not a CPM.

## 4. What it could earn: honest ranges

Assumptions, each a range, all US-heavy iOS players:
- **Rewarded eCPM** (what AdMob pays per 1,000 rewarded views): US iOS rewarded video is reported at about **$10 to
  $30**, most-cited figure **$19.63** (MAF's analysis, cited in 2026 benchmark posts) ([MonetizeMore][mm],
  [Playio benchmarks][playio], [MAF][maf]). These are vendor and ad-network blogs, not audited data. We take an
  *effective* $4 / $10 / $18 (low / mid / high) because most players will decline tracking (gaming ATT opt-in about
  39 % worldwide and 33 % in North America in Q1 2026, per a 2026 gaming app report via [Adjust][adjust] /
  [Playwire][playwire]; non-personalized ads pay less), not every request fills, and some players are outside the US.
- **Continue views per daily player per day**: 0.06 / 0.26 / 0.6. Built from: the share of players who play Pursuit
  and get busted (30 / 50 / 60 %), busted runs each (1 / 1.5 / 2), and how many say yes to the card (20 / 35 / 50 %;
  vendor guidance says 40 to 70 % of eligible players opt in to a well-placed rewarded offer, [Applixir][applixir];
  Unity's 2024 report has 36 to 38 % of players in some genres engaging with at least one rewarded ad,
  via [Voxbooster][vox]).
- **Remove ads** buyers see no ads, which lowers these slightly; not modelled.

**Rewarded continue (AdMob), per month** (DAU = daily players; month = 30 days; before tax):

| Daily players | Low | Mid | High |
| --- | --- | --- | --- |
| 100 | $0.72 | $7.80 | $32 |
| 1,000 | $7.20 | $78 | $324 |
| 10,000 | $72 | $780 | $3,240 |

(DAU x views x eCPM / 1000 x 30. AdMob pays monthly once the balance reaches the payment threshold, $100 for most
countries per Google's AdMob help as we know it: check it in the AdMob payments page; at 100 daily players that can take
a year or more.)

**Billboards**:
- AdMob: **$0** (no format).
- House ads: **$0** directly; they may sell Remove ads and store items (not estimated).
- An intrinsic network: **unknown** until one accepts the game (no public CPMs; see part 3).
- A direct local sponsor: whatever the owner can sell. As a sanity check only (not a source): at 1,000 daily players
  driving Free Drive about 10 minutes a day, and the counted impressions per minute we measured at cruising speed (0 in a
  minute at 65 mph; boards count only in slow traffic or when stopped), IAB-counted impressions would be well under one
  per player-minute: under 300,000 a month (the player-minutes), likely a small fraction of that (not measured in
  traffic); at local display CPMs of a few dollars that is at most hundreds, more likely tens, of dollars a
  month at 1,000 players. A flat $50 to $200 a month from a local business that
  likes the idea is a more realistic early deal than a CPM.

**Bottom line**: below about 1,000 daily players, ads are pocket money (single to low double digits of dollars a
month). Around 10,000 daily players the rewarded continue alone is plausibly hundreds of dollars a month, more with
good opt-in. Remove ads at $2.99 (proposed) is likely worth more per player than ads at small scale.

## 5. What the owner sets up, and the steps on the Mac

**The owner (no Mac needed):**
1. An AdMob account at admob.google.com with the same Google account the owner wants paid; the **payments profile**
   (name, address, tax info: a W-9 for a US person) and a bank account for payouts.
2. In AdMob: Apps > Add app > iOS (once the app is in App Store Connect, link it to the store listing). Note the
   **app id** (`ca-app-pub-…~…`) and create one **Rewarded** ad unit ("Pursuit continue") and one
   **Interstitial** ad unit ("Results, every 5th run"); note both **unit ids** (`ca-app-pub-…/…`).
3. **Blocking controls** in AdMob: max ad content rating T (Teen); block the sensitive categories listed in
   `ios-app/store/age-rating.md` (gambling, alcohol, dating and the rest). Alcohol is blocked although Vega & Vinnie's is
   a bar: our own V&V house ad shows no drink, and paid alcohol ads to a 13+ audience are not appropriate (owner can
   reverse).
4. **Privacy & messaging** in AdMob: create the GDPR (European regulations) and US state regulations messages
   (Google's UMP); optionally the IDFA explainer (our own pre-prompt already explains it; don't show two).
5. **app-ads.txt**: on the root of the developer website named in App Store Connect (the marketing or support URL's
   domain), a file `app-ads.txt` with the line AdMob gives, of the form
   `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`. Without it many buyers won't bid.
6. Decide the **Remove ads price** ($2.99 proposed) and whether **local sponsors** are wanted.

**On the Mac** (after `ios-app/README.md` steps 1 to 5):
1. `cd ios-app && npm install @capacitor-community/admob@8.5.1 && npx cap sync ios` (stay on 8.x while the app is on
   Capacitor 8). Check `npx cap ls` lists `@capacitor-community/admob`.
2. `ios/App/App/Info.plist`: replace `GADApplicationIdentifier` (now Google's sample id) with the owner's app id; paste
   Google's full `SKAdNetworkItems` list from the Google Mobile Ads iOS quick start over the single entry here.
3. `src/ads/admob.ts`: set `ADMOB_REWARDED_UNIT` and `ADMOB_INTERSTITIAL_UNIT` to the owner's unit ids. For a first test on the phone set
   `USE_GOOGLE_TEST_UNIT = true` (Google's published test unit), build, run, then set it back. Never tap real ads in
   testing: register the phone as a test device in AdMob.
4. Run on the phone: the pre-prompt, then iOS's "Allow tracking?"; Settings > Privacy & Security > Tracking shows the
   app. In Pursuit, get busted: the card, "Watch ad", a real (test) rewarded ad, the chase continues; "No thanks" ends
   the run. Finish five Pursuit runs: the full-screen (test) ad comes up on the fifth's results, and closing it
   goes back to them. Buy Remove ads in the StoreKit sandbox: the boards show art, the card is gone.
5. App Store Connect: App Privacy from `ios-app/store/privacy-label.md` (state 2), "Contains ads: Yes", the age
   rating from `age-rating.md`, the privacy policy (`ios-app/pages/privacy.html`) hosted with the date filled in.
6. Write what was seen in `PROJECT_OC_PROGRESS.md`.

## 6. Paperwork changed with this (2026-12-09)

`ios-app/store/privacy-label.md` (two states: test ads = Data Not Collected; AdMob = the table), `ios-app/pages/privacy.html`
(an Ads section), `ios-app/store/age-rating.md` (Advertising: Yes; Teen; blocked categories; the alcohol decision),
`ios-app/store/listing.md` (contains ads, review notes; the full-screen ad since 2026-12-23), `ios-app/store/products.md` (Remove ads),
`PROJECT_OC_APP_STORE.md` (A18 to A21, B7 to B9, C6), `PROJECT_OC_MONETIZATION.md` (rule 8 and the 90-day line).

## Sources (read 2026-12-09; the pages themselves could not be opened from this session's network, so figures are as
the search results quoted them)

[maf]: https://maf.ad/en/blog/rewarded-ads-stats/ "MAF, Rewarded Ads Unpacked: Performance Insights and What's Coming for 2026"
[mm]: https://www.monetizemore.com/blog/how-much-ad-revenue-can-apps-generate/ "MonetizeMore, How Much Ad Revenue Can Apps Really Make in 2026?"
[playio]: https://blog.playio.co/rewarded-ad-benchmarks-2026 "Playio, rewarded ad benchmarks 2026"
[adjust]: https://www.adjust.com/blog/att-opt-in-rates-2025 "Adjust, ATT opt-in rates"
[playwire]: https://www.playwire.com/blog/mobile-ad-privacy-changes-every-app-developer-must-know-att-consent-management-and-what-comes-next "Playwire, ATT consent management (cites Adjust Mobile App Trends 2026: 38 % global opt-in, Q1 2026)"
[applixir]: https://www.applixir.com/?p=4289 "Applixir, rewarded placement guidance 2026"
[vox]: https://voxbooster.com/blog/rewarded-video-ads-mobile-games-statistics-2026 "Voxbooster, rewarded video statistics 2026 (citing Unity's 2024 report)"
[anzu-pg]: https://www.pocketgamer.biz/anzu-partners-with-playgama-to-bring-intrinsic-in-game-ads-to-web-games "Pocket Gamer.biz, Anzu partners with Playgama"
[anzu-gb]: https://gamesbeat.com/playgama-and-anzu-bring-real-world-ads-to-web-games/ "GamesBeat, Playgama and Anzu bring real-world ads to Web games"
[anzu-cf]: https://www.pocketgamer.biz/news/81367/in-game-ads-by-anzuio-triple-cooking-fevers-arpdau/ "Pocket Gamer.biz, Anzu and Cooking Fever"
[adx]: https://adexchanger.com/gaming/the-in-game-ad-market-is-expanding-one-sdk-at-a-time "AdExchanger, the in-game ad market is expanding one SDK at a time"
[admix]: https://query.prod.cms.rt.microsoft.com/cms/api/am/binary/RWyCCv "Admix one-pager (Microsoft-hosted PDF)"
- IAB, In-Game Advertising Measurement Guidelines v2.0 (2022): https://www.iab.com/wp-content/uploads/2022/08/In-Game-Advertising-Measurment-Guidelines_08.31.2022.pdf
- MRC, Interim Guidance on In-Game Measurement (September 2021): https://www.mediaratingcouncil.org/sites/default/files/News/General-Announcements/0992021%20MRC%20Interim%20Guidance%20on%20In-Game%20Measurement%20FINAL.pdf
- Google, App Store data disclosure for the Google Mobile Ads SDK (iOS): https://developers.google.com/admob/ios/privacy/data-disclosure
- `@capacitor-community/admob` versions: `npm view @capacitor-community/admob` (8.5.1 on 2026-11-28; 9.0.0 on 2026-12-02, peer `@capacitor/core >= 9`), its 8.5.1 `definitions.d.ts` read for the calls `admob.ts` makes.
