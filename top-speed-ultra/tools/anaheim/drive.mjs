// node tools/anaheim/drive.mjs — derive the offline Free Drive layer from the checked-in Overture extracts.
// Decimetres throughout, including the keys used to join the slices. No network requests.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { extendGrid } from './arterials.mjs';
import { widened, widenBoulevards, setBackFronts } from './boulevards.mjs';
import { speedLimit, observedSignals } from './speed-limits.mjs';
import { appendRampCrossings, gridExits } from './grid-ramps.mjs';
const file = name => new URL('../../src/data/anaheim/' + name + '.json', import.meta.url);
const read = name => JSON.parse(readFileSync(file(name)));
const city = read('streets-city'), stadium = read('slice'), resort = read('resort-slice');
function unpack(flat) {
  const list = [];
  for (let i = 0, x = 0, z = 0; i < flat.length; i += 2) list.push([x += flat[i], z += flat[i + 1]]);
  return list;
}
const names = [''], edges = [], seen = new Set();
const inside = ([x, z]) => x >= -94200 && x <= -34100 && z >= -137500 && z <= -71450;
function add(points, name, lanes, ow) {
  if (points.length < 2 || !points.some(inside)) return;
  const ends = [points[0].join(), points.at(-1).join()].sort().join(':');
  if (seen.has(ends)) return;
  seen.add(ends);
  if (ow === -1) points.reverse();
  const label = /Disney|Magic Way|Angel|Ducks/i.test(name) ? '' : name;
  if (!names.includes(label)) names.push(label);
  edges.push([names.indexOf(label), ow ? lanes : -lanes, ...points.flat()]);
}
function collect(src, local = false) {
  for (const s of src.seg) {
    const cls = (src.dict.cls ?? src.dict.seg)[s.c], name = src.dict.name[s.n] ?? '';
    if (local) {
      if (!name || s.uc || s.tn || !['residential','living_street','unclassified'].includes(cls)) continue;
    } else if (!['primary', 'secondary', 'tertiary'].includes(cls) && !/Claudina|Wright Circle|Dupont|Anaheim Way/.test(name)) continue;
    const points = unpack(s.p);
    if (local && (!points.every(inside) || !points.some(([x,z]) =>
      Math.min(Math.hypot(x+66215,z+93426), Math.hypot(x+51380,z+83180)) < 9000))) continue;
    if (src === city && /Orangewood/.test(name) && points[0][0] === -48125) continue;
    if (src === city && /State College/.test(name) && points.every(p => p[1] >= -84201)) continue;
    if (src === stadium && !((/Orangewood/.test(name) && points[0][0] >= -48125) || /City Drive|Chapman Avenue/.test(name) ||
        (/State College/.test(name) && points.every(p => p[1] >= -84201)))) continue;
    const lanes = cls === 'primary' ? 3 : cls === 'secondary' || /Gene Autry/.test(name) ? 2 : 1;
    const breaks = new Set([0, points.length - 1]);
    for (let j = 0; j < s.k.length; j += 2) breaks.add(s.k[j]);
    // Join the venue's real parking aisle to the adjacent street.
    for (const [i, p] of points.entries()) if (p.join() === '-51618,-83181') breaks.add(i);
    let a = 0;
    for (let i = 1; i < points.length; i++) if (breaks.has(i)) {
      add(points.slice(a, i + 1), name, lanes, s.ow);
      a = i;
    }
  }
}
collect(city);
collect(stadium);
const aisle = stadium.seg.find(s => s.p[0] === -51618 && s.p[1] === -83181 && s.p[2] === 84);
add(unpack(aisle.p), 'Lot 57', 2, 0);

