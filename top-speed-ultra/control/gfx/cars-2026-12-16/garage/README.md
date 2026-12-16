# Cars 2026-12-16, the fix stage: the free cars (Rossini GT, Folata, Tempesta, Vela E)

The owner (2026-12-15 ~11:35 PM PT): "keep making the graphics better for the cars on both retro and ultra
specifically the paid models but also the other ones as well too." This folder is the fix stage for `rossini-gt`,
`rossini-brio` (Folata), `rossini-corsa` (Tempesta) and `vela-e`, worked from the audit beside it
(`../audit/garage/README.md`, 13 findings ranked worst first), top down, one finding at a time.

- **Branch:** `claude/cars-garage-2026-12-16`, cut from `a4f195300`. Not pushed.
- **START build:** `/home/user/cars-start/top-speed-ultra.html` (commit `a4f195300`).
- **Final build (frozen):** `/home/user/cars-garage-final/top-speed-ultra.html`, built from the last item commit
  (`d3c87572f`).
- **Looks only.** Nothing here changes how a car drives (no `Physics.ts`, no machine specs), the store, the paints as
  sold, names, the world, people, venues or UI. The paid cars (OC Hypercar, Rovente) are untouched: every change is
  gated to the four free cars.
- **Seven findings landed (items 1 to 7), one commit each.** Items 8 to 13 were not attempted (below).

## How the frames were made

- **In-game frames:** `scripts/shoot.mjs`, a copy of `control/gfx/cars-night-2026-12-07/scripts/shoot.mjs` with
  `--hood`, which also measures, from the seat, the bonnet's share of the frame (the suite's `hoodInPage` mask render: the
  car's own body ahead of the cowl, z < -1.15 m, under 1 m). Run as
  `--looks=retro,ultra --views=seat,hood,chase --steer=straight --car=rossini-gt,rossini-brio,rossini-corsa,vela-e`,
  `--time=day --hood`, and at night `--views=hood,chase`.
  - Phone 390 x 844 at DPR 2; Free Drive on the I-405 North 45 % along, 40 m/s in lane 2, traffic reseed 405, the world
    run 5 s and held. Retro = Low with the Retro style; Ultra = Ultra, adaptive off.
  - START day frames shot with the same script on the START build (2026-12-16 ~12:00 AM PT); START night frames are the
    audit's (same settings, `../audit/garage/*-night.jpg`), marked "START (audit frame)" in the pairs.
  - "after" day and Ultra night frames: build b8, shot 12:53 to 1:06 AM PT. b8 is the final source but for one
    night-only factor added after it (item 2, a quarter of the Retro sky steps at night); by day and on Ultra the two
    builds draw the car identically: the final build's Retro day hood frames of the GT and the Vela E differ from b8's
    in 0 and 4 pixels of the bonnet box (the world behind differs between runs). Retro night "after" frames of the Vela E
    are the final build's (1:13 AM PT). The chase camera's car is outside the sky steps' 5.5 m: the Vela E's car box
    in the Retro night chase is pixel-identical between b8 and the final build.
- **Garage stage:** `../audit/garage/scripts/stage.mjs` at 1440 x 900 (`--wide`) on the final build, against the
  audit's START frames from the same script.
- **Geometry per car:** `../audit/garage/scripts/geo.mjs` (the car's own exterior and cabin as the game builds them,
  Retro Low = the `phone` quality, Ultra = `high`): `geo-start.json` and `geo-after.json`.
- **Frame stats:** `frames-start-day.json`, `frames-start-seat-hood.json` (START bonnet shares), `frames-after-day.json`,
  `frames-after-night.json`, `frames-final-retro-night.json`. No page errors in any run.

## Results, ranked (the audit's order)

Cost per look is the game's own stats for the frame (draw calls, triangles, `renderer.info`), START to after, same
camera. The car's own geometry (geo.mjs) is the better read of what a change costs; the frame numbers include the world.

### 1. From the seat the bonnet stands over the dash (all four, both looks) - kept, `445c41679`

- **What:** each free car takes the hypercar's hood block (`hyperHood`) in its own character: the front fenders
  lifted over the wheels outboard of the shut lines (GT 2 cm, Folata 1.2, Tempesta 2.5, Vela none) and a bulge off the
  cowl between them (GT 4.7 cm at z -1.3, Folata 5.5 at -1.25, Tempesta 5 at -1.35, Vela 4.4 at -1.32), tapering to the
  old bonnet by z -1.75. And the windscreen's bottom frit row (a tenth of the glass on Low, about 9 cm up the rake),
  which drew a black bar across the screen's base and hid the bonnet's rear, now ends 2.5 cm up the glass, as the
  hypercar's slim frit does.
