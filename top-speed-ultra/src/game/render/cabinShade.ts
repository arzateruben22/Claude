// The cabin's own shadow of the sun (Ultra graphics, the second leap, step 2, 2026-12-27;
// owner-refs/briefs/ultra-graphics-fable-plan-2026-12-27.md).
//
// WHY. From the seat the cabin is 56 % of a phone's picture and it was lit like a model. The sun's one shadow map covers
// 64 m of road at 3 cm a texel and is softened over three of them: a pillar 6 cm wide leaves a grey smudge on the dash
// and the roof none at all, so nothing moved across the cabin when the road turned.
//
// WHAT. One small depth picture of the player's car alone, seen from the sun, 3 m wide (2.9 mm a texel at 1024), and the
// cabin's materials read it for the sun's light: the pillars, the roof's edge, the mirror, the wheel and the driver's
// arms throw sharp shadows that swing across the dash, the wheel and the seats as the car turns. The world's shadows
// (bridges, walls, lorries) still come from the sun's big map, which these materials read 1.7 m nearer the sun, past
// the car's own shell, so the shell's smudge is not laid over the sharp one.
//
// COST. One depth target (3 MB at 1024, given back while the player walks). It is drawn again only when the sun has
// moved in the car's frame (a turn, a grade, a lean) or the wheel has, and at least every 20th frame.
import * as THREE from 'three';

/** the share of the sun kept in the cabin's own shade: the light off the road, the bonnet and the lit trim that still
 * reaches a shaded part (the arms keep the same, preview/hands-sun.ts SUN_FILL). Without it the whole cabin under a
 * high sun behind the car went flat and dark, the wheel's rim without a highlight */
export const FILL = 0.3;
/** how far (m) toward the sun the cabin reads the sun's big map: past the car's own shell */
export const SHELL = 1.7;
const HALF = 1.5, REACH = 5, SIZE = 1024;
/** the middle of the box, in the car body's frame */
const MID = new THREE.Vector3(0, 0.95, -0.3);   // (the dash's front edge is 1.1 m ahead of the seat, the carpet 1.3: both well inside)

// What the shaders read when there is no cabin picture (Retro's presets, before the first one, after it is given back): a
// depth picture of one pixel, compared as the real one is. With nothing bound WebGL2 refuses every draw of a material
// that names a shadow sampler ("mismatch between texture format and sampler type"): on Retro Low the arms were gone, on
// Retro Medium the whole cabin (2026-12-28).
const NONE = new THREE.DepthTexture(1, 1, THREE.UnsignedShortType);
NONE.compareFunction = THREE.LessEqualCompare; NONE.magFilter = NONE.minFilter = THREE.LinearFilter;
NONE.needsUpdate = true;   // (a texture never marked is never uploaded: three's own stand-in for a shadow sampler is such a one)
// one set for every patched material: off (cabinOn 0) the shaders give exactly what they gave before
const U = {
  cabinMap: { value: NONE as THREE.Texture },
  cabinMatrix: { value: new THREE.Matrix4() },
  cabinOn: { value: 0 },
  cabinSun: { value: new THREE.Vector3() },
  cabinDir: { value: new THREE.Vector3(0, 1, 0) },
  cabinTexel: { value: 1 / SIZE },
};

