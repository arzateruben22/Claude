# Futuristic Anaheim: neon buildings, signs and wet streets

Owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and signs throughout
Anaheim". Brief: [`owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md`](../../../owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md).
Branch `claude/anaheim-cyberpunk-2026-12-16` from `claude/pursuit-one` at `8c2c5bef6`. Not published.

All frames are headless Chromium (SwiftShader, software rendering) through Playwright. No phone or GPU was used, so
nothing here is a frame rate on real hardware.

## What changed

- **Buildings** (`src/game/anaheim/Cyber.ts`, `Blocks.ts`, `Footprints.ts`). Every district lot keeps its real
  footprint, orientation and height, and gets one deterministic look from its seed:
  - dark glass and metal curtain walls;
  - neon corner tubes, floor bands and parapet lines on about two buildings in three, in six colours (cyan,
    magenta, electric purple, amber, mint, ice);
  - five patterns of lit windows at night (warm and cool white);
  - rooftop crowns on buildings of 14 m and up: masts with blinking red beacons, halos, stepped setbacks, sign
    frames;
  - blade signs, rooftop signs and glowing canopy lips on low buildings and shops.
  - The resort's guest wings (`Resort.ts`) go platinum and ice blue with a neon roof line and invented hotel names.
- **Signs** (`src/game/anaheim/Neon.ts`). Everything is on one 1024 x 1024 atlas, painted once and cached, and drawn
  as one mesh, so every sign in the tile window costs one draw call.
  - There are 25 invented shop and service names in English and Spanish, plus the game's own brands (OC ULTRA,
    ROSSINI, TEMPESTA, FOLATA, VELA E) on billboards and on overhead gates over Lincoln, Harbor and State College.
  - Some signs flicker, one arrow blinks and one strip scrolls; reduced motion stops all three.
  - By day the signs are plain paint lit by the sun; they glow at dusk and night.
- **Wet streets at dusk and night** (`StreetMesh.ts`, `Neon.ts`, `Game.ts`).
  - The asphalt goes darker and glossy, with a sheen of the sky's colour.
  - The colours of signs and lamps run down the road as additive streaks. A streak is as long as the light's mirror
    image would be, and fades near the car so nothing glows under it.
  - Looks only: grip is unchanged.
  - Rain and night take the larger wet value, never the sum. Rain by day makes the streets wet but draws no streaks.
  - Not on the freeways.
- **Both graphics choices.**
  - Ultra: curtain glass, HDR neon through the existing bloom (the threshold is unchanged, so road signs, mirrors and
    the HUD stay readable), smooth streaks.
  - Retro Low: flat, saturated tubes, dark sign panels with bright letters, a hard sheen band and dashed flat
    streaks.
  - A runtime uniform (`urbanRetro` / `signRetro`) picks the look on every tile, including tiles that stream in after
    the Retro stylizer has run.
- **Adaptive quality.** Once the frame governor steps down at all, the crowns and beacons collapse, the streaks hide
  and the flicker stops.
- **Unchanged.**
  - Vega & Vinnie's (Claudina.ts) and the Diamond lot (Lot57.ts, VenueLots.ts) keep their own buildings and signs.
    The Lot 57 compound's district buildings keep their old paint, with no neon.
  - Signals, gantries, street-name and direction signs, the map attribution, roads, collisions, traffic and the
    freeway.
- **Cost.** No new lights. Two new materials (signs, streaks), one new 1024 texture, and two new draw calls in
  Anaheim. The trims and crowns go into the existing tile batches, using the spare paving code, with no new attribute.

## Frames (1280 x 720, device scale 1, JPEG 80)

`scripts/shoot.mjs <game.html> <out dir> <tag>` starts Free Drive from the menu (Anaheim: Harbor Blvd). At each spot
it places the car with the city graph's own `locate`, snaps the hour and weather, and shoots from the chase camera
with the car stopped. START is the build at `8c2c5bef6`; final is this branch. The four spots:

- **lincoln:** East Lincoln Ave downtown, the main corridor.
- **harbor:** Harbor Blvd northbound, the resort corridor.
- **ballpark:** State College Blvd by the ballpark.
- **side:** South Olive St, a side street off Lincoln.

