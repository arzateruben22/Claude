-- BASALT — Supabase schema.
-- Paste into Supabase → SQL Editor → Run, once, on a new project.
-- Then run the one line at the bottom (barber email), and put the project URL
-- and anon key into CONFIG in js/store.js.
--
-- Security model
--   • Anyone (anon) can read: prices, hours, chair rules, live reviews, photos.
--   • Anyone can call the booking functions below. They never return other
--     people's names or numbers; they check every rule on the server.
--   • Only the barber (a signed-in user whose email is in public.barbers)
--     can read or change bookings, clients, waitlist, time off and settings.

create extension if not exists btree_gist;

-- ── Tables ─────────────────────────────────────────────────────────────────

create table if not exists public.barbers (
  email text primary key check (email = lower(email))
);

create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  tz            text not null default 'America/Los_Angeles',
  deposit       int  not null default 10  check (deposit >= 0),
  cancel_hours  int  not null default 24  check (cancel_hours >= 0),
  reward_every  int  not null default 8   check (reward_every >= 2),
  rebook_weeks  int  not null default 3   check (rebook_weeks >= 1),
  buffer_mins   int  not null default 5   check (buffer_mins between 0 and 60),
  step_mins     int  not null default 15  check (step_mins in (5, 10, 15, 20, 30, 60)),
  lead_mins     int  not null default 120 check (lead_mins >= 0),
  days_out      int  not null default 21  check (days_out between 1 and 90)
);

create table if not exists public.services (
  id     text primary key check (id ~ '^[a-z0-9_-]{1,40}$'),
  cat    text not null check (cat in ('cut', 'beard', 'extra', 'house')),
  name   text not null check (length(name) between 1 and 60),
  price  int  not null check (price >= 0),
  mins   int  not null check (mins between 5 and 480),
  descr  text not null default '' check (length(descr) <= 240),
  sort   int  not null default 0,
  active boolean not null default true
);
-- Add-ons: which services each one goes with. Empty = every service.
alter table public.services add column if not exists fits text[] not null default '{}';
-- A short label on the menu ("Most booked"). Optional.
alter table public.services add column if not exists tag text not null default '' check (length(tag) <= 24);
-- A service with its own window (Early Bird: Saturdays 6-8 AM, before the doors open).
-- only_dow empty = any open day. win_open/win_close null = regular hours.
alter table public.services add column if not exists only_dow int[] not null default '{}';
alter table public.services add column if not exists win_open int check (win_open between 0 and 1440);
alter table public.services add column if not exists win_close int check (win_close between 0 and 1440);
alter table public.services drop constraint if exists services_cat_check;
alter table public.services add constraint services_cat_check check (cat in ('cut', 'quick', 'unit', 'beard', 'extra', 'house'));

-- 0 = Sunday. Null open/close = closed that day.
create table if not exists public.hours (
  dow       int primary key check (dow between 0 and 6),
  open_min  int check (open_min between 0 and 1440),
  close_min int check (close_min between 0 and 1440),
  check ((open_min is null and close_min is null) or (open_min < close_min))
);

create table if not exists public.blocks (
  id        uuid primary key default gen_random_uuid(),
  day       date not null,
  start_min int check (start_min between 0 and 1440),
  end_min   int check (end_min between 0 and 1440),
  note      text not null default '' check (length(note) <= 120),
  check ((start_min is null and end_min is null) or (start_min < end_min))
);

create table if not exists public.bookings (
  id          uuid primary key default gen_random_uuid(),
  code        text not null check (code ~ '^[A-Z2-9]{5}$'),
  service_id  text not null references public.services(id),
  addons      text[] not null default '{}',
  day         date not null,
  start_min   int  not null check (start_min between 0 and 1439),
  mins        int  not null check (mins between 5 and 600),
  total       int  not null check (total >= 0),
  name        text not null check (length(name) between 2 and 80),
  phone       text not null check (phone ~ '^[0-9]{10}$'),
  email       text not null default '' check (length(email) <= 120),
  notes       text not null default '' check (length(notes) <= 500),
  first_visit boolean not null default false,
  status      text not null default 'booked' check (status in ('booked', 'done', 'noshow', 'cancelled')),
  moved_to    uuid,
  created_at  timestamptz not null default now(),
  -- Last line of defence against double-booking, whatever the app does.
  constraint bookings_no_overlap exclude using gist (
    day with =, int4range(start_min, start_min + mins) with &&
  ) where (status = 'booked')
);
create unique index if not exists bookings_code_live on public.bookings (code) where status = 'booked';
create index if not exists bookings_phone on public.bookings (phone);
create index if not exists bookings_day on public.bookings (day);

