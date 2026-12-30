// The venue lots' neon (owner, 2026-12-23: "keep rendering the parking lot and add neoone effects too"). One kit for
// both lots, and one build of it for both views of a lot: the drive's district and the walking page take the same lines
// at the same game metres through the same shader, so nothing about it changes on the step out of the car.
//
// Three kinds of face share one mesh, one draw call and one program:
//   a tube      a line with a bright core and a soft halo, turned to the eye (or laid flat, for the strips in the ground)
//   the ground  one sheet over the asphalt. Every line of light lies in a uniform; the shader adds its wash on the
//               asphalt and its reflection in the wet film, both worked out from the line itself at each fragment
//   a wall      a facade that takes the wash and no reflection
// No texture, no render target, no light: added light only, so the frame under it stays as it was. The shader is a
// RawShaderMaterial (its program doesn't depend on a scene's lights, fog or tone map).
import * as THREE from 'three';
import { TRAFFIC_SPECS } from '../preview/traffic';
import { VV_SHUT } from './vvShut';
import { BAR_POLES, BAR_RING, BAR_ROWS, COURT_CARS, MEDIAN_POLES, barGame, barX } from './anaheim/VenueLots';
import { BAR_SIGN } from '../onfoot/venues/sportsbar/brand';
import { scriptLines } from '../onfoot/venues/sportsbar/tex';
import { ORIGIN, PARKING, PLAN } from '../onfoot/lot57/coords';
import type { District } from './anaheim/District';

type V3 = [number, number, number];
export type LotSite = 'stoppage' | 'lot57';
interface Tube { a: V3; b: V3; c: number; r: number; glow: number; flat?: boolean; flow?: number; k?: number }
interface Light { a: V3; b: V3; c: number; i: number; n?: [number, number] }
interface Sheet { pts: V3[]; n: V3; gloss?: number }
export interface LotPlan { at: V3; tubes: Tube[]; lights: Light[]; sheets: Sheet[] }

const NEON = { CYAN: 0x12c8ff, MAGENTA: 0xff2aa8, VIOLET: 0x8a46ff }, GOLD = 0xff9a2e;
const { CYAN, MAGENTA, VIOLET } = NEON, AMBER = GOLD;
export const LOT_LIGHTS = 16;

/** the tube letters, on a grid 2 wide and 4 high (strokes as x y x y) */
const GLYPH: Record<string, number[][]> = {
  E: [[0, 0, 0, 4], [0, 4, 2, 4], [0, 2, 1.6, 2], [0, 0, 2, 0]], N: [[0, 0, 0, 4], [0, 4, 2, 0], [2, 0, 2, 4]], T: [[0, 4, 2, 4], [1, 0, 1, 4]],
  R: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2], [0.8, 2, 2, 0]], A: [[0, 0, 0, 3], [0, 3, 1, 4], [1, 4, 2, 3], [2, 3, 2, 0], [0, 1.8, 2, 1.8]],
  C: [[2, 4, 0, 4], [0, 4, 0, 0], [0, 0, 2, 0]], O: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 0], [2, 0, 0, 0]], P: [[0, 0, 0, 4], [0, 4, 2, 4], [2, 4, 2, 2], [2, 2, 0, 2]],
};
/** a word in tubes: from its left foot, along `dir`, letters `h` high */
function word(out: Tube[], text: string, from: V3, dir: [number, number], h: number, c: number) {
  const u = h / 4, step = u * 3.05;
  [...text].forEach((ch, i) => { for (const [x0, y0, x1, y1] of GLYPH[ch] ?? []) {
    const p = (x: number, y: number): V3 => [from[0] + dir[0] * (i * step + x * u), from[1] + y * u, from[2] + dir[1] * (i * step + x * u)];
    out.push({ a: p(x0, y0), b: p(x1, y1), c, r: h * 0.055, glow: h * 0.42, k: 0.8 });
  } });
}

