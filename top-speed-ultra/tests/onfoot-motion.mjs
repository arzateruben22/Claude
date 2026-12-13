// Measure supporting shoes and cornering on the motion studio's ruled floor. From top-speed-ultra/
// STUDIO_OUT="$PWD/tests/out/studio" npx vite build --config control/gfx/onfoot-animation-2026-12-07/scripts/vite.studio.config.ts
// node tests/onfoot-motion.mjs tests/out/studio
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
    // Two right-angle turns at 1.4 m/s, as in the motion studio's turnwalk.
    // The hip should move less than 3.33 cm vertically in a 60 Hz frame (2 m/s).
    for (const who of S.cast) for (const fps of [30, 60]) {
      S.reset({ who, mode: 'player' });
      let prevY = 0, peak = 0;
      for (let i = 0; i < 4.5 * fps; i++) {
        if (i === 0.3 * fps) S.cmd({ stick: [0, 0.8] });
        if (i === 2 * fps) S.cmd({ yaw: Math.PI / 2 });
        if (i === 3.5 * fps) S.cmd({ yaw: Math.PI });
        S.tick(1 / fps, false);
        const { hips } = S.sample();
        if (i >= 2 * fps) peak = Math.max(peak, Math.abs(hips[1] - prevY) * fps);
        prevY = hips[1];
      }
      const { pos, speed } = S.sample();
      const ok = peak < 2 && pos[0] > 1.75 && pos[2] < 1.4 && Math.abs(speed - 1.4) < 0.01;
      rows.push({ who, fps, peak, pos, speed, ok });
    }
    return rows;
  });
  const failed = checks.filter(c => !c.ok);
  for (const c of failed) console.error('FAIL', c);
  const dances = checks.filter(c => c.clip), turns = checks.filter(c => !c.clip);
  console.log(`Dances ${dances.filter(c => c.ok).length}/${dances.length} passed, worst supporting foot travel ${(100 * Math.max(...dances.map(c => c.drift))).toFixed(2)} cm`);
  console.log(`Turns ${turns.filter(c => c.ok).length}/${turns.length} passed, peak vertical hip speed ${Math.max(...turns.map(c => c.peak)).toFixed(2)} m/s`);
  if (failed.length || !checks.length) process.exitCode = 1;
} finally {
  await browser.close();
}
