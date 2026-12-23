// The OC Vespera's cabin as seen from outside (through the glass, and with a door up): the old-school room of the
// brief's cockpit table in its low version. Ivory seats piped in oxblood, a walnut dash with cream dials and their
// needles at rest, a thin wood rim on three drilled spokes, switches, knobs, a gated lever with the ruby knob: the
// driver's own cockpit (preview/cockpit-vespera.ts), part for part, in its low version. The seats
// and the wheel stand where the shared driver's frame has them (preview/spec.ts), so the driver's hands meet the rim.
import * as T from 'three';
import { Kit, latheGeo, mat, tubeGeo, clamp, type V3 } from '../preview/car-kit';
import { WHEEL_AT, WHEEL_TILT } from '../preview/spec';
import { facing, gridGeo, moved, two, type Pt } from './surf';
import { DASH, dialAngle, PRINT, tone, type Cell } from './vespera-mats';
import { bodySide, canY, pipe, rbox, SIDES, v, type Shell } from './vespera-body';

const lin = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
const c = (k: Kit, cell: Cell, g: T.BufferGeometry | null, m?: T.Matrix4 | null) => tone(k, cell, g, m);
const SX = 0.37;

function seat(k: Kit, x: number, high: boolean) {
  // the profile of the middle: cushion front to the hip, up the back, over the headrest (y, z)
  const mid: [number, number][] = [[.3, -.24], [.352, -.225], [.372, -.16], [.352, -.02], [.332, .1], [.338, .19], [.4, .262], [.52, .312], [.66, .36], [.78, .4], [.87, .428], [.925, .444], [.975, .446], [1.03, .458], [1.06, .478]];
  const wid = [.2, .225, .235, .24, .235, .225, .228, .24, .243, .232, .2, .145, .122, .115, .085];
  const nu = high ? 34 : 14, nv = high ? 20 : 8;
  const at = (t: number): [number, number, number] => { const s = t * (mid.length - 1), i = Math.min(mid.length - 2, Math.floor(s)), f = s - i, g = f * f * (3 - 2 * f) * 0.5 + f * 0.5; return [mid[i][0] + (mid[i + 1][0] - mid[i][0]) * g, mid[i][1] + (mid[i + 1][1] - mid[i][1]) * g, wid[i] + (wid[i + 1] - wid[i]) * g]; };
  const rows = lin(nu).map((t) => {
    const [y, z, w] = at(t), a = at(Math.max(0, t - 0.02)), b = at(Math.min(1, t + 0.02)), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ny = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l;
    const bol = 0.075 * clamp(1 - Math.abs(t - 0.44) / 0.42, 0, 1) ** 0.5 + 0.012;
    return lin(nv).map((q) => {
      const u = 2 * q - 1, e = Math.abs(u), up = bol * Math.pow(clamp((e - 0.42) / 0.4, 0, 1), 1.6) * (1 - Math.pow(clamp((e - 0.82) / 0.18, 0, 1), 2) * 1.15);
      // shallow upholstery channels across the middle panel
      const flute = high && e < 0.42 && t > 0.1 && t < 0.72 ? 0.004 * Math.abs(Math.sin(t * Math.PI * 15)) : 0;
      return v(x + u * w, y + ny * (up + flute), z + nz * (up + flute));
    });
  });
  c(k, 'ivory', facing(gridGeo(rows), v(0, 1, -1)));
  // the shell behind it, carbon-dark, with its rolled edge
  const back = rows.slice(Math.floor(nu * 0.3)).map((r) => r.map((p, j) => { const e = Math.abs(2 * j / nv - 1); return v(x + (p.x - x) * 1.03, p.y, p.z + 0.045 + 0.05 * (1 - e * e)); }));
  c(k, 'graphite', facing(gridGeo(back), v(0, 0, 1)));
  const edge = (j: number) => rows.map((r) => r[j].clone());
  for (const j of [0, nv]) c(k, 'oxblood', tubeGeo(edge(j), () => 0.007, high ? 6 : 4));
  if (high) for (const q of [0.29, 0.71]) c(k, 'oxblood', tubeGeo(edge(Math.round(nv * q)).slice(4, nu - 6).map((p) => p.clone().add(v(0, 0.002, -0.003))), () => 0.0028, 5));
  c(k, 'oxDark', rbox(0.44, 0.13, 0.46, 0.04), mat(x, 0.22, 0.02));
  // the harness slots' champagne surrounds, a runner each side
  for (const s of SIDES) { c(k, 'champagne', rbox(0.045, 0.014, 0.012, 0.005, 1), mat(x + s * 0.058, 0.885, 0.421, -0.4)); c(k, 'champDark', rbox(0.02, 0.03, 0.5, 0.006, 1), mat(x + s * 0.2, 0.15, 0.02)); }
}
function print(k: Kit, which: keyof typeof PRINT, r: number, m: T.Matrix4, segs: number) {
  const g = new T.CircleGeometry(r, segs), uv = g.attributes.uv as T.BufferAttribute, [u0, v0, u1, v1] = PRINT[which];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + (u1 - u0) * uv.getX(i), v1 - (v1 - v0) * uv.getY(i));
  k.add('print', g, m);
}
function gauge(k: Kit, which: 'speed' | 'revs' | 'fuel' | 'oil' | 'heat' | 'clock', x: number, y: number, z: number, r: number, tilt: number, high: boolean, reads = 0) {
  const m = mat(x, y, z, tilt), n = high ? 28 : 12;
  print(k, which, r, m, n);
  c(k, 'chrome', latheGeo([[r * 0.98, 0.001], [r * 1.02, 0.01], [r * 1.12, 0.009], [r * 1.16, 0.002], [r * 1.17, -0.01]], n, 'z', { flip: true }), m);
  const nd = rbox(r * 1.0, r * 0.06, 0.002, 0.0008, 1); nd.translate(r * 0.32, 0, 0.006); nd.rotateZ(-dialAngle(which, reads));
  c(k, which === 'clock' ? 'black' : 'needle', nd, m); c(k, 'black', new T.CylinderGeometry(r * 0.09, r * 0.1, 0.008, high ? 14 : 6).rotateX(Math.PI / 2).translate(0, 0, 0.005), m);
}
/** the steering wheel in its own frame (its hub at the origin, its face toward the driver) */
export function wheel(k: Kit, high: boolean, m: T.Matrix4) {
  const n = high ? 48 : 24;
  c(k, 'walnut', new T.TorusGeometry(0.178, 0.0135, high ? 10 : 5, n), m);
  c(k, 'champagne', new T.TorusGeometry(0.178, 0.0142, high ? 6 : 4, n).scale(1, 1, 0.13), m);
  for (const a of [Math.PI * 1.5, 0, Math.PI]) {
    const sh = new T.Shape(); sh.moveTo(0.03, -0.016); sh.lineTo(0.17, -0.0105); sh.lineTo(0.17, 0.0105); sh.lineTo(0.03, 0.016); sh.closePath();
    if (high) for (const [x, r] of [[.068, .0075], [.094, .0066], [.117, .0057], [.137, .0048]]) { const h = new T.Path(); h.absarc(x, 0, r, 0, Math.PI * 2, true); sh.holes.push(h); }
    c(k, 'steel', new T.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -0.006).rotateZ(a), m);
  }
  c(k, 'champDark', latheGeo([[.0415, -.0085], [.0415, -.001], [.031, .0014]], high ? 36 : 12, 'z', { flip: false }), m); c(k, 'chrome', latheGeo([[.0308, .0008], [.0305, .008], [.0248, .0088]], high ? 36 : 12, 'z', { flip: false }), m);
  if (high) print(k, 'horn', 0.0245, m.clone().multiply(mat(0, 0, 0.0092)), 28); else c(k, 'cream', new T.CircleGeometry(0.0245, 12), m.clone().multiply(mat(0, 0, 0.0092)));
  c(k, 'graphite', new T.CylinderGeometry(0.03, 0.045, 0.2, high ? 18 : 8).rotateX(Math.PI / 2).translate(0, 0, -0.11), m);
}
export const WHEEL = () => mat(WHEEL_AT.x, WHEEL_AT.y, WHEEL_AT.z, WHEEL_TILT);

