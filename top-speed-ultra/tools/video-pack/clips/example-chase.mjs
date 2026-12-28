// node clips/example-chase.mjs [seconds]: a police chase on I-405, Ultra, the game's own Autopilot code at the wheel. The pattern for the other clips.
import { open, menuUp, begin, record } from '../lib.mjs';
const seconds = +(process.argv[2] ?? 14), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 31, seconds: seconds + 2, settings: { time: 'sunset' } });
await menuUp(page); log('menu'); await begin(page, 'Pursuit'); log('driving');
await page.evaluate(() => {
  const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__reseed(31);
  window.__want = { cruise: 62 };                                                      // metres a second: 62 = 139 mph
  g.input.update = () => { const c = g.input.c; c.handbrake = false; g.autopilot(c, window.__want.cruise); };   // the game's own auto-drive holds the wheel
  g.fastForward(45, {}, 62); g.setCam('chase'); g.setPaused(false);                     // 45 s into the run, not recorded
});
log('state', JSON.stringify(await page.evaluate(() => { const g = window.__game; return { road: g.stats.path, mph: Math.round(g.stats.v * 2.237), heat: g.pur?.heat, over: g.over }; })));
await record(page, { name: 'example-chase', seconds, step: async (p, f) => {
  if (f % 60 === 0) log(f, JSON.stringify(await p.evaluate(() => { const g = window.__game; return { mph: Math.round(g.stats.v * 2.237), heat: g.pur?.heat, hits: g.collisions, over: g.over }; })));
  if (f === Math.round(seconds * 30)) await p.evaluate(() => window.__game.setCam('cockpit'));   // half way: into the driver's seat
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