// Only the component reachable from the venue. Don't strand a driver on a clipped island.
const at = new Map();
function index(e) {
  for (const key of [e.slice(2, 4).join(), e.slice(-2).join()]) {
    if (!at.has(key)) at.set(key, []);
    at.get(key).push(e);
  }
}
edges.forEach(index);
const kept = new Set(), stack = [edges.at(-1)];
while (stack.length) {
  const edge = stack.pop();
  if (kept.has(edge)) continue;
  kept.add(edge);
  stack.push(...at.get(edge.slice(2, 4).join()), ...at.get(edge.slice(-2).join()));
}
// Connectors into driveways and local streets that aren't drivable here mustn't cut
// a stop line off its approach. Join matching arterial pieces across those nodes.
function chain(start) {
  const road = [...start];
  kept.delete(start);
  for (const before of [false, true]) {
    let count = 0;
    while (++count < 16) {
      const node = (before ? road.slice(2,4) : road.slice(-2)).join();
      const next = at.get(node);
      if (next.length !== 2) break;
      const peer = next.find(e => kept.has(e));
      if (!peer || peer[0] !== road[0] || peer[1] !== road[1]) break;
      const flip = (before ? peer.slice(-2) : peer.slice(2,4)).join() !== node;
      if (flip && peer[1] > 0) break;
      const coords = peer.slice(2);
      if (flip) { coords.reverse(); for (let i=0;i<coords.length;i+=2) [coords[i],coords[i+1]]=[coords[i+1],coords[i]]; }
      if (before) road.splice(2,0,...coords.slice(0,-2)); else road.push(...coords.slice(2));
      kept.delete(peer);
      if (Math.hypot(road[2]-road.at(-2),road[3]-road.at(-1)) > 2100) break;
    }
  }
  return road;
}
const roads = [];
for (const e of edges) if (kept.has(e)) roads.push(chain(e));
// Preserve the original link numbers (activities and saved routes). Append
// locals, then split only at real junctions that have become driveable.
const base = roads.length, offset = edges.length;
const bar = read('sportsbar-slice');
// The west part of aisle 415 is separated from the court by an in-game fence.
// Enter from Claudina connector 653, stop at 680 before the patio island.
const court = bar.seg[415];
assert.deepEqual(court.k.slice(-4),[4,680,5,653]);
add(unpack(court.p).slice(4).reverse(),'Claudina Court',1,0);
collect(city,true);
const locals = edges.slice(offset), localSet = new Set(locals);
locals.forEach(index);
for (const road of roads) for (let i=2; i<road.length; i+=2) {
  const hits = at.get(road.slice(i,i+2).join());
  if (hits) for (const edge of hits) if (localSet.has(edge)) stack.push(edge);
}
while (stack.length) {
  const edge = stack.pop();
  if (kept.has(edge) || !localSet.has(edge)) continue;
  kept.add(edge);
  stack.push(...at.get(edge.slice(2,4).join()),...at.get(edge.slice(-2).join()));
}
for (const edge of locals) if (kept.has(edge)) roads.push(chain(edge));
const residential = [base+1,roads.length]; // half-open, excludes the private aisle
const junctions = new Set(roads.slice(base).flatMap(e => [e.slice(2,4).join(),e.slice(-2).join()]));
for (let n=0;n<base;n++) {
  const road=roads[n];
  let first=2;
  for (let i=4;i<road.length;i+=2) {
    if (i!==road.length-2 && !junctions.has(road.slice(i,i+2).join())) continue;
    const part = [road[0],road[1],...road.slice(first,i+2)];
    if (first===2) roads[n]=part;
    else roads.push(part);
    first=i;
  }
}
for (const road of ['Harbor','Anaheim Blvd','Lincoln','Katella','Orangewood','State College','Gene Autry','Ball Road','City Drive']) {
  assert(roads.some(e => names[e[0]].replace('Boulevard','Blvd').includes(road)), 'Disconnected ' + road);
}
extendGrid(city,resort,roads,names,unpack);