- **Files:** `src/preview/car-shape.ts` (each car's `hyperHood`), `src/preview/car-body.ts` (`HH` for every car but
  the Rovente; the hypercar's fine deck stations kept to the hypercar), `src/preview/cockpit.ts` (`wsT`).
- **Why:** audit item 1: from the seat the free cars showed a flat dash and two slivers of paint.
- **Measured (bonnet share of the seat frame, %, straight, day; rows of the bonnet in CSS px):**

  | Car | Retro START | Retro after | Ultra START | Ultra after |
  |---|---|---|---|---|
  | Rossini GT | 0.54 (29 rows) | 0.89 (38) | 0.73 (31) | 0.92 (37) |
  | Folata | 0.41 (21) | 0.65 (27) | 0.65 (24) | 0.76 (27) |
  | Tempesta | 0.50 (27) | 0.66 (35) | 0.76 (31) | 0.94 (37) |
  | Vela E | 0.97 (31) | 1.36 (35) | 1.21 (35) | 1.24 (35) |

- **Tried and dropped:** a taller dome further forward (7 cm at z -1.6, back to the old line by z -1.98). From the seat
  it showed more bonnet (Retro GT 0.98 %), but from the hood camera on Ultra its steep front mirrored the road and the
  sound wall as a dark, ragged oval on the paint (`pair-1-hood-ultra-firsttry.jpg`). The kept bulge was chosen so that,
  on the centre line and by the shape's own formula, the hood camera's reflected ray never points more than 1 degree
  below the horizon where START's pointed above it (z -1.5 to -2.3); the Ultra hood frames show no oval (the same pair,
  right).
- **Pairs:** `pair-1-3-seat-retro.jpg`, `pair-1-3-seat-ultra.jpg`, `pair-1-hood-ultra-firsttry.jpg`,
  `pair-1-6-7-stage-wide.jpg` (from outside the bulge is low and short).