create table if not exists public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  day        date not null,
  name       text not null check (length(name) between 2 and 80),
  phone      text not null check (phone ~ '^[0-9]{10}$'),
  created_at timestamptz not null default now(),
  unique (day, phone)
);

create table if not exists public.reviews (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid unique references public.bookings(id) on delete set null,
  name       text not null check (length(name) between 1 and 40),
  stars      int  not null check (stars between 1 and 5),
  service    text not null default '',
  body       text not null check (length(body) between 8 and 240),
  day        date not null default current_date,
  status     text not null default 'pending' check (status in ('pending', 'live', 'hidden'))
);

create table if not exists public.client_notes (
  phone text primary key check (phone ~ '^[0-9]{10}$'),
  note  text not null default '' check (length(note) <= 1000)
);

-- Portfolio photos, resized in the browser to ~900px JPEG before upload.
create table if not exists public.photos (
  id         uuid primary key default gen_random_uuid(),
  style      text not null default 'fade' check (style in ('fade', 'taper', 'crop', 'beard')),
  caption    text not null default '' check (length(caption) <= 80),
  data       text not null check (data like 'data:image/jpeg;base64,%' and length(data) < 600000),
  created_at timestamptz not null default now()
);

-- ── Who is the barber ──────────────────────────────────────────────────────

create or replace function public.is_barber() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.barbers
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ── Row-level security ─────────────────────────────────────────────────────

alter table public.barbers      enable row level security;
alter table public.settings     enable row level security;
alter table public.services     enable row level security;
alter table public.hours        enable row level security;
alter table public.blocks       enable row level security;
alter table public.bookings     enable row level security;
alter table public.waitlist     enable row level security;
alter table public.reviews      enable row level security;
alter table public.client_notes enable row level security;
alter table public.photos       enable row level security;

-- Public reads
drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings for select using (true);
drop policy if exists "read services" on public.services;
create policy "read services" on public.services for select using (true);
drop policy if exists "read hours" on public.hours;
create policy "read hours" on public.hours for select using (true);
drop policy if exists "read photos" on public.photos;
create policy "read photos" on public.photos for select using (true);
drop policy if exists "read live reviews" on public.reviews;
create policy "read live reviews" on public.reviews for select using (status = 'live' or public.is_barber());

-- Barber: full control
do $$
declare t text;
begin
  foreach t in array array['settings','services','hours','blocks','bookings','waitlist','reviews','client_notes','photos'] loop
    execute format('drop policy if exists "barber all" on public.%I', t);
    execute format('create policy "barber all" on public.%I for all using (public.is_barber()) with check (public.is_barber())', t);
  end loop;
end $$;
drop policy if exists "barber reads barbers" on public.barbers;
create policy "barber reads barbers" on public.barbers for select using (public.is_barber());

-- ── Helpers ────────────────────────────────────────────────────────────────

-- Shop-local "today" and minutes since midnight.
create or replace function public._now() returns table (today date, now_min int)
language sql stable security definer set search_path = public as $$
  select (now() at time zone s.tz)::date,
         (extract(hour from now() at time zone s.tz) * 60 + extract(minute from now() at time zone s.tz))::int
  from public.settings s where s.id = 1;
$$;

create or replace function public._code() returns text
language plpgsql volatile security definer set search_path = public as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; c text; i int;
begin
  loop
    c := '';
    for i in 1..5 loop c := c || substr(a, 1 + floor(random() * length(a))::int, 1); end loop;
    exit when not exists (select 1 from public.bookings where code = c and status = 'booked');
  end loop;
  return c;
end $$;

-- Busy ranges for the public calendar: times only, never who.
create or replace function public.busy(p_from date, p_to date)
returns table (day date, start_min int, end_min int)
language sql stable security definer set search_path = public as $$
  select b.day, b.start_min, b.start_min + b.mins + s.buffer_mins
  from public.bookings b, public.settings s
  where s.id = 1 and b.status = 'booked' and b.day between p_from and least(p_to, p_from + 92)
  union all
  select k.day, coalesce(k.start_min, 0), coalesce(k.end_min, 1440)
  from public.blocks k
  where k.day between p_from and least(p_to, p_from + 92);
$$;

