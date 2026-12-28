// node clips/free-look-neon.mjs: the free Retro Low look. Lincoln Avenue's tallest neon block at night, from behind, then the seat. The game's own auto-drive code steers.
import { open, menuUp, begin, record, RETRO } from '../lib.mjs';
const seconds = +(process.env.SECS ?? 14), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a), back = +(process.env.BACK ?? 90), v = +(process.env.V ?? 15), warm = 150;
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'rossini-scarlatta', seed: 11, seconds: seconds + warm / 60 + 2, settings: { ...RETRO, time: 'night', weather: process.env.WX ?? 'clear', density: 'light', start: 'Anaheim: Harbor Blvd' } });
await menuUp(page); await begin(page, 'Free Drive'); log('driving');
log(JSON.stringify(await page.evaluate(([back, v]) => {
  const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__reseed(11);
  const q = g.city.graph.locate(-7716, -12917, 1.85), lane = Math.min(1, q.path.lanes - 1);
  g.placeCar(q.path, Math.max(4, q.s - back), lane, v); g.apLane = lane; g.stream(300);
  g.input.update = () => { const c = g.input.c; c.handbrake = false; g.autopilot(c, v); };
  g.setCam('chase'); g.setPaused(false);
  return { car: g.driving, len: q.path.len, at: q.s, lanes: q.path.lanes, from: g.phys.s, label: q.path.label };
}, [back + v * warm / 60, v])));
const state = () => page.evaluate(() => { const g = window.__game, c = g.city; return { x: Math.round(g.phys.x), z: Math.round(g.phys.z), mph: Math.round(g.stats.v * 2.237), path: g.path.label, s: Math.round(g.phys.s), wet: c?.look.wet.value, streaks: c?.neon.glints.visible, hits: g.collisions, over: g.over }; });
await record(page, { name: 'free-look-neon', seconds, warm, step: async (p, f) => {
  if (f % 60 === 0) log(f, JSON.stringify(await state()));
  if (f === Math.round(seconds * 30)) await p.evaluate(() => window.__game.setCam('cockpit'));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
