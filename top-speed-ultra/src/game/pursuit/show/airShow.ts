// The air show of a Pursuit (the brief's section 2, "in the air"): what the rules in pursuit/Air.ts mean, seen.
//   Heat 3  a news helicopter off by the freeway, its lamps winking; it stays to film what follows
//   Heat 4  "Air One" comes over your roof and holds ahead of you, its searchlight on the road where the rules have it:
//           hunting (wide, moving), locked (tighter, brighter, on your car too), lost (dim, wandering)
//   Heat 5  two jets low over the road every time the rules call them: over your roof on the boom in a burst of vapour,
//           then down in front of you for three seconds, their fire toward you, their shadows and its light running along
//           the road, dust lifting off both shoulders behind them, the parted traffic with its hazard lights on
//   and by night, from Heat 4, far searchlights sweep over the skyline in front of the county's glow
//   and with every heat the sky and the light on the road turn (airSky.ts); the light bars' own red and blue on the road
//   are the ground show's (ground.ts)
// Two draw calls, no texture, no render target; both buffers are made with the game and nothing is allocated or loaded
// in a run. It reads the rules and changes none of them.

import * as THREE from 'three';
import { ORIGIN } from '../../world/Path';
import type { PlayerView, Traffic } from '../../traffic/Traffic';
import type { Chase } from '../Chase';
import { clamp, lerp, rng, smoothstep } from '../../util';
import { airGeometry, HELI, JET, PART, type AirGeometry } from './airModels';
import { airframeMaterial, K, lightMaterial } from './airShader';
import { GAP, Heli, lead, over, Pair, PASS, slot, STATIONS, type Car } from './airFlight';
import { HeatSix, type Lights } from './heatSix';
import { HeatSky, type MoodTarget } from './airSky';

const MAX = 100, PUFFS = 22, HAZARDS = 8;
const M4 = new THREE.Matrix4(), E = new THREE.Euler(0, 0, 0, 'YXZ'), V = new THREE.Vector3(), L = new THREE.Vector3(), W = new THREE.Vector3(), R = new THREE.Vector3(), U = new THREE.Vector3(), F = new THREE.Vector3(), G = new THREE.Vector3();
const A = { x: 0, y: 0, z: 0, h: 0 }, B = { x: 0, y: 0, z: 0, h: 0 }, Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const V2 = new THREE.Color();
const BIG = { news: 1.25, cop: 1.25 }, SZ = new THREE.Vector3(), POOL = 3.9;           // (the size they are drawn; the bright pool's half width, m)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const GONE = new THREE.Matrix4().makeScale(0, 0, 0);

export interface AirWorld extends MoodTarget { readonly sunDir: THREE.Vector3; readonly cloudDark: number }
export interface AirFrame {
  chase: Chase; view: PlayerView; traffic: Traffic; env: AirWorld; scene: THREE.Scene; camera: THREE.Camera;
  root: THREE.Vector3;                               // where the car is drawn (scene metres)
  show: boolean; street: boolean; high: boolean; retro: boolean; hdr: boolean; still: boolean; outside: boolean;   // `still`: reduced motion; `outside`: the camera is outside the car
  hold?: boolean;                                    // Unstoppable Heat's comic page is up: its aircraft wait for it
  gap?: { l: number; r: number };                    // a phone on its side: the free sky between the rear view and the heat box, -1..1 of the picture (l >= r: not known)
}

