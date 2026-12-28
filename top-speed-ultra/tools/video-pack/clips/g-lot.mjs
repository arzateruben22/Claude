// neon-parking-lot: at night off the street into a venue's neon parking lot, in one drive (LOT=stoppage | lot57)
import { open, menuUp, begin, record } from '../lib.mjs';
import { install } from './g-street.mjs';
const LOT = { stoppage: { at: [-6597, -9500, 0], turns: ['Claudina Court'], beyond: 26, put: 36, end: 153.5, v: 14, lot: 5.6 }, lot57: { at: [-5166, -8560, 0], turns: ['Lot 57'], beyond: 0, put: 90, end: 296, v: 18 } };
const lot = process.env.LOT ?? 'stoppage', L = LOT[lot], seconds = +(process.argv[2] ?? 14), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 5, seconds: seconds + 2, settings: { time: 'night', density: 'light', start: 'Anaheim: Platinum Triangle' } });
await menuUp(page); await begin(page, 'Free Drive'); await install(page);
log(await page.evaluate(async (L) => {
  const g = window.__game, D = window.__drv; g.skipIntro?.(); g.setPaused(true); window.__reseed(5); g.env.set('night', 'clear', true);
  D.soft = 6; D.beyond = L.beyond; const l = D.line(...L.at, 420, [[0, 0]], L.turns); D.want = 2; D.put(L.put, 3, 'chase'); g.setPaused(false);
  g.city.time = 36 - 1 - 6; await D.lead(4); D.want = L.v; await D.lead(2);
  const end = L.end; D.want = (i) => Math.min(i > 118 ? L.lot ?? L.v : L.v, Math.sqrt(2 * 2.2 * Math.max(0, end - i))); return JSON.stringify(l.map((r) => r.join(' '))) + D.pts.length + D.say();
}, L));
if (process.env.SIM) { for (let f = 0; f < seconds * 60; f += 60) { log(f, await page.evaluate(() => window.__drv.say())); await page.evaluate(() => window.__drv.lead(1)); } await browser.close(); process.exit(); }
await record(page, { name: lot === 'stoppage' ? 'neon-parking-lot' : 'neon-lot-' + lot, seconds, warm: 40, step: async (p, f) => { if (f % 60 === 0) log(f, await p.evaluate(() => window.__drv.say())); } });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
