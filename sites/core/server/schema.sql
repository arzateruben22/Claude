/* The business core: every table, for Postgres.

   WHO CAN REACH THESE TABLES

   Nobody, through Supabase's public API. Every table below has row level
   security switched on and has no policy, so the answer to every request
   that comes in through the API is "no rows" or "not allowed". On top of
   that, every privilege is taken away from the API roles (anon and
   authenticated, and service_role as well), so no key reaches a table
   through the REST or GraphQL API, not even the secret one.

   The server functions connect with the database URL, as the role that owns
   these tables. They are the only door. Each function goes through
   store-pg.mjs, which adds the shop to every query.

   Supabase's advisor will list "RLS enabled, no policy" for each table.
   That is the intent. Do not add a policy to make the note go away.

   HOW TO RUN IT

   On a new Supabase project: paste this file into the SQL editor and run it.
   With psql:  psql "$SUPABASE_DB_URL" -1 -v ON_ERROR_STOP=1 -f schema.sql
   On plain Postgres 16 (tests): run test/supabase-stub.sql first.
   It is safe to run this file again. It only creates what is missing.

   WHAT MUST STAY TRUE

   One table per entry in ../tables.js, with the same field names. A test
   (test/store-pg.test.mjs) compares the two and fails on any difference.
   Types:  text -> text          int  -> integer         num  -> double precision
           bool -> boolean       time -> timestamptz     date -> date
           json -> jsonb
   Every table has the key (shop_id, id). One database holds many shops.
   Money is whole cents. The defaults repeat the ones in tables.js, for rows
   written by hand; the store sends every field itself.
*/

-- btree_gist lets one constraint mix "the same resource" with "overlapping
-- times". Supabase keeps extensions in their own schema; plain Postgres has
-- no such schema, so there it goes to the default one.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'extensions') then
    create extension if not exists btree_gist with schema extensions;
  else
    create extension if not exists btree_gist;
  end if;
end
$$;


-- ---------------------------------------------------------------------------
-- The shop and the people who work there
-- ---------------------------------------------------------------------------

-- One row per shop: id is the id from shop.js.
create table if not exists public.shops (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  config     jsonb,
  live_queue jsonb,
  constraint shops_pkey primary key (shop_id, id)
);

create table if not exists public.staff (
  id          text        not null,
  shop_id     text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  user_id     text,
  email       text,
  name        text,
  role        text        default 'staff',
  resource_id text,
  active      boolean     default true,
  constraint staff_pkey primary key (shop_id, id),
  constraint staff_role_check check (role in ('owner', 'staff'))
);
create unique index if not exists staff_email_key
  on public.staff (shop_id, email) where email is not null;
-- Every signed-in request asks "is this user on the staff of this shop".
create index if not exists staff_user_idx
  on public.staff (shop_id, user_id) where user_id is not null;


-- ---------------------------------------------------------------------------
-- The client book
-- ---------------------------------------------------------------------------

create table if not exists public.clients (
  id            text        not null,
  shop_id       text        not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  user_id       text,
  name          text,
  email         text,
  email_lc      text,
  phone         text,
  phone_digits  text,
  summary       text,
  tags          jsonb       default '[]'::jsonb,
  marketing_ok  boolean     default false,
  customer_id   text,
  last_visit_at timestamptz,
  sample        boolean     default false,
  constraint clients_pkey primary key (shop_id, id)
);
-- One client per email address in a shop.
create unique index if not exists clients_email_lc_key
  on public.clients (shop_id, email_lc) where email_lc is not null;
create index if not exists clients_phone_idx
  on public.clients (shop_id, phone_digits);
create index if not exists clients_user_idx
  on public.clients (shop_id, user_id) where user_id is not null;

-- A card kept on file. Only what the payment provider calls it, never a number.
create table if not exists public.cards (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id  text,
  pm         text,
  brand      text,
  last4      text,
  exp_month  integer,
  exp_year   integer,
  is_default boolean     default true,
  constraint cards_pkey primary key (shop_id, id)
);
create unique index if not exists cards_client_id_pm_key
  on public.cards (shop_id, client_id, pm) where client_id is not null and pm is not null;
create index if not exists cards_client_idx
  on public.cards (shop_id, client_id);

