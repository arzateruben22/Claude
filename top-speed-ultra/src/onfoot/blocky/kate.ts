// Kate (owner, 2026-12-28, "closer to the pictures": owner-refs/images/cast-targets-2026-12-28/04-Kate-*.png; brief owner-refs/briefs/
// cast-closer-2026-12-28.md), sculpted whole as Luna is and behind the same Person interface, on the same skeleton; what is hers:
//   kate-head.ts    the face, the swept hair, the loose strands, the ponytail
//   kate-body.ts    the striped jersey, the shorts, arms and legs, the deck shoes
//   kate-paint.ts   her page (1024 x 768): the face, the stripes, the shorts' seams; computed when she is first drawn
// Her material is Luna's (luna-cloth.ts `laced`) with her own page, so she brings no shader of her own. One mesh and one draw call a level.
import * as THREE from 'three';
import { B } from '../people/body';
import { makeSkeleton } from '../people/skeleton';
import { Animator } from '../people/anim';
import { lodMaterial } from '../people/lod';
import type { Person } from '../people/person';
import type { PersonOptions } from '../people/params';
import { MeshBuild, V3 } from './geo';
import { blockyRig, Layout } from './figure';
import type { Look } from './spec';
import { ROW } from './faces';
import { kateHead, TAIL_AT } from './kate-head';
import { CROTCH, HAND_GROW, kateBody, type KateFit, type KateTones } from './kate-body';
import { clamp, laced, lunaWears } from './luna-cloth';
import { kateWears } from './kate-wear';
import { signature } from '../../ultra/wardrobe/signature';
import { handed, HandRig } from './figure-hands';
import { PLAIN_UV } from './luna-paint';
import { katePage, SHIFT } from './kate-paint';

const DEG = Math.PI / 180;
/** the head's ruler (m): 157 of them from her chin to the top of her hair */
export const PX = 0.281 / 157;
export const TONES: KateTones = { skin: 0xff9550, navy: 0x4e5676, white: 0xffe8df, shorts: 0xffebe0, canvas: 0xddae7e, sole: 0xffece0, lace: 0xffefe4, leather: 0x6b3a22, nails: 0xe7b08d };
export const HAIR = { hair: 0xf8a862, light: 0xffd8a4, dark: 0xa8683a, tie: 0x23212f };
export const FIT: KateFit = { a: 18 * DEG, armX: 0.158, pivY: 1.342, upper: 0.236, fore: 0.21, hand: 0.17, hipX: 0.095, kneeX: 0.119, footX: 0.147, hipY: 0.92, kneeY: 0.55, ankleY: 0.095, ankleZ: -0.012, chinY: 1.489 };
const LAYOUT: Layout = {
  s: 1, H: 1.75, W: 0.18, Hh: 0.281, D: 0.25, tw: 0.284, twaist: 0.214, thip: 0.37, td: 0.19, arm: 0.095, armD: 0.1, leg: 0.16, legD: 0.17,
  ankleY: FIT.ankleY, kneeY: FIT.kneeY, hipY: FIT.hipY, waistY: 1.06, shoulderTop: 1.408, headBase: 1.496, legX: FIT.hipX, armX: FIT.armX, pivY: FIT.pivY,
  upper: FIT.upper, fore: FIT.fore, hand: FIT.hand, thigh: FIT.hipY - FIT.kneeY, shin: FIT.kneeY - FIT.ankleY, footLen: 0.28, heel: 0, pitch: 0, soleH: 0.03,
};
function kateRig() {
  const rig = blockyRig({ id: 'kate-morgan' } as unknown as Look, LAYOUT), J = rig.joints;
  for (const [t, s, f, o, k] of [[B.thighL, B.shinL, B.footL, B.toeL, 1], [B.thighR, B.shinR, B.footR, B.toeR, -1]]) { J[t] = [k * FIT.hipX, FIT.hipY, -0.004]; J[s] = [k * FIT.kneeX, FIT.kneeY, 0]; J[f] = [k * FIT.footX, FIT.ankleY, FIT.ankleZ]; J[o] = [k * (FIT.footX + 0.014), 0.02, 0.12]; }
  return rig;
}
export function kateMaterial() { const m = lodMaterial(); m.map = katePage(TONES); m.name = 'blocky'; return handed(laced(m), 0.8); }

