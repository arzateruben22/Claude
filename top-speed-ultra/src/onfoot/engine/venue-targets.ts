import { RedFormat } from 'three';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import type { WebGLRenderer } from 'three';
import type { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import type { Pass } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import type { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';

// Resolve after tone mapping, reusing the composer's existing ping-pong buffers.
export function venueFXAA() {
  const pass = new ShaderPass(FXAAShader);
  pass.setSize = (w, h) => pass.uniforms.resolution.value.set(1 / w, 1 / h);
  return pass;
}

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

// r160's composer releases its two buffers and copy pass only. The blur,
// occlusion and normal targets belong to the passes themselves. The bar's
// grade is owned by BarLook and survives a preset change.
export function releaseVenueComposer(composer: EffectComposer, ao: GTAOPass | null,
  bloom: UnrealBloomPass | null, retained?: Pass) {
  for (const pass of composer.passes) if (pass !== retained) pass.dispose();
  ao?.gtaoMaterial.dispose();
  ao?.blendMaterial.dispose();
  bloom?.materialHighPassFilter.dispose();
  composer.dispose();
}

// Only the indirect-light field can be sub-sampled. Keep the HUD, primary
// render, grade, text and bloom at the requested drawing-buffer resolution.
// GTAO's blend shader samples by UV, so this also works on rotation.
export function phoneOcclusion(pass: GTAOPass) {
  const resize = pass.setSize.bind(pass);
  pass.setSize = (width, height) => {
    const k = Math.min(1, Math.sqrt(385000 / Math.max(1, width * height)));
    resize(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
  };
}

/** The walk's last frame is on its canvas and the drive takes over in this tick: the two full-size buffers it was made in go now,
 *  before the drive takes its copy of the picture (StepHold.ts), so the two never stand side by side (2026-12-28: the way back peaked 6 MB over
 *  the walk). Another frame, should there be one, makes them again */
export function restComposer(composer: EffectComposer | null) { composer?.renderTarget1.dispose(); composer?.renderTarget2.dispose(); }
