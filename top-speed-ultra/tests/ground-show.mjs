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
import { HOLD, sizes } from './ground-size.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
let pass = 0, fail = 0;
const check = async (name, fn) => { try { const n = await fn(); pass++; console.log(`  PASS  ${name}${n ? `: ${n}` : ''}`); } catch (e) { fail++; console.log(`  FAIL  ${name}: ${e.message}`); } };
const expect = (c, m) => { if (!c) throw new Error(m); };
await bundle();
const M = await load(), g = await makeGame(M);
// the show and the voice, bundled on their own with the same three.js code
const side = join(root, 'tests', 'out', `ground.${process.pid}.mjs`); process.on('exit', () => rmSync(side, { force: true }));
await build({ stdin: { resolveDir: root, loader: 'ts', contents: `export { GroundShow, LOOK } from './src/game/pursuit/show/ground'; export { AirShow } from './src/game/pursuit/show/airShow'; export { FADE_M, NOZZLE_M } from './src/game/pursuit/show/groundFx'; export { BIG, NOSE, HALF_L, HALF_W, CONVOY, WAIT, KERBS, LOW_KERBS, LOW_MOST, CLEAR_M } from './src/game/pursuit/show/convoy'; export * from './src/game/audio/radioVoice'; export { SIRENS, ROTOR, distance } from './src/game/audio/pursuitSound'; export { LINES } from './src/game/pursuit/radio'; export { ORIGIN } from './src/game/world/Path'; export * as THREE from 'three';` }, bundle: true, format: 'esm', platform: 'node', outfile: side, logLevel: 'error' });
const G = await import(pathToFileURL(side).href);
const spot = { x: 0, y: 0, z: 0, h: 0 }, eye = new G.THREE.Vector3(), rootPos = new G.THREE.Vector3();
const ctx = (o = {}) => ({ dt: 1 / 30, time: g.time, day: 0, retro: false, low: false, still: false, height: 844, net: g.net, streets: g.city?.graph ?? null, root: rootPos.set(g.phys.x - G.ORIGIN.x, g.phys.y, g.phys.z - G.ORIGIN.z), psi: g.phys.psi, vx: g.phys.vx, vy: g.phys.vy, traffic: g.traffic, eye, ...o });
const draw = (S, o) => { g.traffic.dress = S; g.traffic.render(1, g.time); S.frame(g.chase, g.view(), true, ctx(o)); return S.stats; };

