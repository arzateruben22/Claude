// node same.mjs <dist> <out folder> [quality] [venue]: the same fixed views, by day and at night, for a comparison of two builds
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs';
const [dist, out, quality = 'low', venue = 'lot57', who = 'chad'] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const c = await b.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }), p = await c.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => console.log('ERR', e.message));
const t0 = Date.now();
await p.goto(pathToFileURL(`${dist}/${venue === 'lot57' ? 'onfoot/index.html' : 'sportsbar/sportsbar.html'}`).href + `?char=${who}&pack=test&view=third&quality=${quality}&day=Sun&hour=12.5&hint=0`);
await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 200 }); console.log('up', ((Date.now() - t0) / 1000).toFixed(1), await p.evaluate(() => [window.__onfoot.buildMs, JSON.stringify(window.__onfoot.textures?.() ?? null).slice(0, 200)].join(' ')));
await p.waitForTimeout(3000);
await p.addStyleTag({ content: 'body > *:not(canvas):not(#view) { visibility: hidden !important } #view, canvas#view { visibility: visible !important }' });
for (const [name, hour] of [['day', 12.5], ['night', 21.5]]) {
  await p.evaluate((h) => window.__onfoot.setClock('Sun', h), hour); await p.waitForTimeout(1500);
  const q = await p.evaluate(() => window.__onfoot.pos()), s = Math.sin(q.heading), k = Math.cos(q.heading), y = q.y ?? 0;
  const views = { face: [q.x + s * 0.95, y + 1.6, q.z + k * 0.95, q.x, y + 1.6, q.z], body: [q.x + s * 2.6, y + 1.5, q.z + k * 2.6, q.x, y + 1.1, q.z], place: [q.x - s * 2, y + 2.2, q.z - k * 2, q.x + s * 20, y + 1.6, q.z + k * 20], back: [q.x + s * 2, y + 2.2, q.z + k * 2, q.x - s * 20, y + 1.8, q.z - k * 20] };
  for (const [v, cam] of Object.entries(views)) { await p.evaluate((c) => window.__onfoot.camera(c), cam); await p.waitForTimeout(900); await p.screenshot({ path: `${out}/${venue}-${quality}-${name}-${v}.png` }); }
}
await b.close();
