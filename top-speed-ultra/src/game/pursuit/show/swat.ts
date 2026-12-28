// The SWAT wall as you see it (owner, 2026-12-27; its rules are ../Wall.ts): a line of steel barriers with amber chevrons that run to
// the right, a team in dark gear behind it with helmets and shields, two armoured trucks at an angle behind them, more barriers
// down its right side, and over it a lit board on a mast, "SWAT" and an arrow to the right: it never gets smaller on screen than a
// fingertip, so it is the thing you read from the call on. Cones and flares lead over to it through the lane it shuts, from three
// seconds before it. Red and blue from the moment it is in sight; when it is called its white lamps come on. The team turn their
// heads (and a little of their shields) after you, and brace as you come close. Nobody carries a firearm. Our own marks only:
// "SWAT" and "OC", drawn in the shader as plain strokes, so no texture.
// Drive into it (../wreck.ts) and the barrier gives where you hit it, its chevrons go dark there, and sparks, dust and pieces fly.
//
// Two models of it: the plain one, for Retro and for Low (further off without its finest parts), and a finer one for the other
// looks, made the first time one of them draws it (in a run's first frames).
// Draw calls: the whole wall 1, only near one; its cones, fire, light and board are sprites of the ground show's own (groundFx.ts).
// Model frame as the traffic's: -z the way you drive, +x right, y up, the origin on the road in the middle of the box of ../Wall.ts.
// Nothing is made while driving, not even a small list (tests/ground-show.mjs counts the bytes).

import * as THREE from 'three';
import { ORIGIN, type Path } from '../../world/Path';
import type { PlayerView } from '../../traffic/Traffic';
import { clamp } from '../../util';
import { CHASE } from '../table';
import type { SwatWall, Wall } from '../Wall';
import type { WallWreck } from '../wreck';
import { Build, BLACK, BLUE, DARK, EDGE, GLASS, RED, STEEL, WHITE } from './groundModels';
import { BOARD, BOARD_H, BOARD_Y, ROOF, CHIP, CONE, FADE_M, GLOW, LETTERS, POOL, SMOKE, SPARK } from './groundFx';
import type { GroundCtx, GroundShow } from './ground';

type RGB = readonly [number, number, number]; type V3 = readonly [number, number, number];
const S = CHASE.swat, HW = 2.875, F = S.long / 2;              // half its width (from the barrier on the left into the lane), half its length
const WALLS = S.see + 40, FINE = 130;                          // m within which it is drawn, and on Low its fine parts
// the way over to it: cones from the shoulder to its corner, flares through the lane it shuts, over so many s at your speed (within these m); m within which they are drawn
const CONES = 12, FLARES = 7, LEAD = 3, TAPER = [92, 340] as const, NEAR = 460;
// the board: m wide, its foot over the road, where it stands (its right edge over the wall's own); its least size on screen (CSS px), before the call and after
type Roof = { uH: { value: number }; uRoof: { value: THREE.Vector3 } };
const BOARD_W = 4.2, BOARD_Z = 7.9, BOARD_PX = [20, 34] as const;
const HULL: RGB = [0.075, 0.09, 0.115], HULL2: RGB = [0.05, 0.06, 0.078], GEAR: RGB = [0.035, 0.041, 0.055], VEST: RGB = [0.06, 0.072, 0.094], SHIELD: RGB = [0.15, 0.2, 0.26], HELMET: RGB = [0.085, 0.1, 0.13], VISOR: RGB = [0.22, 0.32, 0.42];
const AMBER: RGB = [1, 0.42, 0.02], LAMP: RGB = [0.9, 0.9, 0.82], SKIN: RGB = [0.36, 0.2, 0.13], YELLOW: RGB = [0.85, 0.5, 0.03], PLATE: RGB = [0.14, 0.155, 0.18];
// what a triangle is: 0 plain, 1 red light, 2 blue light, 3 white lamps, 4 chevrons (one behind the other), 5 throws your light back;
// the finer model's: 6 glass, 7 painted steel (worn and dusty), 8 a shield's window
const PLAIN = 0, LRED = 1, LBLUE = 2, LWHITE = 3, RUN = 4, BACK = 5, PANE = 6, PAINT = 7, CLEAR = 8;
/** where the trucks stand (x, z, yaw), and so their bars */
const TRUCKS: readonly V3[] = [[-0.08, 3.1, -0.6], [-0.08, -4.9, -0.6]], BAR_Y = 2.62, BAR_Z = -0.35;
/** the team: x, z, the way each looks (0: at you as you come); the front ones stand clear of what the barrier gives (WRECK.give) */
const TEAM: readonly V3[] = [[-2.15, 9.35, 0], [-1.08, 9.45, 0], [0, 9.35, 0], [1.06, 9.45, 0], [2.08, 9.3, 0.12], [1.75, 6.3, 0.5], [1.7, -1.2, 0.7], [0.4, -9.5, Math.PI]];
/** what turns after you: the axis (x, z), the way it looks, how much of the turn it makes; 0: nothing. For each of the team his legs, his body and his head; last, what of the board stands straight up on a slope as the lit board itself does (-1: its mast and its frame), and its panel, which grows with it too */
const FIGS: readonly (readonly number[])[] = [[0, 0, 0, 0], ...TEAM.flatMap(([x, z, look]) => [[x, z, look, 0.001], [x, z, look, 0.3], [x, z, look, 1]]), [0, 0, 0, -1], [0, 0, 0, 0]], LEGS = 1, BODY = 2, HEAD = 3, UPRIGHT = FIGS.length - 2, PANEL = FIGS.length - 1;
const PARTS = 9;                                               // (kinds of triangle: with which of FIGS it is one number, the colour's fourth)

// the same small builder, put down anywhere and turned; what turns after you carries its own axis with it
class Stage extends Build {
  private f: number[] = []; private w: number[] = []; private d: boolean[] = []; private r: (readonly number[] | null)[] = [];
  fine = false;                                                // what comes now is too small to see from far off: left out there on Low
  private ox = 0; private oz = 0; private cs = 1; private sn = 0;
  fig = 0;                                                     // what comes now turns after you (FIGS)
  round: V3 | null = null;                                     // what comes now is round about this place (its own frame): lit as a ball
  put(x: number, z: number, yaw: number) { this.ox = x; this.oz = z; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw); }
  private at(p: readonly number[]) { return [this.ox + p[0] * this.cs + p[2] * this.sn, p[1], this.oz - p[0] * this.sn + p[2] * this.cs]; }
  override tri(a: readonly number[], b: readonly number[], d: readonly number[], col: RGB) {
    super.tri(this.at(a), this.at(b), this.at(d), col); this.d.push(this.fine); this.r.push(this.round && this.at(this.round));
    for (let i = 0; i < 3; i++) { this.f.push(this.fig); this.w.push(-9, 0); }
  }
  /** a face with a word on it: `from`, `to`: the letters at its left and right edge (0 to 4 is SWAT, 10 to 12 OC), `lo`, `hi`: its lower and upper edge in letter heights */
  word(a: V3, b: V3, c: V3, d: V3, col: RGB, from: number, to: number, lo: number, hi: number) {
    this.quad(a, b, c, d, col);
    this.w.splice(-12, 12, from, lo, to, lo, to, hi, from, lo, to, hi, from, hi);
  }
  /** a four-sided limb from a to b */
  limb(a: V3, b: V3, r: number, col: RGB) {
    const o = [[-r, -r], [r, -r], [r, r], [-r, r]] as const;
    for (let i = 0; i < 4; i++) { const [x, y] = o[i], [X, Y] = o[(i + 1) % 4]; this.quad([a[0] + x, a[1] + y, a[2]], [a[0] + X, a[1] + Y, a[2]], [b[0] + X, b[1] + Y, b[2]], [b[0] + x, b[1] + y, b[2]], col); }
  }
  /** a pole or a limb of `n` sides from a to b, `r` thick at a, `q` at b */
  tube(a: V3, b: V3, r: number, q: number, col: RGB, n = 4) {
    const z = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), x = new THREE.Vector3(Math.abs(z.y) > 0.8 ? 1 : 0, Math.abs(z.y) > 0.8 ? 0 : 1, 0).cross(z).normalize(), y = z.clone().cross(x);
    const at = (p: V3, k: number, o: number) => { const u = ((k + 0.5) / n) * 2 * Math.PI, c = Math.cos(u) * o, e = Math.sin(u) * o; return [p[0] + x.x * c + y.x * e, p[1] + x.y * c + y.y * e, p[2] + x.z * c + y.z * e]; };
    for (let k = 0; k < n; k++) this.quad(at(a, k, r), at(a, k + 1, r), at(b, k + 1, q), at(b, k, q), col);
  }
  /** 24 bytes a corner, each corner once: what it is and what it turns with stand in its colour's fourth number. The fine parts last, so that the first `coarse` of the index are the wall without them */
  built() {
    const g = this.done('aPart'), n = g.getAttribute('position').count, P = g.getAttribute('position').array, N = g.getAttribute('normal').array, C = g.getAttribute('color').array, K = g.getAttribute('aPart').array, f = this.f, w = this.w;
    const norm = new Int8Array(n * 4), col = new Uint8Array(n * 4), seen = new Map<string, number>(), from: number[] = [], index: number[] = [];
    for (let i = 0; i < n; i++) {
      let x = N[i * 3], y = N[i * 3 + 1], z = N[i * 3 + 2]; const c = this.r[Math.floor(i / 3)];
      if (c) { x = P[i * 3] - c[0]; y = P[i * 3 + 1] - c[1]; z = P[i * 3 + 2] - c[2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l; }
      norm[i * 4] = Math.round(x * 127); norm[i * 4 + 1] = Math.round(y * 127); norm[i * 4 + 2] = Math.round(z * 127);
      for (let j = 0; j < 3; j++) col[i * 4 + j] = Math.round(Math.min(1, C[i * 3 + j]) * 255); col[i * 4 + 3] = f[i] * PARTS + K[i];
    }
    const rank = (t: number) => (!this.d[t] ? 0 : f[t * 3] > 0 ? 1 : 2), order = [...this.d.keys()].sort((a, b) => rank(a) - rank(b));      // (of the fine ones the team's first: looking back at them)
    for (const t of order) for (let i = t * 3; i < t * 3 + 3; i++) {
      const key = `${P[i * 3].toFixed(3)},${P[i * 3 + 1].toFixed(3)},${P[i * 3 + 2].toFixed(3)},${norm.subarray(i * 4, i * 4 + 3).join()},${col.subarray(i * 4, i * 4 + 4).join()},${w[i * 2]},${w[i * 2 + 1]}`;
      let k = seen.get(key); if (k === undefined) { k = from.length; seen.set(key, k); from.push(i); } index.push(k);
    }
    const o = new THREE.BufferGeometry(), pick = <T extends Float32Array | Int8Array | Uint8Array | Uint16Array>(to: T, a: ArrayLike<number>, m: number) => { from.forEach((i, k) => { for (let j = 0; j < m; j++) to[k * m + j] = a[i * m + j]; }); return to; }, c = from.length;
    o.setAttribute('position', new THREE.BufferAttribute(pick(new Float32Array(c * 3), P, 3), 3));
    o.setAttribute('normal', new THREE.BufferAttribute(pick(new Int8Array(c * 4), norm, 4), 4, true));
    o.setAttribute('color', new THREE.BufferAttribute(pick(new Uint8Array(c * 4), col, 4), 4, true));
    o.setAttribute('aWord', new THREE.Float16BufferAttribute(pick(new Uint16Array(c * 2), w.map(THREE.DataUtils.toHalfFloat), 2), 2));
    o.setIndex(new THREE.BufferAttribute(new Uint16Array(index), 1));
    o.userData.coarse = order.filter((t) => !rank(t)).length * 3; o.userData.team = order.filter((t) => rank(t) < 2).length * 3; g.dispose();
    return o;
  }
}

