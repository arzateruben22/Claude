# Round 7 road-end returns

The four JPEGs are overhead traces from the simulation at 375 and 1440 pixels, sampled from the player runs. They are not screenshots, display frame-time measurements or hardware results. Each panel has its own scale. Amber marks the approach. Street IDs are the local map IDs. North is up.

- `node tests/anaheim-turnarounds.mjs` drove all 79 directional street ends, excluding private parking and mapped ramp transfers. The 198 player runs used 14 and 25 m/s and both inner and outer travel lanes where available. Another 158 runs used local traffic and pursuit. Across 181,291 player ticks the lowest speed was 11 m/s, largest step 0.218 m, maximum yaw step 0.036 rad and wall hits zero.
- `node tests/freeway-turnarounds.mjs` drove the 208 fitted pairs at 25 m/s on 7 freeway mains and 19 m/s on 201 ramps. The 416 traffic and police runs also traversed the joins. The 599,433 player ticks measured 15 m/s minimum, 0.209 m maximum step, 0.029 rad maximum yaw step and no wall hits. Five approaches including merges exceed 900 m, the longest 1,498 m. Only the freeway mains are drawn on the freeway sheets.
- `node tools/oc-network/return-links.mjs --propose` checked 208 unique pairs and 363,736 indexed vertices against the other protected lanes. No additional safe nearby pair was found. The temporary game geometry is separate from the licensed map and the route planner.

Append `--plot` to either driving test to regenerate its JPEGs with Inkscape and ImageMagick, quality 80. All runs isolate the tested vehicle. They do not establish clearance from every decorative object or safety in a simultaneous multi-car merge.

## Remaining ends

I-405 North and 90 ramp terminals still use the existing end handling. The proposed 405 merge encountered another rail. Of the remaining ramps, 56 start from another ramp, 31 parallel return lanes conflict with existing roads and three have grade separation. These need separate merge designs. The tests do not count them as successful returns.
