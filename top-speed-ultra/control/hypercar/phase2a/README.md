# Phase 2a: body base (2026-11-29). Result: v3, keep and improve (~3:45 PM PT)

`OC_Hypercar_P2a_v3.blend` (16 MB) is built by `scripts/build_p2a3.py` from a copy of `source/OC_Hypercar_Master.blend`.
The master is untouched. Renders are 960×540 EEVEE and Workbench, with the same studio lighting for before and after:
`p2a3_compare.jpg` (reference / before / after) and `p2a3_clay.jpg`. Single views are in `renders/` (`v3_*`; the
source is `before_*`).

## What v3 is

| Object | Tris | Notes |
| --- | --- | --- |
| `OC_Hypercar_Body` | 230,001 | The source TRELLIS surface, unchanged in shape. Scaled to the game: 4.72 m long, body 2.02 m wide (the physics width; 2.11 m with mirrors), 1.09 m tall, ground at z=0, front toward −Y. |
| `OC_Wheel_FL/FR/RL/RR` | 15.5k–17.6k each | Cut out of the body into four separate objects. The origin sits at each hub (front ±0.827, −1.255, 0.349; rear ±0.827, 1.462, 0.363 m), with custom properties `hub_m`, `spin_axis` X and `steers`. They are placeholders until 2b rebuilds them as forged rims with blue calipers. |
| `OC_Hypercar_Glass` | 18,400 | A new smoked-glass canopy (convex hull of the greenhouse, smoothed, 6 mm proud) that closes the TRELLIS open frame. The triangle count is high; Phase 5 reduces it. |

Material `OC_Body_TexGuided`:
- The TRELLIS texture is now only a mask, so its crisp edges are kept.
- White becomes pearl silver: clearcoat, a facing tint toward ice blue, metallic 0.35, roughness 0.28.
- Dark becomes gloss black, or carbon twill in the lower aero (under 0.26 m), the wing and the diffuser zones. The
  dark roughness comes from the original metal/roughness map.
- `OC_Emissive_IceBlue` is stored for the 2b lights. The carbon is box-projected; it gets baked for glTF in Phase 5.

## Judged from the renders

- **Better:** the canopy is closed and black like the reference, where the source shows an open ring. The paint reads
  as pearl silver, and the black/silver edges are crisp. The wheels are separate.
- **Unchanged (Phase 2b), manual modeling:** the front intake (no five blades), the headlamp and accent light
  blades, the single triangular side intake, the noisy rear fascia, the tail blades, the three exhausts, the
  diffuser fins, the tall wing on swan necks, the rims and blue calipers, and the light lines.
- The surface lumps baked into the TRELLIS mesh remain. A truly clean production body needs manual retopology,
  flagged as manual modeling.

## Rejected attempts (kept as records)

- `attempt_v1_decimate/`: decimate the mesh, mirror it, and assign materials by sampling each face's texture colour.
  Result: blotchy material edges and a lumpy surface. The .blend was not kept.
- `attempt_v2_remesh/`: voxel remesh, then a shrinkwrap back onto the source. Result: pitted surface, then deep
  cavities. About 60 % of the source triangles are hidden inner layers of a thick, folded shell, and they defeat
  automated surface rebuilding.
