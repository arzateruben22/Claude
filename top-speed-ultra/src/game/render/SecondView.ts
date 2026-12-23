// A second, small view of the scene on the finished frame (Pursuit's rear view, the sky camera) on the presets with post.
// It used to be drawn straight to the screen. Three keys a program on its output (tone mapping and colour space), and the
// screen's is not the composer's: so every material the little view showed was compiled a second time, on the driven frame
// that first showed it (31 to 36 programs in the first frame of the rear view: tests/no-new-programs.mjs), and from then on
// each of them changed program twice a frame. Now the scene is drawn into a small target of the composer's own kind, with
// the main view's own programs, and one small triangle pair puts it on the screen through the same tone curve.
// One target for both views (the sky camera is drawn before the main view, the rear view after it), as large as the larger.
import * as THREE from 'three';

export class SecondView {
  private target: THREE.WebGLRenderTarget;
  private at = new THREE.Vector4();
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private mat: THREE.ShaderMaterial;
  private quad: THREE.Mesh;

  /** samples: as many as the screen's own buffer has (0 on a phone), so the edges are as they were */
  constructor(samples: number) {
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.target.texture.name = 'second-view'; this.target.scissorTest = true;
    this.mat = new THREE.ShaderMaterial({
      name: 'second-view', depthTest: false, depthWrite: false, toneMapped: true,
      uniforms: { tView: { value: this.target.texture }, uSize: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }',
      // (texel for pixel: nothing is filtered)
      fragmentShader: 'uniform sampler2D tView; uniform vec2 uSize; varying vec2 vUv;\nvoid main() {\n  gl_FragColor = vec4( texelFetch( tView, ivec2( vUv * uSize ), 0 ).rgb, 1.0 );\n  #include <tonemapping_fragment>\n  #include <colorspace_fragment>\n}',
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); this.quad.frustumCulled = false; this.scene.add(this.quad);
  }

  private room(w: number, h: number) {
    const t = this.target;
    if (t.width < w || t.height < h) t.setSize(Math.max(t.width, w), Math.max(t.height, h));
    t.viewport.set(0, 0, w, h); t.scissor.set(0, 0, w, h);
  }

  /** behind the loading screen: the target at this size (device pixels) and the program that puts it on the screen */
  warm(r: THREE.WebGLRenderer, w: number, h: number) {
    this.room(Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h)));
    const prev = r.getRenderTarget();
    try { r.setRenderTarget(this.target); r.clear(); r.setRenderTarget(null); r.compile(this.scene, this.cam); } finally { r.setRenderTarget(prev); }
  }

  /** the scene from `camera` into the viewport and scissor the caller has set on the screen */
  render(r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
    r.setRenderTarget(null);
    const v = r.getCurrentViewport(this.at), auto = r.autoClear;
    if (v.z < 1 || v.w < 1) return;
    this.room(v.z, v.w); (this.mat.uniforms.uSize.value as THREE.Vector2).set(v.z, v.w);
    r.setRenderTarget(this.target);
    r.render(scene, camera);
    r.setRenderTarget(null);
    r.autoClear = false;
    try { r.render(this.scene, this.cam); } finally { r.autoClear = auto; }
  }

  dispose() { this.target.dispose(); this.mat.dispose(); this.quad.geometry.dispose(); }
}
