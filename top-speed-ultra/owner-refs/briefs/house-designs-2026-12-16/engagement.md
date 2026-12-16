# The Orangewood Studio: a house you live in

**Design angle: engagement and house life first.** This is one complete design for the house, its cards, crates and gems
in OC Ultra (Top Speed OC: Ultra). Written 2026-12-16 (Pacific). It is a proposal for the queued Fable review (after Dec
20, 2 PM PT). Nothing here is sold, and nothing is built.

Every number in the economy lives in one file:

- **The simulator.** `/home/user/house/designs/engagement-sim.mjs` is plain Node with no dependencies, seeded so its
  runs repeat.
- **Changing a number.** Change it in the simulator's `CFG`, rerun, and read the tables. The rerun commands are in §14.

## 0. Summary

**The house.** The house is the **Orangewood Studio**, the one-room flat above Mara's tyre shop. It stands two blocks
from Diamond Boulevard (`homes.ts`: lat 33.794, lon -117.879, about 620 m from the lot).

- **Getting it.** Mara hands over the key after your first 5 active miles.
- **Growing it.** It grows through **10 house levels**, from *The Studio* to *Landmark*, and **8 rooms**, each with
  3 tiers.
- **Filling it.** It fills with **80 collectible cards**: decor, liveries, outfits, emotes and photo frames. Cards
  are cosmetic only. Nothing in them changes how a car drives or scores.

**Crates.** Crates are earned by doing what the game already rewards:

- miles,
- Pursuit Heat,
- venue time,
- the daily and weekly goals,
- a 28-day Season Road.

They wait on a real timer. One crate unlocks at a time, and one more can be queued for free.

**Gems.**

- **Free gems.** You earn about 76 gems a week (a regular player, steady state) to about 109 (a dedicated player),
  without paying.
- **Selling gems.** Gems will be sold as Apple in-app purchases in the iPhone app, at a flat 1 cent a gem. That waits
  for a server wallet; until then the store stays in test mode.
- **What gems buy.** Gems buy time (speed-ups), better-odds crates, a chosen card, an earlier 5th crate slot, and an
  earlier second build crew.
- **What gems never buy.** Gems never buy cash, cars, performance, house levels, or the weeks the top needs.

**The top.** The top is **Landmark**, house level 10.

| Who | Median weeks to Landmark (p10 to p90) | Note |
| --- | --- | --- |
| Regular free player | **40 (38-42)**, about 9 months | Simulated over 200 seeds at the mid cash assumption |
| Dedicated free player | **27** | |
| Casual free player | **114**, about 2.2 years | |
| Regular player at $9.99 a month | **36** | $89.91 in total |
| Regular player at $49.99 a month | **33** | $399.92 in total |

- **Nobody can be faster than week 26.** Landmark needs 26 "lived-in weeks", and no money buys those.
- **Free beats paid.** A dedicated free player beats a heavy-spending regular player.
- **After the top.** The long tail is **Masterwork**: all 80 cards at level 5. It takes 73 weeks for a regular free
  player and 49 for a heavy spender.

## 1. Principles (the owner's rules, as this design reads them)

1. **The house is the reason to come back.** You come back to something real you are building, not to a shop. Every
   session ends with something running: a crate unlocking, a room being built, or a friend due to drop in.
2. **Crates come from the game you already play.** Driving, Pursuit, venues, goals and the season all give crates.
   Nothing that earns a crate is new busywork.
3. **Never sell power.** Cards are cosmetic. House levels unlock rooms, displays, parties and slots, never car
   performance or score.
4. **Never sell credits.** Gems never become cash. Crates contain no cash.
   - The house is paid for in cash. Cash is earned only by driving, goals and the venue job, the same way as today.
5. **The top is reachable free, and money cannot skip it.** Landmark needs things gems cannot buy: 20,000 cash,
   2,500 active miles, 5 venue hours at each venue, and 26 lived-in weeks. Spending makes the trip shorter by weeks, not months.
6. **Odds before every crate purchase.** Every crate has its odds sheet. That includes free crates, so players learn to
   read odds before money is involved. The purchase sheet embeds the odds.
7. **The real-money cost sits beside every gem price**, everywhere a gem price appears.
8. **Honest.**
   - There are no fake timers, no fake players, no fake scarcity, and no countdown sales.
   - Multiplayer is on the roadmap only. Today the house's social life is the game's own people.
9. **Test mode until the owner says live.** Nothing is sold before it exists.

## 2. The loops

### Session loop (10 to 40 minutes)

1. **Drive.** Every 10 **active** miles drops a drive crate into a slot or onto the porch. Active means above 40 mph,
   a control input within 30 s, and not on Auto-drive.
2. **Go out.** Time at Diamond Boulevard or Vega & Vinnie's completes the daily venue goal, which gives a Boulevard
   Crate. The first visit, Regular and Local legend each give one more and stamp the passport.
3. **Come home.**
   - Open finished crates.
   - Start the next unlock, and queue one more.
   - Place new decor.
   - Level up cards with cash.
   - Start a build.
   - Talk to whoever dropped in.
4. **Leave something running.** One crate unlocks and one is queued. A build crew is working. The next session opens
   with a reveal.

### Daily loop

- **Daily goals, as today.** The drive, fast and venue goals and the streak pay the cash they pay today.
  - All three goals add **5 gems**.
  - Every 7th day of a streak adds **15 gems**.
- **Mara's Box.** One arrives from the shop downstairs every 4 hours and opens at once.
  - Up to **3 wait**. That is 12 hours, so a night's sleep loses nothing.
- **Mara's Counter.** Four fixed-price offers each day, paid in cash, never gems.
  - Today's Common card: 3 copies for 300.
  - Today's Rare card: 2 copies for 800.
  - On Mondays, an Epic card: 1 copy for 2,500.
  - On Fridays, a Legendary card: 1 copy for 10,000.
  - The offers are the same for everyone that day. This is the earned, non-random path to a specific card.
- **Heat Crate.** One a day, for a Pursuit run that reaches Heat 4.
- **Drop-in.** One of the game's people stops by the house (from house level 2).

### Weekly loop

- **The weekly challenge.** It pays the cash it pays today, plus **30 gems** and a **Weekly Crate**.
- **A lived-in week.** A week counts if you did the weekly challenge, or at least 6 daily goals that week. Landmark
  needs 26 of them.
- **Counter specials.** The Monday Epic and the Friday Legendary at Mara's Counter.
- **Friday Open House night.** From house level 9.

### Season loop (28 days)

- **The Season Road** has 30 tiers. Each tier is 25 Road Points earned this season. It reads the Road Points you
  already earn, and there is no new currency.
- **Rewards.**
  - 12 gems at every 3rd tier, so 120 a season.
  - A Chrome Crate at tiers 5, 10, 15, 20 and 25.
  - A Legend Crate at tier 30.
  - Two earn-only season cards, at tiers 15 and 30.
- **How far players get.** The simulated regular player (about 314 Road Points a week) finishes all 30 tiers. The
  casual player (about 92 a week) reaches tier 14.

### Long loop

House levels 1 to 10, then Masterwork, then the seasons' sets.

## 3. The house

### 3.1 Where it is, and how you get it

- **Where.** The Orangewood Studio is already in `homes.ts`: "A one-room studio over a tyre shop, two blocks from
  Diamond Boulevard. The 57 is at the end of the street."
  - Mara (`story.ts`) runs the tyre shop downstairs.
  - The house is this flat, and it grows into the building around it.
  - There is **one house** for everyone.
- **The key.** Mara gives the key free after the first 5 active miles. Players who already have 5 get it on first
  load. It plays as a short scene: "You've been parking out front for a week. Here."
- **Players who bought Orangewood.** They paid 8,000 cash for it, which `ProfileBook.buyHome` records.
  - They get the 8,000 back once.
  - They also get the earn-only **First Tenant** frame card.
- **Selling.** Orangewood becomes unsellable. It keeps its 1 garage slot, so `garageSlots` does not change.
- **The other eight homes** stay as they are for the players who own them. Whether to keep selling them is the owner's
  call (§15).

### 3.2 House levels (the Town Hall)

