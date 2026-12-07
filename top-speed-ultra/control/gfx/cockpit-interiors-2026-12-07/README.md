# The cockpit interiors pass (2026-12-07 PT)

Status: a first set of fixes done; what is left is ranked at the end. The audit (phase 1) is `AUDIT.md`.

Brief: `owner-refs/briefs/cockpit-interiors-2026-12-07.md`. Branch `claude/cockpit-interiors`, cut from
`claude/pursuit-one` at `b1ee895b`. Cabins only. Not touched: the seat camera, the blocky driving hands, the
hypercar's hood and cowl, each wheel's design, the exteriors, the freeway, the environment, `render/style.ts`, the
HUD, the menu, the garage. No car drives differently; no new light, render pass or draw call.

## Files changed

- `src/preview/cabin-light.ts`: the cabin's daylight (`CABIN_DAY`, `CABIN_DAY_LEVEL`, `setCabinDay`), in the night
  fill's own shader hook.
- `src/preview/cockpit.ts`: the Folata's lower spoke; the Rovente's corner shrouds' material and normals; the
  sport wheels' paddles' reflection (0.4 to 0.18); `userData.cabinDay`, `cabinDayK`, `cabinOcc`, `ghost`.
- `src/preview/scarlatta-cabin.ts`: the Rovente's `shroud` material.
- `src/game/vehicle/PlayerCar.ts`: `setCabinLight(day, sun?)` calls `setCabinDay`; `restoreCabinLight` turns it off.
- **Shared file, for the merge:** `src/game/Game.ts`, two places: the seat's call
  `this.car.setCabinLight(this.env.daylight, this.cabinSun())` in the frame's render, and the small `cabinSunO` /
  `cabinSun()` pair after `view3()` (it reads the environment's sun direction, sun colour and strength and the
  hemisphere light's colour and strength; it changes nothing in the environment).
- `tests/regression.mjs`: one new `render` check.

## How the frames were taken

- Builds, each frozen in scratch: **b0** the start (`b1ee895b`); b1 and b2 work builds (measured, deleted); **b3**
  (the code at `eec5bb01` less the last spoke change) and **b4**, the final (`eec5bb01`). b4 differs from b3 only in
  the Folata's spoke at phone quality (plain boxes, no fixings), so the sheets' after frames are b3's, except the
  Folata's two Retro Low frames, which are b4's (shot alone, so the world round it had loaded less: its caption's
  calls and triangles are lower than its before's for that reason; the cabin's own count is below).
- Camera: `scripts/shoot.mjs` as in the audit (I-405 North, 45 % along, 90 mph, lane 2, traffic reseeded 405, held;
  DPR 2; 390 x 844 and 844 x 390). Probes: `scripts/probe.mjs` (one seat frame held, one value changed live).
  Measures: `scripts/boxes.py` (mean sRGB luminance of fixed boxes; they fit the four Rossini-shell cabins).
  Sheets: `scripts/sheets.py`.
- Each caption's calls and triangles are the game's `stats` for that frame. They move by hundreds of calls with the
  world's streaming between two frames of a run (the GT by day: 930 before, 600 after, the same cabin), so the
  cabin's own count was read too (`scripts/cabin-count.tweaks.json` with the probe: the meshes and triangles of the
  cockpit's group):

| Cabin's own meshes / triangles | Ultra b0 | Ultra final | Retro Low b0 | Retro Low final |
| --- | --- | --- | --- | --- |
| Rossini GT | 47 / 45,529 | 47 / 45,529 | 47 / 30,510 | 47 / 30,510 |
| Folata | 48 / 45,856 | 48 / 46,552 | 48 / 31,886 | 48 / 31,910 |
| Tempesta | 49 / 46,320 | 49 / 46,320 | 49 / 31,542 | 49 / 31,542 |
| Vela E | 39 / 40,089 | 39 / 40,089 | 39 / 26,522 | 39 / 26,522 |
| Rovente | 48 / 83,106 | 48 / 83,106 | 48 / 52,000 | 48 / 52,000 |
| OC Hypercar | 57 / 73,128 | 57 / 73,128 | 57 / 54,191 | 57 / 54,191 |

No mesh (draw call) is added on any car. Triangles: the Folata's spoke, +696 on Ultra, +24 on Retro Low.

## What changed, worst first

### 1. The cabin's daylight (audit items 1, 2 and part of 4)

Sheets `1-cabins-day-ultra-before-after.jpg`, `2-cabins-day-ultra-wheel-left-before-after.jpg`,
`3-cabins-sunset-ultra-before-after.jpg`.

**Found.** The cabin's trim was lit by the sky's map and the hemisphere light under a baked occlusion (0.15-0.3 low
down) on trim of 2-3 % colour, and nothing stood for the light a cabin is full of. A probe with the new term at 40
times its level showed the lower dash and floor are there and take light; they were simply unlit.

**What it is** (`cabin-light.ts`, on every lit, opaque cabin material, the paint and glass left out; Ultra and the
standard looks only, Retro's toon twins compile without it; 0 except from the seat):
- *the glass*: the sky's colour (the hemisphere light's, x 2.0) on what faces the windscreen (a squared half-Lambert
  about up-and-forward), plus a broad sheen of it on smooth trim where the surface mirrors the glass;
- *the bounce*: the sun's colour x its strength x how much of it the glass lets in for the car's heading (through
  the windscreen, or low through the side glass) x 0.45, plus the sky's x 1.2 (the lit road and bonnet), from the
  side of the cabin the sun lights and a little from below, wrapped; up to 5 times stronger half a metre under the
  gauges (the lap and the seat cushions);
- *the roof*: what a trim mirrors of the sky's map is cut by 0.75 unless its reflection leaves through the windscreen
  or the side glass (the map knows no roof: paddles, bezels and spokes facing the driver mirrored open sky as flat
  blue-grey plates). Not on the Rovente, whose bronze mirrors its own picture of the cabin;
- under the baked AO to the power 0.25 (creases stay darker, the footwell reads); a trim counts as at least 4 %;
  fading out 1.2-1.7 m from the gauges, so the bonnet and the car outside are untouched;
- the hypercar takes 0.6 of it and the Rovente 0.5 (they read at the start).

Tuned live on the GT and the Folata (levels in `CABIN_DAY_LEVEL`; tried and dropped: the day terms before the baked
AO, which left the lower dash black at any level; one level for the whole cabin, which washed the hub before the
floor read; `low` 6 with bounce 0.6, which left the floor nearly as bright as the hub at sunset, 48 against 51 on the GT).

**Measured** (sRGB box means, Ultra, 390 x 844, wheel straight; b0 -> final):

| | inside the rim, low | under the wheel | hub | lower rim | road outside |
| --- | --- | --- | --- | --- | --- |
| GT, day | 2 -> 12 | 3 -> 22 | 34 -> 40 | 37 -> 71 | 161 -> 161 |
| Tempesta, day | 2 -> 13 | 3 -> 22 | 34 -> 40 | 38 -> 72 | 162 -> 162 |
| Folata, day | 10 -> 28 | 3 -> 25 | 79 -> 84 | 1 -> 12 | 161 -> 161 |
| Vela E, day | 13 -> 33 | 6 -> 29 | 32 -> 40 | 4 -> 16 | 163 -> 163 |
| GT, sunset | 0 -> 19 | 5 -> 33 | 8 -> 36 | 21 -> 72 | 173 -> 173 |
| Tempesta, sunset | 1 -> 19 | 5 -> 33 | 8 -> 36 | 21 -> 72 | 173 -> 173 |
| Folata, sunset | 19 -> 44 | 5 -> 38 | 57 -> 87 | 20 -> 38 | 202 -> 202 |
| Vela E, sunset | 16 -> 43 | 5 -> 38 | 33 -> 54 | 18 -> 36 | 201 -> 201 |

(The hypercar's and the Rovente's boxes land on other parts: hypercar day 37 -> 34 and 26 -> 33, Rovente day 79 -> 84
and 60 -> 75.) The heading: with the sun ahead-right (the I-405 South) the Folata's hub and rim read lighter than
with it behind (the North), in the probe's frames; the render check reads the bounce both ways round.

**Night**: unchanged, as meant (the day terms are 0; sheet `4-cabins-night-ultra-before-after.jpg`, every box equal
to the start's within 1).

**Cost.** No draw call or triangle. More shader work on the cabin's materials from the seat by day (one more
program variant per material is not added: the term is in the night fill's hook, same cache key).

### 2. The Rovente's corner shrouds (audit item 3)

Sheets 1, 3 and `6-retro-low-day-before-after.jpg` (Rovente). **Found** by hiding parts live: the torn black shape
is the cabin's `cornerShroud`, a panel that closes the corner between the dash and the side glass's foot; pressed
under the skin it dips below the dash top, and its outline, in the headliner's near-black against the oxblood dash,
read as a rag. **Fix**: a matte oxblood suede (the dash's colour, a fifth of the nap's sheen) and its normals turned
four fifths toward straight up, so the folds take one tone. Same mesh, same draw call. The hypercar's is already in
its dash top's suede and was left.

### 3. The Folata's lower spoke (audit item 7)

Sheets 1, 2, 6. The design kept; a dark anodised inset panel under a slim gloss frame sunk in the brushed block,
the brushed line down its middle as before, two small polished fixings at its foot (Ultra). In the wheel's own
materials: no draw call; +696 triangles on Ultra, +24 on Retro Low (plain boxes, no fixings). With the roof's cut it
no longer reads as the brightest thing on the wheel.

### 4. The paddles (audit item 6, part)

The sport wheels' blades' reflection 0.4 -> 0.18, and the roof's cut: the flat blue-grey plates either side of the
tachometer now read as dark satin metal (sheet 1). **Not fixed:** the dotted hairline along the right blade's top
edge is as it was on all four cars (a zoomed pair of the GT and the Folata shows it unchanged), so it is not the
blade's reflection of the sky; see what is left. On Retro Low the GT's and the Tempesta's blades are a shade darker
(sheet 6).

## Tried and dropped

- **The dash top's ghost in the windscreen, brighter with the sun on the dash** (audit item 10): at 4 and 8 times
  it reads as an even veil over the road, not as a reflection of the dash, and costs the road's contrast. Left at 1
  (as it was); the hook (`userData.ghost`, `CABIN_DAY_LEVEL.ghost`) stays for the next pass.

## Tests

Frozen builds, the machine shared.
- **Start (b0)**: `--only=boot,render,scarlatta,cast-seat,cast-seat-phone` 67/67;
  `--only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"` 6/6.
- **Final (b4, the code at `eec5bb01`; the head's build is byte-identical to it, `cmp`: the one later source edit is
  a comment)**: `--only=boot,render,scarlatta,cast-seat,cast-seat-phone` 68/68 (the new check among them);
  `--only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"` 6/6. No check failed or was
  rerun on either build.
- New `render` check: "cockpit interiors: the cabin's daylight is on from the seat by day, follows the heading, off
  at night and outside; the roof's cut; the Folata's spoke". Its reading on b4: day 1: the GT's sky 2.739, bounce
  2.667 and 3.827 with the car turned round, cut 0.75; the Rovente's sky 1.370, cut 0; the hypercar's sky 1.643; 0 at
  night and outside; the Folata's inset down to y -0.127 on the wheel.

## Looks worse, or needs the owner's eye

- The floor and the lower dash now read as an even dark grey: lit, but there is nothing on them to see (no pedals,
  no knee panel detail, no driver's legs).
- At sunset the Rossini cabins are warm and readable; if the owner prefers the darker, moodier cabin, `bounce` and
  `low` in `CABIN_DAY_LEVEL` bring it down.
- The Rovente's oxblood reads brighter by day (under the wheel 60 -> 75) though it takes half the term.
- Retro Low: the GT's and Tempesta's paddles a shade darker; the Rovente's shroud maroon, not black.

## What is left, ranked

1. **The Rossinis' side displays** (audit 5): two or three pixels of text beside the tachometer, mostly behind the
   hands. Needs a design decision (fewer, larger readouts in the strip the hands leave, or the displays moved).
2. **The footwell and lower dash have no detail** (new, shown by the light): pedals, a knee panel's seam, the
   column's shroud; a few hundred triangles in existing materials.
3. **Night, next to the screens** (audit 8): the displays light nothing round them; the Folata's and Vela's lower
   rims are 0. The night fill's source could take the cluster's colour and reach the rim.
4. **Landscape's silhouettes** (audit 9): pillars, header, visor and mirror housing still one black shape (sheet
   `5-cabins-day-ultra-landscape-before-after.jpg`); the day term reaches them weakly (they face away from the
   glass). The door mirror's white glass to be checked in a running game.
5. **The windscreen** (audit 10): a reflection that reads as the dash (the ghost's shape and where it sits on the
   glass), not a veil.
6. **The dotted hairline along the right paddle's top edge** (audit 6), on the GT, Folata, Tempesta and Vela E:
   not the sky's reflection (unchanged by the cut); to be found by hiding parts (the blade's bevel in the sun, or a
   seam behind it).
7. **Grain and stitching at the seat's distance** (audit 4): the leather now has sheen and form; its grain and the
   stitches still do not reach a phone's screen.
8. **Retro Low's tachometer face** washing to pale grey by day (GT, Folata, Tempesta).
9. **The hypercar's corner at the windscreen's foot**: small facets in its suede shroud.
