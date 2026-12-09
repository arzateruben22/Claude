# Rossini Scarlatta Crimson, M2a: exterior identity (2026-11-30, ~12:30 AM PT)

The owner said on 2026-11-30: (1) the Crimson PDF **is** the Scarlatta, the Chad car, replacing the first sheet; (2)
"do whatever you think is best" on its resemblance to a real production car.

The design call: keep Crimson's own signature on the OC family's mid-engine body, so it reads as its own car rather
than a copy. That signature is the crimson paint, bronze ten-spoke wheels with red calipers, the oval three-Y tail
lamps, bronze pinstripes, red wing end plates, the oxblood/ivory/bronze cabin and the owner's emblem.

Reference: `../../crimson/owner-ref-2026-11-30/` (the PDF plus page images). Renders use the night showroom
(`test-car.ts`). `c1_compare.jpg` puts each reference page beside its render.

## Done in M2a

- **Name and colour:** shown as **Rossini Scarlatta Crimson** (id `rossini-scarlatta` kept). Crimson `0xa00e1c`,
  candy finish. The first sheet's black spine is removed (the Crimson is all red).
- **Wheels:** bronze ten-spoke (`cl10`, `0x8e5a30`), red calipers `0xd0121e`.
- **Pinstripes:** the LED strips become bronze pinstripes (a low, warm glow) on the splitter, sills and diffuser
  edges.
- **New tail lamps** (`ShapeParams.yLamps`, `car-body.ts`; only the Scarlatta uses them, and the hypercar keeps its
  blades):
  - an oval gloss-black lens each side with a chrome rim;
  - three red Y lights drawn with the same LED strips as the rest of the car, in the tail material, so they
    brighten on the brakes;
  - an amber turn signal at each lens's outer end (`sigL` / `sigR`, which PlayerCar lights);
  - the brake haze over each lamp only.
- **Bugs found on the way:**
  - a merge failure (the rear signal's attributes didn't match the front's), fixed by building it with `ledStrip`;
  - the Ys were invisible at first (the LED material needs `ledStrip` geometry);
  - the Ys read orange when thin; they're now 13 mm, so they read red.

## Still to do

- **M2a:** red wing end plates; the owner's emblem (nose, tail, hubs; the R badge still shows); twin oval exhaust
  tips; a honeycomb rear panel under the lamps.
- **M2b, the cabin:** oxblood/ivory leather, bronze trim, exposed carbon; a two-tone wheel; three console dials and
  four toggles; a low centre screen; a red start-button cover.
- **Butterfly door pivots:** the code-built cars have no opening doors today, so this is a new system. It's queued
  and flagged.
- **M2c:** the store-car entry for the pack. Not on sale.
