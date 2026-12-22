// node --test tests/online-capacity.mjs — a hundred players' rules through the real Worker, directory and rooms
// (room-objects.mjs): the ceiling, a full room, two devices, a flood, restarts, sleep, idling, the access steps, the page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CAR_LIMITS } from '../src/net/driveLimits.ts';
import { account, api, drivers, frame, online } from './room-objects.mjs';

const everyone={ONLINE_ACCESS:'everyone',DRIVE_OWNER_ACCOUNTS:'',ONLINE_COUNTS_KEY:'a key long enough to be a key'};
async function crowd(f,n,from=0) {
  const all=[];
  for(let i=0,code;i<n;i++) {
    const s=await f.join(from+i,i%8?code:undefined);
    assert(s.me,'player '+i+' '+JSON.stringify(s.sent));
    code=s.me.code;
    all.push(s);
  }
  return all;
}
const names=ns=>[...ns.objects.keys()];

test('128 players in 16 rooms, each its own object; the 129th is told online is full and gets in when one leaves',async t=>{
  const f=await online(t,{env:everyone});
  const all=await crowd(f,128), codes=new Set(all.map(s=>s.me.code));
  assert.equal(codes.size,16);
  assert.deepEqual(names(f.env.DRIVE).sort(),[...codes].map(c=>'room:'+c).sort());
  assert.deepEqual(names(f.env.DIRECTORY),['drive-directory-v1']);
  assert.deepEqual(await f.refusal(128),[503,'online-full']);
  assert.deepEqual(await f.refusal(129,all[0].me.code),[503,'online-full']);
  const drive=drivers(all);
  await f.run(30000,drive);
  assert(all.every(s=>s.closed===null));
  for(const s of all) {
    assert.equal(s.last('peers').peers.length,7);
    const heard=new Set(s.sent.filter(m=>m.type==='state').map(m=>m.packet.id));
    assert.equal(heard.size,7,'hears its own room and nobody else');
  }
  let c=await f.counts();
  assert.deepEqual([c.players,c.seats,c.rooms,c.cap,c.today.full,c.today.peak,c.today.errors],[128,128,16,128,2,128,0]);
  // Positions never pass through the directory: per room a report every ten seconds, per player two calls to get in.
  const calls=f.directory.calls;
  await f.run(60000,drive);
  assert(f.directory.calls-calls<=16*7,'directory calls in a minute: '+(f.directory.calls-calls));
  await all[5].issue({type:'leave'});
  const late=await f.join(128);
  assert(late.me.host);
  assert.deepEqual(await f.refusal(129),[503,'online-full']);
  c=await f.counts();
  assert(c.today.full===3 && c.players===128);
  console.log('128 players, a minute at one pose a second:',f.directory.calls-calls,'directory calls in all,',c.today,c.monthUsd);
});
test('the ceiling is a setting: 3 stops the fourth, a slip in it admits nobody',async t=>{
  const f=await online(t,{env:{...everyone,ONLINE_CAP:'3'}});
  await crowd(f,3);
  assert.deepEqual(await f.refusal(3),[503,'online-full']);
  const g=await online0(t,{...everyone,ONLINE_CAP:'12B'});
  assert.deepEqual(await g.refusal(0),[503,'online-full']);
});
// A second set of objects in one test keeps the first one's clock.
async function online0(t,env) { t.mock.timers.reset(); t.mock.restoreAll(); return online(t,{env}); }

