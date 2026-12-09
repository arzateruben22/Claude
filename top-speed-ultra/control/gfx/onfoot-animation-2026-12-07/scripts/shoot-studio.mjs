// Drives the motion studio a frame at a time: each scenario's frames (side | front | three-quarter in one image) and
// every frame's samples, at 60 and 30 frames a second, then the measures (foot slide, blends, the sit's contact).
//   node shoot-studio.mjs --studio=<built studio dir> --out=<dir> [--only=walk,jog] [--fps=60,30] [--who=mateo-reyes] [--noshots=1]
// Writes <out>/<scenario>-<fps>/fNNN.png, <out>/samples-<fps>.json and <out>/metrics.json.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(path.resolve(process.cwd(), 'package.json'));
const { chromium } = require('playwright');
const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).slice(k.length + 3);
const STUDIO = path.resolve(arg('studio', '')), OUT = path.resolve(arg('out', '.'));
const ONLY = arg('only', '').split(',').filter(Boolean), FPS = arg('fps', '60,30').split(',').map(Number), WHO = arg('who', 'mateo-reyes'), NOSHOTS = arg('noshots', '') === '1';
mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
const server = createServer((req, res) => {
  const f = path.join(STUDIO, decodeURIComponent(req.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if (!f.startsWith(STUDIO) || !existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(f)] ?? 'application/octet-stream' }); res.end(readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const URL0 = `http://127.0.0.1:${server.address().port}/`;

// seats as the venues define them (the floor at 0): a bench and booth at 0.47, a bar stool at 0.78, approached from 0.6 m
const seat = (kind, y, x, z, face, ax, az) => ({ id: 1, kind, y, x, z, face, ax, az, at: 'studio' });
const BENCH = seat('bench', 0.47, 0, 2.6, Math.PI, 0, 2.0), STOOL = seat('stool', 0.78, 0, 2.6, 0, 0, 2.0);
const benchProps = [{ x: 0, z: 2.6, w: 1.2, d: 0.42, y: 0.47 }, { x: 0, z: 1.95 + 0.0, w: 1.2, d: 0.5, y: 0.76, h: 0.05, alt: true, skip: true }];
const stoolProps = [{ x: 0, z: 2.6, w: 0.36, d: 0.36, y: 0.78 }, { x: 0, z: 3.12, w: 1.6, d: 0.5, y: 0.04, alt: true }];

// a scenario: who drives (player or crowd), the commands by time, how long, and which times are drawn
const every = (a, b, s) => { const o = []; for (let t = a; t <= b + 1e-6; t += s) o.push(+t.toFixed(4)); return o; };
const SC = {
  idle: { mode: 'player', dur: 6, at: {}, shots: every(0.5, 6, 0.5) },
  walk: { mode: 'player', dur: 5, at: { 0.5: { stick: [0, 0.8] }, 3.5: { stick: [0, 0] } }, shots: [...every(0.45, 1.35, 0.1), ...every(2.5, 3.4, 0.1), ...every(3.5, 4.4, 0.1)], parts: { start: [0, 10], cycle: [10, 20], stop: [20, 30] }, steady: [1.5, 3.5] },
  jog: { mode: 'player', dur: 5, at: { 0.5: { stick: [0, 1], run: true }, 3.5: { stick: [0, 0], run: false } }, shots: [...every(0.45, 1.35, 0.1), ...every(2.5, 3.2, 0.0667), ...every(3.5, 4.4, 0.1)], parts: { start: [0, 10], cycle: [10, 21], stop: [21, 31] }, steady: [1.5, 3.5] },
  slowwalk: { mode: 'player', dur: 5, at: { 0.5: { stick: [0, 0.3] }, 4: { stick: [0, 0] } }, shots: every(2, 3.2, 0.1333), steady: [1.5, 4] },
  turnspot: { mode: 'player', dur: 3.5, at: { 0.5: { yaw: Math.PI / 2 }, 2: { yaw: -Math.PI / 2 } }, shots: every(0.4, 3.2, 0.2) },
  turnwalk: { mode: 'player', dur: 5, at: { 0.3: { stick: [0, 0.8] }, 2: { yaw: Math.PI / 2 }, 3.5: { yaw: Math.PI } }, shots: every(1.8, 3.2, 0.1), follow: true },
  backup: { mode: 'player', dur: 4, at: { 0.5: { stick: [0, -0.8] }, 2.5: { stick: [0.8, 0] } }, shots: every(0.4, 3.6, 0.2) },
  tapstop: { mode: 'player', dur: 4.5, at: { 0.3: { goTo: [0, 3] } }, shots: every(1.6, 3.4, 0.15) },
  sitbench: { mode: 'player', dur: 9, props: benchProps, cam: [0, 2.3], at: { 0.3: { seat: BENCH }, 5: { stand: true } }, shots: [...every(1.4, 4.0, 0.2), ...every(4.5, 4.51, 1), ...every(4.9, 6.7, 0.2)], parts: { sit: [0, 15], stand: [15, 25] }, seat: BENCH },
  sitstool: { mode: 'player', dur: 9, props: stoolProps, cam: [0, 2.3], at: { 0.3: { seat: STOOL }, 5: { stand: true } }, shots: [...every(1.4, 4.0, 0.2), ...every(4.5, 4.51, 1), ...every(4.9, 6.7, 0.2)], parts: { sit: [0, 15], stand: [15, 25] }, seat: STOOL },
  crowdwalk: { mode: 'crowd', dur: 7, at: { 0.5: { path: [[0, 3], [3, 3], [3, 3.01]] } }, shots: [...every(0.4, 1.3, 0.1), ...every(2.6, 3.5, 0.1), ...every(4.9, 5.8, 0.1)], parts: { start: [0, 10], corner: [10, 20], stop: [20, 30] }, steady: [1.2, 2.6] },
  crowdsit: { mode: 'crowd', dur: 9, props: stoolProps, cam: [0, 2.3], at: { 0.3: { seat: STOOL }, 5: { stand: true } }, shots: [...every(1.4, 3.6, 0.2), ...every(4.5, 4.51, 1), ...every(4.9, 6.3, 0.2)], parts: { sit: [0, 13], stand: [13, 21] }, seat: STOOL },
  crowdbench: { mode: 'crowd', dur: 9, props: benchProps, cam: [0, 2.3], at: { 0.3: { seat: BENCH }, 5: { stand: true } }, shots: [...every(1.4, 3.6, 0.2), ...every(4.5, 4.51, 1), ...every(4.9, 6.3, 0.2)], parts: { sit: [0, 13], stand: [13, 21] }, seat: BENCH },
  talk: { mode: 'crowd', dur: 5, at: { 0.5: { talk: true }, 3.5: { talk: false } }, shots: every(0.4, 4.4, 0.4) },
  drink: { mode: 'crowd', dur: 3.5, at: { 0.5: { clip: 'drink' } }, shots: every(0.4, 3.2, 0.2667) },
  drinkseated: { mode: 'crowd', dur: 4.5, props: stoolProps, cam: [0, 2.6], at: { 0.01: { sit: STOOL }, 1.5: { clip: 'drink', clipUpper: true } }, shots: every(1.4, 4.2, 0.2667), seat: STOOL },
  cheer: { mode: 'crowd', dur: 3, at: { 0.5: { clip: 'cheer' } }, shots: every(0.4, 2.6, 0.2) },
  clap: { mode: 'crowd', dur: 3.2, at: { 0.5: { clip: 'clap' } }, shots: every(0.4, 2.8, 0.2) },
  groan: { mode: 'crowd', dur: 2.6, at: { 0.5: { clip: 'groan' } }, shots: every(0.4, 2.4, 0.2) },
  sway: { mode: 'crowd', dur: 3, at: { 0.3: { clip: 'sway' } }, shots: every(1, 2.8, 0.15) },
  twostep: { mode: 'crowd', dur: 3, at: { 0.3: { clip: 'two-step' } }, shots: every(1, 2.8, 0.15) },
  armpump: { mode: 'crowd', dur: 3, at: { 0.3: { clip: 'arm-pump' } }, shots: every(1, 2.8, 0.15) },
  pool: { mode: 'crowd', dur: 4, at: { 0.3: { clip: 'pool-stance' }, 2: { clip: 'pool-shot' } }, shots: every(0.3, 3.5, 0.2667) },
  dart: { mode: 'crowd', dur: 2.2, at: { 0.5: { clip: 'dart-throw' } }, shots: every(0.4, 1.8, 0.1167) },
};

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await (await browser.newContext({ viewport: { width: 900, height: 420 } })).newPage();
page.setDefaultTimeout(600000);
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(URL0);
await page.waitForFunction(() => window.__studio?.ready, null, { polling: 250 });
const H = (js) => page.evaluate(js);

const all = {};
const ANALYZE = arg('analyze', '') === '1';
if (ANALYZE) for (const fps of FPS) all[fps] = JSON.parse(readFileSync(path.join(OUT, `samples-${fps}.json`), 'utf8'));
const merge = (fps) => { const f = path.join(OUT, `samples-${fps}.json`); const old = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {}; all[fps] = { ...old, ...all[fps] }; writeFileSync(f, JSON.stringify(all[fps])); };
for (const fps of ANALYZE ? [] : FPS) {
  const dt = 1 / fps; all[fps] = {};
  for (const [name, sc] of Object.entries(SC)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    const t0 = Date.now();
    const info = await H(`window.__studio.reset(${JSON.stringify({ who: sc.who ?? WHO, mode: sc.mode })})`);
    for (const p of sc.props ?? []) if (!p.skip) await H(`window.__studio.prop(${JSON.stringify(p)})`);
    if (sc.cam) await H(`window.__studio.cmd(${JSON.stringify({ camAt: sc.cam })})`);
    const dir = path.join(OUT, `${name}-${fps}`); if (!NOSHOTS) mkdirSync(dir, { recursive: true });
    const cmds = Object.entries(sc.at).map(([t, c]) => [Number(t), c]).sort((a, b) => a[0] - b[0]);
    const shots = [...sc.shots]; const samples = []; const contacts = [];
    const n = Math.round(sc.dur * fps); let ci = 0, si = 0;
    for (let i = 1; i <= n; i++) {
      const t = i * dt;
      // (a command lands on the first frame at or after its time; the two rates share times that are multiples of 1/30)
      while (ci < cmds.length && cmds[ci][0] <= t - dt + 1e-6) { await H(`window.__studio.cmd(${JSON.stringify(cmds[ci][1])})`); ci++; }
      const shoot = !NOSHOTS && si < shots.length && shots[si] <= t + 1e-6;
      const s = await H(`(() => { const S = window.__studio; S.tick(${dt}, ${shoot}); return S.sample(); })()`);
      samples.push(s);
      if (sc.seat && i % Math.round(fps / 10) === 0) contacts.push({ t: +t.toFixed(3), ...(await H(`window.__studio.contact(${JSON.stringify({ x: sc.seat.x, z: sc.seat.z, r: 0.3 })})`)) });
      if (shoot) { await page.screenshot({ path: path.join(dir, `f${String(si).padStart(3, '0')}.png`) }); si++; while (si < shots.length && shots[si] <= t + 1e-6) si++; }
    }
    all[fps][name] = { info, samples, contacts, seat: sc.seat ?? null, steady: sc.steady ?? null, parts: sc.parts ?? null, shots: sc.shots };
    console.log(`${name} @${fps}: ${n} frames, ${si} drawn, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  merge(fps);
}
await browser.close(); server.close();

// ---------------------------------------------------------------------------------------------------- the measures
const hyp = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
/** a foot's slide: the path its supporting sole point (the lower of heel and ball) travels over the floor while the
 *  foot carries weight, summed over a window, and its steps. While the body travels, a foot carries weight when it is
 *  within 3 cm of the floor and moving back relative to the body (the stance half of its swing; a planted foot does
 *  exactly that); while the body stands, whenever it is within 3 cm of the floor */
function slide(samples, t0, t1) {
  const out = { slide: 0, dist: 0, steps: 0, sinkMax: 0 };
  const W = samples.filter((s) => s.t >= t0 && s.t <= t1);
  for (const side of ['footL', 'footR']) {
    let prev = null, run = 0;
    for (let i = 1; i < W.length; i++) {
      const a = W[i - 1], s = W[i], dt = s.t - a.t;
      const vx = (s.pos[0] - a.pos[0]) / dt, vz = (s.pos[2] - a.pos[2]) / dt, sp = Math.hypot(vx, vz);
      const f = s[side], g = a[side], pt = f.heel[1] <= f.ball[1] ? 'heel' : 'ball', p = f[pt];
      let on = p[1] - s.pos[1] < 0.03;
      if (on && sp > 0.3) { const rel = ((f.ankle[0] - s.pos[0]) - (g.ankle[0] - a.pos[0])) * vx / sp + ((f.ankle[2] - s.pos[2]) - (g.ankle[2] - a.pos[2])) * vz / sp; on = rel < 0; }
      out.sinkMax = Math.max(out.sinkMax, -(p[1] - s.pos[1]));
      if (on && prev && prev.pt === pt) out.slide += hyp(p, prev.p);
      // a step: the ankle passing under the body from ahead to behind (1 cm of hysteresis)
      if (sp > 0.3) { const off = ((f.ankle[0] - s.pos[0]) * vx + (f.ankle[2] - s.pos[2]) * vz) / sp; if (off > 0.01) run = 1; else if (off < -0.01 && run === 1) { run = 0; out.steps++; } }
      prev = on ? { pt, p } : null;
    }
  }
  if (W.length > 1) out.dist = hyp(W[0].pos, W[W.length - 1].pos);
  return out;
}
const metrics = {};
for (const fps of FPS) {
  metrics[fps] = {};
  for (const [name, r] of Object.entries(all[fps])) {
    const m = {};
    const S = r.samples;
    if (r.steady) {
      const sl = slide(S, r.steady[0], r.steady[1]), strides = sl.steps / 2;
      m.steady = { speed: +(sl.dist / (r.steady[1] - r.steady[0])).toFixed(3), steps: sl.steps, stepsPerSecond: +(sl.steps / (r.steady[1] - r.steady[0])).toFixed(2), strideM: +(sl.dist / Math.max(0.5, strides)).toFixed(3), slideCmPerStride: +((sl.slide * 100) / Math.max(0.5, strides)).toFixed(1), slideShare: +(sl.slide / Math.max(1e-6, sl.dist)).toFixed(3), sinkCm: +(sl.sinkMax * 100).toFixed(1) };
    }
    // the whole run: the feet's travel over the floor while down (walking or not), and the largest single-frame jumps
    const whole = slide(S, 0, 1e9);
    let jumpHips = 0, jumpHand = 0, jumpYaw = 0, jumpPos = 0, at = 0;
    for (let i = 1; i < S.length; i++) {
      const a = S[i - 1], b = S[i], dtt = b.t - a.t;
      const hv = Math.hypot(b.hips[0] - a.hips[0], b.hips[1] - a.hips[1], b.hips[2] - a.hips[2]) / dtt;
      if (hv > jumpHips) { jumpHips = hv; at = b.t; }
      jumpHand = Math.max(jumpHand, Math.hypot(b.handR[0] - a.handR[0], b.handR[1] - a.handR[1], b.handR[2] - a.handR[2]) / dtt);
      let dy = b.yaw.hips - a.yaw.hips; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); jumpYaw = Math.max(jumpYaw, Math.abs(dy) / dtt);
      jumpPos = Math.max(jumpPos, Math.hypot(b.pos[0] - a.pos[0], b.pos[1] - a.pos[1], b.pos[2] - a.pos[2]));
    }
    m.whole = { footTravelDownCm: +(whole.slide * 100).toFixed(1), peakHipsMps: +jumpHips.toFixed(2), peakHipsAt: at, peakHandMps: +jumpHand.toFixed(2), peakBodyYawDegPerS: +((jumpYaw * 180) / Math.PI).toFixed(0), bodyOriginJumpCm: +(jumpPos * 100).toFixed(1) };
    if (r.seat && r.contacts.length) {
      const seated = r.contacts.filter((c) => { const s = S.find((x) => Math.abs(x.t - c.t) < 1e-3); return s && s.sitting; });
      const last = seated[seated.length - 1];
      if (last) m.sit = { seatGapCm: +((last.seatLow - r.seat.y) * 100).toFixed(1), feetOverFloorCm: +(last.feetLow * 100).toFixed(1) };
      // how long the body takes from the last standing frame to within 1 cm of its seated height
      const iSit = S.findIndex((s) => s.sitting);
      if (iSit > 0) { const end = S[Math.min(S.length - 1, iSit + Math.round(2.5 * fps))].hips[1]; let j = iSit; while (j < S.length - 1 && Math.abs(S[j].hips[1] - end) > 0.01) j++; m.sit = { ...(m.sit ?? {}), settleS: +(S[j].t - S[iSit - 1].t).toFixed(2), hipsJumpAtSitCm: +(Math.hypot(S[iSit].hips[0] - S[iSit - 1].hips[0], S[iSit].hips[1] - S[iSit - 1].hips[1], S[iSit].hips[2] - S[iSit - 1].hips[2]) * 100).toFixed(1) }; }
    }
    metrics[fps][name] = m;
  }
}
// the same motion at both rates: the largest gap between the two runs' hips, hands and feet at shared times
if (all[60] && all[30]) {
  metrics.rates = {};
  for (const name of Object.keys(all[60])) {
    const A = all[60][name]?.samples, B = all[30][name]?.samples; if (!A || !B) continue;
    const g = { hips: [], handR: [], foot: [] };
    for (let i = 0; i < B.length; i++) {
      const a = A[2 * i + 1], b = B[i]; if (!a) break;
      const d = (k, x, y) => { g[k].push(Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2])); };
      d('hips', a.hips, b.hips); d('handR', a.handR, b.handR); d('foot', a.footL.ankle, b.footL.ankle);
    }
    // (the 95th centile: a snap that lands a frame apart at the two rates is one frame's gap, not a different motion)
    for (const k of Object.keys(g)) { g[k].sort((x, y) => x - y); g[k] = g[k][Math.floor(g[k].length * 0.95)] ?? 0; }
    metrics.rates[name] = { hipsCm: +(g.hips * 100).toFixed(1), handCm: +(g.handR * 100).toFixed(1), footCm: +(g.foot * 100).toFixed(1) };
  }
}
writeFileSync(path.join(OUT, 'metrics.json'), JSON.stringify(metrics, null, 1));
console.log(JSON.stringify(metrics, null, 1));
