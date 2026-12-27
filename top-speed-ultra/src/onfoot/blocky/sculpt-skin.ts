// The paint of Chad's sculpted head (sculpt.ts), computed texel by texel (no picture files): the face's front with its light
// stubble and the two lines between the brows, the sides and back with the hair's soft fade into the skin, the strands of the
// locks, and the mouth, closed in a small smirk or open. All of it goes in the face atlas's last row, which was plain white but
// for the point every body vertex samples: no new texture and no bigger one (faces.ts).
//   columns 0: the mouth, closed over open (half a cell each) · 1: the front · 2 to 4: white · 5, 6: the side and back · 7: strands
import type { V3 } from './geo';

const COLS = 8, CELL = 256, ROWS = 6, AH = ROWS * CELL, PAD = 8, Y0 = (ROWS - 1) * CELL;
let AW = COLS * CELL;
type Rect = { x: number; y: number; w: number; h: number };
const inset = (x: number, y: number, w: number, h: number): Rect => ({ x: x + PAD, y: Y0 + y + PAD, w: w - 2 * PAD, h: h - 2 * PAD });
/** where each part is in the atlas (pixels) */
export const SKIN_CELL = { mouth: inset(0, 0, 256, 128), open: inset(0, 128, 256, 128), front: inset(256, 0, 256, 256), side: inset(1280, 0, 512, 256), strand: inset(1792, 0, 256, 256) };
/** (2026-12-23) his page's own sheet, two columns in place of eight: his faces down the first, his head's paint down the second and along the last row.
 *  Called before anything is built or painted (faces.ts keepFaces) */
export function ownSheet() {
  AW = 2 * CELL;
  Object.assign(SKIN_CELL, { mouth: inset(256, -1280, 256, 128), open: inset(256, -1152, 256, 128), front: inset(256, -1024, 256, 256), strand: inset(256, -768, 256, 256), side: inset(0, 0, 512, 256) });
}
/** how far down the atlas (v) the open mouth is from the closed one */
export const MOUTH_V = 128 / AH;
/** the side's paint starts this far round from straight ahead (degrees) */
export const THETA0 = 23;
const FX = 116, FY: [number, number] = [-6, 262], MX = 64, MY: [number, number] = [28, 92], SY: [number, number] = [-36, 262];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a: number, b: number, f: number) => a + (b - a) * f;
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const uvOf = (r: Rect, a: number, b: number): [number, number] => [(r.x + clamp(a) * r.w) / AW, 1 - (r.y + (1 - clamp(b)) * r.h) / AH];
const theta = (p: V3) => (Math.atan2(Math.abs(p[0]), p[2]) * 180) / Math.PI;
const wob = (v: number) => { const m = ((v % 2) + 2) % 2; return m > 1 ? 2 - m : m; };
/** a point of the head to its place in the paint */
export const cellUV = {
  mouth: (p: V3) => uvOf(SKIN_CELL.mouth, (p[0] + MX) / (2 * MX), (p[1] - MY[0]) / (MY[1] - MY[0])),
  front: (p: V3) => uvOf(SKIN_CELL.front, (p[0] + FX) / (2 * FX), (p[1] - FY[0]) / (FY[1] - FY[0])),
  side: (p: V3) => uvOf(SKIN_CELL.side, (theta(p) - THETA0) / (180 - THETA0), (p[1] - SY[0]) / (SY[1] - SY[0])),
  strand: (p: V3) => uvOf(SKIN_CELL.strand, 0.3 + 0.4 * wob(theta(p) / 40), 0.5 + 0.4 * Math.sin(p[1] / 60)),
  /** a lock's own paint: across it and along it (its grid's points are matched by identity) */
  lock(grid: V3[][], along: number[][], shift: number): (p: V3) => [number, number] {
    const g = grid as V3[][] & { uv?: (p: V3) => [number, number] };
    if (g.uv) return g.uv;
    const m = new Map<V3, [number, number]>(); let len = 0;
    grid.forEach((c, i) => { if (i) { const a = grid[i - 1][c.length >> 1], b = c[c.length >> 1]; len += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); } c.forEach((p, j) => m.set(p, uvOf(SKIN_CELL.strand, lerp(shift * 0.55, shift * 0.55 + 0.42, j / (c.length - 1)), wob(shift + len / 260)))); });
    void along;
    return (g.uv = (p) => m.get(p)!);
  },
};

