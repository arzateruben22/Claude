// Lot 57 moves each body every frame but poses distant guests less often. Replay the real
// route and animation loop with one visible walker and no renderer, at phone and desktop rates.
import { build } from 'esbuild';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = resolve(root, 'tests/out/onfoot/lot57-walkers.mjs');
await build({
  stdin: { contents: `
    export { Group, Vector3 } from 'three';
    export { makeSkeleton } from './src/onfoot/people/skeleton';
    export { Animator } from './src/onfoot/people/anim';
    export { Crowd } from './src/onfoot/lot57/npcs';
    export { ClipLayer } from './src/onfoot/engine/sim/clips';
    export { castPerson, CROWD_CAST } from './src/onfoot/cast';
    export { LOOKS } from './src/onfoot/blocky/spec';
    export { blockyRig, layout } from './src/onfoot/blocky/figure';
  `, resolveDir: root },
  format: 'esm', platform: 'node', bundle: true, outfile: out, loader: { '.glb': 'dataurl', '.webp': 'empty' },
});
const { Group, Vector3, makeSkeleton, Animator, Crowd, ClipLayer, castPerson, CROWD_CAST, LOOKS, blockyRig, layout } = await import(pathToFileURL(out).href);

function sample(id, fps, dist, ultra, rep, walk) {
  const look = LOOKS[id], dims = layout(look), rig = blockyRig(look, dims);
  const sk = makeSkeleton(rig), opts = castPerson(id), anim = new Animator(rig, opts.body, opts.seed);
  const group = new Group();
  group.add(sk.root);
  const p = { group, play: a => anim.play(a), update: dt => anim.update(dt, sk.bones, sk.rest, () => {}, group) };
  // A clear 20 m route along +z at the regular walking speed.
  const n = { p, x: 0, z: 0, y: 0, ox: 0, oz: 0, heading: 0, mode: 'walker', role: 'walker',
    anim: 'idle', playing: 'idle', pose: 'stand', shown: true, route: walk ? [[0, 20]] : null, ri: 0,
    spd: 1.25, wipeT: 0, bones: {}, acc: 0, dist, rep, lookN: null, lookSent: null,
    look: null, lv: new Vector3(), lookAge: 0 };
  const crowd = Object.assign(Object.create(Crowd.prototype), {
    npcs: [n], walkers: [n], groups: [], prof: {}, simT: 0, frameN: 0, ultra, target: 0,
    clips: new ClipLayer(),   // (the party and greeting overlays since the on-foot social pass; none playing here)
  });
  const feet = ['footL', 'footR'].map(name => sk.skeleton.getBoneByName(name));
  const v = new Vector3(), prev = [null, null];
  let updates = 0, peak = 0, steps = 0;
  for (let f = 0; f < 5 * fps; f++) {
    crowd.update(1 / fps, {}, { x: 0, z: -10 });
    group.updateMatrixWorld(true);
    if (f < fps) continue; // steady walk
    updates += crowd.prof.animN;
    for (let i = 0; i < 2; i++) {
      feet[i].getWorldPosition(v);
      // A planted ankle moving backwards between frames shows the catch-up after a frozen pose.
      if (v.y > dims.ankleY + 0.01) { prev[i] = null; continue; }
      if (prev[i] !== null) { peak = Math.max(peak, prev[i] - v.z); steps++; }
      prev[i] = v.z;
    }
  }
  return { hz: updates / 4, peak, steps, z: n.z };
}

let failures = 0;
for (const fps of [30, 60]) {
  for (const [label, dist, ultra, rep, hz, walk = true] of [
    // (2026-12-21, "npcs aren't gliding") a walker within 40 m is posed every frame at every quality: at 10 poses a
    // second its planted feet slid (the walking check, tests/onfoot-talkwalk.mjs, measured 0.55 to 1.0 of the ground
    // covered); beyond 40 m High keeps its 5
    ['High', 24, false, 'm2', 30], ['High', 42, false, 'm2', 5], ['Ultra', 24, true, 'm2', 30],
    ['Ultra', 42, true, 'm2', 30], ['Ultra card', 42, true, 'imp', 0],
    ['Ultra idle', 42, true, 'm2', 5, false],
  ]) {
    const rows = CROWD_CAST.map(({ id }) => sample(id, fps, dist, ultra, rep, walk));
    const worst = Math.max(...rows.map(r => r.peak));
    const ok = rows.length && rows.every(r => r.hz === hz && Math.abs(r.z - (walk ? 6.25 : 0)) < 1e-5) &&
      (hz !== 30 || (worst < 0.03 && rows.every(r => r.steps > 0)));
    if (!ok) failures++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${label} at ${dist} m, ${fps} fps, ${rows[0].hz} poses/s, peak backward ankle step ${(100 * worst).toFixed(2)} cm`);
  }
}
if (failures) process.exitCode = 1;