export class AirShow {
  readonly group = new THREE.Group();
  readonly sky = new HeatSky();
  /** 0..1: the searchlight on your own car (Game lifts the hood's paint by it) */
  onCar = 0;
  /** (tests, the budget) quads and triangles in the last frame */
  stats = { quads: 0, tris: 0, bytes: 0 };
  readonly news = new Heli(11, { ahead: 620, side: -190, up: 90 });
  readonly cop = new Heli(3, { ahead: -70, side: -14, up: 40 });
  readonly jets = new Pair();
  /** Unstoppable Heat's five, holding over you (heatSix.ts) */
  readonly six = new HeatSix();
  private frames: Record<'high' | 'low', { mesh: THREE.Mesh; g: AirGeometry }>;
  private body: THREE.ShaderMaterial; private light: THREE.ShaderMaterial; private quads: THREE.Mesh;
  private at: Float32Array; private ax: Float32Array; private ay: Float32Array; private col: Float32Array;
  private bufs: THREE.InstancedBufferAttribute[]; private range = { start: 0, count: 0 };
  private n = 0; private t = 0; private lit = 0; private tight = 0;
  private car: Car = { x: 0, y: 0, z: 0, psi: 0, v: 0, path: null as unknown as Car['path'], s: 0, d: 0 };
  // the dust along both shoulders: where each puff stands (world metres), when it lifts
  private dust = { t: 1e9, x: new Float32Array(PUFFS), y: new Float32Array(PUFFS), z: new Float32Array(PUFFS), at: new Float32Array(PUFFS), side: new Float32Array(PUFFS), hx: 0, hz: 1 };
  private readonly inSky = { at: 0, sway: 0 };
  private was: Chase | null = null; private wasT = 0;
  private r = rng(5);

  constructor() {
    this.body = airframeMaterial(); this.light = lightMaterial();
    const make = (f: 'high' | 'low') => {
      const g = airGeometry(f), mesh = new THREE.Mesh(g.geometry, this.body);
      mesh.name = 'air-' + f; mesh.frustumCulled = false; mesh.visible = false; mesh.userData.retroSkip = mesh.userData.noAO = true; this.group.add(mesh);
      return { mesh, g };
    };
    this.frames = { high: make('high'), low: make('low') };
    const q = new THREE.InstancedBufferGeometry();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = new Float32Array(MAX * 4); this.ax = new Float32Array(MAX * 4); this.ay = new Float32Array(MAX * 4); this.col = new Float32Array(MAX * 4);
    const at = (name: string, a: Float32Array) => { const b = new THREE.InstancedBufferAttribute(a, 4).setUsage(THREE.DynamicDrawUsage); q.setAttribute(name, b); return b; };
    this.bufs = [at('iAt', this.at), at('iX', this.ax), at('iY', this.ay), at('iC', this.col)];
    q.instanceCount = 0;
    this.quads = new THREE.Mesh(q, this.light); this.quads.name = 'air-light'; this.quads.frustumCulled = false; this.quads.renderOrder = 4; this.quads.visible = false;
    this.quads.userData.retroSkip = this.quads.userData.noAO = true; this.group.add(this.quads);
    this.group.add(this.six.mesh); this.group.name = 'air-show'; this.group.visible = false;
    this.stats.bytes = this.frames.high.g.bytes + this.frames.low.g.bytes + this.six.bytes + MAX * 64;
  }

  private quad(kind: number, p: THREE.Vector3, x: THREE.Vector3, y: THREE.Vector3, r: number, g: number, b: number, a: number, seed = 0, par = 0) {
    const i = this.n; if (i >= MAX || a <= 0.002) return; this.n++;
    const o = i * 4, T = this.at, X = this.ax, Y = this.ay, C = this.col;
    T[o] = p.x; T[o + 1] = p.y; T[o + 2] = p.z; T[o + 3] = kind; X[o] = x.x; X[o + 1] = x.y; X[o + 2] = x.z; X[o + 3] = seed; Y[o] = y.x; Y[o + 1] = y.y; Y[o + 2] = y.z; Y[o + 3] = par;
    C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a;
  }
  /** a lamp seen from anywhere: it never gets smaller than about two pixels of a phone, however far */
  private lamp(p: THREE.Vector3, eye: THREE.Vector3, size: number, r: number, g: number, b: number, a: number) {
    const w = Math.max(size, p.distanceTo(eye) * 0.0075); V.copy(R).multiplyScalar(w); W.copy(U).multiplyScalar(w); this.quad(K.glow, p, V, W, r, g, b, a);
  }
  /** a quad lying on the road at `s`, `d`, turned with it, tilted with its grade and its slope across; `lift` keeps marks' own */
  private lie(kind: number, ahead: number, d: number, long: number, wide: number, lift: number, r: number, g: number, b: number, a: number, seed = 0, par = 0) {
    const c = this.car, e = Math.min(6, long * 0.5);
    over(c, ahead - e, d, A); over(c, ahead + e, d, B);
    F.set(B.x - A.x, B.y - A.y, B.z - A.z).normalize(); V.set(-Math.cos(A.h), 0, Math.sin(A.h)).multiplyScalar(wide); W.copy(F).multiplyScalar(long);
    L.set((A.x + B.x) / 2 - ORIGIN.x, (A.y + B.y) / 2 + lift + 0.07, (A.z + B.z) / 2 - ORIGIN.z); this.quad(kind, L, V, W, r, g, b, a, seed, par);
  }

