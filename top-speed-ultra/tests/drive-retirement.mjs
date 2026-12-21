// CPU only. The parked street scene keeps drawing during venue staging.
// Observe three's disposal events with real materials and no WebGL context.
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const result = await build({
  stdin: { contents: "export {Game} from './src/game/Game.ts'; export * as T from 'three';", resolveDir: process.cwd() },
  format: 'esm', bundle: true, write: false, platform: 'node', define: { 'import.meta.env': '{}' },
  loader: { '.webp': 'empty', '.m4a': 'empty', '.html': 'empty', '.css': 'empty', '.glb': 'empty' },   // (the wardrobe's headwear, #50)
});
const { Game, T } = await import('data:text/javascript;base64,' + Buffer.from(result.outputFiles[0].contents).toString('base64'));
const disposed = [];
const mark = (resource, name) => {
  resource.addEventListener('dispose', () => disposed.push(name));
  return resource;
};
const map = name => mark(new T.Texture({ width: 1024, height: 1024 }), name);
const target = name => mark(new T.WebGLRenderTarget(2, 2), name);
const freeway = map('freeway'), traffic = map('traffic'), dash = map('dash'), signs = map('signs');
const scene = new T.Scene();
scene.environment = map('sky');
scene.background = map('sunset');
const outside = new T.Mesh(undefined, new T.MeshStandardMaterial({ map: traffic }));
const seat = new T.Mesh(undefined, new T.MeshBasicMaterial({ map: dash }));
seat.visible = false;
const lit = new T.Mesh(undefined, new T.ShaderMaterial({ uniforms: { map: { value: signs } } }));
scene.add(outside, seat, lit);

const game = Object.assign(Object.create(Game.prototype), {
  city: {}, dev: { phone: true }, scene,
  warmTex: new Set([freeway, traffic, dash, signs, scene.background, scene.environment]),
  renderer: { shadowMap: { enabled: true } },
  env: { sun: { shadow: { map: target('sun') } }, restoreShadows() {} },
  composer: { renderTarget1: target('scene'), renderTarget2: target('composite') },
  bloom: { enabled: true, renderTargetBright: target('bloom'), renderTargetsHorizontal: [], renderTargetsVertical: [] },
  gtao: { enabled: false, normalRenderTarget: target('normals'), gtaoRenderTarget: target('ao'), pdRenderTarget: target('pd') },
});
for (const key of ['approach', 'departure', 'ctxLost', 'warming', 'driveParked']) {
  game[key] = true; game.prepareWalkMemory(); game[key] = false;
}
game.dev.phone = false; game.prepareWalkMemory(); game.dev.phone = true;
assert.deepEqual(disposed, []);
game.prepareWalkMemory();
assert.deepEqual(disposed, ['freeway', 'normals', 'ao', 'pd']);
assert.equal(game.warmTex.size, 5);
assert.ok(!game.warmTex.has(freeway));
assert.equal(freeway.image.width, 1024, 'source image available when the next freeway streams in');

let cancel = 0, removed = 0, unmount = 0;
game.staged = {
  cross: { cancel() { cancel++; } }, host: { remove() { removed++; } },
  mounted: Promise.resolve({ dispose() { unmount++; } }),
};
game.dropStaged();
await Promise.resolve();
assert.deepEqual([cancel, removed, unmount], [1, 1, 1]);
assert.equal(outside.material.map, traffic);
assert.equal(seat.material.map, dash);
game.gtao.enabled = true;
game.prepareWalkMemory();
assert.equal(disposed.length, 4, 'active drive targets survive cancellation and another staging');
game.releaseDriveTargets(true);
assert.deepEqual(disposed.slice(4), ['scene', 'composite', 'sun', 'bloom', 'normals', 'ao', 'pd']);
console.log('PASS: active street maps and buffers retained, freeway maps and idle targets released, clean cancellation and retirement');
