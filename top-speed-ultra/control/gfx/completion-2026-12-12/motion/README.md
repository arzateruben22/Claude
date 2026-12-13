# Motion and service routes · December 12, 2026 Pacific

The side view shows why lowering the hips alone would not solve the booth problem. In the starting build, Jas’s legs pass through the cushion and her shoes appear inside the bench. She now turns at the open end, lowers onto the front of the cushion and slides across the seat. Her shoes land on a 13 cm tread under the table. Standing reverses that path.

| Time after Sit | Starting build | Booth pass |
| --- | --- | --- |
| 1.10 s, entering | ![Original approach](before-66.png) | ![Approach at the open end](after-66.png) |
| 2.40 s, inside place | ![Legs inside the bench](before-144.png) | ![Shoes on the tread](after-144.png) |

These are the motion studio’s three fixed cameras at 60 Hz, with the same body, light and furniture dimensions. The studio uses boxes for the venue furniture. The camera faces the aisle side of the bench, then the front and a three-quarter view. The player’s camera glide is checked separately in the Node test.

## What the measurements cover

- All seven block figures, both places and 30 and 60 Hz give 28 sit and stand cycles. Worst sole error was 0.00 mm to two decimals, cushion compression 4.29 mm and table penetration 0.00 mm. The baseline shoe gaps measured 1.8 to 7.3 cm. The booth test checks a held outer seat, a filler, a walk in progress and the player and guest passage locks.
- In the two standing spots at the bar, a relaxed elbow and a small lean keep waiting guests clear of the oak top and the cabinet. Worst intrusion across the seven bodies over 2.4 seconds after blending fell from 42.26 mm to 0.00 mm. Talking, carrying an item or playing an interaction clip takes precedence.
- The two staff approach points failed on the original grid sweep and after the initial seat adjustment. They were up to 1.67 m and 2.46 m from reachable cells. Moving the booth run 20 cm toward the patio door allowed all 99 points and the handoff to be reached within 0.57 m at every one of 25 grid offsets. The bartenders’ lane and gate stayed inaccessible to guests.
- The player now uses the intervening 60 Hz simulation sample on paired updates. The full skeleton is still posed once per draw. A regular backward walk stays oriented to the view, and a sidestep opens the shoulders slightly. The route and speed checks passed all 21 body and direction combinations.

| Motion | Ankle gap p95 between 30 and 60 Hz, before → after | Peak vertical hip speed, before → after |
| --- | --- | --- |
| Two right angles | 41.20 → 0.36 cm | 1.94 → 1.83 m/s |
| Reverse | 34.20 → 0.33 cm | 2.57 → 1.59 m/s |
| Sidestep | 40.57 → 0.11 cm | 1.67 → 1.28 m/s |

The rates measure the distance between ankle positions at matched times. They do not measure how far a planted shoe slides on a sidestep. The booth change applies to the sports bar’s upholstered booths. Separate picnic benches, stools and lawn chairs retain their own seated poses. The grid sweep establishes geometric access, while a live crowded service run remains a separate check.

## Repeat the checks from the game folder

Use a separate studio output for each revision. The screenshots use the frozen baseline at `3ed4b80` and the first seating pass at `c9c726b`. Pass `before` or `after` to choose the matching fixture. The Chromium scripts run headless with SwiftShader. The zone script needs Python with Shapely.

```sh
q=control/gfx/completion-2026-12-12/motion
STUDIO_OUT="$PWD/tests/out/studio" npx vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
node "$q/booth-shots.mjs" tests/out/studio after
node tests/onfoot-motion.mjs tests/out/studio
node tests/onfoot-booths.mjs
node tests/onfoot-directions.mjs
node tests/onfoot-walkers.mjs
node tests/sportsbar-sim.mjs
python3 tools/anaheim/sportsbar_zones.py
npm run build
npx vite build --config src/onfoot/vite.sportsbar.config.ts
npx vite build --config src/onfoot/vite.config.ts
node tests/sportsbar.mjs --only=seats
```

## Build and test record

- `npm run build`, both standalone venue builds, the studio build and `npx tsc --noEmit` completed. Relative to the baseline, the final single files grew by 4,565 bytes for the game, 4,432 bytes for the bar and 2,793 bytes for Lot 57. Device memory and frame time need separate measurements.
- `tests/onfoot-booths.mjs` passed the layout, access and first-person checks, 28 seated cycles and the seven-body bar clearance test. `tests/onfoot-directions.mjs` passed 21/21. `tests/onfoot-walkers.mjs` passed 10/10 and `tests/sportsbar-sim.mjs` passed 32/32.
- The headless sports bar seats group passed 3/3 at both `3ed4b80` and `9fc96ce`. The tap route reached all 89 seats, and the longest path measured 21.88 m on each.
- The headless studio motion test passed 42/42 dance cases with 0.00 cm worst supporting-foot travel and 14/14 turn cases on both builds. Peak vertical hip speed fell from 1.94 m/s on the baseline to 1.83 m/s at `8d4aaae`.

### Complete crowd rerun · December 13 Pacific

`node tests/onfoot.mjs --only=crowd` passed 17 of 17 in a dedicated process after the earlier attempt finished seven checks and reported ten closed-browser errors. All ten affected checks completed on the rerun. High measured at most 23 crowd calls in 22 views and 24 calls on the 12 views after Ultra. Measured and counted calls agreed. The 150-frame High crowd CPU sample had a median of 0.8 ms, p90 of 1.4 ms and worst of 15.2 ms on the shared host. Local evidence is in `tests/out/crew/motion/top-speed-ultra/tests/out/second/crowd-final.log`.

On the combined venue build, `node tests/sportsbar.mjs --only=seats,walks,data` passed 29 of 29. The initial invocation stopped after two passes because Python could not import Shapely. The rerun used the local Shapely package. It reached all 89 seats, walked 1,000 random routes and recorded zero crossings of 21 wall, window and fence lines over 32,411 steps in nine simulated hours. See `tests/out/completion/combined-seats-recheck.log`.