// the most the air show ever draws at a heat: both helicopters (and at Heat 5 the jets), and its lights at their most (tests/pursuit-air.mjs)
const airTris = (low, heat) => { const A = new G.AirShow(), f = A.frames[low ? 'low' : 'high'].g; return Math.round((heat === 5 ? f.jets : f.cop) / 3 + 2 * AIR_QUADS[heat]); }, AIR_QUADS = { 4: 45, 5: 84 };
const LIMIT = { calls: 7, high: 12000, low: 5000 };      // (6 calls until 2026-12-27; the SWAT wall is the seventh, tests/swat-wall.mjs; the triangles are what they were)
for (const low of [false, true]) await check(`a chase at every heat stays inside the budget (${low ? 'Low' : 'Ultra'})`, async () => {
  const S = new G.GroundShow(), rows = [];
  for (let heat = 1; heat <= 5; heat++) {
    let calls = 0, tris = 0, sprites = 0, n = 0, top = '';
    // (80 s at this heat, a new run wherever one ends)
    for (let left = (+process.env.SECS || 80) / DT, seed = 3; left > 0; seed++) {
      startRun(M, g, { seed, heat, v: 45 }); S.reset(); for (let i = 0; i < 5; i++) draw(S, { low }); const bot = new Bot(M, g, 'average', seed);
      for (let i = 0; left > 0 && !g.over; i++, left--) {
        g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat);
        bot.steer(g.input.c); step(g); if (i % 6 === 0) { const s = draw(S, { low, dt: 0.05 }); calls = Math.max(calls, s.calls); if (s.tris > tris) { tris = s.tris; top = `${s.bars} units, ${s.seen} seen, ${s.suvs} SUVs, ${s.trucks} trucks, ${s.strips} strips, ${s.cans} cans, ${s.walls} SWAT walls`; } sprites = Math.max(sprites, s.sprites); n++; }
      }
    }
    rows.push(`H${heat} ${calls} calls ${Math.round(tris)} tris ${sprites} sprites (${top})`); expect(n > 100, `only ${n} frames at heat ${heat}`);
    expect(calls <= LIMIT.calls && tris <= (low ? LIMIT.low : LIMIT.high), rows.at(-1));
  }
  expect(!S.stats.dropped, `${S.stats.dropped} sprites had no room`);
  return rows.join('; ');
});
for (const low of [false, true]) await check(`driving up to a SWAT wall and past it, everything else out too, stays inside it (${low ? 'Low' : 'Ultra'})`, () => {
  const S = new G.GroundShow(), X = g.chase; let calls = 0, tris = 0, sprites = 0, walls = 0, top = '';
  for (const seed of [3, 4, 5, 6]) {
    startRun(M, g, { seed, start: 'CA-91 East', at: 0.1, heat: 5, v: 60, lane: 2 }); S.reset(); const bot = new Bot(M, g, 'strong', seed); for (let i = 0; i < 6 / DT; i++) { g.pur.bust = 0; bot.steer(g.input.c); step(g); g.over = false; }
    const p = g.path; let s = g.phys.s + 780; while (X.wall.fit(p, s, g.net)) s += 25; const w = X.wall.put(X.wall.list[0], p, s, X.t, 780); w.live = true;
    for (let i = 0; i < 40 / DT && g.phys.s < s + 260 && g.path === p; i++) { g.pur.bust = 0; bot.steer(g.input.c); step(g); g.over = false; if (i % 6 === 0) { const q = draw(S, { low, dt: 0.05 }); calls = Math.max(calls, q.calls); sprites = Math.max(sprites, q.sprites); if (q.walls) walls++; if (q.walls && q.tris > tris) { tris = q.tris; top = `${q.bars} units, ${q.seen} seen, ${q.suvs} SUVs, ${q.trucks} trucks, ${q.strips} strips, ${Math.round(s - g.phys.s)} m before it`; } } }
  }
  expect(walls > 100, `a wall in only ${walls} frames`); expect(calls <= LIMIT.calls && tris <= (low ? LIMIT.low : LIMIT.high) && !S.stats.dropped, `${calls} calls, ${tris} triangles (${top}), ${S.stats.dropped} sprites had no room`); return `${calls} calls, ${tris} triangles at most (${top}), ${sprites} sprites`;
});
await check('on Anaheim\'s streets too', async () => {
  const S = new G.GroundShow(); let calls = 0, tris = 0; startStreet(M, g, { heat: 5, seed: 4 });
  for (let i = 0; i < 20 / DT && !g.over; i++) { g.pur.bust = 0; g.input.c.throttle = g.phys.vx < 12 ? 0.6 : 0; g.input.c.steer = 0; step(g); if (i % 6 === 0) { const s = draw(S, { dt: 0.05 }); calls = Math.max(calls, s.calls); tris = Math.max(tris, s.tris); } }
  expect(calls <= LIMIT.calls && tris < LIMIT.low, `${calls} calls, ${tris} tris`); return `${calls} calls, ${Math.round(tris)} triangles`;
});
const calm = (heat = 5, o = {}) => { startRun(M, g, { seed: 5, heat, v: 50, lane: 2, density: { perKmLane: 0, bold: 0, speed: 1 }, ...o }); for (const k of Object.keys(g.chase.rules)) g.chase.rules[k] = false; };
await check('memory: buffers only, no texture, all of it made once', () => {
  const S = new G.GroundShow(); let bytes = 0, tex = 0; const seen = new Set();
  // (both models of the SWAT wall: the plain one, and the finer one the first picture without Retro or Low makes)
  const add = () => S.group.traverse((o) => { if (!o.isMesh) return; for (const a of [...Object.values(o.geometry.attributes), o.geometry.index, o.instanceMatrix]) if (a && !seen.has(a.array)) { seen.add(a.array); bytes += a.array.byteLength; } for (const v of Object.values(o.material)) if (v?.isTexture) tex++; });
  add(); const one = S.swat.mesh.geometry; calm(); draw(S); add(); expect(S.swat.mesh.geometry !== one, 'no finer wall'); draw(S, { low: true }); expect(S.swat.mesh.geometry === one, 'Low draws the finer wall');
  expect(!tex && bytes < 400e3, `${bytes} bytes, ${tex} textures`); return `${(bytes / 1024).toFixed(0)} KB of buffers, 0 textures`;
});
await check('nothing is made while driving: the same objects, frame after frame', () => {
  calm(); const S = new G.GroundShow(), P = g.path, s0 = g.phys.s; g.chase.strips.lay(P, s0 + 90, 0b1110, true, false, 'wave', g.view(), 0); g.chase.cans.put(g.view(), 60, 1, 0); g.chase.burn.fire(); g.chase.tyres.hit();
  for (const [k, a, l] of [['patrol', 20, 1], ['suv', 26, 2], ['truck', 40, 3]]) g.traffic.addKind(k, P, s0 + a, l, 50);
  draw(S); const arrays = () => { const l = []; S.group.traverse((o) => { if (o.isMesh) { for (const a of Object.values(o.geometry.attributes)) l.push(a.array); if (o.instanceMatrix) l.push(o.instanceMatrix.array); } }); return l; };
  const a = arrays(), kids = S.group.children.length; for (let i = 0; i < 300; i++) { g.time += 1 / 60; draw(S); }
  const b = arrays(); expect(kids === S.group.children.length && a.length === b.length && a.every((x, i) => x === b[i]), 'a buffer was made anew');
});
await check('every program is drawn in a run\'s first frames, folded to nothing', () => {
  calm(1); g.traffic.cars.length = 0; const S = new G.GroundShow(); S.reset(); const o = { net: null }, n = draw(S, o).calls; for (let i = 0; i < 6; i++) draw(S, o); const after = S.stats.calls;      // (no other carriageway: nobody is only seen)
  expect(n === 7 && after === 0, `${n} calls at first, ${after} later`); return '7 calls in the first frames, 0 on an empty road after them';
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
const dist = (c) => Math.hypot(c.x - g.phys.x, c.z - g.phys.z), HALF = 0.92, wide = (c) => (c.big ? G.HALF_W * Math.cos(c.yaw) + G.HALF_L * Math.sin(c.yaw) : HALF);      // (half of what it takes up across the road)
await check('the convoy: how many at each heat, on both looks', () => {
  const rows = [];
  for (const low of [false, true]) for (let heat = 1; heat <= 5; heat++) {
    startRun(M, g, { seed: 21, heat, v: 60, lane: 2 }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', 21), hist = []; let ahead = 0;      // (seconds facing down the road: a car spun round by the police sees them leave, and they come back once it drives on)
    for (let i = 0; i < 40 / DT; i++) { g.pur.bust = 0; g.chase.bar.bar = heat + 0.5; if (g.chase.heat !== heat) g.chase.setHeat(heat); if (g.over) g.over = false; bot.steer(g.input.c); step(g); if (i % 4 === 0) { draw(S, { low, dt: 4 * DT }); ahead = Math.cos(g.phys.psi - g.path.heading(g.phys.s)) > 0.5 ? ahead + 4 * DT : 0; if (i > 12 / DT && ahead > 5) hist.push(S.convoy.count('run')); } }
    const most = Math.max(...hist), want = low ? Math.min(G.LOW_MOST, G.CONVOY[heat]) : G.CONVOY[heat], mid = hist.sort((a, b) => a - b)[hist.length >> 1];
    expect(hist.length > 90, `heat ${heat}${low ? ' Low' : ''}: only ${hist.length} looks down the road`);
    expect(most <= want && mid === want, `heat ${heat}${low ? ' Low' : ''}: ${mid}, at most ${most}, not ${want}`); if (!low || heat === 5) rows.push(`H${heat}${low ? ' Low' : ''} ${mid}`);
    if (heat < 4) expect(!S.convoy.count('back') && !S.convoy.count('park'), 'units behind or parked before Heat 4');
  }
  return rows.join(', ');
});
await check('they are never on your own pavement ahead of you or beside you (shoulders too), never in your lanes, never in each other, never made or let go within 150 m of you, never jump', () => {
  let n = 0, own = 0, med = 0, right = 0, born = 1e9, gone = 1e9, fast = 0; const kinds = {};
  for (const [start, at, heat, pin] of [['I-405 North', 0.12, 5], ['I-5 South', 0.3, 5], ['CA-91 East', 0.3, 5], ['CA-57 North', 0.2, 4], ['CA-73 South', 0.4, 5], ['CA-55 South', 0.75, 5], ['I-405 North', 0.12, 1], ['I-5 South', 0.3, 1], ['I-405 South', 0.4, 2], ['CA-91 East', 0.3, 2], ['CA-91 West', 0.6, 2], ['CA-241 South', 0.5, 2], ['CA-55 South', 0.5, 1], ['CA-91 West', 0.6, 1, 4], ['I-405 South', 0.6, 2, 4], ['CA-91 East', 0.5, 2, 4]]) {
    startRun(M, g, { seed: 31, heat, v: 60, lane: 1, start, at }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', 31), was = new Map();
    for (let i = 0; i < 60 / DT; i++) {
      g.pur.bust = 0; g.over = false; if (g.chase.heat !== heat) g.chase.setHeat(heat); if (pin) { g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(Math.min(pin, g.path.lanes - 1)), 45); g.input.c.steer = 0; } else bot.steer(g.input.c); step(g); if (i % 4) continue; draw(S, { dt: 4 * DT });
      const p = g.path, L = S.convoy.list.filter((c) => c.on), now = new Set(L.map((c) => c.id));
      for (const [id, o] of was) if (!now.has(id)) { gone = Math.min(gone, o.r); was.delete(id); }
      for (const c of L) {
        n++; kinds[c.kind] = (kinds[c.kind] ?? 0) + 1; const r = dist(c), o = was.get(c.id); if (!o) born = Math.min(born, r); else fast = Math.max(fast, Math.hypot(c.x - o.x, c.z - o.z) / (4 * DT)); was.set(c.id, { x: c.x, z: c.z, r });
        const q = p.project(c.x, c.z, g.phys.s + c.u, { s: 0, d: 0 }); if (q.s < 0 || q.s > p.len || Math.abs(p.height(q.s) - c.y) > 3.5) continue;
        const w = wide(c);
        if (c.med) { med++; expect(c.side && c.path.main, 'whose dirt?'); if (c.path === p) { expect(c.side < 0 ? q.d + w < p.paveL - 0.95 : q.d - w > p.paveR + 0.95, `${start}: one in the dirt is in your barrier, ${q.d.toFixed(1)} m`); if (c.side > 0) { right++; expect(q.d - w > p.wallR + 1.05, `${start}: one on the right is in the lamp posts`); } }
          const T = S.convoy.twin; if (T && c.side < 0) { const t = T.project(c.x, c.z, S.convoy.sT - c.u, { s: 0, d: 0 }); if (Math.abs(T.height(Math.max(0, Math.min(T.len, t.s))) - c.y) < 3.5) expect(t.d + w < T.paveL - 0.9, `${start}: one in the median is in the other barrier`); }
          expect(!g.net.near(c.x, c.z, 0.5).some((h) => h.path.height(Math.max(0, Math.min(h.path.len, h.s))) < c.y + 4 && h.d > h.path.paveL - w && h.d < h.path.paveR + w), `${start}: one in the dirt is on a road`); expect(c.y - g.net.ground(c.x, c.z) < 3.5, `${start}: one in the dirt is in the air`); }
        if (c.kind !== 'back' || c.u > -25) { own++; expect(q.d + w <= p.paveL || q.d - w >= p.paveR, `${start}: a ${c.kind} on your own pavement, ${c.u.toFixed(0)} m ahead at ${q.d.toFixed(1)} m; it is paved from ${p.paveL.toFixed(1)} to ${p.paveR.toFixed(1)}`); }
        if (c.kind !== 'back' || c.path === p || c.u > -25) expect(q.d + w <= p.edgeL + 0.01 || q.d - w >= p.edgeR - 0.01, `${start}: a ${c.kind} at ${q.d.toFixed(1)} m, your lanes are ${p.edgeL.toFixed(1)} to ${p.edgeR.toFixed(1)}`);
      }
      for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) if (L[a].body && L[b].body && Math.abs(L[a].y - L[b].y) < 2 && Math.hypot(L[a].x - L[b].x, L[a].z - L[b].z) < (L[a].big && L[b].big ? 2 * G.HALF_W : 1.9)) throw new Error(`${start}: a ${L[a].kind} and a ${L[b].kind} in one place, ${L[a].u.toFixed(0)} m ahead`);
    }
  }
  expect(right > 50, `only ${right} places on the right`); expect(kinds.run && kinds.back && kinds.park && kinds.over && kinds.wait, JSON.stringify(kinds)); expect(born >= G.CLEAR_M && gone >= G.CLEAR_M, `made at ${born.toFixed(0)} m, let go at ${gone.toFixed(0)} m`); expect(fast < 160, `${fast.toFixed(0)} m/s`);
  return `${n} places on sixteen drives (${Object.keys(kinds).join(', ')}), ${own} of them level with your road and none on its pavement, ${med} in the dirt behind your barrier (${right} on the right) clear of every barrier and road; made no nearer than ${born.toFixed(0)} m, let go no nearer than ${gone.toFixed(0)} m, quickest ${fast.toFixed(0)} m/s`;
});
await check('Heat 1: one waits dark across the median, lights up as you come, pulls out behind you; Heat 2: two race beside you within seconds', () => {
  const rows = [];
  for (const [start, at] of [['I-405 North', 0.12], ['I-5 South', 0.3], ['CA-91 East', 0.3]]) for (const v of [30, 45]) {
    startRun(M, g, { seed: 7, heat: 1, v, lane: 2, start, at }); const S = new G.GroundShow(), hold = () => { g.pur.bust = 0; g.over = false; g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(2), v); }; let dark = 0, lit = 0, tail = 0, most = 0, ends = 0;
    for (let i = 0; i < 24 / DT; i++) { g.chase.bar.bar = 1.3; if (g.chase.heat !== 1) g.chase.setHeat(1); hold(); g.input.c.steer = 0; step(g); if (i % 4) continue; draw(S, { dt: 4 * DT }); most = Math.max(most, S.convoy.count('wait')); expect(!S.convoy.count('run'), 'one races at Heat 1');
      for (const c of S.convoy.list) if (c.on && c.kind === 'wait') { if (c.ends) ends = 1; if (c.u > 150) { dark++; expect(!c.lit, `lit ${c.u.toFixed(0)} m ahead`); } if (c.u > 8 && c.u < 90 && c.lit === 1) lit += 4 * DT; if (c.u < -20 && c.u > -60 && c.lit === 1) tail += 4 * DT; } }
    expect(most === G.WAIT[1] && dark && lit > 3 && (tail > 3 || (ends && tail > 1)), `${start} at ${v} m/s: ${most} at once, lit in front of you ${lit.toFixed(1)} s, behind you ${tail.toFixed(1)} s`);
    let t2 = -1; for (let i = 0; i < 12 / DT; i++) { g.chase.bar.bar = 2.3; hold(); step(g); if (g.chase.heat !== 2) g.chase.setHeat(2); if (i % 4) continue; draw(S, { dt: 4 * DT }); expect(S.convoy.count('run') <= 2 && !S.convoy.count('wait'), `${S.convoy.count('run')} race, ${S.convoy.count('wait')} wait at ${(i * DT).toFixed(1)} s, heat ${g.chase.heat}`); if (t2 < 0 && S.convoy.list.filter((c) => c.on && c.kind === 'run' && c.lit === 1 && c.u > 8 && c.u < 80).length === 2) t2 = i * DT; }
    expect(t2 >= 0 && t2 < 7, `${start} at ${v} m/s: both in view after ${t2.toFixed(1)} s`); rows.push(`${start} ${v} m/s: lit ahead ${lit.toFixed(1)} s, behind ${tail.toFixed(1)} s${ends ? ' (the median ended)' : ''}; Heat 2 pair in view after ${t2.toFixed(1)} s`);
  }
  return rows.join('; ');
});
await check(`on a phone held upright each of Heat 1's and 2's is big in the picture for ${HOLD} s on end`, () => {
  // (px of 390, the body only; before: Heat 1 61 / 36 / 31, the pair 62 and 20 / 36 and 16 / 31 and 19 from the left lane / the middle lane / the middle lane in the seat; Anaheim 23, 56 as it goes by)
  const rows = [], WANT = { left: [70, 62], mid: [44, 40] };
  for (const [start, at] of [['I-405 North', 0.12], ['CA-91 East', 0.3], ['CA-241 South', 0.5], ['CA-55 South', 0.5]]) for (const [lane, seat] of [[0, false], [2, false], [2, true]]) {
    const one = sizes(M, G, g, { heat: 1, start, at, lane, seat, low: seat }), two = sizes(M, G, g, { heat: 2, start, at, lane, seat }), w = lane ? WANT.mid : WANT.left, px = (l, i) => Math.round(l[i]?.px ?? 0), text = `${start} ${lane ? 'middle' : 'left'} lane${seat ? ', seat' : ''} ${px(one, 0)}; ${px(two, 0)} and ${px(two, 1)}`;
    expect(px(one, 0) >= w[0] && px(two, 0) >= w[0] && px(two, 1) >= w[1], text); rows.push(text);
  }
  for (const heat of [1, 2]) for (const seat of [false, true]) { const l = sizes(M, G, g, { heat, seat, street: 1, secs: 45 }); rows.push(`Anaheim Heat ${heat}${seat ? ', seat' : ''} ${Math.round(l[0]?.px ?? 0)}, ${Math.round(l.top)} as it goes by`); expect(l[0]?.px >= 36 && l.top >= 60, rows.at(-1)); }
  return rows.join(' | ');
});
await check('a unit on your bumper: the chase view backs up over it, and comes back; its light fades by the camera, your own burn does not', () => {
  calm(5); const S = new G.GroundShow(), c = g.traffic.addKind('patrol', g.path, g.phys.s - 6.5, 2, 50), pin = (b) => { c.s = c.ps = g.phys.s - b; c.d = c.pd = g.phys.d; const a = g.path.at(c.s, c.d); c.x = a.x; c.z = a.z; };
  for (let i = 0; i < 60; i++) { pin(6.5); draw(S); } const near = S.room; for (let i = 0; i < 120; i++) { pin(30); draw(S); } expect(near > 0.95 && S.room < 0.05, `${near} then ${S.room}`);
  // (the shader's own sum: gone at 0.28 of the distance, whole at all of it)
  const f = (far, d) => { const x = Math.max(0, Math.min(1, (d / far - 0.28) / 0.72)); return x * x * (3 - 2 * x); }; expect(f(G.FADE_M, 2.5) < 0.001 && f(G.FADE_M, 9) === 1 && f(G.NOZZLE_M, 1.1) < 0.001 && f(G.NOZZLE_M, 4.7) === 1, 'fade'); expect(S.fx.mesh.material.vertexShader.includes('smoothstep( fade * 0.28, fade'), 'the shader fades otherwise');
  g.chase.burn.fire(); g.chase.burn.left = 2; draw(S); const F = S.fx; let lamps = 0, own = 0; for (let i = 0; i < F.n; i++) { const k = F.par[i * 4], w = F.axis[i * 4 + 3]; if (k === 0 && w === 0) lamps++; if (k === 0 && w === G.NOZZLE_M) own++; } expect(lamps >= 2 && own === 2, `${lamps} lamps, ${own} nozzles`);
});
// (Heat 5 on Low keeps the ruling of 2026-12-27 for the SWAT walls, with a lower most since the solid bodies are capped (ground.ts LOW_SOLID): at most one picture in 25 over 5,000, never one over 5,200,
// with the air show counted at its most in every picture. Measured: 5,014 at most. Heat 4 holds the 5,000 again; v117 came to 5,253)
await check('Heat 4 and 5 with the air show over them: Retro Low under 5,000 triangles together (Heat 5, with its SWAT walls: but for one picture in 25 at most, never over 5,200), Ultra under 12,000', () => {
  const rows = [], SEEDS = (process.env.SEEDS ?? '3,9,15').split(',').map(Number);
  for (const low of [true, false]) for (const heat of [4, 5]) {
    const g2 = airTris(low, heat), ruled = low && heat === 5; let most = 0, over = 0, n = 0; for (const seed of SEEDS) { startRun(M, g, { seed, heat, v: 55 }); const S = new G.GroundShow(), bot = new Bot(M, g, 'average', seed); for (let i = 0; i < 40 / DT; i++) { g.over = false; g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat); bot.steer(g.input.c); step(g); if (i % 6 === 0) { const t = draw(S, { low, dt: 0.05 }).tris; n++; most = Math.max(most, t); if (t + g2 > LIMIT.low) over++; } } }
    const all = most + g2; rows.push(`H${heat}${low ? ' Low' : ' Ultra'} ${Math.round(most)} + ${g2} = ${Math.round(all)}${ruled ? ` (${over} of ${n} over 5,000)` : ''}`); expect(ruled ? all <= 5200 && over <= n / 25 : all <= (low ? LIMIT.low : LIMIT.high), rows.at(-1));
  }
  return rows.join(', ');
});
// (the sum above takes each show's own highest moment; this is both drawn over the same drive, the jets' passes with a wall in view included.
// (until 2026-12-28 one picture in 25 might be over; further off than 130 m the wall is now drawn there without its small parts)
await check('Heat 5 on Retro Low with a SWAT wall and the air show in the same picture: never over 5,000 triangles', () => {
  const T = G.THREE, mesh = (m = new T.MeshBasicMaterial()) => new T.Mesh(new T.BufferGeometry(), m), scene = new T.Scene(), cam = new T.PerspectiveCamera(90, 0.46, 0.05, 2700), root = new T.Vector3();
  scene.fog = new T.Fog(0x0b111c, 200, 1500); scene.background = new T.Color(0x0b111c);
  const env = { daylight: 0, hemi: new T.HemisphereLight(), sun: new T.DirectionalLight(), sky: mesh(new T.ShaderMaterial({ uniforms: { skyGain: { value: 1 }, skySat: { value: 1 }, skyGlow: { value: new T.Color(0, 0, 0) } } })), clouds: mesh(), mountains: mesh(), sunDir: new T.Vector3(0.3, 0.8, 0.4).normalize(), cloudDark: 0 };
  let most = 0, top = '', frames = 0, jets = 0, over = 0, gone = 0; const was = new Map();
  // (the last four went over it, by up to 316 triangles, until the units that are only seen made room for the wall)
  for (const [who, seed] of [['strong', 3], ['strong', 6], ['strong', 9], ['strong', 1], ['strong', 2], ['strong', 4], ['average', 9]]) { was.clear();
    startRun(M, g, { seed, start: 'CA-91 East', at: 0.1, heat: 5, v: 60, lane: 2 }); const S = new G.GroundShow(), A = new G.AirShow(), X = g.chase, bot = new Bot(M, g, who, seed); S.reset();
    for (let i = 0; i < 90 / DT; i++) {
      g.over = false; g.pur.bust = 0; if (X.heat !== 5) X.setHeat(5); if (g.phys.vx < 25) g.phys.vx = 40; bot.steer(g.input.c); step(g); if (i % 4) continue;
      const p = g.phys; root.set(p.x - G.ORIGIN.x, p.y, p.z - G.ORIGIN.z); cam.position.set(root.x, root.y + 3.4, root.z); cam.rotation.set(0, p.psi + Math.PI, 0, 'YXZ'); cam.updateMatrixWorld();
      A.frame({ chase: X, view: g.view(), traffic: g.traffic, env, scene, camera: cam, root, show: true, street: false, high: false, retro: true, hdr: false, still: false, outside: true }, 4 * DT);
      const q = draw(S, { low: true, back: (seed === 9 && who === 'strong') || (seed % 3 === 0 && i % 8 === 0) /* looking back every other picture, in the last drive all the way */, dt: 4 * DT }); // (one that makes room does it far off, or well behind you, small in the mirror; never in one go)
      if (seed % 3) for (const o of S.convoy.list) { const w = was.get(o); if (w && o.on && w.on && w.kind === o.kind && Math.abs(w.u - o.u) < 12 && q.walls && w.show > 0 && o.show >= 0 && o.show < w.show) { if (!o.show) gone++; expect(o.u > 40 || o.u < -30, `one ${o.u.toFixed(0)} m ahead of you goes away`); expect(w.show - o.show < 0.4, `one ${o.u.toFixed(0)} m ahead vanishes in one go`); } was.set(o, { on: o.on, kind: o.kind, u: o.u, show: o.show }); }
      if (!q.walls) continue; frames++; if (A.stats.tris > 1200) jets++; if (q.tris + A.stats.tris > LIMIT.low) over++;
      if (q.tris + A.stats.tris > most) { most = q.tris + A.stats.tris; const w = X.wall.list.find((k) => k.live); top = `${Math.round(q.tris)} on the ground + ${Math.round(A.stats.tris)} in the air${w ? `, ${Math.round(w.s - p.s)} m before it` : ""}`; }
    }
  }
  expect(frames > 300 && jets > 20, `a wall in only ${frames} pictures, with the jets in ${jets}`); expect(gone > 3, `only ${gone} made room`); expect(most <= LIMIT.low && !over, `${Math.round(most)} (${top}), ${over} of ${frames} over 5,000`); return `${over} of ${frames} over 5,000; ${Math.round(most)} at most (${top}); a wall in ${frames} pictures, the jets with it in ${jets}`;
});
// (2026-12-28: Clear Path's wave and the smoke of the cars it throws, Locked In's green light: the same limit holds while they run)
await check('Clear Path and Locked In at Heat 5 on Retro Low, the air show over them: never over 5,000 triangles', () => {
  const T = G.THREE, mesh = (m = new T.MeshBasicMaterial()) => new T.Mesh(new T.BufferGeometry(), m), scene = new T.Scene(), cam = new T.PerspectiveCamera(90, 0.46, 0.05, 2700), root = new T.Vector3();
  scene.fog = new T.Fog(0x0b111c, 200, 1500); scene.background = new T.Color(0x0b111c);
  const env = { daylight: 0, hemi: new T.HemisphereLight(), sun: new T.DirectionalLight(), sky: mesh(new T.ShaderMaterial({ uniforms: { skyGain: { value: 1 }, skySat: { value: 1 }, skyGlow: { value: new T.Color(0, 0, 0) } } })), clouds: mesh(), mountains: mesh(), sunDir: new T.Vector3(0.3, 0.8, 0.4).normalize(), cloudDark: 0 };
  let most = 0, top = '', frames = 0, over = 0, smoke = 0, thrown = g.traffic.thrown;
  for (const [who, seed] of [['strong', 1], ['strong', 2], ['average', 9], ['average', 4]]) {
    startRun(M, g, { seed, start: 'CA-91 East', at: 0.1, heat: 5, v: 60, lane: 2, density: { perKmLane: 8, bold: 0.04, speed: 1 } }); const S = new G.GroundShow(), A = new G.AirShow(), X = g.chase, bot = new Bot(M, g, who, seed); S.reset();
    for (let i = 0; i < 90 / DT; i++) {
      if (i % (8 / DT) === 0) { g.held = i % (16 / DT) ? 'grip' : 'clear'; g.tryAbility(); }
      g.over = false; g.pur.bust = 0; if (X.heat !== 5) X.setHeat(5); if (g.phys.vx < 25) g.phys.vx = 40; bot.steer(g.input.c); step(g); if (i % 4) continue;
      const p = g.phys; root.set(p.x - G.ORIGIN.x, p.y, p.z - G.ORIGIN.z); cam.position.set(root.x, root.y + 3.4, root.z); cam.rotation.set(0, p.psi + Math.PI, 0, 'YXZ'); cam.updateMatrixWorld();
      A.frame({ chase: X, view: g.view(), traffic: g.traffic, env, scene, camera: cam, root, show: true, street: false, high: false, retro: true, hdr: false, still: false, outside: true }, 4 * DT);
      const wave = g.traffic.sweepT > 0 ? g.traffic.sweepAge : -1, lock = g.fx.on('grip') ? p.lock : 0, q = draw(S, { low: true, dt: 4 * DT, wave, lock });
      if (wave < 0 && !lock) continue; frames++; smoke = Math.max(smoke, S.fx.smokes); if (q.tris + A.stats.tris > LIMIT.low) over++;
      if (q.tris + A.stats.tris > most) { most = q.tris + A.stats.tris; top = `${wave >= 0 ? 'Clear Path' : 'Locked In'}: ${Math.round(q.tris)} on the ground + ${Math.round(A.stats.tris)} in the air`; }
    }
  }
  thrown = g.traffic.thrown - thrown; expect(frames > 3000 && thrown > 20, `${thrown} thrown in ${frames} pictures`); expect(most <= LIMIT.low && !over, `${Math.round(most)} (${top}), ${over} of ${frames} over 5,000`); return `0 of ${frames} over it; ${Math.round(most)} at most (${top}); ${thrown} cars thrown, ${smoke} puffs of smoke at most`;
});

