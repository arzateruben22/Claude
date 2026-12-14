# Pursuit pressure, escape and retry

Headless Playwright Chromium using SwiftShader, Standard Low, device scale 1. I-405 North at 11,508 m, lane 3, cockpit, clear weather, seed 7.

| Scripted HUD state | ca925f5 | Revised |
| --- | --- | --- |
| 375 × 812, day, under pace | [Bust](hud-375-day-before.png) | [Bust](hud-375-day-after.png) |
| 375 × 812, night, pulling away | [Gap](hud-375-night-before.png) | [Gap](hud-375-night-after.png) |
| 1440 × 810, night, pulling away | [Gap](hud-1440-night-before.png) | [Gap](hud-1440-night-after.png) |
| 375 × 812, two goals | [Result](card-375-night-before.png) | [Result](card-375-night-after.png) |

The HUD fixtures set 46.1 s, Heat 3, a 17 m tail by day and 1.8 s of sustained 86 m gap at night. The card fixture calls the end flow with four passes, 2.5× peak and two goals. Pressure is set directly, so spawned-unit count and top speed remain zero. HUD captures are from `749eeba`, the phone footer from `5330f31`. See `tests/patrol-lanes.mjs` and the Pursuit regression group for driving behavior.
