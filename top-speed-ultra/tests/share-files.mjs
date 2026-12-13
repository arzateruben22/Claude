// Exercise the PNG share adapter in isolation. No external destination or
// native share sheet opens. tests/social.mjs covers the three real canvases.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import assert from 'node:assert/strict';

const bundle = await build({
  entryPoints: ['src/ui/runCard.ts'], write: false, bundle: true, globalName: 'cards',
  format: 'iife', platform: 'browser', jsx: 'automatic', loader: { '.webp': 'dataurl' },
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"production"' },
});
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const errors = [], downloads = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('download', d => downloads.push(d.suggestedFilename()));
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    const sent = [];
    let mode = 'share';
    Object.defineProperties(navigator, {
      canShare: { value: ({ files }) => mode !== 'unsupported' && files.length === 1 && files[0] instanceof File },
      share: { value: async ({ files: [file], title, text }) => {
        if (mode === 'cancel') throw new DOMException('Cancelled', 'AbortError');
        if (mode === 'reject') throw new DOMException('Unavailable', 'NotAllowedError');
        const img = await createImageBitmap(file);
        sent.push([file.name, file.type, img.width, img.height, title, text]);
        img.close();
      } },
    });
    const status = [];
    for (const [name, w, h] of [['photo', 281, 609], ['driver', 1080, 720], ['survival-123', 1080, 1350]]) {
      canvas.width = w;
      canvas.height = h;
      status.push(await cards.shareImage(canvas, 'oc-ultra-' + name + '.png'));
    }
    mode = 'cancel';
    status.push(await cards.shareImage(canvas, 'cancel.png'));
    window.send = m => {
      mode = m;
      return cards.shareImage(canvas, m + '.png');
    };
    return { status, sent };
  });
  assert.deepEqual(result.status, ['shared', 'shared', 'shared', 'declined']);
  assert.deepEqual(result.sent, [['photo', 281, 609], ['driver', 1080, 720], ['survival-123', 1080, 1350]]
    .map(([name, w, h]) => ['oc-ultra-' + name + '.png', 'image/png', w, h, 'OC Ultra: Top Speed', '#OCUltra']));
  assert.deepEqual(downloads, []);
  console.log('PASS photo, driver and run PNG file payloads through a simulated Web Share API');
  console.log('PASS user cancellation returns declined without downloading');
  for (const mode of ['unsupported', 'reject']) {
    const [d, state] = await Promise.all([page.waitForEvent('download'), page.evaluate(m => window.send(m), mode)]);
    assert.equal(state, 'saved');
    assert.equal(await d.failure(), null);
    assert.equal(d.suggestedFilename(), mode + '.png');
    console.log('PASS browser download fallback for ' + mode);
  }
  assert.deepEqual(downloads, ['unsupported.png', 'reject.png']);
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
