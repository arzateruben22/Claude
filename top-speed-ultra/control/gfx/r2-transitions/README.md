# Freeway and street handoffs

Each pair is a single Playwright frame on headless Chromium with SwiftShader. Frozen builds `ca925f5` and `3ed20aa`, 375 × 812 and 1440 × 810, Standard Low at device scale 1, clear day or night, traffic seed 7. Lens 58°, 7.8 m behind and 2.9 m above the car. A negative station is before the transfer.

| Ramp and station | Original | Revised |
| --- | --- | --- |
| 472, −0.25 m | [Day](472-day-before.png) | [Day](472-day-after.png) |
| 102, −35 m | [Night](102-night-before.png) | [Night](102-night-after.png) |
| 355, +0.25 m | [Day](355-day-before.png) | [Day](355-day-after.png) |
| 1055, +10.25 m | [Night](1055-night-before.png) | [Night](1055-night-after.png) |

For the moving check, run `node tests/anaheim-drivethrough.mjs path/to/top-speed-ultra.html`. It steers six routes at 12 m/s with 120 Hz physics, normal collision and 30 Hz streaming. The shared terrain and driver lists remain in view after the wheels change networks. The preview has a 150 m safety limit when looking back.
