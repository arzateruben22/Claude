# Rossini Scarlatta M3: back to the owner's first sheet, no wing (2026-11-30, ~11:30 PM PT)

Branch `claude/scarlatta-sheet` (from `claude/pursuit-one` 3f44bb7 + `origin/claude/scarlatta`). Not pushed, not in the
garage or the store: still a showroom shape only (`car=rossini-scarlatta` in `src/preview/test-car.ts`).

The owner sent the first sheet again as "the Chad car" (`owner-refs/images/car2/reference-sheet.jpg`, the same picture
as `../owner-ref-2026-11-29/sheet.png`), then: "Maybe not give a spoiler to not make it look similar to our OC hypercar
or make the spoiler look different".

## Step 1: the outside

### Done

- **Body:** M1's again (the OC family's mid-engine body), not the Corsa-based one that was judged boxy. The Crimson
  shape is kept as `SCARLATTA_CRIMSON` in `car-shape.ts`; nothing builds it.
- **No wing.** The tail's own trailing edge kicks up into a low lip (the deck's last 0.3 m rises about 15 cm). A thin
  red light line runs under the lip either side of the badge and drops 13 cm round each corner (the sheet's arch).
- **The sheet's face,** in place of the hypercar's five upright carbon blades and cross bar: the nose's point carried
  down between the two intakes as a painted keel, and six fins across each intake, lit gold along their front edges.
- **Side:** a long, low intake from behind the front wheel's scoop to the rear haunch (the hypercar's is a compact
  triangle), with five gold-lit fins.
- **Tail:** no plate, no thruster nozzles, no square exhaust outlets; a taller diffuser with a comb of five gold-lit
  fins in its middle and one out at each side.
- **Bonnet:** red either side of a slim black spine; the hypercar's black louvred centre and hump slots are gone.
- **Colours:** candy red `0x9c0c1a`; gloss-black canopy and spine to the tail's lip; warm gold light; ice-white
  headlamp slashes; seven-blade turbine wheels in silver chrome; red calipers; the Rossini R (the code's own badge).
- **A bug from M1 fixed:** a paint mask is a quad and the shader takes 16. M1's five-point spine lost its last point,
  which left the spine's ridge red from the rear screen to the tail. The spine is now two quads (15 masks in all).

### Code

- `src/preview/car-shape.ts`: `SCARLATTA` (on `HYPER`), new optional parameters `bar.kick/wrap/gap`, `face.keel`,
  `face.stack`, `face.bar`, `intakeFins`, `tailBadge`.
- `src/preview/car-body.ts`: those parameters, each behind its own check, so a car without them builds as before.
- `tools/preview-shoot.mjs`: `--dpr=` (default 1) for phone-size shots.

### The other cars are unchanged

Render frames can't prove it here: the same code rendered twice differs by thousands of pixels (the night sky and the
reflection probe aren't repeatable). So every garage car was built from the code before and after, at both
qualities, and each mesh's index, position, normal and uv arrays, its material's name, colours, metalness and
roughness were hashed. All ten fingerprints are identical (`unchanged-cars-before.json`, `unchanged-cars-after.json`;
the script is `fingerprint-entry.ts.txt` + `fingerprint-run.mjs.txt`). The baseline hashed twice gave the same
result. Paint-mask uniforms aren't in the hash; no other car's masks were edited.

`npx tsc --noEmit` (both configs) and `npm run build` pass (one owner-test mark).

### Renders

Night showroom (`test-car.ts`, `time=night&key=showroom&world=0&lit=1`, turn signals hidden).
`compare.jpg`: each panel of the sheet beside the matching render, then the OC Hypercar beside the Scarlatta from the
same cameras. `phone-*.jpg`: 390x844 at 2x. `m-*.jpg`, `vs-*.jpg`: the single frames.

### Judged against the sheet

- **Reads as the sheet's car in colour and light:** the red, the black canopy and spine, the gold fin stacks front,
  side and rear, the white slashes, the red line across the tail, the turbine wheels.
- **Reads apart from the OC Hypercar** from the front, the rear and above (no wing, another face, another tail,
  another bonnet). From the side it is still plainly the same family: the same fender humps, canopy and waist.
- **Not the sheet's shape.** The three biggest gaps:
  1. **The face.** The sheet has two deep, rounded intake mouths holding curved vanes in depth. Ours is a flat grille
     of lit lines in a shallow trapezoid.
  2. **The surfaces.** The sheet's fenders, haunches and side channel are deep, flowing sculpture. Ours are the
     code-built body's smooth slabs with a scoop: the same ceiling earlier rounds hit.
  3. **Wheels and tail detail.** The sheet's wheels are dark polished chrome with black centres; ours are plain
     silver with the yellow R cap. Its tail is sculpted round the lamps; ours is a flat black fascia.
- Smaller: the black bonnet spine reads grey where it mirrors the showroom's strips; the cabin sits where the
  hypercar's does (the sheet's is further forward); the cabin itself is still the hypercar's.

A real 3D model (the GLB route in `PROJECT_OC_HANDOFF.md`) is still the way to the sheet's shape.