-- Validate a slot. Raises a readable error, or returns nothing.
drop function if exists public._check_slot(date, int, int, uuid);
create or replace function public._check_slot(p_day date, p_start int, p_mins int, p_ignore uuid, p_service text)
returns void
language plpgsql stable security definer set search_path = public as $$
declare s public.settings; h public.hours; n record; sv public.services; v_open int; v_close int;
begin
  select * into s from public.settings where id = 1;
  select * into n from public._now();
  if p_day < n.today or p_day >= n.today + s.days_out then
    raise exception 'That day is outside the booking window.' using errcode = 'P0001';
  end if;
  select * into sv from public.services where id = p_service;
  if sv.win_open is not null and sv.win_close is not null then
    if cardinality(sv.only_dow) > 0 and not (extract(dow from p_day)::int = any(sv.only_dow)) then
      raise exception '% isn''t offered that day.', sv.name using errcode = 'P0001';
    end if;
    v_open := sv.win_open; v_close := sv.win_close;
  else
    select * into h from public.hours where dow = extract(dow from p_day)::int;
    if h.open_min is null then raise exception 'Closed that day.' using errcode = 'P0001'; end if;
    v_open := h.open_min; v_close := h.close_min;
  end if;
  if p_start < v_open or p_start + p_mins > v_close or (p_start - v_open) % s.step_mins <> 0 then
    raise exception 'That time isn''t on the book.' using errcode = 'P0001';
  end if;
  if p_day = n.today and p_start < n.now_min + s.lead_mins then
    raise exception 'Too soon to book that one online. Text instead.' using errcode = 'P0001';
  end if;
  if exists (
    select 1 from public.bookings b
    where b.day = p_day and b.status = 'booked' and b.id is distinct from p_ignore
      and p_start < b.start_min + b.mins + s.buffer_mins and p_start + p_mins + s.buffer_mins > b.start_min
  ) or exists (
    select 1 from public.blocks k
    where k.day = p_day and (k.start_min is null or (p_start < k.end_min and p_start + p_mins > k.start_min))
  ) then
    raise exception 'That time was just taken. Pick another.' using errcode = 'P0001';
  end if;
end $$;

-- ── Public booking functions ───────────────────────────────────────────────

-- Book, or move an existing booking (p_move_code + same phone).
-- Price and duration always come from the services table, never the browser.
create or replace function public.book(
  p_service text, p_addons text[], p_day date, p_start int,
  p_name text, p_phone text, p_email text default '', p_notes text default '',
  p_first boolean default false, p_move_code text default null
) returns table (id uuid, code text, service_id text, addons text[], day date, start_min int, mins int, total int, name text, phone text, status text)
language plpgsql volatile security definer set search_path = public as $$
#variable_conflict use_column
declare
  sv public.services; ph text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_mins int; v_total int; v_addons text[] := '{}'; old public.bookings; v_code text; new_id uuid; s public.settings;
begin
  if length(ph) = 11 and left(ph, 1) = '1' then ph := right(ph, 10); end if;
  if length(ph) <> 10 then raise exception 'A 10-digit mobile, please.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'What should I call you?' using errcode = 'P0001'; end if;

  select * into s from public.settings where id = 1;
  select * into sv from public.services where services.id = p_service and active and cat <> 'extra';
  if not found then raise exception 'Pick a service.' using errcode = 'P0001'; end if;
  v_mins := sv.mins; v_total := sv.price;
  select coalesce(array_agg(x.id order by x.sort), '{}'), v_mins + coalesce(sum(x.mins), 0), v_total + coalesce(sum(x.price), 0)
    into v_addons, v_mins, v_total
    from public.services x where x.id = any(coalesce(p_addons, '{}')) and x.cat = 'extra' and x.active
     and (cardinality(x.fits) = 0 or sv.id = any(x.fits));

  -- One booking at a time per day, so two people can't take the same slot.
  perform pg_advisory_xact_lock(hashtext('basalt-day-' || p_day::text));

  if p_move_code is not null then
    select * into old from public.bookings b
      where b.code = upper(trim(p_move_code)) and b.phone = ph and b.status = 'booked' for update;
    if not found then raise exception 'No upcoming booking matches that code and number.' using errcode = 'P0001'; end if;
    if (old.day + make_interval(mins => old.start_min)) - ((now() at time zone s.tz)) < make_interval(hours => s.cancel_hours) then
      raise exception 'Inside the cutoff. Text the shop to change it.' using errcode = 'P0001';
    end if;
    perform public._check_slot(p_day, p_start, v_mins, old.id, sv.id);
    update public.bookings set status = 'cancelled' where bookings.id = old.id;
    v_code := old.code;
  else
    if (select count(*) from public.bookings b, public._now() n
        where b.phone = ph and b.status = 'booked' and b.day >= n.today) >= 3 then
      raise exception 'You already have 3 upcoming bookings. Text the shop for more.' using errcode = 'P0001';
    end if;
    perform public._check_slot(p_day, p_start, v_mins, null, sv.id);
    v_code := public._code();
  end if;

  insert into public.bookings (code, service_id, addons, day, start_min, mins, total, name, phone, email, notes, first_visit)
  values (v_code, sv.id, v_addons, p_day, p_start, v_mins, v_total, left(trim(p_name), 80), ph,
          left(trim(coalesce(p_email, '')), 120), left(trim(coalesce(p_notes, '')), 500), coalesce(p_first, false))
  returning bookings.id into new_id;
  if old.id is not null then update public.bookings set moved_to = new_id where bookings.id = old.id; end if;

  return query select b.id, b.code, b.service_id, b.addons, b.day, b.start_min, b.mins, b.total, b.name, b.phone, b.status
    from public.bookings b where b.id = new_id;
