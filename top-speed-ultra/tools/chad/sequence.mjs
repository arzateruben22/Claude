// node tools/chad/sequence.mjs [take] [--proof|--contacts|--jacket]  Game driver, game car & door on a review set.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const dir=resolve('tests/out/chad',process.argv[2]||'sequence'),proof=process.argv.includes('--proof');
const count=600;
const jacket=process.argv.includes('--jacket'),inspect=jacket||process.argv.includes('--contacts');
const frames=new Set(jacket?[67,71,75,77,79,83,86,94]:
  [17,20,23,25,27,28,29,31,34,39,67,71,75,77,79,83,86,94,153,414,431,460,473,504]);
mkdirSync(dir,{recursive:true});await studio(dir,false,'sequence.ts');
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();page.setDefaultTimeout(180000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,240))});
  await page.goto(pathToFileURL(dir+'/index.html').href);
  await page.waitForFunction(()=>window.__sequence&&window.__chadMaps===0);
  for(let i=0;i<count;i++){
    if(inspect?!frames.has(i):proof&&i%10)continue;
    const jpeg=await page.evaluate(i=>window.__sequence(i),i);
    assert.deepEqual(errors,[]);
    writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(jpeg,'base64'));
    if(i%20===0)console.log(i/20);
  }
}finally{await browser.close()}
if(!proof&&!inspect)execFileSync('ffmpeg',['-y','-loglevel','error','-threads','1','-filter_threads','1','-framerate','20','-i',dir+'/%04d.jpg','-frames:v',String(count),'-c:v','libx264','-threads','1','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',dir+'/Chad-30s.mp4']);
