// Parked at a venue, the walk is built ahead (Game.stageVenue). Change the graphics before Get out and that walk is
// thrown away and built again at the new setting; leave them alone and the one built ahead is the one you step into.
// Either way: one walk on the page, no page error, and Drive ends back in the parked car.
//   node tests/getout-settings.mjs [game.html]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const file = pathToFileURL(resolve(process.argv[2] ?? process.env.GAME_HTML ?? 'dist/top-speed-ultra.html')).href;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
try {
  for (const venue of ['lot57', 'stoppage']) for (const change of [false, true]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), errors = [];
    page.setDefaultTimeout(300000); page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear' }));
      localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
    });
    await page.goto(file); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    // (the direct link's own way in, stopped at the parked car: getOut is held until the walk ahead is built)
    await page.evaluate((id) => { const g = window.__game, go = g.getOut.bind(g); g.getOut = async () => { g.getOut = go; return false; }; void g.jumpToVenue(id); }, venue);
    await page.waitForFunction(() => window.__game.venueState?.phase === 'parked' && window.__game.staged);
    await page.evaluate(async () => { const g = window.__game, st = g.staged; await st.mounted; window.__ahead = st.host; });
    if (change) { await page.evaluate(() => window.__updateSettings({ quality: 'high', style: 'standard' })); await page.waitForFunction(() => window.__game.settings.quality === 'high' && !window.__game.switching); }
    await page.evaluate(() => void window.__game.getOut());
    await page.waitForFunction(() => window.__game.venueState?.phase === 'foot' && window.__onfoot?.ready);
    const r = await page.evaluate(() => { const hosts = document.querySelectorAll('#onfoot-host'); return { hosts: hosts.length, same: hosts[0] === window.__ahead, aheadOnPage: window.__ahead.isConnected, quality: window.__onfoot.stats().quality, staged: !!window.__game.staged }; });
    assert.deepEqual(r, { hosts: 1, same: !change, aheadOnPage: !change, quality: change ? 'hd' : 'low', staged: false }, `${venue} change ${change}`);
    await page.locator('#onfoot-host button:visible', { hasText: /^Drive$/ }).first().evaluate((b) => b.click());
    await page.waitForFunction(() => { const g = window.__game; return !g.onFoot && !g.crossing && !document.getElementById('onfoot-host'); });
    assert.equal(await page.evaluate(() => Math.abs(window.__game.phys.vx) < 0.1), true, 'the car rolled'); assert.deepEqual(errors, []);
    console.log('PASS', venue, change ? 'Low to High while parked: built again at HD' : 'unchanged: the walk built ahead is used', JSON.stringify(r)); await page.close();
  }
} finally { await browser.close(); }