/** the light on the parked cars you find there from the drive (VenueLots.COURT_CARS): roof, bonnet, boot and flanks */
function carShine(site: LotSite, out: Sheet[]) {
  for (const { kind, x, z, face } of COURT_CARS[site]) {
    const { len, wid, belt, roof, hood, deck, ws0, ws1, bl0, bl1 } = TRAFFIC_SPECS[kind], c = Math.cos(face), s = Math.sin(face), n = len / 2, w = wid / 2;
    const p = (u: number, y: number, v: number): V3 => [x + c * u + s * v, y, z - s * u + c * v];
    const top = (hw: number, y0: number, v0: number, y1: number, v1: number) => out.push({ n: [0, 1, 0], gloss: 1, pts: [p(-hw, y0, v0), p(-hw, y1, v1), p(hw, y1, v1), p(hw, y0, v0)] });
    top(w - 0.26, roof + 0.035, ws1, roof + 0.035, bl0); top(w * 0.88, hood + 0.03, -n + 0.45, belt + 0.04, ws0 - 0.04); if (n - bl1 > 0.4) top(w * 0.88, deck + 0.04, bl1 + 0.04, deck + 0.04, n - 0.2);
    for (const e of [-1, 1]) out.push({ n: [c * e, 0, -s * e], pts: [p(e * (w + 0.035), 0.3, -n + 0.25), p(e * (w + 0.035), 0.3, n - 0.25), p(e * (w + 0.02), belt - 0.03, n - 0.35), p(e * (w + 0.02), belt - 0.06, -n + 0.45)] });
  }
}

