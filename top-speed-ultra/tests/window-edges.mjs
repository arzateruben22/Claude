// The strips of paint round the side windows are whole: every car, both bodies, both sides, without a browser. Seen from the side at 1 mm a
// pixel, what is open between the paint and the glass's black border (nothing drawn there, with something above and below it within
// 6 cm). 2026-12-28: at the foot of the Rovente's front pillar the phone's body had a hole of 3 cm (399 and 412 mm2 instead of 81
// and 93), where the strip between the windscreen and the side window is narrower than the body's grid.
//   node tests/window-edges.mjs [--only=rossini-scarlatta] [--print]
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), OUT = path.join(ROOT, 'tests/out/window-edges'), file = path.join(OUT, 'body.mjs'); mkdirSync(OUT, { recursive: true });
globalThis.document ??= { createElement: () => { throw Error('a canvas was asked for'); } };
await build({ stdin: { contents: `export { bodyFor } from './src/preview/car-body'; export { Kit } from './src/preview/car-kit';`, resolveDir: ROOT }, outfile: file, bundle: true, platform: 'node', format: 'esm', logLevel: 'error',
  define: { 'import.meta.env': '{}', __HALO__: 'true', __IOS_APP__: 'false' }, loader: { '.webp': 'empty', '.png': 'empty', '.jpg': 'empty', '.woff2': 'empty', '.mp3': 'empty', '.glb': 'empty', '.css': 'empty' } });
const { bodyFor, Kit } = await import(pathToFileURL(file).href);
// (mm2 a side, measured 2026-12-28 and a tenth more: hairlines a pixel or two high along the glass's curve, and the mirror's foot)
const MOST = { 'rossini-gt': [660, 326], 'rossini-brio': [440, 215], 'rossini-corsa': [1040, 646], 'vela-e': [532, 164], 'oc-hyper': [90, 42], 'rossini-scarlatta': [104, 42] };
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','); let bad = 0;
for (const car of only ?? Object.keys(MOST)) for (const [qi, q] of ['phone', 'high'].entries()) {
  const kit = new Kit(), T = [], add = kit.add.bind(kit);
  kit.add = (key, g, m, uv) => { const r = add(key, g, m, uv), p = g.attributes.position, ix = g.index; if (['paint', 'carbon', 'glass', 'frit'].includes(key)) for (let i = 0; i < ix.count; i += 3) T.push([key, ...[0, 1, 2].map((k) => { const n = ix.getX(i + k); return [p.getX(n), p.getY(n), p.getZ(n)]; })]); return r; };
  bodyFor(car).buildBody(kit, { q, glass: true });
  const row = [-1, 1].map((side) => {
    const W = 2400, H = 600, near = new Float32Array(W * H).fill(-1e9), there = new Uint8Array(W * H);     // z -1.30 to 1.10, y 0.70 to 1.30
    for (const [k, a, b, c] of T) {
      if (a[0] * side < 0.25 && b[0] * side < 0.25 && c[0] * side < 0.25) continue;
      const P = [a, b, c].map((v) => [(v[2] + 1.3) * 1000, (1.3 - v[1]) * 1000, v[0] * side]), A = (P[1][0] - P[0][0]) * (P[2][1] - P[0][1]) - (P[1][1] - P[0][1]) * (P[2][0] - P[0][0]);
      if (Math.abs(A) < 1e-9 || ((k === 'paint' || k === 'carbon') && A * side < 0)) continue;             // (the paint's outer face only)
      const lo = (d) => Math.max(0, Math.floor(Math.min(...P.map((p) => p[d])))), hi = (d, n) => Math.min(n - 1, Math.ceil(Math.max(...P.map((p) => p[d])))), x1 = hi(0, W), y1 = hi(1, H);
      for (let y = lo(1); y <= y1; y++) for (let x = lo(0); x <= x1; x++) {
        const px = x + 0.5, py = y + 0.5, u = ((P[1][0] - px) * (P[2][1] - py) - (P[1][1] - py) * (P[2][0] - px)) / A, v = ((P[2][0] - px) * (P[0][1] - py) - (P[2][1] - py) * (P[0][0] - px)) / A, w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue; const z = P[0][2] * u + P[1][2] * v + P[2][2] * w, i = y * W + x; if (z > near[i]) { near[i] = z; there[i] = 1; }
      }
    }
    let open = 0, high = 0, at = 0;
    for (let x = 0; x < W; x++) { let run = 0, seen = false; for (let y = 0; y < H; y++) if (!there[y * W + x]) { if (seen) run++; } else { if (run && run <= 60) { open += run; if (run > high) { high = run; at = x; } } run = 0; seen = true; } }
    return { open, high, at: (at / 1000 - 1.3).toFixed(2) };
  });
  const most = MOST[car][qi], ok = row.every((r) => r.open <= most); if (!ok) bad++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${car} ${q}: open ${row.map((r) => `${r.open} mm2 (${r.high} mm at most, at z ${r.at})`).join(' and ')}, at most ${most}`);
}
console.log(bad ? `FAIL window-edges: ${bad}` : 'PASS window-edges'); process.exit(bad ? 1 : 0);
