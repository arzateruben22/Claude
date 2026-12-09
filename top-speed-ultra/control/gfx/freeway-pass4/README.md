# Freeway graphics, pass 4 (2026-12-07)

Owner, 2026-12-06: "And keep rendering freeways". Brief: `owner-refs/briefs/freeway-pass4-2026-12-06.md`. Branch
`claude/freeway-pass4`, cut from `claude/pursuit-one` at `84d5d93e`. Car bodies, paint, the cockpit, the garage, the
menu and the people are not touched. Everything is inside the existing pipeline: materials, uniforms, textures, which
objects a pass draws. No new pass.

The list, in order: the brief's items 1-3, then an audit on a phone (item 4). One repair round at most per item.

Frames are a phone's: 390x844 upright and 844x390 sideways, device pixel ratio 2, headless Chromium with SwiftShader,
the car placed with the `window.__game` hooks at pass 1-3's cameras (`scripts/`: pass 3's `lib.mjs` and `shoot.mjs`,
with Ultra's hour now snapped as Retro's was, so the environment map is made for that hour at once; `pairs.py` makes
the pairs, `diff.py` measures two frames' difference, `aoexp.mjs` is item 3's reach test, `wallscan.mjs` item 2's wall
scan; `pairs-item*.json` are the pair lists). Each build was frozen once (a copy of `dist`) and every frame shot from
the copy, in the same order on both builds of a pair, so the counts compare.

| Build | Is |
|-------|----|
| b0 | the start (`claude/pursuit-one` at `84d5d93e`) |
| b1 | + the environment map's night (item 1) = `bd11280a` |
| b2 | + item 2, first cut (clouds painted far to near) |
| b3 | + item 3 (the AO normal pass by distance) |
| b4 | + item 4, not verified (Retro's beam pool, Ultra's night sky; never shot, see item 4) |
| b5 | + item 2's repair (the clouds lit-wins with a shared base) |
| b6 | b5 without item 4 = the branch's final build (items 1-3) |

## What is in this folder

- `pair-<item>-<change>-<frame>.jpg`: each pair side by side, before left, each captioned with its build and that
  frame's draw calls and triangles (every pass of the main view, `Game.draw`'s count); some with an enlarged crop
  under them.
- `pairs-stats.json`: every pair's frames' counts, with the road chunks and tiles streamed in and the lamps lit.
- `aoexp-b3.json`: item 3's reach test, every reach's counts with and without the AO pass.
- `pass5-item4-wip.patch`: item 4's two fixes, written, not verified, not in the build.
- `scripts/` (`aopairs.py` turns the reach test into pairs; `belt.mjs`, `beltpng.py`, `beltsteps.py` make, show and
  measure the cloud belt).

## What changed

### 1. The environment map's ground at night (Ultra and the standard looks)

`src/game/env/Environment.ts` (`ENV_GROUND`, `ENV_GROUND_NIGHT`, `ENV_LAMP`, `envLamps`, `nightLights`, `apply`);
`src/game/Game.ts` turns `nightLights` on for the game's own environment only, so the garage, the menu and the other
pages keep their map.

- **Why.** The PMREM environment map is made from a small scene: the sky and a ground disc of 0x8a8070, unlit, the
  same tan at every hour. At night that tan lit everything from below: deck soffits and the sound walls warm brown,
  the cabin's headliner lit as if by day, the cars' lower panels a flat brown-red.
- **What.** The disc's colour follows the day, from a dark neutral grey at night (0x818181 x 0.1) to the old tan by
  day (`lerp` by `daylight`). Darkening it alone took the cars' paint near black at night (the Rovente's rear 26,8,8
  → 5-10): glossy paint reflects the map, and a black map has nothing in it. So the map's sky gets the street lamps'
  glints after dark: 28 small warm-white discs (1, 0.86, 0.66) x 6, 50 m out, in two rings at 12 and 30 degrees, faded
  in with the lamps' own night factor. One merged mesh in the environment scene only; the picture draws no more.
  Tried (`exp*` in the scratchpad): ground 0.1 with lamps at 0, 6, 10; the Rovente at 0, 8, 20, 50; ground 0.2 at
  20. 6 kept the paint's level and shape without a mirror-like sheen.
