// node clips/b-search.mjs <car> <kind: free|top> <road> <metres,...> <density>: finds a piece of traffic a good driver gets through cleanly (nothing drawn)
import { open, menuUp, begin } from '../lib.mjs'; import { driver } from './b-lib.mjs';
const [car, kind, road, ms, density] = process.argv.slice(2);
const { browser, page } = await open(undefined, { car, seed: 7, seconds: 3, settings: { time: 'sunset', density } });
await menuUp(page); await begin(page, 'Free Drive'); await driver(page);
const r = await page.evaluate(([kind, road, ms]) => {
  const g = window.__game, S = window.__S, out = [], t0 = performance.timeOrigin, real = () => Date.now(); g.skipIntro(); g.setPaused(true);
  const w = new Date(), secs = kind === 'top' ? 17 : 19, v0 = kind === 'top' ? 26.8 : 50, sc = performance.__proto__; const now0 = sc.now.call(performance);
  let n = 0;
  for (const m of ms) for (let seed = 1; seed <= 200; seed++) {
    if (sc.now.call(performance) - now0 > 35000 * (ms.indexOf(m) + 1) / ms.length) break;
    for (let L0 = 0; L0 < 5; L0++) {
      const path = g.findMain(road); g.placeCar(path, m, L0, v0); g.traffic.reseed(seed); g.traffic.fill(g.view()); g.traffic.cars = g.traffic.cars.filter((c) => Math.abs(c.s - m) > 14 || c.path !== path || Math.abs(c.d - path.laneCenter(L0)) > 6);
      const ch = []; let L = L0, last = -9; const c0 = g.collisions; let pass = 0, close = 0, bad = 0, was = new Map();
      S.t = 0; S.i = S.u = S.r = S.n = 0; S.on = true;
      S.plan = { v: kind === 'top' ? (t) => (t < 1.5 ? 26.8 : 200) : (t) => 50 + 7 * Math.min(1, t / 6), d: (t) => window.__lanes(L0, ch)(t) };
      const T = kind === 'top' ? 2.4 : 2.4; let i = 0;
      for (; i < secs * 120; i++) {
        g.simulate(1 / 120); const p = g.phys, t = i / 120;
        if (g.collisions > c0 || g.path !== path) { bad = 1; break; }
        if (i % 6) continue;
        for (const c of g.traffic.cars) { if (c.path !== path) continue; const ds = c.s - p.s, o = was.get(c.id ?? c); if (o > 0 && ds <= 0) { pass++; if (Math.abs(c.d - p.d) < 4.6) close++; } was.set(c.id ?? c, ds); }
        if (t - last > T + 0.4) {
          const gap = (l, back) => { let b = 1e9; for (const c of g.traffic.cars) if (c.path === path && (Math.abs(c.d - path.laneCenter(l)) < 2.5 || (c.t >= 0 && c.to === l))) { const ds = c.s - p.s; if (ds > -back && ds < b) b = ds; } return b; };
          const need = 14 + (p.vx - 29) * 1.9;
          const soon = kind === 'free' && ch.length < 2 && t > [3.2, 10][ch.length] && gap(L, 2) < 170;
          if (gap(L, 2) < need || soon) { const o = [L - 1, L + 1].filter((l) => l >= 0 && l < path.lanes).map((l) => [gap(l, 12), l]).sort((a, b) => b[0] - a[0])[0]; if (o && o[0] > (soon ? Math.max(need * 1.5, gap(L, 2) + 25) : need * 1.9)) { ch.push([+t.toFixed(3), o[1], T]); L = o[1]; last = t; } }
        }
      }
      n++; if (!bad) out.push({ m, seed, L0, ch: ch.slice(), pass, close, mph: Math.round(g.phys.vx * 2.237) });
      S.on = false;
    }
  }
  const want = kind === 'top' ? [0, 1, 2, 3] : [2];
  return { n, ok: out.length, best: out.filter((o) => want.includes(o.ch.length) && (kind === 'top' || (o.ch[0][0] < 6.5 && o.ch[1][0] > 9.5 && o.ch[1][0] < 14.6))).sort((a, b) => b.close - a.close).slice(0, 14) };
}, [kind, road, ms.split(',').map(Number)]);
console.log(car, kind, road, r.n, r.ok); for (const b of r.best) console.log(JSON.stringify(b));
await browser.close();
