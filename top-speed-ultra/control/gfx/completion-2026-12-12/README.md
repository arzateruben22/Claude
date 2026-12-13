# OC Ultra · Second playtest

The single-file build at `3ed4b80` is the reference unless a section identifies a later commit. Pairs use the same station, camera relative to the road, clear daytime light and 844 × 390 viewport. The older frame is on the left. The camera moves vertically with the driving surface. All frames use headless Chromium through Playwright with SwiftShader. These are software-rendered checks.

[Test results and commands](checks.md) · [Anaheim](anaheim/README.md) · [Pursuit](pursuit/README.md) · [Driving and controls](drive/README.md) · [Cockpit and light](lighting/README.md) · [Phone](phone/README.md) · [Club safety](rooms/README.md) · [Vega & Vinnie’s](motion/README.md)

## I-5 at the 55

The West Main parapet crossed both lanes. At the next crossing the I-5 North deck descended through a southbound shoulder. The two southbound ramps then overlapped as the upper road came down. All three road surfaces now clear the crossings before descending.

| Measurement | Before | After |
| --- | ---: | ---: |
| Upper southbound road above the lower one | 1.05 m | 7.14 m |
| Northbound above southbound | 1.96 m | 8.08 m |
| Ramp height relative to West Main | −1.02 m | +7.40 m |
| Peak 10 m grade across the two upper roads | 27.15% | 7.84% |
| Unprotected right edge rows at 320–350 m on 970 | 3 | 0 |
| Open drops across the road network | 1 | 0 |

Heights are the minimum over the sampled plan overlap. The lane survey also checked for actual triangles 5 cm to 4.5 m above the driven surface. It found nine obstructions on ramps 349 and 970 before, four after changing only the shared descent, then none on all three ramps across 254,400 triangles in the final test.

![West Main Street crossing over the 55](street.webp)

![The I-5 North crossing viewed from the lower approach](north.webp)

![The two southbound connectors at the first low clearance](driver.webp)

![View through the last opening from inside the former deck](under.webp)

## Cloverleaf crossings

The [first wall survey](backs/README.md) located 13 low crossings on the lower leg of the same ramp. A guardrail could not be extended safely there. The returns now have a shallow approach cut that preserves the connected end. The new check projects 332 positions across the lower travel lanes onto the upper road. The minimum sampled gap grew from 1.20 m to 7.68 m. The separate triangle survey distinguishes a crossing from a 1.3 m barrier closing the very end of a dead-end path.

![I-405 North loop 221 approaching its underpass](loop-221.webp)

![CA-73 South loop 298](loop-298.webp)

![CA-73 North loop 794](loop-794.webp)

![The end of ramp 282](loop-282.webp)

The first loop build showed two issues in a separate survey of neighbouring structures. A CA-55 sound wall appeared at the upper merge of ramp 751. The same nearest-road ambiguity affected the CA-91 edge beside ramp 860. A pre-existing 12 cm CA-73 lip remained at the end of ramp 794. The measurements above refer to the crossings, away from those joins.

The lookup now keeps the two legs of a tight loop distinct. The yellow line and joining lane remain clear. The combined test found zero intrusions in 430,182 triangles across 144 chunks and bridges on the 13 loops. The [CA-73 approach](merge794/README.md) now matches the freeway to 0.97 cm over the last stretch and peaks at 6.21% grade.

![The sound wall blocking the CA-55 merge, then the same station without it](merge751.webp)

The combined build's full terrain scan covered 40,351,820 points on 1,129 tiles with zero ground, scenery or open-drop hits. The [actual barrier scan](backs/combined.json) checked 1,124,979 feet across 9,144 chunks. None of the 25 flagged runs were on a main road. At the 1.2 m pavement margin, 113 sampled points were over or beside the lower leg of the same loop, five on bridge sides and one on a face misprojected as a foot. The diagnostic intentionally keeps these raw flags.

## Reproduce the road checks

From the game folder, build each revision separately. Give each frozen copy a new name. Retain these scripts when checking out a revision that predates them.

```sh
d=control/gfx/completion-2026-12-12
z=tests/out/completion
mkdir -p "$z"
tag=base # then join for the I-5 pass, returns for the loop pass
npm run build && cp -r dist "$z/$tag"
GAME_HTML="$z/$tag/top-speed-ultra.html" npm test -- --only=boot,interchanges
node "$d/shot.mjs" "$tag" views
node "$d/shot.mjs" "$tag" return
node "$d/shot.mjs" "$tag" mergeview
node "$d/backs/clearance.mjs" "$z/$tag"
survey=control/gfx/freeway-clean-edges-2026-12-07/scripts
node "$survey/scan.mjs" "$z/$tag/top-speed-ultra.html" "$z/$tag-scan.json"
node "$survey/backs.mjs" "$z/$tag/top-speed-ultra.html" "$z/$tag-backs.json"
```

For the long geometry scans we held the render loop after opening the game. The scan's fixed 1.4 m slit estimate omits the wall extensions. Use the mesh survey for wall contact. Both tests count every sample, including bridge approaches.

## High frame time

Reproduce with `node control/gfx/completion-2026-12-12/compare.mjs tests/out/completion/base/top-speed-ultra.html tests/out/completion/combined/top-speed-ultra.html high`. The two web files have SHA-256 prefixes `455fab0b73a1` and `9cbab9d7a554`. The timed run had exclusive use of the test browser queue.

Each pair uses the same road-relative camera, clear daylight, stationary car, no traffic and 844 × 390 at DPR 1. Each draw includes a synchronous pixel readback. After two warm-ups the order alternates for eight pairs per view. See [all 48 timings](high.txt) and the local frames in `tests/out/completion/perf/{before,after}-high-{241-south,241-north,5-south}.png`. These measure SwiftShader on the same runner. Device GPU timing needs hardware.

| View | Median ms before → after | Mean ms before → after | Worst ms before → after | Draw calls before → after |
| --- | ---: | ---: | ---: | ---: |
| CA-241 South | 3,158.5 → 2,855.5 | 3,259.88 → 2,980.88 | 4,150 → 3,911 | 487 → 487 |
| CA-241 North | 2,581 → 2,530 | 2,580.50 → 2,530.38 | 2,734 → 2,619 | 481 → 481 |
| I-5 South ramp 970 | 2,640 → 2,554.5 | 2,634.62 → 2,560.25 | 2,718 → 2,785 | 635 → 636 |
| All samples | 2,640.5 → 2,577 | 2,825 → 2,690.5 | 4,150 → 3,911 | |

The pooled median fell 2.40% and the pooled mean fell 4.76%. At the rebuilt I-5 crossing the visible geometry increased by 3,892 triangles and the slowest draw took 67 ms longer. Both CA-241 views drew 560 fewer triangles.
