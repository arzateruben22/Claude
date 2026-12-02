# Freeway graphics, pass 2 (2026-12-01)

Owner: "rendering freeway graphics now too and overall graphics for the game", then "Keep rendering freeway graphics".
Branch `claude/freeway-gfx`. The list was pass 1's "not done" and "looks worse" items (`../freeway-pass1/README.md`),
in this order: the night lamps, the Retro Low night clouds, the realistic sunset mountains, the sign bridges (pass 1's
item 8), Retro Low at night (item 10), the beams' pool on Retro Low (item 9). All six were done. Everything is inside
the existing pipeline: geometry, materials, shader patches and sky colours; no new pass. Car paint and bodies, the
people and the sports bar were not touched (the Retro night change is an option the driving game sets; the on-foot
pages keep the old night).

Frames are a phone's: 390x844 upright and 844x390 sideways, device pixel ratio 2, headless Chromium with SwiftShader,
the car placed with the `window.__game` hooks at pass 1's own cameras (its scripts, recovered and extended, are in
`scripts/`). Retro Low unless the label says otherwise.

- **Before** is the branch at `4d5b28d` (pass 1, merged with `claude/pursuit-one`), built once before any change and
  frozen.
- **After** is `3007f65`, frozen. The Ultra after-frames are from `eddd7ef`. The one commit between them changes only
  the Retro style's toon lighting, which Ultra does not use.

## What is in this folder

- `gfx-compare.jpg`: every pair side by side, labelled, with three zoomed crops (the sign bridge by day and at night,
  the night sky, lamps and pool).
- `before-<item>.jpg`, `after-<item>.jpg`: the pairs, same camera, same traffic seed, same build order of the frames.
- `pairs-stats.json`: draw calls and triangles per frame (`calls`/`tris` are every pass of the main view,
  `Game.draw`'s count; `lastCalls` is three.js's last render, which on the realistic looks at sunset is the lens flare's
  own five calls).
- `scripts/`: `shoot.mjs` and `lib.mjs` (the cameras and the placement), `sheet.py` and `spec.json` (the sheet).

## What changed

### 1. The light standards' glow reads as a lamp, not a moon

`src/game/world/Roads.ts` (`lampGlowGeometry`, the `lamp-glow` material, `setNight`), `src/game/Game.ts`
(`weatherTick`, the heads' emissive).

- **Why.** Pass 1's head glow was a disc 2.5 m across centred on the head, half of it up in the sky; on Retro Low the
  sky's pixels are not tone mapped, so it went flat cream: a small moon over every pole.
- **What.** The glow is now the lens under the head: a hot ellipse 1.0 x 0.34 m just under the head's centre, and a
  faint flat flare 2.6 x 0.84 m round it. Warmer, toward the old sodium amber (glow 1, 0.74, 0.44; the heads' emissive
  1, 0.8, 0.52). The lens keeps a least size on screen, as the Retro style's lane marks do: past 40 m its vertices are
  pushed out from its centre in proportion to the distance, up to four times at 160 m (a vertex-shader patch on the same
  material), so a far row of lamps still reads as a row of lights. The pool on the lanes is a little brighter in its
  heart (0.42, was 0.34), so the light reads on the road.
- **Pairs.** `night-traffic`, `night-sideways`, `night-seat`, `night-signs`, and on Ultra `ultra-night`,
  `ultra-signs-night`.
- **Cost.** No draw call. 42 more triangles per lamp, counted twice (three.js draws a double-sided transparent mesh in
  two passes): +84 per lamp in the frame's count, +4,704 at 56 lamps (`night-traffic`). Checked against the frames:
  `night-signs-near` minus `signs-near` (same camera, night and day) is +7,900 triangles = 91 lamps x 84 + 256 (item 2).

### 2. The Retro Low night sky reads as night

`src/game/render/style.ts` (`RetroSky`, the `SKY` colours).

- **Why.** At night pass 1's cumulus belt kept seventeen heaps in slate tops and brown bases; low in the sky, against
  the city's glow, they stood as dark flat-bottomed blocks, and the stars were drawn over them.
- **What.** Nine heaps after dark (the big ones), not seventeen. A cloud's body is a shade over the night sky and never
  darker than the sky behind it (low down it is a little lighter than the glow, lit from below); its base is dithered
  out into the sky over its last five texels, so there is no hard flat bottom; and a moonlit rim runs along the tops (a
  texel where the cloud stops just above, the second one dithered). The stars no longer show through: the belt is drawn
  a second time after the stars, keeping only the clouds' pixels, on a band of the sky sphere (`retro-sky-clouds`),
  shown only while the stars can be out. Day, sunset and overcast clouds are as they were.
- **Pairs.** `night-traffic`, `night-sideways`, `night-signs`, `night-signs-near`, `night-seat`.
- **Cost.** One draw call and 256 triangles at night (`daylight` under 0.45), none by day; at night each sky pixel in
  the cloud belt reads the cloud texture four more times. In the night frames that call is offset by the sign bridges'
  merged backs (item 4), so the totals are level or lower.

### 3. The far range is a silhouette again at sunset and dusk

`src/game/env/Environment.ts` (`apply`, `DUSK_RANGE`).

- **Why.** Pass 1's haze gradient made the mountain ring pale lilac at sunset on the realistic looks (and the Retro
  look, which draws the same ring), where it had been a dark silhouette.
