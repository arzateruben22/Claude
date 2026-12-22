// Max heat, measured on the real game (owner, 2026-12-17: "make sure we have better driving physics at high speeds so
// when ur max heat, the game is still playable"). Needs a build: npm run build. One browser, one page per car.
//   node tests/max-heat.mjs dist/artifact.html [--cars=rossini-gt,...] [--only=phys,run,cam] [--secs=240] [--json=path]
// phys  tests/max-heat-lib.mjs through window.__game (placeCar, fastForward one step at a time, phys): Free Drive, no
//       traffic (cleared: Free Drive's own is Light), a long straight freeway with its real barriers. Held turns at 120-240 mph (g, radius, slip, measured
//       up to the first barrier touch), the low-speed regression (40 and 70 mph turns, a 20 mph street corner), a lane
//       change with a scripted thumb, an open-loop doublet, braking from 150 and 200, a traffic tap (the game's push).
// run   a Pursuit run at Heat 5 (medium's traffic, the clock put at 2:00 so the heat is 5 from the start) for --secs
//       seconds of driving, with a simple lane-choosing bot on the stick that tries to hold 165 mph and never under 150:
//       crashes and busts (each ends the run; the bot starts another until the seconds are driven), time under 150 mph
//       (and the stretches under it longer than 3 s, the floor's proposed grace), barrier touches, lane changes, the
//       speed held. The bot brakes when every lane it can reach is shut, so its dips are the traffic's, not the car's.
// cam   the chase camera at 150 and 200 mph: its field of view, and how far up the screen a car's tail 40 and 80 m
//       ahead in your lane sits above your own roof (under 0: your own car hides it).
import { chromium } from 'playwright';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import { maxHeatScenarios } from './max-heat-lib.mjs';

const GAME = process.argv[2];
const arg = (k, d) => { const a = process.argv.find((a) => a.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const CARS = arg('cars', 'rossini-gt,rossini-brio,rossini-corsa,vela-e,oc-hyper,rossini-scarlatta').split(',');
const ONLY = arg('only', 'phys,run,cam').split(','), SECS = Number(arg('secs', 240)), SEED = Number(arg('seed', 7));
// (2026-12-20, the minimum speed) --pace5=: Heat 5's traffic speed (Game.heat5Traffic; the game's own HEAT5_TRAFFIC
// when not given; 1 is the traffic as before); --grace5=: Heat 5's grace under the floor (Game.floorGrace[5]);
// --nofloor: the floor rule off (Game.floorRule), the run as before the floor
const NOFLOOR = process.argv.includes('--nofloor'), GRACE5 = arg('grace5', ''), PACE5 = arg('pace5', '');
// (review and repair, 2026-12-21) --heat=2..5: the run at that heat (default 5), the clock held inside it below Heat 5, the
// bot cruising 15 mph (Heat 5) or 20 mph (below) over that heat's floor; --grace=: that heat's grace; --pace4=: Heat 4's traffic
const HEAT = Number(arg('heat', 5)), GRACE = arg('grace', ''), PACE4 = arg('pace4', '');
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const res = {};

async function open(car, density) {
  const ctx = await browser.newContext({ viewport: { width: 800, height: 450 } });
  await ctx.addInitScript(([car, density]) => { localStorage.setItem('tsu.ownerCar', car); localStorage.setItem('tsu.settings', JSON.stringify({ quality: 'low', style: 'standard', v: 6, adaptive: false, density, time: 'day', weather: 'clear', owner: true, camera: 'chase' })); }, [car, density]);
  const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200)));
  await page.goto(pathToFileURL(GAME).href);
  await page.waitForFunction(() => window.__game?.net && document.querySelector('.overlay.menu'), null, { timeout: 300000 });
  return { ctx, page };
}

