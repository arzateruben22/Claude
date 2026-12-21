// Local SQL test. Like ultra-accounts.mjs, use PGlite 0.3.15 in tests/out/r8-db.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '../../../tests/out/r8-db/node_modules/@electric-sql/pglite/dist/index.js';

const db = new PGlite();
const read = name => readFileSync(new URL(name, import.meta.url),'utf8');
const one = async (sql, args = []) => (await db.query(sql, args)).rows[0]?.value;
const id = i => '00000000-0000-0000-0000-' + String(i).padStart(12,'0');
const room = 'drive:ca-55';
const pose = { x: 0, y: 0, z: 0, h: 0, v: 89, t: 100, car: 'oc-hyper', paint: 0x123456, seq: 1 };
const who = async i => {
  await db.exec('reset role; set role authenticated');
  await one("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({sub:id(i)})]);
};
const connect = async i => { await who(i); return one('select public.oc_drive_ticket() as value'); };
const send = async (ticket, op, data={}, lease=1, area=room) => one(
  'select public.oc_drive($1,$2,$3,$4,$5) as value', [ticket.id, area, lease, op, JSON.stringify(data)]);
const delivered = async () => {
  await db.exec('reset role');
  return (await db.query('select * from realtime.captured')).rows;
};
const enter = async i => {
  const ticket = await connect(i);
  assert.equal(await send(ticket,'join'), true);
  return ticket;
};

before(async () => {
  await db.exec(read('stub-supabase.sql'));
  // Simulate the Auth metadata and Realtime API locally. Start deliberately
  // permissive, so the restrictive policy must protect the private namespace.
  await db.exec(`
    alter table auth.users add column raw_app_meta_data jsonb;
    create schema realtime;
    create table realtime.messages(extension text);
    alter table realtime.messages enable row level security;
    grant usage on schema realtime to authenticated,anon;
    grant select,insert on realtime.messages to authenticated,anon;
    create policy broad on realtime.messages for all using (true) with check (true);
    insert into realtime.messages values ('broadcast');
    create function realtime.topic() returns text language sql stable as $$
      select current_setting('test.topic',true)
    $$;
    create table realtime.captured(payload jsonb, event text, channel text, private boolean);
    create function realtime.send(jsonb,text,text,boolean) returns void language sql as $$
      insert into realtime.captured values($1,$2,$3,$4)
    $$;
    revoke all on function realtime.send(jsonb,text,text,boolean) from public;
  `);
  for (const name of ['0001_oc_ultra_store','0002_founder_serials','0003_ultra_accounts','0006_drive_test','0006_drive_test'])
    await db.exec(read('../migrations/'+name+'.sql'));
});
after(async () => db.close());
beforeEach(async () => {
  await db.exec('reset role; truncate table realtime.captured; truncate table auth.users cascade;');
  for (let i=1; i<=11; i++) {
    await one('insert into auth.users(id,raw_app_meta_data) values ($1,$2)',[id(i),JSON.stringify({drive_handle:'Road_'+i})]);
    await one('insert into public.ultra_policy(user_id,age_band) values ($1,13)',[id(i)]);
  }
});

test('signed-in eligible accounts only, no editable name and no anonymous feed', async () => {
  await db.exec("set role anon");
  await assert.rejects(() => one('select public.oc_drive_ticket()'));
  await db.exec('reset role');
  await one("update public.ultra_policy set disabled='{social}' where user_id=$1",[id(1)]);
  await one('update public.ultra_policy set age_band=1 where user_id=$1',[id(2)]);
  await one("update auth.users set raw_app_meta_data='{}' where id=$1",[id(3)]);
  for (const i of [1,2,3]) assert.equal(await connect(i), null);
  const t = await enter(4);
  assert.equal(t.handle,'Road_4');
  assert.notEqual(t.id,id(4));
  assert.equal(await connect(4),null);
  await assert.rejects(() => one('select * from public.oc_drive_slots'));
  await one("select set_config('test.topic',$1,false)",['oc-drive:'+t.id+':1']);
  const count = () => one('select count(*)::int as value from realtime.messages');
  assert.equal(await count(),1);
  await assert.rejects(() => one("insert into realtime.messages values('broadcast')"));
  await who(1);
  assert.equal(await count(),0);
  await db.exec('reset role; set role anon');
  assert.equal(await count(),0);
});

test('only the signed-in owner can relay a validated movement to private room peers', async () => {
  const a=await enter(1);
  const b=await enter(2);
  const c=await connect(3);
  assert.ok(await send(c,'join',{},1,'drive:i-5'));
  assert.equal(await send(a,'pose',pose),false);
  await who(1);
  for(const patch of [{id:b.id},{handle:'Spoof'},{text:'no'},{x:60001},{z:-60001},{y:1501},{h:4},{v:171},
    {car:'missing'}, {t:-1}, {seq:1.1}, {x:'0'}, {paint:16777216}, {extra:'x'.repeat(1024)}, {v:null}])
    assert.equal(await send(a,'pose',{...pose,...patch}),false);
  assert.equal(await send(a,'pose',pose),true);
  assert.equal(await send(a,'pose',pose),false);
  assert.equal(await send(a,'pose',{...pose,seq:2,t:350,x:5000}),false);
  assert.equal(await send(a,'pose',{...pose,seq:2,t:350,y:50}),false);
  assert.equal(await send(a,'pose',{...pose,seq:2,t:350,v:160}),false);
  assert.equal(await send(a,'pose',{...pose,seq:2,t:350,car:'vela-e'}),false);
  const rows=await delivered();
  assert.deepEqual(rows,[{channel:'oc-drive:'+b.id+':1',private:true,event:'oc-drive',
    payload:{op:'pose',room,from:a.id,data:{...pose,...a,mode:'free',talking:false,voice:false}}}]);
});

test('nine seats, room isolation, expiry and stale-leave rejection', async () => {
  const a=await enter(1);
  for(let i=2;i<=9;i++)await enter(i);
  const extra=await connect(10);
  assert.equal(await send(extra,'join'),false);
  assert.equal(await send(extra,'join',{},1,'drive:pursuit'),false);
  await db.exec('reset role');
  await one("update public.oc_drive_slots set seen=now()-interval '4 seconds' where owner=$1",[id(1)]);
  await who(1);
  assert.equal(await send(a,'pose',pose),false);
  await who(10);
  assert.equal(await send(extra,'join'),true);
  assert.equal(await send(extra,'join',{},2,'drive:anaheim'),true);
  assert.equal(await send(extra,'leave'),false);
  assert.equal(await send(extra,'leave',{},2,'drive:anaheim'),true);
});

test('no position stream through a block, bounded reports and account deletion', async () => {
  const a=await enter(1);
  const b=await enter(2);
  assert.equal(await send(b,'report',{to:a.id,reason:'unfiltered'}),false);
  assert.equal(await send(b,'report',{to:a.id,reason:'safety'}),true);
  await who(1);
  assert.equal(await send(a,'block',{to:b.id,on:true}),true);
  assert.equal(await send(a,'pose',pose),true);
  await who(2);
  assert.equal(await send(b,'pose',pose),true);
  const rows=await delivered();
  assert.equal(rows.length,1);
  assert.equal(rows[0].payload.op,'block');
  assert.equal(await one('select reason as value from public.oc_drive_safety where owner=$1',[id(2)]),'safety');
  await one('delete from auth.users where id=$1',[id(1)]);
  assert.equal(await one('select count(*)::int as value from public.oc_drive_safety'),0);
});

test('four Hz token bucket drops overflow before fan-out',async () => {
  await enter(2);
  const a=await enter(1);
  await db.exec("reset role");
  await one("update public.oc_drive_slots set credits=0,motion=$1,last_pose=clock_timestamp() where owner=$2",
    [JSON.stringify(pose),id(1)]);
  await who(1);
  assert.equal(await send(a,'pose',{...pose,seq:2,t:350}),true);
  assert.equal((await delivered()).length,0);
});

test('rapid room churn is limited, stale poses are pruned at the next ticket', async () => {
  const a=await enter(1);
  assert.equal(await send(a,'pose',pose),true);
  for(let i=2;i<=4;i++) {
    assert.equal(await send(a,'leave',{},i-1),true);
    assert.equal(await send(a,'join',{},i),true);
  }
  assert.equal(await send(a,'join',{},5),false);
  await db.exec('reset role');
  await one("update public.oc_drive_slots set seen=now()-interval '2 minutes' where owner=$1",[id(1)]);
  await enter(2);
  await db.exec('reset role');
  assert.equal(await one('select count(*)::int as value from public.oc_drive_slots where owner=$1',[id(1)]),0);
});
