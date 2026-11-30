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

**Repair round (2026-11-30, ~8 PM PT): accepted, with leftovers.** Renders are `p4_compare.jpg` (before/after,
with the same corrected lighting for both) and `p4_cluster_fix.jpg` (the wheel reference / driver's eye / wheel
close).
1. The seats moved forward to y 0.12 with a 17° recline; the backs had gone through the bulkhead (moved to 0.66).
   The white bolsters now show in the reference-camera view. `eye` moved to (0.30, −0.02, 0.955).
2. The cabin light is toned down (world 0.9, fill 5 W), so the Alcantara, carbon and gloss read black.
3. The wheel is a wider oval (0.38 × 0.28 m) with a smaller hex hub and spokes; the chrome blade emblem, blue
   12 o'clock stripe and shift dashes kept.
4. A black Alcantara headliner follows the roof underside behind the windscreen header, with an ice-blue edge strip.
5. The cluster slot moved in front of the dash edge, under a shorter hood. It is lit and visible through the top of
   the wheel. The demo image is applied at render time only.

**Leftovers:**
- From the exact driver's eye, the rim's carbon top covers most of the cluster; only the shift dashes show. Options:
  raise the cluster about 2 cm, or let the game's seat camera use its existing eye nudge. Decide at integration.
- Through the windscreen, the inner side of the TRELLIS canopy frame shows crumpled. That needs manual modeling, or
  a black trim panel over the A-pillars and header.
- The ambient strips on the door cards read thick and bright; thin them or lower their emission.
- Manual modeling flagged: seat and wheel detail (hand-sculpted bolsters, rim grip shaping) for close-ups.
