# Anaheim ramp review · December 13, 2026 Pacific

The comparison starts from PR #12 at `cd27304`. Camera position, time, weather and traffic seed are matched. The car is stationary for the captures. The two views at a crossing are four centimetres apart. Separate driving tests use the simulation and steering inputs.

## Blind visual reviews

Two independent GPT-6.3 Astra assessments each saw 18 pairs of unlabelled stills. Each assessment compared a candidate with the same original build. In the first review the candidate was A. In the second it was B. The road shots were taken on Low, with two wheel angles each on Retro Low and High. Three seating studio views completed each set. The weighting was fixed before review.

| Subject | Weight | Original → first pass | Original → final candidate |
| --- | ---: | ---: | ---: |
| Roads | 50% | 62 → 76 | 59 → 73 |
| Cockpit | 25% | 68 → 75 | 65 → 72 |
| Seated poses | 25% | 59 → 77 | 49 → 69 |
| Total out of 100 | | 62.75 → 76 | 58 → 71.75 |

The judges used different absolute scales even for the same control frames. Compare each candidate to its own control. Both preferred the revised grip and the resting hands. The first review identified the smaller I-5 South board and the foreground concrete disappearing as the wheels crossed. The final candidate places signs nearer the turn where clear, and keeps the last piece of freeway for the chase camera. The second reviewer found both easier to follow.

Remaining concerns include the distant sign at the start of entrance 472, the bright board against the dark roadside at night, the apparent crossing of the lines at 321 despite geometric separation, the lower thumb and partially obscured gauges. A stool foot looks unsupported mid-gesture and the seat edge can be hard to see in profile. The scores cover still images. They say nothing about measured frame rate, handling or readiness to ship.

## What changed from the driver's seat

| Standard Low, clear weather | Before | After |
| --- | --- | --- |
| State College, I-5 North, 32 m | ![Blocked edge and crossing paint](before/472-32-day.png) | ![Overhead board and a clear lane](after/472-32-day.png) |
| The same entrance after dark | ![Dark entrance](before/472-32-night.png) | ![Downlight and reflective board](after/472-32-night.png) |
| The City Drive, I-5 South fork | ![Overlapping paint](before/321-15-day.png) | ![Open fork](after/321-15-day.png) |
| Exit 124, two centimetres before the cut | ![Old approach](before/124-day--0.02.png) | ![Matched paint](after/124-day--0.02.png) |
| Exit 124, two centimetres after | ![Old shoulder](before/124-day-0.02.png) | ![Blended shoulder](after/124-day-0.02.png) |
| Exit 124, night | ![Old night](before/124-night-0.02.png) | ![New night](after/124-night-0.02.png) |
| East Gene Autry Way, exit 149 | ![Cross-street markings](before/149-day-0.02.png) | ![Protected inside edge](after/149-day-0.02.png) |
| Window seat, Jas | ![Hands before](before/window-jas-cruz-118.png) | ![Hands resting on ledge](after/window-jas-cruz-118.png) |
| Patio seat, Marcus | ![Patio before](before/patio-marcus-bell-118.png) | ![Patio hand placement](after/patio-marcus-bell-118.png) |

The [Retro Low and High cockpit comparisons](cockpit/README.md) use saved camera lenses and matching wheel angles. The seating studio uses the game's character rigs and simplified fixtures. The [Pursuit report](pursuit/README.md) separates normal braking, a changing light and a start already too close to stop smoothly.

## Measurement details

[Geometry per ramp](geometry.csv) includes the 25 static street tiles centred at each switch, their attributes and any index buffer. Each tile stays in one draw batch. The peak fell from 6,708,174 bytes to 4,785,612 bytes. Every set used fewer bytes. Across the 37 sets the number of triangles fell from 1,300,916 to 1,281,142. Eleven sets gained some triangles. These totals describe separate loads, so do not add them to a simultaneous memory budget.

The edge check counts road markings that intersect one or more ramp edge lines. It checks all 37 mapped joins. The old mesh had 65 such lines. The revised mesh had zero. Two old supports were inside other roads. The updated minimum distance from a support centre to any pavement edge is 2.320 m. These tests cover geometry. A driver can still see differences in the distant terrain, traffic and the concrete surfaces as the freeway view retires.

### Reproduction

Run from the game folder with a separate frozen copy of each single-file build. Both camera scripts use Playwright with headless Chromium and SwiftShader. Calling the normal weather tick at zero elapsed time synchronises headlights in the paused harness. The earlier exploratory daylight captures retained night lights, so both builds were captured again with this correction.

