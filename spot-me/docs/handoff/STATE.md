# Spot Me: current state

Snapshot written for the handoff (December 2026). Update the **Log** at the bottom after every cycle.

## Where it lives

| What | Where |
|---|---|
| Live site (demo mode) | https://spot-me.arzateruben22.workers.dev (Cloudflare Worker `spot-me`) |
| Code | GitHub `schflrr/claude`, branch `claude/great-mayer-al2lz8`, folder `spot-me/` (this handoff zip is the same code) |
| Preview artifact | a claude.ai artifact on the **original** account. Another account can't update it; use the live site instead |
| Backend | Supabase: **not created yet**. The site runs the demo backend (browser storage) until `js/config.js` is filled |
| Email | Resend: **not set up**. It needs a domain the owner controls |

## Launch checklist

- [x] Cloudflare account, Worker deployed, PWA installable from the site
- [x] Old broken Cloudflare Pages project deleted
- [ ] Supabase project + access token (step 2: the owner hasn't created the account yet)
- [ ] Schema run on a real Postgres (only tested against the mock so far)
- [ ] Edge functions deployed, secrets set, `js/config.js` filled
- [x] Real presence (server-verified `pulse`) for Online / At the gym / Need a spotter (needs the backend to go live)
- [ ] Domain + Resend for sign-in links, reminders, join notices and moderator alerts
- [ ] Moderator account (`update lifters set role = 'moderator' where email = '...'`)
- [ ] Privacy policy and terms before real users (and before any payments)

## What's built

**Tabs:** Feed · Partners · Sessions · You (+ Moderate for moderators). Header has "Log workout". Phone bottom bar shows only the
open tab's label. Old links (`#board`, `#people`, `#mine`, `#progress`, `#home`) still route.

- **Feed:** "How are you feeling?" (a mood under 30 characters, shown under your name for 24 hours); "N lifters open today" card with the Online strip and "Show me as"; "This week's PRs" glass helix; slim workout
  cards (5 at a time + Show more); spots, comments, tagging partners, confirming workouts; Leaderboards and Challenges tabs.
- **Show me as:** hidden until you pick. Online · At the gym (picked in the gym picker; your home gym is one tap; shows
  90 min) · Need a spotter (45-minute ask, one-tap prefilled post, Got my spot). The server keeps it (`pulse`) and shows
  your gym only to people who share it; signed out you see counts only.
- **Partners:** gym and time pickers, collapsible filters (several levels at once, Near my level, Women only / Men only,
  search, Clear), compact rows (6 at a time + Show more), Spot me to join, Post a session (one open at a time), report;
  signed in, Best matches (a reason under each row) or Soonest. A three-step first run after sign-in (gym, times, level).
- **Sessions:** Review your partners (people you trained with in the last 14 days), hosting and joined sessions, edit/delete,
  add to calendar (.ics + private calendar feed), Test Days with witnessed results.
- **You:** profile, stats and level (bumper-plate colours, standards by sex and bodyweight), progress charts, streaks,
  records, gym photos (up to 12, added only while At the gym there, screened, stamped), settings, account deletion.
- **Partner reviews:** 4 steps (How'd it go → Shout-outs → Note → Done); no-shows to moderators only; profile summaries the
  reviewed person can hide; 3D wall of real recent reviews for signed-out visitors.
- **Trust and safety:** leaderboards rank only what a partner confirmed or a Test Day witnessed; flags for implausible
  numbers; reports (3 hide a workout), moderator queue, bans; contact details refused in public text; rate limits.
- **App:** installable PWA, offline (network-first, falls back to the saved copy), install banner with iPhone steps.

## Tests

- `npm test`: 210 unit tests (levels 43, gyms 35, auth 20, spotme function 43, spotme-train function 25, lock-in 19, SQL on PGlite 25).
- `npm run e2e`: 236 browser checks (`tests/e2e/smoke.cjs`), phone/small/desktop, signed out and in, plus a viewer in another
  time zone and the demo opened at 00:30 (the page's clock and zone are set by the test). 62 of them are accessibility:
  axe-core (`npm install` once) on every view and sheet at phone and desktop, sheet titles, state attributes, focus rings.
  All passing.

## Decisions so far (keep unless the owner changes them)

- Vanilla JS, no build step. React components the owner pasted from 21st.dev were **ported**, not installed
  (originals word for word in `docs/handoff/components/`):
  onboarding stepper → partner reviews; 3D testimonials marquee → the review wall (real reviews only);
  expandable tabs → the phone bottom bar; liquid-glass helix carousel → "This week's PRs" (real PRs, no stock photos);
  GatewayFlow → not used (the review wall covers that spot).
- Payments: nothing built. Money ideas are in ROADMAP.md; the owner must approve first.
- Free address now (workers.dev); a custom domain later (needed for email anyway).

## Owner preferences

- Uses an iPhone (installed the app to the home screen); sends screenshots when something looks off.
- Wants it seamless, compact (lists shouldn't feel long), aesthetic, and wants each button to visibly *do* something.
- Likes step-by-step guidance for account setup; one service at a time; exact menu paths.
- Asked for ETAs on bigger batches of work: give honest ranges.

## Log

Newest first. One entry per cycle: date, what changed, tests, deploy.

- **Slice PHOTO, gym photos (Dec 16, 2026).** Shared rules `js/photo-rules.js` (byte-identical in `_shared/`): 250 m and
  a 250 m accuracy limit, the stamp on the gym's clock, limits (12 kept, 6 a day, a 24 h pause after 3 refusals), the
  screening verdict and a JPEG cleaner that drops EXIF. Server: `photos`, `photo_add`, `photo_delete` in `spotme`;
  `_shared/photos.ts` (SigV4 Rekognition DetectModerationLabels; pending when no keys or the provider fails, re-screened
  by `spotme-reminders`); photo reports (hide at 3), moderator queue and ban in `spotme-train`; `lift_photos` and two
  private buckets in `schema.sql`. App: `js/portfolio.js`, `js/photo-store.js` (both in `SHELL`), the Photos row on You
  and the profile, the add sheet and viewer, "Add a gym photo" on the Online panel; demo stores images in IndexedDB with
  five drawn samples. KNOWN #39 lists what's left (AWS keys are the owner's to add). `CACHE` spotme-v38. npm test 462
  (26 new), e2e 398 (16 new; the full run found GC-E13 failing at some hours of the day, a clash with the seeded Leo lock-in that predates PHOTO, fixed with `dropLeo` and rechecked alone). Not deployed.
- **Slice MOOD, "How are you feeling?" on the Feed (Dec 16, 2026; owner request Dec 15).** A slim card under the Feed's
  head for signed-in members: one 16 px field, a live n/29 counter, a quiet Save (the coral stays on Log workout), then
  "You're feeling “…”" with Edit and Clear (`js/mood.js`, new in `SHELL`). One shared rule in `levels.js`: `checkMood`
  (under 30 characters counted as code points so 29 emoji fit and none is split, one line, blank clears, the contact rule
  and "dm me" / "text me" / "onlyfans") and `moodLive` (24 hours). The server: `mood_save` (20 an hour, a banned member may
  only clear), `lifters.mood` / `mood_at` with a check in `schema.sql`, and the mood on `member`, `pulse` people and feed
  authors while under a day old, never to a blocked pair or for a banned member. Shown under the name on feed cards,
  Online tiles, the profile sheet (with Report) and You; moderators see "Mood: …" and can Clear mood. Demo: `moodSave`
  and four sample moods stamped with the sample presence. Also: review tag chips wrap at 320 (an axe failure). KNOWN #38
  lists what's left. `CACHE` spotme-v37. npm test 436 (9 new), e2e 382 (14 new, full run green). Not deployed.
- **Slice CS3, review wall and bottom bar (Dec 16, 2026).** The wall (`js/reviews.js`): one read kept 5 minutes (a failed
  read keeps the last; scan #68), the headline before the reviews (B0), rebuilt only when list + columns change (B7), 2-4
  columns by width with clones so no column has holes and one speed of 11-15.5 px/s (M0, M4, B1, B2, B4), a flat swipeable
  row for reduced motion or too few reviews, shown from one review (M1, B6), a 44 px Pause plus hold to pause, hover only
  under a mouse (M2, B5), four-side fade (M3, B3), the level on its own line (B9), a named group with initials hidden (M5,
  B8). The bar: at rest on launch (M7, B14), labels open to their real width in .25 s and the press eases (M8, B15, B16),
  "Sessions" whole at 320 (B12, scan #104), focus never under the bar (B18), the open tab scrolls to the top (B19), Feed
  sections fit at 320 (B23), You's "Moderator queue" link and You lit on #mod (M9 fallback, B13). KNOWN #37 lists what's
  left. `CACHE` spotme-v36. npm test 427 (no rule change), e2e 368 (20 new, full run green). Not deployed.
- **Slice CS2, PR helix fixes (Dec 16, 2026).** `js/helix.js` rewritten around the audit's prototype: frames only while
  something moves (0 at rest), the lift-off once 60% of the card is above the bottom bar, a one-lap tour with Play /
  Pause / Replay that waits on hover, focus and drags, Enter / Space open the front workout and it stays open, reduced
  motion read live through one `goTo()`, only user moves read out, one sheet exposed to screen readers, 44 px controls, the
  320 sheet keeps its unit, Sample and "+N more" on sheets, hints per pointer and an open sign, drag capped at 220 px a
  sheet; `helixKey` covers everything a sheet prints. Rejected by BL and not built: M28, M30, B53, B54 (KNOWN #36).
  `CACHE` spotme-v35. npm test 427 (no rule change), e2e 348 (15 new, full run green). Not deployed.
- **Slice LK9, empty states that post, and repost (Dec 16, 2026).** Shared rule `repostOf(last, now, tz)` (the first day
  from today to today + 7 at least 135 minutes away, so never instant; null for a Test Day or no last post). Server and
  demo: `sessions().last` skips a post moderators hid. Partners: an empty gym with a day picked says "Nobody's posted at
  {gym} tomorrow yet." and the button names the gym and day ("Post tomorrow at {gym}", "Post a session at {gym}") and opens
  the post sheet on both; "Tell me when someone does" (signed in) asks "Make {gym} your home gym? Yes No" in place, Yes saves
  home gym + alerts in one `profile_save` (the server's 10-minute place limit shows its sentence on the line), then "You'll
  hear when someone posts here."; on my home gym it just turns alerts on. Sessions: with no post of mine ahead, "Repost:
  {focus} · {when} · {gym}" posts at once through `post` (a refusal shows on the row) and "Post something else" opens the
  sheet; fixed the Sessions "+ Post a session" button, which had no click handler. Tests: LS7.1#30, LS7.2 LK9 repost,
  GC-E1 (Tell me half, server), LS e2e#19 (demo half); e2e LS e2e#18, GC-E1 (Tell me half), LS e2e#19, LS e2e#22. `CACHE`
  spotme-v34. npm test 427, e2e 333 (full run green). Not deployed.
- **Slice LK8, alerts, quiet hours, email from notices, the 10-minute cron (Dec 16, 2026).** Shared rules:
  `inQuietHours`, `whenFull` (emails always name the date and the gym's zone, KNOWN #16), `mailPlan`, `ALERT`,
  `wantsAlert`, `noticesFor("alert")` and `("soon")`. Server: `tell()` holds an email kind in quiet hours (`deliver`);
  `profile_save` writes `alerts_on`, `quiet_start`, `quiet_end`; `me` adds them and `mail`; `spotme-reminders` rewritten
  (sweep, gym alerts, starts_soon, reconcile, held mail, shows-up, keying, late exits by Block → moderator item, purge);
  schema `lift_purge`, index `lifters_home_gym` recreated as a partial index, cron `*/10 * * * *`. App: the alert switch
  on first run step 1 and You > Matching, quiet hours pickers once email exists, the demo's sample post (Kai M.) only at
  a sample gym. `sw.js` spotme-v33. Closes KNOWN #16, scan #40, #74 (reschedule half). Tests: npm test 423; e2e 329/329 (LK8
  block: first run, You, quiet hours at 390 and 320 with axe; LS D33 now asserts the instant hint only when a time
  under 2 hours is offered, it failed between midnight and 2 AM). Not deployed; rerun `server/schema.sql` before deploying
  the functions.
- **2026-12-16 release (cache spotme-v32):** LK6 (first run, Best matches), LK7 (Ask to train), G7 (Keep as partner) merged and deployed (version ea7def3c). Fix on merge: e2e D33 skips the instant-hint assertion after midnight (first time 4 AM). npm test green; e2e 324/325 then that check fixed and passing alone. Live files sha1-identical.

- **Slice G7, Keep as partner (Dec 15, 2026).** The cold Connect with a note is gone: after a session both people
  committed to has started (and nobody marked the other a no-show), either can Keep the other as a partner; the other
  answers Keep / Not now on a NEEDS YOUR ANSWER card. Server: `keep` (`connect` is an alias that ignores any note),
  `respond`, `member` (`can_keep`, `keep`, `thread`), `sessions` (keep and old-request answers, `partners`, counts),
  `review` and `thread` return `can_keep`; rules `sharedSession`, `keepNext` (GC-L6/L7). Page: the member sheet's one
  coral (no Connect, no text field for strangers), PARTNERS rows on Sessions (`#people` lands there, scan #122), the
  #reqCount badge removed, Keep in a closed session chat, the review Done step's one coral (Keep {name}, else "Review
  {next} · {n} left"; "Train with {name} again?" is a link; focus stays on the heading), "Connections" labels read
  "Partners". Demo: Maya keeps back after 2.5 s, Dev never does, Sam has a seeded offer; a post at a real gym offers
  "Try it at Sample Barbell Club" under it (GC-E25). Keep is never emailed. Tests: GC-L6, L7, L11 (keep); GC-S18…S22,
  S24, S25, C22; demo G7 and C22; e2e GC-E15, E16, E17, E20, E21, E25, scan#122. Not deployed.

- **Slice LK7, Ask to train (Dec 15, 2026).** A profile's one coral now follows SPEC 5.5: their board session I can
  join (Spot me on a compact row, "Ask to train another time" under it), else **Ask to train**, else "Asked · Pull · Sat
  3:00 PM · answer by …" with Withdraw, else "Answer Sam's ask". The ask sheet (`#askSheet`, `js/ask.js`
  `initAskSheet`) is three steps with no typing: Where (the picker's new `ask` mode: no Use row, typed text that matches
  no listed gym says "Pick a gym from the list.", their own typed gyms offered under "Where they train"; filled in from
  their open board session, else their visible live gym, else my listed home gym, never theirs), When (14-day strip,
  quarter hours at least 2 h ahead, ASK_FOCUS chips), Send (summary, who sees it, the answer-by time, "No message needed.
  You can chat once you're both locked in.", coral Send ask). Sessions shows ask cards (Lock in · Another time · Can't;
  Can't has the 5 s Undo and the link "Only partners can ask me", which sets `asks_from` and says "Done.") and waiting
  asks with Withdraw; the now-bar says "Sam O. asked you to train". Server: `ask`, `ask_respond`, `ask_withdraw`;
  `member.can_ask` mirrors GC L22 (set up, a day old, at most 2 strangers' asks waiting) and `member.place`; Another time
  is one `ask` with `instead_of` (declined `another_time`, no cool-off; their ask's gym may be kept). Twins `liftAsk`,
  `liftAskAnswer` with PGlite parity. Demo: Sam asks shortly after sign-in; samples answer only asks at sample gyms
  (Rhea: Another time and an ask back; Jonah never). Tests: LS7.1#20, #21, #26; LS7.2#58-#70, #106; LS7.3#5 parity;
  GC-S33, S35, S36, G29; demo 5 new; e2e LS#14, #15, GC-E18. Not deployed.

- **Slice LK6, First run and Best matches (Dec 15, 2026).** After sign-in a new member gets three skippable steps
  (`#startSheet`, new `js/ask.js`): where you train (the gym picker; a pick moves on by itself; prefilled with a gym picked
  on Partners before sign-in, never saved by itself), usual times, level (with a lifts estimate). Skip moves on, closing
  skips the rest, one save marks it done. Partners then sorts by Best matches with a one-line reason under each row ("Your
  gym · your usual time · your level", from my own settings only; same gym = same gym id), and a Best matches / Soonest
  link flips it in place. Signed in, one line beside it says what's missing ("Set your gym and times for better matches",
  or "Pick your gym"), in place of the Pick your gym card, so the first lifter stays above the fold at 320. The profile
  sheet gains Matching: home gym (picker, Remove), usual times, who can ask me to train, each saved on change. Server:
  `profile_save` takes `usual_times`, `asks_from`, `tz`, `onboarded` (`checkPrefs`), `board` adds `match` per row; the demo
  uses the same rules. Deviations in KNOWN #32 (no sort row signed out; my requested or locked rows keep their place).
  Also fixed a test-demo check that failed between 22:00 and 23:00 UTC, and the now-bar e2e check that failed when the minute turned. Cache v30. 367 unit tests, 315 e2e checks (68 accessibility). Not deployed.
- **2026-12-15 release (cache spotme-v29):** LK4 (check-in, running late, review gate, now-bar), G6 (session chat and Block), GF (Locked in gate card), LK5 (shows up, no-shows to moderators) merged and deployed (version c0f99f9a). Fixes on merge: test-demo LK2c no longer wraps past 11 PM; the post-time e2e check keeps the seeded Leo session. npm test green; e2e 300/301 then the remaining check fixed and passing alone. Live files sha1-identical. Building switched to fast mode (one agent per slice, full checks once per slice) at the owner's request.

- **LK5 review (Dec 15, 2026).** Six findings checked, all real, all fixed: no browser policy on `lifters` any more (a
  member could read their own no-show counts with their JWT); a repeat no-show after a closed report opens it again
  (server and demo); `spotme-train`'s `me` carries `shows_up` and `kept` (one shared `meView`), so logging a workout no
  longer wipes the pill on the live site; `refreshRely` writes nothing on a failed read and reads ids 100 at a time; the
  cron recounts stale badge holders so a badge expires after 180 days idle; the demo's sample badges come from a sample
  record the Moderate card agrees with, and the e2e asserts the exact record. Cache v28. 358 unit tests, 300 e2e checks. Not deployed.

- **Slice LK5, Shows up (Dec 15, 2026).** A quiet "Shows up" pill for lifters who keep their sessions (5 or more kept
  of their last 20 counted in 180 days, 90% or better, with 2 or more partners): on Partners rows, request cards and
  profiles (tap it for "Shows up: kept 5 or more locked-in sessions."). You shows my own line ("2 of 5 sessions kept
  toward your Shows up badge.", no number once 5 are kept). Late warnings say late exits count against the badge. The
  server counts with the shared `commitsOf` / `reliability` / `showsUp` (`refreshRely` after a lock ends, a call-off, a
  review, and in the reminders cron once check-in has closed) and only the boolean leaves it; the counts appear on a
  reported member's Moderate card. A "Didn't show" review is now a Moderate item (scan #65, #92), email or not. Demo: the
  past Test Days carry check-ins (2 of 5), Maya and Dev have the badge. Cache v27. 350 unit tests, 299 e2e checks.
  Not deployed.

- **GF review (Dec 15, 2026).** Four reviewer findings, all real, all fixed. The gate keeps an 80 px scene for groups
  (right rounds in a 2 x 2 grid), so `I'm here` stays above the bottom bar at 320 for a 5-seat group I host; the
  check-in ring is hidden until check-in opens (no round-capped dot); open seats come from `spots_left`, so a seat a
  blocked partner holds isn't drawn open; the sentence names what the +N holds ("1 more asked to join. An open seat.").
  340 unit tests (2 new), 285 e2e checks (BL-GF 320 draws a group; the ring's visibility is read, not its attribute).
  Not deployed.
- **Slice GF, the gate (Dec 15, 2026).** GatewayFlow found its place: the top of each Locked in card on Sessions is now
  the gate (`js/gate.js`, new, in `sw.js` SHELL; cache v26). Me on the left, the host or partners on the right, then a
  request waiting on my post and open seats (dashed), each a dotted stream into a plate in the middle; a stream's style is
  that person's state (requested faint, locked in with a travelling dot, running late amber, here solid green). The plate
  shows the countdown ("28 min / to go", "1 h 05", "2 d 4 h"), fills its ring across the 60-minute check-in window and
  turns into a green tick with "All here". Built from the inbox entry and `lockPhase` alone (no new data, so no server or
  demo change; `gateModel` takes the host's waiting requests from the same read); one picture for a screen reader
  (`role="img"` with a sentence, no extra tab stops); dots are Web Animations on transform/opacity, paused off screen and
  in a hidden tab, none with reduced motion; a card drawn again for a panel keeps its gate. The card lost its pill row
  (the section heading says Locked in) and its separate time and gym lines (one line now; the gym gives way), so
  `I'm here` stays above the bottom bar at 320 (iPhone SE) and the track labels never wrap. Tests: `scripts/test-inbox.mjs`
  BL-GF gateModel (x2), plateOf, gateLabel; e2e `BL-GF one stream per person; styles follow state (seeded Dev card: late,
  then here)`, a redrawn card keeps its gate, a host's requested and open seats, `BL-GF reduced motion: no animation`,
  `BL-GF 320: no overflow; the card's main button is above the bottom bar` (and 1280). 338 unit tests, 285 e2e checks.
  Not deployed.
- **G6 review (Dec 15, 2026).** Three reviewer findings, all real, all fixed. `lift_messages_received (recipient_id,
  created_at desc)` serves `inbox`'s received read and the account-delete cascade (scan #127's other half; test-sql
  GC-Q1 now checks the plans). A block's own notices to the blocked member carry no actor (name kept in facts), so
  "You're no longer in Ana R.'s session" shows in their Recently instead of only being emailed. A session chat is
  reachable after its Locked in card leaves at T+30: Sessions has a "Session chat" line (`Message {name}`, open until
  T+3 h; `chatsAfterCard`, `sessions.chats`), and Privacy > Blocked has `Open chat` beside Unblock for the blocker's
  closed thread (30 days; `blocks[].chat`). The blocked-chat sentence lost a double full stop ("Maya L.."). 334 unit
  tests, 280 e2e checks. Not deployed.
- **G6: session chat and Block (Dec 15, 2026).** The Locked in card has `Message {name}` (an unread dot when they've
  written); the chat opens with six quick replies in one row, the text field appears once they've answered (200
  characters, contact details refused with "Contact details are for partners you keep"), three in a row then wait, 30
  per chat, closed 3 hours after the start. `Block or report` in every chat header; blocking ends what you had booked
  together ahead and hides each from the other on the board, pulse, profiles and Sessions; You > Profile > Privacy lists
  blocked members with Unblock. SQL part C (`lift_messages.session_id`, `quick`, index `lift_messages_sent`, scan #127)
  and `lift_block` with its twin `liftBlock`. Demo: a sample answers a quick reply after 2.2 s. Keep (G7) not built.
  Cache v25. 331 unit tests, 279 e2e checks. Not deployed.
- **LK4 review fixes (Dec 15, 2026).** All four review findings were real and are fixed: the soon note's check-in time is
  on the gym's clock with its zone (it matched neither the card nor the server's sentence); "Waiting for Dev P." ends in
  one full stop; a review row says "Check-in closed" when I never checked in (`to_review` sends `me_here`; shown for a
  day after the start, so seeded and pre-check-in history stays quiet); the now-bar countdown is no longer a live region
  (one hidden status line announces the bar and "You're here"). Cache v24. 311 unit tests, 275 e2e checks. Not deployed.
- **LK4: check-in, running late, the review gate, the now-bar (Dec 15, 2026).** `I'm here` opens 30 minutes before
  the start and closes 30 after (`lift_checkin` / `liftCheckin`); it is the coral on Sessions and counts in the tab's
  number while open; the sample partner checks in a moment later, then "Both here. Go lift.". Running late: 5, 10 or 15
  minutes from 2 hours before, three times, never once checked in (`lift_late` / `liftLate`; the others get a `late`
  notice, emailed at once). The card shows a tracker (Requested · Locked in · Checked in · Reviewed) and stays until
  T+30 (scan #27); reviews open at the start once both checked in, else at T+30 (`reviewReady`, scan #37). A one-line
  now-bar on Feed, Partners and You while a check-in is open (or an answer waits). The demo seeds Dev's private session
  (+25 min, SPEC 6.2 #1) and has "Demo: jump to check-in / to the end" (D47). Found on the way: the Can't make it panel
  carried `data-late`, so a tap inside it was read as a late chip (fixed before commit); the bottom bar's Sessions count
  now has a space before it, so its accessible name matches what shows. Tests: npm test 311 (levels 54, inbox 3, gyms
  35, auth 20, demo 24, server 43, train 25, lock-in 81, sql 26), e2e 274/274. Not deployed.
- **2026-12-15 release (cache spotme-v23):** lock-in slices CS1, LK1a, LK1b, LK2a-d, LK3 merged (request and lock, Sessions inbox, Can't make it / call off / release) and deployed with the build-worker fallback (version af504406). Fix on merge: Post a session starts at a time that doesn't clash with a session I'm locked into (the demo's seeded Leo session made the first afternoon post fail). npm test green; e2e 266/268 with the two service-worker update checks passing 3/3 when run alone (they time out only while another e2e runs on the machine). Live files sha1-identical.

- **LK3 review fixes (Dec 15, 2026).** All six findings checked and real, all fixed: private-session `Can't make it`
  copy in the demo (the session is off, not "your spot opens"); release tells only an asker that their ask closed
  (`other_asked` from `lift_release` / `liftRelease`); an honest ban-saved sentence when the release fails; a moderator's
  take-down hides a session that is no longer open; the edit sheet turns off who it's for and Test day once anyone has
  asked; the Locked in title keeps each comma with its name at 320. `npm test` 289, e2e 267 (new assertions in e2e#12,
  #16 and the host-of-several check). Not deployed.
- **Slice LK3 (Dec 15, 2026): can't make it, call off, edit rules, release.** `Can't make it` has six optional reason
  chips and shows the late warning up front inside 2 hours (the 30 s ticker brings it in as the session gets there), so
  one yes sends an honest `late_ok`; a host of several gets `Remove` per person; `Edit note or spots` fixes gym, day and
  time once someone is locked in and says so; Delete / Call it off sentences name who is told (`offWords`). Server:
  `delete_account` runs `lift_release` first and tells hosts and partners (scan #90); a ban releases (scan #9, #47); a
  moderator's hide calls the session off as `removed` and tells everyone, three reports only hide (scan #76); call-off
  idempotent (scan #85). New `release` / `takeDown` in `_shared/lockin.ts`, JS twin `liftRelease`, `noticesFor('release')`.
  Demo seeds Leo's private session at +115 min (SPEC 6.2 #2). Cache spotme-v22. Tests: `npm test` 288 (lock-in 69, demo
  20, levels 48, inbox 3, sql parity with release), e2e 267/267 (LS e2e#12, #16, auto late warning, host of
  several). Not deployed.
- **Slice LK2d review (Dec 15, 2026):** five findings, all fixed. (1) Inside a locked session's check-in window
  Sessions had no coral and the tab counted a to-do with no button: until LK4 draws `I'm here`, `primaryNow` leaves
  check-ins out and `todo` counts answers only (server `inbox()` and `demoInbox`, identical). (2) `Can't make it` never
  sent `late_ok` and both backends defaulted it to true, so a late exit was stamped unwarned: the server and the demo now
  treat a missing `late_ok` as false; the card sends false, and on `would_be_late` says "It's less than 2 hours away."
  so the second yes sends true; the board's `Leave session` does the same with a second confirm; live errors now carry
  the server's `code`. (3) The demo's Call it off sentence lost its period ("Sam O. is locked in The session...").
  (4) 44px targets: the names in a Locked in title and the request avatar. (5) `scripts/test-inbox.mjs` covers
  `agoLabel` and `rivalsLine`. Tests: `npm test` 269 (two lock-in, one demo, two inbox), e2e 263/263 (Call it off
  text, late Can't make it, check-in window coral and badge, target sizes). `sw.js` `spotme-v21`. Not deployed.
- **Slice LK2d (Dec 15, 2026):** Sessions is the inbox (SPEC 5.3, 5.4 at its slice-2 level, 5.1's badge). Needs your
  answer: a card per request (name opens the profile, level, Sample pill, "Closes in …", "2 people asked for 1 spot.
  Locking one in closes the others.") with `Lock in` · `Not this time`; a pass waits 5 s with `Undo` (sent at once if
  the screen or page is left), then "Told Sam, kindly." Locked in: one card per session I'm committed to (title with
  everyone in it, a countdown that follows the server's clock, `Add to calendar`, `Can't make it` asked in place; a
  host's card carries `Edit note or spots` and `Call it off`, and Your post shows only while nobody is locked in, D45).
  Waiting: my requests, `Withdraw`, and in the demo "Demo: let it run out" (`demoRunOut`, SPEC 6.3). Recently: notice
  lines with a coral dot until read (`seen` two seconds after the view is on screen), "Show more" up to 20. One coral
  on the screen from `primaryOf` (the first review's Review becomes it when nothing else is due; Test Days' Add result
  is bone now). The Sessions tab (header and bottom bar) shows a number while something needs an answer, a dot for
  unread news, from every pulse and every inbox read; at 320 the current tab's count sits on its corner. Code:
  `initSessions` in `js/inbox.js`; skeleton shapes `request`, `locked`. e2e: LS e2e#8, #9, #20, #27, the Locked in
  card, Waiting and run-out, an LK2d live check (escaped names, `lock {id, lifter}`, `seen`); older checks moved to the
  Locked in card. Tests: `npm test` 264, e2e 260/260. `sw.js` `spotme-v20`. Not deployed.
- **Slice LK2c review (Dec 15, 2026):** demo fixes. A post moved from a sample gym to a real gym (or made instant) gets
  no sample asks (edit drops them; `runAutos` re-checks, GC Δ L18); the daily reseed keeps the seeded `w-tagme`
  workout (scan #44); the confirm count uses the Test Day list's 14-day window (`myTestDays`, scan #12). Three demo
  tests added (264 unit tests). Not deployed.
- **Slice LK2c (Dec 15, 2026):** the demo requests and locks in like the live site, on the same `js/lockin.js` twins
  (store `db.v` 3, `db.autos` + `runAutos`, a 1-second `demoTicker`). Partners rows show Spot me, an Instant pill,
  Requested + Withdraw, Locked in + Open, Full, Not this time and why you're out; your own card says "2 people want in";
  the Post sheet says when a post will be instant (D33). Maya locks you in, Rhea declines, Jonah never answers; Sam and
  Rhea ask to join a post at a sample gym. Demo copy promises no emails (scan #66); a banned member can't post or join
  (scan #120); the seeded board is clock-proof and reseeds with the visitor's sessions kept (scan #12, #44, D29); sample
  data rules hold (scan #22, KNOWN #17); a double tap can't land on the redrawn row (scan #121); "· 3 left" never wraps
  alone (scan #109). Leo's Pull sample session is gone so the Test Day has its own host. Tests: `npm test` 261 (new
  `scripts/test-demo.mjs`, 14), e2e 251/251. `sw.js` `spotme-v19`. Not deployed.
- **Slice LK2b review (Dec 15, 2026):** on a Test Day (or any post under 2 hours away), joining and cancelling over and
  over now emails the host once per person, not every time, and a re-join shows in the host's Recently (scan #84). A host
  whose partner cancelled, who then moved the session and locked someone new, is reminded for the new time (scan #35).
  The demo refuses to edit a session that has started, with the live sentence, and Delete uses the live "It's already
  started…" line; on Sessions a started session leaves the list within a minute, so Edit and Delete are no longer offered
  (scan #6). A private session's typed gym name no longer appears in the public "added by members" list. Scan #30 is only
  half closed by LK2b (the spotter post is instant; it still leaves the board at its start): that half stays KNOWN #30.
  Tests: `npm test` 247, `npm run e2e` 239. Not deployed.
- **Slice LK2b, request and lock on the server (Dec 15, 2026):** nothing visible in the demo. On the live path, Spot me
  is now a request the host locks in (or passes on, in-app only); Test Days and posts under 2 hours away still lock you in
  at once; nobody is double-booked; once a session has started nobody can leave, withdraw or delete it, so reviews and
  no-show reports keep their pairing (scan #6, #28, #49, #73). New `spotme` actions `lock`, `decline`, `cancel` (`leave`
  is its alias), `sessions` (the inbox), `seen`; `join` takes `seen` and answers `status`; `post`, `edit`, `delete` run
  through `lift_post`, `lift_edit`, `lift_call_off`; `pulse` sweeps timed-out requests and returns the badge counts;
  `member` adds `can_ask`, `ask`, `session`, `shows_up`. Who is told is `noticesFor` (`js/levels.js`), written once each
  by `tell()` in the new `server/functions/_shared/lockin.ts`, so no email can be replayed (scan #84, #85). Waiting or
  declined requesters never count as partners anywhere (reviews, Test Day results, calendar, reminders, presence). The
  mock runs every RPC through `js/lockin.js`. The page sends `seen` and says "Request sent…" when the server answers a
  request; the demo's Leave refuses a started session. KNOWN #29 rewritten (page and demo in LK2c/LK2d), #30 now tracks
  the spotter post's other half. Tests: `npm test` 245, `npm run e2e` 237. Not deployed.
- **Slice LK2a review (Dec 15, 2026):** nothing visible. A deleted host's upcoming sessions are now called off by the
  database itself (`lifters_release` trigger → `lift_release`), so they leave the board and their partners are free at
  that hour again; before, they stayed open with no host and kept partners double-booked. A null actor or a host-less
  session now answers `not_host` / `not_yours` in `lift_drop`, `lift_lock`, `lift_edit`, `lift_call_off` and
  `lift_ask_answer`, and the same in `js/lockin.js` (before, `lift_drop` with a null actor removed or declined anyone).
  `liftDrop` reads `CANCEL_REASONS`, and `LS7.1#1` checks `lift_drop`'s list too. The parity test compares arrays in the
  order each side returns them and now reaches `open_to`, `too_many`, `host_busy`, `crowded` (6 waiting) and null actors
  (137 calls). Scan #45, #89, #126, #95, #8 moved from Fixed to open KNOWN #30 (they close for members in LK2b). Tests:
  `npm test` 210, `npm run e2e` 236. Not deployed.
- **Slice LK2a, the lock-in database (Dec 15, 2026):** nothing visible. `server/schema.sql` now holds the whole
  request / lock / ask / check-in model (SPEC 1.3 with D3, D21-D24) with the gym deltas folded in (GC L1, L2, L4, L5,
  L21-L23), blocks (the table and `lift_blocked`), `lift_notices` with all 19 kinds, and a deleted host no longer takes
  other members' results and reviews (C27, scan #8). `js/lockin.js` has the JavaScript twins of the functions the next
  slices need; `js/levels.js` has `CANCEL_REASONS` and the request/lock window rules. Closes scan #45, #89, #126, #95, #8
  in the database (for members once LK2b switches the actions). **Release rule:** LK2a and LK2b ship together; don't run
  the schema on a real project in between (KNOWN #29). The cron stays hourly until LK8 (setup-supabase schedules the
  comment as written). Tests: npm test 210 (levels +7, SQL +14 including the 144 return-code checks and an 88-call
  parity run); e2e 236 green. Not deployed.

- **Slice CS1 review fixes (Dec 15, 2026):** all four reviewer findings were real and are fixed. A review send now
  belongs to the sheet that started it, so a late reply can't show "Review sent" (or an error) on another person's
  sheet, and the new sheet is never left disabled. Skip on the Note step keeps the typed note until the send succeeds.
  Review sent keeps the sheet's height (See their profile and Done moved into the sticky footer). The focus ring on the
  outcome buttons and chips is no longer clipped at the sides. Tests: npm test green; e2e adds 2 checks and extends
  BL-M18/BL-B31/BL-B32/BL-B29. Not deployed.
- **Slice CS1, review sheet fixes (Dec 15, 2026):** the four-step review sheet is built once (a pick keeps focus, nothing
  slides again, the stepper's line and check animate by transform), sends once with a pending state, shows its error under
  the control and above the footer and clears it on edit, checks the note locally first, marks skipped steps after
  "Didn't show", moves focus into each step, onto "Review sent" and back to the list, keeps a typed note through an
  accidental close, and keeps one height. Closes BL B26-B39, B41, M12, M13, M15, M16, M18, M19, M21 and scan #118's review
  part. `sw.js` CACHE v15. Tests: 13 new e2e checks (`BL-…`). Not deployed.
- **Slice LK1b review fixes (Dec 15, 2026):** all five review findings were real and are fixed: out-of-order poll answers
  (`inbox.js` draws only the newest answer, and never a heartbeat older than the latest tap), status lines visible on
  phones (a short one-line form), "At the gym" no longer jumps to the home gym during a spotter ask elsewhere, the demo's
  sample people are stamped again for a returning visitor, and the presence brake never holds Hide me or signing out
  (SQL + twin). Tests: 189 unit (new assertions in LS7.2#78, LS7.3#5, presence lines), 221 e2e (5 new). Not deployed.
- **Slice LK1b real presence (Dec 15, 2026):** the Online strip and "Show me as" now run on the server (`spotme: pulse`,
  `lifter_presence`, `presence_pulse`) through one poll (`js/inbox.js`), not the artifact room. Signed in you're hidden
  until you pick; At the gym uses the gym picker ("Where are you training?", your gym first); a place shows only to
  people who share it; signed out sees counts; sign-out sends `away`. Demo runs the same rules on the `js/lockin.js` twin
  with three Sample people. Old 15 px gym field removed. Tests: unit and e2e green (counts in CLAUDE.md). Not deployed.
- **Slice LK1a review fixes (Dec 15, 2026):** nothing visible. The "no wall clock" test now also scans the shared
  `.js` rule files the edge imports and catches `new Date` without parentheses and `Date.now ()` with a space (it let
  four such reads through); call-off's `cancelled_at` is asserted to be the shared clock. KNOWN #27 records the 21st
  presence `set` test LK1b owes. Tests: `test-lockin.mjs` (same 5, stronger); `npm test`, full e2e. Not deployed.
- **Slice LK1a (Dec 15, 2026):** one clock (nothing visible). New `server/functions/_shared/clock.ts` (`nowMs`,
  `nowDate`, `nowIso`); every `Date.now()` / `new Date()` in `spotme`, `spotme-train`, `spotme-reminders`,
  `spotme-calendar`, `_shared/guard.ts` and `_shared/calendar.ts` goes through it, and `reviewOpen`, `checkSession`,
  `whenLabel`, `todayIn` and `checkWorkout` are handed `now`. The mock gains `db.now/at/tick/realTime` over
  `globalThis.__now` and stamps `created_at` / `request_log.at` from it. New `server/scripts/test-lockin.mjs` (5 tests,
  in `npm test`). No page code changed, so no `CACHE` bump and no screenshots. npm test 165, e2e unchanged and green.
  Not deployed.
- **2026-12-15 release (cache spotme-v13):** slices 1c (code sign-in, service worker and page fixes) and G1-G3 (1,305 LA/OC gyms shipped as a file, gym picker on Partners and Post, My gym sections) merged and deployed to Cloudflare with the build-worker fallback (version 62753a93). npm test all green; e2e 211/211. Live files sha1-identical to the build.

- **Slice G3 review (Dec 15, 2026):** five findings, all accepted. (1) A `#partners?gym=tx:` link's words now go through
  the typed-gym rule (`checkGymText`: 60 characters, no contact details, no street, no sample or chain name) before
  anything is shown or kept on the phone; a refused link changes nothing. (2) Its key is built from the words with
  `typedKey`, as the server builds it, so a link that differs only in case or spacing is the same gym; the label is a
  member's own text for that key (a session or a typed gym), also when the board arrives after the link (`relabelView`).
  (3) The demo's 1-new-gym-per-10-minutes is timed from the last new gym (`me.place_at`, the twin of the server's
  `counted("place")`), so clearing no longer restarts it. (4) One post control: when the list holds its own post button
  (an empty gym's Post a session here, an empty board's + Post a session) the header's Post a session link is hidden.
  (5) The gym view has a link: the address shows `#partners?gym=<id or tx:key>` (replaceState; re-synced when a sheet's
  history entry comes off), and a link to the gym already shown is skipped, so a later pick isn't undone. Tests: npm test
  unchanged (all pass); e2e 211 (+3: tx-link rule and normalised key, the demo's place timing, a live mixed-case link;
  GC-E11, GC-E12, GC-E1 and the G2 live check now expect the link and the one post control). Not deployed.

- **Slice G3, my gym (Dec 15, 2026):** Partners opens on the gym kept on this phone (`spotme.viewGym`, never sent), else
  your home gym, else a small "Pick your gym" card (bone) above every open session. With a gym it's one scroll in
  sections: AT {gym}, WITHIN 5 MI of the gym's listed pin (nearest first, "1.6 mi from EoS Fitness · Anaheim"), FARTHER
  AWAY folded behind Show 12 more; a typed or sample gym has OTHER SESSIONS; demo samples only ever sit under SAMPLE
  SESSIONS. An empty gym says "Nobody's posted at {gym} yet." with Post a session here (prefilled; coral only when no row
  shows under it) or, with your session up, "You have a session up at … Edit it". `#partners?gym=<id|tx:key>` links pick
  the gym (then the address goes back to `#partners`; a reload keeps it). Under the gym button: its street and "Make this
  my gym" (asks before replacing another; You shows "Your gym: …"). Server: `lifters.home_gym`, `home_gym_id`,
  `home_gym_key`, `home_gym_since` + `lifters_home_gym_ref`; `profile_save` takes a home gym through `placeFrom` (a closed
  id only when unchanged), and a new key is one `place` call, 1 per 10 minutes, the first ever free; the demo mirrors it.
  Not built: "Tell me when someone does" (needs alerts), Best matches order (LK6), GC-S5 (needs `match`). Tests: unit 160
  (+4: LS7.2#102 home gym half, GC-S3 profile_save half, GC-4 privacy, GC-Q1/Q2 lifters), e2e 208 (+11: GC-E1 sections
  half, GC-E11, GC-E12, GC-E24, G3 live sections, coral rule, Make this my gym, own-session line, the new-visitor card),
  all passing. `CACHE` v11. Not deployed.
- **Slice G2 review (Dec 15, 2026):** one finding, accepted: demo-era sample gyms (in `spotme.recentGyms` and
  `spotme.lastPostGym` on the same origin) showed as Recent and pre-filled Post on the live site, and the server accepted
  their label as typed text. Live, the picker and Post now drop sample picks; the server refuses a sample gym's label or
  name. Tests: unit 156 (+1), e2e 197 (+2), all passing. Not deployed.
- **Slice G2, gym picker (Dec 15, 2026):** Partners and Post pick a real gym from the LA/OC list instead of typing it.
  The picker (`js/gympick.js`, `#gymSheet`) opens on a short list of at most 12 (sample gyms in the demo, recent picks,
  gyms with sessions today, the nearest after Near me, a few checked chain clubs in your county) and one search finds
  any of the 1,294 gyms by name, brand, city, street or zip, with typos forgiven. Post adds Use “…” for a gym that isn't
  listed (checked with the server's rule: no street address, no contact details, a chain's bare name is refused).
  Near me asks for location only when tapped and never stores or sends it. Offline it searches the saved list; a list
  that never loaded offers Try again (a reload back into the picker). Sessions now carry `gym_id` and `gym_key` (schema
  part A1 + constraint + index; `lift_post`/`lift_edit` store them); `post`/`edit` go through `placeFrom`, so a listed
  gym's real address is no longer refused, two branches of a chain never mix, a closed gym is refused unless already
  stored, and an edit to another branch emails partners while a relabel doesn't. `board` returns `typed` (gyms members
  typed in). The demo's people train only at three made-up sample gyms (`s0001`-`s0003`, labelled Sample); old demo
  stores are upgraded. `sw.js` `spotme-v10` precaches `gympick.js`. Tests: `npm test` 155 (server 40, sql 7, levels
  29), e2e 195/195 at 8820. Not deployed.
- **Slice G1 review fixes (Dec 15, 2026):** dotted handles after an ordinary word ("ig fitness.maya") are contact
  details again; a gym typed in Hangul, Chinese or any script keys by its own letters, and "!!"/emoji are refused;
  street names keep their direction and lettered avenue (24 rows re-cleaned: "Planet Fitness · Lancaster, E Avenue J");
  the data ships `verified` ids (285) so G2's short list can leave dataset-only chain clubs out; credits say "many
  chain clubs were checked". Data 131.1 KB, 40.9 KB gzipped. Not changed: shipped.json is still written by every build
  (a `--release` flag is noted in `build.mjs` for the first deploy). Tests: `npm test` 145 (gyms 34), e2e 179/179 at
  8820. Not deployed.
- **Slice G1, gym directory (Dec 15, 2026):** the real LA/OC gym list now ships as a file the app can load and search
  (nothing on screen uses it yet; the picker is Slice G2). `scripts/gyms/registry.json` is the source of truth (1,305
  places from `gyms_master.json`: Overture Maps places + brand-page checks), `node scripts/gyms/build.mjs` writes
  `js/gyms-data.js` and its server copy (1,294 gyms, 128.8 KB, 40.1 KB gzipped; lazy, precached in `sw.js` `spotme-v9`).
  Held back (`ship: false`, kept in the registry): 2 duplicates and 9 places within 30 m of a chain club, to check by
  hand. `js/gyms.js` (+ `_shared` copy): `fold`, `gymLabel`, `makeIndex`, `searchGyms`, `miles`, `checkGymText`,
  `placeFrom`, `keyOf`, `typedKey`. The contact rule no longer reads the chain "Snap Fitness" as a Snapchat handle. The
  footer credits "Gym places: Overture Maps Foundation"; `scripts/gyms/LICENSES.md` and the data file's header carry the
  CDLA-Permissive-2.0 text. Tests: `npm test` 143 (gyms 32: GC-G1..G28 but G29, build rules, size budget), e2e 179/179
  at 8820. Not deployed.
- **Slice 1c review fixes (Dec 15, 2026):** an open message thread polls only the thread (no more connections + inbox
  every 5 s); the installed app reopens sign-in on the code field when a code was emailed from it in the last hour, and a
  429 on the send asks for the code too; a bad minute on `/token` sends one refresh, not one per call; with storage full
  the page's own copy of the tokens (and the demo store) wins over the stale stored one. Rejected: deleting the stored copy
  on a failed write (an old demo store beats none after a reload). Tests: `npm test` 108 (auth 20), e2e 175/175 at
  8820. Not deployed.
- **Slice 1c (Dec 15, 2026):** live sign-in emails a 6-digit code you type in the sheet, so it works inside the installed
  iPhone app (the link still works on a computer; the owner adds `{{ .Token }}` to the Supabase email template, see
  CONNECT.md); a bad minute on the auth server (offline, 429, 5xx) no longer signs you out, one refresh runs at a time and
  a real sign-out says so; a sign-in link this device didn't ask for asks "Sign in as …?" first; Spot me tapped while
  signed out comes back as "Join … ?" on the row (never sent by itself, gone after 30 minutes), and log, comment, message,
  report and post reopen their sheet; Back closes the sheet instead of changing the view; sign-out and delete redraw the
  view; the board reloads after a refused Spot me and when you come back to the app; Edit keeps the session's time; a
  browser that won't save says so in the demo; long gym names wrap, leaderboard rows fit a 320 phone, the comment bar
  isn't cut off, 44 px targets on Partners and Feed; the service worker never mixes a new page with old code and keeps
  icons and fonts offline. Tests: npm test 102 (levels 24, auth 14, spotme 34, train 25, sql 5), e2e all passing. Not
  deployed.
- **Slice 1b review (Dec 15, 2026):** all four findings were real and are fixed, server and demo: Dismiss never brings
  back what a moderator hid (and hidden things can't be re-reported); a started session can't be deleted, so Test Day
  results stay; a double tap on "Create my feed link" makes one working link; changing your profile's sex while hosting
  a one-group session is refused. Tests: npm test 88 (24 + 34 + 25 + 5 checks), e2e all passing. Not deployed.
- **Slice 1b (Dec 15, 2026):** a Test Day the host called off (or one taken down) takes no results and its results leave
  Verified maxes; a double tap on a result saves one; "Only me" workouts tag nobody and never reach a partner; a
  moderator's "keep it off the boards" holds after a partner confirms; Dismiss puts hidden things back; banned members'
  reports don't count, they can't rename, their workouts and comments aren't shown and their sessions leave the board
  (no joins, no reminders); the calendar feed link is made once and replacing it asks first; disconnect never deletes, so
  a declined request can't be re-sent; Women's/Men's boards list only people who switch it on in their profile, sex is no
  longer sent with profiles, and only a woman can post Women only (a man, Men only). New `server/scripts/test-sql.mjs`
  runs the schema on PGlite (dev dependency) twice plus an upgrade. Tests: npm test 82 (levels 24, spotme 30, train 23,
  sql 5), e2e 148. Not deployed.
- **Slice 1a review fixes (Dec 15, 2026):** a refused post, edit or join (you already have an open session, the session
  is full) no longer uses up your hourly allowance; disconnect and the public reads have a generous cap; signing in on a
  new phone or the home-screen app keeps your saved name; the schema renames members whose name came from their email
  (run it once on deploy); the contact rule lets "135-185-225-275" and "(100 102.5 105)" through and catches "ig mayalifts",
  "maya@gmail", "youtu.be/…", "06 12 34 56 78" and dashed or slashed phone numbers. Not deployed.
- **Slice 1a (Dec 15, 2026):** your email never becomes your name ("Member" until you add one; a live first sign-in asks
  for it; joining, requests and messages wait for it and open the name field); phone numbers and handles stay out of names
  and comments, while "5x5 @100kg", plate lists and dates pass; rate limits count each member on their own (not the gym's
  Wi-Fi), ignore refused calls and say the real wait; no email kept in `sent_messages` or `request_log`; malformed calls
  get a 400, a failed profile read a 503. `npm test` 61, e2e green. Not deployed.
- **Handoff (Dec 2026):** e2e suite added (36 checks); service worker fixed (releases no longer mix old code with new pages;
  all files precached so it opens offline after one visit); `--ok` token fix; this documentation.
- Earlier the same month: statuses that act; slim Feed and Partners lists; PR helix; multi-select filters and full gym names;
  partner reviews and the review wall; four tabs; PWA; first deploy to Cloudflare.

### Release v38 (2026-12-16)
- Merged the fast batch (LK8 alerts and quiet hours, LK9 empty states that post and repost, CS2 helix fixes, CS3 review wall and bottom bar, MOOD, PHOTO demo) at 77857a3.
- npm test green (462). Full e2e 398/398 on the merged branch.
- Deployed to Cloudflare Workers, version 37bccdcf; all 28 shell files sha1-match live. App cache spotme-v38.
- PHOTO is demo-only (sample photos, simulated screening) until Supabase and an AWS Rekognition key are connected.

### QC polish (2026-12-16, app cache spotme-v39, not deployed)
- From a QC pass on the live site: You keeps one coral (the header's Log workout; the in-page ones are quiet); the now-bar is one
  line on phones (the what shortens, "starts" drops) and the header and tab bar are slimmer at 320; two-button sheet footers stay
  one row (Sign out beside Save); 44px hit areas for names, workout titles, the tagged-workout link, the chat Report link and the
  Feed tabs (padding with an equal negative margin, or an invisible box, so nothing moves); Partners grid cards top-aligned; an
  empty gym shows no lifter count, and with a gym on screen the setup line reads "Add your usual times" beside the sort; the member
  sheet's session row keeps its dot with the focus; gym fields say Pick until a gym is set; "Need a spotter" on one line, hours
  with non-breaking spaces, a shorter mood placeholder, the mood field capped on desktop; the Moderate page's dot field calmed.
- GC-E13 (e2e) also drops the seeded Dev lock-in: early in the morning it clashed with the first sample row.
- npm test 462 green. Full e2e 410/411 at http://localhost:8830; the one failure was GC-E13's time-of-day clash (fails on v38 too),
  fixed in the test and passing when rerun alone. 13 new QC checks in `tests/e2e/smoke.cjs`.
- v39 deployed to Cloudflare Workers (version c28c854d); 28 shell files sha1-match live.
