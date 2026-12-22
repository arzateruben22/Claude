/* The business core: every table, for Postgres.

   WHO CAN REACH THESE TABLES

   core_app, and nobody else. It is a login role made below, and the server
   functions connect as it (CORE_DB_URL). It can read and write the tables
   here, one shop at a time, and nothing more:
     - it owns nothing, so it can not change a table or switch a rule off;
     - row level security shows it only the rows of the shop named in the
       setting core.shop_id. store-pg.mjs names it at the start of every
       transaction. With no shop named it sees no rows at all;
     - it can add to audit, voucher_moves, credits and events and read them,
       never change or remove what is there;
     - it has no way into Supabase's auth and storage schemas, or into public.

   The public API reaches nothing. The tables live in a schema of their own,
   "core". Supabase serves only the schemas listed under Settings, API,
   Exposed schemas. NEVER ADD "core" TO THAT LIST. If someone did, anon,
   authenticated and service_role still have no rights here, and row level
   security still answers them with nothing.

   The owner of the project (the role "postgres", used by Supabase's own SQL
   editor) can see everything. Its password is not used by any function.

   HOW TO RUN IT

   On a new Supabase project: paste this file into the SQL editor and run it.
   With psql:  psql "$SUPABASE_DB_URL" -1 -v ON_ERROR_STOP=1 -f schema.sql
   On plain Postgres 16 (tests): run test/supabase-stub.sql first.
   Then give core_app its password, once. It is not in this file on purpose:
   the go-live steps in ../README.md say how. Until then it can not sign in.

   It is safe to run this file again, and safe on a database that has an older
   version of it: it adds the tables, fields and indexes that are missing,
   brings the checks up to date, and leaves every row alone.

   WHAT MUST STAY TRUE

   One table per entry in ../tables.js, with the same field names. A test
   (test/store-pg.test.mjs) compares the two and fails on any difference.
   Types:  text -> text          int  -> integer         num  -> double precision
           bool -> boolean       time -> timestamptz     date -> date
           json -> jsonb
   Every table has the key (shop_id, id). Money is whole cents.
   The defaults repeat the ones in tables.js, for rows written by hand; the
   store sends every field itself.

   HOW TO CHANGE IT

   Each table is made with the four fields every table has. All the others
   are added with "add column if not exists", so one line per field serves
   new and old databases alike.
     A new field:    add its line to the table.
     A new value in a status or kind list: change the list. Each check is
                     dropped and made again on every run.
     A new default:  change the line, and add under the table
                     alter table core.x alter column y set default z;
     A new table:    copy the shape of any table here. The last part of this
                     file closes every table in the schema by itself. If the
                     table is append-only, add it to the list there.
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

-- store-pg.mjs searches names with the plain Unicode rules for capital letters.
do $$
begin
  if not exists (select 1 from pg_collation where collname = 'und-x-icu') then
    raise exception 'This database was built without ICU. The search in the client book needs it.';
  end if;
end
$$;

create schema if not exists core;

-- ---------------------------------------------------------------------------
-- The shop and the people who work there
-- ---------------------------------------------------------------------------

-- One row per shop: id is the id from shop.js.
create table if not exists core.shops (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shops_pkey primary key (shop_id, id)
);
alter table core.shops
  add column if not exists config     jsonb,
  add column if not exists live_queue jsonb;

create table if not exists core.staff (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint staff_pkey primary key (shop_id, id)
);
alter table core.staff
  add column if not exists email       text,
  add column if not exists name        text,
  add column if not exists role        text default 'staff',
  add column if not exists resource_id text,
  add column if not exists active      boolean default true,
  drop constraint if exists staff_role_check,
  add constraint staff_role_check check (role in ('owner', 'staff', 'station'));
create unique index if not exists staff_email_key
  on core.staff (shop_id, email) where email is not null;


-- ---------------------------------------------------------------------------
-- The client book
-- ---------------------------------------------------------------------------

-- One client per email address in a shop.
create table if not exists core.clients (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_pkey primary key (shop_id, id)
);
alter table core.clients
  add column if not exists name             text,
  add column if not exists email            text,
  add column if not exists email_lc         text,
  add column if not exists phone            text,
  add column if not exists phone_digits     text,
  add column if not exists address          jsonb,
  add column if not exists summary          text,
  add column if not exists tags             jsonb default '[]'::jsonb,
  add column if not exists prefs            jsonb,
  add column if not exists marketing_ok     boolean default false,
  add column if not exists marketing_at     timestamptz,
  add column if not exists marketing_source text,
  add column if not exists customer_id      text,
  add column if not exists last_visit_at    timestamptz,
  add column if not exists provisional      boolean default false,
  add column if not exists sample           boolean default false;
create unique index if not exists clients_email_lc_key
  on core.clients (shop_id, email_lc) where email_lc is not null;
create index if not exists clients_phone_idx
  on core.clients (shop_id, phone_digits);
create index if not exists clients_provisional_idx
  on core.clients (shop_id, created_at) where provisional;

create table if not exists core.vehicles (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vehicles_pkey primary key (shop_id, id)
);
alter table core.vehicles
  add column if not exists client_id  text,
  add column if not exists year       integer,
  add column if not exists make       text,
  add column if not exists model      text,
  add column if not exists color      text,
  add column if not exists plate      text,
  add column if not exists size       text,
  add column if not exists paint_code text,
  add column if not exists note       text,
  add column if not exists data       jsonb;
create index if not exists vehicles_client_idx
  on core.vehicles (shop_id, client_id);

-- A card kept on file. Only what the payment provider calls it, never a number.
create table if not exists core.cards (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cards_pkey primary key (shop_id, id)
);
alter table core.cards
  add column if not exists client_id  text,
  add column if not exists pm         text,
  add column if not exists brand      text,
  add column if not exists last4      text,
  add column if not exists exp_month  integer,
  add column if not exists exp_year   integer,
  add column if not exists is_default boolean default false,
  add column if not exists guest      boolean default false;
create unique index if not exists cards_client_id_pm_key
  on core.cards (shop_id, client_id, pm) where client_id is not null and pm is not null;
-- An earlier version had true here.
alter table core.cards alter column is_default set default false;
alter table core.cards alter column guest set default false;

create table if not exists core.client_notes (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint client_notes_pkey primary key (shop_id, id)
);
alter table core.client_notes
  add column if not exists client_id text,
  add column if not exists body      text,
  add column if not exists pinned    boolean default false,
  add column if not exists by_staff  text;
create index if not exists client_notes_client_idx
  on core.client_notes (shop_id, client_id);

create table if not exists core.photos (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint photos_pkey primary key (shop_id, id)
);
alter table core.photos
  add column if not exists client_id      text,
  add column if not exists booking_id     text,
  add column if not exists vehicle_id     text,
  add column if not exists kind           text default 'after',
  add column if not exists caption        text,
  add column if not exists path           text,
  add column if not exists width          integer,
  add column if not exists height         integer,
  add column if not exists to_client      boolean default false,
  add column if not exists public         boolean default false,
  add column if not exists public_path    text,
  add column if not exists public_caption text,
  add column if not exists consent        jsonb,
  add column if not exists by_staff       text,
  drop constraint if exists photos_kind_check,
  add constraint photos_kind_check check (kind in ('before', 'after', 'reference'));
create index if not exists photos_client_idx
  on core.photos (shop_id, client_id);
create index if not exists photos_booking_idx
  on core.photos (shop_id, booking_id) where booking_id is not null;
create index if not exists photos_public_idx
  on core.photos (shop_id, created_at) where public;

create table if not exists core.form_answers (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint form_answers_pkey primary key (shop_id, id)
);
alter table core.form_answers
  add column if not exists client_id   text,
  add column if not exists booking_id  text,
  add column if not exists form_id     text,
  add column if not exists version     integer,
  add column if not exists answers     jsonb,
  add column if not exists signed_name text,
  add column if not exists signed_at   timestamptz;
create index if not exists form_answers_client_idx
  on core.form_answers (shop_id, client_id);
create index if not exists form_answers_booking_idx
  on core.form_answers (shop_id, booking_id) where booking_id is not null;


-- ---------------------------------------------------------------------------
-- Bookings, and the time they occupy
-- ---------------------------------------------------------------------------

create table if not exists core.bookings (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint bookings_pkey primary key (shop_id, id)
);
alter table core.bookings
  add column if not exists ref           text,
  add column if not exists client_id     text,
  add column if not exists contact       jsonb,
  add column if not exists status        text default 'pending',
  add column if not exists mode          text,
  add column if not exists start_at      timestamptz,
  add column if not exists end_at        timestamptz,
  add column if not exists resource_id   text,
  add column if not exists party_size    integer default 1,
  add column if not exists lines         jsonb,
  add column if not exists quote         jsonb,
  add column if not exists answers       jsonb,
  add column if not exists note          text,
  add column if not exists zone          text,
  add column if not exists address       jsonb,
  add column if not exists vehicle_id    text,
  add column if not exists vehicle       jsonb,
  add column if not exists source        text default 'site',
  add column if not exists hold_until    timestamptz,
  add column if not exists agreed_at     timestamptz,
  add column if not exists card_id       text,
  add column if not exists manage_hash   text,
  add column if not exists link_v        integer default 1,
  add column if not exists idem          text,
  add column if not exists idem_args     text,
  add column if not exists extras        jsonb default '[]'::jsonb,
  add column if not exists visit_notes   text,
  add column if not exists visit_data    jsonb,
  add column if not exists cancelled_at  timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists cancelled_by  text,
  add column if not exists fee_done      boolean default false,
  add column if not exists hold_at       timestamptz,
  add column if not exists balance_at    timestamptz,
  add column if not exists moves         integer default 0,
  add column if not exists repeat_of     text,
  add column if not exists ip_hash       text,
  add column if not exists sample        boolean default false,
  drop constraint if exists bookings_status_check,
  add constraint bookings_status_check check (status in ('pending', 'confirmed', 'arrived', 'done', 'cancelled', 'no_show', 'expired'));
create unique index if not exists bookings_idem_key
  on core.bookings (shop_id, idem) where idem is not null;
create unique index if not exists bookings_manage_hash_key
  on core.bookings (shop_id, manage_hash) where manage_hash is not null;
create unique index if not exists bookings_ref_key
  on core.bookings (shop_id, ref) where ref is not null;
create index if not exists bookings_start_idx
  on core.bookings (shop_id, start_at);
create index if not exists bookings_client_idx
  on core.bookings (shop_id, client_id, start_at);
create index if not exists bookings_pending_idx
  on core.bookings (shop_id, hold_until) where status = 'pending';
create index if not exists bookings_hold_due_idx
  on core.bookings (shop_id, hold_at) where hold_at is not null;
create index if not exists bookings_balance_due_idx
  on core.bookings (shop_id, balance_at) where balance_at is not null;
create index if not exists bookings_ip_idx
  on core.bookings (shop_id, ip_hash) where ip_hash is not null;
create index if not exists bookings_repeat_idx
  on core.bookings (shop_id, repeat_of) where repeat_of is not null;
create index if not exists bookings_card_idx
  on core.bookings (shop_id, card_id) where card_id is not null;

/* What is occupied: one row per resource and stretch of time.

   The store checks capacity under a lock before it writes here. The
   constraint after the table is the second line of defence: for a resource
   that takes one booking at a time, the database itself refuses two active
   rows whose times overlap, whatever the code above it did. A row from 10:00
   to 10:30 and one from 10:30 to 11:00 do not overlap. */
