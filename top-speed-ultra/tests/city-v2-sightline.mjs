// node tests/city-v2-sightline.mjs [--src=.] [--break-tower]
// Inspect the packed records that the renderer sees, including cells beyond
// the rebuilt lots. The named boulevard looks back at us in both directions.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
const {values:v}=parseArgs({options:{src:{type:'string',default:'.'},'break-tower':{type:'boolean'}}});
const root=resolve(v.src,'src/game/anaheim');
const {outputFiles}=await build({stdin:{resolveDir:root,contents:`
 export {StreetGraph,TILE,key} from './StreetGraph';
 export {tile,Batch} from './StreetMesh';
 export {MeshBasicMaterial} from 'three';
 export {K,F_BLOCK} from './Kit';
 export {rails} from './Frontage';
 export {approachHarbor} from './city-v2/HarborLoader';
`},platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
plugins:[{name:'raw',setup(b){
 b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
}}]});
globalThis.__allStreets=true;
const m={};
new Function('module',outputFiles[0].text)(m);
const {StreetGraph,TILE,key,tile,Batch,MeshBasicMaterial,K,F_BLOCK,rails,approachHarbor}=m.exports;
await approachHarbor(-7879,-8414);
const g=new StreetGraph(),material=new MeshBasicMaterial();
const entrances=new Set([key(-6611.9,-9225.7),key(-6800.9,-9065.6)]);
const signs=[K.SIGN,K.LIGHTBOX,K.LED];
let railCount=0;
for(const id of [-55050,-56050,-51050,-54050,-53050,...entrances]){
 const approach=entrances.has(id),full=!approach && ![-54050,-53050].includes(id);
 let records;
 if(full){
   const j=Math.round(id/1000),i=id-j*1000;
   const mesh=tile(g,i*TILE,j*TILE,material,[],false,[],true);
   records=mesh.userData.kit[F_BLOCK];
   mesh.geometry.dispose();
 }else{
   const b=new Batch();
   rails(b,g,id);
   records=b.kit.pack()[F_BLOCK];
 }
 let shops=0,high=0,railsLit=0,peak=0;
 for(let i=0;i<records.c.length/3;i++){
   const kind=records.i[4*i],x=records.m[16*i+12];
   if(kind===K.RAIL)railsLit++;
   if(!full || Math.abs(x+7879)>50)continue;
   if(v['break-tower'] && kind===K.BLOCK && !shops)records.m[16*i+13]=42;
   const top=records.m[16*i+13]+records.m[16*i+5]/2;
   if(kind===K.BLOCK){shops++;peak=Math.max(peak,top)}
   if(top>8.5 && signs.includes(kind))high++;
 }
 if(full){
   assert(shops>0 && peak<8.5,id+' nearby commercial walls reach '+peak.toFixed(2)+' m');
   assert.equal(high,0,id+' stacked signs');
 }
 if(approach)railCount+=railsLit;
 else assert.equal(railsLit,0,id+' glowing road rail');
 console.log(id,shops,'walls, top',peak.toFixed(2),'m,',high,'high signs,',railsLit,'glowing rails');
}
assert.equal(railCount,15,'unrelated entrance rails changed');
material.dispose();
