// The trailer's eight shots (control/trailer/TRAILER_PLAN.md is the human-readable copy; this file is what the capture
// script runs). Everything a shot needs to come out the same every time: a seed for Math.random, the settings
// written to localStorage before the page loads, the owner-mode car, how many seconds of driving to fast-forward
// before the first frame (the warm-up, at the game's own fixed step), the camera, and the frames to record.
// Times are game seconds; the cut is at 30 fps. BEAT = 60/124 s.
export const BEAT = 60 / 124, BAR = 4 * BEAT;
const HEX = { rossiniRed: 0xa80d10, electricBlue: 0x2a6fdc, trackYellow: 0xf5c518, glacier: null, coastBlue: 0x1d4f9c };
export const SHOTS = [
  { id: 's1-drone', bars: 2, seed: 101, car: 'oc-hyper', time: 'day', weather: 'clear', density: 'moderate', quality: 'ultra',
    start: 'I-405 North', warm: 20, settle: 51, cam: 'cinematic', cine: 3, hud: false, note: 'drone, high behind, pulling in (cinematic shot 3)' },
  { id: 's2-reveal', bars: 2, seed: 102, car: 'oc-hyper', time: 'day', quality: 'ultra', reveal: true, revealFrom: 1.6,
    hud: false, note: 'the Founder reveal stage: dark turntable, LED wake, light sweep' },
  { id: 's3-cockpit', bars: 1.5, seed: 103, car: 'rossini-gt', paint: HEX.rossiniRed, time: 'day', weather: 'clear', density: 'moderate', quality: 'ultra',
    start: 'I-405 North', warm: 25, cruise: 45, cam: 'cockpit', hud: false, note: "driver's seat at ~100 mph, auto-drive" },
  { id: 's4-chase', bars: 1.5, seed: 104, car: 'vela-e', paint: HEX.electricBlue, time: 'day', weather: 'clear', density: 'heavy', quality: 'ultra',
    start: 'I-405 North', warm: 25, settle: 51, cruise: 40, cam: 'chase', hud: true, note: 'chase cam threading traffic, HUD on' },
  { id: 's5-drift', bars: 1.5, seed: 105, car: 'rossini-corsa', paint: HEX.trackYellow, time: 'sunset', handling: 1, weather: 'clear', density: 'light', quality: 'ultra',
    start: 'I-405 North', warm: 12, cruise: 30, cam: 'cinematic', cine: 0, drift: { seed: 305, warm: 16, lane: 'near', dir: 1, cruise: 32, at: 0.4, steer: 0.5, flick: 0.28, thrFlick: 0, hold: 1.6, angle: 18, counter: 0.2, k: 15, thr: 0.95, lift: 12 }, hud: false,
    note: 'the hero rear three-quarter from the open side (cinematic shot 0; shot 2 sat on the wall side and the wall filled the frame); the searched drift (drift-search.mjs, 2026-11-25): from the left lane a 35 deg slide out across the open lanes, a flick back the other way, caught at 67 mph; never nearer a wall than the 4.7 m it starts at, no contact' },
  { id: 's6-night', bars: 2, seed: 106, car: 'rossini-gt', paint: HEX.rossiniRed, time: 'night', weather: 'clear', density: 'heavy', quality: 'ultra',
    start: 'I-405 North', warm: 30, cruise: 31, cam: 'cinematic', cine: 0, hud: false, note: 'the hero rear three-quarter, red tail lights in night traffic (cinematic shot 0)' },
  { id: 's7-retro-ultra', bars: 1, seed: 107, car: 'rossini-brio', paint: HEX.coastBlue, time: 'day', weather: 'clear', density: 'none', settle: 51, quality: 'ultra',
    start: 'I-405 North', warm: 20, cruise: 31, cam: 'chase', hud: false, twin: { quality: 'low', style: 'retro' },
    note: 'same seed and drive twice, Retro Low and Ultra, wiped across the frame in the cut' },
  { id: 's8-menu', bars: 1, seed: 108, car: 'oc-hyper', time: 'night', weather: 'clear', density: 'moderate', quality: 'ultra',
    menu: true, warm: 6, cine: 0, hud: true, note: 'the main menu over its attract drive, as a player first sees it' },
];

// The trailer update (2026-12-07; owner-refs/briefs/trailer-update-2026-12-06.md, control/trailer-update-2026-12-07/):
// the owner's own 25 s cut re-shot on the current build, every cut on a measured beat of his music. `frames` is what
// is recorded (the cut takes the frames its README lists); `wake` holds the OC Hypercar's LED wake (PlayerCar.wakeHold)
// at `at` seconds into the sweep on the first recorded frame, then runs it at 1/30 s a frame.
const PAINT = { electricBlue: 0x2a6fdc, trackYellow: 0xf5c518, roventeCrimson: 0x9c0c1a };
export const UPDATE = [
  { id: 'u1-405', frames: 60, seed: 101, car: 'oc-hyper', time: 'day', weather: 'clear', density: 'moderate', quality: 'ultra',
    start: 'I-405 North', warm: 20, settle: 51, cam: 'cinematic', cine: 3, hud: false, note: 'the Real 405: the drone, high behind, pulling in (cinematic shot 3), as the 11-25 S1 the owner cut' },
  { id: 'u2-stage', frames: 105, seed: 102, car: 'oc-hyper', time: 'day', quality: 'ultra', reveal: true, revealFrom: 1.6, revealTo: 6.2,
    hud: false, note: "today's Founder reveal stage: the turn, the light sweep, the push-in to its hero angle" },
  { id: 'u3-seat', frames: 75, seed: 103, car: 'oc-hyper', time: 'day', weather: 'clear', density: 'moderate', quality: 'ultra',
    start: 'I-405 North', warm: 25, settle: 51, cruise: 45, cam: 'cockpit', hud: false, note: "the OC Hypercar from the driver's seat at ~100 mph: the blocky hands, the wheel, the cluster, the hood" },
  { id: 'u4-chase', frames: 60, seed: 104, car: 'vela-e', paint: PAINT.electricBlue, time: 'day', weather: 'clear', density: 'heavy', quality: 'ultra',
    start: 'I-405 North', warm: 25, settle: 51, cruise: 40, cam: 'chase', hud: true, note: 'the Vela E, Electric Blue, chase cam in heavy traffic, HUD on' },
  { id: 'u5-drift', frames: 87, seed: 305, car: 'rossini-corsa', paint: PAINT.trackYellow, time: 'sunrise', handling: 1, weather: 'clear', density: 'light', quality: 'ultra',
    start: 'I-405 North', warm: 12, cruise: 30, cam: 'cinematic', cine: 0, drift: { seed: 305, warm: 16, lane: 'near', dir: 1, cruise: 32, at: 0.4, steer: 0.5, flick: 0.28, thrFlick: 0, hold: 1.6, angle: 18, counter: 0.2, k: 15, thr: 0.95, lift: 12 }, hud: false,
    note: "the Tempesta's searched drift (drift-search.mjs --shot=u5-drift); at sunrise, the sun behind the camera (no lens-flare ghost in frame); the cut takes 60 of its frames" },
  { id: 'u6-rovente', frames: 60, seed: 106, car: 'rossini-scarlatta', paint: PAINT.roventeCrimson, time: 'night', weather: 'clear', density: 'heavy', quality: 'ultra',
    start: 'I-405 North', warm: 30, settle: 51, cruise: 31, cam: 'cinematic', cine: 0, hud: false, note: 'the Rovente, Rovente Crimson, at night: the hero rear three-quarter, its tail and rear grille' },
  { id: 'u7-tail', frames: 60, seed: 107, car: 'oc-hyper', time: 'night', weather: 'clear', density: 'light', quality: 'ultra',
    start: 'I-405 North', warm: 30, settle: 51, cruise: 28, cam: 'cinematic', cine: 2, wake: { at: 0.88 }, hud: false,
    size: '3840x2160', clip: [400, 540, 1920, 1080],
    note: "the OC Hypercar's tail at night, the low rear three-quarter (cinematic shot 2) rendered at 3840x2160 and its 1920x1080 window round the tail kept (twice the lens, as close as the owner's tail shot; at 1080p the car filled under half the frame): its LED wake held so the red tail bar lights on the shot's first frames (the music's big hit)" },
];

