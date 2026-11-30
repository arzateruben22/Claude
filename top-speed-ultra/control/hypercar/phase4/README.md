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

## In the game (2026-11-30, Fable prompt C): bound, with findings for the model

The cabin is bound to the game by `src/preview/cabin-glb.ts`; the design and every number are in
`PROJECT_OC_HYPERCAR.md`, section 14. Proof frames are in `proof/` (the game's seat view at 393 × 852 @3 and on a
desktop beside `interior.png` and `wheel.png`, the cluster live at two speeds, the wheel turned both ways).
`scripts/export_dev.py` is the dev export (no bake, no LODs); `tests/fixtures/oc-hypercar-p4-cabin.glb` is its
cabin-only output, the suite's fixture.

**The two leftovers that were decisions:**
- *The cluster behind the rim's top.* Neither option works: raised 2 cm the eye sees 45 % of it, with the camera
  nudge 35 %, with both 53 % (37 % as modelled). Lowered 7 cm and brought 1.7 cm toward the driver it reads through
  the wheel's upper opening, 86 % seen, the paddles over its lower corners, as both references show it. The game does
  that at bind time until the model does.
- *The crumpled canopy frame.* It is the TRELLIS body's open ring under the glass hull, and as modelled it leaves a
  windscreen 10 to 13° tall from the eye. From the seat the game leaves that ring's triangles out of the draw and lines
  the body's inside in black; a trim panel is specified in the handoff's Opus queue.

**Found while binding (the model's to correct; the game works round each for now, `CABIN_FITS[1]`):**
1. Both display meshes face the windscreen, with UVs right to left as the driver reads (the demo image above is
   mirrored in `p4_cluster_fix.jpg`). The game now lays the picture on each mesh's own rectangle and needs no UVs.
2. `display_centre` is inside its bezel's box and behind the dash's skin: not seen from any seat. Its mesh is
   0.18 × 0.195 m for a 2:3 screen.
3. `cockpit_mirror` hangs 1 cm above eye height, on the horizon across the road to the right.
4. The cabin is not closed: nothing ahead of the pedals, no A-pillars or header, gaps beside the door cards.
5. The rim's tube is 38 mm round; the driver's hands are curled round 40 × 50 mm. (Where the rim runs is fine: the
   game measures it and seats each hand on it, 15 mm out and 10.9° round from where its own wheels' rims pass.)
8. `steer_column`'s note says the game turns it about its local Z. That is Blender's local Z; in the exported glTF it
   is the node's local +y. Both binders now find the axis by which of the node's axes points at the eye.
6. The eye is 0.43 m from the wheel's hub and 0.25 to 0.30 m ahead of where a driver in that seat would have his eyes
   (the seat's back is at y 0.34 to 0.45 at shoulder height). It works as a game camera; the seats could come forward.
7. The glass exports opaque: the "clear from inside" is a Blender node the glTF exporter drops. The game hides the
   glass from the seat.
