# Phase 4: cockpit, first pass (2026-11-30 PT). WIP, repair round pending

`OC_Hypercar_P4.blend` is built from `../phase3/OC_Hypercar_P3.blend` by `scripts/build_p4.py`. Renders are in
`p4_compare.jpg` (reference / before / after, plus close views). The demo gauge images are applied by
`render_cabin.py` at render time only and are never saved into the model.

**Built:**
- 38,459 TRELLIS interior triangles removed; a carbon tub and an Alcantara bulkhead.
- A swept black Alcantara dash with blue stitching, an ice-blue ambient strip and a carbon trim line; three round
  vents with ice-blue rings.
- A carbon binnacle over a **blank cluster slot** (`display_cluster`, 1024×320) and a **blank portrait centre slot**
  (`display_centre`, 512×768). Both have 0..1 UVs and the custom property `display_slot`, so the game draws speed,
  RPM and gear live.
- A centre console with five aluminium toggles, a selector, a start button and ice-blue side strips.
- Black/white bucket seats with blue stitching; aluminium pedals; a mirror.
- Door cards (carbon + Alcantara, ice-blue strip, aluminium pull) on the door hinges, so they open with the doors.
- The sport wheel (owner-ref-2026-11-23/wheel.png):
  - leather rim with blue stitching, carbon top/bottom, a blue 12 o'clock stripe and shift-light dashes;
  - a hex hub with the **chrome three-point blade emblem**, gloss spokes with chrome edges;
  - pads, blue-ringed knobs, aluminium paddles and a hub light ring.
  It sits under `steer_column` (it turns about its local Z).
- `eye` set to (0.30, 0.06, 0.955). Glass is dark from outside and nearly clear from inside (backfacing alpha).

**Judged against the reference: not accepted yet. The repair round is pending:**
1. The seats are out of frame in the reference-camera view (the camera sits behind them); move the camera and check
   the seats.
2. Materials read grey, not black (the cabin light is too strong); tone down the fill and world.
3. The hub is oversized against the wheel; the rim should be a wider oval.
4. The TRELLIS roof underside shows (crumpled); add a black Alcantara headliner.
5. The demo cluster is hidden behind the hub; check the cluster's height against the wheel from the eye.
