# Cars 2026-12-16, audit: the free and earnable cars (Rossini GT, Folata, Tempesta, Vela E)

The owner (2026-12-15 ~11:35 PM PT): "keep making the graphics better for the cars on both retro and ultra
specifically the paid models but also the other ones as well too." Brief: `owner-refs/briefs/cars-graphics-2026-12-16.md`;
method: `owner-refs/briefs/graphics-passes-2026-12-01.md`. This folder is the audit for `rossini-gt`, `rossini-brio`,
`rossini-corsa` and `vela-e`, with the paid cars beside them as the bar to reach (not to copy). No source file was
changed. Not committed (the fix stage commits).

## How the frames were made

- **Build:** the frozen START build (`/home/user/cars-start/top-speed-ultra.html`, from commit `a4f195300`).
- **Shot:** 2026-12-15 11:38 PM to 2026-12-16 12:00 AM PT, headless Chromium, `--use-angle=swiftshader`.
- **In-game frames:** `control/gfx/cars-night-2026-12-07/scripts/shoot.mjs`, run as
  `--looks=retro,ultra --views=seat,hood,chase --steer=straight,left --car=rossini-gt,rossini-brio,rossini-corsa,vela-e`,
  with `--time=day` and `--time=night`.
  - The phone: 390 x 844 at DPR 2.
  - The road: Free Drive on the I-405 North 45 % along, 40 m/s in lane 2, traffic reseed 405, the world run 5 s and
    held.
  - Retro = Low with the Retro style. Ultra = Ultra, adaptive off.
  - Left wheel = 0.6 rad.
  - Draw calls and triangles per frame: `frames-day.json` and `frames-night.json`, no page errors.
- **Garage stage:** `scripts/stage.mjs`, this audit's copy of `control/gfx/cars-pass2/garage-shoot.mjs`.
  - It shoots 390 x 844 at DPR 2 with the governor left at its own scale (pass 2 forced 0.5).
  - It also shoots 1440 x 900 (`--wide`) for detail.
  - Log: `garage-stage.log`.
  - Every free car's stage is one of the six still pictures (`revealShow.stills` 6, `built` false). Retro and Ultra
    show the same picture (the stage has its own renderer, not the Retro style). Only Ultra draws a little crisper.
- **Paid cars in the comparison sheets:** the paid audit's START frames, the same tool and settings (from the shared
  scratchpad's `paid-audit/`; the paid audit keeps its own copies). The paid cars' garage frames are this audit's own
  `stage.mjs` run.
