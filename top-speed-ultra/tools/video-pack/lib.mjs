// The video pack's camera (owner, 2026-12-27): real frames of the built game at 1920x1080, 60 a second, with the game's own sound.
// The page runs on a virtual clock (rAF, performance.now, Date.now, timers, CSS animations): one tick = one frame of 1/60 s, however
// slowly this machine draws it. Its AudioContexts are swapped for OfflineAudioContexts that render exactly one frame of sound per frame
// of picture: the game's own audio graph, nothing added. The game itself is not changed.
import { createRequire } from 'node:module';
import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));                       // top-speed-ultra/
const { chromium } = createRequire(process.env.VPACK_PW ?? ROOT + 'package.json')('playwright');
export const OUT = process.env.VPACK_OUT ?? ROOT + 'tools/video-pack/out';
export const GAME = process.env.GAME_HTML ?? ROOT + 'dist/top-speed-ultra.html';
// DRAFT=1: a quick look at a scene before the real thing: a quarter of the pixels, one picture in six (the game still steps 60 times a second)
export const DRAFT = !!process.env.DRAFT;
mkdirSync(OUT, { recursive: true });
// what every clip starts from: the settings a player can choose, first-time hints already seen, no readouts
export const SETTINGS = { quality: 'ultra', style: 'standard', qualityChosen: true, adaptive: false, density: 'moderate', time: 'sunset', weather: 'clear', start: 'I-405 North', exit: '', showTouch: true, showFps: false, showPerf: false, look: 'ultra', theme: 'dark', owner: true };
export const RETRO = { quality: 'low', style: 'retro' };
/** a player who owns these (no "Owner mode" chip anywhere): open(GAME, { settings: { owner: false }, store: wallet(['luna']) }). The ids: src/store/catalog.json, src/ultra/ */
export async function wallet(owned = [], more = {}) {
  const { fresh } = await import('../../src/ultra/rules.ts'), k = 'oc.ultra.sandbox.v1', w = { ...fresh(Date.now() - 60000), owned, ...more };
  return { 'ocu.store.session': { test: true, userId: 'player-one', email: '', since: Date.now() }, [k]: w, [k + '.player-one']: w, [k + '.eligibility']: { age: 25, country: 'US' }, 'ocu.store.age': { ok13: true }, 'lot57.seen': '1' };
}
export const HINTS = { 'tsu.hint.retrotbar': '1', 'tsu.hint.radial': '1', 'tsu.hint.hbslide': '1', 'tsu.hint.turn': '1' };

