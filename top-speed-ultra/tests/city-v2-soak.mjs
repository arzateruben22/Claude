// npm run build && node tests/city-v2-soak.mjs [--tier=retro] [--game=dist/top-speed-ultra.html]
// At least ten minutes of simulated motion AND ten minutes of real elapsed
// time. On a software renderer this can run for hours. A partial log is not
// a pass. --self-test tests only the detector. --break-growth adds a fault.
import assert from 'node:assert/strict';
import {run,save,traverse,routes} from '../tools/city-v2/drive.mjs';
const order=[routes[0],routes[3],routes[1],routes[2]];
const keys=['programs','textures','geometries','gpuMiB','heap'];
function leaks(rows){
  const issues=[];
  for(const route of order) {
    const samples=rows.filter(x=>x.name===route.name);
    if(samples.length<12){issues.push('short '+route.name);continue}
    const slice=Math.floor(samples.length/3);
    for(const key of keys) {
      const series=samples.map(s=>s[key]);
      if(!series.every(Number.isFinite)) {issues.push('missing '+key);continue}
      const mid=series.slice(slice,2*slice),late=series.slice(-slice);
      // Compare like for like after both streets and directions have warmed.
      // Heap uses the low water mark between natural collections. Keep
      // accounting to the resolution of GPU telemetry (tenths of a MiB).
      const low=Math.min(...mid),tolerance=key==='heap'?Math.max(1048576,low*.02):key==='gpuMiB'?.1:0;
      if(Math.min(...late)>low+tolerance||key!=='heap'&&Math.max(...late)>Math.max(...mid)+tolerance)
        issues.push(route.name+' grew '+key);
    }
  }
  return issues;
}
if(process.argv.includes('--self-test')){
  const ok=Array.from({length:64},(_,i)=>({name:order[i%4].name,heap:30000000,programs:40,textures:57,geometries:219,gpuMiB:131}));
  assert.deepEqual(leaks(ok),[]);
  for(const key of keys)assert(leaks(ok.map((r,i)=>({...r,[key]:r[key]+i*(key==='heap'?500000:1)}))).includes(order[0].name+' grew '+key));
  assert(leaks(ok.slice(0,8)).length);
  console.log('Rejected 5 monotonic leaks and a truncated soak. No game time measured.');
}else await run(async(page,errors,quality)=>{
  const start=performance.now(),rows=[],failures=new Set();
  let sim=0,elapsed=0;
  do{
    const route=order[rows.length%order.length];
    const r=await page.evaluate(traverse,{route,mph:60,quality});
    sim+=r.ticks/120;elapsed=(performance.now()-start)*.001;
    const {frameMs,gpu,...metrics}=r;
    const broken=process.argv.includes('--break-growth');
    const sample={...metrics,sim,elapsed,gpuMiB:gpu.total+(broken?rows.length:0),peak:Math.max(...frameMs),peakGpuMiB:gpu.peak};
    rows.push(sample);
    for(const f of [...r.failures,...errors])failures.add(f);
    if(!frameMs.length||!r.peakCalls||r.driven<r.metres-14)failures.add('incomplete leg');
    if(r.collisions||r.wall)failures.add('contact');
    save('soak-'+quality,{rows,issues:[...failures],complete:false});
    console.log(rows.length,route.name,sim.toFixed(2),sample.gpuMiB,r.programs,r.heap);
    assert(!errors.length&&!gpu.lost&&r.ticks>0,'Lost context, no simulation or page error');
  }while(elapsed<600||sim<600||rows.length%4||rows.length<48);
  const issues=[...failures,...leaks(rows)];
  save('soak-'+quality,{rows,issues,complete:true});
  assert.deepEqual(issues,[]);
});
