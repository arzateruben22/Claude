# The Schefller · December 22, 2026

The building, ballpark, and sign come from one plan. The plaza palm behind the sign uses the same position in the walk and the drive. The former bowl location is paved. Mainline traffic sees a 1,658-triangle version of the same silhouette on the terrain tile, without a shadow pass or a new map. The stadium has no public interior.

## Viewpoints

[Front](22-near.jpg) · [Corner](22-far.jpg) · [Lawn](22-sign.jpg) · [Across Dupont](22-side.jpg)

[Front at sunset and night](22-near-evening.jpg) · [Corner](22-far-evening.jpg) · [Lawn](22-sign-evening.jpg)

The left columns use the three files under `owner-refs/images/schefller-target-2026-12-22/`. These are links to the owner's original files. They include a phone viewer above the scene. The full game captures use 390 × 844 with the ordinary first-person lens. The camera coordinates in `tests/schefller-views.mjs` are metres relative to the venue. The sign view retains the blue game board in the grass. The corner view moves to the eastern end of the planter. The supplementary side view continues across Dupont, where the foreground changes to the crosswalk. Ultra graphics sold separately.

The foreground brickwork, palm fronds and clouds differ from the references. The R and shoes occupy roughly one third of the full game frame. The upper bevel catches more sky on Ultra. The green truss, cap stitching and arcade recesses are simpler on Retro. The planter view shows three orange piers on the wing. The end of the block continues outside the frame. The sign sits closer to the left edge. There's a narrow contact shadow on the vertical kerb face.

## Why the street was black

The lamp pools are flat additive quads without normals. The ambient occlusion pass rendered them with an opaque override material and wrote invalid normals over the road. The fix keeps these quads in the light pass and out of the normals and depth pass. The street geometry and lamps still render. To check for regressions, `tests/schefller-road-light.mjs` decodes the noon JPEGs and scans the road for black runs at least 40 pixels wide. The first PR captures failed both views. The near view had 44 affected rows with runs up to 113 pixels, the far view 52 with runs up to 108. The revised captures passed with zero affected rows and maxima of 7 and 6 pixels.

## Geometry and time

The original tests named a 30 m letter and its old bounds and position. The revised checks pin the 41 m tip, x bounds to 1 cm, clearance at every vertex and the shoes under the letter. The deeper, tapered navy back extends 4.3 m from the centre plane above the plinths. The former depth filter clipped the test mesh. The edge check now requires exactly 315 closed edges and the complete rear extent. No triangle or memory cap changed.

The old lighting curve turned to moonlight at a solar altitude of +1.15°. The actual sun at 16:38 PT on December 20 is +0.71°. The revised venue curve keeps 0.884 daylight there, with warm fill. The horizon shader now matches the expression that includes the city's sky glow. Midday stays at 1 and 20:45 at 0.

## Reproduction

Use the merged starting point `f91ebecc` and the revised branch, with separate frozen single-file outputs. Use the same capture scripts on both. The phone budget harness now explicitly persists the chosen preset and asserts it survived settings migration. The old flag could silently start Retro Low.

```sh
npm run build
npx vite build --config src/onfoot/vite.config.ts
node tests/schefller-views.mjs dist/onfoot/index.html tests/out/schefller low,ultra sign,near,far,lot,side 12.5,16.645,20.75
node tests/schefller-road-light.mjs tests/out/schefller
WIDTH=393 node tests/schefller-views.mjs dist/onfoot/index.html tests/out/dpr3 ultra sign,near,far 12.5,20.75
WIDTH=1280 node tests/schefller-views.mjs dist/onfoot/index.html tests/out/wide low,ultra sign,near,lot 12.5,20.75
p=control/onfoot/schefller-2026-12-21/scripts/shots-drive.mjs
node "$p" dist/top-speed-ultra.html tests/out/drive road views=orangewood,orangewoodW,far combos=390x844:low:retro,390x844:ultra:standard
node "$p" dist/top-speed-ultra.html tests/out/drive freeway start=CA-57_North views=bridge combos=390x844:low:retro,390x844:ultra:standard
```

Use the December 20 reference week for the winter light. Live venue time uses the device's Pacific week. The driving shots use the game's day, sunset and night presets. Measurements are software estimates from Chromium with SwiftShader. No physical phone or temperature result is implied.

## Phone and wide captures

