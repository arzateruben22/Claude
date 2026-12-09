// The bar-and-people graphics pass's frames: Vega & Vinnie's standalone page on a phone (390 x 844), by stop, with
// the frame's draw calls and triangles. One browser at a time.
// Usage: node shots.mjs --page=<sportsbar.html> --out=<dir> --tag=<name> [--q=low] [--clock=day|night|day,night]
//        [--stops=all|<names, comma>] [--dpr=1]
// Stops are the phone tour's 13 (the session scratchpad's vv/tour.mjs) plus top-down and the lot, and the people's
// close-ups (self-*, guest-*).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const require = createRequire(ROOT + '/');
const { chromium } = require('playwright');
const A = Object.fromEntries(process.argv.slice(2).map((s) => { const m = s.match(/^--([^=]+)=?(.*)$/); return m ? [m[1], m[2]] : [s, '']; }));
const PAGE = path.resolve(A.page), OUT = path.resolve(A.out ?? '.'), TAG = A.tag ?? 'x', Q = A.q ?? 'low', DPR = Number(A.dpr ?? 1);
const CLOCKS = (A.clock ?? 'day,night').split(',');
mkdirSync(OUT, { recursive: true });
const fd = (d, s) => [d * -0.932 + s * 0.362, d * 0.362 + s * 0.932];
// [name, stand at (u, v), look at (u, v), pitch degrees, view]
const TOUR = [
  ['01-front-across-aisle', fd(13, 8.95), fd(0, 8.95), 6, 'first'],
  ['02-front-door-close', fd(4.2, 8.95), fd(0, 8.95), 4, 'first'],
  ['03-front-corner-walk', fd(2.2, 19.5), fd(1.5, 6), 0, 'first'],
  ['04-inside-entry', [5.2, 8.2], [30, 6], -2, 'first'],
  ['05-bar-counter', [20, 11.2], [20, 15.5], 2, 'first'],
  ['06-pool', [13.2, 2.9], [13.2, 7.5], -12, 'first'],
  ['07-darts', [10.1, 11.9], [10.1, 15.7], 4, 'first'],
  ['08-hightops-tv-wall', [24, 6.6], [35.8, 4.75], 4, 'first'],
  ['09-booths', [26, 3.6], [26, 0.8], -10, 'first'],
  ['10-restrooms-kitchen', [28.5, 9.6], [30.5, 12.5], 2, 'first'],
  ['11-patio-door', [18.9, 2.6], [18.9, -3], -4, 'first'],
  ['12-patio', [21.5, -3.2], [4, -3.2], -3, 'first'],
  ['13-inside-third', [17, 9.5], [30, 6], 0, 'third'],
  ['15-lot-cars', fd(3, 12), fd(20, 12), -3, 'first'],
];
const ALL = [...TOUR.map((s) => s[0]), '14-top-down', 'self-back', 'self-front', 'self-hands', 'guest-near', 'guest-mid'];
const want = !A.stops || A.stops === 'all' ? ALL : A.stops.split(',').map((s) => ALL.find((n) => n === s || n.startsWith(s + '-')) ?? s);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const log = [];
try {
  for (const clockName of CLOCKS) {
    const [day, hour] = clockName === 'day' ? ['Sun', 12.5] : ['Sat', 21];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: DPR });
    const page = await ctx.newPage();
    page.setDefaultTimeout(600000);
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.goto(pathToFileURL(PAGE).href + `?quality=${Q}&day=${day}&hour=${hour}&hint=0`);
    await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 600000, polling: 500 });
    await page.evaluate(() => {
      const o = window.__onfoot, F = o.frame();
      const g = (u, w) => ({ x: F.O[0] + u * F.A[0] + w * F.B[0], z: F.O[1] + u * F.A[1] + w * F.B[1] });
      const setView = (view) => { for (let k = 0; k < 3 && o.pos().view !== view; k++) o.view(view); };
      window.__g = g;
      window.__stop = (pu, pv, tu, tv, pitch, view) => {
        o.camera(null); setView(view);
        const p = g(pu, pv), t = g(tu, tv), at = o.go(p.x, p.z), q = o.pos();
        o.look((Math.atan2(t.x - q.x, t.z - q.z) * 180) / Math.PI, pitch);
        return { at: !!at, indoors: o.pos().indoors };
      };
      // a fixed camera at (u, v, height) looking at (u, v, height)
      window.__cam = (cu, cv, cy, tu, tv, ty) => { const a = g(cu, cv), b = g(tu, tv); return o.camera([a.x, cy, a.z, b.x, ty, b.z]); };
    });
    const frames = async (n) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 600000, polling: 200 }); };
    const snap = async (name, extra = {}) => {
      await frames(6);
      const file = path.join(OUT, `${TAG}-${Q}-${clockName}-${name}.png`);
      await page.screenshot({ path: file });
      const s = await page.evaluate(() => { const s = window.__onfoot.stats(); return { calls: s.frame.calls, tris: s.frame.tris, passCalls: s.pass.calls, passTris: s.pass.tris, state: s.state, view: s.view, avatar: s.avatar }; });
      const row = { clock: clockName, name, file: path.basename(file), ...s, ...extra };
      log.push(row); console.log(JSON.stringify(row));
    };
    for (const [name, p, t, pitch, view] of TOUR) {
      if (!want.includes(name)) continue;
      const r = await page.evaluate(([pu, pv, tu, tv, pitch, view]) => window.__stop(pu, pv, tu, tv, pitch, view), [...p, ...t, pitch, view]);
      await page.waitForTimeout(400);
      await snap(name, r);
    }
    if (want.includes('14-top-down')) {
      await page.evaluate(() => window.__stop(17, 9.5, 30, 6, 0, 'first'));
      await page.evaluate(() => { const o = window.__onfoot; for (let k = 0; k < 3 && o.pos().view !== 'overhead'; k++) o.view('overhead'); });
      await page.waitForTimeout(2500);
      await snap('14-top-down');
      await page.evaluate(() => { const o = window.__onfoot; for (let k = 0; k < 3 && o.pos().view !== 'first'; k++) o.view('first'); });
    }
    // your own character: third person from behind, then a fixed camera in front of you and one close on the hands
    const selfAt = [16, 9.2];
    if (want.includes('self-back')) { await page.evaluate(([u, v]) => window.__stop(u, v, u + 8, v - 2, -6, 'third'), selfAt); await page.waitForTimeout(400); await snap('self-back'); }
    if (want.includes('self-front') || want.includes('self-hands')) {
      await page.evaluate(([u, v]) => { window.__stop(u, v, u + 8, v, 0, 'third'); }, selfAt);
      await page.waitForTimeout(300);
      if (want.includes('self-front')) { await page.evaluate(([u, v]) => window.__cam(u + 1.5, v + 0.3, 1.45, u, v, 1.05), selfAt); await snap('self-front'); }
      if (want.includes('self-hands')) { await page.evaluate(([u, v]) => window.__cam(u + 0.9, v + 0.5, 1.15, u, v, 0.95), selfAt); await snap('self-hands'); }
      await page.evaluate(() => window.__onfoot.camera(null));
    }
    // live guests: the nearest standing guest drawn at LOD 1 from 1.8 m, and a group from 4.5 m (the far-detail LOD 2
    // bodies), the camera on the line from where you stand, at eye height
    for (const [nm, dist, lodWanted] of [['guest-near', 1.8, 1], ['guest-mid', 4.5, 2]]) {
      if (!want.includes(nm)) continue;
      const g = await page.evaluate(() => {
        const o = window.__onfoot; o.camera(null);
        const list = o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live' && n.indoor && n.lod != null && !n.walking && n.draw !== 'card' && n.draw !== 'off');
        list.sort((a, b) => a.dist - b.dist);
        return { me: o.pos(), list: list.slice(0, 20).map((n) => ({ name: n.name, u: n.u, v: n.v, lod: n.lod, draw: n.draw, action: n.action, wear: n.wear })) };
      });
      const pick = g.list.find((n) => n.draw === 'lod' + lodWanted) ?? g.list[0];
      if (!pick) { console.log('no guest for', nm); continue; }
      const du = g.me.u - pick.u, dv = g.me.v - pick.v, k = Math.hypot(du, dv) || 1;
      await page.evaluate(([u, v, d, du, dv]) => window.__cam(u + du * d, v + dv * d, 1.55, u, v, 1.0), [pick.u, pick.v, dist, du / k, dv / k]);
      await snap(nm, { who: pick });
      await page.evaluate(() => window.__onfoot.camera(null));
    }
    console.log('errors', clockName, errors.length, errors.slice(0, 4));
    await ctx.close();
  }
} finally { await browser.close(); }
writeFileSync(path.join(OUT, `${TAG}-${Q}-log.json`), JSON.stringify(log, null, 1));
