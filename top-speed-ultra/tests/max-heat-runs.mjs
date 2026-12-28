// The proofs of the crazier Pursuit (owner-refs/briefs/pursuit-crazier-2026-12-21.md, "Proof"): three drivers, 200 runs
// each, of the real game in Node (tests/max-heat-sim.mjs, tests/max-heat-bots.mjs). No browser.
//   node tests/max-heat-runs.mjs [--runs=200] [--bots=weak,average,strong] [--jobs=3] [--car=rossini-gt] [--seed=1] [--secs=420]
//        [--camp]      each driver against the same driver hiding on the left shoulder (and in the far left lane) 30 s at a time, and all the time
//        [--camps=shoulder,lane,shoulder-always,lane-always]   only these   [--campruns=N]   fewer runs for them
//        [--check]     exit 1 when a proof does not hold
//        [--off=waves,spikes,nitro,light,jets]   parts switched off   [--set=bar.over=0.02,...]  numbers of the table changed for this run
//        [--runlog=N]  prints run N of the first bot second by second   [--json=path]  [--nobuild]
// Every run starts where the game starts one, with its own traffic seed; the same seed gives the same run.
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import { DT, MPH, bundle, load, makeGame, startRun, step } from './max-heat-sim.mjs';
import { Ways } from './max-heat-ways.mjs';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => process.argv.includes('--' + k);
const STARTS = [['I-405 North', 0.12], ['I-5 South', 0.3], ['CA-91 East', 0.35], ['I-405 South', 0.4], ['I-5 North', 0.3]];
const ROADS = arg('roads', 'game');                             // game: I-405 North, where the game starts a Pursuit; all: five freeways in turn

