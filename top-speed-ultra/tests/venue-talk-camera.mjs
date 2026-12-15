// Reproduce the automatic turn to a guest without waiting for a particular crowd to spawn.
import { build } from 'esbuild';
import { PerspectiveCamera, Vector3 } from 'three';
import assert from 'node:assert/strict';

const { outputFiles } = await build({
  stdin: { contents: `export { BarPlayer } from './src/onfoot/venues/sportsbar/player';
    export { ColliderSet } from './src/onfoot/engine/collide';`, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, write: false,
});
const { BarPlayer, ColliderSet } = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
let worst = 0, settled = 1, count = 0;
for (const dt of [1 / 60, 1 / 30, 0.1]) for (const door of [false, true]) {
  for (const turn of [-1.55, -0.9, 0, 0.9, 1.55]) {
    const p = new BarPlayer(new ColliderSet(), null, () => false, { indoor: () => true }, { A: [1, 0], B: [0, 1] });
    const cam = new PerspectiveCamera(), prev = new Vector3();
    p.x = p.y = p.z = 0;
    p.view = 'third';
    p.camDt = dt;
    if (door) p.doorways = [[0, 0]];
    // Cross the wrap at +/- pi. An animated eye point sits a little off the guest's centre.
    p.yaw = Math.PI - 0.1;
    p.camera(cam);
    p.yaw = Math.atan2(Math.sin(p.yaw + turn), Math.cos(p.yaw + turn));
    const head = new Vector3(Math.sin(p.yaw + 0.18), 1.67, Math.cos(p.yaw + 0.18));
    p.talkAt = head;
    for (let i = 0; i < 150; i++) {
      prev.copy(cam.position);
      p.camera(cam);
      worst = Math.max(worst, cam.position.distanceTo(prev));
    }
    settled = Math.min(settled, p.talkBlend);
    p.reducedMotion = true;
    p.talkAt = null;
    p.camera(cam);
    assert.equal(p.talkBlend, 0);
    count++;
  }
}
console.log({ count, worst, settled });
assert(worst <= 0.35);
assert(settled >= 0.98);
