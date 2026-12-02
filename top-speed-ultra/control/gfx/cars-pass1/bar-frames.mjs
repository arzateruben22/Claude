// Your car in its stall at Vega & Vinnie's on a phone (390 x 844, DPR 2), from a build of the bar page: the on-foot pair
// of cars pass 1 (the Rovente parked as a Rossini GT).
//   node control/gfx/cars-pass1/bar-frames.mjs <sportsbar.html> <outDir> [--car=rossini-scarlatta] [--quality=low] [--tag=x]
// The page as the game opens it after a drive (?car=<id>, the game's Game.ts mountVenue options), the bar's 'stall' pose
// (third person by your car's door), then a camera from the lot looking at your car, at 13:00 and at 21:00 on a
// Saturday. Prints your car as built (yourCarTris: triangles, meshes, the car id it was built as) and the frame's numbers.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir] = pos;
if (!html || !outDir) { console.error('usage: node bar-frames.mjs <sportsbar.html> <outDir> [--car=] [--quality=] [--tag=]'); process.exit(2); }
const car = opt('car', 'rossini-scarlatta'), quality = opt('quality', 'low'), tag = opt('tag', '');
mkdirSync(outDir, { recursive: true });
const name = (n) => path.join(outDir, `${n}${tag ? '-' + tag : ''}.png`);
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage(); page.setDefaultTimeout(900000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.resolve(html)).href + `?quality=${quality}&car=${car}&hint=0`);
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 900000, polling: 500 });
const frames = async (n) => { const f0 = await page.evaluate(() => window.__onfoot.frames); await page.waitForFunction((k) => window.__onfoot.frames >= k, f0 + n, { timeout: 900000, polling: 200 }); };
const report = { car, quality, boot: await page.evaluate(() => window.__onfootError ?? null) };
report.yourCar = await page.evaluate(() => window.__onfoot.yourCarTris());
await page.evaluate(() => window.__onfoot.pose('stall'));
for (const hour of [13, 21]) {
  await page.evaluate((h) => window.__onfoot.setClock('Sat', h), hour);
  await frames(4);
  const n = `bar-stall-${car}-${quality}-${hour}h`;
  await page.screenshot({ path: name(n), timeout: 900000 });
  report[n] = await page.evaluate(() => { const s = window.__onfoot.stats(); return { calls: s.calls, tris: s.triangles }; });
}
report.errors = errors;
await browser.close();
writeFileSync(path.join(outDir, `bar-frames${tag ? '-' + tag : ''}.json`), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
