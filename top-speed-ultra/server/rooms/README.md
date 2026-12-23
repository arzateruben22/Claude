# OC Ultra room tests

Private test code only. Nothing has been deployed. The ordinary game and the shared preview continue to say “coming soon” and open no room connection. Keep payments sandboxed.

[The December 9 design](../../PROJECT_OC_MULTIPLAYER.md) uses Cloudflare Durable Objects for room authority and Supabase for accounts and moderation. The [December 21 review](../../codex-prompts/pr-fixes-2026-12-21.md) limits driving to invite codes and eight total seats. Neither rooms nor the bar fixture send positions through Supabase.

## How it holds 100 players

- **One object per room** (`DriveObject`, named by its invite code). Eight players' messages stay inside it, so rooms never slow each other down and one crash touches one room.
- **One small directory** (`DirectoryObject`). It hands out seats and codes, keeps one seat per account and the total. Players' messages never reach it: a joining player costs it two calls and an open room one report every ten seconds. At 128 players in 16 rooms the test counts at most 7 calls a minute per room.
- **Seats cannot leak.** Each room reports its whole list of seats. A room that says nothing for 55 seconds loses them. A ticket nobody used gives its seat back after 60 seconds, or 30 seconds after its socket came if the account service is slow. Asking again renews it, five times in ten minutes at most, so nobody holds a friend's seat by asking. A driver the host removed gets no seat in that room again: the directory knows it too. A sleeping room that stops answering loses its seat to the next request; a room that was awake is waited for, 55 seconds at most. If the directory loses everything, the rooms' next reports rebuild it.
- **Restarts.** A room stores who sat where, removals and in-room blocks, never a position. Its players come back with the same invite within five minutes. Driving goes on if the directory is down; only joining stops.
- **Empty rooms sleep.** With nobody driving, the timer stops, an alarm is set, and the room wipes itself when the five minutes are over.

## Local checks

From the game folder, use Node 24 and install the game's dependencies. Install the pinned Wrangler and type packages from this folder's lockfile for local Worker tests.

