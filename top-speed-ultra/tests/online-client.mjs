// Node 24. Protocol and presentation checks without a browser or network.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { readFile, readdir } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';
const js=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {connectOwnerDrive} from './src/net/online/socket';
  export {DriveClient} from './src/net/online/session';
  export {DriveAdapter} from './src/net/online/adapter';
  export {words} from './src/net/online/words';
  export {setBlockWords} from './src/net/filter';
  export {FREE_DRIVE_ONLINE} from './src/game/settings';
`},bundle:true,format:'esm',platform:'node',define:{'import.meta.env':'{}'},write:false});
const {connectOwnerDrive,DriveClient,DriveAdapter,words,setBlockWords,FREE_DRIVE_ONLINE}=await import('data:text/javascript;base64,'+Buffer.from(js.outputFiles[0].text).toString('base64'));
import { CAR_LIMITS } from '../src/net/driveLimits.ts';
const seat={car:'rossini-gt',paint:0xe5934c,character:'mateo-reyes',plate:'OC1682'};
const grant={ok:true,label:'Driver 1',host:true,id:crypto.randomUUID(),chat:false,tune:'unleashed',code:'BCD246'};
const id=crypto.randomUUID();
const motion={x:0,y:0,z:0,h:0,travel:0,v:10,lift:0};
const packet={...seat,...motion,id,label:'Driver 2',t:5000,seq:1,at:75};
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
  // A relative re-export, lazy import or helper outside the menu must not
  // bring the private adapter into a normal game build either.
  const root=resolve('src/net/online');
  for(const path of await readdir('src',{recursive:true})) {
    const file=resolve('src',path);
    if(!/\.[cm]?[jt]sx?$/.test(path)||!relative(root,file).startsWith('..'))continue;
    const source=await readFile(file,'utf8');
    for(const [,spec] of source.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"`]([^'"`]+)['"`]/g)){
      const target=resolve(dirname(file),spec);
      assert(!/(?:^|\/)net\/online(?:\/|$)/.test(spec)&&relative(root,target).startsWith('..'),file+' imports '+spec);
    }
  }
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
  for(let i=0;i<6;i++) assert(c.receive({...packet,id:crypto.randomUUID(),label:'Driver '+(i+3)},1150));
  assert.equal(c.sample(1150).length,7);
  assert(!c.receive({...packet,id:crypto.randomUUID()},1150));
  c.leave(id);
  assert.equal(c.sample(1150).length,6);
  assert.deepEqual(c.sample(4150),[]);
});
test('interpolate heading across pi, bound coasting after loss, stop drawing at timeout',async()=>{
  const c=await joined();
  assert(c.receive({...packet,h:Math.PI-.1,travel:Math.PI},1150));
  assert(c.receive({...packet,seq:2,t:5100,at:175,z:-1,h:-Math.PI+.1,travel:Math.PI},1250));
  const [p]=c.sample(1300);
  assert(Math.abs(Math.abs(p.h)-Math.PI)<.001);
  assert(Math.abs(p.x)<.08 && Math.abs(p.z+3)<.025);
  assert.deepEqual(c.sample(2800),c.sample(3500));
  assert.deepEqual(c.sample(4250),[]);
});

