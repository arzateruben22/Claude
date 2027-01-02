// node tests/chad-hair-roots.mjs --self-test
// Test generated control surfaces before skinning. A fine stroke can start
// within a larger lock which in turn enters the scalp. Follow that chain.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {Box3,Ray,Vector3} from 'three';
import {build} from 'esbuild';

const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    import {headSurface} from './src/onfoot/chad/head';
    import {Surface} from './src/onfoot/chad/mesh';
    export function sample(tier){const s=new Surface();headSurface(s,tier);return s}
  `},bundle:true,platform:'node',format:'cjs',write:false,
  plugins:[{name:'raw-head',setup(b){
    b.onLoad({filter:/chad\/head\.ts$/},({path})=>({
      contents:readFileSync(path,'utf8')+'\nexport {headSurface};',loader:'ts'}));
  }}],
});
const mod={};
new Function('module',bundle.outputFiles[0].text)(mod);
function check(tier,broken){
  const {p,i,ranges}=mod.exports.sample(tier);
  const scalp=ranges.find(a=>a.part==='skin');
  const locks=ranges.filter(a=>a.part==='wave');
  assert(locks.length>0);
  const points=Array.from({length:p.length/3},(_,j)=>new Vector3().fromArray(p,j*3));
  const which=new Int32Array(points.length).fill(-1);
  // Include the two sealed rims of the head, skip beard and eyebrow hairs.
  const rimEnd=ranges.find(a=>a.start>=scalp.end)?.start;
  which.fill(0,scalp.start,rimEnd);
  locks.forEach(({start,end},index)=>{
    which.fill(index+1,start,end);
    if(broken&&index===(tier==='ultra'?40:0))for(let k=start;k<end;k++)points[k].y+=.45;
  });
  const solids=Array.from({length:locks.length+1},()=>({box:new Box3(),faces:[]}));
  for(let j=0;j<i.length;j+=3){
    const idx=which[i[j]];
    if(idx<0)continue;
    const a=points[i[j]],b=points[i[j+1]],c=points[i[j+2]];
    const solid=solids[idx];
    solid.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    solid.faces.push([a,b,c]);
  }
  const ray=new Ray(),hit=new Vector3();
  const directions=[[.017,.023,1],[.77,.029,.38]].map(v=>new Vector3(...v).normalize());
  function inside(s,v){
    if(!s.box.containsPoint(v))return false;
    for(const d of directions){
      ray.set(v,d);
      let crossings=0;
      for(const [a,b,c] of s.faces){
        if(ray.intersectTriangle(a,b,c,false,hit))crossings++;
      }
      if(crossings%2!==1)return false;
    }
    return true;
  }
  const joined=new Set([0]),pending=new Set(locks.map((_,j)=>j+1));
  const links=[];
  for(const parent of joined){
    next:for(const child of pending){
      if(!solids[parent].box.intersectsBox(solids[child].box))continue;
      const {start,end}=locks[child-1];
      for(let k=start;k<end;k++)if(inside(solids[parent],points[k])){
        joined.add(child);pending.delete(child);links.push([child-1,parent-1]);continue next;
      }
    }
  }
  console.log(tier,broken?'detached':'intact',joined.size-1,'of',locks.length,'direct',links.filter(x=>x[1]<0).length,'unconfirmed',[...pending].map(n=>n-1));
  if(!broken&&tier==='ultra'){
    assert(locks.length>53);
    console.log('Crown connections, -1 is the head',links.filter(([j])=>j===40||j===53));
  }
  assert.equal(pending.size,0,'Unconfirmed hair attachment');
}
for(const tier of ['ultra','retro','mid','far']){
  check(tier,false);
  if(process.argv.includes('--self-test'))assert.throws(()=>check(tier,true),/Unconfirmed hair attachment/);
}
