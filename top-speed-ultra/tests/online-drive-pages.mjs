// Requires npm run build. node tests/online-drive-pages.mjs [dist/top-speed-ultra.html]
// The owner-only adapter is injected into two independent game pages. No user
// server, account or production connection. A shared clock schedules packet
// delivery, not car motion: each car runs Game.fastForward at the usual 120 Hz.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import {DriveHub} from '../server/drive/hub.ts';
import {Roads} from '../server/drive/roads.ts';
import {bakeRoads} from '../server/drive/bake-roads.mjs';
import {venueBrowser} from './venue-browser.mjs';

const file=resolve(process.argv[2] || process.env.GAME_HTML || 'dist/top-speed-ultra.html');
assert(existsSync(file),'Run npm run build first or supply a frozen game.');
const url=pathToFileURL(file).href+'#owner=1';
const out=resolve('tests/out/online-drive-pages');
mkdirSync(out,{recursive:true});
const users=['fixtureA','fixtureB'].map((accountId,i)=>({accountId,ageBand:i?'18+':'13-17',social:true}));
const cars=[
  {car:'oc-hyper',paint:0x9cc8ff,plate:'OC1682',character:'mateo-reyes'},
  {car:'rossini-gt',paint:0xe5620b,plate:'OC0941',character:'jas-cruz'},
];
const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:"import {DriveAdapter} from './src/net/online/adapter';window.DriveAdapter=DriveAdapter;"},
  bundle:true,format:'iife',define:{'import.meta.env':'{}'},write:false,
});
const roads=new Roads(await bakeRoads());
let time=0;
const hub=new DriveHub(roads,()=>time);
const browser=await venueBrowser(), errors=[], members=[], pages=[];
const both=fn=>Promise.all(pages.map(fn));
async function boot(i) {
  const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:3,isMobile:true,hasTouch:true});
  page.setDefaultTimeout(900000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('websocket',()=>errors.push('unexpected WebSocket'));
  await page.addInitScript(({car,paint,character,time})=>{
    localStorage.setItem('tsu.settings',JSON.stringify({v:9,owner:true,quality:'low',style:'retro',
      qualityChosen:true,adaptive:false,start:'CA-91 West',time,weather:'clear',handling:.35,
      paints:{[car]:paint},character,chat:false}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,rounds:[]}));
    localStorage.setItem('tsu.ownerCar',car);
  },{...cars[i],time:i?'night':'day'});
  await page.goto(url);
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(()=>window.__game.hold(true));
  await page.getByRole('radio',{name:/Pursuit/}).evaluate(el=>el.click());
  assert.equal(await page.locator('.mp-net').count(),0);
  await page.getByRole('radio',{name:/Free Drive/}).evaluate(el=>el.click());
  const online=page.locator('.mp-net .soon');
  assert.equal(await online.getAttribute('aria-disabled'),'true');
  assert.equal(await online.getAttribute('aria-pressed'),'false');
  assert.match(await online.getAttribute('title'),/online.*coming soon/i);
  await page.getByRole('button',{name:/^Start run$/}).evaluate(el=>el.click());
  await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  const initial=await page.evaluate(async()=>{
    const g=window.__game;
    g.hold(true);await g.warmIdle();g.fastForward(0);
    return [g.driving,g.paintNow(),g.settings.time,g.mode,g.ownerMode,g.settings.quality,devicePixelRatio];
  });
  assert.deepEqual(initial,[cars[i].car,cars[i].paint,i?'night':'day','free',true,'low',3]);
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  await page.exposeFunction('admit',code=>{
    // The loopback transport binds each page to its server-side identity.
    const m=hub.join(users[i],code);
    assert(m.ok,m.reason);
    members[i]=m;
    return m;
  });
  console.log('Free Drive ready',initial);
  return page;
}

async function join(i,code) {
  const result=await pages[i].evaluate(async({car,code,t})=>{
    window.events=[];
    const d=window.room=new window.DriveAdapter(window.__game,car,msg=>window.events.push(msg));
    if(await d.join(window.admit))throw Error('adapter unexpectedly enabled by default');
    if(!await d.join(window.admit,true,code))throw Error('private admission failed');
    if(!d.receive({type:'pong',sent:t-150,at:t-75},t))throw Error('clock sync');
    return d.client.code;
  },{car:cars[i],code,t:time});
  assert.equal(result,members[i].code);
  assert.equal(members[i].label,'Driver '+(i+1));
  assert.equal(members[i].chat,false);
  return result;
}

