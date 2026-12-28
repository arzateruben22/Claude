// The Rossinis' dash displays and rev counter on Retro Low can be read whichever way the sun or the moon stands: a camera from the driver's eye
// straight at each one, the wheel and the arms away, the light turned full circle; white text against its ground, at least 4.5 : 1.
//   node tests/retro-displays.mjs [game.html] [--time=night,sunset] [--cars=rossini-gt,...]      (about a minute)
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const file = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html', opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3).split(',');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
let bad = 0; const check = (ok, what) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) bad++; };
for (const time of opt('time', 'night,sunset')) {
  const page = await (await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true })).newPage();
  page.setDefaultTimeout(120000); page.on('pageerror', (e) => check(false, 'page error ' + e));
  await page.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true, time, weather: 'clear', music: 0 });
  await page.goto(pathToFileURL(path.resolve(file)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
  await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 });
  for (const id of opt('cars', 'rossini-gt,rossini-brio,rossini-corsa')) {
    const r = await page.evaluate(async (id) => {
      const g = window.__game; g.skipIntro?.(); g.endRun = () => {}; Object.defineProperty(g, 'carId', { get: () => id, configurable: true }); g.applyCarChoice(); g.setCam('cockpit');
      if (!window.__still) { window.__still = 1; cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f)); }
      let now = performance.now(); const one = () => { now += 33; g.last = now - 33; g.frame(now); }; for (let i = 0; i < 12; i++) { one(); await new Promise((f) => setTimeout(f, 40)); }
      const V = g.camera.position.constructor, rr = g.renderer, ren = rr.render, cam0 = g.updateCamera, sim = g.simulate; let turn = 0, eye = null; g.simulate = () => {};
      rr.render = function (s, c) { const L = g.env.sun, t = L.target.position, p = L.position.clone(), q = p.clone().sub(t), a = Math.cos(turn), b = Math.sin(turn); L.position.set(t.x + q.x * a - q.z * b, t.y + q.y, t.z + q.x * b + q.z * a); L.updateMatrixWorld(); ren.call(this, s, c); L.position.copy(p); L.updateMatrixWorld(); };
      g.updateCamera = function (dt) { cam0.call(this, dt); eye?.(g.camera); };
      const away = []; g.car.root.traverse((o) => { if (/hand|arm|wheel/i.test(o.name) && o !== g.car.root) away.push([o, o.scale.clone()]); });
      const el = rr.domElement, C = document.createElement('canvas'); C.width = 220; C.height = 130; const x = C.getContext('2d', { willReadFrequently: true });
      const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, out = {};
      for (const n of ['screenL', 'screenR', 'cluster']) { const o = g.car.root.getObjectByName(n); if (!o) continue; let low = 99;
        for (let k = 0; k < 36; k++) { turn = k * Math.PI / 18; for (const [h] of away) h.scale.setScalar(1e-4);
          eye = (c) => { o.updateWorldMatrix(true, false); o.geometry.computeBoundingBox(); const m = o.geometry.boundingBox.getCenter(new V()).applyMatrix4(o.matrixWorld); c.up.set(0, 1, 0); c.lookAt(m); c.fov = 11; c.updateProjectionMatrix(); c.updateMatrixWorld(); };
          one(); const w = el.width * 0.96, h = w * 130 / 220; x.drawImage(el, (el.width - w) / 2, (el.height - h) / 2, w, h, 0, 0, 220, 130);
          const d = x.getImageData(60, 35, 100, 60).data, L = []; for (let i = 0; i < d.length; i += 4) L.push(0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2])); L.sort((a, b) => a - b);
          low = Math.min(low, (L[Math.floor(L.length * 0.985)] + 0.05) / (L[L.length >> 1] + 0.05)); }
        out[n] = +low.toFixed(1); }
      for (const [h, s] of away) h.scale.copy(s); rr.render = ren; g.updateCamera = cam0; g.simulate = sim; return out; }, id);
    check(r.screenL >= 4.5 && r.screenR >= 4.5 && r.cluster >= 4.5, `${time}, ${id}: the left display ${r.screenL} : 1 at worst, the right one ${r.screenR} : 1, the rev counter ${r.cluster} : 1`);
  }
  await page.close();
}
console.log(bad ? `${bad} failed` : 'all passed'); await browser.close(); process.exit(bad ? 1 : 0);
