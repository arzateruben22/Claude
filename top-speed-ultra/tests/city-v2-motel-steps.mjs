// Check both forms of the real motel generator, before merging the tile.
// --break-order swaps two emitted indices without changing vertex counts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const lot=JSON.parse(readFileSync('src/data/anaheim/harbor-v2.json','utf8')).lots.find(l=>l.id===3868);
const job=await build({stdin:{resolveDir:process.cwd(),contents:`
  export {Batch} from './src/game/anaheim/StreetMesh';
  export {motelParts} from './src/game/anaheim/city-v2/Motel';
`},platform:'node',bundle:true,format:'esm',write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b){
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?{contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}]});
globalThis.__allStreets=true;
const {Batch,motelParts}=await import('data:text/javascript;base64,'+Buffer.from(job.outputFiles[0].contents).toString('base64'));
const direct=new Batch(),idle=new Batch();
assert(motelParts(direct,lot,true,false).next().done,'Direct build yielded');
const parts=motelParts(idle,lot,true,true);
const counts=[];
for(let done=false;!done;){
  const start=idle.light.length;
  done=parts.next().done;
  counts.push(idle.light.length-start);
}
if(process.argv.includes('--break-order')){
  [idle.indices[0],idle.indices[1]]=[idle.indices[1],idle.indices[0]];
}
for(const key of ['pos','indices','trim','rgb','light','skins','paving','fine','concrete','lamps']){
  assert.deepEqual(idle[key],direct[key],key+' changed when split');
}
assert(idle.light.length>0 && idle.indices.length>0);
const peak=Math.max(...counts);
const three=Math.max(...counts.map((_,i)=>counts.slice(i,i+3).reduce((a,b)=>a+b,0)));
console.log('Motel vertices',idle.light.length,'steps',counts.length,'peak one',peak,'peak three',three);
// Three operations between consecutive clock checks in HarborAhead.
assert(peak<=1500 && three<=3000,'Unbounded work between clock checks');

// Cast a ray through both side walls of the drive. The north one is
// angled and uses the opposite winding to the south one. A reversed
// light ramp crossed the same plane three times at a shallow angle.
const points=Array.from({length:direct.pos.length/3},(_,i)=>direct.pos.slice(3*i,3*i+3));
const indices=direct.indices.concat(direct.trim);
let probes=0;
for(const [i,j] of [[24,21],[17,27]]) {
  const x=k=>(lot.x+lot.p[2*k])*.1, z=k=>(lot.z+lot.p[2*k+1])*.1;
  const line=a=>z(i)+(z(j)-z(i))*(a-x(i))/(x(j)-x(i));
  const faces=[];
  for(let k=0;k<indices.length;k+=3) {
    const tri=indices.slice(k,k+3).map(index=>points[index]);
    if(tri.every(([a,,b])=>Math.abs(b-line(a))<.001))faces.push(tri);
  }
  for(const y of [.184,.577,.913,1.438,2.617])for(let n=0;n<31;n++){
    const u=x(i)+(x(j)-x(i))*(n+.437)/31;
    let hits=0;
    for(const tri of faces) {
      let inside=false;
      for(let k=0;k<3;k++){
        const [a,b]=tri[k], [c,d]=tri[(k+1)%3];
        if((b>y)!==(d>y)&&u<a+(y-b)*(c-a)/(d-b))inside=!inside;
      }
      if(inside)hits++;
    }
    assert.equal(hits,1,'Drive wall '+i+' at '+u.toFixed(2)+', '+y+' m overlaps or has a gap');
    probes++;
  }
}
console.log('Both drive walls',probes,'single surfaces');
