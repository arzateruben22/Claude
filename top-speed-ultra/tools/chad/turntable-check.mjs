// Exercise the actual bundled review page by touch in both orientations.
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const root=resolve(process.argv[2] || 'tests/out/chad/turntable');
mkdirSync(root,{recursive:true});
await studio(root,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const ctx=await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const page=await ctx.newPage(),errors=[],seen=[];
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>{console.error(String(e).slice(0,300));errors.push(String(e))});
  page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,260));errors.push(m.text())}});
  await page.goto(pathToFileURL(root+'/index.html').href);
  await page.waitForFunction(()=>window.__turntable&&window.__chadMaps===0);
  const shot=async name=>{
    await page.waitForFunction(()=>window.__chadMaps===0);
    const metric=await page.evaluate(()=>({width:innerWidth,height:innerHeight,info:document.querySelector('small').textContent,
      canvas:document.querySelector('canvas').getBoundingClientRect().toJSON(),overflow:document.documentElement.scrollWidth-innerWidth}));
    assert(metric.canvas.height>130&&metric.overflow<2);assert.deepEqual(errors,[]);
    console.log(name,metric.info);seen.push({name,...metric});
    await page.screenshot({path:root+'/'+name+'.png',timeout:180000});
    writeFileSync(root+'/review.json',JSON.stringify(seen,null,1));
  };
  const tap=async name=>{await page.getByRole('button',{name,exact:true}).tap();await page.waitForTimeout(320)};
  await shot('stand');
  for(const m of ['Walk','Jog','Run','Wave','Talk','Sit']){
    await tap(m);await page.waitForTimeout(600);await shot(m.toLowerCase());
  }
  await tap('Idle');await tap('Ultra');
  await tap('Glasses');await shot('bare-body');await tap('Glasses');await tap('Face');await shot('face');
  await tap('Glasses');await tap('calm');await shot('smirk');
  await tap('smirk');await shot('laugh');
  await tap('Mouth · rest');await shot('mbp');
  await tap('Retro');await shot('retro');
  await page.setViewportSize({width:844,height:390});
  for(const m of ['Mid','Far','Ultra']){await tap(m);await shot('wide-'+m.toLowerCase())}
  for(const m of ['Walk','Jog','Run']){
    await tap(m);await shot('wide-'+m.toLowerCase());
  }
  await page.goto(pathToFileURL(root+'/index.html').href+'?capture=1&body=1&match=1');
  await page.waitForFunction(()=>window.__chad&&window.__chadMaps===0);
  const shotA=await page.evaluate(()=>window.__chad.frame(480,560,true,0,0));
  assert.equal(shotA.info.distance,.4*3.36);
  writeFileSync(root+'/head-match.png',Buffer.from(shotA.png,'base64'));
  execFileSync('magick',['-limit','thread','1','../before/head-front.png','head-match.png','+append','Head-comparison.png'],{cwd:root});
  assert.deepEqual(errors,[]);
}finally{await browser.close()}
