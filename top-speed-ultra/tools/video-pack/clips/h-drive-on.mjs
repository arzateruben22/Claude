// drive-on: Chad walks back to the Rovente, the door rises for him, he gets in and drives out of the lot onto the street, one take
import { record, tick } from '../lib.mjs'; import { parked, CHAD, toCar, driver, where, getOut, until, log } from './h-stage.mjs';
const { page, errors, browser } = await parked({ seconds: 18, out: true, time: 'day', settings: CHAD });
await page.evaluate(() => { const g = window.__game; window.__onfoot.view('third'); g.setCam('cockpit'); g.camBlend = 1; }); await tick(page, 12); await getOut(page);
await until(page, () => window.__game.venue()?.phase === 'foot', 'on foot', 1000 / 60); await tick(page, 10);
log(JSON.stringify(await page.evaluate(() => { const g = window.__game, o = window.__onfoot, d = o.yourCar().door, y = g.car.root.rotation.y + Math.PI, side = 3.1, back = 1.2;   // three steps off, on the driver's side
  return [d, o.go(d.x + Math.cos(y) * side - Math.sin(y) * back, d.z - Math.sin(y) * side - Math.cos(y) * back), y]; })));
const d = await toCar(page, +(process.env.OFF ?? 0.12));
await page.evaluate((d) => { const o = window.__onfoot; o.look((o.pos().yaw + d) * 180 / Math.PI, -4); }, d); await tick(page, 60, 40); log(await where(page));
let near = 0, seat = 0;
await record(page, { name: 'drive-on', seconds: 13.5, warm: 20, step: async (p, f) => {
  if (f % 60 === 0) log(f, await where(p));
  if (f === 12) await p.keyboard.down('w');
  if (!near && f > 12 && (await p.evaluate(() => window.__onfoot.actions().includes('Drive'))) && (await p.evaluate(() => (window.__onfoot.carDoor()?.amount ?? 0) > 0.97))) { near = f; await p.keyboard.up('w'); log('at the door', f); }
  if (!near && f > 220) throw Error('missed the door');
  if (near && f === near + 15) await p.keyboard.press('e');
  if (near && f > near + 15 && !seat) { await p.waitForTimeout(20); if (await p.evaluate(() => !window.__game.venue())) { seat = f; log('in the seat', f); } }
  if (seat && f === seat + 12) await driver(p);
  if (seat && f === seat + 150) await p.evaluate(() => window.__game.setCam('chase'));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
