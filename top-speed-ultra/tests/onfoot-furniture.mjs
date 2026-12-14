// node tests/onfoot-furniture.mjs
// Sample both soles on the complete rigid skins, including the underside of the heel.
// Seat-local coordinates, +z towards the counter. The room slab is 15 cm above the lot.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const out = resolve('tests/out/furniture-rigs.mjs');
mkdirSync(resolve('tests/out'), { recursive: true });
await build({
  stdin: { contents: `
    export { Group, Vector3, PerspectiveCamera } from 'three';
    export { makeSkeleton } from './src/onfoot/people/skeleton';
    export { Animator } from './src/onfoot/people/anim';
    export { BENCH_TREAD, BENCH_SECONDS, benchTread, STOOL_TREAD, stoolTread, MOUNT_SECONDS } from './src/onfoot/people/furniture';
    export { Crowd } from './src/onfoot/venues/sportsbar/crowd';
    export { ClipLayer } from './src/onfoot/engine/sim/clips';
    export { buildBlocky } from './src/onfoot/blocky/person';
    export { Player } from './src/onfoot/lot57/player';
    export { PATIO_HIGHTOP, slots, frontU } from './src/onfoot/venues/sportsbar/layout';
    export { surfaces } from './src/onfoot/venues/sportsbar/objects';
    export { castPerson, CROWD_CAST } from './src/onfoot/cast';
    export { LOOKS } from './src/onfoot/blocky/spec';
    export { blockyRig, layout, buildFigure } from './src/onfoot/blocky/figure';
  `, resolveDir: process.cwd() },
  format: 'esm', platform: 'node', bundle: true, outfile: out, loader: { '.webp': 'empty' },
});
const { Group, Vector3, PerspectiveCamera, makeSkeleton, Animator, BENCH_TREAD, BENCH_SECONDS, benchTread, STOOL_TREAD, stoolTread, MOUNT_SECONDS,
  Player, Crowd, ClipLayer, buildBlocky, PATIO_HIGHTOP, slots, frontU, surfaces, castPerson, CROWD_CAST, LOOKS, blockyRig, layout, buildFigure } = await import(pathToFileURL(out).href);

// The simplest figures have sharp corners at the knees, sleeves and shoes.
const figures = [1, 2].flatMap(lod => CROWD_CAST.map(({ id }) => {
  const look = LOOKS[id], dims = layout(look), rig = blockyRig(look, dims), opts = castPerson(id);
  const { position, skinIndex, skinWeight } = buildFigure(look, dims, lod, null).build().attributes;
  const unique = new Map();
  for (let i = 0; i < position.count; i++) {
    const b = skinIndex.getX(i);
    assert.equal(skinWeight.getX(i), 1);
    const v = new Vector3().fromBufferAttribute(position, i).sub(new Vector3(...rig.joints[b]));
    unique.set([b, v.x, v.y, v.z].join(), { b, v });
  }
  return { id, opts, rig, unique, lod };
}));

// Transform the angled window shelf and its off-centre approach into the
// same stool-local frame as the rig. Check the continuous strip between
// the wall and the shelf edge, including the ends of both runs.
const rail = slots().find(s => s.id.startsWith('rail stool'));
const yaw = Math.atan2(...rail.face), sn = Math.sin(yaw), cs = Math.cos(yaw);
const du = rail.stand[0] - rail.at[0], dv = rail.stand[1] - rail.at[1];
const railX = du * cs - dv * sn, railZ = du * sn + dv * cs;
const [hu, hv] = PATIO_HIGHTOP.at;
const distances = PATIO_HIGHTOP.stools.map(([x, z]) => Math.hypot(x - hu, z - hv));
const patioDist = distances[0];
assert.ok(distances.every(d => Math.abs(d - patioDist) < 1e-6));
const drinks = surfaces().filter(s => s.object === 'patio-high-top');
assert.equal(drinks.length, 4);
for (const drink of drinks) assert.ok(Math.abs(drink.y - PATIO_HIGHTOP.top - 0.01) < 1e-6);

