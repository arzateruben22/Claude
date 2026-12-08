# Changelog

## Unreleased
- **The wall and the review queue skip a season archived by hand** (owner, 8 Dec 2026): a season moved to the Archived row
  (`seasons.nav_archived_at`) gives no cover, "to review" count or current season on the wall, and leaves the Review page
  (`withHandArchived`, src/domain/season-archive.ts). A channel's tile shows what's next to approve: its season bar is the
  season of the lowest-numbered episode waiting for review, and its screen shows that episode's cover unless a post is
  scheduled. A long video whose seasons are all archived (uploaded or by hand) leaves Home's Long videos card too.
  The Upload Desk, calendar and Library are unchanged.
- **Season 5 slates and a film credit line** (owner, 7 Dec 2026). One More Orbit "Can you still turn back?" (5 parts) and
  Possibility Lab "What if you shrank 8× every 10 seconds?" (7 parts, Part 3 to follow): parts start at ep29
  (`SEASON5` in scripts/import-episodes.ts; a season is created only once its first folder exists). A film's own picture
  credit can be set with `credit` in film.json (`filmCredit`, src/domain/disclosures.ts): it replaces the generic
  "Illustrations: AI-generated, animated in code, no stock footage." sentence in the YouTube description and the TikTok and
  Instagram notes, is stored with the export's disclosures and survives a text regeneration. Nothing else in the posting
  text changes without a `credit`.