function stoppage(cars: boolean, drive: boolean): LotPlan {
  // (owner, 2026-12-29, blacked out: "Less colors and lights as well too", "Make the outside building from parking lot side look like that") "The lights should just be white / clear")
  // while the place is shut its lot is clear white on black: no colours
  const { CYAN, MAGENTA, VIOLET, AMBER } = VV_SHUT ? { CYAN: 0xe9edff, MAGENTA: 0xe9edff, VIOLET: 0xe9edff, AMBER: 0xf6ead6 } : { ...NEON, AMBER: GOLD };
  const tubes: Tube[] = [], lights: Light[] = [], sheets: Sheet[] = [];
  const at = (u: number, v: number, y: number): V3 => { const [x, z] = barGame(u, v); return [x, y, z]; };
  const dir = (u: number, v: number): [number, number] => { const [a, b] = barGame(0, 0), [x, z] = barGame(u, v); return [x - a, z - b]; };
  const run = (c: number, r: number, glow: number, ...p: V3[]) => { for (let i = 1; i < p.length; i++) tubes.push({ a: p[i - 1], b: p[i], c, r, glow }); };
  const north = dir(0, 1);
  // the courtyard wall: one line along the parapet that steps up over the lit name, and a second under the name
  const V = 16.98;
  run(CYAN, 0.055, 0.95, at(6.35, V, 5.47), at(12.25, V, 5.47), at(12.25, V, 5.98), at(23.75, V, 5.98), at(23.75, V, 5.47), at(29.9, V, 5.47));
  run(MAGENTA, 0.05, 0.85, at(12.8, V, 2.06), at(23.2, V, 2.06));
  lights.push({ a: at(6.4, V, 5.6), b: at(29.8, V, 5.6), c: CYAN, i: 7.5, n: north }, { a: at(12.8, V, 2.06), b: at(23.2, V, 2.06), c: MAGENTA, i: 3.2, n: north });
  // the way in: the canopy's edge, the word over it, and the walk to the door between two moving lines
  run(AMBER, 0.045, 0.7, at(6.12, 16.95, 3.33), at(6.12, 18.02, 3.33), at(9.4, 18.02, 3.33), at(9.4, 16.95, 3.33));
  lights.push({ a: at(6.2, 18.02, 3.3), b: at(9.35, 18.02, 3.3), c: AMBER, i: 5.5, n: north });
  const [d0, d1] = dir(-1, 0), W = 2.62;   // (read from the lot: left to right is u falling or rising, whichever way the frame turns)
  const right = north[0] * d1 - north[1] * d0 < 0;
  word(tubes, 'ENTRANCE', at(7.76 + (right ? 1 : -1) * W / 2, 18.04, 3.5), right ? [d0, d1] : [-d0, -d1], 0.44, VV_SHUT ? 0xf6ead6 : 0xffb45a);
  {
    const [x, z] = barGame(7.75, 17.65), sx = -6617.25, sz = -9365.55, L = Math.hypot(x - sx, z - sz), dx = (x - sx) / L, dz = (z - sz) / L;
    for (const s of [-1.42, 1.42]) tubes.push({ a: [sx + s * dz, 0.035, sz - s * dx], b: [x + s * dz, 0.035, z - s * dx], c: AMBER, r: 0.05, glow: 0.55, flat: true, flow: 1, k: 0.9 });
    lights.push({ a: [sx, 0.35, sz], b: [x, 0.35, z], c: AMBER, i: 0.9 });
  }
  // the building's tip, toward Claudina
  const f0 = [-6615.5, -9351.5], f1 = [-6616.5, -9333.8], fl = Math.hypot(f1[0] - f0[0], f1[1] - f0[1]), fn: [number, number] = [-(f1[1] - f0[1]) / fl * -1, (f1[0] - f0[0]) / fl * -1];
  const tip = (s: number, o: number, y: number): V3 => [f0[0] + (f1[0] - f0[0]) * s + fn[0] * o, y, f0[1] + (f1[1] - f0[1]) * s + fn[1] * o];
  run(CYAN, 0.055, 0.95, tip(0.01, 0.42, 5.47), tip(0.99, 0.42, 5.47));
  lights.push({ a: tip(0.02, 0.42, 5.47), b: tip(0.98, 0.42, 5.47), c: CYAN, i: 6.5, n: fn });
  // the strip's two arms, the parapet a colour each
  const A0: V3 = [-6608, 4.72, -9403.72], A1: V3 = [-6665, 4.72, -9404.2], B0 = at(30.4, 16.92, 4.72), B1: V3 = [-6664.6, 4.72, -9372.9];
  run(MAGENTA, 0.05, 0.85, A0, A1); run(VIOLET, 0.05, 0.85, B0, B1);
  lights.push({ a: A0, b: A1, c: MAGENTA, i: 6.5, n: [0, 1] }, { a: B0, b: B1, c: VIOLET, i: 7.5, n: north });
  // the island between the rows and the planted kerb at the west end: a lit edge
  for (const [z, c] of [[-9383.86, CYAN], [-9385.74, MAGENTA]] as const) {
    tubes.push({ a: [-6635.9, 0.1, z], b: [-6603.1, 0.1, z], c, r: 0.04, glow: 0.42 });
    lights.push({ a: [-6635.9, 0.16, z], b: [-6603.1, 0.16, z], c, i: 0.75 });
  }
  tubes.push({ a: [-6639.2, 0.42, -9402.8], b: [-6639.2, 0.42, -9366.6], c: VIOLET, r: 0.04, glow: 0.5 });
  lights.push({ a: [-6639.2, 0.45, -9402.8], b: [-6639.2, 0.45, -9366.6], c: VIOLET, i: 1.5 });
  // a line up each lamp post in the lot, and its reflection at your feet
  BAR_POLES.slice(0, 5).forEach(([x, z], i) => {
    const c = [CYAN, MAGENTA, CYAN, VIOLET, MAGENTA][i];
    for (const s of [-1, 1]) tubes.push({ a: [x, 0.85, z + s * 0.13], b: [x, 5.6, z + s * 0.13], c, r: 0.032, glow: 0.42, k: 0.75 });
    lights.push({ a: [x, 0.8, z], b: [x, 5.6, z], c, i: 2.6 });
  });
  // the bays: a thin strip of light in each painted line
  BAR_ROWS.forEach((z, row) => { for (let i = 0; i <= (row < 2 ? 13 : 12); i++) {
    if (row === 3 && (i === 3 || i === 4)) continue;
    const x = barX(i) + 1.375; tubes.push({ a: [x, 0.03, z - 2.6], b: [x, 0.03, z + 2.6], c: row < 2 ? MAGENTA : CYAN, r: 0.022, glow: 0.3, flat: true, k: 0.42 });
  } });
  const c0 = at(6.3, 16.7, 0), c1 = at(30, 16.7, 0);
  sheets.push(
    { n: [0, 1, 0], pts: [[-6639.3, 0, -9403.9], [-6639.3, 0, -9366], c1, c0, [-6601.6, 0, -9352], [-6599, 0, -9359], [-6601.4, 0, -9403.9]] },
    { n: [north[0], 0, north[1]], pts: [at(6.3, 16.88, 0.02), at(29.95, 16.88, 0.02), at(29.95, 16.88, 5.4), at(6.3, 16.88, 5.4)] },
    { n: [fn[0], 0, fn[1]], pts: [tip(0.01, 0.3, 0.02), tip(0.99, 0.3, 0.02), tip(0.99, 0.3, 5.4), tip(0.01, 0.3, 5.4)] },
    { n: [0, 0, 1], pts: [[-6608, 0.02, -9403.85], [-6665, 0.02, -9404.3], [-6665, 4.7, -9404.3], [-6608, 4.7, -9403.85]] },
    { n: [north[0], 0, north[1]], pts: [at(30.1, 16.8, 0.02), [-6664.7, 0.02, -9373.1], [-6664.7, 4.7, -9373.1], at(30.1, 16.8, 4.7)] },
  );
  // the lit board's line, arrow and name (our own script): on foot they are painted there (sportsbar/tex.ts), from the car it is tube
  if (drive) for (const [r, ...q] of [[0.025, 13.09, 2.32, 22.91, 2.32, 22.91, 5.28, 13.09, 5.28, 13.09, 2.32], [0.015, 16.22, 2.7, 16.22, 4.9], [0.085, 13.85, 4.125, 15.6, 4.125], [0.085, 14.3, 4.77, 13.8, 4.125, 14.3, 3.48]])
    for (let i = 0; i + 3 < q.length; i += 2) tubes.push({ a: at(q[i], 16.92, q[i + 1]), b: at(q[i + 2], 16.92, q[i + 3]), c: 0xf3e2c0, r, glow: 0.05, k: r < 0.03 ? 0.6 : 1 });
  // (the front board, toward Claudina: Claudina.ts `front`)
  const [e, h] = [BAR_RING[4], BAR_RING[3]], el = Math.hypot(h[0] - e[0], h[1] - e[1]), ex = (h[0] - e[0]) / el, ez = (h[1] - e[1]) / el;
  const front = (s: number, y: number): V3 => [e[0] + ex * s - ez * 0.27, y, e[1] + ez * s + ex * 0.27];
  if (drive) for (const l of scriptLines(BAR_SIGN, 2)) for (const p of [(k: number) => at(19.54 + l[k] * 0.775, 16.92, 3.71 + l[k + 1] * 0.775), (k: number) => front(8.86 + l[k] * 0.786, 4.34 + l[k + 1] * 0.786)])
    for (let i = 0; i + 3 < l.length; i += 2) tubes.push({ a: p(i), b: p(i + 2), c: 0xf3e2c0, r: 0.034, glow: 0.07 });
  if (VV_SHUT) { for (const l of lights) l.i *= 0.3; for (const q of tubes) { q.glow *= 0.6; q.k = (q.k ?? 1) * 0.75; q.r *= 0.75; } }
  if (cars) carShine('stoppage', sheets);
  return { at: [-6620, 0, -9385], tubes, lights, sheets };
}

