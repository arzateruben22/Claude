# Freeway graphics, pass 5 (2026-12-07)

Owner, 2026-12-07: "keep rendering freeway graphics and car graphics both outside and inside", "Keep rendering
graphics". Brief: `owner-refs/briefs/freeway-pass5-2026-12-07.md`; method: `owner-refs/briefs/graphics-passes-2026-12-01.md`.
Branch `claude/freeway-pass5`, cut from `claude/pursuit-one` at `0e915fcc`. Car bodies, paint, cockpits, the garage,
the menu and the people are not touched, nor the reach of Retro's beams (`LIGHTS_BEGIN`). No new render pass.

The brief's order, worst first, one repair round at most per item: (1) pass 4's unshot item-4 patch, (2) Ultra's range
by day, (3) pass 4's "looks worse" list, (4) pass 3's leftovers.

Frames are a phone's: 390x844 upright and 844x390 sideways, device pixel ratio 2, headless Chromium with SwiftShader,
the car placed with the `window.__game` hooks at passes 1-4's cameras (`scripts/`: pass 4's `lib.mjs`, `shoot.mjs`,
`pairs.py` and `diff.py`, with a horizon camera by day, a connector with no street lamps at night, a road picked by its
id, and a brightened crop for the night sky; `lampscan.mjs` maps where the lamps are; `logstats.py` reads the counts
from the shoots' logs). Each build was frozen once (a copy of `dist`) and every frame and test run from the copy. Calls
and triangles on every sheet are the game's own per-frame count (every pass of the main view, `Game.draw`).

| Build | Is |
|-------|----|
| b0 | the start (`claude/pursuit-one` at `0e915fcc`) |
| b1 | + pass 4's patch: its Environment half as written, its Retro pool half rebased onto the car pass's pool (`b0ea912d`) |
| b2 | + items 2 and 3 (`b83e6ca1`): the foothills, the road's lamp glints by the nearest lamp, the oleander's flowers |
| b3 | b2 without the Retro pool half (dropped, item 1) = the branch's final source (`c6b96886`) |

b2 and b3 differ only in the Retro pool, which draws only at night on Retro, so b2's Retro day and standard frames
stand for b3's.

## What is in this folder

- `pair-<item>-<change>-<frame>.jpg`: each pair side by side, before left, each captioned with its build and that
  frame's calls and triangles; most with a crop under them (enlarged, or brightened where it says so).
- `pairs-stats.json`: every pair's two frames' counts, with the road chunks, tiles and traffic streamed in and the
  lamps lit.
- `lampscan-all.json`: where the street lamps are not (item 3).
- `scripts/`: as above; `pairs-item1.json` and `pairs-item23.json` are the pair lists.

## What changed, worst first

### 1. Pass 4's unshot patch (`../freeway-pass4/pass5-item4-wip.patch`): one half kept, one dropped

**Retro Low's beam pool at night: dropped.** The patch eased the pool's hard cut over 0.3 of the falloff and kept pass
2's strength (0.6 of it by the bumper). Since it was written, the car pass (`d927118e`) replaced that same line with a
ramp from nothing at the cut to full. Rebased: the patch's expression put in place of the car pass's, with the car
pass's cut (`rC`), and shot against it (b0 = the car pass's ramp, b1 = the patch).

