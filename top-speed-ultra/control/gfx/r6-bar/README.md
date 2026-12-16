# Vega & Vinnie’s rendering checks

At Low and HD, the distant opaque street mesh still uses one draw. Each 64 m cell includes the full bounds of every triangle assigned to it. Only the eye camera draws the visible cells. Reflections and shadow maps keep the full set. The building and its neighbours now share a roof draw. The overhead cut still hides only the bar’s roof and ceiling.

`node tests/venue-batches.mjs` passed 4/4 before and 6/6 after. The new checks turn the camera through the real street mesh and exercise the actual parking lot walkers. The street mesh’s attributes and index shrank from 3,803,688 to 2,282,360 bytes. The original lot released 0 of 46 skeleton textures through Low → HD → Ultra → HD → Low → exit. The revised lot released each one exactly once.

The S1 scenery budget predates guest meshes and crowd cards. Those now count with the other people. The populated pass and full frame are checked separately. Each pool light still has exactly 684 triangles for the table and lamp, with the S3 players and spectators measured separately. The car check follows the December 8 model upgrade, comparing each car’s kind, paint and transform as the high-detail range grows from 12 to 36 spaces. The old third-person lot position checks the obstructed orbit, with an additional clear view in the junction. Any failed check now exits nonzero.

A separate failure-path test ran old and new copies of the runner with `npx` deliberately unavailable. Both reported 0/1 on the build check. The process exit changed from 0 to 1. A missing on-foot HTML now prints the build command and exits 2. The normal suite uses the real build.

The guest selection check now reads nearby guests and taps the nearest button in a single game frame. The typed chat check pauses rendering while the real 0.8 s reply timer runs. This prevents a long SwiftShader frame consuming the lifetime of both lines. The check still requires an actual reply in 0.5–2 s, both bubbles drawn and the 1.5 s cooldown.

Measurements use Playwright Chromium and SwiftShader. GPU memory is an estimate. No physical iPhone was tested.

### Scenery at the original S1 poses

Both columns subtract avatars, staff, guests, cards and items. The unmodified build is the byte-identical round 5 merged bar. The new tests also check the fully populated pass and frame.

| Pose | Before triangles | After triangles | Limit |
| --- | ---: | ---: | ---: |
| Low entrance, 844×390 | 104,115 | 87,392 | 101,400 |
| Low overhead, 844×390 | 105,359 | 83,393 | 101,400 |
| Low overhead, 390×844 | 105,993 | 83,385 | 101,400 |
| HD overhead, 844×390 | 341,491 | 319,009 | 328,200 |
| HD overhead, 390×844 | 338,431 | 315,823 | 328,200 |

The Low TV view used 41 venue draws before and 40 after, meeting its limit of 40. In the HD entrance diagnostic, building all lot walkers before the first measurement increased visible person draws from 68 to 70 in landscape and 67 to 70 in portrait. Whole-frame draws there went 195 → 196 and 183 → 185, even as the roof saved one venue draw in both. Use the paired moving run for the performance comparison with the same crowd timing.

## Matched cameras

The door poses come from `node tests/venue-moving.mjs <frozen-directory> <tag> vv` and `node tests/venue-compare.mjs r6base r6bar vv`. Both widths passed, with 24 moving frames and the regular open crowd. The original venue HTML was byte-identical to the frozen round 5 build (SHA-256 prefix `d17220b6bcdb`), so the original numbers and JPEGs were reused. The repaired venue is `1be2c55b2fa9`. These are Playwright SwiftShader estimates. The 375 peak fell from 291.8 to 282.8 MiB. At 1440 it fell from 464.6 to 455.6 MiB.

| Door | Before | After |
|---|---|---|
| Low day 1440 | [View](low-1440-17-before.jpg) | [View](low-1440-17-after.jpg) |
| HD day 375 | [View](hd-375-17-before.jpg) | [View](hd-375-17-after.jpg) |
| Ultra night 375 | [View](ultra-375-21-before.jpg) | [View](ultra-375-21-after.jpg) |
| Ultra night 1440 | [View](ultra-1440-21-before.jpg) | [View](ultra-1440-21-after.jpg) |

The old suite could exit successfully after a failure. A controlled failing invocation now exited 1. A missing build exited 2. All 23 budget checks passed in the first revision. Its remaining memory failure was traced to two retained filtered reflection maps and three intermittently uploaded parts of a distant SUV. The venue now owns the filtered render target and releases it along with the source cube.
### Driving

Mean draws and triangles per frame, then peak estimated WebGL MiB. A single value means unchanged at the precision shown. Arrows run from base to candidate.

| View | 375 calls | Tris | MiB | 1440 calls | Tris | MiB |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 124.7 | 319,414 | 63.28 | 141.7 | 330,397 | 83.32 |
| Low night | 128.0 | 319,776 | 63.28 | 144.7 | 330,711 | 83.32 |
| High day | 157.7 | 457,896 | 166.82 | 174.7 | 475,943 | 231.86 |
| High night | 161.0 | 459,042 | 166.99 | 176.0 | 470,703 | 231.86 |
| Ultra day | 265.5 | 802,906 | 177.35 | 296.7 | 840,601 | 271.98 |
| Ultra night | 268.8 | 804,167 | 177.55 | 297.8 | 835,759 | 271.98 |

