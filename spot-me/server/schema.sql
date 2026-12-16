-- Spot Me: the database (Supabase Postgres). Run once in the Supabase SQL editor, or `supabase db push`
-- with this file as the first migration. Safe to re-run: every statement is "if not exists" / "or replace".
--
-- Patterns carried over from the Lumevina backend: row level security on every table with no browser
-- policies (the edge functions use the service role and enforce the rules in code), a send-once ledger
-- (sent_messages) and a rate-limit log (request_log). The reports table follows Bite Club's shape
-- (subject + reason + a moderator's recorded outcome).
--
-- Times: starts_at is the real instant. date + start_min + tz keep the wall-clock time the host typed,
-- which is what the board shows ("Today 6:00 PM" at that gym).

create extension if not exists pgcrypto;

-- ── members ──
create table if not exists lifters (
  id               uuid primary key references auth.users (id) on delete cascade,
  email            text not null,                        -- private: never sent to other members
  display_name     text not null check (length(display_name) between 1 and 40),
  level            text check (level in ('beginner', 'intermediate', 'advanced', 'elite')),
  sex              text check (sex in ('male', 'female')),  -- for the standards and women-only / men-only sessions; never shown to others
  stats            jsonb not null default '{}'::jsonb,      -- metric: height_cm, weight_kg, body_fat, bench, squat, deadlift, curl (kg), mile (s), cardio (min)
  contact          text not null default '' check (length(contact) <= 80),  -- shown to accepted connections only
  email_ok         boolean not null default true,        -- reminders and join notices
  feed_token_hash  text unique,                          -- sha256 of the private calendar-feed token; the token itself is never stored
  banned_at        timestamptz,                          -- set by a moderator: can still read the board, can't post or join
  role             text not null default 'member' check (role in ('member', 'moderator')),  -- set by hand: update lifters set role = 'moderator' where email = '...'
  show_on_sex_boards boolean not null default false,     -- opted in to the Women's / Men's leaderboards (which tells everyone their sex)
  created_at       timestamptz not null default now()
);

-- ── sessions ("I'm lifting here, join me") ──
create table if not exists lift_sessions (
  id               uuid primary key default gen_random_uuid(),
  host_id          uuid references lifters (id) on delete set null,   -- null: the host deleted their account; the record stays (scan #8)
  level            text not null check (level in ('beginner', 'intermediate', 'advanced', 'elite')),
  gym              text not null check (length(gym) between 2 and 60),
  date             date not null,
  start_min        int  not null check (start_min between 0 and 1439),
  tz               text not null default 'UTC',
  starts_at        timestamptz not null,
  focus            text not null check (focus in ('Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full body', 'Powerlifting', 'Olympic lifts', 'Arms & shoulders', 'Test day')),
  partners_wanted  int  not null check (partners_wanted between 1 and 12),   -- 1 to 4, or up to 12 for a Test Day (checked in code)
  note             text not null default '' check (length(note) <= 160),
  open_to          text not null default 'everyone' check (open_to in ('everyone', 'women', 'men')),
  lat              double precision check (lat between -90 and 90),     -- the gym's pin (a public place), optional
  lng              double precision check (lng between -180 and 180),
  status           text not null default 'open' check (status in ('open', 'cancelled')),
  cancelled_at     timestamptz,
  hidden_at        timestamptz,                          -- taken off the board by reports or a moderator
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  visibility       text not null default 'board' check (visibility in ('board', 'private')),
  instant          boolean not null default false,       -- true: Spot me locks you in at once (Test Days, posts under 2 hours ahead)
  cancel_code      text check (cancel_code in ('host', 'busy', 'account', 'removed', 'empty')),
  origin           text not null default 'post' check (origin in ('post', 'ask', 'weekly')),
  origin_id        uuid                                  -- the lift_asks row (later: the weekly plan)
);
create index if not exists lift_sessions_host on lift_sessions (host_id, starts_at);

-- Which gym (GYMS_CONNECT_SPEC 2, part A1). gym_id: a listed gym of js/gyms-data.js ('g' + 4), or null for a gym typed in.
-- gym_key: 'id:' + gym_id, or 'tx:' + the typed key, or '' (an old row nobody has keyed yet). Set by the server
-- (placeFrom in _shared/gyms.js), never by the page. "Same gym" is an equal, non-empty key: two branches of one chain never
-- match, and a listed gym never equals typed text. The `gym_id is not null and` matters: a check that evaluates to null passes.
alter table lift_sessions add column if not exists gym_id  text;
alter table lift_sessions add column if not exists gym_key text not null default '';
alter table lift_sessions drop constraint if exists lift_sessions_gym_ref;
alter table lift_sessions add constraint lift_sessions_gym_ref check (length(gym_key) <= 72 and (
     (gym_id is null and (gym_key = '' or gym_key ~ '^tx:.'))
  or (gym_id is not null and gym_id ~ '^g[0-9a-z]{4}$' and gym_key = 'id:' || gym_id)));
create index if not exists lift_sessions_gym_key on lift_sessions (gym_key, starts_at) where status = 'open' and hidden_at is null;

-- A member's home gym (GYMS_CONNECT_SPEC 4 and 2, part A2's lifters lines; SPEC 1.3). Set only by profile_save, through the
-- same placeFrom as a session, with the same key rule and constraint. Never sent to other members. home_gym_since: when the
-- key last changed (null = never set, so the first one ever is outside the 1-per-10-minutes `place` limit). Keys are
-- prefixed from the first write, so no bare key ever needs the 'tx:' update.
alter table lifters add column if not exists home_gym       text not null default '' check (length(home_gym) <= 60);
alter table lifters add column if not exists home_gym_id    text;
alter table lifters add column if not exists home_gym_key   text not null default '';
alter table lifters add column if not exists home_gym_since timestamptz;
alter table lifters drop constraint if exists lifters_home_gym_ref;
alter table lifters add constraint lifters_home_gym_ref check (length(home_gym_key) <= 72 and (
     (home_gym_id is null and (home_gym_key = '' or home_gym_key ~ '^tx:.'))
  or (home_gym_id is not null and home_gym_id ~ '^g[0-9a-z]{4}$' and home_gym_key = 'id:' || home_gym_id)));

-- ── who asked to join, and who is locked in (written only by the lift_ functions below, I9) ──
create table if not exists lift_partners (
  session_id  uuid not null references lift_sessions (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  joined_at   timestamptz not null default now(),
  status        text not null default 'locked',          -- requested | locked | declined | cancelled | expired (lift_partners_shape)
  requested_at  timestamptz not null default now(),
  locked_at     timestamptz,
  ended_at      timestamptz,
  ended_by      text,
  end_code      text,
  cancel_reason text,
  late_cancel   boolean not null default false,
  primary key (session_id, lifter_id)
);
create index if not exists lift_partners_lifter on lift_partners (lifter_id);

-- ── connections between members (opt-in both ways) ──
-- One row per pair, whoever asked first. Accepted connections see each other's stats and contact line.
-- Members never delete a row: a cancelled request is 'withdrawn', a removed connection 'ended', and a decline stays
-- 'declined' (so it can't be re-sent). ended_at: when it was withdrawn or ended, or when the asker let a declined one go.
create table if not exists lift_connections (
  requester_id  uuid not null references lifters (id) on delete cascade,
  addressee_id  uuid not null references lifters (id) on delete cascade,
  status        text not null default 'pending' constraint lift_connections_status_check check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'ended')),
  note          text not null default '' check (length(note) <= 80),
  session_id    uuid references lift_sessions (id) on delete set null,   -- the session they trained together (keeping a partner, later)
  created_at    timestamptz not null default now(),
  responded_at  timestamptz,
  ended_at      timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
create unique index if not exists lift_connections_pair on lift_connections (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index if not exists lift_connections_addressee on lift_connections (addressee_id, status);

-- ── messages: between partners (accepted connections), and the session chat between a host and a person locked into
-- that host's session (GC part C, slice G6: session_id set, quick replies first) ──
create table if not exists lift_messages (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references lifters (id) on delete cascade,
  recipient_id  uuid not null references lifters (id) on delete cascade,
  body          text not null check (length(body) between 1 and 500),
  session_id    uuid references lift_sessions (id) on delete set null,   -- null: partners
  quick         text constraint lift_messages_quick_check check (quick is null or quick ~ '^[a-z_]{2,24}$'),   -- a QUICK id; null: typed
  read_at       timestamptz,
  created_at    timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists lift_messages_pair on lift_messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index if not exists lift_messages_unread on lift_messages (recipient_id) where read_at is null;
create index if not exists lift_messages_received on lift_messages (recipient_id, created_at desc);   -- inbox by recipient and the account-delete cascade (scan #127)

-- ── reports (Bite Club shape) ──
create table if not exists lift_reports (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid not null references lifters (id) on delete cascade,
  subject_type  text not null check (subject_type in ('session', 'lifter', 'workout', 'comment', 'message')),
  subject_id    uuid not null,
  reason        text not null check (length(reason) between 1 and 80),
  details       text not null default '' check (length(details) <= 280),
  status        text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  created_at    timestamptz not null default now(),
  resolved_at   timestamptz,
  resolution    text check (length(resolution) <= 200),
  unique (reporter_id, subject_type, subject_id)          -- one report per person per thing
);
create index if not exists lift_reports_open on lift_reports (status, created_at);

-- ── the training log ──
-- lifts and cardio are checked in code (js/workouts.js, shared with the page) and stored as jsonb:
--   lifts  [{ ex: "bench", sets: [{ reps: 5, kg: 100 }] }]     cardio [{ ex: "run", km: 5.2, sec: 1530 }]
-- volume_kg / distance_km / minutes are worked out on save, for leaderboards without unpacking jsonb.
create table if not exists workouts (
  id            uuid primary key default gen_random_uuid(),
  lifter_id     uuid not null references lifters (id) on delete cascade,
  title         text not null check (length(title) between 1 and 60),
  kind          text not null check (kind in ('lift', 'cardio', 'mixed')),
  done_on       date not null,
  tz            text not null default 'UTC',
  duration_min  int check (duration_min between 1 and 600),
  gym           text not null default '' check (length(gym) <= 60),
  notes         text not null default '' check (length(notes) <= 500),
  feel          int check (feel between 1 and 5),
  visibility    text not null default 'connections' check (visibility in ('everyone', 'connections', 'only_me')),
  lifts         jsonb not null default '[]'::jsonb,
  cardio        jsonb not null default '[]'::jsonb,
  with_ids      uuid[] not null default '{}',              -- tagged connections (a partner session, logged once)
  prs           jsonb not null default '[]'::jsonb,        -- records it set when it was logged
  flags         jsonb not null default '[]'::jsonb,        -- numbers that look wrong: off the boards until confirmed or cleared
  cleared_at    timestamptz,                               -- a moderator said the flagged numbers are real
  rejected_at   timestamptz,                               -- a moderator kept it off the boards
  volume_kg     int not null default 0,
  distance_km   numeric(8,2) not null default 0,
  minutes       int not null default 0,
  hidden_at     timestamptz,                               -- by reports or a moderator
  created_at    timestamptz not null default now()
);
create index if not exists workouts_lifter on workouts (lifter_id, done_on desc);
create index if not exists workouts_feed on workouts (created_at desc) where hidden_at is null and visibility <> 'only_me';
create index if not exists workouts_week on workouts (done_on) where hidden_at is null;

create table if not exists workout_spots (               -- "Spot": a quick nod on someone's workout
  workout_id  uuid not null references workouts (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (workout_id, lifter_id)
);
create table if not exists workout_comments (
  id          uuid primary key default gen_random_uuid(),
  workout_id  uuid not null references workouts (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  body        text not null check (length(body) between 1 and 280),
  hidden_at   timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists workout_comments_workout on workout_comments (workout_id, created_at);

-- ── verification: what someone else saw ──
create table if not exists workout_confirms (            -- a tagged partner says "I was there"
  workout_id  uuid not null references workouts (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (workout_id, lifter_id)
);
create index if not exists workout_confirms_lifter on workout_confirms (lifter_id, created_at);

create table if not exists test_results (                -- Test Day: the host records, another attendee confirms
  id             uuid primary key default gen_random_uuid(),
  session_id     uuid not null references lift_sessions (id) on delete cascade,
  lifter_id      uuid not null references lifters (id) on delete cascade,
  event          text not null check (event in ('bench', 'squat', 'deadlift', 'mile')),
  value          numeric(7,1) not null,                    -- kg, or seconds for the mile
  bodyweight_kg  numeric(5,1) not null check (bodyweight_kg between 30 and 250),   -- from the weigh-in on the day
  gym            text not null default '',
  done_on        date not null,
  entered_by     uuid references lifters (id) on delete set null,
  confirmed_by   uuid references lifters (id) on delete set null,
  status         text not null default 'pending' check (status in ('pending', 'confirmed', 'flagged', 'rejected')),
  created_at     timestamptz not null default now(),
  confirmed_at   timestamptz
);
create index if not exists test_results_session on test_results (session_id);
-- one result waiting per lifter and lift: a double tap on Save stores one row (scan #85). Older duplicates go first.
delete from test_results t using test_results u
  where t.status = 'pending' and u.status = 'pending' and t.session_id = u.session_id and t.lifter_id = u.lifter_id and t.event = u.event
    and (t.created_at, t.id::text) < (u.created_at, u.id::text);
create unique index if not exists test_results_one_pending on test_results (session_id, lifter_id, event) where status = 'pending';
create index if not exists test_results_board on test_results (event, status);

create table if not exists lift_reviews (                -- partner reviews: only people who shared a session, after it started
  id           uuid primary key default gen_random_uuid(),
  session_id   uuid not null references lift_sessions (id) on delete cascade,
  reviewer_id  uuid not null references lifters (id) on delete cascade,
  subject_id   uuid not null references lifters (id) on delete cascade,
  outcome      text not null check (outcome in ('great', 'good', 'no_show')),   -- no_show is never shown publicly
  tags         text[] not null default '{}',
  note         text not null default '' check (char_length(note) <= 200),
  hidden_at    timestamptz,                                -- the reviewed member hid it
  created_at   timestamptz not null default now(),
  unique (session_id, reviewer_id, subject_id),
  check (reviewer_id <> subject_id)
);
create index if not exists lift_reviews_subject on lift_reviews (subject_id, created_at desc);
create index if not exists lift_reviews_recent on lift_reviews (created_at desc);

-- ── plumbing (same as Lumevina) ──
create table if not exists sent_messages (
  id       bigint generated always as identity primary key,
  kind     text not null,                                -- 'lift_join', 'lift_reminder'
  ref      text not null,                                -- '<session id>:<lifter id>' (never an email address)
  sent_at  timestamptz not null default now(),
  unique (kind, ref)
);
create table if not exists request_log (
  key  text not null,
  at   timestamptz not null default now()
);
create index if not exists request_log_key_at on request_log (key, at);

-- ── row level security: on everywhere, and no policies: the browser reads nothing straight from the tables ──
alter table lifters        enable row level security;
alter table lift_sessions  enable row level security;
alter table lift_partners  enable row level security;
alter table lift_reports   enable row level security;
alter table lift_connections enable row level security;
alter table lift_messages  enable row level security;
alter table workouts       enable row level security;
alter table workout_spots  enable row level security;
alter table workout_comments enable row level security;
alter table workout_confirms enable row level security;
alter table test_results   enable row level security;
alter table lift_reviews   enable row level security;
alter table sent_messages  enable row level security;
alter table request_log    enable row level security;
-- every read goes through the edge functions (service role). The old "own profile" policy let a member read their own
-- lifters.rely (no-show and late counts, moderators only) with the public key and their JWT, so it goes (LK5 review)
drop policy if exists "own profile" on lifters;

-- ── upgrading a database made from an earlier version of this file ──
-- ("create table if not exists" leaves old tables alone, so new columns and wider checks are added here)
alter table lifters       add column if not exists role text not null default 'member';
alter table lifters drop constraint if exists lifters_role_check;   -- the column added above came without its check (scan #129)
alter table lifters add constraint lifters_role_check check (role in ('member', 'moderator'));
alter table lifters       add column if not exists show_on_sex_boards boolean not null default false;
-- How I'm feeling (slice MOOD): one line under the name, under 30 characters (checkMood in _shared/levels.js counts code
-- points, as char_length does), set and cleared only by the mood_save action. Shown while mood_at is under 24 hours old
-- (moodLive): the edge functions send null after that, so an old mood never leaves the server. RLS unchanged.
alter table lifters add column if not exists mood    text;
alter table lifters add column if not exists mood_at timestamptz;
alter table lifters drop constraint if exists lifters_mood_check;
alter table lifters add constraint lifters_mood_check check (mood is null or (char_length(mood) between 1 and 29 and mood !~ '[\r\n]'));
alter table lift_connections add column if not exists session_id uuid references lift_sessions (id) on delete set null;
alter table lift_connections add column if not exists ended_at timestamptz;
alter table lift_connections drop constraint if exists lift_connections_status_check;
alter table lift_connections add constraint lift_connections_status_check check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'ended'));
-- the session chat (GC part C, G6) on an older lift_messages; lift_messages_sent serves the thread and inbox by sender, lift_messages_received inbox by recipient (scan #127)
alter table lift_messages add column if not exists session_id uuid references lift_sessions (id) on delete set null;
alter table lift_messages add column if not exists quick text;
alter table lift_messages drop constraint if exists lift_messages_quick_check;
alter table lift_messages add constraint lift_messages_quick_check check (quick is null or quick ~ '^[a-z_]{2,24}$');
create index if not exists lift_messages_sent on lift_messages (sender_id, recipient_id, created_at desc);
create index if not exists lift_messages_received on lift_messages (recipient_id, created_at desc);
alter table sent_messages drop column if exists email;   -- addresses outlived deleted accounts (scan #125)
alter table lift_sessions add column if not exists lat double precision;
alter table lift_sessions add column if not exists lng double precision;
alter table workouts add column if not exists flags jsonb not null default '[]'::jsonb;
alter table workouts add column if not exists cleared_at timestamptz;
alter table workouts add column if not exists rejected_at timestamptz;
alter table lift_sessions drop constraint if exists lift_sessions_focus_check;
alter table lift_sessions add constraint lift_sessions_focus_check check (focus in ('Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full body', 'Powerlifting', 'Olympic lifts', 'Arms & shoulders', 'Test day'));
alter table lift_sessions drop constraint if exists lift_sessions_partners_wanted_check;
alter table lift_sessions add constraint lift_sessions_partners_wanted_check check (partners_wanted between 1 and 12);
alter table lift_reports drop constraint if exists lift_reports_subject_type_check;
alter table lift_reports add constraint lift_reports_subject_type_check check (subject_type in ('session', 'lifter', 'workout', 'comment', 'message', 'photo'));
-- names made from an email before the fix (scan #0): the old fallback was the address's local part, cut to 40 characters.
-- Those members become "Member" and are asked for a name before they join, connect or message. Runs once in effect:
-- after it, no name equals its email's local part unless a member typed it in themselves since (then it asks again).
update lifters set display_name = 'Member'
  where display_name <> 'Member' and lower(display_name) = lower(left(split_part(email, '@', 1), 40));

-- (lift_post, lift_join and lift_edit live in the lock-in block at the end of this file.)

-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Presence (LS 1.3 + GC A2, Slice LK1b): "Online", "At the gym" and "Need a spotter", verified and timed on the server.
-- Facts with an end time; the status shown is worked out when it is read (LS 2.5), so a spotter ask ends after 45 minutes
-- here even with the phone locked. Only presence_pulse writes lifter_presence (I9). Safe to re-run.
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- the member's own time zone (for quiet hours later): stored by the pulse action when the page sends a valid one
alter table lifters add column if not exists tz text not null default '';

create table if not exists lifter_presence (
  lifter_id   uuid primary key references lifters (id) on delete cascade,
  seen_at     timestamptz not null default now(),        -- last heartbeat from an open, visible page
  hidden      boolean not null default true,             -- nobody is listed until they pick a status once; "Hide me" sets it back
  picked      boolean not null default false,            -- has picked a status at least once (the page says "hidden until you pick")
  gym         text not null default '' check (length(gym) <= 60),
  gym_until   timestamptz,                               -- "At the gym" until then
  spot_until  timestamptz,                               -- "Need a spotter" until then (45 minutes)
  beats       int not null default 0,                    -- writes in the current minute (the brake)
  beats_from  timestamptz not null default now()
);
alter table lifter_presence add column if not exists picked  boolean not null default false;
alter table lifter_presence add column if not exists gym_id  text;
alter table lifter_presence add column if not exists gym_key text not null default '';
alter table lifter_presence drop constraint if exists lifter_presence_gym_ref;
alter table lifter_presence add constraint lifter_presence_gym_ref check (length(gym_key) <= 72 and (
     (gym_id is null and (gym_key = '' or gym_key ~ '^tx:.'))
  or (gym_id is not null and gym_id ~ '^g[0-9a-z]{4}$' and gym_key = 'id:' || gym_id)));
create index if not exists lifter_presence_seen on lifter_presence (seen_at);
alter table lifter_presence enable row level security;

-- The numbers come from lockRules() in js/levels.js (p_rules); the defaults below are the same numbers (test-levels checks).
create or replace function lift_rule(p_rules jsonb, p_key text, p_default int) returns int
language sql immutable as $$ select coalesce((p_rules ->> p_key)::int, p_default) $$;

-- Presence. p_lifter null = a visitor (nothing is written). p_set: null (just "I'm still here") | 'online' | 'gym' | 'spot' | 'hidden'
-- | 'away' (signing out: drops off the list now, keeps the hidden choice as it was). p_gym / p_gym_id / p_gym_key: what the
-- edge function's placeFrom decided (listed or typed), stored together.
-- { code: 'ok' | 'slow' | 'need_gym', me: { status, gym, gym_id, gym_key, until, hidden, picked } | null,
--   people: [{ id, display_name, level, status, gym, gym_id, gym_key, until }], counts: { online, gym, spot } }
-- Who may see a person's gym and until is decided by the edge function (placeVisible): this returns them for everyone.
drop function if exists presence_pulse(uuid, text, text, jsonb);
create or replace function presence_pulse(p_lifter uuid, p_set text, p_gym text, p_gym_id text, p_gym_key text, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me lifter_presence; code text := 'ok'; people jsonb; counts jsonb; mine jsonb := null;
  fresh interval := make_interval(secs => lift_rule(p_rules, 'online_sec', 150));
  gym_for interval := make_interval(mins => lift_rule(p_rules, 'gym_min', 90));
  spot_for interval := make_interval(mins => lift_rule(p_rules, 'spot_min', 45));
  g text := left(btrim(coalesce(p_gym, '')), 60);
begin
  if p_lifter is not null then
    insert into lifter_presence (lifter_id) values (p_lifter) on conflict (lifter_id) do nothing;
    select * into me from lifter_presence where lifter_id = p_lifter for update;
    if me.beats_from < now() - interval '1 minute' then me.beats := 0; me.beats_from := now(); end if;
    if me.beats >= lift_rule(p_rules, 'beat_max', 30) and coalesce(p_set, '') not in ('hidden', 'away') then
      code := 'slow';   -- the brake; backing out (Hide me, signing out) is never held
    elsif p_set in ('gym', 'spot') and length(g) < 2 and length(me.gym) < 2 then
      code := 'need_gym';
    else
      if p_set in ('gym', 'spot') and length(g) >= 2 then me.gym := g; me.gym_id := nullif(p_gym_id, ''); me.gym_key := coalesce(p_gym_key, ''); end if;
      if p_set = 'online' then me.hidden := false; me.picked := true; me.gym_until := null; me.spot_until := null;
      elsif p_set = 'gym' then me.hidden := false; me.picked := true; me.gym_until := now() + gym_for; me.spot_until := null;
      elsif p_set = 'spot' then me.hidden := false; me.picked := true; me.gym_until := now() + gym_for; me.spot_until := now() + spot_for;
      elsif p_set = 'hidden' then me.hidden := true; me.picked := true; me.gym_until := null; me.spot_until := null;
      elsif p_set = 'away' then me.gym_until := null; me.spot_until := null;
      end if;
      update lifter_presence set seen_at = case when p_set = 'away' then now() - fresh else now() end, hidden = me.hidden, picked = me.picked,
        gym = me.gym, gym_id = me.gym_id, gym_key = me.gym_key, gym_until = me.gym_until, spot_until = me.spot_until,
        beats = me.beats + 1, beats_from = me.beats_from
      where lifter_id = p_lifter;
    end if;
    select jsonb_build_object(
      'hidden', p.hidden, 'picked', p.picked, 'gym', p.gym, 'gym_id', p.gym_id, 'gym_key', p.gym_key,
      'status', case when p.hidden then 'hidden' when p.spot_until > now() then 'spot' when p.gym_until > now() then 'gym' else 'online' end,
      'until', case when p.hidden then null when p.spot_until > now() then p.spot_until when p.gym_until > now() then p.gym_until else null end)
    into mine from lifter_presence p where p.lifter_id = p_lifter;
  end if;
  with live as (
    select p.lifter_id, l.display_name, l.level, p.seen_at,
      case when p.spot_until > now() then 'spot' when p.gym_until > now() then 'gym' else 'online' end as status,
      case when p.spot_until > now() or p.gym_until > now() then p.gym else '' end as gym,
      case when p.spot_until > now() or p.gym_until > now() then p.gym_id else null end as gym_id,
      case when p.spot_until > now() or p.gym_until > now() then p.gym_key else '' end as gym_key,
      case when p.spot_until > now() then p.spot_until when p.gym_until > now() then p.gym_until else null end as until
    from lifter_presence p join lifters l on l.id = p.lifter_id
    where not p.hidden and l.banned_at is null
      and (p.seen_at > now() - fresh or p.gym_until > now() or p.spot_until > now())),
  top as (
    select * from live where lifter_id is distinct from p_lifter
    order by case status when 'spot' then 0 when 'gym' then 1 else 2 end, seen_at desc
    limit lift_rule(p_rules, 'list_max', 50))
  select
    (select coalesce(jsonb_agg(jsonb_build_object('id', lifter_id, 'display_name', display_name, 'level', level, 'status', status, 'gym', gym,
       'gym_id', gym_id, 'gym_key', gym_key, 'until', until) order by case status when 'spot' then 0 when 'gym' then 1 else 2 end, seen_at desc), '[]'::jsonb) from top),
    (select jsonb_build_object('online', count(*) filter (where status = 'online'), 'gym', count(*) filter (where status = 'gym'), 'spot', count(*) filter (where status = 'spot')) from live)
  into people, counts;
  return jsonb_build_object('code', code, 'me', mine, 'people', people, 'counts', counts);
end $$;

revoke all on function lift_rule(jsonb, text, int), presence_pulse(uuid, text, text, text, text, jsonb) from public, anon, authenticated;
grant execute on function lift_rule(jsonb, text, int), presence_pulse(uuid, text, text, text, text, jsonb) to service_role;

-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Lock-in (LS 1.3 with D3, D21-D24; Slice LK2a): a request the host locks in, instant sessions, no double booking,
-- asks to train, check-in and running late, the inbox, and blocks (GC part D, the table and lift_blocked only).
-- Folded in so no function is re-created later: GC Δ L1 (gym id and key on post / edit), L2 (on asks), L4 (blocks),
-- L5 ('blocked' end code, all 19 notice kinds), L21 (Another time), L22 (too_new, two waiting asks from non-partners),
-- L23 (a "Not this time" holds 7 days per host; new accounts can't crowd a session), C27 (a deleted host keeps the record).
-- Every time window is decided here, on the database clock (I11). The numbers come from lockRules() in js/levels.js
-- (p_rules); the defaults below are the same numbers, and a unit test keeps the two in step.
-- Lock order, always: people first (advisory, sorted), then the session row. A function that only releases
-- (drop, call off) takes just the session row, so nothing can wait in a circle.
-- js/lockin.js is the JavaScript twin of these functions (the demo and the mock run it); test-sql checks they agree.
-- Safe to re-run.
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- ── members: what matching, alerts and asks need (home_gym* came with the gym directory, tz with presence) ──
alter table lifters add column if not exists usual_times   text[] not null default '{}' check (usual_times <@ array['mornings', 'midday', 'evenings', 'weekends']);
alter table lifters add column if not exists onboarded_at  timestamptz;                       -- finished or skipped the first run
alter table lifters add column if not exists alerts_on     boolean not null default false;    -- "tell me about new sessions at my gym"
alter table lifters add column if not exists quiet_start   int not null default 1320 check (quiet_start between 0 and 1439);   -- 10:00 PM
alter table lifters add column if not exists quiet_end     int not null default 420  check (quiet_end between 0 and 1439);     -- 7:00 AM
-- the cron's alert lookup (LK8, SPEC 1.3): members with alerts on at a gym. Re-created narrowed (it was plain before alerts)
drop index if exists lifters_home_gym;
create index lifters_home_gym on lifters (home_gym_key) where alerts_on and home_gym_key <> '';
alter table lifters add column if not exists asks_from     text not null default 'everyone' check (asks_from in ('everyone', 'connections', 'nobody'));
alter table lifters add column if not exists shows_up      boolean not null default false;    -- the only reliability fact that ever leaves the server
alter table lifters add column if not exists rely          jsonb not null default '{}'::jsonb; -- { kept, late, no_show, counted, partners, at }: moderators only

-- ── sessions: private ones (from an ask), instant ones (Test Days and last-minute posts) ──
alter table lift_sessions add column if not exists visibility  text not null default 'board' check (visibility in ('board', 'private'));
alter table lift_sessions add column if not exists instant     boolean not null default false;
alter table lift_sessions add column if not exists cancel_code text check (cancel_code in ('host', 'busy', 'account', 'removed', 'empty'));
alter table lift_sessions add column if not exists origin      text not null default 'post' check (origin in ('post', 'ask', 'weekly'));
alter table lift_sessions add column if not exists origin_id   uuid;
update lift_sessions set instant = true where focus = 'Test day' and not instant;
drop index if exists lift_sessions_board;
create index if not exists lift_sessions_board2 on lift_sessions (starts_at) where status = 'open' and hidden_at is null and visibility = 'board';
-- C27 / scan #8: a host who deletes their account no longer takes other members' Test Day results and reviews with them.
-- A past session stays with no host ("Member" on the page); the lifters_release trigger (after lift_release) calls their upcoming
-- ones off first. Every function below answers gone / not_host for a null host or a null actor.
alter table lift_sessions alter column host_id drop not null;
alter table lift_sessions drop constraint if exists lift_sessions_host_id_fkey;
alter table lift_sessions add constraint lift_sessions_host_id_fkey foreign key (host_id) references lifters (id) on delete set null;

-- ── partners: a row is a request that the host locks in ──
-- Existing rows were instant joins: they become locked, with both times set to when they joined.
alter table lift_partners add column if not exists status        text not null default 'locked';
alter table lift_partners add column if not exists requested_at  timestamptz not null default now();
alter table lift_partners add column if not exists locked_at     timestamptz;
alter table lift_partners add column if not exists ended_at      timestamptz;
alter table lift_partners add column if not exists ended_by      text;
alter table lift_partners add column if not exists end_code      text;
alter table lift_partners add column if not exists cancel_reason text;
alter table lift_partners add column if not exists late_cancel   boolean not null default false;
update lift_partners set requested_at = joined_at, locked_at = joined_at where status = 'locked' and locked_at is null;
alter table lift_partners drop constraint if exists lift_partners_shape;
alter table lift_partners add constraint lift_partners_shape check (
      status in ('requested', 'locked', 'declined', 'cancelled', 'expired')
  and ((status in ('requested', 'locked')) = (ended_at is null))                 -- live rows have no end; ended rows have one
  and ((ended_at is null) = (ended_by is null)) and ((ended_at is null) = (end_code is null))
  and (status <> 'locked' or locked_at is not null)
  and (status <> 'requested' or locked_at is null)
  and (ended_by is null or ended_by in ('partner', 'host', 'system'))
  and (end_code is null or end_code in ('declined', 'filled', 'timeout', 'moved', 'session_off', 'busy', 'account', 'withdrawn', 'cant_make_it', 'removed', 'blocked'))
  and (cancel_reason is null or cancel_reason in ('sick', 'work', 'travel', 'injury', 'plans', 'other'))
  and (not late_cancel or (status = 'cancelled' and locked_at is not null))
);
create index if not exists lift_partners_session_status on lift_partners (session_id, status);
create index if not exists lift_partners_lifter_status on lift_partners (lifter_id, status);

-- ── check-in ("I'm here") and running-late notes ──
create table if not exists session_checkins (
  session_id  uuid not null references lift_sessions (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  at          timestamptz not null default now(),
  near        boolean,                                   -- a yes/no worked out on the phone; coordinates are never sent or stored
  primary key (session_id, lifter_id)
);
create table if not exists session_late (
  session_id  uuid not null references lift_sessions (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  minutes     int not null check (minutes in (5, 10, 15)),
  sent        int not null default 1 check (sent between 1 and 3),
  at          timestamptz not null default now(),
  primary key (session_id, lifter_id)
);

-- ── ask to train: a private proposal. The session only exists once the other person says yes. ──
create table if not exists lift_asks (
  id            uuid primary key default gen_random_uuid(),
  from_id       uuid not null references lifters (id) on delete cascade,
  to_id         uuid not null references lifters (id) on delete cascade,
  gym           text not null check (length(gym) between 2 and 60),
  gym_id        text,                                     -- as on lift_sessions (GC Δ L2)
  gym_key       text not null default '',
  date          date not null,
  start_min     int  not null check (start_min between 0 and 1439),
  tz            text not null default 'UTC',
  starts_at     timestamptz not null,
  focus         text not null check (focus in ('Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full body', 'Powerlifting', 'Olympic lifts', 'Arms & shoulders')),
  status        text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'expired')),
  decline_code  text check (decline_code in ('another_time')),   -- "Another time": no cooling-off for either side (GC Δ L21)
  session_id    uuid references lift_sessions (id) on delete set null,   -- set when accepted
  created_at    timestamptz not null default now(),
  expires_at    timestamptz not null,                     -- the earlier of 1 hour before start and 48 hours after asking
  responded_at  timestamptz,
  check (from_id <> to_id),
  check ((status = 'pending') = (responded_at is null))
);
alter table lift_asks add column if not exists gym_id       text;
alter table lift_asks add column if not exists gym_key      text not null default '';
alter table lift_asks add column if not exists decline_code text check (decline_code in ('another_time'));
alter table lift_asks drop constraint if exists lift_asks_gym_ref;
alter table lift_asks add constraint lift_asks_gym_ref check (length(gym_key) <= 72 and (
     (gym_id is null and (gym_key = '' or gym_key ~ '^tx:.'))
  or (gym_id is not null and gym_id ~ '^g[0-9a-z]{4}$' and gym_key = 'id:' || gym_id)));
create unique index if not exists lift_asks_pair on lift_asks (least(from_id, to_id), greatest(from_id, to_id)) where status = 'pending';
create index if not exists lift_asks_to on lift_asks (to_id, status);
create index if not exists lift_asks_from on lift_asks (from_id, status, responded_at);

-- ── the inbox: one row per thing a member should hear about, written once (C4: all 19 kinds from the start) ──
-- (lifter_id, kind, ref) is the once-only key for the in-app line AND for its email (emailed_at).
create table if not exists lift_notices (
  id          bigint generated always as identity primary key,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  kind        text not null constraint lift_notices_kind_check check (kind in (
                'request_new', 'joined', 'locked', 'declined', 'request_closed', 'partner_out', 'session_off',
                'late', 'here', 'ask_new', 'ask_yes', 'ask_no', 'ask_closed', 'starts_soon', 'gym_new', 'cleared',
                'msg', 'keep_new', 'keep_yes')),
  ref         text not null check (length(ref) between 1 and 160),
  session_id  uuid references lift_sessions (id) on delete set null,
  actor_id    uuid references lifters (id) on delete set null,
  facts       jsonb not null default '{}'::jsonb,        -- a snapshot: { name, gym, date, start_min, tz, focus, minutes, why }. Never an email or contact line
  created_at  timestamptz not null default now(),
  read_at     timestamptz,
  emailed_at  timestamptz,                               -- claimed before sending, so one notice is one email at most
  unique (lifter_id, kind, ref)
);
create index if not exists lift_notices_inbox on lift_notices (lifter_id, created_at desc);
create index if not exists lift_notices_unsent on lift_notices (created_at) where emailed_at is null;

-- ── blocks (GC part D; C6): the table and lift_blocked came first (LK2a), so join and ask refuse a blocked pair from
-- day one; lift_block() came with the session chat (G6). Only lift_block writes this table. ──
create table if not exists lift_blocks (
  blocker_id  uuid not null references lifters (id) on delete cascade,
  blocked_id  uuid not null references lifters (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists lift_blocks_blocked on lift_blocks (blocked_id);

alter table session_checkins enable row level security;
alter table session_late     enable row level security;
alter table lift_asks        enable row level security;
alter table lift_notices     enable row level security;
alter table lift_blocks      enable row level security;
revoke all on lift_blocks from anon, authenticated;

-- ── gym photos (slice PHOTO): a portfolio of up to 12 photos, taken in the app at the gym the member's At the gym status
-- shows. Only the spotme function writes it (photo_add, photo_delete), and the cron (screening a pending photo again).
-- place and stamp are the server's ("Chuze · Fullerton · 12/15/2026 · 6:37 AM", the gym's time zone, server time); the
-- page never sends them. status: pending (in the private quarantine bucket, waiting for the screen), live (passed, copied
-- to the photos bucket), refused (the image deleted; the row stays for the 24-hour counts). deleted_at: the owner deleted
-- it (the image goes at once; the row keeps the day's count honest). hidden_at: three reports, or a moderator. ──
create table if not exists lift_photos (
  id           uuid primary key default gen_random_uuid(),
  lifter_id    uuid not null references lifters (id) on delete cascade,
  gym_id       text not null check (gym_id ~ '^g[0-9a-z]{4}$'),
  place        text not null check (length(place) between 1 and 80),
  stamp        text not null check (length(stamp) between 1 and 120),
  taken_at     timestamptz not null default now(),
  path         text not null check (length(path) <= 120),
  bytes        int not null default 0 check (bytes between 0 and 2000000),
  w            int check (w between 1 and 4096),
  h            int check (h between 1 and 4096),
  status       text not null default 'pending' check (status in ('pending', 'live', 'refused')),
  verdict      text not null default '' check (length(verdict) <= 80),
  tries        int not null default 0,
  screened_at  timestamptz,
  hidden_at    timestamptz,
  deleted_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index if not exists lift_photos_owner on lift_photos (lifter_id, created_at desc);
create index if not exists lift_photos_pending on lift_photos (created_at) where status = 'pending';
alter table lift_photos enable row level security;
revoke all on lift_photos from anon, authenticated;

-- The two buckets, both private: no storage policy names them, so only the service role (the edge functions) can read or
-- write; members get signed links that last an hour. JPEG only, under 1 MB. Supabase only: a plain Postgres has no
-- storage schema, and this block then does nothing.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('photos-quarantine', 'photos-quarantine', false, 1000000, array['image/jpeg']),
             ('photos', 'photos', false, 1000000, array['image/jpeg'])
      on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- ── the writes that must not race ──
drop function if exists lift_post(uuid, jsonb);
drop function if exists lift_join(uuid, uuid);
drop function if exists lift_edit(uuid, uuid, jsonb);
drop function if exists lift_drop(uuid, uuid, uuid, text, text, jsonb);       -- the signature before p_late_ok
drop function if exists lift_ask_answer(uuid, uuid, text, jsonb);             -- the signature before p_code (GC Δ L21)

-- Either of two people has blocked the other.
create or replace function lift_blocked(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from lift_blocks
                 where (blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a))
$$;

-- One lock per person, taken in id order. lift_post has always used this key, so posting queues with it too.
create or replace function lift_guard(p_ids uuid[]) returns void
language plpgsql security definer set search_path = public as $$
declare i uuid;
begin
  for i in select distinct x from unnest(p_ids) as x where x is not null order by x loop
    perform pg_advisory_xact_lock(hashtextextended(i::text, 0));
  end loop;
end $$;

-- Is this person already committed (locked in as a partner, or hosting someone who is locked in) within
-- p_span minutes of p_at? Returns that session's id, or null.
create or replace function lift_busy(p_lifter uuid, p_at timestamptz, p_except uuid, p_span int) returns uuid
language sql stable security definer set search_path = public as $$
  select s.id from lift_sessions s
  where s.status = 'open' and s.cancel_code is distinct from 'removed' and s.id is distinct from p_except   -- a report-hidden session still binds the people locked into it
    and s.starts_at > p_at - make_interval(mins => p_span) and s.starts_at < p_at + make_interval(mins => p_span)
    and s.starts_at + make_interval(mins => p_span) > now()
    and exists (select 1 from lift_partners p where p.session_id = s.id and p.status = 'locked'
                and (p.lifter_id = p_lifter or s.host_id = p_lifter))
  order by s.starts_at, s.id limit 1
$$;

-- A person has just become committed at p_at (session p_keep). Everything else they had on offer for that
-- time is closed in the same transaction: requests they sent, their own post nobody is locked into, asks.
-- Returns what changed, so the caller can tell the people affected.
create or replace function lift_clear_offers(p_lifter uuid, p_at timestamptz, p_keep uuid, p_span int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare changed jsonb := '[]'::jsonb; r record; told jsonb;
  lo timestamptz := p_at - make_interval(mins => p_span); hi timestamptz := p_at + make_interval(mins => p_span);
begin
  for r in
    update lift_partners p set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'busy'
    from lift_sessions s
    where p.session_id = s.id and p.lifter_id = p_lifter and p.status = 'requested' and s.id is distinct from p_keep
      and s.starts_at > lo and s.starts_at < hi
    returning p.session_id, s.host_id
  loop
    changed := changed || jsonb_build_object('kind', 'request', 'session_id', r.session_id, 'lifter_id', p_lifter, 'host_id', r.host_id);
  end loop;
  for r in
    select s.id from lift_sessions s
    where s.host_id = p_lifter and s.status = 'open' and s.id is distinct from p_keep and s.starts_at > now()
      and s.starts_at > lo and s.starts_at < hi
      and not exists (select 1 from lift_partners p where p.session_id = s.id and p.status = 'locked')
    order by s.starts_at, s.id
    for update of s
  loop
    with gone as (
      update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'session_off'
      where session_id = r.id and status = 'requested' returning lifter_id)
    select coalesce(jsonb_agg(lifter_id order by lifter_id), '[]'::jsonb) into told from gone;
    update lift_sessions set status = 'cancelled', cancelled_at = now(), cancel_code = 'busy', updated_at = now() where id = r.id;
    changed := changed || jsonb_build_object('kind', 'session', 'session_id', r.id, 'host_id', p_lifter, 'told', told);
  end loop;
  for r in
    update lift_asks a set status = 'expired', responded_at = now()
    where a.status = 'pending' and (a.from_id = p_lifter or a.to_id = p_lifter) and a.starts_at > lo and a.starts_at < hi
    returning a.id, a.from_id, a.to_id
  loop
    changed := changed || jsonb_build_object('kind', 'ask', 'ask_id', r.id, 'from_id', r.from_id, 'to_id', r.to_id, 'busy_id', p_lifter);
  end loop;
  return changed;
end $$;

-- Post: one upcoming session on the board per host, and never on top of something they are locked into.
-- gym, gym_id, gym_key: what the edge function's placeFrom decided (GC Δ L1). Returns { id } or { reason: 'open_exists' | 'busy', with }.
create or replace function lift_post(p_host uuid, p_row jsonb, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare new_id uuid; at timestamptz := (p_row->>'starts_at')::timestamptz; clash uuid;
begin
  perform lift_guard(array[p_host]);
  if exists (select 1 from lift_sessions where host_id = p_host and status = 'open' and hidden_at is null
             and visibility = 'board' and starts_at > now()) then
    return jsonb_build_object('reason', 'open_exists');
  end if;
  clash := lift_busy(p_host, at, null, lift_rule(p_rules, 'span', 90));
  if clash is not null then return jsonb_build_object('reason', 'busy', 'with', clash); end if;
  insert into lift_sessions (host_id, level, gym, gym_id, gym_key, date, start_min, tz, starts_at, focus, partners_wanted, note, open_to, lat, lng, instant)
  values (p_host, p_row->>'level', p_row->>'gym', nullif(p_row->>'gym_id', ''), coalesce(p_row->>'gym_key', ''), (p_row->>'date')::date, (p_row->>'start_min')::int,
          p_row->>'tz', at, p_row->>'focus', (p_row->>'partners_wanted')::int, coalesce(p_row->>'note', ''), coalesce(p_row->>'open_to', 'everyone'),
          (p_row->>'lat')::double precision, (p_row->>'lng')::double precision,
          (p_row->>'focus') = 'Test day' or at - now() < make_interval(mins => lift_rule(p_rules, 'instant', 120)))
  returning id into new_id;
  return jsonb_build_object('id', new_id);
end $$;

-- Spot me. On an instant session it locks you in; otherwise it leaves a request for the host.
-- { code: 'ok', status: 'requested' | 'locked', again, host_id, closed: [lifter ids], cleared: [...] }
-- or { code: 'gone' | 'host' | 'started' | 'moved' (starts_at) | 'not_again' | 'open_to' | 'full' | 'busy' (with) | 'closing' | 'crowded' | 'too_many' }
-- p_seen is the start time the page was showing: if the host moved it in the meantime, nothing is written ('moved').
-- A blocked pair, a banned host and a deleted host all read as 'gone'.
create or replace function lift_join(p_session uuid, p_lifter uuid, p_rules jsonb default '{}'::jsonb, p_seen timestamptz default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; r lift_partners; h uuid; n int; who text; clash uuid; had boolean;
  span int := lift_rule(p_rules, 'span', 90);
  closes interval := make_interval(mins => lift_rule(p_rules, 'close', 60));
  fresh interval := make_interval(hours => lift_rule(p_rules, 'new_h', 24));
  closed jsonb := '[]'::jsonb; cleared jsonb := '[]'::jsonb;
begin
  select host_id into h from lift_sessions where id = p_session;
  if h is null then return jsonb_build_object('code', 'gone'); end if;
  perform lift_guard(array[h, p_lifter]);
  if lift_blocked(h, p_lifter) then return jsonb_build_object('code', 'gone'); end if;                       -- GC Δ L4
  select * into s from lift_sessions where id = p_session for update;
  if not found or s.host_id is null or s.status <> 'open' or s.hidden_at is not null or s.visibility <> 'board' then return jsonb_build_object('code', 'gone'); end if;
  if exists (select 1 from lifters where id = s.host_id and banned_at is not null) then return jsonb_build_object('code', 'gone'); end if;   -- scan #47
  if s.host_id = p_lifter then return jsonb_build_object('code', 'host'); end if;
  if s.starts_at <= now() then return jsonb_build_object('code', 'started'); end if;
  select * into r from lift_partners where session_id = p_session and lifter_id = p_lifter for update;
  had := found;
  if had and r.status = 'locked' then return jsonb_build_object('code', 'ok', 'status', 'locked', 'again', true, 'host_id', s.host_id); end if;
  if had and r.status = 'requested' and not s.instant and now() < s.starts_at - closes then
    return jsonb_build_object('code', 'ok', 'status', 'requested', 'again', true, 'host_id', s.host_id);
  end if;
  if p_seen is not null and p_seen <> s.starts_at then return jsonb_build_object('code', 'moved', 'starts_at', s.starts_at); end if;
  if had and (r.status = 'declined' or r.ended_by = 'host' or r.late_cancel) then return jsonb_build_object('code', 'not_again'); end if;
  if exists (select 1 from lift_partners p join lift_sessions x on x.id = p.session_id                          -- GC Δ L23: 7 days per host
             where x.host_id = s.host_id and p.lifter_id = p_lifter and p.status = 'declined'
               and p.ended_at > now() - make_interval(days => lift_rule(p_rules, 'not_again_d', 7))) then
    return jsonb_build_object('code', 'not_again');
  end if;
  if s.open_to <> 'everyone' then
    select sex into who from lifters where id = p_lifter;
    if who is null or (s.open_to = 'women' and who <> 'female') or (s.open_to = 'men' and who <> 'male') then
      return jsonb_build_object('code', 'open_to');
    end if;
  end if;
  select count(*) into n from lift_partners where session_id = p_session and status = 'locked';
  if n >= s.partners_wanted then return jsonb_build_object('code', 'full'); end if;
  clash := lift_busy(p_lifter, s.starts_at, p_session, span);
  if clash is not null then return jsonb_build_object('code', 'busy', 'with', clash); end if;

  if s.instant then
    if lift_busy(s.host_id, s.starts_at, p_session, span) is not null then return jsonb_build_object('code', 'gone'); end if;
    insert into lift_partners (session_id, lifter_id, status, requested_at, locked_at)
    values (p_session, p_lifter, 'locked', now(), now())
    on conflict (session_id, lifter_id) do update set status = 'locked', requested_at = now(), locked_at = now(),
      ended_at = null, ended_by = null, end_code = null, cancel_reason = null, late_cancel = false;
    if n + 1 >= s.partners_wanted then
      with gone as (
        update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'filled'
        where session_id = p_session and status = 'requested' returning lifter_id)
      select coalesce(jsonb_agg(lifter_id order by lifter_id), '[]'::jsonb) into closed from gone;
    end if;
    cleared := lift_clear_offers(p_lifter, s.starts_at, p_session, span) || lift_clear_offers(s.host_id, s.starts_at, p_session, span);
    return jsonb_build_object('code', 'ok', 'status', 'locked', 'again', false, 'host_id', s.host_id, 'closed', closed, 'cleared', cleared);
  end if;

  if now() >= s.starts_at - closes then return jsonb_build_object('code', 'closing'); end if;
  if (select count(*) from lift_partners where session_id = p_session and status = 'requested' and lifter_id <> p_lifter)
     >= lift_rule(p_rules, 'max_pending', 6) then return jsonb_build_object('code', 'crowded'); end if;
  if exists (select 1 from lifters where id = p_lifter and created_at > now() - fresh)                         -- GC Δ L23: new accounts
     and (select count(*) from lift_partners p join lifters l on l.id = p.lifter_id
          where p.session_id = p_session and p.status = 'requested' and p.lifter_id <> p_lifter and l.created_at > now() - fresh)
         >= lift_rule(p_rules, 'new_max', 2) then return jsonb_build_object('code', 'crowded'); end if;
  if (select count(*) from lift_partners p join lift_sessions x on x.id = p.session_id
      where p.lifter_id = p_lifter and p.status = 'requested' and p.session_id <> p_session and now() < x.starts_at - closes)
     >= lift_rule(p_rules, 'max_my_pending', 5) then return jsonb_build_object('code', 'too_many'); end if;
  insert into lift_partners (session_id, lifter_id, status, requested_at, locked_at)
  values (p_session, p_lifter, 'requested', now(), null)
  on conflict (session_id, lifter_id) do update set status = 'requested', requested_at = now(), locked_at = null,
    ended_at = null, ended_by = null, end_code = null, cancel_reason = null, late_cancel = false;
  return jsonb_build_object('code', 'ok', 'status', 'requested', 'again', false, 'host_id', s.host_id, 'closed', closed, 'cleared', cleared);
end $$;

-- The host locks a request in. If that fills the session, the other requests close in the same transaction.
-- { code: 'ok', status: 'locked', again, closed: [lifter ids], cleared: [...] }
-- or { code: 'gone' | 'not_host' | 'started' | 'no_request' | 'expired' | 'full' | 'busy' | 'host_busy' (with) }
create or replace function lift_lock(p_session uuid, p_host uuid, p_lifter uuid, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; r lift_partners; n int; clash uuid;
  span int := lift_rule(p_rules, 'span', 90);
  closed jsonb := '[]'::jsonb; cleared jsonb;
begin
  perform lift_guard(array[p_host, p_lifter]);
  select * into s from lift_sessions where id = p_session for update;
  if not found or s.status <> 'open' or s.hidden_at is not null then return jsonb_build_object('code', 'gone'); end if;
  if s.host_id is null or s.host_id is distinct from p_host then return jsonb_build_object('code', 'not_host'); end if;
  if s.starts_at <= now() then return jsonb_build_object('code', 'started'); end if;
  select * into r from lift_partners where session_id = p_session and lifter_id = p_lifter for update;
  if not found then return jsonb_build_object('code', 'no_request'); end if;
  if r.status = 'locked' then return jsonb_build_object('code', 'ok', 'status', 'locked', 'again', true, 'closed', closed, 'cleared', '[]'::jsonb); end if;
  if r.status <> 'requested' then return jsonb_build_object('code', 'no_request', 'was', r.status, 'why', r.end_code); end if;
  if now() >= s.starts_at - make_interval(mins => lift_rule(p_rules, 'close', 60)) then
    update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'timeout'
    where session_id = p_session and lifter_id = p_lifter;
    return jsonb_build_object('code', 'expired');
  end if;
  if exists (select 1 from lifters where id = p_lifter and banned_at is not null) then
    update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'account'
    where session_id = p_session and lifter_id = p_lifter;
    return jsonb_build_object('code', 'no_request', 'was', 'expired', 'why', 'account');
  end if;
  select count(*) into n from lift_partners where session_id = p_session and status = 'locked';
  if n >= s.partners_wanted then return jsonb_build_object('code', 'full'); end if;
  clash := lift_busy(p_lifter, s.starts_at, p_session, span);
  if clash is not null then
    update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'busy'
    where session_id = p_session and lifter_id = p_lifter;
    return jsonb_build_object('code', 'busy');
  end if;
  clash := lift_busy(p_host, s.starts_at, p_session, span);
  if clash is not null then return jsonb_build_object('code', 'host_busy', 'with', clash); end if;
  update lift_partners set status = 'locked', locked_at = now() where session_id = p_session and lifter_id = p_lifter;
  if n + 1 >= s.partners_wanted then
    with gone as (
      update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'filled'
      where session_id = p_session and status = 'requested' returning lifter_id)
    select coalesce(jsonb_agg(lifter_id order by lifter_id), '[]'::jsonb) into closed from gone;
  end if;
  cleared := lift_clear_offers(p_lifter, s.starts_at, p_session, span) || lift_clear_offers(p_host, s.starts_at, p_session, span);
  return jsonb_build_object('code', 'ok', 'status', 'locked', 'again', false, 'closed', closed, 'cleared', cleared);
end $$;

-- One person's row ends: a requester withdraws, the host says "not this time", a locked partner can't make
-- it, or the host removes a locked partner. p_actor = p_target means "my own row"; otherwise p_actor must host.
-- p_only ('requested' | 'locked' | null) is what the caller believes the row is: if it has moved on, nothing
-- is written and the answer is 'changed' (a "Not this time" can never remove someone already locked in).
-- p_late_ok false = "I was not warned this is late": if it would be late, nothing is written ('would_be_late').
-- { code: 'ok', was: 'requested' | 'locked' | <an ended status>, now, late, again, emptied, private, host_id }
-- or { code: 'gone' | 'not_host' | 'no_row' | 'changed' (was) | 'started' | 'would_be_late' }
create or replace function lift_drop(p_session uuid, p_actor uuid, p_target uuid, p_only text, p_reason text, p_rules jsonb default '{}'::jsonb, p_late_ok boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; r lift_partners; mine boolean := coalesce(p_actor = p_target, false); late boolean := false; emptied boolean := false; nxt text;
begin
  select * into s from lift_sessions where id = p_session for update;
  if not found then return jsonb_build_object('code', 'gone'); end if;
  if p_actor is null or (not mine and (s.host_id is null or s.host_id <> p_actor)) then return jsonb_build_object('code', 'not_host'); end if;
  select * into r from lift_partners where session_id = p_session and lifter_id = p_target for update;
  if not found then return jsonb_build_object('code', 'no_row'); end if;
  if r.status not in ('requested', 'locked') then
    return jsonb_build_object('code', 'ok', 'was', r.status, 'now', r.status, 'late', r.late_cancel, 'again', true, 'emptied', false, 'host_id', s.host_id);
  end if;
  if p_only is not null and r.status <> p_only then return jsonb_build_object('code', 'changed', 'was', r.status); end if;
  if r.status = 'requested' then
    nxt := case when mine then 'cancelled' else 'declined' end;
    update lift_partners set status = nxt, ended_at = now(), ended_by = case when mine then 'partner' else 'host' end,
      end_code = case when mine then 'withdrawn' else 'declined' end
    where session_id = p_session and lifter_id = p_target;
    return jsonb_build_object('code', 'ok', 'was', 'requested', 'now', nxt, 'late', false, 'again', false, 'emptied', false, 'host_id', s.host_id);
  end if;
  if s.starts_at <= now() then return jsonb_build_object('code', 'started'); end if;
  late := now() > s.starts_at - make_interval(mins => lift_rule(p_rules, 'late_cancel', 120))
      and now() > r.locked_at + make_interval(mins => lift_rule(p_rules, 'grace', 5));
  if late and not coalesce(p_late_ok, true) then return jsonb_build_object('code', 'would_be_late'); end if;
  update lift_partners set status = 'cancelled', ended_at = now(), ended_by = case when mine then 'partner' else 'host' end,
    end_code = case when mine then 'cant_make_it' else 'removed' end,
    cancel_reason = case when mine and p_reason in ('sick', 'work', 'travel', 'injury', 'plans', 'other') then p_reason else null end,
    late_cancel = late
  where session_id = p_session and lifter_id = p_target;
  if s.visibility = 'private' and s.status = 'open'
     and not exists (select 1 from lift_partners where session_id = p_session and status = 'locked') then
    update lift_sessions set status = 'cancelled', cancelled_at = now(), cancel_code = 'empty', updated_at = now() where id = p_session;
    emptied := true;
  end if;
  return jsonb_build_object('code', 'ok', 'was', 'locked', 'now', 'cancelled', 'late', late, 'again', false, 'emptied', emptied,
    'private', s.visibility = 'private', 'host_id', s.host_id);
end $$;

-- The whole session ends: the host calls it off ('host'), their account is banned or deleted ('account'),
-- or a moderator takes it down ('removed'; the 3-report threshold only sets hidden_at and never calls this). After it has
-- started nobody's row is touched, and a host can't call off a session people were locked into (the review needs it).
-- updated_at moves, so the calendar feed's SEQUENCE goes up with the cancellation (scan #95).
-- { code: 'ok', again, late, told: [{ lifter_id, was_locked }] } or { code: 'gone' | 'not_host' | 'bad' | 'started' }
create or replace function lift_call_off(p_session uuid, p_actor uuid, p_code text, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; late boolean := false; told jsonb := '[]'::jsonb;
  grace interval := make_interval(mins => lift_rule(p_rules, 'grace', 5));
begin
  if p_code is null or p_code not in ('host', 'account', 'removed') then return jsonb_build_object('code', 'bad'); end if;
  select * into s from lift_sessions where id = p_session for update;
  if not found then return jsonb_build_object('code', 'gone'); end if;
  if p_code = 'host' and (s.host_id is null or s.host_id is distinct from p_actor) then return jsonb_build_object('code', 'not_host'); end if;
  -- a moderator's take-down hides a session at any time (S6b), one already over or called off too
  if p_code = 'removed' and s.status <> 'open' then
    update lift_sessions set hidden_at = coalesce(hidden_at, now()), updated_at = now() where id = p_session;
    return jsonb_build_object('code', 'ok', 'again', true, 'late', false, 'told', told);
  end if;
  if s.status <> 'open' then return jsonb_build_object('code', 'ok', 'again', true, 'late', false, 'told', told); end if;
  if s.starts_at <= now() then
    if p_code = 'host' and exists (select 1 from lift_partners where session_id = p_session and status = 'locked') then
      return jsonb_build_object('code', 'started');
    end if;
  else
    late := p_code = 'host' and now() > s.starts_at - make_interval(mins => lift_rule(p_rules, 'late_cancel', 120));
    with gone as (
      update lift_partners set
        status = case when status = 'requested' then 'expired' else 'cancelled' end,
        ended_at = now(),
        ended_by = case when status = 'locked' and p_code = 'host' then 'host' else 'system' end,
        end_code = 'session_off',
        late_cancel = (status = 'locked' and late and now() > locked_at + grace)
      where session_id = p_session and status in ('requested', 'locked')
      returning lifter_id, (locked_at is not null) as was_locked)
    select coalesce(jsonb_agg(jsonb_build_object('lifter_id', lifter_id, 'was_locked', was_locked) order by lifter_id), '[]'::jsonb) into told from gone;
  end if;
  if p_code = 'removed' then
    update lift_sessions set hidden_at = coalesce(hidden_at, now()), cancel_code = 'removed', updated_at = now() where id = p_session;
  else
    update lift_sessions set status = 'cancelled', cancelled_at = now(), cancel_code = p_code, updated_at = now() where id = p_session;
  end if;
  return jsonb_build_object('code', 'ok', 'again', false, 'late', late, 'told', told);
end $$;

-- Edit. Once anyone is locked in, the time and place are fixed. A move while people are only waiting closes
-- their requests ('moved'); lowering the spots to the number locked in closes them too ('filled'). Who it's for (open_to)
-- and Test Day are frozen once anyone has asked (scan #89, #126). The place is the gym key (GC Δ L1); an old row nobody
-- has keyed yet ('') compares its text, as before.
-- { code: 'ok', moved, why, closed: [lifter ids] }
-- or { code: 'not_host' | 'gone' | 'private' | 'started' | 'locked_in' | 'frozen' | 'below_locked' | 'busy' (with) }
create or replace function lift_edit(p_session uuid, p_host uuid, p_row jsonb, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; n int; q int; clash uuid; moved boolean; flip boolean; why text; closed jsonb := '[]'::jsonb;
  at timestamptz := (p_row->>'starts_at')::timestamptz;
  want int := (p_row->>'partners_wanted')::int;
  new_open text := coalesce(p_row->>'open_to', 'everyone');
  new_key text := coalesce(p_row->>'gym_key', '');
begin
  perform lift_guard(array[p_host]);
  select * into s from lift_sessions where id = p_session for update;
  if not found or s.host_id is null or s.host_id is distinct from p_host then return jsonb_build_object('code', 'not_host'); end if;
  if s.status <> 'open' or s.hidden_at is not null then return jsonb_build_object('code', 'gone'); end if;
  if s.visibility <> 'board' then return jsonb_build_object('code', 'private'); end if;
  if s.starts_at <= now() then return jsonb_build_object('code', 'started'); end if;
  select count(*) filter (where status = 'locked'), count(*) filter (where status = 'requested') into n, q
  from lift_partners where session_id = p_session;
  moved := at <> s.starts_at or case when s.gym_key = '' then lower(btrim(coalesce(p_row->>'gym', ''))) <> lower(btrim(s.gym)) else new_key <> s.gym_key end;
  flip := ((p_row->>'focus') = 'Test day') <> (s.focus = 'Test day');
  if moved and n > 0 then return jsonb_build_object('code', 'locked_in'); end if;
  if (new_open <> s.open_to or flip) and n + q > 0 then return jsonb_build_object('code', 'frozen'); end if;
  if want < n then return jsonb_build_object('code', 'below_locked'); end if;
  if moved then
    clash := lift_busy(p_host, at, p_session, lift_rule(p_rules, 'span', 90));
    if clash is not null then return jsonb_build_object('code', 'busy', 'with', clash); end if;
  end if;
  if q > 0 and (moved or want = n) then
    why := case when moved then 'moved' else 'filled' end;
    with gone as (
      update lift_partners set status = 'expired', ended_at = now(), ended_by = 'system', end_code = why
      where session_id = p_session and status = 'requested' returning lifter_id)
    select coalesce(jsonb_agg(lifter_id order by lifter_id), '[]'::jsonb) into closed from gone;
  end if;
  update lift_sessions set level = p_row->>'level', gym = p_row->>'gym', gym_id = nullif(p_row->>'gym_id', ''), gym_key = new_key, date = (p_row->>'date')::date,
    start_min = (p_row->>'start_min')::int, starts_at = at, focus = p_row->>'focus', partners_wanted = want,
    note = coalesce(p_row->>'note', ''), open_to = new_open,
    lat = (p_row->>'lat')::double precision, lng = (p_row->>'lng')::double precision,
    instant = case when moved or flip
                   then (p_row->>'focus') = 'Test day' or at - now() < make_interval(mins => lift_rule(p_rules, 'instant', 120))
                   else s.instant end,
    updated_at = now()
  where id = p_session;
  return jsonb_build_object('code', 'ok', 'moved', moved, 'why', why, 'closed', closed);
end $$;

-- "I'm here". Open from 30 minutes before the start to 30 minutes after, both ends included. Saying it twice is fine.
-- { code: 'ok', again, here, need, everyone } or { code: 'gone' | 'not_in' | 'early' (opens_at) | 'closed' }
create or replace function lift_checkin(p_session uuid, p_lifter uuid, p_near boolean, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; ins int; need int; here int;
begin
  select * into s from lift_sessions where id = p_session for share;
  if not found or s.status <> 'open' or s.cancel_code = 'removed' then return jsonb_build_object('code', 'gone'); end if;   -- report-hidden still works
  if not exists (select 1 from lift_partners where session_id = p_session and status = 'locked'
                 and (lifter_id = p_lifter or s.host_id = p_lifter)) then
    return jsonb_build_object('code', 'not_in');
  end if;
  if now() < s.starts_at - make_interval(mins => lift_rule(p_rules, 'checkin_before', 30)) then
    return jsonb_build_object('code', 'early', 'opens_at', s.starts_at - make_interval(mins => lift_rule(p_rules, 'checkin_before', 30)));
  end if;
  if now() > s.starts_at + make_interval(mins => lift_rule(p_rules, 'checkin_after', 30)) then return jsonb_build_object('code', 'closed'); end if;
  insert into session_checkins (session_id, lifter_id, near) values (p_session, p_lifter, p_near) on conflict do nothing;
  get diagnostics ins = row_count;
  select count(*) + 1 into need from lift_partners where session_id = p_session and status = 'locked';
  select count(*) into here from session_checkins c
  where c.session_id = p_session and (c.lifter_id = s.host_id or exists (
    select 1 from lift_partners p where p.session_id = p_session and p.lifter_id = c.lifter_id and p.status = 'locked'));
  return jsonb_build_object('code', 'ok', 'again', ins = 0, 'here', here, 'need', need, 'everyone', here >= need);
end $$;

-- "Running late": 5, 10 or 15 minutes, from 2 hours before the start until check-in closes, three times at most.
-- { code: 'ok', minutes, sent } or { code: 'bad' | 'gone' | 'not_in' | 'early' | 'closed' | 'here' | 'enough' }
create or replace function lift_late(p_session uuid, p_lifter uuid, p_minutes int, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; n int;
begin
  if p_minutes is null or p_minutes not in (5, 10, 15) then return jsonb_build_object('code', 'bad'); end if;
  select * into s from lift_sessions where id = p_session for share;
  if not found or s.status <> 'open' or s.cancel_code = 'removed' then return jsonb_build_object('code', 'gone'); end if;   -- report-hidden still works
  if not exists (select 1 from lift_partners where session_id = p_session and status = 'locked'
                 and (lifter_id = p_lifter or s.host_id = p_lifter)) then
    return jsonb_build_object('code', 'not_in');
  end if;
  if now() < s.starts_at - make_interval(mins => lift_rule(p_rules, 'late_from', 120)) then return jsonb_build_object('code', 'early'); end if;
  if now() > s.starts_at + make_interval(mins => lift_rule(p_rules, 'checkin_after', 30)) then return jsonb_build_object('code', 'closed'); end if;
  if exists (select 1 from session_checkins where session_id = p_session and lifter_id = p_lifter) then return jsonb_build_object('code', 'here'); end if;
  insert into session_late (session_id, lifter_id, minutes) values (p_session, p_lifter, p_minutes)
  on conflict (session_id, lifter_id) do update set minutes = excluded.minutes, sent = session_late.sent + 1, at = now()
    where session_late.sent < lift_rule(p_rules, 'late_max', 3)
  returning sent into n;
  if n is null then return jsonb_build_object('code', 'enough'); end if;
  return jsonb_build_object('code', 'ok', 'minutes', p_minutes, 'sent', n);
end $$;

-- Ask to train. gym, gym_id, gym_key as for a post (GC Δ L2). { code: 'ok', id, expires_at }
-- or { code: 'self' | 'closed' | 'too_new' | 'too_soon' | 'too_far' | 'pending' (id, theirs) | 'cooling' | 'too_many' | 'busy' (with) }
-- 'closed' also covers a blocked pair (GC Δ L4) and a person who already has 2 asks waiting from members who aren't her
-- partners (GC Δ L22); 'too_new': the asker's account is under a day old or hasn't finished or skipped setup.
create or replace function lift_ask(p_from uuid, p_to uuid, p_row jsonb, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t lifters; me lifters; a lift_asks; new_id uuid; clash uuid; ends timestamptz;
  at timestamptz := (p_row->>'starts_at')::timestamptz;
  partners boolean;
begin
  if p_from = p_to then return jsonb_build_object('code', 'self'); end if;
  perform lift_guard(array[p_from]);
  if lift_blocked(p_from, p_to) then return jsonb_build_object('code', 'closed'); end if;
  select * into t from lifters where id = p_to;
  if not found or t.banned_at is not null or t.asks_from = 'nobody' then return jsonb_build_object('code', 'closed'); end if;
  partners := exists (select 1 from lift_connections c where c.status = 'accepted'
         and least(c.requester_id, c.addressee_id) = least(p_from, p_to) and greatest(c.requester_id, c.addressee_id) = greatest(p_from, p_to));
  if t.asks_from = 'connections' and not partners then return jsonb_build_object('code', 'closed'); end if;
  select * into me from lifters where id = p_from;
  if not found or me.onboarded_at is null or me.created_at > now() - make_interval(hours => lift_rule(p_rules, 'new_h', 24)) then
    return jsonb_build_object('code', 'too_new');
  end if;
  if at < now() + make_interval(mins => lift_rule(p_rules, 'ask_lead', 120)) then return jsonb_build_object('code', 'too_soon'); end if;
  if at > now() + make_interval(days => lift_rule(p_rules, 'ask_days', 14)) then return jsonb_build_object('code', 'too_far'); end if;
  update lift_asks set status = 'expired', responded_at = now()          -- one that ran out and wasn't swept yet
  where status = 'pending' and now() >= expires_at
    and least(from_id, to_id) = least(p_from, p_to) and greatest(from_id, to_id) = greatest(p_from, p_to);
  select * into a from lift_asks where status = 'pending'
    and least(from_id, to_id) = least(p_from, p_to) and greatest(from_id, to_id) = greatest(p_from, p_to);
  if found then return jsonb_build_object('code', 'pending', 'id', a.id, 'theirs', a.from_id = p_to); end if;
  if exists (select 1 from lift_asks where from_id = p_from and to_id = p_to and status = 'declined'
             and decline_code is distinct from 'another_time'
             and responded_at > now() - make_interval(days => lift_rule(p_rules, 'ask_cool_d', 7))) then
    return jsonb_build_object('code', 'cooling');
  end if;
  if not partners and (select count(*) from lift_asks x where x.to_id = p_to and x.status = 'pending' and now() < x.expires_at
       and not exists (select 1 from lift_connections c where c.status = 'accepted'
             and least(c.requester_id, c.addressee_id) = least(x.from_id, p_to) and greatest(c.requester_id, c.addressee_id) = greatest(x.from_id, p_to)))
     >= lift_rule(p_rules, 'ask_strangers', 2) then return jsonb_build_object('code', 'closed'); end if;
  if (select count(*) from lift_asks where from_id = p_from and status = 'pending' and now() < expires_at)
     >= lift_rule(p_rules, 'ask_max', 5) then return jsonb_build_object('code', 'too_many'); end if;
  clash := lift_busy(p_from, at, null, lift_rule(p_rules, 'span', 90));
  if clash is not null then return jsonb_build_object('code', 'busy', 'with', clash); end if;
  ends := least(at - make_interval(mins => lift_rule(p_rules, 'ask_close', 60)), now() + make_interval(hours => lift_rule(p_rules, 'ask_ttl_h', 48)));
  begin
    insert into lift_asks (from_id, to_id, gym, gym_id, gym_key, date, start_min, tz, starts_at, focus, expires_at)
    values (p_from, p_to, p_row->>'gym', nullif(p_row->>'gym_id', ''), coalesce(p_row->>'gym_key', ''), (p_row->>'date')::date, (p_row->>'start_min')::int,
            coalesce(p_row->>'tz', 'UTC'), at, p_row->>'focus', ends)
    returning id into new_id;
  exception when unique_violation then                                   -- they asked each other in the same second
    return jsonb_build_object('code', 'pending', 'theirs', true);
  end;
  return jsonb_build_object('code', 'ok', 'id', new_id, 'expires_at', ends);
end $$;

-- Answer or withdraw an ask. Saying yes creates the private session (with the ask's gym id and key) and the locked row in
-- the same transaction. p_do: 'accept' | 'decline' (the person asked) | 'withdraw' (the person who asked).
-- p_code: 'another_time' with a decline ("Another time": neither side cools off, GC Δ L21); anything else is ignored.
-- { code: 'ok', status, again, session_id, cleared } or { code: 'gone' (status) | 'not_yours' | 'bad' | 'expired' | 'they_busy' | 'busy' (with) }
create or replace function lift_ask_answer(p_ask uuid, p_actor uuid, p_do text, p_rules jsonb default '{}'::jsonb, p_code text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a lift_asks; f lifters; sid uuid; clash uuid; cleared jsonb := '[]'::jsonb;
  span int := lift_rule(p_rules, 'span', 90);
begin
  if p_do is null or p_do not in ('accept', 'decline', 'withdraw') then return jsonb_build_object('code', 'bad'); end if;
  select * into a from lift_asks where id = p_ask;
  if not found then return jsonb_build_object('code', 'gone'); end if;
  perform lift_guard(array[a.from_id, a.to_id]);
  select * into a from lift_asks where id = p_ask for update;
  if not found then return jsonb_build_object('code', 'gone'); end if;
  if p_actor is null or (p_do = 'withdraw' and a.from_id <> p_actor) or (p_do <> 'withdraw' and a.to_id <> p_actor) then
    return jsonb_build_object('code', 'not_yours');
  end if;
  if (p_do = 'withdraw' and a.status = 'withdrawn') or (p_do = 'decline' and a.status = 'declined') or (p_do = 'accept' and a.status = 'accepted') then
    return jsonb_build_object('code', 'ok', 'status', a.status, 'again', true, 'session_id', a.session_id, 'cleared', cleared);
  end if;
  if a.status <> 'pending' then return jsonb_build_object('code', 'gone', 'status', a.status, 'session_id', a.session_id); end if;
  if p_do = 'withdraw' or p_do = 'decline' then
    update lift_asks set status = case when p_do = 'withdraw' then 'withdrawn' else 'declined' end, responded_at = now(),
      decline_code = case when p_do = 'decline' and p_code = 'another_time' then 'another_time' else null end
    where id = p_ask;
    return jsonb_build_object('code', 'ok', 'status', case when p_do = 'withdraw' then 'withdrawn' else 'declined' end, 'again', false, 'session_id', null, 'cleared', cleared);
  end if;
  if now() >= a.expires_at then
    update lift_asks set status = 'expired', responded_at = now() where id = p_ask;
    return jsonb_build_object('code', 'expired');
  end if;
  select * into f from lifters where id = a.from_id;
  if f.banned_at is not null or lift_busy(a.from_id, a.starts_at, null, span) is not null then
    update lift_asks set status = 'expired', responded_at = now() where id = p_ask;
    return jsonb_build_object('code', 'they_busy');
  end if;
  clash := lift_busy(a.to_id, a.starts_at, null, span);
  if clash is not null then return jsonb_build_object('code', 'busy', 'with', clash); end if;
  insert into lift_sessions (host_id, level, gym, gym_id, gym_key, date, start_min, tz, starts_at, focus, partners_wanted, note, open_to, visibility, instant, origin, origin_id)
  values (a.from_id, coalesce(f.level, (select level from lifters where id = a.to_id), 'beginner'), a.gym, a.gym_id, a.gym_key, a.date, a.start_min, a.tz, a.starts_at,
          a.focus, 1, '', 'everyone', 'private', false, 'ask', a.id)
  returning id into sid;
  insert into lift_partners (session_id, lifter_id, status, requested_at, locked_at) values (sid, a.to_id, 'locked', a.created_at, now());
  update lift_asks set status = 'accepted', responded_at = now(), session_id = sid where id = p_ask;
  cleared := lift_clear_offers(a.from_id, a.starts_at, sid, span) || lift_clear_offers(a.to_id, a.starts_at, sid, span);
  return jsonb_build_object('code', 'ok', 'status', 'accepted', 'again', false, 'session_id', sid, 'cleared', cleared);
end $$;

-- The sweeper: requests whose hour has come and asks that ran out. Called by the cron for everyone
-- (p_lifter null) and by a member's own heartbeat for their rows, so it works even when the cron doesn't.
-- { requests: [{ session_id, lifter_id, host_id }], asks: [{ id, from_id, to_id }] }
create or replace function lift_sweep(p_lifter uuid, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare reqs jsonb; asks jsonb;
begin
  with gone as (
    update lift_partners p set status = 'expired', ended_at = now(), ended_by = 'system', end_code = 'timeout'
    from lift_sessions s
    where p.session_id = s.id and p.status = 'requested' and not s.instant
      and now() >= s.starts_at - make_interval(mins => lift_rule(p_rules, 'close', 60))
      and (p_lifter is null or p.lifter_id = p_lifter or s.host_id = p_lifter)
    returning p.session_id, p.lifter_id, s.host_id)
  select coalesce(jsonb_agg(jsonb_build_object('session_id', session_id, 'lifter_id', lifter_id, 'host_id', host_id) order by session_id, lifter_id), '[]'::jsonb) into reqs from gone;
  with gone as (
    update lift_asks set status = 'expired', responded_at = now()
    where status = 'pending' and now() >= expires_at and (p_lifter is null or from_id = p_lifter or to_id = p_lifter)
    returning id, from_id, to_id)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'from_id', from_id, 'to_id', to_id) order by id), '[]'::jsonb) into asks from gone;
  return jsonb_build_object('requests', reqs, 'asks', asks);
end $$;

-- The cron's purge of the function-owned tables (LK8, SPEC 3.6 step 6): running-late notes 30 days after they were sent, and
-- presence rows not seen for 30 days (a member who comes back starts hidden again, as on day one). { late, presence }
create or replace function lift_purge(p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a int; b int;
begin
  delete from session_late where at < now() - interval '30 days';
  get diagnostics a = row_count;
  delete from lifter_presence where seen_at < now() - interval '30 days';
  get diagnostics b = row_count;
  return jsonb_build_object('late', a, 'presence', b);
end $$;

-- One member blocks another (GC part D, slice G6). Silent: their connection ends (accepted → ended, pending → withdrawn),
-- pending asks between them are withdrawn, every request or lock between them in a session not yet started ends with
-- end_code 'blocked' and never late, and a private session left with nobody locked in is off.
-- { code: 'ok', again, released: [{ session_id, host_id, lifter_id, was_locked }], asks: [ids] } or { code: 'self' }
create or replace function lift_block(p_blocker uuid, p_blocked uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int; released jsonb; asks jsonb;
begin
  if p_blocker = p_blocked then return jsonb_build_object('code', 'self'); end if;
  perform lift_guard(array[p_blocker, p_blocked]);
  insert into lift_blocks (blocker_id, blocked_id) values (p_blocker, p_blocked) on conflict do nothing;
  get diagnostics n = row_count;
  update lift_connections set status = case when status = 'accepted' then 'ended' else 'withdrawn' end, ended_at = now()
  where status in ('pending', 'accepted')
    and least(requester_id, addressee_id) = least(p_blocker, p_blocked) and greatest(requester_id, addressee_id) = greatest(p_blocker, p_blocked);
  with gone as (
    update lift_asks set status = 'withdrawn', responded_at = now()
    where status = 'pending' and ((from_id = p_blocker and to_id = p_blocked) or (from_id = p_blocked and to_id = p_blocker))
    returning id)
  select coalesce(jsonb_agg(id order by id), '[]'::jsonb) into asks from gone;
  with gone as (
    update lift_partners p set status = case when p.status = 'requested' then 'expired' else 'cancelled' end,
      ended_at = now(), ended_by = 'system', end_code = 'blocked', late_cancel = false
    from lift_sessions s
    where s.id = p.session_id and p.status in ('requested', 'locked') and s.starts_at > now()
      and ((s.host_id = p_blocker and p.lifter_id = p_blocked) or (s.host_id = p_blocked and p.lifter_id = p_blocker))
    returning p.session_id, s.host_id, p.lifter_id, (p.locked_at is not null) as was_locked)
  select coalesce(jsonb_agg(jsonb_build_object('session_id', session_id, 'host_id', host_id, 'lifter_id', lifter_id, 'was_locked', was_locked)
    order by session_id, lifter_id), '[]'::jsonb)
  into released from gone;
  update lift_sessions s set status = 'cancelled', cancelled_at = now(), cancel_code = 'empty', updated_at = now()
  where s.visibility = 'private' and s.status = 'open' and s.starts_at > now() and s.host_id in (p_blocker, p_blocked)
    and not exists (select 1 from lift_partners p where p.session_id = s.id and p.status = 'locked')
    and exists (select 1 from lift_partners p where p.session_id = s.id and p.end_code = 'blocked');
  return jsonb_build_object('code', 'ok', 'again', n = 0, 'released', released, 'asks', asks);
end $$;

-- A member is banned, or is about to delete their account: everything they still had ahead of them is released.
-- [{ kind: 'session', session_id, told } | { kind: 'partner', session_id, host_id, was_locked } | { kind: 'ask', ask_id, other_id, other_asked }]
-- (other_asked: the other member sent the ask; only an asker is told it closed)
create or replace function lift_release(p_lifter uuid, p_rules jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare changed jsonb := '[]'::jsonb; r record; res jsonb;
begin
  perform lift_guard(array[p_lifter]);
  for r in select id from lift_sessions where host_id = p_lifter and status = 'open' and starts_at > now() order by starts_at, id loop
    res := lift_call_off(r.id, null, 'account', p_rules);
    changed := changed || jsonb_build_object('kind', 'session', 'session_id', r.id, 'told', res->'told');
  end loop;
  for r in
    update lift_partners p set status = case when p.status = 'requested' then 'expired' else 'cancelled' end,
      ended_at = now(), ended_by = 'system', end_code = 'account'
    from lift_sessions s
    where p.session_id = s.id and p.lifter_id = p_lifter and p.status in ('requested', 'locked') and s.starts_at > now()
    returning p.session_id, s.host_id, s.visibility, (p.locked_at is not null) as was_locked
  loop
    if r.visibility = 'private' then
      update lift_sessions set status = 'cancelled', cancelled_at = now(), cancel_code = 'empty', updated_at = now()
      where id = r.session_id and status = 'open';
    end if;
    changed := changed || jsonb_build_object('kind', 'partner', 'session_id', r.session_id, 'host_id', r.host_id, 'was_locked', r.was_locked);
  end loop;
  for r in
    update lift_asks set status = 'expired', responded_at = now()
    where status = 'pending' and (from_id = p_lifter or to_id = p_lifter)
    returning id, from_id, to_id
  loop
    changed := changed || jsonb_build_object('kind', 'ask', 'ask_id', r.id, 'other_id', case when r.from_id = p_lifter then r.to_id else r.from_id end,
      'other_asked', r.from_id <> p_lifter);
  end loop;
  delete from lifter_presence where lifter_id = p_lifter;
  return changed;
end $$;

-- Whatever deletes a lifters row (delete_account's deleteUser cascading from auth.users, an admin in the dashboard), what
-- they had ahead of them is released first: their upcoming sessions are called off (cancel_code 'account', off the board),
-- their requests and locks end, so nobody stays double-booked with a session whose host is gone (scan #8, C27).
create or replace function lifters_release_on_delete() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform lift_release(old.id, '{}'::jsonb);
  return old;
end $$;
drop trigger if exists lifters_release on lifters;
create trigger lifters_release before delete on lifters for each row execute function lifters_release_on_delete();
revoke all on function lifters_release_on_delete() from public, anon, authenticated;

revoke all on function lift_blocked(uuid, uuid), lift_guard(uuid[]), lift_busy(uuid, timestamptz, uuid, int),
  lift_clear_offers(uuid, timestamptz, uuid, int), lift_post(uuid, jsonb, jsonb), lift_join(uuid, uuid, jsonb, timestamptz),
  lift_lock(uuid, uuid, uuid, jsonb), lift_drop(uuid, uuid, uuid, text, text, jsonb, boolean), lift_call_off(uuid, uuid, text, jsonb),
  lift_edit(uuid, uuid, jsonb, jsonb), lift_checkin(uuid, uuid, boolean, jsonb), lift_late(uuid, uuid, int, jsonb),
  lift_ask(uuid, uuid, jsonb, jsonb), lift_ask_answer(uuid, uuid, text, jsonb, text), lift_sweep(uuid, jsonb), lift_release(uuid, jsonb),
  lift_block(uuid, uuid), lift_purge(jsonb)
  from public, anon, authenticated;
grant execute on function lift_blocked(uuid, uuid), lift_guard(uuid[]), lift_busy(uuid, timestamptz, uuid, int),
  lift_clear_offers(uuid, timestamptz, uuid, int), lift_post(uuid, jsonb, jsonb), lift_join(uuid, uuid, jsonb, timestamptz),
  lift_lock(uuid, uuid, uuid, jsonb), lift_drop(uuid, uuid, uuid, text, text, jsonb, boolean), lift_call_off(uuid, uuid, text, jsonb),
  lift_edit(uuid, uuid, jsonb, jsonb), lift_checkin(uuid, uuid, boolean, jsonb), lift_late(uuid, uuid, int, jsonb),
  lift_ask(uuid, uuid, jsonb, jsonb), lift_ask_answer(uuid, uuid, text, jsonb, text), lift_sweep(uuid, jsonb), lift_release(uuid, jsonb),
  lift_block(uuid, uuid), lift_purge(jsonb)
  to service_role;

-- ── the cron, every 10 minutes (pg_cron + pg_net, as in Lumevina; C16: requests close on the hour a member chose, held
-- emails don't wait an hour, alerts go out 10 to 70 minutes after a post). scripts/setup-supabase.mjs schedules the block
-- below as written. spotme-reminders runs its steps in order: sweep, gym alerts, reminders, reconcile, deliver held email,
-- Shows up, key old typed gyms, late exits by Block, purge.
-- Fill in the project ref and store CRON_KEY in Vault first:
--   select vault.create_secret('<the same value as the CRON_KEY function secret>', 'spotme_cron_key');
-- select cron.schedule('spotme-reminders', '*/10 * * * *', $$
--   select net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/spotme-reminders',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'spotme_cron_key')),
--     body := '{}'::jsonb);
-- $$);
