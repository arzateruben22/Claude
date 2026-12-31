// The mystery hypercar and what the mirrors round it show, drawn as numbers for tools/mystery-reveal.py: the car once as the camera sees it, then
// once for each mirror (the car carried across the mirror's plane, seen by the same camera: the law of reflection), then once for each
// mirror seen in a mirror.   node tools/mystery-mirrors.cjs <built game page> <out folder>
// red: how far a surface turns away from the eye; green: the car; blue: its lamps (1 rear, 0.5 front). scene.json: the camera and the mirrors.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [page, out] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
const EYE = [-4.8, 2.15, 8.5], AIM = [0, 0.95, 0], FOV = 34, N = 9, R = 4.0, TALL = 2.6, SPREAD = (112 * Math.PI) / 180;
const away = Math.atan2(-EYE[0], -EYE[2]), at = (a) => [R * Math.sin(away + a), R * Math.cos(away + a)];
const mirrors = Array.from({ length: N }, (_, i) => ({ a: at(-SPREAD + (2 * SPREAD * i) / N), b: at(-SPREAD + (2 * SPREAD * (i + 1)) / N) }));
/** the reflection in a mirror's (upright) plane, as a 4 x 4, column by column */
const across = ({ a, b }) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = -dz / l, nz = dx / l, d = nx * a[0] + nz * a[1]; return [1 - 2 * nx * nx, 0, -2 * nx * nz, 0, 0, 1, 0, 0, -2 * nx * nz, 0, 1 - 2 * nz * nz, 0, 2 * d * nx, 0, 2 * d * nz, 1]; };
const mul = (A, B) => Array.from({ length: 16 }, (_, k) => { const c = k >> 2, r = k & 3; let s = 0; for (let i = 0; i < 4; i++) s += A[i * 4 + r] * B[c * 4 + i]; return s; });
const S = mirrors.map(across), ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], jobs = [['car', ID], ['floor', ID.map((v, i) => (i === 5 ? -1 : v))]];
S.forEach((s, i) => jobs.push([`m${i}`, s])); S.forEach((s, i) => S.forEach((q, j) => { if (i !== j) jobs.push([`m${i}-${j}`, mul(s, q)]); }));
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'] });
  const share = Array.from({ length: 3 }, (_, k) => jobs.filter((_j, i) => i % 3 === k));
  await Promise.all(share.map(async (mine, k) => {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto('file://' + path.resolve(page)); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 90000, polling: 300 });
    await p.exposeFunction('keep', (n, u) => fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(u.split(',')[1], 'base64')));
    const m = await p.evaluate(async ([mine, EYE, AIM, FOV]) => {
      const g = window.__game, o = g.buildStage, d = g.drawStage; let cam = null, done = false;
      g.buildStage = function (...a) {
        const s = o.apply(this, a), car = s.car; car.updateMatrixWorld(true); const v = car.position.clone();
        s.scene.traverse((m) => {
          if (!m.isMesh && !m.isPoints && !m.isLine && !m.isSprite) return; let q = m, cc = false; while (q) { if (q === car) cc = true; q = q.parent; }
          if (!cc || m.name === 'contact-shadow') { m.visible = false; return; }
          m.geometry.computeBoundingBox(); m.frustumCulled = false; const B = m.geometry.boundingBox, z = [B.max.x - B.min.x, B.max.y - B.min.y, B.max.z - B.min.z].sort((a, b) => a - b); if (z[0] < .02 && z[1] > 1.2) { m.visible = false; return; }
          B.getCenter(v); const front = car.worldToLocal(m.localToWorld(v)).z < -1;
          for (const M of [m.material].flat()) { const lit = M.emissive && M.emissiveIntensity * (M.emissive.r + M.emissive.g + M.emissive.b) > .3, has = /Standard|Physical|Lambert|Phong/.test(M.type), front2 = front && !(M.emissive && M.emissive.r > 2 * M.emissive.g);
            M.onBeforeCompile = (S) => { S.fragmentShader = S.fragmentShader.replace(/\}\s*$/, has ? `vec3 vN=normalize(normal),vV=normalize(vViewPosition);float fr=pow(1.-abs(dot(vN,vV)),2.2);gl_FragColor=vec4(fr,1.,${lit ? (front2 ? '.5' : '1.') : '0.'},1.);}` : 'gl_FragColor=vec4(0.,1.,0.,1.);}'); };
            M.transparent = false; M.toneMapped = false; M.customProgramCacheKey = () => 'r' + M.uuid + front; M.needsUpdate = true; }
        });
        s.scene.background = null; s.scene.fog = null; return s;
      };
      g.drawStage = function (st, t, kind, cv, fine) {
        const f = st.camera, q = st.car, v = q.position.clone(), M = q.matrixWorld.clone(); if (done) return d.call(this, st, t, kind, cv, fine);
        q.updateMatrixWorld(true); M.copy(q.matrixWorld); const e = q.localToWorld(v.clone().set(...EYE)), w = q.localToWorld(v.clone().set(...AIM)), P = q.parent.matrixWorld.clone().invert(), X = M.clone();
        q.matrixAutoUpdate = false; let r = null;
        for (const [n, s] of mine) { f.fov = FOV; f.position.copy(e); f.lookAt(w); f.updateMatrixWorld(); X.fromArray(s); q.matrix.copy(P).multiply(M).multiply(X); q.matrixWorldNeedsUpdate = true; r = d.call(this, st, t, kind, cv, true); window.keep(n, cv.toDataURL('image/png')); }
        cam = f.projectionMatrix.clone().multiply(f.matrixWorldInverse).multiply(M).toArray(); done = true; return r;
      };
      try { await g.drawShipped("oc-hyper", 1280, 720).catch((e) => { if (!cam) throw e; }); } finally { g.buildStage = o; g.drawStage = d; } return cam;
    }, [mine, EYE, AIM, FOV]);
    if (!k) fs.writeFileSync(path.join(out, 'scene.json'), JSON.stringify({ cam: m, mirrors, tall: TALL, eye: EYE }));
  }));
  await b.close();
})().catch((e) => { console.log(String(e).slice(0, 600)); process.exit(1); });
