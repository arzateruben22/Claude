// The comic page's print (ComicPage.tsx): a picture turned into ink, red and paper with halftone dots, once, on the canvas it
// is handed. Plain arithmetic over a small picture (640 px at most), so it costs a phone a few hundredths of a second.

const INK = [8, 7, 11], RED = [255, 20, 40], PAPER = [255, 253, 244];

/** how light every pixel is, 0..1, its own darkest and lightest spread over the whole range (a night drive prints as well as a day's) */
function light(d: Uint8ClampedArray, n: number) {
  const l = new Float32Array(n), bins = new Uint32Array(256);
  for (let i = 0; i < n; i++) { const v = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11); l[i] = v; bins[v | 0]++; }
  let lo = 0, hi = 255, a = 0; while (lo < 254 && (a += bins[lo]) < n * 0.03) lo++; a = 0; while (hi > lo + 1 && (a += bins[hi]) < n * 0.03) hi--;
  const k = 1 / Math.max(24, hi - lo); for (let i = 0; i < n; i++) l[i] = Math.min(1, Math.max(0, (l[i] - lo) * k));
  return l;
}
/** the lines: where the light changes sharply */
function edges(l: Float32Array, w: number, h: number) {
  const e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, gx = l[i + 1 - w] + 2 * l[i + 1] + l[i + 1 + w] - l[i - 1 - w] - 2 * l[i - 1] - l[i - 1 + w], gy = l[i + w - 1] + 2 * l[i + w] + l[i + w + 1] - l[i - w - 1] - 2 * l[i - w] - l[i - w + 1];
    e[i] = Math.abs(gx) + Math.abs(gy);
  }
  return e;
}
/** a dot's grid at 45 degrees, `c` pixels apart: 0 at a dot's middle, 1 between the dots */
const dot = (x: number, y: number, c: number) => { const u = (x + y) / c, v = (x - y) / c, a = u - Math.round(u), b = v - Math.round(v); return Math.sqrt(a * a + b * b) * 1.42; };

/** the frame of the drive: ink, red and paper only */
export function inkDrive(c: HTMLCanvasElement) {
  const g = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height; if (!g || !w || !h) return;
  const im = g.getImageData(0, 0, w, h), d = im.data, l = light(d, w * h), e = edges(l, w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const v = l[i], s = dot(x, y, 7);
    const p = e[i] > 1.05 ? (v > 0.6 ? PAPER : INK) : v > 0.74 ? PAPER : v > 0.46 ? (s < (0.8 - v) * 1.7 ? RED : PAPER) : v > 0.2 ? (s < (0.46 - v) * 3 ? INK : RED) : INK;
    d[i * 4] = p[0]; d[i * 4 + 1] = p[1]; d[i * 4 + 2] = p[2]; d[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
}

/** the driver: their own colours in a few flat steps, inked round, dots in the shade; the picture's plain background cut away */
export function inkDriver(c: HTMLCanvasElement) {
  const g = c.getContext('2d', { willReadFrequently: true }), w = c.width, h = c.height; if (!g || !w || !h) return;
  const im = g.getImageData(0, 0, w, h), d = im.data, n = w * h, l = light(d, n), e = edges(l, w, h);
  // the background: whatever can be walked to from the top and the sides without the colour jumping
  const out = new Uint8Array(n), todo: number[] = [];
  const near = (i: number, j: number) => Math.abs(d[i * 4] - d[j * 4]) + Math.abs(d[i * 4 + 1] - d[j * 4 + 1]) + Math.abs(d[i * 4 + 2] - d[j * 4 + 2]) < 14;
  const grey = (i: number) => Math.max(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) - Math.min(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) < 26 && d[i * 4 + 1] > 150;
  const add = (i: number) => { if (!out[i] && grey(i)) { out[i] = 1; todo.push(i); } };
  for (let x = 0; x < w; x++) add(x); for (let y = 0; y < h * 0.6; y++) { add(y * w); add(y * w + w - 1); }
  while (todo.length) { const i = todo.pop()!, x = i % w; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !out[j] && near(i, j)) add(j); }
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const o = i * 4; if (out[i]) { d[o + 3] = 0; continue; }
    const rim = (x > 1 && out[i - 2]) || (x < w - 2 && out[i + 2]) || (y > 1 && out[i - 2 * w]) || (y < h - 2 && out[i + 2 * w]);
    if (rim || e[i] > 0.95) { d[o] = INK[0]; d[o + 1] = INK[1]; d[o + 2] = INK[2]; continue; }
    const m = (d[o] + d[o + 1] + d[o + 2]) / 3, k = l[i] < 0.42 && dot(x, y, 6) < (0.42 - l[i]) * 2 ? 0.35 : 1.08;
    const f = (Math.max(1, Math.round(m / 42)) * 42 / Math.max(1, m)) * k;                    // (the light goes in steps, the colour stays the one it was)
    for (let q = 0; q < 3; q++) d[o + q] = Math.min(255, Math.max(0, (m + (d[o + q] - m) * 1.35) * f));
  }
  g.putImageData(im, 0, 0);
}
