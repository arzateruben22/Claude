// Vega & Vinnie's mirrored storefront proof frames (owner, 2026-12-08 ~9:20 PM PT: "okay just make it the other side
// and the patio to the left"; brief owner-refs/briefs/vv-mirror-front-2026-12-09.md, ref
// owner-refs/images/vv-front-2026-12-08/mirror-it-patio-to-the-left.webp). Drives a sportsbar build in headless
// Chromium (SwiftShader) through window.__onfoot and writes into tests/out/vv-mirror/:
//   front-<q>-<tag>.png      the storefront head-on from the walk, third person (the 'storefront' pose, the owner's
//                            framing), Sat 12:00, 1280 x 720
//   overhead-<q>-<tag>.png   the south side from above (patio, storefront, walk, pylon), Sat 12:00, 1280 x 720
//   inside-<q>-<tag>.png     first person just inside the main door (the 'door' pose), Sat 12:00, 1280 x 720
//
//   node tests/vv-mirror-shoot.mjs --tag=after --q=low,hd [--html=/path/to/sportsbar.html] [--only=front,overhead,inside]
import { chromium } from 'playwright';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const PAGE = path.resolve(arg('html', path.join(ROOT, 'dist', 'sportsbar', 'sportsbar.html')));
const OUT = path.join(ROOT, 'tests', 'out', 'vv-mirror');
const TAG = arg('tag', 'after'), QS = arg('q', 'low,hd').split(','), ONLY = arg('only', 'front,overhead,inside').split(',');
const EXE = ['/opt/pw-browsers/chromium-1194/chrome-linux/chrome', '/opt/pw-browsers/chromium'].find((p) => existsSync(p));
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ executablePath: EXE, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const log = { tag: TAG, page: PAGE, when: new Date().toISOString(), views: [] };
for (const q of QS) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(2400000);
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(pathToFileURL(PAGE).href + `?quality=${q === 'hd' ? 'high' : q}&day=Sat&hour=12&hint=0`);
  await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 2400000, polling: 500 });
  await page.evaluate((qq) => { window.__onfoot.setQuality(qq); }, q);
  const frames = async (n = 2) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 2400000, polling: 200 }); };
  const shoot = async (name, fn) => {
    if (!ONLY.includes(name)) return;
    await page.evaluate(fn);
    await frames(6);
    const file = path.join(OUT, `${name}-${q}-${TAG}.png`);
    await page.screenshot({ path: file, timeout: 900000 });
    const pos = await page.evaluate(() => window.__onfoot.pos());
    log.views.push({ q, name, file, pos });
    console.log(`  ${path.relative(ROOT, file)}  pos ${JSON.stringify(pos)}`);
  };
  // (pose() sets Sat 21:00 itself: the clock goes after it)
  await shoot('front', () => { const o = window.__onfoot; o.camera(null); o.pose('storefront'); o.setClock('Sat', 12); });
  await shoot('overhead', () => {
    const o = window.__onfoot, f = o.frame(), g = (u, v) => [f.O[0] + u * f.A[0] + v * f.B[0], f.O[1] + u * f.A[1] + v * f.B[1]];
    const p = g(15, -24), t = g(15, -2); o.setClock('Sat', 12); o.camera([p[0], 34, p[1], t[0], 0, t[1]]);
  });
  await shoot('inside', () => { const o = window.__onfoot; o.camera(null); o.pose('door'); o.setClock('Sat', 12); });
  log.views.filter((v) => v.q === q).forEach((v) => { v.errors = errors.slice(); });
  await ctx.close();
}
writeFileSync(path.join(OUT, `shoot-${TAG}.json`), JSON.stringify(log, null, 1));
await browser.close();
