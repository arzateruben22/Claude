# Rovente | rear design and butterfly doors

[Original and rough pass](pilot.jpg) · [Owner reference beside the game](comparison.jpg)

The first sheet shows the original car above the rough model. The second compares the car in the supplied reference with the actual procedural model on a neutral stage, by day and at night. The comparison crop stays outside the game. The camera is approximate. The studio captures use the same alpha-only clear as the garage to export the rendered RGB without turning the paint’s bloom mask into transparency. The game retains the existing wheelbase, nose, mirrors and factory crimson. The reflections are softer, and the shape of the rear wheels and the canopy differs from the illustrative reference.

The new rear rolls the deck and hips around six recessed directional lamps. Braking brightens them, amber follows the arrowheads and reverse turns the stems white. Two high hexagonal outlets sit over honeycomb. Four pools of light fall between the three carbon fins at night. There is no wing or cross-car light bar.

[Garage preview at 390 × 844](garage.jpg)

Use **Garage → Rovente → Open doors** on the live card, even before ownership. **Close doors** brings both mirrors and vent panels back into place. Getting out while playing still uses only the driver’s side. The door timeline, handling, price and collision model are unchanged.

## Phone comparisons

Each sheet contains ten 390 × 844 renders. The top row is the original. The bottom row is the revised car at the same camera positions. From left to right the views show the reference angle, high rear corner, profile, doors and brakes. The old car could only show the driver’s door. The studio uses game meshes, paints and Retro styling on a fixed lighting stage so the changes are easy to see. The moving car uses Free Drive.

| Look | Time | Red | White | Black | Blue |
| --- | --- | --- | --- | --- | --- |
| Retro Low | Day | [Red](low-day-red.jpg) | [White](low-day-white.jpg) | [Black](low-day-black.jpg) | [Blue](low-day-blue.jpg) |
| Retro Low | Night | [Red](low-night-red.jpg) | [White](low-night-white.jpg) | [Black](low-night-black.jpg) | [Blue](low-night-blue.jpg) |
| Ultra | Day | [Red](high-day-red.jpg) | [White](high-day-white.jpg) | [Black](high-day-black.jpg) | [Blue](high-day-blue.jpg) |
| Ultra | Night | [Red](high-night-red.jpg) | [White](high-night-white.jpg) | [Black](high-night-black.jpg) | [Blue](high-night-blue.jpg) |

Chase camera, I-405 North at 71 mph. Top row before, bottom row after. Each row runs red, white, blue and black. Each car drove 60 physics ticks before holding the same wheel position for the four paint captures.

- Retro Low [day](low-day-drive.jpg) and [night](low-night-drive.jpg).
- Ultra [day](high-day-drive.jpg) and [night](high-night-drive.jpg). Reshot the baseline with the same frame timing to match pavement brightness. The Ultra comparison predates the Retro-only visibility correction. The source and destination blend factors in Ultra are unchanged.

## Reproduce

Run from the game directory. The before source and production HTML are frozen at `1837d9e9`. The phone comparisons use Playwright and SwiftShader at 390 × 844. They are software renders. No physical phone was tested.

```sh
node control/rovente-back-2026-12-26/studio.mjs path/to/original/top-speed-ultra base full
node control/rovente-back-2026-12-26/studio.mjs . new full
node control/rovente-back-2026-12-26/studio.mjs . new hero
node control/rovente-back-2026-12-26/drive.mjs base path/to/original/top-speed-ultra.html
node control/rovente-back-2026-12-26/drive.mjs new dist/top-speed-ultra.html
node tests/rovente-doors.mjs dist/top-speed-ultra.html
node tests/rovente-isolation.mjs 376f1acd
```

## Measurements

Visible model draws and triangles on the same stage. The last two rows measure the two-door preview on this branch. Each uses the actual detachable mirror assemblies. The original car had no two-door preview.

| View | Phone before | Phone after | High before | High after |
| --- | ---: | ---: | ---: | ---: |
| Exterior | 28 / 70,136 | 31 / 72,152 | 28 / 158,372 | 31 / 161,400 |
| All lamp meshes | 32 / 70,192 | 36 / 72,424 | 32 / 158,428 | 36 / 161,672 |
| Garage closed | — | 37 / 72,152 | — | 37 / 161,400 |
| Garage open | — | 56 / 74,820 | — | 56 / 159,452 |