// one of the team, facing -z: boots to helmet 1.91 m, a shield held before him
function officer(b: Stage, x: number, z: number, look: number, i: number) {
  const m = i % 2 ? 1 : -1, F0 = i * 3;
  b.put(x, z, look + Math.PI); b.fig = F0 + LEGS;
  b.fine = true; for (const s of [-1, 1]) { const f = s * m * 0.1; b.box(s * 0.15 - 0.1, s * 0.15 + 0.1, 0, 0.92, f - 0.13, f + 0.13, GEAR, 0.012, 0.02); } b.fine = false;      // (his legs: behind the barrier and his shield)
  b.fig = F0 + BODY;
  b.fine = true; b.box(-0.28, 0.28, 0.82, 1.47, -0.2, 0.21, VEST, 0.05, 0.035);
  b.word([0.21, 1.17, 0.235], [-0.21, 1.17, 0.235], [-0.21, 1.36, 0.225], [0.21, 1.36, 0.225], BLACK, 4.15, -0.15, -0.12, 1.12);     // (his back)
  for (const s of [-1, 1]) b.limb([s * 0.33, 1.36, 0.02], [s * 0.24, 1.16, -0.44], 0.075, GEAR);
  b.fine = false;
  // the shield, up to his chest: a pale rim, the word across it
  const zf = -0.52, zb = -0.47, w = 0.36, y0 = 0.42, y1 = 1.5, q = (e: number, f: number, col: RGB) => b.quad([w, e, zf], [-w, e, zf], [-w, f, zf], [w, f, zf], col);
  q(y0, 0.95, SHIELD); b.word([w, 0.95, zf], [-w, 0.95, zf], [-w, 1.4, zf], [w, 1.4, zf], SHIELD, -0.3, 4.3, -0.28, 1.28); q(1.4, y1, WHITE);
  b.fine = true; b.quad([-w, y0, zb], [w, y0, zb], [w, y1, zb], [-w, y1, zb], DARK);
  for (const s of [-1, 1]) b.quad([s * w, y0, zf], [s * w, y0, zb], [s * w, y1, zb], [s * w, y1, zf], WHITE); b.quad([-w, y1, zf], [w, y1, zf], [w, y1, zb], [-w, y1, zb], WHITE); b.fine = false;
  b.fig = F0 + HEAD;
  // (a head from far off: a block)
  b.quad([0.17, 1.5, -0.1], [-0.17, 1.5, -0.1], [-0.12, 1.88, -0.06], [0.12, 1.88, -0.06], HELMET);
  b.fine = true; b.round = [0, 1.67, 0]; b.lathe([[0.11, 1.46, GEAR], [0.185, 1.61, HELMET], [0.165, 1.79, HELMET], [0, 1.91, HELMET]], 6); b.round = null;
  b.mark = BACK; for (const s of [-1, 1]) b.quad([s * 0.17, 1.54, -0.11], [0, 1.52, -0.215], [0, 1.72, -0.215], [s * 0.165, 1.72, -0.12], VISOR); b.mark = PLAIN; b.fine = false;
  b.fig = 0;
}

// an armoured truck, 6 m long: a flat-sided hull, a cab with a slot of glass, a bar over it, "SWAT" down both sides and on its doors
function truck(b: Stage, x: number, z: number, yaw: number) {
  b.put(x, z, yaw);
  const L = 3, W = 1.15, T = 0.98, sill = 0.5, belt = 1.34, roof = 2.44, c0 = -1.35, c1 = -0.8;       // T: half the roof's width; c0, c1: the foot and head of its windscreen
  for (const s of [-1, 1]) {
    const q = (a: V3, c: V3, d: V3, e: V3, col: RGB) => (s > 0 ? b.quad(a, c, d, e, col) : b.quad(e, d, c, a, col));
    q([s * W, sill, L], [s * W, sill, -L + 0.2], [s * W, belt - 0.12, -L + 0.2], [s * W, belt, L], HULL2);                       // the flank
    q([s * W, belt, 0.02], [s * W, belt - 0.05, c0], [s * T, roof - 0.12, c1], [s * T, roof - 0.12, 0.02], HULL);                 // the cab's side, its window
    q([s * (W - 0.03), 1.62, -0.1], [s * (W - 0.03), 1.62, -1.02], [s * (T + 0.04), 2.14, -0.76], [s * (T + 0.04), 2.14, -0.1], GLASS);
    const A: V3 = [s * W, belt, s > 0 ? L : 0.02], B: V3 = [s * W, belt, s > 0 ? 0.02 : L], C: V3 = [s * T, roof - 0.12, s > 0 ? 0.02 : L], D: V3 = [s * T, roof - 0.12, s > 0 ? L : 0.02];
    b.word(A, B, C, D, HULL, -0.3, 4.3, -0.28, 1.28);                                                                             // the box's side
    q([s * T, roof - 0.12, L], [s * T, roof - 0.12, c1], [s * (T - 0.12), roof, c1 + 0.06], [s * (T - 0.12), roof, L - 0.06], STEEL);     // the roof's edge
    for (const a of [-1.95, 1.85]) {                                                                                             // its wheels: a face of eight sides, and the tread under the sill
      const r = 0.49, X = s * (W + 0.03), I = s * (W - 0.26), at = (k: number, o: number): V3 => [o, 0.49 + r * Math.cos(((k + 0.5) / 8) * 6.2832), a + r * Math.sin(((k + 0.5) / 8) * 6.2832)];
      for (let k = 1; k < 7; k++) b.tri(at(0, X), at(k, X), at(k + 1, X), DARK);
      b.fine = true; for (let k = 1; k < 6; k++) b.quad(at(k, X), at(k + 1, X), at(k + 1, I), at(k, I), BLACK);
      const h = (k: number): V3 => [s * (W + 0.04), 0.49 + 0.2 * Math.cos(k * 1.5708), a + 0.2 * Math.sin(k * 1.5708)]; b.quad(h(0), h(1), h(2), h(3), EDGE); b.fine = false;
    }
    b.mark = LWHITE; b.quad([s * 0.64, 0.9, -L + 0.17], [s * 1.02, 0.9, -L + 0.17], [s * 1.02, 1.12, -L + 0.17], [s * 0.64, 1.12, -L + 0.17], LAMP);              // its headlamps, its tail lamps
    b.mark = LRED; b.quad([s * 0.86, 1.0, L + 0.03], [s * 1.08, 1.0, L + 0.03], [s * 1.08, 1.26, L + 0.03], [s * 0.86, 1.26, L + 0.03], RED); b.mark = PLAIN;
  }
  b.quad([-W, sill, -L + 0.2], [-W, belt - 0.12, -L + 0.2], [W, belt - 0.12, -L + 0.2], [W, sill, -L + 0.2], HULL2);              // the nose, the bonnet, the glass
  b.quad([-W, belt - 0.12, -L + 0.2], [-W, belt - 0.05, c0], [W, belt - 0.05, c0], [W, belt - 0.12, -L + 0.2], HULL);
  b.quad([-W, belt - 0.05, c0], [-T, roof - 0.12, c1], [T, roof - 0.12, c1], [W, belt - 0.05, c0], HULL);
  for (const s of [-1, 1]) b.quad([s * 0.06, 1.5, c0 + 0.02], [s * 0.06, 2.18, c1 - 0.09], [s * 0.9, 2.18, c1 - 0.09], [s * 0.98, 1.5, c0 + 0.02], GLASS);
  b.quad([-T + 0.12, roof, L - 0.06], [T - 0.12, roof, L - 0.06], [T - 0.12, roof, c1 + 0.06], [-T + 0.12, roof, c1 + 0.06], HULL2);
  b.quad([-W, sill, L], [W, sill, L], [W, belt, L], [-W, belt, L], HULL2);                                                       // the rear, its doors
  b.word([-W, belt, L], [W, belt, L], [T, roof - 0.12, L], [-T, roof - 0.12, L], HULL, -0.55, 4.55, -0.6, 1.6);
  b.fine = true; b.box(-0.8, 0.8, 0.42, 1.24, -L - 0.14, -L + 0.2, STEEL, 0.03, 0.05); b.box(-1.17, 1.17, 0.42, 0.66, L - 0.05, L + 0.16, STEEL, 0.02, 0.03);      // the ram, the rear bumper
  b.box(-0.42, 0.42, roof, roof + 0.14, 0.7, 1.55, STEEL, 0.06, 0.06); b.fine = false;                                                           // the hatch
  b.mark = LRED; b.box(-0.86, -0.03, roof, BAR_Y + 0.08, BAR_Z - 0.18, BAR_Z + 0.18, RED, 0.03, 0.03); b.mark = LBLUE; b.box(0.03, 0.86, roof, BAR_Y + 0.08, BAR_Z - 0.18, BAR_Z + 0.18, BLUE, 0.03, 0.03);      // the bar: red on its left, blue on its right
  b.mark = LWHITE; for (const s of [-0.68, -0.23, 0.23, 0.68]) b.quad([s - 0.17, roof - 0.1, c1 - 0.03], [s + 0.17, roof - 0.1, c1 - 0.03], [s + 0.17, roof + 0.1, c1 - 0.03], [s - 0.17, roof + 0.1, c1 - 0.03], LAMP); b.mark = PLAIN;       // the lamps over the glass
}

