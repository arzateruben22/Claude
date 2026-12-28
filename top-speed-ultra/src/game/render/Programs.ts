// The shader programs a drive will need, made behind its loading screen though the thing that wears them is not there yet
// (tests/no-new-programs.mjs drives through all of it and fails on one made later). Four kinds:
//  - spares: a sign's face, the ballpark's far silhouette, the rain. Each belongs to a piece of the world that comes and
//    goes, and three destroys a program with the last material that wears it, so it was compiled again at the next sign.
//    One hidden mesh of each stands in the scene from the start (`group`): the ordinary compile sees it, nothing draws it.
//  - the sun's shadow: its depth material for plain, instanced and instance-coloured casters. compile() leaves those out.
//  - the freeway's far end: the same roads and tiles cut on the seam of an off-ramp into Anaheim (RampView), and the
//    district's own materials, cut and whole. About 65 programs (some 50 MB in the software driver here), so only for a drive
//    that can get there, and a few at a time: under the menu's cover, from a district made for the purpose and let go of; a
//    drive started before that is done waits for none of it and asks for them on the ramp, from the district it is coming to.
//  - the other light set: lamps lit or not, when the hour or the weather can change under the drive.
// A program of three's is held by counting one more user (`usedTimes`), so it outlives the materials it was made for, and is
// given back when the world is built again for another preset.
import * as THREE from 'three';
import type { District } from '../anaheim/District';
import { MIRROR_LAYER } from '../anaheim/Mirror';
import { bowlMaterial } from '../anaheim/FreewayBowl';
import { signMaterial } from '../world/Roads';

interface Program { usedTimes: number; destroy(): void; isReady(): boolean }
type Drawn = THREE.Mesh | THREE.InstancedMesh;

export class Programs {
  readonly group = new THREE.Group();
  private speck = new THREE.BufferGeometry();
  private held = new Set<Program>();
  private far = new Set<Program>();                 // (Anaheim's: a drive that cannot get there gives them back)
  private into = this.held;
  private stages: THREE.ShaderMaterial[] = [];     // (three also counts a ShaderMaterial's source: one of each stays)
  private done = new Set<string>();
  private world = new Map<string, THREE.Object3D>();   // one of each kind of thing the freeway draws, seen so far
  private casters: THREE.Object3D[] = [];
  private bare = new THREE.Scene();                // no lights, no haze: as three draws a shadow
  private unlit = new THREE.Scene();               // no lights: as the wet street's mirror draws

