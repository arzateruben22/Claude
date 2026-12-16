// Build with npm run build. Run node tests/venue-direct.mjs [frozen.html] [--wide].
// Both ?venue= links, the real Car and Drive controls, live renderers and the
// parked pose. Only the walk across the venue uses the accelerated walk clock.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';

const file = resolve(process.argv.slice(2).find(v => !v.startsWith('--')) || 'dist/top-speed-ultra.html');
const wide = process.argv.includes('--wide'), viewport = wide ? {width:1440,height:810} : {width:375,height:780};
const out = process.env.DIRECT_OUT || 'tests/out/venue-direct';
mkdirSync(out,{recursive:true});
const browser = await venueBrowser();
const monitor = id => {
  localStorage.setItem('tsu.settings',JSON.stringify({v:7,quality:'low',style:'retro',qualityChosen:true,
    adaptive:false,camera:'cockpit',time:'day',weather:'clear',density:'moderate',handling:.35}));
  const log = window.__direct = { start:[], back:[], covered:0, fades:0, menu:0 };
  const visible = el => {
    if(!el?.getClientRects().length)return false;
    for(let n=el;n;n=n.parentElement) {
      const css=getComputedStyle(n);
      if(n.hidden || css.display==='none' || css.visibility==='hidden' || +css.opacity===0)return false;
    }
    return true;
  };
  const seen = selector => [...document.querySelectorAll(selector)].some(visible);
  const raf = requestAnimationFrame.bind(window);
  function landing() {
    const title = document.querySelector(id==='stoppage'?'[data-vv-title]':'.loading-screen');
    const canvas=document.querySelector('#onfoot-host #view');
    if (visible(title) || log.start.length) {
      const pct=title?.querySelector('[role=progressbar]')?.getAttribute('aria-valuenow');
      log.start.push({title:visible(title),pct:pct?+pct:null,drawn:window.__onfoot?.frames||0,live:visible(canvas)});
    }
    if(seen('.overlay.menu'))log.menu++;
    if(seen('#onfoot-host #loading,[data-veil]'))log.covered++;
    if(!visible(canvas))raf(landing);
  }
  raf(landing);

  const film=document.createElement('canvas');
  film.width=64; film.height=48;
  const ctx=film.getContext('2d',{willReadFrequently:true});
  // Retain the exact monitored samples, including empty cells for any
  // tick without a presentation. Only export one compressed strip.
  const images=[];
  window.__returnStrip=()=>{
    const sheet=document.createElement('canvas'), width=innerWidth<500?64:100;
    const height=Math.round(width*innerHeight/innerWidth), cols=8;
    sheet.width=width*cols;sheet.height=height*Math.max(1,Math.ceil(log.back.length/cols));
    const dst=sheet.getContext('2d');
    for(let i=0;i<images.length;i++)if(images[i]){
      ctx.putImageData(images[i],0,0);
      dst.drawImage(film,(i%cols)*width,Math.floor(i/cols)*height,width,height);
    }
    return sheet.toDataURL('image/jpeg',.8).split(',')[1];
  };
  // A browser tick may have multiple callbacks. Only credit a visible renderer
  // when it really drew on this tick, reading the pixels before buffer discard.
  window.requestAnimationFrame = fn => raf(t => {
    const g=window.__game, a=g?.frames, b=window.__onfoot?.frames;
    fn(t);
    if(!g || g.venue()?.phase!=='returning')return;
    let f=log.back.at(-1);
    if(!f || f.t!==t){f={t,kind:'held'};log.back.push(f);}
    if(seen('[data-vv-title],.loading-screen,#loading,.loadbar,.overlay.menu,[data-arrival]'))log.covered++;
    if(seen('[data-veil]'))log.fades++;
    const foot=document.querySelector('#onfoot-host #view');
    const walk=visible(foot), cv=walk?foot:g.renderer.domElement;
    if(!visible(cv) || (walk?b===window.__onfoot?.frames:a===g.frames))return;
    for(let n=cv;n;n=n.parentElement)if(+getComputedStyle(n).opacity<1)log.fades++;
    ctx.drawImage(cv,0,0,film.width,film.height);
    const img=ctx.getImageData(0,0,film.width,film.height), px=img.data;
    images[log.back.length-1]=img;
    let low=1020,high=0,hash=0;
    for(let i=0;i<px.length;i+=4){
      const y=px[i]+2*px[i+1]+px[i+2];
      low=Math.min(low,y); high=Math.max(high,y);
      hash=(Math.imul(hash,31)+y)|0;
    }
    Object.assign(f,{kind:walk?'walk':'drive',range:high-low,hash,city:g.inAnaheim,
      progress:g.crossing?.progress, eyeDistance:walk?null:g.camera.position.distanceTo(g.car.root.position),
      pose:[g.phys.x,g.phys.z,g.phys.psi]});
  });
};
try {
  for(const id of ['stoppage','lot57']){
    const page=await browser.newPage({viewport,isMobile:true,hasTouch:true});
    const errors=[];
    page.setDefaultTimeout(900000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(monitor,id);
    const url=pathToFileURL(file);
    url.searchParams.set('venue',id);
    // A direct landing must not leave the regular menu waiting for car stills.
    url.searchParams.set('stills','1');
    await page.goto(url.href);
    await page.waitForFunction(()=>window.__onfootError || (window.__game?.venue()?.phase==='foot' &&
      window.__onfoot?.ready && window.__direct.start.at(-1)?.live));
    const initial=await page.evaluate(()=>{
      if(window.__onfootError)throw Error(window.__onfootError);
      const g=window.__game;
      return {city:g.inAnaheim,id:g.venue().id,pose:[g.phys.x,g.phys.z,g.phys.psi],frames:g.frames,
        start:window.__direct.start,
        seatOffset:g.crossing.seat.distanceTo(g.car.eye.getWorldPosition(g.camera.position.clone()))};
    });
    assert.equal(initial.id,id);
    assert(initial.city,'direct landing must park in Anaheim');
    const start=initial.start.slice(0,-1), first=initial.start.at(-1);
    assert(start.length>1 && start.every(f=>f.title&&!f.live&&!f.drawn),'missing title before first presentation');
    assert(!first.title && first.live && first.drawn>0,'no title overlay on first walking frame');
    assert(start.every((f,i)=>f.pct!==null && f.pct<100 && (!i || f.pct>=start[i-1].pct)),'non-monotonic title');
    assert(start.at(-1).pct>=95,'title did not track staged progress');
    const shot=tag=>page.screenshot({path:resolve(out,id+'-'+viewport.width+'-'+tag+'.jpg'),type:'jpeg',quality:80});
    await shot('walk');
    const walk=await page.evaluate(id=>{
      const o=window.__onfoot, p=o.pos();
      const goal=id==='lot57'?o.counters().find(c=>c.id==='bar').stand:o.startAt().door;
      if(!o.tap(goal.x,goal.z))throw Error('No path from parked car');
      o.sim(120,true,true);
      const q=o.pos();
      return Math.hypot(p.x-q.x,p.z-q.z);
    },id);
    assert(walk>5,'must walk away from the car before returning');
    await page.tap('#onfoot-host #car');
    await page.waitForFunction(()=>window.__onfoot.pos().moving || window.__onfoot.actions().includes('Drive'));
    await page.evaluate(()=>window.__onfoot.sim(90,true,true));
    await page.locator('#onfoot-host #act.on').filter({hasText:/^Drive$/}).tap();
    await page.waitForFunction(n=>{
      const g=window.__game;
      return !g.venue() && !window.__onfoot && !document.querySelector('#onfoot-host') && g.frames>=n+2;
    },initial.frames);
    const {strip,...result}=await page.evaluate(()=>{
      const g=window.__game;
      return {...window.__direct,strip:window.__returnStrip(),city:g.inAnaheim,pose:[g.phys.x,g.phys.z,g.phys.psi],
        driving:g.mode==='free' && !g.paused && !!g.raf && !g.renderer.getContext().isContextLost()};
    });
    const back=result.back, drift=pose=>Math.hypot(...pose.map((n,i)=>n-initial.pose[i]));
    writeFileSync(resolve(out,id+'-'+viewport.width+'-return.jpg'),Buffer.from(strip,'base64'));
    const counts=Object.fromEntries(['walk','drive','held'].map(k=>[k,back.filter(f=>f.kind===k).length]));
    console.log(id,viewport.width,'landing ticks',start.length,'last percent',start.at(-1).pct,'return',counts,
      'covers',result.covered,'fades',result.fades,'drift',drift(result.pose),
      'seat offset',initial.seatOffset,'max eye distance',Math.max(...back.map(f=>f.eyeDistance??0)));
    const failures=[];
    back.forEach((f,i)=>{
      const why=[];
      if(!f.city)why.push('outside district');
      if(!f.pose || drift(f.pose)>=.02)why.push('parked position changed');
      if(!(f.range>16))why.push('low contrast or no image');
      if(i && f.hash===back[i-1].hash)why.push('repeated image');
      if(f.kind==='drive' && !(f.eyeDistance<3))why.push('eye left parked car');
      if(why.length)failures.push({i,why,...f});
    });
    if(failures.length)console.error(JSON.stringify({id,failures}));
    assert.equal(result.menu+result.covered+result.fades,0,'menu, veil or second loading screen');
    assert(result.city && result.driving && drift(result.pose)<.02,'Drive must resume at the original Anaheim bay');
    assert(counts.walk>=3 && counts.drive>=3 && !counts.held,'both cameras must draw through the return');
    assert(back.every((f,i)=>f.city && drift(f.pose)<.02 && f.range>16 && (!i || f.hash!==back[i-1].hash)),
      'interrupted street return, blank canvas or repeated frame');
    assert(initial.seatOffset<.05,'direct link saved an eye outside the cockpit: '+initial.seatOffset+' m');
    assert(back.every(f=>f.kind!=='drive'||f.eyeDistance<3),'driving eye left the parked car');
    assert.deepEqual(errors,[]);
    await shot('drive');
    await page.close();
    console.log('PASS',id,'direct title, walk to venue, Car and Drive at original pose');
  }
  // A spent guest pass opens the membership panel at the parked car. The
  // first visit in a fresh profile above must still go straight to the walk.
  const returning=await browser.newPage({viewport,isMobile:true,hasTouch:true});
  returning.setDefaultTimeout(900000);
  await returning.addInitScript(()=>{
    localStorage.setItem('tsu.settings',JSON.stringify({v:7,quality:'low',style:'retro',qualityChosen:true,adaptive:false,owner:false}));
    localStorage.setItem('tsu.progress',JSON.stringify({passport:{stoppage:{visits:1}},access:[]}));
  });
  await returning.goto(pathToFileURL(file).href+'?venue=stoppage');
  await returning.waitForFunction(()=>window.__game?.venue()?.phase==='parked' && !document.querySelector('[data-vv-title]'));
  await returning.locator('.venue-park .driveon').waitFor();
  await returning.locator('[data-pg="membership"] button').waitFor();
  assert.equal(await returning.locator('.overlay.menu').count(),0);
  await returning.locator('.venue-park .driveon').tap();
  await returning.waitForFunction(()=>!window.__game.venue() && window.__game.inAnaheim);
  await returning.close();
  console.log('PASS returning guest can join or drive away');
} finally { await browser.close(); }
