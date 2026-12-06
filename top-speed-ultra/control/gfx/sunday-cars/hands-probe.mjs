// The driver's hands against the whole cockpit, not only the rim: for a car in a game build, at each drawn wheel angle,
// how many of the hands' skin vertices lie inside a surface of the cockpit (the dash, the column, the cluster's hood, the
// wheel's castings, hub and paddles, the door), and how deep, by part. The rim itself (the leather, its carbon bar
// and stitching) is left to the suite's rim check (scarlattaRimDepth for the Rovente); the touch pads' faces, single
// surfaces inlaid in the castings, have no inside and are left out.
//   node control/gfx/sunday-cars/hands-probe.mjs <game html> [--car=rossini-scarlatta] [--angles=0,0.5,-0.5,0.8,-0.8,1.05,-1.05]
// Inside: the vertex's nearest point on the part's triangles is behind every one of the nearest triangles (within 0.2 mm
// of the nearest), more than 1 mm deep and less than 2 cm from it. Behind: for the wheel's parts (closed solids) against
// their shading normals; for the cabin's shells (open, their windings mixed) on the far side from the seat camera's eye,
// so hidden by that surface from the driver's eye. Prints JSON.
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const html = pos[0], CAR = opt('car', 'rossini-scarlatta'), ANGLES = opt('angles', '0,0.5,-0.5,0.8,-0.8,1.05,-1.05').split(',').map(Number);
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: 'retro', v: 6, adaptive: false, density: 'none', time: 'day', weather: 'clear', packTest: true, owner: true, qualityChosen: true });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
const r = await page.evaluate(([id, angles]) => {
  const g = window.__game, car0 = g.car.config.car;
  g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
  g.car.configure({ ...g.car.config, car: id });
  const ck = g.car.interior, w = ck.wheel, arms = g.car.arms, a0 = w.rotation.z;
  let root = w; while (root.parent) root = root.parent;
  const V = w.position.constructor, v = new V(), RIM = new Set(['alcW', 'carbon', 'stitch', 'stripeW']), FACES = new Set(['scarPad']);
  const inWheel = new Set(); w.traverse((o) => inWheel.add(o));
  const out = [];
  for (const a of angles) {
    w.rotation.z = a; arms.setWheelAngle(a, 0); root.updateMatrixWorld(true);
    // (everything in the car's own frame: the cockpit group's)
    const toCar = new ck.group.matrixWorld.constructor().copy(ck.group.matrixWorld).invert();
    // the hands' skin vertices (car-frame world), and the box round them
    const hv = [], armNames = [];
    arms.group.traverse((m) => {
      if (!m.isMesh || !m.visible) return;
      const P = m.geometry.attributes.position, nm = armNames.push(m.name || m.parent?.name || '?') - 1;
      for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(toCar); hv.push(v.x, v.y, v.z, nm); }
    });
    // the wheel's centre and its plane: only vertices within 0.3 m of the hub are the hands at the wheel
    const hub = new V(); w.getWorldPosition(hub); hub.applyMatrix4(toCar);
    // the seat camera's eye (PlayerCar's eye, its nudge included), in the car's frame
    const eye = new V(); g.car.eye.getWorldPosition(eye); eye.applyMatrix4(toCar);
    // car frame to the wheel's own frame
    const toWheel = new ck.group.matrixWorld.constructor().copy(w.matrixWorld).invert().multiply(ck.group.matrixWorld);
    const near = [];
    const nearArm = [];
    for (let i = 0; i < hv.length; i += 4) if (Math.hypot(hv[i] - hub.x, hv[i + 1] - hub.y, hv[i + 2] - hub.z) < 0.32) { near.push(hv[i], hv[i + 1], hv[i + 2]); nearArm.push(armNames[hv[i + 3]] + (hv[i] < hub.x ? '/L' : '/R')); }
    let bx0 = Infinity, by0 = Infinity, bz0 = Infinity, bx1 = -Infinity, by1 = -Infinity, bz1 = -Infinity;
    for (let i = 0; i < near.length; i += 3) { bx0 = Math.min(bx0, near[i]); bx1 = Math.max(bx1, near[i]); by0 = Math.min(by0, near[i + 1]); by1 = Math.max(by1, near[i + 1]); bz0 = Math.min(bz0, near[i + 2]); bz1 = Math.max(bz1, near[i + 2]); }
    const pad = 0.03; bx0 -= pad; by0 -= pad; bz0 -= pad; bx1 += pad; by1 += pad; bz1 += pad;
    // the cockpit's triangles in that box (the rim's own parts left out), with their shading normals, in a 1.5 cm grid
    const C = 0.015, grid = new Map(), tris = [];
    const key = (x, y, z) => `${Math.floor(x / C)},${Math.floor(y / C)},${Math.floor(z / C)}`;
    const p0 = new V(), p1 = new V(), p2 = new V(), n0 = new V(), n1 = new V(), n2 = new V();
    ck.group.traverse((m) => {
      if (!m.isMesh || !m.visible || (inWheel.has(m) && (RIM.has(m.name) || FACES.has(m.name)))) return;
      const P = m.geometry.attributes.position, N = m.geometry.attributes.normal, I = m.geometry.index, n = I ? I.count : P.count;
      const nm = new m.matrixWorld.constructor().copy(m.matrixWorld).premultiply(toCar);
      for (let k = 0; k < n; k += 3) {
        const i0 = I ? I.getX(k) : k, i1 = I ? I.getX(k + 1) : k + 1, i2 = I ? I.getX(k + 2) : k + 2;
        p0.fromBufferAttribute(P, i0).applyMatrix4(nm); p1.fromBufferAttribute(P, i1).applyMatrix4(nm); p2.fromBufferAttribute(P, i2).applyMatrix4(nm);
        const lo = [Math.min(p0.x, p1.x, p2.x), Math.min(p0.y, p1.y, p2.y), Math.min(p0.z, p1.z, p2.z)], hi = [Math.max(p0.x, p1.x, p2.x), Math.max(p0.y, p1.y, p2.y), Math.max(p0.z, p1.z, p2.z)];
        if (hi[0] < bx0 || lo[0] > bx1 || hi[1] < by0 || lo[1] > by1 || hi[2] < bz0 || lo[2] > bz1) continue;
        // the shading normal (the mean of its vertices' normals, to world), else its winding
        let nx, ny, nz;
        if (N) {
          n0.fromBufferAttribute(N, i0).add(n1.fromBufferAttribute(N, i1)).add(n2.fromBufferAttribute(N, i2)).transformDirection(nm);
          nx = n0.x; ny = n0.y; nz = n0.z;
        } else { n0.subVectors(p1, p0).cross(n1.subVectors(p2, p0)).normalize(); nx = n0.x; ny = n0.y; nz = n0.z; }
        const t = tris.length;
        // (the cabin's shells are open and their windings mixed: for them the side the driver's eye is on is the front;
        // the wheel's parts are closed solids, their shading normals face out)
        n1.subVectors(p1, p0).cross(n2.subVectors(p2, p0));
        // (the paddles, fixed to the column, and the cabin's small closed parts, the window switches' pad and rockers, the
        // bezels and trim lines, are closed solids as the wheel's parts are)
        const wheelPart = inWheel.has(m) || ['bronze', 'scarBlade', 'scarMark', 'anod', 'alu', 'gloss'].includes(m.name);
        if (!wheelPart) { const se = (eye.x - p0.x) * n1.x + (eye.y - p0.y) * n1.y + (eye.z - p0.z) * n1.z; if (se < 0) n1.negate(); nx = n1.x; ny = n1.y; nz = n1.z; }
        tris.push([p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, nx, ny, nz, m.name + (inWheel.has(m) ? '@wheel' : '')]);
        for (let x = Math.floor(lo[0] / C); x <= Math.floor(hi[0] / C); x++) for (let y = Math.floor(lo[1] / C); y <= Math.floor(hi[1] / C); y++) for (let z = Math.floor(lo[2] / C); z <= Math.floor(hi[2] / C); z++) {
          const kk = `${x},${y},${z}`; let l = grid.get(kk); if (!l) grid.set(kk, (l = [])); l.push(t);
        }
      }
    });
    // the nearest point of a triangle to q (Ericson, Real-Time Collision Detection 5.1.5)
    const cp = (q, T) => {
      const ax = T[0], ay = T[1], az = T[2], abx = T[3] - ax, aby = T[4] - ay, abz = T[5] - az, acx = T[6] - ax, acy = T[7] - ay, acz = T[8] - az;
      const apx = q[0] - ax, apy = q[1] - ay, apz = q[2] - az;
      const d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
      if (d1 <= 0 && d2 <= 0) return [ax, ay, az];
      const bpx = q[0] - T[3], bpy = q[1] - T[4], bpz = q[2] - T[5];
      const d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz;
      if (d3 >= 0 && d4 <= d3) return [T[3], T[4], T[5]];
      const vc = d1 * d4 - d3 * d2;
      if (vc <= 0 && d1 >= 0 && d3 <= 0) { const s = d1 / (d1 - d3); return [ax + s * abx, ay + s * aby, az + s * abz]; }
      const cpx = q[0] - T[6], cpy = q[1] - T[7], cpz = q[2] - T[8];
      const d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz;
      if (d6 >= 0 && d5 <= d6) return [T[6], T[7], T[8]];
      const vb = d5 * d2 - d1 * d6;
      if (vb <= 0 && d2 >= 0 && d6 <= 0) { const s = d2 / (d2 - d6); return [ax + s * acx, ay + s * acy, az + s * acz]; }
      const va = d3 * d6 - d5 * d4;
      if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const s = (d4 - d3) / ((d4 - d3) + (d5 - d6)); return [T[3] + s * (T[6] - T[3]), T[4] + s * (T[7] - T[4]), T[5] + s * (T[8] - T[5])]; }
      const den = 1 / (va + vb + vc), s = vb * den, u = vc * den;
      return [ax + abx * s + acx * u, ay + aby * s + acy * u, az + abz * s + acz * u];
    };
    const byPart = {};
    let inside = 0, deep = 0, tested = 0;
    for (let i = 0; i < near.length; i += 3) {
      const q = [near[i], near[i + 1], near[i + 2]], seen = new Set();
      let best = Infinity; const cand = [];
      const gx = Math.floor(q[0] / C), gy = Math.floor(q[1] / C), gz = Math.floor(q[2] / C);
      for (let x = gx - 1; x <= gx + 1; x++) for (let y = gy - 1; y <= gy + 1; y++) for (let z = gz - 1; z <= gz + 1; z++) {
        const l = grid.get(`${x},${y},${z}`); if (!l) continue;
        for (const t of l) { if (seen.has(t)) continue; seen.add(t); const c = cp(q, tris[t]), d = Math.hypot(q[0] - c[0], q[1] - c[1], q[2] - c[2]); cand.push([d, t, c]); if (d < best) best = d; }
      }
      if (best > 0.02) continue;
      tested++;
      // inside only if behind every triangle that is (within 0.2 mm) the nearest
      const ties = cand.filter((c) => c[0] <= best + 0.0002);
      const behind = ties.every(([d, t, c]) => { const T = tris[t]; return (q[0] - c[0]) * T[9] + (q[1] - c[1]) * T[10] + (q[2] - c[2]) * T[11] < 0; });
      if (behind && best > 0.001) {
        inside++; deep = Math.max(deep, best);
        const part = tris[ties[0][1]][12] + ' <- ' + nearArm[i / 3];
        const b = byPart[part] ?? (byPart[part] = { n: 0, deepMm: 0, at: null, wf: null, box: null }); b.n++;
        // (and in the wheel's own frame: x across, y up its face, z toward the driver)
        const wq = new V(q[0], q[1], q[2]).applyMatrix4(toWheel);
        b.box = b.box ? [Math.min(b.box[0], wq.x), Math.max(b.box[1], wq.x), Math.min(b.box[2], wq.y), Math.max(b.box[3], wq.y), Math.min(b.box[4], wq.z), Math.max(b.box[5], wq.z)] : [wq.x, wq.x, wq.y, wq.y, wq.z, wq.z];
        if (best * 1000 > b.deepMm) { b.deepMm = +(best * 1000).toFixed(1); b.at = q.map((x) => +x.toFixed(3)); b.wf = [wq.x, wq.y, wq.z].map((x) => +x.toFixed(4)); }
      }
    }
    for (const b of Object.values(byPart)) b.box = b.box.map((x) => +x.toFixed(4));
    out.push({ eye: eye.toArray().map((x) => +x.toFixed(3)), a, handVerts: near.length / 3, tested, tris: tris.length, inside, deepMm: +(deep * 1000).toFixed(1), byPart, arms: [...new Set(armNames)].join(',') });
  }
  w.rotation.z = a0; arms.setWheelAngle(a0, 0);
  return out;
}, [CAR, ANGLES]);
console.log(JSON.stringify({ car: CAR, r, errors }, null, 1));
await browser.close();
