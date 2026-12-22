// CPU-only. Exercise the Worker and its Durable Objects with in-process substitutes for Cloudflare and the Supabase
// HTTP API (room-objects.mjs). No account, listening server, service or browser needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packAtlas, readAtlas } from '../server/rooms/src/atlas.ts';
import { account, frame, online, testRoad } from './room-objects.mjs';

const packed=packAtlas(testRoad), accounts=[account(0),account(1),account(2)];
test('Worker road codec preserves centimetres and checks both truncation and overflow',()=>{
  assert.deepEqual(readAtlas(packed),testRoad);
  assert.throws(()=>readAtlas(packed.slice(0,-1)),/Truncated/);
  assert.throws(()=>packAtlas({version:1,strips:[[5,5,0,0,0,0,0,32768]]}),/packed range/);
});
test('Drive Worker defaults off, requires origin, signed-in allowlisted accounts and authoritative social policy',async t=>{
  const f=await online(t);
  f.env.ONLINE_ACCESS='off';
  assert.equal((await f.request(0)).status,403);
  f.env.ONLINE_ACCESS='owner';
  f.env.ULTRA_OFF='cases, social';
  assert.equal((await f.request(0)).status,403);
  f.env.ULTRA_OFF='';
  assert.equal((await f.request(0,{},{Origin:'https://wrong.invalid'})).status,403);
  assert.equal((await f.request('nobody')).status,401);
  assert.equal((await f.request(2)).status,403);
  assert.equal((await f.request(0,{age:18,social:true})).status,400);
  assert.equal((await f.request(0,{code:'A'.repeat(513)})).status,400);
  for(const id of accounts) f.db.policy.set(id,{age_band:1});
  assert.equal((await f.request(0)).status,403);
  for(const id of accounts) f.db.policy.set(id,{disabled:['social']});
  assert.equal((await f.request(0)).status,403);
  f.db.policy.clear(); f.db.bans.push({user_id:account(0),kind:'ban',until:null});
  assert.equal((await f.request(0)).status,403);
  f.db.bans.length=0;
  const nonce=await f.ticket(0);
  for(const id of accounts) f.db.policy.set(id,{age_band:1});
  assert.equal((await f.connect(nonce)).status,403);
  f.db.policy.clear();
  assert.equal((await f.connect(nonce)).status,401);
  f.env.DRIVE_OWNER_ACCOUNTS=accounts.join(',');
  assert.equal((await f.request(0)).status,403);
});

test('Drive Worker enforces ticket lifetime and counts denied requests',async t=>{
  const f=await online(t);
  const nonce=await f.ticket(0);
  await f.run(60000);
  assert.equal((await f.connect(nonce)).status,401);
  for(let n=0;n<5;n++)assert.equal((await f.request(0,{code:'!!!!!!'})).status,403);
  assert.equal((await f.request(0)).status,429);
});

test('failed moderation writes identify the action, hide the blocked driver for this room and keep the drive running',async t=>{
  const f=await online(t,{failWrites:true}), host=await f.join(0), a=host.last('joined');
  const guest=await f.join(1,a.code), b=guest.last('joined');
  for (const action of ['report','block']) {
    await host.issue({type:action,id:b.id,...(action==='report'?{why:'other'}:{})});
    assert.deepEqual(host.last('error'),{type:'error',ok:false,reason:'storage',action});
  }
  assert.equal(host.last('ok'),undefined);
  assert.equal(host.last('left').id,b.id);
  assert.equal(guest.last('left').id,a.id);
  await guest.issue({type:'state',packet:frame(0)});
  assert.equal(host.last('state'),undefined);
  assert.equal(host.closed,null);
  assert.deepEqual(f.db.blocks,[]);
  assert.deepEqual(f.db.reports,[]);
});

test('Socket reports, removes, blocks both ways, hides accounts, and stops on the kill switch',async t=>{
  const f=await online(t), nonce=await f.ticket(0);
  const host=(await f.connect(nonce)).webSocket, a=host.last('joined');
  assert.equal((await f.connect(nonce)).status,401);
  assert.equal(a.label,'Driver 1');
  const guest=await f.join(1,a.code),b=guest.last('joined');
  assert.equal(b.label,'Driver 2');
  assert.equal(guest.last('peers').peers[0].id,a.id);
  await guest.issue({type:'ping',sent:101});
  assert.equal(guest.last('pong').sent,101);
  await guest.issue({type:'remove',id:a.id});
  assert.equal(guest.last('error').reason,'host');
  await host.issue({type:'state',packet:frame(0)});
  assert.equal(guest.last('state').packet.label,'Driver 1');
  await f.run(100);
  await host.issue({type:'state',packet:{...frame(1),z:200}});
  assert.equal(host.last('error').correction.z,0);
  await f.run(100);
  await host.issue({type:'state',packet:frame(2)});
  assert.equal(guest.last('state').packet.z,8);
  await guest.issue({type:'report',id:a.id,why:'abuse'});
  assert.equal(f.db.reports.length,1);
  assert.equal(f.db.reports[0].target,accounts[0]);
  assert.deepEqual(f.db.reports[0].lines,[]);
  await host.issue({type:'block',id:b.id});
  assert.equal(f.db.blocks[0].blocked,accounts[1]);
  assert.equal(host.last('left').id,b.id);
  assert.equal(guest.last('left').id,a.id);
  await f.run(100);
  await host.issue({type:'state',packet:frame(3)});
  await guest.issue({type:'state',packet:frame(0)});
  assert.equal(guest.last('state').packet.z,8);
  assert.equal(host.last('state'),undefined);
  for(const id of accounts) assert.ok(!JSON.stringify([host.sent,guest.sent]).includes(id));
  await host.issue({type:'remove',id:b.id});
  assert.equal(guest.closed,'removed');
  for(let i=4;i<20;i++) {
    await f.run(1000);
    await host.issue({type:'state',packet:frame(i)});
  }
  assert.equal(host.closed,null);
  const denied=await f.join(1,a.code);
  assert.equal(denied.last('error').reason,'code');
  f.kill();
  assert.equal((await f.request(0)).status,403);
  // The room asks every ten seconds, as before.
  let i=20;
  await f.run(10000,()=>host.issue({type:'state',packet:frame(i++)}));
  assert.equal(host.closed,'disabled');
});

test('A pre-existing account block protects a returning host, including after a four minute app switch',async t=>{
  const f=await online(t), host=await f.join(0), a=host.last('joined');
  host.dispatchEvent(new Event('close'));
  await f.run(240000);
  f.db.blocks.push({id:crypto.randomUUID(),blocker:accounts[1],blocked:accounts[0],blocked_handle:'Driver 1'});
  const guest=await f.join(1,a.code), back=await f.join(0,a.code);
  assert.notEqual(back.last('joined').id,a.id);
  assert.equal(back.last('joined').label,a.label);
  assert.deepEqual(guest.last('peers').peers,[]);
  assert.deepEqual(back.last('peers').peers,[]);
  await guest.issue({type:'state',packet:frame(0)});
  assert.equal(back.last('state'),undefined);
  await guest.issue({type:'state',packet:{...frame(1),plate:'🔹'.repeat(100)}});
  assert.equal(guest.closed,'size');
});
