# Known issues

P0 = blocks real users or makes a false claim. P1 = real bug or clear UX problem. P2 = polish.
When you fix one, move it to **Fixed** with the commit and the test that covers it.

## Open

### P0

1. **Presence only works inside the claude.ai artifact viewer.** `js/online.js` uses `window.claude.use("room")`. On the
   website: demo mode shows sample people; live mode would show only "You". The spotter panel says "Everyone online sees
   it", which is false on the website. **Fix:** Supabase Realtime presence (a channel per gym, plus a global one for the
   strip), sharing `{ name, level, status, gym }` only for signed-in members. Until it ships, hide the strip in live mode and
   reword the panel ("Posting it puts it on the board").
2. **Backend not connected.** No Supabase project yet, so the live site is demo-only (browser storage, fake sign-in).
   Also: the README's `supabase functions deploy` step assumes the CLI's `supabase/functions/` layout, but the code is
   in `server/functions/`. Use the symlink in `CONNECT.md` (untested) and correct the README once it works.
3. **Schema never run on a real Postgres.** `server/schema.sql` (including `lift_reviews`) is only exercised by the mock.
   Run it on a scratch project first and fix anything Postgres rejects. Then check RLS is enabled on every table and that
   no policy grants the anon role direct reads.
4. **No email until there's a domain.** Sign-in links, join notices, reminders and moderator alerts need Resend + a domain.

### P1

### P2

11. Desktop Online strip truncates status lines ("At Iron Wor…"). Show the full line in a tooltip or let it wrap on desktop.
12. `js/online.js` runs a 30-second timer forever. Pause it when the page is hidden or the status isn't "spot".
15. No automated accessibility pass yet. Add an axe-core run to the e2e (every view, signed out and signed in).
16. Emails (join notices, reminders, the cancelled-Test-Day notice) print the session time on the gym's clock without
    naming the zone: the server doesn't know the reader's zone, so `zoneTag()` has nothing to compare with. Either always
    name the zone in emails or store a zone per member. Call sites: `facts` in `server/functions/spotme/index.ts`,
    `spotme-reminders/index.ts`, `spotme-train/index.ts`.
17. Sample data breaks its own rule: one sample host (`h4` in `js/demo-seed.js`) has two upcoming open sessions (Olympic
    lifts and the Test Day), which a real member can't have. Give the Test Day a host with no other open session.
18. Feed day labels ("Today", "Yesterday") in `js/train.js` `dayLabel` compare a workout's `done_on` with the viewer's
    today, so a workout logged today in a zone ahead of the viewer reads as a weekday name instead of "Today".
19. Partners rows: "Report" under "Spot me" is 26 px tall, under the 44 px tap target (`.p-side .p-report` in
    `css/spotme.css`). Rows have no room for 44 + 44; move Report into the host's profile sheet or a row menu.
20. Two coral buttons on one screen: the empty states' "+ Post a session" (`btn-brand` in `drawCards`, `js/board.js`) sits
    under the header's coral "Log workout". Make the empty-state one secondary (DESIGN principle 1).
21. Leaderboards at 320 px squeeze the name column: "Dev P." breaks one word per line and a row grows to 136 px
    (`.lb-row` in `css/spotme.css`; the value column takes the room). Let the value drop under the name on small phones.

## Fixed

- Dec 2026 (`f1a61e5`): **#13 Skeletons.** Every "Loading…" line is gone. While data is on its way, a list is `aria-busy` and, if it
  takes longer than 350 ms (demo data never does, so nothing flashes), shows rows shaped and sized like what's coming,
  with a hidden "Loading" for screen readers: slim feed cards, Partners rows, session cards, the review list, the
  tiles and charts on You, leaderboard rows, inbox and thread, comments, the profile sheet, the moderator queue and
  the "Trained with" chips. One pattern (`skel()` in `js/board.js`, `.skel` in `css/spotme.css`): muted bars with a
  slow, faint sweep that stops under reduced motion. Refreshes keep what's on screen instead of blanking it, and an
  empty message thread no longer sits on "Loading…" forever. Tests: the four "skeletons: …" checks in
  `tests/e2e/smoke.cjs` (api slowed down: shown, then replaced at about the same height; reduced motion; none when instant).
- Dec 2026 (`1d61743`): **#9 Feed "Show more".** A tap adds the next five under the cards already there (nothing is redrawn, the
  page keeps its place, spots and comment counts you changed stay); the next page is fetched only when the loaded one
  runs out. The feed is paged in both backends with the same call, `api.feed(scope, { limit, before })` →
  `{ workouts, next }`: newest logged first by `(created_at, id)`, `before` the cursor of the last one shown, the page
  capped on the server (`FEED` in `js/workouts.js`), the same visibility rules on every page. Tests: "feed pages: …" in
  `server/scripts/test-train.mjs` (no repeat or gap, the cap, private/hidden/banned stay out of page 2) and
  `scripts/test-levels.mjs`; "feed: Show more adds five…" in `tests/e2e/smoke.cjs`.
