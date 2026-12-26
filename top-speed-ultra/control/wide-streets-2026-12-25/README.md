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

## Phone comparisons

Each sheet shows the seat and chase camera before (left) and after (right). Same link, distance and driving lane, 390 × 844 at DPR 1 with moderate traffic. On a divided approach the lane centre moves up to 1.8 m. Traffic and sky can vary. The road renders use the frozen street build at `312f2f1a`, before the last valet and braking adjustments.

| Approach | Retro day | Retro night | Ultra day | Ultra night |
|---|---|---|---|---|
| South Dupont | [View](dupont-low-day.jpg) | [View](dupont-low-night.jpg) | [View](dupont-ultra-day.jpg) | [View](dupont-ultra-night.jpg) |
| East Orangewood | [View](orangewood-low-day.jpg) | [View](orangewood-low-night.jpg) | [View](orangewood-ultra-day.jpg) | [View](orangewood-ultra-night.jpg) |
| South State College | [View](college-low-day.jpg) | [View](college-low-night.jpg) | [View](college-ultra-day.jpg) | [View](college-ultra-night.jpg) |
| South Claudina | [View](claudina-low-day.jpg) | [View](claudina-low-night.jpg) | [View](claudina-ultra-day.jpg) | [View](claudina-ultra-night.jpg) |
| East Katella | [View](katella-low-day.jpg) | [View](katella-low-night.jpg) | [View](katella-ultra-day.jpg) | [View](katella-ultra-night.jpg) |
| Anaheim | [View](anaheim-low-day.jpg) | [View](anaheim-low-night.jpg) | [View](anaheim-ultra-day.jpg) | [View](anaheim-ultra-night.jpg) |

I reviewed all 24 sheets. Claudina’s bend opens up on the left where the old frontage met the wider paving. The low wall and skyline are now visible there. Katella keeps its arch lights and planted centre strip.

| 12 views per row | Mean draws | Mean triangles | Peak GPU estimate (MiB) |
|---|---:|---:|---:|
| Retro day | 171 → 171 | 341,797 → 338,719 | 69.3 → 69.4 |
| Retro night | 176 → 176 | 343,144 → 340,053 | 77.1 → 77.1 |
| Ultra day | 329 → 329 | 982,239 → 984,368 | 167.9 → 168.0 |
| Ultra night | 324 → 324 | 956,438 → 958,774 | 167.9 → 168.0 |

Textures stayed at 47.6 MiB Retro and 124.1 MiB Ultra. Playwright with SwiftShader estimates WebGL allocations. Physical iPhone memory and frame pacing remain unverified.

Both 393 × 852 DPR 3 budget tests passed. In `anaheim-budget` the busiest of 1,179 tile windows stayed at East Gene Autry Way, 4,914,732 → 4,970,586 bytes. Switch and recovery peak was 200.5 → 200.6 MiB. The freeway overlap peak held at 221.0 MiB (231,718,583 → 231,706,019 bytes).

Five visits per venue in `venue-memory` passed, with zero page errors. Average growth after the first trip, MB per trip as reported by the test:

| Venue | Heap | Buffers |
|---|---:|---:|
| Diamond Boulevard | 0.43 → 0.35 | 0.00 → 0.00 |
| Vega & Vinnie’s | 0.54 → 0.74 | 0.03 → −0.03 |

The last bar run is after the shoulder repair. Before repair the bar measured 0.53 / 0.03 MB. The hard-coded Chromium path was unavailable here. A local launcher selected the installed Playwright Chromium with the same flags and assertions.

The separate `anaheim-moving` runs passed all 36 camera cases each in moderate traffic. At 375 / 1440 the observed peaks were 160.91 → 148.29 / 229.00 → 216.40 MiB. The runs loaded different texture counts, so this is not evidence of an intrinsic saving. In 2 of 24 High frames an extra car was visible at Diamond Boulevard (+1 call), the other 22 were flat. High mean triangles were 627,373 → 630,134 at 375 and 628,237 → 631,055 at 1440. The roads changed where traffic was placed (48/72 traffic samples differ). These are separate runs, not the optional identical-traffic comparison.

## Driving evidence

- `node tests/wide-streets-drive.mjs` passed 277 full lane traces using the game physics at 7 or 14 m/s, 40,747 lane samples, 34 directed width transitions and 60 crossing approaches. Minimum lane-centre clearance was 2.387 m. Waiting walkers cleared the paving by at least 0.451 m and signal mast corners by 0.460 m.
- Separately, 56/56 launches in moderate traffic covered 8,271.7 m without a scrape or contact, both directions at 60 and 120 mph on all 14 streets. Straight samples were 32–180 m. Eleven starts waited up to 12 s for a gap. At least seven cars were moving. Signed returns eased the northbound Claudina and southbound North Rampart samples to 57.7 mph from 60 and 103.7 / 112.1 mph from 120 respectively. Tight corners were tested at lower speeds.
- `node tests/house-walk.mjs` passed 508 walking legs, 126 curb poses plus the original lot, 1,500 lawn and truck placements and cancel/re-park. Worst vertical step was 0.0152 m. The harness uses the relocated post and walking bounds and adds 36 outer-lane poses.
- `anaheim-grid-lanes` now checks the 68 signed overrides and the four changed corridor totals. It reconstructs the previous counts for the original 971-link digest. No budget changes.

