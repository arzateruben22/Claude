# Anaheim Pursuit | 13 December 2026

## Emergency braking

In unranked city Pursuit, a driver arriving very late could lose the rest
of their speed in one simulation step. The original line guard still stops
the car from crossing. The new assist spreads as much of that correction
as possible over the approach. It only acts on a closed signal within 90 m,
with the automatic pedal fully down and a required stop above 1 g. A green
prediction, backward travel, airborne car and completed run cannot trigger it.

The tyre model acts first. The game then limits forward speed using the
deceleration required to stop 15 cm short of the guard, capped at 21 m/s².
This is an arcade safety correction that can exceed tyre grip in a panic
stop. It leaves the car specs, other modes, patrol rules, signal phases and
five seconds of pull-away protection unchanged.

[Before](emergency-before.csv) and [after](emergency-after.csv) measure the
same 40 trials with a closed signal. Each trial starts the car 105, 35,
20 or 10 metres from the assisted stop at 16, 21, 28, 32 or 38 m/s on
State College at Katella or on Harbor. Harbor includes a short lane split.
The script sets the approach, clears the initial traffic, resets the trial
distance and sets the clock to 18 seconds. It holds the accelerator through
the game's own 120 Hz steps until speed drops below 0.05 m/s. The gap is
to the assisted target, 2.5 m before the painted line. A moving guard is a
drop from above 0.1 m/s to exactly zero at the assisted target.

Both 40-trial runs passed with no crossings or collisions. The guard
intervened on 20 of 40 trials before and 12 after. No 35 m stop needed the
guard after the change. At 32 m/s, the biggest one-step loss at Katella
fell from 11.751 to 0.158 m/s. At Harbor it fell from 11.751 to 0.159 m/s.

| Start distance | Moving guards before | Moving guards after | Worst loss before, m/s per tick | Worst loss after, m/s per tick |
| --- | ---: | ---: | ---: | ---: |
| 105 m | 0/10 | 0/10 | 0.167 | 0.167 |
| 35 m | 4/10 | 0/10 | 23.308 | 0.175 |
| 20 m | 6/10 | 4/10 | 30.495 | 24.700 |
| 10 m | 10/10 | 8/10 | 34.510 | 32.050 |

With 20 m left at 32 or 38 m/s, or 10 m left at 21 m/s and up, the final
stop is still abrupt. Avoiding it at 38 m/s over 10 m would require more
than 72 m/s² average deceleration. Keeping the guard preserves the signal.

The frozen baseline was `e64bc86` (single-file SHA-256 prefix `784556492b07`).
The isolated stop revision produced `509c3b8ea58d`. Both use the same
headless Chromium SwiftShader harness at 375 × 812, Standard Low in
clear daylight. Timing here is game time. This does not measure phone FPS.

The 24 normal dry and reduced-grip approaches all used tyre braking alone.
The 230 dry phase variations from the prior approach sweep produced identical
CSV before and after, including zero emergency guard uses and a maximum
speed loss of 0.167 m/s in a 120 Hz step. For the after sweep the previous
script had one extra line after the physics step to apply the new limit,
`car.vx = Math.min(car.vx,chase.stopSpeed)`. Both CSV files had SHA-256
prefix `01ff9799939a`. A first version aimed 45 cm short of the guard. That
changed normal stops by a few centimetres, so the final correction targets
15 cm. The Anaheim graph and street chase tests passed. Two test fixture
issues were corrected during setup. Reusing route distance across the 40
isolated trials ended the first batch early. Rewinding a shared signal
clock carried a red light's grace into the next green test.

## Full drives

[Route results](drives.csv) cover both complete challenges. A driver chooses
a fixed lane, slows for traffic, and never swerves around parked vehicles.
It updates steering, throttle and brake every 50 ms. The game handles every
120 Hz step between inputs. These drives start from rest with no placement,
signal or traffic edits. Lane 0 is the inside lane and 2 is the curb lane.

The first 12-drive baseline used the original instrumentation. The three
rightmost columns are blank for that batch. The new instrumentation
separates time near a patrol (same path within 25 m, including red lights)
from time in bust range (within 16 m, past spawn protection and
outside signal grace, regardless of speed). It also samples how long the
meter is rising and its peak value out of three. These figures have 50 ms
sampling resolution. At the moment of a bust the last sample can represent
less than 50 ms of driving.

With seed 7, all 12 drives finished on both builds. Every previously
recorded field matched, including timestamps at each road change. All
eight inside and middle lane runs escaped without collisions. All four
curb-lane runs ended in a bust, two following collisions. The biggest
speed loss in any escape was 0.65 m/s over 50 ms. Six escapes had a
patrol within 25 m. The meter actually rose on two of them and peaked
at 0.947 and 0.785 out of three. It never rose across samples that
started and ended within signal protection.

The additional `--balance` run finished 18 of 18 drives on the revised
build with seed 405 and a 24 m/s target. No protected sample gained meter.
Each difficulty produced four collision-free through-lane escapes and
two curb-lane busts. There was one collision per difficulty, on the
Platinum Triangle curb lane.

| Difficulty | Peak meter in any escape, out of 3 | Time gaining meter across four escapes | Harbor curb bust time |
| --- | ---: | ---: | ---: |
| Easy | 0 | 0 s | 45.00 s |
| Medium | 0.947 | 1.60 s | 45.00 s |
| Extreme | 1.847 | 2.90 s | 17.95 s |

The meter showed a difficulty difference even though the scripted driver
escaped in the same lanes. On Harbor's inside lane the Extreme patrol never
reached 25 m, while in the middle lane it spent 114 seconds that close.
A fixed lane and a single target speed cannot estimate human win rates.
I kept patrol pacing and bust thresholds unchanged pending player tests.

## Vehicle regression controls

The baseline bundle copied the old list of vehicle source files, so a
modern car catalog could lose the comparison column after a
warning about missing founder and progress imports. The first run here
had that warning and was stopped. The test now reads those two files
from the chosen Git revision when present. The original historical base
has neither file. Its Rossini GT performance smoke test passed 30 checks,
with zero failures. Both the pre-seeded comparison and the clean replay
against e64bc86 with the fixed exporter passed 2,984 checks each, with
zero failures.

## Human checks still needed

Test both routes on the phone in cockpit view. Alternate Easy and Extreme
first across drivers to avoid giving one setting all the practice runs.

1. Start in a through lane. Keep the accelerator down approaching a light.
   Record whether the signal cue appears early enough, whether the final
   stop feels abrupt and whether steering stays usable.
2. Let a patrol approach while waiting for green. Check that the bust meter
   stays clear during the stop and for the first five seconds after release.
3. Try the curb lane. Change lanes to avoid parked traffic. For any bust,
   record the street, lane, speed and whether there was an understandable
   chance to recover.
4. Record escapes, collisions and time, then rate perceived pressure and
   fairness separately on a 1–5 scale. Compare first attempts and repeat
   runs separately before changing patrol pace or the bust threshold.

## Reproduce

From top-speed-ultra, save each build outside dist before building again.
Pass the frozen single-file HTML path as GAME and a unique label as TAG.

```sh
npm run build
node tests/street-chase.mjs
node tests/anaheim-graph.mjs
node tests/dynamics.mjs --base=e64bc86
node tests/dynamics.mjs --base=a89d4f0 --cars=rossini-gt --h=0.35 --only=perf
node control/gfx/return-2026-12-13/pursuit/braking.mjs "$GAME"
node tests/anaheim-pursuit.mjs "$GAME" "$TAG" --matrix
node tests/anaheim-pursuit.mjs "$GAME" "$TAG" --balance
```
