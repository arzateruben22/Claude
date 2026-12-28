// node control/getout-block-2026-12-28/capture.mjs <artifact.html> <folder> lot57   : the plain Vela E left on Ultra by day; every drawn picture of getting out, by its point of the way
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { mkdirSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../tests/x.mjs', import.meta.url))('playwright'); const [,, html, out, venue] = process.argv; mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 })).newPage(); p.setDefaultTimeout(900000); p.on('pageerror', (e) => console.log('page error', e.message));
await p.addInitScript(() => {
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: [], equipped: {} }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'ultra', style: 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', 'vela-e'], car: 'vela-e' })); localStorage.setItem('tsu.ownerCar', 'vela-e');
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'ultra', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  const raf = requestAnimationFrame.bind(window), S = window.SHOTS = []; window.CAP = false;
  const cut = (cv) => { const c = Object.assign(document.createElement('canvas'), { width: 390, height: 844 }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, 390, 844); const d = x.getImageData(0, 0, 390, 844).data; let w = 0, m = 0; for (let j = 0; j < d.length; j += 4) { if (d[j] >= 250 && d[j + 1] >= 250 && d[j + 2] >= 250) w++; m += d[j] + d[j + 1] + d[j + 2]; } return { url: c.toDataURL('image/jpeg', 0.9), white: +(100 * w / 390 / 844).toFixed(2), mean: +(m / 3 / 390 / 844).toFixed(1) }; };
  window.requestAnimationFrame = (cb) => raf((t) => {
    const g = window.__game, f0 = g?.frames, w0 = window.__onfoot?.frames; cb(t); if (!window.CAP || (g.frames === f0 && window.__onfoot?.frames === w0)) return;
    const foot = document.getElementById('view'), live = !!foot && foot.getBoundingClientRect().width > 0 && getComputedStyle(foot).visibility !== 'hidden' && !foot.closest('[hidden]'), pr = g.crossing?.active ? g.crossing.progress : null;
    if (live && pr == null && S.filter((s) => s.side === 'walk' && s.p == null).length > 2) return;
    const s = { side: live ? 'walk' : 'drive', p: pr == null ? null : +pr.toFixed(3), lit: cut(live ? foot : g.renderer.domElement) };
    if (false) { const v = g.stepLift.value, k = v.clone(); v.set(0, 0); g.composer.render(0); if (g.composer.readBuffer !== g.composer.renderTarget1) g.composer.swapBuffers(); s.off = cut(g.renderer.domElement); v.copy(k); }
    S.push(s);
  });
});
await p.goto(pathToFileURL(html).href); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
await p.evaluate((v) => { const g = window.__game, go = g.getOut.bind(g); g.getOut = async () => { g.getOut = go; return false; }; void g.jumpToVenue(v); }, venue); await p.waitForFunction(() => window.__game.venueState?.phase === 'parked' && window.__game.staged ); console.log('parked');
await p.evaluate(async () => { const m = await window.__game.staged.mounted; await Promise.race([m.ready, new Promise((r) => setTimeout(r, 60000))]); });
console.log(venue, await p.evaluate(() => ({ body: window.__game.bodyOn(window.__game.driving), q: window.__game.settings.quality, composer: !!window.__game.composer })));
await p.evaluate(() => { window.CAP = true; void window.__game.getOut(); }); await p.waitForFunction(() => window.__game.venueState?.phase === 'foot' && window.SHOTS.filter((s) => s.side === 'walk' && s.p == null).length > 2);
const shots = await p.evaluate(() => window.SHOTS); shots.forEach((s, i) => { const n = `${out}/${venue}-${String(i).padStart(2, '0')}-${s.side}-${s.p}`; writeFileSync(`${n}.jpg`, Buffer.from(s.lit.url.split(',')[1], 'base64')); if (s.off) writeFileSync(`${n}-off.jpg`, Buffer.from(s.off.url.split(',')[1], 'base64')); console.log(i, s.side, s.p, 'white %', s.lit.white, s.off?.white ?? '', 'mean', s.lit.mean, s.off?.mean ?? ''); });
await b.close();