- **What.** With the sun low the ring's colour goes toward a dusk slate (0x2a2a3b), by 0.72 x how low the sun is x the
  square root of the daylight, none under an overcast. With the sun high nothing changes, so the clear day keeps pass
  1's look (`std-road-paint`: the same picture). At night the haze is already dark and the factor falls to nothing.
- **Pairs.** `std-sky-sunset` (standard Low), `sky-sunset` (Retro Low), `ultra-sunset`, `std-road-paint` (clear day,
  unchanged), `ultra-day` (unchanged).
- **Cost.** None (a colour).

### 4. Sign bridges: a real truss, finished panels, lit at night

`src/game/world/Roads.ts` (`gantry`, `signMaterial`, `SIGN_LIT`, `setNight`).

- **Why.** Pass 1's item 8: two bars and a zigzag of webs in one plane, panels as flat plates, unlit at night.
- **What.** A box truss as Caltrans builds them: four chords 1.1 m deep and 0.9 m front to back, a vertical and a
  diagonal in every bay (about 1.5 m) of both faces and a cross brace in the top; a post at each end on the old footprint (the
  spot is chosen clear of other roads for it) with a cap under the truss and a plate at its foot. Each panel hangs on
  the front of the truss with an aluminium edge (the backing 8 cm larger than the sheeting), three uprights from the
  panel back to the truss reaching down to a catwalk under the panel's foot, and three floodlights on the catwalk's
  front edge aimed up at the face. The sign text and its place are as they were. At night the face is lit: its own
  colours given back as light, 0.3 of them at the foot over the lights and under half that at the top (one shader patch
  and one uniform for every face, which the Retro style's toon copy runs too). By day the face is as it was. The lowest
  new part, the uprights' feet under the catwalk, is 5.2 m over the road (the old panels' foot 5.5 m; the lanes'
  clearance is 4.5 m).
