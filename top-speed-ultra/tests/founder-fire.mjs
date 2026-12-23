// Founder Fire: the flames behind the OC Hypercar's Founder Edition past 150 mph (src/game/vehicle/FounderFire.ts; owner,
// 2026-12-21; owner-refs/briefs/founder-flames-emblem-2026-12-21.md, part A).
//
//   npm run build && node tests/founder-fire.mjs            both parts
//   node tests/founder-fire.mjs --quick                     the first part alone (Node, a few seconds, no browser)
//   GAME_HTML=<another build> node tests/founder-fire.mjs
//   node tests/founder-fire.mjs --high                      also one frame on High (a minute or more in SwiftShader)
//   node tests/founder-fire.mjs '--check=strobing|costs'    only the checks whose names contain one of these texts
//
// 1. IN NODE, the fire on a made-up car: it lights at 150 mph and not at 149; it stays lit slowing to 146 and is out 0.8 s
//    after 144; no flicker around the line; its path is the road the car drove, 12 m of it at 150 and 30 m past 250; a hop
//    leaves a gap; a reset leaves nothing; no Math.random; next to nothing allocated a frame; the light it throws swings
//    under three times a second and by little.
// 2. IN THE BUILT GAME (headless Chromium, SwiftShader, the phone's Retro Low unless a check says otherwise, on a virtual
//    clock): only the Founder Edition has it (every other car and the earned standard Hypercar have nothing of it in the
//    scene); Settings' switch; the lighting speeds on the real physics; the same seeded drive with it on and off is the same
//    drive to the last bit; what it costs to draw; nothing left behind after many lightings and many switches; from the seat
//    not one pixel of it over the middle 60 % of the view; how much the picture's brightness swings; reduced motion.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const GAME = process.env.GAME_HTML ? path.resolve(process.env.GAME_HTML) : path.join(ROOT, 'dist', 'top-speed-ultra.html');
const quick = process.argv.includes('--quick'), high = process.argv.includes('--high'), allocOnly = process.argv.includes('--alloc');
const MPH = 2.236936, DT = 1 / 120;
let fails = 0, passes = 0;
const only = (process.argv.find((a) => a.startsWith('--check=')) ?? '').slice(8);   // (only the checks whose names contain one of these texts, separated by |)
const check = async (name, fn) => {
  if (only && !only.split('|').some((c) => name.includes(c))) return;
  const t0 = Date.now();
  try { const note = (await fn()) ?? ''; passes++; console.log(`  PASS  ${name}  ${note}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`); }
  catch (e) { fails++; console.log(`  FAIL  ${name}  ${e.message}`); }
};
// (the limits that tell the first version's faults from their repair, 2026-12-22. By the same sums off the game, the shader alone on
// black: tongue ends in one line 60 to 77 % then, 34 to 44 % now; at 155 mph a ribbon 5.8 % of the view wide with 4.6 % of its rows a
// wire then, 9.7 % and 1.1 % now)
const CUT = 0.52, WIDE = 0.07, WANDER = 0.008, THIN = 0.03;
const expect = (ok, msg) => { if (!ok) throw new Error(msg); };

