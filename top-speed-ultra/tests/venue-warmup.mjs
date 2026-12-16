// CPU only, no on-foot build. Use Three's actual shader parameter and program-key logic.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';

// Use one copy of Three for both paths. The key includes onBeforeCompile.toString().
const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/onfoot/engine/lot-warmup';
    export { Environment } from './src/game/env/Environment';
    export * as T from 'three';
    export { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js';
    export { WebGLLights } from 'three/src/renderers/webgl/WebGLLights.js';` },
  bundle: true, write: false, format: 'esm',
});
const { compileVenue, lotBuffer, warmLot, T, WebGLPrograms, WebGLLights, Environment } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const map = (size = 512) => new T.Texture({ width: size, height: size });
const mats = () => ({ asphalt: { map: map(), normalMap: map() }, concrete: { map: map(), normalMap: map() } });

test('a hidden phone viewport stays tiny through resize and gets the current full buffer before the first draw', () => {
  const sizes = [];
  const renderer = { setDrawingBufferSize(w, h, ratio) { sizes.push([Math.floor(w * ratio), Math.floor(h * ratio)]); } };
  const buffer = lotBuffer(renderer, true, true, 3);
  buffer.resize(393, 852, 2);
  buffer.resize(852, 393, 2);
  assert.deepEqual(sizes, [[1, 1]]);
  buffer.activate(() => buffer.resize(852, 393, 2));
  buffer.activate(() => assert.fail('resized twice on handoff'));
  buffer.resize(393, 852, 2);
  buffer.resize(393, 852, 1.5);
  assert.deepEqual(sizes, [[1, 1], [1704, 786], [786, 1704], [589, 1278]]);
});

test('direct links, desktop and DPR 1 use the full buffer immediately', () => {
  for (const args of [[false, true, 3], [true, false, 2], [true, true, 1]]) {
    const sizes = [];
    const buffer = lotBuffer({ setDrawingBufferSize: (...size) => sizes.push(size) }, ...args);
    buffer.resize(375, 812, 1);
    buffer.activate(() => assert.fail('unnecessary handoff resize'));
    assert.deepEqual(sizes, [[375, 812, 1]]);
  }
});

function setup(shadows = true) {
  const scene = new T.Scene(), fog = scene.fog = new T.Fog(0xffffff, 1, 50), camera = new T.PerspectiveCamera();
  scene.add(new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial()));
  const uploads = [], programs = [], released = [];
  const renderer = {
    target: null, lost: false, outputColorSpace: T.SRGBColorSpace, toneMapping: T.ACESFilmicToneMapping,
    getContext: () => ({ isContextLost: () => renderer.lost }),
    shadowMap: { enabled: shadows, type: T.PCFSoftShadowMap },
    setRenderTarget(t) { this.target = t; },
    getRenderTarget() { return this.target; },
    initTexture(t) { uploads.push(t); },
    compile(root, eye, target) {
      this.target.addEventListener('dispose', () => released.push('pixel'));
      programs.push({ params: root.children.map(m => params(m, target)), eye, fog: target.fog, depth: root.children[0].material });
    },
  };
  const ext = { has: () => false }, caps = { isWebGL2: true, precision: 'highp' }, cubes = { get: () => null };
  const gl = WebGLPrograms(renderer, cubes, cubes, ext, caps, {}, { numPlanes: 0, numIntersection: 0 });
  const lights = WebGLLights(ext, caps).state;
  const params = (m, target) => gl.getParameters(m.material, lights, shadows ? [{}] : [], target, m);
  return { scene, fog, camera, renderer, uploads, programs, released, gl, params };
}

test('linear scene and depth variants match real static, instanced and skinned draws', () => {
  const { scene, fog, camera, renderer, uploads, programs, released, gl, params } = setup();
  compileVenue(renderer, scene, camera);
  const lot = warmLot(renderer, scene, camera, mats());
  lot.step();
  assert.equal(programs.length, 2);
  assert.equal(programs[0].params[0].toneMapping, T.NoToneMapping);
  assert.equal(programs[0].params[0].outputColorSpace, T.LinearSRGBColorSpace);
  assert.equal(programs[1].fog, null);
  assert.equal(scene.fog, fog);
  assert.equal(renderer.target, null);
  assert.equal(released.length, 2);
  assert.equal(uploads.length, 0);
  const geo = new T.BoxGeometry(), depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.BackSide });
  const skin = new T.SkinnedMesh(geo, depth);
  skin.bind(new T.Skeleton([new T.Bone()]));
  renderer.setRenderTarget(new T.WebGLRenderTarget(2048, 2048));
  const keys = programs[1].params.map(p => gl.getProgramCacheKey(p));
  const real = [new T.Mesh(geo, depth), new T.InstancedMesh(geo, depth, 4), skin];
  assert.equal(new Set(keys).size, 3);
  assert.deepEqual(keys, real.map(m => gl.getProgramCacheKey(params(m, new T.Scene()))));
  lot.finish();
});

test('one map per parked frame, no duplicates or large targets, honours context loss', () => {
  const { scene, camera, renderer, uploads, programs } = setup(false);
  const m = mats();
  m.concrete.normalMap = map(2048);
  m.asphalt.normalMap = m.concrete.map;
  const lot = warmLot(renderer, scene, camera, m);
  renderer.lost = true; lot.step();
  assert.equal(uploads.length, 0);
  renderer.lost = false; lot.step();
  assert.equal(uploads.length, 1);
  lot.step(); lot.step();
  assert.deepEqual(uploads, [m.asphalt.map, m.concrete.map]);
  assert.equal(programs.length, 0);
  lot.finish();
});

test('cancelling before Get out releases depth once and stops remaining uploads', () => {
  const { scene, camera, renderer, programs, uploads } = setup();
  const lot = warmLot(renderer, scene, camera, mats());
  lot.step();
  let disposed = 0;
  programs[0].depth.addEventListener('dispose', () => disposed++);
  lot.finish(); lot.finish(); lot.step();
  assert.equal(disposed, 1);
  assert.equal(uploads.length, 0);
});

test('a failed warm-up restores the previous framebuffer and fog, then yields to normal drawing', t => {
  const { scene, fog, camera, renderer } = setup();
  const prev = renderer.target = new T.WebGLRenderTarget();
  const warning = t.mock.method(console, 'warn', () => {});
  renderer.compile = renderer.initTexture = () => { throw new Error('context unavailable'); };
  const lot = warmLot(renderer, scene, camera, mats());
  lot.step(); lot.step(); lot.step();
  assert.equal(warning.mock.calls.length, 2);
  assert.equal(scene.fog, fog);
  assert.equal(renderer.target, prev);
  lot.finish();
});

test('a venue clock change bakes only the final bounce and frees the scratch before parking', () => {
  for (const altitude of [-0.4, 0.8]) {
    const env = Object.create(Environment.prototype);
    const state = { alt: altitude, az: 0, turb: 2, sun: 1, sky: 1, cloud: 0, cloudDark: 0,
      fogNear: 10, fogFar: 2000, wet: 0, grip: 1, haze: new T.Color() };
    const actions = [], output = new T.Texture();
    Object.assign(env, {
      scene: new T.Scene(), liveT: 0, envT: 0, cur: state, targetFor: () => state,
      envGround: new T.MeshBasicMaterial(), pmKeep: {}, envRT: { dispose: () => actions.push('old map') },
      pm: {
        fromScene() { actions.push(env.envGround.color.r); return { texture: output }; },
        dispose: () => actions.push('scratch'),
      },
    });
    env.setVenueTime(new Date('2026-12-16T12:00:00Z'));
    const daylight = new T.Color(0x8a8070).r;
    assert.deepEqual(actions, [daylight * (altitude < 0 ? 0.03 : 1), 'old map', 'scratch']);
    assert.equal(env.scene.environment, output);
    assert.equal(env.pm, null);
  }
});
