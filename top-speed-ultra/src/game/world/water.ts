// The sea on High and Ultra (owner, 2026-12-22, the Ultra leap, step 5): a moving swell with chop on it, the sun's
// glitter, and colour with depth: turquoise over the sand, deep blue off shore, foam where it breaks. Everything is in
// the one material the sea already had (one plane, one draw call), over a small wave map made here and a map of how far
// the shore is, from the road network's own heights. Retro keeps the plain sea.
import * as THREE from 'three';
import type { Network } from './Network';

export const SEA_TIME = { value: 0 };

// a tiling field of waves: the slopes (r, g) and the height (b), summed from sines that all repeat on the tile
function waves(n = 256): THREE.DataTexture {
  const d = new Uint8Array(n * n * 4), W: number[][] = [], H = new Float32Array(n * n); let lo = 1e9, hi = -1e9;
  let s = 7741; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 54; i++) {
    const k = 1 + Math.floor(17 * rnd() ** 1.7), a = -0.5 + 2.0 * (rnd() - 0.5), x = Math.round(k * Math.cos(a)), y = Math.round(k * Math.sin(a)), l = Math.hypot(x, y) || 1;
    W.push([x * 2 * Math.PI, y * 2 * Math.PI, rnd() * 6.283, 0.55 / l ** 1.12]);
  }
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) {
    let sx = 0, sy = 0, h = 0;
    // (sharper crests than troughs: a sine to a power)
    for (const [kx, ky, ph, a] of W) { const p = kx * i / n + ky * j / n + ph, c = Math.cos(p), e = Math.exp(Math.sin(p) - 1); h += a * e; sx += a * e * c * kx; sy += a * e * c * ky; }
    d[o] = 127.5 + Math.max(-127, Math.min(127, sx * 9)); d[o + 1] = 127.5 + Math.max(-127, Math.min(127, sy * 9)); H[o >> 2] = h; lo = Math.min(lo, h); hi = Math.max(hi, h); d[o + 3] = 255;
  }
  for (let i = 0; i < H.length; i++) d[i * 4 + 2] = 255 * (H[i] - lo) / (hi - lo);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.name = 'sea-waves';
  return t;
}
let wave: THREE.DataTexture | null = null;

/** the sea's own material for the standard looks with post: `origin` is the terrain group's world origin, kept up to date by it */
export function seaMaterial(net: Network, origin: THREE.Vector2): THREE.MeshStandardMaterial {
  const f = net.seaFloor(), floor = new THREE.DataTexture(f.data, f.nx, f.nz, THREE.RedFormat);
  floor.magFilter = floor.minFilter = THREE.LinearFilter; floor.unpackAlignment = 1; floor.needsUpdate = true; floor.name = 'sea-floor';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.16, metalness: 0, envMapIntensity: 1 });
  m.name = 'sea';
  m.addEventListener('dispose', () => { floor.dispose(); wave?.dispose(); });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSea: { value: (wave ??= waves()) }, uFloor: { value: floor }, uSeaT: SEA_TIME, uFloorBox: { value: new THREE.Vector4(f.x0, f.z0, f.dx * f.nx, f.dx * f.nz) }, uSeaO: { value: origin } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;\nuniform vec2 uSeaO;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSea = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz; vSea.xz += uSeaO;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSea;\nuniform sampler2D uSea, uFloor;\nuniform float uSeaT;\nuniform vec4 uFloorBox;\nvec3 seaN; float seaFoam;')
      .replace('#include <map_fragment>', /* glsl */`
        vec2 sp = vSea.xz;
        float sd = length( vViewPosition ), calm = 1.0 / ( 1.0 + sd * 0.0011 );
        vec3 w1 = texture2D( uSea, sp / 172.0 + uSeaT * vec2( -0.018, 0.007 ) ).rgb, w2 = texture2D( uSea, mat2( 0.8, 0.6, -0.6, 0.8 ) * sp / 47.0 + uSeaT * vec2( -0.041, 0.022 ) ).rgb, w3 = texture2D( uSea, mat2( 0.28, 0.96, -0.96, 0.28 ) * sp / 11.0 + uSeaT * vec2( -0.09, 0.05 ) ).rgb;
        vec2 sl = ( w1.xy - 0.5 ) * 0.40 + ( w2.xy - 0.5 ) * 0.27 + ( w3.xy - 0.5 ) * 0.26 / ( 1.0 + sd * 0.01 );
        seaN = normalize( vec3( - sl.x * calm, 1.0, - sl.y * calm ) );
        float depth = texture2D( uFloor, ( sp - uFloorBox.xy ) / uFloorBox.zw ).r * 34.0, crest = w1.b * 0.5 + w2.b * 0.35 + w3.b * 0.15;
        vec3 sea = mix( vec3( 0.045, 0.200, 0.195 ), vec3( 0.006, 0.050, 0.082 ), 1.0 - exp( - depth * 0.62 ) );
        sea += vec3( 0.006, 0.034, 0.030 ) * smoothstep( 0.30, 0.90, crest );                       // light through the crests
        float surf = 1.0 - smoothstep( 0.12, 0.75, depth + ( crest - 0.45 ) * 0.9 - 0.18 * sin( uSeaT * 0.502655 + sp.x * 0.01 ) );
        seaFoam = clamp( surf * smoothstep( 0.30, 0.62, w3.b * 0.6 + w2.b * 0.4 ) + smoothstep( 0.84, 1.0, crest ) * 0.3, 0.0, 1.0 );
        diffuseColor.rgb = mix( sea, vec3( 0.78, 0.82, 0.84 ), seaFoam );`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( clamp( roughness + sd * 0.00012, 0.0, 0.34 ), 0.9, seaFoam );')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( ( viewMatrix * vec4( seaN, 0.0 ) ).xyz );');
  };
  m.customProgramCacheKey = () => 'sea-film';
  return m;
}
