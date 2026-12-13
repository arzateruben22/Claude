# Driving back from Anaheim · December 13, 2026

Free Drive now has 22 signed entrances leading to I-5 North and South, CA-57 North and South, and CA-22 West. Look for the green spurs on the street map. The City Drive has both I-5 directions. Select a destination in the navigation panel if you want the existing placement shortcut. The two CA-22 transfers at 339 and 1016 still lack the streets needed for continuous travel. [Source verification](entrances/README.md)

## Independent visual rating

GPT-6.3 Astra reviewed the image pairs with the builds labelled A and B, without code or change notes. A was the revised build. The test weights the roads most heavily because that is the primary change. These are subjective still-image scores for the sampled locations. They do not assess gameplay, device performance or the whole game's visual quality.

| Area | Weight | Original | Revised |
| --- | ---: | ---: | ---: |
| Road continuity and appearance | 50% | 4/10 | 7/10 |
| Cockpit | 25% | 7/10 | 7/10 |
| Seated poses | 25% | 5/10 | 6/10 |
| **Weighted sample** | | **5.00/10** | **6.75/10** |

The reviewer found the new ramp legible at phone size. At 124 the reviewer preferred the old yellow edge and uniform shoulder, and still noticed the foreground barrier change. Other weaknesses included intersecting markings at 321, a signpost at the right of the chase view, the crosswise colour seam at 472 and dark surroundings at night. The cuffs barely registered at phone scale. Hands no longer sank into the ledge, though they can hover and the seated posture still looks stiff.

## A phone-sized visual comparison

These are unedited game captures. The baseline is the previous PR head `e64bc86`. The two columns use matching camera placements, quality, time, weather and traffic seeds in headless Chromium with SwiftShader. All road shots use Low Standard. The cockpit is Retro Low. The seating studio uses the actual characters with simplified furniture.

The baseline has no outbound road at the new coordinates. The comparison deliberately shows that missing coverage. We positioned the camera and car there for both captures. The old game could not drive through the grass to the freeway. The two frames 4 cm apart in each crossing show what changes as the simulation hands over.

| View | Before | After |
| --- | --- | --- |
| State College, I-5 North entrance | ![Old corner](frames/before/472-0-day.png) | ![Signed entrance](frames/after/472-0-day.png) |
| 32 m along that entrance | ![Old coverage at 32 m](frames/before/472-32-day.png) | ![Highway preview](frames/after/472-32-day.png) |
| 32 m at night | ![Old night](frames/before/472-32-night.png) | ![New night](frames/after/472-32-night.png) |
| I-5 South from The City Drive | ![Old fork](frames/before/321-15-day.png) | ![Signed fork](frames/after/321-15-day.png) |
| I-5 exit 124, 2 cm before | ![Original approach](frames/before/124-day--0.02.png) | ![New taper](frames/after/124-day--0.02.png) |
| Same exit, 2 cm after | ![Old apron](frames/before/124-day-0.02.png) | ![Revised apron](frames/after/124-day-0.02.png) |
| Night, 2 cm before | ![Original night](frames/before/124-night--0.02.png) | ![New approach at night](frames/after/124-night--0.02.png) |
| Night, 2 cm after | ![After entry at night](frames/before/124-night-0.02.png) | ![New night transition](frames/after/124-night-0.02.png) |
| GT left lock | ![Old sleeve](frames/before/wheel-left.png) | ![New cuff](frames/after/wheel-left.png) |
| GT right lock | ![Old sleeve on right](frames/before/wheel-right.png) | ![New cuff on right](frames/after/wheel-right.png) |
| Window ledge | ![Hand under ledge](furniture/before-window-jas-cruz-118.png) | ![Hand above ledge](furniture/after-window-jas-cruz-118.png) |
| Patio | ![Old high-top](furniture/before-patio-marcus-bell-79.png) | ![New spacing](furniture/after-patio-marcus-bell-79.png) |

## Crossing measurements

The percentage is the share of pixels with a mean absolute RGB-channel change of 24 or more over 4 cm of travel. This includes vehicle movement, sky, shadows and traffic. A lower number here indicates less of a jump. It cannot tell us whether a driver likes the look.

| Location | Original | Revised |
| --- | ---: | ---: |
| 124 by day | 10.18% | 5.17% |
| 124 at night | 6.26% | 1.07% |
| 209 by day | 10.67% | 6.37% |
| 149 by day | 12.59% | 9.69% |
| 472 toward I-5 North | No road | 0.81% |

| Revised outbound view, just before | Revised outbound view, just after |
| --- | --- |
| ![Still in city physics](frames/after/472-69.98-day.png) | ![Now in freeway physics](frames/after/472-70.02-day.png) |

