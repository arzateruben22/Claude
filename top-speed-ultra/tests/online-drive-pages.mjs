// Requires npm run build. node tests/online-drive-pages.mjs [dist/top-speed-ultra.html]
// The owner-only adapter is injected into two independent game pages. No user
// server, account or production connection. A shared clock schedules packet
// delivery, not car motion: each car runs Game.fastForward at the usual 120 Hz.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readFileSync} from 'node:fs';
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
let hub=new DriveHub(roads,()=>time,{tune:'unleashed'});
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
  // Both pages sent their hundredth sample at 9900. On the bend the
  // 105 ms uplink delivers it at 10005. Drain the actual scheduled arrivals
  // after the last measured frame, without adding any new drive samples.
  const lastUp=Math.max(start+10000,...up.map(p=>p.due));
  assert(lastUp<=start+9900+105);
  deliver(lastUp);
  assert.equal(up.length,0);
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

// The game takes twelve 120 Hz physics steps to each snapshot. Both network
// legs vary independently. Sort uplinks by arrival before advancing the hub's
// clock; never stamp a late snapshot with the sender's simulation time.
function unevenLink() {
  const down=[[],[]], lags=new Set();
  let accepted=0;
  return {
    inbox(i,t) {
      const messages=[];
      while(down[i][0]?.due<=t)messages.push(down[i].shift());
      return messages;
    },
    exchange(pair,n,corrupt=false) {
      const start=time;
      const order=pair.map((event,i)=>({event,i,lag:[60,89,72,90,64][(n+i)%5]}));
      for(const {event,i,lag} of order.sort((a,b)=>a.lag-b.lag)) {
        time=start+lag;
        lags.add(lag);
        assert.equal(event.code,members[i].code);
        assert.equal(event.packets.length,1);
        const {packet:p,type}=event.packets[0];
        assert.equal(p.t,start);
        assert.equal(type,event.expectReset?'reset':'state');
        assert.equal(p.lift,event.lift);
        const due=time+[84,64,81,60,86][(n+2*i)%5];
        if(corrupt && i===0) {
          const bad=hub.submit(source(0),{...p,x:p.x+700});
          assert(!bad.ok && bad.reason==='teleport' && bad.correction && !bad.disconnect);
          down[0].push({due,msg:{type:'error',...bad}});
          continue;
        }
        const reply=type==='reset'?hub.reset(source(i),p):hub.submit(source(i),p);
        assert(reply.ok,JSON.stringify({n,i,p,reply}));
        assert.deepEqual(reply.recipients,[members[1-i].id]);
        down[1-i].push({due,msg:{type,packet:reply.packet}});
        accepted++;
      }
      time=start+100;
    },
    async finish() {
      assert.equal(lags.size,5);
      await both((page,i)=>page.evaluate(inbox=>{
        for(const {msg,due} of inbox)if(!window.room.receive(msg,due))throw Error('final relay rejected');
      },down[i]));
      time+=100;
      hub.sweep();
      for(const i of [0,1])assert.deepEqual(hub.peers(source(i)).map(v=>v.id),[members[1-i].id]);
      return accepted;
    }
  };
}

