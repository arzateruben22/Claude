# OC Ultra rooms: the room server, and how to put it online

The room server for live rooms, slice 1 (`../../PROJECT_OC_MULTIPLAYER.md`): Vega & Vinnie's with friends, by invite
code. A Cloudflare Worker in front of one Durable Object per room. **Nothing here is deployed.** It has only ever run
on the build machine, under Cloudflare's local runner, with a stand-in for Supabase. Putting it online is the steps
below, and they are the owner's: an account, and keys that go into Cloudflare's own secret store, never into chat or git.

```
server/rooms/
  src/worker.ts      POST /join (sign-in, 13+, bans, invite code -> a 60 s, one-use ticket), GET /ws (the room), GET /health
  src/room.ts        the room's rules, plain TypeScript: cap, speed and bounds, seats, the filter, rate limits, blocks, reports
  src/store.ts       the calls to Supabase (fetch only): who a sign-in is, 13+, bans, invite codes, blocks, reports, the alert email
  src/ticket.ts      the ticket's signature (HMAC-SHA256, Web Crypto)
  data/vv.json       Vega & Vinnie's as the server knows it: the walkable floor, 89 seats (tools/rooms-export-venue.mjs writes it)
  wrangler.toml      the Worker's settings
../supabase/migrations/0003_rooms.sql   room_blocks, room_reports, room_bans, invite_uses, redeem_invite()
../../src/net/roomProtocol.ts           the messages, one file both sides import
../../src/net/onlineTransport.ts        the game's side of the link
../../src/onfoot/venues/sportsbar/online.ts   other players in the bar, the join panel, block and report
```

It imports the game's own `src/net/filter.ts` and `steady.ts` (`crowdTarget`), so the filter and the guest rule have
one source.

## Run it and test it on this machine (no account)

```
cd server/rooms && npm install        # once: Cloudflare's local runner (wrangler)
cd ../.. && npm test -- --only=online # builds the bar's two pages, starts the room server locally, runs every check
```

`tests/online.mjs` has the checks. Its results: `tests/out/online/online-checks.json`.

## What it costs

- **The friends test can start on Cloudflare's free plan** (100,000 requests a day and 13,000 GB-seconds a day for
  Durable Objects, by web search on 2026-12-09; when a daily limit is reached, the room stops working until midnight
  UTC). Twenty incoming messages count as one request, so that is about 2 million messages a day: roughly ten friends
  for five hours.
- **Workers Paid, $5 a month** (the owner approved this, decision 1) removes the daily stop. Move to it before the
  test is more than a handful of people or anyone would mind a room going quiet.

## Go online: the steps, in order

Do `../README.md` steps 1 to 3 first (the Supabase project, the migrations, the sign-in email and its domain). The
game build that offers Online is a live-sign-in build, so step 8 there applies too (Stripe stays in test mode: nothing
can be charged).

1. **Supabase: run the rooms migration.** SQL Editor > New query > paste `../supabase/migrations/0003_rooms.sql` > Run.
   **It worked when** Table Editor lists `room_blocks`, `room_reports`, `room_bans` and `invite_uses`, each "RLS enabled".
2. **Make an invite code.** Table Editor > `invite_codes` > Insert row: `code` in capitals, digits and dashes (for
   example `VV-FRIENDS-01`), `max_uses` (how many accounts), `expires_at` (a date, or empty).
3. **Cloudflare.** Create the account at dash.cloudflare.com (free to start). In `server/rooms`:
   ```
   npx wrangler login
   npx wrangler secret put SUPABASE_URL           # https://<ref>.supabase.co
   npx wrangler secret put SUPABASE_SERVICE_KEY   # the service-role (or sb_secret_) key. Only ever typed here.
   npx wrangler secret put SUPABASE_ANON_KEY      # the anon / publishable key
   npx wrangler secret put TICKET_SECRET          # any long random text: `openssl rand -hex 32`
   npx wrangler secret put ALLOWED_ORIGINS        # the game's web address, e.g. https://oc-ultra.pages.dev (no path; commas between several)
   npx wrangler deploy
   ```
   **It worked when** `https://oc-ultra-rooms.<your subdomain>.workers.dev/health` shows `{"ok":true,"venues":["vv"]}`.
