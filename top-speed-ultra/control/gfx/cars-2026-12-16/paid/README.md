# Cars pass 2026-12-16, the paid cars: fixes (OC Hypercar Founder Edition, Rovente)

The night of 2026-12-15/16. The fixes were committed between 12:51 AM and 1:34 AM PT, and the tests ran after. Branch `claude/cars-paid-2026-12-16`, cut from `a4f195300`.
Not pushed. The audit this works from is `../audit/paid/README.md` (its ranked list, worst first).

- **The start build.** `/home/user/cars-start/top-speed-ultra.html` (a4f195300).
- **The final build.** Frozen at `/home/user/cars-paid-final/top-speed-ultra.html`. It was first the fix pass's build
  (source `9660f0b54`); since the review and repair below it is the repaired build (overwritten, same path).
- **How every pair was made.** The same cameras were shot on both builds: `scripts/shoot.mjs`, a copy of the audit's
  `shoot-wake.mjs` with live variants added.
  - The hypercar's LED wake is held on.
  - Phone page 780 x 1688.
  - Retro Low draws on `phone` and Ultra on `high`, by day and at night.
  - Garage stages were shot with `control/gfx/cars-pass2/garage-shoot.mjs` (393 x 852 @3, governor 0.5).
  - The Founder reveal was shot with `scripts/reveal-shoot.mjs`, which now takes `--mem` for the suite's GPU memory
    model.
  - Boxes were measured with `scripts/box.py` (sRGB means, luminance p10/50/90).
- **Run-to-run noise.** Ultra frames differ a little between runs in the sky, traffic and cloud reflections, because
  clouds drift on real time. Retro Low draw counts repeat exactly for the same pose order.

## Kept, ranked (the audit's number in brackets)

### 1. Rovente, Retro Low: a deep candy crimson with shading bands, not a flat light scarlet [audit 1]: `605fb60ae`

