# V&V parking lot: the audit (2026-12-16)

The owner: "Keep rendering the outside parking lot for Vega and vinnies too" (brief
`owner-refs/briefs/vv-lot-graphics-2026-12-16.md`). This folder is the audit step only: the START builds shot on foot
and from the car, looked at sheet by sheet, and what looks wrong or weak ranked worst first, as an iPhone player sees
it. No source was changed for it. Shot on 2026-12-16, about 6:35 to 7:50 AM PT, on the shared 4-CPU machine (cars
round 2 was rendering at the same time, so the per-frame seconds in the logs are not timings).

## What was shot

**START builds.** Both match 973395b13's source.

- The bar page was built from the main checkout at eb060d5c7, which differs from 973395b13 only in
  `PROJECT_OC_HANDOFF.md`. Nothing tracked changed; only the ignored `dist/sportsbar/` output was written.
- The driving game is a copy of `/home/user/cars-v73/top-speed-ultra.html`. It was built at 6:12 AM PT, the minute of
  5200f8fe3. `git diff 5200f8fe3 973395b13` touches no source: only `DECISIONS.md`, the brief and the handoff.

| build | path | SHA-256 |
|---|---|---|
| the bar page (on foot) | `/home/user/vvlot-start/sportsbar.html` | `1d7d44c6cab7e4caf6fdf4f8fb61d7b08e4d732dbb1f52fb28609c97cf406489` |
| the driving game (v73) | `/home/user/vvlot-start/top-speed-ultra.html` | `6872d56b57d6c957764d3b269cd0f49f4495f36029e91974b549757936f94d10` |

**On foot** (`scripts/shoot-foot.mjs`, run by `scripts/run-foot.sh`): `__onfoot.setQuality`, `setClock`, `camera`.
Low, HD and Ultra; Sun 12:30 (day), Sun 16:22 (sunset: the golden-hour search's 16.375) and Sat 21:00 (the busy
night); phone = 393x852 at DPR 2 with touch (frames 786x1704), wide = 1440x810 at DPR 1. Views:

| view | camera [x, y, z, target x, y, z] (game metres) | what it shows |
|---|---|---|
| lot | vv-lot-shoot's (-6610.5, 1.7, -9359.5 → -6627, 1.5, -9373.5) | the courtyard from the back door's side |
| third | `go(-6605.6, -9364.2)`, `look(200, -12)`, third person | a player walking out |
| overhead | (-6606, 58, -9343 → -6632, 0, -9384) | the whole lot |
| car | 2.6 m off the parked car nearest (-6616, -9369) | a parked car in its stall |
| door | (-6609, 1.65, -9376 → -6617, 1.9, -9352.5) | walking back to the back door |
| edge | (-6605.5, 1.65, -9395 → -6650, 1.2, -9392) | down the strip-side aisle to the cut |
| end | (-6628, 1.65, -9395.5 → -6652, 0.9, -9386) | the west end (the cut, the bed) |
| street | (-6634, 1.65, -9376 → -6598, 1.2, -9384) | toward Claudina |
| strip | (-6622, 1.65, -9392.5 → -6628, 2.6, -9410) | the strip's face over row 0 |

**From the car** (`scripts/drive-lot.mjs`, run by `scripts/run-drive.sh`): Free Drive, Retro Low and Ultra (the
settings presets), day and night; up S Claudina Way (link 745, s 118, 8 m/s) in the cockpit and chase cameras, then
at the Park prompt (s 152), the parked screen (the real Park button), and the first frame on foot after Get out. Plus
`m-<view>` frames: photo mode set to each on-foot camera above (corrected for the floating origin, ≈ (-6598, -9384),
and the sloped ground, fitted from links 745/746/748), so the driving world's court and the bar page's lot can be
compared from the same spot. There is no drivable aisle into the lot: the only links there are Claudina's
745/746/748, and Park happens in place at the kerb (x -6597.8, z -9382.7).

**Sheets** (one labelled JPEG per view; `scripts/sheets.py`): `sheet-foot-<view>.jpg` (phone left, wide right;
columns Low / HD / Ultra; rows day / sunset / night; each tile labelled with frame calls / triangles and the parked
rows), `sheet-car-drive.jpg`, `sheet-agree-<view>.jpg` (from the car vs on foot, same camera). Frames in `frames/`
(JPEG 86), with `costs-<size>.json` and `drive-<size>.json`.

Other probes: `scripts/probe-layout.mjs` (47 stalls in rows 0–3 of 13/13/12/9, 28 parked at Sun 12:30; doors: main
(-6626.3, -9338.5), back (-6616.75, -9351.9); your stall (-6612.6, -9380.6)), `scripts/probe-fill.mjs` (parked
count by day and hour), `scripts/probe-drive.mjs` (the origin and the links), `scripts/costs.py` (the tables below).

## The list, worst first

Pixel numbers are means over a box in the phone frame (786x1704), 0–255 RGB, unless marked as a single pixel.
"calls / tris" are the frame's draw calls and triangles (`stats().pass`); "parked" is the parked-car rows.
The 1440-wide frames (the right half of each `sheet-foot-*.jpg`) show the same items as the phone; none of them is
phone-only.

### 1. At night the lot's floor turns sand-tan, brighter than at noon (both worlds)

