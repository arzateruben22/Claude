# Rossini GT grip at full steering lock

[Retro Low comparison](retro.png) · [High comparison](high.png) · [Measurements for each outfit and size](reach.csv)

The left column shows `cd27304`. The right shows the revised grip. Read down for a straight wheel, left lock and right lock. Retro Low crops 716 × 536 from each 780 × 1,688 frame. High uses the equivalent 537 × 402 crop from 585 × 1,266. Four rounded knuckles now follow the outside of the wheel, and the thumb bends over the inside. A narrower palm exposes more of the upper dial. The 4 is visible at left lock and the 6 at right lock. The forearm still hides part of the dial.

The new hand uses fewer subdivisions across the grip. It keeps the curves along the rim and the same grip anchors, wrist motion, arm lengths, steering angles and materials. The Rovente keeps its own hand geometry to clear its wheel castings. A first trial left little clearance for the thumb near the Hypercar's cap. The final version brings the tip 3 mm closer to the hand, raises the pad and seats the rings above the middle knuckles.

## What the test measures

`tests/cockpit-reach.mjs` projects the skinned triangles of both arms, clothing and accessories through the [saved GT lens](../../followup-2026-12-13/cabin/lens.json). The [CSV](reach.csv) compares the round-tach pose from each revision. The script also reports the pose with wrist adjustment disabled for each build. In the JSON lines, use the `after` field from each build for the round-tach result.

The original suite passed 32/32 poses on the control. The expanded suite adds the smaller hand scale to every outfit, samples inside the grip triangles and checks arm triangle budgets. All 64 cases improved. They cover both stops at ±1.05 rad, two mesh tiers, two scales and all eight stored outfit templates. One template, Chadaline, is retired and included only for stress testing. The old arms failed the new 5,800-pixel limit. The new arms passed 64/64.

| Measure | Original | Revised |
| --- | ---: | ---: |
| Most covered pixels inside the 66 px radius dial (13,669 px) | 6,222 | 5,734 |
| Most covered pixels excluding the retired outfit | 6,148 | 5,625 |
| Mean covered dial pixels, all 64 poses | 6,049.55 | 5,479.58 |
| Jessica, phone mesh, smaller size, either stop | 6,000 | 5,424 |
| Worst coverage over the hub, top speed or turn distance | 0 | 0 |
| Peak arm triangles, phone mesh | 16,140 | 14,796 |
| Peak arm triangles, high mesh | 34,004 | 29,068 |

Both runs kept the grips fixed against the control pose at 89 angles per outfit, scale and mesh tier. The contact check sampled 445,380 points on the right fist across four size and mesh combinations, with the opposite hand mirrored. The smallest clearance relative to the local radius of the nominal rim and trim sections rose from −1.62% to +1.96%. This tests an analytical fit. The actual stitching, facets and every possible camera angle still need inspection. The dial measure excludes the wheel itself.

The Rossini moves the display nearest the raised wrist outward past 0.86 rad, then resets it below 0.73 rad. At the stops, the mirrored test patches correspond to the two readings swapping screen positions across the centreline. The zero readings apply to the stops only. A [second sweep](sweep.csv) tested the dial and hub through 43 positions at 0.05 rad intervals from −1.05 to +1.05, once per pictured outfit at its rendered size and mesh tier. Dial coverage decreased in 62 poses and stayed equal in 24. The hub stayed clear. The moving side labels are excluded from this sweep.

## Frozen captures

Playwright ran headless Chromium with SwiftShader at 390 × 844, device scale 2. The Rossini GT sits at 11,508 m on I-405 North in lane 3, clear day, 28 m/s, 3,400 rpm, heavy traffic, seed 7. The camera positions matched at both stops on both presets and in the High straight view. The Retro Low straight-wheel comparison has a 0.022 mm camera difference and an unpinned trip maximum of 67 and 65 mph. Both locks displayed the requested 175 mph maximum and correct turn in 350 ft. The stationary displays held without redrawing. Clouds can differ.

The isolated production build passed with Vite's chunk-size advisory. The single-file game grew 518 bytes to 13,564,851 bytes. Frame totals below are the main-view counters on the initial straight frame. The arm pair uses two draws in both outfits. See the [capture logs](frames.txt).

| Preset and outfit | Calls, both builds | Frame triangles before | Frame triangles after | Arm triangles before | Arm triangles after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Retro Low, Jessica | 387 | 1,222,341 | 1,221,837 | 13,280 | 12,776 |
| High, Jordy | 727 | 2,876,408 | 2,867,880 | 30,168 | 25,904 |

The [phone selection](phone.txt) passed 4/4 on each build with no page errors. GT arm clearance above the wheel centre stayed at 152.5 mm at both ±2.2 rad stress angles. The Hypercar's forearms stayed 100% visible in the four sampled poses. The visible fraction of the left hand at 0.65 rad fell from 74.5% to 71.9%, above the test's 70% floor. Recheck this pose and the digit visibility at other fields of view on a physical device. The preset counters do not measure real phone frame rate, battery drain or thermal behavior.

## Reproduce

Use the revised [capture script](grip.mjs) for both builds. Run from the game directory with the frozen baseline and revised `dist/` copied to separate directories under `tests/out/finish/`. The Retro Low lock crops on the left used the [earlier lock-only replay](../../return-2026-12-13/cockpit/locks.mjs). The extended replay uses the same setup and adds the straight frame. Run the revised geometry test against each revision's source to repeat the CSV measurements. The expanded test prints all 64 results before reporting the expected failure on the old arms. For the additional dial sweep, sample the same test’s `coverage(revised, a || 1)` at every step with `Math.abs(i) <= 21`, before the lock-only filter. Use the phone mesh at scale 0.9 for Jessica and the high mesh at scale 1 for Jordy. Passing 1 at zero keeps the projection unmirrored while the arm stays centred.

```sh
export PROOF_DIR=tests/out/finish
proof=control/gfx/finish-2026-12-13/cockpit
node tests/cockpit-reach.mjs
node control/gfx/return-2026-12-13/cockpit/locks.mjs "$PROOF_DIR/base/top-speed-ultra.html" before
for tag in before after; do
  folder=$tag
  if [ "$tag" = before ]; then folder=base; fi
  game="$PROOF_DIR/$folder/top-speed-ultra.html"
  node "$proof/grip.mjs" "$game" "$tag-low" low jas-cruz
  node "$proof/grip.mjs" "$game" "$tag-high" high mateo-reyes
  GAME_HTML="$game" npm test -- --only=phone '--check=the forearms from the seat on an iPhone|steering wheel centre: the arms|sleeves from the seat on a phone'
done
```
