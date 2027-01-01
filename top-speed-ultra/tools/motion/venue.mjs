// From top-speed-ultra: npx vite build --config src/onfoot/vite.sportsbar.config.ts
// node tools/motion/venue.mjs [tag] [seconds] [walk|still] [fps]
// Save actual canvas frames on the venue's fixed simulation clock. No UI,
// music, replacement camera, poses or composited figures in the recording.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const [tag='patio', duration='60', mode='still', rate='15'] = process.argv.slice(2);
const fps=Number(rate), seconds=Number(duration), walk=mode==='walk';
assert.match(tag,/^[a-z0-9-]+$/);
assert(['walk','still'].includes(mode)&&Number.isInteger(fps)&&fps>=10&&fps<=30&&seconds>0);
// A snapshot keeps capture independent of another production build's
// cleanup of dist. The take manifest includes the exact page hash.
const site=resolve(process.env.MOTION_VENUE_PAGE||'dist/sportsbar/sportsbar.html');
const dir=resolve('tests/out/motion',tag);
mkdirSync(dir,{recursive:true});
const meta={siteSHA256:createHash('sha256').update(readFileSync(site)).digest('hex'),mode,fps,seconds,frames:0};
const save = ()=>writeFileSync(dir+'/take.json',JSON.stringify(meta,null,2));
save();
const errors=[];
const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try {
  const page=await browser.newPage({viewport:{width:640,height:360},deviceScaleFactor:1,hasTouch:true,isMobile:true});
  page.setDefaultTimeout(600000);
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)});
  await page.addInitScript(()=>{ let seed=99173; Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296); });
  await page.goto(pathToFileURL(site).href+'?quality=low&day=Sat&hour=21&hint=0',{timeout:600000});
  console.log(new Date(),'Waiting for venue setup and shader warm-up');
  // Allow a cold software renderer to finish before starting the take.
  // No setup time contributes to the film or its simulation clock.
  await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError,undefined,{timeout:1800000});
  console.log(new Date(),'Venue ready');
  meta.camera=await page.evaluate(walk=>{
    if(window.__onfootError)throw Error(window.__onfootError);
    const o=window.__onfoot;
    o.freeze(true);o.hint(false);
    const spot=o.pose('patio');
    o.view(walk?'third':'first');
    // Give first person a moment to finish interpolating away from
    // the third-person pose. No input, transition or camera cut in take.
    o.stepFrames(walk?5:12,walk?1/30:1/12,null,13);
    return {pose:spot.pose,camera:o.camera(),clock:o.clock(),view:o.settings().view};
  },walk);
  console.log('camera',meta.camera);
  for(let i=0;i<Math.round(fps*seconds);i++) {
    const [rgba,cam]=await page.evaluate(({walk,fps,i})=>{
      const o=window.__onfoot;
      const stick=walk && i/fps<2.1 ? {x:0,y:.76} : null;
      // A picture needs the drawn frame only. Request no per-vertex
      // diagnostics in this call, as they are collected in the studio.
      o.stepFrames(1,1/fps,stick,2);
      return [document.getElementById('view').toDataURL('image/jpeg',.92).split(',')[1],o.camera()];
    },{walk,fps,i});
    const jpeg=Buffer.from(rgba,'base64');
    assert(jpeg.length>2500,'Possible blank frame');
    writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',jpeg);
    assert.deepEqual(errors,[]);
    if(!walk) {
      const base=meta.camera.camera;
      const displacement=Math.hypot(cam.p.x-base.p.x,cam.p.z-base.p.z,cam.y-base.y);
      meta.maxDrift=Math.max(meta.maxDrift??0,displacement);
    }
    meta.frames++;
    if(i%fps===0){save();console.log(i/fps,'seconds',jpeg.length,'bytes')}
  }
  // Full stats run extra render passes. Read those only after all
  // pictures have been saved, and report the last frame as one sample.
  meta.last=await page.evaluate(()=>{
    const o=window.__onfoot;
    const {quality,view,calls,triangles,textures,geometries,programs,simMs}=o.stats();
    return {quality,view,calls,triangles,textures,geometries,programs,simMs};
  });
  save();
  if(!walk)assert(meta.maxDrift<.01,'Standing camera moved by '+meta.maxDrift+' m');
  execFileSync('ffmpeg',['-loglevel','error','-y','-threads','1','-filter_threads','1','-framerate',rate,'-i',dir+'/%04d.jpg',
    '-frames:v',String(meta.frames),'-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-pix_fmt','yuv420p',
    '-c:v','libx264','-threads','1','-crf','18','-preset','veryfast','-movflags','+faststart','-an',dir+'/film.mp4']);
} finally { await browser.close() }
