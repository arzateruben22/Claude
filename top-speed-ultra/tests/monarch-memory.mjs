// node tests/monarch-memory.mjs [dist/artifact.html]
// The OC Monarch leaves nothing behind (findings.md, "memory before and after"): the graphics memory's own counts (geometries,
// textures, programs) after five rounds of fitting it and taking it off, and after five visits to the lot with it on (Park, Get
// out, Drive on), against the counts after the first of each. (The first round makes what is kept on purpose: materials' maps
// shared by every car, programs.) The owner's test build alone.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/artifact.html', car = 'vela-e';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), errors = [];
page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript(({ car }) => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
}, { car });
const raf = (n) => page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
const count = () => page.evaluate(() => { const i = window.__game.renderer.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length }; });
async function park() {
  await page.evaluate(async () => {
    const g = window.__game;
    await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1;
    g.placeCar(g.city.graph.links[880].path(), 58, 1, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear();
    for (let i = 0; i < 80 && g.phys.vx > 1.9; i++) g.fastForward(.02, { brake: 1 });
    g.input.clear();
  });
  await page.waitForSelector('.venue-prompt:not(.street-prompt)'); await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
  await page.waitForSelector('.venue-park .getout'); await page.waitForFunction(() => window.__onfoot, null, { polling: 1000 }); await raf(30);
}
const getOut = () => page.evaluate(() => document.querySelector('.venue-park .getout').click());
try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  assert.equal(await page.evaluate(() => window.__game.carId), car);
  await page.evaluate(() => { window.__game.traffic.cars.length = 0; });
  const fit = async (id) => { await page.evaluate((id) => { const g = window.__game; g.tryBody(id); g.setPaused(true); }, id); await raf(3); await page.evaluate(() => window.__game.setPaused(false)); await raf(6);   // (2026-12-28: a body with hands of its own waits for a pause since the hands are each person's own: Game.armsDue)
    await page.waitForTimeout(300); await raf(4); };
  const round = async () => { await fit('oc_monarch'); assert.equal(await page.evaluate(() => window.__game.car.shell?.group.name), 'oc_monarch'); await fit(''); assert.equal(await page.evaluate(() => window.__game.car.shell), null); };
  // (the street streams in round the car as it stands: only what the body itself brings may differ, so two rounds settle it)
  await round(); await round(); const a = await count(); for (let i = 0; i < 5; i++) await round(); const b = await count();
  console.log('fitted and taken off five times:', JSON.stringify(a), '->', JSON.stringify(b));
  await fit('oc_monarch');
  const visit = async () => {
    await park(); await getOut(); await page.waitForFunction(() => window.__game.venue()?.phase === 'foot'); await raf(20);
    await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
    await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot && !window.__game.crossing); await raf(12); return count();
  };
  const seen = []; for (let i = 0; i < 6; i++) { seen.push(await visit()); console.log(`visit ${i + 1}:`, JSON.stringify(seen[i])); }
  assert.ok(b.geometries <= a.geometries && b.textures <= a.textures && b.programs <= a.programs, 'fitting it leaks');
  const c = seen[0], d = seen[5]; assert.ok(d.geometries - c.geometries <= 4 && d.textures - c.textures <= 2, 'getting out leaks');
  assert.deepEqual(errors, []); console.log('PASS monarch-memory');
} finally { await browser.close(); }
