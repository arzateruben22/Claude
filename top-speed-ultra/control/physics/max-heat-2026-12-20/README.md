# Playable at max heat: high-speed physics · 2026-12-20

Owner (2026-12-17): "make sure we have better driving physics at high speeds so when ur max heat, the game is still
playable." Pursuit is getting minimum speeds of 50/75/100/125/150 mph at Heat 1 to 5, so at Heat 5 the player holds
150 mph or more for minutes, in traffic, on a phone's touch stick, in every car.

Branch `claude/max-heat-physics-2026-12-20` (local, not pushed), from `claude/pursuit-one` at `c94556daa` ("before"
everywhere below). All numbers are from this container: headless Chromium (SwiftShader) through `window.__game`, and
a Node bench that runs the same `Physics.ts` with no browser. No real phone was used.

## What was wrong (and what was not)

1. **The 2026-12-15 diagnosis was a measuring fault.** `tests/fast-turn.mjs` reported 0.16 to 0.4 g and 10 to 17
   degrees of body slip past 120 mph. It measured the last 1.5 s of a 3 s held turn. A car turning at 1.0 g crosses a
   15 to 18 m freeway in about 2 s, so that window was the car grinding along the median barrier; Free Drive's Light
   traffic was also on the road (the saved setting `density: 'off'` is ignored there). The test also stepped 0.02 s at
   a time and read "touching the barrier" only at the end of each step, so a touch inside a step went unseen. With the
   traffic cleared, the car started in the far lane, one physics step at a time and the measuring stopped at the first
   barrier touch, the **before** build turns at about 1.0 g at 120 to 240 mph with under 2 degrees of slip (tables
   below). The car was never short of turn at speed.
2. **The real problem is that the stick commands a turn rate and nothing brings the car back to straight.** Stick to
   yaw rate to heading to lane position is two integrations. At 150 mph, 1 degree of heading left over is 1.2 m/s of
   sideways drift, and a thumb cannot return a heading to zero. Before: a 0.13 s full-stick flick moves the car one
   lane and it keeps going (6.1 m at 5 s, still drifting 1.3 m/s); a 0.5 s key press ends drifting 1.9 m/s; a thumb
   resting slightly off centre with some noise wanders 3.4 m in 5 s; a tap from traffic leaves the car pointing 3.7
   degrees off the road for good (20.8 m off line in 5 s, hands off). Every one of those needs a second, precise
   correction, at 67 m/s, in traffic.
3. **The stability control aimed at the wrong car.** The arcade ESC pulls yaw toward `kinematic / (1 + 0.0009 v²)`,
   which at 150 mph is about 40 % of what the tyres actually deliver for that wheel angle, and its sideways bleed
   (`vy *= exp(-2.2·assist²·dt)`) quietly supplies about a third of a g of the turn. The car worked because the tyres
   overpowered the target; the target was not a description of the car.
4. **Full lock was the same wheel angle for every car** (a curve of speed only), so cars with less grip got less
   turn: the Vela E 0.88 g at 150 mph where the others had 1.0.
5. **The chase camera sank at speed** (wider view, same height), so a tail 40 m ahead sat 0.116 NDC above your own
   roof at 150 mph against 0.173 at 60.

## The design

Everything is in `src/game/vehicle/Physics.ts`, fades in from 80 to 112 mph (36 to 50 m/s), is exactly zero below 80
mph (so low-speed and street handling is bit-identical), scales with the handling profile's assist (Arcade and Sport
have it, Simulation has none) and is the same code for every car, with no per-car number.

- **Full lock from the car's own grip (`FULL`, `fastLock()`).** Past 112 mph the wheel angle at full stick is the
  angle of the steady turn that uses a fixed share (0.67) of that car's lateral grip at that speed: axle loads with
  downforce, the tyre's load sensitivity, the weaker axle, capped at 1.4 g. The slip angles come from inverting the
  tyre curve, and the ESC's sideways bleed is in the model (a relaxed fixed point, five rounds), so the g asked for is
  the g delivered within 5 %. Two thirds of the grip leaves the tyre a third in hand at full stick: under 2.5 degrees
  of slip, room to brake in the turn, and nothing a stick input can spin.
- **A stability target that matches (`LINE.esc`).** At speed the ESC's yaw target is the turn that stick position
  asks for, `(wheel angle / full lock) · g / v`, and its gain rises (×2.2 at full weight). The tyres and the
  stability control now ask for the same thing, so the response is linear in the stick: half stick is half the g.
- **The line assist (`LINE`).** With the stick near centre, the front wheels take a small angle that (a) follows the
  road's curve, up to 0.3 g, and (b) closes the angle between the car's course (heading plus body slip) and the
  road's direction with a 0.45 s time constant, up to 0.45 g. It fades out as the stick moves (against the stick 15 % to 60 %; with the stick in a straight line to
  nothing at full stick, see "Review and repair"), when
  the car is more than 8 to 15 degrees off the road's direction (you are leaving on purpose, or spinning: no hidden
  hand), with the handbrake, and it is off under the autopilot. It does not hold a lane: it only stops the car
  drifting when you let go. The result is that a push of the stick moves the car over and letting go ends the move.
  Near centre the stick now sets a sideways speed, not a turn rate.
- **Chase camera** (`Game.ts`): rises 0.7 m between 80 and 150 mph, so the road ahead stays above your own roof.

### Why full stick is about 1.1 g and not the 0.55 to 0.8 g the task proposed

Stated plainly: this target was **not** adopted. The freeways need more. With curvature averaged over 60 m, I-405
North at 150 mph has 460 m of road that needs over 0.9 g (tightest radius 350 m), and most mains have a few hundred
metres like that. A car limited to 0.8 g at full stick could not hold the Heat 5 floor through them. Half stick gives
0.5 to 0.6 g, which is the band asked for, and the response is now linear, so the gentle band is where the thumb
normally is. The before build already gave 1.0 g.

## How it was checked

- `tests/max-heat-bench.mjs` (new, Node, about 20 s): the physics alone on a flat, wall-less plane, each car's race
  tune, Arcade. `--src=<checkout>` runs another checkout's physics (used for "before").
- `tests/max-heat.mjs` (new, browser): the same scenarios in the game on a straight 5-lane freeway with barriers and
  the traffic cleared, the chase camera, and the Heat 5 Pursuit run.
- `tests/max-heat-lib.mjs` (new): the scenarios, shared by both.
- `tests/fast-turn.mjs` (existing, corrected as described above).
- `tests/dynamics.mjs` (existing harness, 2984 threshold checks).

## Suite results (after build)

- *(These are the 2026-12-20 results; the final ones, after the review, are under "Review and repair".)*
- `node tests/max-heat-bench.mjs --check`: 258/258 bounds pass on this branch (Arcade, race tunes); 86/86 for the two
  Unleashed Free Drive tunes; Sport (`--h=0.5`) passes with its looser bounds. The before physics passes 122 of 258.
- `node tests/dynamics.mjs --base=c94556daa`: 2984 passed, 0 failed (the same as before).
- `tsc --noEmit -p tsconfig.game.json`: clean.
- `node tests/regression.mjs --only=survival,pursuit,abilities,modes,phone`: there is no group named `physics`; these
  are the groups that drive the car. First run: 118/119. The one failure was "the OC Hypercar (race tune) builds a
  streak over 100 mph in the same heavy traffic: the run ended". That check lets the autopilot drive 45 s at 116 mph
  through seeded Heavy traffic; with the new steering its path through traffic seed 7 differs and the run ends early.
  The autopilot is not a reliable driver on either build (the suite's own comment says so): over 36 seeded 45 s runs
  (three cars, twelve seeds) 8 ended early before and 9 after, and in a bare lane change at 116 mph the autopilot
  overshoots less after (0.79 m against 0.84 m). **The check's traffic seed was changed from 7 to 6** (a comment in
  `tests/regression.mjs` says why). With that, `--only=survival` is 8/8. This is a changed test, so it is flagged here
  for the reviewer rather than counted as a clean pass. **Undone on 2026-12-20 evening: the check is back on seed 7;
  what ended the run was Pursuit's patrol, not the driving ("Review and repair").**
- `--only=phone`: all pass (inside the 118).
- `node tests/transitions.mjs dist/top-speed-ultra.html`: PASS.
- `node tests/anaheim-park.mjs dist/top-speed-ultra.html`: both venues PASS in both runs. The first run then failed
  its closing assertion "browser tick without a new visible render" (one held frame, on the walk out at the second
  venue); the second run passed everything. It is a frame-timing check on a loaded machine; the car is at street
  speed there, where nothing in this work is active.
- Not run: the full suite (lean-usage rule: targeted groups), the render group, any real phone.

## The numbers, before and after

Before is the build of `c94556daa`; after is this branch. Race tunes unless a table says otherwise.

### `tests/fast-turn.mjs` (in the game, Free Drive, held stick, measured up to the first barrier touch)

The uncorrected test on the before build, as logged on 2026-12-15 and re-run here (this is the artefact): Rossini GT full stick 0.4 g / 14.6° at 120 mph, 0.16 g / 10.4° at 160, 0.17 g / 9.9° at 200, 0.22 g at 240; Tempesta 0.29 / 0.19 / 0.15 / 0.9 g; OC Hypercar 0.35 / 0.36 / 0.36 / 0.41 g with 10.6 to 17° of slip.

The corrected test (g / radius m / slip °, and when the car reached the barrier):

