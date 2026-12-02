# Cars graphics pass 2: the cars on display (2026-12-02 PT)

Brief: `owner-refs/briefs/cars-display-2026-12-02.md`. The owner (2026-12-02 morning, `owner-refs/DECISIONS.md` "The cars
after the night's passes"): "I just need carbon fiber at the bottom of the steering wheel like the flat part, not the
connecting part" (`owner-refs/images/hypercar-wheel-2026-12-02/wheel-preview-v10.webp`), "yes change it" (different
headlights for the GT and the Folata), the Folata's wheels "whichever one you think looks best", and "keep rdneidng the
cars on display to make them look better". Branch `claude/gfx-cars-2`, cut from `claude/pursuit-one` at `c8529833` (v42).

**Status: in progress.** Notes kept current as each change is verified (the container can restart).

## Tools

- `pair.py`, `sheet.py` (copies of cars pass 1's, writing here): the JPEG pairs and labelled sheets.
- Cars pass 1's `frames.mjs` (seat, chase, garage frames from a game build) and `cost.sh` (the car part's own draw calls
  and triangles, `src/preview/test-car.ts`, phone and high quality), run as they are.
- `src/preview/test-car-geo.ts` now also takes `&part=cockpit` (the interior the game builds from the seat, its steering
  wheel included), so a cockpit change can be shown to leave the other cars' interiors exactly as they were.
- The garage on a phone: a copy of the session's `stage/shoot.mjs` (393 x 852, DPR 3, `?device=phone`, owner mode, the
  governor held at 0.5), with `--wide` for the wide garage (1440 x 900).

## Checks on the starting build (`c8529833`, frozen copy)

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean.
- `GAME_HTML=<copy>/top-speed-ultra.html node tests/regression.mjs --only=boot,render,scarlatta,store-founders,progression`:
  **77/77**.
