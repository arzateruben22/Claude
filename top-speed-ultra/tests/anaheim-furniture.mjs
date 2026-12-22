// node tests/anaheim-furniture.mjs — offline survey, clearance and tile cost.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {build} from 'esbuild';

execFileSync(process.execPath,['tools/anaheim/furniture.mjs','--check'],{stdio:'inherit'});
const data=JSON.parse(readFileSync('src/data/anaheim/furniture.json','utf8'));
const result=await build({
  stdin:{contents:`export {drivewayAt} from './src/game/anaheim/Forecourts'; export {Batch} from './src/game/anaheim/StreetMesh';
    export {StreetGraph,key,TILE} from './src/game/anaheim/StreetGraph';
    export {furniture} from './src/game/anaheim/Furniture';
    export {streetside} from './src/game/anaheim/Blocks';
    export {Network} from './src/game/world/Network';
    export {approaches,junctionMesh} from './src/game/anaheim/Signals';`,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},({path})=>({contents:readFileSync(path,'utf8'),loader:'text'}));
  }}],
});
const {Batch,StreetGraph,TILE,key,furniture,approaches,junctionMesh,Network,streetside,drivewayAt}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), trees=[], lamps=[], signals=[];
for(const road of graph.links) {
  const p=road.path();
  for(const side of road.twoWay ? [-1,1] : [1]) {
    for(let s=17,i=0;s<p.len-19;s+=19,i++) {
      (i%3===1 ? lamps : trees).push(p.at(s,side*(road.halfWidth(s)+1.8)));
    }
  }
}
// Check the actual mast geometry against the paved union, not just the
// nominal lane edge. Include the taper, other streets and freeway mouths.
function checkMasts(city) {
  let checked=0, tapered=0, oldInside=0, margin=Infinity;
  for(const road of city.links) for(const a of approaches(city,road)) {
    const p=a.path, s=a.mast.s;
    const boxes=[], signs=[];
    junctionMesh({box(...args){boxes.push(args)},quad(...args){signs.push(args)},strip(){}},a);
    assert.equal(boxes.length,3);
    const [pole,arm,lens]=boxes, [x,,z,w,,d,h]=pole;
    if(city===graph) signals.push({x,z});
    const foot=p.at(s,a.mast.d);
    assert(Math.hypot(x-foot.x,z-foot.z)<.001);
    const old=p.at(p.len-11,p.edgeR+1.25);
    if(road.gap(old.x,old.z)<0) oldInside++;
    if(road.halfWidth(p===road.path() ? s : p.len-s)>road.width) tapered++;
    for(const i of [-1,1]) for(const j of [-1,1]) {
      const u=x+i*w/2*Math.cos(h)+j*d/2*Math.sin(h);
      const v=z-i*w/2*Math.sin(h)+j*d/2*Math.cos(h);
      const clearance=Math.min(...city.near(u,v).map(link=>link.gap(u,v,true)));
      margin=Math.min(margin,clearance);
      assert(clearance>.2,'mast in the road at '+road.id+' ('+u+','+v+'), clearance '+clearance);
    }
    // The crossarm must connect the pole, the active signal head and
    // the whole street-name backing even with a longer cantilever.
    const reaches=(u,v)=>Math.abs((u-arm[0])*Math.cos(h)-(v-arm[2])*Math.sin(h))<=arm[3]/2+.001
      && Math.abs((u-arm[0])*Math.sin(h)+(v-arm[2])*Math.cos(h))<.001;
    assert(reaches(x,z) && reaches(lens[0],lens[2]));
    assert.equal(signs.length,a.cross ? 1 : 0);
    for(const sign of signs) assert(reaches(sign[1],sign[3]) && reaches(sign[4],sign[6]));
    checked++;
  }
  assert.equal(checked,695);
  assert(tapered>100);
  console.log({ramps:city.ramps.length,checked,tapered,oldInside,margin});
}
checkMasts(graph);
checkMasts(new StreetGraph(undefined,undefined,await Network.load()));
const ids=new Set(), seen=new Set(), counts=[0,0,0,0,0];
let palmGap=Infinity, lampGap=Infinity;
for(const [k,points] of Object.entries(data)) {
  const id=Number(k);
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) ids.add(id+i+j*1000);
  for(let n=0;n<points.length;n+=4) {
    const type=points[n],x=points[n+1]/10,z=points[n+2]/10;
    if(type<4) assert(!drivewayAt(x,z,type===0 ? 2.25 : 0.55));
    const distance=q=>Math.hypot(q.x-x,q.z-z);
    assert.equal(key(x,z),id);
    assert(!seen.has(x+','+z),'duplicate roadside position');
    seen.add(x+','+z);
    if(type===4) {
      assert(signals.some(q=>distance(q)<0.075),'missing matching mast');
      continue;
    }
    const palm=Math.min(...trees.map(distance));
    assert(palm>(type===0 ? 4 : type===1 ? 1.2 : 3.2),'palm clearance');
    if(type===0) palmGap=Math.min(palmGap,palm);
    if(type===2) {
      lampGap=Math.min(lampGap,...lamps.map(distance));
      lamps.push({x,z});
    }
  }
}
assert(lampGap>17.8);
// A perpendicular hedge can reach the base of a signal at a corner.
// Collect the actual planted bounds, including from neighbouring tiles.
const beds=new Map();
for(const id of ids) {
  const b=new Batch(), boxes=[];
  b.box=(x,y,z,w,height,d,h,colour)=>{
    if(colour===0xafa28e) boxes.push({x,z,w,d,c:Math.cos(h),s:Math.sin(h)});
  };
  for(const road of graph.cells.get(id)??[]) streetside(b,road,id,graph,[]);
  beds.set(id,boxes);
}
const cost=new Map(), pools=new Map(), bulbs=[];
let margin=Infinity, extent=0, hedgeGap=Infinity;
class Probe extends Batch {
  box(...args) {
    const [x,,z,,,,,colour]=args;
    const kind=[0x186681,0xb94724,0xffebbc,0x735847,0x646e70].indexOf(colour);
    if(kind>=0) counts[kind]++;
    if(kind===2) bulbs.push({x,z});
    super.box(...args);
  }
}
for(const id of ids) {
  const b=new Probe();
  furniture(b,graph,id);
  pools.set(id,b.lamps);
  if(!b.lamps.length && !data[id]) continue;
  const mesh=b.mesh(), g=mesh.geometry, p=g.attributes.position;
  const hedges=[];
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) hedges.push(...(beds.get(id+i+j*1000)??[]));
  assert(!g.groups.length);
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), y=p.getY(i), z=p.getZ(i);
    assert(Number.isFinite(x+y+z));
    if(y>5) continue; // cantilevered luminaires over the street
    const gap=Math.min(...graph.near(x,z).map(l=>l.gap(x,z,true)));
    margin=Math.min(margin,gap);
    extent=Math.max(extent,gap);
    for(const bed of hedges) {
      const dx=x-bed.x,dz=z-bed.z;
      if(Math.abs(dx)>10 || Math.abs(dz)>10) continue;
      const u=Math.abs(dx*bed.c-dz*bed.s)-bed.w/2;
      const v=Math.abs(dx*bed.s+dz*bed.c)-bed.d/2;
      hedgeGap=Math.min(hedgeGap,Math.max(u,v));
    }
  }
  cost.set(id,g.index.count/3);
  g.dispose();
}
assert(counts.every(n=>n>=20));
assert(hedgeGap>0.1 && beds.size>0);
for(const {x,z} of bulbs) {
  for(const u of [x-18,x+18]) for(const v of [z-18,z+18]) {
    const matches=pools.get(key(u,v))?.filter(q=>Math.hypot(q.x-x,q.z-z)<0.01);
    assert.equal(matches?.length,1,'light pool across a tile seam');
  }
}
let peak=0;
for(const id of graph.cells.keys()) {
  let n=0;
  for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) n+=cost.get(id+i+1000*j)??0;
  peak=Math.max(peak,n);
}
console.log({counts,margin,extent,palmGap,hedgeGap,lampGap,peak});
assert(margin>0.2 && extent<2.8,'fixtures fit on the sidewalk');
assert(peak<3000,'furniture triangles per 5×5 window');
