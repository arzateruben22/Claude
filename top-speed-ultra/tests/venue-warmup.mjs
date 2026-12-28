// CPU only, no on-foot build. Use Three's actual shader parameter and program-key logic.
import assert from 'node:assert/strict';
import { test, afterEach } from 'node:test';
import { build } from 'esbuild';

// Use one copy of Three for both paths. The key includes onBeforeCompile.toString().
const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * from './src/onfoot/engine/lot-warmup';
    export { Toon } from './src/onfoot/lot57/retro';
    export { disposeTree, Embed } from './src/onfoot/embed';
    export { Environment } from './src/game/env/Environment';
    export * as T from 'three';
    export { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
    export { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
    export { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
    export { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
    export { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
    export { CopyShader } from 'three/examples/jsm/shaders/CopyShader.js';
    export { WebGLPrograms } from 'three/src/renderers/webgl/WebGLPrograms.js';
    export { WebGLLights } from 'three/src/renderers/webgl/WebGLLights.js';` },
  bundle: true, loader: { '.css': 'text' }, write: false, format: 'esm',
});
const { compileVenue, lotBuffer, warmLot, uploadAhead, casterStandIns, postSteps, disposeTree, Embed, Toon, T, WebGLPrograms, WebGLLights, Environment,
  GTAOPass, UnrealBloomPass, OutputPass, ShaderPass, RenderPass, CopyShader } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));
const map = (size = 512) => new T.Texture({ width: size, height: size });
const mats = () => ({ asphalt: { map: map(), normalMap: map() }, concrete: { map: map(), normalMap: map() } });

test('upload visible car and venue maps once before rendering, leaving hidden maps and GPU targets alone', () => {
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(), uploads = [];
  const renderer = { initTexture(texture) { uploads.push(texture); } };
  const paint = map(), other = map(), uniform = map(), target = new T.WebGLRenderTarget(1, 1);
  const basic = new T.MeshBasicMaterial({ map: paint });
  function mesh(material) {
    const m = new T.Mesh(new T.BoxGeometry(), material);
    m.position.z = -5;
    scene.add(m);
    return m;
  }
  mesh(basic);
  mesh(basic);
  mesh(new T.MeshBasicMaterial({ map: paint }));
  mesh(new T.ShaderMaterial({ uniforms: { sign: { value: uniform }, probe: { value: target.texture } } }));
  mesh(new T.MeshBasicMaterial({ map: other })).position.x = 40;
  mesh(new T.MeshBasicMaterial({ map: other })).visible = false;
  mesh(new T.MeshBasicMaterial({ map: other })).layers.set(1);
  mesh(new T.MeshBasicMaterial({ map: other, visible: false }));
  assert.equal(uploadAhead(renderer, scene, camera), 2);
  assert.deepEqual(uploads, [paint, uniform]);
});

test('the last walking image survives early scene retirement until unmount', () => {
  const embed = new Embed(), canvas = { width: 375, height: 812 };
  let count = 0;
  const renderer = { domElement: canvas, dispose() { count++; }, forceContextLoss() {} };
  embed.cleanup = () => embed.release(renderer, new T.Scene());
  embed.retireScene();
  assert.equal(count, 1);
  assert.deepEqual(canvas, { width: 375, height: 812 });
  embed.stop();
  assert.equal(count, 1);
  assert.deepEqual(canvas, { width: 1, height: 1 });
});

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

// Since 2026-12-23 a tick goes on to the next stage while its budget lasts. The tests run on a clock of their own: a compile
// or an upload costs `renderer.cost` ms. At 5, more than a tick's 4, a tick does exactly one stage, whatever this machine's speed.
const realNow = globalThis.performance.now;
let clock = 0;
afterEach(() => { globalThis.performance.now = realNow; });

function setup(shadows = true) {
  clock = 1000; globalThis.performance.now = () => clock;
  const scene = new T.Scene(), fog = scene.fog = new T.Fog(0xffffff, 1, 50), camera = new T.PerspectiveCamera();
  scene.add(new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial()));
  const uploads = [], programs = [], released = [];
  const renderer = {
    cost: 5, target: null, lost: false, outputColorSpace: T.SRGBColorSpace, toneMapping: T.ACESFilmicToneMapping,
    getContext: () => ({ isContextLost: () => renderer.lost }),
    shadowMap: { enabled: shadows, type: T.PCFSoftShadowMap },
    setRenderTarget(t) { this.target = t; },
    getRenderTarget() { return this.target; },
    initTexture(t) { uploads.push(t); clock += this.cost; },
    compile(root, eye, target) {
      clock += this.cost;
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

test('the stand-ins cover every depth program the shadow pass makes for this scene\'s casters', () => {
  const { scene, renderer, gl, params } = setup();
  const geo = new T.BoxGeometry(), leaf = map(), paint = map();
  const add = (o) => { o.castShadow = true; scene.add(o); return o; };
  // the variants seen at Lot 57: instanced foliage cut out of its map (both sides), mapped walls, alpha-mapped
  // fences, coloured instances, skinned people
  const foliage = add(new T.InstancedMesh(geo, new T.MeshStandardMaterial({ map: leaf, alphaTest: 0.5, side: T.DoubleSide }), 4));
  add(new T.Mesh(geo, new T.MeshStandardMaterial({ map: paint })));
  add(new T.Mesh(geo, new T.MeshStandardMaterial({ alphaMap: leaf, alphaTest: 0.3, side: T.DoubleSide })));
  const tinted = add(new T.InstancedMesh(geo, new T.MeshStandardMaterial({ map: paint }), 2));
  tinted.instanceColor = new T.InstancedBufferAttribute(new Float32Array(6), 3);
  const skin = add(new T.SkinnedMesh(geo, new T.MeshStandardMaterial()));
  skin.bind(new T.Skeleton([new T.Bone()]));
  add(new T.Mesh(geo, new T.MeshStandardMaterial({ map: paint, side: T.BackSide, shadowSide: T.DoubleSide })));
  assert.ok(foliage.material.alphaTest > 0);
  // what WebGLShadowMap.getDepthMaterial (r160) gives each caster on a PCF map
  const flip = { [T.FrontSide]: T.BackSide, [T.BackSide]: T.FrontSide, [T.DoubleSide]: T.DoubleSide };
  const shadowDepth = (mt) => Object.assign(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), {
    side: mt.shadowSide ?? flip[mt.side], map: mt.map, alphaMap: mt.alphaMap, alphaTest: mt.alphaTest, displacementMap: mt.displacementMap });
  renderer.setRenderTarget(new T.WebGLRenderTarget(2048, 2048));
  const real = new Set();
  scene.traverse((o) => { if (o.isMesh && o.castShadow) { const r = o.clone(); r.material = shadowDepth(o.material); real.add(gl.getProgramCacheKey(params(r, new T.Scene()))); } });
  const made = [];
  const standIns = casterStandIns(scene, made);
  const warmed = new Set(standIns.children.map((m) => gl.getProgramCacheKey(params(m, new T.Scene()))));
  for (const key of real) assert.ok(warmed.has(key), 'a caster variant is left to link at the first walking frame');
  assert.equal(made.length, standIns.children.length);
  for (const m of standIns.children) assert.equal(m.geometry.attributes.position, undefined, 'stand-ins upload nothing');
});

test('first use of compiled programs is spread over parked ticks and never waits on a link still running', () => {
  const { scene, camera, renderer } = setup(false);
  const touched = [];
  const program = (id, ready = true) => ({ isReady: () => ready, getUniforms() { clock += 3; touched.push(id); }, getAttributes() {} });
  const late = program('late', false);
  renderer.info = { programs: [program('a'), late, program('b'), program('c'), program('d')] };
  const lot = warmLot(renderer, scene, camera, mats());
  lot.step(4);   // (the sweep over the whole scene comes first)
  assert.deepEqual(touched, []);
  lot.step(4);
  assert.deepEqual(touched, ['a', 'b'], 'one 4 ms slice: stops once over budget, skips the program still linking');
  lot.step(8);
  assert.deepEqual(touched, ['a', 'b', 'c', 'd']);
  late.isReady = () => true;
  lot.step(4); lot.step(4);
  assert.deepEqual(touched, ['a', 'b', 'c', 'd', 'late'], 'each program once');
  lot.finish();
});

test('short stages share a tick up to its budget, and a slow tick gives a quarter of itself, at most 40 ms', () => {
  // three maps (the fourth is over the byte allowance) wait after the scene sweep: four stages
  const run = (gap, cost, ticks) => {
    const { scene, camera, renderer, uploads } = setup(false), done = [];
    const lot = warmLot(renderer, scene, camera, mats());
    renderer.cost = cost;
    for (let i = 0; i < ticks; i++) { const t0 = clock; lot.step(); done.push([uploads.length, clock - t0]); clock = t0 + gap; }
    lot.finish();
    return done;
  };
  assert.deepEqual(run(16, 2, 2), [[1, 4], [3, 4]], '60 frames a second: 4 ms a tick');
  assert.deepEqual(run(80, 8, 2), [[0, 8], [3, 24]], 'a tick of 80 ms: 20 ms of it, and the stage that goes over is the last');
  assert.deepEqual(run(1000, 25, 2), [[0, 25], [2, 50]], 'a tick of a second: no more than 40 ms before the last stage starts');
});

test('releasing the walking page leaves the driving renderer\'s listener on the car materials it lends', () => {
  const lent = new T.MeshStandardMaterial(), own = new T.MeshBasicMaterial();
  const root = new T.Group();
  root.add(new T.Mesh(new T.BufferGeometry(), lent), new T.Mesh(new T.BufferGeometry(), own));
  const calls = [];
  // like three's renderers, each listener takes itself off when it fires
  const drive = (e) => { calls.push('drive'); e.target.removeEventListener('dispose', drive); };
  const page = (e) => { calls.push('page'); e.target.removeEventListener('dispose', page); };
  lent.addEventListener('dispose', drive); lent.addEventListener('dispose', page); own.addEventListener('dispose', page);
  disposeTree(root, new Set([drive]));
  assert.deepEqual(calls, ['page', 'page'], 'only the page\'s renderer lets go');
  lent.dispose();
  assert.deepEqual(calls, ['page', 'page', 'drive'], 'the drive still releases the material when it disposes it itself');
  // without a keep set (the standalone page) every listener fires, as before
  const alone = new T.MeshBasicMaterial(), r2 = new T.Group(), heard = [];
  r2.add(new T.Mesh(new T.BufferGeometry(), alone));
  alone.addEventListener('dispose', () => heard.push(1));
  disposeTree(r2);
  assert.deepEqual(heard, [1]);
});

for (const first of ['venue', 'source']) {
  test(`three Retro visits leave only the drive's listener on shared paint (${first} disposed first)`, () => {
    const paint = new T.MeshStandardMaterial();
    let driveCalls = 0;
    const drive = () => driveCalls++;
    paint.addEventListener('dispose', drive);
    for (let visit = 1; visit <= 3; visit++) {
      const toon = new Toon({});
      const door = new T.Mesh(new T.BufferGeometry(), paint), hood = new T.Mesh(door.geometry, paint);
      assert.ok(toon.one(door) && toon.one(hood));
      assert.ok(door.material.isMeshToonMaterial);
      assert.equal(door.material, hood.material);
      assert.equal(paint._listeners.dispose.length, 2, 'one listener per visit, not per panel');
      let released = 0;
      door.material.addEventListener('dispose', () => released++);
      if (first === 'source') {
        paint.dispose();
        assert.deepEqual(paint._listeners.dispose, [drive], 'source disposal must detach the venue immediately');
        assert.equal(released, 1);
      }
      toon.dispose();
      assert.equal(door.material, paint);
      assert.equal(hood.material, paint);
      assert.deepEqual(paint._listeners.dispose, [drive], `listener leak on visit ${visit}`);
      assert.equal(released, 1, 'each shared toon material is disposed exactly once');
      assert.equal(driveCalls, first === 'source' ? visit : 0);
    }
  });
}
test('saved Studio print and sign use the parked map budget and textured shader before entry', () => {
  const { scene, camera, renderer, uploads, programs } = setup(false);
  const sign = new T.Texture({ width:256, height:40 }), print = map(240);
  const board = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ map:print }));
  scene.add(board);
  const lot = warmLot(renderer, scene, camera, mats(), undefined, [], [sign, null, print, print]);
  lot.step();
  assert.equal(programs.length, 1);
  assert.equal(programs[0].params[1].map, true, 'compile the textured print');
  assert.equal(uploads.length, 0);
  lot.step();
  assert.deepEqual(uploads, [sign]);
  lot.step();
  assert.deepEqual(uploads, [sign, print]);
  for (let i=0; i<8; i++) lot.step();
  assert.equal(uploads.filter(m => m===print).length, 1);
  const bytes = uploads.reduce((sum, m) => sum + Math.ceil(m.image.width * m.image.height * 4 * 4/3), 0);
  assert(bytes <= 5.5*1024*1024, 'art must not expand the parked memory allowance');
  lot.finish();
});

