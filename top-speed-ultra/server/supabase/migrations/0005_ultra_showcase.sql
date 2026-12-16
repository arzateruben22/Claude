-- One explicit, revocable publication per account. Only its SHA-256 digest
-- travels to PostgREST. The bearer link is returned once, never stored.
create table if not exists public.ultra_showcases (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  card jsonb not null check (jsonb_typeof(card)='object' and
    card - array['cars','wraps','outfits','badges']::text[]='{}'::jsonb),
  featured_wrap text not null,
  refund_count integer not null check (refund_count>=0),
  score integer generated always as
    (jsonb_array_length(card->'wraps')+jsonb_array_length(card->'outfits')+jsonb_array_length(card->'badges')) stored
);
alter table public.ultra_showcases enable row level security;
revoke all on public.ultra_showcases from public, anon, authenticated, service_role;
grant select,insert,update,delete on public.ultra_showcases to service_role;
create index if not exists ultra_showcase_score on public.ultra_showcases(score desc,user_id);

-- Intersect with canonical catalogue ids in catalogue order. Never copy
-- free-form profile fields, raw save arrays, or wallet values into a card.
create or replace function public.ultra_showcase_ids(allowed jsonb, owned jsonb, featured text)
returns jsonb language sql immutable set search_path='' as $$
  select coalesce(jsonb_agg(id order by (id=featured) desc,n),'[]'::jsonb)
  from jsonb_array_elements_text(allowed) with ordinality as list(id,n)
  where owned @> jsonb_build_array(id)
$$;

-- Referencing the 8D tables only inside PL/pgSQL lets this migration install
-- independently. Requests fail closed until 0003 and its policies are ready.
create or replace function public.ultra_showcase(
  p_op text,p_user uuid,p_hash text,p_car text,p_wrap text,p_catalog jsonb
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  vehicles jsonb; wallet jsonb; owned jsonb; result jsonb;
begin
  if p_op='revoke' then
    delete from public.ultra_showcases where user_id=p_user;
    return '{"ok":true}'::jsonb;
  end if;
  if p_op<>'public' and not exists (select from public.ultra_policy where user_id=p_user
    and age_band>=13 and not ('social'=any(disabled))) then
    return '{"denied":true}'::jsonb;
  end if;
  if p_op='publish' then
    select data #> '{tsu.profile,vehicles}' into vehicles from public.ultra_saves where user_id=p_user;
    if jsonb_typeof(vehicles) is distinct from 'array' then vehicles='[]'::jsonb; end if;
    vehicles=vehicles || '["rossini-gt"]'::jsonb;
    select state into wallet from public.ultra_wallets where user_id=p_user;
    owned=coalesce(wallet->'owned','[]'::jsonb);
    result=jsonb_build_object(
      'cars',public.ultra_showcase_ids(p_catalog->'cars',vehicles,p_car),
      'wraps',public.ultra_showcase_ids(p_catalog->'wraps',owned,p_wrap),
      'outfits',public.ultra_showcase_ids(p_catalog->'outfits',owned,''),
      'badges',public.ultra_showcase_ids(p_catalog->'badges',owned,''));
    if p_car is distinct from result #>> '{cars,0}' or
      (p_wrap<>'' and p_wrap is distinct from result #>> '{wraps,0}') then
      return '{"mismatch":true}'::jsonb;
    end if;
    insert into public.ultra_showcases(user_id,token_hash,card,featured_wrap,refund_count)
      values(p_user,p_hash,result,p_wrap,coalesce(jsonb_array_length(wallet->'refunds'),0))
    on conflict(user_id) do update set token_hash=excluded.token_hash,card=excluded.card,
      featured_wrap=excluded.featured_wrap,refund_count=excluded.refund_count;
    return jsonb_build_object('card',result);
  end if;

  -- Snapshot limits sharing to what the owner approved. Re-check against
  -- current policy, refunds, save and entitlements on every public/board read.
  -- New items stay private until republished. Cars never affect rankings.
  with eligible as (
    select s.user_id,s.card,s.featured_wrap,s.score
    from public.ultra_showcases s
    join public.ultra_policy p on p.user_id=s.user_id
    left join public.ultra_wallets w on w.user_id=s.user_id
    left join public.ultra_saves v on v.user_id=s.user_id
    where (p_op='board' or (p_op='public' and s.token_hash=p_hash))
      and p.age_band>=13 and not ('social'=any(p.disabled))
      and s.refund_count=coalesce(jsonb_array_length(w.state->'refunds'),0)
      and (s.card->'cars') <@ ('["rossini-gt"]'::jsonb || coalesce(v.data #> '{tsu.profile,vehicles}','[]'::jsonb))
      and ((s.card->'wraps') || (s.card->'outfits') || (s.card->'badges')) <@ coalesce(w.state->'owned','[]'::jsonb)
      and (s.card->'wraps') <@ (p_catalog->'wraps')
      and (s.card->'outfits') <@ (p_catalog->'outfits')
      and (s.card->'badges') <@ (p_catalog->'badges')
      and (s.card->'cars') <@ (p_catalog->'cars')
    order by s.score desc,s.user_id limit 50
  )
  select case when p_op='public' then jsonb_build_object('card',(select card from eligible))
    else jsonb_build_object('entries',coalesce(jsonb_agg(jsonb_build_object(
      'car',card #>> '{cars,0}','wrap',featured_wrap,'score',score) order by score desc,user_id),'[]'::jsonb)) end
    into result from eligible;
  return result;
end $$;

revoke all on function public.ultra_showcase_ids(jsonb,jsonb,text) from public,anon,authenticated;
revoke all on function public.ultra_showcase(text,uuid,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.ultra_showcase_ids(jsonb,jsonb,text) to service_role;
grant execute on function public.ultra_showcase(text,uuid,text,text,text,jsonb) to service_role;
