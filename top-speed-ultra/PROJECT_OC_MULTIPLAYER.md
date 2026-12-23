# Project OC · private rooms and the December 9 design

## December 21 · built for 100 at once, still closed

One object per room, one small directory that holds one seat per account and the total, a ceiling of 128 that is a setting (at most 1,000), sleeping empty rooms, an owner-only counts page and access in four steps. Everything stays off by default and nothing is deployed. The settings, limits and costs are in [server/rooms/README.md](server/rooms/README.md), the plan in [owner-refs/briefs/online-100-2026-12-21.md](owner-refs/briefs/online-100-2026-12-21.md). Paid cars run their race tune in a room.

## December 21 · owner test only

The December 9 hosting decision stands. Cloudflare handles positions and Supabase handles identity and moderation records. This branch carries the local venue fixture and a separate private Free Drive adapter. No public control connects to them. No service is deployed.

For this test, the [Free Drive limits](server/drive/README.md) take precedence over the larger area plan below. Eight seats include the host. A six-character invite and an authenticated private account are required. Drivers have fixed labels. The owner-only test has no chat, voice, public matching, passenger seats, competitive results or store rewards. Its road heights, transient car messages, report and block rules are independent of the local sports bar fixture.

The older measurements and the 60-driver design below describe the December 9 proposal and local trial. They are not measurements of this branch. The database file now follows the account, showcase and case-policy migrations at `0011_rooms.sql`. The earlier Supabase Realtime driving experiment is excluded. A separate test address, owner-controlled accounts, private cross-device checks, a moderation process and privacy review remain prerequisites for wider access.

## December 9 · original design and local trial

The owner, 2026-12-09 ~11:00 AM PT: "Now how do I make this playable on a live server". This is the design.
**Nothing here is bought or deployed.** Multiplayer is still roadmap only (`CLAUDE.md`, honest claims) and the game
still says so. The owner approved the eight decisions in section 10 ("Approve all"); slice 1 is built and passes
its checks against a room server run on this machine (section 11). It goes on the internet only when the owner has
opened the hosting accounts; the steps are in `server/rooms/README.md`.

Read with: `PROJECT_OC_CHAT.md` (the `ChatTransport` seam and the on-device test), `server/README.md` (the store's
Supabase accounts), `src/onfoot/venues/sportsbar/steady.ts` (`crowdTarget`), `PROJECT_OC_APP_STORE.md`.

## The recommendation in short

- **Room server: Cloudflare Durable Objects, one object per room.** About $5 a month for a friends test, about $10 to
  $25 at 100 players at once, about $90 to $100 at 1,000. No machine to patch, and it costs nearly nothing when nobody
  is on.
- **Accounts stay on Supabase** (the store's magic-link sign-in). Supabase also holds blocks, reports, bans and invite
  codes. Supabase Realtime is **not** used for positions: its price is per message and it cannot check anything.
- **No guest play online.** Offline stays account-free, as today.
- **Slice 1** is text chat and other players' avatars in Vega & Vinnie's, friends only, by invite code.
- The online test build must be **hosted on a real web address**, not the claude.ai preview link (section 9).

## 1. Hosting

### The three options

| | Supabase Realtime | Colyseus on Fly.io | Cloudflare Durable Objects |
| --- | --- | --- | --- |
| What it is | Broadcast channels: clients talk to each other through Supabase | A Node room server we run on rented machines | Our room code, run by Cloudflare, one small instance per room |
| Server-side checks (caps, speed, blocks, filter) | **None.** Every client trusts every other. A changed client can teleport, skip the filter and ignore a block | Yes | Yes |
| What we operate | Nothing | Machines, deploys, scaling, a Redis once there is more than one machine | Nothing (deploy with one command) |
| Idle cost | $0 on Free (the project pauses after a week idle) or $25 Pro | The machines run all month | $5 minimum; an empty room sleeps and costs nothing |
| Data out to players | In the message price | $0.02 per GB | Free |
| Fits our code | A third transport style | Its own schema and room classes | Plain TypeScript with `fetch` and Web Crypto, the same style as `server/supabase/functions/`; `proximity.ts`, `filter.ts` and `steady.ts` run in it unchanged |
| Voice later | Separate vendor | Separate vendor | Cloudflare Realtime (SFU and TURN) on the same account |

### Cost at 10 / 100 / 1,000 players at once

Estimates, not quotes. The usage assumed: the peak number of players is online for the equivalent of 6 hours every
day (648,000 seconds a month); each player sends 10 small messages a second while moving; rooms hold 25 to 45.
Accounts are extra and the same in every column: Supabase Free $0 for the friends test, Pro $25 a month once public.

| Players at once | Supabase Realtime (4 messages a second, sent to everyone in the room) | Colyseus on Fly.io | Cloudflare Durable Objects |
| --- | --- | --- | --- |
| 10 (one room) | About $80 to $660 a month: 26 to 259 million messages against 5 million included on Pro, $2.50 per million after. Free's 2 million would last one 10-player room about 80 minutes to 14 hours a month | About $5: one 256 MB machine ($2.19) and an IPv4 address | **$5** (the plan's minimum; usage inside what it includes) |
| 100 (about 5 rooms) | Not workable: about 10,000 messages a second against a ceiling of 2,500, and thousands of dollars | About $11: one 1 GB machine, about 130 GB out | **About $10 to $25**: $5, about $5 of messages, up to $12.50 of room time |
| 1,000 (about 40 rooms) | Not workable | About $85 to $110: four machines, a Redis, about 1,300 GB out | **About $90 to $100**: $5, about $49 of messages, about $38 of room time |

