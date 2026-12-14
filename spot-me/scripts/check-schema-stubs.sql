-- Spot Me: stand-ins for what Supabase provides, so server/schema.sql can be tried on a plain local Postgres
-- before it goes anywhere near the real project. Run by scripts/check-schema.mjs inside a throwaway database.
-- NEVER run this on Supabase: the real project already has all of it.
--
-- What a default Supabase project gives every table made in "public": full table rights for the browser roles
-- (anon = a visitor, authenticated = a signed-in member). Row level security is the only thing between those
-- roles and the data, so the check copies that here. Without it the probes would pass for the wrong reason.

-- ── roles (these belong to the whole server, not one database: check-schema.mjs removes the ones it made) ──
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$;

-- ── schemas ──
create schema if not exists extensions;   -- where Supabase keeps pgcrypto and friends
create schema if not exists auth;

-- ── auth.users: only the columns schema.sql and the functions lean on ──
create table if not exists auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text,
  raw_user_meta_data  jsonb not null default '{}'::jsonb,
  created_at          timestamptz not null default now()
);

-- ── who is asking: the same request settings Supabase's API layer fills in ──
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim', true), ''), nullif(current_setting('request.jwt.claims', true), ''))::jsonb
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;
create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''),
                  nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
$$;

-- ── realtime: just enough for rules on realtime.messages (who may join a private channel) and realtime.send() ──
create schema if not exists realtime;
create table if not exists realtime.messages (
  id           uuid not null default gen_random_uuid(),
  topic        text not null,
  extension    text not null default 'broadcast',
  payload      jsonb,
  event        text,
  private      boolean default false,
  inserted_at  timestamp not null default now(),
  updated_at   timestamp not null default now()
);
alter table realtime.messages enable row level security;
create or replace function realtime.topic() returns text language sql stable as $$
  select nullif(current_setting('realtime.topic', true), '')
$$;
create or replace function realtime.send(payload jsonb, event text, topic text, private boolean default true) returns void language sql as $$
  insert into realtime.messages (payload, event, topic, private, extension) values (payload, event, topic, private, 'broadcast')
$$;
grant usage on schema realtime to anon, authenticated, service_role;
grant select, insert on realtime.messages to anon, authenticated, service_role;

-- ── rights, as on a default Supabase project ──
grant usage on schema public, auth, extensions to anon, authenticated, service_role;
grant execute on function auth.jwt(), auth.uid(), auth.role() to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables    to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