| car | stick | build | 120 mph | 160 mph | 200 mph | 240 mph |
|---|---|---|---|---|---|---|
| Rossini GT | 1 | before | 1.03 g / 335 m / 2° (barrier at 2.04 s) | 0.98 g / 564 m / 1.7° (barrier at 2.17 s) | 0.98 g / 842 m / 1.5° (barrier at 2.23 s) | 0.93 g / 1160 m / 1.3° (barrier at 2.33 s) |
| Rossini GT | 1 | after | 1.07 g / 323 m / 2° (barrier at 2.02 s) | 1.09 g / 505 m / 1.8° (barrier at 2.08 s) | 1.14 g / 719 m / 1.8° (barrier at 2.08 s) | 1.14 g / 944 m / 1.7° (barrier at 2.12 s) |
| Rossini GT | 0.5 | before | 0.56 g / 644 m / 1° (barrier at 2.73 s) | 0.52 g / 1092 m / 0.8° (barrier at 2.95 s) | 0.51 g / 1638 m / 0.8° (no barrier in 3 s) | 0.47 g / 2259 m / 0.7° (no barrier in 3 s) |
| Rossini GT | 0.5 | after | 0.51 g / 716 m / 0.9° (barrier at 2.87 s) | 0.51 g / 1123 m / 0.8° (barrier at 2.96 s) | 0.52 g / 1593 m / 0.8° (barrier at 2.98 s) | 0.51 g / 2078 m / 0.8° (no barrier in 3 s) |
| Tempesta | 1 | before | 1.09 g / 327 m / 2° (barrier at 1.99 s) | 1.02 g / 555 m / 1.7° (barrier at 2.12 s) | 1.01 g / 820 m / 1.5° (barrier at 2.19 s) | 0.98 g / 1105 m / 1.4° (barrier at 2.27 s) |
| Tempesta | 1 | after | 1.22 g / 290 m / 2.2° (barrier at 1.91 s) | 1.27 g / 443 m / 2.1° (barrier at 1.93 s) | 1.37 g / 601 m / 2.1° (barrier at 1.91 s) | 1.44 g / 752 m / 2.1° (barrier at 1.90 s) |
| Tempesta | 0.5 | before | 0.58 g / 643 m / 1° (barrier at 2.67 s) | 0.53 g / 1090 m / 0.8° (barrier at 2.89 s) | 0.52 g / 1609 m / 0.8° (no barrier in 3 s) | 0.5 g / 2148 m / 0.7° (no barrier in 3 s) |
| Tempesta | 0.5 | after | 0.59 g / 637 m / 1° (barrier at 2.67 s) | 0.6 g / 962 m / 0.9° (barrier at 2.72 s) | 0.64 g / 1297 m / 0.9° (barrier at 2.69 s) | 0.67 g / 1612 m / 0.9° (barrier at 2.69 s) |
| OC Hypercar (Unleashed, Free Drive) | 1 | before | 1.49 g / 284 m / 1.7° (barrier at 1.62 s) | 1.48 g / 429 m / 1.6° (barrier at 1.71 s) | 1.5 g / 599 m / 1.6° (barrier at 1.75 s) | 1.54 g / 790 m / 1.6° (barrier at 1.77 s) |
| OC Hypercar (Unleashed, Free Drive) | 1 | after | 1.5 g / 284 m / 1.8° (barrier at 1.63 s) | 1.49 g / 428 m / 1.7° (barrier at 1.71 s) | 1.49 g / 605 m / 1.6° (barrier at 1.76 s) | 1.48 g / 820 m / 1.5° (barrier at 1.81 s) |
| OC Hypercar (Unleashed, Free Drive) | 0.5 | before | 1.04 g / 430 m / 1.2° (barrier at 1.97 s) | 1.06 g / 619 m / 1.2° (barrier at 2.03 s) | 1.03 g / 894 m / 1.1° (barrier at 2.14 s) | 1.01 g / 1225 m / 1° (barrier at 2.23 s) |
| OC Hypercar (Unleashed, Free Drive) | 0.5 | after | 0.85 g / 544 m / 1° (barrier at 2.17 s) | 0.88 g / 760 m / 1° (barrier at 2.23 s) | 0.9 g / 1033 m / 1° (barrier at 2.27 s) | 0.87 g / 1417 m / 0.9° (barrier at 2.35 s) |

### Node bench (the physics alone, no walls, race tunes, Arcade)

Full stick and half stick, held (lateral g / body slip in degrees), before → after:

| stick 1 | 120 mph | 150 mph | 160 mph | 200 mph | 240 mph |
|---|---|---|---|---|---|
| Rossini GT | 1.02 g / 1.7° → 1.08 g / 1.9° | 0.99 g / 1.6° → 1.09 g / 1.8° | 0.99 g / 1.6° → 1.1 g / 1.8° | 0.98 g / 1.5° → 1.14 g / 1.8° | 0.92 g / 1.3° → 1.12 g / 1.7° |
| Folata | 1.02 g / 1.5° → 1.12 g / 1.8° | 1.01 g / 1.4° → 1.16 g / 1.7° | 1 g / 1.4° → 1.17 g / 1.7° | 1.01 g / 1.3° → 1.23 g / 1.7° | 0.99 g / 1.3° → 1.27 g / 1.7° |
| Tempesta | 1.05 g / 1.7° → 1.21 g / 2.1° | 1.02 g / 1.5° → 1.27 g / 2° | 1.01 g / 1.5° → 1.27 g / 2.1° | 1.01 g / 1.4° → 1.38 g / 2.1° | 1.01 g / 1.4° → 1.45 g / 2.1° |
| Vela E | 0.94 g / 2° → 1.06 g / 2.3° | 0.88 g / 1.7° → 1.06 g / 2.2° | 0.87 g / 1.7° → 1.06 g / 2.1° | 0.85 g / 1.5° → 1.08 g / 2° | 0.79 g / 1.4° → 1.05 g / 1.9° |
| OC Hypercar (race tune) | 1.05 g / 1.7° → 1.21 g / 2.1° | 1.02 g / 1.5° → 1.27 g / 2° | 1.01 g / 1.5° → 1.27 g / 2.1° | 1.01 g / 1.4° → 1.38 g / 2.1° | 1.01 g / 1.4° → 1.45 g / 2.1° |
| Rovente (race tune) | 1.05 g / 1.7° → 1.21 g / 2.1° | 1.02 g / 1.5° → 1.27 g / 2° | 1.01 g / 1.5° → 1.27 g / 2.1° | 1.01 g / 1.4° → 1.38 g / 2.1° | 1.01 g / 1.4° → 1.45 g / 2.1° |

| stick 0.5 | 120 mph | 150 mph | 160 mph | 200 mph | 240 mph |
|---|---|---|---|---|---|
| Rossini GT | 0.55 g / 0.9° → 0.54 g / 0.9° | 0.52 g / 0.8° → 0.53 g / 0.9° | 0.52 g / 0.8° → 0.53 g / 0.9° | 0.51 g / 0.7° → 0.53 g / 0.8° | 0.47 g / 0.7° → 0.51 g / 0.7° |
| Folata | 0.55 g / 0.8° → 0.56 g / 0.8° | 0.53 g / 0.7° → 0.57 g / 0.8° | 0.53 g / 0.7° → 0.57 g / 0.8° | 0.52 g / 0.7° → 0.59 g / 0.8° | 0.51 g / 0.6° → 0.59 g / 0.8° |
| Tempesta | 0.56 g / 0.9° → 0.62 g / 1° | 0.54 g / 0.8° → 0.63 g / 1° | 0.53 g / 0.8° → 0.63 g / 1° | 0.52 g / 0.7° → 0.67 g / 1° | 0.51 g / 0.7° → 0.7 g / 1° |
| Vela E | 0.49 g / 1° → 0.52 g / 1.1° | 0.46 g / 0.9° → 0.5 g / 1.1° | 0.45 g / 0.9° → 0.5 g / 1° | 0.43 g / 0.8° → 0.49 g / 0.9° | 0.4 g / 0.7° → 0.47 g / 0.8° |
| OC Hypercar (race tune) | 0.56 g / 0.9° → 0.62 g / 1° | 0.54 g / 0.8° → 0.63 g / 1° | 0.53 g / 0.8° → 0.63 g / 1° | 0.52 g / 0.7° → 0.67 g / 1° | 0.51 g / 0.7° → 0.7 g / 1° |
| Rovente (race tune) | 0.56 g / 0.9° → 0.62 g / 1° | 0.54 g / 0.8° → 0.63 g / 1° | 0.53 g / 0.8° → 0.63 g / 1° | 0.52 g / 0.7° → 0.67 g / 1° | 0.51 g / 0.7° → 0.7 g / 1° |

Low-speed regression (must not move): 40 mph full-stick turn (g, radius m, slip °, wheel angle °), a turn held at 70 mph, a 20 mph street corner (time to turn 90°, distance m, end mph):

| car | 40 mph turn before | after | 70 mph turn before | after | corner before | after |
|---|---|---|---|---|---|---|
| Rossini GT | 1.63 g, R 49, 6.6°, 3.71° | 1.63 g, R 49, 6.6°, 3.71° | 1.41 g, R 77, 3°, 3.62° | 1.41 g, R 77, 3°, 3.62° | 1.475 s, 13.528 m, 23.25 mph | 1.475 s, 13.528 m, 23.25 mph |
| Folata | 1.54 g, R 58, 3.2°, 3.28° | 1.54 g, R 58, 3.2°, 3.28° | 1.45 g, R 73, 2.6°, 3.67° | 1.45 g, R 73, 2.6°, 3.67° | 1.392 s, 12.606 m, 23.04 mph | 1.392 s, 12.606 m, 23.04 mph |
| Tempesta | 1.67 g, R 51, 6.2°, 3.39° | 1.67 g, R 51, 6.2°, 3.39° | 1.43 g, R 75, 2.8°, 3.61° | 1.43 g, R 75, 2.8°, 3.61° | 1.433 s, 13.198 m, 23.32 mph | 1.433 s, 13.198 m, 23.32 mph |
| Vela E | 1.76 g, R 44, 8.3°, 3.77° | 1.76 g, R 44, 8.3°, 3.77° | 1.39 g, R 78, 3.9°, 3.6° | 1.39 g, R 78, 3.9°, 3.6° | 1.458 s, 13.58 m, 23.45 mph | 1.458 s, 13.58 m, 23.45 mph |
| OC Hypercar (race tune) | 1.67 g, R 51, 6.2°, 3.39° | 1.67 g, R 51, 6.2°, 3.39° | 1.43 g, R 75, 2.8°, 3.61° | 1.43 g, R 75, 2.8°, 3.61° | 1.433 s, 13.198 m, 23.32 mph | 1.433 s, 13.198 m, 23.32 mph |
| Rovente (race tune) | 1.67 g, R 51, 6.2°, 3.39° | 1.67 g, R 51, 6.2°, 3.39° | 1.43 g, R 75, 2.8°, 3.61° | 1.43 g, R 75, 2.8°, 3.61° | 1.433 s, 13.198 m, 23.32 mph | 1.433 s, 13.198 m, 23.32 mph |