| | START | final |
| --- | --- | --- |
| Ultra, day and night, 4 spots | `start/start-<spot>-{day,night}-ultra.jpg` | `final/final-<spot>-{day,night}-ultra.jpg` |
| Retro Low, day and night, 4 spots | `start/start-<spot>-{day,night}-retro.jpg` | `final/final-<spot>-{day,night}-retro.jpg` |
| Night rain, Ultra, Lincoln | `start/start-lincoln-night-rain-ultra.jpg` | `final/final-lincoln-night-rain-ultra.jpg` |
| Phone 375 wide (DPR 2), night, Retro Low, Lincoln | `start/start-phone-lincoln-night-retro.jpg` | `final/final-phone-lincoln-night-retro.jpg` |

Compare sheets put START and final side by side:

- `compare-ultra.jpg` and `compare-retro.jpg`: one row per spot, in the order START day, final day, START night,
  final night.
- `compare-extra.jpg`: night rain.
- `compare-phone.jpg`: the phone.

Note: the frames were shot before the capsule hotel's sign was renamed from CAPSULA 88 to CAPSULA 27 (a text change
on one atlas cell; that sign is not in any of the frames).

## Frame cost, START → final

These are `renderer.info` after warm-up and the GPU memory model (`tests/gpu-mem.mjs`), from `start/start-stats.json`
and `final/final-stats.json`:

| Frame | Draw calls | Triangles | GPU memory model (MB) |
| --- | ---: | ---: | ---: |
| lincoln-day-ultra | 306 → 308 (+0.7 %) | 659,728 → 666,724 (+1.1 %) | 475.6 → 481.4 (+1.2 %) |
| lincoln-night-ultra | 308 → 311 (+1.0 %) | 647,962 → 656,016 (+1.2 %) | 475.6 → 481.5 (+1.2 %) |
| harbor-day-ultra | 307 → 309 (+0.7 %) | 645,890 → 649,012 (+0.5 %) | 474.7 → 480.2 (+1.2 %) |
| harbor-night-ultra | 309 → 312 (+1.0 %) | 645,852 → 649,366 (+0.5 %) | 474.7 → 480.2 (+1.2 %) |
| ballpark-day-ultra | 309 → 311 (+0.6 %) | 674,590 → 679,368 (+0.7 %) | 475.5 → 481.1 (+1.2 %) |
| ballpark-night-ultra | 311 → 314 (+1.0 %) | 674,536 → 679,962 (+0.8 %) | 475.5 → 481.1 (+1.2 %) |
| side-day-ultra | 303 → 304 (+0.3 %) | 643,077 → 654,371 (+1.8 %) | 475.7 → 481.7 (+1.3 %) |
| side-night-ultra | 305 → 308 (+1.0 %) | 648,999 → 658,791 (+1.5 %) | 475.7 → 481.7 (+1.3 %) |
| lincoln-day-retro | 163 → 164 (+0.6 %) | 246,947 → 250,689 (+1.5 %) | 131 → 136.8 (+4.4 %) |
| lincoln-night-retro | 167 → 169 (+1.2 %) | 235,465 → 240,265 (+2.0 %) | 131 → 136.9 (+4.5 %) |
| harbor-day-retro | 164 → 165 (+0.6 %) | 239,893 → 241,519 (+0.7 %) | 129.4 → 134.8 (+4.2 %) |
| harbor-night-retro | 168 → 170 (+1.2 %) | 240,131 → 242,149 (+0.8 %) | 129.4 → 134.9 (+4.3 %) |
| ballpark-day-retro | 167 → 168 (+0.6 %) | 259,981 → 262,761 (+1.1 %) | 130.2 → 135.7 (+4.2 %) |
| ballpark-night-retro | 171 → 173 (+1.2 %) | 260,203 → 263,635 (+1.3 %) | 130.2 → 135.7 (+4.2 %) |
| side-day-retro | 163 → 163 (+0.0 %) | 245,248 → 246,918 (+0.7 %) | 130.7 → 136.3 (+4.3 %) |
| side-night-retro | 167 → 169 (+1.2 %) | 245,566 → 251,610 (+2.5 %) | 130.7 → 136.7 (+4.6 %) |
| lincoln-night-rain-ultra | 308 → 311 (+1.0 %) | 659,730 → 667,784 (+1.2 %) | 475.7 → 481.5 (+1.2 %) |
| phone-lincoln-night-retro | 163 → 165 (+1.2 %) | 241,219 → 245,505 (+1.8 %) | 112.5 → 118.3 (+5.2 %) |

