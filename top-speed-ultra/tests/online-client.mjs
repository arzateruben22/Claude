// Node 24. Protocol and presentation checks without a browser or network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
const js=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {DriveClient} from './src/net/online/session';
  export {setBlockWords} from './src/net/filter';
  export {FREE_DRIVE_ONLINE} from './src/game/settings';
`},bundle:true,format:'esm',platform:'node',define:{'import.meta.env':'{}'},write:false});
const {DriveClient,setBlockWords,FREE_DRIVE_ONLINE}=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].text).toString('base64'));
const seat={car:'rossini-gt',paint:0xe5934c,character:'mateo-reyes',plate:'OC1682'};
const grant={ok:true,id:crypto.randomUUID(),chat:false,code:'BCD246'};
const id=crypto.randomUUID();
const motion={x:0,y:0,z:0,h:0,v:10};
const packet={...seat,...motion,id,t:5000,seq:1,at:75};
async function joined(){
  const c=new DriveClient(seat);
  assert(await c.join(async()=>grant,'free',true));
  c.ping(1000,75,1150);
  return c;
}
test('Online is unavailable and Free Drive alone shows the disabled control',async()=>{
  assert.equal(FREE_DRIVE_ONLINE.available,false);
  assert.match(FREE_DRIVE_ONLINE.note,/coming soon/i);
  const menu=await readFile('src/ui/App.tsx','utf8');
  assert.match(menu,/<button[^>]*aria-disabled="true"[^>]*FREE_DRIVE_ONLINE.label/);
  assert.doesNotMatch(menu,/net\/online\//);
});
test('join is explicit, checks the invite and mode before sending, ignores late admission after kill',async()=>{
  const c=new DriveClient(seat);
  const unexpected=async()=>assert.fail('must not request admission');
  assert.equal(await c.join(unexpected,'free'),false);
  assert.equal(await c.join(unexpected,'pursuit',true),false);
  assert.equal(await c.join(unexpected,'free',true,'!'),false);
  assert.equal(await c.join(async()=>grant,'free',true,'DDF222'),false);
  assert.equal(await c.join(async()=>({...grant,chat:true}),'free',true),false);
  const pending=c.join(async()=>grant,'free',true);
  c.close();
  assert.equal(await pending,false);
  assert.equal(c.send(0,motion),undefined);
});
test('10 Hz at 120 Hz physics, no catch-up burst, no account fields',async()=>{
  const c=await joined();
  const values=Array.from({length:1200},(_,i)=>c.send(i*1000/120,{...motion,handle:'extra'})).filter(Boolean);
  assert.equal(values.length,100);
  assert.deepEqual(values[0],{...seat,...motion,t:0,seq:1});
  assert(c.send(20000,motion));
  assert.equal(c.send(20001,motion),undefined);
});
test('bounded packet, plate filter, stale, self, replay, leave, disconnect and seven other seats',async()=>{
  const c=await joined();
  for(const invalid of [null,{...packet,car:'unknown'},{...packet,id:grant.id},{...packet,chat:'unexpected'},
      {...packet,x:Infinity},{...packet,paint:-1},{...packet,character:'unknown'},{...packet,plate:'xxxx'}]) {
    assert.equal(c.receive(invalid,1150),false);
  }
  setBlockWords([seat.plate]);
  try { assert.equal(c.receive(packet,1150),false); } finally { setBlockWords([]); }
  assert(!c.receive(packet,2000));
  assert(c.receive(packet,1150));
  assert(!c.receive(packet,1150));
  for(let i=0;i<6;i++) assert(c.receive({...packet,id:crypto.randomUUID()},1150));
  assert.equal(c.sample(1150).length,7);
  assert(!c.receive({...packet,id:crypto.randomUUID()},1150));
  c.leave(id);
  assert.equal(c.sample(1150).length,6);
  assert.deepEqual(c.sample(4150),[]);
});
test('interpolate heading across pi, bound coasting after loss, stop drawing at timeout',async()=>{
  const c=await joined();
  assert(c.receive({...packet,h:Math.PI-.1},1150));
  assert(c.receive({...packet,seq:2,t:5100,at:175,z:-1,h:-Math.PI+.1},1250));
  const [p]=c.sample(1300);
  assert(Math.abs(Math.abs(p.h)-Math.PI)<.001);
  assert(Math.abs(p.x)<.08 && Math.abs(p.z+3)<.025);
  assert.deepEqual(c.sample(2800),c.sample(3500));
  assert.deepEqual(c.sample(4250),[]);
});