// ------------------------------------------------------------------------------------------------ the painter
const hash = (x: number, y: number) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
type C = [number, number, number];
const mix = (a: C, b: C, f: number): C => [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
const tableOf = (T: [number, number][], x: number) => { let i = 0; while (i < T.length - 2 && T[i + 1][0] < x) i++; const [a, b] = [T[i], T[i + 1]]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); };
/** where the fade is skin and where it is full hair (y), by how far round from straight ahead */
const FADE0: [number, number][] = [[45, 176], [58, 162], [78, 150], [95, 138], [112, 106], [130, 76], [148, 54], [165, 43], [180, 40]], FADE1: [number, number][] = [[45, 191], [58, 183], [78, 194], [95, 204], [112, 188], [130, 162], [148, 144], [165, 134], [180, 132]];
/** the stubble: how thick at (degrees round, y) */
const beard = (th: number, y: number) => {
  const side = 1 - smooth(70, 84, th), top = lerp(92, 128, smooth(20, 62, th));
  return side * (1 - smooth(top - 26, top + 6, y)) * smooth(-14, 6, y);
};
const px = (v: number) => clamp(Math.round(v), 0, 255);
/** a face colour with its stubble: a faint grey cast and fine dots, `k` texels to a picture pixel */
function stubbled(c: C, th: number, y: number, X: number, Y: number): C {
  const b = beard(th, y); if (b <= 0) return c;
  let o = mix(c, [c[0] * 0.78, c[1] * 0.82, c[2] * 0.87], b * 0.7);
  const h = hash(X, Y * 7 + 3); if (h < 0.1 * b) o = mix(o, [92, 80, 72], 0.1 + 0.2 * hash(X + 9, Y));
  return o;
}
/** the skin's tone by how far round (degrees): the front takes most of any light and washes out, the sides and neck least and
 *  redden, so the front is painted a little deeper and the sides a little lighter, to read as one skin */
const even = (c: C, th: number): C => { const f = smooth(36, 72, th); return [c[0] * lerp(0.985, 1.035, f), c[1] * lerp(0.945, 1.08, f), c[2] * lerp(0.93, 1.13, f)]; };
const hexC = (h: number): C => [(h >> 16) & 255, (h >> 8) & 255, h & 255];

/** a rectangle of the atlas, and its colours: W by H of them (fewer than its pixels in the first coat) */
export interface Patch { x: number; y: number; w: number; h: number; W: number; H: number; rgb: Uint8ClampedArray }
/** the paint: patches of the atlas with their margins (RGBA), a few rows at a time (`null` between them), so that whoever draws
 *  them can let frames through; `step`: one colour to that many texels each way, a quick first coat to be drawn stretched */