- **Where:** every night frame, every quality. Phone portrait is about half asphalt, so this is the biggest area on
  screen after dark.
- **What:** the asphalt stops reading as asphalt. It reads as a beige beach with six overlapping cream discs and
  black gaps between them (`overhead-*-night`). The cracks and aggregate vanish under it. Up close the light also
  steps along straight edges, where the baked per-vertex glow changes across the 6.5 m plane's triangles or between
  the lot plane and the aisle ribbon (`door-low-night` and `street-hd-night`, lower halves; easiest to see
  contrast-stretched).
- **Evidence:**
  - `frames/lot-hd-night-phone.jpg`: the lit asphalt behind the accessible row (150–230, 905–925) is (162, 142,
    113). The bottom box (100–700, 1500–1650) is (90, 74, 54). The same bottom box at noon
    (`lot-hd-day-phone.jpg`) is (56, 63, 71).
  - Low, the same box: night (100, 83, 62) against noon (61, 62, 64).
  - `third-low-night` (0–150, 1300–1650) is (189, 169, 138); `third-hd-night` is (191, 170, 138).
  - From the car the court is the same tan: `m-street-retro-night-phone.jpg` ground (155, 132, 102), and
    `m-overhead-*-night`.
- **Why:**
  - `main.ts` 220–233 'lot-pools' lays one additive quad per pole, radius 1.8 × 6 m = 10.8 m. Six of them cover
    about 2,198 m² over a 2,123 m² lot.
  - Their material is `MeshBasicMaterial` 0xffe0b4, additive, at opacity k·0.5 (`mats.ts` 81, 126). This sits on top
    of the baked vertex glow: `kit.light` i 110, reach 26 (`lot.ts` 132) on the 6.5 m asphalt mesh (`lot.ts` 73).
  - Additive light adds the same amount whatever the albedo, so dark asphalt takes the light's own colour.
  - Pass 1 (2026-12-01) widened the pools from 1.1× because the aisles read black. This overshoots.
  - The driving world's tan court is a separate path (the game's night ground light, also on Claudina itself in
    `roll-chase-*-night`). Not traced here.
- **Fix:**
  - Make the pool light the asphalt instead of painting over it. Use multiplicative blending, dst × (1 + k·pool)
    (`THREE.CustomBlending` with `DstColorFactor` / `OneFactor`), so the albedo and the cracks survive.
  - Cap the peak at the pole's foot at about 1.3–1.5× the noon luminance, falling to about 0.35 between poles.
  - Use a neutral LED white (about 0xfff0dc) to match the HD shoebox heads.
  - Shrink the radius to about 1.3× the pole height (7.8 m).
  - Same 1 call, 12 tris.
  - Gate: night asphalt mean ≤ noon mean on `lot-*-night`, and cracks still visible.
  - For the driving court, match the result in `ParkingCourt.ts` / `Claudina.ts` once on-foot is right.
- **Files:** `src/onfoot/venues/sportsbar/main.ts` 220–233, `mats.ts` 81 and 125–128 (`setBarNight`), `lot.ts` 73
  and 132, `src/onfoot/lot57/tex.ts` `poolTex` (read only: shared with Lot 57; give the bar its own if the falloff
  changes).

### 2. The asphalt looks new, cool and machine-made: a 6 m repeat with drawn crack outlines

- **Where:** every day frame at every quality. HD and Ultra show the closed crack polygons; Low shows black ink-blots.
- **Evidence:**
  - Colour:
    - `lot-hd-day-phone` bottom (100–700, 1300–1600) is (59, 66, 74); Ultra (56, 64, 73); Low (63, 65, 66).
    - The owner's photos: `owner-refs/images/vega-vinnies/lot-strip-mall.jpg` (250–600, 560–700) is (122, 106, 98);
      `lot-strip-corner.jpg` (100–500, 650–780) is (102, 88, 83).
    - So ours is about half as bright and blue-shifted. The photos' asphalt is weathered warm grey with lighter
      patches.
  - Repeat:
    - `asphaltTex` is a 512 px canvas repeating every 6 m (`lot.ts` 63, `uv: 6`): about 59 repeats over the lot.
    - Its 6 "sealed cracks" are 7-segment ±40 px random walks (`lot57/tex.ts` 41–46). They read as scribbled closed
      outlines: the triangle at the lower right of `lot-hd-day-phone` and `lot-ultra-day-phone` (about 400–780,
      1450–1700), the same shapes again in `edge-`, `end-`, `strip-` and `third-*-day`.
  - Low's posterize turns the 5 dark ellipses and the grain into black blots (`lot-low-day`, `strip-low-day`,
    `street-low-day`, lower halves).
  - Stall lines are clean near-white (0xeeeae0 / 0xd6d2c6, `lot.ts` 98–99); the photos' are faded.
  - No tyre polish down the aisles, no patching.
