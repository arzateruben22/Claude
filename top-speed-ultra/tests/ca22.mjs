// No network. Use real, already mapped points on The City Drive as the
// test fixture so a proposed import is never validated with invented roads.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { audit, inspect } from '../tools/anaheim/ca22.mjs';

const current=JSON.parse(readFileSync(new URL('../src/data/anaheim/slice.json',import.meta.url)));
const report=audit();
const nearest=report.sources.map(s=>s.nearest);
assert.deepEqual(report.ramps.map(r=>r.id),[339,1016]);
assert.equal(report.sources.reduce((sum,s)=>sum+s.segments,0),19388);
assert.deepEqual([0,1].map(i=>Math.min(...nearest.map(d=>d[i]))),[770.08,562.92]);
assert.equal(report.cityDriveBridges,0);
assert.deepEqual(inspect(current,report),[339,1016].map(id=>({id,starts:0,overlap:1,connected:false})));
console.log('PASS current street extracts lack both CA-22 ramp connections');

const road=current.seg.find(s=>s.p[0]===-56027 && s.p[1]===-71450);
const nodes=[];
for(let i=0,x=0,z=0;i<current.conn.length;i+=2)
  nodes.push([(x+=current.conn[i])/10,(z+=current.conn[i+1])/10]);
const [a,b,c]=[1,3,5].map(i=>nodes[road.k[i]]);
assert.deepEqual(a,report.target);
const sample={ramps:[{id:0,end:a},{id:1,end:c}],target:b};
function routes(seg) {
  return inspect({...current,seg},sample).map(r=>r.connected);
}
assert.deepEqual(routes([road]),[true,false]);
assert.deepEqual(routes([{...road,ow:-1}]),[false,true]);
assert.deepEqual(routes([{...road,ow:0}]),[true,true]);
assert.deepEqual(routes([{...road,uc:1}]),[false,false]);
assert.deepEqual(routes([{...road,k:[...road.k.slice(0,2),...road.k.slice(4)]}]),[false,false]);
console.log('PASS one-way, reverse, two-way, closed road and missing junction checks');

assert.throws(()=>inspect({...current,origin:[0,0]},report));
assert.throws(()=>inspect({...current,licences:{...current.licences,segment:{unknown:1}}},report),/licences/);
assert.throws(()=>routes([{...road,k:[0,road.k[1]]}]),/Unmatched connector/);
console.log('PASS projection, licence and connector mismatch rejection');
