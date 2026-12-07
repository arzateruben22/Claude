# The car graphics pass, outside and inside (2026-12-07 PT)

Brief: `owner-refs/briefs/cars-graphics-pass-2026-12-07.md` (items 1-4 and the ~1:55 AM note on the Tempesta's rear
wheel). Method: `owner-refs/briefs/graphics-passes-2026-12-01.md`. Branch `claude/cars-pass`, cut from
`claude/pursuit-one` at `c3c56061`. Cars and cabins only (the car files in `src/preview/`, `src/game/vehicle/`); the
freeway, roads, sky and environment are freeway pass 4's and were not touched. No car drives differently; the store's
cars and paints are as sold; the menu, the garage stage's layout, the people and the blocky driving hands are as they
were.

Frames: phone 390 x 844 at DPR 2 (the seat helper `control/gfx/sunday-hyper/frames.mjs`: Free Drive on the I-405
North, 45 % along, 90 mph, traffic reseeded 405, the world held), Retro Low first, then Ultra. Every pair is the same
camera on the start build (`c3c56061`) and the build after the change. Calls and triangles are the game's own
`stats` for that frame (`renderer.info`).

## 1. The OC Hypercar's hood from the seat (silhouette, then vents, then paint)

Commit `7861319f`. Sheets: `1-hood-seat-before-after.jpg` (Retro Low and Ultra, wheel straight and left, beside the
owner's sightline guide `owner-refs/images/hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp`) and
`1-hood-outside-before-after.jpg` (the chase and hood cameras on both looks: the outside as it was).

What the seat showed at the start (Sunday pass A's repair round): a flat near-white band (Retro: one cel tone,
214/215/222, over the whole band; Ultra: 200-222) with two flat black trapezoids for the vents, the band's edge against
the road nearly level. The guide: a shaded silver band, a rounded spine down the middle rising between two dark
recessed vents with a fine mesh in them, the fenders rising at the sides.

- **Silhouette** (`car-shape.ts` `hyperHood.deck`): the centre panel's crown, 1.8 cm over 15 cm each side of the centre
  line, is now a rounded spine, 3 cm over 12 cm; the deck under it 1 cm lower (0.645 / 0.635 m). From the seat the
  band's edge now rises over the centre and dips over each vent, and the spine's sides turn the light. The cowl, the
  windscreen's foot and the cockpit are unchanged (the deck changes nothing behind z -1.29).
- **Vents** (`car.ts` `slat`, `car-body.ts` `topVent`): the two wells carry an opaque hex mesh, 1.5 cm cells (the
  shared `hexMeshOC`: graphite walls drawn as colour over near-black cells, so it holds under the mips; an alpha-cut
  mesh vanishes at a distance), mapped flat in metres across x and z so the cells keep their size up the deck's ramp.
  Same draw call. Outside it shows between the louvres, which stay outside-only (`PlayerCar` `OUTSIDE_ONLY`).
- **Paint** (`car-mats.ts` paint `o.flop`, `o.cowl`; set in `car-shape.ts` on the hypercar's `paintFinish`, applied in
  `car.ts` to its factory Glacier Silver only, so the store's paints are as sold):
  - *flop*: the colour coat darker where it is seen at a grazing angle (a metallic's flakes lie along the surface),
    0.45 of its light at N.V <= 0.08 rising to full by 0.55, the clear coat's reflection of the sky there at half; on
    the Retro (toon) twin the factor in three bands, which gives Retro's hood its shaded steps.
  - *cowl*: the sky's light (diffuse and reflected, the clear coat's too) on the panels that face the cabin just ahead
    of the windscreen down by up to 0.75, fading forward over 0.9 m. Why: the game's sky map has no car in it, so the
    deck's ramp, which the seat sees nearly face on (N.V about 0.9) and which faces the windscreen and roof, mirrored the
    open sky behind the car and read white; a real one mirrors its own dark cabin. The sun's direct light is whole.
  - Tuned live on the start build's material (scratch `probe.mjs`): switching the environment's reflection off showed
    the white was the sky's light, not the base colour; the flop alone hardly moved Ultra (the ramp is not grazing);
    the cowl at 0.6-0.8 did.
- **Measured.** Silver pixels (over 150) in the band's rows, iPhone frame, wheel straight: Ultra median 205 to 170
  (p90 221 to 197), Retro 209 to 174 (p90 215 to 195); the guide's 169 (p90 209). (The rows include some road.)
- **Cost.** None: the same meshes and draw calls (the seat frames' calls and triangles are equal before and after:
  Retro 314 / 551,589 straight, Ultra 737 / 3,646,979 straight); the shader adds a few instructions to the hypercar's
  paint. Outside, the chase and hood frames are unchanged in calls and triangles too.
- **Outside.** The deck's spine shows faintly from the chase camera; otherwise the chase and hood cameras read as
  before (the sheet). The paint's flop applies outside too, where a panel is seen at a grazing angle.

## 3a. The Tempesta's white square at the left rear wheel (trailer seed 305)

Commit `6ab9a74a`. Sheet: `3-tempesta-wheel-flash-before-after.jpg` (capture frames 16, 18, 19, 20).

- **Reproduced** with the trailer's own capture (`tools/trailer/capture.mjs --shot=u5-drift --at=14,16,...,21`, Ultra,
  1920 x 1080, sunrise, seed 305) on the start build: frame 18 a small white block at the bottom of the left rear rim,
  frame 19 a hard white square about 100 px across with a glow round it. (The trailer counted frames 17-20 on its build;
  here 18-19 show it.)
- **Found** by holding the frame (no time step) and redrawing only the composer while hiding one part, or changing one
  term, at a time (scratch `capdiag.mjs`): the square goes with the left rear wheel's machined lip hidden, with the lip
  drawn without its anisotropy, or with the sun off; with the bloom off a bright streak of about 100 px is left. Hiding
  any other part, or a rougher clear coat on the lip, leaves it. So: the sun's glint in the lip, along the long
  anisotropic streak Ultra draws on it, ran far over the bloom's threshold, and the bloom's blur chain (whose kernels are
  cut off at about one sigma, so nearly flat) spread it into a square.
- **Fix** (`car-mats.ts` `machined`): the machined material's light is capped at 6 (linear, `GLINT_CAP`): a sun glint
  still blooms, as a soft glow; nothing under the cap changes. Every car's machined lips and faces share it.
- **Measured** (near-white pixels, 245 and over, in the wheel's box x 900-1250, y 560-830): frame 18 45 to 30, frame 19
  1,632 to 45; frames 14-21 otherwise 8-49 on both. The tail bar's sunlit glow (frames 20-21) is unchanged.
- **Cost.** None (a shader clamp; the same draw calls and triangles).
- **Check.** A new `render` check: every car's machined meshes carry the cap (and item 1's paint options on the
  hypercar's Glacier Silver only).

## 3b. The low beams' pool on Retro Low at night (every car, seat and chase)

Sheet: `3-beam-pool-retro-night-before-after.jpg` (all six cars from the seat; the GT, the hypercar and the Rovente from
the chase camera; Retro Low at night before and after, Ultra as it is beside them).

- **What the audit showed.** Ranked first outside: at night on Retro Low (the default) the beams' pool on the road was a
  flat grey cloud with a hard scalloped outline over the lanes ahead, on every car; from the seat it filled the lower
  third of the windscreen. Ultra's is a soft wash of about the same strength.
- **Found** (scratch `probe.mjs`, the pool's Retro shader swapped live on the start build): the Retro style's wedge
  (`render/style.ts` `glow`, freeway pass 2) cut the pool's strength with a hard step at the wedge's edge (0.75 of full
  strength by the bumper, falling to 0.2 by 10 m out), and what passed the cut started at a third of full strength:
  hence the hard outline. The two bright crescents just past the bonnet are not the pool: they are the beams themselves
  (the SpotLights, which the Retro style bands; with the beams off the pool stays and the crescents go).
- **Fix** (`render/style.ts`, the `pool` branch of `glow` only: Retro only, and only the beams' pool): the strength over
  the cut is ramped from nothing at the cut to full, then put in the same three dithered levels. The wedge keeps its
  shape and its full-strength middle; the outline dithers out. (Four variants were tried live; a dimmer one, 0.75 of the
  levels, and a wider one, the far cut at 0.15, read no better.) Not a world or environment file: it is the headlights'
  own pool, which freeway pass 2 put there.
- **Measured.** Luminance along one row through the pool from the seat (the GT, 8-pixel mean, every 30 px from the
  left edge): before `46 45 44 61 85 95 111`, after `46 45 44 46 61 77 101` toward the middle, which is `145 151 151 150`
  on both: the outline's jump is now a ramp. Calls and triangles are equal before and after in every frame (the sheet).
- **Cost.** None (the same mesh and shader, a different expression).
- **Left.** The beams' crescents: the Retro style bands the SpotLights' cone and reach (`style.ts` `LIGHTS_BEGIN`), and
  with the beams' decay of 1.2 the reach's banding takes everything past about 4.5 m from each lamp to nothing, so on
  Retro the beams light only the road just past the bonnet and none of the traffic. That is the style's lighting, shared
  with every spot and point light; see "What is left".

## 2a. The Rovente's bronze steering wheel on Retro Low (seat)

Sheet: `2-rovente-bronze-retro-before-after.jpg` (Retro Low by day, with Ultra beside it; Ultra by day, kept; Retro Low
at night). Before and after are single-car runs of the same helper on the builds either side of the change.

- **What the audit showed.** Ranked first inside: the Rovente's wheel (its polished bronze castings, bezel and blade)
  read cream-white from the seat on Retro Low, by day and by night (silvery lilac), where Ultra's reads bronze.
- **Found.** The Retro style draws polished metal (metalness over 0.8, roughness under 0.25) as chrome: a band of the
  sky and the ground added to its light, and a hard specular spot, both uncoloured (`render/style.ts` `RETRO_CHROME`,
  `RETRO_SPEC`). Right for chrome; wrong for bronze, whose reflections take the metal's own colour. A live probe of the
  Retro twin showed re-tinting toward the bronze's hue at the same brightness did nothing (the cream was over 1 in
  every channel and clipped); passing the light through the bronze's colour did it.
- **Fix** (`scarlatta-cabin.ts` `retroBronze`, on `polishedBronze` and `bladeBronze` only): a hook the Retro (toon)
  twin carries (the style keeps a material's own hook when it fits the toon shader) that multiplies the light by the
  bronze's colour, as a metal's reflection is (its F0). Ultra's physical material compiles without it (`#ifndef
  STANDARD`). The satin and brushed bronze are not polished, so the style already tints them; they are as they were.
- **Measured** (the pixels the change touched, sRGB medians): Retro day 230 210 206 to 239 150 107 (Ultra's same pixels
  133 76 42: Retro stays the brighter, flatter look, now bronze); Retro night 115 81 82 to 90 53 25. Ultra: of those
  45,418 pixels, 11 differ by over 30 (mean difference 3.8, the scene's own noise). Calls and triangles equal (Retro
  308 / 541,176, Ultra 724 / 3,677,805 by day; Retro 319 / 554,938 at night).
- **Cost.** None (one multiply in the twin's shader).
- **Check.** A new `render` check: the Rovente's polished bronze and blade carry the hook, the satin bronze none.
