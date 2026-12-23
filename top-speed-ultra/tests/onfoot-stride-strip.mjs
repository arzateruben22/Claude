// (2026-12-21, "npcs aren't gliding") a strip of frames of someone mid-stride on each walking page: the page is posed,
// stepped a frame at a time (window.__onfoot.stepFrames) until a body within 15 m of the camera is walking, then six
// frames a tenth of a second apart are saved, each with that walker's legs and feet from the figure probe.
// Usage: node tests/onfoot-stride-strip.mjs [dist] [out dir]
import { venueBrowser } from './venue-browser.mjs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

const DIST = resolve(process.argv[2] || 'dist');
const OUT = resolve(process.argv[3] || 'control/onfoot/talk-walk-2026-12-21');
mkdirSync(OUT, { recursive: true });
const b = await venueBrowser();
const log = [];
for (const [v, path] of [['lot57', 'onfoot/index.html'], ['vv', 'sportsbar/sportsbar.html']]) {
  const page = await b.newPage({ viewport: { width: 844, height: 390 } });
  await page.addInitScript(() => { let seed = 99173; Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296); });
  await page.goto(pathToFileURL(resolve(DIST, path)).href + '?quality=hd&day=Sat&hour=21&hint=0', { timeout: 0 });
  await page.waitForFunction(() => window.__onfoot?.ready, null, { polling: 500, timeout: 900000 });
  // find a walker: step until a body within 15 m has moved 0.25 m over 10 frames
  const found = await page.evaluate((v) => {
    const o = window.__onfoot; o.hint(false); o.setClock('Sat', 21); o.freeze(true);
    if (v === 'vv') o.pose('door'); else { o.view('third'); const g = o.groups()[0]; o.go(g.x + 3, g.z + 5); o.look(200, -4); }
    o.stepFrames(30, 1 / 30);
    for (let k = 0; k < 120; k++) {
      const s = o.stepFrames(1, 1 / 30).samples[0].figs;
      const a = o.stepFrames(10, 1 / 30, null, 10).samples[0].figs;
      for (const f of a) {
        if (f.kind !== 'body' || f.who === 'you' || f.dist > 15 || (f.sit ?? 0) > 0.5) continue;
        const p = s.find((g) => g.id === f.id);
        if (p && Math.hypot(f.x - p.x, f.z - p.z) > 0.25) return { id: f.id, who: f.who, dist: f.dist, t: k };
      }
    }
    return null;
  }, v);
  if (!found) { log.push(`${v}: no walker within 15 m found in 40 s`); await page.close(); continue; }
  for (let i = 0; i < 6; i++) {
    const f = await page.evaluate((id) => { const s = window.__onfoot.stepFrames(3, 1 / 30).samples.at(-1).figs.find((g) => g.id === id); return s ? { x: s.x, z: s.z, dist: s.dist, feet: s.feet, thighL: s.legs[0] } : null; }, found.id);
    await page.waitForTimeout(150);
    const name = `${v}-stride-${i + 1}.png`;
    await page.screenshot({ path: resolve(OUT, name) });
    log.push(`${name}: ${found.who} ${JSON.stringify(f)}`);
  }
  await page.close();
}
await b.close();
writeFileSync(resolve(OUT, 'stride-strip.txt'), log.join('\n') + '\n');
console.log(log.join('\n'));
