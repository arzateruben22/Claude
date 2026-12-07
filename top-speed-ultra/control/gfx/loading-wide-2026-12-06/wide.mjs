// The loading screen while the graphics check runs, at several window shapes; a shot at the first progress at or past
// each mark, and whether any column on the right edge is black (the owner's band).
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
const require = createRequire('/home/user/Claude/top-speed-ultra/');
const { chromium } = require('playwright');
const [dir, tag] = process.argv.slice(2);
const OUT = path.dirname(new URL(import.meta.url).pathname);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const sizes = [['desk', 970, 880, false], ['phone', 393, 852, true], ['ipad', 820, 1180, true]];
try {
  for (const [name, w, h, mob] of sizes) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
    const page = await ctx.newPage(); page.setDefaultTimeout(900000);
    await page.goto(pathToFileURL(path.join(dir, 'top-speed-ultra.html')).href + '?bench=1' + (mob ? '&device=phone' : ''));
    for (const mark of [60, 90]) {
      const ok = await page.waitForFunction((m) => +document.querySelector('.loading-screen')?.dataset.progress >= m, mark, { timeout: 900000, polling: 100 }).then(() => true, () => false);
      if (!ok) { console.log(tag, name, mark, 'never reached'); continue; }
      const pct = await page.evaluate(() => document.querySelector('.loading-screen')?.dataset.progress);
      const file = path.join(OUT, `${tag}-${name}-${mark}.png`);
      const buf = await page.screenshot({ path: file });
      // the map's right edge in screen space: where the picture ends after the slide
      const edge = await page.evaluate(() => { const im = document.querySelector('.ls-art image'); const r = im?.getBoundingClientRect(); return r ? Math.round(r.right) : null; });
      console.log(tag, name, `${w}x${h}`, 'at', pct + '%', 'picture right edge', edge, 'window', w, edge !== null && edge < w ? `BLACK BAND ${w - edge}px` : 'covered');
    }
    await ctx.close();
  }
} finally { await browser.close(); }
