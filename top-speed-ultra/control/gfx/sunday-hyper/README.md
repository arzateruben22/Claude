# Sunday pass A: the OC Hypercar from the driver's seat (2026-12-06 PT)

Brief: `owner-refs/briefs/sunday-cars-2026-12-06.md` ("Pass A", "Both passes") and the owner's words in
`owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`. Pictures: `owner-refs/images/hypercar-hood-2026-12-03/`,
`hypercar-seat-2026-12-03/`, `garage-wide-2026-12-03/`. Branch `claude/sunday-hyper`, cut from `claude/pursuit-one` at
`6264ea81`. The OC Hypercar only; the Rovente and the other four cars are pass B's.

**Status: four changes made, checked and pushed (below), merged into `claude/pursuit-one` (9a058f51); then one repair
round on this branch, not merged: the hood from the seat again (4b) and the render group's ray probe (4c).**
`compare.jpg` (labelled) sets each after-frame beside the owner's picture it answers.

## Tools (this folder)

- `frames.mjs`: cars pass 1's `frames.mjs` with the wheel posed (the physics' steering angle held while the world is
  held: `--steer=straight,left,right`, 0.6 rad of wheel each way), Retro Low (`retro`) and Ultra (`ultra`), the seat,
  hood and chase cameras; 390 x 844 at DPR 2, Free Drive on the I-405 North at 40 m/s (90 mph), by day.
- `pair.py`, `sheet.py`: cars pass 1's, writing here.
- Used as they are: cars pass 1's `cost.sh`, cars pass 2's `garage-shoot.mjs`, `src/preview/test-car-geo.ts`
  (`&part=cockpit` for the interior).

## Changes

### 1. The wheel, rebuilt to the owner's render, no hub emblem (item 8)

The owner (2026-12-03): "replicate the new steering wheel reference image as well too, we can take off the sign n the
middle for now and we'll add a new one later" (`hypercar-hood-2026-12-03/01-wheel-reference.webp`).

