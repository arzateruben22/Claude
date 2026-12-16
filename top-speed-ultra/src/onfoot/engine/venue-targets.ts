import { RedFormat } from 'three';
import type { WebGLRenderer } from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// Three r160's first blur reads bright into horizontal[0]. From then on it
// reads horizontal[0] into vertical[0]. Bright is dead at that point, so
// the two stages can share one half-size target. No change to the kernels,
// the five mip sizes, colour precision or the scene's 4x MSAA.
export function shareFirstBloom(pass: UnrealBloomPass) {
  const a = pass.renderTargetBright, b = pass.renderTargetsVertical[0];
  if (a === b || a.width !== b.width || a.height !== b.height ||
      a.texture.format !== b.texture.format || a.texture.type !== b.texture.type) return;
  pass.renderTargetBright = b;
  a.dispose();
}

// Both the raw occlusion and denoised value are scalar. Store exactly the
// same half-float once, expanding it back to RGB before the original luma
// calculation, blend and diagnostic views. Leave normal/colour copies alone.
export function compactVenueAO(pass: GTAOPass, renderer: WebGLRenderer) {
  if (!renderer.capabilities.isWebGL2 || !renderer.extensions.has('EXT_color_buffer_float')) return;
  const { pdMaterial, blendMaterial, copyMaterial } = pass;
  if (!pdMaterial.fragmentShader.includes('sampleTexel.rgb') ||
      !blendMaterial.fragmentShader.includes('texel.rgb') ||
      !copyMaterial.fragmentShader.includes('opacity * texel;')) return;
  pass.gtaoRenderTarget.texture.format = pass.pdRenderTarget.texture.format = RedFormat;
  pdMaterial.fragmentShader = pdMaterial.fragmentShader.replace(/(sampleTexel|texel)\.rgb/g, '$1.rrr');
  blendMaterial.fragmentShader = blendMaterial.fragmentShader.replace('texel.rgb', 'texel.rrr');
  const scalar = copyMaterial.uniforms.scalarView = { value: false };
  copyMaterial.fragmentShader = 'uniform bool scalarView;\n' +
    copyMaterial.fragmentShader.replace('opacity * texel;', 'opacity * (scalarView ? texel.rrra : texel);');
  const render = pass.render.bind(pass);
  pass.render = (...args) => {
    scalar.value = pass.output === GTAOPass.OUTPUT.AO || pass.output === GTAOPass.OUTPUT.Denoise;
    render(...args);
  };
}