One-lane move from one push of the stick at 150 mph (full stick for `flick` s, then let go): time to reach the next lane, sideways drift left 3 s after, position at 5 s (a lane is 3.6 m):

| car | before | after |
|---|---|---|
| Rossini GT | flick 0.133 s, reached 2.92 s, drift 1.3 m/s, 6.07 m at 5 s, slip 0.6° | flick 0.467 s, reached 1.42 s, drift 0.02 m/s, 3.77 m at 5 s, slip 1.5° |
| Folata | flick 0.125 s, reached 2.77 s, drift 1.37 m/s, 6.43 m at 5 s, slip 0.6° | flick 0.425 s, reached 1.41 s, drift 0.01 m/s, 3.7 m at 5 s, slip 1.5° |
| Tempesta | flick 0.133 s, reached 2.88 s, drift 1.33 m/s, 6.18 m at 5 s, slip 0.6° | flick 0.417 s, reached 1.44 s, drift 0.01 m/s, 3.61 m at 5 s, slip 1.6° |
| Vela E | flick 0.167 s, reached 2.69 s, drift 1.48 m/s, 6.79 m at 5 s, slip 0.7° | flick 0.483 s, reached 1.52 s, drift 0.05 m/s, 3.55 m at 5 s, slip 1.7° |
| OC Hypercar (race tune) | flick 0.133 s, reached 2.88 s, drift 1.33 m/s, 6.18 m at 5 s, slip 0.6° | flick 0.417 s, reached 1.44 s, drift 0.01 m/s, 3.61 m at 5 s, slip 1.6° |
| Rovente (race tune) | flick 0.133 s, reached 2.88 s, drift 1.33 m/s, 6.18 m at 5 s, slip 0.6° | flick 0.417 s, reached 1.44 s, drift 0.01 m/s, 3.61 m at 5 s, slip 1.6° |

Lane change by the closed-loop thumb bot at 150 mph (reach, settled within 0.3 m, overshoot, stick reversals):

| car | before | after |
|---|---|---|
| Rossini GT | 1.45 s, 3.43 s, 0.62 m, 2 | 1.5 s, 3.57 s, 0.47 m, 0 |
| Folata | 1.43 s, 3.32 s, 0.55 m, 2 | 1.48 s, 3.38 s, 0.42 m, 0 |
| Tempesta | 1.44 s, 3.4 s, 0.59 m, 2 | 1.48 s, 3.48 s, 0.45 m, 0 |
| Vela E | 1.52 s, 4.96 s, 0.77 m, 2 | 1.54 s, 3.87 s, 0.58 m, 0 |
| OC Hypercar (race tune) | 1.44 s, 3.4 s, 0.59 m, 2 | 1.48 s, 3.48 s, 0.45 m, 0 |
| Rovente (race tune) | 1.44 s, 3.4 s, 0.59 m, 2 | 1.48 s, 3.48 s, 0.45 m, 0 |

Keyboard at 150 mph (tap 0.15 s and hold 0.5 s: metres moved, drift left m/s), and a noisy off-centre thumb for 5 s (wander m):

| car | tap before | after | hold before | after | thumb noise before | after |
|---|---|---|---|---|---|---|
| Rossini GT | 0.47 m, 0.18 m/s | 0.08 m, 0 m/s | 4.63 m, 1.93 m/s | 1 m, 0 m/s | 3.44 m | 0.59 m |
| Folata | 0.5 m, 0.18 m/s | 0.09 m, 0 m/s | 4.95 m, 2.04 m/s | 1.11 m, 0 m/s | 3.69 m | 0.64 m |
| Tempesta | 0.48 m, 0.18 m/s | 0.09 m, 0 m/s | 4.73 m, 1.96 m/s | 1.14 m, 0 m/s | 3.51 m | 0.67 m |
| Vela E | 0.4 m, 0.15 m/s | 0.08 m, 0 m/s | 3.92 m, 1.66 m/s | 0.95 m, 0 m/s | 2.9 m | 0.57 m |
| OC Hypercar (race tune) | 0.48 m, 0.18 m/s | 0.09 m, 0 m/s | 4.73 m, 1.96 m/s | 1.14 m, 0 m/s | 3.51 m | 0.67 m |
| Rovente (race tune) | 0.48 m, 0.18 m/s | 0.09 m, 0 m/s | 4.73 m, 1.96 m/s | 1.14 m, 0 m/s | 3.51 m | 0.67 m |

Braking from 150 mph to 30 (distance m, time s, mean g, most yaw °, sideways m), and with the stick held (most body slip above 80 mph):

| car | straight before | after | from 200 before | after | full stick slip >80 mph before | after |
|---|---|---|---|---|---|---|
| Rossini GT | 157.5 m, 3.93 s, 1.4 g, 0°, 0 m | 157.5 m, 3.93 s, 1.4 g, 0°, 0 m | 266.5 m, 5.31 s, 1.46 g, 0°, 0 m | 266.5 m, 5.31 s, 1.46 g, 0°, 0 m | 4.1° | 4.1° |
| Folata | 147.5 m, 3.67 s, 1.5 g, 0°, 0 m | 147.5 m, 3.67 s, 1.5 g, 0°, 0 m | 247.6 m, 4.94 s, 1.57 g, 0°, 0 m | 247.6 m, 4.94 s, 1.57 g, 0°, 0 m | 4° | 4.1° |
| Tempesta | 147.1 m, 3.69 s, 1.5 g, 0°, 0 m | 147.1 m, 3.69 s, 1.5 g, 0°, 0 m | 247.9 m, 4.96 s, 1.57 g, 0°, 0 m | 247.9 m, 4.96 s, 1.57 g, 0°, 0 m | 3.9° | 4° |
| Vela E | 162.9 m, 4.03 s, 1.37 g, 0°, 0 m | 162.9 m, 4.03 s, 1.37 g, 0°, 0 m | 280.1 m, 5.51 s, 1.41 g, 0°, 0 m | 280.1 m, 5.51 s, 1.41 g, 0°, 0 m | 4.1° | 4.2° |
| OC Hypercar (race tune) | 147.1 m, 3.69 s, 1.5 g, 0°, 0 m | 147.1 m, 3.69 s, 1.5 g, 0°, 0 m | 247.9 m, 4.96 s, 1.57 g, 0°, 0 m | 247.9 m, 4.96 s, 1.57 g, 0°, 0 m | 3.9° | 4° |
| Rovente (race tune) | 147.1 m, 3.69 s, 1.5 g, 0°, 0 m | 147.1 m, 3.69 s, 1.5 g, 0°, 0 m | 247.9 m, 4.96 s, 1.57 g, 0°, 0 m | 247.9 m, 4.96 s, 1.57 g, 0°, 0 m | 3.9° | 4° |

A tap from traffic at 150 mph (sideways push m/s + yaw kick rad/s). Hands off: heading at 5 s and metres drifted. With the bot steering: metres knocked off line, seconds to be back in lane:

| push 1, yaw 0.3 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | 1.72°, 9.79 m, slip 0.7° | 0°, 0.6 m, slip 0.7° | 0.4 m, 0.01 s | 0.25 m, 0.01 s |
| Folata | 1.6°, 9.1 m, slip 0.7° | 0°, 0.57 m, slip 0.7° | 0.34 m, 0.01 s | 0.22 m, 0.01 s |
| Tempesta | 1.68°, 9.58 m, slip 0.7° | 0°, 0.59 m, slip 0.7° | 0.38 m, 0.01 s | 0.23 m, 0.01 s |
| Vela E | 1.96°, 11.12 m, slip 0.9° | 0°, 0.7 m, slip 0.7° | 0.53 m, 0.93 s | 0.29 m, 0.01 s |
| OC Hypercar (race tune) | 1.68°, 9.58 m, slip 0.7° | 0°, 0.59 m, slip 0.7° | 0.38 m, 0.01 s | 0.23 m, 0.01 s |
| Rovente (race tune) | 1.68°, 9.58 m, slip 0.7° | 0°, 0.59 m, slip 0.7° | 0.38 m, 0.01 s | 0.23 m, 0.01 s |

| push 2.5, yaw 0.6 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | 3.65°, 20.84 m, slip 1.8° | 0°, 1.29 m, slip 1.8° | 1.39 m, 1.57 s | 0.8 m, 1.15 s |
| Folata | 3.42°, 19.5 m, slip 1.8° | 0°, 1.21 m, slip 1.8° | 1.21 m, 1.43 s | 0.71 m, 1.02 s |
| Tempesta | 3.57°, 20.36 m, slip 1.8° | 0°, 1.26 m, slip 1.8° | 1.33 m, 1.52 s | 0.73 m, 1.05 s |
| Vela E | 4.11°, 23.37 m, slip 1.8° | 0°, 1.46 m, slip 1.8° | 1.87 m, 2.92 s | 0.95 m, 1.35 s |
| OC Hypercar (race tune) | 3.57°, 20.36 m, slip 1.8° | 0°, 1.26 m, slip 1.8° | 1.33 m, 1.52 s | 0.73 m, 1.05 s |
| Rovente (race tune) | 3.57°, 20.36 m, slip 1.8° | 0°, 1.26 m, slip 1.8° | 1.33 m, 1.52 s | 0.73 m, 1.05 s |

