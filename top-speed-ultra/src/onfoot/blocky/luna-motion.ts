// What moves on Luna besides her: the skirt's cloth, the lengths of her hair, and a walk that fits heels (owner, 2026-12-22;
// brief owner-refs/briefs/luna-2026-12-22.md: "the skirt must swing when she walks and behave when she sits, drives and gets out
// of a car"). The cloth is sixteen small weights on springs (eight round her, at mid length and at the hem), kept off her thighs,
// laid over her lap on a seat and tucked under her behind; the hair is five pendulums that never pass through her. All of it runs
// on the processor in a few microseconds, through extra bones on the same one skinned mesh.
import * as THREE from 'three';
import { B } from '../people/body';
import type { V3 } from './geo';
import { ease as smooth, between as lerp } from './sculpt';
import { clamp } from './luna-head';
import { PLEATS, skirtAt } from './luna-body';
import { turnTo } from './figure-hands';

export const DIRS = 8, HAIRS = 5;
/** how far below the belt the cloth's weights are: where it leaves the belt, mid length, the hem */
const D0 = 0.03, D1 = 0.24, D2 = 0.465;
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _t = V(), _x = V(), _u = V(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _m3 = new THREE.Matrix4();
const MID = Array.from({ length: DIRS }, V), HEM = Array.from({ length: DIRS }, V);
/** the cloth over a thigh that comes up as she gets on or off a seat (2026-12-28): how much more up than out it is pushed, the steepest
 *  it lies, how far its front goes over to the higher knee, and how far over sloping thighs it is laid,
 *  and how much clearer of them it is held while they move (m) */
const KNEE = 0.385, DROP = 0.8, LIFT = 2, TILT = 0.85, SHIFT = 0.03, TOP = 0.05, MORE = 0.024;
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0);

export interface MotionFit { belt: number; hem: number; hips: V3; chest: V3; chin: number; u: number; thighL: V3; shinL: V3; armR: V3; /** she wears trousers: no skirt to rest a hand on */ bare?: boolean }
/** the skirt laid over a lap, front to back round one side: mid length then hem, each how far along her thighs, how far aside
 *  and how far over the hips' joints (m). It lies on her legs, falls at their sides and is tucked under her behind */
const LAP = [[0.23, 0, 0.074, 0.44, 0, 0.035], [0.215, 0.09, 0.066, 0.43, 0.09, 0.015], [0.055, 0.15, 0.018, 0.32, 0.12, -0.04], [-0.065, 0.135, -0.03, 0.18, 0.11, -0.085], [-0.12, 0, -0.03, 0.12, 0, -0.095]];
/** seated, each hand on its own thigh: how far along it the wrist is and how far aside, which way the elbow and the fingers point */
const REST = { along: 0.205, aside: 0.088, elbow: [0.45, -0.6, -1] as V3, turn: 0.2, wrist: 0.024, tips: 0.024 };
/** the hand on her hip: where the wrist is, which way the elbow, the fingers and the hand's back point (her right; metres) */
const HIP = { at: [-0.15, 1.066, 0.05] as V3, elbow: [-1, -0.05, -0.28] as V3, fingers: [0.88, 0.1, 0.42] as V3, back: [-0.42, 0.42, 0.8] as V3 };
interface Weight { p: THREE.Vector3; v: THREE.Vector3; rest: THREE.Vector3; to: THREE.Vector3 }
const weight = (p: V3): Weight => ({ p: V(), v: V(), rest: new THREE.Vector3(...p), to: V() });

/** the extra bones and what they hang from */
export class LunaMotion {
  readonly bones: THREE.Bone[] = [];
  private upper: { bone: THREE.Bone; at: THREE.Vector3; dir: THREE.Vector3; w: Weight }[] = [];
  private lower: { bone: THREE.Bone; dir: THREE.Vector3; w: Weight }[] = [];
  private hair: { bone: THREE.Bone; at: THREE.Vector3; len: number; w: Weight; front: boolean; side: number }[] = [];
  private started = false; private lap = 0; private hip = 0; private still = 0;
  private last = V(); private sw = 0; private dsw = 0; private hipX = 0;
  /** the first of the skirt's bones and of the hair's, in the skeleton */
  readonly skirt0: number; readonly hair0: number;

  /** how far her right hand is on her hip */
  get onHip() { return this.hip; }