// The v60 trailer (2026-12-14; owner "an updated cinematic trailer ... working with everything you have";
// control/trailer-v60-2026-12-14/): what is new since the 12-07 cut, in the same 2 s slots on the same music.
// `mode: 'pursuit'` starts a Pursuit run (its difficulty by `diff`); `back` holds the game's own look-back view;
// `onfoot` boots straight to a venue's door (?venue=) and walks the game's own walk hooks, STEPS sim steps a frame.
const V60 = { rossiniRed: 0xa80d10, trackYellow: 0xf5c518 };
export const V60_SHOTS = [
  { id: 'v1-harbor', frames: 60, seed: 201, car: 'rossini-gt', paint: V60.rossiniRed, time: 'day', weather: 'clear', density: 'moderate', quality: 'ultra',
    start: 'Anaheim: Harbor Blvd', warm: 6, settle: 51, cruise: 17, cam: 'cinematic', cine: 0, hud: false, note: 'Anaheim streets: the Rossini GT on Harbor Blvd under the palms, the hero rear three-quarter' },
  { id: 'v2-seat', frames: 60, seed: 201, car: 'oc-hyper', time: 'sunset', weather: 'clear', density: 'moderate', quality: 'ultra',
    start: 'Anaheim: Harbor Blvd', warm: 6, settle: 51, cruise: 17, cam: 'cockpit', hud: false, note: "the driver's seat on a city street at sunset" },
  { id: 'v3-pursuit', frames: 60, seed: 203, car: 'rossini-corsa', paint: V60.trackYellow, time: 'night', weather: 'clear', density: 'light', quality: 'ultra',
    start: 'I-405 North', mode: 'pursuit', warm: 22, settle: 51, cruise: 42, cam: 'chase', back: true, hud: false, note: 'Pursuit at night: the look-back view, the patrol cars on your tail' },
  { id: 'v3b-pursuit', frames: 60, seed: 203, car: 'rossini-corsa', paint: V60.trackYellow, time: 'night', weather: 'clear', density: 'light', quality: 'ultra',
    start: 'I-405 North', mode: 'pursuit', warm: 36.3, settle: 51, cruise: 42, cam: 'cinematic', cine: 0, hud: true, note: 'Pursuit at night, the hero rear three-quarter, HUD on (the heat, the rear view): a patrol car dropping back alongside' },
  { id: 'v4-vv', frames: 60, seed: 204, quality: 'ultra', onfoot: { venue: 'stoppage', pose: 'door', stick: 0.75 }, hud: false,
    note: "on foot: in through the front door of Vega & Vinnie's on a Saturday night" },
  { id: 'v3c-pursuit', frames: 60, seed: 203, car: 'rossini-corsa', paint: V60.trackYellow, time: 'night', weather: 'clear', density: 'light', quality: 'ultra',
    start: 'I-405 North', mode: 'pursuit', warm: 23.2, settle: 51, cruise: 42, cam: 'chase', hud: false,
    film: { mode: 'profile', side: -9, fwd: 3, y: 1.0, fov: 42 },
    note: 'Pursuit at night, a film camera tracking side-on: the patrol car and its light bar on the Folata\'s tail' },
  { id: 'v5b-diamond', frames: 60, seed: 205, quality: 'ultra', hud: false,
    onfoot: { venue: 'lot57', clock: ['sat', 21], at: [-5099.3, -8361.5], look: [207, -2], world: 40, pre: 60, stick: 0.4 },
    note: 'on foot in the Diamond Boulevard yard, Saturday 9 PM: walking up to a full table' },
  { id: 'v5-diamond', frames: 60, seed: 205, quality: 'ultra', onfoot: { venue: 'lot57', clock: ['sat', 20], stick: 0.75 }, hud: false,
    note: 'on foot at Diamond Boulevard' },
];

// The promo trailer (2026-12-16; owner: "Provide me the latest trailer ... I'm gonna start promoting it on my clipping
// channel", "Introduce all our new features and revisions", "And show the the futuristic Anaheim too";
// control/trailer-promo-2026-12-16/PLAN.md). Vertical first: 1080x1920 rendered at a phone's CSS size, 540x960 at
// `dpr` 2, so the game lays out its own phone UI and Ultra draws at its own pixel-ratio cap (2): nothing is upscaled.
// `promo` adds a per-frame trace to capture.json (the road, the streets, the heat and patrol cars, the prompt). Part A
// is shot here; part B (the futuristic Anaheim, the lot, on foot) once that build lands. `hide` is the HUD list the
// shot hides (the venue and street prompts too, unless the shot is about one).
const PROMO = { rossiniRed: 0xa80d10, trackYellow: 0xf5c518, electricBlue: 0x2a6fdc, coastBlue: 0x1d4f9c, platinum: 0xe6e8ea };
const VERT = { size: '1080x1920', dpr: 2, promo: true, quality: 'ultra' };
const HUD_OFF = '.hud, .tbar, .hud-assists, .toast, .toasts, [class*="toast"], .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt, .venue-park';
export const PROMO_SHOTS = [
  { id: 'p2-405', ...VERT, frames: 75, seed: 402, car: 'rossini-gt', paint: PROMO.rossiniRed, time: 'day', weather: 'clear', density: 'moderate',
    start: 'I-405 North', warm: 20, settle: 51, cruise: 31, cam: 'cinematic', cine: 3, hud: false, hide: HUD_OFF,
    note: 'the Real 405 by day: the Rossini GT (Rossini Red) from the drone, high behind (cinematic shot 3), in portrait (a sunset take had the sun ahead and its lens-flare rings in frame)' },
  { id: 'p3-exit', ...VERT, frames: 330, seed: 403, car: 'vela-e', paint: PROMO.electricBlue, time: 'day', weather: 'clear', density: 'moderate',
    start: 'I-5 South', place: { ramp: 209, before: 560, lane: -1, v: 27 }, warm: 1, settle: 51, cruise: 27, cam: 'chase', hud: false,
    hide: '.hud, .tbar, .hud-assists, .tbar-hint, .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt:not(.street-prompt), .venue-park',
    tap: { at: 33, sel: '.street-prompt.exit' },
    note: "the freeway's Anaheim exit prompt (I-5 South, ramp 209, the suite's street-prompt exit), chase cam, the rest of the HUD off: the prompt, a tap on it (its own click), the route's toast, the Vela E taking the exit onto the streets" },
  { id: 'p9-pursuit', ...VERT, frames: 105, seed: 409, car: 'rossini-corsa', paint: PROMO.trackYellow, time: 'night', weather: 'clear', density: 'light',
    start: 'I-405 North', mode: 'pursuit', warm: 124, settle: 51, cruise: 44, cam: 'chase', hud: false, hide: HUD_OFF,
    film: [{ from: 0, mode: 'profile', side: -7, fwd: -9, mid: 0.35, y: 1.6, aimY: 0.9, fov: 64 }, { from: 45, mode: 'profile', side: -10, fwd: 2, mid: 0.5, y: 1.1, fov: 70 }],
    note: 'Pursuit at Heat 5 (124 s into the run: Heat 5 from 120 s), night, the Tempesta (Track Yellow); the film camera (v3c-pursuit) placed off the gap between the nearest patrol car and the car: a rear three-quarter, then from frame 45 (the music\'s break) side-on' },
  { id: 'p10a-hypercar', ...VERT, frames: 45, seed: 410, owner: false, car: 'oc-hyper', paint: PROMO.platinum,
    setup: { miles: 412, chase: 246, hyperEarned: true, car: 'oc-hyper' }, time: 'sunset', weather: 'clear', density: 'moderate',
    start: 'I-405 North', warm: 20, settle: 51, cruise: 31, cam: 'cinematic', cine: 0, hud: false, hide: HUD_OFF,
    note: "the OC Hypercar a player earns on Founders' Road (owner mode off, the goals met on this profile: the standard car, no Founder Ice lights or Glacier Silver; Platinum), the hero rear three-quarter at sunset" },
  { id: 'p10b-founders', ...VERT, frames: 45, seed: 411, owner: false, setup: { miles: 400.4, chase: 232 }, time: 'sunset', density: 'moderate',
    menu: true, warm: 6, cine: 0, hud: true, pick: ['.pg-open'],
    note: "the menu's Goals and passport panel as a phone shows it: Founders' Road with its two goals (this profile: 400 / 400 mi done, a 3:52 Heat 5 chase of 4:00), the attract drive behind" },
  { id: 'p11-retro-ultra', ...VERT, frames: 60, seed: 411, car: 'rossini-brio', paint: PROMO.coastBlue, time: 'day', weather: 'clear', density: 'none', settle: 51,
    start: 'I-405 North', warm: 20, cruise: 31, cam: 'chase', hud: false, hide: HUD_OFF, twin: { quality: 'low', style: 'retro' },
    note: 'the same seed and drive twice, Retro Low and Ultra (the Folata, Coast Blue, chase cam): split across the frame in the cut' },
];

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
    if (K.drawFrom !== undefined) { const draw = g.draw.bind(g); g.draw = (now, dt) => { if (me.f >= K.drawFrom) draw(now, dt); }; }   // (frames nobody keeps aren't drawn)
    g.input.update = (dt) => { g.acc = 1e-9 + me.n * DT - dt; me.drive(g.input.c); };   // exactly n of the game's 1/120 s steps a frame
    // the rig stands in for the game's own camera at the point where the frame places it, so the sky, the rain, the tokens and
    // the passes that follow all see the same one; the rear-view mirror inset is part of the HUD, off with it
    g.renderRearView = () => {}; const own = g.updateCamera.bind(g); g.updateCamera = (dt) => { me.unlook?.(); me.unlook = null; own(dt); me.camera(own); };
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
    g.car.root.traverse((o) => { if (o.name === 'windscreen-reflection') o.visible = !R.at; });   // (the dash's reflection in the glass is drawn for the driver's own eye: from outside it is a loose pane)
    if (!R.at) {
      if (me.f === R.from) own(1);
      if (R.inset) {                                                 // the driver's eye turns and narrows to a part of its own picture: [middle x, middle y (0 to 1, from the top left), share of the height]
        const cam = g.camera, F = cam.fov, q = cam.quaternion.clone(), t = Math.tan(F * Math.PI / 360), [cx, cy, k] = R.inset;
        me.unlook = () => { cam.fov = F; cam.quaternion.copy(q); };  // (put back before the game's own camera runs again)
        cam.rotateY(-Math.atan((2 * cx - 1) * t * cam.aspect)); cam.rotateX(Math.atan((1 - 2 * cy) * t)); cam.fov = Math.atan(k * t) * 360 / Math.PI; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      }
      return;
    }              // the game's own camera (the driver's seat), its field of view settled at the cut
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
    { from: 69, at: [[69, 'car', [8.6, 2.6, 6.4]], [84, 'car', [8.0, 1.5, 5.9]]], look: [[69, 'car', [-0.6, 0, 0.2]]], fov: [[69, 50]] },   // (2026-12-23: was straight down, but from there the road shows through the car's glass)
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
        { from: 41, at: [[41, 'k', [4.2, 0.9, 0.55]], [55, 'k', [4.0, 0.8, 0.6]]], look: [[41, 'car', [0, 0, 0.7]]], fov: [[41, 56], [55, 64]] }, { from: 55, inset: [0.75, 0.26, 0.5] },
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
        { from: 56, at: [[56, 'u4', [10.5, 0.4, 4.6]]], look: [[56, 'u4', [-7, 1.9, 0.6]], [66, 'car', [0, 0, 0.9], 'ease'], [70, 'car', [0, 0, 0.8]]], fov: [[56, 52], [66, 56], [74, 62]] }] },
    note: 'four behind in the rain; the searchlight; the armoured truck' },
  // t2-h5, 200 frames: HEAT 5, and THE JETS. The 5 at sunset, the OC Hypercar at 203 mph on the straightest, widest stretch in
  // the map. Frame 0 is the clip's first frame and its thumbnail: five light bars in one row behind you. 26 and 40 are also the
  // clip's cuts 2 and 3. 26: flanked. 40: the seat, a wall of lights ahead. 55: from above, four units across five lanes, one
  // gap. 62: the gap, right there. 69 to 83: straight down at quarter speed, you between two of them. 84: the boom, on the
  // count frame: the jets come over from behind them, the police drop back (double speed 99 to 112), and the picture holds with
  // nobody behind you, under the end card, easing back to frame 0's own framing by frame 199.
  { id: 't2-h5', ...T2, ...T2_HYPER, frames: 200, seed: 505, time: 'sunset', weather: 'clear', density: 'moderate', start: 'I-5 South', mode: 'pursuit', t2: T2_H5,
    note: 'everything behind you at 203 mph; the gap; the stillness; the jets; nobody' },
  // t2-h5b (2026-12-23), frames 84 to 199 of the same drive with the jets 30 frames later: they come from behind, over the
  // police, and pass over the lens inside the cut (in t2-h5 they are over it as the cut starts: seen coming in the hook,
  // gone by here). --range=84-199
  { id: 't2-h5b', ...T2, ...T2_HYPER, frames: 200, seed: 505, time: 'sunset', weather: 'clear', density: 'moderate', start: 'I-5 South', mode: 'pursuit', t2: { ...T2_H5, boom: 114 },
    note: 'the jets over the lens; the police fall back; nobody' },
  // t2-h5-hud, 15 frames kept (40 to 54) of the same drive, as a player sees it: the phone's HUD and its steering and pedals,
  // for the phone-shaped inset in cut 26. `touch` is capture-t2.patch's (the game's own "On-screen pedals" setting). Frames
  // before 34 are simulated and not drawn. Run it with --at=40,...,54 (the line at the top of this file).
  { id: 't2-h5-hud', ...T2, ...T2_HYPER, frames: 55, seed: 505, time: 'sunset', weather: 'clear', density: 'moderate', start: 'I-5 South', mode: 'pursuit', hud: true, touch: true, hideUi: '.toast, .toasts, [class*="toast"], .notices, .touch-hint, .hud-compass, .hud-compass *, .corner, .corner *', t2: { ...T2_H5, drawFrom: 34 },
    note: "the seat with the game's own HUD and touch controls: the inset" },
];
if (typeof PROMO_SHOTS !== 'undefined') PROMO_SHOTS.push(...T2_SHOTS);   // (capture.mjs reads PROMO_SHOTS)

