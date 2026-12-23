// Run against the full single-file game. Use --before on the frozen pre-house build.
// node tests/house-journey.mjs dist/top-speed-ultra.html [--quality=low|ultra] [--width=375|1440]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { guardJourney } from './one-drive-guard.mjs';

const args = ['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const browser = await chromium.launch({args}).catch(() => chromium.launch({args, executablePath:'/opt/pw-browsers/chromium'}));
const argv = process.argv.slice(2), option = key => argv.find(s => s.startsWith('--'+key+'='))?.split('=')[1];
const game = pathToFileURL(resolve(argv.find(s=>!s.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html')).href;
const before = argv.includes('--before');
const out = process.env.HOUSE_OUT || 'tests/out/house-studio';
mkdirSync(out,{recursive:true});
const viewport = width => ({width, height:width===375 ? 780 : 810});
async function visit(quality,widths) {
  const style = quality === 'low' ? 'retro' : 'standard', time = style === 'retro' ? 'day' : 'night';
  const page = await browser.newPage({ viewport:viewport(widths[0]), isMobile:true, hasTouch:true, deviceScaleFactor:1 });
  page.setDefaultTimeout(900000);
  const errors=[];
  page.on('pageerror', e=>{ errors.push(e.message); console.error(e.message); });
  page.on('console', m=>{ if(m.text().startsWith('Studio build ')) console.log(m.text()); });
  await page.addInitScript(({quality,style,time}) => {
    localStorage.setItem('tsu.settings', JSON.stringify({v:6,quality,style,adaptive:false,qualityChosen:true,
      start:'Anaheim: Harbor Blvd',density:'moderate',time,weather:'clear'}));
    localStorage.setItem('tsu.bench', JSON.stringify({ v:1,quality,scale:1,target:60,skipped:true,at:'2026-12-21',rounds:[] }));
  },{quality,style,time});
  console.log('Starting',quality,style,time,widths);
  await page.goto(game);
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio',{name:/Free Drive/}).evaluate(el=>el.click());
  await page.getByRole('button',{name:'Start run',exact:true}).evaluate(el=>el.click());
  await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar,.loading-screen'));
  const setup=await page.evaluate(async({quality,style,time})=>{
    const g=window.__game;
    await g.warmIdle();
    if(!g.inAnaheim || g.mode!=='free' || g.settings.quality!==quality || g.settings.style!==style || g.settings.time!==time)
      throw Error('Unexpected drive settings');
    const road=g.city.graph.links[632].path();
    const s=road.project(-5031.6,-8347,road.len/2).s;
    g.setCam('hood'); g.camBlend=1;
    g.traffic.reseed(7);
    g.placeCar(road,s,1,0);
    g.fastForward(.15);
    g.input.clear();
    g.stream(300);
    return [road.label,road.id,g.phys.x,g.phys.z,g.phys.psi,g.traffic.cars.length];
  },{quality,style,time});
  console.log('Setup',setup);
  assert.equal(setup[1],-1265);
  assert(Math.hypot(setup[2]+5031.6,setup[3]+8347)<3,'Missed Dupont');
  await page.evaluate(guardJourney);
  for(const width of widths) {
    await page.setViewportSize(viewport(width));
    const {jpeg,...stats}=await page.evaluate(async()=>{
      const g=window.__game, p=g.phys, dt=1/60;
      await new Promise(requestAnimationFrame);
      g.resize();
      g.stream(300);
      g.car.update(dt,1,p,false,g.time,g.path);
      // Look right from the hood at the same west-facing shopfront in each frozen build.
      g.input.c.lookYaw=-1.24;
      g.input.c.lookPitch=.07;
      g.updateCamera(dt);
      g.camera.fov=innerWidth===375 ? 76 : 34;
      g.camera.updateProjectionMatrix();
      g.camera.updateMatrixWorld(true);
      g.traffic.render(1,g.time,g.car.root.position,g.aoTrafficNear,g.trafficCamera);
      g.draw(performance.now(),dt);
      const b=g.renderer.domElement;
      const c=document.createElement('canvas');
      c.width=innerWidth;c.height=innerHeight;
      c.getContext('2d').drawImage(b,0,0,c.width,c.height);
      g.input.clear();
      return { width:innerWidth,traffic:g.traffic.cars.length,calls:g.stats.calls,triangles:g.stats.tris,
        textures:g.renderer.info.memory.textures, jpeg:c.toDataURL('image/jpeg',.8).split(',')[1] };
    });
    const image=Buffer.from(jpeg,'base64');
    assert.equal(stats.width,width);
    assert(image.length>5000 && image.length<400000,'Unexpected shot size '+image.length);
    console.log('Street',quality,stats);
    writeFileSync(resolve(out,[before?'before':'after',quality,width].join('-')+'.jpg'),image);
  }
  if(!before) {
    const steps=quality==='low'?[...widths].reverse():widths;
    // Do one trip per quality. Inspect both widths in every room.
    await page.setViewportSize(viewport(steps.at(-1)));
    await walk(page,quality,steps);
  }
  console.log('Journey',await page.evaluate(()=>window.driveWatch()));
  assert.deepEqual(errors,[]);
  await page.close();
}

try {
  const widths=option('width') ? [+option('width')] : [375,1440];
  assert(widths.every(w=>w===375||w===1440));
  assert(!option('quality') || ['low','ultra'].includes(option('quality')));
  for(const q of option('quality') ? [option('quality')] : ['low','ultra']) await visit(q,widths);
} finally {await browser.close();}

// DOM click handlers are the game's real actions. Waiting for the visible
// enabled control also keeps the slow software GPU out of pointer timing.
async function click(page,selector,text='') {
  const control=page.locator(selector).filter({hasText:text}).first();
  await control.waitFor({state:'visible'});
  await control.evaluate(el=>{
    if(el.disabled || el.closest('[inert]'))throw Error('Control unavailable: '+el.outerHTML.slice(0,80));
    el.click();
  });
}
async function walk(page,quality,widths) {
  // All calls through the navigation UI and walk controller after this point.
  const run=await page.evaluate(()=>{
    const g=window.__game,p=g.phys;
    g.setCam('cockpit'); g.camBlend=1;
    const prior=[p.x,p.z];
    const state=window.houseTest={paused:0,leaving:0,returning:0,tick:0,stamps:0};
    window.addEventListener('ocu:activity',e=>{if(e.detail.event==='lot57')state.stamps++;});
    const visits=g.progress.s.passport.lot57?.visits??0;
    if(!g.navigateTo('Orangewood Studio') || !g.streetRoute || p.x!==prior[0] || p.z!==prior[1])
      throw Error('Go to did not make a route in place');
    const distance=g.streetRoute.distance(p.s);
    for(let i=0;i<60 && prior[1]-p.z<4;i++)g.fastForward(.05,{throttle:.65});
    for(let i=0;i<50 && p.vx>.15;i++)g.fastForward(.05,{throttle:0,brake:1});
    g.input.clear();
    if(g.venue() || p.vx>1 || g.isPaused)throw Error('Auto-park, pause or failure to brake');
    // A hidden build yields to driving frames. Use the existing observer to
    // distinguish slow draws, a refused mount and a rejected builder on timeout.
    const observed=new WeakSet();
    let parkedAt=0, ticks=0, last='', logged=0;
    const sample=()=>{
      if(g.isPaused)state.paused++;
      const phase=g.venue()?.phase;
      if(phase==='leaving'||phase==='returning')state[phase]++;
      if(phase==='parked' && !window.__onfoot){
        const now=performance.now(), visit=g.staged;
        if(!parkedAt) parkedAt=now;
        ticks++;
        if(visit && !observed.has(visit)){
          observed.add(visit);
          visit.mounted.then(m=>m.ready).catch(e=>{
            if(visit===g.staged) console.log('Studio build rejected',String(e));
          });
        }
        const step=document.querySelector('#onfoot-host #status')?.textContent || (visit?'mounting':'waiting for stage');
        if(step!==last || now-logged>=60000){
          console.log('Studio build '+Math.round((now-parkedAt)/1000)+'s, '+ticks+' parked frames, '+innerWidth+'px, '+step);
          logged=now;last=step;
        }
      }
      state.tick=requestAnimationFrame(sample);
    };
    sample();
    return {width:innerWidth,distance,metres:prior[1]-p.z,car:g.driving,visits};
  });
  console.log('Drive',run);
  assert(run.distance>0 && run.distance<20 && run.metres>=4);
  const park=page.locator('.venue-prompt[aria-label="Park at Orangewood Studio"]');
  await park.waitFor({state:'visible'});
  const pose=await park.evaluate(el=>{
    const g=window.__game,p=g.phys;
    const xyz=[p.x,p.z,p.psi];
    el.click();
    if(g.venue()?.name!=='Orangewood Studio' || g.venue()?.phase!=='parked' || p.vx!==0)throw Error('Park failed');
    return xyz;
  });
  console.log('Parked',pose);
  // Leave during a hidden build, then park again before the first builder
  // could finish. Its canvas must be retired and its callbacks must stop.
  if (quality==='low') {
    await page.waitForSelector('#onfoot-host #view',{state:'attached'});
    await page.evaluate(async()=>{
      const g=window.__game, old=document.querySelector('#onfoot-host #view');
      if(window.__onfoot || !old || !await g.drive()) throw Error('Missed staged cancellation');
      if(old.isConnected || old.width!==1 || old.height!==1) throw Error('Staged walk kept its canvas');
      if(!g.arriveVenue() || g.venue()?.name!=='Orangewood Studio') throw Error('Re-park failed');
    });
  }
  await page.waitForFunction(()=>window.__onfoot || window.__onfootError);
  await click(page,'.venue-park .getout');
  await page.waitForFunction(()=>window.__onfootError || (window.__game.venue()?.phase==='foot' && window.__onfoot?.ready));
  const start=await page.evaluate(()=>{
    if(window.__onfootError)throw Error(window.__onfootError);
    const o=window.__onfoot;
    return {pos:o.pos(),house:o.house(),rescues:o.stats().rescues,quality:o.stats().quality};
  });
  console.log('At door',start);
  assert(Math.hypot(start.pos.x-pose[0],start.pos.z-pose[1])<3,'Walk did not start at the parked car');
  assert.equal(start.house.car,run.car);
  assert.equal(start.quality,quality);
  async function reach(room,yaw) {
    const result=await page.evaluate(({room,yaw})=>{
      const o=window.__onfoot,target=o.house().targets[room];
      const route=o.tap(target.x,target.z);
      if(!route)throw Error('Cannot reach '+room+' from '+JSON.stringify(o.pos()));
      const {path,end}=o.sim(120,true,true);
      let jump=0;
      for(let i=2;i<path.length;i+=2)jump=Math.max(jump,Math.hypot(path[i]-path[i-2],path[i+1]-path[i-1]));
      o.view('first');o.look(yaw,-5);
      return {room:o.house().room,metres:route.length,end,showroom:o.house().showroom,
        distance:Math.hypot(end.x-target.x,end.z-target.z),jump,rescues:o.stats().rescues};
    },{room,yaw});
    console.log('Walk',result);
    assert.equal(result.room,room);
    assert(result.distance<1 && result.jump<.35 && !result.end.gaveUp && !result.end.moving);
    assert.equal(result.rescues,start.rescues);
    return result;
  }
  async function capture(name) {
    for(const width of widths) {
      await page.setViewportSize(viewport(width));
      const n=await page.evaluate(()=>window.__onfoot.frames);
      await page.waitForFunction(n=>window.__onfoot.frames>n,n);
      const stats=await page.evaluate(name=>{
        const {quality,calls,triangles,textures}=window.__onfoot.stats();
        if(name!=='editor'){
          const el=document.querySelector('#onfoot-host #act.on[aria-label="Decorate"]');
          if(!el)throw Error(name+' has no visible Decorate action');
          const box=el.getBoundingClientRect(), range=document.createRange();
          range.selectNodeContents(el);
          const label=range.getBoundingClientRect();
          if(box.width<44 || box.height<44 || box.left<0 || box.right>innerWidth || box.top<0 || box.bottom>innerHeight ||
             !label.width || label.left<box.left || label.right>box.right || label.top<box.top || label.bottom>box.bottom)
            throw Error('Clipped Decorate button in '+name+': '+JSON.stringify({box,label}));
        }
        return {quality,calls,triangles,textures};
      },name);
      console.log(name,width,stats);
      await page.screenshot({type:'jpeg',quality:80,path:resolve(out,[name,quality,width].join('-')+'.jpg')});
    }
  }
  const garage=await reach('garage',-14);
  assert.equal(garage.showroom,true);
  await capture('garage');
  const studio=await reach('studio',166);
  assert(studio.end.y>3.8,'Stairs did not reach the studio');
  await page.evaluate(()=>{
    const o=window.__onfoot, prior=o.clock();
    const check=()=>{
      const host=document.querySelector('#onfoot-host');
      if(host.querySelector('#place b').textContent!=='ORANGEWOOD STUDIO' ||
         host.querySelector('#hours').textContent!=='Studio' ||
         !host.querySelector('#crowd').hidden || o.lastCall()) throw Error('Venue hours replaced studio label');
    };
    o.setClock('Sat',2); check();
    o.liveClock(); check();
    o.setClock(prior.day,prior.hour); check();
  });
  await click(page,'#onfoot-host #act.on','Decorate');
  await page.locator('[data-studio] [role=dialog]').waitFor({state:'visible'});
  await click(page,'button[data-room=studio]');
  await click(page,'button[data-card][data-owned=false]');
  assert.equal(await page.locator('button[data-place]').count(),0,'Offered to place a locked print');
  await click(page,'button[data-card="tyre-shop.hubcap-clock"]');
  await page.evaluate(()=>Promise.all([...document.querySelectorAll('[data-studio] img')].map(i=>i.decode())));
  await capture('editor');
  await click(page,'button[data-place]');
  await page.locator('button[data-remove]').waitFor({state:'visible'});
  await click(page,'button[aria-label="Close decor"]');
  await page.waitForFunction(()=>window.__onfoot.house().artwork.studio==='tyre-shop.hubcap-clock');
  const hung=await page.evaluate(()=>window.__onfoot.house());
  assert.equal(hung.level,start.house.level+1,'The first hanging must light a new Studio window');
  assert(hung.plaqueVersion>start.house.plaqueVersion,'The level label must be repainted');
  await capture('studio');
  await reach('terrace',76);
  const car=page.locator('#onfoot-host #car');
  await car.press('Enter');
  await page.waitForFunction(()=>window.__onfoot.pos().moving);
  const back=await page.evaluate(()=>{
    const o=window.__onfoot,{end}=o.sim(120,true,true);
    return {end,actions:o.actions(),rescues:o.stats().rescues,placed:o.house().placed};
  });
  console.log('Car',back);
  assert.equal(back.placed.studio,'tyre-shop.hubcap-clock');
  assert(back.actions.includes('Drive') && !back.end.gaveUp && Math.hypot(back.end.x-pose[0],back.end.z-pose[1])<3);
  assert.equal(back.rescues,start.rescues);
  await click(page,'#onfoot-host #act.on','Drive');
  await page.waitForFunction(()=>window.__game.raf && !window.__game.venue() && !window.__onfoot && !document.querySelector('#onfoot-host'));
  const finish=await page.evaluate(()=>{
    const g=window.__game,p=g.phys,t=window.houseTest;
    cancelAnimationFrame(t.tick);
    return {pose:[p.x,p.z,p.psi],city:g.inAnaheim,paused:t.paused,leaving:t.leaving,returning:t.returning,
      visits:g.progress.s.passport.lot57?.visits??0,stamps:t.stamps};
  });
  console.log('Drive back',finish);
  assert.equal(finish.visits,run.visits,'House visit changed taproom passport');
  assert.equal(finish.stamps,0,'House awarded a taproom goal');
  assert(finish.city && finish.leaving>0 && finish.returning>0 && finish.paused===0);
  assert(Math.hypot(...pose.map((v,i)=>v-finish.pose[i]))<.02,'Drive did not return the original pose');
}
