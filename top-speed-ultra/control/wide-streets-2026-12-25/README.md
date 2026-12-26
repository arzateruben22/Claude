# Wide streets around the venues

Frozen comparison against `claude/pursuit-one` at `7c1672d6`. These are **gameplay widths**. Original Overture / OpenStreetMap geometry and ODbL credit stay in the game. Counts below are per direction, or per carriageway on a divided street. Each lane is 3.6 m. Only 68 of 1,610 links change lane count. IDs, directions, route nodes and parking bays stay put.

| Street | Before → after | Links widened | Reason |
|---|---|---:|---|
| South Dupont Drive | 1 → 2 | 4 | Room to pass at both the taproom and Studio |
| East Orangewood Avenue | 2 → 3 | 13 | Connect the CA-57 approach and venue junctions |
| South State College Boulevard | 3 → 4 | 11 | Space across the split and along the frontage |
| Rampart Street | 1 → 2 | 2 | Passing space into the bend |
| North Rampart Street | 1 → 2 | 1 | More room approaching the return |
| Artisan Court | 1 → 2 | 3 | Move the north face of one backdrop back 3.6 m |
| South Jacaranda Street | 1 → 2 | 1 | Meet the wider Artisan junction |
| Anaheim Boulevard | 2 → 3 | 9 | Connect both sides of the divided approach |
| South Anaheim Boulevard | 2 → 3 | 4 | Carry the third lane toward the freeway |
| East Katella Avenue | 3 → 4 or 3 | 10 | Keep 695 and 697 at three. A fourth leaves as little as 5 cm between opposing lane bands |
| West Katella Avenue | 3 → 4 | 5 | Open the approach from the west |
| South Claudina Way | 1 → 2 or 1 | 1 | Widen 744. Retain 745 and 963 at the parking island and 746 and 748 at the split. A symmetric extra pair would overlap the lot or opposing lanes |
| East Howell Avenue | 1 → 2 | 2 | Carry the wider cross street to its return |
| Haster Street | 1 → 2 | 2 | Passing room toward Katella |
| South Lewis Street | 2 → 2 | 0 | Retain existing lanes |
| Claudina Court | 1 shared → 1 shared | 0 | Widen only the turning apron, clear of the first parked car |

[Dupont first, from the seat and above](dupont-pilot.jpg) is the separate `118367e5` pilot. The second setback trims 1.8 m from the west face of a State College backdrop. The two-way graph stores equal lanes each way, so no asymmetric three-lane section was introduced. Through edges and both sides of five turnaround bulbs taper over 40 m. The private mouths flare within the parking throat.

## Driving evidence

- `node tests/wide-streets-drive.mjs` passed 277 full lane traces using the game physics at 7 or 14 m/s, 40,747 lane samples, 34 directed width transitions and 60 crossing approaches. Minimum lane-centre clearance was 2.387 m. Waiting walkers cleared the paving by at least 0.451 m and signal mast corners by 0.460 m.
- Separately, 56/56 launches in moderate traffic covered 8,271.7 m without a scrape or contact, both directions at 60 and 120 mph on all 14 streets. Straight samples were 32–180 m. Eleven starts waited up to 12 s for a gap. At least seven cars were moving. Signed returns eased the northbound Claudina and southbound North Rampart samples to 57.7 mph from 60 and 103.7 / 112.1 mph from 120 respectively. Tight corners were tested at lower speeds.
- `node tests/house-walk.mjs` passed 508 walking legs, 126 curb poses plus the original lot, 1,500 lawn and truck placements and cancel/re-park. Worst vertical step was 0.0152 m. The harness uses the relocated post and walking bounds and adds 36 outer-lane poses.
- `anaheim-grid-lanes` now checks the 68 signed overrides and the four changed corridor totals. It reconstructs the previous counts for the original 971-link digest. No budget changes.

## Reproduce

Run `bash` commands from the game root. The bake order is `node tools/anaheim/drive.mjs`, `node tools/anaheim/entrances.mjs --write`, then the footprints, forecourts and furniture scripts in the same folder, then `node tools/anaheim-towers/build.mjs`. The overrides live in `tools/anaheim/boulevards.mjs`. For each frozen single-file build run `node tests/wide-streets-views.mjs FILE tests/out/before` or substitute `after`, then `python3 control/wide-streets-2026-12-25/sheets.py`. The pilot uses the final argument `pilot`, output folders `pilot-before` and `pilot-after`, and `sheets.py --pilot`.

**Verification in progress.** Browser results, additional pairs and resource measurements follow after both runs.
