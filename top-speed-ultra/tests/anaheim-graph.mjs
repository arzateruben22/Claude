// Exercise the same baked map and city objects as the browser, without WebGL.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const result = await build({
  stdin: { contents: "export * from './src/game/anaheim/District'; export { Network } from './src/game/world/Network'; export { Batch } from './src/game/anaheim/StreetMesh'; export * from './src/game/settings'; export * from './src/game/anaheim/Signals'; export { CarPhysics } from './src/game/vehicle/Physics'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const { Network, Batch, District, CarPhysics, CITY_STARTS, ANAHEIM_EXITS, canDrive, approaches, streetSlots } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
const city = new District();
const {graph} = city;
let maxBytes = 0, maxFaces = 0;
function check(at,ramp) {
  const {path,s,lane} = city.start(at,ramp);
  const p = path.at(s,path.laneCenter(lane));
  assert([p.x,p.z,p.h,s].every(Number.isFinite), 'bad pose');
  assert.ok(graph.near(p.x,p.z).length);
  assert.ok(!/Disney|Magic Way|Angels|Ducks/i.test(path.label));
  city.stream(p.x,p.z,30);
  assert.equal(city.group.children.length,25);
  assert.ok(city.group.children.every(mesh => mesh.geometry.attributes.position.count > 0));
  let bytes = 0, faces = 0;
  for (const mesh of city.group.children) {
    for (const a of Object.values(mesh.geometry.attributes)) bytes += a.array.byteLength;
    const {index,attributes}=mesh.geometry;
    bytes+=index?.array.byteLength ?? 0;
    faces+=(index?.count ?? attributes.position.count)/3;
    if (index) {
      assert(index.count%3===0);
      assert(index.array.every(i=>i<attributes.position.count),'bad street triangle index');
    }
  }
  maxBytes = Math.max(bytes,maxBytes); maxFaces = Math.max(faces,maxFaces);
  console.log(at.label || ramp, path.label, p.x.toFixed(1),p.z.toFixed(1), 'heading',p.h.toFixed(2));
  return p;
}
for (const [id,[x,z]] of Object.entries(ANAHEIM_EXITS)) {
  const p = check({ x:x/10,z:z/10,h:0 },+id);
  assert.ok(Math.hypot(p.x-x/10,p.z-z/10)<20, id);
}
for (const start of CITY_STARTS) {
  const p = check(start);
  assert.ok(Math.hypot(p.x-start.x,p.z-start.z)<15, start.label);
}
assert.deepEqual(graph.data.names.filter(s => /Disney|Magic Way|Angels|Ducks/i.test(s)),[]);
for (let t = 0; t < 72; t+=0.5) assert(!(canDrive(0,t) && canDrive(Math.PI/2,t)));
assert(canDrive(0,0) && canDrive(Math.PI/2,18));
console.log('Peak across starts and exit terminals:',maxBytes,'geometry bytes,',maxFaces,'triangles');
assert(maxBytes < 12 * 1024 * 1024);
const car = new CarPhysics();
for (const at of CITY_STARTS.slice(0,2)) {
  let {path,s,lane} = city.start(at);
  const distance = new Set();
  car.placeAt(path,s,path.laneCenter(lane),10);
  for (let i=0;i<120*12;i++) {
    car.step(1/120,{steer:0,throttle:0.16,brake:0,handbrake:false},path,graph);
    const q = graph.locate(car.x,car.z,car.psi,path);
    path = q.path; car.s = q.s; car.d = q.d; distance.add(path.id);
    assert.ok(Number.isFinite(car.x + car.z) && graph.near(car.x,car.z).length);
  }
  const travel = Math.hypot(car.x-at.x,car.z-at.z);
  console.log(at.label,'12 s travel',travel.toFixed(2),'m',distance.size,'links');
  assert(travel > 95);
}
const heights = [];
let maxGrade = 0;
const groups = new Map();
let km = 0, signals = 0;
for (const road of graph.links) {
  const p = road.path();
  assert.ok(p.len > 0 && Number.isFinite(p.len));
  for (let i=0; i<p.n; i++) {
    heights.push(p.ys[i]);
    maxGrade = Math.max(maxGrade,Math.abs(p.ss[i]));
    const y = city.group.matrix.elements;
    const meshY = y[1]*p.xs[i]+y[9]*p.zs[i]+y[13];
    assert(Math.abs(p.ys[i]-meshY)<0.001, 'road/tile grade disagreement');
  }
  km += p.len/1000;
  for (const approach of approaches(graph,road)) {
    const {path,stopLeft} = approach;
    assert(path.len>=25 && road.label!=='Lot 57','driveway or short signal');
    assert.equal(stopLeft,road.twoWay ? 0 : path.edgeL);
    const node = path.id%2===0 ? road.from : road.to;
    if (!groups.has(node)) groups.set(node,[]);
    groups.get(node).push(approach);
    signals++;
  }
  assert.ok(graph.near(p.xs[0],p.zs[0]).includes(road));
}
const low = heights.reduce((a,b)=>Math.min(a,b)), high = heights.reduce((a,b)=>Math.max(a,b));
assert(high-low>10 && maxGrade < 0.005);
console.log('Street elevations',low.toFixed(2),'to',high.toFixed(2),'m, maximum grade', (maxGrade*100).toFixed(3)+'%');
assert(signals > 100);
let crossPairs = 0, throughPairs = 0;
function checkPhases(apps) {
  for (const [i,a] of apps.entries()) for (const b of apps.slice(i+1)) {
    const angle = a.path.heading(a.path.len-11) - b.path.heading(b.path.len-11);
    const same = canDrive(a.phaseHeading,0)===canDrive(b.phaseHeading,0);
    if (Math.abs(Math.cos(angle))<0.57) {
      assert(!same,'overlapping cross greens on '+a.path.label); crossPairs++;
    } else if (Math.abs(Math.cos(angle))>0.9) {
      assert(same,'split phases on '+a.path.label); throughPairs++;
    }
  }
}
for (const apps of groups.values()) checkPhases(apps);
console.log(signals,'signal approaches,',crossPairs,'cross pairs,',throughPairs,'through pairs');
assert(crossPairs>100 && throughPairs>10);
console.log(km.toFixed(2), 'km', graph.links.length, 'links,', Object.keys(ANAHEIM_EXITS).length, 'ramps,', graph.data.buildings.length,'footprints');
// Traverse every legal direction from each menu start. An undirected graph can
// appear connected while leaving a player trapped beside an outbound carriageway.
const required = ['Lincoln Avenue','Anaheim Boulevard','Harbor Boulevard','Katella Avenue',
  'Ball Road','Gene Autry Way','State College Boulevard','Orangewood Avenue','The City Drive','Lot 57'];
for (const start of CITY_STARTS) {
  const {path} = city.start(start);
  const link = graph.links[Math.floor((-path.id-1)/2)];
  const queue = [path.id%2===0 ? link.from : link.to], seen = new Set(), roads = new Set();
  while (queue.length) {
    const node = queue.pop();
    if (seen.has(node)) continue;
    seen.add(node);
    for (const road of graph.nodes.get(node) ?? []) {
      if (road.from !== node && !road.twoWay) continue;
      roads.add(road);
      queue.push(road.from === node ? road.to : road.from);
    }
  }
  for (const name of required) assert([...roads].some(r => r.label.includes(name)), start.label+' to '+name);
  console.log(start.label,'directed access to',roads.size,'links, including all',required.length,'corridors');
}
const roads = [], start = CITY_STARTS[1];
const stopped = new Set(), departed = new Set(), parked = new Set();
for (let i=0; i<120*90; i++) {
  const time = i/120;
  city.traffic.step(1/120,time,roads,start.x,start.z,3);
  assert(roads.length<=32);
  if (!(i%12)) for (const c of roads) {
    assert([c.x,c.z,c.v,c.h,c.d,c.s].every(Number.isFinite));
    assert(Math.abs(c.y-c.path.height(c.s))<0.001, 'traffic floating off its lane');
    if (c.v0 === 0) {
      const link = graph.links[Math.floor((-c.path.id-1)/2)];
      assert((link.twoWay ? link.lanes/2 : link.lanes)>=2,'parked in only through lane');
      parked.add(c.id);
    }
    if (c.v0 > 0 && c.v < 0.2 && Math.abs(c.path.len-c.s-20.5)<0.9 && !canDrive(c.h,time)) stopped.add(c.id);
    if (c.v > 1 && stopped.has(c.id)) departed.add(c.id);
  }
}
console.log('90 s:',city.traffic.turns,'turns,',stopped.size,'red-light stops,',departed.size,'restarts,',parked.size,'parked');
assert(city.traffic.turns && stopped.size && departed.size && parked.size);
city.dispose();

// Every exit must land on a connected, graded strip under every lane.
// CA-22's two disconnected ends must stay on the freeway graph instead.
for (const id of [339,1016]) assert(!(id in ANAHEIM_EXITS));
// Collect just the rendered edge stripes, not the dashed lane dividers.
class Edges extends Batch {
  lines = [];
  strip(p,a,b,l,r,y,_color,_blend,l0=l,r0=r) {
    if (y!==0.014 || ![0.13,0.18,0.20].some(w=>Math.abs(r-l-w)<0.002)) return;
    this.lines.push({path:p,u:p.at(a,(l+r)/2),v:p.at(b,(l+r)/2)});
    // Keep the straight-ahead clearance guard and check the drawn taper too.
    if (l0!==l || r0!==r) this.lines.push({path:p,u:p.at(a,(l0+r0)/2),v:p.at(b,(l+r)/2)});
  }
}
const side = (p,a,b) => (a.x-p.x)*(b.z-p.z)-(b.x-p.x)*(a.z-p.z);
const crosses = (a,b) => side(a.u,b.u,b.v)*side(a.v,b.u,b.v)<0 && side(b.u,a.u,a.v)*side(b.v,a.u,a.v)<0;
const net = await Network.load();
// The City Drive North crosses the mouth of 472. Probe the actual 4 m
// physics radius, including the first few millimetres off the centreline.
{
  const district = new District(undefined, undefined, net), graph = district.graph;
  const spur = graph.ramps.find(link => link.departure.ramp.id === 472);
  const path = spur.path();
  for (const d of [-.01, 0, .01]) {
    const car = new CarPhysics();
    car.placeAt(path, 1, d, 12);
    for (let i = 0; i < 60; i++) {
      car.step(1/120, { steer:0, throttle:0, brake:0, handbrake:false }, path, graph);
    }
    assert.equal(car.impacts.length, 0, 'false curb on 472 at d=' + d);
    assert(car.s > 6.5 && car.vx > 11, '472 blocked at d=' + d);
  }
  // The outer curb well past the junction must still stop a car.
  const car = new CarPhysics();
  car.placeAt(path, 58, spur.width - .5, 12);
  car.step(1/120, { steer:0, throttle:0, brake:0, handbrake:false }, path, graph);
  assert(path.project(car.x,car.z,58).d < spur.width - .8, '472 lost its outer curb');
  district.dispose();
}
crossPairs = throughPairs = 0;
let joins = 0, worstGap = 0, worstHeading = 0, worstStep = 0;
for (const [id,[x,z,end]] of Object.entries(ANAHEIM_EXITS)) {
  const ramp = net.paths[id], s = Math.min(ramp.end,end)-30;
  const district = new District(ramp,ramp.at(s,0)), g = district.graph;
  const link = g.entry;
  assert(link && link.lanes === ramp.lanes, id);
  const entry = link.path();
  assert(g.nodes.get(link.to).some(other => other!==link && (other.from===link.to || other.twoWay)), id);
  checkPhases(g.nodes.get(link.to).flatMap(road => approaches(g,road)
    .filter(a => (a.path.id%2===0 ? road.from : road.to) === link.to)));
  const edges = new Edges();
  for (const road of g.nodes.get(link.to)) for (const [tile,links] of g.cells) {
    if (links.includes(road)) edges.road(road,tile,g);
  }
  const stripes = edges.lines.filter(line=>line.path===entry);
  const street = edges.lines.filter(line=>line.path!==entry);
  assert(stripes.length && street.length && !stripes.some(a=>street.some(b=>crosses(a,b))), 'crossed stripes on '+id);
  const terminal = entry.sample(entry.len);
  assert(Math.hypot(terminal.x-x/10,terminal.z-z/10)<0.5, id);
  for (let lane=0; lane<ramp.lanes; lane++) {
    const car = new CarPhysics();
    car.placeAt(ramp,s,ramp.laneCenter(lane),12);
    const q = entry.project(car.x,car.z,entry.len/2), point = entry.at(q.s,q.d);
    worstGap = Math.max(worstGap,Math.hypot(point.x-car.x,point.z-car.z));
    worstHeading = Math.max(worstHeading,Math.acos(Math.cos(point.h-car.psi))*180/Math.PI);
    car.s = q.s; car.d = q.d;
    let path = entry;
    for (let step=0; step<30; step++) {
      const y = car.y;
      car.step(1/120,{steer:0,throttle:0,brake:0,handbrake:false},path,g);
      const hit = g.locate(car.x,car.z,car.psi,path);
      path = hit.path; car.s = hit.s; car.d = hit.d;
      worstStep = Math.max(worstStep,Math.abs(y-car.y));
    }
    assert(car.vx>11, 'curb across exit '+id);
  }
  joins++; district.dispose();
}
console.log(joins,'continuous entries,','worst projected gap',worstGap.toFixed(4),
  'm, yaw',worstHeading.toFixed(2),'degrees, vertical step',worstStep.toFixed(4),'m');
console.log('Active entry terminals:',crossPairs,'cross pairs,',throughPairs,'through pairs');
assert.equal(joins,35);
assert(worstGap<0.1 && worstHeading<1.5 && worstStep<0.01);

// Ramp edge paint must clear both outside stripes and lane dividers on
// intersecting streets, including crossings away from a junction node.
class Markings extends Batch {
  lines=[];
  strip(p,a,b,l,r,y,_color,_blend,l0=l,r0=r) {
    if (y!==0.014) return;
    const d=(l+r)/2;
    this.lines.push({p,d,u:p.at(a,d),v:p.at(b,d)});
    if (l0!==l || r0!==r) this.lines.push({p,d,u:p.at(a,(l0+r0)/2),v:p.at(b,d)});
  }
}
let signCount=0, badPoles=0, junctions=0, crossings=0, closest=Infinity;
for (const id of [0,...Object.keys(ANAHEIM_EXITS).map(Number)]) {
  const r=net.paths[id], anchor=id ? r.at(Math.min(ANAHEIM_EXITS[id][2],r.end)-30,0) : undefined;
  const district=new District(id ? r : undefined,anchor,net), g=district.graph;
  const slots=streetSlots(g);
  for(const {u,v,width} of slots.values()) {
    assert(u>=0 && u+width<=1 && (1-v)*1024+40<=880,'street labels overwrite venue art');
  }
  for(const ramp of g.ramps) assert(slots.has(ramp.label+'  ↑'),'missing destination '+ramp.label);
  for(const road of g.links) for(const {cross} of approaches(g,road)) if(cross)
    assert(slots.has(cross),'missing street label '+cross);
  for (const road of id ? [g.entry] : g.ramps) {
    const b=new Markings(), p=road.path();
    for (const [tile,links] of g.cells) if (links.includes(road)) {
      for (const l of links) b.road(l,tile,g);
    }
    const edges=b.lines.filter(l=>l.p===p && Math.abs(l.d)>p.edgeR);
    assert(edges.length>=8, 'missing approach markings on '+(id||road.departure.ramp.id));
    crossings+=b.lines.filter(o=>o.p!==p && edges.some(l=>crosses(l,o))).length;
    junctions++;
    if (road.departure) {
      assert(road.sign);
      const pt=p.at(road.sign.s,road.sign.offset);
      let clearance=Infinity;
      for (const l of g.near(pt.x,pt.z)) {
        const path=l.path(), q=path.project(pt.x,pt.z,path.len/2);
        const centre=path.sample(Math.min(path.len,Math.max(0,q.s)));
        clearance=Math.min(clearance,Math.hypot(pt.x-centre.x,pt.z-centre.z)-l.width);
      }
      signCount++;
      if (clearance<1.5) badPoles++;
      closest=Math.min(closest,clearance);
    }
  }
  district.dispose();
}
console.log({junctions,crossings,signCount,badPoles,closest});
assert.equal(junctions,83); assert.equal(crossings,0);
assert.equal(signCount,48); assert.equal(badPoles,0);
