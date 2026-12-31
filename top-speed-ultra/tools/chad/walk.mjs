// node tools/chad/walk.mjs [take]  60 Hz actor, simultaneous front/side views.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const dir=resolve('tests/out/chad',process.argv[2]||'walk');
mkdirSync(dir,{recursive:true});await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();page.setDefaultTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,200))});
  await page.goto(pathToFileURL(dir+'/index.html').href+'?body=1&capture=1&walk=1');
  await page.waitForFunction(()=>window.__walk&&window.__chadMaps===0);
  for(let i=0;i<180;i++){
    const jpeg=await page.evaluate(()=>window.__walk());
    assert.deepEqual(errors,[]);writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(jpeg,'base64'));
    if(i%10===0)console.log(i);
  }
}finally{await browser.close()}
execFileSync('ffmpeg',['-y','-loglevel','error','-threads','1','-filter_threads','1','-framerate','20','-i',dir+'/%04d.jpg','-frames:v','180','-c:v','libx264','-threads','2','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',dir+'/Chad-walk-jog.mp4']);
