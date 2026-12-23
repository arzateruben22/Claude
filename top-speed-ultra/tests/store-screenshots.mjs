// App Store screenshots (PROJECT_OC_APP_STORE.md A14) from the app build, at Apple's pixel sizes:
//   6.9" iPhone  440 x 956 CSS px at 3x = 1320 x 2868 (and 2868 x 1320 sideways)
//   6.5" iPhone  414 x 896 CSS px at 3x = 1242 x 2688 (and 2688 x 1242 sideways)
// with that phone's safe areas emulated (tests/safe-areas.mjs), so the game lays itself out as on the phone.
//   npm run build:ios && cp dist/top-speed-ultra.html <copy>
//   node tests/store-screenshots.mjs <copy> [out dir] [--only=menu,drive,...] [--sizes=6.9,6.5] [--orient=portrait,landscape]
// Writes <out>/<size>/<orient>-<n>-<scene>.png and <out>/manifest.json (each file's real pixel size, read back from
// the PNG, and the scene's settings). Every frame is the real game in a software renderer (SwiftShader): the
// pictures are what the game draws, not mock-ups; a real phone's GPU draws the same scene.
import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { setInsets } from './safe-areas.mjs';

const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const flag = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d).split(',').filter(Boolean);
const GAME = path.resolve(pos[0] ?? 'dist/top-speed-ultra.html');
const OUT = path.resolve(pos[1] ?? 'ios-app/store/screenshots');
const ONLY = flag('only', ''), SIZES = flag('sizes', '6.9,6.5'), ORIENT = flag('orient', 'portrait,landscape');

const PHONES = {
  '6.9': { css: [440, 956], px: [1320, 2868], insets: { portrait: { top: 59, right: 0, bottom: 34, left: 0 }, landscape: { top: 0, right: 59, bottom: 21, left: 59 } } },
  '6.5': { css: [414, 896], px: [1242, 2688], insets: { portrait: { top: 44, right: 0, bottom: 34, left: 0 }, landscape: { top: 0, right: 44, bottom: 21, left: 44 } } },
};
const ULTRA = { quality: 'ultra', style: 'standard', qualityChosen: true, look: 'hd' };
// Ultra is a paid add-on (2026-12-21), so every picture taken in it says so (App Store 2.3.2), low in the middle, clear of the controls
const ULTRA_NOTE = 'Ultra graphics sold separately';
const base = { v: 6, adaptive: false, weather: 'clear', graphicsCheck: 'done', ...ULTRA };

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction(([f0, n]) => window.__game.frames >= f0 + n, [f0, n], { timeout: 900000, polling: 250 }); };
const idle = (page) => page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar') && !document.querySelector('.loading-screen'), null, { timeout: 900000, polling: 500 });
// a Free Drive or Pursuit run started from the menu, as a player starts it
const start = async (page, tile) => {
  await page.evaluate((t) => { [...document.querySelectorAll('.mode[role="radio"]')].find((r) => (t === 'free' ? /Free Drive/ : /Pursuit/).test(r.textContent))?.click(); }, tile);
  await page.locator('.overlay.menu .mp-go .btn.go').click();
  await idle(page);
};

// the scenes, in the order the store shows them
const SCENES = {
  // the home screen: the car on the night freeway, the two modes, Start run
  menu: { settings: { time: 'night', tile: 'free' }, run: async () => {} },
  // Free Drive at sunset on CA-73 South, the chase camera, the HUD up
  drive: { settings: { time: 'sunset', density: 'light', tile: 'free', start: 'CA-73 South' }, run: async (page) => {
    await start(page, 'free');
    await page.evaluate(() => { const g = window.__game; g.setCam('chase'); g.fastForward(6, { throttle: 1 }); });
    await frames(page, 4);
  } },
  // the cockpit at night on I-405 North with traffic
  cockpit: { settings: { time: 'night', density: 'moderate', tile: 'free', start: 'I-405 North' }, run: async (page) => {
    await start(page, 'free');
    await page.evaluate(() => { const g = window.__game; g.setCam('cockpit'); g.fastForward(8, { throttle: 1 }); });
    await frames(page, 4);
  } },
  // Pursuit: past the intro, the patrol cars behind, the chase camera
  pursuit: { settings: { time: 'day', density: 'moderate', tile: 'medium' }, run: async (page) => {
    await start(page, 'medium');
    await page.evaluate(() => window.__game.introHold?.(null));
    await page.waitForFunction(() => !window.__game.introState, null, { timeout: 900000, polling: 500 });
    await page.evaluate(() => { const g = window.__game; g.setCam('chase'); g.fastForward(10, { throttle: 1 }); });
    await frames(page, 4);
  } },
  // the garage
  garage: { settings: { time: 'night', tile: 'free' }, run: async (page) => {
    await page.locator('.mp-carline').click();
    await page.waitForSelector('.panel .gcell.car', { timeout: 120000 });
    await page.waitForTimeout(1500);
  } },
  // the World Map
  map: { settings: { time: 'night', tile: 'free' }, run: async (page) => {
    await page.getByRole('button', { name: 'More', exact: true }).first().click();
    await page.locator('.mp-more').getByRole('button', { name: /World Map/ }).click();
    await page.waitForTimeout(2500);
  } },
};

