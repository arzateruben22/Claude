// anaheim-by-day: State College Boulevard northbound by day, a block from Diamond Boulevard; from behind
import { open, menuUp, begin, record } from '../lib.mjs';
import { install } from './g-street.mjs';
const seconds = +(process.argv[2] ?? 15), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'rossini-brio', seed: 12, seconds: seconds + 2, settings: { time: 'day', start: 'Anaheim: Platinum Triangle' } });
await menuUp(page); await begin(page, 'Free Drive'); await install(page);
log(await page.evaluate(async () => {
  const g = window.__game, D = window.__drv; g.skipIntro?.(); g.setPaused(true); window.__reseed(12); g.env.set('day', 'clear', true);
  const l = D.line(-5486, -8110, Math.PI, 900, [[0, 1], [110, 0], [330, 1]]); D.want = 2; D.put(1, 3, 'chase'); g.setPaused(false);
  g.city.time = 36 - 1.5 - 6; await D.lead(4); D.want = 24; await D.lead(2); return JSON.stringify(l.map((r) => r.join(' '))) + D.say();
}));
if (process.env.SIM) { for (let f = 0; f < seconds * 60; f += 60) { log(f, await page.evaluate(() => window.__drv.say())); await page.evaluate(() => window.__drv.lead(1)); } await browser.close(); process.exit(); }
await record(page, { name: 'anaheim-by-day', seconds, warm: 60, step: async (p, f) => {
  if (f % 120 === 0) log(f, await p.evaluate(() => window.__drv.say()));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
