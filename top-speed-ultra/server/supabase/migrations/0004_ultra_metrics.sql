-- First-party, opt-in analytics. Session subject and Pacific day come from
-- Supabase. No user-supplied timestamps, values, names or free-text fields.
create table if not exists public.ultra_days (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  stage text not null,
  product text not null,
  primary key (user_id,day,stage,product)
);
alter table public.ultra_days enable row level security;
revoke all on public.ultra_days from public,anon,authenticated;
grant select,delete on public.ultra_days to service_role;
create or replace function public.ultra_metric(p_stage text,p_product text)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  today date := (now() at time zone 'America/Los_Angeles')::date;
begin
  if actor is null or p_stage is null or p_product is null or
     p_stage not in ('active','view','review','complete','cancel') or
     p_product !~ '^(|rewards|cases|open|starter|club|ultra_pass_california_nights|gem_pack_(100|500|1100|2400|6500|14000)|top_up_(200|300|400)|direct|bundle)$'
  then raise exception 'Unsupported metric'; end if;
  insert into public.ultra_days values (actor,today,'active','') on conflict do nothing;
  if p_stage<>'active' then
    insert into public.ultra_days values (actor,today,p_stage,p_product) on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.ultra_metric(text,text) from public,anon,authenticated;
grant execute on function public.ultra_metric(text,text) to authenticated;
-- Player counts. Cohort day zero = first observed day of participation.
-- Leave immature cohorts NULL so they do not depress a retention rate.
create or replace view public.ultra_retention with (security_invoker=true) as
with daily as (select user_id,day from public.ultra_days where stage='active'),
first_seen as (select user_id,min(day) as cohort from daily group by user_id)
select cohort,delta as day_number,count(*) as players,
case when cohort+delta <= (now() at time zone 'America/Los_Angeles')::date then count(d.user_id) end as returned
from first_seen f cross join (values(1),(7),(30)) steps(delta)
left join daily d on d.user_id=f.user_id and d.day=cohort+delta
group by cohort,delta;
create or replace view public.ultra_funnel with (security_invoker=true) as
select day,stage,product,count(*) as unique_players
from public.ultra_days where stage<>'active' group by day,stage,product;
revoke all on public.ultra_retention,public.ultra_funnel from public,anon,authenticated;
grant select on public.ultra_retention,public.ultra_funnel to service_role;
