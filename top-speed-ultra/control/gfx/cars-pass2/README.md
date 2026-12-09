# Cars graphics pass 2: the cars on display (2026-12-02 PT)

Brief: `owner-refs/briefs/cars-display-2026-12-02.md`. The owner (2026-12-02 morning, `owner-refs/DECISIONS.md` "The cars
after the night's passes"): "I just need carbon fiber at the bottom of the steering wheel like the flat part, not the
connecting part" (`owner-refs/images/hypercar-wheel-2026-12-02/wheel-preview-v10.webp`), "yes change it" (different
headlights for the GT and the Folata), the Folata's wheels "whichever one you think looks best", and "keep rdneidng the
cars on display to make them look better". Branch `claude/gfx-cars-2`, cut from `claude/pursuit-one` at `c8529833` (v42).

**Status: five changes made and pushed (items 1 and 2, item 3 kept as it is, two stage changes for item 4); the checks
on the final build are under "Checks on the final build".** `compare.jpg` (labelled) leads with the wheel beside the
owner's screenshot, then the three faces at garage size and from the front, then the six on the display, phone and wide.

## Tools

- `pair.py`, `sheet.py` (copies of cars pass 1's, writing here): the JPEG pairs and labelled sheets.
- Cars pass 1's `frames.mjs` (seat, chase, garage frames from a game build) and `cost.sh` (the car part's own draw calls
  and triangles, `src/preview/test-car.ts`, phone and high quality), run as they are.
- `src/preview/test-car-geo.ts` now also takes `&part=cockpit` (the interior the game builds from the seat, its steering
  wheel included), so a cockpit change can be shown to leave the other cars' interiors exactly as they were.
- `garage-shoot.mjs`: the real garage on a phone, a copy of the session's `stage/shoot.mjs` (393 x 852, DPR 3,
  `?device=phone`, owner mode, the governor held at 0.5), with `--wide` for the wide garage (1440 x 900) and `--out=`; it
  now also settles on a car whose card shows a still made while it was a neighbour (the stage not built), where the
  original waited 15 minutes.
  `node garage-shoot.mjs <dir with top-speed-ultra.html> <tag> <cars,comma,separated> <retro|ultra> [--wide] [--out=dir]`
- `lampcheck.mjs`: the player's car's headlamps in a game build (the lamp level by day and at night, the beams, how far
  the right beam starts from the nearest lamp vertex), after the suite's Rovente check, for any car.
- `vstats.py`, `bbox.py`: the car's pixels on the stage page (`src/preview/test-reveal.ts`, now with `&nocar=1`, the stage
  without its car): their value and saturation; the car's box as shares of the card.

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

### 2. The Folata's and the Tempesta's own headlamps (the three Rossini-family faces)

The owner: "yes change it" (different headlights for the GT and the Folata). At the garage stage's size the GT and the
Folata read as one car in two colours, and the Tempesta had the GT's twin lamps: all three had a lamp patch laid on the
fender top just behind the nose, which the stage's hero camera (1.1 m up, 9 m off, front left) sees almost edge-on, so
whatever was drawn in it (twin projectors, a round one) was a sliver at phone size.

- **The new faces (our own designs).** Both move the light down onto the nose's front corners, which face the hero camera
  and the front:
  - **Folata, 'gust'.** On each front corner, under the fender's lip, a gloss-black capsule turned up toward the outside;
    at its inner end a round lit lens, and from it a lit streak running out and up round the corner, thinning as it goes
    (a gust carrying the light away). One dot and one tapering streak a side.
  - **Tempesta, 'bolt'.** Over each corner intake a slim, angular, leaning gloss-black housing holding one lit stroke that
    starts thin at the inner end, runs out, cuts back and down, and runs out again, thickening to the corner: a
    lightning strike (the storm).
  - **Rossini GT**: unchanged (its twin projectors under the L light guide on the fender tops). Names, ids and the round
    "R" badge unchanged.
