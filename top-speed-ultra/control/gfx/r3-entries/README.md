# Follow Anaheim streets to freeway entrances

Use Go to in Free Drive to reach connected ramps and both venues by street, with map guidance, missed-turn recovery, cancellation and freeway guidance after the merge. Preserve the car’s position when choosing a reachable route. Keep the existing scenery through continuous rear views up to the 320 m fog limit on Ultra.

Frozen builds from `npm run build`, baseline `1fdf06d` (HTML SHA-256 prefix `2d283ed9f5af`) and revised `bbd8dad38cb8`. Playwright Chromium with SwiftShader. Saved before rebuilding.

| Same view | Before | After |
|---|---|---|
| Ultra · departing by day · 190 m | [Before](1-before.png) | [After](1-after.png) |
| Ultra · Harbor at night · 185 m | [Before](2-before.png) | [After](2-after.png) |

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

The navigation suite passed 60 routing decisions with 641 exact graph joins and six explicit fallbacks from three starts. The side-street suite passed 25 approaches to all 22 entrances over 67,454 ticks at 120 Hz, with no curb hits. A first automated approach brushed a curb on ramp 899. A slower, wider approach through the sharp turn fixed the pilot, with the original collision rules. Passed 48,100 rear-facing camera samples at 37 seams. Playwright `anaheim-approach.mjs` passed 15 handoffs, both exclusions, backing out and Pursuit isolation. `anaheim-return.mjs` passed 22 entrances and retained all 1,908 drivers, including abort and Pursuit checks. `anaheim-drivethrough.mjs` passed six real physics transfers with no flags. The standalone and combined `tests/anaheim.mjs` browser test for Lot 57 → I-5 North passed, including a ten-leg route, immediate cancellation, no teleport and automated arrival after taking the ramp. The integration overlap memory test passed at 317.4 MB, 25 tiles and 29 cars. Replaced the previous test’s requirement for an instant transfer with unchanged pose, mapped directions, blocked street Auto-drive and a driven freeway merge. The merge test places the car 4 cm before the seam and uses the real 120 Hz transfer and subsequent freeway Auto-drive. `tests/anaheim-rear-views.mjs` passed on both builds. Same poses, old window absent in both baseline frames, revised window retained 25 tiles at 189.78 and 184.55 m before cleanup.
