# Cars round 2, 2026-12-16: the paid cars (OC Hypercar, Rovente)

The morning of 2026-12-16 Pacific. Commits went in between 6:30 AM and 8:06 AM PT. The tests and the cost shoot ran from
7:39 AM to 9:00 AM PT.

- **Branch.** `claude/cars-paid2-2026-12-16`, cut from `5200f8fe3` (v73). Not pushed.
- **Brief.** The round-1 notes (`../paid/README.md`, "Not done") and the audit (`../audit/paid/README.md`). The owner
  named the Rovente's maroon-black tail.
- **Not in this round.** The free cars (the Vela E's hood and the rest) belong to the free-cars agent. The Founder
  reveal's held-back multisampled pass and its memory fix belong to its own review.

**Builds.**
- **START.** `/home/user/cars-v73/top-speed-ultra.html` (v73, `5200f8fe3`).
- **Final.** Frozen at `/home/user/cars-paid2-final/top-speed-ultra.html`, now the repaired build: md5
  `00d7ff6d930a75ca81012e1fa320f958`, built from the "Review and repair" commit's source (at the end of this file).
  - It overwrote round 2's own build (md5 `76dab7e35ddfd1377a7cac3858f990e2`, source `f38f8d722`; the README commit
    after it changed no source).
  - The figures under "Kept", "Per-car cost" and "Tests" were taken on round 2's build. The repair changes only the
    OC Hypercar's garage stage (the Founder Edition reveal), back to START.

**How the pairs were made.** Every pair shoots START and a build with the change from the same cameras, in the same
pose order on one page.
- **Road frames.** `scripts/shoot.mjs`, the round-1 copy of the audit's `shoot-wake.mjs`.
  - Free Drive, I-405 North at 45 %, 40 m/s in lane 2, the hypercar's LED wake held.
  - Phone page 390 x 844 at DPR 2 (780 x 1688).
  - Retro Low draws on `phone`, Ultra on `high`.
- **Garage stages.** `control/gfx/cars-pass2/garage-shoot.mjs`, 393 x 852 at DPR 3, governor 0.5.
- **Founder reveal memory.** `scripts/reveal-shoot.mjs --mem --gov=1`.
- **Measurements.** Boxes with `scripts/box.py` (sRGB mean and luminance p10/50/90). Pairs laid out with
  `scripts/grid.py` and `scripts/stack.py`.
- **Repeatability.** Retro Low draw counts repeat exactly for the same pose order and page sequence. They differ
  between page sequences, so every count below compares like with like.

## Kept, ranked

Ranked by how much each shows. "Item N" is the round's brief order, which the pair files' numbers follow.

### 1. Rovente, Retro Low: the tail reads red from behind, not maroon-black (item 1, the owner's): `9f12b9e6a`

- **What changed.**
  - **The cause.** The round-1 candy put its deepest band on the tail. The tail faces the chase camera squarely and the
    sun not at all.
  - **The fix.** Faces that look back (`vON.z` from 0.45 to 0.75) now get their own light level by day
    (`uRetroCandyTail.x` 1) and their own night gain (`.y` 2) in place of the band's.
  - **Untouched.** The chevrons, the gold R and the mesh grille. The rest of the car keeps its candy bands.
  - **Scope.** Retro's toon twin only (`#ifndef STANDARD`), so Ultra compiles none of it. The factory paint only.
- **Files.**
  - `src/preview/car-mats.ts` (`paint`, RC block)
  - `src/preview/car-shape.ts` (SCARLATTA `retroCandy` gained 2 values)
