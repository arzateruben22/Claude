// Luna's paint (owner, 2026-12-22: "That's the girl version and the name will be be Luna"; brief owner-refs/briefs/
// luna-2026-12-22.md), all computed here, no picture files, and only made when she is first drawn:
//   the page   1024 x 512: one half of her face (the other half is its mirror): the skin with its make-up, the eye and brow
//              open, closed and with a heart, the mouth closed and open
//   the tile   256 x 256, repeating both ways: the lace's threads (r) and how far they stand up (g), the hair's strands (b)
//              and the eyelet border of the hems (a)
// Every number is in the pixels of the owner's picture of her: x out from the middle of the face, y up from the chin.
import * as THREE from 'three';
import { rowAt as at, ease as smooth, between as lerp } from './sculpt';

export const PAGE = { w: 1024, h: 512 }, TILE = 256;
type Rect = { x: number; y: number; w: number; h: number; x0: number; x1: number; y0: number; y1: number };
const PAD = 5;
const cell = (x: number, y: number, w: number, h: number, x0: number, x1: number, y0: number, y1: number): Rect => ({ x: x + PAD, y: y + PAD, w: w - 2 * PAD, h: h - 2 * PAD, x0, x1, y0, y1 });
const EYE_BOX = [4, 57, 53, 100] as const, MOUTH_BOX = [0, 29, 10, 42] as const;
export const CELLS = {
  open: cell(0, 0, 341, 300, ...EYE_BOX), shut: cell(341, 0, 341, 300, ...EYE_BOX), heart: cell(682, 0, 341, 300, ...EYE_BOX),
  front: cell(0, 300, 340, 212, 0, 62, -8, 158), mouth: cell(340, 300, 200, 212, ...MOUTH_BOX), talk: cell(540, 300, 200, 212, ...MOUTH_BOX),
  nose: cell(740, 300, 284, 212, 0, 20, 36, 66),
};
/** what a vertex's paint is, told by its u (64 to a kind): the page; lace over skin; hair; the eyelet border; plain; lace over the lining */
export const KIND = { page: 0, lace: 64, hair: 128, border: 192, plain: 256, lined: 320 } as const;
export const PLAIN_UV: [number, number] = [KIND.plain + 0.5, 0.5];
const uvIn = (r: Rect) => (x: number, y: number): [number, number] => { const a = Math.max(0, Math.min(1, (Math.abs(x) - r.x0) / (r.x1 - r.x0))), b = Math.max(0, Math.min(1, (y - r.y0) / (r.y1 - r.y0))); return [(r.x + a * r.w) / PAGE.w, (r.y + (1 - b) * r.h) / PAGE.h]; };
export const faceUV = { front: uvIn(CELLS.front), eye: uvIn(CELLS.open), mouth: uvIn(CELLS.mouth), nose: uvIn(CELLS.nose) };
export const inEye = (x: number, y: number) => Math.abs(x) >= EYE_BOX[0] && Math.abs(x) <= EYE_BOX[1] && y >= EYE_BOX[2] && y <= EYE_BOX[3];
export const inNose = (x: number, y: number) => Math.abs(x) <= 20 && y >= 37 && y <= 66;
export const inMouth = (x: number, y: number) => Math.abs(x) <= MOUTH_BOX[1] && y >= MOUTH_BOX[2] && y <= MOUTH_BOX[3];
/** how far along the page (u) the closed eye and the heart are from the open one, and the open mouth from the closed one */
export const SHIFT = { eye: 341 / PAGE.w, mouth: 200 / PAGE.w };

