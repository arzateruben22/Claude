// node tools/chad/walk.mjs [take] [--quarter | --poses | --cycle] [--chest]  60 Hz actor, simultaneous cameras.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const dir=resolve('tests/out/chad',process.argv[2]||'walk');
const poses=process.argv.includes('--poses'),cycle=process.argv.includes('--cycle');
const quarter=poses||cycle||process.argv.includes('--quarter'),chest=process.argv.includes('--chest');
const fps=cycle?60:quarter?24:30,frames=cycle?60:fps*12;
// Match the full film exactly at heel strike, support and toe-off. Jump
// through simulation ticks only. Avoid redrawing intervening poses.
// In cycle mode picture numbers correspond to the exact simulation ticks
// printed by stance.mjs. Show all 60 ticks at both normal and slow speed.
const keys=cycle?Array.from({length:frames},(_,i)=>464+i):poses?[0,20,44,84,119,130,154,178,188,190,192,194,197,227,251,286]:Array.from({length:frames},(_,i)=>i);
mkdirSync(dir,{recursive:true});await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();page.setDefaultTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,200))});
  await page.goto(pathToFileURL(dir+'/index.html').href+'?body=1&capture=1&walk=1'+(quarter?'&quarter=1':'')+(chest?'&chest=1':''));
  await page.waitForFunction(()=>window.__walk&&window.__chadMaps===0);
  const end=i=>i<0?0:cycle?keys[i]:Math.round((keys[i]+1)*60/fps);
  for(let i=0;i<keys.length;i+=6){
    const ticks=keys.slice(i,i+6).map((_,j)=>end(i+j)-end(i+j-1));
    const images=await page.evaluate(batch=>batch.map(count=>window.__walk(count)),ticks);
    assert.deepEqual(errors,[]);
    images.forEach((jpeg,j)=>writeFileSync(dir+'/'+String(keys[i+j]).padStart(4,'0')+'.jpg',Buffer.from(jpeg,'base64')));
    if(i%24===0)console.log(i);
  }
}finally{await browser.close()}
function encode(rate,name){
  execFileSync('ffmpeg',['-y','-loglevel','error','-threads','1','-filter_threads','1',
    '-framerate',String(rate),'-start_number',String(keys[0]),'-i',dir+'/%04d.jpg','-frames:v',String(frames),
    '-c:v','libx264','-threads','1','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',dir+'/'+name+'.mp4']);
}
if(cycle){
  encode(60,'Chad-sprint-cycle');
  encode(24,'Chad-sprint-slow');
}else if(!poses)encode(fps,quarter?'Chad-three-quarter':'Chad-walk-jog');