  /** once a frame, before Environment.follow and the draw */
  frame(f: AirFrame, dt: number) {
    const X = f.chase, env = f.env, on = f.show, heat = X.heat;
    if (!on && !this.group.visible && this.sky.level === 1) return false;
    // a new run on the same rules: nothing of the last one stays in the air
    if (X !== this.was || X.t < this.wasT) { this.news.clear(); this.cop.clear(); this.jets.clear(X.jets.passes); this.six.clear(); this.dust.t = 1e9; this.sky.reset(1); this.lit = this.tight = 0; }
    this.was = X; this.wasT = X.t;
    const again = this.sky.tick(dt, heat, on, f.street);
    this.group.visible = on; if (!on) { this.onCar = 0; this.news.clear(); this.cop.clear(); this.jets.clear(X.jets.passes); this.six.clear(); this.dust.t = 1e9; return again; }
    this.t += dt; const t = this.t, v = f.view, c = this.car, still = f.still;
    c.x = f.root.x + ORIGIN.x; c.y = v.y - v.altitude; c.z = f.root.z + ORIGIN.z; c.psi = v.psi; c.v = v.v; c.path = v.path; c.d = v.d;
    c.s = v.s + (c.x - v.x) * Math.sin(v.psi) + (c.z - v.z) * Math.cos(v.psi);
    const lift = c.y - v.path.at(v.s, v.d, A).y, st = STATIONS[(f.camera as THREE.PerspectiveCamera).aspect > 1.1 ? (f.street ? 'streetWide' : 'roadWide') : f.street ? 'street' : 'road'];
    // (a phone on its side, on a freeway: both keep to the free piece of sky, wherever the rear view and the heat box leave it)
    const cam = f.camera as THREE.PerspectiveCamera, sky = st === STATIONS.roadWide ? (f.gap && f.gap.r > f.gap.l ? f.gap : GAP) : null, side = sky ? Math.tan(cam.fov * Math.PI / 360) * cam.aspect : 0, back = f.outside ? 7.5 : 0, newsAt = heat >= 4 ? st.news4 : st.news;
    this.news.tick(dt, heat >= 3, c, newsAt, 0, sky && slot(newsAt, true, sky, side, back, this.inSky));
    this.cop.tick(dt, heat >= 4 && !X.six, c, st.cop, this.jets.state !== 'none' ? 1 : 0, sky && slot(st.cop, false, sky, side, back, this.inSky));
    this.jets.tick(dt, X.jets.called, X.jets.in(X.t), X.jets.passes, c, f.street, !f.outside || (f.camera as THREE.PerspectiveCamera).aspect > 1.1, X.light['under']);
    this.six.tick(dt, X.six && !f.hold, c, cam.aspect > 1.1, still);
    if (this.jets.boomed) this.kick(c, v, f.street);

    // ---- the light everything is drawn in
    const day = env.daylight, night = 1 - day, u = this.body.uniforms, fog = f.scene.fog as THREE.Fog, k = this.light.uniforms;
    u.uSun.value.copy(env.sunDir); u.uSunC.value.copy(env.sun.color).multiplyScalar(env.sun.intensity * 0.32);
    u.uSky.value.copy(env.hemi.color).multiplyScalar(0.1 + 0.42 * day);
    u.uGround.value.copy(env.hemi.groundColor).multiplyScalar(0.34 * day);
    const cg = u.uGround.value as THREE.Color;                                                    // (the city under it at night: sodium on the freeway, neon in Anaheim)
    if (f.street) { cg.r += 0.12 * night; cg.g += 0.07 * night; cg.b += 0.2 * night; } else { cg.r += 0.15 * night; cg.g += 0.1 * night; cg.b += 0.065 * night; }
    u.uFog.value.copy(fog.color); u.uFogR.value.set(fog.near, fog.far); u.uFlat.value = f.retro ? 1 : 0;
    (u.uRim.value as THREE.Color).setRGB(lerp(0.26, 0.2, day), lerp(0.25, 0.22, day), lerp(0.36, 0.26, day)); u.uPool.value = this.lit * night * 0.22;
    k.uHdr.value = f.hdr ? 1 : 0; k.uFlat.value = f.retro ? 1 : 0; k.uFogR.value.set(fog.near, fog.far);
    (k.uAir.value as THREE.Color).copy(fog.color).lerp(V2.setRGB(0.85, 0.87, 0.9), 0.12 + 0.6 * day).multiplyScalar(0.45 + 0.4 * day);
    const me = f.camera.matrixWorld.elements; R.set(me[0], me[1], me[2]); U.set(me[4], me[5], me[6]); G.set(me[12], me[13], me[14]);
    this.n = 0;

    if (night > 0.3) this.county(f, night, t, still);
    this.searchlight(f, dt, v, lift, night);
    if (this.cop.here) this.helicopter(this.cop, PART.cop, PART.copTail, 4, t, still, night, BIG.cop); else { u.uM.value[PART.cop].copy(GONE); u.uM.value[PART.copTail].copy(GONE); u.uM.value[PART.lamp].copy(GONE); }
    if (this.news.here) this.helicopter(this.news, PART.news, PART.newsTail, 3, t, still, night, BIG.news); else { u.uM.value[PART.news].copy(GONE); u.uM.value[PART.newsTail].copy(GONE); }
    const jets = this.jets.state !== 'none';
    if (jets) { this.jet(this.jets.a, PART.jetA, v, lift, night, day, env); this.jet(this.jets.b, PART.jetB, v, lift, night, day, env); }
    u.uBurn.value = jets ? 5 : 0;
    this.six.draw(this.body, this as unknown as Lights, G, c, lift, night, day > 0.4 && env.sunDir.y > 0.2 ? 0.45 * day * (1 - env.cloudDark) : 0);
    this.dustUp(dt, night, day, env);
    if (X.jets.open > 0) this.hazards(f, t, still);

    // ---- into the buffers
    const F1 = this.frames[f.high ? 'high' : 'low'], F0 = this.frames[f.high ? 'low' : 'high'], from = this.news.here ? 0 : this.cop.here ? F1.g.news : F1.g.cop, to = jets ? F1.g.jets : this.cop.here ? F1.g.cop : this.news.here ? F1.g.news : 0;
    F0.mesh.visible = false; F1.mesh.visible = to > from; F1.g.geometry.setDrawRange(from, Math.max(0, to - from));
    this.quads.visible = this.n > 0; (this.quads.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n;
    this.range.count = this.n * 4;
    if (this.n) for (const b of this.bufs) { b.updateRanges.length = 0; b.updateRanges.push(this.range); b.needsUpdate = true; }
    this.stats.quads = this.n; this.stats.tris = Math.max(0, to - from) / 3 + (this.six.mesh.visible ? this.six.tris : 0) + this.n * 2;
    return again;
  }

  // the pool on the road where the rules have it, the beam down to it, and your own car lit when it has you
  private searchlight(f: AirFrame, dt: number, v: PlayerView, lift: number, night: number) {
    const S = f.chase.light, h = this.cop, want = S.state === 'off' || !h.here || !h.on ? 0 : S.state === 'locked' ? 1 : S.state === 'hunting' ? 0.8 : S.why === 'bridge' ? 0.16 : 0.5;
    this.lit += (want - this.lit) * (1 - Math.exp(-dt * 5)); this.tight += ((S.state === 'locked' ? 1 : 0) - this.tight) * (1 - Math.exp(-dt * 6));
    this.body.uniforms.uLamp.value = this.lit * 3.2; this.body.uniforms.uCalm.value = f.high && !f.retro ? 1 : 0;      // (High and Ultra: the jets shaped by the light under them, not lit flat)
    const off = Math.hypot((v.d - S.d) / Math.max(1, S.r), S.ds / Math.max(1, S.r * 1.7));
    this.onCar = this.lit > 0.01 ? this.lit * smoothstep(1.05, 0.6, off) * lerp(0.45, 1, night) : 0;
    if (!h.here) return;
    // the lamp turns to its light
    const m = this.pose(h, HELI.lamp.x, HELI.lamp.y, HELI.lamp.z), lamp = this.body.uniforms.uM.value[PART.lamp] as THREE.Matrix4;
    over(this.car, S.ds, S.d, B); const px = B.x - ORIGIN.x, py = B.y + lift, pz = B.z - ORIGIN.z, lx = m.x, ly = m.y, lz = m.z;
    F.set(px - lx, py - ly, pz - lz); const len = F.length(); F.multiplyScalar(1 / Math.max(1e-3, len)); Q.setFromUnitVectors(Z, F); lamp.compose(L.set(lx, ly, lz), Q, SZ.setScalar(BIG.cop * 1.5));
    if (this.lit < 0.01) return;
    // the bright pool is what the lamp throws; the rules' whole circle (S.r) is its spill. A little ahead of you, so its far edge shows from the seat
    const a = this.lit * lerp(0.55, f.retro ? (f.outside ? 2.1 : 1.35) : f.high ? (f.outside ? 0.95 : 0.3) : f.outside ? 1.7 : 0.5, night) * lerp(0.75, 1, this.tight), wide = POOL * lerp(1.25, 1, this.tight);
    this.lie(K.pool, S.ds + 3.4 * this.tight, S.d, S.r * 2.1, S.r, lift, 0.84, 0.93, 1, a, this.tight, wide / S.r);
    L.set(lx, ly, lz); this.lamp(L, G, 1.5, 0.85, 0.93, 1, this.lit * (0.5 + 1.3 * smoothstep(0.86, 1, -F.dot(V.copy(L).sub(G).normalize()))));
    // the beam: a flat ribbon turned to you, from the lamp to the pool
    W.set(px - lx, py - ly, pz - lz).multiplyScalar(0.5); L.set((px + lx) / 2, (py + ly) / 2, (pz + lz) / 2); V.copy(L).sub(G).cross(W).normalize().multiplyScalar(wide * 0.9);
    const haze = lerp(0.05, 0.15, night) * (1 + 0.7 * f.env.cloudDark);
    this.quad(K.beam, L, V, W, 0.8, 0.9, 1, this.lit * haze * lerp(0.85, 1.2, this.tight), f.still ? 0 : (this.t * 0.35) % 40, 0);
    if (this.onCar > 0.02 && f.outside) { L.copy(f.root); L.y += 0.75; V.copy(G).sub(L).normalize(); L.addScaledVector(V, 2.7); V.copy(R).multiplyScalar(1.02); W.copy(U).multiplyScalar(0.72); this.quad(K.gleam, L, V, W, 0.86, 0.94, 1, this.onCar * lerp(0.25, 1.5, night)); }
  }

  // a place on an aircraft, in the scene
  private pose(o: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number }, x: number, y: number, z: number) {
    E.set(o.pitch, o.yaw, o.roll); Q.setFromEuler(E); return L.set(x, y, z).multiplyScalar(BIG.cop).applyQuaternion(Q).add(V.set(o.x - ORIGIN.x, o.y, o.z - ORIGIN.z));
  }
  private helicopter(h: Heli, part: number, tail: number, blades: number, t: number, still: boolean, night: number, big: number) {
    const M = this.body.uniforms.uM.value as THREE.Matrix4[]; E.set(h.pitch, h.yaw, h.roll); Q.setFromEuler(E);
    M[part].compose(L.set(h.x - ORIGIN.x, h.y, h.z - ORIGIN.z), Q, SZ.setScalar(big));
    M[tail].copy(M[part]).multiply(M4.makeTranslation(HELI.tail.x, HELI.tail.y, HELI.tail.z));
    // the discs: the blades' smears go round slowly enough never to flicker (under 3 a second past one spot)
    // by night the city's light and its own lamps are on the blades: they stand pale against the dark sky
    const lit = night * night, spin = still ? 0.4 : (t * (2.7 / blades) * Math.PI * 2) % (Math.PI * 2);
    W.set(HELI.rotor.r * big, 0, 0).applyQuaternion(Q); V.set(0, 0, HELI.rotor.r * big).applyQuaternion(Q); this.quad(K.rotor, this.pose2(M[part], 0, HELI.rotor.y + 0.08, HELI.rotor.z), W, V, lit * 0.8, lit * 0.9, lit, 0.8, blades, spin);
    W.set(0, HELI.tail.r * big, 0).applyQuaternion(Q); V.set(0, 0, HELI.tail.r * big).applyQuaternion(Q); this.quad(K.rotor, this.pose2(M[part], HELI.tail.x + 0.1, HELI.tail.y, HELI.tail.z), W, V, lit * 0.8, lit * 0.9, lit, 0.75, 2, spin * 1.5);
    // its lamps: red left, green right, a white wink on the tail and a red one under it, once a second each
    const d = 0.5 + 0.7 * night, ease = (x: number) => (still ? 0.6 : smoothstep(0.0, 0.05, x) * smoothstep(0.24, 0.1, x));
    this.lamp(this.pose2(M[part], HELI.side.x, HELI.side.y, HELI.side.z), G, 0.5, 1, 0.06, 0.03, 0.8 * d); this.lamp(this.pose2(M[part], -HELI.side.x, HELI.side.y, HELI.side.z), G, 0.5, 0.05, 1, 0.25, 0.7 * d);
    this.lamp(this.pose2(M[part], 0, HELI.beacon.y, HELI.beacon.z), G, 0.9, 1, 1, 1, 1.5 * d * ease(t % 1)); this.lamp(this.pose2(M[part], 0, HELI.belly.y, HELI.belly.z), G, 0.9, 1, 0.05, 0.03, 1.6 * d * ease((t + 0.5) % 1));
  }
  private pose2(m: THREE.Matrix4, x: number, y: number, z: number) { return L.set(x, y, z).applyMatrix4(m); }

