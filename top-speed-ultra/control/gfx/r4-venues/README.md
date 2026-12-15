# Arriving at the two venues · round 4, #30

Each pair shows one approach from the car or one view on foot. Read across for Retro Low, High (HD on foot) and Ultra. The top row is day, the bottom row night. These sheets use the 1440 px originals. The same captures at 375 px are included in the measurements.

Parking locally keeps the last driving view on screen as the walk loads. The two renderers still have distinct geometry and cameras. At the taproom a through aisle crosses the walkable hall footprint. The driving facade sits one bay east, so the transition is still visible. The two sites share the existing pedestrian draw. The parked cars and people are generated for each view.

| Walking view | HD draws by day | HD draws at night | HD max triangles | Ultra max triangles | Ultra memory at capture (MiB) |
|---|---:|---:|---:|---:|---:|
| V&V 375 | 201 → 199 | 198 → 198 | 655,630 → 655,345 | 1,403,828 → 1,403,084 | 410.8 → 407.7 |
| V&V 1440 | 207 → 206 | 203 → 203 | 655,814 → 655,521 | 1,404,180 → 1,405,068 | 581.0 → 578.1 |
| Taproom 375 | 211 → 206 | 208 → 203 | 672,687 → 668,993 | 4,486,668 → 4,482,018 | 395.6 → 395.5 |
| Taproom 1440 | 215 → 210 | 214 → 209 | 675,125 → 671,431 | 4,781,361 → 4,867,227 | 567.9 → 572.6 |

Maximum of the two frames at each size, standalone on-foot build at DPR 1. HD memory in the 1440 taproom approach rose from 454.6 to 459.3 MiB. At 375 it fell from 274.0 to 273.8. The full 375 session peaks including setup were 424.6 → 421.4 for V&V and 395.6 → 395.5 for the taproom. The driving phone test below covers a separate scene.

The driving sheets use the hood camera, with a clearer view past the cockpit mirror, at 25.45 m on link 880 and 151 m on 745. The numerical comparison below uses the cockpit at both sizes. Both drives stop the menu preview before starting to keep texture residency consistent. Both first Low parking shots were repeated with the same warm-up. The phone switch check preceded a sign adjustment and the final on-foot color packing. The approach captures use the final builds.

## Moving Free Drive check

Frozen 341ecd3b → this branch. Headless Chromium with SwiftShader. South Harbor link 27 at station 227 m, moderate traffic, 375 × 812 and 1440 × 810. Portrait looks 18° right. Landscape looks forward. Three frames 100 ms apart per view. Mean renderer.info counts include probe draws. Peak WebGL allocations use tests/gpu-mem.mjs at DPR 1.

| Preset and light | Draws | Triangles | Peak MiB, 375 | Peak MiB, 1440 |
|---|---:|---:|---:|---:|
| high · day | 180.2 → 180.2 | 476,164.3 → 476,164.3 | 191.863 → 191.863 | 257.921 → 257.921 |
| high · night | 183.0 → 183.0 | 475,103.0 → 475,103.0 | 192.380 → 192.380 | 257.561 → 257.561 |
| ultra · day | 296.5 → 296.5 | 832,256.8 → 832,256.8 | 202.442 → 202.442 | 298.036 → 298.036 |
| ultra · night | 299.3 → 299.3 | 831,187.5 → 831,187.5 | 203.109 → 203.109 | 297.676 → 297.676 |

The two approaches use links 880 and 745 at 25.45 and 147.45 m. Two frames per view.

| Preset and light | Draws | Triangles | Peak MiB, 375 | Peak MiB, 1440 |
|---|---:|---:|---:|---:|
| low · day | 130.0 → 130.0 | 325,851.0 → 325,700.5 | 63.351 → 63.316 | 83.410 → 83.375 |
| low · night | 133.0 → 133.0 | 326,229.0 → 326,030.5 | 63.351 → 63.316 | 83.410 → 83.375 |
| high · day | 164.2 → 164.2 | 487,395.9 → 487,202.5 | 166.420 → 166.385 | 232.525 → 232.490 |
| high · night | 165.8 → 165.8 | 485,929.9 → 485,637.4 | 167.284 → 167.249 | 232.054 → 232.019 |
| ultra · day | 280.6 → 281.1 | 828,365.9 → 828,118.0 | 176.944 → 176.911 | 272.640 → 272.607 |
| ultra · night | 282.8 → 282.8 | 827,225.9 → 826,734.9 | 177.810 → 177.775 | 272.171 → 272.135 |

Phone regression at 393 × 852, DPR 3, two quality switches per build. The original peaked at 284.3, 284.6 MB. This branch reached 284.3, 284.8 MB. The test ceiling is 350 MB. An unchanged baseline repeat reached 284.3, 284.8 MB. These are estimates from software rendering. No physical device was tested.
