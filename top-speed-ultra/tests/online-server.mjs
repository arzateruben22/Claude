// Node 24. Local test authority only. No keys, browser or running service.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { DriveHub } from '../server/drive/hub.ts';
import { CHARACTERS, STEP_SECONDS, maxSpeed, motion } from '../server/drive/protocol.ts';
import { REACH, Roads } from '../server/drive/roads.ts';
import { checkLimits, driveLimits } from '../server/drive/limits.mjs';
import { CAR_LIMITS, CAST_IDS } from '../src/net/driveLimits.ts';

// A straight kilometre, 10 m across. The real map is tested independently by
// online-roads.mjs and the two-page drive. This fixture isolates server timing.
const road=new Roads({version:1,strips:[[5,5,...Array.from({length:101},(_,i)=>[0,0,i*1000]).flat()]]});
const player=(id='a')=>({accountId:'private-'+id,ageBand:'13-17',social:true});
const host=player().accountId;
const frame=(n=0,change={})=>({
  seq:n,t:100*n,x:0,y:0,z:4.4704*n,h:0,travel:0,lift:0,v:44.704,car:'rossini-gt',
  plate:'OC0123',character:'mateo-reyes',paint:0xabc123,...change,
});
const denied=(result,reason,correction,disconnect=false)=>assert.deepEqual(result,{
  ok:false,reason,...(correction ? {correction} : {}),...(disconnect ? {disconnect:true} : {})
});
// Unleashed unless a test says otherwise: it is the wider of the two tunes, with the Hypercar's jump.
function setup(roads=road,options={tune:'unleashed'}) {
  let ms=0;
  const hub=new DriveHub(roads,()=>ms,options);
  hub.setEnabled(true);
  const joined=hub.join(player());
  assert(joined.ok);
  return {hub,joined,time:n=>{ms=n;},send:(n,p)=>{ms=n*100;return hub.submit(host,frame(n,p));}};
}

test('server defaults off and a kill invalidates every membership and code',()=>{
  const hub=new DriveHub(road);
  denied(hub.join(player()),'disabled');
  hub.setEnabled(true);
  const {code}=hub.join(player());
  assert.match(code,/^[BCDFGHJKLMNPQRSTVWXYZ23456789]{6}$/);
  assert(hub.join(player('b'),code).ok);
  hub.setEnabled(false);
  denied(hub.submit(host,frame()),'disabled');
  hub.setEnabled(true);
  denied(hub.submit(host,frame()),'session');
  denied(hub.join(player('c'),code),'code');
});

test('unknown, under-13, malformed and social-disabled claims fail closed. No chat even for adults',()=>{
  const {hub,joined}=setup();
  assert.equal(joined.chat,false);
  for(const claims of [null,{},...['under-13','unknown',0,12,undefined,null,'18'].map(ageBand=>({...player('b'),ageBand})),
    {...player('b'),social:false},{...player('b'),social:'true'},player('@')]) denied(hub.join(claims,joined.code),'policy');
  const adult=hub.join({...player('b'),ageBand:'18+'},joined.code);
  assert(adult.ok && adult.chat===false);
  denied(hub.submit(host,{...frame(),chat:'message'}),'packet');
});

test('eight total seats, one per account, no room bleed, no account or policy in the relay',()=>{
  const {hub,joined,send}=setup();
  const otherRoom=hub.join(player('outside'));
  assert(otherRoom.ok && otherRoom.code!==joined.code);
  const guests=Array.from({length:7},(_,i)=>hub.join(player(i),joined.code));
  assert(guests.every(g=>g.ok));
  denied(hub.join(player(),otherRoom.code),'joined');
  denied(hub.join(player('ninth'),joined.code),'full');
  assert.deepEqual([joined,...guests].map(g=>g.label),Array.from({length:8},(_,i)=>'Driver '+(i+1)));
  assert.equal(joined.host,true);
  assert(guests.every(g=>g.host===false));
  const ack=send(0);
  assert.deepEqual(ack,{ok:true,packet:{...frame(),id:joined.id,label:'Driver 1',at:0},recipients:guests.map(g=>g.id)});
  assert(!JSON.stringify(ack).includes('private-'));
  assert.equal(hub.leave(player(3).accountId),guests[3].id);
  assert(hub.join(player('ninth'),joined.code).ok);
  denied(hub.submit(player(3).accountId,frame()),'session');
});

