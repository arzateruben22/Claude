// Inside The Schefller, first person: the lobby, the lift, floor 3, and Mezz the cat. A script holds the walking keys.
import { record } from '../lib.mjs';
import { inside, walk } from './i-walk.mjs';
const seconds = +(process.argv[2] ?? 20);
const { browser, page, errors } = await inside({ seconds, hour: 19, at: ['L', -18.6, -93.4], cat: 7, yaw: 194, pitch: 0 });
await record(page, { name: 'schefller-inside', seconds, warm: 40, step: walk([
  { look: [182, 1], hold: 0.7, turn: 2 },
  { to: [-13.5, -98.2], turn: 2.6 }, { to: [-5.6, -99.6], near: 0.5, turn: 3.4 },
  { look: [22, 0], hold: 0.1, until: 's.lift.open === 1' },
  { to: [-4.6, -96.75], near: 0.25, cone: 40 },
  { look: [180, 0], hold: 0.35, act: "document.querySelector('#liftPanel button[data-level=\"3\"]').click()", actAt: 0.15, turn: 5, until: "s.id === '3' && s.lift.open > 0.5" },
  { to: [-5.45, -98.8], near: 0.15, pitch: -20, fast: false }, { look: [246, -36], hold: 0.7, turn: 3.6 },
  { look: [246, -37], hold: 6, act: "f.press('Pet')" },
]) });
console.log('end', JSON.stringify(await page.evaluate(() => { const f = window.__onfoot; return { s: f.schefller().cat, p: f.pos(), a: f.actions() }; })));
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
