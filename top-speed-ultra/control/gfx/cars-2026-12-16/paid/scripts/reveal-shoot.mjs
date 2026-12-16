// The Founder Edition's reveal on the garage stage, held at chosen times (Game.revealHold), on a phone (393x852 DPR 3,
// ?device=phone, owner mode, the governor held at 0.5 as cars pass 2's garage-shoot.mjs) or unthrottled (--gov=1).
// (the fix pass's copy: waits for the reveal's multisampled target where the build has one, revealState.msaa)
// usage: node reveal-shoot.mjs <dir with top-speed-ultra.html> <outDir> <retro|ultra> [--times=0.6,1.2,2.5,4] [--gov=0.5] [--mem]
// --mem: the suite's GPU memory model (tests/gpu-mem.mjs) on the page; its snapshot (MB) on the menu, at each time, and
// its peak since the menu
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gpuMemInit } from '../../../../../tests/gpu-mem.mjs';
const require = createRequire('/home/user/Claude/top-speed-ultra/');
const { chromium } = require('playwright');
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), flag = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1];
const [dir, OUT, look = 'retro'] = pos; mkdirSync(OUT, { recursive: true });
const TIMES = flag('times', '0.6,1.2,2.5,4').split(',').map(Number), GOV = Number(flag('gov', '0.5'));
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const out = {};
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const MEM = process.argv.includes('--mem'); if (MEM) await ctx.addInitScript(gpuMemInit);
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const warm = path.join(OUT, 'warm.html'); writeFileSync(warm, '<!doctype html><title>warm</title>');
  await page.goto(pathToFileURL(warm).href);
  await page.evaluate((lk) => localStorage.setItem('tsu.settings', JSON.stringify(lk === 'ultra' ? { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true } : { quality: 'low', style: 'retro', qualityChosen: true })), look);
  await page.goto(pathToFileURL(path.join(dir, 'top-speed-ultra.html')).href + '?device=phone');
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 500 });
  await page.evaluate(() => window.__updateSettings({ owner: true }));
  out.buf = await page.evaluate((gov) => { const g = window.__game; if (gov < 1) { g.govFeed = false; g.govScale = gov; g.resize(true); } return [g.renderer.domElement.width, g.renderer.domElement.height, g.renderer.getPixelRatio()]; }, GOV);
  if (MEM) out.memMenu = await page.evaluate(() => { const s = window.__gpuMem.snap(); window.__gpuMem.resetPeak(); return s; });
  await page.locator('.mp-carline').click();
  await page.waitForSelector('.car-rail .gcell.car');
  await page.evaluate(() => document.querySelector('.gcell.car[data-car="oc-hyper"]').scrollIntoView({ inline: 'center', block: 'nearest' }));
  await page.waitForFunction(() => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === 'oc-hyper', null, { timeout: 60000, polling: 100 });
  await page.waitForFunction(() => { const s = window.__game.revealState; return s.frames > 1 && !s.playing; }, null, { polling: 500, timeout: 1500000 });
  await page.waitForFunction(() => window.__game.revealState.msaa !== false, null, { polling: 500, timeout: 600000 }).catch(() => console.error('no msaa'));
  await page.evaluate(() => document.querySelector('.car-track > .gcell.car.centred')?.scrollIntoView({ block: 'start' }));
  const st = page.locator('.car-track > .gcell.car.centred .car-stage, .car-track > .gcell.car.centred .fe-stage').first();
  await page.evaluate(() => window.__game.playReveal('reveal'));
  for (const t of TIMES) {
    await page.evaluate((t) => window.__game.revealHold(t), t);
    const f0 = await page.evaluate(() => window.__game.revealState.frames);
    await page.waitForFunction((f) => window.__game.revealState.frames >= f + 2, f0, { polling: 200, timeout: 600000 });
    await page.waitForTimeout(400);
    await st.screenshot({ path: path.join(OUT, `reveal-${look}-gov${GOV}-t${t}.png`) });
    out[t] = await page.evaluate(() => { const r = window.__game.revealState; const c = document.querySelector('.car-track > .gcell.car.centred canvas'); return { ...r, canvas: [c?.width, c?.height], ...(window.__gpuMem ? { mem: window.__gpuMem.snap() } : {}) }; });
  }
} finally { await browser.close(); }
console.log(JSON.stringify(out));
