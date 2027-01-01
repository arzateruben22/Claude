// Three drivers for Pursuit (the bots of tests/max-heat.mjs, made to be people of three skills): a weak, an average and a
// strong one. All three play by the same rules with the same car; what differs is what differs between players: how long
// they take to react, how far ahead they read the road, how well they judge a closing speed, how steady the thumb is, how
// quickly they cross a lane, how fast they dare to go over the floor, how often their eyes are elsewhere, and whether
// they go for the nitro and heed the spikes. They see only what is on the road and on the HUD, never the plan.
//   const bot = new Bot(M, g, 'average', seed, { camp: false }); each step: bot.steer(g.input.c), then the game's step
import { DT, MPH } from './max-heat-sim.mjs';

export const SKILL = {
  //          slack: s of doubt about when its own move gets it where (no cutting in with nothing to spare)
  //          react: s from seeing to doing · think: s between looks · look: s of road read ahead · judge: error of a closing speed · lat: m/s across the road
  //          wander: m off the line · over: mph over the floor · lapse: [s between, s long] of not looking · nitro: goes for a can · spikes: sees a strip in time · margin: s of room wanted to take a lane
  weak:    { slack: 0.05, react: 0.42, think: 0.34, look: 3.4, judge: 0.26, lat: 3.7, wander: 0.42, over: 7,  lapse: [11, 0.95], nitro: 0.35, spikes: 0.72, margin: 0.75, dare: 0, ease: 0.4, left: 0.0 },
  average: { slack: 0.16, react: 0.28, think: 0.22, look: 4.6, judge: 0.15, lat: 4.6, wander: 0.27, over: 17, lapse: [19, 0.65], nitro: 0.7,  spikes: 0.92, margin: 0.55, dare: 0.5, ease: 0.8, left: 0.5 },
  strong:  { slack: 0.22, react: 0.17, think: 0.12, look: 6.4, judge: 0.07, lat: 5.6, wander: 0.14, over: 32, lapse: [50, 0.4],  nitro: 0.92, spikes: 0.99, margin: 0.42, dare: 1, ease: 1, left: 1 },
};
const rng = (seed) => { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export class Bot {
  // camp: hides in the far left whenever it can (the shoulder), for `campS` s at a stretch or for good; campHeat: from this heat
  constructor(M, g, skill, seed, { camp = '', campHeat = 1, campS = 30 } = {}) {
    this.M = M; this.g = g; this.k = { ...SKILL[skill] }; this.skill = skill; this.r = rng(seed * 7919 + 13); this.camp = camp; this.campHeat = campHeat; this.campS = campS;
    this.lane = 1; this.queue = []; this.t = 0; this.lookT = 0; this.stick = 0; this.i = 0; this.rWant = 0; this.off = 0; this.offT = 0; this.awayT = this.draw(this.k.lapse[0]); this.away = 0;
    this.brake = 0; this.gas = 1; this.cans = new Map(); this.seen = new Map(); this.n = 0; this.useT = 0; this.leftS = 0; this.camped = 0; this.stats = { changes: 0, brakes: 0, campS: 0, longCamp: 0 }; this.tau = []; this.obs = []; this.m = 0; this.spk = []; this.lanes = []; this.Y = new Float64Array(96); this.cost = 0; this.pinch = false;
  }
  draw(mean) { return -Math.log(1 - this.r() * 0.999) * mean; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.r() * 0.9999)) * Math.cos(6.2832 * this.r()); }

  /** one step: writes the pedals and the stick */
  steer(c) {
    const g = this.g, p = g.phys, k = this.k; this.t += DT;
    // the eyes: a look every `think` s, unless they are elsewhere; what is decided is done `react` s later
    if (this.away > 0) this.away -= DT;
    else {
      this.awayT -= DT; if (this.awayT <= 0) { this.away = k.lapse[1] * (0.6 + 0.8 * this.r()); this.awayT = this.draw(k.lapse[0]); }
      this.lookT -= DT; if (this.lookT <= 0) { this.lookT = k.think; this.look(); }
    }
    while (this.queue.length && this.t >= this.queue[0].at) { const d = this.queue.shift(); if (d.lane !== this.lane) { this.lane = d.lane; this.stats.changes++; } this.brake = d.brake; this.gas = d.gas; this.use(d); }
    // the thumb: holds a line a little off the lane's middle, steers the way the max-heat bot always has
    this.offT -= DT; if (this.offT <= 0) { this.offT = 1.6 + this.r() * 1.6; this.off = this.gauss() * k.wander * 0.6; }
    if (this.n++ % 4 === 0) {
      const path = g.path, v = Math.max(10, p.vx), lanes = path.lanes, L = this.lane;
      const mid = L < 0 ? (path.edgeL + path.paveL) / 2 + 0.04 : L >= lanes ? (path.edgeR + path.paveR) / 2 : path.laneCenter(clamp(L, 0, lanes - 1));
      const tgt = clamp(mid + (L < 0 || L >= lanes ? this.off * 0.4 : this.off), path.paveL + 0.75, path.paveR - 1);
      const s1 = Math.min(path.len, p.s + v * 0.1), s2 = Math.min(path.len, p.s + v * 0.35);
      let dh = path.heading(s2) - path.heading(s1); dh = Math.atan2(Math.sin(dh), Math.cos(dh));
      const kappa = s2 > s1 + 1 ? dh / (s2 - s1) : 0; let rel = p.psi - p.roadH; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const e = p.d - tgt, vl = clamp(1.35 * e, -k.lat, k.lat); this.rWant = v * kappa + 4 * (vl / v - rel);
    }
    const er = this.rWant - p.r; this.i = clamp(this.i + 20 * er * DT, -0.5, 0.5);
    const u = clamp(7 * er + this.i, -1, 1); this.stick += clamp(u - this.stick, -8 * DT, 8 * DT);
    c.steer = -this.stick; c.brake = this.brake; c.throttle = this.brake > 0 ? 0 : this.gas; c.handbrake = false;
    if (g.path.main && p.d < g.path.edgeL + 3.66) { this.leftS += DT; this.stats.campS += DT; this.stats.longCamp = Math.max(this.stats.longCamp, this.leftS); } else this.leftS = 0;
  }

  // a look at the road: which lane, which pedal. Each way out (every lane, and the shoulders when it dares) is driven in the
  // head for the next few seconds against what is on the road, carried on at the speed it seems to have; the one that stays
  // clear longest wins, a little in favour of staying put. When nothing stays clear at this speed, the same with the brakes on
  look() {
    const g = this.g, p = g.phys, k = this.k, path = g.path, n = path.lanes, v = Math.max(8, p.vx), X = g.chase, T = g.traffic, O = this.obs; let m = 0;
    const far = v * k.look + 40, ws = g.worldScale, H = k.look;
    for (const t of T.cars) {
      let ts = t.s, td = t.d;
      if (t.path !== path) {
        // a car on a ramp beside this road, about to be on it: where it is across this one
        const dx = t.x - p.x, dz = t.z - p.z, sn = Math.sin(p.psi), cs = Math.cos(p.psi), fwd = dx * sn + dz * cs; if (fwd < -30 || fwd > 260 || Math.abs(dx * cs - dz * sn) > 40 || Math.abs((t.y ?? p.y) - p.y) > 4) continue;
        const q = path.project(t.x, t.z, clamp(p.s + fwd, 0, path.len), this.pr ??= {}); if (!q || q.d < path.paveL - 1 || q.d > path.paveR + 3.7 || Math.abs(q.s - p.s - fwd) > 30) continue;
        const w = path.at(q.s, q.d, this.pw ??= {}); if (Math.hypot(w.x - t.x, w.z - t.z) > 3) continue;
        ts = q.s; td = q.d;
      }
      const cl = T.classes[t.cls], ds = ts - p.s; if (ds < -70 || ds > far) continue;
      const o = O[m] ?? (O[m] = {}); m++;
      o.ds = ds; o.v = v + ((t.roll ? -t.roll : t.v) * ws - v) * (1 + k.judge * this.gauss() * 0.7);
      // where it may be across the road: one that signals or moves over has both lanes at first and leaves its own as it goes
      // (a person sees it move; the less sure the driver, the longer it is given), a unit cutting in is seen moving
      if (t.path !== path) { o.d0 = td; o.aim = Math.min(td, path.laneCenter(n - 1)); o.rem = 3; }
      else if (t.t >= 0) { o.d0 = t.d; o.aim = path.laneCenter(t.to) + (t.leanBy ?? 0); o.rem = ((1 - t.t) * (t.cop ? 1.1 : t.bold ? 2 : 3) + Math.max(0, t.sigT)) * (1.6 - 0.6 * k.dare) + 0.2; }
      else { o.d0 = t.d; o.aim = t.order ? t.d + clamp(t.order.d - t.d, -1, 1) * 1.8 : t.d; o.rem = 1e9; }
      o.hl = (cl.len + 4.6) / 2 + 0.6 + (ds > 0 ? 0 : 1.5); o.hw = (cl.wid + 1.98) / 2 + 0.28 + (k.dare < 0.3 ? 0.12 : 0);
    }
    // the SWAT wall (Heat 5): from its call on for whoever heeds the radio and the HUD's mark, else when its lights are 2.5 s off
    let walled = false; const W5 = this.M.CHASE.swat;
    for (const w of X.wall?.list ?? []) {
      if (!w.live || !w.called || w.passed || w.path !== path) continue;
      if (!this.seen.has(-w.id)) this.seen.set(-w.id, this.r() < k.spikes ? 0 : 2.5);
      const late = this.seen.get(-w.id); if (late && (w.s - p.s) / v > late) continue;
      const o = O[m] ?? (O[m] = {}); m++; walled = true;
      o.ds = w.s + W5.long / 2 - p.s; o.v = 0; o.d0 = o.aim = w.d; o.rem = 1e9; o.hl = W5.long / 2 + 2.9; o.hw = w.wid / 2 + 1.27 + (k.dare < 0.3 ? 0.12 : 0);
    }
    this.m = m;
    // the spikes: on the HUD's lane arrow from the moment they go down, for whoever looks at it
    const S = this.spk; S.length = 0;
    for (const q of X.strips.list) {
      if (!q.live || q.passed || q.path !== path || X.tyres.flat > 0) continue;
      if (!this.seen.has(q.id)) this.seen.set(q.id, this.r() < k.spikes ? 0 : 1.1);
      const late = this.seen.get(q.id), secs = (q.s - p.s) / v;
      if (secs > 0 && (!late || secs < late)) S.push(q);
    }
    const can = this.want(path, v), Y = this.Y, W = (this.W ??= new Float64Array(this.Y.length)), slack = k.slack, STEP = 0.1, N = Math.min(80, Math.ceil(H / STEP));
    const mid = (L) => (L < 0 ? (path.edgeL + path.paveL) / 2 + 0.04 : L >= n ? (path.edgeR + path.paveR) / 2 : path.laneCenter(L));
    // the way across to `to`, as this driver would drive it from here: first what the hands are still doing, then the move,
    // from the sideways speed the car has now
    const vd0 = -(p.vx * Math.sin(p.psi - p.roadH) + p.vy * Math.cos(p.psi - p.roadH)), now = mid(clamp(this.lane, -1, n)), al = 7.5 * STEP;
    const way = (to) => { let y = p.d, w = vd0; for (let i = 0; i <= N; i++) { Y[i] = y; W[i] = Math.abs(w) * slack; const aim = i * STEP < k.react ? now : to; w += clamp(clamp(1.35 * (aim - y), -k.lat, k.lat) - w, -al, al); y += w * STEP; } };
    // the first moment something is hit on that way (99: nothing in sight), braking at `b` m/s2; and what the way crosses
    this.cost = 0;
    const clear = (to, b) => {
      let t1 = 99; this.cost = 0; this.rear = false; this.close = 0; way(to);
      const stop = b > 0 ? v / b : 99, go = (t) => (b > 0 ? (t < stop ? v * t - 0.5 * b * t * t : (v * stop) / 2) : v * t), y = (t) => Y[Math.min(N, Math.round(t / STEP))];
      for (let i = 0; i < m; i++) {
        const o = O[i], behind = o.ds < -o.hl;
        if (behind && b > 0) continue;                             // (braking is no way out of what comes from behind)
        for (let j = 1; j <= N; j++) {
          const t = j * STEP; if (t >= t1) break;
          const x = o.ds + o.v * t - go(t);
          if (x > o.hl) { if (b === 0) { if (o.v >= v) break; const jump = Math.floor((x - o.hl) / (v - o.v) / STEP) - 1; if (jump > 0) j += jump; } continue; }
          if (x < -o.hl) { if (v >= o.v && b === 0) break; continue; }
          const dn = o.d0 + (o.aim - o.d0) * Math.min(1, t / o.rem);
          if (Y[j] > Math.min(dn, o.aim) - o.hw - W[j] && Y[j] < Math.max(dn, o.aim) + o.hw + W[j]) { t1 = t; this.rear = behind; this.close = Math.max(0, v - o.v); break; }
        }
      }
      for (const q of S) { const ts = (q.s - p.s) / v; if (ts < t1 && this.M.Strips.over(q, path, y(ts), 1.98) > 0.25) this.cost += 4.2; }
      if (can && can.secs < t1 && Math.abs(y(can.secs) - can.d) < 1.6) this.cost -= 1.9 + 1.2 * k.dare;
      return t1;
    };
    const h = X.heat, floor = this.M.FLOOR_MPH[h] / MPH, cur = path.laneOf(p.d), lanes = this.lanes; lanes.length = 0;
    for (let L = 0; L < n; L++) lanes.push(L);
    const camping = this.camp && h >= this.campHeat && this.camped < this.campS && !walled;
    if (path.main && n >= 4 && (this.camp || this.lane < 0 || (this.pinch && k.dare > 0.3))) lanes.push(-1);
    if (path.main && n >= 4 && (this.lane >= n || (this.pinch && k.dare > 0.9))) lanes.push(n);
    // (the lane already decided on, even if the hands have not got to it yet)
    const plan = this.queue.length ? this.queue[this.queue.length - 1].lane : this.lane;
    let best = plan, bestS = -1e9, bestT = 0, bestRear = false, bestClose = 0;
    const moving = Math.abs(p.d - mid(clamp(plan, -1, n))) > 1.1;
    for (const L of lanes) {
      const t = clear(mid(L), 0); let sc = Math.min(t, H) - this.cost - 0.32 * Math.abs(mid(L) - p.d) / 3.66;
      if (L === plan) sc += moving ? 1.6 : 0.8;                                                          // (a move begun is finished unless it turns bad)
      if (L < 0 || L >= n) sc -= this.camp && L < 0 ? 0 : 1.8;
      if (camping && (L < 0 || (L === 0 && this.camp === 'lane'))) sc += t > 1 ? 30 : 0;
      else if (L <= 0 && this.leftS > 3.5 && !this.camp) sc -= 1.6 * k.left;                                   // (who has met the spikes doesn't stay long)
      if (sc > bestS) { bestS = sc; best = L; bestT = t; bestRear = this.rear; bestClose = this.close; }
    }
    if (this.camp) { if (p.d < path.edgeL + (this.camp === 'lane' ? 3.66 : 0)) this.camped += k.think; else if (!camping) { this.rest = (this.rest ?? 0) + k.think; if (this.rest > 12) { this.camped = 0; this.rest = 0; } } }
    // the pedals: over the floor by as much as it dares; losing them at Heat 5, off the gas until they are back, if it heeds the warning
    let cruise = Math.min(X.top * 0.985, floor + k.over / MPH), brake = 0;
    if (X.bar.losing >= 0 && this.r() < k.ease) cruise = Math.min(cruise, X.top * 0.84);
    if (X.tyres.flat > 0) cruise = X.top;
    // a bend: no faster than it can be held in its lane, seen `look` ahead (at most 3 s), the better the driver the better judged
    { let km = 0; for (let s2 = 0; s2 < v * Math.min(3, k.look); s2 += 12) km = Math.max(km, Math.abs(path.sample(clamp(p.s + s2, 0, path.len)).k)); if (km > 2e-4) cruise = Math.min(cruise, Math.max(floor * 1.02, Math.sqrt((4.6 + 0.8 * k.ease) / km))); }
    // nothing clear for long enough at this speed: the same ways out with the brakes on
    // (room to shed the closing speed is counted in, the better the driver the more of it: 100 mph over takes longer than 40)
    const tight = Math.max(1.15, 0.45 + k.ease * bestClose / 19) + k.react + k.margin; this.pinch = bestT < tight + 0.5;
    // (what is about to hit is coming from behind, a unit on the bumper: nobody brakes for that; foot down, or a lane over)
    if (bestT < tight && bestRear) cruise = Math.max(cruise, v + 3);
    else if (bestT < tight) {
      let bs = -1e9, bl = best, bt = 0;
      for (const L of lanes) { const t = clear(mid(L), 9.5), sc = Math.min(t, 4) - this.cost * 0.5 - 0.25 * Math.abs(mid(L) - p.d) / 3.66 + (L === plan ? 0.5 : 0); if (sc > bs) { bs = sc; bl = L; bt = t; } }
      if (bt > bestT + 0.2 || bestT < 0.8) { best = bl; brake = 1; }
    } else if (v > cruise + 10 && X.burn.left <= 0) brake = 0.15 + 0.4 * k.ease;   // (after a nitro: down from it again, the better the driver the sooner)
    // (coming up on someone in the lane it stays in: lift early)
    const lift = !brake && !bestRear && best === cur && bestT < 2.6 && v > floor + 2;
    if (brake) this.stats.brakes++;
    const gas = lift ? 0 : v < cruise ? 1 : v < cruise + 1 ? 0.45 : 0;
    this.queue.push({ at: Math.max(this.queue.length ? this.queue[this.queue.length - 1].at : 0, this.t + k.react * (0.8 + 0.4 * this.r())), lane: best, brake, gas: brake ? 0 : gas, tight: bestT < tight });
    this.tau = [bestT];
  }
  // the nitro it wants: decided once for each canister
  want(path, v) {
    const c = this.g.chase.cans.ahead(this.g.view()); if (!c) return null;
    if (!this.cans.has(c.id)) this.cans.set(c.id, this.r() < this.k.nitro);
    const secs = (c.s - this.g.phys.s) / v;
    return this.cans.get(c.id) && secs < 5.5 ? { d: c.d, secs } : null;
  }
  // the item in hand: the strong one keeps it for a tight spot, the others use it sooner
  use(d) {
    const g = this.g; if (!g.held) { this.useT = 0; return; }
    if (!this.useT) this.useT = this.t + (this.skill === 'strong' ? 30 : this.skill === 'average' ? 6 + 8 * this.r() : 2 + 10 * this.r());
    if (this.t >= this.useT || (d.tight && this.skill !== 'weak')) { g.useAbility(); this.useT = 0; }
  }
}