// ------------------------------------------------------------------------------------------------ her face's drawing
/** the eye: x; the lower lid's line; the upper lid's */
export const EYE = [[11.6, 63.2, 63.5], [13.4, 62.6, 66.6], [16.4, 62, 70], [20, 61.7, 72.1], [24.5, 61.7, 73.4], [29, 62.5, 73.8], [33, 64.3, 73.6], [37, 67.2, 73.1], [40, 70.2, 72.4], [41.4, 71.7, 72.1]];
/** the brow: x; its bottom; its top */
const BROW = [[10, 81.6, 85.6], [11.6, 81, 88], [18, 83.4, 90.8], [25, 86.9, 93.9], [31, 89.9, 96.2], [36, 91.9, 96.9], [40, 91.8, 95.6], [44.6, 89.5, 90.6], [47, 87.4, 87.6]];
/** the lips: x; the upper lip's top; the line they meet on; the lower lip's bottom */
export const LIPS = [[0, 34, 28.9, 18.6], [2.2, 34.6, 29, 18.6], [4.6, 35.5, 29.3, 18.8], [8, 34.9, 29.5, 19.6], [12, 33.8, 29.7, 21.4], [16, 33, 30.5, 24.5], [19.4, 32.7, 31.5, 28.4], [21.8, 32.8, 32.6, 32]];
const IRIS = { x: 25, y: 68.3, r: 7.3 };

type C = [number, number, number];
const mix = (a: C, b: C, f: number): C => { const t = Math.max(0, Math.min(1, f)); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; };
const G = (v: number, s: number) => Math.exp(-((v / s) ** 2));
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrap = (v: number, n: number) => ((v % n) + n) % n;
/** noise that repeats every (nx, ny) */
const noise = (x: number, y: number, nx = 1e6, ny = 1e6) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a: number, b: number) => hash(wrap(a, nx), wrap(b, ny)); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v); };
const hexC = (h: number): C => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
/** 1 inside a line's half width, soft by `s` */
const band = (d: number, w: number, s = 0.35) => smooth(w + s, w - s, Math.abs(d));

