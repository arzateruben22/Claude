// Compare the wet surface response for simulated rain, original neighborhoods
// and both street gate states. Negative control: --break-night
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const staging=process.argv.includes('--staging');
const source=(staging?'tools/city-v2/staging':'src/game/anaheim/city-v2')+'/HarborZone.ts';
const result=await build({
  stdin:{contents:readFileSync(source,'utf8'),loader:'ts',resolveDir:process.cwd()+'/src/game/anaheim'},
  plugins:[{name:'streetGate',setup(b){b.onResolve({filter:/streets-open$/},()=>({path:process.cwd()+'/src/game/streets-open.ts'}))}}],
  bundle:true,write:false,platform:'node',format:'esm',
});
const uri='data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64');
const x=-7879.2,z=-8413.75;
for(const open of [false,true]){
  globalThis.__allStreets=open;
  const {pavingWet}=await import(uri+'#'+open);
  const wet=process.argv.includes('--break-night')?((a,b,d,r)=>Math.max(.85*d,r)):pavingWet;
  for(const dusk of [0,.28,.63,1])for(const water of [0,.02,.32,.73,.97,1]){
    const original=Math.max(.85*dusk,water);
    for (const [dx,dz] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,-1]]){
      let last=0;
      for(let m=0;m<=345;m++){
        const f=wet(x+dx*m,z+dz*m,dusk,water);
        assert(f>=water&&f<=original+1e-10);
        if(!open||m>=295)assert.equal(f,original,'closed or outside');
        if(open&&m<=183)assert.equal(f,water,'Harbor dry and rain');
        assert(f>=last-1e-10,'unexpected dip');
        if(m>0)assert(f-last<.012,'wetness step > 1.2% per metre');
        last=f;
      }
    }
  }
}
console.log('PASS',staging?'staged':'runtime','6 approaches, 4 dusk values, 6 water levels, 2 gate states');
