# Entering Anaheim in Free Drive

A car crossing I-5 ramp 124 used to see a yellow end wall and a hill where the local street would appear. The local window now streams while the car is still on the ramp. A plane through the crossing keeps the two paved surfaces apart. The street simulation owns the same drivers and clock on both sides. Freeway drivers behind the car coast until the rear strip retires nine metres inside the district. Explicit navigation back to a freeway still places the car.

The left and right columns use identical camera placement, traffic seed and daylight or night settings. The rows under the first shot are 4 cm apart. These are original Low Standard game frames from Playwright Chromium with SwiftShader.

| Position | Frozen original | New approach |
| --- | --- | --- |
| 16 m before | ![The old wall at the ramp end](before-124-day--16.png) | ![Street and palm trees ahead](after-124-day--16.png) |
| 2 cm before | ![Before the old switch](before-124-day--0.02.png) | ![Approaching on the new ramp](after-124-day--0.02.png) |
| 2 cm after | ![After the old switch](before-124-day-0.02.png) | ![After crossing on the new ramp](after-124-day-0.02.png) |
| Night, 2 cm before | ![Before at night](before-124-night--0.02.png) | ![Approaching at night](after-124-night--0.02.png) |
| Night, 2 cm after | ![After at night](before-124-night-0.02.png) | ![Across the line at night](after-124-night-0.02.png) |

## How much of the scene changes across the line?

The table counts pixels whose mean absolute RGB change reached 24 out of 255. It includes ordinary camera motion. It describes this one boundary, without measuring the entire approach or frame time.

| Ramp | Light | Earlier | New |
| --- | --- | ---: | ---: |
| 124 | Day | 37.58% | 0.43% |
| 124 | Night | 19.76% | 0.24% |
| 209 | Day | 41.69% | 1.05% |
| 149 | Day | 51.64% | 3.42% |

A separate Retro Low test drove a real physics tick at each of the 15 continuous entries. All 376 preview drivers retained their identities, including all 252 on the render lists. The signal clock advanced by 1/120 second. Maximum vertical travel was 4.94 mm or less. This also checks cleanup on backing away, routed trips, Pursuit and the two excluded CA-22 transfers.

The district starts appearing as far as 100 m before the crossing when enough of the ramp exists. The skyline can still change when streaming starts, the shoulder can change colour at the cut and the outgoing world eventually disappears behind the driver. An early attempt lost a tile transform. Another held the signal clock for one tick. A clipped palm needed space for its full crown.

## Reproduce from the game directory

Use separate copies of the two builds. The script writes the full captures under `tests/out/followup/`. The original was `2fdea01`, and the new Low captures were saved as `third` after the planting correction.

```sh
p=control/gfx/followup-2026-12-13/approach
node "$p/pair.mjs" before.html before
node "$p/pair.mjs" after.html third
node "$p/change.mjs" before third
node tests/anaheim-approach.mjs after.html
node tests/anaheim-overlap-budget.mjs after.html
node "$p/pair.mjs" before.html before high after.html
```