for (const [kind, floor, approach, barTable] of [
  ['stool', 0.15, 0.60], ['hightop', 0, 0.52], ['bench', 0, 0.60], ['picnic', 0, 0.62],
  ['hightop', 0.15, 0.60, 'round'], ['hightop', 0.15, 0.55, 'patio'], ['stool', 0.15, -railZ, 'window'],
]) {
  const windowSeat = barTable === 'window', startX = windowSeat ? railX : 0;
  const bench = kind === 'bench' || kind === 'picnic';
  const tableY = windowSeat ? floor + 1.10 : barTable === 'patio' ? PATIO_HIGHTOP.top :
    barTable === 'round' ? 1.17 : kind === 'hightop' ? 1.09 : kind === 'stool' ? floor + 1.07 : undefined;
  const checkHands = windowSeat || barTable === 'patio';
  const seatY = floor + (bench ? 0.47 : 0.78), seatR = kind === 'stool' || barTable ? 0.19 : 0.18;
  let box;
  if (bench) benchTread({ box: (...args) => box = args }, 0, 0, 0, 1.5);
  else stoolTread({ box: (...args) => box = args }, 0, floor, 0, 0, 0);
  const [cx, cy, cz, w, h, d] = box;
  const top = cy + h / 2;
  assert.ok(Math.abs(top - floor - (bench ? BENCH_TREAD : STOOL_TREAD)) < 1e-6);
  let cycles = 0, error = 0, cushion = 0, plate = 0, counter = 0, miss = 0;
  let gap = 0;
  for (const { id, opts, rig, unique, lod } of figures) for (const fps of [30, 60]) {
    if (bench && lod === 2) continue;
    const sk = makeSkeleton(rig), anim = new Animator(rig, opts.body, opts.seed), group = new Group();
    group.add(sk.root);
    group.userData.floor = floor;
    group.position.set(startX, floor, -approach);
    const vertices = [...unique.values()].map(({ b, v }) => ({ bone: sk.bones[b], v }))
      .filter(({ bone }) => /^(hips|thigh|shin|foot|arm|fore|hand|fing|thumb|chest|spine)/.test(bone.name));
    // Include a full 30-second upper-body sway cycle at both ledges.
    const point = new Vector3(), leave = (checkHands ? 33 : 2.5) * fps;
    const planted = [0, 0, 0, 0]; // each shoe crossing the boards on entry and exit
    for (let frame = -fps / 5; frame < leave + 2.5 * fps; frame++) {
      if (frame === 0) {
        group.position.set(0, seatY - 0.47, 0);
        group.userData.tableY = tableY;
        group.userData.seatKind = bench ? 'stepOver' : kind;
        anim.play('sit');
      } else if (frame === leave) {
        group.position.set(startX, floor, -approach);
        group.userData.tableY = undefined;
        group.userData.seatKind = undefined;
        anim.play('idle');
      }
      anim.update(1 / fps, sk.bones, sk.rest, () => {}, group);
      group.updateMatrixWorld(true);
      let left = Infinity, right = Infinity, thigh = Infinity, onBoard = 0;
      let leftHand = Infinity, rightHand = Infinity;
      const resting = checkHands && frame >= 2 * fps && frame < leave;
      for (const { bone, v } of vertices) {
        const { x, y, z } = point.copy(v).applyMatrix4(bone.matrixWorld);
        const edge = bench ? (kind === 'bench' ? 0.1525 : 0.15) - Math.abs(z) : seatR - Math.hypot(x, z);
        if (edge > 0) {
          cushion = Math.max(cushion, Math.min(edge, seatY - y, y - seatY + (bench ? 0.04 : 0.07)));
          if (bench && Math.abs(y - seatY) < 0.001) {
            if (bone.name === 'footL') onBoard |= 1;
            if (bone.name === 'footR') onBoard |= 2;
          }
          if (bone.name.startsWith('thigh')) thigh = Math.min(thigh, y);
        }
        if (Math.abs(x - cx) < w / 2 && Math.abs(z - cz) < d / 2) {
          plate = Math.max(plate, Math.min(top - y, y - top + h));
          if (bone.name === 'footL') left = Math.min(left, y);
          if (bone.name === 'footR') right = Math.min(right, y);
        }
        if (bench) counter = Math.max(counter, Math.min(z - 0.35, 0.7725 - y, y - 0.7275));
        // Lot 57's round top extends 42 cm towards a stool 68 cm from its centre.
        if (kind === 'hightop' && !barTable) counter = Math.max(counter, Math.min(0.42 - Math.hypot(x, z - 0.68), 1.09 - y, y - 1.04));
        if (resting && (windowSeat ? z >= 0.30 && z <= 0.60 : Math.max(Math.abs(x), Math.abs(z - patioDist)) <= 0.40)) {
          if (bone.name === 'fingL') leftHand = Math.min(leftHand, y - tableY);
          if (bone.name === 'fingR') rightHand = Math.min(rightHand, y - tableY);
        }
        if (windowSeat) {
          const u = rail.at[0] + cs * x + sn * z, v = rail.at[1] - sn * x + cs * z;
          const edge = Math.min(u - frontU(v, 0), frontU(v, 0.3) - u) * Math.abs(sn);
          counter = Math.max(counter, Math.min(edge, floor + 1.10 - y, y - floor - 1.06));
        } else if (barTable) {
          // Include the knees and hips as they pass the patio trim.
          const round = barTable === 'round';
          const edge = round ? 0.38 - Math.hypot(x, z - 0.70) : 0.40 - Math.max(Math.abs(x), Math.abs(z - patioDist));
          const top = round ? 1.17 : PATIO_HIGHTOP.top;
          const bottom = top - (round ? 0.05 : 0.075);
          counter = Math.max(counter, Math.min(edge, top - y, y - bottom));
        } else if (kind === 'stool') counter = Math.max(counter, Math.min(z - 0.45, floor + 1.07 - y, y - floor - 1.01));
      }
      if (resting) gap = Math.max(gap, leftHand, rightHand);
      if (onBoard & 1) planted[frame < leave ? 0 : 2]++;
      if (onBoard & 2) planted[frame < leave ? 1 : 3]++;
      if (frame === leave - 1) {
        assert.equal(anim.gait.sit, 1, id);
        error = Math.max(error, Math.abs(left - top), Math.abs(right - top));
        miss = Math.max(miss, Math.abs(thigh - seatY));
      }
    }
    if (bench) assert.ok(Math.min(...planted) >= fps * 0.10, [kind, id, fps, planted].join(' '));
    assert.equal(anim.gait.sit, 0, id);
    cycles++;
  }
  const mm = v => (v * 1000).toFixed(2);
  console.log(barTable ?? kind, cycles, 'cycles, max mm', { sole: mm(error), thigh: mm(miss), cushion: mm(cushion),
    plate: mm(plate), counter: mm(counter), ...(checkHands && { handGap: mm(gap) }) });
  assert.equal(cycles, bench ? 14 : 28);
  assert.ok(gap < 0.008, 'both hands should rest on the top');
  assert.ok(error < 0.001 && miss < 0.01);
  assert.ok(cushion < 0.01 && plate < 0.001 && counter < 0.001);
}

