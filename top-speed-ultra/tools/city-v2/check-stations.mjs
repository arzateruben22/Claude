// node tools/city-v2/check-stations.mjs. Check the stamped locations before a GPU run.
import {runtime} from './survey-runtime.mjs';
import {stations} from './points.mjs';
import assert from 'node:assert/strict';

const {graph}=await runtime();
assert.equal(stations.length,24);
for (const v of stations) {
  const l=graph.links[v.id], p=l.path(v.reverse), lane=v.lane??p.lanes-1;
  assert(!l.closed && (l.twoWay || !v.reverse) && v.s>0 && v.s<p.len,v.point+' unavailable');
  assert(lane<p.lanes && lane>=(l.twoWay ? p.lanes/2 : 0),v.point+' lane '+lane);
  const q=p.at(v.s,p.laneCenter(lane));
  assert([q.x,q.z,q.h].every(Number.isFinite));
  console.log(v.point,l.label,lane,p.lanes,q.x.toFixed(2),q.z.toFixed(2),Math.round(q.h*180/Math.PI));
}