  // the sky behind it all: the glow over the county and the searchlights far off in it, fixed to the compass, behind the ranges
  private county(f: AirFrame, night: number, t: number, still: boolean) {
    const me = f.camera.matrixWorld.elements, psi = Math.atan2(-me[8], -me[10]), far = (f.camera as THREE.PerspectiveCamera).far * 0.84, h = this.sky.level, k = night * (f.street ? 0.6 : 1), hot = smoothstep(2.6, 5, h) * k, on = smoothstep(3.4, 5, h) * k;
    const s = Math.sin(psi), c = Math.cos(psi);
    if (hot > 0.02) { L.set(G.x + s * far, G.y + far * 0.1, G.z + c * far); V.set(-c * far * 1.3, 0, s * far * 1.3); W.set(0, far * 0.12, 0); this.quad(K.haze, L, V, W, 0.62, 0.17, 0.06, hot * (f.retro ? 0.85 : 0.2), psi, still ? 0 : t % 1000); }
    if (on < 0.02) return;
    const gap = 0.23, i0 = Math.round(psi / gap);
    for (let i = i0 - 3; i <= i0 + 3; i++) {
      const j = ((i % 27) + 27) % 27, az = (i + 0.35 * Math.sin(j * 7.3)) * gap, rel = wrap(az - psi), fade = smoothstep(0.75, 0.6, Math.abs(rel)); if (fade <= 0) continue;
      const lean = 0.5 * Math.sin((still ? 0 : t * (0.22 + 0.05 * Math.sin(j * 3.1))) + j * 2.4), z = far / Math.max(0.3, Math.cos(rel)), len = far * (0.17 + 0.05 * Math.sin(j * 5.7)), sl = Math.sin(lean) * len, cl = Math.cos(lean) * len;
      L.set(G.x + Math.sin(az) * z - c * sl, G.y + cl, G.z + Math.cos(az) * z + s * sl); W.set(-c * sl, cl, s * sl); V.set(-c * cl, -sl, s * cl).multiplyScalar(0.075); this.quad(K.far, L, V, W, 0.72, 0.82, 1, on * fade * (f.retro ? 0.34 : 0.05));
    }
  }