create table if not exists public.client_notes (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id  text,
  body       text,
  pinned     boolean     default false,
  by_staff   text,
  constraint client_notes_pkey primary key (shop_id, id)
);
create index if not exists client_notes_client_idx
  on public.client_notes (shop_id, client_id);

create table if not exists public.photos (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id  text,
  booking_id text,
  kind       text        default 'after',
  caption    text,
  path       text,
  width      integer,
  height     integer,
  public     boolean     default false,
  consent_at timestamptz,
  by_staff   text,
  constraint photos_pkey primary key (shop_id, id),
  constraint photos_kind_check check (kind in ('before', 'after', 'reference'))
);
create index if not exists photos_client_idx
  on public.photos (shop_id, client_id);


-- ---------------------------------------------------------------------------
-- Bookings, and the time they occupy
-- ---------------------------------------------------------------------------

create table if not exists public.bookings (
  id            text        not null,
  shop_id       text        not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  ref           text,
  client_id     text,
  status        text        default 'pending',
  mode          text,
  start_at      timestamptz,
  end_at        timestamptz,
  resource_id   text,
  party_size    integer     default 1,
  lines         jsonb,
  quote         jsonb,
  answers       jsonb,
  note          text,
  zone          text,
  address       jsonb,
  source        text        default 'site',
  hold_until    timestamptz,
  manage_hash   text,
  idem          text,
  extras        jsonb       default '[]'::jsonb,
  visit_notes   text,
  visit_data    jsonb,
  cancelled_at  timestamptz,
  cancel_reason text,
  reminded_at   timestamptz,
  sample        boolean     default false,
  constraint bookings_pkey primary key (shop_id, id),
  constraint bookings_status_check check
    (status in ('pending', 'confirmed', 'arrived', 'done', 'cancelled', 'no_show', 'expired')),
  constraint bookings_time_check check (end_at > start_at)
);
-- The same request sent twice must not make two bookings.
create unique index if not exists bookings_idem_key
  on public.bookings (shop_id, idem) where idem is not null;
create unique index if not exists bookings_manage_hash_key
  on public.bookings (shop_id, manage_hash) where manage_hash is not null;
create unique index if not exists bookings_ref_key
  on public.bookings (shop_id, ref) where ref is not null;
create index if not exists bookings_start_idx
  on public.bookings (shop_id, start_at);
create index if not exists bookings_client_idx
  on public.bookings (shop_id, client_id, start_at);
-- The sweep looks for unpaid bookings whose hold has run out. Few rows, small index.
create index if not exists bookings_pending_idx
  on public.bookings (shop_id, hold_until) where status = 'pending';

/* What is occupied: one row per resource and stretch of time.

   The store checks capacity under a lock before it writes here. The last
   constraint is the second line of defence: for a resource that takes one
   booking at a time, the database itself refuses two active rows whose times
   overlap, whatever the code above it did. A row from 10:00 to 10:30 and one
   from 10:30 to 11:00 do not overlap. */
create table if not exists public.reservations (
  id          text        not null,
  shop_id     text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  resource_id text        not null,
  start_at    timestamptz not null,
  end_at      timestamptz not null,
  units       integer     not null default 1,
  capacity    integer     not null default 1,
  exclusive   boolean     default true,
  booking_id  text,
  kind        text        default 'booking',
  note        text,
  active      boolean     default true,
  constraint reservations_pkey primary key (shop_id, id),
  constraint reservations_units_check check (units > 0),
  constraint reservations_capacity_check check (capacity > 0),
  constraint reservations_time_check check (end_at > start_at),
  constraint reservations_kind_check check (kind in ('booking', 'block')),
  constraint reservations_no_overlap exclude using gist (
    shop_id with =,
    resource_id with =,
    tstzrange(start_at, end_at) with &&
  ) where (active and exclusive)
);
-- "What overlaps this stretch of time on this resource": rows that end after it starts.
create index if not exists reservations_resource_time_idx
  on public.reservations (shop_id, resource_id, end_at);
-- Releasing a booking's time.
create index if not exists reservations_booking_idx
  on public.reservations (shop_id, booking_id) where booking_id is not null;


-- ---------------------------------------------------------------------------
-- Orders and things sold by the piece
-- ---------------------------------------------------------------------------

