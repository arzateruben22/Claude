// node clips/crash.mjs [seconds]: Pursuit on Easy (it forgives two crashes, so the run goes on): a spike strip at speed, the tyres gone, into the traffic and the barrier, a spin, at rest.
import { open, menuUp, ready, record } from '../lib.mjs'; import { driver, rehearse } from './b-lib.mjs';
const seconds = +(process.argv[2] ?? 12);
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'rossini-gt', seed: 11, seconds: seconds + 2, settings: { time: process.env.HOUR ?? 'sunset', tile: 'easy' } });
await menuUp(page); await page.evaluate(() => { window.__det(); window.__game.start('survival', 'I-405 North', 'easy', { explicitStart: true }); }); await ready(page); await driver(page); await rehearse(page, 4.5, '0'); await page.evaluate(() => { delete window.__game.draw; window.__game.__draw = undefined; });   // (the start's own words have gone)
const stage = (X) => page.evaluate((X) => {
  const g = window.__game, S = window.__S, path = g.findMain('I-405 North'), m = X.m; g.skipIntro?.(); g.setPaused(true); window.__reseed(11);
  g.over = false; g.bests.forgiven = 0; g.bests.forgiveUntil = 0; g.collisions = 0;
  for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = false;
  g.placeCar(path, m, 2, 60); g.chase.reset({ seed: 5, heat: 3, top: g.chase.top, mass: 1480 }); g.pur.heat = 3; g.pur.t = 60; g.pur.spawnT = 999; g.pur.bust = 0;
  g.traffic.reseed(X.seed); g.traffic.fill(g.view()); g.traffic.cars = g.traffic.cars.filter((c) => c.path !== path || c.s < m - 90 || c.s > m + 330 || Math.abs(c.d - path.laneCenter(2)) > 5);
  g.chase.strips.lay(path, m + 62.3 * X.t0, 0b01110, false, false, 'wave', g.view(), g.chase.t);
  const D = (l) => path.laneCenter(l);
  S.t = 0; S.i = S.u = S.r = S.n = 0; S.on = true; window.__rest = false;
  if (X.car) { const c = g.traffic.addKind('patrol', path, m + X.car[0] + 32 * (X.t0 - 2.2), X.car[1], X.car[2]); Object.assign(c, { cop: false, cls: 0, v: X.car[2], v0: X.car[2] }); c.color?.setHex(0xb5b8bc); window.__c = c; }
  S.plan = { v: 62, d: () => D(2), over: (t, c, p) => {
    if (g.pur) { g.pur.bust = 0; }
    t -= X.t0 - 2.2; if (t < 2.75) return;                                        // over the strip at t0: half a second of holding it
    if (t < X.a) { c.steer = X.s1; c.throttle = 0.2; return; }
    c.throttle = 0; c.steer = t < X.b ? X.s2 : 0; c.handbrake = t < X.a + X.hb;
    if (Math.hypot(p.vx, p.vy) < 2.5) window.__rest = true;                        // stopped: hold it there, never into reverse
    if (window.__rest) { c.brake = 0; c.handbrake = true; c.steer = 0; } else c.brake = t > X.b ? (p.vx > 1 ? 0.5 : 0) : 0;
  } };
  g.setCam('chase'); g.camBlend = 1; g.setPaused(false);
}, X);
const X = { m: 27612, seed: 5, t0: 4.8, a: 3.2, b: 5.2, hb: 0.3, s1: 0.6, s2: 0.9, car: [104, 3, 30], ...JSON.parse(process.env.X ?? '{}') };
if (process.env.REHEARSE) for (const x of JSON.parse(process.env.REHEARSE)) { console.log('==', JSON.stringify(x)); await stage({ ...X, ...x }); await rehearse(page, seconds, `[(g.phys.vx*2.237).toFixed(0)+' mph','yaw '+(((g.phys.psi-g.phys.roadH)*57.3)%360).toFixed(0),'d '+g.phys.d.toFixed(1),'hits '+g.collisions,g.chase.tyres.flat>0?'flat':'',g.over?'OVER':'','b'+g.pur.bust.toFixed(1)].join(' ')`); }
else { await stage(X); await record(page, { name: 'crash', seconds, warm: 12 }); }
console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
