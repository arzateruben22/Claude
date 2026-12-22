// The hotter Pursuit's ground show and sound (src/game/pursuit/show/ground*.ts, src/game/audio/pursuitSound.ts), in Node, no
// browser: what each heat draws in real chases (calls, triangles, memory), that nothing of it is made while driving, the
// siren's beat, reduced motion, the units that are only seen (convoy.ts: how many, never in your lanes, never popping), that the show changes no rule, the air kept clear in front of you, and the radio's lines.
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
await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { GroundShow, LOOK } from './src/game/pursuit/show/ground'; export { CONVOY, LOW_MOST, CLEAR_M } from './src/game/pursuit/show/convoy'; export * from './src/game/audio/radioVoice'; export { SIRENS, ROTOR, distance } from './src/game/audio/pursuitSound'; export { LINES } from './src/game/pursuit/radio'; export { ORIGIN } from './src/game/world/Path'; export * as THREE from 'three';` }, bundle: true, format: 'esm', platform: 'node', outfile: side, logLevel: 'error' });
const G = await import(pathToFileURL(side).href);
const eye = new G.THREE.Vector3(), rootPos = new G.THREE.Vector3();
const ctx = (o = {}) => ({ dt: 1 / 30, time: g.time, day: 0, retro: false, low: false, still: false, height: 844, net: g.net, streets: g.city?.graph ?? null, root: rootPos.set(g.phys.x - G.ORIGIN.x, g.phys.y, g.phys.z - G.ORIGIN.z), psi: g.phys.psi, vx: g.phys.vx, vy: g.phys.vy, traffic: g.traffic, eye, ...o });
const draw = (S, o) => { g.traffic.dress = S; g.traffic.render(1, g.time); S.frame(g.chase, g.view(), true, ctx(o)); return S.stats; };

const LIMIT = { calls: 6, high: 12000, low: 5000 };
for (const low of [false, true]) await check(`a chase at every heat stays inside the budget (${low ? 'Low' : 'Ultra'})`, async () => {
  const S = new G.GroundShow(), rows = [];
  for (let heat = 1; heat <= 5; heat++) {
    let calls = 0, tris = 0, sprites = 0, n = 0, top = '';
    // (80 s at this heat, a new run wherever one ends)
    for (let left = (+process.env.SECS || 80) / DT, seed = 3; left > 0; seed++) {
      startRun(M, g, { seed, heat, v: 45 }); S.reset(); for (let i = 0; i < 5; i++) draw(S, { low }); const bot = new Bot(M, g, 'average', seed);
      for (let i = 0; left > 0 && !g.over; i++, left--) {
        g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat);
        bot.steer(g.input.c); step(g); if (i % 6 === 0) { const s = draw(S, { low, dt: 0.05 }); calls = Math.max(calls, s.calls); if (s.tris > tris) { tris = s.tris; top = `${s.bars} units, ${s.seen} seen, ${s.suvs} SUVs, ${s.trucks} trucks, ${s.strips} strips, ${s.cans} cans`; } sprites = Math.max(sprites, s.sprites); n++; }
      }
    }
    rows.push(`H${heat} ${calls} calls ${Math.round(tris)} tris ${sprites} sprites (${top})`); expect(n > 100, `only ${n} frames at heat ${heat}`);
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
  calm(5); const S = new G.GroundShow(), p = g.phys; let least = 99, ahead = 0, trail = -99;
  for (let i = 0; i < 240; i++) { g.chase.burn.left = i < 120 ? 2 : 0; g.chase.burn.link = 3; if (i === 130) g.chase.tyres.hit(); g.input.c.steer = 0; draw(S, { dt: 2 * DT });
    for (let k = 0; k < S.fx.N; k++) { const dx = S.fx.w[k * 3] - p.x, dz = S.fx.w[k * 3 + 2] - p.z, f = dx * Math.sin(p.psi) + dz * Math.cos(p.psi), r = dz * Math.sin(p.psi) - dx * Math.cos(p.psi); if (S.fx.k[k] === 7) { if (f > -2.2) least = Math.min(least, Math.abs(r)); else trail = Math.max(trail, f); } } step(g); step(g); void ahead; }
  expect(least >= 4, `a line ${least.toFixed(1)} m off`); expect(trail > -90, 'no streak on the road behind the car'); return `nearest ${least.toFixed(1)} m`;
});
await check('the show changes no rule: the same run with it and without it', () => {
  const run = (S) => { startRun(M, g, { seed: 11, heat: 4, v: 45 }); g.traffic.dress = null; const bot = new Bot(M, g, 'average', 11); for (let i = 0; i < 25 / DT && !g.over; i++) { bot.steer(g.input.c); step(g); if (S && i % 8 === 0) draw(S); } return [g.phys.s, g.phys.d, g.phys.vx, g.pur.t, g.score, g.traffic.cars.length].map((x) => +x.toFixed(6)).join(); };
  const a = run(null), b = run(new G.GroundShow()); expect(a === b, `${a} / ${b}`);
});
// ---- the units that are only seen (show/convoy.ts)
const dist = (c) => Math.hypot(c.x - g.phys.x, c.z - g.phys.z), HALF = 0.92;
await check('the convoy: how many at each heat, on both looks', () => {
  const rows = [];
  for (const low of [false, true]) for (let heat = 1; heat <= 5; heat++) {
    startRun(M, g, { seed: 21, heat, v: 60, lane: 2 }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', 21), hist = [];
    for (let i = 0; i < 40 / DT; i++) { g.pur.bust = 0; g.chase.bar.bar = heat + 0.5; if (g.chase.heat !== heat) g.chase.setHeat(heat); if (g.over) g.over = false; bot.steer(g.input.c); step(g); if (i % 4 === 0) { draw(S, { low, dt: 4 * DT }); if (i > 22 / DT) hist.push(S.convoy.count('run')); } }
    const most = Math.max(...hist), want = low ? Math.min(G.LOW_MOST, G.CONVOY[heat]) : G.CONVOY[heat], mid = hist.sort((a, b) => a - b)[hist.length >> 1];
    expect(most <= want && mid === want, `heat ${heat}${low ? ' Low' : ''}: ${mid}, at most ${most}, not ${want}`); if (!low || heat === 5) rows.push(`H${heat}${low ? ' Low' : ''} ${mid}`);
    if (heat < 4) expect(!S.convoy.count('back') && !S.convoy.count('park'), 'units behind or parked before Heat 4');
  }
  return rows.join(', ');
});
await check('they are never in your lanes, never in each other, never made or let go within 150 m of you, never jump', () => {
  let n = 0, born = 1e9, gone = 1e9, fast = 0; const kinds = {};
  for (const [start, at, heat] of [['I-405 North', 0.12, 5], ['I-5 South', 0.3, 5], ['CA-91 East', 0.3, 5], ['CA-57 North', 0.2, 4], ['CA-73 South', 0.4, 5], ['CA-55 South', 0.75, 5]]) {
    startRun(M, g, { seed: 31, heat, v: 60, lane: 1, start, at }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', 31), was = new Map();
    for (let i = 0; i < 60 / DT; i++) {
      g.pur.bust = 0; g.over = false; if (g.chase.heat !== heat) g.chase.setHeat(heat); bot.steer(g.input.c); step(g); if (i % 4) continue; draw(S, { dt: 4 * DT });
      const p = g.path, L = S.convoy.list.filter((c) => c.on), now = new Set(L.map((c) => c.id));
      for (const [id, o] of was) if (!now.has(id)) { gone = Math.min(gone, o.r); was.delete(id); }
      for (const c of L) {
        n++; kinds[c.kind] = (kinds[c.kind] ?? 0) + 1; const r = dist(c), o = was.get(c.id); if (!o) born = Math.min(born, r); else fast = Math.max(fast, Math.hypot(c.x - o.x, c.z - o.z) / (4 * DT)); was.set(c.id, { x: c.x, z: c.z, r });
        const q = p.project(c.x, c.z, g.phys.s + c.u, { s: 0, d: 0 }); if (q.s < 0 || q.s > p.len || Math.abs(p.height(q.s) - c.y) > 3.5) continue;
        expect(q.d + HALF <= p.edgeL + 0.01 || q.d - HALF >= p.edgeR - 0.01, `${start}: a ${c.kind} at ${q.d.toFixed(1)} m, your lanes are ${p.edgeL.toFixed(1)} to ${p.edgeR.toFixed(1)}`);
      }
      for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) if (L[a].body && L[b].body && Math.abs(L[a].y - L[b].y) < 2 && Math.hypot(L[a].x - L[b].x, L[a].z - L[b].z) < 1.9) throw new Error(`${start}: a ${L[a].kind} and a ${L[b].kind} in one place, ${L[a].u.toFixed(0)} m ahead`);
    }
  }
  expect(kinds.run && kinds.back && kinds.park && kinds.over, JSON.stringify(kinds)); expect(born >= G.CLEAR_M && gone >= G.CLEAR_M, `made at ${born.toFixed(0)} m, let go at ${gone.toFixed(0)} m`); expect(fast < 160, `${fast.toFixed(0)} m/s`);
  return `${n} places on six freeways (${Object.keys(kinds).join(', ')}); made no nearer than ${born.toFixed(0)} m, let go no nearer than ${gone.toFixed(0)} m, quickest ${fast.toFixed(0)} m/s`;
});
await check('in Anaheim they stand on the kerb of the side streets: off every lane, on the ground, clear of the other streets', () => {
  let n = 0, born = 1e9; const seen = new Set();
  for (const route of [0, 1]) { startStreet(M, g, { heat: 5, seed: 4, route }); const S = new G.GroundShow(), G2 = g.city.graph; g.autoDrive = false;
    for (let i = 0; i < 60 / DT; i++) { g.over = false; g.pur.bust = 0; g.input.c.steer = 0; g.input.c.throttle = g.phys.vx < 14 ? 0.7 : 0; step(g); if (i % 6) continue; draw(S, { dt: 0.05 });
      for (const c of S.convoy.list) if (c.on) { expect(c.kind === 'mouth', `a ${c.kind} on the streets`); const k = `${c.x.toFixed(1)},${c.z.toFixed(1)}`; if (seen.has(k)) continue; seen.add(k); n++; born = Math.min(born, dist(c));
        for (const r of G2.near(c.x, c.z)) { const p = r.path(), q = p.project(c.x, c.z, p.len / 2, { s: 0, d: 0 }); if (q.s < 0 || q.s > p.len) continue; expect(Math.abs(q.d) - HALF >= p.lanes * M.LANE_W / 2 - 0.02, `${r.label}: ${q.d.toFixed(2)} m off a road ${p.lanes} lanes wide`); }
        const own = G2.near(c.x, c.z).map((r) => r.path()), y = Math.min(...own.map((p) => Math.abs(p.height(Math.max(0, Math.min(p.len, p.project(c.x, c.z, p.len / 2, { s: 0, d: 0 }).s))) - c.y))); expect(y < 0.4, `${y.toFixed(2)} m off the ground`); } } }
  g.city = null; expect(n >= 3 && born >= G.CLEAR_M, `${n} units, nearest made at ${born.toFixed(0)} m`); return `${n} corners, made no nearer than ${born.toFixed(0)} m`;
});
await check('the oncoming traffic is drawn clear of the convoy\'s lanes, and no rule sees it', () => {
  startRun(M, g, { seed: 41, heat: 5, v: 60, lane: 2 }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', 41), m = new G.THREE.Matrix4(); let n = 0, moved = 0;
  for (let i = 0; i < 30 / DT; i++) { g.over = false; g.pur.bust = 0; bot.steer(g.input.c); step(g); if (i % 6) continue; draw(S, { dt: 0.05 }); if (i < 14 / DT) continue;
    const T = S.convoy.twin, count = {}; if (!T) continue;
    for (const c of g.traffic.renderOrder) { const k = (count[c.cls] = (count[c.cls] ?? -1) + 1); if (c.path !== T) continue; g.traffic.meshes[c.cls].body.getMatrixAt(k, m); const x = m.elements[12] + G.ORIGIN.x, z = m.elements[14] + G.ORIGIN.z, q = T.project(x, z, c.s, { s: 0, d: 0 }), u = S.convoy.aside.s - c.s;
      if (u > -120 && u < 250) { n++; expect(q.d - HALF > T.edgeL + 2 * M.LANE_W, `an oncoming car at ${q.d.toFixed(1)}, the convoy's lanes end at ${(T.edgeL + 2 * M.LANE_W).toFixed(1)}`); if (q.d - c.d > 0.2) moved++; } } }
  expect(n > 40, `only ${n}`); return `${n} places, ${moved} of them moved over`;
});
await check('the convoy allocates nothing in a frame', () => {
  startRun(M, g, { seed: 51, heat: 5, v: 70, lane: 2 }); const S = new G.GroundShow(), v = g.view(), c = { dt: 1 / 60, low: false, traffic: g.traffic, net: g.net, streets: null }, C = S.convoy, first = C.list.slice();
  const drive = (n) => { for (let i = 0; i < n; i++) { v.s += 70 / 60; if (v.s > v.path.end - 900) v.s = 900; const a = v.path.at(v.s, v.d); v.x = a.x; v.z = a.z; v.y = a.y; v.psi = a.h; v.v = 70; C.frame(v, 5, false, c); } };
  drive(20000); const base = () => { const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 6000; i++) { const a = v.path.at(v.s, v.d); void a; } return process.memoryUsage().heapUsed - h0; }; base(); let least = 1e9; for (let k = 0; k < 6; k++) { const h0 = process.memoryUsage().heapUsed; drive(6000); const d = process.memoryUsage().heapUsed - h0; if (d >= 0) least = Math.min(least, d / 6000); }
  expect(C.list.every((o, i) => o === first[i]) && C.count('run') > 5, 'the pool changed'); expect(least < 2048, `${least.toFixed(0)} bytes a frame`); return `the same ${first.length} places; ${least.toFixed(0)} bytes a frame of the engine's own boxed numbers (no objects), the test's with them`;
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