create table if not exists core.reservations (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint reservations_pkey primary key (shop_id, id)
);
alter table core.reservations
  add column if not exists resource_id text,
  add column if not exists start_at    timestamptz,
  add column if not exists end_at      timestamptz,
  add column if not exists units       integer default 1,
  add column if not exists capacity    integer default 1,
  add column if not exists exclusive   boolean default true,
  add column if not exists booking_id  text,
  add column if not exists kind        text default 'booking',
  add column if not exists note        text,
  add column if not exists active      boolean default true,
  drop constraint if exists reservations_kind_check,
  drop constraint if exists reservations_place_check,
  drop constraint if exists reservations_time_check,
  drop constraint if exists reservations_units_check,
  drop constraint if exists reservations_capacity_check,
  add constraint reservations_kind_check check (kind in ('booking', 'block')),
  add constraint reservations_place_check check (resource_id is not null and start_at is not null and end_at is not null),
  add constraint reservations_time_check check (end_at > start_at),
  add constraint reservations_units_check check (units is not null and units > 0),
  add constraint reservations_capacity_check check (capacity is not null and capacity > 0);
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'core.reservations'::regclass and conname = 'reservations_no_overlap'
  ) then
    alter table core.reservations add constraint reservations_no_overlap exclude using gist (
      shop_id with =,
      resource_id with =,
      tstzrange(start_at, end_at) with &&
    ) where (active and exclusive);
  end if;
