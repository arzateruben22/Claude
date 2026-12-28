// The lamps' light on the street at Vega & Vinnie's after dark, at a phone's own pixel density (2026-12-28: at density 3 the
// street went black at your feet, only its yellow lines left; at density 1, which the other tests draw at, it was whole).
//   node tests/lot-lamps.mjs [dist/top-speed-ultra.html] [--dpr=1,3] [--quality=high,ultra] [--shots=folder]
// The real game: parked at the venue at night, Get out, then a camera at eye height looks down the street beside the car. The
// lamp's light may fall off, but never stop at a line: each strip of the street, from far to at your feet, is at least NEAR of
// the brightest one, and every density draws a strip within SAME of what density 1 draws.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d;
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
const NEAR = 0.55, SAME = 0.25, W = 430, H = 932, STRIPS = 6, shots = arg('shots', ''), bad = [];
// (the street at your feet as you get out: game metres, the eye and what it looks at)
const EYE = [-6595.2, 1.63, -9384.2], AT = [-6598.2, 0, -9387.0];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
if (shots) mkdirSync(shots, { recursive: true });
for (const quality of arg('quality', 'high').split(',')) {
  const seen = {};
  for (const dpr of arg('dpr', '1,3').split(',').map(Number)) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(600000); const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((quality) => {
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style: quality === 'low' ? 'retro' : 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'night', weather: 'clear' }));
      localStorage.setItem('tsu.ownerCar', 'vela-e'); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
    }, quality);
    await page.goto(pathToFileURL(resolve(html)).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    await page.evaluate(async () => {
      const g = window.__game; await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
      g.placeCar(g.city.graph.links[745].path(), 152, 1, 0.3); g.stream(300); g.fastForward(0.3, { brake: 1 }); g.input.clear();
    });
    await page.waitForSelector('.venue-prompt:not(.street-prompt)');
    await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
    await page.waitForSelector('.venue-park .getout');
    await page.waitForFunction(() => window.__onfoot && window.__game.staged?.cross.ready, null, { polling: 250 });
    await page.evaluate(() => document.querySelector('.venue-park .getout').click());
    await page.waitForFunction(() => window.__game.venue()?.phase === 'foot', null, { polling: 250 });
    const pos = await page.evaluate(async ([eye, at]) => {
      window.__onfoot.camera([...eye, ...at]);
      const s = document.createElement('style'); s.textContent = 'body * { visibility: hidden !important } canvas { visibility: visible !important }'; document.head.append(s);
      for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
      return window.__onfoot.pos();
    }, [EYE, AT]);
    const png = await page.screenshot({ ...(shots ? { path: `${shots}/lot-lamps-${quality}-${dpr}.png` } : {}), timeout: 300000 });
    // (the middle value of each strip: the grain and a painted line don't move it)
    const strips = await page.evaluate(async ([src, n]) => {
      const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = 86; c.height = 186; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 86, 186);
      const d = x.getImageData(0, 0, 86, 186).data, out = [], y0 = 62, h = (186 - y0) / n;
      for (let k = 0; k < n; k++) { const v = []; for (let y = Math.ceil(y0 + k * h); y < y0 + (k + 1) * h; y++) for (let q = 8; q < 78; q++) { const i = (y * 86 + q) * 4; v.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); } v.sort((a, b) => a - b); out.push(Math.round(v[v.length >> 1])); }
      return out;
    }, ['data:image/png;base64,' + png.toString('base64'), STRIPS]);
    // the street's yellow line while you turn: the lamp's light lies on it from every side or from none (2026-12-28: it lay level
    // with the paint, and the line went between brown and pale from one frame to the next)
    const line = [];
    for (let k = 0; k < 12; k++) {
      const a = (k - 6) * 0.035, dx = AT[0] - EYE[0], dz = AT[2] - EYE[2];
      await page.evaluate(async (c) => { window.__onfoot.camera(c); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); }, [...EYE, EYE[0] + dx * Math.cos(a) - dz * Math.sin(a), 0, EYE[2] + dx * Math.sin(a) + dz * Math.cos(a)]);
      const shot = await page.screenshot({ ...(shots && k % 4 === 0 ? { path: `${shots}/line-${quality}-${dpr}-${k}.png` } : {}), timeout: 300000 });
      line.push(await page.evaluate(async ([src, r, g]) => {
        const im = new Image(); im.src = src; await im.decode(); const c = document.createElement('canvas'); c.width = 215; c.height = 466; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 215, 466);
        const d = x.getImageData(0, 200, 215, 266).data, v = []; for (let i = 0; i < d.length; i += 4) if (d[i] > 20 && d[i] > d[i + 2] * r && d[i + 1] > d[i + 2] * g) v.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]);
        v.sort((p, q) => p - q); return v.length < 40 ? null : Math.round(v[v.length >> 1]);
      }, ['data:image/png;base64,' + shot.toString('base64'), ...(quality === 'low' ? [1.3, 1.15] : [1.6, 1.2])]));   // (Retro's line is a paler yellow)
    }
    const lit = line.filter((v) => v !== null), steps = line.slice(1).map((v, i) => v === null || line[i] === null ? 0 : Math.abs(v - line[i]) / Math.max(v, line[i]));
    console.log(`${quality} density ${dpr}: the yellow line while turning ${line.join(' ')}`);
    if (lit.length < 6) bad.push(`${quality} density ${dpr}: the yellow line is seen in ${lit.length} of 12 views`);
    if (Math.max(...steps) > 0.3) bad.push(`${quality} density ${dpr}: the yellow line jumps by ${Math.round(Math.max(...steps) * 100)} % between two views 2 degrees apart`);
    seen[dpr] = strips; const most = Math.max(...strips), least = Math.min(...strips);
    console.log(`${quality} density ${dpr}: far to near ${strips.join(' ')} (of 255), at ${pos.x} ${pos.z}`);
    if (errors.length) bad.push(`${quality} ${dpr}: ${errors.join('; ')}`);
    if (!(most > 25)) bad.push(`${quality} density ${dpr}: no lamp light on the street at all (${most})`);
    if (least < NEAR * most) bad.push(`${quality} density ${dpr}: a strip of the street is at ${least}, the brightest at ${most}`);
    if (seen[1] && dpr !== 1) strips.forEach((v, i) => { if (Math.abs(v - seen[1][i]) > SAME * seen[1][i]) bad.push(`${quality} strip ${i}: ${v} at density ${dpr}, ${seen[1][i]} at density 1`); });
    await page.close();
  }
}
await browser.close();
assert.deepEqual(bad, [], `${bad.length} failed`);
console.log('PASS lot-lamps');
