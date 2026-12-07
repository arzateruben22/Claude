# The max-graphics pass: the audit (2026-12-07, phase 1, no code)

Owner, 2026-12-07 ~10:00 AM PT: "Run fable to maximize graphics for the whole freeway and cars". Brief:
`owner-refs/briefs/max-graphics-freeway-cars-2026-12-07.md`. Branch `claude/max-graphics`, cut from
`claude/pursuit-one` at `23e82a85` (build b0, frozen).

## What was shot

A phone, 390 x 844 upright and 844 x 390 sideways, device pixel ratio 2, headless Chromium on SwiftShader, the car
placed with the `window.__game` hooks (`scripts/shoot.mjs`, job list `scripts/audit-jobs.py`; the places were chosen
from `scripts/probe.mjs`, which reads every main road's length, heights, steepest and tightest places and junctions
from the running game: 20 carriageways, 824 km, 247 overpasses).

- **The network, Retro Low, upright, by day: 24 places on all ten routes** (I-5, I-405, SR-22, SR-55, SR-57, SR-73,
  SR-91, SR-133, SR-241, SR-261): the summits (SR-73 at 281 m, SR-241 at 401 m, I-5 at 124 m), the steepest grade
  (SR-241 North, 9.7 %), the tightest curve (SR-22 East), eight interchanges (the Orange Crush from I-5 and from
  SR-22, the El Toro Y, SR-55 at I-5 and at I-405, SR-57 at SR-91, SR-91 at SR-55 and at SR-241, SR-73 at I-405, SR-241
  at SR-261), Santa Ana Canyon, Brea Canyon, Laguna Canyon, the coast ends of I-5 and SR-73, and pass 1-4's wall.
  Sheet: `audit-retro-network-day.jpg`.
- **Retro Low, the hours and the weather:** sunset at four places, night at five, rain, mist, fog, rain at night, rain
  at sunset. Sheet: `audit-retro-hours.jpg`.
- **Retro Low sideways:** 13 network frames and the six cars (chase and seat): still being shot when this was
  written; the sheet `audit-retro-sideways.jpg` is added when they land.
- **All six cars, Retro Low:** chase, hood and seat by day; chase by night; chase at sunset on the SR-73 summit (30
  frames). Sheets: `audit-retro-cars.jpg`, `audit-retro-cars-night-sunset.jpg`.
- **Ultra:** a frame takes 3 to 16 minutes here (SwiftShader, with two other passes shooting on the same four
  cores), so Ultra is one session with the most telling frames first: the network by day, sunset, night and rain, and
  the cars' chase, hood and seat frames between them. What had been shot when this was written is listed under
  "Ultra, so far" below; the sheet `audit-ultra.jpg` and this section are updated as the rest lands.

