// Unstoppable Heat (owner, 2026-12-29), the level past Heat 5: when it comes, its rules, its words, its aircraft and its sound. The rules run
// in the real chase (max-heat-sim.mjs); the sound is the game's own AudioEngine rendered by the browser. In the real page, seen:
// tests/unstoppable-heat-shoot.mjs.   node tests/unstoppable-heat.mjs
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..'), src = (p) => readFileSync(join(root, p), 'utf8'), f1 = (x) => x.toFixed(1);
let pass = 0, fail = 0;
const check = async (name, fn) => { try { const n = await fn(); pass++; console.log(`  PASS  ${name}${n ? `: ${n}` : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
const S = await import('./max-heat-sim.mjs'); await S.bundle(); const M = await S.load(), g = await S.makeGame(M), { DT } = S, six = M.CHASE.six, MPH = 2.236936;
const { Bot } = await import('./max-heat-bots.mjs');
const drive = (secs, seed, each, o = {}) => {
  S.startRun(M, g, { heat: 5, seed, v: 88, ...o }); const bot = new Bot(M, g, 'strong', seed), X = g.chase;
  for (let i = 0; i < secs / DT; i++) { g.over = false; g.pur.bust = 0; X.bar.lost = 0; bot.steer(g.input.c); if (each?.(X, i * DT) === false) return X; S.step(g); }
  return X;
};
await check('it starts once 60 s have been held at Heat 5, never sooner, and never on its own at a lower heat', () => {
  const got = []; for (const seed of [3, 8, 21]) { let at = -1; drive(100, seed, (X) => { if (X.six && at < 0) { at = X.bar.held; return false; } }); expect(at >= 60 && at < 75, `seed ${seed}: at ${at.toFixed(1)} s`); got.push(f1(at)); }
  let low = false; S.startRun(M, g, { heat: 3, seed: 4, v: 60 }); for (let i = 0; i < 8 / DT; i++) { g.pur.bust = 0; S.step(g); low ||= g.chase.six; } expect(!low, 'it came at a low heat'); return `at ${got.join(', ')} s held`;
});
await check('225 mph is the minimum, the car gets there, and too slow still ends the run', () => {
  // (up to the first crash: the police and the traffic are for the runs, unstoppable-heat-first.mjs)
  let v = 0, n = 0, k = 0; for (const seed of [8, 9, 10, 11]) drive(30, seed, (X, t) => { if (t < 1) return; if (t > 12 && g.collisions) return false; X.goSix(); expect(g.floorMph === 225, `the floor is ${g.floorMph}`); if (t > 12) { n++; v += Math.abs(g.phys.vx) * MPH; if (Math.abs(g.phys.vx) * MPH > 224) k++; } });
  expect(v / n > 215, `${f1(v / n)} mph on average`); expect(six.mph === 225 && six.after === 60, 'the table');
  // (held at a crawl, out of its free seconds)
  S.startRun(M, g, { heat: 5, seed: 8, v: 88 }); g.chase.goSix(); g.pur.free = 0; let t = 0; g.over = false; while (!g.over && t < 60) { g.phys.vx = 30; g.pur.free = 0; S.step(g); t += DT; } expect(g.over, 'held at 67 mph for a minute and never caught');
  return `${f1(v / n)} mph on average, over the minimum ${Math.round(100 * k / n)}% of the time; at 67 mph it is over after ${f1(t)} s`;
});
await check('the brakes and the handbrake do nothing; before it they work', () => {
  const slow = (on) => { S.startRun(M, g, { heat: 5, seed: 8, v: 100.6 }); g.traffic.cars.length = 0; g.over = false; if (on) g.chase.goSix(); for (let i = 0; i < 2 / DT; i++) { g.over = false; g.pur.bust = 0; g.input.c.steer = 0; g.input.c.throttle = 0; g.input.c.brake = 1; g.input.c.handbrake = on; S.step(g); } return g.phys.vx * MPH; };
  const was = slow(false), now = slow(true); expect(was < 190, `the brakes before it: ${f1(was)} mph`); expect(now > 215, `braking slows you to ${f1(now)} mph`); return `two seconds of full brake from 225 mph: ${f1(was)} mph at Heat 5, ${f1(now)} here`;
});
await check('no spikes in it: those on the road and on their way are gone, and none come, not even for hiding in the far left; at Heat 5 they do', () => {
  const lay = (on) => { let seen = 0, n0 = -1, was = 0, flat = 0; for (const seed of [3, 8, 21]) { S.startRun(M, g, { heat: 5, seed, v: 88 }); const X = g.chase; n0 = -1;
    for (let i = 0; i < 45 / DT; i++) { g.over = false; g.pur.bust = 0; X.bar.lost = 0; if (!on) X.bar.held = 0;
      if (on && n0 < 0 && (X.strips.list.some((k) => k.live && !k.passed) || i * DT > 25)) { was += X.strips.list.filter((k) => k.live && !k.passed).length; X.goSix(); n0 = X.strips.laid; }
      g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(0), Math.max(80, g.phys.vx)); g.traffic.cars.length = 0; S.step(g); if (on && n0 >= 0) { seen += X.strips.list.some((k) => k.live) ? 1 : 0; if (X.tyres.flat > 0) flat++; } }
    if (on) { expect(n0 >= 0, 'it never began'); expect(X.strips.laid === n0, `seed ${seed}: ${X.strips.laid - n0} laid in it`); } else seen += X.strips.laid; } return { seen, was, flat }; };
  const five = lay(false), six = lay(true); expect(five.seen > 0, 'none at Heat 5: the check sees nothing'); expect(six.was > 0, 'none lay on the road as it began'); expect(!six.seen && !six.flat, `${six.seen} steps with one on the road, ${six.flat} on a flat`); return `hiding in the far left: ${five.seen} at Heat 5; ${six.was} on the road as it began, all gone, none after`;
});
await check('it never cools, and it is gone with the run', () => {
  const X = drive(40, 21, (X, t) => { if (t > 1) X.goSix(); if (t > 2) X.bar.lost = 99; }); expect(X.six && X.heat === 5, 'it cooled'); S.startRun(M, g, { heat: 1, seed: 3, v: 60 }); expect(!g.chase.six && g.chase.sixT === 0, 'the next run began in it');
});
await check('its words: the voice line is the owner\'s; no player reads "Heat 6"; no long dashes', () => {
  expect(M.LINES.heat6.text === "Unstoppable heat. There's no going back.", M.LINES.heat6.text); expect(!/six|6/i.test(M.LINES.heat6.from + M.LINES.heat6.text), 'its line names a number');
  const strip = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, ''), files = ['src/ui/HUD.tsx', 'src/ui/App.tsx', 'src/game/Game.ts', 'src/ui/Settings.tsx', 'src/game/pursuit/radio.ts'];
  for (const f of files) expect(!/heat[\s-]+(6|six)\b/i.test(strip(src(f))), `${f} says it`); const hud = /<div className="hud-thought"[^\n]*\n[^\n]*/.exec(src('src/ui/HUD.tsx'))?.[0] ?? ''; expect(!/\u2014|\u2013/.test(hud), 'a long dash');
  expect(/<p>They've cut<br \/>my brakes!!<\/p>/.test(hud), 'the driver\'s bubble'); expect(!/comic/i.test(src('src/ui/App.tsx') + strip(src('src/game/Game.ts'))), 'the comic page is still there');
  expect(/data-six', pu\.six/.test(src('src/ui/HUD.tsx')) && /\.hud-heat\[data-six\] > :is\(b, \.heat-pips\) \{ display: none !important/.test(src('src/ui/styles.css')), 'the icon stays');
});

await check('the parked police: rows across some of the lanes, two or more always open, one of them in reach of the last; they never move but for those that come the wrong way', () => {
  const kinds = [0, 0, 0]; let rows = 0, least = 9, at0 = 1e9, moved = 0, wrong = 0, drove = 0; const gaps = [];
  for (const seed of [3, 8, 21, 40]) {
    S.startRun(M, g, { heat: 5, seed, v: 100 }); const X = g.chase, spot = new Map(); X.goSix(); const seen = new Set(); let L = 2;
    for (let i = 0; i < 60 / DT; i++) { g.over = false; g.pur.bust = 0; const k = X.parked.next(g.view()); if (k && k.s - g.phys.s < 200) L = k.open; L = Math.max(1, Math.min(L, g.path.lanes - 1)); g.traffic.cars.splice(0, 1e9, ...g.traffic.cars.filter((c) => c.cop)); g.input.c.steer = 0; g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(L), 101); S.step(g);
      for (const q of X.parked.rows) if (q.live) for (const c of q.units) { const o = spot.get(c); if (!o) { spot.set(c, [c.x, c.z]); if (X.sixT < at0) at0 = X.sixT; expect(q.s - g.phys.s > 850, `one came ${f1(q.s - g.phys.s)} m ahead, in sight`); kinds[c.cls === 5 ? 2 : c.cls]++; } else if (c.roll !== undefined) drove = Math.max(drove, Math.hypot(c.x - o[0], c.z - o[1])); else moved = Math.max(moved, Math.hypot(c.x - o[0], c.z - o[1])); }
      for (const l of X.parked.log) if (!seen.has(l)) { seen.add(l); rows++; if (l.charge) wrong++; if (l.gap) gaps.push(l.gap); let n = 0; for (let j = 0; j < l.lanes; j++) if (!(l.mask & (1 << j))) n++; least = Math.min(least, n); expect(n >= 2 && !(l.mask & (1 << l.open)), `${l.mask.toString(2)} of ${l.lanes}`); }
    }
    S.startRun(M, g, { heat: 5, seed, v: 80 }); for (let i = 0; i < 5 / DT; i++) { g.over = false; g.pur.bust = 0; S.step(g); } expect(!g.chase.parked.count && !g.traffic.cops.some((c) => c.parked), 'some at Heat 5');
  }
  gaps.sort((a, b) => a - b); expect(rows > 40, `${rows} rows`); expect(wrong > 5 && drove > 60, `${wrong} the wrong way, ${f1(drove)} m`); expect(gaps[0] > 2.3, `two rows ${f1(gaps[0])} s apart`); expect(moved < 0.05, `a parked one moved ${moved.toFixed(2)} m`); expect(kinds.every((n) => n > 5), `patrol, SUV, SWAT ${kinds}`); expect(at0 >= six.park.from, `the first at ${f1(at0)} s`);
  return `${rows} rows in 4 minutes, ${wrong} of them the wrong way, ${f1(gaps[0])} to ${f1(gaps.at(-1))} s apart, never under ${least} lanes open; ${kinds[0]} patrol cars, ${kinds[1]} SUVs, ${kinds[2]} SWAT trucks`;
});
await check('its words come with the voice, one at a time, and are out before the driver\'s thought', () => {
  expect(six.words.map((w) => w[1]).join(' ') + '' === "UNSTOPPABLE HEAT THERE'S NO GOING BACK", 'not the line'); expect(six.words.every((w, i) => !i || w[0] > six.words[i - 1][0]) && six.wordsOut <= six.thought[0], 'the times'); expect(M.LINES.heat6.text.toUpperCase().replace(/[.]/g, '') === six.words.map((w) => w[1]).join(' '), 'they are not the voice\'s'); });

// ---- the aircraft
const air = await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { HeatSix, FLEET, COME, LEAVE } from './src/game/pursuit/show/heatSix';` }, bundle: true, write: false, format: 'esm', logLevel: 'error' });
const A = await import(`data:text/javascript;base64,${Buffer.from(air.outputFiles[0].text).toString('base64')}`);
await check('three fighters and two black planes: from behind you, over you, held there over the road, and gone after it', () => {
  const note = [];
  for (const wide of [false, true]) for (const p of g.net.mains.slice(0, 6)) {
    const H = new A.HeatSix(), at = { x: 0, y: 0, z: 0, h: 0 }, c = { x: 0, y: 0, z: 0, psi: 0, v: 101, path: p, s: p.len * 0.2, d: 0 }, step = (on) => { c.s += c.v / 60; p.at(c.s, 0, at); Object.assign(c, { x: at.x, y: at.y, z: at.z, psi: at.h }); H.tick(1 / 60, on, c, wide, false); };
    const ahead = (o) => (o.x - c.x) * Math.sin(c.psi) + (o.z - c.z) * Math.cos(c.psi); step(false); expect(!H.here, 'there before it'); step(true); expect(H.planes.every((o) => o.here && ahead(o) < -100), 'they do not start behind you');
    let up = 1e9; for (let i = 0; i < 60 * 14 && c.s < p.len - 700; i++) { step(true); if (i > 300) for (const o of H.planes) { up = Math.min(up, o.y - c.y); expect(o.ahead > 35 && o.ahead < 130, `${f1(o.ahead)} m ahead`); } } expect(up > 8, `${f1(up)} m over the road`);
    for (let i = 0; i < 60 * (A.LEAVE + 0.2); i++) step(false); expect(!H.here, 'still there after it'); if (!note.length || p === g.net.mains[0]) note.push(`${wide ? 'on its side' : 'upright'} never under ${f1(up)} m`);
  }
  const H = new A.HeatSix(); expect(H.tris < 3200 && H.bytes < 160 * 1024, `${H.tris} triangles, ${H.bytes} bytes`); return `${note.join(', ')}; ${H.tris} triangles in one draw call`;
});

