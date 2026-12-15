# Six drives in real traffic · round 4, #33

The same physics driver finished 16 of 18 populated routes before and all 18 after. Drive the matrix with `node tests/anaheim-routes.mjs`. Light is the offline default (14 cars). Moderate and Heavy both fill 32 slots, so the Moderate start is four seconds later. The original six empty-road cases still run.

| Scored seconds | Light | Moderate | Heavy |
|---|---:|---:|---:|
| Harbor Rush | 111.45 → 98.61 | 107.41 → 94.09 | 118.09 → 112.70 |
| Katella Bend | 48.32 | 48.32 | 48.32 |
| Claudina Valet | 251.97 → 251.64 | blocked → 257.57 | blocked → 261.57 |
| Resort Palms | 17.45 | 17.45 | 17.45 |
| Stadium Skyline | 18.30 | 18.30 | 18.30 |
| Cantina Lights | 13.57 | 13.57 | 13.57 |

Only a stopped sprint car at a red signal or behind a stopped leader near that signal gets time back. A conflicting left turn at Dupont previously trapped the delivery. The later driver now takes a legal through option where one exists. No traffic is removed.

The pairs show a separate repeatable Harbor finish at 1:38.108. Landscape overflow fell from 21 px to zero. Both actions are now 48 px tall in portrait. Run `node tests/anaheim-card.mjs` after the build for 54 safe-area cases.

The first pair of driving runs had different menu textures left in memory. For the measured runs we stopped the menu preview before loading the drive and seeded asset selection. All 24 frames matched for camera pose, traffic, draws, triangles and memory.

## Moving Free Drive check

Frozen 341ecd3b → this branch. Headless Chromium with SwiftShader. South Harbor link 69 at station 96 m, moderate traffic, 375 × 812 and 1440 × 810. Looking right about 26° in portrait and 15° in landscape. Three frames 100 ms apart per view. Mean renderer.info counts include probe draws. Peak WebGL allocations use tests/gpu-mem.mjs at DPR 1.

| Preset and light | Draws | Triangles | Peak MiB, 375 | Peak MiB, 1440 |
|---|---:|---:|---:|---:|
| high · day | 176.3 → 176.3 | 433,024.2 → 433,024.2 | 175.833 → 175.833 | 241.314 → 241.314 |
| high · night | 180.5 → 180.5 | 436,119.0 → 436,119.0 | 176.320 → 176.320 | 241.152 → 241.152 |
| ultra · day | 309.7 → 309.7 | 831,294.2 → 831,294.2 | 186.405 → 186.405 | 281.429 → 281.429 |
| ultra · night | 313.5 → 313.5 | 832,026.5 → 832,026.5 | 186.844 → 186.844 | 281.267 → 281.267 |

Phone regression at 393 × 852, DPR 3, two quality switches per build. The original peaked at 284.3, 284.6 MB. This branch reached 284.3, 284.6 MB. The test ceiling is 350 MB. An unchanged baseline repeat reached 284.3, 284.8 MB. These are estimates from software rendering. No physical device was tested.