- **Files.** `src/preview/cockpit.ts` (the hypercar's materials and its branch of the wheel), `src/preview/wheel-sport.ts`
  (the luxury wheel's functions, which only the hypercar builds: `addSportHub` `plain`, `addSportCentre` emblem
  `'plain'`, `addSportSpokes` upper `'silver'`, `hornMat`, the hypercar's right pad).
- **What, against the render:**
  - the rim's carbon a blue-grey twill (the tint from steel to a blue, the weft's tows lighter: 0x86a9e6, split 0.26);
  - the 12 o'clock marker 32 mm (25 before), light blue;
  - the end caps gloss white (polished silver before), 12.5 mm (9 before), still on the carbon's side, clear of the hands;
  - no lights on the rim at rest: the shift lights are hidden until lit (a dead front: the lens fully clear while dark,
    opaque while lit; drawn every frame either way, so no shader compiles mid-drive);
  - brushed silver upper spokes from the hub's upper flank up into the rim under each hand (where the brushed paddles
    behind the wheel showed through before), behind the gloss arm's face;
  - the bottom spoke dark grey satin (gloss black before) with its two light lines in a V (kept);
  - the hub a plain gloss-black cushion, pillowed, in a slim gloss frame with a dark parting line, and only the render's
    small horn mark low on it: the blade emblem, the chrome bezel, the hub's stitching and the ice light under the hub
    are off;
  - the switch panels as the render's: the left pad's direction arrows (kept), the right pad's phone / voice / menu
    (voice now a speech bubble, a microphone before), the knobs ringed in lit ice blue (the accent's material, which lit
    the strip under the hub before), the toggles (kept). The left knob still shows the handling profile and the right
    one the Thrust tank (the render's "100"): the game's own readouts.
- **Check changed.** `tests/regression.mjs` `steering wheel: each car's parts by name...`: the hypercar's hub is no longer
  asked for its stitching (`wheel-hub-stitch`): the render's hub has none. Every other part it names is still there (the
  badge is the horn mark, with its picture; the accent the knobs' rings, still #7cc8ff; the insert the bottom spoke).
- **Pairs** (`before-` / `after-`, the seat, 390 x 844 at DPR 2, by day; the starting build and this change alone):
  `wheel-seat-retro-straight`, `-retro-left`, `-retro-right`, `wheel-seat-ultra-straight`, `-ultra-left`,
  `-ultra-right`. `compare.jpg` row 1 sets the final build's beside the render.
- **Cost.** Under "Cost of the cockpit" (with change 2). The suite's wheel count: under Checks.

### 2. The white line along the rim's bottom turning left (item 6, first half)

The owner (`hypercar-seat-2026-12-03/seat-retro-steering-left.webp`): "fix the white line when serving left at the
bottom of the steering wheel".

- **Found** (from the seat on Retro Low, the wheel turned left 0.6 rad, parts and shader terms switched off one at a
  time in the game: scratch `diag/line-retro`): with the end caps hidden the line stays; with the rim carbon's hard
  specular spot off it goes, and the white streak on the top's carbon with it. It is Retro's hard sun spot
  (`render/style.ts` draws one on a material whose clear coat is over 0.3; the rim carbon's is 0.55): on a round tube a
  thin bright line along it wherever the tube faces the sun's half-angle, and the flat bottom turned left lies along it.
  Not a cap, a seam or the sleeve.
- **File.** `src/preview/cockpit.ts`: the rim's flat bottom is its own material (`carbonLow`, the rim carbon with its
  clear coat at 0.3), so Retro draws no spot on it and Ultra a calmer sheen there, as the render's satin bottom; the
  top keeps its gloss (the render shows a highlight there). Nothing in `style.ts` changes.
- **Measured** (Retro Low, the 780 x 1688 frame, near-white pixels (all channels over 200) in the box x 300-720,
  y 1150-1500, the right sleeve included): turned left 25,918 (change 1's build) to 22,271; straight 5,163 and turned
  right 2,596 on both.
- **Pairs** (change 1's build and this change): `line-seat-retro-left` (the fix), `-retro-right`, `-retro-straight`,
  `line-seat-ultra-left`, `-ultra-right`, `-ultra-straight` (Ultra had no white line; the bottom's sheen is calmer).

### 3. The cluster's speed digits at speed (item 6, second half)

- **What the owner's picture shows** (the same screenshot, at about 190 mph): the speed reads "19" and a white block,
  and the display's fixed parts (the MPH under the speed, the arc's ticks and numerals) are gone while the live ones
  (kW, TCS and ABS, the bars, the road's name) are there. The display (`src/preview/car-dash.ts` `hyperDash`) redrew by
  laying a base drawn once at load (its own canvas) over the last frame and drawing the live text on it. With that base
  blank, nothing clears: every speed shown piles on the last and the changing digits fill to a white block, the owner's
  picture. A browser can drop a 2D canvas's pixels (a lost and restored context, under memory pressure); that was not
  reproduced on a phone here, only simulated (below), so the cause on his iPhone is the likely one, not a measured one.
- **File.** `src/preview/car-dash.ts` `hyperDash`: the OC Hypercar's display (the ice palette) draws its base into the
  frame itself on every redraw (no cached canvas), so each redraw starts from the whole face. The Rovente's red display
  (the same painter) keeps its cached base: pass A changes the hypercar only (see "Left").
- **Check (new, `tests/regression.mjs`, render group):** `the OC Hypercar's cluster digits read the speed (64 and 190
  mph, after a climb through the speeds; again with its cached canvases blank)`. The car held, its speed set and the
  frame loop left to feed the cockpit; the figure is read from the display canvas's pixels (`clusterSpeedInPage`: each
  glyph matched against the ten digits drawn in the same font) after a climb of 52 to 64 and 178 to 190 mph, then the
  same with every canvas the display copies from read as blank (`drawImage` into the display's canvas draws nothing).
  Start build: the plain readings pass, the blank-cache ones fail (`with its cached canvases blank, 64 mph read as "?"
  (match 0.13, shown 64); with its cached canvases blank, 190 mph read as "?" (match 0.1, shown 190)`: one merged
  blob). This change: `64 mph read "64" (0.97/1), 190 mph read "190" (0.93/1/1), blank cache 64 mph read "64" (0.97/1),
  blank cache 190 mph read "190" (0.93/1/1)`.
- **Pairs** (the starting build and this change, Retro Low, the seat at 190 mph after a climb, with the display's cached
  canvases blank as above): `cluster-seat-190-blank-cache` (the owner's "19" and block, reproduced, and fixed),
  `cluster-canvas-190-blank-cache` (the display's canvas itself); `cluster-seat-190` (plain, the same on both);
  `cluster-seat-190-blank-cache-final` (the same, the final build: its wheel too).
- **Cost.** No geometry, no draw call. The display's redraw (its `update()` with the speed changing, 200 in a row, the
  canvas commands only; scratch `diag/cltime-*`): 0.058 ms (phone drawing) and 0.043 ms (high) on the start, 0.113 ms
  and 0.635 ms now; it redraws at most 8 times a second on phones (15 on High).

### 4. The hood from the driver's seat, to the owner's written direction (item 7)

The owner's words are in `owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`; the sightline guide is
`hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp`, the outside `garage-wide-2026-12-03/01-oc-hypercar-wide.webp`.
The cockpit camera is unchanged.

- **What the seat saw** (Retro Low and Ultra, the exterior's parts drawn in flat colours by name with the cabin hidden,
  scratch `diag/ids-w2*`): over the dash a thin band of the bonnet just ahead of the cowl; across its middle the black
  centre vent's well (its louvres and frame are outside-only since cars pass 1), the "black windshield base" that read
  as a dark jagged band; on the left hump the slot vent's dark well as a notch; the humps rising at both edges. The
  bonnet's centre falls away at about the same angle as the sightline over the dash (about 18 degrees down from the
  eye at the driver's x), so at the driver's x it shows as a band a few pixels tall from about 1.3 m ahead to the nose.
- **The reading taken.** The owner's direction and his guide both put one recessed vent just inside each front fender
  with the smooth silver between, and the brief reads the garage image that way; the car had one wide black vent across
  the bonnet's centre and a slot on each hump's slope. So, in the direction's order:
  - *silhouette*: the centre kept low and broad (the deck's centre curve is not touched, so the lane markings over it are
    as before); the front fenders 2 cm higher over each front wheel outboard of one soft crease along the front lid's
    shut line (a 7 cm rise), the lift full from z -1.42 to -1.7 m and fading to nothing at the nose (z -2.25) and at z
    -1.25 (so the cowl, the windscreen's foot and the cockpit fitted to them are exactly as they were: the cockpit's
    geometry hash below is the wheel changes' alone);
  - *vents*: one recessed vent just inside each front fender (x 0.16 to 0.40 m at its rear, narrowing toward the nose,
    z -1.9 to -1.35 m; outside, its five bold carbon slats and frame as the old centre vent's; from the seat its dark
    well), the smooth silver panel 0.32 m wide between them; the slots on the humps' slopes are gone (one vent a side).
    How much of each the driver sees is the geometry's: the right vent shows as a dark wedge beyond the dash, the left
    one, straight ahead of the driver, mostly under the dash line;
  - *paint*: not changed (Glacier Silver, its sky reflections show the curvature on Ultra; Retro draws its cel tones).
- **Files.** `src/preview/car-shape.ts` (the hypercar: `bonnetVents` the pair, `ventsQ` off, a new optional key
  `hyperHood`), `src/preview/car-body.ts` (`deck`: the lift outboard of the crease, read for `'oc-hyper'` only, since
  the Rovente spreads the hypercar's keys; the `bonnetVents` pair branch, which only the hypercar reaches, takes its
  satin wells, slats and taper; the centre rib only on a vent across the centre line).
- **Pairs** (`before-` / `after-`; the seat: the build with changes 1 to 3 and the final build; the outside: the
  starting build (the same exterior) or change 2's build and the final one): `hood-seat-retro-straight`, `-left`,
  `-right`, `hood-seat-ultra-straight`, `-left`, `-right`; outside: `hood-hoodcam-retro`, `hood-hoodcam-ultra` (the
  hood camera), `hood-chase-retro`, `hood-chase-ultra`, `hood-garage-wide` (the wide garage on a desktop, Ultra, as the
  owner's frame), `hood-garage-phone` (the garage on a phone, Retro).
- **Measured.** Pixels over 20 levels apart, before and after: the wide garage's stage 4,839 of 385,314; the phone
  garage's stage 7,388 of 525,798; the chase camera Retro 16,695 and Ultra 481 of 1,316,640 (traffic and the sky's
  bands included). The suite's hood checks (the bonnet's share of the frame from the seat): under Checks.
- **Cost.** The car at the chase camera (`cost.sh`): phone 34 calls / 120,021 triangles to 34 / 119,469, high
  34 / 258,915 to 34 / 258,363 (budget 60 / 300,000). The game's frame from the seat, Retro Low: 317 calls / 575,151
  triangles to 317 / 575,007.
- **Tried.** The same with the fenders 1.6 cm higher over a 12 cm rise (commit 9d921a5): the crease did not read in
  any frame; 2 cm over 7 cm (this).

### 4b. The hood from the seat, repair round (the coordinator's review of round 1)

The review, against `02-seat-freeway-sightline.webp`: in the guide the silver hood is a clear band beyond the black
windscreen base, about a quarter of the height from the dash top to the horizon, both recessed vents plainly visible
either side of a smooth centre panel, the fenders rising at the sides, the lanes over the centre; round 1 showed a thin
strip, the left vent under the dash line and the right one barely there. Merged first: `claude/pursuit-one` 9a058f51
(round 1 and the session's other work); "before" below is that merge's build, "after" this round's (`aaf328eb`).

- **Why round 1 read as a strip.** From the unchanged seat camera (the car's frame: eye (-0.27, 1.02, -0.12), looking
  21.6 degrees down, 92.4 degrees tall on the iPhone: the horizon at y 524 of the 1688-pixel frame) the dash's top edge
  sits at y 825 to 829 over the centre, and the bonnet's middle fell away toward the nose at about the sightline's own
  slope: its silver showed from y 771 to the dash there (18 % of the dash-to-horizon height, measured as below), and the
  vents, low on that slope, mostly under the dash line. The hood had to stand higher about 1.3 to 1.6 m ahead of the
  eye, where the bonnet's middle was about 0.54 m.
- **Silhouette.** The bonnet between the front lid's shut lines (less 6 cm, fading out over 10 cm, where the humps'
  inner slopes stand higher anyway) is raised to a deck rising toward the windscreen: from nothing at z -1.29 up a
  13 cm ramp to 0.655 m at z -1.42, 0.645 m at z -1.62, then easing back down to the old surface by z -2.2 (the nose,
  its lip and blades as they were), joined to the old surface by a soft maximum 4 cm wide, which leaves a soft knee
  where the deck meets each hump's slope. The cowl behind z -1.29, the windscreen's foot and the cockpit fitted to them
  are unchanged (the cockpit's hash below). Round 1's fenders, 2 cm higher over the wheels outboard of the crease, stay.
  The deck stays well under the humps' crests, so from the side it hides behind them.
- **Vents.** Their rear at the ramp by the cowl: z -1.88 to -1.34 (was -1.9 to -1.35 on the old, lower surface), x 0.16
  to 0.40 each side, six slats (five); they now lie up the ramp and over the deck's rear, facing the driver, so both read
  as dark recessed wells either side of the smooth centre panel (their louvres and frames stay outside-only, as since
  cars pass 1).
- **Paint.** No material change. The centre panel between the vents is crowned 1.8 cm (a soft ridge 15 cm each side of
  the centre line) so the sky's reflection shades across it on Ultra, and the knee into the humps catches it; Retro
  draws its cel tones. The paint is one material for the whole car, so a seat-only paint change would also change the
  outside the owner likes: not done.
- **Clean edges.** The skin has stations every 1.5 cm (phone) and 1 cm (high) up the ramp, and the hypercar's vent wells
  36 rows (12 before) and their frames 24 points a side (8), so the skin's facets stay under the wells on the ramp; a
  build without them showed white shards of skin through both vents.
- **Files.** `src/preview/car-shape.ts` (the hypercar: `hyperHood.deck`, the vents' z and slats), `src/preview/car-body.ts`
  (`deckLift` in `deck`, read for `'oc-hyper'` only; the ramp's stations in `buildBody`; the hypercar's vent wells'
  resolution in `topVent`).
- **Measured** (Retro Low, wheel straight, the 780 x 1688 frame; per column the first row from the top that leaves the
  road's colour and the first row under it that is the dash's dark, as a share of the dash's row less the horizon's):
  the centre panel's columns x 470 and 560: 17.9 % and 18.4 % before, 32.2 % and 34.1 % after; left of the driver,
  x 300: 17.3 % to 25.2 %. The guide's centre column the same way, its horizon read by eye: about 26 to 28 %. The suite's
  iPhone hood check: under "Checks, repair round". Outside, pixels over 20 levels apart before and after: the wide
  garage's stage 3,286 of 385,314, the phone garage's 5,169 of 525,798, the chase camera Retro 2,781 and Ultra 747 of
  1,316,640.
- **What changed outside, plainly.** The bonnet is fuller: its middle stands up to about 13 cm higher just ahead of the
  windscreen (on the centre line at z -1.42, about 0.54 m before and 0.67 m now with the crown, from the shape's curves;
  about 5 cm higher 0.3 m out), a deck between the humps where there was a deep hollow, sloping down to the nose as
  before; the two vents keep nearly the same span but sit on the deck's rear and its ramp; from the front
  three-quarter (the garage) both vents now show and the bonnet reads as a raised panel between the fenders rather
  than a sunken channel. From the side and from behind it is all but unchanged (the deck hides behind the humps). The
  nose, lip, blades, splitter and face are as they were.
- **Pairs** (`before-` / `after-`: the merged start's build and this round's): the seat `hood2-seat-retro-straight`,
  `-left`, `-right`, `hood2-seat-ultra-straight`, `-left`, `-right`; outside `hood2-garage-wide`, `hood2-garage-phone`,
  `hood2-chase-retro`, `hood2-chase-ultra`, `hood2-hoodcam-retro`, `hood2-hoodcam-ultra`. `hood2-vs-guide.jpg`: the
  six seat frames beside the owner's guide; `compare.jpg` rebuilt from this round's frames (rows 4 and 5 the hood).
- **Cost.** The car at the chase camera (`cost.sh`): phone 34 calls / 119,469 triangles to 34 / 124,813, high
  34 / 258,363 to 34 / 268,587 (budget 60 / 300,000): the ramp's stations and the finer wells. The game's frame from the
  seat: Retro Low 317 calls / 575,007 triangles to 317 / 579,519; Ultra 745 / 3,800,179 to 745 / 3,818,963.
  (`VIEW=seat cost.sh` builds the preview's cockpit with its own outside body, so it moved too: phone 68 / 116,708 to
  68 / 120,260, high 68 / 206,103 to 68 / 214,535; the game's cockpit, built without that body, is unchanged.)
- **Geometry hashes** (the merged start 9a058f51 and this round, `test-car-geo.ts`): the hypercar's exterior phone
  33 / 70,523 `1b09ebac` to 33 / 74,091 `56e9e44f`, high 33 / 141,322 `7ef8964c` to 33 / 147,330 `c9b4af2f`; its cockpit
  unchanged (56 / 54,525 `f69833bf`, 56 / 73,742 `86920c95`); every other car's exterior and cockpit unchanged (the
  values in the table below).
- **Tried.** The deck at 0.70 / 0.69 m with the vents z -1.75 to -1.33 and no crown: from the front three-quarter the
  vents nearly hidden at the deck's rear (preview renders). At 0.685 / 0.675 with the crown and the vents to z -1.88:
  white shards of skin through the vents on the ramp (fixed by the stations and wells above), then clean, but the band
  37 to 39 % of the dash-to-horizon height at the centre panel, over the guide's; 3 cm lower (this) gives 32 to 34 %
  with both vents still plain.

- **Checks, repair round** (frozen copies of the merged start's build, 9a058f51, and this round's, `aaf328eb`, one
  `data-build="owner-test"` mark in each `artifact.html`; this branch's suite as it stood before 4c on both):
  - `npx tsc --noEmit` and `-p tsconfig.game.json`: clean on both.
  - `--only=boot,render`: start **42/43**, final **43/43**. The start's one failure: `Retro seat view, every car: the
    cabin and arms cast no hard shadow (back on standard); the shadow box on the light's texel grid; no near-coplanar
    cabin layers within 0.1 mm (ray probe)  Retro seat view: oc-hyper:
    {"cast":0,"cabin":63,"rays":3615,"fights":4,"layers":[["alcW|interior",3]],"seams":1}` (the coordinator's group-run
    failure; on the final it passed in this run, 0 layers, 2 seams in 3,668 rays: see 4c).
  - `--only=phone '--check=hood from the seat|steering wheel|forearms'`: start **5/5**, final **5/5**. The bonnet's
    share of the iPhone seat frame 2.4 % to 3.7 % (95 mph both, 81 rows from 39.4 % down, the floor 1.4 %); the
    hypercar's wheel 23 meshes, 12,510 triangles on both; the arms' least clearance over its centre at full lock 81.8 /
    83.2 mm on both; the forearms check the same on both (the left hand 73.2 % / 76.3 % seen at 0.65 / 0.89 rad, the
    floor 70 %).

### 4c. The render group's ray probe on the hypercar (repair round, second item)

The coordinator: in group runs only, `Retro seat view, every car ... no near-coplanar cabin layers within 0.1 mm (ray
probe)` failed on the hypercar, `oc-hyper: {"cast":0,"cabin":63,"rays":3616,"fights":3,"layers":[["alcW|interior",3]],"seams":0}`;
it failed the same way on this round's merged start in `--only=boot,render` (above) and passed on `aaf328eb` in the
same run.

- **What the two layers are.** `alcW` is the real rim's leather grips. `interior` is not the cockpit: it is the
  exterior's dark cabin silhouette (`car-body.ts`: a dash block, a console, the bulkhead, a seat block and a wheel ring,
  `TorusGeometry(0.178, 0.022, 8, 32)` at the wheel's place, which does not turn with the wheel), one of PlayerCar's
  `OUTSIDE_ONLY` parts. Game's draw hides those before every frame from the seat (`setOutsideView(!seat)`); a rebuild
  (`configure`) makes them anew, visible, and the probe raycast straight after its rebuild, before any frame. So it
  tested a ring and a block the seat never draws: **a test artefact**, and the fix is in the probe, not the cabin.
- **Which state.** Whether the silhouette lies within 0.1 mm of a cabin layer on 3 or more of the probe's 6,600 rays
  depends on where the rays land, and that is what the checks before leave: a rebuild keeps the drawn wheel's angle,
  and `updateCamera(0)` keeps the head's sway (`Game.head`, damped toward the last frames' acceleration, up to 4 cm
  across and 3.5 cm along) and the last frame's field of view (the speed widens it up to 4 degrees). Measured with the
  old setup (the silhouette visible), the hypercar on Retro Low, wheel straight unless given:
  - the wheel (phone viewport): 0 pairs at 0 and ±0.01 rad; `alcW|interior` 3 at 0.02 rad (a failure); 1 or 2 of
    `alcW|interior` or `carbon|interior` at -0.02, ±0.03, ±0.05 and ±0.3 rad, 0 at ±0.1;
  - the camera (1280 x 720, the suite's viewport): `band|interior` (the silhouette's dash block on the fascia's carbon
    band) 10 rays with the head exactly centred, 0 with it where the diagnostic's own frames had left it (0.6 mm left,
    0.9 mm back); with the head 3.5 cm forward, `carbon|interior` 11 more; with the field of view 4 degrees wider, 0.
    A sub-millimetre difference in the head's place moves one row of rays on or off the band.
  The four `--only=render` runs below left the wheel straight (0.000 rad at the probe), so in group runs the camera's
  state is the likelier one; which exact head place the coordinator's four runs had is not known (the old check did not
  report it).
- **The probe's fix** (`tests/regression.mjs`): after each car's rebuild it calls `c.setOutsideView(false)` (what
  Game's draw does before every seat frame) and holds the drawn wheel straight, and its line now says what the checks
  before had left (`the checks before left it at ... rad`). With the silhouette hidden, the same eleven camera states
  above give 0 pairs each. The other cars' one-ray seams went too (1 each on the Brio, the Corsa and the Vela E in the
  `aaf328eb` group run, 0 in all four runs below; not traced to a part).
- **A real layer found on the way, fixed.** Sweeping the wheel from -1 to 1 rad in 0.1 steps in the seat's own state
  found the hypercar's bottom spoke (`hubCarbon`, `wheel-hub-insert`) and the hub's gloss surround (`gloss`) with their
  faces at the same z -0.004 in the wheel's frame, 0 mm apart over a band about 3 mm tall along the hub's bottom edge
  (hits at y -45.6 to -47 mm, x -33 to +32 mm): 1 or 2 rays at most angles, 3 at 0.5 rad (a failure, and a possible
  flicker along the hub's foot when turning). The spoke's face is now 0.6 mm behind the surround's
  (`wheel-sport.ts` `addSportSpokes`, the `lower: 'carbon'` branch, the hypercar's alone). After: 0 pairs at every step
  from -1 to 1 rad except `alcW|rimCap` 1 ray at ±1 rad (where the white end cap meets the grip at the rim's bottom
  corners, 0.06 to 0.09 mm: a seam, under the 3-ray floor; left).
- **Cost:** none (the hypercar's cockpit 56 meshes, 54,525 / 73,742 triangles, as before). **Hashes** (`test-car-geo.ts`,
  `aaf328eb` to `ac746589`): the hypercar's cockpit phone `f69833bf` to `2504cf6b`, high `86920c95` to `89c63869`; its
  exterior unchanged (`56e9e44f`, `c9b4af2f`); every other car's exterior and cockpit unchanged.
- **Proof** (the build of `ac746589`, one owner-test mark; tsc clean on both configs): `--only=render` four times in a
  row, finishing at 7:58, 8:13, 8:38 and 8:54 PM PT (another session's browser job, `tests/sportsbar.mjs`, was running
  on the same 4 cores during runs 1 and 2 at least):
  - run 1 **24/25**: `the Founder Edition's lights wake on the start line: dark, a 1.2 s sweep, then steady; only its
    own lights take part; at once with reduced motion  the sweep's progress frame by frame: 0.65, 0.67, 0.68, 0.7, 0.71,
    0.72, 0.74, 0.75, 0.77, 0.78, 0.8, 0.81, 0.83, 0.84, 0.86, 0.87, 0.89, 0.9, 0.92, 0.93, 0.94, 0.96, 0.97, 0.99, 1,
    1.02, 1.03, 1.05, 1.06, 1.08, 1.09, 9` (its first sampled frame came 0.65 of the way into the 1.2 s sweep: a
    timed check, a late first frame);
  - run 2 **24/25**: `OC Hypercar: seat, beams from the blades, brake bar and haze, turn signals, reversing lamps (M2)
    reversing (lamps on, no signal): {"gear":-1,"vx":3.537111899894593,"on":true,"signal":1}` (the right turn's signal
    still on when reversing; this check runs before the probe and reads no wheel geometry);
  - runs 3 and 4 **25/25**.
  The probe passed in all four: the hypercar 0 layers, 0 seams in 3,662 / 3,663 rays, every car 0 seams, the wheel left
  at 0.000 rad. Neither other failure recurred in the next runs; both passed in this round's two `boot,render` runs.
  `--only=phone '--check=hood from the seat|steering wheel|forearms'` on this build: **5/5**, the same figures as above.

## Cost of the cockpit (changes 1 and 2 together)

`VIEW=seat cost.sh` (the cockpit from the seat; budget 90 calls / 350,000 triangles): phone 71 calls / 118,122
triangles to 68 / 116,708; high 71 / 209,321 to 68 / 206,103. The game's frame from the seat on Retro Low, wheel
straight, at each build: start 318 / 575,175; change 1 316 / 575,151; change 2 317 / 575,151 (the bottom's own carbon);
change 3 none (a canvas); change 4 317 / 575,007.

## Geometry hashes (`src/preview/test-car-geo.ts`: meshes, triangles, a hash of every vertex and index)

The exterior (`buildCar`) and, with `&part=cockpit`, the interior the game builds from the seat. Start `6264ea81`
(`git archive`), final the branch's last code commit (`c678b67d`).

| Car | Part | Start, phone | Start, high | Final, phone | Final, high |
| --- | --- | --- | --- | --- | --- |
| Rossini GT | outside | 26, 58,494, `1d6f06c4` | 26, 120,976, `8d309311` | same | same |
| Folata | outside | 26, 56,670, `80b10306` | 26, 116,794, `e41e1a64` | same | same |
| Tempesta | outside | 26, 59,935, `c0f543af` | 26, 122,791, `db08feb3` | same | same |
| Vela E | outside | 26, 53,016, `5fe1aa16` | 26, 112,846, `1ffb4b74` | same | same |
| OC Hypercar | outside | 33, 71,075, `ac4eaad0` | 33, 141,874, `ffbc8ac8` | 33, 70,523, `1b09ebac` | 33, 141,322, `7ef8964c` |
| Rovente | outside | 31, 69,125, `d36dffff` | 31, 157,361, `01f5a2f1` | same | same |
| Rossini GT | cockpit | 47, 30,510, `db454ee8` | 47, 45,529, `6bb200dd` | same | same |
| Folata | cockpit | 48, 31,886, `421bd6cd` | 48, 45,856, `2568353f` | same | same |
| Tempesta | cockpit | 49, 31,542, `8325c3a2` | 49, 46,320, `7bc45340` | same | same |
| Vela E | cockpit | 39, 26,522, `fbe73fa0` | 39, 40,089, `5688c72d` | same | same |
| OC Hypercar | cockpit | 57, 54,549, `d22af799` | 57, 73,686, `d486d10c` | 56, 54,525, `f69833bf` | 56, 73,742, `86920c95` |
| Rovente | cockpit | 48, 52,293, `f96284ea` | 48, 83,394, `97c397ff` | same | same |

The hypercar's cockpit hash after change 2 (before the hood) was already `f69833bf` / `86920c95`: the hood leaves the
cockpit as it was.

## Checks

Frozen copies: the starting build (`6264ea81`) and the final build (`c678b67d`, one `data-build="owner-test"` mark in
its `artifact.html`); `tests/regression.mjs` from this branch on both (so the start runs the new cluster check too).

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean on the starting source and on the final tree.
- `--only=boot,render,scarlatta,store-founders,progression`: start **77/78**, final **78/78**. The start's one failure
  is the new check, as it should be: `the OC Hypercar's cluster digits read the speed (64 and 190 mph, after a climb
  through the speeds; again with its cached canvases blank)  with its cached canvases blank, 64 mph read as "?" (match
  0.13, shown 64); with its cached canvases blank, 190 mph read as "?" (match 0.1, shown 190)`. Without it, 77/77 on
  both. `Retro seat view, every car ... ray probe` passed in the group run on both.
- `--only=phone '--check=garage|Founder Edition card|steering wheel|forearms'`: start **6/6**, final **6/6**. The
  hypercar's wheel 24 meshes, 12,534 triangles to 23 meshes, 12,510 (the check's budget 14,773); at full lock the
  arms' least clearance over its centre 80.9 to 81.8 mm. The forearms check: the left hand seen 75.3 % / 78.8 % (wheel
  0.65 / 0.89 rad one way) to 73.3 % / 76.4 % (its floor 70 %: the silver spokes hide a little more of the left
  fingers), the other way 97.5 % / 98.7 % on both; the forearms 99.6 % and over on both.
- `--only=phone '--check=hood from the seat|seat view on a phone sideways'` (the hood's own checks): start **3/3**,
  final **3/3**. The bonnet's share of the frame from the seat on an iPhone 2.3 % (95 mph) to 2.4 % (98 mph); sideways
  852 x 393 1.9 % (136 mph) to 2.1 % (138 mph); 1280 x 720 2.4 % (110 mph) to 2.5 % (124 mph) (the suite's own speeds,
  which differ between the runs).
- Geometry hashes: above. The known `sleeves from the seat on a phone` failure was not run (not in these filters).

## Looks worse (or different)

- On Retro Low the rim's carbon reads a brighter royal blue than the render's navy twill (Ultra reads close to it).
- The silver spokes hide a little more of the left hand in the forearms check's turns (at 0.65 rad 73.3 % seen, was
  75.3 %; at 0.89 rad 76.4 %, was 78.8 %; the floor 70 %).
- The outside hood is not the garage's as it was: two vents where one wide one stood, no slots on the humps, the fenders
  2 cm higher outboard of a crease (round 1), and since the repair round a raised deck between the humps up to about
  13 cm higher just ahead of the windscreen, so the bonnet reads fuller and less sunken (`hood2-garage-wide`,
  `hood2-hoodcam-*`).
- The shift lights, when lit, sit over the carbon as before; at rest there is nothing on the rim (by design).

## Tried and dropped

- The wheel: none beyond what is above (one build, then the bottom's own carbon for change 2).
- The white line: the rim carbon's clear coat lowered on the top as well (the top keeps the render's highlight; not
  built).
- The hood, round 1: two other readings, not built: the centre vent kept and split by a wide silver spine (the slots
  would have stayed, two vents a side from the seat); the centre vent removed and the slots kept as "the vents inside
  each fender". Round 1 kept the bonnet's centre low (the owner's words; M1b's repair had lowered it for the hero
  view); the repair round raised it (4b) to make the band the guide shows, the cowl and cockpit untouched.
- The hood, repair round: see 4b's "Tried".

## Left

1. **The Rovente's red cluster and the Vela E's display** draw from a cached base canvas the same way
   (`car-dash.ts` `hyperDash(q, 'red')`, `velaDash`): the same fault would garble them; the same change fixes them (the
   hypercar's branch, `base` null, for every palette; `velaDash` likewise). Not done: pass A changes the hypercar only.
2. **The cluster fault on the iPhone** was not reproduced on a phone here, only simulated (a blank cached canvas); the
   fix removes the cached canvas the fault needs, and the new check holds the display to its speed either way.
3. **The outside hood changed** (two vents for one, the slots gone, the fenders 2 cm higher outboard of a crease, the
   raised deck): the owner should judge `before-/after-hood2-garage-wide.jpg` against his garage picture.
4. **The hood from the seat** is now a band with both vents (4b), about a third of the dash-to-horizon height at the
   centre panel (the guide's about a quarter); the vents read as flat dark wells (their louvres are outside-only), where
   the guide shows a mesh inside; the paint is unchanged (one material for the whole car).
5. **The wheel:** the paddles (fixed to the column) show beside the silver spokes when the wheel turns; the left knob
   shows the handling profile (the render's is blank; the suite checks it); a new hub emblem waits for the owner.
6. **The cabin silhouette seen from outside.** The exterior's dark silhouette (its wheel ring, its dash block) and the
   real cockpit both stay in the scene from outside (nothing I found hides the cockpit there), behind the tinted glass;
   where they lie within 0.1 mm (4c) they could flicker from the chase camera. Not measured from outside. If it shows,
   the hypercar's silhouette pieces that the full cockpit covers could be left out.
7. **The probe holds the wheel straight**, so it no longer samples turned wheels; the one-time sweep in 4c (-1 to 1 rad)
   found the hub's band (fixed) and the end caps' one-ray seam at ±1 rad (left).
8. **Two other checks failed once each** in the four render runs (4c: the Founder Edition's wake, a late first frame;
   the M2 reversing step's signal) and passed in the other runs; not investigated (outside this item).
