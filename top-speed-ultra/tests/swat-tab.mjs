// A run that ends at a SWAT wall leaves its red "SWAT wall left, now" up as it ends (the last line of the top-left card since 2026-12-27; a tab on the left edge before); the next Free Drive, which has no police, must not show it.
//   node tests/swat-tab.mjs [dist/top-speed-ultra.html] [picture.jpg]
import { chromium } from 'playwright';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [file = 'dist/top-speed-ultra.html', shot = ''] = process.argv.slice(2), wait = { timeout: 60000, polling: 200 };
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], executablePath: '/opt/pw-browsers/chromium' });
const page = await (await browser.newContext({ viewport: { width: 393, height: 739 }, isMobile: true, hasTouch: true })).newPage(), t0 = Date.now(), at = (s) => console.log(`  ${((Date.now() - t0) / 1000).toFixed(0)} s: ${s}`);
await page.addInitScript(() => localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true })));
await page.goto(pathToFileURL(path.resolve(file)).href);
const start = async (free) => {
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen') && window.__game.inAttract, null, wait);
  if (free) await page.getByRole('radio', { name: /Free Drive/ }).click(); else await page.locator('.mode-cell.pursuit > [role="radio"]').click();
  await page.getByRole('button', { name: /^Start (run|pursuit|driv(e|ing)|free drive)$/i }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, wait); await page.evaluate(() => window.__game.skipIntro?.());
};
const tab = () => page.evaluate(() => { return document.querySelector('.hud-msg').dataset.kind === 'swat' && /^SWAT/.test(document.querySelector('.hud-msg-text').textContent); });
let fail = 1;
try {
  await start(false); at('a Pursuit');
  await page.evaluate(() => {
    const g = window.__game, X = g.chase, p = g.net.mains.find((m) => m.label === 'CA-91 East'); let s = 13750; while (X.wall.fit(p, s, g.net)) s += 25;
    for (const k of Object.keys(X.rules)) X.rules[k] = k === 'swat'; g.placeCar(p, s - 130, 0, 60); g.traffic.clear(); X.reset({ seed: 3, heat: 5, top: X.top, mass: 1480 }); Object.assign(g.pur, { t: 60, heat: 5, bust: 0, spawnT: 99 });
    X.wall.put(X.wall.list[0], p, s, 0, 130).seen = true;
  });
  await page.waitForFunction(() => window.__game.over, null, wait); const up = await tab(), why = (await page.locator('.result h2').first().textContent()).trim(); at(`over: ${why}, the band ${up ? 'up' : 'not up'}`);
  await page.locator('.result').getByRole('button', { name: 'Main menu' }).click(); await start(true); await page.waitForTimeout(3000); at('a Free Drive');
  const left = await tab(); if (shot) await page.screenshot({ path: shot, type: 'jpeg', quality: 80 });
  fail = up && !left ? 0 : 1; console.log(`${fail ? 'FAIL' : 'PASS'} the SWAT band is ${up ? 'up' : 'NOT up'} as the run ends (${why}) and ${left ? 'STILL THERE' : 'gone'} in the next Free Drive`);
} catch (e) { console.log('FAIL', e.message.slice(0, 600)); if (shot) await page.screenshot({ path: shot, type: 'jpeg', quality: 80 }); }
await browser.close(); process.exit(fail);