function networkTick({i,t,inbox,hop,landed,reset,trial}) {
  const g=window.__game,d=window.room,p=g.phys;
  let impact=0, corrected=false;
  for(const {msg,due} of inbox) {
    const x=p.x;
    if(!d.receive(msg,due))throw Error('rejected relay '+JSON.stringify(msg));
    if(msg.type==='error') {
      if(d.client.correction?.seq!==msg.correction.seq || p.x!==x)throw Error('bad correction');
      corrected=true;
    }
  }
  const jumping=trial==='jump' && i===0;
  const before=g.path.id;
  if(reset && jumping)g.resetCar();
  else {
    if(jumping && !hop)g.thrustHop();
    // Game.simulate processes and clears impacts before fastForward returns.
    // Observe the actual physics output in that same step, including soft
    // contacts on the ramps, and leave every hit for the game to handle.
    const advance=p.step, collisions=g.collisions;
    p.step=function(...args) {
      const result=advance.apply(this,args);
      for(const hit of this.impacts)if(hit.kind==='wall')impact=Math.max(impact,hit.speed);
      return result;
    };
    try {
      for(let j=0;j<12;j++) {
        if(jumping && landed)g.fastForward(1/120,{steer:-1,throttle:.2,handbrake:false,brake:0});
        else g.fastForward(1/120,{},trial==='jump'?44.704:12);
      }
    } finally {
      delete p.step; // restore CarPhysics.prototype.step
    }
    if(impact>6 && !(g.collisions>collisions))throw Error('game did not register the wall crash');
  }
  g.car.update(.1,1,p,false,g.time,g.path);
  g.updateCamera(.1);
  const peers=d.frame(t,.1), body=d.fleet.body;
  if(body.count!==peers.length)throw Error('lost ghost mesh');
  const model=body.count?{id:peers[0].id,lift:peers[0].lift,y:body.instanceMatrix.array[13]}:null;
  const expectReset=jumping && reset || trial==='terminal' && before!==g.path.id;
  return {packets:window.events.splice(0),impact,lift:p.altitude,code:d.client.code,corrected,expectReset,model,
    x:p.x,y:p.y,z:p.z,speed:p.speed,path:g.path.id,city:g.city?.graph.base,preview:g.approach?.visible};
}

async function hopCrashReset() {
  const link=unevenLink();
  let resetPose;
  let apex=0, crash=0, received=false, landing=false, restarted=false,corrected=false,seen=0;
  for(let n=0;n<90;n++) {
    const t=time;
    const pair=await both((page,i)=>page.evaluate(networkTick,{trial:'jump',i,t,inbox:link.inbox(i,t),
      hop:apex>0,reset:crash>0,landed:landing}));
    const event=pair[0];
    link.exchange(pair,n,n===0);
    corrected ||= event.corrected;
    seen=Math.max(seen,pair[1].model?.lift??0);
    if(n===1)received=true;
    if(crash) {
      assert.equal(event.packets[0].packet.v,0);
      resetPose=event;
      restarted=true;
      await both((page,i)=>render(page,i,true,t));
      break;
    }
    apex=Math.max(apex,event.lift);
    landing ||= apex>1.25 && event.lift===0;
    crash=Math.max(crash,event.impact);
  }
  const accepted=await link.finish();
  assert(received && corrected && landing && crash>6 && restarted && seen>1.25,JSON.stringify({received,corrected,apex,seen,crash,restarted}));
  const returned=await pages[1].evaluate(t=>window.room.client.sample(t)[0],time);
  assert.equal(returned.id,members[0].id);
  assert.equal(returned.v,0);
  assert(distance(returned,resetPose)<.001,'guest missed the game Reset');
  console.log('PASS rejected 700 m warp, recovered next tick, jump apex m',apex.toFixed(2),'seen by guest',seen.toFixed(2),
    'wall impact m/s',crash.toFixed(2),'and Reset, 60–90 ms uplink, accepted',accepted);
}

