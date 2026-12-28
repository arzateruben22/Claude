// one browser, two pages (v116 and mine), the same poses; pictures after 1 frame and after 20 still frames; frame times taken in turn
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs'; import path from 'node:path';
const ROOT = fileURLToPath(new URL('../../../', import.meta.url)), require = createRequire(ROOT + 'package.json');
const { chromium } = require('playwright');
const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.slice(k.length + 3) ?? d, flag = (k) => process.argv.includes('--' + k);
const D = { v116: process.env.V116, mine: process.env.MINE ?? ROOT + 'dist' };
const out = arg('out', './shots'); mkdirSync(out, { recursive: true });
const venue = arg('venue', 'lot57'), quality = arg('quality', 'low');
const cars = arg('cars', 'oc-hyper').split(','), hours = arg('hours', '12.5').split(',').map(Number), views = arg('views', 'owner,front34,near,away').split(','), stills = arg('stills', '1,20').split(',').map(Number), only = arg('only', 'v116,mine').split(','), rounds = +arg('rounds', '4');
const file = { lot57: '/onfoot/index.html', bar: '/sportsbar/sportsbar.html' }[venue];
const url = (who, car, hour) => `file://${D[who]}${file}?char=chad&pack=test&view=third&quality=${quality}&day=Sun&hour=${hour}&hint=0&car=${car === 'vespera' ? 'rossini-corsa' : car}`;
const V = { owner: [[0.35, 1.95, -6.2], [0.15, 0.95, 0]], front34: [[-3.6, 1.65, -4.3], [0, 0.55, -0.3]], side: [[-5.2, 1.5, 0.4], [0, 0.55, 0.1]], rear34: [[-3.2, 1.7, 4.6], [0, 0.6, 0.2]], near: [[-1.7, 1.5, -2.9], [0, 0.75, -1.1]], far: [[-3, 1.7, -13], [0, 0.8, 0]], away: [[0.35, 1.7, -6.2], [0.35, 1.7, -40]], door: [[-2.6, 1.55, 0.6], [0, 0.8, -0.6]] };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-component-update'] });
for (const car of cars) {
  const pages = {}; const errs = {};
  for (const who of only) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 739 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    if (car === 'vespera') await ctx.addInitScript(() => { localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } })); localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'rossini-corsa'], car: 'rossini-corsa' })); localStorage.setItem('tsu.ownerCar', 'rossini-corsa'); });
    const page = await ctx.newPage(); errs[who] = new Set(); page.on('pageerror', (e) => errs[who].add(String(e))); page.on('console', (m) => { if (m.type() === 'error' || /shader|THREE/i.test(m.text())) errs[who].add(m.text().slice(0, 900)); });
    const t0 = Date.now(); await page.goto(url(who, car, hours[0]));
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 240000 });
    console.log(car, who, 'up', Date.now() - t0, 'ms', await page.evaluate(() => window.__onfootError ?? ''));
    await page.evaluate(() => window.__onfoot.freeze(true)); pages[who] = { page, ctx };
  }
  for (const hour of hours) for (const v of views) {
    const T = {};
    for (const who of only) {
      const page = pages[who].page;
      await page.evaluate(({ v, hour, away }) => { const h = window.__onfoot; if (h.clock().hour !== hour) h.setClock('Sun', hour); const y = h.yourCar(), s = y.stall; const dx = y.door.x - s.x, dz = y.door.z - s.z; let f = y.face ?? Math.round(Math.atan2(dz, -dx) / (Math.PI / 2)) * Math.PI / 2; const c = Math.cos(f), n = Math.sin(f), at = ([x, yy, z]) => [s.x + x * c + z * n, yy, s.z - x * n + z * c]; const e = at(v[0]), t = at(v[1]); const dl = Math.hypot(e[0] - t[0], e[2] - t[2]); h.go(e[0] + (e[0] - t[0]) / dl * away, e[2] + (e[2] - t[2]) / dl * away); h.camera([...e, ...t]); h.stepFrames(3, 1 / 30); }, { v: V[v], hour, away: v === 'near' ? 1.2 : 2.5 });
      for (const n of who === 'v116' ? [1] : stills) {
        const png = await page.evaluate((n) => { const h = window.__onfoot; for (let i = 0; i < n; i++) h.render(); return document.getElementById('view').toDataURL('image/png'); }, n);
        writeFileSync(path.join(out, `${venue}-${car}-${hour}-${v}-${who}${n > 1 ? '-s' + n : ''}.png`), Buffer.from(png.split(',')[1], 'base64'));
      }
      T[who] = [];
    }
    if (rounds) for (let r = 0; r < rounds; r++) for (const who of only) T[who].push(...await pages[who].page.evaluate(() => { const h = window.__onfoot; return h.timeFrames ? h.timeFrames(3).all : (() => { const gl = document.getElementById('view').getContext('webgl2'), px = new Uint8Array(4), o = []; for (let i = 0; i < 3; i++) { const t = performance.now(); h.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); o.push(performance.now() - t); } return o; })(); }));
    const med = (a) => { const s = [...a].sort((x, y) => x - y); return [s[0], s[s.length >> 1]].map((x) => +(x ?? 0).toFixed(0)); };
    const st = {}; for (const who of only) st[who] = await pages[who].page.evaluate(() => { const s = window.__onfoot.stats(); return [s.calls, s.tris ?? s.triangles, s.memory?.programs ?? s.programs ?? null]; });
    console.log(car, hour, v, only.map((w) => `${w}: min/med ${med(T[w]).join('/')} ms, calls ${st[w][0]} tris ${st[w][1]} prog ${st[w][2]}`).join(' | '));
  }
  for (const who of only) { if (errs[who].size) console.log(who, 'ERRS', [...errs[who]].slice(0, 6).join('\n')); await pages[who].ctx.close(); }
}
await b.close();
