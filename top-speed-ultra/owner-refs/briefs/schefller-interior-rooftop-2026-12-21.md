# Brief: The Schefller, inside and the rooftop deck (owner, 2026-12-21 ~2:05 PM PT)

This adds to `schefller-exterior-2026-12-21.md` (the outside, the R sign version 2 and the ballpark backdrop), which
still stands. The design run of the same afternoon writes the build plan under "Build plan" at the end of this file.

## The owner's words

"Go full overdrive with the the Scheffler apartment and make their be hallways to navigate within the inside as well
too and it has 5 floors and one rooftop deck that'll have a big pool and jacuzzi area as well too. Provided are the
reference images for the rooftop and this will be an unlock able play area as well too through chest rolls as well too
and you'll find something interesting or unique that'll separate this from the other places. Maybe implement a pet
system here as well too ?? (Just a suggestion)."

Earlier the same day: "it will be a future place to stay at as well too with enough in game cash", and, asked whether
it replaces the house or sits beside it: "A second place".

## The three rooftop reference images (`owner-refs/images/schefller-rooftop-2026-12-21/`)

All three are stylised, bright and clean, with our own content only.

1. `rooftop-day-pool-deck-ballpark-and-r-sign.png` (day, looking out from the deck):
   - A large L-shaped lap pool in the foreground: turquoise water with a light caustic pattern, dark-blue lane ticks,
     wide steps with striped tile edges and stainless handrails.
   - A smaller shallow pool (a sun shelf) behind it with two white in-water loungers; a third small pool with steps
     and two handrails at the right.
   - Beige stone pavers with darker coping. Charcoal sun loungers with bright bolster pillows (red, blue, yellow,
     lime, orange, cyan); big daybeds with cream cushions and coloured throw pillows; dark wicker poufs; black square
     umbrellas; planters; a black pergola with seating and pink bougainvillea at the back left; palms; a white wall
     with a bright geometric mural (an orange palm, blue, yellow and orange shapes).
   - A glass-panel railing with a planted strip along the left edge.
   - The view: the ballpark straight behind (cream and green steel, light towers, red pennant flags), office
     buildings to the left, a very large parking lot to the right with light poles, the giant red italic R sign on
     its plinth at the far right, mountains on the horizon, blue sky with clouds.
2. `rooftop-sunset-lap-pool-screen-and-gym.png` (sunset, looking along the lap pool):
   - Pink, purple and orange sky. The lap pool glows from underwater lights.
   - A big outdoor screen at the far end between palms (the image shows a basketball game: ours must show our own
     content, never a real league, team or broadcast), a black slatted cabana with white curtains beside it, lounge
     seating in front.
   - At the right, the building: a glass-walled, lit fitness room (treadmills, weights, exercise balls) with a
     geometric mural panel, a glass balustrade and a strip of turf.
   - City lights and hills in the distance; a lamp post; the same loungers, daybeds and umbrellas.
3. `rooftop-sunset-jacuzzi-cabana-screen-and-gym.png` (sunset, from the jacuzzi corner):
   - A rectangular jacuzzi in the foreground: bubbling jets, underwater lights, striped tile steps, two stainless
     handrails, a row of dark wicker poufs along one side.
   - Behind it: daybeds, the slatted cabana with white curtains and warm lights, the big screen framed by palms, the
     lap pool and the glass-walled gym at the right, one lounger with a yellow bolster and a dark ring-shaped seat.

## What the owner asked for, as a list

- Five floors, with hallways you can walk.
- One rooftop deck with a big pool and a jacuzzi area, matched to the images.
- An unlockable play area; case rolls are one way to unlock it.
- Something interesting or unique that separates this place from the others (the session proposes it).
- A pet system here, maybe (a suggestion; the session evaluates and recommends).

## Rules that apply (from `CLAUDE.md`)

