# Free Drive session experiment

This is a private, in-process fixture. The game continues to show Online as coming soon. There is no listening socket, player-facing switch, service credential, new account record or deployment step. The game entry point has no dependency on the experiment.

## Reproduce

From the game root with Node 24, the project dependencies and headless Chromium installed, run `npm test -- --only=online-free-drive`. To run the pieces separately, use

```sh
node --test tests/online-client.mjs tests/online-server.mjs tests/online-roads.mjs
node tests/online-clients.mjs
```

For an independent solo comparison, run `node tests/online-solo.mjs before.html after.html` with the two frozen single-file builds. It checks byte equality first, then samples the same Pursuit checkpoint with 12 controlled simulation frames. Compare this to the regular phone check, which samples after a wall-clock delay.

The browser check runs two isolated clients. One creates a room, the second joins with the returned six-character code. The clock advances in 25 ms steps for ten seconds. A snapshot spends 75 ms in each direction through the authority. The harness drops five of each driver's 100 relays on distinct schedules. It compares the other car's actual instance matrix against the road position **now** at every step after first delivery. It also issues real WebGL draws at 250 ms intervals. This measures constant-speed tracking on a straight section of CA-91 West with symmetric latency. It cannot predict cellular jitter or cornering accuracy.

## Boundaries

* `DriveHub` starts disabled. Only the trusted harness can enable it. `setEnabled(false)` erases every room, pose and rate window. The adapter closes the clients. An authenticated principal is injected per browser, with an opaque account ID and eligibility decisions. No sender can provide someone else's ID in a snapshot. No birthdays, names, personal plates, contacts, text or voice. The server requires a known 13+ band and social access. Chat is disabled for everyone.
* Only an ephemeral peer ID is relayed. Eight seats include the host. A code grants no eligibility by itself. Joining is metered, appearances are fixed for the visit, and peers expire after three seconds. The server checks the 10 Hz limit **before** map work, uses its own elapsed time for speed and movement bounds, and checks the pavement and deck along each move.
* The offline `bake-roads.mjs` step imports the same road network, elevation data, temporary turns and parking footprints as the game. The resulting index carries the source attribution. Keep the ODbL notices with derivatives. The runtime validator uses only the server copy. Never use a client-provided map. The tests build in memory without checking in a second map.
* `src/net/online/` samples position, heading, speed, car ID, paint, a game-format plate and cast ID. The receiver interpolates consecutive estimates and limits extrapolation to 450 ms. Its seven noncolliding ghosts share the game's lightweight coupe geometry with distinct paint and appearance metadata. The plate goes through the existing filter. No vehicle changes, names or unfiltered messages are selectable in the fixture.
* The map uses the canonical Anaheim street elevation. A future drive adapter must reconcile per-exit vertical offsets with that datum at the seam. A live system would also need a trusted identity and age-policy integration, transport limits before JSON decoding, room ownership across workers, revocation, moderation and device testing. No live service is authorized here.