// T1 "After Dark" (2026-12-21; owner: "Also generate 3 different style trailers for this game too";
// owner-refs/briefs/trailers-three-styles-2026-12-21.md; control/trailers-2026-12-21/t1-after-dark/PLAN.md).
// 16:9, 30 s, on the owner's ElevenLabs score. Append to tools/trailer/shots.mjs. These use the camera on rails
// (rig.mjs, capture-rig.patch: `at`, `rig`, `drive`, `lamps`, `door`, `sky`, `clock`, `tiles`, `ghosts`; what
// each means is written in rig.mjs); everything else is capture.mjs as it is on claude/trailer-promo-2026-12-16.
// Act one (s1 to s6) is 1920x804, a 2.39:1 film frame inside black bars; the hit opens the picture to the whole
// 1920x1080 (s7 to s10). The car is the OC Hypercar as every trailer so far has shown it (owner mode: the Founder Edition, Glacier Silver,
// the ice-blue lights that wake front to back). `wake: { at: 99 }` is every light on, `{ at: -99 }` every light still
// dark, `{ at: 0 }` the sweep from its first light. Traffic is off wherever the camera stands in a lane.
const AD_HUD = '.hud, .tbar, .hud-assists, .toast, .toasts, [class*="toast"], .notices, .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt, .venue-park, .street-prompt, .pintro';
// (2026-12-23) filmed with the OC Hypercar a player earns, in the garage's silver, not the Founder Edition: nothing sold is
// the star, and no post needs a "car shown" line. Its lights don't wake front to back, so ad7's hit is lights already on
const AD = { owner: false, setup: { miles: 412, chase: 246, hyperEarned: true, car: 'oc-hyper' }, paint: 0xe6e8ea, car: 'oc-hyper', quality: 'ultra', cam: 'chase', hud: false, hide: AD_HUD, warm: 0, settle: 24, promo: true };
const NIGHT_RAIN = { time: 'night', weather: 'rain', density: 'none', start: 'Anaheim: Harbor Blvd', clock: 3 };
export const AFTER_DARK = [
  // 1. RINGS. The hook. The lens 0.36 m over the wet road on Katella: the hoops of light overhead and their reflections
  // close into whole rings, the orange blossom inside them. The car comes from behind the lens at 30 m/s, passes 1 m
  // to its right on frame 37, and only its red bar is left. Rendered 2240x1006 and its middle kept: the road's mirror
  // fades out over the last tenth of the render's edge (StreetMesh.ts, `inside`), so that edge is cut off.
  { id: 'ad1-rings', ...AD, ...NIGHT_RAIN, frames: 120, seed: 1201, wake: { at: 99 }, size: '2240x1006', clip: [160, 101, 1920, 804], tiles: [-7990, -9210],
    at: { city: [-8196, -9205, 1.5708], lane: 1, v: 30, expect: [-8196, -9204.95] },
    rig: { on: 'city', keys: [{ f: 0, at: [-8158, 0.36, -9206.95], look: [-8032, 9.6, -9209.6], fov: 44 }, { f: 119, at: [-8156.4, 0.5, -9206.95], look: [-8030.4, 10.4, -9209.6], fov: 44 }] },
    note: 'rings of light closed by the wet road; the car passes the lens and leaves a red line' },
  // 2. ECLIPSE. The CA-73 climbing north-west straight at the game's sunset sun: road bearing 294.3, sun 292 and 5.5
  // degrees up, in the lowest notch of the far ridge (Environment.ts PRESETS and ridgeAltitude); the hill ahead tops out at
  // 2.6 degrees, no bridge or sign in the way (measured). The car's lights and beams are held dark: a black shape. The lens
  // sinks 0.76 m and the sun goes down behind the roof and the wing (the game puts its own glow out when the car covers it:
  // Environment.castFlareRay). The lens-flare rings are off. It starts
  // at 1.22 m: from there the black panel between the tail lamps is in the picture from frame 0 and carries the shape, and the
  // sun still stands clear of the car. (From 0.75 m the wing hides the sun on frame 0 already: there is no sunset to see.)
  { id: 'ad2-eclipse', ...AD, frames: 90, seed: 1202, wake: { at: -99 }, time: 'sunset', weather: 'clear', density: 'none', start: 'I-405 North', size: '1920x804', ghosts: false,
    at: { road: 'CA-73 North', s: 14225, lane: 1, v: 27 }, lamps: [[0, 0], [89, 0]],
    rig: { on: 'car', keys: [{ f: 0, at: [0.30, 1.22, -7.0], look: [-0.30, 1.42, 8], fov: 28 }, { f: 89, at: [0.26, 0.46, -6.1], look: [-0.30, 1.18, 8], fov: 28 }] },
    note: 'the sun sets behind the car on a real freeway' },
  // 3. THE CITY COMES ON. The game's own Live sky, 37 minutes of a June evening (7:16 to 7:53 PM) in three seconds,
  // looking west down Katella. Frames 0 to 16 golden light and dead neon; 17 to 43 the neon comes up (Game.ts look.dusk,
  // on the sun's height) as the sun touches the far ridge; then the sky drains. It stops at 1.4 degrees, before the
  // light changes over to moonlight (Environment.apply, at 1.15 degrees). The lens rises out of the median's agaves.
  // The car stands just behind the lens, out of the picture: the sun's shadows are drawn in a box round the car, and reach
  // ahead of the lens only while it is within 16 m of it (Environment.follow, SHADOW_RIDE).
  { id: 'ad3-dusk', ...AD, clock: 3, frames: 90, seed: 1203, time: 'sunset', weather: 'clear', density: 'none', start: 'Anaheim: Harbor Blvd', size: '1920x804', ghosts: false, tiles: [-7600, -9215],
    at: { city: [-7495, -9220, -1.5708], lane: 0, v: 0 }, drive: { stand: true }, lamps: [[0, 0], [89, 0]], sky: { from: '2026-06-21T19:16:00-07:00', step: 24.9 },
    rig: { on: 'city', keys: [{ f: 0, at: [-7500, 1.0, -9214.6], look: [-7640, 16.5, -9221], fov: 40 }, { f: 89, at: [-7506, 6.4, -9214.6], look: [-7640, 23, -9221], fov: 40 }] },
    note: 'the sun hands the street to the neon' },
  // 4. RED. One line of light: the tail bar from its right end, 1 m away, Lincoln Avenue behind it. At frame 24 the
  // brake goes on and the bar goes from thin to blazing (the bar's own two levels, PlayerCar lampMaterials).
  { id: 'ad4-red', ...AD, ...NIGHT_RAIN, frames: 60, seed: 1204, wake: { at: 99 }, size: '1920x804', tiles: [-7650, -12935],
    at: { city: [-7716, -12917, 1.85], s: 52, lane: 1, v: 18 }, drive: { brake: [[0, 0], [24, 0.3]] },
    rig: { on: 'car', keys: [{ f: 0, at: [2.05, 0.74, -2.98], look: [0.02, 0.665, -2.2], fov: 13.5 }, { f: 59, at: [1.70, 0.715, -3.16], look: [-0.10, 0.655, -2.2], fov: 13.5 }] },
    note: 'the tail bar, then the brakes' },
  // 5. ARCHES. The Lincoln canyon: the lens 0.42 m up at the car's left side, looking up past the front fender at the three
  // nested arches of light over Lincoln Avenue (CityFx.ts GATES and its arch builder: amber, magenta, cyan, 6 m apart, crowns 36, 30
  // and 24 m up). The car drives under them; each crown leaves the top of the frame on a beat (frames 30, 43 and 60: 13.0, 13.43 and
  // 14.0 s, worked out from the arches' own geometry). 16.5 m/s, so the front wheel's five split spokes read as turning forward.
  { id: 'ad5-arches', ...AD, ...NIGHT_RAIN, frames: 60, seed: 1205, wake: { at: 99 }, size: '1920x804', tiles: [-8000, -12800],
    at: { city: [-8039, -12779, 2.24], s: 9.8, lane: 1, v: 16.5, expect: [-8031.14, -12785.22] },
    rig: { on: 'car', keys: [{ f: 0, at: [-1.95, 0.42, -1.5], look: [-0.4, 5.2, 7], fov: 66 }, { f: 59, at: [-1.85, 0.5, -0.9], look: [-0.4, 5.2, 7.4], fov: 66 }] },
    note: 'low beside the car, under the three arches on Lincoln Avenue' },
  // 6. RUSH. The only fast thing in the film. The hoops stand 34 m apart (CityFx.ts RIBBON.step) and the score is 120
  // beats a minute, so a lens at 68 m/s (152 mph) goes through one ring on every beat: frame 0, 15, 30, 45, and the cut
  // to black is the fifth. The car stands out of sight behind the start (the lens is on a rail: exact speed).
  { id: 'ad6-rush', ...AD, ...NIGHT_RAIN, frames: 60, seed: 1206, wake: { at: 99 }, size: '2240x1006', clip: [160, 101, 1920, 804], tiles: [-8080, -9210],
    at: { city: [-8290, -9205, 1.5708], lane: 1, v: 0 }, drive: { stand: true }, lamps: [[0, 0], [59, 0]],
    rig: { on: 'city', keys: [{ f: 0, at: [-8262, 0.62, -9205], look: [-8162, 5.6, -9207.4], fov: 54 }, { f: 60, at: [-8126, 0.50, -9204.9], look: [-8026, 6.4, -9207.3], fov: 74 }] },
    note: 'through the rings, one a beat, into black' },
  // 7. EYES. The hit. The car stands on Katella facing us, in the middle of the rings, the blossom over it. The sweep of
  // its lights (car-wake.ts) starts under the last of the black, so on frame 0, on the hit, the line along the splitter is lit and
  // the headlamp blades flash on; then the sills. The headlight beams come up with the blades, frames 2 to 8. The lens pushes in.
  { id: 'ad7-eyes', ...AD, ...NIGHT_RAIN, frames: 75, seed: 1207, wake: { at: 99 }, size: '2240x1260', clip: [160, 90, 1920, 1080], tiles: [-8080, -9215],
    at: { city: [-8205, -9222, -1.5708], lane: 0, v: 0, expect: [-8205, -9218.84] }, drive: { stand: true }, lamps: [[0, 0], [2, 0], [8, 0.45], [74, 0.45]],
    rig: { on: 'car', keys: [{ f: 0, at: [-0.75, 0.42, 9.4], look: [0.45, 1.55, 0], fov: 36 }, { f: 74, at: [-0.55, 0.46, 6.9], look: [0.30, 1.22, 0], fov: 36 }] },
    note: 'the reveal: the lights wake inside the rings' },
  // 8. SKYLINE. The car, whole, running north on State College into the towers; the lens low off its right rear corner,
  // falling back a little so the city grows round it. (30 m/s: the wheels read as turning forward, as in shot 5.)
  { id: 'ad8-skyline', ...AD, ...NIGHT_RAIN, density: 'light', frames: 60, seed: 1208, wake: { at: 99 }, size: '1920x1080', warm: 8, tiles: [-5490, -8240],
    at: { city: [-5486, -8150, 3.1416], s: 108, lane: 1, v: 30 },
    rig: { on: 'car', keys: [{ f: 0, at: [2.1, 1.05, -7.2], look: [-0.7, 5.2, 24], fov: 46 }, { f: 59, at: [2.5, 1.35, -9.4], look: [-0.9, 6.6, 28], fov: 46 }] },
    note: 'the skyline, the car small in it' },
  // 9. THE DOOR, from inside. The film's only shot in the cabin: the car rolls its last metre and stops across from Vega &
  // Vinnie's on frame 26; the driver's door, dark, with one line of ice-blue light in it, rises out of the way (frames 30 to 57, the
  // 0.9 s the game's own door takes) and the wet street and the bar's lit front are there. The OC Hypercar's own door on the doors branch is
  // the butterfly door (src/ultra/atelier.ts carDoorKind), no kit and no gems: seen from outside it is T3's first shot, so here
  // the wing is never seen from outside. cam 'cockpit' makes the game draw its real cabin; the rig then places the lens between
  // the seats. hide and dry: rig.mjs.
  { id: 'ad9-door', ...AD, ...NIGHT_RAIN, cam: 'cockpit', frames: 75, seed: 1209, wake: { at: 99 }, size: '1920x1080', tiles: [-6594, -9324],
    at: { city: [-6597, -9306, -2.95], s: 85, d: 0.2, v: 3 }, drive: { brake: [[0, 0.17], [32, 0]] }, door: [[0, 0], [30, 0], [57, 1], [74, 1]],
    rig: { on: 'car', hide: ['arms', 'plaque'], dry: 2.6, keys: [{ f: 0, at: [0.06, 0.91, -0.28], look: [-1.5, 0.87, 0.36], fov: 50 }, { f: 74, at: [-0.04, 0.92, -0.24], look: [-1.5, 0.88, 0.30], fov: 50 }] },
    note: 'the last metre, then the door goes up on the bar, from inside the car' },
  // 9b. ARRIVAL, no door: the fallback. The same last metre from outside, behind the right rear corner; it stops, the brake light goes out,
  // and it stays shut. It needs no merge.
  { id: 'ad9b-arrival', ...AD, ...NIGHT_RAIN, frames: 75, seed: 1209, wake: { at: 99 }, size: '1920x1080', tiles: [-6594, -9324],
    at: { city: [-6597, -9306, -2.95], s: 67.2, d: 0.2, v: 3 }, drive: { brake: [[0, 0.17], [32, 0]] },
    rig: { on: 'car', keys: [{ f: 0, at: [3.9, 0.78, -5.3], look: [-2.6, 1.55, 1.7], fov: 38 }, { f: 74, at: [4.5, 1.0, -4.9], look: [-2.8, 1.75, 1.5], fov: 37 }] },
    note: 'fallback for ad9-door: the car arrives, no door' },
  // 10. THE SIGN. The city says the title: the board on the south side of Katella, OC ULTRA / DRIVE THE NIGHT, the
  // first ring springing from beside it. (The 22 m board on the towers has a neon seam through its words in this build.)
  { id: 'ad10-sign', ...AD, ...NIGHT_RAIN, clock: 19.5, frames: 45, seed: 1210, wake: { at: 99 }, size: '1920x1080', tiles: [-6860, -9200],
    at: { city: [-6700, -9210, -1.5708], lane: 1, v: 0 }, drive: { stand: true }, lamps: [[0, 0], [44, 0]],
    rig: { on: 'city', keys: [{ f: 0, at: [-6773.2, 13.4, -9217.6], look: [-6800.4, 16.9, -9191], fov: 31 }, { f: 44, at: [-6774.8, 14.5, -9215.6], look: [-6800.4, 17.0, -9191], fov: 28 }] },
    note: 'OC ULTRA / DRIVE THE NIGHT, in the game' },
];

