// The crazier Pursuit on Anaheim's streets (src/game/pursuit/Street.ts), in Node with the real game's step, streets, lights
// and traffic (tests/max-heat-sim.mjs): three drivers, both routes, many runs. No browser.
//   node tests/max-heat-street.mjs [--runs=100] [--bots=weak,average,strong] [--runlog=N --route=0|1] [--nobuild] [--check]
import { fileURLToPath } from 'node:url';
import { DT, MPH, bundle, load, makeGame, startStreet, step } from './max-heat-sim.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => process.argv.includes('--' + k), clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
//        cruise m/s · react s between looks · spikes: sees a strip · nitro: goes for a canister
const SKILL = { weak: { cruise: 14, react: 0.55, spikes: 0.6, nitro: 0.3 }, average: { cruise: 18, react: 0.35, spikes: 0.85, nitro: 0.65 }, strong: { cruise: 24, react: 0.2, spikes: 0.97, nitro: 0.95 } };

// a driver who keeps to the straight road, one of its own direction's lanes, brakes for what is ahead and goes round it if it can
export class StreetBot {
  constructor(g, skill, seed) { this.g = g; this.k = SKILL[skill]; this.r = rng(seed * 104729 + 5); this.lane = -1; this.t = 0; this.next = 0; this.cruise = this.k.cruise; this.seen = new Map(); this.st = 0; }
  steer(c) {
    const g = this.g, p = g.phys, X = g.chase, graph = g.city.graph, k = this.k; this.t += DT;
    const path = g.path, first = X.streets.first, lanes = path.lanes, sn = Math.sin(p.psi), cs = Math.cos(p.psi), v = Math.max(4, p.vx);
    if (this.path !== path) { this.path = path; this.lane = clamp(path.laneOf(p.d), first, lanes - 1); }
    if (this.t >= this.next) {
      this.next = this.t + k.react;
      const free = (L, far) => { let m = far; const d = path.laneCenter(L); for (const o of g.traffic.cars) if (o.path === path && Math.abs(o.d - d) < 2.3) { const ds = o.s - p.s - 5.5; if (ds > -11 && ds < m && o.v < v + 1) m = ds < 0 ? -1 : ds + o.v * 1.5; } return m; };
      let best = this.lane, bs = -1e9;
      for (let L = Math.max(first, this.lane - 1); L <= Math.min(lanes - 1, this.lane + 1); L++) {
        const m = free(L, 90); let sc = Math.min(m, 70) / 10 + (L === this.lane ? 1.2 : 0); if (m < 0 && L !== this.lane) continue;
        for (const q of X.strips.list) if (q.live && !q.passed && q.path === path && q.s > p.s && q.mask & (1 << L)) { if (!this.seen.has(q.id)) this.seen.set(q.id, this.r() < k.spikes); if (this.seen.get(q.id)) sc -= 9; }
        for (const q of X.cans.list) if (q.live && q.gone < 0 && q.path === path && q.s > p.s && q.lane === L) { if (!this.seen.has('c' + q.id)) this.seen.set('c' + q.id, this.r() < k.nitro); if (this.seen.get('c' + q.id)) sc += 3; }
        if (sc > bs) { bs = sc; best = L; }
      }
      this.lane = best;
      let cruise = k.cruise + (X.burn.left > 0 ? 12 : 0);
      for (const o of g.traffic.cars) { const x = o.x - p.x, z = o.z - p.z, gap = x * sn + z * cs, lat = Math.abs(x * cs - z * sn); if (gap > 0 && gap < 70 && lat < 2.3) cruise = Math.min(cruise, Math.max(0, Math.min((gap - 7) * 1.3, Math.sqrt(Math.max(0, (gap - 7) * 12)) + Math.max(0, o.v) * 0.6))); }
      this.cruise = cruise;
    }
    // the line: a point ahead along the straightest legal continuation
    let q = path, s = p.s + 7 + v * 0.62;
    for (let i = 0; i < 5 && s > q.len; i++) {
      const link = graph.links[Math.floor((-q.id - 1) / 2)], node = q.id % 2 ? link.to : link.from; let nx = null, b = 0.5;
      for (const n of graph.nodes.get(node)) { if (n === link || (!n.twoWay && n.from !== node)) continue; const r = n.path(n.from !== node), sc = Math.cos(r.heading(0) - q.heading(q.len)); if (sc > b) { b = sc; nx = r; } }
      if (!nx) break; s -= q.len; q = nx;
    }
    const road = graph.links[Math.floor((-q.id - 1) / 2)], fq = road.twoWay ? road.lanes / 2 : 0;
    const L = clamp(q === path ? this.lane : fq + (this.lane - first), fq, q.lanes - 1), tg = q.at(Math.min(s, q.len), q.laneCenter(L));
    const dx = tg.x - p.x, dz = tg.z - p.z, kk = 2 * (dx * cs - dz * sn) / Math.max(10, dx * dx + dz * dz);
    c.steer = clamp(-(Math.atan(2.7 * kk) + 0.55 * (kk * v - p.r) * (2.7 / v)) / p.maxDelta(), -1, 1);
    c.throttle = clamp((this.cruise - p.vx) * 0.35 + 0.13, 0, 1); c.brake = clamp((p.vx - this.cruise) * 0.3, 0, 1); c.handbrake = false;
  }
}