end
$$;
-- "What overlaps this stretch of time on this resource": rows that end after it starts.
create index if not exists reservations_resource_time_idx
  on core.reservations (shop_id, resource_id, end_at) where active;
create index if not exists reservations_booking_idx
  on core.reservations (shop_id, booking_id) where booking_id is not null;

-- People waiting for an opening on a day.
create table if not exists core.waits (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint waits_pkey primary key (shop_id, id)
);
alter table core.waits
  add column if not exists kind        text default 'visit',
  add column if not exists client_id   text,
  add column if not exists contact     jsonb,
  add column if not exists lines       jsonb,
  add column if not exists day         date,
  add column if not exists until_day   date,
  add column if not exists resource_id text,
  add column if not exists party_size  integer default 1,
  add column if not exists zone        text,
  add column if not exists status      text default 'waiting',
  add column if not exists told_at     timestamptz,
  add column if not exists token_hash  text,
  add column if not exists link_v      integer default 1,
  add column if not exists idem        text,
  add column if not exists idem_args   text,
  add column if not exists sample      boolean default false,
  drop constraint if exists waits_kind_check,
  add constraint waits_kind_check check (kind in ('visit', 'stock')),
  drop constraint if exists waits_status_check,
  add constraint waits_status_check check (status in ('waiting', 'told', 'booked', 'gone'));