- **Measured** (luminance, 8 x 8 px means every 30 px from the pool's edge in): from the seat, b0 `43 60 81 103 122
  136 147`, b1 `43 54 87 115 128 137 145`; from the chase camera (every 20 px), b0 `39 56 72 95 113 123`, b1 `38 48
  80 108 121 129`. The patch's ease is shorter: its pool rises in two steps to a flat grey middle with a narrow
  dithered rim, the "grey puff with an outline" the car pass had already softened. The car pass's ramp reads better
  in every frame (night-traffic, night-seat, night-traffic-sideways), so `style.ts` is the car pass's again.
- **Final build** (b3): the pool's row from the seat is b0's within a level (`44 60 81 103 122 136 147`).
- **Pairs.** `pair-1-pool-dropped-night-traffic`, `-night-seat`, `-night-traffic-sideways` (kept left, dropped right);
  `pair-final-retro-night-night-traffic` (b0 → b3, the pool as it was).

**Ultra and standard's night sky: kept** (`src/game/env/Environment.ts`, `skyGlow` in `tameSky`, `NIGHT_GLOW`,
`RANGE_NIGHT`; the game's sky only, with `nightLights`). As the lamps come on, the visible sky takes a glow of the
haze's colour low down (1.4x the haze, gone by 24 degrees up), and the range goes to half its colour, a silhouette
against it. Applied as written; it applied cleanly.

- **Measured** (one column down the sky to the range, b0 → b1). Ultra at night (ultra-night): the sky low down
  `0,0,0 1,0,0 2,1,0` → `1,2,4 2,4,8 4,6,12 6,8,16`; the range `5,7,14` and `11,12,18` → `4,4,6` and `9,8,10`.
  Standard Low (std-night-traffic): sky `0,0,0` → `1,2,4`..`3,6,14`, the range `1,3,11`/`1,4,12` → `0,1,4`; sideways
  (std-night-sideways): sky `0,0,0` → `1,1,4`..`2,4,11`, the range `1,3,11`..`2,4,13` → `0,1,4`. The cloud deck's
  undersides now read against the glow instead of hanging as a dark lid over a lighter band, and the ridge line is a
  dark edge against the glow (the sheets' brightened crops show it; at the real level it is a few levels).
- **Sunset is unchanged** (the glow follows the lamps' night factor, 0 at sunset): ultra-sunset b0 → b1 differs by a
  mean of 1.7 (the drifting clouds, the grain and the flare).
- **Pairs.** `pair-1-night-sky-ultra-night`, `-ultra-signs-night` (sideways), `-std-night-traffic`,
  `-std-night-sideways` (each with the horizon brightened 4x under it), `-ultra-sunset`.
- **Cost.** None: the same calls and triangles on every night frame (ultra-night 1,039 / 4,892,373 on both,
  std-night-traffic 392 / 839,807, std-night-sideways 577 / 995,215). A uniform and a smoothstep in the sky's shader.

### 2. Ultra's range by day: foothills in front of it

`src/game/env/Environment.ts` (the mountain ring's mesh, `FOOT_R`, `FOOT_K`, `FOOT_CREST`).

- **Why.** By day the ring read as one slate-blue tone from foot to ridge (Ultra: 153,172,194 at the crest to
  170,185,200 at the foot, one smooth gradient): a single cut-out with nothing in it.
- **What.** A second, nearer and lower line of foothills in the same mesh (radius 0.86 of the ring's, its own noise),
  its crest darker and a little bluer than the far crest (0.6, 0.65, 0.78 against 0.74, 0.79, 0.9), its foot the haze.
  It is held under the far crest in every direction (at most 0.8 of the far ridge's height as seen from the middle),
  so the sun still sets behind the far ridge (`ridgeAltitude`) and the range's sunset and night colours apply to both.
- **Measured** (one column through the range): Ultra (ultra-horizon-day, b0 → b3) where the foothills stand
  166,182,199 / 170,185,200 → 140,161,187 / 151,170,191, the far range above them unchanged; standard Low 166,182,199 /
  171,186,201 → 141,161,187 / 150,169,191; Retro Low 165,182,206 / 173,186,206 → 140,162,189 / 156,170,197. Two ridge
  lines, the far one paler, as haze layers a real range. At sunset (Retro's dusk slate, Ultra's lilac) the foothills
  are a darker silhouette in front; at night they are under the darkened range.
- **Pairs.** `pair-2-foothills-ultra-horizon-day`, `-ultra-horizon-day-sideways`, `-ultra-sunset`, `-std-sky-day`,
  `-std-sky-day-sideways`, `-sky-day`, `-sky-day-sideways`, `-sky-sunset`, `-sky-sunset-sideways`. The Retro cloud belt
  drifts with the clock, so its clouds sit elsewhere in each pair.
- **Cost.** 512 triangles wherever the ring draws, no draw call (the same mesh and material; it was already left out
  of Ultra's AO pass). Measured: every Retro and standard pair shot in the same session order is +512 triangles, calls
  equal (ramp 513 / 1,085,943 → 1,086,455; sky-day-sideways 415 / 890,839 → 891,351; std-sky-day 329 / 571,153 →
  571,665; ultra-horizon-day-sideways 1,418 / 5,142,781 → 5,143,293; ultra-sunset b1 → b3 1,302 / 4,805,413 →
  4,805,925, its sheet being b0 → b3, 1,301 / 4,805,125 → 1,302 / 4,805,925). Two pairs differ by more, from the session's order: the
  upright Retro day and sunset frames (b0's session had been to the seat camera first; b2's had not: 389 / 848,037 →
  388 / 844,949) and Ultra's horizon by day (b0's second frame, b3's first: 1,301 / 4,970,181 → 1,302 / 4,970,981, the
  same extra call and 288 triangles as b0 → b1 at sunset, where nothing was added).

### 3. Pass 4's "looks worse" list

**The lamp glints on roads with no lamps: fixed** (`src/game/world/Roads.ts` `lampLight`, `setWet`;
`src/game/Game.ts` `weatherTick`).

- **Where it happens** (`scripts/lampscan.mjs` on b0: every light standard's pool as `Roads` places them, then every
  road walked every 50 m). The 20 freeway carriageways carry 9,651 lamps and are lit end to end: no stretch of 150 m
  with no lamp within 60 m but six (nearest 60-79 m). The ramps and connectors are not: of 1,267 roads, 38 stretches of
  300 m or more (30.9 km) have no lamp within 150 m, 13 none within 300 m (the CA-241 North connector, 4 km, is one;
  `lampscan-all.json`). There the road took the environment map's lamp glints as if under the lamps.
- **What.** At night the road's asphalt, concrete, shoulder and paint take the environment map in step with how near
  the nearest lamp is: all of it within 90 m, none past 160 m (by the lamps' night factor; by day, and on Retro, which
  has no map, nothing changes). The nearest lamp is looked for again when the car has moved 10 m or a chunk came or
  went (the built chunks' lamp lists, a few hundred points).
- **Measured** (the CA-241 North connector at night, `dark` in `shoot.mjs`, b1 → b3): on Ultra the road by the car
  4,4,5 → 1,2,3 and ahead 14,6,6 → 12,4,4; the painted lines past the beams' reach, white 90,95,109 → 61,70,93 and
  yellow 90,81,29 → 60,59,19, where the beams light them 143 → 141 (unchanged); the verge beside 28,25,20 → 28,24,20.
  Standard Low the same (road 4,4,5 → 1,2,3). The beams' pool now stands out from the unlit road ahead, where the lines
  had glowed evenly to the horizon. A small change at the real level: the sheets' crops are brightened 3x. On a lit
  freeway nothing moves: ultra-night b1 → b3 the road 22,22,24 in both (the frames differ by a mean of 0.44, 0.1% of
  pixels over 8: the foothills and the grain), std-night-traffic b1 → b2 a mean of 0.04.
- **Pairs.** `pair-3-lamps-ultra-dark-night`, `-std-dark-night` (with the road brightened 3x under them),
  `-ultra-night`, `-std-night-traffic` (lit: unchanged).
- **Cost.** None in calls or triangles (std-dark-night 234 / 228,341 → 228,853: the foothills' 512); a loop over the
  built lamps every 10 m on the CPU.

**The oleander's flowers: fixed** (`src/game/road/props.ts` `mats.shrub`).

- **Why.** Pass 4's albedo for the shrubs on Retro (0.4, the leaves' fix) took the flowers' pink down with the leaves,
  to a dull mauve.
- **What.** The shrub material carries a line for the toon twin only (`#ifdef TOON`; the realistic looks compile it
  out): a face redder than it is green is a flower and takes the albedo back out.
