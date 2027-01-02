// node tools/chad/angles.mjs face57/C
// Two camera lenses, one copy of the studio. Include the crown and nape
// to catch ends that briefly emerge between the longer swept locks.
import {chromium} from 'playwright';
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {studio} from './build.mjs';

const dir=resolve('tests/out/chad',process.argv[2]||'angles');
await studio(dir,false);
const browser=await chromium.launch({executablePath:process.env.CHAD_CHROME||undefined,
  args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog']});
try{
  const page=await browser.newPage(),errors=[];
  page.setDefaultTimeout(180000);
  page.on('pageerror',e=>errors.push(e.message));
  const url=pathToFileURL(resolve(dir,'index.html')).href+'?body=1&capture=1';
  const save=(name,png)=>{
    assert.deepEqual(errors,[]);
    assert(png.length>10000,'Empty frame '+name);
    writeFileSync(resolve(dir,name+'.png'),Buffer.from(png,'base64'));
    console.log(name);
  };
  await page.goto(url+'&portrait=1&level-camera=1');
  await page.waitForFunction(()=>window.__portrait&&window.__chad&&window.__chadMaps===0);
  for(const [name,angle,shades=false,sun=false,ink=false] of [
    ['level',0],['edge',-1.01,false,true],['twist',.45,false,true],['side',1.55],
    ['turn',-.68],['sun',0,false,true],['dark',0,true,true],['ink',.135,false,true,true],
    ['profile',-1.51],['rear',2.35],['back',3.14159],['frames',-.36,true]
  ]){
    save(name,await page.evaluate(a=>window.__portrait(...a),[angle,shades,'smirk',false,sun,ink]));
  }
  await page.goto(url);
  await page.waitForFunction(()=>window.__chad&&window.__chadMaps===0);
  for(const [name,yaw,tilt] of [['top',0,1.17],['part',-.81,.68],['nape',2.73,.53],['low',1.18,-.22]]){
    save(name,await page.evaluate(([a,t])=>window.__chad.frame(700,810,true,a,t).png,[yaw,tilt]));
  }
}finally{await browser.close()}
