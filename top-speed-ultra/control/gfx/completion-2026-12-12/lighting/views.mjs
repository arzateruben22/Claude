// One frozen build, one view. Run from the game root, see README.md.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';

const [game, tag, view] = process.argv.slice(2);
assert.ok(game && tag && ['cabin', 'traffic'].includes(view), 'Expected frozen HTML, label, cabin or traffic');
const cabin = view === 'cabin', quality = cabin ? 'low' : 'ultra';
const out = process.env.PROOF_DIR || 'tests/out/second';
mkdirSync(out, { recursive: true });
function save(name, pic) {
  writeFileSync(out + '/' + tag + '-' + quality + '-' + name + '.png', Buffer.from(pic.split(',')[1], 'base64'));
}

try {
  const { page, errors } = await open({ game, landscape: !cabin, dpr: cabin ? 2 : 1,
    settings: { quality, style: cabin ? 'retro' : 'standard', qualityChosen: true, adaptive: false, density: 'heavy' } });
  page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true); g.attract = false; g.attractAtmo = false;
    g.setPaused(true); g.stillQueue.length = 0; g.time = 10;
  });
  const { pic, ...stats } = await page.evaluate(cabin => {
    const g = window.__game, m = g.findMain('I-405 North'), p = g.phys, lane = cabin ? 3 : 2;
    g.updateSettings({ ...g.settings, time: 'day', weather: 'clear' });
    g.placeCar(m, cabin ? 11508 : 20100, lane, 28); g.apLane = lane;
    g.setCam(cabin ? 'cockpit' : 'chase'); g.camBlend = 1;
    for (let j = 0; j < 10; j++) g.stream(500);
    if (g.roads.pending(p.x, p.z) || g.terrain.left) throw Error('Incomplete streaming');
    g.traffic.cars.length = 0;
    g.traffic.reseed(7); g.traffic.fill(g.view());
    g.traffic.render(1, g.time, g.car.root.position, g.aoTrafficNear);
    g.car.update(0, 1, p, false, g.time, m);
    g.car.updateCockpit(1, { delta: 0, rpm: 3400, gear: 3, auto: true, limiter: false, speed: 28, throttle: 0.24,
      brake: 0, paused: false, handling: 0.35, tank: 1, tcs: false, abs: false, ax: 0, ay: 0 });
    for (let j = 0; j < 4; j++) g.updateCamera(1);
    g.env.set('day', 'clear', true);
    for (let j = 0; j < 25; j++) g.weatherTick(0.1);
    g.env.flushEnv(); g.realism(1);
    g.env.follow(g.car.root.position, g.camera, g.time, 0, g.carVel.set(0, 0, 0));
    const errors = [], probe = g.probe;
    if (cabin) g.probeFlush();
    else {
      // Simulate seven frames at 60 fps. Measure the distance from each extrapolated
      // path point (10-125 m from camera) to the nearest reflected body in XZ.
      const at = g.car.root.position, vel = g.carVel.set(Math.sin(p.psi) * 28, 0, Math.cos(p.psi) * 28);
      probe.cycleSeconds = 7 / 60; probe.step = 0;
      g.probeBackdrop(true);
      const options = { ...g.probeArgs(), every: 1 };
      for (let i = 0; i < 7; i++) probe.doStep(g.renderer, g.scene, at, vel, p.psi, options);
      g.probeBackdrop(false); g.probeMaterials();
      const cars = g.reflected.cars, matrix = g.car.root.matrix.clone(), goal = at.clone();
      for (const c of g.traffic.cars) {
        const pos = c.path.at(c.s + c.v * probe.stats.lead / 28, c.d);
        goal.set(pos.x - p.x + at.x, pos.y, pos.z - p.z + at.z);
        if (goal.distanceToSquared(probe.centre) > 125 ** 2 || goal.distanceToSquared(probe.centre) < 100) continue;
        let best = Infinity;
        for (let i = 0; i < cars.count; i += 2) {
          cars.getMatrixAt(i, matrix);
          best = Math.min(best, Math.hypot(goal.x - matrix.elements[12], goal.z - matrix.elements[14]));
        }
        errors.push(best);
      }
    }
    const gl = g.renderer.getContext();
    g.draw(1000, 0);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    if (gl.isContextLost()) throw Error('Context lost');
    if (g.reflected?.group.parent) throw Error('Probe detail leaked into the main view');
    const projected = g.shadows?.mesh.visible ? g.shadows.mesh.count : 0;
    const poleParts = projected ? Array.from(g.shadows.shape.array).filter((v, i) => i % 4 === 0 && i < projected * 4 && v < 0.5).length : 0;
    const paint = !!probe.texture && g.traffic.meshes[0].body.material.envMap === probe.texture;
    const trim = !!probe.texture && g.car.interior?.group.userData.materials.alu.envMap === probe.texture;
    return { pose: g.camera.position.toArray(), time: g.settings.time, quality: g.settings.quality, frame: [g.perfCalls, g.perfTris],
      projected, poleParts, paint, trim, detail: g.reflected?.group.children.map(m => m.count) ?? [],
      motionError: errors.length ? errors.reduce((sum, v) => sum + v, 0) / errors.length : null,
      cars: errors.length, lead: probe.stats.lead, calls: probe.stats.calls, tris: probe.stats.tris, pic: gl.canvas.toDataURL() };
  }, cabin);
  save(view, pic);
  console.log(JSON.stringify(stats));
  assert.equal(stats.paint, !cabin);
  assert.equal(stats.trim, !cabin);
  assert.ok(stats.calls.every(v => v <= 260) && stats.tris.every(v => v <= 400000), 'Probe face budget');
  if (cabin) {
    assert.equal(stats.projected, 0);
    for (const turn of ['left', 'right']) {
      const { img, ...readings } = await page.evaluate(turn => {
        const g = window.__game, d = g.car.interior.group.userData.dash;
        g.car.updateCockpit(1, { delta: turn === 'left' ? 0.5 : -0.5, rpm: 3400, gear: 3, auto: true, limiter: false,
          speed: 28, throttle: 0.24, brake: 0, paused: false, handling: 0.35, tank: 1, tcs: false, abs: false, ax: 0, ay: 0 });
        g.car.setDash({ road: 'I-405 North', tripMi: 51, profile: 'sport', topMph: 175, tcs: false,
          abs: true, tempF: 67, gx: 0, gy: 0, dest: 'Dana Point', navTo: 'CA-73 South', turn, nextMi: 0.07, destMi: 2.9 });
        for (let i = 0; i < 3; i++) g.car.interior.update(0.2);
        g.draw(1000, 0);
        const gl = g.renderer.getContext();
        if (gl.isContextLost()) throw Error('Context lost');
        const n = d.left.draws + d.right.draws;
        for (let i = 0; i < 3; i++) g.car.interior.update(0.2);
        if (n !== d.left.draws + d.right.draws) throw Error('Stationary controls redrew');
        return { img: gl.canvas.toDataURL(), top: d.left.shown.top, next: d.right.shown.next, turn: d.right.shown.turn };
      }, turn);
      assert.deepEqual(readings, { top: '175', next: '350 ft', turn });
      console.log(readings);
      save(turn, img);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await close();
}
