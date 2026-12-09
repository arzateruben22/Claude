// (bar-people graphics pass 2) The nearest guests close up in the bar, for a before-and-after pair: the bar's page on a
// phone (390 x 844), the crowd seeded as pass 1's pairs.mjs seeds it (week 43, seed 1, 20 minutes on), every body built,
// and a fixed camera 1.3 m from the nearest standing guest drawn at LOD 1 (from where you stand at the door), at chest
// height and looking at the hands; the scene frozen for the shot. Run it on the build before and the build after.
//   node guestpair.mjs --page=<sportsbar.html> --out=<dir> --tag=<name> [--q=low] [--clock=day|night] [--dpr=2]
//        [--k=0] (the k-th nearest such guest) [--id=<npc id>] (that guest)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../../../..');
const require = createRequire(ROOT + '/');
const { chromium } = require('playwright');
const A = Object.fromEntries(process.argv.slice(2).map((s) => { const m = s.match(/^--([^=]+)=?(.*)$/); return m ? [m[1], m[2]] : [s, '']; }));
const PAGE = path.resolve(A.page), OUT = path.resolve(A.out ?? '.'), TAG = A.tag ?? 'x', Q = A.q ?? 'low', DPR = Number(A.dpr ?? 2), K = Number(A.k ?? 0);
const clockName = A.clock ?? 'night', [day, hour] = clockName === 'day' ? ['Sun', 12.5] : ['Sat', 21];
mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: DPR });
  const page = await ctx.newPage();
  page.setDefaultTimeout(900000);
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(pathToFileURL(PAGE).href + `?quality=${Q}&day=${day}&hour=${hour}&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 900000, polling: 500 });
  await page.addStyleTag({ content: '#caption { display: none !important; }' });
  await page.evaluate(([d, h]) => { const o = window.__onfoot; o.setWeek(43); o.seed(1); o.setClock(d, h); o.fastForward(20); }, [day, hour]);
  // stand at the door looking in (first person), build everyone, then the nearest standing guest at LOD 1
  await page.evaluate(() => {
    const o = window.__onfoot, F = o.frame(), g = (u, w) => ({ x: F.O[0] + u * F.A[0] + w * F.B[0], z: F.O[1] + u * F.A[1] + w * F.B[1] });
    o.camera(null); for (let i = 0; i < 3 && o.pos().view !== 'first'; i++) o.view('first');
    const p = g(5.2, 8.2), t = g(30, 6); o.go(p.x, p.z); const q = o.pos(); o.look((Math.atan2(t.x - q.x, t.z - q.z) * 180) / Math.PI, -2);
    o.buildAll();
  });
  { const f = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f + 3, { timeout: 120000, polling: 200 }).catch(() => {}); }
  // --id=<npc id>: that guest (the same one in both builds' seeded crowds); else the k-th nearest standing at LOD 1
  const pick = await page.evaluate(([k, id]) => {
    const o = window.__onfoot, F = o.frame(), g = (u, w) => ({ x: F.O[0] + u * F.A[0] + w * F.B[0], z: F.O[1] + u * F.A[1] + w * F.B[1] });
    const all = o.npcs().filter((n) => n.kind === 'guest' && n.mode === 'live');
    const list = all.filter((n) => n.indoor && !n.walking && n.draw === 'lod1').sort((a, b) => a.dist - b.dist);
    const n = id ? all.find((x) => x.id === id) : list[k] ?? list[0]; if (!n) return null;
    const me = o.pos(), du = me.u - n.u, dv = me.v - n.v, L = Math.hypot(du, dv) || 1;
    const a = g(n.u + (du / L) * 1.3, n.v + (dv / L) * 1.3), b = g(n.u, n.v);
    o.camera([a.x, 1.25, a.z, b.x, 0.9, b.z]);
    return { name: n.name, id: n.id, u: n.u, v: n.v, wear: n.wear, look: n.look };
  }, [K, Number(A.id ?? 0)]);
  console.log('guest', JSON.stringify(pick));
  const f0 = await page.evaluate(() => window.__onfoot.frames);
  await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + 4, { timeout: 120000, polling: 200 }).catch(() => {});
  await page.evaluate(() => { window.__onfoot.freeze(true); window.__onfoot.render(); });
  const file = path.join(OUT, `${TAG}-${Q}-${clockName}-guest${K}.png`);
  await page.screenshot({ path: file });
  const st = await page.evaluate(() => { const o = window.__onfoot, s = o.stats(), v = o.vis(); return { calls: s.frame.calls, tris: s.frame.tris, people: v.people && { meshes: v.people.meshes, lod1: v.people.lod1 } }; });
  console.log(JSON.stringify({ file: path.basename(file), ...st, errors }));
  await ctx.close();
} finally { await browser.close(); }