The reverse view holds the same 25 city tiles across the line. It loads highway meshes within 330 m of the crossing, clips both layers to one plane and carries the preview cars into normal traffic. Over the ramp we ease the vertical difference between the district plane and the freeway. Once behind the car, the local view is released at 10 m. All 22 simulation switches retained the horizontal pose, heading and speed exactly. Largest vertical travel over the whole 120 Hz tick was 1.39 mm. All 1,908 preview driver instances across those trials were retained. The inbound check retained 376 of 376 local drivers, including 252 on render lists. [Observations](observations.json)

Three independent simulated drivers reached the I-5 carriageways. Ramps 321 and 355 start from the through street. Trial 472 starts one metre onto the ramp. The longest 50 ms step was 0.668 m. An initial 70 s run stopped 1.83 m short on 472. With a 90 s allowance all three finished without repositioning.

The first boundary test inadvertently carried demo throttle and jumped nine metres. The corrected setup exposed a genuine missing edge tile on 1055. Pinning the city window to the crossing fixed that failure. The initial wall geometry also crossed an adjacent ramp. We now check each side against actual nearby carriageways at deck height. The two models still differ in pavement colour, elevation outside the lane, roadside props and skyline. Brief changes are possible as the preview appears and the rear view retires.

## High and phone checks

The first Low → Ultra → Low return test failed the 12 MB recovery allowance. Its 105.7 → 285.6 → 149.7 MB readings exposed retained freeway maps. The old preset is now inventoried before removing the preview. The second run passed at 115.9 → 290.7 → 118.4 MB, with no lost WebGL context. The separate phone regression passed two cycles, peaking at 284.6 MB. Both used 393 × 852 at device scale 3. Physical phone measurements remain open.

High now excludes freeway cars beyond the overlap's visibility range. Once in town, the High Free Drive camera omits drivers over 70 m behind it. All 29 remained in simulation and appeared in the union of forward and rear views. This final camera change kept all four captured frames pixel-identical to the preceding build. The final high-quality timing results compare the new output against the original PR head.

| Ramp 124 position | Median readback time before | After | Change |
| --- | ---: | ---: | ---: |
| −16 m | 3,012.5 ms | 2,683.0 ms | −10.94% |
| −0.02 m | 1,545.5 ms | 1,410.5 ms | −8.74% |
| +0.02 m | 1,090.5 ms | 1,072.0 ms | −1.70% |
| +12 m | 1,087.0 ms | 1,060.5 ms | −2.44% |

This is a relative software-render comparison. The runs alternate build order and exclude the first two warm-up pairs. Over 24 measured pairs, median time fell 8.19% and mean time fell 3.54%. The single worst sample rose from 3,717 to 3,996 ms. The earlier build showed a 3.07% median regression at +12 m over 38 pairs, prompting the camera change. Full timing arrays are in [observations.json](observations.json), always in baseline then revised order. The last run is labelled `camera-high`.

## Other evidence

- [Cockpit masks, lamp fit and camera tolerances](cockpit/README.md)
- [Window reach, patio clearance and navigation](furniture/README.md)
- [Emergency stops, difficulty and the remaining human playtest](pursuit/README.md)
- [Signed local competition, moderation and deployment limits](club/README.md)

## Reproduction

Use the frozen baseline in `base`. For a fresh run, save the new build to both `polish` and `camera` under `tests/out/return/`. The original comparison used those names for the visual pass and the final High optimisation. Run these from the game directory. The retained inbound baseline in `tests/out/followup/now-low-*.png` comes from the previous run. Its verified HTML is byte-identical to the freshly frozen baseline. For a fresh comparison, run the approach script on the original as well and supply those frames to the measurement script.

```sh
z=tests/out/return
d=control/gfx/return-2026-12-13
node tools/anaheim/entrances.mjs
node tests/anaheim-graph.mjs
node tests/anaheim-entrances-data.mjs
node tests/anaheim-approach.mjs "$z/polish/top-speed-ultra.html"
node tests/anaheim-entries.mjs "$z/polish/top-speed-ultra.html"
node tests/anaheim-return.mjs "$z/polish/top-speed-ultra.html"
node "$d/drive.mjs" "$z/polish/top-speed-ultra.html"
node "$d/return.mjs" "$z/base/top-speed-ultra.html" original
node "$d/return.mjs" "$z/polish/top-speed-ultra.html" polish
node "$d/approach.mjs" "$z/polish/top-speed-ultra.html" polish
python3 "$d/measure.py"
node tests/anaheim-overlap-budget.mjs "$z/polish/top-speed-ultra.html" --outbound
node "$d/approach.mjs" "$z/base/top-speed-ultra.html" original high "$z/camera/top-speed-ultra.html"
node tests/anaheim-visibility.mjs "$z/camera/top-speed-ultra.html"
```
