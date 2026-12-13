// Sweep both kinds of projected shadow through the actual freeway height profiles.
// The old tangent and the rasterized rows are checked at the same points on the road.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const bundle = await build({
  stdin: { contents: "export { Network } from './src/game/world/Network'; export { VehicleShadows } from './src/game/render/vehicleShadows'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
});
const { Network, VehicleShadows } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const net = await Network.load();
const player = new THREE.Object3D(), shadows = new VehicleShadows(), matrix = new THREE.Matrix4();
const traffic = { classes: [], renderOrder: [] };
const sunDir = new THREE.Vector3();
const env = { sunDir, sun: { intensity: 1.8 }, daylight: 0, shadowEdge: () => 10 };
const light = { position: new THREE.Vector3(), visible: true, intensity: 150 };
const roads = { activeLamps: [light], lampChunks: [] };
const totals = ['car', 'post', 'arm', 'post (other light angles)', 'arm (other light angles)', 'post (backward sun, signed diagonal)'].map(part => ({ part, points: 0, tangentSq: 0, rowsSq: 0, buriedBefore: 0, buriedAfter: 0 }));
function check(path, s, index, stat, reverse = false) {
  const { mesh } = shadows, { footprint, lift } = mesh.geometry.attributes;
  mesh.getMatrixAt(index, matrix);
  const x = footprint.getZ(index), z = footprint.getW(index);
  const half = footprint.getY(index) + Math.abs(z) / 2;
  // Keep the historical diagonal for both signs of z. A shaft cast backwards
  // runs along the opposite diagonal. Check that actual centreline too.
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    const p = new THREE.Vector3(x * (reverse ? 1 - t : t), 0, z / 2 + (2*t - 1) * half).applyMatrix4(matrix);
    const road = path.height(path.project(p.x, p.z, s).s);
    const tangent = p.y - road;
    const middle = lift.getY(index);
    const end = t < 0.5 ? lift.getX(index) : lift.getZ(index);
    const rows = tangent + middle + (end - middle) * Math.abs(2*t - 1) * half / (half + 0.4);
    stat.points++;
    stat.tangentSq += tangent ** 2;
    stat.rowsSq += rows ** 2;
    if (tangent < -0.035) stat.buriedBefore++;
    if (rows < -0.035) stat.buriedAfter++;
  }
}
for (const path of net.mains) {
  for (let s = 66; s < path.len - 25; s += 66) {
    const r = path.sample(s), x = Math.sin(r.h), z = Math.cos(r.h);
    player.position.set(r.x, r.y, r.z);
    player.rotation.set(Math.atan(r.slope), r.h + Math.PI, 0, 'YXZ');
    light.position.set(r.x - 20*x, r.y + 12, r.z - 20*z);
    env.daylight = 0;
    shadows.update(env, roads, traffic, player, 2, 5, false, path, s, 0);
    assert.equal(shadows.mesh.count, 1);
    check(path, s, 0, totals[0]);
    // Low sun across the deck. The pool is 3.45 m in from the standard.
    const pool = path.at(s, path.wallR - 2.55);
    const a = path.at(s - 8, path.wallR - 2.55), b = path.at(s + 8, path.wallR - 2.55);
    const pitch = -Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
    roads.lampChunks = [{ desc: { path }, lamps: [pool.x, pool.y + 0.03, pool.z, r.h, pitch, 1], lampStations: [s] }];
    env.daylight = 1;
    for (const along of [0.8, -0.8]) for (const up of [0.2, 0.5, 0.8]) {
      sunDir.set(-0.4*z - along*x, up, 0.4*x - along*z).normalize();
      shadows.update(env, roads, traffic, player, 2, 5, false, path, s, 0);
      assert.ok(shadows.mesh.count > 0);
      const firstPart = along === 0.8 && up === 0.5 ? 1 : 3;
      for (let i = 0; i < shadows.mesh.count; i++) check(path, s, i, totals[i + firstPart]);
      if (along < 0) check(path, s, 0, totals[5], true);
    }
  }
}
assert.equal(shadows.mesh.geometry.attributes.position.count, 6);
assert.equal(shadows.mesh.geometry.index.count, 12);
shadows.dispose();
const rms = (sum, n) => (1000 * Math.sqrt(sum / n)).toFixed(2);
for (const {part, points, tangentSq, rowsSq, buriedBefore, buriedAfter} of totals) {
  console.log(part, points, 'samples, rms mm', rms(tangentSq, points), '->', rms(rowsSq, points), 'under deck', buriedBefore, '->', buriedAfter);
  assert.ok(points > 90000);
  assert.equal(buriedAfter, 0, part + ' clearance');
  assert.ok(rowsSq < tangentSq * 0.2, part + ' rms error');
  assert.ok(buriedAfter < points / 1000 && buriedAfter < buriedBefore, part + ' below road');
}