type State = 'open' | 'shut' | 'heart' | 'talk';
function painter(skinHex: number) {
  const skin = hexC(skinHex), INK: C = [17, 12, 13], brown: C = [118, 64, 42];
  const base = (x: number, y: number): C => {
    let c = skin;
    // warmth: the cheeks, the nose's tip, the chin; the sides a little deeper (she is made up: a soft contour)
    c = mix(c, [222, 122, 98], 0.42 * G(x - 37, 12) * G(y - 47 - (x - 37) * 0.35, 9.5));
    c = mix(c, [226, 138, 108], 0.2 * G(x, 6) * G(y - 43, 5) + 0.1 * G(x, 12) * G(y - 6, 7));
    c = mix(c, [186, 118, 84], 0.34 * smooth(36, 52, x) * smooth(6, 30, y) * (1 - 0.7 * smooth(52, 78, y)) + 0.22 * smooth(108, 126, y));
    // the light on the forehead, the nose's bridge, the cheekbones, the chin
    c = mix(c, [255, 224, 196], 0.3 * G(x, 15) * G(y - 104, 13) + 0.15 * G(x, 3) * G(y - 57, 13) + 0.26 * G(x - 34, 8) * G(y - 57 - (x - 34) * 0.3, 3.6) + 0.18 * G(x, 7) * G(y - 9, 4));
    // the nose: its sides, the wing's crease, the nostril, the shade under it; the groove over the lip
    c = mix(c, [168, 100, 72], 0.3 * G(x - 7.2, 2.6) * smooth(44, 54, y) * smooth(80, 60, y) + 0.36 * G(Math.hypot(x - 7, (y - 43) * 0.95) - 3.6, 0.9) * smooth(6.2, 9, x) * smooth(38.6, 41, y));
    c = mix(c, [92, 42, 32], 0.85 * smooth(1.05, 0.65, Math.hypot((x - 4.5 - (y - 40) * 0.35) / 2.1, (y - 40) / 0.95)));
    c = mix(c, [176, 104, 78], 0.34 * G(x, 9) * G(y - 37.6, 1.7) + 0.14 * G(x, 1.3) * smooth(35, 36.5, y) * smooth(39, 37.6, y));
    // under the lower lip
    c = mix(c, [168, 98, 74], 0.36 * G(x, 11) * G(y - 15.4, 1.9));
    return c;
  };
  const lids = (x: number) => { const k = Math.max(11.6, Math.min(41.4, x)); return [at(EYE, k, 1), at(EYE, k, 2)]; };
  const brow = (x: number, y: number, c: C): C => {
    if (x < 9 || x > 48) return c;
    const k = Math.max(10, Math.min(47, x)), b = at(BROW, k, 1), t = at(BROW, k, 2), u = (y - b) / Math.max(0.2, t - b);
    // single hairs: they lie out along it, up at its start, down at its tail
    const lean = lerp(1.6, -0.5, smooth(12, 42, x)), hair = noise((x * lerp(0.9, 0.25, smooth(11, 20, x)) + 50) * 2.4 - (y - b) * lean * 0.5, (y - b) * 2.1 - x * 0.45), edge = 0.09 + 0.08 * smooth(18, 11, x);
    const inside = smooth(-edge, edge, u + (hair - 0.5) * 0.16) * smooth(1 + edge, 1 - edge, u + (hair - 0.5) * 0.16) * smooth(9.6, 11.6, x + (hair - 0.5) * 1.6) * smooth(47.4, 44.8, x);
    return mix(c, mix([50, 34, 32], [22, 16, 18], hair), inside * lerp(0.9, 0.98, smooth(11, 20, x)));
  };
  const eye = (x: number, y: number, st: State): C => {
    let c = base(x, y); const [lo, up] = lids(x), out = smooth(12, 41, x);
    // shadow on the lid, deeper in the crease and at the outer corner; the hollow beside the nose
    const crease = up + lerp(3.4, 5.2, smooth(12, 30, x)) - 1.2 * smooth(34, 46, x);
    const over = x > 9 && x < 50 ? smooth(11, 15, x) * smooth(50, 42, x) : 0;
    c = mix(c, brown, over * (0.66 * smooth(up + 11, up + 1, y) * smooth(lo - 1, lo + 1, y) * (0.5 + 0.5 * out) + 0.42 * G(y - crease, 1)));
    c = mix(c, [246, 200, 164], over * 0.34 * G(x - 25, 9) * G(y - up - 2.6, 1.2) + 0.3 * G(x - 36, 8) * G(y - 87.5, 1.8));
    c = mix(c, [150, 86, 62], 0.3 * G(x - 8.6, 3.4) * G(y - 72, 7));
    c = mix(c, [176, 104, 78], 0.26 * G(y - lo + 2.4, 1.6) * smooth(12, 16, x) * smooth(42, 36, x));
    const wing = () => {
      // the liner: thin at the inner corner, thicker outward, drawn on past it to a point
      const th = lerp(0.8, 2.5, smooth(12, 23, x)) + 1.7 * smooth(24, 39, x); let k = x > 11 && x < 42 ? smooth(up - 0.5, up - 0.1, y) * smooth(up + th + 0.3, up + th - 0.2, y) * smooth(11, 12, x) * smooth(42, 41, x) : 0;
      if (x > 36.5) { const w = (x - 38.6) * 0.74 + 71.8 + 0.018 * (x - 38.6) ** 2, h = lerp(3, 0.15, smooth(39.5, 50.6, x)); k = Math.max(k, band(y - w - 0.9, h, 0.3) * smooth(50.8, 50, x) * smooth(36.5, 39, x)); }
      return k;
    };
    if (st === 'shut') {
      // (the lid down: the liner lies along the lower lid)
      const l = lo + 1.2 + 1.2 * smooth(30, 41, x), w = lerp(0.9, 1.7, out);
      if (x > 11 && x < 43) c = mix(c, [214, 148, 112], 0.3 * smooth(l, l + 1, y) * smooth(up + 1, up - 2, y));
      c = mix(c, INK, Math.max(x > 11.4 && x < 42 ? band(y - l, w) : 0, wing() * smooth(40, 42, x)));
      return brow(x, y, c);
    }
    if (st === 'heart') {
      const hx = Math.abs(x - 25.6) / 10.4, hy = (y - 66.6) / 9.6, h = Math.hypot(hx, hy - 0.72 * Math.sqrt(hx + 0.02) + 0.06) - 0.92, k = smooth(0.02, -0.04, h);
      c = mix(c, INK, wing() * 0.9);
      c = mix(c, [120, 12, 36], smooth(0.13, 0.07, h)); c = mix(c, mix([214, 26, 66], [255, 92, 122], smooth(-0.6, 0.8, hy)), k);
      c = mix(c, [255, 255, 255], 0.92 * smooth(1.2, 0.8, Math.hypot((x - 21) / 1.9, (y - 72.4) / 1.2)));
      return brow(x, y, c);
    }
    if (x > 11.4 && x < 41.6) {
      const inside = smooth(lo - 0.25, lo + 0.25, y) * smooth(up + 0.25, up - 0.25, y);
      if (inside > 0) {
        let e: C = mix([238, 228, 222], [206, 186, 176], 0.8 * G(x - 12.6, 3) + 0.55 * smooth(33, 41, x));
        e = mix(e, [196, 112, 100], 0.75 * smooth(14.4, 12, x));
        const dx = x - IRIS.x, dy = y - IRIS.y, r = Math.hypot(dx, dy) / IRIS.r, an = Math.atan2(dy, dx);
        if (r < 1.12) {
          const ray = noise(an * 7 + 40, r * 2.2) * 0.6 + noise(an * 17 + 90, r * 3) * 0.4;
          let i: C = mix([36, 17, 8], [98, 50, 22], smooth(0.35, 0.8, r) * (0.55 + 0.7 * ray) * (1 - 0.55 * smooth(-0.2, 0.9, dy / IRIS.r)));
          i = mix(i, [138, 78, 34], 0.55 * smooth(0.2, -0.8, dy / IRIS.r) * smooth(0.4, 0.75, r) * smooth(1, 0.8, r) * (0.5 + 0.6 * ray));
          i = mix(i, [24, 13, 9], smooth(0.76, 0.96, r)); i = mix(i, [6, 4, 4], smooth(0.53, 0.46, r));
          e = mix(e, i, smooth(1.05, 0.96, r));
        }
        // the lid's shadow over the eye; the wet light in it
        e = mix(e, [40, 20, 16], 0.62 * smooth(up - 3.8, up - 0.2, y));
        e = mix(e, [255, 255, 255], 0.98 * smooth(1.25, 0.75, Math.hypot((x - IRIS.x + 2.3) / 1.45, (y - IRIS.y - 2.5) / 1.35)) + 0.35 * smooth(1.3, 0.6, Math.hypot((x - IRIS.x - 2.4) / 1.2, (y - IRIS.y + 2.9) / 0.9)));
        e = mix(e, [226, 178, 160], 0.7 * smooth(lo + 0.75, lo + 0.1, y));
        c = mix(c, e, inside);
      }
      // the lower lid's line and its fine lashes
      c = mix(c, INK, (0.45 + 0.5 * smooth(20, 34, x)) * band(y - lo + 0.3, 0.42 + 0.7 * smooth(28, 40, x), 0.4) * smooth(13, 17, x));
      const q = (x + 0.35 * (lo - y)) * 0.62, f = Math.abs(q - Math.round(q)) / 0.62, d = lo - y; if (d > 0 && d < 4 && x > 19) c = mix(c, INK, 0.8 * smooth(0.36, 0.14, f) * smooth(3.4, 1.4, d) * smooth(19, 25, x));
    }
    c = mix(c, INK, wing());
    return brow(x, y, c);
  };
  const mouth = (x: number, y: number, st: State): C => {
    let c = base(x, y); const k = Math.min(21.8, x), talk = st === 'talk';
    let top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3); const e = Math.max(0, 1 - (k / 21.8) ** 2.2);
    const gap = talk ? 6.2 * Math.sqrt(e) : 0, u0 = m + gap * 0.12, l0 = m - gap; if (talk) { top += 0.5 * e; bot -= 2.6 * e; }
    // the corner's shade and the smile's line past it
    c = mix(c, [146, 76, 58], 0.4 * G(x - 22.6, 1.5) * G(y - 32.6 - (x - 21.8) * 0.8, 1.2) + 0.1 * G(Math.hypot(x - 14, y - 34) - 13.4, 1.4) * smooth(24, 26, x) * smooth(33, 37, y));
    const deep: C = [92, 24, 28], up: C = [136, 46, 46], low: C = [152, 46, 48], wide = smooth(22.1, 21.3, x);
    const inUp = smooth(top + 0.3, top - 0.35, y) * smooth(u0 - 0.2, u0 + 0.2, y) * wide, inLow = smooth(bot - 0.35, bot + 0.3, y) * smooth(l0 + 0.2, l0 - 0.2, y) * wide;
    const fine = 0.5 + 0.5 * noise(x * 1.5, y * 0.16 + 9);
    c = mix(c, mix(mix(up, deep, 0.55 * smooth(u0 + 1.8, u0, y) + 0.3 * smooth(15, 21, x)), [214, 104, 104], 0.3 * G(y - top + 1.1, 0.8) * G(x - 5, 5)), inUp);
    const lm = (l0 + bot) / 2; let lc = mix(mix(low, [182, 66, 64], 0.55 * G(y - lm, 2.8) * G(x, 13)), deep, 0.5 * smooth(l0 - 1.8, l0, y) + 0.4 * smooth(bot + 2.6, bot, y) + 0.3 * smooth(14, 21, x) + 0.12 * fine);
    lc = mix(lc, [255, 206, 200], 0.42 * G(y - lm - 1.1, 1) * G(x - 3.4, 3.4) + 0.16 * G(y - lm - 0.6, 1.8) * G(x, 9)); c = mix(c, lc, inLow);
    if (talk) {
      const ins = smooth(l0 - 0.1, l0 + 0.4, y) * smooth(u0 + 0.1, u0 - 0.4, y) * smooth(21.4, 19.5, x);
      c = mix(c, mix(mix([46, 14, 16], [168, 76, 74], 0.8 * G(x, 10) * G(y - l0 - 0.6, 1.9)), [242, 236, 226], smooth(u0 - 2.7, u0 - 2.2, y) * smooth(16.4, 14.6, x)), ins);
    } else c = mix(c, [58, 10, 16], 0.92 * band(y - m, 0.42 + 0.12 * G(x, 5), 0.42) * smooth(23.4, 21, x));
    return c;
  };
  return { base, eye, mouth };
}