| Poses | Retro Low | Ultra graphics sold separately |
| --- | --- | --- |
| 390 × 844 lawn, lot, drive and neon | [Before and after](22-change-390-retro.jpg) | [Before and after](22-change-390-ultra.jpg) |
| 1280 × 720, same four poses, displayed at half size | [Before and after](22-change-wide-retro.jpg) | [Before and after](22-change-wide-ultra.jpg) |
| 393 × 852 DPR 3, lawn at noon and night | — | [Before and after](22-dpr3.jpg) |

Both directions on Orangewood and northbound CA-57, in [daylight](22-drive-day.jpg), [sunset](22-drive-sunset.jpg) and [at night](22-drive-night.jpg). The freeway shot looks left from the moving car toward the ballpark. The freeway version uses the same plan with fewer faces. The close version stays in the district.

### What changed on a dense phone

For the Ultra walking scene on dense touch screens, the directional shadow covers 72 m at 2,304 pixels instead of 88 m at 3,072 pixels. Four nearby 12 m light cones use 512 instead of 1,024 pixels each. This can soften local shadow edges and puts distant shadows outside the sun map sooner. The image still uses 2× rendering and four-sample antialiasing. Retro Low is unchanged by the shadow settings.

| Ultra on foot at 393 × 852, DPR 3 | Before | After |
| --- | ---: | ---: |
| Noon peak, MiB | 353.9 | 322.4 |
| Night peak, MiB | 387.7 | 337.3 |
| Lawn textures at noon, MiB | 198.2 | 182.5 |
| Lawn textures at night, MiB | 214.3 | 186.6 |

No context loss in these captures. The 337.3 MiB estimate is below the 350 MiB driving check and above the previous 296 MiB handoff target. The walking views measure the running scene. A handoff includes both renderers. Repeat on the owner's device before drawing conclusions about stability.

### Measurements

Each cell gives **draw calls / triangles / texture MiB**. The walking page reports its scene counters. The moving car reports the entire render frame including auxiliary passes. The samples are individual frames at matched poses, with traffic and intermittent shadow or reflection updates. The numbers vary with those updates, the number of visible vehicles and the textures the page has already used. The baseline corner run started at the corner. The new run also visited the lawn beforehand.

The 390 px lawn view now uses 1,934 fewer triangles on Retro Low at noon, while the lot draws 1,578 more. Ultra at the wing adds one draw at noon. The westward phone drive on Ultra used 25 fewer calls by day but 48 more at night, including the extra passes on that frame. Its measured texture cost rose 0.4 MiB at night. At DPR 3 the Ultra night lawn frame draws 134,468 more triangles. No textures were added to the shared plan.

| Standing view | Quality | Before | After |
| --- | --- | --- | --- |
| R 12:30 | Retro Low | 50 / 75,759 / 65.2 | 50 / 73,825 / 65.2 |
| R 12:30 | Ultra | 209 / 1,003,051 / 166.7 | 208 / 999,467 / 166.7 |
| R 20:45 | Retro Low | 50 / 70,839 / 65.3 | 50 / 68,905 / 65.3 |
| R 20:45 | Ultra | 164 / 781,207 / 183.4 | 162 / 777,059 / 183.4 |
| Corner 12:30 | Retro Low | 49 / 65,867 / 65.3 | 49 / 66,581 / 65.3 |
| Corner 12:30 | Ultra | 215 / 1,007,999 / 164.1 | 214 / 1,007,159 / 166.7 |
| Corner 20:45 | Retro Low | 49 / 61,771 / 65.3 | 49 / 62,485 / 65.3 |
| Corner 20:45 | Ultra | 170 / 910,657 / 180.1 | 169 / 909,573 / 183.4 |
| Wing 12:30 | Retro Low | 47 / 61,177 / 65.3 | 48 / 61,893 / 65.3 |
| Wing 12:30 | Ultra | 209 / 980,167 / 164.1 | 210 / 979,763 / 166.7 |
| Wing 20:45 | Retro Low | 47 / 57,529 / 65.3 | 48 / 58,245 / 65.3 |
| Wing 20:45 | Ultra | 165 / 842,621 / 180.1 | 165 / 841,653 / 183.4 |
| Lot 12:30 | Retro Low | 77 / 118,948 / 65.3 | 77 / 120,526 / 65.3 |
| Lot 12:30 | Ultra | 398 / 1,612,580 / 167.4 | 397 / 1,612,904 / 167.4 |
| Lot 20:45 | Retro Low | 81 / 118,018 / 65.3 | 81 / 119,596 / 65.3 |
| Lot 20:45 | Ultra | 385 / 1,620,064 / 183.4 | 383 / 1,619,376 / 183.4 |
| R 12:30 · DPR 3 | Ultra | 209 / 1,003,051 / 198.2 | 202 / 994,247 / 182.5 |
| R 20:45 · DPR 3 | Ultra | 164 / 781,207 / 214.3 | 166 / 915,675 / 186.6 |
| Corner 12:30 · DPR 3 | Ultra | 215 / 1,005,951 / 195.6 | 158 / 732,511 / 182.6 |
| Corner 20:45 · DPR 3 | Ultra | 168 / 812,223 / 211.6 | 166 / 793,715 / 186.6 |
| Wing 12:30 · DPR 3 | Ultra | 209 / 980,167 / 195.6 | 154 / 707,219 / 182.6 |
| Wing 20:45 · DPR 3 | Ultra | 165 / 842,621 / 211.6 | 164 / 866,027 / 186.6 |

