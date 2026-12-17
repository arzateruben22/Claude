// node tests/anaheim-footprints.mjs. No browser, GPU or external data.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {derive} from '../tools/anaheim/footprints.mjs';

const plans=derive();
const saved=await readFile('src/data/anaheim/footprints.json','utf8');
assert(saved.length<50000);
assert.equal(saved,JSON.stringify(plans.map(p=>p.row))+'\n','Run node tools/anaheim/footprints.mjs');
assert.equal(new Set(plans.map(p=>p.slice)).size,4);
const source=await build({
  stdin: {contents:`export {District} from './src/game/anaheim/District';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {footprint} from './src/game/anaheim/Footprints';
    export {Network} from './src/game/world/Network';`,resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}]
});
const {District,Batch,footprint,Network}=await import('data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].contents).toString('base64'));
const district=new District(undefined,undefined,await Network.load()), graph=district.graph;
const lots=new Map(graph.data.buildings.map(row=>[row[0]+','+row[1],row]));
let skipped=0,irregular=0,triangles=0,pitched=0,lit=0,crowns=0,margin=Infinity;
const styles={}, kinds=new Set();
// Test against each actual sampled road segment, including U-shaped turns.
// Iterating a single projection from mid-link can oscillate across the bend.
function clearance(road,x,z) {
  const {xs,zs,n}=road.path();
  let d=Infinity;
  for(let i=1;i<n;i++) {
    const u=x-xs[i-1], v=z-zs[i-1], dx=xs[i]-xs[i-1], dz=zs[i]-zs[i-1];
    const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)));
    d=Math.min(d,(u-t*dx)**2+(v-t*dz)**2);
  }
  return Math.sqrt(d)-road.width;
}
for (const {row,look,kind,slice,index} of plans) {
  const [x,z,h,,,roof,front,...ring]=row, name=slice+' #'+index, n=ring.length/2;
  assert(n>=4 && n<=16 && front<n);
  assert(row.every(Number.isInteger));
  const b=new Batch(), lot=lots.get(x+','+z);
  assert(lot,name);
  if (!footprint(b,graph,lot)) {
    assert(footprint(b,new District().graph,lot),name+' missing without ramps');
    skipped++;
    continue;
  }
  if (n>4) irregular++;
  if (kind===look) kinds.add(kind);
  styles[look]=(styles[look]??0)+1;
  const geometry=b.mesh().geometry, pos=geometry.attributes.position;
  const idx=geometry.index.array;
  assert(pos.array.every(Number.isFinite),name+' finite coordinates');
  const count=idx.length/3;
  assert(count<280,name+' geometry limit');
  triangles+=count;
  // The futuristic Anaheim crowns (light codes 3-5 in the paving coordinate: masts, beacons, halos, setbacks) stand
  // on the roofs of the tall lots only; the building itself keeps the extract's measured height exactly.
  const paving=geometry.attributes.paving, crowned=i=>paving.getX(i)>=3 && paving.getX(i)<=5;
  const maxHeight=Math.max(...Array.from({length:pos.count},(_,i)=>crowned(i) ? -Infinity : pos.getY(i)));
  assert(Math.abs(maxHeight-h/10)<0.001,name+' roof height');
  const crownTop=Math.max(-Infinity,...Array.from({length:pos.count},(_,i)=>crowned(i) ? pos.getY(i) : -Infinity));
  if (crownTop>-Infinity) { crowns++; assert(h/10>=14 && crownTop<h/10+12,name+' crown'); }
  let area=0, covered=0;
  for(let i=0;i<ring.length;i+=2){
    const j=(i+2)%ring.length;
    area+=ring[i]*ring[j+1]-ring[j]*ring[i+1];
  }
  // All roof triangles precede the first vertical wall. Projection of a
  // hipped roof must cover exactly as much ground as the source polygon.
  for(let i=0;i<idx.length;i+=3){
    const [a,c,d]=idx.subarray(i,i+3);
    if(pos.getY(a)<0 || pos.getY(c)<0 || pos.getY(d)<0)break;
    const dx=pos.getX(c)-pos.getX(a), dz=pos.getZ(c)-pos.getZ(a);
    const up=dz*(pos.getX(d)-pos.getX(a))-dx*(pos.getZ(d)-pos.getZ(a));
    assert(up>0,name+' inverted or degenerate roof');
    covered+=up;
  }
  assert(Math.abs(covered-area/100)<area/100*0.001,name+' continuous roof');
  if (pos.getY(0)!==pos.getY(1) || pos.getY(1)!==pos.getY(2)) pitched++;
  if (roof===2) assert(pos.getY(0)!==pos.getY(1),name+' hipped roof');
  if (geometry.attributes.streetLamp.array.some(v=>v>=78)) lit++;
  for(let i=0;i<pos.count;i++) {
    const a=pos.getX(i),c=pos.getZ(i);
    for (const road of graph.near(a,c)) {
      const gap=clearance(road,a,c);
      assert(gap>0.9,name+' road '+road.id+' clearance '+gap);
      margin=Math.min(margin,gap);
    }
  }
  geometry.dispose();
}
const corner=plans.find(p=>p.slice==='resort-slice' && p.index===2487);
assert(corner&&corner.row[2]===67&&corner.row[4]===5&&corner.row.length>19);
assert.equal(kinds.size,6);
assert(irregular>300 && lit>200 && pitched>40);
// 32543 before the futuristic Anaheim pass (2026-12-16); the owner allowed about 10 % more for its neon edges, light
// bars, canopy lips and rooftop crowns (owner-refs/briefs/anaheim-cyberpunk-2026-12-16.md), so the cap is START + 10 %.
assert(triangles<35800,'exceeds the rectangular lot triangle budget');
district.dispose();
console.log('PASS', {lots:plans.length,irregular,styles,pitched,lit,crowns,triangles,skipped,margin,bytes:saved.length});
