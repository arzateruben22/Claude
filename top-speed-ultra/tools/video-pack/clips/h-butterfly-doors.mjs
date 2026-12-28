// butterfly-doors: the Rovente parked at Diamond Boulevard; its door swings up, Chad steps out, walks a few steps, looks back, walks up to it again
import { record } from '../lib.mjs'; import { parked, CHAD, drag, toCar, where, getOut, log } from './h-stage.mjs';
const { page, errors, browser } = await parked({ seconds: 20, time: 'day', settings: CHAD });
await page.evaluate(() => { window.__onfoot.view('third'); window.__game.input.update = () => {}; });
let foot = 0, turn = null, t0 = 0, out = false, back = false;
await record(page, { name: 'butterfly-doors', seconds: 17, warm: 30, step: async (p, f) => {
  if (f % 60 === 0) log(f, await where(p));
  if (f === 80) await p.evaluate(() => window.__game.setCam('cockpit'));
  if (f === 150) await getOut(p);
  if (f > 150 && !foot) { await p.waitForTimeout(20); if (await p.evaluate(() => window.__game.venue()?.phase === 'foot')) { foot = f; log('on foot', f); } }
  if (!foot) return; const k = f - foot;
  if (k === 28) await p.keyboard.down('w');
  if (k === 205) await p.keyboard.up('w');
  if (k === 212) { turn = drag(p, await toCar(p, 0.2, -1), 95); }
  if (turn && k >= 212 && k <= 308) await turn(k - 212);
  if (k === 345) await p.keyboard.down('w');
  if (k === 482) await p.keyboard.up('w');
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
