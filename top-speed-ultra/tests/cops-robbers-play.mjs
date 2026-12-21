// node tests/cops-robbers-play.mjs [--seed=N] [--rounds=N]
// The fun check for Cops & Robbers (owner-refs/briefs/cops-and-robbers-2026-12-21.md): whole 90 s rounds, headless,
// on the real Anaheim street graph with its signals and light local traffic, the real TagRules and the real TagBot.
// The player's seat is taken by a scripted stand-in that drives the same lanes through LocalTraffic (it is not the
// physics car): "runner" drives away as Robber (mostly toward the cash drop the HUD points at, else at random) and chases as Cop; "chaser" is the same script starting as
// Cop; "idle" never moves. Prints each round's final cash, swaps and the longest stretch with nothing happening (no
// tag, handover or drop), and fails (exit 1) if a round where both sides try has under 2 swaps or a quiet stretch over
// 20 s, or the idle player does not lose.
import { build } from 'esbuild';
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
const pt = CITY_STARTS.find((s) => s.label === 'Anaheim: Platinum Triangle');
const ring = { ...M.ARENA, r: TAG.RING };

function car(path, s, lane, v, cop) {
  const d = path.laneCenter(lane), at = path.at(s, d);
  return { cls: 0, path, s, d, v, v0: v, lane, from: lane, to: lane, t: -1, sig: 0, sigT: 0, acc: 0, ps: s, pd: d, spin: 0, decide: 0, hitT: 0, stopT: 0,
    color: null, side: 1, touched: -99, id: 0, bold: !!cop, x: at.x, z: at.z, y: at.y, h: at.h, cop };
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
  let time = 0, spawned = false; let flipAt = 0;
  const log = [], samples = [];
  while (!rules.done) {
    time += DT;
    if (!spawned) spawned = bot.enter(view(), true);
    else bot.step(DT, view(), rules.cash[0] - rules.cash[1], rules.drop, rules.noBag > TAG.MERCY_S);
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
    for (const e of rules.step(DT, actors)) {
      const ru = rules.holder === 0 ? bot.unit : player;   // (the side that just lost the bag, for a handover)
      if (process.env.TRACE && e.kind === 'handover' && ru) console.log('   handover from', Math.round(Math.hypot(ru.x - ring.x, ru.z - ring.z)), ru.path.label, ru === player ? 'player' : 'bot');
      log.push(`${rules.t.toFixed(1)} ${e.kind}${'by' in e ? ' by ' + e.by : ''}${'to' in e ? ' to ' + e.to : ''}${'why' in e ? ' ' + e.why : ''}`);
      if (e.kind === 'tag' || e.kind === 'handover') { bot.setRole(rules.holder === 1 ? 'robber' : 'cop'); setMine(); rules.drop = null; }   // (a new drop for the new Robber, as Game)
    }
  }
  return { script, cash: rules.cash.map(Math.round), swaps: rules.swaps, quiet: +rules.longestQuiet.toFixed(1), winner: rules.winner === 0 ? 'player' : 'bot', reentries: bot.reentries, why: bot.why, log, samples };
}

let bad = 0;
for (let k = 0; k < ROUNDS; k++) for (const script of ['runner', 'chaser', 'idle']) {
  const o = playRound(script, SEED * 7919 + k * 104729 + script.length);
  const lively = script === 'idle' ? o.winner === 'bot' : o.swaps >= 2 && o.quiet <= QUIET;
  if (!lively) bad++;
  console.log(`${lively ? 'OK  ' : 'BAD '} ${script.padEnd(6)} player ${money(o.cash[0])} bot ${money(o.cash[1])}  ${o.winner} wins  swaps ${o.swaps}  longest quiet ${o.quiet} s  re-entries ${o.reentries} ${JSON.stringify(o.why)}`);
  if (process.argv.includes('--log')) console.log('      ' + o.log.join(' | '));
  if (process.env.WHO) console.log('      ' + o.samples.join(' '));
}
process.exit(bad ? 1 : 0);
