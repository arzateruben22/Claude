// node tests/anaheim-forecourts.mjs — real geometry, no browser or network.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {execFileSync} from 'node:child_process';

execFileSync(process.execPath,['tools/anaheim/forecourts.mjs','--check'],{stdio:'inherit'});
const file=await readFile('src/data/anaheim/forecourts.json');
assert(file.byteLength<30000);
const tiles=JSON.parse(file);
const result=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {StreetGraph,key} from './src/game/anaheim/StreetGraph';
    export {Batch} from './src/game/anaheim/StreetMesh';
    export {drivewayAt,forecourts} from './src/game/anaheim/Forecourts';`},
  define:{'import.meta.env':'{}'},platform:'node',format:'esm',bundle:true,write:false,
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}]
});
const {StreetGraph,key,Batch,drivewayAt,forecourts}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const graph=new StreetGraph(), windows=new Map(), counts=[0,0,0,0,0];
const walls=graph.data.walls;
function inside(x,z,p) {
  let odd=false;
  for(let i=0,j=p.length-2;i<p.length;j=i,i+=2) {
    const a=p[i],b=p[i+1],u=p[j],v=p[j+1];
    if((b>z)!==(v>z) && x<a+(z-b)*(u-a)/(v-b)) odd=!odd;
  }
  return odd;
}
let margin=Infinity,closest,probes=0,triangles=0;
function probe(x,z) {
  ++probes;
  assert(!walls.some(p=>inside(x*10,z*10,p)), 'park interior '+[x,z]);
  for(const r of graph.near(x,z)) {
    const gap=r.gap(x,z,true);
    if(gap<margin) { margin=gap; closest=[x,z,r.label]; }
  }
}
for(const [tag,rows] of Object.entries(tiles)) {
  const id=Number(tag), b=new Batch();
  forecourts(b,graph,id);
  assert.equal(b.lamps.length,0);
  for(const [kind,x,z] of rows) {
    counts[kind]++;
    if(kind===3) {
      assert.equal(key(x/10,z/10),id);
      assert(drivewayAt(x/10,z/10,0));
      assert(drivewayAt(x/10+6,z/10,2));
    }
  }
  const g=b.mesh().geometry;
  assert(!g.groups.length);
  // All paint must sit over parking asphalt in the same streamed tile.
  const courts=[];
  for(const r of rows) if(r[0]===0) {
    for(let j=2+r[1]*2;j<r.length;j+=3) {
      courts.push(r.slice(j,j+3).flatMap(i=>[r[2+i*2],r[3+i*2]]));
    }
  }
  const {position:p,normal:n}=g.attributes;
  for(let i=0;i<p.count;i++) {
    assert(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
    assert(p.getY(i)>-0.10 && p.getY(i)<-0.084);
    if(Math.abs(p.getY(i)+0.087)<1e-6) {
      assert(courts.some(t=>inside(p.getX(i)*10,p.getZ(i)*10,t)),'stripe outside court '+id);
    }
    assert(n.getY(i)>0.99,'upward-facing polygon '+[id,i,p.getX(i),p.getZ(i)]);
  }
  const index=g.index.array, bytes=index.byteLength+Object.values(g.attributes).reduce((a,v)=>a+v.array.byteLength,0);
  for(let i=0;i<index.length;i+=3) {
    for(let j=0;j<3;j++) {
      const a=index[i+j], c=index[i+(j+1)%3];
      const x=p.getX(a),z=p.getZ(a),dx=p.getX(c)-x,dz=p.getZ(c)-z;
      const steps=Math.ceil(Math.hypot(dx,dz)/2);
      for(let k=0;k<steps;k++) probe(x+dx*k/steps,z+dz*k/steps);
    }
  }
  triangles+=index.length/3;
  for(let x=-2;x<=2;x++) for(let z=-2;z<=2;z++) {
    const center=id+x+1000*z, window=windows.get(center)??{bytes:0,tris:0};
    window.bytes+=bytes; window.tris+=index.length/3; windows.set(center,window);
  }
  g.dispose();
}
const peak=Array.from(windows.values()).sort((a,b)=>b.bytes-a.bytes)[0];
console.log({counts,bytes:file.byteLength,triangles,probes,margin,closest,peak});
assert(margin>0.5);
assert(peak.bytes<64*1024,'forecourt geometry in a 5×5 window');
assert(counts.every(n=>n>0));
assert(!drivewayAt(0,0,1));
