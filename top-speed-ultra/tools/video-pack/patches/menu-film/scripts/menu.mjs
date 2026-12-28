import { createRequire } from 'node:module'; import { mkdirSync } from 'node:fs';
const { chromium } = createRequire('/home/user/claude/top-speed-ultra/package.json')('playwright');
const html = '/home/user/claude/.claude/worktrees/hero/top-speed-ultra/dist/top-speed-ultra.html', [mode = 'stills', w = 393, h = 739] = process.argv.slice(2); mkdirSync('/tmp/hero/out', { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: +w, height: +h }, deviceScaleFactor: 3, isMobile: +w < 800, hasTouch: true, reducedMotion: mode === 'calm' ? 'reduce' : 'no-preference' });
await ctx.addInitScript(() => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.ownerCar', 'rossini-scarlatta'); localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', qualityChosen: true, adaptive: false, graphicsCheck: 'done', density: 'none', owner: true, time: 'night', start: 'I-405 North', paints: { 'rossini-scarlatta': 0x0b0b0d } })); });
const p = await ctx.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('file://' + html + '#owner');
await p.waitForFunction(() => window.__game?.net && document.querySelector('.nx-street') && !document.querySelector('.loadbar, .loading-screen'), null, { timeout: 120000 });
const paint = () => p.evaluate(() => { document.querySelector('.nx-street .nx-ride').style.setProperty('--paint', '#0b0b0d'); });
await paint();
if (mode === 'calm') { await p.waitForTimeout(3000); await p.screenshot({ path: '/tmp/hero/out/calm.png' }); console.log(await p.evaluate(() => [...document.querySelectorAll('.nx-street img')].length)); }
else { await p.evaluate(() => { window.__cuts = []; let was = ''; const t = () => { const u = document.querySelector('.nx-shot[data-up]')?.dataset.shot; if (u && u !== was) { was = u; window.__cuts.push([u, Math.round(performance.now()), document.querySelectorAll('.nx-street img').length]); } requestAnimationFrame(t); }; t(); });
  for (const s of ['rear', 'side', 'front', 'crane']) { await p.waitForFunction((s) => document.querySelector(`.nx-shot[data-up][data-shot="${s}"] .nx-loop[data-ready]`), s, { timeout: 90000, polling: 50 }); await p.waitForTimeout(mode === 'stills' ? 900 : 0); await p.screenshot({ path: `/tmp/hero/out/${mode === 'stills' ? '' : w + '-'}${s}.png` });
    console.log(s, JSON.stringify(await p.evaluate(() => { const r = document.querySelector('.nx-shot[data-up] .nx-stand').getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom].map(Math.round); }))); }
  console.log(JSON.stringify(await p.evaluate(() => window.__cuts))); }
await b.close();
