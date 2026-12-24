// Luna's paint (owner, 2026-12-22: "That's the girl version and the name will be be Luna"; brief owner-refs/briefs/
// luna-2026-12-22.md), all computed here, no picture files, and only made when she is first drawn:
//   the page   1024 x 512: one half of her face (the other half is its mirror): the skin with its make-up, the eye and brow
//              open, closed and with a heart, the mouth closed and open; and how wet each place is (a)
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
/** plain colour's second number: which stuff it is (a metre or two of room for each: what is painted there moves within it) */
export const STUFF = { plain: 0.5, pearl: 2, gold: 4.5, satin: 6.5 } as const;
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
export const EYE = [[10.9, 61.6, 61.9], [12.5, 61.5, 65.2], [15, 61.4, 68.8], [18, 61.3, 71.8], [21, 61.3, 73.7], [25, 61.4, 74.9], [29, 61.9, 75], [33, 63.7, 74.5], [36, 66.4, 73.6], [38.6, 69.8, 72.7], [40, 71.6, 72]];
/** its two corners */
export const EX = [10.9, 40] as const;
/** the liner's upper edge over the lid, and the middle of its wing past the corner */
export const linerTop = (x: number) => at(EYE, Math.max(EX[0], Math.min(EX[1], x)), 2) + lerp(0.7, 3.7, smooth(11, 24, x)) + 1.4 * smooth(26, 40, x);
export const WING = (x: number) => 73.6 + (x - 40) * 0.36 + 0.014 * (x - 40) ** 2;
/** the brow: x; its bottom; its top */
const BROW = [[9.6, 81.6, 86], [11, 80.6, 87.8], [15, 81.5, 89.6], [20, 83.6, 91.2], [25, 85.8, 93], [30, 88, 94.7], [34, 89.8, 95.7], [38, 90.7, 95.6], [42, 90.3, 93.8], [45, 89, 91.2], [47.4, 87.6, 88.3]];
/** the lips: x; the upper lip's top; the line they meet on; the lower lip's bottom */
export const LIPS = [[0, 33.8, 28.4, 17.2], [2.4, 34.6, 28.3, 17.2], [5.2, 36, 28.4, 17.5], [8.5, 35.4, 28.7, 18.2], [12, 33.7, 29, 19.7], [15.5, 32.5, 29.5, 22.4], [18.6, 32, 30.4, 26], [20.8, 32.2, 31.4, 29.2], [22.6, 33.1, 32.9, 32.4]];
const IRIS = { x: 24.6, y: 68.4, r: 6.9 };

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