| push 4, yaw 1.2 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | 7.78°, 43.85 m, slip 3.1° | 0°, 3.92 m, slip 2.7° | 4.63 m, 3.61 s | 2.11 m, 1.82 s |
| Folata | 7.27°, 41.06 m, slip 2.8° | 0°, 3.61 m, slip 2.7° | 3.97 m, 3.25 s | 1.86 m, 1.7 s |
| Tempesta | 7.46°, 42.14 m, slip 3° | 0°, 3.78 m, slip 2.7° | 4.34 m, 3.47 s | 1.91 m, 1.72 s |
| Vela E | 8.47°, 47.65 m, slip 3.7° | 0°, 4.57 m, slip 2.7° | 5.52 m, 4.23 s | 2.49 m, 2.01 s |
| OC Hypercar (race tune) | 7.46°, 42.14 m, slip 3° | 0°, 3.78 m, slip 2.7° | 4.34 m, 3.47 s | 1.91 m, 1.72 s |
| Rovente (race tune) | 7.46°, 42.14 m, slip 3° | 0°, 3.78 m, slip 2.7° | 4.34 m, 3.47 s | 1.91 m, 1.72 s |

| push 2.5, yaw -0.8 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | -4.83°, 26.22 m, slip 4.3° | 0°, 1.75 m, slip 3.7° | 0.31 m, 0.01 s | 0.3 m, 0.01 s |
| Folata | -4.55°, 24.74 m, slip 4.1° | 0°, 1.6 m, slip 3.6° | 0.28 m, 0.01 s | 0.28 m, 0.01 s |
| Tempesta | -4.44°, 24.2 m, slip 4.1° | 0°, 1.6 m, slip 3.6° | 0.29 m, 0.01 s | 0.29 m, 0.01 s |
| Vela E | -4.81°, 26.08 m, slip 4.6° | 0°, 1.88 m, slip 4° | 0.35 m, 0.01 s | 0.36 m, 0.01 s |
| OC Hypercar (race tune) | -4.44°, 24.2 m, slip 4.1° | 0°, 1.6 m, slip 3.6° | 0.29 m, 0.01 s | 0.29 m, 0.01 s |
| Rovente (race tune) | -4.44°, 24.2 m, slip 4.1° | 0°, 1.6 m, slip 3.6° | 0.29 m, 0.01 s | 0.29 m, 0.01 s |

Worst body slip above 80 mph from any stick input (held, lift, brake, slalom half and full, flick), degrees, worst of 120/150/200/240 mph:

| car | before | after |
|---|---|---|
| Rossini GT | 4.1° | 4.1° |
| Folata | 4.1° | 4.1° |
| Tempesta | 4° | 4° |
| Vela E | 4.1° | 4.2° |
| OC Hypercar (race tune) | 4° | 4° |
| Rovente (race tune) | 4° | 4° |

Hands off on a bend at 150 mph (metres off the lane centre after 5 s):

| car | R 2000 m before | after | R 900 m before | after |
|---|---|---|---|---|
| Rossini GT | 28.41 m | 0.11 m | 61.54 m | 11.48 m |
| Folata | 28.23 m | 0.06 m | 61.17 m | 10.47 m |
| Tempesta | 28.38 m | 0.08 m | 61.48 m | 11.03 m |
| Vela E | 28.74 m | 0.22 m | 62.25 m | 13.71 m |
| OC Hypercar (race tune) | 28.38 m | 0.08 m | 61.48 m | 11.03 m |
| Rovente (race tune) | 28.38 m | 0.08 m | 61.48 m | 11.03 m |

Power (unchanged by this work): top speed, 100 to 150 mph, acceleration left at 150 mph:

| car | top mph | 100–150 s | accel at 150 (m/s²) | after (same) |
|---|---|---|---|---|
| Rossini GT | 209.1 | 5.3 | 2.26 | 209.1 / 5.3 / 2.26 |
| Folata | 199.6 | 7.23 | 1.8 | 199.6 / 7.23 / 1.8 |
| Tempesta | 229.1 | 4.54 | 3.1 | 229.1 / 4.54 / 3.1 |
| Vela E | 222.6 | 4.95 | 2.99 | 222.6 / 4.95 / 2.99 |
| OC Hypercar (race tune) | 229.1 | 4.54 | 3.1 | 229.1 / 4.54 / 3.1 |
| Rovente (race tune) | 229.1 | 4.54 | 3.1 | 229.1 / 4.54 / 3.1 |

### In the game (Free Drive, I-5 South, 5 lanes, barriers on, traffic cleared; the two paid cars are in their Unleashed Free Drive tune here)

Full stick and half stick, held (lateral g / body slip in degrees), before → after:

| stick 1 | 120 mph | 150 mph | 160 mph | 200 mph | 240 mph |
|---|---|---|---|---|---|
| Rossini GT | 1.06 g / 1.9° → 1.09 g / 2° | 1.01 g / 1.7° → 1.1 g / 1.9° | 0.99 g / 1.6° → 1.09 g / 1.8° | 0.99 g / 1.5° → 1.15 g / 1.8° | 0.94 g / 1.3° → 1.15 g / 1.7° |
| Folata | 1.04 g / 1.6° → 1.11 g / 1.8° | 1.02 g / 1.5° → 1.15 g / 1.7° | 1.01 g / 1.4° → 1.17 g / 1.7° | 1.01 g / 1.3° → 1.24 g / 1.7° | 1.01 g / 1.3° → 1.3 g / 1.7° |
| Tempesta | 1.12 g / 1.9° → 1.23 g / 2.2° | 1.06 g / 1.7° → 1.26 g / 2.1° | 1.05 g / 1.6° → 1.28 g / 2.1° | 1.02 g / 1.5° → 1.37 g / 2.1° | 0.97 g / 1.3° → 1.44 g / 2° |
| Vela E | 0.98 g / 2.2° → 1.06 g / 2.5° | 0.91 g / 1.9° → 1.06 g / 2.3° | 0.91 g / 1.8° → 1.07 g / 2.2° | 0.87 g / 1.6° → 1.09 g / 2° | 0.81 g / 1.3° → 1.07 g / 1.8° |
| OC Hypercar (Unleashed) | 1.5 g / 1.7° → 1.5 g / 1.8° | 1.49 g / 1.6° → 1.49 g / 1.7° | 1.48 g / 1.6° → 1.49 g / 1.7° | 1.5 g / 1.6° → 1.49 g / 1.6° | 1.54 g / 1.6° → 1.49 g / 1.5° |
| Rovente (Unleashed) | 1.3 g / 1.6° → 1.36 g / 1.7° | 1.4 g / 1.6° → 1.45 g / 1.7° | 1.41 g / 1.6° → 1.45 g / 1.7° | 1.47 g / 1.6° → 1.48 g / 1.6° | 1.52 g / 1.5° → 1.48 g / 1.5° |

| stick 0.5 | 120 mph | 150 mph | 160 mph | 200 mph | 240 mph |
|---|---|---|---|---|---|
| Rossini GT | 0.58 g / 1° → 0.5 g / 0.9° | 0.54 g / 0.9° → 0.5 g / 0.8° | 0.52 g / 0.8° → 0.5 g / 0.8° | 0.51 g / 0.7° → 0.52 g / 0.8° | 0.47 g / 0.6° → 0.51 g / 0.7° |
| Folata | 0.56 g / 0.8° → 0.52 g / 0.8° | 0.54 g / 0.7° → 0.53 g / 0.8° | 0.53 g / 0.7° → 0.54 g / 0.8° | 0.53 g / 0.7° → 0.57 g / 0.8° | 0.51 g / 0.6° → 0.59 g / 0.7° |
| Tempesta | 0.61 g / 1° → 0.58 g / 1° | 0.56 g / 0.9° → 0.59 g / 0.9° | 0.55 g / 0.8° → 0.6 g / 0.9° | 0.53 g / 0.7° → 0.64 g / 0.9° | 0.49 g / 0.7° → 0.66 g / 0.9° |
| Vela E | 0.52 g / 1.1° → 0.48 g / 1.1° | 0.47 g / 1° → 0.48 g / 1° | 0.47 g / 0.9° → 0.48 g / 1° | 0.45 g / 0.8° → 0.49 g / 0.9° | 0.41 g / 0.7° → 0.48 g / 0.8° |
| OC Hypercar (Unleashed) | 1.04 g / 1.2° → 0.82 g / 1° | 1.06 g / 1.2° → 0.84 g / 1° | 1.06 g / 1.2° → 0.85 g / 1° | 1.03 g / 1.1° → 0.88 g / 1° | 1.01 g / 1° → 0.87 g / 0.9° |
| Rovente (Unleashed) | 0.96 g / 1.2° → 0.8 g / 1° | 1.04 g / 1.2° → 0.84 g / 1° | 1.04 g / 1.2° → 0.86 g / 1° | 1.02 g / 1.1° → 0.89 g / 1° | 1.01 g / 1° → 0.88 g / 0.9° |

Low-speed regression (must not move): 40 mph full-stick turn (g, radius m, slip °, wheel angle °), a turn held at 70 mph, a 20 mph street corner (time to turn 90°, distance m, end mph):

