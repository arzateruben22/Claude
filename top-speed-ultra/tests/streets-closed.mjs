// The town at launch (src/game/streets-open.ts): only the streets round Vega & Vinnie's are open. No browser: the baked map, the
// real physics and the local traffic. node tests/streets-closed.mjs
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
const result = await build({
  stdin: { contents: "export * from './src/game/anaheim/District'; export { Network } from './src/game/world/Network'; export { StreetDirections } from './src/game/anaheim/StreetDirections'; export { CarPhysics } from './src/game/vehicle/Physics'; export * from './src/game/streets-open'; export * from './src/game/venue-names'; export { CITY_STARTS } from './src/game/settings'; export { VENUES } from './src/game/venues'; export { ACTIVITY_ROUTES } from './src/game/anaheim/ActivityRoutes'; export { STREET_CHASES } from './src/game/anaheim/StreetChase'; export { streetSlots } from './src/game/anaheim/Signals'; export { CARS, PAINTS } from './src/game/cars'", resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false, loader: { '.webp': 'empty', '.css': 'empty' },
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const M = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].text).toString('base64'));
let bad = 0; const ok = (c, t, d = '') => { console.log((c ? 'PASS ' : 'FAIL ') + t + (d ? ': ' + d : '')); if (!c) bad++; };
const net = await M.Network.load(), city = new M.District(undefined, undefined, net), g = city.graph;
const open = g.links.filter((l) => !l.closed);
ok(open.every((l) => l.departure || /Claudina|Katella|Anaheim (Way|Boulevard)|Manchester|^$/.test(l.label)) && !open.some((l) => /Harbor|Lot 57|Dupont|Orangewood/.test(l.label)), 'open: Claudina and the block round it; not Harbor, Diamond Boulevard or the house', `${open.length} of ${g.links.length} pieces`);
ok(Object.keys(M.ANAHEIM_EXITS).join() === '124,573', 'two exits lead into town', Object.keys(M.ANAHEIM_EXITS).join());
ok(M.CITY_STARTS.length === 1 && !M.ACTIVITY_ROUTES.length && !M.STREET_CHASES.length, 'one place to start in town, no activity or chase on a closed street', M.CITY_STARTS.map((s) => s.label).join());
const slots = M.streetSlots(g); ok(slots.has('ROAD CLOSED') && slots.has('UNDER CONSTRUCTION') && [...slots.values()].every((s) => s.v > 0.2), 'the sign has its place on the street signs\' sheet');
ok(Object.values(M.PAINTS).every((p, i) => p.length === (Object.keys(M.PAINTS)[i] === 'oc-hyper' ? 4 : 3) && p.filter((x) => x.cash).length === 2), 'every car: its own colour and two to earn');

// the ways in, and out again
for (const ramp of [124, 573]) {
  const path = net.paths[ramp], [, , st] = M.ANAHEIM_EXITS[ramp], q = path.sample(st - 30);
  const c = new M.District(path, { x: q.x, y: q.y, z: q.z }, net), way = new M.StreetDirections(c.graph, net, M.VENUES[1]);
  const found = way.plan(c.graph.entry.path(), 0), legs = way.legs.map((l) => c.graph.links[(-l.path.id - 1) >> 1]);
  ok(found && legs.every((l) => !l.closed), `exit ${ramp}: a way to Vega & Vinnie's on open streets`, legs.map((l) => l.label || 'ramp').join(' > '));
}
const court = g.links.find((l) => l.label === M.BAR_ROAD);
for (const label of ['I-5 North', 'I-5 South', 'CA-57 North']) {
  const main = net.mains.find((p) => p.label === label); if (!main) { ok(false, label + ' is not in the map'); continue; }
  const way = new M.StreetDirections(g, net, main), found = way.plan(court.path(true), 0);
  ok(found && way.legs.every((l) => !g.links[(-l.path.id - 1) >> 1].closed), `from the court back to the ${label}`, found ? way.legs.map((l) => g.links[(-l.path.id - 1) >> 1].label || 'ramp').join(' > ') : 'none');
}
// a car driven flat out at every roadblock stops at it
{
  let past = 0, short = 0, n = 0; const where = [];
  for (const gate of g.gates) for (const o of [-0.6, 0, 0.6]) {
    const p = gate.road.path(), lane = o * gate.half, len = gate.way * (gate.s - (gate.way === 1 ? 0 : p.len)), from = gate.s - gate.way * Math.min(len, 16), at = p.at(from, lane);
    const car = new M.CarPhysics(); Object.assign(car, { y: at.y, s: Math.max(0.5, Math.min(p.len - 0.5, from)), d: lane, vx: 0, vy: 0, r: 0 }); car.x = at.x; car.z = at.z; car.psi = p.heading(from) + (gate.way === 1 ? 0 : Math.PI);
    let deep = -99; n++;
    for (let i = 0; i < 480; i++) { car.step(1 / 120, { steer: 0, throttle: 1, brake: 0, handbrake: false }, p, g); const q = gate.road.nearest(car.x, car.z); deep = Math.max(deep, gate.way * (q.s - gate.s)); }
    if (deep > 0.2) { past++; where.push(`${gate.road.id}/${gate.way}/${o} ${deep.toFixed(1)}`); } else if (deep < -9) { short++; where.push(`short ${gate.road.id}/${gate.way}/${o} ${deep.toFixed(1)}`); }
  }
  ok(g.gates.length > 10 && !past, 'no car gets through a roadblock', `${g.gates.length} roadblocks, ${n} runs, ${past} through, ${short} stopped well before it ${where.slice(0, 8).join('; ')}`);
}
// every open street is open all the way: nothing across it
{
  const hit = [];
  for (const l of open.filter((r) => !r.departure && r.label !== M.BAR_ROAD)) for (const rev of l.twoWay ? [false, true] : [false]) { const p = l.path(rev), out = []; for (let s = 1; s < p.len - 1; s += 1) { const q = p.at(s, p.laneCenter(l.twoWay ? Math.floor(l.lanes / 2) : 0)); g.wallsNear(q.x, q.z, 0, 0.9, out); if (out.length) hit.push(`${l.id}@${s}`); } }
  ok(!hit.length, 'nothing stands across an open street', hit.slice(0, 12).join(' '));
}
// ten minutes of the town's own traffic
{
  const cars = [], at = { x: -6610, z: -9340 }; const who = new Map(); let on = 0, stuck = new Map(), worst = 0;
  const view = { x: at.x, z: at.z, psi: 0, s: 0, d: 0, vx: 0, v: 0, path: court.path(), pathRight: 0 };
  try {
    for (let i = 0; i < 600 * 30; i++) {
      city.time += 1 / 30; city.traffic.step(1 / 30, city.time, cars, view.x, view.z, 5);
      for (const c of cars) { const l = g.links[(-c.path.id - 1) >> 1]; if (l?.closed && (l.path() === c.path || l.path(true) === c.path)) { on++; const k = `${l.id} ${l.label} cls ${c.cls} v0 ${c.v0.toFixed(0)}`; who.set(k, (who.get(k) ?? 0) + 1); } if (c.v0 > 0) { const t = c.v < 0.3 ? (stuck.get(c.id) ?? 0) + 1 / 30 : 0; stuck.set(c.id, t); worst = Math.max(worst, t); } }
    }
    ok(cars.length > 4 && !on, 'the traffic keeps to the open streets', `${cars.length} cars, ${on} on a closed one, longest wait ${worst.toFixed(0)} s ${[...who].slice(0, 6)}`);
  } catch (e) { ok(false, 'the traffic ran', String(e.stack).slice(0, 400)); }
}
console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
