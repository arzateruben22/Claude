// node tests/ultra-fast-road.mjs [game.html]
// (2026-12-29, the owner's iPhone at 280 mph on Ultra: "it did get a little laggy when I hit this speed right here") The OC
// Hypercar's Founder Edition on a phone's Ultra, chase view, a low sun ahead:
//   1. a drive from 110 to 280 mph draws with no program for the first time (a phone's chip finishes one at its first draw:
//      the streaks' was at 140 and the flames' at 152, in the middle of the drive);
//   2. from behind, what the body hides of the cabin is not drawn; from the seat all of it is, and nothing of the shadow goes;
//   3. at sunset no car past the ends of the sun's shadow map is drawn into it, and none inside it is left out.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const html = process.argv[2] ?? 'dist/top-speed-ultra.html';
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(600000); page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => {
    const P = WebGL2RenderingContext.prototype, drawn = window.__drawn = new Set(), use = P.useProgram; let cur = null;
    P.useProgram = function (p) { cur = p; return use.call(this, p); };
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const f = P[k]; P[k] = function (...a) { if (cur) drawn.add(cur); return f.apply(this, a); }; }
    if (localStorage.getItem('tsu.settings')) return;
    localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'ultra', style: 'standard', adaptive: false, qualityChosen: true, owner: true, start: 'I-405 North', density: 'moderate', time: 'sunset', weather: 'clear' }));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'ultra', scale: 1, target: 60, skipped: true, at: '2026-12-15', rounds: [] }));
    localStorage.setItem('tsu.ownerCar', 'oc-hyper'); localStorage.setItem('tsu.founderReveal', '1');
  });
  await page.goto(pathToFileURL(resolve(html)).href + '#owner', { waitUntil: 'domcontentloaded' }); await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
  await page.evaluate(() => { const g = window.__game; g.updateSettings({ ...g.settings, owner: true }); g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); });
  await page.getByRole('radio', { name: /Free Drive/ }).evaluate((e) => e.click()); const b = page.getByRole('button', { name: 'Start run', exact: true }); await b.waitFor(); await b.evaluate((e) => e.click());
  await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar')); await page.evaluate(() => window.__game.warmIdle());
  const r = await page.evaluate(() => {
    const g = window.__game, MPH = 2.236936, D = window.__drawn, raf = window.requestAnimationFrame; g.endIntro?.('test'); cancelAnimationFrame(g.raf); window.requestAnimationFrame = () => 0; g.setCam('chase'); g.camBlend = 1; g.input.clear();
    let now = performance.now(); const update = g.input.update, frame = (mph) => { now += 33; g.phys.vx = mph / MPH; g.input.update = () => { g.autopilot(g.input.c, mph / MPH); }; g.frame(now); g.input.update = update; };
    g.placeCar(g.findMain('I-405 North'), 9000, 1, 110 / MPH); g.apLane = 1; g.stream(300);
    for (let i = 0; i < 14; i++) frame(110);                      // (the road as it is driven, before the speed)
    const had = D.size, fresh = []; for (const v of [130, 140, 146, 150, 152, 156, 165, 180, 200, 230, 260, 280, 280, 280, 280]) { const n = D.size; frame(v); if (D.size > n) fresh.push(`${v} mph: ${D.size - n}`); }
    const o = { had, fresh, lit: g.fire.state.level, car: g.driving, behind: g.car.buriedParts, calls: g.perfCalls };
    let dark = 0; g.car.root.traverse((m) => { if (m.castShadow && m.isMesh && !m.layers.isEnabled(0)) dark++; }); o.dark = dark;
    // the sun's map: a car anywhere within 900 m of yours, a place every 6 m, against the map's own box and depth with 12 m to spare (a truck)
    const T = g.traffic, cam = g.env.sun.shadow.camera, V = g.camera.position.constructor, v = new V(), near = g.car.root.position; let inside = 0, missed = 0, asked = 0, places = 0; cam.updateMatrixWorld(true);
    for (let dx = -900; dx <= 900; dx += 6) for (let dz = -900; dz <= 900; dz += 6) {
      const says = T.sunBox(dx, dz); places++; if (says) asked++;
      v.set(near.x + dx, near.y, near.z + dz).applyMatrix4(cam.matrixWorldInverse);
      if (Math.abs(v.x) < cam.right + 12 && Math.abs(v.y) < cam.top + 12 && -v.z > cam.near - 12 && -v.z < cam.far + 12) { inside++; if (!says) missed++; }
    }
    o.places = places; o.inside = inside; o.missed = missed; o.asked = asked;
    const far = g.env.lampDir, k = Math.hypot(far.x, far.z); o.sun = [Math.asin(far.y) * 57.3, T.sunBox((far.x / k) * 400, (far.z / k) * 400), T.sunBox((far.x / k) * 60, (far.z / k) * 60)];
    g.setCam('cockpit'); g.camBlend = 1; frame(280); frame(280); o.seat = g.car.buriedParts; g.setCam('chase'); g.camBlend = 1; frame(280); frame(280); o.again = g.car.buriedParts;
    window.requestAnimationFrame = raf; return o;
  });
  console.log(JSON.stringify(r));
  assert.equal(r.car, 'oc-hyper'); assert.equal(r.lit, 1);
  assert.deepEqual(r.fresh, [], 'a program drawn with for the first time at speed'); console.log(`PASS  110 to 280 mph: no program's first draw (${r.had} had been drawn with before)`);
  assert.ok(r.behind >= 40 && r.again === r.behind && r.seat === 0 && r.dark === 0, JSON.stringify(r)); console.log(`PASS  from behind ${r.behind} hidden parts of the cabin are not drawn, none of them throws a shadow; from the seat all are drawn`);
  assert.ok(r.missed === 0 && r.inside > 0 && r.sun[1] === false && r.sun[2] === true, JSON.stringify(r)); console.log(`PASS  sun ${r.sun[0].toFixed(0)} degrees up: of ${r.places} places round the car ${r.asked} are drawn into its map, all ${r.inside} that it can see among them, none from 400 m up-sun`);
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
