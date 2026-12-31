// node tests/motion-scene.mjs tests/out/motion/lot57-cost/measurement.json [--break]
// Use only the original page's timers and draw counters, measured with
// tools/motion/venue-cost.mjs on the two complete Lot 57 pages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const runs=JSON.parse(readFileSync(process.argv[2]??'tests/out/motion/lot57-cost/measurement.json'));
assert.equal(runs.length,2);
const sorted=(rows,key)=>rows.map(r=>r[key]).sort((a,b)=>a-b);
function stats(run){
  assert.equal(run.rows.length,90);
  assert(run.done&&run.heap>0);
  assert.deepEqual(run.errors,[]);
  assert(run.rows.every(x=>x.bodies>0&&x.quality==='low'&&Array.isArray(x.workerErrors)&&x.workerErrors.length===0));
  const result={};
  for(const key of ['anim','animN','post','postN','bodies','npcCalls','drawCalls','crowdMs']){
    const a=sorted(run.rows,key);
    assert(a.every(Number.isFinite),key);
    result[key]=[a[44],a[85],a[89]];
  }
  return result;
}
const [base,changed]=runs;
assert.notEqual(base.site,changed.site,'Pages must be distinct');
if(process.argv.includes('--break'))for(const row of changed.rows)row.anim+=50;
const a=stats(base),b=stats(changed);
const delta={ms:b.anim[0]-a.anim[0],npcDraws:b.npcCalls[0]-a.npcCalls[0],
  draws:b.drawCalls[0]-a.drawCalls[0],heap:changed.heap-base.heap,
  bytes:changed.bytes-base.bytes,gzip:changed.gzip-base.gzip};
console.log('Median, p95 and peak',JSON.stringify({a,b}));
console.log('Difference',JSON.stringify(delta));
assert(delta.ms<=.5,'Animation time');
assert(delta.npcDraws<=0&&delta.draws<=0,'Draw calls');
assert(delta.heap<=4*1048576,'JavaScript heap');
assert(delta.bytes<=1.5*1048576&&delta.gzip<=1.5*1048576,'Download');
