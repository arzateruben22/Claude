// node tools/motion/venue-cost.mjs [label] [original folder] [revised folder]
// Use Lot 57's own animation timer and camera. Build both the game and the
// standalone Lot 57 page in each folder before running. Software rendering
// cannot measure the device's GPU memory or the iPhone's actual frame rate.
import {chromium} from 'playwright';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';

const [tag='lot57-cost',base='tests/out/motion/frozen',revised='.']=process.argv.slice(2);
assert.match(tag,/^[a-z0-9-]+$/);
const out=resolve('tests/out/motion',tag);
mkdirSync(out);
const runs=[];
const save=()=>writeFileSync(out+'/measurement.json',JSON.stringify(runs,null,2)+'\n');
const digest=data=>createHash('sha256').update(data).digest('hex');
for(const root of [base,revised]){
  const site=resolve(root,'dist/onfoot/index.html'), game=readFileSync(resolve(root,'dist/top-speed-ultra.html'));
  const run={site:digest(readFileSync(site)),game:digest(game),bytes:game.length,gzip:gzipSync(game).length,
    rows:[],errors:[],done:false};
  runs.push(run);save();
  // A fresh process gives both pages an independent shader and heap cache.
  const browser=await chromium.launch({executablePath:process.env.MOTION_CHROME||undefined,
    args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-gpu-watchdog',
      '--enable-precise-memory-info','--js-flags=--expose-gc']});
  try {
    const page=await browser.newPage({viewport:{width:667,height:375},deviceScaleFactor:1,hasTouch:true,isMobile:true});
    page.on('pageerror',e=>run.errors.push(e.message));
    page.setDefaultTimeout(900000);
    await page.addInitScript(()=>{let n=99173;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)});
    await page.goto(pathToFileURL(site).href+'?quality=low&day=Sat&hour=21&hint=0');
    await page.waitForFunction(()=>window.__onfoot?.ready||window.__onfootError);
    run.entry=await page.evaluate(()=>{
      if(window.__onfootError)throw Error(window.__onfootError);
      const o=window.__onfoot;
      o.freeze(true);o.hint(false);o.setClock('Sat',21);
      const g=o.groups()[0];
      o.view('first');o.go(g.x+3,g.z+5);o.look(200,-4);
      o.stepFrames(24,1/30,null,25);
      return {camera:o.camera(),clock:o.clock()};
    });
    console.log(run.site,run.entry);
    for(let batch=0;batch<9;batch++){
      run.rows.push(...await page.evaluate(()=>{
        const o=window.__onfoot, rows=[];
        for(let i=0;i<10;i++){
          o.stepFrames(1,1/30,null,2);
          const {bodies,npcCalls,drawCalls,triangles,workers,workerErrors,crowdMs,crowdParts,quality}=o.stats();
          const {anim,animN,post,postN}=crowdParts;
          rows.push({bodies,npcCalls,drawCalls,triangles,workers,workerErrors,crowdMs,anim,animN,post,postN,quality});
        }
        return rows;
      }));
      save();
      console.log(run.rows.length,run.rows.at(-1).anim,'ms',run.rows.at(-1).bodies,'bodies');
      assert.deepEqual(run.errors,[]);
    }
    run.heap=await page.evaluate(()=>{globalThis.gc();return performance.memory.usedJSHeapSize});
    await page.screenshot({path:out+(root===base?'/before.png':'/after.png')});
    run.done=true;save();
  }finally{save();await browser.close()}
}