create table if not exists public.orders (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  number     integer,
  day        date,
  client_id  text,
  status     text        default 'pending',
  pickup_at  timestamptz,
  ready_at   timestamptz,
  lines      jsonb,
  quote      jsonb,
  note       text,
  token_hash text,
  hold_until timestamptz,
  idem       text,
  sample     boolean     default false,
  constraint orders_pkey primary key (shop_id, id),
  constraint orders_status_check check
    (status in ('pending', 'received', 'making', 'ready', 'picked_up', 'cancelled', 'expired'))
);
create unique index if not exists orders_idem_key
  on public.orders (shop_id, idem) where idem is not null;
create unique index if not exists orders_token_hash_key
  on public.orders (shop_id, token_hash) where token_hash is not null;
create index if not exists orders_day_idx
  on public.orders (shop_id, day, status);
-- How busy each pickup time is.
create index if not exists orders_pickup_idx
  on public.orders (shop_id, pickup_at);
create index if not exists orders_client_idx
  on public.orders (shop_id, client_id) where client_id is not null;
create index if not exists orders_pending_idx
  on public.orders (shop_id, hold_until) where status = 'pending';

-- id is the item id. "left" is a reserved word in SQL, so it is always quoted.
create table if not exists public.stock (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  "left"     integer,
  sold_out   boolean     default false,
  next_at    timestamptz,
  constraint stock_pkey primary key (shop_id, id),
  constraint stock_left_check check ("left" >= 0)
);


-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------

-- Gift cards, packs, plans and codes being bought.
create table if not exists public.purchases (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  client_id  text,
  kind       text,
  status     text        default 'pending',
  detail     jsonb,
  quote      jsonb,
  token_hash text,
  hold_until timestamptz,
  idem       text,
  constraint purchases_pkey primary key (shop_id, id),
  constraint purchases_kind_check check (kind in ('gift', 'pack', 'plan', 'code')),
  constraint purchases_status_check check (status in ('pending', 'paid', 'cancelled', 'refunded'))
);
create unique index if not exists purchases_idem_key
  on public.purchases (shop_id, idem) where idem is not null;
create unique index if not exists purchases_token_hash_key
  on public.purchases (shop_id, token_hash) where token_hash is not null;
create index if not exists purchases_pending_idx
  on public.purchases (shop_id, hold_until) where status = 'pending';

/* One row per attempt to take, hold or save a card, and per cash payment.

   No amount is ever below zero, and no more is captured than was asked for.
   refunded_cents is not compared with captured_cents on purpose: a cash
   payment is never "captured", and it can still be refunded. */
create table if not exists public.payments (
  id              text        not null,
  shop_id         text        not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  client_id       text,
  booking_id      text,
  order_id        text,
  purchase_id     text,
  kind            text,
  mode            text,
  status          text        default 'open',
  amount_cents    integer     default 0,
  tip_cents       integer     default 0,
  captured_cents  integer     default 0,
  refunded_cents  integer     default 0,
  currency        text        default 'usd',
  intent_id       text,
  charge_id       text,
  card_brand      text,
  card_last4      text,
  failure_code    text,
  failure_message text,
  token_hash      text,
  off_session     boolean     default false,
  by_staff        text,
  due_at          timestamptz,
  settled_at      timestamptz,
  sample          boolean     default false,
  constraint payments_pkey primary key (shop_id, id),
  constraint payments_kind_check check
    (kind in ('deposit', 'hold', 'card_setup', 'prepay', 'balance', 'fee_late_cancel', 'fee_no_show',
              'order', 'gift', 'pack', 'plan', 'code')),
  constraint payments_mode_check check
    (mode in ('pay', 'hold', 'setup', 'saved', 'cash', 'gift', 'credit')),
  constraint payments_status_check check
    (status in ('open', 'processing', 'authorized', 'succeeded', 'failed', 'canceled')),
  constraint payments_amount_check check (amount_cents >= 0),
  constraint payments_tip_check check (tip_cents >= 0),
  constraint payments_captured_check check (captured_cents >= 0),
  constraint payments_refunded_check check (refunded_cents >= 0),
  constraint payments_captured_within_amount check (captured_cents <= amount_cents)
);
-- One payment row per intent at the payment provider.
create unique index if not exists payments_intent_id_key
  on public.payments (shop_id, intent_id) where intent_id is not null;