| car | 40 mph turn before | after | 70 mph turn before | after | corner before | after |
|---|---|---|---|---|---|---|
| Rossini GT | 1.57 g, R 31, 6.6°, 6.13° | 1.57 g, R 31, 6.6°, 6.13° | 1.41 g, R 76, 3°, 3.63° | 1.41 g, R 76, 3°, 3.63° | 1.475 s, 13.524 m, 23.25 mph | 1.475 s, 13.524 m, 23.25 mph |
| Folata | 1.57 g, R 31, 5.9°, 6.07° | 1.57 g, R 31, 5.9°, 6.07° | 1.44 g, R 74, 2.5°, 3.68° | 1.44 g, R 74, 2.5°, 3.68° | 1.392 s, 12.603 m, 23.03 mph | 1.392 s, 12.603 m, 23.03 mph |
| Tempesta | 1.62 g, R 31, 6.5°, 5.95° | 1.62 g, R 31, 6.5°, 5.95° | 1.43 g, R 75, 2.8°, 3.62° | 1.43 g, R 75, 2.8°, 3.62° | 1.433 s, 13.195 m, 23.32 mph | 1.433 s, 13.195 m, 23.32 mph |
| Vela E | 1.69 g, R 29, 8.5°, 6.12° | 1.69 g, R 29, 8.5°, 6.12° | 1.41 g, R 76, 3.9°, 3.6° | 1.41 g, R 76, 3.9°, 3.6° | 1.458 s, 13.577 m, 23.45 mph | 1.458 s, 13.577 m, 23.45 mph |
| OC Hypercar (Unleashed) | 1.75 g, R 62, 1.9°, 3.45° | 1.75 g, R 62, 1.9°, 3.4° | 2.09 g, R 52, 2°, 4.5° | 2.09 g, R 52, 2°, 4.5° | 0.992 s, 8.914 m, 23.67 mph | 0.992 s, 8.914 m, 23.67 mph |
| Rovente (Unleashed) | 1.35 g, R 53, 1.6°, 5.27° | 1.35 g, R 53, 1.6°, 5.27° | 1.75 g, R 62, 2.3°, 4.48° | 1.75 g, R 62, 2.3°, 4.48° | 1.167 s, 10.737 m, 23.18 mph | 1.167 s, 10.737 m, 23.18 mph |

One-lane move from one push of the stick at 150 mph (full stick for `flick` s, then let go): time to reach the next lane, sideways drift left 3 s after, position at 5 s (a lane is 3.6 m):

| car | before | after |
|---|---|---|
| Rossini GT | flick 0.15 s, reached 2.67 s, drift 1.46 m/s, 6.89 m at 5 s, slip 0.7° | flick 0.458 s, reached 1.52 s, drift 0.01 m/s, 3.52 m at 5 s, slip 1.5° |
| Folata | flick 0.133 s, reached 2.94 s, drift 1.29 m/s, 6.14 m at 5 s, slip 0.6° | flick 0.425 s, reached 1.39 s, drift 0 m/s, 3.72 m at 5 s, slip 1.5° |
| Tempesta | flick 0.142 s, reached 2.9 s, drift 1.32 m/s, 6.26 m at 5 s, slip 0.6° | flick 0.417 s, reached 1.43 s, drift 0 m/s, 3.63 m at 5 s, slip 1.6° |
| Vela E | flick 0.175 s, reached 2.7 s, drift 1.48 m/s, 6.89 m at 5 s, slip 0.7° | flick 0.483 s, reached 1.52 s, drift 0.04 m/s, 3.57 m at 5 s, slip 1.8° |
| OC Hypercar (Unleashed) | flick 0.1 s, reached 2.7 s, drift 1.37 m/s, 6.64 m at 5 s, slip 0.6° | flick 0.333 s, reached 1.33 s, drift 0.01 m/s, 3.67 m at 5 s, slip 1.5° |
| Rovente (Unleashed) | flick 0.1 s, reached 2.7 s, drift 1.37 m/s, 6.64 m at 5 s, slip 0.6° | flick 0.333 s, reached 1.33 s, drift 0.01 m/s, 3.66 m at 5 s, slip 1.5° |

Lane change by the closed-loop thumb bot at 150 mph (reach, settled within 0.3 m, overshoot, stick reversals):

| car | before | after |
|---|---|---|
| Rossini GT | 1.48 s, 3.42 s, 0.6 m, 1 | 1.52 s, 3.48 s, 0.46 m, 0 |
| Folata | 1.44 s, 3.29 s, 0.53 m, 1 | 1.49 s, 3.18 s, 0.41 m, 0 |
| Tempesta | 1.46 s, 3.38 s, 0.58 m, 1 | 1.49 s, 3.3 s, 0.44 m, 0 |
| Vela E | 1.54 s, 3.76 s, 0.76 m, 2 | 1.57 s, 4.09 s, 0.57 m, 0 |
| OC Hypercar (Unleashed) | 1.37 s, 2.99 s, 0.37 m, 1 | 1.43 s, 2.57 s, 0.34 m, 0 |
| Rovente (Unleashed) | 1.37 s, 2.99 s, 0.37 m, 1 | 1.43 s, 2.57 s, 0.34 m, 0 |

Keyboard at 150 mph (tap 0.15 s and hold 0.5 s: metres moved, drift left m/s), and a noisy off-centre thumb for 5 s (wander m):

| car | tap before | after | hold before | after | thumb noise before | after |
|---|---|---|---|---|---|---|
| Rossini GT | 0.23 m, 0.09 m/s | 0.09 m, 0.01 m/s | 4.44 m, 1.86 m/s | 1.01 m, 0.01 m/s | 3.16 m | 0.58 m |
| Folata | 0.26 m, 0.1 m/s | 0.1 m, 0 m/s | 4.76 m, 1.97 m/s | 1.11 m, 0 m/s | 3.41 m | 0.63 m |
| Tempesta | 0.24 m, 0.09 m/s | 0.1 m, 0.01 m/s | 4.54 m, 1.89 m/s | 1.14 m, 0.01 m/s | 3.23 m | 0.65 m |
| Vela E | 0.16 m, 0.06 m/s | 0.09 m, 0.01 m/s | 3.75 m, 1.61 m/s | 0.96 m, 0.01 m/s | 2.63 m | 0.55 m |
| OC Hypercar (Unleashed) | 0.59 m, 0.21 m/s | 0.12 m, 0.01 m/s | 8.13 m, 3.29 m/s | 1.56 m, 0.01 m/s | 5.54 m | 0.82 m |
| Rovente (Unleashed) | 0.59 m, 0.21 m/s | 0.12 m, 0.01 m/s | 8.12 m, 3.29 m/s | 1.56 m, 0.01 m/s | 5.54 m | 0.82 m |

Braking from 150 mph to 30 (distance m, time s, mean g, most yaw °, sideways m), and with the stick held (most body slip above 80 mph):

| car | straight before | after | from 200 before | after | full stick slip >80 mph before | after |
|---|---|---|---|---|---|---|
| Rossini GT | 155.6 m, 3.9 s, 1.41 g, 0.14°, 0.19 m | 155.6 m, 3.9 s, 1.41 g, 0.04°, 0.03 m | 264.7 m, 5.28 s, 1.47 g, 0.14°, 0.27 m | 264.7 m, 5.28 s, 1.47 g, 0.06°, 0.05 m | 4.1° | 3.7° |
| Folata | 145.4 m, 3.64 s, 1.51 g, 0.14°, 0.17 m | 145.4 m, 3.64 s, 1.51 g, 0.03°, 0.03 m | 246.3 m, 4.92 s, 1.58 g, 0.14°, 0.27 m | 246.3 m, 4.92 s, 1.58 g, 0.09°, 0.05 m | 4.1° | 3.8° |
| Tempesta | 145.3 m, 3.66 s, 1.5 g, 0.14°, 0.17 m | 145.3 m, 3.66 s, 1.5 g, 0.02°, 0.04 m | 244.5 m, 4.91 s, 1.58 g, 0.14°, 0.27 m | 244.5 m, 4.91 s, 1.58 g, 0.09°, 0.06 m | 3.9° | 3.9° |
| Vela E | 160.1 m, 3.99 s, 1.38 g, 0.14°, 0.19 m | 160.1 m, 3.99 s, 1.38 g, 0.04°, 0.03 m | 276.7 m, 5.47 s, 1.42 g, 0.14°, 0.27 m | 276.7 m, 5.47 s, 1.42 g, 0.06°, 0.05 m | 4.1° | 4° |
| OC Hypercar (Unleashed) | 119.1 m, 2.97 s, 1.88 g, 0.14°, 0.11 m | 119.1 m, 2.97 s, 1.88 g, 0.03°, 0.02 m | 202.6 m, 4.01 s, 1.95 g, 0.14°, 0.26 m | 202.6 m, 4.01 s, 1.95 g, 0.04°, 0.04 m | 1.9° | 1.8° |
| Rovente (Unleashed) | 119.1 m, 2.97 s, 1.88 g, 0.14°, 0.11 m | 119.1 m, 2.97 s, 1.88 g, 0.03°, 0.02 m | 202.6 m, 4.01 s, 1.95 g, 0.14°, 0.26 m | 202.6 m, 4.01 s, 1.95 g, 0.04°, 0.04 m | 5.1° | 5° |

A tap from traffic at 150 mph (sideways push m/s + yaw kick rad/s). Hands off: heading at 5 s and metres drifted. With the bot steering: metres knocked off line, seconds to be back in lane:

| push 1, yaw 0.3 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | 1.61°, 9.53 m, slip 0.7° | 0.03°, 0.59 m, slip 0.7° | 0.39 m, 0.01 s | 0.25 m, 0.01 s |
| Folata | 1.48°, 8.83 m, slip 0.7° | 0.02°, 0.56 m, slip 0.7° | 0.34 m, 0.01 s | 0.23 m, 0.01 s |
| Tempesta | 1.57°, 9.32 m, slip 0.7° | 0.03°, 0.58 m, slip 0.7° | 0.38 m, 0.01 s | 0.24 m, 0.01 s |
| Vela E | 1.68°, 10.85 m, slip 2.4° | 0.04°, 0.68 m, slip 0.7° | 0.52 m, 0.86 s | 0.29 m, 0.01 s |
| OC Hypercar (Unleashed) | 1.01°, 6.33 m, slip 0.7° | 0.02°, 0.42 m, slip 0.7° | 0.2 m, 0.01 s | 0.16 m, 0.01 s |
| Rovente (Unleashed) | 1.01°, 6.33 m, slip 0.7° | 0.02°, 0.41 m, slip 0.7° | 0.2 m, 0.01 s | 0.16 m, 0.01 s |