// The camera moves around the seat in both directions and leaves the simulation position intact.
for (const face of [0, 1.17, -Math.PI / 2]) for (const stepOver of [false, true]) {
  const cam = new PerspectiveCamera();
  const p = new Player({ query: () => [] }, { isFree: () => true, height: () => 0, ix: () => 1, iz: () => 1, nx: 3, nz: 3, region: new Uint8Array(9).fill(1) }, () => false);
  p.clearance = () => 2;
  const s = Math.sin(face), c = Math.cos(face);
  const seat = { x: 1, z: -3, y: stepOver ? 0.47 : 0.78, face, stepOver, kind: stepOver ? 'bench' : 'stool', ax: 1 - s * 0.6, az: -3 - c * 0.6 };
  p.x = seat.ax; p.z = seat.az; p.yaw = face; p.heading = face;
  for (const entering of [true, false]) {
    if (entering) p.sit(seat, true); else p.stand(true);
    const trace = [], x = p.x, z = p.z;
    while (p.gliding) {
      p.camera(cam);
      assert.equal(p.x, x); assert.equal(p.z, z);
      trace.push(stepOver ? cam.position.y - p.eye : (cam.position.x - seat.x) * c - (cam.position.z - seat.z) * s);
      p.step({ x: 0, y: 0 });
      assert.ok(trace.length < 120);
    }
    assert.ok(Math.abs(trace.length - 60 * (stepOver ? BENCH_SECONDS : MOUNT_SECONDS)) <= 1);
    if (stepOver) assert.ok(Math.abs(Math.max(...trace) - 0.265) < 0.002);
    else assert.ok(Math.max(...trace) > 0.44 && Math.max(...trace) < 0.5);
  }
  p.reducedMotion = true;
  p.sit(seat, true); assert.equal(p.gliding, false);
  p.stand(true); assert.equal(p.gliding, false);
}
console.log('PASS first-person stool and bench transitions at three angles, reduced motion');

