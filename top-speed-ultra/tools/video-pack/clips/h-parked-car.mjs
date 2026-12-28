// parked-car: a slow walk round the parked Rovente in the sun, first person, on Retro Low (the look the new parked car is for).
// Needs a build with claude/parked-hd-2026-12-27 merged in: GAME_HTML=<that build> node h-parked-car.mjs
import { record, tick, RETRO } from '../lib.mjs'; import { parked, CHAD, where, getOut, until, log } from './h-stage.mjs';
const { page, errors, browser } = await parked({ seconds: 18, time: 'day', settings: { ...RETRO, ...CHAD } });
await page.evaluate(() => { const g = window.__game; g.setCam('cockpit'); g.camBlend = 1; }); await getOut(page);
await until(page, () => window.__game.venue()?.phase === 'foot', 'on foot', 1000 / 60); await tick(page, 10);
const FROM = +(process.env.FROM ?? 200), R = +(process.env.R ?? 4.1);
log(JSON.stringify(await page.evaluate(([deg, R]) => {   // stand off the car's front corner, looking at it
  const o = window.__onfoot, g = window.__game, c = o.yourCar().stall, h = g.car.root.rotation.y + deg * Math.PI / 180, x = c.x + Math.sin(h) * R, z = c.z + Math.cos(h) * R;
  const w = o.go(x, z), p = o.pos(); o.look(Math.atan2(c.x - p.x, c.z - p.z) * 180 / Math.PI, -13); return [w, o.pos(), c, g.car.root.rotation.y];
}, [FROM, R])));
await tick(page, 150, 40);
// the look: one long drag, its next step worked out from where you stand (keep the car in the middle, the distance R)
await page.evaluate((R) => {
  const v = document.getElementById('view'), ev = (t, x) => (t === 'pointerdown' ? v : window).dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 9, pointerType: 'mouse', clientX: x, clientY: 250, button: 0 })); let x = 480, rate = 0;
  window.__orbit = { on: () => ev('pointerdown', x), off: () => ev('pointerup', x), step: (go) => { const o = window.__onfoot, p = o.pos(), c = o.yourCar().stall, dx = c.x - p.x, dz = c.z - p.z, r = Math.hypot(dx, dz);
    let d = Math.atan2(dx, dz) + (go ? Math.max(-0.35, Math.min(0.35, (r - R) * -0.35)) : 0) - p.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const want = Math.max(-0.02, Math.min(0.02, d * 0.12)); rate += (want - rate) * 0.12; x -= rate / 0.0042; ev('pointermove', x); return r; } };
}, R);
const T = +(process.env.WALK ?? 690);
await record(page, { name: 'parked-car', seconds: 14, warm: 20, step: async (p, f) => {
  if (f % 60 === 0) log(f, await where(p));
  if (f === 0) await p.evaluate(() => window.__orbit.on());
  if (f === 30) await p.keyboard.down('a'); if (f === T) await p.keyboard.up('a');
  await p.evaluate((go) => window.__orbit.step(go), f > 30 && f < T);
} });
log('page errors', errors.length, errors[0] ?? ''); await browser.close();
