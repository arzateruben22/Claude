// T2 "Heat 5" (2026-12-21; owner: "Also generate 3 different style trailers for this game too";
// owner-refs/briefs/trailers-three-styles-2026-12-21.md; control/trailers-2026-12-21/t2-heat-5/PLAN.md).
// 9:16, 1080x1920, 23.2 s. Append this whole file to tools/trailer/shots.mjs, the one on claude/trailer-promo-2026-12-16
// (its vertical form: dpr, promo, setup, hide), and put capture-t2.patch (two lines) on that branch's capture.mjs. The
// last line below adds these shots to PROMO_SHOTS, so capture.mjs lists them; it goes with T1's and T3's patches too.
//   node tools/trailer/capture.mjs --build=dist --shot=t2-h5 --out=<frames dir>            (--at=0,40,76,90 for stills first)
//   node tools/trailer/capture.mjs --build=dist --shot=t2-h5-hud --at=40,41,42,43,44,45,46,47,48,49,50,51,52,53,54 --out=...
//
// WHEN: t2-h1 runs on today's build. t2-h2 to t2-h5 are staged for the new Pursuit (claude/pursuit-crazier-2026-12-21, its
// rules read at 696ec199c, and claude/speed-2026-12-21) and wait for it: without it they stop with an error, on purpose.
//
// How a shot is driven: `t2` holds its marks and `page` the code below, which runs in the page with the game's own object
// in hand (as DRIFT_SRC and `film` do). No game code changes: it calls what the suite calls (placeCar, prebuild, copTune,
// the traffic's spawnCop and addKind, chase.rules, strips.lay, placeAhead, useAbility, setCam), drives your car with the
// autopilot's own steering law, and stands a camera where the game has just placed its own. Positions are metres round
// YOUR car or a police unit.
//   road, at, lane, mph, off   the freeway, where on it (m), your lane and speed over time, metres off the lane's middle
//   street   { mode: 'pursuit' | 'tag', x, z, h, lane }: Anaheim's streets instead (h 0 is south, Math.PI north)
//   heat, kinds                Pursuit's heat, and the units on the road: 'patrol', 'suv', 'truck' (never more than that heat
//                              sends: 1, 3, 5, 6, 8; pursuit/table.ts `units`)
//   takes    from recorded frame `from` on: where each unit (`units`: metres behind you, lane) and each named car (`cars`:
//            metres ahead, lane) starts; then the game drives them. 'keep' leaves a unit as it is, and a take without `cars`
//            leaves the cars; `order` (mph) puts a unit under orders at that speed, as the game's own formations are
//            (`off`: m off its lane's middle); `ram` is the game's own bumper tap; `until` keeps a unit on its marks
//   light    the police helicopter's searchlight is on you from frame 0;  boom  the frame the jets are overhead (their radio
//            call comes 3 s before, as in the game)
//   rig      camera set-ups, each a cut at its `from`; keys are [frame, who, [ahead, left, up]], a steady move between two
//            (eased where the first ends in 'ease'); a set-up without `at` is the game's own driver's-seat camera
//   pace     [[frame, times real time]]: slow and fast motion rendered in the game, one real frame for every film frame
//   do       [[frame, 'token' | 'strip' | 'use' | 'cam' | 'lane', ...]]: a pickup or a spike strip put on the road, the power
//            pressed, the game's camera changed, a patrol car's lane change
function t2(g, s) {
  const K = s.t2, MPH = 2.236936, DT = 1 / 120, T = g.traffic, V = g.camera.position.constructor, M4 = g.camera.matrix.constructor;
  const ease = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
  // keys [[frame, value], ...]: held outside, eased between; `span` gives the two keys and the mix
  const span = (keys, f) => { let i = 0; while (i < keys.length - 1 && f >= keys[i + 1][0]) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)]; return [a, b, b[0] > a[0] ? ease((f - a[0]) / (b[0] - a[0])) : 0]; };
  const at = (keys, f) => { const [a, b, k] = span(keys, f); return a[1] + (b[1] - a[1]) * k; };
  const step = (keys, f) => { let v = keys[0][1]; for (const [k, x] of keys) if (f >= k) v = x; return v; };
  const me = { f: -1, n: 4, units: [], cars: [], done: {} };
  // a car of the traffic's own, put in a lane `ahead` metres in front of you (behind: negative)
  const put = (c, ahead, lane, v) => {
    const p = g.path, S = g.phys.s + ahead, d = p.laneCenter(lane), q = p.at(S, d, {});
    Object.assign(c, { path: p, s: S, ps: S, d, pd: d, lane, from: lane, to: lane, t: -1, sig: 0, sigT: 0, v, acc: 0, x: q.x, y: q.y, z: q.z, h: q.h });
  };
  me.stage = async () => {
    g.setPaused(true);
    if (K.street) {                                                 // Anaheim: Pursuit on its streets, or a Cops & Robbers round
      if (K.street.mode === 'pursuit') await g.start('survival', K.street.start, 'medium', { explicitStart: true });
      g.setPaused(true);
      const q = g.city.graph.locate(K.street.x, K.street.z, K.street.h);
      g.placeCar(q.path, q.s, K.street.lane, K.mph[0][1] / MPH);
      g.stream(300);                                                // the streets round the new spot, all of them, before the first frame
    } else { g.placeCar(g.findMain(K.road), K.at, K.lane[0][1], K.mph[0][1] / MPH); await g.prebuild('', 0, 1); }
    g.ev.loading(false);
    if (!K.street) { T.reseed(s.seed); T.fill(g.view()); }
    const P = g.pur, S = g.phys.s;
    if (K.heat && P.on) {
      Object.assign(P, { t: (K.heat - 1) * 30 + 10, heat: K.heat, blockHeat: K.heat, bust: 0, under: 0, free: 4, spawnT: 1e9 }); g.copTune();
      T.heatPace = K.heat >= 5 ? g.heat5Traffic : K.heat === 4 ? g.heat4Traffic : 1;
      for (const c of T.cars) if (!c.cop) c.v = c.v0 * T.heatPace;
    }
    if (K.street?.mode === 'pursuit') { T.cars = T.cars.filter((c) => !c.cop); T.cops.length = 0; g.streetChase.brake = () => 0; }   // (its red-light braking aid off: it would stop the car mid-shot)
    if (K.heat > 1 && !K.street && !g.chase) throw Error('T2: ' + s.id + ' is staged for the new Pursuit (claude/pursuit-crazier-2026-12-21): this build has none');
    if (g.chase && K.heat && !K.street) {                           // the new Pursuit: its own switches off, so nothing comes but what is staged; its light and its jets by their own rules
      const X = g.chase; X.setHeat(K.heat); Object.assign(X.rules, { spikes: false, nitro: false, waves: false, fast: false, light: !!K.light, jets: K.boom !== undefined });
      X.squad.off(T); X.squad.tick = () => {}; X.squad.near = 20; P.spawnT = 4;
    }
    // (T1's find: on a wet road the occlusion pass draws the soft shadow under the car as a dark sheet; car.ts contactPatch should say so itself)
    g.car.root.traverse((o) => { if (o.name === 'contact-shadow') o.userData.noAO = true; });
    if (K.clear) T.cars = T.cars.filter((c) => c.path !== g.path || c.s < S - K.clear[0] || c.s > S + K.clear[1]);
    if (K.street?.mode === 'tag') { g.tagFirst = K.street.holder; if (!g.startTag()) throw Error('T2: no round can start here'); me.units = [g.tag.bot.unit]; }
    if (g.chase && !K.street) { T.cars = T.cars.filter((c) => !c.cop); T.cops.length = 0; }
    (K.kinds ?? []).forEach((kind, i) => {                          // the police: the traffic's own spawnCop, or addKind for the new kinds
      if (!(T.addKind && !K.street ? T.addKind(kind, g.path, S - 60 - 25 * i, i % g.path.lanes, g.phys.vx) : [60 + 25 * i, 30, 14].some((b) => T.spawnCop(g.view(), b, i % g.path.lanes)))) throw Error('T2: no room for a patrol car');
      me.units.push(T.cars[T.cars.length - 1]);
    });
    const any = T.cars.find((c) => !c.cop);
    (K.cars ?? []).forEach((q, i) => {                              // named traffic: the classes and paints the game spawns
      const c = { ...any, cop: undefined, cls: T.classes.findIndex((x) => x.id === q.cls), color: any.color.clone().set(q.color), id: 9000 + i, side: -1, touched: -99, bold: false, decide: 1e9, stopT: 0, hitT: 0, v0: q.mph / MPH / (T.heatPace || 1) };
      put(c, -300 - 25 * i, 3, 27); T.cars.push(c); me.cars.push(c);
    });
    g.pickups.reset(true, s.seed); g.pickups.next = 1e9; g.held = null;
    g.apLane = K.lane[0][1]; g.time = 1000;                          // (the light bars flash on this clock: the same on every run)
    if (K.drawFrom) { const draw = g.draw.bind(g); g.draw = (now, dt) => { if (me.f >= K.drawFrom) draw(now, dt); }; }   // (frames nobody keeps aren't drawn)
    g.input.update = (dt) => { g.acc = 1e-9 + me.n * DT - dt; me.drive(g.input.c); };   // exactly n of the game's 1/120 s steps a frame
    // the rig stands in for the game's own camera at the point where the frame places it, so the sky, the rain, the tokens and
    // the passes that follow all see the same one; the rear-view mirror inset is part of the HUD, off with it
    g.renderRearView = () => {}; const own = g.updateCamera.bind(g); g.updateCamera = (dt) => { own(dt); me.camera(own); };
  };
  // your car's controls: a lane (and metres off its middle), a speed. The steering law is the game's own autopilot's
  // (a point ahead on the lane, the arc to it, yaw damping); no lane choice and no braking for traffic: the script drives
  me.drive = (c) => {
    const p = g.phys, q = g.path, f = me.f, v = Math.max(3, p.vx), want = q.laneCenter(0) + (q.laneCenter(1) - q.laneCenter(0)) * at(K.lane, f) + (K.off ?? 0);
    const look = Math.min(70, Math.max(9, 6 + v * (K.look ? at(K.look, f) : 0.75))), g0 = q.at(Math.min(q.len, p.s + look), want, {}), dx = g0.x - p.x, dz = g0.z - p.z;
    const sn = Math.sin(p.psi), cs = Math.cos(p.psi), al = Math.atan2(dx * cs - dz * sn, Math.max(0.1, dx * sn + dz * cs)), k = (2 * Math.sin(al)) / Math.max(1, Math.hypot(dx, dz));
    c.noLine = true; c.steer = Math.min(1, Math.max(-1, -(Math.atan(2.65 * k) + 0.55 * (k * v - p.r) * (2.65 / v)) / p.maxDelta()));
    const e = at(K.mph, f) / MPH - p.vx; c.throttle = Math.min(1, Math.max(0, 0.45 + e * 0.6)); c.brake = e < -2 ? Math.min(0.8, -e / 10) : 0; c.handbrake = false;
  };
  // one frame: f < 0 before recording (the named cars held in their places round you), then the game's own driving
  me.tick = (f) => {
    if (g.tag?.bot.unit) me.units[0] = g.tag.bot.unit;                // (the round's driver may re-enter as a new car)
    me.f = f; me.n = f < 0 ? 4 : Math.round(4 * step(K.pace ?? [[0, 1]], f));
    const take = K.takes.reduce((a, t) => (f >= t.from ? t : a), K.takes[0]), first = f <= 0 || f === take.from, v = g.phys.vx;
    // (`back` may be keys while `until` holds: even, not eased, a car at a steady speed)
    const num = (x) => { if (typeof x === 'number') return x; const F = Math.max(0, f), [a, b] = span(x, F); return b[0] > a[0] ? a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (F - a[0]) / (b[0] - a[0]))) : a[1]; };
    if (g.chase && !K.street) { g.pur.spawnT = 4; g.chase.squad.near = 20; }
    me.units.forEach((c, i) => {
      const u = take.units?.[i]; if (u === 'keep' || !first && !(u && f <= u.until)) return;
      put(c, u ? -num(u.back) : -260 - 20 * i, u ? u.lane : i % g.path.lanes, u?.order ? u.order / MPH : v + (u?.dv ?? 0));
      c.wait = false; c.blockFor = 0; c.order = u?.order ? { v: u.order / MPH, d: g.path.laneCenter(u.lane) + (u.off ?? 0), lat: 3 } : null; if (u?.off) { c.d = c.pd = c.order.d; } c.ram = u?.ram ?? 0; c.ramT = 9; c.decide = u?.decide ?? 0.5;
    });
    if (f <= 0 || (f === take.from && take.cars)) me.cars.forEach((c, i) => { const q = take.cars?.[i]; put(c, q ? q.ahead : -300 - 25 * i, q ? q.lane : 3 + (i % 2), (q ? q.mph : 60) / MPH); });
    if (f <= 0 && K.light && g.chase) Object.assign(g.chase.light, { state: 'locked', d: g.phys.d, ds: 0 });
    if (K.boom !== undefined && g.chase && !me.called) {              // the jets: called 3 s ahead by the game's own clock, overhead on `boom`
      let left = 0; for (let k = f; k < K.boom; k++) left += (k < 0 ? 4 : Math.round(4 * step(K.pace ?? [[0, 1]], k))) * DT;
      const X = g.chase, J = X.jets; if (left <= 3) { me.called = true; J.called = true; J.next = X.t + left + DT / 2; X.radio.say('jets', X.t, true); X.on('call', ''); } else { J.called = false; J.next = 1e9; }
    }
    if (g.tag) g.tag.rules.grace = f < (K.touch ?? 0) ? 9 : g.tag.rules.grace > 3 ? 0 : g.tag.rules.grace;   // (the round's own no-steal time, held until the touch)
    for (const [k, what, x] of K.do ?? []) if (f >= k && !me.done[k + what]) {
      me.done[k + what] = true;
      if (what === 'token') g.pickups.placeAhead(g.view(), T, g.net, x.kind, x.ahead, x.lane);
      if (what === 'strip') me.strip = g.chase.strips.lay(g.path, g.phys.s + x.ahead, x.lanes.reduce((m, l) => m | (1 << l), 0), !!x.left, !!x.right, 'wave', g.view(), g.chase.t);
      if (what === 'use') g.useAbility();                            // the round key
      if (what === 'cam') { g.cam = x; g.camBlend = 1; }
      if (what === 'lane') { const c = me.units[x.unit]; Object.assign(c, { from: c.lane, to: x.to, t: 0, sig: Math.sign(x.to - c.lane), sigT: 0 }); }   // (a lane change as the traffic starts one: makeWay)
    }
    return me.n * DT * 1000;
  };
  // a spot in the road's frame round 'car' (yours), 'u0', 'u1'... (a police unit), 'c0'... (named traffic) or 'k' (the
  // spike strip, at its first closed lane's middle)
  const onStrip = () => { const k = me.strip, d = k.path.laneCenter(K.do.find((q) => q[1] === 'strip')[2].lanes[0]), q = k.path.at(k.s, d, {}); return { path: k.path, s: k.s, x: q.x, y: q.y, z: q.z }; };
  const spot = (who, o, out) => {
    const root = g.car.root.position, P = g.phys, ox = root.x - P.x, oz = root.z - P.z, c = who === 'car' ? null : who === 'k' ? onStrip() : (who[0] === 'u' ? me.units : me.cars)[+who.slice(1)];
    const h = c ? c.path.heading(Math.min(c.path.len, Math.max(0, c.s))) : g.path.heading(Math.min(g.path.len, Math.max(0, P.s)));
    const x = c ? c.x + ox : root.x, y = c ? c.y : root.y, z = c ? c.z + oz : root.z, sn = Math.sin(h), cs = Math.cos(h);
    return out.set(x + sn * o[0] + cs * o[1], y + o[2], z + cs * o[0] - sn * o[1]);
  };
  // camera keys run at a steady speed (a move is already going on a cut's first frame and still going on its last); a key
  // that ends in 'ease' starts a move that eases in and out
  const glide = (keys, f) => { const [a, b] = span(keys, f), k = b[0] > a[0] ? Math.min(1, Math.max(0, (f - a[0]) / (b[0] - a[0]))) : 0; return [a, b, a[a.length - 1] === 'ease' ? ease(k) : k]; };
  const A = new V(), B = new V(), C = new V(), D = new V(), up = new V(0, 1, 0), M = new M4();
  me.camera = (own) => {
    const f = Math.max(0, me.f), R = K.rig.reduce((a, r) => (f >= r.from ? r : a), K.rig[0]);
    if (!R.at) { if (me.f === R.from) own(1); return; }              // the game's own camera (the driver's seat), its field of view settled at the cut
    const place = (keys, out, tmp) => { const [a, b, k] = glide(keys, f); spot(a[1], a[2], out); if (k > 0) out.lerp(spot(b[1], b[2], tmp), k); return out; };
    place(R.at, A, B); place(R.look, C, D);
    g.camera.position.copy(A); g.camera.quaternion.setFromRotationMatrix(M.lookAt(A, C, up));
    const [a, b, k] = glide(R.fov, f); g.camera.fov = a[1] + (b[1] - a[1]) * k; g.camera.updateProjectionMatrix(); g.camera.updateMatrixWorld(true);
  };
  return me;
}
// what capture.mjs evaluates (capture-t2.patch): stage the shot, then let its frames set the clock (the `settle` frames
// count up to -1, the recorded ones from 0). In the streets the neon's own clock starts at the same second on every run. The
// extra stream(4): a film frame at 30 a second, or at twice the pace, stands for two to four of the game's own, each of
// which streams a piece of road
export const T2_PAGE = `async (g, s) => {
  const me = window.__t2 = (${t2})(g, s); await me.stage();
  const tick = window.__tick; let f = -(s.settle ?? 6), neon = 3;
  window.__tick = () => { const ms = me.tick(f++); neon += ms / 1000; if (g.city) g.fxClock = neon - (performance.now() + ms) / 1000; g.stream(4); return tick(ms); };
  return { road: g.path.label, s: Math.round(g.phys.s), patrol: me.units.length, heat: g.pur.on ? g.pur.heat : undefined, tag: !!g.tag };
}`;

