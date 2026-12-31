// node tools/chad/walk.mjs [take] [--quarter]  60 Hz actor, simultaneous cameras.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const dir=resolve('tests/out/chad',process.argv[2]||'walk');
const quarter=process.argv.includes('--quarter'),fps=quarter?24:30,frames=fps*12;
mkdirSync(dir,{recursive:true});await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();page.setDefaultTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,200))});
  await page.goto(pathToFileURL(dir+'/index.html').href+'?body=1&capture=1&walk=1'+(quarter?'&quarter=1':''));
  await page.waitForFunction(()=>window.__walk&&window.__chadMaps===0);
  for(let i=0;i<frames;i+=6){
    const images=await page.evaluate(([i,fps])=>{
      const tick=k=>Math.round(k*60/fps);
      return Array.from({length:6},(_,j)=>window.__walk(tick(i+j+1)-tick(i+j)));
    },[i,fps]);
    assert.deepEqual(errors,[]);
    images.forEach((jpeg,j)=>writeFileSync(dir+'/'+String(i+j).padStart(4,'0')+'.jpg',Buffer.from(jpeg,'base64')));
    if(i%24===0)console.log(i);
  }
}finally{await browser.close()}
execFileSync('ffmpeg',['-y','-loglevel','error','-threads','1','-filter_threads','1','-framerate',String(fps),'-i',dir+'/%04d.jpg','-frames:v',String(frames),'-c:v','libx264','-threads','1','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',dir+(quarter?'/Chad-three-quarter.mp4':'/Chad-walk-jog.mp4')]);