end $$;

create or replace function public.find_booking(p_code text, p_phone text)
returns table (id uuid, code text, service_id text, addons text[], day date, start_min int, mins int, total int, name text, phone text, status text, hours_until numeric)
language sql stable security definer set search_path = public as $$
  select b.id, b.code, b.service_id, b.addons, b.day, b.start_min, b.mins, b.total, b.name, b.phone, b.status,
         round(extract(epoch from (b.day + make_interval(mins => b.start_min)) - (now() at time zone s.tz)) / 3600, 2)
  from public.bookings b, public.settings s
  where s.id = 1 and b.code = upper(trim(p_code)) and b.status = 'booked'
    and b.phone = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10);
$$;

create or replace function public.cancel_booking(p_code text, p_phone text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare f record; s public.settings;
begin
  select * into s from public.settings where id = 1;
  select * into f from public.find_booking(p_code, p_phone);
  if f.id is null then raise exception 'No upcoming booking matches that code and number.' using errcode = 'P0001'; end if;
  if f.hours_until < s.cancel_hours then raise exception 'Inside the cutoff. Text the shop to change it.' using errcode = 'P0001'; end if;
  update public.bookings set status = 'cancelled' where id = f.id;
  return true;
end $$;

create or replace function public.join_waitlist(p_day date, p_name text, p_phone text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare ph text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10); n record; s public.settings;
begin
  select * into s from public.settings where id = 1;
  select * into n from public._now();
  if length(ph) <> 10 or length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Name and a 10-digit mobile, please.' using errcode = 'P0001'; end if;
  if p_day < n.today or p_day >= n.today + s.days_out then raise exception 'That day is outside the booking window.' using errcode = 'P0001'; end if;
  insert into public.waitlist (day, name, phone) values (p_day, left(trim(p_name), 80), ph)
    on conflict (day, phone) do nothing;
  return true;
end $$;

-- Reviews only from a finished appointment, one per booking, held for approval.
create or replace function public.submit_review(p_code text, p_phone text, p_stars int, p_body text) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare b public.bookings; n record; parts text[];
begin
  select * into n from public._now();
  select * into b from public.bookings x
    where x.code = upper(trim(p_code)) and x.phone = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10)
      and (x.status = 'done' or (x.status = 'booked' and (x.day < n.today or (x.day = n.today and x.start_min + x.mins <= n.now_min))))
    order by x.day desc limit 1;
  if not found then raise exception 'Reviews come from finished appointments. Check the code from your booking.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.reviews r where r.booking_id = b.id) then raise exception 'You already reviewed that visit. Thank you.' using errcode = 'P0001'; end if;
  if length(trim(coalesce(p_body, ''))) < 8 then raise exception 'A sentence, at least.' using errcode = 'P0001'; end if;
  parts := regexp_split_to_array(trim(b.name), '\s+');
  insert into public.reviews (booking_id, name, stars, service, body, status)
  values (b.id, left(parts[1], 30) || coalesce(' ' || left(parts[2], 1) || '.', ''), greatest(1, least(5, p_stars)),
          coalesce((select s.name from public.services s where s.id = b.service_id), ''), left(trim(p_body), 240), 'pending');
  return true;
end $$;

-- Punch card: counts only. No name, so a guessed number reveals nothing.
create or replace function public.punches(p_phone text) returns table (done int, every int)
language sql stable security definer set search_path = public as $$
  select (select count(*)::int from public.bookings
          where phone = right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 10) and status = 'done'),
         s.reward_every
  from public.settings s where s.id = 1;
