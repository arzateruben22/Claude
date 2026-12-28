// Vega & Vinnie's: the camera's near plane never cuts into anybody. Outside it draws from 30 cm on, and comes in to 5 cm beside a
// person; until 2026-12-28 only the guests counted, so a server or the barback on the patio, or a visitor by the cars, was
// cut open as they passed. The camera is put 0.5 m from each one's middle (10 cm from the body), outside, and what it draws from is read.
//   npx vite build --config src/onfoot/vite.sportsbar.config.ts
//   node tests/venue-lens.mjs [dist] [picture.png]
import assert from 'node:assert/strict'; import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { venueBrowser } from './venue-browser.mjs';
const [dist = 'dist', shot] = process.argv.slice(2), browser = await venueBrowser(), errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 1 }); page.setDefaultTimeout(600000); page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(resolve(dist, 'sportsbar/sportsbar.html')).href + '?quality=low&day=Sat&hour=20&hint=0');
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
  const r = await page.evaluate(() => {
    const o = window.__onfoot, out = []; o.freeze(true); o.hint(false); o.setClock('Sat', 20); const seen = {};
    for (let i = 0; i < 1500 && out.length < 6; i++) {
      o.stepFrames(4, 1 / 15);
      for (const s of o.lens().staff) {
        if (s.inside || (seen[s.role] ?? 0) >= 2) continue; seen[s.role] = (seen[s.role] ?? 0) + 1;
        for (const a of [0, 2.1, 4.2]) { o.camera([s.x + Math.sin(a) * 0.5, 1.5, s.z + Math.cos(a) * 0.5, s.x, 1.4, s.z]); o.stepFrames(1, 1e-4); const l = o.lens(); out.push({ role: s.role, near: +l.near.toFixed(3), clear: +l.clear.toFixed(2) }); }
      }
      o.camera(null);
    }
    return { out, all: o.lens().staff };
  });
  for (const x of r.out) console.log('  ', JSON.stringify(x));
  if (!r.out.length) console.log(JSON.stringify(r.all));
  assert(r.out.length >= 3, 'nobody of the staff came outside'); assert.deepEqual(errors, []);
  const bad = r.out.filter((x) => x.near > 0.1); assert(!bad.length, `${bad.length} of ${r.out.length} cameras 10 cm from someone of the staff draw from ${Math.max(...bad.map((x) => x.near), 0)} m on: they are cut open`);
  if (shot) { await page.screenshot({ path: shot }); }
  console.log(`PASS venue-lens: ${r.out.length} cameras beside the staff outside, all drawing from ${Math.max(...r.out.map((x) => x.near))} m or nearer`);
} finally { await browser.close(); }
