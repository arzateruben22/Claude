// Reads 390 × 844 captures from tests/schefller-views.mjs. No game build needed for the image check.
// node tests/schefller-road-light.mjs <directory with near-ultra-12.5.jpg and far-ultra-12.5.jpg>
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const dir = process.argv[2] || 'tests/out/schefller';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
try {
  const page = await browser.newPage();
  const failures = [];
  for (const view of ['near', 'far']) {
    const jpg = await readFile(resolve(dir, view + '-ultra-12.5.jpg'));
    const result = await page.evaluate(async data => {
      const im = new Image();
      im.src = 'data:image/jpeg;base64,' + data;
      await im.decode();
      const canvas = document.createElement('canvas');
      canvas.width = im.width;
      canvas.height = im.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(im, 0, 0);
      // Scan the road and its two kerbs. Use contiguous runs so dark palm trunks, window
      // mullions and grasses do not count as a patch. JPEG ringing can split a black fill.
      const pixels = ctx.getImageData(0, 514, im.width, 96).data;
      let widest = 0, rows = 0;
      for (let y = 0; y < 96; y++) {
        let run = 0, width = 0;
        for (let x = 0; x < im.width; x++) {
          const i = 4 * (y * im.width + x);
          run = Math.max(pixels[i], pixels[i+1], pixels[i+2]) < 14 ? run + 1 : 0;
          width = Math.max(width, run);
        }
        widest = Math.max(widest, width);
        if (width >= 40) rows++;
      }
      return { size:[im.width, im.height], widest, rows };
    }, jpg.toString('base64'));
    console.log(view, JSON.stringify(result));
    assert.deepEqual(result.size, [390,844]);
    if (result.rows > 0) failures.push(view);
  }
  assert.deepEqual(failures, [], 'black patches across the street on Ultra');
} finally {
  await browser.close();
}
