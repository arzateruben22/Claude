# Anaheim crossings and CA-22 · December 16, 2026 PT

Run `node tests/one-drive-routes.mjs <frozen-game.html> --width=375 --proof` and repeat with `--width=1440`. Files are named by viewport width and ramp. These are JPEG 80 captures of the live canvas from Chromium with SwiftShader, DPR 1 and Moderate traffic. Software timing includes pixel readback and does not measure iPhone performance.

The six-frame strips sample every four 120 Hz ticks. The third frame changes road ownership. Ramp 124 enters Anaheim after a switch from Retro Low to High. Ramp 472 goes the other way, from High to Retro Low. The route and the preview drivers survive both crossings. The CA-22 strips show three cockpit samples per trip on Retro Low, at ticks 13 and 91 and on reaching the connecting road. All intervening physics ticks are checked for continuity.

| Width | Route | Drivers | Frames | Measurement |
| ---: | --- | ---: | ---: | --- |
| 375 | 124 inbound | 23 | 6 | Maximum camera step 0.400 m |
| 375 | 472 outbound | 319 | 6 | Maximum camera step 0.401 m |
| 375 | 339 → 128 | 16 | 3 | 2,044 ticks, ≥12.010 m/s, max step 0.125491 m |
| 375 | 1016 → 557 | 22 | 3 | 268 ticks, ≥12.009 m/s, max step 0.150348 m |
| 1440 | 124 inbound | 23 | 6 | Maximum camera step 0.428 m |
| 1440 | 472 outbound | 319 | 6 | Maximum camera step 0.440 m |
| 1440 | 339 → 128 | 16 | 3 | 2,044 ticks, ≥12.008 m/s, max step 0.125491 m |
| 1440 | 1016 → 557 | 22 | 3 | 268 ticks, ≥12.009 m/s, max step 0.150348 m |

The 375 crossing run passed on the third frozen One Drive build. The new CA-22 capture section then passed separately on the fourth build. The full 1440 run passed on the third build. Crossing frames including readback took 12,651 and 3,510 ms at 375, and 15,205 and 5,924 ms at 1440. The test compares these against their adjacent frames. Driver counts refer to the preview set at the crossings and the active set in the first CA-22 sample.

The first outbound test failed. Changing to Low pruned 175 distant drivers on the first freeway tick. After preserving the original range until the overlap ends, `tests/anaheim-coast.mjs` retained 319/319 and retired all 175 distant drivers on release. All 22 inbound and 31 outbound CPU cases passed. `tests/anaheim-approach.mjs` passed 22 handoffs, backing out, Pursuit isolation, a freeway reroute, two in-place refusals and 85 simulation frames across five venue routes.