test('rejoining under a new peer id cannot buy another immediate movement',()=>{
  const {hub,joined,send,time}=setup();
  const b=player('b');
  assert(hub.join(b,joined.code).ok);
  assert(send(0).ok);
  hub.leave(host);
  denied(hub.join(player(),joined.code),'rate');
  time(2999);
  assert(hub.submit(b.accountId,frame()).ok);
  denied(hub.join(player(),joined.code),'rate');
  time(3000);
  const again=hub.join(player(),joined.code);
  assert(again.ok && again.id!==joined.id);
});

test('silent ghosts disappear at 3 seconds but their seats and invite survive a five-minute absence',()=>{
  const {hub,joined,time}=setup();
  const peer=hub.join(player('b'),joined.code);
  time(2999);
  assert.deepEqual(hub.sweep(),[]);
  assert(hub.submit(host,frame()).ok);
  time(3000);
  assert.deepEqual(hub.sweep(),[peer.id]);
  denied(hub.submit(player('b').accountId,frame()),'session');
  time(5999);
  denied(hub.submit(host,frame(1)),'session');
  assert.deepEqual(hub.sweep(),[joined.id]);
  assert.equal(hub.disconnect(host),undefined);
  const friend=hub.join(player('c'),joined.code);
  assert(friend.ok && friend.label==='Driver 3');
  time(302999);
  const again=hub.join(player(),joined.code);
  assert(again.ok && again.host && again.label==='Driver 1' && again.id!==joined.id);
  assert.equal(hub.peer(joined.id),undefined);
  assert.equal(hub.peer(peer.id),undefined);
  assert(hub.submit(host,frame()).ok);
  time(603000);
  hub.sweep();
  assert.equal(hub.hasRooms,false);
  denied(hub.join(player('d'),joined.code),'code');
});

test('bad-code attempts are limited and rejected joins consume no seats',()=>{
  const {hub,joined,time}=setup();
  for(const code of ['',false,'bad','1234567','A'.repeat(10000)]) denied(hub.join(player('b'),code),'code');
  denied(hub.join(player('b'),joined.code),'rate');
  time(15000);
  assert(hub.join(player('b')).ok);
});

test('10 Hz for a minute, up to 15 per sliding second, including refused messages',()=>{
  const {send}=setup();
  for(let i=0;i<600;i++) assert(send(i,{v:0,z:1}).ok);
  const {hub,time}=setup();
  let last;
  for(let i=0;i<15;i++) {
    time(i*62);
    const ack=hub.submit(host,frame(i,{v:0,z:1,...(i===2 || i===13?{id:'mine'}:{})}));
    if(i===2 || i===13) denied(ack,'packet',last);
    else { assert(ack.ok); last=ack.packet; }
  }
  time(999);
  denied(hub.submit(host,frame(15,{v:0,z:1})),'rate',last);
  time(1000);
  assert(hub.submit(host,frame(15,{v:0,z:1})).ok);
  denied(hub.submit(host,frame(16,{v:0,z:1,t:1e8})),'rate',{...last,seq:15,t:1500,at:1000});
});

