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
