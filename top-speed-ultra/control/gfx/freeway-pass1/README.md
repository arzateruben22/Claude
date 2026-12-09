# Freeway graphics, pass 1 (2026-12-01)

Owner: "And also rendering freeway graphics now too and overall graphics for the game". Branch `claude/freeway-gfx`.
Everything here is inside the existing render pipeline: materials, textures drawn in code, geometry detail, sky and
light tuning. No new pass, no new LOD or streaming. Map data is untouched.

Frames are a phone's: 390x844 upright and 844x390 sideways, device pixel ratio 2, headless Chromium with SwiftShader,
the car placed by `window.__game` hooks on the I-405 North (and the I-5 North for the elevated frame).

## What is in this folder

- `gfx-compare.jpg`: every Retro Low before/after pair side by side, labelled.
- `before-<item>.jpg`, `after-<item>.jpg`: the pairs, same camera, same traffic seed. "Before" is the build at
  `fc8c823` (claude/pursuit-one when this branch was cut); "after" is this branch's build.
- `gfx-realistic.jpg` and `after-std-*.jpg`: the realistic sky, clouds, road and night light. **These are not
  same-camera pairs**: the left frame is Ultra before (an audit frame), the right is standard Low after. See "Not
  proven" below.
- `audit-retro-upright.jpg`, `audit-retro-sideways.jpg`, `audit-ultra.jpg`, `audit-ultra-sideways.jpg`: the audit's
  38 frames as contact sheets (all "before").
- `audit-stats.json`, `pairs-stats.json`: draw calls and triangles per frame.

The full-size PNGs were delivered to the session's scratchpad (`gfx/out/`); these are JPEG copies.

## The audit, ranked (all frames taken before any change)

| # | What | Where | How hard | State |
|---|------|-------|----------|-------|
| 1 | Retro Low sky: four hard blue arcs, cloud blobs dripping from the top of an upright phone, one flat range | `src/game/render/style.ts` (RetroSky) | medium | fixed |
| 2 | Road: Retro Low a flat grey under a dark slab grid with dither speckle; Ultra moire from the tining grooves | `src/game/textures.ts` `pcc()`, `style.ts` map chunk | medium | fixed |
| 3 | Lane paint: four 11 cm dots per 14.6 m read as nothing at speed; thin edge lines | `src/game/world/Roads.ts` `markings()` | easy | fixed |
| 4 | Street bridges: one flat box; no shade on the road past the shadow map's 24 m reach, so a bridge ahead floats | `Roads.ts` `buildOverpass()` | medium | fixed |
| 5 | Realistic sky (Ultra): clear day washed pale grey, cloud deck invisible or streaked, mountains dark slate cut-outs | `src/game/env/Environment.ts` | medium | fixed, shown on standard Low only |
| 6 | Night: traffic lamps are 2-pixel quads with no glow; light standards light nothing | `src/game/traffic/carModels.ts`, `Traffic.ts`, `Roads.ts` | medium | fixed |
| 7 | Barriers: sound wall a flat tan sheet, Jersey barrier flat grey | `textures.ts` `blockWall()`, `Roads.ts` barrier uv | easy | fixed |
| 8 | Signs and sign bridges: flat plates on a thin truss, unlit at night | `Roads.ts` signs, `src/game/road/props.ts` | medium | not done |
| 9 | The player's headlight pool on Retro Low is a stepped blob that overlaps the car | `textures.ts` `beamPool()`, `style.ts` | medium | not done |
| 10 | Retro Low at night: unlit things (trucks, houses) read bright | `style.ts` (toon lighting) | medium | not done |
| 11 | Reds read pink by day on the realistic looks (pale sky in the clearcoat) | car paint, `src/preview/car-shape.ts` | off limits this pass | not done |
| 12 | Ultra's cost: 2,550 draw calls and 7.8 M triangles on the open straight (3,696 sideways) | scene-wide | architecture | proposal only |

## What changed

1. **Road surface.** `textures.ts` `pcc()`: tining grooves removed from colour and height (the moire), slab joints
   thinner, wheel paths a little darker. `style.ts`: a `RETRO_ROAD` branch draws the lanes in two flat tones (wheel
   paths over the slab) with the joints as thin lines; `Roads.ts` flags the concrete and asphalt for it
   (`userData.retroRoad`). Pairs: `road-paint`, `road-paint-sideways`.
2. **Lane paint.** `Roads.ts` `markings()`: one painted 3.66 m x 0.13 m dash per 14.63 m with its reflector, where
   four dots were; edge lines 0.18 m (yellow) and 0.2 m (white). Pairs: `road-paint`, `barrier`, `interchange`.
3. **Barriers.** `textures.ts`: `blockWall()` repainted (cast pilasters, coursing, cap, darker foot; `WALL_TILE`),
   new `jersey()` (scuffed foot, break line, form joints; `JERSEY_TILE`). `Roads.ts`: barrier uv by height, the Jersey
   barrier's own material. Pairs: `road-paint-sideways`, `barrier`, `wall`.
4. **Street bridges.** `Roads.ts` `buildOverpass()`: slab on girders, fascia beams, parapets with a lip, a fence,
   bent caps on the columns (deck depth unchanged at 1.6 m, so clearances are as they were); and a shade strip on each
   road that passes under it (material `shade`, fades at night). Pairs: `overpass`, `interchange`, `wall`.
5. **Retro Low sky.** `style.ts` RetroSky: nine bands with dithered edges, a cumulus belt with a lit top and shaded
   base, a far range, dusk and night cloud colours. The realistic cloud deck is hidden while Retro shows (one draw call
   back). Pairs: every day frame, `sky-sunset`, `night-sideways`.