- **Cost:** seat frame, Retro: GT 305 / 501,017 to 305 / 501,017; Folata 358 / 523,999 unchanged; Tempesta 357 /
  531,862 to 357 / 531,880 (item 5's tail); Vela 351 / 510,659 unchanged. Ultra: GT 524 / 2,178,722 unchanged;
  Tempesta 858 / 2,330,266 to 2,330,284; Vela 846 / 2,293,820 unchanged. The car's own geometry: the same stations,
  so no triangles (geo: GT 32,530 / 58,756 and Folata 33,266 / 59,054 on Retro / Ultra, START and after).

### 2. Retro Low: the bonnet mirrors the sky in two toon steps (GT, Folata, Vela; the Tempesta's vent) - kept, `4700d9f72`

- **What:** near the eye (within 3.5 m, easing out by 5.5 m, so the chase camera's car is as it was) the free cars'
  clear coat reflects the sky in two hard steps by where the reflected ray points: a band of the paint's own colour a
  step lighter, and higher up a faint sky sheen; the bonnet's curvature sets where they fall. At night a quarter of it
  (at full strength the night sky's blue turned the GT's red purple and lit the Vela E's white lilac).
- **Files:** `src/game/render/style.ts` (`RETRO_PAINT_SKY` in the RIM chunk), `src/preview/car.ts`
  (`userData.retroPaintSky = 0.42` on every car but the hypercar and the Rovente, which keep their own).
- **Why:** audit item 2: on Retro the bonnet from the hood camera was one flat block of colour.
- **Measured (hood box x 60-720, y 1250-1480; luminance p10-p90 and levels of 8):** GT 82-88, 1 level to 96-124, 3;
  Folata 90-95, 4 to 91-132, 8; Tempesta (its vent fills the box) 49-202, 3 to 49-212, 2; Vela 223-227, 2 to 234-238,
  1 (on the white the steps don't show). The GT's colours: START (214, 53, 58) flat; after (230, 65, 66) with a lower
  band (222, 101, 107), hue 357 degrees, a lighter red, not pink. At night (hood box): GT (54, 7, 14) to (56, 7, 16),
  Folata (5, 22, 80) to (5, 23, 83).
- **Tried and dropped:** v1 (the sky's own colour at 0.16, steps at 0.04 and 0.24) washed the bonnets pale pink with a
  dark blob; this one tints by the paint's own colour.
- **Pairs:** `pair-2-hood-retro.jpg`.
- **Cost:** shader only, Retro only: hood frame GT 321 / 509,344, Folata 316 / 505,884, Tempesta 319 / 517,381 to
  517,399 (item 5), Vela 320 / 499,078; START and after alike.

### 3. The cabins carry their theme colour where the seat looks (GT, Folata, Vela) - kept, `e6fae7217`

- **What:** by materials only (recoloured copies of the same leather): the GT's dash top in cognac Nappa, the Folata's
  Nappa (dash, fascia, binnacle cowl, door cards) in navy, the Vela E's door cards and trim in cream with the dash top
  kept dark against windscreen glare.
- **File:** `src/preview/cockpit.ts`.
- **Why:** audit item 3: from the seat all four were one charcoal cabin.
- **Tried and dropped:** the Tempesta's fascia in carbon: on Retro its clear coat's hard glints drew white streaks
  along the cowl and the dash's left end. The Tempesta keeps its black Alcantara. A first cut also made the theme's
  door material two-sided; on the Tempesta that is the exterior's shared carbon, and its roof scoop drew its inside
  through the mouth as a pale blue box on Ultra (caught in build b6). Only the new leathers are two-sided now.
- **Pairs:** `pair-1-3-seat-retro.jpg`, `pair-1-3-seat-ultra.jpg` (on Ultra the GT's dash top sits in shade and reads
  near-black, as before).
- **Cost:** no draw calls, no triangles (cabin geometry: GT 47 meshes / 30,016 and 45,035 triangles on Retro / Ultra,
  START and after; Folata 48 / 31,416 and 46,058; Vela 39 / 26,028 and 39,595).

### 4. The Vela E's tail: a bold lit bar on gloss black, with matrix cells - kept, `a6f282a92`

- **What:** a 9 cm gloss-black band carries a 30 mm bar lit across its whole height (the old 22 mm bar mapped the
  lamp texture's whole height, whose lit core is a quarter of it), still wrapping round the corners; under each end five
  small matrix cells (the nose's sail language). Its night haze is held 2 cm inside the lamps' box (it stood 7 to 17 px
  past the body's outline). The wordmark moves down to clear the band.
- **Files:** `src/preview/car-body.ts`, `src/game/vehicle/PlayerCar.ts` (`tailGlowFor` padX).
- **Why:** audit item 4: a plain white panel with a 2-pixel red line from the chase camera.
- **Pairs:** `pair-4-vela-tail.jpg` (Retro and Ultra, day and night).
- **Cost:** car geometry +20 triangles on both looks (Retro 30,336 to 30,356; Ultra 57,078 to 57,098), meshes 20 to 20.
  Chase frame: Retro 387 / 537,191 to 387 / 537,211; Ultra 919 / 2,403,760 to 919 / 2,403,800.

### 5. The Tempesta's tail: its own carbon panel, bolt lamps and exhausts - kept, `9f105deac`

- **What:** a carbon panel across the tail in place of the GT's gloss band, and in it each side the headlamps' bolt as
  the tail lamp: a lit stroke out from the inner end, cutting back down and out to the corner, thickening as it goes.
  The exhaust pair sits closer together and higher in the mesh (centre exit). No wing (the owner's choice kept).
- **File:** `src/preview/car-body.ts`.
- **Why:** audit item 5: the Tempesta's tail was the GT's.
- **Pairs:** `pair-5-tempesta-tail.jpg`.
- **Cost:** car geometry +14 triangles (Retro 35,747 to 35,761; Ultra 63,563 to 63,577), meshes 19 to 19. Chase frame:
  Retro 395 / 559,552 to 395 / 559,584; Ultra 935 / 2,443,494 to 935 / 2,443,540.

### 6. The Tempesta's Track Yellow keeps its colour on Ultra - kept, `dcbce9d16`

- **What:** its factory paint takes the candy coat the reds take (the colour coat's reflections tinted toward its own
  hue). The hex as sold (`0xf5c518`) and the store's paints on this car are unchanged.
- **File:** `src/preview/car-shape.ts` (`CORSA.paintFinish.candy`).
- **Why:** audit item 6: on Ultra by day the yellow read cream or khaki.
- **Measured (median saturation of the yellow pixels at the same value):** Ultra chase 0.41 to 0.55 (value 0.68 to
  0.69); Ultra hood 0.37 to 0.55 (0.76). Garage stage door: HSV (45, 0.77, 0.41) to (42, 0.86, 0.41).
- **Pairs:** `pair-6-tempesta-yellow.jpg`, `pair-1-6-7-stage-wide.jpg`.
- **Cost:** material only: no draw calls, no triangles.

### 7. The Vela E's Glacier White draws as a solid gloss white - kept, `d3c87572f`

- **What:** the factory white is no longer the shared factory metallic (0.62 metal, which took the sky's blue into the
  base and on Retro drew a metal a shade darker): no metal or flake, a crisp clear coat. On Retro at night the near-eye
  shade lift and floor light on it are scaled to 0.45 (`RETRO_FLOOR_K`, night only). The hex as sold (`#f3f1ec`) and the
  store's finishes are unchanged.
- **Files:** `src/preview/car.ts` (`VELA_WHITE`, `retroFloor`), `src/game/render/style.ts` (`RETRO_FLOOR_K`).
- **Why:** audit item 7: it read cold silver or lilac.
- **Measured (hood box mean RGB):** Ultra day (194, 204, 210) to (236, 239, 239); Retro day (223, 224, 221) to
  (234, 235, 233); Retro night (108, 120, 147) to (97, 108, 135) (the first try, the floor light alone at 0.55 with the
  sky steps at full strength, came out brighter, (120, 134, 163)); Ultra night (33, 32, 38) to (59, 61, 76). Stage door (104, 106, 107) value 0.42 to
  (124, 126, 129) value 0.51; its hue stays cool there (the stage's own light).
- **Pairs:** `pair-7-vela-white.jpg`, `pair-1-6-7-stage-wide.jpg`.
- **Cost:** material and shader only: no draw calls, no triangles.

### Budgets

- **Retro Low draw calls:** no new draw calls. Day: every frame equal, START and after. Night: the GT's, Folata's and
  Tempesta's hood and chase frames equal; the Vela E's hood frame reads 332 to 280 because it was the first frame of
  those runs (less of the world streamed in), its chase frame 400 to 400. Every new part sits under an existing kit
  material (car meshes per geo: GT 20, Folata 21, Tempesta 19, Vela 20, START and after).
- **Triangles per car:** GT +0, Folata +0, Tempesta +14, Vela E +20, on both looks.
- **Frame-count noise on Ultra:** the GT's Ultra hood and chase frames read 653 to 557 and 929 to 812 draw calls (and
  the Folata's Ultra seat 861 to 857): the world streamed differently in those runs; the GT's own geometry is identical
  START and after (geo: 20 meshes, 58,756 triangles). The Ultra night runs shot the cars in another order than the
  audit's, so their frame counts differ by the world (`frames-after-night.json`).
- **iPhone memory ceiling (350 MB, phone group):** see the tests below.

## Tests

Run 2026-12-16 1:23 to 2:00 AM PT from `top-speed-ultra/`, START build then final build, one at a time.

- `npx tsc --noEmit -p tsconfig.game.json`: exit 0 on the final tree, and exit 0 on each of the seven item commits
  (checked one by one in a throwaway worktree).
- `GAME_HTML=<build> node tests/regression.mjs --only=render`:
  - START: `33/34 passed. Failed: blocky arms: the watch band and bangle stand clear of the sleeve or skin under them
    (the Closer, Chadaline): [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]` (673 s).
  - Final: `33/34 passed. Failed:` the same check, the same output (705 s). Every other check passes on both, by the
    same name (the Retro seat ray probe: 0 coplanar layers in every car's cabin on both).
  - That check alone, `--only=render '--check=watch band'`: START `1/2 passed. Failed:` (the same output); final
    `1/2 passed. Failed:` (the same output). It is not timing: a mesh it looks for is missing on START as well (the
    people's watch, not a car).
- `GAME_HTML=<build> node tests/regression.mjs --only=phone '--check=garage|steering wheel|forearms'`: START
  `6/6 passed`; final `6/6 passed`.
- The iPhone memory ceiling, `--only=phone '--check=GPU memory budget'`: START `2/2 passed` (Retro Low 102.2 MB; switch
  peaks 273.4 and 273.8 MB; budget 350 MB); final `2/2 passed` (Retro Low 102.2 MB; switch peaks 273.4 and 273.8 MB;
  budget 350 MB).

## What is left

- **Not attempted (audit items 8 to 13):** 8, the three Rossinis' rear glass is a flat dark slab (an engine under it);
  9, the Tempesta's bonnet vent from the hood camera; 10, the wheels (the Tempesta's read as a hole, the Vela E's as a
  plain disc); 11, the Tempesta on the stage (tan roof scoop, smudged flank, speckled grille); 12, the Vela E's
  headliner from the seat (an olive band on Retro); 13, Ultra at night the bonnet from the hood camera is black (the
  Vela E's and the Tempesta's are lighter now: (59, 61, 76) and (27, 18, 6) from (33, 32, 38) and (10, 7, 2); the GT's
  is as it was, (11, 2, 2) to (11, 2, 1); the Folata's was not re-shot at night on Ultra).
- **Item 6's stage part:** the audit also asked for a fill on the stage that lifts the yellow's value; not done (the
  stage's value is 0.41 before and after).
- **Still weak:** on Ultra the GT's cognac dash top sits in shade and barely reads; the Vela E's white at night on Retro
  is darker but still a cool lilac-blue; the bonnet gain from the seat on Ultra is modest for the Folata and the Vela E
  (+0.11 and +0.03 points); the item 1 bulge is a geometry change seen from outside (low and short, but the owner should
  see the stage pair before it ships).
