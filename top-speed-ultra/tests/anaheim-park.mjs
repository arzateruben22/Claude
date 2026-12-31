// node tests/anaheim-park.mjs [frozen/top-speed-ultra.html]
// Free Drive on the local streets. Capture every tick from Get out to the first walking frame and back.
// Run again with --wide for the desktop strip. --staged also records
// the approach, lets the scene warm while parked, and walks inside.
// --memory adds the GPU allocation model to measure both directions. It
// instruments WebGL calls, so keep it off when comparing script timings.
// --tag (Cops & Robbers' Diamond Boulevard stash, 2026-12-22): the Lot 57 visit is made inside a live round as its
// Robber, and on foot walks to the stash, takes it (+$500, +15 s) and walks back to the car before Drive; every check
// below holds for it unchanged. The round ends before the bar's visit (Park there is not offered in a round).
//
// Two timings per direction. maxGap is the raw display gap between browser
// ticks (limit 250 ms): what a player sees. On the suite's software GPU it
// also holds SwiftShader's raster and shader JIT of the first frame of each
// renderer (a CPU profile and WebGL link log of the Lot 57 loop, 2026-12-17:
// 116 ms of script, then 1.3 s inside this test's own pixel readback, which
// waits for the GPU), so it can fail here on a phone-fast build. maxScript
// is the game's and the walking page's own frame callbacks in one tick (the
// readback excluded), the main-thread part that would also hitch on a phone.
// It is reported next to maxGap and checked first, against the same 250 ms.
// The raw gap check stays as it was: no software exemption.
import {guardJourney} from './one-drive-guard.mjs';
import {gpuMemInit} from './gpu-mem.mjs';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg=(key,def)=>process.argv.find(a=>a.startsWith('--'+key+'='))?.split('=')[1]||def;
const quality=arg('quality','low'),style=arg('style',quality==='low'?'retro':'standard');
assert.ok(['low','high','ultra'].includes(quality));
assert.ok(['retro','standard'].includes(style));
const out = process.env.PARK_OUT || 'tests/out/r7/park';
const wide = process.argv.includes('--wide');
const staged = process.argv.includes('--staged');
const tagged = process.argv.includes('--tag');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: wide ? { width: 1440, height: 810 } : { width: 375, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1200000);
const errors = [];
const results = [];
page.on('pageerror', e => errors.push(e.message));
const LAUNCH = process.argv.includes('--launch');
if (!LAUNCH) await page.addInitScript(() => { window.__allStreets = true; });
if (process.argv.includes('--memory')) await page.addInitScript(gpuMemInit);
await page.addInitScript(({quality,style,time,start}) => {
  window.expected={quality,style};
  // Observe every browser tick in both directions, including ticks on which
  // neither renderer drew. Read WebGL pixels inside the presenting callback.
  const raf = requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => {
    const g = window.__game, a = g?.frames, b = window.__onfoot?.frames;
    const s0 = performance.now();
    cb(t);
    const script = performance.now() - s0;
    const audit = window.parkCheck?.film;
    if (!audit || !g) return;
    const phase = g.venue()?.phase;
    const foot = document.getElementById('view');
    const live = foot && foot.getBoundingClientRect().width && getComputedStyle(foot).visibility !== 'hidden';
    const canvas = live ? foot : g.renderer.domElement;
    const direction = phase === 'leaving' ? 'out' : phase === 'returning' ? 'back' : null;
    if (!direction) return;
    const frames = audit[direction];
    let frame = frames.at(-1);
    if (frame?.t !== t) {
      frame = { t, kind:'held' };
      frames.push(frame);
    }
    frame.script = (frame.script ?? 0) + script;
    // Count population even on a missed draw. Both checks must stand alone.
    frame.liveTraffic=Math.min(frame.liveTraffic ?? Infinity,g.traffic.cars.length);
    const visible = node => {
      if(!node.getClientRects().length)return false;
      for(let n=node;n;n=n.parentElement) {
        const css=getComputedStyle(n);
        if(css.visibility==='hidden'||css.display==='none'||+css.opacity<=0)return false;
      }
      return true;
    };
    if([...document.querySelectorAll('[data-veil]')].some(visible))window.parkCheck.audit.fades++;
    frame.covered ||= [...document.querySelectorAll('[data-arrival],#loading,.loading-screen,.loadbar,[data-vv-title]')].some(visible);
    if ((live ? b === window.__onfoot?.frames : a === g.frames) || !canvas) return;
    const {ctx,w,h} = audit;
    const readStart=performance.now();
    ctx.drawImage(canvas,0,0,w,h);
    const px = ctx.getImageData(0,0,w,h);
    frame.kind=live?'walk':'drive';
    frame.readMs=(frame.readMs||0)+performance.now()-readStart;
    frame.pixels=px;
    // A translucent canvas or an ancestor crossfade can leave the raw
    // WebGL pixels unchanged. Inspect the actual presentation too.
    const veil=document.querySelector('[data-veil]');
    let faded=!!veil && Number(getComputedStyle(veil).opacity)>0;
    for (let node=canvas;node && !faded;node=node.parentElement)
      faded=Number(getComputedStyle(node).opacity)<1;
    if(faded) window.parkCheck.audit.fades++;
    frame.covered ||= !!document.querySelector('[data-arrival]') || !!document.querySelector('[data-veil][style*="opacity: 1"]') ||
      !!(live && document.querySelector('#onfoot-host #loading')?.getBoundingClientRect().width);
    frame.cam=g.crossing?.progress;
  });
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality,style, adaptive: false, qualityChosen: true,
    start, density: 'moderate', time, weather: 'clear' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
},{quality,style,time:arg('time','day'),start:LAUNCH ? "Anaheim: Vega & Vinnie's" : 'Anaheim: Harbor Blvd'});   // (--time=live: with the game's clock running)

