-- OC Ultra live rooms, slice 1 (PROJECT_OC_MULTIPLAYER.md; owner, 2026-12-09 "Approve all"). Safe to run twice.
--   room_blocks   who hid whom; the room server hides each from the other
--   room_reports  the moderation queue: a report with the SERVER's copy of the reported player's last lines
--   room_bans     a ban from rooms or a text mute, for a time or for good; checked at every join
--   invite_uses   which account used which invite code (a code counts each account once)
--   room_testers  the accounts the owner has invited to try Free Drive online (the 'testers' step); add or delete a row
-- Every table: row-level security on and NO policy, so players (anon, authenticated) can read and write nothing. Only
-- the service role, whose key lives in the room server's secrets, touches them. The owner reviews room_reports in the
-- dashboard's Table Editor and adds a room_bans row to act.

create table if not exists public.room_blocks (
  id             uuid primary key default gen_random_uuid(),
  blocker        uuid not null references auth.users (id) on delete cascade,
  blocked        uuid not null references auth.users (id) on delete cascade,
  blocked_handle text not null default '' check (char_length(blocked_handle) <= 24),
  created_at     timestamptz not null default now(),
  unique (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists room_blocks_blocked on public.room_blocks (blocked);

create table if not exists public.room_reports (
  id            uuid primary key default gen_random_uuid(),
  reporter      uuid references auth.users (id) on delete set null,
  target        uuid references auth.users (id) on delete set null,
  target_handle text not null default '',
  room          text not null,
  reason        text not null default '' check (char_length(reason) <= 40),
  lines         jsonb not null default '[]'::jsonb,
  status        text not null default 'open' check (status in ('open', 'actioned', 'dismissed')),
  note          text,
  created_at    timestamptz not null default now()
);
create index if not exists room_reports_target on public.room_reports (target, created_at);
create index if not exists room_reports_open on public.room_reports (status, created_at);

create table if not exists public.room_bans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  kind       text not null check (kind in ('ban', 'mute')),
  reason     text not null default '',
  until      timestamptz,                         -- null: until removed
  created_at timestamptz not null default now()
);
create index if not exists room_bans_user on public.room_bans (user_id);

create table if not exists public.invite_uses (
  code       text not null references public.invite_codes (code) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (code, user_id)
);

create table if not exists public.room_testers (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

alter table public.room_testers enable row level security;
alter table public.room_blocks  enable row level security;
alter table public.room_reports enable row level security;
alter table public.room_bans    enable row level security;
alter table public.invite_uses  enable row level security;
-- Do not rely on a project's default grants. No app role can select
-- memberships, alter moderation, or redeem an invite on someone else's behalf.
revoke all on public.room_blocks, public.room_reports, public.room_bans, public.invite_uses, public.room_testers
  from public, anon, authenticated;
grant select, insert, update, delete on public.room_blocks to service_role;
grant select, insert on public.room_reports, public.room_bans to service_role;
grant select on public.room_testers to service_role;

-- an invite code for this account: true if they used it before, or it is valid, unexpired and has a use left (which
-- is then taken). One statement locks the code's row, so two joins at once cannot both take the last use.
create or replace function public.redeem_invite(p_code text, p_user uuid) returns boolean
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c public.invite_codes%rowtype;
begin
  select * into c from public.invite_codes where code = p_code for update;
  if not found or (c.expires_at is not null and c.expires_at <= now()) then return false; end if;
  if exists (select 1 from public.invite_uses where code = p_code and user_id = p_user) then return true; end if;
  if c.uses >= c.max_uses then return false; end if;
  update public.invite_codes set uses = uses + 1 where code = p_code;
  insert into public.invite_uses (code, user_id) values (p_code, p_user);
  return true;
end $$;
revoke all on function public.redeem_invite(text, uuid) from public, anon, authenticated;
grant execute on function public.redeem_invite(text, uuid) to service_role;

-- a report's chat lines go after 90 days, reports and lapsed bans after a year (the privacy policy's retention); run
-- by hand or from a scheduled job
create or replace function public.rooms_prune() returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update public.room_reports set lines = '[]'::jsonb where created_at < now() - interval '90 days' and lines <> '[]'::jsonb;
  delete from public.room_reports where created_at < now() - interval '1 year';
  delete from public.room_bans where until is not null and until < now() - interval '1 year';
$$;
revoke all on function public.rooms_prune() from public, anon, authenticated;
grant execute on function public.rooms_prune() to service_role;
