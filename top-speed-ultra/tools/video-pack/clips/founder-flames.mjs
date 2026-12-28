// the OC Hypercar Founder Edition at night: past 150 mph its flames light, seen from behind; then its wheel with the emblem, from the seat
import { run } from './c-driver.mjs';
const S = 14;
await run('founder-flames', S, { car: 'oc-hyper', settings: { time: 'night' }, at: +(process.env.AT ?? 9000), lane: 2, mph: 138, traffic: +(process.env.TR ?? 12), settle: 2 }, async (p, f) => {
  if (f <= 300) await p.evaluate((k) => { window.__drv.want = 62 + 27 * k; }, f / 300);                  // 138 to 199 mph in five seconds: they light on the way, orange, and turn magenta
  if (f === Math.round(8 * 60)) await p.evaluate(() => window.__game.setCam('cockpit', true));         // the game's own camera change
  if (f > 9.4 * 60 && f <= 10.6 * 60) await p.evaluate((k) => { window.__drv.pitch = -0.2 * k * k * (3 - 2 * k); }, (f / 60 - 9.4) / 1.2);   // the driver looks down a little (a drag of the view)
});