const VERT_HEAD = 'uniform mat4 cabinMatrix;\nuniform vec3 cabinSun;\nuniform vec3 cabinDir;\nvarying vec3 vCabin;\n';
const VERT_BODY = `
{
  vec4 cabinW = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    cabinW = instanceMatrix * cabinW;
  #endif
  cabinW = modelMatrix * cabinW;
  vec3 cabinN = inverseTransformDirection( transformedNormal, viewMatrix );
  cabinW.xyz += cabinN * ( 0.003 + 0.011 * ( 1.0 - abs( dot( cabinN, cabinDir ) ) ) );   // (more where the sun grazes: no acne)
  vCabin = ( cabinMatrix * cabinW ).xyz;
}
`;
const FRAG_HEAD = `
precision highp sampler2DShadow;
uniform sampler2DShadow cabinMap;
uniform float cabinOn;
uniform float cabinTexel;
varying vec3 vCabin;
// the sun's share at this point by the cabin's picture (1 lit .. 0 shaded) and, in w, how much that counts here (0 outside
// the picture or when it is off)
float cabinRaw( out float w ) {
  w = 0.0;
  if ( cabinOn <= 0.0 ) return 1.0;
  vec2 e = abs( vCabin.xy - 0.5 );
  w = ( 1.0 - smoothstep( 0.44, 0.5, max( e.x, e.y ) ) ) * step( vCabin.z, 1.0 ) * cabinOn;
  if ( w <= 0.0 ) return 1.0;
  // (five readings 1.8 texels apart, each already a blend of four: an edge about a centimetre wide, as the sun's is a
  // metre behind a pillar)
  float z = vCabin.z - 0.0006, t = cabinTexel * 1.8;
  return texture( cabinMap, vec3( vCabin.xy, z ) ) * 0.28
    + ( texture( cabinMap, vec3( vCabin.xy + vec2( t, 0.4 * t ), z ) ) + texture( cabinMap, vec3( vCabin.xy + vec2( -0.4 * t, t ), z ) )
      + texture( cabinMap, vec3( vCabin.xy + vec2( -t, -0.4 * t ), z ) ) + texture( cabinMap, vec3( vCabin.xy + vec2( 0.4 * t, -t ), z ) ) ) * 0.18;
}
float cabinShade() { float w; float s = cabinRaw( w ); return mix( 1.0, s, w ); }
`;
const SUN_LINE = 'getDirectionalLightInfo( directionalLight, directLight );';
const PUSH_FROM = 'shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );';

/** true when three's chunks still hold the lines this file rewrites (tests/ultra-cabin.mjs) */
export const cabinChunksFit = () => THREE.ShaderChunk.lights_fragment_begin.includes(SUN_LINE) && THREE.ShaderChunk.shadowmap_vertex.includes(PUSH_FROM);

/**
 * For a material with its own sun term (the driver's arms, preview/hands-sun.ts): the uniforms, the place in the cabin's
 * picture and `cabinShade()` (1 lit .. 0 shaded; `cabinOn` 0 when off), without touching its lights.
 */
export function cabinReads(sh: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) {
  Object.assign(sh.uniforms, U);
  sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', FRAG_HEAD + 'void main() {');
}

const PATCHED = '__cabinShade';
function patch(m: THREE.Material) {
  const st = m as THREE.MeshStandardMaterial & { [PATCHED]?: boolean };
  if (st[PATCHED] || !st.isMeshStandardMaterial || st.transparent) return;
  st[PATCHED] = true;
  const has = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
  const src = has ? String(m.onBeforeCompile) : '';   // (its text before binding: a bound function's is the same for all)
  const own = has ? m.onBeforeCompile.bind(m) : null;
  const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey.bind(m) : null;
  m.onBeforeCompile = (sh, r) => {
    own?.(sh, r);
    // (the Retro style's toon twin runs this hook on a toon shader: it stays exactly as it was)
    if (!sh.fragmentShader.includes('#include <lights_physical_fragment>') || !sh.fragmentShader.includes('#include <lights_fragment_begin>')) return;
    Object.assign(sh.uniforms, U);
    sh.vertexShader = VERT_HEAD + sh.vertexShader
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace(PUSH_FROM, PUSH_FROM.replace(', 0 );', ', 0 ) + vec4( cabinSun, 0.0 );')))
      .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_BODY);
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', FRAG_HEAD + 'void main() {')
      .replace('#include <lights_fragment_begin>', 'float cabinLit = mix( ' + FILL.toFixed(2) + ', 1.0, cabinShade() );\n' + THREE.ShaderChunk.lights_fragment_begin.replace(SUN_LINE, SUN_LINE + '\n\t\tdirectLight.color *= cabinLit;'));
  };
  m.customProgramCacheKey = () => (ownKey ? ownKey() : src) + '|cabin';
  m.needsUpdate = true;
}