```sh
d=control/gfx/finish-2026-12-13
out=tests/out/finish
for script in approach return; do
  node "$d/$script.mjs" "$out/base/top-speed-ultra.html" control
  node "$d/$script.mjs" "$out/continuity/top-speed-ultra.html" continuity
done
node "$d/approach.mjs" "$out/continuity/top-speed-ultra.html" continuity low - release
python3 "$d/measure.py"
node "$d/tiles.mjs"
node tests/anaheim-graph.mjs
node tests/anaheim-entrances-data.mjs
node "$d/approach.mjs" "$out/base/top-speed-ultra.html" original high "$out/continuity/top-speed-ultra.html"
```

Use [the previous seating studio script](../return-2026-12-13/furniture/shots.mjs) with the same `after` fixture positions on each revision, saving the outputs separately. The patio furniture had already moved by the start of this comparison.

### Crossing measurements

At each place the table gives the share of pixels whose average absolute change in red, green and blue is at least 24 levels over four centimetres of travel. This includes traffic, clouds and the player's car. A smaller percentage means a less abrupt change across the seam. It does not measure how attractive the frame is.

| View | Before | After |
| --- | ---: | ---: |
| Exit 124 by day | 5.16% | 0.62% |
| Exit 124 at night | 1.12% | 0.23% |
| Exit 209 by day | 6.36% | 1.23% |
| Exit 149 by day | 7.46% | 1.08% |
| Entrance 472 by day | 0.26% | 0.17% |

The right shoulder sample uses x = 423–501 and y = 268–283 inclusive on the original day frames. The average absolute change of the three channel means was 20.32 → 0.06 on 124, 22.76 → 0.29 on 209 and 28.35 → 0.18 on 149. This second measure describes the colour match only. It is insensitive to missing surface detail.

### What happens when the rear camera catches up

The wheel crossing and the camera crossing happen at different times. The first pass still let the concrete disappear on the wheel crossing. On the final build the driver's seat releases that stretch as soon as the car enters the city. Chase keeps only the nearby ramp and a small patch of terrain until nine metres. Ultra already retained the ramp. The camera check measured 15/15 retained at four metres in Chase, 15/15 released immediately in Low cockpit, and 30/30 cleared at eleven metres.

At the later release, the share of visibly changing pixels was 0.42% on 124 by day, 0.21% on 124 at night, 1.13% on 209 and 1.11% on 149. The script verifies the old highway is still present in the first view and released in the second one.

| 8.98 m into Anaheim | 9.02 m into Anaheim |
| --- | --- |
| ![Last overlap frame](after/124-day-8.98.png) | ![First frame with only city tiles](after/124-day-9.02.png) |

### High timing on the camera revision

The [raw timings](high.json) compare `6fca625ac084` to `080032c2ee94`. At each position the harness warmed each build twice, alternated the first draw and waited for a pixel readback. The first set of 24 pairs was slower by 2.53% at the median. The next 48 pairs started with the revised build and ran 3.63% faster. Another 24 with the control loaded first ran 4.78% faster. The table includes all runs. SwiftShader is a software renderer. These times include readback, scheduling and rendering. They cannot predict iPhone frame rate.

| Position | Draw calls | Triangles | Median ms | Mean ms |
| --- | ---: | ---: | ---: | ---: |
| -16 m | 368 → 357 | 925,776 → 794,046 | 2,294.00 → 2,534.00 (+10.46%) | 2,593.50 → 2,590.25 (-0.13%) |
| -0.02 m | 353 → 342 | 915,620 → 777,946 | 1,298.50 → 1,235.00 (-4.89%) | 1,332.67 → 1,263.75 (-5.17%) |
| +0.02 m | 203 → 211 | 459,902 → 444,006 | 1,025.50 → 1,062.00 (+3.56%) | 1,059.96 → 1,088.38 (+2.68%) |
| +12 m | 202 → 202 | 457,328 → 449,258 | 957.50 → 968.00 (+1.10%) | 969.96 → 974.92 (+0.51%) |
| All 96 pairs | | | 1,239.50 → 1,196.50 (-3.47%) | 1,489.02 → 1,479.32 (-0.65%) |

Both aggregate measures improved. Three individual medians rose. The first view over the line has eight extra calls for the ramp in Chase. The run at −16 m is noisy, with a slower median but a slightly faster mean. The longest individual draw went from 5,774 to 4,655 ms. This leaves local performance open, particularly at the camera overlap.

To obtain the second and third sets after the first command above, keep the two frozen files and run these commands. The third set writes the same comparison camera files again.

```sh
node "$d/approach.mjs" "$out/continuity/top-speed-ultra.html" revised high "$out/base/top-speed-ultra.html" reverse
node "$d/approach.mjs" "$out/base/top-speed-ultra.html" extra high "$out/continuity/top-speed-ultra.html"
```
