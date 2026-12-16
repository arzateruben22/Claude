# Cars round 2: the free cars (2026-12-16)

The owner (2026-12-16): "The Vela E's hood is a plain white sheet on Ultra. A few smaller items are listed in the pass
notes for the next car round. Work on all these." This folder is the free cars' half of that round: the Rossini GT
(`rossini-gt`), the Folata (`rossini-brio`), the Tempesta (`rossini-corsa`) and the Vela E (`vela-e`). The Rovente's
tail and the hypercar are the paid half, in `../paid/`.

- Branch `claude/cars-free2-2026-12-16`, from `5200f8fe3` (v73, the cars pass merged).
- START is the frozen v73 build (`/home/user/cars-v73/top-speed-ultra.html`); the final build is frozen at
  `/home/user/cars-free2-final/top-speed-ultra.html` (md5 `31e13f732a934ffd0ed80092ad1926e0`, built from `b9a1aca6f`).
- Work ran on 2026-12-16, its commits from 07:51 to 10:19 PT, one per kept item (and one follow-up, `b9a1aca6f`).
- Looks only: no physics, no car specs, no store paints, names, world, people, venues or UI touched. The owner's
  choices stay: the Folata's gloss white wheels and lower spoke, the hypercar's wheel and hood band, the Rovente's tail.

Results are ranked by how much they change what a player sees; each heading names the round's item number, which is
also the number in the pair's file name. Every pair is START on the left (or top) and the final build on the right (or
bottom), labelled, the same camera, seed and pose (pair-6's START frame was taken at another moment of the run: its HUD
reads CLEAN 1.24, Goal 2 mi against 0.12, Goal 1 mi; the review found it). `compare.jpg` stacks the six that matter most (pairs 1, 2, 7, 3,
4 and 5).

## Ranked results

### 1. The Vela E's white bonnet mirrors the sky on Ultra by day (item 1, the owner's)