// ------------------------------------------------------------------------------------------------ one run
export async function playRun(M, g, { bot, seed, camp: kind = '', campHeat = 1, secs = 420, off = [], trace = false }) {
  const camp = kind.replace('-always', ''), campS = kind.endsWith('-always') ? 1e9 : 30;
  const { Bot } = await import('./max-heat-bots.mjs');
  const [start, at] = ROADS === 'all' ? STARTS[seed % STARTS.length] : STARTS[0];
  startRun(M, g, { seed, start, at });
  const X = g.chase, base = X.on, ev = [], T = g.traffic; for (const k of off) X.rules[k] = false; for (const k of Object.keys(X.rules)) if (!off.includes(k)) X.rules[k] = true;
  X.on = (e, info) => { base(e, info); ev.push([+X.t.toFixed(1), e, info]); };
  const B = new Bot(M, g, bot, seed, { camp, campHeat, campS }), W = new Ways(g, M.CHASE.swat.long);
  const R = { bot, seed, camp: kind, t: 0, worthS: 0, worth2: 0, idleS: 0, h: [0, 0, 0, 0, 0, 0], arrive: [], near60: 0, under: 0, gaps: [], tight: 0, rows: 0, noWay: 0, vsum: 0, vmax: 0, nitroCrash: 0, spikeEnd: 0, kinds: {}, fail: '', near: '', at: [0, 0, 0, 0, 0, 0], shut: [0, 0, 0, 0, 0, 0], last: 0 };
  let n = 0, heat = X.heat, came = 0, nitroAt = -1e9, hitAt = -1e9; const N = Math.round(secs / DT), log = [], rowsSeen = new Set(), had = new Set();
  let firstUnit = -1; const ids = [];
  for (; n < N && !g.over; n++) {
    ids.length = 0; for (const c of T.cops) ids.push(c.id);        // (who is out before this step: a heat's own unit may join in the step the heat comes)
    B.steer(g.input.c); step(g); W.note();
    const p = g.phys, h = X.heat; R.at[h] += DT;
    // once a second: at the speed it had five seconds ago, was there a line past everything since?
    if (n % 120 === 0 && W.open(5, 5) === false) R.shut[h]++;
    if (h !== heat) {
      if (h > heat) { R.last = +X.t.toFixed(2); R.h[h] = R.h[h] || +X.t.toFixed(2); came = X.t; firstUnit = -1; had.clear(); for (const id of ids) had.add(id); }
      heat = h;
    }
    // each new heat's first new unit: when it is on the road
    if (came && firstUnit < 0) for (const c of T.cops) if (!had.has(c.id)) { firstUnit = X.t - came; R.arrive.push(+firstUnit.toFixed(2)); came = 0; break; }
    if (came && firstUnit < 0 && (g.over || n === N - 1) && X.t - came > 3) R.arrive.push(+(X.t - came).toFixed(2));   // (one that never came counts as late)
    if (h >= 5 && X.squad.near >= 0 && X.squad.near <= 60) R.near60 += DT;
    if (h >= 5) { R.worthS += X.worth * DT; if (X.worth >= 2) R.worth2 += DT; } if (X.idle) R.idleS += DT;
    R.vsum += p.vx; R.vmax = Math.max(R.vmax, p.vx);
    // walk every row of every wave: as you meet it, is there a way through on the ground, whatever the plan said?
    for (const w of X.squad.log) for (const k of w.rows) if (k.metAt >= 0 && !rowsSeen.has(k)) { rowsSeen.add(k); R.rows++; R.kinds[k.kind] = (R.kinds[k.kind] ?? 0) + 1; const free = wayThrough(M, g, k); if (free < 2.2) R.noWay++; else if (free < 3.4) R.tight++; }
    if (ev.length) { const e = ev[ev.length - 1]; if (e[1] === 'nitro' || e[1] === 'chain') nitroAt = e[0]; else if (e[1] === 'hit') hitAt = e[0]; }
    if (trace && n % 120 === 0) log.push(sample(g, X, B));
  }
  const X5 = X.bar, c = T.contacts[0]?.car, why = g.endReason;
  R.t = +g.pur.t.toFixed(1); R.h5 = +X5.reachedAt.toFixed(1); R.held = +X5.held.toFixed(1); R.best = +X5.best.toFixed(1); R.cools = X5.cools; R.peak = X5.peak; R.heat = X.heat; R.score = Math.round(g.score);
  R.end = !g.over ? 'time up' : why === 'Busted' ? (g.endCause === 'floor' ? 'too slow' : 'caught') : why === 'Stopped by SWAT' ? 'swat' : why === 'Hit the wall' ? 'wall' : c?.cop ? (c.blockFor > 0 || rowsNear(X) ? 'roadblock' : 'patrol') : 'traffic';
  // which row it was that ended it: the live one nearest in time, when a unit of it is what was hit, or when traffic was hit within 3 s of meeting it
  { let b = null; for (const k of X.squad.rows) if (k.live && !k.met && k.out && (!b || k.eta < b.eta)) b = k; if (g.over && b && b.eta < 3) { if (R.end === 'roadblock') R.fail = b.kind; R.near = b.kind; } if (R.end === 'roadblock' && !R.fail) R.fail = c.cls === 5 ? 'truck' : 'block'; }
  // hard but fair: hit a car with no line past it from 3 s before, at the speed it had or braking; or slow behind others who left
  // no line back up to the floor at any second of the last eight
  const top = M.FLOOR_MPH[R.heat] / MPH + 5;
  R.wall = R.end === 'traffic' && W.open(3, 4) === false && W.open(3, 4, -9.5) === false ? 1 : 0;
  R.boxed = (R.end === 'too slow' || R.end === 'caught') && [8, 7, 6, 5, 4, 3, 2, 1].every((t) => !W.open(t, 5, 5, top)) ? 1 : 0;
  R.why = why + (g.endCause ? ` (${g.endCause})` : ''); R.spikeEnd = g.over && X.t - hitAt < 8 ? 1 : 0; R.nitroCrash = g.over && X.t - nitroAt < 4 ? 1 : 0;
  R.hits = X.strips.hits; R.laid = { ...X.strips.byWhy }; R.cans = { ...X.cans.stats }; R.chains = X.burn.chains; R.waves = X.squad.waves; R.jets = X.jets.passes; R.passes = g.overtakes; R.nearMisses = g.nearMisses;
  R.locks = X.light.locks; R.shakes = X.light.shakes; R.mean = +(R.vsum / Math.max(1, n) * MPH).toFixed(1); R.vmax = +(R.vmax * MPH).toFixed(0); R.campS = +B.stats.campS.toFixed(1); R.changes = B.stats.changes; R.meanWorth = +X5.worth.toFixed(2);
  R.gaps = X.cans.comes.slice(1).map((x, i) => +(x - X.cans.comes[i]).toFixed(1)); R.radio = X.radio.log.map((l) => [+l.t.toFixed(2), l.id, l.cut ? 1 : 0]); R.ev = ev; if (trace) { R.log = log; R.waveLog = X.squad.log.slice(); }
  R.walls = X.wall ? X.wall.count - X.wall.list.filter((w) => w.live && !w.passed && !w.hit).length : 0; R.golds = X.golds; X.on = base; delete R.vsum;
  return R;
}
const rowsNear = (X) => X.squad.rows.some((k) => k.live && k.kind !== 'strip' && k.eta < 1);
// the widest opening on the ground beside what the police have out as you pass it (m), the shoulders included
function wayThrough(M, g, rec) {
  const P = g.path, p = g.phys, T = g.traffic, bars = [];
  for (const c of T.cops) if (c.path === P && Math.abs(c.s - p.s) < 9) { const w = T.classes[c.cls].wid / 2; bars.push([c.d - w, c.d + w]); }
  if (rec.kind === 'strip') { for (let i = 0; i < P.lanes; i++) if (rec.mask & (1 << i)) bars.push([P.edgeL + 3.66 * i, P.edgeL + 3.66 * (i + 1)]); if (rec.left) bars.push([P.paveL - 1, P.edgeL]); }
  bars.sort((a, b) => a[0] - b[0]); let x = P.wallL, best = 0;
  for (const [a, b] of bars) { best = Math.max(best, a - x); x = Math.max(x, b); }
  return Math.max(best, P.wallR - x);
}
function sample(g, X, B) {
  const p = g.phys, r = X.squad.next, s = X.strips.next(g.view()), P = g.path;
  return { t: Math.round(X.t), mph: Math.round(p.vx * MPH), lane: +((p.d - P.edgeL) / 3.66 - 0.5).toFixed(1), heat: X.heat, bar: +X.bar.bar.toFixed(2), units: X.squad.tail, near: Math.round(X.squad.near), row: r ? `${r.kind} ${r.eta.toFixed(1)}s` : '', strip: s ? Math.round(s.s - p.s) : 0, air: +X.squad.air.toFixed(1), burn: +X.burn.left.toFixed(1), flat: +X.tyres.flat.toFixed(1), light: X.light.state, bust: +g.pur.bust.toFixed(1), score: Math.round(g.score), want: B.lane };
}

