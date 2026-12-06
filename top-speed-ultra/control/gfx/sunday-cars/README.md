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
- `hands-probe.mjs`: the hands against the whole cockpit (not only the rim): how many skin, nail, sleeve and watch
  vertices lie inside the door, the dash, the display's hood, the column, the paddles, the wheel's castings and hub, by
  part and depth, at each wheel angle (solids against their own normals; the cabin's open shells by the side the seat
  camera's eye is on). The suite's new check is the same measurement.
- `window-probe.mjs`: what the seat camera's eye sees of the plane the driver's display stands in (a ray to every point
  of a grid on it): the window the rim, the hands and the cabin leave, as a map.
- `geo.sh`: every car's geometry hash (`src/preview/test-car-geo.ts`), outside and `&part=cockpit`, phone and high, from a
  source tree.
- `pair.py`, `sheet.py` (copies of cars pass 2's, writing here). Cars pass 1's `frames.mjs` and `cost.sh` and cars pass
  2's `garage-shoot.mjs` are run as they are.

## Checks on the starting build (`6264ea81`, frozen copy)

- `npx tsc --noEmit` and `npx tsc --noEmit -p tsconfig.game.json`: clean.
- `GAME_HTML=<copy> node tests/regression.mjs --only=boot,render,scarlatta,store-founders,progression`: **76/77**. Failed:
  `the Founder Edition's lights wake on the start line: dark, a 1.2 s sweep, then steady; only its own lights take part;
  at once with reduced motion: the sweep's progress frame by frame: 0.46, 0.48, 0.49, 0.5, ...` (the first frame it
  read was already 0.46 into the sweep: the machine was shared with pass A's renders; not a car check).
- `--only=phone '--check=garage|Founder Edition card|steering wheel|forearms'`: **6/6**.

## Changes

### 1. The Rovente from the seat: the hands clear of the door and the castings, the display wholly in view

The owner (2026-12-03, `owner-refs/images/rovente-2026-12-03/01-seat-hand-dash.webp`): "the hand still seems to be
warped into the car right there. and fix the digital dashboard as well too to fully show it accurately and not get
warped into the car".

- **Found** (`hands-probe.mjs` on the starting build, the Rovente at rest and turned 0.5, 0.8 and 1.05 rad both ways):
  - at rest the back of the left hand stood up to **15 mm** inside the door card (750 skin vertices in its armrest band,
    252 in its upper panel) and the watch 10.9 mm inside it and in the window switches: this car's rim is 0.39 m across
    at the grips (the loop's widest), where the hypercar's hands hold its rim at ten and two, so in the same tub (the
    door card's face 0.47 to 0.49 m off the centre line) the left hand met the door. Turned either way the left hand
    moves off the widest point and clears it;
  - at every angle both hands' fingertips stood **8.7 mm** inside the bronze castings (73 skin, 45 nail vertices), where
    each casting's outer corner (the pad's frame, the web, the tip) meets the rim under the hand: the fingers wrap round
    the rim's inner side behind the wheel's face, through the castings' backs;
  - the display (`window-probe.mjs`): the rim's flat carbon bar, 13.7 cm over the hub, crossed its top third (the speed)
    from the seat camera, the column's shroud hid its lower edge, and its left end ran about 3 cm into the door (the side
    glass, the corner shroud and the door's upper panel stood in front of it). The rim leaves a window about 22 by 6 cm
    on the display's plane under the bar.
- **Files.**
  - `src/preview/car-shape.ts` (`SCARLATTA`): `seatX` 0.245 (the hypercar's 0.27, which it inherited): its driver sits
    2.5 cm further in; the eye, the wheel, the hands, the display and both seats move with it, the door stays.
  - `src/preview/scarlatta-wheel.ts` `clearGrip()`: where each casting's outer corner meets the rim under a hand
    (|x| over 0.12 m, y from -0.05 to +0.035 m in the wheel's frame) the castings' backs are drawn up to 4.8 mm behind the
    wheel's face, so the fingertips pass behind them; their faces, what the seat sees, are as they were.
  - `src/preview/cockpit.ts` (the `scar` branch of the screen binnacle): the display, its bezel and its hood scaled into
    the rim's window (0.425 of the hypercar's: a 21 cm screen) and set 2.7 cm lower in its plane; its hood wraps both
    ends (no sweep across the dash, no right cheek); its plinth to match. The hypercar's lines are unchanged (its values
    pass through the same expressions untouched: its cockpit's hash is the same).
  - `tests/regression.mjs`: a new `scarlatta` check, the rim check widened to the rest of the cabin (the door, the dash,
    the column, the paddles, the castings and hub): no skin, nail, sleeve or watch vertex more than 1 mm inside any of
    them at 0, +-0.5 and +-1.05 rad. On the starting build it fails (`at 0 rad 2017 vertices of the hands are inside the
    cabin, the deepest 15 mm: {"skin in bronze":73,"skin in tan":750,"skin in white":252, ...}`); on this change it
    passes (0 inside at every angle; 3,980 vertices within 2 cm of the cabin at rest).
- **Measured.** `hands-probe.mjs`: inside at 0, +-0.5, +-0.8, +-1.05 rad: start 2,017 / 154 / 170 / 118 / 118 / 118 /
  118 (deepest 15 mm), after 0 at every angle. `window-probe.mjs` after: the display and its bezel (21.8 x 5.8 cm) wholly
  in the window, the bar over its top edge, the shroud under its foot, the rim's sides clear of its ends.
- **Pairs** (the seat by day; each image: at rest, turned left 0.8 rad, turned right 0.8 rad, the wheel held through
  the steering input): `rovente-seat-retro-phone`, `rovente-seat-ultra-phone` (390 x 844 at DPR 2),
  `rovente-seat-retro-desktop`, `rovente-seat-ultra-desktop` (1280 x 720), `rovente-seat-lhand-ultra-desktop` (the left
  hand at rest, 2x).
- **Cost.** The cockpit from the seat (`VIEW=seat cost.sh`): phone 64 calls / 120,049 triangles to 64 / 119,763; high
  64 / 252,307 to 64 / 252,031 (budget 90 / 350,000). The car at the chase camera unchanged (phone 33 / 117,267, high
  33 / 284,235). The game's frame from the seat: Retro Low 1280 x 720 342 / 608,018 to 342 / 607,718; Ultra 390 x 844
  749 / 3,877,853 to 748 / 3,877,253.
- **Geometry** (`geo.sh`): only the Rovente's outside (its seats' silhouettes move with the driver; same meshes and
  triangles: phone `d36dffff` to `94d1f2d5`, high `01f5a2f1` to `127c832b`) and cockpit (phone 48 / 52,293 `f96284ea`
  to 48 / 52,000 `2350d7cb`, high 48 / 83,394 `97c397ff` to 48 / 83,106 `d3dc3656`) change; every other car's outside
  and cockpit, the OC Hypercar's included, are as at the start.
- **Looks worse / left.** The display is less than half as wide as it was (21 cm, was 50): wholly readable, but small;
  where its left half was the dash's dark fascia shows. The HUD still keeps its own speed from this seat
  (`PlayerCar.clusterInView` names the bar crossing the display; not changed). Turned, the rim crosses the display as
  any rim does.
- **Considered, not built** (reasoned from the measurements, not tried): moving the hands up the rim to keep the
  castings whole (the fingers would need about 2.5 cm to clear the castings' corner, past the end of the section the
  hands are fitted to, at the shoulder); the display above the bar (from the eye it would have to stand over the dash
  top, into the view of the bonnet).
