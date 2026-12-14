// node tests/anaheim-resort.mjs — compare each tile with the original wall,
// including the packed attributes and the cost of its 16-bit triangle index.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';

const bundle=await build({
  stdin:{contents:`
    export {StreetGraph,key} from './src/game/anaheim/StreetGraph';
    export {Network} from './src/game/world/Network';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {resort} from './src/game/anaheim/Resort';`,resolveDir:process.cwd()},
  platform:'node',format:'esm',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {StreetGraph,key,Network,Batch,resort}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const g=new StreetGraph(undefined,undefined,await Network.load());
assert.equal(g.data.walls.length,3);
assert.ok(!g.links.some(r=>/disney|magic way/i.test(r.label)));
assert.equal(g.links[35].label,'');

// Reconstruct the exact two boxes per section shipped in v59. A comparison
// by tile also bounds every moving 5x5 window while the district streams.
const old=new Map();
for(const wall of g.data.walls) for(let i=0;i<wall.length;i+=2) {
  const j=(i+2)%wall.length,dx=(wall[j]-wall[i])/10,dz=(wall[j+1]-wall[i+1])/10;
  const length=Math.hypot(dx,dz),count=Math.ceil(length/16),angle=Math.atan2(dx,dz);
  for(let k=0;k<count;k++) {
    const x=wall[i]/10+dx*(k+.5)/count,z=wall[i+1]/10+dz*(k+.5)/count;
    if(g.near(x,z).some(r=>r.gap(x,z)<2))continue;
    const id=key(x,z);
    if (!old.has(id)) old.set(id,new Batch());
    old.get(id).box(x,1.8,z,.54,3.86,length/count+.45,angle,0xc2ad87);
    old.get(id).box(x,3.69,z,.67,.28,length/count+.42,angle,0xd6cab2);
  }
}
const bytes=geo=>geo.index.array.byteLength+Object.values(geo.attributes).reduce((n,a)=>n+a.array.byteLength,0);
let cost=0,base=0,triangles=0,previous=0,min=Infinity,samples=0,panes=0,lit=0,high=0;
const segments=new Map();
for(const [id,original] of old) {
  const batch=new Batch();
  resort(batch,id,g);
  assert.equal(batch.lamps.length,0);
  const geo=batch.mesh().geometry,prev=original.mesh().geometry;
  assert(!geo.groups.length && geo.index.count>0);
  assert(geo.index.count<=prev.index.count && bytes(geo)<=bytes(prev),'resort grew in tile '+id);
  previous+=prev.index.count/3; triangles+=geo.index.count/3;
  base+=bytes(prev); cost+=bytes(geo);

  const {position:p,streetLamp:light,paving:uv}=geo.attributes;
  const point=i=>p.getX(i)+','+p.getZ(i);
  for(let i=0;i<p.count;i+=4) {
    // A directed chain along the upper edge of every berm, across seams.
    if (Math.abs(p.getY(i)-3.32)<.001 && Math.abs(p.getY(i+2)-3.58)<.001) {
      assert(!segments.has(point(i)),'doubled edge at '+point(i));
      segments.set(point(i),point(i+1));
    }
    if (uv.getY(i)>0) { panes++; if(light.getX(i)>.1) lit++; }
    for(let k=0;k<4;k++) {
      const a=i+k,c=i+(k+1)%4,ux=p.getX(a),uz=p.getZ(a);
      const dx=p.getX(c)-ux,dz=p.getZ(c)-uz,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)));
      assert(Number.isFinite(dx+dz+p.getY(a)));
      high=Math.max(high,p.getY(a));
      // Test complete edges at <= 1 m spacing, including every corner.
      for(let t=0;t<n;t++) {
        const x=ux+dx*t/n,z=uz+dz*t/n;
        for(const road of g.near(x,z)) min=Math.min(min,road.gap(x,z));
        samples++;
      }
    }
  }
  geo.dispose();prev.dispose();
}
let loops=0;
const runs=segments.size;
while (segments.size) {
  const start=segments.keys().next().value;
  let next=start;
  do {
    assert(segments.has(next),'open edge at '+next);
    const end=segments.get(next);
    segments.delete(next);
    next=end;
  } while (next!==start);
  loops++;
}
assert.equal(loops,g.data.walls.length);
assert.equal(old.size,42);
assert(min>1.5,'edge clearance '+min);
assert(high>=30 && panes>40 && lit>20,'missing towers or dark glazing');
console.log({tiles:old.size,loops,runs,samples,margin:min,high,panes,lit,bytes:[base,cost],triangles:[previous,triangles]});
