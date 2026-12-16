-- Offline saves are untrusted game data. The wallet, activity attestation,
-- payment approvals and ledger journal are separate from them and Stripe.
create table if not exists public.ultra_saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  data jsonb not null check (jsonb_typeof(data)='object' and
    data - array['tsu.profile','tsu.progress','tsu.settings']::text[] = '{}'::jsonb),
  updated_at timestamptz not null default now()
);
create table if not exists public.ultra_wallets (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null check (revision > 0),
  state jsonb not null check ((state->>'revision')::bigint = revision and
    jsonb_array_length(state->'history')=revision and (state->>'version')::int = 1 and
    (state->>'gems')::bigint >= 0 and (state->>'styleCredits')::bigint >= 0),
  updated_at timestamptz not null default now()
);
create table if not exists public.ultra_policy (
  user_id uuid primary key references auth.users(id) on delete cascade,
  age_band smallint not null default 0 check (age_band in (0,1,13,18)),
  country text not null default '' check (country='' or country ~ '^[A-Z]{2}$'),
  disabled text[] not null default '{}'
    check (disabled <@ array['checkout','cases','rewards','projects','pass','social']::text[])
);
create table if not exists public.ultra_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_key text not null check (char_length(event_key) between 1 and 160),
  activity text not null check (activity in ('miles','clean','heat','escape','exit','lot57','stoppage',
    'darts','pool','photo','daily','solo','crew','tutorial','career','achievement')),
  verified_at timestamptz not null default now(),
  applied_at timestamptz,
  primary key (user_id,event_key)
);
create table if not exists public.ultra_journal (
  user_id uuid not null references auth.users(id) on delete cascade,
  revision bigint not null,
  request_id text not null,
  receipt jsonb not null,
  parent_approved boolean not null,
  recorded_at timestamptz not null default now(),
  primary key (user_id,revision),
  unique (user_id,request_id)
);
create table if not exists public.ultra_approvals (
  approval uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  request_id text not null,
  revision bigint not null,
  product text not null,
  parent_approved boolean not null,
  renewal_agreed boolean not null,
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '15 minutes',
  unique (user_id,request_id)
);
create table if not exists public.ultra_apple_receipts (
  transaction_id text primary key,
  original_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  product text not null,
  purchased_at timestamptz not null,
  expires_at timestamptz,
  approval uuid unique references public.ultra_approvals(approval),
  revoked_at timestamptz
);
-- Retain the original approval policy for audits and deferred delivery.
alter table public.ultra_approvals add column if not exists pending_at timestamptz;
alter table public.ultra_approvals add column if not exists policy jsonb;
alter table public.ultra_apple_receipts add column if not exists review_reason text;

-- Supabase's default grants can include every API role. Only the two owner
-- reads below are available outside the Edge Function.
do $$
declare t text;
begin
  foreach t in array array['ultra_saves','ultra_wallets','ultra_policy','ultra_activity','ultra_journal',
                           'ultra_approvals','ultra_apple_receipts'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role',t);
  end loop;
end $$;
grant select on public.ultra_saves, public.ultra_wallets to authenticated, service_role;
grant select on public.ultra_policy to service_role;
grant insert, select on public.ultra_activity to service_role;
drop policy if exists ultra_save_read on public.ultra_saves;
create policy ultra_save_read on public.ultra_saves for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists ultra_wallet_read on public.ultra_wallets;
create policy ultra_wallet_read on public.ultra_wallets for select to authenticated using ((select auth.uid())=user_id);

-- Compare-and-swap, including the race to create revision 1. The Edge Function
-- enforces the 192 KiB wire limit before calling this function.
create or replace function public.ultra_save(p_user uuid,p_expected bigint,p_data jsonb)
returns bigint language plpgsql security definer set search_path='' as $$
declare current_revision bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('save/'||p_user::text,0));
  select revision into current_revision from public.ultra_saves where user_id=p_user;
  if p_expected is distinct from coalesce(current_revision,0) then return -1; end if;
  if p_data='{}'::jsonb or exists(select from jsonb_each(p_data) where jsonb_typeof(value)<>'object')
    then raise exception 'Invalid save'; end if;
  insert into public.ultra_saves(user_id,revision,data) values(p_user,p_expected+1,p_data)
  on conflict(user_id) do update set revision=excluded.revision,data=excluded.data,updated_at=now();
  return p_expected+1;
end $$;

-- Approvals bind the review to user, SKU and an interval of verified provider
-- purchase times. They grant nothing and expire even if no receipt arrives.
create or replace function public.ultra_authorize(
  p_user uuid,p_expected bigint,p_request text,p_product text,p_parent boolean,p_agreed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.ultra_approvals; pol public.ultra_policy;
begin
  perform pg_advisory_xact_lock(hashtextextended('wallet/'||p_user::text,0));
  select * into pol from public.ultra_policy where user_id=p_user for share;
  if not found or pol.country<>'US' or pol.age_band<13 or 'checkout'=any(pol.disabled)
    or (pol.age_band<18 and not p_parent)
    or (p_product='starter' and (pol.age_band<18 or 'cases'=any(pol.disabled)))
    or (p_product='club' and not p_agreed)
    or (p_product='ultra_pass_california_nights' and 'pass'=any(pol.disabled))
    then raise exception 'Approval unavailable'; end if;
  if coalesce((select revision from public.ultra_wallets where user_id=p_user),0)<>p_expected
    then raise exception 'Stale approval'; end if;
  insert into public.ultra_approvals(user_id,revision,request_id,product,parent_approved,renewal_agreed,policy)
    values(p_user,p_expected,p_request,p_product,p_parent,p_agreed,to_jsonb(pol)-'user_id') on conflict(user_id,request_id) do nothing;
  select * into strict a from public.ultra_approvals where user_id=p_user and request_id=p_request;
  if a.product<>p_product or a.revision<>p_expected or a.expires_at<=now() then raise exception 'Review again'; end if;
  return jsonb_build_object('approval',a.approval,'expires',floor(extract(epoch from a.expires_at)*1000));
end $$;

-- StoreKit Ask to Buy. Extend this account's unused, unexpired review once.
-- No product, approval terms or expiry can be supplied by the phone.
create or replace function public.ultra_pending(p_user uuid,p_approval uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.ultra_approvals;
begin
  perform pg_advisory_xact_lock(hashtextextended('wallet/'||p_user::text,0));
  update public.ultra_approvals x
    set pending_at=coalesce(pending_at,now()),expires_at=issued_at+interval '7 days'
    where user_id=p_user and approval=p_approval and expires_at>now()
      and not exists(select from public.ultra_apple_receipts r where r.approval=x.approval)
    returning * into a;
  if not found then raise exception 'Approval unavailable'; end if;
  return jsonb_build_object('approval',a.approval,'expires',floor(extract(epoch from a.expires_at)*1000));
end $$;

-- Only the authenticated Edge Function's service key can supply the computed
-- next ledger. Lock, attest source, consume and write journal + wallet together.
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
      and applied_at is null and verified_at<=now() and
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

revoke all on function public.ultra_save(uuid,bigint,jsonb), public.ultra_pending(uuid,uuid),
  public.ultra_authorize(uuid,bigint,text,text,boolean,boolean),
  public.ultra_apply(uuid,bigint,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.ultra_save(uuid,bigint,jsonb), public.ultra_pending(uuid,uuid),
  public.ultra_authorize(uuid,bigint,text,text,boolean,boolean),
  public.ultra_apply(uuid,bigint,jsonb,jsonb) to service_role;
