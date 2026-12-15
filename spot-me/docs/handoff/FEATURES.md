# Feature map: where everything lives

Each row: what the user sees → page code → `api.*` method (same name in `demoApi` and `liveApi`, `js/api.js`) →
server action (`spotme` or `spotme-train`) → tables. Add a row when you add a feature.

| Feature | Page code | api | Server action | Tables |
|---|---|---|---|---|
| Partner board (rows, filters, pickers, paging) | `board.js`: `drawCards`, `personCard`, `drawChips`, `setFilter`, `whenOk`, `drawGyms`; rule `matches()` in `levels.js` | `board` | `spotme: board` | `lift_sessions`, `lift_partners`, `lifters` |
| Post / edit / delete a session | `board.js`: `openPost`, post sheet handlers | `post`, `edit`, `remove` | `post`, `edit`, `delete` | `lift_sessions` |
| Join / leave (Spot me) | `board.js`: `onCardClick` | `join`, `leave` | `join`, `leave` (+ email to host) | `lift_partners` |
| "N lifters open today" card | `board.js`: `drawTonight` | (board data) | | |
| Online strip + Show me as | `online.js` (`initOnline`, `drawPanel`, `setStatus`) | none yet: artifact room only (KNOWN_ISSUES P0-1) | none | none |
| Names ("Member" until named; name before reaching anyone) | `board.js`: `openSignin` (`#sName`, required on a live first sign-in), `openProfile({ nameFirst })`, `askName`; rules `checkName`, `needsName`, `DEFAULT_NAME`, `NAME_FIRST` in `levels.js` | `signIn`, `nameRequired`, `saveProfile`; `join`, `connect`, `send` refuse while unnamed | "who is asking" block in `spotme` and `spotme-train`; `join`, `connect`, `send` | `lifters.display_name` |
| Contact rule (no phones, emails, links, handles in public text) | `contactIn`, `plainText` in `levels.js`; `checkComment(…, { contact: true })` in `workouts.js` | every write that carries text | `post`, `edit`, `connect`, `review`, `log_workout`, `comment` | |
| Profile, stats, level | `board.js`: `openProfile`, `readStats`, `statList`; rules in `standards.js`, `levels.js` | `saveProfile`, `member`, `memberWorkouts` | `profile_save`, `member`, `spotme-train: member_workouts` | `lifters` |
| Connections ("Your partners") | `board.js`: `drawPeople`, `openMember` | `connect`, `respond`, `disconnect`, `connections` | same names | `lift_connections` |
| Messages | `train.js`: `drawInbox`, `openThread`, `drawThread` | `inbox`, `thread`, `send` | `spotme-train: inbox`, `thread`, `send` | `lift_messages` |
| Calendar (.ics, private feed) | `board.js`: `openCal` | `calendarLink` | `spotme: calendar_link`; `spotme-calendar` function | `lifters.feed_token_hash` |
| Partner reviews | `reviews.js`: `drawToReview`, `start`, `paint`, `send`, `memberReviews`, `drawWall` | `toReview`, `review`, `reviewHide`, `reviewsWall` | `to_review`, `review`, `review_hide`, `reviews_wall` | `lift_reviews` |
| Feed (slim cards, paging, spots, comments) | `train.js`: `drawFeed`, `miniCard`, `card`, `onWorkoutClick`, `openWorkout`, `drawComments` | `feed`, `spot`, `comments`, `comment`, `deleteComment` | `spotme-train: feed`, `spot`, `comments`, `comment`, `delete_comment` | `workouts`, `workout_spots`, `workout_comments` |
| This week's PRs helix | `helix.js` (`mountHelix`), fed by `train.js`: `drawHelix` | (feed data) | | |
| Log a workout | `train.js`: `openLog`, `drawLogBlocks`, `drawLogDays`; rules in `workouts.js` | `logWorkout`, `deleteWorkout` | `log_workout`, `delete_workout` | `workouts` |
| Confirm a tagged workout | `train.js`: `drawConfirmBox` | `toConfirm`, `confirmWorkout` | `to_confirm`, `confirm_workout` | `workout_confirms` |
| Progress (You) | `train.js`: `loadProgress`, `drawYou`, `weekChart`, `liftChart`, `calendar`, `bests` | `progress` | `progress` | `workouts` |
| Leaderboards | `train.js`: `drawBoards` | `leaderboard` | `leaderboard` | `workouts`, `test_results` |
| Challenges | `train.js`: `drawChallenges` | (progress/feed data) | | |
| Test Days (witnessed results) | `train.js`: `drawTestDays`, `openCreate` | `testDays`, `recordResult`, `confirmResult`, `removeResult` | `test_days`, `record_result`, `confirm_result`, `remove_result` | `test_results` |
| Reports | `board.js`: `openReportFor` | `report` | `spotme: report` (sessions, users) / `spotme-train: report` (workouts, comments, messages) | `lift_reports` |
| Moderation | `train.js`: `drawMod`, `drawModFlags` | `modReports`, `modResolve`, `modFlags`, `modClear` | `mod_reports`, `mod_resolve`, `mod_flags`, `mod_clear` | `lift_reports`, `workouts.flags`, `lifters.banned_at` |
| Settings, delete account | `train.js` / profile sheet | `saveSettings`, `deleteAccount` | `settings_save`, `delete_account` | all (cascade) |
| Reminder emails | n/a | n/a | `spotme-reminders` (hourly pg_cron) | `sent_messages` |
| Install / offline | `app.js`, `sw.js`, `manifest.webmanifest` | | | |
| Routing | `board.js`: `route` (`VIEWS`, `ALIAS`), `drawAll`, `load` | | | |

Rate limiting for every write and the public reads: `server/functions/_shared/guard.ts` (`tooMany`, `atLimit` + `noteCall`,
`limitKey`, `waitSentence`, table `request_log`): a member is counted by id (`what:m:<id>`), a visitor by IP (`what:ip:<ip>`,
none when unknown); only calls that go ahead are written (`post`, `edit`, `join` note the call after the database said yes).
Reads (`board`, `member`, `connections`, `feed`, `comments`, `progress`, `member_workouts`, `test_days`) share `read`, 300 per 10 min.
Method names are from `js/api.js`; check there if one is missing, and add it to both backends.
