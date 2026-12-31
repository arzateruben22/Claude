// Test the real directed graph, traffic options and signal paint. Negative
// test: node tests/city-v2-junctions.mjs --break-angle
import assert from 'node:assert/strict';
import {data,diff,dist,dm,district,round,roadRows} from '../tools/city-v2/survey-source.mjs';
import {roadSurvey} from '../tools/city-v2/survey-roads.mjs';
import {runtime,calibrated} from '../tools/city-v2/survey-runtime.mjs';

const {junctions}=data('anaheim/harbor-v2');
assert.equal(junctions.length,1);
const [j]=junctions, detail=district();
assert.equal(j.nodes.length,2);
assert.equal(j.arms.length,4);
assert.equal(j.ramps.length,4);
assert.ok(j.ramps.every(r=>r.radius>=3 && r.radius<=16 && detail.kerb.some(q=>dist(q.map(dm),r.point)<.01)));
assert.deepEqual(j.ramps,roadSurvey(roadRows(),detail).junctions[0].ramps,'Recheck the inferred corner radii');
if(process.argv.includes('--break-angle')) j.angles[0][2]+=18;
const lib=await runtime(),{graph}=lib,ai=new lib.LocalTraffic(graph);
const byId=new Map(j.arms.map(a=>[a.id,calibrated(lib,a)]));
for(const {key} of j.nodes) {
  assert.ok(graph.observedSignals.has(key));
  const incoming=graph.nodes.get(key).flatMap(r=>lib.approaches(graph,r))
    .filter(t=>j.arms.some(a=>a.node===key && a.pathId===t.path.id));
  assert.equal(incoming.length,2,'Must cover both incoming legs on node '+key);
}
const degrees=p=>(180-p.heading(p.len)*180/Math.PI+360)%360;
for(const [a,b,angle] of j.angles) {
  const u=byId.get(a),v=byId.get(b);
  const err=Math.abs(diff(degrees(u.p),degrees(v.p))-angle);
  assert.ok(err<.2,'Crossing angle differs by '+round(err)+' degrees on '+a+' x '+b);
  for(let t=0;t<36;t+=.25) {
    assert.ok(!lib.canDrive(u.arm.phaseHeading,t) || !lib.canDrive(v.arm.phaseHeading,t),'Conflicting greens');
  }
}
const errors=[];
for(const a of j.arms) {
  const {arm,road,p,bar,bars,boxes,mask,walk,line}=byId.get(a.id);
  assert.equal(p.id,a.pathId);
  assert.equal(p.laneWidth,3.6);
  assert.equal(p.lanes,road.twoWay ? a.lanes*2 : a.lanes);
  assert.ok(diff(degrees(p),a.bearing)<.2,'Bearing on '+a.id);
  assert.equal(bar[2],arm.stopLeft);
  assert.equal(bar[3],p.edgeR);
  assert.ok(Math.abs(bar[1]-bar[0]-.37)<1e-6);
  assert.ok(bars.length>6 && bars.every(([u,v])=>Math.abs(v-u-3)<1e-6 && u-bar[1]>=.39));
  assert.ok(boxes.some(b=>b[4]===1.52),'No physical signal head on '+a.id);
  const mast=p.at(arm.mast.s,arm.mast.d);
  assert.ok(graph.near(mast.x,mast.z).every(o=>o.gap(mast.x,mast.z,true)>.45),'Mast in road '+a.id);
  // Independent traversal via LocalTraffic. The median is an internal
  // link, never a destination. Exclude two successive lefts back up
  // Harbor when comparing normal through and single-turn movements.
  const options=ai.turnsFrom(p,road);
  const paths=options.flatMap(t=>t.path.len>=25 ? [[t.path.id]] :
    ai.turnsFrom(t.path,t.street).filter(u=>Math.cos(u.path.heading(0)-p.heading(p.len))>-.86)
      .map(u=>[t.path.id,u.path.id]));
  const moves=j.moves.find(m=>m.from===a.pathId).to;
  assert.deepEqual(moves.map(m=>m.turn).sort(),['left','right','through']);
  const order=paths=>paths.map(v=>v.join('/')).sort();
  assert.deepEqual(order(paths),order(moves.map(m=>m.paths)),'Traffic turn mismatch on '+a.id);
  const direct=options.some(t=>Math.sin(t.angle)>.76);
  assert.equal(mask,direct ? (a.reverse?2:1) : 0,'Lane arrows on '+a.id);
  assert.ok(detail.signals.some(q=>dist(q.map(dm),a.control)<.01));
  assert.ok(detail.crossings.some(q=>dist(q.map(dm),a.cross)<.01));
  const mid=s=>{const q=p.sample(p.len-s);return [q.x,q.z];};
  const zebra=dist(mid(walk),a.cross.map(n=>n/10)), control=dist(mid(line),a.control.map(n=>n/10));
  console.log('Link '+a.id+' crossing delta '+round(zebra,3)+' m, stop vs control '+round(control,3)+' m, '+(direct?'shared left':'left via median'));
  if(zebra>.2 || control>.3 || Math.abs(walk-a.walk)>.01 || Math.abs(line+.535-a.stop)>.01) errors.push(a.id);
}
assert.deepEqual(errors,[],'Crossing/stop calibration missing for these arms');
console.log('Two nodes, four controlled legs, 12 single-turn and through paths. Radii are sidewalk estimates, traffic rules are simulated.');
