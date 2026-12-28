// node control/getout-block-2026-12-28/out-and-in.mjs <artifact.html> <out> <venue> <car> [halo] : out of the car and back in, Ultra, day; any drawn frame with one flat colour, or dark, over a third of the picture
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../tests/x.mjs', import.meta.url))('playwright'); const [,, html, out, venue, car, body = ''] = process.argv; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(); p.setDefaultTimeout(600000); p.on('pageerror', (e) => console.log('page error', e.message));
await p.addInitScript(({ car, body }) => {
  if (body) localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: [body], equipped: { body } }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'ultra', style: 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car })); localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'ultra', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  const raf = requestAnimationFrame.bind(window), S = window.SHOTS = []; window.CAP = ''; const W = 390, H = 844;
  window.requestAnimationFrame = (cb) => raf((t) => {
    const g = window.__game, c = g?.crossing; if (c && !Object.hasOwn(c, 'clock')) c.clock = () => 1 / 16;
    const f0 = g?.frames, w0 = window.__onfoot?.frames; cb(t); if (!window.CAP || (g.frames === f0 && window.__onfoot?.frames === w0)) return;
    const pr = g.crossing?.active ? g.crossing.progress : null; if (pr == null) return;
    const foot = document.getElementById('view'), live = !!foot && foot.getBoundingClientRect().width > 0 && getComputedStyle(foot).visibility !== 'hidden' && !foot.closest('[hidden]'), cv = live ? foot : g.renderer.domElement;
    const k = Object.assign(document.createElement('canvas'), { width: W, height: H }), x = k.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, W, H); const d = x.getImageData(0, 0, W, H).data, n = new Map(); let dark = 0, m = 0;
    for (let j = 0; j < d.length; j += 4) { const q = (d[j] >> 2) << 12 | (d[j + 1] >> 2) << 6 | d[j + 2] >> 2; n.set(q, (n.get(q) ?? 0) + 1); const y = (d[j] + d[j + 1] + d[j + 2]) / 3; m += y; if (y < 24) dark++; }
    let top = 0, tq = 0; for (const [q, v] of n) if (v > top) { top = v; tq = q; } const N = W * H;
    S.push({ way: window.CAP, side: live ? 'walk' : 'drive', p: +pr.toFixed(3), flat: +(100 * top / N).toFixed(1), col: [(tq >> 12) * 4, (tq >> 6 & 63) * 4, (tq & 63) * 4], dark: +(100 * dark / N).toFixed(1), mean: +(m / N).toFixed(0), url: k.toDataURL('image/jpeg', 0.85), size: [cv.width, cv.height] });
  });
}, { car, body });
await p.goto(pathToFileURL(html).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await p.evaluate((v) => { const g = window.__game, go = g.getOut.bind(g); g.getOut = async () => { g.getOut = go; return false; }; void g.jumpToVenue(v); }, venue);
await p.waitForFunction(() => window.__game.venueState?.phase === 'parked' && window.__game.staged); await p.evaluate(async () => { const m = await window.__game.staged.mounted; await Promise.race([m.ready, new Promise((r) => setTimeout(r, 60000))]); });
const is = await p.evaluate(() => ({ car: window.__game.driving, body: window.__game.bodyOn(window.__game.driving), q: window.__game.settings.quality }));
await p.evaluate(() => { window.CAP = 'out'; void window.__game.getOut(); }); await p.waitForFunction(() => window.__game.venueState?.phase === 'foot' && !(window.__game.crossing?.progress < 1)); await p.evaluate(async () => { for (let i = 0; i < 25; i++) await new Promise(requestAnimationFrame); });
await p.evaluate(() => { window.CAP = 'in'; }); let back = 'tapped'; try { await p.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap({ timeout: 60000 }); await p.waitForFunction(() => !window.__game.venue() && !window.__onfoot, null, { timeout: 400000 }); } catch (e) { back = 'NOT DONE: ' + e.message.split('\n')[0]; }
const shots = await p.evaluate(() => window.SHOTS), bad = shots.filter((s) => s.flat > 33.3 || s.dark > 33.3);
const say = (w) => { const s = shots.filter((x) => x.way === w), v = s.filter((x) => x.side === 'walk'), f = s.reduce((a, x) => x.flat > a.flat ? x : a, { flat: 0 }), d = s.reduce((a, x) => x.dark > a.dark ? x : a, { dark: 0 }); return `${w}: ${s.length} frames (${v.length} on foot), flattest ${f.flat}% at ${f.side} ${f.p}, darkest ${d.dark}% at ${d.side} ${d.p}`; };
console.log(`${venue} ${car} ${JSON.stringify(is)} ${shots[0]?.size}\n  ${say('out')}\n  ${say('in')} (${back})\n  ${bad.length ? 'BLOCK' : 'CLEAN'} ${bad.map((s) => `${s.way} ${s.side} p${s.p}: flat ${s.flat}% ${s.col} dark ${s.dark}%`).join(' | ')}`);
shots.forEach((s, i) => writeFileSync(`${out}/${String(i).padStart(3, '0')}-${s.way}-${s.side}-${s.p}.jpg`, Buffer.from(s.url.split(',')[1], 'base64')));
await b.close();
