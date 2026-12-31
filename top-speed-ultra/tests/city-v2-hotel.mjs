// node tests/city-v2-hotel.mjs [--src=tests/out/city-v2/assembled13]
// Compare a direct lot build with the same lot prepared in idle stream ticks.
// No GL or timing inference for a device. Node 24 thread CPU is diagnostic.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const root=resolve(process.argv.find(a=>a.startsWith('--src='))?.slice(6)??'.');
const inn=JSON.parse(readFileSync(resolve(root,'src/data/anaheim/harbor-v2.json'),'utf8')).lots.find(l=>l.id===3867);
const coords=[inn.x,inn.z], steps=2+inn.p.length/2;
const code=await build({stdin:{resolveDir:resolve(root,'src/game/anaheim'),contents:`
  export { Batch } from './StreetMesh';
  export { StreetGraph, key } from './StreetGraph';
  export { prepareHotel, approachHarbor, harborBuilding } from './city-v2/HarborLoader';
`},platform:'node',format:'cjs',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'data',setup(b){
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}]});
function load(open){
  globalThis.__allStreets=open;
  const m={};
  new Function('module',code.outputFiles[0].text)(m);
  return m.exports;
}
const shut=load(false);
await shut.approachHarbor(inn.x/10,inn.z/10);
assert.equal(shut.prepareHotel,undefined);
const lib=load(true);
assert.equal(lib.prepareHotel,undefined);
await lib.approachHarbor(inn.x/10,inn.z/10);
const {prepareHotel,harborBuilding,Batch,key,StreetGraph}=lib;
assert.equal(key(inn.x/10,inn.z/10),-53050);
const world=new StreetGraph(),other=new StreetGraph();
let merges=0,appends=[];
const append=Batch.prototype.hotelShell;
Batch.prototype.hotelShell=function(shell){
  for(const k of ['concrete','fine','neon','glints','gates','plants','trees','planted'])assert.equal(shell[k].length,0,k);
  assert(!shell.dryLamps.size&&!shell.kit.rec.flat(2).length);
  assert(shell.lamps.length&&shell.trim.length&&shell.indices.length);
  const t=cpu();
  append.call(this,shell);
  appends.push(cpu()-t);
  merges++;
};
function cpu(){const {user,system}=process.threadCpuUsage();return (user+system)/1000}
function scene(graph,high,expect){
  const b=new Batch();
  b.harborDetail=high;
  // Nonzero offsets in the long-distance and close lists. Keep a nearby lamp.
  b.quad(0x555347,-7956,0,-8460,-7954,0,-8460,-7954,0,-8459,-7956,0,-8459);
  b.near(()=>b.triangle(0xf3ba43,0,1,2,0,2,2,3,1,2));
  b.lamps.push({x:-7955,z:-8460});
  const before=merges,t0=cpu(),found=harborBuilding(b,coords,high,graph),ms=cpu()-t0;
  assert(found);assert.equal(merges-before,expect);
  b.triangle(0x9b6554,0,0,1,0,1,1,1,1,1);
  const h=createHash('sha256');
  for(const k of ['pos','indices','trim','rgb','light','paving','skins','concrete','fine'])h.update(new Float64Array(b[k]));
  h.update(JSON.stringify(b.lamps));
  const m=b.mesh(),g=m.geometry;
  for(const attr of Object.values(g.attributes))h.update(attr.array);
  h.update(g.index.array).update(JSON.stringify(g.userData));
  const tris=g.index.count/3;
  g.dispose();m.material.dispose();
  return {hash:h.digest('hex'),ms,tris};
}
const direct=scene(world,true,0),retro=scene(world,false,0);
assert.notEqual(direct.hash,retro.hash);
const timings=[];
for(const n of [1,7,steps-1,steps,steps+9]){
  const slices=[];
  for(let i=0;i<n;i++){
    const t=cpu();
    prepareHotel(world,Batch,true);
    slices.push(cpu()-t);
  }
  if(n===7)assert.equal(scene(other,true,0).hash,direct.hash);
  const built=scene(world,true,1);
  assert.equal(built.hash,direct.hash);
  assert.equal(scene(world,true,0).hash,direct.hash,'prepared shell consumed once');
  timings.push({slices:n,peakMs:+Math.max(...slices).toFixed(3),finishMs:+built.ms.toFixed(3),appendMs:+appends.at(-1).toFixed(3)});
}
prepareHotel(world,Batch,true);
prepareHotel(world,Batch,false);
assert.equal(scene(world,true,0).hash,direct.hash);
prepareHotel(world,Batch,true);
assert.equal(scene(world,false,0).hash,retro.hash);
assert.equal(scene(world,true,0).hash,direct.hash);
console.log('Direct',direct.tris-4,'hotel triangles. Cold CPU',direct.ms.toFixed(3),'ms. Same mesh, trim, lamps and attributes in all variants.');
console.table(timings);
