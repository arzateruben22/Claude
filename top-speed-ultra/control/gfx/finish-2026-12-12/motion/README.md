# Footwork at Vega & Vinnie’s and Lot 57

12 December 2026, Pacific time. Isolated builds of `3a35f99` and `codex/polish-motion` show Jordy at matching times and camera angles.

![Paired frames of three dances and a walking turn](motion.png)

At 30 and 60 fps, supporting shoes held still through all three dances. The two-step alternates 7.5 cm lifts.

Shorter steps on turns at a 1.4 m/s walk reduced peak vertical hip speed from 3.25 to 1.94 m/s across seven characters. Jordy’s 95th-percentile foot position difference between frame rates grew from 35.3 to 39 cm.

At 42 m, Ultra’s 30 Hz walking poses cut the worst backward ankle jump from 22.09 to 2.08 cm at 60 fps. High keeps its previous rates. A Node benchmark measured about 1.7 µs of extra CPU time per active dancer. Phone frame time remains unverified.

## Checks

| Checks passed | Before | After |
| --- | --- | --- |
| Dances | 0/42 | 42/42 |
| Walking turns | 9/14 | 14/14 |
| Distant walkers | 6/10 | 10/10 |
| 1,000 Lot 57 walks | 4/4 | 4/4 |
| 89 sports bar seats | 3/3 | 3/3 |

Build, type check and sports bar simulation (32/32) passed. We stopped the broader baseline crowd run after seven passes. Closing Chromium caused ten failures. Seat tests cover reachability. Seated feet can still hang above the floor.

## Reproduction

Run from `top-speed-ultra/` with headless Chromium and SwiftShader. Save each revision’s studio separately for comparison.

```sh
npm run build
mkdir -p tests/out/finish/motion
cp -r dist tests/out/finish/motion/game
S=control/gfx/onfoot-animation-2026-12-07/scripts
STUDIO_OUT="$PWD/tests/out/studio" npx vite build --config "$S/vite.studio.config.ts"
sed "s|executablePath: '/opt/pw-browsers/chromium', ||" "$S/shoot-studio.mjs" > tests/out/capture.mjs
node tests/out/capture.mjs --studio=tests/out/studio --out=tests/out/frames \
  --fps=60,30 --only=sway,twostep,armpump,turnwalk
node tests/onfoot-motion.mjs tests/out/studio
node tests/onfoot-walkers.mjs
npx vite build --config src/onfoot/vite.config.ts
npx vite build --config src/onfoot/vite.sportsbar.config.ts
node tests/onfoot.mjs --only=walks
node tests/sportsbar.mjs --only=seats
node tests/sportsbar-sim.mjs
```

Raw evidence under `tests/out/finish/motion/` includes `before/`, `dance/`, `turn/` and `rates-browser.log`.
