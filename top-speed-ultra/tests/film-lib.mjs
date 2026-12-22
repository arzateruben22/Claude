// Filming a page one frame at a time, and measuring what is in the frames (tests/menu-cars-hd.mjs).
//
// FILM is an init script: it puts a clock the test turns by hand under the page's timers, animation frames,
// performance.now and CSS transitions. While the film is off the page runs as it always does. While it is on, time stands
// still until step(ms): so a swipe can be filmed a 60th of a second at a time however slow the machine is, each frame
// exactly what a player's phone shows at that moment (what takes real time, a decode or a shader, is let finish between
// frames). It also counts every canvas the page makes, for what they hold in memory (width x height x 4 each).
import { inflateSync } from 'node:zlib';

export const FILM = () => {
  if (window.__film) return;
  const w = window, R = { raf: w.requestAnimationFrame.bind(w), caf: w.cancelAnimationFrame.bind(w), st: w.setTimeout.bind(w), ct: w.clearTimeout.bind(w), now: performance.now.bind(performance) };
  let on = false, v = 0, shift = 0, seq = 1;
  const T = new Map(), F = new Map();   // timers and animation frames waiting
  const now = () => (on ? v : R.now() + shift);
  const run = (fn, a) => { try { fn(...a); } catch (e) { R.st(() => { throw e; }, 0); } };   // (an error is still the page's)
  const arm = (id) => { const e = T.get(id); if (!e) return; e.nat = R.st(() => { if (!T.has(id)) return; if (e.every !== undefined) { e.due = now() + e.every; arm(id); } else T.delete(id); run(e.fn, e.args); }, Math.max(0, e.due - now())); };
  const armF = (id) => { const e = F.get(id); if (!e) return; e.nat = R.raf(() => { if (F.delete(id)) run(e.fn, [now()]); }); };
  w.setTimeout = (fn, ms, ...args) => { if (typeof fn !== 'function') return R.st(fn, ms, ...args); const id = seq++; T.set(id, { fn, args, due: now() + Math.max(0, +ms || 0) }); if (!on) arm(id); return id; };
  w.setInterval = (fn, ms, ...args) => { const id = seq++, every = Math.max(4, +ms || 0); T.set(id, { fn, args, every, due: now() + every }); if (!on) arm(id); return id; };
  w.clearTimeout = w.clearInterval = (id) => { const e = T.get(id); if (e) { R.ct(e.nat); T.delete(id); } };
  w.requestAnimationFrame = (fn) => { const id = seq++; F.set(id, { fn }); if (!on) armF(id); return id; };
  w.cancelAnimationFrame = (id) => { const e = F.get(id); if (e) { if (e.nat) R.caf(e.nat); F.delete(id); } };
  performance.now = now;
  const settle = () => new Promise((r) => R.raf(() => R.raf(() => R.st(r, 0))));   // (React commits, the layout, a scroll's event, a paint)
  const anims = () => { for (const a of document.getAnimations()) { if (a.__t0 === undefined) { a.__t0 = v - (Number(a.currentTime) || 0); a.pause(); } const end = Number(a.effect?.getComputedTiming().endTime ?? 0), t = v - a.__t0; if (t >= end) { try { a.finish(); } catch { a.currentTime = end; } } else a.currentTime = t; } };
  w.__film = {
    get on() { return on; }, settle,
    start() { if (on) return; v = R.now() + shift; on = true; for (const e of T.values()) R.ct(e.nat); for (const e of F.values()) if (e.nat) R.caf(e.nat); for (const a of document.getAnimations()) { a.__t0 = v - (Number(a.currentTime) || 0); a.pause(); } },
    async step(ms) {
      const to = v + ms;
      for (let k = 0; k < 4000; k++) { let id = 0, due = Infinity; for (const [i, e] of T) if (e.due < due) { due = e.due; id = i; } if (due > to) break; const e = T.get(id); v = Math.max(v, due); if (e.every !== undefined) e.due = v + e.every; else T.delete(id); run(e.fn, e.args); }
      v = to;
      const cbs = [...F.values()]; F.clear(); for (const e of cbs) run(e.fn, [v]);
      await settle(); anims(); await settle();
    },
    stop() { if (!on) return; shift = v - R.now(); on = false; for (const a of document.getAnimations()) if (a.__t0 !== undefined && a.playState === 'paused') { delete a.__t0; a.play(); } for (const id of [...T.keys()]) arm(id); for (const id of [...F.keys()]) armF(id); },
  };
  // the canvases (a WeakRef each: one the page has dropped goes with the next collection, and is not counted)
  const all = [], add = (c) => { all.push(new WeakRef(c)); return c; };
  const ce = document.createElement.bind(document), cn = document.createElementNS.bind(document);
  document.createElement = (n, o) => { const e = ce(n, o); return String(n).toLowerCase() === 'canvas' ? add(e) : e; };
  document.createElementNS = (s, n, o) => { const e = cn(s, n, o); return String(n).toLowerCase() === 'canvas' ? add(e) : e; };
  if (w.OffscreenCanvas) { const O = w.OffscreenCanvas; w.OffscreenCanvas = class extends O { constructor(a, b) { super(a, b); add(this); } }; }
  /** every live canvas's memory but the game's own drawing buffer and a test's own (`__test`), in bytes: all of them, and those
   *  that show or hold the cars */
  w.__canvasMemory = () => {
    w.gc?.();
    const g = w.__game, main = g?.renderer?.domElement, own = new Set([...(g?.showStills?.values?.() ?? []), g?.revealStill, g?.stageScratch]);
    let total = 0, cars = 0, n = 0;
    for (let i = all.length - 1; i >= 0; i--) {
      const c = all[i].deref(); if (!c) { all.splice(i, 1); continue; }
      if (c === main || c.__test || !c.width || !c.height) continue;
      const b = c.width * c.height * 4; total += b; n++;
      if (own.has(c) || (c.isConnected && c.closest?.('.car-track, .mp-cars, .paint-stage, .car-stage, .fe-stage'))) cars += b;
    }
    return { total, cars, n };
  };
};

