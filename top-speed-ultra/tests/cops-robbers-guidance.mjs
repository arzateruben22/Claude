// node --test tests/cops-robbers-guidance.mjs
// The full-town test switch is needed here to see the Diamond Boulevard roads.
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.__allStreets=true;
const {outputFiles}=await build({
  stdin:{contents:"export * from './src/game/tagRoute'; export * from './src/game/copsRobbers'; export { StreetGraph } from './src/game/anaheim/StreetGraph'; export { walk } from './src/game/anaheim/TagBot';",resolveDir:process.cwd()},
  define:{'import.meta.env':'{}'},format:'esm',platform:'node',bundle:true,write:false,
  plugins:[{name:'raw',setup(b){b.onLoad({filter:/drive\.json$/},async({path})=>({contents:await readFile(path,'utf8'),loader:'text'}))}}]
});
const {StreetGraph,walk,edgeAhead,ringGuide,ARENA,ARENA_START,TAG,zoneMap}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const graph=new StreetGraph(), ring={...ARENA,r:TAG.RING};

test('the final Orangewood turn is visible for three seconds at 60 mph before the turn',()=>{
  const start=graph.locate(ARENA_START.x,ARENA_START.z,ARENA_START.h);
  let distance=0, early=0;
  for(let k=220;k<=360;k++){
    const w=walk(graph,start.path,start.s,k,1);
    if(!w)continue;
    const at=w.path.at(w.s,w.path.laneCenter(w.path.lanes-1));
    const pose={x:at.x,z:at.z,psi:at.h,s:w.s};
    const clue=ringGuide(graph,w.path,pose,ring);
    if(!clue?.turn)continue;
    assert.equal(clue.turn.side,'right');
    assert(clue.turn.metres<=120);
    distance++;
    if(!edgeAhead(ring,pose))early++;
  }
  console.log('Metres of direction cue',distance,'before the old warning',early);
  assert(distance>=81&&early>=65);
});

test('an early cue needs a legal open road, and driving back into the ring needs no cue',()=>{
  const p={x:0,z:280,psi:0,s:150}, circle={x:0,z:0,r:500};
  const path={id:-1,len:200,heading:()=>0};
  const cross={len:170,heading:()=>-Math.PI/2,laneCenter:()=>0,at:()=>({x:-70,z:330})};
  const exit={from:2,to:3,lanes:2,path:()=>cross,label:'Avenue',closed:true};
  const city={links:[{from:1,to:2}],nodes:new Map([[2,[exit]]])};
  assert.equal(ringGuide(city,path,p,circle),null);
  exit.closed=false;
  assert.deepEqual(ringGuide(city,path,p,circle),{edge:220,turn:{side:'right',metres:50}});
  assert.equal(ringGuide(city,path,{...p,psi:Math.PI},circle),null);
  exit.closed=true;
  assert.deepEqual(ringGuide(city,path,{...p,z:372},circle),{edge:130,turn:null});
});

test('the map points inward past every edge and hides the arrow after re-entry',()=>{
  const rotations=[];
  const ctx=new Proxy({rotate:angle=>rotations.push(angle)}, {get:(obj,key)=>obj[key]??(()=>{})});
  for (const [x,y] of [[1,0],[0,1],[-1,0],[0,-1]]) {
    for(const d of [501,499]) zoneMap(ctx,()=>[50+x*d,62+y*d],100,1,1,ring);
  }
  assert.deepEqual(rotations,[0,Math.PI/2,Math.PI,-Math.PI/2]);
});
