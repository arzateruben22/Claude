// CPU only. Examine the actual street batch and directed lane geometry.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const result=await build({
  stdin:{contents:`export {StreetGraph,Link,key} from './src/game/anaheim/StreetGraph';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {laneGuides} from './src/game/anaheim/LaneGuides';
    export {approaches,STOP} from './src/game/anaheim/Signals';
    export {onGrid} from './src/game/anaheim/GridSigns';`,resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph,Link,Batch,key,laneGuides,approaches,STOP,onGrid}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));

// Travel south to a three-way intersection. The eastbound arm is on the
// driver's left. Reversing this one-way arm must remove its pocket.
const incoming=new Link(0,[0,3,0,0,0,1000],'Lincoln Avenue');
const straight=new Link(1,[0,3,0,1000,0,2000],'Lincoln Avenue');
for (const points of [[0,1000,1000,1000],[1000,1000,0,1000],[0,1000,100,1000]]) {
  const cross=new Link(2,[0,2,...points],'Euclid Street');
  const links=[incoming,straight,cross], graph={
    nodes:new Map([[incoming.to,links]]),near:()=>links,onReturn:()=>false,returns:new Map(),cells:new Map(),
  };
  const b=new Batch(), arms=[{path:incoming.path(),stopLeft:incoming.path().edgeL}];
  const mask=laneGuides(b,graph,incoming,key(0,60),arms);
  assert.equal(mask,+(points[2]===1000));
  if (!mask) assert.equal(b.trim.length,0);
}