create unique index if not exists payments_token_hash_key
  on public.payments (shop_id, token_hash) where token_hash is not null;
create index if not exists payments_booking_idx
  on public.payments (shop_id, booking_id) where booking_id is not null;
create index if not exists payments_order_idx
  on public.payments (shop_id, order_id) where order_id is not null;
create index if not exists payments_purchase_idx
  on public.payments (shop_id, purchase_id) where purchase_id is not null;
create index if not exists payments_status_idx
  on public.payments (shop_id, status, created_at);
create index if not exists payments_client_idx
  on public.payments (shop_id, client_id, created_at) where client_id is not null;

create table if not exists public.refunds (
  id           text        not null,
  shop_id      text        not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  payment_id   text,
  amount_cents integer,
  reason       text,
  status       text        default 'pending',
  refund_ref   text,
  by_staff     text,
  constraint refunds_pkey primary key (shop_id, id),
  constraint refunds_amount_check check (amount_cents >= 0)
);
create index if not exists refunds_payment_idx
  on public.refunds (shop_id, payment_id);


-- ---------------------------------------------------------------------------
-- Gift cards, packs, plans and codes
-- ---------------------------------------------------------------------------

-- A balance can be spent down to zero and never below it.
create table if not exists public.vouchers (
  id            text        not null,
  shop_id       text        not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  kind          text        default 'gift',
  code_hash     text,
  code_hint     text,
  initial_cents integer     default 0,
  balance_cents integer     default 0,
  service_id    text,
  uses_left     integer,
  purchase_id   text,
  client_id     text,
  recipient     jsonb,
  message       text,
  design        text,
  deliver_at    timestamptz,
  delivered_at  timestamptz,
  expires_at    timestamptz,
  status        text        default 'active',
  constraint vouchers_pkey primary key (shop_id, id),
  constraint vouchers_kind_check check (kind in ('gift', 'service', 'code')),
  constraint vouchers_initial_check check (initial_cents >= 0),
  constraint vouchers_balance_check check (balance_cents >= 0),
  constraint vouchers_uses_check check (uses_left >= 0)
);
create unique index if not exists vouchers_code_hash_key
  on public.vouchers (shop_id, code_hash) where code_hash is not null;
create index if not exists vouchers_client_idx
  on public.vouchers (shop_id, client_id) where client_id is not null;
create index if not exists vouchers_purchase_idx
  on public.vouchers (shop_id, purchase_id) where purchase_id is not null;

create table if not exists public.voucher_moves (
  id          text        not null,
  shop_id     text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  voucher_id  text,
  delta_cents integer     default 0,
  delta_uses  integer     default 0,
  booking_id  text,
  order_id    text,
  reason      text,
  by_staff    text,
  constraint voucher_moves_pkey primary key (shop_id, id)
);
create index if not exists voucher_moves_voucher_idx
  on public.voucher_moves (shop_id, voucher_id);

create table if not exists public.credits (
  id          text        not null,
  shop_id     text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  client_id   text,
  service_id  text,
  delta       integer,
  expires_at  timestamptz,
  purchase_id text,
  booking_id  text,
  reason      text,
  constraint credits_pkey primary key (shop_id, id)
);
create index if not exists credits_client_idx
  on public.credits (shop_id, client_id);

create table if not exists public.memberships (
  id              text        not null,
  shop_id         text        not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  client_id       text,
  plan_id         text,
  status          text        default 'incomplete',
  subscription_id text,
  period_end      timestamptz,
  purchase_id     text,
  constraint memberships_pkey primary key (shop_id, id)
);
create unique index if not exists memberships_subscription_id_key
  on public.memberships (shop_id, subscription_id) where subscription_id is not null;
create index if not exists memberships_client_idx
  on public.memberships (shop_id, client_id);

create table if not exists public.code_uses (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  code       text,
  client_id  text,
  email_lc   text,
  booking_id text,
  order_id   text,
  constraint code_uses_pkey primary key (shop_id, id)
);
-- "Has this person used this code before".
create index if not exists code_uses_code_idx
  on public.code_uses (shop_id, code, email_lc);


-- ---------------------------------------------------------------------------
-- Forms, messages, sign-in
-- ---------------------------------------------------------------------------

