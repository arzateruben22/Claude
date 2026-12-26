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
node tests/rovente-isolation.mjs 1837d9e9
```

## Measurements

Visible model draws and triangles on the same stage. The last two rows measure the two-door preview on this branch. Each uses the actual detachable mirror assemblies. The original car had no two-door preview.

| View | Phone before | Phone after | High before | High after |
| --- | ---: | ---: | ---: | ---: |
| Exterior | 28 / 70,136 | 31 / 72,152 | 28 / 158,372 | 31 / 161,400 |
| All lamp meshes | 32 / 70,192 | 36 / 72,424 | 32 / 158,428 | 36 / 161,672 |
| Garage closed | — | 37 / 72,152 | — | 37 / 161,400 |
| Garage open | — | 56 / 74,820 | — | 56 / 159,452 |

Largest map stayed 1,024 px. The limits remain 60 draws, 300,000 triangles and 2,048 px. The new 64 px falloff map uses the existing lamp program. The glow follows the headlamps. The Retro night check requires an actual draw of the spill mesh in all 20 poses. Opening the doors with the spill on uses 57 draws and 74,848 phone or 159,480 High triangles. Locking the parked car turns the lamps off as before.

## Verification

- TypeScript and the production build passed on the original and the final source. Dynamics passed 4,222/4,222 on each and produced byte-identical reports.
- Model isolation passed all 32 configurations against the original source. Other production cars matched in geometry, materials and rendered pixels. Both Hypercar editions stayed at 29 draws with 73,965 triangles on phone and 147,204 on High. The Rovente's nose vertices forward of z = −1.65 and its seat position matched.
- Door geometry passed 41 poses on both tiers with 16,545 paired and 16,296 driver-only clearance samples per tier. In a tight bay the opening was limited to 43%. The test also checks that no trim remains across the opening.
- The shipped menu pictures passed 1/1 (all eight cards). The Rovente WebP is 52 KB. Compared with the full model the measured difference was 1.2%, color 0.3%, size 0.0% / 0.2%. Generated with `node tools/car-pictures.mjs --only=rossini-scarlatta`.
- Checked all 160 staged views. The initial Retro night renders hid the spill as a glass reflection. The corrected material passed all 20 Retro night draw checks and the four pools are visible below the fins.
- The first unowned Garage check timed out at the 240 s menu wait under load. The unmodified test passed on the final build with the same limit. The 95 × 44 control opened and closed both doors. In the room including the stage, peak tile measurements were 59 draws / 159,514 triangles open and 37 / 162,482 closed. The title slightly overlaps the front bumper in the open pose.
- Menu pages returned 61 passed / 4 failed before and 66 passed / 6 failed after. More missed activities, profile and feedback in both runs. Map was missed only before. Homes, cast and settings were missed only after. All text overlap and fast-tap checks passed. The number of subpage checks varies with the rows that open.
- The repeat menu runs returned 64 passed / 5 failed before and 58 passed / 9 failed after. Both missed homes, profile, goals, cast and store. The revised run also missed activities, settings, feedback and Start. In a separate diagnostic the queried elements existed beneath a zero-opacity entrance animation at the time of each miss. No menu test or timeout was changed.

### Interrupted checks

The shared machine disconnected. The last confirmed results at 14:44 Pacific on December 26 are partial counts, not passes. The base moved from `1837d9e9` to `376f1acd` during testing. That update contained documents only and is included in this branch.

| Check | Original | Revised |
| --- | --- | --- |
| Full regression | 83 passed, 2 timed out (default Retro, Pursuit music) | 25 passed, 0 failed so far |
| OC Hypercar get-out | Reached second venue | Reached second venue |
| Memory, Diamond Boulevard | 2 of 5 trips returned. Heap 46.3 → 47.0 MB, external 107.6 → 107.6 MB | No result |
| Memory, Vega & Vinnie’s | No result | No result |
| No new shader programs | No result | No result |

The full memory and shader checks remain unverified. The venue memory test used the installed Playwright Chromium because `/opt/pw-browsers/chromium` was missing. Reproduce the remaining checks on both game builds with the original limits.

```sh
node tests/getout-doors.mjs dist/top-speed-ultra.html --car=oc-hyper
node tests/venue-memory.mjs dist/top-speed-ultra.html lot57
node tests/venue-memory.mjs dist/top-speed-ultra.html stoppage
node tests/no-new-programs.mjs dist/top-speed-ultra.html
node tests/regression.mjs
```

### Driving door check

Both runs completed parking, getting out, walking and returning at both venues. Each had zero covered ticks, 0.813 s opening and 0.688 s closing. The handoff measured 3 mm at Diamond Boulevard and 2 mm at Vega & Vinnie’s in each direction on both builds. The comparison strips show the original on the left. This run used the revised doors before the last lighting adjustments.

Both commands **failed** on callback times only. The 250 ms limit failed 8 times before and 7 times after. Concurrent SwiftShader jobs make these peaks unsuitable for predicting device speed.

| Venue | Peak ms, park / out / walk / return before | After |
| --- | ---: | ---: |
| [Diamond Boulevard](lot57-proof.jpg) | 353.7 / 21,524.2 / 415.4 / 1,228.8 | 546.2 / 9,308.6 / 172 / 439.2 |
| [Vega & Vinnie’s](stoppage-proof.jpg) | 1,219.9 / 2,383.3 / 534.8 / 275.8 | 515.4 / 1,213.1 / 582.5 / 671 |
