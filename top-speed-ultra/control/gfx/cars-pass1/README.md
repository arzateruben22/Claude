# Cars graphics pass 1 (2026-12-01 night PT)

The owner: "keep rednerign every car as well too", and "okay keep rednderign freeway graphics and cars, etc."
(`owner-refs/briefs/graphics-passes-2026-12-01.md`, item 3). Branch `claude/gfx-cars`, cut from `claude/pursuit-one`
at `1dbb18d`. The six cars: Rossini GT (`rossini-gt`), Folata (`rossini-brio`), Tempesta (`rossini-corsa`), Vela E
(`vela-e`), OC Hypercar (`oc-hyper`), Rovente (`rossini-scarlatta`). The Rovente's new front and rear
(`control/rovente-front-rear/`) and the OC Hypercar's look (`PROJECT_OC_HYPERCAR.md`) are kept. Roads, signs, lamps,
sky, terrain and traffic models (another pass), the garage UI, the people and the sports bar are not touched.

**Status: six changes made and pushed (below); the checks on the final build are under Checks.**
Owner input that came in during the pass, taken in this order (the coordinator's relays): the OC Hypercar from the seat
(the wheel's carbon, the bonnet), then the garage stage as one of the judged views ("Keep rendering the cars on the
display menu"; "Keep rendering the cars for both on displays and for in game").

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

### 2. On foot, your Rovente parks as itself, not as a Rossini GT

- **Files.** `src/onfoot/lot57/lot.ts`: `yourCarId(id)`, any garage car (`car-shape.ts` `CAR_IDS`), else the Rossini GT;
  `src/onfoot/engine/lot.ts` exports it; `src/onfoot/main.ts` (Lot 57) and `src/onfoot/venues/sportsbar/main.ts`
  (Vega & Vinnie's) take your car through it in place of their own lists of five, which had no `rossini-scarlatta`. One
  line in each page; nothing else in the bar or the people changes.
- **Why.** Known problem and item 2 of the audit: the game opens a venue with `car: 'rossini-scarlatta'`
  (`Game.ts` `mountVenue`), and both pages fell back to the Rossini GT.
- **Pairs** (`bar-frames.mjs` for the bar; the same camera on Lot 57's page, 7 m in front and behind your stall):
  `onfoot-bar-day`, `onfoot-bar-night`, `onfoot-lot57-front`, `onfoot-lot57-rear`.
- **Cost** (the bar on Low, `?car=rossini-scarlatta`): your car as built (`yourCarTris`) 35,102 triangles in 27 meshes
  (the GT it drew) to 47,269 in 32 (the Rovente); the frame looking at it 116 calls / 226,940 triangles to 117 /
  241,173 by day, 120 / 226,408 to 121 / 241,170 at 21:00, inside the bar's Low limits (150 calls, 250k). For scale,
  the OC Hypercar, which the bar already parked as itself: 48,723 in 36 meshes, the same frame 121 / 242,892. The bar's
  own checks run on its default car (the GT) and are reported under Checks. No driving-game car geometry changes.
- **Checks** (bar page builds of the start and of this change, frozen copies): `tests/sportsbar.mjs --only=cars`
  3 of 3 on both; `tests/sportsbar-s4.mjs --only=budgets --presets=low,hd` 16 of 16 on the start; on this change the
  first run 15 of 16 (`budgets hd overhead 390x844: ... pass 200/713.3k > 222/713.0k`: the crowd's draw, on the GT both
  pages build alike; the start's same row read 712.6k), a second run 16 of 16 (that row 704.5k).

### 3. The OC Hypercar's steering wheel: carbon top and bottom on both looks, silver end caps

The owner, from the seat on Retro and Ultra (`owner-refs/images/hypercar-seat-2026-12-01/`, `DECISIONS.md`): "Steering
wheel too, it should be carbon fiber at the bottom", to match `owner-refs/images/hyper-wheel/wheel-ref-1.webp` (carbon
on the top and the flat bottom and the bottom centre spoke with its blue line, silver end caps where the carbon meets
the grips).

- **Files.** `src/preview/car-tex.ts` `carbonMaps(n, weave, tows, split)`: two optional arguments, the tows a tile (16)
  and how much lighter the weft's tows are than the warp's (0), so a twill can read as carbon's light and dark blocks;
  without them the map is exactly the shared one. `src/preview/car-mats.ts` `carbon()`: the same as `o.tows`,
  `o.split`. `src/preview/cockpit.ts`: the hypercar's rim carbon (its rim's top and bottom and its one `hubCarbon`
  part, the bottom centre spoke) is `M.carbon(q, 0.06, { tint: 0x9aa2ac, env: 0.5, cc: 0.3, weave: 3, tows: 12,
  split: 0.2 })`: 5 mm tows. A polished silver cap (`rimCap`, the hub bezel's chrome) 9 mm long on the carbon's end at
  each of the four joins, 5 % proud, all on the carbon side, clear of the hands (they hold up to 48 and from 132
  degrees; the caps are at 52 to 55 and 125 to 128, 226 to 229 and 311 to 314). `src/preview/wheel-sport.ts`
  `addSportSpokes` (`lower: 'carbon'`, the hypercar's only): a lit blue line (`hubAccent`) down the bottom spoke between
  its brushed V.
- **Why it showed no carbon on Retro.** The Retro style judges a map by its contrast at a 16 x 16 grid of points
  (`render/style.ts` `texStats`) and draws a quiet one as a flat colour; the shared twill has 16 tows a tile, so every
  point lands on a tow at the same place and the weave measures as plain colour (std 0.01 here, the cut is 0.085). With
  the weft lighter the grid sees the light and dark blocks (0.12 estimated); measured in the game, the rim's Retro twin
  now keeps its map (`RETRO_POSTER`, `map: true`; before: no map, flat `#4b4f53`). Nothing in `style.ts` changes.
- **Pairs** (seat, 390 x 844, by day): `hyper-wheel-seat-retro`, `hyper-wheel-seat-ultra`.
- **Cost** (the cockpit part from the seat, `VIEW=seat cost.sh`): phone 70 calls / 117,450 triangles to 71 / 118,422;
  high 70 / 208,089 to 71 / 209,621 (budget 90 / 350,000): the caps' mesh. The suite's wheel check
  (`--only=phone --check=steering wheel`) 3/3 on this build, the hypercar's wheel 24 meshes, 12,834 triangles (its
  budget 14,773). The exterior's geometry hashes are unchanged for all six cars.
- **Tried and dropped:** 12 tows and 6 times the weave's contrast without the split: still measured quiet (Retro drew
  it flat, `#4b4f53` to `#45484c`); the split at 0.09: 0.07 estimated, still under the cut.
- **Not done:** the reference's navy suede grips with blue stitching (the grips stay the black leather of the owner's
  2026-11-23 wheel.png; not asked this time).

### 4. The OC Hypercar's bonnet from the seat: the vents as clean dark wells on both looks

The owner, the same screenshots: "Fix the hood too from this pov on both retro and ultra mode".

- **Found** (in the game, parts hidden one at a time from the seat, `tests/out` scratch): the "ragged, stair-stepped black
  vents" are the bonnet's louvre blades and frames (`louvre`, `louvreFrame`): from the driver's eye they lie edge-on, a
  few pixels each, stripes that step on Ultra and turn to grey streaks and white shards on Retro. The "black blob with a
  wavy outline" on Retro is the bonnet and fender humps in shade: with the sun low behind the car (sunrise here, the
  sun 4 degrees up behind) the whole bonnet takes Retro's shade tone, and the body's own shadow over the cowl adds to
  it; the outline is the humps' silhouette with Retro's ink. The "big flat grey shape at the left" is the cabin's white
  leather door panel (the owner's interior reference's), flat in Retro's style.
- **File.** `src/game/vehicle/PlayerCar.ts` `OUTSIDE_ONLY`: `louvre` and `louvreFrame` join the parts shown only from
  outside (the tinted glass, its frit and the cabin silhouette), so from the seat each vent is its clean dark well (the
  satin `slat`); the hood, chase and garage views keep the blades. Only the hypercar has those parts.
- **Pairs** (seat, 390 x 844, by day, the build before and after this change): `hyper-hood-seat-retro`,
  `hyper-hood-seat-ultra`.
- **Cost** (the game's whole frame from the seat): Retro Low 317 calls / 575,007 triangles to 315 / 573,895; Ultra
  768 / 3,935,868 to 764 / 3,933,644. No geometry changes (the hashes are as they were).
- **Tried:** the body casting no shadow (sun behind at sunrise): the bonnet lightens but stays in Retro's shade tone,
  as it faces away from the sun; dropped (the car's own shadow on the road ahead goes with it). Not changed: the cabin's
  white door panel (the owner's reference) and Retro's shade.
- **Left:** the dash top's far edge against the cowl still steps by a pixel or two on standard Low (no antialiasing
  there); on Ultra it reads clean at this pose.

### 5. Tail lamps that read as lit at night from the chase camera (Rossini GT, Folata, Tempesta, Vela E)

- **Why.** Audit item 4: on Low (no bloom) a tail lamp at night was a red line one or two pixels tall from the chase
  camera, and the car's rear read unlit at 8 m.
- **File.** `src/game/vehicle/PlayerCar.ts`: `tailGlowFor()` builds one mesh over the player's car's tail lamps, a
  quad a side a little larger than that side's lamps (from the `tail` mesh's own vertices, so it fits each car's
  lamps), 12 mm behind the tail, in the brake haze's glow map (`car-tex glowTex`), additive. It shows with the
  headlamps (`setHeadlights`: from dusk), at 0.55 as a tail light and 1.0 on the brakes. It is the player's car only
  (not `buildCar`: the garage, the venues and the geometry hashes are unchanged). The OC Hypercar and the Rovente have
  none (their bars, chevrons and brake hazes are the owner's; over the Rovente's chevrons a haze blurred them into two
  red bars). Marked as a decal (`polygonOffset`): the Retro style hides an additive film and draws a decal glow in four
  hard steps (`render/style.ts` `glow`); without it the haze never showed on Retro Low (the car's box differed in 68
  pixels).
- **Pairs** (night, 390 x 844): `tail-gt-chase-retro-night`, `tail-gt-chase-low-night`, `tail-folata-chase-retro-night`,
  `tail-vela-chase-low-night`, `tail-tempesta-brake-retro-night`. (The "before" build is change 1's, the "after" this
  change alone: the frames differ only by it.)
- **Cost.** One draw call and four triangles at night, none by day (hidden). Measured on the game's frame: standard Low
  GT 289 / 406,005 to 290 / 406,009, every car +1 call and +4 triangles; Retro Low +1 call (+4 to +928 triangles with
  the traffic's streaming).

### 6. The Folata's own wheels gloss white, so the Rossini family reads as three cars on the garage stage

The owner's six iPhone screenshots of the live garage (`owner-refs/images/garage-live-v41-2026-12-01/`, "Keep rendering
the cars on the display menu"): at the stage's size the Rossini GT, the Folata and the Tempesta read as one body in three
colours. Judged at the stage's hero angle (`src/preview/test-reveal.ts`, which now takes `&car=`) scaled to the phone's
size: the Tempesta stands apart (black wheels and red calipers, the black bonnet vent, the big intakes); the GT and the
Folata did not, both with silver wheels (the GT's machined twin-five, the Folata's metallic silver five-spoke) on the
same body.

- **Files.** `src/preview/car-shape.ts` (the Folata, `BRIO`): its own five-spoke `rimColor` 0xb8bbbf (metallic silver)
  to 0xe8eaed with `rimFinish: 'paint'` (a new optional field); `src/preview/car-mats.ts` `rimPaint(..., { paint })`: a
  solid gloss paint (metalness 0.05, a clear coat), so a white stays white; `src/preview/car.ts` passes it. The
  machined lip stays. `src/game/cars.ts`: the Wheels tab's note "five-spoke, gloss white". `src/store/cosmetics.json`
  `factory_wheels` (the store's copy of the factory wheels): the Folata's rim hex; `npm run store:sync` changed nothing
  on the server copy and `npm run store:check` passes (no paid setup repeats the factory style).
- **By trim only** (the brief): no body, name or Rovente change. The GT's wheels (machined, in the store's own table)
  and the Tempesta's are as they were.
- **Pairs:** `family-stage-phone-size` (the three on the stage at the phone's size, before and after),
  `folata-stage-hero` (the stage at full size), `folata-garage-ingame` (the game's garage card on a phone; the turntable
  turns between shots). From the chase camera by day the wheels hardly show (frames in the scratch run, unchanged).
- **Cost.** None: a material. The car part at the chase camera, before and after: phone 32 calls / 95,206 triangles,
  high 32 / 207,898; the geometry hashes unchanged.
- **Left for the owner:** the GT and the Folata still share a silhouette and similar fronts; the next trim steps that
  would read at the stage's size are distinct headlamp signatures (the Tempesta shares the GT's twin lamps) and a
  contrasting lower front on the Folata. Not done unasked: each changes a car's face.

### 7 (repair round). The OC Hypercar's bonnet from the seat on Retro Low with the sun behind the car

The coordinator, on the owner's Retro seat screenshot (`owner-refs/images/hypercar-seat-2026-12-01/01-seat-retro.webp`):
the bonnet a near-black blob with a wavy outline. Taken from the merged tree (`claude/pursuit-one` b0ade27, freeway
pass 3 included); "before" is that tree's build, "after" this change.

- **Reproducing it.** With the day preset's sun (55 degrees up, azimuth 195) the bonnet faces the sun whether it is
  behind or ahead of the car, and reads lit (its paint's median luminance 198 behind, 204 ahead); on the I-405 North the
  day's sun is never more than 0.29 behind the car's heading. The bonnet goes into Retro's shade only with the sun low
  behind the car: the sunrise preset (4 degrees up, in the east, behind a car heading north-west), where its silver
  measured a slate grey, median 157, with the cabin's hard shadows across it. The owner's frame is darker still (about
  108 on his iPhone), which SwiftShader here never reached under any sun tried (medians: sunrise 157, sunset 185, the sun
  8 degrees up ahead 198 and behind 178, 55 up behind 198 and ahead 204; by eye, 15 and 30 up behind and a bridge's
  shadow over the car, all lighter); the fix is a floor, so it holds whatever darkens the paint.
- **Files.** `src/preview/car.ts` `carPaint`: the OC Hypercar's paint (any finish) carries `userData.retroSkyShade = 1`
  (the realistic looks never read it). `src/game/render/style.ts`, two additions and nothing else changed: in
  `LIGHTS_PARS`, `RE_IndirectDiffuse_Toon`, after the existing line 121 (`reflectedLight.indirectDiffuse += ( irradiance
  * uRetroAmbient * rAmb + ...`), new lines 122 to 128: under `#ifdef RETRO_SKY_SHADE`, within 3.5 m of the eye (easing
  out by 5.5 m: the seat's and the hood camera's bonnet, not the chase camera's car) the material's diffuse is raised to
  at least the sky's light (`uRetroSky`) times the value; and in `Stylizer.convert`, after line 453 (`if (mark)
  defines.RETRO_MARK = '';`), new line 455: a material's `userData.retroSkyShade` becomes that define. No other
  material has the define, so every other shader is the one it was.
- **Measured** (the paint's pixels from the seat, those that change when it is hidden, `tests/out` scratch):

  | Retro Low, seat | Before | After |
  |---|---|---|
  | Sun low behind (sunrise): mean RGB, median luminance | 138 144 154, 157 | 155 162 173, 176 |
  | Mid-day sun behind (55 degrees): mean, median | 181 184 188, 198 | 181 184 188, 198 |
  | Mid-day sun ahead (55 degrees): mean, median | 182 185 189, 204 | 182 185 189, 204 |

  The darkest tenth of those pixels (about 70 to 85) is Retro's ink along the edges in all of them. Changed pixels (over
  20 levels) in the band from the windscreen to the wheel: sun low behind 22,231 of 327,600; mid-day sun ahead 293,
  behind 361 (a few edge pixels); Ultra, sun low behind 1; the chase camera on Retro, sun low behind, the hypercar 1 of
  102,000 and the Rossini GT 0.
- **Pairs** (seat unless named): `hyper-hood-retro-sun-behind-low` (the fix), `hyper-hood-retro-sun-behind-midday`,
  `hyper-hood-retro-sun-ahead-midday`, `hyper-hood-ultra-sun-behind-low`, `hyper-chase-retro-sun-behind-low` (all four
  unchanged).
- **Cost.** None in calls or triangles (the frame from the seat at sunrise: 315 calls / 569,029 triangles before and
  after; Ultra 723 / 3,496,339 both); one shader program variant for the hypercar's paint on Retro. No geometry change.
- **Checks** (frozen copies: the merged tree b0ade27 and this change): `tsc` clean on both configs; geometry hashes of
  all six cars unchanged; `regression.mjs --only=boot,render` **42/42** on the start; on this change the first run
  **41/42** (`FAIL  OC Hypercar: seat, beams from the blades, brake bar and haze, turn signals, reversing lamps (M2)
  reversing (lamps on, no signal): {"gear":-1,"vx":4.22036147116693,"on":true,"signal":-1}`: the car's turn signals while
  reversing, which this change doesn't touch), that check alone then 2/2, and a second full run **42/42**.
- **Left.** The dash top's black suede under the windscreen keeps the cabin shell's hard shadows as darker patches, and
  the bonnet's vent wells stay black (both by design); the cabin's white door panel at the left is in shade with the sun
  low behind (the "big flat grey shape", the owner's interior reference's panel), not changed.

## Geometry hashes (`src/preview/test-car-geo.ts`: meshes, triangles, hash of every vertex and index)

| Car | Quality | Start (`1dbb18d`) | After changes 1 to 6 (the final tree) |
| --- | --- | --- | --- |
| Rossini GT | phone / high | 26, 58,494, `1d6f06c4` / 26, 120,976, `8d309311` | same |
| Folata | phone / high | 26, 56,342, `783e18e6` / 26, 115,362, `c7c446f4` | same |
| Tempesta | phone / high | 26, 59,779, `f7238f8c` / 26, 121,639, `82590319` | same |
| Vela E | phone / high | 26, 53,016, `5fe1aa16` / 26, 112,846, `1ffb4b74` | same |
| OC Hypercar | phone / high | 33, 71,075, `ac4eaad0` / 33, 141,874, `ffbc8ac8` | same |
| Rovente | phone / high | 31, 69,125, `d36dffff` / 31, 157,361, `01f5a2f1` | same |

## Tried and dropped

(Per change, above.)

## Checks

Frozen copies of the starting build (`1dbb18d`) and of the final build (this branch, all six changes; one
`data-build="owner-test"` mark in its `artifact.html`):

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean on the starting source and on the final tree.
- `GAME_HTML=<copy>/top-speed-ultra.html node tests/regression.mjs --only=boot,render,scarlatta,cast-pack,store-founders,economy-garage`:
  **74/74** on the starting build, **74/74** on the final build.
- The bar page (`npx vite build --config src/onfoot/vite.sportsbar.config.ts`, final): `tests/sportsbar.mjs --only=cars`
  **3 of 3**; `tests/sportsbar-s4.mjs --only=budgets --presets=low,hd` **16 of 16** (the starting bar page: 3 of 3 and
  16 of 16; change 2's first run 15 of 16, see change 2).
- `tests/regression.mjs --only=phone --check=steering wheel` on change 3's build: 3/3.
- `npm run store:check` passes after change 6.
- The geometry hashes of all six cars at phone and high quality: unchanged on the final tree (table above).
- The Rovente at night on the final build: its chevrons as they were (no haze).

## Left (ranked)

1. **The Rossini GT and the Folata on the stage**: still the same silhouette; the trim steps that would read at the
   stage's size next are distinct headlamp signatures (the Tempesta shares the GT's twin lamps) and a contrasting
   lower front on the Folata. Each changes a car's face: the owner's call.
2. **Retro Low, the Rovente's seat**: its bronze steering wheel reads cream-white (Retro's polished-metal bands are the
   sky's, untinted by the metal: `render/style.ts` `RETRO_CHROME`, shared with the freeway pass; a per-material flag
   there would keep the bronze).
3. **The OC Hypercar's cowl from the seat on standard Low**: the dash top's far edge steps by a pixel or two (no
   antialiasing on that preset); with the sun low behind the car Retro draws the whole bonnet in its shade tone.
4. **The reference wheel's navy suede grips** (the grips are the black leather of the owner's 2026-11-23 wheel.png).
5. **On foot**: the bar's and Lot 57's talk names the OC Hypercar and the Rovente "car" (`lot57/talk.ts` `CAR_NAMES`,
   the people's code).
6. **Standard Low** draws at 0.75 of the screen with no antialiasing (every car's edge steps): the preset, not the cars.
7. Not audited this pass: the hood camera for each car, the seat at night, Ultra for the four non-red cars.
