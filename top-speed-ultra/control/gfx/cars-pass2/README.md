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

## Geometry hashes (src/preview/test-car-geo.ts: meshes, triangles, a hash of every vertex and index)

The exterior (buildCar) and, with &part=cockpit, the interior the game builds from the seat. Start: c8529833.

| Car | Part | Start, phone | Start, high | After change 1 |
| --- | --- | --- | --- | --- |
| Rossini GT | outside | 26, 58,494, `1d6f06c4` | 26, 120,976, `8d309311` | same |
| Folata | outside | 26, 56,342, `783e18e6` | 26, 115,362, `c7c446f4` | same |
| Tempesta | outside | 26, 59,779, `f7238f8c` | 26, 121,639, `82590319` | same |
| Vela E | outside | 26, 53,016, `5fe1aa16` | 26, 112,846, `1ffb4b74` | same |
| OC Hypercar | outside | 33, 71,075, `ac4eaad0` | 33, 141,874, `ffbc8ac8` | same |
| Rovente | outside | 31, 69,125, `d36dffff` | 31, 157,361, `01f5a2f1` | same |
| Rossini GT | cockpit | 47, 30,510, `db454ee8` | 47, 45,529, `6bb200dd` | same |
| Folata | cockpit | 48, 31,886, `421bd6cd` | 48, 45,856, `2568353f` | same |
| Tempesta | cockpit | 49, 31,542, `8325c3a2` | 49, 46,320, `7bc45340` | same |
| Vela E | cockpit | 39, 26,522, `fbe73fa0` | 39, 40,089, `5688c72d` | same |
| OC Hypercar | cockpit | 57, 54,849, `32cdd489` | 57, 73,986, `7393d63c` | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` |
| Rovente | cockpit | 48, 52,293, `f96284ea` | 48, 83,394, `97c397ff` | same |
