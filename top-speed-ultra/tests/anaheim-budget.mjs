// node tests/anaheim-budget.mjs <frozen/top-speed-ultra.html>
// Find the heaviest sampled Anaheim tile window, then switch presets there.
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { gpuMemInit } from './gpu-mem.mjs';
import { launch, close, frames } from '../control/gfx/freeway-pass4/scripts/lib.mjs';

const file = process.argv[2] ?? 'dist/top-speed-ultra.html';
const bundle = await build({
  stdin: { contents: `export {District} from './src/game/anaheim/District';
    export {TILE} from './src/game/anaheim/StreetGraph';`, resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) {
    b.onLoad({filter:/drive\.json$/}, async ({path}) => ({ contents: await readFile(path,'utf8'), loader:'text' }));
  } }],
});
const { District, TILE } = await import('data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].text).toString('base64'));
function busiest() {
  const city = new District(), cells = new Map();
  for (const [id, link] of city.graph.links.entries()) {
    const path = link.path();
    for (let s = 2; s < path.len - 1; s += 5) {
      const { x, z } = path.at(s, path.laneCenter(0));
      const i = Math.floor(x / TILE), j = Math.floor(z / TILE), key = i + 1000 * j;
      const margin = Math.min(x - i*TILE, TILE*(i+1) - x, z - j*TILE, TILE*(j+1) - z, path.len - s, s);
      if (!cells.has(key) || cells.get(key).margin < margin) {
        cells.set(key, { x, z, i, j, id, label: path.label, margin, s });
      }
    }
  }
  for (const cell of cells.values()) {
    city.stream(cell.x, cell.z, 25);
    cell.bytes = 0;
    for (const mesh of city.group.children) {
      for (const a of Object.values(mesh.geometry.attributes)) cell.bytes += a.array.byteLength;
      cell.bytes += mesh.geometry.index?.array.byteLength ?? 0;
    }
  }
  city.dispose();
  const peak = Array.from(cells.values()).sort((a,b) => b.bytes - a.bytes)[0];
  console.log('Tile windows', cells.size, peak);
  assert(peak.bytes < 12 * 1024 * 1024);
  return peak;
}
const hot = busiest();
try {
  const browser = await launch();
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  await ctx.addInitScript(gpuMemInit);
  await ctx.addInitScript(() => {
    localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra',
      v: 6, start: 'Anaheim: Harbor Blvd', adaptive: false, density: 'light', time: location.hash === '#night' ? 'night' : 'day', weather: 'clear', handling: 0.35 }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  });
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(900000);
  page.on('pageerror', e => errors.push(String(e)));
  // (--night, neon pass 2: the same measurement after dark, when the wet street's mirror and the lights are on)
  await page.goto(pathToFileURL(file).href + (process.argv.includes('--night') ? '#night' : ''));
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  page.on('load', () => errors.push('Unexpected reload'));
  // Go through React so the showroom actually unmounts. Calling Game.start
  // directly leaves its menu and still requests active during the drive.
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'));
  await page.evaluate(p => {
    const g = window.__game;
    if (!g.inAnaheim) throw Error('Did not start in Anaheim');
    g.traffic.cars.length = 0;
    g.placeCar(g.city.graph.links[p.id].path(), p.s, 0, 0);
    g.stream(25);
    // We just discarded every car from the previous 25 tiles. A local
    // seeding interval is 0.85 s and may have begun just before placement.
    // Step a complete interval before measuring, even on a fast renderer.
    g.fastForward(1);
  }, hot);
  async function snapshot(quality, settings) {
    if (settings) {
      await page.evaluate(s => {
        window.__game.setPaused(true);
        window.__gpuMem.resetPeak();
        window.__updateSettings(s);
      }, settings);
    }
    await page.waitForFunction(q => window.__game.settings.quality === q && !document.querySelector('.loadbar'), quality);
    await page.evaluate(() => window.__game.setPaused(false));
    await frames(page, 4);
    const snap = await page.evaluate(tile => {
      const g = window.__game;
      return { ...window.__gpuMem.snap(), quality: g.settings.quality, style: g.settings.style,
        i: Math.floor(g.phys.x/tile), j: Math.floor(g.phys.z/tile), tiles: g.city.active.size,
        menu: !!document.querySelector('.overlay.menu'), cars: g.traffic.cars.length, ratio: g.renderer.getPixelRatio() };
    }, TILE);
    console.log(JSON.stringify(snap));
    assert.deepEqual([snap.i, snap.j, snap.tiles], [hot.i, hot.j, 25]);
    assert.equal(snap.quality, quality);
    assert.equal(snap.style, quality === 'ultra' ? 'standard' : 'retro');
    assert.equal(snap.menu, false);
    assert.equal(snap.lost, 0);
    assert(snap.cars > 0);
    return snap;
  }
  const low = await snapshot('low');
  assert(low.peak <= 350, 'Initial GPU allocation exceeded 350 MB');
  for (let i = 0; i < 2; ++i) {
    const ultra = await snapshot('ultra', { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true, look: 'hd' });
    const back = await snapshot('low', { quality: 'low', style: 'retro', qualityChosen: true, look: 'ultra' });
    assert.deepEqual(errors, []);
    assert(Math.max(ultra.peak, back.peak) <= 350, 'GPU allocation peak exceeded 350 MB');
    assert(back.total <= low.total + 12, 'Recovered Low more than 12 MB above baseline');
  }
  console.log('PASS Anaheim preset switch and recovery');
} finally {
  await close();
}
