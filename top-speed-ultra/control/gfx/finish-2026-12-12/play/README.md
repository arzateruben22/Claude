# Photo mode, Club and Pursuit

12 December 2026, Pacific time. The frozen baseline was `3a35f99`. Each feature ran separately on I-405 North in headless Chromium with SwiftShader, Standard Low and a 375 × 812 touch viewport. Each sheet keeps the full phone frames at their original dimensions.

## Photo mode and Club

![The original pause menu, its new photo shortcut, camera controls, club card, imported time and ghost on the road](social.webp)

The social build at `c932dbd` kept the six pause controls in place. Back restored the driving camera. The exported photo measured 281 × 609, the run card 1080 × 1350 and the driver card 1080 × 720. Both cards used racing aliases. All 14 measured profile and Club controls were at least 44 px high and 60 px wide.

The GT finished the mile in 44.642 s. The test exported a 4,146-byte file, imported it and raced the visible 1,226-triangle ghost. Restart and Drive again kept the rival. Main menu cleared it. The data checks rejected 14 malformed inputs. Room tests used a simulated service. Native iOS sharing and live multiplayer were outside this check.

Raw captures, `before.log`, `retry.log` and `after-oc-ultra-mile.json` are under `tests/out/finish/social/`.

## Free Drive and Pursuit

![Before and after the clean mile target, roadblock and bust countdown, and end card changes](pursuit.webp)

The Pursuit build at `0eb46d3` showed a lane 2 block 250 m ahead and 0.7 s left to escape. The 112 px heat panel previously needed 114 px. Its new contents fit in 112 px. The 875-point result showed 2 of 3 goals, a ×3 peak combo and the next target.

The HUD comparison used seed 7 and staged the block, countdown and bust. Separate simulations produced mixed results. Seed 7 lasted 89.1 s before and 129.4 s after. Seed 17 reached the 151.3 s test limit before and ended at 44.2 s after. Seed 11 reached the limit both times. These three runs cannot establish typical difficulty.

All 3 highlight tests passed. The isolated survival suite passed 7 of 8 in 402 s. Three new passes scored and a repeat did not. The page-error check failed with `net::ERR_TUNNEL_CONNECTION_FAILED`.

Raw frames and logs are under `tests/out/finish/pursuit/`. See `before-card.log` for the staged HUD, `before.log` and `after.log` for the seeds, and `survival-final.log` for the failure.

## Capture commands

Run from the corresponding isolated game directory. Each frozen directory contains a copy of `dist/` after `npm run build`. The Pursuit regression used the test update at `77509b7`.

```sh
root=/workspace/Claude/top-speed-ultra
export PLAYWRIGHT_BROWSERS_PATH="$root/tests/out/browsers"
proof="$root/tests/out/finish"
before="$proof/before/top-speed-ultra.html"

# Social
flock "$proof/interactive.lock" node tests/out/social/baseline.mjs "$before"
flock "$proof/short.lock" node tests/social.mjs tests/out/social/retry/top-speed-ultra.html after --retry
node tests/social-data.mjs
node tests/club-room.mjs

# Pursuit
flock "$proof/interactive.lock" node tests/out/pursuit/run.mjs "$before" before
CARDS_ONLY=1 flock "$proof/interactive.lock" node tests/out/pursuit/run.mjs "$before" before
flock "$proof/short.lock" node tests/out/pursuit/run.mjs tests/out/pursuit/final/top-speed-ultra.html after
node --experimental-strip-types tests/run-highlights.mjs
GAME_HTML=tests/out/pursuit/final/top-speed-ultra.html npm test -- --only=survival
```

## Combined replay

![Chase view from the 405. Earlier mirror above and final mirror below](mirror.webp)

The desktop mirror now sits next to the 262 px score and heat column. Both images use the same 1280 × 720 I-405 North chase camera with a unit about 35 m behind. The settled rectangle moved from (495, 143) to (780, 10), remaining 230 × 97 px. A prior transient placement at (495, 10) could cover the route sign as the HUD appeared. The corrected placement reserves that column during the fade. See `tests/out/finish/{final,mirror}-mirror.png`.

After integration, the patrol spawn distance moved to the same random number generator as the rest of traffic. With that change, the scripted driver was busted at 45.3 s on seed 7 and 129.5 s on seed 11. Seed 17 ran to the test limit of 151.3 s. Changing the generator changes the sequence of traffic. The seed numbers describe separate reproducible cases within the final build. See `tests/out/finish/pursuit/integrated.log`. The earlier tunnel error disappeared when the web build started loading the fonts locally. The final survival group passed 8/8.