  constructor(private sk: { bones: THREE.Bone[]; rest: THREE.Vector3[] }, private y: MotionFit) {
    const n0 = sk.bones.length; this.skirt0 = n0;
    const add = (name: string, parent: THREE.Bone, at: THREE.Vector3) => { const b = new THREE.Bone(); b.name = name; b.position.copy(at); parent.add(b); this.bones.push(b); return b; };
    const hips = sk.bones[B.hips], H = new THREE.Vector3(...y.hips), at = (k: number, d: number) => { const p = skirtAt((k / DIRS) * Math.PI * 2, d, y.belt), l = Math.hypot(p[0], p[2]), r = l * 0.97; return new THREE.Vector3((p[0] / l) * r, p[1], (p[2] / l) * r).sub(H); };
    for (let k = 0; k < DIRS; k++) { const a = at(k, D0), m = at(k, D1); this.upper.push({ bone: add(`skirt${k}`, hips, a), at: a, dir: m.clone().sub(a).normalize(), w: { p: V(), v: V(), rest: m, to: V() } }); }
    for (let k = 0; k < DIRS; k++) { const m = at(k, D1), e = at(k, D2); this.lower.push({ bone: add(`hem${k}`, hips, m), dir: e.clone().sub(m).normalize(), w: { p: V(), v: V(), rest: e, to: V() } }); }
    for (const row of [this.upper, this.lower]) row.forEach((b, k) => {
      const t = row[(k + 1) % DIRS].w.rest.clone().sub(row[(k + DIRS - 1) % DIRS].w.rest), d = b.w.rest.clone().sub(row === this.upper ? this.upper[k].at : this.upper[k].w.rest);
      this.size.push([t.length(), d.length()]); this.frames.push(this.frame(t.normalize(), d.normalize(), new THREE.Matrix4()).invert()); this.home.push(b.bone.position.clone()); b.bone.matrixAutoUpdate = false; b.bone.updateMatrix();
    });
    this.hair0 = n0 + this.bones.length;
    const chest = sk.bones[B.chest], C = new THREE.Vector3(...y.chest), px = (x: number, yy: number, z: number) => new THREE.Vector3(x * y.u, y.chin + yy * y.u, z * y.u).sub(C);
    for (const [name, x, z, tx, ty, tz, f] of [['tressL', 60, 36, 70, -150, 64, 1], ['tressR', -58, 36, -42, -155, 72, 1], ['hairL', 62, -70, 58, -160, -92, 0], ['hairC', 0, -95, 0, -172, -104, 0], ['hairR', -62, -70, -58, -160, -92, 0]] as const) {
      const a = px(x, 6, z), e = px(tx, ty, tz); this.hair.push({ bone: add(name, chest, a), at: a, len: a.distanceTo(e), w: { p: V(), v: V(), rest: e, to: V() }, front: !!f, side: Math.sign(x) });
    }
    void weight;
  }

  /** the bones a skirt point follows: the hips at the belt, then the two nearest of the eight round her, upper and hem */
  skirtInfluence(p: V3): [number, number][] {
    const q = (Math.atan2(p[0], p[2]) / (Math.PI * 2) + 1) % 1, d = this.y.belt - p[1], f = q * DIRS, k = Math.floor(f) % DIRS, t = f - Math.floor(f), low = smooth(0.15, 0.33, d), hip = 1 - smooth(0.004, 0.085, d), up = (1 - low) * (1 - hip), k2 = (k + 1) % DIRS;
    const all: [number, number][] = [[B.hips, hip], [this.skirt0 + k, up * (1 - t)], [this.skirt0 + k2, up * t], [this.skirt0 + DIRS + k, low * (1 - t)], [this.skirt0 + DIRS + k2, low * t]];
    return all.filter((e) => e[1] > 0.002).sort((a, b) => b[1] - a[1]).slice(0, 4);
  }
  /** a point of the hair, in the picture's pixels: the head above the chin, below it the pendulum it hangs with */
  hairInfluence(p: V3): [number, number][] {
    const w = smooth(42, -34, p[1]); if (w < 0.004) return [[B.head, 1]];
    if (p[2] > 12) { const h = this.hair0 + (p[0] > 0 ? 0 : 1); return [[B.head, 1 - w], [h, w]]; }
    const s = clamp(p[0] / 62, -1, 1), side = Math.abs(s); return ([[B.head, 1 - w], [this.hair0 + 3, w * (1 - side)], [this.hair0 + (s > 0 ? 2 : 4), w * side]] as [number, number][]).filter((e) => e[1] > 0.002);
  }