- Dec 2026 (`c940f1d`): **#14 Demo banner.** One line on every phone ("Demo · sample data on this device", 29 px tall where it
  was 45). A tap opens the full sentence under it ("The people, sessions and workouts here are samples. What you add
  is saved in this browser only."), a second tap closes it; the same sentence is the hover title. It is a native
  `<details>` (`.demo-bar` in `css/spotme.css`), with a 44 px tap target around the slim bar. Tests: "the demo banner
  is one line…" at all three sizes in `tests/e2e/smoke.cjs`.
- Dec 2026 (`56636fd`): **#6 Need a spotter with an open session.** "Post it to the board" still opens your one open
  session (the server's rule), and now the sheet says so, with its day, time and gym, and offers "Make it my spotter
  ask" or "Keep it as it is". Nothing is filled in until you tap; then gym, a start as soon as the board allows and
  the note are listed as changes (old values struck through, Undo), and only "Save changes" applies them, through the
  existing `edit` action. The plain "Post a session" with one open says so in the sheet's intro (its toast was hidden
  behind the sheet). Tests: the three "spotter, …" checks in `tests/e2e/smoke.cjs` (no open session; keep; make, undo,
  save).
- Dec 2026 (`e6e7a89`): **#5 Partners on small phones.** Up to 720 px the page head is one short band: a 26 px title
  clear of the plate, the gym and time pickers side by side (44 px, 16 px text, the whole box opens the list,
  "Tonight" for the long label; a long gym name is clipped only while the picker is closed), Filters as one 44 px row
  with its summary, and "Post a session" as a 44 px target. Two lifters show above the bottom bar at 390 × 664; at 320
  × 568 the first shows and the second starts (a row's time line runs under its button there). Sessions and You get
  the same band; desktop is pixel-for-pixel the same. Tests: "phone/small: Partners keeps its head short…" in
  `tests/e2e/smoke.cjs`.
- Dec 2026 (`c8ec006`): **#8 Paging resets.** Partners goes back to the first six rows whenever what is listed
  changes: the gym picker, the time picker, the search box, the chips, "See them" from the status panel, and signing
  out (`relist()` in `js/board.js`). Test: "partners: Show more goes back to six rows…" in `tests/e2e/smoke.cjs`.
- Dec 2026 (`21b8a98`): **#7 Time zones.** Every session and Test Day time (Partners rows, session cards, calendar sheet,
  Test Days, reviews, the "open today" card, the edit sheet's day strip and time filter) is on the gym's clock, and the
  short zone name follows the time when the viewer's clock differs ("Today 10:00 PM PST"); "Tomorrow" and the week filter
  count calendar days, so they hold across DST. Tests: "time zones: a session reads in the gym's own time…" in
  `scripts/test-levels.mjs`, the New York viewer run in `tests/e2e/smoke.cjs`, the Test Day `tz` assert in
  `server/scripts/test-train.mjs`.
- Dec 2026 (`5aec8ac`): **#10 Demo times.** Sample sessions and Test Days are planned by `js/demo-seed.js` as a pure
  function of "now": gym hours only (5:30 AM to 9:30 PM), always ahead of now, spread over today, tomorrow and the week;
  an older demo store is kept and its odd-hour samples move once (`seedV` 2). Tests: the three "demo: …" tests in
  `scripts/test-levels.mjs` (00:30, 13:00, 23:30 and a sweep of zones), the 00:30 run in `tests/e2e/smoke.cjs`.
- Dec 2026 handoff: **service worker served the previous release's code** with the new page for one launch (the owner saw
  old layouts after deploys) and didn't precache `reviews.js`/`helix.js` (offline could fail after one visit). Now
  network-first with a 2.5 s fallback to the saved copy, and every file is in `SHELL`. Verified offline in Chromium.
- Dec 2026 handoff: `package.json` pointed `test:ui` at a missing file. Replaced with `e2e` / `e2e:shots`.
- Dec 2026 handoff: the Feed's "Verified" mark used a token that doesn't exist (`--success`); now `--ok`.
- Earlier: a class-name clash (`st-line`) hid the "See them" row; Partners crashed on a removed element (`#view-people`);
  sheet buttons were cut off by a negative sticky offset; root-relative icon paths broke inside the artifact viewer.
