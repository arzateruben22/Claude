// Fire off the mystery car's tires, seven seconds after you look at it and every ten after that (owner, 2026-12-29: "flames that coming out every 10 seconds from the tires", "like a smooth
// trail, super artistic and beautiful", then "thicker flames", "like real thick heavy fire", then "a little less big", "more motion"): from each tire a heavy body of fire runs out along the
// turntable. Each pixel's heat is how deep it lies in the fire's shape, torn by two layers of noise rolling upward, and its colour is that heat's.
// A small canvas over the picture (the same 16:9 and object-fit), worked out only while it burns and only while it is on screen.
const W = 384, H = 216, K = W / 960, EVERY = 10000, FIRST = 7000, SIZE = 0.8, LONG = 3400, N = 256;
type P = readonly [number, number];
/** each fire's path (a cubic, in the picture's own 960 x 540), how thick it is and how tall it stands there, and how late it catches (ms) */
const TRAILS: { p: readonly [P, P, P, P]; thick: number; tall: number; late: number }[] = [
  { p: [[404, 398], [478, 446], [650, 486], [872, 404]], thick: 46, tall: 124, late: 0 },          // the near rear tire
  { p: [[226, 308], [204, 396], [320, 478], [560, 480]], thick: 32, tall: 84, late: 90 },         // the near front one, round the ring's front
  { p: [[766, 366], [836, 392], [912, 356], [916, 262]], thick: 34, tall: 96, late: 50 },         // the far rear one, from behind the bumper
];
const ease = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };
interface Field { at: Uint32Array; u: Float32Array; low: Float32Array; deep: Float32Array }
let fields: Field[] | null = null, noise: Float32Array | null = null, heat: Uint32Array | null = null, sum: Float32Array | null = null;
/** made once, at the first burst: the noise (it repeats, edge to edge), the colours, and for each fire which pixels it can reach, how deep each lies, and how far along */
function make() {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; const n = new Float32Array(N * N); let total = 0;
  for (let c = 8, a = 1; c <= 128; c *= 2, a *= 0.56) {
    const g = Float32Array.from({ length: c * c }, rnd), s = c / N; total += a;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = x * s, fy = y * s, x0 = fx | 0, y0 = fy | 0, kx = ease(fx - x0), ky = ease(fy - y0), x1 = (x0 + 1) % c, y1 = (y0 + 1) % c; const p = g[y0 * c + x0], q = g[y0 * c + x1], r = g[y1 * c + x0], t = g[y1 * c + x1]; n[y * N + x] += a * (p + (q - p) * kx + (r - p + (p - q - r + t) * kx) * ky); }
  }
  for (let i = 0; i < n.length; i++) n[i] /= total; noise = n;
  // heat to colour: nothing, deep red, orange, gold, and near white only at the very heart
  const stop: [number, number, number, number, number][] = [[0, 60, 4, 0, 0], [0.12, 120, 12, 2, 70], [0.3, 206, 38, 4, 185], [0.5, 250, 98, 10, 240], [0.7, 255, 158, 32, 252], [0.87, 255, 208, 92, 255], [1, 255, 240, 186, 255]];
  heat = Uint32Array.from({ length: 256 }, (_, i) => { const v = i / 255, k = Math.min(stop.length - 2, stop.findIndex((_s, j) => j === stop.length - 1 || v <= stop[j + 1][0])), a = stop[k], b = stop[k + 1], f = (v - a[0]) / (b[0] - a[0]), m = (j: 1 | 2 | 3 | 4) => Math.round(a[j] + (b[j] - a[j]) * f); return ((m(4) << 24) | (m(3) << 16) | (m(2) << 8) | m(1)) >>> 0; });
  fields = TRAILS.map(({ p: [a, b, c, d], thick, tall }) => {
    const pts = Array.from({ length: 121 }, (_, i) => { const u = i / 120, v = 1 - u, f = (j: 0 | 1) => (v * v * v * a[j] + 3 * v * v * u * b[j] + 3 * v * u * u * c[j] + u * u * u * d[j]) * K, w = 0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, u * 1.25)) - 0.3 * u * u; return { u, x: f(0), y: f(1), r: thick * SIZE * K * w, h: tall * SIZE * K * w }; });
    const deep = new Float32Array(W * H).fill(9), A: number[] = [], U: number[] = [], L: number[] = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let q = 9, u = 0, low = 0; for (const o of pts) { const dy = o.y - y, dx = (x - o.x - Math.max(0, dy) * 0.22) / o.r, e = dy / (dy > 0 ? o.h : o.r * 0.62), k = dx * dx + e * e; if (k < q) { q = k; u = o.u; low = Math.max(0, dy) / o.h; } }
      q = Math.sqrt(q); deep[y * W + x] = q; if (q < 1.7) { A.push(y * W + x); U.push(u); L.push(low); }
    }
    return { at: Uint32Array.from(A), u: Float32Array.from(U), low: Float32Array.from(L), deep };
  });
  sum = new Float32Array(W * H);
}
/** one frame of it, `ms` after it caught; false once it is out */
export function drawFire(g: CanvasRenderingContext2D, img: ImageData, ms: number): boolean {
  if (ms > LONG) { g.clearRect(0, 0, W, H); return false; } if (!fields) make();
  const n = noise!, S = sum!, C = heat!, px = new Uint32Array(img.data.buffer), t = ms / 1000; S.fill(0);
  fields!.forEach((f, i) => {
    const m = ms - TRAILS[i].late, head = 1.25 * ease(m / 1000), tail = 1.3 * ease((m - 1500) / 1700) - 0.12, r1 = (t * 165) | 0, r2 = (t * 300) | 0, slide = (t * 74) | 0; if (m <= 0) return;
    for (let j = 0; j < f.at.length; j++) {
      const u = f.u[j], on = Math.min(1, (head - u) * 5) * Math.min(1, (u - tail) * 4.5); if (on <= 0) continue;
      const a = f.at[j], x = a % W, y = (a / W) | 0;
      // (the big rolls bend the small ones, so it boils instead of sliding)
      const big = n[(((y * 2 + r1) & 255) << 8) | ((x * 2 - slide + i * 71) & 255)], small = n[(((y * 5 + r2 + ((big * 60) | 0)) & 255) << 8) | ((x * 5 - slide * 2 + ((big * 44) | 0)) & 255)];
      // (it whips from side to side, more the higher it stands, and tongues of it leap and drop)
      const low = f.low[j], sway = Math.round((Math.sin(t * 8.5 - u * 11 + i * 2) * 5 + Math.sin(t * 14 + u * 17) * 2.5) * Math.min(1.3, low)), xs = x - sway, q = xs < 0 || xs >= W ? 9 : f.deep[a - sway];
      const leap = (n[((y + ((t * 92) | 0)) & 255) << 8 | ((x * 2 + sway * 2 - slide + i * 90) & 255)] - 0.5) * 1.7 * Math.min(1, low);
      const v = (1.08 - q + leap + ((big - 0.5) * 1.75 + (small - 0.5) * 1.05) * (0.4 + 0.85 * low)) * 1.3 * on * (1 - 0.3 * u); if (v > S[a]) S[a] = v;
    }
  });
  for (let a = 0; a < px.length; a++) { const v = S[a]; px[a] = v <= 0 ? 0 : C[v >= 1 ? 255 : (v * 255) | 0]; }
  g.putImageData(img, 0, 0); return true;
}
/** burn on this canvas until the returned function is called */
export function tireFire(c: HTMLCanvasElement): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const g = c.getContext('2d'); if (!g) return () => {}; c.width = W; c.height = H;
  let timer = 0, raf = 0, seen = false; const img = g.createImageData(W, H);
  const burst = () => {
    let t0 = 0; if (!fields) make(); c.dataset.fire = String(Number(c.dataset.fire ?? 0) + 1);
    const frame = (now: number) => { t0 ||= now; raf = drawFire(g, img, seen ? now - t0 : LONG + 1) ? requestAnimationFrame(frame) : 0; };
    raf = requestAnimationFrame(frame);
  };
  const next = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => { if (seen && !document.hidden && !raf) burst(); next(EVERY); }, ms); };
  const eye = new IntersectionObserver(([e]) => { const on = e.intersectionRatio > 0.5; if (on === seen) return; seen = on; if (on) next(FIRST); else clearTimeout(timer); }, { threshold: [0, 0.5, 0.51, 1] });
  eye.observe(c);
  return () => { eye.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); };
}
