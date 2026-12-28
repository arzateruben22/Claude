// GPU memory standing by your car, settled: node mem.mjs <cars> <venues> [hour]
import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url'; const ROOT = fileURLToPath(new URL('../../../', import.meta.url)); import { gpuMemInit } from '../../../src/game/render/gpu-memory.mjs';
const { chromium } = createRequire(ROOT + 'package.json')('playwright');
const [cars, venues, hour = '12.5'] = process.argv.slice(2);
const D = { v116: process.env.V116, mine: process.env.MINE ?? ROOT + 'dist' }, F = { lot57: 'onfoot/index.html', bar: 'sportsbar/sportsbar.html' };
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-component-update'] });
for (const v of venues.split(',')) for (const car of cars.split(',')) { const R = {};
  for (const who of ['v116', 'mine']) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 739 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    if (car === 'vespera') await ctx.addInitScript(() => { localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } })); localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'rossini-corsa'], car: 'rossini-corsa' })); localStorage.setItem('tsu.ownerCar', 'rossini-corsa'); });
    await ctx.addInitScript(gpuMemInit); const p = await ctx.newPage();
    await p.goto(`file://${D[who]}/${F[v]}?char=chad&pack=test&view=third&quality=low&day=Sun&hour=${hour}&hint=0&car=${car === 'vespera' ? 'rossini-corsa' : car}`);
    await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 240000 });
    R[who] = await p.evaluate(() => { const h = window.__onfoot; h.freeze(true); const y = h.yourCar(), s = y.stall, f = y.face ?? Math.round(Math.atan2(y.door.z - s.z, s.x - y.door.x) / (Math.PI / 2)) * Math.PI / 2, c = Math.cos(f), n = Math.sin(f), at = ([x, u, z]) => [s.x + x * c + z * n, u, s.z - x * n + z * c]; const o = []; for (const [e, t] of [[[0.35, 1.95, -6.2], [0.15, 0.95, 0]], [[-3.2, 1.7, 4.6], [0, 0.6, 0.2]]]) { const a = at(e), d = at(t), g = at([0.6, 0, -8.7]); h.go(g[0], g[2]); h.camera([...a, ...d]); h.stepFrames(3, 1 / 30); for (let i = 0; i < 20; i++) h.render(); } const m = window.__gpuMem.snap(60); return { total: m.total, tex: m.tex, fb: m.fb, top: m.top }; });
    await ctx.close();
  }
  const { v116: a, mine: m } = R; console.log(`${v} ${car} ${hour}: v116 ${a.total} mine ${m.total} (+${(m.total - a.total).toFixed(1)} MB; tex ${a.tex} > ${m.tex}, fb ${a.fb} > ${m.fb})`);
  const A = new Set(a.top), B = new Set(m.top); console.log('  gone', a.top.filter((x) => !B.has(x)).join(' | ')); console.log('  new ', m.top.filter((x) => !A.has(x)).join(' | '));
}
await b.close();