/** a PNG's pixels (8 bits a channel, RGB or RGBA, as Chromium's screenshots are) */
export function png(buf) {
  let p = 8, w = 0, h = 0, ct = 0; const idat = [];
  while (p < buf.length) {
    const n = buf.readUInt32BE(p), t = buf.toString('latin1', p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + n);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); ct = d[9]; if (d[8] !== 8 || d[12]) throw new Error('a PNG this reader does not know'); } else if (t === 'IDAT') idat.push(d);
    p += 12 + n;
  }
  const bpp = ct === 6 ? 4 : ct === 2 ? 3 : 0; if (!bpp) throw new Error(`PNG colour type ${ct}`);
  const raw = inflateSync(Buffer.concat(idat)), st = w * bpp, out = Buffer.alloc(h * st);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (st + 1)], a = y * (st + 1) + 1, o = y * st;
    for (let i = 0; i < st; i++) {
      const L = i >= bpp ? out[o + i - bpp] : 0, U = y ? out[o + i - st] : 0, C = y && i >= bpp ? out[o + i - st - bpp] : 0;
      let v = raw[a + i];
      if (f === 1) v += L; else if (f === 2) v += U; else if (f === 3) v += (L + U) >> 1;
      else if (f === 4) { const q = L + U - C, pa = Math.abs(q - L), pb = Math.abs(q - U), pc = Math.abs(q - C); v += pa <= pb && pa <= pc ? L : pb <= pc ? U : C; }
      out[o + i] = v;
    }
  }
  return { w, h, bpp, d: out };
}
/** a region's luminance (0..255), row by row. `op`: as it would be on a card this see-through, over the page's dark, in whole
 *  8-bit steps (a dimmed picture is compared with one dimmed the same, not brightened with its rounding) */
