// The max-heat scenarios (owner, 2026-12-17: "better driving physics at high speeds so when ur max heat, the game is
// still playable"). One function, no closures, so the same code runs in Node on the bare physics (tests/max-heat-bench.mjs,
// a synthetic straight with no walls) and in the page on the real game (tests/max-heat.mjs, through window.__game).
// `env`: { p (the CarPhysics), place(mph, lane), step(c) (one 1/120 s step with controls c), wall() (in contact with a
// barrier), laneCenter(i), walls (true when the road has barriers) }. Everything is scripted and deterministic.
// `opts.mph`: these speeds instead of each scenario's own (max-heat-bench.mjs --mph=200,300,400).
// Stick sign: c.steer -1 is left. Angles in degrees, distances in metres, times in seconds.
export function maxHeatScenarios(env, opts = {}) {
  const p = env.p, MPH = 2.236936, DEG = 180 / Math.PI, DT = 1 / 120, G = 9.81;
  const want = opts.only ?? ['turn', 'low', 'lane', 'doublet', 'flick', 'keys', 'jitter', 'brake', 'impulse', 'spin'];
  const r2 = (x, d = 2) => +x.toFixed(d);
  const beta = () => Math.atan2(p.vy, Math.max(1, Math.abs(p.vx))) * DEG;
  const rel = () => { let a = p.psi - p.roadH; a = Math.atan2(Math.sin(a), Math.cos(a)); return a; };
  // which way d grows for a left turn (probed once: a nudge of heading to the left, one coasting step)
  env.place(60, 1); const d0 = p.d; p.psi += 0.02; env.step({ steer: 0, throttle: 0, brake: 0 });
  const dSign = Math.sign(p.d - d0) || 1;          // +1: d grows to the left
  // a thumb on the stick: the game's analog filter (Input.update: 8 per second toward the target)
  const stick = { v: 0 };
  const thumb = (target, rate = 8) => { const st = rate * DT; stick.v = stick.v < target ? Math.min(target, stick.v + st) : Math.max(target, stick.v - st); return stick.v; };
  const hold = (v0) => Math.min(1, Math.max(0, 0.5 + 0.25 * (v0 - p.vx)));
  const out = {};

  // 1. a held turn: the stick to `frac` (left) for T s at 90 % throttle. g and radius over the second half, measured
  // up to the first barrier contact (a real freeway is 15 m wide: 0.7 g crosses it in 2 s)
  const turn = (mph, frac, T = 3, held = false) => {
    env.place(mph, env.walls ? 3 : 1); stick.v = 0;
    let bmax = 0, n = 0, rs = 0, vs = 0, tWall = -1, bEnd = 0, ays = 0;
    const N = Math.round(T / DT);
    for (let i = 0; i < N; i++) {
      env.step({ steer: -thumb(frac), throttle: held ? hold(mph / MPH) : 0.9, brake: 0 });
      if (env.wall()) { tWall = i * DT; break; }
      const b = Math.abs(beta()); if (b > bmax) bmax = b;
      if (i >= N * 0.4) { rs += p.r; vs += p.vx; ays += p.ay; n++; bEnd = b; }
    }
    if (!n) return { mph, frac, wallAt: r2(tWall), note: 'reached the barrier before the measuring window' };
    const r = Math.abs(rs / n), v = vs / n;
    return { mph, frac, endMph: r2(p.vx * MPH, 0), g: r2((v * r) / G), R: r2(v / Math.max(r, 1e-5), 0), slipMax: r2(bmax, 1), slipSteady: r2(bEnd, 1), lockDeg: r2(Math.abs(p.delta) * DEG), wallAt: tWall < 0 ? null : r2(tWall) };
  };
  if (want.includes('turn')) {
    out.turn = [];
    for (const mph of opts.mph ?? opts.turnMph ?? [120, 150, 160, 200, 240]) for (const f of [1, 0.5]) out.turn.push(turn(mph, f, env.walls ? 1.6 : 4));
  }
  // 2. the low-speed regression: a 40 mph turn, a turn held at 70 mph, and a street corner (20 mph, full stick through 90 degrees of
  // heading). Must not move: the high-speed law is off under 80 mph
  if (want.includes('low')) {
    const t40 = turn(40, 1, env.walls ? 1.4 : 4), t70 = turn(70, 1, env.walls ? 1.4 : 4, true);
    env.place(20, env.walls ? 3 : 1); stick.v = 0;
    const x0 = p.x, z0 = p.z, psi0 = p.psi; let t = 0, wall = false, bmax = 0;
    while (t < 8 && Math.abs(p.psi - psi0) < Math.PI / 2) { env.step({ steer: -thumb(1), throttle: hold(20 / MPH), brake: 0 }); t += DT; if (env.wall()) wall = true; bmax = Math.max(bmax, Math.abs(beta())); }
    out.low = { turn40: t40, turn70: t70, corner: { t90: r2(t, 3), dx: r2(Math.hypot(p.x - x0, p.z - z0), 3), endMph: r2(p.vx * MPH, 2), slipMax: r2(bmax, 2), wall } };
  }
  // the lane-keeping thumb: a sideways speed it wants from the lateral error (capped), the yaw rate that points the car
  // that way, and the stick from the yaw-rate error (with a little integral, so it does not need to know how much yaw
  // a stick gives on this build), through the thumb's filter. The same bot on every build
  const bs = { i: 0 };
  const bot = (target, v0) => {
    const e = (target - p.d) * dSign, v = Math.max(10, p.vx);       // + : the target is to the left
    const vLat = Math.max(-5.5, Math.min(5.5, 1.3 * e));            // the sideways speed it wants: 1.3 per second of the error
    const rWant = 4 * (vLat / v - rel());                           // the yaw rate that points the car that way
    const er = rWant - p.r;
    bs.i = Math.max(-0.5, Math.min(0.5, bs.i + 20 * er * DT));
    return { steer: -thumb(Math.max(-1, Math.min(1, 7 * er + bs.i))), throttle: hold(v0), brake: 0 };
  };
  // 3. one lane to the left at speed with the bot: when the car first comes within 0.3 m of the new lane's centre, when
  // it has settled there (stays within 0.3 m with under 0.3 m/s of drift), the overshoot, the most body slip, and how
  // many times the stick crossed to the other side (1 is a clean out-and-back)
  const lane = (mph) => {
    const v0 = mph / MPH; env.place(mph, 2); stick.v = 0; bs.i = 0;
    for (let i = 0; i < 60; i++) env.step(bot(env.laneCenter(2), v0));
    const from = p.d, to = from + dSign * 3.66;
    let tIn = -1, tSet = -1, over = 0, bmax = 0, flips = 0, last = 0, gmax = 0, wall = false;
    for (let i = 0; i < 6 * 120; i++) {
      const c = bot(to, v0); env.step(c);
      const t = (i + 1) * DT, e = (to - p.d) * dSign, vl = p.vx * Math.sin(rel()) + p.vy * Math.cos(rel());
      if (env.wall()) wall = true;
      bmax = Math.max(bmax, Math.abs(beta())); gmax = Math.max(gmax, Math.abs(p.ay) / G);
      if (tIn < 0 && Math.abs(e) < 0.3) tIn = t;
      if (tIn >= 0) over = Math.max(over, -e);
      if (Math.abs(e) < 0.3 && Math.abs(vl) < 0.3) { if (tSet < 0) tSet = t; } else tSet = -1;
      const s = Math.abs(c.steer) > 0.1 ? Math.sign(c.steer) : 0; if (s && last && s !== last) flips++; if (s) last = s;
    }
    return { mph, tReach: r2(tIn), tSettled: r2(tSet), overshoot: r2(Math.max(0, over)), slipMax: r2(bmax, 1), gMax: r2(gmax), stickReversals: flips, endMph: r2(p.vx * MPH, 0), wall };
  };
  if (want.includes('lane')) { out.lane = []; for (const mph of opts.mph ?? opts.laneMph ?? [120, 150, 200]) out.lane.push(lane(mph)); }
  // 4. an open-loop doublet (no bot): full stick left for 0.45 s, full right for 0.45 s, then hands off for 2 s. Where
  // the car ends up, and what is left of the heading and the yaw: a predictable car ends nearly parallel to the lane
  const doublet = (mph, T = 0.45) => {
    const v0 = mph / MPH; env.place(mph, 2); stick.v = 0; const from = p.d; let bmax = 0, wall = false;
    for (let i = 0; i < Math.round((2 * T + 2) * 120); i++) {
      const t = i * DT; env.step({ steer: -thumb(t < T ? 1 : t < 2 * T ? -1 : 0), throttle: hold(v0), brake: 0 });
      bmax = Math.max(bmax, Math.abs(beta())); if (env.wall()) wall = true;
    }
    return { mph, moved: r2((p.d - from) * dSign), headingLeft: r2(rel() * DEG), yawLeft: r2(p.r * DEG), slipMax: r2(bmax, 1), wall };
  };
  if (want.includes('doublet')) { out.doublet = []; for (const mph of opts.mph ?? [120, 150, 200]) out.doublet.push(doublet(mph)); }
  // 4b. the flick: full stick left for T s, then the thumb off the glass for good. T is searched (bisection) for the
  // one that has moved the car one lane (3.66 m) 3 s after the flick began. What matters is what is left then: the
  // sideways drift still on, and where the car is 2 s later. A car that straightens itself stays in the new lane; one
  // that does not keeps crossing lanes until a second, opposite correction
  const flick = (mph) => {
    const v0 = mph / MPH;
    const go = (T) => {
      env.place(mph, 2); stick.v = 0; const from = p.d; let tIn = -1, at3 = 0, v3 = 0, wall = false, bmax = 0;
      for (let i = 0; i < 5 * 120; i++) {
        const t = i * DT; env.step({ steer: -thumb(t < T ? 1 : 0), throttle: hold(v0), brake: 0 });
        const m = (p.d - from) * dSign; if (tIn < 0 && m > 3.36) tIn = t + DT; bmax = Math.max(bmax, Math.abs(beta())); if (env.wall()) wall = true;
        if (i === 3 * 120 - 1) { at3 = m; v3 = (p.vx * Math.sin(rel()) + p.vy * Math.cos(rel())) * 1; }
      }
      return { T, at3, v3, at5: (p.d - from) * dSign, tIn, wall, bmax };
    };
    let lo = 0.05, hi = 1.2, r = null;
    for (let k = 0; k < 14; k++) { const T = (lo + hi) / 2; r = go(T); if (r.at3 > 3.66) hi = T; else lo = T; }
    return { mph, flickT: r2(r.T, 3), tReach: r2(r.tIn), at3s: r2(r.at3), driftAt3s: r2(Math.abs(r.v3)), at5s: r2(r.at5), slipMax: r2(r.bmax, 1), wall: r.wall };
  };
  if (want.includes('flick')) { out.flick = []; for (const mph of opts.mph ?? [120, 150, 200]) out.flick.push(flick(mph)); }
  // 4c. the keyboard (Input.update's own filter: a held key eases the stick toward 0.65 of full at 1.2 per second past
  // 157 mph, and back to centre at 4.7): one tap of 0.15 s, and a key held 0.5 s, then hands off. How far the car has
  // moved after 3 s and the sideways drift it still has: a calm tap is a small nudge that ends
  const keys = (mph, held) => {
    const v0 = mph / MPH; env.place(mph, 2); let cs = 0; const from = p.d, sp = Math.min(1, v0 / 70); let bmax = 0;
    for (let i = 0; i < 3 * 120; i++) {
      const on = i * DT < held, tgt = on ? 1 - sp * 0.35 : 0, rate = (on ? 2.4 - sp * 1.2 : 3.2 + sp * 1.5) * DT;
      cs = cs < tgt ? Math.min(tgt, cs + rate) : Math.max(tgt, cs - rate);
      env.step({ steer: -cs, throttle: hold(v0), brake: 0 }); bmax = Math.max(bmax, Math.abs(beta()));
    }
    return { mph, held, moved: r2((p.d - from) * dSign), driftLeft: r2(Math.abs(p.vx * Math.sin(rel()) + p.vy * Math.cos(rel()))), slipMax: r2(bmax, 1) };
  };
  if (want.includes('keys')) { out.keys = []; for (const mph of opts.mph ?? [150, 200]) for (const h of [0.15, 0.5]) out.keys.push(keys(mph, h)); }
  // 4d. a thumb that is not still: resting 4 % off centre and wobbling (8 % at 1.1 Hz, 5 % at 2.7 Hz) for 5 s, through
  // the touch stick's own curve and filter. How far the car wandered from its lane and the most its heading was off
  const jitter = (mph) => {
    const v0 = mph / MPH; env.place(mph, 2); stick.v = 0; const from = p.d; let dmax = 0, hmax = 0;
    for (let i = 0; i < 5 * 120; i++) {
      const t = i * DT, x = 0.04 + 0.08 * Math.sin(6.2832 * 1.1 * t) + 0.05 * Math.sin(6.2832 * 2.7 * t + 1);
      const sm = Math.min(1, Math.max(0, (v0 - 10) / 40)), k = sm * sm * (3 - 2 * sm);
      env.step({ steer: -thumb(x * (1 - 0.32 * k * (1 - x * x))), throttle: hold(v0), brake: 0 });
      dmax = Math.max(dmax, Math.abs(p.d - from)); hmax = Math.max(hmax, Math.abs(rel()) * DEG);
    }
    return { mph, wandered: r2(dmax), headingMax: r2(hmax), endDrift: r2(Math.abs(p.vx * Math.sin(rel()) + p.vy * Math.cos(rel()))) };
  };
  if (want.includes('jitter')) { out.jitter = []; for (const mph of opts.mph ?? [120, 150, 200]) out.jitter.push(jitter(mph)); }
  // 5. braking from speed: the pedal to the floor at the touch pedal's rate (6 per second), hands off. Distance and
  // time to 30 mph, how far the nose and the car wandered. Then the same with half stick held (a brake in a bend):
  // the most body slip
  const brake = (mph, steer) => {
    env.place(mph, 2); stick.v = 0; let b = 0, t = 0, bmax = 0, bAt = 0, bFast = 0, yawMax = 0, wall = false; const s0 = p.s, d0 = p.d, psi0 = rel();
    for (let i = 0; i < 30; i++) env.step({ steer: 0, throttle: hold(mph / MPH), brake: 0 });
    const s1 = p.s; let dmax = 0, decl = 0, n = 0;
    while (p.vx > 30 / MPH && t < 15) {
      b = Math.min(1, b + 6 * DT); env.step({ steer: -thumb(steer), throttle: 0, brake: b }); t += DT;
      if (Math.abs(beta()) > bmax) { bmax = Math.abs(beta()); bAt = p.vx * MPH; } if (p.vx > 80 / MPH) bFast = Math.max(bFast, Math.abs(beta())); yawMax = Math.max(yawMax, Math.abs(rel() - psi0) * DEG); dmax = Math.max(dmax, Math.abs(p.d - d0));
      if (b >= 1) { decl += -p.ax; n++; } if (env.wall()) { wall = true; if (steer) break; }
    }
    return { mph, steer, dist: r2(p.s - s1, 1), t: r2(t), meanG: r2(n ? decl / n / G : 0), yawMax: r2(yawMax), lateral: r2(dmax), slipMax: r2(bmax, 1), slipMaxAtMph: r2(bAt, 0), slipMaxOver80: r2(bFast, 1), wall };
  };
  if (want.includes('brake')) out.brake = [brake(150, 0), brake(200, 0), brake(150, 0.5), brake(150, 1)];
  // 6. a traffic tap: a sideways shove of `dv` m/s with `yaw` rad/s of spin (the game's own push), at speed.
  // Hands off: the most body slip, how far the heading ends from where it was, when the slide is over (slip under 1
  // degree and yaw under 1 degree a second from then on). With the bot holding the lane: the furthest it was knocked
  // from the lane centre, and when it was back within half a metre for good
  const impulse = (mph, dv, yaw, driver) => {
    const v0 = mph / MPH; env.place(mph, 2); stick.v = 0; bs.i = 0; const lane0 = p.d;
    for (let i = 0; i < 30; i++) env.step(driver ? bot(lane0, v0) : { steer: 0, throttle: hold(v0), brake: 0 });
    const psi0 = rel(), sf = Math.sin(p.psi), cf = Math.cos(p.psi);
    p.push(cf * dv, -sf * dv, yaw);                                  // to the car's left, nose swung left
    let bmax = 0, tOver = -1, dmax = 0, tBack = -1, wall = false, hmax = 0;
    for (let i = 0; i < 5 * 120; i++) {
      env.step(driver ? bot(lane0, v0) : { steer: 0, throttle: hold(v0), brake: 0 });
      const t = (i + 1) * DT, b = Math.abs(beta()), e = Math.abs(p.d - lane0);
      bmax = Math.max(bmax, b); dmax = Math.max(dmax, e); hmax = Math.max(hmax, Math.abs(rel() - psi0) * DEG);
      if (env.wall()) wall = true;
      if (b < 1 && Math.abs(p.r) * DEG < 1) { if (tOver < 0) tOver = t; } else tOver = -1;
      if (e < 0.5) { if (tBack < 0) tBack = t; } else tBack = -1;
    }
    const o = { mph, dv, yaw, slipMax: r2(bmax, 1), slideOver: r2(tOver), headingMax: r2(hmax), wall };
    if (driver) { o.knocked = r2(dmax); o.backInLane = r2(tBack); } else { o.headingEnd = r2((rel() - psi0) * DEG); o.driftedIn5s = r2(dmax); }
    return o;
  };
  if (want.includes('impulse')) {
    out.impulse = { handsOff: [], bot: [] };
    for (const [dv, yaw] of [[1, 0.3], [2.5, 0.6], [4, 1.2], [2.5, -0.8]]) { out.impulse.handsOff.push(impulse(150, dv, yaw, false)); out.impulse.bot.push(impulse(150, dv, yaw, true)); }
  }
  // 7. can any stick input spin it (dry road)? Full stick held; full stick then a lift; full stick then the brakes; a
  // full-stick slalom at 0.5 Hz and 1 Hz, a three-way flick. The most body slip in each while over 80 mph (a spin is
  // past 20 degrees; under 80 mph the car is the low-speed car, unchanged). Without barriers only:
  // these cross a freeway
  if (want.includes('spin') && !env.walls) {
    out.spin = [];
    for (const mph of opts.mph ?? [120, 150, 200, 240]) {
      const row = { mph };
      const run = (name, f) => { env.place(mph, 1); stick.v = 0; let bmax = 0; for (let i = 0; i < 6 * 120; i++) { const c = f(i * DT); c.steer = -thumb(c.steer); env.step(c); if (p.vx > 80 / MPH) bmax = Math.max(bmax, Math.abs(beta())); } row[name] = r2(bmax, 1); };
      run('held', () => ({ steer: 1, throttle: 1, brake: 0 }));
      run('lift', (t) => ({ steer: 1, throttle: t < 1.5 ? 1 : 0, brake: 0 }));
      run('brake', (t) => ({ steer: 1, throttle: t < 1.5 ? 1 : 0, brake: t < 1.5 ? 0 : 1 }));
      run('slalom05', (t) => ({ steer: Math.floor(t / 1) % 2 ? -1 : 1, throttle: 0.9, brake: 0 }));
      run('slalom1', (t) => ({ steer: Math.floor(t / 0.5) % 2 ? -1 : 1, throttle: 0.9, brake: 0 }));
      run('flick', (t) => ({ steer: t < 0.3 ? 1 : t < 0.6 ? -1 : t < 0.9 ? 1 : 0, throttle: 1, brake: 0 }));
      out.spin.push(row);
    }
  }
  return out;
}

