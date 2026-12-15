# Side displays through a hard corner · round 4, #31

In hard turns the Hypercar redraws its two data panels in the open part of the instrument cluster. The central speed and gear stay in place at their original size. The previous arrangement returns as the steering unwinds. Both layouts use the same texture.

Run `node tests/cockpit-visibility.mjs --turn` and `node tests/cockpit-reach.mjs`. The turn sweep uses 288 views. It now checks the data at the positions where it is actually drawn, verifies both sets contain ink and rejects either Hypercar panel at 40% hidden. The other cars retain their round 3 layouts and their blind spots.

The first pair retained different textures from the moving menu. For the comparison below, both runs stop the preview before starting the drive, seed asset selection, then drive normally. They match for vehicle position, camera, clock and traffic at all 24 frames.

Each entry is percent hidden by the wheel or arms. Average is the fraction of all painted samples across both directions. Worst is a single view. The separate static sweep covers 1,440 poses across five lenses.

| Car | Tier | Left avg | Left worst | Right avg | Right worst | Speed and gear worst |
|---|---|---:|---:|---:|---:|---:|
| rossini-gt | phone | 49.63 → 49.63 | 99.49 → 99.49 | 46.42 → 46.42 | 100 → 100 | 0 → 0 |
| rossini-gt | high | 50.5 → 50.5 | 99.55 → 99.55 | 45.51 → 45.51 | 100 → 100 | 0 → 0 |
| rossini-brio | phone | 51.92 → 51.92 | 100 → 100 | 49.74 → 49.74 | 100 → 100 | 0 → 0 |
| rossini-brio | high | 52.99 → 52.99 | 100 → 100 | 48.22 → 48.22 | 100 → 100 | 0 → 0 |
| rossini-corsa | phone | 49.79 → 49.79 | 99.72 → 99.72 | 46.69 → 46.69 | 100 → 100 | 0 → 0 |
| rossini-corsa | high | 50.4 → 50.4 | 99.79 → 99.79 | 45.61 → 45.61 | 100 → 100 | 0 → 0 |
| vela-e | phone | 41.31 → 41.31 | 82.85 → 82.85 | 14.18 → 14.18 | 43.13 → 43.13 | 0 → 0 |
| vela-e | high | 41.32 → 41.32 | 82.23 → 82.23 | 14.16 → 14.16 | 42.94 → 42.94 | 0 → 0 |
| oc-hyper | phone | 55.5 → 1.52 | 100 → 15.08 | 55.8 → 8.03 | 100 → 27.7 | 0 → 0 |
| oc-hyper | high | 55.15 → 1.52 | 100 → 15.15 | 55.7 → 7.72 | 100 → 26.52 | 0 → 0 |
| rossini-scarlatta | phone | 13.49 → 13.49 | 52.09 → 52.09 | 15.65 → 15.65 | 61.2 → 61.2 | 0 → 0 |
| rossini-scarlatta | high | 13.69 → 13.69 | 52.35 → 52.35 | 16.43 → 16.43 | 65.2 → 65.2 | 0 → 0 |

## Moving Free Drive check

Frozen 341ecd3b → this branch. Headless Chromium with SwiftShader. South Harbor link 27 at station 227 m, moderate traffic, 375 × 812 and 1440 × 810. Full steering left by day and right at night, one lane farther in for the right turn. Three frames 100 ms apart per view. Mean renderer.info counts include probe draws. Peak WebGL allocations use tests/gpu-mem.mjs at DPR 1.

| Preset and light | Draws | Triangles | Peak MiB, 375 | Peak MiB, 1440 |
|---|---:|---:|---:|---:|
| high · day | 182.0 → 182.0 | 543,530.3 → 543,530.3 | 186.717 → 186.717 | 252.340 → 252.340 |
| high · night | 183.8 → 183.8 | 544,061.7 → 544,061.7 | 187.650 → 187.650 | 252.316 → 252.316 |
| ultra · day | 297.7 → 297.7 | 958,865.7 → 958,865.7 | 197.481 → 197.481 | 292.782 → 292.782 |
| ultra · night | 297.7 → 297.7 | 957,862.2 → 957,862.2 | 198.174 → 198.174 | 292.431 → 292.431 |

Phone regression at 393 × 852, DPR 3, two quality switches per build. The original peaked at 284.3, 284.6 MB. This branch reached 284.3, 284.6 MB. The test ceiling is 350 MB. An unchanged baseline repeat reached 284.3, 284.8 MB. These are estimates from software rendering. No physical device was tested.