/** the page, a few rows at a time (`null` between them, for whoever wants to let a frame through); `step`: a quick first coat */
export function* pagePaint(out: Uint8Array, skinHex: number, step = 1): Generator<null> {
  const P = painter(skinHex), px = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  const jobs: [Rect, (x: number, y: number) => C][] = [[CELLS.front, (x, y) => P.base(x, y)], [CELLS.open, (x, y) => P.eye(x, y, 'open')], [CELLS.mouth, (x, y) => P.mouth(x, y, 'open')], [CELLS.nose, (x, y) => P.base(x, y)], [CELLS.shut, (x, y) => P.eye(x, y, 'shut')], [CELLS.talk, (x, y) => P.mouth(x, y, 'talk')], [CELLS.heart, (x, y) => P.eye(x, y, 'heart')]];
  for (const [r, f] of jobs) for (let j = r.y - PAD; j < r.y + r.h + PAD; j += step) {
    if (step === 1 && j % 6 === 5) yield null;
    for (let i = r.x - PAD; i < r.x + r.w + PAD; i += step) {
      // (past the cell's edge its own paint goes on: nothing bleeds in when she is small)
      const c = f(Math.max(0, r.x0 + ((i + step / 2 - r.x) / r.w) * (r.x1 - r.x0)), r.y1 - ((j + step / 2 - r.y) / r.h) * (r.y1 - r.y0));
      for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) { const k = ((j + b) * PAGE.w + i + a) * 4; if (i + a < PAGE.w && j + b < PAGE.h) { out[k] = px(c[0]); out[k + 1] = px(c[1]); out[k + 2] = px(c[2]); out[k + 3] = 255; } }
    }
  }
}

