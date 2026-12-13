// Ultra projected shadows, independent of WebGL. Run from the game root.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const bundle = await build({
  entryPoints: ['src/game/render/vehicleShadows.ts'], format: 'esm', bundle: true, write: false,
});
const { VehicleShadows } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const player = new THREE.Object3D(), shadows = new VehicleShadows(), matrix = new THREE.Matrix4();
const traffic = { classes: [], renderOrder: [] };
const path = { wallR: 10, wallL: -10, height: s => 0.08 * s, sample(s, out) { return Object.assign(out, { h: 0, y: 0.08 * s, k: 0, slope: 0.08 }); } };
const env = { sunDir: new THREE.Vector3(-0.55, 0.6, 0.2).normalize(), sun: { intensity: 0 }, daylight: 0, shadowEdge: () => 10 };
const roads = {
  activeLamps: [{ position: new THREE.Vector3(-8, 12, -6), visible: true, intensity: 150 }],
  lampChunks: [{ desc: { path }, lampStations: [100], lamps: [-7.45, 8.03, 100, 0, -Math.atan(0.08), 1] }],
};
const draw = (airborne = false) => shadows.update(env, roads, traffic, player, 2, 5, airborne, path, 10, 0);

for (const yaw of [-60, -30, 0, 30, 60]) {
  player.rotation.set(Math.atan(0.08), Math.PI + yaw * Math.PI / 180, 0, 'YXZ');
  draw();
  assert.equal(shadows.mesh.count, 1);
  shadows.mesh.getMatrixAt(0, matrix);
  let max = 0;
  for (const x of [-1, 1]) for (const z of [-2.5, 2.5]) {
    const p = new THREE.Vector3(x, 0, z).applyMatrix4(matrix);
    max = Math.max(max, Math.abs(p.y - p.z * 0.08));
  }
  console.log('yaw', yaw, 'degrees, maximum corner error', Math.round(max * 1000), 'mm');
  assert.ok(max < 0.0005);
}
draw(true);
assert.equal(shadows.mesh.count, 0, 'airborne');
env.sun.intensity = 1.8;
env.daylight = 1;
draw();
assert.equal(shadows.mesh.count, 2, 'pole and arm on road');
for (let i = 0; i < 2; i++) {
  shadows.mesh.getMatrixAt(i, matrix);
  const start = new THREE.Vector3().setFromMatrixPosition(matrix);
  assert.ok(Math.abs(start.y - start.z * 0.08) < 0.0005);
}
env.sunDir.x *= -1;
draw();
assert.equal(shadows.mesh.count, 0, 'projection outside road');
env.sunDir.x *= -1;
env.shadowEdge = () => -8;
draw();
assert.equal(shadows.mesh.count, 0, 'inside existing sun map');
shadows.dispose();
console.log('Projection geometry passed');
