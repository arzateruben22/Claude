// The lot's parked fill and the lot's people through a day and a week (bar page, Low): clock().share, parked count, lot folk.
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1 });
page.setDefaultTimeout(900000);
await page.goto(pathToFileURL(process.argv[2]).href + '?quality=low&day=Sun&hour=12.5&hint=0');
await page.waitForFunction(() => window.__onfoot?.ready, null, { polling: 500 });
for (const [d, h] of [['Sun', 12.5], ['Sun', 16.375], ['Fri', 19], ['Fri', 21], ['Sat', 13], ['Sat', 19], ['Sat', 21], ['Sat', 23], ['Tue', 12.5]]) {
  const r = await page.evaluate(([d, h]) => { const o = window.__onfoot; o.setClock(d, h); const c = o.clock(), s = o.stats(), lf = o.lotFolk(); return { label: c.label, share: c.share, level: c.level, open: c.open, parked: s.parkedCars, folk: lf.folk.length, kinds: lf.folk.map((f) => f.kind).join(','), guests: s.live ?? s.guests ?? null }; }, [d, h]);
  console.log(JSON.stringify(r));
}
const after = await page.evaluate(() => { const o = window.__onfoot; o.setClock('Sat', 21); o.sim(30); const c = o.clock(); return { after30s: c.label, share: c.share, parked: o.stats().parkedCars }; });
console.log(JSON.stringify(after));
await browser.close();