create unique index if not exists waits_idem_key
  on core.waits (shop_id, idem) where idem is not null;
create unique index if not exists waits_token_hash_key
  on core.waits (shop_id, token_hash) where token_hash is not null;
create index if not exists waits_day_idx
  on core.waits (shop_id, day, status);
create index if not exists waits_client_idx
  on core.waits (shop_id, client_id) where client_id is not null;


-- ---------------------------------------------------------------------------
-- Orders and things sold by the piece
-- ---------------------------------------------------------------------------

create table if not exists core.orders (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_pkey primary key (shop_id, id)
);
alter table core.orders
  add column if not exists number        integer,
  add column if not exists day           date,
  add column if not exists client_id     text,
  add column if not exists contact       jsonb,
  add column if not exists status        text default 'pending',
  add column if not exists pickup_at     timestamptz,
  add column if not exists ready_at      timestamptz,
  add column if not exists asap          boolean default true,
  add column if not exists lines         jsonb,
  add column if not exists quote         jsonb,
  add column if not exists note          text,
  add column if not exists token_hash    text,
  add column if not exists link_v        integer default 1,
  add column if not exists hold_until    timestamptz,
  add column if not exists idem          text,
  add column if not exists idem_args     text,
  add column if not exists started_at    timestamptz,
  add column if not exists done_at       timestamptz,
  add column if not exists cancelled_at  timestamptz,
  add column if not exists cancel_reason text,
  add column if not exists source        text default 'site',
  add column if not exists ip_hash       text,
  add column if not exists sample        boolean default false,
  drop constraint if exists orders_status_check,
  add constraint orders_status_check check (status in ('pending', 'received', 'making', 'ready', 'picked_up', 'cancelled', 'expired'));
create unique index if not exists orders_idem_key
  on core.orders (shop_id, idem) where idem is not null;
create unique index if not exists orders_token_hash_key
  on core.orders (shop_id, token_hash) where token_hash is not null;
create index if not exists orders_day_idx
  on core.orders (shop_id, day, status);
create index if not exists orders_pickup_idx
  on core.orders (shop_id, pickup_at);
create index if not exists orders_client_idx
  on core.orders (shop_id, client_id, created_at) where client_id is not null;
create index if not exists orders_pending_idx
  on core.orders (shop_id, hold_until) where status = 'pending';
create index if not exists orders_ip_idx
  on core.orders (shop_id, ip_hash) where ip_hash is not null;

-- id is the item or pool id. "left" is a reserved word in SQL, so it is always quoted.
create table if not exists core.stock (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_pkey primary key (shop_id, id)
);
alter table core.stock
  add column if not exists "left"   integer,
  add column if not exists sold_out boolean default false,
  add column if not exists next_at  timestamptz,
  drop constraint if exists stock_left_check,
  add constraint stock_left_check check ("left" >= 0);


-- ---------------------------------------------------------------------------
-- Money
-- ---------------------------------------------------------------------------

-- Gift cards, packs, plans and prepaid codes being bought.
create table if not exists core.purchases (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchases_pkey primary key (shop_id, id)
);
alter table core.purchases
  add column if not exists client_id  text,
  add column if not exists contact    jsonb,
  add column if not exists kind       text,
  add column if not exists status     text default 'pending',
  add column if not exists detail     jsonb,
  add column if not exists quote      jsonb,
  add column if not exists token_hash text,
  add column if not exists link_v     integer default 1,
  add column if not exists hold_until timestamptz,
  add column if not exists idem       text,
  add column if not exists idem_args  text,
  add column if not exists ip_hash    text,
  add column if not exists sample     boolean default false,
  drop constraint if exists purchases_kind_check,
  drop constraint if exists purchases_status_check,
  add constraint purchases_kind_check check (kind in ('gift', 'pack', 'plan', 'code')),
  add constraint purchases_status_check check (status in ('pending', 'paid', 'cancelled', 'refunded'));
create unique index if not exists purchases_idem_key
  on core.purchases (shop_id, idem) where idem is not null;
create unique index if not exists purchases_token_hash_key
  on core.purchases (shop_id, token_hash) where token_hash is not null;
create index if not exists purchases_client_idx
  on core.purchases (shop_id, client_id) where client_id is not null;
create index if not exists purchases_pending_idx
  on core.purchases (shop_id, hold_until) where status = 'pending';
create index if not exists purchases_ip_idx
  on core.purchases (shop_id, ip_hash) where ip_hash is not null;

/* One row per attempt to take, hold or save a card, and per cash payment.

   No amount is ever below zero, and no more is captured than was asked for.
   refunded_cents has no upper limit here on purpose: a refund adds its amount
   first, looks at the sum, and undoes its transaction when that is too much
   (ops-pay.js). A limit here would answer the loser of two refunds at once
   with "something went wrong" instead of "this was just refunded".
   goodwill_cents is the part of refunded_cents that is not owed again, so it
   is never above it. */