export function playStreet(M, g, { bot, seed, route, secs = 240, heat = 1, each = null }) {
  startStreet(M, g, { seed, route, heat });
  const X = g.chase, base = X.on, ev = [], B = new StreetBot(g, bot, seed), R = { bot, seed, route, h: [], most: [0, 0, 0, 0, 0, 0], rows: 0, noWay: 0, held: 0 };
  X.on = (e, info) => { base(e, info); ev.push([+X.t.toFixed(1), e, info]); if (e === 'row') { R.rows++; if (!open(g)) R.noWay++; } };
  for (let n = secs / DT; n > 0 && !g.over; n--) {
    B.steer(g.input.c); step(g); const h = X.heat; R.h[h] ??= +X.t.toFixed(1); R.most[h] = Math.max(R.most[h], g.traffic.cops.length);
    if (each && each(X, B)) break;
  }
  X.on = base;
  R.t = +X.t.toFixed(1); R.end = g.over ? g.endReason : 'time up'; R.heat = X.heat; R.held = +X.bar.held.toFixed(1); R.collisions = g.collisions; R.hits = X.strips.hits; R.cans = X.burn.taken; R.strips = X.streets.strips; R.trucks = X.streets.trucks; R.jets = X.jets.passes; R.locks = X.light.locks; R.cools = X.bar.cools; R.mean = +(g.distance / Math.max(1, R.t) * MPH).toFixed(1); R.ev = ev;
  R.fast = X.radio.log.filter((l, i, a) => i && !l.cut && l.t - a[i - 1].t < 7.99).length;
  return R;
}
// as a row goes down: is a lane of your own direction free of it, of cars and of what is parked, 24 m either side of it
function open(g) {
  const X = g.chase, p = g.path, truck = X.streets.truck, k = truck ? null : X.strips.next(g.view()), s = truck ? truck.s : k?.s, m = truck ? 1 << truck.lane : k?.mask ?? 0;
  for (let i = X.streets.first; i < p.lanes; i++) if (!(m & (1 << i)) && !g.traffic.cars.some((c) => c.path === p && Math.abs(c.s - s) < 20 && Math.abs(c.d - p.laneCenter(i)) < 2)) return true;
  return false;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!flag('nobuild')) await bundle();
  const M = await load(), g = await makeGame(M), runs = Number(arg('runs', 100)), bots = arg('bots', 'weak,average,strong').split(',');
  if (arg('runlog', '')) {
    let at = 0; const r = playStreet(M, g, { bot: bots[0], seed: Number(arg('runlog')), route: Number(arg('route', 0)), heat: Number(arg('heat', 1)), secs: Number(arg('secs', 240)), each: (X, B) => { if (X.t < at) return; at += 2; console.log(`${X.t.toFixed(0).padStart(3)} ${(g.phys.vx * MPH).toFixed(0).padStart(3)} mph lane ${B.lane} of ${g.path.lanes} ${g.path.label} H${X.bar.bar.toFixed(2)} units ${g.traffic.cops.length} near ${X.streets.near.toFixed(0)} ${g.streetChase.waiting ? 'signal' : ''} ${X.light.state} ${X.tyres.flat > 0 ? 'FLAT' : ''}${X.burn.left > 0 ? 'NITRO' : ''} ${g.distance.toFixed(0)} m`); } });
    console.log(r.ev.map((e) => e.filter(Boolean).join(' ')).join('\n')); console.log(JSON.stringify({ ...r, ev: undefined })); process.exit(0);
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0); let bad = 0;
  for (const bot of bots) for (const route of [0, 1]) {
    const R = []; for (let i = 0; i < runs / 2; i++) R.push(playStreet(M, g, { bot, seed: i + 1, route }));
    const ends = {}; for (const r of R) ends[r.end] = (ends[r.end] ?? 0) + 1; const h5 = R.filter((r) => r.h[5]).map((r) => r.h[5]);
    console.log(`${bot}, ${M.STREET_CHASES[route].name} (${R.length} runs): ${mean(R.map((r) => r.t)).toFixed(1)} s at ${mean(R.map((r) => r.mean)).toFixed(1)} mph; ends ${Object.entries(ends).map(([k, v]) => `${k} ${v}`).join(', ')}; Heat 5 in ${h5.length} at ${mean(h5).toFixed(1)} s, held ${mean(R.map((r) => r.held)).toFixed(1)} s; units at most ${[1, 2, 3, 4, 5].map((h) => Math.max(...R.map((r) => r.most[h]))).join('/')}; a run: strips ${mean(R.map((r) => r.strips)).toFixed(1)} (hit ${mean(R.map((r) => r.hits)).toFixed(2)}), trucks ${mean(R.map((r) => r.trucks)).toFixed(2)}, nitro ${mean(R.map((r) => r.cans)).toFixed(2)}, jets ${mean(R.map((r) => r.jets)).toFixed(2)}, locks ${mean(R.map((r) => r.locks)).toFixed(1)}, knocks ${mean(R.map((r) => r.collisions)).toFixed(2)}; rows with no free lane ${R.reduce((a, r) => a + r.noWay, 0)} of ${R.reduce((a, r) => a + r.rows, 0)}; radio too soon ${R.reduce((a, r) => a + r.fast, 0)}`);
    bad += R.reduce((a, r) => a + r.noWay + r.fast, 0);
  }
  if (flag('check') && bad) process.exit(1);
}