| push 2.5, yaw 0.6 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | 0.1°, 10.9 m, slip 4.5° | 0.03°, 1.27 m, slip 1.8° | 1.37 m, 1.53 s | 0.79 m, 1.12 s |
| Folata | 0.05°, 10.91 m, slip 4.2° | 0.02°, 1.2 m, slip 1.8° | 1.19 m, 1.4 s | 0.7 m, 0.98 s |
| Tempesta | 0.09°, 10.9 m, slip 4.4° | 0.03°, 1.24 m, slip 1.8° | 1.31 m, 1.49 s | 0.72 m, 1.02 s |
| Vela E | 0.14°, 10.9 m, slip 5.1° | 0.04°, 1.44 m, slip 1.8° | 1.84 m, 2.8 s | 0.93 m, 1.31 s |
| OC Hypercar (Unleashed) | 0.17°, 10.87 m, slip 3.1° | 0.02°, 0.92 m, slip 1.8° | 0.67 m, 0.9 s | 0.48 m, 0.01 s |
| Rovente (Unleashed) | 0.18°, 10.9 m, slip 3.1° | 0.02°, 0.91 m, slip 1.8° | 0.67 m, 0.9 s | 0.48 m, 0.01 s |

| push 4, yaw 1.2 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | 0°, 10.91 m, slip 9.8° | 0.03°, 3.87 m, slip 2.8° | 4.57 m, 3.52 s | 2.08 m, 1.8 s |
| Folata | -0.06°, 10.91 m, slip 9.1° | 0.02°, 3.56 m, slip 2.8° | 3.89 m, 3.16 s | 1.83 m, 1.67 s |
| Tempesta | -0.02°, 10.91 m, slip 9.4° | 0.03°, 3.73 m, slip 2.8° | 4.28 m, 3.39 s | 1.88 m, 1.7 s |
| Vela E | 0.15°, 10.9 m, slip 10.8° | 0.04°, 4.51 m, slip 2.8° | 5.47 m, 4.16 s | 2.45 m, 1.97 s |
| OC Hypercar (Unleashed) | -0.1°, 10.88 m, slip 6.4° | 0.02°, 2.53 m, slip 2.7° | 1.92 m, 1.55 s | 1.28 m, 1.34 s |
| Rovente (Unleashed) | -0.11°, 10.91 m, slip 6.4° | 0.02°, 2.51 m, slip 2.7° | 1.93 m, 1.56 s | 1.28 m, 1.34 s |

| push 2.5, yaw -0.8 | hands off before | after | bot before | after |
|---|---|---|---|---|
| Rossini GT | -0.22°, 11.5 m, slip 6.5° | 0.03°, 1.92 m, slip 3.8° | 0.32 m, 0.01 s | 0.32 m, 0.01 s |
| Folata | -0.15°, 11.5 m, slip 6.1° | 0.02°, 1.77 m, slip 3.6° | 0.29 m, 0.01 s | 0.29 m, 0.01 s |
| Tempesta | -0.21°, 11.5 m, slip 5.9° | 0.03°, 1.75 m, slip 3.7° | 0.31 m, 0.01 s | 0.31 m, 0.01 s |
| Vela E | -0.34°, 11.5 m, slip 6.5° | 0.04°, 2.05 m, slip 4° | 0.37 m, 0.01 s | 0.37 m, 0.01 s |
| OC Hypercar (Unleashed) | -0.51°, 11.46 m, slip 3.3° | 0.02°, 0.85 m, slip 3.1° | 0.24 m, 0.01 s | 0.24 m, 0.01 s |
| Rovente (Unleashed) | -0.52°, 11.49 m, slip 3.3° | 0.02°, 0.86 m, slip 3.1° | 0.24 m, 0.01 s | 0.25 m, 0.01 s |

### Chase camera (in the game)

How far a tail 40 m and 80 m ahead sits above your own roof on screen (NDC, screen height is 2), and the field of view:

| car | mph | fov before → after | tail 40 m before → after | tail 80 m before → after |
|---|---|---|---|---|
| Rossini GT | 60 | 67.8 → 67.8 | 0.173 → 0.173 | 0.191 → 0.191 |
| Rossini GT | 150 | 71.5 → 71.5 | 0.116 → 0.219 | 0.132 → 0.244 |
| Rossini GT | 200 | 72.5 → 72.5 | 0.105 → 0.203 | 0.119 → 0.226 |

### Heat 5 Pursuit, 4:00 per car, the lane-choosing bot

| car | build | runs | crashes | busts | under 150 mph (s) | dips over 3 s | longest dip (s) | mean mph | lane changes | wall touches | car hits | ends |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Rossini GT | before | 1 | 0 | 0 | 93.4 | 7 | 30.4 | 137.8 | 72 | 0 | 0 | none |
| Rossini GT | after | 2 | 0 | 1 | 53.7 | 8 | 9.9 | 153.5 | 71 | 0 | 0 | Busted at 70 s |
| Folata | before | 5 | 0 | 4 | 111.9 | 9 | 27.2 | 134 | 41 | 0 | 0 | Busted at 143.7 s; Busted at 24 s; Busted at 24.5 s; Busted at 46.7 s |
| Folata | after | 2 | 0 | 1 | 76.7 | 10 | 11.7 | 149.8 | 86 | 0 | 0 | Busted at 16.9 s |
| Tempesta | before | 2 | 0 | 1 | 75.6 | 8 | 23.3 | 128.4 | 32 | 0 | 1 | Busted at 32.4 s |
| Tempesta | after | 4 | 0 | 3 | 103.4 | 8 | 21.9 | 138.6 | 60 | 0 | 0 | Busted at 59.1 s; Busted at 27.3 s; Busted at 27.2 s |
| Vela E | before | 3 | 1 | 1 | 120.5 | 11 | 22.8 | 139.8 | 51 | 0 | 1 | Busted at 25.9 s; Crashed into an SUV at 181.2 s |
| Vela E | after | 4 | 0 | 3 | 80.3 | 8 | 23.5 | 145.4 | 60 | 0 | 0 | Busted at 67.7 s; Busted at 116 s; Busted at 28.7 s |
| OC Hypercar (race tune) | before | 2 | 1 | 0 | 56.1 | 6 | 23.3 | 153.2 | 81 | 0 | 1 | Crashed into a patrol car at 154.4 s |
| OC Hypercar (race tune) | after | 5 | 0 | 4 | 103.4 | 8 | 21.9 | 138.1 | 66 | 0 | 0 | Busted at 59.1 s; Busted at 27.3 s; Busted at 27.2 s; Busted at 99.5 s |
| Rovente (race tune) | before | 3 | 1 | 1 | 88.9 | 7 | 31.1 | 123.4 | 71 | 0 | 1 | Busted at 32.4 s; Crashed into a sedan at 126 s |
| Rovente (race tune) | after | 4 | 0 | 3 | 103.4 | 8 | 21.9 | 138.6 | 60 | 0 | 0 | Busted at 59.1 s; Busted at 27.3 s; Busted at 27.2 s |

### Other profiles, the wet, and the paid cars' Free Drive tune (Node bench, before → after)

| case | car | full stick 150 mph | full stick 200 mph | one push at 150: reached / drift left | worst slip >80 mph, any stick input | tap (4 m/s, 1.2 rad/s), hands off: heading at 5 s, metres drifted |
|---|---|---|---|---|---|---|
| Sport (handling 0.5) | Rossini GT | 1.05 → 1.03 g | 1.03 → 1.04 g | 2.65 s / 1.47 m/s → 1.92 s / 0.08 m/s | 9.0° → 8.6° (braking with full stick) | 10.94°, 59.9 m → 0.02°, 17.2 m |
| Sport (handling 0.5) | Tempesta | 1.10 → 1.13 g | 1.08 → 1.18 g | 3.09 s / 1.22 m/s → 2.16 s / 0.07 m/s | 8.4° → 8.2° | 9.99°, 55.2 m → 0.01°, 15.5 m |
| Simulation (0.9) | Rossini GT, Tempesta | identical to the last digit, every row: the profile has none of this (it can still spin, as before: 54° held at 150 mph) | | | | |
| Wet (road grip 0.8), Arcade | Rossini GT | 1.03 → 0.93 g | 1.01 → 0.95 g | 2.88 s / 1.33 m/s → 1.49 s / 0.02 m/s | 4.5° → 4.2° | 8.54°, 47.8 m → 0°, 4.1 m |
| Wet (road grip 0.8), Arcade | Tempesta | 1.08 → 1.08 g | 1.05 → 1.15 g | 2.84 s / 1.35 m/s → 1.51 s / 0.01 m/s | 4.4° → 4.1° | 8.07°, 45.3 m → 0°, 3.9 m |
| Free Drive, Unleashed, Arcade | OC Hypercar and Rovente (same numbers) | 1.44 → 1.46 g | 1.50 → 1.48 g | 2.56 s / 1.47 m/s → 1.35 s / 0 m/s | 5.1° → 5.2° | 5.21°, 30.3 m → 0°, 2.5 m |

In the wet the Rossini GT's full stick asks for a little less than before (0.93 g against 1.03): the lock follows the
grip that is there, so the same third stays in hand. The Unleashed cars keep the turn they had (the 1.4 g cap is
there so the law does not take any away).