Largest map stayed 1,024 px. The limits remain 60 draws, 300,000 triangles and 2,048 px. The first night draw of the 64 px falloff map used the brake glow program, changed the pixels and linked zero new shaders. Program counts stayed at 23 on phone and 41 on High. The glow follows the headlamps. The Retro night check requires an actual draw of the spill mesh in all 20 poses. Opening the doors with the spill on uses 57 draws and 74,848 phone or 159,480 High triangles. Locking the parked car turns the lamps off as before.

## Verification

- TypeScript and the production build passed on the original and the final source. Dynamics passed 4,222/4,222 on each and produced byte-identical reports.
- Model isolation passed all 32 configurations against the original source. Other production cars matched in geometry, materials and rendered pixels. Both Hypercar editions stayed at 29 draws with 73,965 triangles on phone and 147,204 on High. The Rovente's nose vertices forward of z = −1.65 and its seat position matched.
- Door geometry passed 41 poses on both tiers with 16,545 paired and 16,296 driver-only clearance samples per tier. In a tight bay the opening was limited to 43%. The test also checks that no trim remains across the opening.
- The shipped menu pictures passed 1/1 (all eight cards). The Rovente WebP is 52 KB. Compared with the full model the measured difference was 1.2%, color 0.3%, size 0.0% / 0.2%. Generated with `node tools/car-pictures.mjs --only=rossini-scarlatta`.
- Checked all 160 staged views. The initial Retro night renders hid the spill as a glass reflection. The corrected material passed all 20 Retro night draw checks and the four pools are visible below the fins.
- The first unowned Garage check timed out at the 240 s menu wait under load. The unmodified test passed on the final build with the same limit. The 95 × 44 control opened and closed both doors. In the room including the stage, peak tile measurements were 59 draws / 159,514 triangles open and 37 / 162,482 closed. The title slightly overlaps the front bumper in the open pose.
- **Menu pages passed on both builds when run separately.** All 75 individual checks and the final suite assertion matched line for line. The baseline took 85 s and the initial revision 84 s. The revised paint build passed again in 81 s. The original test, game builds and timeouts were unchanged.
- With concurrent browsers, the earlier runs had 61 passes / 4 failures and 64 / 5 on the baseline, versus 66 / 6 and 58 / 9 here. The missed rows varied. A diagnostic found the controls in the DOM under a panel still at zero opacity. Garage taps and text checks passed throughout.

### Integration checks

The comparison uses frozen builds and one SwiftShader browser job at a time after a disconnect. The only upstream changes from `1837d9e9` to `376f1acd` were documents. The branch includes them. The venue memory script used Playwright’s installed Chromium because the hardcoded `/opt/pw-browsers/chromium` was absent.

| Check | Original | Revised |
| --- | --- | --- |
| Rovente regression | 10/14 | 10/14, same four failures |
| Boot / render / performance | 27/27, 34/34, 23/23 | 27/27, 34/34, 23/23 |
| Phone / Ultra switch peak at 393 × 852 DPR 3 | 51/52, 219.4 MB | 51/52, 219.4 MB |
| Venues / trips / map | 21/21, 6/6, 2/2 | 21/21, 6/6, 2/2 |
| Store / founders / live | 19/19, 5/5, 11/11 | 19/19, 5/5, 11/11 |
| Economy Garage / Hypercar | 5/5, 3/3 | 5/5, 3/3 |
| Rewards | 8/8 | 7/8 initially, 8/8 after paint fix |
| Venue phone / peak at 393 × 852 DPR 3 | 3/3, 287.6 MiB | 3/3, 287.5 MiB |
| Abilities / chat / Cops & Robbers | 24/25, 3/4, 16/17 | 24/25, 3/4, 16/17 |
| Economy venue / launch / on-foot social | 3/4, 11/12, 0/2 | 3/4, 11/12, 0/2 |
| Pursuit | 20/21 | 21/21 |
| Remaining checks (including Ultra Garage, Wardrobe, cloud and showcase) | 196/196 | 196/196 |
| **45 regression groups** | **501/514** | **502/514** |
| Diamond Boulevard, heap / buffers MB per trip | PASS 0.36 / 0.00 | PASS 0.35 / 0.00 |
| Vega & Vinnie’s, heap / buffers MB per trip | PASS 0.43 / −0.03 | PASS 0.52 / 0.00 |
| No new shader programs, Retro | 13/13 | 13/13 |
| High and Ultra shader runs | Unconfirmed | Unconfirmed |

