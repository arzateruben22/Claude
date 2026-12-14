# Palm fronds, shade trees and street-level architecture

Give palms tapered ringed trunks, curved overlapping fronds and split tips. Broaden the shade tree crowns and vary facades by neighborhood. Add window returns, sills, glass entries, canopies and roof equipment close to the car. Reuse the tile geometry and existing distance cutoffs. The lamp bake and street shader are unchanged.

Frozen builds from `npm run build`, baseline `1fdf06d` (HTML SHA-256 prefix `2d283ed9f5af`) and revised `e749afe0b65c`. Playwright Chromium with SwiftShader. Saved before rebuilding.

| Same view | Before | After |
|---|---|---|
| high-harbor-1440-day | [Before](1-before.png) | [After](1-after.png) |
| ultra-harbor-1440-night | [Before](2-before.png) | [After](2-after.png) |

## Comparable main frames

The same seed and held camera on link 35 at 86.5% (375 × 812) and South Harbor Boulevard link 33 at 61% (1440 × 810). Standard style, DPR 1, 48° lens, 25 tiles, no moving traffic. High and Ultra use the phone caps. The table gives raw renderer.info calls and triangles after warmup, and peak modeled WebGL bytes during the sample. It excludes work on other probe frames. The separate phone check uses 393 × 852 at DPR 3 and two switches from Retro Low to Ultra and back. No device timings inferred.

| Preset / view | Calls | Triangles | Peak bytes |
|---|---:|---:|---:|
| high-resort-375-day | 52 → 52 | 186,027 → 185,933 | 211,445,904 → 211,375,186 |
| high-resort-375-night | 54 → 54 | 186,053 → 185,959 | 215,610,978 → 215,540,260 |
| high-harbor-1440-day | 52 → 52 | 192,647 → 191,981 | 296,649,860 → 296,579,142 |
| high-harbor-1440-night | 54 → 54 | 192,673 → 192,007 | 302,509,240 → 302,438,522 |
| ultra-resort-375-day | 91 → 91 | 367,437 → 367,249 | 243,396,976 → 243,326,258 |
| ultra-resort-375-night | 93 → 93 | 367,463 → 367,275 | 243,450,808 → 243,380,090 |
| ultra-harbor-1440-day | 92 → 92 | 378,717 → 377,481 | 342,856,664 → 342,785,946 |
| ultra-harbor-1440-night | 94 → 94 | 378,743 → 377,507 | 342,856,664 → 342,785,946 |

On the baseline, selected boot + phone checks passed 4/4 with 288, 288.3 MB peaks. On this change, the phone GPU selection passed 2/2 with 284.3, 284.6 MB peaks. The limit is 350 MB.

All seven Node checks passed in `tests/anaheim-{canopy,depth,art,graph,footprints,forecourts,furniture}.mjs`. Reran depth with `--base=1fdf06d`. No lot increased its vertex or triangle count across 8,023 lots. Facade output fell from 665,016 to 641,488 vertices and from 330,058 to 318,294 triangles, including 142,216 near-only triangles. Checked 180 seeds per species. Palm vertices fell from 108 to 99, shade trees from 70 to 24. Updated the art test because it assumed every omitted face was at ground level. It now verifies near-only trim separately while retaining the road and stadium checks.