## Test results · December 26, 2026

**59 of 63 passed on each build.** Same four nonzero exits. No budget or threshold was increased. For each comparison the original script ran on the base before its counterpart on the branch. The scripts were queued while changes were being made. Targeted reruns after fixes are included.

| Requested runs | Base | Widened |
|---|---:|---:|
| All 56 `anaheim-*.mjs` scripts | 52 passed, 4 failed | 52 passed, 4 failed |
| Transitions, traffic deadlock, traffic reach, street chase, foot ground and both venue memory runs | 7 passed | 7 passed |
| TypeScript and production build, counted separately | Both passed | Both passed |

The last driving check (`anaheim-pursuit`) passed both unranked street escapes on each build. `traffic-reach` passed 4/4. `street-chase` completed 24 approaches on dry and reduced grip. The 63 exclude the additional bar ground sweep, CPU grid run and new wide-street tests.

- `npx tsc --noEmit`, `npm run build`, and all 41 CPU scripts passed on both builds. The extra `anaheim-grid-drive --cpu` check completed 28 runs in each, 241,329.5 → 241,328.2 m. `anaheim-tapers` checked 634 → 695 lanes. Claudina Court’s least measured room rose from 1.30 to 2.17 m. All 97 returns passed, 276 player and 194 traffic/patrol runs.
- `traffic-deadlock` passed all 14 cases on both builds. `foot-ground` passed all 150 Diamond Boulevard views per build, with zero ground intrusions and peak olive share 0.002 both times.
- A second `foot-ground --venue=stoppage` sweep caught grass between Claudina’s driving edge and the walk. Base 0/150 affected, peak 1.9%. First revision 13/150, peak 42.3%. After restoring the paved shoulders out to the walk and parking stalls in `c5d2d2ab`, 0/150, peak 1.9%. TypeScript and build passed again.
- Both builds passed the rendered grid drive, forward and rear visibility, approach (35 handoffs), entries (35 exits), returns (48 entrances, 816 consecutive frames), both rear views and six drive-throughs with zero flags.
- `anaheim-neon` failed on **both** builds on South Olive at Lincoln, outside the changed links. Ultra daytime mean road difference 2.007 → 2.121 against <1.5. Neither reported any lit streaks. The original assertion remains in place.
- The first pass added a 73rd bus stop and left the Katella guide and one valet gate at the old curb or lane. Restoring existing routes, moving the guide and gate, and looking ahead around the bend when braking fixed all three failures. The unchanged shuttle, navigation and 24 activity runs passed on retest.
- The historical `anaheim-neon4` snapshot failed because the requested curb moves relocated trees. Updated the exact placement count (8,671 → 8,655), sign exclusion count (9 → 7) and position digest. The full digest and an independent baseline digest for all 8,286 positions beyond 60 m now match. This keeps the original clearance and capacity limits. Actual planted shade trees fell 4,664 → 4,644.
- `node tests/wide-streets-trip.mjs` passed both continuous visits with traffic. Exit 1142 covered 1,380 m driving and 65 m walking. Exit 124 covered 840 m and 38 m. Park, walk inside, get back in and leave recorded zero placement calls, starts, veils or loading frames. The browser sampled the road at boundaries and ran the transitions in real time. Exit 124 passed again after the shoulder repair, with all 78 observed frames clear.
- `transitions` passed on the base and revised builds (79 → 81 monitored frames, zero veils or loading frames). An earlier revised run missed the freeway Autopilot pickup. It passed on rerun without a test change.
- `anaheim-park` failed on **both** builds. All three visits completed with zero held, repeated or covered frames. The bar return exceeded the colour limit of 36 at tick 13 (40.015 → 39.443). The strip and ray check show the camera passing close to the red rear bodywork. Studio return 43.585 → 43.590. Studio exit 28.125 → 28.350. Before the bar shoulder fix, the bar return measured 40.024 and Studio exit 44.445. The test stops before its timing assertions. Recorded maxima also exceed 250 ms on this shared CPU renderer (script 2,377.5 → 4,171.1 ms, display gap 57,847.7 → 153,377.3 ms). No claim of a pop-free transition or device frame rate.
- `anaheim-street` failed the four existing street-detail comparisons on both builds. Night side street and daylight Lincoln, ratio with / without street detail, target ≥1.60. Ultra 1.00 → 1.00 and 1.18 → 1.17. Retro 1.14 → 1.12 and 1.14 → 1.14. All six scenes reported the same draw counts as before.
- `anaheim-spectacle` timed out on **both** builds waiting 1,200 s for 30 Ultra frames at line 113. The remaining lighting assertions in that script did not run.

## Reproduce

Run `bash` commands from the game root. The bake order is `node tools/anaheim/drive.mjs`, `node tools/anaheim/entrances.mjs --write`, then the footprints, forecourts and furniture scripts in the same folder, then `node tools/anaheim-towers/build.mjs`. The overrides live in `tools/anaheim/boulevards.mjs`. For each frozen single-file build run `node tests/wide-streets-views.mjs FILE tests/out/before` or substitute `after`, then `python3 control/wide-streets-2026-12-25/sheets.py`. The pilot uses the final argument `pilot`, output folders `pilot-before` and `pilot-after`, and `sheets.py --pilot`.