test('lowest-latency ping survives a late asymmetric echo',async()=>{
  const c=await joined();
  c.ping(1200,400,1830);
  assert(c.receive({...packet,at:825},1900));
  const p=c.sample(1900)[0];
  assert(Math.abs(p.z-1.5)<1e-6);
});
test('drift, reverse, landing, malformed motion and reset anchoring',async()=>{
  const limit=CAR_LIMITS[seat.car].top.unleashed*1.1;               // the rule: a tenth over the car's own top speed, for a downhill
  const c=await joined();
  for(const delta of [{travel:NaN},{travel:4},{lift:10},{lift:1},{label:'Driver 9'},{label:'handle'},{v:limit+.01},{v:-38.01}])
    assert(!c.receive({...packet,...delta},1150));
  const fastest=await joined();
  assert(fastest.receive({...packet,v:limit-.01},1150),'the car\'s own limit is legal');
  assert(c.receive({...packet,h:Math.PI/6,v:26.82},1150));
  const [drift]=c.sample(1200);
  assert.equal(drift.x,0);
  assert(Math.abs(drift.z-5.364)<.00001);
  const next={...packet,seq:2,t:5100,at:175,z:-30,v:-12};
  assert(c.receive(next,1250,true));
  assert(Math.abs(c.sample(1250)[0].z+31.8)<1e-5);
  assert(!c.receive(packet,1251,true));
  const airborne={...packet,id:crypto.randomUUID(),label:'Driver 3',car:'oc-hyper',v:155,lift:3.5};
  assert(c.receive(airborne,1250));
  assert.equal(c.sample(1250)[1].lift,3.5);
});
test('one refusal gives a safe anchor without muting the next update, disconnect clears it',async()=>{
  const c=await joined();
  const correction={...packet,id:grant.id,label:grant.label};
  c.refused(correction,false);
  assert.deepEqual(c.correction,correction);
  c.refused(packet,false);
  assert.deepEqual(c.correction,correction);
  assert(c.send(1300,motion));
  c.refused(correction,true);
  assert.equal(c.correction,undefined);
  assert.equal(c.send(1400,motion),undefined);
});
test('private Worker link is opt-in, rejects mismatched sockets and restores all drive hooks on kill',async t=>{
  // Exercise the real ticket, socket and ghost lifecycle on the CPU.
  // Never open a port or use a service credential.
  let link,frame,reset=0,rejoin=0,secretRequests=0,links=0,adopted=0,now=0;
  const commands=[], urls=[];
  const origin='https://owner.invalid', remote='wss://owner.invalid/drive/ws';
  const replace=(key,value)=>{
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):Reflect.deleteProperty(globalThis,key));
  };
  const options={origin,enabled:false,bearer:async()=>{secretRequests++;return 'fixture';}};
  const game={mode:'free',venue:()=>null,tagState:()=>null,adopt:(_,on)=>{adopted+=on?1:-1;},
    car:{root:{position:{x:0,z:0}}},phys:{x:0,y:0,z:0,s:0,altitude:0,vx:30,vy:10,psi:0},path:{id:1},
    rejoin(){rejoin++;},resetCar(){reset++;}};
  replace('performance',{now:()=>now});
  replace('requestAnimationFrame',cb=>{frame=cb;return 1;});
  replace('cancelAnimationFrame',()=>{frame=null;});
  let status;
  replace('document',{body:{append(){}},createElement(){return {
    textContent:'',append(){},remove(){},setAttribute(name,value){
      if(name==='role' && value==='status')status=this;
    },
  };}});
  let target='wss://wrong.invalid/drive/ws';
  replace('fetch',async (url,opts)=>{
    assert.equal(url.href,origin+'/drive/join');
    assert.equal(opts.headers.Authorization,'Bearer fixture');
    assert.equal(opts.redirect,'error');
    assert.equal(opts.body,'{}');
    return {ok:true,json:async()=>({ok:true,ticket:'one time',ws:target})};
  });
  replace('WebSocket',class {
    static OPEN=1;
    readyState=1;
    constructor(url) {
      links++;link=this;urls.push(url);
      queueMicrotask(()=>this.onmessage({data:JSON.stringify({type:'joined',...grant})}));
    }
    send(text){commands.push(JSON.parse(text));}
    close(){this.readyState=3;}
  });
  assert.equal(await connectOwnerDrive(game,seat,options),undefined);
  options.enabled=true;
  assert.equal(await connectOwnerDrive(game,seat,{...options,origin:'http://owner.invalid'}),undefined);
  assert.equal(await connectOwnerDrive({...game,mode:'pursuit'},seat,options),undefined);
  assert.equal(await connectOwnerDrive({...game,outing:{}},seat,options),undefined);
  assert.equal(await connectOwnerDrive({...game,tagState:()=>({side:0})},seat,options),undefined);
  assert.equal(await connectOwnerDrive(game,seat,{...options,code:'invalid'}),undefined);
  assert.equal(secretRequests,0);
  assert.equal(await connectOwnerDrive(game,seat,options),undefined);
  assert.equal(links,0);
  target=remote;
  const prior={reset:game.resetCar,rejoin:game.rejoin};
  const connection=await connectOwnerDrive(game,seat,options);
  assert.equal(connection?.code,grant.code);
  assert.deepEqual(urls,[remote+'?t=one%20time']);
  assert.deepEqual(commands.map(m=>m.type),['ping','state']);
  assert(Math.abs(commands[1].packet.travel-Math.atan2(10,30))<1e-8);
  assert.equal(commands[1].packet.h,0);
  assert.equal(adopted,1);
  // The room says how it is fair, and a refused position adds nothing to read.
  assert.equal(status.textContent,'Unleashed cars are allowed in this room. They are faster than the rest.');
  link.onmessage({data:JSON.stringify({type:'error',reason:'road'})});
  assert.equal(status.textContent,'Unleashed cars are allowed in this room. They are faster than the rest.');
  link.onmessage({data:JSON.stringify({type:'error',reason:'storage',action:'report'})});
  assert.equal(status.textContent,'Could not confirm your report. Try again.');
  link.onmessage({data:JSON.stringify({type:'error',reason:'storage',action:'block'})});
  assert.equal(status.textContent,'Block applies in this room only. Could not save it.');
  link.onmessage({data:JSON.stringify({type:'error',reason:'rate',action:'report'})});
  assert.equal(status.textContent,'Please wait before reporting again.');
  link.onmessage({data:JSON.stringify({type:'ok',action:'report',id})});
  assert.equal(status.textContent,'Report sent.');
  game.resetCar();
  now=25;frame();
  assert.equal(commands.length,2);
  now=100;frame();
  game.rejoin();
  now=200;frame();
  now=300;frame();
  assert.deepEqual(commands.map(m=>m.type),['ping','state','reset','reset','state']);
  assert.equal(reset,1);
  assert.equal(rejoin,1);
  options.enabled=false;
  now=400;frame();
  assert.equal(adopted,0);
  assert.equal(commands.at(-1).type,'leave');
  assert.equal(link.readyState,3);
  assert.equal(frame,null);
  assert.equal(game.resetCar,prior.reset);
  assert.equal(game.rejoin,prior.rejoin);
});

