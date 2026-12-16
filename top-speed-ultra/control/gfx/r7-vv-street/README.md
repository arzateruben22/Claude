# Driving to the Anaheim venues

Go to follows the off-ramp into the district and keeps the selected venue on the street map. On the freeway, Auto-drive slows and hands back at the join. Follow the street arrows and tap Park. The direct shortcut on an unrouted ramp still offers automatic parking.

## Get out / Drive

Frozen HTML builds, headless Chromium with SwiftShader, Retro Low, moderate traffic, daytime, DPR 1. Counts are submitted frames in each direction. Every passing row had zero held or repeated frames, loading cards, black curtains and canvas resizes during the step. These are continuity checks. They do not establish frame times or iPhone thermals.

| Width and parking | Venue | Before | After |
|---|---|---:|---:|
| 375 immediate | Diamond Boulevard | 41 / 23 | 39 / 23 |
| 375 immediate | Vega & Vinnie's | 38 / 23 | 38 / 23 |
| 1440 immediate | Diamond Boulevard | No result | No result |
| 1440 immediate | Vega & Vinnie's | No result | No result |
| 375 staged | Diamond Boulevard | 24 / 23 | 24 / 23 |
| 375 staged | Vega & Vinnie's | 24 / 23 | 24 / 23 |
| 1440 staged | Diamond Boulevard | 24 / 23 | 24 / 23 |
| 1440 staged | Vega & Vinnie's | 24 / 23 | 24 / 23 |

The first build clipped the center markings 10 m before the narrow court. The step looked down at a patch of plain asphalt. The minimum luminance standard deviation dropped to 1.92 out and 1.87 back at 375, then 5.76 and 6.13 at 1440 staged, both below the existing threshold of 8. The revision stops paint at the flared lip. The revision measured 29.05 and 30.71 at 375 immediate, 34.08 and 33.73 at 1440 staged. The assertion is unchanged and the geometry now has a separate check in `tests/anaheim-lot-arrival.mjs`.

## Street to door

The four lead shots show the rolling approach, the parked view, the first view on foot and the end of the walk. At the cantina the camera looks back out from the front doorway. At the taproom it faces the bar. The smaller frames below are the full Get out and Drive sequences, separated in blue. Both builds use the same lane, speed and steering setup. The street and Park shots sample separate stations. Walking to the interior uses the on-foot tap and movement simulation.

| Venue | Width | Moving approach before | Moving approach after |
|---|---:|---:|---:|
| Diamond Boulevard | 375 | [124 / 196,521 / 71 / 11](lot57-375-before.jpg) | [124 / 197,112 / 86 / 11](lot57-375-after.jpg) |
| Vega & Vinnie's | 375 | [92 / 134,962 / 52 / 0](stoppage-375-before.jpg) | [92 / 137,773 / 67 / 0](stoppage-375-after.jpg) |
| Diamond Boulevard | 1440 | [138 / 205,891 / 86 / 11](lot57-1440-before.jpg) | [138 / 206,842 / 86 / 11](lot57-1440-after.jpg) |
| Vega & Vinnie's | 1440 | [141 / 225,765 / 67 / 13](stoppage-1440-before.jpg) | [108 / 152,292 / 67 / 0](stoppage-1440-after.jpg) |

Values are draw calls / triangles / live textures / active traffic cars at one moving approach sample. Moderate traffic was enabled on both runs. The short approach sometimes had zero active vehicles, so these samples cannot establish a performance change. Live texture counts do not measure GPU bytes. Render timing can change the exact pose. To repeat, set `PARK_OUT` to an empty folder and run `node tests/anaheim-park.mjs path/to/frozen.html` with and without `--staged`. Add `--wide` for 1440. The staged run adds Go to and walks from the car to the bar or front door. The same Claudina Way approach is used for the before and after shots. The newly mapped parking aisle is checked separately in `tests/anaheim-navigation.mjs`, `tests/anaheim-network.mjs` and the venues group.