create table if not exists core.payments (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payments_pkey primary key (shop_id, id)
);
alter table core.payments
  add column if not exists client_id       text,
  add column if not exists booking_id      text,
  add column if not exists order_id        text,
  add column if not exists purchase_id     text,
  add column if not exists card_id         text,
  add column if not exists voucher_id      text,
  add column if not exists kind            text,
  add column if not exists mode            text,
  add column if not exists status          text default 'open',
  add column if not exists amount_cents    integer default 0,
  add column if not exists tip_cents       integer default 0,
  add column if not exists captured_cents  integer default 0,
  add column if not exists refunded_cents  integer default 0,
  add column if not exists goodwill_cents  integer default 0,
  add column if not exists currency        text default 'usd',
  add column if not exists intent_id       text,
  add column if not exists charge_id       text,
  add column if not exists card_brand      text,
  add column if not exists card_last4      text,
  add column if not exists lapses_at       timestamptz,
  add column if not exists failure_code    text,
  add column if not exists failure_message text,
  add column if not exists tries           integer default 0,
  add column if not exists disputed        boolean default false,
  add column if not exists waived          boolean default false,
  add column if not exists token_hash      text,
  add column if not exists link_v          integer default 1,
  add column if not exists off_session     boolean default false,
  add column if not exists by_staff        text,
  add column if not exists due_at          timestamptz,
  add column if not exists settled_at      timestamptz,
  add column if not exists sample          boolean default false,
  drop constraint if exists payments_kind_check,
  drop constraint if exists payments_mode_check,
  drop constraint if exists payments_status_check,
  drop constraint if exists payments_amount_check,
  drop constraint if exists payments_tip_check,
  drop constraint if exists payments_captured_check,
  drop constraint if exists payments_refunded_check,
  drop constraint if exists payments_goodwill_check,
  add constraint payments_kind_check check (kind in ('deposit', 'hold', 'card_setup', 'prepay', 'balance', 'fee_late_cancel', 'fee_no_show', 'tip', 'order', 'gift', 'pack', 'plan', 'code')),
  add constraint payments_mode_check check (mode in ('pay', 'hold', 'setup', 'saved', 'cash', 'reader', 'gift', 'credit')),
  add constraint payments_status_check check (status in ('open', 'processing', 'authorized', 'succeeded', 'failed', 'canceled')),
  add constraint payments_amount_check check (amount_cents >= 0),
  add constraint payments_tip_check check (tip_cents >= 0),
  add constraint payments_captured_check check (captured_cents >= 0 and captured_cents <= amount_cents + tip_cents),
  add constraint payments_refunded_check check (refunded_cents >= 0),
  add constraint payments_goodwill_check check (goodwill_cents >= 0 and goodwill_cents <= refunded_cents);
create unique index if not exists payments_intent_id_key
  on core.payments (shop_id, intent_id) where intent_id is not null;
create unique index if not exists payments_token_hash_key
  on core.payments (shop_id, token_hash) where token_hash is not null;
create index if not exists payments_booking_idx
  on core.payments (shop_id, booking_id) where booking_id is not null;
create index if not exists payments_order_idx
  on core.payments (shop_id, order_id) where order_id is not null;
create index if not exists payments_purchase_idx
  on core.payments (shop_id, purchase_id) where purchase_id is not null;
create index if not exists payments_client_idx
  on core.payments (shop_id, client_id, created_at) where client_id is not null;
create index if not exists payments_card_idx
  on core.payments (shop_id, card_id) where card_id is not null;
create index if not exists payments_voucher_idx
  on core.payments (shop_id, voucher_id) where voucher_id is not null;
create index if not exists payments_status_idx
  on core.payments (shop_id, status, created_at);
create index if not exists payments_due_idx
  on core.payments (shop_id, due_at) where due_at is not null;
create index if not exists payments_made_idx
  on core.payments (shop_id, created_at);

create table if not exists core.refunds (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint refunds_pkey primary key (shop_id, id)
);
alter table core.refunds
  add column if not exists payment_id   text,
  add column if not exists amount_cents integer,
  add column if not exists reason       text,
  add column if not exists status       text default 'pending',
  add column if not exists refund_ref   text,
  add column if not exists by_staff     text,
  drop constraint if exists refunds_amount_check,
  add constraint refunds_amount_check check (amount_cents >= 0);
create index if not exists refunds_payment_idx
  on core.refunds (shop_id, payment_id);
create index if not exists refunds_made_idx
  on core.refunds (shop_id, created_at);


-- ---------------------------------------------------------------------------
-- Gift cards, packs, plans and codes
-- ---------------------------------------------------------------------------

