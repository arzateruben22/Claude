// The same adapter with a fake authenticated client, no keys, external I/O or browser.
import {test,after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles} = await build({ entryPoints:['src/net/realtimeTransport.ts'],bundle:true,write:false,format:'esm' });
const {createRealtimeDrive} = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

const id = n => '00000000-0000-0000-0000-'+String(n).padStart(12,'0');
const own = {id:id(1),handle:'Road_1'};
const room = 'drive:ca-55';
const car = {x:0,y:0,z:0,v:89,h:0,seq:1,t:1,paint:0x12578a,car:'oc-hyper',mode:'free',talking:false,voice:false};
const local = () => ({...car,...own});
const envelope = (n,update={}) => ({type:'broadcast',event:'oc-drive',
  payload:{op:'pose',room,from:id(n),data:{...car,id:id(n),handle:'Road_'+n,...update}}});
const settle = () => new Promise(r=>setImmediate(r));
const oldClock = globalThis.performance;
let now=0;
globalThis.performance = {now:()=>now};
after(()=>{globalThis.performance=oldClock;delete globalThis.window;});

function mock(ticket=own) {
  const boxes=[], commands=[], cleared=[];
  let signedIn=true, callback;
  globalThis.window=Object.assign(new EventTarget(),{
    setInterval(fn,ms) { assert.equal(ms,250); callback=fn;return 1; },
    clearInterval(){ callback=null; },
  });
  const client={
    async rpc(name,args) {
      commands.push({name,...args});
      return {data:name==='oc_drive_ticket'?ticket:true,error:null};
    },
    channel(topic,options) {
      assert.equal(options.config.private,true);
      const box={
        topic,
        on(type,filter,fn){assert.equal(type,'broadcast');assert.equal(filter.event,'oc-drive');this.emit=fn;},
        subscribe(status){this.status=status;status('SUBSCRIBED');},
      };
      boxes.push(box);
      return box;
    },
    async removeChannel(box) { cleared.push(box); },
  };
  return {client,boxes,commands,cleared,options:{enabled:true,client,isCurrent:()=>signedIn},
    tick:()=>callback?.(),signOut:()=>{signedIn=false;}};
}

test('disabled by default and no local account or unfiltered display name can join',async()=>{
  const m=mock();
  assert.equal(await createRealtimeDrive(),null);
  assert.equal(await createRealtimeDrive({...m.options,enabled:false}),null);
  m.signOut();
  assert.equal(await createRealtimeDrive(m.options),null);
  assert.equal(m.commands.length,0);
  const offline=mock();
  offline.client.rpc=async()=>{throw new Error('offline');};
  assert.equal(await createRealtimeDrive(offline.options),null);
  assert.equal(offline.boxes.length,0);
  for(const bad of [null,{...own,handle:'no links'},{...own,handle:'ass'},{...own,id:'x'},{...own,age:18}]){
    const r=mock(bad);
    assert.equal(await createRealtimeDrive(r.options),null);
    assert.equal(r.boxes.length,0);
  }
});

test('private inbox, fixed cadence, car-only fields, no voice or text, stale room immunity',async()=>{
  const m=mock(),p=await createRealtimeDrive(m.options);
  assert.equal(p.handle,own.handle);
  assert.equal(p.id,own.id);
  p.join('pursuit',local);
  assert.equal(m.boxes.length,0);
  p.join(room,local);
  await settle();
  assert.equal(m.boxes[0].topic,'oc-drive:'+p.id+':1');
  assert.equal(m.commands[1].p_op,'join');
  assert.deepEqual(Object.keys(m.commands[2].p_data).sort(),['car','h','paint','seq','t','v','x','y','z']);
  p.signal({kind:'offer'});p.sendText({text:'no'});
  assert.equal(m.commands.length,3);
  m.tick();await settle();
  assert.equal(m.commands[3].p_op,'pose');
  p.join('drive:i-405',local);await settle();
  assert.equal(m.commands[4].p_op,'leave');
  assert.equal(m.cleared[0],m.boxes[0]);
  assert.equal(m.boxes[1].topic,'oc-drive:'+p.id+':2');
  m.boxes[0].emit(envelope(2)); // delayed old lease
  m.boxes[1].emit(envelope(2)); // wrong room
  assert.equal(p.peers().length,0);
  const next=envelope(2);next.payload.room='drive:i-405';m.boxes[1].emit(next);
  assert.equal(p.peers().length,1);
  window.dispatchEvent(new Event('pagehide'));
  assert.equal(m.commands.at(-1).p_op,'leave');
  assert.equal(m.cleared.length,2);
  assert.equal(p.peers().length,0);
  p.close();
});

test('a forged sender, malformed event, movement jump, overflow and stale packets are dropped',async()=>{
  const m=mock(),p=await createRealtimeDrive(m.options);
  const live=[],left=[];
  p.on('presence',x=>live.push(x));p.on('leave',x=>left.push(x));
  p.join(room,local);await settle();
  const emit=m.boxes[0].emit;
  for(const invalid of [null,{},false,[],envelope(1),envelope(2,{id:id(3)}),envelope(2,{mode:'other'}),
    envelope(2,{voice:true}),envelope(2,{handle:'x'.repeat(10000)}),envelope(2,{seq:2,t:Infinity}),
    {...envelope(2),event:'text'},{...envelope(2),meta:{replayed:true}},
    {...envelope(2),other:'bad'},envelope(2,{text:'x'})])emit(invalid);
  assert.equal(live.length,0);
  for(let i=2;i<=10;i++)emit(envelope(i));
  emit(envelope(2,{x:6000,t:250,seq:2}));
  emit(envelope(2));
  assert.equal(live.length,8);
  now+=3000;m.tick();
  assert.equal(left.length,8);
  assert.equal(p.peers().length,0);
  p.close();
});

test('reports only send reason codes, a block drops the peer, sign-out never forwards another frame',async()=>{
  const m=mock(),p=await createRealtimeDrive(m.options);
  p.join(room,local);await settle();
  m.boxes[0].emit(envelope(2));
  p.report(id(2),'custom text');
  p.block({from:id(4),to:id(2),on:true});
  assert.equal(m.commands.length,3);
  p.report(id(2),'safety');
  p.block({from:p.id,to:id(2),on:true});
  assert.deepEqual(m.commands[3].p_data,{to:id(2),reason:'safety'});
  assert.equal(p.peers().length,0);
  m.signOut();m.tick();
  assert.equal(m.commands.length,5);
  assert.equal(m.cleared.length,1);
  m.boxes[0].emit(envelope(3));
  assert.equal(p.peers().length,0);
});
