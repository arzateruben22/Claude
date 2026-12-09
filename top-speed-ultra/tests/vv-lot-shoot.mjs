// Vega & Vinnie's lot proof frames (owner, 2026-12-08 ~7:50 PM PT: "Render the outside cars too and make them look
// more hd and crisp and reduce the parking lot size by 30%"; ref owner-refs/images/vv-lot-hd-2026-12-08/
// lot-cars-blocky-phone.png). Drives a sportsbar build in headless Chromium (SwiftShader) through window.__onfoot and
// writes into tests/out/vv-lot/:
//   lot-<q>-<tag>.png          standing in the lot outside the back door, Sun 12:30, looking at the row of cars with
//                              the accessible stalls and the strip mall behind (the owner's framing; 393 x 852, DPR 2)
//   overhead-<q>-<tag>.png     the lot from above, Sun 12:30 (1280 x 720)
//   night-<q>-<tag>.png        the lot view at Sat 21:00 (393 x 852, DPR 2)
//   car-<q>-<tag>.png          one parked car close up, Sun 12:30 (1280 x 720)
//   front-/rear-<q>-<tag>.png  (2026-12-09) that car's nose and tail, 3.6 m out and 1.5 m off its centre line (1280 x 720)
//   third-<q>-<tag>.png        (2026-12-09) you in the third-person view in the aisle beside a parked car, Sun 12:30,
//                              the row of cars ahead (the owner's lot-mycar-button.png framing; the HUD hidden)
//   lot-shoot-<tag>.json       per view: the parked cars' draw calls and triangles (breakdown()'s parked-* rows),
//                              the whole frame's, the stall count and the parked count
//
//   node tests/vv-lot-shoot.mjs --tag=before --html=/path/to/old/sportsbar.html     (default dist/sportsbar/sportsbar.html)
//   node tests/vv-lot-shoot.mjs --tag=after --q=low,hd --only=lot,overhead,night,car
//   node tests/vv-lot-shoot.mjs --out=vv-lot2 --w=390 --h=844 --only=lot,third,night,overhead,car   (another folder and
//                              the phone views' size)
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('html', path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html')));
const OUT = path.join(ROOT, 'tests', 'out', arg('out', 'vv-lot'));
const TAG = arg('tag', 'after'), QS = arg('q', 'low,hd').split(','), ONLY = arg('only', 'lot,overhead,night,car').split(','), W = +arg('w', 393), H = +arg('h', 852);
const EXE = ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));
mkdirSync(OUT, { recursive: true });

// the owner's framing, in game metres [x, y, z, tx, ty, tz]: out in the lot north of the back door, at eye height,
// looking west-north-west along the row with the accessible stalls, the strip mall behind
const LOT_CAM = [-6610.5, 1.7, -9359.5, -6627.0, 1.5, -9373.5];
// the lot from above: high over the building's east end, looking north-west over the whole courtyard
const THIRD = [-6605.6, -9364.2, 200, -12];
const OVER_CAM = [-6606.0, 58.0, -9343.0, -6632.0, 0.0, -9384.0];

