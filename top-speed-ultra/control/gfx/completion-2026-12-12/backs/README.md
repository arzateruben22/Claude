# Freeway retaining walls · December 12, 2026 PT

Compared the owner build from `3ed4b80` with the isolated wall change `7b31e1a` and check `a9bb734`. Both use the same road heights. The cap now checks the width of the closure and any returning road before extending to the estimated terrain. A shallow back can continue below a parallel shoulder that's already above the foot. At a tight ramp loop, the local clearance check recovers the lower leg even when the road search grouped both stretches together.

## Matched daylight cameras

| Scene | Before | After |
| --- | --- | --- |
| CA-57 South at its cut start | ![Open wedge below the cap](before-low-57.png) | ![Cap reaches the slope](after-low-57.png) |
| Ramp 1021 above the returning lane | ![Diagonal edge across the portal](before-low-loop.png) | ![Return clear with a squared edge](after-low-loop.png) |

These are inspection cameras outside the barrier, with the test car positioned exactly at the sample. Its rear projects through the cap in both station-zero pictures. The standard style uses Low quality, clear daylight and no traffic. Both builds had zero pending road chunks and terrain tiles at all four captures. Raw files are under `tests/out/second/{before,after}-low-{57,r841,241,loop}.png`. [Frame log](views.txt) includes all four cameras. Draw calls stayed at 324, 361, 307 and 320. Triangle counts changed by 0, 0, −10 and +10. Single SwiftShader frame timings on a shared runner cannot establish High frame time on a phone.

## Mesh checks

The original survey compares actual barrier vertices with triangles of the near terrain. It reports a gap greater than 5 cm, exempts bridges with nominal lift over 4.5 m, and checks for other roads within 1.2 m. It excludes the originating path. That last detail matters on loops.

| Measure | Before | After |
| --- | ---: | ---: |
| Road chunks | 9,144 | 9,144 |
| Exposed feet, raw | 163 | 119 |
| Runs, raw | 64 | 25 |
| Approximate metres, raw | 302 | 210 |
| Carriageway runs | 14 | 0 |
| Focused test, exposed retaining-wall feet | 7 of 518 | 0 of 519 |
| Upper barrier depth at ramp 1021, station 360 | 1.40 m | 1.40 m |

[Before](network-before.json) uses the full browser survey on the frozen HTML. [After](geometry-after.json) uses the same geometry scan under Node with real road chunks and terrain, omitting sign meshes and scenery. Triangle counts between those two reports are not comparable. Every raw flag after the change is inside the 59 original affected chunks. The per-vertex after report adds the closure tag and station to the nearest millimetre at the end of each row.

The paired frozen HTML scan covered just those 59 chunks in headless Chromium with SwiftShader. Neither run reported a page error.

| Measure | [Before](affected-before.json) | [After](affected-after.json) |
| --- | ---: | ---: |
| Feet sampled | 6,753 | 6,754 |
| Triangles built | 161,496 | 161,346 |
| Raw survey flags | 163 | 119 |
| Flags without a returning lane, deck or projection match | 35 | 0 |

The `details` entries correspond in order to the raw `hang` rows. A loop entry gives the other station, vertical difference and signed separation from its paved footprint. Station values in this check use the original survey’s rounded metre.

The new `interchanges` check ran directly against both geometry bundles. Before the change it caught CA-57 South and ramp 841 starts, CA-241 South beside ramp 664, and the approach to ramp 1021. The same check passed after the change and independently measured the shallow back at the loop crossing. The game build passed, with Vite's existing large-chunk warning. This geometry pass changes no collision openings, car settings or material programs.

### Reading the 119 raw flags

- 113 are on 21 runs over or within the survey margin of a lower leg of the same ramp. Filling them would put retaining walls across or beside traffic.
- Five are on actual 1.5 m deep deck sides. Ramp 578 has four on its two sides at 188–190 m. Ramp 1037 has one at 181 m. The map height difference is just below the survey's 4.5 m threshold at those samples.
- One is a projection ambiguity on ramp 846. The face at 446 m projects to the back at 340.3 m on the folded path. The actual foot at 446 m extends 5.34 m below its roadway.

