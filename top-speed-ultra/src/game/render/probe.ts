// The local reflection probe (the max-graphics pass 2, 2026-12-07): a small cube map of the real surroundings, drawn
// from a point at the player's car a face at a time and filtered into the same kind of map the sky's environment map
// is (PMREM, the same 256 size, so every material keeps the program it has). The car's paint, glass, lamps and wheels
// take it in place of the generic sky scene, so they show the walls, the decks, the road, the traffic and the lamps of
// the place, and the light they take from around them falls under a deck as it does on the road.
//
// The budget, per frame: one step at most. A step is one face (the sky's layers drawn to the main camera's far plane,
// then the world to `far` metres over them) or, after the sixth face, the filter. The six faces of a cycle share one
// centre (no seams), put where the car will be while the finished map is shown. `every` spreads the steps over frames
// (1: a step a frame; 3: a step every third frame). The sun's shadow map is not redrawn for a face: the main view's
// is read. Nothing here runs on Retro, Low or Medium (Game.probeEvery).
import * as THREE from 'three';
import { packFloats, packed } from '../env/Environment';

export interface ProbeStats {
  on: boolean; size: number; every: number; cycles: number; cycleFrames: number; cycleMs: number;
  // the last cycle's steps: draw calls, triangles and the time each took on the CPU (ms, to the call's return), the six faces in the order drawn, then the filter
  calls: number[]; tris: number[]; ms: number[]; lead: number;
}

interface ProbeView {
  far: number; skyFar: number; sky: THREE.Object3D[]; hide: THREE.Object3D[]; key: string;
  district?: { clipTiles(camera: THREE.Camera | null): void } | null;
  details?: (centre: THREE.Vector3, refresh: boolean, leadSeconds: number) => THREE.Group;
}

