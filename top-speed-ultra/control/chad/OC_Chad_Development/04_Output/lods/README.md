# OC Chad static LODs: NOT FINISHED (parked 2026-11-30)

The owner chose to stay with the code-built Chad, so this work stopped partway. **This folder has no LOD files.**
None was finished and verified, so none was kept. The script is `../scripts/chad_lods.py`; its header says which
steps work.

## What the source really is (measured)

- `OC_Chad_Base_V2.glb` has 293,378 triangles and 308,913 vertices (129,420 after a 1e-6 weld). Its total area is
  9.70 m², about four times what a clothed body should have.
- The coordinator found that it is a stack of nested thin shells: an outer suit wall, inward-facing walls 2-3 mm
  under it, and a skin shell under those.
- **Visibility cull.** For each face, rays leave the centroid (+0.5 mm along the normal) over the hemisphere, with
  elevation ≥ 8°. The face is kept if any ray escapes. The original winding is used, because the game renders
  single-sided.
  - 32 rays keep **68,329** triangles (2.995 m²) and take 14 s.
  - 128 rays keep **78,947** triangles (3.163 m²) and take 31-39 s on 4 cores.
  - Renders showed the 128-ray result fills real crevices that the 32-ray cull missed (hair, the inside of the
    collar), so the script uses 128.
  - The clay renders of the culled surface (front, back, side, face, hand, armpit, hem) showed no holes.
- **The old floating parts.** All 100 non-main parts of the welded source, including the 709-vertex "pocket square"
  part, have **zero** visible faces. They sit inside the jacket. The white pocket square you see is texture on the
  jacket's outer shell.
- **After the cull:**
  - 353 parts.
  - Dropping parts under 0.5 cm² removes 241 parts and 354 triangles, leaving **78,593 triangles, 44,829
    vertices, 3.16 m²**.
  - The surface is a patchwork: 22,970 open edges, 18,210 of them in the head (the hair is a tangle of open curl
    fragments).
  - Welding boundary vertices within 1.5 mm and filling holes of up to 12 sides brings this to 83,267 triangles and
    11,560 open edges.
- The visible surface is under 100k, so the plan was **L0 = the culled visible surface with light cleanup**, with
  no decimation.

## Decimation findings

- Blender's Collapse decimation with a vertex group treats weight 0 as locked. Splitting the work into one pass per
  region with the other regions locked gave wrecked meshes. The fix was a single pass with weights: head, hands and
  pocket 0.25; shoes and jacket front 0.6; the rest 1.0.
- **L1, 28,000 triangles: reached exactly.**
  - In clay the 28k mesh looked good: fingers separate, arms off the torso, legs apart.
  - Measured on a `--fast` test (2.5 mm crack weld not yet added): LOD to visible source, mean 1.32 mm and p95
    4.61 mm; source to LOD, mean 1.35 mm and p95 4.63 mm.
- **L2, 8,000 triangles: plain decimation stalls at about 12,800-14,200.** After that, 12,000 of the remaining
  triangles are hair. Collapse decimation won't remove the hair's open and non-manifold edges, so it eats the body
  and face instead (the clay renders showed a flattened face).
  - **Fix:** L2 swaps the hair for a radial height-field shell. Rays from an icosphere (subdivision 6) are shot at
    the head centre. A ray is kept where its first front-facing hit is hair. Hair means base colour luminance below
    0.17 and z above 1.66 m, excluding the sunglasses lenses and arms. The kept region is closed and grown by two
    rings.
  - With the shell, L2 reaches 8,000. The body at 8k looked clean in clay, hands included.
  - Measured on a `--fast` run: LOD to source, mean 2.36 mm, p95 6.56 mm, max 80 mm; source to LOD, mean 2.22 mm,
    p95 7.09 mm. The 80 mm max was never looked into. It's probably shell vertices filled in by neighbour
    averaging.
  - The first shell version left gaps at the hairline. The fix (grow by two rings) was never rendered.
- I didn't voxel-remesh the body. I tried a voxel or octree remesh of only the head: the face came out garbled and
  the octree result kept both sides of the shell. I dropped it.

## What blocked it: UV packing

- xatlas splits the decimated meshes into very many charts: about 1,850 for L2 (8k triangles) and about 6,250 for
  L1. The remaining cracks and the hair fragments cut the charts.
- Blender's `pack_islands` (in background mode) left the UVs mostly empty: 0.6 % coverage on L1, and it overshot
  0..1 on L2.
- I then repacked with xatlas, feeding it the charts as a UV mesh. At 1,024 px with 7 px of padding per chart, the
  padding alone fills more than half the atlas. It couldn't fit the charts into one atlas at any fill factor down to
  0.22.
- A 4 mm crack weld before decimating L2 cut its open edges from 5,485 to 2,727, but packing still failed.
- The last change (padding = half the 10 px margin) was never run.
- **Needed next:** far fewer charts. Options:
  - close more cracks, or rebuild those regions as manifold (as was done for the hair);
  - cut charts by hand with seams;
  - or relax the 8 px margin for L2. That breaks the brief, so it's the owner's call.

## Other facts from the test runs (all `--fast`, never at full settings)

- **Cull and frame.** The frame transform and bbox match the frame rule: x −0.3611…0.3613, y 0…1.88,
  z −0.2150…0.1968. In glTF that is z −0.1968…0.2150, as the brief says.
- **Bakes.** Base colour and metal/rough were baked as emission, so no lighting or AO goes into them. AO used
  64 spp at full settings (8 in the test). The tangent-space normal map is OpenGL +Y.
  - On the broken UV layouts each test bake took 0.4-6 s.
  - Full-sample times and 4K L0 times were never measured.
  - The suit-is-black check from the coordinator was never done.
- **GLB writer.** It writes one node and mesh (`chad_Lx`), one material `chad`, WebP images (quality 90, normal map
  95), ORM shared by `metallicRoughnessTexture` and `occlusionTexture`, and `EXT_texture_webp`. Test GLBs were
  written to session scratch only, never to the repo, and they weren't verified as deliverables. They have the
  broken UVs and should not be used. The test L1 and L2 GLBs did re-import in Blender: one mesh each, and the
  triangle counts above. The L2 clay renders came from those re-imports.

## Not finished (honest list)

- No L0, L1 or L2 deliverable. No preview sheets: `chad_lod_previews.py` was never run.
- UV packing within the 8 px margin (the blocker above).
- No full-sample bake, no re-import verification, no per-LOD numbers for this README (file sizes, island counts,
  bake times).
- The texel density check: head and hands came out at 1.45-1.6× the rest, but only on unpacked or broken layouts.
- Known texture defects to hand to the texture-fix task (from the source, not fixed here):
  - Inner linings that stay visible after the cull (the underside of the jacket hem, inside the cuffs and trouser
    hems) carry skin-coloured fill.
  - Brown trouser blotches, glossy black hair, grey-green skin, baked-in sunglasses, and a nub on the left shoe toe.
