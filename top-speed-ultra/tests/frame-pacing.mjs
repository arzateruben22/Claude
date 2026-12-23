// Requires npm run build and both on-foot builds (npx vite build --config src/onfoot/vite.config.ts then npx vite build --config src/onfoot/vite.sportsbar.config.ts).
// node tests/frame-pacing.mjs [frozen-dist] --out=tests/out/r7/before [--widths=393,375,1440] [--qualities=low,high,ultra] [--scenes=...] [--seconds=60]
// Record wall-clock intervals at display callbacks. Never fast-forward the measured drive, collect screenshots
// or read pixels in the sampling loop. Rows with no new draw are deliberately included. The benchmark window
// extends to the end of a transition if needed. Raw samples and the checkpoint CSV stay outside version control.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { venueBrowser } from './venue-browser.mjs';
import { gpuMemInit } from './gpu-mem.mjs';

const options = process.argv.slice(2);
const opt = (name, fallback) => options.find(x => x.startsWith('--'+name+'='))?.slice(name.length+3) ?? fallback;
const root = resolve(options.find(x => !x.startsWith('--')) ?? 'dist'), out = resolve(opt('out','tests/out/frame-pacing'));
const file = (...names) => names.map(n => join(root,n)).find(existsSync);
const game = file('game/artifact.html','top-speed-ultra.html','artifact.html');
const pages = { patio: file('sportsbar/sportsbar.html'), taproom: file('onfoot/index.html') };
const all = ['menu','freeway','pursuit','anaheim','vv-loop','diamond-loop','switches','patio','taproom'];
const scenes = opt('scenes',all.join(',')).split(',');
const profiles = {393:[852,3],375:[812,1],1440:[810,1]};
const widths = opt('widths','393,375,1440').split(',').map(Number);
const qualities = opt('qualities','low,high,ultra').split(',');
const seconds = +opt('seconds',60);
assert.ok(seconds > 0 && Number.isFinite(seconds) && widths.every(w=>profiles[w]));
assert.ok(qualities.every(q=>['low','high','ultra'].includes(q)) && scenes.every(s=>all.includes(s)));
const hashes = {};
for (const scene of scenes) {
  const source = scene in pages ? pages[scene] : game;
  if (!source) throw Error(readFileSync(new URL(import.meta.url),'utf8').split('\n')[0]);
  hashes[scene] = createHash('sha256').update(readFileSync(source)).digest('hex');
}
mkdirSync(out,{recursive:true});
const log = (...s) => console.log(new Date().toISOString(),...s);
const browser = await venueBrowser();
const failures = [];
const cdp = await browser.newBrowserCDPSession();
const cpu = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo.reduce((s,p)=>s+p.cpuTime,0);
const keyOf = (scene,width,q) => [scene,width,q].join('-');

async function open(width,quality,scene) {
  const [height,deviceScaleFactor] = profiles[width], foot = scene in pages;
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor,isMobile:width<500,hasTouch:width<500});
  try {
  const page = await context.newPage();
  page.setDefaultTimeout(1800000);
  const errors = [];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('console', m=>{if(m.type()==='error' && /GL_INVALID|WebGLProgram|context lost/i.test(m.text())) errors.push(m.text().slice(0,180));});
  await page.addInitScript(gpuMemInit);
  await page.addInitScript(q=>{
    let seed = 0x6724;
    Math.random = () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    localStorage.setItem('tsu.settings', JSON.stringify({v:6,quality:q,style:q==='low'?'retro':'standard',adaptive:false,qualityChosen:true,
      start:'I-405 North',density:'moderate',time:'day',weather:'clear',handling:.35}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:q,scale:1,target:60,skipped:true,at:'2026-12-15',rounds:[]}));
  },quality);
  const url=pathToFileURL(foot ? pages[scene] : game);
  if (foot) url.search='?quality='+(quality==='high'?'hd':quality)+'&day=Sat&hour=21&hint=0&ultra=1';
  await page.goto(url.href,{waitUntil:'domcontentloaded'});
  if (foot) {
    await page.waitForFunction(()=>window.__onfoot?.ready || window.__onfootError);
  } else {
    await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
    await page.getByRole('radio',{name:/Free Drive/}).evaluate(el=>el.click());
    await page.getByRole('button',{name:'Start run',exact:true}).waitFor();
    if(scene!=='menu'){
      await page.getByRole('button',{name:'Start run',exact:true}).evaluate(el=>el.click());
      await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
      await page.evaluate(()=>window.__game.warmIdle());
    }
  }
  return {context,page,errors};
  } catch (error) { await context.close(); throw error; }
}