- **Pair.** `01-rovente-retro-tail.jpg` (day, sunset, night).
  - This pair and the table below were shot on `9f12b9e6a` (this item's own commit), not round 2's final build.
  - The reviewer re-shot the final build, chase tail box: sunset (53,2,4) → (100,2,10), night (46,1,3) → (108,1,11).
    The claim holds.
- **Measured, START → AFTER.**

  | Box | Day | Sunset | Night |
  |---|---|---|---|
  | Chase tail (300,990)-(360,1015) | (89,3,9) → (152,3,21) | (53,2,4) → (100,2,10) | (46,1,3) → (109,1,11) |
  | Chase haunch (275,920)-(330,960) | (195,12,37) → (196,12,38) | (137,27,35) → (138,27,35) | (80,3,10) → (80,3,10) |

- **Cost.** No draw call or triangle. Retro chase day 400 / 594,725 and night 412 / 617,587 on both builds (before
  item 8's shroud).
- **Seen, not fixed.** At night the gold R is the same gold as before. Against a red panel in place of a near-black
  one, its ring reads less. It is still there, and the chevrons read clearly.

### 2. Rovente, Retro Low: the bonnet has shape, a crowned dome over its bands (item 2): `b76b3183d`

- **What changed.** Within 3.5 m of the eye, easing out by 5.5 m (the hood camera's and the seat's bonnet, not the
  chase camera's car):
  - The candy's bands run from deep 0.3 to light 1.0 (the body's are 0.5 to 0.85).
  - The crest (faces within acos 0.985 of straight up) takes 1.35x.
  - Hue is unchanged and the glint is laid on after the candy as before, so the pink glint and the haunch dash are not
    back. Saturation stays 0.97-1.00.
  - Retro toon twin only.
- **Everywhere, not only near the eye** (corrected in the review): the candy has four steps in place of three
  (`retroCandy[4]`, `uRetroCandyBand.x`). The chase camera's car has them too. Its haunch reads the same (the
  reviewer's final-build frames: sunset (137,27,35) → (138,27,35), night (80,3,10) → (80,3,10)).
- **Files.**
  - `src/preview/car-mats.ts` (`o.retroForm`, `uRetroCandyForm`)
  - `src/preview/car-shape.ts` (SCARLATTA `retroForm`, steps 4)
  - `src/preview/car.ts` (passed with the factory paint's candy only)
- **Pair.** `02-rovente-retro-hood.jpg` (hood camera and seat; day, sunset, night).
- **Measured, START → AFTER (hood camera bonnet (0,1250)-(780,1450), luminance p10/50/90).**

  | Time | Bonnet | Spread | Seat band (400,760)-(700,790) |
  |---|---|---|---|
  | Day | 33/36/39 → 27/38/48 | 6 → 21 | (209,6,42) one tone → (242,14,52) lum 56/69/73 |
  | Sunset | 23/35/44 → 20/40/50 | 21 → 30 | (194,3,38) → (229,8,47) |
  | Night | 12/14/16 → 9/14/20 | 4 → 11 | (90,0,14) lum 20 → (120,0,18) lum 22/29/30 |

  - The audit's target was a spread over 20 by day; this reaches 21.
  - The whole bonnet box (0,1180)-(780,1500) by day runs 27 to 50.
  - The chase camera's haunch is unchanged (above).
- **Cost.** None. Retro hood day 265 / 501,079, seat 360 / 562,626 and chase 400 / 594,725 on both builds (before
  item 8's shroud). Sunset and night match too.

### 3. OC Hypercar, Retro Low: clean silver bands by day, slate not periwinkle at night (item 4, audit 6): `a31378be6`

- **What changed.** Only with the eye outside the cabin (`flopOut()`, the eye's object-space position):
  - The toon flop's bands follow the bonnet's crown, not its facets (the normal is eased toward up by 0.5 on faces
    over 0.5-0.85 up).
  - The hood's crest step eases in (0.94-0.995) in place of a hard step at 0.97.
  - At night the silver is desaturated by half and multiplied by 0.68.
  - **The owner's hood band from the seat (tuned 2026-12-07) is untouched.** From the seat `flopOut()` is 0, so the
    seat's pixels come from the old maths. Seat box (0,700)-(780,860): 0 px over 8 levels by day, 1 px (0.001 %) at
    night. In-page variants with the change on and off gave 0 difference.
- **Files.**
  - `src/preview/car-mats.ts` (`flopRetro`, `vEyeO`, `flopOut`)
  - `src/preview/car-shape.ts` (HYPER `flopRetro`)
  - `src/preview/car.ts`
- **Pair.** `04-hypercar-retro-silver.jpg` (hood camera, chase camera and seat; day and night; START shot in the same
  pose order).
- **Measured, START → AFTER.**

  | Box | START | AFTER |
  |---|---|---|
  | Hood camera bonnet by day: the top three tones' share | 35 % (facet patches) | 31 % (three clean arcs) |
  | Hood camera at night (60,1300)-(720,1500) | (76,91,127) lum 75/89/101, periwinkle | (62,68,83) lum 57/69/78, slate (the road is (36,40,49)) |
  | Chase deck (250,880)-(530,960) by day, p90 | 202 (white patches) | 169 |
  | Chase deck at night | (43,52,73) | (30,34,44) |

- **Cost.** None. Retro, same order on both builds:

  | View | Day calls / tris | Night calls / tris |
  |---|---|---|
  | Hood | 266 / 510,908 | 278 / 524,726 |
  | Seat | 366 / 572,879 | 378 / 594,789 |
  | Chase | 403 / 605,548 | 415 / 628,410 |

### 4. Rovente, Retro Low: the deck vents read as dark vents, not a white dotted wireframe (item 3, audit 10): `1a554a829`

- **What changed.**
  - **The cause.** The vents' 8 mm frames shared the rear grille's metal mesh. On Retro that material has only its
    albedo, so it drew the frames as bright one-pixel dashes.
  - **The fix.** The frames are now mapped a whole number of tiles out along u (`DECK_FRAME_U = -200`). That is the
    same wire crossing, so Ultra draws them exactly as before. The toon twin reads it as a flag and draws them a dark
    satin (`uDeckFrame` 0.2).
  - **The grille.** Same material and same look by day and at night, so no black hole.
- **Files.**
  - `src/preview/car-mats.ts` (`metalMesh`)
  - `src/preview/car-body.ts` (the deck mesh's frame uv)
- **Pair.** `03-rovente-retro-deck-vents.jpg` (chase day, sunset and night, plus a close-up).
- **Measured.** Vents box (360,905)-(420,960), luminance p98:
  - Day 179 → 68.
  - Night 63 → 17.
  - p50 is unchanged (60 by day, 9 at night): only the white dashes went.
- **Cost.** No mesh, draw call or triangle added.

### 5. Garage stage: the paid cars' seats and dash show through the glass (item 6, audit 8): `86a667d11`

- **Since the review: the Rovente only.** The OC Hypercar's half is taken out ("Review and repair", R1). Its stage, the
  Founder Edition reveal, is as at START again, with no courtesy light. What follows describes round 2 as committed.
- **What changed.** On the stage only, both paid cars get:
  - A courtesy light (a warm point light, 0xffe4c4, intensity 6, range 1.15 m, at seat height 0.92 m, z -0.12).
    - The hypercar's light comes up with the room (`sc.light[0] * up`), so the Founder Edition's reveal still opens
      dark.
    - An earlier try (intensity 5, range 1.8, z -0.3) lit the door mirrors red and tan, so it was pulled in.
  - Their silhouette cabin in their own trim's tones: the hypercar's charcoal buckets on a dark dash, and the
    Rovente's cream seats on oxblood.
  - Glass opacity 0.6 in place of 0.86.
  - These are clones of the shared materials, with the same programs, freed with the stage.
  - The car on the road, its cabin and its glass are as they were.
- **File.** `src/preview/reveal.ts` (`STAGE_CABIN`).
- **Pair.** `06-paid-cabins-on-stage.jpg` (a close-up, then the whole stage on Ultra and Retro Low).
- **Measured.** Side-glass box (505,178)-(590,212), luminance p50:
  - OC Hypercar 13 → 51.
  - Rovente 19 → 46.
- **Limit.** The audit's windscreen box stays near-black: it is the room's dark reflection on the windscreen, not the
  cabin. Hypercar (5,5,7) → (8,8,10); Rovente p90 16 → 47.
- **Cost.** Stage draw calls and triangles are unchanged:
  - Hypercar Ultra 32 / 150,292.
  - Hypercar Retro 33 / 77,173.
  - The Rovente's stage renders stills.
- **Founder reveal GPU memory.** The suite's model on the reveal at Ultra (`scripts/reveal-shoot.mjs --mem --gov=1
  --times=1.2,4`):

  | Build | Peak | At t=4 |
  |---|---|---|
  | START (two runs) | 334 MB, 334 MB | 266.5 MB |
  | Item 6's build, first run | 343 MB | 257.5 MB |
  | Item 6's build, rerun | 334 MB | 257.5 MB |
  | The build before item 6 (no stage change) | 334 MB | 257.5 MB |
  | Final | 334 MB | 257.5 MB |

  - The one 343 MB peak did not repeat; the rerun of the same build and the final both peak at 334, as START does.
  - The peak comes at a buffer upload (`peakAt bufferData`) after the menu (the menu's own peak is 303.8 MB on every
    build).
  - The page's total at t=4 is 9 MB under START's. That holds on the build before item 6 too, so it is not from the
    stage change.
  - This is not the owner's 343-of-350 note. That one is the held-back multisampled reveal, which is not in this
    branch.

### 6. OC Hypercar, Retro Low: the wheel's spokes read as lit metal at night (item 5): `4e39e528e`

- **What changed.**
  - At night the `hyperWheel` brushed silver's toon twin takes the luminance of its own light, in the cabin displays'
    warm white (`CABIN_FILL_NIGHT`), times 2.2.
  - Blended by the night factor (`uRetroFloor.b * 4`).
  - By day and on Ultra the material is as it was.
- **File.** `src/preview/cockpit.ts` (`wheelAlu`, the `aluNight` patch).
- **Pair.** `05-hypercar-retro-spokes-night.jpg`.
- **Measured.** Spoke box (180,1130)-(260,1190), wheel turned left, Retro:

  | Case | Colour | Lum |
  |---|---|---|
  | Night START | (28,34,49), hue 222 | 32 |
  | Night AFTER | (66,62,55) | 58 |
  | Ultra's warm brushed streak at night (for reference) | (62,42,23) | 44 |

  - Day is unchanged at (124,126,126).
  - Gains of 1.6 (lum 46) and 3.0 (lum 74) were tried; 2.2 was kept.
- **Limit.** It is a flat warm band with no anisotropic streak. Retro's toon has no specular lobe to stretch.
- **Cost.** No mesh or draw call.

### 7. Rovente, garage stage: the strip lights lie on the nose as smooth arcs (item 7, audit 9): `54111dec3`

- **What changed.** On the stage's own build of the car only:
  - The paint's normals ahead of z -1.2 (the nose dome and the pods' fronts, eased from -1.5) are low-passed: eight
    passes over each vertex's edge neighbours.
  - A crease over 25 degrees is kept (`car-kit smoothNormals`).
  - The nose's shape and triangles are unchanged, and so is the car on the road.
- **Files.**
  - `src/preview/car-kit.ts` (`smoothNormals`)
  - `src/preview/reveal.ts`
- **Pair.** `07-rovente-nose-stage.jpg` (Ultra and Retro Low stages). The kinked, dented reflection lines are now
  smooth arcs.
- **Cost.** Normals only. No triangle or draw call.

### 8. Both paid cars, from the seat: the corner shroud at the windscreen's foot is smoother, partial (item 8, audit 2): `f38f8d722`

- **What changed.**
  - The suede panel that closes the corner where the windscreen, the A-pillar and the side glass meet the dash has
    more rows: 28 on Ultra and 18 on the phone (was 18 / 12).
  - After `keepInside`, each line of points down its length is smoothed: three passes of a 1-2-1 average, ends held.
  - Then the points are kept inside again.
- **Result.**
  - The Rovente's stray dark tab under the panel is gone.
  - Both cars' lower edge runs smoother.
- **Not fixed.**
  - The black square notch at the pillar's base: that is a separate dark part, not the shroud.
  - The pale sliver between the pillar and the shroud.
- **File.** `src/preview/cockpit.ts` (the `hyper` interior's corner shroud, so the paid cars only).
- **Pair.** `08-corner-shroud-seat.jpg` (Retro and Ultra, both cars).
- **Checks.** The scarlatta hands checks and the phone forearms check pass on the final build (below).
- **Cost.**
  - Retro seat: +168 triangles per car (Rovente 539,430 → 539,598; hypercar 572,879 → 573,047), the same draw calls
    (307 and 366 in that page sequence).
  - Ultra: +720 per car (seat: hypercar 2,348,205 → 2,348,925, Rovente 2,479,186 → 2,479,906; same calls). See
    "Per-car cost".

### 9. Rovente cockpit: no longer builds the hypercar's unused wheel material (item 9, the nit): `9893ca437`

- **What changed.**
  - `cockpit.ts` made the `hyperWheel` brushed silver for every `hyper` interior, the Rovente's included. The Rovente
    wears its own wheel (`scarlattaWheelMats`).
  - The material is now made for `oc-hyper` only.
  - A probe on the Rovente's seat (the build with items 1-5 and 9; the line is unchanged since) lists 77 cabin
    materials, without `wheelAlu`. No START probe was run.
- **File.** `src/preview/cockpit.ts`.
- **Visible change.** None.

## Per-car cost

One page per build, the hypercar then the Rovente, Retro Low then Ultra, by day:

```
node scripts/shoot.mjs <build> <out> --looks=retro,ultra --views=hood,seat,chase --steer=straight \
  --car=oc-hyper,rossini-scarlatta --time=day
```

| Car, view | START calls / tris | Final calls / tris | Change |
|---|---|---|---|
| Hypercar, Retro hood | 266 / 510,908 | 266 / 510,908 | 0 |
| Hypercar, Retro seat | 366 / 572,879 | 366 / 573,047 | +168 tris |
| Hypercar, Retro chase | 403 / 605,548 | 403 / 605,716 | +168 tris |
| Rovente, Retro hood | 317 / 523,987 | 317 / 523,987 | 0 |
| Rovente, Retro seat | 360 / 562,626 | 360 / 562,794 | +168 tris |
| Rovente, Retro chase | 400 / 594,725 | 400 / 594,893 | +168 tris |
| Hypercar, Ultra hood | 443 / 2,234,583 | 443 / 2,234,583 | 0 |
| Hypercar, Ultra seat | 636 / 2,348,205 | 636 / 2,348,925 | +720 tris |
| Hypercar, Ultra chase | 815 / 2,514,049 | 810 / 2,512,049 | traffic noise (see below) |
| Rovente, Ultra hood | 771 / 2,382,414 | 764 / 2,378,742 | traffic noise |
| Rovente, Ultra seat | 859 / 2,479,186 | 859 / 2,479,906 | +720 tris |
| Rovente, Ultra chase | 941 / 2,602,808 | 941 / 2,603,528 | +720 tris |

- **The only geometry growth is item 8's shroud**, inside the cabin: +168 triangles per paid car on Retro Low and +720
  on Ultra, in every view that draws the cabin.
- **No new draw call** on Retro Low.
- **Free cars.** The shroud is built for the `hyper` interior only, so the free cars do not grow.
- **The garage stage** is unchanged in draw calls and triangles (item 6).
- **Ultra.** Two Ultra views differ by 5-7 calls between the two pages. Ultra's world is not repeatable run to run
  (traffic and cloud reflections drift on real time).
  - Every Retro view repeats exactly.
  - The car boxes on Ultra differ only by scattered edge noise: hypercar chase 1.1 % of pixels over 8 levels, hood
    0.3 %; Rovente chase 0.07 %, hood 0 %.
  - So items 1-4, which are Retro-only, leave Ultra as it was.
- **iPhone memory ceiling.** The phone group's 350 MB check (`--check=mid-drive switch to Ultra --phone-seed`, the
  same random sequence on both builds) reads the same on START and final: switch peak 273.4 / 273.8 MB, budget
  350 MB.

## Tests

Run from `top-speed-ultra/` with `GAME_HTML=<build>` before each command. Final =
`/home/user/cars-paid2-final/top-speed-ultra.html`, START = `/home/user/cars-v73/top-speed-ultra.html`.

- `npx tsc --noEmit -p tsconfig.game.json`: exit 0, no output.
- `node tests/regression.mjs --only=render,scarlatta,store-founders`:
  - **Final:** `52/53 passed. Failed: blocky arms: the watch band and bangle stand clear of the sleeve or skin under
    them (the Closer, Chadaline): [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]` (exit 1).
  - **START:** `52/53 passed.` The same single failure, verbatim (exit 1). It is the known pre-existing one.
- `node tests/regression.mjs --only=phone '--check=garage|Founder Edition card|steering wheel|forearms|hood from the seat'`:
  - **Final:** `8/8 passed` (exit 0).
  - **START:** `8/8 passed` (exit 0).
  - The filter also matches "iPhone safe areas" (its name says "garage").
  - The Founder Edition card: 36 calls, 77,703 triangles on both.
- `node tests/regression.mjs --only=phone '--check=mid-drive switch to Ultra' --phone-seed`:
  - **Final:** `2/2 passed`.
  - **START:** `2/2 passed`.
  - Both read: Retro Low 102.2 MB; switch peaks 273.4 and 273.8 MB; budget 350 MB.
- **The forearms check, rerun alone** (`--only=phone --check=forearms`):
  - In the group runs the hypercar's left hand read 76.7 % seen on final and 79.4 % on START, at 101 mph. Both are
    over the 70 % floor.
  - Run alone on both builds, the numbers are identical: Lhand 75.7 % / 74.3 %, Rhand 88.3 %, forearms 100 %,
    at 95 mph. `2/2 passed` on both.
  - So the group-run difference is the run's speed and pose, not the shroud.
- **The scarlatta hands checks** (in the first command) pass on both: no skin inside the rim, 0.53 mm nearest; none
  inside the cabin's other parts.

## Found, not fixed

- **The hypercar cabin's tick lights.** When the Rovente is shot before the hypercar in the same page, the hypercar's
  small cabin tick lights draw in the Rovente's orange accent, not their blue. It shows on START too: a carry-over
  between cars, not from this round. Pairs here were shot in an order that avoids it.
- **The gold R at night** reads less against the redder tail (item 1).
- **Item 8's notch and sliver** (above).

## Not done

- **Item 8 is partial.**
  - The black square notch at the A-pillar's base is a separate dark part at the pillar's foot. Closing it means
    reshaping or hiding that part, which the hands and forearms checks also watch. Not attempted this round.
  - The pale sliver between the pillar and the shroud is also still there.
- **Item 6's windscreen box.** It stays near-black on the stage: it is the room's reflection on the windscreen. The
  cabin now reads through the side glass.
- **Item 5 has no anisotropic streak** on Retro. The spokes are a warm lit band at night.
- **Not checked.** The Founder Edition reveal's opening frames (before t=1.2 s) with the cabin light, and the reveal
  on Retro.
  - The light is tied to the room's rise (`up`), so it should open dark.
  - What was seen: the Ultra reveal at t=1.2 and 4 s (`scripts/reveal-shoot.mjs`). The final matches START except
    that the seat shows through the glass in its trim. Pixels over 8 levels: 0.5 % and 0.8 %. Mean luminance 34.0 →
    34.2 and 37.7 → 38.1.

## Scripts

- `scripts/shoot.mjs`: the road frames. `--looks --views --steer --car --time --variants`.
- `scripts/reveal-shoot.mjs`: the Founder reveal with `--mem`.
- `scripts/box.py`: box statistics.
- `scripts/grid.py` and `scripts/stack.py`: pair layout.
- `scripts/diff.py`: whole-frame difference.
- `scripts/detail.py` and `scripts/panels.py`: labelled crops.
- `data/cost-start.json` and `data/cost-final.json`: the per-car cost shoot's counts.
- `data/reveal-mem-*.json`: the reveal memory runs.
  - `rv-start` and `rv2-cars-v73` are START.
  - `rv2-b7` is the build before item 6.
  - `rv-b11` and `rv2-b11` are item 6's build (343, then 334).
  - `rv3-final` is the final.
- `compare.jpg`: the best pairs on one sheet (items 1-4 and 6).
- Added in the review and repair:
  - `scripts/stage-shoot.mjs`: the garage stage, also logging `buildMs`.
  - `data/repair-reveal-*.json`: the reveal runs (START, ROUND 2 on Ultra, REPAIR).
  - `data/repair-stage-wide.log`: the wide stage's counts.
  - `data/repair-test-*.log`: the test runs.

## Review and repair (2026-12-16, 9:18 to 10:01 AM PT)

One reviewer and this one repair round. The verdict was not ready to ship, with one must-fix, one drop and seven nits.

- **The reviewer's frames.** `/home/user/cars-review2-paid2/`, outside the repo.
- **Builds compared.**
  - START: `/home/user/cars-v73/top-speed-ultra.html`.
  - ROUND 2: `4e696dd07`, md5 `76dab7e3...`, the reviewer's "final".
  - REPAIR: this round's build, now frozen at `/home/user/cars-paid2-final/top-speed-ultra.html`, md5 `00d7ff6d...`.
- **The shoots repeat exactly.** Shot here with `scripts/reveal-shoot.mjs`, START's Retro frames (0.3, 0.8, 1.2 and 4 s)
  and its Ultra frames (1.2 and 4 s) are byte-identical to the reviewer's START frames. ROUND 2's Ultra frames (1.2 and
  4 s) are byte-identical to the reviewer's ROUND 2 frames. So the reviewer's ROUND 2 Retro frames serve as that column
  in the pairs.

### R1. The Founder Edition reveal: no tan hump over the roof (the must-fix and the drop, item 6)

- **The fault.** Round 2 gave the OC Hypercar's stage three changes:
  - a warm courtesy light (intensity 6, 0xffe4c4);
  - lighter seat silhouettes (0x56585f);
  - glass at 0.6.

  That stage is the Founder Edition's reveal. The seat backs and bulkhead sit inside the canopy's upper glass dome. The
  dome is invisible against the black room, so the lit seats read as a tan fin over the roof line. It showed in the
  reveal's profile pass and in its hero still, and in warm tan, not the car's own charcoal cabin.
- **The repair: the drop, as written** (`src/preview/reveal.ts`).
  - The `'oc-hyper'` entry is out of `STAGE_CABIN`.
  - The reveal's `cabinLight.intensity` line is gone.
  - The light's condition is START's own again (`car !== FOUNDER_CAR`), so the hypercar's stage has no courtesy light,
    as at START.
  - The Rovente's half of item 6 is kept as round 2 left it.
- **Not tried: the reviewer's other path** (a charcoal cabin and a cool light kept below the rail). It would be new work
  on the car whose reveal the owner has queued for its own review, and this round only repairs.
- **Measured.** `scripts/reveal-shoot.mjs --gov=1 --mem --times=0.3,0.8,1.2,4`, on the phone (393 x 852 @3), on both
  looks.
  - **All eight REPAIR frames are byte-identical to START's** (`cmp`). The roof band (380-620, 140-200) is START's
    again. The reviewer's tan pixels there are gone (Ultra at 1.2 s, for example: START (14,16,19), ROUND 2
    (101,94,86)).
  - Retro Low's frames are identical too, so nothing else in round 2 reaches the Founder reveal. Item 4's silver is
    off-stage.
- **The garage stage at desktop size.** `scripts/stage-shoot.mjs` is new: a copy of cars pass 2's `garage-shoot.mjs`
  that also logs `buildMs`. Run on Ultra at 1440 x 900:
  - The hypercar's stage is byte-identical to START's.
  - The Rovente's stage is byte-identical to ROUND 2's (the reviewer's frame), so its half of item 6 and item 7 are
    kept.
  - Logs: `data/repair-stage-wide.log`.
- **Pairs.**
  - `09-founder-reveal-roof-repair.jpg`: START | ROUND 2 | REPAIR, the roof line, x1.5. Ultra and Retro Low at 0.3,
    0.8, 1.2 and 4 s.
  - `10-stage-wide-cabins-repair.jpg`: the wide Ultra stage, both paid cars.
  - `06-paid-cabins-on-stage.jpg` and `compare.jpg` still show ROUND 2's hypercar cabin. That half is now gone.
- **Cost.**
  - **The reveal's calls and triangles.** 36 calls and 77,703 triangles on Retro Low, 36 and 150,942 on Ultra. The
    same on START, ROUND 2 and REPAIR.
  - **Point lights.** The Founder scene has none again, as at START (ROUND 2 had one). That also settles nit 6.
  - **GPU memory model** (`data/repair-reveal-*.json`). MB; "peak" is the peak since the menu.

    | Build | Retro Low total / peak | Ultra peak | Ultra total at 0.3 / 0.8 / 1.2 / 4 s |
    |---|---|---|---|
    | START | 129.9 / 145.1 | 334 (`bufferData`) | 258.2 / 257.5 / 244.3 / 243.0 |
    | ROUND 2 | 129.9 / 145.1 (the reviewer's run) | 334 (`bufferData`) | 258.2 / 257.5 / 244.3 / 243.0 |
    | REPAIR | 129.9 / 145.1 | 334 (`bufferData`) | 258.2 / 257.5 / 244.3 / 243.0 |

    The Ultra menu snapshot read 301.9 (START), 288.5 (ROUND 2) and 288.6 (REPAIR).

### The nits

- **Taken** (notes only; no code change but a comment):
  - **Nit 2 (item 2's note).** The four candy steps apply everywhere, not only near the eye. Corrected under item 2
    above and in the `car-shape.ts` comment on SCARLATTA's `retroForm`. The build's md5 is `00d7ff6d...` with or
    without that comment.
  - **Nit 3 (item 1's pair was shot on `9f12b9e6a`).** The reviewer's final-build figures are added under item 1.
  - **Nit 6 (a point light in the Founder scene).** Settled by R1.
- **Not taken** (not one-line safe fixes; for the next car round):
  - **Nit 1 (the hypercar's silver on Retro Low).** It reads darker at sunset and at night than the pairs showed. The
    reviewer's sunset chase deck: p90 169 → 127, median 106 against the road's 107. A gentler night factor (0.68) or a
    lower N.V window is a retune that needs its own sunset and night pairs.
  - **Nit 4 (the gold R at night).** It nearly disappears against the redder tail: badge (51,4,4) → (115,4,13). It
    needs its own night level.
  - **Nit 5 (the bullseye on the Rovente's bonnet from the seat).** A matter of taste.
  - **Nit 7 (`smoothNormals`' time on the main thread).** Not measured: it needs a measurement, not a fix.
    `stage-shoot.mjs` logs `revealState.buildMs`. The Rovente's stage is built as a neighbour's still before it is
    centred, so it reads 0 there. A timer round `smoothNormals` (or a probe that opens the Rovente first) is the way.

### Seen, not fixed

- **The Rovente's stage has the same kind of lit shape over its roof line**: its seat backs through the upper glass.
  - It is there on START too, from START's own courtesy light.
  - Round 2's stronger light makes it a little brighter. On the wide Ultra stage, box (465,100)-(545,135): mean
    (26.9,28.6,29.9) → (34.0,34.9,35.5), luminance p90 71 → 87.
  - The review keeps the Rovente's half, so it stays. Worth a look in the next car round: a cooler light kept below
    the rail, or the reviewer's dark-dome rule.

### Tests (REPAIR)

The tests ran from 9:36 to 9:59 AM PT on `/home/user/cars-paid2-final/top-speed-ultra.html` (`GAME_HTML`), from
`top-speed-ultra/`. Another agent's render and phone groups shared the machine for most of that time. The logs are in
`data/repair-test-*.log`.

- **Type check.** `npx tsc --noEmit -p tsconfig.game.json`: exit 0, no output.
- **`node tests/regression.mjs --only=render,scarlatta,store-founders`**: `51/53 passed. Failed:` (exit 1). Two checks
  failed:
  - `blocky arms: the watch band and bangle stand clear of the sleeve or skin under them (the Closer, Chadaline):
    [{"ch":"","why":"no metal mesh","names":["skin","sleeves"]}]`. This is the known one, the same on START and
    ROUND 2. No arms or people were touched.
  - `OC Hypercar: seat, beams from the blades, brake bar and haze, turn signals, reversing lamps (M2): low-speed turns:
    [{"steer":-1,"v":10.76,"signal":1},{"steer":1,"v":2.54,"signal":1}]`. In the group run the left turn came at
    10.76 m/s; run alone it came at 2.57. So the car entered the check in a different state from the group's drive.
    That is the run's state, not the change, which touches only the garage stage.
- **The M2 check rerun alone**, `node tests/regression.mjs --only=render '--check=turn signals, reversing lamps (M2)'`:
  `2/2 passed`. Its turns ran at 2.57 and 2.56 m/s.
- **`node tests/regression.mjs --only=phone '--check=garage|Founder Edition card|steering wheel|forearms|hood from the
  seat'`**: `8/8 passed` (exit 0).
  - The Founder Edition card: 36 calls, 77,703 triangles.
  - The forearms: Lhand 77.9 % and 76.7 % in its first two poses, at 101 mph.
- **The memory ceiling** (extra), `node tests/regression.mjs --only=phone '--check=mid-drive switch to Ultra'
  --phone-seed`: `2/2 passed`.
  - Retro Low 102.2 MB; switch peaks 273.4 and 273.8 MB; budget 350 MB.
  - The same as START and ROUND 2: 76 MB of margin.

### Budgets after the repair

- **Triangles per car.** As under "Per-car cost": +168 per paid car on Retro Low and +720 on Ultra (item 8's shroud).
  R1 adds none.
- **Draw calls.** No new Retro Low draw call.
- **The Founder reveal.** As START in calls, triangles, lights, frames and the memory model.
