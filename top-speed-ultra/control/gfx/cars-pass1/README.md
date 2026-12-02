# Cars graphics pass 1 (2026-12-01 night PT)

The owner: "keep rednerign every car as well too", and "okay keep rednderign freeway graphics and cars, etc."
(`owner-refs/briefs/graphics-passes-2026-12-01.md`, item 3). Branch `claude/gfx-cars`, cut from `claude/pursuit-one`
at `1dbb18d`. The six cars: Rossini GT (`rossini-gt`), Folata (`rossini-brio`), Tempesta (`rossini-corsa`), Vela E
(`vela-e`), OC Hypercar (`oc-hyper`), Rovente (`rossini-scarlatta`). The Rovente's new front and rear
(`control/rovente-front-rear/`) and the OC Hypercar's look (`PROJECT_OC_HYPERCAR.md`) are kept. Roads, signs, lamps,
sky, terrain and traffic models (another pass), the garage UI, the people and the sports bar are not touched.

**Status: in progress.** This file is kept current as the pass goes (the container can restart).

## How the frames are made

`frames.mjs` (this folder): the game build on a phone (390 x 844, DPR 2, headless Chromium with SwiftShader), Low
graphics in either look (`retro`: Retro Low, a new player's default; `standard`: the standard Low look), owner mode and
the pack's TEST switch so every car drives, Light traffic, clear weather. Each car is placed at the same spot on the
I-405 North (45 % along it, open sky), 40 m/s in lane 2, the traffic reseeded (405) and the world run 5 s ahead, then
held (no pause screen) and shot from the chase camera or the seat; the garage frames are the car's card in the
Vehicles carousel on its stage.

    node control/gfx/cars-pass1/frames.mjs <dist/top-speed-ultra.html> <outDir> [--looks=retro,standard]
         [--times=day,night] [--cars=id,id] [--views=chase,seat,garage] [--tag=x] [--at=0.45]

Other tools here: `paint-stats.py` (how red a red car reads: over its red pixels in a box, the median hue, the mean
saturation and the share gone pale, saturation under 0.5 with value over 0.45), `cost.sh` (the car part's own draw calls
and triangles from `src/preview/test-car.ts` at the chase camera, phone and high quality), `pair.py` and `sheet.py`
(the JPEG pairs and sheets), `bar-frames.mjs` (your car in its stall at Vega & Vinnie's from a bar page build). The
geometry hashes are `src/preview/test-car-geo.ts` run on the starting source (`git archive 1dbb18d`) and on this branch.

## The audit (ranked)

All frames from the starting build (`1dbb18d`): the six cars, the chase camera by day and at night on Retro Low and the
standard Low look, the seat by day on both, the garage stage; then Ultra by day for the two red cars.

1. **Paint: reds read pink by day on the realistic looks.** The Rovente's candy crimson from the chase camera: the
   haunches and deck pale pink (standard Low: hue -9.3 degrees, 14.6 % of its red pixels pale; Ultra: 31.4 %); from the
   seat its fenders read pink-white. The Rossini GT's red reads salmon on the deck (41.4 % pale on standard Low, 41.1 % on
   Ultra). Retro Low is clean (under 1 %). Found by switching parts of the paint off live on the player's car: with the
   sky reflection off (env 0) the paint is deep red; with the colour black, the reflections alone read light blue-silver
   over the whole deck and haunches, about half from the colour coat (whose Fresnel goes white at the grazing angles the
   chase camera sees) and half from the clear coat.
2. **On foot your Rovente parks as a Rossini GT** (Lot 57 and Vega & Vinnie's each keep a list of five cars).
3. **Paint at night (standard Low):** the Rovente's deck reads teal-grey and its tail salmon; the GT's deck black.
4. **Lights at night on Low:** the tail lamps are 1 to 2 px lines with no glow from the chase camera (the GT, the
   Tempesta and the Vela E most; the Rovente's chevrons small), so a car's rear reads unlit at 8 m.
5. **Retro Low, the seat:** the Rovente's bronze steering wheel reads cream-white (the cockpit's metal in the toon style).
6. **Standard Low** draws at 0.75 of the screen with no antialiasing, so every car's edge is a staircase (the preset,
   not the cars; left).
7. **The OC Hypercar on standard Low by day** reads glary white on its top surfaces (its look follows the owner's
   references: left as it is).

Nothing else read wrong at phone distance: the wheels, the panel shading and the silhouettes of the six hold up from the
chase camera in both looks; the seat views show each car's own bonnet and wings.

## Changes

### 1. Reds keep their colour by day on the realistic looks (a candy coat for red paints)

- **Files.** `src/preview/car-mats.ts` `paint()`: a new option `candy` (0 to 1). The colour coat's reflections (the sky
  and the sun on it, summed) are tinted by that much toward the paint's own hue (its linear colour over its largest
  channel: a red's (1, 0.01, 0.03)), and the clear coat over it is laid on at up to half strength; a shut line's gap
  and a gloss-black mask keep their own reflection. It is patched at the physical shader's transmission chunk, which the
  toon shader lacks, so the Retro style still carries the paint over to its cel-shaded twin (`render/style.ts`
  `hookFits`) and **Retro Low is unchanged** (the car's box differs in at most 133 of 102,000 pixels between the
  starting and the new build, the traffic and sky behind it). A paint without the option compiles exactly the shader it
  did. `src/preview/car.ts` `candyFor()` / `CANDY_RED` (1): reds and crimsons, factory or chosen (sRGB saturation over
  0.5, hue within 25 degrees of red, lightness 0.12 to 0.6) take the candy coat in `carPaint`; every other colour none.
  `src/preview/car-shape.ts`: `paintFinish.candy`; the Rovente's own finish is a full candy coat and its sky reflection
  goes from 1.3 to 0.8 (1.3 laid the pale sky over the whole deck).