export function buildCabin(k: Kit, high: boolean) {
  for (const s of SIDES) seat(k, s * SX, high);
  // the tub: floor, tunnel, sills, the bulkhead behind the seats, the scuttle in front, all closed
  c(k, 'floor', new T.BoxGeometry(1.7, 0.02, 1.7), mat(0, 0.14, -0.2));
  c(k, 'oxDark', rbox(1.36, 0.6, 0.06, 0.02), mat(0, 0.42, 0.68, 0.14)); c(k, 'matt', new T.BoxGeometry(1.5, 0.5, 0.04), mat(0, 0.38, -1.02));
  // (the bulkhead's top follows the glass, so it never stands through it)
  {
    const z = 0.69, rows = lin(high ? 20 : 8).map((t) => { const x = (2 * t - 1) * 0.6; return [v(x, 0.6, z), v(x, Math.max(0.61, canY(x, z) - 0.05), z)]; });
    c(k, 'oxDark', two(gridGeo(rows)));
  }
  for (const s of SIDES) {
    c(k, 'oxblood', rbox(0.13, 0.16, 1.34, 0.045), mat(s * 0.765, 0.2, -0.16));
    c(k, 'champagne', rbox(0.055, 0.005, 0.72, 0.002, 1), mat(s * 0.79, 0.283, -0.16));
    c(k, 'floor', rbox(0.38, 0.012, 0.62, 0.005, 1), mat(s * SX, 0.158, -0.55));
    c(k, 'oxblood', pipe([[s * .19, .168, -.85], [s * .19, .168, -.25], [s * .55, .168, -.25], [s * .55, .168, -.85]], 0.005, high ? 30 : 10, 5));
    // the footwell's side, ahead of the door
    c(k, 'oxDark', new T.BoxGeometry(0.02, 0.5, 0.24), mat(s * 0.73, 0.4, -0.92));
  }
  // the dash: an oxblood roll from door to door, dipping between two cowls, over a walnut face with a champagne line
  const nx = high ? 36 : 18, prof = high ? 12 : 6, W = 0.7;
  const cowl = (x: number) => 0.045 * Math.exp(-(((x + SX) / 0.21) ** 4)) + 0.018 * Math.exp(-(((x - SX) / 0.25) ** 4)), top = (x: number) => 0.775 + cowl(x) - 0.03 * Math.abs(x / W) ** 3;
  const roll = lin(nx).map((t) => { const x = (2 * t - 1) * W, y = top(x), z = -0.6 + 0.05 * (x / W) ** 2; return lin(prof).map((q) => { const a = -0.35 + 2.5 * q; return v(x, y - 0.055 + 0.055 * Math.sin(Math.PI - a), z - 0.07 + 0.075 * Math.cos(a) - 0.22 * Math.max(0, q - 0.6)); }); });
  // (kept under the glass)
  for (const r of roll) for (const p of r) p.y = Math.min(p.y, Math.max(0.62, canY(p.x, p.z) - 0.02));
  c(k, 'oxblood', two(gridGeo(roll)));
  // the scuttle: from the dash's front edge forward under the windscreen to the cowl, and down, so nothing shows behind it
  const shelf = roll.filter((_r, i) => i % 2 === 0).map((r) => { const p = r[prof]; return [p.clone(), v(p.x * 0.96, Math.min(p.y - 0.01, 0.69), -0.93), v(p.x * 0.93, 0.6, -1.07), v(p.x * 0.93, 0.36, -1.02)]; });
  c(k, 'matt', two(gridGeo(shelf)));
  // the demister: champagne slats across it
  const on = (r: V3[], q: number, y: number): Pt => { const a = r[0], b = r[1]; return [a.x + (b.x - a.x) * q, a.y + (b.y - a.y) * q + y, a.z + (b.z - a.z) * q]; }, m = shelf.length >> 3;
  for (const q of high ? [0.42, 0.52, 0.62] : [0.52]) c(k, 'champDark', pipe(shelf.slice(m, shelf.length - m).map((r) => on(r, q, 0.004)), 0.0035, high ? 14 : 8, 4));
  const faceY = (x: number) => top(x) - 0.066, DEEP = 0.17;
  c(k, 'walnut', facing(gridGeo(lin(nx).map((t) => { const x = (2 * t - 1) * W, z = -0.6 + 0.05 * (x / W) ** 2; return [v(x, faceY(x) + 0.012, z - 0.004), v(x, faceY(x) - 0.08, z + 0.012), v(x, faceY(x) - DEEP, z + 0.03)]; })), v(0, 0, 1)));
  c(k, 'chrome', tubeGeo(lin(nx).map((t) => { const x = (2 * t - 1) * W; return v(x, faceY(x) - DEEP - 0.001, -0.566 + 0.05 * (x / W) ** 2); }), () => 0.0045, high ? 6 : 4));
  c(k, 'oxblood', facing(gridGeo(lin(nx).map((t) => { const x = (2 * t - 1) * W, z = -0.6 + 0.05 * (x / W) ** 2; return lin(5).map((q) => v(x, faceY(x) - DEEP - 0.002 - 0.12 * q, z + 0.032 - 0.16 * q * q)); })), v(0, 0, 1)));
  // the driver's own dash (preview/cockpit-vespera.ts, vespera-mats DASH) in its low version: every part where he has it,
  // a hand lower and nearer, as this body's own low scuttle puts it
  const tilt = -0.2, LOW = -0.034, zf = (y: number) => -0.6 + (0.735 - y) * 0.2 + 0.012;
  const g = (w: 'speed' | 'revs' | 'fuel' | 'oil' | 'heat' | 'clock', reads = 0, r?: number) => gauge(k, w, DASH[w][0], DASH[w][1] + LOW, zf(DASH[w][1] + LOW), r ?? DASH[w][2], tilt, high, reads);
  g('revs', 0.09); g('speed'); g('oil', 0.24, 0.02); g('fuel'); g('heat'); g('clock', 0.17);
  // six switches in a row under the wheel's spokes, the radio's lit scale, its knobs and the heater's
  DASH.switches.forEach((x, i) => { const y = DASH.switchY + LOW + 0.022, z = zf(y); c(k, 'chrome', new T.CylinderGeometry(0.0075, 0.0085, 0.006, high ? 14 : 6).rotateX(Math.PI / 2), mat(x, y, z)); c(k, 'chrome', new T.CylinderGeometry(0.0034, 0.0022, 0.024, high ? 10 : 5), mat(x, y + (i > 2 ? 0.006 : -0.006), z + 0.012, i > 2 ? 1.1 : 2.0)); });
  { const [x, y0] = DASH.radio, y = y0 + LOW - 0.008, z = zf(y); c(k, 'chrome', rbox(0.168, 0.05, 0.012, 0.005, 1), mat(x, y, z, tilt)); c(k, 'cream', rbox(0.15, 0.034, 0.004, 0.0015, 1), mat(x, y, z + 0.0065, tilt)); c(k, 'needle', rbox(0.0025, 0.034, 0.002, 0.0008, 1), mat(x - 0.01, y, z + 0.0095, tilt));
    for (const dx of [-0.061, 0.061, 0.148, 0.19, 0.232]) c(k, 'champagne', latheGeo([[.0001, .017], [.0115, .0165], [.0128, .013], [.0128, 0]].reverse() as [number, number][], high ? 20 : 8, 'z', { flip: false }), mat(x + dx, 0.744 + LOW - 0.012, zf(0.7), tilt)); }
  for (const s of SIDES) for (const x of [0.6]) { const m = mat(s * x, 0.7, -0.566, -0.1); c(k, 'champagne', new T.TorusGeometry(0.036, 0.005, high ? 8 : 4, high ? 30 : 12), m); c(k, 'matt', new T.CircleGeometry(0.034, high ? 24 : 10), m); for (const a of [0, 1, 2]) c(k, 'champDark', rbox(0.064, 0.004, 0.012, 0.0015, 1), m.clone().multiply(mat(0, (a - 1) * 0.016, 0.003, 0.4))); }
  // the console: a carbon-dark spine edged in champagne, the gate, the lever and its faceted ruby, two knurled knobs
  c(k, 'graphite', two(gridGeo(lin(high ? 20 : 8).map((t) => { const z = -0.62 + 0.95 * t, y = 0.56 - 0.15 * Math.sin(Math.PI * 0.5 * Math.min(1, t * 1.6)), w = 0.085 + 0.012 * t; return [v(-w - 0.02, 0.16, z), v(-w, y - 0.012, z), v(-w * 0.82, y, z), v(w * 0.82, y, z), v(w, y - 0.012, z), v(w + 0.02, 0.16, z)]; }))));
  for (const s of SIDES) c(k, 'champagne', pipe(lin(8).map((t) => [s * (0.086 + 0.012 * t), 0.553 - 0.15 * Math.sin(Math.PI * 0.5 * Math.min(1, t * 1.6)), -0.6 + 0.92 * t] as Pt), 0.004, high ? 24 : 10, 5));
  { const [x, y, z] = DASH.gate, gm = mat(x + 0.02, y - 0.03, z + 0.03, 0.42), on2 = (a: T.Matrix4) => gm.clone().multiply(a);
    c(k, 'oxblood', rbox(0.1, 0.1, 0.094, 0.012, 1), on2(mat(0, -0.052, 0))); c(k, 'chrome', rbox(0.084, 0.005, 0.076, 0.002, 1), gm);
    for (const q of [-1.5, -0.5, 0.5, 1.5]) c(k, 'matt', rbox(0.007, 0.002, 0.046, 0.0006, 1), on2(mat(q * 0.0165, 0.0022, 0))); c(k, 'matt', rbox(0.057, 0.002, 0.007, 0.0006, 1), on2(mat(0, 0.0023, 0)));
    c(k, 'chrome', new T.CylinderGeometry(0.004, 0.0052, 0.1, high ? 12 : 6), on2(mat(0, 0.05, 0))); c(k, 'ruby', new T.SphereGeometry(0.0172, high ? 20 : 10, high ? 14 : 7), on2(mat(0, 0.112, 0))); c(k, 'champagne', new T.TorusGeometry(0.0085, 0.0026, 6, high ? 18 : 8).rotateX(Math.PI / 2), on2(mat(0, 0.0955, 0))); }
  for (const z of [0.03, 0.09]) c(k, 'champagne', latheGeo([[.0001, .02], [.016, .0195], [.0185, .016], [.019, 0]], high ? 24 : 8, 'y', { flip: true }), mat(0, 0.414, z));
  c(k, 'ivory', rbox(0.17, 0.07, 0.26, 0.03), mat(0, 0.42, 0.28));
  // the driver's pedals
  for (const [x, w] of [[-0.45, 0.05], [-0.33, 0.045]]) c(k, 'champDark', rbox(w, 0.1, 0.012, 0.005, 1), mat(x, 0.26, -0.83, -0.5));
}

