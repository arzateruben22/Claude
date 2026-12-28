// the Rovente's back end at sunset, close behind it; the brake lights come on once
import { run } from './c-driver.mjs';
const S = 12;
await run('rovente-back', S, { car: 'rossini-scarlatta', settings: { time: 'sunset' }, at: +(process.env.AT ?? 9000), lane: 2, mph: 95, traffic: +(process.env.TR ?? 12) }, async (p, f) => {
  if (f === 0) await p.evaluate(() => { window.__drv.want = 50; });
  if (f === 6 * 60) await p.evaluate(() => { window.__drv.brake = 0.45; });
  if (f === Math.round(7.5 * 60)) await p.evaluate(() => { window.__drv.brake = 0; window.__drv.want = 46; });
});
