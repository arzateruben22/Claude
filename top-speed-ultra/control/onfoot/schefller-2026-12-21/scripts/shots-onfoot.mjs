// node shots-onfoot.mjs <page.html> <outDir> <tag> [views=a,b] [combos=390x844:low,...]
// The walking page from fixed cameras (game metres), day and night. One boot; the size and the preset change in place.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..', '..');   // (this file is control/onfoot/schefller-2026-12-21/scripts/)
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const [page0, out, tag] = process.argv.slice(2);
const opt = (k, d) => (process.argv.find((a) => a.startsWith(k + '=')) ?? `${k}=${d}`).slice(k.length + 1);
const V = {
  lawn: { cam: [-5056, 2.4, -8380, -5121, 9.5, -8441] },
  corner: { cam: [-5050, 2.2, -8394, -5098, 9, -8452] },
  sign: { cam: [-5068, 2.0, -8368, -4900, 16, -8600] },
  lot: { cam: [-5080, 1.7, -8320, -5121, 10, -8441] },
  door: { cam: [-5112, 1.7, -8430, -5121, 3.2, -8441] },
  roof: { cam: [-5110, 19.4, -8465, -4867, 14, -8875] },
  east: { cam: [-5020, 2.0, -8425, -5086, 9, -8500] },
};
const views = opt('views', 'lawn,corner,sign,lot').split(','), night = opt('night', 'lawn,sign').split(',').filter(Boolean);
const combos = opt('combos', '390x844:low,390x844:ultra,1280x720:low,1280x720:ultra').split(',').map((c) => { const [s, q] = c.split(':'); return { w: +s.split('x')[0], h: +s.split('x')[1], q }; });
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const ctx = await browser.newContext({ viewport: { width: combos[0].w, height: combos[0].h } });
const page = await ctx.newPage(); page.setDefaultTimeout(1500000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
const t0 = Date.now();
await page.goto(pathToFileURL(page0).href + '?quality=' + combos[0].q);
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 1500000, polling: 500 });
console.log('boot', Math.round((Date.now() - t0) / 1000), 's', await page.evaluate(() => window.__onfootError ?? 'ok'));
const frames = async (n = 3) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 1500000, polling: 200 }); };
const stats = {};
for (const c of combos) {
  await page.setViewportSize({ width: c.w, height: c.h });
  await page.evaluate((q) => window.__onfoot.setQuality(q), c.q);
  await frames(3);
  for (const [clock, list] of [[['Sun', 12.5], views], [['Sat', 21], night]]) {
    if (!list.length) continue;
    await page.evaluate(([d, h]) => window.__onfoot.setClock(d, h), clock);
    for (const v of list) {
      await page.evaluate((o) => { const f = window.__onfoot; f.view('first'); const dx = o.cam[0] - o.cam[3], dz = o.cam[2] - o.cam[5], l = Math.hypot(dx, dz); f.go(o.go ? o.go[0] : o.cam[0] + 14 * dx / l, o.go ? o.go[1] : o.cam[2] + 14 * dz / l); f.camera(o.cam); }, V[v]);
      await frames(4);
      const name = `${tag}-${v}-${clock[1] > 18 ? 'night' : 'day'}-${c.w}x${c.h}-${c.q === 'low' ? 'retro' : c.q}.png`;
      await page.screenshot({ path: path.join(out, name), timeout: 900000 });
      const s = await page.evaluate(() => { const s = window.__onfoot.stats(); return { calls: s.calls, tris: s.triangles ?? s.tris, q: s.quality }; });
      stats[name] = s; console.log(name, JSON.stringify(s), Math.round((Date.now() - t0) / 1000) + ' s');
    }
  }
}
writeFileSync(path.join(out, `${tag}-stats.json`), JSON.stringify({ errors, stats }, null, 1));
console.log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