// Diamond Boulevard: the lot south of the yard, in the site plan's own metres (onfoot/lot57/coords.ts). Nothing stands
// over the gate: The Schefller's sign is read through it.
function lot57(cars: boolean): LotPlan {
  const tubes: Tube[] = [], lights: Light[] = [], sheets: Sheet[] = [];
  const at = (x: number, y: number, z: number): V3 => [ORIGIN.x + x, y, ORIGIN.z + z];
  const run = (c: number, r: number, glow: number, ...p: V3[]) => { for (let i = 1; i < p.length; i++) tubes.push({ a: p[i - 1], b: p[i], c, r, glow }); };
  const south: [number, number] = [0, 1], { shed, southFence: F, lot: L } = PLAN, { rows, median, westEdge, eastEdge, crossX, x0, n, gap } = PARKING, [g0, g1] = F.gate;
  // the cedar fence: one line along its cap, either side of the gate
  const fz = F.z + 0.14, fy = 1.99;
  run(CYAN, 0.045, 0.5, at(F.x0 + 0.1, fy, fz), at(g0 - 0.25, fy, fz)); run(CYAN, 0.045, 0.5, at(g1 + 0.25, fy, fz), at(F.x1 - 0.1, fy, fz));
  lights.push({ a: at(F.x0, fy, fz), b: at(F.x1, fy, fz), c: CYAN, i: 4.6, n: south });
  // the gate and its sign in amber, and the walk to it from the lot between two moving lines
  // (the posts stop at the fence's height and nothing joins them to the sign: you read The Schefller's between)
  for (const x of [g0 - 0.1, g1 + 0.1]) run(AMBER, 0.05, 0.6, at(x, 0.2, fz), at(x, 1.95, fz));
  run(AMBER, 0.03, 0.35, at(-6.33, 2.6, fz), at(-6.33, 3.31, fz), at(-3.67, 3.31, fz), at(-3.67, 2.6, fz), at(-6.33, 2.6, fz));
  lights.push({ a: at(g0, 2.7, fz), b: at(g1, 2.7, fz), c: AMBER, i: 6, n: south });
  for (const s of [-1, 1]) {
    tubes.push({ a: at(crossX + s * 1.42, 0.035, rows[0].z1 + 0.1), b: at(crossX + s * 1.42, 0.035, L.z0 + 0.04), c: AMBER, r: 0.05, glow: 0.55, flat: true, flow: 1, k: 0.9 });
    tubes.push({ a: at(crossX + s * 1.42, 0.16, L.z0 - 0.04), b: at((g0 + g1) / 2 + s * 2.4, 0.16, F.z + 0.4), c: AMBER, r: 0.05, glow: 0.55, flat: true, flow: 1, k: 0.9 });
  }
  lights.push({ a: at(crossX, 0.4, rows[0].z1), b: at((g0 + g1) / 2, 0.4, F.z + 0.5), c: AMBER, i: 1 });
  // the hall: its eave, the terrace roof below it, and a cut diamond in tubes on the wall between
  const w = shed.z1 + 0.42;
  run(MAGENTA, 0.06, 1, at(shed.x0, 7.02, w), at(shed.x1 + 0.35, 7.02, w), at(shed.x1 + 0.35, 7.02, shed.z0));
  lights.push({ a: at(shed.x0, 7, w), b: at(shed.x1, 7, w), c: MAGENTA, i: 9.5, n: south });
  run(AMBER, 0.045, 0.7, at(-39.2, 3.5, 17.2), at(-25, 3.5, 17.2)); lights.push({ a: at(-39.2, 3.5, 17.2), b: at(-25, 3.5, 17.2), c: AMBER, i: 3.4, n: south });
  { const [cx, cy, k] = [-34, 5.62, 0.92], p = (x: number, y: number) => at(cx + x * k, cy + y * k, w + 0.05), gem = [[-1.9, 0.35], [-1.15, 1], [1.15, 1], [1.9, 0.35], [0, -1.15], [-1.9, 0.35], [1.9, 0.35]];
    run(CYAN, 0.045, 0.6, ...gem.map(([x, y]) => p(x, y))); run(CYAN, 0.03, 0.4, p(-1.15, 1), p(-0.72, 0.35), p(0, -1.15), p(0.72, 0.35), p(1.15, 1)); }
  // the kerb of the raised walk, the planted median's two edges, and a line up each lamp post
  tubes.push({ a: at(westEdge + 0.3, 0.1, L.z0 + 0.05), b: at(eastEdge - 0.3, 0.1, L.z0 + 0.05), c: VIOLET, r: 0.035, glow: 0.4 });
  lights.push({ a: at(westEdge, 0.2, L.z0 + 0.05), b: at(eastEdge, 0.2, L.z0 + 0.05), c: VIOLET, i: 0.9 });
  for (const [z, c] of [[median.z0 + 0.06, CYAN], [median.z1 - 0.06, MAGENTA]] as const) {
    tubes.push({ a: at(westEdge + 1.6, 0.15, z), b: at(eastEdge - 1.6, 0.15, z), c, r: 0.038, glow: 0.42 });
    lights.push({ a: at(westEdge + 1.6, 0.2, z), b: at(eastEdge - 1.6, 0.2, z), c, i: 0.8 });
  }
  MEDIAN_POLES.forEach((x, i) => {
    const c = [MAGENTA, CYAN, VIOLET, MAGENTA][i], z = (median.z0 + median.z1) / 2;
    for (const s of [-1, 1]) tubes.push({ a: at(x + s * 0.15, 0.95, z), b: at(x + s * 0.15, 8.7, z), c, r: 0.035, glow: 0.45, k: 0.75 });
    lights.push({ a: at(x, 0.9, z), b: at(x, 8.7, z), c, i: 3 });
  });
  rows.forEach((r, row) => { for (let i = row === 1 ? 6 : 0; i <= n; i++) {
    if (row === 0 && (i === gap || i === gap + 1)) continue;
    const x = x0 + i * L.stallW; tubes.push({ a: at(x, 0.03, r.z0 + 0.15), b: at(x, 0.03, r.z1 - 0.15), c: row < 2 ? CYAN : MAGENTA, r: 0.022, glow: 0.3, flat: true, k: 0.42 });
  } });
  const flat = (xa: number, xb: number, za: number, zb: number, y: number) => sheets.push({ n: [0, 1, 0], pts: [at(xa, y, za), at(xa, y, zb), at(xb, y, zb), at(xb, y, za)] });
  const wall = (xa: number, xb: number, ya: number, yb: number, z: number) => sheets.push({ n: [0, 0, 1], pts: [at(xa, ya, z), at(xb, ya, z), at(xb, yb, z), at(xa, yb, z)] });
  flat(westEdge + 0.15, eastEdge - 0.15, L.z0 + 0.02, L.z1 - 0.15, 0);
  flat(shed.x1 + 0.02, eastEdge, F.z + 0.1, L.z0 - 0.02, 0.127); flat(westEdge, shed.x1 + 0.02, PLAN.patio.z1 + 0.05, L.z0 - 0.02, 0.127);
  wall(F.x0, g0 - 0.1, 0.14, 1.84, F.z + 0.08); wall(g1 + 0.1, F.x1, 0.14, 1.84, F.z + 0.08);
  wall(shed.x0, shed.x1, 3.7, 7, shed.z1 + 0.34);
  if (cars) carShine('lot57', sheets);
  return { at: [ORIGIN.x, 0, ORIGIN.z + 30], tubes, lights, sheets };
}

