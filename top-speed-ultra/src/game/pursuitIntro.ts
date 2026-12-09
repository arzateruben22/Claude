// Pursuit's intro (owner, 2026-12-07: "a 3 second animation of the cops chasing us when we click pursuit", both shots,
// "Showing both cars"; owner-refs/briefs/pursuit-intro-2026-12-07.md). Two shots cut together in the game's own scene:
//   1. from in front of the player's car, low, on the lane line, looking back: the car coming at the camera, the
//      patrol car whole in frame in the next lane behind it, closing (SHOT1 seconds);
//   2. from behind the patrol car: the camera holds a moment, then sweeps forward past it to the player's car and
//      settles into the driving view the player has chosen (SHOT2 seconds), the HUD fading in from HUD_AT.
// Nothing here touches the run: Game draws the player's car and the traffic back along the road (the run's start state
// is already made and is put back exactly at control), and the patrol car is Traffic's ghost, drawn only.
// The numbers are per orientation: a phone held upright has a narrow view, so its first shot stacks the cars in depth
// and its second stands further back and higher, to keep both cars whole in frame.
import * as THREE from 'three';

export const INTRO = {
  LEAD: 0.35,        // under the loading screen's fade (App: LEAVE_MS): the shot is already running as it clears
  SHOT1: 1.2, SHOT2: 1.8, TOTAL: 3.0,
  HOLD2: 0.3,        // shot 2 holds behind the patrol car this long before the sweep
  HUD_AT: 2.0,       // the HUD starts to fade in
  STILL: 1.6,        // reduced motion: one still frame with the lights lit, this long, then the driving view
  FLASH: 0.5,        // a retry: the lights' flash over the first half second of the run (no camera, control at once)
};
export type IntroKind = 'full' | 'still' | 'flash';
export type IntroPhase = IntroKind | 'hud' | 'off';

const ease = (k: number) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** how far behind the player's car the patrol car is at intro time t (centre to centre, m): closing through shot 1,
 *  dropping back through shot 2 as the player pulls away (it is clear of the driving view when control comes) */
export function copGap(t: number) {
  if (t <= INTRO.SHOT1) return mix(11.5, 8.5, ease((t + INTRO.LEAD) / (INTRO.SHOT1 + INTRO.LEAD)));
  const k = (t - INTRO.SHOT1) / INTRO.SHOT2;
  return mix(8.5, 17, k * k);
}

export interface IntroCam { p: THREE.Vector3; look: THREE.Vector3; fov: number; w: number; shot: 1 | 2 }
const L = new THREE.Vector3(), D = new THREE.Vector3();

/** the intro's camera at time t: where it stands, what it looks at, its field of view, and `w`, how far (0..1) it has
 *  handed over to the driving camera (shot 2's sweep). P and C: the player's car and the patrol car in the scene; F: the
 *  player's heading (unit, level). */
export function introCam(t: number, portrait: boolean, P: THREE.Vector3, C: THREE.Vector3, F: THREE.Vector3, out: IntroCam): IntroCam {
  // the patrol car's side of the player's car (level, across the road)
  D.copy(C).sub(P); D.y = 0;
  L.copy(D).addScaledVector(F, -D.dot(F));
  const lat = L.length();
  if (lat > 0.2) L.multiplyScalar(1 / lat); else L.set(F.z, 0, -F.x);
  if (t < INTRO.SHOT1) {
    const k = ease((t + INTRO.LEAD) / (INTRO.SHOT1 + INTRO.LEAD));
    // (an upright phone: the camera stands over the player's own lane, a little toward the patrol car, so the two cars
    // stack one behind the other in the tall frame instead of side by side in its narrow width; from 13.5 m on the lane
    // line they were small, 2026-12-07)
    const ahead = portrait ? mix(10.6, 9.7, k) : mix(9.5, 6.4, k);
    out.p.copy(P).addScaledVector(F, ahead).addScaledVector(L, portrait ? Math.min(0.75, lat * 0.25) : Math.max(1.3, lat * 0.5)); out.p.y = P.y + (portrait ? 1.15 : 0.5);
    out.look.copy(P).addScaledVector(D, portrait ? 0.27 : 0.42); out.look.y = P.y + (portrait ? 0.6 : 0.72);
    out.fov = portrait ? 60 : 36; out.w = 0; out.shot = 1;
    return out;
  }
  const u = t - INTRO.SHOT1, hold = Math.min(1, u / INTRO.SHOT2);
  const behind = (portrait ? 10.5 : 6.6) - hold * 1.2;
  out.p.copy(C).addScaledVector(F, -behind).addScaledVector(L, -1.05); out.p.y = C.y + (portrait ? 2.2 : 1.6);
  out.look.copy(C).addScaledVector(D, portrait ? -0.3 : -0.5).addScaledVector(F, 2); out.look.y = P.y + 0.8;
  out.fov = portrait ? 66 : 42; out.w = ease((u - INTRO.HOLD2) / (INTRO.SHOT2 - INTRO.HOLD2)); out.shot = 2;
  return out;
}
