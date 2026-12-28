// How loud a drive is by speed, measured from the game's own sound engine (AudioEngine.ts), a hard pull: all of it, and the
// engine, the wind and the tyres alone. dB, A-weighted, through a phone speaker's band (over 400 Hz), on the default sliders.
//   node tools/drive-loudness.mjs [src/game/audio/AudioEngine.ts] [--json]
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const src = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'src/game/audio/AudioEngine.ts');
const { outputFiles } = await build({ stdin: { resolveDir: path.dirname(src), contents: `export { AudioEngine } from ${JSON.stringify(src)};` }, bundle: true, write: false, format: 'iife', globalName: 'A', logLevel: 'error', define: { 'import.meta.glob': 'Object' }, loader: { '.m4a': 'empty' } });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), p = await b.newPage();
await p.addScriptTag({ content: outputFiles[0].text });
const rows = await p.evaluate(async () => {
  const S = 3, HZ = 48000, Real = window.OfflineAudioContext;
  let seed = 1; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const level = async (mph, only) => {
    seed = 7; let ctx;
    window.AudioContext = class extends Real { constructor() { super(1, S * HZ, HZ); ctx = this; } get state() { return 'running'; } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } };
    const a = new A.AudioEngine(); a.vol = { master: 0.8, engine: 0.6, ambient: 0.7 }; a.start();
    a.update(1 / 60, { rpm: 6800, throttle: 1, speed: mph / 2.236936, slip: 0, limiter: false, scrape: 0, cockpit: true });
    if (only) for (const k of ['eng', 'turboGain', 'wind', 'roll']) if (!only.includes(k)) a[k].disconnect();
    const d = (await Real.prototype.startRendering.call(ctx)).getChannelData(0).slice(2 * HZ), N = 8192; let e = 0, n = 0;
    // a plain DFT by FFT, A-weighted
    for (let o = 0; o + N <= d.length; o += N / 2, n++) {
      const re = new Float64Array(N), im = new Float64Array(N);
      for (let i = 0; i < N; i++) re[i] = d[o + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
      for (let i = 1, j = 0; i < N; i++) { let q = N >> 1; for (; j & q; q >>= 1) j ^= q; j ^= q; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
      for (let l = 2; l <= N; l <<= 1) for (let i = 0; i < N; i += l) for (let k = 0; k < l / 2; k++) { const w = -2 * Math.PI * k / l, c = Math.cos(w), s = Math.sin(w), x = i + k, y = x + l / 2, r = re[y] * c - im[y] * s, m = re[y] * s + im[y] * c; re[y] = re[x] - r; im[y] = im[x] - m; re[x] += r; im[x] += m; }
      for (let i = 1; i < N / 2; i++) { const f = i * HZ / N, q = f * f; if (f < 400) continue; const A2 = (12194 ** 2 * q * q) / ((q + 20.6 ** 2) * Math.sqrt((q + 107.7 ** 2) * (q + 737.9 ** 2)) * (q + 12194 ** 2)); e += (re[i] ** 2 + im[i] ** 2) * (A2 * 1.2589) ** 2; }
    }
    return 10 * Math.log10(e / n / N / N * 5.33 + 1e-12);
  };
  const out = [];
  for (const mph of [40, 80, 100, 120, 140, 160, 180, 200, 220, 250, 300, 350, 400]) out.push({ mph, all: await level(mph), engine: await level(mph, ['eng', 'turboGain']), wind: await level(mph, ['wind']), tyres: await level(mph, ['roll']) });
  return out;
});
await b.close();
if (process.argv.includes('--json')) console.log(JSON.stringify(rows)); else for (const r of rows) console.log(`${String(r.mph).padStart(3)} mph  all ${r.all.toFixed(1)}  engine ${r.engine.toFixed(1)}  wind ${r.wind.toFixed(1)}  tyres ${r.tyres.toFixed(1)}`);
