// (control/arm-2026-12-27/scripts/film.mjs with the view from behind and the step's own light values in the JSON)
// node control/step-haze-2026-12-27/scripts/film.mjs --html=dist/top-speed-ultra.html --out=<dir> --tag=mine [--car=oc-hyper] [--who=chad|luna|none]
//   [--venue=lot57|stoppage] [--every=6] [--w=393 --h=739] [--quality=low|high|ultra] [--dpr=1] [--reduced] [--vespera] [--night] [--chase] [--png] [--out-only]
// The real game under tests/film-lib.mjs's clock: parked at the venue, Get out, then Drive on, a picture every `every` frames (6 = 0.1 s)
// and a JSON of the eye and both arms in every frame. Put them on one sheet with sheet.py. (Run from top-speed-ultra/.)
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { FILM } from '../../../tests/film-lib.mjs';
const arg = (k, d) => process.argv.find((a) => a.startsWith('--' + k + '='))?.split('=')[1] ?? d, flag = (k) => process.argv.includes('--' + k);
const html = arg('html', 'dist/top-speed-ultra.html'), out = arg('out', '/tmp/arm-film');
const car = arg('car', flag('vespera') ? 'rossini-corsa' : 'oc-hyper'), who = arg('who', 'chad'), venue = arg('venue', 'lot57'), tag = arg('tag', 'mine'), every = +arg('every', 6), quality = arg('quality', 'low');
const W = +arg('w', 393), H = +arg('h', 739), dpr = +arg('dpr', 1);
const SPOT = { lot57: [880, 58, 1], stoppage: [745, 152, 1] }[venue];
mkdirSync(out, { recursive: true });
const name = `${tag}-${car}-${who}-${venue}${quality === 'low' ? '' : '-' + quality}${flag('reduced') ? '-reduced' : ''}${flag('vespera') ? '-vespera' : ''}${flag('night') ? '-night' : ''}${flag('chase') ? '-chase' : ''}${W > H ? '-land' : ''}`;
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, reducedMotion: flag('reduced') ? 'reduce' : 'no-preference' });
page.setDefaultTimeout(900000);
page.on('pageerror', (e) => console.log('  page error:', e.message));
await page.addInitScript(FILM);
await page.addInitScript(({ car, who, quality }) => {
  const style = quality === 'low' ? 'retro' : 'standard';
  if (who === 'luna') localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['luna'], equipped: {} }));
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality, style, adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'moderate', time: 'day', weather: 'clear', ...(who ? { character: who, packTest: true, presentation: who === 'chad' ? 'm' : 'f' } : {}) }));
  localStorage.setItem('tsu.ownerCar', car);
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
}, { car, who, quality });
if (flag('vespera')) await page.addInitScript((car) => {
  localStorage.setItem('oc.ultra.sandbox.v1', JSON.stringify({ version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } }));
  localStorage.setItem('tsu.profile', JSON.stringify({ v: 1, vehicles: ['rossini-gt', car], car }));
}, car);
if (flag('night')) await page.addInitScript(() => { const s = JSON.parse(localStorage.getItem('tsu.settings')); s.time = 'night'; localStorage.setItem('tsu.settings', JSON.stringify(s)); });
const t0 = Date.now(), say = (s) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), s);
await page.goto(pathToFileURL(resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000 });
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 900000 });
say('driving');
await page.evaluate(async ({ link, s, lane }) => {
  const g = window.__game;
  await g.warmIdle(); g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[link].path(), s, lane, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear(); g.stream(300);
  for (let i = 0; i < 60 && g.phys.vx > 1.95; i++) g.fastForward(.02, { brake: .5 });
  g.input.clear();
}, { link: SPOT[0], s: SPOT[1], lane: SPOT[2] });
await page.waitForSelector('.venue-prompt:not(.street-prompt)');
await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
await page.waitForSelector('.venue-park .getout');
await page.waitForFunction(() => window.__onfoot && window.__game.staged?.cross.ready, null, { polling: 500 });
await page.evaluate(async () => { for (let i = 0; i < 40; i++) await new Promise(requestAnimationFrame); });
if (flag('chase')) await page.evaluate(async () => { const g = window.__game; g.setCam('chase'); g.camBlend = 1; for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); });
say('parked, the walk staged');
await page.evaluate(() => {
  window.__read = () => {
    const g = window.__game, c = g.crossing, root = g.car.root, a = g.car.arms, inv = root.matrixWorld.clone().invert(), V = root.position.constructor, o = { side: document.getElementById('app')?.style.display === 'none' || g.foot?.shown ? 'w' : 'd', p: c ? +c.progress.toFixed(3) : null, door: c ? +c.door.toFixed(2) : null };
    const eye = new V().copy(g.camera.position).applyMatrix4(inv); o.eye = eye.toArray().map((v) => +v.toFixed(3)); o.fov = +g.camera.fov.toFixed(1);
    const f = new V(0, 0, -1).applyQuaternion(g.camera.quaternion).transformDirection(inv); o.yaw = +(Math.atan2(-f.x, -f.z) * 57.3).toFixed(1); o.pit = +(Math.asin(f.y) * 57.3).toFixed(1);
    o.k = c ? [c.adapt, c.glare, c.sky].map((v) => +v.toFixed(3)) : null; o.vis = a.group.visible; a.group.updateWorldMatrix(true, true);
    const at = (n) => a.group.getObjectByName(n).getWorldPosition(new V()).applyMatrix4(inv);
    for (const s of [0, 1]) { const S = at('upper' + s), E = at('fore' + s), W = a.sunPoints[s * 3 + 1].clone().applyMatrix4(a.group.matrixWorld).applyMatrix4(inv); o[s ? 'L' : 'R'] = { S: S.toArray().map((v) => +v.toFixed(3)), E: E.toArray().map((v) => +v.toFixed(3)), W: W.toArray().map((v) => +v.toFixed(3)), u: +S.distanceTo(E).toFixed(4), f: +E.distanceTo(W).toFixed(4), eyeS: +S.distanceTo(eye).toFixed(3) }; }
    return o;
  };
});
const log = { out: [], back: [] };
const shoot = (part, i, more = '') => page.screenshot(flag('png') ? { path: `${out}/${name}-${part}-${String(i).padStart(3, '0')}${more}.png` } : { path: `${out}/${name}-${part}-${String(i).padStart(3, '0')}${more}.jpg`, type: 'jpeg', quality: 86 });
async function film(part, click, done) {
  let was = null;
  await page.evaluate(() => window.__film.start());
  await click();
  for (let i = 0; i <= 200; i++) {
    const r = await page.evaluate(() => { try { return { ...window.__read(), phase: window.__game.venue()?.phase ?? null }; } catch (e) { return { err: String(e) }; } });
    log[part].push({ i, ...r });
    const over = r.p != null && r.p > 0.545, swapped = was !== null && r.p != null && over !== was; if (r.p != null) was = over;
    if (swapped) await shoot(part, i, '-swap');   // (the first picture of the other scene; the one before it is always kept)
    if (i % every === 0 || (r.p != null && Math.abs(r.p - 0.54) < 0.06)) { await page.screenshot(flag('png') ? { path: `${out}/${name}-${part}-${String(i).padStart(3, '0')}.png` } : { path: `${out}/${name}-${part}-${String(i).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 86 }); }
    if (done(r)) break;
    await page.evaluate(() => window.__film.step(1000 / 60));
  }
  await page.evaluate(() => window.__film.stop());
}
await film('out', () => page.evaluate(() => document.querySelector('.venue-park .getout').click()), (r) => r.phase === 'foot');
say('out');
if (flag('out-only')) { writeFileSync(`${out}/${name}.json`, JSON.stringify(log)); await browser.close(); process.exit(0); }
await page.evaluate(async () => { for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame); });
await page.waitForFunction(() => window.__onfoot.actions().includes('Drive'), null, { polling: 250 });
await film('back', () => page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap().catch(() => page.evaluate(() => document.querySelector('#onfoot-host #act.on').click())), ((n) => (r) => r.phase === null && ++n > 40)(0));
say('back');
writeFileSync(`${out}/${name}.json`, JSON.stringify(log));
await browser.close();
