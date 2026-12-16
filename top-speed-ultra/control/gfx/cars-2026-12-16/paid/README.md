# Cars pass 2026-12-16, the paid cars: fixes (OC Hypercar Founder Edition, Rovente)

The night of 2026-12-15/16. The fixes were committed between 12:51 AM and 1:34 AM PT, and the tests ran after. Branch `claude/cars-paid-2026-12-16`, cut from `a4f195300`.
Not pushed. The audit this works from is `../audit/paid/README.md` (its ranked list, worst first).

- **The start build.** `/home/user/cars-start/top-speed-ultra.html` (a4f195300).
- **The final build.** Frozen at `/home/user/cars-paid-final/top-speed-ultra.html` (source `9660f0b54`; the commits
  after it are this README and the sheet).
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
  the eye, a thin rim of sky at the silhouette, and a night gain so it reads crimson, not maroon.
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
    the buffer in tiles, with one full-screen quad each, which tone-maps as before.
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

## Triangle growth per car

None. No change adds a mesh or a triangle to either car.

- The stage reveal adds a 2-triangle copy quad per tile per frame, in the garage only.
- The hypercar's steering wheel: 23 meshes and 12,174 triangles on both builds (the phone check above).
