# Sunday pass A: the OC Hypercar from the driver's seat (2026-12-06 PT)

Brief: `owner-refs/briefs/sunday-cars-2026-12-06.md` ("Pass A", "Both passes") and the owner's words in
`owner-refs/briefs/hypercar-hood-seat-2026-12-03.md`. Pictures: `owner-refs/images/hypercar-hood-2026-12-03/`,
`hypercar-seat-2026-12-03/`, `garage-wide-2026-12-03/`. Branch `claude/sunday-hyper`, cut from `claude/pursuit-one` at
`6264ea81`. The OC Hypercar only; the Rovente and the other four cars are pass B's.

**Status: four changes made, checked and pushed (below); not merged.** `compare.jpg` (labelled) sets each after-frame
beside the owner's picture it answers.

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
  2 cm higher outboard of a crease (`hood-garage-wide`, `hood-hoodcam-*`).
- The shift lights, when lit, sit over the carbon as before; at rest there is nothing on the rim (by design).

## Tried and dropped

- The wheel: none beyond what is above (one build, then the bottom's own carbon for change 2).
- The white line: the rim carbon's clear coat lowered on the top as well (the top keeps the render's highlight; not
  built).
- The hood: two other readings, not built: the centre vent kept and split by a wide silver spine (the slots would have
  stayed, two vents a side from the seat); the centre vent removed and the slots kept as "the vents inside each
  fender" (the bonnet's bold black vent, the garage's main hood feature, gone). Raising the bonnet's centre so more of
  it shows from the seat: not done (the owner: keep the centre low; M1b's repair lowered it for the hero view; it would
  move the windscreen's foot and the cockpit with it).

## Left

1. **The Rovente's red cluster and the Vela E's display** draw from a cached base canvas the same way
   (`car-dash.ts` `hyperDash(q, 'red')`, `velaDash`): the same fault would garble them; the same change fixes them (the
   hypercar's branch, `base` null, for every palette; `velaDash` likewise). Not done: pass A changes the hypercar only.
2. **The cluster fault on the iPhone** was not reproduced on a phone here, only simulated (a blank cached canvas); the
   fix removes the cached canvas the fault needs, and the new check holds the display to its speed either way.
3. **The outside hood changed** (the centre vent is two vents, the slots are gone, the fenders 2 cm higher outboard of a
   crease): the owner should judge `before-/after-hood-garage-wide.jpg` against his garage picture.
4. **The hood band from the seat is still thin**: the bonnet's centre falls away at about the sightline's angle; the left
   vent lies mostly under the dash line from the driver's eye.
5. **The wheel:** the paddles (fixed to the column) show beside the silver spokes when the wheel turns; the left knob
   shows the handling profile (the render's is blank; the suite checks it); a new hub emblem waits for the owner.
