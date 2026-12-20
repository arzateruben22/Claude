# Futuristic Anaheim: neon buildings, signs and wet streets

Owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and signs throughout
Anaheim". Brief: [`owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md`](../../../owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md).
Branch `claude/anaheim-cyberpunk-2026-12-16` from `claude/pursuit-one` at `8c2c5bef6`. Not published.

Built 2026-12-16 afternoon PT and reviewed the same evening. The one repair round (the review's two must-fix items
and its should-fix items, listed under "Review and repair" below) was coded that evening and stopped at the owner's
pause (~8:37 PM PT) before its rebuild and retest. It was rebuilt, retested and reshot on 2026-12-20, about 2:10 to
4:10 PM PT. Every final frame, table and test result on this page is from that repaired build
(`dist/top-speed-ultra.html` built from `862e772e9`); nothing in the game's code changed after the repair round.

All frames are headless Chromium (SwiftShader, software rendering) through Playwright. No phone or GPU was used, so
nothing here is a frame rate on real hardware.

## What changed

- **Buildings** (`src/game/anaheim/Cyber.ts`, `Blocks.ts`, `Footprints.ts`). Every district lot keeps its real
  footprint, orientation and height, and gets one deterministic look from its seed:
  - dark glass and metal curtain walls (by day each pane catches the sky a little differently, more so higher up);
  - neon corner tubes, floor bands and parapet lines on about two buildings in three, in six colours (cyan,
    magenta, electric purple, amber, mint, ice); the parapet's light bar sits under the coping, inside the
    building's height;
  - five patterns of lit windows at night (warm and cool white);
  - rooftop crowns on buildings of 14 m and up: masts with blinking red beacons, halos, stepped setbacks, sign
    frames;
  - blade signs, rooftop signs and glowing canopy lips on low buildings and shops.
  - The resort's guest wings (`Resort.ts`) go platinum and ice blue with a neon roof line and invented hotel names.
- **Signs** (`src/game/anaheim/Neon.ts`). Everything is on one 1024 x 1024 atlas, painted once and cached, and drawn
  as one mesh, so every sign in the tile window costs one draw call.
  - 23 invented business names in English and Spanish and the plain service signs, plus the game's own brands: OC ULTRA, ROSSINI GT,
    ROSSINI MOTORS, TEMPESTA, FOLATA, FOLATA GARAGE and OC PURSUIT. The Vela E is on no sign while the owner
    decides whether it is visible (`owner-refs/DECISIONS.md`, Open).
  - The brand billboards stand on the tall walls (16 m and up) and on the overhead gates. The roadside pylons pair
    their shop's name with a matching holographic board or a plain service sign (PARKING, OPEN 24 HOURS,
    ABIERTO · OPEN, OPEN LATE), never with a car advert.
  - Blade signs hang above the shop's name when they fit under the roof (and under any sign on the roof), else
    past the name's end, else not at all; on a face with a high holographic panel they take the other end.
  - Overhead neon gates over Lincoln, Harbor and State College: 66 of them. Each post stands at least 0.5 m off
    every road's paved width (the other carriageway, turn lanes, connectors) and off turnarounds and driveways. A
    divided road gets one gate across both carriageways, with a median post only where the median is wide enough;
    a gate whose posts can't all stand clear is not built.
  - Some signs flicker, one arrow blinks and one strip scrolls. With motion off (reduced motion, or the governor
    stepped down) all of them stay fully lit and the beacons stay steady.
  - By day the signs are plain paint lit by the sun; they glow at dusk and night.
- **Wet streets at dusk and night** (`StreetMesh.ts`, `Neon.ts`, `Game.ts`).
  - The asphalt goes darker and glossy toward the horizon, with a sheen of the sky's colour. Near the car (its
    headlight pool) and under the street lamps' pools it stays close to the dry road, and the lamp pools are as at
    START.
  - The colours of signs and lamps run down the road as additive streaks. A streak is as long as the light's mirror
    image would be, and fades near the car so nothing glows under it.
  - Looks only: grip is unchanged.
  - Rain and night take the larger wet value, never the sum. Rain by day makes the streets wet but draws no streaks.
  - Not on the freeways. Not on the venues' own grounds (below).
  - The approach preview's cut (where the freeway view meets the district, `RampView.cut`) clips the signs and the
    streaks like every other district material, even when they were hidden at the moment of the cut.