async function visit(id, link, s, lane) {
  console.log('Visiting', id);
  const studio = id === 'studio';
  // Exercise an existing arrangement, including the starter print's textured shader.
  if (studio) await page.evaluate(() => localStorage.setItem('tsu.studio.layout.v1.guest',
    JSON.stringify({studio:'tyre-shop.hubcap-clock'})));
  const tag = tagged && id === 'lot57';
  const file = name => resolve(out, id + '-' + name + '.jpg');
  if (staged) {
    const approach=await page.evaluate(async ({id,link})=>{
      const g=window.__game;
      await g.warmIdle();
      g.setCam('cockpit'); g.camBlend=1;
      g.traffic.reseed(7);
      const road=g.city.graph.links[link].path();
      const start=id==='studio' ? road.project(-5031.6,-8338,road.len/2).s : id==='lot57' ? 12 : 119;
      g.placeCar(road,start,1,5);
      g.stream(300);
      const destination=id==='studio' ? 'Orangewood Studio' : g.venues[id==='lot57'?0:1];
      if(!g.navigateTo(destination)) throw Error('Missing street route to '+destination);
      g.fastForward(.4); g.stream(300);
      const initial=g.frames;
      while (g.frames<initial+2) await new Promise(requestAnimationFrame);
      return {street:road.label,metres:g.streetRoute?.distance(g.phys.s),route:g.routeName,traffic:g.traffic.cars.length,
        speed:g.phys.vx,calls:g.stats.calls,triangles:g.stats.tris,textures:g.renderer.info.memory.textures};
    },{id,link});
    console.log('Street',id,approach);
    await page.screenshot({type:'jpeg',quality:80,path:file('street')});
  }
  await page.evaluate(async ({ link, s, lane, tag }) => {
    const g = window.__game;
    await g.warmIdle();
    if (!g.inAnaheim || g.mode !== 'free' || g.settings.quality !== window.expected.quality || g.settings.style !== window.expected.style) throw Error('Expected Free Drive in Anaheim with requested preset and style');
    g.setCam('cockpit');
    g.camBlend = 1;
    g.traffic.reseed(7);
    const path=g.city.graph.links[link].path();
    const curb=link===632 ? path.project(-5031.6,-8352,path.len/2).s : s;
    g.placeCar(path, curb, lane, 3);
    g.stream(300);
    g.fastForward(.55, { steer: .22 });
    g.input.clear();
    g.stream(300);
    const cv = g.renderer.domElement;
    const pose = () => [g.phys.x, g.phys.z, g.phys.psi];
    window.parkCheck = { cv, parent: cv.parentNode, css: cv.style.cssText, pose };
    // Capture in the same input event as the real Park button, before the React handler.
    document.addEventListener('click', function capture(e) {
      if (!e.target.closest('.venue-prompt:not(.street-prompt)')) return;
      window.__gpuMem?.resetPeak();
      window.parkCheck.before = pose();
      window.parkCheck.parkTime=g.city.time;
      window.parkCheck.neighbors=g.traffic.cars.map(c=>[c,c.x,c.z]);
      document.removeEventListener('click', capture, true);
    }, true);
    if (!g.localVenue()) throw Error('Approach outside the venue prompt');
    if (link===632 && g.localVenue().venue.name!=='Orangewood Studio') throw Error('Missed the Studio curb');
    if (link===880 && (Math.abs(g.phys.x+5102.95)>1 || Math.abs(g.phys.z+8321.17)>1))
      throw Error('Approach missed the reserved bay');
    // Park needs a near stop (Game PARK_SPEED, 2 m/s, review 2026-12-16). Brake in simulation steps as a driver
    // would, so a slow software frame rate (Ultra at 1440 coasted for 20 minutes) never decides when Park appears.
    for (let i = 0; i < 40 && g.phys.vx > 1; i++) g.fastForward(.05, { brake: 1 });
    g.input.clear();
    if (g.phys.vx > 1) throw Error('Could not slow for Park: ' + g.phys.vx);
    if (tag) {
      g.tagFirst = 0;
      if (!g.startTag() || g.tagState().role !== 'robber' || !g.tagState().stashAt) throw Error('No round as the Robber in the lot');
      // (the Cop held off: this run measures the hand-off frames; the Cop at the entrance is tests/cops-robbers-stash.mjs)
      g.tag.bot.hold = 1e9;
    }
  }, { link, s, lane, tag });
  await page.evaluate(guardJourney);
  await page.tap('.venue-prompt:not(.street-prompt) .vp-key');
  await page.waitForSelector('.venue-park .getout');
  console.log('Parked',id,quality,wide?1440:375);
  // (2026-12-15) the walk is built ahead while parked (Game.stageVenue): --staged waits on the parked screen as a
  // player does, so Get out takes the built-ahead path; without it Get out comes at once and builds at the door
  // (2026-12-17) Three seconds parked on a phone is about 180 browser ticks, each giving the hidden walking page a
  // slice of warm-up (lot-warmup.ts). On the software GPU an Ultra tick takes 300 ms or more, so wait for whichever is
  // longer: 3 s or 180 ticks. The hand-off itself is measured exactly as before.
  if (staged) await page.waitForFunction(() => window.__onfoot, null, { timeout: 600000 }).then(() => Promise.all([
    page.waitForTimeout(3000),
    page.evaluate(async () => { for (let i = 0; i < 180; i++) await new Promise(requestAnimationFrame); }),
  ]));
  const parked = await page.evaluate(async () => {
    const g = window.__game, t = window.parkCheck, n = g.frames;
    while (g.frames === n) await new Promise(requestAnimationFrame);
    const elapsed=g.city.time-t.parkTime;
    const moved=t.neighbors.filter(([c,x,z])=>g.traffic.cars.includes(c)&&Math.hypot(c.x-x,c.z-z)>.001).length;
    if(!(elapsed>0&&moved>0))throw Error('Park froze the street: '+JSON.stringify({elapsed,moved,count:g.traffic.cars.length}));
    const image = t.cv.toDataURL('image/jpeg', .8);
    const state = { image, id: g.venue().id, name: g.venue().name, phase: g.venue().phase, before: t.before, stopped: t.pose(), speed: g.phys.vx };
    // Observe both directions, including a veil set and cleared between slow
    // software frames. Count requested blackouts separately from the real pixels.
    const audit = t.audit = { elapsed,moved,blackouts: 0, fades: 0, surfaces: 0, caption: false, sizes: 0 };
    const observer = t.observer = new MutationObserver(() => {
      const veil = document.querySelector('[data-veil]');
      if (veil && +getComputedStyle(veil).opacity>0) audit.blackouts = 1;
    });
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['style'], childList: true });
    const cv = t.cv;
    t.sizes = new MutationObserver(records => { audit.sizes += records.length; });
    t.sizes.observe(cv, { attributeFilter: ['width','height'] });
    const w=innerWidth<500 ? 64 : 132, h=innerWidth<500 ? 132 : 74;
    const c=document.createElement('canvas');
    c.width=w; c.height=h;
    const ctx=c.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(t.cv,0,0,w,h);
    const parked=ctx.getImageData(0,0,w,h);
    // WebGL can discard the parked pixels once this callback returns.
    if (!parked.data.some((value,i)=>i%4!==3 && value>32)) throw Error('Blank parked capture');
    // Arm the recorder before yielding to the tap task. The parked
    // callback batch completes with no simulated tap in the middle of it.
    t.film={w,h,ctx,parked,out:[],back:[]};
    t.curtain = new MutationObserver(records => {
      for (const r of records) for (const node of r.addedNodes)
        if (node.nodeType===1 && node.hasAttribute('data-arrival')) audit.surfaces++;
    });
    t.curtain.observe(document.body,{childList:true});
    await new Promise(resolve => setTimeout(resolve, 0));
    const pressed=performance.now();
    document.querySelector('.venue-park .getout').click();
    audit.pressMs=performance.now()-pressed;
    if(audit.pressMs>250) throw Error('Get out button blocked for '+audit.pressMs+' ms');
    // While the venue warms, a CSS resize must not clear the buffer.
    const width=g.applied.w;
    g.applied.w=0;
    window.dispatchEvent(new Event('resize'));
    if(g.applied.w!==0) throw Error('Driving buffer reallocated during the crossing');
    g.applied.w=width;
    return state;
  });
  writeFileSync(file('parked'), Buffer.from(parked.image.split(',')[1], 'base64'));
  assert.equal(parked.id, studio ? 'lot57' : id);
  if (studio) assert.equal(parked.name, 'Orangewood Studio');
  assert.equal(parked.phase, 'parked');
  assert.equal(parked.speed, 0);
  assert.deepEqual(parked.stopped, parked.before);
  await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase !== 'leaving');
  const ready = await page.evaluate(() => {
    const g = window.__game, t = window.parkCheck, o = window.__onfoot;
    if (window.__onfootError) throw Error(window.__onfootError);
    if (!o?.ready || !o.frames || g.venue()?.phase !== 'foot' || document.querySelector('[data-arrival]') ||
        t.cv.parentNode !== t.parent || t.cv.style.cssText !== t.css || g.raf) throw Error('Incomplete reveal');
    return { pose: t.pose(), frames: g.frames, nearCar: o.actions().includes('Drive') };
  });
  assert.deepEqual(ready.pose, parked.before);
  await page.waitForSelector('#onfoot-host #loading', { state: 'hidden' });
  await page.screenshot({ type: 'jpeg', quality: 80, path: file('foot') });
  if (staged) {
    const walk=await page.evaluate(id=>{
      const o=window.__onfoot, p=o.pos(), desk=id==='lot57';
      if (id==='studio') {
        if (o.house().artwork.studio !== 'tyre-shop.hubcap-clock') throw Error('Missing saved Studio artwork');
        o.view('first');
        const rescues=o.stats().rescues;
        for (const room of ['garage','studio']) {
          const target=o.house().targets[room];
          if(!o.tap(target.x,target.z))throw Error('No path to '+room);
          const {end}=o.sim(120,true,true);
          if(end.gaveUp || end.moving || o.house().room!==room || o.stats().rescues!==rescues)
            throw Error('Did not reach '+room+' on foot');
        }
        const q=o.pos();
        o.look(166,-5);
        return {metres:Math.hypot(p.x-q.x,p.z-q.z),room:o.house().room,y:q.y,view:q.view,frames:o.frames};
      }
      const goal=desk ? o.counters().find(c=>c.id==='bar').stand : o.startAt().door;
      if (!o.tap(goal.x,goal.z)) throw Error('No walk from the street to '+id);
      o.sim(120,true,true);
      const q=o.pos();
      if (desk) o.look(90,-8);
      return {metres:Math.hypot(p.x-q.x,p.z-q.z),left:Math.hypot(goal.x-q.x,goal.z-q.z),indoors:q.indoors,frames:o.frames};
    },id);
    console.log('Door',id,walk);
    assert(walk.metres>5 && (studio ? walk.room==='studio' && walk.y>3.8 && walk.view==='first' : id==='stoppage' ? walk.indoors : walk.left<2),JSON.stringify(walk));
    await page.waitForFunction(n=>window.__onfoot.frames>n,walk.frames);
    await page.screenshot({type:'jpeg',quality:80,path:file('door')});
  }
  let walked = false;
  if (tag) {
    const took = await page.evaluate(() => {
      const g = window.__game, o = window.__onfoot, r = g.tag.rules, st = r.stash, cash = r.cash[0], extra = r.extra;
      const way = o.tap(st.x, st.z);
      o.sim(60, true, true);
      g.footForward(0.05);
      return { metres: way?.length ?? null, taken: r.stashTaken, cash: r.cash[0] - cash, extra: r.extra - extra, live: !!g.tag && !g.tag.result, strip: !!document.querySelector('[data-tag-foot]') };
    });
    console.log('Stash', JSON.stringify(took));
    assert.ok(took.taken && took.cash === 500 && took.extra === 15 && took.live && took.strip, JSON.stringify(took));
    walked = true;
  }
  if (!ready.nearCar || staged || walked) {
    await page.tap('#onfoot-host #car');
    await page.waitForFunction(() => window.__onfoot.pos().moving || window.__onfoot.actions().includes('Drive'));
    await page.evaluate(() => window.__onfoot.sim(90, true, true));
  }
  await page.evaluate(() => {
    if (!window.__gpuMem) return;
    const {peak,peakAt} = window.__gpuMem.snap();
    window.parkCheck.audit.walkMiB = {peak,peakAt};
    window.__gpuMem.resetPeak();
  });
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await page.waitForFunction(n => {
    const g = window.__game, veil = document.querySelector('[data-veil]');
    return !g.venue() && !window.__onfoot && !document.querySelector('#onfoot-host') && g.frames >= n + 2 &&
      (!veil || Number(getComputedStyle(veil).opacity) === 0);
  }, ready.frames);
  const resumed = await page.evaluate(() => {
    const g = window.__game, t = window.parkCheck, rect = t.cv.getBoundingClientRect();
    if (t.cv !== g.renderer.domElement || t.cv.parentElement !== t.parent || rect.width < 370 || rect.height < 760 ||
        !g.inAnaheim || g.cam !== 'cockpit' || !g.raf || g.renderer.getContext().isContextLost()) throw Error('Cockpit not restored');
    t.observer.disconnect(); t.sizes.disconnect(); t.curtain.disconnect();
    if (window.__gpuMem) {
      const {peak,peakAt} = window.__gpuMem.snap();
      t.audit.returnMiB = {peak,peakAt};
    }
    const {w,h,out,back,parked}=t.film;
    const film = document.createElement('canvas');
    const cols=Math.min(12,Math.max(1,out.length,back.length));
    const rows=n=>Math.max(1,Math.ceil(n/cols));
    film.width=w*cols; film.height=h*(rows(out.length)+rows(back.length))+4;
    const ctx=film.getContext('2d');
    ctx.fillStyle='#091322';ctx.fillRect(0,0,film.width,film.height);
    ctx.fillStyle='#66c0fc';ctx.fillRect(0,rows(out.length)*h,film.width,4);
    function draw(frames,offset) {
      let last=null, repeated=0, held=0, covered=0, min=1e9, travel=0;
      // Use the actual captured pixels, before JPEG compression. Measure the
      // road below the horizon after the run, outside the timed callbacks.
      const colours=[], firstRow=Math.floor(h*.56), count=(h-firstRow)*w;
      for (let i=0;i<frames.length;i++) {
        const f=frames[i], px=f.pixels??last??parked;
        ctx.putImageData(px,(i%cols)*w,offset+Math.floor(i/cols)*h);
        if (!f.pixels) held++;
        if (f.covered) covered++;
        let y=0,y2=0,d=0;
        for(let j=0;j<px.data.length;j+=4){
          const v=(px.data[j]+2*px.data[j+1]+px.data[j+2])/4;
          y+=v; y2+=v*v;
          if(last)d+=Math.abs(px.data[j]-last.data[j])+Math.abs(px.data[j+1]-last.data[j+1])+Math.abs(px.data[j+2]-last.data[j+2]);
        }
        min=Math.min(min,Math.sqrt(Math.max(0,y2/(w*h)-(y/(w*h))**2)));
        let r=0,g=0,b=0;
        for(let j=firstRow*w*4;j<px.data.length;j+=4) {
          r+=px.data[j]; g+=px.data[j+1]; b+=px.data[j+2];
        }
        colours.push([(r-g)/count,(g-b)/count,(r-b)/count]);
        if(last && !d)repeated++;
        travel+=d/(3*w*h);last=px;
      }
      // A smooth pan onto a car or across a marking can change colour
      // rapidly. A flash goes out of the range of BOTH adjacent frames
      // and back. R-B in the reported brown frame was 86 between 13 and 21.
      let colourJump=0, colourTick=-1;
      for (let i=1;i+1<colours.length;i++) for (let c=0;c<3;c++) {
        const v=colours[i][c], a=colours[i-1][c], b=colours[i+1][c];
        const jump=Math.max(v-Math.max(a,b),Math.min(a,b)-v);
        if (jump>colourJump) { colourJump=jump; colourTick=i; }
      }
      const maxGap=frames.reduce((max,f,i)=>i?Math.max(max,f.t-frames[i-1].t):0,0);
      const maxScript=+Math.max(0,...frames.map(f=>f.script??0)).toFixed(1);
      // (maxRead: the test's own pixel read, a diagnostic only; never subtracted from maxGap. codex/drive-lots 8129c63ea)
      const maxRead=+Math.max(0,...frames.map(f=>f.readMs??0)).toFixed(1);
      // Identify the expensive tick without adding any work to the callback.
      const peak=frames.reduce((a,b)=>!a || b.script>a.script ? b : a,null);
      const peakTick=peak && {index:frames.indexOf(peak),kind:peak.kind,progress:peak.cam};
      return {maxGap,maxScript,maxRead,peakTick,colourJump,colourTick,traffic:Math.min(...frames.map(f=>f.liveTraffic??0)),n:frames.length,drive:frames.filter(f=>f.kind==='drive').length,walk:frames.filter(f=>f.kind==='walk').length,held,repeated,covered,min:+min.toFixed(2),travel:+travel.toFixed(1)};
    }
    const a=draw(out,0), b=draw(back,rows(out.length)*h+4);
    const jpeg=film.toDataURL('image/jpeg',.8).split(',')[1];
    return { pose:t.pose(), audit:{ ...t.audit,out:a,back:b }, jpeg };
  });
  writeFileSync(file('strip'), Buffer.from(resumed.jpeg,'base64'));
  console.log(id, JSON.stringify(resumed.audit));
  console.log('Journey',await page.evaluate(()=>window.driveWatch()));
  results.push(resumed.audit);
  await page.screenshot({ type: 'jpeg', quality: 80, path: file('return') });
  assert.ok(Math.hypot(...resumed.pose.map((v, i) => v - parked.before[i])) < .02, JSON.stringify({ resumed, before: parked.before }));
  assert.deepEqual(errors, []);
  if (tag) {
    const after = await page.evaluate(() => { const g = window.__game, s = g.tagState(); const out = { live: !!s && !s.result, stash: s?.stash, extra: s?.extra, bonus: s?.bonus }; g.endTag(); return out; });
    assert.ok(after.live && after.stash === 'taken' && after.extra === 15, 'the round goes on in the car: ' + JSON.stringify(after));
    console.log('PASS lot57 in a round: the stash taken on foot, the round going on after Drive', JSON.stringify(after));
  }
  console.log('PASS', id, 'park in place, walk and Drive at', resumed.pose.map(n => n.toFixed(3)).join(', '));
}

