# Entering Anaheim in Free Drive

A car crossing I-5 ramp 124 used to see a yellow end wall and a hill where the local street would appear. The local window now streams while the car is still on the ramp. A plane through the crossing keeps the two paved surfaces apart. The street simulation owns the same drivers and clock on both sides. On Ultra, nearby trailing vehicles coast and the last piece of ramp stays visible to the chase camera for nine metres. Other tiers release the old scenery on entry, so the nearest guardrail and shoulder still change at the bottom of the frame. Explicit navigation back to a freeway still places the car.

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
| 124 | Day | 37.58% | 10.18% |
| 124 | Night | 19.76% | 6.26% |
| 209 | Day | 41.69% | 10.67% |
| 149 | Day | 51.64% | 12.59% |

A separate Retro Low test drove a real physics tick at each of the 15 continuous entries. All 376 preview drivers retained their identities, including all 252 on the render lists. The signal clock advanced by 1/120 second. Maximum vertical travel was 4.94 mm or less. This also checks cleanup on backing away, routed trips, Pursuit and the two excluded CA-22 transfers.

The district starts appearing as far as 100 m before the crossing when enough of the ramp exists. The skyline can still change when streaming starts, the shoulder can change colour at the cut and the outgoing world eventually disappears behind the driver. An early attempt lost a tile transform. Another held the signal clock for one tick. A clipped palm needed space for its full crown.

## Reproduce from the game directory

Use separate copies of the two builds. The script writes the full captures under `tests/out/followup/`. The original was `2fdea01`. Final Low captures use the `now` prefix. An intermediate build kept nine extra metres on every tier. See the performance comparison below for why this is now an Ultra effect.

```sh
p=control/gfx/followup-2026-12-13/approach
node "$p/pair.mjs" before.html before
node "$p/pair.mjs" after.html now
node "$p/change.mjs" before now
node tests/anaheim-approach.mjs after.html
node tests/anaheim-overlap-budget.mjs after.html
node "$p/pair.mjs" before.html before high after.html
```

## Fitting the two layers on a phone

Tested with a 393 × 852 touch viewport at DPR 3, moderate traffic, ramp 124 at 55 m before the road end. [WebGL allocation samples](allocation.json) use the same model as the phone suite. They include texture uploads, buffers, render targets and the drawing buffer. They do not measure physical iPhone memory or the JavaScript heap.

| Frozen build | Starting Retro Low | Ultra peak | Back on Retro Low |
| --- | ---: | ---: | ---: |
| Original without street preview | 124.0 MB | 365.4 MB | 137.5 MB |
| First integrated overlap | 122.1 MB | 377.5 MB | 140.8 MB |
| With phone signs and last-use disposal | 116.4 MB | 323.7 MB | 116.4 MB |

The baseline run used the same drive and preset sequence without requiring a preview the old game lacked. Both earlier runs exceeded the 350 MB ceiling and the 12 MB recovery allowance. The last run passed both limits and kept 25 tiles and 29 local drivers through both switches, with zero context losses. On phones, each green sign uses a 512 × 256 canvas instead of 1024 × 512. The paint layout and mip filtering stay the same. The last copy of each sign leaving the road releases its GPU texture. The canvas can be reused.

Run `node control/gfx/followup-2026-12-13/approach/panels.mjs game.html after` for the disposal check and matched camera. Ten panels shared seven maps at the interchange. Before, none were released when the road was cleared. After, all seven were released once. The camera looks straight at the Chapman Avenue sign from 19 m away.

| Earlier | New phone signs |
| --- | --- |
| ![Original Chapman sign](before-gantry.png) | ![Phone Chapman sign](after-gantry.png) |
