# Anaheim neon pass 2 (owner, 2026-12-20)

The owner, on the v80 neon Anaheim: "we need those neon buildings more HD and more GOATED ... every part of someone
driving should feel like wtf is this that im witnessing live in 4k". The design is
`owner-refs/briefs/anaheim-neon-pass2-2026-12-20.md`. Branch `claude/anaheim-neon2-2026-12-20` (local, not pushed),
from `claude/pursuit-one` at a84ce29b6 (the START build: v80).

## What was built

| Part | Where | What it is |
| --- | --- | --- |
| Megatowers | `src/game/anaheim/Skyline.ts`, `TowerPlan.ts`, `src/data/anaheim/towers.json`, `tools/anaheim-towers/` | 219 towers, 60 to 217 m, each on the roof of a real building of the map that the district builds (the building is the podium and keeps the only collider), and 24 sky bridges. One instanced draw call each. The facade is drawn by the shader (no texture): bays and floors, lit windows in clusters, sky lobbies, corner tubes, crown bands, spires with beacons; glass and cladding by day. |
| Far megacity | `Skyline.ts` (`CITY_SKYLINE`, the ring) | A ring that follows the camera: three depth layers of skyline that slide against each other as you drive, far sky traffic, and after dark a dome of teal and magenta light behind it. One draw call. |
| City haze, glow, grade | `Skyline.ts` (`CITY_HAZE`), `env/Environment.ts` (`cityGlow`), `render/ultraPost.ts`, `render/style.ts`, `Game.ts` | The towers stand in a height haze; the sky's low glow, the fog colour, Ultra's bloom (0.30 to 0.42, radius 0.45 to 0.60) and a split-tone grade follow how far into the district the car is, times the dusk. All zero on the freeways. |
| Signs | `Neon.ts`, `Cyber.ts`, `TowerSigns.ts`, `Blocks.ts` | The sign atlas is now a distance field (sharp at any size, 2048x2560 one channel on desktop High and Ultra, 1024x1280 elsewhere, painted in idle slices at boot). 12 new business names, own-brand boards, video walls with three programmes and a ticker, stacked blades on towers, totems and pylons along the four corridors. Sign density: Katella 15.1, Harbor 17.0, Lincoln 17.3, State College 14.6 per 100 m; 7.7 on other named streets. |
| Wet street mirror | `Mirror.ts`, `StreetMesh.ts` | Ultra and the other composer presets: a planar reflection of the lights only (signs, towers, bridges, ring, the city's light mesh) at half resolution, 5 draw calls, read by the ground with a roughness smear, puddles and rain rings. First thing the frame governor drops. Retro keeps an analytic reflection of the skyline (no extra pass, no render target). |
| Facades | `StreetMesh.ts` (`Batch.walls`, the facade block), `Blocks.ts` | Every district building's plain walls are tagged with a seed: analytic panel seams, floor ledges, vents, cooling units, conduit, stains, rivets, a line of light under some ledges, and after dark a wash of the building's colour up from the street. Ultra: a room behind each window bay within 95 m (interior mapping): shelves of goods on ground floors, desks with screens and people, wall screens, ceiling lights. |
| The city's light and set pieces | `CityFx.ts` | One additive mesh, one draw call: A the Puerta Anaheim arches on Lincoln (x -8000 and -7430), B a swallow over the Lincoln canyon, C La Golondrina (a swallow hologram 110 m across) and three more over Harbor and Katella with rings of light, D the Katella ribbon mile (88 hoops with a pulse running down the street), E the ballpark halo and six searchlights, plus searchlights on the 14 tallest towers. In the mirror too. Reduced motion holds it still. |
| Trees | `StreetMesh.ts` | After dark the trees take a little of the street's colour from below. |

## Not built (cut from the design)

- The facade kit atlas and greeble geometry: the detail is analytic in the shader instead (no new texture, no triangles).
- The OC Ultra emblem hologram and the car holograms; steam, motes, crossing lights, lit bus shelters, lamp cones.
- A separate `mirror` rung in the governor: the mirror rides with the existing extras (off as soon as the governor has taken any step).
- Phone Ultra uses the small sign field (the design allowed the large one).
- The day and sunset polish: the towers and the far city are there by day, nothing else was tuned for it.
- The proof list was trimmed to what the machine allowed (two other builders' browsers shared it; see "How it was
  run"): no phone frames (393x852 at pixel ratio 3), no 4K crops, no motion burst, no sunset frames. START frames
  exist for the `core` set only; the set-piece spots have no START twin on a sheet (v80 had nothing there to show).
- Sign quad cap: 1,600, not the brief's 1,400 (the busiest window measured needs 1,394).

## Numbers, START (v80, a84ce29b6) against final

All in headless Chromium on SwiftShader (software rendering): no frame rate here means anything on a phone.
"GPU (model)" is `tests/gpu-mem.mjs`'s count of textures, buffers and targets.

| Check | START | Final | Limit in the brief | |
| --- | --- | --- | --- | --- |
| `anaheim-budget` Retro Low, day (MB, peak) | 120.5, 130.0 | 119.3, 130.0 | START + 6 | pass |
| `anaheim-budget` Ultra, day (MB) | 244.2 | 243.0 | 262 | pass |
| `anaheim-budget --night` Retro Low (MB) | 120.6 | 119.4 | START + 6 | pass |
| `anaheim-budget --night` Ultra (MB) | 244.3 | 245.4 | 262 | pass |
| `anaheim-budget --night` Retro Low after Ultra and back (MB) | 123.6 | 122.5 | | pass (first run 124.7: the mirror's target was kept; fixed, run again) |
| `anaheim-overlap-budget` Retro Low (MB) | 121.2 | 120.1 | START + 6 | pass |
| `anaheim-overlap-budget` Ultra peak (MB) | 308.3 | 307.1 | 330 | pass |
| `phone-budget` menu, Pursuit (MB; peak) | 102.1, 119.3; 115.2, 130.0 | 102.1, 119.3; 115.2, 130.0 | | same (a first final run read 111.1 at the menu, one more 768x1024 menu target; the second run and START read 102.1) |
| Draw calls, Ultra 1080p night (Lincoln, Harbor, ballpark, side street) | 311, 312, 314, 307 | 320, 321, 323, 316 | + 12 | pass (+9) |
| Triangles, Ultra 1080p night (same four) | 644k, 649k, 680k, 656k | 715k, 697k, 729k, 703k | | +11.0, +7.4, +7.1, +7.2 % |
| Draw calls, Retro 1080p night (same four) | 169, 170, 173, 169 | 173, 174, 177, 172 | + 12 | pass (+3, +4) |
| Triangles, Retro 1080p night (same four) | 252k, 242k, 264k, 252k | 275k, 266k, 288k, 271k | + 8 % | **over**: +9.1, +9.8, +9.1, +7.6 % |
| GPU (model) at 1080p, Ultra; Retro (MB) | about 625.5; 193 | about 635.5; 192 | | +10 (the mirror's target and the large sign field); -1 |
| The mirror | none | 5 draw calls, 23,867 triangles, 640x360 at 1280x720 | | |
| `stream()` moving the whole 25-tile window (five hops, best of three, median ms; last run, the run before read 47.2 and 41.7) | 41.3 | 45.7 | 1.25x | pass. The first run (one round a hop, before the wall-tag loop stopped allocating) read 58.8 against 80.7 and failed; in node the tile build measured 36 to 44 ms against 35 to 45 after the fix. |
| Picture, Lincoln at night, Ultra 1280x720: mean chroma; bright pixels | 20.1; 1.7 % | 53.2; 4.8 % | chroma x1.25 | pass (x2.6) |

## Tests (final build)

- `tsc` and `npm run build`: pass (5,582 KB js).
- `tests/anaheim-neon2.mjs` (new, node): pass. 219 towers, 24 bridges; signs per 100 m Katella 15.1, Harbor 17.0,
  Lincoln 17.3, State College 14.6, elsewhere 7.7 (14,005 signs); most sign quads in a window 1,394 of 1,600, streaks
  710, pools 94; every set piece clears the road by 7 m or more.
- `tests/anaheim-neon.mjs`: pass (node part and in the game), after one change to the test: at night on Ultra the
  streak strength is 0.34, not 0.85, because the mirror now carries the reflection.
- `tests/anaheim-art.mjs`, `tests/anaheim-depth.mjs` (node): pass.
- The three budget tests: pass (table above).
- `tests/anaheim-park.mjs`: pass. `--staged`: first run failed "low-contrast or blank image" at the cantina (least
  contrast 7.79 and 6.64 against a floor of 8: frames of bare asphalt as the camera swings down); run again on the
  final build it passed (16.3, 16.2), as START does (16.0, 17.4). Read as which frames the film happened to catch,
  not proven.
- `tests/transitions.mjs`: pass.
- `tests/regression.mjs --only=render`: 33 of 34, the one failure the known one ("blocky arms ... no metal mesh").
  `--only=phone`: 40 of 40. Both ran on the build one commit before the last (the last commit only frees the mirror's
  target in Retro and changes tests).
- `tests/anaheim-spectacle.mjs` (new, browser): pass on its last run (four earlier runs failed while the build and the test were repaired: stream timing, then the motion check). Ultra at night on Lincoln: skyline, light mesh and mirror on (5 calls, 23,867 triangles, 640x360), the 2048x2560 field, no shader or page error; chroma 53.1 against START 20.1; whole-window `stream()` median 45.7 ms against START 41.3 (Retro 45.1). Reduced motion: the motion term is 0 (picture difference 1.13 against 1.17 without it: grain and jitter, so the picture proves nothing there). Retro: no mirror, no target, the 1024x1280 field. Freeway start: no district, glow 0, grade 0, bloom 0.30 and 0.45 as before.

## What is still weak

- **Day.** The towers and the far city are pale shapes in the haze; the street itself is v80's. Nothing "4K" about it.
- **Retro.** The towers and the reflection are there, but the far ribbon and arcs alias into thin scribbles at Retro's
  resolution, and the triangle count is up 8 to 10 % (over the brief's 8 %).
- **The swallows.** Readable from the side, thin or out of frame from the driver's eye on the street under them.
  La Golondrina is not in the plaza frame (`final-pieceC-night-ultra.jpg`).
- **Katella's road** stays pale under v80's lamp pools; the mirror shows best on Lincoln, Harbor and State College.
- **Facades up close** are analytic lines and rooms, not modelled depth: good at 30 m, flat at 3 m.
- **No real phone, no real GPU.** The mirror's cost on an iPhone is not measured; it is on the composer presets only
  and is the first thing the frame governor drops.
- **Reduced motion** is checked by the term, not by the picture.

## How it was run

Two other builders' browser tests shared the machine. Before every browser run a wrapper waited until fewer than two
other browser-driving `node` processes were alive (it counts `node` processes, not the shell wrapper lines the given
`ps` command also matches), and ran one browser at a time. Waiting for a slot took up to 45 minutes a run, which is
what cut the proof list. Twice a third browser was started by another builder while one of these was running.

## Files

- `start/`, `final/`: 1920x1080 frames and `*-stats.json`. `compare/`: START against
  final sheets (`compare-0N.jpg`) and 100 % crops (`crop-0N.jpg`). `logs/`: every test log named above.
- `scripts/shoot.mjs`, `scripts/spots.json`, `scripts/sheets.py`: how the frames and sheets were made.
