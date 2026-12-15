// Requires the on-foot build. Run npx vite build --config src/onfoot/vite.config.ts first.
import { existsSync } from 'node:fs';
import { venueBrowser } from './venue-browser.mjs';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const { outputFiles } = await build({
  stdin: { contents: `export * from './src/game/venue-names';
    export { VENUES } from './src/game/venues';
    export { loadSettings } from './src/game/settings';`, resolveDir: process.cwd() },
  bundle: true, write: false, format: 'esm', platform: 'node', define: { 'import.meta.env': '{}' },
});
const { LOT57_NAME, LOT57_ROAD, LOT57_START, LOT57_START_OLD, VENUES, shownRoad, loadSettings } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const saved = new Map([['tsu.settings', JSON.stringify({ start: LOT57_START_OLD })]]);
globalThis.localStorage = { getItem: k => saved.get(k), setItem: (k,v) => saved.set(k,v) };
assert.equal(loadSettings().start, LOT57_START);
assert.equal(VENUES.find(v => v.id === 'lot57').name, LOT57_NAME);
assert.equal(shownRoad(LOT57_ROAD), LOT57_NAME);
console.log('PASS old Free Drive start, venue ID, road label');
const url = pathToFileURL(resolve(process.argv[2] || 'dist/onfoot/index.html'));
if (!existsSync(url)) throw new Error('Requires the on-foot build. Run npx vite build --config src/onfoot/vite.config.ts first.');
url.search = 'quality=high&day=Sat&hour=14&hint=0';
const b = await venueBrowser();
try {
  const p = await b.newPage({ viewport: { width: 375, height: 812 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.setDefaultTimeout(900000);
  await p.goto(url.href);
  await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError);
  const labels = await p.evaluate(() => {
    if (window.__onfootError) throw Error(window.__onfootError);
    const o = window.__onfoot;
    o.hint(false); o.go(-5138.2,-8375); o.look(270,3); o.view('first');
    return [document.title, document.body.innerText].join(' ');
  });
  assert.ok(labels.includes(LOT57_NAME));
  assert.ok(!labels.toLowerCase().includes(LOT57_ROAD.toLowerCase()));
  // Read the canvas before compositing, including the centre rather than relying on HUD elements.
  const inspect = () => p.evaluate(() => new Promise(done => requestAnimationFrame(() => {
    const o = window.__onfoot, c = document.createElement('canvas'), g = c.getContext('2d');
    c.width = 64; c.height = 64;
    g.drawImage(document.getElementById('view'),0,0,64,64);
    const a = g.getImageData(8,8,48,48).data;
    let lit = 0, sum = 0, sum2 = 0;
    for (let i = 0; i < a.length; i += 4) {
      const y = (a[i] + 2*a[i+1] + a[i+2]) / 4;
      lit += +(y > 10); sum += y; sum2 += y*y;
    }
    const n = a.length / 4;
    done({ lit: lit/n, contrast: Math.sqrt(sum2/n - (sum/n)**2), count: o.contextRestores, pos: o.pos(), frames: o.frames });
  })));
  const before = await inspect();
  assert.equal(before.count, 0);
  await p.evaluate(() => new Promise(resolve => {
    const view = document.getElementById('view');
    view.addEventListener('webglcontextlost', () => resolve(true), { once: true });
    window.loss = view.getContext('webgl2').getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  }));
  await p.evaluate(() => window.loss.restoreContext());
  await p.waitForFunction(n => window.__onfoot.contextRestores === 1 && window.__onfoot.frames > n + 1, before.frames);
  const after = await inspect();
  for (const sample of [before, after]) assert.ok(sample.lit > .3 && sample.contrast > 6, JSON.stringify(sample));
  assert.ok(after.lit > before.lit * .65 && after.contrast > before.contrast * .5);
  assert.equal(after.count, 1);
  assert.equal(after.pos.x, before.pos.x);
  assert.equal(after.pos.z, before.pos.z);
  assert.deepEqual(errors, []);
  console.log('PASS one restore, same player position, nonblank frame. Lit fractions', before.lit, after.lit, 'contrast',before.contrast,after.contrast);
} finally { await b.close(); }
