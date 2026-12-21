import * as THREE from 'three';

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
    const seen = new Set<THREE.Material>();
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
        if (!mt.visible || seen.has(mt)) continue;
        seen.add(mt);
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