test('drawn sheets go one a tick, only while parked, largest first; never a live screen, never twice', () => {
  globalThis.HTMLCanvasElement ??= class { constructor(width, height) { this.width = width; this.height = height; } };
  const { scene, camera, renderer, uploads } = setup(false), ms = mats();
  const sheet = (w, h, live) => { const t = new T.CanvasTexture(new HTMLCanvasElement(w, h)); if (live) t.userData.live = true; scene.add(new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ map:t }))); return t; };
  const small = sheet(512, 512), big = sheet(2048, 1396), tv = sheet(2048, 1152, true), huge = sheet(4096, 4096);
  scene.add(new T.Mesh(new T.PlaneGeometry(), ms.asphalt));
  const lot = warmLot(renderer, scene, camera, ms);
  for (let i=0; i<12; i++) lot.step(4);
  assert(![small, big, tv, huge].some(t => uploads.includes(t)), 'none while the head turns');
  const was = uploads.length;
  for (let i=0; i<12; i++) lot.step(8, true);
  assert.deepEqual(uploads.slice(was), [big, small], 'largest first; not the live one, not one over the budget');
  assert.equal(new Set(uploads).size, uploads.length, 'nothing twice');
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
  renderer.lost = false; lot.step();   // (the scene sweep)
  assert.equal(uploads.length, 0);
  lot.step();
  assert.equal(uploads.length, 1);
  lot.step(); lot.step();
  assert.deepEqual(uploads, [m.asphalt.map, m.concrete.map]);
  assert.equal(programs.length, 1, 'the scene sweep alone: no shadow stand-ins without shadows');
  lot.finish();
});