// --set: a number of the table ("bar.over"), or of the game itself ("game.heat5Traffic", "game.floorGrace.5")
function put(M, g, set) { for (const [k, v] of Object.entries(set)) { const p = k.split('.'); let t = p[0] === 'game' ? g : M.CHASE; if (p[0] === 'game') p.shift(); for (const w of p.slice(0, -1)) t = t[w]; t[p[p.length - 1]] = v; } }

// ------------------------------------------------------------------------------------------------ the workers
if (process.env.HEAT_WORKER) {
  const o = JSON.parse(process.env.HEAT_WORKER), M = await load();
  const g = await makeGame(M, { car: o.car }); put(M, g, o.set);
  process.on('message', async (job) => { if (!job) { process.exit(0); } process.send(await playRun(M, g, job)); });
  process.send('ready');
}

function pool(jobs, workers, o) {
  return new Promise((done) => {
    const res = Array(jobs.length); let i = 0, left = jobs.length, open = 0;
    const say = process.stdout.isTTY;
    for (let w = 0; w < Math.min(workers, jobs.length); w++) {
      const c = fork(fileURLToPath(import.meta.url), process.argv.slice(2), { env: { ...process.env, HEAT_WORKER: JSON.stringify(o) } }); open++;
      let mine = -1;
      c.on('message', (m) => {
        if (m !== 'ready') { res[mine] = m; left--; if (say && left % 20 === 0) process.stdout.write(`\r${left} to go   `); }
        if (i < jobs.length) { mine = i++; c.send(jobs[mine]); } else { c.send(null); if (--open === 0) done(res); }
      });
      c.on('exit', (code) => { if (code) { console.error('a worker died', code); process.exit(2); } });
    }
  });
}
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0), q = (a, f) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[Math.min(b.length - 1, Math.floor(f * b.length))] : 0; };
const f1 = (x) => x.toFixed(1), pct = (x) => (100 * x).toFixed(0) + '%';