/** how wet skin is on the page (luna.ts) */
export const DRY = 0.4;
type State = 'open' | 'shut' | 'heart' | 'talk';
function painter(skinHex: number) {
  const skin = hexC(skinHex), INK: C = [15, 11, 12];
  // how wet the last point drawn is (the page's fourth number: 0 ink, DRY skin, 0.72 lips, 1 the eye): luna.ts lights it by this
  let wet = DRY; const damp = (k: number, f: number) => { wet = lerp(wet, k, Math.max(0, Math.min(1, f))); };
  const base = (x: number, y: number): C => {
    // (even skin: the light does the modelling. Blush on the cheeks, warmth at the nose, the chin and the hairline, no contour)
    let c = skin; const X = Math.abs(x); wet = DRY;
    c = mix(c, [232, 116, 88], 0.3 * G(X - 40, 11) * G(y - 47 - (X - 41) * 0.3, 10));
    c = mix(c, [226, 124, 92], 0.14 * G(x, 9) * G(y - 41, 4) + 0.12 * smooth(110, 127, y) + 0.16 * smooth(38, 47, X) * smooth(58, 78, y));
    c = mix(c, [255, 190, 156], 0.24 * G(x, 5) * G(y - 49, 5) + 0.12 * G(x, 5) * G(y - 66, 14));
    // (what faces down gets light back from below, as in the picture: her jaw and the nose's underside are never brown)
    c = mix(c, [250, 172, 132], 0.5 * smooth(30, 8, y) * smooth(4, 26, X + y) + 0.6 * G(x, 9) * G(y - 41, 2.6));
    // the nostrils, the wings' soft crease, the shade under the lower lip
    c = mix(c, [132, 62, 44], 0.72 * smooth(1.15, 0.3, Math.hypot((X - 5.4 - (y - 41.6) * 0.5) / 2.5, (y - 41.7 - (X - 5.4) * 0.12) / 1.25)));
    c = mix(c, [198, 106, 76], 0.36 * G(Math.hypot(X - 6.6, (y - 44) * 0.95) - 3.9, 1) * smooth(7, 9.6, X) * smooth(40, 42, y) + 0.26 * G(X - 4, 5) * G(y - 39.2, 1.1));
    c = mix(c, [200, 108, 80], 0.3 * G(x, 9) * G(y - 14.4, 1.9) + 0.1 * G(x, 1.6) * smooth(34.6, 36, y) * smooth(40, 38, y));
    return c;
  };
  const lids = (x: number) => { const k = Math.max(EX[0], Math.min(EX[1], x)); return [at(EYE, k, 1), at(EYE, k, 2)]; };
  const brow = (x: number, y: number, c: C): C => {
    if (x < 7.6 || x > 49.6 || y < 77 || y > 99) return c;
    const k = Math.max(9.6, Math.min(47.4, x)), b = at(BROW, k, 1), t = at(BROW, k, 2), u = (y - b) / Math.max(0.5, t - b);
    // single hairs: they stand up at its start, lie out along it, and come down over its tail; how many there are thins to nothing at
    // its edges and its two ends, so no edge of it is cut
    const an = lerp(1.15, -0.42, smooth(9, 34, x)) + 0.35 * (0.5 - u), ca = Math.cos(an), sa = Math.sin(an), p = -x * sa + y * ca, q = x * ca + y * sa;
    const hair = 0.62 * noise(p * 1.9 + 60, q * 0.24 + 40) + 0.38 * noise(p * 3.3 + 160, q * 0.4 + 90);
    const full = smooth(-0.17, 0.2, u) * smooth(1.17, 0.82, u) * smooth(8.2, 13.4, x + 1.6 * G(u - 0.35, 0.4)) * smooth(49.4, 43.5, x);
    const inside = smooth(0.02, 0.5, full * 1.4 - hair * 0.55) * smooth(0, 0.1, full); damp(0.12, inside);
    return mix(c, mix([40, 29, 28], [60, 44, 41], 0.8 * smooth(0.4, 0.9, hair) + 0.3 * smooth(20, 10, x)), inside * 0.97);
  };
  /** lashes drawn on the skin: `n` of them along the lid between two places, each a fine curve that thins to nothing */
  const fringe = (x: number, y: number, root: (x: number) => number, down: number, x0: number, x1: number, step: number, len: (x: number) => number): number => {
    let k = 0; const i0 = Math.floor((x - 5 - x0) / step), i1 = Math.ceil((x + 2 - x0) / step);
    for (let i = Math.max(0, i0); i <= i1; i++) {
      const r = hash(i, 71), rx = x0 + (i + 0.7 * (r - 0.5)) * step; if (rx > x1) break;
      const l = len(rx) * (0.62 + 0.6 * hash(i, 37)), t = (down * (y - root(rx))) / l; if (t < -0.05 || t > 1) continue;
      const out = (0.25 + 0.75 * smooth(14, 36, rx)) * l * (0.35 * t + 0.6 * t * t) + (r - 0.5) * 1.1 * t, d = Math.abs(x - rx - out);
      k = Math.max(k, smooth(0.42 * (1 - t) + 0.22, 0.05, d) * smooth(1, 0.7, t));
    }
    return k;
  };
  const eye = (x: number, y: number, st: State): C => {
    let c = base(x, y); const [lo, up] = lids(x);
    // the lid: warm shadow over the liner that melts up to the brow, a fine crease in it, a little light on its middle
    const lt = linerTop(x), crease = lt + lerp(2, 3.2, smooth(13, 26, x)), over = smooth(11, 17, x) * smooth(50, 41, x);
    c = mix(c, [168, 84, 58], over * (0.44 * smooth(lt + 10, lt, y) * smooth(lo - 1, lo + 1, y) + (st === 'shut' ? 0.2 * smooth(41, 34, x) : 0.42) * G(y - crease, st === 'shut' ? 1.3 : 0.8)));
    c = mix(c, [255, 190, 150], (st === 'shut' ? 0 : over * 0.4) * G(x - 24, 8) * G(y - lt - 1.1, 0.8) + 0.24 * over * G(x - 34, 9) * G(y - lt - 9, 2.6));
    c = mix(c, [186, 100, 70], 0.4 * G(x - 11, 3.8) * G(y - 74, 7) + 0.1 * G(y - lo + 2.4, 1.6) * smooth(12, 18, x) * smooth(43, 36, x));
    const wing = () => {
      // the liner: thin at the inner corner, thick over the eye, drawn on past the outer corner to a point
      let k = x > 10.4 && x < 41.4 ? smooth(up - 0.5, up - 0.05, y) * smooth(lt + 0.45, lt - 0.4, y) * smooth(10.4, 11.6, x) * smooth(41.4, 40.6, x) : 0;
      if (x > 37) k = Math.max(k, band(y - WING(x), lerp(2.8, 0.1, smooth(38.5, 50.5, x)), 0.45) * smooth(50.6, 49, x) * smooth(37, 39.4, x));
      return k;
    };
    const ink = (k: number) => { damp(0, k); c = mix(c, INK, k); };
    if (st === 'shut') {
      // (the lid down: round and full over the eye, its liner along the lower lid's line in one soft curve, the lashes under it)
      const X = Math.max(11, Math.min(43, x)), l = 65.4 - 3.4 * Math.sin(((X - 11) / 32) * Math.PI) ** 0.8 + 6.4 * smooth(26, 43, X), full = smooth(11, 15, x) * smooth(44, 40, x);
      c = mix(c, [206, 116, 84], full * 0.34 * smooth(l + 5.5, l, y) * smooth(l - 0.4, l + 0.4, y));
      c = mix(c, [255, 188, 148], full * 0.4 * G(x - 25, 8) * G(y - l - 6.4, 2.4));
      ink(Math.max(x > 10.6 && x < 44 ? band(y - l, lerp(0.45, 1.5, smooth(12, 32, x)) * smooth(44, 41, x) * smooth(10.6, 12.5, x), 0.4) * smooth(10.6, 12.4, x) * smooth(44, 43, x) : 0, x > 41 ? band(y - lerp(l, WING(x), smooth(41, 45, x)), lerp(1.6, 0.1, smooth(41, 50, x)), 0.4) * smooth(50, 48.6, x) : 0));
      return brow(x, y, c);
    }
    if (st === 'heart') {
      const hx = Math.abs(x - 25.6) / 10.4, hy = (y - 66.6) / 9.6, h = Math.hypot(hx, hy - 0.72 * Math.sqrt(hx + 0.02) + 0.06) - 0.92, k = smooth(0.02, -0.04, h);
      ink(wing() * smooth(33, 38, x)); damp(0.9, k);
      c = mix(c, [120, 12, 36], smooth(0.13, 0.07, h)); c = mix(c, mix([214, 26, 66], [255, 92, 122], smooth(-0.6, 0.8, hy)), k);
      c = mix(c, [255, 255, 255], 0.92 * smooth(1.2, 0.8, Math.hypot((x - 21) / 1.9, (y - 72.4) / 1.2)));
      return brow(x, y, c);
    }
    if (x > 10.6 && x < 40.6) {
      const inside = smooth(lo - 0.25, lo + 0.25, y) * smooth(up + 0.25, up - 0.25, y);
      if (inside > 0) {
        // the white: a ball, so it goes warm and dim toward its corners and under the lid
        let e: C = mix([238, 228, 224], [186, 158, 152], Math.min(1, 0.8 * G(x - 11.5, 3) + 0.75 * smooth(33, 40.5, x) + 0.25 * smooth(4.2, 0, y - lo)));
        e = mix(e, [206, 122, 108], 0.75 * smooth(13.4, 11.4, x));
        const dx = x - IRIS.x, dy = y - IRIS.y, r = Math.hypot(dx, dy) / IRIS.r, an = Math.atan2(dy, dx);
        e = mix(e, [120, 92, 88], 0.45 * smooth(1.35, 1, r));
        if (r < 1.14) {
          // the iris: fibres from the pupil out, dark where the light comes in, glowing where it comes through (below), a soft dark rim
          const ray = noise(an * 6 + 40, r * 1.6) * 0.45 + noise(an * 15 + 90, r * 2.4) * 0.35 + noise(an * 31 + 190, 3) * 0.2, low = smooth(0.45, -0.85, dy / IRIS.r + 0.12 * (dx / IRIS.r));
          let i: C = mix([62, 29, 13], [100, 53, 23], smooth(0.4, 0.8, r) * (0.55 + 0.7 * ray));
          i = mix(i, [150, 84, 36], low * smooth(0.42, 0.66, r) * smooth(1.02, 0.72, r) * (0.35 + 0.95 * ray));
          i = mix(i, [58, 27, 13], 0.8 * smooth(0.1, 0.95, dy / IRIS.r));
          i = mix(i, [22, 10, 8], smooth(0.78, 0.97, r)); i = mix(i, [5, 3, 4], smooth(0.56, 0.43, r));
          e = mix(e, i, smooth(1.09, 0.95, r));
        }
        // the lid's shadow over the eye; the wet light in it: a window's, high on the pupil's edge, its glow below on the other side
        e = mix(e, [20, 11, 11], 0.82 * smooth(up - 4.6, up - 0.1, y) ** 1.4);
        const cx = x - IRIS.x + 1.7, cy = y - IRIS.y - 2.9;
        e = mix(e, [255, 255, 255], 0.99 * smooth(1.2, 0.8, ((Math.abs(cx + cy * 0.12) / 1.55) ** 2.6 + (Math.abs(cy) / 1.5) ** 2.6) ** (1 / 2.6)) + 0.3 * smooth(1.5, 0.3, Math.hypot((x - IRIS.x - 2.9) / 1.1, (y - IRIS.y + 3.1) / 0.8)));
        e = mix(e, [255, 226, 214], 0.38 * G(y - lo - 0.55, 0.3) * smooth(13, 16, x) * smooth(37, 32, x) + 0.6 * G(x - 12.4, 0.5) * G(y - 62.6, 0.4));
        c = mix(c, e, inside); damp(1, inside * smooth(up, up - 1.6, y));
      }
      // the lower lid's line: fine and brown inside, dark and thicker outward
      ink((0.35 + 0.65 * smooth(17, 30, x)) * band(y - lo + 0.3, 0.3 + 1.05 * smooth(26, 39, x), 0.45) * smooth(11.5, 16, x));
    }
    if (y < lo + 0.6 && y > lo - 6 && x > 15 && x < 46) ink(0.9 * fringe(x, y, (v) => lids(v)[0], -1, 18, 39.5, 1.25, (v) => lerp(1.3, 3.6, smooth(19, 35, v))));
    ink(wing());
    return brow(x, y, c);
  };
  const mouth = (x: number, y: number, st: State): C => {
    let c = base(x, y); const k = Math.min(22.6, x), talk = st === 'talk';
    let top = at(LIPS, k, 1), m = at(LIPS, k, 2), bot = at(LIPS, k, 3); const e = Math.max(0, 1 - (k / 22.6) ** 2.2);
    const gap = talk ? 5.6 * Math.sqrt(e) * smooth(22, 17, k) : 0, u0 = m + gap * 0.16, l0 = m - gap; if (talk) { top += 0.5 * e; bot -= 2.8 * e; }
    // the corner's shade and the smile's line past it; the light on the edge over the upper lip
    c = mix(c, [168, 84, 60], 0.42 * G(x - 23.2, 1.1) * G(y - 33.5 - (x - 22.6) * 0.8, 1)); c = mix(c, [255, 196, 160], 0.1 * G(y - top - 0.9, 0.7) * smooth(22, 14, x));
    const deep: C = [112, 20, 26], up: C = [158, 44, 42], low: C = [182, 54, 52], wide = smooth(22.9, 21.9, x);
    const inUp = smooth(top + 0.35, top - 0.4, y) * smooth(u0 - 0.2, u0 + 0.2, y) * wide, inLow = smooth(bot - 0.4, bot + 0.35, y) * smooth(l0 + 0.2, l0 - 0.2, y) * wide;
    // satin: fine creases that run over the lips, a soft light along the bow and a fuller one on the lower lip
    const fine = noise(x * 1.7 + 0.06 * x * (y - m), y * 0.13 + 9) * 0.6 + noise(x * 3.6 + 40, y * 0.2 + 5) * 0.4, lm = (l0 + bot) / 2;
    c = mix(c, mix(mix(up, deep, 0.62 * smooth(u0 + 2.8, u0, y) + 0.3 * smooth(14, 22, x) + 0.16 * (fine - 0.4)), [222, 104, 92], 0.34 * G(y - top + 1.3, 0.9) * G(x - 6, 6)), inUp);
    let lc = mix(low, deep, 0.5 * smooth(l0 - 1.8, l0, y) + (talk ? 0.12 : 0.34) * smooth(bot + 2.4, bot, y) + 0.32 * smooth(12, 22, x) + 0.2 * (fine - 0.35));
    lc = mix(lc, [226, 108, 98], 0.36 * G(y - lm - 0.8, 2) * G(x, 11)); lc = mix(lc, [255, 226, 218], 0.8 * G(y - lm - 1.9, 0.75) * G(x - 4.6, 2.5) * (0.55 + 0.6 * fine)); c = mix(c, lc, inLow);
    damp(0.72, Math.max(inUp, inLow));
    if (talk) {
      // (the teeth: one soft row, rounder to the sides, in the lip's shade; the tongue under them)
      const ins = smooth(l0 - 0.1, l0 + 0.4, y) * smooth(u0 + 0.1, u0 - 0.4, y) * smooth(21.2, 19, x), q = (x + 1.75) / 3.5, tq = Math.abs(q - Math.round(q)) * 2, tl = u0 - (2.7 - 0.022 * x * x * 0.4) * (1 - 0.1 * (1 - tq) ** 4);
      const tooth = mix([246, 238, 228], [176, 140, 130], Math.min(1, 0.55 * smooth(u0 - 1.3, u0, y) + 0.8 * smooth(9, 16, x) + 0.22 * smooth(0.22, 0, tq)));
      c = mix(c, mix(mix([44, 12, 15], [186, 84, 84], 0.85 * G(x, 9) * smooth(l0 + 2.6, l0 + 0.4, y)), tooth, smooth(tl - 0.25, tl + 0.25, y) * smooth(16.6, 14.6, x)), ins); damp(0.8, ins);
    } else c = mix(c, [64, 9, 14], 0.85 * band(y - m, 0.3 + 0.15 * G(x, 5), 0.5) * smooth(24, 21.4, x));
    return c;
  };
  return { base, eye, mouth, wet: () => wet };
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
      const w = px(P.wet() * 255);
      for (let b = 0; b < step; b++) for (let a = 0; a < step; a++) { const k = ((j + b) * PAGE.w + i + a) * 4; if (i + a < PAGE.w && j + b < PAGE.h) { out[k] = px(c[0]); out[k + 1] = px(c[1]); out[k + 2] = px(c[2]); out[k + 3] = w; } }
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
export function lunaTile() { if (!tile) { tile = made(tilePaint(), TILE, TILE, 'luna-lace'); tile.anisotropy = 2; tile.wrapS = tile.wrapT = THREE.RepeatWrapping; } return tile; }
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
