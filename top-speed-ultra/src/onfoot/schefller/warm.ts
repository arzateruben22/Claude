// The first draw, made ahead of time. A program that is linked but never drawn still costs its first frame: three reads
// its link log and its uniforms, and the GPU process builds the pipeline (hundreds of ms on the suite's software GPU,
// tens on a phone). `warm(o)` draws one thing, alone, into one pixel of the kind of target the page draws to, so that
// cost lands in a build slice of its own, before the thing is ever seen. Nothing else in the scene is drawn or changed:
// the thing and the lights share a layer for the one draw, and no shadow map is touched.
import * as THREE from 'three';

const ALONE = 30;
/** ask for a thing's shaders without waiting for them: the driver links them on threads of its own while frames go on.
 *  Returns "are they done?", which never blocks. Drawn before then (drawAhead, or the real frame), it waits as before */
export function compileAhead(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, o: THREE.Object3D, samples = 0): () => boolean {
  if (r.getContext().isContextLost()) return () => true;
  // (a linear target like the page's own, and only what it shows: a body's hidden detail is not made before it is wanted)
  const was = r.getRenderTarget(), px = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }), parts: THREE.Object3D[] = [], mats = new Set<THREE.Material>();
  if (o.visible) o.traverseVisible((k) => parts.push(k)); else { o.visible = true; o.traverseVisible((k) => parts.push(k)); o.visible = false; }
  for (const k of parts) for (const m of [(k as THREE.Mesh).material ?? []].flat()) mats.add(m);
  try { r.setRenderTarget(px); r.compile({ traverseVisible() {}, traverse: (f: (k: THREE.Object3D) => void) => parts.forEach(f) } as unknown as THREE.Object3D, camera, scene); }
  catch (e) { console.warn('compiled ahead: left to its first draw', e); return () => true; }
  finally { r.setRenderTarget(was); px.dispose(); }
  return () => [...mats].every((m) => ((r.properties.get(m) as { currentProgram?: { isReady?(): boolean } }).currentProgram?.isReady?.() ?? true));
}
const drawn = new WeakSet<object>();
/** is there a shader in it that has never drawn? (the materials that share one pay for it once) */
export function firstDraw(r: THREE.WebGLRenderer, o: THREE.Object3D) {
  let first = false; const was = o.visible; o.visible = true; o.traverseVisible((k) => { for (const m of [(k as THREE.Mesh).material ?? []].flat()) { const p = (r.properties.get(m) as { currentProgram?: object }).currentProgram; if (p && !drawn.has(p)) { drawn.add(p); first = true; } } }); o.visible = was; return first;
}
/** `corners`: only the first half of a first draw, the corners' program (no pixel is written), so that the two halves can
 *  have a frame each: the room's shader held one frame 175 ms on the software GPU, in halves 70 and 130 */
export function drawAhead(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, o: THREE.Object3D, samples = 0, corners = false) {
  if (r.getContext().isContextLost()) return; const gl = r.getContext() as WebGL2RenderingContext;
  const eye = camera.clone(false), was = r.getRenderTarget(), px = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples }), S = r.shadowMap, keep = [S.autoUpdate, S.needsUpdate, r.info.autoReset, scene.matrixWorldAutoUpdate, r.autoClear] as const, bg = scene.background;
  const masks: [THREE.Object3D, number][] = [], shown: THREE.Object3D[] = [], culled: THREE.Object3D[] = []; let top = o; while (top.parent) top = top.parent; const hung = top !== scene; eye.layers.set(ALONE);
  if (hung) scene.add(top); for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) { shown.push(p); p.visible = true; }
  scene.traverse((k) => { if ((k as THREE.Light).isLight) { masks.push([k, k.layers.mask]); k.layers.enable(ALONE); } });
  // (what it holds stays hidden if it hides it: a body's other detail is not made before it is wanted)
  o.traverseVisible((k) => { masks.push([k, k.layers.mask]); k.layers.enable(ALONE); if (k.frustumCulled) { culled.push(k); k.frustumCulled = false; } }); o.updateWorldMatrix(true, true);
  try { S.autoUpdate = S.needsUpdate = false; r.info.autoReset = false; scene.matrixWorldAutoUpdate = false; scene.background = null; r.autoClear = true; r.setRenderTarget(px); if (corners) gl.enable(gl.RASTERIZER_DISCARD); r.render(scene, eye); }
  catch (e) { console.warn('drawn ahead: left to its first frame', e); }
  finally { if (corners) gl.disable(gl.RASTERIZER_DISCARD); [S.autoUpdate, S.needsUpdate, r.info.autoReset, scene.matrixWorldAutoUpdate, r.autoClear] = keep; scene.background = bg; for (const [k, m] of masks) k.layers.mask = m; for (const k of culled) k.frustumCulled = true; for (const k of shown) k.visible = false; if (hung) scene.remove(top); r.setRenderTarget(was); px.dispose(); }
}
