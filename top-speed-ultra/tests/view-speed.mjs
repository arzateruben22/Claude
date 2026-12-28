// The speed along the road the game tells everybody (Game.view().v and .vd: the traffic, the police, the heat) is the speed the car really makes
// along it, straight and in a slide to either side. A sign on its sideways part was wrong: at 30 degrees of slip it said half the speed.
//   node tests/view-speed.mjs
import { headlessGame } from './headless-game.mjs';
const { M } = await headlessGame({});
const ev = Object.fromEntries(['hud', 'over', 'stage', 'loading', 'graphics', 'hudToggle', 'corner', 'toast'].map((k) => [k, () => {}]));
const host = document.createElement('div'); host.parentElement = document.createElement('div');
const g = new M.Game(host, { ...M.loadSettings(), quality: 'low', style: 'standard', adaptive: false, owner: true }, ev); await g.init();
await g.start('survival', 'CA-91 East', 'medium'); g.skipIntro?.();
const p = g.path, P = g.phys, DT = 1e-3, rows = []; let bad = 0;
for (const mph of [60, 150]) for (const deg of [0, 5, 15, 30, 45, -5, -15, -30, -45]) {
  // the car moves along the road at this speed while its nose points `deg` to the side: what a drift is
  const V = mph / 2.236936, a = deg * Math.PI / 180, s = 14000; P.placeAt(p, s, p.laneCenter(2), V); P.psi = p.heading(s) + a; P.vx = V * Math.cos(a); P.vy = -V * Math.sin(a); P.r = 0;
  const v = g.view(), sf = Math.sin(P.psi), cf = Math.cos(P.psi);
  const q = p.project(P.x + (sf * P.vx + cf * P.vy) * DT, P.z + (cf * P.vx - sf * P.vy) * DT, P.s, {}), o = p.project(P.x, P.z, P.s, {}), real = (q.s - o.s) / DT, side = (q.d - o.d) / DT;      // (Physics.ts: how it moves through the world)
  const ok = Math.abs(v.v - real) < V * 0.01 && Math.abs(v.vd - side) < 0.5; if (!ok) bad++;
  if (!ok || mph === 150) rows.push(`${ok ? 'PASS' : 'FAIL'} ${mph} mph, nose ${deg} deg: told ${(v.v * 2.236936).toFixed(0)}, really ${(real * 2.236936).toFixed(0)}; sideways told ${v.vd.toFixed(2)}, really ${side.toFixed(2)} m/s`);
}
console.log(rows.join('\n')); console.log(bad ? `FAIL view-speed: ${bad} of 18` : 'PASS view-speed: 18 of 18'); process.exit(bad ? 1 : 0);
