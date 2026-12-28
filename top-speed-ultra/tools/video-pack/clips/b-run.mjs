// the two clean drives of part B share this: the same stage b-search.mjs looked through, then the picture
import { open, menuUp, begin, record } from '../lib.mjs'; import { driver, rehearse } from './b-lib.mjs';
export async function run({ name, car, kind, road, m, seed, L0, ch, density, seconds, cams, time = 'sunset' }) {
  const { browser, page, errors } = await open(undefined, { car, seed: 7, seconds: seconds + 2, settings: { time, density } });
  await menuUp(page); await begin(page, 'Free Drive'); await driver(page);
  await rehearse(page, 4.5, '0'); await page.evaluate(() => { delete window.__game.draw; window.__game.__draw = undefined; });   // (the start's own words have gone)
  await page.evaluate(({ kind, road, m, seed, L0, ch }) => {
    const g = window.__game, S = window.__S, path = g.findMain(road), v0 = kind === 'top' ? 26.8 : 50; g.skipIntro(); g.setPaused(true);
    g.placeCar(path, m, L0, v0); g.traffic.reseed(seed); g.traffic.fill(g.view()); g.traffic.cars = g.traffic.cars.filter((c) => Math.abs(c.s - m) > 14 || c.path !== path || Math.abs(c.d - path.laneCenter(L0)) > 6);
    S.t = 0; S.i = S.u = S.r = S.n = 0; S.on = true; g.top = 0;
    S.plan = { v: kind === 'top' ? (t) => (t < 1.5 ? 26.8 : 200) : (t) => 50 + 7 * Math.min(1, t / 6), d: window.__lanes(L0, ch) };
    g.setCam('chase'); g.camBlend = 1; g.setPaused(false);
  }, { kind, road, m, seed, L0, ch });
  const tell = `[(g.phys.vx*2.237).toFixed(0)+' mph','d '+g.phys.d.toFixed(2),'hits '+g.collisions,window.__near()].join(' | ')`;
  if (process.env.REHEARSE) await rehearse(page, seconds, tell);
  else await record(page, { name, seconds, warm: 8, step: async (p, f) => {
    const c = cams?.find((c) => Math.round(c[0] * 60) === f); if (c) await p.evaluate((c) => window.__game.setCam(c), c[1]);
    if (f % 60 === 0) console.log(f, await p.evaluate((t) => new Function('g', 'S', 'return ' + t)(window.__game, window.__S), tell));
  } });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
