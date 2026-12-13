// Test the Ultra probe's actual snapshot matrices, independent of WebGL or the GPU clock.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import * as THREE from 'three';

const bundle = await build({
  stdin: {
    contents: "export { ProbeDetails } from './src/game/render/probeDetails'; export { mats } from './src/game/road/props';",
    resolveDir: process.cwd(),
  },
  bundle: true, format: 'esm', write: false,
});
const { ProbeDetails, mats } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
// No tree batches in this fixture. Avoid constructing the palm leaf's browser canvas.
mats.frond = () => null;
const probe = new ProbeDetails(), at = new THREE.Vector3(0, 1.05, 0), mat = new THREE.Matrix4();
const body = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 3);
body.setMatrixAt(0, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, 35));
body.setMatrixAt(1, new THREE.Matrix4().setPosition(4, 0, 60));
body.setMatrixAt(2, new THREE.Matrix4().setPosition(-4, 0, 30));
for (let i = 0; i < 3; i++) body.setColorAt(i, new THREE.Color(0x808080));
const traffic = {
  classes: [{ wid: 2, len: 5, height: 1.65 }],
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
probe.dispose();
body.geometry.dispose();
body.material.dispose();
body.dispose();
console.log('Probe motion passed');