test('reject a valid-road teleport, oversized clock advance and repeated tiny overrun',()=>{
  const {send}=setup();
  const first=send(0);
  assert(first.ok);
  denied(send(1,{t:1e8,z:300}),'teleport',first.packet);
  const second=send(2);
  assert(second.ok);
  denied(send(3,{x:4,z:8.9408}),'teleport',second.packet);
  denied(send(4,{z:0}),'teleport',second.packet);
  assert(send(5).ok);
  const slow=setup().send;
  assert(slow(0,{v:0,z:1}).ok);
  const crawled=slow(1,{v:0,z:1.4});
  assert(crawled.ok);
  denied(slow(2,{v:0,z:1.8}),'teleport',crawled.packet);
  denied(slow(30,{v:0,z:90}),'teleport',crawled.packet);
});

test('off-road starts, wrong decks and crossing an unpaved gap are rejected',()=>{
  const {send}=setup();
  denied(send(0,{x:10}),'road');
  denied(send(1,{y:30}),'road');
  const divided=new Roads({version:1,strips:[[1,1,0,0,0,0,0,500],[1,1,0,0,1320,0,0,1950]]});
  const run=setup(divided).send;
  const first=run(1);
  assert(first.ok);
  denied(run(3),'road',first.packet);
});

test('hard car caps, acceleration, sender order and fixed session appearance',()=>{
  const {send}=setup();
  denied(send(0,{v:maxSpeed('rossini-gt','unleashed')+.01}),'speed');
  denied(send(1,{v:-40}),'speed');
  const start=send(2);
  assert(start.ok);
  denied(send(3,{v:81}),'speed',start.packet);
  denied(send(4,{seq:2}),'replay',start.packet);
  denied(send(5,{t:200}),'replay',start.packet);
  const next=send(6);
  assert(next.ok);
  denied(send(7,{character:'chad'}),'appearance',next.packet);
  denied(send(8,{plate:'OC1111'}),'appearance',next.packet);
  denied(send(9,{car:'oc-hyper'}),'appearance',next.packet);
  denied(send(10,{paint:23}),'appearance',next.packet);
  denied(send(11,{z:500}),'teleport',next.packet,true);
  denied(send(12),'session');
});

test('closed schema refuses identities, coordinates, text, custom plates and unbounded numbers',()=>{
  const invalid=[{handle:'x'},{accountId:host},{id:'spoof'},{at:0},{voice:false},{text:'hello'},
    {v:NaN},{seq:0.1},{seq:-1},{t:Infinity},{x:-70000},{z:70000},{h:4},{y:1e4},{z:'3'},
    {plate:'OC1234\n'},{plate:'MYNAME'},{paint:0x1000000},{paint:-1},{paint:0.1},
    {car:'constructor'},{character:'chadaline'},{character:'sms'},{character:'A'.repeat(2048)}];
  invalid.push({travel:NaN},{travel:4},{lift:1},{lift:-1},{lift:7.51,car:'oc-hyper'},{label:'Driver 2'});
  for (const p of [...invalid.map(change=>frame(0,change)),null,[],{},false,'',Object.create(frame())]) {
    denied(setup().hub.submit(host,p),'packet');
  }
});

test('the server allowlists track the actual Free Drive tunes and current playable cast',async()=>{
  const result=await build({stdin:{contents:`
    export { CARS,topSpeed,tuneFor } from './src/game/cars';
    export { pickable } from './src/onfoot/cast';
    export { sanitise,mask } from './src/net/filter';`,resolveDir:process.cwd()},
    write:false,format:'esm',platform:'node',bundle:true,define:{'import.meta.env':'{}'}});
  const game=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
  await checkLimits();
  assert.deepEqual({cars:CAR_LIMITS,cast:CAST_IDS},await driveLimits());
  assert.deepEqual(Object.keys(CAR_LIMITS),game.CARS.map(car=>car.id));
  for (const car of game.CARS) {
    assert.equal(maxSpeed(car.id,'unleashed'),game.topSpeed(car)*1.10);
    assert.equal(maxSpeed(car.id,'race'),game.topSpeed(game.tuneFor(car,'survival'))*1.10);
    // The fastest honest message has to fit in one step of the road check too.
    assert(maxSpeed(car.id,'unleashed')*STEP_SECONDS+.5<=REACH,car.id+' outruns the road check');
  }
  assert.deepEqual(CHARACTERS,new Set(game.pickable(true).map(c=>c.id)));
  for (const id of [...Object.keys(CAR_LIMITS),...CHARACTERS,frame().plate]) {
    const checked=game.sanitise(id);
    assert(!checked.blocked && checked.text===id && game.mask(id,10)===id);
  }
});

