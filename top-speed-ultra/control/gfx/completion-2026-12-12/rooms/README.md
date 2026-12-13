# Lot 57 private test room · 12 December 2026 Pacific

The regular game still shows “Coming soon”. A separate, explicitly enabled test build can connect two isolated Club panels to a temporary loopback service. All accounts, invites, parking spots and standing-mile results are synthetic. No live service was contacted or deployed.

## What changed

The baseline at `3ed4b80` had the disabled Club transport boundary and simulated tests. The opt-in client now supports private admission, a nearby roster, mutual friend requests, preset phrases and test standings. Reports and blocks are available beside every person shown. The runner can review a report by case ID. Suspension revokes the subject's outstanding ticket and active session.

## Reproduction

Use Node 24 and headless Playwright Chromium with `--use-angle=swiftshader`. Keep each build in its own folder because `npm run build` clears `dist/`.

```sh
mkdir -p tests/out/second
VITE_CLUB_ROOMS=true VITE_PUBLIC_BUILD=false VITE_PAYMENTS_LIVE=false npm run build
cp -r dist tests/out/second/test
npm run build
cp -r dist tests/out/second/off
node control/gfx/completion-2026-12-12/rooms/artifacts.mjs tests/out/completion/base/top-speed-ultra.html tests/out/second/test/top-speed-ultra.html tests/out/second/off/top-speed-ultra.html
node tests/club-room.mjs
node tests/social-data.mjs
node tests/club-service.mjs
node tests/club-browser.mjs
```

Both builds passed TypeScript and produced the single-file game. Both emitted Vite's existing large-chunk warning. The [frozen artifact record](artifacts.json) contains the SHA-256 digests. The default build grew by 11 bytes.

| Frozen single-file game | Bytes | Local control, route, invite and lazy chunk |
| --- | ---: | --- |
| Baseline | 13,525,451 | Absent |
| Private test | 13,534,974 | Present |
| Default after | 13,525,462 | Absent |

The [test output](results.txt) contains all ten passing check groups from the four targeted scripts. The first screenshot attempt exceeded a 15-second timeout under concurrent load. The completed run used a 90-second component timeout and retained every assertion.

| Check | Result |
| --- | --- |
| Simulated transport and ghost data | Both passed before and after. Fourteen malformed ghosts were rejected. |
| Private HTTP service | Four groups passed. The checks cover one-use tickets, admission, session expiry, a 16-person cap, server-owned aliases and scores, a 20 m text boundary, blocks, reconnects and case review. |
| Phone UI | Four groups passed. The default, public, iOS and live-payment variants leave the room hidden. The opt-in test used two isolated contexts with 375 × 812 viewports. Visible room controls in the captured states measured at least 44 × 44 CSS pixels. |

## Phone proof

These are captures of the actual Club component and its styles in isolation, with a test driver profile. The 3D scene stayed unloaded. The screenshots were saved under `tests/out/second/` and copied here for review.

| Default | Private room | Request |
| --- | --- | --- |
| ![Offline](panel-off.png) | ![Drivers](panel-drivers.png) | ![Request](panel-request.png) |
| Friends | Nearby phrase | Test standings |
| ![Friends](panel-friends.png) | ![Chat](panel-chat.png) | ![Standings](panel-times.png) |

## Limits

The server uses in-memory test accounts with assigned age eligibility, a private review queue and preverified test times. It does not authenticate real people or adjudicate real runs. Positions are three virtual parking spots. Closing the server discards fixture data. A production service would require separate authorization and the work listed in [the room notes](../../../chat/club-rooms.md). There was no whole-game multiplayer session, hardware performance measurement, voice or public release.