/** the whole of it, 22 m long, as Retro and Low draw it */
export function wallGeometry() {
  const b = new Stage(), H = 0.88, n = 6, l = (2 * F) / n;
  // the front: a steel face with chevrons that run to the right, a white and red foot; in short lengths, so that it can give where it is hit
  for (let i = 0; i < n; i++) {
    const x0 = -HW + (i / n) * 2 * HW, x1 = x0 + (2 * HW) / n, z0 = F - 0.07, z1 = F - 0.42;
    b.quad([x0, 0, z0], [x1, 0, z0], [x1, H, z0 - 0.06], [x0, H, z0 - 0.06], STEEL); b.quad([x0, H, z0 - 0.06], [x1, H, z0 - 0.06], [x1, H, z1 + 0.06], [x0, H, z1 + 0.06], EDGE);
    b.fine = true; b.quad([x1, 0, z1], [x0, 0, z1], [x0, H, z1 + 0.06], [x1, H, z1 + 0.06], STEEL); b.fine = false;
  }
  b.fine = true; for (const s of [-1, 1]) b.quad([s * HW, 0, F - 0.07], [s * HW, 0, F - 0.42], [s * HW, H, F - 0.36], [s * HW, H, F - 0.13], STEEL); b.fine = false;
  b.mark = BACK; for (let i = 0; i < 8; i++) { const x = -HW + 0.03 + i * 0.7125; b.quad([x, 0.05, F - 0.02], [x + 0.68, 0.05, F - 0.02], [x + 0.68, 0.2, F - 0.02], [x, 0.2, F - 0.02], i % 2 ? WHITE : RED); }
  chevrons(b); side(b, H, n, l, false);
  b.quad([HW - 0.3, 0, -F], [-HW, 0, -F], [-HW, H, -F + 0.06], [HW - 0.3, H, -F + 0.06], STEEL); b.fine = true; b.box(-HW, HW - 0.3, 0, H, -F + 0.02, -F + 0.35, STEEL, 0.01, 0.06);
  b.word([1.6, 0.2, -F - 0.05], [-1.6, 0.2, -F - 0.05], [-1.6, 0.8, -F - 0.05], [1.6, 0.8, -F - 0.05], HULL, 9.4, 12.6, -0.35, 1.35); b.fine = false;
  for (const [x, z, yaw] of TRUCKS) truck(b, x, z, yaw);
  // the board's mast
  b.put(0, 0, 0); b.fig = UPRIGHT; const mx = HW - 1.6; b.quad([mx - 0.09, 0, BOARD_Z + 0.09], [mx + 0.09, 0, BOARD_Z + 0.09], [mx + 0.09, BOARD_Y, BOARD_Z + 0.02], [mx - 0.09, BOARD_Y, BOARD_Z + 0.02], EDGE);
  b.fine = true; b.tube([mx, 0, BOARD_Z], [mx, BOARD_Y, BOARD_Z], 0.11, 0.08, EDGE); b.fig = 0; b.box(mx - 0.75, mx + 0.75, 0.32, 0.86, BOARD_Z - 0.62, BOARD_Z + 0.5, YELLOW, 0.06, 0.08); b.fine = false;
  panel(b); TEAM.forEach(([x, z, look], i) => officer(b, x, z, look, i));
  return b.built();
}
// what stands behind the lit board (a sprite has no depth: Retro would ink the edges of whatever flies behind it across its letters)
function panel(b: Stage) {
  b.put(0, 0, 0); b.fig = PANEL; const z = BOARD_Z - 0.02, y = BOARD_Y + BOARD_W * BOARD_H; b.quad([HW - BOARD_W, BOARD_Y, z], [HW, BOARD_Y, z], [HW, y, z], [HW - BOARD_W, y, z], BLACK); b.fig = 0;
}
function chevrons(b: Stage) {
  b.mark = RUN;
  for (let i = 0; i < 5; i++) { const x = -2.45 + i * 1.02, z = F, y = 0.54, h = 0.29, t = 0.36; b.quad([x, y - h, z], [x + t, y - h, z], [x + t + 0.42, y, z], [x + 0.42, y, z], AMBER); b.quad([x + 0.42, y, z], [x + t + 0.42, y, z], [x + t, y + h, z], [x, y + h, z], AMBER); }
  b.mark = PLAIN;
}
// down its right side to its end
function side(b: Stage, H: number, n: number, l: number, rich: boolean) {
  const own = rich ? PAINT : PLAIN;
  for (let i = 0; i < n; i++) {
    const z1 = F - 0.42 - i * l * 0.98, z0 = z1 - l * 0.98 + 0.12, X = HW, I = HW - 0.3; b.mark = own;
    b.quad([X, 0, z1], [X, 0, z0], [X, 0.36, z0], [X, 0.36, z1], STEEL); b.mark = BACK; b.quad([X, 0.36, z1], [X, 0.36, z0], [X, 0.6, z0], [X, 0.6, z1], i % 2 ? WHITE : RED); b.mark = own;
    b.quad([X, 0.6, z1], [X, 0.6, z0], [X - 0.08, H, z0], [X - 0.08, H, z1], HULL); b.fine = true; b.quad([I, 0, z1], [I + 0.06, H, z1], [I + 0.06, H, z0], [I, 0, z0], HULL2); b.fine = false; b.quad([X - 0.08, H, z1], [X - 0.08, H, z0], [I + 0.06, H, z0], [I + 0.06, H, z1], EDGE);
    b.fine = true; b.quad([I, 0, z1], [X, 0, z1], [X - 0.08, H, z1], [I + 0.06, H, z1], HULL2); b.quad([X, 0, z0], [I, 0, z0], [I + 0.06, H, z0], [X - 0.08, H, z0], HULL2); b.fine = false;
    if (!rich) continue;
    // the posts that join them, a foot under each, a bolt at each end, an amber reflector on top
    b.box(I - 0.03, X + 0.035, 0, H + 0.07, z0 - 0.1, z0 - 0.02, PLATE, 0.03, 0.01); b.box(I - 0.12, X + 0.05, 0, 0.09, z1 - 0.62, z1 - 0.3, YELLOW, 0.03, 0.03); b.mark = PLAIN;
    for (const z of [z1 - 0.12, z0 + 0.12]) b.quad([X - 0.016, 0.68, z + 0.035], [X - 0.016, 0.68, z - 0.035], [X - 0.04, 0.75, z - 0.035], [X - 0.04, 0.75, z + 0.035], EDGE);
    b.mark = RUN; b.box(X - 0.24, X - 0.14, H, H + 0.09, (z0 + z1) / 2 - 0.05, (z0 + z1) / 2 + 0.05, AMBER, 0.015, 0.015); b.mark = PLAIN;
  }
}

// ================================================================================================ the finer one
// one of the team again, with knees, shoulders, arms that hold the shield, a visor that is glass, and a shield with a window he looks through
function trooper(b: Stage, x: number, z: number, look: number, i: number) {
  const m = i % 2 ? 1 : -1, F0 = i * 3;
  b.put(x, z, look + Math.PI); b.fig = F0 + LEGS;
  for (const s of [-1, 1]) {
    const f = s * m * 0.13, hip: V3 = [s * 0.11, 0.94, 0.02], knee: V3 = [s * 0.16, 0.52, f * 0.7 - 0.07], ankle: V3 = [s * 0.17, 0.1, f + 0.03];
    b.tube(hip, knee, 0.12, 0.09, GEAR); b.tube(knee, ankle, 0.09, 0.065, GEAR);
    b.box(s * 0.17 - 0.062, s * 0.17 + 0.062, 0, 0.12, f - 0.15, f + 0.12, BLACK, 0.012, 0.03); b.quad([s * 0.16 + 0.065, 0.45, knee[2] - 0.095], [s * 0.16 - 0.065, 0.45, knee[2] - 0.095], [s * 0.16 - 0.055, 0.6, knee[2] - 0.085], [s * 0.16 + 0.055, 0.6, knee[2] - 0.085], DARK);
  }
  b.fig = F0 + BODY;
  b.box(-0.2, 0.2, 0.86, 1.06, -0.15, 0.15, GEAR, 0, 0); b.box(-0.245, 0.245, 1.02, 1.48, -0.165, 0.185, VEST, 0.055, 0.03);
  b.box(-0.24, 0.24, 0.93, 1.0, -0.175, 0.175, BLACK, 0, 0); b.box(-0.18, 0.18, 1.0, 1.14, 0.18, 0.25, GEAR, 0.012, 0.012);      // (his belt, the pack on his back)
  b.word([0.2, 1.2, 0.2], [-0.2, 1.2, 0.2], [-0.18, 1.38, 0.19], [0.18, 1.38, 0.19], BLACK, 4.15, -0.15, -0.12, 1.12);
  for (const s of [-1, 1]) {
    const top: V3 = [s * 0.25, 1.42, 0], elbow: V3 = [s * 0.37, 1.13, -0.13], hand: V3 = [s * 0.17, 1.05, -0.42];
    b.round = [s * 0.27, 1.38, 0]; b.tube([s * 0.13, 1.47, 0], [s * 0.27, 1.45, 0], 0.07, 0.12, VEST); b.tube([s * 0.27, 1.45, 0], [s * 0.36, 1.32, -0.04], 0.12, 0.05, VEST); b.round = null;
    b.tube(top, elbow, 0.086, 0.068, GEAR); b.tube(elbow, hand, 0.068, 0.05, GEAR);
  }
  // the shield: bent round him in three faces, black, the word across it, a window at his eyes with a clear pane, a pale edge
  const X = [-0.36, -0.2, 0.2, 0.36], Z = [-0.44, -0.53, -0.53, -0.44], y0 = 0.34, y1 = 1.66, lo = 1.36, hi = 1.55, v = 0.155, face = (k: number, e: number, f: number, col: RGB) => b.quad([X[k + 1], e, Z[k + 1]], [X[k], e, Z[k]], [X[k], f, Z[k]], [X[k + 1], f, Z[k + 1]], col);
  b.mark = PAINT; face(0, y0, y1, DARK); face(2, y0, y1, DARK); face(1, y0, 0.97, DARK); b.mark = PLAIN;
  b.word([0.2, 0.97, -0.53], [-0.2, 0.97, -0.53], [-0.2, 1.27, -0.53], [0.2, 1.27, -0.53], DARK, -0.12, 4.12, -0.3, 1.3); face(1, 1.27, lo, DARK); face(1, hi, y1, DARK);
  for (const s of [-1, 1]) b.quad([s * 0.2, lo, -0.53], [s * v, lo, -0.53], [s * v, hi, -0.53], [s * 0.2, hi, -0.53], DARK);
  b.mark = CLEAR; b.quad([v, lo, -0.525], [-v, lo, -0.525], [-v, hi, -0.525], [v, hi, -0.525], VISOR); b.mark = PLAIN;
  for (const [e, f] of [[lo - 0.02, lo], [hi, hi + 0.02]]) b.quad([v + 0.02, e, -0.535], [-v - 0.02, e, -0.535], [-v - 0.02, f, -0.535], [v + 0.02, f, -0.535], EDGE);
  for (let k = 0; k < 3; k++) b.quad([X[k + 1], y1, Z[k + 1] - 0.004], [X[k], y1, Z[k] - 0.004], [X[k], y1 + 0.022, Z[k] + 0.012], [X[k + 1], y1 + 0.022, Z[k + 1] + 0.012], EDGE);
  for (const s of [-1, 1]) b.quad([s * 0.36, y0, -0.44], [s * 0.36, y0, -0.418], [s * 0.36, y1, -0.418], [s * 0.36, y1, -0.44], EDGE);
  // his head: a face in the shade, the visor over it, the helmet round
  b.fig = F0 + HEAD; b.tube([0, 1.44, 0.01], [0, 1.58, 0], 0.065, 0.06, GEAR);
  b.round = [0, 1.68, 0]; b.lathe([[0.09, 1.54, SKIN], [0.16, 1.62, HELMET], [0.178, 1.71, HELMET], [0.138, 1.85, HELMET], [0, 1.912, HELMET]], 8); b.round = null;
  b.mark = PANE; const V = (u: number, r: number, y: number): V3 => [Math.sin(u) * r, y, -Math.cos(u) * r];
  for (let k = 0; k < 4; k++) { const a = -1.15 + k * 0.575, c = a + 0.575; b.quad(V(c, 0.165, 1.55), V(a, 0.165, 1.55), V(a, 0.196, 1.73), V(c, 0.196, 1.73), BLACK); }
  b.mark = PLAIN; b.fig = 0;
}

