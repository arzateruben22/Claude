// Optional matched checkpoint. Supply both frozen builds: node tests/online-solo.mjs before.html after.html
// The regular phone budget samples at a wall-clock time, so the tile count may differ.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {gpuMemInit} from './gpu-mem.mjs';

const files=process.argv.slice(2);
assert.equal(files.length,2,'Supply the two frozen games');
assert(readFileSync(files[0]).equals(readFileSync(files[1])),'The test branch changed the shipping artifact');
const opts={headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']};
const browser=await chromium.launch(opts).catch(()=>chromium.launch({...opts,executablePath:'/opt/pw-browsers/chromium'}));
async function sample(file) {
  const page=await browser.newPage({viewport:{width:393,height:852},hasTouch:true,isMobile:true,deviceScaleFactor:3});
  page.setDefaultTimeout(900000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('websocket',()=>errors.push('Unexpected socket'));
  await page.addInitScript(gpuMemInit);
  await page.addInitScript(()=>{
    let seed=913;
    Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    localStorage.setItem('tsu.settings',JSON.stringify({v:9,quality:'low',style:'retro',adaptive:false,qualityChosen:true,
      density:'moderate',start:'I-405 North',time:'day',weather:'clear'}));
    localStorage.setItem('tsu.bench',JSON.stringify({v:1,quality:'low',scale:1,target:60,skipped:true,rounds:[]}));
  });
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(()=>window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(()=>window.__game.hold(true));
  await page.getByRole('radio',{name:/Free Drive/}).evaluate(el=>el.click());
  const online=page.locator('.mp-net .soon');
  assert.equal(await online.getAttribute('aria-disabled'),'true');
  assert.equal(await online.getAttribute('aria-pressed'),'false');
  assert.match(await online.getAttribute('title'),/online.*coming soon/i);
  await page.getByRole('radio',{name:/Pursuit/}).evaluate(el=>el.click());
  assert.equal(await page.locator('.mp-net').count(),0);
  await page.getByRole('button',{name:/^Start (run|pursuit)$/}).evaluate(el=>el.click());
  await page.waitForFunction(()=>!window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  const sample=await page.evaluate(async()=>{
    const g=window.__game;
    g.hold(true);
    await g.warmIdle();
    g.skipIntro();
    g.traffic.reseed(7);
    g.fastForward(1,{},45);
    g.stream(300);
    window.__gpuMem.resetPeak();
    // Start the measured clock after both the warm-up and the tile build.
    // The first delta otherwise includes their variable wall time, even
    // with byte-identical builds. Each run must advance 48 physics ticks.
    const start=g.frames, time=Math.ceil(performance.now());
    g.last=g.lastDrawn=time;
    g.acc=0;
    let ticks=0;
    const simulate=g.simulate;
    g.simulate=function(dt){ ticks++; return simulate.call(this,dt); };
    for(let i=1;i<=12;i++) {
      g.frame(time+i*1000/30);
      g.hold(true);
    }
    g.simulate=simulate;
    const gpu=window.__gpuMem.snap(),r=g.renderer.info;
    return {frames:g.frames-start,ticks,mode:g.mode,path:g.path.id,s:g.phys.s,traffic:g.traffic.cars.length,
      peak:gpu.peakBytes,bytes:gpu.bytes,lost:gpu.lost,geometries:r.memory.geometries,textures:r.memory.textures,
      calls:r.render.calls,triangles:r.render.triangles};
  });
  console.log(sample);
  assert.deepEqual(errors,[]);
  assert.equal(sample.lost,0);
  assert.equal(sample.frames,12);
  assert.equal(sample.ticks,48);
  // settings.ts uses the stable save id 'survival' for Pursuit.
  assert(sample.traffic>0 && sample.bytes>0 && sample.mode==='survival');
  await page.close();
  return sample;
}
try {
  const a=await sample(files[0]),b=await sample(files[1]);
  assert.deepEqual(b,a);
  console.log('PASS exact artifact and matched Pursuit checkpoint');
} finally {await browser.close()}