- **Fix:**
  - A bar-owned asphalt texture in `sportsbar/tex.ts`. `mats.ts` 33 uses Lot 57's `T.asphaltTex` from
    `engine/tex.ts` → `lot57/tex.ts`, so don't edit Lot 57's.
  - A lighter warm base: aim for about (100–115, 92–100, 88–95) lit at noon on HD.
  - 1024 px at a 12–16 m repeat, plus macro variation to break the tile (vertex-colour patches on the existing
    6.5 m plane: 0 calls, 0 tris).
  - Cracks as tapered, branching lines that mostly run along the aisles, with a darker sealed band.
  - Lighter, smoother wheel paths down aisles 415/416.
  - Low stays stylised: a flat tone with a few clean line cracks and no blot ellipses.
  - Stall paint about 0xcfcac0, the worn ends kept.
  - 0 calls. One 1024² texture (+3 MiB with mips): check it against the 296 MiB step peak, or keep 512 px at Low.
- **Files:** `src/onfoot/venues/sportsbar/tex.ts` (new `barAsphaltTex`), `mats.ts` 33, `lot.ts` 63, 73, 98–99;
  HD/Ultra relief in `sportsbar/surfaces.ts` / `look.ts` if the relief is retuned.

### 3. At night the parked cars (and the lot's people) aren't lit by the lot's lights

- **Where:** `lot-*-night`, `third-*-night`, `street-*-night`, `car-*-night`.
- **What:** right under a pole, the cars are cold navy silhouettes on a lit cream floor. The red car and the white
  cars all turn the same slate blue.
- **Evidence:**
  - `lot-hd-night-phone`: a car side (560–640, 900–940) is (17, 23, 41) beside lit asphalt (162, 142, 113) a few
    metres behind it. That is about 7× darker, and blue against warm.
  - Low: (30, 41, 66) against (157, 136, 107).
  - Ultra: (14, 21, 40) against (162, 139, 107).
  - At noon the same car box is (122, 127, 130) on HD.
- **Why:** the poles light only the ground (the baked vertex glow and the additive pools). `parked.ts` has no lamp
  term: no glow, emit or night uniform. The coat shader sees the moon and the sky only.
- **Fix:**
  - A per-instance lamp factor in `ParkedCars.fill()`: the sum over the 6 `BAR_POLES` of the pool falloff at each
    car's x, z, stored in an `InstancedBufferAttribute`.
  - In the coat and the body materials, add `uLamp · lamp · albedo · (0.4 + 0.6·max(n.y, 0))` in the same neutral
    LED white, with `uLamp` from `setBarNight`'s k.
  - Do the same for the lot's people (`lotfolk.ts` 68 has a flat `fill`; make it follow the position).
  - 0 calls, 0 tris.
  - Do it together with item 1, so the cars and the floor get the same light.
- **Files:** `src/onfoot/venues/sportsbar/parked.ts` (`fill()` 297–318, the coat chunk about 100–135),
  `lotfolk.ts` 67–70, `mats.ts` `setBarNight`.

### 4. From the car and on foot are two different lots

- **Where:**
  - `sheet-agree-overhead.jpg`: `m-overhead-retro-day-phone` against `overhead-low-day-phone`.
  - `sheet-agree-lot.jpg`, `sheet-agree-strip.jpg`, `sheet-agree-street.jpg`.
  - The player sees the court from Claudina (`roll-chase-*`, over the hedge), then walks into the bar page's lot.
- **What differs:**
  - **Cars.** The court has 9 box-shell cars (`VenueLots.ts` 54, `COURT_CARS.stoppage` rows [[2,5],[1,4,7],[0,5],
    [1,6]]). On foot there are 28 at Sun 12:30 and 18 at Sat 21:00, seeded by day and hour (`main.ts` 444), in other
    stalls and colours.
  - **Accessible stalls.** The court has 2 (row 3 bays 5 and 7, `Claudina.ts` 55). On foot there are 5 (row 3 bays
    5–7 and row 0 bays 2–3, `outside.ts` 47).
  - **The strip.** The court has cloth awnings in teal, rust and ochre over full-height glass (`Claudina.ts`
    `shop()`, 68–82). On foot it has stucco arches with tenant bands, stone piers and roll-up doors (`venue.ts`
    145–175).
  - **The west bed.** The court's is flat olive 0x788453 (`Claudina.ts` 36). On foot it is bright green with
    shrub domes.
  - **The west end.** The court closes it with a row of 1.2–1.7 m flat dark-green panels (`Claudina.ts` 38–41),
    which hide the storefronts. On foot it is a low bed with the storefronts behind it (`sheet-agree-end.jpg`).
  - **Between row 3 and the back wall.** The court's asphalt rectangle stops at z -9366.3 (`Claudina.ts` 31). On
    foot the asphalt reaches the back door (-9351.9). `m-lot-retro-day` shows a flat untextured foreground (72, 67,
    63); `m-lot-retro-night` shows near-black (13, 16, 23).
  - **Asphalt.** The court's is a 7 m grid with per-vertex shade jitter 0.94 + 0.13 sin(23i + 6j) − 0.13 cos(1.9j)
    (`ParkingCourt.ts` 21–29). Its triangle facets show in `m-overhead-retro-day`.
  - **Building.** Seen from above, the bar's roof is a dark brown block over the near half of the court
    (`m-overhead-*`). On foot it is a pale roof.
  - **Sky.** Retro's sky is saturated blue with a flat cream cloud wall. On-foot Low is pale with a posterized arc
    (`sheet-agree-lot`, top).
