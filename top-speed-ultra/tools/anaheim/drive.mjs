// node tools/anaheim/drive.mjs — derive the offline Free Drive layer from the checked-in Overture extracts.
// Decimetres throughout, including the keys used to join the slices. No network requests.
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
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
function collect(src) {
  for (const s of src.seg) {
    const cls = (src.dict.cls ?? src.dict.seg)[s.c], name = src.dict.name[s.n] ?? '';
    if (!['primary', 'secondary', 'tertiary'].includes(cls) && !/Claudina|Wright Circle|Dupont|Anaheim Way/.test(name)) continue;
    const points = unpack(s.p);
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
for (const e of edges) for (const key of [e.slice(2, 4).join(), e.slice(-2).join()]) {
  if (!at.has(key)) at.set(key, []);
  at.get(key).push(e);
}
const kept = new Set(), stack = [edges.at(-1)];
while (stack.length) {
  const edge = stack.pop();
  if (kept.has(edge)) continue;
  kept.add(edge);
  stack.push(...at.get(edge.slice(2, 4).join()), ...at.get(edge.slice(-2).join()));
}
const roads = edges.filter(e => kept.has(e));
for (const road of ['Harbor','Anaheim Blvd','Lincoln','Katella','Orangewood','State College','Gene Autry','Ball Road','City Drive']) {
  assert(roads.some(e => names[e[0]].replace('Boulevard','Blvd').includes(road)), 'Disconnected ' + road);
}
const exits = {};
for (const name of ['freeway-link','sportsbar-freeway-link']) for (const { ramp_paths, terminal } of read(name).exits) {
  exits[ramp_paths.at(-1)] = [Math.round(terminal.x * 10), Math.round(terminal.z * 10)];
}
// SR-22 reaches The City Drive south of the clipped map. Transfer at its two signed exits
// to the actual, northern continuation, leaving the unmapped section out of the game.
for (const id of [339, 1016]) exits[id] = [-56027, -71450];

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
const walls = resort.landuse.filter(s => resort.dict.lu[s.c] === 'theme_park').map(s => unpack(s.p).flat());
const output = JSON.stringify({ attribution: city.attribution, names, roads, exits, buildings, walls });
writeFileSync(file('drive'), output + '\n');
console.log(roads.length, 'links,', Object.keys(exits).length, 'exit ramps,', buildings.length, 'footprints,', walls.length, 'walled sites,', output.length, 'bytes');