6. **Realistic sky.** `Environment.ts`: the visible clear-day sky a fifth darker and a third more saturated
   (`skySat`; the sky that lights the scene is unchanged); the cloud deck takes the uv of a level plane overhead so
   the cumulus closes up toward the horizon (`textures.ts` `cloudField()`), peach when the sun is low; the mountain
   ring has a haze gradient. Frames: `after-std-road-paint`, `after-std-sky-sunset`, `after-std-night-traffic`,
   `after-std-seat-day`, `after-std-interchange`, `after-std-road-paint-sideways`.
7. **Night.** `carModels.ts` `lights()`: a glow fan round each traffic lamp, in the same instanced meshes;
   `Traffic.ts`: the lamp material blends premultiplied and scales the glow by `uLampNight`. `Roads.ts`: one instanced
   mesh `lamp-glow` for every light standard (a pool on the lanes, 13 m x 22 m along the road's grade, and a glow at
   the head), hidden by day. `Game.ts` `weatherTick` calls `roads.setNight` and `traffic.setNight`. Pairs:
   `night-traffic`, `night-seat`, `night-sideways`.

## Frame cost (Retro Low, whole frame, same pose and traffic seed)

| Pair | Draw calls before → after | Triangles before → after |
|------|---------------------------|--------------------------|
| road-paint | 522 → 522 | 1,373,727 → 1,374,793 (+0.08%) |
| overpass | 456 → 456 | 1,241,155 → 1,242,525 (+0.11%) |
| signs | 641 → 641 | 1,145,301 → 1,142,759 (−0.22%) |
| seat-day | 411 → 410 | 1,249,657 → 1,249,729 (+0.01%) |
| sky-sunset | 405 → 404 | 876,683 → 874,315 (−0.27%) |
| night-traffic | 453 → 454 | 1,279,525 → 1,292,141 (+0.99%) |
| night-seat | 415 → 416 | 1,251,349 → 1,264,413 (+1.04%) |
| road-paint-sideways | 636 → 636 | 1,457,085 → 1,456,071 (−0.07%) |
| barrier | 632 → 632 | 1,456,163 → 1,455,397 (−0.05%) |
| interchange | 646 → 646 | 1,175,441 → 1,173,243 (−0.19%) |
| wall | 473 → 473 | 909,181 → 907,781 (−0.15%) |
| night-sideways | 645 → 647 | 1,459,895 → 1,480,609 (+1.42%) |

By day the count is level or one lower (the hidden cloud deck pays for a bridge's shade strip; one dash has fewer
triangles than four dots). At night it is one or two calls and 1.0 to 1.4% of triangles higher: the lamp-glow mesh
(56 to 97 lamps in these frames) and the glow fans on traffic lamps. I did not trace the second extra call in
`night-sideways`.

## Tests

On a frozen copy of the merged build (`GAME_HTML`), `npm test -- --only=boot,render`:

`42/42 passed` (boot and render, every check, including both "no road structure inside the travel lanes" checks and
"Retro style on Low"). Nothing wider was run on the final build.

`npx tsc --noEmit` passes on both configs; `npm run build` passes with one `data-build="owner-test"` mark.

The suite caught one real defect in this work: the first shade strips sat 5 to 13 cm up in the lanes across a sag,
and a ramp settling onto a freeway laid a second strip up to 1.3 m over the freeway ("no road structure inside the
travel lanes", 37 spots). Fixed in the second commit; the check was not changed.

## Tried and dropped

- Shade strip as seven rows across the bridge's width: cut across sags (above). Now a row at each of the road's own
  rows and a column a lane wide, only where that road's surface is drawn.
- Lamp pool as a 4.6 m x 6.6 m patch under the head: it fell on the shoulder and could hardly be seen. Now thrown
  onto the lanes.
- Realistic clouds by lowering the old dome and raising its opacity: a white streak pointing at the zenith. Replaced
  by the level cloud field.

## Not proven, and what looks worse

- **No Ultra after-frames.** The work was wrapped up before the Ultra set was rendered (Ultra boots in about 8
  minutes here and takes 2 minutes a frame). The realistic changes are shown on standard Low, which shares the sky,
  clouds, road textures and night light but not Ultra's shadows and post-processing. Ultra's cost after the change
  was not measured.
- **The `after-std-*` frames are from the build one commit earlier** (before the shade strip's rows changed).
- **The phone and perf groups were not run** on the final build. One earlier run of all four groups (before the last
  merge) lost its browser part-way through the render group, so it gave no phone or perf result either.
- The light standards' head glow reads as a round disc, a little moon-like on Retro Low at night.
- Retro Low's night clouds are dark flat-bottomed blocks along the horizon.
- On the realistic looks at sunset the mountains are pale lilac where they were a dark silhouette; arguable.
- Lamp pools exist only where light standards stand (the right-hand wall sections), and they do not light cars or
  walls.

## Proposals not built (new architecture)

- **Far shadows** for bridges, walls and gantries (a second, long-range shadow cascade): the shade strip is a
  stand-in. Gain: real shadows past 24 m. Cost: one more shadow pass, the biggest single cost on a phone.
- **A light pass for street lamps** (clustered lights or a light cookie) so lamps light cars and walls, not just a
  decal on the road. Cost: a new pass or a per-material light loop.
- **Batching and distant stand-ins for Ultra**: 2,550 to 3,696 draw calls per frame in the audit. Merging static
  roadside props per chunk and a far level of detail would cut that; it changes the streaming budget.
- **A sky and cloud system with real lighting** (a sky lookup table and lit cloud layer) in place of the tuned
  Preetham sky and one textured dome.
