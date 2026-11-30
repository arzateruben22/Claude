# Phase 2b: modeled exterior parts (2026-11-29/30 PT)

`OC_Hypercar_P2b.blend` is built from `../phase2a/OC_Hypercar_P2a_v3.blend` in two steps:
`scripts/build_p2b1.py` (front and wheels), then `scripts/build_p2b2.py` (side and rear). All parts are scripted
from primitives and placed on the body by ray casts. That counts as **manual modeling done procedurally**, not hand
sculpting. Total ≈ 271k tris (before LODs). Renders are 960×540 EEVEE, before and after: `b1_compare.jpg`,
`b1_close.jpg`, `b2_compare.jpg`, `b2_close.jpg`. Each step had one build and one repair.

## 2b-1: front and wheels
- [x] Five carbon blades over a hex-mesh intake, in a trapezoid with a gloss-black frame (`OC_Front_*`).
- [x] Ice-blue splitter edge light (`OC_Splitter_Light`).
- [x] Slim ice-white headlamp blades in the lamp recesses; ice-blue V edges at the intake corners.
- [x] New wheels:
  - 21"/22" forged black 10-spoke rims, low-profile tyres (Ø 0.72 / 0.76 m) and drilled-look discs;
  - **blue calipers** as separate objects (they steer, they don't spin);
  - a chrome centre lock;
  - pivots at the hubs.
- Leftovers: the V edges wobble slightly; a few TRELLIS spikes poke out below the grille.

## 2b-2: side and rear
- [x] One big triangular side intake each side (hex mesh, gloss-black frame), as in the reference's side view.
- [x] Ice-blue sill and skirt lines.
- [x] Rear: a hex fascia over the noisy TRELLIS relief, **red** tail blades with a centre bar (the owner's
  2026-11-24 choice), three titanium exhausts, and six carbon diffuser fins with ice-blue rear edges.
- [x] The old low TRELLIS wing removed (4,880 faces), replaced by a cambered carbon wing on two swan necks with
  endplates.
- Leftovers:
  - the fascia's hex pattern barely reads at distance (it looks like a dark slab);
  - the wing is still slightly tall and wide for the reference, with a rough right endplate;
  - the fin lights stand out below the diffuser.

## Still needs manual modeling (by hand)
- Retopology of the TRELLIS body (its baked surface lumps).
- The inner door skins (Phase 3 cut the doors out).
- A real hex mesh as geometry, if wanted at close range; it is a texture today.
