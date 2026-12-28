// The Rovente parked at Diamond Boulevard with the walk already built behind it: the start of butterfly-doors and drive-on.
// The staging is tests/getout-doors.mjs's (link 880, 58 m), the walk's build waited for as a parked player would.
import { open, menuUp, begin } from '../lib.mjs';
const t0 = Date.now(); export const log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s', ...a);
export async function parked({ seconds, time = 'sunset', seed = 11, store, settings, out = false }) {
  const o = await open(undefined, { car: 'rossini-scarlatta', seed, seconds, settings: { time, start: 'Anaheim: Harbor Blvd', ...settings }, store: { 'lot57.seen': '1', ...store } }), { page } = o;
  await menuUp(page); log('menu'); await begin(page, 'Free Drive'); log('driving');
  await page.evaluate(async (out) => {   // out: parked nose to the street
    const g = window.__game; g.skipIntro?.(); await g.warmIdle(); g.setCam('chase'); g.camBlend = 1; g.traffic.reseed(7);
    if (out) g.placeCar(g.city.graph.links[880].path(true), 28, 1, 1.9); else { g.placeCar(g.city.graph.links[880].path(), 58, 1, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); } g.input.clear(); g.stream(300);
    for (let i = 0; i < 40 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: 1 });
    g.input.clear(); if (!g.localVenue()) throw Error('outside the venue prompt');
  }, out);
  await until(page, () => !!document.querySelector('.venue-prompt:not(.street-prompt)'), 'prompt');
  await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
  await until(page, () => window.__onfootError || window.__onfoot?.ready || (window.__onfoot && document.querySelector('.venue-park .getout')), 'walk built');
  await page.evaluate(() => window.__game.progress?.venueSpot?.('lot57', 'lot'));   // (its first-visit stamp now, not over the clip)
  for (let i = 0; i < 150; i++) { await page.evaluate(() => window.__tick(1000 / 30)); await page.waitForTimeout(30); }   // its people and maps
  log('ready', JSON.stringify(await page.evaluate(() => ({ err: window.__onfootError, v: window.__game.venue(), ready: window.__onfoot?.ready, door: window.__onfoot?.yourCar?.(), pos: window.__onfoot?.pos?.() }))));
  return o;
}
export async function until(page, f, what, ms = 40, max = 600000) { const t = Date.now(); for (;;) { await page.evaluate((m) => window.__tick(m), ms); if (await page.evaluate(f)) { log(what); return; } await page.waitForTimeout(40); if (Date.now() - t > max) throw Error('never: ' + what); } }
export const CHAD = { character: 'chad', presentation: 'm', packTest: true };   // (the Rovente is the Chad Pack's car: he drives it)
/** a mouse drag that turns the view by `rad` over `n` frames, eased: call each frame with f = 0..n (the page's own look control) */
export function drag(page, rad, n) {
  const px = -rad / 0.0042, x0 = px > 0 ? 480 - px / 2 : 480 - px / 2;
  return async (f) => { if (f === 0) { await page.mouse.move(x0, 250); await page.mouse.down(); return; } if (f > n) return; const e = f / n; await page.mouse.move(x0 + px * e * e * (3 - 2 * e), 250); if (f === n) await page.mouse.up(); };
}
/** how far to turn to have your car in view, `off` radians to the right of the middle; the long way round is refused */
export const toCar = (page, off = 0.18, way = 0) => page.evaluate(([off, way]) => { const o = window.__onfoot, p = o.pos(), c = o.yourCar().stall; let d = Math.atan2(c.x - p.x, c.z - p.z) + off - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (way && Math.sign(d) !== way) d += way * 2 * Math.PI; return d; }, [off, way]);
export const where = (page) => page.evaluate(() => { const g = window.__game, o = window.__onfoot, p = o?.pos?.(); return JSON.stringify({ phase: g.venue()?.phase, foot: p && [p.lx, p.lz, p.yaw], door: +(o?.carDoor?.()?.amount ?? g.carDoor?.()?.amount ?? 0).toFixed(2), acts: o?.actions?.(), mph: Math.round(g.phys.vx * 2.237), road: g.stats.path, lane: +g.phys.d?.toFixed(1), hits: g.collisions }); });
export const getOut = (page) => page.evaluate(() => { window.__game.input.update = () => {}; document.querySelector('.venue-park .getout').click(); });
/** a plain driver out of Diamond Boulevard's lot: along the aisle to the street, a right turn into the outer lane of South Dupont Drive, then straight up it */
export const driver = (page, turnV = 6.5) => page.evaluate((turnV) => {
  const g = window.__game, X = -5102.8, Z = -8321, P = [], cx = Number.isFinite(window.__laneX) ? window.__laneX : -57, R = 8, y0 = 0.6, road = g.city.graph.links[880].path(true);   // metres from the parked car: west along the aisle, north up the street
  for (let s = 0; s < road.len; s += 1) { const a = road.at(s, road.laneCenter(1)); if (a.x - X < cx + R + 1) break; P.push([a.x - X, a.z - Z]); } for (let a = 0; a <= 90; a += 5) P.push([cx + R - R * Math.sin(a * Math.PI / 180), y0 - R + R * Math.cos(a * Math.PI / 180)]); for (let z = y0 - R - 1; z > -110; z -= 1) P.push([cx, z]);
  g.input.update = () => {
    const c = g.input.c, p = g.phys, v = Math.max(2, p.vx), x = p.x - X, z = p.z - Z; let k = 0, b = 1e9; P.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[1] - z); if (d < b) { b = d; k = i; } });
    let j = k; const look = 4.5 + v * 0.45; while (j < P.length - 1 && Math.hypot(P[j][0] - x, P[j][1] - z) < look) j++;
    const dx = P[j][0] - x, dz = P[j][1] - z, f = dx * Math.sin(p.psi) + dz * Math.cos(p.psi), l = dx * Math.cos(p.psi) - dz * Math.sin(p.psi), kap = 2 * Math.sin(Math.atan2(l, Math.max(.1, f))) / Math.hypot(dx, dz);
    const L = 2.7; c.steer = Math.max(-1, Math.min(1, -(Math.atan(L * kap) + 0.4 * (kap * v - p.r) * L / v) / p.maxDelta()));
    const turning = x > cx - 4 && x < cx + R + 12 && z > y0 - R, want = turning ? turnV : z < y0 - R ? 20 : 11; c.noLine = true; c.handbrake = false;
    c.throttle = p.vx < want ? (p.vx < 2 ? .35 : .5) : 0; c.brake = p.vx > want + .5 ? Math.min(.5, (p.vx - want) / 6) : 0;
  };
}, turnV);
