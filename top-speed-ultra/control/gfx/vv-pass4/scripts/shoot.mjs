// VV pass 4: phone frames of the bar's standalone page, with each frame's cost.
//   node shoot.mjs --page=<sportsbar.html> --out=<dir> [--presets=low,hd] [--sizes=390x844,844x390]
//        [--times=noon,golden,night] [--places=entrance,bar,tv,pool,patio] [--golden=16.75]
// Phone context for both orientations: DPR 2, isMobile, touch. Saturday, week 43, seed 1. Cameras are S4's (tests/sportsbar-s4.mjs).
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const { chromium } = createRequire('/home/user/Claude/.claude/worktrees/agent-a790fe6ebaae51b4e/top-speed-ultra/')('playwright');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('page', ''));
const OUT = path.resolve(arg('out', '.'));
const PRESETS = arg('presets', 'low,hd').split(',');
const SIZES = arg('sizes', '390x844,844x390').split(',').map((s) => s.split('x').map(Number));
const TIMES = arg('times', 'noon,golden,night').split(',');
const PLACES = arg('places', 'entrance,bar,tv,pool,patio').split(',');
const EXTRA = arg('extra', '');   // a JS snippet run on the page after boot (a test override)
mkdirSync(OUT, { recursive: true });
const T = 3600000;
const CAM = (eu, ev, ey, tu, tv, ty) => `(() => { const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const a = g(${eu}, ${ev}), b = g(${tu}, ${tv}); o.camera([a[0], ${ey}, a[1], b[0], ${ty}, b[1]]); })()`;
const CAMCLEAR = (cands, ey, tu, tv, ty) => `(() => { const o = window.__onfoot, ppl = o.npcs().filter((n) => n.mode === 'live'); let best = null, bestD = -1;
  for (const [eu, ev] of ${JSON.stringify(cands)}) { const dl = Math.hypot(${tu} - eu, ${tv} - ev), du = (${tu} - eu) / dl, dv = (${tv} - ev) / dl; let near = 9;
    for (const n of ppl) { const ru = n.u - eu, rv = n.v - ev, ahead = ru * du + rv * dv, side = Math.abs(ru * dv - rv * du); if (ahead > -0.2 && ahead < 1.8 && side < 0.45 + ahead * 0.45) near = Math.min(near, Math.hypot(ru, rv)); }
    if (near > bestD) { bestD = near; best = [eu, ev]; } if (near === 9) break; }
  const f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]]; o.view('first'); const a = g(best[0], best[1]), b = g(${tu}, ${tv}); o.camera([a[0], ${ey}, a[1], b[0], ${ty}, b[1]]); return best; })()`;
const VIEWS = {};
{ const fd = (d, s2) => [d * -0.932 + s2 * 0.362, d * 0.362 + s2 * 0.932], P = '(innerHeight > innerWidth)';
  const [lu, lv] = fd(7.6, 1.0), [ltu, ltv] = fd(0, 10.5), [pu, pv] = fd(11, -4), [ptu, ptv] = fd(0, 7);
  VIEWS.entrance = CAM(`(${P} ? ${pu} : ${lu})`, `(${P} ? ${pv} : ${lv})`, 1.65, `(${P} ? ${ptu} : ${ltu})`, `(${P} ? ${ptv} : ${ltv})`, `(${P} ? 3.4 : 2.9)`); }
