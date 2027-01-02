# Anaheim before the street rebuild

Source `55addddc679ca500d1060b7f3c93c81a285117d2`, 30 December 2026 Pacific. Typecheck and production build passed after a clean install. The production single-file game is 26.9 MiB, SHA-256 `ff7665c77980ea4b9710e11e791528b227d8a4298344efca8afb6b82999ddbf1`. The test runner uses that saved file and an archive of the same sources, so work on a different revision cannot affect a pending test.

## What the launch switch changes

`streets-closed` passed. Across 51 runs, no car passed any of the 17 roadblocks. No traffic entered closed streets. The release setting keeps just two freeway exits open.

All 40 CPU commands completed. 24 passed on the first run, 15 failed on the closed map and passed when opened, and one passed after the subprocess restriction was removed. All five failures named in the brief reproduced. They also passed in fresh Node processes with only `globalThis.__allStreets = true` set before imports. This changes the available starts, routes, traffic, ramps and roadblock meshes. The open runs use the same assertions. The table records both results because an open run can exercise different roads.

| Test under `tests/anaheim-*.mjs` | Default failure | Full town |
|---|---|---|
| graph | First start is Vega & Vinnie’s. Travel was 27.26 m in 12 s, below the 95 m threshold. | The first two starts change to Platinum Triangle and Harbor. Travel was 240.12 and 241.15 m. A separate drive from Vega in both configurations returned exactly 27.2591 m both times. The switch only changed which starts this check sampled. |
| driveways | All four test spawns had zero cars turning into or out of driveways. | The four initial spawns generated 8 turns. The test recorded 3 lot entries and 1 lot exit. |
| routes | `ActivityRoutes.ts` explicitly exports an empty list when closed. The check expects six routes. | All six exercised at light, moderate and heavy traffic. |
| frontage | The busiest 5 by 5 tile window yielded 17,544 mirror faces, above the 15,500 limit. | Peak 13,364. |
| turnarounds | The fixture starts on closed path −1845. An isolated replay hit an obstruction on tick 0 at both 14 and 25 m/s. | The same path completed at both speeds. The full check covers 97 turnarounds and 253,126 steps without impacts. |
| alignment | The Diamond Boulevard start is absent. `District.start` reads an undefined position. | The stall, crossing and both directions pass. |
| buses | No bus on the expected path −161. | 72 approaches, dwells and restarts. |
| coast | Outgoing traffic fails the moving and turning check. | 48 outbound ramps and 18 turns. |
| grid-signs | The expected additional arterial starts are absent. | Three additional starts verified. |
| navigation | The route planner cannot reach the closed Diamond Boulevard. | 160 routes and 2,726 turns. |
| network | `ANAHEIM_EXITS[id]` is undefined when the fixture requests a closed exit. | 8 physics drives, 9 through ramps and 70 exit-to-venue itineraries. |
| shoulders | Only 50 ramp joins compared with the expected 83. | All 83 joins, 8,288 triangles and no measured seam gap. |

### A separate mirror overflow in the closed game

For a diagnostic, a fresh closed `District` emitted each relevant tile through `tile` and `shineOf`. A second emission omitted only the graph's roadblock list in memory. All 17 roadblocks lie in seven tiles affecting 66 candidate windows. Four windows exceeded the cap. In the worst window, key −56043 near East Gene Autry Way, the count rose from 13,024 to 17,544 with the roadblocks. Removing their geometry for this comparison left a maximum of 13,364 across those windows. The overflow is real on the original closed map. A visible artifact on a phone is NOT PROVEN. No launch setting, mesh, test or limit was changed in the original files.

The default browser `entries` script passed all 35 exits and reported no errors. The default browser `card` check throws while looking up `activityReward` on a missing route. It calls `show(routes[0],0)` even when `ACTIVITY_ROUTES` is empty.

## Phone measurement

The default phone check requested a 393 × 852 touch screen at DPR 3. The game selected Low Retro and drew at 786 × 1,704. No page errors were reported. The script measures the original menu and Pursuit, independently of the fixed street camera set.

| Sample | Calls | Triangles | Textures | JS heap | Audio | GPU model peak |
|---|---:|---:|---:|---:|---:|---:|
| Menu | 403 | 429k | 44 | 190.2 MiB | 29.1 MiB | 90.8 MiB |
| Pursuit | 388 | 684k | 44 | 231.9 MiB | 88.0 MiB | 94.9 MiB |

## Reproduction

From `top-speed-ultra/` on the recorded revision, with dependencies and a Playwright Chromium shell installed, use the runner from the city branch. Include `control/gfx/freeway-pass4/scripts` in a sparse checkout. The harness runs the existing scripts individually, sequentially within a suite. `--set=node`, `--set=web` and `--set=regression` select a subset. It exits nonzero on any default failure. Retain the old output folder when comparing revisions.

```sh
npx tsc --noEmit -p tsconfig.game.json
npm run build
node tools/city-v2/baseline.mjs --out=tests/out/city-v2/repeat
node --import=data:text/javascript,globalThis.__allStreets=true tests/anaheim-frontage.mjs
node tools/city-v2/baseline.mjs --set=probe
node --import=data:text/javascript,globalThis.__allStreets=true tools/city-v2/baseline.mjs --set=probe
```

