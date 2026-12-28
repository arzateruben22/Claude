// Kate's paint (owner, 2026-12-28: "Kate" of the cast closer to the owner's pictures, owner-refs/images/cast-targets-2026-12-28/
// 04-Kate-*.png; brief owner-refs/briefs/cast-closer-2026-12-28.md), all computed here, no picture files, made when she is first drawn:
//   the page   1024 x 768: one half of her face (the other half is its mirror), sun-tanned and freckled; the eye and brow open, closed
//              and with a heart, the mouth closed and open; under them her striped jersey and her shorts, front and back
// The face's numbers are in the figure's own ruler (kate.ts PX): x out from the middle of the face, y up from the chin.
import * as THREE from 'three';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';

export const PAGE = { w: 1024, h: 768 };
type Rect = { x: number; y: number; w: number; h: number; x0: number; x1: number; y0: number; y1: number };
const PAD = 5;
const cell = (x: number, y: number, w: number, h: number, x0: number, x1: number, y0: number, y1: number): Rect => ({ x: x + PAD, y: y + PAD, w: w - 2 * PAD, h: h - 2 * PAD, x0, x1, y0, y1 });
const EYE_BOX = [4, 57, 48, 103] as const, MOUTH_BOX = [0, 29, 10, 42] as const;
/** the jersey: its length on the cell (m); the shorts: how far out from the middle, from their hem up (m) */
export const JERSEY = 0.42, SHORTS = { w: 0.2, y0: 0.795, y1: 1.035 };
export const CELLS = {
  open: cell(0, 0, 341, 300, ...EYE_BOX), shut: cell(341, 0, 341, 300, ...EYE_BOX), heart: cell(682, 0, 341, 300, ...EYE_BOX),
  front: cell(0, 300, 340, 212, 0, 62, -8, 158), mouth: cell(340, 300, 200, 212, ...MOUTH_BOX), talk: cell(540, 300, 200, 212, ...MOUTH_BOX),
  nose: cell(740, 300, 142, 212, 0, 20, 34, 66), hair: cell(882, 300, 142, 212, 0, 1, 0, 1),
  jersey: cell(0, 512, 340, 256, 0, 1, 0, JERSEY), shortsF: cell(340, 512, 342, 256, 0, SHORTS.w, SHORTS.y0, SHORTS.y1), shortsB: cell(682, 512, 342, 256, 0, SHORTS.w, SHORTS.y0, SHORTS.y1),
};
const uvIn = (r: Rect) => (x: number, y: number): [number, number] => { const a = Math.max(0, Math.min(1, (Math.abs(x) - r.x0) / (r.x1 - r.x0))), b = Math.max(0, Math.min(1, (y - r.y0) / (r.y1 - r.y0))); return [(r.x + a * r.w) / PAGE.w, (r.y + (1 - b) * r.h) / PAGE.h]; };
export const faceUV = { front: uvIn(CELLS.front), eye: uvIn(CELLS.open), mouth: uvIn(CELLS.mouth), nose: uvIn(CELLS.nose) };
/** a lock: across it, along it */
export const hairUV = uvIn(CELLS.hair);
export const clothUV = { jersey: uvIn(CELLS.jersey), front: uvIn(CELLS.shortsF), back: uvIn(CELLS.shortsB) };
export const inEye = (x: number, y: number) => Math.abs(x) >= EYE_BOX[0] && Math.abs(x) <= EYE_BOX[1] && y >= EYE_BOX[2] && y <= EYE_BOX[3];
export const inNose = (x: number, y: number) => Math.abs(x) <= 20 && y >= 37 && y <= 66 && !inEye(x, y);
export const inMouth = (x: number, y: number) => Math.abs(x) <= MOUTH_BOX[1] && y >= MOUTH_BOX[2] && y <= MOUTH_BOX[3];
/** how far along the page (u) the closed eye and the heart are from the open one, and the open mouth from the closed one */
export const SHIFT = { eye: 341 / PAGE.w, mouth: 200 / PAGE.w };

