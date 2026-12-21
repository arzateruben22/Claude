// The pop-ups inventory's frames (2026-12-21): every pop-up we can trigger from a script, on the menu and in a drive,
// at 390x844 (phone) and 1440x900 (desktop), DPR 1.
//   node control/ui/popups-2026-12-21/shoot-inventory.mjs <game.html> <out dir> <tag> [--sizes=390x844,1440x900]
// Writes <out>/<tag>-<NN>-<what>-<WxH>.png and <tag>-inventory.json (what was on screen: the visible notices' text and
// boxes, how many at once).
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { open, drive, frames, close } from './lib.mjs';

const [game, out, tag] = process.argv.slice(2);
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const sizes = arg('sizes', '390x844,1440x900').split(',').map((s) => s.split('x').map(Number));
mkdirSync(out, { recursive: true });
const log = {};

const seen = (page) => page.evaluate(() => [...document.querySelectorAll('.toast, .notice')].filter((e) => {
  const s = getComputedStyle(e), b = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && b.width > 0;
}).map((e) => { const b = e.getBoundingClientRect(); return { text: e.textContent, cls: e.className, box: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)],
  // is it on top where it sits (not under the menu or a panel)?
  onTop: (() => { const h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!h && (e === h || e.contains(h)); })() }; }));

try {
  for (const [w, h] of sizes) {
    const phone = w < 700, sz = `${w}x${h}`;
    const shot = async (page, n, what) => {
      const file = `${tag}-${String(n).padStart(2, '0')}-${what}-${sz}.png`;
      await page.screenshot({ path: path.join(out, file) });
      log[file] = await seen(page);
      console.log(file, JSON.stringify(log[file]));
    };
    const { ctx, page, errors } = await open(game, { w, h, phone });
    page.setDefaultTimeout(30000);   // a step that can't be done is logged and skipped
    const step = async (what, fn) => { try { await fn(); } catch (e) { console.log('could not', what, String(e).split('\n')[0]); log[`${sz} could not ${what}`] = String(e).split('\n')[0]; } };
    await page.waitForTimeout(1500);
    await shot(page, 1, 'menu', 'the menu with nothing up');
    // the menu's one toast: Online is "coming soon"
    await step('menu toast', async () => {
      const ok = await page.evaluate(() => { const b = document.querySelector('.mp-net .soon'); b?.click(); return !!b; });
      if (!ok) throw Error('no Online button');
      await page.waitForTimeout(250); await shot(page, 2, 'menu-toast'); await page.waitForTimeout(4500);
    });
    // the store / rewards sheet (odds and prices live here: not toasts, unchanged)
    await step('store panel', async () => {
      await page.evaluate(() => document.querySelector('.mp-ic[aria-label="More"]').click());
      await page.waitForTimeout(400);
      await page.evaluate(() => document.querySelector('.mp-more .store-open').click());
      await page.waitForTimeout(2500);
      await shot(page, 3, 'store-panel');
    });
    await page.keyboard.press('Escape').catch(() => {});
    await page.evaluate(() => { const b = [...document.querySelectorAll('.overlay.menu .back, .ur button[aria-label="Close"], .ur .close')].find((x) => x.offsetParent); b?.click(); });
    await page.waitForTimeout(800);
    page.setDefaultTimeout(900000);
    // a Free Drive: the first-drive hints, then a burst of five game notices
    await drive(page, false);
    await page.waitForTimeout(3300);
    await frames(page, 3);
    await shot(page, 4, 'drive-first-hints');
    await page.waitForTimeout(6500);
    await page.evaluate(() => {
      const g = window.__game;
      g.ev.toast('Rerouting', 'info');
      g.ev.toast('Near miss +250', 'good');
      g.ev.toast('No way to Vega & Vinnie\'s from here', 'bad');
      g.ev.toast('Unlocked: Folata · 50 miles driven', 'good');
      g.ev.toast('Level 4', 'good');
    });
    await page.waitForTimeout(150); await frames(page, 2);
    await shot(page, 5, 'drive-burst-of-five');
    await page.waitForTimeout(1800); await frames(page, 2);
    await shot(page, 6, 'drive-burst-plus-1.8s');
    await page.waitForTimeout(9000);
    // the long one (a venue arrival line)
    await page.evaluate(() => window.__game.ev.toast('Guest pass: your first visit to Vega & Vinnie\'s is on the house. After tonight, entry is 2,500 cash, or join for life', 'info'));
    await page.waitForTimeout(300); await frames(page, 2);
    await shot(page, 7, 'drive-long-info');
    await page.waitForTimeout(4500);
    // pause, then the end card
    await page.evaluate(() => window.__game.setPaused(true));
    await page.waitForTimeout(700);
    await shot(page, 8, 'pause-panel');
    const end = page.locator('.panel.paused').getByRole('button', { name: 'End drive', exact: true });
    if (await end.count()) { await end.click(); await page.waitForSelector('.result', { timeout: 120000 }); await page.waitForTimeout(800); await shot(page, 9, 'end-card'); await page.locator('.result').getByRole('button', { name: 'Main menu', exact: true }).click(); }
    await page.waitForSelector('.overlay.menu', { timeout: 120000 });
    // Pursuit: its intro, then the heat rail and a critical warning with a reward behind it
    await page.locator('.mode-cell.pursuit > [role="radio"]').click();
    await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
    await page.waitForTimeout(600);
    await shot(page, 10, 'pursuit-intro');
    await page.evaluate(() => window.__game.skipIntro?.());
    await page.waitForTimeout(1500); await frames(page, 3);
    await page.evaluate(() => { const g = window.__game; g.ev.toast('Near miss +250', 'good'); g.ev.toast('Under 50 mph: speed up or you\'re busted', 'bad'); g.ev.toast('Heat 2 · Keep moving above 75 mph', 'bad'); });
    await page.waitForTimeout(150); await frames(page, 2);
    await shot(page, 11, 'pursuit-critical');
    if (errors.length) console.log('page errors', errors);
    await ctx.close();
  }
} finally {
  writeFileSync(path.join(out, `${tag}-inventory.json`), JSON.stringify(log, null, 1));
  await close();
}
