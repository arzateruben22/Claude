// CPU only. Validate the estimated through lanes against the Overture extracts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { inferGridLanes } from '../tools/anaheim/arterials.mjs';

const read=name=>JSON.parse(readFileSync('src/data/anaheim/'+name+'.json','utf8'));
const city=read('streets-city'), {roads,names}=read('drive');
const normalize=s=>(s||'').replace(/^(North|South|East|West) /,'');
// Number of graph links with 1, 2, 3 or 4 through lanes per direction.
// The short single-lane connectors at Anaheim Boulevard remain in the count.
const expected={
  'La Palma Avenue':[0,30,150,0],
  'Lincoln Avenue':[0,0,147,0],
  'Ball Road':[0,2,91,0],
  'Katella Avenue':[0,0,60,37],
  'Orangewood Avenue':[0,40,10,0],
  'Euclid Street':[0,0,55,0],
  'Brookhurst Street':[0,0,54,0],
  'Harbor Boulevard':[0,0,48,25],
  'Anaheim Boulevard':[8,41,25,0],
  'State College Boulevard':[0,0,81,0],
};
test('release has no authoritative lane counts or widths on these streets',()=>{
  assert.match(city.lanes,/no lane counts/);
  for(const layer of [city,read('slice'),read('resort-slice'),read('sportsbar-slice'),read('downtown-slice')]) {
    for(const s of layer.seg) if(expected[normalize(layer.dict.name[s.n])]) {
      assert(!s.w && !s.lanes,'new width or lane tag available, replace the inference');
    }
  }
});

// Independently measure the nearest opposing OSM centreline using each raw
// city feature, prior to street chaining, road clipping and lane assignment.
function opposing(name) {
  const spans=[];
  for(const s of city.seg) if(s.ow && normalize(city.dict.name[s.n])===name) {
    let [x,z]=s.p;
    for(let k=2;k<s.p.length;k+=2) {
      const u=x+s.p[k],v=z+s.p[k+1];
      spans.push(s.ow===1 ? [x,z,u-x,v-z] : [u,v,x-u,z-v]);
      x=u; z=v;
    }
  }
  return spans;
}
function supportsFour(road,segments) {
  const stations=[0];
  for(let k=4;k<road.length;k+=2) {
    stations.push(stations.at(-1)+Math.hypot(road[k]-road[k-2],road[k+1]-road[k-1]));
  }
  let wide=0;
  for(let n=1;n<14;n+=2) {
    const s=stations.at(-1)*n/14, j=stations.findIndex(at=>at>=s), i=2*j;
    const t=(s-stations[j-1])/(stations[j]-stations[j-1]);
    const dx=road[i+2]-road[i],dz=road[i+3]-road[i+1];
    const x=road[i]+t*dx,z=road[i+1]+t*dz;
    let nearest=Infinity;
    for(const [a,b,u,v] of segments) {
      if((dx*u+dz*v)>-.94*Math.hypot(dx,dz)*Math.hypot(u,v)) continue;
      const p=((x-a)*u+(z-b)*v)/(u*u+v*v);
      if(p<0 || p>1) continue;
      nearest=Math.min(nearest,Math.hypot(x-a-p*u,z-b-p*v)/10);
    }
    if(nearest>=16.8 && nearest<30) wide++;
  }
  return wide>=3;
}
for(const [name,counts] of Object.entries(expected)) test(name+' through lanes per direction',()=>{
  const rows=roads.filter(r=>normalize(names[r[0]])===name);
  const tally=[0,0,0,0], opposite=opposing(name);
  for(const r of rows) {
    const lanes=Math.abs(r[1]);
    assert(Number.isInteger(lanes) && lanes>=1 && lanes<=4);
    tally[lanes-1]++;
    if(lanes!==4) continue;
    assert(r[1]>0 && (name==='Katella Avenue'||name==='Harbor Boulevard'));
    assert(supportsFour(r,opposite),'missing opposing carriageway support at '+r.slice(2,4));
  }
  assert.deepEqual(tally,counts);
});
test('running the spacing estimator again preserves all link IDs and counts',()=>{
  const copy=structuredClone(roads);
  inferGridLanes(copy,names);
  assert.deepEqual(copy,roads);
});
