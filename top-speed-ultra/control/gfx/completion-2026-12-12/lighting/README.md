# Freeway lighting and driver instruments

[Driving captures](traffic.jpg) and [Rossini instruments](cabin.png) show the original on the left. The instrument rows show the wheel straight, at left lock and at right lock. [Paddle tests](paddles.png) show the original, the first attempt with a square edge and the final tapered back, in that order.

## Matched views

Headless Chromium used SwiftShader, frozen production builds, clear weather, fixed day, traffic seed 7 and 28 m/s. The Ultra chase view is I-405 North at 20,100 m, lane 2, 844 × 390. The Retro Low Rossini GT view uses the same freeway at 11,508 m, lane 3, 390 × 844 with device scale 2. The two chase camera positions were identical. The two cabin positions were within 0.002 mm.

| Measurement | Before | After |
| --- | ---: | ---: |
| Ultra mean position error, 11 traffic samples | 5.592 m | 0.0078 m |
| Largest probe face, calls | 102 | 102 |
| Largest probe face, triangles | 140,016 | 140,040 |
| Cars and tree crowns in that cube | 15 and 16 | 16 and 16 |
| Ultra projected parts, including lamp poles | 29 | 41 |
| Retro Low cabin, calls | 387 | 387 |
| Retro Low cabin, triangles | 1,223,789 | 1,223,229 |
| 8% incline, maximum corner error at ±30° yaw | 67 mm | <0.5 mm |
| Same incline at ±60° yaw | 169 mm | <0.5 mm |

The camera and the reflected traffic now share one prediction time across all six faces. The position check compares each vehicle's path point at that time to its nearest reflected body in the horizontal plane, sampling 10–125 m from the camera. One body can be the nearest neighbour of two targets. The fixture assumes constant speed and lane offset. It simulates a seven-frame cycle at 60 fps and a 4.9 m lead for repeatability. SwiftShader does not establish device frame time. A still capture uses the actual pose.

The existing Ultra shadow batch added 12 shaft and arm projections, 24 triangles, at the lane-side lamps. The 128 slots still go to vehicles first. The projections stop at the barriers and fade into the sun map. Buildings keep the existing map. The road geometry has longitudinal grade and a level cross-section. The new tangent calculation keeps the footprint on the grade when a car slides across it. It remains a local approximation over crests.

At full lock one Rossini reading moves into the space outside the driver's wrist. A separate return angle avoids repeated redraws near the threshold. The first layout crowded the distance with the temperature, so the temperature and remaining mileage now move farther out. Both lock checks reported 175 mph and the intended turn in 350 ft, with zero repeat redraws at held inputs on the revised displays. The forearm still crosses the central tachometer.

The square-edge attempt alone left a bright line. Tapering the stock blades' backs hid the upper wall from the seat. The luxury paddles keep their own geometry. The separate high-quality GT fixture renders the actual brushed blades with no sky map and a directional light at five angles. The bright-pixel counts use a threshold of 127.5 in weighted 8-bit RGB. The fixture isolates the edge from the reflections and hands present in the full game.

| Right paddle | Light 1 | Light 2 | Light 3 | Light 4 | Light 5 | Pair triangles |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Original | 207 | 207 | 75 | 74 | 383 | 832 |
| Square edge | 166 | 166 | 166 | 166 | 166 | 272 |
| Tapered back | 0 | 0 | 0 | 0 | 0 | 272 |

The left blade had zero bright pixels in the original and final checks. The pair uses one call throughout.

## Verification and reproduction

All five production builds passed. Both Node tests below passed, including the 10 m prediction cap, stationary and opposing traffic, airborne exclusion, the sun-map boundary and light falling away from the road. All three baseline Ultra placements passed the face budget of 260 calls and 400,000 triangles. Only the I-405 day traffic view was paired on Ultra. The baseline CA-73 sunset and I-405 night views are additional references. No failed checks in this set.

From the game root run these commands. At each revision copy the output of `npm run build` to a separate directory before the next build. Set `BEFORE`, `ROAD` and `CABIN` to the frozen single-file HTMLs from the base (`3ed4b80`), the moving probe change and the side readings change respectively. Set `SQUARE` to the side readings commit to include the intermediate paddle test. Run the paddle test from the final checkout.

```sh
node tests/projection-geometry.mjs
node tests/probe-motion.mjs
d=control/gfx/completion-2026-12-12/lighting
node "$d/views.mjs" "$BEFORE" before traffic
node "$d/views.mjs" "$ROAD" after traffic
node "$d/views.mjs" "$BEFORE" before cabin
node "$d/views.mjs" "$CABIN" final cabin
node "$d/paddles.mjs" 3ed4b80 "$SQUARE"
```

The capture scripts write under `tests/out/second/` unless `PROOF_DIR` is set. The traffic frames are `{before,after}-ultra-traffic.png`, cabin frames `{before,final}-low-{cabin,left,right}.png` and paddle crops `{before,square,final}-paddle-{0..9}.png`. The paddle test compiles each cockpit revision against the same supporting modules. The cabin pair predates the final paddle taper.
