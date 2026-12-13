// Save the cockpit under load, then run the built game's engine and brakes
// in isolation on the dynamics harness's straight, with no ability.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export async function capture(page, out) {
  mkdirSync(out, { recursive: true });
  const { pic, ...pose } = await page.evaluate(() => {
    const g = window.__game, p = g.phys, car = g.car;
    g.settings.ultra = false; g.profile.p.xp = 0; g.setCovered(false); g.setCam('cockpit'); g.camBlend = 1;
    const m = g.findMain('I-405 North');
    g.placeCar(m, 1000, 1, 45);
    g.traffic.cars.length = 0;
    for (let i = 0; i < 10; i++) g.stream(500);
    if (g.roads.pending(p.x, p.z) || g.terrain.left) throw Error('Streaming incomplete');
    g.env.set('day', 'clear', true);
    g.head.set(0, 0, 0); g.dip.t = 1; g.shake = 0;
    Object.assign(car.sus, { p: 0, pv: 0, r: 0, rv: 0, h: 0, hv: 0 });
    car.lastJoint = Math.floor(p.s / 15);
    car.update(0, 1, p, false, 0, m);
    for (let i = 0; i < 120; i++) g.updateCamera(1 / 60);
    p.ax = -8; p.ay = 8; p.delta = 0.012;
    for (let i = 1; i <= 12; i++) {
      g.time = i / 60;
      car.update(1 / 60, 1, p, true, g.time, m);
      car.updateCockpit(1 / 60, { delta: p.delta, speed: p.vx, rpm: p.rpm, gear: p.gear, auto: true, limiter: false, throttle: 0, brake: 1 });
      g.updateCamera(1 / 60);
    }
    g.traffic.render(1, g.time, car.root.position, false);
    g.env.follow(car.root.position, g.camera, 0, 0, g.carVel.set(0, 0, 0));
    g.draw(1000, 0);
    const gl = g.renderer.getContext();
    if (gl.isContextLost() || !g.perfCalls) throw Error('No rendered frame');
    return { pic: gl.canvas.toDataURL('image/png'), car: g.driving, road: m.label, station: p.s,
      fov: g.camera.fov, pitch: car.sus.p, roll: car.sus.r, calls: g.perfCalls, triangles: g.perfTris };
  });
  writeFileSync(join(out, 'cockpit.png'), Buffer.from(pic.split(',')[1], 'base64'));
  const rows = await page.evaluate(() => {
    const g = window.__game;
    g.settings.owner = true;
    const points = new Float64Array(301 * 3);
    for (let i = 0; i < 301; i++) points[i * 3 + 1] = i * 100;
    const road = new g.path.constructor(1, 'm', 4, points);
    const net = { wallsNear(x, z, y, r, out) { out.length = 0; } };
    const rows = [];
    for (const id of ['rossini-corsa', 'oc-hyper', 'rossini-scarlatta']) for (const mode of ['survival', 'free']) {
      g.chooseOwnerCar(id); g.applyCarChoice(mode);
      if (g.driving !== id) throw Error('Incorrect car selected');
      const p = new g.phys.constructor();
      p.handling = 0.35; p.grip = g.carGrip; p.auto = p.abs = p.tc = true;
      const c = { throttle: 1, brake: 0, steer: 0, handbrake: false, analog: true };
      p.placeAt(road, 100, road.laneCenter(1), 0);
      let t60 = 0, t100 = 0, max = 0;
      for (let i = 1; i <= 120 * 120; i++) {
        p.step(1 / 120, c, road, net);
        if (p.vx >= 26.8224 && !t60) t60 = i / 120;
        if (p.vx >= 44.704 && !t100) t100 = i / 120;
        max = Math.max(max, p.vx);
      }
      if (!Number.isFinite(max) || !t60 || t100 <= t60) throw Error('Invalid acceleration');
      p.placeAt(road, 100, road.laneCenter(1), 44.704);
      for (let t = 0; t < 0.2; t += 1 / 120) { c.throttle = p.vx < 44.704 ? 0.6 : 0; p.step(1 / 120, c, road, net); }
      const start = p.s;
      c.throttle = 0; c.brake = 1;
      for (let i = 0; i < 120 * 20 && p.vx > 0.5; i++) p.step(1 / 120, c, road, net);
      if (!(p.vx <= 0.5 && p.s > start)) throw Error('Invalid stop');
      rows.push({ id, mode, t60, t100, topMph: max * 2.236936, brakeM: p.s - start, grip: g.carGrip, earnCap: g.earnCap });
    }
    return rows;
  });
  writeFileSync(join(out, 'drive.json'), JSON.stringify({ pose, rows }, null, 2));
}