## Tests

Frames shot 6:09 to 6:16 PM PT and tests run 6:17 to 6:57 PM PT on 2026-12-16. Browser tests ran one at a time on
the frozen final build; START is the base build at `8c2c5bef6`. The base Node numbers come from a detached checkout of `8c2c5bef6`.

**The three budget tests (browser), START → final**

| Test | START | final |
| --- | --- | --- |
| `tests/anaheim-budget.mjs` (preset switch and recovery at the heaviest tile window, East Gene Autry Way) | PASS. Retro Low 114.8 MB (peak 130), Ultra 238.4 MB, back on Retro 117.6 MB; heaviest window 4,650,238 bytes | PASS. Retro Low 120.5 MB (+5.0 %, peak 130), Ultra 244.2 MB (+2.4 %), back on Retro 123.4 MB (+4.9 %); heaviest window 4,951,838 bytes (+6.5 %) |
| `tests/anaheim-overlap-budget.mjs` (freeway and district joined) | PASS. Retro Low 115.7 MB, Ultra 302.8 MB peak, back on Retro 116.2 MB | PASS. Retro Low 121.2 MB (+4.8 %), Ultra 308.3 MB peak (+1.8 %), back on Retro 121.7 MB (+4.7 %) |
| `tests/phone-budget.mjs` (393 x 852 at DPR 3, the default graphics) | menu 379 calls, 548k triangles, 111.1 MB (peak 117.3); Pursuit run 379 calls, 804k triangles, 119.3 MB (peak 130); no page errors | menu 395 calls, 553k triangles, 102.1 MB (peak 115.2); Pursuit run 379 calls, 808k triangles, 119.3 MB (peak 130); no page errors |

On the phone test, the menu's draw count and memory move from run to run (its textures and render targets differ
between these two runs too). The Pursuit run's memory is the same 119.3 MB. "Pursuit adds" reads 8.2 → 17.2 MB only
because the menu's figure fell.

The regression suite's phone memory check (`--only=phone`, 393 x 852 at DPR 3) passed. Retro Low was 102.2 MB, and
the switch to Ultra peaked at 273.5 and 274 MB against the 350 MB budget.

**The other checks (final build)**

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | clean |
| `npm run build` | built: 5504 KB js, `dist/top-speed-ultra.html` 13.6 MB |
| `node tests/anaheim-neon.mjs dist/top-speed-ultra.html` (new) | PASS (see below) |
| `node tests/anaheim-art.mjs` | PASS. Peak tile 60,152 → 65,066 triangles (+8.2 %) and 3,308,168 → 3,593,180 bytes (+8.6 %); cap 12 MB |
| `node tests/anaheim-footprints.mjs` | PASS. Rectangular-lot triangles 32,543 → 35,403 (+8.8 %), 41 crowns. The test's cap moved from 34,100 to 35,800 (START + 10 %, the owner's allowance) |
| `node tests/anaheim-depth.mjs` | PASS. Facade geometry over all 7,960 lots 315,983 → 371,383 triangles; near-only 138,248 |
| `node tests/anaheim-resort.mjs` | PASS. Frontage 13,060 / 5,022 → 13,060 / 5,036 triangles |
| `node tests/anaheim-canopy.mjs` | PASS (unchanged) |
| `node tests/anaheim-lamplight.mjs` | PASS |
| `node tests/anaheim-network.mjs` | PASS: 8 physics drives and 14 exit-to-venue itineraries |
| `node tests/anaheim-evening.mjs` | PASS |
| `node tests/anaheim-visibility.mjs` | PASS: forward, rear, simulation, pursuit and freeway |
| `node tests/anaheim-park.mjs <build>` | PASS. V&V, Lot 57 and stoppage: park in place, walk and drive back; 0 blackouts, 0 fades |
| `node tests/anaheim-park.mjs <build> --staged` | PASS |
| `node tests/transitions.mjs <build>` | FAIL "a clean car can score exactly once" (0 !== 1). START fails the same assertion with the same output (`logs/start-transitions.log`), so it is not from this change. The Anaheim handoff parts (entered, guided, returned, no grants) match |
| `GAME_HTML=<build> node tests/regression.mjs --only=render` | 33/34. The one failure is the known one: "blocky arms: the watch band and bangle ... (no metal mesh)" |
| `GAME_HTML=<build> node tests/regression.mjs --only=phone` | 40/40 |

