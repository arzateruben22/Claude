// The driver of part C's clips (a script): holds a lane and a speed, moves over early and smoothly for slower traffic. The steering law is
// the plain driver's of tests/pursuit-crazier.mjs; it writes the game's own controls before every physics step.
export const install = (page, o) => page.evaluate((o) => {
  const g = window.__game, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  g.skipIntro?.(); g.setPaused(true); window.__reseed(o.seed ?? 31);
  const m = g.findMain(o.road ?? 'I-405 North');
  g.placeCar(m, o.at, o.lane, o.mph / 2.236936); g.traffic.reseed(o.traffic ?? 12); g.traffic.fill(g.view());
  const D = window.__drv = { lane: o.lane, from: null, k: 1, want: o.mph / 2.236936, brake: 0, gas: null, stick: 0, i: 0, rWant: 0, n: 0, moves: 0, minGap: 1e9, auto: true, pitch: 0, yaw: 0 };
  const inLane = (t, l, tol) => t.path === g.path && (Math.abs(t.d - g.path.laneCenter(l)) <= tol || (t.t >= 0 && t.to === l));
  const time = (l) => { let s = 99; for (const t of g.traffic.cars) { if (!inLane(t, l, 2.1) || t.s < g.phys.s - 2) continue; s = Math.min(s, (t.s - g.phys.s - 7) / Math.max(3, g.phys.vx - t.v)); } return s; };
  const beside = (l) => g.traffic.cars.some((t) => inLane(t, l, 2.3) && t.s > g.phys.s - 16 && t.s < g.phys.s + 16);
  D.time = time;
  const drive = (dt) => {
    const p = g.phys, path = g.path, c = g.input.c;
    if (D.k >= 1 && D.auto) { const here = time(D.lane);
      if (here < 5) { let best = D.lane, b = here + 0.8; for (const l of [D.lane - 1, D.lane + 1]) { if (l < 0 || l >= path.lanes || beside(l)) continue; const t = time(l); if (t > b && t > 2.6) { b = t; best = l; } } if (best !== D.lane) { D.from = p.d; D.lane = best; D.k = 0; D.moves++; } } }
    D.k = Math.min(1, D.k + dt / 1.9);
    const e = D.k * D.k * D.k * (D.k * (6 * D.k - 15) + 10), to = path.laneCenter(D.lane), d = D.from == null ? to : D.from + (to - D.from) * e;
    const sp = Math.max(10, p.vx);
    if (D.n++ % 4 === 0) {
      const s1 = Math.min(path.len, p.s + sp * 0.1), s2 = Math.min(path.len, p.s + sp * 0.35);
      let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      D.rWant = sp * (s2 > s1 + 1 ? dh / (s2 - s1) : 0) + 4 * (clamp(1.35 * (p.d - d), -5, 5) / sp - rel);
    }
    const er = D.rWant - p.r; D.i = clamp(D.i + 20 * er * dt, -0.5, 0.5);
    const u = clamp(7 * er + D.i, -1, 1); D.stick += clamp(u - D.stick, -8 * dt, 8 * dt);
    const tight = time(D.lane) < 1.4 && D.k >= 1 ? 0.5 : 0;
    c.noLine = true; c.steer = -D.stick; c.handbrake = false; c.brake = Math.max(D.brake, tight);
    c.throttle = c.brake ? 0 : D.gas ?? clamp(0.45 + (D.want - p.vx) * 0.5, 0, 1);
    for (const t of g.traffic.cars) if (t.path === path && Math.abs(t.d - p.d) < 1.9) D.minGap = Math.min(D.minGap, Math.abs(t.s - p.s));
    c.lookPitch = D.pitch; c.lookYaw = D.yaw;
  };
  const sim = g.simulate.bind(g); g.simulate = (dt) => { drive(dt); sim(dt); };
  g.input.update = () => {};
  g.fastForward(o.settle ?? 3); g.setCam(o.cam ?? 'chase', true); g.setPaused(false);
}, o);
/** the game's own Cinematic camera, on one of its shots (0 the hero, 1 high, 2 low and close, 3 the drone) */
export const film = (page, shot) => page.evaluate((n) => { const g = window.__game; g.cineShot = n; g.cineT = 0; g.setCam('cinematic', true); }, shot);
export const state = (page) => page.evaluate(() => { const g = window.__game, p = g.phys, D = window.__drv; return JSON.stringify({ road: g.stats.path, s: Math.round(p.s), d: +(p.d - g.path.laneCenter(D.lane)).toFixed(2), lanes: g.path.lanes, lane: D.lane, k: +D.k.toFixed(2), mph: Math.round(p.vx * 2.237), moves: D.moves, gap: +D.minGap.toFixed(1), ahead: +D.time(D.lane).toFixed(1), hits: g.collisions, fire: g.fire?.state?.level, cam: g.cam, br: g.input.c.brake }); });
/** the whole scene without drawing it, on the same physics: what the draft would tell, in seconds */
export async function dry(page, seconds, at = () => {}) {
  for (let t = 0; t < seconds; t += 0.5) { await at(page, Math.round(t * 60)); await page.evaluate(() => window.__game.fastForward(0.5)); console.log(t + 0.5, await state(page)); }
}
export async function run(name, seconds, o, at) {
  const { open, menuUp, begin, record, tick } = await import('../lib.mjs');
  const { browser, page, errors } = await open(undefined, { car: o.car, seed: o.seed ?? 31, seconds: seconds + 2, settings: o.settings, store: o.store });
  await menuUp(page); await begin(page, 'Free Drive'); await install(page, o);
  // 5 s of driving nobody sees or hears: the start's own notes are gone and the display has settled
  await page.evaluate(() => { const g = window.__game; g.draw = () => {}; }); await tick(page, 300); await page.evaluate(() => { delete window.__game.draw; });
  console.log('ready', await state(page));
  if (process.env.DRY) await dry(page, seconds, at);
  else await record(page, { name, seconds, warm: 40, step: async (p, f) => { await at(p, f); if (f % 60 === 0) console.log(f / 60, await state(p)); } });
  console.log('page errors', errors.length, errors[0] ?? ''); await browser.close();
}