// the bot's run, in the page: `secs` seconds of driving in one call (chunks keep the page responsive)
function heatRun({ secs, seed, first, heat }) {
  const g = window.__game, p = g.phys, MPH = 2.236936, DT = 1 / 120;
  const S = (window.__mh ??= { stick: 0, i: 0, lane: -1, t: 0, under: 0, underT: [], vs: 0, vmin: 1e9, vmax: 0, n: 0, changes: 0, walls: 0, wasWall: false, hits: 0, slipMax: 0, started: false, dSign: 0, dip: 0, dips: 0, longDip: 0 });
  if (first) {
    const m = g.findMain('I-405 North');
    g.setPaused(true);
    g.placeCar(m, m.len * 0.12, 1, 67.1); g.apLane = 1;
    g.traffic.reseed(seed); g.traffic.fill(g.view());
    // (the traffic already at Heat 5's pace, as it is in a run: it speeds up over the last stretch of Heat 4's bar)
    const hp = heat >= 5 ? g.heat5Traffic ?? 1 : heat === 4 ? g.heat4Traffic ?? 1 : 1; for (const c of g.traffic.cars) if (!c.cop) c.v = c.v0 * hp;
    // (2026-12-20, the minimum speed) on at 150 mph, with the 4 s free the game gives as the heat rises to 5 (FLOOR_HEAT_UP_S)
    Object.assign(g.pur, { t: heat >= 5 ? 120 : (heat - 1) * 30, heat, bust: 0, spawnT: 2, free: g.api.FLOOR_HEAT_UP_S ?? 0, under: 0 }); g.chase.setHeat(heat); g.copTune?.();
    S.stick = 0; S.i = 0; S.lane = -1; S.started = false; S.trace = [];
    // which way d grows for a left turn
    const d0 = p.d; p.psi += 0.02; g.fastForward(DT, { steer: 0, throttle: 1, brake: 0 }); S.dSign = Math.sign(p.d - d0) || 1; p.psi -= 0.02;
  }
  const FLOOR = g.api.FLOOR_MPH[heat] / MPH, CRUISE = FLOOR + (heat >= 5 ? 15 : 20) / MPH;
  let c = { steer: 0, throttle: 1, brake: 0 }, col0 = g.collisions;
  for (let k = 0; k < Math.round(secs * 120) && !g.over; k++) {
    const path = g.path, lanes = path.lanes, v = Math.max(10, p.vx);
    if (k % 4 === 0) {
      // the lanes: the nearest car ahead in each, and whether one is alongside
      const cur = path.laneOf(p.d);
      const gap = [], vAhead = [], side = [];
      for (let L = 0; L < lanes; L++) { gap.push(600); vAhead.push(v); side.push(false); }
      const LW = path.laneCenter(1) - path.laneCenter(0), edgeL = path.laneCenter(0) - LW / 2, edgeR = edgeL + lanes * LW;
      for (const t of g.traffic.cars) {
        const len = g.traffic.classes[t.cls].len;
        let ds, ls;
        if (t.path === path) { ds = t.s - p.s; ls = t.t >= 0 ? [t.from, t.to] : [t.lane]; }
        else {
          // a car on another road (a ramp joining or leaving): where it is across this one, if it is on or beside it
          const dx = t.x - p.x, dz = t.z - p.z, far = Math.hypot(dx, dz);
          if (far > 400) continue;
          let q = null, err = 1e9;
          for (const sg of [1, -1]) { const o = path.project(t.x, t.z, Math.max(0, Math.min(path.len, p.s + sg * far)), {}); const w = path.at(o.s, o.d, {}), e2 = Math.hypot(w.x - t.x, w.z - t.z); if (e2 < err) { err = e2; q = { s: o.s, d: o.d }; } }
          if (!q || err > 3 || q.d < edgeL - LW || q.d > edgeR + LW) continue;
          ds = q.s - p.s; ls = [...new Set([path.laneOf(q.d - 1.1), path.laneOf(q.d + 1.1)])];
        }
        if (ds < -(len / 2 + 14) || ds > 600) continue;
        for (const L of ls) {
          if (L < 0 || L >= lanes) continue;
          const free = ds - len / 2 - 2.4;
          if (free < 6 + Math.max(0, v - t.v) * 0.25) { side[L] = true; if (ds > 0 && free < gap[L]) { gap[L] = Math.max(0, free); vAhead[L] = t.v; } }
          else if (free < gap[L]) { gap[L] = free; vAhead[L] = t.v; }
        }
      }
      // the room a lane must have to go into it: 1.7 s at this closing speed (a lane change takes about 1.4 s) and 12 m
      const need = (L) => { const cl = Math.max(0, v - vAhead[L]); return 12 + cl * 1.7; };
      if (S.lane < 0 || S.lane >= lanes) S.lane = cur;
      let best = S.lane, bestScore = -1e9;
      for (let L = 0; L < lanes; L++) {
        // reachable: every lane between here and there is clear alongside and has the room
        let ok = true; const dir = Math.sign(L - cur);
        for (let q = cur + dir; dir && q !== L + dir; q += dir) if (side[q] || gap[q] < need(q)) { ok = false; break; }
        if (!ok) continue;
        // the lane that stays open longest at this closing speed (seconds, capped), a little for staying put
        const score = Math.min(gap[L] / Math.max(4, v - vAhead[L]), 12) - 0.5 * Math.abs(L - cur) + (L === S.lane ? 0.8 : 0);
        if (score > bestScore) { bestScore = score; best = L; }
      }
      if (best !== S.lane) { S.lane = best; S.changes++; }
      // the lane to steer for now: one step toward it
      const tgtLane = cur + Math.sign(S.lane - cur);
      const tgt = path.laneCenter(Math.max(0, Math.min(lanes - 1, tgtLane === cur ? S.lane : tgtLane)));
      // the road's curve ahead (heading change over the next 0.25 s of travel)
      const s1 = Math.min(path.len, p.s + v * 0.1), s2 = Math.min(path.len, p.s + v * 0.35);
      let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const kappa = s2 > s1 + 1 ? dh / (s2 - s1) : 0;
      let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const e = (tgt - p.d) * S.dSign, vLat = Math.max(-5.5, Math.min(5.5, 1.3 * e));
      S.rWant = v * kappa + 4 * (vLat / v - rel);
      // speed: flat out to the cruise; brake only when the lanes it is in have no room
      let room = 600, cl = 0;
      for (let L = 0; L < lanes; L++) if (Math.abs(path.laneCenter(L) - p.d) < 2.9 && gap[L] < room) { room = gap[L]; cl = Math.max(0, v - vAhead[L]); }
      // boxed in (no room ahead and nowhere to go): drop back 25 m so the next lane's cars are clear ahead, then go round
      const boxed = S.lane === cur && room < need(cur) && v < FLOOR;
      const stop = (boxed ? 28 : 6) + cl * 0.3 + (cl * cl) / 24;          // 1.2 g of braking and a third of a second
      c.brake = room < stop ? 1 : 0; c.throttle = c.brake ? 0 : v < CRUISE ? 1 : 0.35;
      // the last 3 s, for reading a crash back: time, mph, offset, lane now and wanted, the stick, the room ahead, and each lane's gap
      if (k % 12 === 0) { (S.trace ??= []).push(`${S.t.toFixed(1)}s ${(v * MPH).toFixed(0)}mph d${p.d.toFixed(1)} lane${cur}>${S.lane} stick${S.stick.toFixed(2)} room${room.toFixed(0)} brake${c.brake} gaps[${gap.map((x, L) => x.toFixed(0) + (side[L] ? '*' : '')).join(' ')}]`); if (S.trace.length > 30) S.trace.shift(); }
    }
    const er = S.rWant - p.r;
    S.i = Math.max(-0.5, Math.min(0.5, S.i + 20 * er * DT));
    const u = Math.max(-1, Math.min(1, 7 * er + S.i)), st = 8 * DT;
    S.stick = S.stick < u ? Math.min(u, S.stick + st) : Math.max(u, S.stick - st);
    c.steer = -S.stick;
    if (heat < 5) g.chase.bar.bar = Math.min(g.chase.bar.bar, heat + 0.2);   // (2026-12-21: the heat is its bar now, not the clock)
    g.fastForward(DT, c);
    S.t += DT;
    const mph = p.vx * MPH;
    if (!S.started && p.vx >= FLOOR) S.started = true;
    if (S.started) {
      S.n++; S.vs += mph; S.vmin = Math.min(S.vmin, mph);
      // a dip: a stretch under 150 mph; one longer than 3 s (the floor's proposed grace) is counted
      if (p.vx < FLOOR) { S.under += DT; S.dip += DT; if (S.dip >= 3 && S.dip - DT < 3) S.dips++; if (S.dip >= 5 && S.dip - DT < 5) S.dips5 = (S.dips5 ?? 0) + 1; S.longDip = Math.max(S.longDip, S.dip); } else S.dip = 0;
    }
    S.vmax = Math.max(S.vmax, mph);
    S.slipMax = Math.max(S.slipMax, Math.abs(Math.atan2(p.vy, Math.max(1, p.vx))) * 57.2958);
    const wall = !!p.grinding; if (wall && !S.wasWall) S.walls++; S.wasWall = wall;
    if (g.collisions > col0) { S.hits += g.collisions - col0; col0 = g.collisions; }
  }
  return { over: g.over, trace: g.over ? S.trace : null, reason: g.over ? (window.__reason ?? 'ended') + (/Busted/.test(window.__reason ?? '') && g.pur.cause ? ` (${g.pur.cause})` : '') : null, t: S.t, heat: g.pur.heat, path: g.path.label, cops: g.traffic.cops.length, traffic: g.traffic.cars.length,
    under: S.under, dips: S.dips, dips5: S.dips5 ?? 0, pace5: g.traffic.heatPace, longDip: S.longDip, mean: S.n ? S.vs / S.n : 0, vmin: S.vmin, vmax: S.vmax, changes: S.changes, walls: S.walls, hits: S.hits, slipMax: S.slipMax, mph: p.vx * MPH };
}