try {
  await page.goto(pathToFileURL(resolve(process.argv.slice(2).find(a=>!a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html')).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  // Eastbound in the new two-way aisle, rolling up beside the reserved bay.
  // (--launch: the town as it is sold, with only the streets round Vega & Vinnie's open; otherwise all of it)
  if (!LAUNCH) await visit('lot57', 880, 58, 1);
  await visit('stoppage', 745, 152, 1);
  if (!LAUNCH) await visit('studio', 632, null, 1);
  for (const r of results) {
    assert.equal(r.blackouts, 0, 'black curtain on local return');
    assert.equal(r.fades, 0, 'opacity fade across renderers');
    assert.equal(r.sizes, 0, 'stationary backing buffer was cleared');
    for (const side of [r.out,r.back]) {
      assert(side.traffic>0,'traffic disappeared during the handoff');
      assert.equal(side.held,0,'browser tick without a new visible render');
      assert.equal(side.repeated,0,'repeated image');
      assert.equal(side.covered,0,'overlay or loading card');
      assert(side.drive>=3 && side.walk>=3 && side.travel>10,'both cameras must move');
      assert(side.min>8,'low-contrast or blank image');
      assert(side.colourJump<36,'one-frame ground colour jump of '+side.colourJump.toFixed(1)+' on tick '+side.colourTick);
    }
    assert.equal(r.surfaces, 0, 'parked overlay');
  }
  for (const cam of ['hood', 'chase', 'free', 'cinematic']) {
    const actual = await page.evaluate(async name => {
      const g = window.__game;
      g.setCam(name);
      if (!g.arriveVenue() || !await g.drive()) throw Error('Park / Drive failed');
      return [g.cam, g.input.freeLook];
    }, cam);
    assert.deepEqual(actual, [cam, cam === 'free']);
  }
  // Check timing last so even a slow software renderer exercises each
  // return camera. Report all breaches together, without a software exemption.
  const scripts=results.flatMap(r=>[r.out.maxScript,r.back.maxScript]);
  const gaps=results.flatMap(r=>[r.out.maxGap,r.back.maxGap]);
  console.log('Main-thread script per tick (ms), taproom, bar and studio, out/back:', scripts.join(', '), '| raw display gap:', gaps.join(', '));
  assert(scripts.length===(LAUNCH?2:6) && scripts.every(ms=>ms<=250),
    'Each tick\'s frame callbacks must take <= 250 ms. Taproom, bar and studio, out/back: '+scripts.join(', '));
  assert(gaps.length===(LAUNCH?2:6) && gaps.every(gap=>gap>0 && gap<=250),
    'Each display gap must be positive and <= 250 ms. Taproom, bar and studio, out/back: '+gaps.join(', '));
} finally { await browser.close(); }
