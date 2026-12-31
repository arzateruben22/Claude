import * as THREE from 'three';
import { finish, type Steps } from './slices';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { guestSheetMade } from '../blocky/guest-faces';
import { isDrawn } from '../../game/render/own-pixels';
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
  finish(compileSteps(renderer, scene, camera, casters));
}
/** the same a piece at a time: one compile for each material on each kind of object, a yield after each. All at once the graphics
 *  process had a hundred links to finish in one go, and nothing else was drawn till it had (4 to 13 s on the suite's machine) */
export function* compileSteps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, casters?: THREE.Group): Steps<void> {
  const found = new Map<string, THREE.Object3D>();
  (casters ?? scene).traverse((o) => {
    const m = o as THREE.SkinnedMesh & THREE.InstancedMesh; if (!m.material) return;
    const mats = m.material as THREE.Material | THREE.Material[], ids = Array.isArray(mats) ? mats.map((x) => x.uuid).join() : mats.uuid;
    const key = [ids, o.type, m.isSkinnedMesh, m.isInstancedMesh, !!m.instanceColor, Object.keys(m.geometry?.attributes ?? {}).join(), Object.keys(m.geometry?.morphAttributes ?? {}).join()].join('|');
    if (!found.has(key)) found.set(key, o);
  });
  for (const o of found.values()) {
    const prev = renderer.getRenderTarget(), fog = scene.fog, pixel = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
    try {
      // The depth pass has the real scene's light counts, but no fog.
      if (casters) scene.fog = null;
      renderer.setRenderTarget(pixel);
      renderer.compile({ traverse: (f: (o: THREE.Object3D) => void) => f(o), traverseVisible: () => {} } as unknown as THREE.Object3D, camera, scene);
    } catch (error) {
      // This is only a warm-up. The normal renderer can still compile on demand.
      console.warn('Venue precompile deferred to first draw', error);
      return;
    } finally {
      scene.fog = fog;
      renderer.setRenderTarget(prev);
      pixel.dispose();
    }
    yield;
  }
}

