# OC Ultra room tests

Private test code only. Nothing has been deployed. The ordinary game and the shared preview continue to say “coming soon” and open no room connection. Keep payments sandboxed.

[The December 9 design](../../PROJECT_OC_MULTIPLAYER.md) uses Cloudflare Durable Objects for room authority and Supabase for accounts and moderation. The [December 21 review](../../codex-prompts/pr-fixes-2026-12-21.md) limits the driving trial to invite codes, eight total seats and the owner's own phones. A single Durable Object coordinates these private invitations so an account can hold just one seat. The original bar fixture keeps its own object per room. Neither sends positions through Supabase.

## Local checks

From the game folder, use Node 24 and install the game's dependencies. Install the pinned Wrangler and type packages from this folder's lockfile for local Worker tests.

```sh
npm ci --prefix server/rooms
node server/rooms/bake.mjs
npx tsc --noEmit -p server/rooms/tsconfig.json
node --test tests/online-worker.mjs tests/online-server.mjs tests/online-client.mjs tests/online-roads.mjs
```

Wrangler runs the bake before bundling. It reads the game's street and freeway data, including Overture and OpenStreetMap attribution. The generated `data/roads.ocmap` stays outside Git and the player build. The bake compares all coordinates, road widths, taper profiles, rejoin targets, lots and metadata after decoding. Rebuild it when the roads change. The Worker test exercises the actual request handlers and room authority with local substitutes for Supabase, Cloudflare's sockets and a straight test road. The road test uses the game map.

The earlier Vega & Vinnie's experiment runs on loopback only. Its bar page is a dedicated test fixture, separate from the shipped UI. Its server-only check is `node tests/online.mjs --only=wire`. For both the socket and browser checks run

```sh
npx vite build --config src/onfoot/vite.sportsbar.config.ts
npx vite build --config tests/room-fixture.vite.ts
node tests/online.mjs
```

## Private Free Drive protocol

1. A test client sends a Supabase Bearer session in the Authorization header of `POST /drive/join`. An empty object requests a new invite. A six-character `code` requests an existing one. A request body cannot set the account, age, permissions, region, host or a peer name.
2. Supabase Auth supplies the account ID. The server requires an allowlisted account, a trusted `ultra_policy.age_band` of 13 or 18, social permission and no active ban. Missing policy, database failures and unknown origins deny entry. The bar fixture's older profile answer has no authority in Free Drive.
3. The Worker returns a single-use opaque ticket lasting 60 seconds and the expected WebSocket URL. The account session never appears in that URL. At `/drive/ws`, the authority consumes the ticket, rechecks policy and standing, loads blocks, then validates the invitation. A roster carries temporary IDs, host status and fixed labels such as “Driver 2”. There is no driving chat or voice.
4. The server checks every accepted movement against the baked road network and car rules in [server/drive](../drive/README.md). A refused position can include the last valid pose for recovery. Five consecutive invalid updates disconnect. The receiver sees only unblocked peers. A disconnected driver's seat and invite survive for five minutes in the running authority, with a fresh relay ID on reconnect. Explicit leave releases the seat. Restarts or deployments can end this in-memory trial.
5. `block` hides both drivers from one another on the server. `report` records only a preset reason and the server-resolved target, without chat lines or positions. Only the host can `remove` a driver from the invite. A persistence error is reported to the client. An in-room block still takes effect immediately.

## Owner trial prerequisites

The approved project, account sign-in, dedicated HTTPS test address and device check are still required. Only the owner should configure the services. Keep all identifiers and credentials in service secrets. Keep the general preview, app and store out of this trial.

- Apply the Supabase schema in numeric order through [0008_rooms.sql](../supabase/migrations/0008_rooms.sql). It adds locked-down blocks, reports, bans and bar invite uses, with no Realtime dependency. Use a trusted account policy for each approved test account.
- Configure the Worker's `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY` and `ALLOWED_ORIGINS`. Driving requires the exact test origin. A wildcard alone grants no access.
- The default `DRIVE_TEST=off` denies entry. The private setting requires `owner-only` and a separate `DRIVE_OWNER_ACCOUNTS` secret containing at most two comma-separated Supabase account IDs. There is no public setting. Keep `ULTRA_OFF` in sync with the account service. Including `social` disables the trial.
- If the optional `MOD` KV binding is present, a nonempty `drive-off` value also shuts down the private rooms. Active objects check it every ten seconds, subject to KV propagation. KV read errors fail closed. This does not promise immediate global revocation.
- Before expanding access, verify two signed-in owner phones, reconnect, penalties, blocking, reporting, removal, the kill switch, data use, frame time and battery. Verify cosmetic entitlements, privacy disclosures, retention and moderation with the owner before any broader test. No production payment, multiplayer or device-performance claim follows from local tests.

## Moderation and privacy

Review `room_reports` within 24 hours. Use `room_bans` for account bans. Reports and blocks identify accounts only on the server. The owner may configure a report alert through the Worker's private mail settings. Reports remain in the database if mail is unavailable. The bar fixture alone can attach up to 20 recent lines from the server's filtered chat history. Run `public.rooms_prune()` for the documented 90-day line and one-year report retention windows.

No public moderation dashboard, paid-item verification, live provider verification or hosted two-phone run is included here.
