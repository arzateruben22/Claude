// node tests/anaheim-overlap-budget.mjs <frozen/top-speed-ultra.html>
// Change presets with both the street tiles and the freeway loaded.
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { gpuMemInit } from './gpu-mem.mjs';
import { launch, close, frames } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const outbound = process.argv.includes('--outbound');
const file = process.argv[2] ?? 'dist/top-speed-ultra.html';
try {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra',
      v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', handling: 0.35 }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(900000);
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(pathToFileURL(file).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  page.on('load', () => errors.push('Unexpected reload'));
  // Go through React so the showroom actually unmounts. Calling Game.start
  // directly leaves its menu and still requests active during the drive.
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'));
  await page.evaluate(outbound => {
    const g=window.__game, r=g.net.paths[124];
    g.setPaused(true);
    if (outbound) {
      const ramp=g.net.paths[472], a=ramp.at(44,0);
      g.traffic.reseed(7); g.enterCity(ramp.at(0,0));
      const q=g.city.graph.locate(a.x,a.z,a.h);
      g.placeCar(q.path,q.s,0,0);
      g.updateDeparture(); g.stream(500);
      return;
    }
    g.placeCar(r,r.end-55,0,0);
    g.traffic.reseed(7); g.traffic.fill(g.view());
    for (let i=0;i<5;++i) g.stream(500);
  },outbound);
  async function snapshot(quality, settings) {
    if (settings) {
      await page.evaluate(s => {
        window.__game.setPaused(true);
        window.__gpuMem.resetPeak();
        window.__updateSettings(s);
      }, settings);
    }
    await page.waitForFunction(q => window.__game.settings.quality === q && !document.querySelector('.loadbar'), quality);
    await page.evaluate(() => { window.__game.stream(500); window.__game.setPaused(false); });
    await frames(page, 4);
    const snap = await page.evaluate(outbound => {
      const g = window.__game;
      const overlap=outbound ? g.departure : g.approach;
      return { ...window.__gpuMem.snap(16), quality: g.settings.quality, style: g.settings.style,
        joined: overlap?.visible, tiles: overlap?.city.active.size,
        menu: !!document.querySelector('.overlay.menu'), cars: overlap?.cars.length, ratio: g.renderer.getPixelRatio() };
    },outbound);
    console.log(JSON.stringify(snap));
    assert.deepEqual([snap.joined,snap.tiles],[true,25]);
    assert.equal(snap.quality, quality);
    assert.equal(snap.style, quality === 'ultra' ? 'standard' : 'retro');
    assert.equal(snap.menu, false);
    assert.equal(snap.lost, 0);
    assert(snap.cars > 0);
    return snap;
  }
  const low = await snapshot('low');
  assert(low.peak <= 350, 'Initial GPU allocation exceeded 350 MB');
  {
    const ultra = await snapshot('ultra', { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true, look: 'hd' });
    const back = await snapshot('low', { quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra' });
    assert.deepEqual(errors, []);
    assert(Math.max(ultra.peak, back.peak) <= 350, 'GPU allocation peak exceeded 350 MB');
    assert(back.total <= low.total + 12, 'Recovered Low more than 12 MB above baseline');
  }
  console.log('PASS Anaheim overlap, preset switch and recovery');
} finally {
  await close();
}