const pngSize = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const manifest = [];
let failed = 0;
for (const size of SIZES) for (const orient of ORIENT) {
  const ph = PHONES[size], [cw, ch] = orient === 'portrait' ? ph.css : [ph.css[1], ph.css[0]], want = orient === 'portrait' ? ph.px : [ph.px[1], ph.px[0]];
  mkdirSync(path.join(OUT, size), { recursive: true });
  let n = 0;
  for (const [name, sc] of Object.entries(SCENES)) {
    n++;
    if (ONLY.length && !ONLY.includes(name)) continue;
    const t0 = Date.now(), file = path.join(OUT, size, `${orient}-${n}-${name}.png`);
    const ctx = await browser.newContext({ viewport: { width: cw, height: ch }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    const settings = { ...base, ...sc.settings };
    await ctx.addInitScript((s) => { if (!sessionStorage.getItem('ss')) { sessionStorage.setItem('ss', '1'); localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-08', rounds: [] })); localStorage.setItem('ocu.ads.consent', JSON.stringify({ tracking: 'unavailable', personalized: false, umpRequired: false })); } }, settings);   // (the ads' tracking pre-prompt answered: not in the screenshots)
    const page = await ctx.newPage(); page.setDefaultTimeout(900000);
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    try {
      await setInsets(page, ph.insets[orient]);
      await page.goto(pathToFileURL(GAME).href);
      await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { timeout: 900000 });
      await frames(page, 3);
      await sc.run(page);
      const noted = settings.quality === 'ultra' && await page.evaluate((t) => { const p = document.createElement('p'); p.id = 'ultra-note'; p.textContent = t; p.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:5px;transform:translateX(-50%);margin:0;padding:3px 11px;border-radius:99px;white-space:nowrap;font:600 12px/1.4 system-ui,sans-serif;color:#fff;background:rgba(5,8,16,.82);pointer-events:none'; document.body.append(p); return t; }, ULTRA_NOTE);
      await page.screenshot({ path: file });
      const [w, h] = pngSize(file);
      const ok = w === want[0] && h === want[1] && !errors.length;
      if (!ok) failed++;
      const sha256 = createHash('sha256').update(readFileSync(file)).digest('hex');
      manifest.push({ file: path.relative(OUT, file), size, orient, scene: name, width: w, height: h, want, ok, note: noted || null, errors: errors.slice(0, 3), settings, sha256, secs: Math.round((Date.now() - t0) / 1000) });
      console.log(`${ok ? 'OK  ' : 'FAIL'} ${path.relative(OUT, file)} ${w} x ${h} (want ${want.join(' x ')}) ${Math.round((Date.now() - t0) / 1000)} s${errors.length ? ' errors: ' + errors.slice(0, 2).join(' | ') : ''}`);
    } catch (e) {
      failed++; manifest.push({ file: path.relative(OUT, file), size, orient, scene: name, ok: false, error: String(e).slice(0, 300) });
      console.log(`FAIL ${path.relative(OUT, file)}: ${String(e).slice(0, 300)}`);
    } finally { await ctx.close(); }
  }
}
// (merged with an earlier run's manifest, so --only reruns keep the rest)
let prev = []; try { prev = JSON.parse(readFileSync(path.join(OUT, 'manifest.json'), 'utf8')).shots ?? []; } catch {}
const shots = [...prev.filter((p) => !manifest.some((m) => m.file === p.file)), ...manifest].sort((a, b) => a.file.localeCompare(b.file));
writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ build: path.basename(GAME), made: new Date().toISOString(), renderer: 'Chromium SwiftShader (software)', shots }, null, 1));
await browser.close();
console.log(failed ? `${failed} failed` : 'all written at the wanted sizes');
process.exit(failed ? 1 : 0);
