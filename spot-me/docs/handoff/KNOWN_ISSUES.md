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

5. **Partners on small phones:** at 320–375 px the hero ("Find a partner" + two stacked pickers + Filters) fills the first
   screen, so only about one lifter is visible. Make the header compact on phones (smaller title, pickers in one row with
   short labels, or a sticky mini filter bar after scrolling).
6. **Need a spotter → "Post it to the board" with an open session already** opens that session for editing (one open
   session at a time) and the spotter prefill is skipped silently. Offer "Turn your 6 PM session into a spotter ask?"
   or explain in the sheet.
7. **Time zones:** `whenLabel()` is called without the session's `tz` in `js/board.js` (partner rows, session cards,
   calendar sheet) and `js/train.js` (Test Days), so "Today/Tomorrow" uses the viewer's zone. Pass `new Date(), s.tz`
   like `js/reviews.js` does, and add a unit test with a session in another zone.
8. **Paging resets:** Partners' "Show more" count (`state.showN`) resets when chips change but not when the gym/time
   pickers or the search box change.
9. **Feed "Show more" refetches** the whole feed (`api.feed`) on every tap. Slice the items already loaded; for live, add
   cursor pagination to the `feed` action.
10. **Demo times are relative to now**, so at night the sample sessions show odd hours ("Today 2:00 AM"). Seed demo
    sessions at plausible gym hours (6–9 AM, 5–8 PM) after now.

### P2

11. Desktop Online strip truncates status lines ("At Iron Wor…"). Show the full line in a tooltip or let it wrap on desktop.
12. `js/online.js` runs a 30-second timer forever. Pause it when the page is hidden or the status isn't "spot".
13. Loading states are plain text ("Loading the feed…"). Use skeleton rows that match the slim cards.
14. The demo banner takes two lines on small phones. Shorten it ("Demo · sample data on this device").
15. No automated accessibility pass yet. Add an axe-core run to the e2e (every view, signed out and signed in).

## Fixed

- Dec 2026 handoff: **service worker served the previous release's code** with the new page for one launch (the owner saw
  old layouts after deploys) and didn't precache `reviews.js`/`helix.js` (offline could fail after one visit). Now
  network-first with a 2.5 s fallback to the saved copy, and every file is in `SHELL`. Verified offline in Chromium.
- Dec 2026 handoff: `package.json` pointed `test:ui` at a missing file. Replaced with `e2e` / `e2e:shots`.
- Dec 2026 handoff: the Feed's "Verified" mark used a token that doesn't exist (`--success`); now `--ok`.
- Earlier: a class-name clash (`st-line`) hid the "See them" row; Partners crashed on a removed element (`#view-people`);
  sheet buttons were cut off by a negative sticky offset; root-relative icon paths broke inside the artifact viewer.
