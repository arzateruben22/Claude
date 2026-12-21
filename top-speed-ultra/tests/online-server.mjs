// Node 24. Local test authority only. No keys, browser or running service.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { DriveHub } from '../server/drive/hub.ts';
import { CHARACTERS, SPEED_MPS } from '../server/drive/protocol.ts';
import { Roads } from '../server/drive/roads.ts';

// A straight kilometre, 10 m across. The real map is tested independently by
// online-roads.mjs and the two-page drive. This fixture isolates server timing.
const road=new Roads({version:1,strips:[[5,5,...Array.from({length:101},(_,i)=>[0,0,i*1000]).flat()]]});
const player=(id='a')=>({accountId:'private-'+id,ageBand:'13-17',social:true});
const host=player().accountId;
const frame=(n=0,change={})=>({
  seq:n,t:100*n,x:0,y:0,z:4.4704*n,h:0,v:44.704,car:'rossini-gt',
  plate:'OC0123',character:'mateo-reyes',paint:0xabc123,...change,
});
const denied=(result,reason)=>assert.deepEqual(result,{ok:false,reason});
function setup(roads=road) {
  let ms=0;
  const hub=new DriveHub(roads,()=>ms);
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
  const ack=send(0);
  assert.deepEqual(ack,{ok:true,packet:{...frame(),id:joined.id,at:0},recipients:guests.map(g=>g.id)});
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

test('silent peers expire at 3 seconds, with no slot or room leak',()=>{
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
  denied(hub.join(player('c'),joined.code),'code');
});

test('bad-code attempts are limited and rejected joins consume no seats',()=>{
  const {hub,joined,time}=setup();
  for(const code of ['',false,'bad','1234567','A'.repeat(10000)]) denied(hub.join(player('b'),code),'code');
  denied(hub.join(player('b'),joined.code),'rate');
  time(15000);
  assert(hub.join(player('b')).ok);
});

test('10 Hz is accepted, even malformed or forged messages consume the interval',()=>{
  const {hub,send,time}=setup();
  for(let i=0;i<100;i++) {
    assert(send(i).ok);
    time(i*100+99);
    denied(hub.submit(host,frame(i+1,{t:1e8+i})),'rate');
  }
  denied(send(100,{id:'mine'}),'packet');
  denied(hub.submit(host,frame(100)),'rate');
  assert(send(101).ok);
});

test('reject a valid-road teleport, oversized clock advance and repeated tiny overrun',()=>{
  const {send}=setup();
  assert(send(0).ok);
  denied(send(1,{t:1e8,z:300}),'teleport');
  assert(send(2).ok);
  denied(send(3,{x:4,z:8.9408}),'teleport');
  denied(send(4,{z:0}),'teleport');
  assert(send(5).ok);
  const slow=setup().send;
  assert(slow(0,{v:0,z:1}).ok);
  assert(slow(1,{v:0,z:1.4}).ok);
  denied(slow(2,{v:0,z:1.8}),'teleport');
  denied(slow(30,{v:0,z:90}),'teleport');
});

test('off-road starts, wrong decks and crossing an unpaved gap are rejected',()=>{
  const {send}=setup();
  denied(send(0,{x:10}),'road');
  denied(send(1,{y:30}),'road');
  const divided=new Roads({version:1,strips:[[1,1,0,0,0,0,0,500],[1,1,0,0,1320,0,0,1950]]});
  const run=setup(divided).send;
  assert(run(1).ok);
  denied(run(3),'road');
});

test('hard car caps, acceleration, sender order and fixed session appearance',()=>{
  const {send}=setup();
  denied(send(0,{v:96}),'speed');
  denied(send(1,{v:-40}),'speed');
  assert(send(2).ok);
  denied(send(3,{v:81}),'speed');
  denied(send(4,{seq:2}),'replay');
  denied(send(5,{t:200}),'replay');
  denied(send(6,{character:'chad'}),'appearance');
  denied(send(7,{plate:'OC1111'}),'appearance');
  denied(send(8,{car:'oc-hyper'}),'appearance');
  denied(send(9,{paint:23}),'appearance');
});

test('closed schema refuses identities, coordinates, text, custom plates and unbounded numbers',()=>{
  const invalid=[{handle:'x'},{accountId:host},{id:'spoof'},{at:0},{voice:false},{text:'hello'},
    {v:NaN},{seq:0.1},{seq:-1},{t:Infinity},{x:-70000},{z:70000},{h:4},{y:1e4},{z:'3'},
    {plate:'OC1234\n'},{plate:'MYNAME'},{paint:0x1000000},{paint:-1},{paint:0.1},
    {car:'constructor'},{character:'chadaline'},{character:'sms'},{character:'A'.repeat(2048)}];
  const {send,hub,time}=setup();
  invalid.forEach((change,i)=>denied(send(i,change),'packet'));
  for (const [i,p] of [null,[],{},false,'',Object.create(frame())].entries()) {
    time((i+invalid.length)*100);
    denied(hub.submit(host,p),'packet');
  }
});

test('the server allowlists track the actual Free Drive tunes and current playable cast',async()=>{
  const result=await build({stdin:{contents:`
    export { CARS,topSpeed } from './src/game/cars';
    export { pickable } from './src/onfoot/cast';
    export { sanitise,mask } from './src/net/filter';`,resolveDir:process.cwd()},
    write:false,format:'esm',platform:'node',bundle:true,define:{'import.meta.env':'{}'}});
  const game=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
  assert.deepEqual(SPEED_MPS,new Map(game.CARS.map(car=>[car.id,Math.ceil(game.topSpeed(car))])));
  assert.deepEqual(CHARACTERS,new Set(game.pickable(true).map(c=>c.id)));
  for (const id of [...SPEED_MPS.keys(),...CHARACTERS,frame().plate]) {
    const checked=game.sanitise(id);
    assert(!checked.blocked && checked.text===id && game.mask(id,10)===id);
  }
});
