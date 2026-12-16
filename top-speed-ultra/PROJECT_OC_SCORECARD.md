# Project OC scorecard (the 100-point target)

Owner, 2026-12-15: "keep getting as close to 100/100 for the objective of seamless world continuity, visual realism,
venue performance, etc." Every round reads this file, works on the lowest-scoring lines, and re-scores only what it
has proof for. Claude reviews each round and keeps or corrects the scores. A score without proof stays where it was.

Scores are judgement against the "full marks" line, backed by the proof named. Claude scored round 4 at 63/100.
Round 7 starts from 71/100. The proposed point for 3b in #47 is subject to Claude’s review. The hardware cap remains.

## 1. Seamless world continuity (25)

| Line | Pts | Now | Full marks | Gap today |
| --- | ---: | ---: | --- | --- |
| 1a Freeway ↔ city ↔ venue with no fade, load, teleport, pop or blank frame | 8 | 6 | Every handoff in `tests/transitions.mjs` and `tests/anaheim-park.mjs` is continuous on Low/High/Ultra, 375 and 1440, with traffic on | [Round 6](control/gfx/r6-walk/) replaced 100 held exit ticks with a live step. Across both lots and widths 264 Low ticks had no hold, repeat or cover. Pavement changes, slow ticks, other qualities and automatic freeway fades still need work. |
| 1b What you see from the car is what you walk into | 7 | 6 | The building, lot, signs, parked cars and people at both venues are the same objects in the same places in both views | [Round 6](control/gfx/r6-world/) aligns the player’s car, 21 parked cars, 10 lamps and walking visitors. Both live parking errors fell to zero. Rendering detail, light, background and automatic arrivals still differ. |
| 1c Time, weather, traffic and people carry across every mode | 5 | 4 | Clock, sky, weather, crowd level and parked cars match when you park, walk in, walk out and drive off | [Round 6](control/gfx/r6-world/) kept 12:30, rain, wetness, both visitor IDs per site and all parked positions across both local visits. The full traffic simulation, crowd and changing weather cycle do not follow you through every mode. |
| 1d No void or flat edge anywhere you can look | 5 | 3 | Every edge of every walkable and drivable area has frontage, terrain or sky behind it at Ultra | Venue lot edges and some street ends unchecked |

## 2. Visual realism (25)

| Line | Pts | Now | Full marks | Gap today |
| --- | ---: | ---: | --- | --- |
| 2a Light and materials, day, dusk and night | 8 | 5 | Night streets read as lit (lamp pools, lit windows, headlight spill); materials hold up at 2 m and 60 m | [r5](control/gfx/r5-light/) lifts the High night road sample from 122 to 149 at 375, unchanged by day. Pursuit still has dark stretches. Material detail at 2 m and 60 m needs a separate pass. |
| 2b City detail from the driver's seat (20-80 m) | 6 | 3 | A player notices the difference without being told: silhouettes, bays, signs, trees at 60 m | r4 shopfronts are a small visible change |
| 2c People and crowds | 6 | 3 | Faces and bodies hold up at 2-3 m; a crowd reads as a crowd at 20 m at night | People further than the nearest table are small and dim; only ~10-17 drawn as bodies |
| 2d Cars and cockpits | 5 | 4 | Every cockpit readable in hard turns; car exteriors hold up in the hero camera | Hypercar fixed in r4 (worst 27%); other cars' side panels still up to 100% hidden at full lock |

## 3. Venue performance and immersion (20)

| Line | Pts | Now | Full marks | Gap today |
| --- | ---: | ---: | --- | --- |
| 3a Frame cost on foot within budget | 8 | 7 | Low/HD/Ultra at both venues inside the phone budget (draws, triangles, memory) with the crowd at Packed, 375 and 1440 | [Round 6](control/gfx/r6-bar/) trims the bar’s 375 Packed peak from 291.8 to 282.8 MiB and HD day calls from 180 to 168. Wide Ultra and the busiest patio views still exceed budget. Combined 375 walking peaks are below 300 MiB with #38 and #39. |
| 3b Life and sound | 6 | 5 | Crowd that talks, moves, orders and sits; layered ambience (inside, music bleed, street) that changes by time | [Round 7](control/gfx/r7-people/) added walk-ups, replies, visit memory, reactions and local speech. 107/107 approaches completed in simulated visits. Matched Low peaks held at both widths. Voice availability, the mix by ear and repetition in long visits still need a device check. |
| 3c Lots, approaches and surroundings | 6 | 4 | Lots with real surfaces, lamps lighting the ground, varied parked cars, people walking to cars | r4 added parking court and lot detail; people to and from cars unverified |

## 4. Driving and play (15)

| Line | Pts | Now | Full marks | Gap today |
| --- | ---: | ---: | --- | --- |
| 4a Handling and traffic fairness | 6 | 4 | Traffic never traps or punishes the player unfairly; handling consistent on every road type | r4: all 18 activity routes finish in traffic |
| 4b Modes and activities | 5 | 4 | Pursuit, activities and Free Drive all complete, fair and readable at 375 | |
| 4c HUD and readability | 4 | 3 | Every card and HUD element inside the safe area at 375, 812 landscape and 1440 | r4 end card fixed (54 safe-area cases) |

## 5. Phone performance and stability (15)

| Line | Pts | Now | Full marks | Gap today |
| --- | ---: | ---: | --- | --- |
| 5a Memory and draw budget, moving camera, traffic on | 6 | 5 | Phone peak under 300 MB (ceiling 350), High draws not rising round to round | [Round 6](control/gfx/r6-wide/) saves 27 draws and 143,955 triangles in each measured wide Ultra frame. High held steady. The driving phone check stayed under 300 MB. With #38 and #39, both measured transitions also fit at 375, DPR 1, with little room to spare. Hardware cap applies. |
| 5b Load and transition time | 5 | 3 | Any venue or city entry under 2 s on a mid phone (software-render estimate scaled) | Not measured |
| 5c Stability | 4 | 3 | WebGL context loss, quality switches and long sessions recover with no leak | [Round 6](control/gfx/r6-iphone/) completed a ten-minute browser drive with zero context losses and a copyable report. Real device runs, repeated transitions and recovery under memory pressure remain open. |

**Total: 72 / 100** (continuity 19/25, realism 15/25, venues 16/20, driving 11/15, phone 11/15)

## Rules for scoring

- Raise a line only with proof in the same pull request: paired before/after captures at the same spot, the test
  that measures it, and the numbers. Software rendering (SwiftShader) is an estimate; say so.
- A change that costs another line points (frame cost, memory, a broken test) is scored net.
- No real iPhone has been tested; 5a/5b cap at 5 and 4 until one is.
