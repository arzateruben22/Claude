# Six Anaheim outings in Free Drive

Start Harbor Rush, Katella Bend, Claudina Valet or one of three photo stops from Start on → More or the green circles. Drive between Lot 57 and Vega & Vinnie’s on Claudina. Finish for earned credits, retry or keep driving. Local sprint records separate Open and Unleashed and exclude continued or assisted runs. While a destination is active, nearby activities wait until guidance ends.

Frozen builds from `npm run build`, baseline `1fdf06d` (HTML SHA-256 prefix `2d283ed9f5af`) and revised `41fb4cb424c4`. Playwright Chromium with SwiftShader. Saved before rebuilding.

| Same view | Before | After |
|---|---|---|
| 375 px chooser | [Before](1-before.png) | [After](1-after.png) |
| Harbor 375 day | [Before](2-before.png) | [After](2-after.png) |
| Harbor 1440 night | [Before](3-before.png) | [After](3-after.png) |

## Comparable main frames

The same seed and held camera on link 35 at 86.5% (375 × 812) and South Harbor Boulevard link 33 at 61% (1440 × 810). Standard style, DPR 1, 48° lens, 25 tiles, no moving traffic. High and Ultra use the phone caps. The table gives raw renderer.info calls and triangles after warmup, and peak modeled WebGL bytes during the sample. It excludes work on other probe frames. The separate phone check uses 393 × 852 at DPR 3 and two switches from Retro Low to Ultra and back. No device timings inferred.

| Preset / view | Calls | Triangles | Peak bytes |
|---|---:|---:|---:|
| high-resort-375-day | 52 → 52 | 186,027 → 186,027 | 211,445,904 → 211,445,904 |
| high-resort-375-night | 54 → 54 | 186,053 → 186,053 | 215,610,978 → 215,610,978 |
| high-harbor-1440-day | 52 → 52 | 192,647 → 192,647 | 296,649,860 → 296,649,860 |
| high-harbor-1440-night | 54 → 54 | 192,673 → 192,673 | 302,509,240 → 302,509,240 |
| ultra-resort-375-day | 91 → 91 | 367,437 → 367,437 | 243,396,976 → 243,396,976 |
| ultra-resort-375-night | 93 → 93 | 367,463 → 367,463 | 243,450,808 → 236,934,336 |
| ultra-harbor-1440-day | 92 → 92 | 378,717 → 378,717 | 342,856,664 → 342,856,664 |
| ultra-harbor-1440-night | 94 → 94 | 378,743 → 378,743 | 342,856,664 → 342,856,664 |

On the baseline, selected boot + phone checks passed 4/4 with 288, 288.3 MB peaks. On this change, the phone GPU selection passed 2/2 with 288, 288.3 MB peaks. The limit is 350 MB.

`node --experimental-transform-types --test tests/anaheim-activities.mjs` passed 4/4, `node tests/anaheim-routes.mjs` passed 6/6 (4,142 m, 48,259 physics ticks, empty roads), and `node tests/anaheim-graph.mjs` passed. Strip-only Node could not parse an existing TS parameter property. The first automated valet driver cut a diagonal turn, corrected the driver’s aim and reran with collision checks intact. Playwright outings passed on baseline and all three revisions. Checked start, simulated finish (+45), two 299 × 46 actions, retry, cancel, nearby start, saving a PNG and returning to driving. The measured build preceded a CSS-only fix for clipped phone instructions. Rebuilt as `6442b950130f` and reran the outings checks and pictures. A final route-name guard prevents two prompts after integrating street navigation. Rebuilt (`5f1ec5f862cd`), repeated the four activity checks, six drives and browser interactions successfully, and captured the final pictures.
