# The max-graphics pass, 2026-12-07

Branch `claude/max-graphics` (from `claude/pursuit-one`, with freeway pass 5 and the cars at night merged in at
94c3ede8). Brief: `owner-refs/briefs/max-graphics-freeway-cars-2026-12-07.md`. The audit and its ranking, with the
realism-first re-rank the owner asked for at 11:35 AM PT: `AUDIT.md`. Not merged, no pull request, nothing published.

## Builds (frozen copies; every frame and test ran from one)

| Tag | Source | What it is |
|-----|--------|------------|
| m0 | 94c3ede8 (pursuit-one, merged) | the start |
| m1 | 4256013b | + Retro's headlamps reach |
| m2 | 20ce4edc's shadow change only | + the shadow box ahead and wider |
| m3 | 20ce4edc | + the wet road, the pavement's drift, the brake lamps' level |
| m4 | fa0df1ee | m3 without the drift (dropped) |
| m5 | 6519c810 | m4 without the brake lamps' level (dropped): **the final**, md5 `3110f9d7...` |

## What changed, worst first

### 1. Retro Low: the headlamps lit nothing past 4.5 m (`src/game/render/style.ts`)

The toon lighting banded a spot lamp's distance falloff in four even steps, so everything past the first step got
none: the car's own beams ended at the painted pool and traffic ahead stayed unlit. The reach is now banded in ratio
steps (`retroReach`), the cone keeps its bands, and the pavement takes the lamps only past the painted pool's 40 m
(inside it the pool is the light, as the car pass left it).

Measured on SR-55 at I-5, night (`pair-1-retro-lamps-lampsp-55n-5.jpg`): a truck's back 55 m ahead 78, 84, 110 ->
198, 195, 195; the road 45-70 m ahead 37, 40, 49 -> 56, 57, 61; the road under the camera unchanged. Draw calls and
triangles the same on all eight pairs (759 / 1,191,519 on that frame).

Pairs: `pair-1-retro-lamps-lampsp-{55n-5,crush5-truck,405-wall,241-summit,crush5-seat,405-traffic-hyper}.jpg`,
`pair-1-retro-lamps-lampsl-{crush5-truck,405-wall}.jpg`.

### 2. Shadows ended 22 m (Low) or 34 m (Ultra) from the car, half of that behind the camera (`src/game/env/Environment.ts`)

The sun's shadow box was centred on the car. For a camera riding with the car (within 16 m) it now sits 0.6 of its
half-width ahead along the view, still snapped to the light's texel grid; Ultra's half-width goes 34 -> 44 m and the
2048 map's 28 -> 32 m (Low stays 22 m). So shadows now reach about 35 m ahead on Low and 70 m on Ultra, where they
were 22 and 34.

On Ultra a deck's shadow now lies across the road 30 m before the car reaches it, the sound wall and the barrier
shade the shoulder, and a car 45 m ahead has a shadow (`pair-2-shadows-shu2-405-deck-30.jpg`,
`pair-2-shadows-u-405-traffic.jpg`). On Retro Low the gain is a thin band at the deck (`pair-2-shadows-shr2-405-deck-30.jpg`).

Cost (draw calls / triangles, same camera):

| Frame | Before (m1) | After (m2) |
|-------|-------------|------------|
| Ultra, 30 m before a deck | 1,237 / 3,704,805 | 1,242 / 3,807,473 (+2.8 %) |
| Ultra, 50 m before a deck | 1,234 / 3,597,173 | 1,239 / 3,615,327 |
| Ultra, heavy traffic | 1,017 / 4,756,695 | 1,019 / 4,788,415 |
| Ultra, SR-73 summit, sunset | 820 / 3,985,895 | 822 / 3,990,543 |
| Retro Low, 30 m before a deck | 436 / 858,359 | 437 / 857,289 |
| Retro Low, from the seat | 395 / 828,587 | 396 / 827,517 |
| Retro Low, before an overpass | 460 / 1,236,633 | 460 / 1,236,983 |
| Retro Low, heavy traffic | 444 / 1,251,993 | 442 / 1,250,547 |
| Retro Low, sideways | 470 / 886,425 | 471 / 887,355 |

Retro Low is level (within two calls and 0.1 % either way: the shadow pass draws a different slice of the same road,
and the traffic is not placed to the metre between runs). Ultra rises by up to five calls and 2.8 %.

Pairs: `pair-2-shadows-{shu2-405-deck-30,shu2-405-deck-50,u-405-traffic,u-73-summit-sunset}.jpg` (Ultra),
`pair-2-shadows-{shr2-405-deck-30,shr2-405-deck-30-seat,shr-405-overpass-before,shr-405-traffic}.jpg`,
`pair-2-shadows-shrl-405-deck.jpg` (Retro Low).

### 3. A wet road was lighter than a dry one (`src/game/world/Roads.ts`, `setWet`)

In rain the pavement turned into a pale sheet on the realistic looks (the environment map's share was raised while
the colour stayed) and did not change at all on Retro. Wet pavement is now darker than dry (asphalt to 0.40 of its
colour, concrete 0.48, the shoulder 0.50), smoother (roughness 0.28 and 0.34), and takes at most half as much again
of the map. The far road still goes pale at a grazing angle, as wet roads do; near the car it is dark.

Whole-frame mean, SR-91 canyon, rain: the standard look 127, 142, 151 -> 112, 127, 136; Retro Low 111, 110, 113 ->
102, 101, 104. Counts the same in every pair (Ultra canyon 943 / 5,926,943 both; Ultra night rain 1,618 / 4,994,971 ->
1,622 / 4,996,251, the traffic).

