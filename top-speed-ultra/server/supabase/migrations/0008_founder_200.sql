-- OC Ultra store, 0008: 333 Founder Editions, ever (owner, 2026-12-21, "Yes 200 at that price then!", then "Well also make it 333
-- instead of 200"; the file keeps its first name).
-- The terms and the proof asked for: owner-refs/briefs/founder-200-2026-12-21.md. Run after 0007, in the Supabase SQL
-- editor (or `supabase db push`). Safe to run twice.
--
-- The rules this enforces:
--   * Never a 334th. The counter has a cap, and a check that it can't pass it; the ledger itself refuses a number over
--     333 for the Founder Edition; and the real run's cap can't be edited to anything but 333.
--   * A number is held before anyone pays. The checkout function takes a hold for the player before it opens Stripe's page
--     or lets the app open Apple's sheet: one hold a player (the primary key), for a set time, then it goes back by
--     itself. Numbers given out plus live holds never pass 333, so whoever pays inside their hold always gets a number.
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
-- 'none_left': all 333 were taken; 'owned': the regular car, for a player who already has the car
alter table public.purchases drop constraint if exists purchases_refused_why_check;
alter table public.purchases add constraint purchases_refused_why_check
  check (refused_why is null or (status in ('refused', 'refunded') and refused_why in ('window', 'duplicate', 'none_left', 'owned')));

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
-- One row a player in each run: their one hold, live while expires_at is ahead. A hold that runs out needs nobody to
-- sweep it: it stops counting. The row stays for `tries`, so nobody can sit on a number by asking again all day.
create table if not exists public.serial_holds (
  sku        text not null references public.serial_counters (sku),
  user_id    uuid not null references auth.users (id) on delete cascade,
  hold       uuid not null,                              -- this hold, new every time one is taken
  channel    text not null check (channel in ('web', 'app')),
  page       text,                                       -- the Stripe Checkout Session it pays through, until that is known to be closed
  taken_at   timestamptz not null,
  expires_at timestamptz not null,
  tries      integer not null check (tries >= 1),        -- holds taken since tries_from
  tries_from timestamptz not null,
  primary key (sku, user_id)
);
create unique index if not exists serial_holds_hold on public.serial_holds (hold);
create unique index if not exists serial_holds_page on public.serial_holds (page);
create index if not exists serial_holds_live on public.serial_holds (sku, expires_at);

-- Take a hold for a player, before their payment page opens (create-checkout only). It answers one of:
--   { hold, expires_at }      theirs, new, for p_seconds from now
--   { page, live }            no new hold: they have a payment page from before that isn't known to be closed. The function
--                             asks Stripe about it, and comes back with p_dead_page once it is closed, so a player never
--                             has two pages that can be paid
--   { refused: 'none_left' }  the 333 are given out or held by others
--   { refused: 'owned' }      they already have a number
--   { refused: 'too_many' }   ten holds in a day
create or replace function public.take_hold(p_user uuid, p_sku text, p_channel text, p_seconds integer, p_dead_page text default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  c public.serial_counters; h public.serial_holds;
  v_now timestamptz; v_others integer; v_tries integer; v_from timestamptz; v_hold uuid := gen_random_uuid();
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
  -- numbers given out, plus everybody else's live holds, plus this one: never more than the run
  select count(*) into v_others from public.serial_holds where sku = p_sku and user_id <> p_user and expires_at > v_now;
  if (c.next - 1) + v_others + 1 > c.cap then return jsonb_build_object('refused', 'none_left'); end if;
  v_from := h.tries_from; v_tries := coalesce(h.tries, 0);
  if v_from is null or v_from <= v_now - interval '24 hours' then v_from := v_now; v_tries := 0; end if;
  if v_tries >= 10 then return jsonb_build_object('refused', 'too_many'); end if;
  insert into public.serial_holds (sku, user_id, hold, channel, page, taken_at, expires_at, tries, tries_from)
    values (p_sku, p_user, v_hold, p_channel, null, v_now, v_now + make_interval(secs => p_seconds), v_tries + 1, v_from)
  on conflict (sku, user_id) do update set hold = excluded.hold, channel = excluded.channel, page = null,
    taken_at = excluded.taken_at, expires_at = excluded.expires_at, tries = excluded.tries, tries_from = excluded.tries_from;
  return jsonb_build_object('hold', v_hold, 'expires_at', v_now + make_interval(secs => p_seconds));
end $$;

-- Write the payment page on the hold it was opened for. False when that hold is no longer this player's current one or has
-- run out: the function then closes the page it just made.
create or replace function public.hold_page(p_hold uuid, p_page text)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.serial_holds set page = p_page
    where hold = p_hold and page is null and channel = 'web' and expires_at > clock_timestamp();
  return found;
end $$;

-- Give a hold back early, by itself or by its page: the page couldn't be opened, or it is closed for good (Stripe says it
-- expired; Apple says the player cancelled). Only for a page nobody can pay on any more.
create or replace function public.release_hold(p_hold uuid default null, p_page text default null)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.serial_holds set expires_at = least(expires_at, clock_timestamp()), page = null
    where (p_hold is not null and hold = p_hold) or (p_page is not null and page = p_page);
  return found;
end $$;

-- How many can be bought right now: the run, less the numbers given out, less the holds that are live. Anybody may read it
-- (it is the store card's "37 of 333 left"); it takes nothing in, changes nothing, and says nothing about who.
create or replace function public.founder_left()
returns integer language sql stable security definer set search_path = '' as $$
  select greatest(0, c.cap - (c.next - 1) - (select count(*) from public.serial_holds h where h.sku = c.sku and h.expires_at > now())::integer)
  from public.serial_counters c where c.sku = 'hypercar-founder'
$$;

-- ------------------------------------------------------------------------------------------- settling a payment
-- The one call that turns a paid OC Hypercar purchase into items (stripe-webhook, and Apple's receipts and
-- notifications). p_grants: what the server's catalog says the sku grants. p_instead_sku and p_instead: what to give
-- when no number is left and the money can't be sent back from here (Apple); without them the purchase is refused.
-- It answers { status: 'paid', serial, instead }, or { status: 'refused', why, serial }, or { status } for a purchase that
-- is refunded or ended already. A retried delivery gets the same answer and nothing is given twice.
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
  if p.settled_at is not null then
    select serial into v_serial from public.serials where purchase_id = p.id;
    return jsonb_build_object('status', 'paid', 'serial', case when not p.test then v_serial end, 'instead', p.asked_sku is not null);
  end if;
  -- two payments by one player settle one after the other
  perform pg_advisory_xact_lock(hashtextextended('store/' || p.user_id::text, 0));

  if not exists (select 1 from public.serial_counters where sku = p.sku) then
    -- no number on it (the regular OC Hypercar). Paid twice, or paid after the Founder Edition from a page left open: a
    -- player who already has everything it gives is refused, as the checkout would have
    if not exists (select 1 from unnest(p_grants) as g (id) where not exists (
      select 1 from public.entitlements e where e.user_id = p.user_id and e.entitlement = g.id and e.revoked_at is null)) then
      update public.purchases set status = 'refused', refused_why = 'owned' where id = p.id;
      return jsonb_build_object('status', 'refused', 'why', 'owned');
    end if;
  else
    v_run := p.sku || case when p.test then ':test' else '' end;
    select * into c from public.serial_counters where sku = v_run for update;
    if not found then raise exception 'settle_purchase: no run %', v_run; end if;
    v_now := clock_timestamp();
    v_mine := exists (select 1 from public.serial_holds where sku = v_run and user_id = p.user_id and expires_at > v_now);
    -- whatever comes next, this player has paid: their hold is used up
    update public.serial_holds set expires_at = least(expires_at, v_now), page = null where sku = v_run and user_id = p.user_id;
    -- one live number a player: a second payment is refused, never numbered
    select min(serial) into v_serial from public.serials where sku = v_run and user_id = p.user_id and retired_at is null;
    if v_serial is not null then
      update public.purchases set status = 'refused', refused_why = 'duplicate' where id = p.id;
      return jsonb_build_object('status', 'refused', 'why', 'duplicate', 'serial', case when not p.test then v_serial end);
    end if;
    -- their own hold is a number kept for them. Without one (it ran out before the payment got here) there must be a
    -- number that nobody else is holding
    select count(*) into v_others from public.serial_holds where sku = v_run and user_id <> p.user_id and expires_at > v_now;
    if c.cap is not null and (c.next > c.cap or (not v_mine and (c.next - 1) + v_others + 1 > c.cap)) then
      if p_instead_sku is null then
        update public.purchases set status = 'refused', refused_why = 'none_left' where id = p.id;
        return jsonb_build_object('status', 'refused', 'why', 'none_left');
      end if;
      -- Apple: the purchase becomes one of p_instead_sku, so a refund takes back exactly what it gave
      update public.purchases set sku = p_instead_sku, asked_sku = p.sku, settled_at = v_now where id = p.id;
      insert into public.entitlements as e (user_id, entitlement, sku, granted_at, revoked_at)
        select p.user_id, g.id, p_instead_sku, v_now, null from unnest(p_instead) as g (id)
      on conflict (user_id, entitlement) do update set sku = excluded.sku, granted_at = excluded.granted_at, revoked_at = null
        where not p.test or e.revoked_at is not null;
      return jsonb_build_object('status', 'paid', 'serial', null, 'instead', true);
    end if;
    update public.serial_counters set next = next + 1 where sku = v_run returning next - 1 into v_serial;
    insert into public.serials (sku, serial, purchase_id, user_id) values (v_run, v_serial, p.id, p.user_id);
    if p.test then v_serial := null; end if;                -- a test purchase is counted in the test run and carries no number
  end if;

  -- (a test purchase changes nothing a player already has: a real number stays on its plaque)
  insert into public.entitlements as e (user_id, entitlement, sku, granted_at, revoked_at, serial)
    select p.user_id, g.id, p.sku, clock_timestamp(), null, v_serial from unnest(p_grants) as g (id)
  on conflict (user_id, entitlement) do update set sku = excluded.sku, granted_at = excluded.granted_at, revoked_at = null, serial = excluded.serial
    where not p.test or e.revoked_at is not null;
  update public.purchases set settled_at = clock_timestamp() where id = p.id;
  return jsonb_build_object('status', 'paid', 'serial', v_serial, 'instead', false);
end $$;

-- 0002's numbering knew no limit and no holds: settle_purchase is the only way to a number now
drop function if exists public.assign_serial(uuid);

-- ------------------------------------------------------------------------------------------- the owner's record
-- Payments through Apple that got no number, newest first: who, how much, what they were given, and whether Apple has
-- refunded it. Apple decides those refunds; the player is shown how to ask (the store's own words).
create or replace view public.apple_no_number with (security_invoker = true) as
select created_at as paid_at, user_id as player, apple_transaction_id, amount_cents, currency,
  case when asked_sku is not null then 'all 333 were taken: given the regular OC Hypercar' else 'already had a number: given nothing new' end as what_happened,
  status = 'refunded' as refunded_by_apple, refunded_at, test
from public.purchases
where apple_transaction_id is not null and (asked_sku is not null or refused_why = 'duplicate')
order by created_at desc;

-- ------------------------------------------------------------------------------------------- row-level security and grants
-- Supabase's default privileges grant new tables, views and functions to the API roles: take it all away, then give the
-- service role what the functions use and everybody the count.
alter table public.serial_holds enable row level security;          -- no policy at all, so only the service role reaches it
revoke all on public.serial_holds, public.apple_no_number from public, anon, authenticated;
grant all on public.serial_holds to service_role;
grant select on public.apple_no_number to service_role;
revoke all on function public.take_hold(uuid, text, text, integer, text), public.hold_page(uuid, text), public.release_hold(uuid, text),
  public.settle_purchase(uuid, text[], text, text[]), public.founder_left() from public, anon, authenticated;
grant execute on function public.take_hold(uuid, text, text, integer, text), public.hold_page(uuid, text), public.release_hold(uuid, text),
  public.settle_purchase(uuid, text[], text, text[]) to service_role;
grant execute on function public.founder_left() to anon, authenticated, service_role;