// Spend at most the 6 MiB reclaimed by releasing the sky filter. The maps
// here belong to the venue, never the driving scene that is about to retire.
// Only take a slice while the door pose hasn't been reached yet. No drawing a
// second frame behind the car, and no waiting beyond one budgeted slice.
const SHEETS = 40 * 1024 * 1024;
export function warmLot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  mats: { asphalt: THREE.MeshStandardMaterial; concrete: THREE.MeshStandardMaterial },
  post?: () => EffectComposer | null, more: (() => void)[] = [],
  arrivalMaps: readonly (THREE.Texture | null)[] = []) {
  const queue = new Set<THREE.Texture>();
  let room = 5.5 * 1024 * 1024;
  for (const t of [...arrivalMaps, mats.asphalt.map, mats.asphalt.normalMap, mats.concrete.map, mats.concrete.normalMap]) {
    if (!t || queue.has(t) || t.isRenderTargetTexture || t.type !== THREE.UnsignedByteType || !t.image) continue;
    const bytes = Math.ceil(t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1));
    if (!(bytes > 0) || bytes > 1.5 * 1024 * 1024 || bytes > room) continue;
    room -= bytes;
    queue.add(t);
  }
  // (2026-12-23) The venue's own drawn sheets (a 2D canvas: its pixels are read back and turned over on this thread, 37 ms
  // for V&V's 2048 x 1396 signs on the suite's machine), one a tick while the car stands parked: all at once they were
  // 90 of the 200 ms of the first walking frame at V&V on Ultra. The largest first, up to SHEETS bytes: the parked drive
  // is about 218 MB there and the walk's own peak 286, so with them the parked drive stays under that peak
  // (tests/venue-step-memory.mjs). Data textures cost a fifth of a millisecond and wait for the walk, as before.
  // Only while parked (step's `held`): one of 37 ms in the middle of the head turn would be seen. Not the live screens
  // (userData.live): their first walking frame draws them over and sends them again.
  const queued = new Set(queue);
  let sheets: THREE.Texture[] | null = null, parked = false;
  const nextSheet = () => {
    if (!sheets) {
      const found = new Map<THREE.Texture, number>();
      const add = (t: THREE.Texture | null) => {
        if (!t?.isTexture || queued.has(t) || t.userData.live || t.version < 1 || !isDrawn(t)) return;
        found.set(t, t.image.width * t.image.height * 4 * (t.generateMipmaps ? 4 / 3 : 1));
      };
      add(guestSheetMade());   // (it is only in the bodies' shader hook, on no material)
      scene.traverseVisible((o) => {
        const m = (o as THREE.Mesh).material;
        for (const mt of m ? (Array.isArray(m) ? m : [m]) : []) for (const v of Object.values(mt)) add(v as THREE.Texture | null);
      });
      let left = SHEETS;
      sheets = [...found].sort((a, b) => b[1] - a[1]).filter(([, bytes]) => bytes <= left && (left -= bytes, true)).map(([t]) => t).reverse();
    }
    return sheets.pop();
  };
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
  let lastStep = 0, linking = false;
  const firstUse = (budget: number, wait = false) => {
    linking = false;
    const t0 = performance.now();
    for (const p of renderer.info?.programs ?? []) {
      if (used.has(p)) continue;
      const ready = (p as { isReady?: () => boolean }).isReady;
      if (!wait && ready && !ready.call(p)) { linking = true; continue; }
      used.add(p);
      p.getUniforms(); p.getAttributes();
      if (performance.now() - t0 > budget) return false;
    }
    return true;
  };
  // the shadow pass's programs, then the scene's
  function* programs(): Steps<void> {
    if (renderer.shadowMap.enabled) yield* compileSteps(renderer, scene, camera, casterStandIns(scene, depth));
    // (2026-12-20) Once more over the whole scene, for what joined it after the build's own compile. At Lot 57
    // the path dots are made after it (an instanced, fogged basic material, used nowhere else), and their
    // program linked inside the first walking frame: a 66 to 100 ms wait there at HD 375 on the suite's software
    // GPU (tests/_park-trace.mjs), because reading the link back waits for every draw sent before it. Programs
    // already made are found by key and cost nothing.
    // (2026-12-29) It is the one compile now: the build's own is left to it, so that it can go a few programs at a time.
    yield* compileSteps(renderer, scene, camera);
  }
  let sweep: Steps<void> | null = programs();
  // one stage of the work; false once there is nothing left to do now
  const stage = (budget: number) => {
    if (sweep) { if (sweep.next().done) sweep = null; return true; }
    // The HD and Ultra frame's own passes, one a stage (postSteps), then the venue's extras.
    if (post) { const c = post(); post = undefined; if (c) more.unshift(...postSteps(renderer, scene, camera, c, standIns)); }
    const next = more.shift();
    if (next) {
      try { next(); }
      catch (error) { more.length = 0; console.warn('Venue post warm-up deferred to first draw', error); }
      return true;
    }
    if (!firstUse(budget) || moving) return false;
    for (const t of queue) {
      queue.delete(t);
      try { renderer.initTexture(t); }
      catch (error) { queue.clear(); console.warn('Lot upload deferred to first draw', error); }
      return true;
    }
    if (!parked) return false;
    try {
      const sheet = nextSheet();
      if (!sheet) return false;
      renderer.initTexture(sheet);
    } catch (error) { sheets = []; console.warn('Lot upload deferred to first draw', error); }
    return true;
  };
  // (2026-12-28) Get out tapped before the walk was built: the eye left for the door on the tick the build ended, about five
  // ticks of this work, and rest() below read the 70 programs still left in the first walking frame: 154 of its 269 to 312 ms
  // at Lot 57 on Ultra. Now it waits at the open door for them, WAIT ticks at most (CabinStep.canDrawLot).
  const WAIT = 60;
  let done = false, waited = 0, moving = false, asked = 0;
  return {
    /** nothing left to read or link before the first walking frame (or it has been waited for long enough) */
    get done() { return done || waited > WAIT; },
    /** budget: ms of work this tick (more while the parked view holds still). One stage at least, more while they fit.
     *  (2026-12-22) A slow tick gives a quarter of itself: the step out has about five ticks between the page and the swap
     *  on the suite's software GPU, four went to one-a-tick stages, and the first walking frame was left with every
     *  first-use read (45 programs at Lot 57 with the opening door, 27 before it). At 60 frames a second a quarter is
     *  4 ms, so there it is the budget as before. */
    step(budget = 4, held = false, driving = false) {
      moving = driving;
      // (2026-12-29) Built ahead while you still drive here: one new program at a time, each read back before the next is asked
      // for, every 150 ms at most, and nothing goes up to the GPU. The drive's own frames share the one graphics process
      if (moving) {
        parked = false; lastStep = 0;
        const t0 = performance.now();
        if (t0 - asked < 150 || renderer.getContext().isContextLost()) return;
        asked = t0;
        if (!firstUse(0) || linking) return;
        const n = () => renderer.info.programs?.length ?? 0, was = n();
        while (n() === was && performance.now() - t0 < budget && stage(0));
        return;
      }
      parked = held;
      if (!held) waited++;
      if (renderer.getContext().isContextLost()) return;
      const t0 = performance.now();
      if (lastStep) budget = Math.max(budget, Math.min(40, (t0 - lastStep) / 4));
      lastStep = t0;
      let more = true;
      for (let left = budget; left > 0 && (more = stage(left));) left = budget - (performance.now() - t0);
      if (!more && !linking) done = true;
    },
    // (2026-12-22) Get out tapped at once on a slow machine: the eye is at the door with programs still unread. One read
    // in the middle of the first walking frame waits for every draw sent before it (0.36 s for a single program at the
    // Studio on the suite's software GPU). Read what is left before that frame's first draw, where only the link is waited for.
    rest() { if (!renderer.getContext().isContextLost()) firstUse(Infinity, true); },
    finish() {
      // Keep depth programs alive until the real casters have acquired them.
      sweep = null;
      for (const m of depth.splice(0)) m.dispose();
      for (const o of standIns.splice(0)) (o as THREE.InstancedMesh).isInstancedMesh && (o as THREE.InstancedMesh).dispose();
      more.length = 0;
      queue.clear(); sheets = [];
    },
  };
}

export { uploadAhead } from '../../game/render/upload-ahead';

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
