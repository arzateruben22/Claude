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
const AD = { car: 'oc-hyper', quality: 'ultra', cam: 'chase', hud: false, hide: AD_HUD, warm: 0, settle: 24, promo: true };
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
  { id: 'ad7-eyes', ...AD, ...NIGHT_RAIN, frames: 75, seed: 1207, wake: { at: 0.40 }, size: '2240x1260', clip: [160, 90, 1920, 1080], tiles: [-8080, -9215],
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
    at: { city: [-6597, -9306, -2.95], s: 69.7, d: 0.2, v: 3 }, drive: { brake: [[0, 0.17], [32, 0]] }, door: [[0, 0], [30, 0], [57, 1], [74, 1]],
    rig: { on: 'car', hide: ['arms', 'plaque'], dry: 2.6, keys: [{ f: 0, at: [0.06, 0.91, -0.28], look: [-1.5, 0.87, 0.36], fov: 50 }, { f: 74, at: [-0.04, 0.92, -0.24], look: [-1.5, 0.88, 0.30], fov: 50 }] },
    note: 'the last metre, then the door goes up on the bar, from inside the car' },
  // 9b. ARRIVAL, no door: the fallback. The same last metre from outside, behind the right rear corner; it stops, the brake light goes out,
  // and it stays shut. It needs no merge.
  { id: 'ad9b-arrival', ...AD, ...NIGHT_RAIN, frames: 75, seed: 1209, wake: { at: 99 }, size: '1920x1080', tiles: [-6594, -9324],
    at: { city: [-6597, -9306, -2.95], s: 67.2, d: 0.2, v: 3 }, drive: { brake: [[0, 0.17], [32, 0]] },
    rig: { on: 'car', keys: [{ f: 0, at: [3.9, 0.78, -5.3], look: [-2.6, 1.55, 1.7], fov: 38 }, { f: 74, at: [4.5, 1.0, -4.9], look: [-2.8, 1.75, 1.5], fov: 37 }] },
    note: 'fallback for ad9-door: the car arrives, no door' },
  // 10. THE SIGN. The city says the title: the 22 m board on the tower west of Harbor, OC ULTRA / DRIVE THE NIGHT
  // (Neon.ts BOARDS[0], placed by TowerSigns.ts), the orange blossom whole in the sky beside it. A slow rise of 2 m; the
  // neon's clock is set so the hologram hummingbird crosses the gap between the two.
  { id: 'ad10-sign', ...AD, ...NIGHT_RAIN, clock: 19.5, frames: 45, seed: 1210, wake: { at: 99 }, size: '1920x1080', tiles: [-7920, -9000],
    at: { city: [-7891, -8752, 3.1416], lane: 1, v: 0 }, drive: { stand: true }, lamps: [[0, 0], [44, 0]],
    rig: { on: 'city', keys: [{ f: 0, at: [-7964, 15.2, -8838], look: [-7972, 48.4, -8950], fov: 26 }, { f: 44, at: [-7964, 17.4, -8839.2], look: [-7972, 49.0, -8950], fov: 26 }] },
    note: 'OC ULTRA / DRIVE THE NIGHT, in the game' },
];
