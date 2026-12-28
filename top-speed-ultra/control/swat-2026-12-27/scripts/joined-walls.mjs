// Each SWAT wall the bots meet in the joined game: how early it is called, what is near it, and whether there was a line past it and the rows round it,
// from where the car was and from the far left lane.   HEAT_FILE=<bundle> node joined-walls.mjs --bots=average --runs=60 --roads=all [--hold=175] [--set=swat.apart=1.5]
// bundle: node control/pace-2026-12-27/scripts/bundle.mjs <out.mjs>. "becauseOfTheWall": no line with it, one without it. Hindsight: the traffic had reacted to a car that was elsewhere.
import { DT, MPH, load, makeGame, startRun, step } from '../../../tests/max-heat-sim.mjs';
import { Bot } from '../../../tests/max-heat-bots.mjs';
import { Ways } from '../../../tests/max-heat-ways.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const HOLD = +arg('hold', 0) / 2.236936, SET = arg('set', '').split(',').filter(Boolean);
const M = await load(), g = await makeGame(M), S = M.CHASE.swat, W = [], ends = {}, near = []; for (const x of SET) { const [k, v] = x.split('='), q = k.split('.'), z = q.pop(); q.reduce((o, n) => o[n], M.CHASE)[z] = +v; }
const roads = [['I-405 North', 0.12], ['I-5 South', 0.3], ['CA-91 East', 0.35], ['I-405 South', 0.4], ['I-5 North', 0.3]];
class WW extends Ways {
  long = [];
  note() {
    const n = this.n % 12; super.note(); if (n) return; const L = this.log.at(-1), P = L.path, X = this.g.chase; if (this.long.length && this.long.at(-1).path !== P) this.long = [];
    for (const w of X.wall.list) if (w.live && w.path === P) L.cars.push({ id: -w.id, s: w.s + S.long / 2, d: w.d, v: 0, hl: S.long / 2, hw: w.wid / 2 });
    for (const k of X.strips.list) if (k.live && k.path === P) for (let i = 0; i < P.lanes; i++) if (k.mask & (1 << i)) L.cars.push({ id: -99, s: k.s, d: P.edgeL + 3.66 * (i + 0.5), v: 0, hl: 0.5, hw: 1.6 });
    this.long.push(L); if (this.long.length > 260) this.long.shift();
  }
  // a line through everything from `back` s ago until now, from where the car was, or from the far left lane
  thru(back, left, bare) { const keep = this.log, L = this.log = this.long, i0 = L.length - 1 - Math.round(back / 0.1); if (i0 < 0) { this.log = keep; return null; } const d = L[i0].d; if (left) L[i0].d = L[i0].path.edgeL + 1.83; const had = L.map((q) => q.cars); if (bare) for (const q of L) q.cars = q.cars.filter((c) => c.id > -1 || c.id === -99); const r = this.open(back, back); L.forEach((q, i) => { q.cars = had[i]; }); L[i0].d = d; this.log = keep; return r; }
}
for (let seed = +arg('seed', 1), n = +arg('runs', 40); n--; seed++) {
  const [start, at] = roads[arg('roads', 'game') === 'all' ? seed % 5 : 0]; startRun(M, g, HOLD ? { seed, start, at, heat: 5, v: HOLD } : { seed, start, at }); if (HOLD) g.floorRule = false; const X = g.chase, base = X.on; for (const k in X.rules) X.rules[k] = true;
  let boom = -99, bump = -99; const rows = new Set(), open = new Map(), here = []; X.on = (e, i) => { base(e, i); if (e === 'boom') boom = X.t; };
  const bot = new Bot(M, g, arg('bots', 'average'), seed), way = new WW(g);
  for (let i = 0; i < +arg('secs', 420) / DT && !g.over; i++) {
    bot.steer(g.input.c); if (HOLD) { g.phys.vx = HOLD; g.pur.bust = 0; X.bar.lost = 0; } step(g); if (HOLD && g.over) { g.over = false; bump = X.t; } way.note();
    const p = g.phys;
    for (const w of X.wall.list) {
      if (!w.live) continue; let r = open.get(w.id);
      if (w.called && !r) { r = { seed, at: +X.t.toFixed(1), secs: w.secs, mph: Math.round(p.vx * MPH), lane: g.path.laneOf(p.d), row: 99, strip: 99, jet: X.t - boom, exit: 1e9 }; open.set(w.id, r); here.push(r); for (const o of [...w.path.out, ...w.path.inc]) r.exit = Math.min(r.exit, Math.abs(o.s - w.s)); }
      if (r && !r.done && w.path === g.path && p.s > w.s) {
        r.done = X.t; r.passMph = Math.round(p.vx * MPH);
        for (const c of g.traffic.cars) if (c.path === w.path && c.s > w.s - 3 && c.s < w.s + S.long + 3) { const k = g.traffic.classes[c.cls].wid / 2; if (c.d - k < w.d + w.wid / 2) r.inside = c.cop ? 'cop' : 'car'; }
      }
      if (r && w.hit) r.hit = X.t;
      if (r?.done && r.line === undefined && (X.t > r.done + 4 || g.over)) { r.bumped = bump > r.at - 0.5; r.line = way.thru(X.t - r.at, false); r.left = way.thru(X.t - r.at, true); if (r.line === false) r.wallDoesIt = way.thru(X.t - r.at, false, true) === true; if (r.left === false) r.wallDoesItLeft = way.thru(X.t - r.at, true, true) === true; }
      if (r) for (const k of X.strips.list) if (k.live && k.path === w.path) r.strip = Math.min(r.strip, Math.abs(k.s - w.s) / Math.max(20, p.vx));
    }
  }
  for (const wave of X.squad.log) for (const k of wave.rows) if (k.metAt >= 0) for (const r of here) if (r.done) r.row = Math.min(r.row, Math.abs(k.metAt - r.done));
  X.on = base; const last = here.filter((r) => !r.done || X.t - r.done < 6).at(-1), why = g.endReason + (g.endCause ? ` (${g.endCause})` : ''); if (g.over && last) near.push(`${seed}: ${why} ${last.done ? `${(X.t - last.done).toFixed(1)} s after one` : `${(X.t - last.at).toFixed(1)} s after its call`}, call lane ${last.lane}, row ${last.row.toFixed(1)}`);
  if (g.over) ends[g.endReason] = (ends[g.endReason] ?? 0) + 1; W.push(...here);
}
const D = W.filter((r) => r.done && !r.bumped), min = (k) => Math.min(...W.map((r) => r[k])).toFixed(2);
console.log(JSON.stringify({ bot: arg('bots', 'average'), called: W.length, reached: W.filter((r) => r.done).length, clean: D.length, hit: W.filter((r) => r.hit).length, leastCall: min('secs'), leastRow: min('row'), leastStrip: min('strip'), leastExitM: min('exit'), jetsIn3s: W.filter((r) => r.jet < 3).length, noLine: D.filter((r) => r.line === false).length, noLineFromFarLeft: D.filter((r) => r.left === false).length, notKept: D.filter((r) => r.left == null).length, inside: D.filter((r) => r.inside).length, becauseOfTheWall: D.filter((r) => r.wallDoesIt || r.wallDoesItLeft).length, closeRows: D.filter((r) => r.row < 3.5).length, closeRowsNoLine: D.filter((r) => r.row < 3.5 && (r.line === false || r.left === false)).length, fast: D.filter((r) => r.passMph >= 235).length, fastNoLine: D.filter((r) => r.passMph >= 235 && (r.line === false || r.left === false)).length, calledWhileInLane0: W.filter((r) => r.lane <= 0).length, ends }));
for (const r of W) if (r.line === false || r.left === false || r.row < 2.5 || r.strip < 2.5 || r.secs < 4 || r.inside) console.log('  look', JSON.stringify(r)); console.log(near.join('\n'));