// This entire function runs on the game page. A sampler on its own rAF chain continues
// across the change of canvas and records gaps even when the renderer is blocked.
async function measure({scene,quality,seconds}) {
  const g=window.__game, foot=scene==='patio'||scene==='taproom', vv=scene==='patio'||scene==='vv-loop';
  const loop=scene.endsWith('-loop'), cruise=scene==='freeway', pursuit=scene==='pursuit';
  const city=loop||scene==='anaheim';
  const frame=()=>new Promise(requestAnimationFrame);
  const check=(ok,msg)=>{if(!ok)throw Error(scene+' '+msg);};
  const until=async(fn,label)=>{
    const end=performance.now()+1200000;
    while(!fn()){
      if(window.__onfootError)throw Error(window.__onfootError);
      check(performance.now()<end,'timed out at '+label);
      await frame();
    }
  };
  let pan, people=0, reached=false, calls=0,triangles=0;
  if(foot){
    const o=window.__onfoot;
    check(o?.ready,window.__onfootError||'no walking hooks');
    const expected = quality==='high'?'hd':quality;
    if (o.stats().quality!==expected) o.setQuality(expected);
    check(o.stats().quality===expected,'wrong walking preset');
    o.hint(false);o.view('first');
    const clock=o.setClock('Sat',21);
    if(vv) o.pose('patio');
    else o.go(-5130,-8366);
    const at=vv?o.pos():null;
    const a=vv?[at.x,1.68,at.z,at.x+Math.sin(at.yaw)*6,1.5,at.z+Math.cos(at.yaw)*6]:[-5130,1.7,-8366,-5146,2.65,-8380];
    pan=t=>{a[0]=(vv?at.x:-5130)+.6*Math.sin(t/1500);o.camera(a);};
    check(a.every(Number.isFinite),'camera location');
    const crowd=vv?o.fillerCheck():o.crowd();
    people=crowd.target;
    check(clock.night>.8 && people>=(vv?52:26),'night crowd '+people);
    pan(0);await frame();
  }else{
    check(g.settings.quality===quality,'unexpected preset '+g.settings.quality);
    if(scene!=='menu') {
      const label=city?'Anaheim: Harbor Blvd':'I-405 North';
      g.autoDrive=false;
      if(pursuit||g.mode!=='free'||g.inAnaheim!==city)
        await g.start(pursuit?'survival':'free',label,pursuit?'medium':null,{explicitStart:true});
      await g.warmIdle();
      g.setCam('cockpit');g.camBlend=1;g.input.clear();g.traffic.reseed(7);
      if(city) {
        const [link,s,lane,v]=loop?(vv?[745,152,1,3]:[880,58,1,3]):[27,227,1,9];
        g.placeCar(g.city.graph.links[link].path(),s,lane,v);
        g.stream(300);g.fastForward(.55,loop?{steer:.22}:{throttle:.4});g.input.clear();
        if(loop)check(g.localVenue(),'no park prompt');
        else {g.autoCruise=10;g.autoDrive=true;}
      } else {
        const path=g.findMain('I-405 North');
        const speed=cruise?76:52;
        g.placeCar(path,path.len*.2,1,speed);
        g.traffic.fill(g.view());g.autoCruise=speed;g.autoDrive=true;
        if(pursuit){
          g.chase.setHeat(5);g.pur.heat=5;g.pur.t=120;g.copTune();
          for(let i=0;i<48 && g.traffic.cops.length<5;i++)g.traffic.spawnCop(g.view(),35+4*i,i%path.lanes);
          check(g.traffic.cops.length===5,'could not spawn all units');
        }
      }
      g.stream(300);
      check(!g.attract && !g.isPaused && !g.isCovered,'inactive drive');
    }
  }
  const now=()=>performance.now();
  const ticks=[],marks=[],start=now();
  let last=start, phase='start',finished=false, firstFoot=0, minSpeed=Infinity, maxSpeed=0;
  let minTraffic=Infinity,maxTraffic=0, minUnits=Infinity, maxUnits=0, moved=0;
  const mark=name=>{
    phase=name;
    // At each handoff, distinguish the retained allocations from the
    // transient peak. No readPixels or per-tick traversal of GPU objects.
    const checkpoint={name,at:now()-start};
    if(loop){
      const {total,peak,peakAt}=window.__gpuMem.snap();
      Object.assign(checkpoint,{total,peak,peakAt});
    }
    marks.push(checkpoint);
  };
  const reset=()=>window.__gpuMem.resetPeak();
  reset();
  let oldG=g?.frames,oldF=window.__onfoot?.frames,px=g?.phys.x,pz=g?.phys.z;
  function sample(){
    if(finished)return;
    const time=now(),o=window.__onfoot;
    const df=g && g.frames!==oldG, wf=o && o.frames>0 && o.frames!==oldF;
    const source=wf?'walk':df?'drive':'idle';
    if(df) {
      const r=g.renderer.info.render;
      calls=Math.max(calls,r.calls);triangles=Math.max(triangles,r.triangles);
    }
    const row=[time-last,phase,source];
    ticks.push(row);
    last=time;oldG=g?.frames;oldF=o?.frames;
    if(wf&&!firstFoot)firstFoot=time-start;
    if(g && !foot && !loop && scene!=='menu'){
      const speed=g.phys.vx*2.236936, traffic=g.traffic.cars.length;
      minSpeed=Math.min(minSpeed,speed);maxSpeed=Math.max(maxSpeed,speed);
      minTraffic=Math.min(minTraffic,traffic);maxTraffic=Math.max(maxTraffic,traffic);
      minUnits=Math.min(minUnits,g.traffic.cops.length);maxUnits=Math.max(maxUnits,g.traffic.cops.length);
      moved+=Math.hypot(g.phys.x-px,g.phys.z-pz);px=g.phys.x;pz=g.phys.z;
    }
    if(pan)pan(time-start);
    requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
  let stepPeak=0,walked=0;
  try{
    if(scene==='menu'){
      mark('start-run');
      document.querySelector('.overlay.menu button.go').click();
      await until(()=>!g.inAttract&&!document.querySelector('.overlay.menu,.loadbar'),'Start run');
      await g.warmIdle();await frame();mark('on-road');
      g.autoCruise=40;g.autoDrive=true;
    }else if(loop){
      mark('park');check(g.arriveVenue(),'park failed');
      await until(()=>window.__onfoot && g.venue()?.phase==='parked','stage');
      await new Promise(r=>setTimeout(r,3000));await frame();
      const id=g.venue()?.id;
      check(id===(vv?'stoppage':'lot57'),'wrong lot '+id);
      mark('get-out');check(await g.getOut(),'handoff refused');
      await until(()=>g.venue()?.phase==='foot'&&window.__onfoot?.ready,'step');
      mark('walk');
      const o=window.__onfoot, initial=o.pos();
      for(let i=0;i<6;i++) {
        o.walk(i<3?.55:-.55,0,.1);await frame();
        const p=o.pos();walked=Math.max(walked,Math.hypot(p.x-initial.x,p.z-initial.z));
      }
      if(!o.actions().includes('Drive')){
        document.querySelector('#onfoot-host #car').click();
        await frame();o.sim(90,true,true);await frame();
      }
      check(o.actions().includes('Drive'),'lost parked car');
      stepPeak=window.__gpuMem.snap().peak;
      mark('drive-back');document.querySelector('#onfoot-host #act.on').click();
      await until(()=>!g.venue()&&!window.__onfoot,'return');
      mark('back-on-road');reached=true;
    }else if(scene==='switches'){
      for(const q of [...['low','high','ultra'].filter(x=>x!==quality),quality]){
        mark('to-'+q);g.updateSettings({...g.settings,quality:q,style:q==='low'?'retro':'standard',adaptive:false,qualityChosen:true});
        await g.warmIdle();await frame();await frame();check(g.settings.quality===q,'switch to '+q);
      }
      mark('resumed');
    }else mark(scene);
    await until(()=>last-start>=seconds*1000 && ticks.length>=2,'sampling');
    await frame();
    if(!foot&&!loop){
      check(!g.over && !g.inAttract,'run ended early');
      check(scene==='menu'||(maxTraffic>0 && moved>0),'no movement or traffic');
      if(pursuit)check(g.pur.heat===5 && maxUnits>=5,'insufficient heat');
      if(cruise)check(maxSpeed>=150,'never reached 150 mph');
    }
    if(loop)check(walked>.01 && reached,'no walk or return');
    if(foot) {
      const r=window.__onfoot.stats();
      check(r.quality===(quality==='high'?'hd':quality),'quality changed');
      calls=r.calls;triangles=r.triangles;
    }
    const mem=window.__gpuMem.snap();
    check(!mem.lost,'context lost');
    return {ticks,marks,calls,triangles,firstFoot,stepPeak,peak:mem.peak,walked,moved,minSpeed,maxSpeed,minTraffic,maxTraffic,minUnits,maxUnits,people};
  }finally{finished=true;}
}

function summarise(data) {
  const a=data.ticks.map(x=>x[0]).sort((a,b)=>a-b);
  const percentile=p=>a[Math.ceil(p*a.length)-1];
  const ms=a.reduce((s,x)=>s+x,0);
  const duration=(x,y)=>{const t=name=>data.marks.find(m=>m.name===name)?.at;return t(y)-t(x);};
  return {n:a.length,ms,p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),max:a.at(-1),
    over33:a.filter(x=>x>33).length,over50:a.filter(x=>x>50).length,idle:data.ticks.filter(x=>x[2]==='idle').length,
    step:duration('get-out','walk'),back:duration('drive-back','back-on-road'),start:duration('start-run','on-road')};
}

