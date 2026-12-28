// Heat 3 at night on I-405: spikes called across the car's own lane and dodged at the last moment, then a nitro canister picked up and burned.
import { open, menuUp, begin } from '../lib.mjs';
import { pick, shoot } from './d-stage.mjs';
const SEEDS = (process.env.SEEDS ?? '1-60').split(',').flatMap((x) => { const [a, b = a] = x.split('-').map(Number); return [...Array(b - a + 1).keys()].map((i) => a + i); }), seconds = 16;
const o = { heat: 3, cruise: 61, lead: 8, time: 'night', escort: { n: 2 }, rules: { nitro: false, swat: false, jets: false, waves: false, spikes: false, fast: false } };
const mark = (f, g) => {
  const q = g.phys, P = g.path, X = g.chase, gh = window.__gh;
  if (f === 0) {
    window.__strip = window.__can = null; window.__aim = null; gh.X = X;
    g.traffic.cars = g.traffic.cars.filter((c) => c.cop || c.path !== P || c.s < q.s + 20 || c.s > q.s + 900 || P.laneOf(c.d) === 0 || P.laneOf(c.d) === P.lanes - 1);   // (the scene's middle lanes free: nobody stands on the spikes)
  }
  if (f === 105) {                                                 // the police lay spikes over your lane and one beside it
    const L = P.laneOf(q.d), side = L >= P.lanes - 2 ? L - 1 : L + 1;
    window.__strip = X.strips.lay(P, q.s + 250, (1 << L) | (1 << side), false, false, 'wave', g.view(), X.t); X.radio.say('lane', X.t, true); gh.X = null;
  }
  if (window.__strip && window.__strip.s - q.s < 118) gh.X = X;     // (the driver holds the lane until two seconds before them)
  if (f > 400 && !window.__can && window.__strip && !window.__strip.hit) {   // past them: a canister a lane over
    const L = P.laneOf(q.d), free = (j) => j >= 0 && j < P.lanes && !g.traffic.cars.some((c) => c.path === P && Math.abs(c.d - P.laneCenter(j)) < 2.4 && c.s > q.s - 10 && c.s < q.s + 420), j = [L + 1, L - 1, L].find(free);
    if (j !== undefined) { window.__can = X.cans.put(g.view(), 170, j, X.t); window.__aim = (gh) => { const c = window.__can; gh.wish.gems.length = 0; if (c && c.live && c.gone < 0 && c.s > g.phys.s) gh.wish.gems.push({ s: c.s, d: c.d }); }; }
  }
  if (X.bar.bar > 3.94) X.bar.bar = 3.94;                          // (no new heat in the middle of it)
  window.__cruise = X.burn.left > 0 || (window.__can && window.__can.gone >= 0) ? 92 : 61;
};
const good = (r) => !r.hits && !r.over && r.min > 126 && r.log.some((l) => /nitro/.test(l) && +l.split(':')[0] < 640) && !r.log.some((l) => /hit/.test(l));
export { o, mark, seconds, good };
if (process.argv[1]?.endsWith('spikes-and-nitro.mjs')) {
  const { browser, page, errors } = await open(undefined, { car: 'rossini-gt', seed: 31, seconds: seconds + 4, settings: { time: 'night' }, store: { 'tsu.powerups.seen': ['clear', 'focus', 'grip', 'pilot'] } });
  await menuUp(page); await begin(page, 'Pursuit');
  await pick(page, SEEDS, o, mark, seconds, good);
  if (!process.env.HUNT) await shoot(page, { name: 'spikes-and-nitro', seconds, mark });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
