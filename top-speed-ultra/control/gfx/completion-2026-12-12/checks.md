# Combined tests · December 13, 2026 Pacific

Run from `top-speed-ultra/`. Each production build was copied out of `dist/` before the next build. Playwright ran headless Chromium with `--use-angle=swiftshader`. The table identifies the actual HTML inputs. The final web rebuild matched the tested file byte for byte.

| Frozen file under `tests/out/completion/` | Bytes | SHA-256 |
| --- | ---: | --- |
| `base/top-speed-ultra.html` at `3ed4b80` | 13,525,451 | `455fab0b73a1c32351b5c4f663c4a4b708d7f420d4a8db49a785339df905923d` |
| `combined/top-speed-ultra.html` and `final/top-speed-ultra.html` | 13,547,002 | `9cbab9d7a554aefded7510b3fbf3d1b95e290ad9c8819735b203951fd2573b0d` |
| `ios/top-speed-ultra.html` | 13,565,282 | `e638cbf7ccc8af4da573560f31bf5e4b8efe1b87bbf4fc8a6e0a43cb88e50615` |

## Browser regression commands

Run the commands separately. The geometry selection includes an ordered navigation case whose starting point depends on the two previous cases. Run the full interchange group as well. Keep CPU and frame timings exclusive of other browser suites.

```sh
z=tests/out/completion
export GAME_HTML="$z/combined/top-speed-ultra.html"
npm test -- --only=boot
npm test -- --only=interchanges
npm test -- --only=boot,interchanges '--check=I-5 South connectors|no neighbouring surface|cloverleaf returns|CA-73 North ramp 794|cut starts, shallow|CA-241|roads meet level|levelled heights|heights and ends baked|no barrier hangs|CA-91 West starts|I-405 North retaining'
npm test -- --only=phone '--check=menu fits a 390|375 px menu gives|GPU memory budget|two fingers on|phone handbrake'
npm test -- --only=render,perf '--check=renders day, clear|road chunks build|governor:|cockpit interiors:|max graphics 2:|max graphics: the shadow box'
npm test -- --only=pursuit,modes '--check=menu: two modes|Pursuit: patrol|Pursuit: a rolling|Pursuit: a unit|Pursuit: the pace|Pursuit: stopping|Pursuit pickups|Free Drive: no pickups|the menu offers FREE DRIVE|the hypercar: Unleashed|Speed Survival starts|Best drift on synthetic|the tiles map|copy matches the tile|a real Pursuit drive'
npm test -- --only=phone '--check=iPhone safe areas'
npm test -- --only=render '--check=road chunks build'
GAME_HTML="$z/base/top-speed-ultra.html" npm test -- --only=render '--check=road chunks build'
GAME_HTML="$z/base/top-speed-ultra.html" npm test -- --only=interchanges '--check=autopilot drives to CA-241 South'
```

| Test | Passed | Failed | Observations |
| --- | ---: | ---: | --- |
| Boot and interchanges on the intermediate `returns` build | 37 | 0 | Full groups |
| Boot on the identical final rebuild | 27 | 0 | All 20 carriageways and 781,426 sampled lane points |
| Interchanges on combined | 12 | 0 | CA-55 North, CA-91 East, CA-241 South in order |
| Filtered boot and interchanges on combined | 16 | 1 | CA-241 South from I-405 North hit 700 s with one hand-off remaining |
| CA-241 South in isolation on base | 1 | 1 | Identical remaining hand-off at 700 s |
| Phone controls, menu and memory | 6 | 0 | 393 × 852 DPR 3 freeway run. 114 MB → 320 MB → 119.1 MB → 320.3 MB → 117.7 MB |
| Phone safe areas | 2 | 0 | Both orientations, all nine screens |
| Render and performance selection | 17 | 1 | Concurrent chunk timing exceeded the 6 ms median and 19.5 ms p95 thresholds |
| Chunks alone on base | 2 | 0 | 1,307 chunks, 2.8 ms median, 9.6 ms p95 |
| Chunks alone on combined | 2 | 0 | 1,307 chunks, 2.8 ms median, 8.2 ms p95 |
| Pursuit and modes selection | 20 | 0 | Includes rolling block, pace, pickups, two tunes, crash, Fastest Minute and end card |

The initial timing was 7.0 ms median and 26.5 ms p95 during concurrent rendering. The two reruns used the original test and limits. The [High benchmark](README.md#high-frame-time) ran alone with two warm-ups followed by eight alternating pairs at each viewpoint.

## Driving, Club and venue checks

```sh
node tests/dynamics.mjs
node tests/anaheim-budget.mjs "$z/base/top-speed-ultra.html"
node tests/anaheim-budget.mjs "$GAME_HTML"
node tests/anaheim-entries.mjs "$GAME_HTML"
node tests/anaheim.mjs "$GAME_HTML" combined
node tests/transitions.mjs "$GAME_HTML"
node tests/social.mjs "$GAME_HTML" after --retry
node tests/social.mjs "$GAME_HTML" --lot
node tests/share-files.mjs
for suite in anaheim-graph street-chase projection-geometry probe-motion onfoot-booths onfoot-directions sportsbar-sim social-data club-room club-service club-browser
do
  node "tests/$suite.mjs"
done
node tests/app-build.mjs "$z/ios/top-speed-ultra.html" --only=app,store
# Build both standalone pages as described in motion/README.md before these.
node tests/onfoot.mjs --only=walks,names --suffix=-combined
node tests/onfoot.mjs --only=crowd
node tests/sportsbar.mjs --only=seats,walks,data
```

- Dynamics passed 2,984/2,984 before and after. The [braking and 120 Hz measurements](drive/README.md) cover grip, camera motion and the rejected front bias.
- Both [city memory runs](anaheim/README.md#dense-district-gpu-budget--december-13-pacific) passed two switches after using the actual Start button. The initial direct engine start missed the recovery allowance on both builds.
- All 17 exit assertions, three city spawns, the 124 drive, the Lot 57 trigger, the return via 472 and the transition checks passed. See [Anaheim](anaheim/README.md) and [the two city goals](pursuit/README.md).
- Both social drives, all four simulated share checks and all 11 focused scripts exited zero. Club tests used an isolated loopback server. Both standard artifacts excluded its controls, module, fixture and endpoint. The iOS HTML checks passed 16/16. Native sharing, thermal and process-memory checks require hardware.
- Walks and names passed 6/6. The complete isolated crowd rerun passed 17/17. The venue rerun with Shapely passed 29/29 after the first run stopped at the missing Python import. See [the motion evidence](motion/README.md) for the studio, safety checks and the previous interruption.
