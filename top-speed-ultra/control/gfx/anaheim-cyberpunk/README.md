# Futuristic Anaheim: neon buildings, signs and wet streets

Owner, 2026-12-16 ~3:17 PM PT: "Yes like incorporate futuristic cyberpunk looking buildings and signs throughout
Anaheim". Brief: [`owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md`](../../../owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md).
Branch `claude/anaheim-cyberpunk-2026-12-16` from `claude/pursuit-one` at `8c2c5bef6`. Not published.

Built 2026-12-16 afternoon PT, reviewed the same evening, repaired 7:30 to 9:30 PM PT (one repair round: the
review's two must-fix items and its should-fix items, listed under "Review and repair" below). Every frame, table
and test result on this page is from the repaired build.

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
  - 25 invented shop and service names in English and Spanish, plus the game's own brands: OC ULTRA, ROSSINI GT,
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

## Review and repair (the evening of 2026-12-16 PT)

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
  fails under 0.85). On the frames, the headlight pool ahead of the car is START x 1.06 to 1.17 on Ultra and x 0.98
  to 1.04 on Retro Low.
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
- **Frames reshot** after the CAPSULA 27 rename and every change above.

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
| `diamond-{day,night}-ultra`, `diamond-night-retro` | South Dupont Drive at Diamond Boulevard (Lot 57): the compound's buildings in their old paint, ROSSINI MOTORS pylon |

Compare sheets put START and final side by side:

- `compare-ultra.jpg` and `compare-retro.jpg`: one row per spot, in the order START day, final day, START night,
  final night.
- `compare-extra.jpg`: night rain. `compare-phone.jpg`: the phone.
- `compare-more.jpg`: the review's frames, START left and final right, one row each.

## Frame cost, START → final

`renderer.info` after warm-up and the GPU memory model (`tests/gpu-mem.mjs`), from `start/start-stats.json` and
`final/final-stats.json`:

COSTTABLE

## Tests

TESTS

## Open points

OPEN