// ------------------------------------------------------------------------------------------------ her face's drawing
/** the eye: x; the lower lid's line; the upper lid's: large and round, its outer corner a little higher */
export const EYE = [[10, 61.4, 62], [11.4, 60.4, 67], [13.6, 59.2, 71], [17, 58.4, 74.8], [21, 58, 77.2], [25, 58, 78.1], [29, 58.8, 77.7], [33, 60.6, 76], [36.4, 63.2, 73.8], [39, 66, 71.8], [40.6, 68.4, 70]];
export const EX = [10, 40.6] as const;
/** the lashes' dark edge over the lid, and the middle of its little wing past the corner */
export const linerTop = (x: number) => at(EYE, Math.max(EX[0], Math.min(EX[1], x)), 2) + lerp(0.8, 3.5, smooth(11, 27, x)) + 0.8 * smooth(28, 40, x);
export const WING = (x: number) => 70.4 + (x - 40) * 0.42 + 0.02 * (x - 40) ** 2;
/** the brow: x; its bottom; its top: soft, full, a gentle arch */
const BROW = [[10, 89.6, 92.9], [12, 89, 94.2], [16, 89.4, 95.5], [21, 90.4, 96.6], [26, 91.4, 97.4], [31, 92.2, 97.5], [36, 91.8, 96.2], [40, 90.2, 93.8], [44, 87.8, 90.4], [47, 85.6, 87]];
/** the lips: x; the upper lip's top; the line they meet on; the lower lip's bottom: a closed, easy smile */
export const LIPS = [[0, 30, 27.2, 22], [2.4, 30.5, 27.1, 22], [5, 31, 27.1, 22.1], [8, 30.6, 27.3, 22.6], [11, 30.2, 27.8, 23.6], [14, 30.2, 28.5, 25], [16.6, 30.8, 29.5, 27.2], [18.8, 31.5, 30.6, 29.3], [20.6, 32.4, 32, 31.6]];
const IRIS = { x: 24.4, y: 67.6, r: 9.4 }, SMILE = 20.6;

