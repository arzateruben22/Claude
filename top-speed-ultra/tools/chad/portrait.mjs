// Real mesh, no retouching. Long lens to judge eyebrows, stubble and comb direction.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const set=process.argv[2]||'look-01';
const cover=process.argv.includes('--cover');
const sculpt=process.argv.includes('--sculpt');
const dir=resolve('tests/out/chad',set);
mkdirSync(dir,{recursive:true});await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();page.setDefaultTimeout(180000);
  const errors=[];
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,600))});
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,200))});
  await page.goto(pathToFileURL(dir+'/index.html').href+'?body=1&capture=1&portrait=1'+(sculpt?'&sculpt-light=1':cover?'&cover=1':''));
  await page.waitForFunction(()=>window.__portrait&&window.__chadMaps===0);
  for(const [title,...shot] of sculpt?[
    ['side',1.55,false,'smirk',false],['three-quarter',.64,false,'smirk',false],
    ['straight',0,false,'smirk',false],['acetate',.45,true,'smirk',false],
  ]:[
    ['ink',0,false,'smirk',false,true,true],['ink-frames',0,true,'smirk',false,true,true],
    ['rooftop',0,false,'smirk',false,true],['rooftop-frames',0,true,'smirk',false,true],
    ['designer',0,true,'smirk',false],['no-frames',0,false,'smirk',false],
    ['chad',-.44,true,'smirk',false],['clear',-.44,false,'smirk',false],['eyes',0,false,'calm',true],
    ['front',0,true,'calm',true],['profile',-.98,true,'calm',true],['laugh',.36,false,'laugh',true]
  ]){
    if(cover&&!title.startsWith('ink'))continue;
    if(process.argv.includes('--ink')&&!title.startsWith('ink'))continue;
    if(process.argv.includes('--sunset')&&!title.startsWith('rooftop'))continue;
    const png=await page.evaluate(input=>window.__portrait(...input),shot);
    assert.deepEqual(errors,[]);writeFileSync(dir+'/'+(cover?title.replace('ink','cover'):title)+'.png',Buffer.from(png,'base64'));
    console.log(cover?title.replace('ink','cover'):title);
  }
}finally{await browser.close()}
