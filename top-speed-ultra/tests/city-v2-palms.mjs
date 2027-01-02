// node tests/city-v2-palms.mjs --before=path/to/snapshot [--break-wet]
// Use the parent of the palm change (1ca40ef82) with dependencies.
// Check the real wet reflection mask and tile buffers. The negative
// control erases the candidate's panel bits before the wet pass.
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
async function compile(src){
 const output=await build({
  stdin:{resolveDir:resolve(src,'src/game/anaheim'),contents:`
    export {StreetGraph,TILE,key} from './StreetGraph';
    export {Batch,tile} from './StreetMesh';
    export {harborTiles} from './HarborCorners';
    export {shineOf} from './Shine';
    export {palm} from './Blocks';
    export {panelMask} from './city-v2/PanelOrder';
    export {DAY_GLSL,DAY_SURFACE} from './DayStreet';
    export * from './city-v2/HarborSurface';
    export {approachHarbor} from './city-v2/HarborLoader';
    export {MeshBasicMaterial} from 'three';
  `},platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined)}}]
 });
 const init=new Function('module',output.outputFiles[0].text);
 return async function(open){
   globalThis.__allStreets=open;
   const m={};init(m);const lib=m.exports;
   if(open)await lib.approachHarbor(-7879,-8413);
   return lib;
 };
}
const before=process.argv.find(arg=>arg.startsWith('--before='))?.slice(9);
assert(before,'Use --before=path/to/pre-palm-build');
const orig=await compile(before), edit=await compile('.');
function trunk(lib,x,z,detail,spread=1,seed=8.53){
 const b=new lib.Batch();b.harborDetail=detail;
 lib.palm(b,x,z,10.16,seed,true,spread);
 for(const a of [b.pos,b.light,b.paving,b.skins,b.rgb])assert.ok(a.every(Number.isFinite));
 return {p:b.pos,l:b.light,q:b.paving,s:b.skins,c:b.rgb,i:b.indices,m:b.plants};
}
function scene(lib,detail,ids,breakMirror=false){
 const graph=new lib.StreetGraph(),mat=new lib.MeshBasicMaterial(),rows=[];
 for(const id of ids){
   const j=Math.round(id/1000),i=id-j*1000;
   const mesh=lib.tile(graph,i*lib.TILE,j*lib.TILE,mat,[],false,[],detail),g=mesh.geometry;
   const sha=createHash('sha256');let bytes=0;
   for(const a of [...Object.values(g.attributes),g.index]){sha.update(a.array);bytes+=a.array.byteLength;}
   if(breakMirror)lib.panelMask.get(g)?.fill(0);
   const mirror=lib.shineOf(g);
   let panels=0;
   for(let j=0;j<mirror.n;j++){
    if(mirror.pos[12*j+1]===Math.fround(.26) && mirror.pos[12*j+7]>5 && mirror.pav[8*j]===0)panels++;
   }
   rows.push({id,panels,mirrors:mirror.n,sha:sha.digest('hex'),plants:mesh.userData.plants,bytes,tris:g.index.count/3});
   g.dispose();
 }
 mat.dispose();
 return rows;
}
for(const open of [false,true]){
 const a=await orig(open),b=await edit(open);
 if(!open){
   const shaders=['DAY_GLSL','DAY_SURFACE','HARBOR_BAYS','HARBOR_FINISH','HARBOR_GLINT','HARBOR_ROOMS'];
   for(const part of shaders){
     assert.equal(typeof a[part],'string');
     assert.equal(b[part],a[part],part+' leaked into closed streets');
   }
   console.log(shaders.length,'closed shader fragments exactly match');
 }
 for(const [x,z,spread] of [[-7816.72,-8422.8,1],[-7816.72,-8422.8,2],[-6816.72,-8422.8,1],[-8048,-8512,1]])for(const detail of [false,true]){
   const x0=trunk(a,x,z,detail,spread),x1=trunk(b,x,z,detail,spread);
   assert.deepEqual(x0.m,x1.m);
   if(open&&detail&&spread===1&&x===-7816.72){
     assert.notDeepEqual(x0.p,x1.p);
     assert.equal(x0.p.length-x1.p.length,7*3);
     assert.equal(x1.i.length-x0.i.length,14*3);
     assert.deepEqual(x0.p.slice(32*3),x1.p.slice(25*3));
     assert.deepEqual(x0.s.slice(32),x1.s.slice(25));
     assert.deepEqual(x0.c.slice(32*3),x1.c.slice(25*3));
     assert.deepEqual(x0.l.slice(32),x1.l.slice(25));
     assert.ok(x1.q.slice(0,25*2).every(v=>v===0));
     assert.deepEqual(x1.l.slice(7,25),[66,29,1].flatMap(l=>Array(6).fill(l)));
   } else assert.deepEqual(x0,x1);
 }
 for(const detail of open?[false,true]:[true]){
   const ids=open?[...a.harborTiles,-54051]:[-53049];
   const lhs=scene(a,detail,ids),rhs=scene(b,detail,ids,open&&detail&&process.argv.includes('--break-wet'));
   let bytes=0,tris=0;
   for(const [i,row] of lhs.entries()){
    const next=rhs[i];
    assert.deepEqual(row.plants,next.plants);
    if(!open||!detail||!a.harborTiles.has(row.id))assert.deepEqual(row,next);
    assert.ok(next.bytes<=row.bytes);
    assert.equal(next.mirrors,row.mirrors,'mirror panel drift '+row.id);
    assert.equal(next.panels-row.panels,(next.tris-row.tris)*6/14,'shaft panel count '+row.id);
    bytes+=next.bytes-row.bytes;tris+=next.tris-row.tris;
    if(open&&detail)console.log(row.id,'bytes',row.bytes,next.bytes,'tris',row.tris,next.tris,'wet mirror',row.mirrors,next.mirrors,'shaft panels',next.panels);
   }
   console.log(open?'open':'closed',detail?'Ultra':'Retro',ids.length,'cells','Δbytes',bytes,'Δtris',tris);
 }
}
