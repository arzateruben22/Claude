// scratch: where does the parked pose move in the regression's "Drive on" check?
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
page.setDefaultTimeout(600000);
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.addInitScript(() => {
  localStorage.setItem('tsu.settings', JSON.stringify({ v: 6, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, density: 'moderate', time: 'sunset', weather: 'clear', hudStyle: 'modern' }));
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
});
try {
  await page.goto(pathToFileURL(resolve(process.argv[2] || 'dist/top-speed-ultra.html')).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
  await page.evaluate(async () => {
    const g = window.__game;
    if (!g.inAnaheim) await g.start('free', 'Anaheim: ' + g.venues[0], null, { explicitStart: true });
    g.placeCar(g.city.graph.links[880].path(), 58, 1, 0); g.stream(300);
    const log = window.__log = [];
    const pose = () => [g.phys.x, g.phys.z, g.phys.psi, g.phys.vx, g.phys.vy, g.phys.r];
    let last = pose();
    const note = window.__note = (m) => log.push({ t: Math.round(performance.now()), m, pose: pose(), ph: g.venue()?.phase ?? null, path: g.path.id });
    note('placed');
    const tick = () => { const p = pose(); if (Math.hypot(p[0] - last[0], p[1] - last[1]) > 1e-4 || Math.abs(p[2] - last[2]) > 1e-5) { note('moved ' + Math.hypot(p[0] - last[0], p[1] - last[1]).toFixed(4)); last = p; } requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.__note('before Park tap'));
  await page.tap('.venue-prompt:not(.street-prompt)');
  await page.waitForSelector('.venue-park .getout');
  await page.evaluate(() => window.__note('parked'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__note('before Drive on'));
  await page.tap('.venue-park .driveon');
  await page.waitForFunction(() => !window.__game.venue());
  await page.evaluate(() => window.__note('driving'));
  await page.waitForTimeout(3000);
  await page.evaluate(() => window.__note('end'));
  const log = await page.evaluate(() => window.__log);
  for (const l of log.slice(0, 60)) console.log(l.t, l.m, l.ph, l.path, l.pose.map(v => +v.toFixed(4)).join(' '));
  console.log('entries', log.length);
} finally { await browser.close(); }
