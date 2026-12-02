# Cars graphics pass 1 (2026-12-01 night PT)

The owner: "keep rednerign every car as well too", and "okay keep rednderign freeway graphics and cars, etc."
(`owner-refs/briefs/graphics-passes-2026-12-01.md`, item 3). Branch `claude/gfx-cars`, cut from `claude/pursuit-one`
at `1dbb18d`. The six cars: Rossini GT (`rossini-gt`), Folata (`rossini-brio`), Tempesta (`rossini-corsa`), Vela E
(`vela-e`), OC Hypercar (`oc-hyper`), Rovente (`rossini-scarlatta`). The Rovente's new front and rear
(`control/rovente-front-rear/`) and the OC Hypercar's look (`PROJECT_OC_HYPERCAR.md`) are kept. Roads, signs, lamps,
sky, terrain and traffic models (another pass), the garage UI, the people and the sports bar are not touched.

**Status: in progress.** This file is kept current as the pass goes (the container can restart).

## How the frames are made

`frames.mjs` (this folder): the game build on a phone (390 x 844, DPR 2, headless Chromium with SwiftShader), Low
graphics in either look (`retro`: Retro Low, a new player's default; `standard`: the standard Low look), owner mode and
the pack's TEST switch so every car drives, Light traffic, clear weather. Each car is placed at the same spot on the
I-405 North (45 % along it, open sky), 40 m/s in lane 2, the traffic reseeded (405) and the world run 5 s ahead, then
held (no pause screen) and shot from the chase camera or the seat; the garage frames are the car's card in the
Vehicles carousel on its stage.

    node control/gfx/cars-pass1/frames.mjs <dist/top-speed-ultra.html> <outDir> [--looks=retro,standard]
         [--times=day,night] [--cars=id,id] [--views=chase,seat,garage] [--tag=x] [--at=0.45]

## The audit (ranked)

(being written)

## Changes

(none yet)

## Tried and dropped

## Left
