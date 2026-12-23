import * as THREE from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';

// A hidden walking canvas still owns colour, depth and compositor surfaces.
// Leave it tiny during the drive on high-DPR phones. The first walking frame
// calls the regular resize path with the current orientation and preset.
export function lotBuffer(renderer: THREE.WebGLRenderer, crossing: boolean, coarse: boolean, dpr: number) {
  let deferred = crossing && coarse && dpr > 1;
  if (deferred) renderer.setDrawingBufferSize(1, 1, 1);
  return {
    resize(width: number, height: number, ratio: number) {
      if (!deferred) renderer.setDrawingBufferSize(width, height, ratio);
    },
    activate(resize: () => void) {
      if (!deferred) return;
      deferred = false;
      resize();
    },
  };
}

// Both the retro pass and the HD/Ultra composer draw the scene into a linear
// target. Compiling against the canvas builds different (tone mapped, sRGB)
// shaders. Choose the right variants without allocating the actual post chain.
export function compileVenue(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, casters?: THREE.Group) {
  const prev = renderer.getRenderTarget(), fog = scene.fog;
  const pixel = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  try {
    // The depth pass has the real scene's light counts, but no fog.
    if (casters) scene.fog = null;
    renderer.setRenderTarget(pixel);
    renderer.compile(casters ?? scene, camera, scene);
  } catch (error) {
    // This is only a warm-up. The normal renderer can still compile on demand.
    console.warn('Venue precompile deferred to first draw', error);
  } finally {
    scene.fog = fog;
    renderer.setRenderTarget(prev);
    pixel.dispose();
  }
}

// Spend at most the 6 MiB reclaimed by releasing the sky filter. The maps
// here belong to the venue, never the driving scene that is about to retire.
// Only take a slice while the door pose hasn't been reached yet. No drawing a
// second frame behind the car, and no waiting beyond one budgeted slice.
export function warmLot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  mats: { asphalt: THREE.MeshStandardMaterial; concrete: THREE.MeshStandardMaterial },
  post?: () => EffectComposer | null, more: (() => void)[] = []) {
  const queue = new Set<THREE.Texture>();
  let room = 5.5 * 1024 * 1024;
  for (const t of [mats.asphalt.map, mats.asphalt.normalMap, mats.concrete.map, mats.concrete.normalMap]) {
    if (!t || queue.has(t) || t.isRenderTargetTexture || t.type !== THREE.UnsignedByteType || !t.image) continue;
    const bytes = Math.ceil(t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1));
    if (!(bytes > 0) || bytes > 1.5 * 1024 * 1024 || bytes > room) continue;
    room -= bytes;
    queue.add(t);
  }
  let shadows = renderer.shadowMap.enabled;
  let swept = false;
  const depth: THREE.Material[] = [];
  const standIns: THREE.Object3D[] = [];
  // renderer.compile() only starts each link. The driver finishes it at the
  // program's first use: three reads the link log and looks up every uniform
  // and attribute there, a blocking round trip per program (3 to 17 ms each on
  // the suite's software GPU, 120 ms of the first walking frame in all). Take
  // those reads here, against a small budget per tick. With
  // KHR_parallel_shader_compile, skip a program that is still linking rather
  // than wait for it; a later tick gets it.
  const used = new WeakSet<object>();
  let lastStep = 0;
  const firstUse = (budget: number) => {
    const t0 = performance.now();
    for (const p of renderer.info?.programs ?? []) {
      if (used.has(p)) continue;
      const ready = (p as { isReady?: () => boolean }).isReady;
      if (ready && !ready.call(p)) continue;
      used.add(p);
      p.getUniforms(); p.getAttributes();
      if (performance.now() - t0 > budget) return false;
    }
    return true;
  };
  // one stage of the work; false once there is nothing left to do now
  const stage = (budget: number) => {
    if (shadows) {
      shadows = false;
      compileVenue(renderer, scene, camera, casterStandIns(scene, depth));
      return true;
    }
    // (2026-12-20) Once more over the whole scene, for what joined it after the build's own compile. At Lot 57
    // the path dots are made after it (an instanced, fogged basic material, used nowhere else), and their
    // program linked inside the first walking frame: a 66 to 100 ms wait there at HD 375 on the suite's software
    // GPU (tests/_park-trace.mjs), because reading the link back waits for every draw sent before it. Programs
    // already made are found by key and cost nothing.
    if (!swept) { swept = true; compileVenue(renderer, scene, camera); return true; }
    // The HD and Ultra frame's own passes, one a stage (postSteps), then the venue's extras.
    if (post) { const c = post(); post = undefined; if (c) more.unshift(...postSteps(renderer, scene, camera, c, standIns)); }
    const next = more.shift();
    if (next) {
      try { next(); }
      catch (error) { more.length = 0; console.warn('Venue post warm-up deferred to first draw', error); }
      return true;
    }
    if (!firstUse(budget)) return false;
    for (const t of queue) {
      queue.delete(t);
      try { renderer.initTexture(t); }
      catch (error) { queue.clear(); console.warn('Lot upload deferred to first draw', error); }
      return true;
    }
    return false;
  };
  return {
    /** budget: ms of work this tick (more while the parked view holds still). One stage at least, more while they fit.
     *  (2026-12-22) A slow tick gives a quarter of itself: the step out has about five ticks between the page and the swap
     *  on the suite's software GPU, four went to one-a-tick stages, and the first walking frame was left with every
     *  first-use read (45 programs at Lot 57 with the opening door, 27 before it). At 60 frames a second a quarter is
     *  4 ms, so there it is the budget as before. */
    step(budget = 4) {
      if (renderer.getContext().isContextLost()) return;
      const t0 = performance.now();
      if (lastStep) budget = Math.max(budget, Math.min(40, (t0 - lastStep) / 4));
      lastStep = t0;
      for (let left = budget; left > 0 && stage(left);) left = budget - (performance.now() - t0);
    },
    finish() {
      // Keep depth programs alive until the real casters have acquired them.
      shadows = false; swept = true;
      for (const m of depth.splice(0)) m.dispose();
      for (const o of standIns.splice(0)) (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
      more.length = 0;
      queue.clear();
    },
  };
}

