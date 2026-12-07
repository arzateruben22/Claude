# The cars and cabins at night, after freeway pass 4 (2026-12-07 PT)

Status: done (about 11 AM PT). Results worst first below; what is left at the end.

Brief: `owner-refs/briefs/cars-night-recheck-2026-12-07.md` (item 4 of `cars-graphics-pass-2026-12-07.md`); method:
`owner-refs/briefs/graphics-passes-2026-12-01.md`; the recheck list: `control/gfx/cars-pass-2026-12-07/README.md`
section 4. Branch `claude/cars-night`, cut from `claude/pursuit-one` at `0e915fcc` (preview version 25 plus briefs).
Cars and cabins only: `src/preview/cabin-light.ts` (new), `src/preview/cockpit.ts` (one call at the end of
`buildCockpit`), `src/game/vehicle/PlayerCar.ts` (`setCabinLight`, `restoreCabinLight`, the Rovente's exterior set-up
and its lamps' update), and a `render` check in `tests/regression.mjs`. Not touched: `paintFinish.hood` (and
`paintFinish.cowl`), Retro's headlight pool and the beams' reach, the freeway, the environment map, the menu, the
garage stage's layout, the people, the seat camera, the Folata's lower spoke. No car drives differently; the store's
cars and paints are as sold; the outside hood is as the garage shows it.

## How the frames were taken

