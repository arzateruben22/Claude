// Two small things the display does by itself. On an Anaheim street: "Back to the freeway" stands open for five seconds and folds into its
// round key. Then (a hard cut) on I-405: the map steps aside past 100 mph and comes back under 90. The game's own autopilot code drives.
import { open, menuUp, begin, record, tick } from '../lib.mjs';
const seconds = 15.7, CUT = 6.1, MPH = 2.23694;
const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 31, seconds: seconds + 3, settings: { time: 'day', start: 'Anaheim: Harbor Blvd', density: 'moderate' } });
await menuUp(page); await begin(page, 'Free Drive');
await page.evaluate(() => {
  const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__want = 9.2;
  g.input.update = () => { const c = g.input.c; c.handbrake = false; g.autopilot(c, window.__want); };
  g.fastForward(5, {}, 9.2); g.setCam('chase'); g.camBlend = 1; g.setPaused(false);
});
const say = (p) => p.evaluate(() => { const g = window.__game, m = document.querySelector('.hud-compass'), b = document.querySelector('.venue-prompt'); return JSON.stringify({ mph: Math.round(g.stats.v * 2.237), road: g.stats.path, city: g.inAnaheim, folded: b ? b.hasAttribute('data-folded') : null, fast: document.querySelector('.hud')?.hasAttribute('data-fast'), hits: g.collisions, map: m && getComputedStyle(m.closest('.corner') ?? m).opacity }); });
console.log(await say(page));
await record(page, { name: 'map-and-button', seconds, warm: 78, step: async (p, f) => {
  if (f % 30 === 0) console.log((f / 60).toFixed(1), await say(p));
  if (f === Math.round(CUT * 60)) {
    await p.evaluate(() => { const g = window.__game; window.__aud = false; g.setPaused(true); g.navigateTo(null); if (g.inAnaheim) g.leaveCity(); const r = g.findMain('I-405 North'); g.lastMain = r; window.__want = 38; g.placeCar(r, 9000, 2, 38); g.stream(300); g.traffic.reseed(12); g.traffic.fill(g.view()); g.fastForward(4, {}, 38); g.navNow(); g.setCam('chase'); g.camBlend = 1; g.setPaused(false); });
    await tick(p, 90); await p.evaluate(() => { window.__aud = true; window.__want = 56; });
  }
  if (f === Math.round(11.1 * 60)) await p.evaluate(() => { window.__want = 34; });
} });
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