for (const car of CARS) {
  const R = (res[car] = {});
  if (ONLY.includes('phys')) {
    const { ctx, page } = await open(car, 'off');
    await page.locator('text=START RUN').click(); await page.waitForFunction(() => !window.__game.attract, null, { timeout: 120000 });
    await page.evaluate(`window.__scen = ${maxHeatScenarios.toString()}`);
    R.phys = await page.evaluate(() => {
      const g = window.__game, net = g.net, MPH = 2.236936;
      g.setPaused(true);
      // no traffic at all (Free Drive's is Light whatever the saved setting says): nothing but the car and the road
      g.traffic.level.perKmLane = 0; g.traffic.clear();
      let straight = null;
      for (const m of net.mains) { if (m.lanes < 4) continue; const step = m.len / (m.ks.length - 1); let run = 0; for (let i = 0; i < m.ks.length; i++) { run = Math.abs(m.ks[i]) < 2e-4 ? run + step : 0; if (run > 1900) { straight = { m, s: i * step - 1800 }; break; } } if (straight) break; }
      if (!straight) for (const m of net.mains) { const step = m.len / (m.ks.length - 1); let run = 0; for (let i = 0; i < m.ks.length; i++) { run = Math.abs(m.ks[i]) < 2e-4 ? run + step : 0; if (run > 1500) { straight = { m, s: i * step - 1400 }; break; } } if (straight) break; }
      const m = straight.m;
      const env = { p: g.phys, walls: true, wall: () => !!g.phys.grinding, laneCenter: (i) => m.laneCenter(Math.min(i, m.lanes - 1)),
        place: (mph, lane) => { g.traffic.clear(); g.placeCar(m, straight.s, Math.min(lane, m.lanes - 1), mph / MPH); },
        step: (c) => g.fastForward(1 / 120, { steer: c.steer, throttle: c.throttle, brake: c.brake }) };
      const out = window.__scen(env, {});
      out.road = { label: m.label, lanes: m.lanes }; out.car = g.driving; out.handling = g.phys.handling;
      return out;
    });
    await ctx.close();
    const P = R.phys;
    console.log(`\n== ${car} · Free Drive, ${P.road.label} (${P.road.lanes} lanes), handling ${P.handling}`);
    const row = (o) => Object.entries(o).filter(([, v]) => v !== null && typeof v !== 'object').map(([k, v]) => `${k} ${v}`).join('  ');
    for (const x of P.turn) console.log('turn: ' + row(x));
    console.log('low turn40: ' + row(P.low.turn40)); console.log('low turn70: ' + row(P.low.turn70)); console.log('low corner: ' + row(P.low.corner));
    for (const x of P.lane) console.log('lane: ' + row(x));
    for (const x of P.doublet) console.log('doublet: ' + row(x));
    for (const k of ['flick', 'keys', 'jitter']) for (const x of P[k]) console.log(k + ': ' + row(x));
    for (const x of P.brake) console.log('brake: ' + row(x));
    for (const x of P.impulse.handsOff) console.log('tap hands-off: ' + row(x));
    for (const x of P.impulse.bot) console.log('tap bot: ' + row(x));
  }
  if (ONLY.includes('cam')) {
    const { ctx, page } = await open(car, 'off');
    await page.locator('text=START RUN').click(); await page.waitForFunction(() => !window.__game.attract, null, { timeout: 120000 });
    R.cam = [];
    for (const mph of [60, 150, 200]) {
      await page.evaluate((mph) => { const g = window.__game, m = g.findMain('I-405 North'); g.setPaused(false); g.setCamera?.('chase'); g.cam = 'chase'; g.camBlend = 1; g.placeCar(m, m.len * 0.3, 1, mph / 2.236936); window.__hold = mph / 2.236936; }, mph);
      // real frames, the speed held (the camera's own easing runs on frames)
      for (let i = 0; i < 12; i++) { await page.evaluate(() => { const g = window.__game, p = g.phys; p.vx = window.__hold; g.input.c.throttle = 1; }); await page.waitForTimeout(250); }
      R.cam.push(await page.evaluate((mph) => {
        const g = window.__game, p = g.phys, cam = g.camera, path = g.path;
        const proj = (x, y, z) => { const v = cam.position.clone().set(x, y, z).project(cam); return { x: v.x, y: v.y }; };
        const O = { x: g.car.root.position.x - p.x, z: g.car.root.position.z - p.z };       // the render origin's offset
        const at = (ds, h) => { const q = path.at(Math.min(path.len, p.s + ds), p.d, {}); return proj(q.x + O.x, q.y + h, q.z + O.z).y; };
        const roof = proj(g.car.root.position.x, g.car.root.position.y + 1.2, g.car.root.position.z).y;
        return { mph, view: g.cam, fov: +cam.fov.toFixed(1), roofY: +roof.toFixed(3), tail40: +(at(40, 0.9) - roof).toFixed(3), tail80: +(at(80, 0.9) - roof).toFixed(3), road25: +(at(25, 0) - roof).toFixed(3), horizonY: +at(600, 0).toFixed(3) };
      }, mph));
    }
    await ctx.close();
    for (const x of R.cam) console.log(`cam ${car}: ` + JSON.stringify(x));
  }
  if (ONLY.includes('run')) {
    const { ctx, page } = await open(car, 'light');
    R.run = { runs: [], driven: 0 };
    let driven = 0, n = 0;
    while (driven < SECS - 0.5 && n < 12) {
      await page.evaluate(() => { const g = window.__game; if (!g.__end) { g.__end = g.endRun.bind(g); g.endRun = (r) => { window.__reason = r; return g.__end(r); }; } window.__reason = null; return g.start('survival', 'I-405 North', 'medium'); });
      await page.waitForFunction(() => !window.__game.attract && !window.__game.inAttract, null, { timeout: 300000 });
      await page.evaluate(([nofloor, grace5, pace5, heat, grace, pace4]) => { const g = window.__game; g.skipIntro?.(); window.__mh = undefined; if (nofloor) g.floorRule = false; if (grace5 !== '') g.floorGrace[5] = Number(grace5); if (pace5 !== '') g.heat5Traffic = Number(pace5); if (grace !== '') g.floorGrace[heat] = Number(grace); if (pace4 !== '') g.heat4Traffic = Number(pace4); }, [NOFLOOR, GRACE5, PACE5, HEAT, GRACE, PACE4]);
      let r = null, first = true, t0 = 0;
      for (let left = SECS - driven; left > 0.01 && !(r && r.over); left -= 20) { r = await page.evaluate(heatRun, { secs: Math.min(20, left), seed: SEED + n, first, heat: HEAT }); first = false; }
      t0 = r.t; driven += t0; n++;
      R.run.runs.push({ secs: +t0.toFixed(1), ended: r.reason, under150: +r.under.toFixed(1), dipsOver3s: r.dips, dipsOver5s: r.dips5, pace5: r.pace5, longestDip: +r.longDip.toFixed(1), meanMph: +r.mean.toFixed(1), minMph: +r.vmin.toFixed(0), maxMph: +r.vmax.toFixed(0), laneChanges: r.changes, wallTouches: r.walls, hits: r.hits, slipMax: +r.slipMax.toFixed(1), heat: r.heat, road: r.path, cops: r.cops, traffic: r.traffic });
      console.log(`run ${car} #${n}: ` + JSON.stringify(R.run.runs[R.run.runs.length - 1]));
      if (r.trace && process.argv.includes('--trace')) console.log(r.trace.map((x) => '    ' + x).join('\n'));
    }
    const rr = R.run.runs;
    R.run.summary = { car, driven: +driven.toFixed(1), runs: rr.length, crashes: rr.filter((x) => x.ended && /crash|wall|hit/i.test(x.ended)).length, busts: rr.filter((x) => x.ended && /bust/i.test(x.ended)).length, ends: rr.filter((x) => x.ended).map((x) => `${x.ended} at ${x.secs} s`),
      under150: +rr.reduce((a, x) => a + x.under150, 0).toFixed(1), dipsOver3s: rr.reduce((a, x) => a + x.dipsOver3s, 0), dipsOver5s: rr.reduce((a, x) => a + x.dipsOver5s, 0), longestDip: Math.max(...rr.map((x) => x.longestDip)), longest: Math.max(...rr.map((x) => x.secs)), wallTouches: rr.reduce((a, x) => a + x.wallTouches, 0), hits: rr.reduce((a, x) => a + x.hits, 0), laneChanges: rr.reduce((a, x) => a + x.laneChanges, 0),
      meanMph: +(rr.reduce((a, x) => a + x.meanMph * x.secs, 0) / Math.max(1, driven)).toFixed(1) };
    console.log(`RUN ${car}: ` + JSON.stringify(R.run.summary));
    await ctx.close();
  }
}
const j = arg('json', ''); if (j) writeFileSync(j, JSON.stringify(res, null, 1));
await browser.close();