const T2_HUD = '.hud, .tbar, .hud-assists, .toast, .toasts, [class*="toast"], .notices, .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt, .venue-park, .street-prompt, .pintro, .tag-hud, .tag-result';
const T2 = { page: T2_PAGE, size: '1080x1920', dpr: 2, promo: true, quality: 'ultra', cam: 'chase', hud: false, hide: T2_HUD, warm: 0, settle: 30 };
// the garage's own paints (src/game/cars.ts): Rossini Red, Coast Blue, Volt Violet, Track Yellow, and the Hypercar's Ice Blue
const T2_RED = 0xa80d10, T2_BLUE = 0x1d4f9c, T2_VIOLET = 0x6a3fcf, T2_YELLOW = 0xf5c518, T2_ICE = 0x9cc8ff, T2_WHITE = 0xf2f2ef;
// the OC Hypercar as a player earns it (owner mode off, Founders' Road done), as the promo's p10a sets it up; Ice Blue, so
// it isn't the silver car T1 stars
const T2_HYPER = { owner: false, car: 'oc-hyper', paint: T2_ICE, setup: { miles: 412, chase: 246, hyperEarned: true, car: 'oc-hyper' } };
// THE COUNT FRAME: ahead of your car, over the lane, looking back across its roof at who is behind you. The same frame in
// all five heats, on the clip's first frame and on its last: the only thing that changes is what is in it
const T2_COUNT = (n, from = 0) => ({ from, at: [[from, 'car', [9.2, 0, 2.6]], [from + n, 'car', [7.6, 0, 2.2]]], look: [[from, 'car', [-7, 0, 0.7]]], fov: [[from, 50]] });
// the steal's two set-ups (and its stand-in's): over your left shoulder on the way in; from the front once the touch lands
const T2_STEAL = { frames: 58, seed: 511, car: 'rossini-gt', paint: T2_RED, time: 'sunset', weather: 'clear', density: 'light' };
const T2_ARENA = { x: -5492, z: -8776, h: 0, lane: 1 };              // South State College Boulevard, southbound, 20 m on from the round's own start (copsRobbers.ts ARENA_START)
const T2_STEAL_T2 = {
  clear: [90, 150], lane: [[0, 1]], mph: [[0, 56], [29, 56], [30, 90]],
  takes: [{ from: 0, units: [{ back: [[0, -13.6], [29, -2.6]], lane: 2, dv: -11.4, until: 29 }] }],
  rig: [{ from: 0, at: [[0, 'car', [-7.6, 1.0, 2.2]], [29, 'car', [-6.4, 0.9, 1.9]]], look: [[0, 'car', [9, -0.9, 1.5]]], fov: [[0, 62]] },
    { from: 29, at: [[29, 'car', [11.5, -1.8, 2.7]], [58, 'car', [8.6, -0.6, 2.3]]], look: [[29, 'car', [-1, -1.85, 0.6]], [58, 'car', [-6, -0.4, 0.7]]], fov: [[29, 46], [58, 50]] }],
};
// Heat 5's marks, shared by the clean shot and its phone version
const T2_H5 = { road: 'I-5 South', at: 62600, heat: 5, kinds: ['patrol', 'suv', 'patrol', 'suv', 'patrol', 'suv', 'patrol'], light: true, boom: 84, clear: [320, 1100],
  lane: [[0, 2], [40, 2], [41, 1], [106, 1], [130, 2]], look: [[0, 0.42], [84, 0.42], [100, 0.6]], mph: [[0, 203], [84, 203], [113, 224]],
  cars: [{ cls: 'semi', mph: 90, color: T2_WHITE }, { cls: 'semi', mph: 88, color: 0x8a1c1c }, { cls: 'pickup', mph: 96, color: 0x365268 }, { cls: 'van', mph: 92, color: 0xf4f4f2 }],
  pace: [[0, 1], [69, 0.25], [84, 1], [99, 2], [113, 1]],
  do: [[40, 'cam', 'cockpit'], [55, 'cam', 'chase']],
  takes: [{ from: 0, units: [{ back: 24, lane: 1 }, { back: 24, lane: 3 }, { back: 30, lane: 2 }, { back: 26, lane: 0 }, { back: 26, lane: 4 }], cars: [{ ahead: 46, lane: 4, mph: 90 }, { ahead: 60, lane: 0, mph: 88 }, { ahead: 33, lane: 3, mph: 96 }, { ahead: 40, lane: 1, mph: 92 }] },
    { from: 26, units: [{ back: 10.5, lane: 1, dv: 4 }, { back: 9.2, lane: 3, dv: 6 }, { back: 22, lane: 2 }, { back: -105.7, lane: 0, order: 45 }, { back: -105.7, lane: 2, order: 45 }, { back: -107, lane: 3, order: 45 }, { back: -105.7, lane: 4, order: 45 }],
      cars: [{ ahead: 20, lane: 4, mph: 90 }, { ahead: -260, lane: 0, mph: 88 }, { ahead: 34, lane: 4, mph: 96 }, { ahead: 58, lane: 4, mph: 92 }] },
    { from: 55, units: [{ back: 24, lane: 1 }, { back: 27, lane: 3 }, { back: 34, lane: 2 }, 'keep', 'keep', 'keep', 'keep'] },
    { from: 84, units: [{ back: 27, lane: 1, order: 60 }, { back: 34, lane: 3, order: 60 }, { back: 40, lane: 2, order: 60 }, { back: 12, lane: 0, order: 45 }, { back: 12, lane: 2, order: 45 }, { back: 14, lane: 3, order: 45 }, { back: 12, lane: 4, order: 45 }] },
    { from: 158, units: Array.from({ length: 7 }, (_, i) => ({ back: 900 + 20 * i, lane: i % 5, order: 45 })) }],                              // (240 m back by now: past 260 the game's own chase drops a unit)
  rig: [T2_COUNT(26),
    { from: 26, at: [[26, 'car', [4.6, -2.0, 1.1]], [40, 'car', [3.7, -1.95, 1.0]]], look: [[26, 'car', [-3, -1.75, 0.75]]], fov: [[26, 58], [40, 54]] }, { from: 40 },
    { from: 55, at: [[55, 'car', [-11.5, 0, 8.6]], [62, 'car', [-10.2, 0, 7.6]]], look: [[55, 'car', [20, 0, 0.3]]], fov: [[55, 58]] },
    { from: 62, at: [[62, 'car', [-6.6, -2.3, 2.1]], [69, 'car', [-5.6, -2.1, 1.9]]], look: [[62, 'car', [9, -0.6, 0.6]]], fov: [[62, 62]] },
    { from: 69, at: [[69, 'car', [-1.4, 0, 21.5]], [84, 'car', [-1.0, 0, 19.5]]], look: [[69, 'car', [0.6, 0, 0]]], fov: [[69, 48]] },
    { from: 84, at: [[84, 'car', [9.2, 0, 2.6]], [113, 'car', [7.6, 0, 2.2], 'ease'], [199, 'car', [9.2, 0, 2.6]]], look: [[84, 'car', [-7, 0, 0.7]]], fov: [[84, 62, 'ease'], [92, 50]] }] };
