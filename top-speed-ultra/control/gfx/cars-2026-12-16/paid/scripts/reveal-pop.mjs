// Review helper (2026-12-16): the Founder Edition reveal's last PLAYING frame (held at t=6.2, the MSAA path on the
// final build) against the STILL it settles on (the fine 2x render), same pose, on a phone (393x852 DPR 3, governor 0.5).
// usage: node reveal-pop.mjs <game html dir> <outDir> <retro|ultra>
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire('/home/user/Claude/top-speed-ultra/');
const { chromium } = require('playwright');
const [dir, OUT, look = 'retro'] = process.argv.slice(2); mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const out = {};
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const warm = path.join(OUT, 'warm.html'); writeFileSync(warm, '<!doctype html><title>warm</title>');
  await page.goto(pathToFileURL(warm).href);
  await page.evaluate((lk) => localStorage.setItem('tsu.settings', JSON.stringify(lk === 'ultra' ? { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true } : { quality: 'low', style: 'retro', qualityChosen: true })), look);
  await page.goto(pathToFileURL(path.join(dir, 'top-speed-ultra.html')).href + '?device=phone');
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 500 });
  await page.evaluate(() => window.__updateSettings({ owner: true }));
  out.buf = await page.evaluate(() => { const g = window.__game; g.govFeed = false; g.govScale = 0.5; g.resize(true); return [g.renderer.domElement.width, g.renderer.domElement.height, g.renderer.getPixelRatio()]; });
  await page.locator('.mp-carline').click();
  await page.waitForSelector('.car-rail .gcell.car');
  await page.evaluate(() => document.querySelector('.gcell.car[data-car="oc-hyper"]').scrollIntoView({ inline: 'center', block: 'nearest' }));
  await page.waitForFunction(() => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === 'oc-hyper', null, { timeout: 60000, polling: 100 });
  await page.waitForFunction(() => { const s = window.__game.revealState; return s.frames > 1 && !s.playing; }, null, { polling: 500, timeout: 1500000 });
  await page.waitForFunction(() => window.__game.revealState.msaa !== false, null, { polling: 500, timeout: 600000 }).catch(() => console.error('no msaa'));
  await page.evaluate(() => document.querySelector('.car-track > .gcell.car.centred')?.scrollIntoView({ block: 'start' }));
  const st = page.locator('.car-track > .gcell.car.centred .car-stage, .car-track > .gcell.car.centred .fe-stage').first();
  await page.evaluate(() => window.__game.playReveal('reveal'));
  // the last playing frame: held at the reveal's end, still "playing"
  await page.evaluate(() => window.__game.revealHold(6.2));
  let f0 = await page.evaluate(() => window.__game.revealState.frames);
  await page.waitForFunction((f) => window.__game.revealState.frames >= f + 2, f0, { polling: 200, timeout: 600000 });
  await page.waitForTimeout(400);
  await st.screenshot({ path: path.join(OUT, `pop-${look}-playing-t6.2.png`) });
  out.playing = await page.evaluate(() => window.__game.revealState);
  // release at the end: the next frame finishes the reveal and draws the fine still
  await page.evaluate(() => { const g = window.__game; g.rv.t = 6.2; g.revealHold(null); });
  await page.waitForFunction(() => { const s = window.__game.revealState; return !s.playing && s.still; }, null, { polling: 200, timeout: 600000 });
  f0 = await page.evaluate(() => window.__game.revealState.frames);
  await page.waitForTimeout(1500);
  await st.screenshot({ path: path.join(OUT, `pop-${look}-still.png`) });
  out.still = await page.evaluate(() => window.__game.revealState);
  out.errors = errors;
} finally { await browser.close(); }
console.log(JSON.stringify(out));
