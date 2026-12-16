// node tests/onfoot-booths.mjs from top-speed-ultra/. Check the production layout,
// seat access, camera glide and both shoes on all seven of the skinned block rigs.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const out = resolve('tests/out/booth-rigs.mjs');
mkdirSync(resolve('tests/out'), { recursive: true });
await build({
  stdin: { contents: `
    export { Group, Vector3, PerspectiveCamera } from 'three';
    export { makeSkeleton } from './src/onfoot/people/skeleton';
    export { Animator } from './src/onfoot/people/anim';
    export { FOOTREST } from './src/onfoot/people/booth';
    export { castPerson, CROWD_CAST } from './src/onfoot/cast';
    export { LOOKS } from './src/onfoot/blocky/spec';
    export { blockyRig, layout, buildFigure } from './src/onfoot/blocky/figure';
    export { Player } from './src/onfoot/lot57/player';
    export { Crowd } from './src/onfoot/venues/sportsbar/crowd';
    export { slots } from './src/onfoot/venues/sportsbar/layout';
  `, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, outfile: out, loader: { '.glb': 'dataurl', '.webp': 'empty' },
});
const { Group, Vector3, PerspectiveCamera, makeSkeleton, Animator, FOOTREST, castPerson, CROWD_CAST,
  LOOKS, blockyRig, layout, buildFigure, Player, Crowd, slots } = await import(pathToFileURL(out).href);

// Align the aisle to x=0, with the table in +z. The production venue rotates
// these same points into its local frame. The floor is 15 cm above the lot.
const defs = slots().filter(s => s.zone === 'booths');
assert.equal(defs.length, 16);
const seats = defs.slice(0, 2).map((s, id) => ({
  id, x: s.stand[1] - s.at[1], y: s.y, z: s.at[0] - s.stand[0],
  ax: 0, az: 0, face: 0, booth: { x: s.stand[1] - 2.30, z: s.at[0] - s.stand[0], near: id ? undefined : 1 },
}));
for (const s of defs) {
  assert.equal(s.stand[1], 2.85);
  assert.ok(Math.abs(Math.abs(s.at[0] - s.stand[0]) - 0.16) < 1e-6);
}
const floor = 0.15, dt = 1 / 60, camera = new PerspectiveCamera();
const p = new Player({ clearance: () => 2, query: () => [] }, { isFree: () => true, height: () => floor, ix: () => 1, iz: () => 1, nx: 3, nz: 3, region: new Uint8Array(9).fill(1) }, () => false);
p.clearance = () => 2;
p.y = floor;
const holder = new Map();
const crowd = Object.assign(Object.create(Crowd.prototype), {
  life: { ctxRef: { player: p, venue: { seats } }, res: { holder: id => holder.get(id) } },
  slots: new Map(seats.map(s => [String(s.id), { seatId: s.id }])),
  seatSlot: new Map(seats.map(s => [s.id, String(s.id)])), fillers: new Map(), passages: new Map(),
});
assert.equal(crowd.seatTaken(0), false);
holder.set('1', 'another guest');
assert.equal(crowd.seatTaken(0), true, 'inside seat cannot be reached through an occupied place');
holder.clear();
crowd.fillers.set('1', true);
assert.equal(crowd.seatTaken(0), true);
crowd.fillers.clear();
p.pathGoal = { seat: seats[0] };
assert.equal(crowd.slotTaken('1', 'guest'), true, 'keep the doorway free during the walk');
p.pathGoal = null;
p.sit(seats[0], true);
const stick = { x: 0, y: 0 };
for (const entering of [true, false]) {
  if (!entering) p.stand(true);
  let atEnd = false, passed = false, frames = 0;
  while (p.gliding) {
    assert.equal(crowd.slotTaken('1', 'guest'), true);
    p.camera(camera);
    const { x, z } = camera.position;
    if (Math.abs(x - 0.55) < 0.02 && Math.abs(z - 0.16) < 0.01) atEnd = true;
    if (x > 1.6) passed = true;
    p.step(stick);
    assert.ok(++frames < 155);
  }
  assert.ok(atEnd && passed);
}
assert.equal(crowd.slotTaken('1', 'guest'), false);
crowd.pass({ key: 'guest' }, seats[0]);
assert.equal(crowd.seatTaken(1), true, 'keep the doorway free for an entering guest');
console.log('PASS booth layout, occupancy, first-person glide in and out');

// The block meshes use rigid (one-bone) skinning. Sample every distinct limb
// vertex in its bone's frame, including rounded shoe edges and the shirt sleeves.
let checks = 0, cushion = 0, soleError = 0, table = 0;
for (const { id } of CROWD_CAST) {
  const look = LOOKS[id], dims = layout(look), rig = blockyRig(look, dims), opts = castPerson(id);
  const { position, skinIndex, skinWeight } = buildFigure(look, dims, 1, null).build().attributes;
  const unique = new Map();
  for (let i = 0; i < position.count; i++) {
    const b = skinIndex.getX(i);
    assert.equal(skinWeight.getX(i), 1);
    const v = new Vector3().fromBufferAttribute(position, i).sub(new Vector3(...rig.joints[b]));
    unique.set([b, v.x, v.y, v.z].join(), { b, v });
  }
  for (const fps of [30, 60]) for (const seat of seats) {
    const sk = makeSkeleton(rig), anim = new Animator(rig, opts.body, opts.seed), group = new Group();
    group.add(sk.root);
    group.userData.floor = floor;
    group.position.y = floor;
    const verts = [...unique.values()].map(({ b, v }) => ({ bone: sk.bones[b], v }))
      .filter(({ bone }) => /^(hips|thigh|shin|arm|fore|hand|foot|chest|spine)/.test(bone.name));
    const point = new Vector3(), standAt = 3 * fps;
    for (let frame = 0; frame < 6 * fps; frame++) {
      if (frame === fps / 5) {
        group.position.set(seat.x, seat.y - 0.47, seat.z);
        group.userData.booth = seat.booth;
        anim.play('sit');
      } else if (frame === standAt) {
        group.position.set(0, floor, 0);
        group.userData.booth = undefined;
        anim.play('idle');
      }
      anim.update(1 / fps, sk.bones, sk.rest, () => {}, group);
      group.updateMatrixWorld(true);
      let thigh = Infinity, left = Infinity, right = Infinity;
      for (const { bone, v } of verts) {
        const { x, y, z } = point.copy(v).applyMatrix4(bone.matrixWorld);
        if (x <= 0.55 || x >= 2.05) continue;
        if (z > -0.27 && z < 0.27) {
          cushion = Math.max(cushion, Math.min(0.27 - z, z + 0.27, seat.y - y, x - 0.55));
          if (bone.name.startsWith('thigh')) thigh = Math.min(y, thigh);
        }
        if (z > 0.28 && z < 0.64) {
          if (bone.name === 'footL') left = Math.min(y, left);
          if (bone.name === 'footR') right = Math.min(y, right);
          assert.ok(y >= floor + FOOTREST - 0.005, [id,fps,seat.id,frame,bone.name,x,y,z].join(' '));
        }
        table = Math.max(table, Math.min(z - 0.37, y - 0.90, 0.95 - y, x - 0.60));
      }
      if (frame === standAt - 1) {
        assert.ok(Math.abs(thigh - seat.y) < 0.01, id + ' misses cushion');
        soleError = Math.max(soleError, ...[left, right].map(v => Math.abs(v - floor - FOOTREST)));
      }
    }
    assert.equal(anim.gait.sit, 0);
    checks++;
  }
}
console.log(`${checks} sit/stand cycles, maximum sole error ${(1000 * soleError).toFixed(2)} mm, cushion depth ${(1000 * cushion).toFixed(2)} mm, table penetration ${(1000 * table).toFixed(2)} mm`);
assert.equal(checks, 28);
assert.ok(soleError < 0.001 && cushion < 0.01 && table < 0.003);

// The two bar gaps are 35 cm from the oak top. Compare a plain idle and the
// new waiting pose using exactly the same bodies and time after blending in.
const gaps = slots().filter(s => s.id.startsWith('bar gap '));
assert.equal(gaps.length, 2);
const depth = { idle: 0, counter: 0 };
for (const { id } of CROWD_CAST) {
  const look = LOOKS[id], dims = layout(look), rig = blockyRig(look, dims), opts = castPerson(id);
  const { position, skinIndex } = buildFigure(look, dims, 1, null).build().attributes;
  for (const pose of ['idle', 'counter']) {
    const sk = makeSkeleton(rig), anim = new Animator(rig, opts.body, opts.seed), group = new Group();
    group.add(sk.root);
    const verts = [], point = new Vector3();
    for (let i = 0; i < position.count; i++) {
      const b = skinIndex.getX(i), bone = sk.bones[b];
      if (/^(arm|fore|hand|fing|spine|chest)/.test(bone.name)) {
        verts.push({ bone, v: new Vector3().fromBufferAttribute(position, i).sub(new Vector3(...rig.joints[b])) });
      }
    }
    for (let frame = 0; frame < 180; frame++) {
      if (frame === 12) anim.play(pose);
      anim.update(dt, sk.bones, sk.rest, () => {}, group);
      group.updateMatrixWorld(true);
      if (frame < 36) continue;
      for (const { bone, v } of verts) {
        const { y, z } = point.copy(v).applyMatrix4(bone.matrixWorld);
        depth[pose] = Math.max(depth[pose], Math.min(1.07 - y, y - 1.01, z - 0.35), Math.min(z - 0.47, 1.01 - y));
      }
    }
  }
}
console.log(`Bar clearance across seven bodies: idle intrusion ${(1000 * depth.idle).toFixed(2)} mm, waiting intrusion ${(1000 * depth.counter).toFixed(2)} mm`);
assert.ok(depth.counter < 0.001);
