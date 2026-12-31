// Build the same Batch and StreetGraph as a streamed tile, in memory.
// No browser. Public QA uses the runtime module, private --staging can
// instead check the two standalone models before integration.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {data} from './survey-source.mjs';
import {ring} from './survey-runtime.mjs';

export const map=data('anaheim/harbor-v2');
export const xz=([x,,z])=>[x,z];

export async function geometry(staging) {
  const resolveDir=fileURLToPath(new URL('../..',import.meta.url));
  const dir=staging?'./tools/city-v2/staging':'./src/game/anaheim/city-v2';
  const integrated=existsSync(resolveDir+'/'+dir+'/Harbor.ts');
  if(!staging)assert(integrated,'Harbor runtime has not been integrated');
  const entries=integrated ? "export {harborBuilding,finishOf} from '"+dir+"/Harbor';" :
    "export {diner} from '"+dir+"/Diner'; export {motel} from '"+dir+"/Motel';";
  const result=await build({
    stdin:{contents:`export {StreetGraph} from './src/game/anaheim/StreetGraph';
      export {Batch} from './src/game/anaheim/StreetMesh';
      export {pavedGap} from './src/game/anaheim/KitRules';`+entries,resolveDir},
    bundle:true,platform:'node',format:'esm',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'raw',setup(b) {
      if(staging)b.onResolve({filter:/^\.\.\//},args=>{
        if(args.resolveDir!==resolve(resolveDir,dir)||existsSync(resolve(args.resolveDir,args.path)))return;
        // Staged modules keep the imports they will have after integration.
        return b.resolve(resolve(resolveDir,'src/game/anaheim/city-v2',args.path),{kind:args.kind,resolveDir});
      });
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'
        ? {contents:readFileSync(path,'utf8'), loader:'text'} : undefined);
    }}],
  });
  globalThis.__allStreets=true;
  let lib;
  try { lib=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64')); }
  catch(e) { throw Error('Could not initialise street geometry: '+e.message); }
  const graph=new lib.StreetGraph();
  const lots=integrated ? map.lots : map.lots.filter(l=>l.id===3868||l.id===3869);
  assert.equal(lots.length,integrated?24:2);
  if(staging)console.log('STAGING. Only '+lots.length+' models checked. Runtime integration NOT PROVEN.');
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
    if(integrated)assert.equal(lib.harborBuilding(b,input,ultra),true,'Missing emitted geometry '+lot.id);
    else (lot.id===3868?lib.motel:lib.diner)(b,lot,ultra);
    if(inject)inject(b);
    const points=Array.from({length:b.pos.length/3},(_,i)=>b.pos.slice(3*i,3*i+3));
    // Include both always-visible indices and inner-ring trim in the same probes.
    const idx=b.indices.concat(b.trim);
    assert(idx.length>0 && idx.length%3===0);
    assert(points.every(v=>v.length===3&&v.every(Number.isFinite)),lot.id+' bad vertex');
    const triangles=Array.from({length:idx.length/3},(_,i)=>idx.slice(i*3,i*3+3).map(k=>points[k]));
    const panes=starts.map(i=>points.slice(i,i+4));
    return {lot,points,triangles,panes,solids,boxes,outline:ring(lot),lamps:b.lamps,finish:lib.finishOf?.(lot)};
  }
  return {graph,lots,draw,pavedGap:lib.pavedGap};
}
