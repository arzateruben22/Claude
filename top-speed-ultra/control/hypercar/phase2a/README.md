# Phase 2a: body cleanup (2026-11-29, ~2:35 PM PT): work in progress, not accepted

`OC_Hypercar_P2a.blend` is built by `scripts/build_p2a.py` from a copy of `source/OC_Hypercar_Master.blend`. The
master is untouched. Renders are 960×540 EEVEE and Workbench, with the same studio lighting for before and after:
`p2a_compare.jpg` (reference / before / after) and `p2a_clay.jpg`.

## Done (measured)

- **Real scale:** 4.71 m long, body 2.02 m wide (the game's physics width; 2.12 m with mirrors), 1.16 m tall.
  Ground is at z=0 and the front points to −Y.
- **Exact symmetry:** the +X (driver) half is mirrored.
- **Triangles:** 297k down to 97.6k (body) plus 2.4k (glass shell pieces).
- **Cleanup:** UV-seam splits welded and 945 debris verts removed.
- **Materials:** the TRELLIS atlas is replaced by procedural PBR materials: pearl silver (clearcoat, facing tint),
  gloss black, carbon twill (box-projected; baking for glTF is in Phase 5), smoked glass, tyre, forged black rim,
  Alcantara interior, and ice blue emissive (kept for the 2b parts).
- **Repair round (1 of 1):** panel smoothing before decimation, a majority filter on the material classes, and a
  softer paint.

## Judged from the renders

- **Better:** the paint reads as pearl silver rather than matte white, and the bonnet and front panels are smoother.
- **Not better, or worse:**
  - the side and door areas are blotchy where the per-face material classes meet;
  - the rear relief is still noisy;
  - in the clay renders the body is still lumpy compared with the source;
  - the cabin interior shows light grey through the canopy.
- **Found:**
  - The TRELLIS canopy is an open frame with no glass, so a glass canopy has to be modeled.
  - About 60 % of the source triangles are hidden inner layers of a thick, folded shell (a ray test from each face
    in six directions: only 38 % see out).

## Recommendation for the next attempt (needs the owner's go)

Stop salvaging the per-face TRELLIS surface. Build a clean outer shell instead:

1. Delete the wheel volumes, which are rebuilt in 2b.
2. Voxel-remesh the body. This fills the canopy, drops the hidden inner layers and gives clean manifold panels.
3. Smooth it, decimate it, then mirror it.
4. Assign materials by region rules (body, lower aero, canopy) rather than texture sampling.

The 2b modeled parts (intake, lamps, side intake, rear fascia, wing, wheels, glass canopy) then sit on that shell.

## Attempt v2, voxel remesh (2026-11-29, ~3:00 PM PT): rejected

Script and renders are in `attempt_v2_remesh/`. The .blend was not kept because the result is worse.

- **First try:** wheels cut out as four separate placeholder objects with pivots at the hubs (that part works). A
  convex-hull canopy closed the open frame. The voxel remesh at 0.0025 units made one shell and dropped 205 hidden
  cavity shells. Result: **pitted surface** (the double shell's inconsistent inside/outside gives voxel sign errors)
  and **black speckle** (colour sampled from dark inner layers).
- **Repair (1 of 1):** a coarse remesh to close the pits, a fine remesh, then a shrinkwrap back onto the source, plus
  inward-ray colour sampling. Result: **much worse**. The shrinkwrap pulled the surface onto inner layers and carved
  deep cavities.

**Conclusion.** This TRELLIS mesh (a thick, folded double shell, with about 60 % hidden layers) defeats automated
surface rebuilding. The untouched source surface with its own texture still looks best. A truly clean production
body needs manual retopology in Blender, which is flagged as manual modeling.
