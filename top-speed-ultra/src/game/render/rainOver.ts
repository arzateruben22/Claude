// The rain, drawn over the finished picture (Ultra, with the picture rebuilt over time: render/temporal.ts).
//
// Rain is 1,800 thin lines that are somewhere else every frame. Inside the scene they went through the picture's memory,
// which either forgot them (a tenth of each new frame: no rain to see) or, let through at six tenths, let every edge of
// the world through with them, unsmoothed: in rain the view through the windscreen flickered five times what a plain
// frame does (measured 2026-12-28, tests/ultra-temporal.mjs). Here the same lines are drawn after that pass, straight on
// the screen at its own pixels, and hidden by the scene's depth, which they read themselves (the screen has none).
import * as THREE from 'three';

export class RainOver {
  private proxy = new THREE.Scene();
  private spare: THREE.LineSegments;
  private u = { rainDepth: { value: null as THREE.Texture | null }, rainCanvas: { value: new THREE.Vector2(1, 1) } };
  readonly mat: THREE.LineBasicMaterial;

  constructor(private base: THREE.LineBasicMaterial) {
    const m = this.mat = new THREE.LineBasicMaterial({ color: base.color.getHex(), transparent: true, opacity: base.opacity, depthWrite: false, depthTest: false, toneMapped: false });   // (the picture under it is finished: its colour is the screen's)
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform highp sampler2D rainDepth;\nuniform vec2 rainCanvas;\nvoid main() {\n\tif ( gl_FragCoord.z > texture2D( rainDepth, gl_FragCoord.xy / rainCanvas ).x ) discard;');
    };
    m.customProgramCacheKey = () => 'rainOver1';
    this.proxy.matrixWorldAutoUpdate = false;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0], 3));
    this.spare = new THREE.LineSegments(g, m); this.spare.frustumCulled = false;
  }

  /** its program made now, under a loading screen, as the screen will ask for it (no program is made while driving) */
  warm(r: THREE.WebGLRenderer, camera: THREE.Camera, fog: THREE.Scene['fog']) {
    const to = r.getRenderTarget();
    this.proxy.fog = fog; this.proxy.children[0] = this.spare;
    r.setRenderTarget(null); r.compile(this.proxy, camera); r.setRenderTarget(to);
    this.proxy.children.length = 0;
  }

  /** after the frame's last pass: `rain` (the scene's own lines, hidden while the scene was drawn) over the screen.
   * `light`: how bright the hour leaves them (they pass no grade here; unlit, they would glow after dark).
   * `finer`: how many screen pixels a scene pixel is wide; a line one pixel wide is that much thinner here, and as much denser */
  draw(r: THREE.WebGLRenderer, rain: THREE.LineSegments, camera: THREE.Camera, depth: THREE.Texture, fog: THREE.Scene['fog'], finer: number, light = 1) {
    const own = rain.material, clear = r.autoClear, to = r.getRenderTarget();
    this.mat.opacity = Math.min(1, this.base.opacity * finer); this.mat.color.copy(this.base.color).multiplyScalar(light);
    this.u.rainDepth.value = depth; r.getDrawingBufferSize(this.u.rainCanvas.value);
    this.proxy.fog = fog; this.proxy.children[0] = rain; rain.material = this.mat;
    r.setRenderTarget(null); r.autoClear = false;
    try { r.render(this.proxy, camera); }
    finally { r.autoClear = clear; r.setRenderTarget(to); rain.material = own; this.proxy.children.length = 0; this.u.rainDepth.value = null; }
  }

  dispose() { this.mat.dispose(); this.spare.geometry.dispose(); }
}