test('32-room, 512-account and ten-minute solo limits, including rejected attempts',()=>{
  const {hub,time}=setup();
  for (let i=1;i<32;i++) assert(hub.join(player('owner'+i)).ok);
  denied(hub.join(player('over')),'busy');
  // 32 hosts and the refused 33rd already occupy admission counters.
  for (let i=33;i<512;i++) denied(hub.join(player(i),'bad'),'code');
  denied(hub.join(player(512),'bad'),'busy');
  time(15000);
  denied(hub.join(player(512),'bad'),'code');
  const solo=setup();
  for(let n=0;n<300;n++){
    solo.time(2000*n);
    assert(solo.hub.submit(host,frame(n,{v:0,z:2})).ok);
    assert.deepEqual(solo.hub.sweep(),[]);
  }
  solo.time(600000);
  assert.deepEqual(solo.hub.sweep(),[solo.joined.id]);
  assert.equal(solo.hub.hasRooms,false);
});

test('the largest single move is 0.6 seconds, even with two seconds of banked credit',()=>{
  const {hub,time,send}=setup();
  const first=send(0,{v:50});
  assert(first.ok);
  time(2000);
  denied(hub.submit(host,frame(1,{v:50,z:30.51})),'teleport',first.packet);
  assert(hub.submit(host,frame(2,{v:50,z:30.5})).ok);
});

test('a line held up for two and a half seconds, then everything at once: nothing honest refused, no speed gained',()=>{
  const long=new Roads({version:1,strips:[[5,5,...Array.from({length:301},(_,i)=>[0,0,i*1000]).flat()]]});
  // Pulling away, steady, and stopped dead by a wall in the middle of it. The phone skips a pose now and then.
  const cars={away:s=>[4*s*s,8*s],steady:s=>[60*s,60],wall:s=>s<4?[60*s,60]:[240+4*(s-4)**2,8*(s-4)]};
  for (const [name,car] of Object.entries(cars)) for (const from of [0,200,2500]) {
    const {hub,time}=setup(long);
    let at=0;
    for (let i=0;i<60;i++) {
      if (i%9===4) continue;
      const t=i*100, held=t>=from && t<from+2500;
      at=Math.max(at,(held?from+2500:t)+50);
      time(at);
      const [z,v]=car(t/1000), ack=hub.submit(host,frame(i,{t,z,v}));
      assert(ack.ok,`${name}, held from ${from} ms, message ${i}: ${ack.reason}`);
    }
  }
});
test('messages held back buy no more of them: a burst only after a silence, never over fifteen a second for long',()=>{
  const flood=(every,count,ms)=>{
    const {hub,time}=setup();
    let n=0; const passed=[];
    for(let at=0;at<=ms;at+=every) {
      time(at);
      let k=0;
      while(k<count && hub.submit(host,frame(n++,{v:0,z:1})).ok) k++;
      passed.push(k);
    }
    return passed;
  };
  assert.deepEqual(flood(2500,60,2500),[15,15+24]);
  // Two holds of two and a half seconds a second and a half apart: ten a second, all of it let through.
  const {hub,time}=setup();
  for(let i=0;i<100;i++) {
    const t=i*100; time(t>=1000&&t<3500 ? 3500 : t>=5000&&t<7500 ? 7500 : t);
    const ack=hub.submit(host,frame(i,{v:0,z:1}));
    assert(ack.ok,'message '+i+': '+ack.reason);
  }
  for(const every of [160,400,1000,1500,2900]) {
    const passed=flood(every,60,30000), sum=passed.reduce((a,b)=>a+b);
    assert(sum<=15*34,`a burst every ${every} ms: ${sum} messages in 30 s`);
  }
});
test('a false phone clock and every trick with silence gain three seconds of road once, never speed',()=>{
  const long=new Roads({version:1,strips:[[5,5,...Array.from({length:1001},(_,i)=>[0,0,i*1000]).flat()]]});
  const v=50;
  for (const lie of [0,300,5000]) {
    const {hub,time}=setup(long);
    let z=0, seq=0, t=0;
    assert(hub.submit(host,frame(seq++,{v,z,t})).ok);
    for (let ms=0;ms<60000;) {
      const silence=ms%6000===0 && ms>0;
      ms+=silence ? 2000 : 200;
      time(ms);
      // A step that is too long first, of every size, then the honest one.
      for (const step of [10+(seq*7%31)*.8,10]) {
        t+=100+lie;
        const ack=hub.submit(host,frame(seq++,{v,z:z+step,t}));
        if (ack.ok) { z+=step; break; }
        assert.notEqual(ack.disconnect,true,'at '+ms);
      }
      assert(z<=v*(ms/1000+3)+.5+v*.1+1e-6,`${z} m after ${ms} ms, clock +${lie}`);
    }
    assert(z>v*50);
  }
});