// T3 "Friday Night in OC" (2026-12-21; owner: "Also generate 3 different style trailers for this game too";
// owner-refs/briefs/trailers-three-styles-2026-12-21.md; control/trailers-2026-12-21/t3-friday-night/PLAN.md).
// 9:16, 1080 x 1920, 35.9 s. Append to tools/trailer/shots.mjs: it adds itself to PROMO_SHOTS, which capture.mjs reads.
// The drives use T1's camera on rails (rig.mjs and capture-rig.patch: `at`, `rig`, `drive`, `door`, `clock`, `tiles`); the
// walks use walk.mjs and capture-walk.patch (`onfoot.run`, `settings`, `css`, `pace`, `street`, `unit`).
// Two skies hold a hair before full night, because a car's headlights are two flat round glows by then (carModels.ts:56): the street
// after the siren is the game's own Live sky at 7:52 PM in June (the page calls that night 0.55), and the jog to the car is 4:36 PM in
// December, which is the same sun (1.6 degrees up, night 0.55).
// The numbers in the comments are the cuts in cut.json and storyboard.jpg. Every shot with Chad in it waits for claude/chad-hair-2026-12-21 (black
// hair, the diamond watch, then thick black sunglasses, a black and white suit, diamond studs), or the trailer shows an old Chad. Every shot in the
// bar also waits for the crowd (claude/people-variety-2026-12-21): then choose `crowd` again. Frame counts are kept frames. "On twos": pace 2, each kept frame shown for two, so it plays at real speed.
// `crowd` is the seed of the Friday crowd: the same number in every bar shot keeps the same people in all of them. If a
// reference frame shows a poor cast (two of the same woman in front, a party guest who doesn't read), change it in all.
// Places: [x, z] in the game's metres (x east, z south); w.at(u, v) is the bar's own floor plan (layout.ts).
const FN_VERT = { size: '1080x1920', dpr: 2, promo: true, quality: 'ultra' };
const FN_HUD = '.hud, .tbar, .hud-assists, .toast, .toasts, [class*="toast"], .notices, .corner, .touch, .touch-hint, .touch-knob, .touch-rod, .touch-pedals, .asw-knob, .asw-track, .venue-prompt, .venue-park, .street-prompt, .pintro';
const FN_CAR = { car: 'rossini-scarlatta', cam: 'chase', hud: false, hide: FN_HUD, warm: 0, settle: 30 };            // the Rovente
const FN_DUSK = { time: 'sunset', sky: { from: '2026-06-21T19:52:00-07:00', step: 0 }, weather: 'clear', density: 'light' };   // the street after the siren
const FN_CHAD = { character: 'chad', packTest: true };                                                              // on foot as Chad (test-mode build)
// the walking page with nothing over it; a shot that shows one of the game's own panels has its own list
const FN_BARE = '#hud, .hud, .panel, .toast, #toast, #stick, #actions, #place, #credit, #fade, #idCard, #chatBox, [data-passport]';

