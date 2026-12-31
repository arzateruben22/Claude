// node tools/chad/outfit-check.mjs [output-folder]
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFileSync} from 'node:fs';
import {studio} from './build.mjs';
import assert from 'node:assert/strict';
const dir=resolve(process.argv[2]??'tests/out/chad/fits');
await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage();page.setDefaultTimeout(300000);
  const errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.log(String(e).slice(0,240))});
  await page.goto(pathToFileURL(dir+'/index.html').href+'?body=1&capture=1&wardrobe=1');
  await page.waitForFunction(()=>window.__looks&&window.__chadMaps===0);
  const looks=await page.evaluate(()=>window.__looks);
  let i=0;
  for(const id of looks){
    i++;
    for(const q of ['ultra','retro']){
      const {png,count}=await page.evaluate(([id,q])=>window.__fit(id,q),[id,q]);
      assert.deepEqual(errors,[]);assert(count.calls===(q==='ultra'?4:2));
      writeFileSync(dir+'/'+String(i).padStart(2,'0')+'-'+q+'.png',Buffer.from(png,'base64'));
      console.log(i,id,q,count.triangles);
    }
  }
}finally{await browser.close()}
