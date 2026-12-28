// THE BLUE FLASH (2026-12-28): for one frame the road was drawn over half the cabin, in Anaheim at night on Ultra. A road triangle with a corner in the
// very plane of the eye came out nearer than the dashboard (src/game/render/eye-plane.ts). In the real game, parked in Anaheim, this takes the road's own
// long triangles near the seat, moves the eye until a corner lies in its plane (0 to half a millimetre before or behind it), and draws the street with
// the game's own material behind a white sheet 30 cm ahead of the eye. No road is that near, so whatever shows on the sheet is the fault.
// Then the same view in the game itself: the picture with the corner in the plane against the one with the eye 3 mm further on.
//   node tests/eye-plane.mjs [dist/top-speed-ultra.html] [--quality=ultra,low] [--out=folder for the pictures]
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { png } from './film-lib.mjs';

const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d, OUT = arg('out', '');
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
if (OUT) mkdirSync(OUT, { recursive: true });
const T3 = (await build({ stdin: { contents: "export { WebGLRenderTarget, Scene, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3, Matrix4, Euler } from 'three';", resolveDir: process.cwd() }, bundle: true, write: false, format: 'iife', globalName: 'T3', logLevel: 'error' })).outputFiles[0].text;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const bad = [];
for (const quality of arg('quality', 'ultra,low').split(',')) {
  const page = await browser.newPage({ viewport: { width: 393, height: 739 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }); page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => bad.push(`${quality}: ${e.message}`)); page.on('console', (m) => { if (m.type() === 'error' && /shader|program/i.test(m.text())) bad.push(`${quality}: ${m.text().slice(0, 300)}`); });
  await page.addInitScript((q) => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: q, style: q === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, start: 'Anaheim: Harbor Blvd', density: 'none', time: 'night', weather: 'clear', graphicsCheck: 'done' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: q, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  }, quality);
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  await page.addScriptTag({ content: T3 });
  const r = await page.evaluate(async () => {
    const g = window.__game, T = window.T3; await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.cars.length = 0;
    g.placeCar(g.city.graph.links[880].path(), 58, 1, 0.3); g.stream(300); g.fastForward(0.3, { brake: 1 }); g.input.clear(); cancelAnimationFrame(g.raf); g.testHold = true; for (let i = 0; i < 3; i++) { g.updateCamera(1); g.draw(1e6 + i, 0); } g.camera.updateMatrixWorld(true);
    const R = g.renderer, W = 196, H = 370, cam = g.camera.clone(), eye = new T.Vector3().setFromMatrixPosition(g.camera.matrixWorld), tiles = [...g.city.active.values()].filter((m) => m.visible);
    cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false;
    // the road's long triangles about the seat: their corners, below the eye
    const corners = new Map(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
    for (const m of tiles) { const P = m.geometry.attributes.position, I = m.geometry.index; for (let i = 0; i < I.count; i += 3) { [a, b, c].forEach((v, k) => v.fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(m.matrixWorld)); if (Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) < 6) continue;
      for (const v of [a, b, c]) if (eye.y - v.y > 0.4 && eye.y - v.y < 1.6 && Math.hypot(v.x - eye.x, v.z - eye.z) < 9) corners.set(v.toArray().map((x) => x.toFixed(2)).join(), v.clone()); } }
    const at = [...corners.values()].sort((p, q) => Math.hypot(p.x - eye.x, p.z - eye.z) - Math.hypot(q.x - eye.x, q.z - eye.z)).slice(0, 12);
    const street = new T.Scene(), sheet = new T.Mesh(new T.PlaneGeometry(4, 4), new T.MeshBasicMaterial({ color: 0xffffff, side: 2 })), rt = new T.WebGLRenderTarget(W, H), px = new Uint8Array(W * H * 4); street.matrixWorldAutoUpdate = false; sheet.matrixAutoUpdate = false; street.add(sheet);
    for (const m of tiles) { const q = new T.Mesh(m.geometry, m.material); q.matrixAutoUpdate = false; q.matrixWorld.copy(m.matrixWorld); q.frustumCulled = false; street.add(q); }
    const look = (yaw, pitch, corner, w) => { const M = new T.Matrix4().makeRotationFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ')), e = M.elements, f = new T.Vector3(-e[8], -e[9], -e[10]), p = eye.clone(); p.addScaledVector(f, corner.clone().sub(p).dot(f) - w); return M.setPosition(p); };
    const over = (M) => { cam.matrixWorld.copy(M); cam.matrixWorldInverse.copy(M).invert(); sheet.matrixWorld.copy(M).multiply(new T.Matrix4().makeTranslation(0, 0, -0.3)); const old = R.getRenderTarget(); R.setRenderTarget(rt); R.clear(); R.render(street, cam); R.readRenderTargetPixels(rt, 0, 0, W, H, px); R.setRenderTarget(old); let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 250) n++; return n / (W * H); };
    if (!at.length) throw Error('no road corners by the seat');
    const E = new T.Euler().setFromRotationMatrix(g.camera.matrixWorld, 'YXZ'), out = { corners: at.length, looked: 0, hits: 0, most: 0 }; let worst = null;
    for (const corner of at) for (const dy of [-0.2, 0, 0.2]) for (const w of [0, 1e-5, -1e-5, 1e-4, -1e-4, 5e-4]) { const M = look(E.y + dy, E.x, corner, w); if (Math.hypot(M.elements[12] - eye.x, M.elements[14] - eye.z) > 6) continue; out.looked++; const n = over(M); if (n > 0.002) out.hits++; if (n > out.most || !worst) { out.most = Math.max(n, out.most); worst = { yaw: E.y + dy, corner, w }; } }
    // the game's own picture from the worst of them (or the first), and from 3 mm further on
    const u = Object.getPrototypeOf(g.camera).updateMatrixWorld, car = g.car.root; window.__at = (d) => { const M = look(worst.yaw, E.x, worst.corner, worst.w + d), e = M.elements, C = g.camera; const move = new T.Vector3(e[12], e[13], e[14]).sub(eye);
      window.__move ??= car.position.clone(); C.updateMatrixWorld = function () { car.position.copy(window.__move).add(move); car.updateMatrixWorld(true); this.matrixWorld.copy(M); this.matrixWorldInverse.copy(M).invert(); }; for (let i = 0; i < 3; i++) g.draw(1e6 + i, 0); C.updateMatrixWorld = u; return g.renderer.domElement.toDataURL('image/png'); };
    return out;
  });
  const shot = async (d) => Buffer.from((await page.evaluate((d) => window.__at(d), d)).split(',')[1], 'base64');
  const [p, q] = [await shot(0), await shot(0.003)], [P, Q] = [png(p), png(q)], n = P.d.length / (P.w * P.h); let far = 0; for (let i = 0; i < P.d.length; i += n) if (Math.abs(P.d[i] - Q.d[i]) + Math.abs(P.d[i + 1] - Q.d[i + 1]) + Math.abs(P.d[i + 2] - Q.d[i + 2]) > 40) far++; const part = far / (P.w * P.h);
  if (OUT) { const { writeFileSync } = await import('node:fs'); writeFileSync(join(OUT, `${quality}-in-the-plane.png`), p); writeFileSync(join(OUT, `${quality}-3mm-on.png`), q); }
  console.log(`${quality}: ${r.corners} corners, ${r.looked} views, road over the sheet in ${r.hits}, ${(r.most * 100).toFixed(1)} % of it at most; the game's picture ${(part * 100).toFixed(2)} % other than 3 mm further on`);
  if (r.looked < 60) bad.push(`${quality}: only ${r.looked} views`); if (r.hits) bad.push(`${quality}: the road is drawn over what is nearer in ${r.hits} of ${r.looked} views`); if (part > 0.02) bad.push(`${quality}: ${(part * 100).toFixed(1)} % of the picture changes in 3 mm`);
  await page.close();
}
await browser.close(); assert.deepEqual(bad, [], `${bad.length} failed`); console.log('PASS eye-plane');