## The Heat 5 run: what the bot shows, and what it does not

The run: Pursuit on I-405 North, Normal, forced to Heat 5 from the first second (`g.pur.t = 120`), 4:00 of driving
per car in its race tune, restarted after each crash or bust until 240 s are driven. The bot cruises at 165 mph,
steers with a yaw-rate loop through an 8/s thumb filter, picks the lane that stays open longest, sees cars on joining
ramps, brakes only when the lanes it is in have no room, and drops back when boxed in. It does not see patrol cars'
intentions and does not plan more than one move ahead.

**Stated plainly: the bot does not hold 150 mph for four minutes in any car, before or after.** Over the six cars
(1440 s each build): under 150 mph for 546.4 s before and 520.9 s after (38 % and 36 %); crashes 3 before, 0 after;
busts 7 before, 15 after; wall touches 0 and 0; car hits 4 and 0.

Why, from the bot's trace (`--trace`):
- Every dip is traffic, not handling. Traffic runs at about 65 mph, so at 165 mph the bot closes at 45 m/s. A lane
  change takes about 1.4 s, which is 63 m of closing, so a lane needs about 90 m clear to move into. Typical trace
  line before a bust: `98mph lane0 room17 gaps[17 0* 1* 1* 439]` (a car 17 m ahead, cars alongside in the next three
  lanes, the far lane empty and out of reach). It brakes to 50 to 80 mph, a patrol car sits within 25 m for 3 s, and
  that is a bust. No bust or dip came from the car failing to turn, and body slip never passed 3.1 degrees in an "after" run (before: up to 12.3, in the runs with a car hit).
- The numbers are noisy. The same build, same bot, same seeds, run twice, gave the Rossini GT 95.2 s and then 53.7 s
  under 150 mph. A bust restarts the run on the next traffic seed, so the two builds do not drive the same traffic.
  The difference in busts (7 against 15) is inside that noise: several "after" busts are the same bad start (boxed
  at 27 s on seeds 1 and 2) that the "before" runs never reached because they restarted less. The crash count (3
  against 0) is not proof either, for the same reason.
- What is measured cleanly is the handling itself, in the scenario tables above: those are deterministic and match
  between the Node bench and the game.

**For the owner and for whoever builds the speed floor:** with today's Heat 5 traffic a simple driver is under 150
mph about a third of the time, in dips of up to 20 to 30 s (braking for the box, then the climb back to 150 mph). A 150 mph floor needs one of: a grace of several seconds that counts only time under the floor, traffic that
thins or runs faster at Heat 5, or a floor judged on average speed. That is a rules decision, not a physics one, and
nothing was changed for it here.

## Every earnable car at 150 mph (race tune; power unchanged by this work)

