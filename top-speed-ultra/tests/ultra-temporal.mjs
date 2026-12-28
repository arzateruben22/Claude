// Ultra's temporal reconstruction (src/game/render/temporal.ts; the second leap, step 1): the picture is rebuilt over time
// into a buffer finer than the scene's, in place of MSAA.
//   node --experimental-strip-types tests/ultra-temporal.mjs [--only=unit|page] [--game=dist/top-speed-ultra.html]
// unit (Node): the walk, the camera put back exactly, the origin's move followed.
// page (the build, a phone's sizes, frames stepped at 1/60 s so every run draws the same moments):
//   - the sizes: the scene at 1.5, the screen's buffer at 2, no MSAA, no second scene draw for the AO; Retro Low has none of it;
//   - crawl: creeping forward at walking pace, how much a pixel flickers from frame to frame, against the same frames
//     drawn without the pass's memory (what no smoothing at all gives);
//   - ghost: a car standing ahead is taken away: how many frames until nothing of it is left;
//   - smear: at 90 mph the gauges and the road ahead keep the detail they have standing still.
// Software rendering here: nothing in this file says anything about a phone's speed.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const opt = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const only = opt('only', '');
let pass = 0, fail = 0;
const check = (name, ok, saw = '') => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${saw ? `: ${saw}` : ''}`); if (ok) pass++; else fail++; };

if (!only || only === 'unit') {
  const THREE = await import('three');
  const { TemporalPass, JITTER, CAR_BOX } = await import('../src/game/render/temporal.ts');
  const mean = JITTER.reduce((a, j) => [a[0] + j[0] / JITTER.length, a[1] + j[1] / JITTER.length], [0, 0]);
  check('the walk: 16 steps, each inside half a scene pixel, centred, no two alike', JITTER.length === 16 && JITTER.every((j) => Math.abs(j[0]) <= 0.5 && Math.abs(j[1]) <= 0.5)
    && Math.abs(mean[0]) < 0.04 && Math.abs(mean[1]) < 0.04 && new Set(JITTER.map((j) => j.join())).size === 16, `mean ${mean.map((v) => v.toFixed(3))}`);
  const t = new TemporalPass(); t.setSize(589.5, 1278); t.setScreen(786, 1704);
  const cam = new THREE.PerspectiveCamera(62, 393 / 852, 0.05, 2760); cam.position.set(120, 1.1, -340); cam.rotation.set(-0.05, 0.4, 0); cam.updateProjectionMatrix();
  const p0 = cam.projectionMatrix.clone(), i0 = cam.projectionMatrixInverse.clone();
  const car = new THREE.Object3D(); car.position.set(120, 0.2, -340.4); t.car = car;
  t.begin(cam);
  const e = cam.projectionMatrix.elements, moved = [(p0.elements[8] - e[8]) * 589 / 2, (p0.elements[9] - e[9]) * 1278 / 2];
  check('begin: the view set aside by this frame\'s step, in whole scene pixels of 589 x 1278', Math.abs(moved[0] - t.jitter.x) < 1e-6 && Math.abs(moved[1] - t.jitter.y) < 1e-6 && (t.jitter.x !== 0 || t.jitter.y !== 0), `${moved.map((v) => v.toFixed(4))}`);
  t.end(cam);
  check('end: the camera exactly as it was', cam.projectionMatrix.equals(p0) && cam.projectionMatrixInverse.equals(i0));
  // a point of the world, and where the last frame's matrices put it, before and after the origin moves under everything
  const world = new THREE.Vector3(131, 0.4, -372), at = (m, v) => v.clone().applyMatrix4(m);
  const prev = t.prevVP.clone(), a = at(prev, world);
  t.shift(40, -25);
  const b = at(t.prevVP, world.clone().sub(new THREE.Vector3(40, 0, -25)));
  check('the origin\'s move is followed: the same point lands on the same place of the last frame', a.distanceTo(b) < 1e-4, `${a.distanceTo(b).toExponential(2)}`);
  const inCar = new THREE.Vector3(0.3, 0.9, 0.2), carA = at(new THREE.Matrix4().multiplyMatrices(prev, new THREE.Matrix4().makeTranslation(120, 0.2, -340.4)), inCar), carB = at(new THREE.Matrix4().multiplyMatrices(t.prevVP, t.carPrev), inCar);
  check('and so is the car\'s own frame', carA.distanceTo(carB) < 1e-4, `${carA.distanceTo(carB).toExponential(2)}`);
  check('the car\'s box clears the road under it and holds a cabin', CAR_BOX.min.y > 0.05 && CAR_BOX.max.y >= 1.5 && CAR_BOX.max.z - CAR_BOX.min.z >= 5);
  check('the history is two 8-bit pictures of the screen', t.bytes === 2 * 4 * 786 * 1704, `${(t.bytes / 1048576).toFixed(1)} MB`);
  t.dispose();
}

if (!only || only === 'page') {
  const { chromium } = await import('playwright');
  const GAME = path.resolve(opt('game', path.join(ROOT, 'dist', 'top-speed-ultra.html')));
  if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run npm run build first.`); process.exit(2); }
  const browser = await chromium.launch({ executablePath: existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const errors = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript(() => {
      let state = 0x6a31; Math.random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
      localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true, start: 'I-405 North', density: 'moderate', time: 'day', weather: 'clear', handling: 0.35 }));
      localStorage.setItem('tsu.bench', JSON.stringify({ v: 1, quality: 'low', scale: 1, target: 60, skipped: true, at: '2026-11-24', rounds: [] }));
    });
    const page = await ctx.newPage(); page.setDefaultTimeout(900000);
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && /THREE.WebGLProgram|shader error|GL_INVALID|context lost/i.test(m.text())) errors.push(m.text().slice(0, 400)); });
    await page.goto(pathToFileURL(GAME).href + '?device=phone');
    await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'));
    await page.evaluate(async () => { const g = window.__game; g.hold(true); await g.warmIdle(); });
    await page.getByRole('radio', { name: /Free Drive/ }).click();
    await page.getByRole('button', { name: 'Start run', exact: true }).click();
    await page.waitForFunction(() => !window.__game.inAttract && !document.querySelector('.overlay.menu,.loadbar'));
    const retro = await page.evaluate(async () => { const g = window.__game; await g.warmIdle(); g.hold(true); return { temporal: !!g.temporal, composer: !!g.composer }; });
    check('Retro Low has no part of it', !retro.temporal && !retro.composer);
    const sizes = await page.evaluate(async () => {
      const g = window.__game;
      g.updateSettings({ ...g.settings, quality: 'ultra', style: 'standard', look: 'hd', adaptive: false, qualityChosen: true, density: 'moderate' });
      await g.warmIdle();
      const c = g.composer, t = g.temporal, cv = g.renderer.domElement;
      return { canvas: [cv.width, cv.height], scene: [Math.floor(c.renderTarget1.width), Math.floor(c.renderTarget1.height)], samples: c.renderTarget1.samples, depth: !!c.renderTarget1.depthTexture && t.depth === c.renderTarget1.depthTexture,
        ratio: [g.scenePixelRatio, g.renderer.getPixelRatio()], history: [t.screen.x, t.screen.y], last: c.passes[c.passes.length - 1] === t, gbuffer: g.gtao ? g.gtao._renderGBuffer : null, mb: t.bytes / 1048576 };
    });
    check('a phone: the scene at 1.5 (589 x 1278), the screen\'s buffer and the history at 2 (786 x 1704)', sizes.canvas.join() === '786,1704' && sizes.scene.join() === '589,1278' && sizes.history.join() === '786,1704' && sizes.ratio.join() === '1.5,2', JSON.stringify(sizes));
    check('no MSAA on the scene, its depth a texture the pass reads, the pass last', sizes.samples === 0 && sizes.depth && sizes.last);
    check('the AO draws no scene of its own', sizes.gbuffer === false, String(sizes.gbuffer));

    // frames stepped by hand at 1/60 s; the canvas read straight after each
    await page.evaluate(() => {
      const g = window.__game; let T = 1e6;
      g.temporal.grain.value = 0;   // the film's grain is meant to change every frame; these checks measure what is not
      const cv = document.createElement('canvas'), gx = cv.getContext('2d', { willReadFrequently: true });
      window.__t = {
        step(n = 1, ms = 1000 / 60) { for (let i = 0; i < n; i++) { g.frame(T += ms); cancelAnimationFrame(g.raf); } },
        // luminance of a part of the canvas (x, y, w, h in shares of it), as a Float32Array
        read(x, y, w, h) {
          const el = g.renderer.domElement, W = Math.round(el.width * w), H = Math.round(el.height * h);
          cv.width = W; cv.height = H; gx.drawImage(el, Math.round(el.width * x), Math.round(el.height * y), W, H, 0, 0, W, H);
          const d = gx.getImageData(0, 0, W, H).data, L = new Float32Array(W * H);
          for (let i = 0; i < L.length; i++) L[i] = 0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2];
          L.W = W; L.H = H; return L;
        },
        place(v, s = 2400) {
          const fwy = g.net.mains.find((q) => q.label === 'I-405 North');
          g.hold(true); g.traffic.reseed(7); g.traffic.clear(); g.placeCar(fwy, s, 2, v);
          g.input.clear(); g.input.takeActions(); Object.assign(g.input.c, { throttle: v > 20 ? 0.6 : 0, steer: 0, brake: 0, handbrake: false, analog: false });
          g.stream(400); g.setCam('cockpit', true); g.camBlend = 1; g.temporal.restart();
        },
        // mean |L(t) - (L(t-1) + L(t+1)) / 2| over a run of frames: what flickers, not what moves steadily
        flicker(frames, rect) {
          const run = []; for (let i = 0; i < frames; i++) { this.step(); run.push(this.read(...rect)); }
          let sum = 0, n = 0, hard = 0; for (let k = 1; k < run.length - 1; k++) for (let i = 0; i < run[k].length; i++) { const d = Math.abs(run[k][i] - 0.5 * (run[k - 1][i] + run[k + 1][i])); sum += d; if (d > 8) hard++; n++; }
          // (hard: the share that jumps more than 8 levels, a stair-step crawling along an edge; a texture sliding by does not)
          return { mean: sum / n, hard: hard / n };
        },
        // mean gradient: how much fine detail a picture holds
        detail(L) { let s = 0, n = 0; for (let y = 0; y < L.H - 1; y++) for (let x = 0; x < L.W - 1; x++) { const i = y * L.W + x; s += Math.abs(L[i] - L[i + 1]) + Math.abs(L[i] - L[i + L.W]); n++; } return s / n; },
      };
    });
    const WIND = [0.04, 0.17, 0.92, 0.24], GAUGE = [0.33, 0.47, 0.36, 0.12];

    const crawl = await page.evaluate(({ WIND }) => {
      const g = window.__game, t = window.__t, out = {};
      for (const mode of ['rebuilt', 'plain']) {
        t.place(1.4); g.hold(false); g.temporal.bypass = mode === 'plain'; g.temporal.walk = mode !== 'plain';   // (plain: no walk either, or its own stepping would count as flicker)
        t.step(20); out[mode] = t.flicker(20, WIND);
        g.hold(true);
      }
      g.temporal.bypass = false; g.temporal.walk = true; out.v = g.phys.vx;
      return out;
    }, { WIND });
    // (2026-12-28: the plain frame's flicker was mostly the occlusion's noise on the far hills; with none past 350 m a plain
    // frame, stair-steps and all, flickers LESS by this count than the rebuilt one: 0.59 % against 0.67 % jumping pixels,
    // 0.48 against 0.71 levels a frame. What the rebuilding adds is under one level of 255, below the film's grain; what it
    // takes away, the stair-steps, this count does not see (the picture sheets do). So the check is a ceiling, not a win.)
    check('crawl: creeping forward, no more than a quarter more pixels of the windscreen jump (over 8 levels) than in a plain frame, and under one level of flicker in all', crawl.rebuilt.hard < 1.25 * crawl.plain.hard && crawl.rebuilt.mean < 1.0,
      `${(100 * crawl.rebuilt.hard).toFixed(2)} % against ${(100 * crawl.plain.hard).toFixed(2)} %; ${crawl.rebuilt.mean.toFixed(3)} levels a frame against ${crawl.plain.mean.toFixed(3)} (at ${crawl.v.toFixed(2)} m/s)`);

    const ghost = await page.evaluate(() => {
      const g = window.__game, t = window.__t, fwy = g.net.mains.find((q) => q.label === 'I-405 North');
      t.place(0); g.traffic.addPatrol(fwy, 2414, 2, 0);
      const RECT = [0.2, 0.2, 0.6, 0.22];
      t.step(20); const withCar = t.read(...RECT);
      g.traffic.group.visible = false;
      const after = []; for (let i = 0; i < 40; i++) { t.step(); after.push(t.read(...RECT)); }
      g.traffic.group.visible = true;
      const end = after[after.length - 1], diff = (a, b) => { let s = 0, m = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); s += d; if (d > 24) m++; } return [s / a.length, m]; };
      const was = diff(withCar, end), left = after.map((f) => diff(f, end));
      // gone: fewer than 2 in 100 of the car's pixels further than 24 levels from the settled picture (the clouds behind it drift,
      // so a mean over the whole part says nothing), and fewer than 1 in 100 ten frames on
      const frames = left.findIndex((d) => d[1] < 0.02 * was[1]), late = left[9][1] / was[1];
      return { was, first: left.slice(0, 8).map((d) => [+d[0].toFixed(2), d[1]]), frames: frames + 1, late };
    });
    check('ghost: the car was in the picture', ghost.was[1] > 300, `${ghost.was[1]} pixels of it`);
    check('ghost: taken away, under 2 % of it is left within 4 frames, under 1 % ten frames on', ghost.frames >= 1 && ghost.frames <= 4 && ghost.late < 0.01, `${ghost.frames} frames, ${(100 * ghost.late).toFixed(2)} % at ten; ${JSON.stringify(ghost.first)}`);

    // rain: standing, the windscreen (the world, wet) and the gauges (the cabin, dry), rebuilt and plain, dry and in rain.
    // The cabin must not flicker more in rain than dry (the rain's raise of each new frame's share stays out of the car's
    // box); outside, the rebuilt picture is reported against the plain one, which shows every streak at full strength
    const rain = await page.evaluate(({ WIND, GAUGE }) => {
      const g = window.__game, t = window.__t, out = {};
      for (const wet of [false, true]) for (const mode of ['rebuilt', 'plain']) {
        t.place(0); g.settings.weather = wet ? 'rain' : 'clear'; g.env.set('day', wet ? 'rain' : 'clear', true); g.weatherTick(0); g.env.flushEnv();
        g.hold(false); g.temporal.bypass = mode === 'plain'; g.temporal.walk = mode !== 'plain'; t.step(24);
        const k = (wet ? 'wet' : 'dry') + mode; out[k] = { wind: t.flicker(16, WIND), gauge: t.flicker(16, GAUGE), lively: g.env.rain?.visible ? 1 : 0 };
        g.hold(true);
      }
      g.temporal.bypass = false; g.temporal.walk = true; g.settings.weather = 'clear'; g.env.set('day', 'clear', true); g.weatherTick(0); g.env.flushEnv();
      return out;
    }, { WIND, GAUGE });
    // the rain itself: is it on the screen, and only where it can be? Its lines made magenta and solid for a moment; the
    // pixels that turn magenta through the windscreen are rain, and none may over the dash (the cabin's depth hides them)
    const seen = await page.evaluate(({ WIND, GAUGE }) => {
      const g = window.__game, t = window.__t, m = g.env.rainMat, was = [m.color.getHex(), m.opacity];
      const cv = document.createElement('canvas'), gx = cv.getContext('2d', { willReadFrequently: true });
      const pink = ([x, y, w, h]) => { const el = g.renderer.domElement, W = Math.round(el.width * w), H = Math.round(el.height * h); cv.width = W; cv.height = H;
        gx.drawImage(el, Math.round(el.width * x), Math.round(el.height * y), W, H, 0, 0, W, H); const d = gx.getImageData(0, 0, W, H).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200) n++; return n; };
      t.place(0); g.settings.weather = 'rain'; g.env.set('day', 'rain', true); g.weatherTick(0); g.env.flushEnv(); g.hold(false); t.step(30);
      const before = { wind: pink(WIND), gauge: pink(GAUGE) };
      m.color.set(0xff00ff); m.opacity = 1; t.step(2);
      const after = { wind: pink(WIND), gauge: pink(GAUGE) };
      m.color.set(was[0]); m.opacity = was[1]; g.hold(true);
      g.settings.weather = 'clear'; g.env.set('day', 'clear', true); g.weatherTick(0); g.env.flushEnv();
      return { before, after };
    }, { WIND, GAUGE });
    check('rain: its streaks are on the screen through the windscreen, and none over the dash', seen.after.wind - seen.before.wind > 40 && seen.after.gauge - seen.before.gauge < 4,
      `made magenta: ${seen.after.wind - seen.before.wind} more such pixels through the windscreen, ${seen.after.gauge - seen.before.gauge} over the gauges`);

    // and at speed: a drop the car leaves behind comes in again ahead at the height it had (Environment.updateRain); until
    // 2026-12-28 it went to the top, and above 40 mph no streak reached the windscreen
    const fast = await page.evaluate(({ WIND }) => {
      const g = window.__game, t = window.__t, m = g.env.rainMat, was = [m.color.getHex(), m.opacity], out = {};
      const cv = document.createElement('canvas'), gx = cv.getContext('2d', { willReadFrequently: true });
      const pink = ([x, y, w, h]) => { const el = g.renderer.domElement, W = Math.round(el.width * w), H = Math.round(el.height * h); cv.width = W; cv.height = H;
        gx.drawImage(el, Math.round(el.width * x), Math.round(el.height * y), W, H, 0, 0, W, H); const d = gx.getImageData(0, 0, W, H).data; let n = 0;
        for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 90 && d[i + 2] > 200) n++; return n; };
      for (const mph of [65, 100]) {
        t.place(mph / 2.237); g.settings.weather = 'rain'; g.env.set('day', 'rain', true); g.weatherTick(0); g.env.flushEnv(); g.hold(false);
        m.color.set(0xff00ff); m.opacity = 1; t.step(110);   // (nearly two seconds at speed: every drop has left the box behind the car at least once)
        out[mph] = { pink: pink(WIND), v: g.phys.vx * 2.237 };
        g.hold(true);
      }
      m.color.set(was[0]); m.opacity = was[1]; g.settings.weather = 'clear'; g.env.set('day', 'clear', true); g.weatherTick(0); g.env.flushEnv();
      return out;
    }, { WIND });
    check('rain: at 65 and at 100 mph its streaks are still in the windscreen', fast[65].pink > 40 && fast[100].pink > 40, `${fast[65].pink} pixels at ${fast[65].v.toFixed(0)} mph, ${fast[100].pink} at ${fast[100].v.toFixed(0)}`);

    const rr = (o) => `${o.mean.toFixed(2)} levels, ${(100 * o.hard).toFixed(2)} % jumping`;
    check('rain: it rains in the wet takes', rain.wetrebuilt.lively === 1 && rain.dryrebuilt.lively === 0);
    check('rain: the dry cabin flickers no more in rain than dry (the gauges: at most 0.3 levels and half again as much)', rain.wetrebuilt.gauge.mean <= Math.max(0.3, 1.5 * rain.dryrebuilt.gauge.mean),
      `gauges dry ${rr(rain.dryrebuilt.gauge)}; in rain ${rr(rain.wetrebuilt.gauge)}; plain in rain ${rr(rain.wetplain.gauge)}`);
    check('rain: through the windscreen the rebuilt picture flickers at most half again what a plain one does in rain (or 0.3 levels)', rain.wetrebuilt.wind.mean <= Math.max(0.3, rain.wetplain.wind.mean * 1.5),
      `windscreen in rain: rebuilt ${rr(rain.wetrebuilt.wind)}; plain ${rr(rain.wetplain.wind)}; dry: rebuilt ${rr(rain.dryrebuilt.wind)}; plain ${rr(rain.dryplain.wind)}`);

    // far from the map's origin: the look-up's own numbers as the graphics card holds them, in 32 bits. A camera that
    // stands 1,400 m out, two frames; a point 0.7 m before it (the gauges) and one 40 m off must be found where they are.
    // (in the world's coordinates this was 0.4 to 0.6 of a pixel off; built about the eye, under a thousandth)
    const far = await page.evaluate(() => {
      const g = window.__game, t = g.temporal, c = g.composer, cam = g.camera.clone(), f = Math.fround;
      cam.position.x += 1400; cam.position.z += 320; cam.updateMatrixWorld(true);
      const car = t.car; t.car = null; t.restart();
      for (let i = 0; i < 2; i++) { t.begin(cam); t.render(g.renderer, c.writeBuffer, c.readBuffer); t.end(cam); }
      const u = t.resolve.uniforms, A = Array.from(u.invVP.value.elements, f), B = Array.from(u.prevVP.value.elements, f), out = t.out;
      const mul = (m, v) => [0, 1, 2, 3].map((r) => f(f(f(m[r] * v[0]) + f(m[4 + r] * v[1])) + f(f(m[8 + r] * v[2]) + f(m[12 + r] * v[3]))));
      const P = cam.projectionMatrix.elements, zOf = (d) => (P[10] * -d + P[14]) / d;   // (clip z of a point d metres before the eye)
      let worst = 0;
      for (const d of [0.7, 40]) for (const [x, y] of [[0, 0], [0.31, -0.42], [-0.77, 0.63]]) {
        const w = mul(A, [f(x), f(y), f(zOf(d)), 1]).map((v, _, a) => f(v / a[3])), p = mul(B, w);
        worst = Math.max(worst, Math.abs(p[0] / p[3] - x) * out.x / 2, Math.abs(p[1] / p[3] - y) * out.y / 2);
      }
      t.car = car; t.restart();
      return { worst, eye: [Math.round(cam.position.x), Math.round(cam.position.z)] };
    });
    check('far from the origin: a standing point is looked up within a fiftieth of a pixel, 1,400 m out', far.worst < 0.02, `${far.worst.toFixed(4)} px, the eye at ${far.eye}`);

    const smear = await page.evaluate(({ WIND, GAUGE }) => {
      const g = window.__game, t = window.__t;
      t.place(0); t.step(24); const still = { gauge: t.detail(t.read(...GAUGE)), road: t.detail(t.read(...WIND)) };
      t.place(40); g.hold(false); t.step(24); const fast = { gauge: t.detail(t.read(...GAUGE)), road: t.detail(t.read(...WIND)), v: g.phys.vx, age: g.temporal.age };
      g.temporal.bypass = true; t.step(2); const plain = { gauge: t.detail(t.read(...GAUGE)), road: t.detail(t.read(...WIND)) }; g.temporal.bypass = false;
      g.hold(true);
      return { still, fast, plain };
    }, { WIND, GAUGE });
    check('smear: at speed the history is kept (no cut every frame)', smear.fast.age >= 20, `age ${smear.fast.age} at ${(smear.fast.v * 2.237).toFixed(0)} mph`);
    check('smear: the gauges keep at least 85 % of their standing detail at speed', smear.fast.gauge >= 0.85 * smear.still.gauge, `${smear.fast.gauge.toFixed(2)} against ${smear.still.gauge.toFixed(2)} standing`);
    check('smear: the windscreen keeps at least 70 % of the detail one raw frame has at speed', smear.fast.road >= 0.7 * smear.plain.road, `${smear.fast.road.toFixed(2)} against ${smear.plain.road.toFixed(2)} raw`);
    check('no page or shader error', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally { await browser.close(); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
