// node tests/vespera-frames.mjs [dist/top-speed-ultra.html] [--out=dir] [--size=390x844] [--time=day] [--style=standard] [--quality=low] [--weather=clear] [--cams=cockpit,chase]
// Pictures of the OC Vespera in the running game: its own cockpit from the seat (driving, braking with the signal on,
// the wheel turned) and every outside camera. Prints what the cockpit's parts show beside the game's own numbers, and
// any page error (exit 1).
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/top-speed-ultra.html'), OUT = path.resolve(flag('out', 'tests/out/vespera'));
mkdirSync(OUT, { recursive: true });
const size = flag('size', '390x844'), [w, h] = size.split('x').map(Number), time = flag('time', 'day'), style = flag('style', 'standard'), quality = flag('quality', 'low'), weather = flag('weather', 'clear'), cams = flag('cams', 'cockpit').split(',');
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: Math.min(w, h) < 500, hasTouch: Math.min(w, h) < 500, deviceScaleFactor: 2 });
await ctx.addInitScript((s) => {
  const put = (k, v) => localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  put('tsu.settings', s); put('tsu.profile', { v: 1, vehicles: ['rossini-gt', 'rossini-corsa'], car: 'rossini-corsa' });
  put('oc.ultra.sandbox.v1', { version: 1, revision: 0, clock: 0, gems: 0, earned: 0, purchased: 0, styleCredits: 0, history: [], pinned: '', milestones: 0, projects: {}, cases: [], epicMisses: 0, ultraMisses: 0, tempestaMisses: 0, reveal: null, starter: false, firstPack: false, clubUntil: 0, clubRenew: false, goals: {}, seasons: {}, claims: [], retired: [], refunds: [], owned: ['oc_vespera'], equipped: { body: 'oc_vespera' } });
}, { quality, style, v: 6, adaptive: false, density: 'moderate', time, weather, qualityChosen: true });
const page = await ctx.newPage(), errors = []; page.setDefaultTimeout(900000);
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && /shader|program/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
await page.goto(pathToFileURL(GAME).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar, .loading-screen'), null, { polling: 500 });
await page.evaluate(() => window.__game.start('free'));
await page.waitForFunction(() => !window.__game.inAttract, null, { polling: 250 });
await page.evaluate(() => { const g = window.__game; g.hold(true); g.fastForward(9, {}, 48); });
const show = async (name, before) => {
  await page.evaluate(before ?? (() => {}));
  await page.evaluate(() => { const g = window.__game; for (let i = 0; i < 60; i++) { const t = performance.now(); g.last = t - 33; g.frame(t); cancelAnimationFrame(g.raf); } });
  await page.screenshot({ path: path.join(OUT, `${name}-${size}-${time}-${style}-${quality}${weather === 'clear' ? '' : '-' + weather}.png`) });
};
for (const cam of cams) {
  await page.evaluate((c) => window.__game.setCam(c, true), cam); await show(cam);
  if (cam !== 'cockpit') continue;
  console.log(JSON.stringify(await page.evaluate(() => { const g = window.__game, v = g.car.interior.group.userData.vespera?.(); return { hud: document.querySelector('.hud-speed')?.textContent?.slice(0, 12), cockpit: v, info: g.renderer.info.render, cockpitMs: g.car.stats.cockpitMs }; })));
  await show('turned', () => window.__game.fastForward(0.7, { steer: 0.5, throttle: 0.2 }));
}
console.log(`page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
await browser.close(); process.exit(errors.length ? 1 : 0);
