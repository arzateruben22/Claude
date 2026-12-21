-- Private car-only test rooms. No account is enrolled by this migration.
-- Supabase Auth admins provision a filtered, unique app_metadata.drive_handle.
-- Never use raw_user_meta_data, a display name in a save or a client-supplied id.
create table if not exists public.oc_drive_slots (
  owner uuid primary key references auth.users(id) on delete cascade,
  id uuid not null unique default gen_random_uuid(),
  handle text not null check (handle ~ '^[a-zA-Z0-9_]{3,16}$'),
  lease integer not null default 0,
  room text,
  seen timestamptz not null,
  last_pose timestamptz,
  motion jsonb,
  credits double precision not null default 3,
  last_join timestamptz,
  joins double precision not null default 4,
  last_action timestamptz
);
create unique index if not exists oc_drive_handle on public.oc_drive_slots(lower(handle));
create index if not exists oc_drive_room on public.oc_drive_slots(room,seen);
create table if not exists public.oc_drive_safety (
  owner uuid not null references auth.users(id) on delete cascade,
  peer uuid not null references auth.users(id) on delete cascade,
  blocked boolean not null default false,
  reason text check (reason in ('abuse','safety','spam')),
  reported_at timestamptz,
  primary key(owner,peer)
);
alter table public.oc_drive_slots enable row level security;
alter table public.oc_drive_safety enable row level security;
revoke all on public.oc_drive_slots, public.oc_drive_safety from public, anon, authenticated;
grant select,delete on public.oc_drive_slots, public.oc_drive_safety to service_role;

-- Clients subscribe only to their inbox, never to a room-wide feed. Also
-- restrict broader Realtime grants that may already exist for other features.
create or replace function public.oc_drive_inbox()
returns boolean language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.oc_drive_slots s join public.ultra_policy p on p.user_id = s.owner
    where s.owner=auth.uid() and s.room is not null and s.seen > now()-interval '3 seconds'
      and p.age_band >= 13 and not ('social'=any(p.disabled))
      and realtime.topic()='oc-drive:'||s.id::text||':'||s.lease::text
  )
$$;
revoke all on function public.oc_drive_inbox() from public, anon;
grant execute on function public.oc_drive_inbox() to authenticated;
drop policy if exists oc_drive_read on realtime.messages;
drop policy if exists oc_drive_isolated on realtime.messages;
drop policy if exists oc_drive_server_only on realtime.messages;
create policy oc_drive_read on realtime.messages for select to authenticated
  using (extension='broadcast' and public.oc_drive_inbox());
create policy oc_drive_isolated on realtime.messages as restrictive for select to authenticated
  using (realtime.topic() not like 'oc-drive:%' or (extension='broadcast' and public.oc_drive_inbox()));
create policy oc_drive_server_only on realtime.messages as restrictive for insert to anon, authenticated
  with check (realtime.topic() not like 'oc-drive:%');
drop policy if exists oc_drive_no_anon on realtime.messages;
create policy oc_drive_no_anon on realtime.messages as restrictive for select to anon
  using (realtime.topic() not like 'oc-drive:%');

create or replace function public.oc_drive_ticket()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid := auth.uid();
  alias text;
  fresh uuid;
begin
  select u.raw_app_meta_data->>'drive_handle' into alias
  from auth.users u join public.ultra_policy p on p.user_id=u.id
  where u.id=uid and p.age_band>=13 and not ('social'=any(p.disabled));
  if alias is null or alias !~ '^[A-Za-z0-9_]{3,16}$' then return null; end if;
  -- Prune stale movement even if the owner's scheduled cleanup hasn't run.
  delete from public.oc_drive_slots where seen<now()-interval '1 minute';
  insert into public.oc_drive_slots as s(owner,handle,seen) values(uid,alias,now())
    on conflict(owner) do update set id=gen_random_uuid(), handle=excluded.handle,
      seen=now(), room=null, lease=0, last_pose=null, motion=null, credits=3, last_join=null, joins=4
    where s.seen<=now()-interval '3 seconds'
    returning id into fresh;
  if fresh is null then return null; end if;
  return jsonb_build_object('id',fresh,'handle',alias);
