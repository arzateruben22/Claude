# Club service checks · December 13, 2026 Pacific

The [room notes](../../../chat/club-rooms.md) cover the local service, grant format, retention and live requirements. No production service was started. All accounts are synthetic, signing keys are generated in memory and all traffic stays on loopback. The phone checks use Playwright headless Chromium with SwiftShader.

## Frozen builds

| Web artifact | Bytes | Private panel, endpoint and fixture |
| --- | ---: | --- |
| PR #12 at `2fdea01` | 13,547,002 | Absent |
| Explicit private tests | 13,556,514 | Present |
| Standard web rebuild | 13,547,002 | Absent |

The standard web artifact matched the frozen comparison byte for byte. See [all three SHA-256 digests](artifacts.json). Vite reported its large-chunk warning on both builds.

## Scope

The [baseline](baseline.txt) passed ten existing check groups on a synthetic service that offered no authenticated room. Even after adding signatures and durable storage the host had [no timed race](mile-before.txt). The signed variant now accepts neither a preassigned score nor a local record. Only a test driver connected to a private server can exercise the new timed input protocol. The public game is still offline.

- Thirteen invalid credential cases were refused. Two simultaneous attempts to consume the same signed admission produced one ticket. A valid signature could not override a roster denial or room invitation. An expiring grant cut off its active session and unopened ticket.
- The SQLite test stopped and restarted the host multiple times. Friends, blocks, deduplicated cases, mutes and suspensions survived. Active sessions and tickets did not. Three different reporters caused a 24-hour mute. Evidence cleanup at 90 days and report cleanup at 365 days left a suspension enforceable. The test checked the ledger file for raw credentials, member UUIDs and invite codes.
- Three automated drives on the mapped I-405 North used the GT's game physics with dry grip on an empty road. The server accepted small batches of controls. The clock was advanced by the test runner for repeatable timing. At full, 70% and 50% throttle the mile took 25.408, 28.192 and 32.258 s. The slower repeat left the best intact. A wall or lane departure, input without elapsed time, duplicate ticks, expired batches, scores and ghost data earned no result. This proves the server computed a physically valid drive. It cannot distinguish a bot from a human.
- The issuer test used an injected authentication provider and a separate trusted policy decision. It rejected anonymous, expired and unavailable sign-ins. A writable age field could not override the policy. A test policy expired nine seconds after admission and the room immediately stopped accepting the viewer's requests.

## Results

The [nine test scripts](checks.txt) passed all 22 check groups with zero failures. At 375 × 812 px the private game's Times panel displayed the result and let the viewer report it. The entry disappeared after a moderator suspended the driver. Both the Report and Block controls measured at least 44 × 44 px. No browser errors or external HTTP requests were observed. The provider and room ran locally. No iPhone, live provider, public leaderboard or production deployment was tested.

| Before the test drive | After the server verified the mile |
| --- | --- |
| ![Empty standings](signed-before.png) | ![Verified GT result and report controls](signed-after.png) |

The paired screenshots use the same frozen private game and day setting. They show an empty board and a completed drive in that build. The original server's missing signed and timed APIs are recorded separately in the baseline files. The phone test writes `tests/out/followup/signed-before.png` and `tests/out/followup/signed-after.png`.

## Reproduction

Use Node 24, project dependencies and Playwright Chromium. Keep the original `npm run build` output in `tests/out/followup/base.html` before running these commands. The original comparison was frozen at `2fdea01`.

```sh
mkdir -p tests/out/followup/private tests/out/followup/off
VITE_CLUB_ROOMS=true VITE_PUBLIC_BUILD=false VITE_PAYMENTS_LIVE=false npm run build
cp -R dist/. tests/out/followup/private
npm run build
cp -R dist/. tests/out/followup/off
node control/gfx/completion-2026-12-12/rooms/artifacts.mjs tests/out/followup/base.html tests/out/followup/private/top-speed-ultra.html tests/out/followup/off/top-speed-ultra.html
node tests/club-room.mjs
node tests/social-data.mjs
node tests/club-service.mjs
node tests/club-issuer.mjs
node tests/club-authority.mjs
node tests/club-state.mjs
node tests/club-mile.mjs
node tests/club-signed-browser.mjs tests/out/followup/private/top-speed-ultra.html
node tests/club-browser.mjs
```
