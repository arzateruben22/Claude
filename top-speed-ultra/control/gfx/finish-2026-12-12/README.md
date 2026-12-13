# OC Ultra playtest · 12 December 2026 PT

Each pair shows the earlier build on the left and the change on the right. The camera poses and lighting match within each pair. Builds were frozen outside `dist/` before each rebuild. Most pairs isolate one change against `3a35f99`. The integrated checks and exact scope of each run are in the [progress log](../../../PROJECT_OC_PROGRESS.md).

[Driving and scored tunes](handling/README.md) · [Lighting and instruments](lighting/README.md) · [Pursuit, Club, photos and ghosts](play/README.md) · [Anaheim streets](anaheim/README.md) · [Dance and walk cycles](motion/README.md)

## CA-241 and the 91

Standard Low, 844 × 390, clear day, same camera offsets relative to the road. These views compare `before` and `south` (through `ea48131`). The checkpoint positions are in [hill.json](hill.json).

![The northbound connector to CA-91 East, before and after](140.jpg)

Ramp 140 used to pitch down at a peak 72.29% grade. The new alignment peaks at 8.68%. The opposite direction of the 241 now follows the same descent. The two entry ramps on the return journey meet on one vertical curve.

![Paired decks on the descent](ridge.jpg)

![Southbound cut and ramp](summit.jpg)

On 71 nearby terrain tiles, 844 of 227,200 near triangles and 78 of 20,448 far triangles were steeper than 2 vertical to 1 horizontal. Neither detail level had any above that threshold in the repeat survey. The mesh counts stayed constant.

![The split at ramp 1067](gore.jpg)

The open-edge check counts 2 m intervals beside an uncovered drop. It found 365 runs over 1,078 m before this pass and one 2 m interval on ramp 970 afterwards. A separate check of the actual retaining walls measures the bottom of the rendered mesh against the terrain. Its previous [full scan](../freeway-polish-2026-12-12/backs-final.json) counted 446 runs over 2,746 m. Tapering the backs before crossings brought this down to 64 runs over 302 m. The simple fixed-depth estimate in `scan.mjs` assumes every back is 1.4 m deep and does not measure the built walls.

## Phone

![First-drive hint on I-405 North, before and after](hint.webp)

The first-drive hint moved up to the instruments. It yields to route instructions. Its text and solid background give 17.11 to 1 contrast. The 375 px progress card opens Goals and Passport across 343 × 73 px. Its former target measured 2 × 44 px.

![The original and abbreviated Harbor sign under the map](street.webp)

At 375 × 812 in Retro Low, the Harbor sign now fits in 73 px of text. The sign colours give 6.07 to 1 contrast. The full name stays available to assistive technology. This pair uses the Anaheim build with planted verges and the integrated build with the new canopy and HUD.

## Repeat from the game folder

Use the two revision checkouts in turn. Install the project dependencies and Playwright Chromium. These scripts use the game's browser hooks and SwiftShader. The phone script runs offline. The street check needs a build with Anaheim.

```sh
d=control/gfx/finish-2026-12-12
p=tests/out/finish
mkdir -p "$p"
tag=before  # use a new name such as after for the next build
npm run build && cp -r dist "$p/$tag"
game="$p/$tag/top-speed-ultra.html"
node "$d/shot.mjs" "$tag" hill
node "$d/phone.mjs" "$tag"
survey=control/gfx/freeway-clean-edges-2026-12-07/scripts
node "$survey/scan.mjs" "$game" "$p/$tag-scan.json"
node "$survey/backs.mjs" "$game" "$p/$tag-backs.json"
# After both builds are available
node "$d/street.mjs" "$p/after/top-speed-ultra.html"
node "$d/compare.mjs" "$p/before/top-speed-ultra.html" "$p/after/top-speed-ultra.html" high
```

For the large geometry surveys here we held the render loop with `await page.evaluate(() => window.__game.hold(true))` just after opening the game. This leaves the CPU available to the tile builders. Both surveys also work with the loop running.

The High comparison alternates the drawing order and waits for a pixel readback after each draw. It records eight timings per view and build after two warm-ups, with traffic removed. Hardware frame rates, iOS memory pressure, native sharing and live player connections require separate checks.

## Combined High draw timings

[Raw timings](high.txt) from the same two camera poses on `3a35f99` and `8db9401`, in milliseconds on SwiftShader. Eight samples per build per view after warm-up. The pooled mean moved from 2,752.75 to 2,721.31 ms. The southbound mean was essentially flat. Its slowest sample increased from 4,239 to 4,332 ms.

| CA-241 | Median before → after | Mean before → after | Calls | Triangles |
| --- | --- | --- | --- | --- |
| South | 2,949 → 2,846 | 3,091.50 → 3,092.13 | 506 → 487 | 1,234,696 → 994,278 |
| North | 2,378.5 → 2,280.5 | 2,414 → 2,350.5 | 502 → 481 | 1,756,046 → 1,479,732 |

[Barrier back survey](backs.json) records the remaining stations and sides after tapering at crossings. Its rows list path, rounded station, vertical gap, side, backing depth and lift. Positions and heights use metres.
