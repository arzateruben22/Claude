# Harbor clearance experiment

The [private phone download](../OC-Ultra-Streets.zip) retains the original wall calculation. The experiment lives in the diagnostic tools and in a test-only copy of Frontage. A large improvement in the isolated calculation did not translate into shorter route times.

## Source of the change

Both northbound 200 mph samples in [the repeat of grid55](quiet55.log) had a slowest tick at 1,031.17 m while adding tile −57050. A short CPU profile at this position sampled repeated wall distance calculations. The profiled runs had different slowest positions. The tile is a useful place to study, with no evidence of a single guaranteed cause.

The experiment took the outer bounds of each real lot near a possible building frontage. It skipped a full distance check if no bounds came within 10 or 40 cm of the query. Any possible overlap went through the original point-in-polygon and segment code. The geometry and thresholds were unchanged.

## Correctness

The first fixture assumed both thresholds would encounter an occupied point. The actual 10 cm pass had no occupied points because it happens after the road and clearance tests. I added explicit probes at the first corner or centre of a lot for each slot. The test compared every original decision and each extra sample. It also rejected an intentionally missing clearance margin.

* Across 181 cells the 145,418 narrow checks and 28,066 wider checks agreed. All 1,412 additional probes agreed. [Query replay](check56.txt).
* Ordered frontage plans and rectangles matched for all six paired runs on those 181 cells. Road references were serialized as their link IDs. [Checksums and CPU times](plan56.txt).
* The low-rise grid check and its corruption case passed. The corridor continuity check rejected its eleven planted faults. The candidate passed TypeScript, Vite and packaging with the existing large chunk warning.
* The retained [diagnostic repeat](harness56.txt) runs with `node tests/city-v2-wall-bounds.mjs --self-test --replay`. It instruments the test bundle only.

## Cost

On this shared CPU the median of twelve alternating query replays after three warm-ups fell from 72.00 to 12.84 ms. This measures the entire list of queries, including bounds preparation, outside a drive. The median for complete wall planning on six fresh paired graphs rose from 661.85 to 805.25 ms. The first experiment also tried a per-sample candidate list. That version spent extra time collecting candidates.

The [original](quiet55.log) and [experimental](quiet56.log) route tests passed continuity and buffer release for all 12 routes each. Both ran without another renderer from this task. They ran separately on a shared host. These are CPU streaming runs after initial placement. Each row below is the maximum elapsed streaming tick at 200 mph. The limit is 50 ms.

| Setting and direction | Retained build | Experiment |
| --- | ---: | ---: |
| Ultra north | 321.46 | 231.70 |
| Ultra south | 41.26 | 719.60 |
| Retro north | 123.03 | 561.53 |
| Retro south | 26.46 | 27.21 |

Across all speeds 12 ticks exceeded 50 ms in the original and 33 in the experiment. Neither meets the speed requirement. Host timing varied too much to attribute the whole difference to one edit. I removed the runtime change and kept the measurements. Next, isolate cold neighbour planning, mesh creation and allocation pauses with a trace of the complete corridor. Rendered frames, sustained memory and real iPhone results still need separate checks.
