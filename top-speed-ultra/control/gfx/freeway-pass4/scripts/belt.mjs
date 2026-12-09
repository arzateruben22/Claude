// Freeway pass 4, item 2: the Retro cloud belt texture as style.ts builds it, written raw (W*H*4), to look at
// (beltpng.py) and count steps (beltsteps.py) without a browser.
//   node belt.mjs <out.raw> old                    the start build's
//   node belt.mjs <out.raw> new 16 5               the first cut (painted far to near, snap 16, slivers 5)
//   node belt.mjs <out.raw> new 16 5 max           the final (lit wins, snap 16, slivers 5); style.ts's sliver
//                                                  pass looks only at the layer's own clouds, this one at any
import { writeFileSync } from 'node:fs';
const mode = process.argv[3] ?? 'old';
const W = 1024, H = 128, d = new Uint8Array(W * H * 4);
let seed = 20261201; const r = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
if (mode === 'old') {
  for (let k = 0; k < 26; k++) {
    const cx = r() * W, base = 8 + r() * 62, size = 0.55 + r() * 0.9, when = k < 9 ? 255 : k < 17 ? 170 : 110, n = 5 + Math.floor(r() * 5);
    for (let j = 0; j < n; j++) {
      const f = n > 1 ? j / (n - 1) : 0.5, ox = (f - 0.5) * 120 * size + (r() - 0.5) * 10, rad = (9 + 15 * Math.sin(f * Math.PI) + r() * 5) * size, oy = base + rad * 0.55;
      for (let y = Math.max(0, Math.floor(base)); y < Math.min(H, oy + rad + 1); y++) for (let x = Math.floor(cx + ox - rad * 1.5); x <= cx + ox + rad * 1.5; x++) {
        const dx = (x - (cx + ox)) / 1.5, dy = y - oy;
        if (dx * dx + dy * dy > rad * rad) continue;
        const i = (y * W + (((x % W) + W) % W)) * 4;
        d[i] = Math.max(d[i], y - base > 5 * size + 2 ? 255 : 0); d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.max(d[i + 3], when);
      }
    }
    console.log(k, 'cx', cx.toFixed(0), 'base', base.toFixed(1), 'size', size.toFixed(2), 'when', when, 'n', n);
  }
} else {
  // the same clouds (the same draws of the generator, in the same order), painted far to near
  const clouds = [];
  for (let k = 0; k < 26; k++) {
    const cx = r() * W, base = 8 + r() * 62, size = 0.55 + r() * 0.9, when = k < 9 ? 255 : k < 17 ? 170 : 110, n = 5 + Math.floor(r() * 5);
    const puffs = [];
    for (let j = 0; j < n; j++) {
      const f = n > 1 ? j / (n - 1) : 0.5, ox = (f - 0.5) * 120 * size + (r() - 0.5) * 10, rad = (9 + 15 * Math.sin(f * Math.PI) + r() * 5) * size, oy = base + rad * 0.55;
      puffs.push([ox, rad, oy]);
    }
    clouds.push({ cx, base, size, when, puffs, band: 5 * size + 2 });
  }
  const order = clouds.slice().sort((a, b) => a.base - b.base);
  const SNAP = +(process.argv[4] ?? 0);
  if (SNAP > 0) {
    // a cloud whose base lies within SNAP texels above a lower one it overlaps takes that one's base (one flat base)
    const span = (c) => { let lo = 1e9, hi = -1e9; for (const [ox, rad] of c.puffs) { lo = Math.min(lo, c.cx + ox - rad * 1.5); hi = Math.max(hi, c.cx + ox + rad * 1.5); } return [lo, hi]; };
    const ov = (a, b) => { const [a0, a1] = span(a), [b0, b1] = span(b); for (const s of [-W, 0, W]) if (a0 < b1 + s && b0 + s < a1) return true; return false; };
    for (let i = 0; i < order.length; i++) for (let j = 0; j < i; j++) {
      const c = order[i], o = order[j];
      if (c.base - o.base > 0 && c.base - o.base < SNAP && ov(c, o)) { const dy = o.base - c.base; c.base = o.base; c.band = o.band; for (const p of c.puffs) p[2] += dy; break; }
    }
  }
  // layers: r = every cloud; g = the 170s and 255s; b = the 255s only
  for (const [ch, min] of [[0, 0], [1, 170], [2, 255]]) {
    for (const c of order) {
      if (c.when < min) continue;
      for (const [ox, rad, oy] of c.puffs) {
        for (let y = Math.max(0, Math.floor(c.base)); y < Math.min(H, oy + rad + 1); y++) for (let x = Math.floor(c.cx + ox - rad * 1.5); x <= c.cx + ox + rad * 1.5; x++) {
          const dx = (x - (c.cx + ox)) / 1.5, dy = y - oy;
          if (dx * dx + dy * dy > rad * rad) continue;
          const i = (y * W + (((x % W) + W) % W)) * 4;
          d[i + ch] = process.argv[6] === 'max' ? Math.max(d[i + ch], y - c.base > c.band ? 255 : 0) : (y - c.base > c.band ? 255 : 0);
          if (ch === 0) d[i + 3] = Math.max(d[i + 3], c.when);
        }
      }
    }
  }
}
if (mode === 'new' && +(process.argv[5] ?? 0) > 0) {
  // a lit sliver between two shaded bands, a few texels deep, goes shaded
  const N = +process.argv[5];
  for (const ch of [0, 1, 2]) for (let x = 0; x < W; x++) {
    let y = 0;
    while (y < H) {
      const i = (y * W + x) * 4;
      if (d[i + 3] && d[i + ch] === 255 && y > 0 && d[((y - 1) * W + x) * 4 + 3] && d[((y - 1) * W + x) * 4 + ch] === 0) {
        let e = y; while (e < H && d[(e * W + x) * 4 + 3] && d[(e * W + x) * 4 + ch] === 255) e++;
        if (e < H && e - y <= N && d[(e * W + x) * 4 + 3] && d[(e * W + x) * 4 + ch] === 0) for (let k = y; k < e; k++) d[(k * W + x) * 4 + ch] = 0;
        y = e;
      } else y++;
    }
  }
}
writeFileSync(process.argv[2], d);