test('what joins the scene after the build is compiled once while parked, with the fog, before any map', () => {
  const { scene, fog, camera, renderer, programs, uploads } = setup(false);
  const lot = warmLot(renderer, scene, camera, mats());
  const dots = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), 4);   // (Lot 57's path dots: made after the build's compile)
  scene.add(dots);
  lot.step();
  assert.equal(programs.length, 1);
  assert.equal(programs[0].params.length, 2);
  assert.equal(programs[0].fog, fog);
  assert.equal(programs[0].params[1].instancing, true);
  assert.equal(uploads.length, 0);
  lot.step(); lot.step(); lot.step();
  assert.equal(programs.length, 1, 'once');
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
  lot.step(); lot.step(); lot.step();   // (the shadow stand-ins, the scene sweep, the first map)
  assert.equal(warning.mock.calls.length, 3);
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

// (2026-12-20) The HD and Ultra chain's own programs, compiled while parked (lot-warmup.ts postSteps). What decides a
// program's key here: the material's defines, the scene's lights and fog for the normal pass, and target or screen.
test('the post chain compiles while parked with the keys its first frame asks for', () => {
  const scene = new T.Scene(), fog = scene.fog = new T.Fog(0xffffff, 1, 50), camera = new T.PerspectiveCamera();
  const ext = { has: () => false }, caps = { isWebGL2: true, precision: 'highp' }, cubes = { get: () => null };
  const compiled = [];
  const renderer = {
    target: null, outputColorSpace: T.SRGBColorSpace, toneMapping: T.ACESFilmicToneMapping, toneMappingExposure: 1,
    shadowMap: { enabled: true, type: T.PCFSoftShadowMap }, autoClearColor: true, autoClearDepth: true, autoClearStencil: true,
    setRenderTarget(t) { this.target = t; }, getRenderTarget() { return this.target; }, clear() {},
    // a draw compiles what it draws, as the real renderer does
    render(root) { this.compile(root, null, null); },
    compile(root, eye, target) {
      root.traverse((o) => { if (o.material) compiled.push({ o, material: o.material, key: key(o, target ?? root), screen: this.target === null, fog: (target ?? root).fog ?? null }); });
    },
  };
  const gl = WebGLPrograms(renderer, cubes, cubes, ext, caps, {}, { numPlanes: 0, numIntersection: 0 });
  const lights = WebGLLights(ext, caps).state;
  const key = (o, sc) => gl.getProgramCacheKey(gl.getParameters(o.material, lights, sc === scene ? [{}] : [], sc, o));
  const gtao = new GTAOPass(scene, camera, 64, 64), bloom = new UnrealBloomPass(new T.Vector2(64, 64), 0.3, 0.5, 0.9);
  const out = new OutputPass(), grade = new ShaderPass(CopyShader), off = new ShaderPass(CopyShader);
  off.enabled = false;
  const composer = { passes: [new RenderPass(scene, camera), gtao, bloom, out, grade, off], renderToScreen: true };
  const keep = [], steps = postSteps(renderer, scene, camera, composer, keep);
  for (const step of steps) { step(); assert.equal(renderer.target, null, 'each step puts the render target back'); }
  assert.equal(scene.fog, fog);
  // the normal pass: plain, instanced, instanced with colours, skinned, lit and fogged as the scene is
  const normals = compiled.filter((c) => c.material === gtao.normalMaterial);
  assert.equal(normals.length, 4);
  assert.equal(new Set(normals.map((c) => c.key)).size, 4);
  assert.ok(normals.every((c) => c.fog === fog && !c.screen));
  const geo = new T.BoxGeometry(), skin = new T.SkinnedMesh(geo, gtao.normalMaterial), tinted = new T.InstancedMesh(geo, gtao.normalMaterial, 3);
  skin.bind(new T.Skeleton([new T.Bone()])); tinted.instanceColor = new T.InstancedBufferAttribute(new Float32Array(9), 3);
  renderer.setRenderTarget(new T.WebGLRenderTarget(64, 64));
  const real = [new T.Mesh(geo, gtao.normalMaterial), new T.InstancedMesh(geo, gtao.normalMaterial, 3), tinted, skin].map((o) => key(o, scene));
  assert.deepEqual(normals.map((c) => c.key).sort(), real.sort());
  // every fullscreen material of the enabled passes once; only the pass that presents is compiled for the screen
  const want = [gtao.gtaoMaterial, gtao.pdMaterial, gtao.copyMaterial, gtao.blendMaterial, bloom.materialHighPassFilter,
    ...bloom.separableBlurMaterials, bloom.compositeMaterial, bloom.blendMaterial, out.material, grade.material];
  for (const m of want) assert.equal(compiled.filter((c) => c.material === m).length, 1, m.name || m.type);
  assert.ok(!compiled.some((c) => c.material === off.material), 'a disabled pass is left alone');
  assert.deepEqual(compiled.filter((c) => c.screen).map((c) => c.material), [grade.material]);
  // the output pass has written its transfer and tone map defines, as its first render would
  assert.ok('SRGB_TRANSFER' in out.material.defines && 'ACES_FILMIC_TONE_MAPPING' in out.material.defines);
  // and each key is the one the pass's own quad gets against a target (or the screen for the last)
  for (const c of compiled.filter((c) => want.includes(c.material))) {
    renderer.setRenderTarget(c.screen ? null : new T.WebGLRenderTarget(64, 64));
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2), c.material);
    assert.equal(c.key, key(quad, quad));
  }
  assert.equal(gtao.copyMaterial.blending, T.NoBlending);
});

