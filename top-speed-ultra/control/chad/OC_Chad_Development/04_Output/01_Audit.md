# OC Chad: Phase 1 audit (2026-11-29, ~6:30 PM PT)

The audit is read-only. Both input GLBs are unchanged: their SHA-256 matched before and after. The inputs were
imported into Blender, saved to working .blend files outside the pack, rendered and measured.

## Runtime

- Blender 5.3.0 (the `bpy` pip wheel), headless, in a cloud container with 4 cores, about 15 GB RAM and no GPU.
- Rendering is software (Mesa): EEVEE at 720×960 and Workbench clay, with identical neutral lighting and cameras for
  V1 and V2.
- **WebP:** both GLBs import with their embedded WebP textures (EXT_texture_webp), so no conversion was needed.
- Scripts: `scripts/chad_audit.py`, `scripts/chad_render.py`. Raw numbers: `audit_data/audit_V1.json`,
  `audit_data/audit_V2.json`.

## Measured

| | V1 | V2 |
| --- | --- | --- |
| Triangles / verts (as imported) | 288,343 / 267,233 | 293,378 / 308,913 |
| Verts after welding UV-seam splits | 135,253 | 129,420 |
| Open edges / non-manifold edges (welded) | 2,463 / 8,594 | 5,055 / 17,603 |
| Connected parts (welded) | 91. The two **arms are separate parts** (2,268 and 2,247 verts); the rest is debris. | 101. One main body; the pocket square is separate (709 verts). |
| Winding flips | 0.01 % | 0.06 % |
| Size / orientation | 0.389 × 0.203 × 1.000, normalized to 1 unit tall, Z up, facing −Y | 0.384 × 0.219 × 0.999, same |
| Left/right mirror match (0.5 % tolerance) | 98.7 % | 98.5 % |
| Materials | 1 material: base colour + metal/roughness map | same |
| Textures | 2 × 2048² WebP | 2 × 4096² WebP |
| Skins / animations | none | none |

At Chad's 1.88 m (cast.ts) the scale factor is 1.88.

## Against the references

Previews:
- `previews/chad_body_compare.jpg`: front, profile, three-quarter and back against the four-view sheet.
- `previews/chad_face_compare.jpg`: face close-ups against the enlarged crops.
- `previews/chad_clay_compare.jpg`: Workbench clay, which shows the geometry without texture.

Findings:
1. **The sunglasses are baked in.** Both models were generated from the sunglasses image, as their previews show.
   - In clay, the frames and temples are their own raised shape, fused to the face.
   - Under the lenses there are **no eyes and no eye sockets**, only a flat surface.
   - So the glasses can't simply be removed. A glasses-off Chad needs the eye region rebuilt (brows, lids, eyeballs,
     sockets): **manual sculpting**, or a new head generated from the no-glasses references.
2. **Face resemblance is weak in both.**
   - V2 is closer: a longer face, a straighter nose and a firmer jaw.
   - V1 has puffy lips and a bulbous lower face.
   - Neither matches the reference's defined jaw, thick brows, nose shape and cheekbones.
   - Skin colour is off: grey-green on V2, muddy on V1. The diamond ear studs are missing in both.
3. **Hair.** The silhouette roughly matches (curly, volume on top).
   - The texture is glossy black plastic with none of the reference's brown highlights.
   - The hair geometry is a noisy tangle of curl blobs.
   - V1 has a bald brown patch on the crown in profile.
