// node clips/free-look-pursuit.mjs: the free Retro Low look. Pursuit at Heat 5 on CA-91 East by day, from behind: police, the helicopter, a SWAT wall passed close, the jets. The game's own auto-drive code steers.
import { open, menuUp, begin, record, RETRO } from '../lib.mjs';
const seconds = +(process.env.SECS ?? 14), t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a), v = 81, warm = 240, wallAt = +(process.env.WALL ?? 6), S = +(process.env.S ?? 13750);
const { browser, page, errors } = await open(undefined, { car: process.env.CAR ?? 'rossini-gt', seed: 5, seconds: seconds + warm / 60 + 2, settings: { ...RETRO, time: process.env.TIME ?? 'day', weather: 'clear', density: 'light', start: 'CA-91 East' } });
await menuUp(page); await begin(page, 'Pursuit'); log('driving');
log(JSON.stringify(await page.evaluate(([S, v, lead]) => {
  const g = window.__game, X = g.chase, p = g.net.mains.find((m) => m.label === 'CA-91 East'); g.skipIntro?.(); g.setPaused(true); window.__reseed(5);
  const fit = X.wall.fit(p, S, g.net);
  g.placeCar(p, S - v * lead, 1, v); g.apLane = 1; X.reset({ seed: 3, heat: 5, top: X.top, mass: 1480 }); X.setHeat(5); g.pur.heat = 5; g.pur.t = 60;
  for (const k of Object.keys(X.rules)) X.rules[k] = ['light', 'jets'].includes(k);
  const w = X.wall.put(X.wall.list[0], p, S, 0, v * lead); g.traffic.reseed?.(5); g.traffic.walls = X.wall.list; g.traffic.fill(g.view());
  for (const c of g.traffic.cars) if (c.path === p && c.lane === 1 && c.s > g.phys.s - 60 && c.s < S + 900) { c.lane = c.from = c.to = p.lanes - 1; c.d = c.pd = p.laneCenter(c.lane); }
  const units = [], u = (kind, ahead, lane, sp = v) => { const c = g.traffic.addKind(kind, p, g.phys.s + ahead, lane, sp); if (c) { c.order = { v: sp, d: p.laneCenter(lane), lat: 3 }; units.push({ c, ahead, lane }); } };
  u('patrol', 13, 2); u('suv', 27, 3); u('patrol', -15, 1); u('suv', -24, 2);
  X.jets.next = X.t + lead + 4.5; X.jets.passes = 0;
  g.input.update = () => { const c = g.input.c; c.handbrake = false; g.autopilot(c, v); };
  window.__hold = (first) => { g.apLane = 1; for (const c of g.traffic.cars) if (!c.cop && c.path === p && (first ? c.s > g.phys.s - 200 : c.s > g.phys.s + 260) && ((c.lane > 0 && c.lane < 4) || c.to === 1)) { c.lane = c.from = c.to = p.lanes - 1; c.t = -1; c.d = c.pd = p.laneCenter(c.lane); }   // (ordinary cars keep to the outer lanes; moved only far ahead)
    g.pur.bust = 0; X.bar.lost = 0; for (const { c, ahead, lane } of units) if (g.traffic.cars.includes(c)) c.order = { v: g.phys.vx + Math.max(-9, Math.min(9, (g.phys.s + ahead - c.s) * 0.6)), d: p.laneCenter(lane), lat: 3 }; };   // (the four units keep their places round the car)
  g.drops.ring.due = 1e9;   // (no autopilot ring in this one)
  window.__hold(true); g.setCam('chase'); g.setPaused(false);
  return { fit: fit ?? 'ok', lanes: p.lanes, wall: !!w, rules: Object.keys(X.rules) };
}, [S, v, warm / 60 + wallAt])));
const hold = (p) => p.evaluate(() => window.__hold());
await record(page, { name: 'free-look-pursuit', seconds, warm, warmStep: hold, step: async (p, f) => {
  await hold(p);
  if (f % 60 === 0) log(f, JSON.stringify(await p.evaluate((S) => { const g = window.__game; return { mph: Math.round(g.stats.v * 2.237), lane: g.path.laneOf(g.phys.d), toWall: Math.round(S - g.phys.s), heat: g.pur?.heat, cops: g.traffic.cars.filter((c) => c.cop && Math.abs(c.s - g.phys.s) < 80).length, light: g.chase.light.state, jets: g.airShow.jets.state, hits: g.collisions, over: g.over }; }, S)));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
