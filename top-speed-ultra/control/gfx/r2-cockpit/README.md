# Keeping speed and gear in view

Same camera input, I-405 North station 11,508 m lane 3, 28 m/s, 3,400 rpm, Jas, clear sky, seed 7. Headless Playwright Chromium on SwiftShader. Full steering except the Vela, where the speed used to sit behind the hand even near centre.

| Seat | ca925f5 | e2ea3cf |
| --- | --- | --- |
| GT, Retro Low 375 × 812 | [Day](rossini-gt-375-day-before.png) | [Day](rossini-gt-375-day-after.png) |
| GT, Retro Low 1440 × 810 | [Night](rossini-gt-1440-night-before.png) | [Night](rossini-gt-1440-night-after.png) |
| Brio, Retro Low 375 × 812 | [Night](rossini-brio-375-night-before.png) | [Night](rossini-brio-375-night-after.png) |
| Vela, High 375 × 812 | [Day](vela-e-375-day-before.png) | [Day](vela-e-375-day-after.png) |
| Hyper, High 1440 × 810 | [Day](oc-hyper-1440-day-before.png) | [Day](oc-hyper-1440-day-after.png) |

`node tests/cockpit-visibility.mjs` projects actual wheel, instrument and skinned arm triangles from the driver eye. It reports worst coverage over sampled poses. Entire screens include side widgets. Central dials, speed and gear are measured separately.
