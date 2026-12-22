// node --test tests/online-roads.mjs — server-only checks on the game map
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {resolve} from 'node:path';
import {bakeRoads,mappedGame,testRun} from '../server/drive/bake-roads.mjs';

const bundle = await build({
  entryPoints:['server/drive/roads.ts'], platform:'node', bundle:true,
  format:'esm', write:false, metafile:true,
});
assert(Object.keys(bundle.metafile.inputs).every(file=>file.startsWith('server/')));
const {Roads} = await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
// DRIVE_GAME_ROOT can be a second expanded Anaheim checkout. Keep the
// authority and projection code under test, swap only the actual game map.
const game=await mappedGame(process.env.DRIVE_GAME_ROOT ? resolve(process.env.DRIVE_GAME_ROOT) : undefined);
const data=await bakeRoads(game), roads=new Roads(data), at=testRun(data);
const {Network,District,StreetGraph,ANAHEIM_EXITS,roadPose,localHeight,STEP}=game;
const net=await Network.load(), graph=new StreetGraph(undefined,undefined,net);
function driver(city,path,s,d=0,lift=0) {
  const a=path.at(s,d);
  return {city,path,phys:{...a,y:a.y+lift+(city?.lift??0),s,altitude:lift}};
}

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

test('every lane of every freeway and street, with the actual parking mouths and flare widths',()=>{
  let freeway=0, city=0, tapers=0;
  const missing=[];
  for (const p of net.paths) {
    for (let i=0;i*STEP<p.end;i++) for (let lane=0;lane<p.lanes;lane++) {
      const pt=p.at(i*STEP,p.laneCenter(lane));
      if (!roads.covers(pt)) missing.push(['freeway',p.id,i,lane]);
      freeway++;
    }
  }
  for (const link of graph.links) {
    const p=link.path(), d=link.departure;
    for (let s=0;s<p.end;s+=STEP) {
      for (let lane=0;lane<p.lanes;lane++) {
        const a=p.at(s,p.laneCenter(lane));
        const u=d?Math.min(1,Math.max(0,(d.ramp.project(a.x,a.z,s+(d.start??0)).s-(d.start??0))/d.station)):0;
        if (d) a.y+=d.rise*u*u*(3-2*u);
        if (!roads.covers(a)) missing.push(['street',link.id,s,lane]);
        city++;
      }
      const w=link.halfWidth(s);
      if (w<=link.width+.1) continue;
      for (const side of [-1,1]) {
        const a=p.at(s,side*(w-.25));
        if (d) {
          const u=Math.min(1,Math.max(0,(d.ramp.project(a.x,a.z,s+(d.start??0)).s-(d.start??0))/d.station));
          a.y+=d.rise*u*u*(3-2*u);
        }
        if (!roads.covers(a)) missing.push(['taper',link.id,s,side]);
        tapers++;
      }
    }
  }
  console.log({freeway,city,tapers,missing:missing.length});
  assert.deepEqual(missing.slice(0,12),[]);
  assert(freeway>900000 && city>200000 && tapers>0);
  // Interpolate only this span's measured width, not the widest part of
  // the whole street. A taper must not open the sidewalk further down.
  const model={version:1,strips:[[5,5,0,0,0,0,0,1000]],widths:{0:[5,2]}};
  const r=new Roads(model);
  assert(r.covers({x:4,y:0,z:0}) && !r.covers({x:4,y:0,z:9}));
  assert.throws(()=>new Roads({...model,widths:{0:[5,-1]}}));
});