const init = ({ store, seed, fake, len }) => {
  try { for (const k in store) if (localStorage.getItem(k) == null) localStorage.setItem(k, typeof store[k] === 'string' ? store[k] : JSON.stringify(store[k])); } catch {}
  let a = seed || 1;
  Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  window.__reseed = (n) => { a = n >>> 0; };
  const rNow = performance.now.bind(performance), rRaf = requestAnimationFrame.bind(window), rCaf = cancelAnimationFrame.bind(window), rST = setTimeout.bind(window), rCT = clearTimeout.bind(window), rDate = Date.now;
  let det = false, vt = 0, v0 = 0, d0 = 0, q = new Map(), id = 1e6;
  performance.now = () => (det ? vt : rNow());
  Date.now = () => (det ? d0 + vt - v0 : rDate());
  window.requestAnimationFrame = (cb) => { if (!det) return rRaf(cb); q.set(++id, cb); return id; };
  window.cancelAnimationFrame = (i) => { if (!q.delete(i)) rCaf(i); };
  const T = new Map(); let tid = 5e6;
  const arm = (k, e) => { e.real = rST(() => { if (!T.has(k)) return; if (e.every != null) { e.at = rNow() + e.every; arm(k, e); } else T.delete(k); e.f(); }, Math.max(0, e.at - rNow())); };
  const add = (f, ms, args, every) => { const k = ++tid, e = { f: () => (typeof f === 'function' ? f(...args) : 0), at: performance.now() + (+ms || 0), every: every ? Math.max(4, +ms || 0) : null }; T.set(k, e); if (!det) arm(k, e); return k; };
  window.setTimeout = (f, ms, ...r) => add(f, ms, r, false); window.setInterval = (f, ms, ...r) => add(f, ms, r, true);
  window.clearTimeout = window.clearInterval = (k) => { const e = T.get(k); if (e) { rCT(e.real); T.delete(k); } };
  window.__det = () => { if (det) return; vt = v0 = rNow(); d0 = rDate(); det = true; for (const e of T.values()) rCT(e.real); };
  window.__live = () => { if (!det) return; det = false; for (const [k, e] of T) { e.at = rNow() + Math.max(0, e.at - vt); arm(k, e); } const c = [...q.values()]; q = new Map(); for (const f of c) rRaf(f); for (const an of anims.keys()) try { an.play(); } catch {} anims.clear(); };
  const anims = new Map(), ctxs = []; let ticks = 0, fps = 60;
  if (fake) {
    const OC = window.OfflineAudioContext, SR = 48000;
    window.AudioContext = window.webkitAudioContext = function () {
      const oc = new OC(2, Math.ceil(len * SR) + 256, SR), h = { oc, from: -1, n: 0, started: false, done: null };
      h.susp = OC.prototype.suspend.bind(oc); h.res = OC.prototype.resume.bind(oc); h.start = OC.prototype.startRendering.bind(oc);
      oc.resume = oc.suspend = oc.close = () => Promise.resolve();
      Object.defineProperty(oc, 'state', { get: () => 'running' });
      Object.defineProperty(oc, 'baseLatency', { value: 0.01 }); Object.defineProperty(oc, 'outputLatency', { value: 0.01 });
      ctxs.push(h); return oc;
    };
  }
  const audioStep = async () => { for (const h of ctxs) {
    if (h.over) continue;
    const t = (h.n + 1) / fps; if (t >= len) { h.over = true; if (h.started) await h.res(); continue; }
    const p = h.susp(t);
    if (!h.started) { h.started = true; h.from = ticks; h.done = h.start(); } else h.res();
    await p; h.n++;
  } };
  window.__tick = async (ms) => {
    fps = 1000 / ms; vt += ms;
    for (const [k, e] of [...T].sort((x, y) => x[1].at - y[1].at)) { let g = 0; while (T.has(k) && e.at <= vt && g++ < 20) { if (e.every != null) e.at += e.every; else T.delete(k); e.f(); } }
    const c = [...q.values()]; q = new Map(); for (const f of c) f(vt);
    for (const an of document.getAnimations()) { try { let s = anims.get(an); if (s == null) { an.pause(); s = +an.currentTime || 0; } s += ms; const end = an.effect?.getComputedTiming().endTime ?? Infinity; if (s >= end) an.finish(); else { an.currentTime = s; anims.set(an, s); } } catch {} }
    if (window.__aud) { await audioStep(); ticks++; }
    return c.length;
  };
  window.__wav = async () => { const out = []; for (const h of ctxs) { if (!h.started) continue; if (!h.over) { h.over = true; h.res(); } const b = await h.done, n = b.length, L = b.getChannelData(0), R = b.getChannelData(1), i16 = new Int16Array(n * 2); let peak = 0;
      for (let i = 0; i < n; i++) { i16[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; i16[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; peak = Math.max(peak, Math.abs(L[i])); }
      const u = new Uint8Array(i16.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); out.push({ from: h.from, peak, b64: btoa(s) }); } return out; };
};

/** the built page: open(file, { settings, store, car, seed, seconds, query }). `seconds` = everything ticked with sound (warm-up frames + clip) + 1 */
export async function open(file = GAME, o = {}) {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const [vw, vh, dpr] = DRAFT ? [960, 540, 0.5] : o.view ?? [960, 540, 2];                       // = 1920x1080: the game as on a phone held sideways, sharp and readable in a video
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, hasTouch: true, isMobile: false, reducedMotion: 'no-preference' });
  const store = { ...HINTS, 'tsu.settings': { ...SETTINGS, ...(o.settings ?? {}) }, ...(o.car ? { 'tsu.ownerCar': o.car } : {}), ...(o.store ?? {}) };
  await ctx.addInitScript(init, { store, seed: o.seed ?? 7, fake: o.sound !== false, len: o.seconds ?? 40 });
  await ctx.route(/^https?:/, (r) => r.abort());                       // offline, as from a disk
  const page = await ctx.newPage(); page.setDefaultTimeout(o.timeout ?? 400000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(pathToFileURL(file).href + (o.query ?? ''));
  return { browser, ctx, page, errors };
}
export const menuUp = async (page) => { await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu')); await page.waitForTimeout(3000); };
/** a place on foot: open(GAME, { query: '?venue=lot57' }) (or stoppage, schefller), then this */
export const footUp = async (page) => { await page.waitForFunction(() => window.__onfootError || (window.__game?.venue()?.phase === 'foot' && window.__onfoot?.ready), null, { polling: 500 }); const e = await page.evaluate(() => window.__onfootError ?? null); if (e) throw new Error(e); };
/** n frames on our clock without recording them */
export const tick = async (page, n = 1, ms = 1000 / 60) => { for (let i = 0; i < n; i++) await page.evaluate((m) => window.__tick(m), ms); };
/** a tap on the first visible element that fits (a CSS selector, or 'text=regex' over buttons, radios and tabs) */
export const tap = (page, sel, i = 0) => page.evaluate(([s, i]) => { const seen = (e) => e.checkVisibility?.() ?? true, all = s.startsWith('text=') ? [...document.querySelectorAll('button,[role=button],[role=radio],[role=tab],a')].filter((b) => new RegExp(s.slice(5), 'i').test((b.innerText || b.ariaLabel || '').trim())) : [...document.querySelectorAll(s)], el = all.filter(seen)[i]; if (!el) return null; for (const t of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, pointerType: 'touch' })); el.click(); return (el.innerText || el.ariaLabel || el.className || 'tapped').replace(/\s+/g, ' ').slice(0, 60); }, [sel, i]);
/** the menu's own way into a drive (mode: 'Free Drive' or 'Pursuit'), on our clock */
export async function begin(page, mode = 'Free Drive') {
  await page.evaluate(() => window.__det()); console.log('mode', await tap(page, `text=^${mode}`)); await tick(page, 6, 50);
  console.log('start', await tap(page, 'text=^(start run|start pursuit|drive|start)\\b')); await ready(page);
}
export async function ready(page) { const t = Date.now(); for (;;) { const ok = await page.evaluate(async () => { await window.__tick(50); return !window.__game.inAttract && !document.querySelector('.loadbar'); }); if (ok) return; await page.waitForTimeout(60); if (Date.now() - t > 400000) throw new Error('never started'); } }

