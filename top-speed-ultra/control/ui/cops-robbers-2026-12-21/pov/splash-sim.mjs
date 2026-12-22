// node tests/cops-robbers-play.mjs [--seed=N] [--rounds=N]
// Design check for the splash rules (the plan's numbers are the defaults). Run from top-speed-ultra/ with
// TUNE='{"BOT":{"COP_APART_M":100,"COP_APART_S":4,"BEHIND":[50,60,70,90],"COP_BASE":28}}' S=runner,chaser node <this> --rounds=100
// The fun check for Cops & Robbers (owner-refs/briefs/cops-and-robbers-2026-12-21.md): whole 90 s rounds, headless,
// on the real Anaheim street graph with its signals and light local traffic, the real TagRules and the real TagBot.
// The player's seat is taken by a scripted stand-in that drives the same lanes through LocalTraffic (it is not the
// physics car): "runner" drives away as Robber (mostly toward the cash drop the HUD points at, else at random) and chases as Cop; "chaser" is the same script starting as
// Cop; "idle" never moves. Prints each round's final cash, swaps and the longest stretch with nothing happening (no
// tag, handover or drop), and fails (exit 1) if a round where both sides try has under 2 swaps or a quiet stretch over
// 20 s, or the idle player does not lose.
import { createRequire } from 'node:module';
const { build } = createRequire(process.cwd()+'/package.json')('esbuild');
import { readFile } from 'node:fs/promises';

const { outputFiles } = await build({
  stdin: { contents: "export * from './src/game/copsRobbers'; export { StreetGraph } from './src/game/anaheim/StreetGraph'; export { LocalTraffic } from './src/game/anaheim/LocalTraffic'; export { TagBot, BOT } from './src/game/anaheim/TagBot'; export { CITY_STARTS } from './src/game/settings'; export { LOT_START } from './src/onfoot/lot57/coords'; export { travelLane } from './src/game/anaheim/Turnaround'", loader: 'ts', resolveDir: process.cwd() },
  define: { 'import.meta.env': '{}' }, format: 'esm', platform: 'node', bundle: true, write: false,
  plugins: [{ name: 'raw', setup(b) { b.onLoad({ filter: /drive\.json$/ }, async ({ path }) => ({ contents: await readFile(path, 'utf8'), loader: 'text' })); } }],
});
const M = await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].text).toString('base64'));
const { TagRules, TAG, StreetGraph, LocalTraffic, TagBot, BOT, CITY_STARTS, LOT_START, travelLane, money, handsOver, ARENA_START } = M;