/**
 * The cabin's materials take the cabin's shadow (PlayerCar, once per cabin built). `car`: the whole car the cabin sits in.
 * A material the cabin shares with a part outside it (the carbon of four cars' sills and splitters is the cabin's own)
 * is not touched: the cabin's meshes get a copy of their own, and the outside keeps the scene's shadows alone, as before.
 */
export function cabinReceives(root: THREE.Object3D, car?: THREE.Object3D) {
  const outside = new Set<THREE.Material>(), copies = new Map<THREE.Material, THREE.Material>();
  const each = (o: THREE.Object3D, f: (m: THREE.Material) => void) => { const m = (o as THREE.Mesh).material; if ((o as THREE.Mesh).isMesh && m) (Array.isArray(m) ? m : [m]).forEach(f); };
  const walk = (o: THREE.Object3D) => { if (o === root) return; each(o, (m) => outside.add(m)); o.children.forEach(walk); };
  if (car) walk(car);
  const own = (m: THREE.Material) => {
    if (!outside.has(m) || !(m as THREE.MeshStandardMaterial).isMeshStandardMaterial || m.transparent) return m;
    let c = copies.get(m);
    if (!c) {
      c = m.clone(); c.name = m.name;
      // (a copy does not take these two along)
      if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) c.onBeforeCompile = m.onBeforeCompile;
      if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey;
      copies.set(m, c);
    }
    return c;
  };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh, m = mesh.material;
    if (!mesh.isMesh || !m) return;
    if (Array.isArray(m)) { mesh.material = m.map(own); (mesh.material as THREE.Material[]).forEach(patch); } else { mesh.material = own(m); patch(mesh.material as THREE.Material); }
  });
  return copies.size;
}