/** the inside of a door: its card follows the panel, with an armrest, a walnut cap, the pull and a stitched line */
export function doorCard(s: -1 | 1, sh: Shell, high: boolean) {
  const k = sh.leaf[s], p = sh.panel[s];
  if (!p) return;
  const inn = (y: number) => 0.055 + 0.015 * clamp((y - 0.3) / 0.3, 0, 1);
  const card = moved(p, (q: V3) => v(-s * inn(q.y), q.y < 0.3 ? 0.006 : 0, 0));
  if (card) c(k, 'oxblood', facing(card, v(-s, 0, 0)));
  const x = (z: number, y: number, o = 0) => s * (bodySide(z, y, high) - inn(y) - 0.004 - o), n = high ? 26 : 10;
  const line = (pts: [number, number][], o: number): V3[] => { const path = pipePts(pts, n); return path.map(([z, y]) => v(x(z, y, o), y, z)); };
  c(k, 'ivory', tubeGeo(line([[-.6, .46], [-.35, .475], [-.05, .49], [.25, .5], [.36, .5]], 0.012), (i) => 0.022 + 0.012 * Math.sin(Math.PI * i / n), high ? 12 : 6, { rb: (i) => 0.012 + 0.022 * Math.sin(Math.PI * i / n), up: v(0, 1, 0) }));
  c(k, 'walnut', tubeGeo(line([[-.68, .69], [-.3, .68], [.1, .69], [.42, .71]], 0.0), () => 0.026, high ? 10 : 5, { rb: () => 0.007, up: v(0, 1, 0) }));
  c(k, 'champagne', tubeGeo(line([[-.68, .655], [-.3, .645], [.1, .655], [.42, .675]], 0.004), () => 0.004, high ? 6 : 4));
  c(k, 'chrome', tubeGeo(line([[-.42, .555], [-.36, .575], [-.28, .578], [-.22, .56]], 0.026), () => 0.0055, high ? 8 : 5));
  c(k, 'champagne', tubeGeo(line([[-.6, .3], [-.3, .29], [.1, .3], [.3, .32]], 0.002), () => 0.003, high ? 5 : 4));
}
function pipePts(pts: [number, number][], n: number): [number, number][] {
  const g = new T.CatmullRomCurve3(pts.map(([z, y]) => new T.Vector3(z, y, 0))).getPoints(n);
  return g.map((p) => [p.x, p.y]);
}
