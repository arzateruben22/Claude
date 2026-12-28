// Each SWAT wall the bots meet in the joined game: how early it is called, what is near it, and whether there was a line past it and the rows round it,
// from where the car was and from the far left lane.   HEAT_FILE=<bundle> node joined-walls.mjs --bots=average --runs=60 --roads=all [--hold=175] [--set=swat.apart=1.5]
// bundle: node control/pace-2026-12-27/scripts/bundle.mjs <out.mjs>. "becauseOfTheWall": no line with it, one without it. Hindsight: the traffic had reacted to a car that was elsewhere.
// --seeds=10,39 prints each wall without a line at a constant speed: PRE = the ways out with braking (9.5 m/s2), started 0 to 5 s before its call; CASE = what closed it.
import { DT, MPH, load, makeGame, startRun, step } from '../../../tests/max-heat-sim.mjs';
import { Bot } from '../../../tests/max-heat-bots.mjs';
import { Ways } from '../../../tests/max-heat-ways.mjs';
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const BRK = +arg('brk', 9.5), ONLY = arg('seeds', '').split(',').filter(Boolean).map(Number);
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
  // the same with a speed of one's own: full brakes from `t0` s after the call for `dur` s, then that speed held
  brk(back, t0, dur, a = BRK) {
    const L = this.long, i0 = L.length - 1 - Math.round(back / 0.1); if (i0 < 0) return null;
    const P = L[i0].path, lo = P.edgeL + 1, C = 0.15, n = Math.floor((P.paveR - 1 - lo) / C) + 1, N = Math.round(back / 0.1);
    let at = new Uint8Array(n), s = L[i0].s, v = L[i0].v, vl = 0, who = []; at[Math.max(0, Math.min(n - 1, Math.round((L[i0].d - lo) / C)))] = 1;
    for (let k = 1; k <= N; k++) {
      const t = k * 0.1; if (t > t0 && t <= t0 + dur) v = Math.max(0, v - a * 0.1); s += v * 0.1; vl = Math.min(5, vl + 0.75);
      const w = Math.floor((vl * 0.1) / C + 0.5), snap = L[i0 + k], to = new Uint8Array(n); if (!snap) return null; const near = [];
      for (let j = 0; j < n; j++) if (at[j]) for (let q = Math.max(0, j - w); q <= Math.min(n - 1, j + w); q++) to[q] = 1;
      for (const c of snap.cars) { if (Math.abs(c.s - s) > c.hl + 2.6) continue; near.push(c); const r = c.hw + 1.09; for (let q = Math.max(0, Math.ceil((c.d - r - lo) / C)); q <= Math.min(n - 1, Math.floor((c.d + r - lo) / C)); q++) to[q] = 0; }
      if (!to.some((x) => x)) return { ok: false, t, v: v * MPH, near: near.map((c) => ({ id: c.id, ds: +(c.s - s).toFixed(1), lane: +((c.d - P.edgeL) / 3.66 + 0.5).toFixed(1), v: Math.round(c.v * MPH) })), was: at.reduce((q, x, j) => (x ? [Math.min(q[0], j), Math.max(q[1], j)] : q), [1e9, 0]).map((j) => +(((j * C + 1) / 3.66) + 0.5).toFixed(1)) };
      at = to;
    }
    return { ok: true, v: v * MPH };
  }
  // a line through everything from `back` s ago until now, from where the car was, or from the far left lane
  thru(back, left, bare) { const keep = this.log, L = this.log = this.long, i0 = L.length - 1 - Math.round(back / 0.1); if (i0 < 0) { this.log = keep; return null; } const d = L[i0].d; if (left) L[i0].d = L[i0].path.edgeL + 1.83; const had = L.map((q) => q.cars); if (bare) for (const q of L) q.cars = q.cars.filter((c) => c.id > -1 || c.id === -99); const r = this.open(back, back); L.forEach((q, i) => { q.cars = had[i]; }); L[i0].d = d; this.log = keep; return r; }
}
for (let seed = +arg('seed', 1), n = +arg('runs', 40); n--; seed++) { if (ONLY.length && !ONLY.includes(seed)) continue;
  const [start, at] = roads[arg('roads', 'game') === 'all' ? seed % 5 : 0]; startRun(M, g, HOLD ? { seed, start, at, heat: 5, v: HOLD } : { seed, start, at }); if (HOLD) g.floorRule = false; const X = g.chase, base = X.on; for (const k in X.rules) X.rules[k] = true;
  const hits = []; let boom = -99, bump = -99; const rows = new Set(), open = new Map(), here = []; X.on = (e, i) => { base(e, i); if (e === 'boom') boom = X.t; if (e === 'hit') hits.push(+X.t.toFixed(1)); };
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
      if (r?.done && r.line === undefined && (X.t > r.done + 4 || g.over)) { r.bumped = bump > r.at - 0.5; r.line = way.thru(X.t - r.at, false); if (r.line === false) { const B = X.t - r.at, full = way.brk(B, 0, 99), T = [];
        for (let t0 = 0; t0 <= B; t0 += 0.25) for (const dur of [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 99]) if (way.brk(B, t0, dur)?.ok) T.push([t0, dur]);
        const kinds = {}; for (const c of [...g.traffic.cars]) kinds[c.id] = c.cop ? (g.traffic.classes[c.cls].name ?? 'cls' + c.cls) + ' police' : g.traffic.classes[c.cls].name ?? 'cls' + c.cls;
        const nb0 = way.brk(B, 99, 0), L = way.long, i0 = L.length - 1 - Math.round(B / 0.1), bad = nb0?.near?.filter((c) => c.id === -99 || c.id > 0) ?? [];
        // when what closed it first stood on the road, before the wall's call (s)
        let seen = 0; for (const c of bad) { const me = L[i0 + Math.round(nb0.t / 0.1)]; const src = me.cars.find((x) => x.id === c.id && Math.abs(x.s - (L[i0].s + 0)) < 400); if (!src) continue; for (let j = i0; j >= 0; j--) { const q = L[j].cars.find((x) => x.id === c.id && (c.id > 0 || Math.abs(x.s - src.s) < 1)); if (!q) break; seen = Math.max(seen, (i0 - j) * 0.1); } }
        const pre = {}; for (const e of [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5]) { if (L.length - 1 - Math.round((B + e) / 0.1) < 0) break; let c = 0, none = way.brk(B + e, 99, 0)?.ok, full = way.brk(B + e, 0, 99)?.ok; for (let t0 = 0; t0 <= B + e; t0 += 0.25) for (const d of [0.25, 0.5, 1, 1.5, 2, 3, 4, 99]) if (way.brk(B + e, t0, d)?.ok) c++; pre[e] = `${none ? 'no brakes needed' : full ? 'full brakes' : c ? 'some braking' : 'NONE'} (${c})`; }
        console.log('PRE', JSON.stringify({ bot: arg('bots', 'average'), seed, closedBy: bad.map((c) => c.id === -99 ? 'spikes' : 'car ' + c.id).join(','), stoodBeforeCall: +seen.toFixed(1), startEarlierBy: pre, spikesHitInRunSoFar: X.strips.hits, flat: +X.tyres.flat.toFixed(1), hitTimes: hits.slice(-3) })); const nb = way.brk(B, 99, 0); console.log('CASE', JSON.stringify({ bot: arg('bots', 'average'), seed, wallCalledAt: r.at, passed: +r.done.toFixed(1), window: +B.toFixed(1), mphAtCall: r.mph, laneAtCall: r.lane, wallLeft: true, playerOver: g.over ? g.endReason : 'lived', fullBrakesFromCall: full, waysWithSomeBraking: T.length, latestStart: Math.max(-1, ...T.map((x) => x[0])), leastBraking: T.length ? T.reduce((a, x) => (x[1] < a[1] ? x : a)) : null, noBrakes: nb, who: Object.fromEntries((nb?.near ?? []).concat(full?.near ?? []).map((c) => [c.id, c.id === -99 ? 'spikes' : c.id < 0 ? 'wall' : kinds[c.id] ?? 'gone by now'])) })); } r.left = way.thru(X.t - r.at, true); if (r.line === false) r.wallDoesIt = way.thru(X.t - r.at, false, true) === true; if (r.left === false) r.wallDoesItLeft = way.thru(X.t - r.at, true, true) === true; }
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
