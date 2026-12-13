# OC Ultra · Second playtest

The single-file build at `3ed4b80` is the reference unless a section identifies a later commit. Pairs use the same station, camera relative to the road, clear daytime light and 844 × 390 viewport. The older frame is on the left. The camera moves vertically with the driving surface. All frames use headless Chromium through Playwright with SwiftShader. These are software-rendered checks.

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
survey=control/gfx/freeway-clean-edges-2026-12-07/scripts
node "$survey/scan.mjs" "$z/$tag/top-speed-ultra.html" "$z/$tag-scan.json"
node "$survey/backs.mjs" "$z/$tag/top-speed-ultra.html" "$z/$tag-backs.json"
```

For the long geometry scans we held the render loop after opening the game. The scan's fixed 1.4 m slit estimate omits the wall extensions. Use the mesh survey for wall contact. Both tests count every sample, including bridge approaches.
