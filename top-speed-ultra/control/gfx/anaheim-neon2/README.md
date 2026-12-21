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