// ---- the sound
const SR = 48000, pcm = (file, ch = 1) => { const b = execFileSync('ffmpeg', ['-v', 'error', '-i', join(root, file), '-ac', String(ch), '-ar', String(SR), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
/** how the join compares with the inside of the loop: the jump from one sample to the next, and the level 50 ms either side */
const seam = (x, a, n) => {
  const jump = Math.abs(x[a] - x[a + n - 1]); let usual = 0; for (let i = a + 1; i < a + n; i++) usual = Math.max(usual, Math.abs(x[i] - x[i - 1]));
  const rms = (i, m) => { let e = 0; for (let k = i; k < i + m; k++) e += x[k] ** 2; return Math.sqrt(e / m); }, m = SR * 0.05; return { jump, usual, before: rms(a + n - m, m), after: rms(a, m) };
};
await check('the faster song goes round with no gap', () => {
  const x = pcm('src/game/audio/music/heat6-edm.m4a'), n = Math.round(40 * 240 / 170 * SR); expect(x.length >= n - 2, `${(x.length / SR).toFixed(3)} s of sound for a loop of ${(n / SR).toFixed(3)}`); const s = seam(x, 0, Math.min(n, x.length));
  expect(s.jump < s.usual, `a jump of ${s.jump.toFixed(3)}`); expect(s.before > 0.01 && s.after > 0.01, `silence at the join: ${s.before.toFixed(3)} | ${s.after.toFixed(3)}`); return `${(n / SR).toFixed(2)} s round; ${s.before.toFixed(2)} | ${s.after.toFixed(2)} at the join, a step of ${s.jump.toFixed(3)} (the song's own go to ${s.usual.toFixed(2)})`;
});
const js = (await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { AudioEngine } from './src/game/audio/AudioEngine'; export { LINES } from './src/game/pursuit/radio'; export { round } from './src/game/audio/pursuitSound';` }, bundle: true, write: false, format: 'iife', globalName: 'PS', logLevel: 'error', loader: { '.mp3': 'empty', '.m4a': 'empty' }, define: { 'import.meta.env': '{}' } })).outputFiles[0].text;
const uri = (f) => `data:audio/mpeg;base64,${readFileSync(join(root, f)).toString('base64')}`, clips = { './radio/heat6.mp3': uri('src/game/audio/radio/heat6.mp3') }; for (const f of ['brake-line-cut', 'heat6-riser', 'fighter-flyover', 'spyplane-overhead']) clips[`./heat/${f}.mp3`] = uri(`src/game/audio/heat/${f}.mp3`);
const args = ['--no-sandbox'], browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args })), page = await browser.newPage(); page.on('pageerror', (e) => { fail++; console.log('  FAIL  page error', String(e)); });
await page.setContent('<p>heat</p>'); await page.addScriptTag({ content: js });
/** 9 s: at 1 s it begins; at 4.8 s the voice is out and the jets are heard. `loud`: every slider at its end */
const run = (o) => page.evaluate(async ({ clips, SR, o }) => {
  const SECS = 9, raw = new OfflineAudioContext(2, SR * SECS, SR); Object.defineProperty(raw, 'state', { get: () => 'running' }); const go = raw.resume.bind(raw); window.AudioContext = function () { return raw; };
  let q = 7; Math.random = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const E = new PS.AudioEngine(); E.vol = o.loud ? { master: 1, engine: 1, ambient: 1 } : { master: 0.8, engine: 0.6, ambient: 0.7 }; E.start(); E.beginPursuit(); const P = E.pursuit; await P.load(clips, (p) => /([^/]+)\.mp3$/.exec(p)[1]); const DT = 0.05, L = PS.LINES.heat6, got = {};
  for (let k = 0; k * DT < SECS - 1e-6; k++) { const t = k * DT, f = () => {
    if (k === 20 && !o.none) { E.chaseSound('six'); got.secs = E.radioSay('heat6', L.from, L.text, 2, true); got.loaded = P.clips.size; } if (k === 96 && !o.none) E.chaseSound('flyover');
    E.update(DT, { rpm: 7000, throttle: 1, speed: 100, slip: 0, limiter: false, scrape: 0, cockpit: false }); E.hearPursuit(DT, { heat: 5, near: 25, side: 0, units: 7, calm: false, light: 0, jets: -1, flat: 0, nitro: 0, link: 0, v: 100, six: k > 96 && !o.none && !(o.end && k > 130) }); got.planes = !!P.planes; };
    if (!k) f(); else void raw.suspend(t).then(() => { f(); go(); }); }
  const b = await raw.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1); let peak = 0; for (let i = 0; i < l.length; i++) peak = Math.max(peak, Math.abs(l[i]), Math.abs(r[i]));
  const rms = (a, z) => { let e = 0; for (let i = a * SR | 0; i < z * SR; i++) e += l[i] ** 2; return 10 * Math.log10(e / ((z - a) * SR) + 1e-12); };
  const s = PS.round(raw, P.clips.get('spyplane-overhead')), d = s.getChannelData(0); let usual = 0, low = 1; for (let i = 1; i < d.length; i++) usual = Math.max(usual, Math.abs(d[i] - d[i - 1]));
  for (let i = 0; i + 4800 <= d.length; i += 2400) { let e = 0; for (let j = 0; j < 4800; j++) e += d[i + j] ** 2; low = Math.min(low, Math.sqrt(e / 4800)); }
  return { ...got, peak: 20 * Math.log10(peak), page: rms(1, 1.4), voice: rms(1.7, 4.5), fly: rms(5.8, 7.4), loop: { secs: s.duration, jump: Math.abs(d[0] - d[d.length - 1]), usual, low } };
}, { clips, SR, o });
const on = await run({}), none = await run({ none: true }), loud = await run({ loud: true }), end = await run({ end: true }); await browser.close();
await check('the line is cut, the voice over everything, the jets as it ends', () => {
  expect(on.loaded === 5, `${on.loaded} of 5 recordings decoded`); expect(on.page - none.page > 0, `the snap: ${f1(on.page - none.page)} dB over the mix`); expect(on.voice - none.voice > 3, `the voice: ${f1(on.voice - none.voice)} dB`); expect(on.secs < six.roar + 1.1, `its last echo is out after ${on.secs.toFixed(2)} s, the jets at ${six.roar}`); expect(on.fly - none.fly > 1, `the jets: ${f1(on.fly - none.fly)} dB`);
  return `snap +${f1(on.page - none.page)} dB, voice +${f1(on.voice - none.voice)} dB (its last echo out at ${on.secs.toFixed(2)} s the jets at ${six.roar}), jets +${f1(on.fly - none.fly)} dB over the mix`;
});
await check('never over the ceiling, with every slider up too', () => { expect(on.peak <= -1 && loud.peak <= -1, `${f1(on.peak)}, ${f1(loud.peak)} dBFS`); return `${f1(on.peak)} dBFS, turned up ${f1(loud.peak)}`; });
await check('the planes\' loop has no seam and stops with the level', () => { const L = on.loop; expect(L.jump < L.usual && L.low > 0.1, `a jump of ${L.jump.toFixed(3)}, down to ${L.low.toFixed(3)}`); expect(on.planes && !end.planes, 'it plays on after it'); return `${L.secs.toFixed(2)} s round, never under ${L.low.toFixed(2)}`; });
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
