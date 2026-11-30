# OC Chad: texture fixes, materials, fixed sunglasses (2026-11-29, ~6:30 PM PT)

The owner said on 2026-11-29: "Go ahead with the texture fixtures and make it as close as possible to the original
image and go with the sunglasses". This pass is on V2, with fixed eyewear as decided in `01_Audit.md`. The input GLBs
are unchanged.

## Files

| File | What it is |
| --- | --- |
| `working/OC_Chad_V2_P3.blend` | The editable file, 25.6 MB. The corrected 4K base colour is packed inside. |
| `exports/OC_Chad_V2_P3.glb` | The runtime GLB, 15.7 MB: WebP at quality 90, unrigged. **Export tested:** re-imported in Blender with all 7 materials, both ear studs and the 4096² texture present. |
| `scripts/chad_p3.py` | Builds everything from the imported V2 (re-runnable). |
| `scripts/exp.py` | The export and re-import check. |
| `previews/p3_face.jpg`, `previews/p3_body.jpg` | Reference / before / after: face, three-quarter, profile, full body front, back, three-quarter, profile. Identical neutral lighting and framing for before and after (`scripts/chad_render.py`). |
| `previews/p3/*` | Single views, plus a 1K preview of the new base colour. |

## What changed

- **Scale:** 1.88 m (cast.ts), feet at z=0, origin between the feet. Front is −Y in Blender (+Z in glTF).
- **Per-part materials**, all sharing one corrected texture:
  - Chad_Skin: roughness 0.48, light subsurface;
  - Chad_Hair: 0.62, **no longer metallic**. The source's metal/roughness map made the hair read as glossy plastic;
  - Chad_Suit_Wool: 0.80 with sheen;
  - Chad_Shirt_Cotton;
  - Chad_Shoes_Polished: 0.18 with clearcoat;
  - Chad_Sunglasses_Acetate: 0.14 with clearcoat;
  - Chad_Sunglasses_Lens: dark smoke, 0.04, coat.

  Faces are classified by texture colour plus head, hand and feet regions, with a majority filter. The glasses are
  classified by shape (the front band plus the temples to the ears), because their frames are as dark as the hair.
- **Base colour fixes:**
  - The **trouser blotches are gone.** They were in the base colour itself; the suit is now neutral black wool with
    the fold shading kept.
  - The shirt and pocket square are clean white.
  - The **hair is dark brown with chestnut highlights**, ramped from the source's own light and shade.
  - The **skin is warm tan**: a Lab colour shift toward patches of `Chad_Original_Front.png` (cheeks and forehead),
    keeping the source's own detail.
  - The glasses are black.
- **Diamond ear studs** on both lobes (separate small objects, bright metal), as in the references.
- **Sunglasses: fixed.** The baked frames are re-materialed as black acetate with dark lenses. They're part of the
  body mesh, so **they can't be removed.** See the audit: there are no eyes under them.

## Repair log (honest)

1. **Build 1:** the jaw's stubble and shadows and the open-collar V were classified as hair, which gave him a black
   beard and bib. The skin came out too orange (too much chroma in the colour transfer), and the suit read grey and
   shiny.
2. **Repair:**
   - hair only on the scalp (above the brow line or behind the ears);
   - a softer skin shift that keeps the source's variation;
   - a darker suit with less sheen.

   That fixed the beard, the skin and the suit. The bib stayed.
3. **Bib follow-up.** A ray through the camera at the black pixel showed the faces sit deep in the V (y ≈ 0), behind
   the rule's depth limit, and the cleanup filter had flipped them back to suit. Re-applying the V rule after the
   filter with the depth limit widened fixed it: the open collar now shows skin, as in the reference.

## Judged against the references (from the renders)

- **Close:** the black double-breasted suit with no blotches, the white open-collar shirt, the pocket square, the
  polished shoes, the brown curls (no plastic shine), warm skin, the studs, and black sunglasses that read like the
  reference's eyewear from the front and three-quarter views.
- **Not close yet:**
  - The face shape: TRELLIS's narrower, longer face and softer jaw. The reference's jaw, brows and cheekbones are
    stronger. No geometry was changed in this pass.
  - The hair's curl detail is a noisy blob surface. Its highlights are darker than the reference's chestnut.
  - The glasses' frames are thinner and lower than the reference's chunky square acetate.
  - The skin has no pores or stubble detail (the source texture is soft).

## Unresolved, and manual work

- **Exact likeness:** jaw, brows and cheekbones need a reference-guided manual sculpt, or a new head. Scripted
  lattice edits risk distorting the face. Not attempted; flagged.
- **Chunky square sunglasses as in the reference:** possible as a procedural overlay on the baked ones (Phase 4b).
  Removable glasses still need a new head.
- **Hair premium look:** hair cards or a sculpt (manual).
- **Rigging (Phase 5):** not started. Skeleton and skinning design is in Fable prompt K (PROJECT_OC_HANDOFF.md, Fable
  queue). Routine rigging and test poses follow on Opus.

## Sunglasses, chunky frames (2026-11-29, ~7:30 PM PT)

The owner said: "Fix the sunglasses if they need fixing". They did: the baked frames are thin and low, where the
references (`Chad_Original_Full_Body_Sunglasses.png`, `Chad_Profile_Sunglasses.png`,
`Chad_Three_Quarter_Sunglasses.png`) show chunky square black acetate with thick temples and small silver rivets.

- **New:** `Chad_Sunglasses`, a separate object built by `scripts/chad_glasses.py` (1,816 tris, 9 parts) over the
  baked frames, so it can go on the head bone at rigging.
  - The front is a 2D outline with two lens holes, extruded 6.5 mm and bent to the baked frames' wrap (2 mm proud).
    The end pieces turn back to the hinges.
  - Trapezoid lenses (wider at the top), a thicker top bar, a dip over the nose, soft corners.
  - Smoke lenses, thick temples with an ear hook, silver rivets on the front corners.
- **Files:** `working/OC_Chad_V2_P4.blend` and `exports/OC_Chad_V2_P4.glb`. The export was re-imported in Blender
  and checked. It replaces the P3 GLB. Renders are in `previews/p4_glasses.jpg`.
- **Repair log:**
  1. Build 1 was a grey slab with boxy lenses and a flat front in profile.
  2. The repair gave the right shape: trapezoid lenses, a thicker top bar, end pieces wrapping back. It still
     rendered light grey.
  3. A/B renders (flat shading, matte, then the frame as solid red) showed the grey was the frame's own reflection
     of the bright, even studio light, not a geometry fault. Lowering the frame's specular (0.18) and coat made it
     glossy black, like the lenses.
- **Clipping test:** 67 of 1,160 vertices sit up to a couple of millimetres inside skin: frame 44 (the bottom edge
  on the cheeks and the nose dip), right lens 6, temples 17 (where they meet the head at the ear). That's invisible
  at normal distance. Fix at rigging with a 2 mm offset on the head bone.
- **Still not like the reference:** the frame reads a little wide and heavy head-on. The baked thin frames still
  exist under it, so the glasses are **not removable** (no eyes under the baked ones).