// ------------------------------------------------------------------------------------------------ 1. the fire by itself
const bundled = await build({ stdin: { resolveDir: ROOT, contents: `export * from './src/game/vehicle/FounderFire'; export { Object3D, Vector3 } from 'three';` }, bundle: true, write: false, format: 'esm', platform: 'node', logLevel: 'error', define: { 'import.meta.env': '{}' } });
const M = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].text).toString('base64'));
// a car the fire can read: the physics' fields, and where it is drawn
function rig(tier = 'low') {
  const fire = new M.FounderFire(tier), root = new M.Object3D(), body = new M.Object3D(); root.add(body);
  const p = { x: 0, y: 0, z: 0, psi: 0, vx: 0, altitude: 0, airborne: false, throttleOut: 0.8, ay: 0 }, car = { root, body }, eye = new M.Vector3();
  return { fire, p, body, root,
    // one physics step at a speed (mph), turning at `curve` radians a metre
    step(mph, curve = 0) { p.vx = mph / MPH; p.psi += curve * p.vx * DT; p.x += Math.sin(p.psi) * p.vx * DT; p.z += Math.cos(p.psi) * p.vx * DT; fire.step(p, DT); },
    drive(secs, mph, curve = 0) { for (let i = 0; i < Math.round(secs / DT); i++) this.step(typeof mph === 'function' ? mph(i * DT) : mph, curve); },
    draw(dt = 1 / 60, day = 0) { root.position.set(p.x, p.y, p.z); root.rotation.y = p.psi + Math.PI; root.updateMatrixWorld(true); fire.update(dt, 1, p, car, day, false); fire.aim(eye, 0); } };
}
// (its own process: next to nothing allocated a frame, measured with no collection in between)
if (allocOnly) {
  const r = rig('high'); r.drive(3, 200);
  for (let i = 0; i < 4000; i++) { r.step(200, 0.0004); r.draw(); }
  globalThis.gc(); const N = 20000, a = process.memoryUsage().heapUsed;
  for (let i = 0; i < N; i++) { r.step(200, 0.0004); r.draw(); }
  console.log(JSON.stringify({ perFrame: (process.memoryUsage().heapUsed - a) / N })); process.exit(0);
}
console.log('the fire by itself');
await check('lights at 150 mph, not at 149.9; a burst of 0.35 s; whole within a tenth of a second or so', () => {
  const r = rig(); r.drive(3, 149.9); expect(!r.fire.lit && r.fire.level === 0 && r.fire.lightings === 0, `lit at 149.9: ${JSON.stringify(r.fire.state)}`);
  r.step(150.001); expect(r.fire.lit && r.fire.lightings === 1, 'not lit at 150');
  r.draw(); const b0 = r.fire.state.burst; r.drive(0.15, 151); r.draw(); const b1 = r.fire.state.burst, l1 = r.fire.level; r.drive(0.25, 151); r.draw();
  expect(b0 > 0.9 && b1 > 0 && b1 < b0 && r.fire.state.burst === 0 && l1 === 1, `burst ${b0} then ${b1} then ${r.fire.state.burst}, level ${l1}`);
  return `burst ${b0.toFixed(2)} as it lights, ${b1.toFixed(2)} after 0.15 s, 0 after 0.4 s`;
});
await check('stays lit slowing to 146; under 145 it goes out over 0.8 s; then nothing is drawn or worked out', () => {
  const r = rig(); r.drive(2, 170); r.drive(1.5, (t) => 170 - 16 * t); r.drive(5, 146); r.draw();
  expect(r.fire.lit && r.fire.level === 1 && r.fire.mesh.visible, `at 146: ${JSON.stringify(r.fire.state)}`);
  let steps = 0; while (r.fire.level > 0 && steps < 1000) { r.step(144); steps++; }
  const out = steps * DT; expect(Math.abs(out - 0.8) < 0.02, `out after ${out.toFixed(3)} s at 144`);
  r.draw(); const n = r.fire.updates; r.drive(1, 144); r.draw(); r.draw(); expect(!r.fire.mesh.visible && r.fire.updates === n, `still working when out: ${r.fire.updates - n} updates, visible ${r.fire.mesh.visible}`);
  return `whole at 146 for 5 s, out ${out.toFixed(3)} s after 144`;
});
await check('no flicker around the line: 146 to 154 and back for a minute lights once', () => {
  const r = rig(); let changes = 0, was = false; r.drive(60, (t) => 150 + 4 * Math.sin(t * 2.3)); const k = r.fire.lightings;
  for (let i = 0; i < 60 / DT; i++) { r.step(150 + 4 * Math.sin(i * DT * 5.1)); if (r.fire.lit !== was) { changes++; was = r.fire.lit; } }
  expect(k === 1 && r.fire.lightings === 1 && changes === 1, `lit ${r.fire.lightings} times, ${changes} changes`);
  return 'lit once in two minutes of 146 to 154 mph';
});
await check('the ribbons lie on the path the car drove: 12 m at 150, 30 m past 250, bent with a curve', () => {
  const r = rig(), R = 180; r.drive(3, 150.5); r.draw(); const l150 = r.fire.state.length;
  // (where the rear axle really was at each step, 1.56 m behind the car's centre)
  const was = []; for (let i = 0; i < 4 / DT; i++) { r.step(255, 1 / R); was.push([r.p.x - Math.sin(r.p.psi) * 1.56, r.p.z - Math.cos(r.p.psi) * 1.56]); }
  r.draw(); const l255 = r.fire.state.length, P = r.fire.mesh.material.uniforms.uPath.value;
  let worst = 0; for (const q of P) {                                 // (the scene's origin is the world's here)
    let near = 1e9; for (let i = 1; i < was.length; i++) { const [ax, az] = was[i - 1], [bx, bz] = was[i], dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((q.x - ax) * dx + (q.z - az) * dz) / (dx * dx + dz * dz))); near = Math.min(near, Math.hypot(q.x - ax - dx * t, q.z - az - dz * t)); }
    worst = Math.max(worst, near);
  }
  const reach = P.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - P[i].x, q.z - P[i].z), 0);
  expect(Math.abs(l150 - 12) < 0.3 && Math.abs(l255 - 30) < 0.01, `lengths ${l150} and ${l255}`);
  expect(worst < 0.03, `the path is ${worst.toFixed(3)} m off where the rear axle went`); expect(Math.abs(reach - 36) < 0.3, `the path handed over is ${reach.toFixed(2)} m`);
  return `${l150} m and ${l255} m; on a 180 m curve at 255 mph the path is within ${(worst * 100).toFixed(1)} cm of the rear axle's`;
});
await check('a hop leaves a gap in the ribbon, a reset leaves none of it', () => {
  const r = rig(); r.drive(2, 220); r.p.airborne = true; r.p.altitude = 0.6; r.p.y = 0.6; r.drive(0.1, 220); r.p.airborne = false; r.p.altitude = 0; r.p.y = 0; r.drive(0.05, 220); r.draw();
  const gap = r.fire.mesh.material.uniforms.uPath.value.filter((q) => q.w > 50).length, road = r.fire.mesh.material.uniforms.uPath.value.every((q) => Math.abs(q.y) < 1e-6);
  expect(gap >= 2 && gap < 10 && road, `${gap} of 16 points off the ground, all at the road's height: ${road}`);
  r.fire.clear(); r.draw(); expect(!r.fire.mesh.visible && !r.fire.lit && r.fire.level === 0, 'still there after a reset');
  r.drive(1, 200); r.p.x += 500; r.step(200); expect(r.fire.level === 0, 'moved 500 m and still burning'); r.step(200); r.step(200); r.draw(); expect(r.fire.state.length < 2, `after a jump the ribbon is ${r.fire.state.length} m`);
  return `${gap} of the 16 path points marked off the ground; after a move of 500 m it starts again from nothing`;
});
await check('hotter with speed: orange at 150, magenta by 200, blue past 250', () => {
  const at = (mph) => { const r = rig(); r.drive(4, mph); r.draw(); return r.fire.color.toArray(); }, o = at(151), m = at(200), b = at(256);
  expect(o[0] > o[1] * 3 && o[1] > o[2] * 3, `151: ${o}`); expect(m[0] > m[2] && m[2] > m[1] * 2, `200: ${m}`); expect(b[2] > b[1] * 1.5 && b[1] > b[0] * 2, `256: ${b}`);
  return [o, m, b].map((c) => '(' + c.map((v) => v.toFixed(2)).join(', ') + ')').join(' ');
});
await check('its light breathes gently: under three swings a second, and by less than a tenth from its brightest to its dimmest', () => {
  let worstN = 0, worstD = 0;
  for (const mph of [152, 200, 258]) {
    const r = rig(); r.drive(2, mph); const L = []; for (let i = 0; i < 60 * 20; i++) { r.step(mph); r.step(mph); r.draw(1 / 60); L.push(r.fire.mesh.material.uniforms.uFlick.value * r.fire.mesh.material.uniforms.uLevel.value); }
    let up = true, last = L[0], swings = 0; for (const v of L) { if (up ? v < last - 0.02 : v > last + 0.02) { swings++; up = !up; last = v; } else if (up ? v > last : v < last) last = v; }
    worstN = Math.max(worstN, swings / 2 / 20); worstD = Math.max(worstD, Math.max(...L) - Math.min(...L));
  }
  expect(worstN < 3 && worstD < 0.10, `${worstN} swings a second, ${worstD} from the brightest to the dimmest`);
  return `${worstN.toFixed(2)} swings a second at most, ${(worstD * 100).toFixed(1)} % between its brightest and its dimmest`;
});
await check('no Math.random in a drive: the game\'s own draws come out the same with it or without', () => {
  // (three.js names every object it makes with one, so making the car's parts draws some, as every part of the car does)
  const was = Math.random, r = rig('high'); let n = 0; Math.random = () => { n++; return was(); };
  try { r.drive(3, 210); for (let i = 0; i < 60; i++) { r.step(210); r.draw(); } r.drive(2, 120); r.draw(); r.fire.clear(); } finally { Math.random = was; }
  expect(n === 0, `${n} calls`); return '0 calls lighting, burning and going out';
});
await check('its size: one mesh, one material; at most 1,500 triangles on Low and 6,000 on High and Ultra; no indices past the end', () => {
  const out = []; for (const [tier, max] of [['low', 1500], ['high', 6000]]) {
    const f = new M.FounderFire(tier), g = f.mesh.geometry, n = g.attributes.position.count, idx = g.index.array; let top = 0; for (const i of idx) top = Math.max(top, i);
    expect(M.fireTriangles(tier) <= max && top < n && !Array.isArray(f.mesh.material) && g.groups.length === 0, `${tier}: ${M.fireTriangles(tier)} triangles, highest index ${top} of ${n}`); out.push(`${tier} ${M.fireTriangles(tier)}`);
  }
  return out.join(', ');
});
await check('next to nothing allocated a frame (Node, 20,000 frames with no collection)', () => {
  const r = spawnSync(process.execPath, ['--expose-gc', '--max-semi-space-size=256', '--min-semi-space-size=256', fileURLToPath(import.meta.url), '--alloc'], { encoding: 'utf8' });
  const per = JSON.parse(r.stdout.trim().split('\n').pop() || '{}').perFrame; expect(per < 1024, `${per} bytes a frame ${r.stderr.slice(0, 300)}`);
  return `${per.toFixed(0)} bytes a frame (V8's own boxed numbers; no objects)`;
});