- **Files.** `src/preview/car-body.ts`: the `headBlocks` lamps (the Rovente's dark housing on the skin seen from the
  front, with lit blocks) take three optional fields, `tilt` (the housing turned, its outer end up), `dots` (round lit
  lenses) and `strokes` (lit ribbons along a polyline, tapering, mitred at the bends), all laid 3 mm over the housing on
  the front skin in the lamp material; PlayerCar's beams start from the first block, dot or stroke. `lampTex` has two
  new head maps, `gust` (a cool ice-white light guide) and `bolt` (plain white): a core band along each dot's or stroke's
  middle, dimmer to its edges. `src/preview/car-shape.ts`: `HeadStyle` (the union, now with 'gust' and 'bolt'); the
  Folata (`BRIO`) and the Tempesta (`CORSA`) take their `headBlocks` and styles; the OC Hypercar and the unbuilt Scarlatta
  Crimson (both spread from `CORSA`) set `headBlocks: undefined` so they build exactly as before. A car with `headBlocks`
  builds no fender-top patch (as the Rovente), so the Folata's and the Tempesta's fender tops are plain paint now.
- **Night.** The new lamps are the car's `lamp` material, which PlayerCar raises at night as before: measured in the
  game (a script after the suite's Rovente check, `scratchpad lampcheck.mjs`), the level 2.4 by day and 5.4 at night,
  beams on, colour `#fff4e6`, for all three; the right beam now starts 3.0 cm from the Folata's lamp vertices (25.6 cm
  before: the fixed lamp point) and 3.5 cm from the Tempesta's (5.7 cm); the GT's as before (11.1 cm, the fixed point).
- **Pairs.** `family-stage-phone` (the three on the real garage on a phone: 393 x 852 at DPR 3, Retro Low, the governor
  at 0.5; the stage crop, the GT, the Folata, the Tempesta), `folata-stage-phone`, `tempesta-stage-phone` (each at full
  size), `family-front` and `family-front-night` (straight from the front, `test-car.ts view=front`, by day and at night
  with the headlamps on), `folata-close`, `tempesta-close` (a close front three-quarter). On the stage the GT's frame is
  unchanged to the pixel (0 pixels over 20 levels apart); the Folata's differs in 2,393 and the Tempesta's in 2,845 of
  525,798 (their lamps).
- **Cost** (the car part at the chase camera, `cost.sh`; budget 60 calls / 300,000 triangles): Folata phone 32 calls /
  95,206 triangles to 32 / 95,534, high 32 / 207,898 to 32 / 209,330; Tempesta phone 31 / 102,681 to 31 / 102,837, high
  31 / 221,057 to 31 / 222,209; Rossini GT unchanged (32 / 96,894, 32 / 213,282). No new draw call: the housings join the
  car's gloss-black trim and the lit parts its lamp mesh.
- **Geometry.** The Folata's and the Tempesta's exterior hashes change (table below); every other car's exterior and
  every cockpit are as after change 1.
- **Not done.** No regression check of their own yet (the suite's Rovente check measures its blocks' beam; the same
  numbers for these two are in this note).

### 3. The Folata's wheels: gloss white stays

The owner left it to us ("whichever one you think looks best"). Kept as cars pass 1 made them: on the stage they are what
sets the Folata apart from the side and the rear three-quarter, where its new lamps don't show. No change.

## Item 4: the six on the garage display

### The audit (ranked; after changes 1 and 2)

