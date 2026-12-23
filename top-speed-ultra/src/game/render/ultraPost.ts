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
  };
  Object.assign(out.uniforms, grade);
  out.material.fragmentShader = out.material.fragmentShader
    .replace('void main() {', `
      uniform vec2 resolution;
      uniform float time, aberration, grain, vignette, cityGrade;
      float grainHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {`)
    .replace('// tone mapping', `
      vec2 c = vUv - 0.5;
      float r2 = dot(c, c) * 2.0;
      vec2 off = c * r2 * 1.4142 * aberration / resolution;
      vec3 col = vec3(texture2D(tDiffuse, vUv + off).r, gl_FragColor.g, texture2D(tDiffuse, vUv - off).b);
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