- **Numbers:** `scripts/measure.py` writes `measure-start.json` (pixel boxes; all are 780 x 1688 frame coordinates
  unless a stage canvas is named). `scripts/geo.mjs` writes `geo-start.json`: each car's own exterior and cabin as the
  game builds them (meshes, triangles), on Retro Low (the car's `phone` quality) and Ultra (`high`).
- **Not shot:** sunset; HD; the cars' fronts at night (no game camera shows them but `free`/`cinematic`); the other
  paints and the second rim styles.

## Sheets

- One per car, the START build: rows Retro Low day / night and Ultra day / night; columns seat (straight, left), hood,
  chase and the chase camera's car at 2x; then the garage stage on Retro, Ultra and 1440 x 900.
  - `sheet-rossini-gt.jpg`
  - `sheet-rossini-brio.jpg`
  - `sheet-rossini-corsa.jpg`
  - `sheet-vela-e.jpg`
- Side by side, the paid cars first:
  - Hood: `cmp-hood-{retro,ultra}-{day,night}.jpg`
  - Chase: `cmp-chase-{retro,ultra}-{day,night}.jpg`
  - Seat: `cmp-seat-{retro,ultra}-day.jpg` and `cmp-seat-cowl-{retro,ultra}-day.jpg`
  - Garage: `cmp-garage-stage-{retro,ultra,wide}.jpg`
- Details:
  - `detail-garage-fronts.jpg`
  - `detail-garage-wheels.jpg`
  - `detail-garage-tempesta-roof-flank.jpg`
  - `detail-garage-tempesta-grille.jpg`
  - `detail-tempesta-hood.jpg`
  - `detail-vela-roof.jpg`
- The frames, as JPEG (quality 85):
  - In-game: `<car>-<view>-<look>[-straight|-left]-<day|night>.jpg`
  - Garage: `<car>-garage-stage-{retro,ultra,ultra-wide}.jpg` and `<car>-garage-screen-{retro,ultra}.jpg`

## Budgets at START (`geo-start.json`)

| Car | Exterior, Retro Low | Exterior, Ultra | Cabin, Retro Low | Cabin, Ultra |
| --- | --- | --- | --- | --- |
| Rossini GT | 20 meshes, 32,530 tris | 20, 58,756 | 47, 30,016 | 47, 45,035 |
| Folata | 21, 33,266 | 21, 59,054 | 48, 31,416 | 48, 46,058 |
| Tempesta | 19, 35,747 | 19, 63,563 | 49, 31,048 | 49, 45,826 |
| Vela E | 20, 30,336 | 20, 57,078 | 39, 26,028 | 39, 39,595 |
| OC Hypercar (paid) | 28, 49,163 | 28, 86,146 | 57, 54,191 | 57, 73,128 |
| Rovente (paid) | 25, 45,760 | 25, 98,892 | 48, 52,000 | 48, 83,106 |

- The free cars carry 0.59-0.71 of the paid cars' exterior triangles and 0.54-0.62 of their cabin triangles. There is
  room for detail without leaving the paid cars' envelope.
- The whole frame (`frames-*.json`):
  - Retro Low, seat: 351-370 draw calls and 0.51-0.55 M triangles. The first pose of each run (the GT) is 305 / 317
    calls while the world streams in.
  - Retro Low, chase: 387-409 calls.
  - Ultra, seat: 846-877 calls. The GT's seat poses, the first of each run, are 524-638 while the world streams in.
- `car-kit.ts` merges every part into one mesh per material key. A part added under an existing key (`dark`, `carbon`,
  a lamp key) costs triangles, not draw calls. That is the way to add detail on Retro Low without new calls.

## What looks wrong or weak, worst first

The order is by how much an iPhone player sees it. Retro Low is a new player's default; the seat is the default
camera; the garage is the first screen.

1. **From the seat, the free cars show almost no bonnet.** All four cars, both looks, day and night, seat camera.
   - **What's wrong:** the paid cars' sculpted bonnets fill the bottom of the windscreen. On the GT, Folata, Tempesta
     and Vela E you see a flat charcoal dash top, the binnacle's hood and a black wiper bar. Paint shows only as two
     slivers at the corners. It reads as sitting high in a generic car.
   - **Measured:** bonnet paint by hue in y 500-900 (`measure-start.json`, `seat-bonnet-*`).

     | Car | Retro | Ultra |
     | --- | --- | --- |
     | Rossini GT | 0.58 % of the frame | 0.77 % |
     | Folata | 0.34 % | 0.05 % |
     | Tempesta | 0.41 % | 0.15 % |
     | Rovente (paid) | 4.06 % | 3.78 % |

     The OC Hypercar's silver bonnet spans about y 535-760 of the frame (it can't be masked from the grey road by
     colour; see the sheet).
   - **Frames:** `cmp-seat-cowl-retro-day.jpg`, `cmp-seat-cowl-ultra-day.jpg`, `cmp-seat-ultra-day.jpg`.
   - **Fix:** do what Sunday pass A did for the hypercar (`hyperHood`), per car and in each car's own character:
     - raise the front fender crests (`FH`) near the cowl a few cm so they rise into the screen's lower corners;
     - give the bonnet a centre crown between the `frontLid` shut lines;
     - and/or drop the free cars' dash top and binnacle hood 1-2 cm and thin the black cowl bar.

     Keys and existing surfaces only: no new meshes.
   - **Files:** `car-shape.ts` (FH/CC keys, a `hyperHood`-like block for the four), `car-body.ts`, `cockpit.ts`.
   - **Risk:** it also changes the outside silhouette (keep it to a few cm). The phone check
     `hood from the seat` must stay passing.