const graph=new StreetGraph(), byRoad=new Map(), tiles=new Map();
let pockets=0, noses=0, arrows=0, dividers=0, hatches=0, panels=0;
const painted=new Set();
for (const link of graph.links) {
  if (!onGrid(link.label)) continue;
  const name=link.label.replace(/^(North|South|West|East) /,'');
  const arms=approaches(graph,link), path=link.path();
  assert.equal(path.laneWidth,3.6);
  assert(Math.abs(path.edgeR-path.edgeL-3.6*path.lanes)<1e-6);
  for(let i=1;i<path.lanes;i++) assert(Math.abs(path.laneCenter(i)-path.laneCenter(i-1)-3.6)<1e-6);
  const keys=[...graph.cells].filter(([,list])=>list.includes(link)).map(([id])=>id);
  class PaintCheck extends Batch {
    strip(p,a,b,l,r,y,colour,...args) {
      super.strip(p,a,b,l,r,y,colour,...args);
      if (y===0 && colour===0x494c51) {
        // Check the packed shader coordinate, not just the drivable width.
        assert.equal(this.paving.at(-5),Math.round((l-path.edgeL)/3.6*1024));
        assert.equal(this.paving.at(-3),Math.round((r-path.edgeL)/3.6*1024));
        panels++;
      }
      if (y===0.014 && colour===0xe9e5da) {
        const lane=((l+r)/2-path.edgeL)/3.6;
        assert(Math.abs(lane-Math.round(lane))<1e-6,'white divider misaligned');
      }
      if (y===0.014 && colour===0xefbc4e && link.lanes>=4) {
        assert(link.twoWay);
        assert(Math.abs(Math.abs((l+r)/2)-0.27)<1e-6);
        for (const arm of arms) assert(arm.path===p ? b<=p.len-STOP : a>=STOP,'median crossed walk');
      }
    }
    // (a piece of road that carries straight on shares the last one's corners: only its far two are new)
    run(last,p,a,b,l,r,y,colour,...args) {
      const out=super.run(last,p,a,b,l,r,y,colour,...args);
      if (last>=0 && y===0 && colour===0x494c51) {
        assert.equal(this.paving.at(-3),Math.round((l-path.edgeL)/3.6*1024));
        assert.equal(this.paving.at(-1),Math.round((r-path.edgeL)/3.6*1024));
        assert.equal(this.paving.at(-4),Math.round((1+b)*8));
        panels++;
      }
      return out;
    }
    quad(colour,...v) {
      super.quad(colour,...v);
      if(colour!==0xf4c251) return;
      assert(link.twoWay && path.lanes>=4 && this.indices===this.trim);
      for(let i=0;i<v.length;i+=3){
        const [x,y,z]=v.slice(i,i+3);
        assert.equal(y,0.014);
        assert(!graph.onReturn(x,z));
        for(const o of graph.near(x,z)) if(o!==link) assert(o.gap(x,z,true)>0,'hatch crosses another road');
      }
      hatches++; painted.add(name);
    }
  }
  for (const id of keys) {
    const prev=hatches;
    new PaintCheck().road(link,id,graph,arms);
    const count=tiles.get(id)??{tris:0,bytes:0};
    count.bytes+=(hatches-prev)*(4*26+6*2);
    count.tris+=(hatches-prev)*2;
    tiles.set(id,count);
  }
  if (!arms.length) continue;
  for(const arm of arms) {
    const p=arm.path;
    if (p.len<54) continue;
    let mask, seen=0;
    for (const id of keys) {
      const b=new Batch();
      const m=laneGuides(b,graph,link,id,[arm]);
      if (mask!==undefined) assert.equal(mask,m,'paint decision must match across tile seams');
      mask=m;
      assert.equal(b.indices.length+b.fine.length,0,'guides must be culled at distance');
      assert(b.trim.every(i=>i>=0 && i<b.pos.length/3));
      assert(b.pos.every(Number.isFinite));
      const count=tiles.get(id)??{tris:0,bytes:0};
      count.bytes+=b.trim.length*2+b.pos.length/3*26;
      count.tris+=b.trim.length/3;
      tiles.set(id,count);
      let hasNose=false, hasArrow=false;
      for(let i=0;i<b.pos.length;i+=3) {
        const [x,y,z]=b.pos.slice(i,i+3);
        if (y===0.018) {
          hasArrow=true;
          const q=p.project(x,z,p.len-24);
          assert(q.s<=p.len-STOP-1.3 && q.s>=p.len-STOP-8.3,'arrow crossed stop bar');
          assert(q.d>arm.stopLeft+(link.twoWay ? 0.34 : 0) && q.d<arm.stopLeft+p.laneWidth,'arrow outside inner lane');
          assert(!graph.onReturn(x,z));
          for (const o of graph.near(x,z)) if (o!==link) assert(o.gap(x,z,true)>0,'arrow overlaps a second road');
        } else {
          hasNose=true;
          assert(y>0 && y<0.04 && !link.twoWay && !graph.onReturn(x,z));
          for (const o of graph.near(x,z)) assert(o.gap(x,z,true)>0,'median overlaps an active carriageway');
        }
      }
      if (hasNose) noses++;
      if (hasArrow) seen++;
    }
    assert.equal(seen,mask?1:0,'a turn arrow is emitted in exactly one tile');
    if (!mask) continue;
    pockets++; arrows+=seen;
    byRoad.set(name,1+(byRoad.get(name)??0));
    const node=p===link.path()?link.to:link.from;
    assert(graph.nodes.get(node).some(o=>{
      if (o===link || (o.from!==node && !o.twoWay)) return false;
      const dh=o.path(o.from!==node).heading(0)-p.heading(p.len);
      return Math.sin(dh)>=0.76 && Math.cos(dh)>=-0.58;
    }),'a left turn must exist');
    const segments=[];
    class Stripe extends Batch {
      strip(q,a,b,l,r,y,...args) {
        const offset=arm.stopLeft+p.laneWidth;
        if (y===0.014 && args[0]===0xe9e5da && Math.abs((l+r)/2-(mask===1 ? offset : -offset))<0.01) {
          if(b-a>3.1) dividers++;
          segments.push(mask===1 ? [p.len-b,p.len-a] : [a,b]);
        }
        super.strip(q,a,b,l,r,y,...args);
      }
    }
    for(const id of keys)new Stripe().road(link,id,graph,[arm]);
    // Follow the stripe away from the stop bar across any tile seams.
    let solid=STOP;
    for (const [lo,hi] of segments.sort((a,b)=>a[0]-b[0])) {
      assert(lo>=STOP-1e-6,'pocket crossed stop line');
      if (lo>solid+1e-6) break;
      solid=hi;
    }
    assert(solid>=46-1e-6,'gap in last 28 m of pocket at '+link.label);
  }
}
let maxBytes=0, maxTris=0;
for(const id of tiles.keys()) {
  let bytes=0, tris=0;
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const part=tiles.get(id+i+j*1000);
    if(part){bytes+=part.bytes;tris+=part.tris;}
  }
  maxBytes=Math.max(maxBytes,bytes); maxTris=Math.max(maxTris,tris);
}
console.log({pockets,arrows,dividers,noses,hatches,panels,maxBytes,maxTris,byRoad:Object.fromEntries(byRoad)});
assert.equal(byRoad.size,10);
assert.deepEqual([...painted].sort(),[...byRoad.keys()].filter(name=>name!=='Katella Avenue').sort());
assert(hatches>3000 && panels>30000);
assert(pockets>=75 && dividers>=pockets && noses>=30);
assert(maxBytes<32768 && maxTris<512);