test('a full room refuses the ninth, whose seat goes nowhere',async t=>{
  const f=await online(t,{env:everyone}), all=await crowd(f,8);
  assert.deepEqual(await f.refusal(8,all[0].me.code),[403,'full']);
  assert.equal((await f.counts()).seats,8);
  assert((await f.join(8)).me.host,'the ninth can open a room of their own');
});
test('two devices on one account: the second is refused while the first drives, and takes over once it is gone',async t=>{
  const f=await online(t,{env:everyone}), host=await f.join(0), other=await f.join(1);
  assert.deepEqual(await f.refusal(0),[403,'joined']);
  assert.deepEqual(await f.refusal(0,other.me.code),[403,'joined']);
  // With the same invite the seat is the account's own. The room sees the first device still driving and says so.
  const twin=await f.join(0,host.me.code);
  assert.equal(twin.last('error').reason,'joined');
  assert.equal(host.closed,null);
  // Two taps at once, on two phones: one seat.
  await f.run(60000,drivers([host,other]));
  const pair=await Promise.all([f.request(2),f.request(2)].map(async r=>(await r).json()));
  const lines=(await Promise.all(pair.filter(p=>p.ok).map(p=>f.connect(p.ticket)))).filter(r=>r.status===101);
  assert.equal(lines.length,1);
  await f.settle();
  assert.equal((await f.counts()).seats,3);
  // The first phone's app is closed. Within its five minutes the second phone may host or join somewhere else.
  await host.hangUp();
  const moved=await f.join(0,other.me.code);
  assert.equal(moved.me.label,'Driver 2');
  const c=await f.counts();
  assert.deepEqual([c.seats,c.rooms],[3,2]);
  assert.equal(f.room(host.me.code).disk.size,0,'the room nobody sits in any more is wiped');
});
test('a flood closes the socket, keeps the account out for a minute and costs nobody else anything',async t=>{
  const f=await online(t,{env:everyone}), host=await f.join(0), code=host.me.code, bad=await f.join(1,code);
  for(let i=0;i<200 && bad.closed===null;i++) bad.dispatchEvent(new MessageEvent('message',{data:'{"type":"ping","sent":1}'}));
  await f.settle();
  assert.equal(bad.closed,'rate');
  assert.equal(bad.sent.filter(m=>m.type==='pong').length,29);
  assert.equal(host.closed,null);
  assert.equal((await f.join(1,code)).last('error').reason,'rate');
  const drive=drivers([host]);
  await f.run(59000,drive);
  assert.equal((await f.join(1,code)).last('error').reason,'rate');
  await f.run(1000,drive);
  assert((await f.join(1,code)).me);
  // One oversized message is the same.
  const big=await f.join(2,code);
  await big.issue('"'+'x'.repeat(600)+'"');
  assert.equal(big.closed,'size');
});
test('one address cannot knock faster than thirty times a minute, and the account service is asked nothing for the rest',async t=>{
  const f=await online(t,{env:everyone}), from={'CF-Connecting-IP':'10.9.9.9'};
  let asked;
  for(let i=0;i<60;i++) {
    if(i===30) asked=f.db.calls;
    const {status}=await f.request('stranger',{},from);
    assert.equal(status,i<30?401:429);
  }
  assert.equal(f.db.calls,asked);
  assert.equal((await f.request(1)).status,200,'the next address is not slowed');
  // Cloudflare's own limiter, when it is configured, comes before any of it.
  f.env.JOIN_LIMIT={limit:async()=>({success:false})};
  assert.equal((await f.request(2)).status,429);
});
test('a room restarts in the middle of a drive: same invite, same labels, removals remembered, no second seat',async t=>{
  const f=await online(t,{env:everyone}), [host,b,c]=await crowd(f,3), code=host.me.code;
  await host.issue({type:'state',packet:frame(1)});
  await host.issue({type:'remove',id:c.me.id});
  assert.equal(c.closed,'removed');
  await b.issue({type:'block',id:host.me.id});
  f.db.blocks.length=0;                              // the room's own memory of it, not the database's
  f.env.DRIVE.crash('room:'+code);
  assert.deepEqual([host.closed,b.closed],['crash','crash']);
  assert.deepEqual(await f.refusal(0),[200,undefined],'a phone that lost the room can also just start another');
  const back=await f.join(1,code);
  assert.deepEqual([back.me.label,back.me.host],['Driver 2',false]);
  assert.equal((await f.join(2,code)).last('error').reason,'code');
  const guest=await f.join(3,code);
  assert.equal(guest.me.label,'Driver 1','the host moved on, so that seat was free');
  const stored=JSON.stringify([...f.room(code).disk]);
  assert(!/"(?:x|z|lift|plate|packet|token|ticket)"/.test(stored),stored);
});
test('the host of a restarted room comes back as host',async t=>{
  const f=await online(t,{env:everyone}), [host,b]=await crowd(f,2), code=host.me.code;
  f.env.DRIVE.crash('room:'+code);
  const again=await f.join(0,code), friend=await f.join(1,code);
  assert(again.me.host && again.me.label==='Driver 1' && again.me.id!==host.me.id);
  assert.equal(friend.last('peers').peers[0].id,again.me.id);
  assert.equal((await f.counts()).seats,2);
});
test('a room that dies for good leaks nothing: its seats are free within two minutes, its storage is wiped by its alarm',async t=>{
  const f=await online(t,{env:{...everyone,ONLINE_CAP:'9'}}), dead=await crowd(f,8), live=await f.join(8), code=dead[0].me.code;
  assert.deepEqual(await f.refusal(9),[503,'online-full']);
  f.env.DRIVE.crash('room:'+code);
  const drive=drivers([live]);
  await f.run(120000,drive);
  assert.equal((await f.counts()).seats,1);
  assert((await f.join(9)).me);
  assert(f.room(code).disk.size,'still waiting for its drivers');
  // The alarm wakes it, it finds nobody, waits their five minutes and goes. It must not start the wait over each time.
  for(let i=0;i<4;i++) { await f.run(4*60000,drive); f.env.DRIVE.crash('room:'+code); }
  assert.equal(f.room(code).disk.size,0);
  assert.equal(f.room(code).alarm,null);
  assert(f.room(code).starts<=4,'starts '+f.room(code).starts);
});
test('the directory restarts: nobody driving notices, seats and the ceiling hold, no account gets two',async t=>{
  const f=await online(t,{env:{...everyone,ONLINE_CAP:'10'}}), all=await crowd(f,10), drive=drivers(all);
  await f.run(5000,drive);
  f.env.DIRECTORY.crash('drive-directory-v1');
  assert.deepEqual(await f.refusal(10),[503,'online-full']);
  assert.deepEqual(await f.refusal(0),[403,'joined']);
  await f.run(70000,drive);
  assert(all.every(s=>s.closed===null));
  const c=await f.counts();
  assert.deepEqual([c.players,c.seats,c.rooms],[10,10,2]);
  // Its storage lost as well (it never should be): the rooms tell it everything again.
  f.env.DIRECTORY.crash('drive-directory-v1'); f.directory.disk.clear();
  await f.run(10000,drive);
  assert.equal((await f.counts()).players,10);
  assert.deepEqual(await f.refusal(10),[503,'online-full']);
});
test('driving goes on while the directory is out, and the kill switch still works without it',async t=>{
  const f=await online(t,{env:everyone}), all=await crowd(f,2), drive=drivers(all);
  f.env.DIRECTORY.crash('drive-directory-v1'); f.directory.broken=true;
  assert.deepEqual(await f.refusal(3),[502,'server']);
  await f.run(60000,drive);
  assert(all.every(s=>s.closed===null));
  f.kill();
  await f.run(10000,drive);
  assert(all.every(s=>s.closed==='disabled'));
});
test('the kill switch stops every room within ten seconds, wipes them, and lets nobody in until it is lifted',async t=>{
  const f=await online(t,{env:everyone}), all=await crowd(f,24), nonce=await f.ticket(30);
  f.kill();
  assert.deepEqual(await f.refusal(31),[403,'disabled']);
  assert.equal((await f.connect(nonce)).status,403,'a ticket from before the switch is worth nothing');
  await f.run(10000,drivers(all));
  assert.deepEqual([...new Set(all.map(s=>s.closed))],['disabled']);
  for(const o of f.env.DRIVE.objects.values()) assert.equal(o.disk.size,0);
  const c=await f.counts();
  assert.deepEqual([c.on,c.players],[false,0]);
  f.kill(false);
  await f.run(60000);
  assert((await f.join(0)).me);
  // Without its store the switch counts as pressed.
  f.env.MOD.get=async()=>{throw Error('no KV');};
  assert.deepEqual(await f.refusal(1),[403,'disabled']);
});
test('an empty room sleeps: no timer, no calls, one stored row, gone after five minutes',async t=>{
  const f=await online(t,{env:everyone}), host=await f.join(0), code=host.me.code, o=f.room(code);
  await f.run(20000,drivers([host]));
  assert(o.live.timer!==undefined);
  await host.hangUp();
  assert.equal(o.live.timer,undefined);
  const calls=f.directory.calls, writes=o.writes;
  await f.run(240000);
  assert.deepEqual([f.directory.calls-calls,o.writes-writes],[0,0]);
  assert.equal(o.disk.size,1);
  assert.equal((await f.counts()).seats,1);
  const back=await f.join(0,code);
  assert(back.me.host && o.live.timer!==undefined);
  await back.hangUp();
  f.env.DRIVE.crash('room:'+code);                    // Cloudflare takes a sleeping object out of memory
  await f.run(310000);
  assert.equal(o.disk.size,0);
  assert.equal(o.alarm,null);
  await f.run(90000);
  assert.equal((await f.counts()).seats,0);
  assert.equal(f.directory.live.timer,undefined,'the directory sleeps too');
  assert.deepEqual([...f.directory.disk.keys()].filter(k=>!k.startsWith('day:')),[]);
});
test('a parked car goes back to solo after five minutes and frees its seat; a driving friend stays',async t=>{
  const f=await online(t,{env:everyone}), [a,b]=await crowd(f,2), drive=drivers([a]);
  let n=0;
  const both=async()=>{ await drive(); if(b.closed===null) await b.issue({type:'state',packet:frame(++n,{t:n*1000,z:1,v:0})}); };
  await f.run(299000,both);
  assert.equal(b.closed,null);
  await f.run(3000,both);
  assert.equal(b.closed,'idle');
  assert.equal(a.closed,null);
  assert.equal((await f.counts()).seats,1);
  // The setting moves it. Nonsense leaves five.
  const g=await online0(t,{...everyone,ONLINE_IDLE_MIN:'999'});
  assert((await g.join(0)).me);
});
test('a paid car runs its race tune beside others: the room says so and holds it to that speed',async t=>{
  // The rule is a tenth over the tune's own top speed. The numbers come from the cars, so faster ones move the test along.
  const {race,unleashed}=CAR_LIMITS['oc-hyper'].top, between=(race+unleashed)/2*1.1;
  assert(between>race*1.1+5 && between<unleashed*1.1-5);
  for(const [setting,tune,ok] of [[undefined,'race',false],['anything','race',false],['unleashed','unleashed',true]]) {
    const f=await online0(t,{...everyone,ROOM_TUNE:setting}), s=await f.join(0);
    assert.equal(s.me.tune,tune);
    await s.issue({type:'state',packet:frame(1,{car:'oc-hyper',v:between})});
    assert.equal(s.last('error')?.reason,ok?undefined:'speed');
    await s.issue({type:'state',packet:frame(2,{car:'oc-hyper',v:60,lift:1})});
    assert.equal(s.last('error')?.reason,ok?undefined:'packet');
    // To the hundredth, in this tune.
    for(const [v,fine] of [[(ok?unleashed:race)*1.1+.01,false],[(ok?unleashed:race)*1.1-.01,true]]) {
      const g=await online0(t,{...everyone,ROOM_TUNE:setting}), one=await g.join(0);
      await one.issue({type:'state',packet:frame(1,{car:'oc-hyper',v})});
      assert.equal(one.last('error')?.reason,fine?undefined:'speed',tune+' at '+v);
    }
  }
});
test('access opens in steps: off, the owner, invited testers, everyone 13+. A wrong age or a ban stops at every step',async t=>{
  const f=await online(t,{env:{ONLINE_COUNTS_KEY:everyone.ONLINE_COUNTS_KEY}});
  f.db.testers.add(account(5));
  const who=async()=>{ const out=[]; for(const i of [0,5,9]) { out.push((await f.request(i)).status===200); } await f.run(61000); return out; };
  for(const [step,expected] of [[undefined,[false,false,false]],['off',[false,false,false]],['Owner',[false,false,false]],['public',[false,false,false]],
    ['owner',[true,false,false]],['testers',[true,true,false]],['everyone',[true,true,true]]]) {
    f.env.ONLINE_ACCESS=step;
    assert.deepEqual(await who(),expected,String(step));
  }
  f.env.ULTRA_OFF='cases,social';
  assert.deepEqual(await who(),[false,false,false]);
  f.env.ULTRA_OFF='';
  for(const policy of [{age_band:0},{age_band:1},{age_band:12},{disabled:['social']}]) {
    f.db.policy.set(account(9),policy);
    assert.deepEqual(await f.refusal(9),[403,'policy'],JSON.stringify(policy));
    await f.run(20000);
  }
  f.db.policy.set(account(9),{age_band:18});
  f.db.bans.push({user_id:account(9),kind:'ban',until:null});
  assert.deepEqual(await f.refusal(9),[403,'banned']);
  f.db.bans.length=0;
  // Refused between the ticket and the socket, the seat goes back at once.
  const nonce=await f.ticket(9);
  f.db.policy.set(account(9),{age_band:1});
  assert.equal((await f.connect(nonce)).status,403);
  assert.equal((await f.counts()).seats,0);
  // An invited tester who is taken off the list is out at the next join.
  f.env.ONLINE_ACCESS='testers'; f.db.testers.clear();
  assert.deepEqual(await f.refusal(5),[403,'policy']);
});
test('the counts page needs its key, says only numbers, and does not exist without one',async t=>{
  const f=await online(t,{env:{...everyone}});
  await crowd(f,3);
  const page=await f.call('/drive/counts'), html=await page.text();
  assert.equal(page.status,200);
  assert.match(page.headers.get('Content-Security-Policy'),/default-src 'none'/);
  assert(!html.includes(everyone.ONLINE_COUNTS_KEY));
  const text=JSON.stringify(await f.counts());
  for(let i=0;i<3;i++) assert(!text.includes(account(i)));
  const wrong=(from,key='wrong')=>f.call('/drive/counts.json',{headers:{'CF-Connecting-IP':from,...(key?{Authorization:'Bearer '+key}:{})}});
  for(let i=0;i<10;i++) assert.equal((await wrong('10.7.7.7',i?'wrong':'')).status,401);
  assert.equal((await wrong('10.7.7.7',everyone.ONLINE_COUNTS_KEY)).status,429);
  assert.equal((await wrong('10.7.7.8',everyone.ONLINE_COUNTS_KEY)).status,200);
  // The account service goes down: a joining player hears the server is out, and the owner sees an error counted.
  f.db.down=true;
  assert.deepEqual(await f.refusal(7),[502,'server']);
  assert.equal((await f.counts()).today.errors,1);
  for(const key of ['','short']) {
    f.env.ONLINE_COUNTS_KEY=key;
    assert.equal((await f.call('/drive/counts')).status,404);
    assert.equal((await wrong('10.7.7.9',key)).status,404);
  }
  assert.equal((await f.call('/health')).status,200);
  assert.equal((await fetch0(f,'/join')).status,403,'the bar fixture stays on this machine');
});
const fetch0=(f,path)=>f.call(path,{method:'POST',body:'{}',headers:{Origin:api}});
