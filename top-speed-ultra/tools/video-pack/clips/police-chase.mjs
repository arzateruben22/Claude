// Police chase at Heat 3, I-405 at sunset: from behind, a look back at the units, from behind, then the seat.
import { open, menuUp, begin } from '../lib.mjs';
import { pick, shoot } from './d-stage.mjs';
const SEEDS = (process.env.SEEDS ?? '1-60').split(',').flatMap((x) => { const [a, b = a] = x.split('-').map(Number); return [...Array(b - a + 1).keys()].map((i) => a + i); }), seconds = 18;
const o = { heat: 2, cruise: 61, lead: 9, escort: { n: 3 }, rules: { nitro: false, swat: false, jets: false } };
const mark = (f, g) => {
  if (f === 0) { const b = g.chase.bar; b.bar = 2.985; b.since = 99; }
  g.chase.bar.bar = Math.min(g.chase.bar.bar, 3.94);              // (it stays the Heat 3 clip)
  if (f === 330) g.input.c.lookBack = true;
  if (f === 480) g.input.c.lookBack = false;
  if (f === 780) g.setCam('cockpit');
};
const good = (r) => !r.hits && !r.over && r.min > 126 && r.near >= 4 && r.tail > 9 && r.see > 4.5 && r.back > 100 && r.first > 60;
export { o, mark, seconds, good };
if (process.argv[1]?.endsWith('police-chase.mjs')) {
  const { browser, page, errors } = await open(undefined, { car: 'rossini-gt', seed: 31, seconds: seconds + 4, settings: { time: 'sunset' }, store: { 'tsu.powerups.seen': ['clear', 'focus', 'grip', 'nitro', 'pilot'] } });
  await menuUp(page); await begin(page, 'Pursuit');
  await pick(page, SEEDS, o, mark, seconds, good);
  if (!process.env.HUNT) await shoot(page, { name: 'police-chase', seconds, mark });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
