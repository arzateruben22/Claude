// The camera on rails, for tools/trailer/capture.mjs (T1 "After Dark", control/trailers-2026-12-21/t1-after-dark/PLAN.md,
// "The one tool change"). Copy to tools/trailer/rig.mjs beside drift.mjs and apply capture-rig.patch. Same pattern as
// DRIFT_SRC: a function's source, run in the page, with the game's own object in hand. No game code changes: it calls
// what the tests and the earlier trailers already call (placeCar, setPaused, stream, prebuild, autopilot, the wake and
// door hooks) and it places the game's own camera after the game has placed it (as `film` does for Pursuit), but in
// updateCamera, not draw, so the sky, the rain round the lens, the sun's glow and the wet road's mirror all follow the
// rail. Every field is optional; a shot without `rig` is captured exactly as before.
//
//   at     where the car is on the first recorded frame: { city: [x, z, heading], s?, lane?, d?, v, expect? } on Anaheim's
//          streets (metres; heading 0 south, PI/2 east), or { road: 'CA-73 North', s, lane, v } on a freeway. It stands
//          there while the picture settles, then starts from there at v (m/s) as recording starts. expect: [x, z] is where
//          that mark is on the build the shot was planned on: if the car lands more than 0.5 m from it (a street that
//          gained a lane moves every lane's centre) the shot stops before a frame is rendered, and says by how much.
//   rig    { on: 'car' | 'city', keys: [{ f, at: [a, b, c], look: [a, b, c], fov }, ...] }. on 'car': metres to the
//          car's right, up from the road under it, ahead of its centre (the car's own frame, so it holds on a grade).
//          on 'city': x east, height over the street, z south. Straight, steady lines between the keys: a move is
//          already running on the first frame and still running on the last. fov is the frame's own vertical field of
//          view: with a `clip` the render's is worked out from it. For a lens inside the cabin (shot 9, with cam
//          'cockpit' so the game draws its cabin and not the outside stand-ins): hide: ['arms'] takes the driver's arms
//          off (the game draws them for the driver's own eye; from anywhere else they are sleeves with no body);
//          hide: ['plaque'] takes the Founder Edition's sill plaque and its plinth off the driver's door card (it reads
//          "No. 0000 · TEST" until the store gives numbers: src/game/founder.ts); dry: metres keeps the rain's streaks
//          out of that radius round the car's centre (Environment.rainShelter, the hook the walking scenes use).
//   drive  { stand: true } holds the car; { brake: [[f, 0..1], ...] } presses the brake from frame f on (no throttle after
//          the first press, and a car that has stopped stands); else the game's autopilot at the shot's cruise (at.v).
//   lamps  [[f, 0..1], ...]: the headlight beams' and their pool's level, times what the game gives them.
//   door   [[f, 0..1], ...]: the driver's door (Game.doorPose, the doors branch), eased between the keys.
//   tiles  [x, z]: the point the city's 5 x 5 window of 160 m tiles is kept round for the whole shot. The game keeps it round
//          the car (District.stream): with the lens elsewhere the street would end too near it, and a car crossing a tile
//          line would bring a new column of buildings in mid-shot. Pinned, nothing loads or changes detail while recording.
//   sky    { from: ISO date, step: seconds a frame }: the game's own Live sky (Environment.targetFor) at that moment.
//   clock  seconds: where the neon's own clock (holograms, flicker, search beams: Game.fxClock) stands on frame 0. Without
//          it the clock is the page's own time, different on every run.
//   ghosts false: the sun's glow without the lens-flare rings.
export const RIG_SRC = `(g, s) => {
  const V = g.camera.position.constructor, M = new g.camera.matrix.constructor(), UP = new V(0, 1, 0);
  const fr = () => Math.max(0, g.__frame ?? 0), mix = (a, b, k) => a + (b - a) * k;
  const seg = (keys, f, get) => { let i = 0; while (i < keys.length - 2 && f >= get(keys[i + 1])) i++; const a = keys[i], b = keys[Math.min(i + 1, keys.length - 1)], d = get(b) - get(a); return [a, b, d > 0 ? Math.min(1, Math.max(0, (f - get(a)) / d)) : 0]; };
  const level = (list, f, ease) => { const [a, b, k0] = seg(list, f, (q) => q[0]), k = ease ? k0 * k0 * (3 - 2 * k0) : k0; return mix(a[1], b[1], k); };
  const last = (list, f) => { let v = 0; for (const [at, x] of list) if (f >= at) v = x; return v; };
  const A = s.at, D = s.drive ?? {}, cruise = s.cruise ?? A?.v ?? 0;
  const where = () => { const q = A.city ? g.city.graph.locate(A.city[0], A.city[1], A.city[2]) : { path: g.findMain(A.road), s: A.s, d: 0 }; return { path: q.path, s: A.s ?? q.s, lane: A.lane ?? q.path.laneOf(q.d) }; };
  const put = (v) => { const w = where(); g.placeCar(w.path, w.s, w.lane, v); g.apLane = w.lane; if (A.d != null) { g.phys.placeAt(w.path, w.s, A.d, v); g.car.teleport(g.phys, true); } return w; };
  let going = false, braked = false, stopped = false;
  // parts taken out of the picture for a lens inside the cabin. The arms: off, and kept off (the doors branch shows them
  // again every frame, PlayerCar.setCabinHidden). The plaque: found by where it is in the cabin's own frame with the door
  // shut (its face is 4 points of the mesh 'plaque', its plinth 900 points of the merged 'carbon': 904 in all on the
  // Founder Edition, 0 on the earned car, measured on main and on the doors branch), so it is found whether it is part
  // of the fixed cabin or of the door card; those points are moved 50 m down. The count goes into the capture's log.
  const hide = (list) => {
    const out = {}, car = g.car;
    if (list.includes('arms') && car.arms) { const off = () => { car.arms.group.visible = false; }; off(); if (car.setCabinHidden) { const own = car.setCabinHidden.bind(car); car.setCabinHidden = (h) => { own(h); off(); }; } out.arms = true; }
    if (list.includes('plaque')) {
      const ref = car.interior?.group ?? car.root; car.root.updateMatrixWorld(true);
      const inv = new M.constructor().copy(ref.matrixWorld).invert(), q = new V(); out.plaque = 0;
      car.root.traverse((o) => { if (!o.isMesh || (o.name !== 'plaque' && o.name !== 'carbon')) return; const P = o.geometry.attributes.position; let n = 0;
        for (let i = 0; i < P.count; i++) { q.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld).applyMatrix4(inv); if (Math.abs(q.x + 0.4645) < 0.006 && Math.abs(q.y - 0.792) < 0.0245 && Math.abs(q.z - 0.06) < 0.078) { P.setY(i, P.getY(i) - 50); n++; } }
        if (n) { P.needsUpdate = true; out.plaque += n; } });
    }
    return out;
  };
  const rig = {
    async place() {
      if (A) {
        g.setPaused(true);
        if (s.tiles && g.city) { const own = g.city.stream.bind(g.city); g.city.stream = (x, z, budget) => own(s.tiles[0], s.tiles[1], budget); }
        const w = put(0); g.traffic.cars.length = 0;
        if (g.city) g.stream(300); else { await g.prebuild('', 0, 1); g.ev.loading(false); }
        rig.spot = { tiles: g.city ? g.city.active?.size : undefined, road: w.path.label, s: +w.s.toFixed(1), lane: w.lane, x: +g.phys.x.toFixed(1), z: +g.phys.z.toFixed(1), heading: +g.phys.psi.toFixed(3) };
        if (A.expect) { const off = Math.hypot(g.phys.x - A.expect[0], g.phys.z - A.expect[1]); rig.spot.off = +off.toFixed(2); if (off > 0.5) throw new Error('rig: the mark has moved ' + off.toFixed(2) + ' m (car at ' + rig.spot.x + ', ' + rig.spot.z + ', planned ' + A.expect.join(', ') + '): take the marks again (PLAN.md, "If the streets change")'); }
      }
      if (s.rig?.hide) rig.spot = { ...(rig.spot ?? {}), hid: hide(s.rig.hide) };
      if (s.rig?.dry && g.env) g.env.rainShelter = (x, z) => Math.hypot(x - g.phys.x, z - g.phys.z) < s.rig.dry;
      // the car's soft contact shadow is a plane 12 mm over the road; the occlusion pass drew it as a solid sheet, a dark
      // line round the car on every wet street. The pass leaves out what says noAO (Game.ts, ao.overrideVisibility).
      g.car.root.traverse((o) => { if (o.name === 'contact-shadow') o.userData.noAO = true; });
      if (s.ghosts === false) for (const e of g.env.flareEls) if (e.d > 0) e.mesh.visible = false;
      if (s.lamps) { const set = g.car.setHeadlights.bind(g.car); g.car.setHeadlights = (on, dark) => set(on * level(s.lamps, fr()), dark); }
      if (s.sky) rig.frame(0);
      if (s.rig) { const own = g.updateCamera.bind(g); g.updateCamera = (dt) => { own(dt); rig.lens(fr()); }; }
      return rig.spot;
    },
    // after a warm-up drive (the city's own traffic filling in): back on the mark, the road round it clear
    mark() { if (A) { put(0); g.traffic.clearAround?.(g.phys.x, g.phys.z); if (g.city) g.stream(300); } },
    // the controls, once a frame (capture.mjs calls it from its input.update): true when the rig drove
    steer(c) {
      if (!A) return false;
      if (!going || D.stand) { c.throttle = 0; c.steer = 0; c.handbrake = false; c.brake = D.stand === 'lit' ? 1 : 0; g.phys.park(); return true; }
      g.autopilot(c, cruise); c.handbrake = false;
      if (D.brake) {
        const b = last(D.brake, fr()); if (b > 0) braked = true;
        if (braked) { c.throttle = 0; c.brake = b; if (stopped || g.phys.vx < 0.3) { stopped = true; g.phys.park(); c.brake = c.steer = 0; } }
      }
      return true;
    },
    // recording starts: the car on its mark at its speed, the road round it clear
    go() { going = true; if (A && !D.stand) { g.traffic.clearAround?.(g.phys.x, g.phys.z); put(A.v ?? 0); } },
    // before each recorded frame
    frame(f) {
      if (s.clock != null) g.fxClock = s.clock + f / 30 - (performance.now() + 1000 / 30) / 1000;
      if (s.door) g.doorPose = level(s.door, f, true);
      if (s.sky) { const E = g.env; E.time = 'live'; E.tgt = E.targetFor(new Date(Date.parse(s.sky.from) + f * (s.sky.step ?? 0) * 1000)); E.cur = { ...E.tgt, haze: E.tgt.haze.clone() }; E.liveT = 1e9; E.apply(); if (f % 10 === 0) { E.envDirty = true; E.flushEnv(); } }
    },
    lens(f) {
      const [a, b, k] = seg(s.rig.keys, f, (q) => q.f), at = a.at.map((v, i) => mix(v, b.at[i], k)), look = a.look.map((v, i) => mix(v, b.look[i], k)), fov = mix(a.fov, b.fov ?? a.fov, k);
      const world = (p) => s.rig.on === 'car' ? new V(p[0], p[1], -p[2]).applyMatrix4(g.car.root.matrixWorld) : new V(p[0], p[1], p[2]).applyMatrix4(g.city.group.matrix);
      const eye = world(at), aim = world(look), cam = g.camera, full = s.clip ? s.renderH / s.clip[3] : 1;
      cam.position.copy(eye); cam.quaternion.setFromRotationMatrix(M.lookAt(eye, aim, UP));
      cam.fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * full) * 180 / Math.PI;
      cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      g.__rigged = { f, eye: at.map((v) => +v.toFixed(2)), fov: +fov.toFixed(1), mph: Math.round(Math.abs(g.phys.vx) * 2.237), x: +g.phys.x.toFixed(1), z: +g.phys.z.toFixed(1) };
    },
  };
  return rig;
}`;
