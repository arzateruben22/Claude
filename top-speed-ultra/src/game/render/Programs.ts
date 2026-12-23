// The shader programs a drive will need, made behind its loading screen though the thing that wears them is not there yet
// (tests/no-new-programs.mjs drives through all of it and fails on one made later). Four kinds:
//  - spares: a sign's face, the ballpark's far silhouette, the rain. Each belongs to a piece of the world that comes and
//    goes, and three destroys a program with the last material that wears it, so it was compiled again at the next sign.
//    One hidden mesh of each stands in the scene from the start (`group`): the ordinary compile sees it, nothing draws it.
//  - the sun's shadow: its depth material for plain, instanced and instance-coloured casters. compile() leaves those out.
//  - the freeway's far end: the same roads and tiles cut on the seam of an off-ramp into Anaheim (RampView), and the
//    district's own materials, cut and whole. They come from a district made for the purpose and let go of at once.
//  - the other light set: lamps lit or not, when the hour or the weather can change under the drive.
// A program of three's is held by counting one more user (`usedTimes`), so it outlives the materials it was made for, and is
// given back when the world is built again for another preset.
import * as THREE from 'three';
import type { District } from '../anaheim/District';
import { MIRROR_LAYER } from '../anaheim/Mirror';
import { bowlMaterial } from '../anaheim/FreewayBowl';
import { signMaterial } from '../world/Roads';

interface Program { usedTimes: number; destroy(): void }
type Drawn = THREE.Mesh | THREE.InstancedMesh;

export class Programs {
  readonly group = new THREE.Group();
  private held = new Set<Program>();
  private stages: THREE.ShaderMaterial[] = [];     // (three also counts a ShaderMaterial's source: one of each stays)
  private done = new Set<string>();
  private world = new Map<string, THREE.Object3D>();   // one of each kind of thing the freeway draws, seen so far
  private casters: THREE.Object3D[] = [];
  private bare = new THREE.Scene();                // no lights, no haze: as three draws a shadow
  private unlit = new THREE.Scene();               // no lights: as the wet street's mirror draws

