// The Schefller from the car: west on East Orangewood Avenue at sunset, past the stadium and the big R, up to the tower. A small script steers and brakes.
import { open, menuUp, begin, tick, record } from '../lib.mjs';
const seconds = 14, t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
const { browser, page, errors } = await open(undefined, { car: 'rossini-scarlatta', seed: 31, seconds: seconds + 2, settings: { time: 'sunset', start: 'Anaheim: Platinum Triangle', owner: false } });
await menuUp(page); await begin(page, 'Free Drive'); log('driving');
await page.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.__d0 = g.draw; g.draw = () => {}; }); await tick(page, 300); await page.evaluate(() => { const g = window.__game; g.draw = g.__d0; });   // the street's name card comes and goes, unseen
await page.evaluate(() => {
  const g = window.__game; g.skipIntro?.(); g.setPaused(true); window.__reseed(31);
  for (let i = 0; i < 200; i++) { const h = (g.city.time + 18) % 36; if (h > 2 && h < 2.6) break; g.fastForward(0.25, { brake: 1 }, 0); }   // the lights at Dupont are green as we get there
  const X = -4878, Z = -8423.7, link = g.city.graph.links[623], d = link.data, n = d.length, p = link.path(d[n - 2] > d[2]), pr = p.project(X, -8421, p.len / 2);
  g.placeCar(p, Math.max(2, Math.min(p.len - 2, pr.s)), 4, 15); g.setCam('chase', true); g.stream?.(25);
  window.__d = { t: 0, look: 0 };
  const ease = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  g.input.update = () => {
    const c = g.input.c, q = g.phys, v = Math.max(3, q.vx), D = window.__d, L = 8 + v * 0.8;
    // pure pursuit of a straight line down the middle lane
    const dx = -L, dz = Z - q.z, fwd = dx * Math.sin(q.psi) + dz * Math.cos(q.psi), left = dx * Math.cos(q.psi) - dz * Math.sin(q.psi), a = Math.atan2(left, Math.max(0.1, fwd)), k = 2 * Math.sin(a) / Math.hypot(dx, dz);
    c.steer = Math.max(-1, Math.min(1, -(Math.atan(2.7 * k) + 0.55 * (k * v - q.r) * (2.7 / v)) / q.maxDelta())); c.noLine = true; c.handbrake = false;
    const want = 16.5 - 10.5 * ease(-5058, -5100, q.x), e = want - q.vx; c.throttle = e > 0 ? Math.min(0.7, 0.12 + e * 0.35) : 0; c.brake = e < -0.6 ? Math.min(0.35, -e * 0.12) : 0;
    // the driver's own look round: right to the stadium first, ahead, then right and up at the tower
    c.lookYaw = -0.62 * (1 - ease(1.2, 3.6, D.t)) - 0.42 * ease(10.4, 12.8, D.t); c.lookPitch = 0.12 * (1 - ease(1.2, 3.6, D.t)) + 0.12 * ease(10.4, 12.8, D.t);
  };
  g.fastForward(0.4, {}, 15); g.stream?.(25); g.setPaused(false);
});
await record(page, { name: 'schefller-outside', seconds, warm: 40, step: async (p, f) => {
  const s = await p.evaluate((f) => { window.__d.t = f / 60; const g = window.__game; return f % 60 ? 0 : { mph: Math.round(g.phys.vx * 2.237), x: +g.phys.x.toFixed(1), z: +g.phys.z.toFixed(2), psi: +g.phys.psi.toFixed(3), hits: g.collisions, light: +((g.city.time + 18) % 36).toFixed(1) }; }, f); if (s) log(f, JSON.stringify(s));
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
