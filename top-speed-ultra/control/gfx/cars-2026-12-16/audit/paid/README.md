# Cars graphics audit, the paid cars: OC Hypercar (Founder Edition) and Rovente (the night of 2026-12-15/16, frames about 11:38 PM to 12:05 AM PT)

The owner (2026-12-16 ~11:35 PM PT): "keep making the graphics better for the cars on both retro and ultra specifically
the paid models but also the other ones as well too." Brief: `owner-refs/briefs/cars-graphics-2026-12-16.md`; method:
`owner-refs/briefs/graphics-passes-2026-12-01.md`. This folder is the audit for `oc-hyper` and `rossini-scarlatta` only
(the other four are audited beside it). No source file was changed. Nothing is committed (the fix stage does that).

## How the frames were made

- **Build.** The frozen START build `/home/user/cars-start/top-speed-ultra.html` (commit `a4f195300`). Headless Chromium,
  `--use-angle=swiftshader`, the `window.__game` hooks.
- **Driving views** (seat with the wheel straight and turned left 0.6 rad, hood camera, chase camera): phone 390 x 844 at
  DPR 2, Retro Low (quality low, style retro: a new player's default) and Ultra (adaptive off), by day and at night.
  Free Drive on the I-405 North 45 % along, 40 m/s in lane 2, traffic reseeded 405, the world run 5 s ahead and held.
  - Rovente: `control/gfx/cars-night-2026-12-07/scripts/shoot.mjs` as it is (`--views=seat,hood,chase --steer=straight,left`).
  - OC Hypercar: `scripts/shoot-wake.mjs`, the same script with one line added: the Founder Edition's LED wake held steady
    (`g.car.wakeHold = 99`). **Tooling trap, read this before any hypercar lamp pair:** the original `shoot.mjs` (and
    `sunday-hyper/frames.mjs`, which poses the same way) switches to the hypercar with `applyCarChoice()`, which starts the
    Founder Edition's wake (`wakeTime -0.25`), then pauses at once, so the paused frames hold the sweep before its start
    and **every hypercar LED is dark** (the red tail bar, the ice-blue strips, the headlamp blades). Probe
    (`scripts/tailprobe.mjs`, Ultra night chase, `frames/wakeprobe-ultra-night.json`): as posed, `wakeTime -0.25,
    waking true`, lamp-red pixels in the tail box 0; held steady, 1,067 (8.2 %), reddest (246, 67, 57). Pair:
    `detail-09-hypercar-wake-artifact.jpg`. In the game itself the sweep runs (PlayerCar.update advances it each frame), so
    this is the tool, not the car.
- **Garage stage**: cars pass 2's `control/gfx/cars-pass2/garage-shoot.mjs` (393 x 852 at DPR 3, `?device=phone`, owner
  mode, the frame governor held at 0.5, the car at rest), Retro Low and Ultra. The Rovente's card showed a still made
  while it was a neighbour (`built: false, stills: 6`), as a player sees it.
