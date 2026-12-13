// Measure the actual shoe soles on the motion studio's ruled floor. From top-speed-ultra/
// STUDIO_OUT="$PWD/tests/out/studio" npx vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
// node tests/dance.mjs tests/out/studio
import { chromium } from 'playwright';
import { resolve } from 'node:path';

const studio = resolve(process.argv[2] ?? 'tests/out/studio');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.route('http://studio.test/**', route => {
    const asset = new URL(route.request().url()).pathname;
    if (!/^\/(index\.html|assets\/[\w.-]+)$/.test(asset)) return route.abort();
    return route.fulfill({ path: studio + asset });
  });
  await page.goto('http://studio.test/index.html');
  await page.waitForFunction(() => window.__studio?.ready);
  const checks = await page.evaluate(() => {
    const S = window.__studio, rows = [];
    for (const who of S.cast) for (const fps of [30, 60]) for (const clip of ['sway', 'two-step', 'arm-pump']) {
      S.reset({ who, mode: 'crowd' });
      const prev = [null, null], lift = [0, 0];
      let drift = 0, gap = 0;
      for (let i = 0; i < 3 * fps; i++) {
        if (i === 0.3 * fps) S.cmd({ clip });
        if (i === 2.6 * fps) S.cmd({ clip: null });
        S.tick(1 / fps, false);
        const { footL, footR } = S.sample();
        let low = Infinity;
        for (const [j, foot] of [footL, footR].entries()) {
          const sole = Math.min(foot.heel[1], foot.ball[1]);
          low = Math.min(low, sole);
          lift[j] = Math.max(lift[j], sole);
          // Track a fixed point (heel) across successive frames within 3 cm of the floor.
          const point = sole < 0.03 ? foot.heel : null;
          if (point && prev[j]) drift += Math.hypot(point[0] - prev[j][0], point[2] - prev[j][2]);
          prev[j] = point;
        }
        gap = Math.max(gap, Math.abs(low));
      }
      // At least one foot must support the dancer throughout. Both take turns lifting in the two-step.
      const ok = drift < 0.01 && gap < 0.005 &&
        (clip === 'two-step' ? Math.min(...lift) > 0.05 : Math.max(...lift) < 0.005);
      rows.push({ who, fps, clip, drift, gap, lift, ok });
    }
    return rows;
  });
  const failed = checks.filter(c => !c.ok);
  for (const c of failed) console.error('FAIL', c);
  console.log(`${checks.length - failed.length}/${checks.length} passed, worst supporting foot travel ${(100 * Math.max(...checks.map(c => c.drift))).toFixed(2)} cm`);
  if (failed.length || !checks.length) process.exitCode = 1;
} finally {
  await browser.close();
}