The original local logs are in `tests/out/city-v2/baseline/{plain,open}/`, one `.log` and `.rc` per run. A plain run uses the test as shipped. Some browser checks already open the town in their own init script. `open` records diagnostic reruns of failing Node checks and standalone browser checks. For the latter the runner preloads a Playwright context init script that sets only the same street flag. `--skip-finished` resumes from recorded exit codes in the same output directory. Only reuse it on an identical game and source revision.

Host for this run was Linux with four CPU cores and Node 24.22.1. The installed browser cache held Chromium 158.0.8127.18, so the local Playwright shell path was linked to that executable. Chromium required execution outside the restrictive shell sandbox. The browser's original SwiftShader flags were retained. Browser timings and the GPU memory model are software estimates. Native iPhone frame time and peak memory are NOT PROVEN here.

The sandbox denied the nested Node subprocess in `anaheim-neon2` with `spawnSync node EPERM` on both attempts. The runner records a separate unchanged retry outside that sandbox under `baseline/retry`. This retry passed. The original failures stay visible.

## Recorded commands

Each Node or browser name represents `node tests/anaheim-<name>.mjs`, except for `streets-closed` and `phone-budget` which omit the Anaheim prefix. The runner adds the game's path for scripts requiring it, invokes `activities` via `--experimental-transform-types --test`, and passes the `city-v2` label to `moving` and `pursuit`. Regression rows use `GAME_HTML=<saved-game> node tests/regression.mjs --only=<name>`. To print current local results, run `node tools/city-v2/baseline.mjs --status`.

| Suite | Default / diagnostic | Count | Commands |
|---|---|---:|---|
| node | PASS | 24 | streets-closed, activities, art, canopy, depth, entrances-data, evening, footprints, forecourts, furniture, gantries, grid-junctions, grid-lanes, grid-lengths, grid-limits, grid-pockets, lamplight, lot-arrival, neon3, neon4, probe, resort, rows, world |
| node | FAIL / PASS open | 15 | alignment, buses, coast, driveways, frontage, graph, grid-signs, navigation, network, routes, shoulders, side-streets, stubs, tapers, turnarounds |
| node | FAIL / FAIL open / PASS retry | 1 | neon2 |
| web | PASS | 3 | phone-budget, approach, entries |
| web | FAIL / PASS open | 3 | budget, card, drivethrough |
| web | INCOMPLETE | 1 | grid-drive |
| web | NOT RUN | 11 | moving, neon, overlap-budget, park, people, pursuit, rear-views, return, spectacle, street, visibility |
| regression | NOT RUN | 10 | venues-map, venues, venues-trips, cops-robbers, economy-venue, economy-lot57, economy-phone, cast-venues, cast-pack-venues, boot |

The default approach check passed. The default budget check failed to start in Anaheim. With the town explicitly open, budget passed preset switching and recovery, and card passed with the activity routes available. The owner paused work on a separate mode. Its regression remains visible as NOT RUN and excluded from unattended execution during the pause.

On 1 January I repeated the drive-through check using the original frozen game. The runs starting on 102 and 899 failed with the release closures. With only the test street switch on, the same six drives passed without a flagged route. Check both states again after integration.

## Complete original camera matrix

The [384 rows](before.csv) are from a single standalone build, identified by its hash in the [summary](before-summary.json). The first capture pass produced 21 photos in which the engine advanced the car after placing it. I kept the raw files and repeated the affected views with the car held. The position audit accepted 384 of 384 in the aligned set using 1 cm and 0.001 rad tolerance. The recording column identifies each repeat. Each PNG is a 3× phone screenshot. The canvas columns give the internal drawing resolution, which can be smaller.

| Original peak across 192 views each | Ultra | Retro |
| --- | ---: | ---: |
| Draw calls | 380 | 194 |
| Triangles | 1,127,177 | 339,370 |
| Renderer textures | 102 | 41 |
| Programs | 242 | 182 |
| Modelled GPU bytes | 295,699,198 | 174,286,456 |
| JS heap bytes | 568,027,146 | 801,685,358 |
| Median on the software renderer, ms | 10,131.75 | 2,451.08 |

Figures are separate maxima. The game counters include mirror and probe work but omit some subsequent effects. Peak GPU tracking starts after placement, so it cannot establish a peak during tile construction. The host used software graphics with concurrent jobs. The frame timings must never be used as phone FPS. The earlier texture-count anomaly still needs an on-device check.

To export the table again after selecting and validating all camera poses, run `node tools/city-v2/station-table.mjs aligned docs/city-v2/before.csv`.

### CPU comparison against the original

[All 40 commands](workshop/node-comparison.csv) include the closed results, the open retries after each failure and the wall times on review26. Empty retry fields mean the first command succeeded. Wall times are for the complete Node processes on a shared host. They cannot measure frame rate. The earlier baseline neon2 failure was a child-process restriction and passed on retry with subprocesses enabled.

The review26 snapshot (source manifest SHA-256 beginning ab54f4b36e9c) had 25 default passes, 14 passes only when opened and one open failure. Open frontage newly lost at least 20 sections of street wall. A separate open run at verge30 after the shared-plan repair in 393d03835 passed with 15,482 occupied slots, 121 streets and 13,364 mirror faces under the 15,500 limit. All 15 closed failures also occurred on the original. The complete comparison predates the later changes to the driveways, street trees and diner. Keep the 40-command rerun on the finished block open.