// (TUNE='{"BOT":{"COP_BASE":22},"TAG":{"MERCY_S":20}}' tries other numbers without editing the sources)
if (process.env.TUNE) for (const [k, v] of Object.entries(JSON.parse(process.env.TUNE))) Object.assign(M[k], v);
const arg = (k, d) => Number((process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=')[1]);
const SEED = arg('seed', 1), ROUNDS = arg('rounds', 1), DT = 1 / 60, QUIET = arg('quiet', 20);
const graph = new StreetGraph();
TagRules.touching = () => false;
const P = { REACH: 40, FRONT: 40, REAR: 40, COOL: 0.5, TANK: 4, REFILL: 0.9, NEED: 3, FADE: 15, SLOW_T: 1, SLOW: 0.8, SLOW_FREE: 5, GRACE: 3, GRAB: 6, LOCK: 3, LOOSE: 5, MAG: 12, MAGV: 8,
  T0: 0.25, TV: 50, P_INT: 0.8, P_SIG: 0.6, B_INT: 0.8, B_SIG: 0.9, B_REACH: 40, B_RINT: 3, OPEN: 8, FIRST: 0, ...JSON.parse(process.env.P ?? '{}') };
const pt = CITY_STARTS.find((s) => s.label === 'Anaheim: Platinum Triangle');
const ring = { ...M.ARENA, r: TAG.RING };

function car(path, s, lane, v, cop) {
  const d = path.laneCenter(lane), at = path.at(s, d);
  return { cls: 0, path, s, d, v, v0: v, lane, from: lane, to: lane, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d, spin: 0, decide: 0, hitT: 0, stopT: 0,
    color: null, side: 1, touched: -99, id: 0, bold: !!cop, x: at.x, z: at.z, y: at.y, h: at.h, cop };
}

function splashLayer(rules, rand) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(2 * Math.PI * rand());
  const L = { tank: [P.TANK, P.TANK], cool: [0, 0], next: [0.6, 1.5], n: 0, last: -99, balls: [], bag: null, slow: [0, 0], free: [0, 0], first: -1, shots: [0, 0], hits: [0, 0], pops: 0, t: 0, regrab: 0, auto: 0, reachT: 0 };
  L.step = (dt, a, onSwap) => {   // a: [{x,z,v,h}, ...]
    L.t += dt;
    const h = rules.holder, c = 1 - h;
    for (const i of [0, 1]) { L.tank[i] = Math.min(P.TANK, L.tank[i] + dt / P.REFILL); L.cool[i] -= dt; L.next[i] -= dt; L.slow[i] = Math.max(0, L.slow[i] - dt); L.free[i] = Math.max(0, L.free[i] - dt); }
    if (L.n && L.t - L.last > P.FADE) { L.n--; L.last = L.t; }
    if (L.bag) {
      const b = L.bag; b.t += dt;
      for (const i of [c, h]) {
        if (!a[i] || (i === h && b.t < P.LOCK)) continue;
        const d = Math.hypot(a[i].x - b.x, a[i].z - b.z);
        if (i === c && d < P.MAG && b.t > 0.4) { const k = Math.min(1, P.MAGV * dt / Math.max(d, .01)); b.x += (a[i].x - b.x) * k; b.z += (a[i].z - b.z) * k; }
        if (b.t > 0.4 && d < P.GRAB) { L.bag = null; L.n = 0; if (i === c) { rules.cash[c] += 100; rules.swap(c); rules.mark(); onSwap(); } else { L.regrab++; rules.grace = P.GRACE; } return; }
      }
      if (b.t > P.LOOSE) { L.bag = null; L.n = 0; L.auto++; rules.cash[c] += 100; rules.swap(c); rules.mark(); onSwap(); }
      return;
    }
    if (!a[0] || !a[1]) return;
    const d = Math.hypot(a[0].x - a[1].x, a[0].z - a[1].z);
    if (d < P.REACH) L.reachT += dt;
    for (const i of [0, 1]) {
      const m = a[i], o = a[1 - i], fx = Math.sin(m.h), fz = Math.cos(m.h);
      const ang = Math.acos(Math.max(-1, Math.min(1, ((o.x - m.x) * fx + (o.z - m.z) * fz) / Math.max(d, .1)))) * 57.3;
      const fair = d < (i ? P.B_REACH : P.REACH) && (ang < P.FRONT || (i === h && ang > 180 - P.REAR));
      if (!fair || L.next[i] > 0 || L.cool[i] > 0 || L.tank[i] < 1 || (i === 0 && a.idle)) continue;
      L.tank[i]--; L.cool[i] = P.COOL; L.next[i] = (i ? (i === h ? P.B_RINT : P.B_INT) : P.P_INT) * (0.7 + 0.6 * rand()); L.shots[i]++;
      const T = P.T0 + d / P.TV, s = i ? P.B_SIG : P.P_SIG;
      L.balls.push({ i, t: T, x: o.x + Math.sin(o.h) * o.v * T + gauss() * s, z: o.z + Math.cos(o.h) * o.v * T + gauss() * s });
    }
    for (const b of L.balls) { b.t -= dt; if (b.t > 0) continue; const o = a[1 - b.i], dx = b.x - o.x, dz = b.z - o.z, fx = Math.sin(o.h), fz = Math.cos(o.h);
      if (Math.abs(dx * fx + dz * fz) > 2.3 + .5 || Math.abs(dx * fz - dz * fx) > .95 + .5) continue;
      L.hits[b.i]++; if (b.i === 0 && L.first < 0) L.first = L.t;
      if (1 - b.i === h) { if (rules.grace > 0) continue; L.n++; L.last = L.t; if (L.n >= P.NEED) { L.pops++; L.n = 0; L.balls.length = 0; { const m = a[b.i], D = Math.hypot(m.x - o.x, m.z - o.z) || 1, k = 8 / D; L.bag = { x: o.x + fx * o.v * .5 + (m.x - o.x) * k, z: o.z + fz * o.v * .5 + (m.z - o.z) * k, t: 0 }; } return; } }
      else if (L.free[1 - b.i] <= 0) { L.slow[1 - b.i] = P.SLOW_T; L.free[1 - b.i] = P.SLOW_FREE; } }
    L.balls = L.balls.filter((b) => b.t > 0);
  };
  return L;
}
function playRound(script, seed) {
  let r = seed >>> 0; const rand = () => ((r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296);
  const local = new LocalTraffic(graph), me = new LocalTraffic(graph);
  // the stand-in drives like a player in an arcade chase: it turns round, goes round slow cars and through reds
  const cars = [], cops = [];
  const fleet = { get cars() { return cars; }, cops, addPatrol(p, s, lane, v) {
    if (cars.some((o) => o.path === p && Math.abs(o.s - s) < 16)) return false;
    const c = car(p, s, lane, v, true); cars.push(c); cops.push(c); return true; } };
  // the player's start: the Platinum Triangle start's street, located on the graph
  const q = graph.locate(ARENA_START.x, ARENA_START.z, ARENA_START.h), link = graph.links[Math.floor((-q.path.id - 1) / 2)];
  const player = car(q.path, Math.min(q.s + 40 * rand(), q.path.len - 20), travelLane(link), 0, false);
  me.uTurns = true; me.passer = player; me.runReds = true;
  const first = script === 'chaser' ? 1 : 0;
  const rules = new TagRules(first, ring);
  const bot = new TagBot({ graph, traffic: local }, fleet, first === 0 ? 'cop' : 'robber', ring);
  const view = () => ({ path: player.path, s: player.s, d: player.d, v: player.v, x: player.x, z: player.z, y: player.y, psi: player.h, rel: 0 });
  // the stand-in's junctions: runner away at random, chaser toward the bot two links on
  const chase = (choices) => {
    const u = bot.unit; if (!u) return choices[0];
    let best = choices[0], top = Infinity;
    for (const c of choices) {
      let d = Infinity;
      for (const n of me.turnsFrom(c.path, c.street)) { const i = n.path.n - 1; d = Math.min(d, Math.hypot(n.path.xs[i] - u.x, n.path.zs[i] - u.z)); }
      const i = c.path.n - 1; d = Math.min(d, Math.hypot(c.path.xs[i] - u.x, c.path.zs[i] - u.z));
      if (d < top) { top = d; best = c; }
    }
    return best;
  };
  // the runner: any way on at random, but not out of the arena (a player sees the ring on the HUD)
  const wander = (choices) => {
    const ok = choices.filter((c) => { for (let i = 0; i < c.path.n; i++) if (Math.hypot(c.path.xs[i] - ring.x, c.path.zs[i] - ring.z) > ring.r - 20) return false; return true; });
    const fwd = ok.filter((c) => Math.abs(c.angle) < 2.2);   // (a U-turn only to stay in the arena)
    const list = fwd.length ? fwd : ok.length ? ok : choices;
    // the HUD's arrow points at the cash drop: most of the time the runner takes the way that gets nearer it
    if (rules.drop && dropLink >= 0 && rand() < 0.75) {
      // (the shortest way by junctions to the drop's street, either direction)
      const queue = list.map((turn) => ({ turn, first: turn })), seen = new Set();
      for (let i = 0; i < queue.length && i < 200; i++) {
        const { turn, first } = queue[i];
        if (Math.floor((-turn.path.id - 1) / 2) === dropLink) return first;
        if (seen.has(turn.path)) continue;
        seen.add(turn.path);
        for (const n of me.turnsFrom(turn.path, turn.street)) if (!seen.has(n.path) && Math.abs(n.angle) < 2.2) queue.push({ turn: n, first });
      }
    }
    return list[Math.floor(rand() * list.length)];
  };
  // the stand-in Cop: the shortest way by junctions to the computer's street (either direction, 400 states), else the
  // turn that ends nearest it two links on (a player follows the HUD's arrow)
  const huntBot = (choices) => {
    const u = bot.unit; if (!u) return choices[0];
    const target = Math.floor((-u.path.id - 1) / 2);
    const queue = choices.map((turn) => ({ turn, first: turn })), seen = new Set();
    for (let i = 0; i < queue.length && i < 400; i++) {
      const { turn, first } = queue[i];
      if (Math.floor((-turn.path.id - 1) / 2) === target) return first;
      if (seen.has(turn.path)) continue;
      seen.add(turn.path);
      for (const n of me.turnsFrom(turn.path, turn.street)) if (!seen.has(n.path)) queue.push({ turn: n, first });
    }
    return chase(choices);
  };
  // the chaser: the same intercept search the computer Cop uses, toward the bot's road (a player follows the car they see)
  let dropLink = -1;
  // (the drop's whole street inside the ring, so going for it never costs the bag)
  const inside = (p) => { for (let i = 0; i < p.n; i++) if (Math.hypot(p.xs[i] - ring.x, p.zs[i] - ring.z) > ring.r - 30) return false; return true; };
  const prey = { x: 0, z: 0, path: undefined };
  const role = () => (rules.holder === 0 ? 'robber' : 'cop');
  let mine = '';
  const setMine = () => {
    const want = script === 'idle' ? 'idle' : role();
    if (want === mine) return;
    mine = want;
    me.steerBy(player, want === 'cop' ? huntBot : wander);
    player.v0 = want === 'idle' ? 0 : want === 'cop' ? 23 : 21;
  };
  setMine();
  let time = 0, spawned = false; let flipAt = 0; const L = splashLayer(rules, rand);
  const log = [], samples = [];
  while (!rules.done) {
    time += DT;
    if (!spawned) spawned = bot.enter(view(), true);
    else bot.step(DT, view(), rules.cash[0] - rules.cash[1], rules.drop, rules.noBag > TAG.MERCY_S);
    if (bot.unit && L.slow[1] > 0) bot.unit.v0 *= P.SLOW;
    if (bot.unit && P.OPEN && script === 'chaser' && L.first < 0 && rules.t < 12) bot.unit.v0 = Math.min(bot.unit.v0, P.OPEN);
    player.v0 = (mine === 'idle' ? 0 : mine === 'cop' ? P.PC ?? 23 : P.PR ?? 21) * (L.slow[0] > 0 ? P.SLOW : 1);
    if (bot.unit) { prey.x = bot.unit.x; prey.z = bot.unit.z; if (prey.path !== bot.unit.path && mine === 'cop') { prey.path = bot.unit.path; me.steerBy(player, huntBot); } }
    local.step(DT, time, cars, player.x, player.z, 2.2, true);
    // (a player whose rival is well behind them turns round on the spot, as anyone would with the HUD's arrow pointing
    // back; the street graph has no such turn, so the stand-in swaps to the other side of the road at a crawl, once in 6 s)
    if (mine === 'cop' && bot.unit && time > flipAt && !me.drivers.get(player)?.crossing) {
      const u = bot.unit, dx = u.x - player.x, dz = u.z - player.z, d = Math.hypot(dx, dz);
      const q = d > 60 && (dx * Math.sin(player.h) + dz * Math.cos(player.h)) / d < -0.5 ? graph.locate(player.x, player.z, player.h + Math.PI) : null;
      const bl = q && graph.links[Math.floor((-q.path.id - 1) / 2)];
      if (q && bl && q.path !== player.path && Math.hypot(q.path.at(q.s, 0).x - player.x, q.path.at(q.s, 0).z - player.z) < 30) {
        const back = q.path, s = Math.max(0, Math.min(back.len - 1, q.s)), lane = travelLane(bl);
        player.path = back; player.s = player.ps = s; player.lane = player.from = player.to = lane; player.d = player.pd = back.laneCenter(lane); player.v = 3;
        me.steerBy(player, huntBot); flipAt = time + 6;
      }
    }
    // (as Cop the stand-in closes like a player: across to the Robber's line, hard off the junctions; LocalTraffic's chaser
    // rules, aimed at the computer's car while it is within 100 m)
    const near = mine === 'cop' && bot.unit && Math.hypot(bot.unit.x - player.x, bot.unit.z - player.z) < 100;
    me.chaser = near ? player : undefined;
    me.step(DT, time, [player], near ? bot.unit.x : player.x, near ? bot.unit.z : player.z, 1, false);
    if (!player.path) break;
    // the cash drop: 80-180 m from the Robber and not behind them, on a street in the arena (as Game.tagDrop)
    if (!rules.drop) {
      const holder = rules.holder === 0 ? player : bot.unit ?? player;
      for (let k = 0; k < 30; k++) {
        const l = graph.links[Math.floor(rand() * graph.links.length)];
        if (l.departure || handsOver(l.label) || l.label === 'Lot 57') continue;
        const p = l.path(), a = p.at(p.len / 2, p.laneCenter(travelLane(l))), d = Math.hypot(a.x - holder.x, a.z - holder.z);
        const ahead = (Math.sin(holder.h) * (a.x - holder.x) + Math.cos(holder.h) * (a.z - holder.z)) / Math.max(1, d) > -0.2;
        if (d >= TAG.DROP_NEAR && d <= TAG.DROP_FAR && ahead && inside(p)) { rules.drop = { x: a.x, z: a.z }; dropLink = graph.links.indexOf(l); break; }
      }
    }
    const u = bot.unit;
    if (process.env.TRACE && Math.round(time * 60) % 120 === 0) console.log(time.toFixed(0), 'bot', u ? [Math.round(Math.hypot(u.x - player.x, u.z - player.z)), u.v.toFixed(1), u.v0.toFixed(1), u.path.label, Math.round(u.s)] : 'none', 'me', player.path.label, Math.round(player.s), player.v.toFixed(1));
    if (process.env.WHO && Math.round(time * 60) % 60 === 0) samples.push(`${Math.round(rules.t)}:${rules.holder ? 'B' : 'P'}${u ? Math.round(Math.hypot(u.x - player.x, u.z - player.z)) : '-'}`);
    const actors = [{ x: player.x, z: player.z, y: player.y, v: player.v, venue: false },
      u ? { x: u.x, z: u.z, y: u.y, v: u.v, venue: false } : { x: 1e6, z: 1e6, y: 0, v: 0, venue: false }];
    if (L.bag) actors[rules.holder].v = 0;
    L.step(DT, Object.assign([{ x: player.x, z: player.z, v: player.v, h: player.h }, u ? { x: u.x, z: u.z, v: u.v, h: u.h } : null], { idle: script === 'idle' }), () => { bot.setRole(rules.holder === 1 ? 'robber' : 'cop'); setMine(); rules.drop = null; log.push(rules.t.toFixed(1) + ' grab by ' + rules.holder); });
    for (const e of rules.step(DT, actors)) {
      const ru = rules.holder === 0 ? bot.unit : player;   // (the side that just lost the bag, for a handover)
      if (process.env.TRACE && e.kind === 'handover' && ru) console.log('   handover from', Math.round(Math.hypot(ru.x - ring.x, ru.z - ring.z)), ru.path.label, ru === player ? 'player' : 'bot');
      log.push(`${rules.t.toFixed(1)} ${e.kind}${'by' in e ? ' by ' + e.by : ''}${'to' in e ? ' to ' + e.to : ''}${'why' in e ? ' ' + e.why : ''}`);
      if (e.kind === 'tag' || e.kind === 'handover') { bot.setRole(rules.holder === 1 ? 'robber' : 'cop'); setMine(); rules.drop = null; }   // (a new drop for the new Robber, as Game)
    }
  }
  return { L, script, cash: rules.cash.map(Math.round), swaps: rules.swaps, quiet: +rules.longestQuiet.toFixed(1), winner: rules.winner === 0 ? 'player' : 'bot', reentries: bot.reentries, why: bot.why, log, samples };
}


const med = (v) => [...v].sort((a, b) => a - b)[v.length >> 1];
for (const script of (process.env.S ?? 'runner,chaser,idle').split(',')) {
  const R = []; for (let k = 0; k < ROUNDS; k++) R.push(playRound(script, SEED * 7919 + k * 104729 + script.length));
  const f = R.map((r) => r.L.first < 0 ? 99 : r.L.first), s = (g) => R.reduce((a, r) => a + g(r), 0) / R.length;
  console.log(script.padEnd(7), 'win', Math.round(100 * s((r) => r.winner === 'player')) + '%', 'cash', Math.round(s((r) => r.cash[0])), Math.round(s((r) => r.cash[1])), 'swaps med', med(R.map((r) => r.swaps)), 'min', Math.min(...R.map((r) => r.swaps)), '>=2', Math.round(100 * s((r) => r.swaps >= 2)) + '%', 'first splash med', med(f).toFixed(1), 'p90', [...f].sort((a, b) => a - b)[Math.floor(f.length * .9)].toFixed(1), 'quiet med', med(R.map((r) => r.quiet)), 'reach s', s((r) => r.L.reachT).toFixed(0), 'shots/hits P', s((r) => r.L.shots[0]).toFixed(1), s((r) => r.L.hits[0]).toFixed(1), 'B', s((r) => r.L.shots[1]).toFixed(1), s((r) => r.L.hits[1]).toFixed(1), 'pops', s((r) => r.L.pops).toFixed(1), 'regrab', s((r) => r.L.regrab).toFixed(2), 'auto', s((r) => r.L.auto).toFixed(2));
}
