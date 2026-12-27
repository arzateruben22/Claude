// node control/pace-2026-12-27/scripts/pics.mjs <label> <game.html> <out dir>: a real Pursuit from the menu, 393x739, Retro on Low, the Hypercar Founder Edition; each heat 8 mph over its floor
// then 30 under it (the warning), and the opening of a heat's rise
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { mkdirSync } from 'node:fs'; import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [label, file, dir] = process.argv.slice(2), out = resolve(dir);  mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: 393, height: 739 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, density: 'light', time: 'sunset', weather: 'clear', master: 0, music: 0, pursuitMusic: 0 })); localStorage.setItem('tsu.ownerCar', 'oc-hyper'); localStorage.setItem('tsu.founderReveal', '1'); });
const page = await ctx.newPage(); page.setDefaultTimeout(240000); const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
await page.goto(pathToFileURL(resolve(file)).href + '#owner');
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.overlay.loading-screen'));
await page.locator('.mode-cell.pursuit > [role="radio"]').click(); await page.waitForTimeout(500);
await page.screenshot({ path: `${out}/${label}-menu.jpg`, type: 'jpeg', quality: 82 });
await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 300 });
await page.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.setPaused(true); g.endRun = () => {}; });
const shot = async (name, heat, over, secs) => {
  const r = await page.evaluate(async ([heat, over, secs]) => {
    const g = window.__game, M = 2.236936, A = g.api, m = g.findMain('I-405 North'); g.over = false; g.floorRule = true;
    const v = (A.FLOOR_MPH[heat] + over) / M; g.placeCar(m, m.len * 0.3, 1, v); g.apLane = 1; g.traffic.fill?.(g.view());
    for (const c of g.traffic.cars) if (c.path === g.path && !c.cop && Math.abs(c.d - g.phys.d) < 3 && Math.abs(c.s - g.phys.s) < 420) c.s += 900;
    Object.assign(g.pur, { t: 60, heat, bust: 0, spawnT: 0, warnT: 0, under: 0, free: 0 }); g.chase.setHeat(heat); Object.assign(g.chase.bar, { bar: heat + 0.4, since: 30 }); g.chase.t = 60;
    g.fastForward(secs, {}, v); g.phys.vx = v; g.sendHud(); g.hudT = 0; g.draw?.();
    await new Promise((q) => requestAnimationFrame(() => requestAnimationFrame(q)));
    return { heat: g.chase.heat, mph: +(g.phys.vx * M).toFixed(0), floor: g.floorState, bust: g.pur.bust, dom: document.querySelector('.hud-floor')?.textContent, rail: document.querySelector('.hud-heat em')?.textContent, over: g.over };
  }, [heat, over, secs]);
  // one real frame, held still again, so the picture is the game's own
  await page.evaluate(() => { const g = window.__game; g.setPaused(false); }); await page.waitForTimeout(700); await page.evaluate(() => window.__game.setPaused(true)); await page.evaluate(() => { document.querySelectorAll('.overlay').forEach((e) => { e.style.display = 'none'; }); });
  await page.screenshot({ path: `${out}/${label}-${name}.jpg`, type: 'jpeg', quality: 82 }); console.log(label, name, JSON.stringify(r));
};
await shot('h1', 1, 8, 2); await shot('h3', 3, 8, 2); await shot('h5', 5, 10, 2); await shot('h3-slow', 3, -30, 4.2);
console.log('errors', errs); await b.close();