// One real CA-55 terminal calls Game.rejoin(). The two CA-57 exits take
// opposite sides of Orangewood with different local elevations. Place only
// before joining the trial; the game itself crosses each boundary.
async function ramps(terminal) {
  const trial=terminal?'terminal':'Anaheim';
  const cuts=JSON.parse(readFileSync('src/data/anaheim/drive-exits.json','utf8'));
  const starts=await both((page,i)=>page.evaluate(({i,terminal,cuts})=>{
    const g=window.__game, ramp=g.net.paths[terminal?123:i?1142:562];
    g.leaveCity();g.input.clear();g.traffic.clear();g.traffic.level.perKmLane=0;g.apLane=0;
    g.lastMain=ramp.inc.find(j=>j.to.main).to;
    const seam=(terminal?ramp.end:Math.min(ramp.end,cuts[ramp.id][2]))-30;
    g.placeCar(ramp,seam-(terminal?12+6*i:132),0,12);
    g.stream(40);g.updateCamera(1);
    return {id:ramp.id,from:g.lastMain.label};
  },{i,terminal,cuts}));
  hub.setEnabled(true);
  time+=150;
  const code=await join(0);
  assert.equal(await join(1,code),code);
  const link=unevenLink(), frames=terminal?48:124;
  const progress=starts.map(s=>({...s,road:0,city:0,preview:false,resets:0,maxStep:0,seen:0}));
  let prev, spread=0, maxDeckError=0, deckSamples=0;
  for(let n=0;n<frames;n++) {
    const t=time;
    const pair=await both((page,i)=>page.evaluate(networkTick,{trial,i,t,inbox:link.inbox(i,t)}));
    link.exchange(pair,n);
    for(const [i,f] of pair.entries()) {
      const a=progress[i], other=pair[1-i];
      if(f.path===a.id)a.road++;
      if(f.city!==undefined)a.city++;
      if(f.preview)a.preview=true;
      if(f.expectReset)a.resets++;
      if(prev)a.maxStep=Math.max(a.maxStep,distance(f,prev[i]));
      assert(f.speed>5 && !f.impact,JSON.stringify({trial,n,i,f}));
      if(f.model) {
        assert.equal(f.model.id,members[1-i].id);
        a.seen++;
      }
      if(!terminal && f.city!==undefined && other.city!==undefined && a.city>4 && progress[1-i].city>4) {
        assert(f.model,'no peer on the other side of Orangewood');
        spread=Math.abs(f.city-other.city);
        // Compare actual ghost height with the other game's physics,
        // translated into this driver's local district coordinates.
        maxDeckError=Math.max(maxDeckError,Math.abs(f.model.y-(other.y+f.city-other.city)));
        deckSamples++;
      }
    }
    prev=pair;
    if(n===frames-1)await both((page,i)=>render(page,i,true,t));
  }
  const accepted=await link.finish();
  assert.equal(accepted,frames*2);
  for(const a of progress) {
    assert(a.road>=8 && a.seen>=8,JSON.stringify(a));
    if(terminal)assert(a.resets===1 && a.maxStep>250 && !a.city,JSON.stringify(a));
    else assert(!a.resets && a.road>=100 && a.preview && a.city>=8 && a.maxStep<2,JSON.stringify(a));
  }
  if(!terminal)assert(spread>1.5 && deckSamples>=8 && maxDeckError<.1,JSON.stringify({spread,deckSamples,maxDeckError}));
  console.log('PASS',trial,'60–90 ms uplink, accepted',accepted,'no ejections',progress,{spread,deckSamples,maxDeckError});
  await both(page=>page.evaluate(()=>window.room.close(false)));
  hub.setEnabled(false);
}