// ------------------------------------------------------------------------------------------------ the tile
/** the lace, the strands and the border: 256 x 256, four numbers a texel, repeating */
export function tilePaint(): Uint8Array {
  const n = TILE, out = new Uint8Array(n * n * 4), dl = (a: number, b: number) => { const d = Math.abs(a - b); return d > n / 2 ? n - d : d; }, sg = (a: number, b: number) => { let d = a - b; if (d > n / 2) d -= n; if (d < -n / 2) d += n; return d; };
  // the flowers (middle, size, turn, petals) and between them the leaves
  const F = [[44, 40, 31, 0.2, 5], [150, 26, 25, 0.9, 6], [220, 74, 32, 0.5, 5], [106, 100, 33, 1.3, 6], [30, 140, 26, 0.1, 5], [180, 152, 34, 0.7, 5], [92, 188, 26, 0.4, 5], [30, 222, 28, 1.1, 6], [150, 226, 25, 0.2, 5], [236, 208, 25, 1.6, 6]];
  const L = [[86, 60, 0.7], [190, 40, 2.3], [70, 118, 2.5], [152, 78, 1.0], [140, 134, 0.3], [226, 120, 2.0], [60, 178, 1.2], [130, 184, 2.2], [200, 194, 0.6], [84, 232, 0.2], [190, 252, 1.4], [98, 16, 2.0], [4, 92, 1.5], [246, 24, 0.9], [2, 186, 0.6], [116, 250, 1.0]];
  // the net's holes: points kept apart, off the flowers
  const S: [number, number][] = []; let k = 0; while (S.length < 230 && k < 6000) { k++; const x = hash(k, 11) * n, y = hash(k, 29) * n; if (F.some((f) => Math.hypot(dl(x, f[0]), dl(y, f[1])) < f[2] * 0.62) || S.some((s) => Math.hypot(dl(x, s[0]), dl(y, s[1])) < 11.8)) continue; S.push([x, y]); }
  const st = new Float32Array(n), row = new Float32Array(n);
  for (let x = 0; x < n; x++) st[x] = 0.5 * noise(x / 4, 3, n / 4) + 0.3 * noise(x / 10.6667, 7, 24) + 0.2 * noise(x / 1.6, 5, 160);
  const near: number[][] = Array.from({ length: 64 }, () => []); S.forEach((s, i) => { for (let b = 0; b < 8; b++) for (let a = 0; a < 8; a++) if (dl(s[0], a * 32 + 16) < 48 && dl(s[1], b * 32 + 16) < 48) near[b * 8 + a].push(i); });
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // the net: a thread along every line between two holes, thicker here and there
      let d1 = 1e9, d2 = 1e9; for (const i of near[(y >> 5) * 8 + (x >> 5)]) { const s = S[i], d = Math.hypot(dl(x, s[0]), dl(y, s[1])); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; }
      const w = 2.1 + 2.3 * noise(x / 32, y / 32, 8, 8) + 0.3, net = smooth(w + 1.3, w - 0.7, d2 - d1); let m = net, h = net * 0.5 * smooth(w + 1, 0, d2 - d1) + 0.1 * net;
      for (const [fx, fy, r, tn, pn] of F) {
        const dx = sg(x, fx), dy = sg(y, fy), d = Math.hypot(dx, dy); if (d > r + 3) continue;
        const q = (Math.atan2(dy, dx) + tn) * pn / (2 * Math.PI), f = (q - Math.round(q)) * 2, edge = r * (0.72 + 0.28 * Math.sqrt(Math.max(0, 1 - f * f))) * (1 - 0.34 * Math.abs(f) ** 5), t = d / edge;
        if (t > 1.09) continue;
        // a petal: a raised cord round it, a full middle, veins; small holes between two petals; the eye of the flower
        const cord = G(t - 0.93, 0.085), eyeR = d / r, gapq = smooth(0.8, 0.97, Math.abs(f)) * smooth(0.3, 0.5, t) * smooth(0.98, 0.84, t), body = smooth(1.05, 0.98, t);
        const slot = smooth(0.55, 0.95, Math.cos(f * Math.PI * 2.5 + 1.2 * Math.sin(t * 5)) ) * smooth(0.36, 0.46, t) * smooth(0.86, 0.76, t) * (r > 27 ? 1 : 0.4); const mm = body * (1 - 0.95 * gapq) * (1 - 0.8 * G(eyeR - 0.27, 0.035)) * (1 - 0.9 * slot), hh = body * (0.42 + 0.5 * cord + 0.16 * Math.sqrt(Math.max(0, 1 - f * f)) + 0.14 * Math.cos(f * 9) * smooth(0.35, 0.6, t) * smooth(0.95, 0.7, t) + 0.45 * smooth(0.25, 0.1, eyeR)) * (1 - 0.7 * gapq);
        m = Math.max(mm, m * (1 - body)); h = hh + h * (1 - body);
      }
      for (const [lx, ly, an] of L) {
        const dx = sg(x, lx), dy = sg(y, ly), c = Math.cos(an), s = Math.sin(an), a = (dx * c + dy * s) / 15, b = (-dx * s + dy * c) / (6.6 * Math.sqrt(Math.max(0.02, 1 - Math.min(1, a * a)))); if (Math.abs(a) > 1.02 || Math.abs(b) > 1.15) continue;
        const body = smooth(1.12, 0.96, Math.abs(b)) * smooth(1.02, 0.95, Math.abs(a)); m = Math.max(m, body); h = Math.max(h, body * (0.45 + 0.4 * G(Math.abs(b) - 0.85, 0.2) + 0.3 * G(b, 0.16)));
      }
      const o = (y * n + x) * 4; out[o] = 255 * Math.min(1, m); out[o + 1] = 255 * Math.min(1, h);
      // hair: strands side by side that thin out and start again along it
      row[x] = st[x]; const v = 0.72 * row[x] + 0.28 * noise(x / 3.2, y / 42.6667, 80, 6); out[o + 2] = 255 * Math.min(1, Math.max(0, (v - 0.22) / 0.56));
      // the border, four scallops a tile: a corded edge that follows the scallop, a round eyelet and two small ones in each, a cord above
      const u = ((x % 64) - 32) / 32, vv = 1 - y / n, foot = 0.02 + 0.26 * (1 - Math.sqrt(Math.max(0, 1 - (u * 0.98) ** 2)));
      const e = (cx: number, cy: number, r: number) => { const d = Math.hypot((u - cx) * 1, (vv - cy) * 1.7) / r; return [smooth(1, 0.86, d), G(d - 1.18, 0.16)]; }, E = [e(0, 0.36, 0.25), e(-0.55, 0.56, 0.15), e(0.55, 0.56, 0.15), e(-0.98, 0.42, 0.13), e(0.98, 0.42, 0.13), e(0, 0.7, 0.13)];
      let bm = 1, bh = 0.35 + 0.5 * G(vv - foot - 0.07, 0.05) + 0.55 * G(vv - 0.88, 0.05); for (const [hole, rim] of E) { bm *= 1 - hole; bh += 0.4 * rim; }
      out[o + 3] = 255 * Math.min(1, bm * (0.45 + 0.55 * Math.min(1, bh)));
    }
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ the textures
let tile: THREE.DataTexture | null = null, page: THREE.DataTexture | null = null, done: Promise<void> = Promise.resolve();
const made = (d: Uint8Array, w: number, h: number, name: string) => { const t = new THREE.DataTexture(d as unknown as BufferSource, w, h, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.name = name; t.needsUpdate = true; return t; };
export function lunaTile() { if (!tile) { tile = made(tilePaint(), TILE, TILE, 'luna-lace'); tile.wrapS = tile.wrapT = THREE.RepeatWrapping; } return tile; }
/** her face: a rough coat at once, the fine one between frames */
export function lunaPage(skinHex: number) {
  if (page) return page;
  const d = new Uint8Array(PAGE.w * PAGE.h * 4), t = (page = made(d, PAGE.w, PAGE.h, 'luna-face')); t.colorSpace = THREE.SRGBColorSpace;
  for (const _ of pagePaint(d, skinHex, 4)) void _;
  done = (async () => { let t0 = performance.now(); for (const _ of pagePaint(d, skinHex)) { void _; if (performance.now() - t0 > 5) { await new Promise((go) => setTimeout(go)); t0 = performance.now(); } } t.needsUpdate = true; })();
  return t;
}
/** her face's fine paint is on (the pictures and the checks wait for it) */
export const lunaReady = () => done;
