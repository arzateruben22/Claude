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