export function report(rows) {
  const n = rows.length, reached = rows.filter((r) => r.h5 >= 0), held = reached.map((r) => r.held), ends = {}; for (const r of rows) ends[r.end] = (ends[r.end] ?? 0) + 1;
  const all = rows.reduce((a, r) => { a.rows += r.rows; a.noWay += r.noWay; a.tight += r.tight; return a; }, { rows: 0, noWay: 0, tight: 0 });
  // the time to Heat 5 of the runs that got there; the climb of the ones that ended first is not hidden: their share is said
  const cans = rows.reduce((a, r) => { for (const k in r.cans) a[k] = (a[k] ?? 0) + r.cans[k]; return a; }, {});
  // (8 s between two radio lines; 4 s after a SWAT wall's, so that the row or the jets behind it are still called: CHASE.swat.quiet. Main chat's ruling, 2026-12-27)
  let close = 0, lines = 0; for (const r of rows) for (let i = 1; i < r.radio.length; i++) { lines++; if (r.radio[i][0] - r.radio[i - 1][0] < (r.radio[i - 1][1] === 'wall' ? 3.99 : 7.99) && !r.radio[i][2]) close++; }
  const kinds = {}, fails = {}; for (const r of rows) { for (const k in r.kinds) kinds[k] = (kinds[k] ?? 0) + r.kinds[k]; if (r.fail) fails[r.fail] = (fails[r.fail] ?? 0) + 1; }
  const at = {}; for (const r of rows) { const k = 'H' + r.heat; at[k] = (at[k] ?? 0) + 1; }
  // each heat's own length, of the runs that got through it; the ones the floor ended, and of them inside the first 15 s of a heat
  const steps = [2, 3, 4, 5].map((h) => mean(rows.filter((r) => r.h[h]).map((r) => r.h[h] - r.h[h - 1]))), slow = rows.filter((r) => r.end === 'too slow');
  const share = (k) => rows.filter((r) => r[k]).length / n, sum = (k, h) => rows.reduce((a, r) => a + r[k][h], 0);
  return { walls: rows.reduce((a, r) => a + (r.walls ?? 0), 0), steps, slow: slow.length / n, slow15: slow.filter((r) => r.heat > 1 && r.t - r.last <= 15).length / n, wall: share('wall'), boxed: share('boxed'), shut: [1, 2, 3, 4, 5].map((h) => sum('shut', h) / Math.max(1, sum('at', h))), kinds, fails, at, n, reached: reached.length / n, h5: mean(reached.map((r) => r.h5)), h5q: [q(reached.map((r) => r.h5), 0.1), q(reached.map((r) => r.h5), 0.5), q(reached.map((r) => r.h5), 0.9), Math.max(0, ...reached.map((r) => r.h5))], run: mean(rows.map((r) => r.t)), runq: [q(rows.map((r) => r.t), 0.1), q(rows.map((r) => r.t), 0.5), q(rows.map((r) => r.t), 0.9)],
    held: mean(held), heldAll: mean(rows.map((r) => r.held)), heldq: [q(held, 0.1), q(held, 0.5), q(held, 0.9)], four: rows.filter((r) => r.peak >= 5 && r.t >= 240).length / n, ends,
    score: mean(rows.map((r) => r.score)), hits: mean(rows.map((r) => r.hits)), hide: mean(rows.map((r) => r.laid.hide)), strips: mean(rows.map((r) => r.laid.wave)), cans: cans.taken / n, canGap: mean(rows.flatMap((r) => r.gaps)), canGapQ: [q(rows.flatMap((r) => r.gaps), 0.05), q(rows.flatMap((r) => r.gaps), 0.95)], chains: mean(rows.map((r) => r.chains)), dares: cans, cools: mean(rows.map((r) => r.cools)),
    waves: mean(rows.map((r) => r.waves)), jets: mean(rows.map((r) => r.jets)), ...all, follow: rows.reduce((a, r) => a + r.near60, 0) / Math.max(1, rows.reduce((a, r) => a + r.held, 0)), arrive: Math.max(0, ...rows.flatMap((r) => r.arrive)), arriveMean: mean(rows.flatMap((r) => r.arrive)), nitroCrash: mean(rows.map((r) => r.nitroCrash)), spikeEnd: mean(rows.map((r) => r.spikeEnd)), close, lines, mph: mean(rows.map((r) => r.mean)), camp: mean(rows.map((r) => r.campS)), idle: mean(rows.map((r) => r.idleS)), golds: mean(rows.map((r) => r.golds)), worth: rows.reduce((a, r) => a + r.worthS, 0) / Math.max(1, rows.reduce((a, r) => a + r.held, 0)), worth2: rows.reduce((a, r) => a + r.worth2, 0) / Math.max(1, rows.reduce((a, r) => a + r.held, 0)) };
}
export function print(name, s) {
  const e = Object.entries(s.ends).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${pct(v / s.n)}`).join(', ');
  console.log(`\n${name} (${s.n} runs)`);
  console.log(`  Heat 5: reached in ${pct(s.reached)} of runs, at ${f1(s.h5)} s on average (10/50/90%: ${s.h5q.slice(0, 3).map(f1).join(' / ')}, latest ${f1(s.h5q[3])}); held ${f1(s.held)} s (10/50/90%: ${s.heldq.map(f1).join(' / ')}), ${f1(s.heldAll)} s counting the runs that never got there`);
  console.log(`  each heat lasts: 1 to 2 ${f1(s.steps[0])} s, 2 to 3 ${f1(s.steps[1])}, 3 to 4 ${f1(s.steps[2])}, 4 to 5 ${f1(s.steps[3])}`);
  console.log(`  a run lasts ${f1(s.run)} s (10/50/90%: ${s.runq.map(f1).join(' / ')}); 4:00 with Heat 5 reached: ${pct(s.four)}; mean ${f1(s.mph)} mph; score ${Math.round(s.score)}`);
  console.log(`  ends: ${e}  (after spikes ${pct(s.spikeEnd)}, within 4 s of a nitro ${pct(s.nitroCrash)})`);
  console.log(`  ended by the floor ${f1(100 * s.slow)}%, inside the first 15 s of a heat ${f1(100 * s.slow15)}%; by a wall of traffic nobody could have passed ${f1(100 * s.wall)}%, slow with no line back up to the floor ${f1(100 * s.boxed)}%; no line past everything at the speed it had, Heat 1 to 5: ${s.shut.map((x) => f1(100 * x)).join(' / ')}% of the time`);
  console.log(`  spikes: ${s.hits.toFixed(2)} hit a run (${s.hide.toFixed(2)} strips for hiding, ${s.strips.toFixed(2)} in waves); far left ${f1(s.camp)} s a run; nitro: ${s.cans.toFixed(2)} taken a run, ${s.chains.toFixed(2)} chained, one comes along every ${f1(s.canGap)} s (5-95%: ${s.canGapQ.map(f1).join('-')})`);
  console.log(`  a second of Heat 5 worth x${s.worth.toFixed(2)} on average, x2 or more ${pct(s.worth2)} of the time; golden runs ${s.golds.toFixed(2)} a run; ${f1(s.idle)} s a run hiding for nothing`);
  console.log(`  dares: truck ${s.dares.truck}, between cars ${s.dares.gap}, past a strip ${s.dares.strip}, past a roadblock ${s.dares.block}, pairs ${s.dares.pair}, open road ${s.dares.open}; ${s.dares.out} went out`);
  console.log(`  waves ${f1(s.waves)} a run, ${s.rows} rows met: no way through ${s.noWay}, tight (under 3.4 m) ${s.tight}; jets ${s.jets.toFixed(2)} a run; followed within 60 m ${pct(s.follow)} of Heat 5; cooled ${s.cools.toFixed(2)} times a run`);
  console.log(`  runs end at ${Object.entries(s.at).sort().map(([k, v]) => `${k} ${pct(v / s.n)}`).join(', ')}; rows met and the runs each ended: ${['block', 'truck', 'wedge', 'strip'].map((k) => `${k} ${s.kinds[k] ?? 0} / ${s.fails[k] ?? 0}`).join(', ')}`);
  console.log(`  SWAT walls met ${s.walls} (${(s.walls / s.n).toFixed(2)} a run); runs that ended at one ${s.ends.swat ?? 0}`);
  console.log(`  a heat's first new unit after ${s.arriveMean.toFixed(2)} s on average, ${s.arrive.toFixed(2)} at most; radio: ${s.lines} lines, ${s.close} too close without a heat change`);
}
export function proofs(S, camp) {
  const P = [], ok = (name, pass, text) => P.push({ name, pass, text });
  // (each heat 20% longer since 2026-12-25, the owner's wish: these were 55 and 80 s, now 1.2 times that)
  for (const b of ['strong', 'average']) if (S[b]) ok(`${b}: Heat 5 inside 66 s`, S[b].h5 <= 66, `${f1(S[b].h5)} s on average, 90% by ${f1(S[b].h5q[2])}`);
  if (S.weak) ok('weak: Heat 5 inside 96 s', S.weak.h5 <= 96 && S.weak.h5q[3] <= 96, `${f1(S.weak.h5)} s on average, the latest ${f1(S.weak.h5q[3])}`);
  if (S.average) ok('average: Heat 5 held 60 to 120 s', S.average.held >= 60 && S.average.held <= 120, `${f1(S.average.held)} s`);
  // (caught may reach 50% for the average driver since the SWAT walls take a road from him: main chat's ruling, 2026-12-27, was 45% like the rest)
  const most = (b, k) => (b === 'average' && k === 'caught' ? 0.5 : 0.45);
  for (const b in S) ok(`${b}: no way of ending over 45%${b === 'average' ? ' (caught: 50%)' : ''}`, Object.entries(S[b].ends).every(([k, v]) => k === 'time up' || v / S[b].n <= most(b, k)), Object.entries(S[b].ends).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${pct(v / S[b].n)}`).join(', '));
  for (const b in S) ok(`${b}: a way through every row`, S[b].noWay === 0, `${S[b].rows} rows, ${S[b].noWay} without`);
  // (hard but fair: the minimum speed may end a run, a wall of traffic with no line past it may not)
  for (const b in S) ok(`${b}: at most one run in a hundred met a wall of traffic nobody could have passed`, S[b].wall + S[b].boxed <= 0.01, `${pct(S[b].wall)} ran into one, ${pct(S[b].boxed)} were slow behind one; the floor ended ${pct(S[b].slow)}, ${pct(S[b].slow15)} in the first 15 s of a heat`);
  for (const b in S) ok(`${b}: at most one radio line in 8 s (4 s after a SWAT wall's)`, S[b].close === 0, `${S[b].lines} lines, ${S[b].close} too close`);
  for (const b in S) ok(`${b}: a new heat's units within 3 s`, S[b].arrive <= 3, `${S[b].arrive.toFixed(2)} s at most`);
  for (const b in camp ?? {}) for (const [k, c] of Object.entries(camp[b])) ok(`${b}: hiding ${k} is not the best strategy`, c.score < S[b].score && c.heldAll < S[b].heldAll, `score ${Math.round(c.score)} against ${Math.round(S[b].score)}, Heat 5 held ${f1(c.heldAll)} s against ${f1(S[b].heldAll)}, run ${f1(c.run)} s against ${f1(S[b].run)}`);
  return P;
}

async function main() {
  if (!flag('nobuild')) await bundle();
  const runs = Number(arg('runs', 200)), bots = arg('bots', 'weak,average,strong').split(','), seed0 = Number(arg('seed', 1)), secs = Number(arg('secs', 420)), off = arg('off', '').split(',').filter(Boolean), car = arg('car', 'rossini-gt');
  const set = Object.fromEntries(arg('set', '').split(',').filter(Boolean).map((x) => { const [k, v] = x.split('='); return [k, Number(v)]; }));
  const t0 = Date.now(), jobs = [], KINDS = [['on the shoulder', 'shoulder'], ['in the far left lane', 'lane'], ['on the shoulder all the time', 'shoulder-always'], ['in the far left lane all the time', 'lane-always']], only = arg('camps', '').split(',').filter(Boolean), campRuns = Number(arg('campruns', runs));
  const camps = flag('camp') ? [['', ''], ...KINDS.filter(([, k]) => !only.length || only.includes(k))] : [['', '']];
  if (arg('runlog', '')) {
    const M = await load(), g = await makeGame(M, { car }); put(M, g, set);
    const r = await playRun(M, g, { bot: bots[0], seed: Number(arg('runlog')), secs, off, trace: true, camp: arg('campkind', '') });
    for (const s of r.log) { const es = r.ev.filter((e) => Math.floor(e[0]) === s.t - 0 || (e[0] >= s.t - 0.5 && e[0] < s.t + 0.5)).map((e) => e[1] + (e[2] ? ' ' + e[2] : '')).join(', '); console.log(`${String(s.t).padStart(3)} ${String(s.mph).padStart(3)} mph lane ${String(s.lane).padStart(4)} H${s.bar.toFixed(2)} tail ${s.units} ${String(s.near).padStart(3)}m ${s.row.padEnd(11)} ${s.strip ? 'strip ' + s.strip + 'm' : ''}${s.burn ? ' NITRO' : ''}${s.flat ? ' FLAT' : ''} ${s.air ? 'air ' + s.air : ''} ${s.light === 'locked' ? 'lit' : ''} ${s.bust ? 'bust ' + s.bust : ''} ${s.score} ${es ? ' <<< ' + es : ''}`); }
    console.log(`end: ${r.why} at ${r.t} s, held ${r.held}, score ${r.score}`);
    console.log(r.waveLog.map((w) => `${w.t.toFixed(1)} H${w.heat}: ` + w.rows.map((k) => `${k.kind}[${[...Array(k.lanes)].map((_, i) => ((k.mask >> i) & 1 ? 'x' : i === k.open ? 'O' : '-')).join('')}] planned ${k.planned} met ${k.metAt} ways ${k.ways} clear ${k.clear}`).join(' + ')).join('\n'));
    return;
  }
  for (const b of bots) for (const [, camp] of camps) for (let i = 0; i < (camp ? campRuns : runs); i++) jobs.push({ bot: b, seed: seed0 + i, camp, secs, off });
  // --sweep="a.b=1,c.d=2;a.b=3": the same runs with each of these changes to the table, one line of result each, and no proofs
  const sweep = arg('sweep', '');
  if (sweep) for (const w of ['', ...sweep.split(';')]) {
    const o = Object.fromEntries(w.split(',').filter(Boolean).map((x) => { const [k, v] = x.split('='); return [k, Number(v)]; })), r = await pool(jobs, Number(arg('jobs', 2)), { set: { ...set, ...o }, car });
    for (const b of bots) { const s = report(r.filter((x) => x.bot === b)); console.log(`${(w || 'as it is').padEnd(40)} ${b.padEnd(8)} h5 ${f1(s.h5)} (${pct(s.reached)}; ${s.steps.map(f1).join('/')}) held ${f1(s.held)} (${s.heldq.map((x) => x.toFixed(0)).join('/')}) run ${f1(s.run)} | ${Object.entries(s.ends).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${pct(v / s.n)}`).join(' ')} | at ${Object.entries(s.at).sort().map(([k, v]) => k + ' ' + pct(v / s.n)).join(' ')} | nitro end ${pct(s.nitroCrash)} spike end ${pct(s.spikeEnd)} hits ${s.hits.toFixed(2)} cans ${s.cans.toFixed(1)} follow ${pct(s.follow)} cools ${s.cools.toFixed(2)} worth ${s.worth.toFixed(2)} x2+ ${pct(s.worth2)} gold ${s.golds.toFixed(2)} idle ${f1(s.idle)} score ${Math.round(s.score)} noway ${s.noWay} late ${s.arrive.toFixed(1)}`); }
  }
  if (sweep) return;
  const res = await pool(jobs, Number(arg('jobs', 2)), { set, car });
  const S = {}, C = {};
  for (const b of bots) { S[b] = report(res.filter((r) => r.bot === b && !r.camp)); print(b, S[b]); for (const [name, camp] of camps) if (camp) { (C[b] ??= {})[name] = report(res.filter((r) => r.bot === b && r.camp === camp)); print(`${b}, hiding ${name}`, C[b][name]); } }
  const P = proofs(S, C); console.log(`\nProofs (${car}, ${runs} runs each${Object.keys(set).length ? ', ' + JSON.stringify(set) : ''}${off.length ? ', off: ' + off : ''}):`);
  for (const x of P) console.log(`  ${x.pass ? 'holds ' : 'FAILS '} ${x.name}: ${x.text}`);
  console.log(`${P.filter((x) => x.pass).length} of ${P.length} hold, in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  const j = arg('json', ''); if (j) writeFileSync(j, JSON.stringify({ S, C, runs: res.map(({ ev, radio, ...r }) => ({ ...r, ev: ev.length > 400 ? [] : ev })) }));
  if (flag('check') && P.some((x) => !x.pass)) process.exit(1);
}
if (!process.env.HEAT_WORKER && process.argv[1] === fileURLToPath(import.meta.url)) await main();