VIEWS.tv = CAMCLEAR([[26.4, 6.6], [25.4, 8.6], [26.4, 4.6], [24.4, 6.6], [24.4, 9.6]], 1.98, 35.7, 4.75, 1.45);
VIEWS.bar = CAMCLEAR([[16.0, 11.4], [15.0, 10.8], [17.0, 10.6]], 1.85, 24.0, 15.4, 0.85);
VIEWS.pool = CAMCLEAR([[13.15, 10.9], [14.4, 10.9], [11.9, 10.9]], 2.15, 12.0, 6.5, 0.55);
VIEWS.patio = CAMCLEAR([[23.4, -2.6], [23.4, -2.2], [23.0, -3.0]], 1.75, 6, -5.6, '(innerHeight > innerWidth ? 0.4 : 0.9)');
VIEWS.door3 = "(() => { const o = window.__onfoot; o.pose('door'); o.view('third'); })()";
// extra cameras for this pass (a third-person view into the room, the lot at your stall)
VIEWS.room3 = "(() => { const o = window.__onfoot; o.pose('tv-east'); o.view('third'); })()";
VIEWS.stall3 = "(() => { const o = window.__onfoot; o.pose('stall'); o.view('third'); })()";
VIEWS.patio3 = "(() => { const o = window.__onfoot; o.pose('patio'); o.view('third'); })()";
for (const [k, v] of Object.entries(JSON.parse(arg('cams', '{}')))) VIEWS[k] = CAM(...v);

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = existsSync(path.join(OUT, 'costs.json')) ? JSON.parse(readFileSync(path.join(OUT, 'costs.json'), 'utf8')) : {};
const H = (page, js) => page.evaluate(js);
const frames = async (page, n = 2) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: T, polling: 200 }); };
let golden = Number(arg('golden', '0'));
for (const q of PRESETS) for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(T);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const t0 = Date.now();
  await page.goto(pathToFileURL(PAGE).href + `?quality=${q}&ultra=1&day=Sat&hour=12&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: T, polling: 500 });
  console.log(`${q} ${size.join('x')} booted in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await H(page, 'window.__onfoot.setWeek(43)'); await H(page, 'window.__onfoot.seed(1)');
  if (EXTRA) await H(page, EXTRA);
  if (!golden && TIMES.includes('golden')) {
    let best = -1;
    for (let h = 15.75; h <= 17.0; h += 0.125) { await H(page, `window.__onfoot.setClock('Sat', ${h})`); const g = (await H(page, 'window.__onfoot.lookInfo()')).gold, c = await H(page, 'window.__onfoot.clock()'); if (g > best && c.night < 0.5) { best = g; golden = h; } }
    console.log('golden hour', golden, best);
  }
  const HOURS = { noon: 12, golden: golden || 16.5, night: 21 };
  for (const t of TIMES) {
    await H(page, `window.__onfoot.setClock('Sat', ${HOURS[t]})`);
    await H(page, 'window.__onfoot.fastForward(1)');
    await H(page, 'window.__onfoot.buildAll()');
    for (const id of PLACES) {
      const t1 = Date.now();
      await H(page, VIEWS[id]);
      await H(page, `window.__onfoot.setClock('Sat', ${HOURS[t]})`);
      await frames(page, 2);
      await H(page, 'window.__onfoot.freeze(true)');
      await H(page, 'window.__onfoot.render()');
      const name = `${q}-${size.join('x')}-${t}-${id}`;
      await page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 900000 });
      const s = await H(page, 'window.__onfoot.stats()');
      const v = await H(page, '(() => { const o = window.__onfoot, v = o.vis(), b = o.peopleBrief(); return { state: v.state, live: b.live, meshes: v.people.meshes }; })()');
      await H(page, 'window.__onfoot.freeze(false)');
      results[name] = { frame: s.frame, pass: s.pass, state: v.state, live: v.live, people: v.meshes, maps: Object.fromEntries(Object.entries(s.maps || {}).map(([k, m]) => [k, [m.calls, m.tris]])) };
      writeFileSync(path.join(OUT, 'costs.json'), JSON.stringify(results, null, 1));
      console.log(`${name}: frame ${s.frame.calls}/${(s.frame.tris / 1000).toFixed(1)}k pass ${s.pass.calls}/${(s.pass.tris / 1000).toFixed(1)}k ${v.state} live ${v.live} (${((Date.now() - t1) / 1000).toFixed(0)} s)`);
    }
  }
  if (errors.length) console.log('ERRORS', errors.slice(0, 5).join(' | '));
  await ctx.close();
}
await browser.close();
