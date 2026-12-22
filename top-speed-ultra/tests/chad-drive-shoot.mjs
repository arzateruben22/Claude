// Chad's arms from the driver's seat, in the built game (the diamond watch, owner-refs/briefs/chad-fans-2026-12-21.md): Free
// Drive on an empty I-405, a phone held upright (390 x 844 at 3x) and on its side, paused, the overlays hidden, the wheel
// straight and turned each way, by day and by night.
//   node tests/chad-drive-shoot.mjs [--out=control/onfoot/chad-fans-2026-12-21/hair] [--times=day,night] [--quality=high]
//        [--car=rossini-gt] [--tag=]      (after npm run build; GAME_HTML=<file> for another build)
// Saves drive-<time>-<pose>[tag].png and, beside it, drive-<time>-<pose>[tag]-wrist.png: the same frame cropped to his left
// wrist at full size.
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const OUT = path.join(ROOT, arg('out', 'control/onfoot/chad-fans-2026-12-21/hair')), quality = arg('quality', 'high'), car = arg('car', 'rossini-gt'), tag = arg('tag', '');
mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
let bad = 0;
try {
  for (const time of arg('times', 'day,night').split(',')) {
    const t0 = Date.now(), ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { quality, style: 'standard', v: 6, adaptive: false, density: 'none', time, weather: 'clear', handling: 0.35, character: arg('who', 'chad'), presentation: 'm', packTest: true, start: 'I-405 North' });
    const page = await ctx.newPage(), errors = [];
    page.setDefaultTimeout(900000);
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(GAME).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000, polling: 500 });
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    const info = await page.evaluate((c) => {
      const g = window.__game; g.skipIntro?.();
      if (g.car.config.car !== c) g.car.configure({ ...g.car.config, car: c });
      g.setCam('cockpit'); g.fastForward(5, {}, 28); g.setPaused(true);
      return { car: g.car.config.car, character: g.settings.character, quality: g.settings.quality };
    }, car);
    await page.addStyleTag({ content: '.overlay, .touch, .hud-touch, .hud, .toast, .notice { visibility: hidden !important; }' });
    const frames = async (n) => { const f = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f + n, { timeout: 900000 }); };
    await page.waitForFunction(() => window.__game.camBlend >= 1, null, { timeout: 900000 }).catch(() => {});
    for (const [pose, delta, w, h] of [['straight', 0, 390, 844], ['left', 0.25, 390, 844], ['right', -0.25, 390, 844], ['side', 0, 844, 390]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate((d) => { window.__game.phys.delta = d; }, delta);
      await frames(14);
      const file = path.join(OUT, `drive-${time}-${pose}${tag}.png`);
      await page.screenshot({ path: file, timeout: 900000 });
      // his left wrist on the screen: the arms' own point there (hands-sun.ts sunPoints: right 0-2, left 3-5)
      const at = await page.evaluate(() => { const g = window.__game, a = g.car.arms, p = a.sunPoints[4].clone().applyMatrix4(a.group.matrixWorld).project(g.camera ?? g.cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, wheel: +g.car.interior.wheel.rotation.z.toFixed(2) }; });
      execFileSync('python3', ['-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGB")\nx,y,r=float(sys.argv[3])*3,float(sys.argv[4])*3,180\nx=min(max(x,r),im.width-r); y=min(max(y,r),im.height-r)\nim.crop((int(x-r),int(y-r),int(x+r),int(y+r))).save(sys.argv[2])', file, file.replace(/\.png$/, '-wrist.png'), String(at.x), String(at.y)]);
      console.log(JSON.stringify({ time, pose, ...info, ...at, s: Math.round((Date.now() - t0) / 1000) }));
    }
    if (errors.length) { bad++; console.log('page errors', errors.slice(0, 3)); }
    await ctx.close();
  }
} finally { await browser.close(); }
process.exit(bad ? 1 : 0);
