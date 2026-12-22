// Anaheim neon pass 2: the wet street's mirror (Ultra and the other composer presets; Retro keeps the analytic
// skyline, StreetMesh). A planar reflection of the LIGHTS only: the signs, the megatowers, the sky bridges and the far
// ring are drawn once more from the camera turned over about the district's ground plane (the district is one plane),
// into a half-resolution target, and the ground's material reads it at each fragment's own place (StreetMesh:
// urbanMirror). The tiles, the cars and the trees are not in it (the dark things a night street's shine barely
// shows), so the pass is a handful of draw calls. It is the first thing the frame governor drops (Game: `extras`).
import * as THREE from 'three';

export const MIRROR_LAYER = 5;

export class Mirror {
  target: THREE.WebGLRenderTarget | null = null;
  readonly tex = { value: null as THREE.Texture | null };
  readonly matrix = { value: new THREE.Matrix4() };   // world position -> the target's uv (xy / w)
  readonly on = { value: 0 };
  calls = 0; tris = 0;
  private readonly cam = new THREE.PerspectiveCamera();
  private readonly plane = new THREE.Plane();
  private readonly n = new THREE.Vector3();
  private readonly o = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly t = new THREE.Vector3();
  private readonly u = new THREE.Vector3();
  private readonly size = new THREE.Vector2();
  private readonly clear = new THREE.Color();
  constructor() { this.cam.layers.set(MIRROR_LAYER); this.cam.matrixAutoUpdate = true; }

  /** bytes of the target as the memory model counts them (colour and depth) */
  get bytes() { return this.target ? Math.round(this.target.width * this.target.height * (8 * 4 / 3 + 4)) : 0; }

  private fit(r:THREE.WebGLRenderer, phone = false) {
    r.getDrawingBufferSize(this.size);
    // (repair: a phone's 1179-wide buffer gets a 512-wide mirror, not 590: it is read blurred)
    // (pass 3, item 3) sharper: desktop the full buffer up to 1920 wide, the phone 0.75 of its buffer (442x958 at
    // 393x852 x3, whose buffer is 590x1278), read with taps stretched along the screen's vertical (StreetMesh)
    // (review repair) the phone back to 0.5 of its buffer (295x639): 0.75 bought no visible detail through the
    // stretched taps, cost 3.3 MB on the binding phone case and its finer levels read as speckle
    const k = Math.min(phone ? 0.5 : 1, (phone ? 960 : 1920) / Math.max(this.size.x, 1));
    const w = Math.max(64, Math.round(this.size.x * k)), h = Math.max(64, Math.round(this.size.y * k));
    if (this.target && this.target.width === w && this.target.height === h) return;
    this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: true, stencilBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });   // (repair: the ground reads its blurred levels: a rough road's soft reflection for seven taps)
    this.target.texture.name = 'anaheim-mirror';
    this.tex.value = this.target.texture;
  }

  /** Draw the mirror for this frame's camera. `district` is the district group's world matrix (its ground is y = 0). */
  render(r:THREE.WebGLRenderer, scene:THREE.Scene, camera:THREE.PerspectiveCamera, district:THREE.Matrix4, phone = false) {
    this.fit(r, phone);
    const n = this.n.setFromMatrixColumn(district, 1).normalize(), o = this.o.setFromMatrixPosition(district);
    this.plane.setFromNormalAndCoplanarPoint(n, o);
    const e = camera.matrixWorld.elements;
    const eye = this.p.setFromMatrixPosition(camera.matrixWorld);
    if (this.plane.distanceToPoint(eye) < 0.05) { this.on.value = 0; return; }
    // the camera turned over: its place, the point it looks at and its up, each reflected
    const fwd = this.t.set(-e[8], -e[9], -e[10]), up = this.u.set(e[4], e[5], e[6]);
    const c = this.cam;
    c.position.copy(eye).addScaledVector(n, -2 * this.plane.distanceToPoint(eye));
    fwd.addScaledVector(n, -2 * fwd.dot(n)); up.addScaledVector(n, -2 * up.dot(n));
    c.up.copy(up);
    c.lookAt(fwd.add(c.position));
    c.near = camera.near; c.far = camera.far; c.fov = camera.fov; c.aspect = camera.aspect; c.zoom = camera.zoom;
    c.projectionMatrix.copy(camera.projectionMatrix); c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    c.updateMatrixWorld(true);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();
    this.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const bg = scene.background, target = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, alpha = r.getClearAlpha();
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    r.getClearColor(this.clear);
    scene.background = null; r.shadowMap.autoUpdate = false;
    r.setClearColor(0x000000, 0);
    r.setRenderTarget(this.target);
    r.clear(true, true, false);
    r.render(scene, c);
    r.setRenderTarget(target);
    r.setClearColor(this.clear, alpha);
    scene.background = bg; r.shadowMap.autoUpdate = auto;
    this.calls = r.info.render.calls - calls; this.tris = r.info.render.triangles - tris;
    this.on.value = 1;
  }
  off() { this.on.value = 0; }
  dispose() { this.target?.dispose(); this.target = null; this.tex.value = null; this.on.value = 0; }
}
