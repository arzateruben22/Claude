-- OC Ultra: every database setup file in order (0001 to 0012), for pasting once into the Supabase SQL Editor.
-- Made from migrations/ by: cat. Run it ONCE on a new project (a second full run stops at 0002, by design: the 333 limit refuses it). Edit the files in migrations/, not this.

-- ======== migrations/0001_oc_ultra_store.sql ========
-- OC Ultra store: accounts, purchases, entitlements, the launch waitlist and invite codes.
-- Run once in the Supabase SQL editor (or `supabase db push`). Safe to read top to bottom: tables, then row-level
-- security, then grants. Nothing here holds card data: Stripe's hosted page takes the card and keeps it.
--
-- Who can do what (row-level security is on for every table):
--   profiles      a player reads, creates and updates only their own row (the 13+ answer; never a birth date)
--   purchases     a player reads only their own rows; only the service role (the stripe-webhook function) writes
--   entitlements  a player reads only their own rows; only the service role writes
--   waitlist      anyone may add an email (and a ZIP and who referred them); nobody but the service role reads
--   invite_codes  the service role only
-- The service role bypasses row-level security by design; its key lives only in the Edge Functions' secrets.

-- ------------------------------------------------------------------------------------------- tables
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 24),
  is_13_plus   boolean not null default false,
  created_at   timestamptz not null default now()
);

create table if not exists public.purchases (
  id                     uuid primary key default gen_random_uuid(),
  user_id                uuid not null references auth.users (id) on delete cascade,
  sku                    text not null,
  stripe_session_id      text not null unique,          -- one row per Checkout Session: redelivered webhooks change nothing
  stripe_payment_intent  text,                          -- one-time payments: how a refund finds its purchase
  stripe_subscription_id text,                          -- the club: how a cancellation finds its purchase
  amount_cents           integer not null check (amount_cents >= 0),
  currency               text not null default 'usd',
  status                 text not null default 'paid' check (status in ('paid', 'refunded', 'ended')),
  roll_name              text check (roll_name is null or char_length(roll_name) between 1 and 24),  -- Founder Pack opt-in; the owner approves it
  created_at             timestamptz not null default now(),
  refunded_at            timestamptz
);
create index if not exists purchases_user_idx on public.purchases (user_id);
create index if not exists purchases_pi_idx on public.purchases (stripe_payment_intent) where stripe_payment_intent is not null;
create index if not exists purchases_sub_idx on public.purchases (stripe_subscription_id) where stripe_subscription_id is not null;

create table if not exists public.entitlements (
  user_id     uuid not null references auth.users (id) on delete cascade,
  entitlement text not null,                            -- an id from src/store/cosmetics.json
  sku         text not null,                            -- the purchase that granted it most recently
  granted_at  timestamptz not null default now(),
  revoked_at  timestamptz,                              -- set by a refund or the end of a subscription
  primary key (user_id, entitlement)
);

create table if not exists public.waitlist (
  email         text not null unique check (char_length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  zip           text check (zip is null or zip ~ '^\d{5}$'),
  referral_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 10),
  referred_by   text check (referred_by is null or referred_by ~ '^[0-9a-f]{10}$'),
  created_at    timestamptz not null default now()
);

create table if not exists public.invite_codes (
  code       text primary key check (code ~ '^[A-Z0-9-]{4,32}$'),
  max_uses   integer not null default 1 check (max_uses > 0),
  uses       integer not null default 0 check (uses >= 0 and uses <= max_uses),
  expires_at timestamptz
);

-- ------------------------------------------------------------------------------------------- row-level security
alter table public.profiles     enable row level security;
alter table public.purchases    enable row level security;
alter table public.entitlements enable row level security;
alter table public.waitlist     enable row level security;
alter table public.invite_codes enable row level security;

drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles for select to authenticated using ((select auth.uid()) = id);
drop policy if exists "profiles: create own" on public.profiles;
create policy "profiles: create own" on public.profiles for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "profiles: update own" on public.profiles;
create policy "profiles: update own" on public.profiles for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

drop policy if exists "purchases: read own" on public.purchases;
create policy "purchases: read own" on public.purchases for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "entitlements: read own" on public.entitlements;
create policy "entitlements: read own" on public.entitlements for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "waitlist: anyone may join" on public.waitlist;
create policy "waitlist: anyone may join" on public.waitlist for insert to anon, authenticated with check (true);

-- invite_codes: no policy at all, so only the service role reaches it

-- ------------------------------------------------------------------------------------------- grants
-- Belt and braces under the policies: the roles the page uses get only what they need, whatever the project's
-- default privileges are.
revoke all on public.profiles, public.purchases, public.entitlements, public.waitlist, public.invite_codes from anon, authenticated;
grant select, insert on public.profiles to authenticated;
grant update (id, display_name, is_13_plus) on public.profiles to authenticated;   -- an upsert sets every column it sends; the policy keeps id = you
grant select on public.purchases to authenticated;
grant select on public.entitlements to authenticated;
grant insert (email, zip, referred_by) on public.waitlist to anon, authenticated;
grant all on public.profiles, public.purchases, public.entitlements, public.waitlist, public.invite_codes to service_role;