if (quick) { console.log(fails ? `${fails} failed, ${passes} passed` : `all ${passes} passed (the browser part not run: --quick)`); process.exit(fails ? 1 : 0); }

// ------------------------------------------------------------------------------------------------ 2. in the built game
if (!existsSync(GAME)) { console.error(`No build at ${GAME}. Run \`npm run build\` first.`); process.exit(2); }
console.log(`in the built game (${path.relative(process.cwd(), GAME)})`);
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--js-flags=--expose-gc', '--enable-precise-memory-info'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
const errors = [];
try {
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await ctx.addInitScript(() => {
    if (!localStorage.getItem('tsu.settings')) localStorage.setItem('tsu.settings', JSON.stringify({ v: 9, quality: 'low', style: 'retro', adaptive: false, qualityChosen: true, owner: true, density: 'light', time: 'night', weather: 'clear', master: 0.5, music: 0, pursuitMusic: 0 }));
    localStorage.setItem('tsu.ownerCar', 'oc-hyper'); localStorage.setItem('tsu.founderReveal', '1');
    // the page's own seeded random and, once asked for, a clock the test moves
    let a = 1; Math.random = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    window.__reseed = (n) => { a = n >>> 0; };
    const rn = performance.now.bind(performance), rr = window.requestAnimationFrame.bind(window); let det = false, vt = 0, q = [];
    performance.now = () => (det ? vt : rn()); window.requestAnimationFrame = (cb) => { if (!det) return rr(cb); q.push(cb); return 1e6 + q.length; };
    window.__det = () => { if (!det) { vt = Math.ceil(rn()); det = true; } }; window.__tick = (ms) => { vt += ms; const c = q; q = []; for (const f of c) f(vt); };
  });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(pathToFileURL(GAME).href + '#owner');
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 1200000 });
  const game = (fn, arg) => page.evaluate(fn, arg);
  await game(() => { window.__fires = () => { const o = []; window.__game.scene.traverse((m) => { if (/^founder-fire/.test(m.name) || /^founder-fire/.test(m.material?.name ?? '')) o.push(m.name); }); return o; }; });

  await check('only the Founder Edition has it: nothing of it in the scene with any other car, or with the standard Hypercar earned on Founders\' Road', async () => {
    const r = await game(() => {
      const g = window.__game, out = {}, put = (id) => { g.chooseOwnerCar(id); g.applyCarChoice(); };
      for (const id of ['rossini-gt', 'rossini-brio', 'rossini-corsa', 'vela-e', 'rossini-scarlatta', 'oc-hyper']) { put(id); out[g.carId] = { n: window.__fires().length, fire: !!g.fire }; }
      // the standard car: owner mode off, earned
      const pr = g.progress, keep = JSON.stringify(g.settings);
      g.updateSettings({ ...g.settings, owner: false }); pr.s.hyper.earnedAt = Date.now(); g.profile.setEarnedCars(pr.earnedCars()); g.profile.p.car = 'oc-hyper'; g.applyCarChoice();
      out.standard = { car: g.carId, ed: g.hypercarEdition, n: window.__fires().length, fire: !!g.fire };
      pr.s.hyper.earnedAt = 0; g.updateSettings(JSON.parse(keep)); put('oc-hyper'); out.back = { ed: g.hypercarEdition, n: window.__fires().length };
      return out;
    });
    const others = Object.entries(r).filter(([k]) => !['oc-hyper', 'standard', 'back'].includes(k));
    expect(others.length === 5 && others.every(([, v]) => v.n === 0 && !v.fire), JSON.stringify(r)); expect(r['oc-hyper'].n === 1 && r['oc-hyper'].fire, JSON.stringify(r));
    expect(r.standard.car === 'oc-hyper' && r.standard.ed === 'standard' && r.standard.n === 0 && !r.standard.fire, JSON.stringify(r.standard)); expect(r.back.ed === 'founder' && r.back.n === 1, JSON.stringify(r.back));
    return `${others.map(([k]) => k).join(', ')} and the earned Hypercar: none; the Founder Edition: one mesh`;
  });
  await check('Settings, Graphics: "Founder flames" is there for a Founder Edition owner, takes it out and puts it back, and is saved; nobody else sees the switch', async () => {
    // (on a phone the sections are one picker)
    const open = async () => { await page.getByRole('button', { name: 'Settings', exact: true }).first().click(); await page.waitForSelector('.set .s-pick select', { state: 'attached' }); await page.locator('.s-pick select').selectOption('graphics'); await page.waitForSelector('#set-graphics'); };
    const shut = () => page.getByRole('button', { name: 'Close settings', exact: true }).first().click(), label = page.locator('#set-graphics .toggle', { hasText: 'Founder flames' });
    const state = () => game(() => ({ on: window.__game.settings.founderFlames, n: window.__fires().length, saved: JSON.parse(localStorage.getItem('tsu.settings')).founderFlames }));
    await open();
    try {
      const a = await state(); await label.click(); const b = await state(); await label.click(); const c = await state();
      expect(a.on && a.n === 1 && !b.on && b.n === 0 && b.saved === false && c.on && c.n === 1 && c.saved === true, JSON.stringify({ a, b, c }));
    } finally { await shut(); }
    await game(() => { const g = window.__game; g.updateSettings({ ...g.settings, owner: false }); }); await open();
    const seen = await label.count(), others = await page.locator('#set-graphics .toggle', { hasText: 'Show frame rate' }).count(); await shut();
    await game(() => { const g = window.__game; g.updateSettings({ ...g.settings, owner: true }); g.chooseOwnerCar('oc-hyper'); g.applyCarChoice(); });
    expect(seen === 0 && others === 1, `without the Founder Edition: ${seen} "Founder flames", ${others} "Show frame rate"`);
    return 'on by default; off: nothing in the scene; on again: one mesh; not shown without the car';
  });

  // into a Free Drive, as a player starts one; from there the test moves the clock
  await page.getByRole('radio', { name: /Free Drive/ }).first().click(); await page.getByRole('button', { name: /^Start (run|pursuit)$/ }).click();
  await page.waitForFunction(() => !document.querySelector('.overlay.menu') && !document.querySelector('.loadbar') && !window.__game.inAttract, null, { timeout: 1200000 });
  await page.waitForTimeout(1000);
  await game(() => {
    const g = window.__game; g.endIntro?.('test'); window.__det(); const MPH = 2.236936, V3 = g.camera.position.constructor;
    // `mph` held for `secs` on the I-405, frames drawn or not; the camera a player has, put where it belongs at once
    window.__put = (s = 9000, mph = 120) => { window.__reseed(77); const m = g.findMain('I-405 North'); g.placeCar(m, s, 1, mph / MPH); g.traffic.reseed(5); g.traffic.fill(g.view()); g.traffic.clearAround(g.phys.x, g.phys.z, 400); g.apLane = 1; };
    window.__hold = (secs, mph) => { for (let i = 0; i < Math.round(secs * 120); i++) { g.autopilot(g.input.c, mph / MPH); g.phys.vx = mph / MPH; g.simulate(1 / 120); if (i % 24 === 0) g.stream(1); } };
    window.__look = (cam) => { g.cam = cam; g.camBlend = 1; g.input.freeLook = false; g.car.update(0, 1, g.phys, false, g.time, g.path); g.fire?.update(0, 1, g.phys, g.car, g.env.daylight, !!g.style); g.updateCamera(1); g.updateCamera(1); };
    window.__draw = () => { g.draw(performance.now(), 0); };
    void V3; g.setPaused(true);
  });
  // (each check starts with the switch on and nothing left of the one before it)
  const fresh = () => game(() => { const g = window.__game; delete g.draw; g.setPaused(true); if (!g.settings.founderFlames) g.updateSettings({ ...g.settings, founderFlames: true }); });

  await check('on the real car: it lights in the step that passes 150 mph on full throttle, stays at 146, is out 0.8 s after 144', async () => {
    const r = await game(() => {
      const g = window.__game, MPH = 2.236936; window.__put(9000, 135); let before = 0, at = 0, lit149 = false;
      g.setPaused(false); for (let i = 0; i < 120 * 12 && !g.fire.lit; i++) { g.autopilot(g.input.c, 90); g.input.c.throttle = 1; g.input.c.brake = 0; before = g.phys.vx * MPH; g.simulate(1 / 120); at = g.phys.vx * MPH; if (at < 150 && g.fire.lit) lit149 = true; if (i % 24 === 0) g.stream(1); }
      const lit = g.fire.lit; window.__hold(1, 149); const at149 = g.fire.lit; window.__hold(2, 146); const at146 = [g.fire.lit, g.fire.level];
      let n = 0; while (g.fire.level > 0 && n < 600) { window.__hold(1 / 120, 144); n++; }
      window.__put(9000, 149); window.__hold(3, 149); const cold = [g.fire.lit, g.fire.level, g.fire.lightings]; g.setPaused(true);
      return { before, at, lit, lit149, at149, at146, out: n / 120, cold };
    });
    expect(r.lit && !r.lit149 && r.before < 150 && r.at >= 150, JSON.stringify(r)); expect(r.at146[0] && r.at146[1] === 1, JSON.stringify(r)); expect(Math.abs(r.out - 0.8) < 0.03, `out after ${r.out} s`); expect(!r.cold[0] && r.cold[1] === 0, `three seconds at 149: ${r.cold}`);
    return `lit between ${r.before.toFixed(2)} and ${r.at.toFixed(2)} mph; whole at 146; out ${r.out.toFixed(3)} s after 144; three seconds at 149: not lit`;
  });
  await check('the same seeded drive with the flames on and off is the same drive to the last bit (position, speeds, yaw, engine, every car round it)', async () => {
    const run = (on) => game((on) => {
      const g = window.__game, upd = g.input.update; g.setPaused(true); g.updateSettings({ ...g.settings, founderFlames: on });
      // (the same start to the last field: placing a car leaves the throttle, the slips and a few others as the last drive had them)
      const flat = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => typeof v === 'number' || typeof v === 'boolean')), start = (window.__start ??= { p: flat(g.phys), n: Object.fromEntries(['absP', 'ext', 'air', 'drift', 'proj', 'at'].map((k) => [k, { ...g.phys[k] }])), c: { ...g.input.c }, h: flat(g.hyper) });
      Object.assign(g.phys, start.p); for (const k in start.n) Object.assign(g.phys[k], start.n[k]); Object.assign(g.input.c, start.c); Object.assign(g.hyper, start.h);
      window.__put(9000, 140); g.acc = 0; g.time = 100; g.steps = 0; g.setPaused(false);
      let t = 0; const log = []; g.draw = () => {};                   // (the frame's own work, nothing drawn)
      g.input.update = () => { const c = g.input.c; g.autopilot(c, t < 9 ? 98 : 55); c.steer = Math.max(-1, Math.min(1, c.steer + 0.05 * Math.sin(t * 2.1))); if (t < 9) { c.throttle = 1; c.brake = 0; } };
      let lit = 0; for (let i = 0; i < 64 * 16; i++) { window.__tick(15.625); t += 1 / 64;   // (a frame length a double holds exactly, so a frame always has the same number of steps in it)
        const p = g.phys; if (g.fire?.lit) lit++; if (i % 32 === 31) log.push([p.x, p.z, p.y, p.psi, p.vx, p.vy, p.r, p.rpm, g.traffic.cars.length, g.traffic.cars.reduce((a, c) => a + (c.s ?? 0) + (c.v ?? 0) * 3, 0)].join()); }
      delete g.draw; g.input.update = upd; g.setPaused(true); return { log, lit, top: g.phys.vx * 2.236936, fire: !!g.fire };
    }, on);
    await run(false);                                                // (a first time through, so the road and its caches are the same for the three compared)
    const off = await run(false), on = await run(true), again = await run(false);
    expect(off.lit === 0 && !off.fire && on.lit > 300, `lit for ${off.lit} frames off, ${on.lit} on`);
    const d = (a, b) => a.log.findIndex((x, i) => x !== b.log[i]);
    expect(d(off, again) < 0, `the test's own drive does not repeat (from half-second ${d(off, again)}: ${off.log[Math.max(0, d(off, again))]} against ${again.log[Math.max(0, d(off, again))]}): nothing can be said of the flames`);
    expect(d(off, on) < 0, `they part at half-second ${d(off, on)}: ${off.log[d(off, on)]} against ${on.log[d(off, on)]}`);
    await game(() => { const g = window.__game; g.updateSettings({ ...g.settings, founderFlames: true }); });
    return `16 s, ${on.log.length} samples of 10 numbers identical; the fire burned for ${(on.lit / 64).toFixed(1)} s of it`;
  });
  await fresh();
  await check('what it costs on a phone: one draw call more, at most 1,500 triangles; nothing under 145 mph', async () => {
    const r = await game(() => {
      const g = window.__game, out = {}, one = () => { window.__draw(); window.__draw(); return [g.perfCalls, g.perfTris]; };
      for (const [name, cam, mph] of [['chase', 'chase', 200], ['seat', 'cockpit', 200], ['slow', 'chase', 140]]) {
        g.setPaused(false); window.__put(9000, mph); window.__hold(2, mph); g.setPaused(true); window.__look(cam); const m = g.fire.mesh, vis = m.visible, a = one(); m.visible = false; const b = one(); m.visible = vis;
        out[name] = { vis, calls: a[0] - b[0], tris: a[1] - b[1], all: a, ms: 0 };
        // the script's own time for a frame of it (the GPU's can't be measured in software rendering)
        const t0 = Date.now(); let n = 0; while (Date.now() - t0 < 200) { for (let i = 0; i < 200; i++) { g.fire.update(1 / 60, 1, g.phys, g.car, 0, true); n++; } } out[name].ms = (Date.now() - t0) / n;
      }
      return out;
    });
    for (const k of ['chase', 'seat']) expect(r[k].vis && r[k].calls === 1 && r[k].tris <= 1500 && r[k].tris > 0, `${k}: ${JSON.stringify(r[k])}`);
    expect(!r.slow.vis && r.slow.calls === 0 && r.slow.tris === 0, `at 140 mph: ${JSON.stringify(r.slow)}`);
    return `+${r.chase.calls} draw call, +${r.chase.tris} triangles on ${r.chase.all[0]} and ${r.chase.all[1].toLocaleString()}; its script ${r.chase.ms.toFixed(3)} ms a frame; at 140 mph +0 and +0`;
  });
  await fresh();
  await check('nothing left behind: 60 lightings and 12 switches off and on leave the same buffers, textures and shaders, and no heap', async () => {
    const r = await game(async () => {
      const g = window.__game, info = g.renderer.info, snap = () => { window.gc?.(); window.gc?.(); return { g: info.memory.geometries, t: info.memory.textures, p: info.programs.length, heap: performance.memory?.usedJSHeapSize ?? 0 }; };
      // (the world stands still and only the fire is driven on, by a car of the test's own, so whatever is counted is the fire's)
      g.setPaused(false); window.__put(9000, 160); window.__hold(0.5, 160); g.setPaused(true); window.__look('chase');
      const p = { x: g.phys.x, y: g.phys.y, z: g.phys.z, psi: g.phys.psi, vx: 0, altitude: 0, airborne: false, throttleOut: 1, ay: 0 };
      const run = (secs, mph) => { p.vx = mph / 2.236936; for (let i = 0; i < Math.round(secs * 120); i++) { p.x += Math.sin(p.psi) * p.vx / 120; p.z += Math.cos(p.psi) * p.vx / 120; g.fire.step(p, 1 / 120); } }, frame = () => { g.fire.update(1 / 60, 1, p, g.car, g.env.daylight, !!g.style); window.__draw(); };
      const cycle = (draw) => { run(0.3, 156); if (draw) frame(); run(1.0, 142); if (draw) frame(); };
      for (let i = 0; i < 6; i++) cycle(true); const a = snap(), l0 = g.fire.lightings;
      for (let i = 0; i < 60; i++) cycle(i % 6 === 0); const b = snap(), l1 = g.fire.lightings;
      for (let i = 0; i < 24; i++) { g.updateSettings({ ...g.settings, founderFlames: i % 2 === 1 }); if (g.fire) { run(0.3, 156); frame(); run(1.0, 142); } else window.__draw(); } const c = snap();
      return { a, b, c, l: l1 - l0, n: window.__fires().length };
    });
    expect(r.l === 60, `${r.l} lightings`); expect(r.b.g === r.a.g && r.b.t === r.a.t && r.b.p === r.a.p, `after ${r.l} lightings: ${JSON.stringify(r)}`); expect(r.c.g === r.a.g && r.c.t === r.a.t && r.c.p <= r.a.p && r.n === 1, `after the switches: ${JSON.stringify(r)}`);
    const mb = (r.b.heap - r.a.heap) / 1048576; expect(mb < 1, `the heap grew ${mb.toFixed(2)} MB over ${r.l} lightings`);
    return `${r.l} lightings: geometries ${r.a.g} to ${r.b.g}, textures ${r.a.t} to ${r.b.t}, shaders ${r.a.p} to ${r.b.p}, heap ${mb >= 0 ? '+' : ''}${mb.toFixed(2)} MB; after 12 switches off and on ${r.c.g}, ${r.c.t}, ${r.c.p}`;
  });
  // the fire's own pixels in the driver's view: it alone drawn on black, with nothing of the car in front of it, so this is
  // the strictest reading there is
  // __alone(fn): only the fire in the scene, on black, straight to the screen; fn(read) with read() -> { px, W, H }
  await game(() => {
    window.__alone = (fn) => {
      const g = window.__game, R = g.renderer, W = R.domElement.width, H = R.domElement.height, hid = [];
      g.scene.traverseVisible((o) => { if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o !== g.fire.mesh) hid.push(o); }); for (const o of hid) o.layers.mask = (o.__m = o.layers.mask, 0);
      const bg = g.scene.background; g.scene.background = null; const cc = R.getClearColor(g.tmpColor.clone()).getHex(), ca = R.getClearAlpha(); R.setClearColor(0, 1); const gl = R.getContext(), px = new Uint8Array(W * H * 4);
      try { return fn(() => { R.setRenderTarget(null); R.render(g.scene, g.camera); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return { px, W, H }; }); }
      finally { for (const o of hid) { o.layers.mask = o.__m; delete o.__m; } g.scene.background = bg; R.setClearColor(cc, ca); }
    };
  });
  // (the camera and what the fire knows of it are the game's own, from a frame it drew: nothing here tells the fire where the
  // seat is, so a game that stopped telling it fails)
  const seatClear = async (sizes) => {
    const seen = [];
    for (const [w, h, style] of sizes) {
      await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(300);
      const r = await game((style) => {
        const g = window.__game, out = []; g.updateSettings({ ...g.settings, style });
        for (const mph of [155, 200, 260]) {
          g.setPaused(false); window.__put(9000, mph); window.__hold(2.5, mph); g.setPaused(true); g.input.c.lookYaw = g.input.c.lookPitch = 0; window.__look('cockpit'); g.fire.aim(g.camera.position, 0, false); window.__draw();
          const u = g.fire.mesh.material.uniforms, told = { seat: u.uSeat.value, inside: u.uInside.value, off: u.uEye.value.distanceTo(g.camera.position), tier: g.fire.tier };
          let mid = 0, sides = 0, cut = 0, rowsAt = 0; let W = 0, H = 0;
          // (the tongues along the arches and the side glass by themselves, for where they end: their run of the index)
          const geo = g.fire.mesh.geometry, kind = geo.attributes.position, ix = geo.index.array; let i0 = ix.length, i1 = 0; for (let i = 0; i < ix.length; i++) if (kind.getZ(ix[i]) === 5) { i0 = Math.min(i0, i); i1 = Math.max(i1, i + 1); }
          window.__alone((read) => { for (let k = 0; k < 6; k++) {   // (six moments of it)
            g.fire.update(0.11, 1, g.phys, g.car, g.env.daylight, style === 'retro'); const q = read(), px = q.px; W = q.W; H = q.H;
            // (cut: of the rows with fire at the left, how many of them have its inner end in the same fiftieth of the view)
            const ends = new Map(); let rows = 0;
            for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (px[i] + px[i + 1] + px[i + 2] > 0) { const u = Math.abs((x + 0.5) / W * 2 - 1); if (u < 0.6) mid++; else sides++; } } }
            geo.setDrawRange(i0, i1 - i0); const only = read().px; geo.setDrawRange(0, Infinity);
            for (let y = 0; y < H; y++) { let end = -1; for (let x = 0; x < W / 2; x++) { const i = (y * W + x) * 4; if (only[i] + only[i + 1] + only[i + 2] > 60) end = x; } if (end >= 0 && end > W * 0.05) { rows++; const b = Math.floor(end / W * 50); ends.set(b, (ends.get(b) ?? 0) + 1); } }
            const c = rows > H * 0.08 ? Math.max(...ends.values()) / rows : 0; if (c > cut) { cut = c; rowsAt = rows; }
          } });
          out.push({ mph, W, H, mid, sides: Math.round(sides / 6), cut, rowsAt, told });
        }
        return out;
      }, style);
      for (const q of r) { seen.push(q); expect(q.told.seat === 1 && q.told.inside === 1 && q.told.off < 0.001, `the game told the fire ${JSON.stringify(q.told)} at the seat`); expect(q.mid === 0, `${q.W} x ${q.H} at ${q.mph} mph: ${q.mid} pixels of fire over the middle`); expect(q.sides > 0, `${q.W} x ${q.H} at ${q.mph} mph: nothing of it at the sides either`); }
    }
    return seen;
  };
  await fresh();
  await check('from the seat, looking ahead, not one pixel of it over the middle 60 % of the view (upright, sideways and desktop shapes; 155, 200 and 260 mph; Retro and standard), as the game itself aims it; and its flames end each at its own place, not on one upright line', async () => {
    const seen = await seatClear([[320, 568, 'retro'], [568, 320, 'retro'], [640, 360, 'standard']]);
    await game(() => { const g = window.__game; g.updateSettings({ ...g.settings, style: 'retro' }); });
    const note = seen.map((q) => `${q.W}x${q.H} ${q.mph}: 0 and ${q.sides}, ends in line ${(q.cut * 100).toFixed(0)} %`).join('; ');
    expect(seen.every((q) => q.cut < CUT), note); return note;
  });
  // the default look on a phone: a ribbon is flames, not a strip and not a wire. The left ribbon alone, row by row down the
  // near half of it: how wide it is for its place, how much its edges wander, how many rows are thinner than a wire
  await fresh();
  await check('Retro, the phone\'s default: from behind, the ribbons are broad and torn at 155, 200 and 260 mph, never needles or plain strips', async () => {
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
    const r = await game(() => {
      const g = window.__game, out = []; g.updateSettings({ ...g.settings, style: 'retro' });
      for (const mph of [155, 200, 260]) {
        g.setPaused(false); window.__put(9000, mph); window.__hold(2.5, mph); g.setPaused(true); window.__look('chase'); window.__draw();
        window.__alone((read) => { let thin = 0, rows = 0, cover = 0; const R = [];
          for (let k = 0; k < 6; k++) { g.fire.update(0.13, 1, g.phys, g.car, g.env.daylight, true); const { px, W, H } = read(), hot = (x, y) => { const i = (y * W + x) * 4; return Math.max(px[i], px[i + 1], px[i + 2]) > 150; };
            const L = []; for (let y = Math.round(H * 0.04); y < H * 0.30; y++) { let n = 0, run = 0, best = 0, x0 = -1, x1 = -1; for (let x = 0; x < W / 2; x++) { if (hot(x, y)) { n++; run++; best = Math.max(best, run); if (x0 < 0) x0 = x; x1 = x; } else run = 0; } rows++; if (n) cover++; if (n && best < W * 0.012) thin++; L.push([n / W, x0, x1, y]); }
            // (the outer edge against the straight line that fits it best)
            const P = L.filter((l) => l[1] > 0), N = P.length; if (N > 20) { const my = P.reduce((a, p) => a + p[3], 0) / N, mx = P.reduce((a, p) => a + p[1], 0) / N, b = P.reduce((a, p) => a + (p[3] - my) * (p[1] - mx), 0) / P.reduce((a, p) => a + (p[3] - my) ** 2, 0); R.push([Math.sqrt(P.reduce((a, p) => a + (p[1] - mx - b * (p[3] - my)) ** 2, 0) / N) / W, L.reduce((a, l) => a + l[0], 0) / L.length]); } }
          const av = (i) => R.reduce((a, q) => a + q[i], 0) / Math.max(1, R.length); out.push({ mph, thin: thin / rows, cover: cover / rows, wander: av(0), wide: av(1) }); });
      }
      return out;
    });
    const note = r.map((q) => `${q.mph}: ${(q.wide * 100).toFixed(1)} % of the view wide, its edge wanders ${(q.wander * 100).toFixed(2)} %, ${(q.thin * 100).toFixed(1)} % of its rows a wire`).join('; ');
    expect(r.every((q) => q.wide > WIDE && q.wander > WANDER && q.thin < THIN), note); return note;
  });
  // brightness: the whole picture and each part of it, read twenty times a second. A flash is a pair of opposing changes of a
  // tenth or more in relative luminance (WCAG 2.3.1); a general flash needs a quarter of a tenth of the view's area doing it more
  // than three times in a second. The car stands still, so all that changes is the fire
  await fresh();
  await check('no strobing: from behind and from the seat, lighting up and burning at 155 to 260 mph, by night and by day, Retro and standard; and driving on, against the same drive without it', async () => {
    await page.setViewportSize({ width: 320, height: 568 }); await page.waitForTimeout(300); const out = []; let bad = 0;
    let without = null; for (const [cam, mph, time, style, moving] of [['chase', 155, 'night', 'retro'], ['chase', 200, 'night', 'retro'], ['cockpit', 220, 'night', 'retro'], ['cockpit', 260, 'night', 'retro'], ['cockpit', 260, 'night', 'standard'], ['chase', 260, 'day', 'retro'], ['chase', 260, 'night', 'retro'], ['chase', 260, 'night', 'standard'],
      // (driving on: the road, the lamps and the cars go by as well, so it is held against the same drive with the flames off)
      ['chase', 200, 'night', 'retro', 'off'], ['chase', 200, 'night', 'retro', 'on'], ['cockpit', 260, 'night', 'retro', 'off'], ['cockpit', 260, 'night', 'retro', 'on']]) {
      const r = await game(({ cam, mph, time, style, moving }) => {
        const g = window.__game, cv = document.createElement('canvas'), GW = 16, GH = 28; cv.width = GW; cv.height = GH; const c2 = cv.getContext('2d', { willReadFrequently: true });
        if (g.settings.style !== style) g.updateSettings({ ...g.settings, style });
        if (g.settings.time !== time) { g.updateSettings({ ...g.settings, time }); g.env.set(time, 'clear', true); }
        g.setPaused(false); window.__put(9000, mph); window.__hold(0.4, mph); g.setPaused(true); window.__look(cam);
        // (back to the moment it lights, the car already where it is)
        if (!moving) { g.fire.level = 0.001; g.fire.burstT = 0; } const F = [], lin = Array.from({ length: 256 }, (_, i) => { const s = i / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
        const still = () => { window.__draw(); c2.imageSmoothingEnabled = true; c2.imageSmoothingQuality = 'high'; c2.drawImage(g.renderer.domElement, 0, 0, GW, GH); const d = c2.getImageData(0, 0, GW, GH).data, L = new Float32Array(GW * GH); for (let i = 0; i < L.length; i++) L[i] = 0.2126 * lin[d[i * 4]] + 0.7152 * lin[d[i * 4 + 1]] + 0.0722 * lin[d[i * 4 + 2]]; return L; };
        const N = 50, h = 1 / 20; for (let i = 0; i < N; i++) {
          if (moving) { g.setPaused(false); window.__hold(h, mph); g.setPaused(true); g.car.update(0, 1, g.phys, false, g.time, g.path); g.updateCamera(h); if (moving === 'off') { g.fire.mesh.visible = false; F.push(still()); continue; } }
          else { g.fire.level = Math.min(1, g.fire.level + h / 0.12); g.fire.burstT += h; }
          g.fire.update(h, 1, g.phys, g.car, g.env.daylight, !!g.style); F.push(still());
        }
        // each cell's flashes in any one second: pairs of opposing changes of a tenth
        const cells = new Uint8Array(GW * GH), mean = F.map((L) => L.reduce((a, b) => a + b, 0) / L.length);
        const turns = (v) => { const at = []; let lo = v[0], hi = v[0], dir = 0; v.forEach((x, i) => { if (dir <= 0 && x - lo >= 0.1) { at.push(i); dir = 1; hi = x; } else if (dir >= 0 && hi - x >= 0.1) { at.push(i); dir = -1; lo = x; } if (dir > 0) hi = Math.max(hi, x); else if (dir < 0) lo = Math.min(lo, x); else { lo = Math.min(lo, x); hi = Math.max(hi, x); } }); return at; };
        const worst = (v) => { const at = turns(v); let best = 0; at.forEach((t, i) => { let n = 0; for (let j = i; j < at.length && at[j] - t < 20; j++) n++; best = Math.max(best, n); }); return best / 2; };   // (opposing changes in the worst second, as pairs)
        for (let c = 0; c < cells.length; c++) cells[c] = Math.min(255, Math.ceil(worst(F.map((L) => L[c])))); let area = 0;
        for (let y = 0; y + 9 <= GH; y++) for (let x = 0; x + 5 <= GW; x++) { let n = 0; for (let j = 0; j < 9; j++) for (let i = 0; i < 5; i++) if (cells[(y + j) * GW + x + i] > 3) n++; area = Math.max(area, n / 45); }
        let step = 0; for (let i = 1; i < N; i++) step = Math.max(step, Math.abs(mean[i] - mean[i - 1]));
        return { flashes: worst(mean), swing: Math.max(...mean) - Math.min(...mean), step, area, hot: cells.filter((n) => n > 3).length / cells.length };
      }, { cam, mph, time, style, moving });
      out.push(`${cam === 'chase' ? 'behind' : 'seat'} ${mph} ${time}${moving ? `, driving, flames ${moving}` : ''}${style === 'retro' ? '' : ' ' + style}: the whole view moves ${(r.swing * 100).toFixed(1)} % in all, ${(r.step * 100).toFixed(1)} % a twentieth, parts flashing over 3 a second ${(r.hot * 100).toFixed(1)} % of it`);
      out[out.length - 1] += `, at most ${(r.area * 100).toFixed(0)} % of any third of the view`;
      if (moving === 'off') { without = r; continue; }
      if (moving ? r.flashes > without.flashes || r.area > Math.max(0.25, without.area + 0.05) : r.flashes > 0 || r.swing >= 0.1 || r.area > 0.25) bad++;
    }
    await game(() => { const g = window.__game; g.updateSettings({ ...g.settings, style: 'retro' }); });
    expect(bad === 0, out.join('; ')); return out.join('; ');
  });
  await fresh();
  await check('its sound: a whoosh once a lighting, the roar under the engine while it burns and silent after', async () => {
    const r = await game(async () => {
      const g = window.__game, a = g.audio; g.draw = () => {}; const upd = g.input.update; let mph = 160; g.input.update = () => { g.autopilot(g.input.c, mph / 2.236936); g.phys.vx = mph / 2.236936; };
      window.__put(9000, 140); g.setPaused(false); const f0 = a.fires; for (let i = 0; i < 90; i++) window.__tick(1000 / 60); const f1 = a.fires, l1 = g.fire.level; mph = 140; for (let i = 0; i < 90; i++) window.__tick(1000 / 60);
      const f2 = a.fires, l2 = g.fire.level; mph = 156; for (let i = 0; i < 30; i++) window.__tick(1000 / 60); const f3 = a.fires; g.input.update = upd; g.setPaused(true); delete g.draw;
      return { f: [f0, f1, f2, f3], l1, l2, built: !!a.fireG, state: a.ctx?.state ?? 'none', quiet: a.fireQuiet };
    });
    expect(r.f[1] === r.f[0] + 1 && r.f[2] === r.f[1] && r.f[3] === r.f[2] + 1 && r.l1 === 1 && r.l2 === 0, JSON.stringify(r)); if (r.state === 'running') expect(r.built, 'the roar was never made');
    return `two lightings, two whooshes; audio ${r.state}, the roar ${r.built ? 'made the first time it lit' : 'not made (no audio here)'}`;
  });
  await fresh();
  await check('reduced motion: a steady glow and short, slow ribbons, no embers, no breathing', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const r = await game(() => {
      const g = window.__game; g.draw = () => {}; const upd = g.input.update; g.input.update = () => { g.autopilot(g.input.c, 90); g.phys.vx = 90; }; g.setPaused(false); window.__put(9000, 120); const F = []; for (let i = 0; i < 90; i++) { window.__tick(1000 / 60); F.push(g.fire.mesh.material.uniforms.uFlick.value); }
      const u = g.fire.mesh.material.uniforms; g.input.update = upd; g.setPaused(true); delete g.draw; return { reduced: g.fire.reduced, len: u.uLen.value, ember: u.uEmber.value, burst: u.uBurst.value, flick: Math.max(...F) - Math.min(...F) };
    });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(r.reduced && r.len <= 15 && r.ember === 0 && r.burst === 0 && r.flick === 0, JSON.stringify(r)); return `ribbons ${r.len.toFixed(1)} m at 201 mph (30 m otherwise by 250), no embers, no burst`;
  });
  await check('photo mode: it is there and stands still', async () => {
    const r = await game(() => {
      const g = window.__game; g.setPaused(false); window.__put(9000, 200); window.__hold(1.5, 200); g.draw = () => {}; for (let i = 0; i < 3; i++) window.__tick(1000 / 60); g.setPaused(true); const rig = g.photoMode(true); for (let i = 0; i < 3; i++) window.__tick(1000 / 60);
      const u = g.fire.mesh.material.uniforms, at = [u.uFlow.value, u.uClock.value], vis = g.fire.mesh.visible; for (let i = 0; i < 30; i++) window.__tick(1000 / 60); const then = [u.uFlow.value, u.uClock.value]; delete g.draw; window.__draw(); const seat = u.uSeat.value, inside = u.uInside.value; g.photoMode(false); return { rig: !!rig, vis, at, then, seat, inside };
    });
    expect(r.rig && r.vis && r.at.join() === r.then.join() && r.seat === 0 && r.inside === 0, JSON.stringify(r)); return 'half a second of photo mode: drawn, its clocks unmoved, seen whole';
  });
  await check('Pursuit: it burns there too, on the race tune', async () => {
    const r = await game(async () => {
      const g = window.__game; let done = false; const go = g.start('survival', 'I-405 North').then(() => { done = true; }); for (let i = 0; i < 4000 && !done; i++) { window.__tick(1000 / 60); await new Promise((f) => setTimeout(f, 5)); } await go; g.endIntro?.('test');
      window.__put(9000, 140); g.setPaused(false); window.__hold(0.5, 140); const cold = !!g.fire?.lit; window.__hold(1.5, 185); g.setPaused(true); window.__look('chase'); window.__draw(); return { mode: g.mode, tune: g.car.config.edition, cold, lit: g.fire?.lit, vis: g.fire?.mesh.visible, n: window.__fires().length };
    });
    expect(r.mode === 'survival' && !r.cold && r.lit && r.vis && r.n === 1, JSON.stringify(r)); return 'lit at 185 mph with the units out';
  });
  if (high) await check('High: at most three draw calls and 6,000 triangles more', async () => {
    await page.setViewportSize({ width: 480, height: 270 });
    const r = await game(async () => {
      const g = window.__game; g.updateSettings({ ...g.settings, quality: 'high', style: 'standard' }); const out = {};
      for (const cam of ['chase', 'cockpit']) { g.setPaused(false); window.__put(9000, 200); window.__hold(2, 200); g.setPaused(true); window.__look(cam); const m = g.fire.mesh, one = () => { window.__draw(); return [g.perfCalls, g.perfTris]; }; one(); const a = one(); m.visible = false; const b = one(); m.visible = true; out[cam] = { tier: g.fire.tier, calls: a[0] - b[0], tris: a[1] - b[1], all: a }; }
      return out;
    });
    for (const k of ['chase', 'cockpit']) expect(r[k].tier === 'high' && r[k].calls >= 1 && r[k].calls <= 3 && r[k].tris <= 6000, `${k}: ${JSON.stringify(r[k])}`);
    return `from behind +${r.chase.calls} and +${r.chase.tris} on ${r.chase.all.join(' and ')}; from the seat +${r.cockpit.calls} and +${r.cockpit.tris}`;
  });
  if (high) await check('High, from the seat: not one pixel of it over the middle 60 % either, as the game aims it', async () => {
    const seen = await seatClear([[640, 360, 'standard']]); expect(seen.every((q) => q.told.tier === 'high'), JSON.stringify(seen[0].told));
    const note = seen.map((q) => `${q.W}x${q.H} ${q.mph}: 0 and ${q.sides}, ends in line ${(q.cut * 100).toFixed(0)} %`).join('; '); expect(seen.every((q) => q.cut < CUT), note); return note;
  });
  await check('no page errors', () => { expect(errors.length === 0, errors.slice(0, 3).join(' | ')); return ''; });
} finally { await browser.close(); }
console.log(fails ? `${fails} failed, ${passes} passed` : `all ${passes} passed${high ? '' : ' (High not run: --high)'}`);
process.exit(fails ? 1 : 0);
