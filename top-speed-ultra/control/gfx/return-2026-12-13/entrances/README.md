# Anaheim on-ramp selection · 2026-12-13 Pacific

The frozen e64bc86 game had 15 continuous freeway exits to Anaheim and two transfers. There was no city-to-freeway entrance table. Among ramps with no incoming freeway path and a freeway destination, 31 started at vertices in the 881-link driving map. The new 540-byte table contains the 22 backed by a directed motorway link and matching street in one detailed slice. Ten are street endpoints and 12 are interior vertices.

| Freeway | Ramp IDs |
| --- | --- |
| I-5 North | 102, 129, 355, 472, 895, 899, 944, 1055, 1101 |
| I-5 South | 321, 534, 1000, 1083, 1135 |
| CA-57 North | 233, 588, 634, 931, 1158 |
| CA-57 South | 701, 923 |
| CA-22 West | 1145 |

Paths 136, 597, 824, 866, 1006, 1012, 1090, 1122 and 1229 had matches only in the city-wide data, which omits the motorway link subclass. They stay out. The existing CA-22 transfers at 339 and 1016 are separate from the Chapman Avenue on-ramp at 1145.

## Reproduce from the game directory

```sh
node tools/anaheim/entrances.mjs --write
node tools/anaheim/entrances.mjs | diff -u control/gfx/return-2026-12-13/entrances/connectors.ndjson -
node tests/anaheim-entrances-data.mjs
node tests/anaheim-graph.mjs
```

The generator works offline. The default command checks the saved table and prints the source record for each path. The table stores integer x east and z south in decimetres followed by the station in metres. Each evidence row gives local indices into the named Overture slice (connector, street segment and link segment), the original drive.json road index and the chain of actual Path.next IDs to a mainline. Overture Maps Foundation release 2026-09-23.1, derived from OpenStreetMap contributors and other sources as listed in each slice, ODbL 1.0. No map imports or artificial joins.

For example, slice connector 1343 joins incoming South State College Boulevard segment 743 (drive road 843) to one-way link 760. The ramp begins at x −5548.1 m, z −8037.0 m. Its free-flow chain is 472 → 850 → 643 → 0, I-5 North. These are game routing checks. The extracts do not verify all real-world turn restrictions or roadside signage.

## Checks

All three menu starts reached the incoming streets of all 22 ramps in directed graph traversal. The test checked 36 hops counting shared sections for each approach. The largest difference between a ramp start and the projected street centre was 0.5000 m horizontally. The largest approach turn was 73.8°. The largest height difference **before** aligning the city and freeway was 7.7459 m at Harbor Boulevard. These figures describe source geometry. Frame continuity, height alignment at the switch, scenery and traffic require the runtime tests.

At the data-only commit 08b547c, `npm run build` passed. The result in `tests/out/crew/anaheim/top-speed-ultra/tests/out/return/after/artifact.html` matched the frozen `tests/out/return/base/artifact.html` byte for byte (SHA-256 `8cbce8a78d4eaa862194a78f55b9ccf5df3157ec8f68d9b0d786e21ca7559797`). The table was still unreferenced at that stage. The generator and comparison both passed. The entrance data test passed with the figures above. The existing graph test passed both times with identical output, including 15 continuous entries, two transfers, peak 6,554,328 geometry bytes and 59,048 triangles.
