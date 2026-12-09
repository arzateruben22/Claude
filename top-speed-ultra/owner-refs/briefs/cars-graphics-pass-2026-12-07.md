# Brief: car graphics pass, outside and inside (owner, 2026-12-07 ~12:50 AM PT)

The owner: "keep rendering freeway graphics and car graphics both outside and inside". The freeways go on in freeway
pass 4 (`freeway-pass4-2026-12-06.md`); this is the cars' own pass, run alongside it. Neither pass edits the other's
files.

Start from `claude/pursuit-one` at 13212cb2 or later (live v44). Method: `owner-refs/briefs/graphics-passes-2026-12-01.md`.
Retro Low first (the default), then Ultra; phone 390 x 844 and 844 x 390, DPR 2; by day, at sunset and at night. The
six cars: Rossini GT, Folata, Tempesta, Vela E, OC Hypercar, Rovente.

1. **Inside, the OC Hypercar's hood from the seat** (left open by Sunday pass A's repair): it reads flatter and whiter
   than the owner's guide (`owner-refs/images/hypercar-seat-2026-12-03/`, the brief `hypercar-hood-seat-2026-12-03.md`).
   The vents have no mesh. Silhouette first, then the vents, then the paint; the outside hood kept as it is.
2. **Inside, every cabin from the seat:** your own audit per car (the dash and its materials, the gauges and screens,
   the seats, the door cards, the pillars and the glass), ranked worst first, fixed from the top. Keep the blocky driving
   hands as they are (`src/onfoot/blocky/arms.ts`) and the wheels' checks passing.
3. **Outside, every car from the chase and hood cameras** on the freeway: the paint's reflections and clear coat, the
   lamps by night (head, tail, brake, signals), the wheels and tyres, the glass, panel shading. Ranked worst first.
4. **The night look:** after freeway pass 4 darkens the environment map's ground at night, check the cars and cabins at
   night again and keep or improve their look.

Rules: our own brands only (no real car brands, logos or badges); don't change how any car drives; the store's cars
and paints stay as sold. Don't change the freeway, the menu, the garage stage's layout or the people.

Proof: before/after pairs from the same camera with each frame's draw calls and triangles; `--only=boot,render` and the
cars' groups the change touches (`scarlatta`, `cast-seat`, `cast-seat-phone`, `phone '--check=sleeves|forearms|steering
wheel centre'` for anything near the wheel) on the start and final builds; notes in `control/gfx/cars-pass-2026-12-07/`.

**Added ~1:55 AM PT (from the trailer update):** the Tempesta's drift capture showed a hard white square at its left
rear wheel for 4 frames as it flicked into the slide (trailer seed 305, `control/trailer-update-2026-12-07/captures/
u5-drift.json`; the cut uses frames 21–80, so it isn't in the trailer). The cause wasn't found; it would likely show in
play. Reproduce it from that seed and fix it under item 3.
