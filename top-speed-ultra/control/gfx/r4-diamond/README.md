# The taproom and garden · round 4, #29

Walk through the front gate to Orangewood, out the glass doors by the taps or into the back yard. Eight continuous crossings (80 frames) kept the camera steps under 0.46 m. The test also reached the car and walked back, checked the optional second-tap shortcut, sat and stood at all eight new tables and checked closing time. Run `node tests/diamond-doors.mjs` and `node tests/diamond-restore.mjs` after building. A simulated WebGL context loss restored the original position and picture.

The four pairs show the Ultra hall and tap wall at 14:00, then the side patio and yard at 21:00. The photo comparisons at 1280 and at 390, DPR 3 remain local. The outdoor layouts use the reference photos only for seating and shade arrangements.

| Standalone walk | HD draws, day | HD draws, night | HD max triangles | Ultra max triangles | Ultra memory at capture (MiB) |
|---|---:|---:|---:|---:|---:|
| Tap wall 375 | 104 → 95 | 130 → 119 | 365,837 → 356,603 | 1,873,469 → 2,555,975 | 399.8 → 390.2 |
| Tap wall 1440 | 103 → 95 | 127 → 118 | 344,181 → 348,531 | 1,903,279 → 2,555,975 | 573.3 → 564.2 |
| Patio 375 | 185 → 182 | 188 → 185 | 657,470 → 668,174 | 3,286,041 → 3,789,871 | 401.3 → 391.5 |
| Patio 1440 | 204 → 193 | 211 → 200 | 672,544 → 680,996 | 3,347,661 → 3,836,467 | 574.3 → 565.6 |

The HD and Ultra columns use the larger of the day and night samples, including the crowd and shadows. The 375 patio went from 112 to 115 draws on Low by day and 104 to 108 at night. Ultra went from 498 to 501 at night. We kept more seating visible and reduced the size of static vertex data. The last pass changed only baked light values. The evening patio pair includes that adjustment.

## Moving Free Drive check

Frozen 341ecd3b → this branch. Headless Chromium with SwiftShader. South Harbor link 27 at station 227 m, moderate traffic, 375 × 812 and 1440 × 810. Portrait looks 18° right. Landscape looks forward. Three frames 100 ms apart per view. Mean renderer.info counts include probe draws. Peak WebGL allocations use tests/gpu-mem.mjs at DPR 1.

| Preset and light | Draws | Triangles | Peak MiB, 375 | Peak MiB, 1440 |
|---|---:|---:|---:|---:|
| high · day | 180.2 → 180.2 | 476,164.3 → 476,164.3 | 191.863 → 191.863 | 257.921 → 257.921 |
| high · night | 183.0 → 183.0 | 475,103.0 → 475,103.0 | 192.380 → 192.380 | 257.561 → 257.561 |
| ultra · day | 296.5 → 296.5 | 832,256.8 → 832,256.8 | 202.442 → 202.442 | 298.036 → 298.036 |
| ultra · night | 299.3 → 299.3 | 831,187.5 → 831,187.5 | 203.109 → 203.109 | 297.676 → 297.676 |

Phone regression at 393 × 852, DPR 3, two quality switches per build. The original peaked at 284.3, 284.6 MB. This branch reached 284.3, 284.8 MB. The test ceiling is 350 MB. An unchanged baseline repeat reached 284.3, 284.8 MB. These are estimates from software rendering. No physical device was tested.

The driving and phone samples preceded the final changes to the standalone scene batches, walking alignment and terrace lighting. The driving scene is unchanged.
