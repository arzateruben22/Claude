// The venue lots, driving in, parked and on foot, unretouched, at 390x844.
//   node .../shoot.mjs <html> <outdir> <tag> --site=stoppage|lot57 --g=ultra,retro --t=night,day [--views=in,near,seat,fix,foot,fixfoot] [--dpr=1] [--weather=clear]
// "fix" and "fixfoot" are one camera in game metres, held in the drive's scene and then the walk's: they must match.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), [html, out, tag] = pos;
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const site = arg('site', 'stoppage'), views = arg('views', 'in,near,seat,fix,foot,fixfoot').split(','), dpr = +arg('dpr', 1), weather = arg('weather', 'clear');
// in the lot itself, behind the wheel: x z and the heading (0 looks north, up the map)
const INLOT = { stoppage: [-6609, -9377.2, -0.72], lot57: [-5122, -8318.6, 2.3] }[site];
const LINK = { lot57: 880, stoppage: 745 }[site], PARK = { lot57: 58, stoppage: 152 }[site];
// drive-in stations along the aisle's own link, and the shared cameras [x y z  tx ty tz]
const IN = arg('in', '') || { lot57: 14, stoppage: 60 }[site], NEAR = arg('near', '') || { lot57: 36, stoppage: 110 }[site];
const CAMS = {
  stoppage: { lot: [-6606, 1.7, -9372, -6625, 2.2, -9361], back: [-6612.5, 1.65, -9386, -6618.5, 2.6, -9355], wide: [-6603, 9, -9398, -6622, 0, -9366] },
  lot57: { lot: [-5098, 1.7, -8321, -5112, 2.4, -8340], back: [-5104, 1.65, -8318, -5128, 3.2, -8342], wide: [-5078, 10, -8298, -5112, 0, -8330] },
}[site];
const cam = arg('cam', '') ? { own: arg('cam').split(':').map(Number) } : Object.fromEntries(Object.entries(CAMS).filter(([k]) => (arg('cams', 'lot,back,wide')).split(',').includes(k)));
mkdirSync(out, { recursive: true });
const G = { ultra: { quality: 'ultra', style: 'standard', look: 'hd' }, retro: { quality: 'low', style: 'retro', look: 'ultra' } };
for (const g of arg('g', 'ultra,retro').split(',')) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const p = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: dpr })).newPage();
  p.setDefaultTimeout(1500000);
  p.on('pageerror', (e) => console.log('PAGE ERROR', String(e)));
  p.on('console', (m) => { if (m.type() === 'error' || /THREE\.WebGL|shader/i.test(m.text())) console.log('[console]', m.text().slice(0, 500)); });
  await p.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] })); },
    { ...G[g], v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'night', weather, start: 'I-405 North' });
  await p.goto(pathToFileURL(resolve(html)).href);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
  await p.addStyleTag({ content: '.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important}' });
  await p.evaluate(async () => { const g = window.__game; await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true }); if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage'); });
  await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar,.loading-screen'), null, { polling: 300 });
  const frames = async (n) => { const f = await p.evaluate(() => window.__game.frames); await p.waitForFunction((t) => window.__game.frames >= t, f + n, { polling: 100 }); };
  const snap = async (name) => { await p.screenshot({ path: `${out}/${tag}-${site}-${g}-${name}.jpg`, type: 'jpeg', quality: 90 }); console.log(g, name, await p.evaluate(() => { const g = window.__game; return `${g.perfCalls} calls ${g.perfTris} tris at ${Math.round(g.phys.x)},${Math.round(g.phys.z)}`; })); };
  for (const t of arg('t', 'night,day').split(',')) {
    await p.evaluate(({ t, weather }) => { window.__updateSettings({ time: t, weather }); const g = window.__game; g.env.set(t, weather, true); g.env.flushEnv(); }, { t, weather });
    const put = (s) => p.evaluate(({ LINK, s }) => { const g = window.__game; g.placeCar(g.city.graph.links[LINK].path(), +s, 1, 0); g.stream(300); g.traffic.cars.length = 0; }, { LINK, s });
    for (const [v, s] of [['in', IN], ['near', NEAR]]) if (views.includes(v)) {
      await put(s); await p.evaluate(() => { const g = window.__game; g.setCam('chase'); g.setPaused(false); g.fastForward(1, {}, 0); g.setPaused(true); }); await frames(6); await snap(`${t}-${v}`);
    }
    for (const [v, c] of [['inlot', 'chase'], ['inseat', 'cockpit']]) if (views.includes(v)) {
      await put(PARK);
      await p.evaluate(({ I, c }) => { const g = window.__game; g.setCam(c); g.setPaused(false); g.phys.x = I[0]; g.phys.z = I[1]; g.phys.psi = I[2]; g.phys.vx = 0; g.fastForward(0.6, {}, 0); g.setPaused(true); }, { I: INLOT, c }); await frames(8); await snap(`${t}-${v}`);
    }
    if (!views.some((v) => ['seat', 'fix', 'foot', 'fixfoot'].includes(v))) continue;
    await put(PARK);
    await p.evaluate(() => { const g = window.__game; g.setPaused(false); if (!g.arriveVenue()) throw Error('no park'); g.setCam('cockpit'); });
    await p.waitForTimeout(4000); await frames(8);
    if (views.includes('seat')) await snap(`${t}-seat`);
    if (views.includes('fix')) for (const [k, c] of Object.entries(cam)) {
      await p.evaluate((c) => { const g = window.__game; g.__uc ??= g.updateCamera; g.updateCamera = function (dt) { this.__uc(dt); const C = this.camera, m = this.city.group.matrix, w = (i) => C.position.clone().set(c[i], c[i + 1], c[i + 2]).applyMatrix4(m); const e = w(0), a = w(3); C.position.copy(e); C.up.set(0, 1, 0); C.lookAt(a); C.fov = 62; C.near = 0.15; C.updateProjectionMatrix(); C.updateMatrixWorld(true); this.car.root.visible = false; }; }, c);
      await frames(5); await snap(`${t}-fix-${k}-drive`);
    }
    await p.evaluate(() => { const g = window.__game; if (g.__uc) { g.updateCamera = g.__uc; g.__uc = null; g.car.root.visible = true; } });
    if (!views.some((v) => ['foot', 'fixfoot'].includes(v))) { await p.evaluate(() => window.__game.leaveVenue?.()); continue; }
    await frames(3);
    await p.evaluate(() => window.__game.getOut());
    await p.waitForFunction(() => window.__onfoot?.ready && !window.__game.crossing?.active, null, { polling: 300 });
    const of = async (n) => { const f = await p.evaluate(() => window.__onfoot.frames); await p.waitForFunction((t) => window.__onfoot.frames >= t, f + n, { polling: 100 }); };
    await p.waitForTimeout(3000); await of(12);
    if (views.includes('foot')) await snap(`${t}-foot`);
    if (views.includes('fixfoot')) for (const [k, c] of Object.entries(cam)) { await p.evaluate((c) => window.__onfoot.camera(c), c); await of(6); await snap(`${t}-fix-${k}-foot`); }
    await p.evaluate(() => window.__onfoot.camera(null));
    await p.evaluate(() => window.__game.drive()); await p.waitForFunction(() => !document.getElementById('onfoot-host'), null, { polling: 200 });
  }
  await b.close();
}