- **The Founder Edition's reveal as it plays**: `scripts/reveal-shoot.mjs` (new): the same garage set-up, `playReveal()`,
  then `Game.revealHold(t)` at 0.6, 1.2, 2.5 and 4 s on Retro Low; 1.2 and 4 s on Ultra with the governor at 0.5; 4 s on
  Ultra with the governor left at 1 (`frames/reveal-*.json` hold the game buffer size and the stage's calls/triangles).
- **Measurements**: `scripts/box.py` (mean RGB, luminance p10/p50/p90, saturation, hue of a pixel box),
  `scripts/red.py` (lamp-red pixels in a box), colour counts and a 5 x 5 median speckle count (inline, numbers below).
  Box coordinates are in the 780 x 1688 device-pixel frame (or the stage's 963 x 546 screenshot).
- **Cost of the frames** (the game's `stats`, renderer.info), in `frames/frames-*.json` and every sheet caption. By day:
  Retro Low hypercar seat 313 calls / 549,683 tris, chase 403 / 605,548; Rovente seat 360 / 562,626, chase 400 / 594,725.
  Ultra hypercar seat 537 / 2,304,243, hood 648, chase 941; Rovente seat 859 / 2,479,186, hood 777, chase 941.

## Sheets and details

- `sheet-oc-hyper-founder.jpg`: every hypercar frame (Retro Low and Ultra, day and night, seat straight / left, hood,
  chase and the car x2 with its tail and the windscreen's foot), the garage stage on both looks, and the reveal frames.
- `sheet-rossini-scarlatta-rovente.jpg`: the same for the Rovente (no reveal: it has none).
- `detail-01` to `detail-11`: the evidence for the items below, labelled. `frames/`: every frame as JPEG (q85), the stats
  JSON and the garage log. `scripts/`: the helpers used (run node from inside `top-speed-ultra` so `playwright`
  resolves; python with `-I`).

## The list, worst first (paid cars; what a player would notice on an iPhone first)

### 1. Rovente, Retro Low: the candy crimson turns into a flat, light scarlet (hood camera worst; seat and chase too), day and night

- **What is wrong.** On Retro Low the Rovente's paint loses its depth: from the hood camera the bonnet is one flat slab
  of light scarlet across the lower third of the screen, with no shading, highlight, dome or badge; the same light red
  lies over the bonnet band from the seat and the haunches from the chase camera. At night it is one flat maroon. Ultra's
  same views are a deep crimson with a gradient. This is the known "crimson reads pink on Retro by day" in its strongest form.
- **Measured.** Hood camera, bonnet box (0,1250)-(780,1450): Retro day mean (212, 49, 57), luminance p10/p50/p90 83/85/85;
  64 % of the bonnet's pixels (0,1180)-(780,1500) are one colour (214, 49, 58) and 93 % are three near-identical ones;
  Ultra day (127, 5, 30), 28/30/42. Retro night (53, 5, 15), 14/14/19, 47 % one colour. Seat bonnet band
  (400,760)-(700,790) Retro (208, 60, 65), 89/92/94. Chase, left haunch (275,920)-(330,960): Retro (202, 57, 63), Ultra
  (141, 53, 66); tail panel (300,990)-(360,1015): Retro (146, 23, 32), Ultra (63, 8, 12). The factory swatch is #9C0C1A
  (156, 12, 26). The hypercar's bonnet from the same camera has 476 tones; the Rovente's 225.
- **Frames.** `detail-01-rovente-hood-camera.jpg`, `detail-02-rovente-red-retro-vs-ultra.jpg`,
  `frames/rossini-scarlatta-hood-retro-day.jpg`, `-hood-retro-night.jpg`, `-seat-retro-straight-day.jpg`, `-chase-retro-day.jpg`.
- **Why (from the code).** The candy coat (`car-mats.ts` paint `o.candy`, cars pass 1) is patched at the physical
  shader's transmission chunk, which the toon shader lacks, so the Retro twin gets the plain base colour lit by the
  toon bands and the shade lift (`style.ts`); the clear coat's hard spot is the only gloss, and from the hood camera it
  is not in view.
- **Fix idea.** A Retro-only hook on the factory Scarlatta Crimson (as `scarlatta-cabin.ts` `retroBronze` did for the
  bronze, 2a): multiply the lit colour by the candy's own hue and take the base about 0.7x, so the lit side lands near the
  swatch and the shade side near (70, 5, 12); give that paint two clear bands and a narrow rim of sky (`RETRO_RIM`-like)
  along the crests so the nose dome and the pods read from the hood camera. Target: the hood box's p10/p90 spread over
  20 levels (now 2), its mean within 25 % of the swatch. Ultra unchanged.
- **Files.** `src/preview/car-mats.ts` (paint), `src/preview/car.ts` (`carPaint`, `candyFor`), `src/game/render/style.ts`.
- **Risk.** `candyFor` also gives the candy coat to a red the player picks; keep the hook to the factory paint, or show
  that the store's reds stay as sold on Retro. Draw calls none (a shader change).

### 2. Both paid cars, from the seat (both looks, day and night): a ragged panel at the windscreen's foot

- **What is wrong.** Where the dash meets the A-pillar on the driver's side, the "corner shroud" reads as a crude cut-out:
  notched, stepped edges, a pale sliver of the body or the sky through a gap at the windscreen's corner, and on the
  hypercar a black square notch at the pillar's base. On the Rovente it is an oxblood polygon with a notch and a stray
  cream tab below it; on Retro Low it reads as a flat brown shape lying across the left of the dash. It sits at the
  top-left of the cockpit in every seat frame, wheel straight or turned. Earlier passes softened it (2026-11-24,
  Sunday pass B, 2026-12-07) but its outline is still the most unfinished thing in either paid cabin.
- **Frames.** `detail-04-corner-shroud-seat.jpg` (crops of `frames/oc-hyper-seat-*-straight-day.jpg` and
  `frames/rossini-scarlatta-seat-*-straight-day.jpg`, region (0,600)-(420,960)).
- **Fix idea.** Build the shroud's visible edge from a smooth curve (a spline from the windscreen's corner to the door
  top), keep `keepInside` off that edge (the projection is what makes it ragged), give it more rows on `high`, and close
  the gap to the pillar's trim so no sky shows; fold the Rovente's cream tab into the door trim or drop it. Then the
  hands checks (`scarlatta` group, the phone `forearms` check) must stay passing.
- **Files.** `src/preview/cockpit.ts` (the corner shroud, lines about 1477-1543), `src/preview/scarlatta-cabin.ts` (`shroud`).
- **Cost.** A few hundred triangles at most; no draw call (one mesh, as now).

### 3. OC Hypercar, Retro Low, from the seat: the steering wheel's silver spokes are flat white slabs

- **What is wrong.** The brushed-silver upper spokes (the owner's 2026-12-03 wheel) read as pale paper cut-outs with no
  form on Retro Low; on Ultra they are dark, shaded metal. It is the same fault the Rovente's bronze had (2a): Retro draws
  polished metal as chrome with an untinted sky band (`style.ts` `RETRO_CHROME`).
- **Measured.** Left spoke, wheel turned left, box (180,1130)-(260,1190): Retro (192, 193, 194), luminance 190/193/195;
  Ultra (47, 62, 73), 45/51/55. The Retro carbon rim also reads as a coarse grey dash pattern, not a weave.
- **Frames.** `detail-05-hypercar-spokes-retro.jpg`, `frames/oc-hyper-seat-retro-left-day.jpg`, `-seat-ultra-left-day.jpg`.
- **Fix idea.** The 2a approach on the silver spoke material: a hook the toon twin carries that passes the chrome band
  through the metal's own colour and caps it (a mid grey with one lit band), or mark the material so Retro treats it as
  satin metal (no chrome band). Keep the carbon placement and no hub emblem (owner).
- **Files.** `src/preview/wheel-sport.ts` (the silver spokes), `src/game/render/style.ts`.
- **Cost.** None (shader only).

### 4. OC Hypercar, garage stage: the Founder Edition's reveal plays stair-stepped and soft, then pops sharp

- **What is wrong.** The paid car's hero moment is drawn as one render at the game's own buffer size, with no
  supersampling or antialiasing, scaled up into the 642 x 362 card; the still it ends on is rendered at twice the card
  (STAGE_SS) and is smooth. So while the reveal plays, the turntable's rim, the LED strips (dashed), the strips of light
  and the car's outline are stepped, and at the end the card jumps to the sharp still.
- **Measured.** Render size during the reveal (`Game.drawStage`, k = min(1, buffer / card)): Retro Low phone, buffer 393 x
  852 at pixel ratio 1: 393 x 221 (61 % of the card's width); Ultra phone with the governor at 0.5 (buffer 294 x 639 at
  0.75): 294 x 166 (46 %); Ultra with the governor at 1 (589 x 1278 at 1.5): 589 x 332 (92 %, still no antialiasing).
  The stage: 36 calls, 77,703 triangles (phone) / 150,942 (high). The still: 33 calls, 77,173 triangles (phone).
- **Frames.** `detail-03-founder-reveal-vs-still.jpg`; `frames/reveal-retro-gov0.5-t*.jpg`, `reveal-ultra-gov0.5-t*.jpg`,
  `reveal-ultra-gov1-t4.jpg`, against `frames/garage-retro-oc-hyper-stage.jpg`.
- **Fix idea.** Render the playing stage into its own render target at the card's size (or 1.5x when the budget allows)
  with MSAA (WebGL2, 4 samples) and copy that, independent of the game's buffer and governor; or, in the garage only
  (the world is not drawn there), hold the pixel ratio at 1.5 or more while the reveal plays. Also worth a look at the same
  time: the reveal's turn runs the tail into the card's right fade (cars pass 2 left list; in these frames at 0.6 and 1.2 s).
- **Files.** `src/game/Game.ts` (`drawStage`, the reveal's render), `src/preview/reveal.ts`.
- **Risk / cost.** One more target, about 642 x 362 x 4 samples (a few MB): the iPhone 350 MB ceiling (phone group) must
  be rerun. Draw calls unchanged.

### 5. Rovente, Ultra, from the seat: the bonnet band washes to a dusty pink

- **What is wrong.** From the seat by day the clear coat at a grazing angle mirrors the pale sky over the whole bonnet
  band, so the crimson reads pink-rose (the Ultra half of the known pink problem); from the hood camera the same paint is
  a deep crimson. The hypercar had exactly this and got `flop` and `cowl` (2026-12-07); the Rovente's bonnet paint
  reflections from the seat were never tuned (Sunday cars pass B left list, item 6).
- **Measured.** Seat bonnet band (450,760)-(650,785): Ultra (158, 73, 77), saturation 0.54, luminance 81/91/104; the hood
  camera's bonnet (0,1250)-(780,1450) on Ultra (127, 5, 30), saturation 0.96.
- **Frames.** `detail-02-rovente-red-retro-vs-ultra.jpg` (second panel), `frames/rossini-scarlatta-seat-ultra-straight-day.jpg`.
- **Fix idea.** `paintFinish.flop` (the colour coat deeper and the clear coat's sky about half at grazing angles) and
  the sky tinted by the candy hue there, for the factory Scarlatta Crimson only, as the hypercar's Glacier Silver; check
  the garage stage's flank is not darkened (that is where flop showed on the hypercar).
- **Files.** `src/preview/car-shape.ts` (SCARLATTA `paintFinish`), `src/preview/car-mats.ts`, `src/preview/car.ts`.
- **Cost.** None.

### 6. OC Hypercar, Retro Low: the silver breaks into blotchy patches by day and glows periwinkle at night (hood and chase)

- **What is wrong.** The toon bands fall along the skin's facets, so the bonnet and the rear deck show irregular light
  and dark grey patches like crumpled foil instead of two or three clean bands that follow the body; at night the near
  floor light lifts the whole silver to a glowing periwinkle, brighter than the road ahead and much brighter than Ultra's
  night bonnet.
- **Measured.** Hood camera bonnet (0,1180)-(780,1500) by day: 476 tones, the top three only 35 % (patches); at night box
  (60,1300)-(720,1500): (76, 91, 127), luminance 75/89/101, against the road beyond the beams (60,1000)-(720,1100) 36/39/45
  and Ultra's night bonnet 21/25/29.
- **Frames.** `detail-10-hypercar-silver-retro.jpg`, `frames/oc-hyper-hood-retro-day.jpg`, `-hood-retro-night.jpg`,
  `-chase-retro-day.jpg`.
- **Fix idea.** For the toon twin of this paint, light with a smoothed normal (no flake or peel normals; on phone the
  skin's own normals averaged a little wider) and widen the mid band so the bands follow the large shapes; at night,
  let `retroSkyShade` (already set on this paint, `car.ts`) or a night factor take the lift down near the eye.
- **Files.** `src/game/render/style.ts` (`LIGHTS_PARS`, the night floor light), `src/preview/car.ts`, `src/preview/car-mats.ts`.
- **Risk.** The hood band from the seat was tuned to the owner's guide (2026-12-07): recheck it on Retro after.

### 7. OC Hypercar, garage stage (both looks): the wheels are black holes

- **What is wrong.** On the stage the multi-spoke rims (#101318), the tyres and the arch all merge into one black disc;
  only the blue caliper reads. The Rovente's dark-chrome blades beside it read, with a bright lip.
- **Measured.** Front wheel box (480,250)-(560,350) on the Ultra stage: hypercar (12, 14, 19), luminance 0/5/46; Rovente
  (34, 28, 30), 1/13/78.
- **Frames.** `detail-06-stage-wheels-and-cabin.jpg`, `frames/garage-ultra-oc-hyper-stage.jpg`, `garage-retro-oc-hyper-stage.jpg`.
- **Fix idea.** Keep them black, but gloss: a clear coat on the rim paint (lower `rimRough`) so the stage's soft panels
  draw each spoke, the tyre's sidewall a shade lighter than the rim, and the brake disc visible behind the spokes. Any
  machined lip or colour change is the owner's call.
- **Files.** `src/preview/car-wheel.ts`, `src/preview/car-shape.ts` (HYPER `rimColor`, `tyreTint`, `rimRough`),
  `src/preview/reveal.ts` (the stage's soft panels).

### 8. Both paid cars, garage stage: the cabin through the glass is black

- **What is wrong.** The paid cars' best feature inside (the hypercar's carbon wheel and blue-lit cluster, the Rovente's
  oxblood and bronze) is invisible on the stage: the canopy reads as a black void (the Rovente shows only a tan
  headrest edge). Cars pass 2 left this as its item 1; with Sunday cars pass B's stage cabin light in this build, the glass
  still measures black on both.
- **Measured.** Glass box on the Ultra stage: hypercar (360,170)-(470,205) (5, 5, 7), luminance 0/0/3; Rovente
  (380,170)-(480,205) (5, 4, 5), 0/0/20.
- **Frames.** `detail-06-stage-wheels-and-cabin.jpg` (third panel), `frames/garage-*-stage.jpg`.
- **Fix idea.** On the stage only: the cabin light (`cabin-light.ts`) at the paid cars' cabin with enough reach to light
  the wheel and the seat backs, or the canopy's tint eased on the stage. Do not change the glass every view shares.
- **Files.** `src/preview/reveal.ts`, `src/preview/cabin-light.ts`, `src/preview/car.ts` (glass).

### 9. Rovente, garage stage: the strip lights' reflections kink across the nose (a dented look)

- **What is wrong.** On the hero view the room's light strips mirror in the nose and the front fender as wobbling,
  kinked lines (the skin's facets show in the mirror finish), so the smooth rounded nose of the owner's 2026-12-01 sheet
  reads lumpy; the gold R on the nose is a white scribble at this size.
- **Frames.** `detail-07-rovente-nose-stage.jpg` (crop x3 of `frames/garage-ultra-rossini-scarlatta-stage.jpg`).
- **Fix idea.** More skin stations or smoothed normals across the nose dome and the pods' fronts on `high` (the stage
  builds `high` on Ultra, `phone` on Retro: both show it), or a little more clear-coat roughness on the stage so the strips
  lie as soft streaks (the second pass's aim). The nose's shape stays as the owner's sheet.
- **Files.** `src/preview/car-shape.ts` (SCARLATTA `skinT`, `noseDome`), `src/preview/car-body.ts`, `src/preview/reveal.ts`.
- **Cost.** Triangles: state the growth per quality (cars pass 2 counted the Rovente's exterior at 31 meshes, 69,125 tris phone /
  157,361 high on 2026-12-02; Sunday pass B changed its tail since, so count the start again with `src/preview/test-car-geo.ts`).

### 10. Rovente, Retro Low, chase camera: the black spine reads grey primer, the deck vents as white wire outlines

- **What is wrong.** Behind the canopy the gloss-black spine is a flat mid grey and the two deck vents (Sunday pass B) are
  drawn as one-pixel light-grey dotted outlines, a white wireframe on the car's back in every Retro chase frame. On Ultra
  they read as recessed vents.
- **Measured.** Spine box (375,930)-(405,960): Retro (64, 65, 65), Ultra (44, 57, 68).
- **Frames.** `detail-08-rovente-deck-chase.jpg`, `frames/rossini-scarlatta-chase-retro-day.jpg`.
- **Fix idea.** The vents' frames are drawn as polished metal on Retro (the chrome band): a dark satin there, or a Retro
  flag; the spine's toon twin darker (`retroAlbedo`).
- **Files.** `src/preview/car-body.ts` (`deckMesh`), `src/preview/car-mats.ts` (`metalMesh`), `src/game/render/style.ts`.

### 11. OC Hypercar, Ultra by day, chase camera: a fine sparkle grain over the silver

- **What is wrong.** At the chase camera's distance the silver shows a sandpaper or frost grain (the flake normal map at
  512 px on `high`, sampled finer than the pixels), so the deck under the wing looks textured, not polished; the
  Rovente's candy (also `flakeMap: 512`) is smooth.
- **Measured.** Pixels over 10 levels from their 5 x 5 median: the hypercar's deck (300,945)-(480,975) 3.9 %; the
  Rovente's left haunch 1.5 %, its tail panel 1.2 %; the road 0.0 %.
- **Frames.** `detail-11-hypercar-flake-ultra.jpg`, `frames/oc-hyper-chase-ultra-day.jpg`.
- **Fix idea.** Fade the flake normal's strength with its on-screen size (the derivative of its UV) so it shows up close
  (the garage, the hood) and not at the chase camera; or a mipmapped flake map.
- **Files.** `src/preview/car-mats.ts`, `src/preview/car-tex.ts`.

## Looked at and fine (no change asked)

- **The Rovente's tail** (the owner's red tail, chevrons and gold R): the chevrons read red on both looks by day and at
  night from the chase camera; the night spill on the grille reads as lamp light.
- **The OC Hypercar's thin tail bar and blue lights** (with the wake held steady): read on both looks, day and night
  (`frames/oc-hyper-chase-*.jpg`); the tail bar is red on Retro Low by day (958 lamp-red pixels in the tail box).
- **The clusters**: both readable from the seat at 90 mph in both looks; the hypercar's cluster unobstructed with the
  wheel turned.
- **The hypercar's hood from the seat** (the 2026-12-07 band with both vents) and the hood camera on Ultra: as tuned.
- Wheels in motion and brakes from the driving cameras: the chase camera does not show them at this distance.

## Notes for the fix stage

- **Hypercar lamp pairs**: use `scripts/shoot-wake.mjs` (or set `g.car.wakeHold = 99`); the plain helpers shoot it dark.
- **Draw calls, a cost already there** (not a look, for the budgets): the Rovente from the seat on Ultra draws 859 calls
  against the hypercar's 537 in the same pose (Retro Low 360 against 313); from the hood camera 777 against 648. Not
  investigated here.
- Retro Low items (1, 3, 6, 10) are shader changes: no new draw calls. Items 2 and 9 change triangles (state them per
  car). Item 4 adds one render target (memory: rerun the phone group's 350 MB ceiling).
- Not shot: sunset, landscape, HD, the Paint tab's stage.
