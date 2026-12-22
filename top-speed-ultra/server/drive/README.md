# Free Drive · private room tests

The normal game has no import of `src/net/online/` and never contacts a room. Its Online control remains unavailable. Pursuit, single-player physics, progression and chat are independent of these tests.

## Boundaries

The owner-only Worker in [../rooms](../rooms/README.md) verifies the account through Supabase and checks age, social permissions, the configured origin and the private allowlist. The client receives a short-lived ticket. The server keeps the account ID private and sends an opaque ID and a fixed driver label to peers. There is no voice, editable plate, handle or chat field. Do not put credentials in the web build, its URL, screenshots or test results.

The room code is an invitation. A room holds at most eight accounts including the host. The Worker limits the current private trial to the owner's allowlist. Silent cars stop being drawn after three seconds. Closing a socket reserves the seat for five minutes. A returning player supplies the same invitation and signs in again. Explicit leave is separate. A player can block or report another car. A host can also remove it. The server enforces visibility in both directions.

The client sends ten poses a second. Every attempted pose counts toward the rolling 15 per second limit. Motion has a two-second budget and a capped individual step. The server accepts each car's own limit plus a 10% downhill margin. Nose heading and direction of travel are separate. A jump adds bounded lift to the road height. Anaheim's height is shared on the wire and eased through each ramp. A reset must match the road near the last accepted pose or a baked terminal and rejoin pair. The server returns that last pose after a refusal. Five consecutive refusals disconnect the peer.

## Local checks

From the game directory, run `npm run build`, then `npm test -- --only=online-free-drive`. Node 24, Playwright Chromium and the local PGlite fixture are used. The group covers client and server checks, the actual road graph, migration replay, the Worker with a simulated socket and account service, a controlled interpolation test, and two independent game pages. The real-page test injects its private adapter into the test browser only. It writes day and night images in `tests/out/online-drive-pages/`.

Use `DRIVE_GAME_ROOT=/absolute/path/to/another/top-speed-ultra node --test tests/online-roads.mjs` to verify a pending street change without merging it. Run `node server/rooms/bake.mjs` from this directory to rebuild the ignored, attributed atlas when the streets change. The road data comes from the game's existing OpenStreetMap and Overture sources. The binary stays out of the game and version control.

Run `npx tsc --noEmit` here and `npm run check` after installing the pinned development dependencies in `server/rooms`. Compare two frozen single-file builds using `node tests/online-solo.mjs before.html after.html`. The comparison fails if a public game byte changes. The simulated connection is a reproducible lab input. No physical device, carrier, production host or moderation staffing is implied.
