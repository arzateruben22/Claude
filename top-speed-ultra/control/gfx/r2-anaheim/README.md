# The Anaheim streets at ground level

The left and right views use the same street, position, heading, day or night preset and seeded traffic. Four of the 28 verified pairs are here. All captures are Playwright Chromium with SwiftShader, clear weather, 48° camera at 1.65 m, 2.6 m ahead of the car. Freeze each `npm run build` in its own directory.

| View | ca925f5 | 676ccc1 |
| --- | --- | --- |
| Harbor 33 at 61%, Retro Low 375 × 812 | [Day](retro-harbor375-day-before.png) | [Day](retro-harbor375-day-after.png) |
| Street 28 at 87%, Retro Low 375 × 812 | [Night](retro-signals375-night-before.png) | [Night](retro-signals375-night-after.png) |
| Resort 35 at 68%, Ultra 1440 × 810 | [Day](ultra-resort1440-day-before.png) | [Day](ultra-resort1440-day-after.png) |
| Harbor 33 at 61%, Ultra 1440 × 810 | [Night](ultra-harbor1440-night-before.png) | [Night](ultra-harbor1440-night-after.png) |

The later camera optimization only runs on High. Geometry comes from the four existing slices. No new geographic sources. Rebuild with `tools/anaheim/{footprints,forecourts,furniture}.mjs` in that order, using Node. Facades, lighting, landscape design and the classification of unlabeled lots are interpretive.
