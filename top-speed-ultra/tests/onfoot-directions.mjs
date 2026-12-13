// node tests/onfoot-directions.mjs. Same 60 Hz simulation at both draw rates,
// with the real player, animator and block rigs. Measure both ankle positions
// at every common instant during two right turns, a reversal and a sidestep.
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const out = resolve('tests/out/onfoot/directions.mjs');
await build({
  stdin: { contents: `
    export { Group, Vector3 } from 'three';
    export { makeSkeleton } from './src/onfoot/people/skeleton';
    export { Animator } from './src/onfoot/people/anim';
    export { castPerson, CROWD_CAST } from './src/onfoot/cast';
    export { LOOKS } from './src/onfoot/blocky/spec';
    export { blockyRig, layout } from './src/onfoot/blocky/figure';
    export { Player } from './src/onfoot/lot57/player';
  `, resolveDir: process.cwd() },
  loader: { '.webp': 'empty' }, format: 'esm', bundle: true, platform: 'node', outfile: out,
});
const { Group, Vector3, makeSkeleton, Animator, castPerson, CROWD_CAST, LOOKS, blockyRig, layout, Player } =
  await import(pathToFileURL(out).href);

function measure(id, fps, mode) {
  const grid = { isFree: () => true, ix: () => 2, iz: () => 2, nx: 5, nz: 5, region: new Uint8Array(25).fill(1), height: () => 0 };
  const player = new Player({ query: () => [], clearance: () => 2 }, grid, () => false);
  player.view = 'third';
  const look = LOOKS[id], rig = blockyRig(look, layout(look)), opts = castPerson(id);
  const sk = makeSkeleton(rig), anim = new Animator(rig, opts.body, opts.seed);
  const group = new Group();
  group.add(sk.root);
  group.userData.floor = 0;
  group.userData.previousStep = player.previousStep;
  const [left, right, hip] = ['footL', 'footR', 'hips'].map(name => sk.skeleton.getBoneByName(name));
  let prevY, peak = 0;
  const feet = [];
  for (let i = 0; i <= 270; i++) {
    if (i === 120 && mode === 'turn') player.yaw = Math.PI / 2;
    if (i === 210 && mode === 'turn') player.yaw = Math.PI;
    const strafe = i >= 120 && mode === 'strafe', reverse = i >= 120 && mode === 'reverse';
    if (i) player.step({ x: strafe ? 0.8 : 0, y: i < 18 || strafe ? 0 : reverse ? -0.8 : 0.8, run: false });
    if (i % (60 / fps)) continue;
    group.position.set(player.x, player.y, player.z);
    group.rotation.y = player.heading;
    anim.play(player.speed > 0.15 ? 'walk' : 'idle');
    anim.update(i ? 1 / fps : 0, sk.bones, sk.rest, () => {}, group);
    group.updateMatrixWorld(true);
    if (i < 119) continue;
    const y = hip.getWorldPosition(new Vector3()).y;
    if (prevY !== undefined) peak = Math.max(peak, Math.abs(y - prevY) * fps);
    prevY = y;
    if (i % 2 === 0) feet.push(left.getWorldPosition(new Vector3()), right.getWorldPosition(new Vector3()));
  }
  return { feet, peak, yaw: player.heading, distance: Math.hypot(player.x, player.z), speed: player.speed };
}

let passed = 0;
for (const [mode, distance, yaw] of [['turn', 2.355, Math.PI], ['reverse', 0.939, 0], ['strafe', 4.189, -0.33]]) {
  const gaps = [];
  let peak = 0;
  for (const { id } of CROWD_CAST) {
    const a = measure(id, 60, mode), b = measure(id, 30, mode);
    const errors = a.feet.map((v, i) => v.distanceTo(b.feet[i])).sort((x, y) => x - y);
    const ok = [a, b].every(r => r.peak < 2 && Math.abs(r.distance - distance) < 0.002 &&
      Math.abs(r.speed - 1.4) < 0.001 && Math.abs(r.yaw - yaw) < 0.03) &&
      errors[Math.floor(errors.length * 0.95)] < 0.015;
    if (ok) passed++;
    else console.error('FAIL', mode, id, { peak: Math.max(a.peak, b.peak), yaw: a.yaw, distance: a.distance });
    gaps.push(...errors);
    peak = Math.max(peak, a.peak, b.peak);
  }
  gaps.sort((a, b) => a - b);
  console.log(`${mode}: ankle gap p95 ${(gaps[Math.floor(0.95 * gaps.length)] * 100).toFixed(2)} cm, peak hip speed ${peak.toFixed(2)} m/s`);
}
console.log(`${passed}/21 direction checks passed`);
assert.equal(passed, 21);
