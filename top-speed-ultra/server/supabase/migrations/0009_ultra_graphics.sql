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
