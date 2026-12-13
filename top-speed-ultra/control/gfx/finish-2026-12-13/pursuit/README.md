# Anaheim Pursuit • 13 December 2026

## Approaching a changing signal

At 38 m/s on Harbor, a driver lifting off the gas 105 m from a green
light could reach amber just 1.70 m from the stop. The emergency guard
then took 27.723 m/s off the car in one tick. In that trial the signal
cue now appears at 92.69 m instead of 18.95 m. The largest one-tick
loss is 0.158 m/s.

The assist uses the car's filtered longitudinal acceleration to estimate
arrival while the driver is slowing. It assumes no extra speed from
acceleration. The existing signal cue can appear before braking starts.
The preview still looks ahead up to 3.5 s. Only a closed signal can
activate the emergency limit and the five seconds of pull-away protection.

[Before](signals-before.csv) and [after](signals-after.csv) use the built
game in headless Chromium with SwiftShader, 375 × 812, Standard Low,
clear day, Medium difficulty. Single-file SHA-256 prefixes are
`6fca625ac084` at `cd27304` and `55befc3e01a7` on the isolated pursuit branch (change `b42e3a1` here).

Each approach starts 105 m from the assisted target, 2.5 m before the
line. The player coasts or holds 10% or 20% brake at an initial 28, 32
or 38 m/s. A constant-speed arrival would beat amber by 0 to 1 second,
in 0.05 s increments. The test places the car once per approach, sets
the signal clock and isolates the light from traffic and patrols. It
then applies the pedals through the game's 120 Hz steps. A negative
final gap means the driver crossed on green. The cue column records
the simulation's first request for a signal warning. It does not time
the display on a phone.

| Across both streets | Before | After |
| --- | ---: | ---: |
| Approaches | 378 | 378 |
| Abrupt stops at Katella | 6 | 0 |
| Abrupt stops at Harbor | 6 | 0 |
| Worst one-tick drop, m/s | 27.723 | 0.169 |
| Green crossings | 172 | 170 |
| Crossings after green | 0 | 0 |
| Green previews granting signal grace | 0 | 0 |

The baseline failed the new abrupt-stop assertion. All revised approaches
passed. Two borderline greens now result in a stop, one per street at
38 m/s, 10% brake and 0.30 s initial margin. The 208 stops finished
0.416–0.420 m short of the assisted target.

## Limits and controls

The [40 late starts](../../return-2026-12-13/pursuit/emergency-after.csv)
replayed identically on both builds (CSV SHA-256 prefix `0a6f5bb7f94c`).
The guard still intervenes in **12 of 40**, four at 20 m and eight at 10 m.
These cars start inside braking distance with the signal already closed.
A 38 m/s start with 10 m left needs over 72 m/s² of deceleration.
The 21 m/s² emergency limit and the hard line guard remain in place.
There were no crossings or collisions. All 35 m and 105 m starts
stopped without a moving guard.

The 230 full-throttle phase variations also replayed identically
(CSV prefix `01ff9799939a`). The phase script now passes the car's
acceleration to the preview and applies the emergency limit after the
tyre step, as the game does. Both revisions passed the street chase
and Anaheim graph checks, including 24 dry and reduced-grip stops.

## Complete chases

The driver starts from rest, holds a lane and responds to traffic through
the game's normal controls. No positions or clocks change outside the
simulation. Both builds produced identical JSON, including patrol time,
meter readings and road changes. No protected sample gained bust meter.

| Seed and test | Finished | Collision-free escapes | Curb-lane busts | Collisions | JSON SHA-256 prefix |
| --- | ---: | ---: | ---: | ---: | --- |
| 7, two speeds | 12 | 8 | 4 | 2 | `d051bd17376f` |
| 405, three difficulties | 18 | 12 | 6 | 3 | `f8494815a5de` |

Every collision occurred on the Platinum Triangle curb lane. A fixed
lane driver cannot judge how clearly a human can spot the obstruction
or change lanes. Check both streets by hand with the cockpit camera,
including a lift before amber, a near-green crossing, the first five
seconds after green and a curb-lane escape.

## Reproduce

Run the same browser scripts against both frozen HTML files. The baseline
returns a failing assertion after emitting all 378 signal rows. Use the
updated phase script from each source checkout's working directory.

```sh
npm run build
node tests/street-chase.mjs
node tests/anaheim-graph.mjs
node control/gfx/followup-2026-12-13/pacing/approaches.mjs --sweep
node tests/anaheim-signals.mjs "$GAME"
node control/gfx/return-2026-12-13/pursuit/braking.mjs "$GAME"
node tests/anaheim-pursuit.mjs "$GAME" "$TAG" --matrix
node tests/anaheim-pursuit.mjs "$GAME" "$TAG" --balance
```

Set `GAME` to the frozen single-file HTML path and `TAG` to a different
name for each version. Drive JSON goes to `tests/out/followup/`.
