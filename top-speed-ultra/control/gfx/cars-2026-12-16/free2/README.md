# Cars round 2: the free cars (2026-12-16)

The owner (2026-12-16): "The Vela E's hood is a plain white sheet on Ultra. A few smaller items are listed in the pass
notes for the next car round. Work on all these." This folder is the free cars' half of that round: the Rossini GT
(`rossini-gt`), the Folata (`rossini-brio`), the Tempesta (`rossini-corsa`) and the Vela E (`vela-e`). The Rovente's
tail and the hypercar are the paid half, in `../paid/`.

- Branch `claude/cars-free2-2026-12-16`, from `5200f8fe3` (v73, the cars pass merged).
- START is the frozen v73 build (`/home/user/cars-v73/top-speed-ultra.html`); the final build is frozen at
  `/home/user/cars-free2-final/top-speed-ultra.html` (md5 `31e13f732a934ffd0ed80092ad1926e0`, built from `b9a1aca6f`).
- Work ran on 2026-12-16, its commits from 07:51 to 10:25 PT, one per kept item (and one follow-up, `b9a1aca6f`).
- Looks only: no physics, no car specs, no store paints, names, world, people, venues or UI touched. The owner's
  choices stay: the Folata's gloss white wheels and lower spoke, the hypercar's wheel and hood band, the Rovente's tail.

Results are ranked by how much they change what a player sees; each heading names the round's item number, which is
also the number in the pair's file name. Every pair is START on the left (or top) and the final build on the right (or
bottom), labelled, the same camera, seed and moment. `compare.jpg` stacks the six that matter most (pairs 1, 2, 7, 3,
4 and 5).

## Ranked results

### 1. The Vela E's white bonnet mirrors the sky on Ultra by day (item 1, the owner's)

- **What.** The factory white (the Vela's `VELA_WHITE` finish) now reflects the sky in its clear coat near the eye:
  a gradient from the windscreen out to a horizon line at the bonnet's front edge, a touch of the sky's blue in it,
  instead of a flat, blown-out sheet. Only the clear coat's reflection is reshaped, only within about 5 m of the
  camera (the bonnet from the hood and the fenders from the seat) and only while there's daylight in the sky probe
  (iblIrradiance), so the chase view, night and the Retro look are untouched.
- **Files.** `src/preview/car-mats.ts` (`paint()` takes a `sky` option: the sky term and its uniform, chained like the
  other patches), `src/preview/car.ts` (`VELA_WHITE` takes `sky: [0.4, 1.1, 0.6, 0.66]`).
- **Measured.** The bonnet's box (60,1250)-(720,1480) on Ultra by day: lightness p5-p95 237.4-239.7 (a flat sheet) to
  210.5-223.9 (a gradient); mean RGB (236,239,239) to (211,218,222). Retro day and night and the Ultra chase view measure
  the same in their boxes; Ultra night unchanged ((59,61,76) both).
- **Pairs.** `pair-1-vela-hood-ultra.jpg` (the hood camera), `pair-1-vela-seat-ultra.jpg` (the seat: the fender tops
  pick up the same gradient, gently).
- **Cost.** No geometry, no draw calls; the Vela's white carries the term in its Ultra shader (its own program, as
  before, under a new cache key).
- **Commit.** `76c61b849`.

### 2. The three Rossinis' engine lids are slatted, with the engine showing between the slats (item 2)

- **What.** The engine-cover louvres (the rear "glass") drew from the chase camera as one flat dark slab on every
  look. The blades are now in the body's paint with a shadowed rear edge, in two banks, and down the middle between
  them sits the engine's top: the GT's two ribbed cam covers, the Folata's one, the Tempesta's carbon plenum. The
  Tempesta goes from 11 blades to 9, so they read as slats, not a solid lid.
