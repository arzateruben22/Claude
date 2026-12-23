// node shots.mjs <game.html> <out> [names,...]  the menu at the plan's sizes
import { chromium } from '/home/user/Claude/.claude/worktrees/neonui/top-speed-ultra/node_modules/playwright/index.mjs';
import { mkdirSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import path from 'node:path';
const [game, out, want = ''] = process.argv.slice(2); mkdirSync(out, { recursive: true });
const only = want ? want.split(',') : null;
const SIZES = { 'p844': [390, 844], 'p667': [375, 667], 'p715': [390, 715], 'l390': [844, 390], 'desk': [1280, 720] };
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const b = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const look = process.env.LOOK === 'ultra' ? { quality: 'ultra', style: 'standard', look: 'hd' } : { quality: 'low', style: 'retro', look: 'ultra' };
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript((s) => { if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] })); }, { ...look, v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'night', weather: 'clear', handling: 0.35, start: 'I-405 North' });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
page.on('pageerror', (e) => console.log('PAGE ERROR', String(e).slice(0, 400)));
const t0 = Date.now(); await page.goto(pathToFileURL(path.resolve(game)).href + '?stills=1');
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loading-screen'), null, { timeout: 900000, polling: 250 });
console.log('menu after', ((Date.now() - t0) / 1000).toFixed(1), 's; covered', await page.evaluate(() => window.__game.isCovered ?? window.__game.covered));
await page.addStyleTag({ content: '.toasts,.notices{display:none!important}' });
await page.evaluate(() => { const g = window.__game; g.progress.s.miles = 87; g.progress.s.chaseBest = 190; });
const shot = async (n) => { if (only && !only.some((o) => n.startsWith(o))) return; await page.waitForTimeout(350); await page.screenshot({ path: path.join(out, n + '.png'), animations: 'allow' }); console.log(n); };
const audit = async (n) => { const r = await page.evaluate(() => {
  const bad = [], root = document.querySelector('.overlay.menu'), tabs = document.querySelector('.nx-t');
  const vis = (e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.clipPath === 'none'; };
  for (const scope of [root, tabs, document.querySelector('.ur'), document.querySelector('.store-panel')].filter(Boolean)) for (const e of scope.querySelectorAll('*')) {
    if (![...e.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim()) || !vis(e) || e.closest('.sheet-ghost,svg')) continue;
    if (e.closest('[style*="clip"]')) continue; let p = e, hid = false; while (p && p !== scope) { const s = getComputedStyle(p); if (s.clipPath !== 'none' && s.clipPath !== 'inset(0px)' && p.getBoundingClientRect().width < 3) hid = true; p = p.parentElement; } if (hid) continue;
    const f = parseFloat(getComputedStyle(e).fontSize); if (f && f < 12) bad.push(`${f}px "${e.textContent.trim().slice(0, 30)}" ${e.className}`);
    const r = e.getBoundingClientRect(); if (r.right > innerWidth + 1 && !e.closest('.mp-cars,.car-track,.seg')) bad.push(`off right ${Math.round(r.right)} "${e.textContent.trim().slice(0, 30)}"`);
  }
  for (const e of document.querySelectorAll('.overlay.menu button, .overlay.menu a, .nx-t button, .ur button')) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if ((r.height < 43.5 || r.width < 43.5)) bad.push(`target ${Math.round(r.width)}x${Math.round(r.height)} "${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 30)}"`); }
  const go = document.querySelector('.btn.go')?.getBoundingClientRect(), t = tabs?.getBoundingClientRect();
  return { bad: [...new Set(bad)].slice(0, 14), go: go && [Math.round(go.top), Math.round(go.bottom)], tabs: t && [Math.round(t.top), Math.round(t.left), Math.round(t.right)], sw: document.documentElement.scrollWidth - innerWidth };
}); console.log(n, JSON.stringify(r)); };
const tab = async (t) => { await page.locator(`.nx-t [data-tab="${t}"]`).click(); await page.waitForTimeout(500); };
for (const [k, [w, h]] of Object.entries(SIZES)) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400);
  await tab('race'); await shot(`${k}-1-race`); await audit(`${k} race`);
  await page.evaluate(() => { const s = document.querySelector('.sheet-scroll'); s.scrollTop = 9999; }); await shot(`${k}-1b-race-end`); await page.evaluate(() => { document.querySelector('.sheet-scroll').scrollTop = 0; });
  await page.locator('.mode-cell.pursuit .mode').click(); await shot(`${k}-1c-pursuit`); await page.locator('.mode-cell.free .mode').click();
  await tab('garage'); await page.waitForTimeout(1500); await shot(`${k}-2-garage`); await audit(`${k} garage`);
  await tab('driver'); await page.waitForTimeout(1500); await shot(`${k}-3-driver`); await audit(`${k} driver`);
  await page.evaluate(() => { const s = document.querySelector('.sheet-scroll'); s.scrollTop = 9999; }); await shot(`${k}-3b-driver-end`);
  await tab('rewards'); await shot(`${k}-4-rewards`); await audit(`${k} rewards`);
  if (k === 'p844') { await page.locator('.ur nav button', { hasText: 'Cases' }).click(); await shot(`${k}-4b-cases`); }
  await tab('more'); await shot(`${k}-5-more`); await audit(`${k} more`);
  if (k === 'p844' || k === 'l390') {
    await page.locator('[data-row="store"] button').click(); await shot(`${k}-6-store`); await tab('more');
    await page.locator('[data-row="profile"] button').click(); await shot(`${k}-7-profile`); await tab('more');
    await page.locator('[data-row="map"] button').click(); await page.waitForTimeout(1200); await shot(`${k}-8-map`); await page.keyboard.press('Escape'); if (!(await page.locator('.nx-t').count())) await page.locator('.overlay button', { hasText: /Done|Close|Menu|Back/ }).first().click();
    await tab('more'); await page.locator('[data-row="settings"] button').click(); await shot(`${k}-9-settings`); await audit(`${k} settings`); await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.locator('.mp-loc').click(); await shot(`${k}-10-start`); await audit(`${k} start`); await tab('race');
  }
}
// the drive, and the pause card
await page.setViewportSize({ width: 390, height: 844 }); await tab('race');
const t1 = await page.evaluate(() => { const t = performance.now(); document.querySelector('.btn.go').click(); window.__t1 = t; return t; });
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { polling: 50 });
console.log('start to drive', await page.evaluate(() => Math.round(performance.now() - window.__t1)), 'ms; covered', await page.evaluate(() => window.__game.isCovered ?? null));
await page.waitForTimeout(1500); await shot('p844-20-drive');
await page.evaluate(() => window.__game.setPaused(true)); await page.waitForTimeout(600); await shot('p844-21-pause');
await b.close();