-- A balance or a count of uses can go down to zero and never below it.
create table if not exists core.vouchers (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint vouchers_pkey primary key (shop_id, id)
);
alter table core.vouchers
  add column if not exists kind          text default 'gift',
  add column if not exists code_hash     text,
  add column if not exists code_hint     text,
  add column if not exists link_v        integer default 1,
  add column if not exists initial_cents integer default 0,
  add column if not exists balance_cents integer default 0,
  add column if not exists service_id    text,
  add column if not exists item          jsonb,
  add column if not exists uses_left     integer,
  add column if not exists per_day       integer,
  add column if not exists purchase_id   text,
  add column if not exists membership_id text,
  add column if not exists client_id     text,
  add column if not exists recipient     jsonb,
  add column if not exists message       text,
  add column if not exists design        text,
  add column if not exists deliver_at    timestamptz,
  add column if not exists delivered_at  timestamptz,
  add column if not exists expires_at    timestamptz,
  add column if not exists last_used_at  timestamptz,
  add column if not exists status        text default 'active',
  add column if not exists sample        boolean default false,
  drop constraint if exists vouchers_status_check,
  drop constraint if exists vouchers_initial_check,
  drop constraint if exists vouchers_balance_check,
  drop constraint if exists vouchers_uses_check,
  add constraint vouchers_status_check check (status in ('active', 'used', 'void', 'frozen')),
  add constraint vouchers_initial_check check (initial_cents >= 0),
  add constraint vouchers_balance_check check (balance_cents >= 0),
  add constraint vouchers_uses_check check (uses_left >= 0);
create unique index if not exists vouchers_code_hash_key
  on core.vouchers (shop_id, code_hash) where code_hash is not null;
create index if not exists vouchers_client_idx
  on core.vouchers (shop_id, client_id) where client_id is not null;
create index if not exists vouchers_purchase_idx
  on core.vouchers (shop_id, purchase_id) where purchase_id is not null;
create index if not exists vouchers_membership_idx
  on core.vouchers (shop_id, membership_id) where membership_id is not null;
create index if not exists vouchers_deliver_idx
  on core.vouchers (shop_id, deliver_at) where delivered_at is null and deliver_at is not null;

-- Added to, never changed: what went off and onto each voucher.
create table if not exists core.voucher_moves (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint voucher_moves_pkey primary key (shop_id, id)
);
alter table core.voucher_moves
  add column if not exists voucher_id  text,
  add column if not exists delta_cents integer default 0,
  add column if not exists delta_uses  integer default 0,
  add column if not exists booking_id  text,
  add column if not exists order_id    text,
  add column if not exists purchase_id text,
  add column if not exists reason      text,
  add column if not exists by_staff    text;
create index if not exists voucher_moves_voucher_idx
  on core.voucher_moves (shop_id, voucher_id);
create index if not exists voucher_moves_booking_idx
  on core.voucher_moves (shop_id, booking_id) where booking_id is not null;
create index if not exists voucher_moves_order_idx
  on core.voucher_moves (shop_id, order_id) where order_id is not null;
create index if not exists voucher_moves_purchase_idx
  on core.voucher_moves (shop_id, purchase_id) where purchase_id is not null;

-- Added to, never changed: pack and plan credits. ref makes a grant or a use count once.
create table if not exists core.credits (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint credits_pkey primary key (shop_id, id)
);
alter table core.credits
  add column if not exists client_id     text,
  add column if not exists service_id    text,
  add column if not exists delta         integer,
  add column if not exists expires_at    timestamptz,
  add column if not exists purchase_id   text,
  add column if not exists booking_id    text,
  add column if not exists membership_id text,
  add column if not exists reason        text,
  add column if not exists ref           text;
create unique index if not exists credits_ref_key
  on core.credits (shop_id, ref) where ref is not null;
create index if not exists credits_client_idx
  on core.credits (shop_id, client_id);
create index if not exists credits_booking_idx
  on core.credits (shop_id, booking_id) where booking_id is not null;
create index if not exists credits_purchase_idx
  on core.credits (shop_id, purchase_id) where purchase_id is not null;

create table if not exists core.memberships (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memberships_pkey primary key (shop_id, id)
);
alter table core.memberships
  add column if not exists client_id       text,
  add column if not exists plan_id         text,
  add column if not exists next_plan_id    text,
  add column if not exists status          text default 'incomplete',
  add column if not exists subscription_id text,
  add column if not exists period_end      timestamptz,
  add column if not exists ends_at         timestamptz,
  add column if not exists purchase_id     text,
  add column if not exists card_id         text,
  add column if not exists vehicle_id      text,
  add column if not exists sample          boolean default false,
  drop constraint if exists memberships_status_check,
  add constraint memberships_status_check check (status in ('incomplete', 'active', 'past_due', 'stopping', 'ended'));