- **What changed.** The factory Scarlatta Crimson's toon twin draws its own candy. Its light comes through the candy's
  hue (blue a little boosted so it reads crimson, not orange). It has three bands that follow the body by its angle to
  the eye, a thin rim of sky at the silhouette, and a night gain so it reads crimson, not maroon. (The review found the
  sun's glint tinted neon pink at sunset and the rim drawn as a broken white dash; both repaired, see "Review and
  repair": the glint is laid back untinted and the rim is gone.)
  - Shut lines and the gloss-black masks keep their old look.
  - Store reds and finishes keep their old candy.
  - Ultra's physical shader skips the block (`#ifndef STANDARD`).
- **Files.**
  - `src/preview/car-mats.ts` (`paint` `o.retroCandy`)
  - `src/preview/car.ts` (factory paint only)
  - `src/preview/car-shape.ts` (SCARLATTA `paintFinish.retroCandy`)
- **Pairs.** `01-rovente-retro-candy-day.jpg`, `01-rovente-retro-candy-night.jpg`.
- **Measured, START → AFTER.**

  | Box | Day | Night |
  |---|---|---|
  | Hood camera bonnet (0,1250)-(780,1450) | (212,49,57) → (162,0,20) | (53,5,15) → (63,0,3) |
  | Seat bonnet band (400,760)-(700,790) | (208,60,65) → (209,6,42) | (55,10,21) → (90,0,14) |
  | Chase haunch (275,920)-(330,960) | (202,57,63) → (195,13,38) | (52,8,19) → (80,4,10) |
  | Chase tail (300,990)-(360,1015) | (146,23,32) → (89,3,9) | (44,4,11) → (46,1,3) |

  - The bonnet's largest flat tone was 64 % of the hood box by day, now 35 %. The top three tones were 93 %, now 64 %.
  - **Not met:** the audit's "hood luminance spread over 20". The bands are there, but the bonnet box's p10 to p90
    spread is 6 (33 to 39).
- **Cost.**

  | View | Day calls / tris | Night calls / tris |
  |---|---|---|
  | Retro hood | 265 / 501,079 | 277 / 514,897 |
  | Retro seat | 360 / 562,626 | 372 / 584,536 |
  | Retro chase | 400 / 594,725 | 412 / 617,587 |
  | Ultra hood | 439 / 2,240,422 | 454 / 2,303,414 |
  | Ultra seat | 623 / 2,380,292 | 638 / 2,450,186 |
  | Ultra chase | 809 / 2,546,476 | 824 / 2,618,750 |

  - All identical START and AFTER. No new draw calls; no triangles.
  - Ultra by day: 0.02 % or fewer pixels over 8 levels; the garage stages are pixel-identical.

### 2. Rovente, Ultra: the bonnet from the seat reads crimson, not dusty pink [audit 5]: `d3efa0b53`

- **What changed.** The factory Scarlatta Crimson gets the hypercar's flop. The colour coat is deeper at a grazing angle
  and the clear coat's sky is about half there. That sky is tinted by the candy's hue (`paintFinish.flopTint` 0.5;
  values chosen from four live variants, `flop [0.6, 0.08, 0.55, 0.5]`). A paint with the Retro candy keeps its own
  bands on Retro, so the flop's toon bands are left off it.
- **Files.**
  - `src/preview/car-mats.ts` (`o.flopTint`)
  - `src/preview/car.ts`
  - `src/preview/car-shape.ts`
- **Pair.** `05-rovente-ultra-flop-day.jpg`.
- **Measured (Ultra, by day), START → AFTER.**

  | Box | START | AFTER |
  |---|---|---|
  | Seat bonnet band (450,760)-(650,785) | (158,73,77), saturation 0.54, lum 81/91/104 | (122,34,39), saturation 0.72, lum 44/54/57 |
  | Hood camera bonnet | (135,9,32) | (134,8,31) |
  | Chase haunch | (141,53,66), lum p90 104 | (123,36,48), lum p90 56 |
  | Chase tail | (63,8,12) | (63,8,12) |
  | Garage stage flank (300,260)-(700,330) | (50,18,19) | (48,18,19), not darkened |

  - The deck's top highlight is kept in the chase frame.
  - **At night:** the seat band is (23,6,5) → (17,4,3) (lum p50 8 → 6), the hood is unchanged and the chase haunch is
    (16,3,3) → (12,3,3). Darker by 1 to 2 levels on a near-black bonnet.
  - **Retro Low:** the Rovente's hood and seat frames are the same as after item 1. The only differences are the sky and
    traffic band; the car is identical.
- **Cost.** Draw calls and triangles identical (above).

### 3. OC Hypercar, Retro Low: the wheel's silver spokes read as brushed metal, not white slabs [audit 3]: `9c8a58f64`

- **What changed.** The hypercar's steering wheel has its own brushed-silver material at a Retro albedo of 0.35. On Retro
  a metal shows only its albedo, so the spokes drew near white.
  - It is filed in the cabin's material map as `wheelAlu`, and `PlayerCar.trimMaterials` lists it. Ultra's reflection
    probe still lights it as the cabin's `alu`.
  - The first build missed that, and Ultra's spoke went (46,62,73) → (58,71,81). This was fixed before the commit.
  - The owner's wheel is untouched: the carbon placement and no hub emblem.
- **Files.** `src/preview/cockpit.ts`, `src/game/vehicle/PlayerCar.ts`.
- **Pairs.** `02-hypercar-spokes-retro-day.jpg`, `02-hypercar-spokes-retro-night.jpg`.
- **Measured.** Left spoke, wheel turned left, box (180,1130)-(260,1190):

  | Look | START | AFTER |
  |---|---|---|
  | Retro day | (192,193,194), lum 190/193/195 | (124,126,126), lum 124/124/129 |
  | Retro night | (63,76,104), periwinkle, lum 72 | (28,34,49), lum 32 |
  | Ultra day | (46,62,73) | (46,62,73), unchanged |

  Ultra's night spoke is lum 44 for reference.
- **Cost.**
  - Retro seat 313 calls / 549,683 triangles (wheel left 366 / 572,879), identical.
  - Ultra 537 / 2,304,243 (left 636 / 2,348,205).
  - No new mesh: the wheel's `alu` parts were already their own draw.

### 4. OC Hypercar Founder Edition: the reveal plays sharp and antialiased [audit 4]: `9660f0b54`

- **What changed.** A playing reveal frame was one render at the game's buffer size with no antialiasing, stretched into
  the 642 x 362 card. That is 393 x 221 on a Retro Low phone and 294 x 166 on Ultra at governor 0.5. Then the card
  popped to the 2x-supersampled still.
  - Now a playing frame renders into its own target at the card's size with 4x MSAA. It is copied into the card through
    the buffer in tiles, with one full-screen quad each, which tone-maps as before. (The review found the glow under the
    turntable brighter while playing than in the still, so it still popped at the end. Repaired, see "Review and
    repair": the target is now drawn in display space, 8 bits a channel, and costs about 8.4 MB, not 13.)
  - The target's programs compile off the main thread after the still's. Until then, frames draw the old way.
  - Only on WebGL2, and only for a card within the stills' supersampling budget (a phone's card; a desktop's large
    card keeps the old path). The target is freed when the stage closes.
- **Files.** `src/game/Game.ts`; `scripts/reveal-shoot.mjs` (`--mem`).
- **Pairs.**
  - `04-founder-reveal-msaa-crop.jpg` (t = 1.2 s, crop x2.5)
  - `04-founder-reveal-msaa-full.jpg` (t = 4 s, whole card)
  - Both against the audit's `frames/reveal-*-gov0.5-t*.jpg`.
  - The rim, the LED strips (solid now, not dashed), the spokes and the outline are smooth.
- **Cost.**
  - The stage's own render is unchanged: 36 calls; 77,703 triangles on phone, 150,942 on high.
  - Each frame adds one 2-triangle copy quad per tile: 2 tiles on a Retro Low phone, 3 on Ultra at governor 0.5.
  - **GPU memory with the reveal open,** Ultra phone 393 x 852 @3 (the suite's model): 277.6 → 290.9 MB, peak
    278.3 → 291.6 MB (+13 MB, under 350). Renderbuffers 32.8 → 44.4 MB. The data is in `04-reveal-gpu-mem-start.json`
    and `-after.json`.
  - The phone group's drive-switch check (350 MB) is under Tests.

### 5. OC Hypercar, garage stage: the black wheels show their spokes and lip [audit 7]: `40b218db6`

- **What changed.** The rims keep their colour (#101318) and metal, under a full glassy clear coat: 1 at 0.05 rough,
  from 0.35 at 0.18, with the sky at 1 instead of 0.55. The stage's panels now lay a streak along each spoke and round
  the lip. This is the hypercar's own `multi` wheel only; the store sells no wheels for it.
- **Files.** `src/preview/car-mats.ts` (`rimPaint` `o.gloss`), `src/preview/car.ts`.
- **Pair.** `07-hypercar-stage-wheels.jpg`.
- **Measured.** Front wheel box (480,250)-(560,350):
  - Ultra stage: (12,14,19), lum p50/p90 5/46 → (18,20,25), 8/58.
  - Retro Low stage: 5/47 → 8/57.
- **Cost.**
  - Stage calls and triangles identical: Ultra 32 / 150,292, Retro 33 / 77,173.
  - Chase camera on Ultra: wheels change in under 0.1 % of pixels.
  - Retro's toon twin has the same settings (coat over 0.3 either way).
  - The hypercar's Retro chase frames differ in 0.14 % of pixels, all in the rear deck's toon patches. The paint was
    not changed; this is the pose noise the audit's item 6 describes.

## Tried and dropped

- **[audit 10] The Rovente's deck vents on Retro.** Their 8 mm frames drew as a white dotted wireframe.
  - The frames share the rear grille's metal (`metalMesh`). A Retro albedo on it: at 0.4 the vents' p98 went 177 → 139
    (too little); at 0.15 it went 177 → 92 and the vents read well by day.
  - But at night the rear grille became a black hole with no frame (it read as a dark blue-grey panel before).
  - Reverted. A real fix needs the vents' frame on a material of its own on Retro (one more Retro draw, which needs a
    note) or a per-vertex flag in the stylizer.
- **[audit 11] The hypercar's sparkle grain on Ultra from the chase camera.** Live variants on the deck box
  (300,945)-(480,975), pixels over 10 levels from their 5 x 5 median:

  | Variant | Grain |
  |---|---|
  | As is | 4.0–4.5 % |
  | Flake map anisotropy 2 | 3.5 % |
  | Flake map anisotropy 1 | 3.7 % |
  | Flake normal map off | 4.1 % |
  | Shader flake off | 4.2 % |
  | Clear coat peel off | 4.2 % |

  The paint's normals are not the source. The deck lies in the wing's shadow, so shadow filtering or the AO pass is
  the next suspect (rendering architecture). Nothing changed.

## Not attempted (left, in the audit's order)

- **[2] The corner shroud at the windscreen's foot, both cars.** Ragged edge, sky gap, notch. This is a geometry rework
  (spline edge, no `keepInside` on the edge, close the gap) that must keep the `scarlatta` and phone `forearms` hand
  checks passing. Better as its own task.
- **[6] The hypercar's silver on Retro Low.** Blotchy facet bands by day, periwinkle glow at night. The hood band from
  the seat is owner-tuned (2026-12-07), so this needs its own recheck.
- **[8] The paid cars' cabins through the glass on the stage.** They are black. The hypercar's stage deliberately has no
  courtesy light; the Rovente's 3.4 light doesn't reach through the tint.
- **[9] The strip-light kinks on the Rovente's nose on the stage.** Skin stations or normals; triangles to be counted.

## Tests

The tests ran from about 1:40 AM to 2:25 AM PT. Each command ran on the final build and on the start build:

- final: `GAME_HTML=/home/user/cars-paid-final/top-speed-ultra.html`
- start: `GAME_HTML=/home/user/cars-start/top-speed-ultra.html`

**Type check.** `npx tsc --noEmit -p tsconfig.game.json` passes (no output).

| Command | Final build | Start build |
|---|---|---|
| `node tests/regression.mjs --only=render,scarlatta,store-founders` | `52/53 passed. Failed: blocky arms ...` | `52/53 passed. Failed: blocky arms ...` (the same check) |
| `node tests/regression.mjs --only=phone '--check=garage\|Founder Edition card\|steering wheel\|forearms\|hood from the seat'` | `8/8 passed` | `8/8 passed` |
| `node tests/regression.mjs --only=phone '--check=GPU memory budget'` (the 350 MB ceiling) | `2/2 passed` | `2/2 passed` |
| `node tests/regression.mjs --only=render,scarlatta,store-founders '--check=blocky arms'` (rerun alone) | `4/5 passed. Failed:` blocky arms | `4/5 passed. Failed:` blocky arms |

**Details, verbatim where quoted.**

- **The failing check, both builds, both runs:** `FAIL  blocky arms: the watch band and bangle stand clear of the
  sleeve or skin under them (the Closer, Chadaline)  [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]`.
  It fails the same way on the start build, so it was there before this pass. The default character's arms have no
  watch mesh. This pass touched no arms or people.
- **Render group time:** 725 s (final) and 962 s (start).
- **The Founder Edition card, both builds:** `stage 318 × 179 px in a 318 px card; a stage frame 36 calls, 77,703
  triangles (the phone build)`.
- **Steering wheel, both builds:** `oc-hyper luxury 23 meshes, 12174 triangles`.
- **GPU memory, identical on both builds:** `Retro Low 102.2 MB (pixel ratio 2); round 1: switch peak 273.4 MB, Ultra
  273.4 MB at pixel ratio 1.5, back on Retro Low 101.8 MB; round 2: switch peak 273.8 MB, Ultra 273.8 MB at pixel
  ratio 1.5, back on Retro Low 99.8 MB; budget 350 MB`. That check drives and does not open the garage.
- **The reveal's own memory** (item 4, measured separately): 290.9 MB with the reveal open (peak 291.6 MB), against
  277.6 MB (278.3 MB) on the start build.

## Review and repair (2026-12-16, about 2:55 to 4:15 AM PT)

One reviewer (verdict: not ready to ship, four must-fixes, nothing to drop) and this one repair round. The review's own
frames and scripts are in `/home/user/cars-review-paid/` (outside the repo). Builds compared below: START
(`/home/user/cars-start/top-speed-ultra.html`), FIXER (the fix pass's build, `9660f0b54`) and REPAIR (this round's,
now frozen at `/home/user/cars-paid-final/top-speed-ultra.html`). Frames: `scripts/shoot.mjs` (Rovente, Retro Low,
hood, seat with the wheel left, chase; day, night and sunset), the reviewer's `scripts/reveal-pop.mjs` (copied here)
and `scripts/pop-stats.py`; sheets with `scripts/panels.py`. The car frames for R1 and R2 were shot on this round's build
before R4 made the reveal's target 8-bit; the car's code in it is the final one (the final build differs only in the
garage reveal's target).

### R1. Rovente, Retro Low: the sun's glint is a glint again, not a neon pink blob (must-fix 1, item 1)

- **The fault.** The candy took its red from all the toon's light, the sun's hard glint included, so the glint came out
  candy-coloured and clipped: at sunset a neon crimson-pink oval on the bonnet.
- **The repair.** The toon's glint is kept apart for this paint (`style.ts` `RE_Direct_Toon`: under `RETRO_SPEC_SEP`,
  which only the Rovente's Retro candy defines, it goes to `directSpecular`, which the toon shader leaves out of its
  light) and laid back, untinted, over the candy (`car-mats.ts` `paint`, `o.retroCandy`). Every other material compiles
  the same statement as before (the `#else` branch is the old line).
- **Measured, sunset.** The glint's pixels (where START draws the warm-white spot), mean colour START / FIXER / REPAIR:
  hood camera (235,197,176) / (255,45,86) / (232,193,172); seat, wheel left (223,195,174) / (238,138,138) /
  (223,194,173); chase (220,201,189) / (231,138,152) / (220,200,188). The bonnet glint box (300,1210)-(370,1290):
  START (231,182,160), FIXER (251,7,58), REPAIR (225,175,153).
- **The candy is kept.** The fix pass's boxes, day and night, are the same on REPAIR as on FIXER (hood bonnet day
  (162,0,20), night (63,0,3); seat band day (209,6,42), night (90,0,14); chase tail day (89,3,9), night (46,1,3); chase
  haunch day (195,13,38) -> (195,12,37)). FIXER and REPAIR differ in 0.06-0.30 % of the car area by day and at night
  (where the glint and the old rim were), 0.35-3.41 % at sunset (the glint).
- **Pairs.** `08-rovente-retro-glint-sunset.jpg` (START | FIXER | REPAIR for the hood, seat and chase),
  `08-rovente-retro-glint-sunset-hood.jpg` (the bonnet), `08-rovente-retro-day-unchanged.jpg`,
  `08-rovente-retro-night-unchanged.jpg`.

### R2. Rovente, Retro Low: no white dash along the haunches (must-fix 2, item 1)

- **The fault.** The "thin rim of sky" was one hard step at N.V 0.06: a broken one-pixel white dash across both haunch
  crests from the chase camera, by day and at sunset, and white flecks on the bonnet's far edge from the hood camera.
- **Tried, live, on the sunset frames.** A smoothstep at the same width and strength (0.06, 0.35): the haunch dash goes,
  but a pink sliver stays on the bonnet's far edge (`09-rovente-retro-rim-hood-edge-x4.jpg`, middle). Wider and fainter
  (0.2, 0.15): a whitish haze over the haunch crests, worse. Off: clean, and the bonnet's and haunches' shapes still
  read in the candy's bands (the hood and chase frames).
- **The repair.** The rim is taken off (`car-mats.ts`; `retroCandy` loses its two rim numbers, `car-shape.ts`).
- **Pairs.** `09-rovente-retro-rim-chase-day-x3.jpg`, `09-rovente-retro-rim-chase-sunset-x3.jpg` (the deck from the
  chase camera, x3: START | FIXER | REPAIR), `09-rovente-retro-rim-hood-edge-x4.jpg` (FIXER | smoothstep | REPAIR).

**Cost of R1 and R2.** None. Retro Low draw calls / triangles, identical on START, FIXER and REPAIR in all nine views:
day hood 265 / 501,079, seat 360 / 562,626, chase 400 / 594,725; night 277 / 514,897, 372 / 584,536, 412 / 617,587;
sunset 279 / 509,069, 374 / 570,616, 414 / 602,715. Other cars: the OC Hypercar and the Rossini GT from the chase camera
by day, FIXER against REPAIR, 351 / 582,640 and 395 / 552,257 on both; 0.18 % and 0.13 % of pixels differ, all along
outlines (a sub-pixel pose difference), the paint's flat areas identical. Ultra: the Rovente's seat frame (wheel left,
day) 524 / 2,336,330 on both, 0.03 % of pixels over 8 (cloud noise), the seat band (125,36,42) -> (126,36,42).

### R3. The Founder Edition reveal: no glow pop at the end (must-fix 3, item 4)

- **The fault.** The reveal's target held linear light, tone-mapped only by the copy, so the additive glow under the
  turntable (`reveal.ts` `glowMat`) and the LEDs blended before tone mapping and drew brighter than in the still, which
  blends them in the screen's display space.
- **The repair** (`Game.ts` `revealTarget`, `blitQuad`, `drawStageMSAA`). The target is drawn as the screen is: every
  material tone-maps and encodes to sRGB into it (three r160 does that for a target marked `isXRRenderTarget`, by its
  texture's colour space; the flag does nothing else in this version), so it blends the same way. The copy is a plain
  `ShaderMaterial` (no tone mapping, no encoding). The target is now 8 bits a channel (`RGBA8` named, so the samples
  and the resolved texture share one format), the same rounding as the canvas. Its programs are the screen's own.
- **Measured** (`scripts/pop-stats.py` on `reveal-pop.mjs`'s last playing frame, held at t = 6.2, against the still,
  phone 393 x 852 @3, governor 0.5; START and FIXER are the reviewer's own shots). Rim box luminance p90, playing /
  still, and the share of pixels more than 8 levels apart:

  | Look | START | FIXER | REPAIR |
  |---|---|---|---|
  | Retro Low | 54 / 53, 6.13 % | 67 / 53, 4.76 % | 52 / 53, 2.43 % |
  | Ultra | 53 / 53, 8.44 % | 68 / 53, 4.96 % | 53 / 53, 2.62 % |

  The glow now matches the still, and the end of the reveal changes about half as many pixels as on FIXER and a third
  to two fifths as many as on START (the multisampled frame stays sharp). The 8-bit target (R4) gave the same figures as
  this round's first, half-float build (Retro 52 / 53, 2.43 %; Ultra 53 / 53, 2.61 %).
- **Pairs.** `10-founder-reveal-glow-ultra.jpg`, `10-founder-reveal-glow-retro.jpg` (the turntable's rim, x2: START
  playing | FIXER playing | REPAIR playing | REPAIR still), `10-founder-reveal-pop-ultra-full.jpg`,
  `10-founder-reveal-pop-retro-full.jpg` (the card: FIXER playing | FIXER still | REPAIR playing | REPAIR still).
- **Cost.** The stage's render is unchanged: playing 36 calls, 77,703 triangles (Retro Low) and 150,942 (Ultra); the
  still 33 / 77,173 and 32 / 150,292. One 2-triangle copy quad per tile, as before (2 tiles on Retro Low, 3 on Ultra at
  governor 0.5, 2 on Ultra at full resolution). Memory: see R4.

### R4. A check for the new render path and its memory (must-fix 4, item 4)

- **New check** in the phone group (`tests/regression.mjs`): "the Founder Edition card on an iPhone 393 × 852 @3
  (Ultra): the reveal plays through its multisampled target on WebGL2, and the GPU memory with it open stays under the
  budget". Its own context with the GPU memory model (`tests/gpu-mem.mjs`), Ultra, the frame governor held at full
  resolution (the most memory, and the same figure however busy the machine is). The garage's Founder card must reach
  `revealState.msaa` on WebGL2, a replay must draw its frames through the target (`revealState.msaaFrames`, a counter
  added in `Game.ts` for this), and the model's total and its peak from the menu to the replay's end must stay under
  350 MB. Its name matches the targeted `--check=...|Founder Edition card|...` run.
- **The figures** (the check's own line, peak since the menu):

  | Build | Menu | Reveal open | Peak |
  |---|---|---|---|
  | START (fails the check's first assertion: no target; its memory line) | 302.5 MB | 315.0 MB | 334.0 MB |
  | This round's first build: R3's display-space drawing, the fix pass's half-float target | 302.5 MB | 347.3 MB | 347.3 MB |
  | REPAIR, RGBA8 target | 302.5 MB | 342.8 MB | 342.9 MB |

  Under the budget, but with the garage's Founder stage open on an Ultra phone the model is 7 MB from it; the target
  costs about 8.9 MB of that (13.3 MB as half floats). The fix pass's 290.9 MB was at governor 0.5 with the peak reset
  after the menu's own; this check holds the governor at 1.

## Review and repair: tests

The tests ran from 3:48 to 4:13 AM PT on the final build. The phone and render groups ran with
`GAME_HTML=<scratchpad>/b4/top-speed-ultra.html`, byte-identical to `/home/user/cars-paid-final/top-speed-ultra.html`
(`cmp`; sha256 `df819ec6...`). The rerun ran on the frozen path itself. For the start build's figures, see the fix pass's
Tests above (the same commands); the new check's start-build line is in R4.

**Type check.** `npx tsc --noEmit -p tsconfig.game.json` passes (no output).

| Command | Final build |
|---|---|
| `node tests/regression.mjs --only=phone '--check=garage\|Founder Edition card\|steering wheel\|forearms\|hood from the seat'` | `9/9 passed` (the fix pass's 8 and the new check) |
| `node tests/regression.mjs --only=render,scarlatta,store-founders` | `52/53 passed. Failed: blocky arms ...` (821 s for render) |
| `node tests/regression.mjs --only=render,scarlatta,store-founders '--check=blocky arms'` (rerun alone) | `4/5 passed. Failed:` blocky arms |

- **The failing check, both runs:** `FAIL  blocky arms: the watch band and bangle stand clear of the sleeve or skin under
  them (the Closer, Chadaline)  [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]`. It is not a timing
  failure; the fix pass saw it the same on the start build. No arms or people were touched.
- **The new check, verbatim:** `PASS  the Founder Edition card on an iPhone 393 × 852 @3 (Ultra): the reveal plays
  through its multisampled target on WebGL2, and the GPU memory with it open stays under the budget  WebGL2 true, on
  ultra at pixel ratio 1.5; the target ready 0.0 s after the first reveal; a replay drew 68 frames through it (2 copy
  tiles a frame, card 642 × 362, 36 calls); GPU memory: menu 302.5 MB, reveal open 342.8 MB, after it 340.8 MB, peak
  since the menu 342.9 MB (bufferData); budget 350 MB  (86.1 s)`.
- **The Founder Edition card, final:** `stage 318 × 179 px in a 318 px card; a stage frame 36 calls, 77,703 triangles
  (the phone build)`. **Steering wheel:** `oc-hyper luxury 23 meshes, 12174 triangles`.
- **The new check on the start build** (alone, `--check=Founder Edition card on an iPhone`): `1/2 passed. Failed:` the
  new check, on its first assertion (`the target ready NOT ready`: the start build has no target), with its memory line
  `menu 302.5 MB, reveal open 315 MB, after it 315 MB, peak since the menu 334 MB (bufferData)`.
- Not rerun in this round: the drive-switch GPU memory check (it never opens the garage; nothing this round changes is
  on its path except the toon shader's text, which compiles the same statement for every material but the Rovente's
  paint).

## Review and repair: what is left

- The reviewer's nits not taken in this round (a repair round only fixes the must-fixes):
  - The Rovente's tail from the chase camera is close to maroon-black on Retro Low (day (146,23,32) -> (89,3,9),
    unchanged by this round). Worth a look against the owner's "red tail".
  - The hood's luminance spread is still 6, not the audit's 20.
  - `cockpit.ts`: `hyper = P.interior === 'hyper'` is also true for the Rovente, so an unused `hyperWheel` material is
    made and filed for it. Harmless; gate it on the car id.
  - The hypercar's Retro spokes are a flat mid grey, near black at night (28,34,49).
  - `PROJECT_OC_PROGRESS.md` and `PROJECT_OC_HANDOFF.md` are not updated on this branch (for the merge).
- **Fable sign-off.** The reveal's target is a new render pass, which CLAUDE.md's triage puts in the Fable class: a
  Fable reviewer should sign off on `drawStageMSAA` (now also its `isXRRenderTarget` flag, which leans on three r160's
  internals; a three upgrade must recheck it) before it merges.
- **Memory.** 342.9 MB of 350 with the reveal open on an Ultra phone in the model (the base garage, with no target, is
  already 334.0). A model, not the phone's own figure; the owner's iPhone is the real check.

## Triangle growth per car

None. No change adds a mesh or a triangle to either car.

- The stage reveal adds a 2-triangle copy quad per tile per frame, in the garage only.
- The hypercar's steering wheel: 23 meshes and 12,174 triangles on both builds (the phone check above).
