# The car graphics pass, outside and inside (2026-12-07 PT)

Status: done (about 4:25 AM PT). Ranked results below; what is left at the end.

Brief: `owner-refs/briefs/cars-graphics-pass-2026-12-07.md` (items 1-4 and the ~1:55 AM note on the Tempesta's rear
wheel). Method: `owner-refs/briefs/graphics-passes-2026-12-01.md`. Branch `claude/cars-pass`, cut from
`claude/pursuit-one` at `c3c56061`. Cars and cabins only (the car files in `src/preview/`, and in `render/style.ts`
the Retro branch for the headlights' own pool, item 3b); the freeway, roads, terrain, sky and environment
(`src/game/world/`, `src/game/env/`) are freeway pass 4's and were not touched. No car drives differently; the store's
cars and paints are as sold; the menu, the garage stage's layout, the people and the blocky driving hands are as they
were.

Frames: phone 390 x 844 at DPR 2 (the seat helper `control/gfx/sunday-hyper/frames.mjs`: Free Drive on the I-405
North, 45 % along, 90 mph, traffic reseeded 405, the world held), Retro Low first, then Ultra. Every pair is the same
camera on the build before the change and the build after it (item 1 and 3a: the start build `c3c56061`). Calls and
triangles are the game's own `stats` for that frame (`renderer.info`).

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

Commit `d927118e`. Sheet: `3-beam-pool-retro-night-before-after.jpg` (all six cars from the seat; the GT, the hypercar and the Rovente from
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

Commit `242cdfd0`. Sheet: `2-rovente-bronze-retro-before-after.jpg` (Retro Low by day, with Ultra beside it; Ultra by day, kept; Retro Low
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

## The audit, ranked (items 2 and 3)

All six cars from the seat (wheel straight) and the chase camera, Retro Low and Ultra, by day and at night (scratch
`audit.mjs`, a copy of the seat helper that takes every car and the time of day), then at sunset and in landscape on
the final build. Worst first; what was done.

Inside, from the seat (item 2):
1. The Rovente's polished bronze wheel cream-white on Retro Low: **fixed** (2a).
2. The Folata's wheel: its lower spoke is a bare light-grey block (brushed aluminium, 58 x 70 mm, the side spokes'
   material, with nothing on it but a 3 mm inlay), flat in both looks. **Not changed**: the owner's direction keeps the
   Folata's and the Vela E's wheels as they are (the sport wheel's entry in the progress log); a candidate for the
   owner's eye.
3. The OC Hypercar's hood: item 1.
4. The Rossini cabins (GT, Folata, Tempesta) read dark and plain by day: their black trim, by design. The Vela E's and
   the hypercar's read well; the Rovente's oxblood and bronze read well on Ultra and now on Retro.

Outside, from the chase and hood cameras (item 3):
1. The beams' pool on Retro Low at night, a hard-edged grey cloud on every car: **fixed** (3b).
2. The Tempesta's white square at its left rear wheel (the trailer's seed 305): **fixed** (3a).
3. The beams' two crescents just past the bonnet on Retro Low at night: **left** (the style's light banding; below).
4. By day all six read well on both looks: paint, clear coat, glass, wheels, tail lamps. At night the tail, brake and
   signal lamps read on both looks (the GT's, Folata's and Tempesta's red bars, the Vela E's slim bar, the hypercar's
   blue and red, the Rovente's chevrons).
5. At sunset into the sun on Ultra the lens flare's rings sit over the car from the chase camera and over the wheel
   from the seat (the camera's flare, not the cars'); the cars' backlit edges bloom soft, with no hard square (the
   glint cap holds).

## 4. The night look, as things stand (to recheck after freeway pass 4)

Sheet: `4-night-sunset-as-it-stands.jpg` (the six cars from the seat and the chase camera at night and at sunset, both
looks, as the final build draws them). Freeway pass 4's item 1 (the environment map's tan ground darkened at night) has
not landed on this branch, so this is the before for that recheck.

- **Ultra at night now:** the cabins' pillars, roof lining and windscreen frame read a warm tan-grey from the seat (the
  GT, Folata, Tempesta and Vela E most: the env map's tan ground lights them), and the hypercar's silver hood and the
  Rovente's red hood read pale. The cars' bodies from the chase camera read warm (the white Vela E light grey).
- **Retro Low at night now:** the cabins read dark with the arms lit, the hood bands read, the pool is the soft wedge
  (3b) with the beams' crescents in it.
