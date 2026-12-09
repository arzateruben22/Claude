// (people pass 3: pass 1's script with close cameras on your own character: 'face', 'neck', 'hand', 'hand-front')
// Before-and-after frames for the bar-and-people graphics pass: Vega & Vinnie's standalone page on a phone (390 x 844,
// deviceScaleFactor 2 by default), the crowd seeded (week 43, seed 1) and every body built, the scene frozen for each
// shot, with the frame's draw calls and triangles. Run it on the build before and the build after a change.
// Usage: node pairs.mjs --page=<sportsbar.html> --out=<dir> --tag=<name> [--q=low] [--clock=day,night] [--shots=a,b]
//        [--dpr=2] [--nocaption=1] (the talk caption hidden, for both frames of a pair)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const require = createRequire(ROOT + '/');
const { chromium } = require('playwright');
const A = Object.fromEntries(process.argv.slice(2).map((s) => { const m = s.match(/^--([^=]+)=?(.*)$/); return m ? [m[1], m[2]] : [s, '']; }));
const PAGE = path.resolve(A.page), OUT = path.resolve(A.out ?? '.'), TAG = A.tag ?? 'x', Q = A.q ?? 'low', DPR = Number(A.dpr ?? 2);
const CLOCKS = (A.clock ?? 'day,night').split(',');
mkdirSync(OUT, { recursive: true });
const fd = (d, s) => [d * -0.932 + s * 0.362, d * 0.362 + s * 0.932];
// [name, kind, stand (u, v), look at (u, v), pitch, view] for 'stop'; [name, 'cam', camera (u, v, y), target (u, v, y)]
const SHOTS = [
  ['entry', 'stop', [5.2, 8.2], [30, 6], -2, 'first'],
  ['pool', 'stop', [13.2, 2.9], [13.2, 7.5], -12, 'first'],
  ['tv-wall', 'stop', [24, 6.6], [35.8, 4.75], 4, 'first'],
  ['third', 'stop', [17, 9.5], [30, 6], 0, 'third'],
  ['self-back', 'stop', [16, 9.2], [24, 7.2], -6, 'third'],
  ['self-close', 'self', [0.95, 0.45, 1.2], [0, 0, 0.95]],
  // (pass 3) close cameras on your character: the face and the open collar from in front, the right hand from beside
  ['face', 'self', [0.62, 0, 1.74], [0, 0, 1.68]],
  ['neck', 'self', [0.75, 0.1, 1.62], [0, 0, 1.5]],
  ['hand', 'self', [0.45, -0.62, 1.02], [0.02, -0.24, 0.86]],
  ['hand-front', 'self', [0.62, -0.18, 0.98], [0.02, -0.24, 0.86]],
  ['lot', 'stop', [6, 42.4], [30, 31.4], -3, 'first'],
  ['patio', 'stop', [21.5, -3.2], [4, -3.2], -3, 'first'],
  ['lot-stall', 'stall'],
  ['top-down', 'overhead'],
];
const want = A.shots ? A.shots.split(',') : SHOTS.map((s) => s[0]);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const log = [];
try {
  for (const clockName of CLOCKS) {
    const [day, hour] = clockName === 'day' ? ['Sun', 12.5] : ['Sat', 21];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: DPR });
    const page = await ctx.newPage();
    page.setDefaultTimeout(900000);
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto(pathToFileURL(PAGE).href + `?quality=${Q}&day=${day}&hour=${hour}&hint=0`);
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 900000, polling: 500 });
    // --nocaption: the talk caption hidden (a guest's line over the subject); for both frames of a pair
    if (A.nocaption) await page.addStyleTag({ content: '#caption { display: none !important; }' });
    console.log('booted', clockName, new Date().toISOString());
    await page.evaluate(([d, h]) => { const o = window.__onfoot; o.setWeek(43); o.seed(1); o.setClock(d, h); o.fastForward(20); }, [day, hour]);
    console.log('fast-forwarded', clockName, new Date().toISOString(), await page.evaluate(() => window.__onfoot.frames));
    await page.evaluate(() => {
      const o = window.__onfoot, F = o.frame();
      const g = (u, w) => ({ x: F.O[0] + u * F.A[0] + w * F.B[0], z: F.O[1] + u * F.A[1] + w * F.B[1] });
      const setView = (view) => { for (let k = 0; k < 3 && o.pos().view !== view; k++) o.view(view); };
      window.__stop = (pu, pv, tu, tv, pitch, view) => {
        o.camera(null); setView(view);
        const p = g(pu, pv), t = g(tu, tv); o.go(p.x, p.z); const q = o.pos();
        o.look((Math.atan2(t.x - q.x, t.z - q.z) * 180) / Math.PI, pitch);
      };
      // a camera beside you: offsets (along your heading, to your left, height) for the camera and the point it looks at
      window.__self = (c, t) => {
        const p = o.pos(), h = p.heading, f = [Math.sin(h), Math.cos(h)], l = [Math.cos(h), -Math.sin(h)];
        const at = (k) => [p.x + f[0] * k[0] + l[0] * k[1], k[2], p.z + f[1] * k[0] + l[1] * k[1]];
        const a = at(c), b = at(t); return o.camera([...a, ...b]);
      };
    });
    const frames = async (n) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 120000, polling: 200 }).catch(async (e) => { console.log('frames stalled at', await page.evaluate(() => window.__onfoot.frames), String(e).slice(0, 120)); }); };
    for (const s of SHOTS) {
      const [name, kind] = s;
      if (!want.includes(name)) continue;
      if (kind === 'stop') await page.evaluate((a) => window.__stop(...a), [...s[2], ...s[3], s[4], s[5]]);
      else if (kind === 'self') { await page.evaluate(() => window.__stop(16, 9.2, 24, 9.2, 0, 'third')); await frames(2); await page.evaluate(([c, t]) => window.__self(c, t), [s[2], s[3]]); }
      else if (kind === 'stall') await page.evaluate(() => { const o = window.__onfoot; o.pose('stall'); const c = window.__onfoot.clock?.(); return c; });
      else if (kind === 'overhead') await page.evaluate(() => { const o = window.__onfoot; o.camera(null); window.__stop(17, 9.5, 30, 6, 0, 'first'); for (let k = 0; k < 3 && o.pos().view !== 'overhead'; k++) o.view('overhead'); });
      if (kind === 'stall') await page.evaluate(([d, h]) => window.__onfoot.setClock(d, h), [day, hour]);
      await page.evaluate(() => window.__onfoot.buildAll());
      await page.waitForTimeout(kind === 'overhead' ? 2500 : 600);
      await frames(4);
      // (frozen, the page draws no frames of its own: render() draws this one, and the screenshot takes it)
      await page.evaluate(() => { window.__onfoot.freeze(true); window.__onfoot.render(); });
      const file = path.join(OUT, `${TAG}-${Q}-${clockName}-${name}.png`);
      await page.screenshot({ path: file });
      const st = await page.evaluate(() => { const o = window.__onfoot, s = o.stats(), v = o.vis(); return { calls: s.frame.calls, tris: s.frame.tris, passCalls: s.pass.calls, passTris: s.pass.tris, state: s.state, view: s.view, avatar: s.avatar && { lod: s.avatar.lod, tris: s.avatar.tris }, people: v.people && { meshes: v.people.meshes, lod1: v.people.lod1, cards: v.people.cards }, parked: v.parked }; });
      await page.evaluate(() => window.__onfoot.freeze(false));
      const row = { clock: clockName, name, file: path.basename(file), ...st };
      log.push(row); console.log(JSON.stringify(row));
      if (kind === 'self' || kind === 'overhead') await page.evaluate(() => { const o = window.__onfoot; o.camera(null); for (let k = 0; k < 3 && o.pos().view !== 'first'; k++) o.view('first'); });
    }
    console.log('errors', clockName, errors.length, errors.slice(0, 4));
    log.push({ clock: clockName, errors });
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(path.join(OUT, `${TAG}-${Q}-log.json`), JSON.stringify(log, null, 1));