// a truck again: the plain one's hull, its right side (the one you pass) with a door, vents, steps and real wheels, its rear with doors, a ladder and stripes
function carrier(b: Stage, x: number, z: number, yaw: number) {
  b.put(x, z, yaw);
  const L = 3, W = 1.15, T = 0.98, sill = 0.5, belt = 1.34, roof = 2.44, c0 = -1.35, c1 = -0.8, e = 0.012; b.mark = PAINT;
  for (const s of [-1, 1]) {
    const q = (a: V3, c: V3, d: V3, g: V3, col: RGB) => (s > 0 ? b.quad(a, c, d, g, col) : b.quad(g, d, c, a, col));
    // the flank, cut out over the wheels; the cab; the box
    for (const [a, c] of [[L, 2.52], [1.18, -1.28], [-2.62, -L + 0.2]]) q([s * W, sill, a], [s * W, sill, c], [s * W, belt - (c < -2 ? 0.12 : 0), c], [s * W, belt - (a < -2 ? 0.1 : 0), a], HULL2);
    for (const a of [-1.95, 1.85]) { const f = a > 0 ? 1.18 : -2.62, r = a > 0 ? 2.52 : -1.28; q([s * W, 1.08, r], [s * W, 1.08, f], [s * W, belt - (a < 0 ? 0.12 : 0), f], [s * W, belt, r], HULL2);
      for (const k of [-1, 1]) q([s * W, sill, k > 0 ? r : f + 0.24], [s * W, sill, k > 0 ? r - 0.24 : f], [s * W, 1.08, k > 0 ? r - 0.24 : f], [s * W, 1.08, k > 0 ? r : f + 0.24], HULL2);
      if (s > 0) { const at = (u: number, o: number): V3 => [W + o, 0.49 + 0.63 * Math.sin(u), a + 0.66 * Math.cos(u)]; for (let k = 0; k < 5; k++) { const u = (k / 5) * Math.PI, w = ((k + 1) / 5) * Math.PI; b.quad(at(u, 0), at(u, 0.11), at(w, 0.11), at(w, 0), BLACK); } } }      // (the flared arch)
    q([s * W, belt, 0.02], [s * W, belt - 0.05, c0], [s * T, roof - 0.12, c1], [s * T, roof - 0.12, 0.02], HULL);
    b.mark = PANE; q([s * (W - 0.02), 1.62, -0.12], [s * (W - 0.02), 1.62, -1.0], [s * (T + 0.045), 2.14, -0.75], [s * (T + 0.045), 2.14, -0.12], GLASS); b.mark = PAINT;
    const A: V3 = [s * W, belt, s > 0 ? L : 0.02], B: V3 = [s * W, belt, s > 0 ? 0.02 : L], C: V3 = [s * T, roof - 0.12, s > 0 ? 0.02 : L], D: V3 = [s * T, roof - 0.12, s > 0 ? L : 0.02];
    b.word(A, B, C, D, HULL, -0.3, 4.3, -0.28, 1.28);
    q([s * T, roof - 0.12, L], [s * T, roof - 0.12, c1], [s * (T - 0.12), roof, c1 + 0.06], [s * (T - 0.12), roof, L - 0.06], STEEL);
    b.mark = PLAIN;
    for (const a of [-1.95, 1.85]) wheel(b, s, W, a);
    b.mark = LWHITE; b.quad([s * 0.64, 0.9, -L + 0.17], [s * 1.02, 0.9, -L + 0.17], [s * 1.02, 1.12, -L + 0.17], [s * 0.64, 1.12, -L + 0.17], LAMP);
    b.mark = LRED; b.quad([s * 0.86, 1.0, L + 0.03], [s * 1.08, 1.0, L + 0.03], [s * 1.08, 1.26, L + 0.03], [s * 0.86, 1.26, L + 0.03], RED); b.mark = PLAIN;
    b.quad([s * 0.83, 0.97, L + 0.022], [s * 1.11, 0.97, L + 0.022], [s * 1.11, 1.29, L + 0.022], [s * 0.83, 1.29, L + 0.022], BLACK);
    b.tube([s * 0.72, roof + 0.09, 0.2], [s * 0.72, roof + 0.09, 2.7], 0.03, 0.03, DARK); for (const h of [0.3, 1.45, 2.6]) b.quad([s * 0.72, roof - 0.01, h - 0.04], [s * 0.72, roof - 0.01, h + 0.04], [s * 0.72, roof + 0.08, h + 0.04], [s * 0.72, roof + 0.08, h - 0.04], DARK);      // (the roof's rails)
    // a mirror on its arm
    b.box(s * 1.38 - 0.09, s * 1.38 + 0.09, 1.62, 1.92, -1.2, -1.12, BLACK, 0.01, 0.01); b.tube([s * 1.06, 1.7, -1.05], [s * 1.38, 1.76, -1.16], 0.02, 0.02, DARK, 3);
  }
  // its right side: the doors' seams and handles, the vents, the step under them
  const face = (y: number) => (y > belt ? W - ((y - belt) / (roof - 0.12 - belt)) * (W - T) : W) + e, strip = (z0: number, z1: number, y0: number, y1: number, col: RGB) => b.quad([face(y0), y0, z1], [face(y0), y0, z0], [face(y1), y1, z0], [face(y1), y1, z1], col);
  for (const [z0, z1] of [[-1.24, -0.02]] as const) { for (const u of [z0, z1]) { strip(u - 0.012, u + 0.012, 0.56, belt, BLACK); if (u > -1) strip(u - 0.012, u + 0.012, belt, 2.28, BLACK); } strip(-0.26, -0.1, 1.2, 1.25, EDGE); }
  for (let k = 0; k < 4; k++) strip(0.24, 0.86, 0.68 + k * 0.13, 0.75 + k * 0.13, k % 2 ? DARK : BLACK);
  for (let k = 0; k < 9; k++) strip(0.2 + k * 0.33, 0.235 + k * 0.33, belt - 0.05, belt - 0.015, EDGE);      // (a row of bolts along the belt)
  b.box(W - 0.05, W + 0.2, 0.36, 0.44, -1.2, 1.1, STEEL, 0.02, 0.02); b.tube([0.7, roof, 2.55], [0.74, roof + 1.05, 2.72], 0.018, 0.006, BLACK, 3);
  b.mark = PAINT;
  b.quad([-W, sill, -L + 0.2], [-W, belt - 0.12, -L + 0.2], [W, belt - 0.12, -L + 0.2], [W, sill, -L + 0.2], HULL2); b.quad([-W, belt - 0.12, -L + 0.2], [-W, belt - 0.05, c0], [W, belt - 0.05, c0], [W, belt - 0.12, -L + 0.2], HULL);
  b.quad([-W, belt - 0.05, c0], [-T, roof - 0.12, c1], [T, roof - 0.12, c1], [W, belt - 0.05, c0], HULL);
  b.mark = PANE; for (const s of [-1, 1]) b.quad([s * 0.06, 1.5, c0 + 0.02], [s * 0.06, 2.18, c1 - 0.09], [s * 0.9, 2.18, c1 - 0.09], [s * 0.98, 1.5, c0 + 0.02], GLASS); b.mark = PAINT;
  b.quad([-T + 0.12, roof, L - 0.06], [T - 0.12, roof, L - 0.06], [T - 0.12, roof, c1 + 0.06], [-T + 0.12, roof, c1 + 0.06], HULL2);
  // the rear you come up to: two doors with the word across them, hinges, a step with stripes, a ladder
  b.quad([-W, sill, L], [W, sill, L], [W, belt, L], [-W, belt, L], HULL2); b.word([-W, belt, L], [W, belt, L], [T, roof - 0.12, L], [-T, roof - 0.12, L], HULL, -0.55, 4.55, -0.6, 1.6); b.mark = PLAIN;
  const back = (x0: number, x1: number, y0: number, y1: number, col: RGB, o = 0.01) => b.quad([x0, y0, L + o], [x1, y0, L + o], [x1, y1, L + o], [x0, y1, L + o], col);
  back(-0.012, 0.012, 0.68, 2.3, BLACK); back(0.05, 0.1, 1.1, 1.32, EDGE); back(-0.1, -0.05, 1.1, 1.32, EDGE); for (const s of [-1, 1]) for (const y of [0.78, 1.34, 2.2]) back(s * 0.88 - 0.07, s * 0.88 + 0.07, y - 0.03, y + 0.03, EDGE); back(-0.34, 0.34, 0.76, 0.96, BLACK, 0.011);
  b.word([-0.32, 0.77, L + 0.016], [0.32, 0.77, L + 0.016], [0.32, 0.95, L + 0.016], [-0.32, 0.95, L + 0.016], HULL, 9.6, 12.4, -0.35, 1.35);
  b.box(-1.17, 1.17, 0.4, 0.62, L - 0.05, L + 0.2, STEEL, 0.02, 0.02); for (let k = 0; k < 8; k++) { const u = -1.12 + k * 0.28; b.mark = BACK; b.quad([u, 0.42, L + 0.205], [u + 0.14, 0.42, L + 0.205], [u + 0.23, 0.6, L + 0.19], [u + 0.09, 0.6, L + 0.19], YELLOW); } b.mark = PLAIN;
  b.box(-0.8, 0.8, 0.42, 1.24, -L - 0.14, -L + 0.2, STEEL, 0.03, 0.05); b.box(-0.42, 0.42, roof, roof + 0.14, 0.7, 1.55, STEEL, 0.06, 0.06); b.box(-0.2, 0.2, roof, roof + 0.1, 1.85, 2.3, DARK, 0.03, 0.03);
  b.box(-0.92, 0.92, roof, roof + 0.05, BAR_Z - 0.21, BAR_Z + 0.21, BLACK, 0.01, 0.01);
  for (const s of [-1, 1]) for (const o of [0.03, 0.31, 0.59]) { b.mark = s < 0 ? LRED : LBLUE; b.box(s < 0 ? -o - 0.26 : o, s < 0 ? -o : o + 0.26, roof + 0.05, BAR_Y + 0.08, BAR_Z - 0.17, BAR_Z + 0.17, s < 0 ? RED : BLUE, 0.03, 0.03); }
  b.mark = LWHITE; for (const s of [-0.68, -0.23, 0.23, 0.68]) b.quad([s - 0.17, roof - 0.1, c1 - 0.03], [s + 0.17, roof - 0.1, c1 - 0.03], [s + 0.17, roof + 0.1, c1 - 0.03], [s - 0.17, roof + 0.1, c1 - 0.03], LAMP); b.mark = PLAIN;
}
// a wheel: the side you see with a rounded tyre, a dished rim and its nuts; the other side a plain face
function wheel(b: Stage, s: number, W: number, a: number) {
  const r = 0.49, X = s * (W + 0.05), n = s > 0 ? 12 : 8, at = (k: number, o: number, R: number): V3 => { const u = ((k + 0.5) / n) * 2 * Math.PI; return [o, 0.49 + R * Math.cos(u), a + R * Math.sin(u)]; };
  if (s < 0) { for (let k = 1; k < 7; k++) b.tri(at(0, X, r), at(k, X, r), at(k + 1, X, r), DARK); return; }
  const lie = [[X - 0.3, r], [X - 0.04, r], [X, r - 0.05], [X, 0.28], [X - 0.09, 0.2]], C = [BLACK, BLACK, DARK, EDGE];
  // (the tread that is up in its arch is left out)
  for (let j = 0; j + 1 < lie.length; j++) for (let k = 0; k < n; k++) { if (j < 1 && Math.cos(((k + 1) / n) * 2 * Math.PI) > 0.35) continue; b.quad(at(k, lie[j][0], lie[j][1]), at(k + 1, lie[j][0], lie[j][1]), at(k + 1, lie[j + 1][0], lie[j + 1][1]), at(k, lie[j + 1][0], lie[j + 1][1]), C[j]); }
  for (let k = 1; k < n - 1; k++) b.tri(at(0, X - 0.09, 0.2), at(k, X - 0.09, 0.2), at(k + 1, X - 0.09, 0.2), PLATE);
  b.tube([X - 0.09, 0.49, a], [X + 0.01, 0.49, a], 0.085, 0.07, STEEL, 6); for (let k = 0; k < 6; k++) { const u = (k / 6) * 6.2832, y = 0.49 + 0.145 * Math.cos(u), z = a + 0.145 * Math.sin(u); b.quad([X - 0.08, y - 0.02, z + 0.02], [X - 0.08, y - 0.02, z - 0.02], [X - 0.08, y + 0.02, z - 0.02], [X - 0.08, y + 0.02, z + 0.02], EDGE); }
}

