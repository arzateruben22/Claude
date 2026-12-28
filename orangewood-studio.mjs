// Orangewood Studio, the player's home above the tire shop: the car at the kerb, up the outside stair, the studio, the roof terrace. One walk, no cut.
import { open, menuUp, begin, footUp, record } from '../lib.mjs';
const seconds = +(process.argv[2] ?? 20), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'vela-e', seed: 7, seconds: seconds + 2, settings: { time: process.env.HOUR ?? 'sunset', start: 'Anaheim: Harbor Blvd' }, store: { 'tsu.studio.layout.v1.guest': { studio: 'tyre-shop.hubcap-clock' } } });
await menuUp(page); await begin(page, 'Free Drive'); await page.evaluate(() => window.__live()); log('driving');
log(JSON.stringify(await page.evaluate(() => {
  const g = window.__game; g.skipIntro?.(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  const road = g.city.graph.links[632].path(), s = road.project(-5031.6, -8371, road.len / 2).s;
  g.placeCar(road, s, 3, 0);  g.fastForward(0.15); g.input.clear(); g.stream(300);
  return { road: g.path.label, x: g.phys.x, z: g.phys.z, d: g.phys.d, lanes: road.lanes, edges: [road.edgeL, road.edgeR], park: g.arriveVenue(), at: g.venue()?.name };
})));
await page.evaluate(() => { void window.__game.getOut(); }); await footUp(page); log('on foot');
const G = await page.evaluate((hour) => { const o = window.__onfoot; o.hint(false); o.setClock('Sat', hour); return { pos: o.pos(), house: o.house(), view: o.view('third') }; }, +(process.env.CLOCK ?? 15.6)); log(JSON.stringify(G));
// the house's own frame (src/onfoot/venues/house/def.ts): a along the face, b into the building
const { toGame, L } = await (await import('../../../src/onfoot/venues/house/def.ts'));
const way = [[7.0, -5.5], [7.6, -1.15], [9, -1.15], [14.6, -1.15], [16.1, -0.4], [16.2, 1.4], [16.9, 3.6], [17.5, 6.3], [19.1, 8.0]].map(([a, b]) => toGame(a, b));
const from = toGame(3.5, -25);
await page.evaluate(([x, z]) => { const o = window.__onfoot, r = o.tap(x, z); if (!r) throw Error('no way to the start'); o.sim(60, true, true); }, from);
const start = await page.evaluate(() => window.__onfoot.pos()); log('start', JSON.stringify(start));
let k = 0, yaw = Math.atan2(G.pos.x - start.x, G.pos.z - start.z) + +(process.env.OFF ?? 0.28), pitch = -4, keys = '';
const hold = async (want) => { for (const c of ['w', 'Shift']) { const on = want.includes(c), was = keys.includes(c); if (on && !was) await page.keyboard.down(c); if (!on && was) await page.keyboard.up(c); } keys = want.join(' '); };
const turn = (to, rate) => { let d = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw)); yaw += Math.max(-rate, Math.min(rate, d * 0.09)); return Math.abs(d); };
const look = () => page.evaluate(([y, p]) => window.__onfoot.look(y, p), [yaw * 180 / Math.PI, pitch]);
await look();
const [e0, e1] = [toGame(19.1, 8), toGame(27, 6.6)], endYaw = Math.atan2(e1[0] - e0[0], e1[1] - e0[1]);
let state = 'car', at = 0, seen = 0;
await record(page, { name: 'orangewood-studio', seconds, warm: 30, step: async (p, f) => {
  const q = await p.evaluate(() => window.__onfoot.pos());
  if (f % 60 === 0) log(f / 60, state, k, JSON.stringify([q.lx, q.lz, q.y]), (await p.evaluate(() => window.__onfoot.house().room)));
  if (state === 'car') { if (f > 45) state = 'walk'; else return look(); }
  if (state === 'walk') {
    while (k < way.length - 1 && Math.hypot(way[k][0] - q.x, way[k][1] - q.z) < 0.75) k++;
    const to = way[k], d = Math.hypot(to[0] - q.x, to[1] - q.z);
    if (k === 5 && q.view !== 'first') await p.evaluate(() => window.__onfoot.view('first'));
    if (k === way.length - 1 && d < 0.45) { state = 'end'; at = f; await hold([]); }
    else { const off = turn(Math.atan2(to[0] - q.x, to[1] - q.z), 0.055); pitch += ((k >= 5 ? -3 : -5) - pitch) * 0.05; await hold(off < 0.9 ? ['w', 'Shift'] : []); }
  }
  if (state === 'end') { turn(endYaw, 0.03); pitch += (-3 - pitch) * 0.03; }
  await look();
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
