// node tests/social-data.mjs — protocol, timing, disqualification and resource lifecycle without a browser.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';

const outfile = 'tests/out/social/modules.mjs';
await build({ stdin: {contents:`
  export * from './src/game/mileRun.ts';
  export * from './src/game/ghostFile.ts';
`, resolveDir:process.cwd()}, bundle:true, platform:'node', format:'esm', outfile });
const game = await import(pathToFileURL(outfile));
const { MileRun, bestGhost, parseGhost, encodeGhost, GHOST_LIMIT } = game;
const store = new Map();
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
const route = { at:(s,d)=>({x:d,y:0,z:s,h:0}) };
let mesh, released = 0;
const adopt = (m,on) => {
  if(on){
    assert.ok(m.geometry.index.count>0);
    m.geometry.addEventListener('dispose',()=>released++);
    mesh=m;
  } else mesh=null;
};
function simulate(speed, ghost) {
  const run = new MileRun(route,0,0,ghost,adopt), messages=[];
  for(let tick=1;tick<=14401;tick++){
    const s=speed*tick/120;
    if(!run.step(route,s,0,false,msg=>messages.push(msg)))break;
    run.frame(s,0);
    if(tick===240 && ghost){
      assert.equal(mesh.visible,true);
      assert.ok(Math.abs(mesh.position.z-96)<.1);
    }
  }
  run.dispose();
  return messages;
}
assert.equal(bestGhost(),null);
const first = simulate(48,null);
assert.equal(first.length,4); assert.match(first[3],/New best/);
const best = bestGhost();
assert.equal(best.ms,33533);
assert.deepEqual(parseGhost(encodeGhost(best)),best);
assert.equal(mesh,undefined);
const second = simulate(24,best);
assert.match(second[3],/behind/);
assert.equal(mesh,null);
assert.deepEqual(bestGhost(),best);
assert.match(simulate(60,best)[3],/ahead.*New best/);
assert.equal(released,2);
assert.equal(bestGhost().ms,26825);
for(const [path,auto] of [[route,true],[{},false]]) {
  const run = new MileRun(route,0,0,null,adopt);
  assert.equal(run.step(path,0,0,auto,()=>{}),false);
}
assert.match(simulate(0,null)[0],/cancelled/);
const malformed=['', '{}', '{', ' '.repeat(GHOST_LIMIT+1), encodeGhost(best).replace('405N-GT','405N-XX'), encodeGhost({...best,ms:1}), encodeGhost({...best,ms:Infinity}), encodeGhost({...best,samples:[]})];
for(const [at,value] of [[1,999],[2,16000],[10,.2],[9,{}],[20,'player'],[best.samples.length-2,42]]){
  const samples=[...best.samples]; samples[at]=value; malformed.push(encodeGhost({...best,samples}));
}
for(const s of malformed)assert.equal(parseGhost(s),null);
console.log('PASS: best replay, faster/slower splits, disposal, auto/route/timeout cancellation, '+malformed.length+' malformed inputs rejected');
