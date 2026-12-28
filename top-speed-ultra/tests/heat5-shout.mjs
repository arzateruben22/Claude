// Heat 5's shouted radio warning (owner, 2026-12-27: "make a super loud voice effect like this when heat level 5 appears"):
// when it comes, and that it is the loudest thing in Pursuit, never past what is safe. The rules run in the real chase
// (max-heat-sim.mjs, freeway and streets); the sound is the game's own AudioEngine, rendered offline by the browser with
// Pursuit's own music under it, once with the shout and once without, so every number is one against the other.
//   node tests/heat5-shout.mjs [--out=<dir for the wavs>] [--root=<another top-speed-ultra to test>] [--clip=<another mp3>]
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const here = resolve(dirname(fileURLToPath(import.meta.url)), '..'), root = resolve(arg('root') ?? here), out = resolve(arg('out') ?? join(here, 'tests', 'out', 'shout')); mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = async (name, fn) => { try { const n = await fn(); pass++; console.log(`  PASS  ${name}${n ? `: ${n}` : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
const TEXT = 'Heat five! SWAT is moving in!';

// ------------------------------------------------------------------------------------------------ when it comes
const S = await import(pathToFileURL(join(root, 'tests', 'max-heat-sim.mjs')).href); await S.bundle(); const M = await S.load(), g = await S.makeGame(M), { DT } = S;
const { Bot } = await import(pathToFileURL(join(root, 'tests', 'max-heat-bots.mjs')).href);
/** a run from Heat 4, almost 5: every heat that came, every line that was said, `secs` s of it */
const run = (street, seed, secs) => {
  if (street) S.startStreet(M, g, { heat: 4, seed }); else S.startRun(M, g, { heat: 4, seed, v: 60 });
  const bot = street ? null : new Bot(M, g, 'strong', seed), X = g.chase, ups = [], on = X.on, said = []; let last = null; X.on = (e, i) => { if (e === 'heat' && i === '5') ups.push(X.t); on(e, i); }; X.bar.bar = 4.9;
  for (let i = 0; i < secs / DT; i++) {
    g.over = false; g.pur.bust = 0; if (bot) bot.steer(g.input.c); else { g.input.c.steer = 0; g.input.c.throttle = g.phys.vx < 14 ? 0.7 : 0; } S.step(g);
    const l = X.radio.log.at(-1); if (l && l !== last) { last = l; said.push({ ...l, text: X.radio.line?.text, from: X.radio.line?.from, left: X.radio.left }); }
  }
  X.on = on; return { ups, said };
};
for (const street of [false, true]) await check(`${street ? 'on the streets' : 'on the freeway'} it comes in the same step as the fifth star, shouted, with its words on the screen, and nobody talks over it`, () => {
  let runs = 0, next = 1e9, jets = 0;
  for (const seed of [3, 8, 21]) {
    const { ups, said } = run(street, seed, 26), mine = said.filter((l) => l.id === 'heat5'); expect(ups.length === 1 && mine.length === 1, `Heat 5 came ${ups.length} times, its line ${mine.length} times`);
    const [l] = mine; expect(Math.abs(l.t - ups[0]) < DT / 2, `${(l.t - ups[0]).toFixed(3)} s after the star`); expect(l.text === TEXT, `the line is "${l.text}"`); expect(l.shout, 'it is not shouted'); expect(l.left >= 2.5 - DT, `the line shows ${l.left} s, less than it is shouted`);
    for (const q of said) if (q !== l && q.t > l.t) { next = Math.min(next, q.t - l.t); expect(q.t - l.t >= 2.6, `"${q.text}" ${(q.t - l.t).toFixed(1)} s into it`); if (q.id === 'jets') jets++; } runs++;
  }
  expect(jets > 0, 'the jets were never called'); return `${runs} runs, the next line ${next.toFixed(1)} s after it at the soonest, the jets called ${jets} times`;
});
await check('it cools and comes back: shouted again, but not twice inside half a minute (then it is only said)', () => {
  S.startRun(M, g, { heat: 4, seed: 5, v: 60 }); const X = g.chase, R = X.radio, got = [];
  for (const t of [100, 122, 131, 161]) { R.quiet = 0; R.say('heat5', t, true); got.push([t, R.log.at(-1).shout, R.left]); }
  expect(got.map((x) => +x[1]).join('') === '1010', JSON.stringify(got)); return 'at 0, 31 s: shouted; at 22, 61 (30 after the last): said';
});
await check('a pause in the middle of it (a call, the lock screen, the button): shouted again from the start, its words up as long; once its words are out, or for any other line, nothing is said again', () => {
  g.ears ??= {}; const audio = g.audio, said = [], X = g.chase, R = X.radio, got = []; const mine = { radioSay: (id, f, t, s, shout) => { said.push([id, !!shout]); return 0; }, beginPursuit() {}, suspend() {}, resume() {}, rise: 0 }; g.audio = new Proxy(audio, { get: (o, k) => mine[k] ?? o[k] });
  const ear = (secs) => { for (let i = 0; i < Math.max(1, Math.round(secs / DT)); i++) { g.listen(); if (i || secs) R.tick(DT); } }, pause = () => { g.setPaused(true); g.setPaused(false); g.listen(); };
  try {
    for (const [id, at] of [['heat5', 0], ['heat5', 0.1], ['heat5', 0.6], ['heat5', 2.1], ['heat5', 2.45], ['heat5', 3], ['heat4', 0.6]]) {
      S.startRun(M, g, { heat: 4, seed: 5, v: 60 }); R.reset(); g.heardLine = null; said.length = 0; g.listen(); R.say(id, 50, true); if (at) ear(at); pause();
      got.push([id, at, said.length, R.left]); const again = id === 'heat5' && at < 2.4 && at > 0; expect(said.length === (again ? 2 : 1), `${id} paused at ${at} s: said ${said.length} times`);
      expect(said.every((s) => s[1] === (id === 'heat5')), 'the second time it is not shouted'); if (again) expect(R.left > 2.55, `${R.left} s left for its words`);
    }
    // (over and over: no other line may come while it is shouted)
    R.reset(); R.say('heat5', 90, true); for (let i = 0; i < 5; i++) { ear(2); pause(); } for (let t = 0; t < 2.55; t += DT) { expect(!R.say('truck', 101), 'another line over the shout'); R.tick(DT); }
  } finally { g.audio = audio; }
  return got.map(([id, at, n]) => `${id} at ${at} s: ${n === 2 ? 'again' : 'once'}`).join(', ');
});

// ------------------------------------------------------------------------------------------------ what it sounds like
const own = join(root, 'src/game/audio/radio/heat5.mp3'), file = arg('clip') ?? own, SR = 48000;
const wav = (args) => execFileSync('ffmpeg', ['-v', 'error', ...args, '-f', 's16le', '-'], { maxBuffer: 1 << 28 });
await check('the file: a radio call of 2 to 2.6 s, small enough for the one page', () => {
  expect(existsSync(file), 'there is none'); const n = wav(['-i', file, '-ac', '1', '-ar', String(SR)]).length / 2 / SR, kb = Math.ceil(statSync(file).size / 3) * 4 / 1024;
  expect(n >= 1.9 && n <= 2.65, `${n.toFixed(2)} s`); expect(kb < 60, `${kb.toFixed(0)} KB in the page`); return `${n.toFixed(2)} s, ${kb.toFixed(0)} KB in the page`;
});
const js = (await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { AudioEngine } from './src/game/audio/AudioEngine'; export { LINES } from './src/game/pursuit/radio';` }, bundle: true, write: false, format: 'iife', globalName: 'PS', logLevel: 'error' })).outputFiles[0].text;
const music = wav(['-ss', '40', '-t', '12', '-i', join(root, 'src/game/audio/music/shadow-circuit.m4a'), '-ac', '2', '-ar', String(SR)]).toString('base64'), clip = existsSync(file) ? `data:audio/mpeg;base64,${readFileSync(file).toString('base64')}` : '';
const args = ['--no-sandbox'], browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const page = await browser.newPage(); page.on('pageerror', (e) => { fail++; console.log('  FAIL  page error', String(e)); }); await page.setContent('<p>shout</p>'); await page.addScriptTag({ content: js });
await page.evaluate(({ music, clip, SR }) => {
  const bin = (b) => { const s = atob(b), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }, pcm = new Int16Array(bin(music).buffer);
  window.fetch = () => { throw new Error('a request'); };                 // (the page may ask for nothing: a host's rules can refuse it)
  // K-weighting (ITU-R BS.1770, at 48 kHz) and the loudness of a stretch
  const biquad = (x, [b0, b1, b2, a1, a2]) => { const y = new Float64Array(x.length); let p = 0, q = 0, r = 0, s = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * p + b2 * q - a1 * r - a2 * s; q = p; p = x[i]; s = r; r = v; y[i] = v; } return y; };
  const K = (x) => biquad(biquad(x, [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585]), [1, -2, 1, -1.99004745483398, 0.99007225036621]);
  /** 9 s of a Pursuit: Heat 4, at 3 s Heat 5. `o`: vol, say (the line is said), clip, shout, silent (the clip without its sound), hush (s: half a second's pause), again (s: it is said again), boom */
  window.render = async (o) => {
    let q = 7; Math.random = () => (q = (q * 16807) % 2147483647) / 2147483647;
    const SECS = 9, raw = new OfflineAudioContext(2, SR * SECS, SR); Object.defineProperty(raw, 'state', { get: () => 'running' }); const go = raw.resume.bind(raw);
    window.AudioContext = function () { return raw; };
    const A = new PS.AudioEngine(), vol = { master: 0.8, engine: 0.6, ambient: 0.7, music: 0.75, ...o.vol }; A.vol = { master: vol.master, engine: vol.engine, ambient: vol.ambient }; A.start(); A.beginPursuit(); const P = A.pursuit;
    if (clip && o.clip !== false) { await P.load({ './radio/heat5.mp3': clip }, () => 'heat5'); if (o.silent) for (const b of P.clips.values()) b.getChannelData(0).fill(0); }
    const track = raw.createBuffer(2, pcm.length / 2, SR); for (let c = 0; c < 2; c++) { const d = track.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = pcm[i * 2 + c] / 32768; }
    const s = raw.createBufferSource(), m = raw.createGain(); m.gain.value = vol.music * 0.58; s.buffer = track; s.connect(m); m.connect(A.scoreBus); s.start(0);      // (Score.ts's own level for Shadow Circuit)
    const DT = 0.05, L = PS.LINES.heat5;
    for (let k = 0; k * DT < SECS - 1e-6; k++) {
      const t = k * DT, f = () => {
        if (k === 60 && o.say !== false) A.radioSay('heat5', L.from, L.text, 2, o.shout !== false);
        if (o.again && k === Math.round(o.again / DT)) A.radioSay('heat5', L.from, L.text, 2, true);
        if (o.boom && k === 70) P.boom();
        A.update(DT, { rpm: 6400 + 900 * Math.sin(t * 2), throttle: 1, speed: 72, slip: 0, limiter: false, scrape: 0, cockpit: false });
        A.hearPursuit(DT, o.hush && t >= o.hush && t < o.hush + 0.5 ? null : { heat: t < 3 ? 4 : 5, near: 25, side: 0.3, units: 7, calm: false, light: 2, jets: -1, flat: 0, nitro: 0, link: 0, v: 72 });
      };
      if (k === 0) f(); else void raw.suspend(t).then(() => { f(); go(); });
    }
    const b = await raw.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), kl = K(l), kr = K(r);
    const loud = (a, z) => { let e = 0; for (let i = Math.floor(a * SR); i < z * SR; i++) e += kl[i] ** 2 + kr[i] ** 2; return -0.691 + 10 * Math.log10(e / ((z - a) * SR) + 1e-12); };
    // the true peak: four times the samples, each from the 24 around it
    const taps = [1, 2, 3].map((p) => Array.from({ length: 24 }, (_, i) => { const x = i - 11 - p / 4; return Math.sin(Math.PI * x) / (Math.PI * x) * (0.5 + 0.5 * Math.cos(Math.PI * x / 12.5)); }));
    let tp = 0; for (const d of [l, r]) for (let i = Math.floor(2.9 * SR); i < d.length - 12; i++) { const v = Math.abs(d[i]); if (v > tp) tp = v; if (v > 0.35) for (const h of taps) { let y = 0; for (let j = 0; j < 24; j++) y += d[i - 11 + j] * h[j]; if (Math.abs(y) > tp) tp = Math.abs(y); } }
    const all = new Int16Array(l.length * 2); for (let i = 0; i < l.length; i++) { all[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; all[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    const u = new Uint8Array(all.buffer); let w = ''; for (let i = 0; i < u.length; i += 32768) w += String.fromCharCode(...u.subarray(i, i + 32768));
    window.last = { l, r }; const steps = []; for (let t = 0; t < SECS - 0.1; t += 0.1) steps.push(+loud(t, t + 0.1).toFixed(2));
    let first = -1; if (window.base) for (let i = Math.floor(2.9 * SR); i < l.length; i++) if (Math.abs(l[i] - window.base[i]) > 0.02) { first = i / SR; break; }
    // (the shout alone, before a pause, in the first thousandths of a second of it, and once it has faded)
    let cut = null; if (o.hush && window.hushed) { const rms = (a, z) => { let e = 0, n = 0; for (let i = Math.floor(a * SR); i < z * SR; i++, n++) e += (l[i] - window.hushed[i]) ** 2; return Math.sqrt(e / n); }; cut = [rms(o.hush - 0.05, o.hush), rms(o.hush + 0.003, o.hush + 0.008), rms(o.hush + 0.12, o.hush + 0.4)]; }
    return { cut, talk: loud(3.15, 5.3), after: loud(7.2, 8.8), before: loud(1, 2.9), tp: 20 * Math.log10(tp + 1e-9), steps, first, said: P.said, wav: o.keep ? btoa(w) : '' };
  };
}, { music, clip, SR });
const render = (o) => page.evaluate((o) => window.render(o), o), f1 = (x) => x.toFixed(1);
const keep = (name, r) => { const d = Buffer.from(r.wav, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(SR, 24); h.writeUInt32LE(SR * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40); writeFileSync(join(out, name), Buffer.concat([h, d])); };
const without = await render({ say: false, keep: true }); keep('without.wav', without); await page.evaluate(() => { window.base = window.last.l; });
const full = await render({ keep: true }), under = await render({ silent: true }); keep('heat5.wav', full);
console.log(`        the mix around it ${f1(without.talk)} LUFS (true peak ${f1(without.tp)} dB), with the shout ${f1(full.talk)} (${f1(full.tp)}), under it ${f1(under.talk)}`);
await check('it is there at once, about 6 dB over the mix around it, from the recording', () => {
  const over = full.talk - without.talk, late = full.first - 3; expect(over >= 5.5 && over <= 8.5, `${f1(over)} dB over`); expect(late >= 0 && late < 0.03, `it starts ${late.toFixed(3)} s after the star`);
  expect(full.said.at(-1).clip && full.said.at(-1).shout, 'the recording did not play'); return `${f1(over)} dB over, ${(late * 1000).toFixed(0)} ms after the star`;
});
await check('music, engine and sirens step back under it and come back smoothly', () => {
  const down = without.talk - under.talk, back = (t) => under.steps[Math.round(t * 10)] - without.steps[Math.round(t * 10)], end = 3 + full.said.at(-1).secs; expect(down >= 10, `only ${f1(down)} dB down`);
  let most = 0; for (let t = end; t < end + 1.6; t += 0.1) most = Math.max(most, back(t + 0.1) - back(t)); expect(most < 6, `a jump of ${f1(most)} dB in a tenth of a second`);
  expect(back(end + 0.5) < -0.8 && Math.abs(back(end + 1.6)) < 0.6 && Math.abs(under.after - without.after) < 0.3, `${f1(back(end + 0.5))} dB after half a second, ${f1(back(end + 1.6))} after 1.6`);
  return `${f1(down)} dB down; ${f1(back(end + 0.2))}, ${f1(back(end + 0.5))}, ${f1(back(end + 1))} dB at 0.2, 0.5 and 1 s after it`;
});
await check('never over -1 dBFS (true peak): as the sliders come, with everything turned up, and with the jets breaking over it', async () => {
  const max = { master: 1, engine: 1, ambient: 1, music: 1 }, up = await render({ vol: max }), was = await render({ vol: max, say: false }), jets = await render({ boom: true }), both = await render({ vol: max, boom: true }), tps = [full, up, jets, both].map((r) => r.tp);
  const inShout = (r) => Math.max(...r.steps.slice(31, 54)), top = Math.max(inShout(up), inShout(both)) - inShout(full); expect(Math.max(...tps) <= -1, `${tps.map(f1)} dBFS (without it, turned up: ${f1(was.tp)})`); expect(top < 1.5, `turned all the way up it is ${f1(top)} dB louder`);
  return `${tps.map(f1).join(', ')} dBFS; all the way up it is ${f1(top)} dB louder than by default`;
});
await check('it follows the sliders, and with the sound off, or its own slider at nothing, it is silent and nothing steps back', async () => {
  const half = await render({ vol: { master: 0.4 } }), off = await render({ vol: { master: 0 } }), road = await render({ vol: { ambient: 0 } }), roadW = await render({ vol: { ambient: 0 }, say: false }), d = full.talk - half.talk;
  expect(d > 5 && d < 7, `half the master: ${f1(d)} dB less`); expect(off.talk < -90 && off.tp < -80, `off: ${f1(off.talk)} LUFS, ${f1(off.tp)} dBFS`); expect(Math.abs(road.talk - roadW.talk) < 0.2, `its slider at nothing: ${f1(road.talk - roadW.talk)} dB`); return `half the master is ${f1(d)} dB less; off is silence`;
});
await check('a recording that will not decode: the voice made in code says it louder than the mix, and inside the ceiling', async () => {
  const made = await render({ clip: false, keep: true }), was = await render({ clip: false, shout: false }), over = made.talk - without.talk; keep('made.wav', made); expect(!made.said.at(-1).clip, 'there was a recording');
  expect(over >= 2.5, `${f1(over)} dB over the mix (said, not shouted: ${f1(was.talk - without.talk)})`); expect(made.tp <= -1, `${f1(made.tp)} dBFS`); return `${f1(over)} dB over the mix; said, not shouted, ${f1(was.talk - without.talk)}`;
});
await check('back within the half minute it is only said: its words stay on the screen until the voice is done', async () => {
  const r = await render({ shout: false }), { secs, clip, shout } = r.said.at(-1), show = M.LINES.heat5.show ?? 2; expect(clip && !shout, 'not said from the recording'); expect(show >= secs, `the voice talks for ${secs.toFixed(2)} s, its words are up for ${show}`); return `${secs.toFixed(2)} s of voice, ${show} s of words`;
});
await check('a pause in the middle of it: it fades, never cut dead; the rest is back at once; shouted again after it, as loud as the first time, and then the rest is back again', async () => {
  const w = await render({ hush: 3.6, say: false }); await render({ hush: 3.6, silent: true }); await page.evaluate(() => { window.hushed = window.last.l; });
  const p = await render({ hush: 3.6 }), a = await render({ hush: 3.6, again: 4.1 }), at = (r, t) => r.steps[Math.round(t * 10)], [was, first, gone] = p.cut;
  expect(first > was * 0.15 && gone < was * 0.01, `the shout by itself: ${was.toFixed(3)}, ${first.toFixed(3)} 3 to 8 ms after, ${gone.toFixed(4)} later`); expect(Math.abs(at(p, 5.2) - at(w, 5.2)) < 0.8, `the rest is ${f1(at(p, 5.2) - at(w, 5.2))} dB from what it would be`);
  const avg = (r, x, z) => { const q = r.steps.slice(Math.round(x * 10), Math.round(z * 10)); return 10 * Math.log10(q.reduce((s, v) => s + 10 ** (v / 10), 0) / q.length); }, d = avg(a, 4.2, 6.4) - avg(full, 3.1, 5.3);
  expect(Math.abs(d) < 1, `the second time it is ${f1(d)} dB from the first`); expect(Math.abs(at(a, 8.4) - at(w, 8.4)) < 0.6, `after it the rest is ${f1(at(a, 8.4) - at(w, 8.4))} dB from what it would be`); expect(a.tp <= -1, `${f1(a.tp)} dBFS`);
  return `the rest is back within a second; again it is ${f1(d)} dB from the first, and the rest ${f1(at(a, 8.4) - at(w, 8.4))} dB from what it would be after it`;
});
await browser.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
