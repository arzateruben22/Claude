// node tests/monarch-parked.mjs [dist/artifact.html] [--body=oc_monarch] [--out=dir] [--venue=lot57|stoppage] [--size=844x390] [--time=day] [--quality=high] [--style=standard]
// Pictures of the OC Monarch (or the Halo) parked at a venue, from the walking page after Get out: its own scene and light, the
// camera put round the car. The owner's test build alone. Any page error: exit 1.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { asUtf8, tryOn } from './try-on.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/artifact.html'), OUT = path.resolve(flag('out', 'tests/out/monarch')); mkdirSync(OUT, { recursive: true });
const size = flag('size', '844x390'), [w, h] = size.split('x').map(Number), time = flag('time', 'day'), quality = flag('quality', 'high'), style = flag('style', 'standard'), venue = flag('venue', 'lot57'), body = flag('body', 'oc_monarch');
const SPOT = { lot57: [880, 58, 1], stoppage: [Number(flag('link', '745')), Number(flag('s', '152')), Number(flag('lane', '1'))] }[venue];
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }), errors = []; page.setDefaultTimeout(500000); page.on('pageerror', (e) => errors.push(String(e)));
if (body) await page.addInitScript(tryOn, body);
await page.addInitScript(({ s }) => { localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.ownerCar', 'vela-e'); localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] })); },
  { body, s: { v: 6, quality, style, adaptive: false, qualityChosen: true, owner: true, start: 'Anaheim: Harbor Blvd', density: 'light', time, weather: 'clear' } });
await page.goto(pathToFileURL(await asUtf8(GAME)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar'), null, { polling: 500 });
await page.evaluate(() => window.__game.start('free', 'Anaheim: Harbor Blvd', null, { explicitStart: true }));
await page.waitForFunction(() => !window.__game.inAttract && window.__game.car?.shell && !document.querySelector('.overlay.menu,.loadbar'), null, { polling: 500 });
await page.evaluate(async ([link, s, lane]) => {
  const g = window.__game; await g.warmIdle(); g.traffic.cars.length = 0; g.setCam('cockpit'); g.camBlend = 1; g.placeCar(g.city.graph.links[link].path(), s, lane, 3); g.stream(300); g.fastForward(.55, { steer: .22 }); g.input.clear();
  for (let i = 0; i < 80 && g.phys.vx > 1.9; i++) g.fastForward(.02, { brake: 1 }); g.input.clear();
}, SPOT);
await page.waitForSelector('.venue-prompt:not(.street-prompt)'); await page.evaluate(() => document.querySelector('.venue-prompt:not(.street-prompt)').click());
await page.waitForSelector('.venue-park .getout'); await page.waitForFunction(() => window.__onfoot, null, { polling: 1000 }); await page.evaluate(() => document.querySelector('.venue-park .getout').click());
await page.waitForFunction(() => window.__game.venue()?.phase === 'foot', null, { polling: 500 });
for (const [name, at] of Object.entries({ front: [-3.9, 1.45, -5.7], rear: [-3.6, 1.6, 5.9], side: [-6.6, 1.4, .2] })) {
  await page.evaluate(async ({ at, body }) => {
    // (the walking page's own scene: the one that isn't the drive's, caught as it is drawn)
    let O = Object.getPrototypeOf(window.__game.scene); while (!Object.hasOwn(O, 'updateMatrixWorld')) O = Object.getPrototypeOf(O);
    const seen = window.__scenes ??= new Set(), was = O.updateMatrixWorld; O.updateMatrixWorld = function (f) { if (this.isScene && this !== window.__game.scene) seen.add(this); return was.call(this, f); };
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); O.updateMatrixWorld = was;
    let shell = null, scene = null; for (const s of seen) s.traverse((x) => { if (x.name === body) { shell = x; scene = s; } }); if (!shell) throw Error('no parked body in ' + seen.size + ' scenes'); const V = shell.position.constructor;
    // (also as the car's own matrices are brought up to date: Low's pass looks there whether the eye stood still, before the scene is drawn,
    // and laid one view's settled picture over the next)
    const own = Object.getPrototypeOf(shell).updateMatrixWorld; let eye = null; shell.updateMatrixWorld = function (f) { own.call(this, f); if (eye) put(eye); };
    const put = (cam) => { shell.updateWorldMatrix(true, false); cam.position.copy(shell.localToWorld(new V(...at))); cam.lookAt(shell.localToWorld(new V(0, .85, 0))); cam.updateMatrixWorld(true); };
    scene.onBeforeRender = (_r, _s, cam) => { if (cam.isPerspectiveCamera) put(eye = cam); };
    for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame);
  }, { at, body });
  await page.screenshot({ path: path.join(OUT, `parked-${venue}-${name}-${size}-${time}-${style}-${quality}.png`) });
}
console.log(`${venue} ${time} ${style} ${quality}; page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`); await browser.close(); process.exit(errors.length ? 1 : 0);
