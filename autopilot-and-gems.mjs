// Pursuit at night: the Autopilot's ring, the hand-over to it, its line of gems, and the wheel back. The staging of tests/pursuit-drops-shoot.mjs.
import { open, menuUp, begin, record } from '../lib.mjs';
const seconds = +(process.argv[2] ?? 15), warm = 20, t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'rossini-gt', seed: 7, seconds: seconds + 2, settings: { time: 'night' } });
await menuUp(page); await begin(page, 'Pursuit'); log('driving');
log(JSON.stringify(await page.evaluate(([road, at, heat]) => {
  const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__reseed(7);
  g.drops.quietRing = true; Object.assign(g.chase.rules, { spikes: false, waves: false, nitro: false });                                                            // only the ring placed here comes along
  const m = g.findMain(road); g.placeCar(m, at, 2, 66); g.apLane = 2; g.traffic.reseed(12); g.traffic.fill(g.view());
  Object.assign(g.pur, { t: 95, heat, bust: 0, spawnT: 0, free: 99, under: 0 }); g.copTune();
  g.input.update = () => { const c = g.input.c; c.handbrake = false; c.boost = false; if (g.pilot.on || g.drops.pilot.coast >= 0) { c.steer = 0; c.brake = 0; c.throttle = 1; } else g.autopilot(c, 68); };
  g.fastForward(4, {}, 68); g.setCam('chase'); g.camBlend = 1; g.setPaused(false);
  return { s: g.phys.s, path: g.path.label };
}, [process.env.ROAD ?? 'CA-91 East', +(process.env.AT ?? 5200), +(process.env.HEAT ?? 3)])));
let took = -1, ended = -1;
await record(page, { name: 'autopilot-and-gems', seconds, warm, step: async (p, f) => {
  if (f === 0) await p.evaluate((m) => { const g = window.__game, q = g.phys, l = g.path.laneOf(q.d); g.traffic.cars = g.traffic.cars.filter((k) => k.path !== g.path || k.lane !== l || k.s < q.s || k.s > q.s + m + 40); g.drops.ring.put(g.path, q.s + m, l, m); g.drops.ring.t += 2; g.drops.quietRing = false; }, 185);
  const s = await p.evaluate(() => { const g = window.__game; if (g.pilot.on) g.drops.quietRing = true; return { on: g.pilot.on, left: +g.pilot.left.toFixed(2), mph: Math.round(g.phys.vx * 2.237), ring: +(g.drops.ring.s - g.phys.s).toFixed(0), got: g.drops.hud?.got, hits: g.collisions, heat: g.pur.heat, over: g.over }; });
  if (s.on && took < 0) { took = f; log('TAKEN at', f / 60); }
  if (!s.on && took >= 0 && ended < 0) { ended = f; log('GIVEN BACK at', f / 60); }
  if (f % 60 === 0) log(f / 60, JSON.stringify(s));
  // the game's own camera button: the seat for the lit wheel, then back behind the car
  if (took >= 0 && f === took + 210) await p.evaluate(() => window.__game.setCam('cockpit'));
  if (took >= 0 && f === took + 450) await p.evaluate(() => window.__game.setCam('chase'));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
