# Brief: freeway graphics pass 4 (owner, 2026-12-06: "And keep rendering freeways")

Start from pass 3's notes (`control/gfx/freeway-pass3/README.md`, "What is left", its scripts and pairs) and the method
in `owner-refs/briefs/graphics-passes-2026-12-01.md`. Retro Low first (the default), then Ultra; phone 390 x 844 and
844 x 390, DPR 2; by day, at sunset and at night.

1. **The environment map's ground at night**: the tan disc in `Environment`'s env scene lights everything warm at
   night. Darken it with the time of day; check the cars and the cabin at night after (the car passes' frames in
   `control/gfx/sunday-hyper/` and `control/gfx/sunday-cars/` as the before), and keep their night look or improve it.
2. **The Retro cloud bases** stepping where two clouds overlap; the Retro oleander's light green; the sound wall that ends
   as a thick slab inside a bridge deck.
3. **Ultra's AO normal pass** drawing the scene a second time: leave out what it doesn't need (far tiles, traffic past
   60 m) if the picture holds; measure.
4. Then your own audit of the freeway on a phone: rank what reads worst (the road surface and its markings up close,
   barriers and walls, the roadside, interchanges, signs, the sky and the distance) and fix from the top.
Proof: before/after pairs from the same camera with each frame's draw calls and triangles; `--only=boot,render,perf,pursuit`
on the start and final builds; notes in `control/gfx/freeway-pass4/`. Don't change car bodies, paint, the cockpit, the
garage, the menu or the people.
