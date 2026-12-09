# Freeway graphics, pass 3 (2026-12-02)

Owner: "okay keep rednderign freeway graphics and cars, etc." Branch `claude/freeway-gfx-3`, cut from
`claude/pursuit-one` at `1dbb18d`. Cars (bodies, paint, the player's car, the garage), the people and the sports bar
were another agent's this pass and are not touched here. Everything is inside the existing pipeline: which objects one
pass draws, materials, uniforms and vertex colours. No new pass, no new LOD, no streaming change.

The list, in order: pass 2's "looks worse" and "left" items (`../freeway-pass2/README.md`), then an audit on a phone.
Seven changes were made and verified; the work stopped there.

Frames are a phone's: 390x844 upright and 844x390 sideways, device pixel ratio 2, headless Chromium with SwiftShader,
the car placed with the `window.__game` hooks at pass 1 and 2's own cameras (`scripts/`: pass 2's `lib.mjs` and
`shoot.mjs` with the weather and an exit ramp added; `export.py` makes the JPEGs, `sheet.py` and `spec.json` the
sheet). Retro Low unless the label says otherwise. Each build was frozen once and every frame shot from the copy:

| Build | Is | Commit |
|-------|----|--------|
| b0 | the start (`claude/pursuit-one`) | `1dbb18d` |
| b1 | + the lamp glow in one pass (item 4) | `dad4b2b` |
| b2 | + the lamps' flare (item 2) | `ddec5db` |
| b4 | + Ultra's AO leaves out the range and added light (item 1), + Retro night road at 0.7 (item 3, first cut) | `3aeb359` + first cut |
| b5 | item 3 at 0.9 | `ffcab2e` |
| b6 | + houses and offices a fifth of the environment map at night (item 5) | `f737f06` |
| b7 | + Retro Low's sky in rain and fog (audit 1) | `2176c37` |
| b8 | + the oleanders (audit 2), + offices keep half (item 5) | `b36976f`, `1727d0a` (= the branch's final build) |

**The order of frames matters for the counts.** A frame's draw calls and triangles depend on what has streamed in,
which depends on the frames shot before it in the same session (b6's ultra-signs-night, its session's only frame:
405 road chunks and 129 tiles, 2,518 calls and 10,425,491 triangles; b4's, the session's fourth: 403 and 124, 2,310
and 8,702,577). Every pair below compares frames shot in the same order; where a pair could not, it says so.

## What is in this folder

- `gfx-compare.jpg`: every pair side by side, labelled with the item number, with zoomed crops.
- `before-<change>-<frame>.jpg`, `after-<change>-<frame>.jpg`: the pairs (change = `range`, `single-pass`, `flare`,
  `road-night`, `houses`, `weather`, `shrub`).
- `pairs-stats.json`: every frame's draw calls and triangles (`calls`/`tris`: every pass of the main view,
  `Game.draw`'s count) with the build, the road chunks and tiles streamed in, and the lamps lit.
- `scripts/`.

## What changed

### 1. Ultra's far range: the AO left it near black (pass 2's "looks worse")

`src/game/Game.ts` (`applyQuality`, the GTAO pass's `overrideVisibility`/`restoreVisibility`).

- **Traced.** One Ultra frame at sunset (b0, the horizon spot, DPR 1, no traffic), one pass off at a time; the range
  at three points: all passes 43,39,42 / 37,33,38 / 34,30,35; GTAO off 109,100,112 / 104,96,109 / 101,94,105; bloom
  off 33,29,36 / 32,29,35 / 33,30,35; grade off 43,39,42 / 37,33,38 / 34,31,36 (standard Low in pass 2: 103,95,110).
  So the ambient occlusion: the mountain ring has no normal attribute, GTAO's normal pass drew it anyway, its AO came
  out near full and the blend (0.75) took most of its light, by day too. That is why Ultra's range was much darker
  than standard Low's at every hour: Low has no AO.
- **The same cause, a second fault:** pass 2's "hard straight edge across the road just ahead of the car" on Ultra at
  night was the beams' pool (an added-light decal on the road, no normals) drawn into the same normal pass: it took
  the light out of the road under it.
- **What.** The AO's normal pass now leaves out, besides points and lines (as before), the range, the cloud dome and
  every mesh that is added light (see-through, writing no depth, not blended as a surface: the lamp glow and pools,
  the traffic's lamp meshes, the beams' pool). The main picture draws them as before. Nothing else changes: the range's
  colour is pass 2's (`DUSK_RANGE` at sunset), now seen as standard Low sees it.
- **Measured** (b0 → b4, the range at the same three points): ultra-day 65,81,101 / 64,80,100 / 65,81,101 →
  161,178,197 / 159,177,196 / 161,178,196 (standard Low 161,179,197); ultra-sunset 41,36,40 / 36,32,37 / 33,29,35 →
  107,99,111 / 102,95,108 / 102,94,107 (a mauve-slate dusk silhouette; standard Low 103,95,110). The sky is the same
  (168,196,211 by day). ultra-night, mean luminance just ahead of the edge / just behind it / the beams' pool: 3.2 /
  19.4 / 61.5 → 21.0 / 19.6 / 151.0 (no edge; the pool lights the road as it was meant to).
- **Pairs.** `range-ultra-day`, `range-ultra-sunset`, `range-ultra-night`.
- **Cost.** Lower: the normal pass draws less (by day the traffic's lamp meshes, the cloud dome and the ring).
  ultra-day 2,548 → 2,525 calls, 7,899,503 → 7,362,021 triangles (−6.8%); ultra-sunset 2,066 → 2,043, 7,784,803 →
  7,307,689. At night (these include items 2 and 4, in the same builds): ultra-night 1,534 → 1,508, 7,843,919 →
  7,299,803; ultra-signs-night (sideways) 2,336 → 2,310, 9,388,485 → 8,702,577. Measured on the way: GTAO's normal
  pass draws the scene a second time (one sunset frame, no traffic: 1,912 calls with it, 962 without).

### 2. The street lamps' flare: a glow, not a flat disc (pass 2's "looks worse")

`src/game/world/Roads.ts` (`lampGlowGeometry`, the `lamp-glow` material's vertex patch, attribute `lampFlare`).

- **Why.** Pass 2's flare fell off evenly from its heart to a ring at 0.4 of its radius and on to its edge. Against
  the night sky the display curve lifts the faint parts most, so it read as a pale disc with an edge round every lens
  at middle distance; it also grew four times with distance, as the lens does.
- **What.** The flare falls off as a glow does: about halving every fifth of its radius (rings at 0.12, 0.28, 0.48,
  0.7 of it: 0.1, 0.05, 0.02, 0.006 of the light, from 0.16 at the heart), out to nothing well before its rim; a
  little rounder (2.4 x 1.1 m, was 2.6 x 0.84); and it grows to twice its size at most with distance (the lens still
  four times, so a far row of lamps still reads). The lens and the pool on the road are as they were.
- **Measured.** The lamp at 142,650 in night-traffic, luminance every 5 px across, 3 px under the lens: b1
  3,4,3,4,3,4,16,40,53,69,74,68,58,43,21,4,3,... (a plateau of 40-74 over 50 px, then a step to the sky); b2
  3,4,...,9,16,11,3,4,... (a glow gone into the sky within 10 px).
- **Pairs.** `flare-night-traffic`, `flare-night-signs` (b1 → b2), and on Ultra in `range-ultra-night`.
- **Cost.** No draw call; +84 triangles a lamp (three more rings): night-traffic 1,289,533 → 1,294,237 (56 lamps),
  night-signs 1,132,289 → 1,139,765 (89), night-sideways 643 → 644 calls, 1,480,723 → 1,488,883 (97). With item 4 the
  night frames are still below the start (night-traffic 1,298,157 at b0, 1,294,237 at b2).

### 3. Retro Low at night: the road and its paint readable far off (pass 2's "looks worse")

`src/game/render/style.ts` (the toon `RE_IndirectDiffuse`, define `RETRO_NIGHT`), `src/game/world/Roads.ts` (the
lanes', shoulders' and paint's `userData.retroNight`, `ROAD_NIGHT`).

- **Why.** Pass 2 eased the night's shade lift and floor light down past 14 m (to 0.4 and 0.2 of themselves by 45 m)
  so the trucks and houses would go dark. The road went with them: 40-80 m ahead it and its dashes were much darker.
- **What.** The lanes and shoulders keep at least 0.9 of the near light however far off, the paint all of it (it is
  retroreflective: it lights up in the beams). Everything else keeps pass 2's dark. By day nothing changes (the share
  is a floor under 1), and the on-foot pages, which leave the night at 1, are unchanged.
- **Measured** (night-traffic; a road patch 45-80 m ahead, mean / its brightest 3%, the dashes): before pass 2 (its
  before frame) 33,35,43 / 114; b2 21,23,28 / 88; b5 28,31,37 / 110. The far centre 36,38,47 / 20,22,28 / 33,35,44.
  night-signs, the road at 60 m 26,28,35 → 35,38,46. Unchanged: the truck 71,83,109, the sound wall 33,29,28,
  night-signs' house wall 46,46,59. A first cut at 0.7 (b4) brought the dashes back (110) but the road only part way
  (25,27,33).
- **Pairs.** `road-night-night-traffic`, `road-night-night-signs` (b2 → b5).
- **Cost.** None: b5's six night frames have b2's calls and triangles exactly (no new program: the define rides on
  materials that already had their own).

### 4. The lamp glow in one pass (pass 2's "left")

`src/game/world/Roads.ts` (`forceSinglePass` on the `lamp-glow` material).

- **What.** three draws a double-sided see-through mesh twice (back faces, then front faces). The glow is added light,
  so the order changes nothing: one pass with no culling is the same picture.
- **Measured.** b0 → b1, six Retro Low night frames: every pixel that differs by more than 8 lies on the night
  clouds' edges or the stars (they move with the clock between runs) or the rev needle (night-seat); the lamps, the
  pools and the road are the same.
- **Pair.** `single-pass-night-traffic`.
- **Cost.** −1 draw call and −154 triangles a lamp: night-traffic 454 → 453, 1,298,157 → 1,289,533 (56 lamps);
  night-signs 628 → 627, 1,145,995 → 1,132,289; night-signs-near 651 → 650, 1,199,757 → 1,185,743; night-seat
  416 → 415, 1,269,981 → 1,261,357; night-sideways 645 → 643, 1,495,673 → 1,480,723; night-traffic-sideways 470 → 469,
  1,319,037 → 1,310,413.

### 5. Ultra's houses at night (pass 2's "left")

`src/game/road/props.ts` (`setBuildingNight`, `buildingMat`), `src/game/Game.ts` (`weatherTick`).

- **Traced.** b0, Ultra at night, the signs camera sideways (DPR 1, no traffic), each light off in turn; a house wall /
  another house / the sound wall / the road: all 67,56,44 / 73,70,71 / 53,51,53 / 16,18,22; beams off the same; moon
  off 46,35,20 / 50,44,35 / 30,25,19 / 1,1,2; hemisphere light off 64,54,41 / 70,67,66 / 51,49,49 / 13,14,17;
  environment map off 30,29,29 / 34,38,50 / 30,33,41 / 14,16,20. The environment map lights them most, and warm: the
  scene it is made from has a ground disc of 0x8a8070, unlit, the same tan at every hour.
- **What.** After dark the houses take a fifth of their environment map (0.6 → 0.12) and the offices half (1 → 0.5),
  eased with the dark as the lamps are. Only these two materials: the cars and the cabin keep what the map gives them
  (another agent's this pass; the ground disc itself is left as it was, see "What is left").
- **Measured** (the same diagnostic on b6): house wall 67,56,44 → 39,36,32; the other house 73,70,71 → 43,46,54;
  sound wall and road unchanged. At a fifth the office tower went 18,23,26 → 3,5,8, a black cut-out against the range,
  so the offices keep half (b8; the tower reads as a dim block, crop in the sheet).
- **Pair.** `houses-ultra-signs-night` (b4 → b6, each its session's only frame): the big house's wall 65,55,43 →
  37,34,31, the white house 72,70,71 → 42,45,54; the sound wall 51,50,51 and the road 13,14,18 in both; the office
  tower 16,23,27 → 4,8,13 at a fifth, 9,14,19 at half (b8, in `shrub-ultra-signs-night`).
- **Cost.** None: 2,518 calls and 10,425,491 triangles in b4, b6 and b8 alike (each the session's only frame).

### 6. Retro Low's sky in rain and fog (audit, first)

`src/game/render/style.ts` (`RetroSky.update`, `SKY.rainCloud`/`rainBase`, `RetroWorld.visibility`/`cloudDark`),
`src/game/env/Environment.ts` (`cloudDark` getter).

- **Why.** Rain drew pale fair-weather cumulus on a slate blue (a fair day with grey in it); fog kept a blue-slate sky
  and white heaps over a white fog band.
- **What.** Under rain the heaps go a rain grey with darker bases, under the sky's tone, and the last of the blue
  goes out of the sky (by the weather's cloud darkness, by day). In fog and mist the sky closes in toward the haze, the
  clouds and the far range with it (by how far the fog reaches: fog all but whole, mist about half, rain a quarter).
  Clear and cloudy are as they were; at night only the closing-in applies.
- **Measured** (b5 → b7; the sky's top, middle and the band over the horizon): rain 77,94,132 / 160,166,171 /
  122,136,152 → 98,109,124 / 98,108,121 / 122,136,152; fog 78,96,142 / 179,183,184 / 148,157,174 → 184,187,192 /
  184,188,192 / 187,191,194; clear day 57,95,195 / 85,122,203 / 160,179,198 in both. Rain at night: nearly the same
  (sky top 1,1,4 → 1,2,6; the road 21,24,32 both; the rest of the difference is the rain streaks, random each run).
- **Pairs.** `weather-rain`, `weather-fog`, `weather-rain-sideways`, `weather-night-rain`.
- **Cost.** None by construction (a few colour lerps a frame on the CPU). The frames' counts differ with the order
  they were shot in (b7's rain was its session's first frame, b5's its fourth: 522 and 1,377,423 against 524 and
  1,383,939).

### 7. The oleanders (audit, second)

`src/game/road/props.ts` (`shrub`).

- **Why.** Each corner of the low-poly bush took its own colour, so a pink corner smeared pink across three faces of
  green and lightened the whole bush: from the road it read as a pale green gem with pink smudges, magenta at night on
  Ultra.
- **What.** One colour a face: the dark greens of the trees' canopies, and a sixth of the faces on its upper half the
  flowers' pink. Same geometry.
- **Pairs.** `shrub-ramp-sideways` (b5 → b8, Retro Low), `shrub-ultra-signs-night` (b6 → b8, Ultra at night).
- **Cost.** None in geometry (same triangles). Ultra's frame: 2,518 calls and 10,425,491 triangles in both. The
  Retro pair's counts differ by streaming (557 / 1,139,729 with 31 tiles in, 558 / 1,140,017 with 33).

## The audit (b5, Retro Low by day, then night and Ultra frames), ranked

1. Rain and fog keep a fair-weather sky. **Fixed** (6).
2. The oleanders read as pale gems with pink smears. **Fixed** (7), on Ultra clearly; on Retro Low only partly.
3. The cloud belt's shaded bases step where two clouds overlap (notches under the clouds, sideways most). Left: it is
   the style's pixel cloud; under rain they are now darker, so the steps show a little more.
4. A sound wall that starts under a street bridge (the `wall` camera) stands as a thick slab end with its top in the
   deck. Left: geometry, one place seen.
5. Traffic cars on the road read cleanly at phone size, by day and at night; signs: the names readable at 40 m
   upright, the route line small, nothing readable at 100 m. No change.

## Tests

On frozen copies of the start (b0, `1dbb18d`) and of the final build (b8, the branch's final source: the same file,
md5 `691696b9...`), one after the other, nothing else of mine running (the cars agent's jobs shared the machine):

| Check | Start (b0) | Final (b8) |
|-------|-----------|------------|
| `npx tsc --noEmit` | clean | clean |
| `npx tsc --noEmit -p tsconfig.game.json` | clean | clean |
| `GAME_HTML=<copy>/top-speed-ultra.html node tests/regression.mjs --only=boot,render,perf,pursuit` | **70/70 passed** (boot 18, pursuit 6, render 24, perf 22) | **70/70 passed** (the same 18, 6, 24, 22) |
| `npm run build` | one `data-build="owner-test"` mark (`dist/artifact.html`) | one mark (`dist/artifact.html`) |

No failures before or after, so none new. (The start's type checks ran on `git archive 1dbb18d`.)

## Tried and dropped

- **Item 3 at 0.7** (b4): the dashes came back, the road 45-80 m ahead only part way (25,27,33 against 33,35,43 before
  pass 2). Now 0.9.
- **Item 5 with the offices at a fifth** (b6): the towers went black against the range. Now half.
- **Item 1 by giving the ring normals** (considered, not built): its AO 2.2 km out would still come from a 24-bit
  depth buffer whose steps there are about 2 m (worked out from the near plane, 0.15 m, not measured); leaving it out
  of the AO is cheaper and exact.

## What looks worse, or is arguable

- **Ultra at night the range now shows** as the haze's dark navy under the clouds (4,6,13 against a sky of 0,0,0),
  where the AO had made it black: a faint band, lighter than the sky above it, the way standard Low and Retro Low
  already show it (Retro's horizon there 0,3,11). A night silhouette darker than the sky would need the night haze or
  the ring's night colour changed for every look.
- **Ultra by day the range is a pale haze blue** (161,178,197), where it was a dark slate. It now matches standard Low
  and pass 1's intent; the dark slate was the AO fault, but some may have liked it.
- **Ultra's beams' pool is much brighter** on the road (151 at its heart, was 61.5): the AO had been darkening it.
- **The Retro oleander** is still a light green faceted mound, now with whole pink faces instead of smears.
- **Rain's cloud bases** step a little more visibly, being darker (audit 3).

## What is left

- **The environment map's ground** (`Environment`'s env scene, a 0x8a8070 disc) is a sunlit tan at every hour, so at
  night it still lights everything but the houses and offices warm (the sound wall 53,51,53 with it, 30,33,41 without):
  darkening it with the night is the real fix, but it also lights the cars and the cabin (another agent's this pass,
  and the cabin's night look leans on it).
- **GTAO's normal pass** draws the whole scene a second time on Ultra (about half the frame's draw calls). Merging or
  leaving out more (far tiles, the traffic beyond 60 m) would cut it; a budget question.
- Audit 3 and 4 above; the Retro oleander's light green (the toon's shade lift).
- Lamp light still lands only on the road (pass 1's proposal of a light pass stands); pass 1's other proposals (far
  shadows, batching and stand-ins for Ultra, a lit sky) are untouched.