// the bot's Pursuit run (tests/max-heat.mjs --only=run in the browser's page; tests/pursuit-bench.mjs in Node on the same
// Game methods): `secs` seconds of driving in one call (chunks keep the page responsive). Self-contained: the page gets
// its source
export function heatRun({ secs, seed, first, heat, samePedal }) {
  const g = window.__game, p = g.phys, MPH = 2.236936, DT = 1 / 120;
  const S = (window.__mh ??= { stick: 0, i: 0, lane: -1, t: 0, under: 0, underT: [], vs: 0, vmin: 1e9, vmax: 0, n: 0, changes: 0, walls: 0, wasWall: false, hits: 0, slipMax: 0, started: false, dSign: 0, dip: 0, dips: 0, longDip: 0 });
  if (first) {
    const m = g.findMain('I-405 North');
    g.setPaused(true);
    g.placeCar(m, m.len * 0.12, 1, 67.1); g.apLane = 1;
    g.traffic.reseed(seed); g.traffic.fill(g.view());
    // (the traffic already at Heat 5's pace, as it is in a run: it speeds up over the last stretch of Heat 4's bar)
    const hp = heat >= 5 ? g.heat5Traffic ?? 1 : heat === 4 ? g.heat4Traffic ?? 1 : 1; for (const c of g.traffic.cars) if (!c.cop) c.v = c.v0 * hp;
    // (2026-12-20, the minimum speed) on at 150 mph (just under Heat 5's floor of 175 now), with the 4 s free the game gives as the heat rises to 5 (FLOOR_HEAT_UP_S)
    Object.assign(g.pur, { t: heat >= 5 ? 120 : (heat - 1) * 30, heat, bust: 0, spawnT: 2, free: g.api.FLOOR_HEAT_UP_S ?? 0, under: 0 }); g.chase?.setHeat(heat); g.copTune?.();
    S.stick = 0; S.i = 0; S.lane = -1; S.started = false; S.trace = [];
    // which way d grows for a left turn
    const d0 = p.d; p.psi += 0.02; g.fastForward(DT, { steer: 0, throttle: 1, brake: 0 }); S.dSign = Math.sign(p.d - d0) || 1; p.psi -= 0.02;
  }
  // Over its cruise the bot eases to the drive a third of the pedal (0.35) gave the cars of before 2026-12-21, so it drives
  // the speeds it always did, whatever the engine: the same skill, not the same pedal. (--samepedal: 0.35 of today's engine)
  if (first || S.pedal === undefined) {
    const was = { 'rossini-gt': 530000, 'rossini-brio': 350000, 'rossini-corsa': 611000, 'vela-e': 760000, 'oc-hyper': 611000, 'rossini-scarlatta': 611000 }[g.driving];
    const car = g.garageInfo?.find((c) => c.id === g.driving), power = car ? (car.race ? car.race[1] : car.spec[1]) : 0;
    S.pedal = samePedal || !was || !power ? 0.35 : 0.35 * Math.min(1, was / power);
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
      c.brake = room < stop ? 1 : 0; c.throttle = c.brake ? 0 : v < CRUISE ? 1 : S.pedal;
      // the last 3 s, for reading a crash back: time, mph, offset, lane now and wanted, the stick, the room ahead, and each lane's gap
      if (k % 12 === 0) { (S.trace ??= []).push(`${S.t.toFixed(1)}s ${(v * MPH).toFixed(0)}mph d${p.d.toFixed(1)} lane${cur}>${S.lane} stick${S.stick.toFixed(2)} room${room.toFixed(0)} brake${c.brake} gaps[${gap.map((x, L) => x.toFixed(0) + (side[L] ? '*' : '')).join(' ')}]`); if (S.trace.length > 30) S.trace.shift(); }
    }
    const er = S.rWant - p.r;
    S.i = Math.max(-0.5, Math.min(0.5, S.i + 20 * er * DT));
    const u = Math.max(-1, Math.min(1, 7 * er + S.i)), st = 8 * DT;
    S.stick = S.stick < u ? Math.min(u, S.stick + st) : Math.max(u, S.stick - st);
    c.steer = -S.stick;
    if (heat < 5 && g.chase) g.chase.bar.bar = Math.min(g.chase.bar.bar, heat + 0.2);   // (2026-12-21: the heat is its bar now, not the clock)
    g.fastForward(DT, c);
    S.t += DT;
    const mph = p.vx * MPH;
    if (!S.started && p.vx >= FLOOR) S.started = true;
    if (S.started) {
      S.n++; S.vs += mph; S.vmin = Math.min(S.vmin, mph);
      // a dip: a stretch under the floor; one longer than 3 s (the floor's proposed grace) is counted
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
