// V&V lot audit (2026-12-16): the lot from the car. Free Drive on Anaheim's streets, rolling into the V&V court
// ('stoppage') the way tests/anaheim-park.mjs does (link 745, s 152, lane 1), then:
//   approach-{cockpit,chase}   the page as a player sees it (HUD on), rolling into the court
//   m-<view>                    the driving world's lot from the same fixed cameras as the on-foot audit
//                               (shoot-foot.mjs CAMS; photo mode with its frame() pointed at the camera; canvas only)
//   parked                      after the Park tap (the parked screen)
//   foot                        the first on-foot frame after Get out (built ahead: --staged's wait)
//   node drive-lot.mjs <game.html> <outdir> --look=retro|ultra --time=day|night [--size=phone|wide]
// phone: 393 x 852 DPR 2, touch; wide: 1440 x 810 DPR 1. Writes <shot>-<look>-<time>-<size>.jpg and drive-<size>.json.
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [HTML, OUT] = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const LOOK = arg('look', 'retro'), TIME = arg('time', 'day'), SIZE = arg('size', 'phone');
const MATCH = arg('match', 'lot,overhead,street,edge,strip,door,end').split(',').filter(Boolean);
mkdirSync(OUT, { recursive: true });
const CAMS = {
  lot: [-6610.5, 1.7, -9359.5, -6627.0, 1.5, -9373.5],
  overhead: [-6606.0, 58.0, -9343.0, -6632.0, 0.0, -9384.0],
  door: [-6609.0, 1.65, -9376.0, -6617.0, 1.9, -9352.5],
  edge: [-6605.5, 1.65, -9395.0, -6650.0, 1.2, -9392.0],
  street: [-6634.0, 1.65, -9376.0, -6598.0, 1.2, -9384.0],
  strip: [-6622.0, 1.65, -9392.5, -6628.0, 2.6, -9410.0],
  end: [-6628.0, 1.65, -9395.5, -6652.0, 0.9, -9386.0],
};
const settings = LOOK === 'ultra'
  ? { v: 7, quality: 'ultra', style: 'standard', look: 'hd', adaptive: false, qualityChosen: true }
  : { v: 7, quality: 'low', style: 'retro', look: 'ultra', adaptive: false, qualityChosen: true };
Object.assign(settings, { start: 'Anaheim: Harbor Blvd', density: 'moderate', time: TIME, weather: 'clear' });

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctxOpts = SIZE === 'wide' ? { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 }
  : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const ctx = await browser.newContext(ctxOpts);
