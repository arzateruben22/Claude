// The safe-area tour (PROJECT_OC_APP_STORE.md A3): every screen a player reaches on a notched iPhone, upright and
// sideways, with the current iPhones' insets emulated (tests/safe-areas.mjs), and nothing a player reads or presses
// inside them: the menu, the HUD in a run, Pursuit, the garage, the store, the character picker, the World Map and
// pause. Run on its own:  node tests/safe-area-tour.mjs [game.html] [--size=440x956,956x440]
// The regression suite's phone group runs the same tour (safeAreaTour) at 393 x 852 and 852 x 393.
import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { IPHONE_INSETS, setInsets, insetOffenders } from './safe-areas.mjs';

// the tour on an open page at the menu: { screen: [offenders] } for every screen that has any
export async function safeAreaTour(page, insets, log = () => {}) {
  const found = {};
  const audit = async (screen) => {
    await page.waitForTimeout(700);
    const bad = await insetOffenders(page, insets);
    log(`${screen}: ${bad.length ? bad.join('; ') : 'clear'}`);
    if (bad.length) found[screen] = bad;
  };
  const more = () => page.getByRole('button', { name: 'More', exact: true }).click();
  const back = async () => { await page.keyboard.press('Escape'); await page.waitForTimeout(400); };
  const atMenu = () => page.waitForSelector('.overlay.menu');
  // from pause to the menu the way a player goes (End drive, then the end card's Main menu), as the suite's pauseToMenu
  const toMenu = async () => {
    const p = page.locator('.panel.paused');
    await p.waitFor();
    const end = p.getByRole('button', { name: 'End drive', exact: true });
    if (await end.count()) {
      await end.click();
      await page.waitForSelector('.result');
      await audit('end card');
      await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click();
    } else await p.getByRole('button', { name: 'Main menu', exact: true }).click();
    await atMenu();
  };
  await setInsets(page, insets);
  await page.waitForTimeout(500);
  await audit('menu');
  // the garage (the menu's Garage tab)
  await page.getByRole('button', { name: 'Garage', exact: true }).first().click();
  await audit('garage');
  await page.locator('.nx-t [data-tab="race"]').click();   // (the Race tab goes back; until 2026-12-22 Garage toggled)
  await atMenu();
  // the store
  await more(); await page.getByRole('button', { name: 'Store', exact: true }).click();
  await page.waitForSelector('.store-panel');
  await audit('store');
  await page.locator('.store-panel').getByRole('button', { name: /^Back to / }).click();
  await page.waitForSelector('.store-panel', { state: 'detached' });
  // the character picker
  await more(); await page.locator('.mp-more .cast-pick-btn').click();
  await page.waitForSelector('.cast-grid');
  await audit('character picker');
  await page.locator('.nx-t [data-tab="race"]').click();
  // the World Map
  await more(); await page.getByRole('button', { name: 'World Map', exact: true }).click();
  await page.waitForSelector('.wm-head, .worldmap, [class*="wm-"]');
  await audit('World Map');
  await back();
  if (await page.locator('.wm-head').count()) { const c = page.getByRole('button', { name: /^(Close|Done|Back)$/ }).first(); if (await c.count()) await c.click(); }
  await page.locator('.nx-t [data-tab="race"]').click();   // (2026-12-22: the map goes back to More, where it was opened)
  await atMenu();
  // a Free Drive run: the HUD, then pause
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { window.__game.skipIntro?.(); window.__game.fastForward?.(3); });
  await audit('HUD (Free Drive)');
  await page.evaluate(() => window.__game.setPaused(true));
  await page.waitForSelector('.panel.paused');
  await audit('pause');
  await toMenu();
  // a Pursuit run, after its intro
  await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => { window.__game.skipIntro?.(); window.__game.fastForward?.(3); });
  await audit('HUD (Pursuit)');
  await page.evaluate(() => window.__game.setPaused(true));
  await toMenu();
  return found;
}

// run on its own
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const file = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? path.join(ROOT, 'dist', 'top-speed-ultra.html'));
  const sizes = ((process.argv.find((a) => a.startsWith('--size=')) ?? '--size=440x956,956x440').slice(7)).split(',').map((s) => s.split('x').map(Number));
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
  const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
  let failed = 0;
  for (const [w, h] of sizes) {
    const insets = w > h ? IPHONE_INSETS.landscape : IPHONE_INSETS.portrait;
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { if (!sessionStorage.getItem('sa')) { sessionStorage.setItem('sa', '1'); localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', adaptive: false, v: 6 })); } });
    const page = await ctx.newPage(); page.setDefaultTimeout(600000);
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(pathToFileURL(file).href);
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
    console.log(`\n${w} x ${h}, insets ${JSON.stringify(insets)}`);
    const found = await safeAreaTour(page, insets, (l) => console.log('  ' + l));
    if (Object.keys(found).length || errors.length) failed++;
    if (errors.length) console.log('  page errors: ' + errors.slice(0, 3).join(' | '));
    await ctx.close();
  }
  await browser.close();
  console.log(failed ? `\n${failed} size(s) with something in the insets` : '\nall clear');
  process.exit(failed ? 1 : 0);
}
