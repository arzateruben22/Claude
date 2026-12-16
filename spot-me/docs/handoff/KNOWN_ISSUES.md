# Known issues

P0 = blocks real users or makes a false claim. P1 = real bug or clear UX problem. P2 = polish.
When you fix one, move it to **Fixed** with the commit and the test that covers it.

## Open

### P0

2. **Backend not connected.** No Supabase project yet, so the live site is demo-only (browser storage, fake sign-in).
   Also: the README's `supabase functions deploy` step assumes the CLI's `supabase/functions/` layout, but the code is
   in `server/functions/`. Use the symlink in `CONNECT.md` (untested) and correct the README once it works.
3. **Schema never run on a real Postgres.** `server/schema.sql` (including `lift_reviews`) is only exercised by the mock.
   Run it on a scratch project first and fix anything Postgres rejects. Then check RLS is enabled on every table and that
   no policy grants the anon role direct reads.
4. **No email until there's a domain.** Sign-in links, join notices, reminders and moderator alerts need Resend + a domain.

### P1

29. **The lock-in runs end to end on the page (LK5-LK8).** Sessions is the inbox; check-in (`I'm here` from 30 minutes before, the
    coral and a number on the tab while open, the now-bar on the other tabs), running late (5/10/15, three times) and the
    review gate (at the start once both checked in, else 30 minutes after) are done (LK4, see Fixed). Asks to train
    are done (LK7, see Fixed). Notice emails
    go out at once outside the member's quiet hours and are held by them, then sent by the 10-minute cron if still true
    (LK8, see Fixed); a send that fails is not retried (scan #74's second half, still open). Shows up is counted
    (LK5, see Fixed); on the live server a kept session starts to count when the cron runs after check-in closes (every 10 minutes). `usual_times`, `onboarded_at` and `asks_from` are written by the first run
    and the profile sheet (LK6, see Fixed); `alerts_on` and `quiet_*` are written by the first run and You (LK8). A member
    who skipped or never saw the first run has no `onboarded_at`, so `lift_ask` answers `too_new` for them and no profile offers them Ask to train. The demo seeds Dev's private session
    (+25 min, check-in open, SPEC 6.2 #1) and Leo's (+115 min, #2), and Sam asks shortly after sign-in. Because Dev's session
    is 25 minutes out, a spotter post or a Spot me on anything within about 90 minutes of it is refused as busy in a
    fresh demo until Dev's session is over (tap "Demo: jump to the end"). Deleting a started session with nobody locked
    is still refused (scan #7 decision), where SPEC 7.2 #33 says ok.

30. **Scan #30 (spotter post) only half closed.** A "Need a spotter → Post it to the board" post is under 2 hours away,
    so it is now instant: the first Spot me locks that person in at once. It still leaves the board at its start time
    (11 to 25 minutes after posting), because nothing about a session changes after it starts (I7); a short listing grace
    for spotter posts, or prefilling the next 5-minute mark, is a page decision for LK9 / an improve-loop cycle.

32. **Best matches: what LK6 leaves.** (1) Signed out, Partners shows no sort row at all (SPEC 5.2 wants "Soonest" with a
    tap that asks to sign in): with it, the first lifter at 320 ends under the bottom bar (the KNOWN #5 check), and a
    visitor has nothing to be matched on. (2) "You're partners" in a reason means an accepted connection today; once
    Keep as partner replaces Connect (G7) it should mean a kept partner. (3) The first run opens only when the server says
    `onboarded: false`; an older function that doesn't send the field never opens it (deliberate, so a half-deployed
    backend can't pop it on every sign-in). (4) "Within 5 mi" stays nearest first in both sorts (its rows carry their
    distance); the other sections follow the sort. (5) On a phone a row's reason line is one line, cut with an ellipsis
    when three parts don't fit beside the Spot me button. (6) SPEC 4.5's `byMatch` puts rows I can still join first; a row
    I've asked for or am locked into stays up there too (by its score), so after Spot me the row doesn't jump to the
    end of the list, and out of the page, under the finger. Only full rows and rows closed to me sink.

35. **Repost and empty states: what LK9 leaves.** (1) Repost offers only my newest board post; when that was a Test Day
    the row is "+ Post a session" (SPEC: `repostOf` is null for a Test Day), not an older ordinary post. (2) The When
    picker has Today / Tonight / Tomorrow / Next 7 days, not single weekdays, so the empty-gym button reads "Post tomorrow
    at …" rather than SPEC 5.2's "Post Tuesday at …"; "Tonight" opens the post sheet on today, with the usual first free
    time (not forced after 5 PM). (3) Skeletons for lists (C17) were already built and are not part of this slice. (4)
    Repost posts on this phone's clock, like every post (`api.post` sends the viewer's zone); a last post made in another
    zone keeps its wall-clock time here.

33. **Ask to train: what LK7 leaves.** (1) **Another time** opens my own ask sheet on When; their ask is declined
    only when mine is sent (one `ask` with `instead_of`), so closing the sheet is the undo, not the 5-second Undo GC 3.6
    describes. (2) The review's Done step has no "Train with Dev again?" button yet (SPEC 5.5; GC L15 puts Keep as partner
    above it, so it lands with G7). (3) Connect still shows (bone) under Ask to train for strangers until G7 removes it
    (GC D9). (4) The demo's `member.place` is always null (there is no live gym for a sample), so a demo ask is prefilled
    from their board session or my listed home gym only. (5) A private session made by an ask is in the calendar feed
    like any other locked session; SPEC 7.2 #64's calendar half has no unit test. (6) "Only partners can ask me" shows on
    every Can't, also for someone already set to partners only (it then saves the same value again).

### P2

25. Gym directory: 11 places are held back from the shipped list (`ship: false` in `scripts/gyms/registry.json`, each
    with a `note`): 2 duplicates (Self Made Costa Mesa, Self Made Orange) and 9 within 30 m of a chain club (for example
    Fitness Elite For Women at Crunch San Clemente's address), which can be a re-brand listed twice. Someone checks each
    one; if both places are open, set `ship: true` and list the other id in `apart`. Nine shipped rows have no zip (never
    guessed); a typed zip can't find them. The registry's licences are as the data team recorded them (Overture places:
    CDLA-Permissive-2.0; 24 hand-added rows: facts only); GYMS_CONNECT_SPEC 2 asks for a person to confirm before release.
18. Feed day labels ("Today", "Yesterday") in `js/train.js` `dayLabel` compare a workout's `done_on` with the viewer's
    today, so a workout logged today in a zone ahead of the viewer reads as a weekday name instead of "Today".
20. Two coral buttons on one screen, what's left after Slice G3: Partners' list follows the one-coral rule (the flat
    empty state's "+ Post a session" is bone; an empty gym's "Post a session here" is coral only when no session row shows
    under it), but the header's coral "Log workout" (`.head-log`, `index.html`) is on every screen, so an empty gym on an
    empty board still shows two. Decide whether the header button turns bone on Partners or the empty-gym one does.
26. Partners for a new visitor (no gym picked, no home gym): the "Pick your gym" card (GYMS_CONNECT_SPEC 4) pushes the
    second lifter about 6 px under the bottom bar at 390 × 664 and the first one partly under it at 320 × 568; returning
    visitors (a gym kept on the phone, or Any gym) still see two lifters (390) / one (320). e2e checks both.
27. Partners' sections sort soonest first within each section: Best matches order (SPEC 4.5) arrives with LK6. "Tell me
    when someone does" under an empty gym shipped in LK9 (signed in only: a visitor has the post button, which asks to sign
    in). (G3 review: the address now keeps the gym's link,
    `#partners?gym=<id or tx:key>`, so it can be copied; there is no Share button yet, so copying it is up to the browser.)
22. The installed app is locked to portrait (`"orientation": "portrait"` in `manifest.webmanifest`), which WCAG 1.3.4
    (Orientation) doesn't allow unless it's essential. iOS ignores it; Android honours it. Check the phone layouts at
    664 × 390 landscape, then set `"any"`. axe can't see this (it reads only stylesheets).
24. Radio groups (`role="radiogroup"`: day strips, Partners wanted, Open to, Focus, Standards for, Units, report reasons,
    feel, visibility) make every option its own Tab stop and don't move with the arrow keys. The ARIA radio pattern is
    one Tab stop (the checked option, roving `tabindex`) and ←/→ to change it. One shared helper in `js/board.js`.

26. Gym picker, what Slice G2 leaves for later slices: the gym Partners shows is kept only while the page is open (G3
    keeps it on the phone and opens Partners on your gym); there is no home gym yet, so the picker has no YOUR GYM row
    and the "chain clubs in your county" section shows only once you've picked a gym or allowed Near me (G3/G5); the
    first run still takes free text (G5; the "At the gym" field is gone: LK1b uses the picker); the Partners header shows a long gym name on
    one clipped line (the picker and the post sheet show it whole). "Moved" on an edit is now `lift_edit`'s own answer
    (by key; an old row with no key by its text): LK2b's `edit` closes waiting requests as `moved` and tells them in-app.
28. scan #118, the log-sheet half: picking a log day, adding or removing a set and removing an exercise re-render their
    rows, so keyboard focus drops to `<body>` (the review-outcome half is fixed in Slice CS1). BUILD_PLAN section 2.
29. Session chat, what Slices G6/G7 leave for later slices: Session chats older than 30 days after their closing aren't purged by a
    cron yet (LK8); a blocked member's past Test Day results and Review your partners rows stay (they happened). A new
    message still emails the existing "message waiting" nudge, not a per-run email policy. The blocker's `Open chat`
    (Privacy > Blocked) shows for 30 days after the block; `thread` can stay readable a little longer when a session
    the block released started later (30 days after that session), reachable then only from a Recently line.

36. **PR helix: what CS2 leaves.** Not built, as BL rejected them: the dot-screen dissolve for far sheets (M28, the
    `filter` dimming stays; it only runs while turning now), a sideways trackpad wheel that turns a sheet (M30), and the
    focus ring moved onto the front sheet (B54: the scene's ring still shows only around the sheets). The hover lift was
    left out on purpose (the press scale stays). The e2e checks Play / Pause / Replay and that Pause holds, but not the
    full lap ending in Replay (8 sheets take about 21 s); the new `helixKey` (who, when, title, +N and Sample in the key)
    has no direct test, since the demo can't change a sheet's name or day mid-run. Not built from the audit's
    "reuse elsewhere" list: scrolling to the helix after a new PR, a helix on You's Recent PRs or after a Test Day.

37. **Review wall and bottom bar: what CS3 leaves.** The wall's loop starts again from the top after a trip to another
    tab and back (the Feed panel is `display: none` meanwhile, which stops CSS animations; the wall itself is kept, not
    rebuilt or fetched again). A moderator on a phone reaches the queue from You ("Moderator queue"); a fifth Moderate tab
    with a separator (BL M9's full version) is a taste call for the owner. Not built, as BL rejected them: M6 (superseded by
    C9), M11 (hover on tabs), M17, M20, M22, M28, M30, B10 (pausing the wall off screen), B17 (wider tap areas between tabs),
    B21 (legacy bottom-bar CSS left in place), B22, B40, B42, B53, B54. Also not in CS3: B20 (the count badge's spoken
    name) and B24 / M10 (the "Show me as" buttons). B25 needs the owner's iPhone: tabs and buttons should visibly press
    (Chromium can't show it; if they don't, add an empty passive `touchstart` listener in `js/app.js`).

38. **How I'm feeling (slice MOOD): what it leaves.** (1) The mood shows on Feed workout cards, Online tiles, the profile
    sheet and You; not on Partners rows, session cards or Sessions (the slice named those four places). (2) The field's
    `maxlength` is 58, not 29: `maxlength` counts UTF-16 halves, so 29 would stop a 29-emoji mood the rule allows; the page
    cuts the field to 29 characters (code points) as you type, never splitting an emoji, and the server and the database
    check (`char_length < 30`) refuse a 30th. (3) Member reports never hide anything on their own, so a reported mood stays
    until a moderator taps Clear mood (the queue shows it as "Mood: …"); clearing doesn't tell the member. (4) The feed
    already listed workouts from a member in a blocked pair (before MOOD, not changed here); only their mood is withheld.
    (5) The demo counts its 20 saves an hour in the store (`me.mood_saves`), not per device or address like the server.
    (6) The 24 hours are measured on the server's clock when read; a mood saved just before midnight still shows next day.

39. **Gym photos (slice PHOTO): what it leaves.** (1) A web page can't prove a photo was just taken: `capture` opens the
    camera on phones, but a browser may still offer the library, and location comes from the phone. The server repeats
    every check (status At the gym at that gym, within 250 m, fix accuracy 250 m or better, 12 kept, 6 a day, the pause)
    and stamps the time itself, so a photo can't be posted for a gym the member isn't at, but it can be an older picture.
    (2) Screening needs the owner's AWS keys as Supabase function secrets (`AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
    optional `AWS_REGION`, default us-west-2; an IAM user allowed only `rekognition:DetectModerationLabels`). Without them
    every photo stays "being checked" (pending, visible only to its owner) and the reminders cron retries 20 at a time;
    the setup script doesn't set them. (3) Demo screening is simulated: every demo photo passes and says "Sample:
    screening runs on the live site". (4) Stamps use America/Los_Angeles for every gym (all listed gyms are in California).
    (5) The server also accepts a photo while the status is Need a spotter at that gym (both set `gym_until`); the page
    only offers Add photo on At the gym. (6) Refused and deleted rows are kept (images are removed) and never purged.
    (7) Images are read through signed links that last an hour; a sheet left open longer shows a broken image until
    redrawn. (8) Explicit content is refused; partial nudity labels that gym wear triggers are allowed (`PHOTO_RULES` in
    `photo-rules.js`), so the line is the provider's labels at 60% confidence.

31. **The gate (GF) is on Locked in cards only.** BL's second placement, the open-seat gate on an empty Sessions tab
    (the soonest open session with my seat dashed), is deferred: LS 5.3's empty state already has one coral. The plate's
    countdown is read every 30 s like the rest of the card, so it can be up to 30 s behind; the travelling dots restart
    when a card is drawn again with different people or states (a card drawn again for a panel keeps its gate). Only
    checked in Chromium (e2e); Safari on the owner's iPhone should show the same (Web Animations, ResizeObserver).

34. Keep as partner (G7), what it leaves: the You view shows two coral "+ Log a workout" buttons while a member has no
    workouts yet (the view's own and the empty Progress box); E21 checks Feed, Partners and Sessions. The review Done
    step's "Review {next} · {n} left" picks from the list in memory, so a person reviewed on another device meanwhile
    can still be offered (the send then answers that it's done). A keep offer is never emailed (in-app only, GC 5); the
    Partners tab has no badge, so a waiting offer shows only as a number on Sessions. The demo keeps "Maya keeps back"
    and "Sam's offer" as fixed samples; other samples never keep back. Separately, e2e `LS D33` fails in the late
    afternoon Pacific time (it failed the same way on the code before G7): its "first time today is under 2 hours away"
    assumption doesn't hold at every hour.

## Fixed

- Dec 2026 (Slice PHOTO): **Gym photos.** "Add a photo" shows on You and the Online panel only while the status is At
  the gym at a listed gym; it opens the camera, asks for location then, refuses farther than 250 m or a fix rougher than
  250 m, and the server checks it all again, strips EXIF and stamps "Gym · City · date · time" on the gym's clock. Photos
  go to a private quarantine bucket, are screened by AWS Rekognition (explicit refused, gym wear allowed, pending when the
  provider is down), and three refusals in 24 hours pause uploads for 24 hours and put an automatic report in the
  moderator queue with an email. 12 kept, 6 a day, three reports hide one, owners delete. A Photos row on the profile and
  You, a viewer with the stamp and Report; blocked pairs never see each other's photos. Tests: `test-photos.mjs`, PHOTO in
  `test-spotme`, `test-train`, `test-sql`, `test-demo` and the e2e PHOTO section.
- Dec 2026 (Slice MOOD): **"How are you feeling?" on the Feed (owner request, Dec 15).** A slim card under the Feed's head
  for signed-in members (one 16 px field, a live n/29 counter, a quiet Save; Edit and Clear once set). One shared rule,
  `checkMood` (under 30 characters counted as code points, one line, blank clears, no phone, email, handle, link or "dm
  me"), checked by the page, by `mood_save` (20 an hour) and by the database. A mood lasts 24 hours (`moodLive`; the
  server sends null after that) and shows under the name on feed cards, Online tiles, the profile and You, escaped, never
  to a blocked pair or for a banned member; the profile has Report, and moderators see the mood and can clear it. Also
  fixed: a profile's review tag chips became an unfocusable scroller at 320 (axe `scrollable-region-focusable`); they wrap.
- Dec 2026 (Slice CS3): **The review wall and the bottom bar (BL review-wall, bottom-bar: B0-B9, B11-B16, B18, B19, B23,
  M0-M5, M7, M8, M9 fallback; scan #68, #104, #106's wall half).** The wall reads its reviews once and keeps them five
  minutes (a failed read keeps what showed; scan #68 counted four reads a load against a per-address limit), shows its
  headline and Get started before they arrive, and is rebuilt only when the list or its column count changes. Two columns
  on a phone, three or four wider, each with enough copies to cover it at every point of the loop, at one calm speed
  (11-15.5 px/s) whatever the count; too few reviews for the columns, or reduced motion, give one flat row you can swipe
  or scroll with the keyboard (one real review is enough). A Pause button (44 px) works by tap and key, holding the wall
  pauses it, and hover pauses only under a mouse (a tap used to freeze it); fades on all four sides; the level sits on
  its own line with its dot; the wall is a named group and the initials are out of each card's name. The bar paints at
  rest on launch, opens a label to its real width in .25 s with each icon moving once, keeps the press easing, keeps
  "Sessions" whole at 320 with a count, never hides a focused control (scroll padding), and tapping the open tab scrolls
  to the top. A moderator reaches the queue on a phone from You's "Moderator queue" link (You stays lit on #mod); the
  toast no longer points at a tab phones don't have. At 320 Feed / Leaderboards / Challenges fits. e2e `BL-B11` (x9),
  `B7`, `B0`, `scan#68`, `BL M7`, `BL M8`, `BL-B19`, `BL-B12`, `BL-B18`, `BL-B13`.
- Dec 2026 (Slice CS2): **The PR helix (BL pr-helix: M23, M24, M25, M26, M27, M29, M31, B43-B52, B55-B58).** The frame
  loop runs only while the helix moves (0 frames at rest, was 60 a second); the lift-off waits until 60% of the card is
  above the bottom bar; one lap of the tour, then it rests, with a Play / Pause / Replay button, and it waits while the
  mouse is on it, it has focus or a drag is under way; Enter (and Space) opens the front workout and the sheet stays
  open (the same key press used to close it); reduced motion is read live and every move (side tap, drag release,
  Next, Play) jumps in one write; only moves the user made are read out ("PR 3 of 8: Maya L., ..."), one sheet is exposed
  to screen readers; 44 px controls; at 320 the PR keeps its unit; sheets say Sample in the demo and "+N more";
  a hint per pointer ("Swipe · tap to open" / "Drag or arrow keys · click to open") and an open sign on the front sheet;
  a drag turns a sheet per 220 px at most. e2e: BL-B43, B44, B45/M24, B46/M23, B47, B48 (+ live M27), B49/M29, B50,
  B52/M31.
- Dec 2026 (Slice LK8): **Gym alerts, quiet hours, email from notices, the 10-minute cron (KNOWN #16, scan #40, scan
  #74's reschedule half; GC-S7, S8, S38).** Emails always print the date and the gym's zone (`whenFull`, "Tue, Dec 15 ·
  6:00 PM PST"), in the notice emails and the moderator facts. An email kind is sent at once unless the member is in
  quiet hours (default 10 PM-7 AM on their zone, an unknown zone is never quiet), then held (`emailed_at` null) and sent
  by the cron if the notice is still true. Gym alerts: a member with `alerts_on` and the same `home_gym_key` gets one
  `gym_new` a day per gym for a board post 10-70 minutes old whose host account is 24 h+ old and not banned, and only if
  the level is near and the post is open to them (`wantsAlert`); blocks filter both ways. The cron also tells `starts_soon`
  (host and locked), reconciles missed `session_off` / `partner_out` / `ask_yes`, keys up to 500 `gym_key=''` rows,
  turns 3 late exits by Block in 30 days into a moderator item, and purges (`lift_purge`). Index `lifters_home_gym` is
  recreated `where alerts_on and home_gym_key <> ''`. App: the alert switch in the first run and You; quiet hours
  pickers once email exists; the demo's sample post comes only at a sample gym. A failed send is still never retried
  (scan #74's second half, section 2). Tests: `test-lockin.mjs` `LS7.2#81` … `#88`, `#97`, `#99`, `#105`, `GC-S8`,
  `GC-S38`, chat purge, `LS 7.0 reminders`; `test-levels.mjs` `LS7.1#23`, `#27`, `#83#84#85`, `#81 GC-S7`; `test-sql.mjs`
  `lift_purge` parity, partial index, cron schedule; `test-demo.mjs` LK8 alerts; e2e `LK8 …`.

- Dec 2026 (Slice G7): **Keep as partner replaces the cold Connect (scan #14, #122, #84's connect-email half; BL M14,
  B36, B20).** Nobody can send a stranger a note any more: `keep` (and `connect`, now its alias that ignores any note)
  works only after a session both committed to has started, with no no-show between them (`sharedSession`,
  `keepNext` in `levels.js`, one rule for the server, the demo and the page). Offers are NEEDS YOUR ANSWER cards (Keep /
  Not now), partners are rows under PARTNERS on Sessions, `#people` lands there after a reload too, the #reqCount
  badge is gone, and the closed session chat, a profile and the review Done step offer Keep as their one coral. In the
  demo a Connect after a decline did nothing (scan #14); it now answers "That's been answered. Train together again to
  offer again." Keep is never emailed. Tests: GC-L6, GC-L7, GC-L11 (keep), GC-S18…S22, S24, S25, C22, demo "G7",
  e2e GC-E15, E16, E17, E20, E21, E25, scan#122.
- Dec 2026 (Slice LK7): **Asks to train had no screens (KNOWN #29).** Profiles offer Ask to train as their coral when
  `can_ask` (GC L22: my setup done, a day old, and she has fewer than 2 strangers' asks waiting); the three-step ask sheet
  sends no typed words (picker `ask` mode, `placeFrom` with `allow`); Sessions has ask cards (Lock in / Another time /
  Can't with Undo and "Only partners can ask me") and waiting asks; Sam's seeded ask arrives in the demo. Tests:
  LS7.2#58-#70, #106, GC-S33/S35/S36, GC-G29, demo LS e2e#14/#15/GC-E18 halves, e2e LS#14, #15, GC-E18.
- Dec 2026 (Slice LK6): **No first run and no Best matches (ROADMAP "Finding a partner").** After sign-in a new member
  gets three skippable steps (`#startSheet`, `js/ask.js`): where you train (the gym picker, mode `home`; a pick moves on
  by itself; prefilled with the gym picked on Partners before sign-in when the account has no home gym, never saved by
  itself), your usual times (four chips), your level (with "Not sure? Work it out from your lifts"). Skip moves on;
  closing skips the rest; one `profile_save` carries what was kept plus `onboarded: true`, so it opens once. Partners then
  sorts by Best matches (`matchScore` / `matchReason` / `byMatch` in `levels.js`, from my own settings only, same gym =
  equal `gym_key`), with a one-line reason under each row; the sort link flips to Soonest in place (kept on the phone);
  "Set your gym and times for better matches" brings the first run back. The profile sheet gains Matching: home gym
  through the picker with Remove, usual times, who can ask me to train (Everyone · Partners · Nobody), each saved on
  change. Server: `profile_save` takes `usual_times`, `asks_from`, `tz`, `onboarded` through `checkPrefs` (a bad value
  refuses the whole save), `board` adds `match` per row (accepted connections read once), `me` gains `usual_times`,
  `asks_from`, `onboarded`. The demo uses the same rules. Also fixed: a test-demo check failed between 22:00 and 23:00 UTC
  (the post it made rounded past midnight onto the wrong day). Tests: test-levels LS7.1#15-#19, GC-L9; test-spotme
  LS7.2#102 (settings half), GC-S5; test-demo LK6; e2e LK6 x3, GC-E23 (with GC-E10), LS e2e#1 (with #21 at 320), #2, #3 at
  320/390/1280, the first run's a11y.

- Dec 2026 (LK5 review): **Shows up leaked and drifted in five places.** (1) The `"own profile"` select policy on `lifters`
  let a member read their own `lifters.rely` (late and no-show counts, moderators only) straight from PostgREST with the
  public key and their JWT, and poll it to work out who marked them a no-show. The app never read it, so the policy is
  dropped and no browser policy is left (`test-sql`: a member as `authenticated` reads no row). (2) A repeat no-show after
  a moderator had closed the first report (or after any older closed report by the same person on that member) was
  dropped silently by the unique key; `review` now opens that report again as the no-show, server and demo (scan #92).
  (3) Live only: `spotme-train`'s `me` (log_workout, settings_save) had no `shows_up` or `kept`, so logging a workout
  wiped the pill and the You line; both functions now share one `meView` (`_shared/lockin.ts`). (4) `refreshRely` wrote
  zeros when a read failed, and sent every session id a member was ever locked into in one URL; it now writes nothing on a
  failed read and reads ids 100 at a time. (5) A badge never expired without new activity; the cron also recounts badge
  holders not recounted in a day (200 a run). The demo's sample badges (Maya, Dev) now come from a sample record added to
  what the store counts, so the Moderate card agrees with the badge; the e2e asserts the exact record
  ("0 kept · 0 late · 1 no-show, of 1 counted"). Tests: `LS7.3#4` and the RLS check in test-sql; test-lockin LK5 review
  x3; test-train `me` shape; test-demo LK5 review x3; e2e scan#65 scan#92 LK5.

- Dec 2026 (Slice LK5): **No-show reviews never reached the Moderate tab (scan #65, #92), and Shows up didn't exist.** A
  "Didn't show" review only emailed `MODERATOR_EMAIL`, so with email off (#4) no moderator ever saw it. `review` now also
  files a `lift_reports` row (subject the partner, reason "No-show", details the note; a second no-show of the same person
  by the same reviewer is already in the queue while the first is open, the unique key; see the LK5 review entry for a
  closed one), and the demo does the same. Shows up: `refreshRely`
  (`_shared/lockin.ts`) counts a member's commitments with the shared `commitsOf` / `commitOutcome` / `reliability` /
  `showsUp` (`levels.js`, SPEC 4.7) and writes `lifters.shows_up` and `lifters.rely`, after a lock ends, a call-off, a review
  and in the reminders cron (check-in closed in the last 24 h). Only the boolean leaves the server: a quiet pill on Partners
  rows, request cards and profiles (a 44 px button that explains itself), my own line on You ("2 of 5 sessions kept toward
  your Shows up badge.", no number once 5 are kept), and the counts on a reported member's Moderate card. The late warnings
  (Can't make it, Leave, Call it off with someone locked in, Remove) now say late exits count against the badge. Demo: the
  two past Test Days carry check-ins, so You reads 2 of 5; Maya and Dev have the badge. Tests: `LS7.1#24`, `#25`, LK5
  `commitsOf`, `relyLine`; `LS7.2#56`, `#96`, `scan#65 scan#92`; demo LK5 x3; e2e LK5 (You, rows, profile at 320/390/1280,
  the request card, the Moderate tab).

- Dec 2026 (GF review): **the gate grew for groups, drew a dot, counted seats wrong and said "and N more."** A session
  with 2 or more people on the right stacked their rounds in one column and grew the scene to 116 to 152 px, so `I'm
  here` slid under the bottom bar at 320; the rounds now sit in a 2 x 2 grid and the scene is 80 px for everyone (e2e
  `BL-GF 320` now also draws a 5-seat group I host). Before check-in opened, the empty ring's round cap painted a coral
  dot at 12 o'clock; the ring is now hidden until check-in opens. Open seats came from the people the inbox sends, which
  leave a blocked partner out (G6), so a seat a blocked partner holds read "An open seat"; they now come from the
  server's `spots_left`, as on the board. The screen-reader sentence ended in a lowercase "and 2 more." that hid what
  the +N held; it now says "1 more asked to join. An open seat." (open seats counted once, drawn or not).
- Dec 2026 (Slice GF): **the Locked in card's countdown was a line of text, and GatewayFlow was unused** (BL GatewayFlow,
  MASTER_PROMPT step 6; KNOWN #29's "the ring is a text countdown"). The card's top is now the gate (`js/gate.js`): one
  dotted stream per person into a plate with the countdown, the check-in ring and a tick when everyone is here, each
  stream styled by that person's state. The prototype's 320 px issues are fixed: the separate pill row and time line are
  gone (the section heading already says Locked in; time and gym share one line, the gym gives way), so `I'm here` sits
  above the bottom bar on an iPhone SE (e2e `BL-GF 320`), and the track labels never wrap. Left for later: the open-seat
  gate on an empty Sessions tab (BL's second placement; LS 5.3's empty state already has one coral).
- Dec 2026 (G6 review): **scan #127, the recipient half**: `inbox` reads my received messages by `recipient_id` and
  the only index leading with it was partial (unread), so that read scanned the table. `lift_messages_received
  (recipient_id, created_at desc)` serves it and the account-delete cascade (test-sql GC-Q1 part C now checks both
  inbox reads plan on an index). **A block's own notices vanished for the blocked member**: they carried the blocker as
  actor, and Sessions drops a blocked actor's notices, so "You're no longer in Ana R.'s session" was emailed but never
  shown. They now carry no actor (the name stays in facts; the blocker's id never reaches them) (test-levels G6
  notices, test-lockin GC-S26 reads B's Sessions). **The session chat had no way in from T+30 min to T+3 h** (the
  Locked in card leaves at T+30): Sessions has a "Session chat" line with `Message {name}` until the chat closes
  (`chatsAfterCard`, `sessions.chats`), and You > Profile > Privacy > Blocked has `Open chat` beside Unblock while the
  blocker's closed thread is readable (`blocks[].chat`, 30 days after the block) (test-levels, test-lockin G6 review,
  e2e G6 review at T+31 and GC-E19). The blocker's closed-chat sentence read "You blocked Maya L.. Unblock"; one
  full stop now (e2e GC-E19).
- Dec 2026 (G6): **scan #127** `lift_messages` had no index for a pair's thread: `lift_messages_sent (sender_id,
  recipient_id, created_at desc)` (test-sql GC-Q1); the recipient direction came in the G6 review (above). Session chat: the person you're locked in with can be messaged from
  the Locked in card, six quick replies first, typing once they've answered, 200 characters and no contact details,
  closed 3 hours after the start. Block or report sits in every chat's header; `lift_block` / `liftBlock` end pending
  and accepted connections, waiting asks and future sessions between the pair, and blocked pairs leave the board,
  pulse, member profiles and Sessions; You > Profile > Privacy lists them with Unblock (test-levels GC-L1..L5,
  test-lockin GC-S9..S17, S26..S29, S31, S32, test-sql GC-Q3..Q5, e2e GC-E14, GC-E19).
- Dec 2026 (LK4 review): the soon-phase note "Check-in opens" used the viewer's clock while the card's time and the
  server's "Check-in opens at" sentence use the gym's; it now uses the gym's and names the zone when the clocks differ
  (e2e `time zones: the joined session card`). "You're here. Waiting for Dev P.." lost its double full stop (e2e LS
  e2e#10). SPEC 5.4 `over`: a session I never checked in to now reads "Check-in closed" under Review your partners for a
  day after its start (`to_review` sends `session.me_here`, server and demo; test-lockin LS7.2#51/#52, test-demo LK4,
  e2e LS e2e#13 SPEC 5.4 over). The now-bar's line is no longer a live region rewritten every 30 s: the bar is announced
  once through a hidden status line (`#nbLive`) when it appears and on "You're here", and a redraw with the same words
  leaves the line alone (e2e LS e2e#25).
- Dec 2026 (LK4): **scan #27** a locked session vanished from Sessions the minute it started: it now stays, in its
  check-in phase, until 30 minutes after the start (e2e `scan#27`). **Scan #37** reviews (Didn't show included) opened at
  the start minute: `to_review` / `review` now open them at the start only once both people checked in, otherwise 30
  minutes after (`reviewReady`, 409 "Reviews open 30 minutes after the start, or at the start once you've both checked
  in."; test-lockin LS7.2#57, #107).
- Dec 2026 (LK3 review): **six findings, all real.** (1) The demo's `Can't make it` on a private session (the seeded Leo
  one) said "Your spot opens up again" and toasted "Your spot is open again" though the whole session ends with its only
  partner (R7): it now says "The session is off for both of you." / "You're out. That session is off." (e2e#12). (2) A
  ban or account deletion told the *recipient* of the released member's ask "Your ask to … closed.": `lift_release` and
  `liftRelease` now return `other_asked`, and `noticesFor('release')` tells only an asker (SPEC A5; test-lockin #90,
  test-levels, SQL parity). (3) `mod_resolve` ban: a failed release said "Nothing was changed" after `banned_at` was
  written; it now says "The ban is saved, but their sessions couldn't be released just now. Try again." (retry is safe;
  new lock-in test with a failing `lift_release` in the mock). (4) A moderator's take-down of a session that was already
  called off or over didn't set `hidden_at` on the server (the demo did): `lift_call_off('removed')` and its twin now
  hide it at any time (S6b; test-sql). (5) `Edit note or spots` left who it's for and the Test day chip on once people
  had asked, and the server then refused the save: they are off now (`post.frozen`), and the sentence says "the time,
  place and who it's for are fixed" (e2e#16). (6) At 320 the host's Locked in title could start a line with ", Rhea K.":
  each name keeps its comma in a no-wrap `.lk-nm` (e2e host of several).
- Dec 2026 (Slice LK3): **backing out, the host's edit rules and releases.** `Can't make it` on a Locked in card has
  six optional reason chips ("Tell {Host} why") and shows the late warning up front once the session is under 2 hours
  away (or as soon as it gets there, the 30 s ticker); one yes then sends `late_ok: true`, so the late flag is honest. A
  host of several sees each person with `Remove` (they're told; late clause inside 2 h). `Edit note or spots` disables
  gym, day and time once someone is locked in and says so; Delete / Call it off sentences name who will be told.
  **Hosts weren't told when a partner deleted their account** (scan #90): `delete_account` now runs `lift_release`
  first (hosted sessions called off and everyone told, rows cancelled with a `partner_out` to the host, asks closed);
  a **ban** (`mod_resolve`) releases the same way (scan #9, #47); a **moderator's hide** takes a session down with
  `lift_call_off('removed')` and tells everyone, while three reports only hide it (scan #76, session and lock half);
  call-off stays idempotent through `tell`'s unique key (scan #85). JS twin `liftRelease` in `js/lockin.js` (demo and
  mock), parity in `server/scripts/test-sql.mjs`. Tests: `test-lockin.mjs` LS7.2 #25-#41, #89-#91, #100, #104;
  `test-levels.mjs` release notices; `test-demo.mjs` Leo seed, ban, hide; `test-inbox.mjs` `offWords`; e2e LS e2e#12,
  #16, the auto late warning, host of several.

- Dec 2026 (Slice LK2c review): three demo gaps. **Sample people still asked to join a post moved from a sample gym to a
  real gym** (or made instant) before they asked: an edit now drops their queued asks, and `runAutos` checks the session
  is still mine, open, not instant and at a sample gym before any ask lands (GC Δ L18). **The daily reseed threw away
  Dev's seeded "tag me" workout** (`w-tagme`), so from the second day the confirm-a-partner flow was gone: the reseed
  now keeps it with its confirmed state (scan #44). **The confirm count still counted Test Day results with no 14-day
  window** (the second half of scan #12): `toConfirm` and `testDays` now read one `myTestDays` (open, not hidden, started
  in the last 14 days), the server's `myTestDayIds`. Tests: `scripts/test-demo.mjs` (GC Δ L18 moved post, scan#12 #44,
  scan#12 window).
- Dec 2026 (Slice LK2c): the demo now requests and locks in like the live site, on the same `js/lockin.js` twins (store
  `db.v` 3). Spot me on a sample session sends a request; Maya locks you in, Rhea goes with someone else, Jonah never
  answers and the request runs out; a Test Day or a post under 2 hours away is in at once. A banned member can't post or
  join in the demo either (scan #120). Demo toasts no longer promise emails or that anyone "has been told", and a report
  says it stays on this phone (scan #66). The seeded board no longer breaks with the clock: Maya's session is at least
  3.5 hours out and the store reseeds when no sample session is ahead, carrying the visitor's own sessions over (scan #12,
  #44). Sample results never name the lifter as their own witness and confirmations stay under the monthly pair cap; the
  Test Day has its own host, so no sample host has two open sessions (scan #22, KNOWN #17). A double tap on Spot me no
  longer lands on the Report button of the redrawn row (scan #121), and "· 3 left" never starts a line on its own
  (scan #109). Tests: `scripts/test-demo.mjs`, LS e2e #4–#7, #23.
- Dec 2026 (Slice LK2b review): four holes the review found in LK2b's fixes. **A join/cancel loop still emailed the host
  every time** on an instant session (a Test Day, or any post under 2 hours away in its 5-minute grace): each cancel was a
  new `partner_out` notice with its own email, and a re-join after a cancel wrote no notice, so the host's Recently ended
  on "can't make it" while the person was locked in again (scan #84). `tell()` now emails `joined` and `partner_out` once
  per person per session (`sent_messages` `joined_mail` / `partner_out_mail`); the in-app rows stay one per event, and
  `joined` is keyed by time, so a re-join shows. **The host lost the reminder after a session moved** once its lock
  ended (the lock can end, then the session can move): the reminder key now holds the start time (scan #35). **The demo
  moved a started session** (live refuses): demo Edit now refuses with the live sentence, and demo Delete uses the live
  "It's already started. Say how it went in the review." (scan #6's demo half). **Sessions kept offering Edit and Delete
  on a started session** until a reload: the minute timer now redraws Your sessions too, so it leaves the list (scan #6's
  page half). **A private (ask) session's typed gym name reached the public `typed` list**, signed-out visitors included:
  the query now keeps board sessions only. Tests: `test-lockin.mjs` `LK2b review scan#84`, `LK2b review scan#35`,
  `LS7.2#42` (typed); e2e `scan#7` (demo edit refused), `scan#6 a started session leaves Sessions within a minute`.

- Dec 2026 (Slice LK2b): **request and lock on the server** (scan #6, #28, #49, #73, #84, #85 (the Delete/Edit half),
  #35, #45, #89, #126, #95, #8 for members, and KNOWN #30 of LK2a). Once a session has started nobody can leave it,
  withdraw from it or delete it ("It's already started. Say how it went in the review."), so the pairing stays for
  reviews and no-show reports; the demo's Leave refuses a started session too. Every notice is written once per person
  per event (`lift_notices` key), so a join/leave loop or two Delete taps at once email nobody twice; the "can't make it"
  email goes only for a lock, and a re-request after a withdraw never emails the host again (the join/cancel loop on an
  instant session was closed in the LK2b review, above). A session with someone locked in can't move (#35; the review
  added the start time to the reminder key for a lock that ends before a move). The actions call the LK2a functions, so double booking (#45),
  who-it's-for changes (#89, #126), the call-off `updated_at` (#95) and a deleted host's record (#8, C27; "Member" on the
  page) now hold for members. A waiting or declined requester never counts as a partner (board, reviews, Test Day
  results, calendar, reminders, presence pairing). Tests: `test-lockin.mjs` (50), `test-levels.mjs` `LS7.1#26-#29`,
  `test-spotme.mjs` LS 7.0 rows, `test-train.mjs` (C27 on account delete); e2e `LK2b live: Spot me on a request session…`.

- Dec 2026 (Slice CS1 review): four review-sheet follow-ups. **A send kept running after the sheet closed answered the
  next person's sheet**: Send, Escape, open someone else, and the first reply showed "Review sent" for the second person
  (who was never reviewed), or put its error under their controls, and their sheet opened disabled. Each send now belongs
  to the sheet that started it (`seq` in `js/reviews.js`); opening someone else lets go of the pending state, a late
  success just refreshes the list and a late failure says so in a toast. **Skip on the Note step cleared the note before
  sending**, so a failed send lost it (B41) with the counter still showing its length; the note now stays until the send
  succeeds. **Review sent made the sheet jump** (25 px at 320, 89 px at 390) because the footer was hidden; See their
  profile and Done now sit in the sticky footer, so the sheet keeps one height on every step. **The focus ring on the
  full-width outcome buttons and chips was clipped at the sides** by the panels' `overflow: clip`; the panels now have
  6 px of inline room. e2e `CS1 review: a send still running…`, `CS1 review: Skip … keeps the typed note`, `BL-M18` now
  also measures Review sent (390 in `BL-B31`, 320 in `BL-B32`), `BL-B29` checks the ring's room (320 and 390). A
  test-only `window.__rvTest` (`delay`, `fail`) is read by the demo `review` call only.
- Dec 2026 (Slice CS1): **the review sheet keeps your place, sends once and shows its errors** (BL review-stepper; scan
  #118, the review-outcome part). Picking an outcome no longer rebuilds the buttons (focus stayed on `<body>`) or replays
  the slide (B26/B27); the stepper is built once, so its line fills by `transform` and only the step just finished pops
  (B28/B38/M19), with `aria-current="step"`, "(done)" for screen readers and a "Step 2 of 3: Shout-outs" label (B35);
  after "Didn't show", Shout-outs and Note read as skipped (dashed, "(skipped)"), never done (B39). Slides are 220 ms,
  transform/opacity only (B37). Send has a pending state and a guard; Back and Skip wait too (M15/B31: two taps used to
  give "Review sent" with "You've already reviewed them" under it). The error sits under its control, above the sticky
  footer, the note checks itself with `checkReview` before the round trip, only that control shakes, and it clears on
  edit (M12/M16/B29/B30). The note has a real label, its hint and error (`aria-describedby`, `aria-invalid`) (M21/B34);
  Skip is 44 px (B33); no ping disc under reduced motion (B32); focus lands on each new step's heading (the note on a
  mouse), on "Review sent", and after closing on the next person to review or the Sessions heading (M13/B36); closing by
  accident and reopening the same person keeps your answers and note (B41); every step shares one grid cell, so the sheet
  keeps one height (M18; no exit animation). Left for G7: the Done step's buttons (Keep / Review next, BL M14). e2e
  `BL-B26`, `BL-M13`, `BL-M18`, `BL-B41`, `BL-B31`, `BL-B39`, `BL-B29` (320 and 390), `BL-B33`, `BL-B32`.
- Dec 2026 (Slice LK1b review): four presence bugs. **A late poll answer overwrote a tap**: a heartbeat answered before
  "Online" (or "Hide me") but delivered after it drew the old status for up to 2 minutes; `js/inbox.js` now numbers each
  pulse and draws only the newest answer, and drops a heartbeat that left before the latest status tap. **Phones never
  saw the status lines** (the strip's line was `display:none` under 720 px): they show now as one short line ("Spotter ·
  32m", "At Iron Works" without the city; the full line stays the title and the screen-reader text). **"At the gym"
  during a spotter ask at another gym jumped to the home gym**: it keeps the gym you're showing now. **The demo went
  empty for a returning visitor** (sample presences were stamped only once): they are stamped again once their 90
  minutes are over, and Rhea's heartbeat refreshes signed out too. Also: the 30-writes-a-minute brake held "Hide me" and
  the sign-out `away` (the member stayed listed with no error); backing out is now never held (SQL `presence_pulse` and
  `js/lockin.js`). Tests: `test-lockin.mjs` LS7.2#78 (31st write as hidden / away), `test-sql.mjs` LS7.3#5 (brake steps
  in the parity run), `test-levels.mjs` presence lines (short form); e2e `LS e2e#17`, `LS e2e#28` (visible line),
  `LK1b review: a late heartbeat answer…`, `…At the gym during a spotter ask…`, `…the same phone hours later…`,
  `320: every status line…`.
- Dec 2026 (Slice LK1b): **real presence** (P0 #1). Online / At the gym / Need a spotter now come from the server: one
  polled `pulse` action (`spotme: pulse`, SQL `presence_pulse`, table `lifter_presence`) replaces the artifact room, which
  let a page claim anything. You're hidden until you pick a status; At the gym shows 90 min, a spotter ask 45 min, Online
  2.5 min after the last poll; sign-out sends `away`. A place shows only to someone who shares it (your home gym held
  7 days, the gym you're at, a connection, or a partner in a session within 12 h); everyone else sees "Online". Signed out
  you see counts only. Status sets: 20 per 10 min (the 21st waits; #27 closed); a new gym is one `place` (shared with the
  home gym, 1 per 10 min). The status panel's 15 px "At the gym" field is gone: the gym picker asks "Where are you
  training?" (P2 #23 closed). Tests: `server/scripts/test-lockin.mjs` LS7.2#71–#78, #93–#95, #98, #99, LS-I9;
  `server/scripts/test-sql.mjs` LS7.3#1/#3/#4/#5 (parity with the `js/lockin.js` twin on Postgres);
  `scripts/test-levels.mjs` LS7.1#1/#12/#14/#22/#23, LS4.6; e2e `LS e2e#17`, `#26`, `#28`, `GC-E9`, `live signed in`,
  `spotter ask clock`.
- Dec 2026 (Slice LK1a): **tests couldn't move time on the server.** The edge functions read `Date.now()` / `new Date()`
  in the board filter, the review window, call-off, the calendar feed, reminders and the rate limits, and the mock had a
  clock of its own, so a test that moved time moved only half the code (SPEC D21). Now everything reads
  `server/functions/_shared/clock.ts`, which the mock moves (`db.at`, `db.tick`, `db.realTime`); inserts take
  `created_at` and `request_log.at` from it. Production behaviour is unchanged (`Date.now()`). A test fails if any edge
  file (the `.ts` code and the shared `.js` rule files it imports) reads the wall clock outside `clock.ts` (`Date.now`,
  `Date.now ()`, `new Date`, `(new Date)`, `new Date()`; only the `.js` helpers' `now = new Date()` default is let
  through), or calls a shared rule helper without `now`; call-off's written `cancelled_at` is checked against the clock. Tests: the five in
  `server/scripts/test-lockin.mjs` (new). The `set` (presence) action SPEC 7.2 #107 names arrives with LK1b, so its
  "21st in 10 minutes" check is proven today on the 10-minute wall-read limit and the home-gym place limit (open #27).
- Dec 2026 (Slice G3): **an empty gym was a dead end** ("Nothing matches yet" when a gym had no sessions, KNOWN #20's
  empty state for this screen). Partners now opens on the gym kept on this phone or the home gym, in sections (AT {gym},
  WITHIN 5 MI, FARTHER AWAY behind Show 12 more; SAMPLE / OTHER SESSIONS), and an empty gym offers "Post a session here"
  (coral only with no row under it) or, with a session already up, "Edit it". Tests: e2e `GC-E1 (sections half)`,
  `GC-E12`, `G3 live sections`, `G3 Post a session here …`.
- Dec 2026 (Slice G2 review): **demo-era sample gyms can't reach the live board.** The demo origin becomes the live site
  once `js/config.js` is filled in, and phones kept `spotme.recentGyms` / `spotme.lastPostGym` from the demo: the live
  picker showed "Recent: Sample Barbell Club", Post pre-filled it, and the server took the label as typed text. Now
  `isSample`/`usablePick` (`js/gympick.js`) drop sample picks live (Recent, `gymSub`, the Post pre-fill in `board.js`),
  and `checkGymText` (`js/gyms.js` + `_shared`) refuses a sample gym's label or name ("Sample gyms are only in the demo.
  Pick your gym from the list."; `SAMPLE_LABELS`, kept equal to `SAMPLE_GYMS` by a test); the demo still picks them by
  id first (`demoPlace`). Tests: `G2 review: a demo sample gym's text…`, e2e `G2 review live` and `G2 review demo`.

- Dec 2026 (Slice G2): **gyms are picked, not typed, and two branches of a chain stay apart.** Partners and Post use the
  gym picker (`js/gympick.js`): a short list (at most 12) and one search over the LA/OC directory; sessions store
  `gym_id` and `gym_key` (`'id:'+id` or `'tx:'+typed key`), set only by the server's `placeFrom`, and "same gym" is an
  equal key. A listed gym's label is written by the server, so a real address with a house number ("Exercise Fitness 365"
  at 17043 Lakewood Blvd) is no longer refused as a phone number; a chain's bare name ("24 Hour Fitness") is refused as
  typed text; a closed or retired gym is refused unless it's the one already stored. The demo's people train only at
  three clearly made-up sample gyms (`s0001`-`s0003`); two of the old sample names were real gyms. Old demo stores are
  upgraded. Tests: `GC-S1`-`S4`, `S6`, `GC-Q1`/`Q2`, `GC-G23`, `GC-7`, e2e `GC-E1`-`E8`, `GC-E22`.

- Dec 2026 (Slice G1 review): **four gaps the G1 review found.** (1) The "Snap Fitness" fix opened a hole: a dot after
  an ordinary word counted as the end of a word, so "ig fitness.maya", "snap gym.rat22" and "ig the.maya" passed the
  contact rule. The word after a handle word must now end with no letter, digit, "_" or ".letter" after it
  (`js/levels.js` + `_shared`); test `G1-contact rule`. (2) A gym typed with no Latin letter ("코리아타운 헬스장", "健身房")
  got the key `tx:` (the SQL check in G2 would refuse it, and every such gym would be "the same gym"); "!!" and emoji
  too. `fold` now keeps letters of every script, and text with no letter or digit is refused ("Add the gym or place.")
  and has no key; test `GC-G28 a name in any script`. (3) `cleanStreet` cut street-name parts: 24 rows lost a direction
  or a lettered avenue ("1800 E Avenue J" → "1800 E Avenue", "43001 10th St W" → "43001 10th St") and one kept a unit
  in front ("5, 17795 Sky Park Cir"); 8 labels used them ("Planet Fitness · Lancaster, E Avenue"). Fixed, the rows
  re-cleaned at the same ladder rung, their pre-release shipped.json entries rewritten; test: every registry street is
  `cleanStreet` of its source (GC-G2). (4) The data didn't say which rows were checked beyond the dataset (189 shipped
  chain clubs are dataset-only), so G2's short list couldn't keep them out as the owner decided. The data now ships
  `verified` (285 ids) and each gym has `.verified`; the header, README and LICENSES.md say "many chain clubs were
  checked", not all. Test `G1-verified`.
- Dec 2026 (Slice G1): **the chain "Snap Fitness" read as a Snapchat handle.** `contactIn("Snap Fitness · Orange")`
  returned "Snap Fitness", so six real gyms' labels would have been refused as contact details. "fitness" and "gym" are
  now ordinary words after a handle word (`NOT_HANDLE`, `js/levels.js`); "snap fitnessmaya" is still caught. Test:
  `G1-contact rule` in `scripts/test-levels.mjs`; the directory build fails on any label the rule trips (GC-G1).
- Dec 2026 (Slice 1c review): **four gaps the Slice 1c review found.** (1) scan #23's second half: an open message
  thread polled `thread`, `connections` and `inbox` every 5 s, because `thread` counted as a write that emptied the shared
  reads and `drawThread` redrew the counts on every poll. Now opening a thread drops only the shared inbox, and the counts
  are redrawn only when the thread changed: an open thread asks for the thread alone. (2) scan #1 on the installed app:
  if iOS closed the Home Screen app while the member read the email, sign-in reopened on the email field and a second
  send got 429 with no field for the code. The email a code went to is kept for the hour (`spotme_signin_email`,
  `pendingCode()`), so sign-in reopens on "Type the code we sent to {email}. Or send a new one."; a 429 on the send also
  asks for the code ("An email was just sent to {email}. Type its code here."); a failed send or a sign-in forgets it.
  (3) scan #2: a 429/5xx from `/token` now holds that refresh token back for the minute, so the calls made during a bad
  minute send no more refreshes (they used to send one each). (4) scan #116: with storage full, the page's own copy now
  wins over the older one the browser still holds, so a refreshed token is used (it used to resend the spent refresh
  token and sign the member out) and the demo's kept changes show. Not taken from the review: removing the stored copy
  when a write fails; after a reload an older demo store beats an empty one, and for tokens the outcome is the same.
  Tests: `scripts/test-auth.mjs` `scan#23 opening a thread drops only the shared inbox …`, `scan#1 a code sent from here
  in the last hour is still asked for after a reload`, `scan#1 a 429 from the email send …`, `scan#1 signing in with the
  code clears the pending email`, `scan#2 refresh: during a bad minute, more calls send no more refreshes`, `scan#116
  storage full: a refreshed token is kept in the page …`; e2e `scan#23 live: an open thread polls only the thread`,
  `scan#1 a reload keeps the code field`, `scan#1 a send refused with 429 asks for the code that already went`, `scan#1 a
  send that fails (not 429) leaves no code to wait for` (320 and 390), `scan#116 storage full: a change kept in the page
  shows …`.
- Dec 2026 (Slice 1c): **The page, offline, and sign-in on the installed iPhone app** (scan #1, #2, #4, #5, #29, #96,
  #97, #98, #100 (all but the "Show me as" switch, which the presence slice rebuilds), #112, #113, #114, #115, #116, #13,
  #23, #67, #119; open P2 #19 and #21). Live sign-in emails a 6-digit code: it's typed in the sheet (`POST /auth/v1/verify`),
  so sign-in finishes inside the Home Screen app; the link still works on a computer. The email template must carry
  `{{ .Token }}` (owner step in `CONNECT.md`). One token refresh at a time; offline, 429 and 5xx keep the tokens and retry
  in a minute, only a 400/401 signs out, and the page says "You've been signed out. Sign in again."; tokens another tab
  rotated are adopted. A `#access_token` link from a sign-in this device didn't start in the last hour asks "Sign in as
  {email}?" first. Board, connections, inbox, test_days, to_review, to_confirm and reviews_wall share one request for 5 s
  (any write clears that). The board reloads after a refused Spot me, on entering Partners/Sessions and on coming back to
  the app, at most every 30 s. Sign-out and Delete account redraw the view you're on. The Edit sheet always offers the
  session's own time. Back closes the top sheet (one history entry while sheets are open; `nav()` waits for it). Spot me
  while signed out becomes "Join {host} for {focus} · {when}?" on the row after sign-in (kept across the link's reload,
  dropped after 30 minutes, never sent by itself); log, comment, message, report and post reopen their sheet. A toast
  with a sheet open shows inside the sheet. Demo: a save the browser refuses says "This browser isn't letting Spot Me
  save. Check private browsing or storage settings." instead of "Signed in"/"Posted"; the samples still show. CSS: long
  gym names wrap, leaderboard values drop under the name below 480 px, the comment bar sits on the sheet's edge, 44 px
  targets (Partners Report and Spot me, feed actions, small chips, standalone links, steppers, summaries). Service worker
  (`spotme-v8`): installs past the HTTP cache, our files are fetched `no-cache` and fall back to the cache only when the
  network fails, the 2.5 s fallback is for opening the app only and such a launch gets its code from the same release;
  all icons and the font files are cached; `build-worker.py` sends `no-cache` for `/js/` and `/css/`.
  Tests: `scripts/test-auth.mjs` (14: `scan#2 …`, `scan#1 verify code stores tokens`, `scan#67 …`, `scan#23 …`); e2e
  `scan#1 live sign-in shows the code field`, `scan#115 Back closes the sheet and keeps the view`, `scan#5 sign-out redraws
  the current view`, `GC-E13 Spot me while signed out → confirm after sign-in; 31 min old → nothing sent`, `scan#114 Log
  … reopens`, `scan#116 storage blocked …`, `scan#96 …`, `scan#97 …`, `scan#98 …`, `scan#100 …`, `scan#29 …`, `scan#4 …`,
  `scan#23 live: one page load …`, `GC-D26 …`, `scan#112 a new SW serves the new JS with the new page`.
  Still to prove on the real project and phone: the code arriving and working inside the installed app (CONNECT.md),
  refresh-token rotation with two tabs and a 503.

- Dec 2026 (Slice 1b review): **What the Slice 1b review found** (scan #75/#53, #7, #55/#79, #59, all reproduced on the
  mock first). Dismiss no longer undoes a moderator's hide: it clears `hidden_at` only when no report on that thing was
  ever actioned, and a hidden comment or a hidden or called-off session can't be reported again (404; the demo refuses
  hidden workouts too). A host can't delete a session once it has started ("This session has already started.", 409),
  so a finished Test Day's witnessed results can't be wiped; Verified maxes also keep results of a session whose cancel
  is stamped after its start. Two `calendar_link` taps at once make one link: the write only lands while there's no hash
  (`.is("feed_token_hash", null)`), the loser gets the 409, and the button is off while the call runs. Changing your
  profile's sex while you host an upcoming Women only / Men only session is refused ("You're hosting a one-group
  session. Change it to Everyone first."). The demo mirrors all four. The mock's `update().select()` now returns the
  rows it changed, as PostgREST does.
  Tests: `scan#75 dismiss never undoes a moderator's hide`, `scan#7 a cancel stamped after the start…` (train);
  `scan#55 two calendar_link taps at once`, `scan#59 changing your profile…`, `scan#7 deleting a Test Day after it
  started…`, `scan#75 a session a moderator took down…` (server); e2e `Slice 1b review: the demo keeps…`, `scan#55 the
  feed button is off while the link is being made`.

- Dec 2026 (Slice 1b): **Moderation, Test Day results, privacy of reads, the calendar link, disconnect** (scan #7, #86,
  #58, #85 (the `record_result` half), #11, #54, #15, #78, #53, #75, #63, #47, #9, #76 (the read filters), #55, #79, #52,
  #59, #21, #56, #80, #129). A Test Day the host called off, or one taken down, is no longer listed, takes no results
  ("That Test Day was called off.") and its results leave Verified maxes; one pending result per lifter and lift
  (`test_results_one_pending`), so a double tap stores one row. "Only me" tags nobody, and an older tagged one never
  reaches the partner's confirm box or `confirm_workout`. A moderator's "keep it off" (`rejected_at`) holds on every board
  and refuses a later confirm. Dismiss puts back the session, workout or comment the reports hid; reports from banned
  members don't count toward the 3-report hide; a banned member can't rename; a banned member's workouts and comments
  aren't served to others; a banned host's session leaves the board, can't be joined (`lift_join` answers `gone`) and
  sends no reminders. The calendar feed link is made once ("Create my feed link"); after that the button is "Replace my
  feed link (the old one stops working)" behind a confirm (`calendar_reset`), and the box shows in the demo too.
  `disconnect` never deletes: my request becomes `withdrawn`, a connection `ended`, a declined request stays declined
  (the asker just stops seeing it as pending), nobody is told, 20 a day; asking again reuses the row with no email.
  Women's/Men's boards list only members who switch on "Show me on the Women's/Men's boards" (profile sheet, off by
  default); member views no longer carry sex (your own still does); a Women only / Men only session needs a host whose
  profile is in that group, the post sheet offers only that option and says it shows. The schema adds the role check on
  the upgrade path. "Anyone can report a result" is gone from the Test Days explainer.
  Still open from these findings: banning a member doesn't yet call off their upcoming sessions or take them out of
  sessions they joined (LK3, `lift_release`); hiding a session doesn't email its partners (#76); the owner of auto-hidden
  content isn't told (#53); Delete/Edit double emails (#85, LK2b).
  Tests: `scan#7`, `scan#85`, `scan#11`, `scan#54`, `scan#53`, `scan#63`, `scan#47`, `scan#21` (train);
  `scan#63`, `scan#47`, `scan#55`, `scan#52/GC-S23/GC-S24(disconnect)`, `scan#21`, `scan#59` (server); new
  `server/scripts/test-sql.mjs` on PGlite: `LS7.3#1`, `LS7.3#4`, `scan#129`, `scan#85`, `scan#47`; e2e `scan#55`, `scan#58`,
  `scan#21`, `scan#59`.

- Dec 2026 (Slice 1a review): **What the Slice 1a review found** (scan #69, #3/#82, #0/#46/#72, #51, #62, all still
  reproducing). Refused calls no longer use up the allowance: `guard.ts` splits `tooMany` into `atLimit` (looks) and
  `noteCall` (writes), and `post`, `edit` and `join` write only after the database said yes, so five "You already have an
  open session" refusals and a full session cost nothing. `disconnect` has a limit (60 an hour). The public reads
  (`board`, `member`, `connections`; `feed`, `comments`, `progress`, `member_workouts`, `test_days`) share one generous cap,
  300 per 10 minutes per member (per IP signed out). A returning member who signs in on a new device (or the home-screen
  app, which has its own storage) keeps their name: `arrive()` sends the typed name only when the account is still
  "Member", and the sign-in hint says "Already a member? Your saved name is kept." **One-time step on deploy:** the
  schema's upgrade block now renames members whose name is their email's local part (the old fallback) to "Member", so
  they're asked for a name; it is safe to re-run (a member who typed their email's local part as a name is asked again).
  The contact rule passes dash, slash and bracket weight ladders ("135-185-225-275", "(100 102.5 105)") and catches
  "ig mayalifts", "insta maya_lifts_22", "maya@gmail", "youtu.be/…", ".us" domains, "06 12 34 56 78", "714 555 01 34" and
  phones written with en dashes, slashes or underscores; ordinary words after a handle word ("snap the hips", "ig story")
  still pass. Tests: `scan#3 scan#82 …` (server), `scan#69` (train), `scan#0 the schema upgrade…`, `scan#51`, `scan#62`,
  `GC-L11` (levels); e2e `live sign-in on a new device…` (both cases). Schema checked twice on a scratch Postgres 16.

- Dec 2026 (Slice 1a): **Names, the contact rule and rate limits** (scan #0, #46, #72, #50, #88, #16, #51, #62, #3, #31, #48,
  #82, #93, #125, #71, #69, #70, #83; the email half of #90). A blank sign-in name is stored as "Member" on both backends,
  never the email's local part; a live first sign-in on a device requires the name; `join`, `connect` and `send` refuse with
  "Add your name first…" while the name is "Member", and the page opens the profile sheet on the name field.
  `contactIn` (`js/levels.js`) reads NFKC-normalised text with invisible characters removed and any script's digits as 0-9;
  phones are 10+ digits (unless the run reads as a weight list) or 555-0134 / a leading +; handles skip weights and RPE
  (`@100kg`, `@rpe8`); spelled-out emails, `(@handle)`, more domains and "ig: name" are caught. `checkName` adds the
  handle-word list; `checkComment(…, { contact: true })` filters workout comments (partner messages stay unfiltered).
  `guard.ts` `tooMany` keys a member by id only (no email in `request_log`), a visitor by IP (skipped when unknown), counts
  before it writes and writes only calls that go ahead; `post`, `edit` and `log_workout` check the input first; the 429 says
  the real wait; `review_hide`, `delete_workout`, `delete_comment`, `remove_result`, `settings_save` and `leaderboard`
  have limits. `sent_messages.email` is dropped; `delete_account` clears the member's `request_log` rows. Both functions
  answer a malformed body with 400, a failed read of the member's row with 503, and any crash with their own 500 + CORS.
  The mock fills `request_log.at`, models SQL `like`, can fail a table's reads and rejects writes to dropped columns.
  Tests: `scan#51`, `scan#62`, `GC-L11`, `GC-L8`, `GC-L12`, `GC-S34 (demo)` (levels); `GC-S34 (sign-in half)`, `scan#3`,
  `scan#70`, `scan#83`, `scan#125` (server); `GC-S30`, `scan#69` and the account-deletion check (train); e2e
  `scan#0 first sign-in requires a name` (390 and 320), `GC-E13 (name half)`.

- Dec 2026 review: **Flaky accessibility check.** axe could run while a just-tapped status button was still fading (`.seg > *`
  transitions for .15 s) and report a 3.7:1 contrast that the colours at rest don't have. `axeClean` in `tests/e2e/smoke.cjs`
  now waits for running transitions and one-shot animations to finish (2 s at most) before every axe pass; the rules are unchanged.
- Dec 2026 review: **Live feed stuck loading.** When the server sent back an empty page with a cursor (every row it scanned
  private or a banned member's), the page asked for page 1 again without end and the skeleton never cleared. Now the cursor
  is kept even when a page is empty, a load fetches four pages at most (and stops on one that adds nothing and doesn't move
  the cursor), and if nothing shows yet the feed says so with a "Look further back" button that fetches one page per tap.
  Covered by the 4 "live feed:" checks in `tests/e2e/smoke.cjs` (section 7c).
- Dec 2026 (`bfdde21`): **#15 Accessibility pass.** The e2e runs axe-core (devDependency; `npm install` once, else one line says so
  and only these checks skip) with the WCAG 2.0/2.1 A and AA rules on every view signed out and in, at phone and desktop,
  and on every sheet the demo opens (sign in, new and full profile, post, log, workout, member signed out and in, report,
  messages, calendar, confirm, every review step, create); serious or critical fails with rule, element and summary.
  It found and the code now fixes: radio chips also claiming `aria-pressed` (now `aria-checked` only, styled the same),
  chart bars/points and calendar cells labelled without a role (now `role="img"` in a named group), avatar and
  "Online" strip buttons whose names left out their visible initials (the name is now screen-reader text, the initials
  `aria-hidden`), review buttons the same, and Elite text at 4.43:1 (`--lv-elite` 56% → 61% lightness, its badge tint
  .14 → .1: 5.1:1 and 4.6:1). Plus the iPhone "How" install button now says `aria-expanded`. Hand checks in the same
  section: every sheet is named by its own title, the toast is a live region, `aria-current`/`aria-pressed`/
  `aria-checked`/`aria-expanded` follow taps, every Tab stop on every view shows a focus ring. Reduced motion: every
  CSS animation and transition is covered by style-kit's global `prefers-reduced-motion` rule, the helix and halftone
  field check it in JS. Tests: the "a11y …" checks in `tests/e2e/smoke.cjs`.
- Dec 2026 (`c8c94f5`): **P0-1 mitigation: no false "they can see you".** `js/online.js` picks one presence source at start
  (`presenceKind`): `room` in the artifact viewer (real; behaviour and copy unchanged), `sample` in demo on the website
  (the strip is a preview: "Preview · samples", every sample person labelled Sample, "A preview with sample members", no
  "N others here now") and `none` in live mode on the website (no strip, no count; "Show me as" becomes "Right now" with
  Not now / At the gym / Need a spotter: the gym shows today's open sessions there with See them, the spotter ask says
  "Posting it puts it on the board"). A room that fails or drops falls back to the website's case. The Feed's "N lifters
  open today" card counts real board sessions and stays; the page description no longer says "See who's online".
  Tests: the "live without a room", "demo without a room" and "in the artifact viewer's room" checks in
  `tests/e2e/smoke.cjs` (live mode is booted by `openLive()`, a reusable helper with a fake Supabase host), the updated
  "status:" check, and "presence: …" in `scripts/test-levels.mjs`.
- Dec 2026 (`c8c94f5`): **#12 Spotter timer.** The 30-second countdown runs only while a spotter ask is up and the page is visible
  (`visibilitychange`); when the page comes back after the ask ended, it ends at once with its toast. The decision is
  `spotClock()` in `js/online.js`. Tests: "spotter ask clock: …" in `scripts/test-levels.mjs`; "spotter ask: the
  countdown runs while the page is shown, stops while it's hidden…" (page.clock) in `tests/e2e/smoke.cjs`.
- Dec 2026 (`c8c94f5`): **#11 Desktop status lines.** Above 720 px a strip person is 96 px wide and its status line wraps to two lines
  (clamped after that), with the whole line as its title; phones keep the one-line strip. Test: "desktop: a long status
  line in the Online strip wraps instead of being cut off…" in `tests/e2e/smoke.cjs`.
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
