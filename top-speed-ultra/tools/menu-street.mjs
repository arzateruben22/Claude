// The pictures behind Race on the main menu (src/ui/menu/art/): the neon street with nobody on it, and each car from behind,
// cut out, so the menu can stand the player's own car, in its own paint, on the street without drawing a live scene.
//
//   node tools/menu-street.mjs street <game.html> <out dir>     street.png: Lincoln Avenue at night, wet, no car, no rain
//                             (a spare: the menu ships the frames of `loop`)
//   node tools/menu-street.mjs cars <game.html> <out dir> [--only=rossini-gt]
//                             <id>-rgb.png   the car from behind in WHITE paint (a fitted body in its own colour)
//                             <id>-cut.png   its silhouette, <id>-paint.png  where the paint is
//   node tools/menu-street.mjs loop <game.html> <out dir> [--n=256] [--step=0.3048] [--back=-24] [--at=0,30]
//                             the same street driven down, f000.jpg on: one picture every `step` metres, the car and the rain
//                             hidden, nobody else on the road; and once more with --big --at=37.5: still.jpg, the picture's first frame, larger (then: python3 tools/menu-street.py loop <out dir> src/ui/menu/art)
//   python3 tools/menu-street.py <out dir> src/ui/menu/art      the small WebP files the menu ships
//
// Everything is drawn by the game itself (its street, its showroom stage). Run it after a change to a car's shape.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [mode, game, out] = process.argv.slice(2), only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
if (!['street', 'cars', 'loop'].includes(mode) || !game || !out) throw Error('usage: menu-street.mjs street|cars|loop <game.html> <out dir>');
mkdirSync(out, { recursive: true });
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const big = process.argv.includes('--big') ? 4 / 3 : 1, loop = mode === 'loop', street = mode === 'street' || loop, num = (k, d) => Number((process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1]);
  const ctx = await browser.newContext({ viewport: loop ? { width: 1440 * big, height: 810 * big } : street ? { width: 1440, height: 1080 } : { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  await ctx.addInitScript((s) => {
    localStorage.setItem('tsu.settings', JSON.stringify(s));
    localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: s.quality, scale: 1, target: 60, skipped: true, at: '2026-12-22', rounds: [] }));
  }, { quality: (process.argv.find((a) => a.startsWith('--quality=')) ?? '').slice(10) || (mode === 'street' ? 'ultra' : 'high'), style: 'standard', look: 'hd', v: 6, qualityChosen: true, adaptive: false, start: 'Anaheim: Harbor Blvd', density: 'light', time: 'night', weather: 'rain', handling: 0.35 });
  const page = await ctx.newPage();
  page.setDefaultTimeout(1200000);
  page.on('pageerror', (e) => console.log('page error', String(e)));
  await page.goto(pathToFileURL(path.resolve(game)).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  if (street) {
    await page.addStyleTag({ content: '.app > :not(.stage){visibility:hidden!important}' });
    await page.evaluate(() => { const g = window.__game; g.start('free', 'Anaheim: Harbor Blvd', null, { explicitStart: true }); });
    await page.waitForFunction(() => window.__game.inAnaheim && !window.__game.inAttract && !document.querySelector('.loadbar'), null, { timeout: 1200000, polling: 500 });
    const cam = await page.evaluate(() => {
      const g = window.__game; g.setPaused(true);
      const q = g.city.graph.locate(-7716, -12917, 1.85);
      g.traffic.cars.length = 0;
      g.placeCar(q.path, Math.max(2, q.s - 10), q.path.laneOf(q.d), 0);
      g.stream(25); g.setCam('chase');
      g.setPaused(false); g.fastForward(1.5, {}, 0); g.setPaused(true); g.stream(25);
      g.env.set('night', 'rain', true); g.env.flushEnv();
      return true;
    });
    if (loop) {
      // the frames: the game's own loop is stopped and run by hand, the car set down a step further each time
      const n = num('n', 256), step = num('step', 0.3048), at = (process.argv.find((a) => a.startsWith('--at=')) ?? '').slice(5), list = at ? at.split(',').map(Number) : [...Array(n).keys()];
      console.log(await page.evaluate(([back, d]) => {
        const g = window.__game, q = g.city.graph.locate(-7716, -12917, 1.85);
        window.__loop = { path: q.path, s: q.s - back, lane: q.path.laneOf(q.d), now: performance.now() };
        cancelAnimationFrame(g.raf); const raf = window.requestAnimationFrame; window.requestAnimationFrame = (f) => (f === g.frame ? 0 : raf(f));
        const was = g.composer.render.bind(g.composer);
        g.composer.render = (dt) => { if (g.env.rainLines) g.env.rainLines.visible = false; for (const o of g.car.root.children) if (o !== g.car.pool) o.visible = false; was(dt); };
        return JSON.stringify({ road: q.path.label, s: q.s, len: q.path.len, lane: window.__loop.lane, d });
      }, [num('back', -24), step]));
      for (const i of [list[0], ...list]) {                          // (the first one twice: its programs and maps)
        const t = Date.now();
        await page.evaluate(([i, step]) => {
          const g = window.__game, L = window.__loop; g.traffic.cars.length = 0;
          g.placeCar(L.path, L.s + i * step, L.lane, 0); g.stream(25);
          g.time = 100 + i / 60; g.last = L.now;
          g.car.update(0, 1, g.phys, false, g.time, g.path); g.updateCamera(1); g.updateCamera(1); g.updateCamera(1);
          g.frame(L.now);                                          // (one time for all: the film grain stands still)
        }, [i, step]);
        await page.screenshot({ path: path.join(out, `${big > 1 ? 'still' : 'f' + String(i).padStart(3, '0')}.jpg`), quality: 88, clip: { x: Math.round(292 * big), y: Math.round(3 * big), width: Math.round(893 * big), height: Math.round(801 * big) } });
        console.log(i, Date.now() - t, 'ms');
      }
      await browser.close(); process.exit(0);
    }
    const frames = async (n) => { const f = await page.evaluate(() => window.__game.frames); await page.waitForFunction((t) => window.__game.frames >= t, f + n, { timeout: 1200000, polling: 250 }); };
    await frames(8);
    for (const [name, car] of [['street-with-car', true], ['street', false]]) {
      await page.evaluate((car) => {
        const g = window.__game; g.car.root.visible = car; g.traffic.cars.length = 0;
        const hide = () => { if (g.env.rainLines) g.env.rainLines.visible = false; g.car.root.visible = car; };   // (the menu rains by itself)
        const was = g.composer.render.bind(g.composer); g.composer.render = (dt) => { hide(); was(dt); };
      }, car);
      await frames(5);
      await page.screenshot({ path: path.join(out, `${name}.png`) });
    }
    const pose = await page.evaluate(() => {
      const g = window.__game, c = g.camera, r = g.car.root; c.updateMatrixWorld(); r.updateMatrixWorld();
      const M = r.matrixWorld.clone().invert().multiply(c.matrixWorld);
      return { fov: c.fov, aspect: c.aspect, m: M.elements, car: g.carId, road: g.path.label };
    });
    writeFileSync(path.join(out, 'pose.json'), JSON.stringify(pose)); console.log(JSON.stringify(pose), cam);
  } else {
    const ids = (await page.evaluate(() => window.__game.shippedCars)).filter((id) => !only.length || only.includes(id));
    for (const id of ids) {
      const shots = await page.evaluate(async (id) => {
        const g = window.__game, show = g.shippedShow(id), body = !!show.body;
        if (!body) show.paint = 0xffffff;
        const stage = g.buildStage(show, 'high'), scene = stage.scene, cam = stage.camera, car = stage.car;
        const cv = document.createElement('canvas'); cv.width = 960; cv.height = 640;
        const lights = scene.children.find((o) => o.isMesh && o.material?.type === 'MeshBasicMaterial'), Basic = lights.material.constructor;
        // the street's camera: behind the car, a little over its roof, aimed at its middle
        cam.updateProjectionMatrix = function () { this.fov = 19; Object.getPrototypeOf(this).updateProjectionMatrix.call(this); };
        const pose = stage.pose; stage.pose = (t, k) => { const p = pose(t, k); cam.position.set(0, 2.45, 7.75); cam.lookAt(0, id === 'oc_monarch' ? 0.8 : 0.54, 0);   cam.updateProjectionMatrix(); return p; };
        // the car alone: no room, no table, no floor
        scene.background.setHex(0); scene.fog = null;
        const table = car.parent;
        for (const o of scene.children) if (o.isMesh && o !== table) o.visible = false;
        for (const o of table.children) if (o !== car) o.visible = false;
        car.traverse((o) => { if (o.name === 'contact-shadow' || o.name === 'halo-pool' || o.name === 'monarch-pool' || (o.material?.blending === 2)) o.visible = false; });
        const kit = car.userData.materials ?? {}, tail = kit.tail; if (tail?.userData.levels) tail.userData = { ...tail.userData, levels: [Math.max(...tail.userData.levels), Math.max(...tail.userData.levels)] };
        await g.renderer.compileAsync(scene, cam);
        const take = async () => { for (let i = 0; i < 40; i++) { if (g.drawStage(stage, 1.7, 'wake', cv, true)) { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let s = 0; for (let k = 0; k < d.length; k += 4) s += d[k] + d[k + 1] + d[k + 2]; if (s > 1e5) return cv.toDataURL('image/png'); } await new Promise((r) => requestAnimationFrame(r)); } return ''; };
        const rgb = await take();
        const white = new Basic({ color: 0xffffff, toneMapped: false, side: 2 }), black = new Basic({ color: 0x000000, toneMapped: false, side: 2 });
        const was = []; car.traverse((o) => { if (o.isMesh) was.push([o, o.material, o.name]); });
        for (const [o] of was) o.material = white;
        const cut = await take();
        const paints = new Set([kit.paint].filter(Boolean)), names = [];
        for (const [o, m, n] of was) { const p = paints.has(m) || /^paint/i.test(n) || /^paint/i.test(m?.name ?? ''); names.push((p ? '*' : '') + n + ':' + (m?.name ?? '')); const glass = /glass/i.test(n); o.visible = o.visible && !glass; o.material = p ? white : black; }
        const paint = body ? '' : await take();
        stage.dispose();
        return { rgb, cut, paint, names };
      }, id);
      for (const k of ['rgb', 'cut', 'paint']) if (shots[k]) writeFileSync(path.join(out, `${id}-${k}.png`), Buffer.from(shots[k].split(',')[1], 'base64'));
      console.log(id, shots.names.join(' '));
    }
  }
} finally { await browser.close(); }
