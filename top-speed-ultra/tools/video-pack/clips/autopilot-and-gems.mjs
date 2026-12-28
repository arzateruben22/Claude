// The Autopilot at Heat 2, I-405 at sunset: its ring with the steering wheel, the hand-over, the car threading the traffic for the gems.
import { open, menuUp, begin } from '../lib.mjs';
import { pick, shoot } from './d-stage.mjs';
const SEEDS = (process.env.SEEDS ?? '1-60').split(',').flatMap((x) => { const [a, b = a] = x.split('-').map(Number); return [...Array(b - a + 1).keys()].map((i) => a + i); }), seconds = 15;
const o = { heat: 2, cruise: 62, lead: 8, rules: { nitro: false, swat: false, jets: false, waves: false, spikes: false } };
const mark = (f, g) => {
  const q = g.phys, P = g.path, R = g.drops.ring;
  if (f === 0) {                                                   // the ring, a lane over where the road is free, about 3 s ahead
    g.drops.quietRing = false; R.on = true; R.due = 1e9;
    const L = P.laneOf(q.d), room = (j) => { let m = 400; for (const c of g.traffic.cars) if (c.path === P && Math.abs(c.d - P.laneCenter(j)) < 2.4 && c.s > q.s - 8) m = Math.min(m, c.s - q.s); return m; };
    const j = [L + 1, L - 1, L].filter((k) => k >= 0 && k < P.lanes).sort((a, b) => room(b) - room(a))[0];
    R.put(P, q.s + 190, j, 190);
    window.__aim = (gh) => { gh.wish.gems.length = 0; if (R.live && R.s > g.phys.s) gh.wish.gems.push({ s: R.s, d: P.laneCenter(R.lane) }); };
  }
  if (g.chase.bar.bar > 3.94) g.chase.bar.bar = 3.94;              // (no new heat in the middle of it)
  const pl = g.pilot; let lean = 0;                                // the player leans (a light steer) to the gems that hang beside the car's line
  if (pl.on && pl.t > 2.8 && pl.t < 8.5) { const k = g.drops.gems.list.filter((m) => m.gone < 0 && m.path === P && m.s > q.s + 6 && m.s < q.s + 200).sort((a, b) => a.s - b.s)[0]; if (k && Math.abs(k.d - q.d) > 1.5) lean = Math.sign(k.d - q.d) * 0.45; }
  g.input.steerWant = lean; g.drops.ask(lean, false);
  if (f === 446 || f === 690) g.setCam('cockpit');                  // the lit wheel from the seat, between two gems; then the hand-over
  if (f === 568) g.setCam('chase');
};
const good = (r) => !r.hits && !r.over && r.min > 126 && r.near >= 3 && r.log.some((l) => /(gem|silver) 5/.test(l)) && r.log.some((l) => /drop done/.test(l)) && !r.log.some((l) => { const f = +l.split(':')[0]; return /gem|silver/.test(l) && ((f > 444 && f < 596) || f > 684); });
export { o, mark, seconds, good };
if (process.argv[1]?.endsWith('autopilot-and-gems.mjs')) {
  const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 31, seconds: seconds + 4, settings: { time: 'sunset' }, store: { 'tsu.powerups.seen': ['clear', 'focus', 'grip', 'nitro'] } });
  await menuUp(page); await begin(page, 'Pursuit');
  await pick(page, SEEDS, o, mark, seconds, good);
  if (!process.env.HUNT) await shoot(page, { name: 'autopilot-and-gems', seconds, mark });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
