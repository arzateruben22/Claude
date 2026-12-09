# The max-graphics pass 2, 2026-12-07

Branch `claude/max-graphics-2` (from `claude/pursuit-one` at 13d39b2c). Brief:
`owner-refs/briefs/max-graphics-pass2-2026-12-07.md`. Not merged, no pull request, nothing published. Items 1 to 4 of
the brief were worked; item 5 (far shadows) and 6 to 9 were not started.

## Builds (frozen copies; every frame and test ran from one)

| Tag | Source | What it is |
|-----|--------|------------|
| n0 | 13d39b2c | the start |
| p6 | 7ff52a8e | + the reflection probe and the lamp lights (the probe, lamp and brake pairs) |
| p8 | 9df2873f | + the pavement's second reading, rain's grey sky (the pavement and rain pairs) |
| p9 | ec78b48f | p8 without the pavement change (dropped): **the final**, md5 `01aa289e...` |

Frames: a phone's portrait view at pixel ratio 2, headless Chromium on SwiftShader (a software renderer: its
milliseconds are ratios, not a phone's). Each pair is one page with the change switched off and on
(`game.probeOff`, `game.lampsOff`, `traffic.brakeLevel`, `env.overcastDeck`), so the two frames differ in nothing else.

## What changed, worst first

### 1. The cars reflected one generic sky scene everywhere (`src/game/render/probe.ts`, `Game.ts`)

A local reflection probe: a 256-pixel cube map drawn from a point 1.05 m over the player's car (leading it by up to
10 m), filtered to the same size and layout as the sky map (so no shader program is compiled for it), and set on the
car's 25 outside materials (paint, glass, trim) in place of the sky map. It is spread over frames: one step a frame at
most (six faces, then the filter), so the map is seven steps old at worst. Its backdrop is the sky map's own sky and
lamp glints; the world is drawn over that to 300 m, without shadows being redrawn. It leaves out the player's car,
traffic and the heaviest instanced scenery (tree sets over 6,000 triangles): with them a cycle was 1,162 calls and
8.46 M triangles, without them about 550 to 850 calls and 0.6 to 1.2 M.

**Tiers** (`Game.probeEvery`):

| Tier | Probe | A step every |
|------|-------|--------------|
| Retro (any quality), Low, Medium | none: no render target, no material touched | - |
| High | on | 2nd frame (a phone: 3rd) |
| Ultra | on | frame (a phone: 3rd); 2nd once the governor has taken AO off; gone at its "Bloom off" step |

**Cost of one step** (one cube face; the seventh step, the filter, is 21 calls and 252 triangles):

| Frame (phone view, pixel ratio 2) | Main view | A face: calls | A face: triangles | Cycle (7 steps) | A step against a main frame |
|---|---|---|---|---|---|
| Ultra, I-405 under a deck | 1,269 calls, 3.72 M, 1,653 ms | 93 to 152 | 125 k to 166 k | 429 ms | 61 ms, 3.7 % |
| Ultra, I-405 wall, night | 1,275 calls, 3.77 M, 1,113 ms | 102 to 160 | 157 k to 198 k | 263 ms | 38 ms, 3.4 % |
| Ultra, I-5 heavy traffic, night | 1,708 calls, 7.28 M, 1,118 ms | 74 to 168 | 186 k to 227 k | 223 ms | 32 ms, 2.8 % |
| Ultra, SR-91 canyon, rain | 943 calls, 5.93 M, 1,060 ms | 42 to 122 | 64 k to 105 k | 162 ms | 23 ms, 2.2 % |
| High, I-405 under a deck | 764 calls, 2.12 M, 497 ms | 86 to 153 | 118 k to 159 k | 213 ms | 30 ms, 6.1 % |

So on the frame a step runs: about +10 % draw calls and +4 % triangles on Ultra (+20 % and +7 % on High, whose main
view is lighter), and 2 to 4 % of the frame's time on Ultra, 6 % on High, by the software renderer's ratio. Averaged
over frames: a phone (every 3rd frame) about 1 % on Ultra and 2 % on High; a desktop about 3 to 4 % on Ultra (every
frame) and 3 % on High (every 2nd). GPU memory: about 17 MB (the cube target and the filtered map).