test('no car speeds up harder than its own engine for long: the jitter is lent once, not with every message',()=>{
  const open={covers:()=>true,permits:()=>true};
  for(const car of Object.keys(CAR_LIMITS)) for(const tune of ['race','unleashed']) for(const every of [67,100,200]) for(const stand of [0,1,5000]) {
    const pull=CAR_LIMITS[car].pull[tune], goal=Math.min(100,maxSpeed(car,tune)), from=stand===1?20:0;
    const {hub,time}=setup(open,{tune});
    let ms=0, seq=0, z=0, v=from;
    const send=(v2,z2)=>hub.submit(host,frame(seq++,{car,t:ms,v:v2,z:z2}));
    assert(send(v,z).ok);
    // Five minutes of steady driving, or five seconds at a light, then as hard as the server will have it.
    for(const wait=stand===1?60000:stand;ms<wait;) { ms+=100; time(ms); z+=v*.1; assert(send(v,z).ok); }
    const start=ms;
    while(v<goal && ms<start+60000) {
      ms+=every; time(ms);
      for(const gain of [60,20,8,4,2,1,.5]) {
        const next=Math.min(goal,v+gain*every/100);
        // What a cheat would send: refused, it tries less. (A new room each time would be the same.)
        const before=structuredClone(hub.players?.get?.(host)?.budget), ack=motion({v,x:0,y:0,z,travel:0,lift:0,seq:0,t:0,at:ms-every,car,plate:'OC0123',paint:0xabc123,character:'mateo-reyes'},frame(1,{car,t:ms,v:next,z:z+(v+next)/2*every/1000}),ms,before,tune);
        if(typeof ack==='string') continue;
        z+=(v+next)/2*every/1000; assert(send(next,z).ok); v=next;
        break;
      }
      if(ms-start>50000) assert.fail('it never got there');
    }
    const took=(ms-start)/1000, honest=(goal-from)/pull, hand=stand>1?3:0;
    assert(took>=honest-hand-.35,`${car} ${tune}, a message every ${every} ms: ${from} to ${goal} m/s in ${took} s, its engine needs ${honest.toFixed(1)}`);
  }
});
test('a car flat out from a standing start is never refused, whatever its line does',()=>{
  const open={covers:()=>true,permits:()=>true};
  let seed=77; const rnd=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const car of Object.keys(CAR_LIMITS)) for(const tune of ['race','unleashed']) for(let trial=0;trial<30;trial++) {
    const pull=CAR_LIMITS[car].pull[tune]/1.25, top=CAR_LIMITS[car].top[tune], {hub,time}=setup(open,{tune});
    let at=0, held=0, z=0, v=0;
    for(let i=0;i<300;i++) {
      if(rnd()<.02) held=i*100+300+rnd()*2200;                       // the line goes quiet, then lets everything go at once
      const crash=rnd()<.01, next=crash ? v*rnd() : Math.min(top,v+pull*.1);
      if(i) z+=(v+next)/2*.1; v=next;
      if(rnd()<.05) continue;                                        // the phone skipped one
      at=Math.min(Math.max(at,held,i*100+30-20*Math.log(1-rnd())),at+2900);
      time(at);
      const ack=hub.submit(host,frame(i,{car,v,z}));
      assert(ack.ok,`${car} ${tune}, drive ${trial}, message ${i} at ${v.toFixed(1)} m/s: ${ack.reason}`);
    }
  }
});
test('traffic can shove a slow car, once in five seconds and never past forty metres a second',()=>{
  const {hub,time}=setup();
  let ms=0, seq=0, z=0;
  const send=(v,step)=>{ ms+=100; time(ms); const ack=hub.submit(host,frame(seq++,{t:ms,v,z:z+step})); if(ack.ok) z+=step; return ack; };
  assert(send(5,0).ok);
  // Hit from behind at a light: 5 to 27 m/s between two messages. Then braking, and the same again too soon.
  assert(send(27,2).ok);
  for(let i=0;i<20;i++) assert(send(5,.5).ok);
  assert.equal(send(27,2).reason,'speed');
  assert(send(5,.5).ok);
  for(let i=0;i<30;i++) assert(send(5,.5).ok);
  assert(send(27,2).ok);
  for(let i=0;i<60;i++) assert(send(27,2.7).ok);
  assert.equal(send(41,3).reason,'speed');
});