type C = [number, number, number];
const mix = (a: C, b: C, f: number): C => { const t = Math.max(0, Math.min(1, f)); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
const G = (v: number, s: number) => Math.exp(-((v / s) ** 2));
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
const hexC = (h: number): C => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const band = (d: number, w: number, s = 0.35) => smooth(w + s, w - s, Math.abs(d));
/** how wet skin is on the page (luna-cloth.ts), and dry cloth */
const DRY = 0.4, CLOTH = 0.05;

export interface KatePaint { skin: number; navy: number; white: number; shorts: number }
type State = 'open' | 'shut' | 'heart' | 'talk';
function painter(t: KatePaint) {
  const skin = hexC(t.skin), INK: C = [20, 15, 18], k3 = (a: C, r: number, g: number, b: number): C => [a[0] * r, a[1] * g, a[2] * b];
  const rose = k3(skin, 0.98, 0.7, 0.66), shadeC = k3(skin, 0.8, 0.66, 0.58), light = mix(skin, [255, 226, 190], 0.45);
  let wet = DRY; const damp = (k: number, f: number) => { wet = lerp(wet, k, Math.max(0, Math.min(1, f))); };
  // the freckles: one here and there on a grid of places, thick over the nose and the cheeks, none by the mouth
  const freckle = (x: number, y: number) => {
    const X = Math.abs(x), dense = Math.max(G(X - 25, 17) * G(y - 48, 8.5), G(X, 12) * G(y - 54, 7.5), 0.1 * G(X - 20, 26) * G(y - 106, 16)); if (dense < 0.04) return 0;
    let k = 0; const s = 2.15; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = Math.floor(X / s) + a, j = Math.floor(y / s) + b, h = hash(i, j + 900); if (h > dense * 0.72) continue; const cx = (i + 0.15 + 0.7 * hash(i, j + 1700)) * s, cy = (j + 0.15 + 0.7 * hash(i, j + 2500)) * s, r = 0.22 + 0.3 * hash(i, j + 3300); k = Math.max(k, smooth(r + 0.24, r - 0.14, Math.hypot(X - cx, y - cy)) * (0.45 + 0.55 * hash(i, j + 4100))); }
    return k;
  };
  const base = (x: number, y: number): C => {
    let c = skin; const X = Math.abs(x); wet = DRY;
    // (even, sun-tanned skin: a wide soft blush, warm at the nose, light on the forehead)
    c = mix(c, rose, 0.55 * G(X - 32, 13) * G(y - 45, 11) + 0.3 * G(x, 8) * G(y - 45, 7) );
    c = mix(c, light, 0.3 * G(x, 24) * G(y - 106, 15) + 0.22 * G(x, 3.6) * G(y - 58, 11) + 0.12 * G(x, 8) * G(y - 39, 2.6) + 0.24 * G(x, 9) * G(y - 9, 5));
    c = mix(c, light, 0.1 * smooth(26, 10, y) * smooth(4, 30, X + y)); c = mix(c, shadeC, 0.55 * smooth(3.4, -1, y) * smooth(30, 16, X));
    c = mix(c, k3(skin, 0.66, 0.46, 0.38), 0.5 * smooth(1.15, 0.35, Math.hypot((X - 4.8 - (y - 39) * 0.5) / 2, (y - 39 - (X - 4.8) * 0.15) / 0.85)));
    c = mix(c, shadeC, 0.16 * G(Math.hypot(X - 6.6, (y - 41.6) * 0.95) - 3.8, 0.9) * smooth(7.4, 10, X) * smooth(37.6, 40, y) + 0.06 * G(x, 5) * G(y - 39.4, 1.2) + 0.22 * G(x, 8) * G(y - 17.6, 1.8));
    return mix(c, k3(skin, 0.72, 0.52, 0.42), 0.62 * freckle(x, y));
  };
  const lids = (x: number) => { const k = Math.max(EX[0], Math.min(EX[1], x)); return [at(EYE, k, 1), at(EYE, k, 2)]; };
  const brow = (x: number, y: number, c: C): C => {
    if (x < 8 || x > 49.6 || y < 83 || y > 102) return c;
    const k = Math.max(10, Math.min(47, x)), b = at(BROW, k, 1), tp = at(BROW, k, 2), u = (y - b) / Math.max(0.5, tp - b), an = lerp(1.05, -0.3, smooth(9, 34, x)) + 0.3 * (0.5 - u), ca = Math.cos(an), sa = Math.sin(an), p = -x * sa + y * ca, q = x * ca + y * sa;
    const hair = 0.62 * noise(p * 1.7 + 60, q * 0.22 + 40) + 0.38 * noise(p * 3.1 + 160, q * 0.4 + 90), full = smooth(-0.16, 0.18, u) * smooth(1.16, 0.84, u) * smooth(8.6, 13, x) * smooth(48.6, 43, x), inside = smooth(0.02, 0.46, full * 1.4 - hair * 0.4) * smooth(0, 0.1, full); damp(0.14, inside);
    return mix(c, mix([136, 86, 48], [172, 116, 70], smooth(0.35, 0.9, hair)), inside * 0.93);
  };
  const eye = (x: number, y: number, st: State): C => {
    let c = base(x, y); const [lo, up] = lids(x), lt = linerTop(x), over = smooth(11, 17, x) * smooth(49, 41, x);
    // the lid: a soft warm shade over the lashes and one fine crease
    c = mix(c, shadeC, over * (0.42 * smooth(lt + 8, lt, y) * smooth(lo - 1, lo + 1, y) + 0.26 * G(y - lt - 3.4, 0.7) * (st === 'shut' ? 0 : 1)));
    c = mix(c, light, 0.3 * over * G(y - lt - 7, 2.4)); c = mix(c, shadeC, 0.24 * G(x - 9.4, 3) * G(y - 66, 8) + 0.16 * G(y - lo + 2.6, 1.2) * smooth(13, 19, x) * smooth(40, 34, x));
    const wing = () => {
      let k = x > 9.4 && x < 42 ? smooth(up - 0.7, up - 0.1, y) * smooth(lt + 0.45, lt - 0.4, y) * smooth(9.6, 11, x) * smooth(42, 41, x) : 0;
      if (x > 37) k = Math.max(k, band(y - WING(x), lerp(2.1, 0.1, smooth(39, 47.5, x)), 0.45) * smooth(47.8, 46.4, x) * smooth(37, 39.4, x)); return k;
    };
    const ink = (k: number, w: C = INK) => { damp(0, k); c = mix(c, w, k); };
    if (st === 'shut') {
      const X = Math.max(11, Math.min(43, x)), l = shutLine(X), full = smooth(11, 15, x) * smooth(44, 40, x);
      c = mix(c, shadeC, full * 0.4 * smooth(l + 6, l, y) * smooth(l - 0.4, l + 0.4, y)); c = mix(c, light, full * 0.4 * G(x - 25, 8) * G(y - l - 8, 3));
      ink(Math.max(x > 10.6 && x < 44 ? band(y - l, lerp(0.5, 1.6, smooth(12, 32, x)) * smooth(45, 41, x), 0.4) * smooth(10.6, 12.4, x) * smooth(44, 43, x) : 0, x > 40 ? band(y - lerp(l, WING(x), smooth(40, 44, x)), lerp(1.5, 0.1, smooth(41, 47.5, x)), 0.4) * smooth(47.5, 46, x) : 0)); return brow(x, y, c);
    }
    if (st === 'heart') {
      const hx = Math.abs(x - 25.2) / 12, hy = (y - 64.8) / 11, h = Math.hypot(hx, hy - 0.72 * Math.sqrt(hx + 0.02) + 0.06) - 0.92, k = smooth(0.02, -0.04, h);
      ink(wing() * smooth(33, 38, x)); damp(0.9, k); c = mix(c, [120, 12, 36], smooth(0.13, 0.07, h)); c = mix(c, mix([214, 26, 66], [255, 92, 122], smooth(-0.6, 0.8, hy)), k); c = mix(c, [255, 255, 255], 0.92 * smooth(1.2, 0.8, Math.hypot((x - 20) / 2.1, (y - 71) / 1.4))); return brow(x, y, c);
    }
    if (x > 9.8 && x < 41) {
      const inside = smooth(lo - 0.25, lo + 0.25, y) * smooth(up + 0.25, up - 0.25, y);
      if (inside > 0) {
        let e: C = mix([238, 232, 230], [196, 178, 176], Math.min(1, 0.7 * G(x - 10.6, 2.4) + 0.6 * smooth(35, 41, x) + 0.2 * smooth(3, 0, y - lo))); e = mix(e, [214, 142, 122], 0.7 * smooth(12.4, 10.6, x));
        const dx = x - IRIS.x, dy = y - IRIS.y, r = Math.hypot(dx, dy) / IRIS.r, an = Math.atan2(dy, dx);
        if (r < 1.1) {
          // the iris: blue-grey, dark at the rim and above, pale and clear below where the light comes through
          const ray = noise(an * 6 + 40, r * 1.6) * 0.5 + noise(an * 15 + 90, r * 2.4) * 0.5, low = smooth(0.35, -0.8, dy / IRIS.r + 0.15 * (dx / IRIS.r));
          let i: C = mix([38, 56, 86], [62, 88, 124], smooth(0.4, 0.85, r) * (0.5 + 0.6 * ray)); i = mix(i, [108, 142, 180], low * smooth(0.42, 0.7, r) * smooth(1, 0.78, r) * (0.45 + 0.7 * ray)); i = mix(i, [26, 40, 66], 0.75 * smooth(0.1, 0.95, dy / IRIS.r));
          i = mix(i, [18, 26, 46], smooth(0.8, 0.96, r)); i = mix(i, [8, 8, 14], smooth(0.62, 0.52, r)); e = mix(e, i, smooth(1.04, 0.96, r));
        }
        e = mix(e, [34, 26, 36], 0.66 * smooth(up - 4.6, up - 0.1, y) ** 1.5);
        // the window's light, high on the side the light comes from, and a small one below across from it
        e = mix(e, [255, 255, 255], 0.99 * smooth(1.14, 0.86, Math.hypot((x - IRIS.x - 3) / 2.1, (y - IRIS.y - 3.8) / 2.2)) + 0.4 * smooth(1.4, 0.4, Math.hypot((x - IRIS.x + 3.8) / 1.3, (y - IRIS.y + 4.2) / 1.1)));
        c = mix(c, e, inside); damp(1, inside * smooth(up, up - 1.6, y));
      }
      ink((0.2 + 0.62 * smooth(22, 35, x)) * band(y - lo + 0.3, 0.28 + 0.6 * smooth(28, 39, x), 0.45) * smooth(12, 17, x), [66, 36, 28]);
    }
    ink(wing()); return brow(x, y, c);
  };
  const mouth = (x: number, y: number, st: State): C => {
    let c = base(x, y); const k = Math.min(SMILE, x), talk = st === 'talk'; let top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3); const e = Math.max(0, 1 - (k / SMILE) ** 2.2);
    const gap = talk ? 5.4 * Math.sqrt(e) * smooth(20, 15, k) : 0, u0 = m + gap * 0.16, l0 = m - gap; if (talk) { top += 0.5 * e; bot -= 2.6 * e; }
    c = mix(c, shadeC, 0.6 * G(x - 21.6, 1.2) * G(y - 33.4 - (x - 20.6) * 0.8, 1.2));
    const upC = k3(skin, 0.9, 0.7, 0.64), lowC = k3(skin, 1.0, 0.82, 0.78), deep = k3(skin, 0.58, 0.32, 0.28), wide = smooth(20.8, 19.6, x), inUp = smooth(top + 0.6, top - 0.5, y) * smooth(u0 - 0.2, u0 + 0.2, y) * wide, inLow = smooth(bot - 0.7, bot + 0.6, y) * smooth(l0 + 0.2, l0 - 0.2, y) * wide;
    c = mix(c, mix(upC, deep, 0.35 * smooth(u0 + 1.8, u0, y)), inUp * 0.86); c = mix(c, mix(mix(lowC, deep, 0.3 * smooth(l0 - 1.4, l0, y)), light, 0.34 * G(y - (l0 + bot) / 2, 1.5) * G(x, 8)), inLow * 0.84); damp(0.6, Math.max(inUp, inLow) * 0.7);
    if (talk) {
      const ins = smooth(l0 - 0.1, l0 + 0.4, y) * smooth(u0 + 0.1, u0 - 0.4, y) * smooth(19.2, 17, x), tl = u0 - 2.6 + 0.008 * x * x; c = mix(c, mix(mix([64, 20, 20], [196, 96, 90], 0.85 * G(x, 8) * smooth(l0 + 2.6, l0 + 0.4, y)), mix([250, 244, 236], [190, 156, 144], 0.8 * smooth(8, 15, x)), smooth(tl - 0.25, tl + 0.25, y) * smooth(15.4, 13.4, x)), ins); damp(0.8, ins);
    } else c = mix(c, k3(skin, 0.5, 0.26, 0.2), 0.8 * band(y - m, 0.3 + 0.1 * G(x, 7), 0.45) * smooth(21.8, 20, x));
    return c;
  };
  const navy = hexC(t.navy), white = hexC(t.white), short = hexC(t.shorts);
  /** the jersey, from its hem up: navy at the hem, then white and navy in turn; fine ribs of knit; `u` 0 the front, 1 the back */
  const jersey = (u: number, v: number): C => { wet = CLOTH; const w = v , f = STRIPE(w), kn = 0.94 + 0.1 * noise(u * 330, v * 900) + 0.05 * noise(u * 60, v * 130 + 7); return mix(navy, white, f).map((c) => c * kn) as C; };
  const twill = (x: number, y: number) => 0.965 + 0.045 * noise((x + y) * 1500, (x - y) * 420) + 0.03 * noise(x * 90, y * 60);
  const seam = (d: number) => 1 - 0.2 * G(d, 0.0011) + 0.05 * G(d - 0.0022, 0.0009);
  const fit = (c: C, k: number): C => [Math.min(255, c[0] * k), c[1] * k * lerp(1, k, 0.12), c[2] * k * lerp(1, k, 0.3)];
  const belt = (x: number, y: number, at0: number[]) => { let k = seam(y - 0.992); for (const l of at0) { const d = Math.abs(x - l); if (d < 0.0095 && y > 0.985) k *= 1 - 0.2 * G(d - 0.0072, 0.0011) + 0.05 * smooth(0.0068, 0.0055, d); } return k; };
  /** the shorts' front: the waistband and its loops, the fly, the slanted pocket; the turned-up hem */
  const front = (x: number, y: number): C => { wet = CLOTH; let k = twill(x, y) * belt(x, y, [0.066]); const pk = x - (0.092 + (0.985 - y) * 0.62); if (y > 0.905 && y < 0.99) k *= seam(pk) * (1 - 0.05 * smooth(0, 0.006, pk)); { const r = Math.hypot(x, y - 0.862), a = Math.atan2(y - 0.862, x), w = G(a - 0.62 - 0.12 * Math.sin(r * 60), 0.1) + 0.7 * G(a - 1.02, 0.09) + 0.8 * G(a - 0.25, 0.09); k *= 1 - 0.09 * w * smooth(0.004, 0.025, r) * smooth(0.11, 0.04, r); } if (y < 0.99) k *= 1 - 0.2 * G(x, 0.0012); return fit(short, k); };
  const back = (x: number, y: number): C => { wet = CLOTH; let k = twill(x, y) * belt(x, y, [0.0, 0.078]); const px = Math.abs(x - 0.077), low = 0.893 + 0.012 * (px / 0.037), d = Math.max(px - 0.037, low - y, y - 0.962); k *= (1 - 0.17 * G(d, 0.0011)) * (1 - 0.1 * G(d + 0.0045, 0.0007)); if (y < 0.99) k *= seam(y - 0.968 - x * 0.06) * (1 - 0.2 * G(x, 0.0012)); return fit(short, k); };
  /** hair: soft strands along a lock, fine ones in broader ones; what it multiplies is the lock's own colour */
  const strands = (u: number, v: number): C => { wet = CLOTH; const w = u + 0.03 * Math.sin(v * 5 + u * 3), n = 0.4 * noise(w * 6 + 3, v * 1.6) + 0.3 * noise(w * 24 + 40, v * 2.6 + 9) + 0.3 * noise(w * 56 + 90, v * 4); return mix([226, 203, 178], [255, 253, 250], smooth(0.22, 0.7, n)); };
  return { base, eye, mouth, strands, jersey, front, back, wet: () => wet };
}
/** 1 where the jersey is white, by the distance up from its hem (m) */
export const PERIOD = 0.0438;
const STRIPE = (v: number) => { const f = ((v - 0.018) / PERIOD) - Math.floor((v - 0.018) / PERIOD), e = 0.02; return smooth(-e, e, f) * smooth(0.47 + e, 0.47 - e, f) + smooth(1 - e, 1, f) * 0.5; };
/** the closed lid's line */
export const shutLine = (x: number) => { const X = Math.max(11, Math.min(43, x)); return 60.6 - 3.6 * Math.sin(((X - 11) / 32) * Math.PI) ** 0.8 + 7.4 * smooth(24, 43, X); };