// This runs inside Chromium. Measure the mesh in world metres independently
// of the server road bake. Ground truth is the other page's own car physics.
function step({t,elapsed,curve,inbox}) {
  const d=window.room, g=window.__game, p=g.phys;
  for(const {msg,due} of inbox) if(!d.receive(msg,due)) throw Error('rejected valid relay '+JSON.stringify(msg));
  if(curve && elapsed>=8000) g.fastForward(.025,{steer:-1,throttle:0,handbrake:true,brake:.46});
  else g.fastForward(.025,{},curve?19:44.704);
  g.car.update(.025,1,p,false,g.time,g.path);
  g.updateCamera(.025);
  const peers=d.frame(t,.025), body=d.fleet.body;
  if (body.count!==peers.length || body.count>1 || !d.client.code) throw Error('lost session or ghost mismatch');
  const m=body.instanceMatrix.array, pos=g.car.root.position;
  const model=body.count ? {x:m[12]+p.x-pos.x,y:m[13],z:m[14]+p.z-pos.z,tag:d.fleet.tags[0]} : null;
  return {model,commands:window.events.splice(0),x:p.x,y:p.y,z:p.z,psi:p.psi,speed:p.speed,slip:Math.atan2(p.vy,p.vx)};
}

const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))*180/Math.PI;
const source=i=>users[i].accountId;
async function drive(curve) {
  // The start stations are fixtures. Never place or teleport during a drive.
  // Keep the test lane clear so an unrelated traffic impact cannot mask a
  // timing or steering error. Real moderate traffic is covered by solo tests.
  await both((page,i)=>page.evaluate(({curve,i})=>{
    const g=window.__game, path=g.net.mains.find(p=>p.label==='CA-91 West');
    g.input.clear();g.traffic.clear();g.traffic.level.perKmLane=0;g.apLane=1;
    g.placeCar(path,(curve?44020:37850)+26*i,1,curve?19:44.704);
    g.stream(200);g.updateCamera(1);
  },{curve,i}));
  const start=time+150, up=[], down=[[],[]];
  const data=users.map(()=>({sent:0,accepted:0,lost:0,errors:[],turn:0,slip:0,bendError:0,driftError:0}));
  const losses=[3,21,41,61,78];
  function deliver(now) {
    up.sort((a,b)=>a.due-b.due);
    while(up[0]?.due<=now) {
      const {i,msg,due,k}=up.shift(), p=msg.packet;
      time=due;
      const reply=hub.submit(source(i),p);
      assert(reply.ok,JSON.stringify({i,curve,due,p,reply}));
      assert.deepEqual(reply.recipients,[members[1-i].id]);
      assert(!/fixture|accountId|handle|username/i.test(JSON.stringify(reply.packet)));
      data[i].accepted++;
      if(losses.includes(p.seq))data[i].lost++;
      else down[1-i].push({due:due+75+[-19,24,0,14,-19][k],msg:{type:'state',packet:reply.packet}});
    }
    time=now;
  }
  let prev;
  for(let elapsed=0;elapsed<10000;elapsed+=25) {
    const t=start+elapsed;
    deliver(t);
    const pair=await both((page,i)=>{
      const inbox=[];
      while(down[i][0]?.due<=t)inbox.push(down[i].shift());
      return page.evaluate(step,{t,elapsed,curve,inbox});
    });
    for (const [i,f] of pair.entries()) {
      const d=data[i], truth=pair[1-i];
      if(elapsed===0)d.heading=f.psi;
      if(elapsed<8000)d.turn=Math.max(d.turn,angle(f.psi,d.heading));
      if(f.speed>6)d.slip=Math.max(d.slip,angle(f.slip,0));
      if(!curve) assert(Math.abs(f.speed-44.704)<.5,'actual cruise speed '+f.speed);
      assert.equal(f.commands.length,elapsed%100===0?1:0);
      for (const msg of f.commands) {
        assert.equal(msg.type,'state');
        const p=msg.packet,k=(p.seq+i)%5;
        assert.equal(p.seq,++d.sent);
        if(f.speed>6) assert(angle(p.travel,f.psi+f.slip)<.001,'wrong travel direction');
        // 150 ms mean, ±6 ms uplink jitter on the strict 100 mph run.
        // The turn/slide additionally sees 30 ms early/late arrivals.
        up.push({i,msg,due:t+75+[6,-6,2,-4,2][k]*(curve?5:1),k});
      }
      if(!f.model && elapsed<225) continue;
      assert(f.model,'missing peer '+JSON.stringify({i,elapsed}));
      const {car,character,plate}=cars[1-i];
      assert.deepEqual(f.model.tag,{car,character,plate,id:members[1-i].id,label:members[1-i].label});
      const error=distance(f.model,truth);
      assert(Number.isFinite(error));
      d.errors.push(error);
      if (elapsed<8000)d.bendError=Math.max(d.bendError,error);
      else d.driftError=Math.max(d.driftError,error);
      if(!curve) {
        assert(error<=.5,JSON.stringify({i,elapsed,error,truth,f}));
        if(prev?.[i].model) {
          const moved=distance(prev[i].model,f.model);
          assert(moved>.45 && moved<1.8,'held or jumped at 100 mph: '+moved);
        }
      }
    }
    prev=pair;
  }
  await both((page,i)=>render(page,i,curve,start+9975));
  deliver(start+10000);
  for(const [i,d] of data.entries()) {
    assert.deepEqual([d.sent,d.accepted,d.lost],[100,100,5]);
    assert(d.errors.length>=391);
    d.errors.sort((a,b)=>a-b);
    const p95=d.errors[Math.ceil(.95*d.errors.length)-1];
    console.log(curve?'bend and handbrake':'100 mph',members[i].label,'10 Hz, 5% loss, 150 ms mean, samples',d.errors.length,
      'p95/max m',p95.toFixed(4),d.errors.at(-1).toFixed(4),'turn/slip degrees',d.turn.toFixed(2),d.slip.toFixed(2));
    if(curve) {
      assert(d.turn>25 && d.slip>25,'the drive must actually turn and slide');
      assert(d.bendError<1 && d.driftError<2,'bend or handbrake prediction error');
    }
  }
  time+=100;
  await both((page,i)=>page.evaluate(inbox=>{
    for(const {due,msg} of inbox)if(!window.room.receive(msg,due))throw Error('last relay');
  },down[i]));
}

