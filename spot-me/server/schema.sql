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
  host_id          uuid not null references lifters (id) on delete cascade,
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
  updated_at       timestamptz not null default now()
);
create index if not exists lift_sessions_board on lift_sessions (starts_at) where status = 'open' and hidden_at is null;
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
create index if not exists lifters_home_gym on lifters (home_gym_key);   -- plain for now; the alerts slice narrows it

-- ── who joined (the "booking") ──
create table if not exists lift_partners (
  session_id  uuid not null references lift_sessions (id) on delete cascade,
  lifter_id   uuid not null references lifters (id) on delete cascade,
  joined_at   timestamptz not null default now(),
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

-- ── messages between accepted connections ──
create table if not exists lift_messages (
  id            uuid primary key default gen_random_uuid(),
  sender_id     uuid not null references lifters (id) on delete cascade,
  recipient_id  uuid not null references lifters (id) on delete cascade,
  body          text not null check (length(body) between 1 and 500),
  read_at       timestamptz,
  created_at    timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index if not exists lift_messages_pair on lift_messages (least(sender_id, recipient_id), greatest(sender_id, recipient_id), created_at desc);
create index if not exists lift_messages_unread on lift_messages (recipient_id) where read_at is null;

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

-- ── row level security: on everywhere; members read only their own profile row ──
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
drop policy if exists "own profile" on lifters;
create policy "own profile" on lifters for select using (auth.uid() = id);

-- ── upgrading a database made from an earlier version of this file ──
-- ("create table if not exists" leaves old tables alone, so new columns and wider checks are added here)
alter table lifters       add column if not exists role text not null default 'member';
alter table lifters drop constraint if exists lifters_role_check;   -- the column added above came without its check (scan #129)
alter table lifters add constraint lifters_role_check check (role in ('member', 'moderator'));
alter table lifters       add column if not exists show_on_sex_boards boolean not null default false;
alter table lift_connections add column if not exists session_id uuid references lift_sessions (id) on delete set null;
alter table lift_connections add column if not exists ended_at timestamptz;
alter table lift_connections drop constraint if exists lift_connections_status_check;
alter table lift_connections add constraint lift_connections_status_check check (status in ('pending', 'accepted', 'declined', 'withdrawn', 'ended'));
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
alter table lift_reports add constraint lift_reports_subject_type_check check (subject_type in ('session', 'lifter', 'workout', 'comment', 'message'));
-- names made from an email before the fix (scan #0): the old fallback was the address's local part, cut to 40 characters.
-- Those members become "Member" and are asked for a name before they join, connect or message. Runs once in effect:
-- after it, no name equals its email's local part unless a member typed it in themselves since (then it asks again).
update lifters set display_name = 'Member'
  where display_name <> 'Member' and lower(display_name) = lower(left(split_part(email, '@', 1), 40));

-- ── the three writes that must not race ──

-- Post: one upcoming open session per host. The advisory lock makes two quick taps (or two tabs) post once.
create or replace function lift_post(p_host uuid, p_row jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_host::text, 0));
  if exists (select 1 from lift_sessions where host_id = p_host and status = 'open' and hidden_at is null and starts_at > now()) then
    return jsonb_build_object('reason', 'open_exists');
  end if;
  insert into lift_sessions (host_id, level, gym, gym_id, gym_key, date, start_min, tz, starts_at, focus, partners_wanted, note, open_to, lat, lng)
  values (p_host, p_row->>'level', p_row->>'gym', p_row->>'gym_id', coalesce(p_row->>'gym_key', ''), (p_row->>'date')::date, (p_row->>'start_min')::int, p_row->>'tz',
          (p_row->>'starts_at')::timestamptz, p_row->>'focus', (p_row->>'partners_wanted')::int, coalesce(p_row->>'note', ''),
          coalesce(p_row->>'open_to', 'everyone'), (p_row->>'lat')::double precision, (p_row->>'lng')::double precision)
  returning id into new_id;
  return jsonb_build_object('id', new_id);
end $$;

-- Join: locks the session row, so the last open spot goes to exactly one person.
create or replace function lift_join(p_session uuid, p_lifter uuid) returns text
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; n int; who text;
begin
  select * into s from lift_sessions where id = p_session for update;
  if not found or s.status <> 'open' or s.hidden_at is not null then return 'gone'; end if;
  if exists (select 1 from lifters where id = s.host_id and banned_at is not null) then return 'gone'; end if;   -- a banned host's session is off the board
  if s.starts_at <= now() then return 'started'; end if;
  if s.host_id = p_lifter then return 'host'; end if;
  if s.open_to <> 'everyone' then
    select sex into who from lifters where id = p_lifter;
    if who is null or (s.open_to = 'women' and who <> 'female') or (s.open_to = 'men' and who <> 'male') then return 'open_to'; end if;
  end if;
  if exists (select 1 from lift_partners where session_id = p_session and lifter_id = p_lifter) then return 'already'; end if;
  select count(*) into n from lift_partners where session_id = p_session;
  if n >= s.partners_wanted then return 'full'; end if;
  insert into lift_partners (session_id, lifter_id) values (p_session, p_lifter);
  return 'ok';
end $$;

-- Edit: same row lock, so partners_wanted can't drop below the people who already joined.
create or replace function lift_edit(p_session uuid, p_host uuid, p_row jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare s lift_sessions; n int;
begin
  select * into s from lift_sessions where id = p_session for update;
  if not found or s.host_id <> p_host then return 'not_host'; end if;
  if s.status <> 'open' or s.hidden_at is not null then return 'gone'; end if;
  if s.starts_at <= now() then return 'started'; end if;
  select count(*) into n from lift_partners where session_id = p_session;
  if (p_row->>'partners_wanted')::int < n then return 'below_joined'; end if;
  update lift_sessions set level = p_row->>'level', gym = p_row->>'gym', gym_id = p_row->>'gym_id', gym_key = coalesce(p_row->>'gym_key', ''), date = (p_row->>'date')::date,
    start_min = (p_row->>'start_min')::int, starts_at = (p_row->>'starts_at')::timestamptz, focus = p_row->>'focus',
    partners_wanted = (p_row->>'partners_wanted')::int, note = coalesce(p_row->>'note', ''),
    open_to = coalesce(p_row->>'open_to', 'everyone'), lat = (p_row->>'lat')::double precision, lng = (p_row->>'lng')::double precision, updated_at = now()
  where id = p_session;
  return 'ok';
end $$;

revoke all on function lift_post(uuid, jsonb), lift_join(uuid, uuid), lift_edit(uuid, uuid, jsonb) from public, anon, authenticated;
grant execute on function lift_post(uuid, jsonb), lift_join(uuid, uuid), lift_edit(uuid, uuid, jsonb) to service_role;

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

-- ── hourly reminders (pg_cron + pg_net, as in Lumevina). Fill in the project ref and store CRON_KEY in Vault first:
--   select vault.create_secret('<the same value as the CRON_KEY function secret>', 'spotme_cron_key');
-- select cron.schedule('spotme-reminders', '7 * * * *', $$
--   select net.http_post(
--     url := 'https://<project-ref>.supabase.co/functions/v1/spotme-reminders',
--     headers := jsonb_build_object('Content-Type', 'application/json',
--       'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'spotme_cron_key')),
--     body := '{}'::jsonb);
-- $$);