export const PROBE_NEAR = 0.3;
const FACES = 6;
// the order the faces are drawn in: down and back first, the sides, then ahead and up last (the freshest when the map
// is swapped in: the deck overhead and the road ahead are what the bonnet and the glass show). Indices are the cube's
// (+x, -x, +y, -y, +z, -z); the car's heading picks which of the four sides is "ahead" (order()).
const SIDE = [0, 1, 4, 5];
const SIDE_DIR = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export class ReflectionProbe {
  private cube: THREE.WebGLCubeRenderTarget | null = null;
  private rig: THREE.CubeCamera | null = null;
  private pm: THREE.PMREMGenerator | null = null;
  private out: THREE.WebGLRenderTarget | null = null;
  private step = 0;                       // 0..5 the faces, 6 the filter
  private wait = 0;                       // frames until the next step
  private seq = [3, 0, 1, 4, 5, 2];
  private centre = new THREE.Vector3();
  private lastAt = new THREE.Vector3(1e9, 0, 0);
  private lastKey = '';
  private idleT = 0;
  private frames = 0; private t0 = 0; private cycleSeconds = 0.2;
  private hidden: THREE.Object3D[] = [];
  private clear = new THREE.Color();
  private mats = new Set<THREE.MeshStandardMaterial>();
  private applied = false;
  private cur = { calls: [] as number[], tris: [] as number[], ms: [] as number[] };
  readonly stats: ProbeStats = { on: false, size: 0, every: 0, cycles: 0, cycleFrames: 0, cycleMs: 0, calls: [], tris: [], ms: [], lead: 0 };
  /** this frame's step: its draw calls and triangles (0 on a frame without one), for the frame's own counts */
  frameCalls = 0; frameTris = 0;

  constructor(readonly size = 256, private readonly sharedFilter?: () => THREE.PMREMGenerator) {}

  /** the finished map (null until the first cycle is done) */
  get texture(): THREE.Texture | null { return this.stats.cycles > 0 && this.out ? this.out.texture : null; }

  /**
   * One frame's share of the work.
   * @param at the car's position; vel its velocity (m/s); psi its heading
   * @param every a step every `every` frames
   * @param far how far the world is drawn into a face (m); skyFar the main camera's far plane (the sky's layers)
   * @param sky the sky's layers (drawn first, on their own, to skyFar); hide what the map must not hold (the car)
   * @param key what the map depends on besides the place (the hour, the weather): a change redraws it at a standstill
   */
  update(r: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, vel: THREE.Vector3, psi: number, o: ProbeView & { every: number; dt: number }) {
    this.frameCalls = 0; this.frameTris = 0;
    this.stats.on = true; this.stats.every = o.every; this.stats.size = this.size;
    this.frames++;
    if (this.step === 0) {
      // at a standstill (paused, parked) the map is redrawn once a second, not every cycle; a new hour or weather at once
      this.idleT += o.dt;
      const moved = this.lastAt.distanceToSquared(at) > 0.25;
      if (this.stats.cycles > 0 && !moved && o.key === this.lastKey && this.idleT < 1) return;
    }
    if (this.wait > 0) { this.wait--; return; }
    this.wait = o.every - 1;
    this.doStep(r, scene, at, vel, psi, o);
  }

  /** a whole cycle now (the warm-up, a placement, a proof frame): six faces and the filter in this call */
  flush(r: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, psi: number, o: ProbeView) {
    const steps = this.flushSteps(r, scene, at, psi, o);
    while (!steps.next().done) { /* synchronous placement */ }
  }

  *flushSteps(r: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, psi: number, o: ProbeView) {
    this.step = 0;
    const zero = new THREE.Vector3(), view = { ...o, every: 1 };
    for (let k = 0; k <= FACES; k++) {
      this.doStep(r, scene, at, zero, psi, view);
      if (k < FACES) yield;
    }
    this.wait = 0; this.frameCalls = 0; this.frameTris = 0;     // (not a frame's step: the frame's counts leave it out)
  }

  private make(r: THREE.WebGLRenderer) {
    this.cube = new THREE.WebGLCubeRenderTarget(this.size, { type: THREE.HalfFloatType, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    if (packFloats(r)) packed(this.cube.texture);          // (half the memory: Environment.reflectionFilter)
    this.cube.texture.name = 'probe-cube';
    this.rig = new THREE.CubeCamera(PROBE_NEAR, 100, this.cube);
    // (CubeCamera sets its six cameras up on its first update; this is that set-up without the six renders)
    const rig = this.rig as THREE.CubeCamera & { coordinateSystem: number; updateCoordinateSystem(): void };
    rig.coordinateSystem = r.coordinateSystem; rig.updateCoordinateSystem();
    this.pm = this.sharedFilter?.() ?? new THREE.PMREMGenerator(r);
  }

  private order(psi: number) {
    // ahead: the side whose axis is nearest the heading (the car's forward is (sin psi, cos psi) in x, z)
    const fx = Math.sin(psi), fz = Math.cos(psi);
    let best = 0, bd = -2;
    for (let k = 0; k < 4; k++) { const d = SIDE_DIR[k][0] * fx + SIDE_DIR[k][1] * fz; if (d > bd) { bd = d; best = k; } }
    const back = best ^ 1, s = this.seq;
    s[0] = 3; s[1] = SIDE[back];
    let n = 2;
    for (let k = 0; k < 4; k++) if (k !== best && k !== back) s[n++] = SIDE[k];
    s[4] = SIDE[best]; s[5] = 2;
  }

  private doStep(r: THREE.WebGLRenderer, scene: THREE.Scene, at: THREE.Vector3, vel: THREE.Vector3, psi: number, o: ProbeView & { every: number }) {
    if (!this.cube) this.make(r);
    const cube = this.cube!, rig = this.rig!, t0 = performance.now();
    const info = r.info, auto = info.autoReset;
    let calls = 0, tris = 0, leadSeconds = 0;
    if (this.step === 0) {
      // the cycle's centre: where the car will be while this map is shown (it is finished one cycle from now and shown
      // for the next), at most 10 m on; 1.05 m over the road (door height: under it the road fills half the map)
      const v = vel.length(), lead = Math.min(10, v * this.cycleSeconds * 1.5);
      leadSeconds = v > 0.01 ? lead / v : 0;
      this.centre.copy(at).addScaledVector(vel, leadSeconds);
      this.centre.y += 1.05;
      this.stats.lead = lead;
      this.order(psi);
      this.frames = 0; this.t0 = t0;
      this.cur = { calls: [], tris: [], ms: [] };
      this.lastAt.copy(at); this.lastKey = o.key; this.idleT = 0;
    }
    const prevT = r.getRenderTarget(), prevFace = r.getActiveCubeFace(), prevMip = r.getActiveMipmapLevel(), prevAuto = r.autoClear;
    const sm = r.shadowMap, smAuto = sm.autoUpdate, smNeeds = sm.needsUpdate;
    const xr = r.xr.enabled; r.xr.enabled = false;
    info.autoReset = false;
    try {
      if (this.step < FACES) {
        const face = this.seq[this.step], cam = rig.children[face] as THREE.PerspectiveCamera;
        rig.position.copy(this.centre); rig.updateMatrixWorld(true);
        sm.autoUpdate = false; sm.needsUpdate = false;                 // the main view's shadow map, as it is
        const hidden = this.hidden; hidden.length = 0;
        for (const h of o.hide) hideMeshes(h, hidden);
        info.reset();
        r.setRenderTarget(cube, face);
        // 1. the sky's layers, each on its own (they are not lit, and so leave the scene's light state alone), to the
        // main camera's far plane, over the scene's background colour
        r.getClearColor(this.clear); const a = r.getClearAlpha();
        const bg = scene.background as THREE.Color | null;
        if (bg && (bg as THREE.Color).isColor) r.setClearColor(bg, 1);
        r.autoClear = false; r.clear(true, true, false);
        r.setClearColor(this.clear, a);
        cam.far = o.skyFar; cam.updateProjectionMatrix();
        for (const s of o.sky) if (s.visible) r.render(s, cam);
        // 2. the world over them, to `far`
        // (the scene's background colour would clear the face again: three clears for a colour background whatever
        // autoClear says, so it is taken off for this render)
        r.clearDepth();
        cam.far = o.far; cam.updateProjectionMatrix();
        scene.background = null;
        const details = o.details?.(this.centre, this.step === 0, leadSeconds);
        if (details) scene.add(details);
        // A lot can straddle two 160 m tiles. Broad bounding spheres alone submit
        // entire blocks to the downward face. Test each face in its own frustum.
        try {
          o.district?.clipTiles(cam);
          r.render(scene, cam);
        } finally {
          o.district?.clipTiles(null);
          if (details) scene.remove(details);
          scene.background = bg;
        }
        calls = info.render.calls; tris = info.render.triangles;
      } else {
        info.reset();
        this.out = this.pm!.fromCubemap(cube.texture, this.out ?? undefined);
        this.out.texture.name = 'probe-pmrem';
        calls = info.render.calls; tris = info.render.triangles;
      }
    } finally {
      // (here, not beside the world's draw: a context lost in the sky's draw threw past it and left the car hidden for
      // the rest of the visit, only its wheels showing; found by tests/ultra-loss.mjs, 2026-12-22)
      for (const h of this.hidden) h.visible = true;
      this.hidden.length = 0;
      sm.autoUpdate = smAuto; sm.needsUpdate = smNeeds;
      r.xr.enabled = xr; r.autoClear = prevAuto;
      r.setRenderTarget(prevT, prevFace, prevMip);
      info.autoReset = auto;
    }
    this.cur.calls.push(calls); this.cur.tris.push(tris); this.cur.ms.push(+(performance.now() - t0).toFixed(2));
    this.frameCalls += calls; this.frameTris += tris;
    if (this.step === FACES) {
      const st = this.stats, now = performance.now();
      st.cycles++; st.cycleFrames = this.frames + 1; st.cycleMs = +(now - this.t0).toFixed(1);
      st.calls = this.cur.calls; st.tris = this.cur.tris; st.ms = this.cur.ms;
      if (this.frames > 0) this.cycleSeconds = Math.min(1.5, Math.max(0.05, (now - this.t0) / 1000));
      this.step = 0;
    } else this.step++;
  }

  /** the materials that take the map (the car and selected trim), found again after the car is rebuilt or repainted */
  setMaterials(list: Iterable<THREE.Material>) {
    const was = this.applied;
    if (was) this.apply(false);
    this.mats.clear();
    for (const m of list) if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) this.mats.add(m as THREE.MeshStandardMaterial);
    if (was) this.apply(true);
  }
  get materialCount() { return this.mats.size; }

  /**
   * The map onto the car's materials (on) or off them (the sky's map again). The materials are shared with the
   * garage's stage, so the game puts the map on for its own views and takes it off for the stage's. Either map is the
   * same kind and size, so a material keeps its program.
   */
  apply(on: boolean) {
    const tex = on ? this.texture : null;
    if (!tex && !this.applied) return;
    for (const m of this.mats) m.envMap = tex;
    this.applied = !!tex;
  }
  get isApplied() { return this.applied; }

  /** a walk begins: only the finished map stays (the car stands where it stood). Without it the first pictures back had the open
   *  sky on the car until a new one was ready: a silver sill flashed white, and by night the whole picture rose (2026-12-28) */
  park() {
    this.apply(false);
    if (!this.texture) { this.dispose(); return; }
    this.cube?.dispose(); if (!this.sharedFilter) this.pm?.dispose();
    this.cube = null; this.rig = null; this.pm = null;
    this.step = 0; this.wait = 0; this.lastAt.set(1e9, 0, 0); this.frameCalls = 0; this.frameTris = 0;
  }

  /** let the GPU side go (the tier no longer runs it, or the context was lost: `drop` leaves the stale handles alone) */
  dispose(drop = false) {
    this.apply(false);
    if (!drop) { this.cube?.dispose(); this.out?.dispose(); if (!this.sharedFilter) this.pm?.dispose(); }
    this.cube = null; this.rig = null; this.pm = null; this.out = null;
    this.step = 0; this.wait = 0; this.lastAt.set(1e9, 0, 0);
    this.stats.on = false; this.stats.cycles = 0; this.stats.calls = []; this.stats.tris = []; this.stats.ms = [];
    this.frameCalls = 0; this.frameTris = 0;
  }
}

// hide what draws under `o` without hiding a light (a light leaving the scene changes every lit material's light
// state, and three then looks every one of their programs up again)
function hideMeshes(o: THREE.Object3D, out: THREE.Object3D[]) {
  if (!o.visible || (o as THREE.Light).isLight) return;
  if (!hasLight(o)) { o.visible = false; out.push(o); return; }
  for (const c of o.children) hideMeshes(c, out);
}
function hasLight(o: THREE.Object3D): boolean {
  if ((o as THREE.Light).isLight) return true;
  for (const c of o.children) if (hasLight(c)) return true;
  return false;
}
