// Standing postures use simulation time. A distant guest can miss several
// frames without repeating the first beat or consuming a different random seed.
import { Quaternion, Vector3 } from 'three';
import { B } from './body';
import { DEG } from './math';

const scratch = new Quaternion(), X = new Vector3(1,0,0), Y = new Vector3(0,1,0), Z = new Vector3(0,0,1);
function add(q: Quaternion, axis: Vector3, angle: number) {
  q.multiply(scratch.setFromAxisAngle(axis, angle * DEG));
}
function ramp(x: number) {
  return x <= 0 ? 0 : x >= 1 ? 1 : x*x*(3-2*x);
}
function envelope(t: number, rise: number, hold: number, release: number) {
  return ramp(t/rise) * (1-ramp((t-rise-hold)/release));
}

/** Each change of support has a short transfer, an overshoot and a long rest.
 * Adjacent intervals differ by up to 4.4 s. Both feet remain solved in world space. */
export function settle(q: Quaternion[], root: Vector3, ph: number[], t: number, k: number) {
  if (k < 0.0001) return;
  const period = 9.7 + ph[2]*0.82;
  const clock = t + ph[3]*3.1;
  const n = Math.floor(clock/period);
  const u = clock - n*period - 2.25 - 2.2*Math.sin(n*1.71 + ph[7]);
  const side = n%2 ? 1 : -1;
  const transfer = ramp(u/(1.12 + ph[0]*.06)), sway = k*side*(2*transfer-1);
  const ease = 4*transfer*(1-transfer)*k;
  root.x += .031*sway + .002*Math.sin(.79*t+ph[8])*k;
  root.y -= .003*k + .005*ease;
  root.z += .008*sway + .009*ease + .003*Math.sin(.58*t+ph[6])*k;
  // Lift the loaded hip, let the opposite knee soften. Counter-rotate the rib
  // cage with a slight delay so the eyes stay nearly level throughout.
  const lag = k*side*(2*ramp((u-.13)/(1.12+ph[0]*.06))-1);
  add(q[B.hips], Z, 2.3*sway);
  add(q[B.hips], Y, 1.4*sway);
  add(q[B.spine], Z, -1.6*lag);
  add(q[B.chest], Z, -.85*lag);
  add(q[B.chest], Y, -2.1*lag);
  add(q[B.head], Z, -.52*lag);
  add(q[B.armL], Z, 1.3*lag);
  add(q[B.armR], Z, 1.3*lag);
}

/** Empty-handed acts. Prop-specific clips and the venue grip take priority.
 * The eyes orient first, then the trunk, then the wrist. */
export function socialAct(t: number, slot: number) {
  return (Math.floor(t / 18)*5 + slot) % 6;
}
export function socialStart(ph: number[], epoch: number) {
  return epoch*18 + 6.5 + 5.8*Math.sin(epoch*1.83+ph[9]);
}
export function fidget(q: Quaternion[], ph: number[], t: number, k: number, left: Vector3, right: Vector3, looking: boolean, slot: number, sinceStop: number) {
  if (k < .001) return;
  const clock = slot < 0 ? t + ph[10]*3.9 : t, period = slot < 0 ? 13.7 + .64*ph[8] : 18;
  const n = Math.floor(clock/period);
  const u = slot < 0 ? clock - n*period - 3.1 - 3*Math.sin(n*2.1+ph[9]) : clock - socialStart(ph,n);
  // Do not enter a scheduled scratch or cuff check halfway through it
  // when a walk ends. First let the arms hang after the settling step.
  if (u < 0 || u > 3.8 || u+.65 > sinceStop) return;
  const act = slot < 0 ? (n*5 + Math.floor(ph[6]*10))%6 : socialAct(clock,slot);
  const side = Math.sin(n*1.8+ph[5]) > 0 ? 1 : -1;
  const gaze = looking ? 0 : k*envelope(u,.32,1.43,.8);
  const load = k*envelope(u-.18,.55,1.25,.78);
  const reach = k*envelope(u-.29,.63,.9,.82);
  const curl = k*envelope(u-.42,.55,1,.71);
  const arm = q[side > 0 ? B.armL : B.armR], fore = q[side > 0 ? B.foreL : B.foreR];
  const flex = side > 0 ? left : right, hand = q[side > 0 ? B.handL : B.handR];
  if (act === 0) {
    // A brief glance across the room and back.
    add(q[B.head], Y, side*23*gaze);
    add(q[B.neck], Y, side*9*load);
    add(q[B.chest], Y, side*5*reach);
    add(q[B.head], X, -3*gaze);
  } else if (act === 1) {
    // A shoulder roll with a breath out.
    add(q[side>0?B.clavL:B.clavR], Z, side*9*load);
    add(q[side>0?B.clavL:B.clavR], Y, side*6*reach);
    add(q[B.head], Z, side*6*gaze);
    add(arm, X, 11*reach);
    add(fore, flex, -12*curl);
  } else if (act === 2) {
    // Check a cuff, turning the wrist to see the inner seam.
    add(q[B.head], X, 21*gaze);
    add(q[B.head], Y, side*12*gaze);
    add(q[B.spine], X, 4*load);
    add(arm, X, -25*reach);
    add(arm, Y, -side*34*reach);
    add(fore, flex, -76*curl);
    add(hand, Y, side*28*curl);
  } else if (act === 3) {
    // Loosen a wrist and let the fingers hang.
    add(q[B.head], X, 12*gaze);
    add(q[B.head], Y, side*21*gaze);
    add(arm, X, -14*reach);
    add(arm, Z, side*5*reach);
    add(fore, flex, -27*curl);
    add(hand, X, (8+11*Math.sin(10*u))*curl);
  } else if (act === 4) {
    // Short side stretch.
    add(q[B.head], Z, -side*8*gaze);
    add(q[B.chest], Z, -side*4*load);
    add(q[B.spine], X, -3*load);
    add(arm, X, 12*reach);
    add(arm, Z, side*8*reach);
    add(hand, X, -8*curl);
  } else {
    // Adjust the temple, then drop the elbow before letting the hand fall.
    add(q[B.head], Z, -side*5*gaze);
    add(q[B.head], X, 8*gaze);
    add(arm, Z, side*14*reach);
    add(arm, X, -73*reach);
    add(arm, Y, -side*12*reach);
    add(fore, flex, -106*curl);
    add(hand, X, (-6+4*Math.sin(10*u))*curl);
    add(hand, Y, -side*6*curl);
  }
}
