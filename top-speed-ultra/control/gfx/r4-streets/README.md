# Harbor shopfronts and tree silhouettes · round 4, #32

Compare the same Harbor curb from the cockpit at 375 and 1440 px. The day pairs use High and the sunset pairs use Ultra. Four fictional shop signs and the lit bays share the existing street atlas. The stepped coping stays under each measured building height.

`node tests/anaheim-art.mjs` streamed 239 meshes. The largest 25-tile set fell from 3,385,976 to 3,234,272 bytes and 60,367 to 58,886 triangles before sign panels. The separate sign draw gained panels. The 563 measured outlines went from 32,034 to 32,334 triangles. The broader crowns use less geometry per tree (palm 2,886 → 2,290 bytes, shade tree 792 → 632).

A first pass by a wall at link 27 obscured much of the frontage. The pairs here use a clearer view at link 69. The menu preview is stopped before the drive to keep its textures consistent. We repeated the first daytime portrait drive with an extra warm-up on both builds to remove a small starting-position difference.

## Moving Free Drive check

Frozen 341ecd3b → this branch. Headless Chromium with SwiftShader. South Harbor link 69 at station 96 m, moderate traffic, 375 × 812 and 1440 × 810. Looking right about 26° in portrait and 15° in landscape. Three frames 100 ms apart per view. Mean renderer.info counts include probe draws. Peak WebGL allocations use tests/gpu-mem.mjs at DPR 1.

| Preset and light | Draws | Triangles | Peak MiB, 375 | Peak MiB, 1440 |
|---|---:|---:|---:|---:|
| high · day | 178.5 → 178.5 | 436,997.3 → 437,026.8 | 176.276 → 176.245 | 241.314 → 241.291 |
| high · sunset | 177.3 → 177.3 | 436,350.8 → 436,387.2 | 175.935 → 175.921 | 241.601 → 241.570 |
| high · night | 180.5 → 180.5 | 436,119.0 → 436,167.7 | 176.320 → 176.289 | 241.152 → 241.137 |
| ultra · day | 309.7 → 309.7 | 831,294.2 → 831,379.7 | 186.405 → 186.391 | 281.429 → 281.406 |
| ultra · sunset | 309.5 → 309.5 | 831,247.0 → 831,334.7 | 186.438 → 186.423 | 281.223 → 281.208 |
| ultra · night | 313.5 → 313.5 | 832,026.5 → 832,099.8 | 186.844 → 186.814 | 281.267 → 281.253 |

Phone regression at 393 × 852, DPR 3, two quality switches per build. The original peaked at 284.3, 284.6 MB. This branch reached 284.3, 284.8 MB. The test ceiling is 350 MB. An unchanged baseline repeat reached 284.3, 284.8 MB. These are estimates from software rendering. No physical device was tested.
