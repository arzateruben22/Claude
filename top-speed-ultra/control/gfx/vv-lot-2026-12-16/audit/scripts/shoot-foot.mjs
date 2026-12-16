// V&V lot audit (2026-12-16): the lot on foot, JPEG frames with their costs. Built on tests/vv-lot-shoot.mjs's
// cameras (lot, third, overhead, car) plus four of this audit's own (door, edge, street, strip).
//   node shoot-foot.mjs --html=<sportsbar.html> --out=<dir> --size=phone|wide --q=low,hd,ultra
//        [--views=lot,third,...] [--times=day,sunset,night] [--sunset=16.5] [--golden]
// phone: 393 x 852, DPR 2, touch (pointer: coarse, as an iPhone); wide: 1440 x 810, DPR 1, no touch.
// Every frame: <view>-<q>-<time>-<size>.jpg (quality 86) and a row in costs-<size>.json (frame calls/tris from
// stats().pass, the parked cars' and the lot's own rows from breakdown(), the lot's people, the clock).
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('html', '/home/user/vvlot-start/sportsbar.html'));
const OUT = path.resolve(arg('out', '.'));
const SIZE = arg('size', 'phone');
const QS = arg('q', 'low,hd,ultra').split(',');
const VIEWS = arg('views', 'lot,third,overhead,door,edge,end,street,strip,car').split(',');
const TIMES = arg('times', 'day,sunset,night').split(',');
let SUNSET = +arg('sunset', '0');
mkdirSync(OUT, { recursive: true });

