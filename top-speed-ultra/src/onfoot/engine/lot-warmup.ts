import * as THREE from 'three';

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
// Only take a slice while the door pose hasn't been reached yet. No waiting
// for unfinished work and no drawing a second frame behind the car.
export function warmLot(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera,
  mats: { asphalt: THREE.MeshStandardMaterial; concrete: THREE.MeshStandardMaterial }) {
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
  let depth: THREE.MeshDepthMaterial | null = null;
  return {
    step() {
      if ((!shadows && !queue.size) || renderer.getContext().isContextLost()) return;
      if (shadows) {
        shadows = false;
        // Three's PCF shadow pass uses the same depth program on the sun and
        // spots. Compile the ordinary, instanced and skinned caster variants
        // first. No geometry upload or full-size map until the actual draw.
        depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.BackSide });
        const geometry = new THREE.BufferGeometry();
        const casters = new THREE.Group();
        casters.add(new THREE.Mesh(geometry, depth), new THREE.InstancedMesh(geometry, depth, 1), new THREE.SkinnedMesh(geometry, depth));
        compileVenue(renderer, scene, camera, casters);
        return;
      }
      for (const t of queue) {
        queue.delete(t);
        try { renderer.initTexture(t); }
        catch (error) { queue.clear(); console.warn('Lot upload deferred to first draw', error); }
        break;
      }
    },
    finish() {
      // Keep depth programs alive until the real casters have acquired them.
      shadows = false;
      depth?.dispose();
      depth = null;
      queue.clear();
    },
  };
}
