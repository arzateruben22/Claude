# Sunday's cars, pass B: the Rovente, then the other four toward the OC Hypercar's finish (2026-12-06 PT)

Brief: `owner-refs/briefs/sunday-cars-2026-12-06.md` ("Pass B", "Both passes"). The owner's pictures:
`owner-refs/images/rovente-2026-12-03/` (the seat: the hand pushed into the wheel and dash, the display cut by the body;
the chase camera from behind), `owner-refs/images/garage-wide-2026-12-03/` (the bar: the OC Hypercar on the wide
garage), `owner-refs/briefs/hypercar-hood-seat-2026-12-03.md` with `owner-refs/images/hypercar-hood-2026-12-03/02-seat-freeway-sightline.webp`
(the hood principle), the Rovente's sheet `owner-refs/images/rovente-2026-12-01/`. Branch `claude/sunday-cars`, cut from
`claude/pursuit-one` at `6264ea81`. Pass A (the OC Hypercar) runs at the same time: this pass never changes the OC
Hypercar.

**Status: in progress.** (This file is the pass's notes; it is kept current with every commit.)

## Tools (this folder)

- `rov-frames.mjs`: a car from the seat (the drawn wheel held at given angles, the hands following) and from the chase
  camera, from a game build, at any window size (portrait and landscape phones at DPR 2, desktops at DPR 1), Retro Low,
  Low or Ultra, by day or night. `node rov-frames.mjs <html> <outDir> [--cars=] [--looks=] [--times=] [--views=seat,chase]
  [--sizes=1280x720,390x844] [--angles=0,0.8,-0.8] [--tag=]`.
- `hands-probe.mjs`: the hands against the whole cockpit (not only the rim): how many skin vertices lie inside the dash,
  the column, the cluster's hood, the wheel's castings, pads, hub and paddles, by part and depth, at each wheel angle.
- `pair.py`, `sheet.py` (copies of cars pass 2's, writing here). Cars pass 1's `frames.mjs` and `cost.sh` and cars pass
  2's `garage-shoot.mjs` are run as they are.

## Checks on the starting build (`6264ea81`, frozen copy)

(running)

## Changes

(none yet)