- **Why.** Known problem and item 1 of the audit. Traffic paints (`M.paint` without the option) are untouched.
- **Measured** (the paint's red pixels in the car's box, `paint-stats.py`): standard Low by day, the Rovente 14.6 % pale
  to 6.0 % (mean saturation 0.707 to 0.792), the GT 41.4 % to 9.3 % (0.586 to 0.754); Ultra by day, the Rovente 31.4 %
  to 5.3 % (0.599 to 0.806), the GT 41.1 % to 10.6 % (0.542 to 0.717). At night on standard Low the Rovente's deck reads
  crimson, not teal-grey.
- **Pairs** (`before-` / `after-`): `paint-rovente-chase-low-day`, `paint-gt-chase-low-day`,
  `paint-rovente-chase-ultra-day`, `paint-gt-chase-ultra-day`, `paint-rovente-chase-low-night`,
  `paint-rovente-seat-low-day`, `paint-rovente-garage` (the turntable turns between the two shots), and
  `paint-rovente-chase-retro-day` (unchanged).
- **Cost.** None: a material change. Every car's geometry hash is unchanged (table below). The car part at the chase
  camera (`cost.sh`), before and after: Rossini GT phone 32 calls / 96,894 triangles, high 32 / 213,282; Rovente phone
  33 / 117,267, high 33 / 284,235 (budget 60 / 300,000).
- **Tried and dropped:** the sky reflection lower alone (env 1.0, 0.9, 0.5, 0.35): the haunches stay pink down to 0.5
  and the tail goes maroon at 0.35; the clear coat at half alone; a lower dielectric specular (`specularIntensity` 0.3);
  more metal (0.75): each moved the numbers a little and left the haunches pink. The candy tint alone (0.5 to 1.0)
  left the clear coat's sheen pink; with the clear coat halved as well it reads red.

## Geometry hashes (`src/preview/test-car-geo.ts`: meshes, triangles, hash of every vertex and index)

| Car | Quality | Start (`1dbb18d`) | After change 1 |
| --- | --- | --- | --- |
| Rossini GT | phone / high | 26, 58,494, `1d6f06c4` / 26, 120,976, `8d309311` | same |
| Folata | phone / high | 26, 56,342, `783e18e6` / 26, 115,362, `c7c446f4` | same |
| Tempesta | phone / high | 26, 59,779, `f7238f8c` / 26, 121,639, `82590319` | same |
| Vela E | phone / high | 26, 53,016, `5fe1aa16` / 26, 112,846, `1ffb4b74` | same |
| OC Hypercar | phone / high | 33, 71,075, `ac4eaad0` / 33, 141,874, `ffbc8ac8` | same |
| Rovente | phone / high | 31, 69,125, `d36dffff` / 31, 157,361, `01f5a2f1` | same |

## Tried and dropped

(Per change, above.)

## Left