const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const JS = path.join(OUT, `lot-shoot-${TAG}.json`);
// (a run of some views keeps the other views' rows from an earlier run with the same tag)
const log = { tag: TAG, page: PAGE, when: new Date().toISOString(), views: existsSync(JS) ? JSON.parse(readFileSync(JS, 'utf8')).views.filter((v) => !(QS.includes(v.q) && ONLY.includes(v.name))) : [] };
for (const q of QS) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); page.setDefaultTimeout(2400000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(PAGE).href + `?quality=${q === 'hd' ? 'high' : q}&day=Sun&hour=12.5&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 2400000, polling: 500 });
  await page.evaluate((qq) => { window.__onfoot.setQuality(qq); document.getElementById('hud')?.setAttribute('hidden', ''); }, q);
  const frames = async (n = 2) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 2400000, polling: 200 }); };
  const settle = async () => { await frames(3); await page.waitForFunction(() => !window.__onfoot.lotFolk || window.__onfoot.lotFolk().ready, null, { timeout: 2400000, polling: 300 }); await frames(3); };
  const measure = () => page.evaluate(() => {
    const o = window.__onfoot, b = o.breakdown(), parked = { calls: 0, tris: 0 };
    for (const [k, v] of Object.entries(b.groups)) if (k.startsWith('parked')) { parked.calls += v.calls; parked.tris += v.tris; }
    const s = o.stats(), lay = o.layout(), pl = o.parkedList();
    return { parked, frame: { calls: s.pass.calls, tris: s.pass.tris }, stalls: lay.stalls.length, parkedCount: pl.count, vis: o.vis().parked };
  });
  const shoot = async (name, file, setup, size) => {
    if (!ONLY.includes(name)) return;
    if (size) await page.setViewportSize({ width: size[0], height: size[1] });
    await page.evaluate(setup.fn, setup.arg ?? null);
    await settle();
    const p = path.join(OUT, file);
    await page.screenshot({ path: p, timeout: 900000 });
    const m = await measure();
    log.views.push({ q, name, file: p, ...m });
    console.log(`  ${file}  parked ${m.parked.calls} calls ${m.parked.tris} tris; frame ${m.frame.calls} calls ${m.frame.tris} tris; ${m.stalls} stalls, ${m.parkedCount} parked; ${JSON.stringify(m.vis)}`);
    writeFileSync(JS, JSON.stringify(log, null, 1));
  };
  // (fixed cameras: camera(p) holds the view; the state is outside, so the outside car budget applies)
  await shoot('lot', `lot-${q}-${TAG}.png`, { fn: (c) => { const o = window.__onfoot; o.setClock('Sun', 12.5); o.camera(c); }, arg: LOT_CAM }, [W, H]);
  await shoot('night', `night-${q}-${TAG}.png`, { fn: (c) => { const o = window.__onfoot; o.setClock('Sat', 21); o.camera(c); }, arg: LOT_CAM }, [W, H]);
  // (2026-12-09, the owner's lot-mycar-button.png) you, in the third-person view, standing in the aisle beside a parked
  // car at midday, looking down the lane with the row of cars ahead on the left (the game's own camera, not a fixed one)
  await shoot('third', `third-${q}-${TAG}.png`, { fn: (a) => {
    const o = window.__onfoot; o.camera(null); o.setClock('Sun', 12.5); o.view('third');
    o.go(a[0], a[1]); o.look(a[2], a[3]); o.sim(0.2);
  }, arg: THIRD }, [W, H]);
  // (a fixed camera high over the building's east end, so the whole courtyard lot and its west end are in the frame)
  await shoot('overhead', `overhead-${q}-${TAG}.png`, { fn: (c) => { const o = window.__onfoot; o.setClock('Sun', 12.5); o.camera(c); }, arg: OVER_CAM }, [1280, 720]);
  // the car nearest a point in the row with the accessible stalls, from 3.2 m off its front quarter
  await shoot('car', `car-${q}-${TAG}.png`, { fn: () => {
    const o = window.__onfoot; o.setClock('Sun', 12.5); o.view('third');
    const f = o.frame(), cs = o.parkedColliders().map((c) => ({ x: c.ax + f.O[0], z: c.az + f.O[1], c })).sort((a, b) => Math.hypot(a.x + 6616, a.z + 9369) - Math.hypot(b.x + 6616, b.z + 9369));
    const k = cs[0];
    o.camera([k.x + 2.6, 1.3, k.z + 4.3, k.x, 0.7, k.z]);
  } }, [1280, 720]);
  // (2026-12-09, grilles and bumpers) the same car's nose and tail, from 3.6 m ahead of / behind it and 1.5 m off its
  // centre line, at 1.15 m (its own heading from the collider: the cars face -z in their frame)
  for (const [name, s] of [['front', 1], ['rear', -1]]) {
    await shoot(name, `${name}-${q}-${TAG}.png`, { fn: (sg) => {
      const o = window.__onfoot; o.setClock('Sun', 12.5); o.view('third');
      const f = o.frame(), cs = o.parkedColliders().map((c) => ({ x: c.ax + f.O[0], z: c.az + f.O[1], c })).sort((a, b) => Math.hypot(a.x + 6616, a.z + 9369) - Math.hypot(b.x + 6616, b.z + 9369));
      const k = cs[0], fx = -k.c.s * sg, fz = -k.c.c * sg, sx = -fz, sz = fx;
      o.camera([k.x + fx * 3.6 + sx * 1.5, 1.15, k.z + fz * 3.6 + sz * 1.5, k.x + fx * 1.6, 0.55, k.z + fz * 1.6]);
    }, arg: s }, [1280, 720]);
  }
  log.views.filter((v) => v.q === q && ONLY.includes(v.name)).forEach((v) => { v.errors = errors.slice(); });
  await ctx.close();
}
writeFileSync(JS, JSON.stringify(log, null, 1));
await browser.close();
console.log('done');