- **Fix (one source of truth):**
  - Export the bar's stall table and seeded fill to the court: `COURT_CARS.stoppage` from the same
    `parkedFill(day, hour)` the bar uses at the clock the car arrives, kinds and paints from `PARKED_PAINTS`.
  - Paint the accessible stalls from `OUTSIDE.ada`.
  - Run the court's asphalt to the back wall.
  - Drop the shade jitter for this court (or narrow it to 0.97–1.03).
  - Swap the awnings for a stucco-arch band, one quad per bay from an atlas.
  - Turn the bed to the bar's green.
  - State the court's calls and tris before and after. The box shells are batched, so extra cars cost triangles,
    not calls.
- **Files:** `src/game/anaheim/VenueLots.ts` 52–57, `Claudina.ts` 25–110, `ParkingCourt.ts` 20–30 and 59+
  (`stall()`), and a shared table (for example `VenueLots.ts`), read by `src/onfoot/venues/sportsbar/outside.ts` 47
  and `main.ts` 444.

### 5. The strip has no walk: stalls and wheel stops run into the shop walls; the roll-up doors are flat grey panels

- **Where:** `strip-*-day`, `edge-*-day`, `overhead-*-day`; the driving world is the same (`m-strip-*`).
- **Evidence:**
  - In `strip-hd-day-phone` the wheel stops sit about 0.9 m from the wall's foot. Row 0 is at z -9400.55, its
    5.5 m stalls end at -9403.3, and the wall is at about -9404.2. The asphalt meets the stucco with no kerb. The
    DRY CLEANERS door opens straight onto a stall.
  - The roll-up door is one flat 3.6 × 3.4 m quad 0x8d9093 (`venue.ts` 155): no slats, frame, hood box or bollards.
    It alternates with the storefronts along the whole wing (`overhead-hd-day`: about 5 grey slabs).
  - The owner's `lot-strip-mall.jpg` and `lot-strip-corner.jpg` both show a raised concrete walk under the arches.
- **Fix:**
  - A 0.9 m kerbed walk (0.15 m kerb, concrete) along the wing's courtyard face. In OC strips the cars' noses
    overhang the walk. Drop row 0's wheel stops where the kerb stops the car. Keep the stall count and row
    positions.
  - Roll-ups: a slat stripe (a 64 px canvas stripe in the signs or concrete atlas, or a normal strip at HD/Ultra),
    a 0.15 m steel frame, a hood box and a bollard pair. About +40 tris per door, 0 calls (existing batches).
