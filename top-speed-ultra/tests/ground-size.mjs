// How big the police that are only seen at Heat 1 and 2 are in the picture: a phone held upright (390 x 844), the chase or the
// driver's camera as Game.updateCamera sets it, a car driven at a steady speed in one lane. For each unit: the widest it is
// for `HOLD` s on end (px, its body only, cut at the picture's edges). Used by tests/ground-show.mjs
import { DT, startRun, startStreet, step } from './max-heat-sim.mjs';
import { StreetBot } from './max-heat-street.mjs';
export const HOLD = 2, W = 390, H = 844; const DEG = Math.PI / 180, smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
export function camera(G, g, seat, cam = new G.THREE.PerspectiveCamera(80, W / H, 0.1, 2000)) {
  const p = g.phys, v = Math.abs(p.vx), k = smooth(v / 90), sn = Math.sin(p.psi), cs = Math.cos(p.psi), x = p.x - G.ORIGIN.x, z = p.z - G.ORIGIN.z;
  if (seat) { cam.fov = 86 + 4 * k; cam.position.set(x + cs * 0.36, p.y + 1.12, z - sn * 0.36); const a = Math.atan((0.5 - 0.31) * 2 * Math.tan((cam.fov / 2) * DEG)); cam.lookAt(cam.position.x + sn * 10, cam.position.y - 10 * Math.tan(a), cam.position.z + cs * 10); }
  else { cam.fov = 85 + 6 * k; const b = 8.2 + 1.4 * k; cam.position.set(x - sn * b, p.y + 2.9 - 0.25 * k + 0.7 * smooth((v - 36) / 31), z - cs * b); cam.lookAt(x + sn * 3.5, p.y + 0.9, z + cs * 3.5); }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return cam;
}
export function widthOf(G, c, cam, lift = 0) {
  const V = widthOf.v ??= new G.THREE.Vector3(), k = c.big ? G.BIG : 1, w = (c.suv ? 0.84 : 0.82) * k, l = (c.suv ? 2.3 : 2.44) * k, sn = Math.sin(c.h), cs = Math.cos(c.h); let a = 1e9, b = -1e9;
  for (let i = 0; i < 8; i++) { const e = i & 1 ? w : -w, f = i & 2 ? l : -l; V.set(c.x - G.ORIGIN.x + sn * f + cs * e, c.y + lift + (i & 4 ? 0.4 : 1.1) * k, c.z - G.ORIGIN.z + cs * f - sn * e).applyMatrix4(cam.matrixWorldInverse); if (V.z > -0.5) return 0; V.applyMatrix4(cam.projectionMatrix); const x = (V.x + 1) * W / 2; if (x < a) a = x; if (x > b) b = x; }
  return Math.max(0, Math.min(W, b) - Math.max(0, a));
}
/** the best of each unit in one drive, widest first */
export function sizes(M, G, g, { heat, seat = false, start, at, lane = 1, v = 50, secs = 45, low = false, street }) {
  if (street !== undefined) { startStreet(M, g, { heat, seed: 4, route: street }); g.autoDrive = false; } else startRun(M, g, { seed: 7, heat, v, lane, start, at, density: { perKmLane: 0, bold: 0, speed: 1 } });
  const bot = street === undefined ? null : new StreetBot(g, 'average', 4), S = new G.GroundShow(), cam = camera(G, g, seat), hist = new Map(), root = new G.THREE.Vector3(), best = new Map(), both = []; let top = 0; const need = Math.round(HOLD / (4 * DT));
  for (let i = 0; i < secs / DT; i++) {
    g.pur.bust = 0; g.over = false; g.chase.bar.bar = heat + 0.3;
    if (street === undefined) { if (g.phys.s > g.path.end - 400) break; g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(Math.min(lane, g.path.lanes - 1)), v); g.input.c.steer = 0; } else bot.steer(g.input.c);
    step(g); if (g.chase.heat !== heat) g.chase.setHeat(heat); if (i % 4) continue; camera(G, g, seat, cam);
    g.traffic.dress = S; g.traffic.render(1, g.time);
    S.frame(g.chase, g.view(), true, { dt: 4 * DT, time: g.time, day: 1, retro: low, low, still: false, height: H, net: g.net, streets: g.city?.graph ?? null, root: root.set(g.phys.x - G.ORIGIN.x, g.phys.y, g.phys.z - G.ORIGIN.z), psi: g.phys.psi, vx: g.phys.vx, vy: 0, traffic: g.traffic, eye: cam.position, wide: false, seat, side: Math.tan((cam.fov / 2) * DEG) * cam.aspect });
    let shown = 0; for (const c of S.convoy.list) if (c.on && c.lit === 1 && c.body && c.u > -20) { const px = widthOf(G, c, cam); if (px > 40) shown++; if (px > top) top = px; const h = hist.get(c.id) ?? []; h.push(px); if (h.length > need) h.shift(); hist.set(c.id, h); if (h.length === need) { const m = Math.min(...h); if (m > (best.get(c.id)?.px ?? 0)) best.set(c.id, { px: m, u: c.u, side: c.side, kind: c.kind, t: i * DT }); } }
    both.push(shown);
  }
  g.city = null; const list = [...best.values()].sort((a, b) => b.px - a.px); list.pairS = both.filter((n) => n > 1).length * 4 * DT; list.top = top; list.oneS = both.filter((n) => n > 0).length * 4 * DT; return list;
}
