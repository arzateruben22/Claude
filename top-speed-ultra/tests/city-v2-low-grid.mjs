// node tests/city-v2-low-grid.mjs [--self-test]
// Compare every side-street height input to the original district-wide
// index, including null rows and the Float32 roundoff at every 20 m mark.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
const bundle=await build({stdin:{contents:`
  export {lows,wallGrid,LOWS} from './src/game/anaheim/Frontage';
  export {District} from './src/game/anaheim/District';`,resolveDir:process.cwd()},
  format:'cjs',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'probe',setup(b){
    b.onLoad({filter:/Frontage\.ts$/},({path})=>({
      contents:readFileSync(path,'utf8')+'\nexport {lows,wallGrid,LOWS};',loader:'ts'}));
    b.onLoad({filter:/\.json$/},({path,suffix})=>suffix==='?raw'?
      {contents:readFileSync(path,'utf8'),loader:'text'}:undefined);
  }}]});
function run(open,order,broken=false){
  globalThis.__allStreets=open;
  const api={};
  new Function('module',bundle.outputFiles[0].text)(api);
  const {District,LOWS,lows,wallGrid}=api.exports;
  const city=new District(),g=city.graph;
  try{
    const roads=[...new Set([...g.cells.values()].flat())].filter(r=>r.label&&!r.departure&&!r.arrival);
    const distance=r=>Math.hypot(r.data[2]/10+7879.2,r.data[3]/10+8413.75);
    roads.sort((a,b)=>distance(a)-distance(b));
    if(order==='away')roads.reverse();
    const localFirst=order!=='away'&&open;
    const sample=localFirst?roads.filter(r=>distance(r)<1300):roads.slice(0,1);
    if(order==='reverse')sample.reverse();
    for(const road of sample)lows(g,road);
    const initial=LOWS.get(g);
    assert.equal(!!initial.lazy,localFirst);
    const first=initial.grid.size;
    let points=0;
    for(const road of order==='reverse'?roads.reverse():roads)lows(g,road);
    const all=wallGrid(g.cells.values());
    if(localFirst)assert(first>0&&first<all.grid.size);
    for(const road of roads){
      const expected=lows(g,road,all),actual=lows(g,road);
      if(broken&&actual)actual[0]=0;
      assert.deepEqual(actual,expected,'height input mismatch '+road.id);
      points+=actual?.length??0;
    }
    assert(points>0&&roads.length>1000);
    console.log(open?'Open':'Closed',order,roads.length,'roads',points,'samples',
      first,'initial buckets of',all.grid.size,initial.grid.size,'after traversal');
  }finally{city.dispose()}
}
run(true,'normal');
run(true,'reverse');
run(true,'away');
run(false,'normal');
if(process.argv.includes('--self-test')){
  assert.throws(()=>run(true,'normal',true),/height input mismatch/);
  console.log('Rejected an altered side-street distance.');
}
