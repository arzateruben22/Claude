// node --experimental-strip-types --no-warnings tests/getout-abort.mjs [dist/top-speed-ultra.html] [--car=oc-hyper] [--halo | --monarch]
// The step out of or into the car cut short (review, 2026-12-23): the walking page's graphics context lost on Drive on, and
// a quit half way through Get out. Nobody is left to ease the step's ground stones, its thinned shadow and the dark light
// strips back, so Game.leaveFoot does; before that the stones slid along the road under the car for the rest of the drive.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const monarch = process.argv.includes('--monarch');   // (the OC Monarch on the Vela E: the owner's test build alone, tests/try-on.mjs)
const html = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? (monarch ? 'dist/artifact.html' : 'dist/top-speed-ultra.html');   // (--halo: the OC Halo, owned and worn, on the Vela E or with --car=rossini-gt; a build with its switch on)
const halo = process.argv.includes('--halo'), car = (process.argv.find((a) => a.startsWith('--car=')) ?? (halo || monarch ? '--car=vela-e' : '--car=oc-hyper')).slice(6), body = monarch ? 'oc_monarch' : halo ? 'oc_halo' : '';
const { fresh } = await import('../src/ultra/rules.ts'), { tryOn } = await import('./try-on.mjs'), ledger = halo ? JSON.stringify({ ...fresh(Date.now() - 60000), owned: ['oc_halo'], equipped: { body: 'oc_halo' } }) : '';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }), errors = [];
page.setDefaultTimeout(900000); page.on('pageerror', (e) => errors.push(e.message));
if (monarch) await page.addInitScript(tryOn, body);
await page.addInitScript(({ car, ledger }) => {
  if (ledger) { localStorage.setItem('oc.ultra.sandbox.v1', ledger); localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: [...new Set(['rossini-gt', car])], car })); }
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'day', weather: 'clear' }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
}, { car, ledger });
const raf = (n) => page.evaluate(async (n) => { for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame); }, n);
const look = () => page.evaluate(() => {
  const g = window.__game, stones = [], strips = [];
  g.car.root.traverse((o) => { if (o.name === 'door-ground') stones.push(o.visible); });
  for (const m of [g.car.mats?.led, g.car.mats?.ledTail]) if (m) strips.push(+(m.emissiveIntensity / (m.userData.litAt ?? m.emissiveIntensity)).toFixed(3));
  return { stones, strips, door: g.car.door?.amount ?? null, foot: g.venue()?.phase ?? null, crossing: !!g.crossing };
});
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
// (back: the walking page's half, where a lost context ends the step; out: the driving half, once the stones are down)
const midStep = (back) => page.waitForFunction((back) => { const c = window.__game.crossing; return c?.active && c.returning === back && (back ? !!window.__game.footHost : c.adapt > 0.3); }, back, { polling: 'raf' });
try {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click(); await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  assert.equal(await page.evaluate(() => window.__game.carId), car); if (body) assert.equal(await page.evaluate(() => window.__game.bodyOn(window.__game.driving) + '/' + !!window.__game.car.hover), body + '/true');
  const clean = (at, s) => { console.log(at, JSON.stringify(s)); assert(s.stones.length > 0, 'no ground stones in this car: nothing tested'); assert(!s.stones.includes(true), `${at}: the stones ride on with the car`); assert(s.strips.every((k) => k === 1), `${at}: light strips left dark`); assert.equal(s.crossing, false); };
  // 1. on foot, Drive on, and the walking page's context goes half way back into the car
  await park(); await getOut(); await page.waitForFunction(() => window.__game.venue()?.phase === 'foot'); await raf(20);
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await midStep(true);
  await page.evaluate(() => { window.__game.footHost.dataset.lost = String(performance.now()); });
  await page.waitForFunction(() => !window.__game.crossing); await raf(12);
  clean('context lost on Drive on', await look());
  // 2. a quit half way through Get out
  await park(); await getOut(); await midStep(false);
  await page.evaluate(() => window.__game.leaveVenue()); await raf(12);
  clean('a quit during Get out', await look());
  // a floating body, down for the step, is up again and at its height, wherever the step was cut
  if (body) { await page.waitForFunction(() => window.__game.hoverState()?.up === 1); assert.equal(await page.evaluate(() => window.__game.car.shell.group.name), body); }
  assert.deepEqual(errors, []);
  console.log('PASS getout-abort', car);
} finally { await browser.close(); }