- **Pairs.** `signs-near` (40 m ahead, day), `night-signs-near` (night), `signs` (pass 1's camera), `night-signs`,
  `night-signs-seat` (from the seat, sideways), `ultra-signs-night`.
- **Cost.** Draw calls go down: the panels' backs, mounts and floodlights are one mesh per bridge, so a two-panel bridge
  is 4 calls where it was 5. Triangles go up: for a two-panel bridge 30 m across, 1,564 where it was 376 (+1,188,
  counted from the geometry). Measured: `signs-near` 645 to 642 calls and +4,536 triangles (+0.39%).

### 5. Retro Low at night: the unlit world goes dark

`src/game/render/style.ts` (`RetroOptions.nightAmbient`/`nightFloorFar`, `GAME_RETRO`, the toon `RE_IndirectDiffuse`),
`src/game/Game.ts` (`applyStyle` passes `GAME_RETRO`).

- **Why.** Pass 1's item 10. The toon materials have no environment map, so the style lifts the shade 4.5 times and,
  at night, adds a cool floor light so a dark cabin still reads. Both reached the whole world: a white truck 40 m ahead
  read lavender-white (115, 121, 156 in `night-traffic`), the houses past the wall as if by day.
- **What.** At night both are whole within 14 m of the eye (the cabin, your car, the traffic round it) and ease down
  to a share of themselves by 45 m: the lift to 0.4, the floor light to 0.2. By day nothing changes. They are options
  the driving game sets (`GAME_RETRO`); the defaults leave the night as it was, so the on-foot pages, which use the same
  style, are unchanged. A first cut lowered the lift everywhere and the cabin came out about a tenth darker; the second
  commit keeps it near the eye.
- **Measured** in `night-traffic` (display values): the truck 115, 121, 156 before, 74, 85, 115 with the first cut;
  the sound wall 49, 45, 41 to 33, 28, 33. The final frames' values are in the pairs.
- **Pairs.** `night-traffic`, `night-signs` (the houses on the right), `night-signs-near`, `night-sideways`, `night-seat`
  (the cabin).
- **Cost.** None: one distance and a smoothstep per pixel in the toon shaders, no new program.

### 6. The beams' pool on Retro Low

`src/game/render/style.ts` (`Stylizer.glow`), `src/game/textures.ts` (`beamPool` marks its texture `retroGlow: 'pool'`).
`PlayerCar.ts` is untouched.

- **Why.** Pass 1's item 9: the style cut the pool's strength into four hard steps; its faint outer step was a wide
  pale blob that wrapped round the car's nose and roof from the chase camera.
- **What.** For that texture only: near the bumper only the beams' cores show (under 0.75 of full strength is cut
  there), the cut falling to 0.2 by about 10 m out, so the pool opens out ahead of the car as a wedge instead of round
  it; and what shows is put in three levels through a 4x4 ordered dither, as the style's fog and sky bands are, so it
  reads as light falling off rather than stacked shapes. The other additive decals the style bands (the on-foot pages'
  lamp pools) keep the four steps.
- **Pairs.** `night-traffic`, `night-sideways`, `night-seat`, `night-signs-near`, `night-signs-seat`.
- **Cost.** None (the same draw, a different program key).

## Frame cost

Retro Low and standard Low (whole frame, same pose, traffic seed and order of frames):

| Pair | Draw calls before → after | Triangles before → after | Lamps |
|------|---------------------------|--------------------------|-------|
| night-traffic | 454 → 454 | 1,292,141 → 1,298,157 (+0.47%) | 56 |
| night-seat | 416 → 416 | 1,264,413 → 1,270,597 (+0.49%) | 58 |
| night-signs | 630 → 628 | 1,133,727 → 1,145,995 (+1.08%) | 89 |
| night-signs-near | 653 → 651 | 1,187,321 → 1,199,757 (+1.05%) | 91 |
| signs-near | 645 → 642 | 1,161,519 → 1,166,055 (+0.39%) | 0 |
| signs | 650 → 647 | 1,163,487 → 1,168,023 (+0.39%) | 0 |
| sky-sunset | 402 → 398 | 871,675 → 875,899 (+0.48%) | 0 |
| night-sideways | 647 → 645 | 1,480,609 → 1,495,673 (+1.02%) | 97 |
| night-signs-seat | 787 → 785 | 1,247,509 → 1,261,433 (+1.12%) | 95 |
| std-sky-sunset (standard Low) | 337 → 333 | 598,081 → 602,305 (+0.71%) | 0 |
| std-road-paint (standard Low) | 465 → 462 | 913,771 → 920,203 (+0.70%) | 0 |