**Does it hold a phone's budget on Ultra?** By these numbers yes at one step every third frame, and the governor
halves it then removes it before it touches draw distance or resolution. No real phone was measured here; the
milliseconds above are software-renderer ratios only.

The perf check's own frame (Ultra, the menu's drive): a cycle 551 calls and 980,214 triangles in six faces (at most 140
and 205,908 a face) against the main view's 664 and 3,967,899.

Pairs: `pair-1-probe-pu-{405-under-deck,405-under-deck-hood,405-traffic,73-summit-sunset,405-wall-hyper}.jpg` (Ultra),
`pair-1-probe-ph-405-under-deck.jpg` (High), and with the lamps `pair-2-lamps-probe-*.jpg`. Where it shows: under a
deck (the car goes into the deck's shade and its glass shows the deck instead of blue sky), at night (the hood shows
the one real lamp overhead instead of generic blobs), beside a wall (a slight tint). In open sun the pairs are nearly
the same, as they should be.

### 2. At night the lamps lit nothing (`src/game/world/Roads.ts` `realLamps`, `Game.ts` `lampLightCount`)

The nearest light standards on the car's level become real point lights when the car's beams are on at night: 4 on a
desktop's Ultra, 2 on High and on a phone; none on Retro, Low or Medium. Each is 150 cd, warm (`#ffbd70`), 95 m reach,
and stays on its own lamp: it fades over 14 m as its lamp leaves the nearest set, so no light jumps from one standard
to the next (checked: no step over 23 cd in a metre along 155 m). No draw calls or triangles added (same counts in
every pair); two or four more lights in the lit materials' loops. They cast no shadows.

Pairs: `pair-2-lamps-nu-{405-wall-night,crush5-truck-night,405-wall-night-hood}.jpg` (lamps alone),
`pair-2-lamps-probe-{nu-405-wall-night,nu-crush5-truck-night,nu-405-wall-night-hood,pu-55n-5-night}.jpg` (with the
probe). The road, the sound wall, the standard's own arm and the car's flank and roof now take the lamp's warm light.

**The brake lamps, retested with braking cars in frame** (`pair-2-brake-lamps-br-crush5-braking-night.jpg`: every car
braking, the lamps' level 3.2 as shipped against pass 1's dropped 1.7): at 3.2 the lamps bloom a little wider and are
not burnt out; 1.7 is only dimmer. Nothing changed; 3.2 stays. (`Traffic.brakeLevel` is the handle the pair used.)

### 3. Rain fell from a clear blue sky (`src/game/env/Environment.ts`)

In rain by day on the realistic looks the sky goes to a grey deck: its colour to 0.1 of itself, its level x0.75, the
sky light x0.8. Clear and cloudy are as they were; no deck at night; Retro keeps its own sky (it was already grey: its
pair read the same, so the deck is off there). Same draw calls and triangles.

Pairs: `pair-4-rain-sky-rs-canyon-rain.jpg` (Ultra), `pair-4-rain-sky-ss-canyon-rain.jpg` (Low, standard look). Shot on
p8; the rain code is the same in p9.

## Dropped

- **The pavement's repeat** (`pair-dropped-pavement-pv-{i5n-hill,405-traffic,73-summit}.jpg`): the tile read a second
  time at a second scale, a shade a slab on concrete, a stretched reading on asphalt. The pairs show new streaks near
  the camera, but the lane-wide grid from 20 m to the horizon, which is the repeat, is as it was. Taken out (p9). The
  repeat is in the tile's coarse mip levels across the lanes; a fix needs a second, different texture or a per-lane
  offset in the road's UVs, not a second reading of the same tile.
- **The brake lamps' level**: no change, as above.

## Checks added (`tests/regression.mjs`)

- render group (Low): "max graphics 2: Low and Medium (Retro Low) run no reflection probe and no lamp lights; rain's
  sky is a grey deck".
- perf group (Ultra): "max graphics 2: Ultra's reflection probe (a budgeted map of the place on the car, off down the
  governor's ladder), the nearest lamps as lights at night": a face at most 260 calls and 400,000 triangles and at most
  0.3 of the main view's calls and 0.15 of its triangles, the filter at most 30 calls, the map the sky map's size, every
  outside material on it and off it for the stage, every 2nd frame at the governor's level 1 and gone at level 4, lamp
  lights 0 by day and 4 at night, no light moving between lamps.

