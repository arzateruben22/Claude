// node tests/door-card.mjs [dist/top-speed-ultra.html] [--car=rossini-gt]
// The driver's door card on foot at Vega & Vinnie's through graphics changes (2026-12-23): Get out on Low, then HD, Low,
// Ultra, Low, HD. The parked car is built again each time and the cockpit's own door card, lent once a visit, is hung on
// it again. After each change:
//   - on HD and Ultra every part of the card wears the cockpit's own material; on Low (the Retro look's toon twin of it)
//     no part with a grain texture shows the grain (it used to keep Low's flat look for the rest of the visit);
//   - every material made for the car that went (lot.ts userData.own and stepPaints: the step's paint copies, Low's plain
//     card) has been let go, and none that is shared with the drive or the next car (each switch kept a few).
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const car = process.argv.find((a) => a.startsWith('--car='))?.slice(6) ?? 'rossini-gt';
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) || process.env.GAME_HTML || 'dist/top-speed-ultra.html';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((car) => {
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear' }));
    localStorage.setItem('tsu.ownerCar', car);
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
  }, car);
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  await page.evaluate(async () => {
    const g = window.__game; await g.warmIdle(); g.traffic.reseed(7);
    g.placeCar(g.city.graph.links[745].path(), 152, 1, 1.5); g.stream(300); g.input.clear();
  });
  await page.locator('.venue-prompt:not(.street-prompt) .vp-key').click();
  await page.waitForFunction(() => window.__onfoot);
  await page.locator('.venue-park .getout').click();
  await page.waitForFunction(() => window.__onfootError || window.__game.venue()?.phase === 'foot');
  assert.equal(await page.evaluate(() => window.__onfootError ?? null), null);
  const look = (to) => page.evaluate(async (to) => {
    const o = window.__onfoot, gone = new Set();
    // (what lot.ts made for this car alone, and what it only borrows: the drive's own, listed with it in userData.materials)
    const mine = (g) => new Set([...(g.userData.own ?? []), ...(g.userData.stepPaints ?? [])]);
    let made = [], lent = [];
    if (to) {
      const g = o.yourCarGroup(), own = mine(g); made = [...own];
      lent = [...new Set([...Object.values(g.userData.materials), ...g.getObjectByName('door-card').children.map((m) => m.userData.lent)])].filter((m) => m && !own.has(m));
      for (const m of [...made, ...lent]) m.addEventListener('dispose', () => gone.add(m));
      o.setQuality(to); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    }
    const grain = (m) => m.userData.lent?.map && !(m.userData.lent.metalness >= 0.5);
    const g = o.yourCarGroup(), card = g.getObjectByName('door-card').children;
    return { to: to ?? 'low', parts: card.length, flat: card.filter((m) => m.material.isMeshToonMaterial).length, grainy: card.filter((m) => grain(m) && m.material.map).length, stock: card.filter((m) => m.material === m.userData.lent).length, grain: card.filter(grain).length,
      made: made.length, kept: made.filter((m) => !gone.has(m)).length, lent: lent.length, lost: lent.filter((m) => gone.has(m)).length };
  }, to);
  for (const to of [null, 'hd', 'low', 'ultra', 'low', 'hd']) {
    const r = await look(to); console.log(JSON.stringify(r));
    assert(r.parts > 0, 'the card hangs on the door');
    if (r.to === 'low') assert(r.flat > 0 && r.grainy === 0, 'low: the plain card');
    else assert(r.stock === r.parts && r.flat === 0, `${r.to}: ${r.stock} of ${r.parts} parts in the cockpit's own materials`);
    assert.equal(r.kept, 0, `${r.to}: ${r.kept} of ${r.made} materials of the car that went were kept`);
    assert.equal(r.lost, 0, `${r.to}: ${r.lost} shared materials were let go`);
  }
  assert.deepEqual(errors, []);
  console.log('PASS door-card', car);
} finally { await browser.close(); }