export function luma(im, x0, y0, w, h, op = 1) {
  const L = new Float32Array(w * h), at = (v, b) => (op >= 1 ? v : Math.round(v * op + b * (1 - op)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = ((y + y0) * im.w + x + x0) * im.bpp; L[y * w + x] = 0.2126 * at(im.d[i], 7) + 0.7152 * at(im.d[i + 1], 12) + 0.0722 * at(im.d[i + 2], 22); }
  return L;
}
/** how sharp a region is: `edge`, its edge energy (the mean squared Sobel gradient), and `fine`, its finest detail (the
 *  mean squared Laplacian: what a stretched picture loses first) */
export function sharpness(im, x0, y0, w, h, op = 1) {
  const L = luma(im, x0, y0, w, h, op);
  let e = 0, f = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, a = L[i - w - 1], b = L[i - w], c = L[i - w + 1], d = L[i - 1], m = L[i], g = L[i + 1], j = L[i + w - 1], k = L[i + w], l = L[i + w + 1];
    const gx = c + 2 * g + l - a - 2 * d - j, gy = j + 2 * k + l - a - 2 * b - c, lp = b + d + g + k - 4 * m;
    e += gx * gx + gy * gy; f += lp * lp; n++;
  }
  return { edge: e / n, fine: f / n };
}
/** a region's mean colour */
export function meanColour(im, x0, y0, w, h) {
  const s = [0, 0, 0];
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * im.w + x) * im.bpp; s[0] += im.d[i]; s[1] += im.d[i + 1]; s[2] += im.d[i + 2]; }
  return s.map((v) => v / (w * h));
}
/** the mean difference between two pictures over a region, a share of full scale (0..1) */
export function difference(a, b, x0, y0, w, h) {
  let s = 0;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { const i = (y * a.w + x) * a.bpp, j = (y * b.w + x) * b.bpp; s += Math.abs(a.d[i] - b.d[j]) + Math.abs(a.d[i + 1] - b.d[j + 1]) + Math.abs(a.d[i + 2] - b.d[j + 2]); }
  return s / (w * h * 3 * 255);
}
/** how much bigger (or smaller) and how far moved the thing in region `b` is than in `a`: the scale across and down, and the
 *  shift in pixels, that lay one best over the other (searched to a quarter of a percent) */
export function sizeChange(a, b, x0, y0, w, h) {
  const k = 3, W = Math.floor(w / k), H = Math.floor(h / k);   // (thirds: a card's 3 pixels a point)
  const small = (im) => { const L = luma(im, x0, y0, w, h), o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) s += L[(y * k + j) * w + x * k + i]; o[y * W + x] = s / (k * k); } return o; };
  const A = small(a), B = small(b), cx = (W - 1) / 2, cy = (H - 1) / 2;
  const cost = (sx, sy, dx, dy) => {
    let s = 0, n = 0;
    for (let y = 2; y < H - 2; y += 2) for (let x = 2; x < W - 2; x += 2) {
      const u = cx + (x - cx) * sx + dx, v = cy + (y - cy) * sy + dy; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) continue;
      const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, q = j * W + i;
      const d = A[y * W + x] - ((B[q] * (1 - fu) + B[q + 1] * fu) * (1 - fv) + (B[q + W] * (1 - fu) + B[q + W + 1] * fu) * fv); s += d * d; n++;
    }
    return s / Math.max(1, n);
  };
  let best = { sx: 1, sy: 1, dx: 0, dy: 0, c: cost(1, 1, 0, 0) };
  for (const [ds, dd] of [[0.04, 2], [0.02, 1], [0.01, 0.5], [0.005, 0.25], [0.0025, 0.12]]) for (let r = 0; r < 6; r++) {
    const from = best;
    for (const [i, j, u, v] of [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [1, 1, 0, 0], [-1, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1]]) {
      const t = { sx: from.sx + i * ds, sy: from.sy + j * ds, dx: from.dx + u * dd, dy: from.dy + v * dd }, c = cost(t.sx, t.sy, t.dx, t.dy);
      if (c < best.c - 1e-6) best = { ...t, c };
    }
    if (best === from) break;
  }
  return { across: best.sx - 1, down: best.sy - 1, dx: best.dx * k, dy: best.dy * k };
}
