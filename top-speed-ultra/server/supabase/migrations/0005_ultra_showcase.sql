-- One explicit, revocable publication per account. Only its SHA-256 digest
-- travels to PostgREST. The bearer link is returned once, never stored.
create table if not exists public.ultra_showcases (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  card jsonb not null check (jsonb_typeof(card)='object' and
    card - array['cars','wraps','outfits','badges']::text[]='{}'::jsonb),
  featured_wrap text not null,
  refund_count integer not null check (refund_count>=0)
);
-- Earlier preview links get no listing consent on upgrade.
drop function if exists public.ultra_showcase(text,uuid,text,text,text,jsonb);
drop index if exists public.ultra_showcase_score;
alter table public.ultra_showcases drop column if exists score,
  add column if not exists listed boolean not null default false,
  add column if not exists published_at timestamptz not null default clock_timestamp();
create index if not exists ultra_showcase_recent on public.ultra_showcases(published_at desc,user_id) where listed;
alter table public.ultra_showcases enable row level security;
revoke all on public.ultra_showcases from public, anon, authenticated, service_role;
grant select,insert,update,delete on public.ultra_showcases to service_role;

-- At most three small counters per account. No IP addresses, bearer links or
-- visitor identifiers. Different edge instances share the same atomic budget.
create table if not exists public.ultra_showcase_limits (
  user_id uuid references auth.users(id) on delete cascade,
  op text check (op in ('public','publish','board')),
  opened_at timestamptz not null,
  requests integer not null,
  primary key (user_id,op)
);
alter table public.ultra_showcase_limits enable row level security;
revoke all on public.ultra_showcase_limits from public, anon, authenticated, service_role;
grant select,insert,update on public.ultra_showcase_limits to service_role;

-- The starter is universal. Only the server can grant the two exclusive cars.
-- Neither a local vehicle list nor an uploaded cloud save proves ownership.
create or replace function public.ultra_showcase_cars(p_owner uuid)
returns jsonb language sql stable security invoker set search_path='' as $$
  select '["rossini-gt"]'::jsonb || coalesce(jsonb_agg(case entitlement
    when 'car-oc-hyper' then 'oc-hyper'
    when 'cast-pack-duo-scarlatta' then 'rossini-scarlatta' end), '[]'::jsonb)
  from public.entitlements where user_id=p_owner and revoked_at is null
    and entitlement in ('car-oc-hyper','cast-pack-duo-scarlatta')
$$;

-- Intersect with canonical catalogue ids in catalogue order. Never copy
-- free-form profile fields, raw save arrays, or wallet values into a card.
create or replace function public.ultra_showcase_ids(allowed jsonb, owned jsonb, featured text)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(id order by (id=featured) desc,n),'[]'::jsonb)
  from jsonb_array_elements_text(allowed) with ordinality as list(id,n)
  where owned @> jsonb_build_array(id)
$$;

