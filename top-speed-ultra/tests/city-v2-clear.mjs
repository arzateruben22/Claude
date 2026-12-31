// From top-speed-ultra: node tests/city-v2-clear.mjs
// --break-lane, --break-drive or --break-view each inserts one actual box in memory.
// Test the buildings, blades, planters and overhangs the Harbor generator emits.
// The service paths have no mapped widths. Test one 3.6 m lane up to 2.7 m,
// plus the full 4.1 m forecourt mouth and a driver's view of the approach.
import assert from 'node:assert/strict';
import {parseArgs} from 'node:util';
import {geometry,map,xz} from '../tools/city-v2/geometry.mjs';
import {data,dist,edges,gap,lines,round,separation,xy} from '../tools/city-v2/survey-source.mjs';

const flag={type:'boolean'};
const {values:v}=parseArgs({options:{staging:flag,'break-lane':flag,'break-drive':flag,'break-view':flag}});
const {lots,graph,draw,pavedGap}=await geometry(v.staging);
const bounds=([[x,z],[u,v]])=>({x0:Math.min(x,u),z0:Math.min(z,v),x1:Math.max(x,u),z1:Math.max(z,v)});
const drives=map.driveways.flatMap(({p,id})=>lines(xy(p)).map(line=>({line,id,...bounds(line)})));
assert(drives.length>0 && drives.some(d=>d.id===1457));
const near=[...lots].map(l=>[l.x/10,l.z/10]);
const mouths=Object.values(data('anaheim/forecourts')).flat()
  .filter(r=>r[0]===3).map(r=>xy(r.slice(1)))
  .filter(([a])=>near.some(p=>dist(p,a)<120));
assert(mouths.length,'Missing forecourt ends');
const views=[];
for(const [a,c] of mouths) {
  const eye=a.map((t,i)=>t+2.7*(c[i]-t)/dist(a,c));
  const roads=graph.near(...a);
  const road=roads.reduce((best,r)=>r.gap(...a,true)<best.gap(...a,true)?r:best);
  const p=road.path(), s=road.nearest(...a).s;
  // Look upstream in the near lane and, on two-way roads, across the opposing lane.
  for(const sign of road.twoWay?[1,-1]:[1]) {
    const t=Math.min(p.len,Math.max(0,s-sign*40));
    const {x,z}=p.at(t,sign*(road.width-2.4));
    views.push([eye,[x,z]]);
  }
}

// Intersect with each vertical envelope before projection. A high balcony
// spanning a driveway should not give the same result as a wall across it.
function slice(poly,y,above){
  const cut=[];
  for(let i=0;i<poly.length;i++){
    const a=poly[i],b=poly[(i+1)%poly.length],inA=above?a[1]>=y:a[1]<=y,inB=above?b[1]>=y:b[1]<=y;
    if(inA)cut.push(a);
    if(inA!==inB)cut.push(a.map((u,k)=>u+(b[k]-u)*(y-a[1])/(b[1]-a[1])));
  }
  return cut;
}
const plan=(tri,lo,hi)=>slice(slice(tri,lo,true),hi,false).map(xz);
function corrupt(b){
  const drop=([x,z])=>b.box(x,1.3,z,.6,2.6,.6,0,0xf83524);
  if(v['break-lane']) {
    const {x,z}=graph.links[13].path().sample(43);
    drop([x,z]);
  }
  if(v['break-drive'])drop(mouths[0][0]);
  if(v['break-view']){
    const [a,d]=views[0];
    drop(a.map((u,i)=>u+5*(d[i]-u)/dist(a,d)));
  }
}
const failures=new Set();
for(const ultra of [false,true]) {
  const look=ultra?'Ultra':'Retro', done=new Set();
  let tested=0,pavement=Infinity,mouth=Infinity,drive=Infinity,sight=Infinity;
  for(const lot of lots) {
    const shape=draw(lot,ultra,lot===lots[0]?corrupt:undefined);
    const problem=what=>failures.add(look+' '+lot.id+' '+what);
    for(const tri of shape.triangles){
      const high=plan(tri,.001,5.49999);
      if(!high.length)continue;
      tested++;
      for(const [a,c] of edges(high)){
        const n=Math.max(1,Math.ceil(dist(a,c)*4));
        // At most 25 cm between samples, including every clipped corner.
        for(let j=0;j<n;j++){
          const x=a[0]+j*(c[0]-a[0])/n,z=a[1]+j*(c[1]-a[1])/n;
          const key=x+','+z;
          if(done.has(key))continue;
          done.add(key);
          const g=pavedGap(graph,x,z);
          if(g<.5)problem('road intrusion');
          pavement=Math.min(pavement,g);
        }
      }
      for(const e of edges(plan(tri,.001,2.7))){
        for(const [a] of mouths){
          const m=gap(a,e);
          mouth=Math.min(mouth,m);
          if(m<4.1)problem('mouth '+a.join(','));
        }
        const b=bounds(e);
        for(const d of drives) {
          const near=Math.max(1.8,drive);
          if(d.x1<b.x0-near||d.x0>b.x1+near||d.z1<b.z0-near||d.z0>b.z1+near)continue;
          const g=separation(e,d.line);
          if(g<1.8)problem('service lane '+d.id);
          drive=Math.min(drive,g);
        }
      }
      for(const e of edges(plan(tri,1.12,1.35)))for(const line of views) {
        const g=separation(e,line);
        if(g<.12)problem('sight line '+line[0].map(t=>round(t)).join(','));
        sight=Math.min(sight,g);
      }
    }
  }
  console.log(look,tested,'low faces,',done.size,'road probes,',map.driveways.length,'service paths,',views.length,'approach rays.');
  console.log('Closest metres', {paved:round(pavement,3),mouth:round(mouth,3),service:round(drive,3),sight:round(sight,3)});
  assert([pavement,mouth,drive,sight].every(Number.isFinite));
}
assert.deepEqual([...failures],[],'Harbor model obstruction');
