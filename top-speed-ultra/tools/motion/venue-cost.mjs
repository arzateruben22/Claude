// node tools/motion/venue-cost.mjs [label] [original folder] [revised folder]
// Set MOTION_TRACE=1 for a separate diagnostic pass. V8 tracing can slow
// down simulation. Do not substitute these timings for the untraced tests.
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
    const trace=process.env.MOTION_TRACE==='1';
    const packets=[];
    const session=trace?await page.context().newCDPSession(page):null;
    if(session){
      session.on('Tracing.dataCollected',({value})=>{
        for (const {pid,tid,name,ts,dur,tdur} of value) {
          if(name.startsWith('lot-') || dur>=500)
            packets.push({pid,tid,name,ts,dur,tdur});
        }
      });
      await session.send('Tracing.start',{categories:'blink.user_timing,v8,devtools.timeline,disabled-by-default-v8.gc'});
    }
    for(let batch=0;batch<9;batch++){
      run.rows.push(...await page.evaluate(({trace,batch})=>{
        const o=window.__onfoot, rows=[];
        for(let i=0;i<10;i++){
          if(trace)performance.mark('lot-start-'+(10*batch+i+1));
          o.stepFrames(1,1/30,null,2);
          if(trace)performance.mark('lot-end-'+(10*batch+i+1));
          const {bodies,npcCalls,drawCalls,triangles,workers,workerErrors,crowdMs,crowdParts,quality}=o.stats();
          const {anim,animN,post,postN}=crowdParts;
          rows.push({bodies,npcCalls,drawCalls,triangles,workers,workerErrors,crowdMs,anim,animN,post,postN,quality});
        }
        return rows;
      },{trace,batch}));
      save();
      console.log(run.rows.length,run.rows.at(-1).anim,'ms',run.rows.at(-1).bodies,'bodies');
      assert.deepEqual(run.errors,[]);
    }
    if(session){
      const ended=new Promise(resolve=>session.once('Tracing.tracingComplete',resolve));
      await session.send('Tracing.end');
      await ended;
      const marks=new Map(packets.filter(e=>e.name.startsWith('lot-')).map(e=>[e.name,e]));
      const summary=run.rows.map(({anim,animN,crowdMs},i)=>{
        const {pid,tid,ts}=marks.get('lot-start-'+(i+1)),end=marks.get('lot-end-'+(i+1)).ts;
        const events=packets.filter(e=>e.pid===pid && e.tid===tid && e.ts>=ts && e.ts+e.dur<=end)
          .map(({name,ts:at,dur,tdur})=>({name,offset:(at-ts)/1000,ms:dur/1000,cpu:tdur==null?null:tdur/1000}))
          .sort((a,b)=>b.ms-a.ms);
        return {step:i+1,anim,animN,crowdMs,frame:(end-ts)/1000,events};
      });
      writeFileSync(out+(root===base?'/before':'/after')+'-events.json',JSON.stringify(summary,null,2)+'\n');
      assert.equal(marks.size,180);
    }
    run.heap=await page.evaluate(()=>{globalThis.gc();return performance.memory.usedJSHeapSize});
    await page.screenshot({path:out+(root===base?'/before.png':'/after.png')});
    run.done=true;save();
  }finally{save();await browser.close()}
}
