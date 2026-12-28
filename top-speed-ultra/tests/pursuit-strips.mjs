// The police and their own spike strips: Pursuit in Node (max-heat-sim.mjs), a strong bot at Heat 3, 4 and 5, a minute each on
// a few seeds; counts the units that drive over a live strip. They steer round it, one at a time where only one lane is
// open. Before 2026-12-27 they drove straight over: 345 of the 488 units that came past one, in 18 minutes of this bot's driving.
//   node tests/pursuit-strips.mjs [seeds]        about 20 s
import { DT, bundle, load, makeGame, startRun, step } from './max-heat-sim.mjs';
import { Bot } from './max-heat-bots.mjs';
await bundle();
const M = await load(), g = await makeGame(M), seeds = +(process.argv[2] ?? 4);
let bad = 0;
const say = (ok, text) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${text}`); if (!ok) bad++; };
for (const heat of [3, 4, 5]) {
  let on = 0, past = 0, strips = 0, jump = 0, units = 0, n = 0; const seen = new Map();
  for (let seed = 1; seed <= seeds; seed++) {
    startRun(M, g, { seed, heat, v: 60 }); const bot = new Bot(M, g, 'strong', seed), ids = new Set();
    for (let i = 0; i < 60 / DT; i++) {
      g.over = false; g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat);
      seen.clear(); for (const c of g.traffic.cops) seen.set(c, [c.s, c.d, c.path]);
      bot.steer(g.input.c); step(g); units += g.traffic.cops.length; n++;
      for (const c of g.traffic.cops) {
        const was = seen.get(c); if (!was || was[2] !== c.path) continue;
        if (c.aim !== undefined) jump = Math.max(jump, Math.abs(c.d - was[1]) / DT);
        for (const k of g.chase.strips.list) if (k.live && k.path === c.path) {
          ids.add(k.id);
          if (was[0] < k.s && c.s >= k.s) { past++; if (M.Strips.over(k, k.path, c.d, g.traffic.classes[c.cls].wid) >= 0.4) on++; }
        }
      }
    }
    strips += ids.size;
  }
  say(strips >= seeds && past > strips / 4, `heat ${heat}: ${strips} strips, ${past} units came past one (${(units / n).toFixed(1)} units about on average)`);
  say(on <= Math.max(2, past * 0.12), `heat ${heat}: ${on} of ${past} drove over it`);
  say(jump <= 6.6, `heat ${heat}: going round it they move sideways at ${jump.toFixed(1)} m/s at most`);
}
console.log(bad ? `${bad} failed` : 'all passed'); process.exit(bad ? 1 : 0);