## Tests

From frozen copies, `--only=boot,render,perf,pursuit,scarlatta` and
`--only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"`.

| Build | Groups | Phone |
|-------|--------|-------|
| n0 (start) | 95/95 | 6/6 |
| p6 (with frames being shot beside it) | 95/97: "recovers from a lost WebGL context" (a 15 s wait timed out; it runs on Low) and "the Founder Edition's lights wake on the start line" (the timing one pass 1 recorded) | 6/6 |
| p9 (final), run 1 | cut short by a container restart in the perf group; before the cut one failure: "Pursuit: stopping with a unit on you gets you busted" (the card read "escaped") | - |
| p9 (final), run 2, quiet machine | **97/97** (the 95 and the two new checks) | 5/6: "sleeves under an overpass (High)" read no sleeve pixels under the deck (cabin 42.7 to 31.6) |
| p9 (final), phone group again | - | **6/6**, that check with the start build's own numbers (cabin 43 to 28, sleeves 0.83 and 0.71) |

The Pursuit failure and the sleeves failure each passed on the whole group's next run; neither was seen twice. The
sleeves check runs on High, where the probe is on, so it is the one to watch.

Perf group, Ultra, start to final: shader programs after warm-up 206 to 208, none compiled after the loading screen on
either; the overlay's driving frame 659 calls and 4.05 M triangles to 719 and 4.10 M (a probe face in it); the
governor's ladder and its checks unchanged and passing. The new perf check on p9: a cycle 551 calls and 981,334
triangles in six faces (at most 142 and 208,324 a face) against the main view's 659 and 4,051,419; the filter 21 calls.

## What looks worse, or was traded

- The probe's map has no traffic and no big trees in it (the budget): a truck alongside is not reflected.
- It is up to seven steps old (21 frames on a phone): going under a deck at speed, the reflection arrives a moment late.
- Under a deck from the hood camera the paint is darker with sharper streaks than the soft sky map gave
  (`pair-1-probe-pu-405-under-deck-hood.jpg`); truer, but less glossy to the eye.
- The lamp lights cast no shadows, so they light the underside of things and through walls and decks within 95 m.
- As a light fades in or out over its 14 m there is a step of up to about 7 % of its level.
- Medium, Low and Retro get neither the probe nor the lamp lights.
- Rain's mountains and clouds are still lit as on a clear day under the grey sky.

## For the cabins pass (`claude/cockpit-interiors`)

`game.probe.texture` is a filtered environment map of the sky map's size and layout, so any `MeshStandardMaterial`
can take it as `envMap` with no new program. To share it: add the cabin's materials to the set given to
`probe.setMaterials` (today `PlayerCar.outsideMaterials()`, which skips `interior.group` and `arms.group`). The probe
sits 1.05 m up, outside the car, and hides the car itself, so glass seen from the seat would reflect the road and sky,
not the cabin; the cabin materials' environment levels were tuned on the sky map and would need retuning.

## Left, ranked

1. Far shadows (the brief's item 5): not started.
2. The pavement's repeat: needs a second texture or per-lane UV offsets (above).
3. Traffic and trees in the probe (a cheap stand-in set), and the probe on traffic's paint.
4. Lamp lights on Medium, or baked pools there; shadows for the nearest lamp.
5. Rain: the mountains, clouds and sun level under the deck.
6. The brief's 6 to 9 (roadside detail, haze and horizon, day tone, Retro's broken things): not started.
7. A real phone's frame time with the probe on: not measured.

## Scripts (`scripts/`)

`shoot2.mjs` (frames with per-frame toggles and the probe's stats), `run2.sh`, `queue.sh`, `jobs-probe.json`,
`jobs-night.json`, `jobs-rest.json`, `pairs.json` (for `../freeway-pass4/scripts/pairs.py`), `probe-diag.mjs`, `cmp.py`.
Tests: `../max-graphics-2026-12-07/scripts/tests.sh <scratch> <tag>`.