| Moving car | Quality | Before | After |
| --- | --- | --- | --- |
| Phone west day | Retro Low | 86 / 313,696 / 48.1 | 86 / 317,062 / 48.1 |
| Phone west day | Ultra | 171 / 577,821 / 183.0 | 146 / 530,796 / 183.0 |
| Phone west night | Retro Low | 90 / 314,582 / 48.1 | 90 / 317,804 / 48.1 |
| Phone west night | Ultra | 152 / 606,563 / 183.9 | 200 / 694,639 / 184.3 |
| Wide west day | Retro Low | 92 / 318,587 / 54.9 | 92 / 322,089 / 54.9 |
| Wide west day | Ultra | 194 / 652,835 / 291.2 | 184 / 657,363 / 291.2 |
| Wide west night | Retro Low | 96 / 313,549 / 54.9 | 96 / 322,975 / 54.9 |
| Wide west night | Ultra | 197 / 677,336 / 293.6 | 193 / 685,905 / 293.6 |

| Moving car | Quality | Day | Sunset | Night |
| --- | --- | --- | --- | --- |
| West | Retro Low | 86 / 317,062 / 48.1 | 87 / 317,378 / 48.1 | 90 / 317,804 / 48.1 |
| West | Ultra | 146 / 530,796 / 183.0 | 156 / 614,877 / 184.3 | 200 / 694,639 / 184.3 |
| East | Retro Low | 98 / 320,587 / 48.1 | 99 / 321,141 / 48.1 | 101 / 321,578 / 48.1 |
| East | Ultra | 169 / 603,427 / 183.0 | 179 / 631,600 / 184.3 | 180 / 641,318 / 184.3 |
| CA-57 | Retro Low | 245 / 640,437 / 41.1 | 240 / 630,731 / 41.1 | 256 / 656,721 / 41.1 |
| CA-57 | Ultra | 621 / 3,973,846 / 180.7 | 948 / 4,034,214 / 183.8 | 1,146 / 4,445,998 / 183.8 |

The drive shots use the same scripted starting distance, speed and look angle. Traffic moves through them, so the position at the screenshot and the amount of occlusion vary slightly. A car blocks part of the eastbound view on Retro at night. The CA-57 barrier covers part of the stadium base and the sunset glare can obscure the sign in the Ultra car view.

### Build and focused checks

