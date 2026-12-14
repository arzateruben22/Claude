# An unsigned resort frontage

Replace the blank park boundary with three continuous landscaped berm loops, three arrival plazas, seven set-back guest wings, seven open parking structures and 18 palms. Reuse the existing tile batches. The three restricted streets stay unsigned.

Frozen builds from `npm run build`, baseline `1fdf06d` (HTML SHA-256 prefix `2d283ed9f5af`) and revised `dfda0dac5c18`. Playwright Chromium with SwiftShader. Saved before rebuilding.

| Same view | Before | After |
|---|---|---|
| high-resort-375-day | [Before](1-before.png) | [After](1-after.png) |
| ultra-resort-375-night | [Before](2-before.png) | [After](2-after.png) |
| ultra-harbor-1440-day | [Before](3-before.png) | [After](3-after.png) |

## Comparable main frames

The same seed and held camera on link 35 at 86.5% (375 × 812) and South Harbor Boulevard link 33 at 61% (1440 × 810). Standard style, DPR 1, 48° lens, 25 tiles, no moving traffic. High and Ultra use the phone caps. The table gives raw renderer.info calls and triangles after warmup, and peak modeled WebGL bytes during the sample. It excludes work on other probe frames. The separate phone check uses 393 × 852 at DPR 3 and two switches from Retro Low to Ultra and back. No device timings inferred.

| Preset / view | Calls | Triangles | Peak bytes |
|---|---:|---:|---:|
| high-resort-375-day | 52 → 52 | 186,027 → 185,995 | 211,445,904 → 211,421,348 |
| high-resort-375-night | 54 → 54 | 186,053 → 186,021 | 215,610,978 → 215,595,782 |
| high-harbor-1440-day | 52 → 52 | 192,647 → 192,557 | 296,649,860 → 296,634,664 |
| high-harbor-1440-night | 54 → 54 | 192,673 → 192,583 | 302,509,240 → 302,494,044 |
| ultra-resort-375-day | 91 → 91 | 367,437 → 367,373 | 243,396,976 → 243,381,780 |
| ultra-resort-375-night | 93 → 93 | 367,463 → 367,399 | 243,450,808 → 243,435,612 |
| ultra-harbor-1440-day | 92 → 92 | 378,717 → 378,537 | 342,856,664 → 342,841,468 |
| ultra-harbor-1440-night | 94 → 94 | 378,743 → 378,563 | 342,856,664 → 342,841,468 |

On the baseline, selected boot + phone checks passed 4/4 with 288, 288.3 MB peaks. On this change, the phone GPU selection passed 2/2 with 284.3, 284.6 MB peaks. The limit is 350 MB.

Both builds passed all six Node checks in `tests/anaheim-{resort,graph,art,forecourts,footprints,furniture}.mjs`. Checked 91,960 boundary points with at least 1.883 m clearance and all 42 tile budgets. Frontage alone fell from 13,060 to 5,022 triangles and 757,480 to 291,276 geometry bytes. A wider sweep initially exposed one extra batch facing west. Moving one wing 14 m corrected that. Retested all eight directions with unchanged visible batch counts. Phone switch checks used the first build `79deddee6f6b`. The eight actual street measurements below use the corrected build.
