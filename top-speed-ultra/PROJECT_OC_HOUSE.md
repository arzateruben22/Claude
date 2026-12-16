# PROJECT_OC_HOUSE: the Orangewood Studio (the house, its chests and gems)

- **Status:** the design to build. This is the synthesis of two independent designs, judged against each other on
  2026-12-16 (PT). Slices 1 and 2 are ready to start. Nothing is sold, and the store stays in test mode.
- **Written by:** an Opus 5.5 judge-and-synthesis pass. Fable 5.1 is at its weekly limit until Dec 20, 2:00 PM PT; a
  Fable adversarial review is queued and every number below is built to be rerun (§17).
- **Files:**
  - this document: `/home/user/house/PROJECT_OC_HOUSE.md` (slice 1 copies it to `top-speed-ultra/PROJECT_OC_HOUSE.md`)
  - the free-path simulator: `/home/user/house/house-sim.mjs` (Node 18+, no dependencies, seeded)
  - the two designs it judges: `/home/user/house/designs/engagement.md` (with `engagement-sim.mjs`) and
    `/home/user/house/designs/fairness.md` (with `fairness_sim.py`, `fairness_odds.py`, `fairness_sim_results.md`)
  - the owner's brief: `top-speed-ultra/owner-refs/briefs/house-2026-12-16.md`; the decision:
    `owner-refs/DECISIONS.md` (2026-12-16)

## 0. Summary

- **One house for everyone:** a one-room studio over Mara's tyre shop on East Orangewood Avenue, about 170 m from
  Diamond Boulevard's lot. Mara gives you the key after your first 5 active miles. You drive there on the Anaheim
  streets, park in the shop's forecourt, get out, and walk up.
- **The Town Hall:** ten house levels, from The Studio to **Landmark**. Each needs cash (earned by driving), Style (from
  cards), active miles, venue rungs and, at the top, 26 lived-in weeks. Eight rooms, three tiers each, built by crews
  in real time.
- **Cards:** 80 cosmetic cards in 8 themed collections (decor, outfits, posters, emotes, frames). Duplicates and cash
  level them to 5. Each collection's Legendary is a house feature (a neon that lights the facade, a jukebox that plays
  the game's radio).
- **Crates, Clash style:** earned by driving (one per 15 active miles), Pursuit, venues, the weekly challenge, lived-in
  weeks and the Season Road. Slots, a bench that works through them by itself, a porch and a mailbox. Contents are
  sealed when earned. Odds are on every crate.
- **Gems:** earned free (about 116 a week for a regular player in the first half-year) or bought through Apple in the
  iPhone app at a flat 1 cent a gem. Gems buy **chosen card copies** (no chance, any age), and, for adults where the
  law allows (the US at launch), **gem crates** with better odds and **time** (speed-ups, an early slot, an early
  crew). Gems never buy cash, power, XP, miles, cars, or anything in the store.
- **The hard goal:** Landmark. Simulated (200 seeds, mid cash): a regular free player reaches it in week **43**
  (p90 45); a casual free player in week **134**; a dedicated free player in week **29**. Money helps but cannot buy
  the top: $9.99 a month brings a regular player's Landmark 2 weeks sooner; $49.99 a month, 9 weeks sooner (21%);
  nobody, at any spend, before week 26. Gem crates are never faster than buying chosen copies with the same gems.
  After Landmark comes **Masterwork** (every card at level 5): week 60 for a regular free player.
- **What changes in the store's rules:** `PROJECT_OC_MONETIZATION.md` rules 5 and 6 are rewritten (§15, exact text).

## 1. The owner's ask, and the rules

### 1.1 The ask (verbatim, `owner-refs/DECISIONS.md`, 2026-12-16)

> "And start working on the house feature now but let's just stick with one house and make it near diamond boulevard
> - the goal should having users be very engaged and have more than driving and the social interaction to look
> forward too. They should want to seek progress and want to hit a goal of having something that's hard to attain and
> well make there be loot boxes to incorporate a clash of clans and / or clash royale style type of play where buying
> gems isn't necessary for getting to the top but it helps with unlocking features or greater chances of unlocking
> cards / features, etc."

DECISIONS.md records that this replaces "No random paid rewards (no loot boxes), no premium currency" (2026-10-16) for
the house's progression only.

### 1.2 The rules this design is held to

From `top-speed-ultra/CLAUDE.md` (store rules, updated 2026-12-16) and the task:

