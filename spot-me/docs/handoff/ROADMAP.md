# Roadmap

Order: fix P0s → connect for real → finding a partner → lock-in → standing partners. Polish runs through every cycle.
Every item: data model and server rules first, tests, then UI in both backends (`demoApi` and `liveApi`).

## 1. Connect for real

- Supabase project, schema, functions, secrets, `js/config.js` (runbook in `CONNECT.md`). Write `scripts/setup-supabase.mjs`
  so the whole thing is one command next time.
- **Realtime presence** replacing the artifact room in `js/online.js`: Supabase Realtime presence channels: `presence:global`
  for the strip, `presence:gym:<slug>` for "At the gym" and spotter asks. Track only signed-in members; payload
  `{ id, name, level, status, gym, until }`. Spotter asks expire server-side too (a 45-minute TTL), not just in the page.
- **Email** via Resend once there's a domain. **Web Push** for the installed app (iOS 16.4+ supports it when installed to
  the home screen): VAPID keys, a `push_subscriptions` table, opt-in after the first lock-in, never on first load.

## 2. Finding a partner, effortless

1. **First run (3 steps, skippable, under 30 seconds; reuse the stepper and consider GatewayFlow for "how it works", see `components/`):** home gym (type-ahead from gyms on the board + free text) →
   usual times (Mornings / Lunch / Evenings / Weekends chips) → level (pick, or "estimate from my lifts" using the existing
   standards). Optional: Women only preference. Store on `lifters` (`home_gym`, `usual_times text[]`).
2. **Best matches** as the default sort on Partners. Score: same gym +3, usual-time overlap +2, level distance 0 → +2 /
   1 → +1, "Shows up" badge +1, existing connection +1. Show the reason on the row: "Same gym · evenings · one level up".
   Keep the score server-side so it can't be gamed, and explainable.
3. **Alerts:** "Tell me when someone at my level posts at my gym" (email now, push later), with quiet hours and at most
   one alert per day per gym.
4. **Ask to train** from a profile or a match: propose gym + time; accepting creates a locked-in session for both.
5. **Empty states that convert:** "No one at Forge tonight. Post 6 PM and we'll tell the 4 lifters who train there."
   One-tap **repost** of your last session ("Same as last Tuesday").
6. Make the Partners header compact on phones (KNOWN_ISSUES #5) so matches show above the fold.

## 3. Lock-in (v1): a session both people commit to

Today "Spot me" joins instantly and emails the host. Lock-in turns that into a two-sided commitment that people keep.

**Flow**
1. Joiner taps **Spot me** → status `requested`. The row's button shows "Requested". (Test Day groups keep instant join.)
2. Host gets the request (Sessions tab badge + email/push) with **Lock in** / **Not this time**.
3. **Lock in** → both see a **Locked in** card at the top of Sessions: both avatars, gym, countdown, Add to calendar,
   **Running late** (5 / 10 / 15 min quick notes), **Can't make it** (optional reason).
4. Requests not answered by 1 hour before start expire; the joiner is shown alternatives ("3 other lifters at Forge tonight").
5. **Check-in** opens from 30 minutes before to 30 minutes after the start: **I'm here**. Optional "near the gym" check
   using the session's pin (store only a yes/no, never coordinates). Both checked in → the session counts as trained and
   the review step opens right away.
6. After: the existing 4-step review, then "Train again?" → Ask to train or Lock in weekly (v2).

**Data**
- `lift_partners`: add `status text not null default 'locked' check (status in ('requested','locked','declined','cancelled','expired'))`,
  `requested_at`, `locked_at`, `cancelled_at`, `cancel_reason text check (length <= 120)`. Default `locked` keeps existing rows valid.
- `session_checkins (session_id, lifter_id, at timestamptz, near boolean, primary key (session_id, lifter_id))`.
- Spots left counts only `locked` partners; `requested` ones show as "1 request".

**Server actions (in `spotme`)**: `join` becomes request (instant for Test Day), `lock`, `decline` (host only, before start,
within `partners_wanted`), `cancel` (either side; < 2 h before start counts as a late cancel), `late` (participants,
from 2 h before start; sends a fixed note, no free text), `checkin` (participants, inside the window). Hourly cron
(`spotme-reminders`) expires stale requests and sends "starts in 2 hours" to locked pairs.

**Reliability (private):** per member, attended vs late-cancelled vs no-show over locked sessions (from check-ins and
no-show reviews). Public only as a positive badge, **"Shows up"**, after 5+ locked sessions at 90%+. Never display a
negative number; moderators can see details. Used in Best matches.

**Tests:** unit tests for every transition and permission (only the host can lock or decline, nobody can lock past
`partners_wanted` or after start, the check-in window, expiry by the cron, late-cancel counting, the badge threshold);
e2e: request → lock → locked card → check-in → review in demo.

## 4. Standing partners (v2): "Lock in weekly"

- Offer after a session where both reviewed each other Great, or from a connection's profile.
- `partnerships (id, a_id, b_id, status pending|active|paused|ended, days smallint[], start_min int, gym text, tz text, created_at, ended_at)`,
  one active row per pair.
- The hourly cron creates the coming week's sessions as already `locked` for both; either can **Skip this week**.
- **Your crew** section (You and Partners): each partner, next session, weeks trained together (streak), quick message.
- Ending is one tap; the other person sees "ended the weekly session", with no reason asked.

## 5. Look and feel (every cycle; see DESIGN.md)

Skeleton loading; consistent empty states; the compact Partners header; a polished Locked in card (countdown ring in the
plate motif); micro-feedback on taps; screenshot before/after at 390 px for every UI change.

## 6. Money (owner approval required before building anything)

Keep finding partners, joining, reviews and safety free. Options, in the likely order:
1. **Gym partners** (about $50–300/month per location): gym page, "training today" board, hosted Test Days, member
   activity report. Also the best distribution channel.
2. **Spot Me Pro** (about $5–8/month via Stripe Checkout, web, so no app-store cut): deeper progress, history export,
   more than one open session, saved filters and alerts, custom challenges.
3. Later, at scale: coach marketplace (10–15%), sponsored challenges, paid Test Day entry shared with the host gym.
Avoid ads and any data selling. Before charging: terms, privacy policy, a business entity, Stripe Tax, a refund policy.

## Later ideas

Map of gyms with open sessions (sessions already store an optional pin); gym pages; group sessions beyond Test Days;
Apple Health / Google Fit import; shareable PR cards (image) for social; a custom domain.
