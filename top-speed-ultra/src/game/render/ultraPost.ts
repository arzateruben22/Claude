// Ultra keeps scene MSAA, shadow resolution, all AO samples and the bloom chain.
// Save work in the full-screen passes that scale with the drawing buffer.
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import type { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

export function configureOcclusion(ao: GTAOPass, renderer: THREE.WebGLRenderer) {
  // MeshNormalMaterial reads no lights. Avoid rendering the shadow map a
  // second time with the *reduced* set of objects used only to compute AO.
  const normals = ao.renderOverride.bind(ao);
  ao.renderOverride = (r, ...args) => {
    const sm = r.shadowMap, { autoUpdate, needsUpdate } = sm;
    sm.autoUpdate = sm.needsUpdate = false;
    try { normals(r, ...args); }
    finally { sm.autoUpdate = autoUpdate; sm.needsUpdate = needsUpdate; }
  };

  // Three's GTAO and Poisson passes write the same half-float into RGB.
  // Store that scalar once. Luma of (v,v,v) is v, including when denoising.
  if (renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float')) {
    ao.gtaoRenderTarget.texture.format = ao.pdRenderTarget.texture.format = THREE.RedFormat;
    ao.pdMaterial.defines.SAMPLE_LUMINANCE = 'a.r';
  }
  ao.gtaoRenderTarget.depthBuffer = ao.pdRenderTarget.depthBuffer = false;

  // Default = copy HDR, then multiply RGB by the denoised occlusion. Use
  // GTAOPass's single copy output and do the multiply there, keeping the
  // scene alpha for the Hypercar's bloom mask.
  ao.output = GTAOPass.OUTPUT.Diffuse;
  ao.copyMaterial.uniforms.occlusion = { value: ao.pdRenderTarget.texture };
  ao.copyMaterial.uniforms.intensity = { value: ao.blendIntensity };
  ao.copyMaterial.fragmentShader = `
    uniform sampler2D tDiffuse, occlusion;
    uniform float intensity;
    varying vec2 vUv;
    void main() {
      vec4 scene = texture2D(tDiffuse, vUv);
      float ao = texture2D(occlusion, vUv).r;
      gl_FragColor = vec4(scene.rgb * mix(1.0, ao, intensity), scene.a);
    }`;
}

// Apply the grade in linear HDR immediately before saturation and tone
// mapping. A separate pass wrote it back into the scene's 4x MSAA target
// and resolved that target again just to feed the output pass.
export function addUltraGrade(out: OutputPass, size: THREE.Vector2) {
  const grade = {
    resolution: { value: size.clone() }, time: { value: 0 },
    aberration: { value: 1.5 }, grain: { value: 0.012 }, vignette: { value: 0.32 }, cityGrade: { value: 0 },
    sharp: { value: 0.8 }, rush: { value: 0 }, rushFrom: { value: 0 }, lift: { value: 0 },      // (edges kept crisp; how fast the edges of the view rush by, and above which height; the night's own light in the dark)
  };
  Object.assign(out.uniforms, grade);
  out.material.fragmentShader = out.material.fragmentShader
    .replace('void main() {', `
      uniform vec2 resolution;
      uniform float time, aberration, grain, vignette, cityGrade, sharp, rush, rushFrom, lift;
      // One broken pixel (no number, or endless light: a glint the half-float target can't hold) came out as a black dot for a
      // frame. It takes the dimmest whole pixel three away instead: never white, which would be a dot at night. With none whole it
      // is nothing, as before. The pixels right beside a broken one can be thousands of times white themselves (an edge drawn past
      // its own corner): they used to go dark with it, and left alone they stood as small white rings along a door's trim by
      // night. So a glaring one with a broken one within two pixels (a read between two holds both) goes the same way; a glint of its own stays. (This is a GLSL 1 shader:
      // no isnan here. A comparison with no number is false.)
      bool broken(vec4 v) { return !(abs(v.x) + abs(v.y) + abs(v.z) < 2.0e5); }
      vec4 whole(sampler2D t, vec2 u, float glare) {
        vec4 v = texture2D(t, u); vec2 px = 1.0 / resolution; bool bad = broken(v);
        if (!bad && v.x + v.y + v.z > glare) for (int x = -2; x < 3; x++) for (int y = -2; y < 3; y++) if (broken(texture2D(t, u + vec2(float(x), float(y)) * px))) bad = true;
        if (bad) {
          float least = 1.0e9; v = vec4(0.0, 0.0, 0.0, 1.0);
          for (int k = 0; k < 4; k++) {
            vec4 w = texture2D(t, u + (k == 0 ? vec2(-3.0, 0.0) : k == 1 ? vec2(3.0, 0.0) : k == 2 ? vec2(0.0, -3.0) : vec2(0.0, 3.0)) * px);
            float l = w.x + w.y + w.z; if (!broken(w) && l < least) { least = l; v = w; }
          }
        }
        return min(v, vec4(1000.0));
      }
      float soft(vec3 v) { float l = dot(max(v, 0.0), vec3(0.2126, 0.7152, 0.0722)); return l / (1.0 + l); }
      float grainHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {`)
    .replace('gl_FragColor = texture2D( tDiffuse, vUv );', 'gl_FragColor = whole( tDiffuse, vUv, 60.0 );')
    .replace('// tone mapping', `
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c) * 2.0;
      vec2 off = c * r2 * 1.4142 * aberration / resolution;
      float own = 0.2 + 2.0 * (gl_FragColor.r + gl_FragColor.g + gl_FragColor.b);   // (the fringe reads between pixels: a sliver of a glaring one shows on a dark pixel)
      vec3 col = vec3(whole(tDiffuse, vUv + off, own).r, gl_FragColor.g, whole(tDiffuse, vUv - off, own).b);
      // speed at the two sides of the view: never over the road ahead, nor over the car or the dash (rushFrom)
      float side = rush > 0.0 ? rush * smoothstep(0.4, 0.5, abs(c.x)) * smoothstep(rushFrom - 0.04, rushFrom + 0.08, vUv.y) : 0.0;
      if (side > 0.02) {
        vec2 d = vec2(c.x, c.y - 0.08) * side * 0.034; vec3 s = col;
        for (int i = 1; i < 5; i++) s += whole(tDiffuse, vUv - d * float(i) * 0.25, 60.0).rgb;
        col = s * 0.2;
      } else {
        // crisp edges: a pixel is moved away from the mean of its neighbours, never past the brightest or darkest of them (no halo)
        vec2 px = 1.0 / resolution; float l = soft(col), a = soft(whole(tDiffuse, vUv + vec2(px.x, 0.0), 60.0).rgb), b = soft(whole(tDiffuse, vUv - vec2(px.x, 0.0), 60.0).rgb),
          e = soft(whole(tDiffuse, vUv + vec2(0.0, px.y), 60.0).rgb), f = soft(whole(tDiffuse, vUv - vec2(0.0, px.y), 60.0).rgb);
        float lo = min(l, min(min(a, b), min(e, f))), hi = max(l, max(max(a, b), max(e, f))), k = clamp(l + (l - 0.25 * (a + b + e + f)) * sharp, lo, hi);
        col *= l > 0.0005 && l < 0.98 ? (k / (1.0 - k)) / (l / (1.0 - l)) : 1.0;
      }
      col += lift * vec3(0.0022, 0.0030, 0.0052);
      float n = grainHash(gl_FragCoord.xy + vec2(fract(time * 7.31) * 977.0, fract(time * 3.17) * 613.0)) * 2.0 - 1.0;
      col *= 1.0 + n * grain * 4.0;
      col *= 1.0 - vignette * smoothstep(0.25, 1.1, r2);
      // (Anaheim neon pass 2) the district's night grade, zero anywhere else: teal shadows, amber and magenta
      // highlights, a hair of black lift and a mild S-curve, in linear HDR before the tone map
      if (cityGrade > 0.0) {
        float gl = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 toned = col * mix(vec3(0.80, 1.04, 1.16), vec3(1.10, 0.97, 0.94), smoothstep(0.02, 0.6, gl));
        // (2026-12-22, beside the owner's reference: ours was pale blue and white. Deeper blacks and mids, richer colour;
        // the brightest lights keep their level)
        toned *= mix(0.88, 1.12, smoothstep(0.0, 0.55, gl));
        toned = mix(vec3(dot(toned, vec3(0.2126, 0.7152, 0.0722))), toned, 1.36) + vec3(0.003, 0.0065, 0.0095);
        col = mix(col, max(toned, 0.0), cityGrade);
      }
      gl_FragColor.rgb = col;
      // tone mapping`);
  return grade;
}
