// node tools/city-v2/check-stations.mjs. Check the stamped locations before a GPU run.
import {runtime} from './survey-runtime.mjs';
import {stations} from './points.mjs';
import {readFileSync,existsSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {expected,evidence,sameView} from './proof.mjs';
import assert from 'node:assert/strict';

const audit=process.argv.find(a=>a.startsWith('--audit='))?.slice(8);
const {graph}=await runtime();
const failed=[];
let checked=0;
assert.equal(stations.length,24);
for (const v of stations) {
  const l=graph.links[v.id], p=l.path(v.reverse), lane=v.lane??p.lanes-1;
  assert(!l.closed && (l.twoWay || !v.reverse) && v.s>0 && v.s<p.len,v.point+' unavailable');
  assert(lane<p.lanes && lane>=(l.twoWay ? p.lanes/2 : 0),v.point+' lane '+lane);
  const q=p.at(v.s,p.laneCenter(lane));
  assert([q.x,q.z,q.h].every(Number.isFinite));
  if (audit) {
    for (const id of expected.filter(x=>x.startsWith(v.point+'-'))) {
      const file=resolve(evidence,audit,id+'.json');
      if(!existsSync(file))continue;
      const r=JSON.parse(readFileSync(file,'utf8'));
      checked++;
      const expectedPose={cam:v.cam,x:q.x,z:q.z,heading:q.h};
      try {
        sameView(expectedPose,r);
        assert(Math.abs(v.right+r.lookYaw)<.001, 'look angle');
        assert.equal(r.lane,lane);
      } catch(e) {
        failed.push(id);
        console.log('OFF STATION',id,e.message.slice(0,130));
      }
    }
    continue;
  }
  console.log(v.point,l.label,lane,p.lanes,q.x.toFixed(2),q.z.toFixed(2),Math.round(q.h*180/Math.PI));
}

if(audit){
  assert(checked>0,'No measurements');
  console.log(checked,'poses,',failed.length,'to retake');
  const list=process.argv.find(s=>s.startsWith('--list='))?.slice(7);
  if (list) writeFileSync(list,JSON.stringify(failed,null,2)+'\n');
  if(failed.length) process.exitCode=1;
}
