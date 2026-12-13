# Entering Anaheim in Free Drive

A car crossing I-5 ramp 124 used to see a yellow end wall and a hill where the local street would appear. The local window now streams while the car is still on the ramp. A plane through the crossing keeps the two paved surfaces apart. The street simulation owns the same drivers and clock on both sides. On Ultra, nearby trailing vehicles coast and the last piece of ramp stays visible to the chase camera for nine metres. Other tiers release the old scenery on entry, so the nearest guardrail and shoulder still change at the bottom of the frame. Explicit navigation back to a freeway still places the car.

The left and right columns use identical camera placement, traffic seed and daylight or night settings. Each day or night pair at the crossing is 4 cm apart. These are original Low Standard game frames from Playwright Chromium with SwiftShader.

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
| Final build with trimmed outgoing scenery | 112.3 MB | 319.7 MB | 112.3 MB |

The baseline run used the same drive and preset sequence without requiring a preview the old game lacked. Both earlier runs exceeded the 350 MB ceiling and the 12 MB recovery allowance. Both revised runs passed both limits and kept 25 tiles and 29 local drivers through both switches, with zero context losses. On phones, each green sign uses a 512 × 256 canvas instead of 1024 × 512. The paint layout and mip filtering stay the same. The last copy of each sign leaving the road releases its GPU texture. The canvas can be reused.

Run `node control/gfx/followup-2026-12-13/approach/panels.mjs game.html after` for the disposal check and matched camera. Ten panels shared seven maps at the interchange. Before, none were released when the road was cleared. After, all seven were released once. The camera looks straight at the Chapman Avenue sign from 19 m away.

| Earlier | New phone signs |
| --- | --- |
| ![Original Chapman sign](before-gantry.png) | ![Phone Chapman sign](after-gantry.png) |


## High and Ultra

On the first High run, retaining the whole clipped freeway in the rear view changed the median draw immediately after the crossing from 917 to 1,284 ms on SwiftShader. The second attempt kept the last ramp and removed the shadows of buildings and bridges behind the cut. The same position still took 953 ms against 905.5 ms. The final cut keeps that short rear strip on Ultra alone. On the other tiers the guardrail near the chase camera disappears at the crossing. All tiers preserve the streets, cars and signals ahead.

| Ultra just before the crossing | Ultra just after the crossing |
| --- | --- |
| ![Ultra two centimetres before](now-ultra-124-day--0.02.png) | ![Ultra two centimetres after](now-ultra-124-day-0.02.png) |

The same `pair.mjs` command with `after.html now ultra` captures these frames. The last time comparison uses the original build and the final one in both orders, with six measured frames per order and position after two warm-up pairs. Each timing includes a WebGL pixel readback. These are comparative software rendering costs on this machine. They do not predict device fps.

The first two passes on the final build averaged 33.50% less time over the four positions with equal weight. At 12 m the median was 3.30% slower and the mean 0.37% slower. A longer check added 32 pairs at that position. The original 12 pairs remain in the results below. Both builds drew 204 calls there with 551,582 triangles before and 533,602 after. The player and cameras are matched. The local population can differ because drivers now enter with the ramp.

| Metres relative to crossing | Pairs | Median before → after (ms) | Mean before → after (ms) |
| ---: | ---: | ---: | ---: |
| −16 | 12 | 3,676 → 2,459.5 | 3,771 → 2,509.92 |
| −0.02 | 12 | 2,860 → 1,326 | 2,901.75 → 1,323.17 |
| +0.02 | 12 | 926.5 → 895.5 | 928.58 → 901.67 |
| +12 | 44 | 1,004.5 → 993.5 | 1,223.73 → 1,219.80 |

The 12 m view was essentially even. Its single longest frame rose from 3,276 to 3,430 ms. Across all 80 pairs the mean fell 23.83%, median 5.23%, and maximum from 4,394 to 3,430 ms. The longer check weights the 12 m view more heavily. [Raw timings and draw counts](timing.json) include both earlier attempts. The `ms` field is the first draw. The `warmMs` arrays hold the paired measurements used here.

```sh
p=control/gfx/followup-2026-12-13/approach
node "$p/pair.mjs" before.html before high after.html
node "$p/pair.mjs" after.html revised high before.html
node "$p/pair.mjs" before.html before high after.html settled
```