Ultra (pass 1 never measured Ultra after its own changes; these "before" frames are pass 1's build):

| Pair | Draw calls before → after | Triangles before → after | Lamps |
|------|---------------------------|--------------------------|-------|
| ultra-day (upright) | 2,560 → 2,548 | 7,863,883 → 7,899,503 (+0.45%) | 0 |
| ultra-sunset (upright) | 2,080 → 2,068 | 7,768,771 → 7,785,379 (+0.21%) | 0 |
| ultra-night (upright) | 1,544 → 1,534 | 7,816,475 → 7,843,919 (+0.35%) | 134 |
| ultra-signs-night (sideways) | 2,344 → 2,336 | 9,336,567 → 9,388,485 (+0.56%) | 305 |

Pass 1's audit measured two of the same Ultra cameras (same spot and camera, other frames before them) on the build
before pass 1 (`fc8c823`): the open straight by day
2,550 calls and 7,849,131 triangles, night traffic 1,533 calls and 7,747,779 triangles. So pass 1 added 10 and 11 calls
and 0.2% and 0.9% of triangles on Ultra, and pass 2 takes back 12 and 10 of those calls for 0.45% and 0.35% more
triangles. Each Ultra frame took 7 to 15 minutes here (the boot 85 s).

## Tests

Not run on this branch: the container restarted (2026-12-01 evening) while this pass was about to run them. `tsc` and
the build passed for each committed build here; the suite groups (`boot,render,perf` and `phone`) were run by the main
session after merging this branch into `claude/pursuit-one` (see `PROJECT_OC_PROGRESS.md`).

## Tried and dropped

- **The lens with no least size** (the first build): the near lamps were right, the far row of lights along the road
  was gone. Now the lens grows with distance past 40 m.
- **Night clouds as a flat body over the sky** (first build): from the middle of the sky up they read, but low down,
  against the city's glow, their lower parts were still darker than the sky behind. Now never darker than it.
- **The pool in three hard steps from 0.3 of its strength** (first build): still a blob round the car's nose. **Then a
  fade-in from 5 to 9.5 m ahead with the dithered levels** (second build): clear of the car from the chase camera, but
  from the seat it floated over the road with two lobes at its foot. Now the wedge.
- **Night levels 0.5 and 0.25** (first build): the truck 115, 121, 156 to 82, 89, 115. Now 0.4 and 0.2 (74, 85, 115).
- **The night lift lowered everywhere** (`eddd7ef`): the seat view's cabin came out about a tenth darker (mean pixel
  11.7, 12.5, 16.8 to 10.8, 11.2, 14.9). `3007f65` keeps it whole near the eye.
- **A night frame shot right after a day frame at the same place** caught the sky part way to night (the sky eases over
  a few seconds of frames; the first `night-signs` was a dusk frame, so it was thrown away). The Retro and standard Low
  frames now snap the hour (`pose` `snap`); the Ultra frames keep pass 1's way, each after a long move (hundreds of
  frames), so they had settled.

## Not proven, and what looks worse

- **Ultra at sunset the range is now close to black** (charcoal) against the sky. On Ultra it already read much darker
  than on standard Low before this pass (a dark slate even on a clear day, `ultra-day`); the cause, Ultra's own
  post-processing or something else, was not traced. On standard Low and Retro Low it is a mauve slate.
- **The lamps' flare** at middle distance reads a little like a flat disc round the lens on Retro Low.
- **Retro Low at night is darker overall past 14 m**, the road too: in `night-traffic` the road 40 m ahead and the wall
  went from 49, 45, 41 to 33, 28, 33.
- **Dusk was not shot** as its own frame (the presets are sunrise, day, sunset and night); the silhouette factor is
  strongest with the sun at and under the horizon, so it was reasoned, not seen, at dusk.
- **Each change was not measured on its own**: the costs above are the whole pass per frame, with each change's share
  counted from its geometry where it has one.
- On Ultra at night there is a hard straight edge across the road just ahead of the car (before and after alike);
  not traced.

## What is left

- The lamp glow mesh is drawn in two passes (double-sided and transparent); `forceSinglePass` would save one draw call
  and half its triangles at night with the same picture (it is additive). Not done here, to keep the measured build.
- Lamp light still lands only on the road (pass 1's proposal of a light pass for street lamps stands), and the sign
  floodlights light only their own face.
- Ultra's far range by day and at sunset (above); Ultra's houses at night still read bright (item 5 was Retro Low's).
- Pass 1's proposals (far shadows, batching and distant stand-ins for Ultra, a lit sky and cloud system) are untouched.