/** places down the ponytail: the bone, from its joint (the head's ruler), and how thick it is toward her back there (m) */
const LIES = [[1, 0, 0, 0, 0.05], [1, -10, -42, -4, 0.058], [2, -2, -31, -4, 0.05], [2, 2, -63, -10, 0.022]] as const;
/** the ponytail: three bones from the tie; each hangs down by itself, a little late, and swings with her steps */
class Tail {
  readonly bones: THREE.Bone[] = []; private x = [0, 0, 0]; private z = [0, 0, 0]; private vx = [0, 0, 0]; private vz = [0, 0, 0]; private at: THREE.Vector3 | null = null; private v = new THREE.Vector3(); private a = new THREE.Vector3(); private q = new THREE.Quaternion(); private b = new THREE.Vector3(); private w = new THREE.Quaternion(); private m = new THREE.Matrix4();
  constructor(head: V3, private chest: V3, private back: number) { let from = head; for (const p of TAIL_AT) { const b = new THREE.Bone(), q: V3 = [p[0] * PX, FIT.chinY + p[1] * PX, p[2] * PX]; b.name = 'tail' + this.bones.length; b.position.set(q[0] - from[0], q[1] - from[1], q[2] - from[2]); this.bones[this.bones.length - 1]?.add(b); this.bones.push(b); from = q; } }
  settle() { this.at = null; for (let i = 0; i < 3; i++) this.x[i] = this.z[i] = this.vx[i] = this.vz[i] = 0; }
  step(dt: number, head: THREE.Bone) {
    if (dt <= 0) return; const p = head.getWorldPosition(this.a), w = head.getWorldQuaternion(this.q).invert(); if (!this.at) { this.at = p.clone(); this.v.set(0, 0, 0); return; }
    const nv = p.clone().sub(this.at).divideScalar(dt), acc = nv.clone().sub(this.v).multiplyScalar(Math.min(1, dt * 14)); if (nv.length() > 8) { this.settle(); return; } this.at.copy(p); this.v.add(acc);
    const down = new THREE.Vector3(0, -1, 0).addScaledVector(acc, -0.55).addScaledVector(this.v, -0.05).applyQuaternion(w), gx = clamp(Math.atan2(-down.z, -down.y), -0.9, 0.25), gz = clamp(Math.atan2(down.x, -down.y), -0.6, 0.6);
    for (let i = 0; i < 3; i++) { const k = 90 - 22 * i, c = 9 - i, h = Math.min(dt, 1 / 30), tx = gx * [0.4, 0.35, 0.25][i], tz = gz * [0.4, 0.35, 0.25][i]; this.vx[i] += (k * (tx - this.x[i]) - c * this.vx[i]) * h; this.vz[i] += (k * (tz - this.z[i]) - c * this.vz[i]) * h; this.x[i] = clamp(this.x[i] + this.vx[i] * h, -0.5, 0.2); this.z[i] = clamp(this.z[i] + this.vz[i] * h, -0.5, 0.5); this.bones[i].rotation.set(this.x[i], 0, this.z[i]); }
    this.rest(head);
  }
  /** it lies on her back and never in it: where her head is turned or leaned so that it would, the whole of it is swung out by as much */
  private rest(head: THREE.Bone) {
    const chest = head.parent!.parent!; let turn = 0; head.updateWorldMatrix(true, true); const inv = this.m.copy(chest.matrixWorld).invert();
    for (const [i, x, y, z, r] of LIES) { const p = this.a.set(x * PX, y * PX, z * PX).applyMatrix4(this.bones[i].matrixWorld).applyMatrix4(inv), h = p.y + this.chest[1], o = this.bones[0].getWorldPosition(this.b).applyMatrix4(inv), in_ = p.z + this.chest[2] + this.back + r; if (in_ > 0) turn = Math.max(turn, clamp((1.42 - h) / 0.04) * in_ / Math.max(0.05, o.y - p.y)); }
    if (turn <= 0) return; const to = head.getWorldQuaternion(this.q).invert().multiply(chest.getWorldQuaternion(this.w)); this.bones[0].quaternion.premultiply(this.w.setFromAxisAngle(this.a.set(1, 0, 0).applyQuaternion(to), Math.min(0.9, Math.atan(turn))));
  }
}