Each group ran with `node tests/regression.mjs --only=<group>`. Totals use the latest completed run of each group. After the paint change, we repeated Rewards and the Rovente group, then ran the phone venue matrix, Wardrobe, Garage, cloud and showcase on the fixed build. The other groups use the earlier revision. The 12 failed checks on the branch also failed on the original.

Shared misses outside the car and phone checks were pickup effects, chat, the Cops & Robbers key sequence, the bar passport, the run card and both social checks. The social unit runner reported 21 passes but the wrapper counted zero. The page test also failed. Only the original missed the Pursuit music cue.

The new rear lacquer batch initially missed the body paint classification. It now accepts wraps and uses its own material for the factory colour. The original finish test passed all six cars and 46 wraps after the fix. The expanded test passed rear chrome, unchanged geometry and restoration. The isolation fixture now saves the original paint before sampling swatches and checks the blue and restored finishes on both tiers. All 32 comparisons, TypeScript, build and Garage door checks passed again.

Both phone runs missed the Neon HUD speed arc. The first original Store run was 18/19 because `dynamics.mjs` used the same `tests/out/base` folder to unpack an older control. Restored those three scratch source files, verified the inputs against Git and reran Store. The frozen game HTML was unchanged. All 13 Retro scenarios linked zero new programs while driving on both builds. The machine disconnected during the High and Ultra portion of the sweep. Only completed comparisons with readable results count here.

Each memory run completed five trips with zero page errors. Growth after the first trip stayed below the 3 MB limit. These are browser heap and buffer readings.

Both builds failed hand clearance against the rim (21 vertices, 23.82 mm deepest) and cabin (one vertex, 14.2 mm). The trim assertion matches the door sill mesh named `plate`. The stock car has no rear registration plate. In Pursuit the Rovente and Corsa reached 285.621 and 312.464 mph before, 285.397 and 311.647 mph initially, and 312.587 and 311.722 mph on the paint retest. Both took 2.5167 s to reach 60 mph. No changes to hands, tunes or test expectations.

### Driving door check

Both cars completed park, get out, walk and drive back at each venue. Only the 250 ms callback limit failed. The Rovente opened in 0.813 s and closed in 0.688 s, with zero covered ticks and the same camera handoff in both directions (3 mm at Diamond Boulevard, 2 mm at Vega & Vinnie’s). The linked strips predate the final lamp adjustment. The Rovente figures below use the corrected paint build. The initial revision measured 2653.3 and 202.8 ms on Get out. The Hypercar runs precede the paint repair.

| Car and venue | Peak ms, park / out / walk / return before | After |
| --- | ---: | ---: |
| Rovente [Diamond Boulevard](lot57-proof.jpg) | 19.1 / **1754.4** / 24 / 56.7 | 18.9 / **2603.2** / 27.4 / 52 |
| Rovente [Vega & Vinnie’s](stoppage-proof.jpg) | 95.4 / 193.8 / 68.3 / 70.9 | 99.9 / 185.3 / 49.9 / 38.8 |
| OC Hypercar, Diamond Boulevard | 19.7 / **1860.3** / 21.8 / 53 | 47.7 / **2049.7** / 28 / 47 |
| OC Hypercar, Vega & Vinnie’s | 103.8 / 196.4 / 48.3 / 47.6 | 107.4 / **304** / 73 / 44.1 |

The Diamond Boulevard spike occurred on the first driving tick of Get out in all four runs. The extra Hypercar miss came at Vega & Vinnie’s first walking tick. Repeating the full two-venue Hypercar run cleared Vega & Vinnie’s (190.4 → 224.6 ms). Diamond Boulevard still failed (1991.8 → 2835.9 ms). All 12 car and door clearance records matched. Concurrent jobs previously exceeded the callback limit in eight Rovente phases before and seven after.

```sh
node tests/menu-pages.mjs dist/top-speed-ultra.html
node tests/getout-doors.mjs dist/top-speed-ultra.html --car=rossini-scarlatta
node tests/getout-doors.mjs dist/top-speed-ultra.html --car=oc-hyper
node tests/venue-memory.mjs dist/top-speed-ultra.html lot57
node tests/venue-memory.mjs dist/top-speed-ultra.html stoppage
node tests/no-new-programs.mjs dist/top-speed-ultra.html --look=retro --times
node tests/no-new-programs.mjs dist/top-speed-ultra.html --look=high,ultra --times
node tests/regression.mjs
```
