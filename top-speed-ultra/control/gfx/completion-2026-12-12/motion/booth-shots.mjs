// Build the motion studio for the revision being measured. Pass its folder and
// "before" or "after" from the game folder. Each capture has three fixed views.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { mkdirSync } from 'node:fs';

const studio = resolve(process.argv[2]);
const tag = process.argv[3], after = tag === 'after';
if (!['before', 'after'].includes(tag)) throw Error('Choose before or after');
mkdirSync('tests/out/second', { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 420 } });
  await page.route('http://studio.test/**', route => {
    const asset = new URL(route.request().url()).pathname;
    if (!/^\/(index\.html|assets\/[\w.-]+)$/.test(asset)) return route.abort();
    return route.fulfill({ path: studio + asset });
  });
  await page.goto('http://studio.test/index.html');
  await page.waitForFunction(() => window.__studio?.ready);
  await page.evaluate(after => {
    const S = window.__studio;
    S.reset({ mode: 'crowd', who: 'jas-cruz' });
    S.cmd({ camAt: [1.15, 0.12], sit: { id: 1, kind: 'bench', at: 'booths', x: 1.7, z: after ? 0.16 : 0,
      y: 0.47, face: 0, ax: 0, az: 0, booth: { x: 0.55, z: 0.16, near: 2 } } });
    S.prop({ x: 1.30, z: 0, w: 1.50, d: 0.54, y: 0.47 });
    S.prop({ x: 1.30, z: -0.29, w: 1.60, d: 0.12, y: 1.10 });
    S.prop({ x: 1.275, z: 0.725, w: 1.35, d: 0.71, y: 0.80, h: 0.05, alt: true });
    if (after) S.prop({ x: 1.30, z: 0.46, w: 1.5, d: 0.36, y: 0.13, alt: true });
  }, after);
  let from = 0;
  for (const to of [36, 66, 144, 191]) {
    const sample = await page.evaluate(({ from, to }) => {
      const S = window.__studio;
      for (let i = from; i < to; i++) {
        if (i === 150) S.cmd({ stand: true });
        S.tick(1 / 60, false);
      }
      S.draw();
      return { frame: to, ...S.sample(), ...S.contact({ x: 1.7, z: 0, r: 0.35 }),
        bench: S.inside({ x0: 0.55, x1: 2.05, z0: -0.27, z1: 0.27, y0: 0, y1: 0.45 }) };
    }, { from, to });
    console.log(JSON.stringify(sample));
    await page.screenshot({ path: `tests/out/second/${tag}-${to}.png` });
    from = to;
  }
} finally { await browser.close(); }