/** the same wall, finer: for the looks that light a surface (Medium to Ultra) */
export function fineGeometry() {
  const b = new Stage(), H = 0.88, n = 6, l = (2 * F) / n;
  for (let i = 0; i < 12; i++) {                                 // the front: a pressed face, a rounded top
    const x0 = -HW + (i / 12) * 2 * HW, x1 = x0 + (2 * HW) / 12, z0 = F - 0.07, z1 = F - 0.42, z = (k: number) => z0 - [0, 0.012, 0.03, 0.1][k], y = [0.0, 0.22, 0.86, H + 0.03]; b.mark = PAINT;
    for (let k = 0; k < 3; k++) b.quad([x0, y[k], z(k)], [x1, y[k], z(k)], [x1, y[k + 1], z(k + 1)], [x0, y[k + 1], z(k + 1)], k ? STEEL : PLATE);
    b.quad([x0, H + 0.03, z(3)], [x1, H + 0.03, z(3)], [x1, H, z1 + 0.06], [x0, H, z1 + 0.06], EDGE); b.quad([x1, 0, z1], [x0, 0, z1], [x0, H, z1 + 0.06], [x1, H, z1 + 0.06], STEEL); b.mark = PLAIN;
  }
  for (const s of [-1, 1]) b.quad([s * HW, 0, F - 0.07], [s * HW, 0, F - 0.42], [s * HW, H, F - 0.36], [s * HW, H, F - 0.13], STEEL);
  for (let i = 0; i <= 3; i++) { const x = -HW + 0.06 + (i * (2 * HW - 0.12)) / 3; b.box(x - 0.055, x + 0.055, 0, H + 0.1, F - 0.4, F - 0.03, PLATE, 0.012, 0.03); if (i < 3) for (const u of [0.55, 1.36]) { b.box(x + u - 0.075, x + u + 0.075, H + 0.03, H + 0.08, F - 0.31, F - 0.17, BLACK, 0.01, 0.01); b.mark = RUN; b.box(x + u - 0.06, x + u + 0.06, H + 0.08, H + 0.2, F - 0.3, F - 0.18, AMBER, 0.03, 0.03); b.mark = PLAIN; } }
  for (let i = 0; i < 8; i++) { const x = -HW + 0.03 + i * 0.7125; b.mark = BACK; b.quad([x, 0.05, F - 0.035], [x + 0.68, 0.05, F - 0.035], [x + 0.68, 0.2, F - 0.035], [x, 0.2, F - 0.035], i % 2 ? WHITE : RED); } b.mark = PLAIN;
  chevrons(b); side(b, H, n, l, true);
  b.box(-HW, HW - 0.3, 0, H, -F, -F + 0.35, STEEL, 0.01, 0.06); b.word([1.6, 0.2, -F - 0.05], [-1.6, 0.2, -F - 0.05], [-1.6, 0.8, -F - 0.05], [1.6, 0.8, -F - 0.05], HULL, 9.4, 12.6, -0.35, 1.35);
  for (const [x, z, yaw] of TRUCKS) carrier(b, x, z, yaw);
  // the board's mast on its trailer, the frame it hangs in
  b.put(0, 0, 0); const mx = HW - 1.6, y1 = BOARD_Y + BOARD_W * BOARD_H;
  b.box(mx - 0.75, mx + 0.75, 0.34, 0.9, BOARD_Z - 0.62, BOARD_Z + 0.5, YELLOW, 0.06, 0.08); for (const s of [-1, 1]) { b.tube([mx + s * 0.78, 0.26, BOARD_Z - 0.1], [mx + s * 0.92, 0.26, BOARD_Z - 0.1], 0.26, 0.26, BLACK, 9); b.box(mx + s * 1.05 - 0.04, mx + s * 1.05 + 0.04, 0, 0.4, BOARD_Z + 0.34, BOARD_Z + 0.42, EDGE); }
  b.fig = UPRIGHT; b.tube([mx, 0.8, BOARD_Z - 0.06], [mx, BOARD_Y - 0.03, BOARD_Z - 0.06], 0.11, 0.08, EDGE, 6); for (const s of [-1, 1]) b.tube([mx, 1.9, BOARD_Z - 0.06], [mx + s * 0.62, 0.88, BOARD_Z - 0.06], 0.03, 0.03, EDGE, 3);      // (up to the frame, not behind the board: Ultra's shading would show it through)
  b.box(HW - BOARD_W - 0.03, HW + 0.03, BOARD_Y - 0.05, BOARD_Y + 0.01, BOARD_Z - 0.12, BOARD_Z - 0.01, DARK); b.box(HW - BOARD_W - 0.03, HW + 0.03, y1, y1 + 0.06, BOARD_Z - 0.12, BOARD_Z - 0.01, DARK); for (const s of [0, 1]) b.quad([HW - s * BOARD_W, BOARD_Y, BOARD_Z - 0.12], [HW - s * BOARD_W, BOARD_Y, BOARD_Z], [HW - s * BOARD_W, y1, BOARD_Z], [HW - s * BOARD_W, y1, BOARD_Z - 0.12], DARK); b.fig = 0;
  panel(b); TEAM.forEach(([x, z, look], i) => trooper(b, x, z, look, i));
  return b.built();
}

/** its paint, its lights and the team's heads. aLook: where you are (x, z in its frame), its white lamps, how hard they brace; aGlow: red, blue, how much of its light falls on it, the chevrons' step;
 * aHit: where your car hit it (x, z), how far its front gave, how far its side (m) */
export function wallMaterial(u: Roof = { uH: { value: 800 }, uRoof: { value: new THREE.Vector3(0, 0, 9) } }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.25, side: THREE.DoubleSide });
  const lamps = TRUCKS.map(([x, z, yaw]) => `vec3( ${(x + BAR_Z * Math.sin(yaw)).toFixed(2)}, 3.2, ${(z + BAR_Z * Math.cos(yaw)).toFixed(2)} )`);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uH = u.uH; sh.uniforms.uRoof = u.uRoof;        // (the picture's height and its mirror, the ground show's own: groundFx.ts)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
