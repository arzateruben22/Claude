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
const {Network,District,StreetGraph,ANAHEIM_EXITS,roadPose,localHeight,STEP,CARS,applyCar,tuneFor,CarPhysics}=game;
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

test('no gap is too thin to stop a car, at any step and from any phase',()=>{
  for(const gap of [.02,.1,.3,.7,2]) {
    // Two roads 5.35 m to each side, the kerb's allowance included, with this much bare ground between them.
    const r=new Roads({version:1,strips:[[5,5,0,0,0,0,0,900],[5,5,1070+gap*100,0,0,1070+gap*100,0,900]]});
    for(let from=5.349;from>5.1;from-=.017) for(let to=5.351+gap;to<5.6+gap;to+=.017) {
      const a={x:from,y:0,z:4}, b={x:to,y:0,z:4.3};
      assert(r.covers(a) && r.covers(b));
      assert(!r.permits(a,b) && !r.permits(b,a),JSON.stringify({gap,from,to}));
    }
  }
  // The same two roads touching: nothing in the way.
  const r=new Roads({version:1,strips:[[5,5,0,0,0,0,0,900],[5,5,1070,0,0,1070,0,900]]});
  assert(r.permits({x:3,y:0,z:4},{x:9,y:0,z:5}));
  // The step the reviewers drove through the 91's median: 0.9 m in a tenth of a second, over a 0.70 m gap.
  const y=net.near(24574.54,37830.64,20,[]).map(h=>h.path.height(h.s)).find(y=>roads.covers({x:24574.54,y,z:37830.64}));
  const a={x:24574.54,y,z:37830.64}, b={x:24573.96,y,z:37831.32};
  assert(roads.covers(a) && roads.covers(b));
  assert(!roads.permits(a,b));
});

test('no single step crosses a barrier the game has, on any freeway or ramp',()=>{
  let tried=0; const through=[];
  for(const p of net.paths) for(const side of ['L','R']) for(let i=4;(i+4)*STEP<p.end;i+=9) {
    // (not in the last metres of ramp 979 and its like, which fold back on themselves)
    if(![-1,0,1,2].every(k=>net.hasWall(p,i+k,side)) || Math.cos(p.hs[i+2]-p.hs[i-1])<.8) continue;
    const g=side==='L'?-1:1, e=side==='L'?p.paveL:p.paveR, s=(i+.5)*STEP, y=p.at(s,e).y;
    const at=d=>({...p.at(s,e+g*d),y}), a=at(-.9);
    // Where a ramp has come down to Anaheim's streets, the game goes by the streets' kerbs.
    if(graph.near(a.x,a.z).some(l=>l.gap(a.x,a.z)<2)) continue;
    // The barrier's face is 0.35 m out. The first pavement behind it is where the shortest step comes down.
    let d=.55; while(d<5 && !roads.covers(at(d))) d+=.05;
    if(d>=5 || !roads.covers(a)) continue;
    for(const more of [.01,.4,1.5]) if(roads.covers(at(d+more))) { tried++; if(roads.permits(a,at(d+more))) through.push([p.id,s,side,+(d+more).toFixed(2)]); }
  }
  console.log({tried,through:through.length});
  assert.deepEqual(through.slice(0,8),[]);
  assert(tried>10000);
});

test('no single step crosses a planted divider, a kerb island or a parked row in a venue lot',()=>{
  const [base,east,south]=data.plane;
  let tried=0;
  for(const [n,{obstacles}] of data.lots.entries()) for(const [k,box] of obstacles.entries()) {
    const corners=[];
    for(let i=0;i<box.length;i++) for(let j=i+1;j<box.length;j++) {
      const [a,b,c]=box[i],[p,q,r]=box[j], D=a*q-b*p;
      if(Math.abs(D)<1e-6) continue;
      const x=(c*q-b*r)/D, z=(a*r-c*p)/D;
      if(box.every(([u,v,w])=>u*x+v*z>=w-1e-3)) corners.push([x,z]);
    }
    const [cx,cz]=[0,1].map(m=>corners.reduce((s,p)=>s+p[m],0)/corners.length);
    const [thick,u,v]=box.map(([u,v,w])=>[Math.max(...corners.map(p=>u*p[0]+v*p[1]-w)),u,v]).sort((a,b)=>a[0]-b[0])[0];
    const at=d=>{ const x=cx+u*d, z=cz+v*d; return {x,z,y:base+east*x+south*z}; };
    for(let near=.01;near<1;near+=.13) for(let far=.01;far<1;far+=.13) {
      const a=at(-thick/2-near), b=at(thick/2+far);
      if(!roads.covers(a) || !roads.covers(b)) continue;
      tried++;
      assert(!roads.permits(a,b),JSON.stringify({n,k,thick,near,far}));
    }
  }
  console.log({tried});
  assert(tried>500);
});

test('the real car may cross every kind of opening: leaving, joining and between carriageways, at ten messages a second',()=>{
  applyCar(tuneFor(CARS[0],'survival'));
  const open=[];
  for(const p of net.paths) for(let s=30;s<p.end-60;s+=12) for(const g of [-1,1]) if(!net.hasWall(p,s/STEP,g<0?'L':'R')) open.push([p,s,g]);
  let drives=0, crossed=0, steps=0; const refused=[];
  for(let k=0;k<open.length;k+=Math.ceil(open.length/500)) for(const [turn,v] of [[.12,30],[.35,14]]) for(const every of [12,36]) {
    const [p,s,g]=open[k], edge=g<0?p.paveL:p.paveR, car=new CarPhysics();
    car.placeAt(p,s-10,edge-g*3,v); car.psi-=g*turn;
    let last;
    drives++;
    for(let j=0;j<=240;j++) {
      if(j%every===0) {
        // The game puts the car on whichever road is under it.
        const under=net.near(car.x,car.z,1,[]).filter(h=>h.d>=h.path.paveL && h.d<=h.path.paveR && Math.abs(h.path.height(h.s)-car.y)<1.5);
        const on=under.find(h=>h.path===p) ?? under[0], q={x:car.x,y:on?.path.height(on.s) ?? car.y,z:car.z};
        if(!roads.covers(q)) break;                     // past the end of what this path alone can tell: the game would hand over
        if(last) { steps++; if(!roads.permits(last,q)) refused.push([p.id,s,g,turn,j]); }
        last=q;
      }
      car.step(1/120,{steer:0,throttle:.2,brake:0,handbrake:false},p,net);
    }
    if(Math.abs(car.d)>Math.abs(edge)+1) crossed++;
  }
  console.log({openings:open.length,drives,crossed,steps,refused:refused.length});
  assert.deepEqual(refused.slice(0,8),[]);
  assert(crossed>drives/3);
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
