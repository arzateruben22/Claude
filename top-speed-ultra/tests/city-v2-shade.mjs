// Geometry checks use the generated mesh vertices, including the palm's
// true root rather than the wind-bent crown in the planting instance.
// node tests/city-v2-shade.mjs [--src=<isolated game root>] [--break-root]
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {build} from 'esbuild';

const root=resolve(process.argv.find(s=>s.startsWith('--src='))?.slice(6)??'.');
const script=await build({
  stdin:{resolveDir:root,contents:`
    export {StreetGraph,key} from './src/game/anaheim/StreetGraph';
    export {Batch,streetMaterial} from './src/game/anaheim/StreetMesh';
    export {streetside} from './src/game/anaheim/Blocks';
    export {HARBOR_SHADE} from './src/game/anaheim/city-v2/HarborShade';
    export {harborBuilding} from './src/game/anaheim/city-v2/Harbor';`},
  bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}],
});
async function load(open){
  globalThis.__allStreets=open;
  try{
    return await import('data:text/javascript;base64,'+Buffer.from(script.outputFiles[0].contents).toString('base64')+'#'+open);
  }catch(e){throw new Error(e.message)}
}

assert.equal((await load(false)).HARBOR_SHADE,'');
const {HARBOR_SHADE:shade,StreetGraph,key,Batch,streetside,streetMaterial,harborBuilding}=await load(true);
const shader={uniforms:{},vertexShader:'',fragmentShader:'#include <lights_fragment_end>\n#include <opaque_fragment>'};
streetMaterial({value:0},{value:true}).onBeforeCompile(shader);
assert.match(shade,/urbanHarbor && urbanDetail && urbanRetro < .5 && urbanBare < 1. && urbanNight < .49/);
assert.doesNotMatch(shade,/\b(uniform|varying|texture\w*|discard|gl_FragDepth|for|while)\b/);
assert.ok(shader.fragmentShader.includes(shade),'missing shade in the actual street material');
assert.ok(shader.fragmentShader.indexOf(shade)<shader.fragmentShader.indexOf('vec3 spill'),'lamp spill must remain intact');
assert.match(shade,/clamp\(-dot\(q,sun\)/,'palm shadow must run away from the sun');
assert.match(shade,/hit = p \+ urbanSun\.xz/,'test overhead cover toward the sun');
assert.match(shade,/castK = .*\(1\. - urbanDay\)/,'Planting already draws the daytime palm cast');

const [ox,oz]=[7879.2,8413.75],soil=[],foundations=[],feet=[],decks=[];
class Probe extends Batch {
  box(x,y,z,w,h,d,a,...rest){
    if(y-h*.5<.09)foundations.push([x+ox,z+oz,w*.5,d*.5,a]);
    super.box(x,y,z,w,h,d,a,...rest);
  }
  quad(c,...v){
    const points=[0,3,6,9].map(i=>[v[i]+ox,v[i+2]+oz,v[i+1]]);
    if(c===0x574639 && points.every(p=>p[2]===-.024))soil.push([(v[0]+v[6])/2+ox,(v[2]+v[8])/2+oz]);
    if(points[0][2]===0 && points[1][2]===0 && points[2][2]>4)
      feet.push([(v[0]+v[3])/2+ox,(v[2]+v[5])/2+oz]);
    if(points.every(p=>Math.abs(p[2]-3.13)<.001) && points[0][0]<29 && points[0][1]>-78)
      decks.push(points);
    super.quad(c,...v);
  }
}
const vectors=code=>[...code.matchAll(/vec[24]\(([-.\d, ]+)\)/g)].map(m=>m[1].split(',').map(Number));
const roots=vectors(shade.split('vec2 root =')[1].split(';')[0]);
const boxes=vectors(shade.split('vec4 foot =')[1].split('vec2 rim =')[0]).filter(v=>v.length===4);
assert.equal(roots.length,6);
assert.equal(boxes.length,6);
const graph=new StreetGraph();
for(const tile of new Set(roots.map(([x,z])=>key(x-ox,z-oz)))){
  const batch=new Probe();
  batch.harborDetail=true;
  for(const road of graph.cells.get(tile)??[])streetside(batch,road,tile,graph,[]);
}
const {lots}=JSON.parse(readFileSync(resolve(root,'src/data/anaheim/harbor-v2.json'),'utf8'));
for(const id of [3868,3869]){
  const lot=lots.find(l=>l.id===id);
  assert.ok(harborBuilding(new Probe(),[lot.x,lot.z],true));
}
if(process.argv.includes('--break-root'))roots[0][0]+=.18;
const error=(actual,target)=>Math.hypot(...target.map((v,i)=>actual[i]-v));
const nearest=(list,target)=>Math.min(...list.map(p=>error(p,target)));
const drift=Math.max(...roots.map(root=>nearest(soil,root)));
assert.ok(drift<.002,'palm shadow detached from trunk by '+drift+' m');
for(const [i,box] of boxes.entries()){
  const target=[...box,i===0?-.77:i===1?-.76:0];
  assert.ok(nearest(foundations,target)<.002,'no matching sign or planter at '+box);
}
for(const z of [-37.25,-24.15,-14.61]){
  assert.ok(shade.includes('p.y+'+-z));
  assert.ok(nearest(feet,[30.4+.094,z])<.002,'missing V support at '+z);
}
assert.equal(decks.length,2);
for(const [a,b,c,d] of decks){
  const z=(a[1]+b[1])/2;
  const lip=(z< -64.95?27.5+.02439*(z+64.95):28+.01695*(z+59.05))-1.51;
  assert.ok(Math.abs((c[0]+d[0])/2-lip)<.002,'projected balcony lip misses the wall');
  assert.ok(Math.abs(error(a,d)-1.51)<.002,'balcony projection depth changed');
}
console.log('PASS 6 palm contacts, 2 signs, 4 planters, 3 V feet, 2 gallery spans. Peak palm offset',
  drift.toFixed(4),'m. Closed source empty, Ultra gates and sun direction checked.');
