-- Lumevina — the database. Safe to run again: every statement checks first
-- (create … if not exists, drop policy/trigger if exists then create, add column if not exists),
-- so running the whole file on an existing project only adds what's new.
-- Lumevina — Supabase (Postgres) schema
-- One shared source of truth for what the site currently keeps in each
-- visitor's browser: clients, bookings, and the Glow Rewards ledger.
-- Apply with:  supabase db push   (see server/README.md)

create extension if not exists btree_gist;

-- ── Clients ─────────────────────────────────────────────────────────
-- One row per person. Auth is Supabase magic-link email auth; this
-- table extends auth.users with spa-specific fields.
create table if not exists clients (
  id uuid primary key references auth.users (id) on delete cascade,
  email text unique not null,
  name text,
  birth_month int check (birth_month between 0 and 11),
  birthday_claimed_year int,
  ref_code text unique not null,
  referred_by text,                -- another client's ref_code, set once
  referral_credited boolean not null default false,
  last_visit date,
  created_at timestamptz not null default now()
);

-- ── Bookings ────────────────────────────────────────────────────────
-- Times mirror the site's grid: minutes from midnight, 30-minute cells,
-- Tue–Sat 08:00–18:00 with lunch 12:00–12:30 enforced in the API layer
-- (closed Sundays and Mondays, except the extra Mondays in site_settings).
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients (id) on delete set null,
  guest_name text,                 -- who booked (signed in or not)
  guest_email text,                -- their email: contacts, points and reminders key on it
  phone text,
  sms_ok boolean not null default false,   -- reminders by text, if they said yes
  note text,                       -- from the client when booking, or Evelyn's when she books for them
  manage_token text unique not null default replace(gen_random_uuid()::text, '-', ''),  -- the link in their emails: cancel, move
  consent jsonb,                   -- { signature, signedAt } from the booking form
  date date not null,
  start_min int not null check (start_min between 0 and 1439),  -- her hours, plus after-hours visits
  dur_min int not null check (dur_min > 0),   -- her real minutes (Dec 11 2026), not half hours
  services jsonb not null,         -- ["brazilian-wax", "lumevina-custom-facial"]
  total_cents int not null,
  deposit_cents int not null,      -- 50% of total (after any flash discount)
  paid_cents int,                  -- what was actually charged (after points)
  points_redeemed int not null default 0,
  points_earned int not null default 0,  -- set by stripe-webhook; handed back on cancel
  prev_last_visit date,            -- the client's last_visit before this booking
  referral_code text,              -- a friend's code: $15 off this first visit
  flash boolean not null default false,
  source text not null default 'web'  -- 'web' | 'app' | 'admin' — powers the
    check (source in ('web', 'app', 'admin')),  -- app-vs-web split in the
                                     -- owner dashboard; captured from booking #1
  stripe_payment_intent text,
  stripe_session text,             -- the Stripe page that took the deposit or saved the card
  stripe_customer text,            -- the card on file: Evelyn charges the visit, a tip or a fee to it
  payment_method text,
  card_label text,                 -- "Visa •••• 4242"
  membership_id uuid,              -- a membership facial: the credit it used (memberships)
  gift_code text,                  -- a gift certificate applied when booking
  gift_applied_cents int not null default 0,
  credit_applied_cents int not null default 0,  -- a deposit carried over from a booking cancelled in time
  first_bonus boolean not null default false,   -- earned the 100 points for a first booking here
  google_event_id text,            -- the event in her Google Calendar (GlossGenius reads it)
  status text not null default 'pending'
    check (status in ('pending', 'held', 'completed', 'cancelled', 'no_show')),
  cancelled_at timestamptz,
  cancel_kind text check (cancel_kind in ('in_time', 'late', 'evelyn')),
  -- checkout at the visit (functions/studio-book → checkout)
  checkout jsonb,                  -- { services, products, discounts, method, receipt }
  balance_paid_cents int,          -- paid at the visit, tip not included
  tip_cents int not null default 0,
  completed_at timestamptz,
  fee_cents int,                   -- a cancellation / rescheduling or no-show fee Evelyn charged
  fee_kind text check (fee_kind in ('late_cancel', 'no_show')),
  created_at timestamptz not null default now()
);

-- THE double-booking guard: two live bookings can never overlap, and each
-- one carries the time Evelyn keeps around it: pre_min before (prep) and
-- post_min after (cleaning, a break), set per service in Studio → Services
-- (Dec 7 2026; before that, a flat 30 minutes after). The defaults keep the old rule.
-- This is what localStorage could not do — one calendar for everyone.
alter table bookings add column if not exists pre_min int not null default 0 check (pre_min between 0 and 120);
alter table bookings add column if not exists post_min int not null default 30 check (post_min between 0 and 120);
-- "Book anyway" (Dec 11 2026): Evelyn can knowingly double-book from Studio → Book for a client. That booking
-- is left out of the guard (overlap_ok); the website still treats its time as taken (functions/_shared/taken.ts).
alter table bookings add column if not exists overlap_ok boolean not null default false;
-- real treatment minutes (Dec 11 2026): the old half-hour rule refused 45, 70 and 80 minute visits
alter table bookings drop constraint if exists bookings_dur_min_check;
alter table bookings add constraint bookings_dur_min_check check (dur_min > 0);

alter table bookings drop constraint if exists no_overlap;
alter table bookings add constraint no_overlap
  exclude using gist (
    date with =,
    int4range(start_min - pre_min, start_min + dur_min + post_min) with &&
  ) where (status in ('pending', 'held', 'completed') and not overlap_ok);

create index if not exists bookings_by_day on bookings (date) where status in ('pending', 'held');
create index if not exists bookings_by_email on bookings (lower(guest_email));

-- ── Glow Rewards ledger ─────────────────────────────────────────────
-- Append-only. The balance is the sum — same shape as js/rewards.js.
-- Keyed by email (lower case), so points earned before someone signs in
-- are already theirs when they do.
create table if not exists rewards_ledger (
  id bigint generated always as identity primary key,
  email text not null check (email = lower(email)),
  client_id uuid references clients (id) on delete set null,
  delta int not null,              -- positive earn, negative redeem
  label text not null,             -- "Visit — Lumevina Custom Facial", "First booking here"
  booking_id uuid references bookings (id),
  order_id uuid,                   -- a shop order (orders)
  created_at timestamptz not null default now()
);
create index if not exists rewards_by_email on rewards_ledger (email);

create or replace view reward_balances as
  select email, coalesce(sum(delta), 0)::int as points
  from rewards_ledger group by email;

-- A booking cancelled in time hands back the points it earned (its rebooking
-- bonus included), and the visit it counted as stops counting.
create or replace function return_booking_points() returns trigger
language plpgsql security definer as $$
begin
  if new.status = 'cancelled' and old.status <> 'cancelled'
     and new.guest_email is not null and new.points_earned > 0 then
    insert into rewards_ledger (email, client_id, delta, label, booking_id)
      values (lower(new.guest_email), new.client_id, -new.points_earned, 'Cancelled booking: points returned', new.id);
    update contacts set last_visit = new.prev_last_visit
      where email = lower(new.guest_email) and last_visit = new.date;
  end if;
  return new;