// The crowd releases the seat as soon as a walk starts. A guest feeling Low
// must keep their hands clear until the visual dismount catches up. Run the
// actual crowd pose layers with one guest, no lighting or background cards.
for (const windowSeat of [true, false]) {
  const floor = 0.15, tableY = windowSeat ? floor + 1.10 : PATIO_HIGHTOP.top;
  const seat = { id: 0, x: 0, z: 0, ax: windowSeat ? railX : 0, az: windowSeat ? railZ : -0.55,
    kind: windowSeat ? 'stool' : 'hightop', tableY };
  const noop = () => {};
  const crowd = Object.assign(Object.create(Crowd.prototype), {
    life: { T: 0, clips: new ClipLayer(), res: { release: noop }, ctxRef: {
      clock: () => ({ night: 0 }), venue: { seats: [seat] }, set: { all: [] },
      grid: { height: () => floor, isFree: () => true, path: () => [] },
    } },
    slots: new Map([['chair', { seatId: 0 }]]), staff: [], fillers: new Map(), pendingClips: [],
    cards: { begin: noop, blob: noop, end: noop }, social: { heldByYou: () => false },
    boneCache: new WeakMap(), applyBody: noop, indoorAt: noop, setFill: noop,
  });
  let depth = 0, exits = 0;
  for (const { id, opts, unique, lod } of figures) for (const fps of [30, 60]) {
    const p = buildBlocky({ ...opts, lod }, id);
    const n = { p, key: id, slot: 'chair', label: 'Low', draw: 'lod' + lod, heading: 0, x: 0, z: 0, y: floor + 0.31 };
    crowd.npcs = [n];
    const { bones } = p.group.getObjectByName(n.draw).skeleton;
    const point = new Vector3(), hands = [...unique.values()].filter(({ b }) => /^(hand|fing|thumb|fore)/.test(bones[b].name));
    crowd.drawBodies(0.25); // start seated
    crowd.walkTo(n, [5 * seat.ax, 5 * seat.az]);
    assert.equal(n.slot, null);
    // Walk straight out through the seat's approach point at Low mood speed.
    const [ax, az] = n.path[0], step = (1.25 * 0.9) / (fps * Math.hypot(ax, az));
    n.y = floor; n.heading = Math.atan2(ax, az);
    for (let frame = 0; frame < 2 * fps; frame++) {
      n.x += ax * step; n.z += az * step;
      crowd.drawBodies(1 / fps);
      p.group.updateMatrixWorld(true);
      for (const { b, v } of hands) {
        const { x, y, z } = point.copy(v).applyMatrix4(bones[b].matrixWorld);
        const edge = windowSeat ? Math.min(z - 0.30, 0.60 - z) : 0.40 - Math.max(Math.abs(x), Math.abs(z - patioDist));
        depth = Math.max(depth, Math.min(edge, tableY - y, y - tableY + (windowSeat ? 0.04 : 0.075)));
      }
    }
    // The normal walking slump should return once the hands are free.
    const chest = p.group.getObjectByName('chest'), slumped = chest.quaternion.clone();
    p.update(0);
    assert.ok(Math.abs(chest.quaternion.angleTo(slumped) - 0.12) < 1e-5);
    p.dispose();
    exits++;
  }
  console.log('Low mood', windowSeat ? 'window' : 'patio', exits, 'exits, maximum hand intrusion mm', (depth * 1000).toFixed(2));
  assert.ok(depth < 0.001);
}
