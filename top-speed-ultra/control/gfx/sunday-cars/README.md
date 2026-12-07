# Sunday's cars, pass B: the Rovente, then the other four toward the OC Hypercar's finish (2026-12-06 PT)

Brief: `owner-refs/briefs/sunday-cars-2026-12-06.md` ("Pass B", "Both passes"). The owner's pictures:
`owner-refs/images/rovente-2026-12-03/` (the seat: the hand pushed into the wheel and dash, the display cut by the body;
the chase camera from behind), `owner-refs/images/garage-wide-2026-12-03/` (the bar: the OC Hypercar on the wide
garage), `owner-refs/briefs/hypercar-hood-seat-2026-12-03.md` with `owner-refs/images/hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp`
(the hood principle), the Rovente's sheet `owner-refs/images/rovente-2026-12-01/`. Branch `claude/sunday-cars`, cut from
`claude/pursuit-one` at `6264ea81`. Pass A (the OC Hypercar) runs at the same time: this pass never changes the OC
Hypercar.

**Status: five changes made and pushed (items 1, 2 and 3 for the Rovente; two for item 4: the stage's cabin light and the
Vela E's lamps); the checks on the final build are under "Checks on the final build".** `compare.jpg` (labelled) sets the
Rovente's after-frames beside the owner's pictures (the seat, the chase camera, the hypercar's sightline, the sheet's
rear), then the others on the garage stage with the hypercar as the bar, then the Vela E.

## Tools (this folder)

- `rov-frames.mjs`: a car from the seat (the drawn wheel held at given angles, the hands following) and from the chase
  camera, from a game build, at any window size (portrait and landscape phones at DPR 2, desktops at DPR 1), Retro Low,
  Low or Ultra, by day or night. `node rov-frames.mjs <html> <outDir> [--cars=] [--looks=] [--times=] [--views=seat,chase]
  [--sizes=1280x720,390x844] [--angles=0,0.8,-0.8] [--tag=]`.
- `hands-probe.mjs`: the hands against the whole cockpit (not only the rim): how many skin, nail, sleeve and watch
  vertices lie inside the door, the dash, the display's hood, the column, the paddles, the wheel's castings and hub, by
  part and depth, at each wheel angle (solids against their own normals; the cabin's open shells by the side the seat
  camera's eye is on). The suite's new check is the same measurement.
- `window-probe.mjs`: what the seat camera's eye sees of the plane the driver's display stands in (a ray to every point
  of a grid on it): the window the rim, the hands and the cabin leave, as a map.
- `geo.sh`: every car's geometry hash (`src/preview/test-car-geo.ts`), outside and `&part=cockpit`, phone and high, from a
  source tree.
- `compare.py`: the labelled compare sheet (rows of tiles from a JSON list of images, crops and labels).
- `pair.py`, `sheet.py` (copies of cars pass 2's, writing here). Cars pass 1's `frames.mjs` and `cost.sh` and cars pass
  2's `garage-shoot.mjs` are run as they are.

## Checks on the starting build (`6264ea81`, frozen copy)

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean.
- `GAME_HTML=<copy> node tests/regression.mjs --only=boot,render,scarlatta,store-founders,progression`: **76/77**. Failed:
  `the Founder Edition's lights wake on the start line: dark, a 1.2 s sweep, then steady; only its own lights take part;
  at once with reduced motion: the sweep's progress frame by frame: 0.46, 0.48, 0.49, 0.5, ...` (the first frame it
  read was already 0.46 into the sweep: the machine was shared with pass A's renders; not a car check).
- `--only=phone '--check=garage|Founder Edition card|steering wheel|forearms'`: **6/6**.

## Checks on the final build (`21334e58`, frozen copy; one `data-build="owner-test"` mark in its `artifact.html`)

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean.
- `--only=boot,render,scarlatta,store-founders,progression`: **78/78** (the start's 77 and the new `scarlatta` check).
  The Founder Edition's wake, which failed on the start build's group run (above), passed in this one; rerun alone on
  the start build it passed (2/2: `over 16 frames: dark for 3, then 0.06 -> 0.52 -> 1.07`). `Retro seat view, every car
  ... ray probe` passed in the group run on both builds.
- `--only=phone '--check=garage|Founder Edition card|steering wheel|forearms'`: **6/6** (the start: 6/6); the Founder
  Edition card's stage frame 36 calls / 74,687 triangles on both; the OC Hypercar's wheel 24 meshes / 12,534 triangles on
  both.
- The new check on the starting build alone (`--only=scarlatta '--check=hands are clear|hands hold the rim|seat view at
  390'`): it fails there (`at 0 rad 2017 vertices of the hands are inside the cabin, the deepest 15 mm`) and passes on
  change 1; in that filtered run the `seat view at 390` check fails on both builds because the check before it, which
  picks the Rovente, is filtered out (it passes in the group runs).
- The bar page (`npx vite build --config src/onfoot/vite.sportsbar.config.ts`, the start's and the final source, frozen
  copies): `tests/sportsbar.mjs --only=cars` **3 of 3** on both; `tests/sportsbar-s4.mjs --only=budgets --presets=low,hd`
  **16 of 16** on both (they run on the bar's default car, the GT; your Rovente or Vela E parked there was not measured).

## Changes

### 1. The Rovente from the seat: the hands clear of the door and the castings, the display wholly in view

The owner (2026-12-03, `owner-refs/images/rovente-2026-12-03/01-seat-hand-dash.webp`): "the hand still seems to be
warped into the car right there. and fix the digital dashboard as well too to fully show it accurately and not get
warped into the car".

- **Found** (`hands-probe.mjs` on the starting build, the Rovente at rest and turned 0.5, 0.8 and 1.05 rad both ways):
  - at rest the back of the left hand stood up to **15 mm** inside the door card (750 skin vertices in its armrest band,
    252 in its upper panel) and the watch 10.9 mm inside it and in the window switches: this car's rim is 0.39 m across
    at the grips (the loop's widest), where the hypercar's hands hold its rim at ten and two, so in the same tub (the
    door card's face 0.47 to 0.49 m off the centre line) the left hand met the door. Turned either way the left hand
    moves off the widest point and clears it;
  - at every angle both hands' fingertips stood **8.7 mm** inside the bronze castings (73 skin, 45 nail vertices), where
    each casting's outer corner (the pad's frame, the web, the tip) meets the rim under the hand: the fingers wrap round
    the rim's inner side behind the wheel's face, through the castings' backs;
  - the display (`window-probe.mjs`): the rim's flat carbon bar, 13.7 cm over the hub, crossed its top third (the speed)
    from the seat camera, the column's shroud hid its lower edge, and its left end ran about 3 cm into the door (the side
    glass, the corner shroud and the door's upper panel stood in front of it). The rim leaves a window about 22 by 6 cm
    on the display's plane under the bar.
- **Files.**
  - `src/preview/car-shape.ts` (`SCARLATTA`): `seatX` 0.245 (the hypercar's 0.27, which it inherited): its driver sits
    2.5 cm further in; the eye, the wheel, the hands, the display and both seats move with it, the door stays.
  - `src/preview/scarlatta-wheel.ts` `clearGrip()`: where each casting's outer corner meets the rim under a hand
    (|x| over 0.12 m, y from -0.05 to +0.035 m in the wheel's frame) the castings' backs are drawn up to 4.8 mm behind the
    wheel's face, so the fingertips pass behind them; their faces, what the seat sees, are as they were.
  - `src/preview/cockpit.ts` (the `scar` branch of the screen binnacle): the display, its bezel and its hood scaled into
    the rim's window (0.425 of the hypercar's: a 21 cm screen) and set 2.7 cm lower in its plane; its hood wraps both
    ends (no sweep across the dash, no right cheek); its plinth to match. The hypercar's lines are unchanged (its values
    pass through the same expressions untouched: its cockpit's hash is the same).
  - `tests/regression.mjs`: a new `scarlatta` check, the rim check widened to the rest of the cabin (the door, the dash,
    the column, the paddles, the castings and hub): no skin, nail, sleeve or watch vertex more than 1 mm inside any of
    them at 0, +-0.5 and +-1.05 rad. On the starting build it fails (`at 0 rad 2017 vertices of the hands are inside the
    cabin, the deepest 15 mm: {"skin in bronze":73,"skin in tan":750,"skin in white":252, ...}`); on this change it
    passes (0 inside at every angle; 3,980 vertices within 2 cm of the cabin at rest).
- **Measured.** `hands-probe.mjs`: inside at 0, +-0.5, +-0.8, +-1.05 rad: start 2,017 / 154 / 170 / 118 / 118 / 118 /
  118 (deepest 15 mm), after 0 at every angle. `window-probe.mjs` after: the display and its bezel (21.8 x 5.8 cm) wholly
  in the window, the bar over its top edge, the shroud under its foot, the rim's sides clear of its ends.
- **Pairs** (the seat by day; each image: at rest, turned left 0.8 rad, turned right 0.8 rad, the wheel held through
  the steering input): `rovente-seat-retro-phone`, `rovente-seat-ultra-phone` (390 x 844 at DPR 2),
  `rovente-seat-retro-desktop`, `rovente-seat-ultra-desktop` (1280 x 720), `rovente-seat-lhand-ultra-desktop` (the left
  hand at rest, 2x).
- **Cost.** The cockpit from the seat (`VIEW=seat cost.sh`): phone 64 calls / 120,049 triangles to 64 / 119,763; high
  64 / 252,307 to 64 / 252,031 (budget 90 / 350,000). The car at the chase camera unchanged (phone 33 / 117,267, high
  33 / 284,235). The game's frame from the seat: Retro Low 1280 x 720 342 / 608,018 to 342 / 607,718; Ultra 390 x 844
  749 / 3,877,853 to 748 / 3,877,253.
- **Geometry** (`geo.sh`): only the Rovente's outside (its seats' silhouettes move with the driver; same meshes and
  triangles: phone `d36dffff` to `94d1f2d5`, high `01f5a2f1` to `127c832b`) and cockpit (phone 48 / 52,293 `f96284ea`
  to 48 / 52,000 `2350d7cb`, high 48 / 83,394 `97c397ff` to 48 / 83,106 `d3dc3656`) change; every other car's outside
  and cockpit, the OC Hypercar's included, are as at the start.
- **Looks worse / left.** The display is less than half as wide as it was (21 cm, was 50): wholly readable, but small;
  where its left half was the dash's dark fascia shows. The HUD still keeps its own speed from this seat
  (`PlayerCar.clusterInView` names the bar crossing the display; not changed). Turned, the rim crosses the display as
  any rim does.
- **Considered, not built** (reasoned from the measurements, not tried): moving the hands up the rim to keep the
  castings whole (the fingers would need about 2.5 cm to clear the castings' corner, past the end of the section the
  hands are fitted to, at the shoulder); the display above the bar (from the eye it would have to stand over the dash
  top, into the view of the bonnet).

### 2. The Rovente's tail: a metal mesh rear grille, the engine cover's vents, six strakes

The owner (2026-12-03, `owner-refs/images/rovente-2026-12-03/02-chase-rear.webp`): "keep rendering this car too, so it
can show the metal rear grille and all the intricate details of a usual exotic hypercar". Our own design; the sheet's
rear kept (`owner-refs/images/rovente-2026-12-01/`): the plain red tail, the chevron lamps, the gold R, the black lower
with the twin oval tips.

- **Files.**
  - `src/preview/car-shape.ts` (`SCARLATTA`; new optional `ShapeParams` that only it sets, so every other car builds as
    before): `tailGrille` (a woven metal mesh across the black lower from 0.19 to 0.335 m, 1.32 m wide at its top,
    drawn in 8 cm at its foot, its corners rounded, in a metal frame 11 mm wide standing 16 mm out of the lower; the tips
    come through it, the reversing lamps sit on it); `deckMesh` (a vent either side of the black spine's middle on the
    engine cover, z 1.28 to 1.92 m); the diffuser's strakes six, not four.
  - `src/preview/car-body.ts`: the two blocks those build (`P.tailGrille`, `P.deckMesh`). The grille's frame is the
    mesh's own material mapped to a wire crossing (plain metal), so it is one draw call; the engine cover's vents are
    the dark hex mesh the car's flank intake already has (`scoopMesh`), in frames of the grille's metal.
  - `src/preview/car-tex.ts` `wireMeshMaps()` (new): round wires on two diagonals crossing in diamonds, woven, holes near
    black, drawn as colour (an alpha-cut mesh vanishes under the mips at a distance, as cars pass 1 found for the
    hypercar's). `src/preview/car-mats.ts` `metalMesh()` (new): satin titanium (`#aab0b8`, metal 0.9) over that map.
    `src/preview/car.ts`: the car's `grilleMesh` material when it has `tailGrille`.
- **Pairs** (the item 1 build before, this change after: the frames differ only by it): `rovente-chase-retro-day-phone`,
  `rovente-chase-retro-night-phone` (Retro Low, 390 x 844 at DPR 2, the car's region), `rovente-chase-ultra-day-desktop`,
  `rovente-chase-ultra-night-desktop` (Ultra, 1280 x 720, the car's region at 1.5x); and from the preview page (the
  starting source before), `rovente-tail-close` (the rear three-quarter, close) and `rovente-tail-chase-camera-zoom` (from
  the chase camera's place, zoomed in: the engine cover's vents and the grille).
- **Cost.** The car part at the chase camera (`cost.sh`): phone 33 calls / 117,267 triangles to 34 / 118,406; high
  33 / 284,235 to 34 / 285,374 (budget 60 / 300,000). The game's frame from the chase camera (calls / triangles, before
  to after): Retro Low 390 x 844 by day 348 / 600,518 to 349 / 601,657, at night 359 / 614,280 to 360 / 615,419; Ultra
  1280 x 720 by day 857 / 4,422,881 to 859 / 4,425,159 (+2: the shadow pass), at night 882 / 4,476,153 to 884 /
  4,478,431.
- **Geometry** (`geo.sh`): only the Rovente's outside: phone 31 meshes / 69,125 triangles (`94d1f2d5`) to 32 / 70,192
  (`f0f507ef`), high 31 / 157,361 (`127c832b`) to 32 / 158,428 (`7ce4d849`); every other car's outside and every cockpit
  as after change 1.
- **Looks worse / left.** On Retro Low the mesh reads as a flat grey band (Retro's poster colours; its frame lighter);
  close up the grille is the brightest metal on the car. Not done: a third brake lamp or a rain light (the sheet's rear
  has neither: its lamps are the owner's).

### 3. The Rovente's bonnet from the seat: one clean, shallow band, its middle low and broad

The owner's direction for the hypercar's hood from the seat (`owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`, with
`owner-refs/images/hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp` as the sightline), "apply the same principle
for the rovente": a shallow band just beyond the windscreen's base, the centre low and broad so the lane markings stay
clear, raised over each front wheel; the silhouette first; the car's own shapes from its sheet.

- **Found** (the seat frames of change 1): the bonnet's band read as a wave: the left pod up to the A-pillar, a dip, a
  hump in the middle, a dip, the right pod. The hump is the sheet's raised centre (`noseDome`) at its far end, 10 cm over
  the deck near the nose: from the driver's eye (1.02 m up) that end is the highest point of the bonnet's middle, about
  2.5 degrees over the deck without it. At the windscreen's foot on the left, the corner panel that closes the A-pillar's
  foot (`cornerShroud`, in the oxblood dash top) drew its folds as a crumpled lump beside the band.
- **Files.**
  - `src/preview/car-shape.ts` (`SCARLATTA.noseDome`): the raised centre about a third lower and broader (h 0.05 / 0.07 /
    0.055 / 0.025 / 0 at z -2.43 / -2.25 / -1.9 / -1.5 / -1.3; was 0.055 / 0.1 / 0.085 / 0.045 / 0 to -1.25; w 0.3 /
    0.42 / 0.5, was 0.24 / 0.32 / 0.42). From the seat the band's middle is one smooth, low line from pod to pod; from
    outside the raised centre between the pods is still there, a little lower and broader.
  - `src/preview/cockpit.ts`: the Rovente's corner panel in its headliner's near-black (`scar ? mats.head : mats.dashTop`),
    as the hypercar's dark suede, so the windscreen's base at the pillar reads as one dark corner.
  - The pods, the lamps, the paint and the cockpit camera are unchanged (paint not tuned this pass).
- **Pairs.** The seat at rest by day, the build of change 1 before (change 2 changes nothing seen from the seat: the tail
  and the engine cover are behind it) and this change after: `rovente-hood-seat-retro-phone`,
  `rovente-hood-seat-ultra-phone` (390 x 844, the windscreen's band), `rovente-hood-seat-retro-desktop`,
  `rovente-hood-seat-ultra-desktop` (1280 x 720, the band at 0.75x). Outside (the preview page, change 2's source before):
  `rovente-hood-outside-hero` (the front three-quarter), `rovente-hood-outside-front`. The garage stage at phone size:
  under Checks on the final build (`rovente-stage-phone`).
- **Cost.** No mesh or triangle added (the same meshes and triangles inside and out). The cockpit from the seat
  (`VIEW=seat cost.sh`, which draws the bonnet through the glass): phone 64 / 119,763 to 64 / 119,835, high 64 / 252,031
  to 64 / 252,103. The car at the chase camera as after change 2 (34 / 118,406; 34 / 285,374). The game's frame from the
  seat at rest (change 1's build to this one, changes 2 and 3 between them): Retro Low 1280 x 720 342 / 607,718 to 341 /
  607,142, 390 x 844 319 / 575,006 to 318 / 574,430; Ultra 1280 x 720 1,014 / 5,404,681 to 1,012 / 5,400,769, 390 x 844
  748 / 3,877,253 to 746 / 3,872,933.
- **Geometry** (`geo.sh`): the Rovente's outside phone `f0f507ef` to `252fe087`, high `7ce4d849` to `f1e95422` (same 32
  meshes and triangles); its cockpit phone `2350d7cb` to `2a515118`, high `d3dc3656` to `92d3e51f` (same 48 meshes and
  triangles: the cabin's parts fitted to the deck at the cowl follow it; with the old dome and the new corner panel the
  cockpit hashes `2350d7cb` / `d3dc3656`, so the panel's colour changes no geometry). Every other car as at the start.
- **Looks worse / left.** On Retro Low the dark corner panel is a flat black shape with a stepped inner edge (its outline,
  which the oxblood hid less); the left pod still rises steeply into the A-pillar from the seat (the pods are the sheet's).
  The paint's sky reflections were not tuned.

## Item 4: the Rossini GT, Folata, Tempesta and Vela E toward the OC Hypercar's finish

The owner (2026-12-03, `owner-refs/images/garage-wide-2026-12-03/`): "the oc hyper car looks wonderful ... but make sure
all the other cars are as HD as possible". The hypercar is the bar.

### The audit (ranked; the build after change 3)

The six on the real garage on a phone (393 x 852 at DPR 3, Retro Low, the governor at 0.5: cars pass 2's
`garage-shoot.mjs`) and the wide garage (1440 x 900); the four and the hypercar from the chase camera by day on Retro Low
and Ultra (cars pass 1's `frames.mjs`). Against the hypercar's carbon, LED lines, open intakes and fins:

1. **The Vela E's face on the stage is blank.** Its slim lamps lie on the fender tops, which the stage's camera sees
   nearly edge-on (cars pass 2 found the same for the GT and the Folata): at phone size its nose is white paint with two
   small dark boxes (the corner intakes) and no lamp at all.
2. **The cabin through the glass is black on the stage** for the four and the Rovente (tinted glass in a dark room; the
   stage builds the full cabin): the seats, the dash and the wheel are not there.
3. **The Vela E's tail from the chase camera** is a plain white panel with one thin red line (the others carry tips,
   a mesh and a diffuser; its EV has none).
4. The GT, the Folata and the Tempesta share a body (cars pass 2's faces set them apart from the front); their sides are
   plain paint against the hypercar's dark scoops (their own design: not changed).

### 4. The stage's cabin light: the seats and the dash through the glass

- **File.** `src/preview/reveal.ts` (the garage's stage): a warm point light (`#ffe4c4`, 3.4, reaching 1.3 m) under the
  roof between the seats, in the car's group, on the stage only, for every car but the OC Hypercar (its stage is the
  Founder Edition's reveal: kept as it is). It reaches the cabin's seats, dash and wheel; the paint and the glass face
  away from it. No car file is touched (the geometry hashes are as after change 3 by construction).
- **Measured** (the real garage on a phone, Retro Low, before and after: the stage's pixels more than 12 levels apart,
  of 525,798, and those pixels' value before and after): Rossini GT 3,870 (median 5 to 35), Folata 3,080 (3 to 28),
  Tempesta 3,847 (2 to 29), Vela E 4,223 (12 to 36), Rovente 2,590 (32 to 55), **OC Hypercar 0**. On the stage page at
  960 x 540 (phone quality) the changed pixels are the cabin through the side window and the windscreen, and a few on
  the far door mirror's housing (a first
  try reaching 2.2 m also lit the floor under the front wheel through the arch and the wheels' inner faces: dropped).
- **Pairs** (the real garage on a phone): `stage-cabin-light-phone` (the GT, the Folata, the Tempesta, the Vela E, the
  Rovente and the OC Hypercar, half size), `stage-cabin-light-phone-gt-close`, `stage-cabin-light-phone-vela-close` (the
  cabin, 1.6x).
- **Cost.** The stage's frame (the game's still): GT 31 calls / 61,648 triangles before and after; the OC Hypercar's
  33 / 74,157 before and after. One light in the stage's scene: its materials compile once with it when the stage is
  built (the stage renders only while it moves).
- **Looks worse / left.** Through the windscreen the dash stays dark (the light sits behind it); the cabin's stand-ins
  are simple shapes (seats, a dash slab, a wheel ring), which a brighter light would show as boxes.

### 5. The Vela E's own slim lamps, moved onto its front corners

- **Files.** `src/preview/car-shape.ts` (`VELA`): `headStyle` 'sail' (new, the Vela E's only) and `headBlocks` (cars pass
  2's lamps on the nose's front skin): on each front corner, over the corner intake, a slim gloss-black housing 33 by
  5.2 cm turned up 0.1 rad toward the outside, one long light guide along its top edge (11 to 15 mm wide) and five small
  matrix cells (17 mm) in a row under it: the old fender-top lamp's light guide and five cells, where the stage's camera
  and the road see them. A car with `headBlocks` builds no fender-top lamp, so its fender tops are plain paint.
  `src/preview/car-body.ts` `lampTex`: the 'sail' head map, a cool white light guide with a faint blue edge (the
  Folata's and the Tempesta's branch, its own colours). Its tail, wheels, name and badge are unchanged; PlayerCar's beams
  start from its first cell, as for the Folata's dot.
- **Pairs.** `vela-stage-phone` (the real garage on a phone, Retro Low; before: change 4's build), `vela-stage-phone-close`
  (1.6x), `vela-front` and `vela-front-night` (the preview page straight from the front, by day and at night with the
  headlamps at the game's night level; before: the starting source).
- **Cost.** The car part at the chase camera (`cost.sh`): phone 32 calls / 86,584 triangles to 32 / 87,788; high
  32 / 196,630 to 32 / 199,634 (budget 60 / 300,000). No new draw call (the housing joins the gloss trim, the lit parts
  the lamp mesh). The garage stage's frame with the Vela E: 32 calls / 57,956 triangles after.
- **Geometry** (`geo.sh`): only the Vela E's outside: phone 26 meshes / 53,016 triangles (`5fe1aa16`) to 26 / 54,220
  (`d05bbf03`), high 26 / 112,846 (`1ffb4b74`) to 26 / 115,850 (`9ab8af4b`); every other car's outside and every cockpit
  as after change 3.
- **Not measured:** the beams' start against the new lamps (cars pass 2's `lampcheck.mjs` was not run for the Vela E).

## The garage stage at phone size, the Rovente (start to final)

`rovente-stage-phone`: the real garage on a phone, Retro Low, the starting build and this pass (changes 1 to 3: its seats'
silhouettes moved in with the driver, the lower, broader raised centre; change 4: its cabin lit on the stage): 27,792 of
525,798 pixels more than 12 levels apart. The other cars' stage pairs are with changes 4 and 5.

## Geometry hashes (`geo.sh`: `src/preview/test-car-geo.ts`, meshes, triangles, a hash of every vertex and index)

The outside (`buildCar`) and, as `cockpit`, the interior the game builds from the seat. Start: `6264ea81`; final: this
branch after change 5 (`21334e58`).

| Car | Part | Quality | Start | Final | |
| --- | --- | --- | --- | --- | --- |
| Rossini GT | outside | phone / high | 26, 58,494, `1d6f06c4` / 26, 120,976, `8d309311` | same | same |
| Folata | outside | phone / high | 26, 56,670, `80b10306` / 26, 116,794, `e41e1a64` | same | same |
| Tempesta | outside | phone / high | 26, 59,935, `c0f543af` / 26, 122,791, `db08feb3` | same | same |
| Vela E | outside | phone / high | 26, 53,016, `5fe1aa16` / 26, 112,846, `1ffb4b74` | 26, 54,220, `d05bbf03` / 26, 115,850, `9ab8af4b` | change 5 |
| OC Hypercar | outside | phone / high | 33, 71,075, `ac4eaad0` / 33, 141,874, `ffbc8ac8` | same | same |
| Rovente | outside | phone / high | 31, 69,125, `d36dffff` / 31, 157,361, `01f5a2f1` | 32, 70,192, `252fe087` / 32, 158,428, `f1e95422` | changes 1, 2, 3 |
| Rossini GT | cockpit | phone / high | 47, 30,510, `db454ee8` / 47, 45,529, `6bb200dd` | same | same |
| Folata | cockpit | phone / high | 48, 31,886, `421bd6cd` / 48, 45,856, `2568353f` | same | same |
| Tempesta | cockpit | phone / high | 49, 31,542, `8325c3a2` / 49, 46,320, `7bc45340` | same | same |
| Vela E | cockpit | phone / high | 39, 26,522, `fbe73fa0` / 39, 40,089, `5688c72d` | same | same |
| OC Hypercar | cockpit | phone / high | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` | same | same |
| Rovente | cockpit | phone / high | 48, 52,293, `f96284ea` / 48, 83,394, `97c397ff` | 48, 52,000, `2a515118` / 48, 83,106, `92d3e51f` | changes 1, 3 |

The OC Hypercar's outside and cockpit are as at the start; so are the GT's, the Folata's and the Tempesta's, and the
Vela E's cockpit. Change 4 touches no car file.

## Tried and dropped

- The cabin light reaching 2.2 m (3.2, set 12 cm further back): it also lit the floor under the front wheel through the
  arch and the wheels' inner faces on the stage; 1.3 m reaches the cabin only. At 1.6 / 1.9 m the seats hardly showed.
- (Per change, above.)

## Left (ranked)

1. **The Rovente's display is small** (21 cm, was 50): wholly in view now, but the owner may want it larger; the only
   larger display wholly in view would stand over the rim's bar into the bonnet's view, or need a lower rim bar (the
   owner's wheel). The HUD still keeps its own speed from this seat (`PlayerCar.clusterInView`): with the display now
   whole it could drop it, as the hypercar's does.
2. **The OC Hypercar's left hand** (pass A's car, not changed here): `hands-probe.mjs` on the starting build found it 14.9
   mm inside its door's armrest band at 0.8 rad (478 skin vertices) and 5.5 mm at 1.05 rad, and up to 19.8 mm inside its
   rim's silver caps (17 to 35 skin vertices, by their own normals) at every angle measured; the same measurement as the
   new Rovente check (that run's version, before the window switches and bezels were taken as solids), for pass A.
3. **The Vela E's tail** from the chase camera is a plain white panel with one thin red line (the audit's third); not done.
4. **The Rovente from the seat on Retro**: the dark corner panel at the A-pillar's foot is a flat black shape with a
   stepped inner edge; the left pod rises steeply into the pillar (the sheet's pods).
5. The GT, the Folata and the Tempesta still share a body and plain flanks (their own design); the stage's cabin shows
   the cabin's simple stand-ins (seats, a dash slab, a wheel ring), dimly.
6. Not measured: the Vela E's beams against its new lamps (`lampcheck.mjs`); the paint's sky reflections on the
   Rovente's bonnet from the seat (not tuned).