  /** heels: the hips turn with the leading leg, dip on the side of the leg that swings and ride over the one she stands on, the
   *  shoulders against them; her arms clear of the skirt. Runs after the animator, which then sets her feet again (`feet`) */
  walk(dt: number, g: { speed: number; run: number; sit: number; moving: boolean; transit?: unknown }, feet: (shift: number) => void) {
    const b = this.sk.bones, st = 1 - g.sit, k = clamp(g.speed / 1.1) * st * (1 - 0.6 * g.run), lead = (q: THREE.Quaternion) => -2 * Math.atan2(q.x, q.w);
    const sw = clamp((lead(b[B.thighL].quaternion) - lead(b[B.thighR].quaternion)) / 0.75, -1, 1) * k;
    if (dt > 1e-4) { const d = clamp((sw - this.sw) / dt / 7, -1, 1), e = 1 - Math.exp(-dt / 0.07); this.dsw += (d - this.dsw) * e; this.sw = sw; }
    const turn = 0.105 * this.sw, dip = 0.085 * this.dsw * k; this.hipX = -0.014 * this.dsw * k;
    // (her weight on one hip as she stands; the arms a little out, over the skirt)
    const bent = (i: number) => 2 * Math.acos(Math.min(1, Math.abs(b[i].quaternion.w))), out = 0.17 * st, oL = out * (1 - smooth(0.55, 1.15, bent(B.foreL))), oR = out * (1 - smooth(0.55, 1.15, bent(B.foreR))), rot = (i: number, ax: THREE.Vector3, a: number) => { if (Math.abs(a) > 1e-5) b[i].quaternion.multiply(_q.setFromAxisAngle(ax, a)); }, Z = _c.set(0, 0, 1);
    rot(B.armL, Z, oL); rot(B.armR, Z, -oR); rot(B.handL, Z, -oL * 0.55); rot(B.handR, Z, oR * 0.55);
    // (seated, her knees together)
    if (g.sit > 0.01) for (const [i, s] of [[B.thighL, -1], [B.thighR, 1]]) b[i].quaternion.premultiply(_q.setFromAxisAngle(UP, s * 0.18 * smooth(0.2, 1, g.sit)));
    if (k > 0.01) {
      rot(B.hips, UP, -turn); rot(B.hips, Z, -dip); rot(B.spine, Z, dip * 0.75); rot(B.chest, Z, dip * 0.45); rot(B.spine, UP, turn * 0.7); rot(B.chest, UP, turn * 0.75); rot(B.neck, UP, -turn * 0.3); rot(B.neck, Z, -dip * 0.2);
      feet(this.hipX);
    }
  }

  /** standing about with nothing else to do, a hand on her hip, as in the owner's picture; `w` 0 lets it down again */
  stand(dt: number, idle: boolean, feet: (shift: number) => void) {
    this.still = idle ? this.still + dt : 0; const goal = this.still > 0.7 ? 1 : 0; this.hip += clamp(goal - this.hip, -dt / 0.45, dt / 0.8); if (this.hip < 0.002) return;
    const b = this.sk.bones, w = smooth(0, 1, this.hip);
    // (her weight on her left leg: that hip out and up, the shoulders level over it)
    const Z0 = new THREE.Vector3(0, 0, 1), lean = (i: number, a: number) => b[i].quaternion.multiply(_q.setFromAxisAngle(Z0, a * w)); lean(B.hips, 0.055); lean(B.spine, -0.05); lean(B.chest, -0.03); lean(B.neck, 0.02); feet(0.026 * w);
    const S = this.y.armR, T = _a.set(HIP.at[0] - S[0], HIP.at[1] - S[1], HIP.at[2] - S[2]), l1 = b[B.foreR].position.length(), l2 = b[B.handR].position.length(), d = Math.min(T.length(), l1 + l2 - 0.002), t = T.normalize(), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const pole = _b.set(...HIP.elbow), E = _c.copy(t).multiplyScalar(a).addScaledVector(_d.copy(pole).addScaledVector(t, -pole.dot(t)).normalize(), h), d1 = E.clone().normalize(), d2 = t.clone().multiplyScalar(d).sub(E).normalize(), f1 = d2.clone().addScaledVector(d1, -d2.dot(d1)).normalize();
    // (each part's way down it at rest, and its front, onto the same two now)
    const D = b[B.foreR].position.clone().normalize(), turn = turnTo;
    const Z = new THREE.Vector3(0, 0, 1), q1 = turn(D, Z, d1, f1), q3 = turn(D, new THREE.Vector3(-1, 0, 0), new THREE.Vector3(...HIP.fingers).normalize(), new THREE.Vector3(...HIP.back)), hinge = turn(D, Z, d2, f1.clone().addScaledVector(d1, -1)), roll = turn(D, new THREE.Vector3(-1, 0, 0), d2, new THREE.Vector3(...HIP.back)), q2 = hinge.clone().slerp(roll, 0.6);
    b[B.armR].quaternion.slerp(q1, w); b[B.foreR].quaternion.slerp(q1.clone().invert().multiply(q2), w); b[B.handR].quaternion.slerp(q2.clone().invert().multiply(q3), w);
  }

