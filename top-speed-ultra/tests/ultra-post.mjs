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

// The pass as it is drawn: one broken pixel takes the pixel beside it, on a bright ground and on a dark one, and everything else
// is as it is with no broken pixel (2026-12-28: a black dot for a frame in the sun's glint on a bonnet)
const { chromium } = await import('playwright'), { build } = await import('esbuild');
const js = (await build({ bundle: true, write: false, format: 'iife', stdin: { resolveDir: process.cwd(), contents: `
  import * as THREE from 'three'; import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'; import { addUltraGrade } from './src/game/render/ultraPost.ts';
  window.draw = (ground, bad) => { const W = 32, H = 16, r = window.r ??= new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); r.setSize(W, H, false); r.toneMapping = THREE.ACESFilmicToneMapping;
    const d = new Float32Array(W * H * 4); for (let i = 0; i < W * H; i++) d.set([ground, ground, ground, 1], i * 4); for (const [x, y, v] of bad) d.set([v, v, v, 1], (y * W + x) * 4);
    const t = new THREE.DataTexture(Uint16Array.from(d, (v) => Number.isNaN(v) ? 0x7e00 : v === Infinity ? 0x7c00 : THREE.DataUtils.toHalfFloat(v)), W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    const o = new OutputPass(), g = addUltraGrade(o, new THREE.Vector2(W, H)); g.grain.value = 0; o.renderToScreen = true; o.render(r, null, { texture: t });
    const p = new Uint8Array(W * H * 4), gl = r.getContext(); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); o.dispose(); return { p: [...p], errors: gl.getError(), ok: r.info.programs.every((q) => !q.diagnostics) }; };` } })).outputFiles[0].text;
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args }).catch(() => chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args }));
try {
  const page = await browser.newPage(); await page.addScriptTag({ content: js });
  const draw = (g, b) => page.evaluate(([g, b]) => window.draw(g, b.map(([x, y, v]) => [x, y, v === 'nan' ? NaN : v === 'inf' ? Infinity : v])), [g, b]);
  for (const ground of [30, 0.02]) {
    const clean = await draw(ground, []); assert.ok(clean.ok, 'the pass compiles');
    for (const v of ['nan', 'inf']) for (const [x, y] of [[16, 8], [5, 4], [0, 8], [31, 8]]) {
      const got = await draw(ground, [[x, y, v]]), off = Math.max(...got.p.map((c, i) => Math.abs(c - clean.p[i])));
      assert.ok(off <= 2, `${v} at ${x},${y} on ${ground}: ${off} of 255 off the clean picture`);
      // (with its eight neighbours glaring, as an edge drawn past its corner leaves them: white rings along a door's trim)
      const ring = []; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) if ((i || j) && x + i >= 0 && x + i < 32) ring.push([x + i, y + j, 5e4]);
      const r = await draw(ground, [...ring, [x, y, v]]), o = Math.max(...r.p.map((c, i) => Math.abs(c - clean.p[i])));
      assert.ok(o <= 2, `${v} at ${x},${y} on ${ground} with glaring neighbours: ${o} of 255 off the clean picture`);
    }
  }
  const glint = await draw(0.02, [[16, 8, 5e4]]); assert.ok(glint.p[(8 * 32 + 16) * 4] > 240, 'a glint with nothing broken beside it stays white');
} finally { await browser.close(); }
console.log('PASS one broken pixel leaves no dot, on a bright ground or a dark one');