export const FRIDAY_NIGHT = [
  // 1. WING. The hook, and the strongest picture: Harbor Boulevard at sunset, facing south to El Azahar, the orange blossom
  // hologram over the Katella plaza. The Rovente rolls its last 1.2 m at the lens and stops; its butterfly door goes up on
  // the beat and points into the blossom. The lens stands on the road and creeps in 0.6 m, 1.6 m further back than the first plan so the wing keeps clear of the top (brake 0.36: at rest on frame 14, 9 with the
  // faster cars, before the latch on 15). `clock` holds the holograms where
  // the composition wants them. [merge: neon3 for the street's look, doors for the door; without the doors: fn1b]
  { id: 'fn1-wing', ...FN_VERT, ...FN_CAR, frames: 61, seed: 3301, time: 'sunset', weather: 'clear', density: 'light', start: 'Anaheim: Harbor Blvd', clock: 2,
    at: { city: [-7893, -9560, 3.1416], s: 7.7, v: 3.4 }, drive: { brake: [[0, 0.36]] }, door: [[0, 0], [15, 0], [42, 1], [60, 1]],
    rig: { on: 'city', keys: [{ f: 0, at: [-7893.92, 0.5, -9576.6], look: [-7891.70, 2.6, -9562.0], fov: 50 }, { f: 60, at: [-7893.84, 0.52, -9576.0], look: [-7891.70, 2.6, -9561.6], fov: 50 }] },
    note: 'the car arrives, the wing goes up into the orange blossom' },
  // [today's build] the same without the door
  { id: 'fn1b-wing-shut', ...FN_VERT, ...FN_CAR, frames: 61, seed: 3301, time: 'sunset', weather: 'clear', density: 'light', start: 'Anaheim: Harbor Blvd', clock: 2,
    at: { city: [-7893, -9560, 3.1416], s: 7.7, v: 3.4 }, drive: { brake: [[0, 0.36]] },
    rig: { on: 'city', keys: [{ f: 0, at: [-7893.92, 0.5, -9576.6], look: [-7891.70, 2.6, -9562.0], fov: 50 }, { f: 60, at: [-7893.84, 0.52, -9576.0], look: [-7891.70, 2.6, -9561.6], fov: 50 }] },
    note: 'fallback for fn1-wing: the car arrives' },

  // 2 and 3. HERO, then ALONE. One take, two lenses. Vega & Vinnie's lot in the last sun (4:30 PM in this week's late
  // December). Frames 0 to 9: the diamond watch on his left wrist, held. Then up to his face; his hand to his sunglasses and the lens glint at
  // frame 23 (the Fan Club press), half a beat early on purpose. Frames 46 to 76, on twos: from 7 m, the same man, nobody. The press finds no one within 35 m, so
  // the game plays its own ending: he holds the pose and says "…Tough crowd." A Thursday, because on that day's seed no
  // one stands in this aisle (every other day at this hour has somebody, or a second Chad, in the picture); no
  // day shows on screen. [merge: chad-hair]
  { id: 'fn2-hero', ...FN_VERT, car: 'rossini-scarlatta', frames: 77, seed: 3302, settings: FN_CHAD, time: 'sunset',
    onfoot: { venue: 'stoppage', hide: FN_BARE, run: function* (w) {
      const h = w.h, P = [-6610, -9394.6], E = [-6616.97, -9393.5], T = [-6619.6, -9391.8], away = [-6609.99, -9394.55];
      // nobody else in the picture, which is the joke. The car park's own people stand where the day and the hour put them
      // (lotfolk.ts), and so do the few who came with the arrival (lot-visitors.ts), so: the nearest place, along the aisle or
      // across, on the first day that leaves the wide lens empty
      const L = w.dist(P, E), ux = (E[0] - P[0]) / L, uz = (E[1] - P[1]) / L, mid = Math.atan2(away[0] - E[0], away[1] - E[1]); let best = null;
      for (const day of ['Thu', 'Mon', 'Tue', 'Wed', 'Fri', 'Sat', 'Sun']) {
        w.clock(day, 16.5); const q0 = h.pos(), ox = q0.x - q0.lx, oz = q0.z - q0.lz;      // (the lot's people are told in the page's own metres)
        const folk = h.lotFolk().folk.map((f) => [f.x + ox, f.z + oz, f.kind === 'walk' ? 4 : 0.6]).concat((h.lotWorld()?.people ?? []).map((f) => [f.x, f.z, 4]), w.guests().filter((n) => n.v > 19).map((n) => [...n.p, 2]));
        for (let s = -36; s <= 36; s += 3) for (const c of [0, 3, -3, 8, -8, 16, -16]) {
          const o = [ux * s - uz * c, uz * s + ux * c], e = [E[0] + o[0], E[1] + o[1]], him = [P[0] + o[0], P[1] + o[1]], q = h.go(...him), r = h.go(...e); if (!q || !r || w.dist([r.x, r.z], e) > 0.5 || w.dist([q.x, q.z], him) > 0.5) continue;
          const seen = folk.filter((f) => { const d = w.dist([f[0], f[1]], e); return d < 45 && Math.abs(w.turn(Math.atan2(f[0] - e[0], f[1] - e[1]) - mid)) < 0.36 + f[2] / Math.max(0.5, d); }).length;
          let cost = seen * 100 + Math.abs(s) + Math.abs(c); if (best && cost >= best.cost) continue;
          if ([0.2, 0.4, 0.6, 0.8].some((k) => { const m = w.mix(e, him, k), g = h.go(...m); return !g || w.dist([g.x, g.z], m) > 0.4; }) || !w.seen([e[0], 0.5, e[1]], him, 0.5)) continue;      // (open ground all the way to him: no car, no wheel stop)
          cost += (w.seen([e[0], 1.3, e[1]], him) ? 0 : 60) + Math.max(0, 6 - Math.min(...folk.map((f) => w.dist([f[0], f[1]], him)))) * 5;
          if (!best || cost < best.cost) best = { cost, seen, day, s, c, o };
        }
        if (best && best.cost < 30) break;
      }
      w.note('alone: ' + JSON.stringify(best)); const O = best.o; w.clock(best.day, 16.5);
      w.stand([P[0] + O[0], P[1] + O[1]], [T[0] + O[0], T[1] + O[1]]); w.track.chad = 'me';
      for (const n of w.guests()) if (n.v > 19 && w.dist(n.p, w.me()) < 60) h.sendHome(n.id);
      const a = [w.by(0.47, 0.78, 1.04), w.by(0.09, 0.42, 0.95)], b = [w.by(1.14, -0.3, 1.2), w.by(0, -0.15, 1.55)];   // the watch: 0.1 m ahead, 0.44 m to his left, 0.94 m up
      w.lens(...a); w.ready(); yield { skip: 30 };
      for (let f = 0; f < 46; f++) { if (f === 23) w.note('press ' + h.fanPress()); w.push(a, b, (f - 9) / 19); yield {}; }
      w.lens([E[0] + O[0], 1.3, E[1] + O[1]], [away[0] + O[0], 2.0, away[1] + O[1]]); w.ready();
      for (let f = 0; f < 31; f++) yield { pace: 2 };
      w.note('solo ' + JSON.stringify(h.fans?.().log?.slice(-2) ?? null));
    } }, note: 'the hero shot, and then nobody' },

  // 4. DOOR. The back door at dusk. One locked lens over Chad's shoulder, on twos: a brick-film two-shot. Chad asks; the guard thinks about
  // it; "Not sure. Ask at the bar." is his second line for a question, so one question is asked before the camera rolls. The game says both
  // (`say`), the cut draws both. No typing box and no ID line: the words get the time instead. [merge: chad-hair]
  { id: 'fn4-door', ...FN_VERT, car: 'rossini-scarlatta', frames: 71, seed: 3304, settings: FN_CHAD, time: 'sunset',
    onfoot: { venue: 'stoppage', hide: FN_BARE, run: function* (w) {
      const h = w.h, line = 'Do you know who I am?'; w.clock('Thu', 16.95);
      const guard = w.at(9.4, 17.035); w.stand(w.at(9.55, 18.385), guard); w.track.chad = 'me'; w.track.guard = () => guard;
      const eye = w.at(11.5, 19.035), look = w.at(9.25, 17.385); w.lens([eye[0], 1.5, eye[1]], [look[0], 1.68, look[1]]); w.ready();
      yield { skip: 12 };
      w.note('first question: ' + h.say(line, 'guard').reply); yield { skip: 110 };          // (he answers, and is quiet again)
      for (let f = 0; f < 71; f++) { if (f === 36) w.note('second question: ' + h.say(line, 'guard').reply); yield { pace: 2 }; }   // (he answers as his bubble comes up, five captures later)
    } }, note: 'the guard has not heard of him' },

  // 5 and 6. WAIT, then STAMPEDE. One take, two lenses. Friday, 9 PM. The game's own pick of where the most women can reach him. Frames 0 to
  // 45, slow motion (0.45): the nearest of them, a metre away, turns; her eyes become hearts. Frames 46 to 106, double
  // speed: they come from all sides to their places in front of him, phones up. In the first-person view he isn't drawn, so the lens stands
  // up to 1.3 m behind his eyes and takes in the arc of them (from his eyes it held two faces). [merge: people-variety]
  { id: 'fn5-fans', ...FN_VERT, car: 'rossini-scarlatta', frames: 107, seed: 3305, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); h.view('third');
      if (!h.fanStage(5)) throw new Error('no place with room for the fans');
      w.track.chad = 'me'; w.ready(); yield { skip: 12 };
      // her: one of the four nearest (the club always picks those) who stands side-on to him, so the turn is seen and is done
      // before she sets off (a picked fan turns 55 % of the way in her 0.4 s of waiting; the head does the rest). His spot
      // moves by a metre or so if nobody there suits
      const m0 = w.me(), to = w.by(4, 0, 0), way = w.headings(); let her = null, him = m0;
      for (const [x, z] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const at = h.go(m0[0] + x * 1.1, m0[1] + z * 1.1); if (!at) continue; const p = [at.x, at.z];
        for (const e of h.fanEligible().map((q) => ({ id: q.id, p: [q.x, q.z], sat: q.seated, d: w.dist([q.x, q.z], p) })).sort((a, b) => a.d - b.d).slice(0, 4)) {
          if (e.d < 2 || e.d > 9 || !way.has(e.id)) continue;
          const off = Math.abs(w.turn(Math.atan2(p[0] - e.p[0], p[1] - e.p[1]) - way.get(e.id))), cost = Math.max(0, off - 1.4) * 3 + Math.max(0, 0.6 - off) + (e.sat ? 1 : 0) + e.d * 0.05 + Math.hypot(x, z) * 0.15;
          if (!her || cost < her.cost) { her = { ...e, off: Math.round(off * 57.3), cost }; him = p; }
        }
      }
      h.go(...him); w.face(to); w.ready(); yield { skip: 4 };
      w.track.her = her.id; w.note('her ' + JSON.stringify(her));
      const dx = (him[0] - her.p[0]) / her.d, dz = (him[1] - her.p[1]) / her.d, y = 1.62;     // from her to him (seated or standing, the figures' eyes are about as high)
      const lens = (d) => [[her.p[0] + dx * d, y + 0.02, her.p[1] + dz * d], [her.p[0] - dz * 0.12, y, her.p[1] + dx * 0.12]];
      w.clear(lens(1.35)[0], her.p, 0.45, [her.id]); w.lens(...lens(1.35)); w.ready(); yield { skip: 4 };
      w.note('press ' + h.fanPress()); yield { skip: 7 };                  // (the room picks its fans 0.4 s after the press: frame 11; they set off at 0.8 s: frame 38)
      for (let f = 0; f < 46; f++) { w.push(lens(1.35), lens(1.2), f / 45); yield { pace: 0.45 }; }
      // behind his eyes, as far back as no wall and no fan's way to their place allows (one crowd in five had a fan stop on the lens at 1.3 m)
      h.view('first'); const list = h.fans().fans, eyeAt = (d) => w.by(-d, 0, d > 0.8 ? 1.75 : 2.05);
      const room = (e) => Math.min(...list.map((f) => { const a = [f.x, f.z], b = f.place ? [f.place.x, f.place.z] : a, dx = b[0] - a[0], dz = b[1] - a[1], t = Math.min(1, Math.max(0, ((e[0] - a[0]) * dx + (e[2] - a[1]) * dz) / Math.max(1e-6, dx * dx + dz * dz))); return w.dist([a[0] + dx * t, a[1] + dz * t], e); }));
      const back = [1.3, 1.0, 0.6].find((d) => w.seen(eyeAt(d), w.by(1.2, 0, 1.45)) && room(eyeAt(d)) > 1) ?? 0.6, eye = eyeAt(back);
      w.clear(eye, w.by(0.4, 0, 1.45), 0.5, list.map((f) => f.id)); w.lens(eye, w.by(3, 0, back > 0.8 ? 1.45 : 1.3)); w.ready(); w.note('the lens ' + back + ' m behind his eyes, ' + room(eye).toFixed(2) + ' m from the nearest way');
      for (let f = 0; f < 61; f++) yield { pace: 2 };
      w.note('fans ' + JSON.stringify(h.fans().fans.map((f) => [f.name, f.stage, f.d])));
    } }, note: 'heart eyes, then all of them' },

  // 7 and 8. PHOTOS. Two stills from the fans' side: his own poses on their first two flashes (sunglasses, lapel). Two candidates each. The
  // cut flashes, frames and tilts them. [merge: chad-hair, people-variety]
  { id: 'fn7-photos', ...FN_VERT, car: 'rossini-scarlatta', frames: 4, seed: 3305, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); h.view('third');
      if (!h.fanStage(5)) throw new Error('no place with room for the fans');
      w.track.chad = 'me'; w.lens(w.by(1.3, 0.5, 1.52), w.by(0, 0, 1.6)); w.ready(); yield { skip: 16 };
      w.note('press ' + h.fanPress());
      for (let k = 0; k < 2; k++) {
        for (let i = 0; i < 260 && h.fans().photos <= k; i++) yield { skip: 1, small: true };
        yield { skip: 8, small: true };                                      // the pose eases in
        // inside their arc, on one side for the first and the other for the second, wherever there is most room between them
        const fans = h.fans().fans, spots = [];
        for (let a = 8; a <= 44; a += 4) { const s = (k ? -a : a) / 57.3, p = w.by(Math.cos(s) * 1.3, Math.sin(s) * 1.3, 1.52); spots.push({ p, room: Math.min(...fans.map((f) => w.dist([f.x, f.z], p))) }); }
        spots.sort((p, q) => q.room - p.room); w.lens(spots[0].p, w.by(0, -0.1, 1.6)); w.ready(); w.note('photo ' + (k + 1) + ', nearest fan ' + spots[0].room.toFixed(2) + ' m');
        yield { skip: 2 }; yield {}; yield {};
      }
    } }, note: 'the pictures they take' },

  // 9. PHOTOBOMB. The third photo: the party guest's signature spin, a face at the lens, Chad behind with his hand to
  // his sunglasses. The first spin comes 2.1 s after the room picks its party guest (seeded). Three candidates.
  // [merge: chad-hair, people-variety]
  { id: 'fn7b-bomb', ...FN_VERT, car: 'rossini-scarlatta', frames: 3, seed: 3307, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); yield { skip: 2 };
      const g = w.party(), P = [g.x, g.z]; let best = null;
      for (let k = 0; k < 24; k++) {                                          // Chad 1.3 m behind, the lens 1.1 m before and to one side
        const a = k * Math.PI / 12, d = [Math.sin(a), Math.cos(a)], q = h.go(P[0] - d[0] * 1.3, P[1] - d[1] * 1.3); if (!q) continue;
        const eye = [P[0] + d[0] * 1.1 - d[1] * 0.55, P[1] + d[1] * 1.1 + d[0] * 0.55], room = Math.min(...w.guests().filter((n) => n.id !== g.id).map((n) => w.dist(n.p, eye)));
        if (w.seen(eye, [q.x, q.z]) && (!best || room > best.room)) best = { room, eye, him: [q.x, q.z] };
      }
      w.stand(best.him, best.eye); w.clear(best.eye, best.him, 0.5, [g.id]); w.lens([best.eye[0], 1.62, best.eye[1]], [best.him[0] * 0.6 + P[0] * 0.4, 1.56, best.him[1] * 0.6 + P[1] * 0.4]);
      w.track.chad = 'me'; w.ready(); w.ahead(1.5, () => false); yield { skip: 4 };
      w.note('press ' + h.fanPress());
      const now = () => h.social(0), n0 = now().party.spins;
      for (let i = 0; i < 90 && now().party.spins === n0; i++) yield { skip: 1 };
      for (let i = 0; i < 30; i++) { const q = now().partyAt, want = Math.atan2(best.eye[0] - q.x, best.eye[1] - q.z); if (Math.abs(w.turn(want - q.heading)) < 0.45) break; yield { skip: 1 }; }
      for (let f = 0; f < 3; f++) yield { pace: 0.4 };
    } }, note: 'the party guest is in the picture' },

  // 10. TABLE. The party guest dances up to a talking group: the line, and 1.4 s later one of them puts their hands to
  // their head. The room runs ahead unseen until the guest arrives at two or more people with a side the lens can stand
  // on and see faces from. [merge: people-variety]
  { id: 'fn8a-table', ...FN_VERT, car: 'rossini-scarlatta', frames: 76, seed: 3308, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); yield { skip: 2 }; w.party(); let set = null, best = -9;
      for (let k = 0; k < 60 && !set; k++) {
        const r = w.ahead(60, (q) => q.party.phase === 'crash' && q.party.crashWith.length >= 2); if (!r) break;
        const ids = r.party.crashWith, way = w.headings(), them = w.guests().filter((n) => ids.includes(n.id)), P = [r.partyAt.x, r.partyAt.z];
        const C = [them.reduce((a, n) => a + n.p[0], 0) / them.length, them.reduce((a, n) => a + n.p[1], 0) / them.length], M = [(P[0] + C[0]) / 2, (P[1] + C[1]) / 2]; let fair = null;
        // a tight group only; then the lens: square to them or round toward a shoulder, as near as it can stand with everyone inside the frame
        if (w.dist(P, C) < 2.6 && them.every((n) => w.dist(n.p, C) < 1.7)) for (const D of [2.6, 2.9, 3.2, 3.5, 3.8]) for (const side of [1, -1]) for (const swing of [0, 0.35, 0.6, -0.35]) {
          const a = Math.atan2(C[0] - P[0], C[1] - P[1]) + side * (Math.PI / 2 + swing), eye = [M[0] + Math.sin(a) * D, 1.55, M[1] + Math.cos(a) * D], mid = Math.atan2(M[0] - eye[0], M[1] - eye[2]);
          const wide = Math.max(...[P, ...them.map((n) => n.p)].map((p) => Math.abs(w.turn(Math.atan2(p[0] - eye[0], p[1] - eye[2]) - mid)))); if (wide > 0.33 || !w.seen(eye, M) || !h.go(eye[0], eye[2])) continue;
          const to = (p) => { const l = w.dist(p, eye); return [(eye[0] - p[0]) / l, (eye[2] - p[1]) / l]; };
          // a face shows when it looks toward the lens; they look at the guest, as far round as a neck and shoulders go
          const faces = them.map((n) => { const want = Math.atan2(P[0] - n.p[0], P[1] - n.p[1]), b = way.get(n.id) ?? want, f = b + Math.max(-1.4, Math.min(1.4, w.turn(want - b))), e = to(n.p); return Math.sin(f) * e[0] + Math.cos(f) * e[1]; });
          const score = faces.reduce((x, y) => x + y, 0) / faces.length - (D - 2.6) * 0.15;
          if (Math.min(...them.map((n) => w.dist(n.p, eye))) > 2.1 && (!fair || score > fair.score)) fair = { eye, M, ids, guest: r.partyAt.id, score, D };
        }
        h.go(...w.at(10.9, 1.2)); best = Math.max(best, fair?.score ?? -9); const line = r.party.log.filter((q) => q.kind === 'crash').pop()?.text;
        if (fair && fair.score > 0.3 - Math.max(0, k - 40) * 0.02 && (k > 40 || line === 'You gotta see this!')) { set = { ...fair, line }; break; }   // (one of the game's six; after forty groups, any)
        w.ahead(6, (q) => q.party.phase !== 'crash');
      }
      if (!set) throw new Error('no group with a side to film from: another crowd seed, please (best face score ' + best.toFixed(2) + ')');
      w.clear(set.eye, set.M, 0.6, [...set.ids, set.guest]); w.lens(set.eye, [set.M[0], 1.42, set.M[1]]); w.ready();
      w.track.party = set.guest; w.note('group ' + JSON.stringify(set));
      w.track.them = () => { const who = h.social(0).party.log?.filter((q) => q.kind === 'groan').pop()?.who, all = w.guests(); return (all.find((n) => n.name === who && set.ids.includes(n.id)) ?? all.find((n) => n.id === set.ids[0]))?.p; };   // (who groans)
      yield { skip: 1 };
      for (let f = 0; f < 76; f++) yield {};
    } }, note: 'the party guest and the wrong table' },

  // 11, 13 and 18. YOU, NO REPLY, FROZEN. The party guest dances up to Chad. The game's own talk panel comes up (the guest's line, "Nice moves!" or type your own).
  // Chad does not move. Frames 0 to 60 from the first line; the rest of the waiting is skipped (the cut covers it with
  // Chad's face); frames 61 to 80, on twos, from the moment the guest gives up: "Tough crowd! Okay, I'm out!" (one of the
  // game's two lines for that; the log says which it was; the cut shows its first half). Frames 81 to 86, on twos: the guest through Chad's eyes, for the
  // silence. The panel is moved up and left with CSS, into the safe area. [merge: chad-hair, people-variety; the glass changes the panel's look only]
  { id: 'fn8b-you', ...FN_VERT, car: 'rossini-scarlatta', frames: 87, seed: 3309, settings: FN_CHAD, time: 'night',
    css: '#talkPanel, #talkPanel.on { bottom: 210px !important; left: 32px !important; right: auto !important; width: 440px !important; max-width: 440px !important; transform: none !important; }',
    onfoot: { venue: 'stoppage', hide: '#hud > *:not(#talkPanel), .toast, #toast, #idCard, #chatBox, #fade, [data-passport]', crowd: 1, run: function* (w) {
      const h = w.h; w.friday(); yield { skip: 2 }; w.party();
      // a spot on the open floor with nobody to greet in front of him (a hello would keep the party guest away)
      let ok = null;
      for (const s of [[20.6, 9.0], [17.3, 9.6], [20.9, 12.8], [13.2, 11.2]]) for (let k = 0; k < 12 && !ok; k++) {
        const p = w.at(...s), a = k * Math.PI / 6, busy = w.guests().some((n) => { const d = w.dist(n.p, p); return d < 1.2 || (d < 5.2 && Math.abs(w.turn(Math.atan2(n.p[0] - p[0], n.p[1] - p[1]) - a)) < 0.6); });
        if (!busy && h.go(p[0], p[1])) ok = { p, to: [p[0] + Math.sin(a) * 4, p[1] + Math.cos(a) * 4] };
      }
      if (!ok) throw new Error('no quiet spot'); w.stand(ok.p, ok.to); w.ready(); yield { skip: 4 };
      // the panel prints what the guest says, one of four lines: wait, unseen, for the visit with the bubble's line (a visit every minute or two)
      const line = 'Ayyy! My guy! Watch this move!', said = () => h.social(0).party.log.filter((q) => q.kind === 'you').pop()?.text; let r = null;
      for (let k = 0; k < 14; k++) { r = w.ahead(240, (q) => q.party.phase === 'you'); if (!r || said() === line) break; w.ahead(12, (q) => q.party.phase !== 'you'); }
      if (!r) throw new Error('the party guest never came over'); w.note('the guest says ' + said());
      if (said() !== line) document.getElementById('caption').style.visibility = 'hidden';   // (never two different lines on the screen)
      const P = [r.partyAt.x, r.partyAt.z], C = w.me(); w.face(P);
      const M = [(P[0] + C[0]) / 2, (P[1] + C[1]) / 2], L = w.dist(P, C), D = Math.max(2.4, (L + 1.0) / 0.91), d = [(P[0] - C[0]) / L, (P[1] - C[1]) / L];
      let eye = null; const way = Math.atan2(d[0], d[1]);                     // Chad on the left if the room allows it, the lens on open floor (no table in front)
      for (const floor of [true, false]) for (const side of [-1, 1]) for (const swing of [0, -0.3, 0.3]) {
        if (eye) continue; const a = way + side * (Math.PI / 2 + swing), e = [M[0] + Math.sin(a) * D, 1.55, M[1] + Math.cos(a) * D];
        if (w.seen(e, M) && (!floor || h.go(e[0], e[2]))) eye = e;
      }
      if (!eye) throw new Error('no room for the lens'); h.go(C[0], C[1]); w.face(P); w.clear(eye, M, 0.6, [r.partyAt.id]); w.lens(eye, [M[0], 1.42, M[1]]); w.ready();
      w.track.chad = 'me'; w.track.party = r.partyAt.id; yield { skip: 1 };
      for (let f = 0; f < 61; f++) yield {};
      document.getElementById('talkPanel').style.visibility = 'hidden';       // (it would print the exit line as well)
      const n0 = h.social(0).party.ignored; w.ahead(3.2, (q) => q.party.ignored > n0);
      for (let i = 0; i < 60 && h.social(0).party.ignored === n0; i++) yield { skip: 1, small: true };
      w.note('the guest leaves with ' + h.social(0).party.log.filter((q) => q.kind === 'ignored').pop()?.text);
      for (let f = 0; f < 20; f++) yield { pace: 2 };
      h.view('first'); const q = h.social(0).partyAt; w.lens(w.by(0.04, 0, 1.68), [q.x, 1.58, q.z]); w.ready(); for (let f = 0; f < 6; f++) yield { pace: 2 };
    } }, note: 'no reply' },

  // 14. CHEER. Friday 9:07 PM of the screens' week 51: HBL score at 21:07:26.9 (engine/sim/tv.ts, computed). The floor is
  // full of that side's supporters. Chad stands in the ring of dance light with his back to them; on frame 3 the goal
  // goes in and they all throw their arms up behind him; he touches his sunglasses for them. The lens is over the bar.
  // [merge: chad-hair, people-variety]
  { id: 'fn9a-cheer', ...FN_VERT, car: 'rossini-scarlatta', frames: 39, seed: 3310, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h, from = 21 + (7 * 60 + 26.9 - 0.6) / 3600, v = (u, n, y) => { const p = w.at(u, n); return [p[0], y, p[1]]; };
      w.friday(from); w.stand(w.at(25.35, 6.25), w.at(30, 6.35)); w.track.chad = 'me'; w.supporters('HBL', from);
      const a = [v(27.2, 6.4, 2.3), v(23.5, 6.2, 1.25)], b = [v(27.0, 6.4, 2.22), v(23.5, 6.2, 1.27)];
      w.clear(a[0], w.me(), 0.7); w.lens(...a); w.ready(); yield { skip: 15 };
      for (let f = 0; f < 39; f++) { if (f === 6) w.note('press ' + h.fanPress()); w.push(a, b, f / 38); yield {}; }
    } }, note: 'the whole bar, cheering him' },

  // 15 and 17. SCREEN, and STARE. The same floor and the same goal without Chad. Frames 0 to 8, on twos, before it, from under the big screen:
  // everyone on the floor looks into the lens (the silence; they breathe). Frames 9 to 39 from the front row, 1.2 s after the goal:
  // what they were cheering. [merge: people-variety]
  { id: 'fn9b-screen', ...FN_VERT, car: 'rossini-scarlatta', frames: 40, seed: 3310, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h, from = 21 + (7 * 60 + 26.9 - 1.4) / 3600, v = (u, n, y) => { const p = w.at(u, n); return [p[0], y, p[1]]; };
      w.friday(from); w.stand(w.at(10.9, 1.2), w.at(10.9, 6)); w.supporters('HBL', from); w.note('the screen ' + JSON.stringify(h.tv().featured));
      const stare = [v(27.0, 9.4, 2.0), v(22.6, 6.6, 1.35)], tv = [v(25.35, 7.4, 1.75), v(29.7, 9.65, 2.55)];
      w.clear(stare[0], w.at(25.4, 8.4), 0.35); w.clear(tv[0], w.at(26.6, 8.3), 0.3); w.lens(...stare); w.ready();
      yield { skip: 16 }; for (let f = 0; f < 9; f++) yield { pace: 2 };       // (over 0.27 s before the goal)
      w.lens(...tv); w.ready(); yield { skip: 44 };                           // to 1.2 s after the goal
      for (let f = 0; f < 31; f++) yield {};
    } }, note: 'they are not cheering for him' },

  // 16. SIREN. Claudina Way at the end of dusk, from the far kerb, square to the front: Vega & Vinnie's lit sign across the picture, and one patrol
  // car in full side view going past under it with its bar lit, left to right. It says "siren" with the sound off. Your own car waits down the
  // street, out of the picture; the patrol car starts ahead of it (`back` less than nothing). [merge: neon3 for the street; works in today's build]
  { id: 'fn10-siren', ...FN_VERT, ...FN_CAR, ...FN_DUSK, mode: 'pursuit', street: 'Anaheim: Harbor Blvd', frames: 24, seed: 3311, clock: 2, pace: 0.8,
    at: { city: [-6597, -9306, -2.95], s: 42, v: 0 }, drive: { stand: true }, unit: { back: -37.5, v: 16 },
    rig: { on: 'city', keys: [{ f: 0, at: [-6586.6, 3.2, -9340.8], look: [-6615.8, 2.6, -9343], fov: 54 }, { f: 23, at: [-6586.6, 3.2, -9341.3], look: [-6615.8, 2.6, -9343], fov: 54 }] },
    note: 'one patrol car, outside' },

  // 12, 19 and 20. FACE. Chad's face, still, in the ring of light. Frames 0 to 8 on twos: nothing at all (used twice: his answer to the party guest, and the
  // silence). Frame 9: the press, his hand, the glint; frames 9 to 28 on ones; 29 to 39 on twos. [merge: chad-hair, people-variety]
  { id: 'fn11-face', ...FN_VERT, car: 'rossini-scarlatta', frames: 40, seed: 3312, settings: FN_CHAD, time: 'night',
    onfoot: { venue: 'stoppage', hide: FN_BARE, crowd: 1, run: function* (w) {
      const h = w.h; w.friday(21.2); w.stand(w.at(25.35, 6.25), w.at(30, 6.35)); w.track.chad = 'me';
      const eye = w.by(1.14, -0.3, 1.36), look = w.by(0, -0.15, 1.72); w.clear(eye, w.me(), 0.8); w.lens(eye, look); w.ready(); yield { skip: 16 };
      for (let f = 0; f < 40; f++) { if (f === 9) w.note('press ' + h.fanPress()); yield { pace: f < 9 || f > 28 ? 2 : 1 }; }
    } }, note: 'the deadpan, and the exit' },

  // 21. JOG. The run to the car. The back lot, last light; the lens low by the wheel stop. Chad jogs at it down the side of the Rovente, and on
  // the doors branch the driver's door goes up like a wing as he comes within 2.4 m (car-door-walk.ts HOLD_M). 1.2 times real speed. `stick` moves
  // him through the page's own stepFrames. A Friday: nobody stands in this lane at this hour. [merge: doors for the wing, chad-hair. Without the doors
  // the same picture with the door shut]
  { id: 'fn13-jog', ...FN_VERT, car: 'rossini-scarlatta', frames: 30, seed: 3315, settings: FN_CHAD, time: 'sunset',
    onfoot: { venue: 'stoppage', hide: FN_BARE, run: function* (w) {
      const h = w.h, stick = { x: 0, y: 1, run: true }; w.clock('Fri', 16.6); w.oneChad();
      // measured from the car itself: the bay it stands in has moved before. n: the way its nose points; l: its left, the driver's side
      const car = h.lotWorld().driver, d0 = h.yourCar().door, door = [d0.x, d0.z]; let n = [Math.sin(car.face), Math.cos(car.face)], l = [n[1], -n[0]];
      if ((door[0] - car.x) * l[0] + (door[1] - car.z) * l[1] < 0) { n = [-n[0], -n[1]]; l = [-l[0], -l[1]]; }
      const by = (ahead, left) => [door[0] + n[0] * ahead + l[0] * left, door[1] + n[1] * ahead + l[1] * left], eye = by(4.94, 2.4), look = by(-1.12, -1.25), dir = Math.atan2(look[0] - eye[0], look[1] - eye[1]); let best = null;
      // the day that puts nobody of the car park's own people behind him or beside the car
      for (const day of ['Fri', 'Thu', 'Mon', 'Tue', 'Wed', 'Sat', 'Sun']) {
        w.clock(day, 16.6); const q = h.pos(), ox = q.x - q.lx, oz = q.z - q.lz;
        const folk = h.lotFolk().folk.map((f) => [f.x + ox, f.z + oz, f.kind === 'walk' ? 4 : 0.6]).concat((h.lotWorld()?.people ?? []).map((f) => [f.x, f.z, 4]));
        const seen = folk.filter((f) => { const d = w.dist([f[0], f[1]], eye); return d < 60 && Math.abs(w.turn(Math.atan2(f[0] - eye[0], f[1] - eye[1]) - dir)) < 0.36 + f[2] / Math.max(0.5, d); }).length;
        if (!best || seen < best.seen) best = { day, seen }; if (!seen) break;
      }
      w.clock(best.day, 16.6); w.note('the day ' + JSON.stringify(best));
      const at = w.stand(by(-5.5, 0), by(2, 0)); w.track.chad = 'me'; for (const n of w.guests()) if (n.v > 19 && w.dist(n.p, w.me()) < 60) h.sendHome(n.id); w.lens([eye[0], 1.3, eye[1]], [look[0], 1.4, look[1]]); w.ready(); yield { skip: 20 };
      w.note('the car ' + JSON.stringify({ car, door, n, from: at, off: +w.dist(at, by(-5.5, 0)).toFixed(2) }));
      yield { skip: 14, pace: 1.2, stick };                                   // up to speed: 4 m from the door on the first kept frame
      for (let f = 0; f < 30; f++) yield { pace: 1.2, stick };
      w.note('he stops ' + w.dist(w.me(), door).toFixed(2) + ' m from the door');
    } }, note: 'he runs to the car, and the wing goes up for him' },

  // 22. RUN. Shot 1's street, the same orange blossom, the last of the light: from behind, the Rovente whole in one lane and one patrol car whole in the
  // next, 9 m back. In the same lane the unit brakes and drops away; in the next it keeps its distance (both run in the game's own code). 1.5
  // times real speed. [merge: neon3 for the street; the shot works in today's build]
  { id: 'fn12a-run', ...FN_VERT, ...FN_CAR, ...FN_DUSK, mode: 'pursuit', street: 'Anaheim: Harbor Blvd', frames: 31, seed: 3313, clock: 2, pace: 1.5, tiles: [-7910, -9512],
    at: { city: [-7910, -9560, 0], s: 69, lane: 2, v: 16 }, unit: { back: 9, lane: 1, v: 16 },
    rig: { on: 'car', keys: [{ f: 0, at: [-3.0, 2.3, -24], look: [-1.6, 2.6, 4], fov: 38 }, { f: 30, at: [-3.2, 2.2, -22.8], look: [-2.0, 2.55, 4], fov: 38 }] },
    note: 'the getaway, one unit behind him' },
  // 23 and 24. PICTURE. From the front, both cars whole, the patrol car clear beside him with its bar lit; the last frame is the photograph.
  { id: 'fn12b-picture', ...FN_VERT, ...FN_CAR, ...FN_DUSK, mode: 'pursuit', street: 'Anaheim: Harbor Blvd', frames: 31, seed: 3314, clock: 6, pace: 1.5, tiles: [-7910, -9478],
    at: { city: [-7910, -9560, 0], s: 117, lane: 2, v: 16 }, unit: { back: 6.5, lane: 1, v: 16 },
    rig: { on: 'car', keys: [{ f: 0, at: [0.2, 1.5, 11.4], look: [-1.3, 1.2, -4], fov: 46 }, { f: 30, at: [0.2, 1.5, 10.4], look: [-1.3, 1.2, -4], fov: 46 }] },
    note: 'the police want a picture too' },
];
if (typeof PROMO_SHOTS !== 'undefined') PROMO_SHOTS.push(...FRIDAY_NIGHT);   // (capture.mjs reads PROMO_SHOTS)
