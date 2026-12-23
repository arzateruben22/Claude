-- The Tempesta moved from the miles ladder to After Hours Cases on 2026-12-21 (PROJECT_OC_MONETIZATION.md rule 3b).
-- An account whose cloud save, as the server already held it when this migration ran, shows the car is recorded
-- here once: the server's own evidence that the account owned it before the change. ultra-wallet then grants the
-- Tempesta into that account's wallet before any case opens (server/supabase/functions/_shared/ultra.ts keepTempesta),
-- so a case never hands it over as the guaranteed item. Saves written after this migration never add to the list.
-- Evidence, the same as the game's own check (src/game/progress.ts legacyTempesta): a save that already records the
-- decision (tsu.progress.tempesta.legacy) uses it; otherwise the car in the profile's garage, its unlock announced,
-- or 150 or more active miles (the old gate).
do $$
begin
  if to_regclass('public.ultra_tempesta_legacy') is null then
    create table public.ultra_tempesta_legacy (
      user_id uuid primary key references auth.users(id) on delete cascade,
      recorded_at timestamptz not null default now()
    );
    insert into public.ultra_tempesta_legacy(user_id)
      select s.user_id from public.ultra_saves s
      where case
        when jsonb_typeof(s.data->'tsu.progress'->'tempesta')='object'
          then coalesce(s.data->'tsu.progress'->'tempesta'->'legacy','false'::jsonb)='true'::jsonb
        else
          (jsonb_typeof(s.data->'tsu.profile'->'vehicles')='array' and s.data->'tsu.profile'->'vehicles' ? 'rossini-corsa')
          or (jsonb_typeof(s.data->'tsu.progress'->'announced')='array' and s.data->'tsu.progress'->'announced' ? 'rossini-corsa')
          or (jsonb_typeof(s.data->'tsu.progress'->'miles')='number' and (s.data->'tsu.progress'->>'miles')::numeric>=150)
        end
      on conflict (user_id) do nothing;
  end if;
end $$;
alter table public.ultra_tempesta_legacy enable row level security;
revoke all on public.ultra_tempesta_legacy from public, anon, authenticated;
grant select on public.ultra_tempesta_legacy to service_role;