uniform float uH; attribute vec2 aWord; attribute vec4 aLook; attribute vec4 aGlow; attribute vec4 aHit;
varying vec3 vLamp; varying vec3 vWash; varying vec2 vWord; varying vec4 vPart;
${ROOF}
const vec4 FIG[ ${FIGS.length} ] = vec4[ ${FIGS.length} ]( ${FIGS.map((f) => `vec4( ${f.map((x) => x.toFixed(4)).join(', ')} )`).join(', ')} );
vec3 shine( vec3 lamp, vec3 p, vec3 n ) { vec3 d = lamp - p; float r = dot( d, d ); return vec3( ( 0.3 + 0.7 * max( 0.0, dot( n, d ) / sqrt( r ) ) ) * 16.0 / ( 9.0 + r ) ); }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
	float what = floor( color.a * 255.0 + 0.5 ), part = mod( what, ${PARTS}.0 ); vec4 aFig = FIG[ int( ( what - part ) / ${PARTS}.0 + 0.5 ) ]; mat2 turn = mat2( 1.0 );
	if ( aFig.w > 0.0 ) {
		vec2 to = aLook.xy - aFig.xy; float a = atan( to.x, to.y ) - aFig.z; a = mod( a + 3.14159, 6.28319 ) - 3.14159;
		a = clamp( a, -1.6, 1.6 ) * ( 1.0 - smoothstep( 2.3, 3.1, abs( a ) ) ) * aFig.w;
		turn = mat2( cos( a ), -sin( a ), sin( a ), cos( a ) );
		objectNormal.xz = turn * objectNormal.xz;
	}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
	if ( low > 0.5 ) { mvPosition.xyz *= fore( -mvPosition.z ); gl_Position = projectionMatrix * mvPosition; }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
	float hurt = 0.0, low = 0.0; vec3 up = vec3( instanceMatrix[0].y, instanceMatrix[1].y, instanceMatrix[2].y );      // (straight up, in the wall's own frame: it lies as the road climbs)
	if ( what > ${PANEL * PARTS}.0 - 0.5 ) {      // (the panel: as big as the board on it is drawn, and straight up from the same corner, 2 cm behind it on any slope; groundFx.ts BOARD)
		vec3 at = vec3( ${HW}, 0.0, ${(BOARD_Z - 0.02).toFixed(2)} ) + up * ${BOARD_Y.toFixed(2)}; float m = max( 0.05, -( modelViewMatrix * instanceMatrix * vec4( at, 1.0 ) ).z );
		float grow = m > ${WALLS - 70}.0 ? 0.0 : max( 1.0, ( aLook.y > ${F.toFixed(1)} ? mix( ${BOARD_PX[0]}.0, ${BOARD_PX[1]}.0, aLook.z ) : 0.0 ) * 2.0 * m / ( projectionMatrix[1][1] * uH * ${BOARD_W.toFixed(2)} ) );
		vec4 b = vec4( ${BOARD_W.toFixed(2)}, ${(BOARD_W * BOARD_H).toFixed(2)}, 0.0, 0.0 ); b.xy *= grow; if ( aLook.y > ${F.toFixed(1)} && grow > 0.0 ) b = hang( ( modelMatrix * instanceMatrix * vec4( at, 1.0 ) ).xyz, normalize( instanceMatrix[0].xyz ), b.x ); low = b.w;
		transformed = at + vec3( ( position.x - at.x ) * b.x / ${BOARD_W.toFixed(2)}, 0.0, 0.0 ) + up * ( ( position.y - ${BOARD_Y.toFixed(2)} ) * b.y / ${(BOARD_W * BOARD_H).toFixed(2)} - b.z );
	} else if ( aFig.w < 0.0 ) transformed = vec3( position.x, 0.0, position.z ) + up * position.y;
	else if ( aFig.w > 0.0 ) { transformed.xz = aFig.xy + turn * ( transformed.xz - aFig.xy ); transformed.y *= 1.0 - 0.07 * aLook.w; }
	else if ( position.z > ${(F - 0.5).toFixed(2)} && aHit.z > 0.0 ) {      // (the front gives where you hit it, and leans back)
		float u = ( position.x - aHit.x ) / 1.45; hurt = exp( -u * u );
		transformed.z -= aHit.z * hurt * ( 0.75 + 0.35 * position.y ); transformed.x += aHit.z * 0.35 * u * hurt; transformed.y -= aHit.z * 0.12 * hurt * position.y;
	} else if ( position.x > ${(HW - 0.45).toFixed(3)} && position.y < 1.1 && aHit.w > 0.0 ) {
		float u = ( position.z - aHit.y ) / 2.4; hurt = exp( -u * u ); transformed.x -= aHit.w * hurt * ( 0.6 + 0.6 * position.y );
	}
	vWord = aWord; vPart = vec4( position, part );
	vWash = aGlow.z * ( shine( ${lamps[0]}, transformed, objectNormal ) * vec3( 1.5 * aGlow.x, 0.1, 2.0 * aGlow.y ) + shine( ${lamps[1]}, transformed, objectNormal ) * vec3( 1.5 * aGlow.y, 0.1, 2.0 * aGlow.x ) + 0.34 * aLook.z * shine( vec3( 0.0, 6.0, ${(F + 5).toFixed(1)} ), transformed, objectNormal ) * vec3( 7.0, 6.8, 6.2 ) );
	vLamp = vec3( 0.0 );
	bool near = position.z > -1.0;
	if ( part > 0.5 && part < 1.5 ) vLamp = vec3( 2.8, 0.1, 0.07 ) * ( 0.05 + ( near ? aGlow.x : aGlow.y ) );
	else if ( part > 1.5 && part < 2.5 ) vLamp = vec3( 0.08, 0.42, 3.2 ) * ( 0.05 + ( near ? aGlow.y : aGlow.x ) );
	else if ( part > 2.5 && part < 3.5 ) vLamp = vec3( 2.6, 2.5, 2.2 ) * ( 0.04 + aLook.z );
	else if ( part > 3.5 && part < 4.5 ) { float i = floor( ( position.x + 2.5 ) / 1.02 ); vLamp = vec3( 2.4, 0.95, 0.06 ) * ( 0.12 + aLook.z * ( aGlow.w < 0.0 ? 0.8 : smoothstep( i - 0.4, i + 0.1, aGlow.w ) * 0.95 ) ) * ( 1.0 - 0.97 * smoothstep( 0.45, 0.8, hurt ) ); }
	else if ( part > 4.5 && part < 5.5 ) vWash *= 2.2;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vLamp; varying vec3 vWash; varying vec2 vWord; varying vec4 vPart;