- **What.** The factory white (the Vela's `VELA_WHITE` finish) now reflects the sky in its clear coat near the eye:
  a gradient from the windscreen out to a horizon line at the bonnet's front edge, a touch of the sky's blue in it,
  instead of a flat, blown-out sheet. Only the clear coat's reflection is reshaped, only from the seat and hood
  cameras and within about 5 m of them (the bonnet from the hood and the fenders from the seat; the camera gate is the
  review repair's, below) and only while there's daylight in the sky probe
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
  out as the sky probe brightens), off in the chase view and Photo Mode (the seat and hood cameras only, since the
  review repair), off on Retro. Each free car's factory paint only: the Vela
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
- **Frame triangles** (the review's note; the same `frames-*.json`, START to final, the game's own count of the whole
  frame): Retro by day GT +540 (chase +784), Folata +360 (chase +470), Tempesta -456 in every view, Vela +632 seat,
  0 hood, +2,528 chase; Ultra by day GT +720 (chase -376), Folata +480 to +768, Tempesta -1,174 in every view, Vela
  +1,264 seat, 0 hood, +5,056 chase; at night alike (Retro: Folata +1,074, Tempesta +258). They are not the census's
  figures because a frame counts every pass over the parts its camera does not cull, and where the quality draws a
  shadow map, only the keys car.ts marks as casting shadows go into it (paint, mirror paint, tyre, rim paint, dark,
  carbon). The Tempesta's fall against its census +254 was not traced to a part in this round.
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

## Review and repair

The review (one reviewer, 2026-12-16) did not ship the round: one must-fix, nothing to drop, seven notes. This is the
one repair round, run 2026-12-16 from 10:54 PT, on the same branch. The final build is now
`/home/user/cars-free2-final/top-speed-ultra.html` (md5 `cb459c021d3ee5d2328f8d8c473e33c7`, overwriting the reviewed
build `31e13f73…`, which is kept for comparison at `/home/user/cars-free2-repair/fixer-final.html`).

### Must-fix: the near-eye paint terms follow the driver's cameras, not any camera within 5.5 m

- **What was wrong.** Item 1's sky term (the Vela E's factory white) switched on for any camera 3.5 to 5.5 m from the
  car by day. Photo Mode's Distance slider reaches 2 m, so a player's close shot turned the Vela E's near fender, door
  and bumper into a grey chrome mirror of the sound walls (and blacked out the door-mirror pod); the garage stage, the
  Pursuit rear view, the desktop's live mirrors and the on-foot lots' parked car were under the same gate. Item 7's
  night lift used the same gate (the review's note: the GT self-lit red in Photo Mode at night).
- **Fix.** A shared uniform, `EYE` in `src/preview/car-mats.ts` (0 by default), multiplies both near-eye terms (`o.sky`
  and its bloom share, `o.night`). `src/game/Game.ts` sets it to 1 just before the main view's render, and only when
  that view is the seat (driver's seat or free look) or the hood camera, not the intro's outside shots, the look back
  or a venue crossing, and back to 0 right after it. Photo Mode's view is the chase's, so it stays 0; the garage stage
  and the showroom stills draw before the main view and the Pursuit rear view after it, so they stay 0; the on-foot
  lots never set it. A live mirror (desktop High and Ultra) draws inside the main render, so `src/preview/car-mirror.ts`
  sets it to 0 for its own render and puts it back.
- **Proof: Photo Mode is START again** (`pair-r1-photo-mode-gate.jpg`; Ultra, phone 390x844 DPR 2, the reviewer's
  `photo.mjs`, I-405 North 45 %, the wheel left; START and repair shot in this repair, the reviewed build's frames are the
  reviewer's from the same script and pose). Box mean RGB and lightness p5, START / reviewed / repair:
  - Vela E by day at 3.5 m, front fender (20,640)-(160,760): (219,222,224) p5 150.7 / (188,195,198) p5 78.1 /
    (218,222,224) p5 148.3. Door (440,710)-(570,830): (218,220,218) / (204,206,204) / (220,222,220). The 5 m frame
    the same way: white, no chrome. What still differs from START is item 4's blue caliper ring on the wheel and thin
    lines along the body's edges (the frames are not pixel-exact from one run to the next).
  - Rossini GT at night at 3.5 m, door (300,700)-(560,900): (14,1,1) / (35,1,1) / (14,1,1).
- **Proof: the driver's cameras keep round 2's look** (`pair-r1-driver-cams-kept.jpg`; START, the reviewed build and the
  repair, all three shot in this repair with the same `rshoot.mjs` commands: `batch.sh` for START and the repair,
  `drive.sh` for the reviewed build). The Vela E's hood box by
  day (60,1250)-(720,1480): START (237,239,240) L p5-p95 237.6-240.6; reviewed and repair both (217,222,225) L
  212.2-227.3. (Round 2's figure above, (211,218,222), which the reviewer matched, came from runs that shot other views before
  the hood; the world's streaming differs with the order.) The Vela E's seat view, wheel left: the repair against the reviewed build
  differs by the film grain only (mean 1.2 levels, 0.05 % of pixels over 8). The GT's hood at night, the night lift:
  START (12,2,1), reviewed (50,2,2), repair (50,2,2).
- **Desktop mirrors.** A desktop seat frame (1440x900, Ultra, the Vela E by day; START, and the repair built with the
  cam-cover trial below, which does not touch the Vela E) shows the road in the door mirror, not the car's paint, so
  at this pose the mirror's zeroing changes nothing visible; it keeps the terms out of a mirror whatever it sees. The bonnet in that frame carries the sky term, as round 2 meant.
- **Cost.** No geometry, no meshes, no draw calls, no new materials or programs: one shared uniform in the two
  programs that already carry the terms. Draw calls in this repair's frames, START / repair: Vela hood 454 / 454, seat
  651 / 651, GT hood at night 470 / 470; Vela desktop seat 763 / 763.
- **Files.** `src/preview/car-mats.ts`, `src/game/Game.ts`, `src/preview/car-mirror.ts`.

### The review's notes

- **The night lift takes the same gate (taken).** It is the same uniform, so Photo Mode at night is START again (above)
  and the hood view keeps the lift.
- **The hood camera at sunset and the cool day bonnet (left for the owner).** The base's x0.4 also dims the sun's
  glint into the sun at sunset, and by day the bonnet sits at a cool blue-grey; the review asks the owner to judge.
  Unchanged.
- **The GT's and Folata's cam covers in iridescent exhaust steel (tried, not kept).** One line moved them to the
  existing carbon key (`pair-r1-nit-camcovers-tried.jpg`, START / reviewed / tried, chase camera). They read neutral
  grey at sunset instead of lilac and as grey streaks at night. But in the same script the Folata's Retro Low chase
  drew 397 calls against 396 for both START and the reviewed build, and frame triangles rose (GT Retro chase +244,
  Folata +1,122, GT Ultra night chase +244): not a safe one-line fix under the no-new-Retro-draw-calls rule, so it was
  reverted. Next round: choose the covers' key (carbon with the call explained, or the existing dark key) and shoot it.
- **README accuracy (fixed above).** The commits ran 07:51 to 10:19 PT; pair-6's START frame was taken at another
  moment of the run.
- **Frame triangles next to the census (added above, under Budgets).** The Tempesta's fall is reported, not traced.
- **Tests the brief lists that neither round ran in full.** Perf was not run in either round. The review ran the
  scarlatta group (14/14) and the phone "Founder Edition card" check (2/2) on the reviewed build; this repair did not
  rerun them (the repair's uniform is 0 while the garage stage and the reveal draw).
- **The store's cl10 wheel hooks.** Unchanged: once the three store `cl10` wheel setups are wired, they will show item
  4's machined chamfers. The owner should hear this before they are wired.

### Tests (repair)

Run 2026-12-16 from 11:19 to 11:43 PT in `top-speed-ultra/` of this worktree, on the final build
`/home/user/cars-free2-final/top-speed-ultra.html` (md5 `cb459c021d3ee5d2328f8d8c473e33c7`, built from `6724fca83`;
the same bytes as the build every repair frame above was shot on).

- `npx tsc --noEmit -p tsconfig.game.json`: exit 0.
- `GAME_HTML=<final> node tests/regression.mjs --only=render,boot` (11:19 to 11:36 PT): `60/61 passed. Failed: blocky
  arms: the watch band and bangle stand clear of the sleeve or skin under them (the Closer, Chadaline):
  [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]`, the known failure that START and the reviewed build
  have word for word (round 2's tests above).
- `GAME_HTML=<final> node tests/regression.mjs --only=phone '--check=garage|steering wheel|forearms|hood from the seat'`
  (11:36 to 11:40 PT): `7/7 passed`; the hood from the seat reads "bonnet 3.6% of the frame (floor 1.4%), 81 rows, from
  39.4% down", as on START and the reviewed build.
- `GAME_HTML=<final> node tests/regression.mjs --only=phone '--check=GPU memory budget'` (11:41 to 11:43 PT): `2/2
  passed`: Retro Low 102.2 MB; round 1 switch peak 273.5 MB; round 2 switch peak 273.7 MB; budget 350 MB.
- No check failed on timing, so nothing was rerun alone. No page errors in any repair run (every Photo Mode log and
  every frame report's error list is empty).

The repair's scripts are in `scripts/review-repair/`: `photo.mjs` and `rshoot.mjs` (the reviewer's, `rshoot.mjs` with
`--desktop`), `batch.sh` (Photo Mode and the driver's cameras, START and repair), `drive.sh` (the driver's cameras for
the reviewed build), `lids.sh` (the cam-cover trial) and `tests.sh`. They write to `/home/user/cars-free2-repair/`.
