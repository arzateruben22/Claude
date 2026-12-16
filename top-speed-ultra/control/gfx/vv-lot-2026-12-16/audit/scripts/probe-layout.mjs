// Dump the bar page's lot layout (stalls, lot ring, doors, your car, poles) at Low, for choosing cameras.
// node probe-layout.mjs <sportsbar.html> <out.json>
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [page_, out] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
const page = await ctx.newPage(); page.setDefaultTimeout(900000);
const t0 = Date.now();
await page.goto(pathToFileURL(page_).href + '?quality=low&day=Sun&hour=12.5&hint=0');
await page.waitForFunction(() => window.__onfoot?.ready || window.__onfootError, null, { timeout: 900000, polling: 500 });
console.log('boot s', (Date.now() - t0) / 1000);
const d = await page.evaluate(() => {
  const o = window.__onfoot, L = o.layout(), f = o.frame();
  const cols = o.parkedColliders().map((c) => ({ x: +(c.ax + f.O[0]).toFixed(2), z: +(c.az + f.O[1]).toFixed(2), c: c.c, s: c.s }));
  return { frame: { O: f.O, A: f.A, B: f.B }, lot: L.lot, stalls: L.stalls, building: L.building, aisle416: L.aisle416.line, doors: o.doors(), yourCar: o.yourCar(), parked: cols, lotFolk: o.lotFolk(), trees: L.trees, front: { planters: L.front.planters } };
});
writeFileSync(out, JSON.stringify(d, null, 1));
await browser.close();
