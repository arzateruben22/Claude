# Anaheim ramp entries and junctions • 2026-12-12 Pacific

## Reproduce

Run from `top-speed-ultra/`. Freeze `dist/` after each `npm run build`.
The baseline is `3ed4b80`. The switch check uses `c987ea7`, the timed drive
uses `ac13183` and the final stripe and mesh checks use `513448d`.
The browser harness uses headless Chromium, SwiftShader, Low quality, Standard style
and a device scale factor of 1. The phone and desktop viewport widths are CSS pixels.
The preset applies its regular internal render scale.

```sh
node tests/anaheim-graph.mjs
node tests/anaheim-entries.mjs "$joins" > tests/out/second/after-entries.json
node tests/anaheim.mjs "$before" original
node tests/anaheim.mjs "$signals" revised
node control/gfx/completion-2026-12-12/anaheim/frames.mjs "$before" before
node control/gfx/completion-2026-12-12/anaheim/frames.mjs "$final" final
```

The fixed camera sits 5.5 m behind the I-5 north ramp 124 switch at 3.2 m above
the district surface. It faces along the ramp, with the car frozen immediately
after the switch. `tests/anaheim.mjs` separately follows the car from 46 m
before the ramp end for three seconds. It also checks three city starts, local
traffic, the Lot 57 parking trigger and freeway guidance.

## Browser switch measurement

[All 17 ramp samples](entries.csv) come from a 22 m/s Free Drive car in lane
zero at the switch station. The test recorded the pose before entering the
district, immediately afterwards and one 1/120 s physics step later.
Chromium reported no page errors on either build. Every sample had 25 active
tiles. The ranges below cover the 15 mapped entries.

| Immediate change | Baseline | With joined approaches |
| --- | ---: | ---: |
| Horizontal displacement | 13.72–35.05 m | 0 m |
| Vertical displacement | 41.30–51.17 m | 0 m |
| Absolute yaw change | 3.33–140.29° | 0° |
| Speed loss | 10 m/s | 0 m/s |

The first subsequent step changed height by at most 5.41 mm. Both CA-22
transfers retained their coordinates on The City Drive South, 763.59 m and
536.76 m away respectively.

## Road and signal checks

The graph test checked signals in each directed approach. The shared district
grade is a least-squares fit to a 5 × 5 sample of the existing terrain.
It rises 2.76 m/km east and 2.34 m/km north. Free Drive menu starts use that
fit directly. A mapped ramp entry offsets the plane to the exact height
of the car. All 881 base links agree with their tile transform to within 1 mm.

| Check | Result |
| --- | --- |
| Road elevation at menu-start datum | 35.28–61.74 m, maximum grade 0.362% |
| Continuous entries | 15, with an outgoing street at every terminal |
| CA-22 transfers | 339 and 1016 to The City Drive South |
| First quarter-second on each entry lane at 12 m/s | Worst vertical step 0.4 mm |
| Ramp and local strip tangent agreement | Maximum difference 0.95° |
| Peak 25-tile geometry across menu starts and mapped terminals | 6,554,328 bytes, 59,048 triangles |
| Signal approaches | 448, all on links at least 25 m long |
| Distinct cross-street phases | 195 of 195 pairs |
| Shared through-street phases | 95 of 95 pairs after correcting Manchester Avenue |
| Phases at the active entry terminals | 11 cross pairs and 2 through pairs correct |
| Crossed edge stripes at mapped entries | 9 across six ramps before clipping, 0 after |
| Local traffic in 90 simulated seconds | 11 turns, 5 red-light stops, 5 restarts, 10 parked |
| Directed access from all three starts | 863 links including every tested corridor |

Stop lines cover only the approaching lanes. The audit found 121 forward
approaches on two-way streets that previously painted the other side too.
Parking now requires at least two lanes in the chosen direction. That
excludes 207 long two-way links where parking could block the only through lane.

## Fixed-camera captures

| View | Before | Final |
| --- | --- | --- |
| Phone by day | [375](before-join-375-day.png) | [375](final-join-375-day.png) |
| Phone by night | [375](before-join-375-night.png) | [375](final-join-375-night.png) |
| Desktop by day | [1440](before-join-1440-day.png) | [1440](final-join-1440-day.png) |
| Desktop by night | [1440](before-join-1440-night.png) | [1440](final-join-1440-night.png) |

| Fixed view | Calls before → final | Triangles before → final |
| --- | ---: | ---: |
| 375 day | 121 → 113 | 121,363 → 119,709 |
| 375 night | 122 → 114 | 121,363 → 119,709 |
| 1440 day | 125 → 117 | 131,073 → 129,415 |
| 1440 night | 126 → 118 | 131,073 → 129,415 |

The three-second I-5 drive at 10 m/s reached Anaheim Way in both builds.
Straight-line displacement changed from 59.97 m to 30.17 m. That puts
the two moving cameras in different places. Their 375 day frames used
148 and 149 calls respectively. Both timed runs passed all assertions and
recorded 14 frames each. Each start streamed 25 tiles. The revised Harbor,
Platinum Triangle and Lot 57 starts had 32, 23 and 32 local cars respectively.
Lot 57 identified the parking location and the return to I-5 North used
ramp 472. The build, graph, entry, fixed-view and drive checks passed with
no failed test cases.

Raw fixed frames use `tests/out/second/{before,final}-join-*.png`. The
timed drive uses `tests/out/anaheim/{original,revised}-*.png`. The first
camera trial was discarded because the old layer had a palm at the camera
and needed a matrix refresh. The retained captures use the corrected camera
on both builds.

## Limits

The layer change still replaces freeway scenery and traffic. There is no
overlap render pass. Elevation follows the regional grade, so the district
does not represent each local overpass or crest. The CA-22 map gap is
approximately 0.5–0.8 km and remains a transfer. Explicit freeway navigation
still places the car on an entrance. Lane counts and light schedules are
simulated. The graph memory figure measures geometry arrays and does not
establish physical-device GPU or frame-time performance.

## Dense district GPU budget · December 13 Pacific

`node tests/anaheim-budget.mjs tests/out/completion/combined/top-speed-ultra.html` samples lane zero at 5 m intervals, visits the 663 distinct tile windows and totals their geometry arrays on the current graph. The largest sampled 25-tile window centred on South Olive Street held 7,123,092 bytes. The test then uses that same location in each frozen web build. It enters Free Drive through the main menu at 393 × 852, DPR 3, daylight and light traffic. It moves the car to the sample, seeds local traffic, and keeps 25 tiles active. The model counts WebGL allocations.

| Test | Initial Retro Low | First Ultra peak | First return | Second Ultra peak | Second return |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Base](base-memory.txt) | 131.5 MB | 271.3 MB | 135.3 MB | 271.3 MB | 135.3 MB |
| [Combined](combined-memory.txt) | 121.2 MB | 261.1 MB | 125.0 MB | 261.1 MB | 125.0 MB |

Both passed the same 350 MB cap and 12 MB recovery allowance as the freeway check. The return was 3.8 MB above each run's initial value. There were 13–14 vehicles, zero context losses, no reloads and no browser errors. Initial texture counts vary with the menu loading state. Compare recovery within each run.

An earlier experiment called `Game.start` from the menu without closing the React screen. It sampled 91 MB on Low and 137.8 MB after recovery on the base, 91 MB and 132.5 MB on the combined game. Both exceeded the recovery allowance. That path bypasses the player's screen transition. The final check clicks Free Drive and Start run and asserts that the menu is absent for every sample. No game code or budget changed in response. See local `tests/out/completion/dense{,-base,-diagnose,-menu}.log`.