${LETTERS}
float grit( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = fract( sin( vec4( dot( i, vec2( 12.99, 78.23 ) ), dot( i + vec2( 1.0, 0.0 ), vec2( 12.99, 78.23 ) ), dot( i + vec2( 0.0, 1.0 ), vec2( 12.99, 78.23 ) ), dot( i + 1.0, vec2( 12.99, 78.23 ) ) ) ) * 437.58 ); return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ); }
float gloss;`).replace('#include <color_fragment>', `#include <color_fragment>
	float ink = vWord.x > -5.0 && ( gl_FrontFacing || vWord.x < -20.0 ) ? letters( vWord ) : 0.0; gloss = 0.0;
	if ( vPart.w > 5.5 ) {
		if ( vPart.w < 6.5 ) gloss = 1.0;                                    // (glass)
		else if ( vPart.w > 7.5 ) { gloss = 1.0; float line = fract( ( gl_FragCoord.x + gl_FragCoord.y ) * 0.5 ); if ( line < 0.25 ) discard; diffuseColor.rgb *= 0.9; }      // (a shield's window: you see him through it)
		else {                                                               // (painted steel: dust from the road, streaks down it, worn and scratched)
			vec2 q = vec2( vPart.x + vPart.z, vPart.y ); float n = grit( q * vec2( 2.3, 3.1 ) ), run = grit( q * vec2( 11.0, 1.3 ) ), low = 1.0 - smoothstep( 0.15, 1.5, vPart.y );
			float dust = clamp( low * ( 0.35 + 0.65 * n ) + 0.22 * run * n, 0.0, 1.0 ), worn = smoothstep( 0.80, 0.90, grit( q * vec2( 7.0, 38.0 ) ) ) * smoothstep( 0.45, 0.7, n );
			diffuseColor.rgb = mix( diffuseColor.rgb * ( 0.86 + 0.28 * n ), vec3( 0.150, 0.125, 0.098 ), 0.55 * dust ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.21, 0.22, 0.235 ), 0.5 * worn ); gloss = -0.5 * dust + 0.3 * worn;
		}
	}
	diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.88, 0.9, 0.93 ), ink );`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = gloss > 0.9 ? 0.07 : clamp( roughnessFactor - 0.25 * gloss, 0.2, 0.9 );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\tif ( gloss > 0.9 ) metalnessFactor = 0.75;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vLamp + vWash * ( diffuseColor.rgb * 0.8 + 0.035 );');
  };
  m.customProgramCacheKey = () => 'ground-swat';
  return m;
}

const AT = { x: 0, y: 0, z: 0, h: 0 }, M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1);
const PIECES: readonly RGB[] = [RED, WHITE, AMBER, [0.12, 0.13, 0.15], [0.3, 0.32, 0.35]];
export class SwatShow {
  readonly mesh: THREE.InstancedMesh;
  n = 0; tris = 0;                         // walls drawn this frame, triangles of each
  room = 0;                                // triangles to leave for them: from when the first is seen on, what it takes near you
  coming = false;                          // one is still ahead of you
  soon = false;                            // and one will be drawn in a moment
  kicked = 0;                              // cones you have hit this run (Game: the sound)
  wreck: WallWreck | null = null;          // your car's end at one (Game.intoWall)
  private readonly plain: THREE.BufferGeometry; private fancy: THREE.BufferGeometry | null = null;
  private readonly look: THREE.InstancedBufferAttribute; private readonly glow: THREE.InstancedBufferAttribute; private readonly dent: THREE.InstancedBufferAttribute;
  // the cones you have hit: which wall stands at each place of the list and where (another run's first has the same number), how long the way over to it is, and of each of its cones: hit, m along and across from its spot, up, and those three's speeds
  private readonly of = [-1, -1]; private readonly where = [0, 0]; private readonly long = new Float32Array(2); private readonly k = new Float32Array(CONES * 2 * 7);
  private readonly rise = new Float32Array(2); private readonly lie = new Float32Array((CONES + FLARES) * 2 * 3);      // how the wall climbs; where its cones and flares stand, from its own place (x, y, z)
  private was = 0; private on: Path | null = null;
  private burst = 0; private rubT = 0; private steamT = 0;      // the crash: the one that has burst, s to its next spark and its next puff
  // the wall's own frame, in the scene: where its middle is, its way (cos, sin), how it climbs
  private readonly o = { x: 0, y: 0, z: 0, cs: 1, sn: 0, rise: 0 };

  constructor(inst: (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string) => THREE.InstancedMesh, u: Roof) {
    const g = this.plain = wallGeometry(), four = () => new THREE.InstancedBufferAttribute(new Float32Array(8), 4).setUsage(THREE.DynamicDrawUsage);
    this.look = four(); this.glow = four(); this.dent = four(); this.wear(g);
    this.mesh = inst(g, wallMaterial(u), 2, 'ground-swat'); this.tris = g.index!.count / 3;
  }
  private wear(g: THREE.BufferGeometry) { g.setAttribute('aLook', this.look); g.setAttribute('aGlow', this.glow); g.setAttribute('aHit', this.dent); }
  reset() { this.kicked = 0; this.room = 0; this.soon = false; this.of.fill(-1); this.on = null; this.rubT = this.steamT = 0; }

  // a place in the wall's frame (+x is your right, -z the way you drive), on the road there, into AT
  private place(X0: number, Z0: number) { const o = this.o; AT.x = o.x - o.cs * X0 - o.sn * Z0; AT.y = o.y - o.rise * Z0; AT.z = o.z + o.sn * X0 - o.cs * Z0; }
  /** and so high up on what stands there: it leans as the road climbs */
  private high(y: number) { const o = this.o, l = o.rise * y; AT.x -= o.sn * l; AT.y += y; AT.z -= o.cs * l; }

  /** once a frame, while a Pursuit is on screen (`X`: the walls; `G`: the ground show, for its sprites and its beat) */
  frame(X: SwatWall, v: PlayerView, c: GroundCtx, G: GroundShow, lift: number, t: number) {
    this.n = 0; const rich = !c.low && !c.retro, dt = Math.min(c.dt, 0.05), from = v.path === this.on ? this.was : v.s; let close = false, team = false; this.coming = this.soon = false;
    this.was = v.s; this.on = v.path;
    for (let e = 0; e < X.list.length; e++) {
      const w = X.list[e], p = w.path; if (!w.live || !p) continue;
      const away = p === v.path ? w.s - v.s : Math.hypot(w.x - v.x, w.z - v.z); if (away > WALLS && away < WALLS + 90) this.coming = this.soon = true;      // (a second before it is drawn: room is made for it by then)
      if (away > WALLS || away < -NEAR) continue;
      if (away > -20) this.coming = true;      // (up against it you rock to and fro past its board: its room is given back only once you are well past)
      if (away < FINE && away > 6 || w.hit && away > -FINE) close = true; else if (c.back && away <= 6 && away > -60) team = true;      // (going past it nobody sees the small parts, and behind you they are in the mirror only; stopped at it you do, and looking back you see the team)
      if (this.of[e] !== w.id || this.where[e] !== w.x) this.lay(w, e, p, v.v);
      this.stand(w, e, away, v, c, G, lift, t);
      if (away < NEAR + TAPER[1]) this.taper(w, e, p, v, from, c, G, lift, dt, t);
      if (this.wreck && this.wreck.on && this.wreck.wall === w) this.crash(this.wreck, c, G, dt, v);
    }
    const m = this.mesh, g = rich ? (this.fancy ??= this.fine()) : this.plain; if (m.geometry !== g) m.geometry = g;
    const all = !c.low || close ? g.index!.count : (g.userData[team ? 'team' : 'coarse'] as number); if (g.drawRange.count !== all) g.setDrawRange(0, all); this.tris = all / 3; this.room = (this.n || +this.soon) * (this.coming ? g.index!.count / 3 : this.tris);
    if (this.n) { this.look.needsUpdate = this.glow.needsUpdate = this.dent.needsUpdate = true; }
  }
  private fine() { const g = fineGeometry(); this.wear(g); return g; }

  // a new wall at this place of the list: what of it never moves is worked out once
  private lay(w: Wall, e: number, p: Path, v: number) {
    this.of[e] = w.id; this.where[e] = w.x; this.k.fill(0, e * CONES * 7, (e + 1) * CONES * 7); const long = this.long[e] = clamp(v * LEAD, TAPER[0], TAPER[1]), L = this.lie;
    this.rise[e] = (p.at(w.s + S.long, w.d, AT).y - p.at(w.s, w.d, AT).y) / S.long;      // (all of it lies as the road does, up or down)
    for (let i = 0; i < CONES + FLARES; i++) {
      const j = i - CONES, u = j < 0 ? i / (CONES - 1) : j / (FLARES - 0.6), o = (e * (CONES + FLARES) + i) * 3;
      p.at(j < 0 ? this.coneS(w, long, i) : w.s - 7 - (1 - u) * long, j < 0 ? this.coneD(p, i) : p.edgeL + 0.45 + 1.5 * u, AT); L[o] = AT.x - w.x; L[o + 1] = AT.y - w.y; L[o + 2] = AT.z - w.z;
    }
  }
  private coneS(w: Wall, long: number, i: number) { return w.s - 5 - (1 - i / (CONES - 1)) * long; }
  private coneD(p: Path, i: number) { const d = p.paveL + 0.5; return d + ((p.edgeL + S.wide - 0.15 - d) * i) / (CONES - 1); }

  // one wall: its place and its lamps, its board, its light
  private stand(w: Wall, e: number, away: number, v: PlayerView, c: GroundCtx, G: GroundShow, lift: number, t: number) {
    const o = this.o, i = this.n++, night = 1 - c.day, dim = clamp((WALLS - away) / 70, 0, 1), far = Math.abs(away);
    const cs = Math.cos(w.h), sn = Math.sin(w.h), rise = this.rise[e];
    o.x = w.x - ORIGIN.x; o.y = w.y + lift; o.z = w.z - ORIGIN.z; o.cs = cs; o.sn = sn; o.rise = rise;
    P.set(o.x, o.y, o.z); E.set(Math.atan(rise), w.h + Math.PI, 0, 'YXZ'); Q.setFromEuler(E); this.mesh.setMatrixAt(i, M.compose(P, Q, ONE));
    const dx = v.x - w.x, dz = v.z - w.z, along = dx * sn + dz * cs, right = -dx * cs + dz * sn, on = w.called ? clamp((t - w.lit) * 3, 0, 1) : 0, near = Math.max(0, w.s - v.s);
    const f = c.still ? 0.75 : G.beat(w.id), g = c.still ? 0.75 : 1 - f, k = this.wreck, hit = k && k.on && k.wall === w ? k : null;
    this.look.setXYZW(i, right, -along, on * dim, clamp(1.6 - near / Math.max(12, v.v * 1.3), 0, 1) * (w.passed ? 0 : 1) + (hit ? 0.5 : 0));
    this.glow.setXYZW(i, f * dim, g * dim, 0.25 + 0.75 * night, c.still ? -1 : (c.time * 1.1 % 1) * 7);
    if (hit) this.dent.setXYZW(i, hit.cx, hit.cz, hit.give, hit.scrape); else this.dent.setXYZW(i, 0, 0, 0, 0);
    if (away <= 0) this.board(away, on, dim, c, G);
    this.bars(away, far, f, g, dim, w.passed ? 0 : on, c.day, G);
    if (far < 260) this.road(far, on, dim, c.still ? 0.9 : c.time * 3.1 + w.id, c.day, c.low, G);
    if (away > 0) this.board(away, on, dim, c, G);              // (over the glow of what stands behind it)
  }
  // both bars, the lamps over the glass, the shade under the trucks
  private bars(away: number, far: number, f: number, g: number, dim: number, on: number, day: number, G: GroundShow) {
    const F0 = G.fx, o = this.o, cs = o.cs, sn = o.sn, night = 1 - day;
    for (let e = 0; e < 2; e++) {
      const T = TRUCKS[e], u = e ? g : f, h = e ? f : g, sy = Math.sin(T[2]), cy = Math.cos(T[2]); this.place(T[0] + BAR_Z * sy, T[1] + BAR_Z * cy); this.high(BAR_Y);
      G.beacon(AT.x, AT.y, AT.z, cs, sn, u * dim, h * dim, BAR_Y - 0.06, far, day, 1, 1.35 + 1.75 * clamp((away - 60) / 260, 0, 1));      // (a bigger glow the further off: it is what you see first)
      if (far < 170) { this.place(T[0], T[1]); F0.add(POOL, AT.x, AT.y + 0.03, AT.z, sn * 8, o.rise * 8, cs * 8, 6.4, 0, 0, 0, 0, 0.8); }                            // (the shade under it)
      if (on > 0) { this.place(T[0] + (BAR_Z - 0.4) * sy, T[1] + (BAR_Z - 0.4) * cy); this.high(2.45); const l = (0.9 + 0.7 * night) * on; F0.add(GLOW, AT.x, AT.y, AT.z, 0, 0, 0, 2.6 + 1.2 * night, 9, 1.5 * l, 1.45 * l, 1.3 * l, 0.35 * day * on); }
    }
  }
  // what they throw on the road before it and over the lanes beside it (`turn`: how far round the red and the blue are)
  private road(far: number, on: number, dim: number, turn: number, day: number, low: boolean, G: GroundShow) {
    const F0 = G.fx, o = this.o, cs = o.cs, sn = o.sn, rise = o.rise, night = 1 - day;
    if (!low && far < 110) { this.place(0, F - 1.1); F0.add(POOL, AT.x, AT.y + 0.03, AT.z, -cs * 7.4, 0, sn * 7.4, 3.6, 0, 0, 0, 0, 0.75); this.place(HW - 0.1, -0.4); F0.add(POOL, AT.x, AT.y + 0.03, AT.z, sn * 25, rise * 25, cs * 25, 1.7, 0, 0, 0, 0, 0.7); }      // (and under the team and the barriers)
    const l = on * (0.12 + 0.62 * night); if (l > 0) { this.place(0.4, F + 9); F0.add(POOL, AT.x, AT.y + 0.04, AT.z, sn * 26, rise * 26, cs * 26, 15, 0, 0.95 * l, 0.9 * l, 0.8 * l, 0, 0, FADE_M); }
    // (red and blue go round and sweep over you)
    for (let e = 0; e < 2; e++) { const r = turn + e * Math.PI, u = (0.1 + 0.5 * night) * dim, sX = Math.sin(r), sZ = Math.cos(r), ax = -cs * sX - sn * sZ, az = sn * sX - cs * sZ; this.place(2.2 + sX * 11, 1 + sZ * 11); F0.add(POOL, AT.x, AT.y + 0.05, AT.z, ax * 24, -sZ * rise * 24, az * 24, 8.5, 0, e ? 0.03 * u : 1.3 * u, e ? 0.2 * u : 0.04 * u, e ? 1.7 * u : 0.03 * u, 0, 0, FADE_M); }
  }
  // the board: whole from the call on; it faces the way you come, and keeps its least size until you are past
  private board(away: number, on: number, dim: number, c: GroundCtx, G: GroundShow) {
    if (away < -70) return;
    this.place(HW, BOARD_Z); const px = away > 0 ? BOARD_PX[0] + (BOARD_PX[1] - BOARD_PX[0]) * on : 0, l = (0.5 + 0.5 * on) * (1.45 + 0.75 * c.day);
    G.fx.add(BOARD, AT.x, AT.y + BOARD_Y, AT.z, -this.o.sn, 0, -this.o.cs, BOARD_W, px, l, (0.45 + 0.5 * on) * (0.8 + 0.3 * c.day), c.day, dim, c.still || on < 1 ? 1.3 : (c.time * 1.15) % 1 * 1.5);
  }

  // the cones from the shoulder over to its corner, the flares up the lane it shuts. A cone you hit flies, and lies where it lands
  private taper(w: Wall, e: number, p: Path, v: PlayerView, from: number, c: GroundCtx, G: GroundShow, lift: number, dt: number, t: number) {
    const K = this.k, L = this.lie, s = w.s, long = this.long[e], X = w.x - ORIGIN.x, Y = w.y + lift, Z = w.z - ORIGIN.z; if (s - v.s - long > NEAR) return;
    const night = 1 - c.day, on = w.called ? clamp((t - w.lit) * 3, 0, 1) : 0, red = c.still ? 0.75 : G.beat(w.id), blue = c.still ? 0.75 : 1 - red;
    for (let i = 0; i < CONES; i++) {
      const o = (e * CONES + i) * 7, l3 = (e * (CONES + FLARES) + i) * 3, S0 = this.coneS(w, long, i), D0 = this.coneD(p, i);
      if (!K[o] && v.path === p && v.v > 3 && !v.altitude && Math.abs(v.d - D0) < 1.2 && S0 < v.s + v.len / 2 && S0 > from - v.len / 2) {
        K[o] = 1; this.kicked++; K[o + 4] = v.v * (0.7 + 0.3 * Math.random()); K[o + 5] = (v.d < D0 ? 1 : -1) * (2 + 5 * Math.random()); K[o + 6] = 3 + 0.05 * v.v + 3 * Math.random();
      }
      if (K[o] && dt > 0 && (K[o + 3] > 0 || K[o + 6])) {
        K[o + 1] += K[o + 4] * dt; K[o + 2] += K[o + 5] * dt; K[o + 3] += K[o + 6] * dt; K[o + 6] -= 9.8 * dt;
        if (K[o + 3] <= 0 && K[o + 6] < 0) { K[o + 3] = 0; K[o + 6] *= -0.4; K[o + 4] *= 0.5; K[o + 5] *= 0.5; if (K[o + 6] < 0.7) K[o + 6] = 0; }
      }
      const m = S0 + K[o + 1] - v.s; if (m < -60 || m > NEAR) continue;
      // (it tips the way it flies, over and over; on the road it lies)
      const hit = K[o] > 0, a = hit ? 1.42 + K[o + 1] * 0.8 * Math.min(1, K[o + 3] * 1.5) : 0, l = 0.9 * Math.sin(a); let x = X + L[l3], y = Y + L[l3 + 1], z = Z + L[l3 + 2], ax = 0, az = 0;
      if (hit) { p.at(S0 + K[o + 1], D0 + K[o + 2], AT); x = AT.x - ORIGIN.x; y = AT.y + lift + K[o + 3] + 0.14; z = AT.z - ORIGIN.z; ax = Math.sin(AT.h) * l; az = Math.cos(AT.h) * l; }
      const lit = 0.95 * c.day + night * (0.1 + 0.75 * clamp(1 - Math.abs(m) / 90, 0, 1)), q = night * 0.3;
      G.fx.add(CONE, x, y + 0.01, z, ax, 0.9 * Math.cos(a), az, 0.52, 1.6, lit + q * red, lit, lit + q * blue, 1);
    }
    if (on > 0) for (let i = 0; i < FLARES; i++) {
      const u = i / (FLARES - 0.6), S0 = s - 7 - (1 - u) * long, m = S0 - v.s; if (m < -14) continue;
      const o = (e * (CONES + FLARES) + CONES + i) * 3; G.flare(X + L[o], Y + L[o + 1] + 0.05, Z + L[o + 2], m, c.day, (w.id * 0.31 + i * 0.23) % 1, i % 2 === 1);
    }
  }

  // your car in it: the flash, the burst (once), the sparks that run along its side while you slide, then steam from your bonnet
  private crash(k: WallWreck, c: GroundCtx, G: GroundShow, dt: number, v: PlayerView) {
    const F0 = G.fx, cs = this.o.cs, sn = this.o.sn, still = c.still, few = c.low || still; this.place(k.cx, k.cz);
    const x = AT.x, y = AT.y, z = AT.z, X = x + ORIGIN.x, Z = z + ORIGIN.z;
    if (this.burst !== k.id) {
      this.burst = k.id; this.rubT = 0; this.steamT = 0.12;
      if (!k.side) {
        // (out to both sides and back at you, over the bonnet: `a` across, `b` back)
        for (let i = 0; i < (still ? 8 : few ? 34 : 48); i++) { const a = (Math.random() * 2 - 1) * 11, b = 1 + 11 * Math.random(), u = (Math.random() * 2 - 1) * 0.95; F0.emit(SPARK, X - cs * u, y + 0.35 + 0.55 * Math.random(), Z + sn * u, -cs * a - sn * b, 2 + 8 * Math.random(), sn * a - cs * b, 0.4 + 0.5 * Math.random(), 0.11, 0.05, 2.8, 1.5, 0.45, 0.6); }
        for (let i = 0; i < (still ? 0 : few ? 14 : 22); i++) { const C = PIECES[i % PIECES.length], a = (Math.random() * 2 - 1) * 7.5, b = 0.5 + 6 * Math.random(), u = (Math.random() * 2 - 1) * 0.9, L = 0.25 + 0.75 * c.day; F0.emit(CHIP, X - cs * u, y + 0.3 + 0.6 * Math.random(), Z + sn * u, -cs * a - sn * b, 2.5 + 5 * Math.random(), sn * a - cs * b, 2.2 + 1.4 * Math.random(), 0.12 + 0.24 * Math.random(), 0.12, C[0] * L, C[1] * L, C[2] * L, 1); }
      }
      for (let i = 0; i < (still ? 3 : few ? 6 : 10); i++) { const a = (Math.random() * 2 - 1) * 5, b = 1 + 3 * Math.random(), s = 0.5 + 0.15 * Math.random(); F0.emit(SMOKE, X - cs * a * 0.18, y + 0.35 + 0.4 * Math.random(), Z + sn * a * 0.18, -cs * a - sn * b, 0.8 + 1.4 * Math.random(), sn * a - cs * b, 0.9 + 0.6 * Math.random(), 0.8, 3.6, s, s * 0.95, s * 0.88, k.side ? 0.35 : 0.6); }
    }
    // the flash: once, short (soft and small with reduced motion)
    const l = still ? 0.3 * Math.exp(-k.t / 0.3) : (k.side ? 0.55 : 1) * Math.exp(-k.t / 0.08);
    if (l > 0.02) { F0.add(GLOW, x + sn * 0.3, y + 0.75, z + cs * 0.3, 0, 0, 0, 5.2 * (0.55 + 0.45 * l), 0, 4.2 * l, 3 * l, 1.5 * l, 0.6 * c.day * l, 0, 3.2); F0.add(POOL, x - sn * 2, y + 0.05, z - cs * 2, sn * 11, 0, cs * 11, 9, 0, 2.2 * l, 1.3 * l, 0.45 * l, 0, 0, 3.2); }
    if (k.side && k.v > 3 && dt > 0) {
      const g = clamp(k.v / 45, 0.25, 1); this.rubT -= dt;
      while (this.rubT <= 0) {
        this.rubT += (still ? 0.05 : few ? 0.008 : 0.006) / g; const q = k.v * 0.75 * Math.random() - 5 * Math.random(), a = 0.6 + 6.5 * Math.random();      // (thrown back past you as much as on ahead)
        F0.emit(SPARK, X - sn * Math.random(), y + 0.35 + 0.35 * Math.random(), Z - cs * Math.random(), sn * q - cs * a, 1 + 6 * Math.random(), cs * q + sn * a, 0.35 + 0.4 * Math.random(), 0.11, 0.045, 2.8, 1.5, 0.45, 0.6);
      }
      F0.add(POOL, x - cs * 0.8, y + 0.05, z + sn * 0.8, sn * 6.5, 0, cs * 6.5, 4, 0, 1.6 * g, 0.75 * g, 0.18 * g, 0, 0, 3.2);
    }
    // steam from under the bonnet, thinner and thinner
    if (k.t > 0.18 && k.t < 7 && dt > 0 && (this.steamT -= dt) <= 0) {
      this.steamT = few ? 0.15 : 0.09; const h = 1 - k.t / 7, sp = Math.sin(v.psi), cp = Math.cos(v.psi), a = Math.random() - 0.5, s = 0.72 + 0.12 * Math.random();
      F0.emit(SMOKE, v.x + sp * 1.7 + cp * a, v.y + 0.75, v.z + cp * 1.7 - sp * a, 0.5 * a, 1.5 + Math.random(), 0.5 - Math.random(), 1.3 + 0.6 * Math.random(), 0.4, 2.7, s, s, s * 1.02, 0.55 * h);
    }
  }
}
