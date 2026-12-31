// npm run build && node tests/city-v2-drive.mjs [--tier=retro] [--game=dist/top-speed-ultra.html]
// --self-test checks controls only. These are real full-render timings, including a GPU fence.
import assert from 'node:assert/strict';
import {routes,run,save,traverse,audit} from '../tools/city-v2/drive.mjs';
if(process.argv.includes('--self-test')){
  const ok={failures:[],driven:90,metres:100,ticks:180,peakLateral:.1,peakCalls:1,peakTriangles:1000,
    collisions:0,wall:0,frameMs:[16,18],programs:5,startPrograms:5};
  assert.deepEqual(audit(ok),[]);
  for(const bad of [{driven:1},{peakLateral:4},{collisions:1},{wall:1},{programs:6},{failures:['missing tile']},
    {failures:['page error']},{peakCalls:0},{frameMs:[50.001]}])assert(audit({...ok,...bad}).length);
  console.log('Drive detector rejected 9 faults. No route was driven.');
}else await run(async(page,errors,quality)=>{
  const all=[];
  for(const route of routes)for(const mph of [60,120,200]){
    const row=await page.evaluate(traverse,{route,mph,quality});
    if(process.argv.includes('--break-tile'))row.failures.push('missing tile');
    row.failures.push(...errors);
    row.checks=audit(row);
    all.push(row);save('drive-'+quality,all);
    console.log(row.name,mph,Math.round(row.driven)+' m',Math.max(...row.frameMs).toFixed(2)+' ms peak',row.checks);
  }
  assert.equal(all.length,12);
  assert.deepEqual(all.flatMap(row=>row.checks),[]);
});
