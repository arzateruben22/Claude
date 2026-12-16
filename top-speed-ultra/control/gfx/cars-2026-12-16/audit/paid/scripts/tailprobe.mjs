// Probe: the OC Hypercar's tail lamps from the chase camera (the shoot's pose), the lamp state the game holds, and the
// frame again after the wake is held steady and the brake is on. usage: node tailprobe.mjs <html> <out> <retro|ultra> <day|night>
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire('/home/user/Claude/top-speed-ultra/')('playwright');
const [html, OUT, look = 'ultra', TIME = 'night'] = process.argv.slice(2); mkdirSync(OUT, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const out = {};
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const q = look === 'ultra' ? { quality: 'ultra', style: 'standard' } : { quality: 'low', style: 'retro' };
  await ctx.addInitScript((s) => localStorage.setItem('tsu.settings', JSON.stringify(s)), { ...q, v: 6, adaptive: false, density: 'light', time: TIME, weather: 'clear', packTest: true, owner: true, qualityChosen: true });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  await page.goto(pathToFileURL(path.resolve(html)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 600000 });
  await page.getByRole('radio', { name: /Free Drive/ }).click();
  await page.getByRole('button', { name: 'Start run', exact: true }).click();
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 900000, polling: 500 });
  const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f0 + n, { timeout: 600000 }); };
  await page.evaluate(() => { const g = window.__game; g.paused = false; g.ownerPick = 'oc-hyper'; g.profile.choose('oc-hyper'); g.applyCarChoice(); const m = g.findMain('I-405 North'); g.placeCar(m, m.len * 0.45, 1, 40); g.traffic.reseed(405); g.traffic.fill(g.view()); g.setCam('chase'); g.fastForward(5, {}, 40); g.paused = true; });
  await frames(10);
  const st = () => page.evaluate(() => { const g = window.__game, c = g.car; const names = {}; c.root?.traverse?.((o) => { if (['ledTail', 'tail', 'led', 'brakeGlow'].includes(o.name)) names[o.name] = { visible: o.visible, ei: o.material?.emissiveIntensity, mat: o.material?.type }; });
    return { edition: g.hypercarEdition, wakeTime: c.wakeTime, waking: c.waking, lampsOn: c.lampsOn, names, keys: Object.keys(c).filter((k) => /root|group|body|mesh/i.test(k)) }; });
  out.held = await st();
  await page.screenshot({ path: path.join(OUT, `tail-${look}-${TIME}-asis.png`) });
  // the wake held steady, a few live frames, held again
  await page.evaluate(() => { const g = window.__game; g.car.wakeHold = 99; g.paused = false; });
  await frames(6);
  await page.evaluate(() => { window.__game.paused = true; });
  await frames(4);
  out.steady = await st();
  await page.screenshot({ path: path.join(OUT, `tail-${look}-${TIME}-steady.png`) });
} finally { await browser.close(); }
writeFileSync(path.join(OUT, `tail-${look}-${TIME}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out));