$$;

-- ── Permissions ────────────────────────────────────────────────────────────

revoke all on function public._now(), public._code(), public._check_slot(date, int, int, uuid, text) from public, anon, authenticated;
revoke all on function public.busy(date, date), public.book(text, text[], date, int, text, text, text, text, boolean, text),
  public.find_booking(text, text), public.cancel_booking(text, text), public.join_waitlist(date, text, text),
  public.submit_review(text, text, int, text), public.punches(text), public.is_barber() from public;
grant execute on function public.busy(date, date), public.book(text, text[], date, int, text, text, text, text, boolean, text),
  public.find_booking(text, text), public.cancel_booking(text, text), public.join_waitlist(date, text, text),
  public.submit_review(text, text, int, text), public.punches(text), public.is_barber() to anon, authenticated;

-- ── Starting data (edit later from the dashboard) ──────────────────────────

insert into public.settings (id) values (1) on conflict (id) do nothing;

insert into public.hours (dow, open_min, close_min) values
  (0, null, null), (1, null, null), (2, 600, 1140), (3, 600, 1140), (4, 600, 1200), (5, 540, 1200), (6, 480, 960)
on conflict (dow) do nothing;

insert into public.services (id, cat, name, price, mins, descr, sort, fits, tag, only_dow, win_open, win_close) values
  ('cut',         'cut',   'Haircut',              60,  30, 'Any cut you want. Clean and finished, no extras.', 1, '{}', 'Most booked', '{}', null, null),
  ('cutbeard',    'cut',   'Haircut + Beard',      65,  30, 'Any cut, with the beard lined up to match.', 2, '{}', '', '{}', null, null),
  ('full',        'cut',   'Full Service',         80,  60, 'Haircut, head wash and hot towel. Beard lined up if it needs it.', 3, '{}', '', '{}', null, null),
  ('scissor',     'cut',   'Scissor Cut',          75,  60, 'Shears only, with a head wash and styled to finish.', 4, '{}', '', '{}', null, null),
  ('kids',        'cut',   'Kids & Students',      50,  30, 'Kids through high school. Same chair, same care.', 5, '{}', '', '{}', null, null),
  ('lineup',      'quick', 'Line-Up',              25,  20, 'Hairline and nape, sharpened between cuts.', 6, '{}', '', '{}', null, null),
  ('early',       'quick', 'Early Bird',          100,  30, 'Any cut, before the doors open. Saturdays only, from 6 AM.', 7, '{}', 'Sat · 6 AM', '{6}', 360, 480),
  ('unitconsult', 'unit',  'Hair System Consult',   0,  20, 'Twenty minutes, no cost. We talk options, match and upkeep.', 8, '{}', '', '{}', null, null),
  ('unitinstall', 'unit',  'Hair System Install', 450, 120, 'Full install: fit, bond, cut-in and blend to your own hair.', 9, '{}', '', '{}', null, null),
  ('unitreapply', 'unit',  'Hair System Reapply', 125,  90, 'Remove, clean, re-bond and blend. Every three to five weeks.', 10, '{}', '', '{}', null, null),
  ('towel',       'extra', 'Hot Towel',            10,  10, 'Steamed towel and a cold-towel finish.', 11, '{cut,cutbeard,scissor,early}', '', '{}', null, null),
  ('wash',        'extra', 'Head Wash',            12,  10, 'Wash and scalp scrub before the cut.', 12, '{cut,cutbeard,kids,early}', '', '{}', null, null),
  ('design',      'extra', 'Hair Design',          10,  10, 'A hard part or a simple razor design.', 13, '{cut,cutbeard,full,kids,early}', '', '{}', null, null),
  ('enh',         'extra', 'Hairline Enhancement', 10,   5, 'Semi-permanent fill for a sharper line. About a week.', 14, '{cut,cutbeard,full,early,lineup}', '', '{}', null, null),
  ('brows',       'extra', 'Eyebrow Clean-Up',      8,   5, 'Razor and scissor tidy. Natural, never drawn on.', 15, '{cut,cutbeard,full,scissor,kids,early,lineup}', '', '{}', null, null),
  ('condition',   'extra', 'Beard Conditioning',    8,   5, 'Wash, conditioner and balm. Softer for days.', 16, '{cutbeard,full}', '', '{}', null, null)
on conflict (id) do nothing;

-- ── Last step: the barber's sign-in email (lowercase). Edit, then run. ─────
-- insert into public.barbers (email) values ('you@example.com') on conflict do nothing;