- **One drive, no loading screens.** Reaching the building, its lobby, every floor and the roof is one continuous
  drive and walk: no loading screen, fade, blackout or pause. A lift ride in which the player keeps control inside the
  cab is not a loading screen; a black screen is.
- **Gems and cases.** A case item has exact odds, guarantee counters, the real-money cost and the most it can take
  shown before every purchase and open, and every case item is also obtainable directly (the Tempesta is the single
  stated exception). So the unlock needs a fixed route beside the case roll. Paid cases are 13+ (parent or guardian
  yes under 18), US only, off in Belgium. Prizes are never gems or anything cashable. Nothing is offered before it
  exists in the game. Never sell power or credits.
- **Our own brands**, no real team, league, broadcast, brand or logo anywhere (the screen, the gym, the mural).
- **Honest claims.** No live occupancy, no multiplayer claim.
- **Phone budgets.** The walking pages have memory and frame-time limits (`tests/phone-budget.mjs`,
  `tests/anaheim-park.mjs`); a five-floor building must stream or reuse floors to stay inside them.
- The house ("a second place" means The Schefller sits beside it): `owner-refs/briefs/house-2026-12-16.md`,
  `src/game/homes.ts`; ChatGPT's unmerged PR #57 moves the house to "Orangewood Studio".

---

**The owner's answer (2026-12-21 ~4:21 PM PT): "Yes to all."** The recommended answers to the three open questions stand
(a separate building across Orangewood; wade and sit now, swim later; the building's cat now, your own pet later), and
so do the Rooftop Key, its odds and its prices, including 300 gems for it. The plan can be built as written.

*The plan below is the design run's judged result (three proposals: the building, the rooftop, the reason to come back;
finished 2026-12-21 ~4:05 PM PT). It is a plan: nothing in it is built, and the decisions under "Open questions" and
"Owner approves" are the owner's.*

## Build plan

Checked against `claude/pursuit-one`. Absent today: Schefller code, stairs, lifts, levels, pets, a swim clip, home interiors. Positions: Lot 57 local metres (x east, z south). Paths are relative to `/home/user/Claude/top-speed-ultra`.

### 1. The place
The Schefller is our own five-storey apartment block across Orangewood from Diamond Boulevard: a glass lobby, four floors of colour-coded hallways and a roof deck with a lap pool, jacuzzi, gym and big screen. Everything below the roof is free; the roof opens with a Rooftop Key (case drop or fixed price) or by living there. Nowhere else has height or water you can enter, and at night fireworks rise over the ballpark.

### 2. Site and arrival
- **Site.** The real 17.3 m block at x −56..14, z −270..−91, across Orangewood from the venue wall (z −48): one `bld` row in `src/data/anaheim/slice.json` (walking page, `src/onfoot/lot57/data.ts`), one `src/data/anaheim/footprints.json` row (drive scene). Both swap it for ours. From the lawn its corner sits 26° left of north, the east wing running off right, as in the owner's far-corner screenshot.
- **Arrival.** Park at Diamond Boulevard, cross on the mapped crosswalk (x −56..−49), walk 35 m east to sliding doors under the sign.
- **Relation.** The same walking page (`src/onfoot/main.ts`; its grid already reaches z −104): one renderer, no second mount (a load). Diamond Boulevard keeps its name, hours, admission and hand-off.

### 3. Floor by floor
Floors at y 0.15, 4.8, 8.0, 11.2, 14.4; deck 17.6. Walkable: the south-east 48×48 m; the rest is shell.
- **Lobby** (x −34..−6, z −104..−92), the glass front under the sign box: concierge, mail wall, sofas. Lift and stair A stand in the facade's grey stair bay (x −6..2).
- **Floors 2–5:** one plan in the four balcony colours (red, yellow, blue, teal), a 1.2 m numeral facing the lift, sixteen numbered doors, shut. Unit 516, the teal corner, becomes yours.