/** one level of detail: the mesh, with every point's bones (`t0`: the ponytail's first bone) */
export function kateMesh(lod: 0 | 1 | 2, t0: number, hands: HandRig, wears: Look | null = null, preview = false) {
  const M = new MeshBuild(PLAIN_UV), f = { base: FIT.chinY, u: PX }, h = kateHead(M, f, lod, { head: B.head, tail: [t0, t0 + 1, t0 + 2] }, { ...HAIR, skin: TONES.skin });
  const w = wears ? kateWears(M, FIT, lod, TONES, hands.first, wears) : null, b = w ?? kateBody(M, FIT, lod, TONES, hands.first), effect = wears ? signature(M, wears, LAYOUT, preview, lod) : undefined, g = M.build(), si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute;
  const run = new Int8Array(g.attributes.position.count * 4); for (const [v, t, bow] of h.tangents) { for (let d = 0; d < 3; d++) run[v * 4 + d] = Math.round(t[d] * 127); run[v * 4 + 3] = Math.round(bow * 127); } g.setAttribute('aStrand', new THREE.BufferAttribute(run, 4, true));
  const bind = (v: number, L: [number, number][]) => { const s = L.reduce((a, e) => a + e[1], 0); for (let k = 0; k < 4; k++) { si.setComponent(v, k, L[k]?.[0] ?? 0); sw.setComponent(v, k, L[k] ? L[k][1] / s : 0); } };
  for (let v = h.tail[0]; v < h.tail[1]; v++) bind(v, h.share([M.pos[v * 3] / f.u, (M.pos[v * 3 + 1] - f.base) / f.u, M.pos[v * 3 + 2] / f.u]));
  // (the shorts: from the hips into both thighs, so a seat or a stride parts nothing; below where the legs part each is its own)
  if (b.hips) for (let v = b.hips[0]; v < b.hips[1]; v++) { const x = M.pos[v * 3], yy = M.pos[v * 3 + 1], w = clamp((1.01 - yy) / 0.15), own = clamp((CROTCH + 0.004 - yy) / 0.02), k = clamp(0.5 + x / 0.09) * (1 - own) + (x > 0 ? own : 0), W = w * w * (3 - 2 * w); bind(v, ([[B.hips, 1 - W], [B.thighL, W * k], [B.thighR, W * (1 - k)]] as [number, number][]).filter((e) => e[1] > 0.001).sort((p, q) => q[1] - p[1])); }
  // (a set's trousers the same way; a skirt and a coat's tails hang from the belt and go more and more with the thighs, so they swing as she walks and lie on her lap)
  if (w?.trousers) for (let v = w.trousers[0]; v < w.trousers[1]; v++) { const x = M.pos[v * 3], yy = M.pos[v * 3 + 1]; if (yy < 0.76) continue; const e = clamp((0.99 - yy) / 0.13), own = clamp((CROTCH - yy) / 0.05), k = clamp(0.5 + x / 0.09) * (1 - own) + (x > 0 ? own : 0), W = e * e * (3 - 2 * e); bind(v, ([[B.hips, 1 - W], [B.thighL, W * k], [B.thighR, W * (1 - k)]] as [number, number][]).filter((q) => q[1] > 0.001).sort((p, q) => q[1] - p[1])); }
  if (w) for (let v = w.hang[0]; v < w.hang[1]; v++) { const x = M.pos[v * 3], yy = M.pos[v * 3 + 1], up = clamp((yy - 1.03) / 0.12); if (up > 0) { bind(v, [[B.chest, up], [B.hips, 1 - up]].filter((q) => q[1] > 0.001) as [number, number][]); continue; } const e = clamp((0.98 - yy) / 0.16), k = clamp(0.5 + x / 0.2), W = 0.92 * e * e * (3 - 2 * e); bind(v, ([[B.hips, 1 - W], [B.thighL, W * k], [B.thighR, W * (1 - k)]] as [number, number][]).filter((q) => q[1] > 0.001).sort((p, q) => q[1] - p[1])); }
  for (let v = b.shoes[0]; v < b.shoes[1]; v++) { const i = si.getX(v), z = M.pos[v * 3 + 2]; if (z > 0.1) { const w = Math.min(1, (z - 0.1) / 0.04), t = i === B.footL ? B.toeL : B.toeR; bind(v, w > 0.5 ? [[t, w], [i, 1 - w]] : [[i, 1 - w], [t, w]]); } }
  const pack = (name: string, k: number, A: Int16ArrayConstructor | Uint16ArrayConstructor) => { const a = g.attributes[name] as THREE.BufferAttribute, from = a.array as Float32Array, to = new A(from.length); for (let i = 0; i < from.length; i++) to[i] = Math.round(clamp(from[i], k === 32767 ? -1 : 0, 1) * k); g.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, true)); };
  pack('normal', 32767, Int16Array); pack('color', 65535, Uint16Array); pack('skinWeight', 65535, Uint16Array);
  return { g, face: M.faceVerts, uv: M.faceUV, lids: h.lids, effect };
}

