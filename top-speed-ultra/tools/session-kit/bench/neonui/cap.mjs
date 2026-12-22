import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const [,, GAME, OUT, SKIN='retro'] = process.argv;
const G = { ultra: { quality: 'ultra', style: 'standard', look: 'hd' }, std: { quality: 'low', style: 'standard', look: 'hd' }, retro: { quality: 'low', style: 'retro', look: 'ultra' } }[SKIN];
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const b = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const run = async (mode) => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addInitScript((s) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.hint.retrotbar','1'); localStorage.setItem('tsu.hint.radial','1');
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-16', rounds: [] })); },
    { ...G, v: 9, qualityChosen: true, adaptive: false, density: 'light', time: 'day', weather: 'clear', handling: 0.35, hudStyle: 'modern' });
  const p = await ctx.newPage(); p.setDefaultTimeout(1200000);
  p.on('pageerror', (e) => console.log('ERR', String(e)));
  await p.goto(pathToFileURL(GAME).href);
  await p.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  await p.addStyleTag({ content: '.notices,.toasts{display:none!important} .overlay:has(.panel.paused){display:none!important} html.bare .app > *:not(.stage){visibility:hidden!important}html.bare .app *:not(.stage, .stage *){visibility:hidden!important}' });
  await p.getByRole('radio', { name: mode }).click();
  await p.getByRole('button', { name: 'Start run', exact: true }).click();
  await p.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu, .loadbar'), null, { timeout: 1200000, polling: 500 });
  const frames = async (n) => { const f0 = await p.evaluate(() => window.__game.frames); await p.waitForFunction((t) => window.__game.frames >= t, f0 + n, { polling: 100 }); };
  const shoot = async (name) => {
    for (const [w, h] of [[390, 844], [844, 390]]) {
      await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(400); await frames(4);
      const o = w < h ? 'p' : 'l';
      const dom = await p.evaluate(() => { window.__game.sendHud(); const a = document.querySelector('.app'), c = a.cloneNode(true); const src = [...a.querySelectorAll('canvas')], dst = [...c.querySelectorAll('canvas')];
        src.forEach((x, i) => { if (x.closest('.stage')) return; const im = document.createElement('img'); im.className = 'cv'; try { im.src = x.toDataURL('image/png'); } catch {} dst[i].replaceWith(im); }); c.querySelector('.stage').innerHTML = ''; c.querySelectorAll('.overlay').forEach((e) => e.remove());
        return { html: c.outerHTML, root: { ...document.documentElement.dataset } }; });
      writeFileSync(`${OUT}/${SKIN}-${name}-${o}.json`, JSON.stringify(dom));
      await p.evaluate(() => document.documentElement.classList.add('bare')); await frames(2);
      await p.screenshot({ path: `${OUT}/${SKIN}-${name}-${o}.jpg`, type: 'jpeg', quality: 86 });
      await p.evaluate(() => document.documentElement.classList.remove('bare'));
      console.log('ok', name, o);
    }
    await p.setViewportSize({ width: 390, height: 844 });
  };
  return { ctx, p, frames, shoot };
};
{
  const { ctx, p, frames, shoot } = await run(/Free Drive/);
  await p.evaluate(() => { const g = window.__game; g.fastForward(8, {}, 60); g.setCam('chase'); g.setPaused(true); }); await frames(4);
  await shoot('day-chase');
  await p.evaluate(() => { const g = window.__game; g.setCam('cockpit'); }); await frames(12); await shoot('day-seat');
  await p.evaluate(() => { const g = window.__game; g.env.set('night', 'clear', true); g.env.flushEnv(); g.setCam('chase'); }); await frames(12); await shoot('night-chase');
  await p.evaluate(() => { const g = window.__game; const q = g.city.graph.locate(-7716, -12917, 1.85); g.traffic.cars.length = 0; g.placeCar(q.path, Math.max(2, Math.min(q.s, q.path.len - 2)), q.path.laneOf(q.d), 0); g.stream(25); g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true); g.stream(25); g.env.set('night', 'clear', true); g.env.flushEnv(); });
  await frames(12); await shoot('neon-chase');
  await ctx.close();
}
{
  const { ctx, p, frames, shoot } = await run(/Pursuit/);
  await p.evaluate(() => { const g = window.__game; g.skipIntro?.(); g.fastForward(9, {}, 60); g.setCam('chase'); g.setPaused(true); }); await frames(12);
  await shoot('pursuit-chase'); await ctx.close();
}
await b.close();
