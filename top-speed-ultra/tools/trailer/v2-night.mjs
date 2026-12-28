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
function unit(portrait) {
  const select = (wide, tall) => portrait ? tall : wide;
  function take(name, frames, scene, ...track) {
    const rig = track.length ? { on: 'car', keys: track.map(([f, at, look, wide, tall]) => ({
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
    take('needle', 48, { ...launch, cam: 'cockpit', cruise: 44, wake: { at: -99 } },
      [0, [-0.29,0.99,-0.31], [-0.35,0.76,0.8], 40, 65],
      [47, [-0.33,1.03,-0.24], [-0.34,0.96,1.4], 53, 79]),
    take('launch', 96, { ...launch, cruise: 46, wake: { at: -99 } },
      [0, [0.51,0.32,-6.98], [0,0.97,2.8], 28, 57],
      [95, select([3.11,1.73,-9.33],[1.64,2.18,-11.4]), [0,1.44,2.4], 26, 48]),
    take('wheel', 72, arch,
      [0, [-2.12,0.18,-0.28], select([-0.82,0.74,1.59],[-0.82,0.95,1.59]), 31, 49],
      [71, [-2.32,0.26,-2.75], select([-0.93,1.85,1.48],[-0.93,2.58,1.48]), 40, 64]),
    take('crane', 96, { ...arch, at: { ...arch.at, s: 6.5, v: 19 } },
      [0, [-2.6,1.51,-6.22], [0,1.3,1.15], 47, 74],
      [43, select([-5.9,8,-11.6],[-2.03,8.6,-13.7]), [0,2.5,4.6], 54, 78],
      [95, select([-3,18,-23],[0,20,-17]), [0,5.1,8.6], 65, 82]),
    take('dive', 72, { ...ring, at: { ...ring.at, v: 28 } },
      [0, [0.45,6.9,-12.54], [0,0.6,6], 53, 74],
      [45, [0.32,1.06,-5.96], [0,1.4,4.6], 62, 78],
      [71, [0.12,0.34,-4.72], [0,1.52,4.91], 69, 86]),
    take('valet', 96, { tiles: [-6594,-9324], at: { city: [-6597,-9306,-2.95], s: 67.2, d: 0.2, v: 3 },
      drive: { brake: [[0,0.11],[38,0.25],[49,0]] }, door: [[0,0],[50,0],[84,1],[95,1]] },
      [0, [3.85,0.46,-6.2], [-0.65,1.38,0.65], 39, 73],
      [95, select([4.81,0.88,-4.15],[5.37,0.81,-5.32]), [-0.48,1.46,0.36], 41, 72]),
    // The cut up from black lands on a different scale of the same city.
    take('power', 96, { ...ring, at: { ...ring.at, v: 24 } },
      [0, [0.08,2.32,-7.1], [0,1.5,4.5], 49, 68],
      [95, select([3.4,13.3,-20.3],[1,14.3,-16.4]), [0,5.4,16], 54, 77]),
    // Use the Garage's live open-doors command and showroom, at full frame.
    take('wings', 72, { reveal: true, garage: true, revealFrom: select(3.45,3.90),
      revealTo: 5.55, doorFrame: 6, settle: 8, wake: undefined, start: 'I-405 North' }),
    take('exit', 60, { ...ring, at: { ...ring.at, v: 32 } },
      [0, select([-0.64,0.31,-5.51],[-0.32,0.37,-6.15]), [0,0.61,-1.12], 28, 61],
      [59, [0,0.55,-22.9], [0,1.85,-0.2], 23, 44]),
  ];
}
export const NIGHT = [...unit(false), ...unit(true)];
