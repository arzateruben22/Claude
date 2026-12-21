// Shared helpers for the pop-ups pass (2026-12-21): open the single-file build at a size, start a drive the way a
// player does, and read the drive controls' boxes (speedo, pedals, steering, heat rail) and the notice's box.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', '..');
const { chromium } = createRequire(path.join(ROOT, 'package.json'))('playwright');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
let browser = null;
export async function launch() { browser ??= await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args })); return browser; }
export async function close() { await browser?.close(); browser = null; }

export async function open(game, { w = 390, h = 844, phone = true, dpr = 1, settings = {}, reduced = false } = {}) {
  const b = await launch();
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: dpr, ...(reduced ? { reducedMotion: 'reduce' } : {}) });
  const base = { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'night', weather: 'clear', handling: 0.35, qualityChosen: true, hudStyle: 'modern' };
  await ctx.addInitScript((s) => {
    if (location.pathname.endsWith('/warm.html')) return;
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-21', rounds: [] }));
  }, { ...base, ...settings });
  const page = await ctx.newPage();
  page.setDefaultTimeout(900000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const warm = path.join(ROOT, 'tests', 'out', 'warm-popups.html'); mkdirSync(path.dirname(warm), { recursive: true });
  writeFileSync(warm, '<!doctype html><meta charset="utf-8"><title>warm</title>');
  await page.goto(pathToFileURL(warm).href);
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
  return { ctx, page, errors };
}

export async function drive(page, pursuit = false) {
  if (pursuit) await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  else await page.locator('.mode-cell.free > [role="radio"]').click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => window.__game.skipIntro?.());
}

export const frames = async (page, n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };

// the drive controls' boxes (visible ones only) and every visible notice's box
export const boxes = (page) => page.evaluate(() => {
  const R = (e) => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left), t: Math.round(b.top), r: Math.round(b.right), b: Math.round(b.bottom) }; };
  const vis = (e) => { if (!e) return false; const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && !e.closest('[hidden]') && b.width > 0 && b.height > 0; };
  const pick = (sel) => [...document.querySelectorAll(sel)].filter(vis).map(R);
  return {
    vw: innerWidth, vh: innerHeight,
    speedo: pick('.hud-plate, .hud-speed'),
    pedals: pick('.touch .pedal, .pedal'),
    steer: pick('.touch .steer, .touch .wheel, .steer-zone, .touch-steer, .tilt-steer, .t-steer'),
    heat: pick('.hud-heat'),
    ability: pick('.hud-ability, .hud-thrustbtn'),
    notices: pick('.notice'), toasts: pick('.toast'), plate: pick('.hud-plate'),
  };
});
