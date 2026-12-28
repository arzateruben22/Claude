// How everyone's fingers close, each by their own bones: round a glass (each finger bent until it touches, the thumb brought to its other side), round a
// cue and in a fist (the thumb laid over the middle finger). A search over their own bones, done here once so a phone never does it:
//   node tools/figure-hands/closed.mjs    writes src/onfoot/blocky/hand-closed.ts   (again after real-hands.ts or the hand itself changes)
import * as THREE from 'three';
import { B } from '../../src/onfoot/people/body';
import { HandRig, POSES, type HandPose } from '../../src/onfoot/blocky/figure-hands';
import { ALL_HANDS } from '../../src/onfoot/blocky/real-hands';
export function cup(rig: HandRig, r: number, /** kept clear under the thumb: its pad is fuller than its bone says */ clear = 0.0025): HandPose {
    const s = rig.sides[0], h = rig.sk[s.hand].userData, C = (h.palmAt as THREE.Vector3).clone().addScaledVector(h.palmWay as THREE.Vector3, (h.palm as number) + r + 0.001), W = new THREE.Vector3(0, 0, 1), now = Array.from(s.now), p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3();
    /** how far a digit's bones stand off the thing, over their own thickness: the least along each */
    const gaps = (f: number) => { p.set(0, 0, 0); q.identity(); const out: number[] = []; for (let k = 0; k < 3; k++) { const i = f * 3 + k; p.add(e.copy(s.bones[i].position).applyQuaternion(q)); q.multiply(s.bones[i].quaternion); let g = 9; for (let j = 0; j < 5; j++) { e.copy(s.long[i]).applyQuaternion(q).multiplyScalar((s.len[i] * j) / 4).add(p).sub(C); e.addScaledVector(W, -e.dot(W)); g = Math.min(g, e.length() - r - s.pad[i] * (k === 2 && j === 4 ? 0.7 : 1) - (f === 4 ? clear : 0)); } out.push(g); } return out; };
    const P: HandPose = { f: [0, 1, 2, 3].map((f) => [0, 0, 0, [2, 0, -1, -3][f]] as [number, number, number, number]), t: [0, 0, 0, 0, 0] }, lay = () => rig.lay(s, [...P.f.flat(), ...P.t.map((v) => v ?? 0)]);
    for (let f = 0; f < 4; f++) for (let k = 0; k < 3; k++) for (P.f[f][k] = -10; P.f[f][k] < [68, 88, 50][k]; P.f[f][k] += 2) { lay(); if (gaps(f)[k] < 0) { P.f[f][k] -= 2; break; } }
    let best = 1e9, T = P.t; for (let drop = 0; drop <= 90; drop += 10) for (let inn = -20; inn <= 40; inn += 10) for (let roll = -10; roll <= 60; roll += 10) for (let m = 0; m <= 40; m += 10) for (const tip of [0, 15, 30, 45]) { P.t = [inn, m, tip, roll, drop]; lay(); const g = gaps(4); let c = Math.abs(g[2]) * 900 + Math.abs(g[1]) * 160 + (Math.abs(inn) + roll * 0.5 + drop * 0.35 + m * 0.4 + tip * 0.3) * 0.035; for (const v of g) if (v < 0) c -= v * 5000; const at = e.copy(s.long[14]).applyQuaternion(q).multiplyScalar(s.len[14]).add(p).z; c += Math.abs(at - 0.022) * 120; if (c < best) { best = c; T = P.t; } }
    P.t = T; rig.lay(s, now); return P;
  }
export function closed(rig: HandRig, name: 'stick' | 'fist'): HandPose {
    const s = rig.sides[0], now = Array.from(s.now), P: HandPose = { f: POSES[name].f, t: [0, 0, 0, 0, 0] }, p = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Vector3(), to = new THREE.Vector3(), way = new THREE.Vector3(), u = new THREE.Vector3(), lay = () => rig.lay(s, [...P.f.flat(), ...P.t.map((v) => v ?? 0)]);
    /** a place on a digit: how far down its bone `k`, how far out of its back (or its pad) */
    const spot = (f: number, k: number, at: number, out: number, o: THREE.Vector3) => { p.set(0, 0, 0); q.identity(); for (let j = 0; j <= k; j++) { const i = f * 3 + j; p.add(e.copy(s.bones[i].position).applyQuaternion(q)); q.multiply(s.bones[i].quaternion); } const i = f * 3 + k; u.crossVectors(s.long[i], s.flex[i]).normalize().applyQuaternion(q); return o.copy(s.long[i]).applyQuaternion(q).multiplyScalar(s.len[i] * at).add(p).addScaledVector(u, out); };
    lay(); const pad = s.pad[14], back = s.pad[4]; spot(1, 1, 0.45, 0, to); const mid = to.clone(); spot(1, 1, 0.45, 0.01, way).sub(mid).normalize(); const h = rig.sk[s.hand].userData, out = way.dot(h.palmWay as THREE.Vector3) > 0 ? 1 : -1; to.addScaledVector(way, out * (back + pad) * 1.02); const idx = spot(0, 1, 0.45, 0, new THREE.Vector3()).addScaledVector(way, out * (back + pad)), a = new THREE.Vector3(), b = new THREE.Vector3(); let best = 1e9, T = P.t;
    for (let drop = 0; drop <= 100; drop += 10) for (let inn = -20; inn <= 50; inn += 10) for (let roll = -10; roll <= 80; roll += 10) for (let m = 0; m <= 60; m += 10) for (const tip of [5, 25, 45, 65]) { P.t = [inn, m, tip, roll, drop]; rig.thumb(s, P.t); spot(4, 2, 0.55, 0, a); spot(4, 1, 0.9, 0, b); const c = a.distanceTo(to) * 1000 + b.distanceTo(idx) * 420 + (Math.abs(inn) + roll * 0.6 + drop * 0.4 + m * 0.3 + tip * 0.3) * 0.03; if (c < best) { best = c; T = P.t; } }
    P.t = T; rig.lay(s, now); return P;
  }
const out: Record<string, Record<string, HandPose>> = {};
for (const id of ALL_HANDS.filter((i) => !i.startsWith('driver-'))) { // (the driver before a character is chosen walks as Jordy: lot57/driver.ts)
  const bones = Array.from({ length: 40 }, () => new THREE.Bone()), rig = new HandRig(id, bones, Array.from({ length: 40 }, () => [0, 0, 0] as [number, number, number]), id === 'luna' ? 0.3 : 0.31, 40); void B;
  out[id] = { cup: cup(rig, 0.039, id === 'luna' || id === 'chad' ? 0.0025 : 0), stick: closed(rig, 'stick'), fist: closed(rig, 'fist') };
}
console.log(`// Made by tools/figure-hands/closed.mjs: how each of them closes a hand. Do not edit.\nimport type { HandPose } from './figure-hands';\nimport type { HandPoseName } from './grip';\nimport type { HandsId } from './real-hands';\nexport const CLOSED: Partial<Record<HandsId, Partial<Record<HandPoseName, HandPose>>>> = ${JSON.stringify(out)};`);
