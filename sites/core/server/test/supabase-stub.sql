/* Stand-in for Supabase on plain Postgres, for tests only.

   schema.sql takes rights away from three roles that every Supabase project
   has, and proves that core_app can not look into two schemas that every
   project has. Plain Postgres has neither, so this file makes them if they
   are missing: the roles, and "auth" and "storage" with one table each. The
   tables hold nothing real. They are there so a test can try to read them.

   Roles belong to the whole server, not to one database, and several test
   files may run this at the same moment. Losing that race is fine: the role
   exists either way. */

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
exception when duplicate_object or unique_violation then
  null;
end
$$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
exception when duplicate_object or unique_violation then
  null;
end
$$;

-- On Supabase this role skips row level security. Keep that here, so the tests
-- prove that taking its privileges away is what closes the tables to it.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
exception when duplicate_object or unique_violation then
  null;
end
$$;

create schema if not exists auth;
create schema if not exists storage;
create schema if not exists extensions;
grant usage on schema auth, storage, extensions, public to anon, authenticated, service_role;

create table if not exists auth.users (id text primary key, email text);
create table if not exists storage.objects (id text primary key, name text);
create table if not exists public.something_else (id text primary key);

-- Supabase hands every new table in "public" to its API roles.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