/** record(page, { name, seconds, warm, step }): frames ticked before the picture starts = warm (their sound is cut off); step(page, f) runs before each frame, 'stop' ends the clip.
 *  Writes OUT/<name>.mp4 (1920x1080, 60 fps, H.264 + AAC) and OUT/<name>-sheet.jpg (12 frames of it: LOOK at it). */
export async function record(page, { name, seconds = 14, fps = 60, warm = 20, warmStep, step, crf = 19 }) {
  if (DRAFT) name = `draft-${name}`; const every = DRAFT ? 6 : 1;
  const ms = 1000 / fps, frames = Math.round(seconds * fps), tmp = `${OUT}/.tmp-${name}`, v = `${tmp}.mp4`, out = `${OUT}/${name}.mp4`;
  await page.evaluate(() => { window.__det(); window.__aud = true; });
  for (let i = 0; i < warm; i++) { if (warmStep) await warmStep(page, i); await tick(page, 1, ms); }
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps / every), '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', String(crf), '-maxrate', '14M', '-bufsize', '28M', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-vf', 'scale=in_range=full:out_range=tv:out_color_matrix=bt709', '-g', '60', '-threads', '2', v], { stdio: ['pipe', 'inherit', 'inherit'] });
  const t0 = Date.now(); let f = 0;
  for (; f < frames; f++) {
    if (step && (await step(page, f)) === 'stop') break;
    if (every > 1) await page.evaluate((on) => { const g = window.__game; if (!g) return; g.__draw ??= g.draw; g.draw = on ? g.__draw : () => {}; }, f % every === 0);
    await tick(page, 1, ms);
    if (f % every) continue;
    const b = await page.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(b)) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % 60 === 60 - every) console.log(`${name} ${f + 1}/${frames}  ${((Date.now() - t0) / (f + 1) / 1000).toFixed(2)} s a frame, ${Math.round((frames - f - 1) * (Date.now() - t0) / (f + 1) / 60000)} min left`);
  }
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
  const wavs = await page.evaluate(() => window.__wav()), args = [], fl = []; let k = 0;
  for (const w of wavs) { if (w.peak < 1e-4) continue; const raw = `${tmp}-${k}.raw`; writeFileSync(raw, Buffer.from(w.b64, 'base64')); args.push('-f', 's16le', '-ar', '48000', '-ac', '2', '-i', raw);
    const off = (w.from - warm) / fps; fl.push(off >= 0 ? `[${k + 1}:a]adelay=${Math.round(off * 1000)}:all=1[a${k}]` : `[${k + 1}:a]atrim=start=${-off},asetpts=PTS-STARTPTS[a${k}]`); k++; }
  const dur = f / fps;
  if (k) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', v, ...args, '-filter_complex', `${fl.join(';')};${[...Array(k).keys()].map((i) => `[a${i}]`).join('')}amix=inputs=${k}:normalize=0,alimiter=limit=0.95,apad[a]`, '-map', '0:v', '-map', '[a]', '-t', String(dur), '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-map_metadata', '-1', '-movflags', '+faststart', out]);
  else { console.log('NO SOUND'); execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', v, '-c', 'copy', '-map_metadata', '-1', '-movflags', '+faststart', out]); }
  for (const x of [v, ...[...Array(k).keys()].map((i) => `${tmp}-${i}.raw`)]) rmSync(x, { force: true });
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', out, '-vf', `fps=12/${dur.toFixed(3)},scale=640:-1,tile=3x4`, '-frames:v', '1', '-q:v', '4', `${OUT}/${name}-sheet.jpg`]);
  console.log(check(out)); return f;
}
/** the numbers of a finished clip: size, frames a second, seconds, sound level, black or frozen stretches */
export function check(file) {
  const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' })), v = p.streams.find((s) => s.codec_type === 'video'), a = p.streams.find((s) => s.codec_type === 'audio');
  let e = ''; try { e = execFileSync('bash', ['-c', `ffmpeg -hide_banner -i '${file}' -vf blackdetect=d=0.2:pix_th=0.06,freezedetect=n=-60dB:d=0.4 ${a ? '-af volumedetect' : '-an'} -f null - 2>&1 | grep -E "mean_volume|max_volume|black_start|freeze_start" || true`], { encoding: 'utf8' }); } catch {}
  return `${file.split('/').pop()}: ${v.width}x${v.height}, ${v.avg_frame_rate} fps, ${(+p.format.duration).toFixed(1)} s, ${(p.format.size / 1e6).toFixed(1)} MB, ${a ? `sound ${a.codec_name} ${a.channels} ch` : 'NO SOUND'}; ${e.replace(/\[[^\]]*\]\s*/g, '').replace(/\s+/g, ' ').trim()}`;
}