  private jet(o: Pair['a'], part: number, v: PlayerView, lift: number, night: number, day: number, env: AirWorld) {
    const P = this.jets, m = (this.body.uniforms.uM.value as THREE.Matrix4[])[part], u = P.u, out = P.state === 'out', big = PASS.size, hard = 1 + 0.35 * smoothstep(PASS.apart - 0.4, PASS.apart + 0.2, u);
    E.set(o.pitch, o.yaw, o.roll); Q.setFromEuler(E); m.compose(L.set(o.x - ORIGIN.x, o.y, o.z - ORIGIN.z), Q, SZ.setScalar(big));
    F.set(0, 0, -1).applyQuaternion(Q);
    // the burners, turned to you about their own length
    const len = 7.5 * hard;
    for (const k of [1, -1]) {
      this.pose2(m, JET.nozzle.x * k, JET.nozzle.y, JET.nozzle.z).addScaledVector(F, len * 0.96); W.copy(F).multiplyScalar(len); V.copy(L).sub(G).cross(W); const vl = V.length();
      V.multiplyScalar(1.5 / Math.max(1e-3, vl)); this.quad(K.burner, L, V, W, 1, 1, 1, (1 + 0.35 * night) * hard);
    }
    // seen from behind the fire is a pair of white-hot discs in one orange glow
    for (const k of [1, -1]) this.lamp(this.pose2(m, JET.nozzle.x * k, JET.nozzle.y, JET.nozzle.z - 0.1), G, 1.5 * hard, 1, 0.62, 0.3, 0.9 + 0.7 * night);
    this.lamp(this.pose2(m, 0, JET.nozzle.y, JET.nozzle.z - 0.6), G, 4.6 * hard, 1, 0.34, 0.09, 0.34 + 0.1 * night);
    // its lamps: red left, green right, steady
    this.lamp(this.pose2(m, JET.tip.x, JET.tip.y, JET.tip.z), G, 0.6, 1, 0.06, 0.03, 0.4 + 0.6 * night); this.lamp(this.pose2(m, -JET.tip.x, JET.tip.y, JET.tip.z), G, 0.6, 0.05, 1, 0.3, 0.35 + 0.5 * night);
    // vapour streaming off the wingtips, and the cloud that jumps round them in the shock
    const wet = (out ? 0.5 * smoothstep(PASS.after, 1.6, u) : 0.3 * smoothstep(-2.4, -0.4, u)) * lerp(0.55, 1, day), tl = 24;
    for (const k of [1, -1]) { this.pose2(m, JET.tip.x * k, JET.tip.y, JET.tip.z).addScaledVector(F, tl); W.copy(F).multiplyScalar(tl); V.copy(L).sub(G).cross(W); const vl = V.length(); V.multiplyScalar(0.55 / Math.max(1e-3, vl)); this.quad(K.trail, L, V, W, 1, 1, 1, wet, k * 3); }
    const cone = Math.max(Math.exp(-(((u - 0.12) / 0.2) ** 2)), 0.75 * Math.exp(-(((u - 1.15) / 0.35) ** 2)));
    if (cone > 0.02) { this.pose2(m, 0, 0.1, -1.2); W.copy(F).multiplyScalar(4.6 * big); V.copy(L).sub(G).cross(W).normalize().multiplyScalar(5.6 * big); this.quad(K.cone, L, V, W, 1, 1, 1, 0.6 * cone, u); }
    // on the road under it: its shadow by day, its fire's light
    const c = this.car, sp = Math.sin(c.psi), cp = Math.cos(c.psi), ds = (o.x - c.x) * sp + (o.z - c.z) * cp, high = o.y - c.y;
    if (Math.abs(ds) < 420 && high < 160) {
      const side = clamp(-(o.x - c.x) * cp + (o.z - c.z) * sp + v.d, v.path.paveL, v.path.paveR), low = smoothstep(130, 25, high);
      if (day > 0.4 && env.sunDir.y > 0.2) this.lie(K.shadow, ds, side, 8 * big, 7.4 * big, lift, 0, 0, 0, 0.55 * low * day * (1 - env.cloudDark), 0, 1);
      this.lie(K.wash, ds - 12, side, 26, 8, lift, 1, 0.42, 0.14, low * lerp(0.05, 0.24, night));
    }
  }

