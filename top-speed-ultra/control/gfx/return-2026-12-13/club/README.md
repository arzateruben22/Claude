# Private Club test · 13 December 2026

## What changed

In a signed local test room the Times panel now offers a player-driven standing mile. The test view draws five travel lanes from server samples on I-405 North. Gas, Brake and steering send controls to the same GT simulation as the existing test driver. The host clocks the finish and keeps the best result. A separate signed viewer can see the result, report it and block the driver. The board labels other drivers separately from the current finish. The ordinary local ghost remains private.

A trusted sign-out on the runner disconnects the active session and invalidates the pending ticket, unfinished drive and previously issued grants. A newer verified admission can still succeed. The cutoff survives a SQLite restart. A safety suspension continues to prevent future admission.

## Reproduction

Use Node 24, Playwright Chromium with SwiftShader and the [private Club instructions](../../../chat/club-rooms.md). Everything runs on loopback with short-lived synthetic accounts. Copy each build before starting the next one.

```sh
VITE_CLUB_ROOMS=true VITE_PUBLIC_BUILD=false VITE_PAYMENTS_LIVE=false npm run build
mkdir -p tests/out/return
cp -r dist tests/out/return/after-private
node tests/club-launch.mjs tests/out/return/after-private/top-speed-ultra.html
node tests/club-signed-browser.mjs tests/out/return/after-private/top-speed-ultra.html
node tests/club-pilot.mjs
npm run build
```

Append `--play` to the launcher command for a desktop session with a four-minute invite. The automatic pilot steers from the visible dot and uses paired browser and host test clocks. The launcher uses the real clock.

## Scope

Only the opt-in test client and signed loopback host changed. In the isolated comparison against `e64bc86` the private HTML grew from 13,566,711 to 13,571,327 bytes. The ordinary builds were byte-identical with SHA-256 `784556492b07c648aaaaf1de6d9c7229286428ed3d10c773dc1f3be1e05ef7b5`. No live issuer, hosted room, identity, paid feature or platform service was connected. Competition remains an instrument test. Human input and a valid physical run cannot be distinguished from automated input here.

## Checks in the isolated worktree

- Before and after, the authority, issuer, room, service, state and mile scripts all passed. The scripted GT drives took 25,408, 28,192 and 32,258 ms in both runs. The six scripts printed 15 PASS lines per run.
- Afterward, `node tests/club-revoke.mjs` passed both checks. `node tests/social-data.mjs` passed its ghost checks. `node tests/club-browser.mjs` passed all four groups, including the default, public, iOS and live-payment exclusions.
- The frozen signed browser check passed before and after. The viewer saw the 25,408 ms result, then suspension removed it. No room activity before joining, saved credential, page error or offsite request appeared. Report and Block were at least 44 px.
- The launcher preflight passed on the frozen private HTML and refused the ordinary HTML. No headed desktop session or real account was used.
- The 375 px paired-clock component pilot drove by touch and keyboard in 25,675 ms. A separate automatic real-clock component retry completed in 25,575 ms. Both times agreed with a second signed viewer. These are two different steering runs. They do not measure phone frame time.
- The first real-time component attempt lost the run. A diagnostic retry timed out waiting for controls after a 524 ms reply. The first real-time full-game pilot stalled and was interrupted after five minutes. An initial paired test also waited for the wrong sample time. The revised pilot waits for the acknowledged steering display and leaves the server's validation rules unchanged. Real network and human driving tests remain open.

Captures are under `tests/out/return/` in the isolated worktree. The component pilot writes `club-component-ready.png`, `club-component-driving.png` and `club-component-finish.png`. The separate real-time check wrote `realtime-driving.png` and `realtime-finish.png`. The frozen menu comparison uses a signed test account at 375 × 812, I-405 North, Low, standard, clear day and light traffic.

The signed viewer captures are `club-before.png` and `club-after.png`. Their empty boards are `club-before-empty.png` and `club-after-empty.png`. The after comparison preceded the final **Other drivers** heading. The component pilot was rerun with the heading and again matched at 25,675 ms.

The full signed HTML pilot then passed all three checks with the final heading at 375 × 812. The automated player used Gas by touch and steered in both directions using the displayed guide. The finish and the second signed viewer agreed at 25,675 ms under paired test clocks.

[Ready](club-ready.png) · [Driving](club-driving.png) · [Finish](club-finish.png)
