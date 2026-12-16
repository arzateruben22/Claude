# Round 7 road-end returns

Reassigning eight occupied entrances opened seven more returns. Five more fit after adjusting the dimensions below. That brings freeway coverage from 208 to 220 of 299 map cuts, with every previously served source retained. The temporary lanes stay outside the licensed map and route planner.

| Ramp IDs | Fitted dimension | Default |
|---|---|---|
| 877 → 212 | 14 m turning radius | 11 m |
| 844 → 739 | 9 m turning radius | 11 m |
| 94 → 796 | 7.8 m rise over the end walls | 4.2 m |
| 1113 → 91 | 54 m approach | 75 m |
| 800 → 163 | 64 m merge | 80 m |

## December 16 clearance repair

The original frozen game returned 14 reports on six ramps when the browser printed all results. The first six reports hid the other three affected connections. The lane scanner now names the freeway return mesh and prints the whole result. All eight temporary links feeding the protected cloverleaves join at pavement height from the right shoulder. They retain the original closures at the map edge.

At 13:33 Pacific the frozen rebuild passed all three targeted boot checks. The thirteen-loop scan found zero intrusions across 144 chunks and 444,474 triangles. The independent `node tests/wall-clearance.mjs` check clipped the actual deck and pavement triangles. The 176 → 703, 319 → 751 and 533 → 860 minimum gaps are 5.778, 5.745 and 5.875 m. Across all eight entries the minimum is 4.894 m. The existing 17 same-road checks still passed (2,477 overlapping triangle pairs, 4.509 m minimum). The offline planner rejects a new raised taper across any of the thirteen protected ramps.

## Measurements

- `node tests/freeway-turnarounds.mjs --plot` drove 220 pairs at 25 m/s on 7 freeway mains and 19 m/s on 213 ramps. All 440 civilian and police runs also passed. The 654,840 player ticks measured 15 m/s minimum, 0.209 m maximum step, 0.029 rad maximum yaw step and no wall hits. Ten approaches including merges exceed 900 m, the longest 1,498 m.
- `node tests/anaheim-turnarounds.mjs --plot` drove all 79 directional street ends, excluding private parking and mapped ramp transfers. The 198 runs used 14 and 25 m/s and both inner and outer travel lanes where available. Another 158 runs used local traffic and pursuit. Across 181,291 player ticks the lowest speed was 11 m/s, largest step 0.218 m, maximum yaw step 0.036 rad and wall hits zero.

The quality-80 JPEGs at 375 and 1440 show player trajectories with north up and an independent scale per panel. Amber marks each approach. The freeway charts show all seven mains and all 28 changed ramps. The plots require Inkscape and ImageMagick. These isolated runs do not establish device performance, scenery clearance or safety in simultaneous multi-car merges.

## Replay the fit

From `top-speed-ultra/` run the following. The replay searches the previous assignment, checks one-to-one merges, grades, curvature, clearances and crossing constraints, and compares all resulting XYZ samples to the shipped lanes.

```sh
mkdir -p tests/out
git show 89c00175:top-speed-ultra/src/data/return-links.json > tests/out/prior-return-links.json
node tools/oc-network/return-links.mjs --replay=tests/out/prior-return-links.json
node tools/oc-network/return-links.mjs --propose
```

The search follows occupied entrances up to five displacements deep, trying default dimensions before 12 alternate profiles. Each proposal preserves all previous sources. The search writes only the ignored `tests/out/new-return-links.json`. Replay reproduced 208 → 215 → 220 pairs with identical sampled positions. The current table passed all checks on 220 distinct pairs and 394,132 indexed vertices. No additional pair passed. Run both driving suites before accepting any future changes.

## Remaining ends

I-405 North and 78 ramp terminals still use the original rejoin behavior. The proposed 405 merge encountered a rail. Within 780 m, 26 ramps have no eligible start, 35 need an occupied entrance or intersect another return, four would obstruct a cloverleaf, and 13 failed grade, clearance or barrier checks. A parallel fallback has separate constraints. Of these 78 ramps, 51 start on another ramp, 24 parallel lanes intersect existing roads and three are grade separated.