test('all off-ramp seams and returns use the shared datum, even from opposite extremes',()=>{
  let crossings=0, pairs=0, worst=0, jumps=0;
  const anchors=[];
  const spot=graph.links[880].path();
  for (const [id,exit] of Object.entries(ANAHEIM_EXITS)) {
    const ramp=net.paths[id], seam=Math.min(ramp.end,exit[2])-30;
    const anchor=ramp.at(seam,0);
    const city=new District(ramp,anchor,net);
    anchors.push({base:city.graph.base,city:{graph:{base:city.graph.base,links:[],ramps:[]},lift:0}});
    let prev;
    for (let s=Math.max(0,seam-125);s<seam;s+=1) {
      const g=driver(null,ramp,s);
      g.approach={city,ramp};
      const a=roadPose(g);
      assert(roads.covers(a),'approach '+id+' at '+s);
      if (prev) assert(roads.permits(prev,a),'approach gap '+id+' at '+s);
      assert(Math.abs(localHeight(g,a)-g.phys.y)<.01,'inverse '+id+' at '+s);
      prev=a;
    }
    const link=city.graph.entry,path=link.path();
    for(let s=link.arrival.station;s<path.len;s+=1) {
      const g=driver(city,path,s), a=roadPose(g);
      assert(roads.permits(prev,a),'entry '+id+' at '+s);
      worst=Math.max(worst,Math.abs(prev.y-a.y));
      prev=a;
    }
    const lift=3.5, flying=driver(null,ramp,Math.max(0,seam-4),0,lift);
    const airborne=roadPose(flying);
    assert(airborne.lift===lift && roads.covers(airborne));
    assert(Math.abs(localHeight(flying,airborne)-flying.phys.y)<.01);
    jumps++;
    crossings++;
    city.dispose();
  }
  anchors.sort((a,b)=>a.base-b.base);
  const low=anchors[0],high=anchors.at(-1);
  const spread=high.base-low.base;
  assert(spread>9);
  for(const a of anchors) for (const b of anchors) {
    if (a===b) continue;
    const one=driver(a.city,spot,58,spot.laneCenter(1)), other=driver(b.city,spot,58,spot.laneCenter(1));
    one.phys.y+=a.base-graph.base;
    other.phys.y+=b.base-graph.base;
    const wire=roadPose(one);
    assert(Math.abs(wire.y-roadPose(other).y)<1e-5);
    assert(roads.covers(wire));
    assert(Math.abs(localHeight(other,wire)-other.phys.y)<1e-5);
    pairs++;
  }
  assert(crossings>=22 && pairs===crossings*(crossings-1));
  console.log({crossings,pairs,jumps,spread,worst});
});

test('every freeway entrance stays continuous when driven from either extreme local elevation',()=>{
  const anchors=Object.entries(ANAHEIM_EXITS).map(([id,row])=>{
    const ramp=net.paths[id];
    return ramp.at(Math.min(row[2],ramp.end)-30,0);
  }).sort((a,b)=>a.y-data.plane[1]*a.x-data.plane[2]*a.z-(b.y-data.plane[1]*b.x-data.plane[2]*b.z));
  let returns=0;
  for(const anchor of [anchors[0],anchors.at(-1)]) {
    const district={graph:new StreetGraph(anchor,undefined,net),lift:0};
    for(const link of district.graph.ramps) {
      const d=link.departure, road=link.path(), start=d.start??0;
      let prev;
      for(let s=0;s<d.station;s+=1) {
        const p=road.at(s,0);
        const u=Math.min(1,Math.max(0,(d.ramp.project(p.x,p.z,s+start).s-start)/d.station));
        district.lift=d.rise*u*u*(3-2*u);
        const g=driver(district,road,s), a=roadPose(g);
        assert(roads.covers(a),'departure '+d.ramp.id+' at '+s);
        if (prev) assert(roads.permits(prev,a),'entrance gap '+d.ramp.id+' at '+s);
        assert(Math.abs(localHeight(g,a)-g.phys.y)<.1,'inverse departure '+d.ramp.id+' at '+s);
        prev=a;
      }
      assert(roads.permits(prev,roadPose(driver(null,d.ramp,start+d.station))),'landing '+d.ramp.id);
      returns++;
    }
  }
  assert(returns>=62);
  console.log({returns});
});

test('a reset can recenter on pavement or rejoin only at the correct terminal',()=>{
  const a=at(1);
  assert(roads.reset(a,{...at(1.1),v:0}));
  assert(!roads.reset(a,{...at(2),v:0}));
  assert(!roads.reset(a,{...at(1.1),v:15}));
  assert(!roads.reset(at(1,-10),{...at(1,-26),v:0}));
  assert(data.rejoins.length>0);
  let checked=0;
  for(const gate of data.rejoins) for(const target of gate.targets) {
    assert(roads.reset(gate,target),'rejoin '+JSON.stringify([gate,target]));
    if (Math.hypot(gate.x-target.x,gate.z-target.z)>120) {
      assert(!roads.permits(gate,target));
      assert(!roads.reset(a,target));
      checked++;
    }
  }
  assert(checked>0);
  console.log({gates:data.rejoins.length,longRejoins:checked});
});