| HL | Name | Cash | Build | Style needed | Other gates (earned only) | What it unlocks |
| --- | --- | ---: | ---: | ---: | --- | --- |
| 1 | The Studio | 0 | - | - | the key | The studio room (6 decor spots); 2 crate slots, the porch (3) and the mailbox; the card book; Mara's Box and Mara's Counter; 1 build crew |
| 2 | Fixed Up | 1,000 | 30 min | 5 | 20 active miles | The Trophy Wall (Founders' Road, passport stamps, Pursuit best); daily drop-ins begin; the friendship ladder |
| 3 | The Workbench | 1,500 | 2 h | 20 | 60 mi; Diamond Boulevard first visit | The workshop (the Spare Parts bench: buy a chosen copy with Parts); 3rd crate slot |
| 4 | The Lounge | 2,500 | 6 h | 50 | 150 mi | The lounge (photo mode at home; the emote wheel at venues) |
| 5 | Next Door | 4,000 | 12 h | 120 | 300 mi; Vega & Vinnie's first visit | The flat next door becomes the kitchen; 4th crate slot; Dinner (up to 3 guests) |
| 6 | The Roof Deck | 6,000 | 24 h | 220 | 500 mi; Regular at either venue | The roof, with a view up the street to Diamond Boulevard's lights; a **second build crew**, free; Rooftop nights (up to 5 guests) |
| 7 | The Back Lot | 8,000 | 36 h | 340 | 800 mi; one Pursuit run to Heat 4 | The garage room shows up to 4 of your cars (display only, no extra garage slots); the **5th crate slot** |
| 8 | The Showroom | 10,000 | 48 h | 500 | 1,200 mi; Regular at both venues | The old storefront next to Mara's becomes a showroom with 4 plinths (cars, liveries, trophies) |
| 9 | The Sign | 14,000 | 72 h | 700 | 1,800 mi; 12 lived-in weeks | A neon sign on the roof that you name (text filter), readable from Diamond Boulevard; Friday Open House night |
| 10 | **Landmark** | 20,000 | 96 h | 900 | 2,500 mi; Local legend at both venues; 26 lived-in weeks; all 40 decor cards found; all 8 rooms at tier 3 | A city landmark plaque on the building and a pin on the World Map; the Landmark frame and nameplate; a Block Party once a season (Diamond Boulevard's food trucks park outside) |

Totals:

- **House-level cash.** 67,000 in all.
- **Build time.** 296.5 hours, about 12.4 days, across the nine builds.
- **Who builds.** A level is built by a crew. A crew builds one level or one room tier at a time.

### 3.3 Rooms

Each room has 3 tiers.

- **Tier 1** is free when the room opens.
- **Tier 2** opens more decor spots and a visible upgrade.
- **Tier 3** needs the house to be at least one level above the level that opened the room.

| Room | Opens at | Tier 2 cash / build | Tier 3 cash / build | Decor spots (tier 1/2/3) |
| --- | --- | --- | --- | --- |
| Studio | HL1 | 800 / 2 h | 2,000 / 8 h | 6 / 8 / 10 |
| Trophy Wall | HL2 | 1,100 / 4 h | 2,700 / 12 h | 2 / 4 / 6 |
| Workshop | HL3 | 1,400 / 6 h | 3,400 / 16 h | 3 / 4 / 5 |
| Lounge | HL4 | 1,700 / 8 h | 4,100 / 20 h | 5 / 7 / 9 |
| Kitchen | HL5 | 2,000 / 10 h | 4,800 / 24 h | 4 / 6 / 8 |
| Roof Deck | HL6 | 2,300 / 12 h | 5,500 / 28 h | 4 / 6 / 8 |
| Garage | HL7 | 2,600 / 14 h | 6,200 / 32 h | 2 / 3 / 4, plus up to 4 car bays |
| Showroom | HL8 | 2,900 / 16 h | 6,900 / 36 h | 2 / 3 / 4, plus 4 plinths |

- **Room cash.** Tier 2 totals 14,800 and tier 3 totals 35,600.
- **All house cash.** With the house levels, the house costs **117,400 cash**.
- **Decor spots.** There are 54 spots at tier 3, for 40 decor cards and 8 signature pieces. A full house always has
  room for everything.

## 4. Cards

### 4.1 What a card is

A card is a cosmetic, collected in the **card book**. There are five families.

| Family | What it does | Common | Rare | Epic | Legendary | Total |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Decor | A piece you place in a room | 16 | 12 | 8 | 4 | 40 |
| Livery | A paint and decal set for any car you own (looks only) | 4 | 4 | 3 | 1 | 12 |
| Outfit | What you wear on foot (and, from friendship 3, what a friend wears to your parties) | 4 | 4 | 3 | 1 | 12 |
| Emote | A gesture on foot at venues and at home | 3 | 3 | 1 | 1 | 8 |
| Frame | A photo and profile frame | 3 | 2 | 2 | 1 | 8 |
| **All** | | **30** | **25** | **17** | **8** | **80** |

**Names.** These are our own names. None repeats an existing store or garage paint name; that was checked against
`src/` and the project docs on 2026-12-16.

- **Decor, Legendary.** Orange Grove Atrium, Saddleback Stone Fireplace, Crystal Cove Picture Window, Turntable Car
  Lift.
- **Decor, Epic.** Boulevard Neon (small), Walnut Record Console, Copper Espresso Bar, Old Pump Lamp, Hand-Painted
  Route Map, Leather Chesterfield, Rooftop Fire Bowl, Chrome Tool Wall.
- **Decor, Rare.** Pendant Shop Lights, Checker Floor, Jukebox Bench, Tyre-Stack Table, "Night Lap" Arcade Cabinet,
  Wall Bike Rack, Hanging Monstera, Bucket-Seat Chair, Map Pin Board, Terracotta Planters, Chalkboard Wall, String
  Lights.
- **Decor, Common.** Shop Rag Bundle, Orange Crate Shelf, Cork Board, Floor Cushion, Desk Lamp, Wall Clock, Coffee
  Tin, Potted Succulent, Throw Rug, Parking Cone, Rolling Toolbox, Window Blinds, Bar Stool, Pinstripe Pillow, Key
  Hook, "Orangewood" Doormat.
- **Livery.**
  - Legendary: Anaheim Ember.
  - Epic: Santa Ana Wind, Bolsa Chica Twilight, Laguna Glass.
  - Rare: Brea Clay, Tustin Sage, Irvine Fog, Seal Beach Sand.
  - Common: Primer Grey, Shop White, Midnight Navy, Coachline Kit.
- **Outfit.**
  - Legendary: The Orangewood Bomber.
  - Epic: Night Run Jacket, Boulevard Varsity, Track Day Suit.
  - Rare: Pit Jacket, Driving Gloves, Canvas Work Jacket, Boulevard Beanie.
  - Common: Shop Tee, Work Hoodie, Ball Cap, Coveralls.
- **Emote.**
  - Legendary: The Last Lap.
  - Epic: Victory Point.
  - Rare: Key Toss, Headlight Flash, Lean on the Hood.
  - Common: Wave, Thumbs Up, Clap.
- **Frame.**
  - Legendary: Grand Marquee.
  - Epic: Gold Leaf, Sunset Strip.
  - Rare: Checkered, Neon Tube.
  - Common: Asphalt, Chalk Line, Orange Peel.

**Art gates the pools.** A card enters a crate pool only when its art is `ready` in `data.json`.

- Odds are per rarity. Each card's chance is the rarity's chance divided by the number of ready cards of that rarity
  (§5.4).
- When cards are added, every per-card odd changes. A new odds version is published before anything is sold, and the
  sim is rerun.

### 4.2 Levels, Style and duplicates

A card is found at level 1. Duplicate copies plus cash level it up to 5. Style is the card's base times its level, and
the house's **Style** is the sum over all cards. House levels need Style.

| Rarity | To Lv2 | To Lv3 | To Lv4 | To Lv5 | Copies to max (with the first) | Cash to max | Style at Lv1 / Lv5 |
| --- | --- | --- | --- | --- | ---: | ---: | --- |
| Common | 2 + 40 | 4 + 100 | 8 + 200 | 16 + 400 | 31 | 740 | 1 / 5 |
| Rare | 2 + 80 | 4 + 200 | 8 + 400 | 12 + 800 | 27 | 1,480 | 2 / 10 |
| Epic | 2 + 200 | 4 + 400 | 6 + 800 | 10 + 1,600 | 23 | 3,000 | 4 / 20 |
| Legendary | 1 + 400 | 2 + 800 | 4 + 1,600 | 6 + 3,200 | 14 | 6,000 | 8 / 40 |

Each cell is copies + cash. The numbers follow from the table:

- **Copies per draw.** A crate draw gives 3 copies of a Common, 2 of a Rare, and 1 of an Epic or Legendary. Mara's Box
  gives 1 copy, whatever the rarity.
- **Maxing everything** costs **158,200 cash** and gives a **maximum Style of 1,060**. Landmark needs 900.
- **Spare Parts.** Copies beyond what a card can still use become Spare Parts.
  - Each spare copy gives 0.25 Parts for a Common, 1 for a Rare, 5 for an Epic and 20 for a Legendary.
  - At the workshop's Parts bench (HL3), Parts buy one copy of a card you **choose**: Common 5, Rare 15, Epic 100,
    Legendary 400.
  - Bad luck turns slowly into a chosen card.

### 4.3 Earn-only cards (never in any crate, never sold)

- **Signature cards.** There are 8 decor pieces, one per friend at friendship level 5 (§8):
  - Mara's Tyre Iron
  - Jun's Wind-Tunnel Model
  - Sal's Courier Bag
  - Dee's Meet Banner
  - Nina's Test Helmet
  - Rocío's Signed Jersey
  - Tavo's Shaker. Tavo is new: Diamond Boulevard's bartender.
  - Lalo's Coaster Set. Lalo is new: Vega & Vinnie's bartender.
  - Tavo and Lalo are new names for owner approval. Neither name is used in `names.ts`, `story.ts` or the cast docs.
- **Season cards.** Two per season, on the Season Road.
  - They never count toward Landmark.
  - They **come back a year later** at Mara's Counter for cash, so missing a season is never permanent.
- **Plaques.** The First Tenant frame (migration) and the Landmark frame.
- **No set-completion prize comes from a paid crate.** The only set gate is "all 40 decor found" for Landmark. It can be
  finished with free crates, Mara's Counter (cash) and the Parts bench. This keeps clear of Japan's kompu gacha rule
  (§11).

## 5. Crates

### 5.1 Kinds, and how each is earned free

| Crate | How it is earned (free) | Unlock | Draws |
| --- | --- | ---: | --- |
| Mara's Box | Every 4 h from the shop downstairs, up to 3 waiting; opens at once, takes no slot | 0 | 2 draws, 1 copy each |
| Road Crate | The drive cycle: 15 of every 20 drive crates (one drive crate per 10 active miles) | 3 h | 4 |
| Chrome Crate | The drive cycle (4 of 20); Season Road tiers 5, 10, 15, 20, 25 | 8 h | 5, then 1 guaranteed Rare or better |
| Heat Crate | A Pursuit run that reaches Heat 4, once a day | 8 h | 5, then 1 guaranteed Epic or better |
| Boulevard Crate | The daily venue goal (once a day, either venue); each passport rung (First visit, Regular, Local legend at each venue: 6 in all) | 4 h | 3, then 1 guaranteed Rare or better; Outfits, Emotes and Frames only |
| Weekly Crate | The weekly challenge | 12 h | 8, then 1 Rare or better, then 1 Epic or better; +20 Spare Parts |
| Legend Crate | The drive cycle (1 of 20, so every 200 active miles); Season Road tier 30; the welcome-back gift (§12.3) | 24 h | 7, then 1 Legendary (one you lack first) |
| Gold Key Crate | **Gems only, 400 gems (about $4.00)**, 18+, in allowed storefronts | instant | 5, then 1 Rare or better |
| Showroom Crate | **Gems only, 1,000 gems (about $9.99)**, 18+, in allowed storefronts | instant | 11, then 1 Epic or better |

**The drive cycle** is `RRCRRRCRRRRCRRRCRRRL`: 15 Road, 4 Chrome and 1 Legend in every 20.

**What earns nothing.**

- Auto-drive miles, which are not active miles.
- A Pursuit run continued after an ad. It already earns nothing, and it earns no crate either.
- Anything to do with ads. Ads never give gems, crates or speed-ups.

### 5.2 Slots, the bench, the porch and the mailbox

- **Slots.** Earned crates wait in crate slots: 2 at HL1, 3 at HL3, 4 at HL5 and 5 at HL7.
- **The bench.** One crate unlocks at a time. One more can be **queued, free**, and it starts by itself the moment the
  first finishes. So two crates progress back to back while you are away. A night can cover a Legend Crate, or a
  Weekly Crate plus a Road Crate.
- **The porch.** When the slots are full, up to 3 more crates wait on the porch.
- **The mailbox.** Non-drive crates (Heat, Boulevard, Weekly, Season, welcome) are **never lost**. When slots and porch
  are full, they wait in the mailbox, which has no limit.
- **When everything is full.** Drive crates **pause**.
  - The cycle keeps its place, and up to 10 miles of progress are held.
  - The HUD says so plainly: "Porch full. Drive crates resume when there's room."
  - Nothing is lost or deleted.

**Contents are sealed when a crate is earned.**

- The contents are rolled at that moment and stored, with the version of the odds then in force.
- A speed-up buys **time only**. It never re-rolls.
- Opening shows the draws in their real order. There is no fake near-miss spin, and nothing teases a rarity that is not
  there.

### 5.3 Odds per draw

These are exact. The simulator's `--odds` prints this table, and the game's odds sheet shows the same numbers.

| Crate | Draws | Common | Rare | Epic | Legendary | Each Common / Rare / Epic / Legendary card, per draw | P(at least 1 Epic+) | P(at least 1 Legendary) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Mara's Box | 2 | 80% | 19% | 1% | 0% | 2.67% / 0.76% / 0.059% / - | 2.0% | 0.0% |
| Road Crate | 4 | 75% | 23% | 1.8% | 0.2% | 2.50% / 0.92% / 0.106% / 0.025% | 7.8% | 0.8% |
| Chrome Crate | 5 | 65% | 32% | 2.6% | 0.4% | 2.17% / 1.28% / 0.153% / 0.050% | 22.7% | 3.0% |
|  | 1 | 0% | 90% | 9% | 1% | - / 3.60% / 0.529% / 0.125% |  |  |
| Heat Crate | 5 | 64% | 33% | 2.6% | 0.4% | 2.13% / 1.32% / 0.153% / 0.050% | 100.0% | 6.9% |
|  | 1 | 0% | 0% | 95% | 5% | - / - / 5.588% / 0.625% |  |  |
| Boulevard Crate | 3 | 67% | 30% | 2.6% | 0.4% | 6.70% / 3.33% / 0.433% / 0.133% | 16.0% | 2.2% |
|  | 1 | 0% | 92% | 7% | 1% | - / 10.22% / 1.167% / 0.333% |  |  |
| Weekly Crate | 8 | 64% | 33% | 2.6% | 0.4% | 2.13% / 1.32% / 0.153% / 0.050% | 100.0% | 10.8% |
|  | 1 | 0% | 88% | 10% | 2% | - / 3.52% / 0.588% / 0.250% |  |  |
|  | 1 | 0% | 0% | 94% | 6% | - / - / 5.529% / 0.750% |  |  |
| Legend Crate | 7 | 60% | 35% | 4.4% | 0.6% | 2.00% / 1.40% / 0.259% / 0.075% | 100.0% | 100.0% |
|  | 1 | 0% | 0% | 0% | 100% (one you lack first) | - / - / - / 12.500% |  |  |
| Gold Key Crate (400 gems) | 5 | 50% | 35% | 12% | 3% | 1.67% / 1.40% / 0.706% / 0.375% | 66.7% | 18.4% |
|  | 1 | 0% | 75% | 20% | 5% | - / 3.00% / 1.176% / 0.625% |  |  |
| Showroom Crate (1000 gems) | 11 | 45% | 35% | 15% | 5% | 1.50% / 1.40% / 0.882% / 0.625% | 100.0% | 54.5% |
|  | 1 | 0% | 0% | 80% | 20% | - / - / 4.706% / 2.500% |  |  |

How to read it:

- **Pools.** The pool is all 80 cards, except the Boulevard Crate, which draws from Outfits, Emotes and Frames: 28
  cards (10 Common, 9 Rare, 6 Epic, 3 Legendary).
- **Per-card odds** are the rarity's odds divided by the number of cards of that rarity in the pool.
- **The Legend Crate's last draw** picks uniformly among the Legendaries you have not found yet. If you have all 8, it
  picks among all 8. So its per-card number reads "12.5% or better".

### 5.4 Expected contents and value

The value column is the expected copies priced at the direct-buy gem price of each copy (§6.2).

| Crate | Common copies | Rare copies | Epic copies | Legendary copies | Value (direct-buy gems) | Value per gem paid |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mara's Box | 1.60 | 0.38 | 0.02 | 0.000 | 36 | - |
| Road | 9.00 | 1.84 | 0.07 | 0.008 | 190 | - |
| Chrome | 9.75 | 5.00 | 0.22 | 0.030 | 348 | - |
| Heat | 9.60 | 3.30 | 1.08 | 0.070 | 438 | - |
| Boulevard | 6.03 | 3.64 | 0.15 | 0.022 | 239 | - |
| Weekly | 15.36 | 7.04 | 1.25 | 0.112 | 692 | - |
| Legend | 12.60 | 4.90 | 0.31 | 1.042 | 999 | - |
| Gold Key (400) | 7.50 | 5.00 | 0.80 | 0.200 | 510 | 1.27x |
| Showroom (1,000) | 14.85 | 7.70 | 2.45 | 0.750 | 1,273 | 1.27x |

**Better odds for gems.** The owner asked that gems give "greater chances". A Showroom Crate draw is 25 times as
likely as a Road Crate draw to be Legendary (5% against 0.2%). 54.5% of Showroom Crates hold a Legendary, against
0.8% of Road Crates.

**The trade-off is stated openly.** A paid crate is worth 1.27 times its gem price in expected direct-buy value. That
is the reward for accepting chance. A buyer who wants certainty pays the direct-buy price instead. Fable should judge
whether 1.27 times is a fair premium or a nudge toward chance (§14).

**Monte Carlo check.** `--mc=<crate>` draws a million crates with the game's draw code and compares the result with the
table (chi-square):

| Crate | Draws | Chi-square |
| --- | --- | --- |
| Road | 4 draws | 0.15 on 3 df |
| Chrome | 5 draws | 0.12 on 3 df |
| Chrome | guaranteed draw | 2.12 on 2 df |
| Legend | 7 draws | 0.94 on 3 df |
| Showroom (200,000 crates) | 11 draws | 2.36 on 3 df |
| Showroom (200,000 crates) | guaranteed draw | 0.17 on 1 df |

All are well inside chance.

## 6. Gems

### 6.1 Free gems

| Source | Gems | How often |
| --- | ---: | --- |
| All three daily goals | 5 | per day |
| The weekly challenge | 30 | per week |
| Each 7th day of a streak | 15 | per full week of streak |
| Season Road, every 3rd tier | 12 | 10 per season = 120 |
| Each house level | 50 | 9 in all = 450, once |
| Passport rungs (First visit / Regular / Local legend) | 20 / 40 / 80 | per venue: 140; both venues 280, once |
| Housewarming (at the key) | 50 | once (not in the sim) |

**Simulated free gems per week over the first 26 weeks.** This is the median of 200 seeds, from `--gems --cash=mid`.

| Player | All three goals | Weekly | Streak | Season | Rungs | House levels | Total a week | One-off part | Recurring | Season tiers |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| casual (3 days a week, 20 mi a day) | 5.4 | 2.3 | 0.0 | 12.9 | 6.2 | 11.5 | 38.5 | 17.7 | about 21 | 14 |
| regular (5 days, 45 mi) | 15.0 | 30.0 | 0.6 | 31.4 | 10.8 | 15.4 | 102.3 | 26.2 | about 76 | 30 |
| dedicated (7 days, 80 mi) | 31.3 | 30.0 | 15.0 | 32.3 | 10.8 | 15.4 | 135.2 | 26.2 | about 109 | 30 |

**What that means.** A regular free player earns a Showroom Crate's worth of gems (1,000) about every 10 to 13 weeks.
Or they can spend the same gems on about 100 hours of speed-ups.

### 6.2 What gems buy

The real-money cost is shown beside every gem price.

| Use | Gems | Shown as (US storefront) | Limits |
| --- | ---: | --- | --- |
| Speed up a crate or a build, per hour left (rounded up, minimum 1) | 10 | about $0.10 per hour | Linear: no surcharge, no free first one that then gets dearer |
| A Road Crate's full 3 h | 30 | about $0.30 | |
| A Chrome or Heat Crate's full 8 h | 80 | about $0.80 | |
| A Legend Crate's full 24 h | 240 | about $2.40 | |
| The Landmark build's full 96 h | 960 | about $9.59 | |
| Gold Key Crate | 400 | about $4.00 | 18+ and allowed storefronts only; odds first |
| Showroom Crate | 1,000 | about $9.99 | 18+ and allowed storefronts only; odds first |
| A chosen copy (direct buy, no chance) | 12 / 36 / 150 / 600 | about $0.12 / $0.36 / $1.50 / $5.99 | Common / Rare / Epic / Legendary; any card already found; at most 1 Legendary copy a day |
| The early 5th slot ("The Extra Shelf": 5 crate slots now, instead of at HL7) | 400 | about $4.00 | Offered only below HL7 |
| The early second crew (instead of at HL6) | 500 | about $5.00 | Offered only below HL6 |

**Gems never buy:**

- cash, credits, cars, garage slots or memberships;
- house levels, Style, miles, passport rungs or lived-in weeks;
- Mara's Counter offers (cash only);
- season cards or signature cards;
- anything that changes driving or scoring.

**How the "about" figure is worked out.**

- It is gems times the store's own price of the 1,000-gem pack divided by 1,000, in the player's storefront currency.
- It comes from StoreKit `Product.price` and is formatted with `priceFormatStyle`.
- If that pack is unavailable, the nearest pack is used.
- In test mode it reads "about $X (test mode: nothing is charged)".

**Spending order.**

- Free gems are spent first. Paid gems stay unspent longest, so a refund can remove them cleanly (§10.4).
- The gem ledger shows both balances.

**Gems never expire** (Apple 3.1.1).

### 6.3 Gem packs (Apple consumable in-app purchases, iPhone app only)

| Product id | Price (USD) | Gems | Cents per gem |
| --- | ---: | ---: | ---: |
| `com.topspeedoc.ultra.gems_100` | 0.99 | 100 | 0.990 |
| `com.topspeedoc.ultra.gems_200` | 1.99 | 200 | 0.995 |
| `com.topspeedoc.ultra.gems_500` | 4.99 | 500 | 0.998 |
| `com.topspeedoc.ultra.gems_1000` | 9.99 | 1,000 | 0.999 |
| `com.topspeedoc.ultra.gems_2000` | 19.99 | 2,000 | 0.9995 |
| `com.topspeedoc.ultra.gems_5000` | 49.99 | 5,000 | 0.9998 |

- **Flat rate on purpose.** There are no bonus gems on big packs, so nothing rewards buying more than you need. Every
  crate and slot price is a multiple of 100, so they can be bought exactly. The EU consumer authorities' principles ask
  for this (§11).
- **Names.** The product ids follow the existing `com.topspeedoc.ultra.remove_ads` pattern.
- **On the web.** The web game sells no gems. Free gems work the same there.
- **No paid gems before the wallet.** No paid gems exist until the server wallet does (§12.4). An on-device balance
  could be lost on reinstall, and Apple requires bought currency never to expire and to be restorable.

## 7. The top goal: Landmark, and how long it takes

### 7.1 What Landmark needs

All of these:

- **House level 9.**
- **20,000 cash.**
- **The 96-hour build.**
- **Style 900** out of 1,060.
- **2,500 active miles.**
- **Local legend at both venues**, which is 5 active hours at each.
- **26 lived-in weeks.**
- **All 40 decor cards found.**
- **All 8 rooms at tier 3.**

Gems can shorten only the build timers and the card supply. Cash, miles, venue hours and lived-in weeks are earned only.

After Landmark comes **Masterwork**: all 80 cards at level 5, a gold card book, and a Masterwork plaque.

### 7.2 The simulation (`engagement-sim.mjs`)

**One simulated player per seed.** Each day, the simulated player:

- drives their miles in parts before each check-in (the times of day are fixed per player);
- earns cash per active mile;
- finishes daily goals by the rules in `progress.ts`;
- visits a venue with a set chance;
- makes a Heat 4 run with a set chance.

**What the simulation runs.**

- **Crates:** every crate source above; slots, porch and mailbox; one crate unlocking and one queued; Mara's Box every
  4 h, up to 3 waiting.
- **Season and passport:** the Season Road; passport rungs; the Vega & Vinnie's membership (1,200 cash).
- **Cards:** card levels and Spare Parts; Mara's Counter.
- **Building:** the crews; house levels; rooms.
- **Gems:** for spenders, a monthly gem pack and a spending policy.

**Cash comes only from driving, goals, the streak and the venue job.** The `--check` mode scans the crate and gem code
for any cash path and fails if it finds one.

**The players.**

| Player | Days | Active miles a day | Check-ins | Seconds over 150 mph | Venue chance, minutes | Heat 4 chance |
| --- | --- | ---: | --- | ---: | --- | ---: |
| casual | Tue, Thu, Sun | 20 | 12:00, 20:00 | 30 | 35%, 15 | 25% |
| regular | Mon, Tue, Thu, Fri, Sat | 45 | 8:00, 13:00, 21:00 | 70 | 60%, 15 | 50% |
| dedicated | every day | 80 | 7:00, 11:00, 15:00, 19:00, 23:00 | 150 | 90%, 20 | 80% |

**The spending policies.**

- **free:** free gems saved for Showroom Crates.
- **minor:** under 18, so no gem crates. Gems speed up a crate only when the porch is full.
- **spend:** the early 5th slot, then speed-ups.
- **heavy:** slot and crew, crate and build speed-ups, then Showroom Crates.

**Cash per active mile is an assumption until slice 1 measures it.**

- Distance alone pays about 8.05 cash a mile (1/200 a metre).
- Clean passes, near misses and the speed bonus add to that. `PROJECT_OC_PROGRESS.md` measured about 1,845 cash an hour
  flat out at the hypercar cap.
- The sim runs three cases: **low 10, mid 16, high 24** cash a mile.

### 7.3 Results: mid cash (16 a mile), 200 seeds

"Week N" means reached during the Nth week of play. Values are medians unless marked.

| Player | HL3 | HL5 | HL8 | HL9 | **Landmark p10 / median / p90** | Reached by week 160 | Masterwork | $ spent by Landmark | Cash earned a week |
| --- | ---: | ---: | ---: | ---: | --- | ---: | ---: | ---: | ---: |
| casual, free | 2 | 7 | 36 | 57 | **107 / 114 / 123** | 100% | over 160 | $0 | 3,298 |
| regular, free | 1 | 2 | 12 | 20 | **38 / 40 / 42** | 100% | 73 | $0 | 7,082 |
| regular, free, under 18 (no gem crates) | 1 | 2 | 12 | 19 | **37 / 40 / 42** | 100% | 72 | $0 | 7,106 |
| dedicated, free | 1 | 1 | 7 | 13 | **26 / 27 / 27** | 100% | 49 | $0 | 15,428 |
| regular, $4.99 a month | 1 | 2 | 12 | 19 | **35 / 37 / 39** | 100% | 65 | $44.91 | 7,092 |
| regular, $9.99 a month | 1 | 2 | 12 | 19 | **33 / 36 / 38** | 100% | 64 | $89.91 | 7,108 |
| regular, $49.99 a month | 1 | 2 | 11 | 17 | **32 / 33 / 33** | 100% | 49 | $399.92 | 7,111 |
| dedicated, $49.99 a month | 1 | 1 | 6 | 13 | **26 / 26 / 27** | 100% | 37 | $299.94 | 15,450 |

**The week each Landmark gate was met (medians).** The last gate met decides the week.

| Player | Style 900 | 20,000 cash in hand | 26 lived-in weeks | Both venues Local legend | 2,500 mi | All 40 decor | Rooms at tier 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| casual, free | **114** | 91 | 27 | 48 | 42 | 24 | 80 |
| regular, free | 38 | **40** | 26 | 16 | 12 | 8 | 27 |
| dedicated, free | 25 | 23 | **26** | 8 | 5 | 6 | 13 |
| regular, $49.99 a month | 26 | 29 | 26 | 15 | 12 | 5 | **32** |

### 7.4 Results: low and high cash

**Landmark, median weeks:**

| Player | Low (10 a mile) | Mid (16) | High (24) |
| --- | ---: | ---: | ---: |
| casual, free | 115 | 114 | 116 |
| regular, free | 42 (40 to 44) | 40 | 38 |
| regular, free, under 18 | 41 | 40 | 38 |
| dedicated, free | 28 | 27 | 27 |
| regular, $4.99 a month | 40 | 37 | 35 |
| regular, $9.99 a month | 40 | 36 | 34 |
| regular, $49.99 a month | 39 ($449.91) | 33 ($399.92) | 28 ($349.93) |
| dedicated, $49.99 a month | 26 | 26 | 26 |

**Masterwork, median weeks:**

| Player | Low | Mid | High |
| --- | ---: | ---: | ---: |
| regular, free | 76 | 73 | 70 |
| regular, $49.99 a month | 52 | 49 | 48 |

### 7.5 What the numbers say

- **The top is reachable free, and it is hard.**
  - A regular free player gets there in about 9 to 10 months.
  - A dedicated free player gets there in about 6 months, at the 26-week floor.
  - A casual player gets there in about 2.2 years. Their last gate is Style, because 3 days a week gives few
    duplicates.
- **Spending helps, modestly.**
  - $9.99 a month saves a regular player about 4 weeks.
  - $49.99 a month saves 7 weeks at mid cash and 10 at high.
  - Spending matters more for Masterwork: 24 weeks sooner for $49.99 a month.
- **Money cannot buy the top.**
  - The dedicated free player (27 weeks) beats the heavy-spending regular player (33).
  - No spender beats week 26. `--check` asserts both facts.
- **The under-18 path is as fast as the adult free path** (40 against 40 weeks). Barring gem crates for minors costs
  them nothing at the top.
- **What the sim leaves out.** It does not model signature cards, season cards, the housewarming gems or the
  welcome-back crate, all of which only add. Real times are slightly shorter for everyone, so the table is
  conservative.

## 8. Social hooks that are honest today

Today the house's social life is **the game's own people**. They are named and written, they live in the world, and
they are clearly characters. There are 8 friends:

| Friend | Who | Where you meet them |
| --- | --- | --- |
| Mara | Tyre shop downstairs | Home |
| Jun | Aero engineer | Irvine |
| Sal | Courier | Santa Ana |
| Dee | Organises a car meet | Her meet |
| Nina | Vela test driver | On the road, in her story scenes |
| Rocío | House player | Vega & Vinnie's |
| Tavo (new) | Bartender | Diamond Boulevard |
| Lalo (new) | Bartender | Vega & Vinnie's |

### 8.1 The friendship ladder (1 to 5 per friend)

**Points.**

| Action | Points |
| --- | ---: |
| A drop-in at the house (one friend a day, from HL2; talk to them) | +1 |
| Meeting them at their venue (Tavo, Rocío, Lalo; one a day each) | +1 |
| Each guest at a party | +3 |
| Placing a decor piece they like (each friend likes one family or theme; once per card) | +2 |
| Giving a spare copy (at most one a day) | +1 |

**Levels.** Level 2 at 5 points, level 3 at 15, level 4 at 35 and level 5 at 70.

**Rewards.**

- Level 2: their photo on the Trophy Wall.
- Level 3: they wear an outfit you gave them to your parties.
- Level 4: a short story scene at the house.
- Level 5: their **signature card**, which is earn-only.

**No gems and no cash come from friendship.** The economy stays as simulated, and friendship cannot become a grind for
currency.

### 8.2 Parties

| Party | From | Guests | How often |
| --- | --- | --- | --- |
| Dinner | HL5, kitchen | Up to 3 | Once a day |
| Rooftop night | HL6 | Up to 5 | Evenings in game time |
| Open House | HL9 | Every friend at level 2 or more, plus walk-in neighbours | Friday nights, 6 to 10 PM local time |
| Block Party | HL10 | Diamond Boulevard's food trucks park outside | Once a season |

- **Walk-in neighbours.** They are townspeople and are labelled as such. They comment on your decor; their lines come
  from your Style and the rooms.
- **What a party gives.** Friendship points, a group photo for the Trophy Wall, and lines that react to what you have
  built.
- **What a party never gives.** Gems, cash, or a crate.

### 8.3 What we will not do

- **No fake players.** Nothing invented poses as a real person. No made-up "players visited your house". No feed of
  "Kai just opened a Legendary". No fake counts of people who bought something.
- **No invite-for-gems and no friend codes** until multiplayer exists. Multiplayer is on the roadmap, with no date.
  - Today's proximity chat is a local test only (`PROJECT_OC_CHAT.md`).
- **When real friends arrive:**
  - real players can visit your house, using the existing party slots;
  - they can sign your guestbook;
  - they can trade spare copies as gifts, card for card, with no gem value and no market.
  - Until then, nothing in the game or the store mentions real friends.

## 9. Ties to existing systems (nothing breaks)

| System today | What the house adds | What does not change |
| --- | --- | --- |
| Active miles (`progress.ts`) | One drive crate per 10 active miles; mile gates on house levels | Its definition (over 40 mph, input within 30 s, not Auto-drive) and how car unlocks by miles work |
| Road Points and tier multipliers | The Season Road reads Road Points earned this season | No new currency; Road Points keep every current use |
| Venue passport (`lot57`, `stoppage`; First visit, Regular, Local legend) | Each rung gives 20/40/80 gems and a Boulevard Crate; rungs gate HL3, HL5, HL6, HL8 and HL10 | The rung times (Regular: all spots plus 1 h; Local legend: 5 h) and the stamps |
| Vega & Vinnie's membership (1,200 cash, first visit as guest pass) | Nothing, except that HL5 asks for the first visit | Gems never buy a membership; the price and the guest pass stay |
| The marketer job (10 or 30 a minute, 400 a day) | Its cash funds the house | Unchanged |
| Daily goals, the all-three bonus, the streak and its saver | All three give 5 gems; the 7th streak day gives 15; the venue goal gives a Boulevard Crate | Every cash amount |
| The weekly challenge | +30 gems, a Weekly Crate, and counts as a lived-in week | Every cash amount |
| Cash (profile `credits`) | The house is the main cash sink: 117,400 for the house, 158,200 for every card at level 5, plus Mara's Counter | Cash is earned only; gems and crates never add cash |
| XP and level (400·(n-1)^1.5) | Nothing | Crates and gems give no XP |
| Homes (`homes.ts`) | Orangewood becomes the house: given free, unsellable, the 8,000 refunded to past buyers | The other eight homes and their garage slots |
| Founders' Road (400 mi plus a 4:00 Heat 5 run by Mar 31, 2027) | Shown on the Trophy Wall and on a Showroom plinth | Its rules and its prize |
| Ads (iPhone app only) | Nothing | An ad-continued Pursuit run still earns nothing, now including crates |
| The break reminder after an hour | Crate notifications never fire during a reminder | It still fires |
| The store (`src/store/`, test mode in `config.ts`) | Gem packs and gem crates as new catalogue entries, behind flags | Test mode until the owner says live |

## 10. Guardrails

### 10.1 No fake timers and no pressure

- **Timers are real.** Every timer is the time shown. A crate always takes its stated unlock time, and a build always
  takes its stated build time.
  - Timers use wall-clock time with a guard against clock jumps. In single-player on-device play, a clock change can
    at worst speed up a free crate; we accept that.
  - Once the server wallet exists, gem-bought items use server time.
- **Speed-ups are priced linearly** at 10 gems an hour. There is no "almost done" discount trick and no price that
  rises with urgency.
- **No limited-time sales.**
  - No countdown offers on gems or crates.
  - No "last chance".
  - No pop-up offers after a bad draw.
  - No prices personalised to the player.
- **Notifications.**
  - Opt-in only.
  - At most one a day, for "a crate is ready" or "a build is done".
  - Never between 9 PM and 8 AM local time.
  - Never for offers.
- **Nothing punishes a missed day.**
  - Mara's Box holds 12 hours.
  - The mailbox holds non-drive crates forever.
  - The streak keeps its weekly saver.
  - Lived-in weeks need 6 goals or the weekly challenge, not 7 days.
  - Season cards come back a year later.

### 10.2 Ages and consent

Extend `ageState()` in `src/store/account.ts` from `'unknown' | 'ok' | 'under13'` to
`'unknown' | 'under13' | 'teen' | 'adult'`. Today's `'ok'` migrates to `'teen'` until the player is asked again before
their first gem crate.

| Age band | Free play, free crates, free gems | Buy gem packs | Gem crates (Gold Key, Showroom) | Monthly spend cap |
| --- | --- | --- | --- | --- |
| under 13 | yes | **no** (no purchases at all, as today) | no | $0 |
| 13 to 17 | yes | Yes, with a parent or guardian's consent recorded on the device ("A parent or guardian said yes"), plus Apple's Ask to Buy where the family uses it | **no**, even with free gems | **$20 per 30 days** |
| 18+ | yes | yes | yes, in allowed storefronts | **$100 per 30 days** by default |

- **Lowering a cap** takes effect at once.
- **Raising a cap** (18+ only, up to $250) takes effect after **72 hours**.
- **The 18th birthday.** The month and year of birth are kept on the device only, so the band moves to adult on the
  18th birthday without asking again.
- **Apple's age APIs.** When Apple's age-range signals are available (Texas SB 2420 and California AB 1043, per
  `PROJECT_OC_MONETIZATION.md` §8.2), they override what the player typed.
- **Gem crates are 18+ whatever gems pay for them.** Gems are one currency, and money can buy it.

### 10.3 Spending visibility

- **Settings, Spending** shows:
  - the last 30 days and the lifetime total in money;
  - the cap;
  - the gem ledger (each grant and spend, with its source).
- **After 3 purchases in 24 hours**, the next purchase opens a pause sheet first. It shows this month's spend and the
  cap.

### 10.4 Refunds and disputes

Apple handles refunds. The server learns of them through App Store Server Notifications V2 (`REFUND`,
`CONSUMPTION_REQUEST`).

**On a refund:**

1. Remove that purchase's gems from the unspent **paid** balance.
2. If they are already spent, the paid balance goes **negative**.
   - Gem purchases and gem spending pause until free gems pay the balance back.
   - The player sees the ledger line that explains it.
3. **Never** take back opened cards, house levels, cash, cars or miles. **Never** lock the account or block driving.
4. **Repeated refunds.** Three or more refunds in 90 days pause gem purchases for 30 days. The player is told, and an
   appeal goes to the support contact (TODO: support email).

**`CONSUMPTION_REQUEST`.** Send Consumption Information only when the player has agreed in settings. The default is
not agreed. Apple asks for an answer within about 12 hours.

**Disputes.** "A problem with a purchase?" shows the ledger entry and links to Apple's Report a Problem page. We
cannot refund App Store purchases ourselves, and the screen says so.

### 10.5 Where gem crates are off

The storefront comes from StoreKit (`Storefront.current.countryCode`). Gem crates are on only in storefronts on an
**allow-list**.

**At launch the allow-list is the United States only.** In every other storefront, Gold Key and Showroom Crates are
hidden. Gems still buy speed-ups, direct buys, the slot and the crew.

| Storefront | Gem crates | Also off | Why |
| --- | --- | --- | --- |
| Belgium | off | Gem speed-ups on crates | The Gaming Commission treats paid loot boxes as gambling. An Antwerp court referred a case against Apple to the CJEU (C-47/25, pending) |
| Netherlands | off | | Highest court for EA 2022 (no game of chance), but the EU action below is open; off by caution |
| Rest of EU/EEA | off | | The CPC network's 2026 action against virtual-currency practices (Supercell and King among those named) is open; revisit after it closes |
| United Kingdom | off until the owner decides | | The Ukie principles allow paid random items with odds and parental controls; the DCMS review found them not fully effective |
| Brazil | off | Gem speed-ups on crates | Law 15.211/2025 (ECA Digital) bans loot boxes in games likely accessed by minors, in force March 17, 2026 |
| Japan | off | | Kompu gacha is illegal; ordinary gacha is allowed, but we do not want to test the line |
| Australia | off | | Paid loot boxes mean an M classification, and Apple's Australia override raises the age rating |
| South Korea, China | off | | Not checked in this design (Korea's odds law, China's rules); off until checked |
| Web game | never | | No gem sales on the web at all |

**In "speed-ups off" storefronts**, earned crates unlock only by waiting. Gems still buy the slot, the crew and direct
buys. Every crate there was earned free, and no money ever touches chance.

## 11. Compliance, with sources

**How these were checked.**

- **Opened directly with WebFetch:** the two Apple pages.
- **Read only from search-result summaries,** without opening the page: everything marked "via search".
- **Not reachable:** `ftc.gov` returned ENOTFOUND from this session, so the FTC's own pages were not opened. The host
  must be allowed in the session's network settings to check them first-hand.
- **Not re-checked today:** rules carried from `PROJECT_OC_MONETIZATION.md`.

| Rule | Source | Checked how | What it says | What this design does |
| --- | --- | --- | --- | --- |
| Odds before purchase | Apple App Review Guidelines 3.1.1, https://developer.apple.com/app-store/review/guidelines/ | Opened | "Apps offering 'loot boxes' or other mechanisms that provide randomized virtual items for purchase must disclose the odds of receiving each type of item to customers prior to purchase." | An odds sheet on every crate; the buy sheet embeds rarity and per-card odds, and the first buy of each odds version needs a tap on "I've read the odds" |
| Currency never expires; restore | Same page, 3.1.1 | Opened | "Any credits or in-game currencies purchased via in-app purchase may not expire, and you should make sure you have a restore mechanism for any restorable in-app purchases." | Gems never expire; paid gems live in a server wallet tied to the account (slice 6), never on-device only |
| Age rating for loot boxes | Apple age ratings, https://developer.apple.com/help/app-store-connect/reference/age-ratings; the 2025 update, https://developer.apple.com/news/?id=ks775ehf | Ratings page opened; news via search | Loot boxes are a rating question; Australia shows a higher regional rating for purchasable loot boxes. The page reads 15 in one place and 16+ in its override table | Answer "Yes" to loot boxes when gem crates ship; purchases stay 13+ and gem crates 18+ whatever the store rating |
| Refund handling | Apple, Send Consumption Information, https://developer.apple.com/documentation/appstoreserverapi/send-consumption-information | via search | Answer `CONSUMPTION_REQUEST` within about 12 h; send data only with the customer's consent | §10.4 |
| Under-16 consent, odds, exchange rates, direct purchase | FTC v. Cognosphere (HoYoverse, Genshin Impact), Jan 2025: https://www.ftc.gov/business-guidance/blog/2025/01/level-tips-businesses-ftcs-settlement-genshin-impact-developer-hoyoverse ; https://www.pocketgamer.biz/hoyoverse-agrees-to-20-million-settlement-with-ftc-over-loot-boxes ; https://www.pcgamer.com/games/rpg/ftc-says-genshin-impact-deceived-children-and-orders-its-publisher-to-pay-a-usd20-million-fine-and-stop-selling-loot-boxes-to-kids | via search (ftc.gov not reachable) | A $20M penalty; no loot-box sales to under-16s without parental consent; show odds and the real-money exchange rate; let players buy loot-box items directly for money | Gem crates 18+; real money beside every gem price; a direct buy for every crate card. **Not verified:** the order's final text and court approval |
| Real-money prices, one currency, exact amounts | EU CPC Key Principles on in-game virtual currencies (March 2025): https://www.reedsmith.com/articles/qas-on-the-eu-consumer-protection-authorities-joint-guidance-paper/ ; https://techinsights.linklaters.com/post/102k6t4/game-changer-eu-introduces-consumer-protection-guidance-for-in-game-virtual-curr ; https://esportsinsider.com/regulation-of-ingame-currencies | via search (law-firm summaries; the official text not opened) | Show the real-money price, avoid layers of currencies, and let people buy what they need without leftovers (commentary). Soft law | One gem currency; money shown beside every price; flat packs and prices in multiples of 100. **Not verified:** the official wording |
| EU enforcement | CPC coordinated action, autumn 2026: https://www.acm.nl/en/publications/acm-and-other-european-consumer-authorities-step-action-protect-gamers-against-deception ; https://pocketgamer.biz/europes-cpc-targets-king-supercell-mojang-and-others-over-virtual-currencies | via search | Nine companies, including Supercell, are asked to change virtual-currency practices | Gem crates off in the EU/EEA at launch |
| Belgium | https://www.taylorwessing.com/en/insights-and-events/insights/2025/03/an-iphone-a-gambling-problem-and-the-loot-box-debate ; https://gamedeveloper.com/business/belgian-gaming-commission-declares-loot-boxes-illegal | via search | Paid loot boxes are treated as gambling (2018); the ban is hard to enforce (the Commission, Dec 2024); an Antwerp court referred LS v Apple to the CJEU (C-47/25) | Gem crates and crate speed-ups off |
| Netherlands | https://cms.law/en/nld/legal-updates/dutch-court-rules-fifa-loot-boxes-not-a-game-of-chance-revokes-ea-penalty ; https://www.raadvanstate.nl/actueel/nieuws/@130206/dwangsom-onterecht-opgelegd-loot-boxes/ | via search | Raad van State, March 9, 2022: FIFA packs are not a game of chance under Dutch law; the penalty revoked | Off by caution (EU action) |
| UK | https://www.gov.uk/guidance/loot-boxes-independent-research-into-industry-led-principles ; https://www.gov.uk/government/news/government-steps-up-industry-pressure-on-loot-box-protections | via search | Ukie's 11 principles (2023): no paid random items for under-18s without parental consent, and odds disclosure; the government says they are not yet fully effective | Off until the owner decides; if on: 18+ and odds, already met |
| PEGI (Europe) | https://www.osborneclarke.com/insights/games-loot-boxes-get-16-plus-age-rating-europe-under-pegi-overhaul ; https://www.pocketgamer.biz/pegi-expands-age-ratings-to-cover-loot-boxes-and-in-game-spending | via search | From June 2026, paid random items default to PEGI 16; ESRB in the US is not following | Matters only if we ship a PEGI-rated build; gem crates are off in Europe anyway. **Not verified on pegi.info**, including any rule on time-based nudges |
| Australia | https://www.classification.gov.au/about-us/media-and-news/news/new-classifications-for-gambling-content-video-games | via search | From Sept 22, 2024: paid loot boxes mean M at least; simulated gambling means R18+ | Gem crates off; there is no simulated gambling anywhere |
| Brazil | https://www.bakermckenzie.com/en/insights/brazil-digital-eca-sets-new-protections ; https://www.pocketgamer.biz/brazil-bans-loot-boxes-for-under-18s-in-online-child-safety-measure | via search | Law 15.211/2025 (ECA Digital), signed Sept 17, 2025, in force March 17, 2026; bans loot boxes in games aimed at or likely accessed by minors | Gem crates and crate speed-ups off. **Not verified:** whether its definition covers only paid boxes (we assume paid; free earned crates stay) |
| Japan | https://gamedeveloper.com/business/why-quot-kompu-gacha-quot-was-banned ; https://monolith.law/en/general-corporate/game-random-complete-illegal | via search | Kompu gacha (a prize for completing a set from paid random draws) is illegal under the Premiums Act (CAA, 2012); ordinary gacha is legal | Gem crates off; no set prize anywhere depends on paid crates |
| US states | https://www.nysenate.gov/legislation/bills/2025/A10709 | via search | No enacted US state loot-box law found; New York A10709/S10091 and Hawaii SB 3025 are pending | US-only allow-list; recheck before going live |
| COPPA, California AB 2426 and AB 1043, Texas SB 2420 | `PROJECT_OC_MONETIZATION.md` §8.1 and §8.2 | not re-checked today | Under-13 data, "licence, not ownership" wording for digital goods, and age signals | Under-13: no purchases; the gem pack sheet says "Gems are a licence to use in-game items; they are not money and have no cash value"; age signals feed §10.2 |
| How Clash games work now (design context) | https://royaleapi.com/blog/rip-chests-2025-q1-update ; https://egw.news/gaming/news/26988/clash-royale-march-2025-update-brings-major-change-zXrplBuv1 ; https://cocmap.com/read/smart-gem-investments-in-clash-of-clans | via search (fan sites) | Clash Royale dropped chest slots and timers on March 31, 2025, for "Lucky Drops"; Clash of Clans sells extra builders for gems (500 for the 3rd, 1,000 for the 4th) | Our timers are softened (a free queue, the porch and the mailbox, a 12 h hold); a risk below |

**Could not verify.**

- The FTC's own pages (host blocked).
- The final text of the HoYoverse order, and whether a court approved it.
- The official EU CPC text.
- The exact loot-box definition in Brazil's ECA Digital.
- PEGI's full 2026 criteria.
- Australia's exact Apple regional rating (15 or 16+).
- The status of the CJEU case C-47/25.
- South Korea's and China's rules.
- The current status of the US state bills.

**All of these need a recheck before anything is sold.**

## 12. Data model and save migration

### 12.1 Files

All of these are pure logic and are not shared with the Taqueria site.

- `src/game/house/data.json`: every number in this design (`CFG`), the 80 cards and the 8 signature cards with art
  state, and the crate tables with an `oddsVersion`. **The sim imports the same file** (slice 1), so the shipped
  numbers and the simulated numbers cannot drift apart.
- `src/game/house/odds.ts`: `pickRarity`, `rollCrate(def, pool, rng)`, `oddsSheet(crate)`, the per-card odds and the
  expected values.
- `src/game/house/economy.ts`: slots, the bench, porch and mailbox, the drive cycle, Mara's Box, card copies and
  levels, Style, Parts, Mara's Counter.
- `src/game/house/rules.ts`: house-level gates, room tiers, crews, lived-in weeks, the Season Road.
- `src/game/house/friends.ts`: the friendship ladder and parties.
- `src/store/gems.ts`: the gem ledger, the spending order, caps, age band, storefront switches, and the "about $X"
  formatter.
- `src/store/iap.ts`: add the six consumables to `IAP_PRODUCTS` as `type: 'consumable'`.

### 12.2 The save: `tsu.house`, version 1

```ts
type Rarity = 'C' | 'R' | 'E' | 'L';
type CrateId = 'mara' | 'road' | 'chrome' | 'heat' | 'boulevard' | 'weekly' | 'legend' | 'goldkey' | 'showroom';
type RoomId = 'studio' | 'trophy' | 'workshop' | 'lounge' | 'kitchen' | 'roof' | 'garage' | 'showroom';
interface HeldCrate {
  uid: string; crate: CrateId; earnedAt: number;
  src: 'drive' | 'heat' | 'venue' | 'rung' | 'weekly' | 'season' | 'welcome' | 'gems';
  oddsVersion: string;
  contents: { card: string; copies: number }[];   // rolled and sealed when earned
}
interface HouseSave {
  v: 1;
  keyAt: number | null;                            // when Mara gave the key
  hl: number;                                      // 1..10
  rooms: Record<RoomId, 1 | 2 | 3>;
  crews: { job: { kind: 'hl' | 'room'; room?: RoomId; tier?: 2 | 3 } | null; startedAt: number; until: number }[];
  extraShelf: boolean; earlyCrew: boolean;         // gem buys (kept as history even after HL7 / HL6)
  slots: HeldCrate[]; porch: HeldCrate[]; mailbox: HeldCrate[];
  bench: { unlocking: { uid: string; until: number } | null; queued: string | null };
  driveCycle: { idx: number; pendingMiles: number };
  maraBox: { held: number; anchor: number };
  cards: Record<string, { lvl: 0 | 1 | 2 | 3 | 4 | 5; copies: number; firstAt: number }>;
  parts: number;
  placed: Record<string, string>;                  // decor spot id -> card id
  weeks: { id: string; goals: number; weekly: boolean }[];  // ISO weeks, for lived-in weeks
  season: { id: string; rpAtStart: number; claimed: number[] };
  friends: Record<string, { pts: number; lvl: 1 | 2 | 3 | 4 | 5; lastDropIn: string | null }>;
  counter: { day: string; bought: string[] };
  gemsFree: number;                                // free gems live on-device; paid gems live on the server
  ledger: { at: number; delta: number; kind: 'free' | 'paid'; src: string; ref?: string }[];  // last 500
  plaques: string[];                               // 'first-tenant', 'landmark', 'masterwork'
  migrated: { homes: boolean; welcome: boolean };
  seenOdds: Partial<Record<CrateId, string>>;      // the odds version acknowledged, per crate
}
```

**Style is derived and never stored.** It is the sum over cards of base times level.

**Future versions.**

- A save with an unknown future version loads read-only, so an older build never overwrites a newer save.
- Migrations live in a table keyed by version, as `progress.ts` does.

### 12.3 Migration (first load with the house flag on)

1. **Create the save.** If `tsu.house` is missing, create version 1 at HL1. Give the key now if lifetime active miles
   are 5 or more; otherwise the key comes at 5.
2. **Orangewood.**
   - If `tsu.profile` owns `orangewood` and `migrated.homes` is false: add 8,000 to `credits` once, add the
     **First Tenant** plaque, and set `migrated.homes`.
   - The check is on the house save's flag, so a crash between the two writes cannot pay twice. The house is written
     first, with `homes: 'pending'`, then the profile, then `homes: true`.
   - Players who never bought Orangewood get it added to `homes` at the key. They keep the same 1 garage slot as a
     buyer.
   - `sellHome('orangewood')` now refuses.
3. **Welcome back.** Players with 100 or more lifetime active miles get one **Legend Crate** in the mailbox.
4. **Housewarming.** 50 free gems at the key, recorded in the ledger as `src: 'housewarming'`.
5. **Age band.** The stored `'ok'` becomes `'teen'` until the player is asked again (§10.2).
6. **Lived-in weeks** start counting from the migration week. Earlier weeks are not reconstructed.

### 12.4 The paid-gem wallet (server; slice 6)

- **Tables.**
  - `gem_ledger(user_id, delta, kind, src, apple_transaction_id unique, created_at)`.
  - The paid balance is computed from the ledger.
- **Purchase flow.**
  1. The StoreKit 2 transaction is sent to the server.
  2. The server verifies the JWS.
  3. The server writes the grant once per `transaction.id`.
  4. The app calls `finish()` only after the grant is written.
- **Notifications.** App Store Server Notifications V2 for `REFUND`, `REVOKE` and `CONSUMPTION_REQUEST`.
- **Restore.** Sign in on a new device and the wallet follows the account. This is our "restore mechanism" for
  consumables.
- **Until the wallet exists,** gem packs run only against the StoreKit test configuration, in test mode. Nothing is
  charged, and test gems are wiped when the store goes live.

## 13. Build slices, with tests

| Slice | What ships | Tests (named) |
| --- | --- | --- |
| 1. Economy core (no UI) | `data.json`, `odds.ts`, `economy.ts`, `rules.ts`, the `tsu.house` save and migration; the sim reads `data.json`; a headless drive soak **measures cash per active mile** and the sim is rerun with it | `odds.sums.test` (every draw sums to 100); `odds.mc.test` (1M rolls, chi-square under the 0.999 critical value); `crate.sealed.test` (a speed-up never changes contents); `crate.nocash.test` (a crate result has no cash field; type-level and runtime); `bench.queue.test`; `mailbox.neverlost.test`; `drivecycle.pause.test`; `marabox.hold3.test`; `cards.level.test` (copies and cash tables); `style.sum.test`; `parts.convert.test`; `gates.hl.test` (each gate alone blocks); `livedin.week.test`; `migrate.orangewood.test` (refund once, even across a crash between writes); `save.roundtrip.test`; `save.futureVersion.readonly.test`; CI runs `node engagement-sim.mjs --check` |
| 2. The house at level 1 | The flat above Mara's (interior, the street outside, the walk from Diamond Boulevard); Mara's key scene; the studio's 6 decor spots; the card book; the crate bench UI with an odds button on every crate; Mara's Box and Counter | e2e: key at 5 active miles and not from Auto-drive; a crate at 10 active miles; no crate from an ad-continued run; the odds sheet opens from every crate; the opening animation respects reduced motion; text contrast at least 4.5:1; screenshots at phone and desktop sizes |
| 3. Levels 2 to 10, rooms, crews | All house levels and rooms, the Trophy Wall, the friendship ladder, drop-ins, parties | `build.realtime.test` (a build takes its stated minutes); `crew2.hl6.test`; `notify.quiethours.test`; `breakreminder.unchanged.test`; `party.noCurrency.test` |
| 4. Crates from the game | Heat, Boulevard, Weekly and Season Road crates wired to `progress.ts` events | `progress.cashUnchanged.test` (a snapshot of every daily, weekly, streak and marketer payout before and after); `roadpoints.unchanged.test`; `heat.oncePerDay.test`; `rung.rewardsOnce.test` |
| 5. Free gems and the gem shop (test mode) | Free gem sources, the ledger, speed-ups, direct buys, the Extra Shelf, the early crew; gem packs against the StoreKit test configuration; "about $X" everywhere; age bands; caps; storefront switches | `gems.moneyBeside.test` (every rendered gem price has a money string); `gems.freeFirst.test`; `gems.noExpiry.test`; `caps.teen20.test`; `caps.raise72h.test`; `age.under13.noPurchase.test`; `age.teen.noGemCrates.test`; `storefront.allowlist.test` (gem crates hidden outside the US; crate speed-ups hidden in Belgium and Brazil); `web.noGemSales.test`; `catalog.nothingBeforeItExists.test` (every product maps to a feature flag that is on) |
| 6. Gem crates and the wallet (after the Fable review; live only when the owner says so) | Gold Key and Showroom Crates; the server wallet; ASSN V2 refunds; consumption consent | `odds.ackBeforeBuy.test` (no buy without the odds sheet for that odds version); `refund.negativeBalance.test` (nothing taken back, account not locked); `refund.repeatPause.test`; `wallet.grantOnce.test` (a replayed transaction is ignored); `consumption.consentOnly.test` |

## 14. For the Fable review: rerun and attack

**Commands.**

```
node /home/user/house/designs/engagement-sim.mjs --check          # the rules as assertions (exit 1 on failure)
node /home/user/house/designs/engagement-sim.mjs --odds           # the exact odds table in §5.3
node /home/user/house/designs/engagement-sim.mjs --mc=road        # or chrome, heat, boulevard, weekly, legend, goldkey, showroom; --n=200000
node /home/user/house/designs/engagement-sim.mjs --runs=200 --cash=mid    # and low, high: the tables in §7
node /home/user/house/designs/engagement-sim.mjs --gems --cash=mid        # §6.1's free gems by source
node /home/user/house/designs/engagement-sim.mjs --json           # every number, raw
```

A mid run of 200 seeds takes about 1 to 3 minutes. `--check` takes about 10 seconds.

**Questions to press on.**

1. Is the 1.27 times value of a gem crate over direct buy fair, or a nudge toward chance? Would parity hurt the owner's
   aim?
2. Do the 26 lived-in weeks and the daily Mara's Box count as "play by appointment" under any regulator's or rating
   body's reading?
3. Is 2.2 years too long for casual players? Should Style or Mara's Counter be eased for players who play fewer days?
4. Is the spending effect (4 to 7 weeks at mid cash) enough to satisfy "it helps", without becoming pay-to-win?
5. Clock tampering on-device: acceptable for free crates?
6. Is the storefront allow-list (US only) right? Should the UK be on?
7. The age band upgrade: is "asked again before the first gem crate" strong enough under the HoYoverse terms?

## 15. Owner decisions needed

1. Tavo and Lalo as the two new friend names. Approve or rename.
2. Keep the other eight homes on sale, or retire them from sale. Owners keep theirs either way.
3. Spend caps: $20 a month for teens; $100 a month by default for adults, raisable to $250 after 72 hours.
4. The gem crate allow-list at launch (US only proposed) and the UK.
5. The art budget: 80 cards, 8 signature pieces and 2 season cards a season. Fewer ready cards change every per-card
   odd and shorten the timeline (§4.1).
6. When the store goes live (it stays in test mode until then).

## 16. Placeholders (TODO)

- The support email for purchase appeals.
- The wording of guardian consent.
- The spend-cap amounts (§15.3).
- The season card names for season 1.
- The measured cash per active mile (slice 1). Until then, the mid case is an assumption.
- The two new cast names (§15.1).
- The PEGI, Brazil, Korea and China rechecks before any storefront is added.