- `--only=phone '--check=garage|Founder Edition card|steering wheel'`: **5/5** (the Founder Edition card at 390 x 844: stage
  318 x 179 px, a stage frame 36 calls, 74,687 triangles; the OC Hypercar's wheel 24 meshes, 12,834 triangles).

## Changes

### 1. The OC Hypercar's wheel: carbon on the rim's flat bottom only, the bottom spoke back as it was

The owner, with `owner-refs/images/hypercar-wheel-2026-12-02/wheel-preview-v10.webp`: "I just need carbon fiber at the
bottom of the steering wheel like the flat part, not the connecting part".

- **Files.** `src/preview/cockpit.ts`: cars pass 1 had given the hypercar's `hubCarbon` (the material of its one hub part,
  the bottom spoke joining the rim to the hub) the rim's carbon twill, and the rim took it from there. Now the rim's carbon
  is its own material (`rimCarbonMat`, the same numbers as pass 1's: 12 tows, the weft lighter, the steel tint), used for
  the rim's top and flat bottom only, and `hubCarbon` is the hub's gloss black again for every car (`M.carbon(q, 0.026,
  { env: 0.8, cc: 1 })`, as before pass 1). `src/preview/wheel-sport.ts` `addSportSpokes` (`lower: 'carbon'`, the
  hypercar's only): the lit blue line pass 1 added down the spoke is gone; the brushed V (the white road lines) stays.
  The rim's top, its silver end caps and the grips are unchanged.
- **Why.** Item 1 of the brief.
- **Pairs** (the seat, 390 x 844 at DPR 2, by day, cars pass 1's `frames.mjs` on the starting build and on this change
  alone): `hyper-wheel-seat-retro` (Retro Low), `hyper-wheel-seat-ultra` (Ultra). The spoke now reads as it did before
  cars pass 1 (cars pass 1's own `before-hyper-wheel-seat-*.jpg`): flat grey with the white V on Retro, dark gloss on
  Ultra; the flat bottom keeps its twill on both. The frames differ only in the wheel's bottom and, on Retro, a few
  hundred pixels of traffic far up the road (pixels over 20 levels apart: Retro 15,363, Ultra 6,874 of 1,316,640).
- **Cost.** The cockpit from the seat (`VIEW=seat cost.sh`, the car part): phone 71 calls / 118,422 triangles to
  71 / 118,122; high 71 / 209,621 to 71 / 209,321 (budget 90 / 350,000). The game's frame from the seat: Retro Low
  315 calls / 573,895 triangles to 315 / 573,595; Ultra 741 / 3,799,083 to 741 / 3,798,483.
- **Geometry.** Every car's exterior hash unchanged (table below); the cockpits (`test-car-geo.ts &part=cockpit`)
  unchanged for the five other cars; the hypercar's 57 meshes, phone 54,849 to 54,549 triangles, high 73,986 to 73,686
  (the blue line's 300).

### 2. The Folata's and the Tempesta's own headlamps (the three Rossini-family faces)

The owner: "yes change it" (different headlights for the GT and the Folata). At the garage stage's size the GT and the
Folata read as one car in two colours, and the Tempesta had the GT's twin lamps: all three had a lamp patch laid on the
fender top just behind the nose, which the stage's hero camera (1.1 m up, 9 m off, front left) sees almost edge-on, so
whatever was drawn in it (twin projectors, a round one) was a sliver at phone size.

- **The new faces (our own designs).** Both move the light down onto the nose's front corners, which face the hero camera
  and the front:
  - **Folata, 'gust'.** On each front corner, under the fender's lip, a gloss-black capsule turned up toward the outside;
    at its inner end a round lit lens, and from it a lit streak running out and up round the corner, thinning as it goes
    (a gust carrying the light away). One dot and one tapering streak a side.
  - **Tempesta, 'bolt'.** Over each corner intake a slim, angular, leaning gloss-black housing holding one lit stroke that
    starts thin at the inner end, runs out, cuts back and down, and runs out again, thickening to the corner: a
    lightning strike (the storm).
  - **Rossini GT**: unchanged (its twin projectors under the L light guide on the fender tops). Names, ids and the round
    "R" badge unchanged.
- **Files.** `src/preview/car-body.ts`: the `headBlocks` lamps (the Rovente's dark housing on the skin seen from the
  front, with lit blocks) take three optional fields, `tilt` (the housing turned, its outer end up), `dots` (round lit
  lenses) and `strokes` (lit ribbons along a polyline, tapering, mitred at the bends), all laid 3 mm over the housing on
  the front skin in the lamp material; PlayerCar's beams start from the first block, dot or stroke. `lampTex` has two
  new head maps, `gust` (a cool ice-white light guide) and `bolt` (plain white): a core band along each dot's or stroke's
  middle, dimmer to its edges. `src/preview/car-shape.ts`: `HeadStyle` (the union, now with 'gust' and 'bolt'); the
  Folata (`BRIO`) and the Tempesta (`CORSA`) take their `headBlocks` and styles; the OC Hypercar and the unbuilt Scarlatta
  Crimson (both spread from `CORSA`) set `headBlocks: undefined` so they build exactly as before. A car with `headBlocks`
  builds no fender-top patch (as the Rovente), so the Folata's and the Tempesta's fender tops are plain paint now.
- **Night.** The new lamps are the car's `lamp` material, which PlayerCar raises at night as before: measured in the
  game (a script after the suite's Rovente check, `scratchpad lampcheck.mjs`), the level 2.4 by day and 5.4 at night,
  beams on, colour `#fff4e6`, for all three; the right beam now starts 3.0 cm from the Folata's lamp vertices (25.6 cm
  before: the fixed lamp point) and 3.5 cm from the Tempesta's (5.7 cm); the GT's as before (11.1 cm, the fixed point).
- **Pairs.** `family-stage-phone` (the three on the real garage on a phone: 393 x 852 at DPR 3, Retro Low, the governor
  at 0.5; the stage crop, the GT, the Folata, the Tempesta), `folata-stage-phone`, `tempesta-stage-phone` (each at full
  size), `family-front` and `family-front-night` (straight from the front, `test-car.ts view=front`, by day and at night
  with the headlamps on), `folata-close`, `tempesta-close` (a close front three-quarter). On the stage the GT's frame is
  unchanged to the pixel (0 pixels over 20 levels apart); the Folata's differs in 2,393 and the Tempesta's in 2,845 of
  525,798 (their lamps).
- **Cost** (the car part at the chase camera, `cost.sh`; budget 60 calls / 300,000 triangles): Folata phone 32 calls /
  95,206 triangles to 32 / 95,534, high 32 / 207,898 to 32 / 209,330; Tempesta phone 31 / 102,681 to 31 / 102,837, high
  31 / 221,057 to 31 / 222,209; Rossini GT unchanged (32 / 96,894, 32 / 213,282). No new draw call: the housings join the
  car's gloss-black trim and the lit parts its lamp mesh.
- **Geometry.** The Folata's and the Tempesta's exterior hashes change (table below); every other car's exterior and
  every cockpit are as after change 1.
- **Not done.** No regression check of their own yet (the suite's Rovente check measures its blocks' beam; the same
  numbers for these two are in this note).

## Geometry hashes (src/preview/test-car-geo.ts: meshes, triangles, a hash of every vertex and index)

The exterior (buildCar) and, with &part=cockpit, the interior the game builds from the seat. Start: c8529833.

| Car | Part | Start, phone | Start, high | After change 1 | After change 2 |
| --- | --- | --- | --- | --- | --- |
| Rossini GT | outside | 26, 58,494, `1d6f06c4` | 26, 120,976, `8d309311` | same | same |
| Folata | outside | 26, 56,342, `783e18e6` | 26, 115,362, `c7c446f4` | same | 26, 56,670, `80b10306` / 26, 116,794, `e41e1a64` |
| Tempesta | outside | 26, 59,779, `f7238f8c` | 26, 121,639, `82590319` | same | 26, 59,935, `c0f543af` / 26, 122,791, `db08feb3` |
| Vela E | outside | 26, 53,016, `5fe1aa16` | 26, 112,846, `1ffb4b74` | same | same |
| OC Hypercar | outside | 33, 71,075, `ac4eaad0` | 33, 141,874, `ffbc8ac8` | same | same |
| Rovente | outside | 31, 69,125, `d36dffff` | 31, 157,361, `01f5a2f1` | same | same |
| Rossini GT | cockpit | 47, 30,510, `db454ee8` | 47, 45,529, `6bb200dd` | same | same |
| Folata | cockpit | 48, 31,886, `421bd6cd` | 48, 45,856, `2568353f` | same | same |
| Tempesta | cockpit | 49, 31,542, `8325c3a2` | 49, 46,320, `7bc45340` | same | same |
| Vela E | cockpit | 39, 26,522, `fbe73fa0` | 39, 40,089, `5688c72d` | same | same |
| OC Hypercar | cockpit | 57, 54,849, `32cdd489` | 57, 73,986, `7393d63c` | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` |
| Rovente | cockpit | 48, 52,293, `f96284ea` | 48, 83,394, `97c397ff` | same | same |
