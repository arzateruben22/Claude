// Run the bar's rules (src/game/bar/sim.ts), played by a robot with one thumb. node tests/bar-sim.mjs
import { build } from 'esbuild';
const out = await build({ entryPoints: ['src/game/bar/sim.ts'], bundle: true, write: false, format: 'esm' });
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
let bad = 0; const ok = (c, t, d = '') => { console.log((c ? 'PASS ' : 'FAIL ') + t + (d ? ': ' + d : '')); if (!c) bad++; };
/** what somebody would do next: take the cash, stand on a pad they can pay for, keep the emptiest counter stocked */
function robot(b) {
  const y = b.you, d = (x, z) => Math.hypot(x - y.x, z - y.z);
  const pad = b.pads().find((p) => b.purse.cash() >= b.left(p)); if (pad) return d(pad.x, pad.z) < 0.5 ? null : [pad.x, pad.z];
  const rich = b.counters.filter((c) => c.cash > 25).sort((p, q) => q.cash - p.cash)[0]; if (rich) return rich.def.mat;
  if (y.stack.length) { const it = y.stack[y.stack.length - 1], c = b.counters.filter((q) => q.def.item === it).sort((p, q) => p.stock - q.stock)[0]; if (y.stack.length >= y.cap || robot.going) { robot.going = true; return [c.def.x - c.def.dir, c.def.z]; } } else robot.going = false;
  if (y.stack.length) { const m = b.makers.filter((q) => q.def.item === y.stack[0]).sort((p, q) => q.stock - p.stock)[0]; return [m.def.x, m.def.z + 0.6]; }
  const c = [...b.counters].sort((p, q) => p.stock - q.stock)[0], m = b.makers.filter((q) => q.def.item === c.def.item).sort((p, q) => q.stock - p.stock)[0]; return [m.def.x, m.def.z + 0.6];
}
let cash = 0; const b = new M.Bar(M.fresh(), (n) => { cash += n; }), when = [], per = []; let t = 0, most = 0, stuck = 0, worst = 0, last = [0, 0], outside = 0, inc = 0; const idle = new Map(); let lost = 0;
while (t < 3600 && !b.save.rides) {
  const g = robot(b), w = g && b.way(b.you, g[0], g[1]), dx = w ? w[0] - b.you.x : 0, dz = w ? w[1] - b.you.z : 0, l = Math.hypot(dx, dz) || 1;
  b.step(1 / 30, w ? { x: dx / l, z: dz / l } : { x: 0, z: 0 }); t += 1 / 30; most = Math.max(most, b.guests.length);
  if (Math.hypot(b.you.x - last[0], b.you.z - last[1]) > 0.5) { last = [b.you.x, b.you.z]; stuck = 0; } else worst = Math.max(worst, stuck += 1 / 30);
  if (!b.inside(b.you.x, b.you.z, 0)) outside++; for (const h of b.helpers) if (!b.inside(h.x, h.z, 0)) outside++;
  // somebody who wants to be somewhere and isn't getting there
  for (const h of [...b.helpers, ...b.guests]) { const q = idle.get(h.id); if (!q || !h.moving || Math.hypot(h.x - q.x, h.z - q.z) > 0.5) idle.set(h.id, { x: h.x, z: h.z, t }); else lost = Math.max(lost, t - q.t); }
  for (const e of b.events) { if (e.k === 'done') when.push([e.id, t]); if (e.k === 'cash') inc += e.n; } b.events.length = 0;
  if (Math.floor(t / 120) > per.length) { per.push(Math.round(inc / 2)); inc = 0; }
}
console.log('  unlocked at:', when.map(([i, s]) => `${i} ${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`).join(', ')); console.log('  cash a minute, every two minutes:', per.join(' '));
const gaps = when.map(([i, s], k) => [i, s - (k ? when[k - 1][1] : 0)]), long = [...gaps].sort((p, q) => q[1] - p[1])[0];
ok(b.save.rides === 1 && when.length === M.PADS.length, 'everything can be unlocked, down to the Rovente', `${when.length} of ${M.PADS.length} in ${(t / 60).toFixed(0)} min`);
ok(when[0][1] < 45, 'the first unlock comes quickly', `${when[0][1].toFixed(0)} s`); ok(long[1] < 240, 'never long without a new one', `the longest wait ${long[1].toFixed(0)} s (${long[0]})`);
ok(t > 15 * 60 && t < 50 * 60, 'and it lasts', `${(t / 60).toFixed(0)} min`); ok(!outside, 'nobody walks through a wall'); ok(worst < 12, 'nobody gets stuck', `${worst.toFixed(1)} s`); ok(lost < 6, 'nor do the staff or the guests', `${lost.toFixed(1)} s`); ok(b.save.till >= 0 && b.pads().length <= 3, 'cash never goes below nothing; three pads at most'); ok(most < 60, 'a phone can draw the crowd', `${most} guests at most`);
const again = new M.Bar(M.readSave(JSON.parse(JSON.stringify(b.save))), () => {}); ok([...again.save.done].sort().join() === [...b.save.done].sort().join() && again.rooms.size === 6 && again.helpers.length === b.helpers.length && again.you.cap === b.you.cap, 'closed and opened again: all of it is there');
const junk = M.readSave({ v: 1, done: ['keys', 'vip', 'nope'], paid: { tray1: 1e9, x: 3 }, served: 'a', rides: 1e9 }); ok(!junk.done.length && junk.paid.tray1 === 39 && junk.served === 0 && junk.rides === 9, 'a damaged save opens nothing');
// nothing for nobody: with no thumb on it, a bar without staff earns nothing
{ let n = 0; const q = new M.Bar(M.fresh(), (v) => { n += v; }); for (let i = 0; i < 9000; i++) q.step(1 / 30, { x: 0, z: 0 }); ok(n === 0 && !q.save.till, 'left alone it earns nothing'); }
// the pay: what you take home from here on, played on for ten minutes with everything open; and with nobody at it
{ const was = cash; let u = 0; while (u < 600) { const g = robot(b), w = g && b.way(b.you, g[0], g[1]), dx = w ? w[0] - b.you.x : 0, dz = w ? w[1] - b.you.z : 0, l = Math.hypot(dx, dz) || 1; b.step(1 / 30, w ? { x: dx / l, z: dz / l } : { x: 0, z: 0 }); b.events.length = 0; u += 1 / 30; }
  const min = (cash - was) / 10, hours = 22000 / min / 60; console.log(`  taken home: ${was} on the way to the Rovente, then ${min.toFixed(0)} a minute`);
  ok(hours > 3 && hours < 8, 'the first house takes a while, not for ever', `${hours.toFixed(1)} hours of the bar alone`);
  const p = M.PADS.find((q) => q.ride); ok(b.cost(p) === p.cost * 2, 'the next drive in the Rovente costs more');
  for (let i = 0; i < 1500; i++) b.step(1 / 30, { x: 0, z: 0 }); const idle = cash; for (let i = 0; i < 9000; i++) b.step(1 / 30, { x: 0, z: 0 }); ok(cash === idle, 'a staffed bar with nobody playing pays nothing home'); }
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
