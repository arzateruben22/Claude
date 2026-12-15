// node --experimental-strip-types tests/ultra-post.mjs
// Exercise Three's actual pass materials, including devices without R16F and
// a failed normal draw. Use anaheim-moving --wide for rendered comparisons.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { configureOcclusion, addUltraGrade } from '../src/game/render/ultraPost.ts';

for (const singleChannel of [true, false]) {
  const ao = new GTAOPass(new THREE.Scene(), new THREE.PerspectiveCamera(), 1440, 810);
  const renderer = {
    capabilities: { isWebGL2: true },
    extensions: { has: name => singleChannel && name === 'EXT_color_buffer_float' },
    shadowMap: { autoUpdate: true, needsUpdate: false },
  };
  let draws = 0;
  ao.renderOverride = r => {
    assert.deepEqual(r.shadowMap, { autoUpdate: false, needsUpdate: false });
    if (++draws === 2) throw Error('Lost context');
  };
  ao.blendIntensity = .75;
  configureOcclusion(ao, renderer);
  ao.renderOverride(renderer);
  assert.deepEqual(renderer.shadowMap, { autoUpdate: true, needsUpdate: false });
  renderer.shadowMap = { autoUpdate: false, needsUpdate: true };
  assert.throws(() => ao.renderOverride(renderer), /Lost context/);
  assert.deepEqual(renderer.shadowMap, { autoUpdate: false, needsUpdate: true });

  ao.setSize(2560, 1440);
  for (const target of [ao.gtaoRenderTarget, ao.pdRenderTarget]) {
    assert.equal(target.texture.format, singleChannel ? THREE.RedFormat : THREE.RGBAFormat);
    assert.equal(target.texture.type, THREE.HalfFloatType);
    assert.equal(target.depthBuffer, false);
    assert.deepEqual([target.width, target.height], [2560, 1440]);
  }
  assert.equal(ao.pdMaterial.defines.SAMPLE_LUMINANCE, singleChannel ? 'a.r' : undefined);
  assert.equal(ao.output, GTAOPass.OUTPUT.Diffuse);
  assert.equal(ao.copyMaterial.uniforms.occlusion.value, ao.pdRenderTarget.texture);
  assert.equal(ao.copyMaterial.uniforms.intensity.value, .75);
  ao.dispose();
  console.log('PASS AO resize, composite and shadow state recovery', singleChannel ? 'R16F' : 'RGBA16F');
}

const output = new OutputPass();
const grade = addUltraGrade(output, new THREE.Vector2(1920, 1080));
grade.time.value = 42;
grade.resolution.value.set(1440, 810);
assert.equal(output.material.uniforms.time.value, 42);
assert.deepEqual(output.material.uniforms.resolution.value.toArray(), [1440, 810]);
assert.match(output.material.fragmentShader, /float grainHash[\s\S]*float n = grainHash[\s\S]*gl_FragColor.rgb = col;[\s\S]*\/\/ tone mapping/);
output.dispose();
console.log('PASS live cinematic grade precedes tone mapping');