Pairs (after = m4; the final differs from m4 only in the traffic's brake lamps):
`pair-3-wet-road-{uw-canyon-rain,uw-crush22-night-rain,sw-canyon-rain,rw-canyon-rain,rw-crush22-night-rain}.jpg`.

## Tried and dropped (not in the final)

- **The pavement's tone drifting over the world** (two world-space noises, up to 9 % of the colour, to break the
  tile's repeat on Ultra): the same camera reads the same with and without it
  (`pair-dropped-pavement-drift-u-405-deck.jpg`). The repeat is the tile's own light and dark wheel paths; it needs a
  second texture or a blend of two scales, not a tint.
- **The traffic's brake lamps at 1.7 instead of 3.2 through the tone map** (the audit's white-blooming lamps): the
  night pair reads the same, red lamps with a pale core either way (`pair-dropped-brake-lamps-uw-55n-5-night.jpg`).
  The frame had no car braking hard in view, so this was not proved either way; it went back to the start's.

## The check added

`tests/regression.mjs`, render group: "max graphics: the shadow box ahead of the car along the view; a wet road darker
than dry; Retro's lamps reach in ratio bands". It fails on the start build and passes on the final.

## Tests

`GAME_HTML=<frozen copy> node tests/regression.mjs --only=boot,render,perf,pursuit,scarlatta` and
`--only=phone "--check=hood from the seat|sleeves|forearms|steering wheel centre"` (`scripts/tests.sh`).

| Build | Groups | Phone |
|-------|--------|-------|
| m0 (the start) | 93/93 | 6/6 |
| m5 (the final) | **92/94** (the new check among the 94; perf all passed) | 6/6 |

The two that failed in the final's run, both in checks no change here touches, both timing under a shared machine,
both of them the ones freeway pass 5 recorded the same way: "Pursuit pickups: driving through one puts it in hand ..."
(the round key still showed the last check's Clear Path) and "the Founder Edition's lights wake on the start line ..."
(the sweep's progress read frame by frame). Run again alone on the same copy
(`--only=pursuit,render "--check=Pursuit pickups|Founder Edition's lights wake"`): **5/5 passed**, both among them.

`dist/artifact.html` of the final has exactly one `data-build="owner-test"`. `npx tsc --noEmit` is clean (the build
runs it).

## What looks worse, or is traded

- Retro Low in rain is darker overall (the road's two tones drop about 9 levels by day); the lane marks stand out
  more, the picture is less bright.
- With the box moved ahead, shadows now end about 9 m behind the car on Low (18 m on Ultra). A camera riding with the
  car does not see that; the garage, the photo camera and any camera further than 16 m keep the box centred.
- Ultra's shadow texel is 1.3 times coarser (88 m across 4096 instead of 68): shadow edges are slightly softer.
- Retro's lamps now light the backs of traffic and walls ahead in flat bands; a white truck's back goes near white at
  55 m.

## For the cockpit interiors pass (`claude/cockpit-interiors`)

Nothing in the cabin files was touched here. From the audit's frames:

- The audit ranked nothing in the cabins (the seat is the owner's, as is; the cabins at night were the cars-night
  pass's). Its left list stands: at night the area under the wheel and the footwells are still dark on Ultra.
- Retro Low's hood camera shows the bonnet as a flat slab on some cars (the audit's item 4): the body, so not that
  pass's, but it is seen from the same seat-side cameras.
- The shadow box change above moves the sun's shadows ahead for the seat camera too; the cabin from the seat was
  checked only by the phone group's hood, sleeves, forearms and wheel-centre checks.

## What is left, ranked for the next pass (realism first)

1. **Reflections of the real surroundings** (audit R3): paint, glass and the wet road reflect one generic sky map. A
   local probe (a small cube map re-rendered near the car every few seconds, Ultra first) would put the walls, decks
   and sky colour of the place on the car. A new pass: rendering architecture.
2. **Night lit by lamps** (R4): street lamps are painted pools and glints, not lights; cars' headlamps do not light
   each other on the realistic looks. A lamp light pass (clustered or a light texture on the road). Also the brake
   lamps' bloom on Ultra, with a frame that holds a car braking in view.
3. **The pavement's repeat on Ultra** (R5): a second scale of the tile, or a second texture, blended by world position
   (the tint tried here does not do it).
4. **Rain under a clear sky**: in rain the sky stays blue with fair-weather clouds on every look; an overcast sky, a
   lower sun level and wet verges would make the dark road agree with its light.
5. **Shadows further out**: a second, coarse shadow box (a cascade) for decks and walls 70-300 m ahead; the far
   bridges still have only the decal shade.
6. **The low-polygon roadside** (R6): faceted trees, offices that are boxes with a window texture, smooth green hills;
   new tree and building sets within the budget, with batching and stand-ins (pass 5's left list).
7. **Haze and the range** (R7): the haze is by distance alone (no height, no sun glow in it) and the range is the same
   ring everywhere; haze by height and toward the sun, the range from the real terrain, and the sea where the coast
   roads see it.
8. **The day's tone** (R8): the concrete road in full sun is near white next to a pale sky, with little contrast
   between lit and shaded sides; the sun and sky balance and the exposure, on pairs for the owner's eye.
9. **Retro Low, broken things only**: the hood camera's bonnet is a flat slab on some cars; the lamp pools' edges are
   smooth against the banded light; the hills wash out toward the horizon.

## Scripts

`scripts/shoot.mjs` (a job list's frames from a frozen build, with freeway pass 4's library), `run.sh`, `tests.sh`,
`logstats.py` (the counts from the logs), `sheet.py`, the job lists (`jobs-*.json`) and the pair lists
(`pairs-lamps.json`, `pairs-rest.json`; sheets by `../freeway-pass4/scripts/pairs.py`). Counts per pair:
`pairs-stats.json`, `pairs-stats-rest.json`.