- **Measured** (b0 → b1, region means R,G,B).
  - Day and sunset unchanged: ultra-day, ultra-sunset, ultra-sunset-sideways, ultra-wall-sunset differ by a mean of
    1.2-1.3 levels, no pixel by more than 24 (the film grain).
  - Under a deck at night (ultra-night-wall): the soffit 41,35,28 → 16,15,14; the sound wall 51,37,22 → 31,23,14;
    the GT's rear 33,12,12 → 32,13,12, now with the paint's highlights along its shoulders.
  - The GT's cabin at night (ultra-night-seat): the headliner 21,18,14 → 3,3,3 (black at night, not lit tan); the
    wheel's lower rim 9,8,6 → 5,4,4; the hub 12,10,7 → 13,11,8; the dash unchanged.
  - Standard Low's cabin (std-night-seat): the roof 26,22,17 → 2,2,2; the rim 10,9,8 → 5,5,6.
  - The cars from behind at night (ultra-night, 270x200 px round each): the GT 29,10,11 → 25,10,10, the Rovente
    28,10,11 → 22,9,9, the OC Hypercar 39,33,38 → 45,39,42 (silver now, not cream); each with highlights on its
    shoulders and wings, and the Rovente's hood from the seat a saturated red (27,16,13 → 20,8,7), not brown.
  - The office tower (ultra-signs-night) 9,13,16 → 6,9,14: still a dim block with its lit windows, not black; the
    houses 28,25,23 → 26,23,22.
  - The road at night picks up the lamp glints: 14,16,19 → 22,22,24 (ultra-signs-night), 15,17,21 → 24,24,26 under
    the deck.
  - Retro Low has no environment map: its 14 frames b0 → b1 differ only where the cloud belt drifted with the clock.