const PLANS: Record<LotSite, (cars: boolean, drive: boolean) => LotPlan> = { stoppage, lot57 };
export const lotPlan = (site: LotSite, cars = true, drive = false) => PLANS[site](cars, drive);

/** the light's level (0 by day, 1 after dark), its clock and whether the wet film is drawn: one set for both views */
export const LOT_NEON = { level: { value: 0 }, clock: { value: 0 }, wet: { value: 1 }, still: { value: 0 } };

const VERT = /* glsl */`
precision highp float;
uniform mat4 modelViewMatrix, projectionMatrix; uniform mat4 modelMatrix; uniform vec3 cameraPosition;
in vec3 position; in vec3 other; in vec4 shape; in vec4 tint;
out vec3 vAt; out vec3 vEye; out vec2 vUv; flat out vec4 vShape; flat out vec4 vTint; flat out float vLen; flat out vec3 vN;
void main() {
  vShape = shape; vTint = tint; vN = other; vLen = 0.; vUv = vec2(0.);
  // (the kit is only ever moved, never turned or scaled, apart from the district's own frame: the eye in its metres)
  vEye = (inverse(modelViewMatrix) * vec4(0., 0., 0., 1.)).xyz;
  if (shape.x > 0.) {
    // a tube: shape = radius, halo, side (-1, 1; 2 more when it lies flat), pulse. other = its far end
    float flatOn = step(1.5, abs(shape.z)), side = sign(shape.z), end = tint.w < 0. ? -1. : 1.;
    vec3 d = other - position; float len = length(d); d /= max(len, 1e-4);
    vec3 look = flatOn > .5 ? vec3(0., 1., 0.) : normalize(vEye - position);
    vec3 s = normalize(cross(d, look)) * end;
    float reach = shape.x + shape.y;
    vAt = position + s * side * reach - d * reach;
    vUv = vec2(end > 0. ? -reach : len + reach, side * reach); vLen = len;
  } else vAt = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(vAt, 1.);
}`;
const FRAG = /* glsl */`
precision highp float;
#define N_LIGHTS ${LOT_LIGHTS}
uniform vec3 uA[N_LIGHTS]; uniform vec3 uB[N_LIGHTS]; uniform vec3 uC[N_LIGHTS]; uniform vec3 uN[N_LIGHTS]; uniform int uCount;
uniform float uLevel, uClock, uWet, uStill, uFlat;
in vec3 vAt; in vec3 vEye; in vec2 vUv; flat in vec4 vShape; flat in vec4 vTint; flat in float vLen; flat in vec3 vN;
out vec4 frag;
float hash(vec2 p) { p = fract(p * vec2(.1031, .1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1.)), f.x), f.y); }
void main() {
  vec3 sum = vec3(0.);
  if (vShape.x > 0.) {
    float d = length(vec2(max(max(-vUv.x, vUv.x - vLen), 0.), vUv.y)), w = max(fwidth(vUv.y), 1e-4);
    float core = 1. - smoothstep(vShape.x - w * .5, vShape.x + w, d);
    core *= min(1., 2. * vShape.x / w);            // (thinner than a pixel: dimmer, never broken into dashes)
    float t = clamp((d - vShape.x) / vShape.y, 0., 1.), halo = (1. - t) * (1. - t); halo *= halo;
    float k = abs(vTint.w);
    if (vShape.w > 0. && uStill < .5) { float p = fract(vUv.x / 4.2 - uClock * .55); k *= .45 + 1.1 * exp(-9. * (1. - p)) + .25 * p; }
    vec3 hot = mix(vTint.rgb, vec3(1.), .42);
    sum = (hot * core * mix(.42, 1.35, uLevel) + vTint.rgb * halo * .5 * uLevel) * k;
  } else {
    vec3 n = vN, view = normalize(vAt - vEye); float far = distance(vAt, vEye);
    bool ground = n.y > .5;
    vec3 r = view; float wet = 0., grain = 1., pool = 0.;
    if (ground && vShape.y > .5) {
      // a car's paint: the lines lie in it as they do in glass
      r = reflect(view, n); r.y = max(r.y, .02); wet = uWet * (.16 + .84 * pow(1. - clamp(-view.y, 0., 1.), 3.)) * 1.1; pool = 1.;
    } else if (ground) {
      // the film: puddles that hold the lines sharp, and damp asphalt between that smears them toward you
      pool = smoothstep(.42, .7, .65 * noise(vAt.xz * .23) + .35 * noise(vAt.xz * .71 + 7.));
      float close = 1. - smoothstep(7., 26., far);
      grain = mix(1., .62 + .76 * noise(vAt.xz * 38.), close * (1. - .7 * pool));
      vec2 rip = (vec2(noise(vAt.xz * 2.7), noise(vAt.xz * 2.7 + 31.)) - .5) * mix(.075, .018, pool);
      vec3 m = normalize(vec3(rip.x, 1., rip.y));
      r = reflect(view, m); r.y = max(r.y, .015);
      float fres = pow(1. - clamp(-view.y, 0., 1.), 3.);
      wet = uWet * (.1 + .9 * fres) * mix(.42, 1., pool);
      wet *= 1. + pool;
      wet = min(wet, 1.4) * grain; n = m; grain *= mix(1., .8, pool);
    }
    for (int i = 0; i < N_LIGHTS; i++) {
      if (i >= uCount) break;
      vec3 a = uA[i], ab = uB[i] - a, ap = vAt - a; float L2 = dot(ab, ab);
      // which side of its wall this place is on
      float open = dot(uN[i], uN[i]) > 0. ? smoothstep(-.35, .1, dot(ap, uN[i]) + .3) : 1.;
      if (open <= 0.) continue;
      vec3 to = ab * clamp(dot(ap, ab) / L2, 0., 1.) - ap; float d2 = dot(to, to), d = sqrt(d2);
      float face = clamp(dot(n, to) / max(d, .001) * .75 + .25, 0., 1.);
      sum += uC[i] * open * face / (1.2 + d2) * grain * (ground ? .5 : vShape.y < .5 && n.y == 0. ? .2 : .3);
      if (wet > 0.) {
        // the closest the mirrored line of sight comes to the line of light, as an angle: long upright smears
        float b = dot(r, ab), s = clamp((dot(ab, ap) - b * dot(r, ap)) / max(L2 - b * b, 1e-3), 0., 1.);
        float u = max(dot(ab * s - ap, r), .05);
        vec3 miss = vAt + r * u - a - ab * s; miss.y *= .34;
        float sharp = .05 + u * mix(.034, .018, pool), g = dot(miss, miss) / (sharp * sharp);
        sum += uC[i] * open * exp(-g) * wet * .26 / (1. + u * .06);
      }
    }
    sum *= uLevel;
    if (uFlat > .5) { float l = max(max(sum.r, sum.g), sum.b); if (l > .002) { float q = (floor(l * 14. + fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) * .9)) / 14.; sum *= q / l; } }
  }
  frag = vec4(min(sum, vec3(6.)), 1.);
}`;