The six on the real garage: a phone (393 x 852 at DPR 3, Retro Low, so the stage builds its phone quality, the governor
held at 0.5) and the wide garage (1440 x 900, Ultra, the stage's high quality); `before-stage-env-phone.jpg` and
`before-stage-env-wide.jpg` are those frames. Measured on the stage page (`test-reveal.ts`, 16:9 at 960 x 540, phone
quality; the car's pixels found against the same stage without the car, `&nocar=1`, new): the value (the brightest
channel) of the car's pixels.

1. **Paint and panel shading: the flanks read as dark slabs.** The side the hero camera sees mirrors the room behind
   the car on its left, near the horizon, where the stage's reflections held only the thin strips over black; a metallic
   paint there goes near black between the strips' lines. The car's pixels: Rossini GT median value 45 (43.9 % under 40),
   Folata 53 (38.5 %), Rovente 51 (42.2 %), Tempesta 79, OC Hypercar 80, Vela E 91. The scallops, the intakes and the
   doors hardly read on the red and blue cars; the Vela E's side is a flat grey; its aero wheels a black disc.
2. **Framing: the car is small in its card.** About half the card's width; the strips and the dark above it and the lit
   turntable below take the rest, so on a phone the car is about 190 CSS px long.
3. **Wheels and tyres:** dark, the rear wheel lost in shade (much of it the same cause as 1).
4. **The cabin through the glass:** black on every car (tinted glass in a dark room: not changed).
5. **Lamps:** the three Rossini-family faces (change 2); the Vela E's slim lamps are thin but its own.

### 4. The stage's reflections: two soft panels off camera, so every flank and nose shows its shape

- **File.** `src/preview/reveal.ts`: the stage's environment (the image the paint, the glass and the floor reflect,
  made once when the stage is built) gains three large soft panels (`softPanelTex`, bright in the middle, fading to
  nothing at the edges): one behind the car on its left, at the horizon, 12 x 5 m at 11 m, 4x (what the camera-side
  flank mirrors); one at the front right, 7 x 3.5 m, 2x (the nose's face); one at the front left, 8 x 4 m, 2x (the front
  corner and the near wheel). They are in the reflections only: none is in the room the card shows, and all three lie
  more than 49 degrees off the camera's line, so the floor in frame doesn't mirror them. The room, its strips (`fog:
  false`), its fog (0a507ce), the lights, the camera and the Founder Edition's reveal are as they were.
  `src/preview/test-reveal.ts`: `&nocar=1`, the stage without its car (for the measurements).
- **Why.** Audit item 1.
- **Measured** (the car's pixels on the stage page, value median, share under 40; before / after): Rossini GT 45, 43.9 %
  / 67, 35.4 %; Folata 53, 38.5 % / 73, 33.0 %; Tempesta 79, 28.0 % / 107, 23.5 %; Vela E 91, 26.8 % / 117, 21.1 %; OC
  Hypercar 80, 38.3 % / 87, 37.0 %; Rovente 51, 42.2 % / 61, 38.6 %. The stage without the car: 402 of 518,400 pixels
  differ by more than 12 levels (most 37), all in one patch at the turntable's right edge (its metal side now catches the
  front-right panel).
- **Pairs.** `stage-env-phone` (the six on the real garage on a phone), `stage-env-wide` (the six on the wide garage),
  `stage-env-flanks` (the GT, the Vela E and the Rovente's sides, close, on the stage page), `stage-env-reveal-t2.5` (the
  Founder Edition's reveal 2.5 s in, as it plays: it still plays and ends as before).
- **Cost.** None in the frame: the stage's draw calls and triangles are as they were (the game's stills: phone GT 31
  calls / 61,430 triangles, the OC Hypercar's reveal frame 34 / 74,205; wide GT 33 / 124,714, OC Hypercar 36 / 145,486,
  before and after). Three more quads in the one render that makes the stage's environment when it is built. No car's
  geometry changes (no car file touched).
- **Looks worse.** The lit band is white, so the paint's saturation on the car's pixels drops a little (mean saturation:
  GT 0.72 to 0.67, Folata 0.69 to 0.58, Tempesta 0.64 to 0.56, Rovente 0.68 to 0.66); the Rovente's crisp strip lines in
  its flank are softer; the Vela E's tyres read mid grey where the panel lights their sidewalls.
- **Tried.** The first two panels at 1.6x and 0.9x, no front-left one: GT median 55, Vela E 102, Rovente 54, hardly
  visible at phone size; dropped for the stronger set.

