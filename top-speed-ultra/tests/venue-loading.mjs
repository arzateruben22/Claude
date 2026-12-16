// Requires the sports bar on-foot build. Run npx vite build --config src/onfoot/vite.sportsbar.config.ts first.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { venueBrowser } from './venue-browser.mjs';

const source = process.env.BAR_HTML || 'dist/sportsbar/sportsbar.html';
assert.ok(existsSync(source), 'Requires the sports bar on-foot build. Run npx vite build --config src/onfoot/vite.sportsbar.config.ts first.');
const out = process.env.LOADING_OUT || 'tests/out/loading';
mkdirSync(out, { recursive: true });
const browser = await venueBrowser();
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
  // Stop the actual standalone loader between stages, before the scene's first draw.
  await page.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = cb => {
      if (document.querySelector('#bar')?.getAttribute('aria-valuenow') !== '42') return raf(cb);
      window.requestAnimationFrame = raf;
      return 0;
    };
  });
  await page.goto(pathToFileURL(source).href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => document.querySelector('#pct')?.textContent === '42%', null, { polling: 50, timeout: 90000 });
  const size = await page.evaluate(async () => {
    await document.fonts.ready;
    const image = new Image();
    image.src = getComputedStyle(document.querySelector('.vvl-art')).backgroundImage.slice(5, -2);
    await image.decode();
    if (!image.src.startsWith('data:image/webp')) throw Error('Expected an inline WebP');
    return [image.naturalWidth, image.naturalHeight];
  });
  assert.ok(size[0] >= 480 && size[1] >= 690, 'Expected phone artwork at least 480 × 690');
  for (const [width, height] of [[375, 812], [390, 844], [812, 375], [1440, 810]]) {
    await page.setViewportSize({ width, height });
    const bounds = await page.evaluate(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect().toJSON();
      const title = document.createRange();
      title.selectNodeContents(document.querySelector('#loading h1').firstChild);
      return [rect('.vvl-mark'), title.getBoundingClientRect().toJSON(), rect('#bar'), rect('#status'), rect('#pct')];
    });
    const [mark, title, bar, status, pct] = bounds;
    assert.ok(bounds.every(b => b.width > 0 && b.height > 0 && b.left >= 0 && b.right <= width && b.top >= 0 && b.bottom <= height), JSON.stringify(bounds));
    assert.ok(mark.bottom < title.top && title.bottom < bar.top && bar.bottom < status.top && status.right < pct.left);
    assert.equal(await page.locator('#status').textContent(), 'Pouring the taps…');
    const jpg = await page.screenshot({ path: join(out, width + '.jpg'), type: 'jpeg', quality: 80, timeout: 120000 });
    assert.ok(jpg.length < 400000);
    console.log('PASS', width, height, size, jpg.length);
  }
} finally {
  await browser.close();
}