**What `tests/anaheim-neon.mjs` checks**

Part 1 runs in Node:

- Every sign name is invented, readable and PG. It is checked against a deny-list of real brands and chains, theme
  parks, the pending sponsors, other games' cyberpunk names, adult, alcohol, vape, casino and drug words, and
  hate-symbol numbers. Only Latin capitals are allowed.
- There are 25 business names, and each of the game's own brands is on a sign.
- Every cell fits on the 1024 atlas, with no overlaps.
- All 860 tiles are built one by one and counted: 9,884 signs, all four formats, all three animations, 250 gate
  boards with at least 7.4 m clear under them, 148,552 tube corners, 1,980 crown corners and 2,592 curtain corners.
- Nothing glows on Vega & Vinnie's building, the Lot 57 compound or its car park.
- The busiest tile window at the four spots has 648 streaks, under the cap of 1,024.

Part 2 runs in the game (South Olive St; Ultra, then Retro Low with reduced motion):

- **Day:** dry, no streak draw, and the road is the same with and without streaks (8 x 8 block mean 0.8 / 0.3, 0
  blocks changed).
- **Sunset:** the neon is at 63 % and the streaks at 34 %.
- **Night:** wet 0.85, and the streaks colour the road (block mean 19.5 Ultra / 4.9 Retro; 502 / 92 blocks).
- **Rain:** at night, wet is max(night, rain) = 1, never the sum; by day it is wet with no streaks.
- One sign mesh and one streak mesh; the atlas is 1024 x 1024.
- The governor's step-down drops the extras. Reduced motion stops the animation. Retro flags its flat look.
- No page errors.

Logs are in `logs/`. START runs have the prefix `start-`; final runs are under `logs/final/` (browser) and
`logs/node/` (Node).

## Open points

- **Triangle cap raised.** The footprint test's rectangular-lot triangle cap was raised from 34,100 to 35,800
  (START 32,543 + 10 %). The neon trims, crowns and canopies take 35,403. All the frame budgets stay within +5 %.
- **The whole district has more facade geometry.** Across all 7,960 lots it rises 17.5 % (anaheim-depth: 315,983 →
  371,383 triangles), because the crowns and tubes are in every tile. The tile window and the frame stay within
  +10 % (the tables above): the busiest tile +8.2 % triangles and +8.6 % bytes, the frames +0.5 to +2.5 %.
- **Ballpark spot.** The wide State College Blvd reads darker and more matte than the downtown streets at night.
  Few signs and lamps stand close to its lanes, so it gets few streaks.
- **Headlight pool.** On the wet night streets the car's headlight pool on the asphalt is dimmer than at START
  (darker wet asphalt, and the lamp-pool floor is 1 - 0.7 x wet). Lane lines still read, and anaheim-visibility
  passes.
- **Clutter on narrow shops.** On a narrow shop the blade sign hangs close to the end of the fascia and can overlap
  it in perspective (South Olive St: CINE and MALLOW FINCH).
- **Resort.** The guest wings now carry invented hotel names (HOTEL ORBITA, HOTEL SOL NUEVO, CAPSULA 27) and
  PARKING signs. The three restricted resort streets stay unsigned as before.
- **One sign renamed.** CAPSULA 88 became CAPSULA 27, because 88 is a hate-symbol number. The frames and the
  frozen-build tests ran before the rename; anaheim-neon ran after it, on the rebuilt `dist`.
- **Not done.**
  - `PROJECT_OC_PROGRESS.md` and the handoff entry, which the plan leaves for after review and merge.
  - The artifact republish.
  - Wet streets on the freeways (out of scope).
  - A true screen-space reflection pass (Fable-class).
- **transitions.mjs fails** on START and on final alike ("a clean car can score exactly once").