```sh
npm ci --prefix server/rooms
node server/rooms/bake.mjs
npx tsc --noEmit -p server/rooms/tsconfig.json
node --test tests/online-worker.mjs tests/online-directory.mjs tests/online-capacity.mjs tests/online-server.mjs tests/online-client.mjs tests/online-roads.mjs
node tests/online-workerd.mjs 32 18    # Cloudflare's own runtime on this machine: 32 players for 18 seconds, then a crash and a restart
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
2. Supabase Auth supplies the account ID. The server requires an account the access step lets in, a trusted `ultra_policy.age_band` of 13 or 18, social permission and no active ban. Missing policy, database failures and unknown origins deny entry. The bar fixture's older profile answer has no authority in Free Drive.
3. The Worker returns a single-use opaque ticket lasting 60 seconds and the expected WebSocket URL. The account session never appears in that URL. At `/drive/ws`, the directory consumes the ticket, the Worker rechecks policy and standing and loads blocks, and the room itself takes the socket. A roster carries temporary IDs, host status and fixed labels such as “Driver 2”. There is no driving chat or voice.
4. The server checks every accepted movement against the baked road network and car rules in [server/drive](../drive/README.md). A refused position can include the last valid pose for recovery. Five consecutive invalid updates disconnect. The receiver sees only unblocked peers. A disconnected driver's seat and invite survive for five minutes, through a restart too, with a fresh relay ID on reconnect. Explicit leave releases the seat.
5. `block` hides both drivers from one another on the server. `report` records only a preset reason and the server-resolved target, without chat lines or positions. Only the host can `remove` a driver from the invite. A persistence error is reported to the client. An in-room block still takes effect immediately.

## Owner trial prerequisites

The approved project, account sign-in, dedicated HTTPS test address and device check are still required. Only the owner should configure the services. Keep all identifiers and credentials in service secrets. Keep the general preview, app and store out of this trial.

- Apply the Supabase schema in numeric order through [0011_rooms.sql](../supabase/migrations/0011_rooms.sql). It adds locked-down blocks, reports, bans and bar invite uses, with no Realtime dependency. Use a trusted account policy for each approved test account.
- Configure the Worker's `SUPABASE_URL`, `SUPABASE_SERVICE_KEY`, `SUPABASE_ANON_KEY` and `ALLOWED_ORIGINS`. Driving requires the exact test origin. A wildcard alone grants no access.
- `ONLINE_ACCESS` is a secret. Not set, it is `off` and denies entry. See the settings below. The owner's list is the `DRIVE_OWNER_ACCOUNTS` secret, at most two comma-separated Supabase account IDs. Every deploy drops all players once. In Cloudflare's build settings the production branch is the game's own, and watch paths (`top-speed-ultra/server/*`, `src/net/*`, `src/data/*`) keep other changes from deploying. A road that moves in `src/game` code alone needs a build started by hand. Keep `ULTRA_OFF` in sync with the account service. Including `social` closes online at every step.
- If the optional `MOD` KV binding is present, a nonempty `drive-off` value also shuts down every room. Rooms learn of it within ten seconds, subject to KV propagation. KV read errors fail closed. This does not promise immediate global revocation.
- Before expanding access, verify two signed-in owner phones, reconnect, penalties, blocking, reporting, removal, the kill switch, data use, frame time and battery. Verify cosmetic entitlements, privacy disclosures, retention and moderation with the owner before any broader test. No production payment, multiplayer or device-performance claim follows from local tests.

## Settings

All but `ONLINE_ACCESS` and `ONLINE_COUNTS_KEY` are plain settings in [wrangler.toml](wrangler.toml), not code. Those two are secrets. A deploy keeps secrets and overwrites plain settings, so the owner's "off" outlives every deploy. A test refuses an access step in the file. A missing or misspelled value lets nobody in or keeps the smaller number.

| Setting | Now | What it does |
| --- | --- | --- |
| `ONLINE_ACCESS` | not set, so `off` | Who may join: `off`, `owner` (the secret list), `testers` (plus rows in `room_testers`), `everyone` (13+ and signed in). Age, the social setting and bans are checked at every step. |
| `ONLINE_CAP` | `128` | Players online at once. The next one reads "Online is full right now. Try again in a few minutes." and keeps driving solo. The most it accepts is 1000. |
| `ONLINE_IDLE_MIN` | `5` | Minutes a parked car keeps its seat (1 to 30). |
| `ROOM_TUNE` | `race` | Paid cars run their race tune beside others. `unleashed` lets them run free, and the room says so. |
| `ONLINE_COUNTS_KEY` | not set | A secret of at least 24 characters that opens the counts page. Without it there is no page. |

## The owner's counts

`/drive/counts` asks for the key and shows players now, today's peak, rooms, joins, players turned away because online was full, errors and the month's estimated cost. It holds counts only, no accounts, for the last two weeks. It says when to raise the ceiling: over 70% full on three days in a week, or players turned away two days running.

## What it costs

Prices: Cloudflare $5 a month with 1 million requests and 400,000 GB-seconds in it, then $0.15 a million requests and $12.50 a million GB-seconds; 20 incoming messages count as one request, outgoing ones are free; Supabase Pro $25 with 100,000 monthly players. **Found by web search on December 21, 2026. Check them again before launch and before every step up.** Use, measured in the load run: 9.24 messages a second from each driver, one GB-second for every 7.8 seconds of an open room, one report a room every ten seconds, 4 calls a join (one join every ten minutes assumed). [cost.ts](../drive/cost.ts) does the sums. Dollars a month, both services together:

| Players at once | 3 h a day, 8 in a room | 3 h, 4 in a room | 3 h, 2 in a room | 24 h, 8 | 24 h, 4 | 24 h, 2 |
| --- | --- | --- | --- | --- | --- | --- |
| 100 | $35 | $41 | $54 | $103 | $154 | $260 |
| 128 (the ceiling) | $37 | $45 | $62 | $121 | $188 | $324 |
| 300 | $52 | $72 | $112 | $246 | $403 | $721 |
| 1,000 | $115 | $181 | $314 | $744 | $1,274 | $2,335 |

**How full the rooms are matters more than how many people play.** An open room costs the same with two in it as with eight. With two to a room, room time is nine tenths of Cloudflare's bill. The dearest month the ceiling of 128 allows is everybody alone in a room of their own, day and night: about $600. That is not realistic, because a player alone is sent back to solo after ten minutes and has to open another room. The counts page shows the 24-hour figure for two to a room. If pairs turn out to be the rule, limit the number of rooms or fill them; neither exists today.

Outside these figures: Worker requests from people turned away at the door, storage writes (513 in the three-minute run with 128 players and three restarts), and Supabase use beyond its plan. Cloudflare has no setting here that stops spending, so the owner should also set a billing alert.

Spending is held down by: 8 players a room, the ceiling, 30 join requests and 30 sockets a minute per address (shared by everyone on one Wi-Fi), 6 joins a minute and 4 new rooms in ten minutes per account, 15 positions and 30 messages a second per player (past that the socket closes for a minute), 512 bytes a message, parked players sent back to solo, a player left alone in a room sent back to solo, and sleeping rooms.

## The load run

[tests/online-load.mjs](../../tests/online-load.mjs) drives cars on the game's real roads: speeds up to each car's race tune, lane changes, braking, walls. Lines have 15 to 110 ms of delay each way, jitter, up to 3% lost packets sent again in order, and holds of up to 2.5 seconds. A join rush opens it and 40 more knock on a full house. Drivers drop out, go silent, come back, leave and are replaced, about once in 200 seconds each. One room restarts, then the directory, then every room at once. An honest message refused fails the run.

Last run on December 22, 2026, 4 PM Pacific, on a busy four-core machine. The room and directory code under Node, three minutes of play each:

| | 128 | 300 | 500 | 1,000 |
| --- | --- | --- | --- | --- |
| Rooms | 16 | 38 | 63 | 125 |
| Messages sent in | 174,296 | 407,198 | 672,726 | 1,297,895 |
| Honest messages refused | 0 | 0 | 0 | 0 |
| Positions passed on, of those due | 1,091,583, all | 2,524,802, all | 4,153,322, all | 7,949,732, all |
| One room's work for each tenth of a second: median, 99th percentile | 0.15, 8.9 ms | 0.17, 6.3 ms | 0.17, 2.0 ms | 0.16, 1.4 ms |
| One directory call: median, 99th percentile | 0.04, 7.4 ms | 0.05, 2.8 ms | 0.06, 0.9 ms | 0.09, 1.5 ms |
| Memory for each room under Node, beside about 50 MB for the shared road map | 0.44 MB | 0.40 MB | 0.40 MB | 0.41 MB |
| Phone to phone, nearly all of it the assumed lines: median, 95th percentile | 182, 505 ms | 181, 509 ms | 184, 514 ms | 183, 511 ms |
| Billed: messages, awake seconds, directory and room calls | 120,005, 2,019, 1,710 | 282,035, 4,650, 3,972 | 459,058, 7,477, 6,482 | 823,604, 13,924, 12,546 |

The billed figures leave out up to a minute before the restarts: a crash loses counts that were not stored yet. The cost table uses rates, not these sums. After everyone left, no seat, stored room or running clock remained in any run.

Cloudflare's own runtime on this machine, in real time:

- **128 players in 16 rooms, 3.0 minutes: 222,508 messages in, 1,426,920 passed on, none refused.** The room added 1.2 ms at the median, 6.5 ms at the 95th percentile and 32 ms at the 99th. It took 19 ms of processor time a room each second, and 17.5 objects were billed as awake (16 rooms and the directory). The runtime was then killed: all 127 seats held at that moment came back and every driver had joined again after 26 seconds.
- **Memory here: 198 MB with one room and the map, 435 MB with 16 full rooms, so 14.8 MB for each room more.** That is far above the 0.4 MB under Node, and the two do not measure the same thing. This is the whole local process: the runtime itself, eight open sockets a room with their buffers, storage, and memory not yet cleaned up. Node's figure is only what the room's own code holds after a clean-up. An object on Cloudflare may use 128 MB. How much of the 14.8 it would really hold there is not known.
- **300 players (an earlier run the same day, before the last fixes; not repeated): none refused, but the wait grew to 0.6 seconds at the median.** Here every room shares one process and one thread, on a machine others were using. Cloudflare runs objects on many machines, so this is a limit of the test, and also the reason it proves nothing about delay above 128.
- **500 players (the same earlier run): failed here.** The wait reached 1.2 seconds at the median and 2.9 at the 95th percentile, 95 joins got an error, and 1,071 messages were refused, because messages that late break the rules on rate and distance and the three-second limit. The likely cause is that same single process, already waiting at 300; that was not proven. **So 500 and 1,000 rest on the Node runs alone.** It also shows what an overloaded server does: it puts honest drivers out. Before a step above 300, a test on Cloudflare itself is needed. 1,000 was not tried here.

What this does not prove: Cloudflare's own machines and network, real phones, real mobile lines, or a room shared between cities. Under Node, storage and sockets are stand-ins, and sending to a phone costs nothing.

## Growing: when, what it costs, what to change

Look at the counts page once a week. **Go up a step when the day's most at once passes 70% of the ceiling on three days in a week, or anybody is turned away because it was full two days running.** The page says so itself. Go down again the same way when a month's cost is more than it is worth.

| Step | Trigger | Change | A month, full 3 hours a day (8 to 2 in a room) |
| --- | --- | --- | --- |
| Now: 128 | | `ONLINE_CAP = "128"` | $37 to $62 |
| 300 | more than 89 at once on 3 days in 7, or refusals 2 days running | `ONLINE_CAP = "300"` | $52 to $112 |
| 1,000 | more than 210 at once on 3 days in 7, or refusals 2 days running | `ONLINE_CAP = "1000"` | $115 to $314 |
| More | more than 700 at once on 3 days in 7 | code and a new load run: `TESTED_CAP` in [directory.ts](../drive/directory.ts) | not worked out |

For each step, in this order:

1. Look up both price pages and put any change in `PRICE` in [cost.ts](../drive/cost.ts).
2. Run `node --expose-gc tests/online-load.mjs --steps=<the new number>`. It has to say PASS.
   Above 128, measure on Cloudflare itself first: the memory of one full room (128 MB is the most an object may use, the map takes about 50 of it under Node) and the wait a room adds.
   Above 300, also run the load against a test copy on Cloudflare. The tool cannot do that yet.
3. Change `ONLINE_CAP` in [wrangler.toml](wrangler.toml), deploy, and read "Room for" on the counts page. The dashboard can change it at once too, but the next deploy puts the file's number back, so change both.
4. Raise the billing alert to twice the month expected.

**A deploy or a settings change restarts every room.** Everybody is cut off once and joins again with the same code within five minutes. Pick a quiet hour.

Cloudflare's plan stays the same at every step: Workers Paid grows with use. Supabase Pro stays the same up to 100,000 different players a month. Look at its usage page at 70,000. Schools and shops share one address: if "turned away for another reason" climbs while the room for players does not, the limit of 30 joins and 30 sockets a minute per address in `[[ratelimits]]` and in [gate.ts](src/gate.ts) is the first thing to look at.

## Moderation and privacy

Review `room_reports` within 24 hours. Use `room_bans` for account bans. A ban with an end that cannot be read, `infinity` included, holds.

**Everybody driving is asked about again every three minutes**: the access step's list, age, the social setting, bans, and blocks made elsewhere. It takes three or four questions a room, whoever is in it. Somebody who may no longer drive is put out and loses the seat. If the account service does not answer, people keep driving and the room asks every minute. After a quarter of an hour without an answer it lets them all go. Joining needs an answer at once.

One account can report another once a day, and make 20 reports a day. Leaving and coming back changes nothing. About one player the owner gets at most one alert mail in six hours; every report is in the table. Reports and blocks identify accounts only on the server. The owner may configure a report alert through the Worker's private mail settings. Reports remain in the database if mail is unavailable. The bar fixture alone can attach up to 20 recent lines from the server's filtered chat history. Run `public.rooms_prune()` for the documented 90-day line and one-year report retention windows.

No public moderation dashboard, paid-item verification, live provider verification or hosted two-phone run is included here. The room does not check that a player owns the paid car or paint they show. With the race tune a false claim changes looks only.