async function cell(width,quality,group) {
  let session;
  try {
    for(const scene of group){
      const key=keyOf(scene,width,quality), name=join(out,key+'.json');
      if(options.includes('--resume') && existsSync(name)) {
        const saved=JSON.parse(readFileSync(name,'utf8'));
        if(saved.sha===hashes[scene] && saved.seconds===seconds)continue;
      }
      try{
        log('starting',key);
        session??=await open(width,quality,scene);
        const cpu0=await cpu();
        const data=await session.page.evaluate(measure,{scene,quality,seconds});
        const cpuMs=1000*((await cpu())-cpu0);
        assert.equal(session.errors.length,0,session.errors.join(', '));
        const summary=summarise(data);
        assert.ok(summary.ms>=seconds*1000);
        const record={scene,width,quality,seconds,sha:hashes[scene],cpuMs,...summary,...data};
        writeFileSync(name,JSON.stringify(record));
        log('PASS',key,JSON.stringify(summary),'peak',data.peak);
      }catch(e){
        failures.push(key);log('FAIL',key,String(e).slice(0,500));
        await session?.context.close();session=null;
      }
    }
  }finally{await session?.context.close();}
}
try {
  for(const width of widths)for(const q of qualities){
    const gameScenes=scenes.filter(s=>!(s in pages)).sort((a,b)=>all.indexOf(a)-all.indexOf(b));
    if(gameScenes.length)await cell(width,q,gameScenes);
    for(const s of scenes.filter(s=>s in pages))await cell(width,q,[s]);
  }
}finally{await browser.close();}
if(failures.length){console.error('Failed cases:',failures);process.exitCode=1;}