export const T2_SHOTS = [
  // t2-steal, 58 frames: Cops & Robbers in the mode's own arena, southbound on State College Boulevard. The computer has the
  // bag (the gold beam stands over its car); you come up its left side at 56 mph to its 45 and touch it on frame 29: +$100,
  // the beam turns blue, its light bar wakes (the Robber's bar is dark in the game, the Cop's flashes) and you go.
  // NEEDS claude/cops-robbers-2026-12-21 (g.startTag, g.tag). Without it: t2-steal-b.
  { id: 't2-steal', ...T2, ...T2_STEAL, start: 'Anaheim: Platinum Triangle', t2: { ...T2_STEAL_T2, street: { mode: 'tag', holder: 1, ...T2_ARENA }, touch: 29 },
    note: 'the touch: gold turns blue, his lights wake, you run' },
  // t2-steal-b, 58 frames: the stand-in from today's build, on the same street, marks and cameras, so the cut does not
  // move: Pursuit on State College, past a patrol car with its bar lit, and it falls in behind you. The words change with it
  // (captions.json `fallback`). Capture it only if Cops & Robbers has not landed.
  { id: 't2-steal-b', ...T2, ...T2_STEAL, start: 'I-405 North', mode: 'pursuit', t2: { ...T2_STEAL_T2, street: { mode: 'pursuit', start: 'Anaheim: Platinum Triangle', ...T2_ARENA }, heat: 1, kinds: ['patrol'] },
    note: 'fallback for t2-steal: past a patrol car on State College, and it comes after you' },
  // t2-h1, 84 frames: HEAT 1, one patrol car. NEEDS NOTHING: capture it now. The 55 at sunrise, the Rossini GT at 73 mph.
  // 0: the count frame. 41: from over your roof, a longer lens back at his grille and his bar, never nearer than 6 m. 55:
  // the game's own bumper tap (a 4 m/s nudge that shoves you forward, not a crash), from above and behind him; then he swings
  // out beside you.
  { id: 't2-h1', ...T2, frames: 84, seed: 501, car: 'rossini-gt', paint: T2_RED, time: 'sunrise', weather: 'clear', density: 'moderate', start: 'CA-55 South', mode: 'pursuit',
    t2: { road: 'CA-55 South', at: 8050, heat: 1, kinds: ['patrol'], clear: [250, 160], lane: [[0, 2]], mph: [[0, 72], [57, 72], [84, 84]],
      cars: [{ cls: 'suv', mph: 60, color: 0xc2c6c8 }],
      takes: [{ from: 0, units: [{ back: 19, lane: 2, dv: 3, decide: 9 }], cars: [{ ahead: 62, lane: 1, mph: 60 }] },
        { from: 41, units: [{ back: 6.65, lane: 2, dv: 4, ram: 1.8, decide: 9 }], cars: [{ ahead: 46, lane: 1, mph: 60 }] }],
      do: [[56, 'lane', { unit: 0, to: 3 }]],
      rig: [T2_COUNT(41),
        { from: 41, at: [[41, 'car', [1.7, 0.75, 1.95]], [55, 'car', [1.35, 0.7, 1.8]]], look: [[41, 'u0', [0.6, 0, 1.05]]], fov: [[41, 36]] },
        { from: 55, at: [[55, 'u0', [-6.8, -2.2, 5.0]], [84, 'u0', [-6.4, -2.0, 3.6]]], look: [[55, 'car', [1.5, 0.3, 0.9]], [84, 'car', [3, 0.2, 1.0]]], fov: [[55, 58]] }] },
    note: 'one patrol car; the bumper tap' },
  // t2-h2, 84 frames: HEAT 2, three, and THE BOX-IN. The 405 by day, the Folata at 98 mph. 26: from in front, one patrol car
  // level with your left door, one on your bumper, and the big rig closing the right side. 41 to 69: quarter speed, the
  // camera in the slit between the rig and your flank (under the game's 0.9 m near miss, +250). 70 to 83: double speed, out.
  { id: 't2-h2', ...T2, frames: 84, seed: 502, car: 'rossini-brio', paint: T2_BLUE, time: 'day', weather: 'clear', density: 'moderate', start: 'I-405 South', mode: 'pursuit',
    t2: { road: 'I-405 South', at: 8700, heat: 2, kinds: ['patrol', 'patrol', 'patrol'], clear: [250, 420], lane: [[0, 2]], off: 0.66, mph: [[0, 97], [70, 97], [84, 108]],
      cars: [{ cls: 'semi', mph: 62, color: T2_WHITE }, { cls: 'truck', mph: 64, color: 0xe8e8e2 }],
      pace: [[0, 1], [41, 0.25], [70, 2]],
      takes: [{ from: 0, units: [{ back: 12, lane: 1 }, { back: 11, lane: 3 }, { back: 20, lane: 2 }], cars: [{ ahead: 40, lane: 4, mph: 62 }, { ahead: 26, lane: 0, mph: 64 }] },
        { from: 26, units: [{ back: 0.3, lane: 1, order: 98, off: 0.45 }, { back: 9.5, lane: 2 }, { back: 24, lane: 3 }], cars: [{ ahead: 10.04, lane: 3, mph: 62 }, { ahead: 34, lane: 0, mph: 64 }] },
        { from: 41, units: ['keep', { back: 21, lane: 2 }, { back: 30, lane: 3 }] }],
      rig: [T2_COUNT(26),
        { from: 26, at: [[26, 'car', [14.6, 1.7, 4.3]], [41, 'car', [13.0, 1.6, 3.8]]], look: [[26, 'car', [-2, 1.4, 0.4]]], fov: [[26, 58]] },
        { from: 41, at: [[41, 'car', [3.4, -1.42, 0.95]], [70, 'car', [3.0, -1.4, 0.85]]], look: [[41, 'car', [-4, -1.36, 0.7]]], fov: [[41, 58], [70, 52]] },
        { from: 70, at: [[70, 'car', [-6.8, 0.2, 1.5]], [84, 'car', [-7.4, 0, 1.7]]], look: [[70, 'car', [8, 0, 1.0]]], fov: [[70, 70], [84, 76]] }] },
    note: 'three patrol cars; the box-in; the near miss, slow then fast' },
  // t2-h3, 113 frames: HEAT 3, three (two of them the heavy SUVs), and THE SPIKES. The 91 at sunset, running away from the
  // sun, so the gold shows on a darker sky; the Vela E at 128 mph. 26: a strip across your lane and its neighbours, the gold
  // Clear Path token over the one clear lane; you slide over. 41: the token is taken as the camera cuts to the strip itself:
  // you go through the gap past the lens. 55: the power goes on from the driver's seat (the game's own wave). 70: from above,
  // the cars ahead move over; double speed from 84.
  { id: 't2-h3', ...T2, frames: 113, seed: 503, car: 'vela-e', paint: T2_VIOLET, time: 'sunset', weather: 'clear', density: 'moderate', start: 'CA-91 East', mode: 'pursuit',
    t2: { road: 'CA-91 East', at: 19320, heat: 3, kinds: ['suv', 'suv', 'patrol'], clear: [250, 700], lane: [[0, 3], [2, 3], [3, 2]], look: [[0, 0.5], [50, 0.5], [70, 0.7]], mph: [[0, 127], [55, 127], [84, 138]],
      cars: [{ cls: 'sedan', mph: 84, color: 0x9f4740 }, { cls: 'suv', mph: 82, color: 0xe0dac7 }, { cls: 'pickup', mph: 82, color: 0x365268 }, { cls: 'suv', mph: 84, color: 0x1e2531 }],
      pace: [[0, 1], [84, 2]],
      do: [[8, 'token', { kind: 'clear', ahead: 65.9, lane: 2 }], [8, 'strip', { ahead: 77, lanes: [3, 1, 4] }], [55, 'cam', 'cockpit'], [55, 'use'], [70, 'cam', 'chase']],
      takes: [{ from: 0, units: [{ back: 12, lane: 2 }, { back: 11, lane: 4 }, { back: 20, lane: 3 }], cars: [{ ahead: 30, lane: 1, mph: 84 }, { ahead: 18, lane: 0, mph: 82 }, { ahead: 300, lane: 0, mph: 82 }, { ahead: 330, lane: 1, mph: 84 }] },
        { from: 26, units: [{ back: 26, lane: 1 }, { back: 30, lane: 3 }, { back: 36, lane: 2 }], cars: [{ ahead: 14, lane: 0, mph: 84 }, { ahead: 36, lane: 0, mph: 82 }, { ahead: 300, lane: 0, mph: 82 }, { ahead: 330, lane: 1, mph: 84 }] },
        { from: 55, units: [{ back: 22, lane: 1 }, { back: 27, lane: 3 }, { back: 34, lane: 2 }], cars: [{ ahead: 62, lane: 2, mph: 84 }, { ahead: 98, lane: 2, mph: 82 }, { ahead: 104, lane: 3, mph: 82 }, { ahead: 136, lane: 2, mph: 84 }] }],
      rig: [T2_COUNT(26),
        { from: 26, at: [[26, 'car', [-7.8, 1.5, 2.3]], [41, 'car', [-6.8, 1.2, 2.0]]], look: [[26, 'car', [9, -0.3, 1.5]]], fov: [[26, 62]] },
        { from: 41, at: [[41, 'k', [4.2, 0.9, 0.55]], [55, 'k', [4.0, 0.8, 0.6]]], look: [[41, 'car', [0, 0, 0.7]]], fov: [[41, 56], [55, 64]] }, { from: 55 },
        { from: 70, at: [[70, 'car', [-8.0, 0, 3.4], 'ease'], [90, 'car', [-9.4, 0, 5.8], 'ease'], [113, 'car', [-8.6, 0, 4.8]]], look: [[70, 'car', [9.5, 0, 0.2]]], fov: [[70, 64]] }] },
    note: 'three units; the spike strip, the pickup, the power, the road opening' },
  // t2-h4, 85 frames: HEAT 4, four behind and an armoured truck in front, and THE SEARCHLIGHT. The 57 at night in the rain, the
  // Tempesta at 152 mph. 12: from the helicopter's own place, 34 m up, its light on you and four bars closing. 26: the seat,
  // the truck's lights ahead in your lane, at 45 mph. 41: from above and behind. 56: from in front of the truck, looking back
  // past it: you burst out from behind it (59 to 66 at quarter speed) and go by the lens.
  { id: 't2-h4', ...T2, frames: 85, seed: 504, car: 'rossini-corsa', paint: T2_YELLOW, time: 'night', weather: 'rain', density: 'moderate', start: 'CA-57 North', mode: 'pursuit',
    t2: { road: 'CA-57 South', at: 10420, heat: 4, kinds: ['patrol', 'suv', 'suv', 'patrol', 'truck'], light: true, clear: [300, 700], lane: [[0, 2], [34, 2], [35, 1]], look: [[0, 0.6], [33, 0.6], [34, 0.4], [80, 0.5]], mph: [[0, 152]],
      cars: [{ cls: 'sedan', mph: 92, color: 0x9f4740 }, { cls: 'suv', mph: 90, color: 0xe0dac7 }, { cls: 'van', mph: 88, color: 0xf4f4f2 }],
      pace: [[0, 1], [59, 0.25], [67, 1]],
      do: [[26, 'cam', 'cockpit'], [41, 'cam', 'chase']],
      takes: [{ from: 0, units: [{ back: 24, lane: 1 }, { back: 24, lane: 3 }, { back: 30, lane: 2 }, { back: 26, lane: 0 }], cars: [{ ahead: 14, lane: 0, mph: 92 }, { ahead: 26, lane: 3, mph: 90 }, { ahead: 60, lane: 0, mph: 88 }] },
        { from: 12, units: [{ back: 12, lane: 1 }, { back: 13, lane: 3 }, { back: 19, lane: 2 }, { back: 21, lane: 0 }], cars: [{ ahead: 10, lane: 0, mph: 92 }, { ahead: 18, lane: 3, mph: 90 }, { ahead: 60, lane: 0, mph: 88 }] },
        { from: 26, units: [{ back: 20, lane: 1 }, { back: 24, lane: 3 }, { back: 30, lane: 0 }, { back: 34, lane: 2 }, { back: -63.9, lane: 2, order: 45 }], cars: [{ ahead: 16, lane: 3, mph: 92 }, { ahead: 30, lane: 0, mph: 90 }, { ahead: 44, lane: 3, mph: 88 }] },
        { from: 56, units: ['keep', 'keep', 'keep', 'keep', 'keep'], cars: [{ ahead: -250, lane: 3, mph: 92 }, { ahead: 12, lane: 0, mph: 90 }, { ahead: 60, lane: 3, mph: 88 }] }],
      rig: [T2_COUNT(26),
        { from: 12, at: [[12, 'car', [-13, 1.5, 34]], [26, 'car', [-11, -1.5, 32]]], look: [[12, 'car', [-3.5, 0, 0]]], fov: [[12, 48]] }, { from: 26 },
        { from: 41, at: [[41, 'car', [-8.2, 0.9, 3.9]], [56, 'car', [-6.6, 0.8, 3.0]]], look: [[41, 'car', [12, -0.3, 0.2]]], fov: [[41, 58]] },
        { from: 56, at: [[56, 'u4', [10.8, 1.25, 1.15]]], look: [[56, 'u4', [-9, 1.6, 1.3]], [66, 'car', [0, 0, 0.9], 'ease'], [70, 'car', [0, 0, 0.8]]], fov: [[56, 52], [66, 56], [74, 62]] }] },
    note: 'four behind in the rain; the searchlight; the armoured truck' },
  // t2-h5, 200 frames: HEAT 5, and THE JETS. The 5 at sunset, the OC Hypercar at 203 mph on the straightest, widest stretch in
  // the map. Frame 0 is the clip's first frame and its thumbnail: five light bars in one row behind you. 26 and 40 are also the
  // clip's cuts 2 and 3. 26: flanked. 40: the seat, a wall of lights ahead. 55: from above, four units across five lanes, one
  // gap. 62: the gap, right there. 69 to 83: straight down at quarter speed, you between two of them. 84: the boom, on the
  // count frame: the jets come over from behind them, the police drop back (double speed 99 to 112), and the picture holds with
  // nobody behind you, under the end card, easing back to frame 0's own framing by frame 199.
  { id: 't2-h5', ...T2, ...T2_HYPER, frames: 200, seed: 505, time: 'sunset', weather: 'clear', density: 'moderate', start: 'I-5 South', mode: 'pursuit', t2: T2_H5,
    note: 'everything behind you at 203 mph; the gap; the stillness; the jets; nobody' },
  // t2-h5-hud, 15 frames kept (40 to 54) of the same drive, as a player sees it: the phone's HUD and its steering and pedals,
  // for the phone-shaped inset in cut 26. `touch` is capture-t2.patch's (the game's own "On-screen pedals" setting). Frames
  // before 34 are simulated and not drawn. Run it with --at=40,...,54 (the line at the top of this file).
  { id: 't2-h5-hud', ...T2, ...T2_HYPER, frames: 55, seed: 505, time: 'sunset', weather: 'clear', density: 'moderate', start: 'I-5 South', mode: 'pursuit', hud: true, touch: true, hideUi: '.toast, .toasts, [class*="toast"], .notices, .touch-hint', t2: { ...T2_H5, drawFrom: 34 },
    note: "the seat with the game's own HUD and touch controls: the inset" },
];
if (typeof PROMO_SHOTS !== 'undefined') PROMO_SHOTS.push(...T2_SHOTS);   // (capture.mjs reads PROMO_SHOTS)
