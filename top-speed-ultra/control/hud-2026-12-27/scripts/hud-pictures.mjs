// The driving HUD in every state, as pictures: node hud-pictures.mjs --html=<game.html or url> --tag=<folder> [--out=dir]
//   [--sizes=375x667,393x739,393x852,430x932,852x393,1440x900] [--states=chase,park,street,streetIdle,...] [--dpr=1] [--css=file]
//   [--style=retro|standard] [--quality=low|ultra] (Ultra is --quality=ultra --style=standard; slow without a graphics card)
//   [--before] for a build without the folding prompts (v116): nothing is held open for the picture
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync, readFileSync } from 'node:fs';
const ROOT = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
const { chromium } = createRequire(ROOT + '/package.json')('playwright');
const { setInsets } = await import(ROOT + '/tests/safe-areas.mjs');
const arg = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const html = arg('html'), tag = arg('tag', 'x'), dpr = +arg('dpr', 1), css = arg('css', ''), style = arg('style', 'retro'), quality = arg('quality', 'low'), before = process.argv.includes('--before');
const SIZES = { '375x667': [375, 667, { top: 20 }], '393x739': [393, 739, { bottom: 34 }], '393x852': [393, 852, { top: 59, bottom: 34 }], '430x932': [430, 932, { top: 59, bottom: 34 }], '852x393': [852, 393, { left: 59, right: 59, bottom: 21 }], '1440x900': [1440, 900, {}] };
const sizes = arg('sizes', '393x739').split(','), only = arg('states', '').split(',').filter(Boolean);
const out = arg('out', `hud-pictures/${tag}`); mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args });
const desk = sizes[0] === '1440x900';
const ctx = await browser.newContext({ viewport: { width: SIZES[sizes[0]][0], height: SIZES[sizes[0]][1] }, deviceScaleFactor: dpr, isMobile: !desk, hasTouch: !desk });
await ctx.addInitScript(({ style, quality }) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style, look: 'ultra', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Orangewood Studio', density: 'moderate', time: 'day', weather: 'clear', handling: 0.35, character: 'chad', packTest: true, presentation: 'm', ultra: style !== 'retro' }));
  localStorage.setItem('tsu.ownerCar', 'oc-hyper'); localStorage.setItem('tsu.founderReveal', '1');
  for (const k of ['retrotbar', 'radial', 'hbslide', 'turn']) localStorage.setItem('tsu.hint.' + k, '1');
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
}, { style, quality });
const page = await ctx.newPage(); page.setDefaultTimeout(240000);
page.on('pageerror', (e) => console.log('PAGE ERROR', e.message));
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', ...a);
await page.goto(/^http/.test(html) ? html : pathToFileURL(html).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar'), null, { polling: 200 });
await page.evaluate(() => { const g = window.__game; g.updateSettings({ ...g.settings, owner: true }); g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); });
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { polling: 200 });
log('driving', await page.evaluate(() => window.__game.carId));
if (css) await page.addStyleTag({ content: readFileSync(css, 'utf8') });
if (arg('cam')) await page.evaluate((c) => { const o = window.__game; window.CAM = c; }, arg('cam'));
await page.evaluate(() => {
  const g = window.__game;
  window.H = {
    hold() { g.sendHud(); g.testHold = true; g.paused = true; },
    go() { g.paused = false; g.testHold = false; },
    street(mph = 21) { H.go(); g.navigateTo(null); if (!g.inAnaheim) return H.city(); },
    city(link) {   // onto South Dupont Drive, rolling
      g.cityMain = 'I-405 North'; g.traffic.reseed(7); g.fastForward(9, {}, 9.4); g.setCam(window.CAM || 'cockpit'); g.camBlend = 1;
    },
    main(label, s, lane, v) { H.go(); g.navigateTo(null); if (g.inAnaheim) g.leaveCity(); g.lastMain = g.findMain(label); g.placeCar(g.findMain(label), s, lane, v); g.traffic.reseed(7); g.stream(300); g.fastForward(1.5, {}, v); g.navNow(); },
  };
});
const wait = (ms) => page.waitForTimeout(ms);
const frames = async (n) => { const f = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f + n, { polling: 50 }); };
const gas = (on) => page.evaluate((on) => window.__game.input.setTouch?.('gas', on), on);
// each state: set it up, then what to wait for before the pictures
const STATES = {
  chase: async () => { await page.evaluate(() => { H.go(); window.CAM = 'chase'; H.city(); window.CAM = ''; H.hold(); }); await wait(700); },
  park: async () => { await page.evaluate(() => { H.hold(); }); await wait(600); },
  street: async () => { await page.evaluate(() => { H.go(); H.city(); H.hold(); }); await wait(700); },
  streetIdle: async () => { await wait(7500); },
  drift: async () => { await page.evaluate(() => { H.hold(); document.querySelector('.hud-drift').style.display = 'grid'; }); await wait(300); },
  driftOff: async () => { await page.evaluate(() => { document.querySelector('.hud-drift').style.display = ''; }); },
  notice: async () => { await page.evaluate(() => { H.hold(); window.__notices.push('New best mile on I-405 North', 'good', { prio: 'result', ms: 20000 }); }); await wait(700); },
  noticeOff: async () => { await page.evaluate(() => window.__notices.clear()); },
  outing: async () => { await page.evaluate(() => { const g = window.__game; H.go(); const q = g.city.graph.locate(-5727.8, -8812.43, 1.5686); g.placeCar(q.path, q.s, q.path.laneOf(q.d), 0); g.fastForward(0.3); g.cityMain = 'I-5 South'; H.hold(); }); await wait(900); },
  outingIdle: async () => { await wait(6500); await page.evaluate(() => { window.__game.cityMain = 'I-405 North'; }); },
  outingOff: async () => { if (only.length && !only.includes('outing')) return; await page.evaluate(() => { H.go(); H.city(); H.hold(); }); },
  route: async () => { await page.evaluate(() => { H.go(); window.__game.takeStreetPrompt(); window.__game.fastForward(2, {}, 9); H.hold(); }); await wait(700); },
  freeway: async () => { await page.evaluate(() => { H.main('I-405 North', 9000, 2, 29); H.hold(); }); await wait(7500); },
  fast: async () => { await page.evaluate(() => { H.go(); window.__game.fastForward(1.5, {}, 53.6); H.hold(); }); await wait(1200); },
  exit: async () => { await page.evaluate(() => { const g = window.__game, ramp = g.net.paths[209], j = ramp.inc.find((k) => k.to.main); H.go(); if (g.inAnaheim) g.leaveCity(); g.placeCar(j.to, Math.max(5, j.toS - 1500), 1, 26); g.traffic.reseed(7); g.stream(300); g.fastForward(1, {}, 26); H.hold(); }); await wait(800); },
  exitIdle: async () => { await wait(7500); },
  exitRoute: async () => { await page.evaluate(() => { H.go(); window.__game.takeStreetPrompt(); window.__game.fastForward(1, {}, 26); H.hold(); }); await wait(900); },
  auto: async () => { await page.evaluate(() => { H.go(); window.__game.setAutoDrive(true); window.__game.fastForward(2); H.hold(); }); await wait(700); },
  routeFast: async () => { await page.evaluate(() => { H.go(); window.__game.setAutoDrive(false); H.main('I-405 North', 9000, 2, 29); window.__game.navigateTo('I-5 South'); window.__game.fastForward(1.5, {}, 53.6); H.hold(); }); await wait(1200); },
};
const order = Object.keys(STATES).filter((k) => !only.length || only.includes(k) || /Off$/.test(k));
for (const st of order) {
  await STATES[st]();
  if (/Off$/.test(st)) continue;
  for (const size of sizes) {
    const [w, h, ins] = SIZES[size];
    await page.setViewportSize({ width: w, height: h }); await setInsets(page, { top: 0, left: 0, right: 0, bottom: 0, ...ins });
    const full = /^(park|street|exit|outing|chase)$/.test(st) && !before;
    if (full) await page.evaluate(() => document.querySelector('.venue-prompt')?.removeAttribute('data-folded'));
    await wait(full ? 500 : 150); await frames(2); await wait(sizes.length > 1 ? 350 : 100);
    await page.screenshot({ path: `${out}/${st}-${size}.jpg`, type: 'jpeg', quality: 82 });
  }
  if (/^(park|street|exit|outing|chase)$/.test(st) && !before) { await wait(5000); await page.evaluate(() => document.querySelector('.venue-prompt')?.setAttribute('data-folded', '')); }
  log(st, await page.evaluate(() => { const g = window.__game; return JSON.stringify({ road: g.path.label, mph: Math.round(g.phys.vx * 2.237), p: g.streetPrompt(), idle: document.querySelector('.app').className }); }));
}
await browser.close(); log('done');