export class CabinShade {
  private target: THREE.WebGLRenderTarget | null = null;
  private cam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 0.1, 2 * REACH);
  private proxy = new THREE.Scene();
  private depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private local = new THREE.Matrix4();          // the sun's view of the car, in the car body's frame, as last drawn
  private inv = new THREE.Matrix4();
  private at = new THREE.Vector3();
  private sunL = new THREE.Vector3();
  private drawnSun = new THREE.Vector3();
  private drawnWheel = 1e9;
  private drawnArms = 1e9;
  private rev = -1;
  private since = 1e9;
  private hidden: THREE.Object3D[] = [];
  private was = new Uint8Array(0);
  private casters: THREE.Object3D | null = null;
  private clear = new THREE.Color();
  /** how many times the car was drawn for it (tests) */
  draws = 0;
  /** for looking only (tools/ultra-views.mjs --eval): 1 the cabin's picture alone, 2 the big map's nearer reading alone */
  debug = 0;

  constructor() {
    this.proxy.matrixWorldAutoUpdate = false;
    this.proxy.overrideMaterial = this.depth;
  }

  get on() { return U.cabinOn.value > 0; }
  bytes() { return this.target ? SIZE * SIZE * 3 : 0; }

  /** what must not throw a shadow: glass and everything else see-through, lights' helpers, what casts none anyway */
  private gather(body: THREE.Object3D) {
    this.casters = body; this.hidden.length = 0;
    body.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if ((o as THREE.Points).isPoints || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite) { this.hidden.push(o); return; }
      if (!mesh.isMesh) return;
      const m = mesh.material, see = Array.isArray(m) ? m.every((x) => x.transparent || x.alphaTest > 0) : m.transparent || m.alphaTest > 0;
      // (the glass's black border is a row of the glass's own grid cells, 5 cm each: its stepped inner edge, hidden from
      // the seat by the pillars, drew a saw-tooth along every pillar's shadow on the dash. The pillars and the roof are
      // the body's shell, which casts)
      if (!mesh.castShadow || see || /^(frit|dust|glass)/i.test(o.name)) this.hidden.push(o);
    });
    if (this.was.length < this.hidden.length) this.was = new Uint8Array(this.hidden.length + 16);
  }
  /** the picture is drawn again with the next frame (a restored context: its texture came back empty) */
  stale() { this.since = 1e9; }

  /** off: the cabin is lit as it was */
  off() { U.cabinOn.value = 0; U.cabinSun.value.set(0, 0, 0); }

  /**
   * Once a frame, before the scene is drawn. `sun` points at the sun (world); `wheel` is the steering wheel's angle,
   * `arms` a number that moves when the arms do, `rev` one that changes when the body's parts are built again or shown
   * and hidden (PlayerCar.shapeRev). Returns true when the car was drawn again.
   */
  update(r: THREE.WebGLRenderer, body: THREE.Object3D, sun: THREE.Vector3, wheel: number, arms: number, rev: number, strength: number): boolean {
    if (strength <= 0) { this.off(); return false; }
    body.updateWorldMatrix(true, false);
    this.inv.copy(body.matrixWorld).invert();
    this.sunL.copy(sun).transformDirection(this.inv);
    let drew = false;
    if (rev !== this.rev) { this.rev = rev; this.casters = null; this.since = 1e9; }
    // (what moved it may ask every second frame at most: in a bend the sun turns a tenth of a degree a frame, and each
    // drawing is the whole car)
    const moved = this.sunL.dot(this.drawnSun) < 0.999998 || Math.abs(wheel - this.drawnWheel) > 0.02 || Math.abs(arms - this.drawnArms) > 0.05;   // (the sum over six points, weighted: about 2 mm of every point, or a centimetre of one)
    if (!this.target || ++this.since >= 20 || (moved && this.since >= 2)) {
      this.render(r, body, sun);
      this.drawnSun.copy(this.sunL); this.drawnWheel = wheel; this.drawnArms = arms; this.since = 0; drew = true;
    }
    // world -> the picture's own 0..1, by where the car is now
    U.cabinMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.local).multiply(this.inv);
    U.cabinMap.value = this.target!.depthTexture;
    U.cabinOn.value = this.debug === 2 ? 1e-6 : Math.min(1, strength);
    U.cabinDir.value.copy(sun);
    U.cabinSun.value.copy(sun).multiplyScalar(this.debug === 1 ? 0 : SHELL * Math.min(1, strength));
    return drew;
  }

  private render(r: THREE.WebGLRenderer, body: THREE.Object3D, sun: THREE.Vector3) {
    if (!this.target) {
      const d = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedShortType);
      d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
      this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthBuffer: true, depthTexture: d, stencilBuffer: false, generateMipmaps: false });
      this.target.texture.name = 'cabinShade';
    }
    if (this.casters !== body) this.gather(body);
    body.updateWorldMatrix(false, true);
    const c = this.cam;
    this.at.copy(MID).applyMatrix4(body.matrixWorld);
    c.position.copy(this.at).addScaledVector(sun, REACH);
    c.up.set(0, 1, 0); if (Math.abs(sun.y) > 0.99) c.up.set(0, 0, -1);
    c.lookAt(this.at); c.updateMatrixWorld(true);
    this.local.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).multiply(body.matrixWorld);
    const h = this.hidden, was = this.was;
    for (let i = 0; i < h.length; i++) { was[i] = h[i].visible ? 1 : 0; h[i].visible = false; }
    this.proxy.children[0] = body;
    const rt = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate, a = r.getClearAlpha();
    r.getClearColor(this.clear);
    r.shadowMap.autoUpdate = false; r.autoClear = true;
    r.setRenderTarget(this.target); r.setClearColor(0x000000, 1);
    try { r.render(this.proxy, c); } finally {
      r.setRenderTarget(rt); r.setClearColor(this.clear, a); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
      this.proxy.children.length = 0;
      for (let i = 0; i < h.length; i++) h[i].visible = was[i] === 1;
    }
    this.draws++;
  }

  /** the memory back (a walk, another preset); the next update makes it again. `gone`: the graphics context it was made
   * in is lost and another has taken its place: the picture is forgotten, not deleted (deleting an object of the old
   * context in the new one is an error, three times over, in the console) */
  release(gone = false) { if (!gone) { this.target?.depthTexture?.dispose(); this.target?.dispose(); } this.target = null; U.cabinMap.value = NONE; this.casters = null; this.hidden.length = 0; this.off(); }
  dispose() { this.release(); this.depth.dispose(); }
}