// (2026-12-20) The maps a view is about to draw, uploaded before its first draw call instead of between them. three
// uploads a map when the first object using it is drawn, so on the first walking frame the uploads sat between draws
// whose pipelines the GPU process was still building. Chrome sends pixels through a ring buffer and, when it is full,
// waits for the GPU process to reach the oldest block, that is to finish every draw sent before it. At Vega &
// Vinnie's on HD 375 that wait was 941 ms of a 1010 ms first frame callback on the suite's software GPU (Chrome
// trace, tests/_park-trace.mjs with GPU_TRACE=1: six CommandBufferProxyImpl::WaitForToken, 87 to 338 ms each, under
// texSubImage2D of a 512, the 1024 x 2048 sign atlas and a 256 x 512 canvas). Uploaded first, a full ring waits only
// for earlier uploads. Same maps, same frame, after the drive has been retired: the phone memory rule is unchanged.
const _frustum = new THREE.Frustum(), _proj = new THREE.Matrix4();
export function uploadAhead(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  try {
    scene.updateMatrixWorld();
    if (camera.parent === null) camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_proj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const maps = new Set<THREE.Texture>();
    const take = (v: unknown) => {
      const t = v as THREE.Texture & { isVideoTexture?: boolean };
      if (!t || !t.isTexture || t.isRenderTargetTexture || t.isVideoTexture || !t.image || (t.image as { complete?: boolean }).complete === false) return;
      maps.add(t);
    };
    scene.traverseVisible((o) => {
      const m = o as THREE.Mesh;
      if (!m.material || !o.layers.test(camera.layers)) return;
      if (!(m.isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite)) return;
      if (o.frustumCulled && !((o as THREE.Sprite).isSprite ? _frustum.intersectsSprite(o as THREE.Sprite) : _frustum.intersectsObject(o))) return;
      for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!mt.visible) continue;
        const bag = mt as unknown as Record<string, unknown>;
        for (const k in bag) if (bag[k] && (bag[k] as THREE.Texture).isTexture) take(bag[k]);
        const u = (mt as THREE.ShaderMaterial).uniforms;
        if (u) for (const k in u) take(u[k]?.value);
      }
    });
    for (const t of maps) renderer.initTexture(t);
    return maps.size;
  } catch (error) {
    console.warn('Upload ahead deferred to first draw', error);
    return 0;
  }
}

// Three's PCF shadow pass draws every caster with one depth material, made
// over per caster: its side flipped, its map, alpha map, alpha test and
// displacement copied, and the object's kind (plain, instanced with or
// without colours, skinned). Each combination is its own program. Compiling
// only three of them left the other seven at Lot 57 Ultra (and two on Low)
// to link inside the first walking frame. Build one stand-in per combination
// this venue uses, on an empty geometry: nothing to upload, no shadow map.
const FLIP: Record<number, THREE.Side> = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
export function casterStandIns(scene: THREE.Object3D, made: THREE.Material[]) {
  const casters = new THREE.Group(), geometry = new THREE.BufferGeometry(), seen = new Set<string>();
  const add = (kind: number, material: THREE.Material) => {
    const o = kind === 3 ? new THREE.SkinnedMesh(geometry, material) : kind ? new THREE.InstancedMesh(geometry, material, 1) : new THREE.Mesh(geometry, material);
    if (kind === 2) (o as THREE.InstancedMesh).instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
    casters.add(o);
  };
  scene.traverse((o) => {
    const m = o as THREE.Mesh & { customDepthMaterial?: THREE.Material };
    if (!m.isMesh || !m.castShadow || !m.material) return;
    const im = m as unknown as THREE.InstancedMesh;
    const kind = (m as THREE.SkinnedMesh).isSkinnedMesh ? 3 : im.isInstancedMesh ? (im.instanceColor ? 2 : 1) : 0;
    if (m.customDepthMaterial) {
      const key = kind + '|custom|' + m.customDepthMaterial.uuid;
      if (!seen.has(key)) { seen.add(key); add(kind, m.customDepthMaterial); }
      return;
    }
    for (const mt of Array.isArray(m.material) ? m.material : [m.material]) {
      const src = mt as THREE.MeshStandardMaterial;
      const side = src.shadowSide ?? FLIP[src.side];
      const key = [kind, side, src.map?.channel ?? '-', src.alphaMap?.channel ?? '-', src.alphaTest > 0, !!src.displacementMap].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side, map: src.map ?? null, alphaMap: src.alphaMap ?? null,
        alphaTest: src.alphaTest, displacementMap: src.displacementMap ?? null });
      made.push(d);
      add(kind, d);
    }
  });
  // The plain variants always, as before: people and cars added after Park still find them.
  for (const kind of [0, 1, 3]) {
    const key = [kind, THREE.BackSide, '-', '-', false, false].join('|');
    if (seen.has(key)) continue;
    const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide });
    made.push(d);
    add(kind, d);
  }
  return casters;
}

