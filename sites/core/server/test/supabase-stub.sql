/* Stand-in for Supabase on plain Postgres, for tests only.

   schema.sql takes privileges away from three roles that every Supabase
   project has. Plain Postgres does not have them, so this file makes them if
   they are missing. Nothing else: no tables, no grants, no settings.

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
