// Part B's driver: a script at the wheel through the car's own controls (wheel, pedals, handbrake), 120 times a second, before each physics step.
// window.__drv = { v, d(t), over(t) }: v = the speed to hold (m/s), or a function of t; d = metres across the road, a function of t.
export const driver = (page) => page.evaluate(() => {
  const g = window.__game, DT = 1 / 120, cl = (x, a, b) => Math.max(a, Math.min(b, x)), S = { t: 0, on: false, i: 0, u: 0, n: 0, r: 0, plan: null };
  window.__S = S;
  const sim = g.simulate;
  window.__drive = () => {
    const p = g.phys, path = g.path, c = g.input.c, P = S.plan; if (!S.on || !P) return;
    S.t += DT; const d = P.d(S.t), v = typeof P.v === 'function' ? P.v(S.t) : P.v, sp = Math.max(10, p.vx);
    if (S.n++ % 4 === 0) {
      const a = Math.min(path.len, p.s + sp * 0.1), b = Math.min(path.len, p.s + sp * 0.35);
      let dh = path.heading(b) - path.heading(a); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const vd = (P.d(S.t + 0.12) - P.d(S.t - 0.12)) / 0.24;                       // the lane change's own sideways speed, so the car leads into it
      S.r = (b > a + 1 ? sp * dh / (b - a) : 0) + 4 * (cl(1.35 * (p.d - d) - vd, -5, 5) / sp - rel);
    }
    const e = S.r - p.r; S.i = cl(S.i + 20 * e * DT, -0.5, 0.5);
    const u = cl(7 * e + S.i, -1, 1); S.u += cl(u - S.u, -8 * DT, 8 * DT);
    c.steer = -S.u; c.handbrake = false; c.brake = 0; c.throttle = p.vx < v - 0.8 ? 1 : cl(0.35 + (v - p.vx) * 0.5, 0, 1);
    P.over?.(S.t, c, p, g);
  };
  g.simulate = function (dt) { window.__drive(); return sim.call(g, dt); };
  g.input.update = () => {};
  // smooth lane plan: [[t, lane, seconds], ...] from lane L0
  window.__lanes = (L0, ch) => (t) => { let d = g.path.laneCenter(L0); for (const [at, L, T] of ch) { const k = cl((t - at) / T, 0, 1), e = k * k * k * (k * (k * 6 - 15) + 10); d += (g.path.laneCenter(L) - d) * e; } return d; };
  window.__near = () => { const p = g.phys; return g.traffic.cars.filter((c) => c.path === g.path && c.s - p.s > -15 && c.s - p.s < 60).map((c) => `${c.path.laneOf(c.d)}:${Math.round(c.s - p.s)}`).join(' '); };
});
/** run the drive without drawing it: a rehearsal, a line of numbers every quarter second */
export async function rehearse(page, secs, tell) {
  await page.evaluate(() => { window.__det(); const g = window.__game; g.__draw ??= g.draw; g.draw = () => {}; });
  for (let f = 0; f < secs * 60; f++) { const l = await page.evaluate(async ([f, tell]) => { await window.__tick(1000 / 60); return f % 15 === 14 && tell !== '0' ? new Function('g', 'S', 'return ' + tell)(window.__game, window.__S) : null; }, [f, tell]); if (l && f >= (+process.env.FROM || 0) * 60) console.log((f / 60).toFixed(2), l); }
}