```
z-139 +--------------------+B+------------+
      | doors 01-04        | | 05-08      |  long hall 2x35 m
z-100 +--------------------+ +------------+
      | south hall 2x40 m                V|
z-98  +----------------+-------+----------+
      | doors 09-15    | L,SA  | 516      |
z-91  +----------------+-------+----------+
      x-26            -6  -3 -1 2        14
```
L lift; SA stair A; B stair B (2 to roof); V window bench.

```
z-139 +------------+------------+--------+------------+
      |            |PERGOLA 12x6|MURAL, B|            |
z-133 |    LAWN    +------------+--------+     TURF,  |
z-125 +-------+     +-----+  SUN-SHELF 7x5   LOUNGERS |
      | GYM   |     |POOL |                           |
      | 8x21  |     |25x6 | DAYBEDS JACUZZI           |
z-104 +-------+     |     |         3.5x6             |
      | stair |     +-----+                           |
z-98  +-------+ [SCREEN 8x4.5] CABANA [L,SA]          |
z-91  +-----------------------------------------------+
      x-34   -26   -20   -14     -6       2          14
```
The pool runs north–south, the lot beyond the east rail, as the day image's perspective requires: 1.2 m deep, 7.5 m wide over its northern 7 m (the image's L), striped steps down its whole west side. A planted strip and glass balustrade front the gym; its roof (+4.8 m) is the Overlook, up the stair behind its mural panel.

### 4. Between floors
- **Lift.** Walk in; six buttons (L, 2–5, R). Doors 0.8 s; 3.2 m a second, so lobby to roof in 5.5 s. You keep control; `Player.y` rises; floor colours pass the door's glass slit.
- **Stairs.** Forward climbs, back descends, letting go stops; look stays free. From each half-landing window Diamond Boulevard drops away.
- **What loads.** Nothing is fetched: `src/onfoot/schefller/` is a dynamic import (as `prepareVenue`, `src/game/onfoot.ts`), inlined by the single-file build. It starts 2 s after the page's first frame, never during the hand-off, in 4 ms slices: lobby, lift, stairs, one hallway; the deck for key holders or once you reach floor 5. Floors 2–5 are one mesh, re-placed (height, colour, numbers) while the lift doors are shut or you are on a half landing.
- **Engine work** (Fable-class design, Opus build): a `level` on the player, a grid per level, lift and stair links, per-cell heights in `WalkGrid` (today 0 or 0.15), one shared A* scratch (today 8 MB a grid).

