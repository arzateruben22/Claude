// Frozen-game A/B from the game root, e.g.
// node control/gfx/lighting-2026-12-12/views.mjs tests/out/before/top-speed-ultra.html before ultra
// Add a comma-separated list of views as a fourth argument to take a subset.
import { open, close } from '../freeway-pass4/scripts/lib.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const [game, tag, quality = 'ultra', subset] = process.argv.slice(2);
const out = 'tests/out/lighting';
mkdirSync(out, { recursive: true });
const views = [
  ['traffic', 'I-405 North', 20100, 2, 'day', 'chase'],
  ['cabin', 'I-405 North', 11508, 3, 'day', 'cockpit'],
  ['ridge', 'CA-73 North', 14300, 1, 'sunset', 'hood'],
  ['lamp', 'I-405 North', 11440, 3, 'night', 'chase'],
  ['dash', 'I-405 North', 11440, 3, 'night', 'cockpit'],
];
try {
  const { page, errors } = await open({ landscape: true, dpr: 1, game,
    settings: { quality, style: 'standard', qualityChosen: true, adaptive: false, density: 'heavy' } });
  page.on('console', m => { if (m.type() === 'error' && /THREE|shader|WebGL/i.test(m.text())) errors.push(m.text()); });
  await page.evaluate(() => {
    const g = window.__game;
    g.hold(true);
    g.attract = false;
    g.attractAtmo = false;
    g.setPaused(true);
    g.stillQueue.length = 0;
    g.time = 10;
  });
  console.log('ready', tag, quality);
  for (const view of views) {
    if (subset && !subset.split(',').includes(view[0])) continue;
    const { pic, ...stats } = await page.evaluate(([name, label, s, lane, time, cam]) => {
      const g = window.__game, m = g.findMain(label), p = g.phys;
      g.updateSettings({ ...g.settings, time, weather: 'clear' });
      g.placeCar(m, s, lane, 28); g.apLane = lane;
      g.setCam(cam); g.camBlend = 1;
      for (let j = 0; j < 10; j++) g.stream(500);
      if (g.roads.pending(p.x, p.z) || g.terrain.left) throw Error('Incomplete streaming');
      g.traffic.cars.length = 0;
      g.traffic.reseed(7); g.traffic.fill(g.view());
      g.traffic.render(1, g.time, g.car.root.position, g.aoTrafficNear);
      g.car.update(0, 1, p, false, g.time, m);
      g.car.updateCockpit(1, { delta: 0, rpm: 3400, gear: 3, auto: true, limiter: false, speed: 28, throttle: 0.24, brake: 0, paused: false, handling: 0.35, tank: 1, tcs: false, abs: false, ax: 0, ay: 0 });
      for (let j = 0; j < 4; j++) g.updateCamera(1);
      g.env.set(time, 'clear', true);
      for (let j = 0; j < 25; j++) g.weatherTick(0.1);
      g.env.flushEnv();
      g.realism(1);
      g.env.follow(g.car.root.position, g.camera, g.time, 0, g.carVel.set(0, 0, 0));
      g.probeFlush();
      const gl = g.renderer.getContext(), px = new Uint8Array(4);
      g.draw(1000, 0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      if (gl.isContextLost()) throw Error('Context lost');
      if (g.reflected?.group.parent) throw Error('Probe detail leaked into the main view');
      const detail = g.reflected?.group.children.map(m => m.count) ?? [];
      const paint = !!g.probe.texture && g.traffic.meshes[0].body.material.envMap === g.probe.texture;
      const trim = !!g.probe.texture && g.car.interior?.group.userData.materials.alu.envMap === g.probe.texture;
      const projected = g.shadows?.mesh.visible ? g.shadows.mesh.count : 0;
      return { name, detail, paint, trim, projected, time: g.settings.time, quality: g.settings.quality, frame: [g.perfCalls, g.perfTris],
        pose: g.camera.position.toArray(), lamps: g.roads.lampLightState, mats: g.probe.materialCount,
        calls: g.probe.stats.calls, tris: g.probe.stats.tris, pic: gl.canvas.toDataURL() };
    }, view);
    writeFileSync(out + '/' + tag + '-' + quality + '-' + view[0] + '.png', Buffer.from(pic.split(',')[1], 'base64'));
    console.log(JSON.stringify(stats));
    if (stats.calls.some(v => v > 260) || stats.tris.some(v => v > 400000)) errors.push(stats.name + ' exceeded the probe face budget');
    if (stats.detail.length && (!stats.paint || !stats.trim)) errors.push(stats.name + ' missing local reflection');
  }
  if (errors.length) throw Error(errors.join('\n'));
} finally { await close(); }