- **Builds**, each frozen (a copy of `dist/`) in scratch and every frame and test run from the copy:
  - **b0**, the start: `claude/pursuit-one` at `0e915fcc`.
  - **b1**, a first cut (the cabin light at 3, without the cut over the source; the Rovente's tail spill as final).
    Used only for the Retro Low portrait pairs: Retro's shaders are the same on b1 and b2 (the cabin light compiles
    out of Retro's toon shader on both).
  - **b2**, the final: the code at `eedd555a`.
- **Camera**: `scripts/shoot.mjs`, a copy of the car pass's audit (the seat helper `control/gfx/sunday-hyper/frames.mjs`
  taking the six cars, the time of day and the viewport): Free Drive on the I-405 North, 45 % along, 90 mph in lane 2,
  traffic reseeded 405, the world run 5 s ahead and held; phone 390 x 844 and 844 x 390 at DPR 2; Retro Low (a new
  player's default) and Ultra. Seat (wheel straight) and chase camera. Calls and triangles are the game's own `stats`
  (`renderer.info`) for that frame; they are in every caption.
- **Probes**: `scripts/probe.mjs` (the car pass's) holds one seat or chase frame and changes one value live, to tune.
- **Measures**: `scripts/measure.py` (each frame against the same camera on the other build); the sheets:
  `scripts/sheets.py`. Raw frames are not committed.

## 1. The cabins at night on Ultra (worst first)

**What the start showed** (sheet `1-cabins-night-ultra-portrait-before-after.jpg`, left of each pair). Retro Low's
cabins read at night (its own floor light, `style.ts` `uRetroFloor`). On Ultra, after freeway pass 4 took the
environment map's tan ground away at night, the GT, Folata, Tempesta and Vela E cabins were black below the
binnacle: the wheel's lower rim 0-3 (sRGB, mean of a box on it), the headliner 5-8, the left A-pillar 2-7; in the cabin
box (the windscreen's foot to the controls) 68-72 % of pixels under 6. The OC Hypercar's and the Rovente's read better
(their ambient lines; the Rovente's leather glow), 48-54 % black. The gauges and screens were lit; the arms read (the
white sleeves).

**What changed** (`src/preview/cabin-light.ts`, commits `7c29ad50`, `6be6a308`, `eedd555a`): the cabin's own faint
light, the displays' spill. On the cabin's materials only (every lit, opaque material in the cockpit's group except the
outside's: the paint, the lamps, the glass; the cabin's carbon included), a soft point light in the shader: warm white
(1, 0.9, 0.78) x 3, from a point ahead of the driver at the gauges' height (the eye + 0.15, -0.2, -0.65 m in the
cockpit's frame), falling off as 1 / (1 + d^2 / 0.9^2) and gone by 2.2 m (the bonnet and the car outside untouched), a
wrapped facing term (a face turned away keeps a quarter), three quarters of it kept off what is 0.45 m above the
source (the displays' hoods: the first cut lit the Vela E's pale headliner 7 -> 54), added to the ambient light before
the baked AO. Its strength is 0 except from the seat after dusk (`PlayerCar.setCabinLight`: 1 - smoothstep(0.1, 0.45,
daylight)); the outside view (`setOutsideView(true)`) sets it back to 0, so the garage, the menu and every outside
camera draw as before. Ultra and the standard looks only: the Retro style's toon twins carry the hook but compile
without it (`#ifdef STANDARD`; the hook passes the style's `hookFits`, so Retro's twins are made as before).

No new light in the scene, no new pass, no new draw call: each patched material gets one more program variant (its
shader key gains `CabinFill`), compiled when the cockpit is built.

Tuned live on the GT, the Vela E and the hypercar (scratch probes: strength 1.6, 3.2, 4, 6, 8 and 12, reach 0.6 and
0.9, the source where it is and 25 cm higher): at 8 the GT's rim went to 36 and the cabin read as by a dim day; at 12
as by day; at 1.6 with a 0.6 m reach hardly at all. 3 at 0.9 m is the faintest that made the rim and the dash's shapes
read on every Rossini.

**Measured, b0 -> b2, Ultra, 390 x 844, night** (sRGB box means; "black": share of the cabin box under 6):

| Car | cabin mean | black | rim, lower | headliner | left A-pillar |
| --- | --- | --- | --- | --- | --- |
| Rossini GT | 12.5 -> 15.6 | 69 % -> 48 % | 3 -> 15 | 6 -> 9 | 5 -> 12 |
| Folata | 12.6 -> 15.6 | 72 % -> 48 % | n/a (the box misses its rim) | 5 -> 12 | 2 -> 26 |
| Tempesta | 12.8 -> 16.0 | 68 % -> 47 % | 3 -> 15 | 5 -> 5 | 7 -> 10 |
| Vela E | 13.4 -> 15.5 | 71 % -> 56 % | n/a (a yoke) | 8 -> 29 | 7 -> 47 |
| OC Hypercar | 21.0 -> 23.7 | 54 % -> 42 % | 4 -> 9 | 14 -> 14 | 9 -> 14 |
| Rovente | 17.3 -> 19.7 | 48 % -> 35 % | 17 -> 17 | 13 -> 13 | 11 -> 12 |

(Freeway pass 4's own before, with the tan ground: the GT's headliner 21, its rim 9.) In the frames: every wheel's rim
reads as a ring again, the dash's top and edges, the hub, the binnacle and the pillars read; the area under the wheel
(the column, the knees' shadow) stays dark, as it is in a car at night. The arms are as they were (their materials are
not the cabin's). Landscape (844 x 390, `1-cabins-night-ultra-landscape-before-after.jpg`): the same, the wheel's lower
half behind the steering and pedal controls as before.

**Cost.** Calls and triangles: the same in each seat pair (GT 619 / 2,770,989 both; the hypercar 961 / 3,087,569 and
3,086,855, the world's streaming); a few shader instructions on the cabin's materials, from the seat at night only
(the term is skipped when the light is 0).

**Check.** A new `render` check: every cabin's trim carries the fill and the paint none; it is on from the seat at night
and 0 by day and for the outside cameras; the Rovente's grille, carbon lower and diffuser carry the tail spill (item 2).

## 2. The paint and the Rovente's diffuser from the chase camera at night

**Dark paints** (sheet `2-chase-night-ultra-before-after.jpg`): no change needed. With the street lamps' glints in the
map (freeway pass 4) the GT's red and the Folata's blue keep their shape: highlights along the shoulders and haunches
and the tail lamps (a box over the GT's body: mean 27, 7, 6, luminance p50 5, p90 15, p99 146; the Folata's 13, 14,
29, p50 7, p90 28, p99 146). Every chase pair b0 -> b2 differs by a mean of 0.35-0.37 levels (the film grain) except
the Rovente's lower tail.

**The Rovente's diffuser** (`cabin-light.ts` `tailFill`, `PlayerCar`, commit `6be6a308`): from the chase camera at
night on Ultra its black lower, the metal grille across it and the diffuser under it were black (the grille's box:
4, 4, 5): a face looking back and down mirrors the night road, which the map now draws near black (before freeway pass
4 the grille mirrored the tan ground and read light grey; on Retro Low it reads grey, as it did). Now the chevrons'
own light falls on it: the same shader light as the cabin's, its own uniforms, red (1, 0.14, 0.08) x 3 from a point
between the chevrons 0.2 m behind the tail and 0.55 m up, reach 0.4 m, on the grille's mesh, the carbon lower and the
diffuser, by their base colour (the satin grille's wires return it as a rough metal does); 1.6x on the brakes. With the
lamps (`lampsOn`: 0 by day) and on the Rovente only; Ultra and the standard looks only. **Measured:** the grille's box
4.0, 3.9, 4.5 -> 25.7, 7.8, 7.7: the grille's outline, its two slots and the twin tips read, red-lit. Tried in the probe
(scratch `rov5`, `rov6`): lit by the diffuse colour only (the grille is 0.9 metal) it hardly showed at 3-12; by the
base colour at 5-8 the grille read as a red-glowing panel, too much; 3 at 0.35-0.5 reads as light from the lamps.
Calls and triangles equal (1,030 / 3,245,573 both).

## 3. The OC Hypercar's hood from the seat at night: no change

Probe (scratch `cowl`, the seat at night on Ultra, `paintFinish.cowl[2]` set live to 0.75, 0.5, 0.25 and 0): the deck's
rows read the same at every value (row medians, top to bottom of the band: 56, 38, 35, 35 at 0.75; 56, 41, 37, 45 at 0),
because the cowl takes down the sky's light, and at night there is almost none to take. The deck reads against the
road: a dark silver with its crests and fenders catching the street lamps, its edge against the beams' pool. The darkness
at night is the map's, not the cowl's; easing `cowl[2]` would change the hood by day (where the car pass tuned it) and
not at night, so it is unchanged. `paintFinish.hood` is untouched.

## 4. Retro's chrome band and the Rovente's bronze: no change

Freeway pass 4 did not touch what drives Retro's chrome band (`style.ts` `uRetroSky` / `uRetroGround` come from the
hemisphere light, which it left as it was; the diff since its base `84d5d93e` has no change to either). In the Retro
Low frames at night (sheets `0-retro-low-night-*`) the trim's chrome, the hypercar's and the Rovente's wheels and the
Rovente's bronze read as the car pass left them (the bronze bronze, not cream). This pass's light compiles out of
Retro's shaders: Retro's seat frames b0 -> b1 differ by a mean of 0.03-0.13 levels on the four Rossini and Vela cabins
and 0.5 on the two live clusters (the clock and the clouds), the chase frames by 0.5 (the cloud belt drifting).

## Sunset and day

(see below: spot checks)

## Tests

(see below)

## What is left, or worse

(see below)