const rnd = (seed: number) => { let a = (seed * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };

export function buildKate(o: PersonOptions): Person {
  const t0 = performance.now(), rig = kateRig(), sk = makeSkeleton(rig), group = new THREE.Group();
  group.name = o.name ?? `person-${o.seed}`; group.userData.blocky = 'kate-morgan'; group.add(sk.root);
  const J = rig.joints, mo = new Tail(J[B.head], J[B.chest], o.wardrobe ? 0.118 : 0.104); sk.bones[B.head].add(mo.bones[0]);
  const hands = new HandRig('kate-morgan', sk.bones, J, FIT.a, sk.bones.length + mo.bones.length, HAND_GROW);
  const skeleton = new THREE.Skeleton([...sk.bones, ...mo.bones, ...hands.bones]);
  group.updateMatrixWorld(true); skeleton.calculateInverses();
  const unseen = [0, 0, 0], wears = lunaWears(o.wardrobe), preview = !!o.wardrobePreview, effects: ReturnType<typeof signature>[] = [];
  const buildMs: Record<string, number> = { rig: Math.round(performance.now() - t0) }, anim = new Animator(rig, o.body, o.seed); anim.hinge = true;
  const lods: (THREE.Group | null)[] = [null, null, null], faces: ({ mesh: THREE.SkinnedMesh; verts: number[]; base: number[]; lid: { from: number; at: ['position' | 'normal', Float32Array | Int16Array, Float32Array | Int16Array][] } } | null)[] = [null, null, null], mats: THREE.Material[] = [];
  let lod = -1, row = 0;
  const buildLod = (n: 0 | 1 | 2) => {
    const t1 = performance.now(), { g, face, uv, lids, effect } = kateMesh(n, sk.bones.length, hands, wears, preview), mat = kateMaterial(); mats.push(mat); effects[n] = effect; if (effect) group.userData.signature = effect.effect;
    const m = new THREE.SkinnedMesh(g, mat); m.name = 'lod' + n; m.frustumCulled = false; m.castShadow = n < 2; m.receiveShadow = true; m.userData.faceDecal = face.length;
    const G = new THREE.Group(); G.name = 'blocky-lod' + n; G.add(m); group.add(G);
    m.bind(skeleton, new THREE.Matrix4()); faces[n] = { mesh: m, verts: face, base: uv.filter((_, i) => i % 2 === 0), lid: { from: lids.from * 3, at: (['position', 'normal'] as const).map((k, i) => [k, (g.attributes[k].array as Float32Array | Int16Array).slice(lids.from * 3, lids.from * 3 + lids.pos.length), i ? Int16Array.from(lids.nrm, (v) => Math.round(clamp(v, -1, 1) * 32767)) : new Float32Array(lids.pos)]) } };
    buildMs[`lod${n}`] = Math.round(performance.now() - t1); return G;
  };

  // ---- the face: her eyes blink, shut and open; the mouth parts while a line is spoken; hearts for a crush
  const r = rnd(o.seed * 7 + 3); let blinkIn = 1.5 + r() * 3, blinkLeft = 0, speakLeft = 0, flapIn = 0, open = false, expr = '', hearts = false; const shut = [false, false, false];
  const setRow = (k: number) => {
    const f = faces[lod]; if (!f) return; const uv = f.mesh.geometry.attributes.uv as THREE.BufferAttribute;
    const eye = k === ROW.blink ? SHIFT.eye : k === ROW.hearts || k === ROW.heartsTalk ? 2 * SHIFT.eye : 0, mouth = k === ROW.talk || k === ROW.heartsTalk ? SHIFT.mouth : 0;
    // (the page's upper part is the eyes, its lower the mouth)
    const v = uv.array as Float32Array; for (let i = 0; i < f.verts.length; i++) uv.setX(f.verts[i], f.base[i] + (v[f.verts[i] * 2 + 1] < 300 / 768 ? eye : mouth));
    uv.needsUpdate = true;
    // (the lid is round when it is down, and the lashes go with it)
    const down = k === ROW.blink; if (down !== shut[lod]) { shut[lod] = down; for (const [n, up, dn] of f.lid.at) { const a = f.mesh.geometry.attributes[n] as THREE.BufferAttribute; (a.array as Float32Array | Int16Array).set(down ? dn : up, f.lid.from); a.addUpdateRange(f.lid.from, up.length); a.needsUpdate = true; } }
    row = k;
  };
  const face = (dt: number) => {
    blinkIn -= dt; if (blinkIn <= 0) { blinkLeft = 0.12; blinkIn = 2.2 + r() * 4; } if (blinkLeft > 0) blinkLeft -= dt;
    if (speakLeft > 0) { speakLeft -= dt; flapIn -= dt; if (flapIn <= 0) { open = !open; flapIn = open ? 0.09 + r() * 0.12 : 0.06 + r() * 0.1; } } else open = expr === 'laugh';
    const k = hearts ? (open ? ROW.heartsTalk : ROW.hearts) : blinkLeft > 0 ? ROW.blink : open ? ROW.talk : ROW.drawn; if (k !== row) setRow(k);
  };
  // (standing about, her arms hang by her sides, stirring a little with the shared stance, and her hands are at rest; none of its clasped or lifted hands: the owner's picture)
  let calmly = 1; const HANG = [7, 10, 6, 0, 9, 12, 8, -1, 12, 15, 9, -2, 15, 17, 10, -3, 6, 8, 8, -2, 4], turn = new THREE.Quaternion(), tilt = new THREE.Quaternion(), flex = new THREE.Vector3(), mixed = new Float32Array(21);
  const ease = (dt: number) => {
    const on = anim.anim === 'idle' && !anim.gait.moving && anim.seated < 0.01 && !anim.transit; calmly = dt <= 0 ? (on ? 1 : 0) : clamp(calmly + (on ? dt : -dt) / 0.4); if (calmly <= 0) return;
    hands.sides.forEach((s) => { const held = (sk.bones[s.hand].userData.holds as { left: number } | undefined)?.left; if (held && held > 0) return; const L = s.sd > 0, w = 0.88 * calmly, z = -s.sd * ((rig.armAngle - 7 * DEG) * 0.8 - 5 * DEG);
      sk.bones[L ? B.armL : B.armR].quaternion.slerp(turn.setFromAxisAngle(flex.set(0, 0, 1), z).multiply(tilt.setFromAxisAngle(flex.set(1, 0, 0), 2 * DEG)), w);
      sk.bones[L ? B.foreL : B.foreR].quaternion.slerp(turn.setFromAxisAngle(flex.set(Math.cos(FIT.a), s.sd * Math.sin(FIT.a), 0), -4 * DEG), w); sk.bones[s.hand].quaternion.slerp(turn.setFromAxisAngle(flex.set(0, 1, 0), s.sd * 8 * DEG), w);
      for (let i = 0; i < 21; i++) mixed[i] = s.now[i] + (HANG[i] - s.now[i]) * calmly; hands.lay(s, mixed); });
  };
  const EYE: V3 = [0, FIT.chinY + 68 * PX, 66 * PX], HJ = J[B.head];
  const p: Person = {
    group, options: o, rig,
    setExpression(name, w = 1) { if (name === 'hearts') { hearts = w > 0.05; group.userData.hearts = hearts; return; } expr = name; if (name === 'laugh') anim.play('laugh'); },
    say(_line, seconds) { speakLeft = Math.max(0, seconds); flapIn = 0; },
    lookAt(target) { anim.lookTarget = target ? target.clone() : null; },
    play(a) { anim.play(a); },
    dance(shift, dip, lift) { anim.dance(sk.bones, sk.rest, group.rotation.y, shift, dip, lift); },
    settle() { mo.settle(); },
    rising() { return anim.transit === 2; },
    seated() { return anim.transit ? 1 : anim.seated; },
    update(dt) {
      anim.update(dt, sk.bones, sk.rest, (out) => sk.bones[B.head].getWorldPosition(out), group);
      anim.talkAmount += ((speakLeft > 0 ? 1 : 0) - anim.talkAmount) * Math.min(1, dt * 4);
      // (a level of detail nobody has seen for ten seconds leaves the graphics memory; it goes back by itself if it is drawn again)
      for (let i = 0; i < 3; i++) { unseen[i] = i === lod ? 0 : unseen[i] + dt; if (i !== lod && faces[i] && unseen[i] > 10 && unseen[i] < 1e6) { faces[i]!.mesh.geometry.dispose(); unseen[i] = 1e6; } }
      mo.step(dt, sk.bones[B.head]); hands.update(dt); ease(dt); face(dt);
    },
    signature(visible, elapsedMs) { effects.forEach((e, n) => { const g = faces[n]?.mesh.geometry; if (!g || !e) return; g.setDrawRange(0, visible ? Infinity : e.start); if (elapsedMs !== undefined && n === lod) e.reveal(g, elapsedMs); }); },
    setLod(n) { if (n === lod) return; if (!lods[n]) lods[n] = buildLod(n); lods.forEach((m, i) => { if (m) m.visible = i === n; }); lod = n; const k = row; row = -1; setRow(k); },
    mouth(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(-HJ[0], FIT.chinY + 28.4 * PX - HJ[1], 68 * PX - HJ[2]).applyMatrix4(hb.matrixWorld); },
    eyes(out = new THREE.Vector3()) { const hb = sk.bones[B.head]; hb.updateWorldMatrix(true, false); return out.set(EYE[0] - HJ[0], EYE[1] - HJ[1], EYE[2] - HJ[2]).applyMatrix4(hb.matrixWorld); },
    stats() { const g = faces[lod]?.mesh.geometry; return { lod, tris: g ? Math.round(g.index!.count / 3) : 0, calls: g ? 1 : 0, buildMs }; },
    dispose() { group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); }); for (const m of mats) m.dispose(); },
  };
  p.setLod(o.lod ?? 1); p.update(0); return p;
}
