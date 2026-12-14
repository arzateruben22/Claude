# Read the dashboard through moving corners

Move the side panels inward and tuck the illuminated scale under the rim. Increase weight and contrast on the small lettering, give the Vela’s turn guidance more space and bring the Hyper’s gauge closer to the centre. The steering ratio, lock and physics stay unchanged.

Frozen builds from `npm run build`, baseline `1fdf06d` (HTML SHA-256 prefix `2d283ed9f5af`) and revised `c4ca2729e074`. Playwright Chromium with SwiftShader. Saved before rebuilding.

| Same view | Before | After |
|---|---|---|
| rossini-gt-375-day | [Before](1-before.png) | [After](1-after.png) |
| rossini-gt-1440-night | [Before](2-before.png) | [After](2-after.png) |
| oc-hyper-1440-day | [Before](3-before.png) | [After](3-after.png) |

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

`node tests/cockpit-visibility.mjs --turn` passed 1,440 static poses with five lenses and 288 turning views on both the baseline (`--base=1fdf06d`) and final code. At 28 m/s entry, 120 Hz physics, with 60 Hz head and wheel motion, the hidden fraction of smaller lettering fell from 49.51% to 34.33%, side displays from 60.33% to 44.59%, outer scale from 11.99% to 7.03%. Speed and gear were clear in every sampled turn. An early lower tach placement failed the full-lock visibility assertion and was discarded. Tightening the dial reduced digit area, so the final version enlarged those digits. Visible speed and gear ink across the samples rose from 27,088 to 27,315 square CSS pixels. `node tests/cockpit-reach.mjs` passed 32 lock cases with no grip displacement. The render and phone selection (`seat view: horizon`, `cluster: the shown fields`, `cockpit interiors: the cabin`) passed 5/5 on baseline and the first complete build `cf336a2af13d` before the last digit enlargement. Matched eight cockpit outputs in Retro Low and High before and after, including the last digit revision. No frame changed draw calls or triangle counts. The extra I-405 North frames use station 11,508 m, lane 3, 28 m/s, seed 7 and a controlled steering and lateral load ramp. In Retro the eased lens differed by at most 0.027° and camera position by under 0.03 mm. The street table uses exactly equal poses.