create unique index if not exists memberships_subscription_id_key
  on core.memberships (shop_id, subscription_id) where subscription_id is not null;
create index if not exists memberships_client_idx
  on core.memberships (shop_id, client_id);
create index if not exists memberships_purchase_idx
  on core.memberships (shop_id, purchase_id) where purchase_id is not null;
create index if not exists memberships_ends_idx
  on core.memberships (shop_id, ends_at) where ends_at is not null;

-- "Has this person used this code before".
create table if not exists core.code_uses (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint code_uses_pkey primary key (shop_id, id)
);
alter table core.code_uses
  add column if not exists code        text,
  add column if not exists client_id   text,
  add column if not exists email_lc    text,
  add column if not exists booking_id  text,
  add column if not exists order_id    text,
  add column if not exists purchase_id text;
create index if not exists code_uses_code_idx
  on core.code_uses (shop_id, code, email_lc);
create index if not exists code_uses_client_idx
  on core.code_uses (shop_id, client_id) where client_id is not null;
create index if not exists code_uses_booking_idx
  on core.code_uses (shop_id, booking_id) where booking_id is not null;
create index if not exists code_uses_order_idx
  on core.code_uses (shop_id, order_id) where order_id is not null;
create index if not exists code_uses_purchase_idx
  on core.code_uses (shop_id, purchase_id) where purchase_id is not null;


-- ---------------------------------------------------------------------------
-- Messages and sign-in
-- ---------------------------------------------------------------------------

-- Which template and which rows it is about. Never the text, a link or a code.
-- The sweep sends what is queued and due.
create table if not exists core.messages (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint messages_pkey primary key (shop_id, id)
);
alter table core.messages
  add column if not exists channel     text default 'email',
  add column if not exists template    text,
  add column if not exists to_email    text,
  add column if not exists to_phone    text,
  add column if not exists data        jsonb,
  add column if not exists booking_id  text,
  add column if not exists order_id    text,
  add column if not exists purchase_id text,
  add column if not exists payment_id  text,
  add column if not exists voucher_id  text,
  add column if not exists session_id  text,
  add column if not exists client_id   text,
  add column if not exists send_after  timestamptz,
  add column if not exists sent_at     timestamptz,
  add column if not exists status      text default 'queued',
  add column if not exists error       text,
  add column if not exists tries       integer default 0,
  add column if not exists once        text,
  add column if not exists sample      boolean default false;
create unique index if not exists messages_once_key
  on core.messages (shop_id, once) where once is not null;
create index if not exists messages_queue_idx
  on core.messages (shop_id, status, send_after);
create index if not exists messages_made_idx
  on core.messages (shop_id, created_at);
create index if not exists messages_client_idx
  on core.messages (shop_id, client_id) where client_id is not null;
create index if not exists messages_booking_idx
  on core.messages (shop_id, booking_id) where booking_id is not null;
create index if not exists messages_order_idx
  on core.messages (shop_id, order_id) where order_id is not null;
create index if not exists messages_session_idx
  on core.messages (shop_id, session_id) where session_id is not null;

-- Sign-in links, staff codes and signed-in sessions. Only the hash of a token is kept.
create table if not exists core.sessions (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_pkey primary key (shop_id, id)
);
alter table core.sessions
  add column if not exists kind         text,
  add column if not exists subject_id   text,
  add column if not exists token_hash   text,
  add column if not exists expires_at   timestamptz,
  add column if not exists used_at      timestamptz,
  add column if not exists seen_at      timestamptz,
  add column if not exists idle_minutes integer,
  add column if not exists tries        integer default 0;
create unique index if not exists sessions_token_hash_key
  on core.sessions (shop_id, token_hash) where token_hash is not null;
create index if not exists sessions_subject_idx
  on core.sessions (shop_id, subject_id);
create index if not exists sessions_expires_idx
  on core.sessions (shop_id, expires_at);


-- ---------------------------------------------------------------------------
-- Housekeeping
-- ---------------------------------------------------------------------------

-- Added to, never changed: who did what in the console.
create table if not exists core.audit (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint audit_pkey primary key (shop_id, id)
);
alter table core.audit
  add column if not exists actor    text default 'staff',
  add column if not exists staff_id text,
  add column if not exists action   text,
  add column if not exists target   text,
  add column if not exists detail   jsonb;
create index if not exists audit_made_idx
  on core.audit (shop_id, created_at);
create index if not exists audit_target_idx
  on core.audit (shop_id, target);

-- Added to, never changed. id is the payment provider's event id: a second copy of an
-- event hits the key and is dropped.
create table if not exists core.events (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_pkey primary key (shop_id, id)
);
alter table core.events
  add column if not exists type text;

