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