// cameras [x, y, z, tx, ty, tz] in game metres
const CAMS = {
  // tests/vv-lot-shoot.mjs LOT_CAM: north of the back door, eye height, west-south-west along the accessible row
  lot: [-6610.5, 1.7, -9359.5, -6627.0, 1.5, -9373.5],
  // tests/vv-lot-shoot.mjs OVER_CAM
  overhead: [-6606.0, 58.0, -9343.0, -6632.0, 0.0, -9384.0],
  // in the aisle between rows 2 and 3, looking north at the back door and the bar's lot-facing walls
  door: [-6609.0, 1.65, -9376.0, -6617.0, 1.9, -9352.5],
  // in the south aisle (rows 0/1), east end, looking west down the lot to where it ends (the cut at -6640, the bed)
  edge: [-6605.5, 1.65, -9395.0, -6650.0, 1.2, -9392.0],
  // the middle of the lot looking east to Claudina Way (the street edge, the hedge, the drives)
  street: [-6634.0, 1.65, -9376.0, -6598.0, 1.2, -9384.0],
  // in the south aisle looking south at the strip mall's storefronts (the backdrop)
  strip: [-6622.0, 1.65, -9392.5, -6628.0, 2.6, -9410.0],
  // at the lot's west end, looking at where it stops: the cut at x -6640 (the planted bed, its kerb and hedge) and
  // the strip's inner corner behind
  end: [-6628.0, 1.65, -9395.5, -6652.0, 0.9, -9386.0],
};
const THIRD = [-6605.6, -9364.2, 200, -12];
const DAYS = { day: ['Sun', 12.5], sunset: ['Sun', null], night: ['Sat', 21] };
// which times each view is shot at (purposeful frame counts on a shared machine)
const WHEN = { lot: ['day', 'sunset', 'night'], third: ['day', 'night'], overhead: ['day', 'night'], door: ['day', 'night'],
  edge: ['day', 'sunset', 'night'], street: ['day', 'night'], strip: ['day', 'sunset', 'night'], car: ['day', 'night'], end: ['day', 'night'] };

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const JS = path.join(OUT, `costs-${SIZE}.json`);
const log = existsSync(JS) ? JSON.parse(readFileSync(JS, 'utf8')) : { page: PAGE, size: SIZE, rows: [] };
const ctxOpts = SIZE === 'wide' ? { viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 }
  : { viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
for (const q of QS) {
  const t0 = Date.now();
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage(); page.setDefaultTimeout(2400000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(PAGE).href + `?quality=${q === 'hd' ? 'high' : q}&day=Sun&hour=12.5&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 2400000, polling: 500 });
  const err = await page.evaluate(() => window.__onfootError || null); if (err) throw new Error(err);
  await page.evaluate((qq) => { window.__onfoot.setQuality(qq); document.getElementById('hud')?.setAttribute('hidden', ''); }, q);
  console.log(`${q} ${SIZE} booted in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const frames = async (n = 2) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 2400000, polling: 200 }); };
  const settle = async () => { await frames(3); await page.waitForFunction(() => !window.__onfoot.lotFolk || window.__onfoot.lotFolk().ready, null, { timeout: 2400000, polling: 300 }); await frames(3); };
  if (!SUNSET && TIMES.includes('sunset')) {
    // the golden-hour search (control/gfx/vv-pass4/scripts/shoot.mjs): the hour with the most golden warmth before dark
    let best = -1;
    for (let h = 15.75; h <= 17.25; h += 0.125) {
      const g = await page.evaluate((hh) => { const o = window.__onfoot; o.setClock('Sun', hh); return { g: o.lookInfo().gold, n: o.clock().night }; }, h);
      if (g.g > best && g.n < 0.5) { best = g.g; SUNSET = h; }
    }
    console.log('sunset (golden search)', SUNSET, best);
    log.sunset = SUNSET;
  }
  const measure = () => page.evaluate(() => {
    const o = window.__onfoot, b = o.breakdown(), parked = { calls: 0, tris: 0 };
    for (const [k, v] of Object.entries(b.groups)) if (k.startsWith('parked')) { parked.calls += v.calls; parked.tris += v.tris; }
    const s = o.stats(), lf = o.lotFolk(), c = o.clock();
    const lotRows = b.rows.filter((r) => /^(lot-|venue-markings|venue-concrete|venue-steel|out-|street|strip|bed|hedge|plant|tree|palm)/.test(r.name)).slice(0, 14).map((r) => ({ name: r.name, calls: r.calls, tris: r.tris }));
    return { frame: { calls: s.pass.calls, tris: s.pass.tris }, parked, groups: b.groups, lotRows, top: b.rows.slice(0, 10).map((r) => ({ name: r.name, group: r.group, calls: r.calls, tris: r.tris })),
      parkedCount: s.parkedCars, folk: lf.folk.length, folkBuilt: lf.folk.filter((f) => f.built).length, clock: c.label, night: c.night, open: c.open, crowd: c.level, quality: s.quality, pixelRatio: s.pixelRatio };
  });
  for (const v of VIEWS) for (const t of WHEN[v].filter((x) => TIMES.includes(x))) {
    const [day, hour] = DAYS[t], h = hour ?? SUNSET;
    const t1 = Date.now();
    if (v === 'third') {
      await page.evaluate(({ a, day, h }) => { const o = window.__onfoot; o.camera(null); o.setClock(day, h); o.view('third'); o.go(a[0], a[1]); o.look(a[2], a[3]); o.sim(0.2); }, { a: THIRD, day, h });
    } else if (v === 'car') {
      await page.evaluate(({ day, h }) => {
        const o = window.__onfoot; o.setClock(day, h); o.view('third');
        const f = o.frame(), cs = o.parkedColliders().map((c) => ({ x: c.ax + f.O[0], z: c.az + f.O[1], c })).sort((a, b) => Math.hypot(a.x + 6616, a.z + 9369) - Math.hypot(b.x + 6616, b.z + 9369));
        const k = cs[0]; o.camera([k.x + 2.6, 1.3, k.z + 4.3, k.x, 0.7, k.z]);
      }, { day, h });
    } else {
      await page.evaluate(({ c, day, h }) => { const o = window.__onfoot; o.view('first'); o.setClock(day, h); o.camera(c); }, { c: CAMS[v], day, h });
    }
    await settle();
    const file = `${v}-${q}-${t}-${SIZE}.jpg`;
    await page.screenshot({ path: path.join(OUT, file), type: 'jpeg', quality: 86, timeout: 1200000 });
    const m = await measure();
    log.rows = log.rows.filter((r) => r.file !== file);
    log.rows.push({ file, view: v, q, time: t, hour: h, day, size: SIZE, secs: +((Date.now() - t1) / 1000).toFixed(1), ...m, errors: errors.slice() });
    writeFileSync(JS, JSON.stringify(log, null, 1));
    console.log(`  ${file} ${((Date.now() - t1) / 1000).toFixed(0)} s  frame ${m.frame.calls}/${m.frame.tris}  parked ${m.parked.calls}/${m.parked.tris} (${m.parkedCount})  folk ${m.folkBuilt}/${m.folk}  ${m.clock}`);
  }
  await ctx.close();
}
await browser.close();
console.log('done');