4. **Trousers.** Both have brown, rust-coloured blotches (worse on V1's front and on both backs of the legs). They're
   in the **base-colour texture** itself, not a roughness, metallic or lighting effect, so they can be painted out in
   the texture.
5. **Body.**
   - V1's shoulders and arms are bulkier than the reference.
   - V2 is closer to the reference's athletic build.
   - The double-breasted jacket, lapels, buttons, white open-collar shirt, pocket square and shoes are all
     recognisable in both.
   - The back view is clean, jacket included.
6. **Topology.** It's TRELLIS: one atlas-UV mesh, no edge flow for deformation, and the jacket, shirt, skin and hair
   are all one surface. Rigging it gives usable but rough deformation; sleeves and lapels will crease oddly at the
   shoulders and elbows. Proper retopology is manual work.

## The game today (affects Phase 7)

- Chad **already exists in the game**: cast pack character `chad` (P01) in `src/onfoot/cast.ts`.
  - He's built in code by the people builder (`src/onfoot/people/`): signed-distance body, a 26-bone skeleton,
    expression morphs, LOD 0/1/2.
  - He's sold with Chadaline and the Rossini Scarlatta (catalog `cast-pack-duo`).
  - **Nothing in the game loads a GLB character yet.**
- A GLB Chad would be a new path beside the code-built one. It needs a GLTF and skinned-mesh loader, the clips mapped
  to its skeleton, LODs and the phone memory budget. CLAUDE.md triage makes that **Fable-class**: the same design
  question as the hypercar GLB loader, so the two should share one design.

## Verdict

**V2 is the base**, by evidence:
- a closer face and proportions;
- cleaner curl definition;
- 4K textures;
- the pocket square as its own part.

V1 is kept as a backup.

The realistic plan:
1. Keep V2's body and suit.
2. Fix the textures: the trouser blotches, hair colour and skin tone.
3. Ship a **fixed-eyewear variant first.** The baked glasses stay, cleaned and re-materialed as black acetate with
   dark lenses.
4. Make glasses-off Chad (removable glasses) depend on a new head. The owner can generate a TRELLIS head/bust from
   `Chad_Original_Front.png` and `Chad_Original_Three_Quarter.png` (no glasses) on the free TRELLIS space, the same
   way V1/V2 were made. I'd graft it at the collar and fit separate procedural sunglasses on top.
5. Script geometry edits to the face only lightly (jaw and brow). Exact likeness needs a manual sculpt, flagged.

## Proposed phases (wait for the owner's go)

| Phase | Work | Class | Time | Usage |
| --- | --- | --- | --- | --- |
| 2 Identity | V2 to 1.88 m and centred. Conservative jaw, brow and cheekbone edits checked against matched views. Skin tone corrected and ear studs added. **Glasses-off depends on a new head (owner-generated)**; until then, fixed eyewear. | Opus (+ manual sculpt flagged) | 1.5–2 h | 1.5× |
| 3 Materials | Paint the trouser blotches out of the base colour; split materials (skin, hair, suit fabric, shirt, shoes, eyewear) by texture masks; hair recoloured to brown with highlights; suit fabric sheen. | Opus | 1.5 h | 1× |
| 4 Sunglasses | Procedural black acetate frames with dark lenses (from the character images; the concept image is only a guide). For the fixed variant, re-material the baked frames. For the new head, separate glasses parented to the head bone, with a clipping check. | Opus | 1 h | 1× |
| 5 Rig | A humanoid skeleton matching the game's 26 bones (so the people builder's clips can drive it), automatic weights and test poses: shoulders, elbows, fingers, hips, knees, neck, sitting and driving. Mixamo only with the owner's approval (it's an upload). | Opus build; **Fable** reviews deformation and the skeleton mapping | 2–3 h | 2× |
| 6 Optimize | LODs: Ultra about 80k, HD about 30k, Low about 8k, with textures at 4K/2K/1K. Shared rig; GLB with meshopt. | Opus scripts; **Fable** budget | 1–1.5 h | 1× |
| 7 Integrate | A GLB character path behind a flag, with the code-built Chad as the default and fallback. | **Fable** design; Opus builds and tests | 3–4 h | 3× |

## Unresolved defects and manual work (running list)

- Eyes and eye sockets are missing under the baked glasses: manual sculpt or a new head.
- Exact facial likeness: a manual sculpt beyond conservative edits.
- Retopology for clean deformation (shoulders, elbows, lapels): manual.
- Hair as a noisy blob surface: hair cards or a sculpt for a premium look (manual), or accept it at a distance.
- The reference faces are photographic. The project's on-foot rules say "no real person's likeness". The owner
  should confirm Chad is an original character before he ships.
