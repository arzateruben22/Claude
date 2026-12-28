// the Rovente's back end at sunset, close behind it; the brake lights come on once
import { run, film } from './c-driver.mjs';
const S = 12;
await run('rovente-back', S, { car: 'rossini-scarlatta', settings: { time: 'sunset' }, at: +(process.env.AT ?? 9000), lane: 2, mph: 95, traffic: +(process.env.TR ?? 12) }, async (p, f) => {
  if (f === 0) { await film(p, 2); await p.evaluate(() => { window.__game.camBlend = 1; window.__drv.want = 50; }); }   // the game's own Cinematic camera, its low shot close behind the car
  if (f === 3 * 60) await p.evaluate(() => { window.__drv.brake = 0.45; });
  if (f === Math.round(4.5 * 60)) await p.evaluate(() => { window.__drv.brake = 0; window.__drv.want = 46; });
  if (f === Math.round(5.9 * 60)) await p.evaluate(() => window.__game.setCam('chase', true));
});
