// node tests/anaheim-park.mjs [frozen/top-speed-ultra.html]
// Free Drive on the local streets. Capture every tick from Get out to the first walking frame and back.
// Run again with --wide for the desktop strip. --staged also records
// the approach, lets the scene warm while parked, and walks inside.
import {guardJourney} from './one-drive-guard.mjs';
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
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: wide ? { width: 1440, height: 810 } : { width: 375, height: 780 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(1200000);
const errors = [];
const results = [];
page.on('pageerror', e => errors.push(e.message));
await page.addInitScript(({quality,style}) => {
  window.expected={quality,style};
  // Observe every browser tick in both directions, including ticks on which
  // neither renderer drew. Read WebGL pixels inside the presenting callback.
  const raf = requestAnimationFrame.bind(window);
  window.__cbt = []; window.__gl = []; Error.stackTraceLimit = 40;
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) {
    const P = C.prototype, src = new WeakMap(), names = new WeakMap();
    const defs = new WeakMap(), pdefs = new WeakMap();
    const ss = P.shaderSource; P.shaderSource = function (sh, s) { src.set(sh, (/#define SHADER_NAME (.*)/.exec(s) || [])[1] || (/#define SHADER_TYPE (.*)/.exec(s) || [])[1] || '?'); defs.set(sh, [...s.matchAll(/#define (DOUBLE_SIDED|FLIP_SIDED|USE_INSTANCING|USE_SKINNING|USE_MAP|USE_ALPHAMAP|USE_ALPHATEST|USE_ENVMAP|ENVMAP_TYPE_\w+|USE_SHADOWMAP|TONE_MAPPING|USE_FOG)/g)].map(m => m[1]).join(',') + '|' + [...s.matchAll(/uniform \w+ (\w+)/g)].slice(-4).map(m => m[1]).join(',')); return ss.call(this, sh, s); };
    const at = P.attachShader; P.attachShader = function (p, sh) { if (!names.has(p)) names.set(p, src.get(sh)); pdefs.set(p, (pdefs.get(p) || '') + ' ' + defs.get(sh)); return at.call(this, p, sh); };
    const who = gl => gl.canvas.id || (gl.canvas.closest?.('#onfoot-host') ? 'foot' : 'game');
    // a link outside the parked wait: note the colours and scalars set next and the first draw after it (which object it was)
    let late = null;
    const lk = P.linkProgram; P.linkProgram = function (p) { const ph = window.__game?.venue?.()?.phase ?? null, e = { op: 'link', t: performance.now(), cv: who(this), name: names.get(p), def: pdefs.get(p), ph }; if (ph && ph !== 'parked') { e.set = []; late = e; } window.__gl.push(e); return lk.call(this, p); };
    for (const fn of ['uniform3f', 'uniform1f']) { const o = P[fn]; P[fn] = function (...a) { if (late && late.set.length < 24) late.set.push(a.slice(1).map((v) => +(+v).toFixed(3)).join(' ')); return o.apply(this, a); }; }
    for (const fn of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = P[fn]; P[fn] = function (...a) { if (late) { late.draw = fn + ' ' + a.join(' '); late = null; } return o.apply(this, a); }; }
    const dp = P.deleteProgram; P.deleteProgram = function (p) { const ph = window.__game?.venue?.()?.phase ?? null; if (ph && ph !== 'parked') window.__gl.push({ op: 'delete', t: performance.now(), cv: who(this), name: names.get(p), ph, stack: (new Error().stack || '').split('\n').slice(2, 40).map(l => l.trim().replace(/\(.*\//, '(')).join(' < ') }); return dp.call(this, p); };
    const ge = P.getExtension; P.getExtension = function (n) { const x = ge.call(this, n); if (n === 'WEBGL_lose_context' && x && !x.__w) { const gl = this, lc = x.loseContext.bind(x); x.__w = 1; x.loseContext = () => { const t0 = performance.now(); gl.finish(); const t1 = performance.now(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const t2 = performance.now(); lc(); const t3 = performance.now(); window.__gl.push({ op: 'lose', t: t0, finish: t1 - t0, drain: t2 - t1, lose: t3 - t2, cv: who(gl), ph: window.__game?.venue?.()?.phase ?? null }); }; } return x; };
    // texture uploads over 2 ms: size, source kind, level, and which phase (texSubImage2D with a canvas or image
    // source converts on the main thread)
    for (const fn of ['texSubImage2D', 'texImage2D', 'texSubImage3D', 'compressedTexSubImage2D', 'generateMipmap']) {
      const orig = P[fn]; if (!orig) continue;
      P[fn] = function (...a) { const t0 = performance.now(); const r = orig.apply(this, a); const ms = performance.now() - t0;
        if (ms > 2) { const src = a[a.length - 1], big = a.find((v) => v && typeof v === 'object');
          window.__gl.push({ op: 'tex', fn, t: t0, ms, cv: who(this), ph: window.__game?.venue?.()?.phase ?? null, level: a[1],
            w: big?.width ?? (fn === 'texSubImage2D' && typeof a[4] === 'number' ? a[4] : null), h: big?.height ?? (fn === 'texSubImage2D' && typeof a[5] === 'number' ? a[5] : null),
            src: big ? big.constructor.name : typeof src, bytes: big?.byteLength ?? null, internal: a[2], format: a.find((v, i) => i > 3 && typeof v === 'number' && v > 6000) }); }
        return r; };
    }
    const il = P.getProgramInfoLog; P.getProgramInfoLog = function (p) { const t0 = performance.now(); const r = il.call(this, p); const ms = performance.now() - t0; if (ms > 2) window.__gl.push({ op: 'wait', t: t0, ms, cv: who(this), name: names.get(p), ph: window.__game?.venue?.()?.phase ?? null }); return r; };
  }
  window.requestAnimationFrame = cb => raf(t => {
    const g = window.__game, a = g?.frames, b = window.__onfoot?.frames;
    const c0 = performance.now();
    cb(t);
    const c1 = performance.now();
    const ph = g?.venue?.()?.phase ?? null;
    if (ph === 'leaving' || ph === 'returning') window.__cbt.push({ t, start: c0 - t, cb: c1 - c0, ph, drewGame: g.frames !== a, drewFoot: (window.__onfoot?.frames ?? 0) !== (b ?? 0), name: cb.name || '' });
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
    const r0 = performance.now();
    ctx.drawImage(canvas,0,0,w,h);
    const px = ctx.getImageData(0,0,w,h);
    const last = window.__cbt.at(-1); if (last && last.t === t) last.read = (last.read ?? 0) + performance.now() - r0;
    frame.kind=live?'walk':'drive';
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
    frame.liveTraffic=g.traffic.cars.length;
  });
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality,style, adaptive: false, qualityChosen: true,
    start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
},{quality,style});

const PROF = process.env.PROF_DIR;
let cdp = null;
// GPU_TRACE=1 also records a Chrome trace of the GPU process (ANGLE and the command decoder) for the step out and
// back: what the software GPU does between two callbacks, which the page's own CPU profile cannot see.
const GPU = !!process.env.GPU_TRACE && !!PROF;
async function profStart() {
  if (!PROF) return;
  cdp ??= await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start');
  if (GPU) await browser.startTracing(page, { categories: ['toplevel', 'blink', 'cc', 'ipc', 'mojom', 'skia', 'gpu', 'gpu.angle', 'viz', 'disabled-by-default-gpu.angle', 'disabled-by-default-gpu.service', 'disabled-by-default-gpu.decoder', 'disabled-by-default-gpu_decoder'] });
}
async function profStop(name) {
  if (!PROF) return;
  const { profile } = await cdp.send('Profiler.stop'); writeFileSync(resolve(PROF, name + '.cpuprofile'), JSON.stringify(profile));
  if (GPU) writeFileSync(resolve(PROF, name + '.trace.json'), await browser.stopTracing());
}
async function visit(id, link, s, lane) {
  console.log('Visiting', id);
  const file = name => resolve(out, id + '-' + name + '.jpg');
  if (staged) {
    const approach=await page.evaluate(async ({id,link})=>{
      const g=window.__game;
      await g.warmIdle();
      g.setCam('cockpit'); g.camBlend=1;
      g.traffic.reseed(7);
      const road=g.city.graph.links[link].path();
      g.placeCar(road,id==='lot57' ? 12 : 119,1,5);
      g.stream(300);
      const destination=g.venues[id==='lot57'?0:1];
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
  await page.evaluate(async ({ link, s, lane }) => {
    const g = window.__game;
    await g.warmIdle();
    if (!g.inAnaheim || g.mode !== 'free' || g.settings.quality !== window.expected.quality || g.settings.style !== window.expected.style) throw Error('Expected Free Drive in Anaheim with requested preset and style');
    g.setCam('cockpit');
    g.camBlend = 1;
    g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[link].path(), s, lane, 3);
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
      window.parkCheck.before = pose();
      window.parkCheck.parkTime=g.city.time;
      window.parkCheck.neighbors=g.traffic.cars.map(c=>[c,c.x,c.z]);
      document.removeEventListener('click', capture, true);
    }, true);
    if (!g.localVenue()) throw Error('Approach outside the venue prompt');
    if (link===880 && (Math.abs(g.phys.x+5102.95)>1 || Math.abs(g.phys.z+8321.17)>1))
      throw Error('Approach missed the reserved bay');
    for (let i = 0; i < 40 && g.phys.vx > 1; i++) g.fastForward(.05, { brake: 1 });
    g.input.clear();
  }, { link, s, lane });
  await page.evaluate(guardJourney);
  await page.tap('.venue-prompt:not(.street-prompt)');
  await page.waitForSelector('.venue-park .getout');
  console.log('Parked',id,quality,wide?1440:375);
  // (2026-12-15) the walk is built ahead while parked (Game.stageVenue): --staged waits on the parked screen as a
  // player does, so Get out takes the built-ahead path; without it Get out comes at once and builds at the door
  if (staged) await page.waitForFunction(() => window.__onfoot, null, { timeout: 600000 }).then(() => Promise.all([
    page.waitForTimeout(3000),
    page.evaluate(async () => { for (let i = 0; i < 180; i++) await new Promise(requestAnimationFrame); }),
  ]));
  await profStart();
  const parked = await page.evaluate(async () => {
    const g = window.__game, t = window.parkCheck, n = g.frames;
    while (g.frames === n) await new Promise(requestAnimationFrame);
    const elapsed=g.city.time-t.parkTime;
    const moved=t.neighbors.filter(([c,x,z])=>g.traffic.cars.includes(c)&&Math.hypot(c.x-x,c.z-z)>.001).length;
    if(!(elapsed>0&&moved>0))throw Error('Park froze the street: '+JSON.stringify({elapsed,moved,count:g.traffic.cars.length}));
    const image = t.cv.toDataURL('image/jpeg', .8);
    const state = { image, id: g.venue().id, phase: g.venue().phase, before: t.before, stopped: t.pose(), speed: g.phys.vx };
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
    t.film={w,h,ctx,parked,out:[],back:[]};
    t.curtain = new MutationObserver(records => {
      for (const r of records) for (const node of r.addedNodes)
        if (node.nodeType===1 && node.hasAttribute('data-arrival')) audit.surfaces++;
    });
    t.curtain.observe(document.body,{childList:true});
    document.querySelector('.venue-park .getout').click();
    // While the venue warms, a CSS resize must not clear the buffer.
    const width=g.applied.w;
    g.applied.w=0;
    window.dispatchEvent(new Event('resize'));
    if(g.applied.w!==0) throw Error('Driving buffer reallocated during the crossing');
    g.applied.w=width;
    return state;
  });
  writeFileSync(file('parked'), Buffer.from(parked.image.split(',')[1], 'base64'));
  assert.equal(parked.id, id);
  assert.equal(parked.phase, 'parked');
  assert.equal(parked.speed, 0);
  assert.deepEqual(parked.stopped, parked.before);
  await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase !== 'leaving');
  await profStop(id + '-out');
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
      const goal=desk ? o.counters().find(c=>c.id==='bar').stand : o.startAt().door;
      if (!o.tap(goal.x,goal.z)) throw Error('No walk from the street to '+id);
      o.sim(120,true,true);
      const q=o.pos();
      if (desk) o.look(90,-8);
      return {metres:Math.hypot(p.x-q.x,p.z-q.z),left:Math.hypot(goal.x-q.x,goal.z-q.z),indoors:q.indoors,frames:o.frames};
    },id);
    console.log('Door',id,walk);
    assert(walk.metres>5 && (id==='stoppage' ? walk.indoors : walk.left<2),JSON.stringify(walk));
    await page.waitForFunction(n=>window.__onfoot.frames>n,walk.frames);
    await page.screenshot({type:'jpeg',quality:80,path:file('door')});
  }
  if (!ready.nearCar || staged) {
    await page.tap('#onfoot-host #car');
    await page.waitForFunction(() => window.__onfoot.pos().moving || window.__onfoot.actions().includes('Drive'));
    await page.evaluate(() => window.__onfoot.sim(90, true, true));
  }
  await profStart();
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await page.waitForFunction(n => {
    const g = window.__game, veil = document.querySelector('[data-veil]');
    return !g.venue() && !window.__onfoot && !document.querySelector('#onfoot-host') && g.frames >= n + 2 &&
      (!veil || Number(getComputedStyle(veil).opacity) === 0);
  }, ready.frames);
  await profStop(id + '-back');
  if (PROF) writeFileSync(resolve(PROF, id + '-ticks.json'), JSON.stringify(await page.evaluate(() => { const r = window.__cbt; window.__cbt = []; return r; })));
  if (PROF) writeFileSync(resolve(PROF, id + '-gl.json'), JSON.stringify(await page.evaluate(() => { const r = window.__gl; window.__gl = []; return r; })));
  const resumed = await page.evaluate(() => {
    const g = window.__game, t = window.parkCheck, rect = t.cv.getBoundingClientRect();
    if (t.cv !== g.renderer.domElement || t.cv.parentElement !== t.parent || rect.width < 370 || rect.height < 760 ||
        !g.inAnaheim || g.cam !== 'cockpit' || !g.raf || g.renderer.getContext().isContextLost()) throw Error('Cockpit not restored');
    t.observer.disconnect(); t.sizes.disconnect(); t.curtain.disconnect();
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
        if(last && !d)repeated++;
        travel+=d/(3*w*h);last=px;
      }
      const maxGap=frames.reduce((max,f,i)=>i?Math.max(max,f.t-frames[i-1].t):0,0);
      return {maxGap,traffic:Math.min(...frames.map(f=>f.liveTraffic??0)),n:frames.length,drive:frames.filter(f=>f.kind==='drive').length,walk:frames.filter(f=>f.kind==='walk').length,held,repeated,covered,min:+min.toFixed(2),travel:+travel.toFixed(1)};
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
  console.log('PASS', id, 'park in place, walk and Drive at', resumed.pose.map(n => n.toFixed(3)).join(', '));
}

try {
  await page.goto(pathToFileURL(resolve(process.argv.slice(2).find(a=>!a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html')).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  // Eastbound in the new two-way aisle, rolling up beside the reserved bay.
  if (process.env.VISITS !== 'stoppage') await visit('lot57', 880, 58, 1);
  if (process.env.VISITS !== 'lot57') await visit('stoppage', 745, 152, 1);
  if (process.env.VISITS) { console.log('GAPS', JSON.stringify(results.map(r=>[r.out.maxGap,r.back.maxGap]))); process.exit(0); }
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
  const gaps=results.flatMap(r=>[r.out.maxGap,r.back.maxGap]);
  assert(gaps.length===4 && gaps.every(gap=>gap>0 && gap<=250),
    'Each display gap must be positive and <= 250 ms. Taproom and bar, out/back: '+gaps.join(', '));
} finally { await browser.close(); }
