// Node 24, from an assembled game tree:
//   node tests/city-v2-pack.mjs --before=../office19 --src=. [--retro] [--break-panel]
// Real District.stream calls with a one-tile budget. Check the approach,
// both survey edges, and every surveyed cell without rendering or mocks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';

const {values:{before,src,retro,'break-panel':breakPanel}}=parseArgs({options:{
  before:{type:'string'},src:{type:'string',default:'.'},retro:{type:'boolean'},'break-panel':{type:'boolean'}
}});
assert(before,'supply --before=path/to/reference/assembly');
assert(!(retro&&breakPanel),'--break-panel needs an Ultra mesh');
let corrupt=false;
globalThis.__allStreets=true;
const sha=(...parts)=>parts.reduce((h,p)=>h.update(p),createHash('sha256')).digest('hex');

async function load(root){
  const dir=resolve(root,'src/game/anaheim');
  const mask=existsSync(resolve(dir,'city-v2/PanelOrder.ts'));
  const result=await build({
    stdin:{resolveDir:dir,contents:`
      export {District} from './District';
      export {key,TILE} from './StreetGraph';
      export {approachHarbor,harborBuilding} from './city-v2/HarborLoader';
      export {harborTiles} from './HarborCorners';
      export {shineOf} from './Shine';
      ${mask?"export {panelMask} from './city-v2/PanelOrder';":''}`},
    platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'raw',setup(b){b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'
      ? {contents:readFileSync(path,'utf8'),loader:'text'}:undefined)}}]
  });
  const module={};
  new Function('module',result.outputFiles[0].text)(module);
  return module.exports;
}

// Compute the old mirror's panel starts from the original vertex numbers.
// A loose triangle or a ground grid must never become a new mirror panel.
function panels(g){
  const ix=g.index.array,far=g.userData.farCount,mask=new Uint8Array(Math.ceil(far/24));
  for(let k=0;k+5<far;k+=3){
    const a=ix[k];
    if(ix[k+1]!==a+1||ix[k+2]!==a+2||ix[k+3]!==a||ix[k+4]!==a+2||ix[k+5]!==a+3)continue;
    mask[Math.floor(k/24)]|=1<<((k/3)%8);
    k+=3;
  }
  return mask;
}

function inspect(lib,city,x,z){
  const id=lib.key(x,z);
  assert(!city.tiles.has(id));
  city.stream(x,z,1);
  const mesh=city.tiles.get(id),g=mesh.geometry,ix=g.index.array;
  const data={},raw=[ix];
  for(const name of Object.keys(g.attributes).sort()){
    const {array,itemSize,normalized}=g.attributes[name],stride=array.BYTES_PER_ELEMENT*itemSize;
    const source=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
    const expanded=new Uint8Array(ix.length*stride);
    let k=0;
    for(const i of ix)for(let j=0;j<stride;j++)expanded[k++]=source[i*stride+j];
    data[name]=[array.constructor.name,itemSize,normalized,sha(expanded)];
    raw.push(array);
  }
  const mask=lib.panelMask?.get(g);
  // Simulate a dropped panel in the candidate only, before making the mirror.
  if(corrupt && mask){
    const i=mask.findIndex(x=>x!==0);
    if(i>=0){ mask[i]&=mask[i]-1; corrupt=false; }
  }
  const mirror=lib.shineOf(g);
  const signals=city.junctions.get(id).map(({path,...signal})=>[path.id,signal]);
  const details=[g.userData,g.drawRange,g.groups,mesh.userData,city.banners.get(id),signals,city.tileBounds(id,g)];
  const surveyed=lib.harborTiles.has(id);
  if(!surveyed||retro)assert.equal(mask,undefined,'unexpected mirror mask '+id);
  else if(lib.panelMask)assert(mask,'missing mirror mask '+id);
  return {id,surveyed,triangles:ix.length/3,data,mirror:sha(mirror.pos,mirror.col,mirror.pav),
    panels:sha(mask??panels(g)),metadata:sha(JSON.stringify(details)),
    raw:sha(...raw),bytes:raw.reduce((n,a)=>n+a.byteLength,0)};
}

async function run(root){
  const lib=await load(root),city=new lib.District(),rows=[];
  city.detail.value=!retro;
  assert.equal(city.graph.links[11].closed,false);
  assert.equal(lib.harborTiles.size,6);
  rows.push(inspect(lib,city,-7879,-9464));
  assert.equal(lib.harborBuilding,undefined);
  await lib.approachHarbor(-7879,-9463);
  assert.equal(typeof lib.harborBuilding,'function');
  const ids=[...lib.harborTiles].sort((a,b)=>a-b);
  for(const id of [-55050,...ids,-51050]){
    const j=Math.round(id/1000),i=id-1000*j;
    rows.push(inspect(lib,city,(i+.5)*lib.TILE,(j+.5)*lib.TILE));
  }
  city.dispose();
  return {rows,packed:!!lib.panelMask};
}
const a=await run(before);
corrupt=!!breakPanel;
const b=await run(src);
assert(!corrupt,'no mirror panel to corrupt');
let oldBytes=0,newBytes=0;
for(const [i,old] of a.rows.entries()){
  const {bytes,raw,...expected}=old,{bytes:size,raw:next,...actual}=b.rows[i];
  assert.deepEqual(actual,expected,'corner, panel, reflection or metadata mismatch in '+old.id);
  if(!old.surveyed||retro)assert.equal(next,raw,'raw buffers changed in '+old.id);
  if(old.surveyed){oldBytes+=bytes;newBytes+=size;}
}
if(!retro&&!a.packed)assert(newBytes<oldBytes,'expected smaller Ultra buffers');
else assert(newBytes<=oldBytes);
console.log('PASS',retro?'Retro':'Ultra',a.rows.map(r=>r.id).join(','),'survey bytes',oldBytes,'=>',newBytes);