-- Requests fail closed until the 8D policies and wallet are ready.
create or replace function public.ultra_showcase(
  p_op text,p_user uuid,p_hash text,p_car text,p_wrap text,p_catalog jsonb,p_listed boolean default false
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  wallet jsonb; owned jsonb; result jsonb;
  budget_owner uuid := p_user; quota integer;
begin
  if p_op='revoke' then
    delete from public.ultra_showcases where user_id=p_user;
    return '{"ok":true}'::jsonb;
  end if;
  if p_op='public' then
    -- Unknown links cost only a unique-index lookup and create no rows.
    select user_id into budget_owner from public.ultra_showcases where token_hash=p_hash;
    if not found then return '{"card":null}'::jsonb; end if;
    quota=120;
  elsif p_op in ('publish','board') and exists (select from public.ultra_policy where user_id=p_user
    and age_band>=13 and not ('social'=any(disabled))) then
    quota=case when p_op='publish' then 12 else 20 end;
  else
    return '{"denied":true}'::jsonb;
  end if;
  insert into public.ultra_showcase_limits as lim (user_id,op,opened_at,requests)
    values (budget_owner,p_op,now(),1)
  on conflict(user_id,op) do update set
    opened_at=case when lim.opened_at<=now()-interval '1 minute' then now() else lim.opened_at end,
    requests=case when lim.opened_at<=now()-interval '1 minute' then 1 else lim.requests+1 end
    where lim.opened_at<=now()-interval '1 minute' or lim.requests<quota;
  if not found then return '{"limited":true}'::jsonb; end if;

  if p_op='publish' then
    select state into wallet from public.ultra_wallets where user_id=p_user;
    owned=coalesce(wallet->'owned','[]'::jsonb);
    result=jsonb_build_object(
      'cars',public.ultra_showcase_ids(p_catalog->'cars',public.ultra_showcase_cars(p_user),p_car),
      'wraps',public.ultra_showcase_ids(p_catalog->'wraps',owned,p_wrap),
      'outfits',public.ultra_showcase_ids(p_catalog->'outfits',owned,''),
      'badges',public.ultra_showcase_ids(p_catalog->'badges',owned,''));
    if p_car is distinct from result #>> '{cars,0}' or
      (p_wrap<>'' and p_wrap is distinct from result #>> '{wraps,0}') then
      return '{"mismatch":true}'::jsonb;
    end if;
    insert into public.ultra_showcases(user_id,token_hash,card,featured_wrap,refund_count,listed)
      values(p_user,p_hash,result,p_wrap,coalesce(jsonb_array_length(wallet->'refunds'),0),p_listed is true)
    on conflict(user_id) do update set token_hash=excluded.token_hash,card=excluded.card,
      featured_wrap=excluded.featured_wrap,refund_count=excluded.refund_count,
      listed=excluded.listed,published_at=excluded.published_at;
    return jsonb_build_object('card',result);
  end if;

  -- Re-check policy, refunds and every entitlement on public and listing reads.
  -- New items stay private until republished. The listing is strictly chronological.
  with eligible as (
    select s.user_id,s.card,s.featured_wrap,s.published_at
    from public.ultra_showcases s
    join public.ultra_policy p on p.user_id=s.user_id
    left join public.ultra_wallets w on w.user_id=s.user_id
    where ((p_op='board' and s.listed) or (p_op='public' and s.token_hash=p_hash))
      and p.age_band>=13 and not ('social'=any(p.disabled))
      and s.refund_count=coalesce(jsonb_array_length(w.state->'refunds'),0)
      and (s.card->'cars') <@ public.ultra_showcase_cars(s.user_id)
      and ((s.card->'wraps') || (s.card->'outfits') || (s.card->'badges')) <@ coalesce(w.state->'owned','[]'::jsonb)
      and (s.card->'wraps') <@ (p_catalog->'wraps')
      and (s.card->'outfits') <@ (p_catalog->'outfits')
      and (s.card->'badges') <@ (p_catalog->'badges')
      and (s.card->'cars') <@ (p_catalog->'cars')
      and (s.featured_wrap='' or (s.card->'wraps') ? s.featured_wrap)
    order by s.published_at desc,s.user_id limit 50
  )
  select case when p_op='public' then jsonb_build_object('card',(select card from eligible))
    else jsonb_build_object('entries',coalesce(jsonb_agg(jsonb_build_object(
      'car',card #>> '{cars,0}','wrap',featured_wrap) order by published_at desc,user_id),'[]'::jsonb)) end
    into result from eligible;
  return result;
end $$;

revoke all on function public.ultra_showcase_ids(jsonb,jsonb,text) from public,anon,authenticated;
revoke all on function public.ultra_showcase_cars(uuid) from public,anon,authenticated;
revoke all on function public.ultra_showcase(text,uuid,text,text,text,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.ultra_showcase_ids(jsonb,jsonb,text) to service_role;
grant execute on function public.ultra_showcase_cars(uuid) to service_role;
grant execute on function public.ultra_showcase(text,uuid,text,text,text,jsonb,boolean) to service_role;
