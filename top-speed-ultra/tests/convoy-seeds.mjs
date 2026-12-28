// convoy-seeds.mjs: two checks of ground-show.mjs over many seeds. It counts every miss and how far off it is, where the test
// stops at the first. A measurement, not a test: it always ends with 0.
//   node tests/convoy-seeds.mjs pave 31,1,2,3,4,5,6,7     a convoy vehicle on your pavement: sixteen drives of 60 s a seed
//   node tests/convoy-seeds.mjs tri 3,9,15,1,2            Heat 5 on Retro Low, triangles with the air show at its most (limit 5,200): 40 s a seed
//   STOP_S=30 ... pave   you brake to a stand after 30 s        STOP_M=250 ... tri   you brake 250 m before a SWAT wall
//   HI=1 ... tri         what was drawn in the pictures over 5,000
//   PICK='I-5 South|5' ... pave   that road and heat only
// u: metres ahead of you (under 0: behind). The last line of `pave`: your mean speed, and the share of the time under 20 and under 3 m/s.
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
const dist = (c) => Math.hypot(c.x - g.phys.x, c.z - g.phys.z), HALF = 0.92, wide = (c) => (c.big ? G.HALF_W * Math.cos(c.yaw) + G.HALF_L * Math.sin(c.yaw) : HALF);      // (half of what it takes up across the road)
const SL={t:0,v:0,s20:0,s3:0}; const PICK=process.env.PICK?.split('|'); const mode=process.argv[2], seeds=process.argv[3].split(',').map(Number);
if (mode==='pave') for (const seed of seeds) for (const [start, at, heat, pin] of [['I-405 North', 0.12, 5], ['I-5 South', 0.3, 5], ['CA-91 East', 0.3, 5], ['CA-57 North', 0.2, 4], ['CA-73 South', 0.4, 5], ['CA-55 South', 0.75, 5], ['I-405 North', 0.12, 1], ['I-5 South', 0.3, 1], ['I-405 South', 0.4, 2], ['CA-91 East', 0.3, 2], ['CA-91 West', 0.6, 2], ['CA-241 South', 0.5, 2], ['CA-55 South', 0.5, 1], ['CA-91 West', 0.6, 1, 4], ['I-405 South', 0.6, 2, 4], ['CA-91 East', 0.5, 2, 4]]) {
  if (PICK && (start !== PICK[0] || String(heat) !== PICK[1])) continue; startRun(M, g, { seed, heat, v: 60, lane: 1, start, at }); const S = new G.GroundShow(), bot = new Bot(M, g, 'strong', seed); let n=0, miss=0, near=-1e9, first=null, lane=0, ep=0, last=-99, worst=null; const kinds={};
  for (let i = 0; i < 60 / DT; i++) {
    g.pur.bust = 0; g.over = false; if (g.chase.heat !== heat) g.chase.setHeat(heat); if (pin) { g.phys.placeAt(g.path, g.phys.s, g.path.laneCenter(Math.min(pin, g.path.lanes - 1)), 45); g.input.c.steer = 0; } else bot.steer(g.input.c); if (process.env.STOP_S && i*DT>+process.env.STOP_S) { g.input.c.throttle=0; g.input.c.brake=1; } step(g); const V=Math.hypot(g.phys.vx,g.phys.vy); SL.t++; SL.v+=V; if(V<20)SL.s20++; if(V<3)SL.s3++; if (i % 4) continue; draw(S, { dt: 4 * DT });
    const p = g.path;
    for (const c of S.convoy.list) { if (!c.on) continue; n++;
      const q = p.project(c.x, c.z, g.phys.s + c.u, { s: 0, d: 0 }); if (q.s < 0 || q.s > p.len || Math.abs(p.height(q.s) - c.y) > 3.5) continue; const w = wide(c);
      const bad = (c.kind !== 'back' || c.u > -25) && !(q.d + w <= p.paveL || q.d - w >= p.paveR), inl = (c.kind !== 'back' || c.path === p || c.u > -25) && !(q.d + w <= p.edgeL + 0.01 || q.d - w >= p.edgeR - 0.01);
      if (inl) lane++;
      if (bad) { miss++; kinds[c.kind]=(kinds[c.kind]??0)+1; if (i-last>30) ep++; last=i; const e={t:+(i*DT).toFixed(1),kind:c.kind,u:+c.u.toFixed(1),d:+q.d.toFixed(1),pave:[+p.paveL.toFixed(1),+p.paveR.toFixed(1)],edge:[+p.edgeL.toFixed(1),+p.edgeR.toFixed(1)],v:+Math.hypot(g.phys.vx,g.phys.vy).toFixed(0),cv:+(c.v??0).toFixed(0),leaving:!!c.leaving}; first??=e; if (c.u>near) { near=c.u; worst=e; } }
    } }
  console.log(JSON.stringify({ m:'pave', seed, start, at, heat, pin, n, miss, ep, lane, kinds, first, worst }));
}
else for (const seed of seeds) { const heat=5, low=true, g2=airTris(low,heat); startRun(M, g, { seed, heat, v: 55 }); const HI=[]; const S = new G.GroundShow(), bot = new Bot(M, g, 'average', seed); let most=0, over=0, n=0, top=null, hard=0;
  for (let i = 0; i < 40 / DT; i++) { g.over = false; g.pur.bust = 0; if (g.chase.heat !== heat) g.chase.setHeat(heat); bot.steer(g.input.c); if (process.env.STOP_M) { const w=g.chase.wall.list.find(w=>w.live&&w.path===g.path&&w.s>g.phys.s&&w.s-g.phys.s<+process.env.STOP_M); if (w) { g.input.c.throttle=0; g.input.c.brake=1; } } step(g); if (i % 6 === 0) { const s = draw(S, { low, dt: 0.05 }), t=s.tris; n++; if (t+g2>5000) HI.push([+(i*DT).toFixed(1),Math.round(t+g2),+Math.hypot(g.phys.vx,g.phys.vy).toFixed(0),s.bars+' units',s.seen+' seen',s.suvs+' suv',s.trucks+' trk',s.strips+' str',s.walls+' wall','back '+S.convoy.list.filter(c=>c.on&&c.kind==='back').length+' ahead '+S.convoy.list.filter(c=>c.on&&c.kind==='back'&&c.u>0).length,'on '+S.convoy.list.filter(c=>c.on).length].join(' ')); if (t > most) { most=t; top={t:+(i*DT).toFixed(1),bars:s.bars,seen:s.seen,suvs:s.suvs,trucks:s.trucks,strips:s.strips,cans:s.cans,walls:s.walls}; } if (t+g2>5000) over++; if (t+g2>5200) hard++; } }
  if (process.env.HI) for (let k=0;k<HI.length;k+=Math.max(1,Math.floor(HI.length/10))) console.log(HI[k]); console.log(JSON.stringify({ m:'tri', seed, total:Math.round(most+g2), over, hard, n, top })); }
if (SL.t) console.log(JSON.stringify({m:'slow',mean:+(SL.v/SL.t).toFixed(1),under20:+(100*SL.s20/SL.t).toFixed(2),under3:+(100*SL.s3/SL.t).toFixed(2),secs:Math.round(SL.t*DT)})); process.exit(0);
