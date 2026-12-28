import { createRequire } from 'node:module';
export const { chromium } = createRequire('/home/user/claude/top-speed-ultra/package.json')('playwright');
export async function street({ w = 1280, h = 800, quality = 'high', car = 'rossini-scarlatta', html = '/home/user/claude/.claude/worktrees/hero/top-speed-ultra/dist/top-speed-ultra.html' } = {}) {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await ctx.addInitScript(([q, car]) => { localStorage.setItem('tsu.founderReveal', '1'); localStorage.setItem('tsu.ownerCar', car); localStorage.setItem('tsu.settings', JSON.stringify({ quality: q, style: 'standard', look: 'hd', v: 9, qualityChosen: true, adaptive: false, graphicsCheck: 'done', start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'rain', owner: true })); }, [quality, car]);
  const p = await ctx.newPage(); p.setDefaultTimeout(1200000); p.on('pageerror', (e) => console.log('page error', e.message));
  await p.goto('file://' + html + '#owner'); await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await p.addStyleTag({ content: '.app > :not(.stage){visibility:hidden!important}' });
  await p.evaluate(() => { window.__game.start('free', 'Anaheim: Harbor Blvd', null, { explicitStart: true }).catch?.(() => {}); });
  await p.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.loadbar'), null, { polling: 500 });
  await p.evaluate(() => { const g = window.__game; g.setPaused(true); const q = g.city.graph.locate(-7716, -12917, 1.85); g.traffic.cars.length = 0; g.placeCar(q.path, Math.max(2, q.s - 10), q.path.laneOf(q.d), 0); g.stream(25); g.setCam('chase'); g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true); g.stream(25); g.env.set('night', 'rain', true); g.env.flushEnv();
    window.__L = { path: q.path, s: q.s, lane: q.path.laneOf(q.d), now: performance.now() };
    cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f)); });
  return { b, p };
}
