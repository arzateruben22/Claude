# The Orangewood Studio: house progression and economy (fairness-and-compliance-first design)

Design for OC Ultra (Top Speed OC: Ultra), written 2026-12-16 (PT) on Opus for the owner's house brief
(`owner-refs/briefs/house-2026-12-16.md`, his words in `owner-refs/DECISIONS.md` 2026-12-16 ~5:30 AM PT). One of three
independent designs; a Fable adversarial review of the economy comes before anything is sold. Everything here is
written to be checked: every number is in one table, the free path is simulated by a script anyone can rerun
(`fairness_sim.py`, results in `fairness_sim_results.md`, both beside this file), and every legal claim carries the
URL that was checked and how (section 13). Nothing here is legal advice; section 13 says plainly what could not be
verified from this machine.

**The angle.** Start from the hard rules and the law, then build the most engaging house-and-chests loop that is clean
in every place the game could ship, with per-storefront switches and kid-safe defaults. Where the law is unsettled or
only proposed (the EU's Digital Fairness Act, the UK's updated principles due January 2027), take the stricter
reading when it costs little.

---

## 0. The short version

- **One house, the Orangewood Studio** (`src/game/homes.ts`: "a one-room studio over a tyre shop, two blocks from
  Diamond Boulevard"). You get the keys free by driving there, parking and walking in. It grows through **12 house
  levels** (the Town Hall), from one room to a lit-up **Landmark** on Diamond Boulevard. Each level needs **Renown**
  (from your card collection), **cash** (earned by driving, as today), a **Road gate** (miles, Pursuit, venues: things
  only playing does) and a real-time **build**.
- **Cards** are looks and house things only: decor, liveries, dash and plate pieces, on-foot outfits, emotes and house
  features. Never anything that changes how a car drives or scores. 120 founding cards in 10 collections; duplicates
  level a card from 1 to 5 (**Gold Leaf**); a Gold Leaf card leaves the pool, so no duplicate is ever wasted.
- **Crates** (our word for chests) come free from driving (Road Points), Pursuit, venues, daily goals and the weekly
  challenge. They sit in 2 to 4 slots plus a porch and unlock one at a time in real time; nothing earned is ever lost
  to a full slot. Odds are shown for every crate, free or paid, before it is opened or bought.
- **Gems** are the one paid currency: **1 gem is about 1 cent at every pack size** (100 for $0.99 up to 2,000 for
  $19.99), no bonus gems, never expire, Apple In-App Purchase in the iPhone app only. Free players earn about 13 to 51
  gems a week from play, plus about 2,170 from one-off milestones. Gems buy: the **Card Counter** (a card you choose,
  no chance), **finishing timers**, the **Second Bay**, and, for adults where the law allows, the **Chest Shop**
  (better-odds crates). Gems never buy cash, XP, Road Points, miles, a Road gate or anything a car does.
- **Fair-value rule** (tested): every Chest Shop crate's average contents, priced at the Card Counter, is within 5 % of
  its gem price. Gambling is never the better deal on average; the Counter is the efficient way to finish.
- **Kid-safe by default.** Random crates for gems, and paying to skip a timer, are **18+ everywhere**. Players 13 to 17
  may buy gems (parent's yes, $10 a month by default, $20 at most) and spend them only on things with no chance in
  them. Under 13: no purchases. Unknown age is treated as under 18.
- **Regional switches** by the App Store storefront: the Chest Shop is off in Belgium, Brazil and Japan (and anywhere
  not on the reviewed list); Korea waits for its own review; the web build sells no gems at all.
- **The top**: **Gold Leaf Landmark**, house level 12 with all 120 founding cards at Gold Leaf. Simulated (200 runs a
  row): an engaged free player (45 minutes, 6 days a week) gets there in about **42 weeks** (Landmark itself in about
  23); $9.99 a month makes it **7 % sooner if spent on Chest Shop crates and 26 % sooner at the Card Counter** (39 or 31
  weeks); no amount of money gets an engaged player there before about **19 weeks**, because cash, miles and the venues
  can only be earned by playing. A casual player (3 days a week) takes about 2.9 years free; a devoted one about 23
  weeks. Section 9 has the table and the script to rerun it.

---

## 1. The hard rules, and where each one lives in this design

| Rule (source) | What it means here | Where it is enforced |
| --- | --- | --- |
| Never sell power (CLAUDE.md) | No card, crate, gem use or house level changes a car's `SPEC`, grip, tune, ability, score, XP, credits or Road Points. Card kinds are a closed list (4.1); no kind has a driving parameter | `house/cards.json` schema check; test `house-no-power` scans every card for driving fields |
| Never sell credits (CLAUDE.md) | Gems never become cash. Crates never contain cash. Nothing the Chest Shop or Counter sells is also sold for cash (the two catalogues are disjoint), so gems can't stand in for cash either | test `house-no-cash` (crate tables, Counter, cash cosmetics disjoint) |
| Chests and gems only in the house (CLAUDE.md 2026-12-16) | Crates and gems exist only in the house screens. The driving HUD, the goals panel, Founders' Road and the Store's existing items show no gem price and no crate | copy test `house-copy` |
| Odds before every chest purchase (App Store 3.1.1) | The odds sheet (6.6) is on the purchase screen, not behind a link, for every crate; free crates show it too | UI test: Buy is not reachable without the sheet rendered |
| Gems through Apple IAP in the iPhone app (3.1.1) | Consumable products `com.topspeedoc.ultra.gems_*`; the web build sells no gems | `store:check` rule: gem skus only in `catalog-app.ts` |
| Real-money cost beside every gem price (owner; EU CPC principle 1; FTC Genshin order) | "300 gems · about $2.97" everywhere a gem price shows, from the 100-gem pack's own StoreKit price | copy test: every rendered gem price has a money twin |
| Paid chests off where banned | Storefront switch table (8.2); unknown storefront fails closed | `house-policy` tests |
| The top reachable free (owner) | Every card has a no-chance route (free crates, the Counter with earned gems); every house gate is earnable; the sim proves the time (9) | `tests/house-sim.mjs` bounds |
| Purchases 13+ (CLAUDE.md) | Gem packs 13+; random crates and timer skips 18+ (stricter, 8.1) | `house-policy` tests |
| Honest claims; multiplayer is roadmap only | Social is the game's own people, labelled simulated (10); no "friends", "players online" or "X opened this today" | copy test |
| Our own brands, original art | Every card name and design is ours; real freeway shields are public road signs already in the game; no real business, team or product | card review list (4.4) |
| Test mode until the owner says live | The gem wallet runs on test gems (labelled TEST) until live; the app's StoreKit bridge is the existing stub (`iap.ts` `NOT_CONNECTED`) | `CONFIG.live` gate in `gems.ts` |
| Nothing sold before it exists | Gem packs only in a build that has the house and the Counter; the Chest Shop opens only when all 120 founding cards are built (so the top it sells toward exists) | `saleState` for gem skus; `house-policy` `shopReady` |
| Ads never give anything (CLAUDE.md Ads) | No ad opens, speeds or gives a crate or gems; an ad-continued Pursuit run earns no Lockbox; billboards never advertise gems or crates | test in the `ads` group |

---

## 2. The law and the platform, as checked on 2026-12-16 (summary; sources in 13)

| Where | What applies | What this design does |
| --- | --- | --- |
| Apple, everywhere | 3.1.1: "Apps offering 'loot boxes' or other mechanisms that provide randomized virtual items for purchase must disclose the odds of receiving each type of item to customers prior to purchase." Purchased in-game currencies "may not expire". Gifts refundable only to the purchaser (read directly) | Odds sheet on every crate; gems never expire; no gifting in v1 |
| Apple age rating | The questionnaire has a **Loot Boxes** item ("Virtual containers that provide players with randomized virtual items for purchase"): **9+** by default and **16+ in Australia** (read directly). Updated questionnaire required since Jan 31, 2026; social-media questions added July 2026 | Answer Loot Boxes **Yes** once the Chest Shop ships anywhere: the app stays 13+ (the alcohol references already set that, `ios-app/store/age-rating.md`) and shows **16+ in Australia** |
| United States, FTC | The Genshin Impact settlement (Cognosphere, Jan 17, 2025, $20 million): no loot boxes to under-16s without a parent's consent; disclose loot box odds and the **real-money cost** of virtual currency; loot boxes sold for currency must also be buyable directly for money; COPPA for under-13s (through search results; ftc.gov could not be opened; whether the court entered the order was not confirmed) | 18+ for random crates (stricter than 16); real-money twin on every gem price; every Chest Shop crate has a one-step "Buy with Apple" at the exact pack price; no data from under-13s |
| United States, COPPA | Amended rule in force June 23, 2025; compliance by April 22, 2026; age screens must be neutral (no default age, no hint) | The existing neutral birth month/year question (`account.ts`), extended to brackets; nothing collected before it |
| US states | Texas SB 2420 applies to new Apple Accounts since June 4, 2026 (parental consent for minors' IAP via Family Sharing; Declared Age Range API); Utah and Louisiana app-store laws in 2026; California AB 1043 age signals from Jan 1, 2027; New York loot-box/ads bills pending (status not confirmed) | Read Apple's Declared Age Range first (8.1); purchases go through Apple's consent flows; no state-specific loot box law found in force |
| Belgium | Gaming Commission (2018): paid loot boxes are illegal games of chance; enforcement admitted difficult (2024); an Antwerp court (LS v Apple, 2025) treated them as likely unlawful | Chest Shop off; paying to open a crate early off |
| Netherlands | Raad van State, 9 March 2022: FIFA packs not a game of chance; the regulator's line is that items **tradeable outside the game** make it gambling | Cards can never be traded, sold or transferred; Chest Shop on for 18+ |
| United Kingdom | Industry principles (July 2023, not law): no paid loot boxes for under-18s without a parent's consent, technical controls, clear odds. Royal Society (May 2025) found wide non-compliance; DCMS four-point plan (Dec 2026), Ukie's updated principles due late January 2027; legislation if progress falls short | 18+ for random crates; odds in plain words; spending controls; re-check in February 2027 |
| EU | CPC Network key principles on in-game virtual currencies (21 March 2025, not binding): clear real-money prices, no confusing currency layers, respect vulnerable players. **Digital Fairness Act proposal** COM(2026) 1100 (11 Nov 2026, not law): real-money value of anything bought with paid currency (Art. 14), paid variable rewards banned for minors (Art. 15), pay-to-win and pay-to-progress barred for minors (Art. 16), paid currency off by default for minors | One paid currency at a flat 1 cent; real-money twin; random crates and timer skips 18+ already; a ready switch `euMinorGemsOff` turns gem packs off by default for EU minors if adopted |
| PEGI (Google Play via IARC, if Android ever ships) | Games submitted since June 2026 with paid random items are PEGI 16 (18 for social casino) | Note for an Android build; the iPhone app is rated by Apple |
| Brazil | ECA Digital (Lei 15.211/2025, art. 20) and Decree 12.880/2026 (March 18, 2026): loot boxes prohibited in games aimed at or likely accessed by minors; the definition includes boxes bought with in-game coins; a loot-box-free version needs no age verification | Ship the loot-box-free version: no Chest Shop, no paid crate opening; free crates from play stay (verify with counsel, 13) |
| Australia | Since Sept 22, 2024: paid chance-based purchases mean a minimum **M**; simulated gambling **R18+**. Apple shows Loot Boxes as 16+ there | Chest Shop on for 18+; the app shows 16+ in Australia; no simulated gambling anywhere (the bar's games already wager nothing) |
| Japan | "Kompu gacha" (a prize for collecting a set of items obtained by chance through paid draws) banned by the Consumer Affairs Agency since July 2012 | Collections give rewards, so the Chest Shop is off in Japan; free crates and the Counter (no chance) stay |
| South Korea | Probability disclosure mandatory since March 2024; punitive damages up to 3x for intentional breaches since August 2025; foreign providers above a size need a domestic agent (Oct 2025) | Not opened in Korea until the odds UI is in Korean and reviewed |
| China | Needs a publishing licence | Not distributed |

---

## 3. The loops

### 3.1 Session (20 to 60 minutes)

1. **Drive.** Free Drive or Pursuit as today. Road Points fill the **Road Crate meter** (one crate per 25 points). A
   Pursuit run that lasts 2:00 and reaches Heat 3 earns a **Pursuit Lockbox**. Nothing about crates shows on the driving
   HUD; the after-run summary adds one line ("Road Crate meter 18 / 25 · 1 crate on its way home").
2. **Stop at a venue** (Diamond Boulevard, Vega & Vinnie's) as today: 10 active minutes earn a **Venue Tote** (once a
   day); a new passport stamp earns one too (17 in all).
3. **Go home.** Drive to the Orangewood Studio on Anaheim's streets, park, get out, walk up (slice 2 builds this; the
   menu's "Lifestyle" also opens the house as a screen). Open what has unlocked, place decor, wear an outfit, put a
   livery on, look at the collection book, start the next build when its four requirements are met.

### 3.2 Daily (existing goals, plus)

- The three daily goals stay exactly as they are (their cash and Road Points unchanged). Finishing **all three** now
  also delivers a **Daily Crate** (opens at once, no slot) and **5 gems**.
- The **Card Counter** rotates at local midnight (one Common, one Rare, one Epic offer; a Legendary offer each week).
- **Mara** (the game's own character who "runs the tyre shop under the Orangewood studio", `src/game/story.ts`) texts
  when a crate has unlocked, at most once a day, and only if the player turned notifications on.
- The existing streak, its free weekly saver and the one-hour break reminder are unchanged. **Streaks give no gems**:
  streak anxiety is a pressure we leave out.

### 3.3 Weekly

- The existing weekly challenge also delivers a **Weekly Strongbox** (8 cards, one of them Epic or better) and
  **20 gems**.
- From house level 8, **Rooftop Friday** (Friday 7 to 11 PM local, like the story's weekly events): Dee (who "organises
  the Saturday car meet", `story.ts`) and two of the venues' regulars come up to the roof. Going home that evening earns
  a Venue Tote and a line on the house's Photo Wall. Missing it costs nothing; it comes back every Friday.
- A **house favour** a week from one of the game's people ("Mara would love something from the Orange Groves set on the
  wall"): place any matching card, get 10 Renown and a Venue Tote. Favours never ask for gems or a specific rare card.

### 3.4 Season (8 weeks)

- A season adds **one new collection** (12 cards) to the pool **for good**: season cards never leave and are never
  "limited". During their own season they are twice as likely within their rarity (shown on the odds sheet).
- A free **Season Road** of 20 steps (miles, venue minutes, Pursuit heat, house actions) gives free crates, up to
  150 gems and a season trophy for the Gallery. **No paid track** in this design.
- Season collections are outside the top goal: the founding ten define **Gold Leaf Landmark** for good, so the top
  never moves away from a player.

---

## 4. Cards and collections

### 4.1 What a card is (a closed list of kinds)

| Kind | What it is | Where it shows | Count (founding) |
| --- | --- | --- | --- |
| Decor | Furniture, posters, lamps, plants, signs for the house's decor spots | The house | 50 |
| Livery | Stripes, roundels, number boards, two-tones for a car's body (needs the livery layer: `cosmetics.json` `livery-pack-stripes` is still `build`) | Your cars | 12 |
| Dash and plate | Dash ornaments, mirror hangers, plate frames (never on the windscreen, never in the sightline) | Your cars | 12 |
| Outfit | Clothes for your on-foot driver (the block avatars' garments, `src/onfoot/people/garments.ts`) | Venues and the house | 24 |
| Emote | Gestures on foot (wave, cheer, lean on the car, dance) that the game's people react to | Venues and the house | 12 |
| House feature | A thing that does something in the house: a jukebox that plays the game's radio, an arcade cabinet that opens the Loop Lab preview, a neon that lights the facade | The house | 10 (each collection's Legendary) |

No kind carries a driving parameter. Livery and dash cards render through `setPaint`-style hooks that change
materials only; the store's two-tune rule and Unleashed boards are untouched.

### 4.2 Rarity and levels

Every card is Common, Rare, Epic or Legendary. Duplicates level it; a level changes how it looks and adds Renown.

| Rarity | Founding cards | Copies to go 1 > 2 > 3 > 4 > 5 | Copies in all to Gold Leaf | Renown per level held |
| --- | --- | --- | --- | --- |
| Common | 60 | 4, 8, 16, 30 | 59 | 1 |
| Rare | 30 | 3, 7, 13, 22 | 46 | 3 |
| Epic | 20 | 2, 4, 6, 10 | 23 | 8 |
| Legendary | 10 | 1, 2, 4, 6 | 14 | 20 |
| All | 120 | | **5,520 copies** | max 2,550 from levels |

Levels: 1 found; 2 a second colourway; 3 a detail or animation; 4 a third colourway; **5 Gold Leaf** (a gold-leaf
finish and a mark in the book). A collection with every card found adds 25 Renown; every card at Gold Leaf adds 50.
**Renown at the top: 3,300.**

### 4.3 The pool rules (all shown on the odds sheet)

1. **Gold Leaf cards leave the pool.** A card at level 5 can't be drawn again, so a duplicate is never wasted.
2. **Within a rarity, every card you can still level is equally likely**, except: this season's cards count twice, and
   your **wishlist** pin (from house level 6) counts three times. The "Your odds" tab lists the exact chance of every
   single card for you right now.
3. **Roll-down.** If a rarity has no card you can still level, that card becomes the next rarity down that has one; if
   none below, the next up. The odds sheet says so on the crate itself when it applies to you ("All your Legendaries
   are Gold Leaf: this crate's Legendary slot will be an Epic").
4. **Sealed at the moment it is earned or bought.** A crate's contents are rolled once, from a seeded generator
   (`seed = hash(save seed, crate serial)`), when it lands in a slot or on the porch. Paying to open it early only
   changes when you see it, never what is in it.
5. **Never tradeable**: cards can't be traded, sold, gifted or moved to another player, now or when accounts exist
   (the Dutch regulator's line, 2; and it keeps any real-money market out).

### 4.4 The ten founding collections (6 Common, 3 Rare, 2 Epic, 1 Legendary each; names ours)

| Collection | Theme (our own art) | Its Legendary (a house feature) |
| --- | --- | --- |
| Tyre Shop Classics | Mara's shop downstairs: hubcap clock, tyre-stack table, compressor lamp, shop-rag curtains | The Restored TYRES Neon: lights the facade at night |
| Diamond Boulevard Nights | The taproom yard: lawn games, food-truck boards, yard chairs | Yard String-Light Canopy for the roof |
| Claudina Way | Vega & Vinnie's: booth seats, pennants of our own teams, a dartboard | Corner Jukebox: plays the game's radio stations in the house |
| Coast Patrol | Pursuit: heat plaques, a route map, a scanner prop | Heat 5 Wall: shows your Pursuit bests |
| Freeway Signs | The county's freeways: shield art, an Orange Crush print | 57 North Gantry Panel over the bay |
| Orange Groves | Anaheim's packing-house years: original crate-label art, grove photographs we make | Packing-House Crate Wall in the Gallery |
| Golden Hour | Sunsets over the 57: warm colourways, outfits | Sunset Window for the studio |
| Garage Culture | Liveries, plate frames, dash pieces | The Orangewood Works livery, for any car |
| Night Drive | Neon, the radio's stations, night outfits | Midnight Arcade Cabinet (opens the Loop Lab preview) |
| Saturday Crowd | On-foot outfits and emotes for the venues | The Orangewood Jacket (animated emblem) |

Never in any pool: the Store's items (Founders Collection finishes, the Founder badge, frame and roll, the OC Hypercar,
the Rovente, Remove ads), the cash items (Marina Teal, the venue Local legend paints), the passport badges and anything
founder-only. Exclusives stay where they were promised.

---

## 5. Crates

### 5.1 Kinds and where they come from

| Crate | How you get it (free unless marked) | Cards | Unlock | Notes |
| --- | --- | --- | --- | --- |
| **Road Crate** | Every 25 Road Points earned (driving, and venue time within its existing 50-a-day cap) | 3 | 2 h | Road Points already cap the Unleashed Hypercar's earning (`TickIn.paid`), so a paid car earns no crate faster |
| **Gold Road Crate** | Every 10th Road Crate is gold instead; the counter shows "Gold Road Crate in 4" | 6 | 6 h | Deterministic, not a chance |
| **Pursuit Lockbox** | A Pursuit run you drive yourself that lasts 2:00 and reaches Heat 3; two a day at most | 4 | 4 h | Never from an ad-continued run (`adHooks.run.continued`), Auto-drive or the attract drive |
| **Venue Tote** | 10 active minutes at a venue in a day (once a day), each new passport stamp (17 in all), Rooftop Friday, a house favour | 3 | 2 h | Active as the passport counts it (`venueTick`) |
| **Daily Crate** | All three daily goals | 4 | none | Opens at once, no slot; plus 5 gems |
| **Weekly Strongbox** | The weekly challenge | 8 (one Epic or better) | none | Opens at once; plus 20 gems |
| **Orange Crate** | Chest Shop, **100 gems** (about $0.99), 18+ where allowed | 24 | none | The most cards per gem, mostly Common |
| **Gold Crate** | Chest Shop, **300 gems** (about $2.97) | 48 | none | Better odds |
| **Collector's Case** | Chest Shop, **500 gems** (about $4.95) | 61 (the last one Legendary) | none | Best odds |

### 5.2 The exact odds

Each card in a crate is drawn on its own with these odds for its rarity (percent). Then the card within the rarity is
drawn by the pool rules (4.3).

| Crate | Cards | Common | Rare | Epic | Legendary | Guaranteed card |
| --- | --- | --- | --- | --- | --- | --- |
| Road Crate | 3 | 70 | 22 | 6 | 2 | none |
| Gold Road Crate | 6 | 50 | 32 | 13 | 5 | none |
| Pursuit Lockbox | 4 | 58 | 28 | 10 | 4 | none |
| Venue Tote | 3 | 70 | 22 | 6 | 2 | none |
| Daily Crate | 4 | 65 | 25 | 7 | 3 | none |
| Weekly Strongbox | 8 | 60 | 28 | 9 | 3 | the 8th card: Epic 80, Legendary 20 |
| Orange Crate | 24 | 60 | 30 | 8 | 2 | none |
| Gold Crate | 48 | 45 | 38 | 13 | 4 | none |
| Collector's Case | 61 | 40 | 40 | 15 | 5 | the 61st card: Legendary 100 |

**The guarantees** (they count every crate of 2 cards or more, free or bought, and the counters are on screen):
if 30 crates in a row hold no Legendary, the next crate's first card is Legendary; if 10 in a row hold no Epic or
better, the next crate's first card is Epic. The odds above are before the guarantees; the sheet shows both counters.

**What that means per crate** (computed by `fairness_odds.py` from the table, before the guarantees; the odds sheet shows
these rows too):

| Crate | Expected Common / Rare / Epic / Legendary | At least one Epic or better | At least one Legendary | Value at Counter prices |
| --- | --- | --- | --- | --- |
| Road Crate | 2.10 / 0.66 / 0.18 / 0.06 | 22.1 % | 5.9 % | 11.0 gems |
| Gold Road Crate | 3.00 / 1.92 / 0.78 / 0.30 | 69.6 % | 26.5 % | 40.4 gems |
| Pursuit Lockbox | 2.32 / 1.12 / 0.40 / 0.16 | 45.3 % | 15.1 % | 22.4 gems |
| Venue Tote | 2.10 / 0.66 / 0.18 / 0.06 | 22.1 % | 5.9 % | 11.0 gems |
| Daily Crate | 2.60 / 1.00 / 0.28 / 0.12 | 34.4 % | 11.5 % | 18.0 gems |
| Weekly Strongbox | 4.20 / 1.96 / 1.43 / 0.41 | 100 % | 35.4 % | 58.1 gems |
| Orange Crate (100 gems) | 14.40 / 7.20 / 1.92 / 0.48 | 92.0 % | 38.4 % | 100.8 gems |
| Gold Crate (300 gems) | 21.60 / 18.24 / 6.24 / 1.92 | 100 % | 85.9 % | 303.4 gems |
| Collector's Case (500 gems) | 24.00 / 24.00 / 9.00 / 4.00 | 100 % | 100 % | 495.0 gems |

A specific card, fresh collection, one card slot of a Road Crate: Common 70 % / 60 = 1.17 %, Rare 0.73 %, Epic
0.30 %, Legendary 0.20 %.

### 5.3 Slots, the porch and timers

- **Slots**: 2 at house level 1, 3 at level 3, 4 at level 5. **The porch** holds 6 more sealed crates waiting for a
  slot. Nothing earned is lost to a full slot unless slots and porch (up to 10) are all full; then the crate becomes
  5 Renown and the screen says so. (Measured with the sim's model, 5 simulated player-years per archetype: 0 of 1,836
  casual, 6,876 engaged and 14,275 devoted timed crates were lost. The sim steps in days, so a reviewer should check
  a burst within one day; the porch exists for that.)
- **After the top**: when every card you can get is at Gold Leaf, crates have nothing left to give; the Road Crate
  meter says "Collection complete" and stops until a season adds cards, and the Chest Shop closes for you.
- **Unlocking is automatic and in order**, one crate at a time (two with the **Second Bay**, free at house level 7).
  You don't have to come back to start the next timer: the crew starts it. Timers are real time and run while the game
  is closed.
- **Timers never hold a normal day back.** An engaged player earns about 2.5 Road Crates (one in ten of them gold), a
  Lockbox and a Tote a day: about 12 hours of timers, inside 24. A devoted player (90 minutes a day) earns about 21
  hours' worth: still inside one bay's 24. So opening early is a convenience, never the way to the top; the shop says so.
- **The clock guard**: timers use the device clock until accounts exist, but a clock set backwards freezes them until
  the clock passes the latest time already seen; a clock jumped forward is accepted (the save is on the device and
  editable anyway; paid gems move to the server before live, 11).

### 5.4 The Chest Shop

- **Who sees it**: 18+ (8.1) in a storefront where it is on (8.2), in the iPhone app, once all 120 founding cards are
  built. Everyone else sees no Chest Shop at all (no locked teaser).
- **What it shows**: three crates, always the same three, always the same prices. No sales, no "today only", no
  countdowns, no bundles, no first-purchase doubling, no "best value" badge. A line at the top: "Optional. Every card
  here also comes from playing, and the Card Counter sells any card you choose with no chance involved."
- **Buying**: tap a crate > the odds sheet (6.6) > confirm "Spend 300 gems (about $2.97)?" > the crate is sealed onto
  the porch > open it with a separate tap. Or **Buy with Apple, $2.99**: one confirmed step that buys the exact gem pack
  and spends it (the FTC order's direct-purchase point, and no leftover gems).
- **The Counter comparison line**, on every crate's purchase screen, under the odds sheet and computed from the
  player's own collection: "Or at the Card Counter: these 300 gems (about $2.97) buy 5 copies of the Legendary cards
  you are furthest from Gold Leaf with, chosen by you. This crate's average is 1.9 Legendary, 6.2 Epic, 18.2 Rare and
  21.6 Common copies, picked by chance." The numbers come from the same tables as the odds sheet and the Counter's
  current stock (if this week's stock can't take the gems, it says so: "This week's Counter stock can take 180 of
  these gems"). The sim (9.4) is why: chest-first spending is never faster than the Counter, and can be slower.
- **Return it unopened** within 24 hours for every gem back.
- **No "buy another"** on the reveal screen; the reveal shows all the cards at once (sorted by collection, no reels, no
  near-miss teases), with a Skip, and honours reduced motion.
- The shop closes for you when no card of yours can still level ("Your collection is complete").

---

## 6. Gems

### 6.1 Packs (consumables, Apple IAP, iPhone app only)

| Product id | Gems | US price | Per gem |
| --- | --- | --- | --- |
| `com.topspeedoc.ultra.gems_100` | 100 | $0.99 | $0.00990 |
| `com.topspeedoc.ultra.gems_300` | 300 | $2.99 | $0.00997 |
| `com.topspeedoc.ultra.gems_500` | 500 | $4.99 | $0.00998 |
| `com.topspeedoc.ultra.gems_1000` | 1,000 | $9.99 | $0.00999 |
| `com.topspeedoc.ultra.gems_2000` | 2,000 | $19.99 | $0.00999 |

A flat rate: no bonus gems for bigger packs, so nothing pushes a bigger purchase, and the money twin is honest at any
pack. Every gem price in the game is a multiple of a pack or under 100, so no orphan gems pile up. Gems are a licence
to use in OC Ultra, not property (California AB 2426 wording as the Store already uses), and **never expire** (3.1.1).
Apple sets each storefront's local price from the US point; the money twin uses the 100-gem pack's StoreKit
`displayPrice` divided by 100 in the player's currency ("about €2,97"), falling back to "about $2.97 (US price)" if
prices haven't loaded.

### 6.2 Free gems (no purchase)

| Source | Gems |
| --- | --- |
| All three daily goals | 5 a day |
| Weekly challenge | 20 a week |
| House level up | 10 x the new level (770 for levels 2 to 12) |
| A collection with every card found | 40 (400 for the ten) |
| A collection at Gold Leaf | 100 (1,000 for the ten) |
| Season Road | up to 150 a season (not in the sim) |

Recurring: about **13 a week casual, 39 engaged, 51 devoted** (from the archetypes' goal rates); one-off milestones
**2,170**. The sim's median free gems earned on the way to the top: section 9.

### 6.3 What gems buy

| Use | Price | Who | Notes |
| --- | --- | --- | --- |
| **Card Counter**: one copy of a card on offer | Common 1, Rare 4, Epic 15, Legendary 60 | Everyone with gems (earned or bought) | Daily offers drawn from cards you can still level: up to 10 copies of the Common, 4 of the Rare, 1 Epic; a weekly Legendary, up to 2 copies. Your wishlist pin is offered within 7 days. Offers are the same whatever you have spent |
| **Open now** (a crate's timer) | 1 gem per 10 minutes left, rounded up (a 2 h Road Crate: 12 gems, about 12 cents) | 18+; not in Belgium or Brazil | Contents already sealed |
| **Finish now** (a house build) | 1 gem per 10 minutes left (the level 12 build, 72 h: 432 gems, about $4.28) | 18+ | Cash, Renown, miles and the Road gate must already be met: only the waiting is skipped |
| **Second Bay** | 1,000 gems, or free at house level 7 | Everyone | The shop says plainly: "Useful if you earn more crates a day than one bay unlocks (about 12 Road Crates)" |
| **Chest Shop** | 100, 300, 500 | 18+ where on | 5.4 |
| Never | | | Cash, XP, Road Points, miles, passport stamps or rungs, a Road gate, a car, a tune, a score, an ad continue, a Store item |

**Fair-value rule** (`fairness_sim.py --check`): each Chest Shop crate's expected contents at Counter prices is
100.8, 303.4 and 495.0 gems for 100, 300 and 500 (all within 5 %). The free Road Crate is worth 11 gems at Counter
prices and costs 12 to open early: the same yardstick.

### 6.4 The wallet

Two buckets, shown as one number with the split a tap away: **earned** and **bought**. Spending takes earned gems first.
A refund can only touch bought gems. The ledger (every gem in and out, with the reason and, for bought gems, the
Apple transaction id) is on the Receipts screen, with every crate opened and what was in it (the last 500).

### 6.5 Refunds and disputes

- Apple refunds IAP. When Apple refunds a gem pack (StoreKit 2 `Transaction.updates` with a revocation date, and the
  server's `REFUND` notification once the server exists), the bought bucket drops by that pack's gems, **never below
  zero**. Cards already opened stay: we never take back looks, never lock the account, never stop the free game
  (the FTC's Epic order was partly about locking people out after disputes).
- When Apple asks for consumption data (`CONSUMPTION_REQUEST`), the server answers only if the player consented, and
  answers truthfully from the ledger.
- Our own refunds on top of Apple's: an unopened Chest Shop crate returns all its gems within 24 hours; a parent's
  request for a minor's purchase goes to Apple's process with our support line's help (the Store's existing policy).

### 6.6 The odds sheet (before every crate purchase, and on every free crate)

Three tabs, the first open by default: **Odds** (the row of 5.2 for this crate, the guarantee counters, the roll-down
note if it applies to you), **Your odds** (every card you can still get from this crate with its exact chance for you
right now, computed from your pool), **What it's worth** (expected cards per rarity and the Counter value). The sheet
carries an `oddsVersion`; every sealed crate records the version it was rolled under.

---

## 7. The house: the Orangewood Studio

### 7.1 Levels (the Town Hall)

All four columns must be met to start a build, then the build runs in real time. "Active miles" is the existing
lifetime counter (`progress.ts` `miles`); the venue rungs are the passport's (`REGULAR_SECS` 1 h, `LEGEND_SECS` 5 h).

| Lvl | Name | Renown | Cash | Active miles | Road gate | Build |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **The Studio** | 0 | 0 | 0 | Drive to the studio, park, walk in (the keys) | none |
| 2 | **Fresh Paint** | 15 | 1,000 | 40 | | 30 min |
| 3 | **The Balcony** | 50 | 2,000 | 120 | A Pursuit run reaching Heat 3 | 2 h |
| 4 | **The Bay** | 110 | 3,500 | 250 | | 4 h |
| 5 | **Open House** | 200 | 5,500 | 450 | First visit at both venues | 8 h |
| 6 | **The Workbench** | 330 | 7,500 | 700 | | 12 h |
| 7 | **Second Bay** | 500 | 10,500 | 1,000 | Regular at one venue | 16 h |
| 8 | **Rooftop** | 720 | 14,000 | 1,400 | A Pursuit run reaching Heat 5 | 24 h |
| 9 | **The Lot Next Door** | 950 | 18,000 | 1,900 | | 36 h |
| 10 | **The Lounge** | 1,250 | 23,000 | 2,500 | Regular at both venues | 48 h |
| 11 | **The Gallery** | 1,650 | 29,000 | 3,200 | | 60 h |
| 12 | **Landmark** | 2,150 | 36,000 | 4,000 | Local legend at one venue, and every founding card found | 72 h |
| | **In all** | | **150,000** | | | **282.5 h** |

The cash is paid when the build starts ("Mara's crew and the materials"); it is the game's earned cash, which no
purchase can provide. Players who already drove 1,000 miles meet those mile gates at once: existing progress counts.

### 7.2 What each level unlocks

| Lvl | Rooms and upgrades | Unlocks |
| --- | --- | --- |
| 1 | One room over the tyre shop: bed nook, kitchenette, window seat over the street; 6 decor spots | 2 crate slots and the porch; the collection book; the house as a start point (the nearest exit, as homes work today); the house's garage slot (+1, the one the Orangewood purchase gave) |
| 2 | The stairwell and wall colours (cash "touches", 300 to 800 cash each, +5 Renown each); 4 more decor spots | The **Wardrobe**: wear Outfit cards on foot |
| 3 | The balcony over the street: watch the game's traffic below | Slot 3; the **emote wheel** at venues |
| 4 | The tyre shop's back bay becomes your garage: park inside, the car you drive on show | The **livery bench**: Livery, dash and plate cards on your cars |
| 5 | The front room opened up; 6 more decor spots | Slot 4; **Open House**: two of the game's people visit (10); the Photo Wall (your run cards) |
| 6 | The workbench under the stairs | **Wishlist** pin (3x within its rarity); a fourth daily Counter offer (another Common) |
| 7 | The second roller door | **Second Bay**: two crates unlock at once |
| 8 | The rooftop deck, string-light anchors, a telescope toward the 57 | **Rooftop Friday** |
| 9 | The empty lot next door becomes a courtyard: two display pads | Show two cars; the photo spot |
| 10 | The lounge: record player, couch, arcade corner | House radio (the game's stations), the Loop Lab cabinet if collected; three visitors at Open House |
| 11 | The gallery under the house: four display pads, a trophy wall | Your achievements, passport badges and Store items (as owned) on the wall |
| 12 | The Orangewood sign lit, a mural by the game's people, a plaque | **Landmark**: a title on your profile and run cards, the house marked on the map, a one-time block party |
| Top | | **Gold Leaf Landmark** (level 12 and all 120 founding cards at Gold Leaf): a gold-leaf facade, a gold key, a Gold Leaf run-card frame, your name on the Wall of Regulars at Diamond Boulevard (this device) |

---

## 8. Age, region and the switches

### 8.1 Age brackets and kid-safe defaults

The age comes from Apple's **Declared Age Range** (iOS 26 and later, asked for ranges at 13, 16 and 18) when the player
or their family shares it; otherwise from the Store's existing neutral question ("What month and year were you
born?"). Only the bracket is kept, with the month it next changes. **Unknown counts as under 18.**

| Feature | Under 13 | 13 to 15 | 16 to 17 | 18+ |
| --- | --- | --- | --- | --- |
| The house, free crates, cards, collections, earned gems | yes | yes | yes | yes |
| Spend earned gems at the Card Counter, the Second Bay | yes | yes | yes | yes |
| Buy gem packs | no | yes: the parent's-yes tick and Apple's family consent; $10 a month by default, $20 at most | same | yes: $30 a month by default, up to $100 (a raise takes 72 hours; a cut is at once) |
| Open now, finish now (paying for time) | no | no | no | yes |
| The Chest Shop (random crates for gems) | no | no | no | yes, where on |
| Crate-ready notifications | off, can't be turned on | off by default; never 9 PM to 8 AM | same | off by default |

Why 18 for chance and for time: it meets the FTC order (16), the UK principles (18 without parental consent), Brazil
(18) and the EU proposal (18, plus pay-to-progress) with one rule and no consent machinery we can't verify.

### 8.2 Storefront switches (`house-regions.json`; StoreKit 2 `Storefront.current.countryCode`; re-read on
`Storefront.updates`)

| Storefront | Gem packs | Chest Shop (18+) | Open now (18+) | Finish now (18+) | Card Counter | Why |
| --- | --- | --- | --- | --- | --- | --- |
| USA | on | on | on | on | on | 2 |
| GBR | on | on | on | on | on | 2; re-check Feb 2027 |
| AUS | on | on | on | on | on | shows 16+ there |
| NLD | on | on | on | on | on | not tradeable |
| Other EU/EEA (list in the file) | on (minors off when `euMinorGemsOff`) | on | on | on | on | 2 |
| CAN, NZL, IRL | on | on | on | on | on | no specific rule found; review before opening |
| BEL | on | **off** | **off** | on | on | Gaming Commission 2018 |
| BRA | on | **off** | **off** | on | on | ECA Digital + Decree 12.880/2026 |
| JPN | on | **off** | **off** | on | on | kompu gacha |
| KOR | **off** | **off** | **off** | **off** | **off** | not opened until reviewed |
| Anything else, or unknown | on | **off** | **off** | on | on | fail closed |
| Web build (no storefront) | **none sold** | off | off | off | earned gems only | the store rule: gems through Apple |

Each pack product's App Store Connect availability matches the table (Connect sets IAP availability per country; the
app's table is the second lock). A storefront change mid-session closes the Chest Shop at once; crates already bought
stay.

---

## 9. The free path: simulated

### 9.1 Method (rerun it)

`python3 -I fairness_sim.py --runs 200` (no dependencies; about 10 minutes on 4 cores; `--check` runs only the
invariants). Every number in sections 4 to 7 is in its `TABLES` block. Each run plays one archetype day by day with its
own seed; the table gives the median and the 10th and 90th percentiles over 200 runs.

| Archetype | Plays | Driving | At venues | Daily goals done | Weekly done | Pursuit |
| --- | --- | --- | --- | --- | --- | --- |
| casual | 3 days a week | 18 min | 7 min | each 70 % | 40 % | 0.5 Lockbox a play day; Heat 3 by play day 4, Heat 5 by 30 |
| engaged | 6 days a week | 33 min | 12 min | each 90 % | 85 % | 1 Lockbox; Heat 3 by day 2, Heat 5 by 12 |
| devoted | 7 days a week | 70 min | 20 min | each 97 % | 97 % | 1.6 Lockboxes; Heat 3 by day 1, Heat 5 by 6 |

Economy assumptions, from the code where it has them: 90 active miles an hour of driving (Founders' Road's note, "500
Road Points, about 5 hours"); 1.15 Road Points a mile on average (Free Drive 1, Medium 1.25, Extreme 1.5); venue
points 0.5 a minute, 50 a day cap (`VENUE_POINTS`); cash 12 an active mile (8.05 distance pay from `profile.add`, plus
near misses, clean passes and the speed bonus); goals 140 each, 150 for all three, streak 80 on average, weekly 533;
the Vega & Vinnie's marketer 15 a venue minute on half the venue time; 2,000 cash spent first on the membership and one
Marina Teal. Venue time is split evenly between the two venues for the passport gates.

### 9.2 Spending policies

- **free**: earned gems go to the Card Counter (Legendary and Epic offers first, then Rare and Common), the card
  furthest from Gold Leaf.
- **$X/mo chests**: the gems bought each 30 days, plus earned gems: first the week's Legendary and Epic Counter offers,
  then Collector's Cases with the rest; the next house build is finished with gems.
- **$X/mo counter**: the same, but the rest goes to the Counter's Rare and Common offers instead of Cases.
- Nobody buys the Second Bay or opens crates early in the sim: they don't change the time to the top (5.3).
- "Counter only" rows are Belgium, Brazil, Japan and every player under 18 (no Chest Shop; minors also can't finish
  builds with gems, so those rows are slightly optimistic for minors).

### 9.3 Results

From `fairness_sim_results.md` (200 runs a row, seed 20261216). Weeks are counted from the first walk-in. "What L12
waited on last" is the requirement that was still missing the day before the level 12 build could start, across the
runs. "Cards from gems" includes gems earned by playing.

| Rule | Player | Spending | L12 Landmark, weeks: median (p10 to p90) | Gold Leaf top, weeks: median (p10 to p90) | $ spent to the top | Free gems earned | Cards from gems | What L12 waited on last |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Chest Shop (US 18+) | casual | free | 82 (76 to 88) | 152 (146 to 160) | $0 | 4150 | 13% | renown 100% |
| Chest Shop (US 18+) | casual | $4.99/mo chests | 60 (55 to 65) | 132 (127 to 137) | $155 | 3900 | 25% | renown 64%, cash 30%, cash+renown 5% |
| Chest Shop (US 18+) | casual | $9.99/mo chests | 58 (54 to 63) | 98 (94 to 101) | $230 | 3448 | 44% | cash 100% |
| Chest Shop (US 18+) | casual | $9.99/mo counter | 58 (54 to 62) | 63 (61 to 65) | $150 | 3008 | 64% | cash 100% |
| Chest Shop (US 18+) | casual | $29.99/mo chests | 58 (54 to 63) | 58 (54 to 63) | $420 | 2938 | 73% | cash 100% |
| Chest Shop (US 18+) | casual | $29.99/mo counter | 58 (53 to 63) | 58 (53 to 63) | $420 | 2935 | 76% | cash 100% |
| Chest Shop (US 18+) | casual | $99.99/mo chests (limit raised) | 58 (54 to 62) | 58 (54 to 62) | $1400 | 2935 | 90% | cash 100% |
| Chest Shop (US 18+) | engaged | free | 23 (22 to 25) | 42 (41 to 44) | $0 | 3812 | 12% | renown 100% |
| Chest Shop (US 18+) | engaged | $4.99/mo chests | 21 (20 to 22) | 44 (43 to 46) | $55 | 3885 | 9% | renown 97%, cash 2%, cash+renown 0% |
| Chest Shop (US 18+) | engaged | $9.99/mo chests | 19 (18 to 20) | 39 (39 to 40) | $100 | 3685 | 19% | cash 97%, cash+renown 1%, renown 1% |
| Chest Shop (US 18+) | engaged | $9.99/mo counter | 19 (18 to 20) | 31 (30 to 32) | $80 | 3375 | 35% | cash 95%, renown 3%, cash+renown 1% |
| Chest Shop (US 18+) | engaged | $29.99/mo chests | 19 (18 to 20) | 27 (26 to 28) | $210 | 3200 | 45% | cash 100% |
| Chest Shop (US 18+) | engaged | $29.99/mo counter | 19 (18 to 20) | 25 (25 to 26) | $180 | 3138 | 48% | cash 100% |
| Chest Shop (US 18+) | engaged | $99.99/mo chests (limit raised) | 19 (18 to 20) | 19 (18 to 20) | $500 | 2915 | 73% | cash 100% |
| Chest Shop (US 18+) | devoted | free | 13 (12 to 14) | 23 (23 to 23) | $0 | 3330 | 10% | renown 100% |
| Chest Shop (US 18+) | devoted | $4.99/mo chests | 12 (12 to 13) | 24 (24 to 24) | $30 | 3400 | 5% | renown 100% |
| Chest Shop (US 18+) | devoted | $9.99/mo chests | 11 (10 to 12) | 22 (22 to 22) | $60 | 3310 | 11% | renown 83%, cash 13%, cash+renown 3% |
| Chest Shop (US 18+) | devoted | $9.99/mo counter | 11 (10 to 12) | 19 (19 to 19) | $50 | 3150 | 24% | renown 66%, cash 24%, cash+renown 9% |
| Chest Shop (US 18+) | devoted | $29.99/mo chests | 10 (10 to 10) | 17 (17 to 17) | $150 | 3055 | 31% | cash 100% |
| Chest Shop (US 18+) | devoted | $29.99/mo counter | 10 (10 to 11) | 17 (17 to 17) | $120 | 3035 | 33% | cash 78%, renown 16%, cash+renown 5% |
| Chest Shop (US 18+) | devoted | $99.99/mo chests (limit raised) | 10 (10 to 10) | 10 (10 to 10) | $300 | 2700 | 65% | cash 100% |
| Counter only | casual | free | 82 (76 to 88) | 152 (146 to 160) | $0 | 4150 | 13% | renown 100% |
| Counter only | casual | $9.99/mo counter | 58 (54 to 62) | 63 (61 to 65) | $150 | 3008 | 64% | cash 100% |
| Counter only | engaged | free | 23 (22 to 25) | 42 (41 to 44) | $0 | 3812 | 12% | renown 100% |
| Counter only | engaged | $9.99/mo counter | 19 (18 to 20) | 31 (30 to 32) | $80 | 3375 | 35% | cash 95%, renown 3%, cash+renown 1% |
| Counter only | devoted | free | 13 (12 to 14) | 23 (23 to 23) | $0 | 3330 | 10% | renown 100% |
| Counter only | devoted | $9.99/mo counter | 11 (10 to 12) | 19 (19 to 19) | $50 | 3150 | 24% | renown 66%, cash 24%, cash+renown 9% |

**Median week each house level is reached** (Chest Shop rule):

| Player | Spending | L2 | L3 | L4 | L5 | L6 | L7 | L8 | L9 | L10 | L11 | L12 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| casual | free | 1.4 | 2.1 | 3.4 | 5.7 | 8.6 | 12.6 | 17.5 | 24.4 | 33.0 | 44.4 | 82.1 |
| casual | $9.99/mo chests | 1.1 | 2.0 | 3.4 | 5.7 | 8.7 | 12.7 | 17.8 | 24.7 | 33.3 | 44.3 | 58.1 |
| casual | $29.99/mo chests | 1.3 | 2.0 | 3.3 | 5.5 | 8.6 | 12.4 | 17.7 | 24.4 | 33.3 | 44.3 | 58.1 |
| engaged | free | 0.6 | 0.9 | 1.3 | 2.0 | 2.9 | 4.1 | 6.0 | 8.3 | 11.1 | 15.0 | 23.4 |
| engaged | $9.99/mo chests | 0.4 | 0.7 | 1.1 | 1.9 | 2.9 | 4.1 | 5.9 | 8.0 | 11.0 | 14.7 | 19.1 |
| engaged | $29.99/mo chests | 0.4 | 0.7 | 1.1 | 1.9 | 2.7 | 4.0 | 5.9 | 8.3 | 11.0 | 14.6 | 19.1 |
| devoted | free | 0.4 | 0.6 | 0.9 | 1.1 | 1.7 | 2.4 | 3.3 | 4.7 | 6.3 | 8.4 | 13.0 |
| devoted | $9.99/mo chests | 0.3 | 0.4 | 0.7 | 1.0 | 1.6 | 2.3 | 3.1 | 4.4 | 6.0 | 8.4 | 11.0 |
| devoted | $29.99/mo chests | 0.3 | 0.4 | 0.7 | 1.0 | 1.6 | 2.3 | 3.3 | 4.4 | 6.0 | 8.4 | 10.4 |

### 9.4 What the table says

- **The top is reachable free, and hard.** Free, an engaged player reaches **Landmark (level 12) in about 23 weeks**
  and **Gold Leaf Landmark in about 42 weeks** (p10 to p90: 41 to 44); a devoted player in 13 and 23; a casual player
  in 82 weeks and about 2.9 years. The Chest Shop rows and the Counter-only rows are identical for free players: the
  random shop is not needed for anything.
- **Money shortens the cards, never the road.** At any budget, level 12 for an engaged player moves only from 23 to
  about 19 weeks: the last thing it waits for becomes the **cash** (and behind it the miles and the venues), which only
  driving earns. Gold Leaf moves from 42 weeks to **31 at $9.99 a month spent at the Counter** (26 % sooner, about $80
  in all), 39 if the same $9.99 goes on Collector's Cases (7 % sooner), 25 to 27 at $29.99, and **19 at $99.99**,
  where it hits the same cash floor. So, for an engaged player: **7 to 26 % sooner at $9.99 a month, about 55 % at
  most** (casual: up to about 60 %; devoted: up to about 57 %).
- **Casual players gain the most from spending** (Gold Leaf 152 weeks free, 63 at $9.99 with the Counter), because
  their free card income is the smallest; their floor is about 58 weeks of cash.
- **The random crate is never the efficient route.** At every budget the Counter row is as fast or faster, and an
  engaged player who puts $4.99 a month into Cases reaches Gold Leaf about 2 weeks *later* than one who spends
  nothing (44 against 42; devoted 24 against 23). Two causes, both in the sim's policy (9.2): the spender's gems go
  first to finishing house builds (which brings level 12 two weeks *earlier*, 21 against 23) and then to Cases, whose
  cards are fair on average at Counter prices but not aimed at the cards still missing, while the free player puts
  every earned gem into the cheapest needed cards at the Counter. A player could feel cheated by that, so the Chest
  Shop says it before each purchase (5.4: the Counter comparison line), and the slice-1 sim test keeps each
  Counter spending row at least as fast as the chest row at the same budget.
- **Free gems matter**: a free player earns about 3,300 to 4,150 gems by playing on the way (roughly $33 to $41 at
  the flat rate), which buy 10 to 13 % of their cards at the Counter.
- **Pace of the early game**: an engaged free player reaches level 5 (Open House, the game's people visit) in about
  2 weeks and level 8 (Rooftop) in about 6. The long stretches are level 11 to 12 (15 to 23 weeks, waiting on Renown
  and on every founding card found) and Landmark to Gold Leaf (23 to 42 weeks), kept moving by the collection
  milestones (40 and 100 gems each) and the Counter's weekly stock; seasons and house favours (not simulated, 9.5)
  would shorten both.

### 9.5 What the sim leaves out (a reviewer should push on these)

- Season collections, Season Road gems, house favours, Rooftop Friday totes and the wall "touches" (all would make
  the free path a little faster).
- The wishlist (makes the Counter and crates more targeted: faster).
- Skill: the Pursuit gates are fixed play-day assumptions; a player who never reaches Heat 5 never reaches level 8.
  That is deliberate (the Road gate is play), but it is a real wall for some players; the owner may want Heat 4.
- Cash spent elsewhere (more Marina Teals, other homes): slower.
- Spending later in life (a free player who starts paying at month 6) and churn.

---

## 10. Social hooks that are honest today

- **The game's own people**, labelled as the game already labels them ("Talk to someone at a venue (simulated)"):
  Mara downstairs runs the build crew and texts about the house; Dee brings the car-meet crowd to Rooftop Friday; Jun
  is at the workbench for liveries; Sal suggests a drive past the studio; the venues' regulars (the cast in
  `src/onfoot/cast.ts`: Jordy, Tyrone, Leila, Kate and others) come to Open House, notice decor from their own venue's
  collection with scripted lines, and ask for the weekly favour.
- **The Photo Wall and the House card**: a picture of your house, its level and your favourite cards, shared through the
  iPhone's share sheet (an image, as run cards are shared today). No server, no claim that anyone sees it in the game.
- **The Wall of Regulars**: names on a wall at Diamond Boulevard, this device only, said plainly.
- **Not built, never claimed**: visiting a friend's house, gifting, co-op Rooftop Fridays. When multiplayer and
  accounts exist (roadmap), the order is: visits (read-only, under-13s excluded), then stickers left at a friend's
  house; gifting only under 3.1.1 (refundable only to the purchaser); **never trading**, never a spending leaderboard.
- Copy never says "friends", "players online", "X opened this today", or shows other players' pulls.

---

## 11. Guardrails

**No fake or pressure timers.** Every timer is real time and the same for everyone; no countdown on anything for sale
(the Counter says "New offers at midnight", without a ticking clock); no limited offers, no "last chance", no expiring
gems, no streak gems, no lost crates; seasons never remove cards.

**Spending limits** (8.1): monthly caps checked before the purchase sheet opens, from the ledger; an adult's raise
waits 72 hours and is announced; a cut is immediate. A monthly statement in the Receipts screen ("This month: $9.99,
1,000 gems"). After an hour of play, the existing break note.

**Minors and consent**: the bracket rules (8.1); Apple's family consent flows (Ask to Buy, Texas SB 2420) for any
purchase by a minor; no Chest Shop, timers or notifications at night for under-18s; nothing collected from under-13s.

**Honest presentation**: the odds sheet before every crate; the money twin beside every gem price (including
"open now"); the reveal shows everything at once, no reels, no almost-won effects, no celebratory sounds for a paid
crate that the free ones don't have; no "buy another"; no gem prices in the driving game, the goals panel or the
Store's existing pages; no billboard advertising gems or crates; a plain line in the Chest Shop that the top is free;
and the Counter comparison line (5.4) on every paid crate, because the sim shows the random route is never the
quicker one.

**Copy rules** (checked by `tests/house-copy.mjs`): no "hurry", "last chance", "limited", "only today", "don't miss",
"expires", "luck", "lucky", "jackpot", "win" (in the house and shop), "free gems!" or exclamation marks on prices; no
second-level clock in the shop; every rendered gem price has a money twin.

**Refunds and disputes** (6.5): never negative, never clawed-back looks, never a lockout.

**Data**: the house lives on the device until accounts exist (as progress does). **Before live**, bought gems and
their ledger move to the server (Supabase, row-level security, written only by the App Store Server Notifications
handler), because a consumable lost with a phone is real money lost.

---

## 12. How it ties into what exists (without breaking it)

| System | Change |
| --- | --- |
| Miles (`progress.ts`) | Read only, for the mile gates. No change to how miles count |
| Road Points | Read only: the house keeps `rpSeen` and turns each 25 new points into a Road Crate. Points still add up as before; Founders' Road no longer uses them |
| Founders' Road, the OC Hypercar | Untouched. The house gives no car and no help toward it |
| Passport, badges, Local legend paints | Read only (gates). Their badges and paints are never in a crate |
| Memberships (V&V, 1,200 cash) | Unchanged. "Regular at both venues" (level 10) needs it, as the passport already does after the guest visit |
| Cash (`profile.credits`) | A new sink (house builds, 150,000 in all; wall touches). Never a source from crates or gems |
| XP and levels | The house gives no XP. Garage slots: the house adds +1 from level 1 (the slot the 8,000-cash Orangewood gave) |
| Daily goals, streak, weekly | Cash and points unchanged; all three adds a Daily Crate and 5 gems; the weekly adds a Strongbox and 20 gems; streaks unchanged and gem-free. `GOAL_COPY.panelNote` stays true; the file's header line "no random reward" is updated to "free crates only, never for sale here" |
| Story (`story.ts`) | Mara gets a house thread; Dee gets Rooftop Friday; jobs unchanged |
| Homes (`homes.ts`, `Homes.tsx`) | The Orangewood leaves the for-sale list and becomes "Your house". The other eight: the owner decides (16) |
| Pursuit | A Lockbox hook at the end of a qualifying run; nothing for continued, Auto-drive or attract runs |
| Ads | No change; the `ads` suite group gains "no crate, gem or speed-up from an ad" |
| Store | Gem packs are app items (`catalog-app.ts`, kind `gems`, consumable); `iap.ts` grows consumable handling; `store:check` refuses a gem sku in `catalog.json`, a bonus pack, or a non-flat rate |
| Unleashed Hypercar | No crate advantage: Road Points already pay on the capped speed |

---

## 13. Sources, and what was and wasn't verified

Checked 2026-12-16. **Read directly** means the page itself was opened; **search** means the claim comes from search
results (the page could not be opened here: ftc.gov and the law firms' sites are outside this session's network). Every
"search" item should be re-read at the source before live.

| Claim | Source | How |
| --- | --- | --- |
| 3.1.1 odds before purchase; currencies don't expire; gifting | https://developer.apple.com/app-store/review/guidelines/ | read directly |
| Loot Boxes questionnaire item, 9+, Australia 16+, Korea | https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/ | read directly |
| New age-rating questions, Jan 31, 2026; social media questions July 2026 | https://developer.apple.com/news/?id=ks775ehf ; https://9to5mac.com/2026/07/09/apple-adds-social-media-questions-to-app-store-connect-age-rating-questionnaire/ | search |
| Texas: under-18 accounts need parental consent for IAP; Declared Age Range | https://developer.apple.com/news/?id=btkirlj8 (Oct 8, 2025) | read directly |
| Texas SB 2420 in force for new accounts June 4, 2026 (Fifth Circuit stay) | https://macrumors.com/2026/06/03/apple-app-store-texas-sb-2420/ ; https://developer.apple.com/news/?id=8jzbigf4 | search |
| IAP availability per country in App Store Connect | https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-availability-for-in-app-purchases/ | read directly |
| StoreKit `Storefront.countryCode` (alpha-3), `Storefront.updates` | https://developer.apple.com/documentation/storekit/storefront | page didn't render; from general knowledge, **verify** |
| CONSUMPTION_REQUEST, consent, REFUND | https://developer.apple.com/documentation/appstoreserverapi/send-consumption-information-v1 ; https://developer.apple.com/videos/play/wwdc2025/249/ | search |
| FTC Genshin: under-16 consent, odds, real-money cost, direct purchase, $20M | https://www.ftc.gov/news-events/news/press-releases/2025/01/genshin-impact-game-developer-will-be-banned-selling-lootboxes-teens-under-16-without-parental ; https://consumer.ftc.gov/consumer-alerts/2025/01/ftc-settlement-order-bans-sales-genshin-impact-loot-boxes-kids-under-16-without-their-parents | search (ftc.gov blocked here); **court entry not confirmed** |
| COPPA amended rule dates; neutral age screens | https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule | search |
| Belgium 2018; enforcement; LS v Apple | https://www.pocketgamer.biz/loot-boxes-are-now-illegal-in-belgium ; https://www.taylorwessing.com/fr/insights-and-events/insights/2025/03/an-iphone-a-gambling-problem-and-the-loot-box-debate ; https://sites.google.com/view/leon-xiao/policy/belgium | search |
| Netherlands, Raad van State 9 March 2022 | https://www.raadvanstate.nl/actueel/nieuws/@130206/dwangsom-onterecht-opgelegd-loot-boxes/ ; https://cms.law/en/nld/legal-updates/dutch-court-rules-fifa-loot-boxes-not-a-game-of-chance-revokes-ea-penalty | search |
| UK principles (2023), Royal Society (2025), DCMS four-point plan (Dec 2026) | https://www.gov.uk/guidance/loot-boxes-in-video-games-update-on-improvements-to-industry-led-protections ; https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections ; https://sbcnews.co.uk/social-responsibility/2026/12/07/uk-loot-boxes-dcms-scrutiny/ ; https://royalsociety.org/blog/2025/06/video-game-industry-loot-boxes/ | search; the updated principles aren't published yet |
| EU CPC key principles on virtual currencies (21 March 2025) | https://commission.europa.eu/news-and-media/news/european-commission-hosts-stakeholders-talks-application-cpc-networks-key-principles-games-virtual-2025-06-03_mt ; https://www.arthurcox.com/insights/eu-consumer-protection-new-principles-for-virtual-currencies-in-video-games/ | search |
| EU Digital Fairness Act proposal, COM(2026) 1100, Nov 2026, Arts. 14 to 16 | https://www.pinsentmasons.com/out-law/analysis/digital-fairness-act-proposal-puts-video-game-monetisation-models-in-focus ; https://www.gamedeveloper.com/business/european-union-proposes-digital-fairness-act-which-could-have-major-effects-on-game-development ; https://www.invenglobal.com/articles/28479/european-commission-proposes-ban-on-paid-loot-boxes-and-pay-to-win-for-minors | search; the Commission's text wasn't read; the date varies by a day between sources |
| PEGI 16 for paid random items from June 2026 | https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul ; https://www.pocketgamer.biz/pegi-expands-age-ratings-to-cover-loot-boxes-and-in-game-spending | search |
| Brazil ECA Digital art. 20; Decree 12.880/2026; MJSP note | https://www.mattosfilho.com.br/en/unico/brazils-eca-digital/ ; https://www.mattosfilho.com.br/unico/decreto-regulamentar-eca-digital/ ; https://www.gov.br/mj/pt-br/assuntos/noticias-1/mjsp-pede-a-anpd-que-monitore-jogos-eletronicos-com-caixas-de-recompensa-que-nao-implementaram-verificacao-de-idade/NotaTcnican55.pdf ; https://www.pcgamer.com/gaming-industry/brazils-president-has-signed-a-ban-on-selling-loot-boxes-to-minors-as-part-of-a-larger-online-child-safety-law | search; the official text (Planalto) wasn't read; whether free, play-earned crates are covered is a counsel question |
| Australia, Sept 22, 2024 | https://www.classification.gov.au/classification-ratings/new-classifications-for-gambling-content-video-games | search |
| Japan, kompu gacha (2012) | https://www.gamedeveloper.com/business/why-quot-kompu-gacha-quot-was-banned ; https://www.bloomberg.com/news/articles/2012-05-18/japan-consumer-agency-says-complete-gacha-game-feature-illegal | search; the CAA's current text wasn't read |
| Korea, disclosure (2024), punitive damages (2025), domestic agent | https://www.legal500.com/developments/thought-leadership/punitive-damages-and-other-special-legal-provisions-for-litigation-concerning-probability-based-game-items/ ; https://chambers.com/practice-guides/guides/gaming-law-2025/south-korea | search |
| Google Play odds disclosure (2019) | https://support.google.com/googleplay/android-developer/answer/9858738 | search; current wording not read |
| New York bills, James v. Valve | https://www.nysenate.gov/legislation/bills/2025/A10709 | search; status not confirmed |
| The repo's own earlier research (Epic FTC order, AB 2426, minors' refunds, COPPA, Texas, AB 1043) | `PROJECT_OC_MONETIZATION.md` 8.1 to 8.3 and its sources | as cited there (2026-10-16) |

**Correction to carry**: the EU CPC principles on virtual currencies date from **21 March 2025** (not 2024).

**Could not verify**: whether the Genshin order was entered by the court; the DFA's exact article text and its
"minor" definition; Brazil's article text on free, play-earned crates; the current CAA text on kompu gacha; the
StoreKit Storefront page (didn't render). None changes the design: each is covered by the stricter choice already made.

---

## 14. Data model and save migration

### 14.1 Files

- `src/game/house/cards.json`: `{ id, name, kind, rarity, collection, season?, status: 'ready'|'build', levels: [5 looks] }`
  (120 founding).
- `src/game/house/crates.json`: the 5.2 table with `oddsVersion`, `cards`, `odds`, `guaranteed?`, `unlockMins`,
  `gems?`, and the pity numbers. The UI's odds sheet, the roll and the tests all read this one file.
- `src/game/house/levels.json`: the 7.1 table.
- `src/game/house/regions.json`: the 8.2 table.
- `src/game/house/house.ts` (pure logic, no imports at run time, like `progress.ts`), `src/store/gems.ts` (the wallet),
  `src/store/house-policy.ts` (age x storefront x platform x live into flags).

### 14.2 Saved state (`tsu.house`, version 1)

```ts
type Rarity = 'C' | 'R' | 'E' | 'L';
type CrateKind = 'road' | 'goldroad' | 'lockbox' | 'tote' | 'daily' | 'weekly' | 'orange' | 'gold' | 'case';
interface Sealed { serial: number; kind: CrateKind; src: 'road' | 'pursuit' | 'venue' | 'daily' | 'weekly' | 'shop';
  earnedAt: number; unlockMins: number; startedAt: number | null; contents: string[]; oddsVersion: string;
  paidGems?: number; returnableUntil?: number }
interface HouseState {
  v: 1;
  keysAt: number | null;                 // the first walk-in: level 1
  level: number;                         // 1..12
  build: { to: number; startedAt: number; mins: number } | null;
  cards: Record<string, number>;         // card id -> copies held
  wish: string | null;
  slots: Sealed[]; porch: Sealed[]; bays: 1 | 2;
  rpSeen: number; rpCarry: number; roadCount: number;   // the Road Crate meter
  pity: { L: number; E: number };
  daily: { day: string; lockboxes: number; tote: boolean };
  stampsPaid: string[];                  // passport stamps that already gave a Tote
  counter: { day: string; offers: { card: string; left: number; price: number }[]; week: string; legendary: { card: string; left: number } | null };
  placed: Record<string, string>; wearing: string[]; liveries: Record<string, string>; touches: string[];
  favours: { week: string; id: string; done: boolean };
  history: { serial: number; kind: CrateKind; at: number; contents: string[]; src: string }[];   // last 500
  seq: number; seed: string; clockMax: number;
}
```

The gem wallet (`ocu.gems`, test mode in this browser or app; the server's ledger live):

```ts
interface GemTx { id: string; at: number; kind: 'earn' | 'buy' | 'spend' | 'refund' | 'return'; amount: number;
  bucket: 'earned' | 'bought'; reason: string; appleTxn?: string; test: boolean }
interface GemWallet { v: 1; earned: number; bought: number; ledger: GemTx[];
  limit: { cents: number; raiseTo?: { cents: number; at: number } }; month: { key: string; cents: number } }
```

Bought gems are credited once per Apple transaction id (idempotent), and the transaction is `finish()`ed only after the
credit is saved; unfinished transactions re-deliver at launch.

### 14.3 Migration

- **New key** `tsu.house`: a missing save is a fresh house with no keys. Progress (`tsu.progress` v1) is not touched.
- **Profile** (`tsu.profile`, no version bump; the field-default path `homes` already uses): if `homes` holds
  `orangewood`, remove it, **add 8,000 cash back** (its price), set `house.keysAt = now` (they owned it, so they hold
  the keys at once) and, if `home` was `orangewood`, the house is home. `garageSlots` adds +1 when the house has keys,
  so the slot count is unchanged for them and gained by everyone else at level 1.
- **Owners of other homes** keep them as they are until the owner decides (16).
- Tests: a v1 profile with and without the Orangewood, with it as `home`, with other homes; slot counts before and
  after equal; cash +8,000 once (a second load doesn't pay twice: the house's `keysAt` marks it).

---

## 15. Build slices, each with its tests

| Slice | What | Tests (all must pass; `npm test --only=house` plus the touched groups) |
| --- | --- | --- |
| 1. Economy core (no UI) | `house.ts`, the four JSON files, `gems.ts` in test mode, `house-policy.ts`, a TypeScript port of the simulator | odds sum to 100; fair-value rule; flat rate; no-power and no-cash scans; seeded determinism (same seed, same contents); chi-square of 100,000 rolls per crate within tolerance; pity counters; roll-down; Gold Leaf leaves the pool; Renown arithmetic; levels need all four; clock-rollback freeze; wallet never negative; refunds only from bought; 24 h return; policy matrix (every bracket x storefront, unknown fails closed); migration cases; the sim's engaged-free median within 36 to 48 weeks, no spending row under 18 weeks, and each Counter spending row at least as fast as the chest row at the same budget |
| 2. The house in the world | Drive to the studio, park, get out, walk up (the brief's slice 2), level 1 | Playwright: arrive, keys granted once, the start point works |
| 3. House screens | Slots and porch, the collection book, the odds sheet, the Counter, decor placement, wardrobe | copy test (banned words, money twins, no ticking clock); the Buy button is unreachable without the sheet and the Counter comparison line; the line's numbers match `crates.json` and the week's stock; reduced motion |
| 4. Free sources | Road Points meter, Pursuit Lockbox, venue Totes, Daily Crate, Weekly Strongbox, gems from goals | an ad-continued run gives nothing; Auto-drive gives nothing; Unleashed earns no faster; goal cash unchanged (existing `tests/progress.mjs` passes untouched) |
| 5. Gems with Apple (the Mac step) | Consumables in `iap.ts`, the wallet in native storage, then the server ledger and notifications before live | StoreKit sandbox purchase credits once; refund drops bought gems; under-13 can't reach a pack; caps enforced |
| 6. Regions and age | Storefront table, Declared Age Range, the age-rating answer (Loot Boxes: Yes), review notes | each storefront row; storefront change mid-session |
| 7. Seasons | Season collections, Season Road | season cards stay after the season; the top goal unchanged |

---

## 16. Open decisions for the owner (TODO)

- The other eight homes: keep selling them for cash as start points, hide them from sale (owners keep them; this
  design's recommendation), or retire them with a full cash refund.
- The adult monthly cap: $30 default and $100 ceiling are proposals.
- Pack prices and the flat rate (proposals, TODO); the gem product ids (`com.topspeedoc.ultra.gems_*`).
- Answer "Loot Boxes: Yes" (16+ in Australia), or ship the first app version without the Chest Shop and answer No.
- The first storefronts for the app (this design assumes the US first).
- Heat 5 as the level 8 gate, or Heat 4 (a skill wall for some players).
- A support email for purchase help (TODO, as in the Store).
- A lawyer's hour on the Chest Shop, the age rules and Brazil before any paid crate is sold.
