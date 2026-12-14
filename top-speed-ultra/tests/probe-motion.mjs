// Test the Ultra probe's actual snapshot matrices, independent of WebGL or the GPU clock.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const bundle = await build({
  stdin: {
    contents: "export { ProbeDetails } from './src/game/render/probeDetails'; export { mats, treeCanopy } from './src/game/road/props';",
    resolveDir: process.cwd(),
  },
  bundle: true, format: 'esm', write: false,
});
const { ProbeDetails, mats, treeCanopy } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
// Avoid constructing the palm leaf's browser canvas. Match by material as the game does.
const leaf = new THREE.MeshBasicMaterial();
mats.frond = () => leaf;
const probe = new ProbeDetails(), at = new THREE.Vector3(0, 1.05, 0), mat = new THREE.Matrix4();
const body = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
body.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 35));
body.setMatrixAt(1, new THREE.Matrix4().setPosition(4, 0, 60));
body.setMatrixAt(2, new THREE.Matrix4().setPosition(-4, 0, 30));
for (let i = 0; i < 3; i++) body.setColorAt(i, new THREE.Color(0x808080));
const traffic = {
  classes: [{ id: 'sedan', wid: 2, len: 5, height: 1.65 }],
  bodyInstances: () => body, renderOrder: [{ cls: 0, v: 28 }, { cls: 0, v: 25 }, { cls: 0, v: 0 }],
};
const original = body.instanceMatrix.array.slice();
for (const t of [0, 7 / 60 * 1.5, 7 / 30 * 1.5, 1.5]) {
  probe.update(at, traffic, [], 1, t);
  assert.equal(probe.cars.count, 6, 'three bodies and three roofs');
  const errors = [35 + Math.min(10, 28 * t), 60 - Math.min(10, 25 * t), 30].map((expected, i) => {
    probe.cars.getMatrixAt(2 * i, mat);
    return Math.round(Math.abs(mat.elements[14] - expected) * 1000);
  });
  console.log(t, 'seconds, errors in mm for same direction, opposing and parked traffic', errors);
  assert.deepEqual(errors, [0, 0, 0]);
  assert.deepEqual(body.instanceMatrix.array, original, 'scene traffic must stay at the current pose');
}
// The old 11 m keep-out circle erased an adjacent 20 m semi. Test passing in
// both directions on a bend, a shared lane, and crossing on another deck.
const semi = {
  classes: [{ id: 'semi', wid: 2.5, len: 20, height: 4.1 }],
  bodyInstances: () => body, renderOrder: [{ cls: 0, v: 20 }],
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, `expected ${b}, got ${a}`);
for (const yaw of [0.65, 0.65 + Math.PI]) {
  const pose = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, yaw, 0, 'YXZ'));
  pose.setPosition(3.6 * Math.cos(yaw), 0, -3.6 * Math.sin(yaw));
  body.setMatrixAt(0, pose);
  probe.update(at, semi, [], 1, 0.25);
  assert.equal(probe.cars.count, 2, 'adjacent truck stays in the cube');
  const inverse = pose.clone().invert();
  probe.cars.getMatrixAt(0, mat);
  close(mat.premultiply(inverse).elements[14], -6.925 - 5);
  probe.cars.getMatrixAt(1, mat);
  mat.premultiply(inverse);
  close(mat.elements[14], 3 - 5);
  close(mat.elements[10], 13.7);
}
for (const [x, y, z, count] of [[0, 0, 0, 0], [1.4, 0, 0, 0], [0, 8, 0, 2], [0, 0, 150, 0]]) {
  body.setMatrixAt(0, mat.identity().setPosition(x, y, z));
  probe.update(at, semi, [], 1, 0);
  assert.equal(probe.cars.count, count, `semi at ${x},${y},${z}`);
}

// Lifted terrain in a rebased scene. The palm's matrix starts at its crown,
// the oak's at its foot. A distant oak and a hidden terrain root stay out.
const terrain = new THREE.Group(), tile = new THREE.Group();
terrain.position.y = 7;
tile.position.set(-240, 0, -240);
terrain.add(tile);
const oak = new THREE.InstancedMesh(treeCanopy(3), mats.foliage(), 2);
const palm = new THREE.InstancedMesh(body.geometry, leaf, 1);
tile.add(oak, palm);
oak.setMatrixAt(0, mat.makeScale(1, 1.5, 1).setPosition(245, 0, 250));
oak.setMatrixAt(1, mat.identity().setPosition(430, 0, 250));
palm.setMatrixAt(0, mat.setPosition(216, 15, 230));
const positions = oak.instanceMatrix.array.slice();
probe.update(at, semi, [oak, palm], 1, 0);
assert.equal(probe.crowns.count, 2);
for (const [i, x, y, z] of [[0, 5, 7 + 5.4 * 1.5, 10], [1, -24, 22, -10]]) {
  probe.crowns.getMatrixAt(i, mat);
  close(mat.elements[12], x); close(mat.elements[13], y); close(mat.elements[14], z);
}
assert.deepEqual(oak.instanceMatrix.array, positions);
terrain.visible = false;
probe.update(at, semi, [oak, palm], 1, 0);
assert.equal(probe.crowns.count, 0);
assert.equal(probe.crowns.visible, false);
const maxTriangles = probe.group.children.reduce((total, m) =>
  total + (m.geometry.index ?? m.geometry.attributes.position).count / 3 * m.instanceMatrix.count, 0);
assert.ok(probe.group.children.length <= 2 && maxTriangles <= 3456, 'retain the Ultra probe budget');
console.log('Adjacent trucks, local clearance, lifted and hidden trees passed. Max triangles per face', maxTriangles);
oak.dispose(); palm.dispose(); leaf.dispose();
probe.dispose();
body.geometry.dispose();
body.material.dispose();
body.dispose();
console.log('Probe motion passed');
