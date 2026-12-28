// Shared by the three Heat 5 clips (part E): the staging of tests/swat-wall-look.mjs and a plain driver that holds a lane and a speed.
import { open, menuUp, begin, record, tick } from '../lib.mjs';
const t0 = Date.now(); export const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
/** o: name, seconds, time, seed, road, s, lane, mph, heat, settle (s driven unseen first), rules, plan(page, f): runs before each frame */
export async function clip(o) {
  const { browser, page, errors } = await open(undefined, { car: o.car ?? 'rossini-scarlatta', seed: o.seed ?? 31, seconds: o.seconds + 3, settings: { time: o.time, density: o.density ?? 'moderate', ...(o.settings ?? {}) } });
  await menuUp(page); log('menu'); await begin(page, 'Pursuit'); log('driving');
  log('staged', JSON.stringify(await page.evaluate((o) => {
    const g = window.__game, X = g.chase, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
    g.skipIntro?.(); g.setPaused(true); window.__reseed(o.seed ?? 31);
    const p = g.net.mains.find((m) => m.label === o.road), D = (window.__D = { lane: o.lane, off: 0, t: -3 - (o.settle ?? 8), v: o.mph / 2.237, lo: 0, hi: p.lanes - 1, auto: true, ref: null, rv: 0, i: 0, st: 0, side: 3.4, path: p });
    // the driver: the steering law of tests/pursuit-crazier.mjs, its place across the road eased from lane to lane
    window.__drive = (dt, c) => {
      const P = g.phys, path = g.path, sp = Math.max(10, P.vx), L = (k) => path.laneCenter(k);
      if (D.ref == null) { D.ref = P.d; D.rv = 0; }
      // the lanes are planned (o.lanes: [second, lane] ...); far ahead (300 m and more, or before the picture starts) a car that would be in the
      // way when you get there is put one lane over
      const at = (t) => { let l = o.lanes[0][1]; for (const [a, k] of o.lanes) if (t >= a) l = k; return l; }, now = D.t ?? -9; D.t = now + dt; if (!D.free) D.lane = at(now);
      for (const q of g.traffic.cars) { if (q.path !== path || q.cop) continue; const ds = q.s - P.s; if (o.shut0 && ds > 0 && ds < 400 && q.t >= 0 && q.to !== q.from && Math.abs(q.d - L(q.from)) < 0.5) { const t = now + ds / Math.max(8, P.vx - q.v); if ([at(t - 1.6), at(t), at(t + 1.2)].includes(q.to)) { q.to = q.lane = q.from; q.t = -1; } } if (ds < (now < 0 ? 12 : 300) || ds > 700) continue; const t = now + ds / Math.max(8, P.vx - q.v), no = [at(t - 1.6), at(t), at(t + 1.2), ...(o.shut0 ? [0] : [])], ln = q.t >= 0 ? q.to : path.laneOf(q.d);
        if (no.includes(ln) || no.includes(path.laneOf(q.d))) { const k = [ln + 1, ln - 1, ln + 2, ln - 2, ln + 3].find((j) => j >= (X.heat > 4 || X.wall.list[0].live ? 1 : 0) && j < path.lanes && !no.includes(j) && !g.traffic.cars.some((z) => z !== q && z.path === path && Math.abs(z.s - q.s) < 14 && Math.abs(z.d - L(j)) < 2.4)); if (k != null) { q.lane = q.from = q.to = k; q.t = -1; q.d = q.pd = L(k); } else if (o.shut0) q.s += 450; } }
      const want = L(clamp(D.lane, 0, path.lanes - 1)) + D.off, e = want - D.ref, vw = Math.sign(e) * Math.min(D.side, Math.sqrt(2 * 3.5 * Math.abs(e)) * 0.85);
      D.rv += clamp(vw - D.rv, -7 * dt, 7 * dt); D.ref += D.rv * dt;
      const s1 = Math.min(path.len, P.s + sp * 0.1), s2 = Math.min(path.len, P.s + sp * 0.35); let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const kap = s2 > s1 + 1 ? dh / (s2 - s1) : 0; let rel = P.psi - P.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const rW = sp * kap + 4 * (clamp(1.35 * (P.d - D.ref) - D.rv, -6, 6) / sp - rel), er = rW - P.r;
      D.i = clamp(D.i + 14 * er * dt, -0.5, 0.5); const u = clamp(5 * er + D.i, -1, 1); D.st += clamp(u - D.st, -6 * dt, 6 * dt);
      c.steer = -D.st; c.handbrake = false; c.noLine = true; 
      let vt = D.v; for (const q of g.traffic.cars) if (q.path === path && !D.blind) { const ds = q.s - P.s - 6, on = Math.abs(q.d - want) < 2.2 || (q.t >= 0 && Math.abs(L(q.to) - want) < 2.2), here = Math.abs(q.d - P.d) < 2.2; if (ds > -1 && ((on && ds < 70) || (here && ds < 30))) vt = Math.min(vt, q.v + Math.sqrt(2 * 14 * Math.max(0, ds - 8))); }
      c.throttle = clamp(0.55 + (vt - P.vx) * 0.5, 0, 1); c.brake = clamp((P.vx - vt - 1.5) * 0.25, 0, 0.8);
    };
    g.input.update = () => { if (!g.over) window.__drive(1 / 60, g.input.c); else { g.input.c.throttle = 0; g.input.c.brake = 0; g.input.c.steer = 0; } };
    X.reset({ seed: o.seed ?? 31, heat: o.heat, top: X.top, mass: 1480 }); g.pur.heat = o.heat; g.pur.t = 60; X.t = 60; X.opened = true;
    Object.assign(X.rules, { spikes: false, nitro: false, waves: false, jets: false, fast: false, swat: true, light: true }, o.rules ?? {});
    X.wall.arm(false); g.pickups.list.length = 0; g.airShow.sky.reset(o.heat);
    g.placeCar(p, o.s, o.lane, D.v); g.traffic.reseed(o.seed ?? 31); g.traffic.fill(g.view()); g.traffic.walls = X.wall.list;
    const near = g.traffic.cars.filter((c) => c.path === p && Math.abs(c.s - g.phys.s) < 60 && Math.abs(c.d - g.phys.d) < 3); for (const c of near) c.s -= 160;
    // a place that fits a SWAT wall by the game's own rules, as near as can be to `m` metres ahead
    window.__wallAt = (m, t) => { let b = 0, bd = 1e9; for (let q = -260; q <= 260; q += 10) { const s = g.phys.s + m + q; if (!X.wall.fit(p, s, g.net) && Math.abs(q) < bd) { bd = Math.abs(q); b = s; } } if (!b) throw new Error('no place for a wall'); X.wall.put(X.wall.list[0], p, b, t, b - g.phys.s); return b; };
    g.pickups.tick = () => null; g.drops.tick = () => {}; if (g.loop) { g.loop.tick = () => false; g.loop.bare = () => false; }          // no find of another clip's in this one
    const end = g.endRun; g.endRun = function (r) { window.__why = r; return end.call(g, r); };
    if (o.wall) { const s = window.__wallAt(o.wall - g.phys.s, X.t); for (const c of g.traffic.cars) if (c.path === p && c.lane === 0) { c.lane = c.from = c.to = 3; c.d = c.pd = p.laneCenter(3); } }
    // unseen: the police find their places behind you
    const T = o.settle ?? 8; for (let i = 0; i < T * 60; i++) { g.pur.bust = 0; X.bar.lost = 0; if (o.heat < 5) X.bar.bar = o.heat + 0.9; g.fastForward(1 / 60 - 1e-6, {}, 0); window.__drive(1 / 60, g.input.c); }
    D.t = -3; g.setCam(o.cam ?? 'chase'); g.camBlend = 1; g.setPaused(false);
    return { road: g.path.label, s: Math.round(g.phys.s), d: +g.phys.d.toFixed(1), lanes: p.lanes, mph: Math.round(g.phys.vx * 2.237), cops: g.traffic.cops.length, over: g.over, hits: g.collisions };
  }, { ...o, plan: undefined })));
  // three seconds more, still unseen: the run's first notice goes
  await page.evaluate(async () => { window.__det(); const g = window.__game, d = g.draw; g.draw = () => {}; for (let i = 0; i < 180; i++) { g.pur.bust = 0; if (g.chase.heat < 5) g.chase.bar.bar = Math.min(g.chase.bar.bar, 4.8); await window.__tick(1000 / 60); } g.draw = d; });
  const step = async (p, f) => {
    if (o.plan) await o.plan(p, f);
    if (f % 60 === 0) log(f / 60, JSON.stringify(await p.evaluate(() => { const g = window.__game, X = g.chase, P = g.phys, w = X.wall.list.find((q) => q.live), t = [...document.querySelectorAll('[class*=toast]')].map((e) => e.innerText.replace(/\s+/g, ' ')).join('/').slice(0, 70);
      return { mph: Math.round(P.vx * 2.237), s: Math.round(P.s), d: +P.d.toFixed(1), ln: window.__D.lane, heat: X.heat, wall: w ? Math.round(w.s - P.s) : null, gap: w && w.gap < 90 ? +w.gap.toFixed(2) : undefined, cops: g.traffic.cops.map((c) => Math.round(c.s - P.s)).join(), say: X.radio.line?.text, light: X.light.state, jet: g.airShow.jets.state + g.airShow.jets.u.toFixed(1), ahead: g.traffic.cars.filter((c) => c.path === g.path && c.s > P.s && c.s < P.s + 200).sort((a, b) => a.s - b.s).slice(0, 5).map((c) => `${Math.round(c.s - P.s)}/${g.path.laneOf(c.d)}/${Math.round(c.v * 2.237)}`).join(' '), hits: g.collisions, bust: +g.pur.bust.toFixed(1), over: g.over, why: window.__why, t }; })));
  };
  // PROBE=1: the story by numbers only, nothing drawn
  if (process.env.PROBE) { await page.evaluate(() => { window.__det(); window.__game.draw = () => {}; }); await tick(page, o.warm ?? 40); for (let f = 0; f < o.seconds * 60; f++) { await step(page, f); await tick(page, 1); } }
  else await record(page, { name: o.name, seconds: o.seconds, warm: o.warm ?? 40, step });
  log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
