# OC Chad: head and hair toward the original photo (2026-11-29, ~8:15 PM PT)

The owner said: "Make sure to fix his hair and for head to match it as accurately as the original photo". This pass is
built by `scripts/chad_head.py` on top of the sunglasses pass. Files: `working/OC_Chad_V2_P5.blend` (27 MB) and
`exports/OC_Chad_V2_P5.glb` (17.9 MB, re-imported and checked). These replace the P3/P4 files, which stay in the git
history. Renders are in `previews/p5_head.jpg`: reference / before / after, textured and clay; front, profile,
three-quarter and full body; identical neutral lighting and framing.

## Measured first (EC = eye-to-chin distance; front and profile overlaid on a grid at the eye line and chin)

| | Photo | Model before | Change |
|---|---|---|---|
| Jaw width at mouth level | 1.31 EC | 1.06 EC | Widened up to 20 % |
| Cheekbone width | 1.46 | 1.36 | +7 % |
| Neck width | 1.12 | 0.87 | Widened (+12 % at the neck's top, fading out) |
| Chin, in profile | 0.09 EC behind the nose tip | 0.28 EC behind | Brought forward 0.17 EC (≈ 19 mm) |
| Nose tip | 0.32 EC below the eye | 0.27 | Lengthened 0.05 EC |
| Hair outline width and height | about 2.0 / 1.2 EC | about the same | Kept |
| Forehead | curls over it, about 3 cm of skin showing | bare band about 7 cm tall | Fringe curls added |

EC = 0.112 m (eye line z 1.718, chin z 1.606). The deforms are smooth, faded by height and by distance from the
head/neck axis, so the shoulders and jacket don't move: 11,068 verts moved, at most 18.6 mm. The ear studs follow.

## Hair

- **Colour:** a Lab transfer from the hair in `Chad_Original_Front.png` (mean L 13 → 21), giving lighter chestnut
  browns with the photo's spread.
- **Curl relief** on the hair surface: a procedural bump (Voronoi distance-to-edge, noise-warped). It is
  **render-side only; it doesn't export to glTF**, so bake it to a normal map at the optimisation stage.
- **Ringlets:** `Chad_Hair_Curls` (84,960 tris).
  - 240 helical curl clumps over the hair, coloured from the photo's hair pixels (the `curl_col` vertex colour).
  - 28 fringe ringlets in two staggered rows that **follow the forehead's surface** down to just above the
    glasses' top bar, as in the photo.

## Repair log (honest)

1. Build 1:
   - the jaw, chin, colour and curl texture all moved closer to the photo;
   - the hairline detection read 1.82 m (stray "skin" faces in the hair). It was replaced with a ray scan up the
     forehead centreline;
   - the fringe curls were too short and too few.
2. Repair: longer, more fringe curls in two rows. They still didn't show: they hung straight down and disappeared
   inside the forehead, which bulges forward below the hairline.
3. One more targeted pass on the same item: the fringe curls now follow the forehead's surface (a ray cast at every
   segment) and sit just in front of it. The forehead band is now mostly covered, as in the photo.

## Judged against the photo

- **Closer:** a wider, squarer jaw from the front; a stronger chin and jaw line in profile; chestnut curls with
  curly texture and a curly silhouette; curls over the forehead.
- **Still different:**
  - the eyes, brows and the whole eye region are hidden under the baked glasses (no eyes in the mesh);
  - the skin is smooth (no stubble or pore detail; the reference has light stubble);
  - the hair's TRELLIS base is still a lumpy mass under the curls, and the curls are more uniform than the photo's;
  - the cheekbone and temple shape is approximate.
  An exact likeness still needs a manual sculpt or a new head (`01_Audit.md`).
- **Triangles:** about 380k for this hero version (body 293k + curls 85k + glasses 1.8k). The LODs come later
  (Ultra 60–100k in the pack's CLAUDE.md).
