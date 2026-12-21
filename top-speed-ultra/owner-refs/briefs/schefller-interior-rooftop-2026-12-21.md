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