| # | Rule | Where this design meets it |
| --- | --- | --- |
| R1 | Never sell power: nothing that changes how a car drives or scores | §5.1 (cards are cosmetic; no family touches a car's handling, speed, score, XP or earnings), §7.2 |
| R2 | Never sell credits: gems never become cash | §7.2; `house-sim.mjs --check` scans every crate and gem path for cash writes |
| R3 | The top is reachable free by playing, in a reasonable time | §8, §14 (regular free week 43, p90 45; checked at p90 52 or under at low, mid and high cash) |
| R4 | Odds shown before every chest purchase (App Store 3.1.1) | §6.5 (the odds sheet on every crate, free or paid; a buy needs the sheet for the current odds version) |
| R5 | Gems through Apple in-app purchase in the iPhone app (bundle `com.topspeedoc.ultra`) | §7.3 (six consumables); the web build sells none |
| R6 | The real-money cost beside every gem price | §7.2 (every price renders as "150 gems ($1.50)") |
| R7 | Paid chests off where the law bans them | §10.4 (a storefront allow-list that fails closed: US only at launch) |
| R8 | Purchases 13+ | §10.2 (under 13: no purchases; 13 to 17: a parent's yes, direct copies only; chance and time 18+) |
| R9 | Honest claims: multiplayer is roadmap only | §9 (the house's people are the game's own characters; no fake players, no invites) |
| R10 | Our own brands and art | §5.2 (every name ours; checked against `src/` and the cast files) |
| R11 | Test mode until the owner says live | §16 (slices 5 to 7 run against the StoreKit test configuration) |
| R12 | Nothing sold before it exists | §5.1 (a card family enters any pool only when it works in the game; no paid crate until its whole pool is live) |
| R13 | Everything the game has today stays free | §12 (every existing payout, unlock and venue unchanged) |

## 2. Judging the two designs

Scored 1 to 10 on the five criteria the task set. The owner's first aim is engagement ("the goal should [be] having
users be very engaged"), so the weighted total counts engagement twice.

| Criterion | Engagement-first (`engagement.md`) | Fairness-first (`fairness.md`) |
| --- | ---: | ---: |
| Engagement: would a player come back daily for months? | **9** | 6.5 |
| Fairness: top reachable free in reasonable time; no pay-to-win; no dark patterns | 6.5 | 6 |
| Compliance: the rules, the law, Apple; sources checked | 6.5 | **8** |
| Fit with the existing game and its honest claims | 7 | 7.5 |
| Buildability in slices | **7** | 6.5 |
| **Total (weighted total, engagement x2)** | **36 (45)** | 34.5 (41) |

**Winner and spine: the engagement-first design.** Why, criterion by criterion:

- **Engagement.**
  - Engagement-first: a real Town Hall (10 levels, 8 rooms, crews, 296 h of builds), a daily rhythm (Mara's Box every
    4 h, Mara's Counter, drop-ins, the Heat Crate), a weekly rhythm (Weekly Crate, lived-in weeks), a 28-day Season
    Road built on the Road Points players already earn, a friendship ladder and parties with the game's own people,
    and a long tail (Masterwork, season cards). Its sim is minute-accurate (check-in times, the bench, the porch).
  - Fairness-first: sound but thinner. Its loops are mostly "open crates, level cards"; the 8-week season is slow;
    its sim steps in whole days and ticks crate timers 24 h a day, so it cannot see the porch filling or the bench
    idling.
- **Fairness.**
  - Engagement-first: money's effect is modest (4 to 7 weeks of about 40) and the 26 lived-in weeks are a floor money
    cannot buy. But its gem crates are worth **1.27 times** their price at its own direct-buy prices, a standing nudge
    toward chance; teens can buy speed-ups; streak gems add a loss-aversion hook; a refund can push the gem balance
    negative and pause purchases for 30 days (close to the account-locking the FTC fined Epic for).
  - Fairness-first: excellent guardrails (the fair-value rule, chance and time 18+, no claw-backs, a 24 h return of an
    unopened paid crate) but its own table shows money compressing the top by up to **55%** (engaged free 42 weeks vs
    19 at $99.99 a month; casual 152 vs 63 at $9.99 a month), which is pay-to-progress in the EU proposal's sense.
- **Compliance.**
  - Fairness-first is the more thorough: dated sources, a storefront switch table that fails closed, Brazil's decree,
    the EU Digital Fairness Act proposal, Korea off. Its weak point: the Chest Shop is **on** in the EU, the UK and
    Australia at launch, during the EU's coordinated action against virtual currencies.
  - Engagement-first missed the DFA proposal (Nov 2026) and Brazil's Decree 12.880/2026, and its livery cards would
    sell a feature (the livery layer) that is still `build` in `cosmetics.json`.
- **Fit.**
  - Both put the house at Orangewood, and neither noticed that `homes.ts`'s Orangewood point (33.794, -117.879)
    projects onto the CA-57 South off-ramp (ramp 1142), 9 m from it, with no building within 80 m (§4.1).
  - Engagement-first invents two bartenders (Tavo, Lalo) where the cast already has staff; fairness-first references
    the Loop Lab, which lives in `../top-speed-oc/` and must be left as it is.
- **Buildability.**
  - Engagement-first: 80 cards, one data file the sim reads, six slices with named tests.
  - Fairness-first: 120 cards (a large art budget), an 8-week season and Renown on top of levels.

**What the synthesis takes from the fairness-first design (grafts):**

1. The **fair-value rule**: a gem crate's expected contents at direct-buy prices are within 5% of its price (both are
   0.98x and 1.01x here; the engagement design's were 1.27x).
2. **One copy per draw**; a card that reaches its maximum (held plus sealed copies) **leaves the pool**; **pity
   counters**; contents **sealed when earned**.
3. **Chance and paid time are 18+**; an unknown age counts as under 18. Teens buy gems only with a parent's yes, and
   spend them only on chosen copies.
4. **Refunds never take the balance below zero, never claw back cards, never lock or pause the account.**
5. **Return an unopened gem crate within 24 h** for its gems.
6. **Gem crate prices equal one pack exactly** (500 and 1,000), so "Buy with Apple" is one step with no stranded gems
   (a direct-money route to the crate, as the FTC's Genshin order is reported to require).
7. The **three-tab odds sheet** (Odds, Your odds, What it's worth) and the line comparing a chosen copy's price.
8. **No streak gems.**
9. The **storefront switch table, failing closed**, with Korea fully off and Belgium, Brazil and Japan crates off.
10. **Themed collections** whose Legendary is a house feature; gems for finding a whole collection.
11. The **existing cast** instead of new names.
12. The **bench works through the line by itself** (the Clash Royale lesson: it dropped chest slots and timers on
    March 31, 2025).
13. **A wallet in two buckets** (earned, bought); earned gems are spent first.

**Added in the synthesis (neither design had them):**

- **Roll-down only.** A draw rolls its rarity, then the rarities below; never up. A draw with nothing left at or below
  its rarity gives **Spare Parts**, which buy a chosen copy at the Workbench. (Rolling up made the long tail collapse.)
- **Epic 150 and Legendary 600 gems** for a chosen copy (at the engagement design's 125 and 500, this synthesis's
  $49.99-a-month row reached Landmark 26% sooner than free at high cash).
- **Mara's Counter** sells each offer once: a Common and a Rare each day, an Epic and a Legendary each week (so a
  player who never plays Mondays still sees the Epic).
- **A lived-in week earned by daily goals brings a Chrome Crate**: the catch-up for players who drive less.
- From the **EU DFA proposal**: a **"Hide gem crates"** setting for everyone, and an `euMinorGemsOff` switch.
- From the **engagement design**, kept over the fairness design: the **US-only allow-list** for gem crates and, at
  launch, for gem packs.
- **The location fix** (§4.1) and the city-mode arrival (§16.2).

## 3. The loops

### 3.1 Session (10 to 40 minutes)

1. **Drive.** Every **15 active miles** earns a drive crate (active, as `progress.ts` defines it: above 40 mph, an
   input within 30 s, not Auto-drive; paid cars earn at the 231 mph cap, so they earn crates no faster).
2. **Go out.** Time at Diamond Boulevard or Vega & Vinnie's completes the daily venue goal (a Boulevard Crate). The
   first visit, Regular and Local legend each give gems and a Boulevard Crate, once.
3. **Come home.** Drive to the studio, get out, walk up. Open what is ready, level cards with cash, buy at Mara's
   Counter, place decor, start a build, talk to whoever dropped in.
4. **Leave something running.** The bench keeps working through the slots, and a crew keeps building, while you are
   away.

### 3.2 Daily

- **Daily goals, as today.** Their cash is unchanged. All three done adds **5 gems**.
- **Mara's Box.** One draw, every 4 hours, opened at once. Up to **3 wait** (12 hours: a night's sleep loses nothing).
- **Mara's Counter.** Cash only, never gems. Today's Common (2 copies, 300 cash) and Rare (1 copy, 700); this week's
  Epic (1 copy, 2,500) and Legendary (1 copy, 10,000). The same offers for everyone; each can be bought once.
- **Heat Crate.** One a day, for a Pursuit run that reaches Heat 4 (not ad-continued, not Auto-drive).
- **A drop-in** (from HL2): one of the game's people stops by (§9).

### 3.3 Weekly

- **The weekly challenge, as today** (its cash unchanged), plus **30 gems** and a **Weekly Crate**.
- **A lived-in week:** the weekly challenge, or at least **6 daily goals** that week. Landmark needs 26.
  - A lived-in week earned by daily goals brings a **Chrome Crate** to the mailbox on Monday.
- This week's Epic and Legendary at Mara's Counter.

### 3.4 Season (28 days)

- **The Season Road:** 30 tiers of 25 **Road Points** earned this season. It reads the Road Points `progress.ts`
  already keeps; there is no new currency.
- **Rewards:** 12 gems every 3rd tier (120 a season); a Chrome Crate at tiers 5, 10, 15, 20 and 25; a Legend Crate at
  tier 30; two **season cards** (earn-only, at tiers 15 and 30). Season cards add no Style, never count for Landmark,
  and come back a year later at Mara's Counter for cash.
- Simulated: the regular player finishes all 30 tiers (314 Road Points a week); the casual player reaches tier 14.

### 3.5 Long

House levels 1 to 10 (Landmark), then Masterwork (every card at level 5), then each season's cards.

## 4. The house

### 4.1 Where it is (the location fix)

- **What `homes.ts` says today:** Orangewood Studio at (33.794, -117.879): "A one-room studio over a tyre shop, two
  blocks from Diamond Boulevard."
- **What the data says:** projected the way `homes.ts` projects (`homeXZ`: LAT0 33.72, LON0 -117.83), that point is
  game (-4537, -8182). Measured against `src/data/anaheim/drive.json` on 2026-12-16: it is **9 m from ramp 1142** (the
  CA-57 South exit to Orangewood, Diamond Boulevard's default exit) and 33 m from SR-57 South itself. No building lies
  within 80 m, and the nearest street (East Orangewood Avenue) is about 200 m away. A house there would sit on the
  off-ramp.
- **The house's building:** the `drive.json` footprint at game **(-4968.6, -8355.2)**, 47.3 x 38.0 m, 5.8 m high,
  rotation 1.81 rad.
  - On the north side of East Orangewood Avenue (z -8419), on the east side of South Dupont Drive's short east leg
    (x -5032, from Orangewood north to z -8302, a dead end): a quiet spur, right for a tyre shop's forecourt.
  - **172 m** from the centre of Diamond Boulevard's lot (-5140, -8340): a one-minute walk, a block, and you can see
    the taproom's lights from the roof deck.
  - 63 m from both South Dupont Drive and East Orangewood Avenue (centre to centreline); its west face is about 39 m
    from the Dupont east leg, which leaves room for the forecourt.
- **New `homes.ts` position:** lat **33.7956**, lon **-117.8837** (the inverse of `homeXZ` at that centre). New blurb:
  "A one-room studio over Mara's tyre shop on East Orangewood, a block from Diamond Boulevard. The 57 is at the end of
  the street."
- **Check before slice 2 merges:** an overhead render at the new point (the anaheim render tools), and that
  `Game.nearestExit` for Orangewood still picks a CA-57 exit.

### 4.2 How you get it

- **The key.** Mara gives it free after your first **5 active miles**. Players who already have 5 get it on first
  load. The first time you arrive, a short scene: Mara at the shop counter, "You've been parking out front for a
  week. Here." Then you walk up.
- **Players who bought Orangewood** (8,000 cash through `ProfileBook.buyHome`): the 8,000 back once, and the
  earn-only **First Tenant** frame. Orangewood stays in their `profile.homes`, so `garageSlots` does not change.
- **Everyone else** gets `orangewood` added to `profile.homes` with the key: the same 1 garage slot a buyer had.
- `sellHome('orangewood')` refuses from then on. The Homes menu shows it as "Yours: the house" with no price.
- **The other eight homes** stay on sale for credits, as they are (§18, Q5).

### 4.3 House levels (the Town Hall)

| HL | Name | Cash | Build | Style | Other gates (all earned) | What it opens |
| --- | --- | ---: | ---: | ---: | --- | --- |
| 1 | The Studio | 0 | - | - | the key | The studio (6 decor spots); 2 crate slots, the porch (3), the mailbox; the card book; Mara's Box and Counter; 1 build crew |
| 2 | Fixed Up | 1,000 | 30 min | 5 | 20 active mi | The Trophy Wall (Founders' Road, passport stamps, Pursuit bests); drop-ins; the friendship ladder |
| 3 | The Workbench | 1,500 | 2 h | 20 | 60 mi; Diamond Boulevard first visit | The workshop and its Workbench (Spare Parts buy chosen copies); 3rd crate slot |
| 4 | The Lounge | 2,500 | 6 h | 50 | 150 mi | The lounge (photo mode at home; the emote wheel at venues) |
| 5 | Next Door | 4,000 | 12 h | 110 | 300 mi; Vega & Vinnie's first visit | The kitchen (Dinner: up to 3 guests); 4th crate slot |
| 6 | The Roof Deck | 6,000 | 24 h | 200 | 500 mi; Regular at either venue | The roof, Diamond Boulevard's lights up the street; a **2nd build crew**, free; Rooftop nights (up to 5 guests) |
| 7 | The Back Lot | 8,000 | 36 h | 310 | 800 mi; one Pursuit run to Heat 4 | The garage room (shows up to 4 of your cars; display only); the **5th crate slot** |
| 8 | The Showroom | 10,000 | 48 h | 450 | 1,200 mi; Regular at both venues | The old storefront next door: 4 plinths (cars, trophies, posters) |
| 9 | The Sign | 14,000 | 72 h | 640 | 1,800 mi; 12 lived-in weeks | A neon sign you name (text filter) on the roof, readable from Diamond Boulevard; Friday Open House |
| 10 | **Landmark** | 30,000 | 96 h | **950** | 2,500 mi; Local legend at both venues; **26 lived-in weeks**; all 40 decor cards found; all 8 rooms at tier 3 | A plaque on the building and a pin on the World Map; the Landmark frame; a Block Party once a season |

- **House-level cash:** 77,000. **Build time:** 296.5 h across nine builds.
- A crew builds one level or one room tier at a time, in real time (wall clock, with a guard against clock jumps).

### 4.4 Rooms (3 tiers each)

Tier 1 is free when the room opens. Tier 3 needs the house one level above the level that opened the room.

| Room | Opens | Tier 2 cash / build | Tier 3 cash / build | Decor spots (tier 1/2/3) |
| --- | --- | --- | --- | --- |
| Studio | HL1 | 800 / 2 h | 2,000 / 8 h | 6 / 8 / 10 |
| Trophy Wall | HL2 | 1,100 / 4 h | 2,700 / 12 h | 2 / 4 / 6 |
| Workshop | HL3 | 1,400 / 6 h | 3,400 / 16 h | 3 / 4 / 5 |
| Lounge | HL4 | 1,700 / 8 h | 4,100 / 20 h | 5 / 7 / 9 |
| Kitchen | HL5 | 2,000 / 10 h | 4,800 / 24 h | 4 / 6 / 8 |
| Roof Deck | HL6 | 2,300 / 12 h | 5,500 / 28 h | 4 / 6 / 8 |
| Garage | HL7 | 2,600 / 14 h | 6,200 / 32 h | 2 / 3 / 4, plus 4 car bays |
| Showroom | HL8 | 2,900 / 16 h | 6,900 / 36 h | 2 / 3 / 4, plus 4 plinths |

- **Room cash:** 50,400 (tier 2: 14,800; tier 3: 35,600). **The whole house:** 127,400 cash.
- 54 decor spots at tier 3: room for all 40 decor cards and the 8 signature pieces.

## 5. Cards and collections

### 5.1 What a card is

A card is a cosmetic in the **card book**. Five families, none of which changes how a car drives or scores:

| Family | What it does | Per collection | Live when (R12) |
| --- | --- | --- | --- |
| Decor | A piece you place in a room's decor spots | 2 Common, 2 Rare, 1 Legendary (a house feature) | slice 3 (the house and its decor spots exist) |
| Outfit | What your on-foot driver wears (the block people's garments) | 1 Common, 1 Epic | when the player's on-foot look can take a garment |
| Poster | A framed print for the house's walls and the Showroom's plinths | 1 Epic | slice 3 |
| Emote | A gesture on foot at the house and the venues | 1 Common | when the emote wheel ships (HL4's unlock) |
| Frame | A photo and profile frame | 1 Rare | when photo mode at home ships |

- **Liveries are deliberately not a card family:** the livery layer is still `build` (`cosmetics.json`
  `livery-pack-stripes`, `available: false`), and liveries are a store item. A crate never holds anything the store
  sells, and never anything that does not work yet.
- **A family enters a pool only when it is live** (`live: true` in `data.json`). A gem crate is off until every family
  in its pool is live. Each card's odds are the rarity's odds divided by the live, unmaxed cards of that rarity, so the
  odds sheet is generated from the live pool and gets a new `oddsVersion` whenever the pool changes.
- **80 cards:** 32 Common, 24 Rare, 16 Epic, 8 Legendary; 40 decor.

### 5.2 The eight collections (every name ours)

Names were checked against `src/` (store catalog, paints, cast, venues) on 2026-12-16; none repeats a store item or a
real business. The Legendary of each is a house feature.

| Collection | Decor C, C | Decor R, R | Decor L (house feature) | Outfit C / Outfit E | Poster E | Emote C | Frame R |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tyre Shop | Hubcap Clock; Shop-Rag Curtains | Tyre-Stack Table; Compressor Lamp | **Restored TYRES Neon** (lights the facade at night) | Shop Tee / Canvas Work Jacket | "Mounted and Balanced" | Wipe Your Hands | Tread Mark |
| Diamond Nights | Yard Chair; Lawn-Game Set | Food-Truck Menu Board; Picnic Lantern | **Yard String-Light Canopy** (the roof deck) | Boulevard Beanie / Boulevard Varsity | "Last Call on the Boulevard" | Cheers | Bulb Marquee |
| Game Night | Team Pennant (our own teams); Booth Cushion | Dartboard Cabinet; Scoreboard Clock | **Corner Jukebox** (plays the game's radio stations) | House Jersey / Match-Night Track Top | "Full Time" | Clap | Chalk Score |
| Coast Patrol | Scanner Radio; Cone Stack | Heat Plaque; Route Map Board | **Heat 5 Wall** (shows your Pursuit bests) | Driving Gloves / Night Run Jacket | "Heat 5" | Headlight Flash | Light Bar |
| Freeway Signs | Mile Marker; Reflector Lamp | Exit-Number Plate; Route Shield Print | **57 North Gantry Panel** (over the garage bays) | Hi-Vis Vest / Interchange Bomber | "Orange Crush" | Point the Way | Green Sign |
| Orange Groves | Orange Crate Shelf; Grove Ladder | Crate-Label Print; Smudge-Pot Lamp | **Packing-House Crate Wall** (the Showroom) | Picker's Cap / Grove Field Jacket | "Anaheim Valencias" (our label art) | Toss an Orange | Crate Label |
| Golden Hour | Sunset Throw Rug; Copper Planter | Rattan Lounge Chair; Amber Pendant | **Sunset Window** (the studio's west wall) | Linen Shirt / Golden Hour Overshirt | "Sunset on the 57" | Shade Your Eyes | Amber Glow |
| Night Drive | Neon Clock; Cassette Shelf | Radio-Dial Lamp; Night Map Light Box | **Midnight Neon Wall** (cycles with the game's clock) | Night Hoodie / Reflective Track Jacket | "Lights Out" | Key Toss | Neon Tube |

**Finding a whole collection** (every card at least level 1) gives **40 gems**, once per collection. No prize anywhere
depends on completing a set from paid crates (Japan's kompu gacha line): the only set gates (all 40 decor for
Landmark, a collection's 40 gems) are met by free crates, the Counter and Spare Parts.

### 5.3 Earn-only (never in any crate, never sold, no Style)

- **Signature pieces:** one per friend at friendship level 5 (§9): Mara's Tyre Iron, Jun's Wind-Tunnel Model, Sal's
  Courier Bag, Dee's Meet Banner, Nina's Test Helmet, Rocío's Darts Case, Leila's Taproom Tap Handle, Jordy's Lot
  Attendant's Flag.
- **Season cards:** two a season (§3.4).
- **Plaques:** First Tenant (Orangewood buyers), Landmark, Masterwork.
- **Never in any pool:** the store's items (Founders finishes, badges, the OC Hypercar, the Rovente, Remove ads), the
  cash items (Marina Teal, the venue Local legend paints), passport badges, anything founder-only.

### 5.4 Levels, Style and copies

A card is found at level 1. Copies plus cash level it to 5. A card's **Style** is its base times its level; the
house's Style is the sum. House levels need Style.

| Rarity | Base Style | Extra copies for level 2 / 3 / 4 / 5 | Copies to max (with the first) | Cash for level 2 / 3 / 4 / 5 | Cash to max |
| --- | ---: | --- | ---: | --- | ---: |
| Common | 1 | 2 / 4 / 10 / 20 | 37 | 25 / 60 / 120 / 250 | 455 |
| Rare | 2 | 2 / 4 / 8 / 14 | 29 | 50 / 120 / 250 / 500 | 920 |
| Epic | 4 | 1 / 3 / 6 / 14 | 25 | 120 / 250 / 500 / 1,000 | 1,870 |
| Legendary | 8 | 1 / 2 / 4 / 10 | 18 | 250 / 500 / 1,000 / 2,000 | 3,750 |

- **Maximum Style:** 1,040 (Common 160, Rare 240, Epic 320, Legendary 320). **Landmark needs 950.**
- **Masterwork** (every card at level 5): 2,424 copies and 96,560 cash.
- Levels change a card's look: 2 a second colourway, 3 a detail or animation, 4 a third colourway, 5 a gold-leaf
  finish.

## 6. Crates

### 6.1 Kinds, and how each is earned

| Crate | Earned by | Unlock time | Draws |
| --- | --- | --- | --- |
| Mara's Box | Every 4 h from the shop downstairs (up to 3 wait) | opens at once | 1 |
| Road Crate | The drive cycle (15 of every 20 drive crates) | 3 h | 4 |
| Chrome Crate | The drive cycle (4 of 20); Season Road tiers 5, 10, 15, 20, 25; a lived-in week by daily goals | 8 h | 5 + 1 |
| Heat Crate | A Pursuit run to Heat 4, once a day | 8 h | 5 + 1 |
| Boulevard Crate | The daily venue goal; each passport rung (first visit, Regular, Local legend) | 4 h | 3 + 1 (outfits, emotes, frames only) |
| Weekly Crate | The weekly challenge | 12 h | 8 + 1 + 1 |
| Legend Crate | The drive cycle (1 of 20); Season Road tier 30 | 24 h | 7 + 1 (a Legendary you lack first) |
| Gold Key Crate | 500 gems ($5.00), 18+, where on | opens when you tap Open | 8 + 1 |
| Showroom Crate | 1,000 gems ($10.00), 18+, where on | opens when you tap Open | 10 + 1 |

- **The drive cycle:** `RRCRRRCRRRRCRRRCRRRL`, one crate per 15 active miles, repeating (300 miles a cycle).
- Gem crates draw from **the same pool** as the free ones (all live cards); there is no paid-only card.

### 6.2 Slots, the bench, the porch, the mailbox

- **Slots:** 2 at HL1, 3 at HL3, 4 at HL5, 5 at HL7. A crate unlocks only in a slot.
- **The bench works through the slots by itself,** oldest first, one crate at a time, while you are away. A finished
  crate waits, ready, until you open it.
- **The porch** holds 3 more. When slots and porch are full, the **drive cycle waits**: your miles still pay cash,
  Road Points and progress, and the next drive crate comes when there is room. Nothing is taken away. The HUD says
  "Bench full: your next crate waits for room", never a countdown and never "you're losing".
- **The mailbox** holds every other crate (Heat, Boulevard, Weekly, Season, the lived-in Chrome) without limit, for
  good.
- Simulated (one seed each): a regular player's drive cycle waited for 210 miles in 63 weeks (14 crates' worth); a
  dedicated player's for about 60% of their mileage (16,775 of about 26,900 miles in 48 weeks). That is the soft cap on
  how fast driving alone fills a book; dedicated players still reach Landmark near the floor (week 29).

### 6.3 The exact odds (per draw; `node house-sim.mjs --odds`)

Each card's chance is the rarity's chance divided by the live, unmaxed cards of that rarity. The column below assumes
all 80 cards live and none maxed (32 Common, 24 Rare, 16 Epic, 8 Legendary; the Boulevard pool: 16 Common, 8 Rare, 8
Epic).

| Crate | Draws | Common | Rare | Epic | Legendary | Each Common / Rare / Epic / Legendary card, per draw | P(at least 1 Epic or better) | P(at least 1 Legendary) | Value at direct-buy prices |
| --- | ---: | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: |
| Mara's Box | 1 | 80% | 19% | 1% | 0% | 2.50% / 0.79% / 0.063% / - | 1.0% | 0.0% | 15 gems |
| Road Crate | 4 | 75% | 22% | 2.6% | 0.4% | 2.34% / 0.92% / 0.163% / 0.050% | 11.5% | 1.6% | 82 gems |
| Chrome Crate | 5 | 65% | 30% | 4.4% | 0.6% | 2.03% / 1.25% / 0.275% / 0.075% | 31.9% | 4.9% | 182 gems |
|  | 1 | 0% | 88% | 10% | 2% | - / 3.67% / 0.625% / 0.250% |  |  |  |
| Heat Crate | 5 | 64% | 30% | 5% | 1% | 2.00% / 1.25% / 0.313% / 0.125% | 100.0% | 10.6% | 322 gems |
|  | 1 | 0% | 0% | 94% | 6% | - / - / 5.875% / 0.750% |  |  |  |
| Boulevard Crate | 3 | 67% | 28% | 5% | 0% | 4.19% / 3.50% / 0.625% / - | 22.8% | 0.0% | 110 gems |
|  | 1 | 0% | 90% | 10% | 0% | - / 11.25% / 1.250% / - |  |  |  |
| Weekly Crate | 8 | 62% | 30% | 7% | 1% | 1.94% / 1.25% / 0.438% / 0.125% | 100.0% | 16.8% | 493 gems |
|  | 1 | 0% | 88% | 10% | 2% | - / 3.67% / 0.625% / 0.250% |  |  |  |
|  | 1 | 0% | 0% | 92% | 8% | - / - / 5.750% / 1.000% |  |  |  |
| Legend Crate | 7 | 58% | 33% | 7.5% | 1.5% | 1.81% / 1.38% / 0.469% / 0.188% | 100.0% | 100.0% | 852 gems |
|  | 1 | 0% | 0% | 0% | 100% (one you lack first) | - / - / - / 12.500% |  |  |  |
| **Gold Key Crate (500 gems, $5.00)** | 8 | 52% | 34% | 11% | 3% | 1.63% / 1.42% / 0.688% / 0.375% | 78.5% | 26.3% | 490 gems (**0.980x**) |
|  | 1 | 0% | 72% | 22% | 6% | - / 3.00% / 1.375% / 0.750% |  |  |  |
| **Showroom Crate (1,000 gems, $10.00)** | 10 | 43% | 35% | 15.5% | 6.5% | 1.34% / 1.46% / 0.969% / 0.813% | 100.0% | 59.1% | 1,011 gems (**1.010x**) |
|  | 1 | 0% | 0% | 80% | 20% | - / - / 5.000% / 2.500% |  |  |  |

A million-crate check (`--mc=<crate>`) draws through the same code and compares with the table (chi-square). Run on
2026-12-16 with 200,000 crates: Showroom 2.19 on 3 df; Road 7.02 on 3 df (critical value at 0.999: 16.27); Legend
4.43 on 3 df.

### 6.4 The pool rules (all on the odds sheet)

1. **One copy per draw.**
2. **A card at its maximum leaves the pool**, counting copies already sealed in crates you hold; a duplicate is never
   wasted.
3. **Roll-down only.** If a rarity has no card you can still use, the draw becomes the next rarity down that has one.
   It never rolls up.
4. **Spare Parts.** A draw with nothing left at or below its rarity gives Spare Parts: Common 1, Rare 3, Epic 12,
   Legendary 50. At the Workbench (HL3), Parts buy one chosen copy of a card you have found, at the gem price in Parts
   (Common 10, Rare 30, Epic 150, Legendary 600). Parts are earned only: never sold, never gems.
5. **Pity.** In crates of 3 or more draws: after 10 such crates in a row without an Epic or better, the next one's
   first draw is an Epic; after 30 without a Legendary, the next one's first draw is a Legendary. The sheet shows your
   counters ("Legendary guaranteed in 12 crates").
6. **Sealed when earned.** Contents are rolled once, when the crate is earned or bought, from a seeded generator
   (`seed = hash(save seed, crate serial)`), with pity applied in the order crates are earned. Speeding a crate up
   changes when you see it, never what is in it.
7. **The Legend Crate's last draw** is a Legendary you do not have yet, while one exists.
8. **Never tradeable, never giftable**, now or when accounts exist (it keeps any real-money market out).

### 6.5 The odds sheet

- An **Odds** button on every crate, free or paid, everywhere a crate appears.
- **Three tabs:**
  - **Odds:** the table row above, for this crate, with the odds version and its date.
  - **Your odds:** each card's exact chance per draw for you now (maxed cards removed, roll-down and Parts explained
    in a sentence when they apply: "All your Legendaries are maxed: this crate's Legendary draws are Epics"), and your
    pity counters.
  - **What it's worth:** the expected copies by rarity, and the value at chosen-copy prices; for a gem crate, its
    price beside it ("Worth about 1,011 gems at chosen-copy prices; costs 1,000"). And the line: "Or choose the card:
    an Epic copy is 150 gems ($1.50)".
- **Before a gem crate purchase** the sheet opens first. The first purchase under each new odds version needs a tap on
  "I've read the odds".

### 6.6 Mara's Counter (cash only)

| Offer | Copies | Cash | When |
| --- | ---: | ---: | --- |
| Today's Common | 2 | 300 | each day; buy once |
| Today's Rare | 1 | 700 | each day; buy once |
| This week's Epic | 1 | 2,500 | Monday to Sunday; buy once |
| This week's Legendary | 1 | 10,000 | Monday to Sunday; buy once |

The same offers for everyone (seeded by the day or the week). The earned, no-chance path to a specific card. Gems
never buy anything at the Counter.

## 7. Gems

### 7.1 Free gems (no purchase; `node house-sim.mjs --gems`)

| Source | Gems |
| --- | ---: |
| All three daily goals | 5 |
| The weekly challenge | 30 |
| Every 3rd Season Road tier | 12 (120 a season) |
| Each house level (HL2 to HL10) | 50 (450 in all) |
| Each passport rung (first visit, Regular, Local legend), per venue | 20 / 40 / 80 (280 in all) |
| Finding a whole collection | 40 (320 in all) |
| The housewarming (with the key) | 50 |

No streak gems (a missed day costs nothing in gems). Simulated, first 26 weeks:

| Player | All three | Weekly | Season | Rungs | House levels | Collections | Housewarming | **A week** | one-off | recurring |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| casual, free | 5.4 | 2.3 | 12.9 | 6.2 | 11.5 | 12.3 | 1.9 | **53.5** | 31.9 | 21.6 |
| regular, free | 15.0 | 28.8 | 31.4 | 10.8 | 15.4 | 12.3 | 1.9 | **116.0** | 40.4 | 75.6 |
| dedicated, free | 31.7 | 30.0 | 32.3 | 10.8 | 15.4 | 12.3 | 1.9 | **134.4** | 40.4 | 94.0 |

### 7.2 What gems buy (every price shown with its money: 1 gem = 1 cent)

| Buy | Price | Who | Where |
| --- | --- | --- | --- |
| A chosen copy of a card you have found | Common 10 ($0.10), Rare 30 ($0.30), Epic 150 ($1.50), Legendary 600 ($6.00); one Legendary a day | everyone (earned gems at any age; bought gems 13+) | everywhere |
| Gold Key Crate | 500 ($5.00) | 18+ | gem-crate storefronts (US at launch) |
| Showroom Crate | 1,000 ($10.00) | 18+ | gem-crate storefronts |
| Open a crate now / finish a build now | 10 gems an hour left, rounded up ($0.10 an hour); linear, no "almost done" price | 18+ | gem-crate storefronts (paid time is off in Belgium, Brazil and Japan with crates) |
| The 5th crate slot before HL7 | 400 ($4.00) | 18+ | same |
| The 2nd build crew before HL6 | 500 ($5.00) | 18+ | same |

**Gems never buy:** cash (credits), XP, active miles, Road Points, lived-in weeks, passport rungs, memberships,
house levels or Style directly, car unlocks, anything in the store's catalog, or anything that changes how a car
drives or scores. Gems never expire, never turn back into money, and cannot be traded or gifted.

### 7.3 Gem packs (Apple consumable in-app purchases, iPhone app only)

| Product id | Price (US) | Gems |
| --- | ---: | ---: |
| `com.topspeedoc.ultra.gems.100` | $0.99 | 100 |
| `com.topspeedoc.ultra.gems.200` | $1.99 | 200 |
| `com.topspeedoc.ultra.gems.500` | $4.99 | 500 |
| `com.topspeedoc.ultra.gems.1000` | $9.99 | 1,000 |
| `com.topspeedoc.ultra.gems.2000` | $19.99 | 2,000 |
| `com.topspeedoc.ultra.gems.5000` | $49.99 | 5,000 |

- **Flat rate, no bonus gems,** so the money beside a price is exact and no pack is a "better deal" to chase.
- **One-step buys:** a gem crate's price equals one pack, so "Buy with Apple" on a crate buys that pack and the crate
  together (no gems left stranded).
- **The licence line** (California AB 2426) on the pack sheet: "Gems are a licence to use in-game items. They are not
  money and have no cash value."
- **The web build sells no gems.** Earned gems work everywhere.

### 7.4 The wallet

- **Two buckets:** earned gems and bought gems. **Earned gems are spent first.**
- Earned gems live in the device save (`tsu.gems`); bought gems live in a server wallet keyed to the account (slice 6:
  the App Store transaction id written once, `finish()` only after the grant is stored; restore follows the account).
  Until that wallet exists, packs run only against the StoreKit test configuration and test gems are wiped at live.
- **A ledger** of every change (last 500 on the device; all on the server for bought gems).

### 7.5 Refunds and disputes

- An Apple **REFUND** for a pack removes up to that many **bought** gems, **never below zero**. Cards and crates
  already opened stay. The account is **never** locked or paused (cf. the Epic order, `PROJECT_OC_MONETIZATION.md`
  §8.1).
- **Return an unopened gem crate within 24 h** (bought crates wait sealed until you tap Open): its gems come back.
- `CONSUMPTION_REQUEST` is answered only with the player's consent (slice 6).

## 8. The hard goal: Landmark, then Masterwork

- **Landmark (HL10)** needs: 30,000 cash in hand; Style 950 of 1,040; 2,500 active miles; Local legend at Diamond
  Boulevard and Vega & Vinnie's (5 h at each); **26 lived-in weeks**; all 40 decor cards found; all 8 rooms at tier 3;
  then a 96 h build.
- **Why it is hard:** it needs months of real driving (cash and miles), going out (rungs), regular play (lived-in
  weeks) and a deep card book (Style 950 means nearly every Epic and Legendary at level 4 or 5).
- **Why money cannot buy it:** cash, miles, rungs and lived-in weeks are earned only. The 26 lived-in weeks alone mean
  nobody reaches Landmark before **week 26**, at any spend. Gems speed the card book, nothing else.
- **What it gives:** the plaque on the building, a pin on the World Map, the Landmark frame, a Block Party each season
  (Diamond Boulevard's food trucks park outside), and the sign everyone driving past sees.
- **Masterwork:** every card at level 5. A regular free player's week 60; the long tail after Landmark. Then the
  seasons' cards.

## 9. Social hooks that are honest today

Multiplayer is roadmap only. Today the house's social life is the game's own people, named and written, clearly
characters. Nothing invented poses as a real player.

### 9.1 The friends (all existing)

| Friend | Who (where they exist today) | Where you meet them |
| --- | --- | --- |
| Mara | Runs the tyre shop under the studio (`story.ts`) | Home, every day |
| Jun | Aero engineer (`story.ts`) | Drop-ins |
| Sal | Courier (`story.ts`) | Drop-ins |
| Dee | Runs a car meet (`story.ts`) | Drop-ins |
| Nina | Vela test driver (`story.ts`) | Drop-ins |
| Rocío | The house player at Vega & Vinnie's (`onfoot/engine/sim/names.ts`) | Vega & Vinnie's, drop-ins |
| Leila | Staff at Diamond Boulevard (`onfoot/cast.ts`, `lot57/npcs.ts`) | Diamond Boulevard, drop-ins |
| Jordy | Diamond Boulevard's lot attendant (`onfoot/cast.ts`, Mateo shown as Jordy) | Diamond Boulevard, drop-ins |

No new names. (The engagement design's Tavo and Lalo are dropped.)

### 9.2 The friendship ladder (1 to 5 per friend; from HL2)

| Action | Points |
| --- | ---: |
| A drop-in at the house (one friend a day; talk to them) | +1 |
| Meeting them at their venue (Rocío, Leila, Jordy; one a day each) | +1 |
| Each guest at a party | +3 |
| Placing a decor piece they like (each friend likes one collection; once per card) | +2 |

Level 2 at 5 points (their photo on the Trophy Wall), 3 at 15 (they wear an outfit you give them to your parties), 4
at 35 (a short story scene at the house), 5 at 70 (their signature piece, earn-only). **Friendship gives no gems, no
cash, no crates.**

### 9.3 Parties

| Party | From | Guests | How often |
| --- | --- | --- | --- |
| Dinner | HL5 (kitchen) | up to 3 friends | once a day |
| Rooftop night | HL6 | up to 5 | evenings, game time |
| Open House | HL9 | every friend at level 2+, plus townspeople, labelled as such | Friday nights, 6 to 10 PM local |
| Block Party | HL10 | Diamond Boulevard's food trucks outside | once a season |

Parties give friendship points, a group photo for the Trophy Wall, and lines that react to what you have built. Never
gems, cash or a crate.

### 9.4 What we will not do

- No fake players, no "Kai just opened a Legendary" feed, no fake counts of buyers.
- No invite-for-gems, no friend codes, no "visit a friend's house" until real multiplayer exists. When it does:
  real visits, a guestbook. Still no trading.

## 10. Guardrails

### 10.1 Timers and pressure

- Every timer is the time shown; wall clock with a guard against clock jumps (on-device, a changed clock can at worst
  speed a free crate; once the server wallet exists, bought items use server time).
- **No limited-time offers** on gems or crates: no countdowns, no "last chance", no offer after a bad draw, no prices
  personalised to the player, no bundles of gems with other things.
- **Notifications:** opt-in, at most one a day, only "a crate is ready" or "a build is done", never 9 PM to 8 AM local,
  never for offers. Under 18: off by default.
- **Nothing punishes a missed day:** Mara's Box holds 12 h; the mailbox holds forever; lived-in weeks need 6 goals,
  not 7 days; season cards come back a year later; no streak gems.
- The existing **break reminder** after an hour still fires; crate notifications never fire during one.

### 10.2 Ages (extends `ageState()` in `src/store/account.ts`)

`'unknown' | 'ok' | 'under13'` becomes `'unknown' | 'under13' | 'teen' | 'adult'`. Today's `'ok'` becomes `'teen'`
until asked again. **Unknown counts as under 18.** Apple's Declared Age Range (Texas SB 2420, California AB 1043)
overrides what the player typed when available. The month and year of birth stay on the device, so the band moves on
the birthday.

| Feature | Under 13 | 13 to 17 | 18+ |
| --- | --- | --- | --- |
| The house, free crates, cards, earned gems, the Counter, the Workbench | yes | yes | yes |
| Spend gems on chosen copies | earned gems only | yes | yes |
| Buy gem packs | **no** | with a parent's yes (recorded on the device) and Apple's Ask to Buy where used; **$10 a month by default, $20 at most** | yes; **$50 per 30 days by default**, raisable to $200 (a raise takes 72 h; a cut is at once) |
| Gem crates | no | **no** | yes, where on |
| Paid time (open now, finish now, early slot, early crew) | no | **no** | yes, where on |

- After 3 purchases in 24 hours, a **pause sheet** shows the 30-day total and one tap to continue.
- Account shows **spend this month and in all**, and every purchase.

### 10.3 Settings

- **Hide gem crates** (everyone): hides the gem crates and every paid-crate button. Off by default for adults, forced
  on where gem crates are off or under 18.
- **Notifications** (above). **Reduced motion:** crate openings skip the animation and show the cards at once.

### 10.4 Storefronts (`src/game/house/regions.json`; StoreKit `Storefront.current.countryCode`, re-read on
`Storefront.updates`; App Store Connect's per-country IAP availability is the second lock)

| Storefront | Gem packs | Gem crates (18+) | Paid time (18+) | Chosen copies with gems | Why |
| --- | --- | --- | --- | --- | --- |
| USA | **on** | **on** | **on** | on | the launch market; FTC Genshin terms met (§11) |
| GBR | off at launch | off | off | earned gems | Ukie's updated principles due late Jan 2027; owner call (§18) |
| EU/EEA (incl. NLD) | off at launch; minors off when on (`euMinorGemsOff`) | off | off | earned gems | DFA proposal; CPC action on virtual currencies |
| BEL, BRA, JPN | off | **off** | **off** | earned gems | gambling (BE, 2018); ECA Digital and Decree 12.880/2026 (BR); kompu gacha (JP) |
| KOR | **off** | **off** | **off** | **off** | not opened until reviewed (probability-item rules, a local agent) |
| AUS, CAN, NZL, others, or unknown | off | off | off | earned gems | **fail closed** until reviewed |
| Web build (no storefront) | **none sold** | off | off | earned gems | gems only through Apple |

A storefront change mid-session closes the gem crates at once; crates already bought stay. Free crates, cards and the
house run everywhere.

## 11. Compliance, with sources and dates

**How checked (2026-12-16, PT).** "Read directly" means the page was opened in this design round (the two design
passes and this one). "Search" means the claim rests on search-result summaries; the page itself was not opened.
`ftc.gov` and `chambers.com` returned ENOTFOUND from this session (outside its allowed network), so the FTC's own pages
were not read; they must be allowed in the session's network settings to check first-hand. Every "search" row is
re-read at the source before anything is sold (slice 6's gate).

| Area | Rule (date of the rule) | Source | How checked | What this design does |
| --- | --- | --- | --- | --- |
| Apple: odds | Guideline 3.1.1: "Apps offering 'loot boxes' or other mechanisms that provide randomized virtual items for purchase must disclose the odds of receiving each type of item to customers prior to purchase." | https://developer.apple.com/app-store/review/guidelines/ | read directly | The odds sheet on every crate; a gem crate cannot be bought without the sheet for its odds version (§6.5) |
| Apple: currency | 3.1.1: purchased currencies "may not expire"; a restore mechanism for restorable purchases | same | read directly | Gems never expire; bought gems in a server wallet that follows the account (§7.4) |
| Apple: IAP | 3.1.1: digital goods in the app use in-app purchase | same | read directly | Gem packs are Apple consumables in the iPhone app; the web build sells none |
| Apple: age rating | The age-rating questionnaire has a loot-box item; Australia shows a higher regional rating (16+ in the override table; 15 in one place) | https://developer.apple.com/help/app-store-connect/reference/app-information/age-ratings-values-and-definitions/ | read directly (by the designs) | Answer "Yes" when gem crates ship (slice 7); purchases 13+ and gem crates 18+ whatever the rating |
| Apple: Texas age signals | Under-18 accounts need parental consent for purchases; Declared Age Range API (announced Oct 8, 2025; SB 2420 in force for new accounts June 4, 2026) | https://developer.apple.com/news/?id=btkirlj8 ; https://macrumors.com/2026/06/03/apple-app-store-texas-sb-2420/ | read directly (news); search (MacRumors) | Age bands read Apple's signal when available (§10.2) |
| Apple: refunds | App Store Server Notifications V2 REFUND; Send Consumption Information (consent required) | https://developer.apple.com/documentation/appstoreserverapi/send-consumption-information-v1 | search | §7.5 |
| US: FTC v. Cognosphere (Genshin Impact) | Announced Jan 17, 2025: $20M; no loot-box sales to under-16s without parental consent; odds and real-money cost disclosed; reportedly a way to buy loot-box items directly with money. Court entry not confirmed | https://www.ftc.gov/news-events/news/press-releases/2025/01/genshin-impact-game-developer-will-be-banned-selling-lootboxes-teens-under-16-without-parental ; https://www.pocketgamer.biz/hoyoverse-agrees-to-20-million-settlement-with-ftc-over-loot-boxes | search (ftc.gov blocked) | Gem crates 18+; money beside every gem price; gem crates one-step with money (§7.3); every crate card also a chosen copy |
| US: FTC v. Epic | Mar 14, 2023 final order, $245M: button layouts, charges without consent, locking accounts of people who disputed | `PROJECT_OC_MONETIZATION.md` §8.1 | carried (2026-10-16) | No account lock or purchase pause after a refund; no negative balance (§7.5) |
| US: COPPA | Amended rule published Apr 22, 2025 (compliance by Apr 22, 2026); neutral age screens | https://www.federalregister.gov/documents/2025/04/22/2025-05904/childrens-online-privacy-protection-rule | search | Under 13: no purchases, no notifications (§10.2) |
| US: California | AB 2426 (in force Jan 1, 2025): "licence" wording for digital goods; AB 1043 age signals from Jan 1, 2027 | `PROJECT_OC_MONETIZATION.md` §8.1, §8.2 | carried | The licence line on the pack sheet (§7.3); age signals (§10.2) |
| US: states | No enacted state loot-box law found; New York A10709 pending | https://www.nysenate.gov/legislation/bills/2025/A10709 | search | Recheck before slice 7 goes live |
| EU: CPC key principles | Virtual currencies in games: show real-money prices, avoid layered currencies, no forced leftovers (Mar 21, 2025; soft law); coordinated action against nine companies incl. Supercell (autumn 2026) | https://www.arthurcox.com/insights/eu-consumer-protection-new-principles-for-virtual-currencies-in-video-games/ ; https://www.acm.nl/en/publications/acm-and-other-european-consumer-authorities-step-action-protect-gamers-against-deception | search | One currency, flat packs, money beside every price, crate prices equal a pack; gem sales off in the EU at launch |
| EU: Digital Fairness Act proposal | COM(2026) 1100, Nov 10 to 11, 2026 (sources differ by a day); **a proposal, not law**: paid random rewards banned for minors; a setting for every user to turn paid random rewards off; money value shown; paid currency off by default for minors; pay-to-progress barred for minors | https://www.pinsentmasons.com/out-law/analysis/digital-fairness-act-proposal-puts-video-game-monetisation-models-in-focus ; https://www.gamedeveloper.com/business/european-union-proposes-digital-fairness-act-which-could-have-major-effects-on-game-development | search; the Commission's text not read | "Hide gem crates" for everyone (§10.3); `euMinorGemsOff`; chance and paid time 18+ everywhere; EU off at launch |
| EU: PEGI | Paid random items default to PEGI 16 from June 2026 | https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul | search | Matters only for a PEGI-rated build; gem crates are off in Europe |
| Belgium | Paid loot boxes treated as illegal gambling (Gaming Commission, 2018); LS v Apple referred to the CJEU (C-47/25) | https://www.taylorwessing.com/en/insights-and-events/insights/2025/03/an-iphone-a-gambling-problem-and-the-loot-box-debate | search | Gem crates and paid time off |
| Netherlands | Raad van State, Mar 9, 2022: FIFA packs not a game of chance under Dutch law | https://www.raadvanstate.nl/actueel/nieuws/@130206/dwangsom-onterecht-opgelegd-loot-boxes/ | search | Off with the EU at launch; cards never tradeable |
| UK | Ukie's industry principles (2023: no paid random items for under-18s without parental consent; odds); DCMS four-point plan (Dec 2026); updated principles due late Jan 2027 | https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections ; https://sbcnews.co.uk/social-responsibility/2026/12/07/uk-loot-boxes-dcms-scrutiny/ | search | Off at launch; owner call after the updated principles (§18) |
| Brazil | Law 15.211/2025 (ECA Digital), in force Mar 17, 2026, art. 20: loot boxes banned in games aimed at or likely accessed by minors; Decree 12.880/2026 (Mar 18, 2026); sanctions from Nov 2026, compliance checks from Jan 2027 | https://www.mattosfilho.com.br/en/unico/brazils-eca-digital/ ; https://www.pcgamer.com/gaming-industry/brazils-president-has-signed-a-ban-on-selling-loot-boxes-to-minors-as-part-of-a-larger-online-child-safety-law ; Mayer Brown summary (search) | search; the Planalto text not read | Gem crates and paid time off; whether free, play-earned crates are covered is a counsel question (§18) |
| Australia | From Sept 22, 2024: paid loot boxes at least M; simulated gambling R18+ | https://www.classification.gov.au/classification-ratings/new-classifications-for-gambling-content-video-games | search | Off at launch (fail closed); no simulated gambling anywhere |
| Japan | Kompu gacha (a prize for completing a set from paid random draws) illegal under the Premiums Act (CAA, May 2012) | https://www.gamedeveloper.com/business/why-quot-kompu-gacha-quot-was-banned | search | Gem crates off; no set prize depends on paid crates (§5.2) |
| South Korea | Probability disclosure law in force Mar 22, 2024; punitive damages for false odds (2025); a domestic agent | https://www.legal500.com/developments/thought-leadership/punitive-damages-and-other-special-legal-provisions-for-litigation-concerning-probability-based-game-items/ | search (chambers.com blocked) | Everything paid off |
| Design context | Clash Royale removed chest slots and timers on Mar 31, 2025 (Lucky Drops; Lucky Chests from Oct 2025) | https://royaleapi.com/blog/rip-chests-2025-q1-update | search (fan site) | Our bench works by itself; the porch and mailbox; full slots never take anything away (§6.2) |

**Could not verify** (each covered by the stricter choice already made): the FTC's own pages and whether the Genshin
order was entered; the DFA's article text and its definition of a minor; Brazil's article text on free crates; the
CAA's current kompu gacha text; Korea's current rules (chambers.com blocked); the StoreKit Storefront page (did not
render for the designs).

## 12. Ties to existing systems (nothing breaks)

| System today | What the house adds | What does not change |
| --- | --- | --- |
| Active miles (`progress.ts`) | A drive crate per 15 active miles; mile gates on house levels | The definition (40 mph, input within 30 s, not Auto-drive) and the paid-car cap (crates earn at `min(mps, paid)` like miles) |
| Road Points | The Season Road reads Road Points earned this season | No new currency; every current use |
| The venue passport (`lot57`, `stoppage`) | Each rung: 20/40/80 gems and a Boulevard Crate; rungs gate HL3, HL5, HL6, HL8, HL10 | Rung times (Regular: all spots + 1 h; Local legend: 5 h) and stamps. **The house is not a passport venue**: time at home counts for no venue goal |
| Vega & Vinnie's membership (1,200 cash) | HL5 asks for the first visit (the guest pass) | Gems never buy a membership |
| The marketer job | Its cash funds the house | Unchanged |
| Daily goals, the all-three bonus, the streak | All three: 5 gems; the venue goal: a Boulevard Crate; 6 goals in a week: a lived-in week and a Chrome Crate | Every cash amount; the streak and its saver (no gems) |
| The weekly challenge | 30 gems, a Weekly Crate, a lived-in week | Every cash amount |
| Pursuit (`progress.chase(secs, heat)`) | A Heat Crate once a day at Heat 4+ (a new `chase` event, §16.1) | Founders' Road; an ad-continued run earns nothing (Game.ts already skips `chase` for it) |
| Cash (profile `credits`) | The main cash sink: 127,400 for the house, 96,560 for every card at level 5, the Counter | Cash is earned only; crates and gems never add cash |
| XP and level | Nothing | Crates and gems give no XP |
| Homes (`homes.ts`) | Orangewood becomes the house: free with the key, unsellable, moved to its building (§4.1), 8,000 back to past buyers | The other eight homes and every garage slot |
| Ads (iPhone app) | Nothing | Ads never give gems, crates or cards |
| The store (`src/store/`) | Six gem consumables in `IAP_PRODUCTS` (slice 6), behind flags | Test mode until the owner says live; every catalog price stays in dollars |

## 13. Data model and save migration

### 13.1 Files (slice 1)

All pure TypeScript under `src/game/house/` (no DOM, no Three.js), runnable under `node --experimental-strip-types`
like `progress.ts`:

| File | What it holds |
| --- | --- |
| `data.json` | Every number in this document (the sim's `CFG`), the 80 cards (id, name, collection, family, rarity, `art: 'ready' \| 'build'`), family `live` flags, the crate tables with `oddsVersion`, levels, rooms, the Season Road (epoch and length), the Counter, free-gem amounts, gem prices and pack ids |
| `types.ts` | The save types below, `Rarity`, `CrateId`, `RoomId`, `CardId`, `HouseEvent` |
| `rng.ts` | The seeded generator and string hash (the same functions as `house-sim.mjs`) |
| `odds.ts` | `pickRarity(odds, u)`, `oddsSheet(crate)` (the table rows), `yourOdds(crate, state)`, `expectedValue(crate)` |
| `cards.ts` | `levelOf`, `copiesToNext`, `style(state)`, `openPool(state, pool)`, `drawCard(state, pool, rarity, rng)` (roll-down only), `addCopies`, `levelUp(card, wallet)` (cash) |
| `crates.ts` | `seal(state, crate)` (pity, sealing), `earnCrate` (slot, porch or mailbox), `advanceBench(state, now)`, `openReady`, `refill`, the drive cycle, Mara's Box |
| `house.ts` | Level gates (`gatesFor(n)`), rooms, crews and builds, lived-in weeks, the Season Road |
| `counter.ts` | Mara's Counter offers (seeded per day and week) and `buy(offer, wallet)` (cash only) |
| `gems.ts` | The earned-gem ledger, `spend` (earned first), the price table, `money(gems)` ("$1.50"); no purchase code |
| `policy.ts` | `allowed(feature, { age, storefront, hideCrates })` from `regions.json` and the age table; fails closed |
| `regions.json` | The storefront table (§10.4) |
| `save.ts` | Load, save, migrate `tsu.house` and `tsu.gems`; future versions read-only |
| `HouseBook.ts` | The class the game holds (like `Progress`): `on(fn)`, `syncMiles(total, now)`, the event handlers, `checkin(now)` |
| `hooks.ts` | `attachHouse(progress, profile, house)`: subscribes to `Progress.on` (§16.1) |
| `index.ts` | Exports |

`house-sim.mjs` moves to `tests/house-sim.mjs` and **imports `data.json`**, so the shipped numbers and the simulated
ones cannot drift.

### 13.2 The saves

```ts
type Rarity = 'C' | 'R' | 'E' | 'L';
type CrateId = 'mara' | 'road' | 'chrome' | 'heat' | 'boulevard' | 'weekly' | 'legend' | 'goldkey' | 'showroom';
type RoomId = 'studio' | 'trophy' | 'workshop' | 'lounge' | 'kitchen' | 'roof' | 'garage' | 'showroom';
type Draw = { card: string } | { parts: Rarity };        // a card copy, or Spare Parts when nothing is left at or below
interface HeldCrate {
  uid: number;                                         // the crate serial (seeds its contents)
  crate: CrateId; earnedAt: number;
  src: 'drive' | 'heat' | 'venue' | 'rung' | 'weekly' | 'livedin' | 'season' | 'welcome' | 'gems';
  oddsVersion: string;
  contents: Draw[];                                    // sealed when earned
  state: 'sealed' | 'unlocking' | 'ready'; until: number;
}
interface HouseSave {                                  // localStorage 'tsu.house'
  v: 1;
  seed: number;                                        // random at creation; seed(crate) = hash(seed, uid)
  keyAt: number | null;
  hl: number;                                          // 1..10
  rooms: Record<RoomId, 1 | 2 | 3>;
  crews: { job: { kind: 'hl' } | { kind: 'room'; room: RoomId; tier: 2 | 3 } | null; startedAt: number; until: number }[];
  earlySlot: boolean; earlyCrew: boolean;              // gem buys (18+), kept as history
  slots: HeldCrate[]; porch: HeldCrate[]; mailbox: HeldCrate[]; bought: HeldCrate[];   // bought: sealed until Open
  serial: number;                                      // the last crate uid
  drive: { idx: number; milesSeen: number; pending: number };   // the cycle; active miles already counted
  maraBox: { held: number; anchor: number };
  pity: { E: number; L: number };
  cards: Record<string, { copies: number; lvl: 0 | 1 | 2 | 3 | 4 | 5; firstAt: number }>;
  pending: Record<string, number>;                     // copies sealed in held crates (for the pool rule)
  parts: number;
  placed: Record<string, string>;                      // decor spot id -> card id
  weeks: Record<string, { goals: number; weekly: boolean; lived: boolean; chrome: boolean }>;   // by weekKey
  season: { id: number; rpAtStart: number; tier: number };
  counter: { bought: string[] };                       // 'C:2027-01-04', 'E:w2027-01-04', ... (last 30)
  heatDay: string;                                     // the day a Heat Crate was last earned
  collections: string[];                               // found (gems paid once)
  friends: Record<string, { pts: number; lvl: 1 | 2 | 3 | 4 | 5; last: string }>;
  plaques: string[];                                   // 'first-tenant' | 'landmark' | 'masterwork'
  seenOdds: Partial<Record<CrateId, string>>;          // the odds version acknowledged
  migrated: { homes: 'no' | 'pending' | 'done'; welcome: boolean };
}
interface GemSave {                                    // localStorage 'tsu.gems'
  v: 1;
  earned: number;                                      // the earned bucket (device)
  boughtMirror: number;                                // the server's bought bucket, as last synced (slice 6); 0 before
  test: number;                                        // StoreKit test-configuration gems; wiped at live
  ledger: { at: number; delta: number; bucket: 'earned' | 'bought' | 'test'; src: string; ref?: string }[];  // last 500
}
```

- **Style, copy-Style and every gate are derived, never stored.**
- **Unknown future version:** the save loads read-only, so an older build never overwrites a newer save.
- Migrations live in a table keyed by version, as `progress.ts` does.

### 13.3 Migration (first load with the house flag on)

1. **Create `tsu.house` v1** at HL1 with a random seed and `tsu.gems` v1 at 0. Give the key now if
   `progress.s.miles >= 5`; otherwise at 5. With the key: 50 housewarming gems (ledger `src: 'housewarming'`).
2. **Orangewood, crash-safe:**
   1. If `tsu.profile` owns `orangewood` and `migrated.homes` is `'no'`: write the house save with
      `migrated.homes = 'pending'` first.
   2. Then add 8,000 to `credits` and write `tsu.profile`.
   3. Then set `migrated.homes = 'done'`, add the `first-tenant` plaque, write the house save.
   4. On load, `'pending'` means step 2 may or may not have landed. The profile write is made idempotent by recording
      `orangewoodRefund: true` in `tsu.profile` in the same write as the credits; `'pending'` plus that flag finishes
      step 3, and `'pending'` without it repeats step 2. The refund can never be paid twice.
   - Players who never bought Orangewood get it added to `profile.homes` at the key.
3. **Welcome back:** 100 or more lifetime active miles brings one Legend Crate to the mailbox (`src: 'welcome'`).
4. **Age:** the stored `'ok'` becomes `'teen'` until asked again.
5. **Lived-in weeks** count from the migration week; **the Season Road** starts at the current season with
   `rpAtStart = progress.s.points`; `drive.milesSeen = progress.s.miles` (past miles earn no crates, apart from the
   welcome crate).

## 14. The free-path simulation

### 14.1 Method (rerun it)

`/home/user/house/house-sim.mjs`: Node 18+, no dependencies, seeded. Its spine is the engagement design's
minute-accurate simulator; the grafts and additions are listed in its header. Every number is in its `CFG` (the same
numbers as this document).

- **Players** (Monday is day 0):
  - casual: 3 days a week (Tue, Thu, Sun), 20 active miles a day, 2 check-ins, 35% venue days, 25% Heat 4 days;
  - regular: 5 days, 45 miles, 3 check-ins, 60% venue days, 50% Heat 4 days;
  - dedicated: 7 days, 80 miles, 5 check-ins, 90% venue days, 80% Heat 4 days.
- **Cash per active mile, all-in:** low 10, **mid 14**, high 20 (distance pay is 8.05 a mile; near misses, clean
  passes and the speed bonus on top). An assumption until slice 1's drive soak measures it.
- **What the simulated player does:** opens what is ready at each check-in; levels cards with cash for the best Style
  per coin while Style is short, keeping the next level's cash otherwise; builds the cheapest room it can afford beyond
  the next level's reserve; buys Counter offers only while copies are what is short; spends Parts at the Workbench;
  spends gems per its policy.
- **Gem policies:** `direct` (chosen copies: the found card cheapest per Style to its next level, one Legendary a
  day); `crates` (Showroom Crates whenever it holds 1,000 gems; adults only); `heavy` (the early slot, the early crew,
  speed-ups on crates and builds, then chosen copies, keeping 600). Spenders buy their pack every 30 days. Under-18
  rows never buy crates or time.

### 14.2 Results: mid cash (14 a mile), 200 seeds per row

`node house-sim.mjs --cash=mid` (Week N = reached during the Nth week of play; medians unless marked)

| Player | HL3 | HL5 | HL8 | HL9 | Landmark min / p10 / **median** / p90 | Reached by week 160 | Masterwork | $ to Landmark | Free gems a week | Cash a week | Last gate before Landmark |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: | ---: | --- |
| casual, free | 2 | 7 | 30 | 44 | 122 / 127 / **134** / 141 | 100% | >160 | $0.00 | 33 | 2,190 | cash 100% |
| regular, free | 1 | 2 | 10 | 15 | 39 / 41 / **43** / 45 | 100% | 60 | $0.00 | 129 | 6,524 | cash 100% |
| regular, free, gems on crates | 1 | 2 | 10 | 15 | 37 / 42 / **44** / 46 | 100% | 60 | $0.00 | 128 | 6,534 | cash 100% |
| regular, free, under 18 | 1 | 2 | 10 | 15 | 39 / 41 / **43** / 45 | 100% | 60 | $0.00 | 129 | 6,524 | cash 100% |
| dedicated, free | 1 | 1 | 6 | 12 | 26 / 28 / **29** / 30 | 100% | 44 | $0.00 | 178 | 13,935 | cash 100% |
| casual, $9.99/mo direct | 2 | 7 | 30 | 43 | 102 / 108 / **112** / 116 | 100% | 158 | $259.74 | 40 | 2,197 | cash 100% |
| regular, $4.99/mo crates | 1 | 2 | 10 | 15 | 38 / 40 / **42** / 44 | 100% | 58 | $49.90 | 127 | 6,527 | cash 100% |
| regular, $9.99/mo crates | 1 | 2 | 10 | 15 | 38 / 40 / **41** / 43 | 100% | 56 | $99.90 | 126 | 6,525 | cash 100% |
| regular, $9.99/mo direct | 1 | 2 | 10 | 15 | 38 / 39 / **41** / 43 | 100% | 56 | $99.90 | 129 | 6,532 | cash 100% |
| regular, $9.99/mo, 16 y.o. | 1 | 2 | 10 | 15 | 38 / 39 / **41** / 43 | 100% | 56 | $99.90 | 129 | 6,532 | cash 100% |
| regular, $49.99/mo crates | 1 | 2 | 10 | 15 | 32 / 33 / **34** / 36 | 100% | 44 | $399.92 | 126 | 6,502 | cash 100% |
| regular, $49.99/mo heavy | 1 | 2 | 10 | 15 | 31 / 33 / **34** / 35 | 100% | 49 | $399.92 | 138 | 6,529 | cash 100% |
| dedicated, $49.99/mo heavy | 1 | 1 | 5 | 12 | 26 / 26 / **26** / 26 | 100% | 34 | $299.94 | 164 | 13,916 | lived 100% |

The week each Landmark gate was first met (medians):

| Player | Style | Cash in hand | Lived-in weeks | Venues | Miles | All decor | Rooms at tier 3 | Copies allow Style 950 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| casual, free | 124 | 133 | 27 | 42 | 42 | 21 | 70 | 124 |
| regular, free | 39 | 43 | 26 | 14 | 12 | 7 | 25 | 39 |
| regular, free, gems on crates | 40 | 43 | 26 | 14 | 12 | 7 | 25 | 40 |
| regular, free, under 18 | 39 | 43 | 26 | 14 | 12 | 7 | 25 | 39 |
| dedicated, free | 27 | 28 | 26 | 6 | 5 | 6 | 12 | 27 |
| casual, $9.99/mo direct | 102 | 111 | 27 | 42 | 42 | 21 | 73 | 102 |
| regular, $4.99/mo crates | 39 | 42 | 26 | 14 | 12 | 6 | 25 | 39 |
| regular, $9.99/mo crates | 38 | 41 | 26 | 14 | 12 | 6 | 25 | 38 |
| regular, $9.99/mo direct | 37 | 40 | 26 | 14 | 12 | 7 | 25 | 37 |
| regular, $9.99/mo, 16 y.o. | 37 | 40 | 26 | 14 | 12 | 7 | 25 | 37 |
| regular, $49.99/mo crates | 31 | 34 | 26 | 14 | 12 | 4 | 26 | 31 |
| regular, $49.99/mo heavy | 31 | 34 | 26 | 14 | 12 | 6 | 26 | 31 |
| dedicated, $49.99/mo heavy | 22 | 23 | 26 | 6 | 5 | 4 | 12 | 22 |

### 14.3 Low and high cash (100 seeds per row; Landmark median / p90)

`node house-sim.mjs --cash=low --runs=100` and `--cash=high --runs=100`

| Player | Low (10 a mile) | Mid (14) | High (20) |
| --- | --- | --- | --- |
| casual, free | 139 / 146 | 134 / 141 | 130 / 137 |
| regular, free | **45 / 47** | **43 / 45** | **42 / 44** |
| regular, free, gems on crates | 44 / 46 | 44 / 46 | 42 / 44 |
| regular, free, under 18 | 45 / 47 | 43 / 45 | 42 / 44 |
| dedicated, free | 30 / 31 | 29 / 30 | 27 / 29 |
| casual, $9.99/mo direct | 114 / 119 | 112 / 116 | 108 / 112 |
| regular, $4.99/mo crates | 43 / 46 | 42 / 44 | 41 / 43 |
| regular, $9.99/mo crates | 42 / 45 | 41 / 43 | 40 / 42 |
| regular, $9.99/mo direct | 42 / 44 | 41 / 43 | 39 / 41 |
| regular, $9.99/mo, 16 y.o. | 42 / 44 | 41 / 43 | 39 / 41 |
| regular, $49.99/mo crates | 37 / 38 | 34 / 36 | 34 / 35 |
| regular, $49.99/mo heavy | 38 / 38 | 34 / 35 | 34 / 34 |
| dedicated, $49.99/mo heavy | 26 / 26 | 26 / 26 | 26 / 26 |

### 14.4 The checks (`node house-sim.mjs --check`, about 50 s; exit 1 on any failure)

Last run 2026-12-16: **PASS**.

```
  goldkey fair value 0.980x
  showroom fair value 1.010x
  low: regular free median 44 p90 46; under 18 median 44
  low: regular $49.99 heavy median 38, min 36; dedicated $49.99 heavy min 26
  mid: regular free median 43 p90 45; under 18 median 43
  mid: regular $49.99 heavy median 34, min 32; dedicated $49.99 heavy min 26
  high: regular free median 42 p90 44; under 18 median 42
  high: regular $49.99 heavy median 33, min 29; dedicated $49.99 heavy min 26
PASS: odds sum to 100; paid crates share the free pool, equal one pack, and are worth 0.95-1.05x their price at
direct-buy prices; packs are flat-rate; no crate or gem path touches cash, miles, Road Points or lived-in weeks; the
Counter is cash only; Spare Parts come only from crates; under-18 players buy no crate and no paid time; regular free
and under-18 players reach Landmark within 52 weeks at p90 (low, mid, high cash) and within 2 weeks of each other; no
spender beats week 26; $49.99 a month brings Landmark at most 25% sooner; crates never beat direct buys at the same
budget
```

(`--check` uses 60 seeds from seed 5000, so its medians can differ by a week from the 200-seed tables.)

### 14.5 What the numbers say

- **The top is reachable free.** A regular free player (5 days a week, 45 miles a day) reaches Landmark in **43 weeks**
  (p90 45), about ten months; under 52 at p90 at every cash case. A dedicated free player reaches it in **29**; a
  casual free player (3 short days a week) in **134**, about two and a half years: hard to attain, but every casual run
  got there inside the 160 weeks simulated.
- **Money helps, modestly, and cannot buy the top.**
  - $9.99 a month: a regular player 2 weeks sooner (5%), a casual player 22 weeks sooner (16%).
  - $49.99 a month (the default adult cap): 9 weeks sooner (21%), on crates or on chosen copies alike.
  - Nobody reaches Landmark before **week 26** (the lived-in floor); the dedicated heavy spender hits exactly that.
- **What binds.** For free players the card book binds (copies allow Style 950 in week 39), then cash catches up 3 to
  4 weeks later (cash goes into card levels as copies arrive, and Landmark wants 30,000 in hand). Money moves the copies
  gate (to week 31 at $49.99) but not cash, miles, rungs or lived-in weeks.
- **Chance never beats choice.** Gem crates at fair value are never faster than spending the same gems on chosen
  copies (41 vs 41 at $9.99; 34 vs 34 at $49.99): the random route exists for fun and the better odds the owner
  asked for, not as the efficient route.
- **Teens lose nothing.** Under-18 rows equal the adult rows at the same spend (free 43 and 43; $9.99 41 and 41).
- **The long tail:** Masterwork in week 60 for a regular free player, 44 for a dedicated one; the casual player is
  still collecting at week 160.

### 14.6 What the sim leaves out (push on these)

- The cash per active mile was assumed (14 at mid); slice 1's drive soak measured 12.6 blended and 9.7 in Free Drive
  alone (§14.8).
- Players are idealised: they check in on schedule and spend sensibly. Real players will be slower; the p90s are the
  honest bound for a planned player, not a careless one.
- Season cards, signature pieces and friendship are not simulated (they carry no Style and no currency by design).
- Art readiness: the numbers assume all 80 cards live. Fewer live cards shorten the copies gate (§18, Q7).
- Clock tampering on the device (it can only speed free crates).
- The heavy policy is one policy; a cleverer spender could do a little better. The check bounds the policies modelled.

### 14.7 How the numbers were tuned (for the reviewer)

The first synthesis run (the engagement design's copies thresholds, roll-up, Landmark Style 900) showed money with
almost no effect and rooms as the only binder (regular free 35, heavy 34, Masterwork 42). Changes, in order: copies
thresholds raised (Common to 37, Rare 29, Epic 25, Legendary 18 copies to max); roll-down only with Spare Parts; drive
crates per 15 miles (was 10); fewer draws per free crate; the Counter fixed to one buy per offer (the old code could
buy the same daily offer at every check-in) with weekly Epic and Legendary offers; the lived-in Chrome Crate (casual
147 to 132); Landmark Style 950 and cash 30,000; Epic 150 and Legendary 600 gems (the heavy row was 26% sooner at high
cash before). Each step was rerun (20-seed runs while tuning; the tables above are the final 200- and 100-seed runs); `--debug='regular, free'` prints one seed's copies by source, Parts and cash sinks.

### 14.8 Measured: the drive soak and the shipped code (slice 1, 2026-12-16)

`tests/house-soak.mjs` drove the built game (`dist/top-speed-ultra.html`, headless Chromium, SwiftShader) with the
suite's autopilot through `window.__game.fastForward`, 480 simulated seconds a stretch, with the daily goals, the
all-three bonus and the weekly challenge marked done first (the sim pays those from `progress.ts`'s numbers). Cash read
from the profile's credits and its counters; active miles from `progress.s.miles`.

| Stretch | Active mi | Avg mph | Cash | Distance | Clean passes | Interchanges | First freeways | Speed bonus | Per active mile (repeatable) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Free Drive, 75 mph cruise | 9.61 | 72 | 142 | 77 | 0 | 15 | 50 | 0 | 9.62 |
| Free Drive, 110 mph cruise | 12.32 | 92 | 164 | 99 | 0 | 15 | 50 | 0 | 9.27 |
| Free Drive, 160 mph cruise | 11.38 | 85 | 180 | 92 | 0 | 30 | 50 | 8 | 11.39 |
| Pursuit (Medium), 110 mph cruise, 5 runs to heat 3 to 5 | 14.03 | 104 | 410 | 113 | 297 | 0 | 0 | 0 | 29.23 |

Free Drive pays distance (8.05 a mile), interchanges and the speed bonus; the near-miss and clean-pass pay comes in
runs. Weighted by active miles (40 % at 75 mph, 35 % at 110, 10 % at 160, 15 % Pursuit; an assumption, stated in the
script): **12.6 cash a mile** (16.6 counting this session's one-time first-freeway bonuses); Free Drive alone 9.7. A
second soak of the same build read 14.9 with a single 44 s Pursuit run (too short to trust), Free Drive 10.8 to 11.8:
traffic varies run to run.

At the measured numbers the free path holds:

| Cash a mile | Simulator, regular free (200 seeds): Landmark min / p10 / median / p90 | Shipped code (`tests/house-engine.mjs`, 20 seeds): min / median / p90 |
| --- | --- | --- |
| 14 (mid, assumed) | 39 / 41 / 43 / 45 | 41 / 43 / 45 |
| 12.6 (measured blend) | 40 / 42 / 44 / 46 | 42 / 44 / 47 |
| 9.7 (Free Drive only) | 41 / 42 / 45 / 47 | 41 / 45 / 47 |

The mid case is about 10 % generous; Landmark moves by one week and stays inside 52 at p90. `tests/house-engine.mjs` is
the simulator's regular free player played through `HouseBook` itself (crates, bench, pity, gates, the Counter and
the Workbench as shipped); it agrees with the simulator's own model within a week. Rerun: `npm run build && node
--experimental-strip-types --no-warnings tests/house-soak.mjs`.

## 15. What changes in `PROJECT_OC_MONETIZATION.md`

### 15.1 Rule 5 (replace the whole rule)

Current: "5. **No random paid rewards.** No loot boxes, mystery packs or gacha. You see the exact item, on your own
car, before you pay."

New:

> 5. **Random rewards only in the house, and never the only way to a thing** (owner, 2026-12-16; replaces "No random
>    paid rewards"). Outside the house's progression (`PROJECT_OC_HOUSE.md`) nothing sold is random: you see the exact
>    item, on your own car, before you pay. In the house, crates hold random cosmetic cards. Every crate kind can be
>    earned free by playing. The two gem crates (Gold Key, Showroom) are sold only to players 18 and over, only in
>    storefronts where they are allowed (the US at launch), with the odds shown before every purchase (App Store
>    3.1.1), and are worth 0.95 to 1.05 times their price at chosen-copy prices; every card in them can also be earned
>    free and bought as a chosen copy. A crate never holds credits, XP, miles, Road Points, cars, anything the store
>    sells, or anything that changes how a car drives or scores.

### 15.2 Rule 6 (replace the whole rule)

Current: "6. **No premium currency.** Prices are in dollars and cents. One price per item. No "gems"."

New:

> 6. **One premium currency, gems, in the house only** (owner, 2026-12-16; replaces "No premium currency"). Gems are
>    bought only through Apple in-app purchase in the iPhone app (bundle `com.topspeedoc.ultra`), in six flat packs at
>    1 cent a gem ($0.99 for 100 to $49.99 for 5,000; no bonus gems), and earned free by playing. The real-money cost
>    is shown beside every gem price. Gems buy chosen card copies, gem crates and time in the house (crates and time
>    18+ only); never credits, power, cars, store items, or anything that changes how a car drives or scores. Gems
>    never expire, never turn back into money, and cannot be traded or gifted. Everything else in the store keeps one
>    price in dollars and cents. Buying gems is 13+ (13 to 17 with a parent's yes, at most $20 a month); test mode
>    until the owner says live.

### 15.3 Consequential edits

- **§8.1**, the bullet "No loot boxes and no currency.": replace with: "Loot boxes and a currency only in the house,
  under rules 5 and 6. The FTC's $20 million settlement with the maker of Genshin Impact (January 2025) was over loot
  boxes, and virtual-currency prices that hid the real cost from children and teens ([PocketGamer.biz][ftc-genshin]);
  the house answers it with gem crates 18+, the real-money cost beside every gem price, and a direct-money route to
  every crate and every card (`PROJECT_OC_HOUSE.md` §7, §10, §11)."
- **§8.3:** add: "Gem packs are Apple purchases: Apple decides refunds. A refund removes up to that many bought gems,
  never below zero; cards already opened stay; nobody is locked out or paused."
- **§11 (what this changes elsewhere):** add the house and `src/game/house/`.
- **`src/game/progress.ts` header:** "no premium currency, no random reward" becomes "no premium currency or random
  reward here; the house's gems and crates are in `src/game/house/`, which reads these events and never writes cash".
- `CLAUDE.md` already carries the 2026-12-16 rule; add `PROJECT_OC_HOUSE.md` to its reading list.

## 16. The slices

| Slice | What ships | Gate |
| --- | --- | --- |
| **1. Economy core** | Pure TypeScript, the saves, the hooks, the odds data, the sim as a test. **No UI, no store products** | `npm run test:house`; `node tests/house-sim.mjs --check` |
| **2. The house at level 1** | The building on East Orangewood, the arrival, Get out, the walk-in studio, Mara's key scene, Drive back, first-visit hints | e2e at 1440 and 375; the Diamond Boulevard and V&V arrivals unchanged |
| 3. Crates and cards at home | The bench, porch and mailbox; free crates; the odds sheet; the card book; Mara's Box and Counter; the Workbench; the studio's 6 decor spots; the first collections' art | art `ready` for every card in a live family |
| 4. Levels 2 to 10 | Rooms, crews, the Trophy Wall, friends, drop-ins, parties | |
| 5. Earned gems | The gem ledger, chosen copies with earned gems, money beside every price, age bands, "Hide gem crates" | |
| 6. Gem packs (test mode) | Six consumables in `IAP_PRODUCTS` against the StoreKit test configuration; the server wallet; refunds; caps; the storefront table | every "search" source re-read; owner review |
| 7. Gem crates and paid time (18+, US) | Gold Key and Showroom; open now, finish now; the early slot and crew | after the Fable review; live only when the owner says |

### 16.1 Slice 1: the economy core (build now)

**Modules** (`src/game/house/`): `data.json`, `regions.json`, `types.ts`, `rng.ts`, `odds.ts`, `cards.ts`,
`crates.ts`, `house.ts`, `counter.ts`, `gems.ts`, `policy.ts`, `save.ts`, `HouseBook.ts`, `hooks.ts`, `index.ts`
(§13.1).

**API** (the class the game holds; every method takes `now` from an injected clock, like `Progress`):

```ts
export class HouseBook {
  constructor(store: StorageLike | null, cash: Wallet, now?: () => number, age?: () => AgeBand, storefront?: () => string | null);
  readonly s: HouseSave; readonly gems: GemSave;
  on(fn: (e: HouseEvent) => void): () => void;
  // earning (called by hooks.ts)
  syncMiles(totalActiveMiles: number): void;          // drive crates from the delta since milesSeen
  goal(kind: 'miles' | 'fast' | 'venue'): void;       // counts the week's goals; venue -> a Boulevard Crate
  allThree(): void;                                   // 5 gems
  weekly(): void;                                     // 30 gems, a Weekly Crate, a lived-in week
  rung(venue: 'lot57' | 'stoppage', rung: 1 | 2 | 3): void;   // gems and a Boulevard Crate, once each
  chase(heat: number): void;                          // a Heat Crate once a day at heat >= 4
  roadPoints(total: number): void;                    // the Season Road
  // at home (no UI yet; the API slice 3 calls)
  checkin(): HouseEvent[];                            // Mara's Box, the bench, builds, lived-in rollover, season rollover
  open(uid: number): Draw[];                          // a ready crate
  levelUp(card: string): boolean;                     // cash
  counterOffers(): Offer[]; buyOffer(id: string): boolean;     // cash only
  workbench(card: string): boolean;                   // Parts
  chooseCopy(card: string): boolean;                  // gems (earned first); one Legendary a day
  build(job: { kind: 'hl' } | { kind: 'room'; room: RoomId }): boolean;
  gates(n: number): Record<'cash' | 'style' | 'miles' | 'venues' | 'heat4' | 'lived' | 'decor' | 'rooms', boolean>;
  style(): number; oddsSheet(crate: CrateId): OddsRow[]; yourOdds(crate: CrateId): CardOdds[];
  allowed(feature: Feature): boolean;                 // policy.ts; false for everything paid in slice 1
}
export function attachHouse(progress: Progress, profile: ProfileBook, house: HouseBook): () => void;
```

**Earning hooks** (`hooks.ts`), all from what `Progress` already emits, plus one new event:

| Progress today | The house |
| --- | --- |
| `tick` (active miles in `s.miles`) | `syncMiles(progress.s.miles)` after each tick (Game calls it where it calls `progress.tick`) |
| `{ type: 'goal' }` | `goal(goal.kind)` |
| `{ type: 'allthree' }` | `allThree()` |
| `{ type: 'weekly' }` | `weekly()` |
| `{ type: 'stamp' }` (first visit) and `{ type: 'ladder', rung }` | `rung(venue, rung)` |
| Road Points in `s.points` | `roadPoints(progress.s.points)` |
| **new:** `{ type: 'chase'; secs: number; heat: number }` | `chase(heat)` |

The one change to `progress.ts`: `chase(secs, heat)` emits `{ type: 'chase', secs, heat }` at its top, before its
Founders' Road early return. Game.ts already calls `chase` only for runs that were not Auto-drive, attract or
ad-continued, so the Heat Crate inherits those exclusions. Nothing else in `progress.ts` changes, and the house never
writes cash except through `Wallet.add` for the Orangewood refund and `Wallet` spends for levels, rooms and the Counter.

**Tests** (`tests/house.mjs`, run by `npm run test:house` = `node --experimental-strip-types --no-warnings
tests/house.mjs`, and added to the regression suite as group `house`):

| Test | Asserts |
| --- | --- |
| `odds.sums` | every draw's odds sum to 100 |
| `odds.mc` | 1,000,000 draws per crate through `seal`; chi-square under the 0.999 critical value |
| `odds.fairValue` | gem crates 0.95 to 1.05x at chosen-copy prices; each equals one pack |
| `odds.sheet` | `oddsSheet` matches the §6.3 table to the printed precision |
| `crate.sealed` | the contents are fixed at earn; open-now (a test-only clock jump) never changes them |
| `crate.seeded` | the same seed and serial give the same contents |
| `crate.noCash` | a `Draw` type has no cash field (type-level) and opening never changes `Wallet` (runtime) |
| `pool.maxedLeaves` | a card at its maximum (held + pending) is never drawn |
| `pool.rollDownOnly` | a Common draw never yields a Rare; nothing left at or below gives Parts |
| `pity` | the 10th and 30th dry crate's first draw is an Epic or a Legendary; crates under 3 draws don't count |
| `bench.chain` | the bench works through the slots while away, oldest first; finished crates wait |
| `porch.full` | the drive cycle waits when slots and porch are full; miles are kept; cash unchanged |
| `mailbox.neverLost` | non-drive crates always land |
| `maraBox.hold3` | one every 240 min, at most 3 held |
| `cards.levels` | the copies and cash tables; Style sums to 1,040 at max |
| `counter.onceEach` | each offer buys once; Epic and Legendary weekly; cash only (gems never) |
| `workbench.parts` | Parts buy a chosen found copy at the gem price in Parts; HL3 only |
| `gems.earnedFirst`, `gems.money` | earned gems spent first; `money(150)` is "$1.50" |
| `gates.each` | each Landmark gate alone blocks HL10 |
| `livedIn` | 6 goals or the weekly challenge make a lived-in week; the goals route brings one Chrome Crate |
| `season` | tiers from Road Points since season start; rewards once |
| `policy.failClosed` | unknown age and unknown storefront allow nothing paid; Korea nothing; the table matches §10.4 |
| `progress.unchanged` | a recorded drive, goals, weekly, streak and marketer: identical cash and Road Points with and without the house attached |
| `migrate.orangewood` | refund once; a crash after each of the three writes still pays exactly once |
| `migrate.key` | the key at 5 active miles, never from Auto-drive miles |
| `save.roundtrip`, `save.futureReadonly` | |
| `sim.check` | `node tests/house-sim.mjs --check` exits 0 with the numbers from `data.json` |

**Also in slice 1:** a headless **drive soak** (`window.__game.fastForward` over a scripted Free Drive and a Pursuit
run) that measures cash per active mile; rerun the sim with it and update §14 if the mid case moves.

### 16.2 Slice 2: the house at level 1 (build after slice 1)

**Where.** The building at game (-4968.6, -8355.2) on East Orangewood Avenue (§4.1). The car parks in the tyre shop's
forecourt off South Dupont Drive's east leg (the dead-end spur at x -5032), facing the shop.

**What level 1 looks like** (a new `VenueDef`, "a venue as data", `src/onfoot/venues/house/def.ts`, mounted by the
existing on-foot engine):

- **Outside, in city mode:** the generic box at that footprint is replaced by the house's exterior (low-poly, with
  LODs; raised to two storeys, about 7.6 m): Mara's tyre shop at street level (a roll-up door, tyre stacks, a hand-
  painted **MARA'S TYRES** sign, our own), an outside staircase to the studio door, a small landing (the porch, empty
  in slice 2), a mailbox at the foot of the stairs. The neon spot over the door stays dark (the Restored TYRES Neon is
  a Legendary card later).
- **The forecourt:** your car where you parked it, the street and Diamond Boulevard's lights a block west.
- **The shop:** open in the day (Mara behind the counter, her idle animation and two lines), shutter down at night
  with a lit side door. The game's clock (`venueClock`) decides.
- **The studio (HL1):** one room, about 6 x 8 m: a bed, a couch, a kitchenette, a desk, a window east toward the 57's
  lights, six fixed starter pieces (doormat, desk lamp, key hook, cork board, wall clock, potted plant; plain props,
  not cards yet). No crate bench, no card book, no decor spots in slice 2: nothing is shown that doesn't work yet.

**The arrival flow** (the same flow as Diamond Boulevard and Vega & Vinnie's in city mode, reusing
`Game.arriveVenue`, `stageVenue`, `getOut`, `CabinStep`, `mountVenue`, `drive`):

1. **Drive there** on the Anaheim streets (city mode). Within 30 m of the forecourt point (-5026, -8358), the
   `venuePrompt` HUD offers **Park** ("The Orangewood Studio"). The Diamond Boulevard trigger is 48 m around
   (-5140, -8340), 115 m away: the two never overlap.
2. **Park.** `arriveVenue` stages the car in the forecourt after 400 ms (as today), facing the shop.
3. **Get out.** The `CabinStep` step-down, as at the two venues (no membership check: it's your house).
4. **Walk in.** First visit with the key: Mara's key scene at the shop counter, then the stairs. Later visits: start in
   the forecourt.
5. **Look around.** Free look, the same controls and HUD as the venues.
6. **Drive back.** The Drive button walks you back to the seat (`cross.returnToSeat()`), and you continue on Dupont.

**Code changes:**

- `src/game/venues.ts`: `VenueId` adds `'house'`; a `HOUSE` venue entry with no freeway exits (city mode only: the
  house is reached on the streets; ramp 1142 stays Diamond Boulevard's).
- `src/game/Game.ts`:
  - `localVenue()` and `preloadWalk()` read one table `CITY_SPOTS = [{ id, x, z, r, preloadR }]` and pick the
    **nearest** spot within its radius, instead of the two hard-coded `Math.hypot` checks. (Today `preloadWalk`
    claims everything within 200 m of the lot for Diamond Boulevard; the house at 172 m would preload the wrong venue.)
  - The house's `VenueRamp` is synthetic (`exit.street: 'S Dupont Dr'`, `path`: the street path the car is on).
    Every `vr.path` and `vr.exit` read in Game.ts is listed in the slice's PR and checked for the house case.
  - `getOut` skips the membership check for `'house'`.
- `src/game/onfoot.ts`: `prepareVenue('house')` and `mountVenue` for the house def.
- `src/game/homes.ts`: Orangewood's lat/lon (33.7956, -117.8837) and blurb (§4.1).
- `progress.ts` passport: `'house'` is never passed to `venueEnter`/`venueTick` (no stamps, no venue goal at home).
- First-visit hints: `localStorage 'house.seen'`, like `'sportsbar.seen'`: "Mara's shop is downstairs. Your door is up
  the stairs." and "Tap Drive to go back to your car." Shown once each.
- The house's `keyAt` comes from slice 1's `HouseBook`; before the key, the prompt reads "Mara's Tyres" and you can
  look in the shop, not go up.

**Tests:**

| Test | Asserts |
| --- | --- |
| unit `venues.citySpots` | nearest-spot pick: the forecourt gives `'house'`, the lot `'lot57'`, a point between gives nothing; preload picks the nearer venue |
| unit `homes.orangewood` | `homeXZ(orangewood)` within 5 m of (-4968.6, -8355.2); `garageSlots` unchanged for buyers and non-buyers; `sellHome('orangewood')` refuses with the key |
| e2e `house.arrive` (1440x900 and 375x812) | `__game.navigateTo` the forecourt; the Park prompt; staged in the forecourt; Get out plays the step-down; on foot within the forecourt |
| e2e `house.key` | below 5 active miles: shop only; at 5: Mara's scene once, then the stairs; Auto-drive miles don't count |
| e2e `house.walk` | a scripted walk up the stairs into the studio; screenshots at day and night (`venueClock` presets) |
| e2e `house.hints` | each hint once; not on the second visit; contrast at least 4.5:1; readable with reduced motion |
| e2e `house.driveBack` | Drive returns to the seat; speed 0; the car drives off on Dupont; no venue state left |
| e2e `house.notPassport` | an hour at home adds no venue minutes, no stamp, no Road Points from venues |
| regression | `anaheim-lot-arrival` and the V&V arrival groups pass unchanged; a phone frame-time budget like the sports bar's; no console errors |

### 16.3 Slices 3 to 7 (summary of their tests)

- **3:** odds sheet from every crate; openings respect reduced motion; the card book's counts match `HouseBook`;
  decor placed persists; 4.5:1 contrast; screenshots at phone and desktop sizes.
- **4:** builds take their stated minutes; the 2nd crew at HL6; quiet hours for notifications; the break reminder
  unchanged; parties give no currency.
- **5:** every rendered gem price has its money string; earned gems first; under 13 can spend earned gems only; "Hide
  gem crates" hides every paid crate.
- **6:** `catalog.nothingBeforeItExists` (every product maps to a live feature); caps ($10/$20 teen, $50 adult, raise
  after 72 h); REFUND never below zero and never a lock; a replayed transaction is granted once; web sells nothing;
  the storefront table and App Store Connect availability match.
- **7:** no gem crate purchase without the sheet for its odds version; 18+ only; US only; 24 h return of an unopened
  crate; paid time 18+ and off with crates.

## 17. For the Fable review: rerun and attack

```
cd /home/user/house
node house-sim.mjs --check                    # the rules as assertions (exit 1 on any failure), about 50 s
node house-sim.mjs --odds                     # §6.3
node house-sim.mjs --mc=showroom --n=200000   # or road, chrome, heat, boulevard, weekly, legend, goldkey, mara
node house-sim.mjs                            # §14.2: 200 seeds, mid cash (about 2 min)
node house-sim.mjs --cash=low --runs=100      # §14.3, and --cash=high
node house-sim.mjs --gems --runs=60           # §7.1
node house-sim.mjs --only=casual,heavy        # some rows
node house-sim.mjs --debug='regular, free'    # one seed: copies by source, Parts, cash sinks
node house-sim.mjs --json                     # every number, raw
```

Questions to press on:

1. Is 21% sooner at $49.99 a month "helps but isn't necessary", or already pay-to-progress under the EU proposal's
   reading? (Adults only, US only, and nobody before week 26.)
2. Is the casual free player's 134 weeks too long? The lived-in Chrome Crate took it from 147; is there a better
   catch-up that doesn't speed the regular player?
3. Do the drive cycle's waits for a dedicated player (most of their mileage earns no crate) read as a pressure to buy
   time? The sim says they still reach Landmark at the floor; does it feel that way?
4. Is the Counter policy (buy only while copies are short) one a real player would follow? If players buy greedily,
   the cash gate moves later for everyone.
5. Are the fair-value bounds (0.95 to 1.05) honest when roll-down and Parts change a crate's value for a player late
   in the book? The "What it's worth" tab should show the player's own value; is that enough?
6. The storefront table: US-only at launch; is anything missing for the US (New York's bills, the FTC order's terms)?
7. The location: confirm by render that the building at (-4968.6, -8355.2) reads as a tyre shop with a flat above,
   and that the forecourt fits a car without clipping the footprint.

## 18. Open questions for the owner (each with the default this design uses)

1. **Spending caps.** Default: adults $50 per 30 days, raisable to $200 after 72 hours; teens $10 a month by default,
   $20 at most, with a parent's yes.
2. **Where gems and gem crates are sold at launch.** Default: the US only for both; the UK reconsidered after Ukie's
   updated principles (due late January 2027); the EU not before the DFA's text settles.
3. **Paid time (speed-ups, the early slot, the early crew).** Default: yes, 18+, US only, at a linear 10 gems an
   hour.
4. **The key.** Default: free from Mara after the first 5 active miles, with the key scene.
5. **Orangewood buyers and the other homes.** Default: the 8,000 back once plus the First Tenant frame; the other
   eight homes stay on sale for credits, unchanged.
6. **The friends.** Default: the existing cast (Mara, Jun, Sal, Dee, Nina, Rocío, Leila, Jordy); no new names.
7. **Art budget and timing.** Default: all 80 cards ready before slice 3 reaches players (dev builds may run with
   fewer); 2 season cards a season after that. Fewer live cards change every per-card odd and shorten the timeline.
8. **Gem pack prices.** Default: six flat packs, $0.99 for 100 to $49.99 for 5,000, no bonus gems.
9. **The top goal's name and look.** Default: "Landmark", a plaque, a World Map pin and a nameable roof sign; then
   "Masterwork".
10. **The shop's sign.** Default: "MARA'S TYRES" (our own; to be searched against real Orange County businesses before
    release, like Diamond Boulevard's name).
11. **When anything goes live.** Default: test mode until you say so; gem crates (slice 7) only after the Fable review.
12. **Brazil's free crates.** Default: free, play-earned crates stay on in Brazil (the law reads as paid boxes); gem
    crates off. A counsel question before the app is offered in Brazil.

## 19. Placeholders (TODO)

- The support email for purchase questions and refunds.
- The parent's-yes wording (teen gem packs).
- Season 1's two card names.
- ~~The measured cash per active mile~~: measured in slice 1 (§14.8): 12.6 a mile blended, 9.7 in Free Drive alone.
- The App Store Connect product ids (proposed in §7.3) and their availability per country.
- The rechecks marked "search" in §11, and the FTC and Korea pages from a session that can reach them.