  // the boom: where each puff of dust will lift, along both shoulders the way the jets went
  private kick(c: Car, v: PlayerView, street: boolean) {
    const D = this.dust; D.t = 0; D.hx = Math.sin(c.psi); D.hz = Math.cos(c.psi);
    for (let i = 0; i < PUFFS; i++) {
      const side = i % 2 ? 1 : -1, ahead = 30 + (i >> 1) * (street ? 20 : 34) + this.r() * 12, d = side > 0 ? v.path.paveR + (street ? 1.6 : 3) : v.path.paveL - (street ? 1.6 : 3);
      over(c, ahead, d, A); D.x[i] = A.x; D.y[i] = A.y; D.z[i] = A.z; D.side[i] = side;
      let u = 0; while (u < 4 && lead(u, this.jets.low) + c.v * u < ahead + 12) u += 0.05;                       // (it lifts as they have just gone over)
      D.at[i] = u;
    }
  }
  private dustUp(dt: number, night: number, day: number, env: AirWorld) {
    const D = this.dust; if (D.t > 5) return; D.t += dt;
    const s = 0.13 + 0.62 * day, w = env.sun.color;
    for (let i = 0; i < PUFFS; i++) {
      const a = D.t - D.at[i]; if (a < 0 || a > 3.6) continue;
      const g = 1 - Math.exp(-a * 1.5), z = 1.3 + 5.4 * g; L.set(D.x[i] - ORIGIN.x + D.hx * 9 * g, D.y[i] + z * 0.55 + a * 0.5, D.z[i] - ORIGIN.z + D.hz * 9 * g);
      V.copy(R).multiplyScalar(z * 1.25); W.copy(U).multiplyScalar(z);
      const near = smoothstep(6, 20, L.distanceTo(G));                                             // (one you drive past never fills the screen)
      this.quad(K.smoke, L, V, W, s * (0.55 + 0.35 * w.r) * 0.86, s * (0.55 + 0.35 * w.g) * 0.7, s * (0.55 + 0.35 * w.b) * 0.52 + 0.02 * night, 0.62 * smoothstep(0, 0.25, a) * smoothstep(3.6, 1.2, a) * near, i * 0.37, a * 0.25);
    }
  }
  // the cars that have pulled over blink amber together, a little under one and a half times a second
  private hazards(f: AirFrame, t: number, still: boolean) {
    const T = f.traffic, v = f.view, on = still ? 0.55 : smoothstep(0.2, 0.5, 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.4)); let n = 0;
    for (const c of T.cars) {
      if (n >= HAZARDS) break; if (c.cop || Math.abs(c.leanBy ?? 0) < 0.35) continue;
      const dx = c.x - v.x, dz = c.z - v.z, ah = dx * Math.sin(v.psi) + dz * Math.cos(v.psi); if (ah < 4 || ah > 260) continue; n++;
      const k = T.classes[c.cls], b = -k.len / 2 - 0.06, sx = Math.sin(c.h), sz = Math.cos(c.h), wd = 0.78;
      for (const e of [1, -1]) { L.set(c.x - ORIGIN.x + sx * b - sz * wd * e, c.y + 0.82, c.z - ORIGIN.z + sz * b + sx * wd * e); this.lamp(L, G, 0.42, 1, 0.42, 0.04, on * 1.1); }
    }
  }
}