end $$;
drop trigger if exists booking_points_back on bookings;
create trigger booking_points_back after update on bookings
  for each row execute function return_booking_points();

-- ── Flash openings ──────────────────────────────────────────────────
-- One row per day; set by the owner (or a scheduled job when a
-- cancellation frees a slot). The push notification fans out from here.
create table if not exists flash_slots (
  date date primary key,
  start_min int not null,
  discount_pct int not null default 10,
  claimed_by uuid references bookings (id)
);

-- ── Pre-visit intake / consent forms ────────────────────────────────
-- One current form per client (by email); resubmitting overwrites.
-- Mirrors js/intake.js. The owner reads these before the visit.
create table if not exists intake_forms (
  email text primary key,
  client_id uuid references clients (id) on delete set null,
  name text not null,
  answers jsonb not null,          -- all questions, keyed by field name
  signature text not null,
  signed_at timestamptz not null default now()
);

alter table intake_forms enable row level security;
drop policy if exists "own intake" on intake_forms;
create policy "own intake" on intake_forms
  for all using (auth.uid() = client_id) with check (auth.uid() = client_id);

-- ── Appointment notifications (older queue, unused since v3) ──────────
-- v3 sends booking messages as they happen (functions/_shared/bookings.ts)
-- and the scheduled ones from functions/client-reminders, recorded once
-- each in sent_messages. Kept so an existing database needs no migration.
create table if not exists notifications (
  id bigint generated always as identity primary key,
  booking_id uuid references bookings (id) on delete cascade,
  kind text not null check (kind in ('confirmation', 'reminder')),
  channel text not null check (channel in ('email', 'sms')),
  send_after timestamptz not null default now(),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_due on notifications (send_after) where sent_at is null;

-- ── Push tokens (flash-opening notifications) ───────────────────────
create table if not exists push_tokens (
  token text primary key,
  client_id uuid references clients (id) on delete cascade,
  platform text not null default 'ios',
  created_at timestamptz not null default now()
);

-- ── Row-level security ──────────────────────────────────────────────
-- Clients see and touch only their own rows; the service role (used by
-- edge functions) bypasses RLS for payments and availability.
alter table clients enable row level security;
alter table bookings enable row level security;
alter table rewards_ledger enable row level security;
alter table push_tokens enable row level security;

drop policy if exists "own profile" on clients;
create policy "own profile" on clients
  for all using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "own bookings" on bookings;
create policy "own bookings" on bookings
  for select using (auth.uid() = client_id or lower(guest_email) = lower(auth.jwt() ->> 'email'));

drop policy if exists "own ledger" on rewards_ledger;
create policy "own ledger" on rewards_ledger
  for select using (email = lower(auth.jwt() ->> 'email'));

drop policy if exists "own tokens" on push_tokens;
create policy "own tokens" on push_tokens
  for all using (auth.uid() = client_id) with check (auth.uid() = client_id);

-- Availability is public data (times only, never names): expose it
-- through a security-definer function instead of opening the table.
create or replace function day_availability(p_date date)
returns table (start_min int, dur_min int)
language sql security definer stable as $$
  select b.start_min, b.dur_min from bookings b
  where b.date = p_date and b.status in ('pending', 'held', 'completed');
$$;

-- ── Glow Membership ────────────────────────────────────────────────
-- One row per member. Billing is a Stripe Billing subscription; the
-- stripe-webhook function mirrors its state here. Each paid invoice adds
-- one facial credit. With 2 banked, billing holds (the subscription's
-- pause_collection voids that month's invoice) until one is used, so no one
-- pays for a facial they can't book; a cancelled booking may return a credit
-- past 2. A booking that uses a credit links back through membership_ledger.
-- See server/README.md → Memberships.
create table if not exists memberships (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),   -- who it belongs to; signing in with it shows it
  name text,
  client_id uuid references clients (id) on delete set null,
  plan text not null check (plan in ('glow', 'ageless')),
  price_cents int not null,                 -- locked founding price
  status text not null default 'active'
    check (status in ('active', 'cancelling', 'cancelled')),
  credits int not null default 0 check (credits >= 0),   -- each paid invoice adds one
  started_at timestamptz not null default now(),
  min_ends_at timestamptz not null,         -- started_at + 3 months
  next_bill_at timestamptz not null,
  billing_failed_at timestamptz,            -- the last failed invoice (stripe-webhook); the next paid one clears it
  paused_bill_at timestamptz,               -- the one billing date being skipped
  on_hold boolean not null default false,   -- 2 facials waiting: billing held until one is used
  last_pause_at timestamptz,                -- one pause per 12 months
  cancel_at timestamptz,
  founding boolean not null default true,
  -- Founding Five: the first five members (any plan) get a welcome skincare
  -- kit and a free add-on. Assign five_no 1–5 in the join transaction.
  five_no smallint unique check (five_no between 1 and 5),
  five_kit text check (five_kit in ('ready', 'given')),
  five_addon text check (five_addon in ('ready', 'used')),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  payment_method text,                      -- the card the subscription bills: booking needs no other
  card_label text,
  created_at timestamptz not null default now()
);
create unique index if not exists one_live_membership_per_email
  on memberships (email) where status <> 'cancelled';

create table if not exists membership_ledger (
  id bigint generated always as identity primary key,
  membership_id uuid not null references memberships (id) on delete cascade,
  kind text not null check (kind in ('joined', 'billed', 'paused', 'held', 'used', 'returned', 'gifted', 'cancel-requested', 'kept', 'cancelled')),
  amount_cents int,
  booking_id uuid references bookings (id) on delete set null,
  gift_code text,
  invoice_id text unique,          -- a 'billed' row's Stripe invoice: each counts once
  created_at timestamptz not null default now()
);

alter table memberships enable row level security;
alter table membership_ledger enable row level security;
drop policy if exists "members read their own membership" on memberships;
create policy "members read their own membership" on memberships
  for select using (email = lower(auth.jwt() ->> 'email'));
drop policy if exists "members read their own ledger" on membership_ledger;
create policy "members read their own ledger" on membership_ledger
  for select using (membership_id in (select id from memberships where email = lower(auth.jwt() ->> 'email')));
-- writes happen only in edge functions (service role): join, pause,
-- cancel, keep, gift, and the webhook's billed / cancelled events.

-- ─────────────────────────────────────────────────────────────
-- Ask Lumevina: questions handed to Evelyn (functions/ask)
-- Everyday questions are answered on the spot and never stored here.
-- Personal ones (reactions, pregnancy, medications, "what should I use")
-- land here with a drafted reply she checks and sends from the dashboard.
-- ─────────────────────────────────────────────────────────────
create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references clients (id) on delete set null,
  name text not null,
  email text not null,
  member boolean not null default false,          -- members are promised a reply within 24 hours
  kind text not null check (kind in ('urgent', 'reaction', 'pregnancy', 'medication', 'condition', 'skin', 'personal', 'request', 'other')),
  text text not null,
  draft text,                                     -- written by the assistant, never sent as is
  status text not null default 'waiting' check (status in ('waiting', 'answered')),
  due_at timestamptz not null,
  owner_nudged_at timestamptz,                    -- the "still waiting" push to Evelyn once due_at passed (client-reminders), once
  why text,                                       -- the assistant's one line on what they need
  photos text[] not null default '{}',            -- paths in the private question-photos bucket
  photo_note text,                                -- what the photos show, in plain words (never a diagnosis)
  reply text,                                     -- what Evelyn actually sent
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists questions_waiting on questions (due_at) where status = 'waiting';

-- ─────────────────────────────────────────────────────────────
-- Product requests (Dec 8 2026): the shop's "Request a product" form and the "Request this product" button on a sold-out
-- product. Each request is also one of her Questions (question_id), so she answers it by email from there; this table is
-- the tally behind Studio → Product requests: what clients ask for, how often, and what she did about it.
-- Written only by functions/ask (service role); read and updated only by functions/studio.
-- ─────────────────────────────────────────────────────────────
create table if not exists product_requests (
  id uuid primary key default gen_random_uuid(),
  question_id uuid references questions (id) on delete set null,
  client_id uuid references clients (id) on delete set null,
  name text not null,
  email text not null,
  product text not null,
  brand text,
  prefer text check (prefer in ('ship', 'pickup', 'either')),
  note text,
  source text,                                    -- 'link' (under the search), 'search' (nothing matched), 'sold_out'
  status text not null default 'new' check (status in ('new', 'replied', 'ordered', 'stocked', 'declined')),
  created_at timestamptz not null default now()
);
create index if not exists product_requests_recent on product_requests (created_at desc);
alter table product_requests enable row level security;

alter table questions enable row level security;
drop policy if exists "clients read their own questions" on questions;
create policy "clients read their own questions" on questions
  for select using (client_id = auth.uid() or lower(email) = lower(auth.jwt() ->> 'email'));
-- writes happen only in edge functions (service role): ask inserts,
-- the dashboard's Send reply (functions/studio) updates reply / status / answered_at.

-- Photos a client adds to a question: private. Only the edge functions
-- (service role) upload them or make the short-lived links Evelyn's
-- dashboard shows, so there are no storage policies on purpose.
insert into storage.buckets (id, name, public) values ('question-photos', 'question-photos', false)
  on conflict (id) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Skin plans: the routine Evelyn writes for each client (dashboard →
-- Clients → Skin plan). Keyed by email, so she can write one before the
-- client ever signs in. The client sees it in My Profile, and Ask
-- Lumevina answers their routine questions from it (functions/ask), along
-- with their pre-visit form, visits and the questions she has answered.
-- ─────────────────────────────────────────────────────────────
create table if not exists client_plans (
  email text primary key check (email = lower(email)),
  client_id uuid references clients (id) on delete set null,
  name text,
  plan jsonb not null,             -- { skinType, concerns[], goal, phase, morning[], night[], weekly[],
                                   --   avoid, next, note, log[] }: see functions/_shared/plans.ts
  updated_at timestamptz not null default now()
);

alter table client_plans enable row level security;
drop policy if exists "clients read their own plan" on client_plans;
create policy "clients read their own plan" on client_plans
  for select using (email = lower(auth.jwt() ->> 'email'));
-- writes happen only in functions/client-plans (service role, studio key).

-- ─────────────────────────────────────────────────────────────
-- Skin profiles and what the chat remembers: each client's own.
-- The profile is what they tell us in My Profile (skin, what they're
-- working on, the products they use morning and night, supplements,
-- treatments they've had, what their skin reacts to, their goal), saved
-- only with their yes. The memory is what they've told the chat since
-- (functions/ask → remember), one short line each, which they can see and
-- delete. Both go into their chat file and Evelyn's view of them, and
-- never to anyone else. Writes happen only in functions/profile and
-- functions/ask (service role); see functions/_shared/profiles.ts.
-- ─────────────────────────────────────────────────────────────
create table if not exists client_profiles (
  email text primary key check (email = lower(email)),
  profile jsonb not null,          -- { skinType, concerns[], goal, morning, night, weekly,
                                   --   supplements, treatments, sensitivities }
  consent_at timestamptz not null, -- when they said yes to saving it
  updated_at timestamptz not null default now()
);
alter table client_profiles enable row level security;
drop policy if exists "clients read their own profile" on client_profiles;
create policy "clients read their own profile" on client_profiles
  for select using (email = lower(auth.jwt() ->> 'email'));

create table if not exists client_memory (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  kind text not null default 'other'
    check (kind in ('skin', 'concern', 'product', 'supplement', 'treatment', 'sensitivity', 'goal', 'other')),
  fact text not null,              -- "Uses CeraVe Hydrating Cleanser at night"
  source text not null default 'chat' check (source in ('chat', 'evelyn')),
  created_at timestamptz not null default now()
);
create index if not exists client_memory_email on client_memory (email, created_at desc);
alter table client_memory enable row level security;
drop policy if exists "clients read their own memory" on client_memory;
create policy "clients read their own memory" on client_memory
  for select using (email = lower(auth.jwt() ->> 'email'));

-- ─────────────────────────────────────────────────────────────
-- What the chat learns from Evelyn. When she replies to a question the
-- chat handed her, Claude suggests a general version of it (no names, no
-- details about that client); she approves, edits or dismisses it in the
-- dashboard (Teach the chat), and approved answers join what the chat
-- knows for everyone (functions/ask). Server only: no policies.
-- ─────────────────────────────────────────────────────────────
create table if not exists learned_answers (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  kind text,
  source_question uuid references questions (id) on delete set null,
  status text not null default 'suggested' check (status in ('suggested', 'approved', 'dismissed')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
alter table learned_answers enable row level security;

-- ─────────────────────────────────────────────────────────────
-- Shipping: everything that goes out by mail (js/shipping.js)
-- Shelf orders, Glow Routine boxes and Skin School kits. stripe-webhook
-- inserts a row for each paid order that ships (payment_intent.succeeded
-- for the shop and Skin School, invoice.paid for each month's Glow Routine
-- box). The dashboard's Shipping card works from it: the Pirate Ship
-- spreadsheet, packing slips, then the tracking number and what the
-- label really cost, which replaces the estimate in the books.
-- See SHIPPING.md.
-- ─────────────────────────────────────────────────────────────
create table if not exists shipments (
  id uuid primary key default gen_random_uuid(),
  order_ref text not null,                        -- the Stripe PaymentIntent or invoice
  source text not null check (source in ('shop', 'routine', 'school')),
  client_id uuid references clients (id) on delete set null,
  name text not null,
  email text,                                     -- Pirate Ship emails the tracking here
  street text not null,
  apt text,
  city text not null,
  state char(2) not null,
  zip text not null check (zip ~ '^\d{5}(-\d{4})?$'),
  items jsonb not null,                           -- [{ "id": "gm-cleanser", "name": "...", "qty": 1 }]
  package text not null default 'mailer' check (package in ('mailer', 'small', 'medium')),
  weight_oz int not null check (weight_oz > 0),
  charged_cents int not null default 0,           -- what the client paid for shipping
  est_cents int not null,                         -- estimated postage + supplies, until the label is bought
  postage_cents int,                              -- the label's real price
  supplies_cents int,
  tracking text,
  carrier text check (carrier in ('USPS', 'UPS')),
  status text not null default 'to_ship' check (status in ('to_ship', 'shipped', 'delivered', 'returned')),
  ship_by timestamptz not null,                   -- two business days after the order; a Routine box's date
  shipped_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists shipments_to_ship on shipments (ship_by) where status = 'to_ship';

alter table shipments enable row level security;
drop policy if exists "clients read their own shipments" on shipments;
create policy "clients read their own shipments" on shipments
  for select using (client_id = auth.uid());
-- writes happen only in edge functions (service role): the webhook inserts,
-- the dashboard's Mark shipped updates tracking / postage / status.

-- ─────────────────────────────────────────────────────────────
-- Gift certificates (js/giftcards.js on the site, the gift-cards function)
-- One row per code. A value certificate ("$100 toward any treatment") draws
-- down: a $100 certificate used on a $50 visit keeps $50 for next time, and
-- on a $120 visit it covers $100 and the client pays the $20 difference.
-- (Older treatment certificates, kind 'service', cover their whole treatment
-- once.) Every use is a row in gift_redemptions, so the history adds up.
-- Nothing here is public: only the gift-cards function (service role) reads
-- or writes, and spending takes Evelyn's studio key.
-- ─────────────────────────────────────────────────────────────
create table if not exists gift_cards (
  code text primary key check (code ~ '^LUM-[A-Z2-9]{4}-[A-Z2-9]{4}$'),
  kind text not null default 'value' check (kind in ('value', 'service')),
  label text not null default 'Any treatment',
  service_id text,                                -- kind 'service' only
  amount_cents int not null check (amount_cents > 0),
  balance_cents int not null check (balance_cents >= 0 and balance_cents <= amount_cents),
  status text not null default 'active' check (status in ('active', 'redeemed', 'void')),
  recipient_name text,
  recipient_email text,
  buyer_email text,
  message text,
  deliver_to_buyer boolean not null default false,
  send_date date,
  source text not null default 'sale' check (source in ('sale', 'studio', 'membership')),
  stripe_payment_intent text,                     -- the order that paid for it
  delivered_at timestamptz,                       -- when its email went out (dated gifts wait for studio-digest)
  purchased_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists gift_cards_recipient on gift_cards (lower(recipient_email));

create table if not exists gift_redemptions (
  id bigint generated always as identity primary key,
  code text not null references gift_cards (code),
  bill_cents int not null check (bill_cents >= 0),        -- what the visit came to
  applied_cents int not null check (applied_cents > 0),   -- what the certificate covered
  pay_cents int not null check (pay_cents >= 0),          -- what the client paid on top
  balance_after_cents int not null check (balance_after_cents >= 0),
  where_used text not null default 'studio' check (where_used in ('studio', 'online')),
  booking_id uuid references bookings (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists gift_redemptions_code on gift_redemptions (code, created_at);

alter table gift_cards enable row level security;
alter table gift_redemptions enable row level security;
-- no policies on purpose: the gift-cards function is the only way in.

-- Spend a certificate against a bill, all in one step (the row is locked, so
-- two uses at once can't both spend the same dollars). Returns what it
-- covered, what's left to pay, and the balance left on the certificate.
create or replace function redeem_gift(p_code text, p_bill_cents int, p_where text default 'studio',
                                       p_note text default null, p_booking uuid default null)
returns table (code text, applied_cents int, pay_cents int, balance_cents int, status text)
language plpgsql security definer set search_path = public as $$
declare
  g gift_cards%rowtype;
  use_cents int;
  left_cents int;
begin
  if p_bill_cents is null or p_bill_cents <= 0 then raise exception 'nothing_due'; end if;
  select * into g from gift_cards where gift_cards.code = upper(trim(p_code)) for update;
  if not found then raise exception 'not_found'; end if;
  if g.status = 'void' then raise exception 'void'; end if;
  if g.balance_cents <= 0 then raise exception 'empty'; end if;
  if g.kind = 'service' then
    use_cents := g.balance_cents;                          -- covers its whole treatment
  else
    use_cents := least(g.balance_cents, p_bill_cents);     -- only what the bill needs
  end if;
  left_cents := g.balance_cents - use_cents;
  update gift_cards
     set balance_cents = left_cents,
         status = case when left_cents = 0 then 'redeemed' else 'active' end,
         last_used_at = now()
   where gift_cards.code = g.code;
  insert into gift_redemptions (code, bill_cents, applied_cents, pay_cents, balance_after_cents, where_used, booking_id, note)
  values (g.code, p_bill_cents, use_cents, greatest(p_bill_cents - use_cents, 0), left_cents,
          coalesce(p_where, 'studio'), p_booking, p_note);
  return query select g.code, use_cents, greatest(p_bill_cents - use_cents, 0), left_cents,
                      (case when left_cents = 0 then 'redeemed' else 'active' end)::text;
end $$;
revoke all on function redeem_gift(text, int, text, text, uuid) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- The shop: products, one stock count, and orders
-- js/inventory.js reads the `shelf` view (counts and prices only) on the
-- website and the dashboard. A paid online order takes stock off in the
-- Stripe webhook; an in-person sale, a recount or a new price goes through
-- functions/studio (Evelyn's studio key). Seed the rows from the catalog
-- with server/seed-products.sql (scripts/seed-products.mjs writes it).
-- ─────────────────────────────────────────────────────────────
create table if not exists products (
  id text primary key,                            -- the catalog's id (js/catalog.js)
  name text not null,
  brand text,
  category text,
  price_cents int not null check (price_cents >= 0),
  stock int check (stock is null or stock >= 0),  -- null: not counted
  low_at int not null default 3,                  -- tell Evelyn when it gets this low
  hidden boolean not null default false,          -- off the website (drafts, discontinued)
  kind text not null default 'product' check (kind in ('product', 'consult')),   -- 'consult': the online Skin Consult, a service
  consult boolean not null default false,         -- an active: needs Evelyn's yes before it sells (the consult gate)
  updated_at timestamptz not null default now()
);
alter table products enable row level security;  -- no policies: the view below is the public part

-- (the first version of the view; a later line below replaces it with more columns, so on a re-run this one is skipped)
do $$ begin if to_regclass('public.shelf') is null then
  create view shelf as select id, stock, price_cents, hidden, kind, consult from products;
end if; end $$;
grant select on shelf to anon, authenticated;
-- Evelyn's own cost for each product (Dec 2 2026): private. The view above (and the later one) name their columns, so cost_cents
-- never reaches the website; the dashboard reads it through functions/studio (shelf_private) with her studio key.
alter table products add column if not exists cost_cents int check (cost_cents is null or cost_cents >= 0);
-- a product's weight in ounces, for the live shipping price (Dec 2 2026; _shared/shipping.ts). Empty: a typical weight for its
-- category. Private like the cost (the shelf view doesn't list it).
alter table products add column if not exists weight_oz numeric check (weight_oz is null or weight_oz > 0);

-- take stock off for a list of [{ "id", "qty" }], in one step, never below
-- zero; returns each product's count after, and whether it's now low
create or replace function take_stock(p_items jsonb)
returns table (id text, name text, stock int, low boolean)
language plpgsql security definer set search_path = public as $$
declare it jsonb;
begin
  for it in select * from jsonb_array_elements(p_items) loop
    update products
       set stock = greatest(products.stock - greatest((it->>'qty')::int, 0), 0), updated_at = now()
     where products.id = it->>'id' and products.stock is not null;
  end loop;
  return query
    select p.id, p.name, p.stock, (p.stock is not null and p.stock <= p.low_at)
      from products p
     where p.id in (select x->>'id' from jsonb_array_elements(p_items) x);
end $$;
revoke all on function take_stock(jsonb) from public, anon, authenticated;

-- One row per checkout. functions/create-checkout writes it as 'pending'
-- with the prices it charged; the Stripe webhook marks it 'paid' with the
-- real totals (tax and shipping included), the address Stripe collected,
-- and the gift certificate codes it issued.
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  ref text generated always as ('LUM-' || upper(left(id::text, 8))) stored,   -- the order number on the receipt
  status text not null default 'pending' check (status in ('pending', 'paid', 'cancelled', 'refunded')),
  email text not null,
  name text,
  client_id uuid references clients (id) on delete set null,
  items jsonb not null default '[]',              -- [{ "id", "name", "qty", "price_cents" }]
  gifts jsonb not null default '[]',              -- [{ "amount_cents", "recipient_name", "recipient_email", "message", "send_date", "to_buyer" }]
  delivery text not null default 'none' check (delivery in ('ship', 'pickup', 'none')),
  subtotal_cents int not null,
  shipping_cents int not null default 0,
  tax_cents int not null default 0,
  total_cents int,
  address jsonb,                                  -- { name, street, apt, city, state, zip }
  gift_codes text[] not null default '{}',
  stripe_session text unique,
  stripe_payment_intent text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists orders_paid on orders (paid_at desc) where status = 'paid';
create index if not exists orders_ref on orders (ref);
alter table orders enable row level security;
drop policy if exists "clients read their own orders" on orders;
create policy "clients read their own orders" on orders
  for select using (lower(email) = lower(auth.jwt() ->> 'email'));

-- ── Consults: the gate on the actives, and the online Skin Consult ────
-- gate:   a client asked to buy an active (functions/consult → request);
--         Evelyn approves (that email may buy those products, [] = every
--         active) or declines, with a line (functions/studio → consult_decide)
-- online: a paid Skin Consult (the shop's svc-online-consult); done = every
--         active unlocked for that email (until Nov 16 a $35 certificate went back too)
--         (functions/studio → consult_done)
create table if not exists consults (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('gate', 'online')),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'declined', 'paid', 'done')),
  email text not null,
  name text,
  products text[] not null default '{}',          -- the product ids asked for / approved; [] with approved = every active
  note text,                                      -- what they wrote about their skin
  answers jsonb,                                  -- their skin profile or intake at the time, if the website sent it
  reply text,                                     -- Evelyn's line, emailed with the decision
  order_id uuid references orders (id) on delete set null,   -- online: the order that paid for it
  credit_code text,                               -- online, done: the $35 certificate (no longer issued since Nov 16)
  owner_nudged_at timestamptz,                    -- client-reminders told Evelyn once that it's past a day
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists consults_email on consults (email, status);
create index if not exists consults_open on consults (created_at desc) where status in ('waiting', 'paid');
alter table consults enable row level security;   -- no policies: the functions use the service key


-- ─────────────────────────────────────────────────────────────
-- Lumevina Studio: what Evelyn's phone is told (functions/_shared/notify.ts)
-- Every alert is kept (the dashboard's feed), pushed to each phone she
-- turned notifications on for, and summed up in the morning email
-- (functions/studio-digest).
-- ─────────────────────────────────────────────────────────────
create table if not exists studio_alerts (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('order', 'question', 'low_stock', 'gift', 'test', 'booking', 'cancel', 'member', 'waitlist', 'consult', 'error')),
  title text not null,
  body text,
  url text,                                       -- where the dashboard should open
  created_at timestamptz not null default now()
);
create table if not exists studio_push (
  endpoint text primary key,                      -- the phone's push address
  subscription jsonb not null,
  label text,                                     -- "Evelyn's iPhone"
  created_at timestamptz not null default now()
);
alter table studio_alerts enable row level security;
alter table studio_push enable row level security;
-- no policies: only edge functions (service role) read or write these.


-- ─────────────────────────────────────────────────────────────
-- v3: booking moves home (functions/book, studio-book, membership,
-- rewards, client-reminders). See server/README.md → v3.
-- ─────────────────────────────────────────────────────────────

-- Evelyn's client list: everyone who books or buys, and everyone she
-- imports from GlossGenius (dashboard → Clients → Import). Keyed by email.
create table if not exists contacts (
  email text primary key check (email = lower(email)),
  name text,
  phone text,
  birthday text,                   -- as GlossGenius exports it ("May 14"); birth_month is what points use
  birth_month int check (birth_month between 0 and 11),
  birthday_claimed_year int,
  notes text,                      -- Evelyn's own, never shown to the client
  source text not null default 'website' check (source in ('website', 'glossgenius', 'studio')),
  sms_ok boolean not null default false,
  email_ok boolean not null default true,      -- false once they unsubscribe (functions/client-prefs)
  stripe_customer text,            -- their card on file
  payment_method text,
  card_label text,
  deposit_credit_cents int not null default 0, -- a deposit carried over from a booking cancelled in time
  deposit_credit_until date,                   -- the end of that booking's month
  ref_code text unique,            -- GLOW-XXXX: a friend's first visit $15 off, 150 points to them
  referred_by text,                -- the friend's code they used
  referral_credited boolean not null default false,
  first_booked_at timestamptz,     -- the 100-point first booking here
  last_visit date,
  visits int not null default 0,   -- completed visits (GlossGenius history counts on import)
  imported_at timestamptz,
  invited_at timestamptz,          -- the "book with me on the website now" email
  created_at timestamptz not null default now()
);
alter table contacts enable row level security;
drop policy if exists "clients read their own contact" on contacts;
create policy "clients read their own contact" on contacts
  for select using (email = lower(auth.jwt() ->> 'email'));
-- writes only in edge functions (service role).

-- A full day: clients wait for a time to open (js/booking.js → Join the
-- waitlist). A cancellation emails and texts everyone waiting on that day.
create table if not exists waitlist (
  id uuid primary key default gen_random_uuid(),
  date date not null,
  services jsonb not null default '[]',
  name text not null,
  email text not null check (email = lower(email)),
  phone text,
  sms_ok boolean not null default false,
  status text not null default 'waiting' check (status in ('waiting', 'offered', 'booked', 'removed')),
  offered_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists waitlist_by_day on waitlist (date) where status in ('waiting', 'offered');
alter table waitlist enable row level security;

-- Every automatic message, once: reminders, review requests, "time for
-- your next facial", "running low?", waitlist offers (functions/client-reminders).
create table if not exists sent_messages (
  id bigint generated always as identity primary key,
  kind text not null,              -- 'reminder', 'text_reminder', 'review', 'rebook', 'restock', 'waitlist', 'invite'
  ref text not null,               -- the booking, order or contact it was about
  email text,
  sent_at timestamptz not null default now(),
  unique (kind, ref)
);
alter table sent_messages enable row level security;

-- Settings the website reads: Evelyn's hours (js/hours.js), edited in the
-- dashboard through functions/studio (hours_set).
create table if not exists site_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
alter table site_settings enable row level security;
drop policy if exists "anyone reads the site settings" on site_settings;
create policy "anyone reads the site settings" on site_settings for select using (true);
grant select on site_settings to anon, authenticated;   -- the policy needs the table grant too (Dec 7 2026: the site got "permission denied" without it)

-- ── A brake on the public functions (functions/_shared/guard.ts) ───────────
-- One row per call to create-checkout, book or ask, keyed by the caller
-- (IP, and email when given). Counted over the last few minutes; a script
-- that goes past the limit gets a 429. Rows older than a day are cleared
-- by the functions themselves. No policies: only the service key writes.
create table if not exists request_log (
  id bigint generated always as identity primary key,
  key text not null,
  at timestamptz not null default now()
);
create index if not exists request_log_key on request_log (key, at desc);
alter table request_log enable row level security;

-- ── Sales at the studio (functions/studio → sale, _shared/sales.ts) ─────────
-- An order Evelyn records on the dashboard for a client in front of her: the
-- same row and the same finish as a web order (stock, receipt, Glow Points,
-- Buy again), marked by where it happened. Items may carry a kind: a
-- treatment done on the spot ("service"), or a discount or tip ("adjust").
alter table orders add column if not exists source text not null default 'web' check (source in ('web', 'studio'));
create index if not exists orders_email on orders (email, paid_at desc);

-- ── Nov 17: one move per booking, and the cancellation / rescheduling fee charged automatically ────
-- reschedule_count: how many times the client moved this booking online (her
--   policy allows one; functions/book → reschedule). Evelyn moving it doesn't count.
-- fee_charge: the Stripe payment of a fee, so Evelyn can refund it (studio-book → waive_fee).
-- fee_waived_at: set when she refunded it; the fee is never charged again for that booking.
alter table bookings add column if not exists reschedule_count int not null default 0;
alter table bookings add column if not exists fee_charge text;
alter table bookings add column if not exists fee_waived_at timestamptz;

-- ── Glow Points update (Evelyn, Nov 30 2026) ──
-- 100 points = $5 now; each client's balance on the day of the change keeps its
-- old value (100 = $10) and is spent first (_shared/points.ts → legacyLeft).
-- The welcome ($10 off a first $75+ booking or skincare order, with a profile)
-- and the birthday treat are used once; one reward or promo per transaction.
alter table contacts add column if not exists legacy_points int;
alter table contacts add column if not exists welcome_used_at timestamptz;
alter table bookings add column if not exists reward text check (reward in ('flash', 'referral', 'welcome', 'birthday', 'points', 'member'));
alter table bookings add column if not exists reward_cents int not null default 0;
alter table orders add column if not exists reward text check (reward in ('welcome', 'birthday', 'member'));
alter table orders add column if not exists reward_cents int not null default 0;
-- run once, the day the update goes live: snapshot everyone's balance as legacy points
update contacts c set legacy_points = b.points
  from reward_balances b where b.email = c.email and c.legacy_points is null and b.points > 0;

-- ── Evelyn's forms and the 24-hour policy (Nov 30 2026) ──
-- Her deposits per service and her forms live in site_settings ("service_settings",
-- _shared/service-settings.ts). What a client fills in and signs for a booking is one
-- row here: the form as it was when they signed it (title, version, questions), their
-- answers keyed by question id, and the signature (their typed name, and the drawn
-- one as a small PNG data URL). Written only by functions/book (forms_submit, with the
-- booking's link token); Evelyn reads them through functions/studio (form_responses).
-- A late cancellation or move is now 50% of the service, less a deposit kept
-- (_shared/bookings.ts → lateFeeCents); fee_kind stays 'late_cancel' for both.
create table if not exists form_responses (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid references bookings (id) on delete set null,
  email text not null,
  name text not null,
  form_id text not null,
  form_title text not null,
  form_kind text not null check (form_kind in ('intake', 'waiver', 'consent')),
  form_version int not null default 1,
  questions jsonb not null,
  answers jsonb not null,
  signed_name text,
  signature_png text,
  signed_at timestamptz not null default now(),
  unique (booking_id, form_id)
);
create index if not exists form_responses_email on form_responses (email, signed_at desc);
alter table form_responses enable row level security;

-- A form Evelyn sends to one client from their chart (_shared/form-requests.ts): the client opens it by its private
-- token, signs, and the answers go in form_responses (booking_id empty). No client policies: edge functions only.
create table if not exists form_requests (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  email text not null,
  name text,
  form_id text not null,
  form_title text not null,
  note text,
  created_at timestamptz not null default now(),
  signed_at timestamptz,
  response_id uuid references form_responses (id) on delete set null
);
create index if not exists form_requests_email on form_requests (email, created_at desc);
alter table form_requests add column if not exists batch text;               -- one link for several forms sent together
alter table form_requests add column if not exists declined_at timestamptz;  -- "No thanks" on a declinable form (Model Release)
create index if not exists form_requests_batch on form_requests (batch);
-- Dec 8 2026: a form sent for one appointment, with the add-ons she picked for it (each consented to separately), and the
-- answers that need her review before she treats (flags), which she marks reviewed. for_booking / for_date tie a signed
-- form to its visit without replacing the one signed at booking (booking_id stays unique per form).
alter table form_requests add column if not exists booking_id uuid references bookings (id) on delete set null;
alter table form_requests add column if not exists for_date date;
alter table form_requests add column if not exists addons jsonb;
alter table form_responses add column if not exists for_booking uuid references bookings (id) on delete set null;
alter table form_responses add column if not exists for_date date;
alter table form_responses add column if not exists addons jsonb;
alter table form_responses add column if not exists flags jsonb;
alter table form_responses add column if not exists reviewed_at timestamptz;
alter table form_responses add column if not exists review_note text;
-- Dec 8 2026: a parent or guardian's name, relationship and signature for a client under 18; her review decision
-- (proceed / modify / more_info / defer / other_service) and her answers to a form's provider-only questions.
alter table form_responses add column if not exists guardian jsonb;
alter table form_responses add column if not exists review_decision text;
alter table form_responses add column if not exists staff_answers jsonb;
alter table form_requests enable row level security;

-- ── Drop shipping and order tracking (Nov 30 2026) ──
-- Each shop line now says how it reaches the client (items[].fulfill): 'pickup'
-- (her shelf, collected at the spa), 'spa' (her shelf, shipped from the spa) or
-- 'drop' (the supplier ships it; her count isn't touched). The order's kind for
-- her Orders card is fulfillment ('pickup', 'spa', 'drop', 'mixed' or 'none'), and
-- fulfill_status is where it is: new, ready, picked_up, packed, ordered, shipped,
-- delivered, cancelled (functions/studio → order_update, which emails the client).
-- Drop shipping by brand and product is site_settings "fulfillment".
-- contacts.ship_address: the address a signed-in client saved at checkout.
alter table orders add column if not exists fulfillment text not null default 'none' check (fulfillment in ('pickup', 'spa', 'drop', 'mixed', 'none'));
alter table orders add column if not exists fulfill_status text not null default 'new' check (fulfill_status in ('new', 'ready', 'picked_up', 'packed', 'ordered', 'shipped', 'delivered', 'cancelled'));
alter table orders add column if not exists tracking text;
alter table orders add column if not exists carrier text;
alter table orders add column if not exists status_history jsonb not null default '[]';
alter table orders add column if not exists save_address boolean not null default false;
alter table contacts add column if not exists ship_address jsonb;
create or replace view shelf as select p.id, p.stock, p.price_cents, p.hidden, p.kind, p.consult, p.brand from products p;
grant select on shelf to anon, authenticated;

-- ── This Week's Openings (Nov 30 2026) ──
-- Evelyn's openings are site_settings "openings" (_shared/openings.ts), replacing
-- flash_slots (kept, unused, for old rows). A booking made through one keeps which
-- opening (offer_id), the incentive in words and what it took off; an opening with
-- a pending, held or completed booking on it is taken.
alter table bookings add column if not exists offer_id text;
alter table bookings add column if not exists offer_label text;
alter table bookings add column if not exists offer_cents int not null default 0;
create index if not exists bookings_offer on bookings (offer_id) where offer_id is not null;

-- ── Website reviews (Nov 30 2026; the thank-you came off on Dec 2 2026) ──
-- Verified clients only (functions/reviews: a completed visit, visits carried over
-- from GlossGenius, or a paid order, proven by their sign-in or their booking's
-- link). Nothing is given for a review now. rewarded, contacts.review_reward_at and
-- review_used_at stay as they are (nothing sets them), so a review that did earn the
-- 10% keeps its disclosure on the website. Published straight away; Evelyn can reply,
-- and hide one only for spam, abuse or private details, never for its rating.
create table if not exists reviews (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  display_name text not null,                   -- first name and last initial
  rating int not null check (rating between 1 and 5),
  body text not null,
  about text,                                   -- the treatment or product it's for
  booking_id uuid references bookings (id) on delete set null,
  rewarded boolean not null default false,
  reply text,
  hidden boolean not null default false,
  hide_reason text,
  created_at timestamptz not null default now()
);
create index if not exists reviews_recent on reviews (created_at desc) where not hidden;
alter table reviews enable row level security;
create or replace view public_reviews as
  select id, display_name, rating, body, about, rewarded, reply, created_at from reviews where not hidden;
grant select on public_reviews to anon, authenticated;
alter table contacts add column if not exists review_reward_at timestamptz;
alter table contacts add column if not exists review_used_at timestamptz;
-- 'review' joins the rewards a booking or an order can use
alter table bookings drop constraint if exists bookings_reward_check;
alter table bookings add constraint bookings_reward_check check (reward in ('flash', 'referral', 'welcome', 'birthday', 'points', 'member', 'review'));
alter table orders drop constraint if exists orders_reward_check;
alter table orders add constraint orders_reward_check check (reward in ('welcome', 'birthday', 'member', 'review'));

-- ── Glow and Glow Premium (Nov 30 2026) ──
-- Glow Premium replaces Ageless and keeps the plan id 'ageless'. Its welcome gift:
-- one skincare product Evelyn hand-picks, given at the first Premium facial
-- (functions/studio → premium_gift marks it given). The founding rate and the
-- Founding Five kit are retired in code (caps 0); rows that have them keep them.
alter table memberships add column if not exists gift text check (gift in ('owed', 'given'));
alter table memberships add column if not exists gift_note text;
alter table memberships add column if not exists gift_at timestamptz;

-- ── Closing two doors (Dec 1 2026) ──
-- flash_slots (the old flash openings, unused since openings moved to site_settings) and
-- notifications (the older queue, unused since v3) were created without row level
-- security, so the public anon key could read and write them. Every other table has it on.
-- No policy: only the functions (the service role) touch them, and they touch neither now.
alter table flash_slots enable row level security;
alter table notifications enable row level security;

-- ─────────────────────────────────────────────────────────────
-- Dec 7 2026: Evelyn's private chart and progress photos (functions/studio → chart_*, photo_*).
-- The chart is hers alone: what she did, how the skin responded, what she
-- changed, what to check next time, and a follow-up date. No client policy
-- on purpose. What she chooses to share goes into client_plans (the skin
-- plan the client sees): a visit note, or a dated "what changed" line.
-- Progress photos live in the private client-photos bucket; the client gets
-- short-lived links (functions/client-plans → mine) only to the ones she
-- marks shared.
-- ─────────────────────────────────────────────────────────────
create table if not exists client_chart (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  visit_date date not null default current_date,
  did text,                          -- what she did that day
  response text,                     -- how the skin responded
  changed text,                      -- what she changed in the routine
  check_next text,                   -- what to check at the next visit
  follow_up_on date,                 -- remind her to check in (null: no reminder)
  follow_up_done boolean not null default false,
  shared_note text,                  -- what went to their skin plan, if anything (a copy, for her record)
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists client_chart_email on client_chart (email, visit_date desc);
create index if not exists client_chart_follow on client_chart (follow_up_on) where follow_up_on is not null and not follow_up_done;
alter table client_chart enable row level security;   -- no policies: only the edge functions (service role) read or write it

create table if not exists client_photos (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  path text not null,                -- in the private client-photos bucket
  taken_on date not null default current_date,
  caption text,
  shared boolean not null default false,   -- the client sees it in their skin plan only when true
  created_at timestamptz not null default now()
);
create index if not exists client_photos_email on client_photos (email, taken_on desc);
alter table client_photos enable row level security;  -- no policies: links come from the edge functions

insert into storage.buckets (id, name, public) values ('client-photos', 'client-photos', false)
  on conflict (id) do nothing;

-- ─────────────────────────────────────────────────────────────
-- Dec 7 2026: The Acne Blueprint (functions/studio → blueprint_*, functions/client-plans → blueprint, messages)
-- One private Blueprint per Acne Bootcamp client. Evelyn edits a draft; the client only ever sees
-- the last published version (read through functions/client-plans, never directly: no client policy here,
-- so a draft can't leak). Each publish is dated and says what changed.
-- Guides are her library (written in her voice); a guide shared with several clients is copied into
-- each one's Blueprint as its own section.
-- ─────────────────────────────────────────────────────────────
create table if not exists client_blueprints (
  email text primary key check (email = lower(email)),
  name text,
  enrolled boolean not null default true,
  draft jsonb,                       -- what she's working on (only she sees it)
  draft_saved_at timestamptz,
  published jsonb,                   -- what the client sees
  published_at timestamptz,
  version int not null default 0,
  changes jsonb not null default '[]',   -- [{ at, version, text }] newest first: the dated "What changed" notes
  created_at timestamptz not null default now()
);
alter table client_blueprints enable row level security;   -- no policies: only the edge functions read or write it

create table if not exists blueprint_guides (
  id text primary key,               -- e.g. "what-to-expect", or "g-…" for one she adds
  title text not null,
  body text not null,
  sort int not null default 100,
  updated_at timestamptz not null default now()
);
alter table blueprint_guides enable row level security;    -- no policies: her library, through the edge functions
alter table blueprint_guides add column if not exists starter boolean;   -- one of her starting guides (null = the default for that guide)

-- Message Evelyn: the thread is the questions table (Ask Lumevina's), so her replies, the reminders and the
-- drafts already work. source marks where it came from; a message she starts has from_evelyn = true.
alter table questions add column if not exists source text not null default 'chat';
alter table questions add column if not exists from_evelyn boolean not null default false;

-- ── Table permissions (Dec 7 2026) ──
-- Newer Supabase projects don't grant the API roles access to tables made in SQL, so the edge functions
-- (service_role) were refused ("permission denied for table products"). The server role gets full access;
-- signed-in clients only reach tables whose row-level policies limit them to their own rows; anon only the
-- public views and site settings granted above. Safe to re-run.
grant usage on schema public to service_role, authenticated, anon;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select, update on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select, update on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;
grant select on bookings, client_memory, client_plans, client_profiles, contacts, membership_ledger, memberships, orders, questions, rewards_ledger, shipments, site_settings to authenticated;
grant select, insert, update, delete on clients, intake_forms, push_tokens to authenticated;

-- Local pickup scheduling (Dec 7 2026): the day and window the client chose at checkout (or changed to from the
-- "Change pickup time" link in their email), and the private code in that link. functions/_shared/pickup.ts.
alter table public.orders add column if not exists pickup_day date, add column if not exists pickup_window text, add column if not exists pickup_token text;
create unique index if not exists orders_pickup_token_idx on public.orders (pickup_token) where pickup_token is not null;

-- ─────────────────────────────────────────────────────────────
-- Website visits (Dec 8 2026): one row per page load of the public site (js/visits.js → functions/track), read by
-- Studio → Website visits. No names, emails, IP addresses or cookies: `visitor` is a one-way hash of a random id kept in
-- that browser and the day, so it counts unique visitors per day and can't follow anyone from one day to the next.
-- Written only by functions/track and read only by functions/studio (service role).
-- ─────────────────────────────────────────────────────────────
create table if not exists page_views (
  id uuid primary key,                            -- made by the browser for this page load
  at timestamptz not null default now(),
  page text not null,                             -- '/', '/school.html', '/privacy.html', '/404.html'
  source text not null,                           -- instagram | facebook | google | tiktok | yelp | glossgenius | email | other | direct
  ref_host text,                                  -- the site they came from, when there is one
  device text not null check (device in ('phone', 'tablet', 'computer')),
  visitor text not null,
  is_return boolean not null default false,       -- this browser had visited before today
  sections text[] not null default '{}',          -- the parts of the page that came on screen (shop, book, services, ...)
  seconds int,                                    -- time on the page while it was in front of them
  updated_at timestamptz
);
create index if not exists page_views_recent on page_views (at desc);
alter table page_views enable row level security;

-- Dec 9 2026: the chat sends "personal" messages and Studio raises "consult" and "error" alerts, which the rules above
-- refused on a database made before them (the create table lines don't change an existing table). Re-running is safe.
alter table questions drop constraint if exists questions_kind_check;
alter table questions add constraint questions_kind_check
  check (kind in ('urgent', 'reaction', 'pregnancy', 'medication', 'condition', 'skin', 'personal', 'request', 'other'));
alter table studio_alerts drop constraint if exists studio_alerts_kind_check;
alter table studio_alerts add constraint studio_alerts_kind_check
  check (kind in ('order', 'question', 'low_stock', 'gift', 'test', 'booking', 'cancel', 'member', 'waitlist', 'consult', 'error'));

-- Dec 11 2026: why Evelyn closed a day or blocked some hours ("Gym", "Lash appointment", her own words), from
-- Studio → Calendar. Private: her hours live in site_settings, which the website reads, so the reasons sit here,
-- read and written only by functions/studio (service role). No policies: the website can't see them.
create table if not exists studio_day_notes (
  date date not null,
  slot text not null check (slot = 'day' or slot ~ '^\d{1,4}-\d{1,4}$'),   -- 'day' (the whole day) or '600-690' (a block)
  reason text not null check (length(reason) between 1 and 80),
  updated_at timestamptz not null default now(),
  primary key (date, slot)
);
alter table studio_day_notes enable row level security;

-- ─────────────────────────────────────────────────────────────────────────────
-- Skin School enrollments (Dec 14 2026). One row per paid enrollment, written by the
-- stripe-webhook (checkout metadata kind = "course"). Read only by the `course` function
-- with the service key: no policies, so the browser can never read or write it.
-- The offer itself (open or not, price, seats, access length) is site_settings key "course".
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists course_enrollments (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text,
  cohort text not null default 'first',
  status text not null default 'paid' check (status in ('paid', 'refunded')),
  amount_cents integer not null default 0,
  stripe_session text unique,
  stripe_payment_intent text,
  stripe_customer text,
  access_until timestamptz not null,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists course_enrollments_email on course_enrollments (email);
create index if not exists course_enrollments_pi on course_enrollments (stripe_payment_intent);
alter table course_enrollments enable row level security;
