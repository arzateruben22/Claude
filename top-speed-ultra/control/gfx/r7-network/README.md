# Anaheim road connections

| Offline map check | Before | Round 7 |
|---|---:|---:|
| Road centreline | 148.76 km | 156.89 km |
| Street links | 881 | 971 |
| Continuous off-ramps | 15 | 22 |
| On-ramps | 22 | 31 |
| Legal on-ramp approaches driven | 25 | 35 |
| Rear camera samples at 375 and 1440 | 48,100 | 68,900 |
| Served shuttle stops | 71 | 72 |

`node tests/anaheim-network.mjs --plot` checks all 264 original spans of the 67 additional local links against the Overture and OpenStreetMap extract (ODbL 1.0). It also routes all seven added exits to both lots. Four trips use the actual car physics in each direction, from 8 m before the entry handoff into the lot and back from the aisle to 6 m beyond the return handoff. The scripted driver follows centrelines at a target 5 m/s on empty roads. Each leg starts separately. The 175,342 ticks had zero wall contacts and a largest vertical step of 14 mm, rounded. This measures simulated motion. It cannot measure rendered frame times or iPhone thermals.

| Venue | Freeway | Exit | Return | Inbound ticks | Outbound ticks |
|---|---|---:|---:|---:|---:|
| Diamond Boulevard | CA-57 North | 562 | 233 | 25,353 | 23,600 |
| Diamond Boulevard | CA-57 South | 1142 | 923 | 21,186 | 48,057 |
| Vega & Vinnie's | I-5 North | 124 | 899 | 9,201 | 17,309 |
| Vega & Vinnie's | I-5 South | 573 | 534 | 13,550 | 17,086 |

![Travel and vertical step through eight handoffs](steps-375.jpg)

[View the 1440 px plot](steps-1440.jpg)

The plot is regenerated in `tests/out/r7-network.svg`. For the broader network, run `node tests/anaheim-graph.mjs` and `node tests/anaheim-side-streets.mjs`. Across the expanded sample of starts and exits, peak tile geometry grew from 3,287,346 bytes and 60,586 triangles to 3,961,400 bytes and 73,617 triangles. Those figures cover geometry at different sets of locations. Whole-phone memory still needs a device check. Two CA-22 transfers remain outside the available street data.

## Frozen game checks

- `node tests/anaheim-approach.mjs` passed 22 continuous handoffs, both exclusions and 85 routed ticks across exits 1142, 562, 1264, 124 and 573. The first attempt inherited the menu driver's throttle. The revised probe starts with neutral pedals and keeps the original distance, speed and height limits.
- `node tests/anaheim-entries.mjs` passed all 24 cases, including the two known transfers. The largest next-tick height change on continuous entries was 5.4 mm.
- `node tests/anaheim-return.mjs` passed 527 consecutive simulation ticks across 31 entrances. All 2,525 traffic cars counted at the joins carried through.
- `node tests/anaheim-rear-views.mjs` passed the Ultra views on 944 at 375 and 384 at 1440, including cleanup.

These are SwiftShader checks of a frozen HTML build. Simulation ticks measure continuity and are independent of display refresh.