### 5. The deck
- **Day image** (raised, 37° east of north: the Overlook's view): L-shaped lap pool, lane ticks, handrails; sun shelf, two white in-water loungers; charcoal loungers, colour bolsters; black square umbrellas; pergola, bougainvillea; mural block; planted glass rail.
- **Sunset images:** screen between palms; black slatted cabana, white curtains, its slats repeated on the lift head; lit gym glass; jacuzzi jets, striped steps, handrails, four wicker poufs; cream daybeds; underwater lights.
- **Looks** (hour from `venueClock`, `src/game/venues.ts`): day, caustics and hard shadows; sunset, pool lights, lamps and screen on; night, the water is the key light.
- **View.** Ballpark 470 m off, 31° east of north; the lot below the east rail, the R sign beyond; Diamond Boulevard and your parked car to the south.
- **Screen.** `src/onfoot/engine/sim/broadcast.ts`: Marigold League, Canyon Gridiron, SIMULATED on every frame; the image's basketball broadcast is not copied.

### 6. Things to do
Free: sit in the lobby, talk (`src/onfoot/lot57/talk.ts`), ride, climb, find the cat. Roof: wade the lap pool from its steps (the pool floor is a lower grid height: no new animation); sit in the jacuzzi; lie on loungers, daybeds and the shelf (the reclined `lawn` seat, `src/onfoot/lot57/venue.ts`); watch a simulated match from the water; order at the pergola bar (`src/onfoot/lot57/items.ts`, free). The gym is look-in only.

### 7. The hook
**Pick: ballpark nights.** After dark a 40-second firework show rises over the ballpark every 8 minutes of your visit and lights the water: one instanced call, 400 sprites on Low, no league or schedule claim. Only the roof sees it from the water; it shows from Diamond Boulevard too, so the roof advertises itself. **Runner-up:** your garage on the big screen: car stills must first reach the walking page.

### 8. Pets
**A small one now; owned pets later.** Phase 2 adds the building's cat: seven rigid parts, no skeleton, five poses, 900 triangles, one draw call, two days' work. Each visit it is at one of 14 spots from lobby to roof; you can pet it, which gives the hallways a purpose. A pet that follows you needs a four-legged rig (`src/onfoot/people/body.ts` `BONES` is human only): Fable-class, queued. Never a case prize.

### 9. The unlock
**Recommended: Rooftop Key, a Rare case item** (`POOL.rare`, `src/ultra/rules.ts`).
- **Odds, normal open.** Common 60%, Rare 30%, Epic 9%, Ultra 1%: unchanged. Rare's two items go 15% → 10% each; the key takes 10% (15%, then 30%, as you own them). Tempesta stays 3%. Forced opens: Rare 0%. **Update 2026-12-22:** four new outfits joined the pools, so with the key Rare holds four items at 7.5% each, the Tempesta is 2.25% and the key takes 23 cases at most.
- **Guarantee.** No counter of its own; the three existing counters stand. The rules already cap it: an open with no new item pays 10 Style Credits or more, nine other items exist and the key redeems for 100, so, with those credits saved, case 19 at the latest (bought: 2,700 gems, about $27), shown with the odds before every purchase and open. Modelled: drawn by case 6 in 50%, by 16 in 94%.
- **Fixed routes.** 12,000 cash (6.5 hours flat out); 100 Style Credits (any age); or the apartment (28,000 cash, level 4, one garage slot): residents ride up. That meets "buyable directly" as written. With the owner's yes, also 300 gems (`direct.rare`, $2.99, 13+); until then the item carries `gems: 0`.
- **Free.** Everything below the roof and all the game has today; both stairs end at a glass door onto the deck.
- **Cannot buy cases.** Under 13 or outside the US: earned cases, Style Credits, cash. Belgium (no opens): cash.
- Never sold back, traded or gifted; the roof pays nothing. The key enters `POOL` only with the deck; until then the lift has no R.
- **Alternative: Ultra.** Its two items 0.5% → 0.33%, the key 0.33%, 1,500 gems direct; 37% hold it by case 24. It reads as bait.
- **Owner approves:** (1) gems buying a place key (the rule lists cosmetics, projects, themes and cases); (2) the new Rare odds and that disclosure; (3) the prices.

### 10. Budgets
Limits (calls/triangles): Low 150/250k, HD 350/700k, asserted for this page by `tests/onfoot.mjs`. Busiest views logged: Low 118/245,487, High 195/669,951; there the shell may add 3/4k on Low, 10/25k on HD. Targets, whole frame:

|State|Low|HD|
|---|---|---|
|street with shell|121/249k|205/695k|
|lobby|110/170k|240/450k|
|lift, stairs, floor|80/110k|180/300k|
|roof|140/235k|320/640k|

Held by a state table and `budget()` hook (as `ALLOC`, `src/onfoot/venues/sportsbar/def.ts`); one visibility switch a state (as `src/onfoot/venues/sportsbar/visibility.ts`); the yard's `detailRanges` cut while you are in or on the building; people through `src/onfoot/lot57/crowdview.ts`; one hallway mesh. GPU memory: at most 12 MB more on Low (`tests/gpu-mem.mjs`), under the 350 MB ceiling of `tests/anaheim-budget.mjs`.

### 11. Reuse and new
**Reuse:** `src/onfoot/main.ts`; in `src/onfoot/lot57/`: `data` (its `SITE` drop), `walkgrid`, `player`, `venue` (seats, palms), `crowdview`, `talk`, `items`, `hall-art`; `src/onfoot/engine/lot-warmup.ts`, `src/onfoot/engine/sim/broadcast.ts`; `src/game/homes.ts`, `src/ultra/rules.ts`; in `src/game/anaheim/`: `Footprints.ts`, `Blocks.ts` `stadium()`, `BallparkLots.ts`.
**New:** `src/onfoot/schefller/` (`plan`, `shell`, `lobby`, `floor`, `levels`, `states`, `roof`, `water`, `screen`, `fireworks`, `cat`); `src/game/anaheim/` `Schefller.ts`, `RSign.ts`, `Ballpark.ts`, sharing `plan`; `tests/schefller.mjs`, `tests/schefller-budget.mjs`, `tests/rooftop-key.mjs`.

### 12. Phases
Proof frames at 390×844 and 1280×720, Retro and Ultra.
1. **Outside** (the exterior brief): shell in both scenes, R sign v2, ballpark; doors shut. Added: the shell budget; the grey stair bay where stair A will stand; a sign position that works from lawn and roof (start near (200, −250)). Tests: `tests/anaheim-park.mjs`, `tests/transitions.mjs`, regression `boot,venues`, `tests/anaheim-budget.mjs`, `tests/onfoot.mjs`; the brief's frames.
2. **Inside, free:** lobby, lift, stairs, floors 2–5, the cat. `tests/schefller.mjs` journeys (street to lobby, lift to 3, stairs to 4, back to the car and away) under the frame rules of `tests/anaheim-park.mjs` (no blackout, fade, held frame or overlay; gaps ≤250 ms); state budgets; frames: lobby, each floor colour.
3. **Roof and key:** deck, water, seats, screen, Overlook, key (a Fable-class rules change), disclosure. `tests/rooftop-key.mjs` (odds, case 19, Tempesta unchanged); lobby to roof by lift within 9 s; roof budgets and memory; frames beside the owner's PNGs: day from the Overlook at (−26.5, −100), eye 6.5 m above the deck, bearing 37°; sunsets from (−17, −128) looking south and (−1, −117) looking south-west; night.
4. **Apartment:** tenth `HOMES` entry, unit 516, residents' roof access; journey: buy it and walk in; frames: the unit.
5. **Roof nights:** fireworks; megatowers (`src/data/anaheim/towers.json`, drive scene only today) as one far batch; night budget; night frames from the Overlook and the lawn.

### 13. Open questions
1. The Schefller replaces the real block across Orangewood; the exterior brief's "new outside of the Diamond Boulevard building" means this separate building. **Recommend yes.**
2. Wade and sit in the water now, swimming later? **Recommend yes.**
3. The building's cat now, your own pet later? **Recommend yes.**

### 14. Scores
5 is best (for phone risk and effort, least).

|Proposal|Code truth|Images|Phone risk|Effort|Appeal|
|---|---|---|---|---|---|
|1 building|3|3|3|3|4|
|2 roof|4|3|3|2|4|
|3 unlock|4|2|2|3|4|

- **From 1:** one page; one hallway mesh re-placed behind shut doors; states; levels; floor colours; the corner unit. Dropped: its site (the fenced lot of `src/onfoot/lot57/data.ts` lines 225–235 is west of Dupont) and its Epic key (it cuts the Tempesta from 3% to 2.25%).
- **From 2:** the element list, one water material, the looks, a shared ballpark and sign, `Broadcast`, wade and soak. Dropped: the east–west pool and eye-height day camera (the day image contradicts both); cannonball and lap race (no swim clip).
- **From 3:** the Rare key and prices, the apartment, free floors, the Overlook, fireworks. Dropped: a second walking page (a load) and an 11th weekly goal (it changes the Tempesta's "six of ten").
