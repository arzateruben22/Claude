# Thumb input and motion

A second finger could steal the first one's steering or pedal and release it on lift. Now each control tracks its own pointer. The regression sends a 35 px right drag, adds and releases a second touch, reverses the first by 14 px, tests the brake and slide, then cancels. Steering should read +0.50, then −0.20. Both were zero on the earlier build. A separate Chromium touch injection tested simultaneous half steering and gas, then pause. Both released. The controls stay in the same place.

![The Free Drive controls on the two 375 px builds](controls.webp)

## Driving

All 2,984 dynamics checks passed in both runs. Across 50 performance rows, 0–60 and 0–100 times, quarter mile times and top speeds matched exactly. The new ABS settings ease off the rear a little less and use a small part of the available front braking when the rear starts sliding. All 72 unassisted simulation measurements in the comparison have identical aggregate results.

| Braking test | Earlier | Revised |
| --- | ---: | ---: |
| 360 cases, mean peak slip | 8.479° | 8.447° |
| 360 cases, mean speed shed | 11.483 m/s | 11.494 m/s |
| Six cars at 40 m/s, peak slip | 10.129° | 9.975° |
| Same six, mean speed shed | 12.544 m/s | 12.573 m/s |
| Same six, mean rotation | 0.411 rad | 0.405 rad |

[Before](braking-before.json) · [After](braking-after.json). Each test applies steering for half a second, then keeps steering while braking for a second. The six-car case uses Handling 0.35 and 80% steering. A stronger front bias bought extra braking, but with up to 9.8% less rotation. The selected setting trades 1.4% in that case.

## Cockpit

![Same GT load and camera, before and after](cockpit.webp)

Starting the impact phase at the centre matters most on the smaller hits. Each cell shows the largest frame-to-frame movement in millimetres, before → after. The scrape uses 40% strength. The road vibration is measured at 90 m/s on Ultra.

| Camera | 30 Hz | 60 Hz | 120 Hz |
| --- | ---: | ---: | ---: |
| Full impact | 24.33 → 22.66 | 15.96 → 13.76 | 8.61 → 7.29 |
| Scrape | 8.73 → 7.83 | 8.93 → 5.15 | 10.41 → 2.82 |
| Road vibration | 3.46 → 2.88 | 1.95 → 1.50 | 1.84 → 0.81 |

[Before](motion-before.json) · [After](motion-after.json). The static images show the same daytime I-405 North GT pose. They also include the separate cockpit art changes. The motion numbers come from successive live camera positions.

Run with the current measurement scripts against each frozen game. Save the dynamics bundle before changing revisions.

```sh
z=tests/out/completion
tag=base  # repeat for the later build
node tests/dynamics.mjs
cp tests/out/dynamics.bundle.mjs "$z/$tag/"
node control/gfx/completion-2026-12-12/braking.mjs "$z/$tag/dynamics.bundle.mjs"
node control/gfx/driver-motion-2026-12-12/measure.mjs "$z/$tag/top-speed-ultra.html" "$z/$tag"
GAME_HTML="$z/$tag/top-speed-ultra.html" npm test -- --only=phone '--check=two fingers on|phone handbrake'
```