- **Files:** `src/onfoot/venues/sportsbar/venue.ts` 145–175, `lot.ts` 89–103 (row 0's wheel stops), `outside.ts`.

### 6. Sunset: the parked cars' fronts and backs glow cream

- **Where:** `lot-*-sunset` (the first car row), `edge-*-sunset`.
- **Evidence:**
  - Single pixels at (150, 930): `lot-hd-sunset-phone` (234, 214, 181), `lot-ultra-sunset-phone` (230, 209,
    180), `lot-low-sunset-phone` (239, 252, 209).
  - These are brighter than the horizon band above them, next to their own dark sides (21, 17, 16).
  - The bonnets read like lamps.
- **Why:** `parked.ts` 130, the coat's horizon band `cSky * (cB * uCar.y)` (uCar.y 2.4 Low, 1.6 HD). At sunset
  `cSky` is the bright horizon, and a vertical front or back faces it fully.
- **Fix:**
  - Clamp the band by the horizon's luminance against the noon value: a uniform set with the clock.
  - Weight it by the face's alignment with the sun's azimuth, so only the faces toward the low sun catch it.
  - Or restrict `cB` to the shoulders.
  - 0 calls, 0 tris.
- **Files:** `src/onfoot/venues/sportsbar/parked.ts` 100–135 (COAT_FRAG), and the clock hook that sets its uniforms.

### 7. The accessible stalls are the loudest thing in the lot, and their signs read as bare poles

- **Where:** `lot-*`, `car-*`, `overhead-*`, day and night.
- **Evidence:**
  - A full saturated fill, 0x2456b0 (`outside.ts` 263): `lot-low-day` mean (47, 106, 187).
  - At night it stays a deep glowing blue while everything else is grey: `lot-hd-night` (560–700, 1000–1020) is
    (2, 6, 38); Low (5, 15, 66).
  - The owner's `lot-strip-corner.jpg` shows a blue symbol box with blue outlines on bare asphalt, not a filled
    stall.
  - The sign panels are 0.32 m at 1.85 m and face into the stall (`outside.ts` 273). From the aisle and from the
    lot camera they read as three thin grey poles standing among the cars (`lot-hd-night` crop at 130, 238 and
    393 px).
- **Fix:**
  - Keep the positions and the count (owner).
  - Drop the full fill: a blue outline, the symbol box (the existing decal) and a hatched access aisle.
  - A 0.45 × 0.6 m sign facing the aisle, on the 2.1 m pole.
  - About −2 tris per stall, 0 calls.
- **Files:** `src/onfoot/venues/sportsbar/outside.ts` 254–275.

### 8. Night: the strip's front and the lot's strip side are black

- **Where:** `strip-*-night`, `edge-*-night`, `end-*-night`, `overhead-*-night`.
- **Evidence:**
  - `strip-hd-night-phone`: the asphalt in front of the strip (100–700, 1400–1650) is (0, 2, 9) and the wall
    (500–780, 800–950) is (19, 17, 18). Low: (4, 5, 10) and (35, 33, 37).
  - Overhead at night, the strip side of the lot is unlit beyond the pools. One small lamp shows in the whole
    strip frame.
  - The owner's `lot-strip-mall.jpg` has a wall pack over every arch.
- **Why:** `venue.ts` 413–417 puts wall packs on our unit's courtyard wall only. The strip has emissive glass in about
  a third of the bays (`venue.ts` 159–166) but no light reaches the ground.
- **Fix:**
  - A wall pack over each strip bay: a small box in the existing lamps batch, plus `kit.light` ch 1, i about 40,
    reach 10, down 1.6, baked into the ground's vertex glow. About 12 tris per bay (about 20 bays, about +240 tris),
    0 calls.
  - Lit tenant bands after dark (emissive on the band material).
  - Gate: the asphalt within 2 m of the strip ≥ 25/255 at Sat 21:00, without beige (see item 1).
- **Files:** `src/onfoot/venues/sportsbar/venue.ts` 145–175 and 413–417.

### 9. The busiest night shows the emptiest lot

- **Where:** `lot-*-night`, `overhead-*-night`, `strip-*-night` (Sat 21:00).
- **Evidence:**
  - `scripts/probe-fill.mjs`, Low: the share is 0.462 at every hour (the steady crowd). Cars parked: Sun 12:30 28,
    Sun 16:22 22, Fri 19:00 28, Fri 21:00 24, Sat 13:00 26, Sat 19:00 19, **Sat 21:00 18**, Sat 23:00 25, Tue
    12:30 25. Still 18 after `sim(30)`.
  - The count follows only the seed `day·100 + hour` (`main.ts` 444) through `r() > share·(0.75 + 0.5·near)`
    (`parked.ts` 305–306).
  - Its "near the gate" weight measures from Lot 57's gate (`s.x + 5, s.z − 20`), not the back door.
  - So the busiest night of the week has 18 of 47 stalls filled (row 0 nearly empty: `strip-*-night` parked 1/0k)
    while about 60 guests are inside.
- **Fix:**
  - Fill to a fixed target (for example 30 of 47 ± 2 by seed, "always busy but not packed").
  - Shuffle the stalls with the seed, weighted toward the back door (-6616.75, -9351.9), and take the first N. The
    same seed then still chooses the stalls.
  - Cost: the parked rows grow with the count near the camera. At START, Ultra `lot` is 10 / 76k at 18 cars and
    13 / 121k at 28. Measure Low and HD budgets at 30.
- **Files:** `src/onfoot/venues/sportsbar/parked.ts` 297–318, `main.ts` 444–447.

### 10. The west end is a lawn of polka-dot domes, and four storefronts face it with no way in

- **Where:** `overhead-*-day` (a player camera: the overhead view), `end-*-day`, `edge-*-day`.
- **Evidence:**
  - A flat green rectangle with about 40 hemispheres (green and red-tipped) scattered evenly
    (`overhead-ultra-day-phone` 0–500, 500–1000).
  - The bed is a flat `plants.cap` (0x4c6436) with the shrubs on a 3.4 × 3.1 m grid jittered by ±0.9 m
    (`outside.ts` 479–488).
  - `end-hd-day`: NUTRITION & WELLNESS, INSURANCE, DENTAL OFFICE and BARBER stand behind the bed with no walk to
    their doors.
  - The owner's photos show clipped red-tipped hedges as continuous rows on mulch, birds of paradise, a stone
    planter wall and a walk along the storefronts.
- **Fix:**
  - Keep the -6640 cut.
  - A 2.4 m walk along the strip's face across the bed, with a cut through the kerb to the lot.
  - Mulch (brown) under the planting instead of lawn green.
  - The shrubs as a continuous clipped hedge along the kerb plus clumps, with sizes varied.
  - Two palms.
  - 0–1 calls (existing batches), a few hundred tris.
- **Files:** `src/onfoot/venues/sportsbar/outside.ts` 470–490 (the bed), `venue.ts`.

### 11. The lot's people stand in a row across the drive aisle

- **Where:** `edge-hd-day` (5 figures side by side at the stall ends), `lot-*`, `third-*`.
- **Evidence:**
  - Every stander's spot is at the stall's aisle end, z = s.z ± (2.75 + 0.75) (`lotfolk.ts` 52). Neighbouring
    stalls put people on one line in the aisle, reading as a queue in traffic.
  - The same 5 / 10 / 16 (Low / HD / Ultra) at noon and on Saturday night (folk 16/16 in every Ultra frame).
- **Fix:**
  - Jitter each spot (±0.6 m along and across).
  - Add spots beside the driver's door between cars, on the centre walkway (`OUTSIDE.walkway`) and by the back
    door's wall.
  - Group 2–3 facing each other.
  - No more than one group per stall pair.
  - Optionally +30% after 18:00 while open, if the budgets allow (people at Low: 17 calls / 25.5k tris in
    `lot-low-day`).
  - 0 extra calls for the moves.
- **Files:** `src/onfoot/venues/sportsbar/lotfolk.ts` 32 and 44–100.

### 12. The skyline over the strip is bare, and the street trees are toys

- **Where:** every lot view above the roofline (`lot-`, `edge-`, `end-*-day`), `street-*-day`.
- **Evidence:**
  - Only mountains and wires above the strip.
  - The owner's `lot-strip-mall.jpg` and `lot-strip-corner.jpg` show rows of tall fan palms above the roofline and an
    office block beyond.
  - At the street edge, `street-low-day` and `street-hd-day` show cone "pines" made of card layers and short palms
    with dense round heads.
  - The driving world has round broadleaf trees there (`m-street-*`), so the species also disagree.
- **Fix:**
  - One instanced row of palm cards behind the strip: about 30 palms × 2 crossed quads = 120 tris, 1 call,
    alpha-tested, flat silhouettes at Low.
  - Make the street-edge species the same in both worlds.
- **Files:** `src/onfoot/venues/sportsbar/venue.ts` or `outside.ts`, `leaves.ts` (`leafAtlasTex`),
  `src/game/anaheim/Claudina.ts`.

### 13. Ultra is no visible step over HD in the lot, for +24 calls and +100–200k tris

- **Where:** every view.
- **Evidence:**
  - Mean absolute difference, HD against Ultra, whole frame / lower half (the asphalt):
    - lot day 6.6 / 2.8, lot night 4.4 / 2.7
    - door day 4.9 / 2.9
    - edge day 6.3 / 4.4, edge night 3.3 / 2.9
    - overhead day 8.6 / 4.6
    - third day 7.2 / 4.7
  - Cost:
    - lot day 126 / 341,207 against 102 / 224,678
    - overhead day 175 / 614,427 against 150 / 420,305
    - third day 150 / 548,255 against 126 / 379,019
  - Ultra's parked rows at 28 cars: 13 / 121k against HD 22 / 84k.
- **Fix:** spend Ultra on what reads on a phone in the lot:
  - close-range asphalt relief with a roughness map (sealed cracks glossier);
  - a wet sheen in the drain lines from the reflection cube;
  - warm pool light on the cars (item 3) with soft contact shadows.
  - Or cut the Ultra-only parked detail beyond about 25 m.
  - State the gain as a measured difference against HD.
- **Files:** `src/onfoot/venues/sportsbar/look.ts` (`BarLook`), `surfaces.ts`, `parked.ts` (level-of-detail
  distances).

### 14. From the car you never see the lot or drive into it

- **Where:** `sheet-car-drive.jpg`.
- **Evidence:**
  - From the cockpit (`roll-cockpit-*`, `approach-cockpit-*`), the court is hidden behind the street-edge hedge,
    the palms and the bar's wall. Only the chase camera glimpses the strip.
  - Park happens in place on Claudina's kerb (link 745, s 152; x -6597.8, z -9382.7).
  - After Get out, the first frame (`foot-*-phone`, at -6596.97, -9372.17) is on the street side by the front door,
    about 18 m from "your stall" (-6612.6, -9380.6).
  - The brief's "drive into the V&V lot and park" cannot be done in START.
- **Fix:**
  - Cheapest: when parking at V&V, frame the Park prompt and the parked screen on the court (a chase or orbit
    camera aimed over the hedge).
  - Bigger work (a network and Park change; not a graphics pass): an aisle link off 745 into the court, ending in
    "your stall".
- **Files:** `src/game/anaheim/VenueLots.ts`, `Claudina.ts`; the Park flow (UI, out of this pass's bounds: note
  only).

### 15. Camera and sky artefacts over the lot

- **Where:** HD and Ultra `door-*-day` (looking toward the sun); Low, every day frame.
- **Evidence:**
  - HD and Ultra: the sun's lens-flare ghosts land on the asphalt as four rings at about (374, 746), (416, 990),
    (462, 1216) and (520, 1530) in `door-hd-day-phone`. The same appear in `door-ultra-day-phone`.
  - Low: the sky dome posterizes into a hard darker arc across the top of every lot frame (`lot-low-day`,
    `door-low-day`, `end-low-day`).
  - These are scene-wide, not the lot's own: low priority.
- **Fix:**
  - Fade the ghosts with the sun's off-axis angle and cap their alpha below the sky's.
  - Dither the Retro sky gradient, or give it fewer and softer steps.
- **Files:** `src/onfoot/venues/sportsbar/main.ts` 644 and 941 (the flare), the on-foot sky and the Retro grade
  (`src/onfoot/lot57/look.ts`, read only for Lot 57).

## Owner choices kept (not to be redone or undone by the fixes)

The lot 30% smaller (`LOT_CUT_X` -6640); two doors (main on the freeway side, back door from the lot); the accessible
stalls (3 in row 3 by the back door, 2 at the strip corner); the steady crowd ("always busy but not packed", about 60
guests); "Retro Low stays stylised" with detail and realism at HD and Ultra (2026-12-08); people round the lot
standing by cars, talking, walking to and from the door. Every fix above keeps these.

## Not run, and limits for the fixers

- Not run in this audit: `node tests/sportsbar-s4.mjs --only=budgets --presets=low,hd --page=<bar html>` (must stay
  16 of 16 after each fix), the on-foot step memory check (peak 296 MiB must not rise), the regression suite, and a
  real iPhone. All frames are headless Chromium with SwiftShader, so the absolute colours are SwiftShader's; the
  comparisons (night vs noon, HD vs Ultra, on foot vs from the car) are like for like.
- The from-car wide set (1440x810) failed at the Park tap in the batch: the wide context has no touch. Fixed in
  `drive-lot.mjs` (a click when wide), then both wide runs (Retro day, Ultra night) were run again in full, with 0
  errors.
- Out of bounds for the fixes (cars round 2 owns them): `src/preview/*`, `src/game/render/style.ts`,
  `src/game/vehicle/*`, the reveal in `src/game/Game.ts`; also the bar's inside, the people builder, the store,
  prices and UI. `parked.ts` is in bounds: it is how the lot places and lights the parked cars, not their models.
- State draw calls and triangles for every change (the tables below are START).

## START costs

**On foot, phone** (frame = whole frame, `stats().pass`; parked = the parked-car rows; cars = parked count)

| view | time | Low calls / tris | HD calls / tris | Ultra calls / tris | parked Low / HD / Ultra | cars |
|---|---|---|---|---|---|---|
| car | Sun 12:30 | 75 / 135,315 | 94 / 244,508 | 121 / 424,643 | 19/30k · 19/68k · 13/106k | 28 |
| car | Sat 21:00 | 73 / 125,559 | 95 / 236,077 | 122 / 400,785 | 13/21k · 16/63k · 10/76k | 18 |
| door | Sun 12:30 | 84 / 118,075 | 107 / 210,214 | 141 / 347,977 | 4/4k · 4/7k · 4/7k | 28 |
| door | Sat 21:00 | 89 / 118,763 | 112 / 206,666 | 146 / 339,601 | 4/4k · 4/7k · 4/7k | 18 |
| edge | Sun 12:30 | 66 / 115,728 | 91 / 219,641 | 118 / 390,919 | 10/15k · 16/46k · 10/75k | 28 |
| edge | Sun 16:22 | 73 / 125,276 | 98 / 231,335 | 122 / 398,577 | 13/24k · 19/65k · 10/91k | 22 |
| edge | Sat 21:00 | 74 / 116,006 | 93 / 226,837 | 123 / 378,769 | 13/15k · 13/43k · 10/60k | 18 |
| end | Sun 12:30 | 62 / 107,272 | 81 / 194,129 | 114 / 348,951 | 7/6k · 7/15k · 7/15k | 28 |
| end | Sat 21:00 | 67 / 110,920 | 86 / 199,039 | 119 / 331,125 | 7/9k · 7/15k · 7/15k | 18 |
| lot | Sun 12:30 | 80 / 123,795 | 102 / 224,678 | 126 / 341,207 | 19/34k · 22/83k · 13/121k | 28 |
| lot | Sun 16:22 | 81 / 128,708 | 103 / 197,720 | 130 / 308,651 | 16/20k · 19/51k · 13/68k | 22 |
| lot | Sat 21:00 | 79 / 129,846 | 101 / 231,394 | 128 / 325,645 | 13/21k · 16/63k · 10/76k | 18 |
| overhead | Sun 12:30 | 126 / 197,986 | 150 / 420,305 | 175 / 614,427 | 19/54k · 22/141k · 13/204k | 28 |
| overhead | Sat 21:00 | 129 / 184,343 | 150 / 391,927 | 178 / 549,097 | 16/40k · 16/111k · 10/136k | 18 |
| street | Sun 12:30 | 101 / 153,739 | 119 / 327,954 | 149 / 505,677 | 16/20k · 16/49k · 13/83k | 28 |
| street | Sat 21:00 | 100 / 144,873 | 118 / 318,014 | 148 / 475,915 | 10/10k · 10/33k · 7/38k | 18 |
| strip | Sun 12:30 | 62 / 102,414 | 81 / 196,303 | 114 / 352,897 | 7/3k · 7/15k · 7/15k | 28 |
| strip | Sun 16:22 | 63 / 102,834 | 82 / 193,249 | 115 / 345,951 | 4/3k · 4/15k · 4/15k | 22 |
| strip | Sat 21:00 | 60 / 94,909 | 80 / 187,141 | 113 / 330,523 | 1/0k · 1/0k · 1/0k | 18 |
| third | Sun 12:30 | 105 / 169,000 | 126 / 379,019 | 150 / 548,255 | 19/35k · 22/91k · 13/128k | 28 |
| third | Sat 21:00 | 104 / 158,020 | 122 / 351,151 | 149 / 518,091 | 13/23k · 13/62k · 7/83k | 18 |

**On foot, wide** (frame = whole frame, `stats().pass`; parked = the parked-car rows; cars = parked count)

| view | time | Low calls / tris | HD calls / tris | Ultra calls / tris | parked Low / HD / Ultra | cars |
|---|---|---|---|---|---|---|
| door | Sun 12:30 | 92 / 129,665 | 115 / 238,052 | 146 / 380,451 | 10/10k · 10/29k · 7/38k | 28 |
| door | Sat 21:00 | 98 / 130,079 | 118 / 227,728 | 152 / 354,281 | 10/10k · 7/22k · 7/22k | 18 |
| edge | Sun 12:30 | 80 / 149,281 | 105 / 292,321 | 129 / 485,623 | 16/37k · 22/103k · 13/162k | 28 |
| edge | Sun 16:22 | 84 / 150,793 | 109 / 287,647 | 133 / 461,853 | 16/38k · 22/106k · 13/144k | 22 |
| edge | Sat 21:00 | 82 / 146,147 | 101 / 283,867 | 131 / 433,709 | 13/34k · 13/85k · 10/106k | 18 |
| end | Sun 12:30 | 71 / 122,192 | 90 / 230,234 | 123 / 380,015 | 10/10k · 10/37k · 10/37k | 28 |
| end | Sat 21:00 | 79 / 128,666 | 95 / 235,240 | 128 / 366,601 | 13/17k · 10/38k · 10/38k | 18 |
| lot | Sun 12:30 | 112 / 163,950 | 133 / 378,905 | 157 / 509,905 | 19/43k · 22/112k · 13/166k | 28 |
| lot | Sun 16:22 | 116 / 186,833 | 137 / 378,025 | 161 / 507,627 | 19/38k · 22/106k · 13/144k | 22 |
| lot | Sat 21:00 | 111 / 183,383 | 132 / 388,615 | 159 / 488,657 | 13/35k · 16/103k · 10/129k | 18 |
| overhead | Sun 12:30 | 125 / 197,305 | 150 / 424,545 | 175 / 623,025 | 19/55k · 22/145k · 13/212k | 28 |
| overhead | Sat 21:00 | 128 / 182,368 | 150 / 390,803 | 178 / 549,705 | 16/40k · 16/111k · 10/136k | 18 |
| street | Sun 12:30 | 107 / 170,960 | 125 / 373,496 | 152 / 567,247 | 19/35k · 19/93k · 13/144k | 28 |
| street | Sat 21:00 | 106 / 162,560 | 127 / 363,164 | 154 / 537,441 | 13/26k · 16/77k · 10/98k | 18 |
| strip | Sun 12:30 | 66 / 111,657 | 88 / 212,621 | 118 / 377,037 | 10/10k · 13/29k · 10/37k | 28 |
| strip | Sun 16:22 | 67 / 105,959 | 86 / 198,637 | 119 / 354,107 | 7/4k · 7/18k · 7/22k | 22 |
| strip | Sat 21:00 | 68 / 107,907 | 87 / 199,733 | 120 / 344,955 | 7/6k · 7/11k · 7/15k | 18 |

**From the car, phone** (driving game, `perfCalls` / `perfTris`; m-* = the photo-mode match frames at the on-foot cameras; foot = the bar page after Get out)

| shot | Retro Low day | Retro Low night | Ultra day | Ultra night |
|---|---|---|---|---|
| roll-cockpit | 125 / 240,570 | 128 / 240,852 | 229 / 568,400 | 230 / 568,786 |
| roll-chase | 160 / 347,296 | 164 / 347,582 | 298 / 716,486 | 300 / 752,040 |
| approach-cockpit | 123 / 225,227 | 126 / 225,509 | 226 / 592,544 | 227 / 551,842 |
| approach-chase | 160 / 294,475 | 164 / 294,761 | 299 / 754,412 | 301 / 701,898 |
| m-lot | 61 / 254,489 | 64 / 254,771 | 100 / 415,427 | 125 / 449,233 |
| m-overhead | 75 / 286,019 | 78 / 286,301 | 139 / 552,050 | 129 / 548,504 |
| m-street | 158 / 337,579 | 162 / 337,865 | 296 / 735,738 | 298 / 736,096 |
| m-edge | 61 / 259,085 | 64 / 259,367 | 101 / 423,223 | 116 / 437,329 |
| m-strip | 59 / 251,098 | 62 / 251,380 | 109 / 425,745 | 99 / 412,875 |
| m-door | 60 / 259,323 | 63 / 259,605 | 99 / 426,625 | 100 / 426,979 |
| m-end | 59 / 254,297 | 62 / 254,579 | 97 / 415,455 | 119 / 416,061 |
| parked | - | - | - | - |
| foot | 99 / 119,019 | 106 / 119,204 | 156 / 347,149 | 163 / 349,873 |

**From the car, wide** (driving game, `perfCalls` / `perfTris`; m-* = the photo-mode match frames at the on-foot cameras; foot = the bar page after Get out)

| shot | Retro Low day | Ultra night |
|---|---|---|
| roll-cockpit | 141 / 255,097 | 382 / 894,809 |
| roll-chase | 165 / 319,327 | 334 / 752,144 |
| approach-cockpit | 140 / 241,760 | 374 / 827,838 |
| approach-chase | 165 / 356,622 | 335 / 799,483 |
| m-lot | 62 / 255,802 | 127 / 451,843 |
| m-overhead | 165 / 347,618 | 324 / 766,224 |
| m-street | 163 / 347,847 | 329 / 751,668 |
| m-edge | 66 / 266,408 | 122 / 448,213 |
| m-strip | 63 / 254,568 | 130 / 439,979 |
| m-door | 65 / 265,547 | 129 / 460,642 |
| m-end | 65 / 266,296 | 133 / 468,971 |
| parked | - | - |
| foot | 109 / 129,565 | 171 / 359,971 |