test('standing still while claiming speed saves up three seconds, not more',()=>{
  const long=new Roads({version:1,strips:[[5,5,...Array.from({length:301},(_,i)=>[0,0,i*1000]).flat()]]});
  const {hub,time}=setup(long);
  let seq=0, z=0;
  for(let i=0;i<=200;i++) { time(i*100); assert(hub.submit(host,frame(seq++,{v:50,z:0})).ok); }
  for(let i=1;i<=20;i++) { time(20000+i*100); if(hub.submit(host,frame(seq++,{v:50,z:z+25})).ok) z+=25; }
  assert(z>=200 && z<=50*(2+3)+5.5,z+' m in two seconds');
});

test('an early tick borrows once, never half a metre or another tick per message',()=>{
  const {send}=setup();
  assert(send(0,{v:10}).ok);
  let last;
  for (let i=1;i<=3;i++) {
    const ack=send(i,{v:10,z:1.5*i});
    assert(ack.ok);
    last=ack.packet;
  }
  denied(send(4,{v:10,z:6}),'teleport',last);
  assert(send(5,{v:10,z:5}).ok);
});

test('200 one-minute drives at 30, 65, 100 and 200 mph survive uneven phone delays',()=>{
  // Deterministic order-preserving sockets. A single tick 30 ms late,
  // then a 60 ms connection plus exponentially distributed jitter.
  let seed=0x5951c;
  const jitter=()=>-15*Math.log(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)+1)/4294967297);
  const long=new Roads({version:1,strips:[[5,5,...Array.from({length:701},(_,i)=>[0,0,i*1000]).flat()]]});
  let delivered=0;
  for (const mph of [30,65,100,200]) for(let trial=0;trial<50;trial++){
    const {hub,time}=setup(long);
    const v=mph*.44704;
    let at=0;
    for (let i=0;i<600;i++){
      at=Math.max(at,i*100+60+(i===1?30:i>2?jitter():0));
      time(at);
      const ack=hub.submit(host,frame(i,{v,z:v*i/10}));
      assert(ack.ok,`${mph} mph, drive ${trial}, frame ${i}, reason ${ack.reason}`);
      delivered++;
    }
  }
  assert.equal(delivered,120000);
});

