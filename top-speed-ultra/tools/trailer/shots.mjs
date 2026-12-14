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