2. **Retro Low hood camera: the bonnet is one flat block of colour.** GT, Folata and Vela E (the Tempesta's vent is
   item 9), Retro, hood camera, day and night.
   - **What's wrong:** about a third of the phone screen is a single tone with no shape, crease, highlight or
     reflection. The hypercar's bonnet shows 5 bands.
   - **Measured:** box x 60-720, y 1250-1480, luminance p10-p90 and the 8-step levels holding 1 % or more.

     | Car | Day | Levels | Night | Levels |
     | --- | --- | --- | --- | --- |
     | Rossini GT | 82-88 | 1 | 14-19 | 2 |
     | Folata | 90-95 | 4 (the crease line) | | |
     | Vela E | 223-227 | 2 | 117-122 | 2 |
     | OC Hypercar (paid) | 178-215 | 5 | 61-101 | 7 |
     | Rovente (paid) | 83-85 | | | |

     The Rovente's bonnet is just as flat (the paid audit's call; the same fix covers it).
   - **Frames:** `cmp-hood-retro-day.jpg`, `cmp-hood-retro-night.jpg`.
   - **Fix (Retro only):** a faint stepped sky reflection on car paint within a few metres of the eye: two hard bands
     of `uRetroSky` by the normal's tilt toward the view, like `RETRO_CHROME`'s banding but weak. Set it per material,
     as `userData.retroSkyShade` already is for the hypercar's paint (`LIGHTS_PARS`). Item 1's bonnet crown also gives
     the toon split something to draw.
   - **Files:** `src/game/render/style.ts`, `car-mats.ts` / `car.ts` (the paint's userData).
   - **Cost:** shader only, no calls.
   - **Risk:** the ink pass and dither on the chase camera's car must not get noisier. Ease it out past about 5.5 m as
     `RETRO_SKY_SHADE` does.

3. **The cabins are one charcoal cabin.** All four, both looks, seat camera.
   - **What's wrong:** the GT, the Folata and the Tempesta share the same round-boss wheel, the same round tach and the
     same dash. Only the 12-o'clock marker's colour and the Folata's red start button differ. The Vela E has its own
     yoke and screen in the same charcoal. The themes in `cockpit.ts` already give each car its own seats (GT tan
     `0x7a3f1c`, Folata navy, Vela cream), but no seat is in view.
   - **Measured:** saturated pixels (saturation over 0.35, the driver's sleeves left out), y 760-1400, day
     (`seat-cabin-colour-*`).

     | Car | Retro | Ultra |
     | --- | --- | --- |
     | Rossini GT | 0.9 % | 1.1 % |
     | Folata | 0.8 % | 1.2 % |
     | Tempesta | 1.0 % | 1.3 % |
     | Vela E | 0.2 % | 0.5 % |
     | Rovente (paid) | 38.8 % | 26.1 % |
     | OC Hypercar (paid) | 1.7 % | 1.9 % |

     The hypercar's carbon and ice-blue accents carry it.
   - **Frames:** `cmp-seat-retro-day.jpg`, `cmp-seat-ultra-day.jpg`, the four sheets.
   - **Fix:** carry each theme's own colour onto what the seat sees, by materials only (no new meshes):
     - GT: tan nappa on the dash top and door tops.
     - Folata: a navy dash with its blue stitch and an aluminium band lit by day.
     - Tempesta: the carbon band across the dash, Alcantara with a yellow stripe, yellow shift lights over the tach.
     - Vela E: cream lower dash and door cards round its blue screen.

     One more step each would separate the three Rossini wheels: the Tempesta a flat-bottom rim, the GT a three-spoke
     with the tan.
   - **Files:** `cockpit.ts` (THEMES, `dash`/`band`/`door` materials), `car-dash.ts`, `wheel-sport.ts`.
   - **Risk:** keep the hands clear of new rims (the `scarlatta` hands check style); the iPhone memory ceiling (shared
     textures only).

4. **The Vela E's tail is a plain white panel with one 2-pixel red line.** Vela E, both looks, chase camera, day and
   night. This is the known leftover (sunday-cars "Left" 3).
   - **What's wrong:** by day the lamp is a hairline across a broad white tail. At night its glow runs about 9-17 px
     past the body's sides at each end. Every other car has a lamp shape you can read.
   - **Measured** (`vela-tail-*`):
     - Day: the line is rows 978-979 (2 px) by x 309-470, on a white tail about 100 px tall at the centre
       column (y 921-1023).
     - Night: rows 975-983, x 264-515. The body's edge is about x 273 on the left and about 506 on the right.
   - **Frames:** `cmp-chase-{retro,ultra}-{day,night}.jpg`, `sheet-vela-e.jpg`.
   - **Fix:** the Vela's own tail, kept electric and clean:
     - a full-width gloss-black glass band (6-8 cm) across the tail, which also breaks up the white;
     - a 2-3 cm lit bar inside it, wrapping a little round the corners, with five matrix cells at each end (the
       nose's `sail` language) and the VELA name in the band (our brand);
     - the night glow held inside the body's outline.

     Under existing kit keys: about +300 triangles, no calls.
   - **Files:** `car-body.ts` (`tailStyle 'vela'`), `car-mats.ts` (lamp), `PlayerCar.ts` (tail glow size).

5. **The Tempesta's tail is the Rossini GT's.** Tempesta (and GT), both looks, chase camera, day and night.
   - **What's wrong:** the same two red bars, black panel, twin round tips and diffuser. Only the paint and the
     Tempesta's little rain light tell them apart. The 30,000-credit track car looks like the starter car from the
     camera most players race with. The Tempesta's `exhaust: 'high'` and the GT's `'twin'` draw alike from behind.
   - **Frames:** `cmp-chase-retro-day.jpg` (GT and Tempesta side by side), `cmp-chase-ultra-night.jpg`.
   - **Fix:** give the Tempesta its own tail signature:
     - its headlamps' `bolt` stroke as the tail lamps;
     - a centre-exit pair high in a wider carbon diffuser;
     - a black carbon rear panel.

     No wing: the owner's 2026-11-24 call stands. It changes the car's face from behind, so show the owner first (as
     cars pass 2 did for the headlamps, "yes change it").
   - **Files:** `car-body.ts` (`tailStyle 'corsa'`, exhaust `'high'`), `car-shape.ts`.

6. **The Tempesta's Track Yellow loses its colour.** Tempesta, both looks, chase, hood and stage.
   - **What's wrong:** on Ultra by day it reads cream or khaki. On the stage it reads mustard: the stage takes every
     body to about a third of its paint's value at the door, and a red or blue still reads red or blue there, but a
     yellow reads mustard. On Retro at night it reads olive.
   - **Measured:**
     - Ultra chase (`chase-paint-*`): median saturation 0.43 against the paint's 0.90. The GT keeps 0.76 (paint 0.92)
       and the Folata 0.70.
     - Ultra hood band (x 300-480, y 1185-1215): (191, 180, 124), saturation 0.35.
     - Stage door (`stage-door-*`): HSV 45 deg, 0.77, value 0.41. The paint is 47 deg, 0.90, 0.96.
     - Retro night hood band: (101, 82, 10).
   - **Frames:** `cmp-chase-ultra-day.jpg`, `cmp-hood-ultra-day.jpg`, `detail-garage-fronts.jpg`,
     `cmp-hood-retro-night.jpg`.
   - **Fix:** for this paint keep the colour under the clear coat:
     - a lower sky share in the clear coat's reflection, or a reflection tinted toward the base, so the grey sky stops
       washing it out;
     - a slight warm flop at grazing angles, like the Rovente's candy flop work;
     - on the stage, a fill that lifts the yellow's value.

     The paint's hex as sold stays `0xf5c518`; only how it is drawn changes.
   - **Files:** `car-mats.ts` (paint, `PaintFinish`), `car.ts`, `stage.ts`.

7. **The Vela E's Glacier White reads cold silver or lilac.** Vela E, both looks, stage, hood and chase.
   - **What's wrong:** the garage card shows a cream-white swatch next to a silver-grey car. From the hood on Ultra it
     is a blank blue-grey sheet. On Retro at night its bonnet is a flat lilac sheet brighter than the hypercar's
     silver.
   - **Measured:**
     - Stage door: (104, 106, 107), hue 207 deg, saturation 0.03, value 0.42. The paint is `#f3f1ec`, a warm hue
       (43 deg) at value 0.95.
     - Ultra hood: (194, 204, 210), p10-p90 200-205, 2 levels.
     - Retro night hood: (108, 120, 147), p10-p90 117-122, 2 levels. The hypercar's silver is (71, 86, 121) with 7
       levels.
   - **Frames:** `cmp-garage-stage-wide.jpg`, `vela-e-garage-screen-retro.jpg`, `cmp-hood-ultra-day.jpg`,
     `cmp-hood-retro-night.jpg`, `cmp-chase-retro-night.jpg`.
   - **Fix:** draw it as a solid gloss white, not a silver:
     - no metal flake, a warmer base, and a clear coat that mirrors the sky with contrast, so the bonnet shows the
       horizon line;
     - on Retro at night, cap the near-eye lift (`uRetroFloor` / ambient) for near-white car paint so it sits under
       the lit road, not over it.
   - **Files:** `car-mats.ts` (the Vela's paint), `car-shape.ts` (`VELA` finish), `style.ts` (night lift for paint).

8. **The rear glass on the three Rossinis is a flat dark slab.** GT, Folata, Tempesta, both looks, chase camera, day.
   - **What's wrong:** the panel in the middle of the car from behind has no reflection, no engine and no louvre. The
     hypercar shows its engine and airbox there, the Rovente its spine.
   - **Measured:** box x 350-420, y 895-935, luminance p10-p90 (`chase-reardeck-*`).

     | Car | Retro | Ultra |
     | --- | --- | --- |
     | Rossini GT | 49-54 | 43-49 |
     | Tempesta | 49-54 | 45-51 |
     | OC Hypercar (paid) | 52-209 | 6-212 |

   - **Frames:** `cmp-chase-retro-day.jpg`, `cmp-chase-ultra-day.jpg`.
   - **Fix:** an engine under the glass, its own per car:
     - GT: two intake banks and a red crackle "R" cover;
     - Folata: one smaller cover;
     - Tempesta: carbon (with item 5).

     Lighter tint over it, and a stepped sky band on Retro. Built under existing keys (`dark`, `alu`/`metal`,
     `carbon`): triangles only.
   - **Files:** `car-body.ts` (`RG`, the deck), `car-mats.ts` (glass tint).

9. **The Tempesta's bonnet vent from the hood camera.** Tempesta, both looks, hood camera, day and night.
   - **What's wrong:** the vent fills the lower ~55 % of the hood view.
     - Retro: a flat dark grey slab with no slats drawn (box luminance p10 49).
     - Ultra by day: wavy blue-black stripes that read as ripples on water.
     - Night: a black hole.
   - **Frames:** `detail-tempesta-hood.jpg`, `cmp-hood-*`.
   - **Fix:**
     - Retro: light the slats' top faces (a lighter carbon tone, or a vertex-colour edge) so they band as slats.
     - Ultra: a rougher satin on the slats, so they stop mirroring the sky in waves.
     - Or end the vent shorter, so yellow frames it on the hood camera.
   - **Files:** `car-body.ts` (`bonnetVent`), `car-mats.ts`, `style.ts` (only if a per-material Retro tone is needed).

10. **The wheels: the Tempesta's read as a hole, the Vela E's as a plain dark disc.** Tempesta and Vela E, both looks,
    garage stage (and any side view).
    - **What's wrong:**
      - Tempesta: the ten spokes are black on a black barrel; only the red caliper, the red nut and the lip show.
      - Vela E: the aero cover is a dull grey dish with five slots, and its blue caliper (`0x2d6fd8`) is hidden
        behind it.
    - **Measured:** front-wheel box x 440-505, y 225-290 on the 1440 x 900 stage (`stage-front-wheel-*`).

      | Car | Mean luminance | p90 |
      | --- | --- | --- |
      | Tempesta | 30 | 81 |
      | Rossini GT | 48 | 122 |
      | Vela E | 51 | 118 |
      | Folata | 87 | 176 |

    - **Frames:** `detail-garage-wheels.jpg`.
    - **Fix:**
      - Tempesta (`cl10`): keep it dark, which is the reason the Folata went white, but give it machined spoke faces
        or edges and a satin barrel, so ten spokes read.
      - Vela E (`aero`): a two-tone disc with machined or body-colour slot edges and a thin blue ring echoing the
        caliper.
      - Leave the Folata's gloss white wheels and their lower spoke (owner) and the GT's as they are.
    - **Files:** `car-wheel.ts`, `car-mats.ts` (`machined` keeps its glint cap).

11. **The Tempesta on the stage: a tan roof scoop, a smudged flank, a speckled grille.** Tempesta, both looks, garage
    stage.
    - **What's wrong:**
      - The roof's carbon periscope reads as a tan-brown hump above the roofline, next to a blue-grey carbon roof.
      - The flank's deep scallop (depth 0.11) shades to a near-black smear ahead of the side intake. It reads as dirt
        on yellow; the GT's 0.06 scallop on red does not.
      - The grille's two yellow fins are speckled by the mesh behind them.
    - **Measured:** scoop (65, 58, 51) against the roof (34, 43, 51) (`stage-tempesta-scoop-vs-roof`).
    - **Frames:** `detail-garage-tempesta-roof-flank.jpg`, `detail-garage-tempesta-grille.jpg`.
    - **Fix:**
      - Put the scoop on the roof's own carbon material (or its tone).
      - Ease the scallop's AO or depth on the Tempesta, or light its inner face.
      - Push the grille mesh back, or draw the fins over it (polygon offset).
    - **Files:** `car-body.ts` (scoop around l. 1887, scallop, `noseStyle 'corsa'`), `car-mats.ts`.

12. **The Vela E's headliner from the seat is an olive-brown band.** Vela E, Retro (and dull on Ultra), seat camera,
    day.
    - **What's wrong:** the cream headliner round the glass roof (theme `head 0xa39e93`) fills the top of the screen
      behind the HUD as a muddy olive-brown slab on Retro. It doesn't read as cream trim or as a glass roof.
    - **Measured:** box x 500-760, y 20-230 (`seat-roof-*`).

      | Car | Retro | Ultra |
      | --- | --- | --- |
      | Vela E | (51, 45, 32) | (74, 72, 67) |
      | Rossini GT headliner | (12, 10, 8) | (26, 26, 26) |

    - **Frames:** `detail-vela-roof.jpg`.
    - **Fix:** either a Retro `retroSkyShade`/albedo floor on the headliner so cream stays cream in shade, or a darker
      warm-grey headliner with the glass roof showing a smoked sky.
    - **Files:** `cockpit.ts` (vela theme `head`), `style.ts`.

13. **Ultra at night, the bonnet from the hood camera is black on every car.** All four (and the paid cars), Ultra,
    hood camera, night.
    - **What's wrong:** the lower ~35 % of the screen is near-black, with a few streetlight specks.
    - **Measured** (hood box, mean RGB, p90 luminance):

      | Car | Mean RGB | p90 |
      | --- | --- | --- |
      | Rossini GT | (11, 2, 1) | 4 |
      | Folata | (9, 9, 18) | |
      | Tempesta | (10, 7, 2) | |
      | Vela E | (33, 32, 38) | |
      | Rovente (paid) | (15, 2, 2) | |
      | OC Hypercar (paid) | (26, 27, 36) | |

    - **Frames:** `cmp-hood-ultra-night.jpg`.
    - **Fix:** a faint night lift of the paint's clear coat within about 5.5 m of the eye, so the bonnet's shape and
      colour read under the streetlights. cars-night left `paintFinish.cowl` untouched there. Lowest priority: it is
      night, and it is shared with the paid cars.
    - **Files:** `car-mats.ts` / `car.ts` (`paintFinish`).

## Notes for the fix stage

- **Owner choices to keep:** the Folata's gloss white `five` wheels and their lower spoke; no rear wing on the
  Tempesta; the three Rossinis' shared body (a new silhouette is the owner's call); the Vela E's `sail` headlamps.
- **Watch items 1, 5 and 7:** they change what the cars look like from outside (a few cm of fender, a new tail, a
  different-reading white). Show the owner a before and after.
- **Retro draw calls:** items 2 and 7 (Retro part) are shader-only. Items 1, 3, 4, 8, 9, 10 and 11 can stay inside
  existing kit materials (triangles only). State the triangles per car against the table above.
