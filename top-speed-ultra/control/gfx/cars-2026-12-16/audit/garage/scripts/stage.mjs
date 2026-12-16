// Cars 2026-12-16 audit copy of cars pass 2's garage-shoot.mjs: the phone defaults to 390x844 at DPR 2 (--w= --h= --dpr=)
// and the governor is held at its own scale unless --gov=<share> is given (pass 2 used 0.5, a busy phone). Pass 2's notes:
// The garage stage on an iPhone-size screen (393x852, DPR 3), with the game's own resolution pushed down the way the
// frame-time governor does on a busy phone (pixel ratio 0.5), for each car asked: the full screen and the stage alone.
// Usage: node shoot.mjs <dir with top-speed-ultra.html> <tag> [cars,comma,separated] [look: retro|ultra] [--wide] [--out=dir]
// (cars pass 2's copy: --wide is the wide garage, 1440 x 900 at DPR 1 on a desktop, the governor left alone; --out the
// folder the frames go to, default ./out beside this script)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const require = createRequire('/home/user/Claude/top-speed-ultra/');
const { chromium } = require('playwright');
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--')), flag = (k) => process.argv.find((a) => a.startsWith(`--${k}`));
const [dir, tag = 'x', carsArg = 'rossini-gt,oc-hyper,rossini-scarlatta', look = 'retro'] = pos;
const wide = !!flag('wide');
const W = Number(flag('w=')?.slice(4) ?? 390), H = Number(flag('h=')?.slice(4) ?? 844), DPR = Number(flag('dpr=')?.slice(6) ?? 2), GOV = flag('gov=') ? Number(flag('gov=').slice(6)) : null;
const OUT = flag('out=') ? path.resolve(flag('out=').slice(6)) : path.join(path.dirname(new URL(import.meta.url).pathname), 'out'); mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const ctx = await browser.newContext(wide ? { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } : { viewport: { width: W, height: H }, isMobile: true, hasTouch: true, deviceScaleFactor: DPR });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  const warm = path.join(OUT, 'warm.html'); writeFileSync(warm, '<!doctype html><title>warm</title>');
  await page.goto(pathToFileURL(warm).href);
  await page.evaluate((lk) => localStorage.setItem('tsu.settings', JSON.stringify(lk === 'ultra' ? { quality: 'ultra', style: 'standard', adaptive: true, qualityChosen: true } : { quality: 'low', style: 'retro', qualityChosen: true })), look);
  await page.goto(pathToFileURL(path.join(dir, 'top-speed-ultra.html')).href + (wide ? '' : '?device=phone'));
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000, polling: 500 });
  await page.evaluate(() => window.__updateSettings({ owner: true }));
  // the governor's low share, held (a busy phone in the menu)
  const pr = await page.evaluate(([wide, gov]) => { const g = window.__game; if (!wide) { g.govFeed = false; if (gov != null) g.govScale = gov; g.resize(true); } return { pr: g.renderer.getPixelRatio(), buf: [g.renderer.domElement.width, g.renderer.domElement.height] }; }, [wide, GOV]);
  console.log(tag, look, 'game buffer', JSON.stringify(pr));
  await page.locator('.mp-carline').click();
  await page.waitForSelector('.car-rail .gcell.car');
  for (const id of carsArg.split(',')) {
    await page.evaluate((c) => document.querySelector(`.gcell.car[data-car="${c}"]`).scrollIntoView({ inline: 'center', block: 'nearest' }), id);
    await page.waitForFunction((c) => document.querySelector('.car-track > .gcell.car.centred')?.dataset.car === c, id, { timeout: 60000, polling: 100 });
    if (id === 'oc-hyper') await page.waitForFunction(() => { const s = window.__game.revealState; return s.frames > 1 && !s.playing; }, null, { polling: 500, timeout: 1500000 });
    else await page.waitForFunction((c) => { const g = window.__game, s = g.revealShow; return s && s.car === c && s.shown > 0 && !g.rv?.dirty && (!g.revealState.built || g.revealState.compiled); }, id, { polling: 1000, timeout: 900000 })
      .catch(async () => console.log('  (not settled)', id, JSON.stringify(await page.evaluate(() => { const g = window.__game; return { show: g.revealShow, rv: g.revealState, dirty: g.rv?.dirty, blank: g.rv?.blank, q: g.showroomQueue, centred: document.querySelector('.car-track > .gcell.car.centred')?.dataset.car }; }))));
    await page.waitForTimeout(600);
    await page.evaluate(() => document.querySelector('.car-track > .gcell.car.centred')?.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, `${tag}-${look}${wide ? '-wide' : ''}-${id}-screen.png`) });
    const st = page.locator('.car-track > .gcell.car.centred .car-stage, .car-track > .gcell.car.centred .fe-stage').first();
    await st.screenshot({ path: path.join(OUT, `${tag}-${look}${wide ? '-wide' : ''}-${id}-stage.png`) });
    console.log(id, JSON.stringify(await page.evaluate(() => { const r = window.__game.revealState, sh = window.__game.revealShow; const c = document.querySelector('.car-track > .gcell.car.centred canvas'); return { calls: r.calls, tris: r.tris, tiles: r.tiles, built: r.built, stills: sh?.stills, canvas: [c?.width, c?.height] }; })));
  }
  console.log('errors', errors.length, errors.slice(0, 3));
} finally { await browser.close(); }