## Lower roads to refit separately

The [clearance report](clearance.json) covers all 17 loops identified above. The before and after reports matched byte for byte. A vertical ray samples the actual double-sided asphalt triangles every 0.25 m along the lower road, at each lane centre and 0.9 and 1.7 m to either side. A hit requires a drawn lower travel lane. The upper road may present only a deck, barrier or shoulder where a higher-ranked road has taken over its asphalt.

Thirteen locations had obstruction samples below 4.5 m. These are inherited ramp problems in handoff item F7. The table gives the upper and lower stations at the lowest sampled contact in metres. The last column is the minimum separation between two **drawn travel lane surfaces** in the sampled window. A dash means no such pair was hit. Neither the sample spacing nor the chosen offsets establish an exhaustive clearance guarantee.

| Ramp | Upper s | Lower s | Obstruction | Clearance m | Lane surfaces m |
| ---: | ---: | ---: | --- | ---: | ---: |
| 151 | 276.758 | 8.75 | deck | 0.973 | — |
| 207 | 242.751 | 1.25 | barrier | 1.254 | — |
| 221 | 536.601 | 224.50 | barrier | 3.324 | 4.401 |
| 233 | 297.472 | 12.75 | barrier | 3.631 | 3.905 |
| 282 | 235.138 | 504.50 | shoulder | 1.354 | 1.400 |
| 298 | 431.314 | 69.75 | barrier | 0.236 | 1.336 |
| 608 | 278.501 | 11.75 | barrier | 0.637 | — |
| 703 | 365.290 | 0.00 | barrier | 1.300 | — |
| 705 | 545.325 | 246.25 | deck | 4.016 | 5.645 |
| 751 | 367.686 | 8.00 | barrier | 1.025 | 2.413 |
| 794 | 92.447 | 416.50 | barrier | 1.322 | 2.539 |
| 801 | 314.154 | 9.50 | shoulder | 2.952 | 3.001 |
| 860 | 281.647 | 0.75 | shoulder | 1.782 | — |

1. Check which road owns the upper surface on 151, 207, 608, 703 and 860. Carry its cut through the old shoulder, deck and back only over the lower travel lanes. Preserve the traffic-facing rail and the collision opening. The lower lane is often within the first 12 m of a merge, so its endpoint must stay fixed.
2. Check 705 for a locally thinner deck, using the lower leg in the existing headroom test. Its surface separation allows the minimum deck thickness in the sample. Preserve 4.5 m below all interpolated triangles across the lower lanes and the side margin.
3. For 221, 233, 282, 298, 751, 794 and 801, the upper asphalt itself is too low at one or more samples. Solve the two approaches together, with junction elevations and tangents fixed, before sizing their decks. Allow 4.5 m of clear height plus the deck thickness. Where that is impossible within grade and crest limits, first verify lane ownership and the route geometry at the crossing. Preserve neighbouring merges. Recheck the baked heights, complete lane and open-edge scans, barrier collisions, profile limits and chunk build time after any change.

## Reproduce

From `top-speed-ultra`, save the baseline `dist` as `tests/out/second/before` before building the next version. The examples below assume a fresh output directory for the second build. Run the geometry script on each checkout to compare clearances. The browser scripts use headless Chromium and SwiftShader via the existing freeway-pass library. The clearance script only needs Node and the project dependencies.

```sh
proof=control/gfx/completion-2026-12-12/backs
out=tests/out/second
mkdir -p "$out"
npm run build
cp -r dist "$out/after"
node "$proof/clearance.mjs" "$out"
node "$proof/survey.mjs" "$out/before/top-speed-ultra.html" "$out/frozen-before.json"
node "$proof/survey.mjs" "$out/after/top-speed-ultra.html" "$out/frozen-after.json"
node "$proof/views.mjs" "$out/before/top-speed-ultra.html" "$out" before
node control/gfx/freeway-clean-edges-2026-12-07/scripts/backs.mjs "$out/after/top-speed-ultra.html" "$out/all.json"
npm test -- --only=interchanges
```