-- ======== migrations/0002_founder_serials.sql ========
-- OC Ultra store, 0002: the OC Hypercar Founder Edition's serial numbers (PROJECT_OC_HYPERCAR.md §7 and §11).
-- Run after 0001, in the Supabase SQL editor (or `supabase db push`). Safe to run twice.
--
-- The rules this enforces:
--   * The server numbers each sale, never the device. Only the stripe-webhook function (the service role) calls
--     assign_serial, after the payment succeeds; players can't execute it, and can't write either table.
--   * One number per Checkout Session. A purchase row is unique per session (0001), and serials.purchase_id is
--     unique, so a retried webhook delivery, or the session's second success event, gets back the number it already
--     has. Concurrent deliveries queue on the sku's counter row (select ... for update), so a sku's numbers are
--     handed out one at a time and the counter has no gaps from races.
--   * Numbers start at 1 (No. 0001) and only go up. No. 0000 is reserved for owner-mode tests and can never be
--     issued (serial >= 1 everywhere).
--   * A refunded number is retired, never reissued: marking the purchase refunded retires its number (the trigger
--     below), the counter never goes back, and (sku, serial) is the primary key, so a number exists once. Deleting
--     an account keeps the ledger row (user and purchase set to null), so even then the number is never reissued.
--   * A refund never races the numbering: assign_serial locks the purchase row before it reads the status, so a
--     refund being written at the same moment either commits first (and assign_serial refuses: not paid) or waits
--     until the number is issued (and then retires it).
--   * One live number per player per sku: a second paid purchase by a player who already holds a live number (two
--     checkouts opened side by side both pass create-checkout's "already own" check) is refused, never numbered,
--     and the webhook refunds it in full.
--   * The plaque never shows a retired number: when a purchase is refunded, the player's entitlement rows for that
--     sku go back to their lowest live number, or to none.
--   * A player reads their own serial (on their entitlement rows, and in serials), and never writes it.

-- ------------------------------------------------------------------------------------------- purchases
-- 'refused': a founder purchase the store doesn't honour, refunded in full by the webhook (stripe-webhook):
--   * paid through a Checkout Session created after the founder window closed (it grants nothing), or
--   * a second OC Hypercar Founder Edition for a player who already holds a live number (assign_serial below; it
--     gets no number, and the player keeps the one they have).
alter table public.purchases drop constraint if exists purchases_status_check;
alter table public.purchases add constraint purchases_status_check check (status in ('paid', 'refunded', 'ended', 'refused'));

-- ------------------------------------------------------------------------------------------- tables
-- the number on the plaque, on each entitlement row the numbered sku granted (null for everything else)
alter table public.entitlements add column if not exists serial integer check (serial is null or serial >= 1);

-- one counter per numbered sku: `next` is the number the next sale gets
create table if not exists public.serial_counters (
  sku  text primary key,
  next integer not null default 1 check (next >= 1)
);
insert into public.serial_counters (sku, next) values ('hypercar-founder', 1) on conflict (sku) do nothing;

-- the ledger: every number ever issued, to whom, for which purchase, and whether it was retired
create table if not exists public.serials (
  sku         text not null references public.serial_counters (sku),
  serial      integer not null check (serial >= 1),
  purchase_id uuid unique references public.purchases (id) on delete set null,
  user_id     uuid references auth.users (id) on delete set null,
  issued_at   timestamptz not null default now(),
  retired_at  timestamptz,                               -- set when the purchase is refunded; never cleared
  primary key (sku, serial)
);
create index if not exists serials_user_idx on public.serials (user_id);

-- ------------------------------------------------------------------------------------------- functions
-- The webhook's one call (POST /rest/v1/rpc/assign_serial { p_purchase }): the purchase's number, issuing the next
-- one if it has none yet, written to the entitlement rows that purchase's sku granted. Idempotent per purchase.
-- Returns null when it refuses the purchase instead: a second one for a player who already holds a live number. The
-- purchase is then marked 'refused' (in the same transaction) and the webhook refunds it.
create or replace function public.assign_serial(p_purchase uuid) returns integer
language plpgsql set search_path = public, pg_temp as $$
declare
  v_user uuid; v_sku text; v_status text; v_serial integer;
begin
  -- the purchase row is locked first: a refund marking it refunded at this moment either committed before (and is
  -- seen here) or waits until this transaction ends (and its trigger then retires the number issued below)
  select user_id, sku, status into v_user, v_sku, v_status from public.purchases where id = p_purchase for update;
  if not found then raise exception 'assign_serial: no purchase %', p_purchase; end if;
  if v_status <> 'paid' then raise exception 'assign_serial: purchase % is %, not paid', p_purchase, v_status; end if;
  -- one sale at a time per sku: concurrent deliveries wait here, then see the number the first one issued
  perform 1 from public.serial_counters where sku = v_sku for update;
  if not found then raise exception 'assign_serial: % is not a numbered sku', v_sku; end if;
  select serial into v_serial from public.serials where purchase_id = p_purchase;
  if v_serial is null then
    -- one live number per player: a second purchase (two checkouts opened side by side) is refused, never numbered
    if exists (select 1 from public.serials where user_id = v_user and sku = v_sku and retired_at is null) then
      update public.purchases set status = 'refused' where id = p_purchase;
      return null;
    end if;
    update public.serial_counters set next = next + 1 where sku = v_sku returning next - 1 into v_serial;
    insert into public.serials (sku, serial, purchase_id, user_id) values (v_sku, v_serial, p_purchase, v_user);
  end if;
  update public.entitlements set serial = v_serial where user_id = v_user and sku = v_sku and revoked_at is null;
  return v_serial;
end $$;

-- a refund retires the purchase's number, whichever path marks it refunded, and the player's entitlement rows for
-- that sku go back to their lowest live number (or to none), so the plaque never shows a retired number
create or replace function public.retire_serial() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.status = 'refunded' and old.status is distinct from 'refunded'
     and exists (select 1 from public.serial_counters where sku = new.sku) then
    update public.serials set retired_at = coalesce(retired_at, now()) where purchase_id = new.id;
    update public.entitlements set serial = (
      select min(serial) from public.serials where user_id = new.user_id and sku = new.sku and retired_at is null
    ) where user_id = new.user_id and sku = new.sku;
  end if;
  return new;
end $$;
drop trigger if exists purchases_retire_serial on public.purchases;
create trigger purchases_retire_serial after update of status on public.purchases
  for each row execute function public.retire_serial();

-- ------------------------------------------------------------------------------------------- row-level security
alter table public.serial_counters enable row level security;
alter table public.serials         enable row level security;

drop policy if exists "serials: read own" on public.serials;
create policy "serials: read own" on public.serials for select to authenticated using ((select auth.uid()) = user_id);
-- serial_counters: no policy at all, so only the service role reaches it

-- ------------------------------------------------------------------------------------------- grants
-- Functions are executable by PUBLIC by default, and Supabase's default privileges grant new ones to the API roles:
-- take both away, so a player can never issue or retire a number.
revoke all on public.serial_counters, public.serials from anon, authenticated;
grant select on public.serials to authenticated;
grant all on public.serial_counters, public.serials to service_role;
revoke all on function public.assign_serial(uuid) from public, anon, authenticated;
grant execute on function public.assign_serial(uuid) to service_role;
revoke all on function public.retire_serial() from public, anon, authenticated;
-- entitlements.serial: 0001 grants players select only on entitlements, so they read their number and can't write it

-- ======== migrations/0003_ultra_accounts.sql ========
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

-- ======== migrations/0004_ultra_metrics.sql ========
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

-- ======== migrations/0005_ultra_showcase.sql ========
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

-- ======== migrations/0006_tempesta_legacy.sql ========
-- The Tempesta moved from the miles ladder to After Hours Cases on 2026-12-21 (PROJECT_OC_MONETIZATION.md rule 3b).
-- An account whose cloud save, as the server already held it when this migration ran, shows the car is recorded
-- here once: the server's own evidence that the account owned it before the change. ultra-wallet then grants the
-- Tempesta into that account's wallet before any case opens (server/supabase/functions/_shared/ultra.ts keepTempesta),
-- so a case never hands it over again. Saves written after this migration never add to the list.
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

-- ======== migrations/0007_cases_13.sql ========
-- Paid cases are 13+, the same as every other purchase (owner, 2026-12-21; replaces the 18+ of 2026-12-16).
-- The starter pack holds a case, so its approval no longer needs the adult band. Unchanged: US only; under 13 and
-- unknown ages (bands 0 and 1) are refused; ages 13-17 need the parent-or-guardian yes (p_parent), checked here and
-- not taken on the phone's word alone for the grant; accounts with 'cases' disabled (Belgium) cannot buy the starter.
-- Safe to run again: it only replaces the function.
create or replace function public.ultra_authorize(
  p_user uuid,p_expected bigint,p_request text,p_product text,p_parent boolean,p_agreed boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare a public.ultra_approvals; pol public.ultra_policy;
begin
  perform pg_advisory_xact_lock(hashtextextended('wallet/'||p_user::text,0));
  select * into pol from public.ultra_policy where user_id=p_user for share;
  if not found or pol.country<>'US' or pol.age_band<13 or 'checkout'=any(pol.disabled)
    or (pol.age_band<18 and not p_parent)
    or (p_product='starter' and 'cases'=any(pol.disabled))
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

-- ======== migrations/0008_founder_200.sql ========
-- OC Ultra store, 0008: 333 Founder Editions, ever (owner, 2026-12-21, "Yes 200 at that price then!", then "Well also make it 333
-- instead of 200"; the file keeps its first name).
-- The terms and the proof asked for: owner-refs/briefs/founder-200-2026-12-21.md. Run after 0007, in the Supabase SQL
-- editor (or `supabase db push`). Safe to run twice.
--
-- The rules this enforces:
--   * Never a 334th. The counter has a cap, and a check that it can't pass it; the ledger itself refuses a number over
--     333 for the Founder Edition; and the real run's cap can't be edited to anything but 333.
--   * A number is held before anyone pays. The checkout function takes a hold for the player before it opens Stripe's page
--     or lets the app open Apple's sheet: one hold a player (the primary key), for a set time. Numbers given out plus holds
--     never pass 333, so whoever pays on their page always gets a number, however late Stripe's word of it arrives.
--   * A hold with a payment page goes back only when Stripe says that page is closed. When its time is up and no word has
--     come, the number stays kept, and the functions ask Stripe (late_pages): expired gives it back, paid settles it.
--   * "Taken" and "held" are two answers: 'none_left' once 333 numbers are given out, 'all_held' while the rest are only
--     being paid for.
--   * Nobody sits on a number: ten payment pages in a day, or an hour and a half of unpaid ones, then tomorrow. A page that
--     never opened costs the player nothing.
--   * Everything about one run happens in turn: taking a hold and giving out a number both lock the run's counter row
--     first, and read the clock after they have it.
--   * One transaction settles a payment (settle_purchase): it checks the purchase is still paid, uses the hold, issues the
--     number and writes the grants, or none of that. It takes the place of 0002's assign_serial, which numbered after the
--     grants were written and knew no limit.
--   * A payment with no number left is refused (the web's is refunded in full by the webhook). Apple gives refunds
--     itself, so there the regular OC Hypercar is given at once instead, and the owner reads it in apple_no_number.
--   * A refunded number is retired, never sold again (0002's trigger, unchanged): "333 made" counts numbers issued.
--   * Test purchases (Stripe's test keys, Apple's sandbox) run through all of this in a run of their own,
--     'hypercar-founder:test', and never carry a number: the real 333 aren't touched, and the plaque reads TEST (or keeps
--     the real number of a player who has one: a test purchase changes nothing they already have).
--   * What a test purchase gave is marked `test`: it never stands in for the real thing, and clear_test_items() takes it all
--     back at go-live.
--   * founder_left() is the public count: one number, how many can still be bought now, and nothing else.
--   * A browser reaches none of it: no policy and no grant on the holds or the counters, and only the service role may
--     run the functions (founder_left aside).

-- ------------------------------------------------------------------------------------------- purchases
-- A purchase has one source, written once: a Stripe Checkout Session or an App Store transaction.
alter table public.purchases alter column stripe_session_id drop not null;
alter table public.purchases add column if not exists apple_transaction_id text;
alter table public.purchases add column if not exists test boolean not null default false;   -- Stripe's test keys or Apple's sandbox: never a number
alter table public.purchases add column if not exists asked_sku text;                        -- paid for this, but no number was left: `sku` is what was given instead (Apple only)
alter table public.purchases add column if not exists refused_why text;                      -- why a 'refused' purchase got nothing
alter table public.purchases add column if not exists settled_at timestamptz;                -- when settle_purchase wrote its grants
create unique index if not exists purchases_apple_key on public.purchases (apple_transaction_id);
alter table public.purchases drop constraint if exists purchases_one_source;
alter table public.purchases add constraint purchases_one_source check (num_nonnulls(stripe_session_id, apple_transaction_id) = 1);
-- 'window': paid through a checkout made after the item's sale ended; 'duplicate': the player already has a number;
-- 'none_left': no number was left for it; 'owned': the regular car, for a player who already has the car
alter table public.purchases drop constraint if exists purchases_refused_why_check;
alter table public.purchases add constraint purchases_refused_why_check
  check (refused_why is null or (status in ('refused', 'refunded') and refused_why in ('window', 'duplicate', 'none_left', 'owned')));

-- given by a test purchase. A live store looks past these (create-checkout, settle_purchase, the game)
alter table public.entitlements add column if not exists test boolean not null default false;

-- ------------------------------------------------------------------------------------------- the run of 333
alter table public.serial_counters add column if not exists cap integer;       -- how many are made, ever (null: no limit)
insert into public.serial_counters (sku, next, cap) values ('hypercar-founder', 1, 333), ('hypercar-founder:test', 1, 333)
  on conflict (sku) do nothing;
update public.serial_counters set cap = 333 where sku in ('hypercar-founder', 'hypercar-founder:test') and cap is null;
alter table public.serial_counters drop constraint if exists serial_counters_cap_check;
alter table public.serial_counters add constraint serial_counters_cap_check check (cap is null or (cap >= 1 and next <= cap + 1));
-- the real run is 333: a slip in the table editor can't make a 334th, or fewer (the test run's cap may be changed, to
-- rehearse the last one)
alter table public.serial_counters drop constraint if exists serial_counters_founder_333;
alter table public.serial_counters add constraint serial_counters_founder_333 check (sku <> 'hypercar-founder' or cap is not distinct from 333);
alter table public.serials drop constraint if exists serials_founder_333;
alter table public.serials add constraint serials_founder_333 check (sku <> 'hypercar-founder' or serial <= 333);

-- ------------------------------------------------------------------------------------------- holds
-- One row a player in each run: their one hold. It counts while expires_at is ahead, and for as long as `page` is set: a
-- page that isn't known to be closed may have been paid. A hold without a page that runs out needs nobody to sweep it: it
-- stops counting. The row stays for `tries` and `used`, so nobody can sit on a number by asking again all day.
create table if not exists public.serial_holds (
  sku        text not null references public.serial_counters (sku),
  user_id    uuid not null references auth.users (id) on delete cascade,
  hold       uuid not null,                              -- this hold, new every time one is taken
  channel    text not null check (channel in ('web', 'app')),
  page       text,                                       -- the Stripe Checkout Session it pays through, until that is known to be closed
  taken_at   timestamptz not null,
  expires_at timestamptz not null,
  opened_at  timestamptz,                                -- when its page (or Apple's sheet) opened; null: not yet, or counted in `used` already
  asked_at   timestamptz,                                -- when Stripe was last asked about a page whose time is up
  tries      integer not null check (tries >= 0),        -- payment pages opened since tries_from
  used       integer not null default 0 check (used >= 0), -- seconds of unpaid pages since tries_from
  tries_from timestamptz not null,
  primary key (sku, user_id)
);
create unique index if not exists serial_holds_hold on public.serial_holds (hold);
create unique index if not exists serial_holds_page on public.serial_holds (page);
create index if not exists serial_holds_live on public.serial_holds (sku, expires_at);

-- how long an unpaid page has kept a number from everybody else: at most the 31 minutes it is open
create or replace function public.unpaid_seconds(p_opened timestamptz, p_now timestamptz)
returns integer language sql immutable set search_path = '' as $$
  -- (greatest and least skip a null, so one with no page is answered first)
  select case when p_opened is null or p_now is null then 0 else greatest(0, least(1860, extract(epoch from p_now - p_opened)))::integer end
$$;

-- Take a hold for a player, before their payment page opens (create-checkout only). It answers one of:
--   { hold, expires_at }      theirs, new, for p_seconds from now
--   { page, live }            no new hold: they have a payment page from before that isn't known to be closed. The function
--                             asks Stripe about it, and comes back with p_dead_page once it is closed, so a player never
--                             has two pages that can be paid
--   { refused: 'none_left' }  the 333 are given out
--   { refused: 'all_held' }   not all given out, but every one that is left is held for somebody who is paying
--   { refused: 'owned' }      they already have a number
--   { refused: 'too_many' }   ten pages in a day, or an hour and a half of pages left unpaid
create or replace function public.take_hold(p_user uuid, p_sku text, p_channel text, p_seconds integer, p_dead_page text default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  c public.serial_counters; h public.serial_holds;
  v_now timestamptz; v_others integer; v_tries integer; v_used integer; v_from timestamptz; v_hold uuid := gen_random_uuid();
begin
  if p_user is null or p_channel is null or p_channel not in ('web', 'app') or p_seconds is null or p_seconds not between 1 and 7200
    then raise exception 'take_hold: bad request'; end if;
  -- one at a time in a run: everybody who wants the last one waits here, then sees what the one before left
  select * into c from public.serial_counters where sku = p_sku and cap is not null for update;
  if not found then raise exception 'take_hold: % is not a limited item', p_sku; end if;
  v_now := clock_timestamp();
  if exists (select 1 from public.serials where sku = p_sku and user_id = p_user and retired_at is null) then
    return jsonb_build_object('refused', 'owned');
  end if;
  -- (locked: hold_page writing the page of their other tab at this moment is either seen here, or waits and then finds its
  -- hold replaced, so that tab closes its page. Without the lock both pages could be paid)
  select * into h from public.serial_holds where sku = p_sku and user_id = p_user for update;
  if h.page is not null and h.page is distinct from p_dead_page then
    return jsonb_build_object('page', h.page, 'live', h.expires_at > v_now, 'expires_at', h.expires_at);
  end if;
  if h.page is not null then                               -- closed for good: whatever is answered below, it holds nothing now
    perform public.release_hold(null, h.page);
    select * into h from public.serial_holds where sku = p_sku and user_id = p_user;
  end if;
  if c.next > c.cap then return jsonb_build_object('refused', 'none_left'); end if;
  -- numbers given out, plus everybody else's holds, plus this one: never more than the run
  select count(*) into v_others from public.serial_holds
    where sku = p_sku and user_id <> p_user and (expires_at > v_now or page is not null);
  if (c.next - 1) + v_others + 1 > c.cap then return jsonb_build_object('refused', 'all_held'); end if;
  v_from := h.tries_from; v_tries := coalesce(h.tries, 0); v_used := coalesce(h.used, 0) + public.unpaid_seconds(h.opened_at, v_now);
  if v_from is null or v_from <= v_now - interval '24 hours' then v_from := v_now; v_tries := 0; v_used := 0; end if;
  if v_tries >= 10 or v_used >= 5400 then return jsonb_build_object('refused', 'too_many'); end if;
  -- (a web hold is a try once its page has opened: hold_page. The app has no page to wait for: Apple's sheet opens next)
  insert into public.serial_holds (sku, user_id, hold, channel, page, taken_at, expires_at, opened_at, asked_at, tries, used, tries_from)
    values (p_sku, p_user, v_hold, p_channel, null, v_now, v_now + make_interval(secs => p_seconds),
      case when p_channel = 'app' then v_now end, null, v_tries + case when p_channel = 'app' then 1 else 0 end, v_used, v_from)
  on conflict (sku, user_id) do update set hold = excluded.hold, channel = excluded.channel, page = null,
    taken_at = excluded.taken_at, expires_at = excluded.expires_at, opened_at = excluded.opened_at, asked_at = null,
    tries = excluded.tries, used = excluded.used, tries_from = excluded.tries_from;
  return jsonb_build_object('hold', v_hold, 'expires_at', v_now + make_interval(secs => p_seconds));
end $$;

-- Write the payment page on the hold it was opened for, and count it. False when that hold is no longer this player's
-- current one or has run out: the function then closes the page it just made.
create or replace function public.hold_page(p_hold uuid, p_page text)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.serial_holds set page = p_page, opened_at = clock_timestamp(), tries = tries + 1
    where hold = p_hold and page is null and channel = 'web' and expires_at > clock_timestamp();
  return found;
end $$;

-- Give a hold back early, by itself or by its page: the page couldn't be opened, or it is closed for good (Stripe says it
-- expired; Apple says the player cancelled). Only for a page nobody can pay on any more.
create or replace function public.release_hold(p_hold uuid default null, p_page text default null)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.serial_holds set expires_at = least(expires_at, clock_timestamp()), page = null, asked_at = null,
      used = used + public.unpaid_seconds(opened_at, clock_timestamp()), opened_at = null
    where (p_hold is not null and hold = p_hold) or (p_page is not null and page = p_page);
  return found;
end $$;

-- The payment pages whose time is up and that Stripe has said nothing about: the functions ask Stripe about each, then
-- release or settle it. A page is handed out once a minute at most, so a silent Stripe isn't asked again by every visitor.
create or replace function public.late_pages(p_sku text, p_most integer default 10)
returns jsonb language sql set search_path = '' as $$
  with late as (
    select sku, user_id from public.serial_holds
    where sku = p_sku and page is not null and expires_at <= clock_timestamp()
      and (asked_at is null or asked_at <= clock_timestamp() - interval '1 minute')
    order by asked_at nulls first, expires_at limit least(greatest(p_most, 1), 20) for update skip locked
  ), asked as (
    update public.serial_holds h set asked_at = clock_timestamp() from late l where h.sku = l.sku and h.user_id = l.user_id returning h.page
  )
  select coalesce(jsonb_agg(page), '[]'::jsonb) from asked
$$;

-- How many can be bought right now: the run, less the numbers given out, less the holds that count. Anybody may read it
-- (it is the store card's "37 of 333 left"); it takes nothing in, changes nothing, and says nothing about who.
create or replace function public.founder_left()
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, c.cap - (c.next - 1) - (select count(*) from public.serial_holds h where h.sku = c.sku and (h.expires_at > now() or h.page is not null))::integer)
  from public.serial_counters c where c.sku = 'hypercar-founder'
$$;
-- ...and for create-checkout: that count, whether every number is given out (0 left can also mean all held), and how many
-- pages Stripe should be asked about
create or replace function public.founder_count()
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('left', public.founder_left(), 'sold_out', c.next > c.cap,
    'late', (select count(*) from public.serial_holds h where h.sku = c.sku and h.page is not null and h.expires_at <= now()))
  from public.serial_counters c where c.sku = 'hypercar-founder'
$$;

-- ------------------------------------------------------------------------------------------- settling a payment
-- Write what a purchase gives. A test purchase changes nothing a player already has: a real number stays on its plaque.
-- p_missing: only what isn't there now (a redelivery).
create or replace function public.give_items(p_user uuid, p_sku text, p_grants text[], p_test boolean, p_serial integer default null, p_missing boolean default false)
returns void language sql set search_path = '' as $$
  insert into public.entitlements as e (user_id, entitlement, sku, granted_at, revoked_at, serial, test)
    select p_user, g.id, p_sku, clock_timestamp(), null, p_serial, p_test from unnest(p_grants) as g (id)
  on conflict (user_id, entitlement) do update set sku = excluded.sku, granted_at = excluded.granted_at, revoked_at = null, serial = excluded.serial, test = excluded.test
    where e.revoked_at is not null or not (p_test or p_missing)
$$;

-- Take back what a refunded (or ended) purchase gave, except what another purchase of the player's, still paid for, gives
-- too. One at a time with settle_purchase for the same player, so a payment settling at this moment is either seen here or
-- writes its items after. p_catalog: { sku: { grants: [...], settled: true for an item settle_purchase gives } }; one of
-- those covers nothing until it is settled (it may still be refused). A test purchase never covers a real one's items.
create or replace function public.take_back(p_purchase uuid, p_grants text[], p_catalog jsonb)
returns integer language plpgsql set search_path = '' as $$
declare p public.purchases; n integer;
begin
  select * into p from public.purchases where id = p_purchase;
  if not found then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('store/' || p.user_id::text, 0));
  update public.entitlements e set revoked_at = clock_timestamp()
    where e.user_id = p.user_id and e.entitlement = any (p_grants) and e.revoked_at is null
      and not exists (select 1 from public.purchases q where q.user_id = p.user_id and q.id <> p.id and q.status = 'paid'
        and (p.test or not q.test) and p_catalog -> q.sku -> 'grants' ? e.entitlement
        and (q.settled_at is not null or not coalesce((p_catalog -> q.sku ->> 'settled')::boolean, false)));
  get diagnostics n = row_count;
  return n;
end $$;

-- The one call that turns a paid OC Hypercar purchase into items (stripe-webhook, and Apple's receipts and
-- notifications). p_grants: what the server's catalog says the sku grants. p_instead_sku and p_instead: what to give
-- when no number is left and the money can't be sent back from here (Apple); without them the purchase is refused.
-- It answers { status: 'paid', serial, instead }, or { status: 'refused', why, serial }, or { status } for a purchase that
-- is refunded or ended already. A retried delivery gets the same answer and nothing is given twice; an item of a purchase
-- that is still paid for, gone missing since, is put back.
create or replace function public.settle_purchase(p_purchase uuid, p_grants text[], p_instead_sku text default null, p_instead text[] default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  p public.purchases; c public.serial_counters;
  v_run text; v_now timestamptz; v_mine boolean; v_others integer; v_serial integer;
begin
  -- the purchase row is locked first: a refund marking it refunded at this moment either committed before (and is seen
  -- here) or waits until this transaction ends (and its trigger then retires the number issued below)
  select * into p from public.purchases where id = p_purchase for update;
  if not found then raise exception 'settle_purchase: no purchase %', p_purchase; end if;
  if p.status <> 'paid' then
    if p.refused_why = 'duplicate' and not p.test then
      select min(serial) into v_serial from public.serials where sku = p.sku and user_id = p.user_id and retired_at is null;
    end if;
    return jsonb_build_object('status', p.status, 'why', p.refused_why, 'serial', v_serial);
  end if;
  -- two payments by one player settle one after the other, and never while a refund takes items back
  perform pg_advisory_xact_lock(hashtextextended('store/' || p.user_id::text, 0));
  if p.settled_at is not null then
    select serial into v_serial from public.serials where purchase_id = p.id;
    perform public.give_items(p.user_id, p.sku, case when p.asked_sku is null then p_grants else coalesce(p_instead, '{}') end, p.test, case when not p.test then v_serial end, true);
    return jsonb_build_object('status', 'paid', 'serial', case when not p.test then v_serial end, 'instead', p.asked_sku is not null);
  end if;

  if not exists (select 1 from public.serial_counters where sku = p.sku) then
    -- no number on it (the regular OC Hypercar). Paid twice, or paid after the Founder Edition from a page left open: a
    -- player who already has everything it gives is refused, as the checkout would have (a real payment looks past test items)
    if not exists (select 1 from unnest(p_grants) as g (id) where not exists (
      select 1 from public.entitlements e where e.user_id = p.user_id and e.entitlement = g.id and e.revoked_at is null and (p.test or not e.test))) then
      update public.purchases set status = 'refused', refused_why = 'owned' where id = p.id;
      return jsonb_build_object('status', 'refused', 'why', 'owned');
    end if;
  else
    v_run := p.sku || case when p.test then ':test' else '' end;
    select * into c from public.serial_counters where sku = v_run for update;
    if not found then raise exception 'settle_purchase: no run %', v_run; end if;
    v_now := clock_timestamp();
    v_mine := exists (select 1 from public.serial_holds where sku = v_run and user_id = p.user_id and (expires_at > v_now or page is not null));
    -- whatever comes next, this player has paid: their hold is used up, and its time isn't counted against them
    update public.serial_holds set expires_at = least(expires_at, v_now), page = null, opened_at = null, asked_at = null where sku = v_run and user_id = p.user_id;
    -- one live number a player: a second payment is refused, never numbered
    select min(serial) into v_serial from public.serials where sku = v_run and user_id = p.user_id and retired_at is null;
    if v_serial is not null then
      update public.purchases set status = 'refused', refused_why = 'duplicate' where id = p.id;
      return jsonb_build_object('status', 'refused', 'why', 'duplicate', 'serial', case when not p.test then v_serial end);
    end if;
    -- their own hold is a number kept for them. Without one (Apple's sheet stayed open past it) there must be a number that
    -- nobody else is holding
    select count(*) into v_others from public.serial_holds where sku = v_run and user_id <> p.user_id and (expires_at > v_now or page is not null);
    if c.cap is not null and (c.next > c.cap or (not v_mine and (c.next - 1) + v_others + 1 > c.cap)) then
      if p_instead_sku is null then
        update public.purchases set status = 'refused', refused_why = 'none_left' where id = p.id;
        return jsonb_build_object('status', 'refused', 'why', 'none_left');
      end if;
      -- Apple: the purchase becomes one of p_instead_sku, so a refund takes back exactly what it gave
      update public.purchases set sku = p_instead_sku, asked_sku = p.sku, settled_at = v_now where id = p.id;
      perform public.give_items(p.user_id, p_instead_sku, p_instead, p.test);
      return jsonb_build_object('status', 'paid', 'serial', null, 'instead', true);
    end if;
    update public.serial_counters set next = next + 1 where sku = v_run returning next - 1 into v_serial;
    insert into public.serials (sku, serial, purchase_id, user_id) values (v_run, v_serial, p.id, p.user_id);
    if p.test then v_serial := null; end if;                -- a test purchase is counted in the test run and carries no number
  end if;

  perform public.give_items(p.user_id, p.sku, p_grants, p.test, v_serial);
  update public.purchases set settled_at = clock_timestamp() where id = p.id;
  return jsonb_build_object('status', 'paid', 'serial', v_serial, 'instead', false);
end $$;

-- 0002's numbering knew no limit and no holds: settle_purchase is the only way to a number now
drop function if exists public.assign_serial(uuid);

-- ------------------------------------------------------------------------------------------- the owner's records
-- A payment through Apple for an account that no longer exists: there is nobody to give anything to, and Apple gives
-- refunds itself, so it is written here, with nothing about who.
create table if not exists public.apple_no_account (
  apple_transaction_id text primary key,
  sku          text not null,
  amount_cents integer not null,
  currency     text not null,
  test         boolean not null,
  paid_at      timestamptz not null default now(),
  refunded_at  timestamptz
);
-- Payments through Apple that got no number, newest first: who, how much, what they were given, and whether Apple has
-- refunded it. Apple decides those refunds; the player is shown how to ask (the store's own words).
create or replace view public.apple_no_number with (security_invoker = true) as
select created_at as paid_at, user_id as player, apple_transaction_id, amount_cents, currency,
  case when asked_sku is not null then 'no number was left: given the regular OC Hypercar' else 'already had a number: given nothing new' end as what_happened,
  status = 'refunded' as refunded_by_apple, refunded_at, test
from public.purchases
where apple_transaction_id is not null and (asked_sku is not null or refused_why = 'duplicate')
union all
select paid_at, null, apple_transaction_id, amount_cents, currency, 'the account was deleted before Apple''s word arrived: given nothing', refunded_at is not null, refunded_at, test
from public.apple_no_account
order by 1 desc;

-- The run at a glance (select * from founder_watch). `look` is true when many numbers are held and few of the pages opened
-- in the last day were paid: somebody may be blocking the run with accounts that never pay (server/README.md, step 10).
create or replace view public.founder_watch with (security_invoker = true) as
select *, held >= 30 and pages_24h > 5 * (paid_24h + 1) as look from (
  select c.cap as made, c.next - 1 as given_out,
    (select count(*) from public.serials s where s.sku = c.sku and s.retired_at is not null) as retired,
    (select count(*) from public.serial_holds h where h.sku = c.sku and (h.expires_at > now() or h.page is not null)) as held,
    (select count(*) from public.serial_holds h where h.sku = c.sku and h.expires_at <= now() and h.page is not null) as waiting_for_stripe,
    public.founder_left() as left_now,
    (select coalesce(sum(h.tries), 0) from public.serial_holds h where h.sku = c.sku and h.tries_from > now() - interval '24 hours') as pages_24h,
    (select count(*) from public.serials s where s.sku = c.sku and s.issued_at > now() - interval '24 hours') as paid_24h
  from public.serial_counters c where c.sku = 'hypercar-founder') w;

-- Go-live (server/README.md, step 10): take back everything test purchases gave, Stripe's and Apple's sandbox's alike. Safe
-- to run again at any time: a sandbox purchase can still arrive later. Real purchases and their items are left alone.
create or replace function public.clear_test_items()
returns jsonb language plpgsql set search_path = '' as $$
declare n integer; m integer;
begin
  update public.purchases set status = 'refunded', refunded_at = clock_timestamp() where test and status = 'paid';
  get diagnostics n = row_count;
  update public.entitlements set revoked_at = clock_timestamp() where test and revoked_at is null;
  get diagnostics m = row_count;
  return jsonb_build_object('purchases', n, 'items', m);
end $$;

-- ------------------------------------------------------------------------------------------- row-level security and grants
-- Supabase's default privileges grant new tables, views and functions to the API roles: take it all away, then give the
-- service role what the functions use and everybody the count. (clear_test_items is the owner's, from the SQL editor.)
alter table public.serial_holds enable row level security;          -- no policy at all, so only the service role reaches it
alter table public.apple_no_account enable row level security;
revoke all on public.serial_holds, public.apple_no_account, public.apple_no_number, public.founder_watch from public, anon, authenticated;
grant all on public.serial_holds, public.apple_no_account to service_role;
grant select on public.apple_no_number, public.founder_watch to service_role;
revoke all on function public.take_hold(uuid, text, text, integer, text), public.hold_page(uuid, text), public.release_hold(uuid, text),
  public.unpaid_seconds(timestamptz, timestamptz), public.late_pages(text, integer), public.founder_count(), public.give_items(uuid, text, text[], boolean, integer, boolean),
  public.take_back(uuid, text[], jsonb), public.clear_test_items(),
  public.settle_purchase(uuid, text[], text, text[]), public.founder_left() from public, anon, authenticated;
grant execute on function public.take_hold(uuid, text, text, integer, text), public.hold_page(uuid, text), public.release_hold(uuid, text),
  public.unpaid_seconds(timestamptz, timestamptz), public.late_pages(text, integer), public.founder_count(), public.give_items(uuid, text, text[], boolean, integer, boolean),
  public.take_back(uuid, text[], jsonb), public.settle_purchase(uuid, text[], text, text[]) to service_role;
revoke all on function public.clear_test_items() from service_role;
grant execute on function public.founder_left() to anon, authenticated, service_role;

-- ======== migrations/0009_ultra_graphics.sql ========
-- OC Ultra store, 0009: the Founder Edition includes Ultra graphics (owner, 2026-12-21, "that's a free add on").
-- The terms: owner-refs/briefs/ultra-graphics-addon-2026-12-21.md. Run after 0008, in the Supabase SQL editor (or
-- `supabase db push`). Safe to run twice.
--
-- From now on the catalog's grants do it: the Founder Edition's list holds 'graphics-ultra', so settle_purchase gives it
-- and a refund takes it back unless the player also bought the add-on by itself. This gives it to the founders from before:
-- everybody whose plaque is live now. A founder who has it already (bought by itself) keeps their own row as it is;
-- what a test purchase gave stays marked `test`, and never stands in for a real founder's.
insert into public.entitlements as e (user_id, entitlement, sku, granted_at, revoked_at, serial, test)
  select p.user_id, 'graphics-ultra', p.sku, clock_timestamp(), null, p.serial, p.test
  from public.entitlements p where p.entitlement = 'plaque-founder-edition' and p.revoked_at is null
on conflict (user_id, entitlement) do update set sku = excluded.sku, granted_at = excluded.granted_at, revoked_at = null, serial = excluded.serial, test = excluded.test
  where e.revoked_at is not null or (e.test and not excluded.test);

-- ======== migrations/0011_rooms.sql ========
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

-- ======== migrations/0012_found_gems.sql ========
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