const page = await ctx.newPage(); page.setDefaultTimeout(1800000);
const errors = []; page.on('pageerror', (e) => errors.push(e.message));
await page.addInitScript((s) => {
  localStorage.setItem('tsu.settings', JSON.stringify(s));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
}, settings);
const JS = path.join(OUT, `drive-${SIZE}.json`);
const log = existsSync(JS) ? JSON.parse(readFileSync(JS, 'utf8')) : { html: HTML, rows: [] };
const tag = `${LOOK}-${TIME}-${SIZE}`;
const row = (shot, extra) => { const file = `${shot}-${tag}.jpg`; log.rows = log.rows.filter((r) => r.file !== file); log.rows.push({ file, shot, look: LOOK, time: TIME, size: SIZE, ...extra }); writeFileSync(JS, JSON.stringify(log, null, 1)); console.log(' ', file, JSON.stringify(extra)); return path.join(OUT, file); };
const frames = (n) => page.evaluate(async (k) => { const g = window.__game, f = g.frames; while (g.frames < f + k) await new Promise(requestAnimationFrame); }, n);
const t0 = Date.now();
await page.goto(pathToFileURL(path.resolve(HTML)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1800000 });
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'), null, { timeout: 1800000 });
console.log(`${tag} in Free Drive after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
// rolling up Claudina toward the court (s 118: the lot 20-55 m ahead on the right), as a player arrives
const rolling = await page.evaluate(async () => {
  const g = window.__game;
  await g.warmIdle();
  g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[745].path(), 118, 1, 8);
  g.stream(300); g.fastForward(.4); g.input.clear(); g.stream(300);
  return { x: g.phys.x, z: g.phys.z, v: g.phys.vx, quality: g.settings.quality, style: g.settings.style, time: g.settings.time };
});
console.log('rolling', JSON.stringify(rolling));
for (const cam of ['cockpit', 'chase']) {
  await page.evaluate((c) => { const g = window.__game; g.setCam(c); g.camBlend = 1; }, cam);
  await frames(3);
  const st = await page.evaluate(() => ({ calls: window.__game.perfCalls, tris: window.__game.perfTris, x: window.__game.phys.x, z: window.__game.phys.z }));
  await page.screenshot({ path: row(`roll-${cam}`, st), type: 'jpeg', quality: 86 });
}
// at the court, where the Park prompt shows (tests/anaheim-park.mjs: link 745, s 152, lane 1)
const placed = await page.evaluate(async () => {
  const g = window.__game;
  g.setCam('cockpit'); g.camBlend = 1; g.traffic.reseed(7);
  g.placeCar(g.city.graph.links[745].path(), 152, 1, 3);
  g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear(); g.stream(300);
  return { x: g.phys.x, z: g.phys.z, psi: g.phys.psi, venue: !!g.localVenue() };
});
console.log('placed', JSON.stringify(placed));
for (const cam of ['cockpit', 'chase']) {
  await page.evaluate((c) => { const g = window.__game; g.setCam(c); g.camBlend = 1; }, cam);
  await frames(3);
  const st = await page.evaluate(() => ({ calls: window.__game.perfCalls, tris: window.__game.perfTris }));
  await page.screenshot({ path: row(`approach-${cam}`, { ...st, placed }), type: 'jpeg', quality: 86 });
}
// the driving world's lot from the on-foot audit's cameras (photo mode, the rig's frame() replaced; canvas only)
await page.evaluate(() => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; g.setPaused(true); if (!g.photoMode(true)) throw Error('no photo rig'); });
for (const m of MATCH) {
  const r = await page.evaluate((c) => {
    const g = window.__game, rig = g.photo, rp = g.car.root.position;
    // the floating origin (scene = game - ORIGIN): from the car's root and its physics position
    const ox = g.phys.x - rp.x, oz = g.phys.z - rp.z;
    // the ground's height plane y = a + b x + c z (StreetGraph paths: base + EAST x + SOUTH z), fitted to Claudina's links
    const P = [];
    for (const i of [745, 748, 746]) { const p = g.city.graph.links[i].path(); for (let s = 0; s <= p.len; s += p.len / 6) { const a = p.at(s, 0); P.push([a.x, a.z, a.y]); } }
    const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
    for (const [x, z, y] of P) { const r = [1, x + 6600, z + 9380]; for (let i = 0; i < 3; i++) { v[i] += r[i] * y; for (let j = 0; j < 3; j++) m[i][j] += r[i] * r[j]; } }
    const det = (A) => A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
    const D = det(m), sol = [0, 1, 2].map((k) => det(m.map((r, i) => r.map((x, j) => (j === k ? v[i] : x)))) / D);
    const gy = (x, z) => sol[0] + sol[1] * (x + 6600) + sol[2] * (z + 9380) - (g.phys.y - rp.y);
    rig.frame = (camera) => { camera.position.set(c[0] - ox, gy(c[0], c[2]) + c[1], c[2] - oz); camera.lookAt(c[3] - ox, gy(c[3], c[5]) + c[4], c[5] - oz); camera.fov = innerHeight > innerWidth ? 78 : 62; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
    g.photoFrame(); const cv = g.photoFrame();
    return { img: cv.toDataURL('image/jpeg', 0.86), calls: g.perfCalls, tris: g.perfTris, w: cv.width, h: cv.height, origin: [+ox.toFixed(3), +oz.toFixed(3)], plane: sol.map((x) => +x.toFixed(6)), ground: +gy(c[0], c[2]).toFixed(3) };
  }, CAMS[m]);
  writeFileSync(row(`m-${m}`, { calls: r.calls, tris: r.tris, w: r.w, h: r.h, origin: r.origin, plane: r.plane, ground: r.ground }), Buffer.from(r.img.split(',')[1], 'base64'));
}
await page.evaluate(() => { const g = window.__game; g.photoMode(false); g.setPaused(false); g.setCam('cockpit'); g.camBlend = 1; });
await frames(2);
// Park (the real button), wait as a player does while the walk builds ahead, then Get out
if (SIZE === 'phone') await page.tap('.venue-prompt'); else await page.click('.venue-prompt');   // the wide context has no touch
await page.waitForSelector('.venue-park .getout');
await page.waitForFunction(() => window.__onfoot, null, { timeout: 1800000 }).then(() => page.waitForTimeout(3000));
await page.screenshot({ path: row('parked', { venue: await page.evaluate(() => window.__game.venue()) }), type: 'jpeg', quality: 86 });
await page.evaluate(() => document.querySelector('.venue-park .getout').click());
await page.waitForFunction(() => window.__onfootError || (window.__game.venue()?.phase === 'foot' && window.__onfoot?.ready), null, { timeout: 1800000 });
await page.waitForSelector('#onfoot-host #loading', { state: 'hidden' });
await page.evaluate(async () => { const o = window.__onfoot, f = o.frames; while (o.frames < f + 4) await new Promise(requestAnimationFrame); });
const foot = await page.evaluate(() => { const o = window.__onfoot, s = o.stats(); return { calls: s.pass.calls, tris: s.pass.tris, quality: s.quality, view: s.view, clock: o.clock().label, pos: o.pos() }; });
await page.screenshot({ path: row('foot', foot), type: 'jpeg', quality: 86 });
log.errors = { ...(log.errors || {}), [tag]: errors.slice() };
writeFileSync(JS, JSON.stringify(log, null, 1));
console.log(`${tag} done in ${((Date.now() - t0) / 1000).toFixed(0)} s; errors ${errors.length}`);
await browser.close();