await check('on Low the team are whole when you look back at them, up to 60 m past the wall, and only then', () => {
  calm(5, { start: 'CA-91 East', at: 0.1 }); const S = new G.GroundShow(), X = g.chase, p = g.path, W = S.swat; let s = g.phys.s + 500; while (X.wall.fit(p, s, g.net)) s += 25; const w = X.wall.put(X.wall.list[0], p, s, 0, 500); w.passed = true;
  const all = W.mesh.geometry.index.count / 3, rows = []; for (const m of [4, 16, 32, 55, 90]) { g.phys.placeAt(p, w.s + m, p.laneCenter(1), 78); draw(S, { low: true }); const a = W.tris; draw(S, { low: true, back: true }); const b = W.tris; expect(a < all && (m < 60 ? b > a + 300 && b < all : b === a), `${m} m past it: ${a} and ${b} of ${all}`); rows.push(`${m} m: ${a} / ${b}`); }
  return rows.join(', ');
});
await check('in Anaheim they stand on the kerb of the side streets: off every lane, on the ground, clear of the other streets', () => {
  let n = 0, born = 1e9; const seen = new Set();
  for (const route of [0, 1]) { startStreet(M, g, { heat: 5, seed: 4, route }); const S = new G.GroundShow(), G2 = g.city.graph; g.autoDrive = false;
    for (let i = 0; i < 60 / DT; i++) { g.over = false; g.pur.bust = 0; g.input.c.steer = 0; g.input.c.throttle = g.phys.vx < 14 ? 0.7 : 0; step(g); if (i % 6) continue; draw(S, { dt: 0.05 });
      for (const c of S.convoy.list) if (c.on) { expect(c.kind === 'mouth', `a ${c.kind} on the streets`); const k = `${c.x.toFixed(1)},${c.z.toFixed(1)}`; if (seen.has(k)) continue; seen.add(k); n++; born = Math.min(born, dist(c));
        for (const r of G2.near(c.x, c.z)) { const p = r.path(), q = p.project(c.x, c.z, p.len / 2, { s: 0, d: 0 }); if (q.s < 0 || q.s > p.len) continue; expect(Math.abs(q.d) - (c.big ? G.HALF_L * Math.sin(G.NOSE) + G.HALF_W * Math.cos(G.NOSE) : HALF) >= p.lanes * M.LANE_W / 2 - 0.02, `${r.label}: ${q.d.toFixed(2)} m off a road ${p.lanes} lanes wide`); }
        const own = G2.near(c.x, c.z).map((r) => r.path()), y = Math.min(...own.map((p) => Math.abs(p.height(Math.max(0, Math.min(p.len, p.project(c.x, c.z, p.len / 2, { s: 0, d: 0 }).s))) - c.y))); expect(y < 0.4, `${y.toFixed(2)} m off the ground`); } } }
  g.city = null; expect(n >= 3 && born >= G.CLEAR_M, `${n} units, nearest made at ${born.toFixed(0)} m`); return `${n} corners, made no nearer than ${born.toFixed(0)} m`;
});
await check('the oncoming traffic is drawn clear of the convoy\'s lanes, and no rule sees it', () => {
  const m = new G.THREE.Matrix4(); let n = 0, moved = 0;                 // (three drives: a driver who crashes early meets nobody across the median)
  for (const seed of [41, 42, 43]) { startRun(M, g, { seed, heat: 5, v: 60, lane: 2 }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', seed);
  for (let i = 0; i < 30 / DT; i++) { g.over = false; g.pur.bust = 0; bot.steer(g.input.c); step(g); if (i % 6) continue; draw(S, { dt: 0.05 }); if (i < 14 / DT) continue;
    const T = S.convoy.twin, count = {}; if (!T) continue;
    for (const c of g.traffic.renderOrder) { const k = (count[c.cls] = (count[c.cls] ?? -1) + 1); if (c.path !== T) continue; g.traffic.meshes[c.cls].body.getMatrixAt(k, m); const x = m.elements[12] + G.ORIGIN.x, z = m.elements[14] + G.ORIGIN.z, q = T.project(x, z, c.s, { s: 0, d: 0 }), u = S.convoy.aside.s - c.s;
      if (u > -120 && u < 250) { n++; expect(q.d - HALF > T.edgeL + 2 * M.LANE_W, `an oncoming car at ${q.d.toFixed(1)}, the convoy's lanes end at ${(T.edgeL + 2 * M.LANE_W).toFixed(1)}`); if (q.d - c.d > 0.2) moved++; } } } }
  expect(n > 40, `only ${n}`); return `${n} places, ${moved} of them moved over`;
});
await check('the convoy allocates nothing in a frame', () => {
  startRun(M, g, { seed: 51, heat: 5, v: 70, lane: 2 }); const S = new G.GroundShow(), v = g.view(), c = { dt: 1 / 60, low: false, traffic: g.traffic, net: g.net, streets: null }, C = S.convoy, first = C.list.slice();
  const drive = (n) => { for (let i = 0; i < n; i++) { v.s += 70 / 60; if (v.s > v.path.end - 900) v.s = 900; const a = v.path.at(v.s, v.d); v.x = a.x; v.z = a.z; v.y = a.y; v.psi = a.h; v.v = 70; C.frame(v, 5, c); } };
  drive(20000); const base = () => { const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 6000; i++) { const a = v.path.at(v.s, v.d); void a; } return process.memoryUsage().heapUsed - h0; }; base(); let least = 1e9; for (let k = 0; k < 6; k++) { const h0 = process.memoryUsage().heapUsed; drive(6000); const d = process.memoryUsage().heapUsed - h0; if (d >= 0) least = Math.min(least, d / 6000); }
  expect(C.list.every((o, i) => o === first[i]) && C.count('run') > 5, 'the pool changed'); expect(least < 2048, `${least.toFixed(0)} bytes a frame`); return `the same ${first.length} places; ${least.toFixed(0)} bytes a frame of the engine's own boxed numbers (no objects), the test's with them`;
});
await check('the SWAT wall allocates nothing in a frame: driving up to it and past, through its cones, and into it', () => {
  calm(5, { start: 'CA-91 East', at: 0.1 }); const S = new G.GroundShow(), X = g.chase, p = g.path, v = g.view(), W = S.swat, F = S.fx; let s = g.phys.s + 500; while (X.wall.fit(p, s, g.net)) s += 25; const w = X.wall.put(X.wall.list[0], p, s, 0, 500); w.called = true; w.lit = 0;
  const c = ctx({ dt: 1 / 60, day: 1 }), rows = [], base = () => { const h0 = process.memoryUsage().heapUsed; for (let i = 0; i < 6000; i++) { const a = p.at(v.s, v.d); void a; } return process.memoryUsage().heapUsed - h0; }; base();
  // (a stand-in for the car's end at it, Game's own is pursuit/wreck.ts: every kind of particle is thrown)
  const hit = { on: false, id: 0, t: 0, side: false, wall: w, cx: 0.5, cz: 11, hard: 1, v: 0, give: 0.4, scrape: 0 };
  for (const [name, lane, low, end] of [['past it', 1, false, 0], ['on Low', 1, true, 0], ['through the cones and into its front', 0, false, 1], ['along its side', 1, false, 2]]) {
    let n = 0; const drive = (frames, fly = false) => {      // (fly: with what it throws in the air too, which is the ground show's own work, groundFx.ts)
     for (let i = 0; i < frames; i++) {
      const at = n++ % 420, stop = end && at >= 300; if (at === 0) { v.s = s - 390; W.reset(); hit.on = false; } if (!stop) v.s += 1.3; else { if (!hit.on) { hit.on = true; hit.id++; hit.t = 0; hit.side = end === 2; hit.v = 40; } hit.t += 1 / 60; hit.v *= 0.95; }
      v.path = p; v.d = p.laneCenter(lane); v.v = 78; const a = p.at(v.s, v.d, spot); v.x = a.x; v.z = a.z; v.y = a.y; v.psi = a.h; c.low = low; c.time = n / 60; W.wreck = hit; F.begin(); W.frame(X.wall, v, c, S, 0, n / 60); if (fly) F.particles(1 / 60, 0, 0, a.y); } };
    drive(4200, true); drive(16000); let least = 1e9; for (let k = 0; k < 6; k++) { const h0 = process.memoryUsage().heapUsed; drive(4200); const d = process.memoryUsage().heapUsed - h0; if (d >= 0) least = Math.min(least, d / 4200); } rows.push(`${name} ${least.toFixed(0)}`);
    expect(least < 2048, `${name}: ${least.toFixed(0)} bytes a frame`); if (!lane) expect(W.kicked > 0 || end, 'no cone hit'); }
  expect(!F.dropped, `${F.dropped} sprites had no room`); return `${rows.join(', ')} bytes a frame: the engine's own boxed numbers, no objects`;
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
