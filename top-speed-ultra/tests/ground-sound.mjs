// What the hotter Pursuit sounds like, measured (src/game/audio/pursuitSound.ts): the chase from Heat 1 to Heat 5 rendered by the
// browser's own Web Audio into a file, its level in each part, its peak, how sharp it is; a wav to listen to.
// (Heat 5's line is said here, not shouted: the shout is meant to be over everything, tests/heat5-shout.mjs.)
//   node tests/ground-sound.mjs [out dir]
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2] ?? join(root, 'tests', 'out', 'sound'); mkdirSync(out, { recursive: true });
const js = (await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { PursuitSound } from './src/game/audio/pursuitSound'; export { LINES } from './src/game/pursuit/radio';` }, bundle: true, write: false, format: 'iife', globalName: 'PS', logLevel: 'error' })).outputFiles[0].text;
const args = ['--no-sandbox'], browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const page = await browser.newPage(); page.on('pageerror', (e) => { console.log('PAGE ERROR', String(e)); process.exitCode = 1; }); await page.setContent('<p>sound</p>'); await page.addScriptTag({ content: js });
const r = await page.evaluate(async () => {
  const SR = 44100, parts = [], P = (name, secs, h, at) => parts.push({ name, secs, h, at });
  const base = { heat: 1, near: 25, side: 0.3, units: 1, calm: false, light: 0, jets: -1, flat: 0, nitro: 0, link: 0, v: 55 };
  P('heat 1', 5, {}, (s) => s.say('heat1', PS.LINES.heat1.from, PS.LINES.heat1.text, 2)); P('heat 2', 5, { heat: 2, units: 3 }, (s) => s.say('heat2', PS.LINES.heat2.from, PS.LINES.heat2.text, 2));
  P('heat 3', 5, { heat: 3, units: 5 }, (s) => s.say('heat3', PS.LINES.heat3.from, PS.LINES.heat3.text, 2)); P('heat 4', 5, { heat: 4, units: 6, light: 1 }, (s) => s.say('heat4', PS.LINES.heat4.from, PS.LINES.heat4.text, 2));
  P('heat 5', 5, { heat: 5, units: 8, light: 2 }, (s) => s.say('heat5', PS.LINES.heat5.from, PS.LINES.heat5.text, 2)); P('jets called', 3, { heat: 5, units: 8, light: 2, jets: 3 }, (s) => s.say('jets', PS.LINES.jets.from, PS.LINES.jets.text, 2));
  P('jets pass', 3.5, { heat: 5, units: 8, light: 2, calm: true }, (s) => s.boom()); P('nitro', 3, { heat: 5, units: 8, nitro: 3, link: 1, near: 80 }, (s) => s.fire(1)); P('rims', 4, { heat: 5, units: 8, flat: 4, near: 12 }, (s) => s.burst()); P('far off', 3, { heat: 2, units: 3, near: -1 }); P('hushed', 1.5, null);
  const total = parts.reduce((n, p) => n + p.secs, 0), ctx = new OfflineAudioContext(2, SR * total, SR);
  const len = SR * 2, noise = ctx.createBuffer(1, len, SR), d = noise.getChannelData(0); let b = 0, q = 1; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < len; i++) { const w = rnd() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.6 + b * 2.2; }
  // the game's own way out: the ambient slider, the master, the compressor (settings' defaults 0.7 and 0.8)
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; const rest = ctx.createGain(); comp.connect(rest); rest.connect(ctx.destination); const bus = ctx.createGain(); bus.gain.value = 0.56; bus.connect(comp);
  const S = new PS.PursuitSound(ctx, bus, noise, { to: ctx.destination, rest: rest.gain }); let t = 0;
  for (const p of parts) { p.from = t; for (let k = 0; k * 0.05 < p.secs - 1e-6; k++) { const at = t + k * 0.05; const f = () => { if (k === 0) p.at?.(S); if (p.h) { const h = { ...base, ...p.h }; if (h.jets > 0) h.jets -= k * 0.05; if (h.nitro) h.nitro -= k * 0.05; if (h.flat) h.flat -= k * 0.05; S.update(0.05, h); } else S.hush(); }; if (at === 0) f(); else ctx.suspend(at).then(() => { f(); ctx.resume(); }); } t += p.secs; }
  const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), rows = [];
  for (const p of parts) { const a = Math.floor((p.from + 0.4) * SR), z = Math.floor((p.from + p.secs) * SR); let e = 0, pk = 0, hi = 0, lp = 0; for (let i = a; i < z; i++) { const x = (L[i] + R[i]) / 2; e += x * x; pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); lp += 0.35 * (x - lp); hi += (x - lp) ** 2; } rows.push({ name: p.name, rms: +(10 * Math.log10(e / (z - a) + 1e-12)).toFixed(1), peak: +pk.toFixed(3), high: +(hi / (e + 1e-12)).toFixed(3) }); }
  const pcm = new Int16Array(L.length * 2); for (let i = 0; i < L.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  let s = ''; const u = new Uint8Array(pcm.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return { rows, b64: btoa(s), said: S.said };
});
await browser.close();
const data = Buffer.from(r.b64, 'base64'), hd = Buffer.alloc(44); hd.write('RIFF', 0); hd.writeUInt32LE(36 + data.length, 4); hd.write('WAVEfmt ', 8); hd.writeUInt32LE(16, 16); hd.writeUInt16LE(1, 20); hd.writeUInt16LE(2, 22); hd.writeUInt32LE(44100, 24); hd.writeUInt32LE(176400, 28); hd.writeUInt16LE(4, 32); hd.writeUInt16LE(16, 34); hd.write('data', 36); hd.writeUInt32LE(data.length, 40);
writeFileSync(join(out, 'chase.wav'), Buffer.concat([hd, data]));
for (const x of r.rows) console.log(`${x.name.padEnd(12)} rms ${x.rms} dB  peak ${x.peak}  share above 3 kHz ${x.high}`);
const at = (n) => r.rows.find((x) => x.name === n), heats = [1, 2, 3, 4, 5].map((h) => at(`heat ${h}`).rms), bad = [];
for (let i = 1; i < 5; i++) if (heats[i] <= heats[i - 1] - 0.3) bad.push(`heat ${i + 1} is no fuller than heat ${i}`);
if (at('heat 5').rms > -20) bad.push('Heat 5 is too loud to sit under the music'); if (r.rows.some((x) => x.peak > 0.9)) bad.push('a peak near clipping'); if (at('hushed').rms > -60) bad.push('it does not fall silent'); if (at('far off').rms > at('heat 2').rms - 3) bad.push('it does not fade with distance');
console.log(bad.length ? `FAIL ${bad.join('; ')}` : 'PASS the sound builds with the heat, sits under the music, fades and falls silent'); process.exit(bad.length || process.exitCode ? 1 : 0);
