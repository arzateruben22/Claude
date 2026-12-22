// Needs the on-foot build. Run npx vite build --config src/onfoot/vite.config.ts first.
import { chromium } from 'playwright';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gpuMemInit } from './gpu-mem.mjs';
import assert from 'node:assert/strict';
const [file='dist/onfoot/index.html', out='tests/out/schefller', units='low,ultra', views='sign,near,far', hours='12.5,16.645,20.75'] = process.argv.slice(2);
assert.ok(existsSync(file), 'Needs the on-foot build. Run npx vite build --config src/onfoot/vite.config.ts first.');
const cams = {
  sign:[39.25,1.8,-33,68,21,-108],
  near:[43,1.8,-44,-4,14.4,-91],
  // The far view is from the east end of the same planter. The extra side view
  // continues past Dupont to show the wing beyond the planter's field of view.
  far:[51.5,1.8,-45,6.3,16.5,-91],
  side:[80,1.8,-45.6,14.8,20.3,-91],
  lot:[20,1.7,30,-21,10,-91],
  ...JSON.parse(process.env.SCHEFLLER_CAMERAS || '{}')
};
const width=Number(process.env.WIDTH||390),height=width===390?844:width===393?852:720;
const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const browser=await chromium.launch({args}).catch(()=>chromium.launch({args,executablePath:'/opt/pw-browsers/chromium'}));
const errors=[];
mkdirSync(out,{recursive:true});
try {
 for(const q of units.split(',')){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:width===393?3:1,isMobile:width<500,hasTouch:width<500});
  page.setDefaultTimeout(600000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(gpuMemInit);
  await page.goto(pathToFileURL(resolve(file)).href+'?quality='+q+'&day=Sun&hour=12.5&hint=0');
  await page.waitForFunction(()=>window.__onfoot?.ready || window.__onfootError,null,{polling:350});
  assert.equal(await page.evaluate(()=>window.__onfootError??null),null);
  for(const hour of hours.split(',').map(Number)){
   await page.evaluate(h=>{let o=window.__onfoot;o.setClock('Sun',h);o.view('first');o.hint(false)},hour);
   for(const name of views.split(',')){
    const pose=cams[name];
    assert.ok(pose, 'Unknown view '+name);
    const first=await page.evaluate(([x,y,z,u,v,w])=>{
      const o=window.__onfoot,dx=x-u,dz=z-w,l=Math.hypot(dx,dz);
      o.go(x-5100+dx*14/l,z-8350+dz*14/l);
      o.camera([x-5100,y,z-8350,u-5100,v,w-8350]);return o.frames;
    },pose);
    await page.waitForFunction(f=>window.__onfoot.frames>=f+3,first);
    const label=name+'-'+q+'-'+hour;
    await page.screenshot({path:resolve(out,label+'.jpg'),quality:80});
    const stats=await page.evaluate(()=>{let s=window.__onfoot.stats(),m=window.__gpuMem.snap();return {q:s.quality,clock:window.__onfoot.clock().label,night:window.__onfoot.clock().night,calls:s.calls,tris:s.triangles??s.tris,tex:m.tex,total:m.total,peak:m.peak,lost:m.lost}});
    console.log(label,JSON.stringify(stats));assert.equal(stats.lost,0);assert.equal(stats.q,q);
   }
  }
  await page.close();
 }
 assert.deepEqual(errors,[]);
} finally {await browser.close()}
