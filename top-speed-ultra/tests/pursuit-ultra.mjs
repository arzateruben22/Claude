// Pursuit on High and Ultra, the detailed cars near you (src/game/traffic/hero.ts), in Node, no browser: they change no
// rule (the same seed gives the same run to the last bit, with them and without), Low never makes them, everybody who reads
// the cars' places still finds every car, and their count and triangles stay in budget.
//   node tests/pursuit-ultra.mjs
import { existsSync, rmSync } from 'node:fs';
import { DT, FILE, bundle, load, makeGame, startRun, step } from './max-heat-sim.mjs';
import { Bot } from './max-heat-bots.mjs';
await bundle(); const M = await load(), g = await makeGame(M);
// (the letters are painted on a canvas: here one that paints nothing)
const pen = new Proxy({}, { get: (_t, k) => (k === 'measureText' ? () => ({ width: 100 }) : () => {}), set: () => true });
globalThis.document = { ...(globalThis.document ?? {}), createElement: () => ({ width: 0, height: 0, getContext: () => pen, style: {} }) };
let pass = 0, fail = 0; const check = (name, ok, saw) => { console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${saw ? `: ${saw}` : ''}`); if (ok) pass++; else fail++; };
const AT = new g.traffic.forward.constructor();
let most = 0, mostT = 0, mostC = 0, lost = 0, drawn = 0;
const run = (seed, heat, look) => {
  startRun(M, g, { seed, heat, v: 45 }); g.traffic.setHero(look); const bot = new Bot(M, g, 'average', seed), T = g.traffic; let h = 2166136261;
  const f = new Float64Array(1), b = new Uint8Array(f.buffer), eat = (x) => { f[0] = x; for (const c of b) h = Math.imul(h ^ c, 16777619) >>> 0; };
  for (let i = 0; i < 30 / DT && !g.over; i++) {
    bot.steer(g.input.c); step(g);
    if (i % 6 === 0) {
      T.render(1, g.time, AT.set(g.phys.x, 0, g.phys.z));
      if (look) { const s = T.hero.stats; most = Math.max(most, (s.kinds['hero-wheel'] ?? 0) / 4); mostT = Math.max(mostT, s.tris); mostC = Math.max(mostC, s.calls); drawn += s.kinds['hero-wheel'] ? 1 : 0; const n = T.classes.reduce((a, _c, k) => a + T.bodyInstances(k).count, 0); if (n !== T.renderOrder.length) lost++; }
    }
    if (i % 30 === 0) { for (const x of [g.phys.s, g.phys.d, g.phys.vx, g.phys.psi, g.score, g.pur.t, g.chase.heat]) eat(x); for (const c of T.cars) { eat(c.s); eat(c.d); eat(c.v); eat(c.cls); } }
  }
  return `${h.toString(16)} ${g.phys.s.toFixed(3)} ${g.score}`;
};
for (const [seed, heat] of [[11, 2], [23, 4], [31, 5]]) {
  // (one game runs them all, and a little of each run is carried into the next: two of each, the first against the first and the second against the second)
  const a = [0, 1].map(() => run(seed, heat, false)).join(', '), b = [0, 1].map(() => run(seed, heat, true)).join(', ');
  check(`seed ${seed}, Heat ${heat}: the same run to the last bit with the detailed cars and without`, a === b, `${a} | ${b}`); }
check('they are drawn, and every car is still in the list the shadows and reflections read', drawn > 100 && !lost, `${drawn} frames with some, ${lost} frames with a car missing`);
check('in budget: at most 40 cars, 420,000 triangles, 9 draw calls', most <= 40 && mostT <= 420000 && mostC <= 9, `${most} cars, ${Math.round(mostT)} triangles, ${mostC} calls`);
g.traffic.setHero(false); check('turned off, nothing of them is left', !g.traffic.hero && !g.traffic.group.children.some((o) => o.name === 'hero-cars'));
if (existsSync(FILE)) rmSync(FILE); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
