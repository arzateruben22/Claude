// Fire off the mystery car's tires, every ten seconds (owner, 2026-12-29: "flames that coming out every 10 seconds from the tires", then "like a
// smooth trail, super artistic and beautiful"): from each tire a long ribbon of fire runs out along the turntable and curls up, thick, with tongues licking
// up along it and silk strands through it, white-gold at the tire and deep red at its tip. A canvas over the picture (the same shape and object-fit), drawn only
// while it burns and only while it is on screen.
const W = 960, H = 540, EVERY = 10000, FIRST = 1400, LONG = 3000, FINE = 0.75;
type P = readonly [number, number];
/** each ribbon's path (a cubic, in the picture's own 960 x 540) and its width there */
const TRAILS: { p: readonly [P, P, P, P]; w: number; late: number }[] = [
  { p: [[409, 398], [478, 452], [660, 500], [880, 392]], w: 34, late: 0 },          // the near rear tire
  { p: [[226, 306], [196, 402], [330, 500], [590, 496]], w: 21, late: 90 },         // the near front one, round the ring's front
  { p: [[764, 366], [842, 398], [930, 330], [904, 214]], w: 23, late: 50 },         // the far rear one, from behind the bumper
];
const STEPS = 44, STRANDS = [{ off: 0, w: 1, a: 1 }, { off: 2.1, w: 0.55, a: 0.8 }, { off: 4.2, w: 0.4, a: 0.7 }, { off: 5.5, w: 0.22, a: 0.9 }];
/** wide and faint to thin and bright: the ribbon's softness without a blur */
const COATS = [{ w: 2.3, a: 0.03 }, { w: 1.8, a: 0.045 }, { w: 1.35, a: 0.07 }, { w: 0.9, a: 0.12 }, { w: 0.4, a: 0.3 }];
const LICKS = [{ w: 1.5, h: 1.18, a: 0.05 }, { w: 1.15, h: 1.06, a: 0.08 }, { w: 0.85, h: 0.92, a: 0.11 }, { w: 0.55, h: 0.7, a: 0.15 }, { w: 0.3, h: 0.45, a: 0.24 }];
const at = ([a, b, c, d]: readonly [P, P, P, P], u: number): [number, number, number, number] => {
  const v = 1 - u, x = v * v * v * a[0] + 3 * v * v * u * b[0] + 3 * v * u * u * c[0] + u * u * u * d[0], y = v * v * v * a[1] + 3 * v * v * u * b[1] + 3 * v * u * u * c[1] + u * u * u * d[1];
  const dx = v * v * (b[0] - a[0]) + 2 * v * u * (c[0] - b[0]) + u * u * (d[0] - c[0]), dy = v * v * (b[1] - a[1]) + 2 * v * u * (c[1] - b[1]) + u * u * (d[1] - c[1]), l = Math.hypot(dx, dy) || 1; return [x, y, -dy / l, dx / l];
};
const ease = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q); };
/** one frame of it, `ms` after it caught; false once it is out */
export function drawTrails(g: CanvasRenderingContext2D, ms: number): boolean {
  g.clearRect(0, 0, W, H); if (ms > LONG) return false; g.globalCompositeOperation = 'lighter';
  const t = ms / 1000;
  for (const { p, w, late } of TRAILS) {
    const m = ms - late, head = ease(m / 1150), tail = ease((m - 1250) / 1500); if (head <= 0 || tail >= 1) continue;
    const live = 1 - 0.5 * tail, a = at(p, tail), b = at(p, Math.max(tail + 0.01, head)), ink = g.createLinearGradient(a[0], a[1], b[0], b[1]);
    ink.addColorStop(0, tail > 0 ? 'rgba(255,120,30,0)' : 'rgba(255,196,112,1)'); ink.addColorStop(0.16, 'rgba(255,170,70,1)'); ink.addColorStop(0.45, 'rgba(255,110,26,0.95)'); ink.addColorStop(0.75, 'rgba(226,44,26,0.7)'); ink.addColorStop(1, 'rgba(150,10,34,0)');
    g.fillStyle = ink;
    for (const s of STRANDS) {
      const L: number[] = [], R: number[] = [], n = STEPS;
      const mid = (i: number) => { const k = i / n, u = tail + (head - tail) * k, [x, y, nx, ny] = at(p, u), sway = Math.sin(u * 7.4 - t * 3.1 + s.off) * (4 + 34 * u) * (w / 34) * (s.off ? 1 : 0.35) + Math.sin(u * 3.1 + t * 1.7 + s.off * 2) * 9 * u; return { x: x + nx * sway, y: y + ny * sway - 6 * u * t, nx, ny, half: w * s.w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + k * 0.88)), 0.8) * (1 - 0.45 * u) * (tail > 0 ? Math.min(1, k * 5) : 1) }; };
      const mids = Array.from({ length: n + 1 }, (_, i) => mid(i));
      for (const c of COATS) {
        L.length = R.length = 0; for (const q of mids) { const h = (q.half * c.w) / 2; L.push(q.x + q.nx * h, q.y + q.ny * h); R.push(q.x - q.nx * h, q.y - q.ny * h); }
        g.globalAlpha = c.a * s.a * live; g.beginPath(); g.moveTo(L[0], L[1]); for (let i = 2; i < L.length; i += 2) g.lineTo(L[i], L[i + 1]); for (let i = R.length - 2; i >= 0; i -= 2) g.lineTo(R[i], R[i + 1]); g.closePath(); g.fill();
      }
    }
    // tongues of fire all along it, thick at the root and drawn to a point, licking up and back (owner: "thicker flames")
    const n = Math.round(15 + w * 0.35);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n, u = tail + (head - tail) * k, [x, y] = at(p, u), wave = 0.5 + 0.5 * Math.sin(i * 2.4 + t * 8.5 + Math.sin(i * 5.1 + t * 3.7) * 1.6), size = w * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + k * 0.84)), 0.7) * (tail > 0 ? Math.min(1, k * 4) : 1) * Math.min(1, (head - tail) * 3.2);
      const up = size * (1.5 + 2.3 * wave), lean = size * (0.5 + 0.9 * u + 0.5 * Math.sin(t * 6 + i * 1.7)), by = y + size * 0.28;
      for (const c of LICKS) {
        const r = size * 0.72 * c.w, h = up * c.h, tx = x + lean * c.h, ty = by - h; g.globalAlpha = c.a * live; g.beginPath(); g.moveTo(x - r, by - r * 0.3);
        g.bezierCurveTo(x - r * 1.05, by - h * 0.42, tx - r * 0.5, by - h * 0.62, tx, ty); g.bezierCurveTo(tx + r * 0.15, by - h * 0.55, x + r * 1.25, by - h * 0.4, x + r, by - r * 0.3); g.quadraticCurveTo(x, by + r * 0.75, x - r, by - r * 0.3); g.fill();
      }
    }
    // the light at the tire itself, while it burns
    const hot = head * (1 - ease((m - 1100) / 700)); if (hot > 0) { const r = w * 2.8, [x, y] = p[0], glow = g.createRadialGradient(x, y, 0, x, y, r); glow.addColorStop(0, 'rgba(255,226,170,0.75)'); glow.addColorStop(0.3, 'rgba(255,140,44,0.32)'); glow.addColorStop(1, 'rgba(200,40,20,0)'); g.globalAlpha = hot; g.fillStyle = glow; g.fillRect(x - r, y - r, r * 2, r * 2); }
  }
  g.globalAlpha = 1; return true;
}
/** burn on this canvas until the returned function is called */
export function tireFire(c: HTMLCanvasElement): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const g = c.getContext('2d'); if (!g) return () => {}; c.width = W * FINE; c.height = H * FINE; g.scale(FINE, FINE);
  let timer = 0, raf = 0, seen = false;
  const burst = () => {
    const t0 = performance.now(); c.dataset.fire = String(Number(c.dataset.fire ?? 0) + 1);
    const frame = (now: number) => { raf = drawTrails(g, seen ? now - t0 : LONG + 1) ? requestAnimationFrame(frame) : 0; };
    raf = requestAnimationFrame(frame);
  };
  const next = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => { if (seen && !document.hidden && !raf) burst(); next(EVERY); }, ms); };
  const eye = new IntersectionObserver(([e]) => { const on = e.intersectionRatio > 0.5; if (on === seen) return; seen = on; if (on) next(FIRST); else clearTimeout(timer); }, { threshold: [0, 0.5, 0.51, 1] });
  eye.observe(c);
  return () => { eye.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); };
}