- **Season navigation cleanup** (owner, 5 Dec 2026), the season rows at the top of a channel's /m screen only
  (`src/domain/season-nav.ts`): an episode marked uploaded leaves its season row (it stays under Channel details →
  Published, which the Archived row links to as "Uploaded episodes · N"), and a season whose real episodes are all
  uploaded moves to the Archived row even while its long video waits. A season can also be moved by hand
  (`seasons.nav_archived_at`, `drizzle/0012`; Series tab → "Move to the Archived row" / "Show in the season rows
  again", audit-logged). `0012` moves One More Orbit's Season 3, `0013` Possibility Lab's. A season moved by hand also leaves the channel screen's Ready to post and Queue
  (only there: the Upload Desk, wall and calendar are unchanged). Nothing is deleted or changed: episodes, upload flags,
  Channel details, the Upload Desk, the Library's archive rule and posting status all stay as they were.
- **Season 4 slates** (owner, 2 Dec 2026) for One More Orbit ("The same sunset on every planet") and Possibility Lab
  ("An elevator into space"): parts in ep21-ep28 (`SEASON4` in scripts/import-episodes.ts); tests/season3.test.ts updated.
- **Skin Sense is archived** (owner, 2 Dec 2026: focus on One More Orbit, Reality Rulebook and Possibility Lab).
  `drizzle/0011_archive_skin_sense` sets `channels.archived_at` for `skincare`; nothing is deleted, Settings → Archived
  channels restores it.
- **Instagram is off** (owner's decision, 12 Nov 2026: "Get rid of the uploaded to Instagram section for every channel,
  and adjust accordingly to our videos that were uploaded to YouTube and TikTok"). One switch, `INSTAGRAM_ON = false` in
  `src/domain/publications.ts`. An episode is uploaded once "Uploaded on YouTube & TikTok" stands, so season archiving,
  video clearing (3 days after the later of YouTube and TikTok) and the Published tab follow from that button alone;
  Instagram rows, planned or posted, never count. Gone while off: the "Uploaded on Instagram" button (Review, the
  episode page, Upload Desk, `/m` cards), the Instagram switch and panel in Review, the episode page's Instagram
  placement, each channel screen's shared-Instagram card, the wall's Instagram monitor (the four channels close in on
  the pole, two a side; `/m/instagram` says Instagram is off), Instagram slots, planning, the "Instagram slot passed"
  reminder, Instagram upload reminders, tasks, calendar rows and scheduled publishes. Nothing is deleted: Instagram
  rows, exports and the account stay as they are, and analytics keep counting past posts. Setting the switch back to
  true restores the two buttons and every Instagram screen.
- A channel's **Published** tab, next to Overview (owner's request, 11 Nov 2026): an episode leaves the Episodes tab for
  Published once YouTube, TikTok and Instagram are all marked uploaded, or 24 hours after its first Uploaded press
  (`src/domain/published.ts`, from `publications.reported_at`; derived at read time, no job or migration, so an Undo
  brings it back). Each row shows which platforms are marked and when, newest first by first upload. A long video is
  done 24 hours after its "Uploaded on YouTube" press: until then Home's Long videos card keeps it below the ones still
  to upload, with its Undo; after that it is listed in Published. The card lists what is still to upload newest season
  first, and its counter counts only those. Archived seasons are unchanged (Library → Archived seasons).
  Season numbers next to episodes: "S3 · E1" ahead of "No. 013" in Episodes and Published (from the episode's season
  row, else its series; nothing for an episode in no season), and "S1"/"S3" on a long video whose season the data says
  (its episodes and series), else "Vol 1".
- Season 3 imports (films/channels/SEASON-FORMAT.md). `SEASON3` slates in `scripts/import-episodes.ts`: Reality
  Rulebook, One More Orbit and Possibility Lab get 8 parts each (ep13-ep20), Skin Sense 6 episodes (ep13-ep18), under
  stable series titles. `seasonsFor` now derives each season's first folder from the earlier slates (Season 4 needs
  only its slate: ep21, Skin Sense ep19). film.json's title still wins over a placeholder, and packaging.json's winner
  is the YouTube title.
  Real voices: the importer reads film.json `disclosures.aiVoice` (`src/domain/disclosures.ts`, synthetic when absent);
  with a real voice the posting text has no synthetic-voice line and the posting notes no AI label (AI illustrations are
  still named and labelled). "Regenerate text" keeps the stored disclosures and the season's "S3 · Ep N" label.
  Posting text for a part (beats hook, body, tease) comes from its body, without the like/follow moment. A statement
  hook no longer gains a "?" (`hookQuestion`). `LESSON_MAX` is 8, so a season film's parts fit in one lesson.
  A pushed long video with the same video now picks up a corrected chapters.txt or description.md (an owner's edit of
  the description in Prism is kept: `drizzle/0010` records the description.md last read) and retries linking its parts
  on every import until they link; a retry never links an uploaded season's episodes. Parts link through
  chapters.txt only (each line equal to a part's title).
- Long videos get the owner's "Uploaded on YouTube" button (owner's report, 10 Nov 2026: every long video is up, but
  there was no working button to record it). It is the episodes' Uploaded button for a long video
  (`LessonUploadedControl`, the same render as `UploadedControl`): one press records it, owner-reported and
  audit-logged, on any real, built long video whatever its approval; Undo (`undoLessonUploaded`, new) puts it back to
  built and not uploaded. The "Approve for YouTube" step and the approval gate before marking a long video uploaded
  are gone (approvals left the UI on 9 Nov). The button is on the channel's Lessons tab, a new Home "Long videos" card
  (each long video not yet recorded, and those recorded today, with Undo; the day line now says "N long videos to
  upload"), the long-video card on `/m/<channel>`, the Library's long videos and Library → Archived seasons. A season
  whose episodes and long videos are all recorded archives at once. Nothing posts by itself: the button only records
  what the owner did. No migration.
- Archived seasons (owner's request, 10 Nov 2026: "as soon as season 1 is uploaded and checked off for each channel,
  remove it"): a season is uploaded once every real episode stands on both Uploaded buttons ("YouTube & TikTok" and
  "Instagram") and every built long video of it is marked uploaded (`src/domain/season-archive.ts`; derived from the
  publication records, no migration, so an Undo brings the season straight back). An uploaded season leaves Home,
  Upload, Review, Calendar, the channel's Episodes, Series and Lessons tabs, the channel monitor (`/m/<channel>`), the
  Instagram screen's captions, the long-video lists and the Library's main list, and moves to Library → Archived
  seasons, where every episode and long video still opens (the episode page says it is archived). Analytics, totals,
  earnings, rewards and the Instagram ledger keep counting it. Planning never places its posts and treats a slot one of
  them still holds as free; the importer keeps its render and posts as they are; video clearing works as before. The
  Uploaded buttons, video clearing and the archive now share one "uploaded" test (`allPosted` / `groupUploaded` /
  `episodeUploaded` in `src/domain/publications.ts`).
- Archived channels (owner's request, 10 Nov 2026): Body Backstage is archived (`drizzle/0008_archived_channels.sql`
  adds `channels.archived_at` and archives `body`; nothing is deleted). An archived channel is gone from the wall, the
  monitor strip, Upload, Review, Calendar, Library, Analytics, Earn, Learn, Accounts, Costs (its row and filter),
  Rewards and every count and total, and its pages answer 404. The schedule, publishing, notifications, analytics
  pulls, video cleanup, the importer and media push all skip it. The wall re-balances to two screens a side with four
  channels. Settings → Archived channels lists it with Restore (audit-logged), which brings everything back.
- Packaging (films/channels/PACKAGING.md): the importer reads each episode's `out/packaging.json` and each long video's
  `compilations/<name>/packaging.json` (`drizzle/0009_packaging.sql` adds `episodes.packaging` and `lessons.packaging`).
  The winner title becomes the YouTube title exactly, with no channel or episode suffix; TikTok and Instagram captions
  are unchanged. The episode page, the Lessons tab and the long-video card get a "Title & thumbnail" card: the winner
  title and the ChatGPT prompt with copy buttons, the thumbnail text, the rendered thumbnail when it is there, the Test &
  Compare set and the three pairings, whose scores are labelled creative judgments, not CTR predictions. A missing or
  broken file never fails an import. Nothing is marked uploaded.

## 0.8.0 — 2026-11-03 (launch from a phone)
- Railway hosting (`railway.json`, `docs/LAUNCH-CHECKLIST.md`): one service runs the web app and the worker together
  (`deploy/entrypoint.sh all` → `deploy/run-both.mjs`; if either stops, both restart), with Postgres and a disk at
  `/data` for the films. Its free https address is `PUBLIC_ORIGIN`, so no domain is needed.
- `/setup`, open only while `OWNER_PASSWORD_HASH` is unset: the owner types a passphrase in their own studio and gets
  the hash plus fresh `SESSION_SECRET`, `INTEGRATIONS_KEY` and `MEDIA_PUSH_TOKEN` to paste into the host. Nothing is
  stored, and it closes (404) once the hash is set. Sign-in links to it until then.
- Media push: `npm run media:push` sends the finished films (each episode's script, claims, film timings, QA report,
  finals and covers, and the lesson compilations) to a hosted studio over https with `MEDIA_PUSH_TOKEN`. It sends
  only what's new or changed, keeps modified times (the import compares them), then queues the import
  (`/api/media-push`, allow-listed paths only, streamed to disk, outside the proxy so large files aren't buffered).
- `deploy/sync-media.sh` also copies what the import reads beside the finals (script, claims, film timings, QA), so a
  self-hosted import gets titles, captions, sources and QA too.

## 0.7.0 — 2026-11-02 (layout round 2)
- Review, phone-first: on a phone, Review is a full-screen vertical player, one episode per screen. Swipe sideways
  (scroll snap) or tap ‹ ›; the top line gives the channel, number, title and "3 / 18". A thumb bar at the bottom holds
  the platform switches (YouTube, TikTok, Instagram; a green dot marks an approved account), Hold and "Approve ·
  <platform>". Below the video: the chosen platform's title, caption and hashtags (once), and the numbered sources.
  Hold opens a short "What needs fixing?" box and adds a hold note (the episode is blocked, as before). Desktop keeps
  the cards: the video beside the same switches, buttons and text. The switches are radio inputs and the panels follow
  them in CSS, so all of it works without JavaScript and in the static preview; with JavaScript, a video stops when
  its episode leaves the screen, the address follows the episode (#ep-…), ← → step, and Escape closes Hold.
- The episode page opens with the same player (full screen on a phone); Previous/Next step through the review queue.
  The QA line, Move, Accounts and text (editing), Numbers, Sources, Script and Notes follow below.
- Outer Layer and Back of the Envelope have their own look on the wall, in the monitor strip and on their screens.
  Outer Layer is a light slide (ground, ink, water, UV; Newsreader and Red Hat Text): its standby monitor lists the
  season over a cross-section of skin under UV, and its screen opens on a light panel. Back of the Envelope is graphite
  and marker (marker, tally, ballpoint; Bricolage Grotesque, Figtree, JetBrains Mono for figures): its titles sit over
  a ballpoint envelope with "≈ ?". The rest of the studio keeps the night look. Fonts as woff2 with their OFL licences
  (public/fonts/SOURCES.md).
- Their colours are final (Outer Layer #00685F, Back of the Envelope #EB63FF), and so are their names: migration 0005
  updates both channels where the colour is still the old default and drops "working name". On a local database run
  `npm run db:migrate` (`npm start` doesn't migrate); the Docker server applies it on start.
- Season progress on every monitor and channel screen, from the database: "Season 1 · 6 of 6 ready" (and "· n posted"
  once published) with one segment per episode. A channel with nothing imported reads "Season 1 in production" with
  its six planned titles (catalog PLANNED_SEASONS), never numbers (src/domain/season.ts, tested).
- On a phone, the monitor strip scrolls the current screen's name into view.
- The wall's status line reads "6 to review" (the season line says how many are ready), and each monitor link has a
  spoken name in sentences ("Rest Frame. 6 to review. Season 1 · 6 of 6 ready. Status light: needs review.").
- Phone wall: a channel with its own identity shows full size before its first cover (the top screen across the width,
  the portrait screens in pairs), so the planned titles are readable on a phone too.
- Phone polish: pages start below the notch and clear the rounded corners (the installed app's status bar is
  translucent); in the installed app a dark band sits under the status bar and the page doesn't rubber-band past its
  ends; no tap flash or double-tap delay on controls; the tab bar and thumb bar aren't selectable; a calmer lede on
  phones; Accounts' help links are 44 px tall.
- Phone polish after review: the offline banner sits below the notch; the lede stays at body size (16 px); one
  kicker-to-title rhythm on every screen, and a page without a lede gives its first panel room; Review's first episode
  keeps a dimmed Previous so the thumb bar never shifts; the Hold sheet meets the bar; the episode page says "1 of 18
  in review". A phone on its side (a browser tab; the installed app stays upright) gets a slim tab bar, a wall that
  fits the screen and Review's buttons above the tab bar.

## 0.6.4 — 2026-10-26 (final check)
- Costs: while a studio budget is set, an entry in another currency anywhere that month (studio-wide or any channel's)
  holds back paid generation for every channel, after the "budget used" checks, and the reason names each entry and
  where it was recorded ("€15.00 Display font licence, studio-wide"). 0.6.3 had let such entries past the studio
  budget; without a studio budget they still hold back nothing but their own channel.
- Posting sheets and the ZIP text file label the sources thread once ("Pinned comment", then "Reply" or "Reply 1, 2…"),
  like the screens.
- Phones: the home header links and review titles get a 44 px tap area without moving the text; cost rows align their
  episode link with the other details.

## 0.6.3 — 2026-10-26 (last review fixes)
- Costs: a cost in another currency holds back paid generation only for the channel it was recorded for, and the reason names it ("a £4.00 entry in another currency this month (Stock clip)"). A studio-wide one is listed as not converted in the All channels figures and turns no channel off. A budget already used now says "budget used" (or "studio budget used") instead of "another currency". The reason shows under the chip on each row, not only as a tooltip.
- Costs: "All channels" and "All entries" for the unfiltered views; "Studio-wide" now only means entries with no channel; categories read "Voice", not "voice". The over-budget amount in By month no longer breaks after its minus sign, and estimates there carry the boxed ESTIMATE tag.
- Record a cost: with a channel chosen, only its episodes can be picked; on Studio-wide, picking an episode moves Channel to the episode's channel. The hint says so.
- Phones: every standalone link and button is at least 44 px tall (the Costs and channel tabs, the channel names on Costs, list and title links, status chips that link); routes that sat inside a sentence ("Plan the week", "Add its handle", "Reconnect in Accounts", "All analytics", Settings → "Budgets and costs") are buttons beside it.
- The More menu is opaque, so the page no longer shows through it.
- Upload Desk: on wider screens the post fields sit right beside the portrait video (no empty column).
- Sources thread: "Pinned comment", then "Reply" (or "Reply 1", "Reply 2" when there are several), each counted once; the checklist reads "then post the reply under it".
- `npm start` runs the standalone server (`scripts/start.mjs`), as the Docker image does; `next start` warned that it doesn't support standalone output. `npm run preview` uses it too.

## 0.6.2 — 2026-10-26 (review fixes)
- Sign-in: the redirect after signing in stays on the site (`/<tab>/evil.example` used to leave it); a device you've signed in on before gets past the studio-wide ceiling, so strangers filling it can't lock you out (`prism_device` cookie; DEPLOY.md section 8).
- Analytics: a token refresh that fails on the network no longer marks the connection expired (the job retries); Instagram's "(#10) not enough viewers" fails that post's pull only, instead of stopping the account's publishing; a same-day re-pull that lowers the views flags the unlocks it backed; Refresh now pressed twice in a minute says "Just refreshed" instead of "Already queued".
- Settings: Paid generation no longer blocks the save (Stop external actions included) in a month without a channel budget; turning it on without one leaves it off with a notice.
- Forms keep what you typed when a submit is refused (they clear only after a success).
- Costs and channel pages: the selected tab is scrolled into view on a phone; the Costs heading names the channel.
- Moving a cost to another channel refreshes both channels' pages.
- Notifications: when every device failed for a passing reason (the push service down), the next minute tries again.
- Posting text: TikTok's pinned comment keeps the production note when no sources are recorded, and TikTok and Instagram warn; Instagram's caption no longer points at a sources comment that isn't there. Spoken pairs before a noun ("in nineteen twelve patients") stay in words; "nineteen eighteen and nineteen nineteen" becomes "1918 and 1919".

## 0.6.1 — 2026-10-26 (docs and preview)
- `npm run preview`: builds if needed, starts the production server on a free port against the dev database, signs in, screenshots the wall (desktop and phone), the Instagram screen, a channel screen, Costs and Settings → Notifications into `docs/preview-gallery/`, rewrites the gallery's figures and date, and stops the server.
- The gallery gains Costs and Notifications.
- Removed the static snapshot (`scripts/snapshot.tsx`, `npm run snapshot`, `docs/preview.html`) and the old-design `docs/preview-phone.png`; both showed the screens before the redesign.
- README, RUNBOOK, PROJECT_STATE and DECISIONS brought up to date (covers, posting packs, import, notifications, analytics, backups, deploy; what needs the owner).

## 0.6.0 — 2026-10-26 (going online: ops hardening)
- Sign-in protection: per-address exponential backoff and doubling lockouts, a studio-wide ceiling of 20 failures an hour, one check at a time (parallel requests can't slip past), an async constant-time passphrase check, and audit entries for sign-ins, failures and lockouts (never the passphrase).
- Nightly database backups on the server (`backup` service, `deploy/backup.sh`): 03:15, 14 daily + 8 weekly, verified, with `once`, `list` and a `restore` that keeps the replaced database.
- A smaller Docker image (1.44 GB → 405 MB): Next standalone output and only the worker's and scripts' packages.
- Fixed: `.env.production` was neither git-ignored nor docker-ignored (the old image could have carried it).

## 0.5.1 — 2026-10-26 (posting-text polish)
- Descriptions and captions use written forms for numbers: years after a year word ("In 2017"), "40%", and large numbers that read one way only ("130 million"). Small counts, fractions, dates, times and anything ambiguous stay in words; titles, sources and hashtags are never changed.
- Sources that don't fit one comment become a thread: the first comment plus numbered replies, split only between sources. Separate copy fields on the post cards and the desk; in POSTING.md, `posting.json` (`replies`) and the ZIP.
- Fixed: at phone width the desk's post fields sat in a half-width column; posting notes up to 20,000 characters are accepted.

## 0.5.0 — 2026-10-26 (Stage E: push notifications)
- Settings → Notifications: Notify this device, the device list with Remove, Send a test notification, recent notifications.
- The worker notifies: upload due (30 min before a manual slot with an approved post), a scheduled automatic publish that failed or needs you, an Instagram slot passed with nothing planned. Each once.
- VAPID keys made on first use and sealed; dropped browsers (404/410) removed; the service worker opens the right screen.

## 0.4.0 — 2026-10-26 (Stage C: API analytics)
- API analytics: the worker pulls each verified post's numbers from its connected platform (daily for 30 days, then weekly), one row per post, metric and UTC day; Refresh now on Analytics and the episode page; source tags (API / CSV / MANUAL / ESTIMATE / DEMO) with pulled-at times; expired grants show "needs reconnecting" and stop pulling.
- Episode page: a Numbers section for its posts.
- Fixed: Accounts nested the connection forms inside the account's Save form.

## 0.3.0 — 2026-10-26 (Stage B complete)
- Costs screen: monthly production budgets (studio-wide and per channel), spent vs budget by month, cost entries with add/edit/void, ESTIMATE labels, and the paid-generation gate (`canUsePaidGeneration`).
- Settings → Show demo data (off by default); DEMO labels on the desk, review, calendar and analytics; real-only analytics totals; `db:seed -- --demo`.
- Nav badge counts and channel episode counts no longer include demo episodes.

## 0.2.2 — 2026-10-26 (the monitor wall)
- Home is a wall of six monitors over an original, code-rendered night skyline (`npm run wallpaper`): Instagram in the middle, a screen per channel around it; on a phone, Instagram first.
- A screen per monitor (`/m/<slug>`): each account's next post with cover or thumbnail, title, caption, hashtags and sources comment, copy buttons, and Download / Open only for approved posts.
- Instagram: two slots a day, rotating across the channels, never the same episode twice; a passed slot with nothing planned reads "Missed".
- Covers and thumbnails for every delivered episode (`npm run covers`), from a caption-free frame in the channel's theme.
- The night-glass look on every screen; calmer status (dot and word).
- Hashtags paste once (some copies had them twice); the desk folds away unapproved tasks; a hand-off without a live approval is ignored.

## 0.2.1 — 2026-10-26 (hosting on one server)
- Docker image and `docker-compose.yml`: Postgres, the web app, the worker and Caddy (automatic HTTPS); `/api/health`; `deploy/sync-media.sh`; `deploy/DEPLOY.md`.
- A lesson build queued on a host without the films toolchain stops once, saying where to run it.

## 0.2.0 — 2026-10-25 (Stage B + Stage C first cut)
- Lessons (compilations) built by the worker; Learn screen; posting text engine with POSTING.md packs.
- Automated publishing: connector contract, sealed OAuth grants, connect flow, publish and status jobs, scheduler, Publish now.
- Fixed: multi-line VO lines were cut at the first line end when read from script.md.

## 0.1.0 — 2026-10-25 (Stage A)
- Foundation: schema, domain rules, seed, and the episode import from the films pipeline.
- Every Stage A screen, the Upload Desk with manual publishing, the PWA shell, the worker.
- Tests: 52 domain/library tests and a 14-step end-to-end run.
- Fixed while testing:
  - Raw-SQL array parameters (reward balances, job type filter).
  - A spring-forward daylight-saving time converted 31 minutes late.
  - Unlock celebrations were lost when the task left the desk.
  - Media streams crashed the server when the browser cancelled.