4. **The hate-term list** (decision 4: a maintained open list, held on the server). The list is **empty** until this
   step: threats, links and contact details are already blocked, and swearing is masked from level 4 up, but no slur is
   on a list. Pick a maintained list of slurs and hate terms only (not general profanity: a line containing a listed
   word is blocked whole), one term a line, in a file that is **not** in this repository, then:
   ```
   npx wrangler kv namespace create MOD           # prints an id: put it in wrangler.toml's [[kv_namespaces]] block and uncomment it
   npx wrangler kv key put --binding MOD hate-list --path /path/to/the-list.txt
   npx wrangler deploy
   ```
   Do this before anyone you do not know by name is invited.
5. **The report alert** (decision 7). With the Resend account from `../README.md` step 3:
   `npx wrangler secret put RESEND_API_KEY`, `ALERT_EMAIL` (where reports go) and `ALERT_FROM` (a sender on your
   domain), then deploy again. Without it reports still land in `room_reports`; nobody is emailed.
6. **The game.** In `top-speed-ultra/.env.production.local` (git ignores it), beside the store's three settings
   (`../README.md` step 8), add `VITE_ROOMS_URL=https://oc-ultra-rooms.<your subdomain>.workers.dev`. Build the bar's
   page (`npx vite build --config src/onfoot/vite.sportsbar.config.ts`) and the game, and host them at the address
   you put in `ALLOWED_ORIGINS` (Cloudflare Pages, decision 6). **Not the claude.ai preview link**: keep that build
   without the file, as today. The app build never offers Online, whatever is set.
7. **Try it.** Two devices, two accounts (each signs in from the game's Store and answers the age question), the same
   invite code: Settings (the pause button) > Online > Join the room.

## Moderating (decision 7: within 24 hours)

- **The queue** is Table Editor > `room_reports`, newest first: who was reported (`target`, `target_handle`), why, and
  `lines`: the **server's** copy of that player's last lines (a reporter cannot make them up). Set `status` to
  `actioned` or `dismissed` when done.
- **To act**, insert a row in `room_bans`: `user_id` = the report's `target`, `kind` = `mute` (their text is refused) or
  `ban` (they cannot join), `until` = a date or empty for good, `reason`. It applies at their next join; a player
  already in a room stays until they leave or reconnect (a kick button is not built).
- **Automatic:** three different reporters within a day mute a player's text for 24 hours (a `room_bans` row says so).
- **Clean-up:** `select public.rooms_prune();` now and then: a report's lines go after 90 days, reports and lapsed bans
  after a year.

## What the server holds about a player

In memory, while they are in a room: the account id, the name they chose, their character, position and seat, their
last 20 lines of text for at most 5 minutes. Written to Supabase: blocks, reports (with those lines) and bans, nothing
else. Never logged or stored: positions, chat, IP addresses. Other players are sent a name and an id made for that
visit: never an account id or an email.

## Not built yet

- Public rooms (no code): the cap of 45 is in `roomProtocol.ts`; `/join` refuses without a code today.
- A moderator page and a kick; one link per account across rooms (it is per room today).
- Owned characters checked against entitlements (any character id is shown as sent; the Chad Pack is not on sale).
- Account deletion in the game (needed before the app offers Online).
- Emote buttons (the messages exist), guests identical on every screen, Lot 57, Free Drive (slice 2), voice (slice 3).

## Checked, and not

Checked on 2026-12-09 on the build machine: `tests/online.mjs` (see `../../PROJECT_OC_PROGRESS.md` for the counts).
**Not checked**, because nothing is deployed: the Worker on Cloudflare's own network; real Supabase answers (the
stand-in answers as `store.ts` expects, from Supabase's REST conventions, which the store's functions have also never
met for real); the migration on a real project (`../supabase/tests/run-local.sh` covers 0001 and 0002 only); the alert
email; two phones.