/** the page, a few rows at a time (`null` between them, for whoever wants to let a frame through); `step`: a quick first coat */
function* pagePaint(out: Uint8Array, t: KatePaint, step = 1): Generator<null> {
  const P = painter(t), px = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const jobs: [Rect, (x: number, y: number) => C][] = [[CELLS.front, P.base], [CELLS.open, (x, y) => P.eye(x, y, 'open')], [CELLS.mouth, (x, y) => P.mouth(x, y, 'open')], [CELLS.nose, P.base], [CELLS.hair, P.strands], [CELLS.jersey, P.jersey], [CELLS.shortsF, P.front], [CELLS.shortsB, P.back], [CELLS.shut, (x, y) => P.eye(x, y, 'shut')], [CELLS.talk, (x, y) => P.mouth(x, y, 'talk')], [CELLS.heart, (x, y) => P.eye(x, y, 'heart')]];
  for (const [r, f] of jobs) { const down = r === CELLS.jersey ? 1 : step /* (her stripes are clean from the first coat) */; for (let j = r.y - PAD; j < r.y + r.h + PAD; j += down) {
    if (step === 1 && j % 6 === 5) yield null;
    for (let i = r.x - PAD; i < r.x + r.w + PAD; i += step) {
      const c = f(Math.max(0, r.x0 + ((i + step / 2 - r.x) / r.w) * (r.x1 - r.x0)), r.y1 - ((j + down / 2 - r.y) / r.h) * (r.y1 - r.y0)), w = px(P.wet() * 255);
      for (let b = 0; b < down; b++) for (let a = 0; a < step; a++) { const k = ((j + b) * PAGE.w + i + a) * 4; if (i + a < PAGE.w && j + b < PAGE.h) { out[k] = px(c[0]); out[k + 1] = px(c[1]); out[k + 2] = px(c[2]); out[k + 3] = w; } }
    }
  } }
}
let page: THREE.DataTexture | null = null, done: Promise<void> = Promise.resolve();
/** her page: a rough coat at once, the fine one between frames */
export function katePage(p: KatePaint) {
  if (page) return page;
  const d = new Uint8Array(PAGE.w * PAGE.h * 4), t = (page = new THREE.DataTexture(d as unknown as BufferSource, PAGE.w, PAGE.h, THREE.RGBAFormat)); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.name = 'kate-page'; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  for (const _ of pagePaint(d, p, 4)) void _;
  done = (async () => { let t0 = performance.now(); for (const _ of pagePaint(d, p)) { void _; if (performance.now() - t0 > 5) { await new Promise((go) => setTimeout(go)); t0 = performance.now(); } } t.needsUpdate = true; })();
  return t;
}
/** her fine paint is on (the pictures and the checks wait for it) */
export const kateReady = () => done;
