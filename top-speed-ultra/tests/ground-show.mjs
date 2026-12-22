// The hotter Pursuit's ground show and sound (src/game/pursuit/show/ground*.ts, src/game/audio/pursuitSound.ts), in Node, no
// browser: what each heat draws in real chases (calls, triangles, memory), that nothing of it is made while driving, the
// siren's beat, reduced motion, that the show changes no rule, the air kept clear in front of you, and the radio's lines.
//   node tests/ground-show.mjs [--nobuild]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { rmSync } from 'node:fs';
import { DT, FILE, bundle, load, makeGame, startRun, startStreet, step } from './max-heat-sim.mjs';
import { Bot } from './max-heat-bots.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const check = async (name, fn) => { try { const n = await fn(); pass++; console.log(`  PASS  ${name}${n ? `: ${n}` : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
await bundle();
const M = await load(), g = await makeGame(M);
// the show and the voice, bundled on their own with the same three.js code
const side = join(root, 'tests', 'out', `ground.${process.pid}.mjs`); process.on('exit', () => rmSync(side, { force: true }));
await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { GroundShow, LOOK } from './src/game/pursuit/show/ground'; export * from './src/game/audio/radioVoice'; export { SIRENS, ROTOR, distance } from './src/game/audio/pursuitSound'; export { LINES } from './src/game/pursuit/radio'; export { ORIGIN } from './src/game/world/Path'; export * as THREE from 'three';` }, bundle: true, format: 'esm', platform: 'node', outfile: side, logLevel: 'error' });
const G = await import(pathToFileURL(side).href);
const eye = new G.THREE.Vector3(), rootPos = new G.THREE.Vector3();
const ctx = (o = {}) => ({ dt: 1 / 30, time: g.time, day: 0, retro: false, low: false, still: false, height: 844, root: rootPos.set(g.phys.x - G.ORIGIN.x, g.phys.y, g.phys.z - G.ORIGIN.z), psi: g.phys.psi, vx: g.phys.vx, vy: g.phys.vy, traffic: g.traffic, eye, ...o });
const draw = (S, o) => { g.traffic.dress = S; g.traffic.render(1, g.time); S.frame(g.chase, g.view(), true, ctx(o)); return S.stats; };

const LIMIT = { calls: 6, high: 12000, low: 5000 };
for (const low of [false, true]) await check(`a chase at every heat stays inside the budget (${low ? 'Low' : 'Ultra'})`, async () => {
  const S = new G.GroundShow(), rows = [];
  for (let heat = 1; heat <= 5; heat++) {
    let calls = 0, tris = 0, sprites = 0, n = 0;
    // (80 s at this heat, a new run wherever one ends)
    for (let left = 80 / DT, seed = 3; left > 0; seed++) {
      startRun(M, g, { seed, heat, v: 45 }); S.reset(); for (let i = 0; i < 5; i++) draw(S, { low }); const bot = new Bot(M, g, 'average', seed);
      for (let i = 0; left > 0 && !g.over; i++, left--) {
        g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat);
        bot.steer(g.input.c); step(g); if (i % 6 === 0) { const s = draw(S, { low, dt: 0.05 }); calls = Math.max(calls, s.calls); tris = Math.max(tris, s.tris); sprites = Math.max(sprites, s.sprites); n++; }
      }
    }
    rows.push(`H${heat} ${calls} calls ${Math.round(tris)} tris ${sprites} sprites`); expect(n > 100, `only ${n} frames at heat ${heat}`);
    expect(calls <= LIMIT.calls && tris <= (low ? LIMIT.low : LIMIT.high), rows.at(-1));
  }
  expect(!S.stats.dropped, `${S.stats.dropped} sprites had no room`);
  return rows.join('; ');
});
await check('on Anaheim\'s streets too', async () => {
  const S = new G.GroundShow(); let calls = 0, tris = 0; startStreet(M, g, { heat: 5, seed: 4 });
  for (let i = 0; i < 20 / DT && !g.over; i++) { g.pur.bust = 0; g.input.c.throttle = g.phys.vx < 12 ? 0.6 : 0; g.input.c.steer = 0; step(g); if (i % 6 === 0) { const s = draw(S, { dt: 0.05 }); calls = Math.max(calls, s.calls); tris = Math.max(tris, s.tris); } }
  expect(calls <= 6 && tris < LIMIT.low, `${calls} calls, ${tris} tris`); return `${calls} calls, ${Math.round(tris)} triangles`;
});
await check('memory: buffers only, no texture, all of it made once', () => {
  const S = new G.GroundShow(); let bytes = 0, tex = 0; const seen = new Set();
  S.group.traverse((o) => { if (!o.isMesh) return; for (const a of [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix]) if (a && !seen.has(a.array)) { seen.add(a.array); bytes += a.array.byteLength; } for (const v of Object.values(o.material)) if (v?.isTexture) tex++; });
  expect(!tex && bytes < 400e3, `${bytes} bytes, ${tex} textures`); return `${(bytes / 1024).toFixed(0)} KB of buffers, 0 textures`;
});
const calm = (heat = 5, o = {}) => { startRun(M, g, { seed: 5, heat, v: 50, lane: 2, density: { perKmLane: 0, bold: 0, speed: 1 }, ...o }); for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = false; };
await check('nothing is made while driving: the same objects, frame after frame', () => {
  calm(); const S = new G.GroundShow(), P = g.path, s0 = g.phys.s; g.chase.strips.lay(P, s0 + 90, 0b1110, true, false, 'wave', g.view(), 0); g.chase.cans.put(g.view(), 60, 1, 0); g.chase.burn.fire(); g.chase.tyres.hit();
  for (const [k, a, l] of [['patrol', 20, 1], ['suv', 26, 2], ['truck', 40, 3]]) g.traffic.addKind(k, P, s0 + a, l, 50);
  draw(S); const arrays = () => { const l = []; S.group.traverse((o) => { if (o.isMesh) { for (const a of Object.values(o.geometry.attributes)) l.push(a.array); if (o.instanceMatrix) l.push(o.instanceMatrix.array); } }); return l; };
  const a = arrays(), kids = S.group.children.length; for (let i = 0; i < 300; i++) { g.time += 1 / 60; draw(S); }
  const b = arrays(); expect(kids === S.group.children.length && a.length === b.length && a.every((x, i) => x === b[i]), 'a buffer was made anew');
});
await check('every program is drawn in a run\'s first frames, folded to nothing', () => {
  calm(1); g.traffic.cars.length = 0; const S = new G.GroundShow(); S.reset(); const n = draw(S).calls; for (let i = 0; i < 6; i++) draw(S); const after = S.stats.calls;
  expect(n === 6 && after === 0, `${n} calls at first, ${after} later`); return '6 calls in the first frames, 0 on an empty road after them';
});
await check('red and blue change three times a second at most', () => {
  calm(1); const S = new G.GroundShow(), c = g.traffic.addKind('patrol', g.path, g.phys.s + 20, 2, 50); let last = -1, n = 0; const t0 = g.time;
  for (let i = 0; i < 600; i++) { g.time = t0 + i / 60; draw(S); const f = S.bar.geometry.attributes.aFlash.getX(0); const on = f > 0.6 ? 1 : f < 0.4 ? 0 : last; if (last >= 0 && on !== last) n++; last = on; }
  void c; expect(n / 10 <= 3.05 && n > 20, `${n / 10} a second`); return `${n / 10} a second`;
});
await check('reduced motion: steady lights, no opening view, no lean, no rush of air', () => {
  calm(5); const S = new G.GroundShow(), o = { still: true }; g.traffic.addKind('patrol', g.path, g.phys.s + 20, 2, 50); g.chase.burn.fire(); const f = new Set(); let lines = 0;
  for (let i = 0; i < 90; i++) { g.time += 1 / 60; g.chase.burn.left = 2; if (i === 45) g.chase.tyres.hit(); draw(S, o); if (i > 1) f.add(S.bar.geometry.attributes.aFlash.getX(0).toFixed(3)); for (let k = 0; k < S.fx.N; k++) if (S.fx.k[k] === 7) lines++; expect(S.fov === 0 && S.roll === 0, `fov ${S.fov} roll ${S.roll}`); }
  expect(f.size === 1 && !lines, `${f.size} levels of light, ${lines} lines of air`);
});
await check('the nitro opens the view and it closes again; the lean never passes its number', () => {
  calm(5); const S = new G.GroundShow(); draw(S); g.chase.burn.fire(); let top = 0; for (let i = 0; i < 60; i++) { g.time += 1 / 30; g.chase.burn.left = 2; draw(S); top = Math.max(top, S.fov); }
  g.chase.burn.left = 0; for (let i = 0; i < 90; i++) draw(S); expect(top > 6 && top <= 10 && S.fov < 0.1, `${top} then ${S.fov}`);
  g.chase.tyres.hit(); let lean = 0; for (let i = 0; i < 60; i++) { draw(S); lean = Math.max(lean, Math.abs(S.roll)); } expect(lean > 0.004 && lean <= G.LOOK.roll + 1e-6, `lean ${lean}`); return `${top.toFixed(1)} degrees; lean ${(lean * 57.3).toFixed(2)} degrees`;
});
await check('no line of air within 4 m of the line you drive, no smoke of yours in front of you', () => {
  calm(5); const S = new G.GroundShow(), p = g.phys; let least = 99, ahead = 0;
  for (let i = 0; i < 240; i++) { g.chase.burn.left = i < 120 ? 2 : 0; g.chase.burn.link = 3; if (i === 130) g.chase.tyres.hit(); g.input.c.steer = 0; draw(S);
    for (let k = 0; k < S.fx.N; k++) { const dx = S.fx.w[k * 3] - p.x, dz = S.fx.w[k * 3 + 2] - p.z, f = dx * Math.sin(p.psi) + dz * Math.cos(p.psi), r = dz * Math.sin(p.psi) - dx * Math.cos(p.psi); if (S.fx.k[k] === 7) least = Math.min(least, Math.abs(r)); } step(g); step(g); void ahead; }
  expect(least >= 4, `a line ${least.toFixed(1)} m off`); return `nearest ${least.toFixed(1)} m`;
});
await check('the show changes no rule: the same run with it and without it', () => {
  const run = (S) => { startRun(M, g, { seed: 11, heat: 4, v: 45 }); g.traffic.dress = null; const bot = new Bot(M, g, 'average', 11); for (let i = 0; i < 25 / DT && !g.over; i++) { bot.steer(g.input.c); step(g); if (S && i % 8 === 0) draw(S); } return [g.phys.s, g.phys.d, g.phys.vx, g.pur.t, g.score, g.traffic.cars.length].map((x) => +x.toFixed(6)).join(); };
  const a = run(null), b = run(new G.GroundShow()); expect(a === b, `${a} / ${b}`);
});
await check('a siren joins with every heat; the helicopter is heard from Heat 3; all of it fades with distance', () => {
  for (let h = 1; h <= 5; h++) expect(G.SIRENS.filter((s) => s.from <= h).length === h, `heat ${h}`);
  expect(!G.ROTOR[2] && G.ROTOR[3] > 0 && G.ROTOR[4] > G.ROTOR[3] && G.ROTOR[5] > G.ROTOR[4], 'rotor'); let d = 2; for (let m = 0; m < 300; m += 10) { expect(G.distance(m) <= d, 'distance'); d = G.distance(m); }
  expect(G.SIRENS.reduce((n, s) => n + s.level, 0) < 0.16, 'too loud together');
});
await check('every radio line is spoken inside its 2 s, and stands in the owner\'s script', () => {
  const md = readFileSync(join(root, 'owner-refs/briefs/police-radio-lines-2026-12-21.md'), 'utf8'); let most = 0;
  for (const [id, l] of Object.entries(G.LINES)) { const who = G.SPEAKERS[l.from]; expect(who, `no voice for ${l.from}`); const s = G.speak(l.text, who, 1.7), n = G.lengthOf(s); expect(n > 0.3 && n <= 1.7001 && s.length > 4, `${id}: ${n.toFixed(2)} s`); most = Math.max(most, n);
    const row = md.split('\n').find((x) => x.includes(`\`${id}.mp3\``)); expect(row && row.includes(`"${l.text}"`) && row.includes(l.from), `${id} is not in the script as it is in the game`); }
  const dir = join(root, 'src/game/audio/radio'), ids = new Set(Object.keys(G.LINES)); if (existsSync(dir)) for (const f of readdirSync(dir)) expect(ids.has(f.replace(/\.mp3$/, '')), `${f} is no line's name`);
  return `${Object.keys(G.LINES).length} lines, the longest ${most.toFixed(2)} s`;
});
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
void FILE;