end;
$$;

-- Rely on server time and auth.uid(). Each accepted tick fans out to at most
-- eight other inboxes. No client INSERT policy for Realtime or direct writes.
create or replace function public.oc_drive(p_id uuid,p_room text,p_lease integer,p_op text,p_data jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  s public.oc_drive_slots%rowtype;
  dest public.oc_drive_slots%rowtype;
  ts timestamptz;
  dt double precision;
  elapsed double precision;
  dist double precision;
  packet jsonb;
  val text;
begin
  if uid is null or p_id is null or p_room is null or p_lease is null or p_lease<1
    or p_room not in ('drive:anaheim','drive:i-5','drive:i-405','drive:ca-91','drive:ca-55',
                      'drive:ca-57','drive:ca-22','drive:ca-73','drive:ca-133','drive:ca-241','drive:ca-261')
    or p_op is null or p_op not in ('join','leave','pose','block','report')
    or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>512 then return false;
  end if;
  select a.* into s from public.oc_drive_slots a join public.ultra_policy p on p.user_id=a.owner
    join auth.users u on u.id=a.owner
    where a.owner=uid and a.id=p_id and p.age_band>=13 and not ('social'=any(p.disabled))
      and u.raw_app_meta_data->>'drive_handle'=a.handle for update of a;
  if not found then return false; end if;
  ts:=clock_timestamp();
  if p_op='join' then
    if p_data<>'{}'::jsonb or p_lease<=s.lease then return false; end if;
    -- Allow quick interchanges, but never unbounded join/leave fan-out.
    if s.last_join is not null then
      s.joins:=least(4,s.joins+extract(epoch from ts-s.last_join));
      if s.joins<1 then return false; end if;
    end if;
    -- Serialize admission in the destination room so the last seat cannot be taken twice.
    perform pg_advisory_xact_lock(hashtext(p_room));
    if (select count(*) from public.oc_drive_slots where room=p_room and owner<>uid
          and seen>ts-interval '3 seconds')>=9 then return false; end if;
    update public.oc_drive_slots set lease=p_lease,room=p_room,seen=ts,
      last_join=ts,joins=s.joins-1 where owner=uid;
    return true;
  end if;
  if s.room is distinct from p_room or s.lease<>p_lease then return false; end if;
  if p_op='leave' then
    if p_data<>'{}'::jsonb then return false; end if;
    update public.oc_drive_slots set room=null, seen=ts where owner=uid;
  elsif s.seen<=ts-interval '3 seconds' then
    return false;
  elsif p_op='pose' then
    if (p_data - array['x','y','z','h','v','car','paint','t','seq'])<>'{}'::jsonb
      or jsonb_typeof(p_data->'car') is distinct from 'string'
      or p_data->>'car' not in ('rossini-gt','rossini-brio','rossini-corsa','rossini-scarlatta','vela-e','oc-hyper')
      then return false; end if;
    foreach val in array array['x','y','z','h','v','paint','t','seq'] loop
      if jsonb_typeof(p_data->val) is distinct from 'number' then return false; end if;
    end loop;
    if abs((p_data->>'x')::numeric)>60000 or abs((p_data->>'z')::numeric)>60000
      or (p_data->>'y')::numeric not between -200 and 1500 or abs((p_data->>'h')::numeric)>3.141592653589793
      or (p_data->>'v')::numeric not between -40 and 170
      or (p_data->>'t')::numeric not between 0 and 9007199254740991
      or (p_data->>'seq')::numeric not between 1 and 2147483647
      or trunc((p_data->>'seq')::numeric)<>(p_data->>'seq')::numeric
      or (p_data->>'paint')::numeric not between 0 and 16777215
      or trunc((p_data->>'paint')::numeric)<>(p_data->>'paint')::numeric then return false; end if;
    if s.motion is not null then
      elapsed:=extract(epoch from ts-s.last_pose);
      s.credits:=least(3,s.credits+4*elapsed);
      if s.credits<1 then return true; end if; -- discard a burst without queuing stale frames
      dt:=least(elapsed+0.1,((p_data->>'t')::numeric-(s.motion->>'t')::numeric)/1000);
      if dt<=0 or (p_data->>'seq')::numeric<=(s.motion->>'seq')::numeric
        or p_data->>'car'<>s.motion->>'car' then return false; end if;
      dist:=sqrt(((p_data->>'x')::numeric-(s.motion->>'x')::numeric)^2+
                 ((p_data->>'y')::numeric-(s.motion->>'y')::numeric)^2+
                 ((p_data->>'z')::numeric-(s.motion->>'z')::numeric)^2);
      if abs((p_data->>'v')::numeric-(s.motion->>'v')::numeric)>8+50*dt
        or dist>2+dt*least(170,abs((s.motion->>'v')::numeric)+8+20*dt)
        or abs((p_data->>'y')::numeric-(s.motion->>'y')::numeric)>2+dt*35 then return false; end if;
    end if;
    update public.oc_drive_slots set last_pose=ts,seen=ts,credits=s.credits-1,motion=p_data where owner=uid;
    packet:=p_data||jsonb_build_object('id',s.id,'handle',s.handle,'mode','free','talking',false,'voice',false);
  else
    if s.last_action>ts-interval '200 milliseconds' or jsonb_typeof(p_data->'to') is distinct from 'string' then return false; end if;
    select * into dest from public.oc_drive_slots where id::text=p_data->>'to' and owner<>uid
        and room=p_room and seen>ts-interval '3 seconds';
    if not found then return false; end if;
    if p_op='report' then
      if (p_data-array['to','reason'])<>'{}'::jsonb or jsonb_typeof(p_data->'reason') is distinct from 'string'
        or p_data->>'reason' not in ('abuse','safety','spam') then return false; end if;
      insert into public.oc_drive_safety(owner,peer,reason,reported_at)
        values(uid,dest.owner,p_data->>'reason',ts)
        on conflict(owner,peer) do update set reason=excluded.reason, reported_at=ts;
    else
      if (p_data-array['to','on'])<>'{}'::jsonb or jsonb_typeof(p_data->'on') is distinct from 'boolean' then return false; end if;
      insert into public.oc_drive_safety(owner,peer,blocked)
        values(uid,dest.owner,(p_data->>'on')::boolean)
        on conflict(owner,peer) do update set blocked=excluded.blocked;
      perform realtime.send(jsonb_build_object('room',p_room,'op','block','from',s.id,'data',p_data->'on'),
        'oc-drive','oc-drive:'||dest.id::text||':'||dest.lease::text,true);
    end if;
    update public.oc_drive_slots set last_action=ts where owner=uid;
    return true;
  end if;
  for dest in
    select a.* from public.oc_drive_slots a join public.ultra_policy p on a.owner=p.user_id
      where a.owner<>uid and a.room=p_room and a.seen>ts-interval '3 seconds'
      and p.age_band>=13 and not ('social'=any(p.disabled))
      and not exists (select from public.oc_drive_safety b where b.blocked and
          ((b.owner=uid and b.peer=a.owner) or (b.owner=a.owner and b.peer=uid)))
  loop
    perform realtime.send(jsonb_build_object('room',p_room,'op',p_op,'from',s.id,'data',packet),
      'oc-drive','oc-drive:'||dest.id::text||':'||dest.lease::text,true);
  end loop;
  return true;
end;
$$;

revoke all on function public.oc_drive_ticket(), public.oc_drive(uuid,text,integer,text,jsonb) from public, anon;
grant execute on function public.oc_drive_ticket(), public.oc_drive(uuid,text,integer,text,jsonb) to authenticated;