  /** seated, both hands at rest on her lap: on top of the cloth as it lies there now (or of her trousers), the fingers along her
   *  thighs. Until 2026-12-22 they were left where the shared pose has them, and the fingers went through the lace. After the cloth */
  private hands(w: number, hips: THREE.Bone, chest: THREE.Bone, F: THREE.Vector3, side: THREE.Vector3, hl: THREE.Vector3, hr: THREE.Vector3, len: number, scale: number) {
    const b = this.sk.bones, inv = new THREE.Matrix4(), rot = new THREE.Quaternion(), into = (v: THREE.Vector3) => v.applyQuaternion(rot).normalize(), up = V().crossVectors(F, side).normalize(); if (up.y < 0) up.negate();
    const on: [number, number, number][] = []; if (!this.y.bare) { const o = V(); for (const r of this.probes) { let tot = 0; o.set(0, 0, 0); for (const e of r.L) { o.addScaledVector(_t.copy(r.p).applyMatrix4(this.skin[e.i]), e.w); tot += e.w; } o.addScaledVector(r.p, 1 - tot).applyMatrix4(hips.matrixWorld); on.push([o.x, o.y, o.z]); } }
    for (const [A, E, H, s, from] of [[B.armL, B.foreL, B.handL, 1, hl], [B.armR, B.foreR, B.handR, -1, hr]] as const) {
      // how high what is under her hand comes, at the wrist and at the finger tips: her leg, or the cloth's folds over it
      (b[A].parent ?? chest).updateWorldMatrix(false, false); inv.copy((b[A].parent ?? chest).matrixWorld).invert(); rot.setFromRotationMatrix(inv);
      let near = lerp(0.083, 0.06, REST.along / len), tips = lerp(0.083, 0.06, (REST.along + 0.13) / len); const O = V().copy(hl).add(hr).multiplyScalar(0.5);
      for (const p of on) { const d = _a.set(...p).sub(O), a = d.dot(F) / scale, x = d.dot(side) / scale - s * REST.aside, h = d.dot(up) / scale + 0.014; if (x * s > 0.055 || x * s < -0.08 || a < REST.along - 0.045 || a > REST.along + 0.2 || h > 0.15) continue; if (a < REST.along + 0.07) near = Math.max(near, h); if (a > REST.along + 0.03) tips = Math.max(tips, h); }
      void from; const wrist = O.addScaledVector(F, REST.along * scale).addScaledVector(side, s * REST.aside * scale).addScaledVector(up, (near + REST.wrist) * scale), slope = clamp((tips + REST.tips - near - REST.wrist) / 0.13, -0.3, 0.3);
      const fingers = into(V().copy(F).addScaledVector(side, -s * REST.turn).addScaledVector(up, slope)), back = into(up.clone()); wrist.applyMatrix4(inv);
      const S = b[A].position, T = wrist.sub(S), l1 = b[E].position.length(), l2 = b[H].position.length(), d = Math.min(T.length(), l1 + l2 - 0.002), t = T.normalize(), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), pole = V().set(s * REST.elbow[0], REST.elbow[1], REST.elbow[2]);
      const K = t.clone().multiplyScalar(a).addScaledVector(pole.addScaledVector(t, -pole.dot(t)).normalize(), h), d1 = K.clone().normalize(), d2 = t.clone().multiplyScalar(d).sub(K).normalize(), f1 = d2.clone().addScaledVector(d1, -d2.dot(d1)).normalize(), D = b[E].position.clone().normalize(), Z = V().set(0, 0, 1), out = V().set(s, 0, 0);
      const q1 = turnTo(D, Z, d1, f1), q3 = turnTo(D, out, fingers, back), q2 = turnTo(D, Z, d2, f1.clone().addScaledVector(d1, -1)).slerp(turnTo(D, out, d2, back), 0.6);
      b[A].quaternion.slerp(q1, w); b[E].quaternion.slerp(q1.clone().invert().multiply(q2), w); b[H].quaternion.slerp(q2.clone().invert().multiply(q3), w);
    }
  }

  /** as a heel comes up, the front of the shoe stays flat on the floor: it bends at the ball. After her feet are set */
  toes() {
    const b = this.sk.bones;
    for (const [t, s, f, o] of [[B.thighL, B.shinL, B.footL, B.toeL], [B.thighR, B.shinR, B.footR, B.toeR]]) {
      _q.copy(b[B.root].quaternion).multiply(b[B.hips].quaternion).multiply(b[t].quaternion).multiply(b[s].quaternion).multiply(b[f].quaternion);
      b[o].quaternion.setFromAxisAngle(X, -clamp(-Math.asin(clamp(_a.set(0, 0, 1).applyQuaternion(_q).y, -1, 1)), 0, 0.5));
    }
  }

  /** the cloth and the hair, `dt` on; 0 lays them where the body now is */
  step(dt: number, sit: number, hands = 0, moving = false) {
    const b = this.sk.bones, hips = b[B.hips], chest = b[B.chest], head = b[B.head];
    hips.updateWorldMatrix(true, false); for (const i of [B.thighL, B.shinL, B.thighR, B.shinR]) b[i].updateWorldMatrix(false, false);
    b[B.spine].updateWorldMatrix(false, false); chest.updateWorldMatrix(false, false); b[B.neck].updateWorldMatrix(false, false); head.updateWorldMatrix(false, false);
    const P = (i: number, o: THREE.Vector3) => o.setFromMatrixPosition(b[i].matrixWorld), hl = P(B.thighL, V()), kl = P(B.shinL, V()), hr = P(B.thighR, V()), kr = P(B.shinR, V()), al = P(B.footL, V()), ar = P(B.footR, V());
    const mid = hl.clone().add(hr).multiplyScalar(0.5), scale = hips.getWorldScale(_a).x || 1, side = hl.clone().sub(hr).normalize(), fwd = kl.clone().add(kr).multiplyScalar(0.5).sub(mid).normalize(), lap = smooth(0.35, 0.85, sit) * smooth(0.25, 0.7, 1 + fwd.y), flat = _u.copy(fwd).setY(0); if (flat.lengthSq() < 0.05) flat.set(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(_q)).setY(0); flat.normalize(); const F = fwd.y < 0.25 ? fwd.clone() : flat.clone(); this.lap = lap;
    // (2026-12-28: with one knee higher than the other, up onto a stool or over a bench, the cloth on each side lies along its own
    //  thigh, and in front along the higher one; and as she gets on or off, a thigh that comes up takes its side of the cloth with it)
    this.going = clamp(this.going + (moving && sit < 0.6 ? dt / 0.12 : -dt / (moving ? 0.15 : 0.4))); /* (less of it as she settles: held off her it would stand open) */
    const dl = kl.clone().sub(hl).normalize(), dr = kr.clone().sub(hr).normalize(), along = (y: number) => { const l = Math.hypot(F.x, F.z) || 1, v = clamp(y, -0.97, TILT), k = Math.sqrt(1 - v * v) / l; return V().set(F.x * k, v, F.z * k); }, own = along, FL = own(dl.y), FR = own(dr.y), FT = along(Math.max(dl.y, dr.y)), FB = own(Math.min(dl.y, dr.y));
    const ahead = V().set(0, 0, 1).applyQuaternion(hips.getWorldQuaternion(_q)), up = (d: THREE.Vector3) => smooth(0.4, 0.8, d.dot(ahead)) * this.going, upL = up(dl), upR = up(dr);
    /* (one knee well over the other: the front of the cloth over that one, and falling from it) */ const lop = smooth(0.1, 0.4, Math.abs(dl.y - dr.y)) * this.going;
    const put = (o: THREE.Vector3, f: number, s: number, h: number, front: boolean) => { const d = s > 0 ? FL : s < 0 ? FR : front ? FT : FB, y = Math.max(0, d.y); const past = Math.max(0, f - KNEE) * smooth(0, 0.2, y); /* (past a knee that is up, it falls) */ return o.copy(mid).addScaledVector(d, (f - past - h * y) * scale).addScaledVector(UP, -DROP * past * scale).addScaledVector(side, (front ? SHIFT * Math.sign(dl.y - dr.y) * lop : s) * scale).addScaledVector(UP, (h + (front ? TOP * clamp(y / 0.32) * (f < 0.3 ? 1 : -0.6) : 0)) * scale); };
    // ---- where each weight wants to be: the skirt's own shape on the hips, or laid on her lap
    for (let k = 0; k < DIRS; k++) {
      const s = Math.sin((k / DIRS) * Math.PI * 2), U = this.upper[k].w, L = this.lower[k].w;
      U.to.copy(U.rest).applyMatrix4(hips.matrixWorld); L.to.copy(L.rest).applyMatrix4(hips.matrixWorld);
      const on = this.on[k] = Math.max(lap, (s > 0.01 ? upL : s < -0.01 ? upR : Math.max(upL, upR)) * [1, 1, 0.6, 0.15, 0][Math.min(k, DIRS - k)]);
      if (on > 0) { const [mf, ms, mh, ef, es, eh] = LAP[Math.min(k, DIRS - k)], sg = Math.sign(s); put(_a, mf, sg * ms, mh, !k); U.to.lerp(_a, on); put(_a, ef, sg * es, eh, !k); L.to.lerp(_a, on); }
    }
    const HW = head.matrixWorld, CW = chest.matrixWorld; _m.copy(b[B.head].matrixWorld);
    for (const h of this.hair) { h.w.to.copy(h.w.rest).applyMatrix4(CW); }
    const all = [...this.upper, ...this.lower, ...this.hair], jump = this.started ? _d.copy(mid).sub(this.last).length() : 1e9; this.last.copy(mid);
    if (this.settling) for (const o of all) o.w.p.add(o.w.to).sub(this.prevTo(o.w));
    if (jump > 0.45 * scale || dt > 0.3) { for (const o of all) { o.w.p.copy(o.w.to); o.w.v.set(0, 0, 0); } this.started = true; if (dt > 0) { this.pose(hips, chest, HW, CW); } }
    const n = dt > 0 ? Math.min(6, Math.ceil(dt / 0.0125)) : 0, h = n ? Math.min(dt, 0.1) / n : 0;
    // (the thighs, and the shins under the hem)
    const cap: [THREE.Vector3, THREE.Vector3, number, number][] = [[hl, kl, 0.083, 0.06], [hr, kr, 0.083, 0.06], [kl, al, 0.058, 0.05], [kr, ar, 0.058, 0.05]], cq = hips.getWorldQuaternion(new THREE.Quaternion());
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < all.length; j++) {
        const w = all[j].w, hairy = j >= DIRS * 2, hem = j >= DIRS, K = hairy ? 60 : (hem ? 62 : 150) * (1 + 2.2 * this.on[j % DIRS]), D = hairy ? 6.5 : (hem ? 5.2 : 11) * (1 + 1.6 * this.on[j % DIRS]), air = hairy ? 1 : hem ? 1.5 : 1;
        // (sprung to its place in the body, slowed by the air it moves through)
        _a.copy(w.to).sub(w.p).multiplyScalar(K).addScaledVector(w.v, -air); _b.copy(w.to).sub(this.prevTo(w)).multiplyScalar(1 / Math.max(dt, 1e-3)).sub(w.v); _b.clampLength(0, 6); _a.addScaledVector(_b, D);
        w.v.addScaledVector(_a, h); w.v.clampLength(0, 9); w.p.addScaledVector(w.v, h);
      }
    }
    for (let j = 0; j < all.length; j++) {
      const w = all[j].w; if (j < DIRS * 2 && (n || !this.started || dt === 0)) {
        const k = j % DIRS, q = (k / DIRS) * Math.PI * 2; _x.set(Math.sin(q), 0, Math.cos(q)).applyQuaternion(cq); if (this.on[k] > 0.02) _x.lerp(UP, this.on[k] * 0.8).normalize();
        for (const [a, e, ra, re] of cap) {
          // out of her leg, along the way that part of the cloth faces
          _a.copy(e).sub(a); const l2 = _a.lengthSq() || 1, t = clamp(_b.copy(w.p).sub(a).dot(_a) / l2), r = lerp(ra, re, t) * scale; _b.copy(a).addScaledVector(_a, t); _c.copy(w.p).sub(_b); const d = _c.length(); if (d >= r) continue;
          const m = _c.dot(_x), c = d * d - r * r, s = -m + Math.sqrt(Math.max(0, m * m - c)); w.p.addScaledVector(_x, Math.min(s, 0.12 * scale)); const vn = w.v.dot(_x); if (vn < 0) w.v.addScaledVector(_x, -vn);
        }
        // (and never further from its place than cloth reaches)
        _a.copy(w.p).sub(w.to); const far = (j >= DIRS ? 0.15 : 0.07) * (1 - 0.75 * this.on[k] * this.going) * scale; /* (laid on a thigh that moves, it keeps to it) */ if (_a.length() > far) { const over = _a.length(); w.p.copy(w.to).addScaledVector(_a, far / over); }
      } else if (j >= DIRS * 2) {
        _a.copy(w.p).sub(w.to); if (_a.length() > 0.11 * scale) { _a.setLength(0.11 * scale); w.p.copy(w.to).add(_a); }
      }
      (w as Weight & { o?: THREE.Vector3 }).o = ((w as Weight & { o?: THREE.Vector3 }).o ?? V()).copy(w.to);
    }
    this.pose(hips, chest, HW, CW); this.clear([[hl, kl, 0.084 + MORE * this.going * 0.5, 0.061 + MORE * this.going], [hr, kr, 0.084 + MORE * this.going * 0.5, 0.061 + MORE * this.going], [kl, al, 0.052, 0.042], [kr, ar, 0.052, 0.042]], hips, chest, HW, CW, cq, scale);
    const rest = smooth(0.55, 1, sit) * hands * (1 - smooth(0.45, 0.8, Math.abs(F.y))); if (rest > 0.002) this.hands(rest, hips, chest, along((dl.y + dr.y) / 2), side, hl, hr, hl.distanceTo(kl) / scale, scale);
  }
  /** a clip has turned her hips or her legs since `step`: the cloth goes along as it lies, clear of them where they are now. Only for
   *  what is drawn; its weights swing on as they were */
  settle(sit: number, moving = false) {
    if (!this.started) return; const all = [...this.upper, ...this.lower, ...this.hair].map((o) => o.w as Weight & { o?: THREE.Vector3 }), was = all.map((w) => [w.p.clone(), w.v.clone(), this.prevTo(w).clone()]), last = this.last.clone();
    this.settling = true; this.step(0, sit, 0, moving); this.settling = false; all.forEach((w, i) => { w.p.copy(was[i][0]); w.v.copy(was[i][1]); w.o?.copy(was[i][2]); }); this.last.copy(last);
  }
  private settling = false; /** she is getting on or off a seat: 0 to 1 */ private going = 0; /** how far each of the eight is laid on a thigh */ private on = new Float32Array(DIRS);
  private prevTo(w: Weight) { return (w as Weight & { o?: THREE.Vector3 }).o ?? w.to; }

  /** a piece of cloth's own frame (round her, down it, out of it) as it lies at rest; the way back from it */
  private home: THREE.Vector3[] = []; private frames: THREE.Matrix4[] = []; private size: [number, number][] = [];
  private frame(t: THREE.Vector3, d: THREE.Vector3, out: THREE.Matrix4, deep = 1) { return out.makeBasis(t, d, _x.crossVectors(t, d).setLength(deep)); }
  /** a cloth bone onto its place: turned, and drawn in or out both ways as the cloth round it is, so a fold on her lap has no corners */
  private cloth(bone: THREE.Bone, i: number, at: THREE.Vector3, t: THREE.Vector3, d: THREE.Vector3) {
    // (and its pleats lie flat where it lies on her)
    this.frame(t, d, _m2, 1 - 0.66 * this.lap).multiply(this.frames[i]); bone.matrix.copy(_m2).setPosition(at); bone.matrixWorldNeedsUpdate = true;
    this.skin[i].copy(bone.matrix).multiply(_m3.makeTranslation(-this.home[i].x, -this.home[i].y, -this.home[i].z));
  }

  /** the cloth between the weights, as it is drawn: any of it a leg has come through moves the weights round it until it is out */
  private probes: { p: THREE.Vector3; q: number; L: { i: number; w: number; at: THREE.Vector3 }[] }[] = [];
  private clear(cap: [THREE.Vector3, THREE.Vector3, number, number][], hips: THREE.Bone, chest: THREE.Bone, HW: THREE.Matrix4, CW: THREE.Matrix4, cq: THREE.Quaternion, scale: number) {
    if (!this.probes.length) {
      const H = new THREE.Vector3(...this.y.hips), n = PLEATS; /* (the bottom of every pleat, which is nearest her) */
      for (let k = 0; k < n; k++) for (const d of [0.15, 0.22, 0.29, 0.36, 0.42, 0.462]) { const q = (k / n) * Math.PI * 2, s = skirtAt(q, d, this.y.belt), p = new THREE.Vector3(...s).sub(H); this.probes.push({ p, q, L: this.skirtInfluence(s).filter((e) => e[0] !== B.hips).map(([i, w]) => ({ i: i - this.skirt0, w, at: p })) }); }
    }
    const all = [...this.upper, ...this.lower], o = _a, ax = _b, away = _c, push = _d, move = all.map(V), sum = new Float32Array(all.length);
    for (let it = 0; it < 16; it++) {
      let hit = false; for (const m of move) m.set(0, 0, 0); sum.fill(0);
      for (const r of this.probes) {
        o.set(0, 0, 0); let tot = 0; for (const e of r.L) { o.addScaledVector(_t.copy(r.p).applyMatrix4(this.skin[e.i]), e.w); tot += e.w; } o.addScaledVector(r.p, 1 - tot).applyMatrix4(hips.matrixWorld);
        push.set(Math.sin(r.q), 0, Math.cos(r.q)).applyQuaternion(cq); let best = 0;
        for (const [a, e, ra, re] of cap) {
          ax.copy(e).sub(a); const len = ax.length() || 1; ax.multiplyScalar(1 / len); const f = away.copy(o).sub(a).dot(ax) / len; if (f < 0.03 || f > 1 + 0.12 * this.going) continue;
          // out of the leg the way that part of the cloth faces, square to the leg: up off a thigh that has come up under it
          const rr = lerp(ra, re, f) * scale; away.addScaledVector(ax, -f * len); const d2 = away.lengthSq(); if (d2 >= rr * rr) continue;
          _x.copy(push).addScaledVector(UP, push.dot(ax) + LIFT * this.going * smooth(0.45, 0.85, ax.y > 0 ? 1 : Math.hypot(ax.x, ax.z)) * smooth(-0.3, 0.3, (push.x * ax.x + push.z * ax.z) / (Math.hypot(ax.x, ax.z) || 1))); _x.addScaledVector(ax, -_x.dot(ax)); const l = _x.length(); if (l < 0.2) continue; _x.multiplyScalar(1 / l);
          const m = away.dot(_x), s = -m + Math.sqrt(Math.max(0, m * m + rr * rr - d2)); if (s > best) { best = s; _u.copy(_x); }
        }
        if (best < 0.0015) continue; hit = true; let ww = 0; for (const e of r.L) ww += e.w * e.w; if (ww < 0.05) continue;
        for (const e of r.L) { const g = e.w * e.w, m = Math.min(best, 0.1 * scale) * e.w / ww; move[e.i].addScaledVector(_u, m * g); sum[e.i] += g; /* (the hem hangs from mid length, and cloth does not stretch: that comes along) */ if (e.i >= DIRS) { move[e.i - DIRS].addScaledVector(_u, m * 0.6 * g * 0.5); sum[e.i - DIRS] += g * 0.5; } }
      }
      if (!hit) break;
      all.forEach((w, i) => { if (!sum[i]) return; const m = move[i].multiplyScalar(1.5 / sum[i]); w.w.p.add(m); const l = m.length(); if (l > 1e-5) { m.multiplyScalar(1 / l); const v = w.w.v.dot(m); if (v < 0) w.w.v.addScaledVector(m, -v); } });
      this.pose(hips, chest, HW, CW);
    }
  }
  /** each cloth bone from its place at rest to where it is, both in the hips' frame */
  private skin = Array.from({ length: DIRS * 2 }, () => new THREE.Matrix4());

  /** the bones onto the weights */
  private pose(hips: THREE.Bone, chest: THREE.Bone, HW: THREE.Matrix4, CW: THREE.Matrix4) {
    _m.copy(hips.matrixWorld).invert();
    for (let k = 0; k < DIRS; k++) { MID[k].copy(this.upper[k].w.p).applyMatrix4(_m); HEM[k].copy(this.lower[k].w.p).applyMatrix4(_m); }
    // (how much of its own size a piece keeps: gathered cloth never closes up altogether, and hardly stretches)
    const fit = (v: THREE.Vector3, rest: number, lo: number, hi = 1.12) => v.setLength(clamp(v.length() / rest, lo, hi));
    for (let k = 0; k < DIRS; k++) {
      const u = this.upper[k], l = this.lower[k], a = (k + 1) % DIRS, z = (k + DIRS - 1) % DIRS;
      this.cloth(u.bone, k, u.at, fit(_a.copy(MID[a]).sub(MID[z]), this.size[k][0], 0.5), fit(_b.copy(MID[k]).sub(u.at), this.size[k][1], 0.75, 1.12 + (a < 3 || z > 5 ? 0.12 : 0) * this.on[k]));
      this.cloth(l.bone, k + DIRS, MID[k], fit(_a.copy(HEM[a]).sub(HEM[z]), this.size[k + DIRS][0], 0.4), fit(_b.copy(HEM[k]).sub(MID[k]), this.size[k + DIRS][1], 0.75, 1.12 + (a < 3 || z > 5 ? 0.12 : 0) * this.on[k]));
    }
    // the hair: from a root that goes half with the head, never through her chest, her shoulders or her back
    const inv = _m.copy(CW).invert(), HC = new THREE.Matrix4().multiplyMatrices(inv, HW), H0 = new THREE.Vector3(0, this.y.chin + 0.0095, 0).sub(new THREE.Vector3(...this.y.chest));
    const q = _q2.setFromRotationMatrix(HC);
    for (const h of this.hair) {
      const at = _a.copy(h.at).sub(H0).applyQuaternion(q).add(_c.setFromMatrixPosition(HC)); at.lerp(h.at, 0.45);
      const p = _b.copy(h.w.p).applyMatrix4(inv), dz = p.z - h.w.rest.z, dx = (p.x - h.w.rest.x) * h.side;
      p.z = h.w.rest.z + (h.front ? Math.max(-0.004, dz) : Math.min(0.004, dz)); if (h.side) p.x = h.w.rest.x + h.side * Math.max(h.front ? -0.02 : -0.03, dx);
      h.bone.position.copy(at); h.bone.quaternion.setFromUnitVectors(_t.copy(h.w.rest).sub(h.at).normalize(), _d.copy(p).sub(at).normalize());
    }
    void chest; void X;
  }
}
