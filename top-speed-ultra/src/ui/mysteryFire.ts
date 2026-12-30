// Fire off the mystery car's tires, a burst every ten seconds (owner, 2026-12-29: "flames that coming out every 10 seconds from the tires").
// A small canvas over the picture (same shape, 16:9, laid with the same object-fit), drawn only while a burst burns and only while it is on screen.
const W = 480, H = 270, EVERY = 10000, FIRST = 1400, BURN = 1500;
/** where the tires meet the floor in the picture, and how big the fire is there */
const TIRES: [number, number, number][] = [[204, 219, 1], [99, 189, 0.62], [391, 206, 0.8]];
interface Lick { x: number; y: number; vx: number; vy: number; r: number; t: number; life: number }
let dot: HTMLCanvasElement[] | null = null;
/** four soft dots, from the hottest to the last red */
function dots() {
  if (dot) return dot;
  dot = ['255,236,190', '255,170,60', '255,86,24', '150,24,16'].map((c) => {
    const s = document.createElement('canvas'); s.width = s.height = 64; const g = s.getContext('2d')!, r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, `rgba(${c},0.9)`); r.addColorStop(0.45, `rgba(${c},0.35)`); r.addColorStop(1, `rgba(${c},0)`); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return s;
  });
  return dot;
}
/** burn on this canvas until the returned function is called */
export function tireFire(c: HTMLCanvasElement): () => void {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {};
  const g = c.getContext('2d'); if (!g) return () => {};
  c.width = W; c.height = H; g.globalCompositeOperation = 'lighter';
  let timer = 0, raf = 0, seen = false, licks: Lick[] = [];
  const burst = () => {
    const D = dots(), t0 = performance.now(); let last = t0, owed = 0; licks = []; c.dataset.fire = String(Number(c.dataset.fire ?? 0) + 1);
    const frame = (now: number) => {
      const age = now - t0, dt = Math.min(0.05, (now - last) / 1000); last = now; g.clearRect(0, 0, W, H);
      // (it catches with a pop, burns, and dies away)
      const k = age < BURN ? Math.min(1, age / 90) * (1 - 0.65 * age / BURN) : 0; owed += k * 190 * dt;
      while (owed > 1) { owed -= 1; for (const [x, y, s] of TIRES) if (Math.random() < 0.4 + s * 0.5) licks.push({ x: x + (Math.random() - 0.5) * 24 * s, y: y - Math.random() * 5 * s, vx: (26 + Math.random() * 62) * s, vy: -(26 + Math.random() * 84) * s, r: (8 + Math.random() * 9) * s, t: 0, life: 0.28 + Math.random() * 0.42 }); }
      // the floor under each tire, lit by it
      if (k) for (const [x, y, s] of TIRES) { g.globalAlpha = k * (0.42 + Math.random() * 0.12); g.drawImage(D[2], x - 70 * s, y - 14 * s, 160 * s, 40 * s); }
      licks = licks.filter((l) => (l.t += dt) < l.life);
      for (const l of licks) { const q = l.t / l.life, r = l.r * (1 - q * 0.72); l.x += (l.vx + Math.sin(l.t * 21 + l.r) * 16) * dt; l.y += l.vy * dt; l.vx *= 1 - 1.6 * dt; g.globalAlpha = (1 - q) * 0.62; g.drawImage(D[q < 0.2 ? 0 : q < 0.5 ? 1 : q < 0.8 ? 2 : 3], l.x - r, l.y - r * 1.55, r * 2, r * 3.1); }
      g.globalAlpha = 1;
      if (seen && (age < BURN || licks.length)) raf = requestAnimationFrame(frame); else { g.clearRect(0, 0, W, H); raf = 0; }
    };
    raf = requestAnimationFrame(frame);
  };
  const next = (ms: number) => { clearTimeout(timer); timer = window.setTimeout(() => { if (seen && !document.hidden && !raf) burst(); next(EVERY); }, ms); };
  const eye = new IntersectionObserver(([e]) => { const on = e.intersectionRatio > 0.5; if (on === seen) return; seen = on; if (on) next(FIRST); else clearTimeout(timer); }, { threshold: [0, 0.5, 0.51, 1] });
  eye.observe(c);
  return () => { eye.disconnect(); clearTimeout(timer); cancelAnimationFrame(raf); };
}
