// node tools/chad/comparison.mjs. Original source and locked camera in review.mjs.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const dir=resolve('tests/out/chad/fitted');
await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
const write=(file,png)=>writeFileSync(dir+'/'+file+'.png',Buffer.from(png,'base64'));
const join=(path,sources,vertical=false)=>execFileSync('magick',['-limit','thread','1',...sources.map(x=>x+'.png'),vertical?'-append':'+append',path+'.png'],{cwd:dir});
const errors=[];
try{
  const page=await browser.newPage();page.setDefaultTimeout(180000);
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,150))});
  const base=pathToFileURL(dir+'/index.html').href+'?capture=1&body=1&level=';
  for(const level of ['ultra','retro','mid','far']){
    await page.goto(base+level);
    await page.waitForFunction(()=>window.__chad&&window.__chadMaps===0);
    const row=[];
    for(const [view,angle] of [['front',0],['angle',.7],['side',Math.PI/2],['back',Math.PI],['head',0]]){
      const shot=await page.evaluate(([angle,head])=>window.__chad.frame(head?480:464,head?560:870,head,angle,0),[angle,view==='head']);
      const file=level+'-'+view;write(file,shot.png);if(view!=='head')row.push(file);
      console.log(file,shot.info.triangles);assert.deepEqual(errors,[]);
    }
    join(level,row);
  }
  join('Before-and-after',['../before/body','ultra'],true);
  join('Ultra-Retro',['ultra-angle','retro-angle']);
  join('Levels',['ultra-head','retro-head','mid-head','far-head']);
  await page.goto(base+'ultra&portrait=1');
  await page.waitForFunction(()=>window.__portrait&&window.__chadMaps===0);
  for(const [file,angle,shades] of [['designer',0,true],['no-frames',0,false],['three-quarter',-.44,true],['blue-eyes',-.44,false]]){
    write(file,await page.evaluate(([a,b])=>window.__portrait(a,b,'smirk',false),[angle,shades]));
    assert.deepEqual(errors,[]);
  }
  join('Matched-portraits',['designer','no-frames']);
}finally{await browser.close()}