  constructor(private r: THREE.WebGLRenderer, rain: THREE.Material) {
    this.group.name = 'spares'; this.group.visible = false;
    const c = document.createElement('canvas'); c.width = c.height = 2;
    const x = c.getContext('2d')!; x.fillStyle = '#fff'; x.fillRect(0, 0, 2, 2); x.fillStyle = '#000'; x.fillRect(0, 0, 1, 2);   // (as a sign's face: never flat to the Retro look)
    const sign = new THREE.CanvasTexture(c); sign.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3));
    this.group.add(new THREE.Mesh(g, signMaterial(sign)), new THREE.Mesh(g, bowlMaterial().mat), new THREE.LineSegments(g, rain));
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
      if (p && !this.held.has(p)) { p.usedTimes++; this.held.add(p); }
    }
    return made;
  }

  // Three compiles for as many clipping planes as the last thing drawn had. One hidden draw with a plane, or without.
  private planes(n: 0 | 1) {
    const r = this.r, was = r.localClippingEnabled, auto = r.autoClear;
    const m = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, fog: false, clippingPlanes: n ? [new THREE.Plane(new THREE.Vector3(1, 0, 0), 0)] : [] });
    const s = new THREE.Scene(), o = new THREE.Mesh(new THREE.PlaneGeometry(0, 0), m); o.frustumCulled = false; s.add(o);
    r.localClippingEnabled = n > 0; r.autoClear = false;
    try { r.render(s, new THREE.OrthographicCamera()); } finally { r.localClippingEnabled = was; r.autoClear = auto; o.geometry.dispose(); m.dispose(); }
  }

  private static key(o: THREE.Object3D, m: THREE.Material) { const i = o as THREE.InstancedMesh; return `${m.uuid}|${i.isInstancedMesh ? (i.instanceColor ? 2 : 1) : 0}|${(i.geometry?.attributes.color as THREE.BufferAttribute | undefined)?.itemSize === 4 ? 4 : 3}|${o.layers.mask}`; }
  /** note what the freeway draws (kept without its geometry: a chunk goes, its shared materials stay). `userData.passing`:
   *  a material that goes with its chunk; the spares have one of each */
  see(roots: THREE.Object3D[]) {
    for (const [k, o] of Programs.kinds(roots)) {
      const x = o as THREE.InstancedMesh, m = x.material as THREE.Material;
      if (this.world.has(k) || Array.isArray(m) || m.userData.passing) continue;
      const four = (x.geometry.attributes.color as THREE.BufferAttribute | undefined)?.itemSize === 4;
      this.world.set(k, { material: m, isMesh: true, isInstancedMesh: x.isInstancedMesh, instanceColor: x.isInstancedMesh ? x.instanceColor && {} : undefined, layers: x.layers,
        geometry: { morphAttributes: {}, attributes: four ? { color: { itemSize: 4 } } : {} } } as unknown as THREE.Object3D);
    }
  }
  // one of each kind under these roots (a material on a mesh, on instances, on coloured instances)
  private static kinds(roots: THREE.Object3D[], out = new Map<string, THREE.Object3D>()) {
    for (const root of roots) root.traverse((o) => {
      const mat = (o as THREE.Mesh).material; if (!mat) return;
      for (const m of [mat].flat()) { const k = Programs.key(o, m); if (!out.has(k)) out.set(k, o); }
    });
    return out;
  }

  /** the shadow casters' programs, for the sun's own map */
  shadows(camera: THREE.Camera, map: THREE.WebGLRenderTarget | null) {
    if (!map) return;
    const r = this.r, prev = r.getRenderTarget();
    try { r.setRenderTarget(map); this.make(this.casters, camera, this.bare); } finally { r.setRenderTarget(prev); }
  }

  /** everything in the scene, for the target set now */
  everything(camera: THREE.Camera, scene: THREE.Scene) { return this.make(Programs.kinds([scene]).values(), camera, scene, false); }

  /** a street district and the freeway, each whole and cut at the ramp's seam, for `target` */
  town(o: { key: string; camera: THREE.Camera; scene: THREE.Scene; target: THREE.WebGLRenderTarget | null; shadow: THREE.WebGLRenderTarget | null; mirror: boolean; district: () => District; done: (d: District) => void }) {
    const r = this.r, prev = r.getRenderTarget(), camera = o.camera;
    if (this.done.has(o.key)) return;
    this.done.add(o.key);
    const cut = [...this.world.values(), ...Programs.kinds([this.group]).values()];
    const city = o.district();
    try {
      city.group.updateMatrixWorld(true);
      const all = [...Programs.kinds([city.group]).values()];
      const main = all.filter((x) => x.layers.isEnabled(0)), glass = o.mirror ? all.filter((x) => x.layers.isEnabled(MIRROR_LAYER)) : [];
      const deep = all.filter((x) => (x as THREE.Mesh).customDepthMaterial).map((x) => Object.create(x, { material: { value: (x as THREE.Mesh).customDepthMaterial } }) as THREE.Object3D);
      this.unlit.fog = o.scene.fog;
      for (const n of [1, 0] as const) {
        r.setRenderTarget(o.target); this.planes(n);
        this.make(n ? [...cut, ...main] : main, camera, o.scene);
        this.make(glass, camera, this.unlit);
      }
      if (o.shadow && deep.length) { r.setRenderTarget(o.shadow); this.make(deep, camera, this.bare); }
      r.setRenderTarget(o.target);
      this.keepSource(all, camera, o.scene);
    } finally { r.setRenderTarget(prev); o.done(city); }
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
    const programs = (this.r.info.programs ?? []) as unknown as Program[];
    if (!lost) for (const p of this.held) {
      if (--p.usedTimes > 0) continue;
      const i = programs.indexOf(p); if (i < 0) continue;
      programs[i] = programs[programs.length - 1]; programs.pop(); p.destroy();
    }
    for (const m of this.stages) m.dispose();
    this.held.clear(); this.stages.length = 0; this.done.clear(); this.world.clear();
  }
}