// (2026-12-20) The HD and Ultra frame is a chain of fullscreen passes (ambient occlusion, its denoise and blend, the
// bloom's high pass, five blurs and composite, the output transform, the grade). Their materials exist as soon as the
// preset is applied, but their programs used to link on the first walking frame: 17 to 20 links and their blocking
// first-use reads, 100 ms (the taproom) and 195 ms (the cantina) of that frame at Ultra 375 on the suite's software
// GPU (tests/_park-trace.mjs, 2026-12-17). A program's key depends on the material's defines and on whether it draws
// to a target (linear, no tone map) or to the screen, never on the target's size. So each pass's materials are
// compiled here on one empty quad against a 1x1 target, or against the screen for the pass that presents: no chain
// target is allocated and nothing is drawn. One step a parked tick; warmLot's first-use reads follow.
export function postSteps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  composer: EffectComposer, keep: THREE.Object3D[]): (() => void)[] {
  const steps: (() => void)[] = [];
  const quad = new THREE.Mesh(new THREE.BufferGeometry()), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  const link = (materials: THREE.Material[], screen: boolean) => () => {
    const prev = renderer.getRenderTarget(), pixel = screen ? null : new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    try {
      renderer.setRenderTarget(pixel);
      for (const m of materials) { quad.material = m; renderer.compile(quad, flat); }
    } finally { renderer.setRenderTarget(prev); pixel?.dispose(); }
  };
  const enabled = composer.passes.filter((p) => p.enabled), last = enabled[enabled.length - 1];
  for (const pass of enabled) {
    const screen = pass === last && composer.renderToScreen;
    if (pass instanceof RenderPass) continue;                    // (the scene's own programs: compileVenue)
    if (pass instanceof GTAOPass) {
      // Its normal and depth pass draws every mesh with one normal material: a program per kind of object.
      const g = pass as GTAOPass & { normalMaterial: THREE.MeshNormalMaterial };
      steps.push(() => {
        const group = new THREE.Group(), empty = new THREE.BufferGeometry();
        const plain = new THREE.Mesh(empty, g.normalMaterial), inst = new THREE.InstancedMesh(empty, g.normalMaterial, 1);
        const tinted = new THREE.InstancedMesh(empty, g.normalMaterial, 1), skinned = new THREE.SkinnedMesh(empty, g.normalMaterial);
        tinted.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
        group.add(plain, inst, tinted, skinned); keep.push(inst, tinted);
        // (with the scene's lights and its fog: both are part of a program's key, lit and fogged or not)
        const prev = renderer.getRenderTarget(), pixel = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
        try { renderer.setRenderTarget(pixel); renderer.compile(group, camera, scene); }
        finally { renderer.setRenderTarget(prev); pixel.dispose(); }
      });
      // As render() leaves them: the copy never blends, the blend multiplies.
      g.copyMaterial.blending = THREE.NoBlending;
      steps.push(link([g.gtaoMaterial, g.pdMaterial], false), link([g.copyMaterial, g.blendMaterial], screen));
      continue;
    }
    if (pass instanceof UnrealBloomPass) {
      const b = pass as UnrealBloomPass & { blendMaterial: THREE.Material };
      steps.push(link([b.materialHighPassFilter, ...b.separableBlurMaterials.slice(0, 3)], false),
        link([...b.separableBlurMaterials.slice(3), b.compositeMaterial], false), link([b.blendMaterial], screen));
      continue;
    }
    const p = pass as Pass & { material?: THREE.ShaderMaterial; _outputColorSpace?: unknown };
    if (!p.material) continue;
    if ('_outputColorSpace' in p) {
      // The output pass writes its transfer and tone map defines on its first render. Let it, into one pixel, when
      // it is not the pass that presents; that is also its real program.
      const out = pass;
      steps.push(() => {
        const a = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }), b = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
        const prev = renderer.getRenderTarget(), to = out.renderToScreen;
        try { out.renderToScreen = false; out.render(renderer, b, a, 0, false); }
        finally { out.renderToScreen = to; renderer.setRenderTarget(prev); a.dispose(); b.dispose(); }
      });
      if (screen) steps.push(link([p.material], true));
      continue;
    }
    steps.push(link([p.material], screen));
  }
  return steps;
}