test('all Free Drive tunes allow the 10% downhill margin, including both 156 m/s cars',()=>{
  for(const car of Object.keys(CAR_LIMITS)) {
    const v=maxSpeed(car,'unleashed');
    const {send}=setup();
    denied(send(0,{car,v:v+.001}),'speed');
    assert(send(1,{car,v,z:0}).ok);
    assert(send(2,{car,v,z:v*.1}).ok);
    if(car==='oc-hyper' || car==='rossini-scarlatta') assert(send(3,{car,v:156,z:v*.1+15.6}).ok);
  }
});

test('a Hypercar jump never moves its approved deck; crash speed loss is legal',()=>{
  const {send}=setup();
  const car='oc-hyper';
  for(let i=0;i<=25;i++){
    const t=i/25;
    const jump=send(i,{car,lift:30*t*(1-t)});
    assert(jump.ok);
    assert.equal(jump.packet.y,0);
  }
  const impact=send(26,{car,v:0,z:113});
  assert(impact.ok);
  assert(send(27,{car,v:0,z:113}).ok);
  denied(send(28,{car,v:0,z:113,y:3.5}),'road',{...impact.packet,seq:27,t:2700,at:2700});
});

test('Reset is a validated fresh start, never a free warp to a different road',()=>{
  const roads={
    covers:p=>road.covers(p), permits:(a,b)=>road.permits(a,b),
    reset:(a,b)=>a.z===0 && b.z===300 && b.x===0 && b.v===12,
  };
  const {hub,send,time}=setup(roads);
  const first=send(0);
  assert(first.ok);
  time(100);
  const back=frame(1,{z:300,v:12});
  denied(hub.submit(host,back),'teleport',first.packet);
  denied(hub.reset(host,{...back,z:301}),'reset',first.packet);
  denied(hub.reset(host,{...back,paint:42}),'appearance',first.packet);
  const ack=hub.reset(host,back);
  assert(ack.ok);
  denied(hub.reset(host,frame(2,{v:0,z:302})),'rate',ack.packet);
  assert(send(2,{v:12,z:301.2}).ok);
});

test('in-room report, bilateral block, host-only removal, no target identity on the wire',()=>{
  const {hub,joined,time}=setup(), b=player('b'), c=player('c');
  const friend=hub.join(b,joined.code);
  const outside=hub.join(player('unrelated'));
  const third=hub.join(c,joined.code,[host]);
  assert(friend.ok && third.ok && outside.ok);
  assert.deepEqual(hub.peers(host),[{id:friend.id,label:'Driver 2',host:false}]);
  assert.deepEqual(hub.peers(c.accountId),[{id:friend.id,label:'Driver 2',host:false}]);
  for(const action of ['block','report','remove']){
    denied(hub[action](host,outside.id,'abuse'),'peer');
    denied(hub[action](host,joined.id,'abuse'),'peer');
  }
  denied(hub.remove(b.accountId,joined.id),'host');
  denied(hub.report(host,friend.id,'free text'),'reason');
  assert.deepEqual(hub.report(host,friend.id,'abuse'),{ok:true,id:friend.id,accountId:b.accountId});
  denied(hub.report(host,friend.id,'cheating'),'rate');
  assert(hub.block(host,friend.id).ok);
  assert.equal(hub.peers(host).length,0);
  assert.deepEqual(hub.submit(host,frame()).recipients,[]);
  assert.deepEqual(hub.submit(b.accountId,frame()).recipients,[third.id]);
  assert(hub.remove(host,friend.id).ok);
  denied(hub.submit(b.accountId,frame(1)),'session');
  time(4000);
  denied(hub.join(b,joined.code),'code');
});

