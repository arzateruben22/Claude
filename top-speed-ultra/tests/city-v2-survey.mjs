// From top-speed-ultra. Use --break-corner to exercise the failing path.
// Destructive checks operate on parsed copies only. Source files are read-only.
import assert from 'node:assert/strict';
import {buildings,city,data,district,drive,roadRows,round,unpack,area} from '../tools/city-v2/survey-source.mjs';
import {corners,kerbOffsets,oldBox,rampGeometry,ring,roadsAgainstGame,runtime} from '../tools/city-v2/survey-runtime.mjs';
import {matched} from '../tools/city-v2/survey-roads.mjs';

const survey=data('anaheim/harbor-v2'),roads=roadRows(),detail=district();
const {inventory,lots}=buildings(roads,detail);
const rows=survey.lots;
assert.ok(Buffer.byteLength(JSON.stringify(survey))<400000);
assert.deepEqual(rows.map(r=>r.id),lots.map(r=>r.id),'Missing or duplicate lot');
assert.ok(rows.length>=24 && rows.some(r=>r.id===3869) && rows.some(r=>r.id===3868));
assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
if(process.argv.includes('--break-corner')) rows.find(r=>r.id===3869).p[0]+=40;

let corner=0,before=0,height=0,count=0;
for(const row of rows) {
  const b=inventory.find(m=>m.src===row.src);
  assert.ok(b && b.row.id===row.id,'Source lot '+row.id);
  assert.deepEqual([row.x,row.z],drive.buildings[row.id].slice(0,2),'Stable centre key');
  assert.ok(row.clear && b.margin>=3.6 && row.front>=0 && row.front<b.p.length,'Unsafe lot '+row.id);
  const q=ring(row);
  assert.equal(q.length,b.p.length,'Ring simplified on '+row.id);
  assert.ok(area(q)>0 && q.every(a=>a.every(Number.isFinite)));
  const error=corners(q,b.p);
  assert.ok(error<=1,'Building '+row.id+' outlines diverged by '+round(error,3)+' m, limit 1 m');
  corner=Math.max(corner,error);
  before=Math.max(before,corners(oldBox(drive.buildings[row.id]),b.p));
  if(b.b.lid) {
    assert.equal(row.heightSource,'lidar');
    const dh=Math.abs(row.h/10-b.b.h);
    assert.ok(dh<=.5,'Lidar height mismatch '+row.id);
    count++;
    height=Math.max(height,dh);
  }
  assert.deepEqual(row,b.row,'Baked record differs from source derivation on '+row.id);
}
assert.ok(count>=7);
console.log(rows.length+' survey rings vs source, max corner error '+round(corner,3)+' m (prior fitted boxes '+round(before,3)+' m), '+count+' flagged lidar heights, max error '+round(height,3)+' m.');
console.log('Ring data checked before meshing. Independent field accuracy NOT PROVEN.');
const real=await runtime(),links=[];
assert.equal(survey.roads.length,10);
for(const raw of survey.roads) {
  const r=roads.find(x=>x.id===raw.id),link=real.graph.links[raw.id];
  assert.equal(link.twoWay,raw.lanes<0);
  assert.deepEqual(raw.seg,matched(r),'Direction or road mismatch on '+raw.id);
  assert.ok(raw.seg.every(id=>unpack(city.seg[id].p).length>=2));
  links.push(r);
}
const runs=roadsAgainstGame(links,real.graph);
assert.ok(runs.length>=15 && runs.every(r=>r.count>0));
const worst=runs.reduce((a,b)=>a.error>b.error?a:b);
console.log(runs.length+' directed paths, '+runs.reduce((s,q)=>s+q.count,0)+' samples, peak '+round(worst.error,3)+' m on link '+worst.id);
const gaps=kerbOffsets(survey.junctions[0].ramps,runs.map(r=>r.link));
console.log('Mapped ramp points to driveable edges, metres',gaps.map(x=>round(x,3)));
const {ramps,points,tiles,yellow}=rampGeometry(real,survey.junctions[0]);
for(const {error,mark,pad} of ramps) {
  console.log('Marker '+mark.join(', ')+' to low kerb '+(Number.isFinite(error)?round(error,3)+' m':'NO CUT'));
}
console.log('Continuous kerb accuracy NOT PROVEN. Only the four ramp positions are mapped.');
assert.ok(ramps.every(r=>r.error<=.75),'No kerb cut within 0.75 m of each ramp marker');
assert.ok(ramps.every(r=>r.pad.length>=4 && r.pad.every(q=>q[1]>.01 && q[1]<.12)), 'Warning mat missing at the kerb cut');
assert.ok(tiles.length>=4 && yellow.length>=64,'Tactile surface missing');
const clearance=Math.min(...points.map(([x,,z])=>Math.min(...real.graph.near(x,z).map(r=>r.gap(x,z,true)))));
console.log(points.length/2+' ramp triangles, minimum margin '+round(clearance,3)+' m.');
assert.ok(clearance>.5,'Ramp enters clear road margin');
assert.ok(worst.error<=.5,'Road centreline exceeded 0.5 m at '+worst.id);