const freeway = JSON.parse(readFileSync(new URL('../../src/data/oc-network.json', import.meta.url)));
const exits = {};
// A signed ramp can continue back onto a freeway after crossing an arterial. Find the
// actual crossing along the chain rather than assuming its final path ends at the street.
function nearest(ramps,x,z) {
  let best = Infinity, id, station;
  for (const ramp of ramps) {
    const p = freeway.paths[ramp].p;
    for (let i=0, a=0, b=0, s=0; i<p.length; i+=3) {
      a += p[i]; b += p[i+1];
      if (i) s += Math.hypot(p[i],p[i+1]);
      const d = Math.hypot(a-x,b-z);
      if (d < best) { best = d; id = ramp; station = Math.round(s/10); }
    }
  }
  assert(best < 250, 'Missing ramp connection');
  return [id, station];
}
for (const name of ['freeway-link','sportsbar-freeway-link']) for (const { ramp_paths, terminal } of read(name).exits) {
  const x = Math.round(terminal.x * 10), z = Math.round(terminal.z * 10);
  const [id, s] = nearest(ramp_paths,x,z);
  exits[id] = [x,z,s];
}
// Citywide Overture extract: require a directed freeway terminal, an
// identical connector on the outgoing street and the exact baked endpoint.
// Never snap to an adjacent carriageway or a road underneath an overpass.
const terminals = new Map(), nodes = unpack(city.conn);
for (const seg of city.seg) {
  const cls = city.dict.cls[seg.c];
  if (!seg.k || seg.uc || !['primary','secondary','tertiary','motorway'].includes(cls)) continue;
  const pts = unpack(seg.p);
  for (let i=0;i<seg.k.length;i+=2) {
    const v=seg.k[i], id=seg.k[i+1];
    if (pts[v].join()!==nodes[id].join()) continue;
    if (!terminals.has(id)) terminals.set(id,{exit:false,streets:[]});
    const node=terminals.get(id);
    if (cls==='motorway') {
      if (seg.ow && v===(seg.ow===1 ? pts.length-1 : 0)) node.exit=true;
    } else for (const step of seg.ow ? [seg.ow] : [-1,1]) {
      if (pts[v+step]) node.streets.push(pts[v+step]);
    }
  }
}
// I-5 to Anaheim Boulevard and Manchester, CA-57 to Ball and Lincoln.
for (const id of [929,1188,203,383,525,577,1020]) {
  let x=0,z=0;
  const p=freeway.paths[id].p;
  for (let i=0;i<p.length;i+=3) { x+=p[i]; z+=p[i+1]; }
  const valid = [...terminals].some(([n,node])=>nodes[n][0]===x && nodes[n][1]===z && node.exit &&
    node.streets.some(([u,w])=>roads.some(road=>road.some((v,i)=>i>=2 && !(i%2) && v===x && road[i+1]===z &&
      ((road[i+2]===u && road[i+3]===w) || (road[1]<0 && i>=4 && road[i-2]===u && road[i-1]===w))))));
  assert(valid,'Unmapped freeway terminal '+id);
  exits[id]=[x,z,nearest([id],x,z)[1]];
}
appendRampCrossings(city,roads);
widenBoulevards(roads,names);
Object.assign(exits,gridExits(city,roads,freeway));
// The CA-22 terminals outside the extract use 339’s return and 1016’s mapped continuation
// until the street data reaches both terminals (tools/anaheim/ca22.mjs).
for (const id of [339,1016]) assert(!(id in exits));

for (const [id, [x, z]] of Object.entries(exits)) {
  assert(roads.some(e => e.some((v, i) => i >= 2 && i % 2 === 0 && v === x && e[i+1] === z)), 'Unreachable exit ' + id);
}

// Simplify each footprint to a box aligned with its longest edge. Store no business data.
const buildings = [], centres = new Set();
for (const src of [stadium, resort, read('sportsbar-slice'), read('downtown-slice')]) for (const b of src.bld) {
  const pts = unpack(b.p);
  let heading = 0, longest = 0;
  for (const [i, [x,z]] of pts.entries()) {
    const [a,c] = pts[(i+1)%pts.length], d = Math.hypot(x-a,z-c);
    if (d > longest) { longest = d; heading = Math.atan2(z-c,x-a); }
  }
  if (longest < 80) continue;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const xs = pts.map(([x,z]) => x*cos+z*sin), zs = pts.map(([x,z]) => z*cos-x*sin);
  const u = (Math.max(...xs)+Math.min(...xs))/2, v = (Math.max(...zs)+Math.min(...zs))/2;
  const x = Math.round(u*cos-v*sin), z = Math.round(u*sin+v*cos);
  const w = Math.max(...xs)-Math.min(...xs), d = Math.max(...zs)-Math.min(...zs);
  const key = Math.round(x/80) + ':' + Math.round(z/80);
  if (centres.has(key) || w*d < 12500 || w > 2700 || d > 2700 || !inside([x,z])) continue;
  centres.add(key);
  buildings.push([x,z,Math.round(w*0.86),Math.round(d*0.86),Math.round(10*(b.h || 6)),Math.round(1000*heading)]);
}
setBackFronts(buildings);
const walls = resort.landuse.filter(s => resort.dict.lu[s.c] === 'theme_park').map(s => unpack(s.p).flat());
const speedLimits = {};
for (const [id,road] of roads.entries()) {
  const pts=[];
  for (let i=2;i<road.length;i+=2) pts.push(road.slice(i,i+2));
  const speed=speedLimit(pts,names[road[0]]);
  if (speed) speedLimits[id]=speed;
}
const output = JSON.stringify({ attribution: city.attribution, names, roads, boulevards: [...widened.keys()], residential, buildings, walls, speedLimits, observedSignals: observedSignals(roads,names) });
writeFileSync(file('drive-exits'), JSON.stringify(exits) + '\n');
writeFileSync(file('drive'), output + '\n');
console.log(roads.length, 'links,', Object.keys(exits).length, 'exit ramps,', buildings.length, 'footprints,', walls.length, 'walled sites,', output.length, 'bytes');