test('disconnect reserves the seat even in a full room, without opening a teleport on reconnect',()=>{
  const {hub,joined,send,time}=setup();
  for (let i=0;i<7;i++) assert(hub.join(player(i),joined.code).ok);
  assert(send(0).ok);
  assert.equal(hub.disconnect(host),joined.id);
  assert.equal(hub.disconnect(host),undefined);
  denied(hub.join(player('extra'),joined.code),'full');
  time(100);
  const back=hub.join(player(),joined.code);
  assert(back.host && back.label===joined.label && back.id!==joined.id);
  const reject=hub.submit(host,frame(0,{z:300}));
  assert(!reject.ok && reject.reason==='teleport');
  assert.equal(reject.correction.id,back.id);
  assert.equal(reject.correction.z,0);
  assert(hub.submit(host,frame(1)).ok);
});

test('a compressed arrival on impact does not leave a stopped car owing travel forever',()=>{
  const {hub,send,time}=setup();
  assert(send(0).ok);
  time(20);
  assert(hub.submit(host,frame(1,{v:0,z:4})).ok);
  assert(send(2,{v:0,z:4}).ok);
  assert(send(3,{v:0,z:4}).ok);
});

test('Hypercar lift has a time limit, then a valid landing is accepted',()=>{
  const {send}=setup();
  const car='oc-hyper';
  let last;
  for(let i=0;i<=26;i++) {
    const ack=send(i,{car,lift:1});
    assert(ack.ok);
    last=ack.packet;
  }
  denied(send(27,{car,lift:1}),'lift',last);
  assert(send(28,{car}).ok);
});

test('a real local road reset is accepted and cannot cross to an unconnected strip',()=>{
  const {hub,send,time}=setup();
  const first=send(0);
  assert(first.ok);
  time(100);
  denied(hub.reset(host,frame(1,{z:300,v:0})),'reset',first.packet);
  assert(hub.reset(host,frame(1,{z:5,v:0})).ok);
  assert(send(2,{z:5,v:0}).ok);
  const divided=new Roads({version:1,strips:[[1,1,0,0,0,0,0,500],[1,1,0,0,1100,0,0,1950]]});
  const isolated=setup(divided);
  const start=isolated.send(1);
  assert(start.ok);
  isolated.time(200);
  denied(isolated.hub.reset(host,frame(2,{v:0,z:11.3})),'reset',start.packet);
});

test('the solo deadline cannot cut a backgrounded host’s five minutes short',()=>{
  const {hub,time,joined}=setup();
  for(let i=0;i<=270;i++){
    time(i*2000);
    assert(hub.submit(host,frame(i,{v:0,z:1})).ok);
  }
  assert(hub.disconnect(host));
  time(840000);
  assert(hub.join(player('friend'),joined.code).ok);
  const returning=hub.join(player(),joined.code);
  assert(returning.ok && returning.host);
});

test('host-first return keeps the remaining solo minute and the invite through the next sweep',()=>{
  for (const explicit of [true,false]) {
    const {hub,time,joined}=setup();
    for (let i=0;i<=270;i++) {
      time(i*2000);
      assert(hub.submit(host,frame(i,{v:0,z:1})).ok);
      assert.deepEqual(hub.sweep(),[]);
    }
    if (explicit) assert(hub.disconnect(host));
    time(780000);
    const back=hub.join(player(),joined.code);
    assert(back.ok && back.host && back.id!==joined.id);
    for(let i=0;i<30;i++) {
      time(780000+i*2000);
      assert(hub.submit(host,frame(i,{v:0,z:1})).ok);
      assert.deepEqual(hub.sweep(),[]);
    }
    if (explicit) {
      time(839999);
      assert(hub.join(player('friend'),joined.code).ok);
      time(840000);
      assert.deepEqual(hub.sweep(),[]);
      assert.equal(hub.peers(host).length,1);
    } else {
      // The four idle minutes do not renew the ten-minute solo allowance.
      time(840000);
      assert.deepEqual(hub.sweep(),[back.id]);
      assert.equal(hub.hasRooms,false);
    }
  }
});