| car | top speed | 100 to 150 mph | acceleration left at 150 mph | holds 150 mph? |
|---|---|---|---|---|
| Rossini GT | 209.1 mph | 5.30 s | 2.26 m/s² | yes |
| Folata | 199.6 mph | 7.23 s | 1.80 m/s² | yes, with the least margin: after a dip to 100 mph it needs 7.2 s to be back |
| Tempesta | 229.1 mph | 4.54 s | 3.10 m/s² | yes |
| Vela E | 222.6 mph | 4.95 s | 2.99 m/s² | yes |
| OC Hypercar (race tune) | 229.1 mph | 4.54 s | 3.10 m/s² | yes (the Tempesta's numbers, per the two-tune rule) |
| Rovente (race tune) | 229.1 mph | 4.54 s | 3.10 m/s² | yes (the same) |

No car is unable to hold 150 mph on power. No car's power, grip or tune was changed.

## Goals against results

1. **A useful, predictable turn at 120 to 200+ mph, no spin from any stick input: met**, with one stated exception.
   Full stick is 1.06 to 1.5 g with 1.5 to 2.5 degrees of slip (it was already about 1.0 g; the old numbers were the
   barrier). One push of the stick moves one lane in 1.33 to 1.52 s and stays there with no second correction (the
   target was 1.2 to 1.8 s). Worst slip above 80 mph from any input on a dry road: 4.2 degrees in Arcade (braking with
   full stick; 4.1 before), 5.2 for the Unleashed cars. **Not met as written:** the 0.55 to 0.8 g band for full stick (reason
   above); half stick is in that band.
2. **No twitch on touch or keyboard, braking straight: met.** A noisy off-centre thumb wanders 0.55 to 0.82 m in 5 s
   (was 2.6 to 5.5 m). A 0.15 s key tap moves 0.09 to 0.12 m and stops (was 0.16 to 0.59 m and still drifting). A 0.5 s
   key hold moves 1.0 to 1.6 m and stops (was 3.8 to 8.1 m, drifting 1.6 to 3.3 m/s). Braking from 150 mph: the same
   distance as before (it was already straight), yaw 0.02 to 0.04 degrees (was 0.14), 0.02 to 0.04 m sideways (was
   0.11 to 0.19). Nothing about the brakes themselves was changed.
3. **Recoverable slides after a tap: met.** After a 4 m/s sideways push with a 1.2 rad/s yaw kick at 150 mph, hands
   off, the car is straight again by itself, 2.5 to 4.5 m off its line (before: it kept the new heading and reached
   the barrier). With the bot steering it is back in lane in 1.3 to 2.0 s (was 1.6 to 4.2 s).
4. **Chase camera: met by the numbers, not judged by eye.** A tail 40 m ahead sits 0.219 NDC above your roof at 150
   mph (was 0.116; 0.173 at 60 mph, unchanged). No frames were rendered for the owner to look at; that is worth a
   glance on a phone.
5. **Every car at 150 mph: all can.** Table above.
6. **Low speed unchanged: met.** The 40 mph turn, the turn held at 70 mph and the 20 mph street corner are identical
   to the last printed digit for all six cars in the bench and in the game (0 % against the 2 % allowed), except one
   printed value: the Unleashed Hypercar's wheel angle at the end of its 40 mph run reads 3.4 against 3.45 degrees,
   because that car has passed 80 mph by then. Its g, radius and slip in that run are unchanged.

## Tried and reverted

- **A line assist and stability target built on a linear understeer gradient** (`r = v·δ / (L + K·v²)`, K from each
  car's cornering stiffness). It under-read the car, because the ESC's sideways bleed supplies part of the turn, and
  it failed one of the 2984 checks in `tests/dynamics.mjs` (the Folata's lateral g within 10 % of the Tempesta's at
  80 m/s: 0.78 against 0.71). Replaced by the grip-share lock.
- **Aligning the nose with the road.** On a bend the car's course lags its nose by the body slip, so it drifted out
  at 0.33 m/s. The assist now aligns the course (heading plus slip).
- **The grip-share lock without the ESC's bleed in the model.** It delivered 1.3 to 1.6 g when asked for 1.05. With
  the bleed term and three plain fixed-point rounds it still over-steered (0.97 degrees where 0.73 was right); five
  relaxed rounds converge.
- **Share 0.72 of the grip.** About 8 % more g for a slightly busier car; 0.67 keeps the slip under 2.5 degrees.
- **A 1.25 g cap.** It took turn away from the Unleashed Hypercar at 200 mph and over (1.34 to 1.37 g against 1.40
  to 1.54 before). The cap is 1.4 g and that car keeps what it had.
- **Lowering full stick into the 0.55 to 0.8 g band.** Not built: the roads need more (above).
- **Changing the stick's rates in `input.ts` or the brakes.** Not needed: the thumb-noise and key numbers come right
  with the line assist, and straight braking was already straight.
- **In the tests:** a heading-PD lane bot (overshot and never settled; replaced by the yaw-rate loop), and two
  earlier Heat 5 bots (one braked to walking pace when the lanes shut; one was blind to cars joining from ramps and
  sat boxed in for good).

## Review and repair (2026-12-20, about 8:00 PM PT)

An adversarial review of `3facf52b2` found one must-fix and seven should-fixes. One repair round. Raw outputs are in
`/tmp/claude-0/s/578810119474/scratchpad/maxheat/repair/` (scratch, not committed).

### Must-fix: more stick gave less turn in a bend (fixed)

The review was right. With the car running wide of a bend the assist steers into the bend, the same way as the
stick; it faded out between 15 % and 60 % stick, faster than the stick's own lock came in, so between a quarter and
a half stick the total wheel angle fell. Rossini GT, 150 mph, a 500 m bend: 0.662 g at a quarter stick, 0.575 g at
half.

**The change (`Physics.ts`, `advance()`, `LINE.same`):** the fade now depends on which way the assist points.

- *Against the stick* (the driver is turning away from the line): as before, full inside 15 %, gone by 60 %. That
  fade only ever adds to the turn the stick asked for.
- *With the stick:* a straight-line fade to nothing at full stick, and the assist is never more than 0.7 of full
  lock. So at any moment the wheel angle rises with the stick by at least 0.3 of full lock per unit of stick, and
  full stick is exactly what it was.

Nothing else moved: hands off (stick 0) and full stick are the same code path as before, and so is a turn on a
straight road (there the assist is against the stick).

**Ran wide after 3 s with the stick held, 150 mph, 716 m bend needing 0.64 g (Node, Arcade, race tunes; negative is
inside the starting line):**

| Stick | START | Reviewed build | Now |
|---|---|---|---|
| 0.25 | 19.2 m | 3.5 m | 5.6 m |
| 0.40 | 13.9 m | 5.5 m | 2.5 m |
| 0.50 | 10.4 m | 6.6 m | 1.1 m |
| 0.60 | 7.0 m | 5.0 m | −0.2 m |
| 0.70 | 3.7 m | 1.3 m | −1.9 m |

- The other cases the review named, a quarter → a half stick, now: Tempesta 4.0 → −0.4 m, Vela E 7.1 → 2.4 m,
  Rossini GT at 200 mph on 1250 m 5.1 → 0.5 m. All fall as the stick rises.
- Steady g on the 500 m bend at 150 mph (Rossini GT), stick 0.25 / 0.50 / 0.60: 0.606 / 0.746 / 0.802 g (was
  0.662 / 0.575 / 0.62).
- **One thing still shows in the review's g sweep and is not a reversal.** On bends the assist can nearly hold
  (0.54 to 0.57 g: 800 m at 150 mph, 1500 m at 200 mph) the mean g over 1.5 to 3 s dips by 0.01 to 0.03 g between
  two neighbouring small stick values (4 of 16 sweeps; the reviewed build had 8, by up to 0.09 g). The car with less
  stick ran wider first and is still coming back to its line in that window, so it is turning a little harder at
  that moment. Its position is never further inside: ran-wide at 1.5, 3 and 5 s falls with every 5 % of stick in
  those four cases (worst step back 0.000 m).
- **New check:** `tests/max-heat-bench.mjs --check` now runs seven bends (120 to 200 mph, 400 to 1500 m, both
  directions, needing 0.31 to 0.92 g) with the stick held at every 5 % from 30 % out of the bend to full into it,
  and fails if more stick leaves the car more than 0.02 m further outside after 3 s. Worst step back now: 0.000 m
  for all six cars in Arcade and Sport. The reviewed build fails it 36 times (0.11 to 0.96 m); START passes it.

### Should-fixes

1. **The seed swap is undone; the check is on traffic seed 7 again, and it now says why a run ends.** The run was
   ending on "Busted": Pursuit's patrol, not a crash. The group's first check switches the patrol off ("the scoring
   rules alone"); the Hypercar check calls `g.start('survival')`, which switches it back on. The check now switches
   it off as the first one does, and its failure message carries the end reason.
   - Measured, the check's own run for seeds 3 to 10 at the suite's 0.35, patrol on: 1 of 8 ended early (seed 10,
     "Busted") on START and 1 of 8 (seed 10, "Busted") on this branch. Patrol off: 0 of 8 on both.
   - Seed 7 with the patrol on did not end in this probe on either build, though it did inside the suite on
     2026-12-20: which run the patrol ends depends on what the page ran before. So the earlier "8 of 36 before, 9
     after" was counting busts, and says nothing about the steering.
   - `--only=survival` with the changed check: 8/8 on this branch; on the START build the Hypercar check passes too
     (that run is 6/8: the START file used was the owner-test `artifact.html`, which fails the board-label check and
     logs the known page error; neither is this work).
2. **The `noLine` comment in `input.ts` is corrected.** Only the line assist is off for the autopilot; above 80 mph
   it drives the same full lock, stability target and yaw gain as a player.
3. **The car drives itself on gentle freeways: an owner decision, not changed.** The review measured 16.3 km of
   CA-55 North hands off at 150 mph with no barrier touch. That is what "follows the road's curve up to 0.3 g"
   does. There is no setting short of Simulation and no HUD cue; `phys.line` is there for a cue but nothing reads
   it. Options for the owner: leave it; lower `LINE.road` (0 makes the car hold its heading but not follow bends); a
   Settings switch; a small HUD mark while it is in.
4. **The break in stick response on a straight is by design and still there; it needs a person's thumb.** Rossini
   GT at 150 mph now: 0.00 g up to stick 0.30, 0.09 g at 0.35, 0.22 g at 0.40, 0.47 g at 0.50. Under about 30 % the
   stick sets a sideways speed (the assist holds the car parallel to the road at an offset rate); past it, a turn.
   Not changed in this round: the flick, key-tap and noisy-thumb results all rest on it.
5. **`--check` now covers what it printed.** Added: the bot's lane change (reach, settle, overshoot, stick
   reversals, slip), the doublet (heading and yaw left, distance moved), the bot after a tap (back in lane, slip),
   how far a hands-off tap leaves the car off line (5 m for the 4 m/s tap, 2.5 m for the others), the 900 m arc
   (6 to 15 m off lane in 5 s in Arcade: the 0.3 g cap is on purpose, the bound stops it moving unnoticed), the
   Sport bound on the 2 km arc tightened from 5 m to 4.5 m (measured 3.7 to 4.1 m), and the bends above.
   258 checks became 414.
6. **The stale log is replaced.** `repair/dynamics-after.txt` is from this head: 2984 passed, 0 failed.
7. **Steering onto a ramp and letting go: tried, by a script.** A crude thumb holds its lane to the diverge (or 40
   or 80 m past its start), steers to the ramp side until the game has the car on the ramp, then lets go for 4 s.
   30 diverges, 85 / 100 / 120 mph, Rossini GT, traffic off. Ramps are tight for these speeds and the thumb is
   crude, so most runs end at a barrier on both builds; the comparison is what counts.

   | | START | This branch |
   |---|---|---|
   | Runs that reached the ramp (of 270) | 110 | 97 |
   | Barrier within 4 s of letting go | 94 | 59 |
   | Same, in the 76 runs where both builds reached the ramp | 64 | 51 |
   | Barrier on one build only (of those 76) | 14 | 1 |
   | Median heading off the ramp's direction, runs with no barrier, 85 / 100 / 120 mph | 7.4° / 5.1° / 4.9° | 5.0° / 2.2° / 1.8° |

   Still not exercised by anyone: city streets above 80 mph, camera frames looked at by eye, a real phone.

### Final numbers on the repaired build

- **`node tests/max-heat-bench.mjs --check`:** 414/414 in Arcade race tunes, 414/414 in Sport, 138/138 for the two
  Unleashed tunes. START passes 197/414; the reviewed build 378/414.
- **`node tests/dynamics.mjs --base=c94556daa`:** 2984 passed, 0 failed. `tsc` clean.
- **The review's stress sweep, re-run on this head** (17,712 runs): no NaN; runs over 20° of slip 1302 at START, 652
  now; 12 runs more than 2° worse, the same 12 as in the review (the Vela E in Sport on grip 0.6 to 0.8 from
  100 mph, already spinning at START).
- **The review's low-speed comparison, re-run:** 84 random 90 s runs, 0 differ from START, largest difference 0.
  Simulation (0.9) bench output is byte-identical to START's.
- **Low speed in the bench and in the game:** the 40 mph turn, the 70 mph held turn and the 20 mph corner are
  identical to START for all six cars; the one exception is still the Unleashed Hypercar's end-of-run wheel angle
  in the game (3.45° → 3.4°).
- **`tests/fast-turn.mjs`, full stick at 120 / 160 / 200 mph:** Rossini GT 1.07 / 1.09 / 1.14 g; Tempesta 1.22 /
  1.27 / 1.37 g; OC Hypercar (Unleashed) 1.50 / 1.49 / 1.49 g; slip 1.6 to 2.2°. Half stick: Rossini GT 0.51 /
  0.51 / 0.52 g. Unchanged from before the repair.
- **`tests/max-heat.mjs --only=phys,cam` in the game, six cars, 150 mph** (the same as before the repair except
  where noted):
  - one push to the next lane 1.33 to 1.52 s, drift left 0 to 0.04 m/s, ends 3.52 to 3.72 m over;
  - noisy thumb wanders 0.56 to 0.83 m;
  - 0.15 s key tap 0.09 to 0.12 m, 0.5 s hold 0.96 to 1.56 m, drift left 0 to 0.01 m/s;
  - hands-off 4 m/s tap: straight again, 2.5 to 4.5 m off line, no barrier;
  - bot back in lane after the 4 m/s tap in 1.3 to 1.9 s;
  - braking 150 → 30 mph: 0.02 to 0.04° of yaw, 0.02 to 0.04 m sideways, 119 to 160 m;
  - full stick at 150 / 200 mph: Rossini GT 1.10 / 1.15 g, Folata 1.15 / 1.24, Tempesta 1.26 / 1.37, Vela E
    1.06 / 1.09, Unleashed Hypercar 1.49 / 1.49, Unleashed Rovente 1.45 / 1.48; slip 1.7 to 2.3°;
  - half stick at 150 mph: 0.48 to 0.59 g for the four free cars (the Vela E is the 0.48);
  - the open-loop doublet moves 2.23 m for the Rossini GT at 150 mph (2.31 m before the repair): the only
    scenario that moved by more than rounding;
  - chase camera: tail 40 m ahead 0.219 above the roof at 150 mph, 0.173 at 60 mph.
- **Two-tune rule:** the OC Hypercar and Rovente race tunes are identical to the Tempesta in every bench line,
  the new bends included (229.1 mph, 4.54 s for 100 to 150 mph, 3.10 m/s² left at 150). `LINE.same` is one number
  for every car.
- **Regression `--only=survival,pursuit,abilities,modes,phone`:** 119/119, with the Hypercar check on seed 7.
- **`tests/transitions.mjs`:** PASS.
- **Not re-run in this round:** the Heat 5 bot tables (the fix does not touch the bot's inputs enough to say
  anything through that noise), `anaheim-park`, the render group, the full suite.

## Left open

- A real phone. Everything here is a scripted thumb. The line assist's strength (0.45 s, 0.45 g) and the stick band
  where it fades (15 % to 60 % against the stick) are the two numbers to tune by hand if it feels too sticky or too
  loose. Two things for that thumb to judge: the step in response at about 30 % stick on a straight, and whether the
  car following gentle bends by itself is wanted (both under "Review and repair").
- The line assist follows the road you are on. At a fork or an exit it fades as soon as the stick moves 15 %, and it
  never pulls harder than 0.45 g. A script has now steered onto ramps and let go (fewer barrier touches than START),
  but it has not been tried by a person at an interchange.
- The Heat 5 floor and traffic (above).
- A page error on every load of the single-file build opened from disk, in both builds, not from this work:
  `SyntaxError: Invalid regular expression: /[Ì€-Í¯]/g: Range out of order in character class`.
