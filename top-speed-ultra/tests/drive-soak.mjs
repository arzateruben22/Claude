// Node only. Exercise the shipping sampler at known frame rates independently of a browser clock.
import {build} from 'esbuild';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const bundle=await build({entryPoints:['src/game/DriveSoak.ts'],write:false,bundle:true,platform:'node',format:'esm'});
const {DriveSoak}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
function minute(run,ms=20){
  for(let i=0;i<60000;i+=ms)run.frame(ms,225,32,1.25,run.elapsed/40);
}
test('ten minutes of full render intervals and no more',()=>{
  const run=new DriveSoak('Ultra');
  run.frame(0,0,0,0,0);
  for(let i=0;i<10;i++)minute(run);
  assert.equal(run.elapsed,600000);
  assert.equal(run.complete,true);
  minute(run);
  assert.equal(run.elapsed,600000);
  assert.match(run.hint,/\+0%/);
  assert.equal(run.report().split('3000 | 20.0').length,11);
  assert.match(run.report(),/WebGL estimate unavailable/);
});
test('the last two minutes are compared only with the first two, long frames kept',()=>{
  const run=new DriveSoak('Low');
  for(let i=0;i<8;i++)minute(run,i<2?20:100);
  assert.match(run.hint,/unavailable/);
  minute(run,25); minute(run,25);
  run.memory={total:108,peak:159,lost:0};
  assert.match(run.report(),/\+25% · possible heat or heavier scene/);
  assert.match(run.report(),/peak 159/);
  assert.equal(run.minutes[7].slow,600);
});
test('a pause or loss does not turn into a completed report',()=>{
  const run=new DriveSoak('Low');
  minute(run); run.stop('Context lost'); run.frame(650000,1,1,1,0);
  assert.match(run.report(),/INCOMPLETE · Context lost/);
  assert.match(run.hint,/unavailable/);
  assert.equal(run.elapsed,60000);
});
test('cruise schedule repeats each minute',()=>{
  const run=new DriveSoak('Low');
  for(let j=0;j<2;j++)for(const v of [23,28,31]) {
    assert.equal(run.cruise,v);
    for(let i=0;i<1000;i++)run.frame(20,12,12,1,0);
  }
});
