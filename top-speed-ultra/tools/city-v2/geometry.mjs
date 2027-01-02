// Build the same Batch and StreetGraph as a streamed tile, in memory.
// Exercise all surveyed lots using the real game entry, without a browser.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {data} from './survey-source.mjs';
import {ring} from './survey-runtime.mjs';

export const map=data('anaheim/harbor-v2');
export const xz=([x,,z])=>[x,z];

export async function geometry() {
  const resolveDir=fileURLToPath(new URL('../..',import.meta.url));
  const result=await build({
    stdin:{contents:`export {StreetGraph} from './src/game/anaheim/StreetGraph';
      export {Batch} from './src/game/anaheim/StreetMesh';
      export {pavedGap} from './src/game/anaheim/KitRules';
      export {harborBuilding,finishOf} from './src/game/anaheim/city-v2/Harbor';`,resolveDir},
    bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'raw',setup(b) {
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'
        ? {contents:readFileSync(path,'utf8'), loader:'text'} : undefined);
    }}],
  });
  globalThis.__allStreets=true;
  let lib;
  try { lib=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64')); }
  catch(e) { throw Error('Could not initialise street geometry: '+e.message); }
  const graph=new lib.StreetGraph();
  const lots=map.lots;
  assert.equal(lots.length,24);
  function draw(lot,ultra,inject) {
    const b=new lib.Batch(), input=graph.data.buildings[lot.id];
    assert.deepEqual(input.slice(0,2),[lot.x,lot.z],'Lot no longer matches the source '+lot.id);
    const starts=[],glaze=b.glazing,solids=[],boxes=[],box=b.box;
    b.box=function(x,y,z,w,h,d,a,...args) {
      assert(Number.isFinite(a)&&Number.isInteger(args[0])&&Math.abs(args[0])<=0xffffff,
        lot.id+' missing angle or paint at '+[x,y,z].join(','));
      const c=Math.cos(a),s=Math.sin(a);
      solids.push(([u,v],level)=>Math.abs(level-y)<=h/2 && Math.abs((u-x)*c-(v-z)*s)<=w/2 &&
        Math.abs((u-x)*s+(v-z)*c)<=d/2);
      boxes.push({x,y,z,w,h,d,a,color:args[0]});
      box.call(this,x,y,z,w,h,d,a,...args);
    };
    b.glazing=function(...args){
      starts.push(this.pos.length/3-4);
      glaze.apply(this,args);
    };
    assert.equal(lib.harborBuilding(b,input,ultra),true,'Missing emitted geometry '+lot.id);
    if(inject)inject(b);
    const points=Array.from({length:b.pos.length/3},(_,i)=>b.pos.slice(3*i,3*i+3));
    // Include both always-visible indices and inner-ring trim in the same probes.
    const idx=b.indices.concat(b.trim);
    assert(idx.length>0 && idx.length%3===0);
    assert(points.every(v=>v.length===3&&v.every(Number.isFinite)),lot.id+' bad vertex');
    const triangles=Array.from({length:idx.length/3},(_,i)=>idx.slice(i*3,i*3+3).map(k=>points[k]));
    const panes=starts.map(i=>points.slice(i,i+4));
    return {lot,points,triangles,panes,solids,boxes,outline:ring(lot),lamps:b.lamps,finish:lib.finishOf(lot)};
  }
  return {graph,lots,draw,pavedGap:lib.pavedGap};
}