- `npx tsc --noEmit`, `npm run build` and `npx vite build --config src/onfoot/vite.config.ts` exited 0. The frozen game file is 15,121,385 bytes. The on-foot build went to a separate output directory.
- `tests/schefller-drive.mjs` passed 8/8. The 25-tile window grew from 2,122,162 to 2,321,696 bytes, within 12 MiB. The R and stadium still use one batch.
- `tests/schefller-budget.mjs` passed 21/21. The Low shell needs 3,520 of 4,000 triangles. The Low backdrop needs 1,520 of 1,600 and the detailed backdrop 3,646 of 4,000. Both shoes match the collision boxes.
- `tests/schefller-clearance.mjs` passed 11/11. It sampled 8,991 traffic lanes and aisle points, 1,236 pavement points, 13 lot obstacles, 8 moving cars and 30,186 neon effect vertices. Minimum road gaps are 5.52 m for the façade, 26.47 m for the R, 37.94 m for the palm and 110.09 m for the stadium. The freeway version shares 3,514 corners with the detailed model.
- `tests/schefller-road-light.mjs` failed the first PR images and passed both new images. `tests/venue-warmup.mjs` passed 12/12.
- `tests/anaheim-neon2.mjs` passed after restoring the missing tower generator in the sparse checkout. 219 towers, 24 bridges, billboard peak 1,394 of 1,600, streak peak 710 of 1,024. `tests/anaheim-art.mjs` passed 239 meshes and 70 rolling updates, peak 3,651,296 bytes and 66,094 triangles.
- `tests/anaheim-graph.mjs`, `tests/anaheim-driveways.mjs` and `tests/anaheim-lot-arrival.mjs` exited 0. The graph reported 22 continuous entries and a maximum projected gap of 0.0000 m. The driveway test reported 10 entries, four exits, one lot entry and one lot exit. The two lot checks reported lane gaps of 1.00 m and 2.51 m.
- `tests/transitions.mjs` passed at 375 px Retro Low. It reported 32 cars on each of six samples, 13 journey frames, two starts, zero unexpected calls, veils, loading frames or page errors.
- `tests/phone-budget.mjs` with and without `--graphics=ultra` exited 0 with no page errors. This script reports measured costs without imposing its own ceiling.

| Phone at 393 × 852 DPR 3 | Calls | Triangles as reported | Texture MiB | GPU MiB | Peak MiB |
| --- | ---: | ---: | ---: | ---: | ---: |
| Retro Low menu | 279 | 499k | 60.5 | 92.7 | 106.6 |
| Retro Low Pursuit | 378 | 806k | 56.6 | 91.3 | 129.8 |
| Ultra menu | 854 | 2,689k | 222.6 | 312.6 | 315.9 |
| Ultra Pursuit | 823 | 3,402k | 202.6 | 300.3 | 322.8 |

### Regression, memory and parking

`node tests/regression.mjs --only=boot,venues` passed 48/48 on the starting build and 48/48 on the final build, including all thirteen loop ramps. One intermediate run timed out on the map's Back button (47/48). The final suite passed the unchanged check. `node tests/anaheim-budget.mjs` passed across 687 windows, heaviest 5,052,294 bytes. The modeled GPU peak was 222.6 MiB. `node tests/anaheim-overlap-budget.mjs` passed at 265.9 MiB.

Each cell below lists Diamond Boulevard out and back, followed by Vega & Vinnie's out and back. All timings are milliseconds. The runs used 375 px Retro Low with traffic and no competing browser tests. Pixel readback waits for SwiftShader. It stays in the display time and the limit is unchanged.

| Run | Peak callbacks | Largest display gap | Longest pixel read | Minimum traffic samples | Held frames |
| --- | --- | --- | --- | --- | --- |
| Merged baseline | 152.3, 161.7, 195.2, 98.5 | 4083.1, 1616.5, 1700, 1499.9 | 4025.1, 1610.6, 1493.3, 1474.2 | 0, 32, 18, 32 | 1, 0, 0, 0 |
| Revised | 163.8, 177.1, 201.2, 130.7 | 2033.3, 2149.9, 3883.2, 1550 | 1867.4, 2121.4, 3815, 1525.2 | 25, 32, 17, 32 | 0, 0, 0, 0 |
| Revised staged | 57.5, 146.1, 56.2, 135.6 | 2299.8, 2766.5, 1499.8, 1333.3 | 2238.9, 2741.7, 1445.2, 1193.1 | 31, 32, 32, 32 | 0, 0, 0, 0 |

The baseline `tests/anaheim-park.mjs` returned 1 at the traffic assertion. One outgoing tick had no rendered sample. A concurrent intermediate run also failed there. The isolated revised run returned 1 at the 250 ms raw display limit. All four callback peaks passed the 250 ms limit. Both cars returned in place, with no held, repeated or covered frames, blackouts, fades or loading panels. See the [Diamond Boulevard strip](22-park-taproom.jpg) and [Vega & Vinnie's strip](22-park-bar.jpg). Each row reads left to right. Unused slots after the last frame of each direction are dark blue.

The extra `--staged` run returned 1 on the same raw display limit. The four script peaks passed. Both visits returned the correct parked pose with traffic and no held, repeated, covered or black frames. The longest staged gap was 2,766.5 ms and the longest pixel read 2,741.7 ms. These software results cannot establish device frame pacing.
