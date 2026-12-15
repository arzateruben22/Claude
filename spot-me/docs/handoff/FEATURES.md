# Feature map: where everything lives

Each row: what the user sees → page code → `api.*` method (same name in `demoApi` and `liveApi`, `js/api.js`) →
server action (`spotme` or `spotme-train`) → tables. Add a row when you add a feature.

| Feature | Page code | api | Server action | Tables |
|---|---|---|---|---|
| Partner board (rows, filters, pickers, paging) | `board.js`: `drawCards`, `personCard`, `drawChips`, `setFilter`, `whenOk`, `drawGyms`; rule `matches()` in `levels.js` | `board` | `spotme: board` | `lift_sessions`, `lift_partners`, `lifters` |
| Post / edit / delete a session | `board.js`: `openPost`, post sheet handlers, `setOpenTo` (only the group that fits your profile is offered) | `post`, `edit`, `remove` | `post`, `edit` (a Women only / Men only host must be in that group), `delete` (refused once it has started); `board` and `lift_join` skip a banned host's session | `lift_sessions` |
| Join / leave (Spot me) | `board.js`: `onCardClick` | `join`, `leave` | `join`, `leave` (+ email to host) | `lift_partners` |
| "N lifters open today" card | `board.js`: `drawTonight` | (board data) | | |
| Online strip + Show me as | `online.js` (`initOnline`, `drawPanel`, `setStatus`) | none yet: artifact room only (KNOWN_ISSUES P0-1) | none | none |
| Names ("Member" until named; name before reaching anyone) | `board.js`: `openSignin` (`#sName`, required on a live first sign-in), `openProfile({ nameFirst })`, `askName`; rules `checkName`, `needsName`, `DEFAULT_NAME`, `NAME_FIRST` in `levels.js` | `signIn`, `nameRequired`, `saveProfile`; `join`, `connect`, `send` refuse while unnamed | "who is asking" block in `spotme` and `spotme-train`; `join`, `connect`, `send` | `lifters.display_name` |
| Sign-in (live: 6-digit code or link; demo: instant) and what you tapped first | `board.js`: `openSignin(why, next)`, `signinStage`, `signedInNow`, `offerJoin` (Spot me becomes "Join … ?" on the row, `.p-offer`; `spotme_then`, 30 min), `train.afterSignin`; `#sCode` in `index.html` | `signIn`, `verifyCode`, `pendingCode` (the email a code went to in the last hour: sign-in reopens on the code field), `arrive(ask)` (a link this device didn't ask for in the last hour asks first), `onSignedOut`; `refresh()` shared, retries on offline/429/5xx once a minute | Supabase Auth `/otp`, `/verify`, `/token` (email template carries `{{ .Token }}`) | `auth.users` |
| Sheets and Back | `board.js`: `openSheet`/`closeSheet` (one history entry while any sheet is open; popstate closes the top one), `nav(hash)`; `toast` draws inside the top sheet | | | |
| Fresh data, fewer calls | `board.js`: `load()` after a refused Spot me, on entering Partners/Sessions and on `visibilitychange`/`pageshow` (30 s apart) | `liveApi` reads (`board`, `connections`, `inbox`, `test_days`, `to_review`, `to_confirm`, `reviews_wall`) share one request for 5 s; writes clear it | | |
| Offline and releases | `sw.js` (`spotme-v8`: install with `cache: "reload"`, `no-cache` fetches, 2.5 s fallback only for opening the app, icons and fonts cached), `scripts/build-worker.py` (`no-cache` for `/js/`, `/css/`) | demo: `store.set` says whether the browser kept it; `saveDemo` throws `NO_SAVE` | | |
| Contact rule (no phones, emails, links, handles in public text) | `contactIn`, `plainText` in `levels.js`; `checkComment(…, { contact: true })` in `workouts.js` | every write that carries text | `post`, `edit`, `connect`, `review`, `log_workout`, `comment` | |
| Profile, stats, level | `board.js`: `openProfile`, `readStats`, `statList`, `paintSexBoards` ("Show me on the Women's/Men's boards", off) ; rules in `standards.js`, `levels.js` | `saveProfile` (`sex_boards`), `member`, `memberWorkouts` | `profile_save` (no rename while banned; no sex change that leaves you hosting the other group's session), `member` (sex only on your own), `spotme-train: member_workouts` (banned authors not served) | `lifters` |
| Connections ("Your partners") | `board.js`: `drawPeople`, `openMember` | `connect`, `respond`, `disconnect`, `connections` | same names; rows are never deleted: `disconnect` makes my request `withdrawn`, a connection `ended`, and lets a declined one go (`ended_at`); `connect` reuses the pair's row quietly (no email after a decline) | `lift_connections` (`status`, `ended_at`, `session_id`) |
| Messages | `train.js`: `drawInbox`, `openThread`, `drawThread` (live: polls the thread every 5 s; counts redrawn only when it changes) | `inbox`, `thread`, `send` | `spotme-train: inbox`, `thread`, `send` | `lift_messages` |
| Calendar (.ics, private feed) | `board.js`: `openCal`; feed box on Sessions: `drawFeedBox` ("Create my feed link" once, then "Replace…" behind a confirm) | `calendarLink`, `calendarReset` | `spotme: calendar_link` (only when none exists; two at once make one), button off during the call, `calendar_reset` (rotates); `me.feed` says one exists; `spotme-calendar` function | `lifters.feed_token_hash` |
| Partner reviews | `reviews.js`: `drawToReview`, `start`, `paint`, `send`, `memberReviews`, `drawWall` | `toReview`, `review`, `reviewHide`, `reviewsWall` | `to_review`, `review`, `review_hide`, `reviews_wall` | `lift_reviews` |
| Feed (slim cards, paging, spots, comments) | `train.js`: `drawFeed`, `miniCard`, `card`, `onWorkoutClick`, `openWorkout`, `drawComments` | `feed`, `spot`, `comments`, `comment`, `deleteComment` | `spotme-train: feed`, `spot`, `comments`, `comment`, `delete_comment` | `workouts`, `workout_spots`, `workout_comments` |
| This week's PRs helix | `helix.js` (`mountHelix`), fed by `train.js`: `drawHelix` | (feed data) | | |
| Log a workout | `train.js`: `openLog`, `drawLogBlocks`, `drawLogDays`; rules in `workouts.js` | `logWorkout`, `deleteWorkout` | `log_workout`, `delete_workout` | `workouts` |
| Confirm a tagged workout | `train.js`: `drawConfirmBox` | `toConfirm`, `confirmWorkout` | `to_confirm`, `confirm_workout` | `workout_confirms` |
| Progress (You) | `train.js`: `loadProgress`, `drawYou`, `weekChart`, `liftChart`, `calendar`, `bests` | `progress` | `progress` | `workouts` |
| Leaderboards | `train.js`: `drawBoards` (Women/Men filter lists only members who opted in; a note links to the profile switch) | `leaderboard` | `leaderboard` (skips rejected workouts and results of called-off or hidden Test Days) | `workouts`, `test_results`, `lifters.show_on_sex_boards` |
| Challenges | `train.js`: `drawChallenges` | (progress/feed data) | | |
| Test Days (witnessed results) | `train.js`: `drawTestDays`, `openCreate` | `testDays`, `recordResult`, `confirmResult`, `removeResult` | `test_days`, `record_result`, `confirm_result`, `remove_result` (a called-off or hidden Test Day: not listed, 409 "That Test Day was called off.") | `test_results` (one pending per lifter and lift: `test_results_one_pending`) |
| Reports | `board.js`: `openReportFor` | `report` | `spotme: report` (sessions, users) / `spotme-train: report` (workouts, comments, messages); 3 open reports from members who aren't banned hide it | `lift_reports` |
| Moderation | `train.js`: `drawMod`, `drawModFlags` | `modReports`, `modResolve`, `modFlags`, `modClear` | `mod_reports`, `mod_resolve` (Dismiss clears `hidden_at` on the subject unless a report on it was ever actioned); `report` refuses what is hidden, `mod_flags`, `mod_clear` (a rejection is final) | `lift_reports`, `workouts.flags`, `lifters.banned_at` |
| Settings, delete account | `train.js` / profile sheet | `saveSettings`, `deleteAccount` | `settings_save`, `delete_account` | all (cascade) |
| Reminder emails | n/a | n/a | `spotme-reminders` (hourly pg_cron) | `sent_messages` |
| Install / offline | `app.js`, `sw.js`, `manifest.webmanifest` | | | |
| Routing | `board.js`: `route` (`VIEWS`, `ALIAS`), `drawAll`, `load` | | | |

Rate limiting for every write and the public reads: `server/functions/_shared/guard.ts` (`tooMany`, `atLimit` + `noteCall`,
`limitKey`, `waitSentence`, table `request_log`): a member is counted by id (`what:m:<id>`), a visitor by IP (`what:ip:<ip>`,
none when unknown); only calls that go ahead are written (`post`, `edit`, `join` note the call after the database said yes).
Reads (`board`, `member`, `connections`, `feed`, `comments`, `progress`, `member_workouts`, `test_days`) share `read`, 300 per 10 min.
Method names are from `js/api.js`; check there if one is missing, and add it to both backends.
