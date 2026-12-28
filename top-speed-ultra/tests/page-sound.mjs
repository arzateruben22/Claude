// Leaving the page silences everything of ours within half a second, nothing sounds while away, and what belongs to the
// moment comes back softly, once (src/game/audio/pageSound.ts). Every AudioContext's output is measured in the audio thread
// itself (512 frames at a time), so a busy page cannot hide a burst.
//   npm run build, and both venue pages (src/onfoot/vite.config.ts, vite.sportsbar.config.ts), then
//   node tests/page-sound.mjs [dist] [--only=tap|menu|drive|pursuit|lot57|vv|schefller|voice]
// (tap: a page that was never hidden; its first tap, a real press of the mouse, starts the sound)
import { build } from 'esbuild'; import { resolve, join } from 'node:path'; import { createServer } from 'node:http'; import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright'; import { venueBrowser } from './venue-browser.mjs';
const dist = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist'), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
let bad = 0; const say = (ok, name, note) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}: ${note}`); if (!ok) bad++; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const meter = () => {
  const code = `registerProcessor('meter', class extends AudioWorkletProcessor { constructor() { super(); this.n = 0; this.s = 0; this.p = 0; }
    process([i]) { const c = i[0]; if (c) for (const x of c) { this.s += x * x; this.p = Math.max(this.p, Math.abs(x)); } this.n += 128;
      if (this.n >= 512) { this.port.postMessage([Date.now(), Math.sqrt(this.s / this.n), this.p, currentTime]); this.n = this.s = this.p = 0; } return true; } })`;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })), taps = new Map(), log = [], ctxs = [], connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...a) {
    const c = this.context;
    if (to === c?.destination && c instanceof AudioContext) {
      let t = taps.get(c);
      if (!t) { t = c.createGain(); taps.set(c, t); const id = ctxs.push(c) - 1; c.audioWorklet.addModule(url).then(() => { const w = new AudioWorkletNode(c, 'meter', { channelCount: 1, channelCountMode: 'explicit' }); w.port.onmessage = ({ data }) => log.push([id, ...data]); connect.call(t, w); connect.call(w, c.destination); }).catch((e) => { window.__meterError = String(e); }); }
      connect.call(this, t);
    }
    return connect.call(this, to, ...a);
  };
  let hidden = false; Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  // (a hidden page draws nothing, so its frames stop too)
  const raf = window.requestAnimationFrame.bind(window); let held = [], still = false; window.requestAnimationFrame = (f) => (still ? (held.push(f), 1e9 + held.length) : raf(f));
  window.__p = { log, ctxs, now: () => Date.now(),
    leave(how) { still = true; if (how !== 'pagehide') { hidden = true; document.dispatchEvent(new Event('visibilitychange')); } if (how !== 'visibility') dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true })); return Date.now(); },
    back(how) { still = false; if (how !== 'visibility') dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); if (how !== 'pagehide') { hidden = false; document.dispatchEvent(new Event('visibilitychange')); } const h = held; held = []; for (const f of h) raf(f); return Date.now(); },
    // the loudest 512 frames, the mean and the loudest sample from a to b, all contexts
    level(a, b) { const l = log.filter((x) => x[1] >= a && x[1] < b); return { n: l.length, mean: Math.sqrt(l.reduce((s, x) => s + x[2] * x[2], 0) / Math.max(1, l.length)), top: Math.max(0, ...l.map((x) => x[2])), peak: Math.max(0, ...l.map((x) => x[3])) }; },
    states: () => ctxs.map((c) => c.state), music: () => window.__venueMusic?.() ?? null };
};
const f4 = (x) => x.toFixed(4);
const level = (p, a, b) => p.evaluate(([a, b]) => window.__p.level(a, b), [a, b]);
const now = (p) => p.evaluate(() => Date.now());
const heard = async (p, ms) => { const a = await now(p); await wait(ms); return level(p, a, a + ms); };
/** leave and come back: silent from half a second on, and (if `sounds`) back softly; `resume`: what the player presses first */
async function trip(p, name, how, { sounds = true, resume = null, away = 2500 } = {}) {
  const before = await heard(p, 1500), music = await p.evaluate(() => window.__p.music());
  const t = await p.evaluate((h) => window.__p.leave(h), how); await wait(away);
  const gone = await level(p, t + 500, t + away), st = await p.evaluate(() => window.__p.states());
  say((!sounds || before.mean > 2e-4) && gone.peak < 1e-4 && st.every((s) => s !== 'running'), `${name} (${how}), away`, `before ${f4(before.mean)}, from 0.5 s on ${f4(gone.top)}, contexts ${st.join()}`);
  let r = await p.evaluate((h) => window.__p.back(h), how);
  if (resume) { const q = await heard(p, 1000); say(q.peak < 1e-4, `${name} (${how}), back, still paused`, `level ${f4(q.top)}`); r = await p.evaluate(resume); }
  await wait(3200);
  const all = await level(p, r, r + 3200), late = await level(p, r + 1200, r + 3200), m2 = await p.evaluate(() => window.__p.music());
  if (!sounds) { say(all.peak < 1e-4, `${name} (${how}), back`, `stays silent: ${f4(all.top)}`); return; }
  // (by the sound's own clock: after a wait the audio thread can catch up faster than the wall's; the first block is left out,
  // it began before the page was left)
  const first = await p.evaluate(([r]) => { const l = window.__p.log.filter((x) => x[1] >= r); if (!l.length) return 1; return Math.max(...l.filter((x) => x[0] === l[0][0] && x[4] < l[0][4] + 0.1).slice(1).map((x) => x[2])); }, [r]);
  say(late.mean > before.mean * 0.3 && first < Math.max(before.top, 0.002) * 0.5 && all.peak < Math.max(before.peak * 1.6, 0.02) && music === m2, `${name} (${how}), back`,
    `first 0.1 s ${f4(first)}, then ${f4(late.mean)} (before ${f4(before.mean)}), loudest sample ${f4(all.peak)} (before ${f4(before.peak)}), music ${music} and ${m2}`);
}
/** an iPhone's interruption: the context stopped from outside; the next touch wakes it */
async function interrupted(p, name) {
  await p.evaluate(() => Promise.all(window.__p.ctxs.map((c) => c.state === 'running' && c.suspend()))); await wait(300);
  const st = await p.evaluate(() => window.__p.states()); await p.evaluate(() => { document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); }); await wait(800);
  const s2 = await p.evaluate(() => window.__p.states()); say(!st.includes('running') && s2.includes('running'), `${name}, interrupted, then a touch`, `${st.join()} then ${s2.join()}`);
}
// (served: a page opened as a file may not load the meter)
const server = createServer(async (q, a) => { const f = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (f === '/empty') { a.setHeader('content-type', 'text/html'); a.end('<!doctype html><body>'); return; } try { const b = await readFile(join(dist, f)); a.setHeader('content-type', f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream'); a.end(b); } catch { a.statusCode = 404; a.end(); } });
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = `http://127.0.0.1:${server.address().port}/`;
/** the same, by a real press on `at` (a selector, or a place on the picture) */
async function woken(p, name, at) {
  await p.evaluate(() => Promise.all(window.__p.ctxs.map((c) => c.state === 'running' && c.suspend()))); await wait(300);
  const st = await p.evaluate(() => window.__p.states()), q = typeof at === 'string' ? await p.evaluate((s) => { const e = [...document.querySelectorAll(s)].find((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, at) : at;
  if (!q) { say(false, name, `no ${at} on the page`); return; }
  const hit = await p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return `${e?.tagName.toLowerCase()} ${(e?.closest('button')?.getAttribute('aria-label') ?? e?.closest('button')?.textContent ?? '').trim().slice(0, 24)}`.trim(); }, q);
  await p.mouse.click(...q); await wait(900); const h = await heard(p, 1200), s2 = await p.evaluate(() => window.__p.states());
  say(!st.includes('running') && s2.includes('running') && h.mean > 2e-4, `${name}, interrupted, then pressed (${hit})`, `${st.join()} then ${s2.join()}, level ${f4(h.mean)}`);
}
/** never hidden: nothing before the first tap (the home screen's music is ready by then, since 2026-12-28, and may sound where a page is let to), sound after it */
async function firstTap(p, name, at, ready) {
  const n = await p.evaluate(() => window.__p.ctxs.length); await p.mouse.click(...at); if (ready) await p.waitForFunction(ready, null, { polling: 200, timeout: 90000 }); await wait(2500);
  const h = await heard(p, 1500), st = await p.evaluate(() => window.__p.states()); say((n === 0 || name === 'home screen') && st.includes('running') && h.mean > 2e-4, `${name}, the first tap, never hidden`, `${n} contexts before it, ${st.join()} after, level ${f4(h.mean)}`);
}
const browser = await venueBrowser();
const open = async (url) => { const p = await browser.newPage({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 1 }); p.setDefaultTimeout(300000); p.on('pageerror', (e) => say(false, 'page error', e.message)); await p.addInitScript(meter); await p.goto(url); return p; };
const part = async (name, fn) => { if (only && only !== name) return; const p = await fn(); if (p) { const e = await p.evaluate(() => window.__meterError ?? ''); if (e) say(false, name, e); await p.close(); } };
const game = async () => { const p = await open(base + 'top-speed-ultra.html?quality=low'); await p.waitForFunction(() => window.__game?.attract !== undefined, null, { polling: 300 }); await wait(2500); return p; };
try {
  await part('tap', async () => {
    const p = await game(); await firstTap(p, 'home screen', [195, 200], () => window.__game.menuMusic.state === 'playing'); await woken(p, 'home screen', '.overlay.menu button'); return p;
  });
  await part('menu', async () => {
    const p = await game(); await p.keyboard.press('Shift');
    await p.waitForFunction(() => window.__game.menuMusic.state === 'playing', null, { polling: 200, timeout: 60000 }); await wait(2500);
    await trip(p, 'home screen', 'visibility'); await interrupted(p, 'home screen'); return p;
  });
  await part('drive', async () => {
    const p = await game(); await p.keyboard.press('Shift'); await p.evaluate(() => { const g = window.__game; return g.start('free', undefined, null, { explicitStart: true }); }); await wait(3000);
    await p.evaluate(() => { window.__game.tuneRadio(1); }); await wait(2500);
    const go = () => { window.__game.setPaused(false); return Date.now(); };
    await trip(p, 'a drive, radio on', 'visibility', { resume: go }); await trip(p, 'a drive, radio on', 'pagehide'); await trip(p, 'a drive, radio on', 'both', { resume: go });
    // (a pause's settings have the radio's switch: it tunes, and nothing is heard until you drive on)
    await p.evaluate(() => window.__game.setPaused(true)); await wait(400); const one = async (i) => { await p.evaluate((i) => window.__game.tuneRadio(i), i); const h = await heard(p, 1200); return h.peak; }, q = [await one(-1), await one(1)];
    await p.evaluate(() => window.__game.setPaused(false)); await wait(1500); const on = await heard(p, 2500); say(Math.max(...q) < 1e-4 && on.mean > 0.03, 'a station picked in a pause', `off ${f4(q[0])}, on ${f4(q[1])}; driving on ${f4(on.mean)}`);
    await p.evaluate(() => window.__game.setPaused(true)); await wait(300);
    await trip(p, 'a drive, paused before', 'both', { sounds: false }); await p.evaluate(() => window.__game.setPaused(false)); await wait(800); await interrupted(p, 'a drive');
    await woken(p, 'a drive, the picture', [195, 230]); await woken(p, 'a drive, a button', 'button[aria-label^="View"], button[aria-label*="amera"]');
    // on a walk the car's door has its own small context, at rest between two clicks: whole the first time after you have been away too
    const knock = async () => { const a = await now(p); await p.evaluate(() => window.__game.audio.latch(false)); await wait(1200); return (await level(p, a, a + 1200)).peak; };
    await p.evaluate(() => { window.__game.setPaused(true); window.__game.audio.suspend(); }); await knock(); await wait(2500); const k0 = await knock(); await wait(2500);
    await p.evaluate(() => window.__p.leave('both')); await wait(900); await p.evaluate(() => window.__p.back('both')); await wait(900); const k1 = await knock();
    say(k0 > 0.005 && k1 > k0 * 0.6, 'the car door, the first time after you have been away', `loudest sample ${f4(k1)} (before ${f4(k0)})`); return p;
  });
  await part('pursuit', async () => {
    const p = await game(); await p.keyboard.press('Shift'); await p.evaluate(() => { const g = window.__game; return g.start('survival', undefined, null, { explicitStart: true }); });
    await wait(6000); await p.evaluate(() => { const g = window.__game; g.endIntro?.('test'); g.chase.setHeat(4); g.pur.heat = 4; }); await wait(4000);
    // (the run is kept from ending: only what is heard is looked at)
    await p.evaluate(() => { const g = window.__game, u = g.audio.pursuit.update.bind(g.audio.pursuit); setInterval(() => { g.pur.bust = 0; g.over = false; }, 50); g.audio.pursuit.update = (dt, h) => u(dt, { ...h, heat: 4, units: Math.max(1, h.units), near: 12 }); }); await wait(2500);
    const s = await p.evaluate(() => window.__game.audio.pursuit.sirens.map((x) => +x.gain.gain.value.toFixed(3))); say(s.some((x) => x > 0.005), 'Pursuit: the sirens are on', s.join());
    const go = () => { window.__game.setPaused(false); return Date.now(); };
    // Heat 5's shout, left in the middle: again from the start and at its full level, once the sound is up (a quarter of a second at a time)
    const shout = () => p.evaluate(() => { const g = window.__game, R = g.chase.radio; R.quiet = 0; R.shouted = -999; R.say('heat5', g.pur.t ?? 0, true); return Date.now(); });
    const quarters = async (t) => { const o = []; for (let i = 0; i < 14; i++) o.push((await level(p, t + i * 250, t + i * 250 + 250)).mean); return o; };
    const s0 = await shout(); await wait(5000); const whole = await quarters(s0); await shout(); await wait(700); await p.evaluate(() => window.__p.leave('visibility')); await wait(1200); await p.evaluate(() => window.__p.back('visibility')); await wait(500); const s1 = await p.evaluate(go); await wait(5000); const again = await quarters(s1);
    { const E = (l, a, b) => Math.sqrt(l.slice(a, b).reduce((n, x) => n + x * x, 0) / (b - a)), full = E(whole, 0, 11), late = E(again, 2, 14) * Math.sqrt(12 / 11), quiet = E(again, 0, 2); say(late > full * 0.85 && quiet < full * 0.45, 'the shout, left in the middle', `whole ${whole.map(f4).join(' ')}; again ${again.map(f4).join(' ')}`); }
    await trip(p, 'Pursuit, sirens and music', 'visibility', { resume: go }); await trip(p, 'Pursuit, sirens and music', 'pagehide'); return p;
  });
  for (const [id, name, file, q] of [['lot57', 'Lot 57', 'onfoot/index.html', '&day=Sat&hour=20&hint=0'], ['vv', "Vega & Vinnie's", 'sportsbar/sportsbar.html', '&day=Sat&hour=20&hint=0']]) await part(id, async () => {
    const p = await open(base + file + '?quality=low' + q); await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
    await firstTap(p, name, [200, 300], () => window.__venueMusic?.() === 1); await wait(2000);
    if (id === 'lot57') await wait(12000);   // (it grows louder by itself as the evening's people come in: 0.002 to 0.005)
    await trip(p, name, 'visibility'); await trip(p, name, 'pagehide'); await interrupted(p, name); await woken(p, `${name}, the picture`, [200, 300]); await woken(p, `${name}, a button`, '#act.on, #menu, #gear, button[aria-label]'); return p;
  });
  await part('schefller', async () => {
    const js = (await build({ entryPoints: ['src/onfoot/schefller/sound.ts'], bundle: true, format: 'iife', globalName: 'house', write: false })).outputFiles[0].text;
    const p = await open(base + 'empty'); await p.addScriptTag({ content: js }); await p.mouse.click(50, 50);
    await p.evaluate(() => { const s = window.s = new house.HouseSound(); s.start(); const f = () => { s.update(0.8, 0.6, 0.5, true); requestAnimationFrame(f); }; f(); }); await wait(1500);
    await trip(p, 'The Schefller', 'visibility');
    // (a bell while away is not rung on the way back)
    await p.evaluate(() => { window.__p.leave('visibility'); for (let i = 0; i < 12; i++) s.ding(true); }); await wait(600); const r = await p.evaluate(() => window.__p.back('visibility')); await wait(1500); const l = await level(p, r, r + 1500), h = await heard(p, 1000);
    say(l.peak < h.peak * 1.6, 'The Schefller, bells rung while away', `loudest sample back ${f4(l.peak)}, as it is ${f4(h.peak)}`); await interrupted(p, 'The Schefller'); return p;
  });
  // The Schefller inside its own page: walked into from the street, with Lot 57's sound round it
  await part('schefller', async () => {
    const p = await open(base + 'onfoot/index.html?quality=low&day=Sat&hour=20&hint=0'), GX = -5100, GZ = -8350; await p.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { polling: 500 });
    await p.mouse.click(200, 300); await p.evaluate(([x, z]) => window.__onfoot.go(x, z), [GX - 20, GZ - 86.4]); await p.waitForFunction(() => window.__onfoot.schefller()?.built, null, { polling: 300, timeout: 120000 });
    await p.evaluate(([x, z]) => window.__onfoot.tap(x, z), [GX - 20, GZ - 92.6]); await p.waitForFunction(() => window.__onfoot.schefller().id === 'L', null, { polling: 300, timeout: 200000 }); await wait(5000);
    const n = await p.evaluate(() => window.__p.states()); say(n.length === 2 && n.every((s) => s === 'running'), 'In The Schefller', `contexts ${n.join()} (the lot's and the house's)`);
    await trip(p, 'In The Schefller', 'visibility'); await trip(p, 'In The Schefller', 'pagehide'); await interrupted(p, 'In The Schefller'); return p;
  });
  // two players in one browser, the second talking into Chromium's fake microphone (a beep every half second)
  await part('voice', async () => {
    const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
    const vb = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' })), ctx = await vb.newContext({ viewport: { width: 390, height: 640 }, permissions: ['microphone'] });
    try {
      const player = async () => {
        const p = await ctx.newPage(); p.setDefaultTimeout(240000); p.on('pageerror', (e) => say(false, 'page error', e.message)); await p.addInitScript(meter); await p.goto(base + 'top-speed-ultra.html?quality=low'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { polling: 300 });
        await p.keyboard.press('Shift'); await p.evaluate(() => window.__game.start('free', undefined, null, { explicitStart: true })); await wait(2500); await p.evaluate(() => window.__updateSettings({ owner: true, chat: true, engine: 0, ambient: 0, music: 0 })); await p.waitForFunction(() => window.__tsuChat?.state); return p;
      };
      const A = await player(), B = await player(), at = (p, s, lane) => p.evaluate(([s, lane]) => { const g = window.__game; s ??= g.phys.s; g.placeCar(g.path, s, lane, 0); return s; }, [s, lane]);
      const s = await at(A, null, 1); await at(B, s + 12, 1); const b = await B.evaluate(() => window.__tsuChat.state().id);
      await A.waitForFunction((id) => window.__tsuChat.state().near.some((n) => n.id === id), b, { polling: 200 });
      for (const p of [A, B]) await p.evaluate(() => window.__tsuChat.voiceOn(true)); await A.waitForFunction(() => window.__tsuChat.state().voice.levels.some((l) => l.state === 'connected'), null, { polling: 200 }); await B.evaluate(() => window.__tsuChat.talk(true)); await wait(1500);
      const ear = () => A.evaluate(() => window.__tsuChat.measure(2500)).then((m) => m[0]?.outMax ?? 0);
      const e0 = await ear(); await trip(A, 'the other player\'s voice', 'visibility', { resume: () => { window.__game.setPaused(false); return Date.now(); } });
      const e1 = await ear(); say(e0 > 0.02 && e1 > e0 * 0.5, 'the other player\'s voice after coming back', `${f4(e1)} (before ${f4(e0)})`);
      const e = await A.evaluate(() => window.__meterError ?? ''); if (e) say(false, 'voice', e);
    } finally { await vb.close(); }
  });
} finally { await browser.close(); server.close(); }
console.log(bad ? `FAIL page-sound: ${bad}` : 'PASS page-sound'); process.exit(bad ? 1 : 0);
