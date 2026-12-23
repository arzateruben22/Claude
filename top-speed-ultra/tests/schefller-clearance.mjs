// node tests/schefller-clearance.mjs — the actual district and walking geometry, no DOM or GPU.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
const { outputFiles } = await build({
  stdin: { contents: `
    export { Environment, sunPosition } from './src/game/env/Environment';
    export { anaheimDate } from './src/onfoot/lot57/clock';
    export { District } from './src/game/anaheim/District';
    export { freewayBowl, stadiumX, stadiumZ } from './src/game/anaheim/FreewayBowl';
    export { CityFx } from './src/game/anaheim/CityFx';
    export { COURTS } from './src/game/anaheim/LotSurface';
    export { ORIGIN, EDGE, LOT_START, PLAN } from './src/onfoot/lot57/coords';
    export { distTo } from './src/onfoot/lot57/collide';
    export { buildStreets } from './src/onfoot/lot57/data';
    export { Kit } from './src/onfoot/lot57/geom';
    export { MeshBasicMaterial, Raycaster, Vector3 } from 'three';
    export * from './src/onfoot/schefller/plan';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false, define: { 'import.meta.env': '{}' },
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' }));
  } }],
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const { ORIGIN, EDGE, R_SIGN, BALLPARK, MAPPED_PARK, LOT_START, SCHEFLLER } = M;
const district = new M.District(), graph = district.graph;
const kit = new M.Kit(), mat = new M.MeshBasicMaterial();
const { colliders, sidewalks, palms } = M.buildStreets(kit, { paint: mat, bldGlass: mat });
const feet = M.rSignPlinths();
assert.equal(feet.length, 2);
const solids = feet.map(({ x, z, w, d, rot }) => {
  const hits = colliders.filter(c => c.on && c.k === 'box' && c.ax === x && c.az === z);
  assert.equal(hits.length, 1, 'one collider at each visible plinth');
  const [c] = hits;
  assert.equal(c.hx * 2, w); assert.equal(c.hz * 2, d);
  assert.equal(c.c, Math.cos(rot)); assert.equal(c.s, Math.sin(rot));
  assert(c.maxz < EDGE.z0, 'a plinth projects across the walking boundary');
  return c;
});
const wall = colliders.filter(c => c.on && c.k === 'poly' && c.minx === SCHEFLLER.x0 && c.maxz === SCHEFLLER.z1);
assert.equal(wall.length, 1);
assert.deepEqual([...wall[0].pts], M.schefllerRing().flat());
solids.push(wall[0]);
const room = (x, z) => Math.min(...solids.map(c => M.distTo(c, x, z, {}).d));
let walks = 0, minWalk = Infinity;
for (const points of sidewalks) for (let i = 1; i < points.length; i++) {
  const [x, z] = points[i-1], dx = points[i][0]-x, dz = points[i][1]-z;
  const steps = Math.ceil(Math.hypot(dx, dz));
  for (let j = 0; j < steps; j++) {
    const a = x+dx*j/steps, b = z+dz*j/steps;
    if (a < EDGE.x0 || a > EDGE.x1 || b < EDGE.z0 || b > -45) continue;
    minWalk = Math.min(minWalk, room(a, b));
    walks++;
  }
}
assert(walks > 300 && minWalk > 1, '2 m pavement clear: ' + minWalk);
console.log('PASS both plinths and shell,', walks, 'pavement samples, nearest centre line', minWalk.toFixed(2), 'm');

// Compare every face of the shared plan to the actual drivable strip, including junction end caps.
const localRoads = graph.links.filter(({data}) => {
  for (let i = 2; i < data.length; i += 2) {
    if (Math.abs(data[i]/10 - ORIGIN.x - BALLPARK.x) < 650 &&
        Math.abs(data[i+1]/10 - ORIGIN.z - BALLPARK.z) < 650) return true;
  }
  return false;
});
for (const [label, draw] of Object.entries({ R: M.rSign, ballpark: M.ballpark, shell: M.shell })) {
  let gap = Infinity, points = 0;
  const visit = (_kind, _hex, v) => {
    for (let i = 0; i < v.length; i += 3) {
      const x = ORIGIN.x + v[i], z = ORIGIN.z + v[i + 2];
      for (const road of localRoads) gap = Math.min(gap, road.gap(x, z));
      points++;
    }
  };
  for (let l = 0; l <= 2; l++) draw({ quad: visit, tri: visit }, l);
  assert(points > 0 && Number.isFinite(gap) && gap > 1, label + ' into the street, gap ' + gap);
  console.log('PASS', label, points, 'vertices, minimum road gap', gap.toFixed(2), 'm');
}

const palm = M.PLAZA_PALM;
assert(palms.some(p => p.x===palm.x && p.z===palm.z && p.h===palm.height));
assert(colliders.some(c => c.on && c.ax===palm.x && c.az===palm.z));
const palmGap = Math.min(...localRoads.map(r=>r.gap(ORIGIN.x+palm.x, ORIGIN.z+palm.z))) - palm.spread * .47;
assert(palmGap>1);
assert(palm.z < R_SIGN.z - 6 && palm.height > R_SIGN.height);
for (const p of palms) {
  if (p.z >= -33 || p.z <= R_SIGN.z) continue;
  const t = (p.z+33)/(palm.z+33);
  assert(Math.abs(p.x - (39.25 + (palm.x-39.25)*t))>1, 'a second foreground palm crosses the west shoe');
}
console.log('PASS landmark palm behind the sign, collider and road clearance',palmGap.toFixed(2),'m');

let samples = 0, orange = 0;
const free = (x, z) => {
  // The broad phase offers all four walls of the long median from 50 m away.
  // Require 1 m of clearance to each actual segment, including its end caps.
  for (const { ax, az, bx, bz } of graph.wallsNear(x, z, 0, 1, [])) {
    const dx = bx-ax, dz = bz-az;
    const t = Math.max(0, Math.min(1, ((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
    assert(Math.hypot(x-ax-dx*t, z-az-dz*t) > 1, 'lane blocked at ' + x + ', ' + z);
  }
  assert(room(x - ORIGIN.x, z - ORIGIN.z) > 1, 'walking collider on a traffic lane');
  samples++;
};
for (const r of localRoads) {
  if (!/Orangewood|Dupont|Rampart/.test(r.label)) continue;
  const p = r.path();
  for (let lane = 0; lane < r.lanes; lane++) {
    for (let s = 0; s <= p.len; s++) {
      const { x, z } = p.at(s, p.laneCenter(lane));
      free(x, z);
      if (r.label.includes('Orangewood')) orange++;
    }
  }
}
assert(orange > 2000);
const court = M.COURTS.find(c => LOT_START.x >= c.minX && LOT_START.x <= c.maxX && LOT_START.z >= c.minZ && LOT_START.z <= c.maxZ);
assert(court && court.boxes.length > 1);
for (const z of M.PLAN.lot.aisles) {
  for (let x = court.minX + 2; x <= court.maxX - 2; x++) free(x, ORIGIN.z + z);
}
free(LOT_START.x, LOT_START.z);
for (const {x, z, first, n} of court.boxes) {
  const near = graph.wallsNear(x, z, 0, 1, []);
  for (const side of court.walls.slice(first, first+n)) assert(near.includes(side), 'missing parking obstacle side');
}
console.log('PASS', samples, 'free lane and aisle samples including', orange, 'on Orangewood,', court.boxes.length, 'solid lot obstacles');

const cars = [], moved = new Set();
for (let i = 0; i < 600; i++) {
  district.traffic.step(1/60, i/60, cars, ORIGIN.x + R_SIGN.x, ORIGIN.z - 69, 5);
  for (const c of cars) {
    if (!c.path.label?.includes('Orangewood') || c.s <= c.ps) continue;
    assert(room(c.x-ORIGIN.x, c.z-ORIGIN.z) > 1, 'traffic collides with scenery');
    moved.add(c);
  }
}
assert(moved.size > 0);
console.log('PASS', moved.size, 'moving vehicles on Orangewood in 10 s');

// A ray through the old bowl must hit pavement, with no invisible building left there.
const down = (x,z) => new M.Raycaster(new M.Vector3(x,100,z), new M.Vector3(0,-1,0));
const pavement = kit.entries.find(e => e.name === 'roads').batch.mesh(mat, 'roads');
const oldX = ORIGIN.x + MAPPED_PARK.x, oldZ = ORIGIN.z + MAPPED_PARK.z;
district.stream(oldX, oldZ, 25);
for (const [dx,dz] of [[0,0],[-45,-40],[45,-40],[0,-85]]) {
  const x = MAPPED_PARK.x + dx, z = MAPPED_PARK.z + dz;
  assert(!colliders.some(c => c.on && c.tag === 'building' && M.distTo(c, x, z, {}).d < 0));
  const walk = down(x,z).intersectObject(pavement)[0]?.point.y;
  const drive = down(oldX + dx,oldZ + dz).intersectObjects([...district.active.values()])[0]?.point.y;
  assert(walk > 0 && walk < 0.03, 'no walk paving at ' + x + ', ' + z);
  assert(drive > -0.099 && drive < 0, 'no open drive plaza at ' + x + ', ' + z + ' (' + drive + ')');
}
pavement.geometry.dispose();
console.log('PASS old bowl is paved in both scenes');

const lights = new M.CityFx(graph, district.look);
const { position, fx, fxAnchor } = lights.mesh.geometry.attributes;
let rays = 0;
for (let i = 0; i < fx.count; i++) {
  if (fx.getX(i) !== 0 && fx.getX(i) !== 2) continue;
  const p = fx.getX(i) === 2 ? fxAnchor : position;
  const x = p.getX(i)-ORIGIN.x, z = p.getZ(i)-ORIGIN.z;
  assert(!M.onBallpark(x, z) && Math.hypot(x-R_SIGN.x, z-R_SIGN.z) > 60, 'city arc or beam on the stadium grounds');
  rays++;
}
assert(rays > 0);
console.log('PASS', rays, 'city ribbon and beam vertices clear of both sites');
lights.dispose();
district.dispose();

// The freeway sees the same low layer even before the district preview is built.
// Compare every vertex after translation, including the gate and the sign's tip.
const x0 = Math.floor(M.stadiumX/480)*480, z0 = Math.floor(M.stadiumZ/480)*480;
const distant = M.freewayBowl(x0,z0,47,()=>1), xyz = distant.geometry.attributes.position;
let i = 0;
const check = (_, colour, v) => {
  for (let j=0; j<v.length; j+=3, ++i) {
    assert(Math.abs(xyz.getX(i)+x0-ORIGIN.x-v[j]) < .001);
    assert(Math.abs(xyz.getY(i)-47-v[j+1]) < .001);
    assert(Math.abs(xyz.getZ(i)+z0-ORIGIN.z-v[j+2]) < .001);
  }
};
const compare = {quad:check,tri:check};
M.ballpark(compare,0); M.rSign(compare,0);
// (2026-12-22, the bowl from the CA-57: the far bowl also carries the concourse's lit row, FreewayBowl.ts)
M.ballpark({quad:(k,c,v)=>{ if (k==='lit') check(k,c,v); },tri:()=>{}},1);
assert.equal(i,xyz.count);
assert.equal(distant.material.map,null);
assert.equal(distant.castShadow,false);
const far = distant.geometry.index.count/3; assert(far <= 1800, 'the far bowl stays under 1,800 triangles: '+far);   // (1,658 at v97; the freeway's own R board and the lit row since)
console.log('PASS freeway silhouette',i,'shared corners,',far,'triangles, no maps or shadow pass');
distant.geometry.dispose(); distant.material.dispose();

// Real local time in the reference week. The moon must not replace a sun still above the horizon.
const env = Object.create(M.Environment.prototype);
env.venue = true;
const light = h => {
  const utc = M.anaheimDate(0, h, new Date('2026-12-22T20:30:00Z'));
  env.cur = M.sunPosition(utc);
  return env.daylight;
};
const golden = light(16+38/60), degrees = env.cur.alt * 180 / Math.PI;
assert(degrees > 0 && degrees < 2 && golden > .8 && golden < 1);
assert.equal(light(12.5),1);
assert.equal(light(20.75),0);
console.log('PASS 2026-12-20 16:38 PT, sun',degrees.toFixed(2),'degrees up, daylight',golden.toFixed(3));
