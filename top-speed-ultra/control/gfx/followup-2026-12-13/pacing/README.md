# Anaheim Pursuit, 13 December 2026

The signal assist now follows a named road through short lane splits and looks
at the next two lights. If the light will turn amber before arrival within
3.5 seconds, the car can start using the brakes on green. The prediction alone
cannot stop the car at the line or grant immunity. The guard still belongs to
the current approach, and the five seconds to get a queue moving remain.

The first patrol now starts at 10 m/s, 60 m behind on both tested starts. It
can close a large gap up to 4 m/s faster, tapering back to its heat pace from
80 to 30 m behind. A replacement keeps the previous spawn speed rule. No
car tune, bust threshold, patrol count or freeway behavior changed.

## Braking distances

[approach.csv](approach.csv) compares the production physics and signal code
with the accelerator held from 105 m back. It covers South State College at
Katella and the split before Harbor's 28 m approach. Each has two starting
phases, five dry speeds (18, 24, 28, 32 and 38 m/s) and a reduced grip pass
at 32 m/s. [sweep.csv](sweep.csv) repeats the dry cases with the clock
starting every 0.25 seconds from 9 to 14.5 seconds. This second set includes
green crossings and overlaps the first. It ends at the first crossing or
after 13 seconds, whichever comes first.

| Measure | Before | After |
| --- | ---: | ---: |
| Moving interventions by the emergency guard in 24 approaches | 17 | 0 |
| Largest loss in one 120 Hz step, m/s | 44.881 | 0.167 |
| First braking distance at 32 m/s, clock 12 s, dry Katella | 27.67 m | 103.66 m |
| First braking distance at 32 m/s, clock 12 s, dry Harbor | 27.62 m | 103.66 m |
| Moving guard interventions in the 230 phase variations | 98 | 0 |
| Largest loss per step in those variations, m/s | 49.824 | 0.167 |

All 24 approaches stopped 0.306–0.420 m short of the assisted target after
the change. An artificially late start at 32 m/s just 35 m from an already
red light still triggers the guard once. Braking at tyre grip cannot absorb
that speed in 35 m. The original 12, 16 and 21 m/s short approaches still
stop freely. The test holds the line through red and restarts on green.

## Following a complete route

[drives.csv](drives.csv) records 12 scripted drives per frozen browser build.
The driver steers toward a through lane, slows for traffic, and uses only
steering, throttle and brake requests at 20 Hz during the run. The game
simulates the six 120 Hz steps between requests. No warps, forced cruising,
manual changes to traffic, or changes to the score. The fixed driver does
not switch lanes to get around parked cars.

| Measure | Original | Signal assist | Assist and patrol |
| --- | ---: | ---: | ---: |
| Escapes with zero collisions | 8 | 8 | 8 |
| Busts in the curb lane | 4 | 4 | 4 |
| Collisions during those busts | 2 | 2 | 2 |
| Escapes with a patrol within 25 m on the same path | 4 | 4 | 6 |
| Largest loss over 50 ms during any escape, m/s | 32.56 | 0.65 | 0.65 |
| Time within 25 m on the inside lane at 24 m/s, Platinum Triangle | 0 s | 0 s | 9.3 s |
| Time within 25 m on the inside lane at 24 m/s, Harbor Blvd | 0 s | 0 s | 5.9 s |

The two 24 m/s Platinum and Harbor inside-lane escapes took 78.65 and
82.33 seconds after tuning, versus 66.62 and 81.27 before. On the Harbor
middle lane, the 24 m/s patrol time within 25 m fell from 97.4 to 69.4
seconds. Close time includes red light grace. It measures proximity. It cannot show
how long the player risked a bust. An exploratory faster closing rate led
to a hard stop at Harbor in the standalone simulator, so the final change
caps the extra speed and reduces it near the driver.

The runs use one fixed seed and lane requests 0 through 2 at target speeds
24 and 37 m/s. In the CSV, time, slow travel below 1 m/s, signal grace
(`waited`) and proximity (`pressure`) are seconds. Distance and the
minimum physical gap are metres. Peak speed and speed loss are m/s. The
minimum physical gap can include a car on another path. The cold-start
test places a stopped player on each route and the patrol stops 6.000 m
away in both. The Katella turn stays below the 0.25 m per step motion
limit at 0.152 m.

## Menu to result, 375 px

The separate menu check drives the inside lane at a 37 m/s target. It
starts each challenge through the location picker with one patrol and the
player stationary. The cockpit captures are at four seconds on each build,
60.8 m into Platinum Triangle and 61.4 m into Harbor Blvd. Result captures
show the actual finish of each drive. The simulation advances between
screenshots without rendering each frame. These runs do not measure FPS.

| Route | Before time | After time | Worst speed loss over 50 ms, before | After |
| --- | ---: | ---: | ---: | ---: |
| Platinum Triangle | 75.67 s | 75.66 s | 32.56 m/s | 0.65 m/s |
| Harbor Blvd | 84.36 s | 86.02 s | 22.58 m/s | 0.65 m/s |

Both builds escaped both routes without collisions. All four result cards
said unranked. The personal records and the saved I-405 North start stayed
unchanged. The baseline command exited 1 at the new smooth braking assertion
after recording both runs. The final command passed both routes, with no
page errors. All three 12-drive batches completed and passed.

The test writes the raw files to `tests/out/followup/`. Use the same names
with `before` and `after` to compare the captures and logs.

- `{before,after}-{platinum,harbor}-{start,finish}.png`
- `{before,after}-chases.json`
- `{before,assist,after}-matrix.json`

## Repeating the measurements

Run from `top-speed-ultra/`. Keep each build outside `dist` before starting
the next. Run the comparison scripts against the frozen HTML files and the
approach script from each source revision. The comparison scripts can be
called from the new checkout with the old checkout as the working directory.
The browser uses headless Chromium with SwiftShader, 375 × 812 CSS pixels,
Standard Low, clear daylight, Medium difficulty, cockpit camera.

```sh
npm run build
mkdir -p tests/out/followup/pace
cp -R dist/. tests/out/followup/pace/
node tests/street-chase.mjs
node tests/anaheim-graph.mjs
node control/gfx/followup-2026-12-13/pacing/approaches.mjs
node control/gfx/followup-2026-12-13/pacing/approaches.mjs --sweep
node tests/anaheim-pursuit.mjs tests/out/followup/pace/top-speed-ultra.html after --matrix
node tests/anaheim-pursuit.mjs tests/out/followup/pace/top-speed-ultra.html after
```

The builds passed. The original source used revision 2fdea01, the signal
build used 2594a3a and the final isolated build used a0a4f84. Their
`top-speed-ultra.html` SHA-256 prefixes were `9cbab9d7a554`, `e9394deed340`
and `b65b5df3cf40`. The street chase and graph checks passed on the
finished code. The approach comparisons use the production source modules
bundled in Node, with only StreetChase changed between the two revisions.
The route runs use the frozen HTML.

These are repeatable scripted tests. Human drivers still need to judge
pedal feel, difficulty and readability on real phones. Try each route
from a cold start, hold on red, leave the queue on green, and try switching
around the curbside obstruction. Compare both an escape and a bust.
