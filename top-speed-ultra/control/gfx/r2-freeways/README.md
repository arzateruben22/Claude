# CA-241, wall clearance and freeway lighting

Same road station, lane, 28 m/s, clear weather and traffic seed 7. Playwright headless Chromium on SwiftShader, Standard. On CA-241 the seat follows the revised pavement elevation. The 1021 view looks from 1.55 m above station 123 toward 139, 48° FOV. Other frames here use chase.

| View | ca925f5 | ee1ccbd |
| --- | --- | --- |
| High, ramp 1021, 375 × 812 | [Day](high-wall-day-before.png) | [Day](high-wall-day-after.png) |
| High, I-405 N at 11,407 m, lane 3, 375 × 812 | [Night](high-375-night-before.png) | [Night](high-375-night-after.png) |
| Ultra, I-405 N at 20,100 m, lane 2, 1440 × 810 | [Day](ultra-1440-day-before.png) | [Day](ultra-1440-day-after.png) |
| Ultra, I-405 N at 11,407 m, lane 3, 1440 × 810 | [Night](ultra-1440-night-before.png) | [Night](ultra-1440-night-after.png) |

Run `node tests/ca241-profile.mjs` and `node tests/wall-clearance.mjs` to measure the road profile and full width of the crossing decks. The projection and probe tests in the progress entry isolate changes that can occupy very few pixels.