for (const first of ['venue', 'source']) {
  test(`three Retro visits leave only the drive's listener on shared paint (${first} disposed first)`, () => {
    const paint = new T.MeshStandardMaterial();
    let driveCalls = 0;
    const drive = () => driveCalls++;
    paint.addEventListener('dispose', drive);
    for (let visit = 1; visit <= 3; visit++) {
      const toon = new Toon({});
      const door = new T.Mesh(new T.BufferGeometry(), paint), hood = new T.Mesh(door.geometry, paint);
      assert.ok(toon.one(door) && toon.one(hood));
      assert.ok(door.material.isMeshToonMaterial);
      assert.equal(door.material, hood.material);
      assert.equal(paint._listeners.dispose.length, 2, 'one listener per visit, not per panel');
      let released = 0;
      door.material.addEventListener('dispose', () => released++);
      if (first === 'source') {
        paint.dispose();
        assert.deepEqual(paint._listeners.dispose, [drive], 'source disposal must detach the venue immediately');
        assert.equal(released, 1);
      }
      toon.dispose();
      assert.equal(door.material, paint);
      assert.equal(hood.material, paint);
      assert.deepEqual(paint._listeners.dispose, [drive], `listener leak on visit ${visit}`);
      assert.equal(released, 1, 'each shared toon material is disposed exactly once');
      assert.equal(driveCalls, first === 'source' ? visit : 0);
    }
  });
}