// Force a real draw to each page's primary camera, including the trailing
// car from the leader's rear view. Checks the instance, not just the sampler.
async function render(page,i,curve,t) {
  const info=await page.evaluate(t=>{
    const g=window.__game, d=window.room, mesh=d.fleet.body, camera=g.camera;
    const m=mesh.instanceMatrix.array, pos=g.car.root.position;
    camera.position.copy(pos);camera.position.y+=3;
    camera.lookAt(m[12],m[13]+1,m[14]);camera.updateMatrixWorld(true);
    d.frame(t,0);
    const old=mesh.onBeforeRender;
    let drawn=0;
    mesh.onBeforeRender=function(...args){
      if(args[2]===camera)drawn=this.count;
      old.apply(this,args);
    };
    try { g.draw(performance.now(),.025); } finally { mesh.onBeforeRender=old; }
    const gl=g.renderer.getContext();
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));
    const labels=[...document.querySelectorAll('.drive-room-label')].filter(el=>el.getBoundingClientRect().height>=44);
    const color=d.fleet.paint.clone();
    mesh.getColorAt(0,color);
    return {labels:labels.map(el=>el.textContent),drawn,lost:gl.isContextLost(),paint:color.getHex()};
  },t);
  assert.deepEqual(info,{labels:[members[1-i].label],drawn:1,lost:false,paint:cars[1-i].paint});
  if(!curve)await page.screenshot({path:resolve(out,(i?'night':'day')+'.jpg'),type:'jpeg',quality:80,scale:'css'});
}

async function moderate(i,action) {
  const id=members[1-i].id, page=pages[i];
  const command=await page.evaluate(({id,action,host})=>{
    const d=window.room;
    const label=document.querySelector('.drive-room-label[data-peer="'+id+'"]');
    if(!label || label.hidden)throw Error('Driver label is missing');
    label.click();
    const panel=document.querySelector('.drive-room-actions[data-peer="'+id+'"]');
    if(panel.hidden || !!panel.querySelector('[data-action=remove]')!==host)throw Error('Wrong privilege');
    const button=panel.querySelector('[data-action="'+action+'"]');
    if(button.getBoundingClientRect().height<44)throw Error('inaccessible driver control');
    button.click();
    if(!d.client.code || window.__game.isPaused)throw Error('moderation interrupted play');
    return window.events.splice(0);
  },{id,action,host:i===0});
  assert.equal(command.length,1);
  assert.equal(command[0].type,action);
  assert.equal(command[0].id,id);
  const result=hub[action](source(i),id,command[0].why);
  assert(result.ok,result.reason);
  // Only the fixed peer id belongs in an acknowledgement.
  assert(await page.evaluate(({action,id,time})=>window.room.receive({type:'ok',action,id},time),{action,id,time}));
  if(action!=='report') {
    assert.deepEqual(hub.peers(source(i)),[]);
    assert.deepEqual(hub.peers(source(1-i)),[]);
    assert.equal(await page.locator('.drive-room-label').count(),0);
  }
}

