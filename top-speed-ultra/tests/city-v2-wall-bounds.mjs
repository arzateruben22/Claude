// node tests/city-v2-wall-bounds.mjs --self-test [--replay]
// Compare the actual 10 cm and 40 cm pass/fail queries in Harbor against
// the full lot scan. Instrument a bundled test copy only.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const injected=`
  const evaluate=nearWalls(near);
  const queries=[];
  if(globalThis.groups)globalThis.groups.push({near,queries});
  const check=(x,z,d)=>{
    if(globalThis.groups)queries.push(x,z,d);
    const hit=evaluate(x,z,d);
    const exact=wallGap(near,x,z)<d;
    const counts=globalThis.stats[d];
    counts[+hit]++;
    if(hit!==exact)throw Error('Clearance mismatch at '+[x,z,d]);
    return hit;
  };
  // The 40 cm and road checks can reject every occupied plot before
  // the 10 cm test. Also exercise occupied points directly at each lot.
  if(near.lots.length){
    const {o,x,z}=near.lots[0];
    for(const d of [.1,.4]){
      const px=o?o[0]:x,pz=o?o[1]:z;
      const hit=evaluate(px,pz,d);
      if(hit!==(wallGap(near,px,pz)<d))throw Error('Occupied point mismatch');
      globalThis.probes[d][+hit]++;
    }
  }
  return check;
`;
const bundle=await build({stdin:{contents:`
  export {rawWalls} from './src/game/anaheim/Frontage';
  export {nearWalls} from './tools/city-v2/diagnostic/WallBounds';
  export {wallGap} from './src/game/anaheim/KitRules';
  export {District} from './src/game/anaheim/District';
  export {TILE} from './src/game/anaheim/StreetGraph';`,resolveDir:process.cwd()},
  format:'cjs',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'bounds-check',setup(b){
    b.onLoad({filter:/Frontage\.ts$/},({path})=>({
      contents:readFileSync(path,'utf8')
        .replace("    const venue = venueNear(cx, cz, 34);",`
    const venue = venueNear(cx, cz, 34);
    const close = !STREETS_CLOSED && near.lots.length && harborRange(cx,cz)<1900
      ? verify(near) : (x:number,z:number,gap:number)=>wallGap(near,x,z)<gap;`)
        .replace('wallGap(near, x, z) < 0.4','close(x,z,0.4)')
        .replace('wallGap(near, q.x, q.z) < 0.1','close(q.x,q.z,0.1)')+
        "\nimport {nearWalls} from '../../../tools/city-v2/diagnostic/WallBounds';"+
        '\nexport {rawWalls};function verify(near){'+injected+'}',loader:'ts'}));
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?
      {contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}]});
globalThis.__allStreets=true;
globalThis.probes={0.1:[0,0],0.4:[0,0]};
globalThis.stats={0.1:[0,0],0.4:[0,0]};
if(process.argv.includes('--replay'))globalThis.groups=[];
const mod={};
new Function('module',bundle.outputFiles[0].text)(mod);
const {District,rawWalls,TILE,nearWalls,wallGap}=mod.exports;
const city=new District();
let cells=0;
try{
  for(const id of city.graph.cells.keys()){
    const j=Math.round(id/1000),i=id-1000*j;
    if(Math.hypot((i+.5)*TILE+7879.2,(j+.5)*TILE+8413.75)<2000){
      rawWalls(city.graph,id);
      cells++;
    }
  }
  assert(cells>50);
  for(const d of [.1,.4]){
    assert(stats[d][0]>20000);
    assert(probes[d][1]>100);
    assert(stats[d].every((n,i)=>n+probes[d][i]>0));
  }
  assert(stats[.4][1]>500);
  console.log('Additional occupied-point probes',probes);
  console.log('Harbor cells',cells,'clear and occupied',stats);
}finally{city.dispose()}
function edges(broken){
  const l={x:0,z:0,c:.6,s:.8,hw:2,hd:1,r:Math.sqrt(5),o:null};
  for(const o of [null,[2,0, 9,0, 9,1, 3,1, 3,6, 2,6, 2,0]]){
    const near={lots:[{...l,o}],fix:[]};
    const check=nearWalls(near);
    for(const d of [.1,.4])for(const delta of [-1e-8,0,1e-8]){
      for(const [x,z] of [[2+d+delta,-1],[9+d+delta,.5],[2.2,.5],[5,5],[0,0],[0,2+d+delta],[-.8,1.4]]){
        assert.equal(check(x,z,broken?0:d),wallGap(near,x,z)<d,'edge distance');
      }
    }
  }
}
edges(false);
if(process.argv.includes('--self-test')){
  assert.throws(()=>edges(true),/edge distance/);
  console.log('Rejected a missing clearance margin');
}

// Cold filter per plot, no clock calls inside a query and no timed tests
// for drawing, memory or frame rate. Keep a separate full route check.
if(globalThis.groups){
  const cpu=()=>{const {user,system}=process.threadCpuUsage();return (user+system)/1000};
  const run=bounded=>{
    let hits=0;
    const start=cpu();
    for(const {near,queries:q} of groups){
      const check=bounded?nearWalls(near):(x,z,gap)=>wallGap(near,x,z)<gap;
      for(let i=0;i<q.length;i+=3)hits+=+check(q[i],q[i+1],q[i+2]);
    }
    const elapsed=cpu()-start;
    assert.equal(hits,stats[.1][1]+stats[.4][1]);
    return elapsed;
  };
  console.log('Full scan, bounded scan in CPU ms, three warm-ups, then twelve pairs');
  for(let i=0;i<15;i++){
    const pair=i%2?[true,false]:[false,true];
    const times=pair.map(run);
    console.log(i,...(i%2?times.reverse():times).map(n=>n.toFixed(3)));
  }
}