export function* skinPaint(skinHex: number, hairHex: number, step = 1): Generator<Patch | null> {
  const skin = hexC(skinHex), hair = mix(hexC(hairHex), [40, 38, 42], 0.5);
  const paint = function* (r: Rect, f: (a: number, b: number, X: number, Y: number) => C): Generator<Patch | null> {
    const x = r.x - PAD, y = r.y - PAD, w = r.w + 2 * PAD, h = r.h + 2 * PAD, W = Math.ceil(w / step), H = Math.ceil(h / step), d = new Uint8ClampedArray(W * H * 4);
    for (let j = 0; j < H; j++) { if (step === 1 && j % 12 === 11) yield null; for (let i = 0; i < W; i++) { const c = f(clamp(((i + 0.5) * step - PAD) / r.w), 1 - clamp(((j + 0.5) * step - PAD) / r.h), i * step, j * step), k = (j * W + i) * 4; d[k] = px(c[0]); d[k + 1] = px(c[1]); d[k + 2] = px(c[2]); d[k + 3] = 255; } }
    yield { x, y, w, h, W, H, rgb: d };
  };
  const warm = (c: C, f: number): C => mix(c, [c[0] * 0.98, c[1] * 0.86, c[2] * 0.8], f);
  const face = (x: number, y: number, X: number, Y: number): C => {
    const th = (Math.atan2(Math.abs(x), 160) * 180) / Math.PI ; let c = even(skin, th);
    // a little warmth on the cheeks and the nose's tip; shade under the nose, beside it, and under the lower lip
    c = warm(c, 0.4 * Math.exp(-(((Math.abs(x) - 62) / 26) ** 2) - ((y - 104) / 20) ** 2) + 0.3 * Math.exp(-((x / 20) ** 2) - ((y - 101) / 9) ** 2));
    const dk = 0.02 * Math.exp(-((x / 26) ** 2) - ((y - 89) / 4) ** 2) + 0.16 * Math.exp(-(((Math.abs(x) - 30) / 6) ** 2) - ((y - 103) / 9) ** 2) + 0.16 * Math.exp(-((x / 26) ** 2) - ((y - 54) / 5) ** 2)
      + 0.06 * Math.exp(-(((Math.abs(x) - 13) / 5) ** 2) - ((y - 91) / 2.4) ** 2);
    // the two lines between the brows; the crease under the glasses; the cleft
    const fr = 0.3 * Math.exp(-(((Math.abs(x) - 11.5) / 2.2) ** 2)) * smooth(174, 180, y) * (1 - smooth(186, 197, y)), gl = 0.2 * Math.exp(-(((y - 117) / 7) ** 2)) * smooth(16, 26, Math.abs(x)) * (1 - smooth(96, 112, Math.abs(x)));
    const br = 0.24 * smooth(165, 173, y) * (1 - smooth(176, 184, y)) * (1 - smooth(96, 106, Math.abs(x))), hl = 0.34 * smooth(224, 242, y), cl = 0.16 * Math.exp(-((x / 2.6) ** 2) - ((y - 20) / 6) ** 2);
    const k = 1 - Math.min(0.6, dk + fr + (gl + br + hl) * (1 - smooth(48, 74, Math.abs(x))) + cl);
    c = [c[0] * lerp(1, k, 0.82), c[1] * k, c[2] * lerp(1, k, 1.08)];
    // (the hair's edge on the forehead: a dip where it parts)
    const line = 241.5 + 5 * Math.exp(-(((Math.abs(x - 8) - 60) / 26) ** 2)) - 7 * Math.exp(-(((x - 8) / 26) ** 2));
    return mix(stubbled(c, th, y, X, Y), [hair[0] * 0.6, hair[1] * 0.6, hair[2] * 0.6], smooth(line - 0.8, line + 0.8, y));
  };
  const lipLine = (x: number) => 69.4 + 0.012 * x + 5.8 * smooth(30, 54, x) + 0.9 * smooth(-36, -50, x);
  const mouth = (open: boolean) => (a: number, b: number, X: number, Y: number): C => {
    const x = -MX + a * 2 * MX, y = MY[0] + b * (MY[1] - MY[0]); let c = face(x, y, X, Y);
    const w = 47, e = clamp(1 - (Math.abs(x - 1) / w) ** 2.4), m = lipLine(x), ends = smooth(w + 3, w - 5, Math.abs(x - 1));
    const lo: C = [skin[0] * 0.86, skin[1] * 0.68, skin[2] * 0.62], hi: C = [skin[0] * 0.8, skin[1] * 0.6, skin[2] * 0.54];
    const gap = open ? 9 * Math.sqrt(e) : 0, top = m + gap * 0.35, bot = m - gap;
    // the lips: just a warmer skin, the lower one catching a little light
    c = mix(c, hi, 0.55 * e * smooth(top + 6.5, top + 3.5, y) * smooth(top - 1, top + 0.5, y));
    c = mix(c, lo, 0.6 * e * smooth(bot - 8.5, bot - 5, y) * smooth(bot + 1, bot - 0.5, y));
    c = mix(c, [255, 226, 205], 0.22 * e * Math.exp(-(((y - bot + 4.5) / 1.6) ** 2) - ((x - 4) / 22) ** 2));
    if (open) {
      const ins = smooth(bot - 0.4, bot + 0.6, y) * smooth(top + 0.4, top - 0.6, y) * ends;
      const teeth = smooth(top - 5.2, top - 4.4, y) * smooth(38, 34, Math.abs(x - 1)), tongue = Math.exp(-((x / 20) ** 2) - ((y - bot - 1) / 2.6) ** 2);
      c = mix(c, mix(mix([44, 18, 18], [150, 74, 70], tongue * 0.8), [240, 236, 228], teeth), ins);
      c = mix(c, [70, 34, 28], 0.8 * ends * Math.exp(-(((y - top) / 0.9) ** 2)));
    } else {
      const lw = lerp(1, 2.1, Math.sqrt(e)); c = mix(c, [14, 8, 8], 0.99 * ends * Math.exp(-(((y - m) / lw) ** 4)));
      // the smirk's crease at his left corner, a small shade at the other
      c = mix(c, [120, 72, 56], 0.3 * Math.exp(-(((x - 51.5 - (y - 78) * 0.12) / 1.8) ** 2) - ((y - 78) / 6) ** 2) + 0.35 * Math.exp(-(((x + 47) / 2) ** 2) - ((y - 71) / 3) ** 2));
    }
    return c;
  };
  const side = (a: number, b: number, X: number, Y: number): C => {
    const th = THETA0 + a * (180 - THETA0), y = SY[0] + b * (SY[1] - SY[0]); let c: C = stubbled(even(skin, th), th * 0.9, y, X >> 1, Y);
    // the ear's shade on the skin behind it
    c = mix(c, [c[0] * 0.8, c[1] * 0.68, c[2] * 0.6], 0.5 * Math.exp(-(((th - 90) / 7) ** 2)) * smooth(92, 104, y) * (1 - smooth(150, 172, y)));
    const y0 = tableOf(FADE0, th), y1 = tableOf(FADE1, th), front = smooth(44.4, 45.8, th);
    // the clippers' fade: thicker and thicker short hairs, lying back and down
    const lay = noise((X + Y * 0.55) * 0.55, (Y - X * 0.18) * 0.12) - 0.5, d = clamp((y - y0) / (y1 - y0) + lay * 0.13 * smooth(y0, y0 + 30, y)), k = (d * d * (3 - 2 * d)) * front;
    const st = 0.8 + 0.5 * noise((X + Y * 0.55) * 0.8 + 40, (Y - X * 0.18) * 0.1);
    // (the corner of the forehead: the hairline comes down to the temple in a round)
    const cor = 1 - clamp((th - 33) / 14), corner = smooth(-0.9, 0.9, y - (209 + 32 * Math.sqrt(Math.max(0, 1 - (1 - cor) ** 2)))) * (1 - front);
    // (short dark hairs over skin read grey, not brown)
    const gr = (c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15) * 0.97, g1: C = mix(c, [gr * 1.03, gr, gr * 0.97], 0.75 * smooth(0.05, 0.5, k));
    return mix(g1, [hair[0] * st, hair[1] * st, hair[2] * st], Math.max(k * 0.985, corner));
  };
  const strand = (_a: number, _b: number, X: number, Y: number): C => {
    const w = X + 2.2 * Math.sin(Y / 41) + 1.1 * Math.sin(Y / 17 + 2), n = 0.5 * noise(w * 0.62, Y * 0.012) + 0.32 * noise(w * 0.24 + 70, Y * 0.01) + 0.18 * noise(w * 1.1 + 20, Y * 0.02), v = 255 * clamp(0.6 + 0.5 * smooth(0.2, 0.8, n), 0.3, 1);
    return [v, v, v];
  };
  yield* paint(SKIN_CELL.mouth, mouth(false)); yield* paint(SKIN_CELL.open, mouth(true)); yield* paint(SKIN_CELL.front, (a, b, X, Y) => face(-FX + a * 2 * FX, FY[0] + b * (FY[1] - FY[0]), X, Y)); yield* paint(SKIN_CELL.side, side); yield* paint(SKIN_CELL.strand, strand);
}
