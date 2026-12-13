# Anaheim street chases

From Pursuit, tap the starting road, then either Platinum Triangle (1 km) or Harbor Blvd (1.6 km). The button starts that challenge immediately. Drive again repeats the challenge, and Main menu leaves the saved freeway or exit intact.

One Coast Patrol car follows the directed street graph. Heat raises its cruising speed from 16 to 20 m/s and its bust threshold from 5 to 9 mph. The meter only fills within 16 m on the same street link. Brake assist responds to amber and red. A queue within 90 m of the stop line gets a breather that lasts five seconds into green. A late arrival that cannot stop in time is held at the line. There are no city roadblocks or pickups.

The route ends on covering the indicated distance, being busted or crashing. A race tune stays a race tune, including on a replay. The challenge does not submit to the local board or Fastest Minute, and does not award story jobs. The ordinary mileage and active driving rules still apply.

## Checks

- `npm run build` passed. Vite reported its existing large chunk warning.
- `node tests/street-chase.mjs` passed with the production street graph and traffic models. Both starts left 60 m for the initial tail, which held a 6.001 m gap behind a stopped player. Turning at Katella after a red light exposed a 0.505 m jump at the end of a short curve. Sampling the full final segment reduced the largest step to 0.138 m at 120 Hz. Checks also cover signal grace, blocked spawn lanes, camera direction, short links and removing a stale patrol.
- `node tests/anaheim-graph.mjs` passed. All three menu starts reached the ten checked corridors. Over 90 seconds the local traffic made 11 turns, 5 red-light stops and 5 restarts, with 10 parked vehicles.
- With the accelerator held, starting 35 m before the Katella stopping point at 12, 16 and 21 m/s, the car stopped 0.416–0.418 m short without the emergency guard and drove away on green. At 32 m/s that distance was too short for tyre braking alone and the guard stopped the car at the line. Such late stops can feel abrupt.
- The graph route search is capped at 64 queued turns per decision. If no legal intercept is nearby, the patrol continues along the straightest permitted road. It cannot teleport beside the player. A tight sequence of very short streets can delay a replacement.

## Reproduce

Run from the game folder with a frozen copy of each single-file build. The captures use the phone viewport at 375 × 812, DPR 1, Low quality, standard style, clear daylight and headless Chromium with SwiftShader.

```sh
node tests/street-chase.mjs
node tests/anaheim-graph.mjs
node control/gfx/completion-2026-12-12/pursuit/measure.mjs path/to/frozen/top-speed-ultra.html before
node control/gfx/completion-2026-12-12/pursuit/measure.mjs dist/top-speed-ultra.html after
```

## Phone evidence

The matching `tests/out/second/before-picker.png` and `after-picker.png` show the same Pursuit start panel on a 375 px phone. The frozen build offered zero street chases. The new picker offers two, both 63 px tall. Street drives were previously available in Free Drive only.

- `after-platinum.png` and `after-harbor.png` show the two new goals in the cockpit. At four seconds each had one patrol in a total of 32 vehicles.
- `after-signal.png` shows the stop at Katella. With the accelerator held at 16 m/s from 35 m away, the car stopped 0.417 m short of the guard line and accelerated to 12.056 m/s after green. The bust meter stayed empty.
- `after-result.png` shows an unattended Harbor start ending in a bust at 9.50 seconds, with zero collisions. Drive again repeated Harbor and kept I-405 North as the saved freeway.
- `after-escape.png` checks the finish card by placing the replay one metre from its goal and driving the last metre. Its clock reflects the synthetic finish. No full human playthrough was measured.
- The stored run list, Fastest Minute and personal best keys were unchanged after each result. Starting a normal Pursuit with a saved Harbor location selected the I-405 North freeway.

## Freeway balance

On I-405 North, each run starts on the second lane at 30 m/s and asks the built-in test driver for 52 m/s for up to 150 seconds. The simulation uses 120 Hz steps and a fixed traffic seed. Near and block columns count one-second samples with a unit closer than 25 m or a roadblock ahead. Heat rises every 30 seconds. These are automated comparisons, with no adjustment to freeway heat or handling.

| Seed | Seconds in heat 1 / 2 / 3 / 4 / 5 | Time (s) | Near | Block | Passes | Score | Outcome |
|---|---|---:|---:|---:|---:|---:|---|
| 23 | 30 / 30 / 30 / 10.14 / 0 | 100.14 | 37 | 20 | 23 | 7494 | Busted |
| 29 | 30 / 30 / 30 / 30 / 29.05 | 149.05 | 65 | 30 | 23 | 8024 | Crashed into a patrol car |
| 31 | 30 / 30 / 30 / 30 / 10.16 | 130.16 | 30 | 29 | 27 | 8807 | Busted |
| 37 | 30 / 13.32 / 0 / 0 / 0 | 43.32 | 9 | 14 | 9 | 1860 | Busted |
| 41 | 30 / 30 / 30 / 30 / 30 | 150 | 45 | 18 | 35 | 13213 | 150 s limit |
| 43 | 30 / 30 / 6.62 / 0 / 0 | 66.62 | 16 | 8 | 15 | 4715 | Busted |
| 23 | 30 / 30 / 30 / 11.43 / 0 | 101.43 | 38 | 21 | 23 | 7567 | Busted |

Across the six distinct seeds, the median duration was 115.15 seconds. The range was 43.32–150 seconds. The second seed 23 run varied from the first. The traffic seed alone did not determine every outcome. Both browser sessions reported zero page errors.
