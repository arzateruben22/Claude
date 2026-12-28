// neon-anaheim-night: Lincoln Avenue's tower canyon at night, Ultra, wet street; from behind, then the seat, then behind again
import { open, menuUp, begin, record } from '../lib.mjs';
import { install } from './g-street.mjs';
const WAY = { east: [-8060, -12850, 1.75, [[0, 1], [330, 0], [560, 1]], 29, -4.5], west: [-7255, -13015, -1.3, [[0, 1], [375, 0], [640, 1]], 31, -19.8], harbor: [-7850, -9000, 3.14, [[0, 1], [330, 0], [560, 1]], 29, 13.5] };
const way = process.env.WAY ?? 'west', [x, z, h, lanes, v, clock] = WAY[way], seconds = +(process.argv[2] ?? 18), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 31, seconds: seconds + 2, settings: { time: 'night', start: 'Anaheim: Harbor Blvd' } });
await menuUp(page); await begin(page, 'Free Drive'); await install(page);
log(await page.evaluate(async ([x, z, h, lanes, v, clock]) => {
  const g = window.__game, D = window.__drv; g.skipIntro?.(); g.setPaused(true); window.__reseed(31); g.env.set('night', 'clear', true);
  const l = D.line(x, z, h, 1100, lanes); D.want = v; D.put(1, 3, 'chase'); g.setPaused(false);
  D.want = 2; g.city.time = 36 + clock - 6; await D.lead(4); D.want = v; await D.lead(2);          // the street fills while the car waits its turn; the lights are timed for a green wave
  D.put; D.want = v; return JSON.stringify(l.map((r) => r.join(' '))) + D.say();
}, [x, z, h, lanes, v, clock]));
if (process.env.SIM) { for (let f = 0; f < seconds * 60; f += 60) { log(f, await page.evaluate(() => window.__drv.say())); await page.evaluate(() => window.__drv.lead(1)); } await browser.close(); process.exit(); }
await record(page, { name: way === 'west' ? 'neon-anaheim-night' : 'neon-' + way, seconds, warm: 20, step: async (p, f) => {
  if (f % 120 === 0) log(f, await p.evaluate(() => window.__drv.say()));
  if (f === 510) await p.evaluate(() => window.__game.setCam('cockpit'));
  if (f === 870) await p.evaluate(() => window.__game.setCam('chase'));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
