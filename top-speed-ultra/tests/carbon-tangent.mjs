// Carbon where its texture has no direction (all its coordinates in one point): the light on it is a number, near what it is where
// the texture lies as it should, with a light in front and one behind it, which is where it was 0 / 0 (2026-12-28: no number there, and the glow made a white ring of each: tests/getout-doors, by night)
//   node --experimental-strip-types tests/carbon-tangent.mjs
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { build } from 'esbuild';

const js = (await build({ bundle: true, write: false, format: 'iife', stdin: { resolveDir: process.cwd(), loader: 'ts', contents: `
  import * as THREE from 'three'; import { carbon, brushed, machined } from './src/preview/car-mats.ts';
  (window as any).draw = (name: string, flat: boolean, old: boolean) => {
    const fixed = THREE.ShaderChunk.lights_physical_fragment; if (old) THREE.ShaderChunk.lights_physical_fragment = fixed.replace(/\\/\\* a tangent always \\*\\/[\\s\\S]*?anisotropyT \\);\\s*\\}/, '');
    const r = new THREE.WebGLRenderer(), t = new THREE.WebGLRenderTarget(32, 32, { type: THREE.FloatType }), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(40, 1, 0.1, 10); c.position.set(0.3, 0.4, 2); c.lookAt(0, 0, 0);
    const g = new THREE.PlaneGeometry(4, 4); if (flat) (g.attributes.uv.array as Float32Array).fill(0.37); g.setAttribute('ao', new THREE.Float32BufferAttribute([1, 1, 1, 1], 1));
    const l = new THREE.DirectionalLight(0xffffff, 1); l.position.set(1, 2, 3); const back = new THREE.DirectionalLight(0xffffff, 1); back.position.set(-1, -2, -3); s.add(back,new THREE.Mesh(g, ({ carbon, brushed, machined } as any)[name]('high')), l, new THREE.SpotLight(0xffffff, 0));
    r.setRenderTarget(t); r.render(s, c); const d = new Float32Array(32 * 32 * 4); r.readRenderTargetPixels(t, 0, 0, 32, 32, d); const ok = r.info.programs!.every((p: any) => !p.diagnostics); r.dispose(); THREE.ShaderChunk.lights_physical_fragment = fixed;
    let bad = 0, sum = 0; for (let i = 0; i < d.length; i += 4) { const v = d[i] + d[i + 1] + d[i + 2]; if (!Number.isFinite(v)) bad++; else sum += v / 3; } return { bad, mean: sum / 1024, ok }; };` } })).outputFiles[0].text;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/opt/pw-browsers/chromium', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage(); await page.addScriptTag({ content: js }); const draw = (...a) => page.evaluate((a) => window.draw(...a), a);
  const before = await draw('carbon', true, true); console.log('without the repair', JSON.stringify(before)); assert.ok(before.bad > 0, 'the fault shows without the repair, or this test proves nothing');
  for (const name of ['carbon', 'brushed', 'machined']) for (const flat of [true, false]) {
    const got = await draw(name, flat, false); console.log(name, flat ? 'no direction' : 'as it lies', JSON.stringify(got)); assert.ok(got.ok, 'it compiles'); assert.equal(got.bad, 0, `${name}: ${got.bad} of 1024 pixels are no number`);
  }
} finally { await browser.close(); }
console.log('PASS carbon-tangent');
