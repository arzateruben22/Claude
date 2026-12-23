// Diamond Boulevard invisible-wall probe (2026-12-21): helpers. Run from top-speed-ultra/, e.g.
//   node tests/_lot-probe/drive.mjs dist/top-speed-ultra.html [shot-prefix] [run,run]
//   node tests/_lot-probe/frames.mjs dist/top-speed-ultra.html control/bugs/diamond-wall-2026-12-21/after
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
export async function open(html, viewport={width:390,height:844}) {
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(1200000);
  const errors=[]; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality:'low',style:'retro', adaptive: false, qualityChosen: true,
      start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality:'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  });
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  await page.evaluate(async()=>{ await window.__game.warmIdle(); });
  return {browser,page,errors};
}
