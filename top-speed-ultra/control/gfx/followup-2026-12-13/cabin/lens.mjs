// Same cockpit as completion-2026-12-12/lighting/views.mjs, including the 28 m/s camera.
import { open, close } from '../../freeway-pass4/scripts/lib.mjs';
import assert from 'node:assert/strict';
try {
  const { page, errors } = await open({ game: process.argv[2], landscape:false, dpr:2,
    settings:{ quality:'low', style:'retro', qualityChosen:true, adaptive:false, density:'heavy' } });
  const state = await page.evaluate(() => {
    const g = window.__game, m = g.findMain('I-405 North'), p = g.phys;
    g.hold(true); g.attract = false; g.attractAtmo = false;
    g.setPaused(true); g.stillQueue.length = 0; g.time = 10;
    g.updateSettings({ ...g.settings, time: 'day', weather: 'clear' });
    g.placeCar(m, 11508, 3, 28); g.apLane = 3;
    g.setCam('cockpit'); g.camBlend = 1;
    for (let j = 0; j < 10; j++) g.stream(500);
    g.car.update(0,1,p,false,g.time,m);
    g.car.updateCockpit(1, { delta:0, rpm:3400, gear:3, auto:true, limiter:false, speed:28, throttle:0.24, brake:0, paused:false, handling:0.35, tank:1, tcs:false, abs:false, ax:0, ay:0 });
    for (let j=0;j<4;j++) g.updateCamera(1);
    g.camera.updateMatrixWorld(true);
    g.car.arms.group.updateWorldMatrix(true, true);
    const cam = g.camera;
    const lens = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).multiply(g.car.arms.group.matrixWorld);
    return {eye:cam.position.toArray(), lens:lens.toArray(), driver:g.car.config.character,
      scale:g.car.config.look.scale, size:[g.renderer.domElement.width,g.renderer.domElement.height]};
  });
  console.log(JSON.stringify(state));
  assert.deepEqual(errors,[]);
} finally { await close(); }
