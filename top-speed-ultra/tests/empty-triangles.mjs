// Triangles that can't be lit: with no area, or with a normal of no length. Every mesh of the walking venues is read: Diamond
// Boulevard with Orangewood Studio and The Schefller (every storey and the roof built), and the sports bar.
//   node tests/empty-triangles.mjs [dist/top-speed-ultra.html] [--look=low,ultra] [--only=lot57,stoppage] [--json=file]
// Why (2026-12-27): the roof mural's palm had a leaf whose corners lay on one line. Where rounding gave that line a pixel, its light
// was normalize(0) = not a number, and Ultra's bloom made a black block of it over half of the picture.
//   LINE  three different corners, no normal, and a material that lights by its normal: it can draw such a pixel. A failure.
//   dark  the same, but its material never asks for the normal (or it has an area but the material is unlit): nothing to see, listed
//   empty two corners are one, or it has a normal: it can't draw a pixel, or draws a good one; only its bytes are wasted. Counted
import { chromium } from 'playwright'; import { pathToFileURL } from 'node:url'; import { writeFileSync } from 'node:fs';
const A = process.argv.slice(2), opt = (k, d) => A.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, file = A.find((a) => !a.startsWith('--')) ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html', all = []; let bad = 0;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const look of opt('look', 'low,ultra').split(',')) for (const id of opt('only', 'lot57,stoppage').split(',')) {
  const p = await (await b.newContext({ viewport: { width: 390, height: 500 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(), errs = []; p.setDefaultTimeout(400000); p.on('pageerror', (e) => errs.push(String(e)));
  // (three.js names each scene it makes to a listener called this)
  await p.addInitScript((q) => { const T = window.__THREE_DEVTOOLS__ = new EventTarget(); window.__scenes = []; T.addEventListener('observe', (e) => { if (e.detail.isScene) window.__scenes.push(e.detail); });
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: q, style: q === 'low' ? 'retro' : 'standard', qualityChosen: true, adaptive: false, density: 'light', time: 'sunset', weather: 'clear', start: 'I-405 North' })); }, look);
  await p.goto(pathToFileURL(file).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
  await p.evaluate(() => window.__game.start('free', 'Anaheim: ' + window.__game.venues[0], null, { explicitStart: true })); await p.waitForFunction(() => !window.__game.inAttract, null, { polling: 300 });
  const n0 = await p.evaluate((id) => { const g = window.__game; if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); g.placeCar(g.city.graph.links[id === 'lot57' ? 880 : 745].path(), id === 'lot57' ? 58 : 152, 1, 0); g.stream(300); if (!g.arriveVenue()) throw Error('no park'); return window.__scenes.length; }, id);
  await p.evaluate(() => window.__game.getOut()); await p.waitForFunction(() => window.__onfoot?.ready, null, { polling: 300 });
  if (id === 'lot57') for (const l of ['L', '2', '5', 'R']) await p.evaluate((l) => { const f = window.__onfoot; f.schefllerTest.put(l); f.stepFrames(4, 1 / 30, null, 99); if (f.schefller().id !== l) throw Error('not on ' + l); }, l);
  const r = await p.evaluate((n0) => {
    const done = new Set(), out = []; let meshes = 0, tris = 0;
    for (const s of window.__scenes.slice(n0)) s.traverse((o) => {
      const g = o.geometry, P = g?.attributes?.position, N = g?.attributes?.normal; if (!o.isMesh || !P || done.has(g)) return; done.add(g); meshes++;
      const I = g.index, n = I ? I.count : P.count, raw = N && (N.isInterleavedBufferAttribute ? null : N.array), half = raw instanceof Uint16Array, mats = [o.material].flat(), lit = mats.some((m) => m.isShaderMaterial ? /\bnormal\b/.test(m.vertexShader) : (m.isMeshStandardMaterial || m.isMeshLambertMaterial || m.isMeshPhongMaterial || m.isMeshToonMaterial || m.isMeshMatcapMaterial) && !m.flatShading);
      const len = (j) => { if (!N) return 1; if (!raw) return Math.hypot(N.getX(j), N.getY(j), N.getZ(j)); const k = j * N.itemSize; return half && !N.normalized ? ((raw[k] | raw[k + 1] | raw[k + 2]) & 0x7fff) / 1 : Math.hypot(raw[k], raw[k + 1], raw[k + 2]); };
      let line = 0, face = 0, two = 0, thin = 0; tris += n / 3;
      for (let k = 0; k + 2 < n; k += 3) { const id = [0, 1, 2].map((q) => I ? I.getX(k + q) : k + q), v = id.map((j) => [P.getX(j), P.getY(j), P.getZ(j)]), u = [0, 1, 2].map((i) => v[1][i] - v[0][i]), w = [0, 1, 2].map((i) => v[2][i] - v[0][i]), area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2, none = id.some((j) => !(len(j) > 1e-6)), one = v[0].join() === v[1].join() || v[1].join() === v[2].join() || v[0].join() === v[2].join();
        if (one) two++; else if (none) area < 1e-9 ? line++ : face++; else if (area < 1e-12) thin++; }
      if (line + face + two + thin) out.push({ mesh: o.name || (o.parent?.name ? o.parent.name + ' >' : '?'), mat: mats.map((m) => m.name || m.type).join(), lit, tris: n / 3, line, face, two, thin });
    }); return { out, meshes, tris: Math.round(tris) }; }, n0);
  const hot = r.out.filter((m) => m.lit && m.line + m.face), dark = r.out.filter((m) => !m.lit && m.line + m.face), empty = r.out.reduce((s, m) => s + m.two + m.thin, 0); if (hot.length || errs.length || r.meshes < 50) bad++;
  console.log(`${hot.length || errs.length || r.meshes < 50 ? 'FAIL' : 'PASS'}  ${look} ${id}: ${r.meshes} shapes, ${r.tris} triangles; without a normal and lit by it: ${hot.reduce((s, m) => s + m.line + m.face, 0)} in ${hot.length}; unlit: ${dark.length}; empty: ${empty}; page errors ${errs.length}${errs[0] ? ' ' + errs[0] : ''}`);
  for (const m of hot) console.log(`      LINE ${m.mesh} (${m.mat}): ${m.line} without an area, ${m.face} with one, of ${m.tris}`); for (const m of dark) console.log(`      dark ${m.mesh} (${m.mat}): ${m.line + m.face} of ${m.tris}`);
  all.push({ look, id, ...r }); await p.context().close();
}
if (opt('json')) writeFileSync(opt('json'), JSON.stringify(all)); await b.close(); console.log(bad ? 'FAIL' : 'PASS'); process.exit(bad ? 1 : 0);
