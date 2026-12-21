// node --test tests/online-roads.mjs — server-only checks on the game map
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {bakeRoads,testRun} from '../server/drive/bake-roads.mjs';

const bundle = await build({
  entryPoints:['server/drive/roads.ts'], platform:'node', bundle:true,
  format:'esm', write:false, metafile:true,
});
assert(Object.keys(bundle.metafile.inputs).every(file=>file.startsWith('server/')));
const {Roads} = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const data = await bakeRoads(), roads = new Roads(data), at = testRun(data);

test('every mapped carriageway, ramp, Anaheim link and turnaround has a valid centre',()=>{
  assert(data.attribution.every(s=>s.includes('OpenStreetMap') && s.includes('ODbL')));
  assert(data.streets>=1267 && data.turns-data.streets>=971 && data.strips.length>data.turns);
  for (const [id,strip] of data.strips.entries()) {
    const i=2+3*Math.floor((strip.length-2)/6);
    const p={x:strip[i]/100,y:strip[i+1]/100,z:strip[i+2]/100};
    assert(roads.covers(p),'missing centre of strip '+id);
  }
});

test('CA-91 West at 100 mph through five lanes including a one-packet loss',()=>{
  for (const lane of [-2,-1,0,1,2]) {
    const start=at(0,lane*3.66), end=at(20,lane*3.66);
    assert(Math.abs(Math.hypot(end.x-start.x,end.z-start.z)-894.08)<.1);
    let prev=start;
    for(let i=1;i<=200;i++) {
      if (i%20===7) continue;
      const p=at(i/10,lane*3.66);
      assert(roads.permits(prev,p));
      prev=p;
    }
  }
});

test('a short hop across the freeway median is illegal even when both endpoints are paved',()=>{
  const here=at(5,-10), across=at(5,-26);
  assert(roads.covers(here) && roads.covers(across));
  assert(!roads.covers(at(5,-17)));
  assert(!roads.permits(here,across));
  assert(!roads.permits(across,here));
});

test('reject unpaved, wrong-deck, nonfinite and out-of-range coordinates',()=>{
  const p=at(10);
  for(const bad of [at(10,40), {...p,y:p.y+4}, {...p,y:p.y-4}, {...p,x:Infinity},
      {...p,z:NaN}, {...p,y:null}, {...p,x:-80000},null]) {
    assert.equal(roads.covers(bad),false);
    assert.equal(roads.permits(p,bad),false);
    assert.equal(roads.permits(bad,p),false);
  }
  assert(!roads.permits(p,at(20)));
});

test('venue parking aisles extend past graph ends, with the planted dividers intact',()=>{
  const [base,east,south]=data.plane;
  const point=(x,z)=>({x,z,y:base+east*x+south*z});
  for (const [x,z,median] of [[-5088,-8303,-8313],[-6612,-9395,-9384.8]]) {
    assert(roads.covers(point(x,z)));
    assert(!roads.covers(point(x,median)));
  }
});

test('empty, incompatible or unbounded map input fails closed',()=>{
  assert.throws(()=>new Roads({version:1,strips:[]}));
  assert.throws(()=>new Roads({...data,version:2}));
  assert.throws(()=>new Roads({...data,strips:[[5,5,0,0,0,1000000,0,0]]}));
});
