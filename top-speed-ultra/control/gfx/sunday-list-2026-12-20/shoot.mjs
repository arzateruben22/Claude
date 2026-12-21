// Proof frames for the Sunday list (2026-12-20): the minimum speed (MIN tag by the speed, the rail's countdown) and a
// pickup's use (the flash, the key's ring and seconds). 1x frames, desktop 1440x900 and phone 375x812.
//   node control/gfx/sunday-list-2026-12-20/shoot.mjs dist/top-speed-ultra.html
import { chromium } from 'playwright';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';
const GAME = path.resolve(process.argv[2]), OUT = path.dirname(fileURLToPath(import.meta.url));
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const settings = { quality: 'low', style: 'retro', v: 8, adaptive: false, density: 'moderate', time: 'day', weather: 'clear' };

async function open(phone) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 } : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), settings);
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  await page.evaluate(() => window.__game.skipIntro?.());
  return { ctx, page };
}
// the frame is taken with the game running (a pause opens the pause card on a desktop), then it pauses again
const shoot = async (page, ms, file) => { await page.evaluate(() => window.__game.setPaused(false)); await page.waitForTimeout(ms); await page.screenshot({ path: file }); await page.evaluate(() => window.__game.setPaused(true)); };

for (const phone of [false, true]) {
  const { ctx, page } = await open(phone);
  const tag = phone ? '375' : '1440';
  // Heat 5, 128 mph: under the 150 floor, in the grace (the rail counts down, MIN 150 flashes red)
  await page.evaluate(() => {
    const g = window.__game, m = g.findMain('I-405 North');
    g.setPaused(true); g.placeCar(m, m.len * 0.3, 1, 128 / 2.236936); g.apLane = 1;
    Object.assign(g.pur, { t: 130, heat: 5, bust: 0, spawnT: 1e9, under: 0, free: 0 });
    g.fastForward(2, {}, 128 / 2.236936); g.sendHud();
  });
  await shoot(page, 600, path.join(OUT, `floor-heat5-under-${tag}.png`));
  console.log('shot', tag, await page.evaluate(() => ({ tag: document.querySelector('.hud-floor')?.textContent, rail: document.querySelector('.hud-heat em')?.textContent, bust: document.querySelector('.heat-bust small')?.textContent })));
  // a pickup used: Clear Path's flash (caught mid-flash) and the key's ring with the seconds left
  await page.evaluate(() => { const g = window.__game, m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.3, 1, 160 / 2.236936); Object.assign(g.pur, { under: 0, bust: 0 }); g.holdItem('clear'); g.setPaused(false); g.useAbility(); });
  await page.waitForTimeout(90);
  await page.screenshot({ path: path.join(OUT, `pickup-use-${tag}.png`) });
  await page.evaluate(() => window.__game.setPaused(true));
  console.log('shot pickup', tag, await page.evaluate(() => ({ flash: document.querySelector('.hud-flash')?.className, secs: document.querySelector('.hud-abil-t')?.textContent })));
  await ctx.close();
}
await browser.close();