  constructor(private r: THREE.WebGLRenderer, rain: THREE.Material) {
    this.group.name = 'spares'; this.group.visible = false;
    // (two faces: the Retro look draws one that is mostly its ground another way than one full of letters)
    const face = (a: number, b: number) => { const t = new THREE.DataTexture(new Uint8Array([a, a, a, 255, b, b, b, 255, a, a, a, 255, b, b, b, 255]), 2, 2); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const sign = face(255, 0), plain = face(90, 90);
    const g = this.speck; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    this.group.add(new THREE.Mesh(g, signMaterial(sign)), new THREE.Mesh(g, signMaterial(plain)), new THREE.Mesh(g, bowlMaterial().mat), new THREE.LineSegments(g, rain));
    for (const kind of [0, 1, 2]) for (const cut of [false, true]) {
      const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(cut ? { map: sign, alphaTest: 0.5 } : {}) });
      if (!kind) { this.casters.push(new THREE.Mesh(g, m)); continue; }
      const o = new THREE.InstancedMesh(g, m, 1); if (kind === 2) o.setColorAt(0, new THREE.Color(1, 1, 1));
      this.casters.push(o);
    }
  }

  /** compile these for the target set now, under `scene`'s lights and haze; with `hold`, every program they wear is held */
  private make(items: Iterable<THREE.Object3D>, camera: THREE.Camera, scene: THREE.Scene, hold = true) {
    const all = [...items];
    const props = this.r.properties;
    // (three's compile walks what it is given twice: for lights, and for materials)
    const some = { traverse: (f: (o: THREE.Object3D) => void) => all.forEach(f), traverseVisible: () => {} } as unknown as THREE.Scene;
    const made = this.r.compile(some, camera, scene) as unknown as Set<THREE.Material>;
    if (hold) for (const m of made) {
      const p = (props.get(m) as { currentProgram?: Program }).currentProgram;
      if (p && !this.into.has(p)) { p.usedTimes++; this.into.add(p); }
    }
    return made;
  }

  // Three compiles for as many clipping planes as the last render left it with: an empty one, with a plane or without.
  private empty = new THREE.Scene();
  private planes(n: 0 | 1) {
    const r = this.r, was = r.clippingPlanes, auto = r.autoClear;
    r.clippingPlanes = n ? [new THREE.Plane()] : []; r.autoClear = false;
    try { r.render(this.empty, new THREE.OrthographicCamera()); } finally { r.clippingPlanes = was; r.autoClear = auto; }
  }

  private static key(o: THREE.Object3D, m: THREE.Material) { const i = o as THREE.InstancedMesh; return `${m.uuid}|${i.isInstancedMesh ? (i.instanceColor ? 2 : 1) : 0}|${(i.geometry?.attributes.color as THREE.BufferAttribute | undefined)?.itemSize === 4 ? 4 : 3}|${o.layers.mask}`; }
  /** note what the freeway draws (kept without its geometry: a chunk goes, its shared materials stay). `userData.passing`:
   *  a material that goes with its chunk; the spares have one of each */
  see(roots: THREE.Object3D[]) {
    for (const root of roots) root.traverse((o) => {
      const x = o as THREE.InstancedMesh; if (!x.material) return;
      for (const m of [x.material].flat()) {
        const k = Programs.key(x, m); if (this.world.has(k) || m.userData.passing) continue;
        const four = (x.geometry.attributes.color as THREE.BufferAttribute | undefined)?.itemSize === 4;
        this.world.set(k, { material: m, isMesh: true, isInstancedMesh: x.isInstancedMesh, instanceColor: x.isInstancedMesh ? x.instanceColor && {} : undefined, layers: x.layers,
          geometry: { morphAttributes: {}, attributes: four ? { color: { itemSize: 4 } } : {} } } as unknown as THREE.Object3D);
      }
    });
  }
  // one of each kind under these roots (a material on a mesh, on instances, on coloured instances)
  private static kinds(roots: THREE.Object3D[], out = new Map<string, THREE.Object3D>()) {
    for (const root of roots) root.traverse((o) => {
      const mat = (o as THREE.Mesh).material; if (!mat) return;
      for (const m of [mat].flat()) { const k = Programs.key(o, m); if (!out.has(k)) out.set(k, o); }
    });
    return out;
  }

  /** the shadow casters' programs */
  shadows(camera: THREE.Camera) { this.deep(this.casters, camera); }
  // (three keys on what kind of target it is, not on which: a pixel stands for the sun's map)
  private deep(items: THREE.Object3D[], camera: THREE.Camera) {
    if (!items.length) return;
    const r = this.r, prev = r.getRenderTarget(), t = new THREE.WebGLRenderTarget(1, 1);
    try { r.setRenderTarget(t); this.make(items, camera, this.bare); } finally { r.setRenderTarget(prev); t.dispose(); }
  }

  /** one material, as a plain mesh wears it, for `target` */
  one(m: THREE.Material, camera: THREE.Camera, scene: THREE.Scene, target: THREE.WebGLRenderTarget | null) {
    const r = this.r, prev = r.getRenderTarget(), o = new THREE.Mesh(this.speck, m);
    try { r.setRenderTarget(target); this.make([o], camera, scene); } finally { r.setRenderTarget(prev); }
  }

  /** these very things (their bones, their points' colours), for `target` */
  these(items: THREE.Object3D[], camera: THREE.Camera, scene: THREE.Scene, target: THREE.WebGLRenderTarget | null) {
    const r = this.r, prev = r.getRenderTarget();
    try { r.setRenderTarget(target); this.make(items, camera, scene, false); } finally { r.setRenderTarget(prev); }
  }

  /** everything in the scene, for the target set now */
  everything(camera: THREE.Camera, scene: THREE.Scene) { return this.make(Programs.kinds([scene]).values(), camera, scene, false); }

  // the work in hand (Anaheim's, or the menu's on the drive's light set): a few materials to a job
  private work: { key: string; keys?: string[]; jobs: (() => void)[]; close: () => void } | null = null;
  get busy() { return !!this.work; }
  knows(key: string) { return this.done.has(key); }
  /** nothing of Anaheim's left to ask for, and the driver has finished all of it */
  get settled() { if (this.work) return false; for (const p of this.far) if (!p.isReady()) return false; return true; }

  /** everything in the scene, for `target`, a few materials to a job */
  whole(o: { camera: THREE.Camera; scene: THREE.Scene; target: THREE.WebGLRenderTarget | null }) {
    if (this.work) return;
    const r = this.r, all = [...Programs.kinds([o.scene]).values()], jobs: (() => void)[] = [];
    for (let i = 0; i < all.length; i += 3) jobs.push(() => { const prev = r.getRenderTarget(); try { r.setRenderTarget(o.target); this.make(all.slice(i, i + 3), o.camera, o.scene, false); } finally { r.setRenderTarget(prev); } });
    this.work = { key: '', jobs, close: () => {} };
  }
  /** a street district and the freeway, each whole and cut at the ramp's seam, for `target`: lay the work out (`step` does it).
   *  `also`: a material of its that nothing in it wears yet. `close`: when it is done, or dropped */
  town(o: { key: string; camera: THREE.Camera; scene: THREE.Scene; target: THREE.WebGLRenderTarget | null; shadow: boolean; mirror: boolean; also?: (d: District) => THREE.Material; district: () => District; dress?: ((d: District) => void)[]; close: (d: District) => void }) {
    if (this.work) return;
    const r = this.r, camera = o.camera, jobs: (() => void)[] = [];
    const lay = (items: THREE.Object3D[], f: (some: THREE.Object3D[]) => void) => { for (let i = 0; i < items.length; i += 3) { const some = items.slice(i, i + 3); jobs.push(() => f(some)); } };
    const on = (n: 0 | 1, scene: THREE.Scene) => (some: THREE.Object3D[]) => { const prev = r.getRenderTarget(); this.unlit.fog = o.scene.fog; try { r.setRenderTarget(o.target); this.planes(n); this.make(some, camera, scene); if (n) this.planes(0); } finally { r.setRenderTarget(prev); } };
    // (the freeway's own kinds are cut by the ramp's plane; those seen since the last time are asked for on their own)
    const cut: THREE.Object3D[] = [], keys: string[] = [];
    for (const [k, x] of [...this.world, ...Programs.kinds([this.group])]) if (!this.done.has(o.key + k)) { keys.push(o.key + k); cut.push(x); }
    if (this.done.has(o.key)) {
      if (!cut.length) return;
      lay(cut, on(1, o.scene));
      this.work = { key: '', jobs, close: () => {} };
    } else {
      // (laid out in the work's own first steps: the district, what is still to put on it, then a job for every few materials)
      let city: District | undefined;
      jobs.push(() => { city = o.district(); jobs.unshift(...city.parts.splice(0)); }, ...(o.dress ?? []).map((f) => () => f(city!)), () => {
        if (!city) return;
        city.group.updateMatrixWorld(true);
        const all = [...Programs.kinds([city.group]).values()];
        const main = [...all.filter((x) => x.layers.isEnabled(0)), ...(o.also ? [new THREE.Mesh(this.speck, o.also(city))] : [])], glass = o.mirror ? all.filter((x) => x.layers.isEnabled(MIRROR_LAYER)) : [];
        const deep = all.filter((x) => (x as THREE.Mesh).customDepthMaterial).map((x) => Object.create(x, { material: { value: (x as THREE.Mesh).customDepthMaterial } }) as THREE.Object3D);
        // (what the ramp shows first comes first; the freeway's own whole too, or they go with the last of it)
        for (const n of [1, 0] as const) { lay([...cut, ...main], on(n, o.scene)); lay(glass, on(n, this.unlit)); if (n && o.shadow && deep.length) jobs.push(() => this.deep(deep, camera)); }
        jobs.push(() => { on(0, o.scene)([]); const prev = r.getRenderTarget(); try { r.setRenderTarget(o.target); this.keepSource(all, camera, o.scene); } finally { r.setRenderTarget(prev); } });
      });
      this.work = { key: o.key, jobs, close: () => { if (city) o.close(city); } };
    }
    this.work.keys = keys;
  }
  /** the next of it, for about `ms`; `wait`: only once the driver is through with what it was given before */
  step(ms: number, wait = false) {
    const w = this.work; if (!w) return;
    if (wait) for (const p of (this.r.info.programs ?? []) as unknown as Program[]) if (!p.isReady()) return;
    this.into = this.far;
    try { for (const t = performance.now(); w.jobs.length;) { w.jobs.shift()!(); if (performance.now() - t >= ms) break; } } catch (e) { this.into = this.held; this.drop(); throw e; }
    this.into = this.held;
    if (!w.jobs.length) { if (w.key) this.done.add(w.key); for (const k of w.keys ?? []) this.done.add(k); this.work = null; w.close(); }
  }
  /** leave the rest of it: what was made stays, and it is laid out again the next time */
  drop() { const w = this.work; this.work = null; w?.close(); }
  /** out for a walk: what the drive has stays, whatever it lets go of meanwhile; `on` false: it is back and drawn */
  park(on: boolean) {
    if (!on) { this.give(this.parked); return; }
    for (const p of (this.r.info.programs ?? []) as unknown as Program[]) if (!this.parked.has(p)) { p.usedTimes++; this.parked.add(p); }
  }
  private parked = new Set<Program>();
  /** a drive that cannot reach Anaheim: its programs go */
  letGo() {
    this.drop(); this.give(this.far);
    for (const m of this.stages) m.dispose();
    this.stages.length = 0; this.done.clear();
  }

  // Three numbers each ShaderMaterial's source for its key and forgets the number with the last material that has it. A copy
  // with no textures of its own stays for each.
  private keepSource(items: THREE.Object3D[], camera: THREE.Camera, scene: THREE.Scene) {
    const seen = new Set(this.stages.map((m) => m.fragmentShader + m.vertexShader)), kept: THREE.Object3D[] = [];
    for (const x of items) for (const m of [(x as Drawn).material].flat() as THREE.ShaderMaterial[]) {
      if (!m.isShaderMaterial || seen.has(m.fragmentShader + m.vertexShader)) continue;
      seen.add(m.fragmentShader + m.vertexShader);
      const u = m.uniforms, k = new THREE.ShaderMaterial();
      m.uniforms = {}; try { k.copy(m); } finally { m.uniforms = u; }
      k.clippingPlanes = null; k.onBeforeCompile = m.onBeforeCompile; k.customProgramCacheKey = m.customProgramCacheKey;
      this.stages.push(k); kept.push(Object.create(x, { material: { value: k } }) as THREE.Object3D);
    }
    this.make(kept, camera, scene);
  }

  /** give them back (a new preset's world, or, with `lost`, a context that took them with it) */
  release(lost = false) {
    if (lost) { this.held.clear(); this.far.clear(); this.parked.clear(); }
    this.letGo(); this.give(this.held); this.give(this.parked); this.world.clear();
  }
  private give(set: Set<Program>) {
    const programs = (this.r.info.programs ?? []) as unknown as Program[];
    for (const p of set) {
      if (--p.usedTimes > 0) continue;
      const i = programs.indexOf(p); if (i < 0) continue;
      programs[i] = programs[programs.length - 1]; programs.pop(); p.destroy();
    }
    set.clear();
  }
}
