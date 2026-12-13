// Extend the earlier Rossini lock replay to both mesh tiers and a straight wheel.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';

const [game, tag, quality, character] = process.argv.slice(2);
assert.ok(game && tag && ['low', 'high'].includes(quality) && character,
  'Expected frozen HTML path, capture label, quality and character');
const out = process.env.PROOF_DIR || 'tests/out/finish';
mkdirSync(out, { recursive: true });

try {
  const { page, errors } = await open({ game, landscape: false, dpr: 2,
    settings: { quality, style: quality === 'low' ? 'retro' : 'standard', qualityChosen: true, adaptive: false, density: 'heavy', character } });
  page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true); g.attract = false; g.attractAtmo = false;
    g.setPaused(true); g.stillQueue.length = 0; g.time = 10;
  });
  const stats = await page.evaluate(() => {
    const g = window.__game, m = g.findMain('I-405 North'), p = g.phys, lane = 3;
    g.updateSettings({ ...g.settings, time: 'day', weather: 'clear' });
    g.placeCar(m, 11508, lane, 28); g.apLane = lane;
    g.setCam('cockpit'); g.camBlend = 1;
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

    g.probeFlush();
    g.draw(1000, 0);
    return { pose: g.camera.position.toArray(), time: g.settings.time, quality: g.settings.quality, arms: [g.car.arms.stats.calls, g.car.arms.stats.tris],
      character: g.settings.character, frame: [g.perfCalls, g.perfTris] };
  });
  console.log(JSON.stringify(stats));
  assert.equal(stats.character, character); assert.equal(stats.quality, quality);
  for (const turn of ['ahead', 'left', 'right']) {
    const { img, ...readings } = await page.evaluate(turn => {
      const g = window.__game, d = g.car.interior.group.userData.dash;
      g.car.updateCockpit(1, { delta: turn === 'left' ? 0.5 : turn === 'ahead' ? 0 : -0.5, rpm: 3400, gear: 3, auto: true, limiter: false,
        speed: 28, throttle: 0.24, brake: 0, paused: false, handling: 0.35, tank: 1, tcs: false, abs: false, ax: 0, ay: 0 });
      if (turn !== 'ahead') g.car.setDash({ road: 'I-405 North', tripMi: 51, profile: 'sport', topMph: 175, tcs: false,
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
    if (turn !== 'ahead') assert.deepEqual(readings, { top: '175', next: '350 ft', turn });
    console.log(readings);
    writeFileSync(out + '/' + tag + '-' + turn + '.png', Buffer.from(img.split(',')[1], 'base64'));
  }
  assert.deepEqual(errors, []);
} finally {
  await close();
}
