# Rossini Scarlatta M3, third pass: its own cabin, the bronze by day, hands, paddles, its own flank (2026-12-01, ~1:45 AM PT)

Branch `claude/scarlatta-sheet` (on `claude/pursuit-one` c308dab). Not pushed. Still a showroom shape: not in the
garage or the store.

`p3-compare.jpg` is the whole pass on one sheet: the owner's interior picture, wheel picture and sheet beside pass 2
and pass 3, the OC Hypercar's side beside the Scarlatta's, the bronze by day and night beside the studio close-up,
the hands at three lock angles, the paddles.

## 1. The cabin (`src/preview/scarlatta-cabin.ts`, new; nine lines in `cockpit.ts`, all behind `scar`)

The Scarlatta still sits in the hypercar's cockpit shell, but every surface now has this car's material.

| The brief | State |
| --- | --- |
| Oxblood leather dash top, door tops, armrests | Done |
| Burgundy door cards and dash ends, bronze contrast stitching | Done |
| Cream perforated seat centres, burgundy bolsters | Done, but barely in the seat view (the seats are behind the camera) |
| Carbon console, lower dash and door inserts | Done (the hypercar's dark twill, kept) |
| Brushed bronze trim lines, vent surrounds, knobs, toggles, buckles | Done (every `alu` part of the shell) |
| Dark headliner | Done |
| Dark A-pillars | Partly: a khaki band still runs up the pillar's inner edge by day (the body's pillar trim, not the headliner; the hypercar has it too) |
| Warm amber ambient lines, dash and doors | Done, with its own material (the hypercar's was shared by cache key) |
| Console screen | Now bronze line art on warm black, "ROSSINI", no Thrust tank and no wing on the drawn car |

Not done: the picture's quilting, its bronze pedals, its landscape centre screen (ours is the shell's portrait one),
its red start switch surround. The layout is the hypercar's; only the trim is this car's.

Low: the same meshes and draw calls as the hypercar's cabin; `p3-seat-day-phoneq.jpg` is the phone-quality build.

## 2. The bronze by day

**Why it was flat tan.** Polished metal shows what it mirrors. In the seat it mirrored the scene's one environment:
by day a bright sky over bright ground, the same pale light in every direction, so every facet came out the same tan;
at night a black dome, so dull brown. The studio close-up looked right only because its room has bright panels
against dark walls. Roughness, tone mapping and the cabin fill were not the cause.

**The fix, in the material.** The bronze (the wheel's castings and bezel, the emblem, the paddles, the cabin's
brushed trim) carries its own small environment: a picture of this cabin in the car's frame, bright windscreen band
ahead, side windows, dark pillars and headliner, the lap in shadow. A shader patch turns the reflection lookup into
the car's frame, so the windscreen stays ahead whichever way the car points. A second picture for night has dark
glass, the amber lines, the displays' glow and a few lamps. `scarlattaCabinLight(day)` swaps and scales them.

Verdict: by day it now reads as polished copper-gold, bright facets against dark ones (`p3-seat-day-phone.jpg`
beside `p3-pass2-seat-day-phone.jpg`). At night it is a darker copper with amber highlights; honest but less
striking than the studio shot, and flatter than by day. The leather also takes a faint glow at night so the red rim
does not vanish round the lit bronze.

## 3. Hands on the rim

`hands.ts` was not rewritten. What changed there (18 lines added, one changed): one optional `grip` in
`HandsOptions` (a turn, a shift and a scale in the wheel's plane), a block in the pose loop that uses it, the wrist
scaled with the hand, and one line after the skeleton. Without `grip` every one is skipped or multiplies by 1.
`scarlattaGrip()` in `scarlatta-wheel.ts` gives the values from the rim's own centreline: the straight grips just
above the spokes (about half past nine and half past two), 5% larger.

Verdict: the hands hold the grips and ride the wheel at 0, 45 and 90 degrees, phone and 1280x720
(`p3-lock-*.jpg`). They are the shared hands moved as one piece, not re-shaped to this rim: the section there is
1.5 mm slimmer across and 3 mm deeper than the one they were modelled round, so the fit is close, not exact. I saw
no leather through the fingers in these frames.

`test-car.ts`: `&steer=deg` turns the wheel; the arms are now placed in the car's frame as `PlayerCar` places them
(they were parented to the tilted wheel mount, which was wrong for every car).

## 4. Paddles

Each is a blade cut on the slant across its top, point up and in, thinning toward the point and leaning toward the
fingers: a polished bevel all round a satin face, the minus and plus cut through the face and filled cream
(`p3-paddle-l.jpg`, `p3-paddle-r.jpg`). Measured off the picture.

Verdict: done as a shape, and the marks read from the seat (`p3-lock-0-phone.jpg`). The rim's thick shoulders still
hide each blade's point from there; the picture's camera sits lower and sees them whole. The blade is flat down its
length (it leans, it does not curl).

## 5. The flank (`car-shape.ts` `flank`, `flankBlade`, `skinS`; `car-body.ts` `flank()` and one block)

Its own section in place of the hypercar's scoop and triangle:
- a dark channel opens behind the front wheel and runs the door's length under a red spear, deepening to 0.2 m
  behind the door, where it is the intake;
- its floor is gloss carbon, a honeycomb over the intake, nine gold-lit gills leaning back along it, a gold
  pinstripe under the lip;
- the haunch stands 4.5 cm higher over the rear wheel and the door's shoulder dips 2 cm ahead of it.

Verdict: from the side it no longer reads as the hypercar (`p3-vs-side-*.jpg`), and it is much nearer the sheet's
side. **The cabin is not set forward.** The roof's peak cannot move without moving the driver, the dash and the
glass with it; that is a cockpit job, not a flank one. Also still the hypercar's: the roofline and roof scoop, the
body-coloured rocker panel under the channel, the door's shut line (it now crosses the channel).

## Proof

- `npx tsc --noEmit` on `tsconfig.json` and `tsconfig.game.json`: clean.
- `npm run build`: passes; one `data-build="owner-test"` in `dist/artifact.html`.
- Other cars unchanged: the five other cars' bodies and cockpits at both qualities, 20 fingerprints, all identical
  before and after (`unchanged-cars-*.json`); the shared display pictures identical (`unchanged-pictures-*.json`).
- The Scarlatta builds at both qualities (`scarlatta-builds.json`): body 174,558 / 74,779 triangles, cockpit
  186,245 / 91,947.
- `caliperMaterials`, `restyleCar` and `CarConfig.caliper` are untouched and compile; not exercised by a test here.
- The regression suite was not run (nothing it covers was changed: the car is not in the game).

## What would block driving it

1. It is not in `CAR_IDS`, `cars.ts`, the garage or the Chad pack's lock, and has no tune or paint list.
2. `PlayerCar.buildHands` must pass `grip: scarlattaGrip()` for this car, or the hands hold thin air at ten and two.
3. `PlayerCar.setCabinLight` must call `scarlattaCabinLight(day)`, or the bronze stays at its daytime picture all
   night. It also names `screenH`; this car's cluster is `screenS`.
4. The game treats it as a hypercar inside (`interior: 'hyper'`): `liveCluster`, the cabin light and the arm room
   all key off that, and the console would still be fed the Thrust tank's numbers (drawn only for the hypercar now).
5. Its body is the hypercar's with `thrusters` off: anything that assumes nozzles or the wing for this shell needs
   a look (Thrust, Ground Lock, the hop).
6. Butterfly doors and Red Shift are not built.
7. Physics: nothing here touched it; it has no spec row.