- **Measured** (ramp-sideways, the bush's pixels, b0 → b2): the flowers 154,89,114 → 217,142,175, the leaves 66,84,60
  in both.
- **Pair.** `pair-3-oleander-ramp-sideways` (4x crop).
- **Cost.** No call or triangle (ramp-sideways 554 calls in both; +512 triangles, the foothills). The shrubs now have
  their own shader program on each look (their own cache key), compiled once with the rest.

**The doubled cloud bases on Retro: noted, not changed.** Where a cloud stands 16 texels (2.6 degrees) or more above
another it overlaps, both bases show, one over the other (`pair-2-foothills-sky-sunset`, right, and
`-sky-day-sideways`, left). Merging further would pull high clouds down by several degrees, and painting near over
far is pass 4's rejected first cut (slabs across lit bodies). It reads as two clouds, one behind the other, more than
as a fault; a belt that knows which cloud is in front would be a new generator, not a cheap fix.

### 4. Pass 3's leftovers

Pass 3's "What is left" (`../freeway-pass3/README.md`): the environment map's ground (done, pass 4 item 1), GTAO's
normal pass (done, pass 4 item 3), the cloud steps and the wall in a deck (pass 4 item 2), the Retro oleander's green
(pass 4), Ultra's range lighter than the night sky (item 1 above). What remains is a lamp light pass, far shadows, and
batching and stand-ins for Ultra: each a new render pass or a budget decision, outside this pass's limits (and
rendering architecture under the triage rule). Nothing changed here.

