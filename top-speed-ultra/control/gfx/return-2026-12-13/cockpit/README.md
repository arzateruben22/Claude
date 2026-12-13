# Rossini cockpit and Ultra lamp shadows · 13 December 2026 PT

## Full steering lock

The right and left hands still follow the same positions on the rim. Moving the raised elbow outward cleared the needle but covered more of the turn distance. A long jacket sleeve now narrows to 83% of its elbow width and depth at the wrist in the three round-tach cabins. The wrist trim and watch follow the fit. The grip, hand, bare arms and other cabins keep their previous dimensions.

[Arm overlap measurements](occlusion.csv) compare the actual round-tach pose on `e64bc86` with the revised pose. The test itself also reports a control pose with the round-tach adjustment turned off. Only the round-tach columns from the two runs enter this table.

| Pixels covered at the tested locks | Baseline | Revised |
| --- | ---: | ---: |
| Worst needle hub, 15 px radius | 118 of 697 | 0 |
| Worst turn-distance patch | 31 | 0 |
| Worst top-speed patch | 0 | 0 |
| Dial, 66 px radius, long sleeves | 6,827 | 6,094 |
| Dial, 66 px radius, worst of all outfits | 6,827 | 6,222 |

All 32 lock checks passed on each revision. Jessica, Leila and Chad improved at both stops on both mesh tiers. The other 20 results stayed identical. Grip displacement remained zero over 89 angles per driver and tier. Triangle and draw counts stayed equal. These measurements project arms onto one [saved GT lens](../../followup-2026-12-13/cabin/lens.json). The arm still covers part of the dial. Other camera positions, FOVs and steering angles can change the overlap.

The [capture script](locks.mjs) holds Jessica in the Retro Low GT, 28 m/s, I-405 North at 11,508 m in lane 3, clear day and traffic seed 7. The viewport is 390 × 844 at scale 2 in Chromium with SwiftShader. Full frames go to `tests/out/return/jas-{base,after}-{left,right}.png`.

Both [frozen captures](frames.txt) passed. Each reported 387 calls and 1,222,341 triangles. The display showed 175 mph and the correct turn in 350 ft without redrawing at rest in both directions. An extra comparison for bit-identical camera coordinates failed. The two camera positions settled 0.0185 mm apart and the clouds varied. The saved-lens test uses a single fixed matrix for both revisions, excluding the scenery.

The targeted [phone checks](phone.txt) passed 4/4 on the frozen cabin build with no page errors. The GT arm had 152.5 mm minimum axial clearance over the wheel centre at both crossed-hand stress angles of ±2.2 rad. This checks wheel geometry separately from the projected tachometer overlap.

## Ultra shadows

Each of the three existing rows now accounts for the offset of the standard from the road centreline. On a sloping bend, the distance along the road corresponding to that row changes across the lanes. Projecting the lateral offset onto the local tangent gives a height correction using the grade from the same sample. Vehicles keep their previous fit. The projected geometry keeps its six vertices, four triangles per part, one batch and 35 mm clearance.

[Height measurements](projection.txt) include the original conservative diagonal across each projected rectangle. For sunlight that casts a shaft backwards, the visible shaft runs along the other diagonal. The expanded test measures both. All eight previous misses were on the conservative diagonal. The true backward shaft already cleared the pavement. The change improves the fit on both diagonals, with no evidence of eight visible gaps.

| Part | Checks | RMS before | RMS after | Under deck before → after |
| --- | ---: | ---: | ---: | ---: |
| Car | 101,538 | 0.40 mm | 0.40 mm | 0 → 0 |
| Shaft | 101,538 | 1.45 mm | 1.37 mm | 0 → 0 |
| Arm | 101,538 | 0.72 mm | 0.30 mm | 0 → 0 |
| Shaft, five additional sun directions | 507,690 | 1.67 mm | 1.38 mm | 8 → 0 |
| Arm, five additional sun directions | 507,690 | 0.81 mm | 0.28 mm | 0 → 0 |
| Backward shaft, signed diagonal | 304,614 | 1.46 mm | 1.41 mm | 0 → 0 |

The original geometry and crest checks passed on the baseline. The revised checks passed with zero below-deck samples required in every row. Each RMS measures distance to the deck before the shared drawing offset. The under-deck counts include that offset. Geometry sweeps do not measure every pixel of the shadow edge, every angle of the sun, frame time or physical phone thermals.

## Production builds

Both changes passed `npm run build` separately. The single-file HTML measured 13,557,199 bytes on the baseline, 13,557,251 bytes with the sleeve change and 13,557,425 bytes with both changes. Vite reported its large-chunk advisory.

## Reproduce

Run from the game directory. Use the scripts from this directory with both frozen builds. Build each revision separately and copy its entire `dist/` to the corresponding directory in `tests/out/return/` before the next build.

```sh
out=tests/out/return
proof=control/gfx/return-2026-12-13/cockpit
node tests/cockpit-reach.mjs
node tests/projection-geometry.mjs
node tests/projection-crests.mjs
PROOF_DIR="$out" node "$proof/locks.mjs" "$out/base/top-speed-ultra.html" jas-base
PROOF_DIR="$out" node "$proof/locks.mjs" "$out/cabin/top-speed-ultra.html" jas-after
GAME_HTML="$out/cabin/top-speed-ultra.html" npm test -- --only=phone '--check=the forearms from the seat on an iPhone|steering wheel centre: the arms|sleeves from the seat on a phone'
```