/** One lot's neon as one mesh. Its children of light are in game metres about `plan.at`. */
export function buildLotNeon(site: LotSite, retro: boolean, cars = true, drive = false): THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial> {
  const plan = lotPlan(site, cars, drive), [ox, oy, oz] = plan.at, pos: number[] = [], other: number[] = [], shape: number[] = [], tint: number[] = [], index: number[] = [];
  const col = new THREE.Color();
  for (const t of plan.tubes) {
    const n = pos.length / 3; col.setHex(t.c);
    for (const [p, q, e] of [[t.a, t.b, 1], [t.b, t.a, -1]] as const) for (const s of [-1, 1]) {
      pos.push(p[0] - ox, p[1] - oy, p[2] - oz); other.push(q[0] - ox, q[1] - oy, q[2] - oz);
      shape.push(t.r, t.glow, s * (t.flat ? 2 : 1), t.flow ?? 0); tint.push(col.r, col.g, col.b, e * (t.k ?? 1));
    }
    index.push(n, n + 1, n + 3, n, n + 3, n + 2);
  }
  const tubes = index.length;
  for (const s of plan.sheets) {
    const n = pos.length / 3; for (const p of s.pts) { pos.push(p[0] - ox, p[1] - oy, p[2] - oz); other.push(...s.n); shape.push(0, s.gloss ?? 0, 0, 0); tint.push(0, 0, 0, 0); }
    for (let i = 1; i + 1 < s.pts.length; i++) {
      const [a, b, c] = [s.pts[0], s.pts[i], s.pts[i + 1]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const up = (u[1] * v[2] - u[2] * v[1]) * s.n[0] + (u[2] * v[0] - u[0] * v[2]) * s.n[1] + (u[0] * v[1] - u[1] * v[0]) * s.n[2];
      index.push(n, ...(up > 0 ? [n + i, n + i + 1] : [n + i + 1, n + i]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('other', new THREE.Float32BufferAttribute(other, 3));
  g.setAttribute('shape', new THREE.Float32BufferAttribute(shape, 4)); g.setAttribute('tint', new THREE.Float32BufferAttribute(tint, 4));
  g.setIndex(index); g.computeBoundingSphere(); if (g.boundingSphere) g.boundingSphere.radius += 2;
  if (plan.lights.length > LOT_LIGHTS) throw Error('lot neon: too many lines of light');
  const vec = (f: (l: Light) => THREE.Vector3) => Array.from({ length: LOT_LIGHTS }, (_, i) => plan.lights[i] ? f(plan.lights[i]) : new THREE.Vector3());
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
    uniforms: {
      uA: { value: vec((l) => new THREE.Vector3(l.a[0] - ox, l.a[1] - oy, l.a[2] - oz)) }, uB: { value: vec((l) => new THREE.Vector3(l.b[0] - ox, l.b[1] - oy, l.b[2] - oz)) },
      uC: { value: vec((l) => { const c = new THREE.Color(l.c); return new THREE.Vector3(c.r, c.g, c.b).multiplyScalar(l.i); }) },
      uN: { value: vec((l) => { const n = new THREE.Vector3(); if (l.n) n.set(l.n[0], 0, l.n[1]).normalize(); return n; }) },
      uCount: { value: plan.lights.length }, uLevel: LOT_NEON.level, uClock: LOT_NEON.clock, uWet: { value: retro ? 0.6 : 1 }, uStill: LOT_NEON.still, uFlat: { value: retro ? 1 : 0 },
    },
    // (added light, the frame's alpha left alone: the bloom reads luminance x alpha)
    side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
  });
  mat.name = 'lot-neon';
  const m = new THREE.Mesh(g, mat);
  m.name = 'lot-neon-' + site; m.renderOrder = 3; m.castShadow = m.receiveShadow = false;
  m.userData.noAO = true; m.userData.retroSkip = true; m.userData.tubes = tubes; m.userData.all = index.length;
  // By day only the tubes are drawn: the washes add nothing then.
  m.onBeforeRender = () => { g.setDrawRange(0, LOT_NEON.level.value > 0.004 ? index.length : tubes); };
  g.setDrawRange(0, index.length);
  return m;
}
export const setLotNeonLook = (m: THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>, retro: boolean) => { m.material.uniforms.uFlat.value = retro ? 1 : 0; m.material.uniforms.uWet.value = retro ? 0.6 : 1; };

/** how lit the lots are for a daylight (0 night .. 1 noon): both views ask here */
export const lotLevel = (daylight: number) => 1 - THREE.MathUtils.smoothstep(daylight, 0.25, 0.92);

const lots = new WeakMap<District, THREE.Mesh<THREE.BufferGeometry, THREE.RawShaderMaterial>[]>();
/** the drive's side: both lots' neon in the district, from the first frame there, drawn only near its lot */
export function syncLotNeon(city: District, x: number, z: number, retro: boolean) {
  let list = lots.get(city);
  if (!list) {
    list = (['stoppage', 'lot57'] as const).map((s) => { const m = buildLotNeon(s, retro, true, true), [ax, ay, az] = lotPlan(s).at; m.position.set(ax, ay - 0.012, az); m.userData.at = [ax, az]; city.group.add(m); return m; });
    lots.set(city, list);   // (one program for both lots, made with the district's: Game.townAhead)
    const mine = list;
    city.group.addEventListener('removed', function gone() { city.group.removeEventListener('removed', gone); for (const m of mine) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } lots.delete(city); });
  }
  for (const m of list) { const [ax, az] = m.userData.at as [number, number]; m.visible = Math.hypot(x - ax, z - az) < 520; if (m.material.uniforms.uFlat.value !== (retro ? 1 : 0)) setLotNeonLook(m, retro); }
}