- **Files.** `src/preview/car-shape.ts` (each Rossini's louvre gets `blade` and `engine`), `src/preview/car-body.ts`
  (the louvres split around the engine cover, the shadow strips, the cover itself).
- **Measured.** The rear box (350,895)-(420,935) from the chase camera, lightness p10-p90. Ultra: GT 43.0-48.7 to
  34.7-97.3; Folata 40.2-93.5 to 47.8-94.3; Tempesta 44.9-50.8 to 88.4-168.4. Retro: GT 49.0-54.4 to 51.9-166.3;
  Tempesta 49.0-54.4 to 51.9-204.1. The night chase frames gain the same structure.
- **Pair.** `pair-2-rossini-engine-lids.jpg` (the three cars, Retro and Ultra, chase camera).
- **Cost.** Parts go into existing kit keys, so no new meshes or draw calls. Triangles: GT +424, Folata +230,
  Tempesta +254 (Retro) / +250 (Ultra).
- **Commit.** `6eecbed10`.

### 3. The bonnet reads as paint at night on Ultra from the hood camera (item 7)

- **What.** At night on Ultra the bonnet from the hood camera was black (the sky probe gives the paint nothing to
  reflect). Near the eye, when the probe is dark, the paint now gets a small lift in its own colour, brighter on the
  surfaces that face up, so the bonnet reads as red, blue or yellow paint and its shape shows. Off by day (it fades
  out as the sky probe brightens), off in the chase view, off on Retro. Each free car's factory paint only: the Vela
  E's factory white (it already read, and the lift washed it to a grey sheet, (123,123,129)), the garage's other
  colours (a light one such as the GT's Bianco would wash the same way) and every store paint (all carry a finish)
  draw as before. A first version reached the garage's other colours too; the follow-up commit `b9a1aca6f` holds it to
  the factory paint, checked on the GT at night from the hood: Rossini Red (11,2,1) to (50,2,2), Bianco (31,30,37)
  and Laguna Blue (15,20,38) the same on START and final.
- **Files.** `src/preview/car-mats.ts` (`paint()` takes a `night` option), `src/preview/car.ts` (`NIGHT_LIFT = 0.1`
  on the factory paint).
- **Measured.** The night hood box on Ultra, mean RGB: GT (11,2,1) to (50,2,2); Folata (9,9,18) to (9,18,50);
  Tempesta (10,7,2) to (32,24,3); Vela unchanged. The day hood boxes are identical START and final; the seat views at
  night barely move.
- **Pair.** `pair-7-night-hood-ultra.jpg` (the four cars from the hood at night on Ultra; the Folata is shot at night
  on Ultra here, which round 1 had not done).
- **Cost.** No geometry, no draw calls; the factory paints' Ultra shader carries the term (a different program for
  that material, not an extra material).
- **Commits.** `5235773df`, then `b9a1aca6f` (the factory paint only).

### 4. The Tempesta's bonnet vent bands as slats from the hood camera (item 3)

- **What.** From the hood camera the centre vent fills the lower half of the view. Its gloss black blades over the
  black well drew as a dark slab on Retro and as wavy blue-black stripes on Ultra; the six blades are now carbon, so
  they read as slats over the well.
- **Files.** `src/preview/car-body.ts` (the Tempesta's `topVent`).
- **Measured.** The hood box (60,1300)-(720,1480), median lightness: Retro 51.9 to 100.0; Ultra 33.5 to 67.5. At night
  the slats show on Retro; on Ultra the vent is still dark (see Not done).
- **Pair.** `pair-3-tempesta-bonnet-vent.jpg`.
- **Cost.** No new meshes (the carbon key exists); triangles within the Tempesta's figure in item 2 (the census is
  per car, START to final).
- **Commit.** `12d23694f`.

### 5. The Tempesta on the garage stage: clean grille strakes and a lighter flank (item 5)

- **What.** The speckled grille was the front honeycomb, set 2.5 cm in, crossing the two body-colour strakes and
  showing through its cells; it now sits 7.5 cm in, behind them (the Tempesta's nose only). The smudged flank was the
  scallop ahead of the side intake: 0.08 deep instead of 0.11, its shade no longer draws a near-black smear on the
  yellow.
- **Files.** `src/preview/car-body.ts` (the honeycomb's depth for the `corsa` nose), `src/preview/car-shape.ts` (the
  Tempesta's scallop depth).
- **Measured.** The flank box (575,165)-(635,195) on the stage, lightness p5: Ultra 18.1 to 52.7; Retro 30.5 to 67.0.
  The grille's speckle is gone in both looks.
- **Pair.** `pair-5-tempesta-stage.jpg`.
- **Cost.** No geometry added (moved and reshaped).
- **Commit.** `62f7101d2`. The tan roof scoop is not fixed (see Not done).

### 6. The Tempesta's and the Vela E's wheels have depth (item 4)

- **What.** The Tempesta's ten satin black spokes read as a hole on the stage: each spoke's two chamfers are now
  machined, so ten bright-edged spokes show and the wheel stays dark. The Vela E's aero cover read as a plain dark
  dish: its five turbine slots get a machined top edge (7 mm) and a thin ring in the caliper's colour circles the cover.
  The Folata's gloss white wheels (the owner's), the GT's wheel and the hypercar's aero option (the aero change is the
  Vela E's only) are untouched. In the game today `cl10` is the Tempesta's alone; the store's three `cl10` wheel
  setups are still hooks (no rim colour override in `CarOptions` yet), so when they are wired they will show the
  machined chamfers too.
- **Files.** `src/preview/car-wheel.ts`.
- **Measured.** The stage's front wheel box (440,225)-(505,290) on Ultra: Tempesta mean (31,29,31) to (34,31,34),
  p90 lightness 80.6 to 85.5; Vela (50,52,55) to (51,54,59). Retro the same way.
- **Pair.** `pair-4-wheels-stage.jpg`.
- **Cost.** The Tempesta's split keeps its triangle count. The Vela E's wheels +2,528 triangles (four wheels; the
  ring is on the static caliper kit, so it doesn't spin and costs no draw call). No new meshes.
- **Commit.** `a25209e5b`.

### 7. The Vela E's headliner reads as light trim from the seat on Retro (item 6)

- **What.** The ivory headliner round the glass roof sat in the cabin's shade and filled the top of the Retro seat
  view as an olive-brown band. It now takes the sky's light as a floor in shade (`retroSkyShade` 0.9, the hypercar
  paint's `RETRO_SKY_SHADE`), so it reads as light trim.
- **Files.** `src/preview/cockpit.ts`.
- **Measured.** The headliner box (500,20)-(760,230) from the seat on Retro: day (51,45,32) to (92,94,93); night
  (11,12,14) to (11,15,23).
- **Pair.** `pair-6-vela-headliner-retro.jpg`.
- **Cost.** None.
- **Commit.** `f3c616305`.

### 8. The Vela E's white reads neutral at night on Retro, not lilac-blue (item 9, a weak point)

- **What.** At night on Retro the Vela E's factory white took the night's blue (the moon's, the shade's and the floor
  light's) and read cool lilac. On that one material (the only one with `retroFloor`, `src/preview/car.ts`), at night
  all the light on it is drawn about two thirds of the way (0.65, scaled by the night's floor blue) to a neutral grey
  of its own brightness, so the white reads white. By day nothing changes; no other material has the define.
- **Files.** `src/game/render/style.ts` (the Retro rim chunk, under `RETRO_FLOOR_K`).
- **Measured.** The Vela's hood at night on Retro: (97,108,135), saturation 0.27, to (105,108,118), saturation 0.07,
  same lightness; the chase view (78,78,90) to (80,78,84); the road's light pools are unchanged.
- **Pair.** `pair-9b-vela-white-night-retro.jpg`.
- **Cost.** None (the define was already on that material; no new program).
- **Commit.** `f86ed0441`.

### 9. The Rossini GT's cognac dash top reads from the seat on Ultra (item 9, a weak point)

- **What.** The dash top's leather goes from `0x6a3418` to `0x8c4a24`, so the cognac shows on Ultra (it was nearly
  black-brown) and stays warm on Retro.
- **Files.** `src/preview/cockpit.ts`.
- **Measured.** The dash box (20,800)-(180,850) from the seat: Ultra (74,53,51) to (93,63,54); Retro (84,54,46) to
  (109,65,48).
- **Pair.** `pair-9a-gt-dash-top.jpg`.
- **Cost.** None.
- **Commit.** `816c298d0`.

### 10. Checked, no change: the Retro sky step keeps the store paints' hue (item 11)

- **What.** The worry: on Retro, the sky step on warm saturated store paints takes the paint's hue the wrong way.
  Shot the two store oranges and the closest yellow on the GT's hood on Retro. The store has no yellow paint
  (`src/store/cosmetics.json`), so the earnable Diamond Amber stands in.
- **Measured.** Hue of the gloss (the swatch's hue in brackets) and of the far band: Interchange Orange `#F26B1D`
  29 (22), saturation 0.71, band 26; Newport Sunset `#E2603A` 18 (14), saturation 0.61, band 19; Diamond Amber
  `#D98A1C` 36 (35), band 35. The steps keep the paint's hue; nothing to fix, so the store paints are untouched.
- **Pair.** `pair-11-store-oranges-retro.jpg`.

## Budgets

- **Geometry census** (`geo-start.json`, `geo-final.json`; `scripts/geo.mjs` builds each car alone and counts):
  meshes are unchanged for every car, look and part. Triangles, START to final:

  | car | look | exterior | cabin | wheels (4) |
  | --- | --- | --- | --- | --- |
  | Rossini GT | Retro | 32,530 to 32,954 (+424) | 30,016 (0) | 25,968 (0) |
  | Rossini GT | Ultra | 58,756 to 59,180 (+424) | 45,035 (0) | 62,224 (0) |
  | Folata | Retro | 33,266 to 33,496 (+230) | 31,416 (0) | 23,408 (0) |
  | Folata | Ultra | 59,054 to 59,284 (+230) | 46,058 (0) | 57,744 (0) |
  | Tempesta | Retro | 35,761 to 36,015 (+254) | 31,048 (0) | 24,192 (0) |
  | Tempesta | Ultra | 63,577 to 63,827 (+250) | 45,826 (0) | 59,232 (0) |
  | Vela E | Retro | 30,356 (0) | 26,028 (0) | 23,888 to 26,416 (+2,528) |
  | Vela E | Ultra | 57,098 (0) | 39,595 (0) | 58,776 to 61,304 (+2,528) |

- **Draw calls in the drive** (`frames-*-day.json`, `frames-*-night.json`: every car from the seat, the hood and the
  chase, Retro Low and Ultra, day and night, the I-405 North at 45 %; shot on the build before `b9a1aca6f`, which
  changes only the garage's non-factory colours, not worn in these frames): Retro Low identical in every frame, day and
  night. Ultra at night identical in every frame. Ultra by day: the GT's chase 809 to 812 and the Folata's hood 777 to
  778, the rest identical; with meshes unchanged in the census, those are the world's streaming, not the cars. The
  bonnet's share of the frame from the seat is unchanged (GT 0.89 / 0.92, Folata 0.65 / 0.76, Tempesta 0.66 / 0.94,
  Vela 1.36 / 1.24 of the reference, Retro / Ultra). No page errors in either build.
- **Memory.** See the tests: the phone group's GPU memory check (350 MB) on START and final.

## Tests

Run 2026-12-16 from 09:36 to 10:17 PT on this shared 4-CPU machine, START and final one after the other, from the
worktree (`top-speed-ultra/`). START is `/home/user/cars-v73/top-speed-ultra.html`, final is
`/home/user/cars-free2-final/top-speed-ultra.html`.

- `npx tsc --noEmit -p tsconfig.game.json`: exit 0 on the final source (`b9a1aca6f`).
- `GAME_HTML=<build> node tests/regression.mjs --only=render,boot`
  - final: `60/61 passed. Failed: blocky arms: the watch band and bangle stand clear of the sleeve or skin under them
    (the Closer, Chadaline): [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]`
  - START: `60/61 passed.` with the same failure, word for word: it is the known one from before this round, not ours.
- `GAME_HTML=<build> node tests/regression.mjs --only=phone '--check=garage|steering wheel|forearms|hood from the seat'`
  - final: `7/7 passed`; START: `7/7 passed`. The hood from the seat reads the same on both: "bonnet 3.6% of the
    frame (floor 1.4%), 81 rows, from 39.4% down".
- `GAME_HTML=<build> node tests/regression.mjs --only=phone '--check=GPU memory budget'` (the 350 MB ceiling)
  - final: `2/2 passed`: "Retro Low 102.2 MB; round 1: switch peak 273.4 MB, Ultra 273.4 MB at pixel ratio 1.5, back
    on Retro Low 101.8 MB; round 2: switch peak 273.9 MB ...; budget 350 MB".
  - START: `2/2 passed`: the same, round 2's peak 273.8 MB. START and final match within 0.1 MB, 76 MB under the
    ceiling. (This check is the drive's; the garage-open figure in the owner's note, 343 of 350 MB, is the Founder
    reveal's sharper version, which is held back and not in this build.)
- No check failed on timing, so nothing was rerun alone.
- A first final run (the build before `b9a1aca6f`) was stopped part-way when the factory-paint gate was added; the
  numbers above are the rebuilt final's.

The machine's disk was nearly full during the run (other sessions' files; under 50 MB free at times). Nothing failed
for it; this folder's intermediate builds and frames were deleted to keep room.

## Not done

- **The Tempesta's tan roof scoop on the stage (item 5).** Tried the roof's carbon weave at the roof's scale (the
  scoop's UVs); no visible change (the box (73,65,57) to (74,66,58)): the tan is the carbon reflecting the stage's
  warm horizon, not its texture. Reverted. A fix means a scoop-only material or a stage change.
- **The stage fill that lifts the Tempesta's yellow (item 8).** Not attempted. The garage stage for every car is the
  Founder reveal's scene (`src/preview/reveal.ts`), owner-tuned and under the memory review the owner queued; a
  Tempesta-only light changes the light count (every stage material recompiles), and a shared fill changes the other
  cars' frames. Belongs with the reveal's review.
- **The bonnet's gain from the seat on Ultra for the Folata and the Vela E (item 9).** Not attempted: the round-1
  silhouette (the bonnet's share above) is waiting on the owner's sign-off, and a taller bonnet would change it.
- **The Tempesta's fender vent from the seat on Retro (item 10): two cream specks, a dark pinch crease.** Located
  (`src/preview/car-body.ts`, the fender vents' `topVent` at the front axle) but not attempted, for time.
- **The Vela E's bonnet on Retro by day** is still a near-flat white (lightness 233.6-239.0); the sky term is Ultra
  only. A Retro equivalent (a pale sky step for the white) was planned, not built.
- **The night lift (item 7)** is the factory paints' only: the garage's other colours, the store paints and the Vela
  E's white are as they were at night on Ultra (dark from the hood, as on START). A version for them needs a cap for
  light colours, and shots of each. The Tempesta's bonnet vent is still dark at night on Ultra.

## Scripts

`scripts/shoot.mjs` (every car from the seat, the hood and the chase, day or night, with draw calls and triangles),
`scripts/exp.mjs` (one car, one camera, a paint), `scripts/stage.mjs` (the garage stage), `scripts/geo.mjs` (the
geometry census), `scripts/box.py` (box statistics), `scripts/pair.py` (labelled before/after pairs).
