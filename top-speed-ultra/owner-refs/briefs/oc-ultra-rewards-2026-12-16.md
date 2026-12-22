# Brief: the OC Ultra Master package (rewards, wardrobe, garage) · owner 2026-12-16 ~1 PM PT

Owner: "Analyze and apply and let's have ChatGPT run this so lmk what to send when it's ready" with six zips
(`OC_Ultra_01_Prompt_and_Rewards` … `06_Design_History`). Saved whole, merged into one tree, at
`owner-refs/oc-ultra-master-2026-12-16/OC_Ultra_Master/` (212 files, 178 MB; every file matches its `SHA256SUMS`).
The package is reference material: it is not imported by the game and none of it ships as-is.

## What the package is

- **`CLAUDE_MASTER_PROMPT.md`** (the active brief; `history/` is inactive) asks for one cosmetic economy and three
  features:
  - **Rewards:**
    - **Ultra Gems**, earned (about 300 free per 4 weeks) or bought: 100 for $0.99 up to 14,000 for $99.99.
    - **Style Credits**, from duplicates once a rarity is complete, to choose a case item outright.
    - **Ten weekly goals**: 3 goals give an After Hours Case and a style milestone, 5 give 25 gems, 6 give another
      case and milestone.
    - **Style projects**: each milestone takes 100 gems off one pinned item.
    - **After Hours Cases**: the package has them earned only, never sold (overruled by the owner; see "The business
      model" below). Odds are 60/30/9/1. There's a guaranteed Epic or better every 8 cases and an Ultra every 24, with
      no useless duplicates.
    - **A gem catalog** (plate 100, … Midnight Chrome 500, … Yacht party theme 2,500).
    - **The Ultra Pass**: a one-time $9.99 for 28 days, 30 levels, no auto-renewal and no random prizes.
    - **Crew Arrival**: a skippable group arrival at Vega & Vinnie's.
  - **Wardrobe:**
    - Six outfits for the **eight existing cast rigs** (Mateo, Jas, Chad, Chadaline, Kate, Marcus, Leila, Danny).
    - **Black Crown** is one unlock with two fits. Classic is Mateo's, with the floating onyx crown (`black-crown.glb`).
      Muse is Jas's, with a ruby dress and a bow with a fixed crown pin (`muse-bow.glb`).
  - **Garage:**
    - **Aurora**, a moving pearl wrap on painted panels only.
    - **OC Vespera**, a black-cherry two-seater look. You earn it once by owning both Ultra items (Black Crown and
      Aurora).
    - **OC Monarch** (hover SUV) and **OC Halo** (hover coupe), private preview only: never sold, never in a case. The
      lift is cosmetic: no change to handling, collision or the camera.
- **Reference code** under `system/` (cases, progression, wardrobe, aurora, vespera, hover, crown, demo bridge) comes
  with tests, plus `verify.mjs` (Node 24). It is example behaviour to port, not a module to import.
- **Art:**
  - The rarity card frames, badges and meters as SVG and PNG.
  - Currency and case art, outfit sheets and cards, the Vespera exterior and cabin, the hover cards and scenes.
  - A 0.8 MB Black Crown reveal video.

## How it maps onto this game

| Package | This game today | Decision (default until the owner says otherwise) |
| --- | --- | --- |
| OC Cash | cash (shown as credits), earned driving (`profile.ts`) | the same wallet; never sold; gems never become cash |
| Reputation | XP and level (`profile.ts`), Road Points (`progress.ts`) | the existing ones; nothing new |
| Ultra Gems | none (the house plan proposed gems) | **the game's one premium currency, for cosmetics and cases anywhere** (replaces "only in the house") |
| After Hours Cases | none (the house plan proposed chests) | **earned and bought** (owner ~1:12 PM PT, overrules the package): see "The business model" |
| Style Credits | none | new, earned only, case collection only; never called just "credits" in the UI (credits = cash) |
| Weekly goals: "bartender shift", "marketing job", crews, needs | the game has no jobs, needs or crews | goals map to **real events**: active miles, a clean drive, Pursuit Heat and escapes, a freeway exit to a venue, visiting Diamond Boulevard / Vega & Vinnie's, darts and pool, talking with a guest (round 7C), new Anaheim streets (round 7B), Photo Mode |
| Server-authoritative wallet | local saves (`progress.ts`, `profile.ts`); Supabase built but not live (`server/`) | a **local-first ledger with a server-ready adapter** (the package allows it); real money stays off until authoritative persistence is live |
| Gem packs and the Ultra Pass | the store in test mode (`src/store/`); Apple IAP pending the owner's Paid Apps agreement | in the catalog **test mode / sandbox only**; 13+; Apple IAP in the iPhone app; nothing sold before it exists |
| The gem catalog | Some items have nothing in the game to work on yet: the penthouse, the party themes, the phone theme | an item is `available:false` until its feature works end to end; nothing pre-sold |
| "Never sell performance vehicles" | the owner's two exceptions: the OC Hypercar Founder Edition and the Rovente (two-tune rule) | **kept as they are**; write the package's "equitable migration proposal" as a document only; change nothing |
| Crew Arrival with consenting friends | multiplayer is roadmap only | **solo**, with the game's own cast as the crew (their cars, their outfits); the friends version waits for multiplayer; no claim that it exists |
| The house's crates, cards and gem crates (`PROJECT_OC_HOUSE.md`, paused, unmerged) | the economy core, screens and card art are on local branches, paused at the usage cap | **one economy**: the house's crates are After Hours Cases, earned and bought for gems with the same guardrails; the house plan's separate gem crates (its slice 7) fold into them; the house's decor cards join the case pools and the catalog later. When the house resumes, revise `PROJECT_OC_HOUSE.md` to fit. Codex builds no second currency |
| Hover prototypes | none | owner test build only (the artifact's owner mode); absent from the public and iOS builds |

## Things to fix on the way in

- **Our own brands.**
  - Monarch's and Halo's concept grilles read as a real luxury maker's tall slatted grille. Give the game's models
    our own grille and badge (the "OC" script is fine).
  - Some card illustrations have a black supercar in the background that resembles a real brand's car. Don't ship
    those backgrounds. Render cards from the game's own cars and cast, or crop.
- **File size.**
  - The single-file game is 14.2 MB of the artifact's 16 MiB cap, and the package's PNGs are 1–3 MB each.
  - Ship compressed WebP at display size, with at most 1.2 MB added inline in total.
  - The video is not shipped; the reveal is built in code (840 ms plates, 360 ms glint).
  - The GLBs (44 KB and 92 KB) are fine.
- **The package stays out of shipped assets.** Port what is needed into `src/`; nothing imports from `owner-refs/`.
- **Saves.** Every existing save, purchase, cash balance, Founders entitlement and paint keeps working (migration
  tests).
- **Odds and fairness.**
  - The exact next-case odds and both guarantee counters are shown before every open and every case purchase.
  - Odds never depend on spending.
  - No fake near-misses and reduced motion is honoured. After a reveal, "open another" may show only if the player
    has a case; "buy cases" is a plain shop button, not a pop-up.

## The business model (owner ~1:12 PM PT: "the whole point of a game is to be profitable")

The package's line 156 forbids selling cases for cash or gems. The owner overruled it: the game is a business.
Every way the game makes money, test mode until the owner says live:

| Lever | What | Status |
| --- | --- | --- |
| Gem packs | $0.99/100 … $99.99/14,000 (package); a first-purchase bonus allowed | round 8A, sandbox |
| **Paid After Hours Cases** | 150 gems each, 10 for 1,350 (TODO owner); same odds and guarantee counter as earned ones | round 8A, sandbox |
| Ultra Pass | $9.99 for 28 days, 30 levels; a new season every 4 weeks | round 8A, sandbox |
| Gem catalog and bundles | plates, wraps, outfits, themes; a rotating featured shelf; bundles at a discount | round 8A; each item gated on its feature existing |
| Style projects | finish a pinned item early with gems | round 8A |
| Direct price on every case item | the FTC's expectation and a second sale path for players who want one item | round 8A |
| Paid cars, colours + Remove ads | Chad Pack $12.99, OC Hypercar $9.99, colours + Remove ads $4.99 | live in test mode |
| Ads and sponsors | billboards, the rewarded Pursuit continue, Lumevina, steveeeyyy, Bite Club | built; AdMob IDs pending |
| Starter pack (owner ~1:20 PM PT) | one-time $2.99: 500 gems, an exclusive wrap, one case (TODO owner) | round 8A |
| OC Ultra Club (owner ~1:20 PM PT) | $4.99 a month through Apple: 40 gems a day on sign-in, no ads while subscribed, a monthly club wrap kept after cancelling (TODO owner) | round 8A (offer), 8D (subscription) |
| Accounts, cloud save, server ledger | Sign in with Apple; gems, cases, pass and items kept on the server; App Store purchases verified there | round 8D; on when the owner creates the Supabase project |
| Showing off | profile card shared by link, Photo Mode share card, leaderboards showing cars and wraps, a garage showroom | round 8E, through 8D's server |
| Analytics | retention and the store funnel, first-party and private | round 8D |

Paid cases' guardrails (what keeps them on the App Store and out of trouble):
- Before every case purchase and open: the exact odds, both guarantee counters, the real-money cost, and the most it
  can take to reach the next guarantee (App Store guideline 3.1.1 requires the odds before purchase).
- **Superseded 2026-12-21:** the owner set paid cases to **13+** ("13+ for paid cases"), with a parent's or guardian's
  yes under 18; US only and off in Belgium as before. The 18+ line below is history.
- **18 and over** for case purchases: the player gives their age at the first case purchase (Apple's age-range
  signal where available). Younger players earn cases free and buy everything else. Brazil's law 15.211 bars paid
  loot boxes for under-18s (in force March 2026); the FTC's January 2025 order against Genshin Impact's maker barred
  loot-box sales to under-16s without a parent's consent and required a direct way to buy case items. The owner can
  choose 16+ with a parent's OK later.
- Off in Belgium (paid loot boxes are illegal there); a region switch in config for any other.
- Prizes are cosmetics, Style Credits or cash (credits); never gems and never anything cashable, tradeable or
  giftable. Odds never change with spending, and no paid odds boosts on a case.
- A spending history the player can see; gem prices always show their real-money value.

## Rules that win over the package (`CLAUDE.md`)

Store test mode until the owner says live; never sell power, credits or odds boosts; paid cases only with the
guardrails above (18+, off in Belgium); other purchases 13+; our own brands;
honest claims (multiplayer roadmap only); original or licensed audio (the exhaust sound sets included); nothing sold
before it exists; the map attribution stays.

## The round for ChatGPT (Codex): round 8, five PRs into `claude/pursuit-one` (8D and 8E added ~1:20 PM PT)

- **8A Rewards:**
  - The ledger (gems, Style Credits, milestones) and the weekly goals on real events.
  - Style projects.
  - After Hours Cases, earned and bought for gems, with the guarantee schedule, Style Credits, the odds sheet, the
    reveal, the 18+ case-purchase gate and the Belgium switch.
  - The gem catalog with availability gates, the gem packs and the California Nights pass. All in sandbox.
  - A free-path simulation test and the package's `system/cases` and `system/progression` tests ported.
- **8B Wardrobe:**
  - The six outfits fitted to the eight cast rigs at every graphics setting.
  - Black Crown Classic and Muse under one key (`aurora_shift_set`), with the crown and bow models and their reveals.
  - Preview, equip, remove and defaults, plus legacy-save migration.
- **8C Garage:**
  - The Aurora wrap (one material sweep, still fallback).
  - The OC Vespera appearance on an earnable two-seater, granted once.
  - Monarch, then Halo, as private hover previews: exterior lift only, stock look in first person, Pursuit and tight
    spots.
  - Solo Crew Arrival at Vega & Vinnie's.
- **8D Accounts and cloud:**
  - Sign in with Apple (and the web sign-in), cloud save, the server-authoritative ledger (gems, cases, the pass,
    entitlements) on the Supabase setup in `server/`, with row-level security; the local ledger stays the offline
    fallback and the only one until the owner connects the project.
  - StoreKit products: consumable gem packs, the non-consumable starter pack, the auto-renewing club
    (`ios-app/store/products.md`, `src/store/iap.ts`'s bridge contract); App Store purchases verified on the server
    (App Store Server API or notifications); restore.
  - First-party analytics: retention (day 1, 7, 30) and the store funnel; no third-party trackers; the App Store
    privacy label updated (`ios-app/store/privacy-label.md`).
  - No keys or secrets in the repo.
- **8E Showcase:**
  - A profile card (cars, wraps, outfits, badges) shared by link; a Photo Mode share card carrying the game's link.
  - Leaderboard entries show the car and wrap; a garage showroom.
  - Through 8D's server; no claim of live multiplayer.

Each PR proves itself with:
- its own tests;
- `node verify.mjs` in the package (Node 24);
- the regression groups it touches;
- before/after frames at 375 and 1440 on Retro and Ultra;
- the GPU memory check;
- the single-file size.

Our QC: the regression groups, the venue checks, the phone memory budget, the artifact size, a look at every frame.
Then merge and publish under the standing go (test mode).

## Placeholders (TODO, the owner's)

Gem pack prices, the case price (150 gems, 10 for 1,350), the Ultra Pass price and its themes are proposals; App Store Connect products need the
Paid Apps agreement first; the US-only launch for paid gems is this brief's default.