create table if not exists public.form_answers (
  id          text        not null,
  shop_id     text        not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  client_id   text,
  booking_id  text,
  form_id     text,
  answers     jsonb,
  signed_name text,
  signed_at   timestamptz,
  constraint form_answers_pkey primary key (shop_id, id)
);
create index if not exists form_answers_client_idx
  on public.form_answers (shop_id, client_id);

create table if not exists public.messages (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  to_email   text,
  to_phone   text,
  channel    text        default 'email',
  template   text,
  data       jsonb,
  subject    text,
  body       text,
  send_after timestamptz,
  sent_at    timestamptz,
  status     text        default 'queued',
  error      text,
  booking_id text,
  order_id   text,
  client_id  text,
  constraint messages_pkey primary key (shop_id, id),
  constraint messages_status_check check (status in ('queued', 'sent', 'held', 'failed'))
);
-- The sweep sends what is queued and due.
create index if not exists messages_queue_idx
  on public.messages (shop_id, status, send_after);

-- Sign-in links and demo sessions. Only the hash of a token is kept.
create table if not exists public.sessions (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind       text,
  subject_id text,
  token_hash text,
  expires_at timestamptz,
  used_at    timestamptz,
  constraint sessions_pkey primary key (shop_id, id),
  constraint sessions_kind_check check (kind in ('client', 'staff'))
);
create unique index if not exists sessions_token_hash_key
  on public.sessions (shop_id, token_hash) where token_hash is not null;


-- ---------------------------------------------------------------------------
-- Housekeeping
-- ---------------------------------------------------------------------------

-- Who did what in the console.
create table if not exists public.audit (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  staff_id   text,
  action     text,
  target     text,
  detail     jsonb,
  constraint audit_pkey primary key (shop_id, id)
);
create index if not exists audit_target_idx
  on public.audit (shop_id, target);

-- id is the payment provider's event id. A second copy of an event hits the key and is dropped.
create table if not exists public.events (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  type       text,
  constraint events_pkey primary key (shop_id, id)
);

-- id is the counter name (order numbers, booking references).
create table if not exists public.counters (
  id         text        not null,
  shop_id    text        not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  value      integer     default 0,
  constraint counters_pkey primary key (shop_id, id)
);

-- id is the limiter key (who, and which operation).
create table if not exists public.rate (
  id           text        not null,
  shop_id      text        not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  window_start timestamptz,
  count        integer     default 0,
  constraint rate_pkey primary key (shop_id, id)
);


-- ---------------------------------------------------------------------------
-- Close every table to the public API (see the top of this file)
-- ---------------------------------------------------------------------------

-- Row level security on, and no policy anywhere: the answer is always no.
alter table public.shops         enable row level security;
alter table public.staff         enable row level security;
alter table public.clients       enable row level security;
alter table public.cards         enable row level security;
alter table public.client_notes  enable row level security;
alter table public.photos        enable row level security;
alter table public.bookings      enable row level security;
alter table public.reservations  enable row level security;
alter table public.orders        enable row level security;
alter table public.purchases     enable row level security;
alter table public.payments      enable row level security;
alter table public.refunds       enable row level security;
alter table public.stock         enable row level security;
alter table public.vouchers      enable row level security;
alter table public.voucher_moves enable row level security;
alter table public.credits       enable row level security;
alter table public.memberships   enable row level security;
alter table public.code_uses     enable row level security;
alter table public.form_answers  enable row level security;
alter table public.messages      enable row level security;
alter table public.sessions      enable row level security;
alter table public.audit         enable row level security;
alter table public.events        enable row level security;
alter table public.counters      enable row level security;
alter table public.rate          enable row level security;

-- Supabase hands every new table in "public" to its API roles. Take it back.
revoke all on table
  public.shops, public.staff, public.clients, public.cards, public.client_notes, public.photos,
  public.bookings, public.reservations, public.orders, public.purchases, public.payments,
  public.refunds, public.stock, public.vouchers, public.voucher_moves, public.credits,
  public.memberships, public.code_uses, public.form_answers, public.messages, public.sessions,
  public.audit, public.events, public.counters, public.rate
from public, anon, authenticated, service_role;

/* Changing this file later

   "create table if not exists" does not touch a table that is already there.
   When a field is added to tables.js, add it to the table above (for new
   databases) and add a line down here (for the ones that exist), written so
   it can run twice:

     alter table public.bookings add column if not exists colour text;
*/
