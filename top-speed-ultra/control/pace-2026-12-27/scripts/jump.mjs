// HEAT_FILE=<bundle> node control/pace-2026-12-27/scripts/jump.mjs: s each car needs flat out on the level from a standstill to Heat 1's floor and from each floor to the next, old floors and new
if (!process.env.HEAT_FILE) throw Error('HEAT_FILE=<a bundle made by bundle.mjs>'); process.argv.push('--nobuild');
const { load, makeGame, startRun, step, DT, MPH } = await import('../../../tests/max-heat-sim.mjs'), M = await load();
for (const car of M.CARS) { const g = await makeGame(M, { car: car.id }), out = {};
  for (const F of [[0, 50, 75, 100, 125, 150], [0, 75, 100, 125, 150, 175]]) out[F[5]] = F.slice(0, 5).map((a, i) => { startRun(M, g, { v: a / MPH, lane: 2, density: { perKmLane: 0, bold: 0 } }); g.floorRule = false; for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = false; let n = 0; while (g.phys.vx * MPH < F[i + 1] && n++ < 6000 && !g.over) { g.chase.squad.spawnT = 9; const q = g.path.at(g.phys.s, g.path.laneCenter(2), {}); g.phys.x = q.x; g.phys.z = q.z; g.phys.psi = q.h; g.phys.vy = g.phys.r = 0; g.input.c.throttle = 1; g.input.c.brake = 0; step(g); } return +(n * DT).toFixed(2); });
  console.log(car.name, JSON.stringify(out)); }