- **Pairs.** `pair-1-env-night-*`: ultra-night (the GT), ultra-night-sideways, ultra-night-wall, ultra-signs-night
  (the tower), ultra-night-seat (the GT's cabin), the Rovente and the OC Hypercar chase and seat, std-night-traffic,
  std-night-seat, and ultra-sunset, ultra-sunset-sideways, ultra-wall-sunset, ultra-day (unchanged).
- **Cost.** None in the picture: every pair has the same calls and triangles on both builds (ultra-night 1,501 /
  7,129,055). The environment scene has one more mesh (28 discs, 336 triangles), drawn only when the map is remade.

### 2. Retro Low: the cloud bases, the oleander, a sound wall's end

**The cloud bases.** `src/game/render/style.ts` (`cumulusBelt`, the sky shader's lit-layer pick).

- **Why.** The belt is one texture of 26 cumulus, each a heap of discs on a flat base with a shaded band along it.
  Each texel took the brighter of every cloud on it, so where two clouds with bases a few texels apart overlapped, the
  higher one's shaded band was cut away by the lower one's lit body: the bases stepped and notched, sideways most. The
  shade was also worked out once for all 26 clouds, but the sky shows 9, 17 or 26 by the weather, so with fewer out a
  base could be missing a piece where a cloud that isn't showing had been lit.
- **What.** A cloud overlapping one whose base is less than 16 texels lower (about 2.6 degrees) comes down onto that
  base and takes its band, so the two share one flat base; a lit sliver of up to 5 texels left between two bands is
  shaded; and the texture holds the shade three times (red: all 26, green: the first 17, blue: the first 9), the
  shader reading the one for as many as show. The same clouds (the generator's draws are unchanged).
- **First cut, rejected (b2).** Painting the clouds far to near, each base over what was behind it, drew the higher
  clouds' bases as long slabs across the lower ones' lit bodies, by day and at sunset (`pair-2-clouds-first-cut-*`).
  The repair (b5) keeps lit-wins and the shared base.
- **Measured.** On the texture (`belt.mjs`, `beltsteps.py`: a shaded run's bottom moving 1-15 texels from one
  column to the next with cloud on both; the clouds' rounded ends make about 50 of these in any version): all 26
  clouds out 105 → 50, 17 out 74 → 50, 9 out 59 → 53 (the first cut 58, 51, 50, but with its slabs). In the frames:
  sky-sunset-sideways' middle cloud had its base broken into three steps and two gaps; at b5 one base runs under the
  whole cloud, as under the left and right ones. Where two clouds' bases are 16 texels or more apart, both still
  show, one above the other (ramp-sideways, left).
- **Pairs.** `pair-2-clouds-*` (b1 → b5): sky-sunset-sideways (with the sky enlarged), ramp-sideways, interchange,
  road-paint, signs, sky-sunset. The belt drifts with the clock, so each pair's clouds sit a few texels apart. b5 had
  item 4 in it, which acts only after dark and was backed out (b6); by day and at sunset b1 → b5 differ only in the
  clouds and item 2's walls and oleander (the range at sunset is the same to the level, 102,96,113).
- **Cost.** None: the same texture size and one more texture read only where cloud shows.

**The oleander.** `src/game/road/props.ts` (`mats.shrub`, `SHRUB_RETRO`), `src/game/world/Terrain.ts`,
`src/game/render/style.ts` (`userData.retroAlbedo`).

- **Why.** The roadside oleanders used the trees' foliage material; on Retro Low the toon's shade lift on a low bush
  lit mostly from above made the trees' dark green a light, bright green (88,122,76 on screen).
- **What.** The shrubs have their own copy of the foliage material, and on Retro Low only it carries an albedo of 0.4
  (a tint the Stylizer applies and keeps through its syncs). The realistic looks draw it as before.
- **Measured** (ramp-sideways, the green texels of the bush): 88,122,76 → 66,84,60; the nearby tree's canopy
  69,103,60 (unchanged). The flowers' pink is darkened with it (the same vertex colours).
- **Pair.** `pair-2-oleander-ramp-sideways` (b1 → b2, with a 4x crop).
- **Cost.** None: the shrubs were already their own instanced mesh; ramp-sideways 554 calls before and after (+48
  triangles, the wall caps).

**The sound wall's end inside a deck.** `src/game/world/Roads.ts` (the wall's `under` test, end caps).

- **Why.** A sound wall gives way to a Jersey barrier where another road passes over it lower than its top. The test
  looked for a road 0.9 to 5.5 m over the wall's foot; but a deck is 1.5 m deep at the wall's line (it is thinned
  only over travel lanes), so a road 5.5 to 6.2 m up still hung its soffit into the wall's 4.7 m top. The I-405 North
  wall at the wall camera started inside the deck of a road 5.7 m over it, as a thick slab. Its end was also open: a
  hollow shell, face and back 0.6 m apart.
- **Scan** (`wallscan.mjs` on b0, every main road's right-hand wall rows, 324,946): 83 rows had a road 0.9-5.5 m over
  them (already a Jersey), 135 had one 5.5-6.4 m over them (the new test's); street bridges never come lower than
  4.8 m over a wall's foot with their girders (5 rows, the Via California bridge on I-5 South), so they need no test.
- **What.** The test reaches 6.4 m, and every sound-wall piece's two ends are capped across its profile.
- **Measured.** At the wall camera the wall now ends at the deck's edge with a capped end, and a Jersey barrier
  runs under the deck; the house behind it shows. The same at sunset and on Ultra.
- **Pairs.** `pair-2-wall-wall` (with a crop), `pair-2-wall-wall-sunset`, `pair-2-wall-ultra-wall` (b1 → b2).
- **Cost.** Retro wall 467 → 469 calls, 883,355 → 883,481 triangles (where a wall gives way to a barrier it is cut
  into more pieces, each its own mesh); wall-sunset 483 → 485, +150; Ultra 1,999 → 2,003, +360 (its shadow and AO passes draw the piece too). The
  caps are a fan across the wall's profile at each piece's two ends.

### 3. Ultra's AO normal pass by distance

`src/game/Game.ts` (`aoFar`, `aoTrafficNear`, the GTAO pass's `overrideVisibility`/`restoreVisibility`),
`src/game/traffic/Traffic.ts` (`render`'s near-first order, `aoNear`).

- **Why.** GTAO draws the scene a second time into its normal and depth targets. Pass 3 took the range, the cloud
  dome and the added light out of it; everything else was still drawn there, to the horizon, though the occlusion
  reaches a quarter of a metre and is a pixel or two wide past a couple of hundred metres.
- **What.** The normal pass also leaves out every mesh whose bounds lie wholly beyond `aoFar` (200 m) of the camera
  (the far road chunks, terrain tiles with their houses and trees), and draws only the traffic within `aoTrafficNear`
  (60 m) of your car: each frame `Traffic.render` puts those instances first in each class, and `aoNear` trims the
  instance counts for the pass and puts them back after (three skips a draw with no instances). The picture draws
  everything as before.
- **Measured** (`aoexp.mjs` on b3: each frame shot with the pass drawing everything, at four reaches, and the
  everything frame again; then each with the AO pass off, so the pass's own cost is the difference). AO pass calls /
  triangles, then the whole frame:

  | Frame | Everything | 200 m / 60 m (kept) | Frame calls | Frame triangles |
  |-------|------------|---------------------|-------------|-----------------|
  | ultra-day | 1,241 / 3,326,846 | 265 / 829,852 | 2,517 → 1,541 (−39%) | 7,191,629 → 4,694,635 (−35%) |
  | ultra-day-sideways | 1,819 / 3,749,282 | 266 / 829,246 | 3,673 → 2,120 (−42%) | 8,036,501 → 5,116,465 (−36%) |
  | ultra-traffic-day (heavy) | 719 / 3,226,740 | 263 / 1,014,914 | 1,473 → 1,017 (−31%) | 6,968,009 → 4,756,183 (−32%) |
  | ultra-night (heavy) | 731 / 3,291,500 | 269 / 1,054,422 | 1,501 → 1,039 (−31%) | 7,129,927 → 4,892,849 (−31%) |

  The pass itself: −63% to −85% of its calls, −68% to −78% of its triangles. b2 (no item 3), ultra-day in its own
  session: 2,517 / 7,191,629, AO pass 1,241 / 3,326,846, the same as b3's "everything".
- **The picture** (`diff.py`, each reach against the everything frame; the everything frame shot twice gives the
  floor: film grain and the AO's noise, mean 0.4-1.4, no pixel past 7): at 200/60, 0.099% (ultra-day), 0.187%
  (sideways), 0.060% (traffic-day), 0.022% (night) of pixels differ by more than 8 levels, none by more than 24.
  They lie along the far horizon line and on the traffic past 60 m: those lose an AO darkening too faint to see at
  that size. 300/60 is about the same picture for 12-43 more calls; 150/60 and 100/40 start to show on the traffic day
  frame (0.25%, 0.30% over 8). So 200/60.
- **Pairs.** `pair-3-ao-reach-*` (b3 everything → b3 at 200/60; ultra-day with the far road enlarged).
- **Cost.** Lower, as above. A bounding-sphere test per visible mesh per frame on the CPU (the scene's traverse was
  already there).

### 4. The audit on a phone (ranked; the fixes not shipped)

The pass was wrapped up before item 4's frames were shot (the coordinator, 2026-12-07 ~6:05 AM PT: another pass
starts). Its first two fixes were written and built (b4) but never put through before/after frames, so they are not
in the final build: they are in `pass5-item4-wip.patch` (applies to this branch's `src/`) for pass 5 to verify.

Ranked from the frames of items 1-3 (b0/b1 Retro Low's 14 and Ultra's 15, phone upright and sideways, day, sunset,
night), worst first:

1. **Retro Low at night: the beams' pool.** It stands on the night road as a grey dithered puff with a hard
   bell-shaped outline (what shows jumps from nothing to half the dither's dots at the cut), not as light falling off.
   WIP: the cut eased over 0.3 of the falloff so the dither thins to nothing there (`style.ts`, the `pool` bands).
2. **Ultra and standard at night: the sky.** Black down to the range (0,0,0), the range the haze's navy (about
   2,4,12 on Ultra), lighter than the sky over it, and the cloud deck a dark lid (about 30) over the city with the
   ridge line for its torn lower edge. WIP: a glow of the haze's colour low in the visible sky as the lamps come on
   (1.4x the haze, gone by 24 degrees up), and the range at half its colour at night, a silhouette against it
   (`Environment.ts`, `skyGlow`, `NIGHT_GLOW`, `RANGE_NIGHT`; the game's sky only).
3. **Retro Low: the cloud bases** (done, item 2).
4. **Ultra by day: the range** reads flat, one tone from foot to ridge. Not started.
5. **Roadside: the oleander** (done, item 2).
6. **Barriers and walls: the wall's end in a deck** (done, item 2). Otherwise the walls, Jerseys and their ends read.
7. **Road surface and markings up close** (road-paint, road-paint-sideways, enlarged): the wheel-path streaks and
   joints read; the dashes are crisp. Nothing worth a change found.
8. **Interchanges and signs** (interchange, overpass, ramp, signs, night-signs): the decks, piers and gantries read,
   and the signs are legible at the sign camera; at night (Ultra) the soffits were tan-lit (done, item 1).

## Tests

`GAME_HTML=<frozen copy>/top-speed-ultra.html node tests/regression.mjs --only=boot,render,perf,pursuit`, one browser
at a time:

| Build | Result |
|-------|--------|
| b0 (the start, `84d5d93e`) | **75/76** (boot 18/18, pursuit 9/9, render 26/27, perf 22/22). Failed: "OC Hypercar: no cabin on its skin at the front (the owner's q-front-left camera)": 1 px outside the glass (3,004 seen, 480x270), on the untouched start build |
| b6 (the final, source at `f44dd23c`) | **76/76** (boot 18/18, pursuit 9/9, render 27/27, perf 22/22). The hypercar check passes here: 2,996 cabin px all through the glass, 0 on the skin. It turns on a single pixel (b0: 1 of 3,004); this pass does not touch the car's model or materials |

`dist/artifact.html` of the final build has exactly one `data-build="owner-test"`.

## What looks worse, and what is left

Looks worse, or traded:

- **Item 1, the cabins at night are darker where the tan ground lit them**: the headliner and roof go black (GT
  21,18,14 → 3,3,3; standard Low's roof 26,22,17 → 2,2,2) and the wheel's lower rim drops (9 → 5). The dash, the
  gauges, the hub and the hands are unchanged; the hood reads better. A fill light in the cabin is the cockpit's,
  outside this pass's limits.
- **Item 1, the Rovente's rear diffuser** (the grey panel under its tail lamps) was lit grey by the tan ground and is
  now dark; the car's average from behind drops (28,10,11 → 22,9,9) while its body reads rounder with highlights.
- **Item 1, the lamp glints are everywhere at night**, also on roads with no street lamps: the environment map is one
  for the whole scene. The road picks up 8 levels (14,16,19 → 22,22,24). A map that knows the lamps near the car
  would be a new system.
- **Item 2, the oleander's pink flowers** darken with its leaves (one vertex-colour material).
- **Item 2, stacked clouds**: where two clouds' bases are 16 texels or more apart both bases still show.

Left for pass 5:

1. Item 4's fixes 1 and 2, written but not verified: `pass5-item4-wip.patch` (Retro's beam pool edge; the night
   sky's glow and the darker range on Ultra and standard). Shoot b(final) and b(final + patch): Retro night-traffic,
   night-signs, night-sideways, night-traffic-sideways; standard night-traffic, night-sideways; Ultra ultra-sunset,
   ultra-night-wall, ultra-signs-night, ultra-night, ultra-night-seat (`scripts/shoot.mjs`, both builds, the same
   order). Check the sunset frames too: the glow and the range follow the lamps' night factor.
2. The audit's 4: Ultra's range by day, one flat tone.
3. Pass 3's own left items not touched here (see `../freeway-pass3/README.md`).
