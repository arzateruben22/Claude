// CPU only, no on-foot build required. Exercise the real taproom Kit with untextured stand-ins for materials.
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { outputFiles } = await build({
  stdin: { resolveDir: process.cwd(), contents: `
    export * as T from 'three';
    export { Kit } from './src/onfoot/lot57/geom';
    export { buildVenue } from './src/onfoot/lot57/venue';
    export { buildTrees } from './src/onfoot/lot57/trees';
    export { buildLot } from './src/onfoot/lot57/lot';
    export { buildStreets } from './src/onfoot/lot57/data';
    export * from './src/onfoot/engine/venue-batches';
  ` }, write: false, bundle: true, format: 'esm', platform: 'node',
});
const { T, Kit, buildVenue, buildTrees, buildLot, buildStreets, packVenueBatch, trimVenueBatch, venueInstances } =
  await import('data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64'));

test('baked attributes and triangle order survive packing, including seams and repeated positions', () => {
  const kit = new Kit(), mat = new T.MeshBasicMaterial(), mats = new Proxy({}, { get: () => mat });
  buildStreets(kit, mats);
  const hall = buildVenue(kit, mats), lot = buildLot(kit, mats);
  buildTrees(kit, mats, [...hall.trees, ...lot.trees]);
  let before = 0, after = 0, corners = 0;
  for (const mesh of kit.finish(new T.Group())) {
    const g = mesh.geometry, src = Object.entries(g.attributes), n = g.attributes.position.count;
    before += 38 * n;
    corners += n;
    packVenueBatch(g, true);
    assert.equal(g.index?.count ?? g.attributes.position.count, n);
    let bytes = g.index?.array.byteLength ?? 0;
    for (const [key, a] of src) {
      const out = g.attributes[key].array;
      bytes += out.byteLength;
      for (let i = 0; i < n; i++) {
        const j = g.index ? g.index.getX(i) : i;
        for (let k = 0; k < a.itemSize; k++) {
          const value = a.array[i * a.itemSize + k];
          assert.equal(out[j * a.itemSize + k], out instanceof Uint16Array ? T.DataUtils.toHalfFloat(value) : value);
        }
      }
    }
    assert(bytes <= n * 38);
    after += bytes;
  }
  assert(after < before * 0.8);
  console.log({ corners, before, after });
});

test('opaque instances follow the moving eye with colours intact, shadows and mirrors keep the whole lot', () => {
  const scene = new T.Scene(), group = new T.Group();
  const eye = new T.PerspectiveCamera(78, 375 / 812, 0.05, 100), mirror = eye.clone();
  const m = new T.InstancedMesh(new T.BoxGeometry(2, 1.8, 4.7), new T.MeshBasicMaterial(), 33);
  scene.add(group); group.add(m); group.rotation.y = 0.27;
  const count = venueInstances(scene, eye, visit => visit(group));
  const all = new Map(), matrix = new T.Matrix4(), color = new T.Color();
  for (let i = 0; i < m.count; i++) {
    const x = (i - 16) * 2.75;
    m.setMatrixAt(i, matrix.makeTranslation(x, 0.9, -12));
    m.setColorAt(i, color.setRGB(i / 64, 0, 0));
    all.set(x, i / 64);
  }
  scene.updateMatrixWorld();
  for (const x of [-40, -5, 0, 13, 45, 95, 0]) {
    eye.position.x = x; eye.updateMatrixWorld();
    const view = new T.Frustum().setFromProjectionMatrix(eye.projectionMatrix.clone().multiply(eye.matrixWorldInverse));
    scene.onBeforeRender(null, scene, eye);
    const expected = new Set();
    for (const x of all.keys()) {
      const box = new T.Box3().setFromBufferAttribute(m.geometry.attributes.position).translate(new T.Vector3(x, 0.9, -12)).applyMatrix4(group.matrixWorld);
      if (view.intersectsBox(box)) expected.add(x);
    }
    m.onBeforeRender(null, scene, eye);
    assert.equal(m.count, count(m));
    assert(m.count < all.size);
    const drawn = new Set();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, matrix); drawn.add(matrix.elements[12]); }
    for (const x of expected) assert(drawn.has(x));
    m.onAfterRender(null, scene, eye);
    m.onBeforeRender(null, scene, mirror);
    assert.equal(m.count, all.size);
    const lot = new Map();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, matrix); m.getColorAt(i, color); lot.set(matrix.elements[12], color.r); }
    assert.deepEqual(lot, all);
    m.onAfterRender(null, scene, mirror);
  }
  m.count = 0;
  scene.onBeforeRender(null, scene, eye);
  m.onBeforeRender(null, scene, eye);
  assert.equal(m.count, 0);
  m.onAfterRender(null, scene, eye);
  assert.equal(m.count, 0);
});

test('the two camera passes cull independently and leave the Low range intact', () => {
  const g = new T.BufferGeometry(), pts = [];
  for (const x of [-40, -20, 0, 20, 40]) for (let k = 0; k < 32; k++) pts.push(x, 0, -5, x + 1, 0, -5, x, 1, -5);
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  g.setDrawRange(3, 4 * 96 - 6);
  const m = new T.Mesh(g), eye = new T.PerspectiveCamera(60, 1, 0.05, 100), sun = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 100);
  trimVenueBatch(m);
  sun.position.x = -40; sun.updateMatrixWorld();
  m.onBeforeShadow(null, m, eye, sun);
  assert.deepEqual(g.drawRange, { start: 3, count: 93 });
  m.onAfterShadow();
  m.onBeforeRender(null, null, eye);
  assert.deepEqual(g.drawRange, { start: 192, count: 96 });
  m.onAfterRender();
  assert.deepEqual(g.drawRange, { start: 3, count: 4 * 96 - 6 });
});

test('joined building batches keep only their original Low shadow casters', () => {
  const g = new T.BufferGeometry(), pts = [];
  // Deliberately cut through one 32-triangle block.
  for (let i = 0; i < 75; i++) pts.push(0, 0, -5, 1, 0, -5, 0, 1, -5);
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const m = new T.Mesh(g), sun = new T.OrthographicCamera(-3, 3, 3, -3, 0.1, 100);
  let low = true;
  trimVenueBatch(m, () => low ? 99 : Infinity);
  for (const size of [99, 225, 99]) {
    m.onBeforeShadow(null, m, sun, sun);
    assert.deepEqual(g.drawRange, { start: 0, count: size });
    m.onAfterShadow();
    assert.equal(g.drawRange.count, Infinity);
    m.onBeforeRender(null, null, sun);
    assert.deepEqual(g.drawRange, { start: 0, count: 225 });
    m.onAfterRender();
    low = !low;
  }
});
