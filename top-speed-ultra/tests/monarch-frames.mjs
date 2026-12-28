// node tests/monarch-frames.mjs [dist/artifact.html] [--body=oc_monarch] [--out=dir] [--size=393x739] [--time=day] [--style=standard] [--quality=low] [--weather=clear] [--shots=cockpit,chase,front,side,rear,parked] [--place=street|405]
// Pictures of the OC Monarch (or the Halo) in the running game, from the seat, the game's own chase camera and round the car.
// Any page or shader error: exit 1. The owner's test build alone.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { asUtf8, tryOn } from './try-on.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const flag = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=')[1] ?? d;
const GAME = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'dist/artifact.html'), OUT = path.resolve(flag('out', 'tests/out/monarch')); mkdirSync(OUT, { recursive: true });
const size = flag('size', '393x739'), [w, h] = size.split('x').map(Number), time = flag('time', 'day'), style = flag('style', 'standard'), quality = flag('quality', 'low'), weather = flag('weather', 'clear'), shots = flag('shots', 'cockpit,chase,front,side,rear').split(','), body = flag('body', 'oc_monarch'), place = flag('place', 'street'), phone = Math.min(w, h) < 500;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'], browser = await chromium.launch({ args }).catch(() => chromium.launch({ args, executablePath: '/opt/pw-browsers/chromium' }));
const page = await browser.newPage({ viewport: { width: w, height: h }, isMobile: phone, hasTouch: phone, deviceScaleFactor: Number(flag('dpr', '1')) }), errors = []; page.setDefaultTimeout(600000);
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && /shader|program/i.test(m.text())) errors.push(m.text().slice(0, 300)); });
if (body) await page.addInitScript(tryOn, body);
await page.addInitScript(({ s }) => {
  localStorage.setItem('tsu.settings', JSON.stringify(s)); localStorage.setItem('tsu.ownerCar', 'vela-e');
  localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
}, { body, s: { v: 6, quality, style, adaptive: false, qualityChosen: true, owner: true, start: place === 'street' ? 'Anaheim: Harbor Blvd' : 'I-405 North', density: 'light', time, weather } });
await page.goto(pathToFileURL(await asUtf8(GAME)).href);
await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu') && !document.querySelector('.loadbar'), null, { polling: 500 });
await page.evaluate((p) => window.__game.start('free', p, null, { explicitStart: true }), place === 'street' ? 'Anaheim: Harbor Blvd' : 'I-405 North');
await page.waitForFunction((body) => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar') && (!body || window.__game.car?.shell), body, { polling: 250 });
await page.evaluate(async (street) => { const g = window.__game; await g.warmIdle(); g.hold(true); if (street) { g.placeCar(g.city.graph.links[745].path(), 20, 1, 8); g.stream(300); } g.fastForward(street ? 2.5 : 8, {}, street ? 12 : 30); }, place === 'street');
const frames = (n) => page.evaluate((n) => { const g = window.__game; for (let i = 0; i < n; i++) { const t = performance.now(); g.last = t - 33; g.frame(t); cancelAnimationFrame(g.raf); } }, n);
// (round the car: the free camera's own orbit, turned to an angle; yaw 0 looks at the tail)
for (const shot of shots) {
  await page.evaluate((shot) => {
    const g = window.__game, V = g.camera.position.constructor, at = { front: [-3.9, 1.45, -5.7], side: [-7.4, 1.35, .2], rear: [-3.6, 1.6, 5.9], nose: [-.8, 1.2, -6.2], door: [-3.4, 1.7, -1.2], high: [-4.5, 3.4, -5.2] }[shot];
    g.phys.vx = Math.min(g.phys.vx, 3);   // (slow, so a long set of pictures stays on its street)
    g.setCam(at ? 'chase' : shot, true); const draw = g.__draw ??= g.renderer.render.bind(g.renderer);
    // (the picture's own corner: the camera is put there as each frame is drawn)
    g.renderer.render = !at ? draw : (scene, cam) => { if (cam === g.camera) { const r = g.car.root; r.updateMatrixWorld(true); cam.position.copy(r.localToWorld(new V(...at))); cam.up.set(0, 1, 0); cam.lookAt(r.localToWorld(new V(0, .85, 0))); cam.updateMatrixWorld(true); } draw(scene, cam); };
  }, shot);
  await frames(14);
  await page.screenshot({ path: path.join(OUT, `${flag('tag', '')}${shot}-${size}-${time}-${style}-${quality}${weather === 'clear' ? '' : '-' + weather}.png`) });
}
console.log(`${size} ${time} ${style} ${quality}: ${JSON.stringify(await page.evaluate(() => ({ up: window.__game.hoverState?.()?.up, body: window.__game.car.shell?.group.name })))}; page errors: ${errors.length ? errors.slice(0, 3).join(' | ') : 'none'}`);
await browser.close(); process.exit(errors.length ? 1 : 0);
