// node tests/cops-robbers-frames.mjs [dist/top-speed-ultra.html]
// Cops & Robbers' proof frames at deviceScaleFactor 2, at 390 x 844 and 844 x 390: the menu with its three cards, the
// Robber HUD, the Cop HUD, HOT, the last 15 s and the result card. Writes control/ui/cops-robbers-2026-12-21/ and prints
// the HUD's boxes against the existing HUD's (any overlap is listed). One browser, one page at a time.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = path.resolve(process.argv[2] ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
const OUT = path.join(ROOT, 'control', 'ui', 'cops-robbers-2026-12-21');
mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const settings = { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'sunset', weather: 'clear' };

// the round's HUD and result card against the speed, map, pedals and buttons already on screen
const boxes = () => {
  const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom }; };
  const mine = [...document.querySelectorAll('.tag-hud, .tag-result')].filter((e) => e.offsetParent || e.getClientRects().length);
  const theirs = [...document.querySelectorAll('.corner, .hud-speed, .hud-top button, .pedal, .hud-plate, .hud-street, .tbar button, .hud-pause, .hud-view, .hud-bests, .notice:not(.notice-live)')]
    .filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden'; });
  const hits = [];
  for (const m of mine) for (const o of theirs) {
    if (m.contains(o) || o.contains(m)) continue;
    const a = R(m), b = R(o);
    if (a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1) hits.push(`${m.className} × ${o.className}`);
  }
  const clipped = mine.some((m) => { const a = R(m); return a.l < 0 || a.t < 0 || a.r > innerWidth || a.b > innerHeight; });
  return { hits, clipped };
};

const report = [];
for (const [w, h] of [[390, 844], [844, 390]]) {
  const tag = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), settings);
  const page = await ctx.newPage();
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  const shot = async (name) => {
    await page.evaluate(() => window.__game.sendHud?.());
    const f0 = await page.evaluate(() => window.__game.frames);
    await page.waitForFunction((t) => window.__game.frames >= t, f0 + 3, { timeout: 600000 });
    const b = await page.evaluate(boxes);
    report.push(`${tag} ${name}: ${b.clipped ? 'CLIPPED ' : ''}${b.hits.length ? 'overlaps ' + b.hits.join(', ') : 'clear'}`);
    await page.screenshot({ path: path.join(OUT, `${name}-${tag}.png`), timeout: 600000 });
  };
  await page.locator('.tag-cell > [role="radio"]').click();
  await page.locator('.tag-cell').scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, `menu-${tag}.png`) });
  report.push(`${tag} menu`);
  await page.getByRole('button', { name: 'Start round', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar') && window.__game.tagState(), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.fastForward(2, { throttle: 0.6 }); });
  await page.waitForSelector('.tag-hud', { timeout: 600000 });
  await shot('robber');
  // HOT: the Cop within 25 m (no touch: a long grace)
  await page.evaluate(() => { const g = window.__game; g.tag.rules.grace = 1e9; for (let i = 0; i < 40 && !g.tagState().hot; i++) g.fastForward(0.5, { brake: 1 }); });
  await shot('hot');
  await page.evaluate(() => { const g = window.__game; g.tag.rules.grace = 0; g.forceTag(); g.fastForward(1, { brake: 1 }); });
  await shot('cop');
  await page.evaluate(() => { const g = window.__game; g.tag.rules.t = 80; g.fastForward(0.5, { brake: 1 }); });
  await shot('last15');
  await page.evaluate(() => { const g = window.__game; g.tag.manual = 61; g.tag.rules.t = 89.9; g.fastForward(0.3, { brake: 1 }); });
  await page.waitForSelector('.tag-result', { timeout: 600000 });
  await shot('result');
  report.push(`${tag} page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
  await ctx.close();
}
await browser.close();
console.log(report.join('\n'));
