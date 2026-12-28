// The cabin's own shadow of the sun (src/game/render/cabinShade.ts; Ultra graphics, the second leap, step 2).
//   node --experimental-strip-types tests/ultra-cabin.mjs [--only=unit|page] [--game=dist/top-speed-ultra.html]
// unit (Node): three's shader chunks still hold the lines it rewrites; a material is patched once, see-through ones never;
//   a toon shader (Retro's twin of a cabin material) is left as it was;
//   nothing is held before the first frame.
// page (the build, a phone's sizes, frames stepped at 1/60 s):
//   - Retro Low has no part of it; Ultra from the seat has it, 3 MB;
//   - on a straight road the car is not drawn for it every frame;
//   - it changes the cabin's picture (against the sun's big map alone) at noon;
//   - given back (a walk), it returns with the next frame from the seat.
// Software rendering here: nothing in this file says anything about a phone's speed.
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
  const { CabinShade, cabinReceives, cabinChunksFit, SHELL } = await import('../src/game/render/cabinShade.ts');
  check('three\'s chunks still hold the two lines it rewrites', cabinChunksFit());
  const lit = new THREE.MeshStandardMaterial(), glass = new THREE.MeshPhysicalMaterial({ transparent: true, opacity: 0.1 }), flat = new THREE.MeshBasicMaterial();
  const root = new THREE.Group(); for (const m of [lit, glass, flat, lit]) root.add(new THREE.Mesh(new THREE.BoxGeometry(), m));
  const before = [glass.onBeforeCompile, flat.onBeforeCompile];
  cabinReceives(root); const hook = lit.onBeforeCompile; cabinReceives(root);
  check('a lit material is patched once; glass and unlit ones are left alone', lit.onBeforeCompile === hook && /cabin/.test(lit.customProgramCacheKey()) && glass.onBeforeCompile === before[0] && flat.onBeforeCompile === before[1]);
  const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
  lit.onBeforeCompile(sh, null);
  check('the patch lands in both shaders', /cabinMatrix \* cabinW/.test(sh.vertexShader) && /vec4\( cabinSun, 0\.0 \)/.test(sh.vertexShader) && /directLight\.color \*= cabinLit/.test(sh.fragmentShader) && /float cabinShade\(\)/.test(sh.fragmentShader) && 'cabinMap' in sh.uniforms);
  // the Retro style's toon twin runs the same hook on a toon shader (render/style.ts hookFits): it must come out untouched
  const toon = { uniforms: {}, vertexShader: THREE.ShaderLib.toon.vertexShader, fragmentShader: THREE.ShaderLib.toon.fragmentShader };
  lit.onBeforeCompile(toon, null);
  check('on a toon shader (the Retro style\'s twin) the patch does nothing', toon.vertexShader === THREE.ShaderLib.toon.vertexShader && toon.fragmentShader === THREE.ShaderLib.toon.fragmentShader && !('cabinMap' in toon.uniforms));
  const c = new CabinShade();
  check('nothing is held before the first frame, and off it lights nothing differently', c.bytes() === 0 && !c.on && sh.uniforms.cabinOn.value === 0 && sh.uniforms.cabinSun.value.length() === 0 && SHELL > 1.2 && SHELL < 2.5);
  c.dispose();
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
      localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'retro', v: 6, adaptive: false, qualityChosen: true, start: 'I-405 North', density: 'light', time: 'day', weather: 'clear', handling: 0.35 }));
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
    await page.evaluate(() => {
      const g = window.__game; let T = 1e6;
      const cv = document.createElement('canvas'), gx = cv.getContext('2d', { willReadFrequently: true });
      window.__c = {
        step(n = 1, ms = 1000 / 60) { cancelAnimationFrame(g.raf); for (let i = 0; i < n; i++) { g.frame(T += ms); cancelAnimationFrame(g.raf); } },
        read(x, y, w, h) {
          const el = g.renderer.domElement, W = Math.round(el.width * w), H = Math.round(el.height * h);
          cv.width = W; cv.height = H; gx.drawImage(el, Math.round(el.width * x), Math.round(el.height * y), W, H, 0, 0, W, H);
          const d = gx.getImageData(0, 0, W, H).data, L = new Float32Array(W * H);
          for (let i = 0; i < L.length; i++) L[i] = 0.2126 * d[4 * i] + 0.7152 * d[4 * i + 1] + 0.0722 * d[4 * i + 2];
          return L;
        },
        place(time) {
          const fwy = g.net.mains.find((q) => q.label === 'I-405 North');
          g.hold(true); g.traffic.reseed(7); g.placeCar(fwy, 2400, 2, 30);
          g.input.clear(); g.input.takeActions(); Object.assign(g.input.c, { throttle: 0.5, steer: 0, brake: 0, handbrake: false, analog: false });
          g.settings.time = time; g.env.set(time, 'clear', true); g.weatherTick(0); g.env.flushEnv(); g.stream(400);
          g.setCam('cockpit', true); g.camBlend = 1; g.hold(false);
        },
      };
    });
    const retro = await page.evaluate(async () => { const g = window.__game; await g.warmIdle(); window.__c.place('day'); window.__c.step(6, 100); return { on: g.cabinShade.on, bytes: g.cabinShade.bytes(), draws: g.cabinShade.draws }; });
    check('Retro Low has no part of it', !retro.on && retro.bytes === 0 && retro.draws === 0, JSON.stringify(retro));
    const ultra = await page.evaluate(async () => {
      const g = window.__game, c = g.cabinShade;
      g.updateSettings({ ...g.settings, quality: 'ultra', style: 'standard', look: 'hd', adaptive: false, qualityChosen: true, density: 'light' });
      await g.warmIdle(); window.__c.place('day'); window.__c.step(10, 100);
      if (g.temporal) g.temporal.grain.value = 0;
      const d0 = c.draws; window.__c.step(60);
      return { on: c.on, mb: c.bytes() / 1048576, straight: c.draws - d0, mph: Math.round(g.phys.speed * 2.237) };
    });
    check('Ultra from the seat has it: one depth picture, 3 MB', ultra.on && Math.abs(ultra.mb - 3) < 0.01, JSON.stringify(ultra));
    check('on a straight road the car is drawn for it at most every fourth frame', ultra.straight >= 3 && ultra.straight <= 15, `${ultra.straight} draws in 60 frames at ${ultra.mph} mph`);
    // how often the car is drawn for it: straight at 65 and at 150 mph, and through the freeway's first bend (15 degrees in 100 m)
    const rate = await page.evaluate(() => {
      const g = window.__game, c = g.cabinShade, C = window.__c, fwy = g.net.mains.find((q) => q.label === 'I-405 North'), out = {};
      for (const [name, s, v] of [['straight65', 2400, 29], ['straight150', 2400, 67]]) {
        g.hold(true); g.placeCar(fwy, s, 2, v); g.stream(400); g.hold(false); C.step(10, 100);
        const d0 = c.draws; C.step(120); out[name] = { draws: c.draws - d0, mph: Math.round(g.phys.speed * 2.237) };
      }
      // a bend (the car here is not steered, so the sun is turned in the car's frame instead: 0.075 degrees a frame, as the
      // freeway's first bend, 15 degrees in 100 m, at 65 mph): 120 calls with the game's own arguments
      const sun = g.env.sunDir.clone(), d1 = c.draws, ax = sun.clone().set(0, 1, 0);
      for (let i = 1; i <= 120; i++) c.update(g.renderer, g.car.body, sun.clone().applyAxisAngle(ax, i * 0.075 * Math.PI / 180), g.car.wheelTurn, g.car.armsMark, g.car.shapeRev, 1);
      out.bend65 = { draws: c.draws - d1 };
      c.stale();
      return out;
    });
    check('in 120 frames (2 s at 60 a second) the car is drawn for it: straight at 65 and 150 mph under 20 times, in a bend at most every second frame', rate.straight65.draws < 20 && rate.straight150.draws < 20 && rate.bend65.draws >= 30 && rate.bend65.draws <= 61, JSON.stringify(rate));
    const dusk = await page.evaluate(() => {
      const g = window.__game, c = g.cabinShade, C = window.__c;
      C.place('day'); C.step(10, 100); C.step(30);
      const a = C.read(0.1, 0.5, 0.8, 0.3);
      c.debug = 2; C.step(30); const b = C.read(0.1, 0.5, 0.8, 0.3);
      c.debug = 0; C.step(30); const a2 = C.read(0.1, 0.5, 0.8, 0.3);
      let big = 0, same = 0; for (let i = 0; i < a.length; i++) { if (Math.abs(a[i] - b[i]) > 12) big++; if (Math.abs(a[i] - a2[i]) > 12) same++; }
      return { share: 100 * big / a.length, noise: 100 * same / a.length, sun: g.env.sunDir.toArray().map((v) => +v.toFixed(2)) };
    });
    check('at noon it changes the cabin\'s picture: over 2 % of the wheel and lower dash by more than 12 levels, and three times what two takes of the same differ by', dusk.share > 2 && dusk.share > 3 * dusk.noise, JSON.stringify(dusk));
    const away = await page.evaluate(() => {
      const g = window.__game, c = g.cabinShade, C = window.__c;
      g.setCam('chase', true); g.camBlend = 1; C.step(4); const chase = c.on;
      g.setCam('cockpit', true); g.camBlend = 1; C.step(4); const seat = c.on;
      c.release(); const freed = c.bytes(); C.step(2);
      return { chase, seat, freed, back: c.bytes() / 1048576, on: c.on };
    });
    check('it stays from behind the car (the cabin shows through the glass) and from the seat again', away.chase && away.seat, JSON.stringify(away));
    check('given back, it holds nothing; the next frame from the seat makes it again', away.freed === 0 && Math.abs(away.back - 3) < 0.01 && away.on);
    check('no page or shader error', errors.length === 0, errors.slice(0, 3).join(' | '));
  } finally { await browser.close(); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