Not shot: every combination of place, hour, weather, look and orientation (the brief's own limit: targeted frames).
Standard Low (the realistic look on Low) is not a look the menu offers; it was left to the earlier passes' frames.

## The ranking, worst first

What it costs is the work and the frame's draw calls and triangles. "Mine" is what this pass takes in phase 2;
"pass 5" and "cars-night" are the two routine passes' items, left to them.

| # | What holds the picture back | Where it shows | What a fix costs | Whose |
|---|-----------------------------|----------------|------------------|-------|
| 1 | **Retro Low at night: your headlamps light nothing past about 4.5 m.** The trucks and cars ahead are silhouettes with two red lamps, the sound walls, barriers, signs' posts and the road past the painted pool stay the night's slate. The pool itself is a grey puff that stops 40 m out. The cause is one line: Retro puts a lamp's distance falloff in four steps of its raw value (`style.ts` `LIGHTS_BEGIN`, `retroBand`), and a 70 cd beam's 1/d^1.2 is under the lowest step past 4.5 m, so the two spot lights are black from there on. On Ultra the same lamps light the traffic to 170 m. | `audit-retro-hours.jpg` (all five night frames), `audit-retro-cars-night-sunset.jpg` | Shader text only: the falloff banded in equal ratios, not equal amounts (a step each time the light halves), so the bands run out to the beam's reach. No draw calls, no triangles. The road's share needs balancing against the painted pool (pass 5's). | Mine |
| 2 | **The sun's shadows reach 22 m (Retro Low) and 34 m (Ultra) from your car, half of that behind it.** The shadow map is a square centred on the car (`Environment.setQuality`, `follow`): 44 m across on Retro's 1,024 map, 68 m on Ultra's 4,096. From the chase camera the picture shows the road to the horizon; a deck's, a wall's, a gantry's, a tree's or a truck's shadow exists only inside that square, so it switches on as you reach it, and at sunset (long shadows) nothing ahead of the car casts one: the SR-73 summit's trees, lamp posts and barrier stand on a road with no shadows. The traffic's own dark patch is a painted blob (`traffic/contact.ts`). | `audit-ultra.jpg` (73n-summit-sunset: the trees and posts cast nothing), `audit-retro-hours.jpg` (the sunsets) | Structural but small: place the square where the camera looks (ahead of the eye, not round the car), then widen it as far as the map's texels allow. Moving it is free; widening it puts more casters in the shadow pass (triangles, measured per frame), and coarser texels under the car (Retro: a hard one-step edge, so texel size shows first there). A second cascade would be a new pass. | Mine |
| 3 | **Ultra at night: the traffic's tail lamps bloom to white.** The car 40 m ahead in the Orange Crush frame shows two white blobs with a pink fringe, the same as the oncoming headlamps; red lamps should read red. | `audit-ultra.jpg` (22e-crush-night) | Material levels (the traffic's lamp glow against the bloom threshold and the tone map); no draw calls. | Mine, after 1 and 2 |
| 4 | **Retro Low from the hood camera: the bonnet is one flat colour.** A red, blue, yellow or white slab fills the bottom 25-30 % of an upright phone with no shade, highlight or panel line (GT, Folata, Tempesta, Vela E, Rovente); only the OC Hypercar's bonnet has form (cars pass 1's sky shade). | `audit-retro-cars.jpg` (the hood column) | Medium: the toon paint's near view needs a banded sky-and-horizon reflection, per car; the hypercar's balance is the owner's and stays. | Next pass (the hood is decided car by car with the owner) |
| 5 | **Retro Low by day: the real hills wash out.** Low draws 900 m; the fog reaches the haze's colour at about 950 m, so the terrain's own hills in Santa Ana Canyon, Brea Canyon, on SR-241 and SR-73 are pale ghosts in front of the same painted far range everywhere. Every freeway reads as the same road under the same horizon; only the pavement (concrete or asphalt) and the roadside change. | `audit-retro-network-day.jpg` (91e-canyon, 57n-brea, 241n-summit, 241n-grade against i405s, i5n) | Medium to large: the far range drawn from the real terrain's heights round the car (a silhouette ring per region) is a new system; a fog curve that keeps the mid distance is cheap but shows the draw distance's edge. | Next pass |
| 6 | **In the rain the road does not look wet on Retro Low, and on Ultra it turns one flat pale sheet.** Retro: the pavement, its bands and its paint are the dry road's to the level, under rain streaks and a grey sky (Santa Ana Canyon, the Orange Crush at night). Ultra: the wet road takes the sky's colour evenly from the bumper to the horizon, lighter than the dry one, and nothing stands in it: no car, no lamp, no tail lamp. | `audit-retro-hours.jpg` (91e-canyon-rain, 55n-5-sunset-rain, 22e-crush-night-rain), `audit-ultra.jpg` (91e-canyon-rain) | Retro: small to medium (a darker road with a banded sky sheen toward the horizon, in the toon road's shader). Ultra: medium (the lamps' and tail lamps' streaks as stretched additive strips; a true mirror is a second scene pass, not for phones). | Next pass, or mine if time |
| 7 | **Ultra by day: the pavement's texture repeats.** The concrete's blotches show as a regular grid in the middle distance (I-5 North's hill frame), a tiled look on the largest surface in the picture. | `audit-ultra.jpg` (i5n-hill) | Small to medium: a second, larger-scale variation in the road's shader (no new texture reads on Low). | Next pass, or mine if time |
| 8 | **The cars' paint reflects a sky and a flat tan disc, not the road, the walls or the traffic** (the environment map's small scene, one for the whole world). From the chase camera on Ultra the body reads as a satin solid; under a deck or beside a wall nothing changes on it. | `audit-ultra.jpg` (the cars' chase frames) | Large: a local probe (a cube camera drawing the world, six views each update, spread over frames) or a painted proxy of the road and walls in the map's scene, re-made as the heading changes. A new system, with a cost on Ultra only. | Next pass (rendering architecture) |
| 9 | **Retro Low at night: the street lamps' pools are smooth gradients** on a road where everything else is in bands and dither (the SR-73 coast frame: a brown glow over the bottom third). | `audit-retro-hours.jpg` (73s-coast-night) | Small: the pools' texture through the same dithered levels as the beams' pool. | Pass 5's neighbourhood (the pool); left to it |
| 10 | **Ultra at night: the cloud deck is a dark torn lid over a black sky.** | `audit-ultra.jpg` (22e-crush-night) | Pass 5's item (the night sky and range). | Pass 5 |
| 11 | **The coast has no sea in view** from I-5's and SR-73's coast ends, and the trees are low-polygon blobs on Ultra. | `audit-retro-network-day.jpg` (i5s-coast, 73s-coast), `audit-ultra.jpg` | The sea: the terrain's (where the road runs in sight of it). The trees: a new model set. | Next pass |

Also seen, lower: an upright phone's chase frame is 55 % empty road below the car (the camera's framing, the owner's);
the Retro pavement's wheel-path bands are wide and strong up close (pass 4 judged them as reading); the cabins and the
dark paints at night are the cars-night pass's.

What reads well and should be left alone: Retro's sky, sun and cloud belt by day and at sunset; the signs and gantries;
the six cars' silhouettes from the chase camera by day; the seat (the owner's, as is); Ultra's sunset.

## Ultra, so far

- `i5n-hill` (day): 1,010 calls, 4,215,799 triangles. Reads well; the pavement's repeat (7).
- `22e-crush-night`: 1,622 calls, 5,096,383 triangles. The lamps' white bloom (3), the lid (10); one street lamp lit in
  the whole frame.
- `91e-canyon-rain`: 945 calls, 5,926,811 triangles. The flat pale sheet (6).
- `73n-summit-sunset`: 813 calls, 3,982,115 triangles. The best frame of the three; no shadows from the trees, the
  posts or the barrier (2).

## Phase 2, in order

1. Retro's lamps (1). 2. The shadows' reach, Retro and Ultra (2). 3. Ultra's tail lamps (3), then the pavement's
repeat (7) if the time allows. Each with before/after pairs from the same camera and the frame's counts; a change that
does not read better in the frames is dropped.
