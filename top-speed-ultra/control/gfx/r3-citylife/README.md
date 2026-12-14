# Shuttles, local drivers and evening foot traffic

Teal passenger shuttles pull in at mapped shelters, wait five seconds and rejoin traffic. Cars signal and yield at mapped driveways. Visitors walk or gather outside Lot 57 and Vega & Vinnie’s at night. Use existing traffic slots and put signal-controlled crossings first. With Light traffic, reserve one of three body types for shuttles. Pursuit keeps its own traffic.

Frozen builds from `npm run build`, baseline `1fdf06d` (HTML SHA-256 prefix `2d283ed9f5af`) and revised `2518f91ed6d1`. Playwright Chromium with SwiftShader. Saved before rebuilding.

| Same view | Before | After |
|---|---|---|
| Harbor shuttle, 7 seconds | [Before](1-before.png) | [After](1-after.png) |
| Claudina after dark | [Before](2-before.png) | [After](2-after.png) |
| Lot 57 after dark | [Before](3-before.png) | [After](3-after.png) |

## Comparable main frames

The same seed and held camera on link 35 at 86.5% (375 × 812) and South Harbor Boulevard link 33 at 61% (1440 × 810). Standard style, DPR 1, 48° lens, 25 tiles, no moving traffic. High and Ultra use the phone caps. The table gives raw renderer.info calls and triangles after warmup, and peak modeled WebGL bytes during the sample. It excludes work on other probe frames. The separate phone check uses 393 × 852 at DPR 3 and two switches from Retro Low to Ultra and back. No device timings inferred.

| Preset / view | Calls | Triangles | Peak bytes |
|---|---:|---:|---:|
| high-resort-375-day | 52 → 52 | 186,027 → 186,027 | 211,445,904 → 211,445,904 |
| high-resort-375-night | 54 → 54 | 186,053 → 186,053 | 215,610,978 → 215,610,978 |
| high-harbor-1440-day | 52 → 52 | 192,647 → 192,647 | 296,649,860 → 296,649,860 |
| high-harbor-1440-night | 54 → 54 | 192,673 → 192,673 | 302,509,240 → 302,509,240 |
| ultra-resort-375-day | 91 → 91 | 367,437 → 367,437 | 243,396,976 → 243,396,976 |
| ultra-resort-375-night | 93 → 93 | 367,463 → 367,463 | 243,450,808 → 243,450,808 |
| ultra-harbor-1440-day | 92 → 92 | 378,717 → 378,717 | 342,856,664 → 342,856,664 |
| ultra-harbor-1440-night | 94 → 94 | 378,743 → 378,743 | 342,856,664 → 342,856,664 |

On the baseline, selected boot + phone checks passed 4/4 with 288, 288.3 MB peaks. On this change, the phone GPU selection passed 2/2 with 284.3, 284.6 MB peaks. The limit is 350 MB.

Six Node checks passed on both builds in `tests/anaheim-{buses,driveways,evening,coast,graph,art}.mjs`. Covered all 71 shelters, five-second stops, restarts, red lights, blocked lanes, 10 driveway entries and four exits including a lot, and 5,768 density and crossing checks. The first camera harness kept a stale list across a traffic reseed. Corrected it and verified a nonempty render list. With Light traffic (14 slots), the first Harbor sample cost 191 → 202 High draws. Limiting the light fleet to two car types and one shuttle fixed this. Final live High views at 960 × 540, day on Harbor then night outside the cantina and Lot 57, respectively, measured 191 → 191, 100 → 78 and 204 → 182 calls. Triangles increased 402,401 → 408,197 (one more vehicle in view), 262,081 → 262,177 and 430,762 → 430,890. The evening scenes gained two visitors apiece. The combined busiest-street check initially failed `cars > 0` after the harness cleared traffic and stepped only 0.25 s. The original baseline passed, so this is not counted as a baseline failure. Advanced the test one second to cover a full 0.85 s seeding interval. No assertion changed. Both switches passed with 14 cars, 25 tiles and a 241.8 MB peak on the combined build, compared with 252.3 MB at the same West Broadway tile window on baseline. The separate combined overlap check passed at 317.4 MB. These allocations come from the WebGL model. The final combined game built successfully and passed all 16 targeted local Anaheim suites, the browser activity checks and the busiest-street GPU test.
