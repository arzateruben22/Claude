// CPU-only. Run with node tests/drive-pacing.mjs from top-speed-ultra.
// Replay a seeded 157 mph, two-carriageway pursuit. Measure requested buffer
// updates after the first upload, including wheels, blinkers, light bars and
// paint. This estimates gl.bufferSubData payload, not actual GPU bandwidth.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { build } from 'esbuild';

const bundle = await build({
  stdin: { contents: `
    export { Traffic } from './src/game/traffic/Traffic';
    export { Path } from './src/game/world/Path';
    export { Roads } from './src/game/world/Roads';
    export { Terrain } from './src/game/world/Terrain';
    export { Vector3 } from 'three';`, resolveDir: process.cwd() },
  bundle: true, format: 'esm', write: false, platform: 'node',
});
// Canvas is a write-only target for procedural paint and ground maps here.
globalThis.document = {createElement: () => ({getContext: () => ({
  createImageData: (w,h) => ({data:new Uint8ClampedArray(w*h*4)}),
  putImageData() {},
})})};
const { Path, Traffic, Roads, Terrain, Vector3 } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64'));
const lanes = [0, 1].map(id => new Path(id, 'm', 5, new Float64Array([
  32*id, id ? 8000 : 0, 0, 32*id, 4000, 0, 32*id, id ? 0 : 8000, 0,
])));
const net = { near: (x, z) => lanes.map((path,i) => ({path, s:i ? 8000-z : z, dist:Math.abs(32*i-x)})) };
const frames = 300;
function drive() {
  const traffic = new Traffic(net);
  const player = {path:lanes[0], s:2000, d:0, v:70, vd:0, rel:0, len:4.6, wid:2, x:0, z:2000, y:0, psi:0};
  traffic.level = {perKmLane: 8, bold: 0.35};
  traffic.reseed(57);
  traffic.fill(player);
  for (let i=0; i<12; i++) traffic.spawnCop(player, 30+45*i);
  assert.ok(traffic.cops.length >= 4);
  const eye = new Vector3();
  const sha = createHash('sha256');
  let bytes=0, live=0, cars=0, copies=0;
  const versions = new Map();
  const passes = [], chip = new Map();
  for (let tick=0; tick<frames*2; tick++) {
    player.s = player.z = 2000 + tick*player.v/120;
    const previous = traffic.cars;
    traffic.step(1/120, player, tick/120, passes);
    if (traffic.cars !== previous) copies++;
    if (tick%2 === 0) continue;
    traffic.render(0.5, tick/120, eye.set(player.x, player.y, player.z));
    cars += traffic.cars.length;
    for (const m of traffic.group.children) {
      for (const a of [m.instanceMatrix, m.instanceColor]) {
        if (!a) continue;
        const used = m.count * a.itemSize;
        assert.ok(used <= a.array.length);
        // what the graphics chip holds: the first draw sends the whole buffer, later ones only what was asked for
        let gpu = chip.get(a);
        if (!gpu) chip.set(a, gpu = a.array.slice());
        else if (versions.get(a) !== a.version) {
          for (const r of a.updateRanges.length ? a.updateRanges : [{start:0, count:a.array.length}]) gpu.set(a.array.subarray(r.start, r.start+r.count), r.start);
        }
        assert.ok(Buffer.from(gpu.buffer, 0, used*4).equals(Buffer.from(a.array.buffer, a.array.byteOffset, used*4)), 'a car is drawn from old numbers');
        sha.update(new Uint8Array(a.array.buffer, a.array.byteOffset, used*4));
        if (versions.has(a)) {
          if (used) assert.ok(versions.get(a) < a.version, 'missing live update');
          if (a.updateRanges.length) {
            assert.equal(a.updateRanges.length,1);
            const range = a.updateRanges[0];
            assert.equal(range.start,0);
            assert.ok(range.count >= used);
          }
          if (versions.get(a) !== a.version) bytes += (a.updateRanges[0]?.count ?? a.array.length)*4;
          live += used*4;
        }
        versions.set(a,a.version);
        a.clearUpdateRanges();
      }
    }
  }
  return {meanCars:cars/frames, copies, bytes, live, hash:sha.digest('hex')};
}
const first = drive(), {copies, bytes, live} = first;
console.log({frames, ...first});
// The same seed gives the same drive, to the last matrix and colour. (Until 2026-12-28 this was one pinned hash of the traffic of
// 6a603f29. It said nothing about the uploads, and every intended change of how traffic drives broke it: the uploads are
// now checked by themselves, against a copy of what the graphics chip was sent.)
assert.deepEqual(drive(), first, 'the same seed drives the same');
assert.equal(copies,0);
assert.equal(bytes,live);
assert.ok(bytes < 408060848/5, 'less than 20% of the former full-capacity uploads');

// Drive to a tile at 2 m/frame. Count elevation reads in the surface
// builder, separate from the independent placement of props on top.
let samples = 0;
const landscape = {...net, ground: (x,z) => { samples++; return 10 + x*0.02 + z*0.01; }};
function approach(budget, positions) {
  const terrain = new Terrain(landscape,{drawDistance:720});
  const placements = [];
  terrain.scenery = (_,tx,tz,at) => placements.push([tx,tz,at(tx*480+153,tz*480+98)]);
  terrain.update(240,760,1000);
  const sequence = [];
  let peak = 0, total = 0;
  for (const z of positions) {
    samples = 0;
    terrain.update(240,z,budget);
    peak = Math.max(peak,samples);
    total += samples;
    sequence.push([terrain.count,placements.length,terrain.left]);
  }
  const shape = createHash('sha256');
  for (const tile of terrain.tiles.values()) {
    const mesh = tile.group.children[0];
    for (const attr of [...Object.values(mesh.geometry.attributes),mesh.geometry.index]) {
      shape.update(attr.array);
    }
  }
  return {peak,total,sequence,placements,geometry:shape.digest('hex')};
}
const travel = Array.from({length:51},(_,i) => 760+2*i);
const sync = approach(1000,travel), staged = approach(1,travel);
console.log({surfacePeakBefore:sync.peak, surfacePeakAfter:staged.peak, total:staged.total});
assert.equal(staged.total,sync.total,'same total work through a complete upgrade');
assert.equal(sync.peak,10388);
assert.ok(staged.peak < sync.peak / 4);
assert.equal(staged.geometry,sync.geometry,'all positions, normals, colours, UVs and indices');
assert.deepEqual(staged.sequence,sync.sequence,'unchanged frame of attachment');
assert.deepEqual(staged.placements,sync.placements);
const jump = approach(1,[760,775,860]);
assert.equal(jump.geometry,sync.geometry,'cold jump completes an in-progress tile');

// Probe only the chunk scheduler. Grid descriptors deliberately overlap
// cells. The stable distance order must match batch builds even on ties.
function chunks(budget) {
  const roads = Object.assign(Object.create(Roads.prototype), {
    descs: [], dgrid: new Map(), built: new Map(), scan: 0, pendingBuild: [],
    buildChunk: desc => ({desc}),
  });
  const centres = [[0,0],[160,0],[0,160],[-160,0],[0,-160],[0,400],[0,600],[0,900]];
  centres.forEach(([x,z],key) => roads.addDesc({key,x,z,r:120,path:lanes[0]}));
  assert.equal(roads.update(0,0,0,1,0,550),0);
  while (roads.update(0,0,0,1,budget,550)) {}
  return [...roads.built.keys()];
}
assert.deepEqual(chunks(1),[0,2,3,1,4,5,6]);
assert.deepEqual(chunks(6),chunks(1));
console.log('PASS: live traffic ranges, seeded instance data, staged surfaces and road order');
