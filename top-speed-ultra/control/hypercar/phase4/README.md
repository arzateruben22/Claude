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

## Revision 2 (2026-11-30, the owner: "keep rendering to make it more similar")

`OC_Hypercar_P4r2.blend` is built from `OC_Hypercar_P4.blend` by `scripts/build_p4r2.py` (the source is not written; the
blend itself is not kept in the repo since revision 3: run the script, 30 s). Its
root carries `cabin_rev = 2`, and the game's binder corrects nothing on it (`CABIN_FITS[2]` in
`src/preview/cabin-glb.ts`). Frames beside the references: `proof/rev2_desktop.jpg`, `proof/rev2_phone.jpg`,
`proof/rev2_wheel.jpg`.

**Changed:**
- The cluster is in the wheel's upper opening (7 cm down, 1.7 cm toward the driver), facing the driver, in a slim
  gloss housing. The hood slab is gone.
- The centre screen is 2:3 (0.13 × 0.195 m), leaning on the console's front, proud of the dash, with a bezel and a
  carbon spine behind it. The toggles and the start button moved clear of its foot.
- No mirror: under this roof it hung on the horizon.
- A firewall behind the pedals and a lid up to the dash's lower edge.
- A header rail inside the glass, and an A-pillar each side at the cabin's corners (one object, `cockpit_pillars`,
  marked `seat_only`: the game draws it from the seat alone). The glass hull is a narrow teardrop whose edge at the
  cowl is 0.31 m out, straight ahead of the driver; a pillar along it would have crossed the road.
- White leather: the door cards' pads, and a wing each end of the dash's face with a stitch line.
- The wheel: the rim's section is the hands' (measured in the game: 21.3 × 25.0 mm half thickness, the hands are
  curled round 20.0 × 25.0), slimmer paddles, twin lower spokes, finer light lines. Ambient lines everywhere are finer.

**Measured in the game** (the dev export, `tools/cabin-shots.mjs`; and the packed tier 2 on the test link's page): the
binder had nothing to put right on either display; the hands sit 15.2 mm out and 10.7° round; the cluster shows the
car's speed and gear at 101 and 159 mph; the wheel turns 0.585 rad for 0.585; no page errors. Tier 2 of it is 41,577
triangles and 63 draw calls in the game (lines 42,000 and 55 with 15 % slack), tier 1 63,169 triangles.

**Still unlike the reference, and why:**
- The windscreen is lower and narrower. That is the body: its roof is 9 cm over the eye and its cowl 7 cm under it,
  so the driver sees from 6° below level to about 20° above. The reference's tall screen needs another body.
- The outside (the fenders, the door mirror) is the TRELLIS shell with the probe's stand-in textures until the bake.
- The dash is a plain loft with a white wing each end; the reference's is two-tier and sculpted, its white leather
  running in from the doors. The door cards are flat boxes. The hub has no icons on its pads and no knob displays.
- Seats, pedals and the door cards' lower halves only show in a wide shot; unchanged.

## Revision 3 (2026-11-30, after the owner's verdict: the original cockpit and steering wheel look better)

He chose to keep improving the model. Two things closed most of the gap, and neither is modelling:
- **In the game, the wheel is the original one.** The code-built luxury wheel (rim, hub, blade emblem, thumb pads, the
  two live dials, shift lights, paddles) is put on this model's column, and the model's own block wheel is not drawn
  (`src/preview/cabin-glb.ts`, `gameWheel`). The hands hold it as they were made to.
- **In the game, the trim is the original's.** By material name the cabin takes the game's Alcantara, carbon weave,
  leathers and metals in place of the exported flat colours (`TRIM` in the same file).

And one that is: `OC_Hypercar_P4r3.blend`, built from revision 2 by `scripts/build_p4r3.py` (`cabin_rev = 3`).
- **The seat's geometry is the original cockpit's.** The column is 7 cm lower (hub at 0.65 m) and the eye 8 cm back
  (0.30, 0.06, 0.955): the hub is 0.305 m under the eye and 0.535 m from it (revision 2: 0.235 and 0.43; the code-built
  car: 0.37 and 0.545). The wheel no longer fills the frame and the road shows over it.
- The cluster sits on the dash's face, in the wheel's upper opening as that eye sees it (5.5 cm lower).
- The driver's swell on the dash's top is gone (it was for the first pass's hood).
- The headliner is a smooth sheet 25 mm under the glass hull (10.6 cm over the eye), with the ice-blue line under the
  header rail. The first pass's followed the TRELLIS leftovers under the roof and zig-zagged across the top of the view.

Frames: `proof/rev3_phone.jpg` (the original cockpit, revision 2, revision 3, the test link) and `proof/rev3_desktop.jpg`
(the reference, revision 2, revision 3). Packed tiers 1 and 2: `../phase5/probe-r3/` (the test link's asset).

**Still unlike the original and the reference:** the outside (the TRELLIS fender leftovers and door mirror, the probe's
stand-in textures: the bake); the dash's and the door cards' shapes; the view over the dash (5° down, set by the body's
cowl; the original's low dash shows the bonnet). The model's own wheel is still in the file, unseen.