- **Recheck when freeway pass 4 lands** (Retro Low first, then Ultra; the same helper, `--time=night`):
  - that the dark cabins on Ultra still show the dash's shapes and the arms (the gauges and screens are lit; the
    trim and the arms take the env map's light);
  - the hypercar's hood from the seat: the cowl (item 1) takes the sky's light down by up to 0.75 by the windscreen,
    so with a darker ground the deck may go too dark against the road; ease `paintFinish.cowl[2]` if so;
  - the paint from the chase camera: with no warm ground under it, a dark paint (the Folata's blue, the GT's red) may
    lose its shape; the clear coat's reflection of the street lamps should carry it;
  - the Retro chrome band (`style.ts` `RETRO_CHROME`, `uRetroSky` / `uRetroGround`) if pass 4 drives those from the
    env map: chrome trim on every car and the Rovente's bronze (2a) take it;
  - the beams' pool against a darker road (it is added light: its contrast grows as the road darkens).
- The Rovente's bronze mirrors its own cabin picture (`scarlatta-cabin.ts` `cabinEnv`), not the world's, so pass 4
  does not change it on Ultra.

Phone landscape (844 x 390 @2x, `4-landscape-day-night.jpg`: the hypercar, the Rovente and the GT from the seat and
the chase camera, both looks, by day and at night, final build): the hood band, the vents' mesh, the bronze and the
pool read as in portrait; the wheel's lower half sits behind the steering and pedal controls, as it did. Nothing new.

## What is left, or worse

- **Nothing reads worse** in the frames taken (every pair; sunset and landscape on the final build). Calls and
  triangles are unchanged in every pair.
- **The beams on Retro Low** (outside, night): the style bands the SpotLights' reach (`style.ts` `LIGHTS_BEGIN`,
  `retroBand` of the distance term). With the beams' physical fall-off (decay 1.2, intensity 70) the reach is under
  one band past about 4.5 m from the lamp, so on Retro the beams draw two crescents on the road just past the bonnet
  and light none of the traffic or the walls. Options for whoever owns the style: band the reach relative to the
  light's level at, say, 20 m (a per-light uniform), or band the product of reach and intensity; car-side, a narrower
  cone (0.12 rad) would keep the near road outside it on both looks but changes Ultra's beams. Not done here: it is the
  style's lighting for every spot and point light.
- **The OC Hypercar's hood from the seat** (item 1): the band's median now matches the guide's (Ultra 170, the guide
  169), but the guide's highlights are brighter (p90 209 against 197: more contrast, a crisper spine), and the spine
  reads gently. A stronger spine changes the outside hood, which the brief keeps; no repair round was spent on it.
- **The Folata's lower spoke** (a bare light-grey block): kept, by the owner's direction on its wheel; for the owner.
- **The night look** (item 4): recheck after freeway pass 4 lands (the list above).
- **Two timing-sensitive checks** each failed once on the final build and passed on a rerun (the tests below).

## Tests

`GAME_HTML=<frozen build>/top-speed-ultra.html node tests/regression.mjs`, each build built with `npm run build` and its
`dist` copied to scratch. The final build is the code at `242cdfd0` (the commits after it are notes and sheets).

| Run | Start build (`c3c56061`) | Final build |
| --- | --- | --- |
| `--only=boot,render,scarlatta,cast-seat,cast-seat-phone` | 64/64 | 65/66 (the two new checks pass) |
| `--only=phone "--check=sleeves\|forearms\|steering wheel centre"` | 5/5 | 5/5 |
| `--only=phone "--check=hood from the seat"` (the iPhone hood check) | 2/2 | 2/2 |

- The final build's one failure: "the Founder Edition's lights wake on the start line": its first sampled frame was
  already 0.48 of the way into the sweep, where the check wants under 0.3 (the sweep itself ran 0.48 to 1.09 and then
  steady). Rerun on the same build with the check that runs before it (`--only=render "--check=presets rebuild
  mid-drive|lights wake on the start line"`): 3/3, the sweep sampled from dark (0.06, 0.52, 1.07). It also passed in an
  earlier `--only=render` run on the same build, and on the start build. Nothing in this pass touches the lamps.
- That earlier `--only=render` run on the same build was 28/29: "turn signals are calculated" saw no flash on its lane
  change right; it passed on a rerun after the two new checks (3 flashes) and in the final run above. It drives through
  live traffic.
