// Test night arrivals together with the actual signal-controlled crossing instances.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
const result=await build({
  stdin:{contents:`export {District} from './src/game/anaheim/District';
  `,resolveDir:process.cwd()},
  format:'esm',platform:'node',bundle:true,write:false,define:{'import.meta.env':'{}'},
  plugins:[{name:'raw',setup(b) {
    b.onLoad({filter:/drive\.json$/},async ({path})=>({contents:await readFile(path,'utf8'),loader:'text'}));
  }}],
});
const {District}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const city=new District();
const {walkers,junctions}=city, {mesh}=walkers, a=mesh.instanceMatrix.array;
let samples=0;
for(const [x,z] of [[-6595,-9352],[-5141,-8394]]) {
  city.stream(x,z,30);
  for(let tick=0;tick<=720;tick++) {
    const t=tick/10;
    walkers.update(junctions,t,x,z,0,0);
    const n=mesh.count, original=a.slice(0,16*n);
    assert(n>0);
    for(const [night,density,people] of [[0,9,2],[0,2.2,2],[1,0,0],[1,2.2,2],[1,5,4],[1,9,6]]) {
      walkers.update(junctions,t,x,z,night,density);
      assert.equal(mesh.count,n+people*8);
      assert.deepEqual(a.subarray(0,16*n),original);
      assert(mesh.count<=160);
      for(let i=n*16;i<mesh.count*16;i+=128) {
        assert(a[i+13]>=1.23 && a[i+13]<1.33);
        for(let j=n*16;j<i;j+=128) assert(Math.hypot(a[i+12]-a[j+12],a[i+14]-a[j+14])>0.88);
      }
      samples++;
    }
  }
  walkers.update(new Map(),0,x,z,1,9,false);
  assert.equal(mesh.count,0,'no new batch on High');
  walkers.update(new Map(),0,x,z,1,9,true);
  assert.equal(mesh.count,48);
}
walkers.update(new Map(),0,0,0,1,9,true);
assert.equal(mesh.count,0);
city.dispose();
console.log('PASS day and night venues, unchanged crossings and density',samples);
