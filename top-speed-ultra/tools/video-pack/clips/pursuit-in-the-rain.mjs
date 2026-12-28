// node clips/pursuit-in-the-rain.mjs [seconds]: Pursuit at Heat 3 on a wet I-405 at night, Ultra, from behind. A script drives the car and
// places the police cars round it (Traffic's own unit orders); everything drawn and heard is the game's own.
import { open, menuUp, begin, record } from '../lib.mjs';
const WARM = +(process.env.WARM ?? 72);                             // (frames before the picture starts: more of them for a look at a later moment)
const seconds = +(process.argv[2] ?? 14), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'rossini-scarlatta', seed: 31, seconds: seconds + WARM / 60 + 1, settings: { time: 'night', weather: 'rain', density: 'moderate' } });
await menuUp(page); log('menu'); await begin(page, 'Pursuit'); log('driving');
log('staged', JSON.stringify(await page.evaluate(() => {
  const g = window.__game, T = g.traffic, X = g.chase, DT = 1 / 120; g.skipIntro?.(); g.setPaused(true); window.__reseed(31);
  g.placeCar(g.findMain('I-405 North'), 9000, 2, 58.5); T.reseed(12); T.fill(g.view());
  for (const k in X.rules) X.rules[k] = false; X.opened = true; g.drops.quietRing = true; g.floorRule = false; X.setHeat(3); g.pur.heat = 3;
  // the wheel: holds a line across the road and a speed (the plain driver of tests/pursuit-crazier.mjs)
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (6 * x - 15) + 10); }, wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  let I = 0, stick = 0, rWant = 0, n = 0, t = -99;
  const mix = (pts) => { for (let i = 1; i < pts.length; i++) if (t < pts[i][0]) return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * ease((t - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts.at(-1)[1]; };
  const lane = (L) => { const a = Math.floor(L), f = L - a, P = g.path; return P.laneCenter(a) * (1 - f) + (f ? P.laneCenter(a + 1) * f : 0); };
  const ME = [[0, 2], [4.6, 2], [6.6, 3], [10, 3], [12, 2], [99, 2]];                       // [second, lane]
  // the units: kind, [second, metres ahead of you], [second, lane]
  const U = [
    { kind: 'patrol', at: [[0, -7], [4, 15], [9, 17], [13, 12], [99, 12]], lane: [[0, 1], [99, 1]] },
    { kind: 'patrol', at: [[0, 13], [5, 22], [9, 12], [14, 16], [99, 16]], lane: [[0, 4], [99, 4]] },
    { kind: 'suv', at: [[0, 44], [4.4, 26], [7, 14], [10.2, -15], [99, -18]], lane: [[0, 2], [99, 2]] },
    { kind: 'patrol', at: [[0, -26], [9, -25], [11.6, -19], [14.4, 9], [99, 9]], lane: [[0, 2.98], [4, 2.98], [99, 3]] },
  ];
  const drive = () => {
    const p = g.phys, P = g.path, c = g.input.c, sp = Math.max(10, p.vx), d = lane(mix(ME));
    if (n++ % 4 === 0) { const s1 = Math.min(P.len, p.s + sp * 0.1), s2 = Math.min(P.len, p.s + sp * 0.35), dh = wrap(P.heading(s2) - P.heading(s1)), k = s2 > s1 + 1 ? dh / (s2 - s1) : 0; rWant = sp * k + 4 * (clamp(1.35 * (p.d - d), -5, 5) / sp - wrap(p.psi - p.roadH)); }
    const er = rWant - p.r; I = clamp(I + 20 * er * DT, -0.5, 0.5); const u = clamp(7 * er + I, -1, 1); stick += clamp(u - stick, -8 * DT, 8 * DT);
    c.steer = -stick; c.brake = 0; c.handbrake = false; c.throttle = clamp((58.5 - p.vx) * 0.6 + 0.35, 0, 1);
  };
  const near = () => { for (const c of T.cars) if (!c.cop && c.path === g.path) { c.decide = 9; } };
  const sim = g.simulate; window.__T = (v) => { t = v; };
  g.simulate = function (dt) {
    if (t > -99) t += dt; const p = g.phys; X.squad.spawnT = 9; g.pur.bust = 0; X.bar.bar = Math.min(X.bar.bar, 3.5); near(); drive();
    for (const u of U) if (u.car) { const o = u.car.order ??= { v: 58.5, d: 0, lat: 2.4 }, ds = u.car.s - p.s, h = 0.25, w = mix(u.at); t += h; const w2 = mix(u.at); t -= h; o.v = clamp(p.vx + (w2 - w) / h + 1.2 * (w - ds), 20, 80); o.d = lane(mix(u.lane)); }
    sim.call(g, dt);
  };
  g.fastForward(3, {}, 58.5); t = 0; drive();
  T.cars = T.cars.filter((c) => !c.cop && (c.path !== g.path || c.s < g.phys.s - 60 || c.s > g.phys.s + 1000 || c.lane === 0)); T.gatherCops();
  for (const u of U) u.car = T.addKind(u.kind, g.path, g.phys.s + u.at[0][1], Math.round(u.lane[0][1]), 58.5);
  t = -99; g.fastForward(0.02); t = 0; window.__U = U; g.setCam('chase'); g.setPaused(false);
  return { lanes: g.path.lanes, s: Math.round(g.phys.s), end: Math.round(g.path.end), units: U.map((u) => !!u.car), heat: g.pur.heat };
})));
await page.evaluate(() => { window.__T(-1.2); });
await record(page, { name: process.env.NAME ?? 'pursuit-in-the-rain', seconds, warm: WARM, warmStep: (p, i) => p.evaluate((on) => { const g = window.__game; g.__draw ??= g.draw; g.draw = on ? g.__draw : () => {}; }, i > WARM - 24), step: async (p, f) => {
  if (f % 60 === 0) log(f, JSON.stringify(await p.evaluate(() => { const g = window.__game; return { mph: Math.round(g.phys.vx * 2.237), d: +g.phys.d.toFixed(1), heat: g.pur.heat, hits: g.collisions, over: g.over, cops: window.__U.map((u) => [Math.round(u.car.s - g.phys.s), +(u.car.d - g.phys.d).toFixed(1), g.traffic.cars.includes(u.car)].join(' ')), near: g.traffic.cars.filter((c) => !c.cop && c.path === g.path && c.s > g.phys.s && c.s < g.phys.s + 150).map((c) => c.lane + ':' + Math.round(c.s - g.phys.s)).join(' ') }; })));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