// A page with no screen: enough of a document for the room's own labels and status line.
function page(t,extra={}) {
  const all={document:{body:{append(){}},createElement:()=>({append(){},remove(){},setAttribute(){},textContent:''})},...extra};
  for(const [key,value] of Object.entries(all)) {
    const old=Object.getOwnPropertyDescriptor(globalThis,key);
    Object.defineProperty(globalThis,key,{value,configurable:true});
    t.after(()=>old?Object.defineProperty(globalThis,key,old):Reflect.deleteProperty(globalThis,key));
  }
}
function drivenCar(id) {
  const calls=[],chips=[];
  const game={mode:'free',driving:id,venue:()=>null,tagState:()=>null,adopt(){},hyper:{live:id==='oc-hyper'},ev:{hud(h){chips.push(h.tune);}},
    car:{root:{position:{x:0,z:0}}},phys:{x:0,y:0,z:0,s:0,altitude:0,vx:30,vy:0,psi:0},path:{id:1},resetCar(){},rejoin(){},
    configureCar(){calls.push('body');},setHyper(on){calls.push('jump '+on);this.hyper.live=on;},
    applyCarChoice(mode){calls.push(mode);if(mode!=='free')this.hyper.live=false;this.configureCar(mode);}};
  return {game,calls,chips};
}
test('beside others a paid car runs its race tune and says so; leaving gives its own back, the body never rebuilt',async t=>{
  page(t);
  for(const [id,back] of [['oc-hyper',['free','jump true']],['rossini-scarlatta',['free']]]) {
    const {game,calls,chips}=drivenCar(id);
    const room=new DriveAdapter(game,{...seat,car:id},()=>{});
    assert(await room.join(async()=>({...grant,tune:'race'}),true));
    assert.deepEqual(calls,['survival']);
    game.ev.hud({tune:'Unleashed'});
    room.close(false);
    game.ev.hud({tune:'Unleashed'});
    assert.deepEqual(chips,['Race tune','Unleashed']);
    assert.deepEqual(calls,['survival',...back]);
    game.configureCar();
    assert.equal(calls.at(-1),'body');
  }
  // An earnable car has one tune, and an Unleashed room changes nobody's.
  for(const [id,tune] of [['rossini-corsa','race'],['oc-hyper','unleashed']]) {
    const {game,calls}=drivenCar(id);
    const room=new DriveAdapter(game,{...seat,car:id},()=>{});
    assert(await room.join(async()=>({...grant,tune}),true));
    room.close(false);
    assert.deepEqual(calls,[]);
  }
  // A Pursuit started from the room has its own tune on already. Leaving must not put Free Drive's back.
  const {game,calls}=drivenCar('oc-hyper');
  const room=new DriveAdapter(game,{...seat,car:'oc-hyper'},()=>{});
  assert(await room.join(async()=>({...grant,tune:'race'}),true));
  game.mode='survival';
  room.frame(0,0);
  assert.deepEqual(calls,['survival']);
  // A round of Cops & Robbers keeps the mode 'free' (the real game is checked in online-drive-pages.mjs).
  {
    const {game,calls}=drivenCar('oc-hyper'), sent=[];
    const room=new DriveAdapter(game,{...seat,car:'oc-hyper'},m=>sent.push(m.type));
    assert(await room.join(async()=>({...grant,tune:'race'}),true));
    game.tagState=()=>({side:0});
    room.frame(0,0);
    assert.deepEqual(calls,['survival']);
    assert.deepEqual(sent,['leave']);
    assert.equal(room.client.code,undefined);
  }
  // A server that does not say which tune its room runs is not joined.
  const {tune:_,...silent}=grant;
  assert.equal(await new DriveClient(seat).join(async()=>silent,'free',true),false);
});
test('a full house and a dropped line give the player a sentence and leave the solo drive alone',async t=>{
  let answer, link;
  page(t,{
    fetch:async()=>answer,
    requestAnimationFrame:()=>1, cancelAnimationFrame(){},
    WebSocket:class {static OPEN=1;readyState=1;constructor(){link=this;queueMicrotask(()=>this.onmessage({data:JSON.stringify({type:'joined',...grant,tune:'race'})}));}send(){}close(){}},
  });
  const {game,calls}=drivenCar('rossini-gt'), before=JSON.stringify(game), heard=[];
  const options={origin:'https://owner.invalid',enabled:true,bearer:async()=>'fixture',ended:(...a)=>heard.push(a)};
  for(const reason of ['online-full','full','rate','policy','disabled']) {
    answer={ok:false,json:async()=>({ok:false,reason})};
    assert.equal(await connectOwnerDrive(game,seat,options),undefined);
    assert.deepEqual(heard.pop(),[reason,words(reason)]);
  }
  assert.equal(words('online-full'),'Online is full right now. Try again in a few minutes.');
  answer={ok:false,json:async()=>{throw Error('not json');}};
  assert.equal(await connectOwnerDrive(game,seat,options),undefined);
  assert.deepEqual(heard.pop(),['server','Could not reach the online room. You can keep driving solo.']);
  assert.deepEqual(heard,[]);
  answer={ok:true,json:async()=>({ok:true,ticket:'one',ws:'wss://owner.invalid/drive/ws'})};
  assert(await connectOwnerDrive(game,seat,options));
  link.onclose({reason:'idle'});
  link.onclose({reason:'closed'});
  assert.deepEqual(heard,[['idle','You were parked for a while, so you are back in solo.']]);
  assert.equal(game.mode,'free');
  assert.equal(JSON.stringify(game),before);
  assert.deepEqual(calls,[]);
});
