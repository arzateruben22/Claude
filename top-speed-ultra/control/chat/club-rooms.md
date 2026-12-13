# Private Club testing

The shipped Club tab runs offline and retains “Coming soon”. A driver card uses fixed palettes. An exported ghost holds only decimetres from the start, lateral offset, elapsed milliseconds and a format identifier. Loading one cannot replace the owner's best or write any score to a server.

## Local test boundary

The private harness runs in one process on `127.0.0.1` with an ephemeral port. It exercises the Club UI and `ChatTransport` seam with synthetic accounts and local HTTP. It has no public endpoint, store integration, deployment step or voice path. No platform username, GPS position, address book, email or device ID enters the room.

- The test client is lazy and requires `VITE_CLUB_ROOMS=true`. Public, iOS and live-payment builds exclude it. Even in an opt-in build, the panel requires a loopback page. A private invite and a tap are required before the first room request.
- The test runner gives each browser context a synthetic credential in memory. The fixture separately checks the account, age eligibility, suspension and invitation on the server. An accepted join yields a one-use ticket valid for 60 seconds. Exchanging it opens a 16-person private room. Leaving closes the session. A replacement login removes the prior session, and idle sessions expire after 30 seconds.
- The server owns aliases and room membership. The panel offers three virtual parking spots. Only nearby drivers receive one of five preset phrases, subject to the game's filter and throttle. The server checks the 20 m range both when queued and on delivery. The client verifies proximity again.
- Friends require mutual requests. Either side may remove the relationship. The only shared 405 mile times come from server-provisioned verified fixtures. No route accepts a local run, replay or score. The driver list, friend requests, friends, phrases and times all offer report and block.
- A different opaque subject ID is issued to each viewer session. The server resolves it privately for moderation. Reports are deduplicated in a local review queue. The runner can dismiss a case or suspend its subject by case ID. Suspension revokes both outstanding tickets and active sessions. No client route offers case review. Blocking removes friendship and excludes both sides from presence, text and standings across reconnects. All fixture data is in memory and disappears on server shutdown.

## Checks

Use Node 24, installed project dependencies and the Playwright Chromium build.

- Run `node tests/club-room.mjs` for simulated transport checks and `node tests/social-data.mjs` for the offline ghost format.
- Run `node tests/club-service.mjs` to exercise the private HTTP service, admission, throttling, reconnects, refusal, room cap and moderation with independent clients.
- Run `node tests/club-browser.mjs` for the real Club component at 375 px in two isolated headless Chromium contexts with SwiftShader. This renders the menu without starting the 3D engine. Results go under `tests/out/second/`.
- For an optional whole-game pass, build with `VITE_CLUB_ROOMS=true npm run build`, copy dist aside and pass the frozen `top-speed-ultra.html` path to `node tests/club-browser.mjs`. A regular `npm run build` restores the offline artifact. Each build clears dist.

## Before any live trial

The room interface follows the separate `claude/top-speed-ultra-servers-tl35ze` branch at `d301871`. That branch was read only. The loopback adapter uses polling and synthetic fixtures. A live trial still requires owner authorization, an authenticated identity and age provider, durable account and moderation storage, an actual report review process, verified run adjudication, authoritative venue movement and deployment review. No public multiplayer service is connected.