### Vega & Vinnie’s on foot

Mean draws and triangles per frame, then peak estimated WebGL MiB. A single value means unchanged at the precision shown. Arrows run from base to candidate.

| View | 375 calls | Tris | MiB | 1440 calls | Tris | MiB |
|---|---:|---:|---:|---:|---:|---:|
| LOW day | 94.5 → 93.0 | 141,322 → 122,067 | 132.4 → 117.6 | 108.5 → 108.0 | 166,279 → 149,436 | 152.5 → 137.6 |
| LOW night | 100.5 → 99.5 | 142,570 → 123,316 | 132.9 → 118.0 | 112.0 → 111.0 | 153,688 → 136,650 | 152.9 → 138.1 |
| HD day | 180.0 → 168.0 | 301,407 → 282,038 | 227.9 → 215.9 | 194.0 → 182.5 | 355,706 → 338,748 | 299.6 → 287.7 |
| HD night | 187.0 → 175.5 | 302,377 → 283,009 | 228.1 → 216.1 | 198.5 → 187.0 | 326,329 → 309,371 | 299.9 → 287.9 |
| ULTRA day | 408.5 → 393.0 | 986,446 → 986,320 | 290.9 → 281.9 | 437.5 → 422.0 | 1,095,044 → 1,094,918 | 463.9 → 454.9 |
| ULTRA night | 417.0 → 401.5 | 986,348 → 986,222 | 291.8 → 282.8 | 440.0 → 424.5 | 1,034,250 → 1,034,124 | 464.6 → 455.6 |

## Quality switches

The old 39-check budget, shadow, car and memory run passed 19 and failed 20. The revised groups passed 40/41 initially. The remaining failure identified two retained filtered reflection maps. Owning the targets fixed that leak and stabilised the geometry counts. A repeat still found one extra 2048 × 1152 broadcast texture. The cached Retro TV had updated its colour but kept sampling the old canvas for its glow.

The fast TV regression failed on that version (6/7) and passed after both references were updated (7/7). The frozen final `node tests/sportsbar.mjs --only=memory` run passed 2/2, satisfying the remaining targeted check. Both rounds matched exactly at Ultra (176 textures, 157 geometries), HD on the way down (162, 140) and Low (107, 103). The first round warmed the caches. The second added zero textures and zero geometries. The paired photos predate this last fix, which only changes a return to Low. Allocation estimates use Chromium SwiftShader.

## Third-person conversation

The full run exposed two heads just 53 px apart. The closer shoulder view now keeps nearby guests in frame while turning toward the conversation. The first adjustment separated the heads by 93 px but left an early speech bubble off screen. That run passed 9/10. Turning attention toward both speakers sooner fixed the bubble. `node tests/sportsbar.mjs --only=seamless` then passed 10/10 at 393 × 852. The two heads were 66 px apart, with the largest camera step 0.261 m and the return step 0.106 m. The threshold is 60 px and 0.35 m per step. Reduced motion still cuts.

`node tests/venue-talk-camera.mjs` covered 30 turns with a worst step of 0.309 m, 45 near-guest poses with minimum separation of 90.85 px and 56/56 visible speech anchors. The early version kept only 50/56 visible.

## Full suite

The first full candidate passed 208/210 and exited 1. The failures were the extra TV texture and the 53 px conversation. The targeted reruns above passed 2/2 and 10/10. The host-to-car walk covered 453 frames. The largest camera step was 0.065 m and the minimum luma was 37.3. The WebGL recovery check observed one loss and one restore.

The full original run on `668e82a3` passed 186/208 and incorrectly exited 0. The 22 failures comprised 17 scenery budgets, the obstructed avatar shadow, the parked-car quality switch, retained memory, selection of a moving guest and typed speech. The original 19/39 result above covered only the first four areas. Two extra clear-orbit cases account for the increase to 210 checks.

The next full run passed 209/210 and exited 1. It caught a 1.961 m step on the conversation check. A visible Talk icon can be up to 10 m away, but the test hook moves the player beside a guest beyond 2.2 m. This could put the camera sample before that shortcut and the next one after it. The revised check starts in speaking range, disables the shortcut, asserts zero displacement on acceptance and captures the pre-acceptance pose on the same frame. It retains the 0.35 m and 60 px limits. This last change affects the test harness only.

Running `node tests/sportsbar.mjs --only=seamless` against that same frozen HTML passed 10/10 and exited 0. The heads were 142 px apart, with steps up to 0.066 m in and 0.129 m back. The two logs contain 210 distinct passing checks between them. We have no single 210/210 run. Both used the same standalone bar build, SHA-256 `a7070464f788fd5e07c488d4787be46be68fe4587b286e6a4cbce0d72e6abe29`.