-- id is the counter name (order numbers, booking references).
create table if not exists core.counters (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint counters_pkey primary key (shop_id, id)
);
alter table core.counters
  add column if not exists value integer default 0;

-- id is the limiter key (who, and which operation).
create table if not exists core.rate (
  id text not null,
  shop_id text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint rate_pkey primary key (shop_id, id)
);
alter table core.rate
  add column if not exists window_start timestamptz,
  add column if not exists count        integer default 0;
create index if not exists rate_window_idx
  on core.rate (shop_id, window_start);


-- ---------------------------------------------------------------------------
-- The one role that may use the tables (see the top of this file)
-- ---------------------------------------------------------------------------

/* Made without a password, so it can not sign in until the go-live steps
   give it one. If it is there already it is left as it is, but a role with
   more power than it should have stops everything: row level security does
   not hold back a superuser or a role that may bypass it.

   Roles belong to the whole database server. Two runs at the same moment
   (tests do this) may both try to make it; the one that loses is fine. */
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'core_app') then
    create role core_app login noinherit;
  end if;
exception when duplicate_object or unique_violation then
  null;
end
$$;

do $$
begin
  if exists (
    select 1 from pg_roles where rolname = 'core_app'
      and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication or not rolcanlogin)
  ) then
    raise exception 'core_app must be a plain login role: no superuser, bypassrls, createrole, createdb or replication';
  end if;
  if exists (select 1 from pg_auth_members where member = 'core_app'::regrole) then
    raise exception 'core_app must not be a member of any other role';
  end if;
end
$$;

/* Settings that travel with the role, whatever connects as it.
   search_path is empty: every table is called by its full name, so nothing
   can be slipped in front of one. The time limits make sure that a function
   that dies half way does not keep a time slot or a gift card locked. */
do $$
begin
  if not exists (
    select 1 from pg_db_role_setting
    where setrole = 'core_app'::regrole and setdatabase = 0
      and setconfig @> array['search_path=""', 'statement_timeout=20s', 'lock_timeout=10s', 'idle_in_transaction_session_timeout=30s']
  ) then
    alter role core_app set search_path = '';
    alter role core_app set statement_timeout = '20s';
    alter role core_app set lock_timeout = '10s';
    alter role core_app set idle_in_transaction_session_timeout = '30s';
  end if;
end
$$;


-- ---------------------------------------------------------------------------
-- Close the schema to everyone, then let core_app in
-- ---------------------------------------------------------------------------

revoke all on schema core from public, anon, authenticated, service_role, core_app;
grant usage on schema core to core_app;

/* Every table in the schema, found by asking the database, so a new one can
   not be forgotten. "force" makes the rule hold for the owner of the table
   too. There is one policy, for core_app only; for everybody else the answer
   of row level security is always "nothing". */
do $$
declare
  append_only constant text[] := array['audit', 'voucher_moves', 'credits', 'events'];
  t text;
begin
  for t in
    select relname from pg_class
    where relnamespace = 'core'::regnamespace and relkind in ('r', 'p')
    order by relname
  loop
    execute format('alter table core.%I enable row level security', t);
    execute format('alter table core.%I force row level security', t);
    execute format('drop policy if exists core_app_own_shop on core.%I', t);
    execute format(
      'create policy core_app_own_shop on core.%I for all to core_app
         using (shop_id = current_setting(''core.shop_id'', true))
         with check (shop_id = current_setting(''core.shop_id'', true))', t);

    execute format('revoke all on table core.%I from public, anon, authenticated, service_role, core_app', t);
    if t = any (append_only) then
      execute format('grant select, insert on table core.%I to core_app', t);
    else
      execute format('grant select, insert, update, delete on table core.%I to core_app', t);
    end if;
  end loop;
end
$$;

/* Postgres lets every role look into "public" and make temporary tables,
   through the group everybody is in. core_app needs neither, and the only way
   to take it from one role is to take it from the group. The API roles keep
   the access to "public" that Supabase gave them. */
grant usage on schema public to anon, authenticated, service_role;
revoke all on schema public from public, core_app;
do $$
begin
  execute format('revoke temporary on database %I from public, core_app', current_database());
end
$$;

-- Prove it. A rule nobody checks is a wish.
do $$
declare
  s text;
begin
  foreach s in array array['auth', 'storage', 'public'] loop
    if to_regnamespace(s) is not null and has_schema_privilege('core_app', to_regnamespace(s)::oid, 'usage') then
      raise exception 'core_app can still look into the schema "%". Take that right away, then run this file again.', s;
    end if;
  end loop;
  select n.nspname into s from pg_namespace n where has_schema_privilege('core_app', n.oid, 'create') limit 1;
  if s is not null then
    raise exception 'core_app may still create things in the schema "%". Take that right away, then run this file again.', s;
  end if;
end
$$;
