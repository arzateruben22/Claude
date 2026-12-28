// the OC Vespera: its own cockpit at speed, then the car from outside
import { run, film } from './c-driver.mjs';
import { wallet } from '../lib.mjs';
const S = 12;
await run('vespera-cockpit', S, { car: 'rossini-corsa', store: await wallet(['oc_vespera'], { equipped: { body: 'oc_vespera' } }), settings: { time: 'sunset' }, at: +(process.env.AT ?? 9000), lane: 2, mph: 112, cam: 'cockpit', traffic: +(process.env.TR ?? 12) }, async (p, f) => {
  if (f === 0) await p.evaluate(() => { window.__drv.want = 63; });                                      // up to 141 mph: the needles climb
  if (f === Math.round(6.5 * 60)) await film(p, 0);                                                         // the game's own Cinematic camera: behind and beside it
});
