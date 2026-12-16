// Free cars round 2 (2026-12-16): an in-page material experiment, so a look can be tuned in one page load before it is
// written into the source. Same road, speed, time and viewport as shoot.mjs; after the pose each variant (a JS body
// run in the page with `m` the car's material by key, `g` window.__game, `wrap(m, key, (sh) => ...)` a shader patch
// chained after the material's own) is applied, the frame drawn and saved, and the material put back.
//   node exp.mjs <game html> <outDir> <variants.mjs> [--look=ultra|retro] [--car=vela-e] [--views=hood,seat] [--time=day]
//        [--key=paint]
// variants.mjs: export default [{ name, js }] (js a function body string).
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../../../../package.json', import.meta.url))('playwright');
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2), pos = args.filter((a) => !a.startsWith('--'));
const opt = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const [html, outDir, varFile] = pos;
const LOOK = opt('look', 'ultra'), CAR = opt('car', 'vela-e'), VIEWS = opt('views', 'hood,seat').split(','), TIME = opt('time', 'day'), KEY = opt('key', 'paint');
const AT = Number(opt('at', '0.45')), MS = Number(opt('ms', '40')), PAINT = opt('paint', '');
const variants = (await import(pathToFileURL(path.resolve(varFile)).href)).default;
mkdirSync(outDir, { recursive: true });
const launch = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args: launch }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: launch }));
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const q = LOOK === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: LOOK };
const paints = PAINT ? { [CAR]: PAINT } : undefined;
await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true, ...(paints ? { paints } : {}) });
const page = await ctx.newPage(); page.setDefaultTimeout(600000);
const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
await page.goto(pathToFileURL(path.resolve(html)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
await page.getByRole('radio', { name: /Free Drive/ }).click();
await page.getByRole('button', { name: 'Start run', exact: true }).click();
await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
await frames(4);
const report = {};
for (const view of VIEWS) {
  await page.evaluate(([id, cam, at, ms]) => {
    const g = window.__game;
    g.paused = false;
    g.ownerPick = id; g.profile.choose(id); g.applyCarChoice();
    const m = g.findMain('I-405 North');
    g.placeCar(m, m.len * at, 1, ms);
    g.traffic.reseed(405); g.traffic.fill(g.view());
    g.setCam(cam);
    g.fastForward(5, {}, ms);
    g.paused = true;
  }, [CAR, view === 'seat' ? 'cockpit' : view, AT, MS]);
  await frames(Number(opt('settle', '30')));   // (the Ultra reflection probe redraws its faces over several frames)
  for (const v of variants) {
    const r = await page.evaluate(([key, js]) => {
      const g = window.__game;
      // the material on the car (by kit key); on Retro the drawn material is the stylizer's toon twin
      const m0 = g.car.mats[key];
      let m = m0;
      if (g.style) { let found = null; g.car.root.traverse((o) => { if (!found && o.isMesh && o.name === key) found = o.material; }); if (found) m = found; }
      const saved = { obc: m.onBeforeCompile, key: m.customProgramCacheKey, props: {} };
      for (const k of ['metalness', 'roughness', 'clearcoat', 'clearcoatRoughness', 'envMapIntensity', 'sheen', 'specularIntensity']) if (k in m) saved.props[k] = m[k];
      saved.color = m.color?.clone();
      window.__exp = { m, saved };
      const wrap = (mm, k, hook) => { const prev = mm.onBeforeCompile.bind(mm), pk = mm.customProgramCacheKey.bind(mm); mm.onBeforeCompile = (sh, rr) => { prev(sh, rr); hook(sh); }; mm.customProgramCacheKey = () => pk() + '|exp-' + k; mm.needsUpdate = true; };
      new Function('m', 'g', 'wrap', js)(m, g, wrap);
      m.needsUpdate = true;
      return { type: m.type };
    }, [KEY, v.js]);
    await frames(8);
    const n = `${CAR}-${view}-${LOOK}-${TIME}-${v.name}`;
    await page.screenshot({ path: path.join(outDir, n + '.png') });
    report[n] = { ...r, ...(await page.evaluate(() => ({ calls: window.__game.stats.calls, tris: window.__game.stats.tris }))) };
    await page.evaluate(() => {
      const { m, saved } = window.__exp;
      m.onBeforeCompile = saved.obc; m.customProgramCacheKey = saved.key; Object.assign(m, saved.props); if (saved.color) m.color.copy(saved.color); m.needsUpdate = true;
    });
    await frames(3);
  }
}
report.errors = errors;
await browser.close();
writeFileSync(path.join(outDir, 'exp.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