## Tests

`GAME_HTML=<frozen copy>/top-speed-ultra.html node tests/regression.mjs --only=boot,render,perf,pursuit`, on the
frozen copies (other agents' jobs shared the machine; the start's run overlapped this pass's shooting):

| Build | Result |
|-------|--------|
| b0 (the start, `0e915fcc`) | **77/78** (boot 18/18, pursuit 9/9, render 28/29, perf 22/22). Failed: "the Founder Edition's lights wake on the start line: dark, a 1.2 s sweep, then steady; ...": the sweep's progress read frame by frame, on the untouched start build |
| b3 (the final: source at `c6b96886`, unchanged since; md5 `93de7530...`) | **75/78** (boot 18/18, pursuit 8/9, render 27/29, perf 22/22). The start's failure passes here. Failed, each passing when run again on the same copy: "Pursuit pickups: driving through one puts it in hand ..." (the round key showed the last check's Clear Path before any pickup; the whole pursuit group again: **9/9**); "OC Hypercar: seat, beams from the blades, ... turn signals ..." (no signal on two low-speed turns; again: pass, "turns at 2.56 and 2.65 m/s signal -1, 1"); "recovers from a lost WebGL context" (a 15 s wait timed out; again: pass, 20.8 s) |

The final run shared the machine with four other agents' shoots and suite runs (load average 11-17 on 4 cores);
none of the three touches the sky, the range, the road's materials or the shrubs, and none failed twice.
`npx tsc --noEmit -p tsconfig.game.json` clean on every build (the build runs it). `dist/artifact.html` of the final
build has exactly one `data-build="owner-test"`.

## What looks worse, or is traded

- The foothills add a second ridge line everywhere the range shows, on every look and hour; some may prefer the
  single far range. At sunset on Retro they are a darker slate band in front of the dusk silhouette.
- The night glow is the haze's navy, so on standard Low and Ultra the sky low down is a few levels lighter than the
  black it was; the stars low down sit on navy, not black.
- On an unlit connector at night the road and its paint past the beams go darker (the lines far ahead dimmer): right
  for a road with no lamps, but less to see.
- The oleander's flowers on Retro are a brighter pink than pass 4 left them (as before pass 4).

## What is left

- Retro's doubled cloud bases (above): a new belt generator if wanted.
- The cabins' darkness at night (the brief's "not this pass": the car pass's night recheck).
- The light pass, far shadows, batching and stand-ins (pass 1's proposals; rendering architecture).