### 5. The stage's framing: the car larger in its card, a push-in at the end of the Founder Edition's reveal

- **File.** `src/preview/reveal.ts`: at rest (a still, the wake when a car is chosen, the reveal's last frame) the stage's
  camera frames the car at 20.5 degrees (was 24), from the same spot, aimed 0.23 m further toward the nose and 0.08 m
  lower, so the car sits in the middle of the card's unfaded area (`styles.css`, not changed, fades the outer 14 % at the
  sides, 16 % at the top and 26 % at the bottom). The Founder Edition's reveal starts at the old framing while the table
  turns the car broadside and pushes in from 1.5 s to 5.6 s as it settles (the same ease as before for everything else).
  The framing's angle is held for a 16:9 card; a card narrower than 16:9 (the wide garage's stage in a desktop window
  of about 1,000 to 1,300 px, where it is taller than 16:9) widens it to keep the same horizontal angle: the camera's
  `updateProjectionMatrix`, which `Game.drawStage` already calls after setting the aspect, does it (`Game.drawStage` not
  changed). `src/preview/test-reveal.ts`: none (a trial `&fov`/`&cam`/`&at` was added and taken out again).
- **Why.** Audit item 2: on a phone the car took about half its card's width.
- **Measured** (the stage page, 16:9, the car's box against the empty stage at the same framing; before / after): width
  of the card Rossini GT 57.9 % / 67.9 % (on a phone's 321 px card about 186 / 218 CSS px), Folata 52.7 / 62.0, Tempesta
  60.5 / 71.0, Vela E 58.8 / 69.1, OC Hypercar 61.1 / 71.8, Rovente 60.0 / 70.4; all inside the side fades (the
  hypercar's nose at 13.5 %, half a percent into the left one) and between 22.8 % and 72.0 % top to bottom (the fades:
  16 % and 74 %). On a 4:3 card the GT's nose was cut by the left edge before and is whole after
  (`stage-frame-narrow-4x3`).
- **Pairs.** `stage-frame-phone` and `stage-frame-wide` (the six on the real garage, phone and wide, after change 4 and
  after this one), `stage-frame-phone-screen-gt` (the phone's whole garage screen), `stage-frame-reveal` (the Founder
  Edition's reveal at 1.2, 2.5 and 4 s and its last frame: unchanged at 1.2 s, the push-in after),
  `stage-frame-narrow-4x3`.
- **Cost.** The stage's frame (the game's still, the largest tile's count): phone GT 31 calls / 61,430 triangles to
  31 / 61,648, the OC Hypercar's reveal frame 34 / 74,205 to 33 / 74,157; wide GT 33 / 124,714 and the OC Hypercar
  36 / 145,486, both unchanged (what falls inside the frustum shifts a little). No geometry.
- **Looks worse.** During the reveal's turn (about 1 to 3 s) the hypercar's tail runs into the right-hand fade as it did
  before, a little further at 2.5 s; the turntable's near rim now reaches the card's sides on a phone.
- **Tried.** 20 degrees aimed at (0.28, 0.52, 0.03): the cars 70 to 74 % wide, the tyres' feet at 74 to 75 % (in the
  bottom fade) and the hypercar's nose at 12.6 %; and that framing for the whole reveal: at 1.2 s the broadside
  hypercar's tail reaches the card's right edge (by eye; the box measured then, 10.8 % to 97.9 %, also holds the sweep's
  light on the floor). Both dropped.

## Checks on the final build (`dfdd884a`, frozen copy, one `data-build="owner-test"` mark in its `artifact.html`)

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean.
- `--only=boot,render,scarlatta,store-founders,progression`: **77/77** (the start: 77/77). No failures, so none new; the
  render group's `Retro seat view, every car ... ray probe` passed in the group run on both builds. The hypercar's garage
  card: the reveal played 63 frames to 6.2 s on both, a stage frame 35 calls / 74,447 triangles on the start and 36 /
  74,687 on the final build, its last frame's mean 42.13 and 1,750 ice-blue pixels to 48.25 and 2,012.
- `--only=phone '--check=garage|Founder Edition card|steering wheel'`: **5/5** (the start: 5/5); the OC Hypercar's wheel
  24 meshes, 12,834 triangles on the start, 12,534 on the final build (the blue line's 300).
- Geometry hashes on the final tree: as after change 2 (the table below): the Folata's and the Tempesta's exteriors and
  the OC Hypercar's cockpit changed, every other exterior and cockpit as at the start.

## Tried and dropped

(Per change, above.) Also: keeping the Folata's and the Tempesta's lamps on the fender tops with new maps only: from the
stage's camera that surface is seen nearly edge-on, so any drawing in it is a sliver at phone size (the reason the GT and
the Folata read alike); not built.

## Left (ranked)

1. **The cabin through the glass** is black on every car on the stage (tinted glass in a dark room): a dim cabin light
   or less tint on the stage would show the seats; not done (it changes the glass every view shares).
2. **The turntable's lit top** is still the brightest broad area of the card on a phone; a darker anodised top would let
   the car stand out more. Left: it is the Founder Edition's stage look.
3. **The reveal's turn** runs the hypercar's tail into the card's right fade at about 1 to 3 s (before as after).
4. **The Vela E's lamps** stay its own slim ones, thin at the stage's size.
5. Not judged this pass: the cars in the game's own views (chase, hood, seat) beyond the wheel; the Paint tab's 2:1
   stage on a phone (the same scene and framing logic; not shot).

## Geometry hashes (src/preview/test-car-geo.ts: meshes, triangles, a hash of every vertex and index)

The exterior (buildCar) and, with &part=cockpit, the interior the game builds from the seat. Start: c8529833.

| Car | Part | Start, phone | Start, high | After change 1 | After change 2 | Final (dfdd884a) |
| --- | --- | --- | --- | --- | --- | --- |
| Rossini GT | outside | 26, 58,494, `1d6f06c4` | 26, 120,976, `8d309311` | same | same | same |
| Folata | outside | 26, 56,342, `783e18e6` | 26, 115,362, `c7c446f4` | same | 26, 56,670, `80b10306` / 26, 116,794, `e41e1a64` | 26, 56,670, `80b10306` / 26, 116,794, `e41e1a64` |
| Tempesta | outside | 26, 59,779, `f7238f8c` | 26, 121,639, `82590319` | same | 26, 59,935, `c0f543af` / 26, 122,791, `db08feb3` | 26, 59,935, `c0f543af` / 26, 122,791, `db08feb3` |
| Vela E | outside | 26, 53,016, `5fe1aa16` | 26, 112,846, `1ffb4b74` | same | same | same |
| OC Hypercar | outside | 33, 71,075, `ac4eaad0` | 33, 141,874, `ffbc8ac8` | same | same | same |
| Rovente | outside | 31, 69,125, `d36dffff` | 31, 157,361, `01f5a2f1` | same | same | same |
| Rossini GT | cockpit | 47, 30,510, `db454ee8` | 47, 45,529, `6bb200dd` | same | same | same |
| Folata | cockpit | 48, 31,886, `421bd6cd` | 48, 45,856, `2568353f` | same | same | same |
| Tempesta | cockpit | 49, 31,542, `8325c3a2` | 49, 46,320, `7bc45340` | same | same | same |
| Vela E | cockpit | 39, 26,522, `fbe73fa0` | 39, 40,089, `5688c72d` | same | same | same |
| OC Hypercar | cockpit | 57, 54,849, `32cdd489` | 57, 73,986, `7393d63c` | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` | 57, 54,549, `d22af799` / 57, 73,686, `d486d10c` |
| Rovente | cockpit | 48, 52,293, `f96284ea` | 48, 83,394, `97c397ff` | same | same | same |
