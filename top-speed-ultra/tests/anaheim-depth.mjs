// node tests/anaheim-depth.mjs [--base=1fdf06d] checks the actual lot emitter
// in isolation. A checkout with history can also compare every lot to round 2.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {basename} from 'node:path';
import {build} from 'esbuild';

async function load(ref) {
  const code=await build({
    stdin:{contents:`export {building} from './src/game/anaheim/Blocks';
      export {Batch} from './src/game/anaheim/StreetMesh';
      export {StreetGraph} from './src/game/anaheim/StreetGraph';`,resolveDir:process.cwd()},
    platform:'node',format:'esm',write:false,bundle:true,define:{'import.meta.env':'{}'},
    plugins:[{name:'lot',setup(b) {
      b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
      b.onLoad({filter:/anaheim\/(Blocks|Footprints)\.ts$/},async({path})=>{
        let contents=ref ? execFileSync('git',['show',ref+':top-speed-ultra/src/game/anaheim/'+basename(path)],{encoding:'utf8'})
          : await readFile(path,'utf8');
        if (basename(path)==='Blocks.ts') contents+='\nexport {building};';
        return {contents,loader:'ts'};
      });
    }}],
  });
  return import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].contents).toString('base64'));
}
const ref=process.argv.find(s=>s.startsWith('--base='))?.slice(7);
const {Batch,StreetGraph,building}=await load();
const prior=ref && (await load(ref)).building;
const graph=new StreetGraph();
const stats=()=>({lots:0,vertices:0,triangles:0,nearOnly:0});
const before=stats(), after=stats();
function measure(emit,lot,totals) {
  const b=new Batch();
  emit(b,graph,lot);
  if (b.pos.length) totals.lots++;
  totals.vertices+=b.pos.length/3;
  totals.triangles+=(b.indices.length+b.trim.length)/3;
  totals.nearOnly+=b.trim.length/3;
  return b;
}
let doors=0,jambs=0,canopies=0;
for(const lot of graph.data.buildings) {
  const b=measure(building,lot,after);
  const name=lot.slice(0,2).join(',');
  if (prior) {
    const old=measure(prior,lot,before);
    assert.equal(!!b.pos.length,!!old.pos.length,'lot coverage '+name);
    assert(b.pos.length<=old.pos.length && b.indices.length+b.trim.length<=old.indices.length,
      'per-lot memory increased at '+name);
  }
  // Each trim quad should drop out without deleting the primary facade.
  assert.equal(b.trim.length%6,0);
  const core=new Set(b.indices);
  for(let i=0;i<b.trim.length;i+=6) {
    const a=b.trim[i], c=b.trim[i+1], d=b.trim[i+2], p=b.pos;
    assert(!core.has(a) && !core.has(c) && !core.has(d));
    assert([0,7].includes(b.paving[a*2]));  // glazing (7: the futuristic district's tagged glazing)
    const width=Math.hypot(p[c*3]-p[a*3],p[c*3+2]-p[a*3+2]);
    const run=Math.hypot(p[d*3]-p[c*3],p[d*3+2]-p[c*3+2]);
    const rise=p[d*3+1]-p[c*3+1];
    assert(width>0 && Math.hypot(run,rise)>0,'degenerate detail '+name);
    if (p[a*3+1]===0 && width>0.35 && width<0.58 && rise>3 && b.rgb[a*3]<b.rgb[c*3]) jambs++;
    if (p[a*3+1]>0 && p[a*3+1]<0.03 && b.paving[2*a+1]>0) doors++;
    if (run>0.8 && rise>0 && width>1 && p[a*3+1]>1) canopies++;
  }
}
if (prior) console.log(ref,before);
console.log('current',after,{doors,jambs,canopies});
assert(after.lots>500 && after.nearOnly>10000);
assert(doors>200 && jambs>500 && canopies>200);
console.log('PASS facade geometry');
