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

## Step 2: the steering wheel (2026-12-01, ~12:20 AM PT)

The owner sent `owner-refs/images/car2/wheel/wheel-ref-1.webp` again: "Make this the steering wheel for the car too to
the best of ur ability".

### Done

- **Rim:** the squared-off rim with a flat bottom; crimson leather grips and bottom with dark double stitching; carbon
  across the top with a thin red lit line at 12 o'clock. No shift lights (the picture has none).
- **Spokes** (`wheel-sport.ts addScarlattaSpokes`, our own shapes): a broad bronze upper spoke each side; a slim bronze
  arc from its outer end down the inside of the rim, with a carbon insert between the arc and the rim; twin bronze
  blades from the hub's foot to the flat bottom, a carbon strip between them with a red lit line.
- **Touch pads:** larger gloss-black pads in bronze bezels with four thin white line icons each. No rotary dials.
- **Hub:** the six-sided shield in a bronze bezel, a dark leather cover with bronze stitching, the car's own badge
  (the R) small at the centre. The picture's orbit emblem is not used.
- **Paddles:** its own tall bronze blades in the upper windows, minus on the left and plus on the right.
- **Cluster:** the existing live display in red (`car-dash.ts hyperDash(q, 'red')`), no OC mark.
- The cabin behind the wheel is still the hypercar's (bronze thread and oxblood harnesses only).

### Code

- `src/preview/cockpit.ts`: a `scarlatta` theme picked by the car's id (`scar`), and the wheel's branches behind it.
- `src/preview/wheel-sport.ts`: `addScarlattaSpokes`, `addSportCentre` `emblem: 'small'`, `padMat(q, 'scar')`,
  `addThumbPads(..., k)` (1 builds the others' pads through the old lines, untouched).
- `src/preview/car-dash.ts`: `hyperDash` takes a palette; the ice one holds the old literals.
- No hook was needed in the harness: `view=seat&car=rossini-scarlatta` already builds this car's cockpit.

### The other cars are unchanged

As in step 1, by fingerprint, now with every car's cockpit and wheel: 20 builds (5 cars, 2 qualities, outside and
cockpit) identical before and after (`wheel-unchanged-cars-*.json`). The pictures the change could have touched
(the OC Hypercar's cluster and console, the Vela's display, both thumb-pad atlases) hash pixel-identical
(`wheel-unchanged-pictures-*.json`). tsc on both configs and `npm run build` pass (one owner-test mark).

### Renders

`wheel-compare.jpg` (the reference, this wheel by day, at night), `wheel-seat-phone.jpg` (390x844 at 2x),
`wheel-seat-1280.jpg`, `wheel-close-day.jpg`, `wheel-close-night.jpg`; `wheel-before-close-night.jpg` is the wheel it
had (the hypercar's). `world=0`, no hands on the rim (in the game the driver's hands cover part of the grips).

### Judged against the picture

- **The picture's parts are all there and in their places:** crimson rim, carbon top, the two red lines, bronze
  spokes in a Y with open windows, bronze paddles marked - and +, the shield hub, black pads with line icons, carbon
  at the lower corners, a red cluster behind.
- **It is not the picture's sculpture.** The three biggest gaps:
  1. **The rim.** The picture's is thick, wide and faceted, almost hexagonal, with deep padded grips. Ours is the
     game's slim tube, a D with a squared top.
  2. **The bronze.** The picture's spokes are polished copper-bronze castings that flow into each other. Ours are
     flat plates in a satin gold-tan; the cabin's dim light gives them no highlights.
  3. **The hub and pads.** The picture has a small glowing gold emblem on a faceted shield and large trapezoid pads
     that fill the spokes. Ours has the yellow R disc on a rounder shield and rounded-rectangle pads.
- Smaller: at night the leather reads maroon, not crimson; the cluster still shows the hypercar's JUMP readout; the
  console screen beside the wheel is still ice blue.
