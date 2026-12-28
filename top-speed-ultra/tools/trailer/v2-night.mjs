// After Dark. Coordinates in the car frame are right, up, forward in metres.
// Two negatives. The portrait unit changes the track, target and lens before
// rendering. All marks are in the merged road graph. No crops of the wide film.
import { AFTER_DARK } from './shots.mjs';

const car = 'rossini-scarlatta';
const settings = {
  car, owner: true, paint: 0x9c0c1a, cam: 'chase', hud: false,
  hide: AFTER_DARK[0].hide + ', .tag-hud, .tag-result',
  quality: 'ultra', warm: 0, settle: 30, promo: true, density: 'none', ghosts: false,
  clock: 3, wake: { at: 99 }, time: 'night', weather: 'rain', start: 'Anaheim: Harbor Blvd',
};
const launch = { time: 'sunset', weather: 'clear', start: 'I-405 North',
  at: { road: 'CA-73 North', s: 14225, lane: 1, v: 31 } };
const ring = { tiles: [-8090, -9210], at: { city: [-8222, -9205, 1.5708], lane: 1, v: 26 } };
const arch = { tiles: [-8000, -12800], at: { city: [-8039, -12779, 2.24], s: 9.8, lane: 1, v: 16.5 } };
const lamp = { tiles: [-8080, -9215], at: { city: [-8205, -9222, -1.5708], lane: 0, v: 0 } };
// The wide seat shot: the lens stands where the wheel is, so the wheel, its column and the arms are behind it.
const AT_THE_DISPLAY = `(g) => {
  const inside = g.car.interior, off = [inside.wheel];
  inside.group.traverse((o) => { if (['plastic', 'scarBlade', 'scarMark', 'anod', 'bronze'].includes(o.name)) off.push(o); });
  const update = g.updateCamera.bind(g), clear = () => { for (const o of off) o.visible = false; };
  g.updateCamera = (dt) => { update(dt); clear(); };
  clear();
  return { off: off.length };
}`;
// The wide showroom: the garage's own stage, car and doors. Out of a dark room on the beat a light runs from nose to
// tail and brings the room up; the table and the lens keep moving to the last frame. The film uses frames 6 to 77.
const SHOWROOM = `(g) => {
  const st = g.rv.stage, cam = st.camera, table = st.car.parent, own = st.pose, scene = st.scene;
  const suns = [], shiny = new Map(); let hemi, spot;
  scene.traverse((o) => {
    if (o.isHemisphereLight) hemi = o; else if (o.isDirectionalLight) suns.push(o); else if (o.isSpotLight) spot = o;
    let car = false; for (let p = o; p; p = p.parent) car ||= p === st.car;
    if (o.isMesh) for (const m of [o.material].flat()) if (m.envMapIntensity !== undefined && !shiny.has(m)) shiny.set(m, [m.envMapIntensity, car ? 1.7 : 0.5]);
  });
  const bars = scene.children.find((o) => o.isMesh && o.material.isMeshBasicMaterial);
  const rings = table.children.filter((o) => o.isMesh && o.material.isMeshBasicMaterial);
  cam.updateProjectionMatrix = Object.getPrototypeOf(cam).updateProjectionMatrix;
  const mix = (a, b, k) => a + (b - a) * k, ease = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  st.pose = (t, kind) => {
    const r = own(t, kind), f = g.__frame ?? 0, k = (f - 6) / 71, open = ease(6, 34, f), up = ease(9, 27, f), run = (f - 6) / 26;
    table.rotation.y = mix(-0.62, 0.16, k);
    cam.position.set(mix(-4.3, -5.9, k), mix(0.72, 1.32, k), mix(-6.5, -7.1, k));
    cam.fov = mix(23, 24.5, open); cam.lookAt(0.02, mix(0.55, 1.0, open), 0); cam.updateProjectionMatrix();
    hemi.intensity = 1.7 * up; suns[0].intensity = 3.8 * up; suns[1].intensity = 1.0 * up;
    for (const [m, [level, gain]] of shiny) m.envMapIntensity = level * gain * mix(0.06, 1, up);
    bars.material.color.setHex(0xffffff).multiplyScalar(1.5 * up);
    for (const o of rings) if (o.material.map) o.material.opacity *= mix(0.1, 1, up); else o.material.color.multiplyScalar(mix(0.1, 1, up));
    if (run >= 0 && run <= 1) {
      const z = -4.2 + 8.4 * run;
      spot.position.set(-2.2, 6.2, z - 1.2); spot.target.position.set(0, 0.6, z); spot.intensity = 260 * Math.sin(Math.PI * run);
    } else spot.intensity = 0;
    return { ...r, band: null };
  };
  return { suns: suns.length, shiny: shiny.size, rings: rings.length };
}`;
// The bare backs of the street-name and speed-limit plates across the road read as grey boxes. Every one of them uses the
// same point of the sign sheet (GridSigns.ts): fold those panels away for the shot, and keep the posts and the lettering.
const NO_SIGN_BACKS = `(g) => {
  g.probeOff = true;
  let n = 0;
  g.city.group.traverse((o) => {
    const P = o.isMesh && o.geometry.attributes.position, U = P && o.geometry.attributes.uv, I = o.geometry?.index;
    if (!U) return;
    let any = false;
    const count = I ? I.count : P.count, at = (i) => I ? I.getX(i) : i;
    for (let i = 0; i + 2 < count; i += 3) {
      const v = [at(i), at(i + 1), at(i + 2)];
      if (!v.every((k) => Math.abs(U.getX(k) - 1012 / 1024) < 1e-5 && Math.abs(U.getY(k) - (1 - 838 / 1024)) < 1e-5)) continue;
      const wide = Math.max(...v.map((k) => Math.hypot(P.getX(k) - P.getX(v[0]), P.getZ(k) - P.getZ(v[0]))));
      if (wide < 0.5) continue;
      for (const k of v.slice(1)) P.setXYZ(k, P.getX(v[0]), P.getY(v[0]), P.getZ(v[0]));
      any = true; ++n;
    }
    if (any) P.needsUpdate = true;
  });
  return { skyReflection: true, signBacks: n / 2 };
}`;
// The direction boards to Vega & Vinnie's (Claudina.ts COURT_GUIDES) stand without their name on this build: a black box.
// Fold the boards, their arrows and posts away for the shot. Metres in the city's own frame; nothing else is that near.
const NO_GUIDE_BOARDS = `(g) => {
  g.probeOff = true;
  const V = g.camera.position.constructor, q = new V(), city = g.city.group;
  const boards = [[-6548.63, -9234.65, -1.580, 0], [-6579.88, -9251.20, -2.399, 0.6], [-6590.52, -9335.07, -3.058, 1.2], [-6600.76, -9392.04, 0.013, 0]];
  const inside = (p) => boards.some(([x, z, approach, post]) => {
    const a = approach + Math.PI, c = Math.cos(a), s = Math.sin(a), dx = p.x - x, dz = p.z - z, u = dx * c - dz * s, v = dx * s + dz * c;
    return Math.abs(v) < 0.12 && (Math.abs(u) < 2.72 && p.y > 2.83 && p.y < 3.9 || Math.abs(u - post) < 0.07 && p.y > -0.3 && p.y < 3.9);
  });
  city.updateWorldMatrix(true, true);
  const back = city.matrixWorld.clone().invert(), done = new Set(), M = city.matrixWorld.constructor;
  let n = 0;
  city.traverse((o) => {
    const P = o.isMesh && o.geometry.attributes.position, I = o.geometry?.index;
    if (!P || o.isInstancedMesh || done.has(o.geometry)) return;
    done.add(o.geometry);
    const m = new M().multiplyMatrices(back, o.matrixWorld), count = I ? I.count : P.count, at = (i) => I ? I.getX(i) : i;
    let any = false;
    for (let i = 0; i + 2 < count; i += 3) {
      const v = [at(i), at(i + 1), at(i + 2)];
      if (!v.every((k) => inside(q.fromBufferAttribute(P, k).applyMatrix4(m)))) continue;
      for (const k of v) P.setXYZ(k, P.getX(v[0]), P.getY(v[0]), P.getZ(v[0]));
      any = true; ++n;
    }
    if (any) P.needsUpdate = true;
  });
  return { skyReflection: true, folded: n };
}`;
function unit(portrait) {
  const select = (wide, tall) => portrait ? tall : wide;
  function take(name, frames, scene, ...track) {
    const rig = track.length ? { on: 'car', ...(name === 'needle' && !portrait ? { hide: ['arms'] } : {}), keys: track.map(([f, at, look, wide, tall]) => ({
      f, at, look, fov: select(wide, tall),
    })) } : undefined;
    // Use the built-in sky reflection on wet streets. The live probe can
    // turn the entire car black on the software WebGL renderer.
    const page = scene.at?.city ? "(g) => { g.probeOff = true; return { skyReflection: true }; }" : undefined;
    return { ...settings, page, rig, ...scene, id: 'night-' + name + select('', '-v'), frames,
      seed: 27000 + name.charCodeAt(0), size: select('1920x1080','1080x1920'), dpr: select(1,2) };
  }
  return [
    // LED centres are at 618 mm on the 2.29 m tail. End below the shoulder,
    // so the honeycomb, black tunnels and the glow on the ground separate.
    take('blade', 72, { tiles: [-7650, -12935], at: { city: [-7716, -12917, 1.85], s: 52, lane: 1, v: 11 },
        drive: { brake: [[0, 0], [37, 0], [40, 0.26], [71, 0.26]] } },
      [0, [1.03,0.69,-3.13], [0.70,0.618,-2.28], 18, 42],
      [35, [0.93,0.55,-3.69], [0.54,0.56,-2.25], 21, 53],
      [71, select([0.54,0.39,-4.61],[0.34,0.45,-5.66]), [0,0.52,-2.17], 32, 68]),
    take('eye', 72, { ...lamp, drive: { stand: true }, lamps: [[0,0],[20,0],[26,0.68],[71,0.68]] },
      [0, [-1.32,0.59,3.54], [-0.7,0.53,2.10], 21, 47],
      [71, select([-2.84,0.33,2.39],[-2.45,0.42,3.61]), [-0.83,0.5,1.64], 37, 63]),
    // Wide: four frames of head room, because the display shows 0 on the first. It never falls: 86 mph at the cut in, 136 at the cut out.
    portrait ? take('needle', 48, { ...launch, cam: 'cockpit', cruise: 44, wake: { at: -99 } },
      [0, [-0.29,0.99,-0.31], [-0.35,0.76,0.8], 40, 65],
      [47, [-0.33,1.03,-0.24], [-0.34,0.96,1.4], 53, 79])
      : take('needle', 52, { ...launch, at: { ...launch.at, v: 36 }, cam: 'cockpit', cruise: 80, wake: { at: -99 }, page: AT_THE_DISPLAY },
      [0, [-0.25,0.87,0.29], [-0.20,0.74,1.2], 46],
      [51, [-0.25,0.83,0.41], [-0.20,0.665,1.2], 47]),
    take('launch', 96, { ...launch, cruise: 46, wake: { at: -99 } },
      [0, [0.51,0.32,-6.98], [0,0.97,2.8], 28, 57],
      [95, select([3.11,1.73,-9.33],[1.64,2.18,-11.4]), [0,1.44,2.4], 26, 48]),
    take('wheel', 72, { ...arch, ...select({ page: NO_SIGN_BACKS }, {}) },
      [0, [-2.12,0.18,-0.28], select([-0.82,0.74,1.59],[-0.82,0.95,1.59]), 31, 49],
      [71, [-2.32,0.26,-2.75], select([-0.93,1.85,1.48],[-0.93,2.58,1.48]), 40, 64]),
    take('crane', 96, { ...arch, ...select({ page: NO_SIGN_BACKS }, {}), at: { ...arch.at, s: 6.5, v: 19 } },
      [0, [-2.6,1.51,-6.22], [0,1.3,1.15], 47, 74],
      [43, select([-5.9,8,-11.6],[-2.03,8.6,-13.7]), [0,2.5,4.6], 54, 78],
      [95, select([-3,18,-23],[0,20,-17]), [0,5.1,8.6], 65, 82]),
    take('dive', 72, { ...ring, ...select({ page: NO_SIGN_BACKS }, {}), at: { ...ring.at, v: 28 } },
      [0, [0.45,6.9,-12.54], [0,0.6,6], 53, 74],
      [45, [0.32,1.06,-5.96], [0,1.4,4.6], 62, 78],
      [71, [0.12,0.34,-4.72], [0,1.52,4.91], 69, 86]),
    take('valet', 96, { ...select({ page: NO_GUIDE_BOARDS }, {}), tiles: [-6594,-9324], at: { city: [-6597,-9306,-2.95], s: 67.2, d: 0.2, v: 3 },
      drive: { brake: [[0,0.11],[38,0.25],[49,0]] }, door: [[0,0],[50,0],[84,1],[95,1]] },
      [0, [3.85,0.46,-6.2], [-0.65,1.38,0.65], 39, 73],
      [95, select([4.81,0.88,-4.15],[5.37,0.81,-5.32]), [-0.48,1.46,0.36], 41, 72]),
    // The cut up from black lands on a different scale of the same city.
    take('power', 96, { ...ring, ...select({ page: NO_SIGN_BACKS }, {}), at: { ...ring.at, v: 24 } },
      [0, [0.08,2.32,-7.1], [0,1.5,4.5], 49, 68],
      [95, select([3.4,13.3,-20.3],[1,14.3,-16.4]), [0,5.4,16], 54, 77]),
    // Use the Garage's live open-doors command and showroom, at full frame.
    portrait ? take('wings', 72, { reveal: true, garage: true, revealFrom: select(3.45,3.90),
      revealTo: 5.55, doorFrame: 6, settle: 8, wake: undefined, start: 'I-405 North' })
      : take('wings', 78, { reveal: true, garage: true, revealFrom: 5.0, revealTo: 5.55, doorFrame: 6, settle: 8,
      wake: undefined, start: 'I-405 North', page: SHOWROOM }),
    take('exit', 60, { ...ring, ...select({ page: NO_SIGN_BACKS }, {}), at: { ...ring.at, v: 32 } },
      [0, select([-0.64,0.31,-5.51],[-0.32,0.37,-6.15]), [0,0.61,-1.12], 28, 61],
      [59, [0,0.55,-22.9], [0,1.85,-0.2], 23, 44]),
  ];
}
export const NIGHT = [...unit(false), ...unit(true)];
