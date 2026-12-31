// node tests/city-v2-loader.mjs [--src=tests/out/city-v2/studio-src]
// Exercise the actual entry to the streamed frontage with an unavailable
// module as well as a genuine first load. No DOM, GPU or network needed.
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const root=resolve(process.argv.find(a=>a.startsWith('--src='))?.slice(6)??'.');
async function bundle(failure){
  const result=await build({
    stdin:{contents:"export * from './src/game/anaheim/city-v2/HarborLoader';",resolveDir:root},
    platform:'node',bundle:true,format:'esm',write:false,define:{'import.meta.env':'{}'},
    plugins:[{name:'observe',setup(b){
      b.onLoad({filter:/[/\\]city-v2[/\\]Harbor\.ts$/},({path})=>({
        contents:'globalThis.__numberOfLoads++;\n'+(failure?'throw Error("absent file"); export const harborBuilding = undefined;':readFileSync(path,'utf8')),
        loader:'ts'
      }));
      b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'
        ? {contents:readFileSync(path,'utf8'),loader:'text'} : undefined);
    }}]
  });
  return 'data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64');
}
const normal=await bundle(false);
for(const [uri,open,failure] of [[normal,false,false],[normal,true,false],[await bundle(true),true,true]]){
  globalThis.__allStreets=open;
  globalThis.__numberOfLoads=0;
  const lib=await import(uri+'#'+open);
  assert.equal(lib.approachHarbor(-5141,-8388),undefined);
  assert.equal(lib.approachHarbor(-7879,-9464),undefined);
  assert.equal(lib.harborBuilding,undefined);
  assert.equal(globalThis.__numberOfLoads,0);
  const a=lib.approachHarbor(-7891,-9390);
  assert.equal(a,lib.approachHarbor(-7879,-8414));
  if(!open) assert.equal(a,undefined);
  else assert(a instanceof Promise);
  await a;
  assert.equal(typeof lib.harborBuilding,open&&!failure?'function':'undefined');
  for(let i=0;i<60;i++)await lib.approachHarbor(-7879,-8414);
  assert.equal(globalThis.__numberOfLoads,Number(open));
  console.log(open?failure?'missing chunk':'open start':'closed launch','module evaluations',globalThis.__numberOfLoads);
}
