-- Row-level security probe for 0001_oc_ultra_store.sql, 0002_founder_serials.sql and 0008_founder_200.sql (run-local.sh).
-- Each refused write below is expected.
\set ON_ERROR_STOP 0
\set A '11111111-1111-1111-1111-111111111111'
\set B '22222222-2222-2222-2222-222222222222'
-- the webhook (service role) writes a purchase and entitlements for A and one for B
set role service_role;
insert into purchases (user_id, sku, stripe_session_id, stripe_payment_intent, amount_cents, currency) values (:'A', 'founder-pack-2026', 'cs_test_A1', 'pi_A1', 1000, 'usd'), (:'B', 'paint-pack-coast', 'cs_test_B1', 'pi_B1', 300, 'usd');
insert into purchases (user_id, sku, stripe_session_id, amount_cents) values (:'A', 'founder-pack-2026', 'cs_test_A1', 1000) on conflict (stripe_session_id) do nothing;
select 'service: purchases rows = ' || count(*) from purchases;
insert into entitlements (user_id, entitlement, sku) values (:'A', 'paint-founders-sunset', 'founder-pack-2026'), (:'B', 'paint-laguna-tidepool', 'paint-pack-coast');
reset role;
-- player A
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select 'A sees purchases: ' || string_agg(stripe_session_id, ',') from purchases;
select 'A sees entitlements: ' || string_agg(entitlement, ',') from entitlements;
insert into entitlements (user_id, entitlement, sku) values (:'A', 'paint-405-midnight', 'x');
insert into purchases (user_id, sku, stripe_session_id, amount_cents) values (:'A', 'x', 'cs_fake', 0);
update entitlements set revoked_at = null where true;
delete from entitlements where true;
select 'A entitlements after write attempts: ' || count(*) from entitlements;
insert into profiles (id, is_13_plus) values (:'A', true) on conflict (id) do update set id = excluded.id, is_13_plus = excluded.is_13_plus;
insert into profiles (id, is_13_plus) values (:'A', true) on conflict (id) do update set id = excluded.id, is_13_plus = excluded.is_13_plus;
select 'A profile: ' || is_13_plus from profiles;
insert into profiles (id, is_13_plus) values (:'B', true);
select 'A reads waitlist: ' || count(*) from waitlist;
reset role;
-- an anonymous visitor
set role anon; reset request.jwt.claims;
insert into waitlist (email, zip) values ('fan@example.com', '92805');
insert into waitlist (email, zip, referral_code) values ('cheat@example.com', '92805', 'aaaaaaaaaa');
insert into waitlist (email, zip) values ('bad-email', '92805');
insert into waitlist (email, zip) values ('fan2@example.com', 'ABCDE');
select 'anon reads waitlist: ' || count(*) from waitlist;
select 'anon reads purchases: ' || count(*) from purchases;
select 'anon reads invite codes: ' || count(*) from invite_codes;
insert into profiles (id, is_13_plus) values (:'A', true);
reset role;
select 'waitlist rows (owner view): ' || count(*) || ', referral code ' || min(referral_code) from waitlist;
-- refunds: service role marks refunded and revokes
set role service_role;
update purchases set status = 'refunded', refunded_at = now() where stripe_payment_intent = 'pi_A1';
update entitlements set revoked_at = now() where user_id = :'A' and entitlement in ('paint-founders-sunset') and revoked_at is null;
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select 'A live entitlements after refund: ' || count(*) from entitlements where revoked_at is null;
-- ------------------------------------------------------------------------------------------- 0002: serial numbers
-- the webhook (service role) records an OC Hypercar Founder Edition purchase for A and one for B, and settles each through
-- settle_purchase (0008; it took assign_serial's place), which grants the car and gives the number (a second call for the
-- same purchase gets the same number)
set role service_role;
insert into purchases (user_id, sku, stripe_session_id, stripe_payment_intent, amount_cents, currency) values (:'A', 'hypercar-founder', 'cs_test_A2', 'pi_A2', 2499, 'usd'), (:'B', 'hypercar-founder', 'cs_test_B2', 'pi_B2', 2499, 'usd');
select 'service: settle_purchase for A = ' || settle_purchase((select id from purchases where stripe_session_id = 'cs_test_A2'), array['car-oc-hyper'])::text;
select 'service: settle_purchase for B = ' || settle_purchase((select id from purchases where stripe_session_id = 'cs_test_B2'), array['car-oc-hyper'])::text;
select 'service: settle_purchase for A again = ' || settle_purchase((select id from purchases where stripe_session_id = 'cs_test_A2'), array['car-oc-hyper'])::text;
reset role;
-- player A: reads their own number (in serials and on the entitlement row) and nothing else; every write and call is refused
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select 'A sees serials: ' || coalesce(string_agg(serial::text, ','), 'none') from serials;
select 'A sees the number on the car row: ' || coalesce(serial::text, 'none') from entitlements where entitlement = 'car-oc-hyper';
select 'A reads serial_counters: ' || count(*) from serial_counters;
insert into serials (sku, serial, user_id) values ('hypercar-founder', 99, :'A');
update serials set retired_at = now() where true;
delete from serials where true;
update serial_counters set next = 1 where true;
update entitlements set serial = 1 where entitlement = 'car-oc-hyper';
select settle_purchase((select id from purchases where stripe_session_id = 'cs_test_A2'), array['car-oc-hyper']);
select retire_serial();
select 'A serials after write attempts: ' || coalesce(string_agg(serial || case when retired_at is null then ' live' else ' retired' end, ','), 'none') from serials;
reset role;
-- an anonymous visitor: nothing at all
set role anon; reset request.jwt.claims;
select 'anon reads serials: ' || count(*) from serials;
select 'anon reads serial_counters: ' || count(*) from serial_counters;
insert into serials (sku, serial, user_id) values ('hypercar-founder', 98, :'A');
update serial_counters set next = 1 where true;
select settle_purchase('00000000-0000-0000-0000-000000000000', array['car-oc-hyper']);
select retire_serial();
reset role;
-- a refund (service role) retires A's number and clears it from A's car row; B's stays
set role service_role;
update purchases set status = 'refunded', refunded_at = now() where stripe_session_id = 'cs_test_A2';
reset role;
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select 'A serials after refund: ' || string_agg(serial || case when retired_at is null then ' live' else ' retired' end, ',') from serials;
select 'A car row after refund: ' || coalesce(serial::text, 'no number') from entitlements where entitlement = 'car-oc-hyper';
reset role;
select 'ledger (owner view): ' || string_agg(serial || case when retired_at is null then ' live' else ' retired' end, ', ' order by serial) || '; counter next ' || (select next from serial_counters where sku = 'hypercar-founder') from serials;
-- ------------------------------------------------------------------------------------------- 0008: the 333 and their holds
-- the checkout function (service role) holds a number for B, who already has one (refused), and for a new player, C
\set C '33333333-3333-3333-3333-333333333333'
insert into auth.users values (:'C', 'c@example.com') on conflict do nothing;
set role service_role;
select 'service: a hold for B, who has a number = ' || take_hold(:'B', 'hypercar-founder', 'web', 2700)::text;
select 'service: a hold for C = ' || (take_hold(:'C', 'hypercar-founder', 'web', 2700) ? 'hold');
select 'service: holds live = ' || count(*) from serial_holds where expires_at > now();
reset role;
-- player A: can't read, take, move, extend or drop a hold, theirs or anyone's, and can't run any of its functions. The
-- count is the one thing they may read
set role authenticated; set request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';
select 'A reads the count: ' || founder_left();
select 'A reads holds: ' || count(*) from serial_holds;
insert into serial_holds (sku, user_id, hold, channel, taken_at, expires_at, tries, tries_from) values ('hypercar-founder', :'A', '00000000-0000-0000-0000-00000000000a', 'web', now(), now() + interval '1 year', 1, now());
update serial_holds set user_id = :'A' where user_id = :'C';
update serial_holds set expires_at = now() + interval '1 year' where true;
delete from serial_holds where true;
select take_hold(:'A', 'hypercar-founder', 'web', 7200);
select take_hold(:'C', 'hypercar-founder', 'web', 7200);
select hold_page('00000000-0000-0000-0000-00000000000a', 'cs_mine');
select release_hold('00000000-0000-0000-0000-00000000000a');
select 'A reads the owner''s Apple list: ' || count(*) from apple_no_number;
select 'A reads the payments without an account: ' || count(*) from apple_no_account;
select 'A reads the run at a glance: ' || count(*) from founder_watch;
select late_pages('hypercar-founder');
select founder_count();
select give_items(:'A', 'hypercar-founder', array['plaque-founder-edition'], false, 7);
select take_back((select id from purchases where stripe_session_id = 'cs_test_A2'), array['car-oc-hyper'], '{}');
select clear_test_items();
update entitlements set test = false where true;
update purchases set settled_at = null, status = 'paid' where true;
reset role;
-- an anonymous visitor: the count, and nothing else
set role anon; reset request.jwt.claims;
select 'anon reads the count: ' || founder_left();
select 'anon reads holds: ' || count(*) from serial_holds;
select take_hold('00000000-0000-0000-0000-000000000000', 'hypercar-founder', 'web', 60);
select release_hold(null, 'cs_any');
select 'anon reads the owner''s Apple list: ' || count(*) from apple_no_number;
select 'anon reads the run at a glance: ' || count(*) from founder_watch;
select late_pages('hypercar-founder');
select give_items(:'A', 'hypercar-founder', array['plaque-founder-edition'], false);
select clear_test_items();
reset role;
-- the run is 333, whoever edits it (the owner's own role here): the counter's cap, and a number past it
update serial_counters set cap = 334 where sku = 'hypercar-founder';
update serial_counters set cap = null where sku = 'hypercar-founder';
update serial_counters set next = 335 where sku = 'hypercar-founder';
insert into serials (sku, serial) values ('hypercar-founder', 334);
select 'the run (owner view): cap ' || cap || ', next ' || next || '; left ' || founder_left() from serial_counters where sku = 'hypercar-founder';