The Supabase range is wide because I could not confirm whether a message delivered to nine players counts once or
ten times; either way it is the dearest option at every size. How the Cloudflare figures are made: incoming messages
are billed as one request per 20 (first million requests included, then $0.15 per million); outgoing messages are
free; a busy room is billed for the time it is awake (128 MB, 400,000 GB-seconds included, then $12.50 per million).

Prices were checked by web search on 2026-12-09, from results quoting the vendors' pages, not by reading the pages
whole. Fly's 512 MB price differed between two copies of its page ($3.89 and $4.39). **Check each again before
paying**: [Cloudflare Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing),
[Supabase Realtime pricing](https://supabase.com/docs/guides/realtime/pricing) and
[limits](https://supabase.com/docs/guides/realtime/limits), [Fly.io pricing](https://fly.io/docs/about/pricing/).

### Why Durable Objects

1. **A 13+ game with strangers needs a server that checks.** Blocks, the filter, caps and rate limits cannot be left
   to each player's own browser. That rules out Supabase Realtime for anything past the people the owner knows by
   name, and its message price rules it out even for them.
2. **One object per room is exactly our shape.** A room is a small single-threaded program with its own memory: the
   seat map, who is where, who blocked whom. No locks and no shared database on the hot path.
3. **Nothing to run.** Colyseus is a good framework and costs about the same, but someone has to keep machines
   patched, deployed and scaled. This project has one owner and agents.
4. **It can be tested here without an account.** Cloudflare's local runner (`wrangler dev`) runs the same code on this
   machine, so the suite's new `online` group needs no deployment.

What it costs us: Cloudflare-specific room code (kept behind our own small `Room` class so the rules are plain
TypeScript and only the socket handling is Cloudflare's), and a soft limit of roughly 1,000 messages a second per
room, which the caps below stay well under.

## 2. Rooms

| Room | Id | Cap (players) | Notes |
| --- | --- | --- | --- |
| Vega & Vinnie's | `venue:vv:<instance>` | **45** public; **16** for the friends test | 45 = 60 − 15, so players plus guests never pass 60 (the owner's capacity) |
| Lot 57 | `venue:lot57:<instance>` | To be set from its own capacity when it is built for online | Same rules as V&V |
| Free Drive | `drive:<area>:<instance>` | **60** per area | About seven areas, each a cluster of interchanges (for example Anaheim: the 5, 57, 91 and 22). Exact borders are drawn from `oc-network.json` in slice 2 |
| Friends | any of the above with `<instance>` = the invite code | as above | Slice 1 uses only these |

- **Caps are enforced on the server.** A join past the cap is refused with "room full"; public rooms then open the
  next instance. The client never decides.
- **NPC count.** The room sends `{ players, guests: crowdTarget(players) }` whenever someone joins or leaves. The
  server imports the same `steady.ts`, so the rule has one source. Each client keeps its own crowd at that target.
- **Free Drive borders.** Areas overlap by 1 km. A car inside an overlap is in both rooms, so nobody vanishes at a
  border. "Near" is still the nearest 8 within 250 m.
- **The clock.** A venue room runs on the server's Pacific time, so everyone sees the same hour and the same
  open or closed state.

**An honest limit in slice 1.** Guests are simulated on each player's own device, so two friends see the same number
of guests but not the same guests in the same seats. Players' seats are real and shared: when a player takes a seat,
any guest sitting there on your screen gets up. Making every guest identical on every screen needs the crowd
simulation to run from a shared seed and clock; that is its own piece of work after slice 1.

## 3. What syncs, and how often

| Field | On foot | Driving | Sent |
| --- | --- | --- | --- |
| Position (x, z; y driving) | yes | yes | 10 times a second while moving; once a second when still |
| Heading | yes | yes | with position |
| Speed | no (the server works it out) | yes | with position |
| Movement state (idle, walk, sit, dance) | yes | — | on change |
| Seat id | yes | — | on change; the server grants or refuses it |
| Character id | yes | — | at join; on change |
| Car id and paint | — | yes | at join; on change |
| Emote (wave, cheer, toast, laugh) | yes | wave | on use; at most one a second |
| Speech bubble / text line | yes | yes | on send; filtered and rate-limited on the server |
| Handle | yes | yes | at join |

- **Server to client:** one bundled update 10 times a second, holding only what changed and only who you can see.
- **Interpolation on foot:** other players are drawn 150 ms in the past, between two known positions, so walking is
  smooth. If updates stop, the avatar carries on for at most 250 ms, then stands still, then fades out at 3 s (the
  existing `DROP_MS`).
- **Interpolation driving:** the existing dead reckoning in `remoteCars.ts` (position plus speed along the heading),
  with the error eased out over 200 ms instead of snapping. At 90 mph a car is drawn about 6 m behind where it is.
- **Other players' cars do not collide with yours** in slice 2. With 100 to 200 ms between phones, a crash decided
  by the network would feel unfair. They are solid to look at and pass through.
- **Who is "near":**
  - In a venue, everyone in the room is drawn (each takes a guest's place, so the drawing cost does not grow). Text
    and bubbles reach players within **20 m**.
  - Driving, the nearest 8 within 250 m on the server's validated positions, as in `proximity.ts`. Same carriageway
    is preferred when more than 8 are in range.
- **Format:** JSON in slice 1 (at most 16 friends). A compact binary record (about 20 bytes a player) before public
  rooms.
- **Speed Survival and Pursuit stay offline.** Scores stay local, so nothing online is worth cheating for yet.

### How it fits the code that exists

`OnlineTransport` implements `ChatTransport` (`src/net/transport.ts`) over one WebSocket; `chat.ts` swaps it in for
`LocalTransport` as designed. `Presence` gains optional on-foot fields (`kind`, `ch`, `seat`, `anim`, `emote`,
`paint`), and the transport gains three events: `room` (players, guests, cap), `correction` (the server moved you
back) and `closed` (kicked, banned, full, signed out). `LocalTransport` carries the same fields, so the two-tab test
keeps working offline and the suite's `chat` group still passes.

## 4. Accounts

- **Sign-in:** the store's Supabase magic link (`src/store/account.ts`). No new password system.
- **Ticket:** the game sends its Supabase session to our Worker (`POST /join`, in a header, never in a URL). The
  Worker checks the session with Supabase, checks 13+, bans and the invite code, and returns a ticket that lasts 60
  seconds and works once. The WebSocket opens with that ticket.
- **What other players see:** a handle and a random id made for that room visit. Never an email, never the account
  id, never an IP address. The server keeps the account id on its side for blocks, reports and bans.
- **One connection per account.** A second sign-in replaces the first.
- **Guest play: no, not online.** Three reasons: a block or a ban must stick to someone; the 13+ answer lives on the
  account; Apple expects us to be able to remove an abusive user. Offline play still needs no account.
- **Handles:** 2 to 16 letters or numbers, checked by the filter on the server, unique is not required.
- **Account deletion** in the game (Apple requires it once the app has sign-in): deletes the Supabase user and,
  through the tables' cascade, the profile, blocks and invite uses. Reports about other people are kept.
- **Invite codes** use the `invite_codes` table that already exists (service role only). The owner makes a code;
  it has a use limit and an expiry.

## 5. Safety for 13+

What Apple's guideline 1.2 asks of an app with user content, and where each lands:

| Apple asks for | Here |
| --- | --- |
| A way to filter objectionable material | The server runs `filter.ts` on every line before delivery |
| A way to report | Report on any player, from their tag or the Nearby list |
| A way to block abusive users | Block, enforced on the server in both directions |
| Published contact information | The support page (`ios-app/pages/support.html`), linked from the chat's rules screen |
| Action on reports | The moderation queue; the owner reviews within 24 hours |

- **Text filter on the server.** The same `filter.ts`: links, emails, handles and phone numbers removed; threats and
  the hate list block the whole line at every level; 120 characters. Each reader still picks 1 to 10 (default 6),
  but online the server masks at **level 4 at least**, so the strongest swearing never reaches someone who has not
  told us they are an adult. (Decision 4.)
- **The hate-term list** is loaded on the server from a maintained open list, kept in the server's storage and not
  in the game's files. Reported lines can also be scored by a moderation service to sort the queue; lines are not
  sent to a third party otherwise. (Decision 4.)
- **Rate limits, all on the server:** text a burst of 3 then one every 2 s; emotes one a second; position messages
  dropped past 15 a second and the connection closed at 30; 6 joins a minute per account; messages over 512 bytes
  refused.
- **Block, both ways.** Stored in a `blocks` table. Once either player blocks the other, the server sends neither
  one's text, bubbles, emotes or avatar to the other. It is not a courtesy notice the other client could ignore.
- **Report.** The client sends who and why. The **server** attaches that player's last 20 lines from its own short
  memory, so a report cannot be faked. It goes into a `reports` table and emails the owner.
- **Moderation queue.** In slice 1 it is the `reports` table in the Supabase dashboard, with a `bans` table the
  Worker checks at every join (mute, kick, ban for a time or for good). Three different reporters in 24 hours mute a
  player's text until reviewed. A proper moderator page comes before public rooms.
- **First use:** a short rules screen to accept (be decent; no contact details; zero tolerance for hate, threats and
  sexual content; how to block and report).
- **Chat is not stored.** Lines pass through and are forgotten after 5 minutes, except those attached to a report
  (kept 90 days).
- **Voice: later, off by default, push-to-talk, adults only** (the owner's earlier 18+ question, decision 5), through
  an SFU so no player's IP address reaches another, never recorded. The mesh in `voice.ts` stays a same-device test.
- **Under 13:** no online play at all. The age answer is self-declared, which is weak; the design does not pretend
  otherwise.

## 6. Anti-cheat basics

- **Server time.** The server stamps every event. A client's own clock is used only to smooth its movement.
- **On foot:** speed no more than the game's run speed plus 25 %, measured over a second; the position must be on the
  venue's walkable floor (the server holds the venue's walk grid); a seat must be free and within 1.5 m. A bad move is
  refused and the client is moved back.
- **Driving:** speed no more than the car's own top speed plus 10 % (`cars.ts`); the distance moved must match the
  speed; the position must be within 30 m of a road in the network.
- **Cosmetics.** A car, paint or character that must be owned is checked against the account's entitlements at join;
  if not owned, others see the default.
- **Strikes.** Five refused moves in a minute closes the connection; repeat offenders go to the moderation queue.
- **What this is not.** It keeps other players' screens sane. It is not proof against a determined cheat, and it
  does not need to be until something online is scored. Online leaderboards are a separate, later design.

## 7. Privacy

**What would newly leave the device, only for players who choose Online:**

| Data | Where it goes | Kept |
| --- | --- | --- |
| Email (sign-in) | Supabase, Resend (the sign-in email) | Until the account is deleted |
| Account id, handle, 13+ flag | Supabase; Cloudflare while connected | Until the account is deleted |
| Position in the game, character, car, seat | Cloudflare (the room) | Not stored; gone when you leave |
| Chat lines | Cloudflare (the room) | 5 minutes in memory; 90 days if attached to a report |
| Blocks, reports, bans, invite code used | Supabase | Blocks until removed; reports and bans 1 year |
| IP address | Cloudflare sees it, as any web host does | Not stored by us |

Position means where your character is in the game. The game never asks for the phone's location.

**Privacy policy (`ios-app/pages/privacy.html` and the web one):** a new "Online play" section with the table above,
the companies involved (Supabase, Cloudflare, Resend; a voice provider later), how to delete the account, that chat
is not recorded, that under-13s cannot play online, and a contact for parents. A lawyer reads it before public rooms.

**App Store privacy label** (`ios-app/store/privacy-label.md`), which changes from "Data Not Collected" the day the
app build offers Online:

| Category | Type | Use | Linked to the user | Tracking |
| --- | --- | --- | --- | --- |
| Contact Info | Email Address | App Functionality | Yes | No |
| Identifiers | User ID | App Functionality | Yes | No |
| User Content | Gameplay Content; Other User Content (reported chat lines) | App Functionality | Yes | No |
| Audio Data (slice 3 only) | Only if voice is ever stored; live voice that is not recorded is not "collected" | — | — | No |

Also for the app: account deletion in the app, the rules screen, and review notes with a test account and invite code
so Apple's reviewer can get into a room. Chat may raise the age-rating answers (`ios-app/store/age-rating.md`); to be
checked against Apple's current questionnaire then.

## 8. Honest labels until it ships

| When | What the game says |
| --- | --- |
| Now, and until slice 1's proof passes | Unchanged: "Online: coming soon: live servers", not selectable. The app build hides Online. The roadmap says "Roadmap only" |
| Slice 1 passing, friends testing | Only in the test build, only after an invite code: "Friends test · invite only · not a public server". The public build and the app still say coming soon. Roadmap: "Friends test (invite only)" |
| Public rooms | "Online" only after the moderation page, the privacy policy and the lawyer's read. No marketing or store copy before that day |

Always: players carry a name tag; simulated guests never carry one. "Who's here" lists players and "guests
(simulated)" separately. No player counts are shown that are not real.

## 9. The phased plan

**Step 0, before any building (the owner):** approve section 10; open a Cloudflare account (Workers Paid, $5 a
month); do steps 1 to 3 of `server/README.md` (the Supabase project, the migration, the sign-in email sender, which
needs a domain, about $10 a year). Keys go into the services' own secret stores through their forms, never into chat
or git.

**The preview link will probably not work for Online.** The claude.ai artifact viewer runs the game in a sandboxed
frame that is unlikely to allow a connection to our server (not tested). The online test build needs its own web
address: Cloudflare Pages on the same account (free), or the GitHub Pages plan in `PROJECT_OC_LAUNCH_90.md` F4.

### Slice 1: Vega & Vinnie's with friends (invite code)

Builds: `server/rooms/` (the Worker, the room object, the ticket check), a migration for `blocks`, `reports` and
`bans`, `src/net/onlineTransport.ts`, other players as blocky characters in V&V (walk, sit, emote, name tag, speech
bubble), the invite-code and rules screens, Block and Report on a player's sheet, the crowd following
`crowdTarget(players)`.

Proof, each a check in the suite:

| The owner's proof | How it is checked |
| --- | --- |
| Two browsers see each other walk, sit and chat | New group `online`: two browser pages against the room server run locally; page A walks, sits and sends a line; page B's world shows A's avatar at that place, in that seat, with that bubble |
| Later two phones | By hand on two phones on the hosted test build; logged as measured on phones, or as not yet done |
| NPCs drop as players join | The guest target read in each page with 1, 2 and 3 players in the room (59, 58, 57: you count as a player), and the room at its cap refusing the next join |
| A blocked player's text never arrives | At the wire: after a block, a raw test client for the blocked account receives no frame carrying the blocker's text, and the reverse |
| The suite's `chat` group passes | `--only=chat` unchanged in count |
| A new `online` group | Also: an expired or reused ticket refused; an under-13 or banned account refused; a teleport moved back; a taken seat refused; the filter and rate limit applied on the server when the client skips them; a report row holding the server's copy of the lines |

### Slice 2: Free Drive presence

Other players' real cars and paint on the freeway (not the one coupe of the test), area rooms with overlapping
borders, the binary format, the driving checks in section 6, the Offline / Online switch made real for Free Drive.
Proof: two browsers drive the same stretch and see each other within 250 m and not beyond; a border crossing with no
vanish; a 100-client load test against the local server.

### Slice 3: voice through an SFU

Cloudflare Realtime (same account; $0.05 per GB after a free 1,000 GB, by web search 2026-12-09) or LiveKit (its
prices were not confirmed). Join tokens from our Worker, server-side mute and kick, at most 8 voices, adults only,
off by default, never recorded. Its own design note first; the proof is in the existing voice prompt in the handoff.

Between slices: the moderator page and the lawyer's read (needed before public rooms), then guests identical on every
screen.

## 10. What the owner decides

Each has my recommendation; "yes to all" approves them as written.

1. **Hosting:** Cloudflare Workers Paid, $5 a month, for the room server. Accounts stay on Supabase. (Found while building: the free plan is enough to start the friends test; see section 11.)
2. **No guest play online** (offline stays account-free).
3. **Vega & Vinnie's cap:** 45 players in public rooms, 16 in the friends test.
4. **The filter online:** the server masks at level 4 at least for everyone; the hate list is a maintained open list
   held on the server.
5. **Voice:** later, off by default, adults only.
6. **Where the online test build lives:** Cloudflare Pages on the same account.
7. **Who reviews reports within 24 hours:** the owner, by email alert, until there is a moderator page.
8. **A lawyer reads the privacy policy and terms before public rooms** (not needed for the friends test).

## 11. Slice 1 as built (2026-12-09)

Where it is: the room server in `server/rooms/` (a Worker and one Durable Object per room), the tables in
`server/supabase/migrations/0011_rooms.sql`, the game side in `src/net/roomProtocol.ts`, `src/net/onlineTransport.ts`
and `src/onfoot/venues/sportsbar/online.ts`, the checks in `tests/online.mjs` (suite group `online`).

- **Only a build made with `VITE_ROOMS_URL` set offers Online.** The default build, the published preview and the
  app have none of it on screen and open no link (checked). In the test build it is a row in V&V's Settings, labelled
  "Friends test · invite only · not a public server", and nothing connects until you join with a code.
- **The friends test can start on Cloudflare's free plan.** The room object uses the SQLite storage class, which the
  free plan allows (100,000 requests a day by web search; not metered by us). Decision 1's $5 plan is needed only
  when a test outgrows that.
- **What the server decides:** who gets in (signed in, 13+, not banned, a valid code, the cap), where you can be
  (walkable floor, walking speed, one person per seat), what text goes out (filter at level 4 at least, rate limit,
  20 m radius, blocks both ways), and what a report holds (its own copy of the lines).

Limits of this slice, on purpose or not yet done:

- Simulated guests are each device's own: two players see the same number of guests but not the same faces in the
  same seats. A guest in a seat a player takes steps aside on that device only.
- No emote buttons yet (the wire carries emotes; there is no button). No kick or ban button: bans are a row the owner
  adds in Supabase. No moderator page.
- The hate-term list on the server is empty until the owner uploads one (README, "moderation"); the game's own
  filter list still applies.
- One room link per player; a dropped link shows "Connection lost" and you join again by hand.
- The friends-test build signs in for real (Supabase magic link) while the store in it stays in test mode.
- Checked with a stand-in for Supabase. The migration has not been run on a real Postgres.

## Not checked
- Slice 1 on real Cloudflare or real Supabase; two phones; more than three players in one room; a long session.

- Every price above (web search only; no account opened, nothing metered).
- Whether the artifact preview can reach an outside server.
- Durable Objects' real message ceiling per room, and any phone's frame rate with 16 or 45 player avatars.
- Supabase's JWT check from a Worker (the store's functions have never been deployed either).
- Apple's current age-rating questions for chat.
