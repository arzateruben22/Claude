-- Gems found on the road and on the loop track (owner, 2026-12-21; src/ultra/rules.ts FOUND). The day's limits are the
-- ledger rules' own, by the server's clock: at most 15 a Pacific day on the road, one ride of at most 40.
-- As with every other activity, the phone's word is not evidence. A trusted run reporter writes one row per run or ride
-- with the number of gems it saw taken (`units`); a wallet can only take that same number, once, on that Pacific day. No
-- reporter is deployed, so online wallets take none yet and play earns into the device's test wallet.
-- Safe to run again. Only the one line of ultra_apply that names `units` differs from 0003 (tests/pursuit-gems.mjs).
alter table public.ultra_activity add column if not exists units integer;
alter table public.ultra_activity drop constraint if exists ultra_activity_activity_check;
alter table public.ultra_activity add constraint ultra_activity_activity_check
  check (activity in ('miles','clean','heat','escape','exit','lot57','stoppage',
    'darts','pool','photo','daily','solo','crew','tutorial','career','achievement','road','ride'));
alter table public.ultra_activity drop constraint if exists ultra_activity_units_check;
alter table public.ultra_activity add constraint ultra_activity_units_check
  check (case activity when 'road' then units is not null and units between 1 and 15
    when 'ride' then units is not null and units between 1 and 40 else units is null end);
create or replace function public.ultra_apply(
  p_user uuid,p_expected bigint,p_state jsonb,p_source jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  prior public.ultra_wallets;
  pol public.ultra_policy;
  r public.ultra_apple_receipts;
  tx jsonb:=p_source->'apple';
  paid timestamptz;
  approved uuid;
  entry jsonb:=p_state->'history'->-1;
  guardian boolean:=coalesce((p_source->>'parentApproved')::boolean,false);
begin
  perform pg_advisory_xact_lock(hashtextextended('wallet/'||p_user::text,0));
  select * into prior from public.ultra_wallets where user_id=p_user;
  if p_expected is distinct from coalesce(prior.revision,0) then return false; end if;
  select * into pol from public.ultra_policy where user_id=p_user for share;
  if tx is not null then
    perform from auth.users where id=p_user for key share;
    if not found then raise sqlstate 'P4804' using message='Account no longer available'; end if;
  end if;
  if tx is null and
    (case when pol.user_id is null then '{}'::jsonb else to_jsonb(pol)-'user_id' end) is distinct from p_source->'policy'
    then raise exception 'Eligibility changed'; end if;
  if p_source?'activity' then
    update public.ultra_activity set applied_at=now() where user_id=p_user
      and event_key=p_source->>'eventKey' and activity=p_source->>'activity'
      and applied_at is null and verified_at<=now() and units is not distinct from (p_source->>'units')::int and
      (verified_at at time zone 'America/Los_Angeles')::date=(now() at time zone 'America/Los_Angeles')::date;
    if not found then raise exception 'Unverified activity'; end if;
    -- A verified but redundant event must not be recycled in another period.
    if (p_state->>'revision')::bigint=p_expected then return true; end if;
  end if;
  if (p_state->>'revision')::bigint is distinct from p_expected+1 then raise exception 'Bad revision'; end if;
  if tx is not null then
    paid:=to_timestamp((tx->>'purchaseAt')::bigint/1000.0);
    select * into r from public.ultra_apple_receipts where transaction_id=tx->>'id' for update;
    if found and (r.user_id<>p_user or r.product<>tx->>'product' or r.original_id<>tx->>'originalId')
      then raise sqlstate 'P4803' using message='Receipt mismatch'; end if;
    if (tx->>'revoked')::boolean then
      insert into public.ultra_apple_receipts(transaction_id,original_id,user_id,product,purchased_at,revoked_at)
        values(tx->>'id',tx->>'originalId',p_user,tx->>'product',paid,now())
        on conflict(transaction_id) do update set revoked_at=now()
        where ultra_apple_receipts.user_id=p_user and ultra_apple_receipts.product=tx->>'product'
          and ultra_apple_receipts.original_id=tx->>'originalId';
      if not found then raise sqlstate 'P4803' using message='Receipt mismatch'; end if;
    else
      if r.transaction_id is not null then raise exception 'Duplicate receipt'; end if;
      -- Eligibility is decided at authorization, before money changes hands.
      -- A later storefront move or checkout freeze does not reverse a charge.
      if p_source?'review' then
        if entry->>'id'<>'held/apple/'||(tx->>'id') or (entry->>'gems')::bigint<>0 or
           jsonb_array_length(entry->'grants')<>0 or p_source->>'review' not in
           ('approval','subscription','price','delivery') then raise exception 'Invalid hold'; end if;
      elsif tx->>'product'='club' and tx->>'originalId'<>tx->>'id' then
        -- A prior refunded period is still proof of the original mandate.
        perform from public.ultra_apple_receipts r0 join public.ultra_approvals a0
          on a0.approval=r0.approval and a0.user_id=r0.user_id and a0.product='club' and a0.renewal_agreed
          where r0.user_id=p_user and r0.product='club' and r0.transaction_id=tx->>'originalId';
        if not found then raise sqlstate 'P4802' using message='Missing original subscription'; end if;
      else
        select a.approval,a.parent_approved into approved,guardian from public.ultra_approvals a
        where a.user_id=p_user and a.product=tx->>'product'
          and paid>=a.issued_at and paid<a.expires_at
          and (a.product<>'club' or a.renewal_agreed)
          and not exists(select from public.ultra_apple_receipts used where used.approval=a.approval)
        order by (a.approval::text=p_source->>'approval') desc nulls last,a.issued_at desc limit 1 for update;
        if not found then raise sqlstate 'P4801' using message='Missing purchase approval'; end if;
      end if;
      insert into public.ultra_apple_receipts(transaction_id,original_id,user_id,product,purchased_at,expires_at,approval,review_reason)
        values(tx->>'id',tx->>'originalId',p_user,tx->>'product',paid,
          to_timestamp((tx->>'expiresAt')::bigint/1000.0),approved,p_source->>'review');
    end if;
  end if;
  insert into public.ultra_journal(user_id,revision,request_id,receipt,parent_approved)
    values(p_user,p_expected+1,entry->>'id',entry,guardian);
  insert into public.ultra_wallets(user_id,revision,state) values(p_user,p_expected+1,p_state)
    on conflict(user_id) do update set revision=excluded.revision,state=excluded.state,updated_at=now();
  return true;
end $$;
