// The venue passport off the walking HUD on a phone (owner, 2026-12-09: "Fix ... the passport logo / banner";
// owner-refs/images/vv-legs-passport-2026-12-09/phone-back-door-legs-passport.png): the driving game on a 390x844 page,
// Free Drive, parked at Vega & Vinnie's and at Lot 57, Get out; on foot, a shot as you arrive, one in third person with a
// thumb on the walk stick (its ring and knob up, at the lower left where a thumb lands) and the boxes of
// the venue HUD's buttons. Writes tests/out/vv-passport/<tag>-<venue>-<shot>.png and <tag>.json.
//   npm run build && node tests/vv-passport.mjs --tag=after [--game=<dist/top-speed-ultra.html>]
import { venueBrowser } from './venue-browser.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const TAG = arg('tag', 'after'), GAME = arg('game', path.join(ROOT, 'dist', 'top-speed-ultra.html')), OUT = path.join(ROOT, 'tests', 'out', 'vv-passport');
mkdirSync(OUT, { recursive: true });
const browser = await venueBrowser();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); }, { quality: 'low', style: 'standard', v: 6, adaptive: false, density: 'moderate', time: 'day', weather: 'clear', hudStyle: 'modern' });
const page = await ctx.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(GAME).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 900000, polling: 500 });
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
await page.evaluate(() => window.__game.skipIntro?.());
const out = { tag: TAG, venues: {} };
// the pill's and the venue HUD's boxes, and what is on top at each button's centre
const boxes = () => page.evaluate(() => {
  const r = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); return b.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' ? [b.x, b.y, b.width, b.height].map(Math.round) : null; };
  const host = document.getElementById('onfoot-host'), o = { pill: r(document.querySelector('[data-passport-pill]')), stick: r(host?.querySelector('#stick')), knob: r(host?.querySelector('#knob')) };
  for (const id of ['tl', 'tonight', 'car', 'needs', 'menu', 'viewBtn', 'chatBtn', 'act']) o[id] = r(host?.querySelector('#' + id));
  return o;
});
// a thumb on the walk stick: down at (x, y), then pushed up 50 px (the ring and knob show where the thumb landed)
const thumb = (type, x, y) => page.evaluate(([type, x, y]) => { const t = type === 'pointerdown' ? document.elementFromPoint(x, y) : window; t.dispatchEvent(new PointerEvent(type, { pointerId: 9, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true })); return type === 'pointerdown' ? (t.id || t.tagName) : null; }, [type, x, y]);
for (const [name, index] of [['vv', 1], ['lot57', 0]]) {
  await page.evaluate(async index => {
    const g = window.__game;
    if (!g.progress.hasAccess('stoppage')) g.progress.s.access.push('stoppage');
    await g.start('free', 'Anaheim: ' + g.venues[index], null, { explicitStart: true });
    if (!g.inAnaheim || !g.arriveVenue() || g.venue()?.name !== g.venues[index]) throw Error('Expected Park in the venue lot');
  }, index);
  await page.waitForSelector('.venue-park .getout', { timeout: 300000 });
  await page.waitForTimeout(1200);
  await page.tap('.venue-park .getout');
  await page.waitForFunction(() => window.__game.venue()?.phase === 'foot' && window.__onfoot?.ready && document.querySelector('[data-passport-row]'), null, { timeout: 900000, polling: 500 });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT, `${TAG}-${name}-arrive.png`) });
  await page.evaluate(() => window.__onfoot.view('third'));
  await page.waitForTimeout(1500);
  // where the owner's thumb was in the shot: about (75, 740) on a 390x844 page
  const on = await thumb('pointerdown', 80, 740); await thumb('pointermove', 80, 715); await thumb('pointermove', 80, 690);
  await page.waitForTimeout(700);
  const b = await boxes();
  if (b.pill) throw Error(name + ': passport should be in the sheet, away from the stick');
  await page.screenshot({ path: path.join(OUT, `${TAG}-${name}-thumb.png`) });
  await thumb('pointerup', 80, 690);
  out.venues[name] = { thumbDownOn: on, boxes: b };
  console.log(name, JSON.stringify(out.venues[name]));
  await page.tap('#onfoot-host #car');
  await page.waitForFunction(() => window.__onfoot.pos().moving || window.__onfoot.actions().includes('Drive'));
  await page.evaluate(() => window.__onfoot.sim(90, true, true));
  await page.locator('#onfoot-host #act.on').filter({ hasText: /^Drive$/ }).tap();
  await page.waitForFunction(() => !window.__game.venue() && !window.__onfoot, null, { timeout: 300000, polling: 500 });
  await page.waitForTimeout(1500);
}
out.errors = errors;
writeFileSync(path.join(OUT, `${TAG}.json`), JSON.stringify(out, null, 1));
await browser.close();
console.log(errors.length ? 'errors: ' + errors.join(' | ') : 'no page errors');
