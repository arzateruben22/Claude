# From Orangewood to the same hall

The drive used to run through the walkable hall. Both modes now share the hall, doors, signs, parking rows and crossing coordinates. The private aisle still starts at Dupont and follows the row. No new street data. The doors and sign structures are separate meshes. Cars and walkers still have separate lifetimes.

`node tests/anaheim-alignment.mjs` found 21.5 m of horizontal error on 075dfd95 and zero here. All eight door spans match the colliders, with sign centres within 2 cm. `anaheim-lot-arrival.mjs` measured 1.17 → 2.51 m of lane clearance and 136,262 → 125,202 geometry bytes. Its pylon, bay and visitor path checks follow the new layout. The 40.53 m visitor walk must reach the car by 32 s and return by 66.5 s with each step under 13 cm at 10 Hz. The valet test now yields at the actual aisle exit. All 24 drives and 60 navigation routes still pass.

## Moving views

Run the round's `tests/anaheim-moving.mjs` on the two frozen game builds with `--approach` for Dupont and Orangewood. Use `--hood` for the four High JPEG pairs from Orangewood without the cockpit mirror. Playwright Chromium, SwiftShader estimates at DPR 1 with moderate traffic, two moving frames per view. Each cell gives the mean including reflections or the peak allocation in MiB. A single value means the numbers agree to the precision shown.

| View | 375 calls | Triangles | Peak | 1440 calls | Triangles | Peak |
|---|---:|---:|---:|---:|---:|---:|
| Low day | 104.2 | 315,155 → 315,133 | 63.30 | 122.5 | 322,846 → 322,892 | 83.06 |
| Low night | 108.0 | 317,247 → 317,225 | 63.30 | 125.5 | 323,224 → 323,270 | 83.06 |
| High day | 135.2 → 133.8 | 433,224 → 430,760 | 166.37 → 166.29 | 160.5 → 160.2 | 452,683 → 452,343 | 232.44 |
| High night | 144.2 → 143.8 | 440,220 → 439,373 | 166.41 → 166.40 | 155.0 → 153.5 | 443,404 → 440,555 | 231.71 → 231.53 |
| Ultra day | 233.0 → 232.0 | 810,120 → 808,388 | 176.90 → 176.89 | 274.0 → 273.8 | 839,518 → 839,224 | 272.55 |
| Ultra night | 242.2 | 817,274 → 817,159 | 176.93 → 176.92 | 268.2 → 266.8 | 830,216 → 827,414 | 271.83 → 271.72 |
| Hood High day | 120.0 → 118.5 | 406,109 → 403,714 | 166.38 → 166.29 | 119.0 | 407,808 → 407,854 | 231.69 → 231.68 |
| Hood High night | 128.5 → 127.0 | 416,111 → 412,419 | 167.36 → 167.35 | 133.0 → 132.5 | 424,400 → 423,714 | 232.01 → 231.93 |

The first revision cost one High call in a reflection and one in the hood view. Each reflection now tests its own camera. Four bounds per tile keep a building over the line from making an empty corner visible. `node tests/anaheim-probe.mjs` covers both intersections on all six faces and verifies vertex visibility and restoration. No High increase in any of 56 matched frames. Main street views added 12 Low triangles per frame on average. High saved 1,625 and Ultra saved 1,236 including reflections. Peak fell 9,788 bytes at 375 and 1,900 at 1440.