// A round of Cops & Robbers is started from inside a room, on the street the last trial ended on. It is scored, so the room
// has to let go, and the round has to keep its own race tune: the room must not put the paid car's Free Drive tune back.
async function tagRound() {
  hub=new DriveHub(roads,()=>time,{tune:'race'});
  hub.setEnabled(true);
  time+=150;
  const code=await join(0);
  assert.equal(await join(1,code),code);
  const seen=await pages[0].evaluate(t=>{
    const g=window.__game, d=window.room, cars=()=>({jump:g.hyper.live,cap:g.earnCap,top:g.carTop(),mode:g.mode});
    const room=cars();
    d.frame(t,.025);
    const before=d.client.code, sent=window.events.splice(0).map(m=>m.type);
    const started=g.startTag(), inRound=cars();
    g.fastForward(.2);
    const peers=d.frame(t+200,.025);
    const out={room,before,sent,started,inRound,peers:peers.length,code:d.client.code??null,left:window.events.splice(0).map(m=>m.type),
      layer:document.querySelectorAll('.drive-room').length,playing:!!g.tagState(),after:cars()};
    // A second join in the middle of the round asks nobody.
    g.fastForward(.2);
    out.later=cars();
    return out;
  },time);
  const refused=await pages[0].evaluate(async car=>{
    const d=new window.DriveAdapter(window.__game,car,()=>{});
    let asked=0;
    const ok=await d.join(async()=>{asked++;return {ok:false};},true);
    window.__game.endTag();
    const g=window.__game;
    return {ok,asked,solo:{jump:g.hyper.live,top:g.carTop(),cap:g.earnCap},playing:!!g.tagState()};
  },cars[0]);
  console.log('Cops & Robbers from a room',seen,refused);
  assert.equal(seen.before,code);
  assert.deepEqual(seen.sent,['state']);
  assert(seen.started && seen.playing && seen.after.mode==='free','the round did not start');
  assert.deepEqual([seen.code,seen.peers,seen.layer,seen.left],[null,0,0,['leave']],'the room did not let go');
  for(const at of [seen.room,seen.inRound,seen.after,seen.later]) assert.deepEqual([at.jump,at.cap,at.top],[false,0,seen.inRound.top]);
  assert.deepEqual([refused.ok,refused.asked,refused.playing],[false,0,false]);
  assert(refused.solo.jump && refused.solo.top>seen.inRound.top+20,'the paid car did not get its own tune back after the round');
  hub.leave(source(0));
  await both(page=>page.evaluate(()=>{window.room.close(false);window.__game.leaveCity();}));
  hub.setEnabled(false);
}

// The rooms as they are set: a paid car runs its race tune beside others. The same two real pages, the same stretch of
// road: ten seconds flat out before, during and after the room.
async function raceTune() {
  const sprint=()=>pages[0].evaluate(()=>{
    const g=window.__game, path=g.net.mains.find(p=>p.label==='CA-91 West');
    g.input.clear();g.traffic.clear();g.traffic.level.perKmLane=0;g.apLane=1;
    let body=0;
    g.car.root.traverse(()=>{body++;});
    g.placeCar(path,37850,1,44.704);
    g.fastForward(10,{throttle:1},undefined);
    return {speed:g.phys.speed,jump:g.hyper.live,cap:g.earnCap,mode:g.mode,body,id:g.car.root.uuid};
  });
  // The physics carries a little wheel and suspension state from one sprint to the next, so two solo ones differ too.
  await sprint();
  const solo=await sprint(), again=await sprint();
  assert(solo.jump && solo.cap>0);
  hub=new DriveHub(roads,()=>time,{tune:'race'});
  hub.setEnabled(true);
  time+=150;
  const code=await join(0);
  assert.equal(await join(1,code),code);
  assert.match(await pages[0].evaluate(()=>document.body.textContent),/Every car runs its race tune here/);
  const room=await sprint();
  await both(page=>page.evaluate(()=>window.room.close(false)));
  const after=await sprint();
  console.log({solo,again,room,after});
  assert(room.speed<solo.speed-3,'the room did not slow the paid car');
  assert.deepEqual([room.jump,room.cap],[false,0]);
  for(const other of [again,after]) {
    assert(Math.abs(other.speed-solo.speed)<.01,'solo '+solo.speed+', then '+other.speed);
    assert.deepEqual({...other,speed:0},{...solo,speed:0});
  }
  assert.deepEqual([room.mode,room.body,room.id],[solo.mode,solo.body,solo.id]);
  hub.setEnabled(false);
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
      await hopCrashReset();
      await moderate(1,'report');
      await moderate(1,'block');
    }
    await both(page=>page.evaluate(()=>window.room.close(false)));
    hub.setEnabled(false);
    assert.equal(hub.join(users[0]).reason,'disabled');
  }
  await ramps(true);
  await ramps(false);
  await tagRound();
  await raceTune();
  assert.deepEqual(errors,[]);
  console.log('PASS two real Free Drive pages, inactive public control, invite return, jitter, block, report, host removal and kill switch');
} finally { await browser.close(); }