- **Both graphics choices.**
  - Ultra: curtain glass, HDR neon through the existing bloom (the threshold is unchanged, so road signs, mirrors and
    the HUD stay readable), smooth streaks.
  - Retro Low: flat, saturated tubes, dark sign panels with bright letters, a hard sheen band, and streaks as solid
    flat bars that narrow and fade toward the viewer in three steps (never dashed, so they can't read as lane paint).
  - A runtime uniform (`urbanRetro` / `signRetro`) picks the look on every tile, including tiles that stream in after
    the Retro stylizer has run.
- **Adaptive quality.** Once the frame governor steps down at all, the crowns and beacons collapse, the streaks hide
  and the flicker stops.
- **Unchanged.**
  - Vega & Vinnie's (Claudina.ts), the cantina and the Diamond lot (Lot57.ts, VenueLots.ts) keep their own
    buildings, signs and windows. The district's glazing carries its own paving code (7) and only that gets the cool
    tint and the glass sheen, so the venues' windows draw exactly as at START. The Lot 57 compound's district
    buildings keep their old paint, with no neon.
  - Their grounds stay dry at night: the venues' courts, patios, car parks and aisles get no wet darkening, and no
    streak falls on them (their own lamps give none).
  - Signals, gantries, street-name and direction signs, the map attribution, roads, collisions, traffic and the
    freeway.
- **Cost.** No new lights. Two new materials (signs, streaks), one new 1024 texture, and two new draw calls in
  Anaheim. The trims and crowns go into the existing tile batches, using the spare paving codes, with no new
  attribute.

## Review and repair (reviewed and coded the evening of 2026-12-16 PT; rebuilt, tested and reshot 2026-12-20 PT)

Every number in this section was measured again on 2026-12-20 on the repaired build (`logs/final/`, `logs/node/`).

Must fix:

- **Gate posts in the opposing lanes.** The review's own check found 20 of 105 gates with a post on a carriageway.
  Now 66 gates, 167 posts (35 gates with a median post); the nearest post stands 0.88 m off any road's paved width.
  `tests/anaheim-neon.mjs` checks every post against every nearby road (more than 0.5 m off its paved width, off the
  turnarounds). The old "250 gate boards" also counted rooftop sign frames: there are 259 two-faced gate boards now.
- **The venues' windows changed by the shared shader.** The cool tint and glass sheen now apply only to glazing
  tagged as the district's (paving code 7, set by `Blocks.ts` and `Footprints.ts` when the lot is not one of the
  venues' plain lots, and by `Resort.ts`). The cantina, the Lot 57 shed and the plain Lot 57 compound keep the old
  glazing. The test finds 93,560 tagged corners in the district and none on V&V's or Lot 57's lots. Frames of Vega &
  Vinnie's and Diamond Boulevard, START against final, by day and night: below.

Should fix (all done):

- **Night roads much darker.** The wet darkening is now 30 % near the car (full from 60 m out) and up to 70 % less
  under a lamp's pool, and the lamp pools are back to START's. The test measures the road in the headlight pool and
  beside it, wet against the same frame with the wet look off: Ultra 1.02 and 1.18, Retro Low 0.97 and 0.86 (it
  fails under 0.85). `tests/anaheim-visibility.mjs` passes on the repaired build.
- **Signs dead with motion off.** Fixed (above).
- **Pylons pairing a shop with a car advert.** Fixed (above); the test checks no pylon carries a brand board.
- **The Vela E.** Taken off every sign until the owner decides; its board is now OC PURSUIT ("OUTRUN THE NIGHT"),
  VELA E CHARGE is FOLATA GARAGE. The test's deny-list holds "vela" for now.
- **KARAOKE LUCERO** is KARAOKE ESTRELLA; "lucero" is on the deny-list.
- **Blade signs over the fascias.** Fixed (above). On a very narrow shop the blade is left off.
- **Retro streaks like road paint.** Solid stepped bars, 42 % strength (was 70 %, dashed).
- **Missing frames.** Dusk; the tall buildings' crowns, beacons and billboards at night; an Ultra night junction
  with the street-name plate and the signal beside the neon; the cockpit at night (mirrors and HUD); V&V and Diamond
  Boulevard; frames with the game running and the HUD on screen.
- **Day look weak.** Curtain glass catches more sky by day; the tubes keep a faint day glow; State College Blvd gets
  a pylon every other gap (every fourth elsewhere).
- **Venue grounds wet.** Fixed (above).
- **Streaks not clipped in the approach preview.** The streak material takes three's clipping chunks; the signs
  and the streaks follow the tiles' planes before each draw.
- **Light bar above the roof.** Now under the coping.
- **Test claims.** The gate count is the gates' own; the rain check compares the rain frame's streaks and road
  brightness with the dry night's (not just max()); the venue check covers the shader (the glazing tag) and the
  dry grounds. Two existing tests needed the new glazing tag: `anaheim-art` (the far LOD's trim and the window count
  accept code 7 as glazing and skip the dry venue ground) and `anaheim-depth` (trim quads may be code 7 glazing).
- **Frames reshot** on 2026-12-20 from the repaired build: all 32 final frames, and the 13 START frames of the
  review's set (`--only=more`). The `more` run had stopped at the junction frame on 2026-12-16 ("no signalled
  approach"); it ran through on 2026-12-20 with the script as committed.
- **The Diamond Boulevard frames looked the wrong way.** The spot faced south on South Dupont Drive, away from the
  lot, so the frames showed only neighbours (which do get the new look). The spot now faces north from the car
  park's corner: the taproom, its yard and its car park are in frame, START and final (`shoot.mjs`, `DIAMOND`).
- **`tests/transitions.mjs`.** Its staged pass was a stale stub: `Traffic.step(dt, player, time, passes)` fills the
  caller's array, and the stub returned a new one, so "a clean car can score exactly once" read 0 on START and on
  final alike. The stub now fills the array, and the test passes.

What the frames show (looked at one by one, 2026-12-20):

- The neon reads at dusk and at night on Ultra and on Retro Low: tubes, parapet lines, pylons, gates, billboards
  (TEMPESTA, FOLATA, OC PURSUIT), lit windows and the streaks on the road. No z-fighting or flicker patterns on the
  walls, signs or road in any frame. Every sign that can be read is one of the invented names; none carries a
  hate-symbol number (the test's deny-list checks all of them).
- **Vega & Vinnie's** (`vv-*`): the building, its sign, its windows and its court are the same as START, by day and
  night, Ultra and Retro Low.
- **Diamond Boulevard** (`diamond-*`): the taproom's brick, windows, yard and car park are the same as START; the
  car park is dry at night.
- The olive strip on the road behind the car at the Lincoln spot is in the START frames too (not from this work).

## Frames (1280 x 720, device scale 1, JPEG 80)

`scripts/shoot.mjs <game.html> <out dir> <tag> [--only=ultra|retro|extra|more]` starts Free Drive from the menu
(Anaheim: Harbor Blvd). At each spot it places the car with the city graph's own `locate`, snaps the hour and
weather, and shoots from the chase camera with the car stopped and the game paused (HUD hidden), except the "live"
frames below. START is the build at `8c2c5bef6`; final is this branch. The four spots:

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

The review's frames (`--only=more`), START and final:

| Frame | Shows |
| --- | --- |
| `dusk-lincoln-sunset-{ultra,retro}` | East Lincoln at sunset: the neon at about 60 %, the first streaks |
| `towers-lincoln-night-{ultra,retro}` | West Lincoln: tall lit towers with TEMPESTA and FOLATA billboards and red beacons |
| `towers-statecollege-night-ultra` | State College Blvd: a tower with OC PURSUIT billboards, a pylon with its matching sub-sign |
| `junction-orangewood-night-ultra` | Live, HUD on: East Orangewood Ave 34 m before the State College Blvd signal: the red light, the street-name plate and the neon together |
| `cockpit-lincoln-night-ultra` | Live, HUD on: the driver's seat at night: the mirrors, the dash and the HUD beside the neon and bloom |
| `vv-{day,night}-ultra`, `vv-night-retro` | South Claudina Way at Vega & Vinnie's: its sign and building as at START, its drive dry |
| `diamond-{day,night}-ultra`, `diamond-night-retro` | South Dupont Drive northbound at Diamond Boulevard (Lot 57): the taproom, its yard and its car park as at START |

Compare sheets put START and final side by side:

- `compare-ultra.jpg` and `compare-retro.jpg`: one row per spot, in the order START day, final day, START night,
  final night.
- `compare-extra.jpg`: night rain. `compare-phone.jpg`: the phone.
- `compare-more.jpg`: the review's frames, START left and final right, one row each.
- `compare-venues.jpg`: the six venue rows of that sheet at a larger size.

`scripts/sheets.py` builds the sheets from the frames. `shoot.mjs --only=more --id=<frame id>` reshoots one of the
review's frames.

## Frame cost, START → final

`renderer.info` after warm-up and the GPU memory model (`tests/gpu-mem.mjs`), from `start/start-stats.json` and
`final/final-stats.json` (final frames shot 2026-12-20 PT):

| Frame | Draw calls | Triangles | GPU memory model (MB) |
| --- | ---: | ---: | ---: |
| lincoln-day-ultra | 306 → 308 (+0.7 %) | 659,728 → 666,604 (+1.0 %) | 475.6 → 481.4 (+1.2 %) |
| lincoln-night-ultra | 308 → 311 (+1.0 %) | 647,962 → 655,878 (+1.2 %) | 475.6 → 481.4 (+1.2 %) |
| harbor-day-ultra | 307 → 309 (+0.7 %) | 645,890 → 648,912 (+0.5 %) | 474.7 → 480.2 (+1.2 %) |
| harbor-night-ultra | 309 → 312 (+1.0 %) | 645,852 → 649,266 (+0.5 %) | 474.7 → 480.2 (+1.2 %) |
| ballpark-day-ultra | 309 → 311 (+0.6 %) | 674,590 → 679,810 (+0.8 %) | 475.5 → 481.2 (+1.2 %) |
| ballpark-night-ultra | 311 → 314 (+1.0 %) | 674,536 → 680,422 (+0.9 %) | 475.5 → 481.2 (+1.2 %) |
| side-day-ultra | 303 → 304 (+0.3 %) | 643,077 → 648,371 (+0.8 %) | 475.7 → 481.7 (+1.3 %) |
| side-night-ultra | 305 → 308 (+1.0 %) | 648,999 → 658,639 (+1.5 %) | 475.7 → 481.7 (+1.3 %) |
| lincoln-day-retro | 163 → 164 (+0.6 %) | 246,947 → 250,629 (+1.5 %) | 131 → 136.7 (+4.4 %) |
| lincoln-night-retro | 167 → 169 (+1.2 %) | 235,465 → 240,187 (+2.0 %) | 131 → 136.8 (+4.4 %) |
| harbor-day-retro | 164 → 165 (+0.6 %) | 239,893 → 241,469 (+0.7 %) | 129.4 → 134.8 (+4.2 %) |
| harbor-night-retro | 168 → 170 (+1.2 %) | 240,131 → 242,099 (+0.8 %) | 129.4 → 134.9 (+4.3 %) |
| ballpark-day-retro | 167 → 168 (+0.6 %) | 259,981 → 262,987 (+1.2 %) | 130.2 → 135.7 (+4.2 %) |
| ballpark-night-retro | 171 → 173 (+1.2 %) | 260,203 → 263,875 (+1.4 %) | 130.2 → 135.8 (+4.3 %) |
| side-day-retro | 163 → 163 (+0.0 %) | 245,248 → 240,972 (-1.7 %) | 130.7 → 136.3 (+4.3 %) |
| side-night-retro | 167 → 169 (+1.2 %) | 245,566 → 251,512 (+2.4 %) | 130.7 → 136.7 (+4.6 %) |
| lincoln-night-rain-ultra | 308 → 311 (+1.0 %) | 659,730 → 667,646 (+1.2 %) | 475.7 → 481.5 (+1.2 %) |
| phone-lincoln-night-retro | 163 → 165 (+1.2 %) | 241,219 → 245,427 (+1.7 %) | 112.5 → 118.4 (+5.2 %) |
| dusk-lincoln-sunset-ultra | 306 → 309 (+1.0 %) | 659,728 → 667,644 (+1.2 %) | 475.6 → 481.4 (+1.2 %) |
| towers-lincoln-night-ultra | 307 → 310 (+1.0 %) | 653,764 → 660,010 (+1.0 %) | 475.1 → 480.8 (+1.2 %) |
| towers-statecollege-night-ultra | 296 → 299 (+1.0 %) | 656,679 → 661,485 (+0.7 %) | 474.6 → 480.2 (+1.2 %) |
| junction-orangewood-night-ultra | 312 → 315 (+1.0 %) | 659,587 → 664,525 (+0.7 %) | 474.9 → 480.5 (+1.2 %) |
| vv-day-ultra | 296 → 298 (+0.7 %) | 648,093 → 650,641 (+0.4 %) | 475.4 → 481 (+1.2 %) |
| vv-night-ultra | 298 → 301 (+1.0 %) | 648,111 → 621,841 (-4.1 %) | 475.4 → 481 (+1.2 %) |
| diamond-day-ultra | 296 → 298 (+0.7 %) | 663,824 → 667,734 (+0.6 %) | 474.9 → 480.5 (+1.2 %) |
| diamond-night-ultra | 298 → 301 (+1.0 %) | 663,862 → 668,210 (+0.7 %) | 474.9 → 480.6 (+1.2 %) |
| dusk-lincoln-sunset-retro | 163 → 165 (+1.2 %) | 246,947 → 251,669 (+1.9 %) | 131 → 136.8 (+4.4 %) |
| towers-lincoln-night-retro | 168 → 170 (+1.2 %) | 248,252 → 252,096 (+1.5 %) | 129.6 → 135.2 (+4.3 %) |
| vv-night-retro | 158 → 160 (+1.3 %) | 242,678 → 244,672 (+0.8 %) | 129.7 → 135.2 (+4.2 %) |
| diamond-night-retro | 157 → 159 (+1.3 %) | 249,420 → 251,938 (+1.0 %) | 129.6 → 135.2 (+4.3 %) |
| cockpit-lincoln-night-ultra (live) | 258 → 261 (+1.2 %) or 356 → 363 (+2.0 %) | 582,922 → 590,854 (+1.4 %) or 820,881 → 836,083 (+1.9 %) | 475.6 → 481.4 (+1.2 %) |

The cockpit frame is live (not paused), and its count depends on which frame is caught: the mirrors draw on
alternate frames. Shot twice on each build, each gave both values (START 258 and 356 calls, final 261 and 363); the
table pairs like with like. The stats files hold START's low frame and final's high frame.

Every frame is within +2.4 % draw calls and triangles and +5.2 % GPU memory of START.

## Tests

All run on 2026-12-20, about 2:10 to 4:10 PM PT, on the repaired build, one browser at a time. START is the base
build at `8c2c5bef6` (its logs: `logs/start-*.log`, from 2026-12-16).

**The three budget tests (browser), START → final**

| Test | START | final |
| --- | --- | --- |
| `tests/anaheim-budget.mjs` (preset switch and recovery at the heaviest tile window, East Gene Autry Way) | PASS. Retro Low 114.8 MB (peak 130), Ultra 238.4 MB, back on Retro 117.6 MB; heaviest window 4,650,238 bytes | PASS. Retro Low 120.5 MB (+5.0 %, peak 130), Ultra 244.2 MB (+2.4 %), back on Retro 123.4 MB (+4.9 %); heaviest window 4,951,838 bytes (+6.5 %) |
| `tests/anaheim-overlap-budget.mjs` (freeway and district joined) | PASS. Retro Low 115.7 MB, Ultra 302.8 MB peak, back on Retro 116.2 MB | PASS. Retro Low 121.2 MB (+4.8 %), Ultra 308.3 MB peak (+1.8 %), back on Retro 121.7 MB (+4.7 %) |
| `tests/phone-budget.mjs` (393 x 852 at DPR 3, the default graphics) | menu 379 calls, 548k triangles, 111.1 MB (peak 117.3); Pursuit run 379 calls, 804k triangles, 119.3 MB (peak 130); no page errors | menu 395 calls, 553k triangles, 102.1 MB (peak 115.2); Pursuit run 379 calls, 809k triangles, 119.3 MB (peak 130); no page errors |

All within 10 % of START. On the phone test the menu's draw count and memory move from run to run; the Pursuit
run's memory is the same 119.3 MB.

**The other checks (repaired build)**

| Command | Result |
| --- | --- |
| `npx tsc --noEmit -p .` | clean |
| `npm run build` | built: 5509 KB js, `dist/top-speed-ultra.html` 13.6 MB |
| `node tests/anaheim-neon.mjs dist/top-speed-ultra.html` | PASS, both parts (see below) |
| `node tests/anaheim-art.mjs` | PASS. 239 meshes, peak tile 65,052 triangles and 3,592,368 bytes (START 60,152 and 3,308,168: +8.1 % and +8.6 %) |
| `node tests/anaheim-depth.mjs` | PASS. Facade geometry over all 7,960 lots: 371,383 triangles (START 315,983); near-only 138,248 |
| `node tests/anaheim-footprints.mjs` | PASS. Rectangular-lot triangles 35,403 (START 32,543, +8.8 %; the cap is 35,800), 41 crowns |
| `node tests/anaheim-resort.mjs` | PASS. Frontage 13,060 / 5,036 triangles |
| `node tests/anaheim-canopy.mjs` | PASS |
| `node tests/anaheim-lamplight.mjs` | PASS |
| `node tests/anaheim-network.mjs` | PASS: 8 physics drives and 14 exit-to-venue itineraries |
| `node tests/anaheim-evening.mjs <build>` | PASS |
| `node tests/anaheim-visibility.mjs <build>` | PASS: forward, rear, simulation, pursuit and freeway |
| `node tests/anaheim-park.mjs <build>` | PASS lot57 and PASS stoppage: park in place, walk and drive back; 0 blackouts, 0 fades |
| `node tests/anaheim-park.mjs <build> --staged` | PASS lot57 and PASS stoppage; 0 blackouts, 0 fades |
| `node tests/transitions.mjs <build>` | PASS, after the test's stub was fixed (above). Before the fix: FAIL "a clean car can score exactly once" (0 !== 1), as on START |
| `GAME_HTML=<build> node tests/regression.mjs --only=render` | 33/34. The one failure is the known one: "blocky arms: the watch band and bangle ... (no metal mesh)" |

Not rerun on the repaired build: `regression --only=phone` (40/40 on the build before the repair round).

**What `tests/anaheim-neon.mjs` checks, and what it measured**

Part 1 runs in Node:

- Every sign name is invented, readable and PG. It is checked against a deny-list of real brands and chains, theme
  parks, the pending sponsors, other games' cyberpunk names, "vela" and "lucero", adult, alcohol, vape, casino and
  drug words, and hate-symbol numbers. Only Latin capitals are allowed.
- 23 business names on 58 sign texts, and each of the game's own brands is on a sign.
- Every cell fits on the 1024 atlas, with no overlaps.
- All 860 tiles are built one by one and counted: 10,021 signs (5,273 fascias, 4,287 blades, 37 boards, 424 holo
  panels), at most 50 on a tile; 152,400 tube corners, 1,980 crown corners and 2,592 curtain corners.
- 66 gates with 167 posts and 259 two-faced gate boards, at least 7.4 m clear under them. Every post is more than
  0.5 m off every nearby road's paved width; the closest is 0.88 m. 37 brand boards, none on a pylon.
- 93,560 corners of the district's own glazing (code 7), none on Vega & Vinnie's or the Lot 57 compound. Nothing
  glows on Vega & Vinnie's building, the Lot 57 compound or its car park.
- The venues' ground: 2,228 dry corners, 0 wet ones, and none of the 165 nearby streaks lies on it.
- The busiest tile window has 634 streaks, under the cap of 1,024.

Part 2 runs in the game (South Olive St; Ultra, then Retro Low with reduced motion):

- **Day:** dry, no streak draw, and the road is the same with and without streaks (block mean 0.8 Ultra / 0.2
  Retro, 0 blocks lit).
- **Sunset:** the neon is at 63 % and the streaks at 34 %.
- **Night:** wet 0.85, and the streaks colour the road (block mean 18.2 Ultra / 4.8 Retro; 498 / 85 blocks). The
  road against the same frame with the wet look off: headlight pool x 1.02 and beside it x 1.18 on Ultra, x 0.97 and
  x 0.86 on Retro Low (it fails under 0.85).
- **Rain:** at night, wet is max(night, rain) = 1, never the sum (block mean 21.2 / 5.5, the road no brighter than
  the dry night's); by day it is wet with no streaks.
- One sign mesh and one streak mesh; the atlas is 1024 x 1024.
- The governor's step-down drops the extras and the streaks and stops the motion. The preview's cut clips the signs
  and the streaks. Reduced motion stops the animation. Retro flags its flat look.
- No page errors.

Logs are in `logs/`. START runs have the prefix `start-`; the repaired build's runs are under `logs/final/`
(browser) and `logs/node/` (Node).

## Open points

- **A lamp sleeve at Vega & Vinnie's frontage.** The public street lamp on South Claudina Way beside the bar's
  forecourt carries one of the district's neon mast sleeves, and its streak lies on the public pavement in front of
  the bar (`vv-night-*`). The bar's own building, sign, windows, lamps and ground are unchanged and dry, and the
  brief lets neighbours glow, so this was left as built. If the owner wants the frontage exactly as before: skip
  `mastSleeve` (Blocks.ts) for lamps within about 15 m of a venue's ground.
- **Retro Low near-road margin.** The night road beside the headlight pool measures x 0.86 of the dry road on Retro
  Low, just over the test's 0.85 floor.
- **A streak beside the car.** On State College Blvd (`towers-statecollege-night-ultra`) a pylon's cyan streak
  runs along the car's right side at the kerb. Streaks fade near the car but this one is still visible there.
- **Triangle cap raised.** The footprint test's rectangular-lot triangle cap was raised from 34,100 to 35,800
  (START 32,543 + 10 %). The neon trims, crowns and canopies take 35,403. All the frame budgets stay within +5.2 %.
- **The whole district has more facade geometry.** Across all 7,960 lots it rises 17.5 % (anaheim-depth: 315,983 →
  371,383 triangles), because the crowns and tubes are in every tile. The tile window and the frame stay within
  +10 %: the busiest tile +8.1 % triangles and +8.6 % bytes, the frames +0.4 to +2.4 %.
- **Ballpark spot.** The wide State College Blvd gets fewer streaks at the ballpark than the downtown streets.
- **Resort.** The guest wings carry invented hotel names (HOTEL ORBITA, HOTEL SOL NUEVO, CAPSULA 27) and PARKING
  signs. The three restricted resort streets stay unsigned as before.
- **Not shot on a phone or GPU.** Every frame and number is headless software rendering.
- **Not done.**
  - `PROJECT_OC_PROGRESS.md` and the handoff entry, which the plan leaves for after review and merge.
  - The artifact republish.
  - Wet streets on the freeways (out of scope).
  - A true screen-space reflection pass (Fable-class).
  - `regression --only=phone` on the repaired build.