async function hopCrashReset() {
  let apex=0, crash=0, received=false, landing=false, restarted=false;
  for(let n=0;n<90;n++) {
    const event=await pages[0].evaluate(({t,hop,crash,landed})=>{
      const g=window.__game,d=window.room,p=g.phys;
      let impact=0;
      if(crash)g.resetCar();
      else {
        if(!hop) g.thrustHop();
        for(let j=0;j<12;j++) {
          if(landed)g.fastForward(1/120,{steer:-1,throttle:.2,handbrake:false,brake:0});
          else g.fastForward(1/120,{},44.704);
          for(const hit of p.impacts)if(hit.kind==='wall')impact=Math.max(impact,hit.speed);
        }
      }
      g.car.update(.1,1,p,false,g.time,g.path);
      d.frame(t,.1);
      return {packets:window.events.splice(0),impact,lift:p.altitude,code:d.client.code};
    },{t:time,hop:apex>0,crash:crash>0,landed:landing});
    assert.equal(event.code,members[0].code);
    assert.equal(event.packets.length,1);
    const {packet:p,type}=event.packets[0];
    assert.equal(type,crash?'reset':'state');
    assert.equal(p.lift,event.lift);
    // One corrupted packet must yield a trusted correction, never move the
    // game car, and must not shut out the following legitimate update.
    if(n===0) {
      const bad=hub.submit(source(0),{...p,x:p.x+700});
      assert(!bad.ok && bad.reason==='teleport' && bad.correction && !bad.disconnect);
      assert(await pages[0].evaluate(({bad,time})=>{
        const d=window.room, p=window.__game.phys, x=p.x;
        d.receive({type:'error',...bad},time);
        return d.client.correction?.seq===bad.correction.seq && p.x===x && !!d.client.code;
      },{bad,time}));
    } else {
      const reply=type==='reset'?hub.reset(source(0),p):hub.submit(source(0),p);
      assert(reply.ok,JSON.stringify({n,p,reply}));
      received=true;
      if(type==='reset') {assert.equal(p.v,0);restarted=true;break;}
    }
    apex=Math.max(apex,event.lift);
    landing ||= apex>1.25 && event.lift===0;
    crash=Math.max(crash,event.impact);
    time+=100;
  }
  assert(received && landing && crash>6 && restarted,JSON.stringify({received,apex,crash,restarted}));
  console.log('PASS rejected 700 m warp, recovered next tick, jump apex m',apex.toFixed(2),'wall impact m/s',crash.toFixed(2),'and Reset');
}

try {
  for(const i of [0,1])pages.push(await boot(i));
  for(const curve of [false,true]) {
    hub.setEnabled(true);
    time+=150;
    const code=await join(0);
    if(!curve) {
      const old=members[0];
      hub.disconnect(source(0));
      await pages[0].evaluate(()=>window.room.close(false));
      time+=299900;
      assert.equal(await join(1,code),code);
      assert.equal(await join(0,code),code);
      assert.notEqual(members[0].id,old.id);
      assert(members[0].host);
    } else assert.equal(await join(1,code),code);
    await drive(curve);
    assert.equal(hub.remove(source(1),members[0].id).reason,'host');
    if(curve) {
      await moderate(0,'remove');
      time+=5000;
      assert(!hub.join(users[1],code).ok,'removed guest rejoined');
    } else {
      await moderate(1,'report');
      await moderate(1,'block');
      await hopCrashReset();
    }
    await both(page=>page.evaluate(()=>window.room.close(false)));
    hub.setEnabled(false);
    assert.equal(hub.join(users[0]).reason,'disabled');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS two real Free Drive pages, inactive public control, invite return, jitter, block, report, host removal and kill switch');
} finally { await browser.close(); }
